import type { EventBus } from '../core/eventBus';
import {
  applyOps, diffWorld, parseOps, parseWorld, type RoomWorld, type WorldOps,
} from '../core/roomWorld';
import type { GameSimulation } from '../core/simulation';
import { CREATURE_SYNC_MS, type CreatureNetEvent } from '../core/creatures';
import type {
  GameEvents, MultiplayerMessage, MultiplayerRoom, MultiplayerSnapshot, RemotePlayer,
} from '../core/types';
import type { CreaturePacket, DeathPacket, DropPacket, GravePacket, Motion, MotionLink, OpenMotion } from './motion';
import { parsePose } from './pose';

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
  updated_at?: string;
};

export type ServerResponse = {
  ok?: boolean;
  serverTime?: number;
  message?: string;
  data?: {
    player?: ServerPlayer;
    players?: ServerPlayer[];
    [key: string]: unknown;
  };
  error?: { code?: string; message?: string };
};

const SERVER_WEAPONS: Record<string, string> = {
  wood_spear: 'wood_spear', iron_spear: 'wood_spear', iron_sword: 'iron_sword',
  mithril_sword: 'mithril_sword', orichalcum_blade: 'orichalcum_blade',
};

const MAX_DRIFT = 15;
const LIVE_MS = 1500;
const SEND_MS = 100;
const POLL_MS = 500;
const HEARTBEAT_MS = 20_000;
const GONE_MS = 90_000;
const CHAT_MS = 30_000;

const worldId = (roomId: string): string => `w:${roomId}`.slice(0, 64);

const number = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const cloneWorld = (world: RoomWorld): RoomWorld => ({
  structures: world.structures.map((s) => ({ ...s })),
  depleted: world.depleted.map(([id, at]) => [id, at] as [number, number]),
  ...(world.clock ? { clock: { ...world.clock } } : {}),
  ...(world.rainIntensity !== undefined ? { rainIntensity: world.rainIntensity } : {}),
});

type EntityRecord = { id?: string; state?: Record<string, unknown>; revision?: number };

export class AuthoritativeClient {
  private token: string | null = null;
  private localId: string | null = null;
  private timer = 0;
  private lastMove = 0;
  private lastSent = { x: 0, z: 0, facing: 0 };
  private joining = false;
  private pendingJoin = false;
  private roomEpoch = 0;
  private world: RoomWorld | null = null;
  private worldRev = 0;
  private lastSavedWorld: RoomWorld | null = null;
  private pendingOps: WorldOps[] = [];
  private worldDirty = false;
  private worldBusy = false;
  private worldSavedAt = 0;
  private worldCheckedAt = 0;
  private present = true;
  private readonly chatEnds = new Map<string, number>();
  private retry = 0;
  private lastPollAt = 0;
  private polling = false;
  private link: MotionLink | null = null;
  private lastShared = { at: 0, x: 0, z: 0, facing: 0, doing: '' };
  private readonly server = new Map<string, { x: number; z: number }>();
  private readonly live = new Map<string, Motion & { at: number; seen: RemotePlayer['pose'] }>();
  private pingMs = 0;
  private failedRequests = 0;
  private requestCount = 0;
  private roomId = 'world';
  private name = 'Người chơi';
  private readonly snapshot: MultiplayerSnapshot = {
    connected: false, players: [], chat: [], rooms: [],
  };
  private isCreatureHost = true;
  private lastCreatureShared = 0;

  constructor(
    private readonly config: AuthoritativeConfig,
    private readonly simulation: GameSimulation,
    private readonly bus: EventBus<GameEvents>,
    private readonly openMotion?: OpenMotion,
  ) {
    bus.on('remote:attack', ({ targetId, weapon }) => void this.attack(targetId, weapon));
    this.simulation.setCreatureAuthority(true);
  }

