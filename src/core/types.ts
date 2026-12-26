import type { Equipment, Slot } from './bag';
import type { Creature } from './creatures';
import type { ItemId } from './items';
import type { Progression, SpellName } from './progression';
import type { PropKind } from './props';
import type { QuestTrackerState } from './quests';
import type { Status, SurvivalState } from './survival';
import type { WeatherState } from './weather';

export type GamePhase = 'menu' | 'playing' | 'paused' | 'dead';
export type SfxName = 'start' | 'pickup' | 'hit' | 'gameover' | 'pause'
  | 'chop' | 'treefall' | 'rockhit' | 'rockbreak';
export type Locomotion = 'idle' | 'walk' | 'run' | 'air' | 'dodge' | 'swim';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface ChestState extends Vec3 {
  id: number;
  opened: boolean;
  item: ItemId;
  count: number;
}

export interface TrapState extends Vec3 {
  id: number;
  armed: boolean;
  damage: number;
}

/** moveX/moveZ are camera-relative (+x right, +z forward). look* are per-step deltas. */
export interface InputState {
  moveX: number;
  moveZ: number;
  run: boolean;
  jump: boolean;
  dodge: boolean;
  attack: boolean;
  interact: boolean;
  /** Attack button is being held down. */
  attackHeld: boolean;
  /** Roll in combat, sit otherwise. */
  sit: boolean;
  /** Hotbar index chosen this step. */
  select: number | null;
  /** Spell slot (0-2) cast this step. */
  cast: number | null;
  lookX: number;
  lookY: number;
  zoom: number;
  pausePressed: boolean;
}

export interface PlayerState extends Vec3 {
  vy: number;
  facing: number;
  grounded: boolean;
  motion: Locomotion;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  exhausted: boolean;
  regenDelay: number;
  dodgeTimer: number;
  dodgeDir: number;
  attackTimer: number;
  /** Remaining hurt animation time. */
  hurtTimer: number;
  /** The terrain is deep enough to swim below the water surface. */
  swimming: boolean;
  /** Distance walked, drives the gait animation. */
  stride: number;
}

export interface CameraState {
  yaw: number;
  pitch: number;
  distance: number;
}

export type StructureKind =
  | 'campfire' | 'tent' | 'furnace' | 'wall_wood' | 'wall_stone' | 'door_wood' | 'floor_wood' | 'arrow_tower';

export interface Structure {
  id: number;
  kind: StructureKind;
  x: number;
  y: number;
  z: number;
  rotation: number;
  /** Seconds of fuel left; Infinity for permanent structures. */
  life: number;
  hp: number;
  /** Doors only. */
  open: boolean;
  /** Dismantling blows taken. */
  hits: number;
  /** Seconds until a tower may shoot again. */
  cooldown: number;
}

/** What the player can do with what is in front of them. */
export type Prompt =
  | { type: 'pickup'; kind: PropKind }
  | { type: 'node'; kind: PropKind; tool: 'axe' | 'pickaxe'; tier: number; ready: boolean; progress: number }
  | { type: 'water' }
  | { type: 'drop'; item: ItemId; count: number }
  | { type: 'grave' }
  | { type: 'chest'; opened: boolean }
  | { type: 'sand' }
  | { type: 'sleep' }
  | { type: 'door'; open: boolean }
  | { type: 'structure'; kind: StructureKind; ready: boolean }
  | null;

export interface Projectile extends Vec3 {
  vx: number;
  vy: number;
  vz: number;
  life: number;
  damage: number;
  /** Tower arrow rather than a fireball. */
  arrow?: boolean;
  /** A creature projectile that damages the player. */
  hostile?: boolean;
}

export interface RemotePlayer {
  id: string;
  name: string;
  x: number;
  z: number;
  facing: number;
  hp: number;
  stamina: number;
  /** What the player is doing, when they have told us directly. */
  pose?: RemotePose;
}

export interface RemotePose {
  /** When it arrived (performance.now), so action timers can run on. */
  at: number;
  y: number;
  motion: Locomotion;
  sitting: boolean;
  attack: number;
  dodge: number;
  hurt: number;
  held: ItemId | null;
  equipment: Equipment;
}

export interface MultiplayerMessage {
  id: string;
  user_id: string;
  name: string;
  message: string;
  created_at: string;
}

export interface MultiplayerRoom {
  id: string;
  room_id: string;
  status: string;
  /** We opened it, so we may rename or delete it. */
  mine?: boolean;
  created_at: string;
}

