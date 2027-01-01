// Places with a map of their own (the owner: Bree, Moria, Rivendell): which
// rooms are in them, in any map file, and the maps that follow from it: that of
// a place alone, its rooms moved to where they lie (areas/known.ts), and
// that of the land without them. Rooms keep their numbers on all of them: those
// that a map does not show lie on a layer nobody sees (AWAY). Pure.
//
// Which rooms: those that the place was made with, by the file's numbers and their
// text, and what has come to them since (recognise.ts). Where too much is unknown
// the place has a plain map, and its rooms are found so: every way between a roof and the sky and every way drawn FAR
// cells or longer is cut. Open rooms that still hang together, over LAND of
// them, are the land. The others hang together by all their ways but those to
// the land; a place is the piece that has one known room of it.
// A piece of another size than the place has is none: then all is one map.

import { DIR_COUNT, INFOMARK_CLASS, INFOMARK_SCALE, INFOMARK_TYPE, type Infomarks, type MapData, roomHash } from '../../../src/map/model';
import { AWAY } from '../../../src/map/view';
import { BREE } from './areas/bree';
import { MORIA } from './areas/moria';
import { marksIn } from './gates';
import type { Place } from './areas/place';
import { RIVENDELL } from './areas/rivendell';
import { type Recognised, recognise } from './recognise';
import { type Slow, whole } from './slow';

export type { Ground, Place } from './areas/place';
export const PLACES: readonly Place[] = [BREE, MORIA, RIVENDELL];

const FAR = 9;
const LAND = 200;

/** A way out of a place: the room inside, the room outside, the direction of it (0..5: N S E W U D), and whether one comes in there too. */
export interface Gate { inside: number; outside: number; dir: number; both: boolean }
export interface Area {
  place: Place;
  rooms: readonly number[];
  gates: readonly Gate[];
  /** Null: its rooms are not those its look was made for. */
  is: Recognised | null;
}
export interface Areas {
  list: readonly Area[];
  /** Of each room its area in `list`, or -1: the land. */
  of: Int8Array;
}

/** The room that `[number, hash]` tells of: that number with that text, else the only one with that text; -1: none. */
export function roomBy(map: MapData, [id, hash]: readonly [number, number]): number {
  const r = map.extId.indexOf(id);
  if (r >= 0 && roomHash(map, r) === hash) return r;
  const same = map.byNameDesc.get(hash);
  return same?.length === 1 ? same[0]! : -1;
}

const roofed = (t: number): boolean => t === 1 || t === 13 || t === 14;

const HAD = new WeakMap<MapData, Areas>();
export const areasOf = (map: MapData): Areas => whole(areasSlowly(map));
export function* areasSlowly(map: MapData, places = PLACES): Slow<Areas> {
  const had = places === PLACES ? HAD.get(map) : undefined;
  if (had) return had;
  const n = map.roomCount;
  const up = new Int32Array(n).map((_, r) => r);
  const top = (r: number): number => {
    while (up[r] !== r) r = up[r] = up[up[r]!]!;
    return r;
  };
  const { x, y, terrain, outStart, outTo } = map;
  const join = function* (may: (a: number, b: number) => boolean): Slow {
    for (let r = 0; r < n; r++) {
      if (r % 8192 === 8191) yield;
      for (let k = outStart[r * DIR_COUNT]!; k < outStart[r * DIR_COUNT + 6]!; k++) if (may(r, outTo[k]!)) up[top(r)] = top(outTo[k]!);
    }
  };
  yield* join((a, b) => roofed(terrain[a]!) === roofed(terrain[b]!) && Math.abs(x[a]! - x[b]!) + Math.abs(y[a]! - y[b]!) < FAR);
  const many = new Int32Array(n);
  for (let r = 0; r < n; r++) many[top(r)]!++;
  const land = new Uint8Array(n);
  for (let r = 0; r < n; r++) if (!roofed(terrain[r]!) && many[top(r)]! > LAND) land[r] = 1;
  yield;
  for (let r = 0; r < n; r++) up[r] = r;
  yield* join((a, b) => !land[a] && !land[b]);
  yield;
  const of = new Int8Array(n).fill(-1);
  const list: Area[] = [];
  for (const place of places) {
    let is: Recognised | null = null;
    try {
      is = yield* recognise(map, place.known, (r) => of[r]! < 0, (r) => land[r] === 1);
    } catch {
      // (Whatever is wrong with a map file: the place is plain, and the map goes on.)
    }
    if (is) {
      const rooms = [...is.at.keys()].sort((a, b) => a - b);
      for (const r of rooms) of[r] = list.length;
      list.push({ place, rooms, gates: [], is });
      yield;
      continue;
    }
    const known = place.inside.map((q) => roomBy(map, q)).find((r) => r >= 0) ?? -1;
    if (known < 0 || land[known] || of[known]! >= 0) continue;
    const rooms: number[] = [];
    for (let r = 0; r < n; r++) if (!land[r] && of[r]! < 0 && top(r) === top(known)) rooms.push(r);
    if (rooms.length * 2 < place.rooms || rooms.length > place.rooms * 2) continue;
    for (const r of rooms) of[r] = list.length;
    list.push({ place, rooms, gates: [], is });
    yield;
  }
  const leads = (a: number, b: number): boolean => {
    for (let k = outStart[a * DIR_COUNT]!; k < outStart[a * DIR_COUNT + 6]!; k++) if (outTo[k] === b) return true;
    return false;
  };
  list.forEach((a, i) => {
    const gates = a.gates as Gate[];
    for (const r of a.rooms) for (let d = 0; d < 6; d++) for (let k = outStart[r * DIR_COUNT + d]!; k < outStart[r * DIR_COUNT + d + 1]!; k++) {
      const to = outTo[k]!;
      if (of[to] !== i && !gates.some((g) => g.inside === r && g.outside === to)) gates.push({ inside: r, outside: to, dir: d, both: leads(to, r) });
    }
  });
  const got = { list, of };
  if (places === PLACES) HAD.set(map, got);
  return got;
}

