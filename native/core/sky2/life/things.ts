// What lives in the sky: where and when each belongs and how seldom it is.
// It comes with the switch Life only.

import { type Seen, type Thing, dry } from '../thing';

export const LIFE_WORDS = {
  birds: 'a flock that fits the place and the hour', geese: 'geese in a wedge', crows: 'crows', gulls: 'gulls', swallows: 'swallows before rain', eagle: 'an eagle circling',
  starlings: 'starlings at dusk', bats: 'bats', moths: 'a few night moths', owl: 'an owl', web: "a spider's web",
} as const;
const open = (s: Seen): number => (s.place === 'open' || s.place === 'road' || s.place === 'water' || s.place === 'heights' ? 1 : 0.35);
/** Nothing gentle flies over an evil land. */
const kind = (s: Seen): number => (s.evil ? 0 : 1);
const calm = (s: Seen): number => dry(s) * (1 - s.fog);
export const LIFE_THINGS: readonly Thing[] = [
  // (What it is goes by the land: passes/birds.ts, `usual`.)
  { word: 'birds', every: 2, rest: 90, quiet: 50, fits: (s) => s.day * dry(s) * (1 - 0.8 * s.fog) },
  { word: 'geese', every: 2.5, rest: 900, quiet: 60, fits: (s) => Math.max(s.dawn, 0.5 * s.dusk) * s.year.travel * calm(s) * kind(s) },
  { word: 'gulls', every: 3, rest: 240, quiet: 60, fits: (s) => (s.coast ? 1 : 0) * s.day * dry(s) * (1 - 0.7 * s.fog) },
  { word: 'eagle', every: 5, rest: 600, quiet: 60, fits: (s) => (s.place === 'heights' ? 1 : s.eagles ? 0.5 : 0) * s.day * calm(s) * kind(s) },
  { word: 'swallows', every: 2.5, rest: 300, quiet: 50, fits: (s) => s.day * Math.max(s.year.warm, 0.7 * s.year.bloom) * s.clouds * (1 - s.rain) * (1 - s.snow) * kind(s) },
  { word: 'starlings', every: 5, rest: 1300, quiet: 90, fits: (s) => s.dusk * Math.max(s.year.leaves, 0.6 * s.year.cold) * calm(s) * open(s) * kind(s) },
  // Where geese go by day there are bats and moths at night; in an evil land bats at any hour and season.
  { word: 'bats', every: 2, rest: 200, quiet: 50, fits: (s) => (s.evil ? Math.max(s.dusk, 0.7 * s.night, 0.4 * s.day) : Math.max(s.dusk, 0.35 * s.night) * (1 - s.year.cold) * (s.place === 'city' || s.place === 'forest' || s.place === 'heights' ? 1 : 0.6)) * dry(s) },
  { word: 'moths', every: 3, rest: 260, quiet: 50, fits: (s) => s.night * Math.max(s.year.warm, 0.5 * s.year.bloom) * calm(s) * kind(s) * (s.place === 'heights' || s.place === 'water' ? 0.3 : 1) },
  { word: 'owl', every: 14, rest: 900, quiet: 60, fits: (s) => s.night * dry(s) * (s.place === 'forest' ? 1 : s.place === 'water' ? 0.2 : 0.4) },
  { word: 'web', every: 6, rest: 1400, quiet: 20, fits: (s) => (s.ledge && s.webs ? 1 : 0) * Math.max(s.dawn, 0.4 * s.day) * (1 - 0.6 * s.year.cold) * dry(s) },
];
