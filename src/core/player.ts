import type { PropField } from './props';
import { heightAt, WATER_LEVEL, WORLD_HALF } from './terrain';
import type { InputState, PlayerState } from './types';

export const WALK_SPEED = 4;
export const RUN_SPEED = 7.5;
export const DODGE_SPEED = 11;
export const DODGE_TIME = 0.35;
export const DODGE_COST = 20;
export const ATTACK_TIME = 0.45;
const SWIM_DEPTH = 0.3;
const RUN_DRAIN = 12;
const REGEN = 18;
const GRAVITY = 22;
const JUMP_SPEED = 7.8;
const SAFE_FALL = 13;
const RADIUS = 0.4;
const MAX_SLOPE = 1.25;
const MAX_WADE = 1.1;

export interface WorldContext {
  seed: number;
  props: PropField;
  /** Player-built obstacles. */
  solids?: readonly { x: number; y: number; z: number; radius: number; height: number }[];
}

export function createPlayer(seed: number): PlayerState {
  return {
    x: 0, y: heightAt(0, 0, seed), z: 0, vy: 0, facing: Math.PI, grounded: true, motion: 'idle',
    hp: 100, maxHp: 100, stamina: 100, maxStamina: 100, exhausted: false, regenDelay: 0,
    dodgeTimer: 0, dodgeDir: 0, attackTimer: 0, hurtTimer: 0, swimming: false, stride: 0,
  };
}

function canStand(p: PlayerState, x: number, z: number, world: WorldContext): boolean {
  if (Math.abs(x) > WORLD_HALF - 3 || Math.abs(z) > WORLD_HALF - 3) return false;
  const ground = heightAt(x, z, world.seed);
  if (ground < WATER_LEVEL - MAX_WADE && p.y >= WATER_LEVEL + 0.3) return false;
  const here = heightAt(p.x, p.z, world.seed);
  const run = Math.hypot(x - p.x, z - p.z);
  if (p.grounded) return ground - here <= run * MAX_SLOPE;
  return ground <= p.y + 0.3;
}

const hitsSolid = (p: PlayerState, x: number, z: number, world: WorldContext): boolean =>
  (world.solids ?? []).some((o) => {
    const next = Math.hypot(x - o.x, z - o.z);
    // Moving out of an overlap is always allowed.
    return p.y < o.y + o.height && next < o.radius + RADIUS && next < Math.hypot(p.x - o.x, p.z - o.z);
  });

function pushOutOfProps(p: PlayerState, world: WorldContext): void {
  for (const prop of world.props.near(p.x, p.z)) {
    if (p.y > prop.y + prop.height) continue;
    const dx = p.x - prop.x;
    const dz = p.z - prop.z;
    const dist = Math.hypot(dx, dz);
    const min = prop.radius + RADIUS;
    if (prop.radius > 0 && dist < min && dist > 1e-6) {
      p.x = prop.x + (dx / dist) * min;
      p.z = prop.z + (dz / dist) * min;
    }
  }
}

/** Advances one fixed step. Returns fall damage taken this step. */
export function updatePlayer(
  p: PlayerState,
  input: InputState,
  cameraYaw: number,
  world: WorldContext,
  dt: number,
  speedScale = 1,
): number {
  p.dodgeTimer = Math.max(0, p.dodgeTimer - dt);
  p.attackTimer = Math.max(0, p.attackTimer - dt);
  p.hurtTimer = Math.max(0, p.hurtTimer - dt);
  p.regenDelay = Math.max(0, p.regenDelay - dt);

  // Camera looks along (-sin yaw, -cos yaw); right is (cos yaw, -sin yaw).
  let dx = -Math.sin(cameraYaw) * input.moveZ + Math.cos(cameraYaw) * input.moveX;
  let dz = -Math.cos(cameraYaw) * input.moveZ - Math.sin(cameraYaw) * input.moveX;
  const len = Math.hypot(dx, dz);
  const amount = Math.min(1, len);
  if (len > 1e-6) {
    dx /= len;
    dz /= len;
  }

  if (input.dodge && p.grounded && !p.exhausted && p.dodgeTimer <= 0 && p.stamina >= DODGE_COST) {
    p.stamina -= DODGE_COST;
    p.dodgeTimer = DODGE_TIME;
    p.dodgeDir = len > 1e-6 ? Math.atan2(dx, dz) : p.facing;
    p.regenDelay = 0.6;
  }

  const running = input.run && !p.exhausted && p.stamina > 0 && len > 1e-6;
  let speed = (running ? RUN_SPEED : WALK_SPEED) * amount * speedScale;
  const inWater = heightAt(p.x, p.z, world.seed) < WATER_LEVEL - SWIM_DEPTH;
  p.swimming = inWater;
  if (inWater) speed *= 0.65;
  else if (heightAt(p.x, p.z, world.seed) < WATER_LEVEL && p.grounded) speed *= 0.55;
  if (p.dodgeTimer > 0) {
    speed = DODGE_SPEED;
    dx = Math.sin(p.dodgeDir);
    dz = Math.cos(p.dodgeDir);
  }
  if (speed > 0) p.facing = Math.atan2(dx, dz);

  const startX = p.x;
  const startZ = p.z;
  // Resolve axes separately so the player slides along obstacles.
  const nx = p.x + dx * speed * dt;
  if (canStand(p, nx, p.z, world) && !hitsSolid(p, nx, p.z, world)) p.x = nx;
  const nz = p.z + dz * speed * dt;
  if (canStand(p, p.x, nz, world) && !hitsSolid(p, p.x, nz, world)) p.z = nz;
  pushOutOfProps(p, world);
  const travelled = Math.hypot(p.x - startX, p.z - startZ);

  if (input.jump && p.grounded && p.dodgeTimer <= 0) {
    p.vy = JUMP_SPEED;
    p.grounded = false;
  }

  let damage = 0;
  const ground = heightAt(p.x, p.z, world.seed);
  if (p.swimming) {
    p.grounded = false;
    p.vy = 0;
    p.y = Math.max(ground + 0.15, Math.min(p.y, WATER_LEVEL - 0.55));
    if (input.jump) p.y += 1.5 * dt;
    if (input.sit) p.y -= 1.3 * dt;
  } else if (p.grounded && p.y - ground < 0.45) {
    p.y = ground;
  } else {
    p.grounded = false;
    p.vy -= GRAVITY * dt;
    p.y += p.vy * dt;
    if (p.y <= ground) {
      if (-p.vy > SAFE_FALL) damage = Math.round((-p.vy - SAFE_FALL) * 8);
      p.y = ground;
      p.vy = 0;
      p.grounded = true;
    }
  }

  if (running && travelled > 0 && p.dodgeTimer <= 0) {
    p.stamina = Math.max(0, p.stamina - RUN_DRAIN * dt);
    p.regenDelay = 0.6;
  } else if (p.regenDelay <= 0 && p.grounded) {
    p.stamina = Math.min(p.maxStamina, p.stamina + REGEN * dt);
  }
  if (p.stamina <= 0) p.exhausted = true;
  else if (p.stamina >= 25) p.exhausted = false;

  if (p.grounded) p.stride += travelled;
  p.motion = p.swimming ? 'swim'
    : p.dodgeTimer > 0 ? 'dodge'
    : !p.grounded ? 'air'
    : travelled < 1e-4 ? 'idle'
    : running ? 'run' : 'walk';
  return damage;
}
