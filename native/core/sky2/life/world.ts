// Where and when it is in Middle-earth, for the living things of the sky:
// the area and the room's name from GMCP, the season from MUME's calendar
// (src/gmcp/clock.ts). Pure.

import { DAY_S, MONTH_S, SEED_EPOCH, YEAR_S } from '../../../../src/gmcp/clock';
import { clamp, sst } from '../../../../src/weather/worker/env';

export interface World {
  area: string;
  name: string;
  /** The clock's epoch (`ClockState.epoch`): the seed's is good enough for a season. */
  epoch: number;
  /** A season held fast by `#weather autumn` or a check: the month, 0 (Afteryule) … 12. */
  month?: number;
}
export const NO_WORLD: Readonly<World> = { area: '', name: '', epoch: SEED_EPOCH };

/** The time of year: `m` 0 … 12, `day` of it 0 … 360, how much it is of each thing that comes and goes. */
export interface Year {
  m: number;
  day: number;
  /** The turning leaves, most in Blotmath. */
  leaves: number;
  /** Blossom and seeds on the wind. */
  bloom: number;
  /** The warm nights: fireflies, moths, thistledown. */
  warm: number;
  /** Frost can come. */
  cold: number;
  /** The birds go south or come home. */
  travel: number;
}
/** 0 … 1 … 0 round the year: comes from a to b, goes from c to d (months; c and d may be past 12). */
const span = (m: number, a: number, b: number, c: number, d: number): number => {
  const at = (x: number): number => sst(a, b, x) * (1 - sst(c, d, x));
  return Math.max(at(m), at(m + 12));
};
export function yearOf(w: Readonly<World>, unixMs: number): Year {
  const s = (((unixMs / 1000 - w.epoch) % YEAR_S) + YEAR_S) % YEAR_S;
  const m = w.month ?? s / MONTH_S;
  return {
    m, day: w.month === undefined ? s / DAY_S : w.month * 30,
    leaves: span(m, 8.2, 9.3, 10.7, 11.5), bloom: span(m, 2.8, 3.6, 5, 6), warm: span(m, 4.6, 5.6, 8.2, 9),
    cold: span(m, 10.2, 11.2, 14.2, 15), travel: Math.max(span(m, 2, 2.5, 3.8, 4.4), span(m, 8, 8.6, 10.2, 10.9)),
  };
}

const NORTH = /Ettenmoors|Rivendell|Trollshaws|Northern Anduin|Misty Mountains|Goblin|Blue Mountains|Troll Warrens|Fornost|Annuminas|Forochel|Lhun/i;
const COAST = /Havens|Lhun|Forlond|Harlond|Mithlond|Quay|Blue Mountains/i;
const DRAGON = /Northern Anduin|Misty Mountains|Ettenmoors|Mirkwood|Goblin|Gladden|Beorn|Eagle/i;
const SHIRE = /Shire|Hobbiton|Bywater|Michel|Buckland|Tuck|Bree|Old Forest|Barrow|Took/i;
const SHADOW = /Mirkwood|Dol Guldur|Barrow|Gladden|Central Anduin/i;
const EAGLES = /Misty Mountains|Goblin|Northern Anduin|Redhorn|Eyrie|Eagle/i;
const SWANS = /Swanfleet|Nin-in-Eilph|Havens|Lhun/i;
export type Region = 'north' | 'coast' | 'dragon' | 'shire' | 'shadow' | 'eagles' | 'swans';
const REGIONS: Readonly<Record<Region, RegExp>> = { north: NORTH, coast: COAST, dragon: DRAGON, shire: SHIRE, shadow: SHADOW, eagles: EAGLES, swans: SWANS };
/** Many of MUME's rooms name no area: their own name tells often enough. */
export const within = (w: Readonly<World>, r: Region): boolean => REGIONS[r].test(w.area) || REGIONS[r].test(w.name);

/** The nights of falling stars, by day of the year: three in late summer, two in the depth of winter. How rich they are. */
export function shower(day: number): number {
  const near = (at: number, wide: number): number => clamp(1.25 - Math.abs(day - at) / wide, 0, 1);
  return Math.max(near(221.5, 1.6), 0.85 * near(343, 1.1));
}
