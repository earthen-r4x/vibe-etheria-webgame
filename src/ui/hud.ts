import { bindFullscreen } from './fullscreen';
import type { AudioEngine } from '../core/audio';
import { HOTBAR_SLOTS } from '../core/bag';
import { ITEMS } from '../core/items';
import { SPELL_ORDER, xpToNext } from '../core/progression';
import { formatHour } from '../core/daynight';
import type { EventBus } from '../core/eventBus';
import { withPreset } from '../core/settings';
import type { GameSimulation } from '../core/simulation';
import type { AuthoritativeClient } from '../net/authoritative';
import type {
  ControlAction, ControlBindings, GameEvents, GamePhase, GameSnapshot, QualityName, RuntimeStats, Settings,
  ShadowQuality, TextureQuality,
} from '../core/types';
import { CharacterPanel } from './character-panel';
import { InventoryPanel, slotButton } from './inventory';
import { iconSvg } from './icons';
import { NEED_MESSAGES, SPELL_NAMES, STATUS_NAMES } from './labels';
import { Minimap } from './minimap';
import { MultiplayerPanel } from './multiplayer';
import { ChatBar } from './chat';
import { heldHtml, promptHtml, STATUS_ICONS } from './status-view';
import { decorateIcons, uiIcon, type UiIcon } from './ui-icons';

const SPELL_ICONS: UiIcon[] = ['flame', 'heart', 'snow'];
const CONTROL_LABELS: Record<ControlAction, string> = {
  moveForward: 'Đi tới', moveBack: 'Đi lùi', moveLeft: 'Đi trái', moveRight: 'Đi phải',
  jump: 'Nhảy', run: 'Chạy', sit: 'Ngồi / lăn', interact: 'Nhặt / tương tác',
  inventory: 'Túi đồ', character: 'Nhân vật', map: 'Bản đồ', pause: 'Tạm dừng',
  spell1: 'Phép 1', spell2: 'Phép 2', spell3: 'Phép 3',
  hotbar1: 'Ô cầm tay 1', hotbar2: 'Ô cầm tay 2', hotbar3: 'Ô cầm tay 3',
  hotbar4: 'Ô cầm tay 4', hotbar5: 'Ô cầm tay 5',
};
const CONTROL_KEYS = [
  ...Array.from({ length: 26 }, (_, i) => `Key${String.fromCharCode(65 + i)}`),
  ...Array.from({ length: 10 }, (_, i) => `Digit${i}`),
  'Space', 'Tab', 'Escape', 'ShiftLeft', 'ShiftRight',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
];
const keyLabel = (code: string): string => code.startsWith('Key') ? code.slice(3)
  : code.startsWith('Digit') ? code.slice(5)
  : ({ Space: 'Space', Tab: 'Tab', Escape: 'Esc', ShiftLeft: 'Shift trái', ShiftRight: 'Shift phải',
    ArrowUp: 'Mũi tên lên', ArrowDown: 'Mũi tên xuống', ArrowLeft: 'Mũi tên trái',
    ArrowRight: 'Mũi tên phải' } as Record<string, string>)[code] ?? code;

const byId = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
};

const PANELS = ['screen-map', 'screen-inventory', 'screen-character', 'screen-multiplayer'] as const;
/** Overlays Escape may close. */
const DIALOGS = ['screen-settings', 'screen-custom-settings', 'screen-account'] as const;

export class HudController {
  private readonly cleanups: (() => void)[] = [];
  private readonly minimap = new Minimap();
  private settings: Settings;
  private phase: GamePhase = 'menu';
  private mapDrawnAt = -100;
  private readonly inventory: InventoryPanel;
  private readonly character: CharacterPanel;
  private readonly multiplayer: MultiplayerPanel;
  private readonly chatBar: ChatBar;
  private barSignature = '';
  private readonly markup = new Map<string, string>();
  private runtimeStatsVisible = false;

