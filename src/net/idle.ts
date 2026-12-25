/** How long without any input before a player is taken out of the room. */
export const AFK_MS = 10 * 60_000;

/** Calls `expire` once the player has been away for the limit. */
export class IdleGuard {
  private last: number;

  constructor(private readonly expire: () => void, private readonly watching: () => boolean, now = Date.now()) {
    this.last = now;
  }

  check(now = Date.now()): void {
    if (!this.watching()) this.last = now;
    else if (now - this.last >= AFK_MS) {
      this.last = now;
      this.expire();
    }
  }

  /** Checked first: a sleeping phone runs no timers, and the first touch must not excuse the absence. */
  activity(now = Date.now()): void {
    this.check(now);
    this.last = now;
  }
}
