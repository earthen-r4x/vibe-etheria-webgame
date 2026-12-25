import { backpackSlots, BAG_SLOTS, HOTBAR_SLOTS, type Equipment, type Slot } from './bag';
import { createStructure, MAX_STRUCTURES, STRUCTURE_HP } from './buildings';
import { ITEMS, itemDef, type EquipSlot, type ItemId } from './items';
import { createProgression, SPELL_MAX, xpToNext, type Progression } from './progression';
import { createQuestTracker, type QuestObjective, type QuestTrackerState } from './quests';
import type { SurvivalState } from './survival';
import type { ChestState, DroppedItem, GraveState, Structure, StructureKind, TrapState } from './types';
import { WORLD_HALF } from './terrain';

export const SAVE_VERSION = 1;

export interface SaveData {
  version: typeof SAVE_VERSION;
  seed: number;
  timeOfDay: number;
  day: number;
  player: { x: number; z: number; facing: number; hp: number; stamina: number };
  survival: SurvivalState;
  mana: number;
  selected: number;
  slots: Slot[];
  equipment: Equipment;
  progression: Progression;
  /** `life: -1` marks a permanent structure (JSON has no Infinity). */
  structures: { kind: StructureKind; x: number; y: number; z: number; rotation: number; life: number; hp: number; open: boolean }[];
  depleted: [number, number][];
  /** Materials are already spent, so an unfinished craft has to survive a reload. */
  crafting: { id: ItemId; remaining: number } | null;
  grave: Omit<GraveState, 'y'> | null;
  droppedItems: DroppedItem[];
  chests: ChestState[];
  traps: TrapState[];
  questTracker: QuestTrackerState;
}

type Raw = Record<string, unknown>;
const object = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});
const array = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown, fallback: number, min: number, max: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const int = (v: unknown, fallback: number, min: number, max: number): number => Math.floor(num(v, fallback, min, max));
const itemId = (v: unknown): ItemId | null => (typeof v === 'string' && Object.hasOwn(ITEMS, v) ? (v as ItemId) : null);

function parseSlot(v: unknown): Slot {
  const id = itemId(object(v).id);
  if (!id) return null;
  return { id, n: int(object(v).n, 1, 1, itemDef(id).stack) };
}

function parseEquipment(v: unknown): Equipment {
  const source = object(v);
  const equipment: Equipment = { head: null, body: null, legs: null, feet: null, back: null };
  for (const slot of Object.keys(equipment) as EquipSlot[]) {
    const id = itemId(source[slot]);
    if (id && itemDef(id).equip?.slot === slot) equipment[slot] = id;
  }

  return equipment;
}

function parseQuestTracker(v: unknown): QuestTrackerState {
  const tracker = createQuestTracker();
  const source = object(v);
  const stored = array(source.quests);
  for (const entry of stored) {
    const q = object(entry);
    const id = typeof q.id === 'string' ? q.id as QuestObjective : null;
    const quest = tracker.quests.find((x) => x.id === id);
    if (!quest) continue;
    quest.current = int(q.current, 0, 0, quest.target);
    quest.completed = q.completed === true;
  }
  tracker.activeId = tracker.quests.find((q) => !q.completed)?.id ?? null;
  return tracker;
}

export function parseStructures(raw: unknown): SaveData['structures'] {
  const edge = WORLD_HALF - 3;
  const structures: SaveData['structures'] = [];
  for (const entry of array(raw).slice(0, MAX_STRUCTURES)) {
    const s = object(entry);
    if (typeof s.kind !== 'string' || !Object.hasOwn(STRUCTURE_HP, s.kind)) continue;
    const kind = s.kind as StructureKind;
    structures.push({
      kind,
      x: num(s.x, 0, -edge, edge), y: num(s.y, 0, -100, 200), z: num(s.z, 0, -edge, edge),
      rotation: num(s.rotation, 0, -10, 10), life: num(s.life, -1, -1, 1e6),
      hp: num(s.hp, STRUCTURE_HP[kind], 1, STRUCTURE_HP[kind]), open: s.open === true,
    });
  }

  return structures;
}

export function parseDepleted(raw: unknown): SaveData['depleted'] {
  const depleted: [number, number][] = array(raw).slice(0, 5000).map((entry) => {
    const pair = array(entry);
    return [int(pair[0], -1, -1, 1e6), num(pair[1], 0, 0, 3600)] as [number, number];
  }).filter(([id]) => id >= 0);
  return depleted;
}

