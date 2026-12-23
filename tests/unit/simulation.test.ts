import { describe, expect, it } from 'vitest';
import { cameraPosition } from '../../src/core/camera';
import { MONSTER_DAMAGE_SCALE, MONSTER_HP_SCALE, MONSTER_SPEED_SCALE } from '../../src/core/creatures';
import { advanceTimeOfDay, DAY_LENGTH_SECONDS, sunDirection } from '../../src/core/daynight';
import { EventBus } from '../../src/core/eventBus';
import { itemDef } from '../../src/core/items';
import { createPlayer, RUN_SPEED, updatePlayer } from '../../src/core/player';
import { PropField } from '../../src/core/props';
import { DEFAULT_CONTROL_BINDINGS, detectQuality, loadSettings } from '../../src/core/settings';
import { GameSimulation } from '../../src/core/simulation';
import { SafeStorage } from '../../src/core/storage';
import { heightAt, WORLD_HALF } from '../../src/core/terrain';
import type { GameEvents, InputState } from '../../src/core/types';

const IDLE: InputState = {
  moveX: 0, moveZ: 0, run: false, jump: false, dodge: false, attack: false, interact: false, attackHeld: false, sit: false, select: null, cast: null,
  lookX: 0, lookY: 0, zoom: 0, pausePressed: false,
};

function started(seed = 42): GameSimulation {
  const sim = new GameSimulation({ bus: new EventBus<GameEvents>(), seed, wildlife: false });
  sim.start();
  return sim;
}

function run(sim: GameSimulation, seconds: number, input: Partial<InputState> = {}): void {
  for (let i = 0; i < Math.round(seconds * 60); i++) sim.update(1 / 60, { ...IDLE, ...input });
}

