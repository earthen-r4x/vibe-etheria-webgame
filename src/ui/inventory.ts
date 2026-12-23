import { backpackSlots, BAG_SLOTS, HOTBAR_SLOTS, MAX_BACKPACK_SLOTS, type Slot } from '../core/bag';
import { itemDef, RECIPES, type EquipSlot, type ItemId } from '../core/items';
import type { GameSimulation } from '../core/simulation';
import type { GameSnapshot } from '../core/types';
import { iconSvg } from './icons';
import { describeItem, RARITY_NAMES, SLOT_NAMES } from './labels';
import { uiIcon } from './ui-icons';

const EQUIP_HINTS: Record<EquipSlot, ItemId> = {
  head: 'iron_helmet', body: 'iron_armor', legs: 'iron_greaves', feet: 'hide_boots', back: 'backpack',
};
const STATION_NAMES = { campfire: 'lửa trại', furnace: 'lò nung' };

export function slotButton(slot: Slot, attrs: string, label = ''): string {
  if (!slot) return `<button type="button" class="slot" ${attrs}><em>${label}</em></button>`;
  const def = itemDef(slot.id);
  return `<button type="button" class="slot ${def.rarity}" ${attrs} title="${def.name}" aria-label="${def.name}">${iconSvg(slot.id)}<em>${label}</em>${slot.n > 1 ? `<b>${slot.n}</b>` : ''}</button>`;
}

/** Slot grid, equipment and crafting. Rebuilt only when its contents change. */
export class InventoryPanel {
  private signature = '';
  private picked: number | null = null;
  private hovered: number | null = null;
  private recipe: ItemId = RECIPES[0].id;
  private dragCandidate: { index: number; pointerId: number; x: number; y: number; dragging: boolean } | null = null;
  private longPress: number | null = null;
  private suppressClick = false;
  private readonly panel = document.getElementById('screen-inventory')!;
  private readonly bagEl = document.getElementById('inv-bag')!;
  private readonly craftEl = document.getElementById('inv-craft')!;

