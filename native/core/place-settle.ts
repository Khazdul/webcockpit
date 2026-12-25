// Where the character is, as the weather and the map's light have it: not
// every room of a run, but the place one has come to. A new kind of place holds
// from when it has been so for a moment, and stays for some seconds; another
// room of the same kind a little later still. Asleep or stunned nothing is seen, so what was stays.
// Pure: the clock is given.

import { UNKNOWN_LOOK, type Look, isInside } from './place-look';

/** A kind must have been so this long, ms; and stays at least this long. */
export const DWELL_MS = 1100;
export const STAY_MS = 4000;
/** The same for another look of the same kind (another wood, a lamp aside). */
export const LOOK_DWELL_MS = 2200;
export const LOOK_STAY_MS = 7000;

export class PlaceSettle {
  private now: Look = UNKNOWN_LOOK;
  private raw: Look = this.now;
  private kindSince = -Infinity;
  private lookSince = -Infinity;
  private changed = -Infinity;
  private key = '';

  get(): Look {
    return this.now;
  }
  /** The last that was said, before it has settled: the map goes by it. */
  get heard(): Look {
    return this.raw;
  }
  /** What the game says now; `weather`: it gives any (null is indoors, or unseen); `blind`: the character sees nothing. */
  say(told: Look, o: { weather: boolean; blind: boolean }, at: number): void {
    if (o.blind) return;
    let look = told;
    if (look.kind === 'unknown') {
      // A room that hides itself (too dark, a spell): still under the same roof, if there is still no sky.
      const was = this.raw;
      if (was.kind !== 'unknown' && isInside(was.kind) !== o.weather) look = { ...was, flame: look.flame };
      else if (o.weather) look = { ...look, kind: 'open' };
    }
    const key = JSON.stringify(look);
    if (look.kind !== this.raw.kind) this.kindSince = at;
    if (key !== this.key) this.lookSince = at;
    this.key = key;
    this.raw = look;
  }
  /** At once: a new connection, the first room. */
  jump(told: Look, at: number): void {
    this.now = this.raw = told;
    this.key = JSON.stringify(told);
    this.changed = this.kindSince = this.lookSince = at;
  }
  /** The place to go to now, if it is another; and in how many ms it is worth asking again (0: not until something is said). */
  step(at: number): { to: Look | null; again: number } {
    const { raw, now } = this;
    if (JSON.stringify(now) === this.key || raw === now) return { to: null, again: 0 };
    const kind = raw.kind !== now.kind;
    const lamp = !kind && JSON.stringify({ ...raw, flame: 0 }) === JSON.stringify({ ...now, flame: 0 });
    const due = kind ? Math.max(this.kindSince + DWELL_MS, this.changed + STAY_MS) : lamp ? this.lookSince + 700 : Math.max(this.lookSince + LOOK_DWELL_MS, this.changed + LOOK_STAY_MS);
    if (at < due) return { to: null, again: due - at };
    this.now = raw;
    if (!lamp) this.changed = at;
    return { to: raw, again: 0 };
  }
}
