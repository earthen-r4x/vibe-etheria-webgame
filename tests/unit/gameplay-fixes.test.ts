import { describe, expect, it } from 'vitest';
import { EventBus } from '../../src/core/eventBus';
import { parseSave } from '../../src/core/save';
import { GameSimulation } from '../../src/core/simulation';
import type { GameEvents, InputState } from '../../src/core/types';

const IDLE: InputState = {
  moveX: 0, moveZ: 0, run: false, jump: false, dodge: false, attack: false, interact: false, attackHeld: false, sit: false, select: null, cast: null,
  lookX: 0, lookY: 0, zoom: 0, pausePressed: false,
};

function started(): GameSimulation {
  const sim = new GameSimulation({ bus: new EventBus<GameEvents>(), seed: 42, wildlife: false });
  sim.start();
  return sim;
}

const dropped = (sim: GameSimulation, item: string): number =>
  sim.getSnapshot().droppedItems.filter((d) => d.item === item).reduce((n, d) => n + d.count, 0);

describe('graves', () => {
  it('survives a second death with empty hands', () => {
    const sim = started();
    sim.bag.add('stone', 4);
    sim.damage(1000);
    sim.start();
    sim.damage(1000);
    sim.start();
    sim.update(1 / 60, { ...IDLE, interact: true });
    expect(sim.getSnapshot().inventory.stone).toBe(4);
  });

  it('spills the older grave when a newer one replaces it', () => {
    const sim = started();
    sim.bag.add('stone', 4);
    sim.damage(1000);
    sim.start();
    sim.bag.add('stick', 1);
    sim.damage(1000);
    expect(dropped(sim, 'stone')).toBe(4);
    expect(sim.getSnapshot().grave?.slots.some((s) => s?.id === 'stick')).toBe(true);
  });

  it('keeps what was gathered after dying when the grave is opened', () => {
    const sim = started();
    sim.bag.add('stone', 4);
    sim.damage(1000);
    sim.start();
    sim.bag.add('stick', 2);
    sim.update(1 / 60, { ...IDLE, interact: true });
    expect(sim.getSnapshot().inventory).toMatchObject({ stone: 4, stick: 2 });
  });
});

describe('saves from before chests existed', () => {
  it('still has the chest and the trap', () => {
    const old = JSON.parse(JSON.stringify(started().exportSave())) as Record<string, unknown>;
    delete old.chests;
    delete old.traps;
    delete old.day;
    const sim = started();
    sim.loadSave(parseSave(old)!);
    expect(sim.getSnapshot().chests).toHaveLength(1);
    expect(sim.getSnapshot().traps).toHaveLength(1);
  });
});
