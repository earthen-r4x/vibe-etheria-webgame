import type { ItemId } from './items';
import type { Structure, StructureKind } from './types';

export const MAX_STRUCTURES = 150;
export const TOWER_RANGE = 14;
export const TOWER_COOLDOWN = 1.2;
export const TOWER_DAMAGE = 14;
export const DISMANTLE_HITS = 3;

export const STRUCTURE_HP: Record<StructureKind, number> = {
  campfire: 40, tent: 60, furnace: 200, wall_wood: 150, wall_stone: 400, door_wood: 120, floor_wood: 80, arrow_tower: 220,
};

/** Kinds that snap to the grid and to quarter turns. */
export const isPiece = (kind: StructureKind): boolean =>
  kind === 'wall_wood' || kind === 'wall_stone' || kind === 'door_wood' || kind === 'floor_wood' || kind === 'arrow_tower';

export interface Solid {
  id: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  height: number;
}

/** Collision circles: walls and closed doors are a row of them along their width. */
export function solidsOf(list: readonly Structure[]): Solid[] {
  const out: Solid[] = [];
  for (const s of list) {
    const base = { id: s.id, y: s.y };
    if (s.kind === 'wall_wood' || s.kind === 'wall_stone' || (s.kind === 'door_wood' && !s.open)) {
      const ax = Math.cos(s.rotation);
      const az = -Math.sin(s.rotation);
      for (const t of [-0.75, -0.25, 0.25, 0.75]) {
        out.push({ ...base, x: s.x + ax * t, z: s.z + az * t, radius: 0.28, height: 2.2 });
      }
    } else if (s.kind === 'arrow_tower') {
      out.push({ ...base, x: s.x, z: s.z, radius: 0.8, height: 3.5 });
    }
  }
  return out;
}

export function snapPlacement(kind: StructureKind, x: number, z: number, facing: number): { x: number; z: number; rotation: number } {
  if (!isPiece(kind)) return { x, z, rotation: facing };
  const quarter = Math.PI / 2;
  return { x: Math.round(x * 2) / 2, z: Math.round(z * 2) / 2, rotation: Math.round(facing / quarter) * quarter };
}

export const createStructure = (
  id: number, kind: StructureKind, x: number, y: number, z: number, rotation: number, life = Infinity,
): Structure => ({ id, kind, x, y, z, rotation, life, hp: STRUCTURE_HP[kind], open: false, hits: 0, cooldown: 0 });

/** Closest structure in front of the player that they could use or take apart. */
export function facingStructure(list: readonly Structure[], x: number, z: number, facing: number): Structure | null {
  let best: Structure | null = null;
  let bestDistance = 2.2;
  for (const s of list) {
    const d = Math.hypot(s.x - x, s.z - z);
    const ahead = d < 0.8 || ((s.x - x) * Math.sin(facing) + (s.z - z) * Math.cos(facing)) / d > 0.5;
    if (d < bestDistance && ahead) {
      best = s;
      bestDistance = d;
    }
  }
  return best;
}

export const itemForStructure = (kind: StructureKind): ItemId => kind;
