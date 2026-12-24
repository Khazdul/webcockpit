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
  // small things
  snail: 'a snail on the iron', beetle: 'a ladybird', butterfly: 'a butterfly that rests', dragonfly: 'a dragonfly by water', mouse: 'a mouse indoors', roost: 'a bat that hangs in a cave',
  eyes: 'eyes in the dark', rings: 'smoke rings', feather: 'a feather', fires: 'fires on a far hill', twin: 'two shooting stars', drip: 'drops that run down the iron', gleam: 'a light round the irons',
  // wonders
  dragon: 'a dragon before the moon', fireworks: "the Old Took's fireworks", star: 'the evening star', shadow: 'a shadow over the stars',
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
  dragon: boolean;
  shire: boolean;
  shadow: boolean;
  eagles: boolean;
  swans: boolean;
  /** Tonight is a night of falling stars. */
  shower: number;
  /** A pane has an edge to sit on, with nothing written over it: for a bird; for something small. */
  ledge: boolean;
  seat: boolean;
  /** An upright iron with room beside it. */
  wall: boolean;
  /** It has rained on the character lately. */
  wet: number;
  /** How long no text has come: 1 after two minutes. */
  still: number;
  /** A hearth, a hobbit's hole. */
  cosy: number;
}

interface Thing {
  word: LifeWord;
  /** Minutes between two of them, on the average, where all of it is right. */
  every: number;
  /** Seconds before it may come again, and the quiet after it, s. */
  rest: number;
  quiet: number;
  /** Under a roof, and only there. */
  inside?: true;
  fits(s: Seen): number;
}
const dry = (s: Seen): number => (1 - s.rain) * (1 - s.snow);
/** The shy ones: more often when it is quiet. */
const shy = (s: Seen): number => 0.6 + 0.8 * s.still;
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
  { word: 'perch', every: 5, rest: 300, quiet: 40, fits: (s) => (s.ledge ? 1 : 0) * shy(s) * Math.max(s.day, 0.35 * s.night) * dry(s) * (1 - 0.5 * s.fog) },
  { word: 'snail', every: 4, rest: 700, quiet: 40, fits: (s) => (s.wall ? 1 : 0) * Math.max(s.wet, 0.7 * s.dawn, 0.5 * s.fog) * (1 - s.year.cold) * (1 - s.snow) * shy(s) },
  { word: 'beetle', every: 5, rest: 500, quiet: 40, fits: (s) => (s.seat ? 1 : 0) * s.day * Math.max(s.year.warm, s.year.bloom) * dry(s) * (s.place === 'city' ? 0.5 : 1) * shy(s) },
  { word: 'butterfly', every: 3.5, rest: 400, quiet: 40, fits: (s) => (s.seat ? 1 : 0) * s.day * Math.max(s.year.warm, 0.7 * s.year.bloom) * dry(s) * (1 - 0.7 * s.clouds) * (s.place === 'city' || s.place === 'heights' ? 0.4 : 1) },
  { word: 'dragonfly', every: 2.5, rest: 400, quiet: 40, fits: (s) => (s.seat && s.place === 'water' ? 1 : 0) * s.day * s.year.warm * dry(s) * (1 - 0.5 * s.clouds) },
  { word: 'eyes', every: 6, rest: 700, quiet: 50, fits: (s) => s.night * dry(s) * (1 - s.fog) * (s.place === 'forest' ? 1 : s.place === 'water' ? 0 : 0.5) * shy(s) },
  { word: 'feather', every: 12, rest: 500, quiet: 30, fits: (s) => s.day * dry(s) },
  { word: 'fires', every: 9, rest: 1300, quiet: 60, fits: (s) => s.night * (1 - s.fog) * dry(s) * (s.place === 'heights' ? 1 : s.place === 'open' || s.place === 'road' ? 0.6 : 0) },
  { word: 'twin', every: 12, rest: 900, quiet: 30, fits: (s) => s.night * s.clear },
  { word: 'mouse', every: 4, rest: 400, quiet: 40, inside: true, fits: (s) => (s.seat && s.place === 'building' ? 1 : 0) * shy(s) },
  { word: 'rings', every: 4, rest: 400, quiet: 40, inside: true, fits: (s) => (s.place === 'building' ? s.cosy : 0) },
  { word: 'roost', every: 3, rest: 600, quiet: 60, inside: true, fits: (s) => (s.place === 'cave' ? 1 : 0) * shy(s) },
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
  private inside = false;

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
    if (this.looked < LOOK_S && (this.shootIn > 0 || this.inside)) return;
    const took = this.looked;
    this.looked = 0;
    const s = see();
    const inside = s.out < 0.5;
    if (inside !== this.inside) [this.inside, this.quiet] = [inside, Math.max(this.quiet, SETTLE)];
    if (!inside && this.shootIn <= 0) {
      this.shootIn = SHOOT[0] + (SHOOT[1] - SHOOT[0]) * this.rand();
      if (s.night * s.clear > 0.3) this.due.add('shoot');
    }
    if (this.quiet > 0) return;
    // One at the most: the first of them that is lucky, from a place in the list that changes.
    const from = Math.floor(this.rand() * THINGS.length);
    for (let i = 0; i < THINGS.length; i++) {
      const x = THINGS[(from + i) % THINGS.length]!;
      if (this.t - (this.last.get(x.word) ?? -Infinity) < x.rest) continue;
      if (!!x.inside !== inside) continue;
      const k = x.fits(s);
      if (k < 0.02 || this.rand() >= (k * took) / (60 * x.every)) continue;
      this.come(x.word);
      this.quiet = x.quiet * (0.7 + 0.8 * this.rand());
      return;
    }
  }
  /** Something is there: nothing else comes for so long, s. */
  wait(s: number): void {
    this.quiet = Math.max(this.quiet, s);
  }
  /** Follows from what has just been: comes with this chance, if it has not been here for a while. */
  after(w: LifeWord, chance: number, rest = 300): void {
    if (this.t - (this.last.get(w) ?? -Infinity) > rest && this.rand() < chance) this.ask(w);
  }
  private come(w: LifeWord): void {
    this.due.add(w);
    this.last.set(w, this.t);
  }
}
