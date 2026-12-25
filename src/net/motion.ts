import type { WorldOps } from '../core/roomWorld';

/** A player's position, passed straight between players in a room. */
export interface Motion {
  id: string;
  x: number;
  z: number;
  facing: number;
  /** A RemotePose without `at`; checked on arrival. */
  pose?: unknown;
}

export interface MotionLink {
  /** A position, or changes to the room's world. */
  send(message: Motion | { id: string; world: WorldOps }): void;
  close(): void;
}

/** `receive` gets whatever another client sent, so it must be checked. */
export type OpenMotion = (room: string, receive: (payload: unknown) => void) => MotionLink;
