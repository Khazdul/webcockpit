// How an icon walks, one's own and everybody else's (crowd.ts): every step takes it to its new room at once, as the
// game does, and it stands there until the next. The land glides after it
// (camera.ts, Gait), at every pace. MUME lets a step through every quarter or
// half second (measured in a run of 144 minutes: notes/lab/walking.md). Pure.

/** A step takes so long (s): just enough for the eye to see which way it went. */
const HOP = 0.08;
/** Further than this, in rooms, one does not walk: one is simply there. */
export const WALK_MAX = 7;

export class Stride {
  x = 0;
  y = 0;
  private room = -1;
  private from: readonly [number, number] = [0, 0];
  private since = HOP;

  /** On for `dt` seconds towards the middle (x, y) of `room`; true: it is not there yet. */
  step(room: number, x: number, y: number, dt: number, still = false): boolean {
    if (room !== this.room) {
      const there = this.room < 0 || still || Math.hypot(x - this.x, y - this.y) > WALK_MAX;
      [this.room, this.from, this.since] = [room, [this.x, this.y], there ? HOP : 0];
    }
    this.since = still ? HOP : Math.min(HOP, this.since + dt);
    const left = (1 - this.since / HOP) ** 2;
    this.x = x + (this.from[0] - x) * left;
    this.y = y + (this.from[1] - y) * left;
    return left > 0;
  }
}

/** Of the way that is left the light goes all but a twentieth in three times this (s): an eighth of a second, so that who runs is never ahead of their own light. */
const LAGS = 0.042;
/** The lantern's light, and what makes room for one: quick after the icon, yet it is seen to go there. */
export class Lamp {
  x = 0;
  y = 0;
  private lit = false;
  /** Towards the middle (x, y) of the room; true: it is not there yet. */
  step(x: number, y: number, dt: number, still = false): boolean {
    const left = !this.lit || still || Math.hypot(x - this.x, y - this.y) > WALK_MAX ? 0 : Math.exp(-dt / LAGS);
    this.lit = true;
    this.x = x + (this.x - x) * left;
    this.y = y + (this.y - y) * left;
    if (Math.hypot(x - this.x, y - this.y) >= 0.004) return true;
    [this.x, this.y] = [x, y];
    return false;
  }
  /** Nobody is there: next time it is lit where one is. */
  out(): void {
    this.lit = false;
  }
}