/** Rebuilds a save from untrusted JSON; null when it is not a save at all. */
export function parseSave(input: unknown): SaveData | null {
  const raw = object(input);
  if (raw.version !== SAVE_VERSION) return null;
  const player = object(raw.player);
  const survival = object(raw.survival);
  const progression = createProgression();
  const p = object(raw.progression);
  progression.level = int(p.level, 1, 1, 999);
  progression.xp = int(p.xp, 0, 0, xpToNext(progression.level) - 1);
  progression.points = int(p.points, 0, 0, 2000);
  for (const key of Object.keys(progression.stats) as (keyof Progression['stats'])[]) {
    progression.stats[key] = int(object(p.stats)[key], 0, 0, 2000);
  }
  for (const key of Object.keys(progression.spells) as (keyof Progression['spells'])[]) {
    progression.spells[key] = int(object(p.spells)[key], 0, 0, SPELL_MAX);
  }

  const equipment = parseEquipment(raw.equipment);
  const size = HOTBAR_SLOTS + BAG_SLOTS + backpackSlots(equipment.back);
  const stored = array(raw.slots);
  const slots = Array.from({ length: size }, (_, i) => parseSlot(stored[i]));

  const edge = WORLD_HALF - 3;
  const structures = parseStructures(raw.structures);
  const depleted = parseDepleted(raw.depleted);

  const rawGrave = object(raw.grave);
  const grave: SaveData['grave'] = raw.grave && rawGrave.x !== undefined
    ? {
      x: num(rawGrave.x, 0, -edge, edge), z: num(rawGrave.z, 0, -edge, edge),
      slots: Array.from({ length: size }, (_, i) => parseSlot(array(rawGrave.slots)[i])),
      equipment: parseEquipment(rawGrave.equipment),
    }
    : null;
  const droppedItems: DroppedItem[] = array(raw.droppedItems).slice(0, 1000).map((entry) => {
    const d = object(entry);
    const item = itemId(d.item);
    return item ? {
      id: int(d.id, 0, 0, 1e6), item, count: int(d.count, 1, 1, itemDef(item).stack),
      x: num(d.x, 0, -edge, edge), y: num(d.y, 0, -100, 200), z: num(d.z, 0, -edge, edge),
    } : null;
  }).filter((d): d is DroppedItem => d !== null);
  const chests: ChestState[] = array(raw.chests).slice(0, 100).map((entry) => {
    const c = object(entry);
    const chestItem = itemId(c.item);
    return chestItem ? {
      id: int(c.id, 0, 0, 1e6), x: num(c.x, 0, -edge, edge), y: num(c.y, 0, -100, 200),
      z: num(c.z, 0, -edge, edge), opened: c.opened === true, item: chestItem,
      count: int(c.count, 1, 1, itemDef(chestItem).stack),
    } : null;
  }).filter((c): c is ChestState => c !== null);
  const traps: TrapState[] = array(raw.traps).slice(0, 100).map((entry) => {
    const t = object(entry);
    return {
      id: int(t.id, 0, 0, 1e6), x: num(t.x, 0, -edge, edge), y: num(t.y, 0, -100, 200),
      z: num(t.z, 0, -edge, edge), armed: t.armed !== false, damage: num(t.damage, 12, 1, 100),
    };
  });

  return {
    version: SAVE_VERSION,
    seed: int(raw.seed, 1337, 1, 2 ** 31),
    timeOfDay: num(raw.timeOfDay, 9, 0, 24),
    day: int(raw.day, 0, 0, 1e6),
    player: {
      x: num(player.x, 0, -edge, edge), z: num(player.z, 0, -edge, edge),
      facing: num(player.facing, 0, -10, 10), hp: num(player.hp, 100, 0, 1e5), stamina: num(player.stamina, 100, 0, 1e5),
    },
    survival: {
      hunger: num(survival.hunger, 100, 0, 100), thirst: num(survival.thirst, 100, 0, 100),
      temperature: num(survival.temperature, 37, 25, 45), poison: num(survival.poison, 0, 0, 12),
    },
    mana: num(raw.mana, 50, 0, 1e5),
    selected: int(raw.selected, 0, 0, HOTBAR_SLOTS - 1),
    slots,
    equipment,
    progression,
    structures,
    depleted,
    crafting: itemId(object(raw.crafting).id)
      ? { id: itemId(object(raw.crafting).id)!, remaining: num(object(raw.crafting).remaining, 0, 0, 600) } : null,
    grave,
    droppedItems,
    chests,
    traps,
    questTracker: parseQuestTracker(raw.questTracker),
  };
}

export const restoreStructure = (s: SaveData['structures'][number], id: number): Structure => ({
  ...createStructure(id, s.kind, s.x, s.y, s.z, s.rotation, s.life < 0 ? Infinity : s.life),
  hp: s.hp,
  open: s.open,
});