describe('GameSimulation', () => {
  it('is deterministic for identical seeds and inputs', () => {
    const a = started();
    const b = started();
    for (const sim of [a, b]) run(sim, 3, { moveZ: 1, moveX: 0.4, run: true, lookX: 0.01 });
    expect(a.getSnapshot()).toEqual(b.getSnapshot());
  });

  it('transitions menu -> playing -> paused -> playing -> menu', () => {
    const bus = new EventBus<GameEvents>();
    const phases: string[] = [];
    bus.on('phase:changed', (p) => phases.push(p));
    const sim = new GameSimulation({ bus, seed: 7 });
    sim.start();
    sim.update(1 / 60, { ...IDLE, pausePressed: true });
    const tick = sim.getSnapshot().tick;
    run(sim, 0.5, { moveZ: 1 });
    expect(sim.getSnapshot().tick).toBe(tick);
    sim.togglePause();
    sim.reset(99);
    expect(sim.getSnapshot().seed).toBe(99);
    expect(phases).toEqual(['playing', 'paused', 'playing', 'menu']);
  });

  it('moves forward relative to the camera and stays grounded', () => {
    const sim = started();
    run(sim, 1, { moveZ: 1 });
    const p = sim.getSnapshot().player;
    expect(p.z).toBeLessThan(-3);
    expect(Math.abs(p.x)).toBeLessThan(1e-6);
    expect(p.y).toBeCloseTo(heightAt(p.x, p.z, 42), 5);
  });

  it('runs faster, drains stamina, and recovers after resting', () => {
    const sim = started();
    run(sim, 1, { moveZ: 1, run: true });
    const after = sim.getSnapshot().player;
    expect(-after.z).toBeCloseTo(RUN_SPEED, 0);
    expect(after.stamina).toBeLessThan(90);
    run(sim, 3);
    expect(sim.getSnapshot().player.stamina).toBe(100);
  });

  it('jumps and lands again without damage', () => {
    const sim = started();
    run(sim, 1 / 60, { jump: true });
    run(sim, 0.2);
    expect(sim.getSnapshot().player.y).toBeGreaterThan(heightAt(0, 0, 42) + 0.8);
    run(sim, 1);
    expect(sim.getSnapshot().player.grounded).toBe(true);
    expect(sim.getSnapshot().player.hp).toBe(100);
  });

  it('charges stamina for dodging and refuses when too low', () => {
    const sim = started();
    for (let i = 0; i < 8; i++) {
      run(sim, 1 / 60, { dodge: true });
      run(sim, 0.36);
    }
    expect(sim.getSnapshot().player.stamina).toBeGreaterThanOrEqual(0);
    expect(sim.getSnapshot().player.motion).not.toBe('dodge');
  });

  it('sits while walking and stands after a second of continued movement', () => {
    const sim = started();
    run(sim, 1 / 60, { moveZ: 1, sit: true });
    expect(sim.getSnapshot().sitting).toBe(true);
    run(sim, 1.1, { moveZ: 1 });
    expect(sim.getSnapshot().sitting).toBe(false);
  });

  it('rolls when C is pressed while running', () => {
    const sim = started();
    run(sim, 1 / 60, { moveZ: 1, run: true, sit: true });
    expect(sim.getSnapshot().player.dodgeTimer).toBeGreaterThan(0);
  });

  it('never walks through a prop or out of the world', () => {
    const sim = started();
    for (let i = 0; i < 4000; i++) {
      sim.update(1 / 60, { ...IDLE, moveZ: 1, run: true, lookX: Math.sin(i / 300) * 0.02 });
      const p = sim.getSnapshot().player;
      expect(Math.max(Math.abs(p.x), Math.abs(p.z))).toBeLessThanOrEqual(WORLD_HALF - 3);
      for (const o of sim.props.near(p.x, p.z)) {
        if (o.radius > 0 && p.y <= o.y + o.height) expect(Math.hypot(p.x - o.x, p.z - o.z)).toBeGreaterThan(o.radius + 0.2);
      }
    }
  });

  it('dies at zero HP and respawns', () => {
    const sim = started();
    sim.damage(1000);
    expect(sim.getSnapshot().phase).toBe('dead');
    sim.start();
    expect(sim.getSnapshot()).toMatchObject({ phase: 'playing', player: { hp: 100 } });
  });

  it('drops items on the ground and restores every item from the death grave', () => {
    const sim = started();
    sim.bag.add('stick', 3);
    sim.dropSlot(0);
    expect(sim.getSnapshot().droppedItems).toHaveLength(1);
    run(sim, 1 / 60, { interact: true });
    expect(sim.getSnapshot().inventory.stick).toBe(3);
    sim.bag.add('stone', 2);
    sim.damage(1000);
    expect(sim.getSnapshot()).toMatchObject({ phase: 'dead', grave: { x: 0, z: 0 } });
    expect(sim.getSnapshot().inventory).toEqual({});
    sim.start();
    run(sim, 1 / 60, { interact: true });
    expect(sim.getSnapshot().inventory).toMatchObject({ stick: 3, stone: 2 });
    expect(sim.getSnapshot().grave).toBeNull();
  });

  it('swims below the water surface', () => {
    const p = createPlayer(42);
    p.x = 55;
    p.z = 20;
    p.y = -0.5;
    p.grounded = false;
    updatePlayer(p, { ...IDLE, moveZ: 1 }, 0, { seed: 42, props: new PropField(42) }, 1 / 60);
    expect(p.swimming).toBe(true);
    expect(p.y).toBeLessThan(0);
    expect(p.grounded).toBe(false);
  });

  it('uses the expanded map and harder monster multipliers', () => {
    expect(WORLD_HALF).toBe(600);
    expect(MONSTER_HP_SCALE).toBe(1.35);
    expect(MONSTER_DAMAGE_SCALE).toBe(1.35);
    expect(MONSTER_SPEED_SCALE).toBe(1.08);
  });

  it('keeps the camera above the terrain', () => {
    const sim = started();
    const target = { x: 0, y: heightAt(0, 0, 42) + 1.6, z: 0 };
    const pos = cameraPosition(target, { yaw: 0, pitch: -0.15, distance: 14 }, 42, sim.props);
    expect(pos.y).toBeGreaterThanOrEqual(heightAt(pos.x, pos.z, 42) + 0.34);
  });

  it('cycles day and night', () => {
    expect(advanceTimeOfDay(23, DAY_LENGTH_SECONDS / 12)).toBeCloseTo(1);
    expect(sunDirection(12).y).toBeGreaterThan(0.9);
    expect(sunDirection(0).y).toBeLessThan(-0.9);
  });

  it('picks mobile-friendly defaults and survives corrupt saved settings', () => {
    expect(detectQuality({ touch: true, cores: 4 })).toBe('low');
    const storage = new SafeStorage(null);
    storage.setItem('etheria_settings', '{"quality":"nope"}');
    expect(loadSettings(storage, 'medium').quality).toBe('medium');
  });

  it('loads custom control bindings and keeps defaults for invalid keys', () => {
    const storage = new SafeStorage(null);
    storage.setJson('etheria_settings', {
      quality: 'medium',
      controls: { ...DEFAULT_CONTROL_BINDINGS, interact: 'KeyF', jump: 'BadKey' },
    });

    const settings = loadSettings(storage, 'medium');
    expect(settings.controls.interact).toBe('KeyF');
    expect(settings.controls.jump).toBe('Space');
  });

  it('renders rope with its own distinct icon', () => {
    expect(itemDef('rope').icon).toBe('rope');
  });
});
