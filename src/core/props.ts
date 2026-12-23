import { SeededRng } from './rng';
import { biomeAt, heightAt, slopeAt, WORLD_HALF } from './terrain';
import { RARE_ZONES, zoneAt } from './zones';

export const ORES = ['coal', 'iron', 'silver', 'gold', 'diamond', 'mithril', 'adamantium', 'orichalcum'] as const;
export type OreKind = (typeof ORES)[number];
export const LOOSE_ORES = ['iron', 'silver'] as const satisfies readonly OreKind[];
export type PickupKind = 'stick' | 'pebble' | 'tuft' | `nug_${OreKind}` | 'nug_ether';
export type PropKind = 'oak' | 'pine' | 'rock' | 'pillar' | 'crystal' | 'bush' | OreKind | PickupKind;

export interface Prop {
  id: number;
  /** Harvested and awaiting respawn: no collision. */
  gone: boolean;
  kind: PropKind;
  x: number;
  y: number;
  z: number;
  scale: number;
  rotation: number;
  /** Collision radius and height in metres. */
  radius: number;
  height: number;
}

const CELL = 8;
const SHAPES = {
  oak: { radius: 0.45, height: 6 },
  pine: { radius: 0.4, height: 7 },
  rock: { radius: 1.1, height: 1.4 },
  pillar: { radius: 0.7, height: 5 },
  crystal: { radius: 0.6, height: 2.4 },
  bush: { radius: 0.35, height: 0.9 },
} as Record<PropKind, { radius: number; height: number }>;
for (const o of ORES) SHAPES[o] = { radius: 0.8, height: 1.2 };
// Pickups never block movement or the camera.
for (const k of ['stick', 'pebble', 'tuft', 'nug_ether', ...ORES.map((o) => `nug_${o}` as const)] as const) {
  SHAPES[k] = { radius: 0, height: 0 };
}

/** [kind, how many, nearest and farthest distance from spawn]. Rarer means fewer. */
const DEPOSITS: readonly [PropKind, number, number, number][] = [
  ['bush', 24, 8, 60], ['bush', 90, 60, 170], ['rock', 8, 12, 45],
  ['coal', 16, 25, 120], ['iron', 14, 35, 130], ['silver', 8, 60, 150], ['gold', 7, 80, 160], ['diamond', 5, 100, 165],
  ['stick', 30, 4, 30], ['stick', 260, 30, 180], ['pebble', 26, 4, 30], ['pebble', 220, 30, 180],
  ['tuft', 26, 5, 30], ['tuft', 220, 30, 180],
  ['nug_iron', 45, 25, 170], ['nug_silver', 22, 40, 175],
];

/** [zone, vein kind, veins]. Rare resources are only obtained by mining. */
const ZONE_DEPOSITS: readonly [string, PropKind, number][] = [
  ['mithril', 'mithril', 6],
  ['adamantium', 'adamantium', 4],
  ['orichalcum', 'orichalcum', 4],
  ['ether', 'crystal', 6],
];

export class PropField {
  readonly props: Prop[] = [];
  private readonly grid = new Map<string, Prop[]>();

  constructor(seed: number) {
    const rng = new SeededRng(seed ^ 0x5eed);
    for (let gx = -WORLD_HALF + 4; gx < WORLD_HALF - 4; gx += 6) {
      for (let gz = -WORLD_HALF + 4; gz < WORLD_HALF - 4; gz += 6) {
        const x = gx + rng.range(-2.4, 2.4);
        const z = gz + rng.range(-2.4, 2.4);
        const roll = rng.next();
        const scale = rng.range(0.75, 1.35);
        const rotation = rng.range(0, Math.PI * 2);
        if (Math.hypot(x, z) < 16 || zoneAt(x, z)) continue;
        const y = heightAt(x, z, seed);
        const biome = biomeAt(x, z, seed, y, slopeAt(x, z, seed));
        let kind: PropKind | null = null;
        if (biome === 'forest' && roll < 0.55) kind = y > 9 || roll < 0.18 ? 'pine' : 'oak';
        else if (biome === 'meadow' && roll < 0.05) kind = roll < 0.025 ? 'oak' : 'rock';
        else if (biome === 'rock' && roll < 0.14) kind = 'rock';
        else if (biome === 'snow' && roll < 0.1) kind = 'pine';
        if (kind) this.add(kind, x, y, z, scale, rotation);
      }
    }
    // Ancient ruin circle west of spawn.
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const x = -46 + Math.cos(a) * 11;
      const z = 14 + Math.sin(a) * 11;
      this.add('pillar', x, heightAt(x, z, seed), z, i % 3 === 0 ? 0.55 : 1, a);
    }
    this.addDeposits(seed);
  }

  private addDeposits(seed: number): void {
    const rng = new SeededRng(seed ^ 0x0e5);
    const scatter = (kind: PropKind, amount: number, spot: () => [number, number]): void => {
      let placed = 0;
      for (let tries = 0; placed < amount && tries < 4000; tries++) {
        const [x, z] = spot();
        if (Math.abs(x) > WORLD_HALF - 6 || Math.abs(z) > WORLD_HALF - 6) continue;
        const y = heightAt(x, z, seed);
        // Gentle, dry ground that is not already occupied.
        if (y < 0.9 || y > 24 || slopeAt(x, z, seed) > 0.55) continue;
        if (this.near(x, z).some((o) => Math.hypot(o.x - x, o.z - z) < o.radius + SHAPES[kind].radius + 0.8)) continue;
        this.add(kind, x, y, z, rng.range(0.85, 1.15), rng.range(0, Math.PI * 2));
        placed++;
      }
    };
    const ring = (cx: number, cz: number, min: number, max: number) => (): [number, number] => {
      const a = rng.range(0, Math.PI * 2);
      const d = rng.range(min, max);
      return [cx + Math.cos(a) * d, cz + Math.sin(a) * d];
    };
    for (const zone of RARE_ZONES) {
      const [, vein, veins] = ZONE_DEPOSITS.find(([id]) => id === zone.id)!;
      scatter(vein, veins, ring(zone.x, zone.z, 3, zone.radius - 4));
    }
    for (const [kind, amount, min, max] of DEPOSITS) {
      const spot = ring(0, 0, min, max);
      scatter(kind, amount, () => {
        // Legendary zones hold only their own resources.
        const [x, z] = spot();
        return zoneAt(x, z) ? [WORLD_HALF, WORLD_HALF] : [x, z];
      });
    }
  }

  private add(kind: PropKind, x: number, y: number, z: number, scale: number, rotation: number): void {
    const shape = SHAPES[kind];
    const prop: Prop = {
      id: this.props.length, gone: false, kind, x, y, z, scale, rotation,
      radius: shape.radius * scale,
      height: shape.height * scale,
    };
    this.props.push(prop);
    const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
    const bucket = this.grid.get(key);
    if (bucket) bucket.push(prop);
    else this.grid.set(key, [prop]);
  }

  near(x: number, z: number): Prop[] {
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    const found: Prop[] = [];
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        const bucket = this.grid.get(`${cx + i},${cz + j}`);
        if (bucket) for (const prop of bucket) if (!prop.gone) found.push(prop);
      }
    }
    return found;
  }
}
