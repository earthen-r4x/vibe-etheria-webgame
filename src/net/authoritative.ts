import type { EventBus } from '../core/eventBus';
import type { GameSimulation } from '../core/simulation';
import type {
  GameEvents, MultiplayerMessage, MultiplayerRoom, MultiplayerSnapshot, RemotePlayer,
} from '../core/types';
import type { Motion, MotionLink, OpenMotion } from './motion';
import { parsePose } from './pose';

export interface AuthoritativeConfig {
  endpoint: string;
}

type ServerPlayer = {
  user_id?: string;
  id?: string;
  name?: string;
  x?: number;
  z?: number;
  facing?: number;
  hp?: number;
  stamina?: number;
  updated_at?: string;
};

export type ServerResponse = {
  ok?: boolean;
  serverTime?: number;
  /** Set by Supabase itself when the request never reaches the function. */
  message?: string;
  data?: {
    player?: ServerPlayer;
    players?: ServerPlayer[];
    [key: string]: unknown;
  };
  error?: { code?: string; message?: string };
};

/** Weapons the server has damage values for; it rejects any other id. */
const SERVER_WEAPONS: Record<string, string> = {
  wood_spear: 'wood_spear', iron_spear: 'wood_spear', iron_sword: 'iron_sword',
  mithril_sword: 'mithril_sword', orichalcum_blade: 'orichalcum_blade',
};

/** A live position further than this from the server's is not believed. */
const MAX_DRIFT = 15;
/** How long a live position outranks the older one the server reports. */
const LIVE_MS = 1500;
const SEND_MS = 100;
const POLL_MS = 500;
/** Even a player standing still tells the server they are here this often. */
const HEARTBEAT_MS = 20_000;
/** Silent for this long means the game was closed without saying goodbye. */
const GONE_MS = 90_000;
const CHAT_MS = 30_000;

const number = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

export class AuthoritativeClient {
  private token: string | null = null;
  private localId: string | null = null;
  private timer = 0;
  private lastMove = 0;
  private lastSent = { x: 0, z: 0, facing: 0 };
  private joining = false;
  /** False while on the title screen: then we are in no room. */
  private present = true;
  private readonly chatEnds = new Map<string, number>();
  private retry = 0;
  private lastPollAt = 0;
  private polling = false;
  private link: MotionLink | null = null;
  private lastShared = { at: 0, x: 0, z: 0, facing: 0, doing: '' };
  private readonly server = new Map<string, { x: number; z: number }>();
  private readonly live = new Map<string, Motion & { at: number; seen: RemotePlayer['pose'] }>();
  private pingMs = 0;
  private failedRequests = 0;
  private requestCount = 0;
  private roomId = 'world';
  private name = 'Người chơi';
  private readonly snapshot: MultiplayerSnapshot = {
    connected: false, players: [], chat: [], rooms: [],
  };

  constructor(
    private readonly config: AuthoritativeConfig,
    private readonly simulation: GameSimulation,
    private readonly bus: EventBus<GameEvents>,
    private readonly openMotion?: OpenMotion,
  ) {
    bus.on('remote:attack', ({ targetId, weapon }) => void this.attack(targetId, weapon));
  }

  setToken(token: string | null): void {
    if (token === this.token) return;
    const previous = this.token;
    this.token = token;
    window.clearTimeout(this.retry);
    if (!token) {
      this.leaveRoom(previous);
      return;
    }
    if (this.present) void this.join(token, this.roomId);
  }

  /** Enter the room when playing; leave it for the title screen or when the page closes. */
  setPresent(present: boolean): void {
    if (present === this.present) return;
    this.present = present;
    window.clearTimeout(this.retry);
    if (!present) this.leaveRoom(this.token);
    else if (this.token) void this.join(this.token, this.roomId);
  }

  get connected(): boolean {
    return this.snapshot.connected;
  }

  private leaveRoom(token: string | null): void {
    // keepalive lets the request finish even as the page is closing.
    if (token && this.localId) void this.request('leave', token, { room_id: this.roomId }, true);
    this.localId = null;
    this.closeLink();
    window.clearInterval(this.timer);
    this.timer = 0;
    this.snapshot.connected = false;
    this.snapshot.players = [];
    this.snapshot.chat = [];
    this.chatEnds.clear();
    delete this.snapshot.error;
    this.simulation.setAuthoritativeState([], null);
    this.emit();
  }

