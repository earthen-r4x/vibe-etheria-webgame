import type { ItemId } from './items';
import type { PropField } from './props';
import { SeededRng } from './rng';
import { heightAt, POISON_POINT, WATER_LEVEL, WORLD_HALF } from './terrain';
import { RARE_ZONES } from './zones';

export type CreatureKind = 'rabbit' | 'deer' | 'boar' | 'wolf' | 'zombie' | 'skeleton_archer' | 'spider' | 'boss';
export type CreatureState = 'wander' | 'chase' | 'circle' | 'windup' | 'strike' | 'recover' | 'evade' | 'flee' | 'dead';

export const MONSTER_HP_SCALE = 1.35;
export const MONSTER_DAMAGE_SCALE = 1.35;
export const MONSTER_SPEED_SCALE = 1.08;
/** Expected interval between host snapshots (ms). Used by client interpolation. */
export const CREATURE_SYNC_MS = 200;

interface Species {
  name: string;
  hp: number;
  speed: number;
  damage: number;
  sight: number;
  windup: number;
  recover: number;
  evade: number;
  behaviour: 'prey' | 'charger' | 'hunter' | 'undead' | 'ranged';
  xp: number;
  drops: Partial<Record<ItemId, number>>;
}

export const SPECIES: Record<CreatureKind, Species> = {
  rabbit: { name: 'Thỏ', hp: 14, speed: 8.2, damage: 0, sight: 9, windup: 0, recover: 0, evade: 0.6, behaviour: 'prey', xp: 8, drops: { meat_raw: 1, hide: 1 } },
  deer: { name: 'Hươu', hp: 70, speed: 8.6, damage: 0, sight: 13, windup: 0, recover: 0, evade: 0.45, behaviour: 'prey', xp: 18, drops: { meat_raw: 3, hide: 2 } },
  boar: { name: 'Lợn rừng', hp: 150, speed: 6.4, damage: 20, sight: 8, windup: 0.8, recover: 1.3, evade: 0.25, behaviour: 'charger', xp: 30, drops: { meat_raw: 3, hide: 2 } },
  wolf: { name: 'Sói', hp: 115, speed: 7, damage: 14, sight: 14, windup: 0.45, recover: 0.9, evade: 0.65, behaviour: 'hunter', xp: 35, drops: { meat_raw: 2, hide: 2 } },
  zombie: { name: 'Zombie', hp: 170, speed: 3.8, damage: 20, sight: 18, windup: 0.7, recover: 1.1, evade: 0, behaviour: 'undead', xp: 40, drops: { fiber: 4, iron: 1 } },
  skeleton_archer: { name: 'Bộ xương cung thủ', hp: 145, speed: 4.2, damage: 18, sight: 22, windup: 0.85, recover: 1.1, evade: 0.15, behaviour: 'ranged', xp: 48, drops: { bone: 3, fiber: 2 } },
  spider: { name: 'Nhện', hp: 95, speed: 8.4, damage: 16, sight: 16, windup: 0.5, recover: 0.75, evade: 0.35, behaviour: 'hunter', xp: 32, drops: { fiber: 3, hide: 1 } },
  boss: { name: 'Ancient Guardian', hp: 1000, speed: 5.2, damage: 52, sight: 30, windup: 1.1, recover: 1.4, evade: 0.2, behaviour: 'hunter', xp: 500, drops: { ether: 5 } },
};

export interface Creature {
  id: number;
  kind: CreatureKind;
  x: number;
  y: number;
  z: number;
  facing: number;
  hp: number;
  maxHp: number;
  state: CreatureState;
  timer: number;
  evadeCooldown: number;
  heading: number;
  stamina: number;
  slow: number;
  hurtFlash: number;
  homeX: number;
  homeZ: number;
  combo: number;
  comboTimer: number;
  night: boolean;
  bossPhase: number;
}

export interface PlayerTarget {
  x: number;
  y: number;
  z: number;
  running: boolean;
  nearFire: boolean;
  id?: string;
  isLocal?: boolean;
}

export interface CreatureShot {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  damage: number;
}