  setToken(token: string | null): void {
    if (token === this.token) return;
    const previous = this.token;
    this.token = token;
    window.clearTimeout(this.retry);
    if (!token) {
      this.leaveRoom(previous);
      return;
    }
    if (this.present) void this.join(token, this.roomId);
  }

  setPresent(present: boolean): void {
    if (present === this.present) return;
    this.present = present;
    window.clearTimeout(this.retry);
    if (!present) this.leaveRoom(this.token);
    else if (this.token) void this.join(this.token, this.roomId);
  }

  get connected(): boolean {
    return this.snapshot.connected;
  }

  private quit(token: string, roomId: string, member: boolean): void {
    const saving = member && this.world && this.worldDirty ? this.saveWorld(token, roomId, this.world) : null;
    this.world = null;
    this.lastSavedWorld = null;
    this.pendingOps = [];
    this.worldRev = 0;
    this.worldDirty = false;
    this.worldCheckedAt = 0;
    this.simulation.leaveRoomWorld();
    if (!member) return;
    const leave = (): void => void this.request('leave', token, { room_id: roomId }, true);
    if (saving) void saving.finally(leave);
    else leave();
  }

  private syncWorld(now: number): void {
    if (!this.localId || !this.token) return;
    if (!this.world) {
      if (now - this.worldCheckedAt >= 500) void this.loadWorld(now);
      return;
    }
    const current = this.simulation.sharedWorld();
    const ops = diffWorld(this.world, current);
    this.world = current;
    if (ops) {
      this.link?.send({ id: this.localId, world: ops });
      this.worldDirty = true;
    }
    if (this.worldDirty) {
      if (now - this.worldSavedAt >= 1000) void this.saveWorld(this.token, this.roomId, this.world);
    } else if (now - this.worldCheckedAt >= 2000) {
      void this.loadWorld(now);
    }
  }

  private async loadWorld(now: number): Promise<void> {
    if (this.worldBusy || !this.token) return;
    this.worldBusy = true;
    this.worldCheckedAt = now;
    const { token, roomId, roomEpoch } = this;
    try {
      const response = await this.request('entity_state', token, { room_id: roomId });
      if (this.roomEpoch !== roomEpoch || !this.localId) return;
      const entities = (response.data as { entities?: EntityRecord[] } | undefined)?.entities;
      if (!entities) return;

      const record = entities.find((e) => e.id === worldId(roomId));
      const stored = parseWorld(record?.state?.world);
      if (!stored) {
        if (this.world) return;
        const initial = this.simulation.sharedWorld();
        this.simulation.enterRoomWorld(initial);
        this.world = initial;
        this.lastSavedWorld = cloneWorld(initial);
        this.worldRev = 0;
        await this.saveWorld(token, roomId, initial);
        return;
      }

      if (this.worldDirty) {
        if (stored.clock) this.simulation.syncClockFrom(stored.clock);
        if (typeof stored.rainIntensity === 'number') this.simulation.syncRainFrom(stored.rainIntensity);
        return;
      }

      const rev = Number(record?.revision) || 0;
      if (this.world && rev === this.worldRev && diffWorld(this.world, stored) === null) {
        this.applyPendingOps();
        if (stored.clock) this.simulation.syncClockFrom(stored.clock);
        if (typeof stored.rainIntensity === 'number') this.simulation.syncRainFrom(stored.rainIntensity);
        return;
      }

      this.worldRev = rev;
      this.simulation.enterRoomWorld(stored);
      this.world = this.simulation.sharedWorld();
      this.lastSavedWorld = cloneWorld(stored);
      this.applyPendingOps();

      const diverges = diffWorld(stored, this.world);
      this.worldDirty = diverges !== null;
    } finally {
      this.worldBusy = false;
    }
  }

