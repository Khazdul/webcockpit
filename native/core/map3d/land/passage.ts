// What a side of a room is to who stands there: where one can go, and how. Pure, from the map's own exits and where they really lead,
// asked from both sides (what an exit does is as parchment/ways.ts has it: `actOf`): `World.side` says only what the room itself has, so a way that does not come back is lost there.

import { DIR_COUNT, DOOR_FLAG, EXIT_FLAG, LOAD_FLAGS, type MapData } from '../../../../src/map/model';

/** Whether one gets over the edge to the room drawn there: both ways, not at all, only out of this room, only into it. */
export const PASS = { OPEN: 0, SHUT: 1, OUT: 2, IN: 3 } as const;
export type Pass = (typeof PASS)[keyof typeof PASS];
/** What there is about it, bits; of the ways that go over the edge, whichever side says it. AWAY: there is a way out here, but not to the room beside; FROM_AWAY: the room beside has such a one. DEATH: it leads to a room that kills; CURRENT: the water takes one there. */
export const MARK = { CLIMB: 1, DOOR: 2, HIDDEN: 4, FALL: 8, DAMAGE: 16, NO_FLEE: 32, RANDOM: 64, AWAY: 128, FROM_AWAY: 256, SPECIAL: 512, GUARDED: 1024, DEATH: 2048, CURRENT: 4096 } as const;
/** `marks`: of both sides together; `own`, `theirs`: what this room's exit has, and the one that comes from there. */
export interface Passage { pass: Pass; marks: number; own: number; theirs: number }

const TRAP = 1 << LOAD_FLAGS.indexOf('deathtrap');
/** A room that kills who comes there. */
export const deadly = (map: MapData, r: number): boolean => (map.loadFlags[r]! & TRAP) !== 0;
const kills = (map: MapData, r: number, d: number): boolean => {
  for (let k = map.outStart[r * DIR_COUNT + d]!; k < map.outStart[r * DIR_COUNT + d + 1]!; k++) if (deadly(map, map.outTo[k]!)) return true;
  return false;
};
const marksOf = (map: MapData, r: number, d: number): number => {
  const [f, door] = [map.exitFlags[r * DIR_COUNT + d]!, map.doorFlags[r * DIR_COUNT + d]!];
  const has = (flag: number, mark: number): number => (f & flag ? mark : 0);
  return has(EXIT_FLAG.CLIMB, MARK.CLIMB) | (f & EXIT_FLAG.DOOR ? MARK.DOOR | (door & DOOR_FLAG.HIDDEN ? MARK.HIDDEN : 0) : 0) | has(EXIT_FLAG.FALL, MARK.FALL) | has(EXIT_FLAG.DAMAGE, MARK.DAMAGE) | has(EXIT_FLAG.NO_FLEE, MARK.NO_FLEE) | has(EXIT_FLAG.RANDOM, MARK.RANDOM)
    | has(EXIT_FLAG.SPECIAL, MARK.SPECIAL) | has(EXIT_FLAG.GUARDED, MARK.GUARDED) | has(EXIT_FLAG.FLOW, MARK.CURRENT) | (kills(map, r, d) ? MARK.DEATH : 0);
};
const leads = (map: MapData, r: number, d: number, to: number): boolean => {
  for (let k = map.outStart[r * DIR_COUNT + d]!; k < map.outStart[r * DIR_COUNT + d + 1]!; k++) if (map.outTo[k] === to) return true;
  return false;
};
/** Side `d` (0..3: N S E W) of room `r`; `beside`: the room drawn there, or -1. */
export function passageOf(map: MapData, r: number, d: number, beside: number): Passage {
  const exit = (q: number, e: number): boolean => (map.exitFlags[q * DIR_COUNT + e]! & EXIT_FLAG.EXIT) !== 0;
  const back = d ^ 1;
  const out = beside >= 0 && exit(r, d) && leads(map, r, d, beside), in_ = beside >= 0 && exit(beside, back) && leads(map, beside, back, r);
  let own = out ? marksOf(map, r, d) : 0, theirs = in_ ? marksOf(map, beside, back) : 0;
  // (What an exit does it does wherever it leads.)
  if (exit(r, d) && !out) own = MARK.AWAY | marksOf(map, r, d);
  if (beside >= 0 && exit(beside, back) && !in_) theirs = MARK.FROM_AWAY | marksOf(map, beside, back);
  return { pass: out ? (in_ ? PASS.OPEN : PASS.OUT) : in_ ? PASS.IN : PASS.SHUT, marks: own | theirs, own, theirs };
}

/** What is drawn in a room's half of an edge, of all that its own exit has: the first of these that is so. A door, a ring, a current are told beside it. */
export const SIGN = { NONE: 0, DEATH: 1, DAMAGE: 2, FALL: 3, RANDOM: 4, CLIMB: 5, NOTE: 6, /** Somebody stands in the way. */ GUARD: 7 } as const;
const RANKS = [[MARK.DEATH, SIGN.DEATH], [MARK.DAMAGE, SIGN.DAMAGE], [MARK.FALL, SIGN.FALL], [MARK.RANDOM, SIGN.RANDOM], [MARK.CLIMB, SIGN.CLIMB], [MARK.GUARDED, SIGN.GUARD], [MARK.SPECIAL | MARK.NO_FLEE, SIGN.NOTE]] as const;
/** `side`: `Passage.own` or `.theirs`. */
export const signOf = (side: number): number => RANKS.find(([bits]) => side & bits)?.[1] ?? SIGN.NONE;

export type PassageKind = 'open' | 'closed' | 'one way out' | 'one way in' | 'climb' | 'door' | 'hidden door' | 'fall' | 'no flee' | 'guarded' | 'special' | 'random' | 'other';
/** The one word for it, the most telling first. (A climb that goes one way is one way here: `marks` has both.) */
export function kindOf({ pass, marks }: Pick<Passage, 'pass' | 'marks'>): PassageKind {
  if (marks & MARK.RANDOM) return 'random';
  if (pass === PASS.OUT) return 'one way out';
  if (pass === PASS.IN) return 'one way in';
  if (pass === PASS.SHUT) return marks & (MARK.AWAY | MARK.FROM_AWAY) ? 'other' : 'closed';
  if (marks & (MARK.FALL | MARK.DAMAGE | MARK.DEATH)) return 'fall';
  if (marks & MARK.HIDDEN) return 'hidden door';
  if (marks & MARK.DOOR) return 'door';
  if (marks & MARK.CLIMB) return 'climb';
  if (marks & MARK.GUARDED) return 'guarded';
  if (marks & MARK.SPECIAL) return 'special';
  return marks & MARK.NO_FLEE ? 'no flee' : 'open';
}
