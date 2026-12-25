// Where the map says that a road goes on though the ground is another: trails
// through the wild, streets, a pass. By the exits, from room to room. And what
// an exit does to who goes there, and where a river takes one. Pure.

import { DIR_COUNT, EXIT_FLAG } from '../../../../src/map/model';
import { NEXT, SIDE, T, type World } from '../world';

const KEPT = new WeakMap<World, Uint8Array>();
/** Of every room the sides its trail goes to (1 north, 2 south, 4 east, 8 west), said by either of the two rooms; 0 where the ground is a road's own. */
export function trailsOf(o: World): Uint8Array {
  let out = KEPT.get(o);
  if (out) return out;
  const { map } = o;
  KEPT.set(o, (out = new Uint8Array(map.roomCount)));
  for (let r = 0; r < out.length; r++) for (let d = 0; d < 4; d++) {
    if (!(map.exitFlags[r * DIR_COUNT + d]! & EXIT_FLAG.ROAD)) continue;
    const s = o.side[r * 4 + d]!;
    if ((s & 7) === SIDE.WALL) continue;
    if (map.terrain[r] !== T.ROAD) out[r]! |= 1 << d;
    if (!(s & NEXT)) continue;
    const to = map.outTo[map.outStart[r * DIR_COUNT + d]!]!;
    if (map.terrain[to] !== T.ROAD && (o.side[to * 4 + (d ^ 1)]! & 7) !== SIDE.WALL) out[to]! |= 1 << (d ^ 1);
  }
  return out;
}
/** How far a place in a room (0..1, y to the north) is from its trail; far where there is none. */
export function offTrail(way: number, x: number, y: number): number {
  let far = 9;
  for (let d = 0; d < 4; d++) {
    if (!(way >> d & 1)) continue;
    const [u, v] = [[0, 1], [0, -1], [1, 0], [-1, 0]][d] as [number, number];
    const [a, b] = [x - 0.5, y - 0.5];
    const t = Math.min(0.5, Math.max(0, a * u + b * v));
    far = Math.min(far, Math.hypot(a - t * u, b - t * v));
  }
  return far;
}

/** An exit that hurts, drops one or lets nobody flee: up and down it is told by the stairs' ink. (On the map of 2026 the last is one exit only, and goes up.) */
export const DIRE = EXIT_FLAG.NO_FLEE | EXIT_FLAG.DAMAGE | EXIT_FLAG.FALL;
/** What an exit does; CURRENT may be added to any. */
export const ACT = { CLIMB: 1, FALL: 2, HARM: 3, ODD: 4, CURRENT: 8 } as const;
/** What the way out of a room to a side (0 north, 1 south, 2 east, 3 west) does (ACT), 0: nothing of note. */
export function actOf(o: World, r: number, d: number): number {
  const f = o.map.exitFlags[r * DIR_COUNT + d]!;
  if (!(f & EXIT_FLAG.EXIT)) return 0;
  const is = f & EXIT_FLAG.DAMAGE ? ACT.HARM : f & EXIT_FLAG.FALL ? ACT.FALL : f & (EXIT_FLAG.RANDOM | EXIT_FLAG.SPECIAL) ? ACT.ODD : f & EXIT_FLAG.CLIMB ? ACT.CLIMB : 0;
  return is | (f & EXIT_FLAG.FLOW ? ACT.CURRENT : 0);
}
