// Where one gets over the water: bridges, fords and the ferry, as the pen
// draws them, with the river whole beneath. (What is a bridge the Landscape
// says too: ../land/crossing.ts.) Pure.

import { bridgeAt, ferryAt, next } from '../land/crossing';
import { OUTSIDE, type World, isWet } from '../world';

/** What crosses, in four bits: the kind, and whether it goes north and south. */
export const OVER = { wood: 1, stone: 2, ford: 3, ferry: 4, north: 8 } as const;

const FORD = /\bfords?\b/i;
const NOT = /\b(under|near|before|behind|after|by|approaching|(north|south|east|west|end|path|trail|road) (of|to|near)|overlooking|above)\b/i;

/** By room of the ground. */
export function* crossingsOf(o: World): Generator<void, Map<number, number>> {
  const out = new Map<number, number>();
  const { map } = o;
  const wet = (r: number, d: number): boolean => {
    const to = next(o, r, d);
    return to >= 0 && isWet(map.terrain[to]!) && o.inside[to] === OUTSIDE;
  };
  for (let r = 0; r < map.roomCount; r++) {
    if (r % 2048 === 2047) yield;
    if (map.z[r] !== 0) continue;
    const b = bridgeAt(o, r);
    // (Across is where there is more water; both ways alike: east and west.)
    const across = (Number(wet(r, 2)) + Number(wet(r, 3)) > Number(wet(r, 0)) + Number(wet(r, 1)) ? OVER.north : 0);
    if (b) out.set(r, (b.stone ? OVER.stone : OVER.wood) | (b.north ? OVER.north : 0));
    else if (ferryAt(o, r)) out.set(r, OVER.ferry | across);
    else if (o.inside[r] === OUTSIDE && FORD.test(map.names[r]!) && !NOT.test(map.names[r]!) && [0, 1, 2, 3].some((d) => wet(r, d))) out.set(r, OVER.ford | across);
  }
  // What lies between two bridges in a row is one of them.
  for (const [r, is] of [...out]) {
    if ((is & 7) > OVER.stone) continue;
    const d = is & OVER.north ? 0 : 2;
    const to = next(o, r, d);
    if (to >= 0 && !out.has(to) && out.has(next(o, to, d))) {
      const b = bridgeAt(o, to, true);
      if (b && b.north === (d === 0)) out.set(to, is);
    }
  }
  return out;
}