  private async saveWorld(token: string, roomId: string, world: RoomWorld): Promise<void> {
    this.worldDirty = false;
    this.worldSavedAt = Date.now();
    const baseRev = this.worldRev;
    const response = await this.request('entity_upsert', token, {
      room_id: roomId, id: worldId(roomId), kind: 'world', x: 0, z: 0, hp: 0,
      state: { by: this.localId, world },
      baseRev,
    });

    if (response.ok === false) {
      if (response.error?.code === 'REV_CONFLICT') {
        const data = response.data as { entities?: EntityRecord[]; revision?: number } | undefined;
        this.reloadAndReplayFrom(data?.entities, roomId, Number(data?.revision) || 0);
      } else if (this.roomId === roomId && this.world) {
        this.worldDirty = true;
      }
      return;
    }

    const rev = (response.data as { revision?: number } | undefined)?.revision;
    if (typeof rev === 'number') this.worldRev = rev;
    this.lastSavedWorld = cloneWorld(world);
  }

  private reloadAndReplayFrom(entities: EntityRecord[] | undefined, roomId: string, rev: number): void {
    if (this.roomId !== roomId || !this.world) return;
    const record = entities?.find((e) => e.id === worldId(roomId));
    const serverWorld = parseWorld(record?.state?.world) ?? { structures: [], depleted: [] };
    const localChanges = this.lastSavedWorld ? diffWorld(this.lastSavedWorld, this.world) : null;
    const merged = localChanges ? applyOps(serverWorld, localChanges) : serverWorld;
    this.world = merged;
    this.simulation.enterRoomWorld(merged);
    this.worldRev = rev;
    this.lastSavedWorld = cloneWorld(serverWorld);
    this.worldSavedAt = Date.now();
    const diverges = diffWorld(serverWorld, merged);
    this.worldDirty = diverges !== null;
  }

  private applyRemoteOps(ops: WorldOps): void {
    if (!this.world) return;
    this.simulation.changeRoomWorld(ops);
    this.world = applyOps(this.world, ops);
  }

  private applyPendingOps(): void {
    while (this.pendingOps.length) {
      const ops = this.pendingOps.shift()!;
      this.applyRemoteOps(ops);
    }
  }

  private leaveRoom(token: string | null): void {
    this.roomEpoch += 1;
    this.pendingJoin = false;
    if (token) this.quit(token, this.roomId, !!this.localId);
    this.localId = null;
    this.simulation.setNetworkId(null);
    this.closeLink();
    window.clearInterval(this.timer);
    this.timer = 0;
    this.snapshot.connected = false;
    this.snapshot.players = [];
    this.snapshot.chat = [];
    this.chatEnds.clear();
    delete this.snapshot.error;
    this.simulation.setAuthoritativeState([], null);
    this.isCreatureHost = true;
    this.simulation.setCreatureAuthority(true);
    this.emit();
  }

  setName(name: string): void {
    if (name === this.name) return;
    this.name = name;
    if (this.token && this.snapshot.connected) void this.join(this.token, this.roomId);
  }

  async joinRoom(roomId: string): Promise<void> {
    if (!this.token || !roomId.trim()) return;
    const next = roomId.trim().slice(0, 64);
    if (next !== this.roomId) {
      const oldRoom = this.roomId;
      const oldId = this.localId;
      const oldToken = this.token;
      this.roomEpoch += 1;
      this.roomId = next;
      this.localId = null;
      this.pendingOps = [];
      if (oldToken) this.quit(oldToken, oldRoom, !!oldId);
      this.closeLink();
      window.clearInterval(this.timer);
      this.timer = 0;
      this.snapshot.connected = false;
      this.snapshot.players = [];
      this.snapshot.chat = [];
      this.chatEnds.clear();
      this.simulation.setAuthoritativeState([], null);
      this.emit();
    }
    await this.join(this.token, this.roomId);
  }