  constructor(private readonly options: {
    bus: EventBus<GameEvents>;
    simulation: GameSimulation;
    audio: AudioEngine;
    settings: Settings;
    authoritative: AuthoritativeClient | null;
    onSettings: (settings: Settings) => void;
    /** Called when a panel opens so held keys stop moving the character. */
    onPanelOpen: () => void;
    onSelect: (index: number) => void;
    onCast: (index: number) => void;
  }) {
    const { bus, simulation, audio } = options;
    this.settings = options.settings;
    this.runtimeStatsVisible = options.settings.showRuntimeStats;
    this.cleanups.push(
      bus.on('state:changed', (s) => this.sync(s)),
      bus.on('phase:changed', (p) => this.syncPhase(p)),
      bus.on('sfx:play', (sfx) => audio.play(sfx)),
      bus.on('runtime:stats', (stats) => this.syncRuntimeStats(stats)),
      bus.on('notice', (n) => {
        if (n.type === 'gain') this.toast(`+${n.count}`, iconSvg(n.item), ITEMS[n.item].name);
        else this.toast(n.type === 'text' ? n.text : NEED_MESSAGES[n.reason]);
      }),
    );
    decorateIcons(document);
    this.inventory = new InventoryPanel(simulation);
    this.character = new CharacterPanel(simulation);
    this.multiplayer = new MultiplayerPanel(options.authoritative, bus);
    this.chatBar = new ChatBar(options.authoritative, bus);
    this.click('btn-character', () => this.togglePanel('screen-character'));
    this.click('btn-character-close', () => this.togglePanel('screen-character'));
    this.click('btn-multiplayer', () => this.togglePanel('screen-multiplayer'));
    this.click('btn-multiplayer-close', () => this.togglePanel('screen-multiplayer'));
    this.on(byId('hotbar'), 'pointerdown', (e) => {
      const slot = (e.target as HTMLElement).closest<HTMLElement>('[data-hot]');
      if (!slot) return;
      e.preventDefault();
      options.onSelect(Number(slot.dataset.hot));
    });
    this.on(byId('spellbar'), 'pointerdown', (e) => {
      const spell = (e.target as HTMLElement).closest<HTMLElement>('[data-cast]');
      if (!spell) return;
      e.preventDefault();
      options.onCast(Number(spell.dataset.cast));
    });
    this.click('btn-inventory', () => this.togglePanel('screen-inventory'));
    this.click('btn-inventory-close', () => this.togglePanel('screen-inventory'));

    const start = (): void => {
      audio.unlock();
      simulation.start();
    };
    this.click('btn-start', start);
    this.click('btn-respawn', start);
    this.click('btn-pause', () => simulation.togglePause());
    this.click('btn-resume', () => simulation.togglePause());
    this.click('btn-quit', () => simulation.quitToMenu());
    this.click('btn-mute', () => {
      audio.unlock();
      audio.toggleMute();
      this.syncMute();
    });
    this.click('btn-map', () => this.toggleMap());
    this.click('btn-map-close', () => this.toggleMap());
    for (const id of ['btn-settings', 'btn-menu-settings']) {
      this.click(id, () => (byId('screen-settings').hidden = false));
    }
    this.click('btn-custom-settings', () => {
      this.writeSettings();
      byId('screen-custom-settings').hidden = false;
    });
    this.click('btn-settings-close', () => (byId('screen-settings').hidden = true));
    this.click('btn-custom-settings-close', () => (byId('screen-custom-settings').hidden = true));
    this.on(window, 'keydown', (e) => {
      const key = e as KeyboardEvent;
      if (key.repeat || this.phase !== 'playing') return;
      if ((e.target as Element).closest?.('input:not([type="range"]):not([type="checkbox"]), textarea')) return;
      if (DIALOGS.some((id) => !byId(id).hidden)) return;
      if (key.code === this.settings.controls.map) this.toggleMap();
      if (key.code === this.settings.controls.inventory) this.togglePanel('screen-inventory');
      if (key.code === this.settings.controls.character) {
        key.preventDefault();
        this.togglePanel('screen-character');
      }
    });
    this.on(byId('settings-form'), 'input', (e) => {
      const field = e.target as HTMLInputElement;
      // Resizing the dialog mid-drag would move the slider from under the pointer.
      if (field.name === 'uiScale') this.showUiScale(Number(field.value));
      else if (field.name !== 'fullscreen') this.readSettings(field);
    });
    this.on(byId('settings-form'), 'change', (e) => {
      const field = e.target as HTMLInputElement;
      if (field.name !== 'uiScale') return;
      // Its own preference: it does not turn the graphics preset into "custom".
      this.settings = { ...this.settings, uiScale: Number(field.value) };
      this.showUiScale(this.settings.uiScale);
      this.options.onSettings(this.settings);
    });
    this.on(byId('settings-form'), 'submit', (e) => e.preventDefault());
    const screen = new AbortController();
    bindFullscreen(byId<HTMLFormElement>('settings-form').elements.namedItem('fullscreen') as HTMLInputElement, screen.signal);
    this.cleanups.push(() => screen.abort());
    this.on(byId('custom-settings-form'), 'input', (e) =>
      this.readSettings(e.target as HTMLInputElement | HTMLSelectElement));
    this.on(byId('custom-settings-form'), 'submit', (e) => e.preventDefault());

    this.renderControlBindings();
    this.writeSettings();
    this.syncMute();
    this.sync(simulation.getSnapshot());
  }

