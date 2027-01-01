// What comes when: the lights and the living things of the sky. Most of the time
// nothing does. Each thing has where and when it belongs (weather, hour,
// season, terrain, area) and how seldom it is; after one of them the sky has
// quiet. The shooting stars go by a clock of their own.
// Pure: native/tests/sky-life.test.ts.

import { LIFE_THINGS, LIFE_WORDS } from './life/things';
import { SHOOT, SKY_THINGS, SKY_WORDS } from './things-sky';
import type { Seen, Thing } from './thing';

/** What can be asked for: `#weather <word>`, the demo, and what the plan says itself. */
export const LIFE = { ...LIFE_WORDS, ...SKY_WORDS } as const;
export type LifeWord = keyof typeof LIFE;
export const isLife = (w: string): w is LifeWord => Object.hasOwn(LIFE, w);
/** Of the switch Life; else of the weather. */
export const isLiving = (w: string): boolean => Object.hasOwn(LIFE_WORDS, w);
export const THINGS = [...LIFE_THINGS, ...SKY_THINGS] as readonly (Thing & { word: LifeWord })[];

/** After coming outdoors (or the start) nothing comes for so long, s. */
const SETTLE = 12;
const LOOK_S = 1;

export class Plan {
  /** What comes in this step: read by the passes in their `step`. */
  readonly due = new Set<LifeWord>();
  /** Nothing comes by itself, only what is asked for (`#weather test`). */
  only = false;
  /** The switches: the sky's own things, and what lives. */
  sky = true;
  living = true;
  private readonly asked: LifeWord[] = [];
  private readonly last = new Map<LifeWord, number>();
  private t = 0;
  private quiet = SETTLE;
  private shootIn: number;
  private looked = 0;
  private inside = false;

  constructor(private readonly rand: () => number = () => Math.random()) {
    this.shootIn = SHOOT[1] * this.rand();
  }

  /** Comes with the next step, whatever the weather; not where its switch is off. */
  ask(w: LifeWord): void {
    if (this.may(w)) this.asked.push(w);
  }

  step(dt: number, see: () => Seen): void {
    this.due.clear();
    this.t += dt;
    for (const w of this.asked.splice(0)) this.come(w);
    if (this.only) return;
    this.quiet -= dt;
    this.shootIn -= dt;
    this.looked += dt;
    if (this.looked < LOOK_S && this.shootIn > 0) return;
    const took = this.looked;
    this.looked = 0;
    const s = see();
    const inside = s.out < 0.5;
    if (inside !== this.inside) [this.inside, this.quiet] = [inside, Math.max(this.quiet, SETTLE)];
    if (this.shootIn <= 0) {
      this.shootIn = SHOOT[0] + (SHOOT[1] - SHOOT[0]) * this.rand();
      if (this.sky && !inside && s.night * s.clear > 0.3) this.due.add('shoot');
    }
    if (inside || this.quiet > 0) return;
    // One at the most: the first of them that is lucky, from a place in the list that changes.
    const from = Math.floor(this.rand() * THINGS.length);
    for (let i = 0; i < THINGS.length; i++) {
      const x = THINGS[(from + i) % THINGS.length]!;
      if (!this.may(x.word) || this.t - (this.last.get(x.word) ?? -Infinity) < x.rest) continue;
      const k = x.fits(s);
      if (k < 0.02 || this.rand() >= (k * took) / (60 * x.every)) continue;
      this.come(x.word);
      this.quiet = x.quiet * (0.7 + 0.8 * this.rand());
      return;
    }
  }
  private may(w: LifeWord): boolean {
    return isLiving(w) ? this.living : this.sky || w === 'thaw';
  }
  /** Something is there: nothing else comes for so long, s. */
  wait(s: number): void {
    this.quiet = Math.max(this.quiet, s);
  }
  /** Follows from what has just been: comes with this chance, if it has not been here for a while. */
  after(w: LifeWord, chance: number, rest = 300): void {
    if (!this.only && this.t - (this.last.get(w) ?? -Infinity) > rest && this.rand() < chance) this.ask(w);
  }
  private come(w: LifeWord): void {
    this.due.add(w);
    this.last.set(w, this.t);
  }
}
