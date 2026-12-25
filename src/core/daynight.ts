import type { Vec3 } from './types';

export const DAY_LENGTH_SECONDS = 720;
export const START_HOUR = 9;

/** Shared day/night clock. `at` is a real-world timestamp; game time is derived. */
export interface WorldClock {
  timeOfDay: number;
  day: number;
  at: number;
}

export function advanceTimeOfDay(hour: number, dt: number): number {
  return (hour + (dt * 24) / DAY_LENGTH_SECONDS) % 24;
}

export function resolveClock(clock: WorldClock, now = Date.now()): { timeOfDay: number; day: number } {
  const elapsedSec = Math.max(0, (now - clock.at) / 1000);
  const totalHours = clock.timeOfDay + (elapsedSec * 24) / DAY_LENGTH_SECONDS;
  const dayOffset = Math.floor(totalHours / 24);
  return {
    timeOfDay: ((totalHours % 24) + 24) % 24,
    day: Math.max(0, Math.floor(clock.day) + dayOffset),
  };
}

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