import { describe, expect, it } from 'vitest';
import { CreatureSystem } from '../../src/core/creatures';
import { EventBus } from '../../src/core/eventBus';
import { PropField } from '../../src/core/props';
import { createQuestTracker, updateQuestTracker } from '../../src/core/quests';
import { GameSimulation } from '../../src/core/simulation';
import { createSurvival, updateSurvival } from '../../src/core/survival';
import { biomeAt, DESERT_POINT, heightAt, POISON_POINT, slopeAt } from '../../src/core/terrain';
import type { GameEvents, InputState } from '../../src/core/types';
import { weatherAt } from '../../src/core/weather';

const IDLE: InputState = {
  moveX: 0, moveZ: 0, run: false, jump: false, dodge: false, attack: false, interact: false,
  attackHeld: false, sit: false, select: null, cast: null, lookX: 0, lookY: 0, zoom: 0, pausePressed: false,
};

function started(): GameSimulation {
  const sim = new GameSimulation({ bus: new EventBus<GameEvents>(), seed: 42, wildlife: false });
  sim.start();
  return sim;
}

function step(sim: GameSimulation, input: Partial<InputState> = {}): void {
  sim.update(1 / 60, { ...IDLE, ...input });
}

describe('core slice', () => {
  it('creates deterministic rain and identifies desert/poison biomes', () => {
    expect(weatherAt(42, 4)).toEqual(weatherAt(42, 4));
    expect(weatherAt(42, 4).kind).toBe('rain');
    expect(weatherAt(42, 0).kind).toBe('clear');
    const desert = heightAt(DESERT_POINT.x, DESERT_POINT.z, 42);
    const poison = heightAt(POISON_POINT.x, POISON_POINT.z, 42);
    expect(biomeAt(DESERT_POINT.x, DESERT_POINT.z, 42, desert, slopeAt(DESERT_POINT.x, DESERT_POINT.z, 42))).toBe('desert');
    expect(biomeAt(POISON_POINT.x, POISON_POINT.z, 42, poison, slopeAt(POISON_POINT.x, POISON_POINT.z, 42))).toBe('poison');
  });

  it('accumulates poison exposure and drains HP', () => {
    const s = createSurvival();
    const env = { hour: 12, height: 2, inWater: false, nearFire: false, sheltered: false, warmth: 0, poisoned: true };
    expect(updateSurvival(s, env, 2)).toBeLessThan(0);
    expect(s.poison).toBeGreaterThan(0);
  });

  it('moves an Ancient Guardian through three boss phases', () => {
    const system = new CreatureSystem(42, new PropField(42), false);
    const boss = system.spawn('boss', 0, 0)!;
    system.hit(boss, 500, 0, 0);
    expect(boss.bossPhase).toBe(2);
    system.hit(boss, 500, 0, 0);
    expect(boss.bossPhase).toBe(3);
  });

  it('opens a chest once and triggers a trap once', () => {
    const sim = started();
    sim.teleportTo('desert');
    step(sim);
    expect(sim.getSnapshot().questTracker.quests[0].completed).toBe(true);

    sim.teleportTo('chest');
    expect(sim.getSnapshot().prompt?.type).toBe('chest');
    step(sim, { interact: true });
    expect(sim.getSnapshot().chests[0].opened).toBe(true);
    expect(sim.getSnapshot().inventory.ether_tonic).toBe(1);
    expect(sim.getSnapshot().questTracker.quests[1].completed).toBe(true);

    sim.teleportTo('trap');
    step(sim);
    const trap = sim.getSnapshot().traps[0];
    expect(trap.armed).toBe(false);
    expect(sim.getSnapshot().player.hp).toBeLessThan(100);
    expect(sim.getSnapshot().survival.poison).toBeGreaterThan(0);
  });

  it('tracks quest objectives in order', () => {
    const tracker = createQuestTracker();
    expect(updateQuestTracker(tracker, 'open_chest')).toBe(false);
    expect(updateQuestTracker(tracker, 'visit_desert')).toBe(true);
    expect(updateQuestTracker(tracker, 'open_chest')).toBe(true);
    expect(updateQuestTracker(tracker, 'defeat_boss')).toBe(true);
    expect(tracker.activeId).toBeNull();
  });
});
