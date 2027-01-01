// What the sky itself lets happen now and then, and what can be asked for by
// name: the lights at night, dust in the sun, what hangs on the irons.

import { type Thing, dry } from './thing';

export const SKY_WORDS = {
  shoot: 'a shooting star', fireball: 'a fireball', aurora: 'northern lights', star: 'the evening star',
  dust: 'dust in the sun', drip: 'drops that run down the iron', icicles: 'icicles', thaw: 'all of it dries and melts',
} as const;
export const SKY_THINGS: readonly Thing[] = [
  { word: 'fireball', every: 180, rest: 7200, quiet: 60, fits: (s) => s.night * s.clear },
  { word: 'aurora', every: 30, rest: 2400, quiet: 60, fits: (s) => s.night * s.clear * s.year.cold * (1 - 0.7 * s.moon) * (s.north ? 1 : 0.12) },
  { word: 'dust', every: 5, rest: 200, quiet: 30, fits: (s) => Math.max(s.year.warm, 0.4 * s.year.bloom) * s.day * s.clear * dry(s) },
  { word: 'star', every: 5, rest: 1300, quiet: 60, fits: (s) => Math.max(s.dusk, 0.8 * s.dawn) * s.clear },
];
/** Shooting stars go by a clock of their own: seconds between two. (A night of the game is some ten minutes: one or two in it.) */
export const SHOOT: readonly [number, number] = [240, 660];