/** What map this is, when it is not the file's own. */
export interface Part {
  /** The map of the file, all rooms on it. */
  file: MapData;
  areas: Areas;
  /** The place it is of; null: the land without the places. */
  area: Area | null;
  /** 'land', or the place's id. */
  id: string;
}
const PARTS = new WeakMap<MapData, Part>();
export const partOf = (map: MapData): Part | null => PARTS.get(map) ?? null;
/** The place that this is the map of. */
export const placeOf = (map: MapData): Place | null => PARTS.get(map)?.area?.place ?? null;

/** What a place still is where its rooms do not lie as its look was made for (another map file): what is drawn by where things lie is left out, and its land is as anywhere. */
const plain = ({ id, name, inside, rooms, known, named, light }: Place): Place => ({ id, name, inside, rooms, known, ...(named && { named }), ...(light && { light }) });

/** The map of one place; null: of the land without them. */
export function mapOf(map: MapData, areas: Areas, area: Area | null): MapData {
  const mine = area ? areas.list.indexOf(area) : -1;
  const [x, y, z] = [map.x.slice(), map.y.slice(), map.z.slice()];
  for (let r = 0; r < map.roomCount; r++) if (areas.of[r] !== mine) z[r] = AWAY;
  const is = area?.is;
  let { extId } = map;
  if (is) {
    for (const [r, at] of is.at) [x[r], y[r], z[r]] = at;
    extId = map.extId.slice();
    // Its look goes by the numbers it was made with. (Another kind of ground: what the look knows of the room no longer holds.)
    for (const r of is.fresh) extId[r] = 0;
    for (const [r, q] of is.known) extId[r] = map.terrain[r] === q.terrain ? q.number : 0;
  }
  let { bounds, layers } = map;
  if (area) {
    bounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity, count: area.rooms.length };
    layers = new Map();
    for (const r of area.rooms) {
      const l = layers.get(z[r]!) ?? { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, count: 0 };
      layers.set(z[r]!, l);
      l.count++;
      for (const b of [bounds, l]) [b.minX, b.maxX, b.minY, b.maxY] = [Math.min(b.minX, x[r]!), Math.max(b.maxX, x[r]!), Math.min(b.minY, y[r]!), Math.max(b.maxY, y[r]!)];
      [bounds.minZ, bounds.maxZ] = [Math.min(bounds.minZ, z[r]!), Math.max(bounds.maxZ, z[r]!)];
    }
  }
  const own: MapData = { ...map, x, y, z, extId, bounds, layers, infomarks: marksOf(map, areas, mine, x, y) };
  const lost = area && !is && !area.place.deep;
  PARTS.set(own, { file: map, areas, area: lost ? { ...area, place: plain(area.place) } : area, id: area?.place.id ?? 'land' });
  return own;
}

