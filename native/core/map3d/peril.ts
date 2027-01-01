// Rooms in the rock that kill, told by their own words: one falls, burns,
// drowns or is crushed there. And the bridges over such a drop. Pure.

import { LOAD_FLAGS, type MapData } from '../../../src/map/model';
import { flat, tells } from './told';

/** What waits there. FALLEN: the rock itself has come down. */
export const PERIL = { FALLEN: 0, DEPTH: 1, LAVA: 2, WATER: 3 } as const;
const DEATH = 1 << LOAD_FLAGS.indexOf('deathtrap');

const FIRE = /\b(lava|molten|magma|lake of fire|scalding steam|fiery)\b/i;
const FLOOD = /\b(waterfall|geyser|maelstrom|primordial vent|deadly mud)\b/i;
const FALLEN = /\b(has|have) collapsed\b/i;
const SPANS = /\bbridge\b|\bplatform (over|above)\b/i;
const GAPES = /\b(chasm|abyss|bottomless|large and deep pit)\b/i;

const TELLS = { FIRE: 1, FALLEN: 2, GAPES: 4 } as const;
const said = tells('peril', (d) => (FIRE.test(flat(d)) ? TELLS.FIRE : 0) | (FALLEN.test(flat(d)) ? TELLS.FALLEN : 0) | (GAPES.test(flat(d)) ? TELLS.GAPES : 0));
/** What a room is, wherever it lies: a PERIL, or -1. (A pool of lava one can wade out of is one too.) */
export function perilOf(map: MapData, r: number): number {
  const name = map.names[r]!;
  if (/\bpool of lava\b/i.test(name)) return PERIL.LAVA;
  if (!(map.loadFlags[r]! & DEATH)) return -1;
  const is = said(map, r);
  return FIRE.test(name) || is & TELLS.FIRE ? PERIL.LAVA : FLOOD.test(name) ? PERIL.WATER : is & TELLS.FALLEN ? PERIL.FALLEN : PERIL.DEPTH;
}
/** What a bridge in the rock goes over, by its words, or -1. */
export function spanOver(map: MapData, r: number): number {
  if (!SPANS.test(map.names[r]!)) return -1;
  const is = said(map, r);
  if (!(is & TELLS.GAPES)) return -1;
  return is & TELLS.FIRE ? PERIL.LAVA : PERIL.DEPTH;
}
