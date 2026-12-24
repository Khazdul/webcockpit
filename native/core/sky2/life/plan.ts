// What comes when: the small living things of the sky. Most of the time
// nothing does. Each thing has where and when it belongs (weather, hour,
// season, terrain, area) and how seldom it is; after one of them the sky has
// quiet. The shooting stars go by a clock of their own, as the web's do.
// Pure: tests/unit in native/tests/sky-life.test.ts.

import type { PlaceKind } from '../../place';
import type { Year } from './world';

/** What can be asked for: `#weather <word>`, the demo, and what the plan says itself. */
export const LIFE = {
  // on the wing
  birds: 'a flock that fits the place', geese: 'geese in a wedge', crows: 'crows', gulls: 'gulls', swallows: 'swallows before rain', eagle: 'an eagle circling',
  starlings: 'starlings at dusk', swans: 'swans', bats: 'bats', owl: 'an owl', perch: 'a bird on a pane',
  // the night
  shoot: 'a shooting star', fireball: 'a fireball', shower: 'a shower of stars', fireflies: 'fireflies', moths: 'moths at the lamp', aurora: 'northern lights',
  // the seasons
  leaves: 'autumn leaves', petals: 'blossom', seeds: 'seeds on the wind', dust: 'dust in the sun',
  // on the panes
  drops: 'drops on the glass', dew: 'dew', frost: 'frost', web: "a spider's web", icicles: 'icicles', thaw: 'all of it dries and melts',
  // wonders
  dragon: 'a dragon before the moon', ship: 'a white ship', fireworks: "the Old Took's fireworks", star: 'the evening star', shadow: 'a shadow over the stars',
} as const;
export type LifeWord = keyof typeof LIFE;
export const isLife = (w: string): w is LifeWord => Object.hasOwn(LIFE, w);

/** All that the plan looks at, each 0 to 1. */
export interface Seen {
  out: number;
  day: number;
  night: number;
  /** The first minutes of the day or the last of the night, and of the night. */
  dawn: number;
  dusk: number;
  clear: number;
  clouds: number;
  rain: number;
  snow: number;
  fog: number;
  moon: number;
  place: PlaceKind;
  year: Year;
  north: boolean;
  coast: boolean;
  dragon: boolean;
  shire: boolean;
  shadow: boolean;
  eagles: boolean;
  swans: boolean;
  /** Tonight is a night of falling stars. */
  shower: number;
  /** A pane has an edge to sit on. */
  ledge: boolean;
}

