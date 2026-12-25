import { resolveClock, type WorldClock } from './daynight';
import { structureKey, type RoomWorld, type WorldOps } from './roomWorld';
import { Bag, type Slot } from './bag';
import {
  createStructure, DISMANTLE_HITS, facingStructure, itemForStructure, MAX_STRUCTURES, snapPlacement,
  solidsOf, STRUCTURE_HP, TOWER_COOLDOWN, TOWER_DAMAGE, TOWER_RANGE,
} from './buildings';
import { updateCamera } from './camera';
import {
  CreatureSystem, SPECIES, type Creature, type CreatureKind, type CreatureNetEvent,
  type CreatureSnap, type PlayerTarget,
} from './creatures';
import { advanceTimeOfDay, START_HOUR } from './daynight';
import type { EventBus } from './eventBus';
import { findNode, findPickup, NODES, PICKUPS, RESPAWN_SECONDS, terrainAction, toolFor } from './gathering';
import { itemDef, RECIPES, type EquipSlot, type ItemId, type Recipe } from './items';
import { ATTACK_TIME, createPlayer, updatePlayer } from './player';
import {
  addXp, createProgression, derived, learnSpell, spendStat, SPELL_ORDER, SPELLS,
  type Progression, type SpellName, type StatName,
} from './progression';
import { PropField, type Prop } from './props';
import { createQuestTracker, updateQuestTracker, type QuestObjective, type QuestTrackerState } from './quests';
import { restoreStructure, SAVE_VERSION, type SaveData } from './save';
import { SeededRng } from './rng';
import { createSurvival, statusesOf, updateSurvival, type SurvivalState } from './survival';
import { biomeAt, DESERT_POINT, heightAt, POISON_POINT, slopeAt, WATER_LEVEL } from './terrain';
import type {
  CameraState, ChestState, DroppedItem, Effect, GameEvents, GamePhase, GameSnapshot, GraveState, InputState,
  PlayerState, Projectile, Prompt, RemotePlayer, Structure, TrapState, Vec3,
} from './types';
import { weatherAt, type WeatherState } from './weather';
import { zoneAt } from './zones';

const FIRE_SECONDS = 300;
const IMPACT = ATTACK_TIME - 0.18;

export class GameSimulation {
  private readonly bus: EventBus<GameEvents>;
  private seed: number;
  private phase: GamePhase = 'menu';
  private tick = 0;
  private timeOfDay = START_HOUR;
  private rainIntensity = 0;
  private player!: PlayerState;
  private previous!: Vec3;
  private camera!: CameraState;
  props!: PropField;
  creatures!: CreatureSystem;
  readonly bag = new Bag();
  progression!: Progression;
  private survival!: SurvivalState;
  private structures: Structure[] = [];
  private nextStructureId = 1;
  private readonly depleted = new Map<number, number>();
  private personal: RoomWorld | null = null;
  private readonly nodeHits = new Map<number, number>();
  private crafting: GameSnapshot['crafting'] = null;
  private selected = 0;
  private sitting = false;
  private sitTimer = 0;
  private mana = 50;
  private cooldowns: Record<SpellName, number> = { fireball: 0, heal: 0, frost: 0 };
  private projectiles: Projectile[] = [];
  private effects: Effect[] = [];
  private remotePlayers: RemotePlayer[] = [];
  private droppedItems: DroppedItem[] = [];
  private grave: GraveState | null = null;
  private remoteGraves: GraveState[] = [];
  private graveOutbox: Array<{ put?: GraveState; remove?: { x: number; z: number } }> = [];
  private remoteDrops = new Map<string, DroppedItem>();
  private dropOutbox: Array<{ put?: { uid: string; item: DroppedItem }; remove?: { uid: string } }> = [];
  private deadRemoteIds = new Set<string>();
  private deathOutbox: Array<{ died?: boolean; revived?: boolean }> = [];
  private netId = 'local';
  private chests: ChestState[] = [];
  private traps: TrapState[] = [];
  private questTracker: QuestTrackerState = createQuestTracker();
  private weather: WeatherState = { kind: 'clear', intensity: 0 };
  private nextDropId = 1;
  private pendingHit = false;
  private hurtTimer = 0;
  private day = 0;
  private serverHp: number | null = null;
  private zoneId: string | null = null;
  private rng!: SeededRng;
  private readonly wildlife: boolean;
  private creatureAuthority = true;
  private creatureOutbox: CreatureNetEvent[] = [];

  constructor(options: { bus: EventBus<GameEvents>; seed?: number; wildlife?: boolean }) {
    this.bus = options.bus;
    this.seed = options.seed ?? 1337;
    this.wildlife = options.wildlife ?? true;
    this.init();
  }

  private init(): void {
    this.tick = 0;
    this.timeOfDay = START_HOUR;
    this.day = 0;
    this.serverHp = null;
    this.props = new PropField(this.seed);
    this.creatures = new CreatureSystem(this.seed, this.props, this.wildlife);
    this.rng = new SeededRng(this.seed ^ 0xc417);
    this.bag.clear();
    this.progression = createProgression();
    this.structures = [];
    this.personal = null;
    this.droppedItems = [];
    this.remotePlayers = [];
    this.grave = null;
    this.remoteGraves = [];
    this.graveOutbox = [];
    this.remoteDrops.clear();
    this.dropOutbox = [];
    this.deadRemoteIds.clear();
    this.deathOutbox = [];
    this.chests = [{
      id: 1, x: DESERT_POINT.x, y: heightAt(DESERT_POINT.x, DESERT_POINT.z - 12, this.seed),
      z: DESERT_POINT.z - 12, opened: false, item: 'ether_tonic', count: 1,
    }];
    this.traps = [{
      id: 1, x: POISON_POINT.x + 12, y: heightAt(POISON_POINT.x + 12, POISON_POINT.z - 12, this.seed),
      z: POISON_POINT.z - 12, armed: true, damage: 14,
    }];
    this.questTracker = createQuestTracker();
    this.weather = weatherAt(this.seed, this.timeOfDay);
    this.rainIntensity = this.weather.intensity;
    this.nextDropId = 1;
    this.depleted.clear();
    this.nodeHits.clear();
    this.selected = 0;
    this.creatureOutbox = [];
    this.spawn();
  }

  private spawn(): void {
    this.player = createPlayer(this.seed);
    this.applyStats();
    this.player.hp = this.player.maxHp;
    this.previous = { x: this.player.x, y: this.player.y, z: this.player.z };
    this.camera = { yaw: 0, pitch: 0.32, distance: 7 };
    this.survival = createSurvival();
    this.crafting = null;
    this.sitting = false;
    this.sitTimer = 0;
    this.mana = derived(this.progression).maxMana;
    this.cooldowns = { fireball: 0, heal: 0, frost: 0 };
    this.projectiles = [];
    this.effects = [];
    this.pendingHit = false;
    this.hurtTimer = 0;
  }

  start(): void {
    const wasDead = this.phase === 'dead';
    if (wasDead) this.spawn();
    this.setPhase('playing');
    if (wasDead) this.deathOutbox.push({ revived: true });
    this.bus.emit('sfx:play', 'start');
    this.emit();
  }