export interface CreatureSnap {
  id: number;
  k: CreatureKind;
  x: number;
  y: number;
  z: number;
  f: number;
  hp: number;
  m: CreatureState;
  t: number;
  h: number;
  b: number;
  n?: boolean;
  hf?: number;
}

export type CreatureNetEvent =
  | { type: 'hit'; id: number; damage: number; fromX: number; fromZ: number }
  | {
      type: 'strike'; kind: CreatureKind; x: number; z: number; heading: number;
      damage: number; reach: number; targetId?: string;
    }
  | { type: 'shots'; shots: CreatureShot[] };

const RESPAWN = 90;
const HUNTING: readonly CreatureState[] = ['chase', 'circle', 'windup', 'strike'];

const r2 = (v: number): number => Math.round(v * 100) / 100;
const FAR_DIST = 30;
const SYNC_SEC = CREATURE_SYNC_MS / 1000;

interface SnapTarget {
  startX: number;
  startY: number;
  startZ: number;
  startFacing: number;
  x: number;
  y: number;
  z: number;
  facing: number;
  /** Wall-clock time (ms) when this snapshot was applied. */
  at: number;
}

export class CreatureSystem {
  list: Creature[] = [];
  private rng: SeededRng;
  private nextId = 1;
  private nightSpawned = false;
  private readonly shots: CreatureShot[] = [];
  private readonly strikes: CreatureNetEvent[] = [];
  solids: readonly { id: number; x: number; z: number; radius: number }[] = [];
  /** Where each creature is heading — set by the host's snapshots. */
  private readonly snapTargets = new Map<number, SnapTarget>();

  constructor(private readonly seed: number, private readonly props: PropField, populate = true) {
    this.rng = new SeededRng(seed ^ 0xbea57);
    if (!populate) return;
    const herd = (kind: CreatureKind, amount: number, min: number, max: number): void => {
      for (let i = 0; i < amount; i++) {
        for (let tries = 0; tries < 60; tries++) {
          const a = this.rng.range(0, Math.PI * 2);
          const d = this.rng.range(min, max);
          if (this.spawn(kind, Math.cos(a) * d, Math.sin(a) * d)) break;
        }
      }
    };
    herd('rabbit', 14, 25, 130);
    herd('deer', 7, 45, 140);
    herd('boar', 7, 45, 150);
    herd('wolf', 9, 70, 160);
    for (const zone of RARE_ZONES) {
      for (let i = 0; i < 4; i++) {
        const kind: CreatureKind = i === 0 ? 'skeleton_archer' : i === 1 ? 'wolf' : i === 2 ? 'zombie' : 'spider';
        this.spawn(kind, zone.x + this.rng.range(-10, 10), zone.z + this.rng.range(-10, 10));
      }
    }
    if (!this.spawn('boss', POISON_POINT.x, POISON_POINT.z)) {
      for (let i = 0; i < 30; i++) {
        const a = this.rng.range(0, Math.PI * 2);
        const d = this.rng.range(8, 30);
        if (this.spawn('boss', POISON_POINT.x + Math.cos(a) * d, POISON_POINT.z + Math.sin(a) * d)) break;
      }
    }
  }

  consumeShots(): CreatureShot[] {
    return this.shots.splice(0);
  }

  consumeStrikes(): CreatureNetEvent[] {
    return this.strikes.splice(0);
  }

  spawn(kind: CreatureKind, x: number, z: number, night = false): Creature | null {
    const y = heightAt(x, z, this.seed);
    if (y < WATER_LEVEL + 0.5 || y > 24 || Math.abs(x) > WORLD_HALF - 8 || Math.abs(z) > WORLD_HALF - 8) return null;
    const hp = Math.round(SPECIES[kind].hp * MONSTER_HP_SCALE);
    const c: Creature = {
      id: this.nextId++, kind, x, y, z, facing: this.rng.range(0, 6.28), hp, maxHp: hp, state: 'wander', timer: 0,
      evadeCooldown: 0, heading: 0, stamina: 4, slow: 0, hurtFlash: 0, homeX: x, homeZ: z, combo: 0, comboTimer: 0, night,
      bossPhase: 1,
    };
    this.list.push(c);
    return c;
  }

