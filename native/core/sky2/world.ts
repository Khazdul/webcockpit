// Where and when it is in Middle-earth, for the living things of the sky:
// the area and the room's name from GMCP, the season from MUME's calendar
// (src/gmcp/clock.ts). Pure.

import { DAY_S, MONTH_S, SEED_EPOCH, YEAR_S } from '../../../src/gmcp/clock';
import { sst } from '../../../src/weather/worker/env';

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
  /** Spring: the first swallows. */
  bloom: number;
  /** The warm months. */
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
// (The areas are MUME's own names, as the bundled map has them; the rest are rooms. "Sea of Grass" is no sea, and the road to a haven is not there yet.)
const COAST = /(?<!Road to (the )?)Grey Havens|Valinor|Mithlond|Forlond|Harlond|(Gulf of|River) Lhun|Lhun Street|(above the|Shallow) Gulf|Belfalas|Eldamar|Alqualonde|Avallone|Eldalie|Shadowmere|Eressea|Coastal Path|\bSeashore\b|\bthe Sea\b(?! of)/i;
/** Lands where no songbird stays: bats and crows. */
const EVIL = /Southern Mirkwood|Dol Guldur|Morgundul|Emyn-nu-Fuin|Trail of Shadows|Tenebrous|Goblin|\bOrcs?\b|\bOrkish (?!Roleplaying)|Troll Warrens|Troll Burrow|Barrow-?.?downs|Field of Barrows|Angmar|Burning Stakes|Black Throne|Blighted|Mordor|Morgul|Ungol|Dead Marshes|Necromancer/i;
/** Where spiders are at home; dark woods all of them. (The Old Forest Road is Mirkwood's.) */
const WEBS = /Mirkwood|Dol Guldur|Emyn-nu-Fuin|Old Forest|Ungol|\bSpiders?\b|\b(Cob)?web(s|bed)?\b/i;
/** Kept lands, with gardens and small birds. */
const KIND = /the Shire|Hobbiton|Buckland|Rivendell|Imladris|\bLorien\b|Lothl[oó]rien|Caras Galadhon|Golden (Wood|Forest)|Mallorn/i;
/** Wet lands, where the geese rest. */
const MARSH = /Midgewater|Swanfleet|Gladden|\bMarsh(es)?\b|\bFens?\b/i;
const EAGLES = /Misty Mountains|Goblin|Northern Anduin|Redhorn|Eyrie|Eagle/i;
export type Region = 'north' | 'coast' | 'eagles' | 'evil' | 'webs' | 'kind' | 'marsh';
const REGIONS: Readonly<Record<Region, RegExp>> = { north: NORTH, coast: COAST, eagles: EAGLES, evil: EVIL, webs: WEBS, kind: KIND, marsh: MARSH };
/** Many of MUME's rooms name no area: their own name tells often enough. */
export const within = (w: Readonly<World>, r: Region): boolean => REGIONS[r].test(w.area) || REGIONS[r].test(w.name);
