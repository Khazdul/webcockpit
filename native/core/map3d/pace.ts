// How coarse the picture may be while the view moves, so that it keeps up with
// the hand: from what the last pictures took, so many dots as the time is there
// for. What stands still is drawn with all of them. Pure.

/** What a moving picture may take, ms: a sixtieth of a second, less what the window needs. */
export const BUDGET = 13;
/** Within these it stays as it is: a picture that changes all the time shimmers. */
const LONG = 15.5;
const SHORT = 10;
/** When so many come late all the same (the screen is given to other windows as well) they are made for less time, and a little coarser than the least. */
const LATE = 0.07;
const HURRIED = [0.84, 0.86] as const;
/** Of the dots across and down, at the least. */
export const LEAST = 0.5;
/** So much of a picture's time does not go by its dots (measured in the Landscape at five places, full screen: 0.34 to 0.62). */
const FIXED = 0.45;
/** So long after the hand's last movement the view rests, ms. */
export const REST = 140;

export class Pace {
  /** The fewest dots each way (levels.ts). */
  least = LEAST;
  /** Dots across to one of a picture at rest, while the view moves. It is kept: the next movement begins as the last one ended. */
  coarse = 1;
  private ms = 0;
  private seen = 0;
  private late = false;
  /** A picture was made while the view moved, with `coarse`; `missed`: the share of them that the screen waited for. */
  took(ms: number, missed = 0): void {
    // (One that something else held up says little; two do.)
    const was = this.ms;
    this.ms = ms;
    if (++this.seen < 2) return;
    const now = Math.min(was, ms);
    // (Kept until there is plenty of time: what goes to and fro shimmers.)
    if (now <= SHORT) this.late = false;
    const turned = !this.late && missed > LATE && now > SHORT;
    if (turned) this.late = true;
    if (now < LONG && now > SHORT && !turned) return;
    if (now <= SHORT && this.coarse === 1) return;
    const less = this.late ? HURRIED : ([1, 1] as const);
    // The time as it would be with all dots, and from it the dots there is time for.
    const all = now / (FIXED + (1 - FIXED) * this.coarse ** 2);
    const dots = ((BUDGET * less[0]) / all - FIXED) / (1 - FIXED);
    const to = Math.min(1, Math.max(this.least * less[1], Math.sqrt(Math.max(0, dots))));
    // (Finer in small steps: it was perhaps only the card that rested.)
    this.coarse = to > this.coarse ? Math.min(to, this.coarse + 0.04) : to;
    this.seen = 0;
  }
}
