// What each way out of the room one stands in takes, and whether one gets back: for the arrows round one's own icon (overlay.ts) in the landscape.
// The colour is what it takes, the form what follows; the same signs as on the rooms' edges (land/ink.ts): rungs are a climb, a bar across is
// a side one does not come back by, a ring at its foot says that the way leads to another room than the one beside. Hollow: no mount goes there. Pure.

import { DIR_COUNT, EXIT_FLAG, type MapData, RIDABLE } from '../../../src/map/model';
import { AWAY } from '../../../src/map/view';
import { MARK, PASS, passageOf } from './land/passage';
import { SIDE, T, type World } from './world';

/** Overlay's forms: a plain arrow; or MORE + what it has of these, bits: a bar behind it, rungs, only its outline, a ring. */
export const FORM = { ARROW: 1, MORE: 10 } as const;
export const HAS = { BAR: 1, RUNGS: 2, HOLLOW: 4, RING: 8 } as const;
type Rgb = readonly [number, number, number];
export const TAKES = { walk: [1, 0.86, 0.5], swim: [0.36, 0.74, 1], climb: [0.92, 0.92, 0.89], door: [0.96, 0.5, 0.18], hidden: [0.82, 0.55, 1], stairs: [0.97, 0.93, 0.82] } as const satisfies Record<string, Rgb>;
export interface OwnWay { takes: keyof typeof TAKES; back: boolean; climb: boolean; /** No mount goes there. */ foot?: boolean; /** To another room than the one drawn beside. */ away?: boolean }

const SWUM: ReadonlySet<number> = new Set([T.WATER, T.RAPIDS, T.UNDERWATER]);
/** Side `d` (0..5: N S E W up down) of room `r`; null: no way out there. `hides`: a room that has not been seen, of which nothing is told: there it is as the exit's own flags have it. */
export function ownWay(o: World, r: number, d: number, hides?: (room: number) => boolean): OwnWay | null {
  const { map } = o;
  const k = r * DIR_COUNT + d;
  if (!(map.exitFlags[k]! & EXIT_FLAG.EXIT)) return null;
  const to = [...map.outTo.subarray(map.outStart[k]!, map.outStart[k + 1]!)].filter((q) => !hides?.(q));
  const beside = d < 4 && map.z[r] === 0 ? o.room[(map.y[r]! + [1, -1, 0, 0][d]! - o.y0) * o.w + map.x[r]! + [0, 0, 1, -1][d]! - o.x0] ?? -1 : -1;
  const { pass, own } = passageOf(map, r, d, beside);
  const returns = (q: number): boolean => map.outTo.subarray(map.outStart[q * DIR_COUNT]!, map.outStart[q * DIR_COUNT + 6]!).includes(r);
  // (To the room beside it is as the edge says it; elsewhere any way back will do. At random nobody can say.)
  const back = !to.length || (own & MARK.RANDOM) !== 0 || (to.includes(beside) ? pass === PASS.OPEN : to.some(returns));
  const flags = map.exitFlags[k]!;
  const climb = (flags & EXIT_FLAG.CLIMB) !== 0;
  const hidden = (own & MARK.HIDDEN) !== 0 || (d < 4 && (o.side[r * 4 + d]! & 7) === SIDE.HIDDEN);
  const takes = hidden ? 'hidden' : flags & EXIT_FLAG.DOOR ? 'door' : to.some((q) => SWUM.has(map.terrain[q]!)) ? 'swim' : climb ? 'climb' : d > 3 ? 'stairs' : 'walk';
  const foot = to.length > 0 && to.every((q) => map.ridable[q] === RIDABLE.NOT_RIDABLE);
  return { takes, back, climb, foot, away: d < 4 && to.length > 0 && !to.includes(beside) && !(own & MARK.RANDOM) };
}
export function formOf(w: OwnWay): number {
  const has = (w.back ? 0 : HAS.BAR) | (w.climb ? HAS.RUNGS : 0) | (w.foot ? HAS.HOLLOW : 0) | (w.away ? HAS.RING : 0);
  return has ? FORM.MORE + has : FORM.ARROW;
}

/** Where the ways out of a room lead that do not go to the room beside: by which side, to which room (of its layer, or for up and down of any). At random nobody can say, and of a room that has not been seen nothing is told. */
export function goalsOf(map: MapData, r: number, hides?: (room: number) => boolean): { d: number; to: number }[] {
  const out: { d: number; to: number }[] = [];
  for (let d = 0; d < 6; d++) {
    const k = r * DIR_COUNT + d;
    if (!(map.exitFlags[k]! & EXIT_FLAG.EXIT) || map.exitFlags[k]! & EXIT_FLAG.RANDOM) continue;
    for (let i = map.outStart[k]!; i < map.outStart[k + 1]!; i++) {
      const to = map.outTo[i]!, [x, y] = [map.x[to]! - map.x[r]!, map.y[to]! - map.y[r]!];
      if (to === r || map.z[to] === AWAY || hides?.(to) || (map.z[to] !== map.z[r] && d < 4)) continue;
      if (d < 4 && x === [0, 0, 1, -1][d] && y === [1, -1, 0, 0][d]) continue;
      if (!out.some((q) => q.to === to)) out.push({ d, to });
    }
  }
  return out;
}
