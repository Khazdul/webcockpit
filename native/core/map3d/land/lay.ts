// What lies on a cell beside its terrain, by the room's own words: marsh, and what is tilled. The
// painting of the ground reads it from the cells' fourth byte (bake.ts), and what
// grows there goes by it (grow.ts).

import { landOf } from '../atlas';
import { type Ground, LANDS } from '../atlas-lands';
import type { Slow } from '../slow';
import { BUILDING, OUTSIDE, T, type World, isWet } from '../world';
import { chance } from './grow';

/** (Three bits; ALONG: the rows go north and south.) */
export const LAY = { NONE: 0, MARSH: 1, PLOUGHED: 2, WHEAT: 3, ROWS: 4, VINES: 5, ORCHARD: 6, ALONG: 8 } as const;
export const tilled = (lay: number): number => ((lay & 7) > LAY.MARSH ? lay & 7 : 0);
/** Rows a room. */
export const ROWS = 3;

const MARSH = /\b(marsh\w*|swamp\w*|bogs?|boggy|mires?|fens?|quagmire|wetlands?|cattails?|sedges|reeds?|reedy)\b/i;
/** In a land of marshes shallow water is marsh, but for what runs. */
const RUNS = /\b(rivers?|streams?|brooks?|fords?|creeks?|tributary|riverbank|riverside|banks?|rapids|falls?|lake|shores?)\b/i;
/** Words of a shore where reeds stand. */
export const REEDS = /\b(reeds?|rushes|cattails?|bulrush\w*|sedges?)\b/i;

/** What parts two rooms of open ground with no way between, as each land has it: a hedge, a bank of turf (both dusk/yards.ts), tall grass, or some bushes. */
export type Edge = 'hedge' | 'bank' | 'grass' | 'bushes';
const EDGES: Partial<Record<Ground, Edge>> = { farmland: 'hedge', downs: 'bank', heath: 'bank', stony: 'bank', prairie: 'grass', 'dry grass': 'grass', marsh: 'grass', sand: 'grass' };
export const edgeOf = (o: World, r: number): Edge => EDGES[landOf(o.atlas, r).ground] ?? 'bushes';

/** What is grown there. Most that the map calls a field is grass: only these are tilled. */
const CROPS: readonly (readonly [RegExp, number])[] = [
  [/\bvine(s|yards?)\b/i, LAY.VINES],
  [/\borchards?\b/i, LAY.ORCHARD],
  [/\b(wheat|barley|rye|corn|cornfields?|grain|hay|golden fields?)\b/i, LAY.WHEAT],
  [/\b(plough\w*|plow\w*|furrow\w*|tilled)\b/i, LAY.PLOUGHED],
  [/\b(vegetables?|turnips?|beans?|cabbages?|potato\w*|carrots?|pipe-?weed|hops)\b/i, LAY.ROWS],
];
/** Tilled, it does not say with what. */
const FARMED = /\b(cultivated|crops?|farm(s|land|lands|ed)?|well-(tended|farmed) fields?|fertile fields?)\b/i;
const WILD = /\b(abandoned|overgrown|ruin(s|ed)?|barren|burnt|uncultivated|wild|poorly|old|former|desolate|forsaken|path|trail|road|track|lane|way|edge|house|farmhouse|yard|courtyard|gate|entrance|before|outside|front|felled|destroyed|forgotten|salted|drought-\w+|near|by|behind|among|through|below|overlooking|beside|pasture|high hay)\b/i; // (The High Hay is Buckland's hedge.)
const FARMHOUSE = /\b(farm\w*|barn|mill|granary)\b/i;