  togglePause(): void {
    if (this.phase !== 'playing' && this.phase !== 'paused') return;
    this.setPhase(this.phase === 'playing' ? 'paused' : 'playing');
    this.bus.emit('sfx:play', 'pause');
    this.emit();
  }

  reset(seed?: number): void {
    if (seed !== undefined) this.seed = seed;
    this.init();
    this.setPhase('menu');
    this.emit();
  }

  quitToMenu(): void {
    this.setPhase('menu');
    this.emit();
  }

  // ---------- Creature / death / sync hooks ----------

  setCreatureAuthority(isHost: boolean): void {
    this.creatureAuthority = isHost;
  }

  creatureSnapshot(): CreatureSnap[] {
    return this.creatures.snapshot();
  }

  drainCreatureEvents(): CreatureNetEvent[] {
    return this.creatureOutbox.splice(0);
  }

  drainDeathEvents(): Array<{ died?: boolean; revived?: boolean }> {
    return this.deathOutbox.splice(0);
  }

  markRemoteDead(id: string): void {
    if (this.deadRemoteIds.has(id)) return;
    this.deadRemoteIds.add(id);
    this.remotePlayers = this.remotePlayers.filter((p) => p.id !== id);
    this.emit();
  }

  markRemoteAlive(id: string): void {
    if (!this.deadRemoteIds.has(id)) return;
    this.deadRemoteIds.delete(id);
    // The next state() poll will re-add this player to remotePlayers.
    this.emit();
  }

  serverTick(dt: number): void {
    if (this.phase === 'menu' || this.phase === 'playing') return;
    const before = this.timeOfDay;
    this.timeOfDay = advanceTimeOfDay(this.timeOfDay, dt);
    if (this.timeOfDay < before) this.day += 1;
    this.weather = weatherAt(this.seed, this.day * 24 + this.timeOfDay);
    this.rainIntensity = this.weather.intensity;
    this.creatures.solids = solidsOf(this.structures);
    this.creatures.update(dt, this.creatureTargets(), this.timeOfDay);
    for (const shot of this.creatures.consumeShots()) {
      this.projectiles.push({
        x: shot.x, y: shot.y, z: shot.z, vx: shot.vx, vy: shot.vy, vz: shot.vz,
        life: shot.life, damage: shot.damage, arrow: true, hostile: true,
      });
    }
    for (const ev of this.creatures.consumeStrikes()) this.creatureOutbox.push(ev);
  }

  applyRemoteCreatureHit(ev: Extract<CreatureNetEvent, { type: 'hit' }>): void {
    this.creatures.hitById(ev.id, ev.damage, ev.fromX, ev.fromZ);
  }

  applyCreaturePacket(snaps?: CreatureSnap[], events?: CreatureNetEvent[]): void {
    if (snaps) this.creatures.applySnapshot(snaps);
    if (!events) return;
    for (const ev of events) {
      if (ev.type === 'shots') {
        for (const s of ev.shots) {
          this.projectiles.push({
            x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz,
            life: s.life, damage: s.damage, arrow: true, hostile: true,
          });
        }
      } else if (ev.type === 'strike') {
        this.applySyncedStrike(ev);
      }
    }
  }

  private applySyncedStrike(ev: Extract<CreatureNetEvent, { type: 'strike' }>): void {
    if (ev.targetId && ev.targetId !== this.netId && ev.targetId !== 'local') return;
    const p = this.player;
    const dist = Math.hypot(p.x - ev.x, p.z - ev.z);
    const ahead = Math.cos(Math.atan2(p.x - ev.x, p.z - ev.z) - ev.heading) > 0.3;
    if (!(dist < ev.reach && ahead)) return;
    if (p.dodgeTimer > 0) return;
    const defense = this.bag.stat('defense') + derived(this.progression).defense;
    this.hurtTimer = 4;
    p.hurtTimer = 4;
    this.damage(Math.max(1, Math.round((ev.damage * 40) / (40 + defense))));
  }

  // ---------- Save / room world ----------

  exportSave(): SaveData {
    const p = this.player;
    const dead = p.hp <= 0;
    const world = this.personal ?? this.sharedWorld();
    return {
      version: SAVE_VERSION,
      seed: this.seed,
      timeOfDay: this.timeOfDay,
      day: this.day,
      player: { x: dead ? 0 : p.x, z: dead ? 0 : p.z, facing: p.facing, hp: dead ? p.maxHp : p.hp, stamina: p.stamina },
      survival: dead ? createSurvival() : { ...this.survival },
      mana: this.mana,
      selected: this.selected,
      slots: this.bag.slots.map((s) => (s ? { ...s } : null)),
      equipment: { ...this.bag.equipment },
      progression: structuredClone(this.progression),
      structures: world.structures.map((s) => ({ ...s })),
      depleted: world.depleted.map(([id, at]) => [id, at] as [number, number]),
      crafting: this.crafting ? { id: this.crafting.id, remaining: this.crafting.remaining } : null,
      grave: this.grave ? {
        x: this.grave.x, z: this.grave.z,
        slots: this.grave.slots.map((s) => (s ? { ...s } : null)),
        equipment: { ...this.grave.equipment },
      } : null,
      droppedItems: this.droppedItems.map((d) => ({
        id: d.id, item: d.item, count: d.count, x: d.x, y: d.y, z: d.z,
      })),
      chests: this.chests.map((c) => ({ ...c })),
      traps: this.traps.map((t) => ({ ...t })),
      questTracker: structuredClone(this.questTracker),
    };
  }

  loadSave(data: SaveData): void {
    const phase = this.phase;
    const room = this.personal ? this.sharedWorld() : null;
    this.init();
    this.bag.slots = data.slots.map((s) => (s ? { ...s } : null));
    this.bag.equipment = { ...data.equipment };
    this.progression = structuredClone(data.progression);
    this.applyStats();
    this.selected = data.selected;
    this.timeOfDay = data.timeOfDay;
    this.day = data.day;
    this.weather = weatherAt(this.seed, this.day * 24 + this.timeOfDay);
    this.rainIntensity = this.weather.intensity;
    this.survival = { ...data.survival };
    this.grave = data.grave ? {
      x: data.grave.x, y: heightAt(data.grave.x, data.grave.z, this.seed), z: data.grave.z,
      slots: data.grave.slots.map((s) => (s ? { ...s } : null)),
      equipment: { ...data.grave.equipment },
    } : null;
    this.droppedItems = data.droppedItems.map((d) => ({ ...d }));
    this.nextDropId = 1 + Math.max(0, ...this.droppedItems.map((d) => d.id));
    for (const c of this.chests) c.opened = data.chests.some((saved) => saved.id === c.id && saved.opened);
    for (const t of this.traps) t.armed = !data.traps.some((saved) => saved.id === t.id && !saved.armed);
    this.questTracker = structuredClone(data.questTracker);
    const stats = derived(this.progression);
    this.mana = Math.min(data.mana, stats.maxMana);
    const p = this.player;
    p.hp = data.player.hp > 0 ? Math.min(data.player.hp, p.maxHp) : p.maxHp;
    p.stamina = Math.min(data.player.stamina, p.maxStamina);
    const recipe = data.crafting && RECIPES.find((r) => r.id === data.crafting!.id);
    if (recipe) this.crafting = { id: recipe.id, remaining: data.crafting!.remaining, total: recipe.seconds };
    if (data.seed === this.seed) {
      p.x = data.player.x;
      p.z = data.player.z;
      p.y = heightAt(p.x, p.z, this.seed);
      p.facing = data.player.facing;
      this.previous = { x: p.x, y: p.y, z: p.z };
      this.structures = data.structures.map((s) => ({
        ...restoreStructure(s, this.nextStructureId++), y: heightAt(s.x, s.z, this.seed),
      }));
      for (const [id, left] of data.depleted) {
        const prop = this.props.props[id];
        if (!prop) continue;
        prop.gone = true;
        this.depleted.set(id, left);
      }
    }
    if (room) this.enterRoomWorld(room);
    this.setPhase(phase === 'menu' ? 'menu' : 'paused');
    this.emit();
  }

