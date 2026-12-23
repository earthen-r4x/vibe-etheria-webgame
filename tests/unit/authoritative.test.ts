import { afterEach, describe, expect, it, vi } from 'vitest';
import { EventBus } from '../../src/core/eventBus';
import { GameSimulation } from '../../src/core/simulation';
import type { GameEvents } from '../../src/core/types';
import { AuthoritativeClient } from '../../src/net/authoritative';

afterEach(() => vi.unstubAllGlobals());

describe('AuthoritativeClient', () => {
  it('joins with the access token and sends server-authoritative attack requests', async () => {
    let interval: (() => void) | null = null;
    vi.stubGlobal('window', {
      setInterval: (callback: () => void) => { interval = callback; return 1; },
      clearInterval: vi.fn(),
    });
    vi.stubGlobal('crypto', { randomUUID: () => 'request-1' });
    const responses = [
      { ok: true, data: { player: { user_id: 'local', name: 'Test', x: 0, z: 0, hp: 100, stamina: 100 } } },
      { ok: true, data: { accepted: true, damage: 28, target_hp: 72 } },
    ];
    const fetchMock = vi.fn().mockImplementation(async () => ({
      ok: true,
      json: async () => responses.shift(),
    }));
    vi.stubGlobal('fetch', fetchMock);

    const bus = new EventBus<GameEvents>();
    const simulation = new GameSimulation({ bus, seed: 42, wildlife: false });
    simulation.start();
    const client = new AuthoritativeClient({ endpoint: 'https://server.test/game' }, simulation, bus);
    client.setToken('access-token');
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(fetchMock).toHaveBeenCalledWith('https://server.test/game', expect.objectContaining({
      headers: expect.objectContaining({ Authorization: 'Bearer access-token' }),
    }));
    expect(interval).not.toBeNull();

    bus.emit('remote:attack', { targetId: 'target', weapon: 'iron_sword' });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const attack = fetchMock.mock.calls[1]?.[1] as RequestInit;
    expect(JSON.parse(String(attack.body))).toMatchObject({
      action: 'attack', target_id: 'target', weapon: 'iron_sword', request_id: 'request-1',
    });
  });

  it('supports chat, party, guild and room actions through the same token', async () => {
      vi.stubGlobal('window', {
        setInterval: vi.fn(() => 1),
        clearInterval: vi.fn(),
      });
      const fetchMock = vi.fn().mockImplementation(async () => ({
        ok: true,
        json: async () => ({ ok: true, data: {} }),
      }));
      vi.stubGlobal('fetch', fetchMock);
      const bus = new EventBus<GameEvents>();
      const simulation = new GameSimulation({ bus, seed: 42, wildlife: false });
      const client = new AuthoritativeClient({ endpoint: 'https://server.test/game' }, simulation, bus);
      client.setToken('access-token');
      await new Promise((resolve) => setTimeout(resolve, 0));
      await client.chatSend('Xin chào');
      await client.partyCreate('Party A');
      await client.guildCreate('Guild A');
      await client.roomCreate('arena');
      const bodies = fetchMock.mock.calls.map((call) => JSON.parse(String((call[1] as RequestInit).body)));
      expect(bodies.map((body) => body.action)).toEqual(['join', 'chat_send', 'party_create', 'guild_create', 'room_create']);
      expect(bodies[1]).toMatchObject({ room_id: 'world', message: 'Xin chào' });
  });
});
