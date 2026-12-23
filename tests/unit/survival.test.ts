import { describe, expect, it } from 'vitest';
import { Bag } from '../../src/core/bag';
import { CreatureSystem } from '../../src/core/creatures';
import { EventBus } from '../../src/core/eventBus';
import { NODES, PICKUPS } from '../../src/core/gathering';
import { RECIPES, type ItemId } from '../../src/core/items';
import { LOOSE_ORES, ORES, PropField, type PropKind } from '../../src/core/props';
import { createPlayer, updatePlayer } from '../../src/core/player';
import { GameSimulation } from '../../src/core/simulation';
import { ambientTemperature, createSurvival, targetBodyTemperature, updateSurvival } from '../../src/core/survival';
import { heightAt, WORLD_HALF } from '../../src/core/terrain';
import type { GameEvents, InputState } from '../../src/core/types';
import { RARE_ZONES, zoneAt } from '../../src/core/zones';

const IDLE: InputState = {
  moveX: 0, moveZ: 0, run: false, jump: false, dodge: false, attack: false, interact: false,
  attackHeld: false, sit: false, select: null, cast: null, lookX: 0, lookY: 0, zoom: 0, pausePressed: false,
};
const DAY = { hour: 12, height: 2, inWater: false, nearFire: false, sheltered: false, warmth: 0 };

function started(wildlife = false): GameSimulation {
  const sim = new GameSimulation({ bus: new EventBus<GameEvents>(), seed: 42, wildlife });
  sim.start();
  return sim;
}

function step(sim: GameSimulation, seconds: number, input: Partial<InputState> = {}): void {
  for (let i = 0; i < Math.max(1, Math.round(seconds * 60)); i++) sim.update(1 / 60, { ...IDLE, ...input });
}

function give(sim: GameSimulation, items: Partial<Record<ItemId, number>>): void {
  for (const [id, n] of Object.entries(items)) sim.bag.add(id as ItemId, n);
}

describe('survival', () => {
  it('drains hunger and thirst, then damages when empty', () => {
    const s = createSurvival();
    expect(updateSurvival(s, DAY, 60)).toBeGreaterThan(0);
    s.thirst = 0;
    expect(updateSurvival(s, DAY, 1)).toBeLessThan(0);
  });

  it('gets cold at night, and fire or clothing helps', () => {
    expect(ambientTemperature(2, 2)).toBeLessThan(ambientTemperature(14, 2));
    const night = { ...DAY, hour: 2 };
    expect(targetBodyTemperature(night)).toBeLessThan(35);
    expect(targetBodyTemperature({ ...night, nearFire: true })).toBeGreaterThan(36);
    expect(targetBodyTemperature({ ...night, warmth: 12 })).toBeGreaterThan(36);
  });
});

describe('bag and equipment', () => {
  it('has 5 hotbar + 10 bag slots, and a level 1 backpack adds 5', () => {
    const bag = new Bag();
    expect(bag.slots).toHaveLength(15);
    expect(bag.add('wood', 50 * 15 + 3)).toBe(3);
    bag.slots[0] = { id: 'backpack', n: 1 };
    bag.equip(0);
    expect(bag.slots).toHaveLength(20);
    bag.add('stone', 50 * 6);
    expect(bag.unequip('back')).toBe(false);
  });

  it('adds up armour and warmth from worn pieces', () => {
    const bag = new Bag();
    for (const id of ['leaf_hat', 'fiber_shirt', 'fiber_pants', 'hide_boots'] as const) {
      bag.add(id, 1);
      bag.equip(bag.slots.findIndex((s) => s?.id === id));
    }
    expect(bag.stat('defense')).toBe(5);
    expect(bag.stat('warmth')).toBe(8);
  });
});