  /** Joining again is how the server learns a new name. */
  setName(name: string): void {
    if (name === this.name) return;
    this.name = name;
    if (this.token && this.snapshot.connected) void this.join(this.token, this.roomId);
  }

  async joinRoom(roomId: string): Promise<void> {
    if (!this.token || !roomId.trim()) return;
    const next = roomId.trim().slice(0, 64);
    if (next !== this.roomId) {
      // Nothing from the old room carries over.
      this.roomId = next;
      this.closeLink();
      this.snapshot.players = [];
      this.snapshot.chat = [];
      this.chatEnds.clear();
      this.simulation.setAuthoritativeState([], null);
      this.emit();
    }
    await this.join(this.token, this.roomId);
  }

  private async join(token: string, roomId: string): Promise<void> {
    if (this.joining || !this.present) return;
    this.joining = true;
    window.clearTimeout(this.retry);
    try {
      const response = await this.request('join', token, { room_id: roomId, name: this.name });
      const id = response.data?.player?.user_id ?? response.data?.player?.id ?? null;
      // We may have gone to the title screen or signed out while this was on its way.
      if (!this.present || this.token !== token) {
        if (id) void this.request('leave', token, { room_id: roomId }, true);
        return;
      }
      this.localId = id;
      if (this.localId) {
        // Report the real position at once, not only after the first step.
        this.lastMove = 0;
        this.snapshot.connected = true;
        delete this.snapshot.error;
        this.emit();
        window.clearInterval(this.timer);
        this.timer = window.setInterval(() => void this.tick(), SEND_MS);
        this.closeLink();
        this.link = this.openMotion?.(roomId, (payload) => this.receive(payload)) ?? null;
      } else {
        // Say why, and keep trying: the server may only just have been set up.
        this.snapshot.connected = false;
        this.snapshot.error = response.error?.message ?? response.message ?? 'Máy chủ trả lời không hợp lệ';
        window.clearInterval(this.timer);
        this.emit();
        this.retry = window.setTimeout(() => void this.join(token, roomId), 5000);
      }
    } finally {
      this.joining = false;
    }
  }

  private async tick(): Promise<void> {
    if (!this.token || !this.present) return;
    const now = Date.now();
    this.expireChat(now);
    if (now - this.lastMove >= HEARTBEAT_MS) this.move(now);
    if (this.simulation.getSnapshot().phase !== 'playing') return;
    this.share(now);
    // One request at a time, so a slow connection does not pile them up.
    if (now - this.lastPollAt >= POLL_MS && !this.polling) {
      this.lastPollAt = now;
      this.polling = true;
      const started = performance.now();
      void this.state().then((response) => {
        this.polling = false;
        this.pingMs = Math.round(performance.now() - started);
        this.bus.emit('network:stats', {
          pingMs: this.pingMs,
          lossPercent: this.requestCount ? (this.failedRequests / this.requestCount) * 100 : 0,
        });
        if (response?.ok === false) this.emit();
      });
    }
    const p = this.simulation.getSnapshot().player;
    const moved = Math.hypot(p.x - this.lastSent.x, p.z - this.lastSent.z) > 0.08
      || Math.abs(p.facing - this.lastSent.facing) > 0.12;
    if (moved && now - this.lastMove >= 250) this.move(now);
    if (now % 2000 < SEND_MS) await this.chatState();
  }

  private move(now: number): void {
    if (!this.token) return;
    const { x, z, facing } = this.simulation.getSnapshot().player;
    this.lastMove = now;
    this.lastSent = { x, z, facing };
    void this.request('move', this.token, { room_id: this.roomId, x, z, facing });
  }

  /** Tell the others in the room where we are, without going through the database. */
  private share(now: number): void {
    if (!this.link || !this.localId || !this.snapshot.players.some((o) => o.id !== this.localId)) return;
    const game = this.simulation.getSnapshot();
    const p = game.player;
    const { x, z, facing } = p;
    const held = game.slots[game.selected]?.id ?? null;
    const doing = JSON.stringify([p.motion, game.sitting, held, game.equipment]);
    // Swings, rolls and flinches are short, so they are sent for as long as they last.
    const acting = p.attackTimer > 0 || p.dodgeTimer > 0 || p.hurtTimer > 0;
    const last = this.lastShared;
    const still = !acting && doing === last.doing
      && Math.hypot(x - last.x, z - last.z) < 0.02 && Math.abs(facing - last.facing) < 0.03;
    // Standing still is repeated now and then, so it stays fresher than the server's copy.
    if (still && now - last.at < 1000) return;
    this.lastShared = { at: now, x, z, facing, doing };
    this.link.send({
      id: this.localId, x, z, facing,
      pose: {
        y: p.y, motion: p.motion, sitting: game.sitting, held, equipment: game.equipment,
        attack: p.attackTimer, dodge: p.dodgeTimer, hurt: p.hurtTimer,
      },
    });
  }

