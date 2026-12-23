import { itemDef, type ItemId, type ToolType } from './items';
import { LOOSE_ORES, type Prop, type PropField, type PropKind } from './props';
import { heightAt, WATER_LEVEL } from './terrain';

export const RESPAWN_SECONDS = 180;
const REACH = 1.8;
const PICK_REACH = 1.6;

/** Nodes are struck with the matching tool held in hand. */
export interface NodeRule {
  item: ItemId;
  hits: number;
  tool: Exclude<ToolType, 'weapon'>;
  tier: number;
  yield: number;
}

const tree: NodeRule = { item: 'wood', hits: 4, tool: 'axe', tier: 1, yield: 3 };
const vein = (item: ItemId, tier: number): NodeRule => ({ item, hits: 4, tool: 'pickaxe', tier, yield: tier >= 3 ? 1 : 2 });

export const NODES: Partial<Record<PropKind, NodeRule>> = {
  oak: tree,
  pine: tree,
  rock: { item: 'stone', hits: 4, tool: 'pickaxe', tier: 1, yield: 3 },
  crystal: vein('ether', 2),
  coal: vein('coal', 1), iron: vein('iron', 1),
  silver: vein('silver', 2), gold: vein('gold', 2), diamond: vein('diamond', 2), mithril: vein('mithril', 2),
  adamantium: vein('adamantium', 3), orichalcum: vein('orichalcum', 3),
};

/** Things lying on the ground, taken by hand. */
export const PICKUPS: Partial<Record<PropKind, Partial<Record<ItemId, number>>>> = {
  stick: { stick: 1 },
  pebble: { stone: 1 },
  tuft: { fiber: 2 },
  bush: { berry: 3, fiber: 1 },
  ...Object.fromEntries(LOOSE_ORES.map((o) => [`nug_${o}`, { [o]: 1 }])),
};

export function toolFor(held: ItemId | null, rule: NodeRule): boolean {
  const tool = held ? itemDef(held).tool : undefined;
  return !!tool && tool.type === rule.tool && tool.tier >= rule.tier;
}

/** Closest matching prop within reach, preferring what the player faces. */
function closest(props: PropField, x: number, z: number, facing: number, reach: number,
  accept: (p: Prop) => boolean): Prop | null {
  let best: Prop | null = null;
  let bestScore = Infinity;
  for (const prop of props.near(x, z)) {
    if (!accept(prop)) continue;
    const dx = prop.x - x;
    const dz = prop.z - z;
    const gap = Math.hypot(dx, dz) - prop.radius;
    if (gap > reach) continue;
    const facingDot = (dx * Math.sin(facing) + dz * Math.cos(facing)) / (Math.hypot(dx, dz) || 1);
    const score = gap - facingDot;
    if (score < bestScore) {
      best = prop;
      bestScore = score;
    }
  }
  return best;
}

export const findNode = (props: PropField, x: number, z: number, facing: number): Prop | null =>
  closest(props, x, z, facing, REACH, (p) => !!NODES[p.kind]);

export const findPickup = (props: PropField, x: number, z: number, facing: number): Prop | null =>
  closest(props, x, z, facing, PICK_REACH, (p) => !!PICKUPS[p.kind]);

/** What the ground just ahead offers. */
export function terrainAction(x: number, z: number, facing: number, seed: number): 'water' | 'sand' | null {
  for (const d of [0.8, 1.6]) {
    if (heightAt(x + Math.sin(facing) * d, z + Math.cos(facing) * d, seed) < WATER_LEVEL) return 'water';
  }
  const here = heightAt(x, z, seed);
  return here < 0.9 && here >= WATER_LEVEL ? 'sand' : null;
}
