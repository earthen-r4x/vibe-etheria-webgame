import type { SupabaseClient } from '@supabase/supabase-js';
import { parseSave } from '../core/save';
import type { GameSimulation } from '../core/simulation';
import type { SafeStorage } from '../core/storage';
import type { MotionLink } from './motion';

export interface CloudConfig {
  url: string;
  key: string;
  serverUrl: string;
}

/** Public values only: the publishable key is safe in a browser because of RLS. */
export function cloudConfig(): CloudConfig | null {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
  const serverUrl = import.meta.env.VITE_ETHERIA_SERVER_URL as string | undefined;
  if (!url || !key || key.startsWith('sb_secret_')) return null;
  const resolvedServerUrl = serverUrl
    || 'https://irfzvojtefigtwtoawjy.supabase.co/functions/v1/etheria-authoritative?forceFunctionRegion=ap-southeast-1';
  try {
    // Auth and the authoritative API must point at the same Supabase project.
    // A mismatch creates separate player databases, making rooms appear empty
    // or inconsistent across builds/devices.
    const authProject = new URL(url).hostname;
    const serverProject = new URL(resolvedServerUrl).hostname;
    if (authProject !== serverProject) {
      console.error('[Etheria] Supabase project mismatch:', { authProject, serverProject });
      return null;
    }
  } catch {
    console.error('[Etheria] Invalid Supabase URL configuration');
    return null;
  }
  return { url, key, serverUrl: resolvedServerUrl };
}

export interface CloudState {
  email: string | null;
  /** Shown to other players; empty while signed out. */
  name: string;
  busy: boolean;
  message: string;
}

const AUTOSAVE_MS = 30_000;

const explain = (message: string): string => {
  if (/invalid login/i.test(message)) return 'Sai email hoặc mật khẩu';
  if (/not confirmed/i.test(message)) return 'Email chưa được xác nhận, hãy kiểm tra hộp thư';
  if (/already registered/i.test(message)) return 'Email này đã có tài khoản';
  if (/fetch|network/i.test(message)) return 'Không kết nối được máy chủ';
  if (/relation|schema cache|PGRST205/i.test(message)) return 'Máy chủ chưa có bảng dữ liệu (chạy file SQL trong supabase/migrations)';
  return message;
};

/**
 * Accounts and cloud saves. The server copy is only written after it has been read
 * successfully, and a stale device (older revision) is refused.
 */
export class CloudSync {
  state: CloudState = { email: null, name: '', busy: false, message: '' };
  onChange: () => void = () => {};
  onAuthChange: (token: string | null) => void = () => {};
  onName: (name: string) => void = () => {};
  private client: Promise<SupabaseClient> | null = null;
  private userId: string | null = null;
  /** Revision on the server; null while saving is not allowed. */
  private revision: number | null = null;
  private saving: Promise<void> | null = null;
  private timer = 0;

  constructor(
    private readonly config: CloudConfig,
    private readonly storage: SafeStorage,
    private readonly simulation: GameSimulation,
    private readonly redraw: () => void,
  ) {}

  /** The library is only downloaded once this is first needed. */
  private connect(): Promise<SupabaseClient> {
    this.client ??= import('@supabase/supabase-js').then(({ createClient }) =>
      createClient(this.config.url, this.config.key, { auth: { storage: this.storage } }))
      .then((client) => {
        // Access tokens expire after an hour; the game server needs the new one.
        client.auth.onAuthStateChange((event, session) => {
          if (event === 'TOKEN_REFRESHED' && session) this.onAuthChange(session.access_token);
        });
        return client;
      });
    return this.client;
  }

  private update(patch: Partial<CloudState>): void {
    this.state = { ...this.state, ...patch };
    this.onChange();
  }

  private async run(task: (client: SupabaseClient) => Promise<void>): Promise<void> {
    if (this.state.busy) return;
    this.update({ busy: true, message: '' });
    try {
      await task(await this.connect());
    } catch (error) {
      this.update({ message: explain(error instanceof Error ? error.message : String((error as { message?: unknown }).message ?? error)) });
    } finally {
      this.update({ busy: false });
    }
  }

  /** Realtime broadcast for one room. If it cannot connect, the game keeps polling. */
  openMotion(room: string, receive: (payload: unknown) => void): MotionLink {
    let send: MotionLink['send'] = () => {};
    let leave = (): void => {};
    let closed = false;
    void this.connect().then((client) => {
      if (closed) return;
      const channel = client.channel(`etheria-motion:${room}`);
      channel.on('broadcast', { event: 'move' }, ({ payload }) => receive(payload));
      channel.subscribe((status) => {
        // Before joining, send() would fall back to one HTTP request per message.
        send = status === 'SUBSCRIBED'
          ? (motion) => void channel.send({ type: 'broadcast', event: 'move', payload: motion })
          : () => {};
      });
      leave = () => void client.removeChannel(channel);
    });
    return { send: (motion) => send(motion), close: () => { closed = true; send = () => {}; leave(); } };
  }