  private readonly handleClick = (event: Event): void => {
    if (this.suppressClick) return;
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!button) return;
    const { slot, equip, recipe, action, tab } = button.dataset;
    if (tab) {
      this.panel.dataset.tab = tab;
    } else if (slot !== undefined) {
      const index = Number(slot);
      if (this.picked === null) this.picked = this.sim.bag.slots[index] ? index : null;
      else {
        if (this.picked !== index) this.sim.moveSlot(this.picked, index);
        this.picked = null;
      }
    } else if (equip) {
      this.sim.unequip(equip as EquipSlot);
    } else if (recipe) {
      this.recipe = recipe as ItemId;
    } else if (action === 'craft') {
      this.sim.craft(this.recipe);
    } else if (action && this.picked !== null) {
      if (action === 'use') this.sim.useSlot(this.picked);
      else this.sim.dropSlot(this.picked);
      this.picked = null;
    }
    this.signature = '';
    this.update(this.sim.getSnapshot());
  };

  private readonly handlePointerDown = (event: PointerEvent): void => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-slot]');
    if (!button) return;
    const index = Number(button.dataset.slot);
    this.dragCandidate = { index, pointerId: event.pointerId, x: event.clientX, y: event.clientY, dragging: false };
    window.clearTimeout(this.longPress ?? 0);
    this.longPress = window.setTimeout(() => {
      if (!this.dragCandidate) return;
      this.hovered = index;
      this.signature = '';
      this.update(this.sim.getSnapshot());
    }, 450);
  };

  private readonly handlePointerMove = (event: PointerEvent): void => {
    const drag = this.dragCandidate;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (!drag.dragging && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 8) {
      drag.dragging = true;
      this.panel.classList.add('dragging');
    }
    if (drag.dragging) event.preventDefault();
  };

  private readonly handlePointerUp = (event: PointerEvent): void => {
    const drag = this.dragCandidate;
    if (!drag || drag.pointerId !== event.pointerId) return;
    window.clearTimeout(this.longPress ?? 0);
    this.longPress = null;
    this.dragCandidate = null;
    this.panel.classList.remove('dragging');
    if (!drag.dragging) return;
    this.suppressClick = true;
    const over = document.elementFromPoint(event.clientX, event.clientY);
    const target = over?.closest<HTMLButtonElement>('button[data-slot]');
    if (target && this.panel.contains(target)) {
      const to = Number(target.dataset.slot);
      if (to !== drag.index) this.sim.moveSlot(drag.index, to);
    } else if (over && !this.panel.contains(over)) {
      this.sim.dropSlot(drag.index);
    }
    this.picked = null;
    this.signature = '';
    this.update(this.sim.getSnapshot());
    window.setTimeout(() => (this.suppressClick = false), 0);
  };

  private readonly handlePointerOver = (event: PointerEvent): void => {
    if (event.pointerType !== 'mouse') return;
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-slot]');
    const next = button ? Number(button.dataset.slot) : null;
    if (next === this.hovered) return;
    this.hovered = next;
    this.signature = '';
    this.update(this.sim.getSnapshot());
  };

  private readonly handlePointerLeave = (): void => {
    if (this.hovered === null) return;
    this.hovered = null;
    this.signature = '';
    this.update(this.sim.getSnapshot());
  };

  constructor(private readonly sim: GameSimulation) {
    this.panel.addEventListener('click', this.handleClick);
    this.panel.addEventListener('pointerdown', this.handlePointerDown);
    this.panel.addEventListener('pointerover', this.handlePointerOver);
    this.panel.addEventListener('pointerleave', this.handlePointerLeave);
    window.addEventListener('pointermove', this.handlePointerMove, { passive: false });
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
  }

  update(s: GameSnapshot): void {
    if (this.panel.hidden) {
      this.picked = null;
      this.hovered = null;
      return;
    }
    const craftingLeft = s.crafting ? Math.ceil(s.crafting.remaining * 10) : 0;
    const signature = JSON.stringify([s.slots, s.equipment, s.stations, craftingLeft, this.picked, this.hovered, this.recipe]);
    if (signature === this.signature) return;
    this.signature = signature;
    this.renderBag(s);
    this.renderCraft(s);
  }

  private renderBag(s: GameSnapshot): void {
    const cell = (i: number): string =>
      slotButton(s.slots[i] ?? null, `data-slot="${i}" aria-pressed="${this.picked === i}"`, i < HOTBAR_SLOTS ? String(i + 1) : '');
    const range = (from: number, n: number): string => Array.from({ length: n }, (_, i) => cell(from + i)).join('');
    // Open slots, then one locked row for the next level.
    const open = backpackSlots(s.equipment.back);
    const extra = range(HOTBAR_SLOTS + BAG_SLOTS, open)
      + (open < MAX_BACKPACK_SLOTS ? '<div class="slot locked"><em>🔒</em></div>'.repeat(5) : '');

    const equipment = (Object.keys(SLOT_NAMES) as EquipSlot[]).map((key) => {
      const id = s.equipment[key];
      if (id) return slotButton({ id, n: 1 }, `data-equip="${key}"`);
      // An empty slot shows a faded picture of what goes there.
      return `<button type="button" class="slot empty-gear" data-equip="${key}" aria-label="${SLOT_NAMES[key]}" title="${SLOT_NAMES[key]}">${iconSvg(EQUIP_HINTS[key])}</button>`;
    }).join('');

    const detailIndex = this.hovered ?? this.picked;
    const stack = detailIndex === null ? null : s.slots[detailIndex];
    let detail = '<p class="empty">Chạm một ô, rồi chạm ô khác để di chuyển. Chạm đồ đang mặc để cởi.</p>';
    if (stack) {
      const def = itemDef(stack.id);
      const verb = def.equip ? 'Trang bị' : def.place ? 'Đặt' : def.use ? 'Dùng' : '';
      detail = `<p><strong>${def.name}</strong> <small>${RARITY_NAMES[def.rarity]}</small><br><small>${describeItem(def)}</small><br><small>Xếp chồng tối đa ${def.stack}</small></p>
        ${this.hovered === null || this.hovered === this.picked ? `${verb ? `<button type="button" class="act" data-action="use">${verb}</button>` : ''}
        <button type="button" class="act" data-action="drop">Vứt bỏ</button>` : ''}`;
    }

    this.bagEl.innerHTML = `<div class="equip">${equipment}</div>
      <p class="stats"><span title="Giáp" aria-label="Giáp">${uiIcon('shield')} ${s.defense}</span> <span title="Giữ ấm" aria-label="Giữ ấm">${uiIcon('flame')} ${s.warmth}</span></p>
      <h3>Ô cầm tay</h3><div class="grid">${range(0, HOTBAR_SLOTS)}</div>
      <h3>Trong túi</h3><div class="grid">${range(HOTBAR_SLOTS, BAG_SLOTS)}</div>
      <h3>Ba lô ${open}/${MAX_BACKPACK_SLOTS} ô${s.equipment.back ? '' : ' (chế tạo ba lô để mở)'}</h3><div class="grid">${extra}</div>
      <div class="detail">${detail}</div>`;
  }

  private renderCraft(s: GameSnapshot): void {
    const have = (id: string): number => s.inventory[id as ItemId] ?? 0;
    const affordable = (r: (typeof RECIPES)[number]): boolean =>
      Object.entries(r.cost).every(([id, n]) => have(id) >= n);
    const grid = RECIPES.map((r) => slotButton({ id: r.id, n: 1 },
      `data-recipe="${r.id}" aria-pressed="${this.recipe === r.id}" data-ready="${affordable(r)}"`)).join('');

    const r = RECIPES.find((x) => x.id === this.recipe)!;
    const def = itemDef(r.id);
    const parts = Object.entries(r.cost).map(([id, n]) => {
      const need = itemDef(id as ItemId);
      return `<span class="part ${have(id) >= n ? '' : 'short'}">${iconSvg(id as ItemId)}<small>${need.name}<br>${have(id)}/${n}</small></span>`;
    }).join('<i>+</i>');
    const stationOk = !r.station || s.stations[r.station];
    const progress = s.crafting ? 100 * (1 - s.crafting.remaining / s.crafting.total) : 0;
    const worn = !r.from || s.equipment.back === r.from;
    const ready = affordable(r) && stationOk && worn && !s.crafting;

    this.craftEl.innerHTML = `<div class="grid recipes">${grid}</div>
      <div class="bench">
        <p><strong>${def.name}</strong> <small>${describeItem(def)}</small></p>
        <div class="parts">${parts}</div>
        ${r.station ? `<p><small class="${stationOk ? '' : 'short'}">Cần đứng cạnh ${STATION_NAMES[r.station]}</small></p>` : ''}
        ${r.from ? `<p><small class="${worn ? '' : 'short'}">Cần đang đeo ${itemDef(r.from).name}</small></p>` : ''}
        ${s.crafting ? `<div class="track craftbar"><i style="width:${progress}%"></i></div><small>Đang chế tạo ${itemDef(s.crafting.id).name}…</small>` : ''}
        <button type="button" class="primary-btn" data-action="craft" ${ready ? '' : 'disabled'}>Chế tạo · ${r.seconds} giây</button>
      </div>`;
  }

  dispose(): void {
    this.panel.removeEventListener('click', this.handleClick);
    this.panel.removeEventListener('pointerdown', this.handlePointerDown);
    this.panel.removeEventListener('pointerover', this.handlePointerOver);
    this.panel.removeEventListener('pointerleave', this.handlePointerLeave);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    window.clearTimeout(this.longPress ?? 0);
  }
}
