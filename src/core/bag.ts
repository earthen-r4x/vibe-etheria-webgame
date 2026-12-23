import { itemDef, type EquipSlot, type ItemId, type Recipe } from './items';

export const HOTBAR_SLOTS = 5;
export const BAG_SLOTS = 10;
export const MAX_BACKPACK_SLOTS = 25;
const BASE = HOTBAR_SLOTS + BAG_SLOTS;

export interface Stack {
  id: ItemId;
  n: number;
}
export type Slot = Stack | null;
export type Equipment = Record<EquipSlot, ItemId | null>;

const emptyEquipment = (): Equipment => ({ head: null, body: null, legs: null, feet: null, back: null });

export const backpackSlots = (id: ItemId | null): number => (id ? itemDef(id).equip?.slots ?? 0 : 0);

/** Slot-based storage: 5 hotbar + 10 bag, +5 per backpack level. */
export class Bag {
  slots: Slot[] = Array<Slot>(BASE).fill(null);
  equipment: Equipment = emptyEquipment();

  clear(): void {
    this.slots = Array<Slot>(BASE).fill(null);
    this.equipment = emptyEquipment();
  }

  count(id: ItemId): number {
    return this.slots.reduce((sum, s) => sum + (s?.id === id ? s.n : 0), 0);
  }

  totals(): Partial<Record<ItemId, number>> {
    const out: Partial<Record<ItemId, number>> = {};
    for (const s of this.slots) if (s) out[s.id] = (out[s.id] ?? 0) + s.n;
    return out;
  }

  /** Returns how many did not fit. */
  add(id: ItemId, n: number): number {
    const { stack } = itemDef(id);
    for (const s of this.slots) {
      if (n <= 0) return 0;
      if (s?.id !== id || s.n >= stack) continue;
      const moved = Math.min(n, stack - s.n);
      s.n += moved;
      n -= moved;
    }
    for (let i = 0; i < this.slots.length && n > 0; i++) {
      if (this.slots[i]) continue;
      const moved = Math.min(n, stack);
      this.slots[i] = { id, n: moved };
      n -= moved;
    }
    return n;
  }

  /** Removes from the last slots first so the hotbar stays stocked. */
  remove(id: ItemId, n: number): void {
    for (let i = this.slots.length - 1; i >= 0 && n > 0; i--) {
      const s = this.slots[i];
      if (s?.id !== id) continue;
      const taken = Math.min(n, s.n);
      s.n -= taken;
      n -= taken;
      if (s.n === 0) this.slots[i] = null;
    }
  }

  canAfford(recipe: Recipe): boolean {
    return Object.entries(recipe.cost).every(([id, n]) => this.count(id as ItemId) >= n);
  }

  /** True if the recipe's result will fit once its cost has been paid. */
  hasRoomFor(recipe: Recipe): boolean {
    const trial = new Bag();
    trial.slots = this.slots.map((s) => (s ? { ...s } : null));
    for (const [id, n] of Object.entries(recipe.cost)) trial.remove(id as ItemId, n);
    return trial.add(recipe.id, recipe.count) === 0;
  }

  move(from: number, to: number): void {
    const a = this.slots[from];
    const b = this.slots[to];
    if (from === to || !a || to < 0 || to >= this.slots.length) return;
    if (b && b.id === a.id) {
      const moved = Math.min(a.n, itemDef(a.id).stack - b.n);
      b.n += moved;
      a.n -= moved;
      if (a.n === 0) this.slots[from] = null;
    } else {
      this.slots[to] = a;
      this.slots[from] = b;
    }
  }

  equip(index: number): boolean {
    const s = this.slots[index];
    const gear = s && itemDef(s.id).equip;
    if (!s || !gear) return false;
    const previous = this.equipment[gear.slot];
    if (gear.slot === 'back') {
      // A smaller pack must not swallow what the bigger one holds.
      const size = BASE + (gear.slots ?? 0);
      if (this.slots.some((other, i) => i >= size && other && i !== index) || (previous && index >= size)) return false;
    }
    this.equipment[gear.slot] = s.id;
    this.slots[index] = previous ? { id: previous, n: 1 } : null;
    this.resize();
    return true;
  }

  unequip(slot: EquipSlot): boolean {
    const id = this.equipment[slot];
    if (!id) return false;
    // A backpack can only come off when its extra slots are empty.
    const limit = slot === 'back' ? BASE : this.slots.length;
    if (slot === 'back' && this.slots.slice(BASE).some(Boolean)) return false;
    const free = this.slots.findIndex((s, i) => !s && i < limit);
    if (free < 0) return false;
    this.equipment[slot] = null;
    this.resize();
    this.slots[free] = { id, n: 1 };
    return true;
  }

  private resize(): void {
    const size = BASE + backpackSlots(this.equipment.back);
    while (this.slots.length < size) this.slots.push(null);
    this.slots.length = size;
  }

  /** Swap the worn item for its upgrade. */
  upgrade(slot: EquipSlot, id: ItemId): void {
    this.equipment[slot] = id;
    this.resize();
  }

  stat(key: 'defense' | 'warmth'): number {
    return Object.values(this.equipment).reduce((sum, id) => sum + (id ? itemDef(id).equip![key] : 0), 0);
  }
}