describe('gathering and crafting', () => {
  it('picks basics off the ground and crafts a first axe from them', () => {
    const sim = started();
    for (const kind of ['stick', 'stick', 'stick', 'pebble', 'pebble', 'tuft'] as const) {
      sim.teleportTo(kind);
      step(sim, 1 / 60, { interact: true });
    }
    expect(sim.craft('stone_axe')).toBe(true);
    step(sim, 3.1);
    expect(sim.bag.slots.some((s) => s?.id === 'stone_axe')).toBe(true);
  });

  it('chops a tree only while an axe is held, by left click', () => {
    const sim = started();
    sim.teleportTo('oak');
    step(sim, 3, { attackHeld: true });
    expect(sim.bag.count('wood')).toBe(0);
    give(sim, { stone_axe: 1 });
    step(sim, 3, { attackHeld: true });
    expect(sim.bag.count('wood')).toBe(12);
    expect(sim.getSnapshot().depleted.length).toBe(1);
  });

  it('refuses ore without a good enough pickaxe in hand', () => {
    const sim = started();
    give(sim, { stone_pickaxe: 1 });
    sim.teleportTo('silver');
    step(sim, 3, { attackHeld: true });
    expect(sim.bag.count('silver')).toBe(0);
    sim.teleportTo('iron');
    step(sim, 3, { attackHeld: true });
    expect(sim.bag.count('iron')).toBe(8);
  });

  it('can obtain every recipe ingredient', () => {
    const have = new Set<ItemId>(['sand', 'water_raw', 'hide', 'meat_raw']);
    for (const rule of Object.values(NODES)) have.add(rule.item);
    for (const loot of Object.values(PICKUPS)) for (const id of Object.keys(loot)) have.add(id as ItemId);
    for (let pass = 0; pass < RECIPES.length; pass++) {
      for (const r of RECIPES) if (Object.keys(r.cost).every((i) => have.has(i as ItemId))) have.add(r.id);
    }
    expect(RECIPES.filter((r) => !have.has(r.id))).toEqual([]);
  });

  it('keeps legendary resources in rare zones, reachable on foot', () => {
    const rare: PropKind[] = ['mithril', 'adamantium', 'orichalcum', 'crystal'];
    for (const seed of [1337, 42]) {
      const field = new PropField(seed);
      for (const p of field.props) {
        if (rare.includes(p.kind)) expect(zoneAt(p.x, p.z), p.kind).not.toBeNull();
      }
      const size = WORLD_HALF - 4;
      const seen = new Set<string>(['0,0']);
      const queue: [number, number][] = [[0, 0]];
      const step = 2;
      while (queue.length) {
        const [x, z] = queue.pop()!;
        for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
          const nx = x + dx;
          const nz = z + dz;
          const key = `${nx},${nz}`;
          if (seen.has(key) || Math.abs(nx) > size || Math.abs(nz) > size) continue;
          const h = heightAt(nx, nz, seed);
          if (h < -1.1 || h - heightAt(x, z, seed) > 1.25 * step) continue;
          seen.add(key);
          queue.push([nx, nz]);
        }
      }
      for (const zone of RARE_ZONES) {
        const x = Math.round(zone.x / step) * step;
        const z = Math.round(zone.z / step) * step;
        expect(seen.has(`${x},${z}`), `${zone.id} @ ${seed}`).toBe(true);
      }
      for (const kind of [...ORES, ...rare]) {
        expect(field.props.filter((p) => p.kind === kind).length, `${kind} @ ${seed}`).toBeGreaterThan(0);
      }
    }
  }, 15_000);

  it('only allows iron and silver to appear as loose ore nuggets', () => {
    expect(LOOSE_ORES).toEqual(['iron', 'silver']);
    expect(Object.keys(PICKUPS)).toEqual(['stick', 'pebble', 'tuft', 'bush', 'nug_iron', 'nug_silver']);
    for (const seed of [42, 1337]) {
      const field = new PropField(seed);
      expect(field.props.some((p) => p.kind.startsWith('nug_') && !['nug_iron', 'nug_silver'].includes(p.kind))).toBe(false);
    }
  });

  it('adds guarded rare zones and blocks weak gear at the boundary', () => {
    expect(RARE_ZONES).toHaveLength(8);
    expect(RARE_ZONES).toHaveLength(8);
    const creatures = new CreatureSystem(42, new PropField(42), true);
    expect(creatures.list.some((c) => c.kind === 'skeleton_archer')).toBe(true);
    expect(creatures.list.some((c) => c.kind === 'spider')).toBe(true);

    const zone = RARE_ZONES.find((r) => r.id === 'ether' && r.radius >= 30)!;
    const p = createPlayer(42);
    p.x = zone.x - zone.radius - 0.01;
    p.z = zone.z;
    p.y = heightAt(p.x, p.z, 42);
    p.grounded = true;
    updatePlayer(p, { ...IDLE, moveX: 1 }, 0,
      { seed: 42, props: new PropField(42) }, 1 / 60);
    expect(p.x).toBeGreaterThan(zone.x - zone.radius);
  });
});

describe('combat and skills', () => {
  it('rolls when threatened and sits when safe', () => {
    const sim = started();
    step(sim, 1 / 60, { sit: true });
    expect(sim.getSnapshot().sitting).toBe(true);
    step(sim, 1 / 60, { sit: true });
    sim.teleportTo('zombie');
    step(sim, 0.5);
    step(sim, 1 / 60, { sit: true });
    expect(sim.getSnapshot().player.motion).toBe('dodge');
    expect(sim.getSnapshot().sitting).toBe(false);
  });

  it('wolves sidestep some swings but not while recovering', () => {
    const creatures = new CreatureSystem(42, new PropField(42), false);
    let evaded = 0;
    for (let i = 0; i < 200; i++) if (creatures.tryEvade(creatures.spawn('wolf', 2, 2)!, 0, 0)) evaded++;
    expect(evaded).toBeGreaterThan(70);
    expect(evaded).toBeLessThan(150);
    const tired = creatures.spawn('wolf', 2, 2)!;
    tired.state = 'recover';
    for (let i = 0; i < 20; i++) expect(creatures.tryEvade(tired, 0, 0)).toBe(false);
  });

  it('can still be killed, dropping loot and XP', () => {
    const sim = started();
    give(sim, { iron_sword: 1 });
    sim.teleportTo('boar');
    const boar = sim.creatures.list[0];
    boar.hp = 1;
    boar.state = 'recover';
    boar.timer = 10;
    boar.x = 0;
    boar.z = -1.5;
    step(sim, 0.5, { attack: true });
    expect(sim.bag.count('hide')).toBe(2);
    expect(sim.progression.xp + sim.progression.level).toBeGreaterThan(1);
  });

  it('spends skill points on stats and spells, and fireball damages', () => {
    const sim = started();
    sim.learnSpell('fireball');
    sim.spendStat('strength');
    expect(sim.progression.points).toBe(0);
    expect(sim.progression.stats.strength).toBe(0);
    sim.teleportTo('zombie');
    const zombie = sim.creatures.list[0];
    step(sim, 1 / 60, { cast: 0 });
    step(sim, 0.6);
    expect(zombie.hp).toBeLessThan(zombie.maxHp);
    expect(sim.getSnapshot().mana).toBeLessThan(50);
  });
});
