import type { InputState } from './types';
import type { ControlBindings } from './types';
import { DEFAULT_CONTROL_BINDINGS } from './settings';

const LOOK_SPEED = 0.0026;

/** Keyboard, mouse (pointer lock or drag) and touch joystick/swipe input. */
export class InputManager {
  private readonly keys = new Set<string>();
  private lookX = 0;
  private lookY = 0;
  private zoom = 0;
  private jump = false;
  private dodge = false;
  private attack = false;
  private interact = false;
  private sit = false;
  private select: number | null = null;
  private cast: number | null = null;
  /** Pointers currently holding an attack. */
  private readonly attackHeld = new Set<number>();
  private pause = false;
  private stickX = 0;
  private stickZ = 0;
  private stickPointer: number | null = null;
  private runToggle = false;
  private readonly looks = new Map<number, { x: number; y: number }>();
  private touchActive = false;
  private readonly cleanups: (() => void)[] = [];
  sensitivity = 1;
  invertY = false;
  private controls: ControlBindings = { ...DEFAULT_CONTROL_BINDINGS };
  /** Set by the UI so clicks and keys only act during play. */
  isPlaying: () => boolean = () => true;
  /** Lets the UI consume Escape (closing a panel) instead of pausing. */
  interceptEscape: () => boolean = () => false;