  setTouchActive(active: boolean): void {
    byId('app').dataset.touchActive = String(active);
  }

  private on(target: EventTarget, type: string, handler: (e: Event) => void): void {
    target.addEventListener(type, handler);
    this.cleanups.push(() => target.removeEventListener(type, handler));
  }

  private click(id: string, handler: () => void): void {
    this.on(byId(id), 'click', (e) => {
      (e.currentTarget as HTMLElement).blur(); // So Space does not re-press the button.
      handler();
    });
  }

  private toggleMap(): void {
    this.togglePanel('screen-map');
    if (!byId('screen-map').hidden) {
      this.minimap.draw(byId<HTMLCanvasElement>('bigmap'), this.options.simulation.getSnapshot(), 400);
    }
  }

  private togglePanel(id: (typeof PANELS)[number]): void {
    const panel = byId(id);
    const opening = panel.hidden;
    for (const other of PANELS) byId(other).hidden = true;
    panel.hidden = !opening;
    if (!opening) return;
    document.exitPointerLock?.();
    this.options.onPanelOpen();
    this.inventory.update(this.options.simulation.getSnapshot());
    this.character.update(this.options.simulation.getSnapshot());
  }

  /** Escape closes an open panel before it pauses the game. */
  closePanels(): boolean {
    let closed = false;
    for (const id of [...PANELS, ...DIALOGS]) {
      const panel = byId(id);
      if (!panel.hidden) closed = true;
      panel.hidden = true;
    }
    return closed;
  }

  /** Rewrite markup only when it changes, so buttons stay stable under a finger. */
  private html(id: string, markup: string): void {
    if (this.markup.get(id) === markup) return;
    this.markup.set(id, markup);
    byId(id).innerHTML = markup;
  }

  private toast(message: string, icon = '', label = ''): void {
    const list = byId('toasts');
    const line = document.createElement('p');
    line.textContent = message;
    if (icon) {
      line.insertAdjacentHTML('afterbegin', icon);
      line.setAttribute('aria-label', `${message} ${label}`);
      line.title = label;
    }
    list.append(line);
    while (list.children.length > 4) list.firstElementChild!.remove();
    window.setTimeout(() => line.remove(), 2600);
  }

  private syncSurvival(s: GameSnapshot): void {
    this.bar('hunger', s.survival.hunger, 100);
    this.bar('thirst', s.survival.thirst, 100);
    byId('hud-temp').textContent = `${s.survival.temperature.toFixed(1)}°`;
    this.html('hud-status', s.statuses.map((x) => {
      const [icon, tone] = STATUS_ICONS[x];
      return `<i class="${tone}" title="${STATUS_NAMES[x]}" aria-label="${STATUS_NAMES[x]}">${uiIcon(icon)}</i>`;
    }).join(''));

    const touch = byId('app').dataset.touchActive === 'true';
    this.html('hud-prompt', promptHtml(s, touch));
    this.html('btn-attack', heldHtml(s));
    byId('btn-interact').classList.toggle('ready', !!s.prompt && s.prompt.type !== 'node' && s.prompt.type !== 'structure');

    const craft = byId('hud-craft');
    craft.hidden = !s.crafting;
    if (s.crafting) {
      this.html('hud-craft', `${iconSvg(s.crafting.id)}<b>${Math.ceil(s.crafting.remaining)}s</b>`);
      craft.setAttribute('aria-label', `Đang chế tạo ${ITEMS[s.crafting.id].name}`);
    }
  }