  sharedWorld(): RoomWorld {
    return {
      structures: this.structures.map((s) => ({
        kind: s.kind, x: s.x, y: s.y, z: s.z, rotation: s.rotation, hp: s.hp, open: s.open,
        life: Number.isFinite(s.life) ? s.life : -1,
      })),
      depleted: [...this.depleted],
      clock: { timeOfDay: this.timeOfDay, day: this.day, at: Date.now() },
      rainIntensity: this.rainIntensity,
    };
  }

  enterRoomWorld(world: RoomWorld): void {
    this.personal ??= this.sharedWorld();
    this.place(world);
    if (world.clock) {
      const { timeOfDay, day } = resolveClock(world.clock);
      this.timeOfDay = timeOfDay;
      this.day = day;
    }
    this.weather = weatherAt(this.seed, this.day * 24 + this.timeOfDay);
    this.rainIntensity = typeof world.rainIntensity === 'number'
      ? world.rainIntensity
      : this.weather.intensity;
  }

  leaveRoomWorld(): void {
    if (!this.personal) return;
    this.place(this.personal);
    this.personal = null;
    this.remoteGraves = [];
    this.remoteDrops.clear();
    this.deadRemoteIds.clear();
    this.emit();
  }

  setNetworkId(id: string | null): void {
    this.netId = id ?? 'local';
  }

  private creatureTargets(): PlayerTarget[] {
    const p = this.player;
    const targets: PlayerTarget[] = [{
      x: p.x, y: p.y, z: p.z, running: p.motion === 'run', nearFire: this.near('campfire', 6),
      id: this.netId, isLocal: true,
    }];
    for (const r of this.remotePlayers) {
      if (this.deadRemoteIds.has(r.id)) continue;
      const y = r.pose?.y ?? heightAt(r.x, r.z, this.seed);
      targets.push({
        x: r.x, y, z: r.z,
        running: r.pose?.motion === 'run',
        nearFire: this.near('campfire', 6),
        id: r.id, isLocal: false,
      });
    }
    return targets;
  }

  addRemoteGrave(grave: GraveState): void {
    if (this.remoteGraves.some((g) => Math.abs(g.x - grave.x) < 0.01 && Math.abs(g.z - grave.z) < 0.01)) return;
    this.remoteGraves.push(grave);
    this.emit();
  }

  removeRemoteGrave(x: number, z: number): void {
    const before = this.remoteGraves.length;
    this.remoteGraves = this.remoteGraves.filter((g) => !(Math.abs(g.x - x) < 0.01 && Math.abs(g.z - z) < 0.01));
    if (this.remoteGraves.length !== before) this.emit();
  }

  drainGraveEvents(): Array<{ put?: GraveState; remove?: { x: number; z: number } }> {
    return this.graveOutbox.splice(0);
  }

  private nearestRemoteGrave(): GraveState | null {
    let best: GraveState | null = null;
    let bestD = Infinity;
    for (const g of this.remoteGraves) {
      const d = Math.hypot(g.x - this.player.x, g.z - this.player.z);
      if (d < bestD) { bestD = d; best = g; }
    }
    return best;
  }

  addRemoteDrop(uid: string, item: DroppedItem): void {
    if (this.remoteDrops.has(uid)) return;
    this.remoteDrops.set(uid, { ...item });
    this.emit();
  }

  removeDropByUid(uid: string): void {
    const beforeRemote = this.remoteDrops.delete(uid);
    const beforeLocal = this.droppedItems.length;
    this.droppedItems = this.droppedItems.filter((d) => (d.uid ?? `${this.netId}:${d.id}`) !== uid);
    if (beforeRemote || this.droppedItems.length !== beforeLocal) this.emit();
  }

  drainDropEvents(): Array<{ put?: { uid: string; item: DroppedItem }; remove?: { uid: string } }> {
    return this.dropOutbox.splice(0);
  }

  private nearbyDrop(): { drop: DroppedItem; uid: string; remote: boolean } | null {
    const p = this.player;
    let best: { drop: DroppedItem; uid: string; remote: boolean } | null = null;
    let bestD = 2.2;
    for (const d of this.droppedItems) {
      const dist = Math.hypot(d.x - p.x, d.z - p.z);
      if (dist < bestD) {
        bestD = dist;
        best = { drop: d, uid: d.uid ?? `${this.netId}:${d.id}`, remote: false };
      }
    }
    for (const [uid, d] of this.remoteDrops) {
      const dist = Math.hypot(d.x - p.x, d.z - p.z);
      if (dist < bestD) {
        bestD = dist;
        best = { drop: d, uid, remote: true };
      }
    }
    return best;
  }

  changeRoomWorld(ops: WorldOps): void {
    if (!this.personal) return;
    const removed = new Set(ops.remove);
    this.structures = this.structures.filter((s) => !removed.has(structureKey(s)));
    for (const put of ops.put) {
      const have = this.structures.find((s) => structureKey(s) === structureKey(put));
      if (have) Object.assign(have, { hp: put.hp, open: put.open });
      else this.structures.push({ ...restoreStructure(put, this.nextStructureId++), y: heightAt(put.x, put.z, this.seed) });
    }
    for (const [id, left] of ops.gone) this.markGone(id, left);
    this.emit();
  }

  syncClockFrom(clock: WorldClock): void {
    const { timeOfDay, day } = resolveClock(clock);
    const diff = Math.abs(timeOfDay - this.timeOfDay);
    const wrapped = Math.min(diff, 24 - diff);
    if (wrapped > 0.05 || day !== this.day) {
      this.timeOfDay = timeOfDay;
      this.day = day;
      this.weather = weatherAt(this.seed, this.day * 24 + this.timeOfDay);
      this.rainIntensity = this.weather.intensity;
    }
  }

  syncRainFrom(rainIntensity: number): void {
    if (Math.abs(this.rainIntensity - rainIntensity) > 0.1) {
      this.rainIntensity = Math.max(0, Math.min(1, rainIntensity));
    }
  }

  private place(world: RoomWorld): void {
    this.structures = world.structures.map((s) => ({
      ...restoreStructure(s, this.nextStructureId++), y: heightAt(s.x, s.z, this.seed),
    }));
    for (const id of this.depleted.keys()) {
      const prop = this.props.props[id];
      if (prop) prop.gone = false;
    }
    this.depleted.clear();
    for (const [id, left] of world.depleted) this.markGone(id, left);
    this.emit();
  }

  private markGone(id: number, left: number): void {
    const prop = this.props.props[id];
    if (!prop) return;
    prop.gone = true;
    this.depleted.set(id, left);
  }