interface Thing {
  word: LifeWord;
  /** Minutes between two of them, on the average, where all of it is right. */
  every: number;
  /** Seconds before it may come again, and the quiet after it, s. */
  rest: number;
  quiet: number;
  fits(s: Seen): number;
}
const dry = (s: Seen): number => (1 - s.rain) * (1 - s.snow);
const open = (s: Seen): number => (s.place === 'open' || s.place === 'road' || s.place === 'water' || s.place === 'heights' ? 1 : 0.35);
export const THINGS: readonly Thing[] = [
  { word: 'birds', every: 2, rest: 90, quiet: 50, fits: (s) => s.day * dry(s) * (1 - 0.8 * s.fog) },
  { word: 'geese', every: 2.5, rest: 900, quiet: 60, fits: (s) => Math.max(s.dawn, 0.5 * s.dusk) * s.year.travel * dry(s) * (1 - s.fog) },
  { word: 'swans', every: 9, rest: 900, quiet: 60, fits: (s) => (s.swans ? s.day * dry(s) : 0) },
  { word: 'eagle', every: 5, rest: 600, quiet: 60, fits: (s) => (s.place === 'heights' ? 1 : s.eagles ? 0.5 : 0) * s.day * dry(s) * (1 - s.fog) },
  { word: 'swallows', every: 2.5, rest: 300, quiet: 50, fits: (s) => s.day * Math.max(s.year.warm, 0.7 * s.year.bloom) * s.clouds * (1 - s.rain) * (1 - s.snow) },
  { word: 'starlings', every: 5, rest: 1300, quiet: 90, fits: (s) => s.dusk * Math.max(s.year.leaves, 0.6 * s.year.cold) * dry(s) * open(s) * (1 - s.fog) },
  { word: 'bats', every: 2, rest: 200, quiet: 50, fits: (s) => Math.max(s.dusk, 0.25 * s.night) * (1 - s.year.cold) * dry(s) * (s.place === 'city' || s.place === 'forest' || s.place === 'heights' ? 1 : 0.6) },
  { word: 'owl', every: 14, rest: 900, quiet: 60, fits: (s) => s.night * dry(s) * (s.place === 'forest' ? 1 : s.place === 'water' ? 0.2 : 0.4) },
  { word: 'perch', every: 7, rest: 400, quiet: 40, fits: (s) => (s.ledge ? 1 : 0) * Math.max(s.day, 0.35 * s.night) * dry(s) * (1 - 0.5 * s.fog) },
  { word: 'fireball', every: 40, rest: 1200, quiet: 60, fits: (s) => s.night * s.clear },
  { word: 'shower', every: 1.5, rest: 700, quiet: 0, fits: (s) => s.night * s.clear * s.shower },
  { word: 'fireflies', every: 3, rest: 420, quiet: 30, fits: (s) => s.night * s.year.warm * dry(s) * (s.place === 'open' || s.place === 'water' || s.place === 'forest' ? 1 : s.place === 'road' ? 0.5 : 0.1) },
  { word: 'moths', every: 5, rest: 420, quiet: 30, fits: (s) => (s.ledge ? 1 : 0) * s.night * s.year.warm * dry(s) },
  { word: 'aurora', every: 22, rest: 1500, quiet: 60, fits: (s) => s.night * s.clear * s.year.cold * (1 - 0.7 * s.moon) * (s.north ? 1 : 0.12) },
  { word: 'leaves', every: 2.2, rest: 100, quiet: 30, fits: (s) => s.year.leaves * (1 - s.snow) * (s.place === 'forest' ? 1.6 : s.place === 'water' || s.place === 'heights' ? 0.3 : 0.7) },
  { word: 'petals', every: 4, rest: 200, quiet: 30, fits: (s) => s.year.bloom * s.day * dry(s) * (s.place === 'forest' || s.place === 'open' || s.place === 'road' ? 1 : 0.3) },
  { word: 'seeds', every: 5, rest: 240, quiet: 30, fits: (s) => s.year.warm * s.day * dry(s) * (s.place === 'open' || s.place === 'road' ? 1 : 0.3) },
  { word: 'dust', every: 5, rest: 200, quiet: 30, fits: (s) => Math.max(s.year.warm, 0.4 * s.year.bloom) * s.day * s.clear * dry(s) },
  { word: 'web', every: 6, rest: 1400, quiet: 20, fits: (s) => (s.ledge ? 1 : 0) * s.dawn * Math.max(s.year.leaves, 0.5 * s.year.warm) * dry(s) },
  { word: 'star', every: 5, rest: 1300, quiet: 60, fits: (s) => Math.max(s.dusk, 0.8 * s.dawn) * s.clear },
  { word: 'dragon', every: 60, rest: 5000, quiet: 120, fits: (s) => (s.dragon ? s.night * s.clear * s.moon : 0) },
  { word: 'ship', every: 25, rest: 5000, quiet: 120, fits: (s) => (s.coast ? Math.max(s.dusk, 0.5 * s.night) * s.clear : 0) },
  { word: 'fireworks', every: 25, rest: 5000, quiet: 120, fits: (s) => (s.shire ? s.night * s.year.warm * dry(s) * (1 - s.fog) : 0) },
  { word: 'shadow', every: 40, rest: 5000, quiet: 120, fits: (s) => (s.shadow ? s.night * s.clear : 0) },
];

/** Shooting stars: seconds between two, as the web's sky has them. */
const SHOOT: readonly [number, number] = [9, 27];
/** After coming outdoors (or the start) nothing comes for so long, s. */
const SETTLE = 12;
const LOOK_S = 1;

export class Plan {
  /** What comes in this step: read by the passes in their `step`. */
  readonly due = new Set<LifeWord>();
  private readonly asked: LifeWord[] = [];
  private readonly last = new Map<LifeWord, number>();
  private t = 0;
  private quiet = SETTLE;
  private shootIn = 5;
  private looked = 0;

  constructor(private readonly rand: () => number = () => Math.random()) {}

  /** Comes with the next step, whatever the weather. */
  ask(w: LifeWord): void {
    this.asked.push(w);
  }

  step(dt: number, see: () => Seen): void {
    this.due.clear();
    this.t += dt;
    for (const w of this.asked.splice(0)) this.come(w);
    this.quiet -= dt;
    this.shootIn -= dt;
    this.looked += dt;
    if (this.looked < LOOK_S && this.shootIn > 0) return;
    const took = this.looked;
    this.looked = 0;
    const s = see();
    if (s.out < 0.5) {
      this.quiet = Math.max(this.quiet, SETTLE);
      return;
    }
    if (this.shootIn <= 0) {
      this.shootIn = SHOOT[0] + (SHOOT[1] - SHOOT[0]) * this.rand();
      if (s.night * s.clear > 0.3) this.due.add('shoot');
    }
    if (this.quiet > 0) return;
    // One at the most: the first of them that is lucky, from a place in the list that changes.
    const from = Math.floor(this.rand() * THINGS.length);
    for (let i = 0; i < THINGS.length; i++) {
      const x = THINGS[(from + i) % THINGS.length]!;
      if (this.t - (this.last.get(x.word) ?? -Infinity) < x.rest) continue;
      const k = x.fits(s);
      if (k < 0.02 || this.rand() >= (k * took) / (60 * x.every)) continue;
      this.come(x.word);
      this.quiet = x.quiet * (0.7 + 0.8 * this.rand());
      return;
    }
  }
  private come(w: LifeWord): void {
    this.due.add(w);
    this.last.set(w, this.t);
  }
}