  private syncBars(s: GameSnapshot): void {
    byId('hud-level').textContent = String(s.progression.level);
    const badge = byId('points-badge');
    badge.hidden = !s.progression.points;
    badge.textContent = String(s.progression.points);
    byId('xp-fill').style.width = `${(s.progression.xp / xpToNext(s.progression.level)) * 100}%`;
    this.bar('mana', Math.floor(s.mana), s.maxMana);
    const [pose, poseName]: [UiIcon, string] = s.inCombat ? ['roll', 'Lăn'] : s.sitting ? ['stand', 'Đứng'] : ['sit', 'Ngồi'];
    this.html('btn-sit', uiIcon(pose));
    byId('btn-sit').setAttribute('aria-label', poseName);
    this.html('clock-icon', uiIcon(s.timeOfDay >= 6 && s.timeOfDay < 18 ? 'sun' : 'moon'));

    const cooldowns = SPELL_ORDER.map((k) => Math.ceil(s.cooldowns[k]));
    const hot = s.slots.slice(0, HOTBAR_SLOTS);
    const signature = JSON.stringify([hot, s.selected, s.progression.spells, cooldowns]);
    if (signature === this.barSignature) return;
    this.barSignature = signature;
    byId('hotbar').innerHTML = hot
      .map((slot, i) => slotButton(slot, `data-hot="${i}" aria-pressed="${s.selected === i}"`, String(i + 1)))
      .join('');
    byId('spellbar').innerHTML = SPELL_ORDER
      .map((key, i) => (s.progression.spells[key]
        ? `<button type="button" class="spell ${key}" data-cast="${i}" aria-label="${SPELL_NAMES[key][0]}" title="${SPELL_NAMES[key][0]}">${uiIcon(SPELL_ICONS[i])}<small>${cooldowns[i] || SPELL_NAMES[key][1]}</small></button>`
        : ''))
      .join('');
  }

  private showUiScale(scale: number): void {
    byId('ui-scale-value').textContent = `${Math.round(scale * 100)}%`;
  }

  private writeSettings(): void {
    this.showUiScale(this.settings.uiScale);
    for (const [key, value] of Object.entries(this.settings)) {
      for (const form of ['settings-form', 'custom-settings-form']) {
        const field = document.querySelector<HTMLInputElement | HTMLSelectElement>(`#${form} [name="${key}"]`);
        if (!field) continue;
        if (field instanceof HTMLInputElement && field.type === 'checkbox') field.checked = Boolean(value);
        else field.value = String(value);
      }

    }
    for (const action of Object.keys(this.settings.controls) as ControlAction[]) {
      const field = document.querySelector<HTMLSelectElement>(
        `#custom-settings-form [name="control-${action}"]`,
      );
      if (field) field.value = this.settings.controls[action];
    }

  }

  private syncRuntimeStats(stats: RuntimeStats): void {
    const panel = byId('runtime-stats');
    panel.hidden = !this.runtimeStatsVisible;
    if (panel.hidden) return;
    byId('stat-fps').textContent = String(stats.fps);
    byId('stat-frame').textContent = `${stats.frameMs} ms`;
    byId('stat-ping').textContent = stats.pingMs ? `${stats.pingMs} ms` : '-- ms';
    byId('stat-loss').textContent = `${stats.lossPercent.toFixed(1)}%`;
    byId('stat-server').textContent = stats.serverConnected ? 'OK' : '--';
  }

  private renderControlBindings(): void {
      const root = byId('control-bindings');
      root.innerHTML = (Object.keys(CONTROL_LABELS) as ControlAction[])
        .map((action) => `<label>${CONTROL_LABELS[action]}<select name="control-${action}">${CONTROL_KEYS
          .map((code) => `<option value="${code}">${keyLabel(code)}</option>`).join('')}</select></label>`)
        .join('');
  }

