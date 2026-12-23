import type { EventBus } from '../core/eventBus';
import type { GameSimulation } from '../core/simulation';
import type {
  GameEvents, MultiplayerMessage, MultiplayerMember, MultiplayerRoom, MultiplayerSnapshot, RemotePlayer,
} from '../core/types';

export interface AuthoritativeConfig {
  endpoint: string;
}

type ServerPlayer = {
  user_id?: string;
  id?: string;
  name?: string;
  x?: number;
  z?: number;
  facing?: number;
  hp?: number;
  stamina?: number;
};

export type ServerResponse = {
  ok?: boolean;
  data?: {
    player?: ServerPlayer;
    players?: ServerPlayer[];
    [key: string]: unknown;
  };
  error?: { code?: string; message?: string };
};

const number = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

export class AuthoritativeClient {
  private token: string | null = null;
  private localId: string | null = null;
  private timer = 0;
  private lastMove = 0;
  private lastSent = { x: 0, z: 0, facing: 0 };
  private joining = false;
  private lastPingAt = 0;
  private pingMs = 0;
  private failedRequests = 0;
  private requestCount = 0;
  private roomId = 'world';
  private readonly snapshot: MultiplayerSnapshot = {
    connected: false, players: [], chat: [], party: [], guild: [], rooms: [],
  };

  constructor(
    private readonly config: AuthoritativeConfig,
    private readonly simulation: GameSimulation,
    private readonly bus: EventBus<GameEvents>,
  ) {
    bus.on('remote:attack', ({ targetId, weapon }) => void this.attack(targetId, weapon));
  }

  setToken(token: string | null): void {
    if (token === this.token) return;
    const previous = this.token;
    this.token = token;
    if (!token) {
      if (previous) void this.request('leave', previous, { room_id: this.roomId });
      this.localId = null;
      window.clearInterval(this.timer);
      this.timer = 0;
      this.snapshot.connected = false;
      this.emit();
      return;
    }
    void this.join(token, this.roomId);
  }

  async joinRoom(roomId: string): Promise<void> {
    if (!this.token || !roomId.trim()) return;
    this.roomId = roomId.trim().slice(0, 64);
    await this.join(this.token, this.roomId);
  }

  private async join(token: string, roomId: string): Promise<void> {
    if (this.joining) return;
    this.joining = true;
    try {
      const response = await this.request('join', token, { room_id: roomId, name: 'Etheria Player' });
      this.localId = response.data?.player?.user_id ?? response.data?.player?.id ?? null;
      if (this.localId) {
        this.snapshot.connected = true;
        this.emit();
        window.clearInterval(this.timer);
        this.timer = window.setInterval(() => void this.tick(), 250);
      }
    } finally {
      this.joining = false;
    }
  }

  private async tick(): Promise<void> {
    if (!this.token || this.simulation.getSnapshot().phase !== 'playing') return;
    const now = Date.now();
    if (now - this.lastPingAt >= 1000) {
      this.lastPingAt = now;
      const started = performance.now();
      const response = await this.request('state', this.token, { room_id: this.roomId });
      this.pingMs = Math.round(performance.now() - started);
      if (response.ok === false) this.failedRequests += 1;
      this.requestCount += 1;
      this.bus.emit('network:stats', {
        pingMs: this.pingMs,
        lossPercent: this.requestCount ? (this.failedRequests / this.requestCount) * 100 : 0,
      });
    }
    const p = this.simulation.getSnapshot().player;
    const moved = Math.hypot(p.x - this.lastSent.x, p.z - this.lastSent.z) > 0.08
      || Math.abs(p.facing - this.lastSent.facing) > 0.12;
    if (moved && now - this.lastMove >= 250) {
      this.lastMove = now;
      this.lastSent = { x: p.x, z: p.z, facing: p.facing };
      void this.request('move', this.token, { room_id: this.roomId, x: p.x, z: p.z, facing: p.facing });
    }
    if (now % 1000 < 250) await this.state();
  }

  async state(): Promise<void> {
    if (!this.token) return;
    const response = await this.request('state', this.token, { room_id: this.roomId });
    const players = (response.data?.players ?? []).map((p): RemotePlayer => ({
      id: p.user_id ?? p.id ?? '',
      name: p.name ?? 'Player',
      x: number(p.x, 0),
      z: number(p.z, 0),
      facing: number(p.facing, 0),
      hp: Math.round(number(p.hp, 100)),
      stamina: Math.round(number(p.stamina, 100)),
    })).filter((p) => p.id);
    this.snapshot.players = players;
    this.simulation.setAuthoritativeState(players, this.localId);
    this.emit();
  }

  private async attack(targetId: string, weapon: string): Promise<void> {
    if (!this.token) return;
    await this.request('attack', this.token, {
      room_id: this.roomId, target_id: targetId, weapon, request_id: crypto.randomUUID(),
    });
    await this.state();
  }