  private async join(token: string, roomId: string): Promise<void> {
    if (!this.present || !token) return;
    if (this.joining) {
      this.pendingJoin = true;
      return;
    }
    this.joining = true;
    const epoch = this.roomEpoch;
    window.clearTimeout(this.retry);
    try {
      const response = await this.request('join', token, { room_id: roomId, name: this.name });
      const id = response.data?.player?.user_id ?? response.data?.player?.id ?? null;
      if (!this.present || this.token !== token || this.roomId !== roomId || this.roomEpoch !== epoch) {
        if (id) void this.request('leave', token, { room_id: roomId }, true);
        return;
      }
      this.localId = id;
      this.simulation.setNetworkId(this.localId);
      if (this.localId) {
        this.lastMove = 0;
        this.lastSent = { x: Number.NaN, z: Number.NaN, facing: Number.NaN };
        this.snapshot.connected = true;
        delete this.snapshot.error;
        this.emit();
        window.clearInterval(this.timer);
        this.timer = window.setInterval(() => void this.tick(), SEND_MS);
        this.closeLink();
        this.link = this.openMotion?.(roomId, (payload) => this.receive(payload)) ?? null;
      } else {
        this.snapshot.connected = false;
        this.snapshot.error = response.error?.message ?? response.message ?? 'Máy chủ trả lời không hợp lệ';
        window.clearInterval(this.timer);
        this.emit();
        this.retry = window.setTimeout(() => void this.join(token, roomId), 5000);
      }
    } finally {
      this.joining = false;
      if (this.pendingJoin) {
        this.pendingJoin = false;
        if (this.present && this.token) void this.join(this.token, this.roomId);
      }
    }
  }

  private async tick(): Promise<void> {
    if (!this.token || !this.present) return;
    const now = Date.now();
    this.expireChat(now);
    if (now - this.lastMove >= HEARTBEAT_MS) this.move(now);

    const phase = this.simulation.getSnapshot().phase;
    if (phase === 'playing') {
      this.syncWorld(now);
      this.share(now);
    } else if (phase !== 'menu' && this.isCreatureHost) {
      // Host pause/dead: still runs AI so creatures keep moving for the room.
      this.simulation.serverTick(0.1);
      this.broadcastCreatures(now);
    }

    this.flushCreatureEvents(now);
    this.flushGraveEvents();
    this.flushDropEvents();
    this.flushDeathEvents();

    if (now - this.lastPollAt >= POLL_MS && !this.polling) {
      this.lastPollAt = now;
      this.polling = true;
      const started = performance.now();
      void this.state().then((response) => {
        this.polling = false;
        this.pingMs = Math.round(performance.now() - started);
        this.bus.emit('network:stats', {
          pingMs: this.pingMs,
          lossPercent: this.requestCount ? (this.failedRequests / this.requestCount) * 100 : 0,
        });
        if (response?.ok === false) this.emit();
      });
    }

    if (phase !== 'playing') return;
    const p = this.simulation.getSnapshot().player;
    const moved = Math.hypot(p.x - this.lastSent.x, p.z - this.lastSent.z) > 0.08
      || Math.abs(p.facing - this.lastSent.facing) > 0.12;
    if (moved && now - this.lastMove >= 250) this.move(now);
    if (now % 2000 < SEND_MS) await this.chatState();
  }

  private flushCreatureEvents(now: number): void {
    if (!this.link || !this.localId) return;
    const events = this.simulation.drainCreatureEvents();
    if (!events.length) return;
    if (this.isCreatureHost) {
      this.link.send({ id: this.localId, creatureEvents: events });
    } else {
      const hits = events.filter((e): e is Extract<CreatureNetEvent, { type: 'hit' }> => e.type === 'hit');
      for (const hit of hits) {
        this.link.send({ id: this.localId, creatureHit: hit });
      }
    }
    this.lastCreatureShared = now;
  }

  private move(now: number): void {
    if (!this.token) return;
    const { x, z, facing } = this.simulation.getSnapshot().player;
    this.lastMove = now;
    this.lastSent = { x, z, facing };
    void this.request('move', this.token, { room_id: this.roomId, x, z, facing });
  }

