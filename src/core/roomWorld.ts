import { parseDepleted, parseStructures, type SaveData } from './save';

/** The part of a world that everyone in a named room sees alike. */
export type SharedStructure = SaveData['structures'][number];
export interface RoomWorld {
  structures: SharedStructure[];
  depleted: SaveData['depleted'];
}
export interface WorldOps {
  /** Built, or changed (damaged, opened). */
  put: SharedStructure[];
  remove: string[];
  /** Trees felled and rocks mined. */
  gone: SaveData['depleted'];
}

export const structureKey = (s: Pick<SharedStructure, 'kind' | 'x' | 'z'>): string => `${s.kind}:${s.x.toFixed(2)}:${s.z.toFixed(2)}`;

export function diffWorld(before: RoomWorld, after: RoomWorld): WorldOps | null {
  const old = new Map(before.structures.map((s) => [structureKey(s), s]));
  const put = after.structures.filter((s) => {
    const was = old.get(structureKey(s));
    return !was || was.hp !== s.hp || was.open !== s.open;
  });
  const kept = new Set(after.structures.map(structureKey));
  const remove = [...old.keys()].filter((key) => !kept.has(key));
  const felled = new Set(before.depleted.map(([id]) => id));
  const gone = after.depleted.filter(([id]) => !felled.has(id));
  return put.length || remove.length || gone.length ? { put, remove, gone } : null;
}

export function applyOps(world: RoomWorld, ops: WorldOps): RoomWorld {
  const structures = new Map(world.structures.map((s) => [structureKey(s), s]));
  for (const key of ops.remove) structures.delete(key);
  for (const s of ops.put) structures.set(structureKey(s), s);
  return { structures: [...structures.values()], depleted: [...new Map([...world.depleted, ...ops.gone])] };
}

/** Other clients wrote these, so they are checked like a save file. */
export function parseWorld(raw: unknown): RoomWorld | null {
  const w = raw as Partial<Record<keyof RoomWorld, unknown>> | null;
  return w && typeof w === 'object' ? { structures: parseStructures(w.structures), depleted: parseDepleted(w.depleted) } : null;
}

export function parseOps(raw: unknown): WorldOps | null {
  const o = raw as Partial<Record<keyof WorldOps, unknown>> | null;
  if (!o || typeof o !== 'object') return null;
  const remove = Array.isArray(o.remove) ? o.remove.filter((k): k is string => typeof k === 'string').slice(0, 200) : [];
  return { put: parseStructures(o.put), remove, gone: parseDepleted(o.gone) };
}
