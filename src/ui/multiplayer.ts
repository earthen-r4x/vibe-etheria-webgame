import type { EventBus } from '../core/eventBus';
import type { GameEvents, MultiplayerSnapshot } from '../core/types';
import type { AuthoritativeClient } from '../net/authoritative';

const byId = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
};

export class MultiplayerPanel {
  private readonly cleanups: (() => void)[] = [];
  private readonly panel = byId('screen-multiplayer');
  private readonly chat = byId('chat-messages');
  private readonly party = byId('party-members');
  private readonly guild = byId('guild-members');
  private readonly rooms = byId('room-list');
  private readonly status = byId('multiplayer-status');

  constructor(
    private readonly client: AuthoritativeClient | null,
    bus: EventBus<GameEvents>,
  ) {
    this.cleanups.push(bus.on('multiplayer:changed', (state) => this.render(state)));
    this.listen(byId('chat-form'), 'submit', (event) => {
      event.preventDefault();
      const input = byId<HTMLInputElement>('chat-input');
      const message = input.value.trim();
      if (!message || !this.client) return;
      void this.client.chatSend(message).then(() => {
        input.value = '';
        void this.client?.chatState();
      });
    });
    this.listen(this.panel, 'click', (event) => {
      const room = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-room]');
      if (room && this.client) {
        void this.client.joinRoom(room.dataset.room ?? 'world');
        return;
      }
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-multi]');
      if (!button || !this.client) return;
      const action = button.dataset.multi;
      const value = (id: string): string => byId<HTMLInputElement>(id).value.trim();
      if (action === 'refresh') void this.refresh();
      if (action === 'party-create') void this.client.partyCreate(value('party-name'));
      if (action === 'party-invite') void this.client.partyInvite(value('party-id'), value('party-user'));
      if (action === 'party-accept') void this.client.partyAccept(value('party-id'));
      if (action === 'party-leave') void this.client.partyLeave(value('party-id'));
      if (action === 'party-state') void this.client.partyState(value('party-id'));
      if (action === 'guild-create') void this.client.guildCreate(value('guild-name'));
      if (action === 'guild-invite') void this.client.guildInvite(value('guild-id'), value('guild-user'));
      if (action === 'guild-accept') void this.client.guildAccept(value('guild-id'));
      if (action === 'guild-leave') void this.client.guildLeave(value('guild-id'));
      if (action === 'guild-state') void this.client.guildState(value('guild-id'));
      if (action === 'room-create') void this.client.roomCreate(value('room-id'));
    });
  }

  private listen(target: EventTarget, type: string, handler: (event: Event) => void): void {
    target.addEventListener(type, handler);
    this.cleanups.push(() => target.removeEventListener(type, handler));
  }

  private async refresh(): Promise<void> {
    if (!this.client) return;
    await Promise.all([this.client.chatState(), this.client.roomState()]);
  }

  private render(state: MultiplayerSnapshot): void {
    this.status.textContent = state.connected ? 'Server xác thực: Đã kết nối' : 'Server xác thực: Chưa kết nối';
    this.chat.innerHTML = state.chat
      .map((m) => `<p><b>${this.escape(m.name)}</b>: ${this.escape(m.message)}</p>`).join('');
    this.party.innerHTML = state.party
      .map((m) => `<span>${this.escape(m.user_id)} · ${this.escape(m.role)}</span>`).join('');
    this.guild.innerHTML = state.guild
      .map((m) => `<span>${this.escape(m.user_id)} · ${this.escape(m.role)}</span>`).join('');
    this.rooms.innerHTML = state.rooms
      .map((r) => `<button type="button" data-room="${this.escape(r.room_id)}">${this.escape(r.room_id)}</button>`)
      .join('');
  }

  private escape(value: string): string {
    const div = document.createElement('div');
    div.textContent = value;
    return div.innerHTML;
  }

  dispose(): void {
    for (const cleanup of this.cleanups) cleanup();
    this.cleanups.length = 0;
  }
}