  /** Resume an earlier session, if any. */
  restore(): Promise<void> {
    return this.run(async (client) => {
      const { data } = await client.auth.getSession();
      if (data.session) await this.open(client, data.session.user);
    });
  }

  signIn(email: string, password: string): Promise<void> {
    return this.run(async (client) => {
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw error;
      await this.open(client, data.user);
    });
  }

  signUp(email: string, password: string): Promise<void> {
    return this.run(async (client) => {
      const { data, error } = await client.auth.signUp({
        email, password, options: { emailRedirectTo: window.location.origin },
      });
      if (error) throw error;
      // With email confirmation on, there is no session yet.
      if (!data.session) this.update({ message: 'Đã gửi email xác nhận. Xác nhận xong hãy đăng nhập.' });
      else await this.open(client, data.session.user);
    });
  }

  /** Kept with the account, so it follows the player to other devices. */
  rename(wanted: string): Promise<void> {
    const name = wanted.trim().slice(0, 24);
    if (!name || !this.userId) return Promise.resolve();
    return this.run(async (client) => {
      const { error } = await client.auth.updateUser({ data: { display_name: name } });
      if (error) throw error;
      this.onName(name);
      this.update({ name, message: 'Đã đổi tên' });
    });
  }

  signOut(): Promise<void> {
    return this.run(async (client) => {
      await this.save();
      await client.auth.signOut();
      this.close();
      this.simulation.reset();
      this.redraw();
      this.update({ email: null, name: '', message: 'Đã đăng xuất' });
    });
  }

  private async open(client: SupabaseClient, user: { id: string; email?: string; user_metadata?: { display_name?: unknown } }): Promise<void> {
    this.close();
    this.userId = user.id;
    const saved = user.user_metadata?.display_name;
    // Never derived from the email, which other players must not see.
    const name = (typeof saved === 'string' && saved.trim().slice(0, 24)) || `Người chơi ${user.id.slice(-4)}`;
    this.onName(name);
    const session = await client.auth.getSession();
    this.onAuthChange(session.data.session?.access_token ?? null);
    this.update({ email: user.email ?? 'đã đăng nhập', name });
    const { data, error } = await client.from('saves').select('data, revision').eq('user_id', user.id).maybeSingle();
    if (error) throw error;
    if (data) {
      const save = parseSave(data.data);
      if (!save) throw new Error('Bản lưu trên máy chủ không đọc được, nên sẽ không bị ghi đè');
      this.simulation.loadSave(save);
      this.redraw();
      this.revision = data.revision as number;
      this.update({ message: 'Đã tải tiến trình từ máy chủ' });
    } else {
      // A new account keeps what was played as a guest.
      const inserted = await client.from('saves').insert({ user_id: user.id, data: this.simulation.exportSave(), revision: 1 });
      if (inserted.error) throw inserted.error;
      this.revision = 1;
      this.update({ message: 'Đã tạo bản lưu trên máy chủ' });
    }
    this.timer = window.setInterval(() => void this.save(), AUTOSAVE_MS);
  }

  private close(): void {
    window.clearInterval(this.timer);
    this.userId = null;
    this.revision = null;
    this.onAuthChange(null);
  }

  save(): Promise<void> {
    this.saving ??= this.write().finally(() => (this.saving = null));
    return this.saving;
  }

  private async write(): Promise<void> {
    if (!this.userId || this.revision === null) return;
    const userId = this.userId;
    const revision = this.revision;
    try {
      const client = await this.connect();
      const { data, error } = await client.from('saves')
        .update({ data: this.simulation.exportSave(), revision: revision + 1 })
        .eq('user_id', userId).eq('revision', revision).select('revision');
      if (error) throw error;
      if (this.userId !== userId) return;
      if (data.length === 0) {
        this.close();
        this.update({ message: 'Tiến trình đã được lưu từ nơi khác. Tải lại trang để tiếp tục.' });
        return;
      }
      this.revision = revision + 1;
      this.update({ message: `Đã lưu lúc ${new Date().toLocaleTimeString('vi-VN')}` });
    } catch (error) {
      this.update({ message: `Chưa lưu được: ${explain(String((error as { message?: unknown }).message ?? error))}` });
    }
  }

  dispose(): void {
    window.clearInterval(this.timer);
  }
}
