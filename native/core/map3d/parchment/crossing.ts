// Where one gets over the water: bridges, fords and the ferry, as the pen
// draws them, with the river whole beneath. (What is a bridge the Landscape
// says too: ../land/crossing.ts.) Pure.

import { bridgesOf, ferryAt, fordAt, next, ofStone, pierAt, stageAt } from '../land/crossing';
import { OUTSIDE, type World, isWet } from '../world';

/** What crosses, in four bits: the kind, and whether it goes north and south. */
export const OVER = { wood: 1, stone: 2, ford: 3, ferry: 4, north: 8 } as const;

const FORD = /\bfords?\b/i;
const NOT = /\b(under|near|before|behind|after|by|approaching|(north|south|east|west|end|path|trail|road) (of|to|near)|overlooking|above)\b/i;

/** By room of the ground. */
export function* crossingsOf(o: World): Generator<void, Map<number, number>> {
  const out = new Map<number, number>();
  const { map } = o;
  for (const [r, b] of yield* bridgesOf(o)) out.set(r, (ofStone(b.style) ? OVER.stone : OVER.wood) | (b.north ? OVER.north : 0));
  for (let r = 0; r < map.roomCount; r++) {
    if (r % 2048 === 2047) yield;
    if (map.z[r] !== 0 || out.has(r)) continue;
    const wet = [0, 1, 2, 3].map((d) => {
      const to = next(o, r, d);
      return to >= 0 && isWet(map.terrain[to]!) && o.inside[to] === OUTSIDE ? 1 : 0;
    }) as [number, number, number, number];
    // (One that lies in a harbour the map has no water for is a boat all the same.)
    const ferry = ferryAt(o, r);
    if (!wet.includes(1) && !ferry) continue;
    // (Across is where there is more water; both ways alike: east and west.)
    const north = wet[2] + wet[3] > wet[0] + wet[1] ? OVER.north : 0;
    const ford = fordAt(o, r);
    const pier = pierAt(o, r);
    const stage = stageAt(o, r);
    if (stage >= 0) out.set(r, OVER.wood | (stage < 2 ? OVER.north : 0));
    else if (ferry) out.set(r, OVER.ferry | north);
    else if (ford >= 0) out.set(r, OVER.ford | (ford === 1 ? OVER.north : 0));
    else if (o.inside[r] === OUTSIDE && FORD.test(map.names[r]!) && !NOT.test(map.names[r]!)) out.set(r, OVER.ford | north);
    // (A pier goes out from the land.)
    else if (pier && pier !== 'stumps') {
      const land = (d: number): number => (next(o, r, d) >= 0 && !wet[d] ? 1 : 0);
      out.set(r, (pier === 'mole' ? OVER.stone : OVER.wood) | (land(0) + land(1) > land(2) + land(3) ? OVER.north : 0));
    }
  }
  return out;
}
