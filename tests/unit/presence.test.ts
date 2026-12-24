import { afterEach, describe, expect, it, vi } from 'vitest';
import { EventBus } from '../../src/core/eventBus';
import { GameSimulation } from '../../src/core/simulation';
import type { GameEvents, MultiplayerSnapshot } from '../../src/core/types';
import { AuthoritativeClient } from '../../src/net/authoritative';
import { AFK_MS, IdleGuard } from '../../src/net/idle';
import { parsePose } from '../../src/net/pose';

afterEach(() => vi.unstubAllGlobals());

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function server(extra: () => Record<string, unknown>) {
  const calls: { action: string; keepalive?: boolean }[] = [];
  vi.stubGlobal('window', { setInterval: () => 1, clearInterval: () => {}, setTimeout: () => 1, clearTimeout: () => {} });
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async (_url: string, init: RequestInit) => {
    const { action } = JSON.parse(String(init.body)) as { action: string };
    calls.push({ action, keepalive: init.keepalive });
    const data = action === 'join' ? { player: { user_id: 'me' } } : extra();
    return { ok: true, json: async () => ({ ok: true, serverTime: Date.now(), data }) };
  }));
  const bus = new EventBus<GameEvents>();
  const simulation = new GameSimulation({ bus, seed: 42, wildlife: false });
  simulation.start();
  const seen: MultiplayerSnapshot[] = [];
  bus.on('multiplayer:changed', (s) => seen.push(s));
  let receive: (payload: unknown) => void = () => {};
  const client = new AuthoritativeClient({ endpoint: 'https://server.test/game' }, simulation, bus,
    (_room, onMove) => { receive = onMove; return { send: () => {}, close: () => {} }; });
  return { client, simulation, calls, seen, receive: (p: unknown) => receive(p) };
}

describe('being in a room', () => {
  it('leaves on the title screen and joins again on play', async () => {
    const { client, calls } = server(() => ({}));
    client.setPresent(false);
    client.setToken('token');
    await settle();
    expect(calls).toEqual([]);
    client.setPresent(true);
    await settle();
    client.setPresent(false);
    expect(calls.at(-1)).toEqual({ action: 'leave', keepalive: true });
    expect(client.connected).toBe(false);
    client.setPresent(true);
    await settle();
    expect(calls.at(-1)?.action).toBe('join');
  });

  it('takes back a join that lands after returning to the title screen', async () => {
    const { client, calls } = server(() => ({}));
    client.setToken('token');
    client.setPresent(false);
    await settle();
    expect(calls.map((c) => c.action)).toEqual(['join', 'leave']);
    expect(client.connected).toBe(false);
  });

  it('does not show players who have been silent too long', async () => {
    const at = (ago: number) => new Date(Date.now() - ago).toISOString();
    const { client, simulation } = server(() => ({
      players: [{ user_id: 'me', updated_at: at(200_000) }, { user_id: 'ma', updated_at: at(200_000) }, { user_id: 'ban', updated_at: at(1000) }],
    }));
    client.setToken('token');
    await settle();
    await client.state();
    expect(simulation.getSnapshot().remotePlayers.map((p) => p.id)).toEqual(['ban']);
  });

  it('copies what another player is doing', async () => {
    const { client, simulation, receive } = server(() => ({ players: [{ user_id: 'ban', x: 1, z: 1 }] }));
    client.setToken('token');
    await settle();
    await client.state();
    receive({ id: 'ban', x: 2, z: 1, facing: 0, pose: { y: 3, motion: 'run', sitting: true, attack: 0.4, held: 'khong_co', equipment: {} } });
    expect(simulation.getSnapshot().remotePlayers[0].pose).toMatchObject({ y: 3, motion: 'run', sitting: true, attack: 0.4, held: null });
    expect(parsePose({ y: 0, motion: 'bay', held: 'toString' }, 0)).toMatchObject({ motion: 'idle', held: null });
    expect(parsePose({ motion: 'run' }, 0)).toBeUndefined();
  });

  it('removes chat lines after 30 seconds', async () => {
    const line = (id: string, ago: number) => ({ id, user_id: 'ban', name: 'B', message: id, created_at: new Date(Date.now() - ago).toISOString() });
    const messages = [line('moi', 1000), line('cu', 45_000)];
    const { client, seen } = server(() => ({ messages }));
    client.setToken('token');
    await settle();
    await client.chatState();
    expect(seen.at(-1)?.chat.map((m) => m.id)).toEqual(['moi']);
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 31_000);
    await client.chatState();
    expect(seen.at(-1)?.chat).toEqual([]);
    vi.restoreAllMocks();
  });
});

describe('away from the keyboard', () => {
  it('expires after ten quiet minutes, even if the first sign of life comes late', () => {
    let kicked = 0;
    let watching = true;
    const idle = new IdleGuard(() => kicked++, () => watching, 0);
    idle.activity(AFK_MS - 1);
    idle.check(AFK_MS + 1000);
    expect(kicked).toBe(0);
    idle.activity(3 * AFK_MS);
    expect(kicked).toBe(1);
    watching = false;
    idle.check(10 * AFK_MS);
    expect(kicked).toBe(1);
  });
});
