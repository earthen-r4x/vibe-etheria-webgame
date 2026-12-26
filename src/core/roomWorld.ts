import { isPiece } from './buildings';
import type { WorldClock } from './daynight';
import { parseDepleted, parseStructures, type SaveData } from './save';

export type SharedStructure = SaveData['structures'][number];

export interface RoomWorld {
  structures: SharedStructure[];
  depleted: SaveData['depleted'];
  clock?: WorldClock;
  rainIntensity?: number;
}

export interface WorldOps {
  put: SharedStructure[];
  remove: string[];
  gone: SaveData['depleted'];
}

const quantize = (value: number, step: number): number => Math.round(value / step) * step;

export const structureKey = (s: Pick<SharedStructure, 'kind' | 'x' | 'z'>): string => {
  const step = isPiece(s.kind) ? 0.5 : 0.01;
  return `${s.kind}:${quantize(s.x, step).toFixed(2)}:${quantize(s.z, step).toFixed(2)}`;
};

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
  for (const s of ops.put) structures.set(structureKey(s), s);
  for (const key of ops.remove) structures.delete(key);
  return {
    ...world,
    structures: [...structures.values()],
    depleted: [...new Map([...world.depleted, ...ops.gone])],
  };
}

function parseClock(raw: unknown): WorldClock | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const c = raw as Partial<WorldClock>;
  if (typeof c.timeOfDay !== 'number' || !Number.isFinite(c.timeOfDay)) return undefined;
  if (typeof c.day !== 'number' || !Number.isFinite(c.day)) return undefined;
  if (typeof c.at !== 'number' || !Number.isFinite(c.at)) return undefined;
  return {
    timeOfDay: ((c.timeOfDay % 24) + 24) % 24,
    day: Math.max(0, Math.floor(c.day)),
    at: c.at,
  };
}

export function parseWorld(raw: unknown): RoomWorld | null {
  const w = raw as Partial<Record<keyof RoomWorld, unknown>> | null;
  if (!w || typeof w !== 'object') return null;
  const clock = parseClock(w.clock);
  const rainIntensity = typeof w.rainIntensity === 'number' && Number.isFinite(w.rainIntensity)
    ? Math.max(0, Math.min(1, w.rainIntensity))
    : undefined;
  return {
    structures: parseStructures(w.structures),
    depleted: parseDepleted(w.depleted),
    ...(clock ? { clock } : {}),
    ...(rainIntensity !== undefined ? { rainIntensity } : {}),
  };
}

export function parseOps(raw: unknown): WorldOps | null {
  const o = raw as Partial<Record<keyof WorldOps, unknown>> | null;
  if (!o || typeof o !== 'object') return null;
  const remove = Array.isArray(o.remove)
    ? o.remove.filter((k): k is string => typeof k === 'string').slice(0, 200)
    : [];
  return { put: parseStructures(o.put), remove, gone: parseDepleted(o.gone) };
}