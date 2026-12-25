// What lies on a cell beside its terrain, by the room's own words: marsh. The
// painting of the ground reads it from the cells' fourth byte (bake.ts), and what
// grows there goes by it (grow.ts).

import { LANDS } from '../atlas-lands';
import type { Slow } from '../slow';
import { OUTSIDE, T, type World, isWet } from '../world';

export const LAY = { NONE: 0, MARSH: 1 } as const;

const MARSH = /\b(marsh\w*|swamp\w*|bogs?|boggy|mires?|fens?|quagmire|wetlands?|cattails?|sedges|reeds?|reedy)\b/i;
/** In a land of marshes shallow water is marsh, but for what runs. */
const RUNS = /\b(rivers?|streams?|brooks?|fords?|creeks?|tributary|riverbank|riverside|banks?|rapids|falls?|lake|shores?)\b/i;
/** Words of a shore where reeds stand. */
export const REEDS = /\b(reeds?|rushes|cattails?|bulrush\w*|sedges?)\b/i;

/** By cell of the grid: LAY. A cell without a room is as the room that is next to it. */
export function* layOf(o: World): Slow<Uint8Array> {
  const { map, atlas } = o;
  const by = new Uint8Array(map.roomCount);
  for (let r = 0; r < map.roomCount; r++) {
    if (r % 2048 === 0) yield;
    if (map.z[r] !== 0 || o.inside[r] !== OUTSIDE) continue;
    const t = map.terrain[r]!;
    const name = map.names[r]!;
    if (t !== T.SHALLOW && t !== T.FIELD) continue;
    if (MARSH.test(name) ? !/stream|river\b/i.test(name) || t === T.SHALLOW : t === T.SHALLOW && LANDS[atlas.land[r]!]!.ground === 'marsh' && !RUNS.test(name)) by[r] = LAY.MARSH;
  }
  const lay = new Uint8Array(o.w * o.h);
  for (let c = 0; c < lay.length; c++) {
    if (c % 65536 === 0) yield;
    const r = o.room[c]!;
    if (r >= 0) lay[c] = by[r]!;
    else if (o.dist[c]! < 3 && isWet(o.kind[c]!) && atlas.near[c]! >= 0) lay[c] = by[atlas.near[c]!]!;
  }
  return lay;
}