  private receive(payload: unknown): void {
    const m = (payload ?? {}) as Partial<Motion>;
    const known = typeof m.id === 'string' && m.id !== this.localId ? this.server.get(m.id) : undefined;
    if (!known || !Number.isFinite(m.x) || !Number.isFinite(m.z) || !Number.isFinite(m.facing)) return;
    const motion = m as Motion;
    if (Math.hypot(motion.x - known.x, motion.z - known.z) > MAX_DRIFT) return;
    const pose = parsePose(motion.pose, performance.now());
    this.live.set(motion.id, { id: motion.id, x: motion.x, z: motion.z, facing: motion.facing, at: Date.now(), seen: pose });
    this.simulation.moveRemote(motion.id, motion.x, motion.z, motion.facing, pose);
  }

  /** Chat lines leave the screen after half a minute. */
  private expireChat(now: number): void {
    const kept = this.snapshot.chat.filter((m) => (this.chatEnds.get(m.id) ?? 0) > now);
    if (kept.length === this.snapshot.chat.length) return;
    this.snapshot.chat = kept;
    this.emit();
  }

  private closeLink(): void {
    this.link?.close();
    this.link = null;
    this.live.clear();
  }

  async state(): Promise<ServerResponse | undefined> {
    if (!this.token || !this.present) return;
    const response = await this.request('state', this.token, { room_id: this.roomId });
    if (!this.present) return response;
    // Another tab or device took us out of the room: come back.
    if (response.error?.code === 'NOT_IN_ROOM') await this.join(this.token, this.roomId);
    if (!response.data?.players) return response;
    const now = response.serverTime ?? Date.now();
    const here = response.data.players.filter((p) => (p.user_id ?? p.id) === this.localId
      || !(now - Date.parse(p.updated_at ?? '') > GONE_MS));
    const players = here.map((p): RemotePlayer => ({
      id: p.user_id ?? p.id ?? '',
      name: p.name ?? 'Player',
      x: number(p.x, 0),
      z: number(p.z, 0),
      facing: number(p.facing, 0),
      hp: Math.round(number(p.hp, 100)),
      stamina: Math.round(number(p.stamina, 100)),
    })).filter((p) => p.id);
    this.server.clear();
    for (const player of players) {
      this.server.set(player.id, { x: player.x, z: player.z });
      const live = this.live.get(player.id);
      if (live && Date.now() - live.at < LIVE_MS) Object.assign(player, { x: live.x, z: live.z, facing: live.facing, pose: live.seen });
    }
    this.snapshot.players = players;
    this.simulation.setAuthoritativeState(players, this.localId);
    this.emit();
    // The server keeps the fallen at 0 health for good; after respawning, join afresh.
    const me = players.find((p) => p.id === this.localId);
    if (me && me.hp <= 0 && this.simulation.getSnapshot().phase === 'playing') {
      await this.request('leave', this.token, { room_id: this.roomId });
      await this.join(this.token, this.roomId);
    }
    return response;
  }

  private async attack(targetId: string, weapon: string): Promise<void> {
    if (!this.token) return;
    await this.request('attack', this.token, {
      room_id: this.roomId, target_id: targetId, weapon: SERVER_WEAPONS[weapon] ?? 'bare_hands',
      request_id: crypto.randomUUID(),
    });
    await this.state();
  }

