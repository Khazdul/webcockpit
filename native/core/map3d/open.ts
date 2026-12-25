// Rooms that the map calls indoors and that lie under the sky by their own
// words: a castle's yard, a garden, a glade, the air beside a cliff. No house
// is built on them. Pure.

import { LOAD_FLAGS, type MapData } from '../../../src/map/model';
import { words } from './peril';

const T = { INDOORS: 1, CITY: 2, FIELD: 3, FOREST: 4, HILLS: 5, MOUNTAINS: 6, ROAD: 11, BRUSH: 12 } as const;
const DEATH = 1 << LOAD_FLAGS.indexOf('deathtrap');
/** What each is, by its name; the first that fits. 0: as the land beside it. */
const OPEN: readonly (readonly [RegExp, number])[] = [
  [/\b(courtyard|castle yard|duelling yard|fountain court|terrace)$/i, T.CITY],
  [/\b(garden|garden of (the )?\w+|glade|beach)$/i, T.FIELD], [/^(an? |the )?(\w+ )*dark forest$/i, T.FOREST],
  [/^path (towards|to)\b/i, T.ROAD], [/^(on (the|an?) |an? |the )?([\w,'-]+ )*bridge( over \w+)?$/i, T.ROAD],
  [/^(below|beneath|on) (an?|the) (ledge|cliff)$|^off the\b/i, 0],
];
/** It is only near such a place, or in a house there. */
const NEAR = /\b(under|below the|beside|behind|inside|last bridge|storage|shed)\b/i;
const HOUSED = /\b(humble home|cottage|this (small |large |cosy )?(room|hut|house|chamber|hall)|ceiling|under ?ground|below the surface)\b/i;

/** Is a room of an indoors terrain under the sky; and if so of what terrain it is (0: as what lies round it), else -1. A waterfall is one of its own (land/flow.ts). */
export function openAs(map: MapData, r: number): number {
  if (map.terrain[r] !== T.INDOORS || map.z[r] !== 0) return -1;
  const name = map.names[r]!;
  if (map.loadFlags[r]! & DEATH) return /^(the |a )?(roaring )?waterfall$/i.test(name) ? -1 : 0;
  const is = OPEN.find(([re]) => re.test(name));
  return !is || NEAR.test(name) || HOUSED.test(words(map, r)) ? -1 : is[1];
}
/** Of those that are as the land round them: the commonest of the lands beside. */
export function landBeside(beside: readonly number[]): number {
  const wild = [T.MOUNTAINS, T.HILLS, T.FOREST, T.BRUSH, T.FIELD];
  const n = wild.map((t) => beside.filter((b) => b === t).length);
  const most = Math.max(...n);
  return most ? wild[n.indexOf(most)]! : T.MOUNTAINS;
}