  private share(now: number): void {
    if (!this.link || !this.localId) return;
    const game = this.simulation.getSnapshot();
    const p = game.player;
    const { x, z, facing } = p;
    const held = game.slots[game.selected]?.id ?? null;
    const doing = JSON.stringify([p.motion, game.sitting, held, game.equipment]);
    const acting = p.attackTimer > 0 || p.dodgeTimer > 0 || p.hurtTimer > 0;
    const last = this.lastShared;
    const still = !acting && doing === last.doing
      && Math.hypot(x - last.x, z - last.z) < 0.02 && Math.abs(facing - last.facing) < 0.03;

    if (!(still && now - last.at < 1000)) {
      this.lastShared = { at: now, x, z, facing, doing };
      this.link.send({
        id: this.localId, x, z, facing,
        pose: {
          y: p.y, motion: p.motion, sitting: game.sitting, held, equipment: game.equipment,
          attack: p.attackTimer, dodge: p.dodgeTimer, hurt: p.hurtTimer,
          at: Date.now(),
        },
      });
    }

    this.broadcastCreatures(now);
  }

  private receive(payload: unknown): void {
    const m = (payload ?? {}) as Partial<Motion> & Partial<CreaturePacket>
      & Partial<GravePacket> & Partial<DropPacket> & Partial<DeathPacket> & { world?: unknown };
    if (typeof m.id !== 'string' || m.id === this.localId) return;

    if (m.gravePut) {
      this.simulation.addRemoteGrave(m.gravePut);
      return;
    }
    if (m.graveRemove) {
      this.simulation.removeRemoteGrave(m.graveRemove.x, m.graveRemove.z);
      return;
    }

    const ops = parseOps(m.world);
    if (ops && (ops.put.length || ops.remove.length || ops.gone.length)) {
      if (this.world) this.applyRemoteOps(ops);
      else this.pendingOps.push(ops);
      return;
    }

    if (m.dropPut) { this.simulation.addRemoteDrop(m.dropPut.uid, m.dropPut.item); return; }
    if (m.died) { this.simulation.markRemoteDead(m.id); return; }
    if (m.revived) { this.simulation.markRemoteAlive(m.id); return; }
    if (m.dropRemove) { this.simulation.removeDropByUid(m.dropRemove.uid); return; }

    if (!this.isCreatureHost) {
      if (m.creatures || m.creatureEvents) {
        this.simulation.applyCreaturePacket(m.creatures, m.creatureEvents);
      }
    } else if (m.creatureHit) {
      this.simulation.applyRemoteCreatureHit(m.creatureHit);
    }

    const known = this.server.get(m.id);
    if (!known || !Number.isFinite(m.x) || !Number.isFinite(m.z) || !Number.isFinite(m.facing)) return;
    const motion = m as Motion;
    if (Math.hypot(motion.x - known.x, motion.z - known.z) > MAX_DRIFT) return;
    const pose = parsePose(motion.pose, performance.now());
    this.live.set(motion.id, { id: motion.id, x: motion.x, z: motion.z, facing: motion.facing, at: Date.now(), seen: pose });
    this.simulation.moveRemote(motion.id, motion.x, motion.z, motion.facing, pose);
  }

  private expireChat(now: number): void {
    const kept = this.snapshot.chat.filter((m) => (this.chatEnds.get(m.id) ?? 0) > now);
    if (kept.length === this.snapshot.chat.length) return;
    this.snapshot.chat = kept;
    this.emit();
  }

  private closeLink(): void {
    this.link?.close();
    this.link = null;
    this.live.clear();
  }