/** The fields, into `by`; those that hang together are one, with one crop and its rows one way. */
function* fields(o: World, by: Uint8Array): Slow {
  const { map, atlas } = o;
  const at = (x: number, y: number): number => o.room[(y - o.y0) * o.w + x - o.x0] ?? -1;
  const open = (r: number): boolean => map.z[r] === 0 && o.inside[r] === OUTSIDE && !by[r];
  const plain = (r: number): boolean => open(r) && map.terrain[r] === T.FIELD;
  /** Where vines and fruit trees may stand too. */
  const PLANTED: readonly number[] = [T.FOREST, T.BRUSH, T.HILLS];
  const crop = new Uint8Array(map.roomCount);
  const ANY = 7;
  for (let r = 0; r < map.roomCount; r++) {
    if (r % 1024 === 0) yield;
    if (!open(r) || WILD.test(map.names[r]!)) continue;
    const said = CROPS.find(([re]) => re.test(map.names[r]!))?.[1] ?? 0;
    if (plain(r)) crop[r] = said || (FARMED.test(map.names[r]!) ? ANY : 0);
    else if ((said === LAY.VINES || said === LAY.ORCHARD) && PLANTED.includes(map.terrain[r]!)) crop[r] = said;
  }
  // About a farm in a farmed land there are fields, whatever the map calls the grass.
  for (let r = 0; r < map.roomCount; r++) {
    if (r % 2048 === 0) yield;
    if (map.z[r] !== 0 || o.inside[r] !== BUILDING || !FARMHOUSE.test(map.names[r]!) || LANDS[atlas.land[r]!]!.ground !== 'farmland') continue;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const [x, y] = [map.x[r]! + i, map.y[r]! + j];
      const q = at(x, y);
      if (q >= 0 && plain(q) && !crop[q] && !WILD.test(map.names[q]!) && chance(x >> 1, y >> 1, 220) < 0.45) crop[q] = ANY;
    }
  }
  for (let r = 0; r < map.roomCount; r++) {
    if (r % 2048 === 0) yield;
    if (!crop[r] || by[r]) continue;
    const kind = crop[r]!;
    const all = [r];
    const seen = new Set(all);
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const q of all) {
      const [x, y] = [map.x[q]!, map.y[q]!];
      [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const to = at(x + i, y + j);
        if (to >= 0 && crop[to] === kind && !seen.has(to)) (seen.add(to), all.push(to));
      }
    }
    const v = chance(x0, y0, 221);
    const what = kind === ANY ? (v < 0.4 ? LAY.PLOUGHED : v < 0.72 ? LAY.WHEAT : LAY.ROWS) : kind;
    const along = y1 - y0 > x1 - x0 || (y1 - y0 === x1 - x0 && chance(x0, y0, 222) < 0.5) ? LAY.ALONG : 0;
    for (const q of all) by[q] = what | along;
  }
}

/** Is that room under the sky a marsh? */
export function marshAt(o: World, r: number): boolean {
  const [t, name] = [o.map.terrain[r]!, o.map.names[r]!];
  if (o.map.z[r] !== 0 || o.inside[r] !== OUTSIDE || (t !== T.SHALLOW && t !== T.FIELD)) return false;
  return MARSH.test(name) ? !/stream|river\b/i.test(name) || t === T.SHALLOW : t === T.SHALLOW && LANDS[o.atlas.land[r]!]!.ground === 'marsh' && !RUNS.test(name);
}

/** By cell of the grid: LAY. A cell without a room is as the room that is next to it. */
export function* layOf(o: World): Slow<Uint8Array> {
  const { map, atlas } = o;
  const by = new Uint8Array(map.roomCount);
  const pools: number[] = [];
  for (let r = 0; r < map.roomCount; r++) {
    if (r % 2048 === 0) yield;
    if (marshAt(o, r)) by[r] = LAY.MARSH;
  }
  // (Shallow water with a stream's name and marsh about it, and no other water beside: a pool of that marsh.)
  for (let r = 0; r < map.roomCount; r++) {
    if (r % 2048 === 0) yield;
    if (map.z[r] !== 0 || map.terrain[r] !== T.SHALLOW || by[r] || o.inside[r] !== OUTSIDE) continue;
    const c = (map.y[r]! - o.y0) * o.w + map.x[r]! - o.x0;
    const beside = [o.w, -o.w, 1, -1].map((s) => o.room[c + s] ?? -1);
    if (beside.filter((q) => by[Math.max(q, 0)] === LAY.MARSH && q >= 0).length > 1 && !beside.some((q, i) => (q >= 0 ? isWet(map.terrain[q]!) && by[q] !== LAY.MARSH : isWet(o.kind[c + [o.w, -o.w, 1, -1][i]!] ?? 0)))) pools.push(r);
  }
  for (const r of pools) by[r] = LAY.MARSH;
  yield* fields(o, by);
  const lay = new Uint8Array(o.w * o.h);
  for (let c = 0; c < lay.length; c++) {
    if (c % 65536 === 0) yield;
    const r = o.room[c]!;
    if (r >= 0) lay[c] = by[r]!;
    else if (o.dist[c]! < 3 && isWet(o.kind[c]!) && atlas.near[c]! >= 0) lay[c] = by[atlas.near[c]!]!;
  }
  return lay;
}