  damage(amount: number): void {
    if (amount <= 0 || this.phase !== 'playing') return;
    this.bus.emit('sfx:play', 'hit');
    this.sitting = false;
    this.player.hurtTimer = 4;
    this.effects.push({ type: 'blood', x: this.player.x, y: this.player.y + 1, z: this.player.z, age: 0, radius: 0.7 });
    this.lose(amount);
  }

  private lose(amount: number): void {
    this.player.hp = Math.max(0, this.player.hp - amount);
    if (this.player.hp === 0) {
      this.buryBelongings();
      this.deathOutbox.push({ died: true });
      this.setPhase('dead');
      this.bus.emit('sfx:play', 'gameover');
    }
  }

  private buryBelongings(): void {
    const carried = this.bag.slots.some(Boolean) || Object.values(this.bag.equipment).some(Boolean);
    if (!carried) return;
    if (this.grave) {
      const { x, y, z } = this.grave;
      for (const s of this.grave.slots) if (s) this.spill(s.id, s.n, x, y, z);
      for (const id of Object.values(this.grave.equipment)) if (id) this.spill(id, 1, x, y, z);
    }
    this.grave = {
      x: this.player.x, y: this.player.y, z: this.player.z,
      slots: this.bag.slots.map((s) => (s ? { ...s } : null)),
      equipment: { ...this.bag.equipment },
    };
    this.bag.clear();
    this.graveOutbox.push({
      put: {
        x: this.grave.x, y: this.grave.y, z: this.grave.z,
        slots: this.grave.slots.map((s) => (s ? { ...s } : null)),
        equipment: { ...this.grave.equipment },
      },
    });
  }

  private spill(item: ItemId, count: number, x: number, y: number, z: number): void {
    const drop: DroppedItem = { id: this.nextDropId++, item, count, x, y, z };
    drop.uid = `${this.netId}:${drop.id}`;
    this.droppedItems.push(drop);
    this.dropOutbox.push({ put: { uid: drop.uid, item: { ...drop } } });
  }

  private openGrave(): void {
    const grave = this.grave;
    if (!grave) return;
    const graveX = grave.x;
    const graveZ = grave.z;
    const carried = this.bag.slots.filter((s): s is NonNullable<Slot> => !!s);
    const worn = this.bag.equipment;
    this.bag.slots = grave.slots.map((s): Slot => (s ? { ...s } : null));
    this.bag.equipment = { ...grave.equipment };
    const extra: [ItemId, number][] = carried.map((s) => [s.id, s.n]);
    for (const slot of Object.keys(worn) as EquipSlot[]) {
      const id = worn[slot];
      if (!id) continue;
      if (slot !== 'back' && !this.bag.equipment[slot]) this.bag.equipment[slot] = id;
      else extra.push([id, 1]);
    }
    const p = this.player;
    for (const [id, n] of extra) {
      const lost = this.bag.add(id, n);
      if (lost > 0) this.spill(id, lost, p.x, p.y, p.z);
    }
    this.grave = null;
    this.graveOutbox.push({ remove: { x: graveX, z: graveZ } });
    this.bus.emit('notice', { type: 'text', text: 'Đã lấy lại vật phẩm tại bia mộ' });
  }

  private inCombat(): boolean {
    return this.hurtTimer > 0 || this.creatures.threatens(this.player.x, this.player.z);
  }

  private held(): ItemId | null {
    return this.bag.slots[this.selected]?.id ?? null;
  }

  // ---------- Main update ----------

  update(dt: number, input: InputState): void {
    if (input.pausePressed && (this.phase === 'playing' || this.phase === 'paused')) {
      this.togglePause();
      return;
    }
    if (this.phase !== 'playing') return;

    this.tick += 1;
    const before = this.timeOfDay;
    this.timeOfDay = advanceTimeOfDay(this.timeOfDay, dt);
    if (this.timeOfDay < before) this.day += 1;
    this.weather = weatherAt(this.seed, this.day * 24 + this.timeOfDay);
    this.rainIntensity = this.weather.intensity;
    this.previous = { x: this.player.x, y: this.player.y, z: this.player.z };
    updateCamera(this.camera, input);
    if (input.select !== null) this.selected = input.select;

    const p = this.player;
    let roll = input.dodge;
    const moving = !!(input.moveX || input.moveZ);
    if (input.sit) {
      if (this.inCombat() || input.run) roll = true;
      else if (p.grounded) {
        this.sitting = true;
        this.sitTimer = 1;
      }
    }
    if (this.sitting && moving) {
      this.sitTimer -= dt;
      if (this.sitTimer <= 0) this.sitting = false;
    }
    if (input.jump || input.attack || roll || input.interact) this.sitting = false;

    const stats = derived(this.progression);
    const solids = solidsOf(this.structures);
    this.creatures.solids = solids;
    const fall = updatePlayer(p, { ...input, dodge: roll }, this.camera.yaw,
      { seed: this.seed, props: this.props, solids }, dt, stats.speed);
    this.damage(fall);
    if (biomeAt(p.x, p.z, this.seed, p.y, slopeAt(p.x, p.z, this.seed)) === 'desert') {
      this.updateQuest('visit_desert');
    }
    this.updateCombat(dt, input);
    this.updateWorld(dt);
    this.updateBuildings(dt);
    this.updateNeeds(dt);
    if (input.interact) this.interact();
    this.updateCrafting(dt);
    this.announceZone();
    this.emit();
  }

  private announceZone(): void {
    const zone = zoneAt(this.player.x, this.player.z);
    if (zone && zone.id !== this.zoneId) this.bus.emit('notice', { type: 'text', text: `Khu vực hiếm: ${zone.name}` });
    this.zoneId = zone?.id ?? null;
  }

  private updateQuest(objective: QuestObjective): void {
    if (!updateQuestTracker(this.questTracker, objective)) return;
    const quest = this.questTracker.quests.find((q) => q.id === objective)!;
    this.bus.emit('notice', { type: 'text', text: `Hoàn thành nhiệm vụ: ${quest.title}` });
  }

  private updateCombat(dt: number, input: InputState): void {
    const p = this.player;
    this.hurtTimer = Math.max(0, this.hurtTimer - dt);
    for (const spell of SPELL_ORDER) this.cooldowns[spell] = Math.max(0, this.cooldowns[spell] - dt);
    this.mana = Math.min(derived(this.progression).maxMana, this.mana + 3 * dt);

    const press = input.attack;
    if ((press || input.attackHeld) && p.attackTimer <= 0 && p.dodgeTimer <= 0) {
      const id = this.held();
      const def = id ? itemDef(id) : null;
      if (def && (def.use || def.place)) {
        if (press) this.useSlot(this.selected);
      } else if (p.stamina >= 3) {
        p.attackTimer = ATTACK_TIME;
        p.stamina -= 3;
        p.regenDelay = 0.4;
        this.sitting = false;
        this.pendingHit = true;
        this.aimSwing();
      }
    }
    if (this.pendingHit && p.attackTimer <= IMPACT) {
      this.pendingHit = false;
      this.resolveSwing();
    }
    if (input.cast !== null) this.cast(SPELL_ORDER[input.cast]);
    for (const e of this.effects) e.age += dt;
    this.effects = this.effects.filter((e) => e.age < 0.6);

    let raw = 0;
    if (this.creatureAuthority) {
      raw = this.creatures.update(dt, this.creatureTargets(), this.timeOfDay);
      for (const shot of this.creatures.consumeShots()) {
        this.projectiles.push({
          x: shot.x, y: shot.y, z: shot.z, vx: shot.vx, vy: shot.vy, vz: shot.vz,
          life: shot.life, damage: shot.damage, arrow: true, hostile: true,
        });
      }
      for (const ev of this.creatures.consumeStrikes()) this.creatureOutbox.push(ev);
    } else {
      this.creatures.interpolate(dt);
    }
    this.updateProjectiles(dt);
    if (raw > 0 && p.dodgeTimer <= 0) {
      const defense = this.bag.stat('defense') + derived(this.progression).defense;
      this.hurtTimer = 4;
      p.hurtTimer = 4;
      this.damage(Math.max(1, Math.round((raw * 40) / (40 + defense))));
    }
  }

