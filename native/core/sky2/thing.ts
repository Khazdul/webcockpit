// A thing that comes by itself now and then, and what decides whether it fits.
// Which there are: things-sky.ts (with the weather), life/things.ts (with life).

import type { PlaceKind } from '../place';
import type { Year } from './world';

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
  eagles: boolean;
  /** The sea is near; an evil land; one where spiders are at home (world.ts). */
  coast: boolean;
  evil: boolean;
  webs: boolean;
  /** A pane has an edge with nothing written over it. */
  ledge: boolean;
}

export interface Thing {
  word: string;
  /** Minutes between two of them, on the average, where all of it is right. */
  every: number;
  /** Seconds before it may come again, and the quiet after it, s. */
  rest: number;
  quiet: number;
  fits(s: Seen): number;
}
export const dry = (s: Seen): number => (1 - s.rain) * (1 - s.snow);