  async request(action: string, token: string, body: Record<string, unknown> = {}): Promise<ServerResponse> {
    try {
      const response = await fetch(this.config.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action, ...body }),
      });
      const json = await response.json() as ServerResponse;
      this.requestCount += 1;
      if (!response.ok || json.ok === false) this.failedRequests += 1;
      if (!response.ok || json.ok === false) return json;
      return json;
    } catch {
      this.requestCount += 1;
      this.failedRequests += 1;
      return { ok: false, error: { code: 'NETWORK', message: 'Không kết nối được server xác thực' } };
    }
  }

  async call(action: string, body: Record<string, unknown> = {}): Promise<ServerResponse> {
    if (!this.token) return { ok: false, error: { code: 'AUTH', message: 'Chưa đăng nhập' } };
    return this.request(action, this.token, body);
  }

  chatSend(message: string): Promise<ServerResponse> {
    return this.call('chat_send', { room_id: this.roomId, message });
  }

  async chatState(): Promise<ServerResponse> {
    const response = await this.call('chat_state', { room_id: this.roomId });
    const data = response.data as { messages?: MultiplayerMessage[] } | undefined;
    this.snapshot.chat = data?.messages ?? [];
    this.emit();
    return response;
  }

  partyCreate(name: string): Promise<ServerResponse> {
    return this.call('party_create', { room_id: this.roomId, name });
  }

  partyInvite(partyId: string, userId: string): Promise<ServerResponse> {
    return this.call('party_invite', { party_id: partyId, user_id: userId });
  }

  partyAccept(partyId: string): Promise<ServerResponse> {
    return this.call('party_accept', { party_id: partyId });
  }

  partyLeave(partyId: string): Promise<ServerResponse> {
    return this.call('party_leave', { party_id: partyId });
  }

  partyState(partyId: string): Promise<ServerResponse> {
    return this.partyRead(partyId);
  }

  guildCreate(name: string): Promise<ServerResponse> {
    return this.call('guild_create', { name });
  }

  guildInvite(guildId: string, userId: string): Promise<ServerResponse> {
    return this.call('guild_invite', { guild_id: guildId, user_id: userId });
  }

  guildAccept(guildId: string): Promise<ServerResponse> {
    return this.call('guild_accept', { guild_id: guildId });
  }

  guildLeave(guildId: string): Promise<ServerResponse> {
    return this.call('guild_leave', { guild_id: guildId });
  }

  guildState(guildId: string): Promise<ServerResponse> {
    return this.guildRead(guildId);
  }

  roomCreate(roomId: string): Promise<ServerResponse> {
    return this.call('room_create', { room_id: roomId });
  }

  roomState(): Promise<ServerResponse> {
    return this.roomRead();
  }

  entityUpsert(entity: Record<string, unknown>): Promise<ServerResponse> {
    return this.call('entity_upsert', { room_id: this.roomId, ...entity });
  }

  entityState(): Promise<ServerResponse> {
    return this.call('entity_state', { room_id: this.roomId });
  }

  buildingUpsert(building: Record<string, unknown>): Promise<ServerResponse> {
    return this.call('building_upsert', { room_id: this.roomId, ...building });
  }

  buildingState(): Promise<ServerResponse> {
    return this.call('building_state', { room_id: this.roomId });
  }

  characterUpsert(character: Record<string, unknown>): Promise<ServerResponse> {
    return this.call('character_upsert', character);
  }

  characterState(): Promise<ServerResponse> {
    return this.call('character_state');
  }

  inventoryUpsert(inventory: Record<string, unknown>): Promise<ServerResponse> {
    return this.call('inventory_upsert', inventory);
  }

  inventoryState(): Promise<ServerResponse> {
    return this.call('inventory_state');
  }

  statsUpsert(stats: Record<string, unknown>): Promise<ServerResponse> {
    return this.call('stats_upsert', stats);
  }

  statsState(): Promise<ServerResponse> {
    return this.call('stats_state');
  }

  private async partyRead(partyId: string): Promise<ServerResponse> {
    const response = await this.call('party_state', { party_id: partyId });
    const data = response.data as { members?: MultiplayerMember[] } | undefined;
    this.snapshot.party = data?.members ?? [];
    this.emit();
    return response;
  }

  private async guildRead(guildId: string): Promise<ServerResponse> {
    const response = await this.call('guild_state', { guild_id: guildId });
    const data = response.data as { members?: MultiplayerMember[] } | undefined;
    this.snapshot.guild = data?.members ?? [];
    this.emit();
    return response;
  }

  private async roomRead(): Promise<ServerResponse> {
    const response = await this.call('room_state');
    const data = response.data as { rooms?: MultiplayerRoom[] } | undefined;
    this.snapshot.rooms = data?.rooms ?? [];
    this.emit();
    return response;
  }

  private emit(): void {
    this.bus.emit('multiplayer:changed', {
      connected: this.snapshot.connected,
      players: this.snapshot.players.map((p) => ({ ...p })),
      chat: this.snapshot.chat.map((m) => ({ ...m })),
      party: this.snapshot.party.map((m) => ({ ...m })),
      guild: this.snapshot.guild.map((m) => ({ ...m })),
      rooms: this.snapshot.rooms.map((r) => ({ ...r })),
    });
  }

  dispose(): void {
    window.clearInterval(this.timer);
    if (this.token) void this.request('leave', this.token, { room_id: this.roomId });
    this.token = null;
  }
}
