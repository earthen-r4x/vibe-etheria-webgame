import type { Vec3 } from './types';

export const DAY_LENGTH_SECONDS = 720;
export const START_HOUR = 9;

export function advanceTimeOfDay(hour: number, dt: number): number {
  return (hour + (dt * 24) / DAY_LENGTH_SECONDS) % 24;
}

/** Unit vector toward the sun: rises 06:00, peaks 12:00, sets 18:00. */
export function sunDirection(hour: number): Vec3 {
  const a = ((hour - 6) / 24) * Math.PI * 2;
  const x = Math.cos(a);
  const y = Math.sin(a);
  const z = 0.35;
  const len = Math.hypot(x, y, z);
  return { x: x / len, y: y / len, z: z / len };
}

export function formatHour(hour: number): string {
  const h = Math.floor(hour);
  const m = Math.floor((hour - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
