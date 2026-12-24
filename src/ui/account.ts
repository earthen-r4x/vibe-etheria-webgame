import type { EventBus } from '../core/eventBus';
import type { GameEvents } from '../core/types';
import type { CloudSync } from '../net/cloud';

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

/** Sign-in dialog, plus the moments worth saving at. */
export class AccountPanel {
  private readonly cleanups: (() => void)[] = [];

  constructor(private readonly cloud: CloudSync, bus: EventBus<GameEvents>) {
    const on = (target: EventTarget, type: string, handler: (e: Event) => void): void => {
      target.addEventListener(type, handler);
      this.cleanups.push(() => target.removeEventListener(type, handler));
    };
    byId('btn-account').hidden = false;
    on(byId('btn-account'), 'click', () => (byId('screen-account').hidden = false));
    on(byId('btn-account-close'), 'click', () => (byId('screen-account').hidden = true));
    on(byId('btn-save-now'), 'click', () => void cloud.save());
    on(byId('btn-sign-out'), 'click', () => void cloud.signOut());
    on(byId('account-form'), 'submit', (e) => {
      e.preventDefault();
      const form = e.currentTarget as HTMLFormElement;
      const email = (form.elements.namedItem('email') as HTMLInputElement).value.trim();
      const password = form.elements.namedItem('password') as HTMLInputElement;
      const up = (e as SubmitEvent).submitter?.getAttribute('value') === 'up';
      void (up ? cloud.signUp(email, password.value) : cloud.signIn(email, password.value))
        .then(() => (password.value = ''));
    });
    on(byId('name-form'), 'submit', (e) => {
      e.preventDefault();
      const input = (e.currentTarget as HTMLFormElement).elements.namedItem('player') as HTMLInputElement;
      void cloud.rename(input.value);
      input.blur();
    });
    on(document, 'visibilitychange', () => document.hidden && void cloud.save());
    this.cleanups.push(bus.on('phase:changed', (phase) => {
      if (phase !== 'playing') void cloud.save();
    }));

    cloud.onChange = () => this.sync();
    this.sync();
    void cloud.restore();
  }

  private sync(): void {
    const { email, name, busy, message } = this.cloud.state;
    byId('name-form').hidden = !email;
    const player = byId<HTMLFormElement>('name-form').elements.namedItem('player') as HTMLInputElement;
    if (document.activeElement !== player) player.value = name;
    byId('account-form').hidden = !!email;
    byId('account-signed').hidden = !email;
    byId('btn-account').textContent = email ? 'Tài khoản' : 'Đăng nhập';
    byId('account-status').textContent = email ? `${email}${message ? ` · ${message}` : ''}` : 'Đang chơi khách: tiến trình không được lưu';
    byId('account-message').textContent = busy ? 'Đang xử lý…' : message;
    for (const b of byId('screen-account').querySelectorAll<HTMLButtonElement>('button')) b.disabled = busy && b.id !== 'btn-account-close';
  }

  dispose(): void {
    this.cloud.dispose();
    for (const cleanup of this.cleanups) cleanup();
  }
}
