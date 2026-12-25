// Everybody with an icon on the map: each hops to its room by itself, as one's
// own does (stride.ts), and has its place among those who share a room (the fan
// of token-layout.ts). Those who walk together come in the same packet, or now
// and then a beat of the game (0.25 s) or two later (notes/lab/walking.md): so a
// place is kept through that, or the whole company would form up anew at every
// step. Where two would lie on each other they make way at once, but softly. Pure.
import { Stride } from './stride';

/** A place that others have come to or left is changed after so long (s): longer than one who lags is behind. */
const KEEPS = 0.6;
/** Where nobody has the large place: just longer than one beat. Who walks off alone is soon large, but who goes a beat ahead of the others does not swell and shrink at every step. */
const ALONE = 0.3;
/** Making way takes so long (s). */
const WAY = 0.22;

/** Someone on the map: `id` null for the player. In the order they have in a room. */
export interface Someone {
  id: number | null;
  room: number;
}
/** The place `i` of `n`. */
export type Place = readonly [i: number, n: number];

export class Walker {
  readonly stride = new Stride();
  room = -1;
  /** Its place, and how far it has come to it (0..1) from where it was drawn. */
  place: Place = [0, 1];
  come = 1;
  /** Where it is drawn against its room's middle, and how large, in tokens' rooms (`Crowd.at`). */
  readonly drawn = { x: 0, y: 0, r: 0 };
  private readonly from = { x: 0, y: 0, r: 0 };
  /** How far it makes way for the next room's, CSS px. */
  readonly push = { x: 0, y: 0 };
  /** So long it has had another place than would be its own now (s). */
  other = 0;
  /** By itself with a small place still: it may be with the others again in a moment, so it has no name yet. */
  waits = false;
  /** Not drawn yet: nothing to come from. */
  fresh = true;
  seen = 0;

  /** `now`: another place is taken at once. True: something is under way. */
  settle(want: Place, now: boolean, dt: number, still: boolean): boolean {
    const same = want[0] === this.place[0] && want[1] === this.place[1];
    this.other = same ? 0 : this.other + dt;
    if (!same && (now || still || this.fresh)) {
      this.place = want;
      this.other = 0;
      Object.assign(this.from, this.drawn);
      this.come = this.fresh || still ? 1 : 0;
    }
    this.come = still ? 1 : Math.min(1, this.come + dt / WAY);
    return this.come < 1 || this.other > 0;
  }
  /** Where it is drawn, on the way to the place at (x, y), `r` large. */
  draw(x: number, y: number, r: number): { x: number; y: number; r: number } {
    const k = this.come * this.come * (3 - 2 * this.come);
    const { from, drawn } = this;
    [drawn.x, drawn.y, drawn.r] = [from.x + (x - from.x) * k, from.y + (y - from.y) * k, from.r + (r - from.r) * k];
    this.fresh = false;
    return drawn;
  }
}

export class Crowd {
  readonly all = new Map<number | null, Walker>();
  private turn = 0;

  clear(): void {
    this.all.clear();
  }
  /** On by `dt` seconds. `middle`: of a room; `still`: all are there at once. True: somebody is on their way. */
  step(who: readonly Someone[], middle: (room: number) => readonly [number, number], dt: number, still = false): boolean {
    this.turn++;
    let on = false;
    const rooms = new Map<number, Walker[]>();
    for (const { id, room } of who) {
      let w = this.all.get(id);
      if (!w) this.all.set(id, (w = new Walker()));
      w.seen = this.turn;
      w.room = room;
      on = w.stride.step(room, ...middle(room), dt, still) || on;
      const here = rooms.get(room);
      if (here) here.push(w);
      else rooms.set(room, [w]);
    }
    for (const [id, w] of this.all) if (w.seen !== this.turn) this.all.delete(id);
    for (const here of rooms.values()) {
      const taken = new Set(here.filter((w) => !w.fresh).map((w) => w.place[0]));
      const keeps = here.some((w) => w.place[0] === 0) ? KEEPS : ALONE;
      // (All at once, or one would come to lie on another who still waits. One who has just appeared takes the place that is theirs: if somebody has it, all make way.)
      const crossed = taken.size < here.filter((w) => !w.fresh).length || here.some((w, i) => (w.fresh && taken.has(i)) || w.other > keeps);
      here.forEach((w, i) => (on = w.settle([i, here.length], crossed, dt, still) || on));
      const alone = here.every((w) => w.place[0] > 0);
      for (const w of here) w.waits = alone;
    }
    return on;
  }
}