  constructor(private readonly options: {
    stage: HTMLElement;
    touchRoot: HTMLElement;
    onTouchModeChange?: (active: boolean) => void;
  }) {
    const { stage, touchRoot } = options;

    this.listen(window, 'keydown', (e: KeyboardEvent) => {
      // Typing (chat, room names) must not move the character.
      if ((e.target as Element | null)?.closest?.('input:not([type="range"]):not([type="checkbox"]), textarea')) {
        this.keys.clear();
        return;
      }
      this.setTouch(false);
      if (e.code === this.controls.pause) {
        if (!e.repeat && !(e.code === 'Escape' && this.interceptEscape())) this.pause = true;
        return;
      }
      if (!this.isPlaying()) return;
      if (e.code === 'Tab') return;
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (!e.repeat && e.code === this.controls.jump) this.jump = true;
      if (!e.repeat && e.code === this.controls.sit) this.sit = true;
      const hotbar = (['hotbar1', 'hotbar2', 'hotbar3', 'hotbar4', 'hotbar5'] as const)
        .findIndex((action) => e.code === this.controls[action]);
      if (hotbar >= 0) this.select = hotbar;
      const spell = (['spell1', 'spell2', 'spell3'] as const)
        .findIndex((action) => e.code === this.controls[action]);
      if (!e.repeat && spell >= 0) this.cast = spell;
      if (!e.repeat && e.code === this.controls.interact) this.interact = true;
      this.keys.add(e.code);
    });
    this.listen(window, 'keyup', (e: KeyboardEvent) => this.keys.delete(e.code));
    this.listen(window, 'blur', () => this.clear());
    this.listen(window, 'pointerdown', (e: PointerEvent) => {
      if (e.pointerType === 'touch') this.setTouch(true);
      else if (e.pointerType === 'mouse') this.setTouch(false);
    });

    this.listen(stage, 'contextmenu', (e: Event) => e.preventDefault());
    this.listen(stage, 'pointerdown', (e: PointerEvent) => {
      if (!this.isPlaying()) return;
      if (e.pointerType === 'mouse') {
        if (e.button === 0) {
          this.attack = true;
          this.attackHeld.add(e.pointerId);
        }
        if (document.pointerLockElement === stage) return;
        // Rejected in some embeds; drag-to-look below still works.
        stage.requestPointerLock?.()?.catch(() => {});
      }
      this.looks.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    this.listen(window, 'pointermove', (e: PointerEvent) => {
      if (document.pointerLockElement === stage) {
        this.addLook(e.movementX, e.movementY);
        return;
      }
      const last = this.looks.get(e.pointerId);
      if (!last) return;
      const other = [...this.looks].find(([id]) => id !== e.pointerId)?.[1];
      if (other) {
        // Two fingers: pinch to zoom.
        const before = Math.hypot(last.x - other.x, last.y - other.y);
        const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
        this.zoom += (before - after) * 0.03;
      } else {
        this.addLook(e.clientX - last.x, e.clientY - last.y);
      }
      this.looks.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    const release = (e: PointerEvent): void => {
      this.looks.delete(e.pointerId);
      this.attackHeld.delete(e.pointerId);
    };
    this.listen(window, 'pointerup', release);
    this.listen(window, 'pointercancel', release);
    this.listen(stage, 'wheel', (e: WheelEvent) => {
      e.preventDefault();
      this.zoom += Math.sign(e.deltaY) * 0.8;
    }, { passive: false });
    this.listen(document, 'pointerlockchange', () => {
      if (!document.pointerLockElement && this.isPlaying()) this.pause = true;
    });

    this.bindStick(touchRoot);
    this.bindTouchButton(touchRoot, '#btn-interact', () => (this.interact = true));
    this.bindTouchButton(touchRoot, '#btn-attack', () => (this.attack = true));
    const swing = touchRoot.querySelector<HTMLElement>('#btn-attack');
    if (swing) this.listen(swing, 'pointerdown', (e: PointerEvent) => this.attackHeld.add(e.pointerId));
    this.bindTouchButton(touchRoot, '#btn-sit', () => (this.sit = true));
    this.bindTouchButton(touchRoot, '#btn-jump', () => (this.jump = true));
    this.bindTouchButton(touchRoot, '#btn-run', (button) => {
      this.runToggle = !this.runToggle;
      button.setAttribute('aria-pressed', String(this.runToggle));
    });
  }

  private listen<E extends Event>(
    target: EventTarget,
    type: string,
    handler: (e: E) => void,
    opts?: AddEventListenerOptions,
  ): void {
    target.addEventListener(type, handler as EventListener, opts);
    this.cleanups.push(() => target.removeEventListener(type, handler as EventListener, opts));
  }

  private bindStick(root: HTMLElement): void {
    const base = root.querySelector<HTMLElement>('#stick');
    const knob = root.querySelector<HTMLElement>('#stick-knob');
    const zone = root.querySelector<HTMLElement>('#move-zone');
    if (!base || !knob || !zone) return;
    // Pointer positions are screen pixels; styles are in the scaled interface's pixels.
    const scale = (): number => base.getBoundingClientRect().width / base.offsetWidth || 1;
    const move = (e: PointerEvent): void => {
      if (e.pointerId !== this.stickPointer) return;
      const rect = base.getBoundingClientRect();
      const max = rect.width * 0.38;
      let x = e.clientX - rect.left - rect.width / 2;
      let y = e.clientY - rect.top - rect.height / 2;
      const len = Math.hypot(x, y);
      if (len > max) {
        x *= max / len;
        y *= max / len;
      }
      const z = scale();
      knob.style.transform = `translate(${x / z}px, ${y / z}px)`;
      this.stickX = x / max;
      this.stickZ = -y / max;
    };
    const end = (e: PointerEvent): void => {
      if (e.pointerId !== this.stickPointer) return;
      this.stickPointer = null;
      this.stickX = this.stickZ = 0;
      knob.style.transform = '';
      base.classList.remove('active');
      base.style.left = '';
      base.style.top = '';
      base.style.bottom = '';
    };
    this.listen(zone, 'pointerdown', (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return;
      e.preventDefault();
      this.stickPointer = e.pointerId;
      const s = base.offsetWidth || 104;
      const z = scale();
      base.style.left = `${e.clientX / z - s / 2}px`;
      base.style.top = `${e.clientY / z - s / 2}px`;
      base.style.bottom = 'auto';
      base.classList.add('active');
      zone.setPointerCapture?.(e.pointerId);
      move(e);
    });
    this.listen(zone, 'pointermove', move);
    this.listen(zone, 'pointerup', end);
    this.listen(zone, 'pointercancel', end);
  }

  private bindTouchButton(root: HTMLElement, selector: string, press: (button: HTMLElement) => void): void {
    const button = root.querySelector<HTMLElement>(selector);
    if (!button) return;
    this.listen(button, 'pointerdown', (e: PointerEvent) => {
      e.preventDefault();
      press(button);
    });
  }

  private addLook(dx: number, dy: number): void {
    this.lookX += dx * LOOK_SPEED * this.sensitivity;
    this.lookY += dy * LOOK_SPEED * this.sensitivity * (this.invertY ? -1 : 1);
  }

  applyControls(controls: ControlBindings): void {
    this.controls = { ...controls };
  }

  private setTouch(active: boolean): void {
    if (this.touchActive === active) return;
    this.touchActive = active;
    this.options.onTouchModeChange?.(active);
  }

  clear(): void {
    this.keys.clear();
    this.looks.clear();
    this.jump = this.dodge = this.attack = this.interact = false;
    this.stickX = this.stickZ = 0;
    this.sit = false;
    this.select = this.cast = null;
    this.attackHeld.clear();
    this.lookX = this.lookY = this.zoom = 0;
  }

  /** Touch HUD buttons (hotbar, spells) feed the same one-shot channel. */
  pressSelect(index: number): void {
    this.select = index;
  }

  pressCast(index: number): void {
    this.cast = index;
  }

  /** One-shot presses and look deltas are consumed by the first fixed step that reads them. */
  readState(): InputState {
    const has = (...codes: string[]): number => (codes.some((c) => this.keys.has(c)) ? 1 : 0);
    const state: InputState = {
      moveX: has(this.controls.moveRight, 'ArrowRight') - has(this.controls.moveLeft, 'ArrowLeft') + this.stickX,
      moveZ: has(this.controls.moveForward, 'ArrowUp') - has(this.controls.moveBack, 'ArrowDown') + this.stickZ,
      run: this.runToggle || has(this.controls.run) === 1,
      jump: this.jump,
      dodge: this.dodge,
      attack: this.attack,
      interact: this.interact,
      attackHeld: this.attackHeld.size > 0,
      sit: this.sit,
      select: this.select,
      cast: this.cast,
      lookX: this.lookX,
      lookY: this.lookY,
      zoom: this.zoom,
      pausePressed: this.pause,
    };
    this.jump = this.dodge = this.attack = this.interact = this.pause = this.sit = false;
    this.select = this.cast = null;
    this.lookX = this.lookY = this.zoom = 0;
    return state;
  }

  dispose(): void {
    for (const cleanup of this.cleanups) cleanup();
    this.cleanups.length = 0;
  }
}