  async state(): Promise<ServerResponse | undefined> {
    if (!this.token || !this.present) return;
    const token = this.token;
    const roomId = this.roomId;
    const epoch = this.roomEpoch;
    const response = await this.request('state', token, { room_id: roomId });
    if (!this.present || this.token !== token || this.roomId !== roomId || this.roomEpoch !== epoch) return response;
    if (response.error?.code === 'NOT_IN_ROOM') {
      // Either the room's owner removed it, or another tab or device took us out.
      const { token, roomId } = this;
      if (roomId !== 'world') {
        const list = await this.roomState();
        if (this.roomId !== roomId) return response;
        if (list.ok !== false && !this.snapshot.rooms.some((r) => r.room_id === roomId)) {
          this.bus.emit('notice', { type: 'text', text: `Phòng “${roomId}” đã bị xóa hoặc đổi tên` });
          await this.joinRoom('world');
          return response;
        }
      }
      if (token) await this.join(token, roomId);
    }
    if (!response.data?.players) return response;
    const now = response.serverTime ?? Date.now();
    const here = response.data.players.filter((p) => (p.user_id ?? p.id) === this.localId
      || !(now - Date.parse(p.updated_at ?? '') > GONE_MS));
    const players = here.map((p): RemotePlayer => ({
      id: p.user_id ?? p.id ?? '',
      name: p.name ?? 'Player',
      x: number(p.x, 0),
      z: number(p.z, 0),
      facing: number(p.facing, 0),
      hp: Math.round(number(p.hp, 100)),
      stamina: Math.round(number(p.stamina, 100)),
    })).filter((p) => p.id);
    this.server.clear();
    for (const player of players) {
      this.server.set(player.id, { x: player.x, z: player.z });
      const live = this.live.get(player.id);
      if (live && Date.now() - live.at < LIVE_MS) {
        Object.assign(player, { x: live.x, z: live.z, facing: live.facing, pose: live.seen });
      }
    }
    this.snapshot.players = players;
    this.simulation.setAuthoritativeState(players, this.localId);

    const sortedIds = players.map((p) => p.id).sort();
    const hostId = sortedIds[0] ?? null;
    const isHost = !hostId || hostId === this.localId;
    if (isHost !== this.isCreatureHost) {
      this.isCreatureHost = isHost;
      this.simulation.setCreatureAuthority(isHost);
      if (isHost) this.lastCreatureShared = 0;
    }

    this.emit();
    const me = players.find((p) => p.id === this.localId);
    if (me && me.hp <= 0 && this.simulation.getSnapshot().phase === 'playing') {
      await this.request('leave', this.token, { room_id: this.roomId });
      await this.join(this.token, this.roomId);
    }
    return response;
  }

  private async attack(targetId: string, weapon: string): Promise<void> {
    if (!this.token) return;
    await this.request('attack', this.token, {
      room_id: this.roomId, target_id: targetId, weapon: SERVER_WEAPONS[weapon] ?? 'bare_hands',
      request_id: crypto.randomUUID(),
    });
    await this.state();
  }

  async request(action: string, token: string, body: Record<string, unknown> = {}, keepalive = false): Promise<ServerResponse> {
    try {
      const response = await fetch(this.config.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action, ...body }),
        keepalive,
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
    if (data?.messages && this.present) {
      const now = Date.now();
      const serverNow = response.serverTime ?? now;
      for (const m of data.messages) {
        if (!this.chatEnds.has(m.id)) {
          this.chatEnds.set(m.id, now + CHAT_MS - Math.max(0, serverNow - Date.parse(m.created_at) || 0));
        }
      }
      this.snapshot.chat = data.messages.filter((m) => this.chatEnds.get(m.id)! > now).reverse();
      this.emit();
    }
    return response;
  }

  async openRoom(roomId: string): Promise<ServerResponse> {
    const name = roomId.trim().slice(0, 64);
    if (!name) return { ok: false, error: { message: 'Hãy nhập tên phòng' } };
    await this.roomState();
    if (name !== 'world' && !this.snapshot.rooms.some((r) => r.room_id === name)) {
      const made = await this.roomCreate(name);
      if (made.ok === false) return made;
    }
    await this.joinRoom(name);
    return this.roomState();
  }