  async request(action: string, token: string, body: Record<string, unknown> = {}, keepalive = false): Promise<ServerResponse> {
    try {
      const response = await fetch(this.config.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action, ...body }),
        keepalive,
      });
      const json = await response.json() as ServerResponse;
      this.requestCount += 1;
      if (!response.ok || json.ok === false) this.failedRequests += 1;
      if (!response.ok || json.ok === false) return json;
      return json;
    } catch {
      this.requestCount += 1;
      this.failedRequests += 1;
      return { ok: false, error: { code: 'NETWORK', message: 'Không kết nối được server xác thực' } };
    }
  }

  async call(action: string, body: Record<string, unknown> = {}): Promise<ServerResponse> {
    if (!this.token) return { ok: false, error: { code: 'AUTH', message: 'Chưa đăng nhập' } };
    return this.request(action, this.token, body);
  }

  chatSend(message: string): Promise<ServerResponse> {
    return this.call('chat_send', { room_id: this.roomId, message });
  }

  async chatState(): Promise<ServerResponse> {
    const response = await this.call('chat_state', { room_id: this.roomId });
    const data = response.data as { messages?: MultiplayerMessage[] } | undefined;
    // The server sends newest first; a failed poll keeps what is already shown.
    if (data?.messages && this.present) {
      const now = Date.now();
      const serverNow = response.serverTime ?? now;
      for (const m of data.messages) {
        // Timed once, when first seen, by how old the server says it already is.
        if (!this.chatEnds.has(m.id)) this.chatEnds.set(m.id, now + CHAT_MS - Math.max(0, serverNow - Date.parse(m.created_at) || 0));
      }
      this.snapshot.chat = data.messages.filter((m) => this.chatEnds.get(m.id)! > now).reverse();
      this.emit();
    }
    return response;
  }

  /** Make the room if nobody has yet, then go there. The server would happily list it twice. */
  async openRoom(roomId: string): Promise<ServerResponse> {
    const name = roomId.trim().slice(0, 64);
    if (!name) return { ok: false, error: { message: 'Hãy nhập tên phòng' } };
    await this.roomState();
    if (name !== 'world' && !this.snapshot.rooms.some((r) => r.room_id === name)) {
      const made = await this.roomCreate(name);
      if (made.ok === false) return made;
    }
    await this.joinRoom(name);
    return this.roomState();
  }

  roomCreate(roomId: string): Promise<ServerResponse> {
    return this.call('room_create', { room_id: roomId });
  }

  roomState(): Promise<ServerResponse> {
    return this.roomRead();
  }

  entityUpsert(entity: Record<string, unknown>): Promise<ServerResponse> {
    return this.call('entity_upsert', { room_id: this.roomId, ...entity });
  }

  entityState(): Promise<ServerResponse> {
    return this.call('entity_state', { room_id: this.roomId });
  }

  buildingUpsert(building: Record<string, unknown>): Promise<ServerResponse> {
    return this.call('building_upsert', { room_id: this.roomId, ...building });
  }

  buildingState(): Promise<ServerResponse> {
    return this.call('building_state', { room_id: this.roomId });
  }

  characterUpsert(character: Record<string, unknown>): Promise<ServerResponse> {
    return this.call('character_upsert', character);
  }

  characterState(): Promise<ServerResponse> {
    return this.call('character_state');
  }

  inventoryUpsert(inventory: Record<string, unknown>): Promise<ServerResponse> {
    return this.call('inventory_upsert', inventory);
  }

  inventoryState(): Promise<ServerResponse> {
    return this.call('inventory_state');
  }

  statsUpsert(stats: Record<string, unknown>): Promise<ServerResponse> {
    return this.call('stats_upsert', stats);
  }

  statsState(): Promise<ServerResponse> {
    return this.call('stats_state');
  }

  private async roomRead(): Promise<ServerResponse> {
    const response = await this.call('room_state');
    const data = response.data as { rooms?: MultiplayerRoom[] } | undefined;
    this.snapshot.rooms = data?.rooms ?? [];
    this.emit();
    return response;
  }

  private emit(): void {
    this.bus.emit('multiplayer:changed', {
      connected: this.snapshot.connected,
      players: this.snapshot.players.map((p) => ({ ...p })),
      chat: this.snapshot.chat.map((m) => ({ ...m })),
      rooms: this.snapshot.rooms.map((r) => ({ ...r })),
      roomId: this.roomId,
      ...(this.snapshot.error ? { error: this.snapshot.error } : {}),
    });
  }

  dispose(): void {
    window.clearInterval(this.timer);
    window.clearTimeout(this.retry);
    this.closeLink();
    if (this.token && this.localId) void this.request('leave', this.token, { room_id: this.roomId }, true);
    this.token = null;
  }
}
