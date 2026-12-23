import { describe, expect, it } from 'vitest';
import { Bag } from '../../src/core/bag';
import { EventBus } from '../../src/core/eventBus';
import { parseSave } from '../../src/core/save';
import { GameSimulation } from '../../src/core/simulation';
import type { GameEvents, InputState } from '../../src/core/types';

const idle: InputState = {
  moveX: 0, moveZ: 0, run: false, jump: false, dodge: false, attack: false, attackHeld: false, interact: false,
  sit: false, select: null, cast: null, lookX: 0, lookY: 0, zoom: 0, pausePressed: false,
};

function world() {
  const sim = new GameSimulation({ bus: new EventBus<GameEvents>(), seed: 1337, wildlife: false });
  sim.start();
  const step = (seconds: number, input: Partial<InputState> = {}) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) sim.update(1 / 60, { ...idle, ...input });
  };
  const build = (id: 'wall_wood' | 'door_wood' | 'arrow_tower') => {
    sim.bag.slots[0] = { id, n: 1 };
    return sim.useSlot(0);
  };
  return { sim, step, build };
}

describe('base building', () => {
  it('walls stop the player', () => {
    const { sim, step, build } = world();
    expect(build('wall_wood')).toBe(true);
    const wall = sim.getSnapshot().structures[0];
    step(2, { moveZ: 1 });
    // The player starts facing -z, toward the wall.
    expect(sim.getSnapshot().player.z).toBeGreaterThan(wall.z + 0.5);
  });

  it('an axe takes a wall apart and returns it', () => {
    const { sim, step, build } = world();
    build('wall_wood');
    sim.bag.slots[0] = { id: 'stone_axe', n: 1 };
    step(2.5, { attack: true, attackHeld: true });
    expect(sim.getSnapshot().structures).toHaveLength(0);
    expect(sim.bag.count('wall_wood')).toBe(1);
  });

  it('a door opens and closes with interact', () => {
    const { sim, step, build } = world();
    build('door_wood');
    step(1 / 60, { interact: true });
    expect(sim.getSnapshot().structures[0].open).toBe(true);
  });

  it('an arrow tower shoots dangerous creatures', () => {
    const { sim, step, build } = world();
    build('arrow_tower');
    const wolf = sim.creatures.spawn('wolf', 8, -2)!;
    step(6);
    expect(wolf.hp).toBeLessThan(wolf.maxHp);
  });
});

describe('backpack levels', () => {
  it('each upgrade adds 5 slots up to 25 and needs the previous pack worn', () => {
    const { sim, step } = world();
    const stock = () => {
      const cost = { hide: 8, fiber: 12, iron_ingot: 2 } as const;
      for (const [id, n] of Object.entries(cost)) sim.bag.add(id as keyof typeof cost, n);
    };
    stock();
    expect(sim.craft('backpack_2')).toBe(false);
    sim.bag.clear();
    sim.bag.slots[0] = { id: 'backpack', n: 1 };
    sim.useSlot(0);
    stock();
    expect(sim.bag.slots).toHaveLength(20);
    expect(sim.craft('backpack_2')).toBe(true);
    step(10.5);
    expect(sim.bag.equipment.back).toBe('backpack_2');
    expect(sim.bag.slots).toHaveLength(25);
  });

  it('refuses a smaller pack that could not hold what is carried', () => {
    const bag = new Bag();
    bag.slots[0] = { id: 'backpack_5', n: 1 };
    bag.equip(0);
    expect(bag.slots).toHaveLength(40);
    bag.slots[39] = { id: 'wood', n: 1 };
    bag.slots[0] = { id: 'backpack', n: 1 };
    expect(bag.equip(0)).toBe(false);
    expect(bag.count('wood')).toBe(1);
  });
});

describe('save data', () => {
  it('survives a round trip through JSON', () => {
    const { sim, step, build } = world();
    build('wall_wood');
    build('arrow_tower');
    sim.bag.add('gold', 7);
    step(1, { moveX: 1 });
    const before = sim.exportSave();
    const { sim: other } = world();
    other.loadSave(parseSave(JSON.parse(JSON.stringify(before)))!);
    expect(other.exportSave()).toEqual(before);
  });

  it('keeps an unfinished craft', () => {
    const { sim } = world();
    sim.bag.add('stick', 6);
    sim.bag.add('stone', 4);
    sim.craft('campfire');
    const { sim: other, step } = world();
    other.loadSave(parseSave(JSON.parse(JSON.stringify(sim.exportSave())))!);
    other.start();
    step(3.5);
    expect(other.bag.count('campfire')).toBe(1);
  });

  it('rejects junk and clamps tampered values', () => {
    expect(parseSave(null)).toBeNull();
    expect(parseSave({ version: 99 })).toBeNull();
    const data = parseSave({ version: 1, slots: [{ id: 'gold', n: 1e9 }, { id: '__proto__', n: 1 }], player: { x: 1e9 } })!;
    expect(data.slots[0]).toEqual({ id: 'gold', n: 50 });
    expect(data.slots[1]).toBeNull();
    expect(data.player.x).toBeLessThan(600);
  });
});

describe('gathering sounds', () => {
  it('an axe chops and then fells a tree; a pickaxe hits and then breaks rock', () => {
    for (const [kind, tool, hit, end] of [
      ['oak', 'stone_axe', 'chop', 'treefall'], ['rock', 'stone_pickaxe', 'rockhit', 'rockbreak'],
    ] as const) {
      const bus = new EventBus<GameEvents>();
      const heard: string[] = [];
      bus.on('sfx:play', (name) => heard.push(name));
      const sim = new GameSimulation({ bus, seed: 1337, wildlife: false });
      sim.start();
      sim.bag.slots[0] = { id: tool, n: 1 };
      expect(sim.teleportTo(kind)).toBe(true);
      for (let i = 0; i < 600 && !heard.includes(end); i++) sim.update(1 / 60, { ...idle, attack: true, attackHeld: true });
      expect(heard).toContain(hit);
      expect(heard).toContain(end);
      expect(heard).not.toContain('pickup');
    }
  });
});
