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
  private readonly rooms = byId('room-list');
  private readonly status = byId('multiplayer-status');

  constructor(
    private readonly client: AuthoritativeClient | null,
    bus: EventBus<GameEvents>,
  ) {
    this.cleanups.push(bus.on('multiplayer:changed', (state) => this.render(state)));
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
      if (action === 'room-create') void this.client.roomCreate(value('room-id'));
    });
  }

  private listen(target: EventTarget, type: string, handler: (event: Event) => void): void {
    target.addEventListener(type, handler);
    this.cleanups.push(() => target.removeEventListener(type, handler));
  }

  private async refresh(): Promise<void> {
    if (!this.client) return;
    await this.client.roomState();
  }

  private render(state: MultiplayerSnapshot): void {
    this.status.textContent = state.connected ? 'Server xác thực: Đã kết nối' : 'Server xác thực: Chưa kết nối';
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