  private readSettings(field: HTMLInputElement | HTMLSelectElement): void {
    if (field.name.startsWith('control-')) {
      const action = field.name.slice(8) as ControlAction;
      const previous = this.settings.controls[action];
      const controls = { ...this.settings.controls, [action]: field.value } as ControlBindings;
      const duplicate = (Object.keys(controls) as ControlAction[])
        .find((other) => other !== action && controls[other] === field.value);
      if (duplicate) controls[duplicate] = previous;
      this.settings = { ...this.settings, controls };
      this.writeSettings();
      this.options.onSettings(this.settings);
      return;
    }
    if (field.name === 'showRuntimeStats') {
      this.runtimeStatsVisible = field instanceof HTMLInputElement && field.checked;
      byId('runtime-stats').hidden = !this.runtimeStatsVisible;
    }
    const key = field.name as keyof Settings;
    if (key === 'quality') {
      const quality = field.value as QualityName;
      this.settings = withPreset(this.settings, quality);
      this.writeSettings();
    } else if (key === 'shadowQuality') {
      const shadowQuality = field.value as ShadowQuality;
      this.settings = {
        ...this.settings, quality: 'custom', shadowQuality, shadows: shadowQuality !== 'off',
      };
      this.writeSettings();
    } else if (key === 'textureQuality') {
      this.settings = {
        ...this.settings, quality: 'custom', textureQuality: field.value as TextureQuality,
      };
      this.writeSettings();
    } else {
      const value = field instanceof HTMLInputElement && field.type === 'checkbox'
        ? field.checked : Number(field.value);
      this.settings = { ...this.settings, quality: 'custom', [key]: value };
      this.writeSettings();
    }
    this.options.onSettings(this.settings);
  }

  private syncMute(): void {
    byId('btn-mute').textContent = this.options.audio.isMuted() ? 'Âm thanh: Tắt' : 'Âm thanh: Bật';
  }

  private bar(id: string, value: number, max: number): void {
    byId(`${id}-fill`).style.width = `${(value / max) * 100}%`;
    byId(`${id}-text`).textContent = String(Math.ceil(value));
  }

  private sync(s: GameSnapshot): void {
    this.options.audio.setEnvironment(s.timeOfDay, s.weather.intensity);
    const p = s.player;
    this.bar('hp', p.hp, p.maxHp);
    this.bar('stamina', p.stamina, p.maxStamina);
    byId('stamina-bar').classList.toggle('exhausted', p.exhausted);
    byId('hud-clock').textContent = formatHour(s.timeOfDay);
    const quest = s.questTracker.quests.find((q) => q.id === s.questTracker.activeId);
    const line = byId('hud-quest');
    line.hidden = !quest;
    if (quest && line.textContent !== quest.description) line.textContent = quest.description;
    this.syncSurvival(s);
    this.syncBars(s);
    this.inventory.update(s);
    this.character.update(s);
    if (s.phase !== 'menu' && Math.abs(s.tick - this.mapDrawnAt) >= 6) {
      this.mapDrawnAt = s.tick;
      this.minimap.draw(byId<HTMLCanvasElement>('minimap'), s, 110);
    }
    this.syncPhase(s.phase);
  }

  private syncPhase(phase: GamePhase): void {
    if (phase === this.phase && phase !== 'menu') return;
    this.phase = phase;
    byId('hud').hidden = phase === 'menu';
    byId('screen-menu').hidden = phase !== 'menu';
    byId('screen-pause').hidden = phase !== 'paused';
    byId('screen-dead').hidden = phase !== 'dead';
    byId('app').dataset.phase = phase;
    if (phase === 'playing') for (const id of DIALOGS) byId(id).hidden = true;
    if (phase !== 'playing') {
      for (const id of PANELS) byId(id).hidden = true;
      if (document.pointerLockElement) document.exitPointerLock();
    }
  }

  dispose(): void {
    this.inventory.dispose();
    this.character.dispose();
    this.multiplayer.dispose();
    this.chatBar.dispose();
    for (const cleanup of this.cleanups) cleanup();
    this.cleanups.length = 0;
  }
}
