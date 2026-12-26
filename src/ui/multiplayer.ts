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

  private shown = '';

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
      const edit = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-rename], [data-delete]');
      if (edit && this.client) {
        const { rename, delete: remove } = edit.dataset;
        if (rename !== undefined) {
          const name = window.prompt(`Tên mới cho phòng “${rename}”`, rename);
          if (name?.trim()) void this.client.roomRename(rename, name).then((r) => this.report(r));
        } else if (window.confirm(`Xóa phòng “${remove}”? Công trình và chat của phòng sẽ mất.`)) {
          void this.client.roomDelete(remove!).then((r) => this.report(r));
        }
        return;
      }
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-multi]');
      if (!button || !this.client) return;
      const action = button.dataset.multi;
      const value = (id: string): string => byId<HTMLInputElement>(id).value.trim();
      if (action === 'refresh') void this.refresh();
      if (action === 'room-create') {
        const input = byId<HTMLInputElement>('room-id');
        void this.client.openRoom(value('room-id')).then((response) => {
          if (response.ok === false) this.status.textContent = response.error?.message ?? 'Không tạo được phòng';
          else input.value = '';
        });
      }
    });
    this.listen(byId('btn-multiplayer'), 'click', () => void this.refresh());
  }

  private report(response: { ok?: boolean; error?: { message?: string } }): void {
    if (response.ok === false) this.status.textContent = response.error?.message ?? 'Không làm được, hãy thử lại';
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
    // One line per name, always offering the shared world and where we are now.
    const current = state.roomId ?? 'world';
    const names = [...new Set(['world', current, ...state.rooms.map((r) => r.room_id)])];
    const mine = new Set(state.rooms.filter((r) => r.mine).map((r) => r.room_id));
    const signature = JSON.stringify([names, current, state.connected, [...mine]]);
    // Redrawing on every server answer would swallow clicks.
    if (signature === this.shown) return;
    this.shown = signature;
    this.rooms.innerHTML = names.map((name) => {
      const here = state.connected && name === current;
      const id = this.escape(name);
      const enter = `<button type="button" data-room="${id}"${here ? ' aria-current="true" disabled' : ''}>`
        + `<span>${id}</span><small>${here ? 'Đang ở đây' : 'Vào'}</small></button>`;
      const manage = mine.has(name) && name !== 'world'
        ? `<button type="button" class="act" data-rename="${id}" aria-label="Đổi tên phòng ${id}">Đổi tên</button>`
          + `<button type="button" class="act" data-delete="${id}" aria-label="Xóa phòng ${id}">Xóa</button>`
        : '';
      return `<div class="room-row">${enter}${manage}</div>`;
    }).join('');
  }

  private escape(value: string): string {
    const div = document.createElement('div');
    div.textContent = value;
    return div.innerHTML.replaceAll('"', '&quot;');
  }

  dispose(): void {
    for (const cleanup of this.cleanups) cleanup();
    this.cleanups.length = 0;
  }
}
