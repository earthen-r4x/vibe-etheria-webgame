import type { EventBus } from '../core/eventBus';
import type { GameEvents, MultiplayerSnapshot } from '../core/types';
import type { AuthoritativeClient } from '../net/authoritative';

/** Newest lines kept on screen. */
const SHOWN = 5;

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

/** The chat bar on the play screen. Enter or a tap opens it. */
export class ChatBar {
  private readonly cleanups: (() => void)[] = [];
  private connected = false;

  constructor(private readonly client: AuthoritativeClient | null, bus: EventBus<GameEvents>) {
    if (!client) return;
    byId('chat').hidden = false;
    this.cleanups.push(bus.on('multiplayer:changed', (state) => this.render(state)));
    this.listen(byId('chat-open'), 'click', () => this.toggle(true));
    this.listen(window, 'keydown', (event) => {
      const e = event as KeyboardEvent;
      if (e.code !== 'Enter' || byId('app').dataset.phase !== 'playing') return;
      // Enter on a focused field or button keeps its usual meaning.
      if ((e.target as Element).closest?.('input, button, select')) return;
      e.preventDefault();
      this.toggle(true);
    });
    this.listen(byId('chat-input'), 'keydown', (event) => {
      if ((event as KeyboardEvent).code === 'Escape') this.toggle(false);
    });
    this.listen(byId('chat-close'), 'click', () => this.toggle(false));
    this.listen(byId('chat-form'), 'submit', (event) => {
      event.preventDefault();
      void this.send();
    });
  }

  private listen(target: EventTarget, type: string, handler: (event: Event) => void): void {
    target.addEventListener(type, handler);
    this.cleanups.push(() => target.removeEventListener(type, handler));
  }

  private toggle(open: boolean): void {
    if (open && !this.connected) return;
    byId('chat-form').hidden = !open;
    byId('chat-open').hidden = open;
    byId('chat').classList.toggle('open', open);
    const input = byId<HTMLInputElement>('chat-input');
    if (open) input.focus();
    else input.blur();
  }

  private async send(): Promise<void> {
    const input = byId<HTMLInputElement>('chat-input');
    const text = input.value.trim();
    if (!text || !this.client) return this.toggle(false);
    const response = await this.client.chatSend(text);
    if (response.ok === false) {
      // Keep what was typed so it can be sent again.
      byId('chat-error').textContent = response.error?.message ?? 'Không gửi được tin nhắn';
      return;
    }
    byId('chat-error').textContent = '';
    input.value = '';
    this.toggle(false);
    await this.client.chatState();
  }

  private render(state: MultiplayerSnapshot): void {
    this.connected = state.connected;
    const open = byId<HTMLButtonElement>('chat-open');
    open.disabled = !state.connected;
    open.textContent = state.connected ? 'Nhắn cho mọi người…'
      : state.error ? `Lỗi máy chủ: ${state.error}` : 'Đăng nhập để trò chuyện';
    if (!state.connected) this.toggle(false);
    byId('chat-log').replaceChildren(...state.chat.slice(-SHOWN).map((m) => {
      // textContent only: names and messages come from other players.
      const line = document.createElement('li');
      const name = document.createElement('b');
      name.textContent = m.name;
      line.append(name, ` ${m.message}`);
      return line;
    }));
  }

  dispose(): void {
    for (const cleanup of this.cleanups) cleanup();
    this.cleanups.length = 0;
  }
}
