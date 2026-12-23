import { smoothstep } from './terrain';

export interface SurvivalState {
  hunger: number;
  thirst: number;
  /** Body temperature in °C. */
  temperature: number;
  /** Seconds of poison exposure remaining. */
  poison: number;
}

export type Status = 'hungry' | 'starving' | 'thirsty' | 'parched' | 'cold' | 'hot' | 'warm' | 'exhausted' | 'poisoned';

export interface Environment {
  hour: number;
  height: number;
  inWater: boolean;
  nearFire: boolean;
  sheltered: boolean;
  /** Sum of worn clothing warmth. */
  warmth: number;
  /** Poison biome exposure. */
  poisoned?: boolean;
  /** Rain intensity (0-1). */
  rain?: number;
}

export const createSurvival = (): SurvivalState => ({ hunger: 100, thirst: 100, temperature: 37, poison: 0 });

/** Air temperature: coldest before dawn, warmest mid-afternoon, colder with altitude. */
export function ambientTemperature(hour: number, height: number): number {
  const daily = 17 + Math.cos(((hour - 14) / 24) * Math.PI * 2) * 11;
  return daily - smoothstep(8, 40, height) * 30;
}

export function targetBodyTemperature(env: Environment): number {
  let air = ambientTemperature(env.hour, env.height);
  if (env.inWater) air -= 8;
  air -= (env.rain ?? 0) * 2.5;
  air += env.warmth;
  if (env.sheltered) air += 8;
  if (env.nearFire) air += 18;
  const cold = Math.max(0, 15 - air) * 0.3;
  const hot = Math.max(0, air - 25) * 0.5;
  return Math.min(40, 37 - cold + hot);
}

const clamp = (v: number): number => Math.max(0, Math.min(100, v));

/** Advances needs one step and returns the HP change (negative is damage). */
export function updateSurvival(s: SurvivalState, env: Environment, dt: number): number {
  s.temperature += (targetBodyTemperature(env) - s.temperature) * Math.min(1, dt / 25);
  s.hunger = clamp(s.hunger - 0.08 * dt);
  s.thirst = clamp(s.thirst - (s.temperature > 38 ? 0.24 : 0.12) * dt);
  s.poison = env.poisoned ? Math.min(12, s.poison + dt) : Math.max(0, s.poison - dt);

  let hp = 0;
  if (s.hunger === 0) hp -= 0.6 * dt;
  if (s.thirst === 0) hp -= 1 * dt;
  if (s.temperature < 35) hp -= 0.5 * dt;
  if (s.poison > 0) hp -= 0.35 * dt;
  if (hp === 0 && s.hunger > 50 && s.thirst > 50) hp = 0.5 * dt;
  return hp;
}

export function statusesOf(s: SurvivalState, exhausted: boolean, nearFire: boolean): Status[] {
  const list: Status[] = [];
  if (s.hunger === 0) list.push('starving');
  else if (s.hunger < 25) list.push('hungry');
  if (s.thirst === 0) list.push('parched');
  else if (s.thirst < 25) list.push('thirsty');
  if (s.temperature < 35.5) list.push('cold');
  if (s.temperature > 38) list.push('hot');
  if (nearFire) list.push('warm');
  if (exhausted) list.push('exhausted');
  if (s.poison > 0) list.push('poisoned');
  return list;
}
