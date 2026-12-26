// How calmly the flat map draws its connections: where many meet (the Old
// Forest, the mazes) they are thin and faint, so that the rooms are seen under
// them; everywhere else they are as MMapper has them. Pure.

import { DIR_COUNT, DOOR_FLAG, type MapData } from '../../../src/map/model';
import type { ConnectionShare } from '../../../src/map/render/connections';
import { VIOLET, isNamed } from './marks';

/** Rooms of line in a room's square (as an average of those around) that are nothing out of the common: nine rooms of ten have less. */
const COMMON = 0.45;
/** So much of a long line is drawn clearly from either end (connections.ts). */
const CLEAR = 1.5;

/** Rooms of line over each room, itself and those around it; only rooms with some. */
export function crowds(map: MapData): Float32Array {
  const cells = new Map<number, number>();
  const key = (x: number, y: number, z: number): number => ((z + 64) * 16384 + y + 8192) * 16384 + x + 8192;
  for (let r = 0; r < map.roomCount; r++) {
    for (let k = map.outStart[r * DIR_COUNT]!; k < map.outStart[(r + 1) * DIR_COUNT]!; k++) {
      const q = map.outTo[k]!;
      const [x, y, z] = [map.x[r]!, map.y[r]!, map.z[r]!];
      const [dx, dy] = [map.x[q]! - x, map.y[q]! - y];
      const long = Math.hypot(dx, dy);
      if (map.z[q] !== z || long <= 1) continue;
      // (Its half that lies by this room; the other is counted from there, or not at all when it leads one way.)
      const n = Math.max(2, Math.ceil(Math.min(CLEAR, long / 2) * 4));
      const reach = Math.min(CLEAR, long / 2);
      for (let i = 0; i < n; i++) {
        const t = ((i + 0.5) / n) * (reach / long);
        const c = key(Math.floor(x + 0.5 + dx * t), Math.floor(y + 0.5 + dy * t), z);
        cells.set(c, (cells.get(c) ?? 0) + reach / n);
      }
    }
  }
  const out = new Float32Array(map.roomCount);
  for (let r = 0; r < map.roomCount; r++) {
    let sum = 0;
    let all = 0;
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const w = i || j ? 0.5 : 1;
        sum += w * (cells.get(key(map.x[r]! + i, map.y[r]! + j, map.z[r]!)) ?? 0);
        all += w;
      }
    }
    out[r] = sum / all;
  }
  return out;
}

/** How much of a connection is drawn when so much lies around it. */
export function calm(much: number): { alpha: number; middle: number; wide: number } {
  const over = Math.max(0, much / COMMON - 1);
  return { alpha: Math.max(0.24, 1 / (1 + 0.7 * over)), middle: 0, wide: Math.max(0.5, 1 / (1 + 0.35 * over)) };
}

const NONE = { alpha: 0, middle: 0 };
const SECRET = { color: [...VIOLET, 1] as const };
const FAINT = { color: [0.87, 0.78, 0.98, 1] as const };
/** Whether a hidden door lies on the way between two rooms, from either side: 2, one with a name. */
export function secrets(map: MapData): (a: number, b: number) => 0 | 1 | 2 {
  const pairs = new Map<number, 1 | 2>();
  for (const slot of map.doorFlags.keys()) {
    if (!(map.doorFlags[slot]! & DOOR_FLAG.HIDDEN)) continue;
    const r = Math.floor(slot / DIR_COUNT);
    for (let k = map.outStart[slot]!; k < map.outStart[slot + 1]!; k++) {
      const pair = Math.min(r, map.outTo[k]!) * map.roomCount + Math.max(r, map.outTo[k]!);
      if (pairs.get(pair) !== 2) pairs.set(pair, isNamed(map, slot) ? 2 : 1);
    }
  }
  return (a, b) => pairs.get(Math.min(a, b) * map.roomCount + Math.max(a, b)) ?? 0;
}
/** How each connection looks: calm in a crowd, and violet where the way is hidden. `much`: how much more of one is drawn just now, over what lies there already. */
export function dressed(map: MapData): { all: ConnectionShare; of(much: ConnectionShare): ConnectionShare } {
  const crowd = crowds(map);
  const secret = secrets(map);
  // To another layer: only its ends are clearly drawn, and lie there like marks of their own. An arrow at the room says that a way goes on (marks.ts `waysOf`), or its stairs.
  const off = (a: number, b: number): boolean => map.z[a] !== map.z[b];
  const dress = <T extends object>(a: number, b: number, how: T): T => {
    const s = secret(a, b);
    return s ? { ...how, ...(s === 2 ? SECRET : FAINT) } : how;
  };
  return {
    all: (a, b) => (off(a, b) ? NONE : dress(a, b, calm(Math.max(crowd[a]!, crowd[b]!)))),
    of: (much) => (a, b) => {
      const how = much(a, b);
      return off(a, b) && how.middle <= 0 ? NONE : dress(a, b, how);
    },
  };
}