/** A mark goes with the room it is on, else with the nearest; and as far as that is moved. */
const NEAR = 7;
/** A name so near a gate (rooms) is that gate's. */
const NAMED = 6;
function marksOf(map: MapData, areas: Areas, mine: number, x: Int32Array, y: Int32Array): Infomarks {
  const im = map.infomarks;
  const { minX, minY, maxX, maxY } = map.bounds;
  const w = maxX - minX + 1;
  const cells = new Int32Array(w * (maxY - minY + 1)).fill(-1);
  for (let r = 0; r < map.roomCount; r++) {
    const c = (map.y[r]! - minY) * w + map.x[r]! - minX;
    if (cells[c]! < 0 || map.z[r] === 0) cells[c] = r;
  }
  const by = (mx: number, my: number): number => {
    const [i, j] = [Math.floor(mx / INFOMARK_SCALE) - minX, Math.floor(my / INFOMARK_SCALE) - minY];
    let [at, best] = [-1, Infinity];
    for (let q = 0; q <= NEAR && best > q * q; q++) {
      for (let v = -q; v <= q; v++) for (let u = -q; u <= q; u += Math.abs(v) === q ? 1 : 2 * q || 1) {
        if (i + u < 0 || i + u >= w || j + v < 0) continue;
        const r = cells[(j + v) * w + i + u] ?? -1;
        if (r >= 0 && u * u + v * v < best) [at, best] = [r, u * u + v * v];
      }
    }
    return at;
  };
  const keep: number[] = [];
  const moved: [number, number][] = [];
  for (let i = 0; i < im.count; i++) {
    const r = by(im.x1[i]!, im.y1[i]!);
    if ((r < 0 ? -1 : areas.of[r]) !== mine) continue;
    keep.push(i);
    moved.push(r < 0 ? [0, 0] : [(x[r]! - map.x[r]!) * INFOMARK_SCALE, (y[r]! - map.y[r]!) * INFOMARK_SCALE]);
  }
  // (By a gate stands the name of the place, if the file has not written it there: a whole note about the gate, which is read from near by, is no name.)
  const said = mine >= 0 ? [] : marksIn(map, areas).filter((g) => !keep.some((i) => im.text[i]!.length < g.name.length + 12 && im.text[i]!.toLowerCase().includes(g.name.toLowerCase()) && Math.hypot(im.x1[i]! / INFOMARK_SCALE - g.x, im.y1[i]! / INFOMARK_SCALE - g.y) < NAMED));
  const own: Infomarks = { count: said.length, type: new Uint8Array(said.length).fill(INFOMARK_TYPE.TEXT), cls: new Uint8Array(said.length).fill(INFOMARK_CLASS.indexOf('locality')), angle: new Int32Array(said.length), x1: Int32Array.from(said, (g) => (g.x - 0.5) * INFOMARK_SCALE), y1: Int32Array.from(said, (g) => (g.y - 1.1) * INFOMARK_SCALE), z1: new Int32Array(said.length), x2: new Int32Array(said.length), y2: new Int32Array(said.length), z2: new Int32Array(said.length), text: said.map((g) => g.name) };
  const ints = (a: Int32Array, d?: 0 | 1): Int32Array => Int32Array.from(keep, (i, k) => a[i]! + (d === undefined ? 0 : moved[k]![d]!));
  return joinedMarks({
    count: keep.length, type: Uint8Array.from(keep, (i) => im.type[i]!), cls: Uint8Array.from(keep, (i) => im.cls[i]!), angle: ints(im.angle),
    x1: ints(im.x1, 0), y1: ints(im.y1, 1), z1: ints(im.z1), x2: ints(im.x2, 0), y2: ints(im.y2, 1), z2: ints(im.z2), text: keep.map((i) => im.text[i]!),
  }, own);
}
function joinedMarks(a: Infomarks, b: Infomarks): Infomarks {
  if (!b.count) return a;
  const ints = (k: 'angle' | 'x1' | 'y1' | 'z1' | 'x2' | 'y2' | 'z2'): Int32Array => Int32Array.from([...a[k], ...b[k]]);
  return { count: a.count + b.count, type: Uint8Array.from([...a.type, ...b.type]), cls: Uint8Array.from([...a.cls, ...b.cls]), angle: ints('angle'), x1: ints('x1'), y1: ints('y1'), z1: ints('z1'), x2: ints('x2'), y2: ints('y2'), z2: ints('z2'), text: [...a.text, ...b.text] };
}

/** How many steps it is from `room` to the nearest gate of each area, up to `most`; the ways are gone through on the map of the file. */
export function nearGates(map: MapData, areas: Areas, room: number, most: number): Map<number, number> {
  const out = new Map<number, number>();
  const far = new Map([[room, 0]]);
  const here = areas.of[room]!;
  for (const [r, d] of far) {
    const a = areas.of[r]!;
    if (a !== here) {
      if (!out.has(a)) out.set(a, d);
      continue;
    }
    if (d < most) for (let k = map.outStart[r * DIR_COUNT]!; k < map.outStart[r * DIR_COUNT + 6]!; k++) if (!far.has(map.outTo[k]!)) far.set(map.outTo[k]!, d + 1);
  }
  return out;
}
