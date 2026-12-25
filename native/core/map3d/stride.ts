// How one's own icon walks. A single step it is through at once, the view comes
// softly after (camera.ts). In a run, where the rooms come unevenly over the
// net, it goes at their mean speed: it does not trail behind by more than what
// an even speed must (half a room), and does not run past the room it stops in.
// Pure.

/** A single step takes so long (s). */
const LONE = 0.08;
/** Rooms that come closer together than the first of these begin a run (s), and one stays in it to the second; so many times the mean without one, and it is over. */
const RUN = [0.33, 0.5] as const;
const OVER = 1.6;
/** The mean of the last so many steps. */
const MEAN = 10;
/** So far past the middle of the last room it may be while the next one is waited for (rooms), and slows so far before that. */
const PAST = 0;
const SLOWS = 0.4;
/** Where it should be as a room comes: so far past the one before. */
const DUE = -0.1;
/** How strongly it goes back to where it should be by now: little, or every uneven step is seen in the speed. */
const BACK = 0.2;
/** How soon it has a new speed (s): in a run, and alone. */
const SOFT = [0.08, 0.012] as const;
/** Which way it goes, and how fast, are told so softly (s). */
const LATELY = 0.025;
const TURNS = 0.2;
/** Further than this, in rooms, one does not walk: one is simply there. */
export const WALK_MAX = 7;

const soon = (dt: number, time: number): number => 1 - Math.exp(-dt / time);

export class Stride {
  x = 0;
  y = 0;
  /** How fast it has gone of late in a run, rooms a second. */
  paceX = 0;
  paceY = 0;
  /** Which way it has gone of late, each -1..1. */
  toX = 0;
  toY = 0;
  /** The middle of the room it goes to. */
  roomX = NaN;
  roomY = NaN;
  /** 0: a step alone .. 1: a run. */
  even = 0;
  private room = -1;
  /** The rooms walked, the last one last; how far along them it is, counted from the first that is kept; its speed. */
  private way: [number, number][] = [];
  private at = 0;
  private speed = 0;
  private since = Infinity;
  private mean = 0;
  private steps = 0;
  private top = 0;

  /** Nobody is anywhere. */
  gone(): void {
    this.room = -1;
    this.paceX = this.paceY = 0;
  }
  private set(room: number, x: number, y: number): void {
    [this.room, this.way, this.at, this.speed, this.mean, this.steps, this.since] = [room, [[x, y]], 0, 0, 0, 0, Infinity];
    this.paceX = this.paceY = 0;
    [this.x, this.y, this.toX, this.toY] = [x, y, 0, 0];
  }
  /** On for `dt` seconds towards the middle (x, y) of `room`; true: it is not there yet. */
  step(room: number, x: number, y: number, dt: number, still = false): boolean {
    this.since += dt;
    [this.roomX, this.roomY] = [x, y];
    if (this.room < 0 || still || (room !== this.room && Math.hypot(x - this.x, y - this.y) > WALK_MAX)) {
      this.set(room, x, y);
      this.even = 0;
      return false;
    }
    if (room !== this.room) {
      this.room = room;
      this.way.push([x, y]);
      while (this.way.length > 6 && this.at >= 1) {
        this.way.shift();
        this.at--;
      }
      this.steps = this.since < (this.steps ? RUN[1] : RUN[0]) ? this.steps + 1 : 0;
      this.mean = this.steps ? this.mean + (this.since - this.mean) / Math.min(MEAN, this.steps) : 0;
      this.since = 0;
    } else if (this.since > OVER * this.mean) this.mean = this.steps = 0;
    const last = this.way.length - 1;
    const { mean } = this;
    this.even += ((mean ? 1 : 0) - this.even) * soon(dt, mean ? 0.06 : 0.1);
    const left = last - this.at;
    let want: number;
    if (mean) {
      const due = last - 1 + DUE + this.since / mean;
      want = (Math.max(0.3, 1 + BACK * (due - this.at)) / mean) * Math.min(1, Math.max(0, (left + PAST) / SLOWS));
      // (Two came at once.)
      if (left > 1.7) want = Math.max(want, (left - 0.7) / LONE);
    } else want = left / Math.max(0.03, LONE - this.since);
    this.speed += (want - this.speed) * soon(dt, SOFT[mean ? 0 : 1]);
    this.at += this.speed * dt;
    const most = last + (mean ? PAST : 0);
    if (this.at > most && left + (mean ? PAST : 0) >= 0) [this.at, this.speed] = [most, 0];
    if (!mean && Math.abs(last - this.at) < 0.004) [this.at, this.speed] = [last, 0];
    const was = [this.x, this.y];
    if (last) {
      const i = Math.max(0, Math.min(last - 1, Math.floor(this.at)));
      const [a, b] = [this.way[i]!, this.way[i + 1]!];
      const f = this.at - i;
      [this.x, this.y] = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    }
    const [dx, dy] = [this.x - was[0]!, this.y - was[1]!];
    const far = Math.hypot(dx, dy);
    if (far > 1e-6) {
      const k = soon(dt, TURNS);
      this.toX += (dx / far - this.toX) * k;
      this.toY += (dy / far - this.toY) * k;
    }
    if (dt > 0) {
      const k = soon(dt, LATELY);
      // (No faster than the run: a step alone, straight after one, would throw the land.)
      if (mean) this.top = 1.3 / mean;
      const part = this.even * Math.min(1, (this.top * dt) / Math.max(1e-9, far));
      this.paceX += ((part * dx) / dt - this.paceX) * k;
      this.paceY += ((part * dy) / dt - this.paceY) * k;
    }
    return this.speed !== 0 || this.at !== last || mean > 0;
  }
}
