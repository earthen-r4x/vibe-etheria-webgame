import { RARE_ZONES } from './zones';

/** Deterministic heightfield shared by physics, camera, renderer and minimap. */
export const WORLD_HALF = 600;
export const WATER_LEVEL = 0;

export type Biome = 'water' | 'shore' | 'meadow' | 'forest' | 'rock' | 'snow' | 'desert' | 'poison';

export const DESERT_POINT = { x: -280, z: -20 };
export const POISON_POINT = { x: 260, z: 260 };

function hash(x: number, z: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(seed, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function smoothstep(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export function valueNoise(x: number, z: number, seed: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const u = smoothstep(0, 1, x - xi);
  const v = smoothstep(0, 1, z - zi);
  const a = hash(xi, zi, seed);
  const b = hash(xi + 1, zi, seed);
  const c = hash(xi, zi + 1, seed);
  const d = hash(xi + 1, zi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, z: number, seed: number, octaves: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(x * freq, z * freq, seed + i) * amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum;
}

export function heightAt(x: number, z: number, seed: number): number {
  let h = (fbm(x / 70, z / 70, seed, 4) - 0.45) * 16 + 2;
  // Mountain range in the north (-z) and around the world rim.
  const north = smoothstep(50, 150, -z);
  const rim = smoothstep(165, 200, Math.max(Math.abs(x), Math.abs(z)));
  h += (north * 34 + rim * 30) * (0.45 + fbm(x / 34, z / 34, seed + 11, 4));
  // Lake east of spawn.
  const lake = 1 - smoothstep(14, 42, Math.hypot(x - 55, z - 20));
  h = h * (1 - lake) - 3.2 * lake;
  // Legendary zones are gentle basins so they can always be walked into.
  for (const zone of RARE_ZONES) {
    const dx = x - zone.x;
    const dz = z - zone.z;
    if (Math.abs(dx) > zone.radius + 22 || Math.abs(dz) > zone.radius + 22) continue;
    const inside = 1 - smoothstep(zone.radius, zone.radius + 22, Math.hypot(dx, dz));
    h = h * (1 - inside) + 3 * inside;
  }
  // Flat clearing at spawn.
  const flat = 1 - smoothstep(10, 30, Math.hypot(x, z));
  return h * (1 - flat) + 2 * flat;
}

export function slopeAt(x: number, z: number, seed: number): number {
  const e = 0.8;
  const dx = heightAt(x + e, z, seed) - heightAt(x - e, z, seed);
  const dz = heightAt(x, z + e, seed) - heightAt(x, z - e, seed);
  return Math.hypot(dx, dz) / (2 * e);
}

export function biomeAt(x: number, z: number, seed: number, height: number, slope: number): Biome {
  if (height < WATER_LEVEL) return 'water';
  if (height < 0.9) return 'shore';
  if (x < -170 && z > -160 && z < 160) return 'desert';
  if (x > 160 && z > 120) return 'poison';
  if (height > 30) return 'snow';
  if (slope > 0.8 || height > 18) return 'rock';
  return valueNoise(x / 45, z / 45, seed + 23) > 0.52 ? 'forest' : 'meadow';
}