export interface MultiplayerSnapshot {
  connected: boolean;
  players: RemotePlayer[];
  chat: MultiplayerMessage[];
  rooms: MultiplayerRoom[];
  /** The room we are in, or will be in once connected. */
  roomId?: string;
  /** Why the game server could not be joined. */
  error?: string;
}

export interface Effect extends Vec3 {
  type: 'hit' | 'blood' | 'chip' | 'burst' | 'frost' | 'heal';
  age: number;
  radius: number;
}

export interface DroppedItem {
  id: number;
  item: ItemId;
  count: number;
  x: number;
  y: number;
  z: number;
  /** Unique across clients when vứt/nhặt đồ trong phòng. Không lưu vào save. */
  uid?: string;
}

export interface GraveState extends Vec3 {
  slots: Slot[];
  equipment: Equipment;
}

export interface ChestState extends Vec3 {
  id: number;
  opened: boolean;
  item: ItemId;
  count: number;
}

export interface TrapState extends Vec3 {
  id: number;
  armed: boolean;
  damage: number;
}

export type Notice =
  | { type: 'gain'; item: ItemId; count: number }
  | { type: 'need'; reason: 'tool' | 'station' | 'materials' | 'space' | 'daytime' | 'full' | 'upgrade' }
  | { type: 'text'; text: string };

export interface GameSnapshot {
  survival: SurvivalState;
  statuses: Status[];
  slots: Slot[];
  equipment: Equipment;
  /** Totals per item across all slots. */
  inventory: Partial<Record<ItemId, number>>;
  selected: number;
  defense: number;
  warmth: number;
  progression: Progression;
  mana: number;
  maxMana: number;
  cooldowns: Record<SpellName, number>;
  sitting: boolean;
  inCombat: boolean;
  creatures: Creature[];
  remotePlayers: RemotePlayer[];
  projectiles: Projectile[];
  effects: Effect[];
  structures: Structure[];
  droppedItems: DroppedItem[];
  grave: GraveState | null;
  chests: ChestState[];
  traps: TrapState[];
  questTracker: QuestTrackerState;
  weather: WeatherState;
  /** Ids of harvested props awaiting respawn. */
  depleted: number[];
  crafting: { id: ItemId; remaining: number; total: number } | null;
  stations: { campfire: boolean; furnace: boolean };
  prompt: Prompt;
  phase: GamePhase;
  seed: number;
  tick: number;
  timeOfDay: number;
  player: PlayerState;
  previous: Vec3;
  camera: CameraState;
}

export type QualityName = 'low' | 'medium' | 'high' | 'ultra' | 'custom';
export type ShadowQuality = 'off' | 'low' | 'medium' | 'high';
export type TextureQuality = 'low' | 'medium' | 'high';
export interface RuntimeStats {
  fps: number;
  frameMs: number;
  pingMs: number;
  lossPercent: number;
  serverConnected: boolean;
}

export interface NetworkStats {
  pingMs: number;
  lossPercent: number;
}
export type ControlAction =
  | 'moveForward' | 'moveBack' | 'moveLeft' | 'moveRight'
  | 'jump' | 'run' | 'sit' | 'interact'
  | 'inventory' | 'character' | 'map' | 'pause'
  | 'spell1' | 'spell2' | 'spell3'
  | 'hotbar1' | 'hotbar2' | 'hotbar3' | 'hotbar4' | 'hotbar5';
export type ControlBindings = Record<ControlAction, string>;

export interface Settings {
  quality: QualityName;
  resolutionScale: number;
  /** Size of the HUD, menus and touch controls; 1 is the designed size. */
  uiScale: number;
  viewDistance: number;
  bloom: boolean;
  shadows: boolean;
  shadowQuality: ShadowQuality;
  textureQuality: TextureQuality;
  antialias: boolean;
  grassDensity: number;
  postProcessing: boolean;
  fpsLimit: number;
  sensitivity: number;
  invertY: boolean;
  fov: number;
  showRuntimeStats: boolean;
  controls: ControlBindings;
}

export interface IRenderer {
  readonly engineName: string;
  init(container: HTMLElement): Promise<void> | void;
  render(snapshot: GameSnapshot, alpha: number): void;
  resize(width: number, height: number): void;
  applySettings(settings: Settings): void;
  dispose(): void;
}

export interface GameEvents {
  'state:changed': GameSnapshot;
  'phase:changed': GamePhase;
  'sfx:play': SfxName;
  'remote:attack': { targetId: string; weapon: string };
  'multiplayer:changed': MultiplayerSnapshot;
  'network:stats': NetworkStats;
  'runtime:stats': RuntimeStats;
  notice: Notice;
}
