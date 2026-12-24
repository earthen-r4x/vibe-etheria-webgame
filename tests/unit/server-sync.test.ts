import { afterEach, describe, expect, it, vi } from 'vitest';
import { EventBus } from '../../src/core/eventBus';
import { GameSimulation } from '../../src/core/simulation';
import type { GameEvents, RemotePlayer } from '../../src/core/types';
import { AuthoritativeClient } from '../../src/net/authoritative';

afterEach(() => vi.unstubAllGlobals());

const me = (hp: number): RemotePlayer => ({ id: 'me', name: 'Tôi', x: 0, z: 0, facing: 0, hp, stamina: 100 });

function started() {
  const bus = new EventBus<GameEvents>();
  const simulation = new GameSimulation({ bus, seed: 42, wildlife: false });
  simulation.start();
  return { bus, simulation };
}

describe('server state does not overwrite the local player', () => {
  it('keeps wounds and stamina, and only applies damage dealt on the server', () => {
    const { simulation } = started();
    simulation.setAuthoritativeState([me(100)], 'me');
    simulation.damage(30);
    simulation.setAuthoritativeState([{ ...me(100), stamina: 5 }], 'me');
    expect(simulation.getSnapshot().player).toMatchObject({ hp: 70, stamina: 100 });
    simulation.setAuthoritativeState([me(84)], 'me');
    expect(simulation.getSnapshot().player.hp).toBe(54);
  });

  it('a PvP kill is final', () => {
    const { simulation } = started();
    simulation.setAuthoritativeState([me(5)], 'me');
    simulation.setAuthoritativeState([me(0)], 'me');
    expect(simulation.getSnapshot().phase).toBe('dead');
  });

  it('joins afresh after respawning, so others can hit again', async () => {
    vi.stubGlobal('window', { setInterval: () => 1, clearInterval: () => {}, setTimeout: () => 1, clearTimeout: () => {} });
    const actions: string[] = [];
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async (_url: string, init: RequestInit) => {
      const { action } = JSON.parse(String(init.body)) as { action: string };
      actions.push(action);
      const data = action === 'join' ? { player: { user_id: 'me' } }
        : { players: [{ user_id: 'me', hp: 0 }] };
      return { ok: true, json: async () => ({ ok: true, data }) };
    }));
    const { bus, simulation } = started();
    const client = new AuthoritativeClient({ endpoint: 'https://server.test/game' }, simulation, bus);
    client.setToken('token');
    await new Promise((resolve) => setTimeout(resolve, 0));
    await client.state();
    expect(actions).toEqual(['join', 'state', 'leave', 'join']);
  });
  it('says why joining failed, then keeps trying', async () => {
    let retry = () => {};
    vi.stubGlobal('window', {
      setInterval: () => 1, clearInterval: () => {}, clearTimeout: () => {},
      setTimeout: (run: () => void) => { retry = run; return 1; },
    });
    let ready = false;
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => ({
      ok: ready,
      json: async () => ready ? { ok: true, data: { player: { user_id: 'me' } } }
        : { code: 'NOT_FOUND', message: 'Requested function was not found' },
    })));
    const { bus, simulation } = started();
    const seen: { connected: boolean; error?: string }[] = [];
    bus.on('multiplayer:changed', (state) => seen.push(state));
    new AuthoritativeClient({ endpoint: 'https://server.test/game' }, simulation, bus).setToken('token');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(seen.at(-1)).toMatchObject({ connected: false, error: 'Requested function was not found' });
    ready = true;
    retry();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(seen.at(-1)?.connected).toBe(true);
    expect(seen.at(-1)?.error).toBeUndefined();
  });
});

describe('positions shared straight between players', () => {
  it('moves a known player at once, ignores strangers and impossible jumps', async () => {
    vi.stubGlobal('window', { setInterval: () => 1, clearInterval: () => {}, setTimeout: () => 1, clearTimeout: () => {} });
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async (_url: string, init: RequestInit) => {
      const { action } = JSON.parse(String(init.body)) as { action: string };
      const data = action === 'join' ? { player: { user_id: 'me' } }
        : { players: [{ user_id: 'me', hp: 100 }, { user_id: 'ban', x: 1, z: 1, hp: 100 }] };
      return { ok: true, json: async () => ({ ok: true, data }) };
    }));
    let receive: (payload: unknown) => void = () => {};
    const { bus, simulation } = started();
    const client = new AuthoritativeClient({ endpoint: 'https://server.test/game' }, simulation, bus,
      (_room, onMove) => { receive = onMove; return { send: () => {}, close: () => {} }; });
    client.setToken('token');
    await new Promise((resolve) => setTimeout(resolve, 0));
    await client.state();
    const other = () => simulation.getSnapshot().remotePlayers[0];

    receive({ id: 'ban', x: 3, z: 2, facing: 1 });
    expect(other()).toMatchObject({ x: 3, z: 2, facing: 1 });
    receive({ id: 'ban', x: 300, z: 2, facing: 1 });
    receive({ id: 'la', x: 4, z: 4, facing: 0 });
    receive(null);
    expect(simulation.getSnapshot().remotePlayers).toHaveLength(1);
    expect(other()).toMatchObject({ x: 3, z: 2 });
    // The older server answer must not pull the player back.
    await client.state();
    expect(other()).toMatchObject({ x: 3, z: 2 });
  });
});

describe('player name', () => {
  it('is sent when joining, and again as soon as it changes', async () => {
    vi.stubGlobal('window', { setInterval: () => 1, clearInterval: () => {}, setTimeout: () => 1, clearTimeout: () => {} });
    const names: string[] = [];
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async (_url: string, init: RequestInit) => {
      const { action, name } = JSON.parse(String(init.body)) as { action: string; name?: string };
      if (action === 'join') names.push(name!);
      return { ok: true, json: async () => ({ ok: true, data: { player: { user_id: 'me' } } }) };
    }));
    const { bus, simulation } = started();
    const client = new AuthoritativeClient({ endpoint: 'https://server.test/game' }, simulation, bus);
    client.setName('Lan');
    client.setToken('token');
    await new Promise((resolve) => setTimeout(resolve, 0));
    client.setName('Lan');
    client.setName('Minh');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(names).toEqual(['Lan', 'Minh']);
  });
});
