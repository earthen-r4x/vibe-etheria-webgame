import { afterEach, describe, expect, it, vi } from 'vitest';
import { EventBus } from '../../src/core/eventBus';
import { diffWorld, parseOps, type RoomWorld } from '../../src/core/roomWorld';
import { GameSimulation } from '../../src/core/simulation';
import type { GameEvents } from '../../src/core/types';
import { AuthoritativeClient } from '../../src/net/authoritative';

afterEach(() => vi.unstubAllGlobals());
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const wall = (x: number) => ({ kind: 'wall_wood' as const, x, y: 0, z: 4, rotation: 0, life: -1, hp: 100, open: false });
const ids = (w: RoomWorld) => ({ walls: w.structures.map((s) => s.x), felled: w.depleted.map(([id]) => id) });

/** One stored record per room, as the deployed server keeps them. */
function server() {
  const entities = new Map<string, Record<string, unknown>>();
  vi.stubGlobal('window', { setInterval: () => 1, clearInterval: () => {}, setTimeout: () => 1, clearTimeout: () => {} });
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as { action: string; id: string; room_id: string; state: unknown };
    const user = (init.headers as Record<string, string>).Authorization.split(' ')[1];
    if (body.action === 'entity_upsert') entities.set(body.id, JSON.parse(JSON.stringify(body)) as Record<string, unknown>);
    const data = body.action === 'join' ? { player: { user_id: user } }
      : { entities: [...entities.values()].filter((e) => e.room_id === body.room_id) };
    return { ok: true, json: async () => ({ ok: true, data }) };
  }));
  return entities;
}

async function player(user: string, own: RoomWorld) {
  const bus = new EventBus<GameEvents>();
  const simulation = new GameSimulation({ bus, seed: 1337, wildlife: false });
  simulation.start();
  simulation.enterRoomWorld(own);
  // Make it this player's own world rather than a room's.
  (simulation as unknown as { personal: null }).personal = null;
  const client = new AuthoritativeClient({ endpoint: 'https://server.test/game' }, simulation, bus);
  client.setToken(user);
  await settle();
  const sync = async (now: number) => { (client as unknown as { syncWorld(n: number): void }).syncWorld(now); await settle(); };
  return { client, simulation, sync };
}

describe('the shared world of a room', () => {
  it('gives guests the creator\'s world and returns their own afterwards', async () => {
    server();
    const host = await player('chu', { structures: [wall(1)], depleted: [[5, 100]] });
    await host.client.joinRoom('nha');
    await host.sync(10_000);
    const guest = await player('khach', { structures: [wall(9)], depleted: [[7, 100]] });
    await guest.client.joinRoom('nha');
    await guest.sync(10_000);
    expect(ids(guest.simulation.sharedWorld())).toEqual({ walls: [1], felled: [5] });
    // Saving while visiting keeps the guest's own world, not the host's.
    const saved = guest.simulation.exportSave();
    expect(ids(saved)).toEqual({ walls: [9], felled: [7] });

    await guest.client.joinRoom('world');
    expect(ids(guest.simulation.sharedWorld())).toEqual({ walls: [9], felled: [7] });
  });

  it('passes on what is built, broken and felled', async () => {
    const stored = server();
    const host = await player('chu', { structures: [wall(1)], depleted: [] });
    await host.client.joinRoom('nha');
    await host.sync(10_000);
    const guest = await player('khach', { structures: [], depleted: [] });
    await guest.client.joinRoom('nha');
    await guest.sync(10_000);

    guest.simulation.changeRoomWorld({ put: [wall(2)], remove: [], gone: [[3, 60]] });
    await guest.sync(20_000);
    expect(JSON.stringify(stored.get('w:nha'))).toContain('"x":2');
    await host.sync(30_000);
    expect(ids(host.simulation.sharedWorld())).toEqual({ walls: [1, 2], felled: [3] });
  });

  it('keeps the own world of a player whose save arrives late', async () => {
    const simulation = new GameSimulation({ bus: new EventBus<GameEvents>(), seed: 1337, wildlife: false });
    const save = simulation.exportSave();
    simulation.enterRoomWorld({ structures: [wall(1)], depleted: [] });
    simulation.loadSave({ ...save, structures: [wall(9)] });
    expect(ids(simulation.sharedWorld()).walls).toEqual([1]);
    expect(ids(simulation.exportSave()).walls).toEqual([9]);
  });

  it('checks changes sent by others', () => {
    expect(parseOps({ put: [{ kind: 'toString' }], remove: [1, 'a'], gone: 'x' })).toEqual({ put: [], remove: ['a'], gone: [] });
    expect(diffWorld({ structures: [wall(1)], depleted: [] }, { structures: [], depleted: [] })?.remove).toHaveLength(1);
  });
});
