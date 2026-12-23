export type WeatherKind = 'clear' | 'rain';

export interface WeatherState {
  kind: WeatherKind;
  intensity: number;
}

function hash(seed: number, block: number): number {
  let h = Math.imul(seed ^ block, 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Two-hour weather blocks keep the result deterministic across reloads. */
export function weatherAt(seed: number, hour: number): WeatherState {
  const block = Math.floor(hour / 2);
  const roll = hash(seed, block);
  const rain = roll < 0.34;
  return { kind: rain ? 'rain' : 'clear', intensity: rain ? 0.45 + hash(seed ^ 17, block) * 0.55 : 0 };
}
