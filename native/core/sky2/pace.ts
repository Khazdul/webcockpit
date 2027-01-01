// How often the sky is drawn, and when: at every so many of the screen's pictures, never at a clock of its own. One each
// 31 ms on a screen with one each 16.7 is shown for two of them and now and then for one: what falls went by jerks. Pure.

import { Beat } from '../map3d/beat';
import { FAST } from './pass';

/** What falls has all the pictures of the screen only where a picture takes less than so much of the time between two of them; else every other. */
const SHARE = 0.7;
/** A picture begins so long before the screen wants it, beside what it takes, ms: the compositor's part, and as much again (more, and the quick ones among uneven pictures come one too early). */
const SPARE = 6;
/** Nobody has to ask oftener than this, ms. */
const IDLE_MS = 250;

/** Where the screen's pictures lie in time holds so long without being heard anew, ms (its rate is known to a thousandth). */
const HOLDS = 20000;

export class Pace {
  /** What a picture takes, how often there is time for one, and how many of them come late. */
  readonly beat = new Beat();
  /** Every picture of the screen has one of ours, or, where too many of those came late, every `stride`th (beat.ts). */
  private falls = false;
  /** One of the screen's pictures, ms: the others lie whole ones from it. 0: not known. And when that was last asked for. */
  private grid = 0;
  private asked = -Infinity;
  private shown = -Infinity;

  /** `again` has the window show its picture once more. */
  constructor(private readonly again: () => void = () => {}) {}

  /**
   * One of ours was shown at `at`, on a screen of `hz`. Only where two come one after the other is that the screen's own time:
   * a window that has been still is answered as soon as it draws. `sure`: it is the one of `again`, right after another.
   */
  screened(at: number, hz: number, sure = false): void {
    if (sure) return void (this.grid = at);
    this.beat.screened(at, hz);
    const n = (at - this.shown) / this.beat.screen;
    if (n > 0.85 && n < 1.15) this.grid = at;
    this.shown = at;
  }
  /** When what is begun now will be seen. */
  seen(now: number): number {
    const { screen, took } = this.beat;
    if (!this.grid) return now + screen;
    return this.grid + Math.ceil((now + took + SPARE / 2 - this.grid) / screen - 0.12) * screen;
  }
  /** Ms from one picture to the next where `need` are wanted a second. */
  every(now: number, need: number): number {
    const { beat } = this;
    const { screen } = beat;
    const least = Math.max(1, Math.round(1000 / need / screen));
    this.falls = false;
    if (need <= FAST) return least * screen;
    const ms = beat.settle(now, need, SHARE);
    this.falls = least === 1 && ms < 1.5 * screen;
    return this.falls ? beat.stride * screen : ms;
  }
  /** When the next one may begin, `every` ms after the one that began at `begun`. (A window that is not in time with its screen would else run ahead.) */
  due(begun: number, every: number): number {
    const { beat } = this;
    const least = begun + 0.88 * Math.min(every, IDLE_MS);
    if (this.falls) {
      const at = beat.next(begun + every - 0.5 * beat.screen, true);
      if (beat.stride === 1) return Math.max(least, at);
    }
    if (every < 2.5 * beat.screen && begun - Math.max(this.grid || -Infinity, this.asked) > HOLDS) (this.asked = begun), this.again();
    if (!this.grid) return begun + every;
    // (It is to come on just that one: begun sooner, a quick one would come on the one before.)
    return Math.max(least, this.seen(begun) + every - beat.took - SPARE);
  }
}