  roomCreate(roomId: string): Promise<ServerResponse> { return this.call('room_create', { room_id: roomId }); }
  async roomDelete(roomId: string): Promise<ServerResponse> {
    const response = await this.call('room_delete', { room_id: roomId });
    if (response.ok !== false && this.roomId === roomId) {
      // Its world went with it; saving ours would bring it back.
      this.world = null;
      this.worldDirty = false;
      await this.joinRoom('world');
    }
    await this.roomState();
    return response;
  }

  async roomRename(roomId: string, newName: string): Promise<ServerResponse> {
    const name = newName.trim().slice(0, 64);
    if (!name || name === roomId) return { ok: true };
    const response = await this.call('room_rename', { room_id: roomId, new_room_id: name });
    if (response.ok !== false && this.roomId === roomId) {
      // The server has already moved the room's world to the new name.
      this.world = null;
      this.worldDirty = false;
      await this.joinRoom(name);
    }
    await this.roomState();
    return response;
  }

  roomState(): Promise<ServerResponse> { return this.roomRead(); }
  entityUpsert(entity: Record<string, unknown>): Promise<ServerResponse> {
    return this.call('entity_upsert', { room_id: this.roomId, ...entity });
  }
  entityState(): Promise<ServerResponse> { return this.call('entity_state', { room_id: this.roomId }); }
  buildingUpsert(building: Record<string, unknown>): Promise<ServerResponse> {
    return this.call('building_upsert', { room_id: this.roomId, ...building });
  }
  buildingState(): Promise<ServerResponse> { return this.call('building_state', { room_id: this.roomId }); }
  characterUpsert(character: Record<string, unknown>): Promise<ServerResponse> {
    return this.call('character_upsert', character);
  }
  characterState(): Promise<ServerResponse> { return this.call('character_state'); }
  inventoryUpsert(inventory: Record<string, unknown>): Promise<ServerResponse> {
    return this.call('inventory_upsert', inventory);
  }
  inventoryState(): Promise<ServerResponse> { return this.call('inventory_state'); }
  statsUpsert(stats: Record<string, unknown>): Promise<ServerResponse> {
    return this.call('stats_upsert', stats);
  }
  statsState(): Promise<ServerResponse> { return this.call('stats_state'); }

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
      rooms: this.snapshot.rooms.map((r) => ({ ...r })),
      roomId: this.roomId,
      ...(this.snapshot.error ? { error: this.snapshot.error } : {}),
    });
  }

  dispose(): void {
    window.clearInterval(this.timer);
    window.clearTimeout(this.retry);
    this.closeLink();
    if (this.token && this.localId) {
      void this.request('leave', this.token, { room_id: this.roomId }, true);
    }
    this.token = null;
  }

  private broadcastCreatures(now: number): void {
    if (!this.link || !this.localId || !this.isCreatureHost) return;
    if (!this.snapshot.players.some((o) => o.id !== this.localId)) return;
    if (now - this.lastCreatureShared < CREATURE_SYNC_MS) return;
    this.lastCreatureShared = now;
    this.link.send({ id: this.localId, creatures: this.simulation.creatureSnapshot() });
  }

  private flushGraveEvents(): void {
    if (!this.link || !this.localId) return;
    for (const ev of this.simulation.drainGraveEvents()) {
      if (ev.put) this.link.send({ id: this.localId, gravePut: ev.put });
      if (ev.remove) this.link.send({ id: this.localId, graveRemove: ev.remove });
    }
  }

  private flushDeathEvents(): void {
    if (!this.link || !this.localId) return;
    for (const ev of this.simulation.drainDeathEvents()) {
      if (ev.died) this.link.send({ id: this.localId, died: true });
      if (ev.revived) this.link.send({ id: this.localId, revived: true });
    }
  }

  private flushDropEvents(): void {
    if (!this.link || !this.localId) return;
    for (const ev of this.simulation.drainDropEvents()) {
      if (ev.put) this.link.send({ id: this.localId, dropPut: ev.put });
      if (ev.remove) this.link.send({ id: this.localId, dropRemove: ev.remove });
    }
  }
}