  threatens(x: number, z: number): boolean {
    return this.list.some((c) => HUNTING.includes(c.state) && Math.hypot(c.x - x, c.z - z) < 16);
  }

  tryEvade(c: Creature, fromX: number, fromZ: number): boolean {
    const spec = SPECIES[c.kind];
    if (c.evadeCooldown > 0 || c.state === 'recover' || c.state === 'windup' || c.state === 'dead') return false;
    if (c.stamina <= 0 || c.slow > 0 || this.rng.next() >= spec.evade) return false;
    c.state = 'evade';
    c.timer = 0.28;
    c.evadeCooldown = 1.1;
    c.heading = Math.atan2(c.x - fromX, c.z - fromZ) + (this.rng.next() < 0.5 ? 1.2 : -1.2);
    return true;
  }

  hit(c: Creature, damage: number, fromX: number, fromZ: number): { killed: boolean; blocked: boolean } {
    if (c.state === 'dead') return { killed: false, blocked: false };
    const front = Math.cos(Math.atan2(fromX - c.x, fromZ - c.z) - c.facing) > 0.5;
    const blocked = c.kind === 'zombie' && c.state !== 'recover' && front && this.rng.next() < 0.5;
    c.hp -= blocked ? damage * 0.25 : damage;
    if (c.kind === 'boss') {
      const ratio = c.hp / c.maxHp;
      c.bossPhase = ratio <= 0.33 ? 3 : ratio <= 0.66 ? 2 : 1;
    }
    c.hurtFlash = 0.2;
    if (c.hp <= 0) {
      c.hp = 0;
      c.state = 'dead';
      c.timer = RESPAWN;
      return { killed: true, blocked };
    }
    const behaviour = SPECIES[c.kind].behaviour;
    if (behaviour === 'prey') {
      c.state = 'flee';
      c.timer = 4;
    } else if (c.state === 'wander' || c.state === 'flee') {
      c.state = 'chase';
    }
    c.combo = c.comboTimer > 0 ? c.combo + 1 : 1;
    c.comboTimer = 1.5;
    if (behaviour !== 'prey' && c.combo >= 2 && c.slow <= 0) {
      c.combo = 0;
      if (c.kind === 'zombie') {
        c.state = 'windup';
        c.timer = SPECIES.zombie.windup * 0.6;
      } else {
        c.state = 'evade';
        c.timer = 0.3;
        c.heading = Math.atan2(c.x - fromX, c.z - fromZ) + this.rng.range(-0.6, 0.6);
      }
    }
    if (c.kind === 'wolf') {
      for (const other of this.list) {
        if (other.kind === 'wolf' && other.state === 'wander' && Math.hypot(other.x - c.x, other.z - c.z) < 20) other.state = 'chase';
      }
    }
    return { killed: false, blocked };
  }

  hitById(id: number, damage: number, fromX: number, fromZ: number): { killed: boolean; blocked: boolean } {
    const c = this.list.find((x) => x.id === id && x.state !== 'dead');
    if (!c) return { killed: false, blocked: false };
    return this.hit(c, damage, fromX, fromZ);
  }

  private move(c: Creature, angle: number, speed: number, dt: number): void {
    const nx = c.x + Math.sin(angle) * speed * dt;
    const nz = c.z + Math.cos(angle) * speed * dt;
    const y = heightAt(nx, nz, this.seed);
    const blocked = y < WATER_LEVEL - 0.3 || y - c.y > Math.max(0.3, speed * dt * 1.4)
      || Math.abs(nx) > WORLD_HALF - 5 || Math.abs(nz) > WORLD_HALF - 5
      || this.props.near(nx, nz).some((p) => p.radius > 0 && Math.hypot(p.x - nx, p.z - nz) < p.radius + 0.3)
      || this.solids.some((o) => {
        const next = Math.hypot(o.x - nx, o.z - nz);
        return next < o.radius + 0.35 && next < Math.hypot(o.x - c.x, o.z - c.z);
      });
    if (blocked) {
      c.heading += 1.4;
      const sx = c.x + Math.sin(angle + 1.3) * speed * dt;
      const sz = c.z + Math.cos(angle + 1.3) * speed * dt;
      const walled = this.solids.some((o) => Math.hypot(o.x - sx, o.z - sz) < o.radius + 0.35);
      if (!walled && heightAt(sx, sz, this.seed) >= WATER_LEVEL - 0.3) {
        c.x = sx;
        c.z = sz;
        c.y = heightAt(sx, sz, this.seed);
      }
      return;
    }
    c.x = nx;
    c.z = nz;
    c.y = y;
  }