  private inArc(x: number, z: number, reach: number): boolean {
    const p = this.player;
    const d = Math.hypot(x - p.x, z - p.z);
    return d < reach && (d < 0.8 || ((x - p.x) * Math.sin(p.facing) + (z - p.z) * Math.cos(p.facing)) / d > 0.45);
  }

  private reach(): number {
    const id = this.held();
    const icon = id ? itemDef(id).icon : null;
    return icon === 'spear' ? 2.7 : icon === 'sword' ? 2.6 : 2.2;
  }

  private target(): Creature | null {
    const p = this.player;
    return this.creatures.list
      .filter((c) => c.state !== 'dead' && this.inArc(c.x, c.z, this.reach() + 0.6))
      .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0] ?? null;
  }

  private remoteTarget(): RemotePlayer | null {
    const p = this.player;
    return this.remotePlayers
      .filter((r) => !this.deadRemoteIds.has(r.id) && this.inArc(r.x, r.z, this.reach() + 0.6))
      .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0] ?? null;
  }

  setAuthoritativeState(players: RemotePlayer[], localId: string | null): void {
    this.remotePlayers = players.filter((p) => p.id !== localId && !this.deadRemoteIds.has(p.id));
    const local = players.find((p) => p.id === localId);
    if (local && this.phase !== 'paused') {
      if (this.serverHp !== null && local.hp < this.serverHp) {
        this.damage(local.hp <= 0 ? this.player.maxHp : this.serverHp - local.hp);
      }
      this.serverHp = local.hp;
    }
    this.emit();
  }

  moveRemote(id: string, x: number, z: number, facing: number, pose?: RemotePlayer['pose']): void {
    if (this.deadRemoteIds.has(id)) return;
    this.remotePlayers = this.remotePlayers.map((p) => (p.id === id ? { ...p, x, z, facing, pose } : p));
  }

  private aimSwing(): void {
    const p = this.player;
    const prey = this.target();
    const remote = this.remoteTarget();
    if (remote) {
      p.facing = Math.atan2(remote.x - p.x, remote.z - p.z);
      return;
    }
    if (prey) {
      p.facing = Math.atan2(prey.x - p.x, prey.z - p.z);
      if (this.creatures.tryEvade(prey, p.x, p.z)) this.bus.emit('notice', { type: 'text', text: `${SPECIES[prey.kind].name} né đòn!` });
      return;
    }
    const node = findNode(this.props, p.x, p.z, p.facing);
    if (node) p.facing = Math.atan2(node.x - p.x, node.z - p.z);
  }

  private resolveSwing(): void {
    const p = this.player;
    const id = this.held();
    const stats = derived(this.progression);
    const prey = this.target();
    const remote = this.remoteTarget();
    if (remote) {
      this.bus.emit('remote:attack', { targetId: remote.id, weapon: id ?? 'bare_hands' });
      return;
    }
    if (prey && Math.hypot(prey.x - p.x, prey.z - p.z) < this.reach()) {
      const base = (id && itemDef(id).tool?.damage) || 5;
      const crit = this.rng.next() < stats.crit;
      this.strike(prey, base * stats.damage * (crit ? 1.8 : 1), crit);
      return;
    }
    const node = findNode(this.props, p.x, p.z, p.facing);
    if (node && this.inArc(node.x, node.z, node.radius + 1.9)) return void this.strikeNode(node, id);
    this.strikeStructure(id);
  }

  private strikeStructure(id: ItemId | null): void {
    const p = this.player;
    const s = facingStructure(this.structures, p.x, p.z, p.facing);
    const type = id ? itemDef(id).tool?.type : undefined;
    if (!s || (type !== 'axe' && type !== 'pickaxe')) return;
    s.hits += 1;
    this.effects.push({ type: 'chip', x: s.x, y: s.y + 1, z: s.z, age: 0, radius: 0.5 });
    const stone = s.kind === 'wall_stone' || s.kind === 'furnace';
    this.bus.emit('sfx:play', stone ? 'rockhit' : 'chop');
    if (s.hits < DISMANTLE_HITS) return;
    this.structures = this.structures.filter((o) => o !== s);
    if (s.hp >= STRUCTURE_HP[s.kind] && s.kind !== 'campfire') this.gain(itemForStructure(s.kind), 1);
  }

  private updateBuildings(dt: number): void {
    const hunting = this.creatures.list.filter((c) => SPECIES[c.kind].damage > 0
      && (c.state === 'chase' || c.state === 'strike' || c.state === 'windup' || c.state === 'circle'));
    for (const solid of this.creatures.solids) {
      for (const c of hunting) {
        if (Math.hypot(c.x - solid.x, c.z - solid.z) > solid.radius + 0.7) continue;
        const s = this.structures.find((o) => o.id === solid.id);
        if (s) s.hp -= SPECIES[c.kind].damage * dt * 0.15;
      }
    }
    for (const s of this.structures) {
      if (s.kind !== 'arrow_tower') continue;
      s.cooldown -= dt;
      if (s.cooldown > 0) continue;
      const prey = this.creatures.list.find((c) => c.state !== 'dead' && SPECIES[c.kind].damage > 0
        && Math.hypot(c.x - s.x, c.z - s.z) < TOWER_RANGE);
      if (!prey) continue;
      s.cooldown = TOWER_COOLDOWN;
      const from = s.y + 3.4;
      const dx = prey.x - s.x;
      const dy = prey.y + 0.7 - from;
      const dz = prey.z - s.z;
      const scale = 28 / Math.hypot(dx, dy, dz);
      this.projectiles.push({
        x: s.x, y: from, z: s.z, vx: dx * scale, vy: dy * scale, vz: dz * scale,
        life: 1, damage: TOWER_DAMAGE, arrow: true,
      });
    }
    this.structures = this.structures.filter((s) => s.hp > 0);
  }

  private strike(c: Creature, amount: number, crit = false): void {
    const result = this.creatures.hit(c, amount, this.player.x, this.player.z);
    this.effects.push({ type: 'hit', x: c.x, y: c.y + 0.8, z: c.z, age: 0, radius: crit ? 0.8 : 0.45 });
    this.bus.emit('sfx:play', 'hit');
    if (result.blocked) this.bus.emit('notice', { type: 'text', text: 'Bị đỡ! Hãy đánh khi nó hụt đòn' });
    if (!result.killed) {
      if (!this.creatureAuthority) {
        this.creatureOutbox.push({ type: 'hit', id: c.id, damage: amount, fromX: this.player.x, fromZ: this.player.z });
      }
      return;
    }
    const spec = SPECIES[c.kind];
    for (const [item, n] of Object.entries(spec.drops)) this.gain(item as ItemId, n);
    this.reward(spec.xp);
    if (c.kind === 'boss') this.updateQuest('defeat_boss');
    if (!this.creatureAuthority) {
      this.creatureOutbox.push({ type: 'hit', id: c.id, damage: amount, fromX: this.player.x, fromZ: this.player.z });
    }
  }

  private strikeNode(node: Prop, id: ItemId | null): void {
    const rule = NODES[node.kind]!;
    if (!toolFor(id, rule)) {
      this.bus.emit('notice', { type: 'need', reason: 'tool' });
      return;
    }
    const hits = (this.nodeHits.get(node.id) ?? 0) + 1;
    this.nodeHits.set(node.id, hits);
    this.effects.push({ type: 'chip', x: node.x, y: node.y + 0.8, z: node.z, age: 0, radius: 0.5 });
    const last = hits >= rule.hits;
    const wood = rule.tool === 'axe';
    this.bus.emit('sfx:play', wood ? (last ? 'treefall' : 'chop') : last ? 'rockbreak' : 'rockhit');
    this.gain(rule.item, rule.yield, true);
    this.reward(2);
    if (last) this.deplete(node);
  }

  private deplete(prop: Prop): void {
    prop.gone = true;
    this.nodeHits.delete(prop.id);
    this.depleted.set(prop.id, RESPAWN_SECONDS);
  }

  private cast(spell: SpellName): void {
    const level = this.progression.spells[spell];
    const rule = SPELLS[spell];
    if (level === 0) return void this.bus.emit('notice', { type: 'text', text: 'Chưa học phép này (phím Tab)' });
    if (this.cooldowns[spell] > 0) return;
    if (this.mana < rule.mana) return void this.bus.emit('notice', { type: 'text', text: 'Không đủ năng lượng phép' });
    this.mana -= rule.mana;
    this.cooldowns[spell] = rule.cooldown;
    this.sitting = false;
    const p = this.player;
    const power = this.progression.stats.intelligence;
    if (spell === 'heal') {
      p.hp = Math.min(p.maxHp, p.hp + 20 + level * 15 + power * 3);
      this.effects.push({ type: 'heal', x: p.x, y: p.y, z: p.z, age: 0, radius: 1.2 });
    } else if (spell === 'frost') {
      const radius = 5 + level;
      this.effects.push({ type: 'frost', x: p.x, y: p.y + 0.2, z: p.z, age: 0, radius });
      for (const c of this.creatures.list) {
        if (c.state === 'dead' || Math.hypot(c.x - p.x, c.z - p.z) > radius) continue;
        c.slow = 3 + level;
        this.strike(c, 8 + level * 6 + power * 2);
      }
    } else {
      const aim = this.creatures.list
        .filter((c) => c.state !== 'dead' && this.inArc(c.x, c.z, 25))
        .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
      const angle = aim ? Math.atan2(aim.x - p.x, aim.z - p.z) : this.camera.yaw + Math.PI;
      const rise = aim ? (aim.y - p.y - 0.6) / Math.max(1, Math.hypot(aim.x - p.x, aim.z - p.z)) : 0;
      p.facing = angle;
      this.projectiles.push({
        x: p.x, y: p.y + 1.3, z: p.z, vx: Math.sin(angle) * 18, vy: rise * 18, vz: Math.cos(angle) * 18,
        life: 1.5, damage: 18 + level * 12 + power * 4,
      });
    }
  }

  private updateProjectiles(dt: number): void {
    for (const b of this.projectiles) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      b.life -= dt;
      const playerHit = b.hostile && Math.hypot(this.player.x - b.x, this.player.z - b.z) < 1
        && Math.abs(this.player.y + 1 - b.y) < 1.4;
      const hit = b.hostile ? null : this.creatures.list.find((c) => c.state !== 'dead'
        && Math.hypot(c.x - b.x, c.z - b.z) < 1);
      if (hit) {
        this.strike(hit, b.damage);
        b.life = 0;
      } else if (playerHit) {
        this.damage(b.damage);
        b.life = 0;
      } else if (b.y < heightAt(b.x, b.z, this.seed)) {
        b.life = 0;
      }
      if (b.life <= 0 && !b.arrow) this.effects.push({ type: 'burst', x: b.x, y: b.y, z: b.z, age: 0, radius: 1.2 });
    }
    this.projectiles = this.projectiles.filter((b) => b.life > 0);
  }

  private reward(xp: number): void {
    if (addXp(this.progression, xp) > 0) {
      this.bus.emit('notice', { type: 'text', text: `Lên cấp ${this.progression.level}! Nhận 2 điểm kỹ năng (Tab)` });
      this.applyStats();
      this.player.hp = this.player.maxHp;
    }
  }

  private applyStats(): void {
    const stats = derived(this.progression);
    this.player.maxHp = stats.maxHp;
    this.player.maxStamina = stats.maxStamina;
  }

  spendStat(stat: StatName): void {
    if (!spendStat(this.progression, stat)) return;
    this.applyStats();
    if (stat === 'vitality') this.player.hp += 10;
    this.emit();
  }

  learnSpell(spell: SpellName): void {
    if (learnSpell(this.progression, spell)) this.emit();
  }

  private near(kind: Structure['kind'], range: number): boolean {
    return this.structures.some((s) => s.kind === kind && Math.hypot(s.x - this.player.x, s.z - this.player.z) < range);
  }

  private updateWorld(dt: number): void {
    for (const [id, left] of this.depleted) {
      const prop = this.props.props[id];
      if (left - dt > 0 || Math.hypot(prop.x - this.player.x, prop.z - this.player.z) < 3) {
        this.depleted.set(id, left - dt);
      } else {
        prop.gone = false;
        this.depleted.delete(id);
      }
    }
    for (const s of this.structures) s.life -= dt;
    this.structures = this.structures.filter((s) => s.life > 0);
    for (const trap of this.traps) {
      if (!trap.armed || Math.hypot(trap.x - this.player.x, trap.z - this.player.z) >= 1.2) continue;
      trap.armed = false;
      this.survival.poison = Math.min(12, this.survival.poison + 6);
      this.effects.push({ type: 'blood', x: trap.x, y: trap.y + 0.2, z: trap.z, age: 0, radius: 0.7 });
      this.damage(trap.damage);
    }
  }

  private updateNeeds(dt: number): void {
    if (this.phase !== 'playing') return;
    const p = this.player;
    const hp = updateSurvival(this.survival, {
      hour: this.timeOfDay,
      height: p.y,
      inWater: p.y < WATER_LEVEL,
      nearFire: this.near('campfire', 5),
      sheltered: this.near('tent', 3),
      warmth: this.bag.stat('warmth'),
      poisoned: biomeAt(p.x, p.z, this.seed, p.y, slopeAt(p.x, p.z, this.seed)) === 'poison',
      rain: this.weather.intensity,
    }, dt);
    const full = derived(this.progression).maxStamina;
    p.maxStamina = this.survival.thirst < 15 ? full / 2 : full;
    if (this.sitting) {
      p.stamina += 20 * dt;
      p.hp = Math.min(p.maxHp, p.hp + 1.5 * dt);
    }
    p.stamina = Math.min(p.stamina, p.maxStamina);
    p.hp = Math.min(p.maxHp, p.hp + Math.max(0, hp));
    if (hp < 0) this.lose(-hp);
  }

  private prompt(): Prompt {
    const p = this.player;
    const nearDrop = this.nearbyDrop();
    if (nearDrop) return { type: 'drop', item: nearDrop.drop.item, count: nearDrop.drop.count };
    if (this.grave && Math.hypot(this.grave.x - p.x, this.grave.z - p.z) < 2.6) return { type: 'grave' };
    const chest = this.chests.find((c) => !c.opened && Math.hypot(c.x - p.x, c.z - p.z) < 2.2);
    if (chest) return { type: 'chest', opened: chest.opened };
    const pickup = findPickup(this.props, p.x, p.z, p.facing);
    if (pickup) return { type: 'pickup', kind: pickup.kind };
    const node = findNode(this.props, p.x, p.z, p.facing);
    if (node) {
      const rule = NODES[node.kind]!;
      return {
        type: 'node', kind: node.kind, tool: rule.tool, tier: rule.tier, ready: toolFor(this.held(), rule),
        progress: (this.nodeHits.get(node.id) ?? 0) / rule.hits,
      };
    }
    const s = facingStructure(this.structures, p.x, p.z, p.facing);
    if (s?.kind === 'door_wood') return { type: 'door', open: s.open };
    if (this.near('tent', 3)) return { type: 'sleep' };
    const held = this.held();
    const tool = held ? itemDef(held).tool?.type : undefined;
    if (s && (tool === 'axe' || tool === 'pickaxe')) return { type: 'structure', kind: s.kind, ready: true };
    const ground = terrainAction(p.x, p.z, p.facing, this.seed);
    return ground ? { type: ground } : null;
  }

  private gain(item: ItemId, n: number, quiet = false): boolean {
    const lost = this.bag.add(item, n);
    if (lost < n) {
      this.bus.emit('notice', { type: 'gain', item, count: n - lost });
      if (!quiet) this.bus.emit('sfx:play', 'pickup');
    }
    if (lost > 0) this.bus.emit('notice', { type: 'need', reason: 'full' });
    return lost === 0;
  }

  private interact(): void {
    const prompt = this.prompt();
    if (!prompt) return;
    const p = this.player;
    if (prompt.type === 'drop') {
      const near = this.nearbyDrop();
      if (!near) return;
      const { drop, uid } = near;
      const lost = this.bag.add(drop.item, drop.count);
      const gained = drop.count - lost;
      if (gained > 0) this.bus.emit('notice', { type: 'gain', item: drop.item, count: gained });
      if (lost > 0) {
        drop.count = lost;
        this.bus.emit('notice', { type: 'need', reason: 'full' });
      } else {
        this.removeDropByUid(uid);
        this.dropOutbox.push({ remove: { uid } });
      }
    } else if (prompt.type === 'grave') {
      this.openGrave();
    } else if (prompt.type === 'chest') {
      const chest = this.chests.find((c) => !c.opened && Math.hypot(c.x - p.x, c.z - p.z) < 2.2);
      if (!chest || !this.gain(chest.item, chest.count)) return;
      chest.opened = true;
      this.updateQuest('open_chest');
    } else if (prompt.type === 'pickup') {
      const prop = findPickup(this.props, p.x, p.z, p.facing)!;
      const loot = Object.entries(PICKUPS[prop.kind]!) as [ItemId, number][];
      const [main, amount] = loot[0];
      if (this.bag.add(main, amount) === amount) return void this.bus.emit('notice', { type: 'need', reason: 'full' });
      this.bus.emit('notice', { type: 'gain', item: main, count: amount });
      for (const [item, n] of loot.slice(1)) this.gain(item, n);
      this.bus.emit('sfx:play', 'pickup');
      this.deplete(prop);
      this.reward(1);
    } else if (prompt.type === 'node') {
      this.bus.emit('notice', { type: 'text', text: 'Cầm công cụ và nhấn chuột trái để khai thác' });
    } else if (prompt.type === 'door') {
      const door = facingStructure(this.structures, p.x, p.z, p.facing)!;
      if (door.open && Math.hypot(door.x - p.x, door.z - p.z) < 0.9) return;
      door.open = !door.open;
    } else if (prompt.type === 'structure') {
      return;
    } else if (prompt.type === 'sand') {
      this.gain('sand', 2);
    } else if (prompt.type === 'water') {
      if (this.bag.count('water_raw') < this.bag.count('waterskin') * 5) this.gain('water_raw', 1);
      else {
        this.survival.thirst = Math.min(100, this.survival.thirst + 20);
        this.lose(3);
      }
    } else if (this.timeOfDay > 6 && this.timeOfDay < 18) {
      this.bus.emit('notice', { type: 'need', reason: 'daytime' });
    } else if (this.inCombat()) {
      this.bus.emit('notice', { type: 'text', text: 'Không thể ngủ khi đang bị tấn công' });
    } else {
      if (this.timeOfDay >= 18) this.day += 1;
      this.timeOfDay = 6.5;
      this.survival.hunger = Math.max(0, this.survival.hunger - 15);
      this.survival.thirst = Math.max(0, this.survival.thirst - 20);
      this.survival.temperature = 37;
      p.stamina = p.maxStamina;
    }
  }

  private stationReady(recipe: Recipe): boolean {
    return !recipe.station || this.near(recipe.station, 4);
  }

  craft(id: ItemId): boolean {
    const recipe = RECIPES.find((r) => r.id === id);
    if (!recipe || this.phase !== 'playing' || this.crafting) return false;
    const reason = !this.bag.canAfford(recipe) ? 'materials' : !this.stationReady(recipe) ? 'station'
      : recipe.from && this.bag.equipment.back !== recipe.from ? 'upgrade'
      : !recipe.from && !this.bag.hasRoomFor(recipe) ? 'full' : null;
    if (reason) {
      this.bus.emit('notice', { type: 'need', reason });
      return false;
    }
    for (const [item, n] of Object.entries(recipe.cost)) this.bag.remove(item as ItemId, n);
    this.crafting = { id, remaining: recipe.seconds, total: recipe.seconds };
    this.emit();
    return true;
  }

  private updateCrafting(dt: number): void {
    if (!this.crafting || this.phase !== 'playing') return;
    this.crafting.remaining -= dt;
    if (this.crafting.remaining > 0) return;
    const recipe = RECIPES.find((r) => r.id === this.crafting!.id)!;
    this.crafting = null;
    if (recipe.from && this.bag.equipment.back === recipe.from) {
      this.bag.upgrade('back', recipe.id);
      this.bus.emit('notice', { type: 'gain', item: recipe.id, count: 1 });
    } else this.gain(recipe.id, recipe.count);
    this.reward(8);
  }

  moveSlot(from: number, to: number): void {
    if (this.phase !== 'playing') return;
    this.bag.move(from, to);
    this.emit();
  }

  dropSlot(index: number): void {
    if (this.phase !== 'playing') return;
    const stack = this.bag.slots[index];
    if (!stack) return;
    const p = this.player;
    const drop: DroppedItem = { id: this.nextDropId++, item: stack.id, count: stack.n, x: p.x, y: p.y, z: p.z };
    drop.uid = `${this.netId}:${drop.id}`;
    this.droppedItems.push(drop);
    this.dropOutbox.push({ put: { uid: drop.uid, item: { ...drop } } });
    this.bag.slots[index] = null;
    this.emit();
  }

  private upgrading(): boolean {
    return !!this.crafting && !!RECIPES.find((r) => r.id === this.crafting!.id)?.from;
  }

  unequip(slot: EquipSlot): void {
    if (this.phase !== 'playing' || (slot === 'back' && this.upgrading())) return;
    if (!this.bag.unequip(slot)) this.bus.emit('notice', { type: 'need', reason: 'full' });
    this.emit();
  }

  useSlot(index: number): boolean {
    const stack = this.bag.slots[index];
    if (this.phase !== 'playing' || !stack) return false;
    const def = itemDef(stack.id);
    const p = this.player;
    if (def.equip) {
      if (def.equip.slot === 'back' && this.upgrading()) return false;
      if (!this.bag.equip(index)) this.bus.emit('notice', { type: 'need', reason: 'full' });
      this.emit();
      return true;
    }
    if (def.place) {
      const spot = snapPlacement(def.place, p.x + Math.sin(p.facing) * 2, p.z + Math.cos(p.facing) * 2, p.facing);
      const { x, z, rotation } = spot;
      const y = heightAt(x, z, this.seed);
      const flat = def.place === 'floor_wood';
      const blocked = y < WATER_LEVEL + 0.3 || Math.abs(y - p.y) > 1.2 || this.structures.length >= MAX_STRUCTURES
        || this.props.near(x, z).some((o) => o.radius > 0 && !o.gone && Math.hypot(o.x - x, o.z - z) < o.radius + 0.9)
        || this.structures.some((s) => (s.kind === 'floor_wood') === flat && Math.hypot(s.x - x, s.z - z) < 1.2)
        || this.creatures.list.some((c) => c.state !== 'dead' && Math.hypot(c.x - x, c.z - z) < 1.2);
      if (blocked) {
        this.bus.emit('notice', { type: 'need', reason: 'space' });
        return false;
      }
      this.structures.push(createStructure(
        this.nextStructureId++, def.place, x, y, z, rotation, def.place === 'campfire' ? FIRE_SECONDS : Infinity,
      ));
    } else if (def.use) {
      const { hunger = 0, thirst = 0, hp = 0, stamina = 0 } = def.use;
      this.survival.hunger = Math.min(100, this.survival.hunger + hunger);
      this.survival.thirst = Math.min(100, this.survival.thirst + thirst);
      p.stamina = Math.min(p.maxStamina, p.stamina + stamina);
      p.hp = Math.min(p.maxHp, p.hp + Math.max(0, hp));
      if (hp < 0) this.lose(-hp);
    } else {
      return false;
    }
    stack.n -= 1;
    if (stack.n <= 0) this.bag.slots[index] = null;
    this.emit();
    return true;
  }

  teleportTo(kind: string): boolean {
    const p = this.player;
    if (kind in SPECIES) {
      const c = this.creatures.spawn(kind as CreatureKind, p.x + Math.sin(p.facing) * 4, p.z + Math.cos(p.facing) * 4);
      this.emit();
      return !!c;
    }
    if (kind === 'chest' || kind === 'trap') {
      const target = kind === 'chest' ? this.chests[0] : this.traps[0];
      if (!target) return false;
      p.x = target.x - 1.2;
      p.z = target.z;
      p.y = heightAt(p.x, p.z, this.seed);
      p.facing = Math.PI / 2;
      this.previous = { x: p.x, y: p.y, z: p.z };
      this.emit();
      return true;
    }
    if (kind === 'desert' || kind === 'poison') {
      const target = kind === 'desert' ? DESERT_POINT : POISON_POINT;
      p.x = target.x;
      p.z = target.z;
      p.y = heightAt(p.x, p.z, this.seed);
      p.facing = 0;
      this.previous = { x: p.x, y: p.y, z: p.z };
      this.emit();
      return true;
    }
    const prop = this.props.props
      .filter((o) => o.kind === kind && !o.gone)
      .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
    if (!prop) return false;
    p.x = prop.x - prop.radius - 0.7;
    p.z = prop.z;
    p.y = heightAt(p.x, p.z, this.seed);
    p.facing = Math.PI / 2;
    this.previous = { x: p.x, y: p.y, z: p.z };
    this.emit();
    return true;
  }

  getSnapshot(): GameSnapshot {
    const nearFire = this.near('campfire', 5);
    const stats = derived(this.progression);
    return {
      survival: { ...this.survival },
      statuses: statusesOf(this.survival, this.player.exhausted, nearFire),
      slots: this.bag.slots.map((s) => (s ? { ...s } : null)),
      equipment: { ...this.bag.equipment },
      inventory: this.bag.totals(),
      selected: this.selected,
      defense: this.bag.stat('defense') + stats.defense,
      warmth: this.bag.stat('warmth'),
      progression: {
        ...this.progression, stats: { ...this.progression.stats }, spells: { ...this.progression.spells },
      },
      mana: this.mana,
      maxMana: stats.maxMana,
      cooldowns: { ...this.cooldowns },
      sitting: this.sitting,
      inCombat: this.phase === 'playing' && this.inCombat(),
      creatures: this.creatures.list
        .filter((c) => c.state !== 'dead' && Math.hypot(c.x - this.player.x, c.z - this.player.z) < 90)
        .map((c) => ({ ...c })),
      remotePlayers: this.remotePlayers.map((p) => ({ ...p })),
      projectiles: this.projectiles.map((b) => ({ ...b })),
      effects: this.effects.map((e) => ({ ...e })),
      structures: this.structures.map((s) => ({ ...s })),
      droppedItems: [
        ...this.droppedItems.map((d) => ({ ...d })),
        ...[...this.remoteDrops.values()].map((d) => ({ ...d })),
      ],
      grave: (() => {
        const g = this.grave ?? this.nearestRemoteGrave();
        return g ? {
          x: g.x, y: g.y, z: g.z,
          slots: g.slots.map((s) => (s ? { ...s } : null)),
          equipment: { ...g.equipment },
        } : null;
      })(),
      chests: this.chests.map((c) => ({ ...c })),
      traps: this.traps.map((t) => ({ ...t })),
      questTracker: structuredClone(this.questTracker),
      weather: { ...this.weather },
      depleted: [...this.depleted.keys()],
      crafting: this.crafting ? { ...this.crafting } : null,
      stations: { campfire: this.near('campfire', 4), furnace: this.near('furnace', 4) },
      prompt: this.phase === 'playing' ? this.prompt() : null,
      phase: this.phase,
      seed: this.seed,
      tick: this.tick,
      timeOfDay: this.timeOfDay,
      player: { ...this.player },
      previous: { ...this.previous },
      camera: { ...this.camera },
    };
  }

  private setPhase(next: GamePhase): void {
    if (this.phase === next) return;
    this.phase = next;
    this.bus.emit('phase:changed', next);
  }

  private emit(): void {
    this.bus.emit('state:changed', this.getSnapshot());
  }
}