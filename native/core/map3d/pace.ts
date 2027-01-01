// How coarse the picture may be while the view moves, so that it keeps up with
// the hand: from what the last pictures took, so many dots as the time is there
// for. `Even`: what stands still has as many (nobody has chosen how fine it is to be); `Pace`: all of them. Pure.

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

/** What a picture with `coarse` of its dots each way takes, to one with all. */
const part = (coarse: number): number => FIXED + (1 - FIXED) * coarse ** 2;

/** The fewest dots each way for a picture that keeps them at rest; what takes longer still comes less often (beat.ts). */
export const EVEN = 0.6;
/** The card wakes as the view begins to move: these say little. */
const WAKES = 6;
/** Pictures it is judged by (the middle one), and so many in a row with plenty of time before it is made finer. */
const LAST = 15;
const SURE = 180;
/** What a finer one may take, ms, and how much finer it then is. */
const PLENTY = 12;
const FINER = 0.08;
/** So much at most from one picture to the next: nobody sees it change. */
const DOWN = 0.015;
const UP = 0.002;

/** One sharpness, in movement and at rest: a map that is coarse as it goes and sharp as it stops looks as if it hitched. */
export class Even {
  least = EVEN;
  /** Dots across to one of a picture with all of them. */
  coarse = 1;
  private goal = 1;
  private n = 0;
  private quick = 0;
  /** What the last pictures would have taken with all their dots. */
  private readonly all: number[] = [];
  /** The view begins to move. */
  begins(): void {
    this.n = this.quick = 0;
    this.all.length = 0;
  }
  /** A level was chosen: all of them. */
  full(): void {
    this.coarse = this.goal = 1;
    this.begins();
  }
  /** The picture has another size, `by` times as many dots: about as many as before are drawn. */
  sized(by: number): void {
    this.coarse = this.goal = Math.min(1, Math.max(this.least, this.coarse / Math.sqrt(by)));
    this.begins();
  }
  /** A picture was made while the view moved, with `coarse`; `missed`: the share of them that the screen waited for. */
  took(ms: number, missed = 0): void {
    if (++this.n > WAKES) {
      this.all.push(ms / part(this.coarse));
      if (this.all.length > LAST) this.all.shift();
      if (this.all.length === LAST) this.judge([...this.all].sort((a, b) => a - b)[LAST >> 1]!, missed > LATE);
    }
    const { goal, coarse } = this;
    this.coarse = goal < coarse ? Math.max(goal, coarse - DOWN) : Math.min(goal, coarse + UP);
  }
  private judge(all: number, late: boolean): void {
    const now = all * part(this.goal);
    if (now > LONG || (late && now > PLENTY)) {
      const dots = (BUDGET * (late ? HURRIED[0] : 1)) / all;
      this.goal = Math.min(this.goal, Math.max(this.least, Math.sqrt(Math.max(0, (dots - FIXED) / (1 - FIXED)))));
      this.quick = 0;
    } else if (this.goal === 1 || late || all * part(Math.min(1, this.goal + FINER)) > PLENTY) this.quick = 0;
    else if (++this.quick > SURE) [this.goal, this.quick] = [Math.min(1, this.goal + FINER), 0];
  }
  /** What a picture that took so long would take with all its dots. */
  whole(ms: number): number {
    return ms / part(this.coarse);
  }
}
