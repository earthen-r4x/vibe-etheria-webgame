import type { Equipment } from '../core/bag';
import { ITEMS, type ItemId } from '../core/items';
import type { Locomotion, RemotePose } from '../core/types';

const MOTIONS: readonly Locomotion[] = ['idle', 'walk', 'run', 'air', 'dodge', 'swim'];

const item = (value: unknown): ItemId | null =>
  typeof value === 'string' && Object.hasOwn(ITEMS, value) ? value as ItemId : null;
const seconds = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(5, Math.max(0, value)) : 0;

/** Check what another client says it is doing; anything unknown would break drawing. */
export function parsePose(value: unknown, at: number): RemotePose | undefined {
  const v = value as Partial<Record<keyof RemotePose, unknown>> | null;
  if (!v || typeof v.y !== 'number' || !Number.isFinite(v.y)) return undefined;
  const worn = (v.equipment ?? {}) as Partial<Record<keyof Equipment, unknown>>;
  return {
    at,
    y: Math.min(200, Math.max(-50, v.y)),
    motion: MOTIONS.includes(v.motion as Locomotion) ? v.motion as Locomotion : 'idle',
    sitting: v.sitting === true,
    attack: seconds(v.attack),
    dodge: seconds(v.dodge),
    hurt: seconds(v.hurt),
    held: item(v.held),
    equipment: { head: item(worn.head), body: item(worn.body), legs: item(worn.legs), feet: item(worn.feet), back: item(worn.back) },
  };
}