  private walled(c: Creature, player: PlayerTarget): boolean {
    for (const t of [0.25, 0.5, 0.75]) {
      const x = c.x + (player.x - c.x) * t;
      const z = c.z + (player.z - c.z) * t;
      if (this.solids.some((o) => Math.hypot(o.x - x, o.z - z) < o.radius + 0.1)) return true;
    }
    return false;
  }

  private nightCycle(hour: number, players: PlayerTarget[]): void {
    const night = hour >= 20 || hour < 5;
    if (night && !this.nightSpawned) {
      const anchor = players[0];
      if (anchor) {
        for (let i = 0, made = 0; i < 40 && made < 4; i++) {
          const a = this.rng.range(0, Math.PI * 2);
          const d = this.rng.range(28, 45);
          if (this.spawn('zombie', anchor.x + Math.cos(a) * d, anchor.z + Math.sin(a) * d, true)) made++;
        }
      }
    }
    if (!night) this.list = this.list.filter((c) => !c.night);
    this.nightSpawned = night;
  }

  update(dt: number, playerOrTargets: PlayerTarget | PlayerTarget[], hour: number): number {
    const players = Array.isArray(playerOrTargets) ? playerOrTargets : [playerOrTargets];
    this.nightCycle(hour, players);
    let localDamage = 0;
    for (const c of this.list) {
      const spec = SPECIES[c.kind];
      let player = players[0];
      let best = Infinity;
      if (player) best = Math.hypot(player.x - c.x, player.z - c.z);
      for (let i = 1; i < players.length; i++) {
        const d = Math.hypot(players[i].x - c.x, players[i].z - c.z);
        if (d < best) { best = d; player = players[i]; }
      }
      if (!player) continue;
      const dx = player.x - c.x;
      const dz = player.z - c.z;
      const dist = best;
      c.timer -= dt;
      c.evadeCooldown = Math.max(0, c.evadeCooldown - dt);
      c.slow = Math.max(0, c.slow - dt);
      c.hurtFlash = Math.max(0, c.hurtFlash - dt);
      c.comboTimer = Math.max(0, c.comboTimer - dt);
      if (c.state === 'dead') {
        if (c.timer <= 0 && !c.night && dist > 40) {
          Object.assign(c, { state: 'wander', hp: c.maxHp, x: c.homeX, z: c.homeZ, y: heightAt(c.homeX, c.homeZ, this.seed) });
        }
        continue;
      }
      if (dist > 90) continue;
      const toward = Math.atan2(dx, dz);
      const phaseSpeed = c.kind === 'boss' ? 1 + (c.bossPhase - 1) * 0.12 : 1;
      const speed = spec.speed * MONSTER_SPEED_SCALE * phaseSpeed * (c.slow > 0 ? 0.45 : 1);

      switch (c.state) {
        case 'wander': {
          if (c.timer <= 0) {
            c.timer = this.rng.range(2, 5);
            c.heading = Math.hypot(c.homeX - c.x, c.homeZ - c.z) > 14
              ? Math.atan2(c.homeX - c.x, c.homeZ - c.z) : this.rng.range(0, 6.28);
          }
          if (c.timer > 2) {
            c.facing = c.heading;
            this.move(c, c.heading, speed * 0.2, dt);
          }
          c.stamina = Math.min(4, c.stamina + dt);
          const sight = spec.sight * (player.running ? 1.4 : 1);
          if (dist < sight) {
            if (spec.behaviour === 'prey') { c.state = 'flee'; c.timer = 3; }
            else if (!player.nearFire || spec.behaviour === 'undead') c.state = 'chase';
          }
          break;
        }
        case 'flee': {
          const zig = Math.sin(c.timer * 5 + c.id) * 0.8;
          c.facing = toward + Math.PI + zig;
          c.stamina -= dt;
          this.move(c, c.facing, c.stamina > 0 ? speed : speed * 0.4, dt);
          if (c.stamina < -2.5) c.stamina = 4;
          if (c.timer <= 0 && dist > spec.sight * 1.6) c.state = 'wander';
          break;
        }
        case 'chase': {
          c.facing = toward;
          if (dist > spec.sight * 2.2) c.state = 'wander';
          else if (c.kind === 'skeleton_archer' && dist < 6) this.move(c, toward + Math.PI, speed * 0.7, dt);
          else if (c.kind === 'skeleton_archer' && dist < 18) { c.state = 'windup'; c.timer = spec.windup; }
          else if (c.kind === 'wolf' && dist < 4.5) { c.state = 'circle'; c.timer = this.rng.range(0.8, 2.2); c.heading = this.rng.next() < 0.5 ? 1 : -1; }
          else if (c.kind === 'boar' && dist < 7) { c.state = 'windup'; c.timer = spec.windup; }
          else if (dist < 1.8) { c.state = 'windup'; c.timer = spec.windup; }
          else this.move(c, toward, speed, dt);
          break;
        }
        case 'circle': {
          c.facing = toward;
          const side = toward + (Math.PI / 2) * c.heading;
          this.move(c, dist > 4 ? toward + 0.9 * c.heading : side, speed * 0.6, dt);
          if (dist > 8) c.state = 'chase';
          else if (c.timer <= 0) { c.state = 'windup'; c.timer = spec.windup; }
          break;
        }
        case 'windup': {
          if (c.timer > spec.windup * 0.35) c.facing = toward;
          if (c.timer <= 0) {
            c.state = 'strike';
            c.heading = c.facing;
            c.timer = c.kind === 'boar' ? 0.9 : c.kind === 'wolf' ? 0.35 : 0.15;
          }
          break;
        }
        case 'strike': {
          if (c.kind === 'skeleton_archer') {
            const dy = player.y + 1.1 - (c.y + 1.4);
            const scale = 16 / Math.max(1, Math.hypot(dx, dy, dz));
            const shot: CreatureShot = {
              x: c.x, y: c.y + 1.4, z: c.z,
              vx: dx * scale, vy: dy * scale, vz: dz * scale,
              life: 2.2, damage: spec.damage * MONSTER_DAMAGE_SCALE,
            };
            this.shots.push(shot);
            this.strikes.push({ type: 'shots', shots: [shot] });
            c.state = 'recover';
            c.timer = spec.recover;
            break;
          }
          if (c.kind !== 'zombie') this.move(c, c.heading, speed * 1.8, dt);
          const reach = c.kind === 'zombie' ? 2.1 : 1.2;
          const ahead = Math.cos(Math.atan2(player.x - c.x, player.z - c.z) - c.heading) > 0.3;
          if (Math.hypot(player.x - c.x, player.z - c.z) < reach && ahead && !this.walled(c, player)) {
            const phaseDamage = c.kind === 'boss' ? 1 + (c.bossPhase - 1) * 0.18 : 1;
            const dmg = spec.damage * MONSTER_DAMAGE_SCALE * phaseDamage;
            this.strikes.push({
              type: 'strike', kind: c.kind, x: c.x, z: c.z, heading: c.heading,
              damage: dmg, reach, targetId: player.id,
            });
            if (player.isLocal || player.id === undefined) localDamage += dmg;
            c.state = 'recover';
            c.timer = spec.recover;
          } else if (c.timer <= 0) {
            c.state = 'recover';
            c.timer = spec.recover;
          }
          break;
        }
        case 'recover':
          if (c.timer <= 0) c.state = 'chase';
          break;
        case 'evade':
          this.move(c, c.heading, speed * 1.7, dt);
          if (c.timer <= 0) c.state = spec.behaviour === 'prey' ? 'flee' : 'chase';
          if (c.state === 'flee') c.timer = 3;
          break;
      }
    }
    return localDamage;
  }

