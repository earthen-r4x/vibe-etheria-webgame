import type { CreatureNetEvent, CreatureSnap } from '../core/creatures';
import type { WorldOps } from '../core/roomWorld';
import type { DroppedItem, GraveState, RemotePlayer } from '../core/types';

export interface Motion {
  id: string;
  x: number;
  z: number;
  facing: number;
  pose?: RemotePlayer['pose'];
}

export type CreaturePacket = {
  id: string;
  creatures?: CreatureSnap[];
  creatureEvents?: CreatureNetEvent[];
  creatureHit?: Extract<CreatureNetEvent, { type: 'hit' }>;
};

export type GravePacket = {
  id: string;
  gravePut?: GraveState;
  graveRemove?: { x: number; z: number };
};

export type DropPacket = {
  id: string;
  dropPut?: { uid: string; item: DroppedItem };
  dropRemove?: { uid: string };
};

export type DeathPacket = {
  id: string;
  died?: boolean;
  revived?: boolean;
};

export type LinkPacket =
  | Motion
  | { id: string; world: WorldOps }
  | CreaturePacket
  | GravePacket
  | DropPacket
  | DeathPacket;

export interface MotionLink {
  send(payload: LinkPacket): void;
  close(): void;
}

export type OpenMotion = (
  roomId: string,
  receive: (payload: unknown) => void,
) => MotionLink | null;