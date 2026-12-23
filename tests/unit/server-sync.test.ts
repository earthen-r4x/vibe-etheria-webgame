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
    vi.stubGlobal('window', { setInterval: () => 1, clearInterval: () => {} });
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
});