  snapshot(): CreatureSnap[] {
    return this.list.map((c) => ({
      id: c.id,
      k: c.kind,
      x: r2(c.x),
      y: r2(c.y),
      z: r2(c.z),
      f: r2(c.facing),
      hp: Math.round(c.hp),
      m: c.state,
      t: r2(c.timer),
      h: r2(c.heading),
      b: c.bossPhase,
      ...(c.night ? { n: true } : {}),
      ...(c.hurtFlash > 0 ? { hf: r2(c.hurtFlash) } : {}),
    }));
  }

  applySnapshot(snaps: CreatureSnap[]): void {
    const existing = new Map(this.list.map((c) => [c.id, c]));
    const now = performance.now();
    const next: Creature[] = [];
    for (const s of snaps) {
      const old = existing.get(s.id);
      const maxHp = old?.maxHp ?? Math.round(SPECIES[s.k].hp * MONSTER_HP_SCALE);
      const far = !!old && Math.hypot(old.x - s.x, old.z - s.z) > FAR_DIST;
      const snapNow = !old || far;
      const startX = snapNow ? s.x : old!.x;
      const startY = snapNow ? s.y : old!.y;
      const startZ = snapNow ? s.z : old!.z;
      const startFacing = snapNow ? s.f : old!.facing;
      next.push({
        id: s.id,
        kind: s.k,
        x: startX,
        y: startY,
        z: startZ,
        facing: startFacing,
        hp: s.hp,
        maxHp,
        state: s.m,
        timer: s.t,
        evadeCooldown: old?.evadeCooldown ?? 0,
        heading: s.h,
        stamina: old?.stamina ?? 4,
        slow: old?.slow ?? 0,
        hurtFlash: s.hf ?? 0,
        homeX: old?.homeX ?? s.x,
        homeZ: old?.homeZ ?? s.z,
        combo: old?.combo ?? 0,
        comboTimer: old?.comboTimer ?? 0,
        night: s.n === true,
        bossPhase: s.b,
      });
      this.snapTargets.set(s.id, {
        startX, startY, startZ, startFacing,
        x: s.x, y: s.y, z: s.z, facing: s.f,
        at: now,
      });
    }
    for (const id of [...this.snapTargets.keys()]) {
      if (!snaps.some((s) => s.id === id)) this.snapTargets.delete(id);
    }
    this.list = next;
    const maxId = next.reduce((m, c) => Math.max(m, c.id), 0);
    if (maxId >= this.nextId) this.nextId = maxId + 1;
  }

  /**
   * Non-host: linear interpolation from `start` to `target` over CREATURE_SYNC_MS,
   * reaching the target exactly when the next snapshot is expected. If the next
   * snapshot is late (elapsed > window), extrapolate a little along the last
   * velocity so the creature doesn't visibly freeze.
   */
  interpolate(_dt: number): void {
    if (this.snapTargets.size === 0) return;
    const now = performance.now();
    for (const c of this.list) {
      const t = this.snapTargets.get(c.id);
      if (!t) continue;
      const elapsed = now - t.at;
      const frac = elapsed / CREATURE_SYNC_MS;
      if (frac <= 1) {
        c.x = t.startX + (t.x - t.startX) * frac;
        c.y = t.startY + (t.y - t.startY) * frac;
        c.z = t.startZ + (t.z - t.startZ) * frac;
        const da = Math.atan2(Math.sin(t.facing - t.startFacing), Math.cos(t.facing - t.startFacing));
        c.facing = t.startFacing + da * frac;
      } else if (frac < 1.5) {
        // Late snapshot: extrapolate along velocity for up to 100ms extra.
        const extraSec = (frac - 1) * SYNC_SEC;
        const vx = (t.x - t.startX) / SYNC_SEC;
        const vy = (t.y - t.startY) / SYNC_SEC;
        const vz = (t.z - t.startZ) / SYNC_SEC;
        const da = Math.atan2(Math.sin(t.facing - t.startFacing), Math.cos(t.facing - t.startFacing));
        const vf = da / SYNC_SEC;
        c.x = t.x + vx * extraSec;
        c.y = t.y + vy * extraSec;
        c.z = t.z + vz * extraSec;
        c.facing = t.facing + vf * extraSec;
      } else {
        // Very late (host paused / packet lost) — hold at target.
        c.x = t.x;
        c.y = t.y;
        c.z = t.z;
        c.facing = t.facing;
      }
    }
  }
}