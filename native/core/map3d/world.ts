// The ground of the map in 3D: heights, kinds of ground, sides and links,
// worked out of the flat map. Pure and the same every time; made once for a
// map (`worldOf`), on the map's own thread.
//
// The map says nothing of heights (z is a drawing layer), so they are what
// the terrain wishes for, made smooth: every cell pulls to its terrain's
// height, a little to its neighbours', water-water and road-road harder, and
// an exit up or down to the room beside pulls the two apart. What lies
// between the mapped rooms has the ground of those around, blended.
//
// Coordinates are the map's: a room covers [x, x+1] x [y, y+1], +y north;
// heights are in rooms, +z up.

import { housedOf, landBeside, openAs } from './open';
import { type Part, partOf } from './areas';
import { perilOf } from './peril';
import { type Atlas, atlasOf, landOf, nearest } from './atlas';
import { earthOver } from './earth';
import { HALL_HERE, hallsOf } from './halls';
import { type Slow, whole } from './slow';
import { type Shelf, kept } from './kept';
import { waters } from './waters';
import { DIR_COUNT, DOOR_FLAG, EXIT_FLAG, type MapData } from '../../../src/map/model';
import { AWAY } from '../../../src/map/view';

/** Terrain ordinals (src/map/model.ts TERRAIN). */
export const T = {
  UNDEFINED: 0, INDOORS: 1, CITY: 2, FIELD: 3, FOREST: 4, HILLS: 5, MOUNTAINS: 6, SHALLOW: 7,
  WATER: 8, RAPIDS: 9, UNDERWATER: 10, ROAD: 11, BRUSH: 12, TUNNEL: 13, CAVERN: 14,
} as const;

/** What a room is (`World.inside`): under the sky, in a house, in the rock. */
export const OUTSIDE = 0;
export const BUILDING = 1;
export const CAVE = 2;
/** A room with a building's terrain that lies in the rock: a hall of the dwarves, a guardroom in Goblin-town, a smial (halls.ts). */
export const HALL = 3;
/** No sky and no house: what shows only when one is in there. */
export const inRock = (inside: number): boolean => inside === CAVE || inside === HALL;

/** A room's side towards north, south, east, west (`World.side[room * 4 + dir]`). */
export const SIDE = { WALL: 0, OPEN: 1, DOOR: 2, HIDDEN: 3, CLIMB: 4 } as const;
/** Added to a side when the exit leads to the room right there. */
export const NEXT = 8;

/** Cells of ground around the mapped ones. */
export const PAD = 24;

export interface Island {
  /** Its first room, and how many. */
  room: number;
  count: number;
  /** OUTSIDE, BUILDING or CAVE: what most of its rooms are. */
  inside: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** Exits that do not lead to the room drawn beside, one entry for a pair of rooms. */
export interface Links {
  count: number;
  from: Int32Array;
  to: Int32Array;
  /** 0..5 (N S E W U D), as seen from `from`; and as seen from `to` back, 255: no way back. */
  dir: Uint8Array;
  back: Uint8Array;
}

export interface World {
  map: MapData;
  /** The grid: cell (i, j) covers [x0+i, x0+i+1] x [y0+j, y0+j+1]; index j * w + i. */
  x0: number;
  y0: number;
  w: number;
  h: number;
  /** The room of layer 0 there, or -1. */
  room: Int32Array;
  /** Terrain (T); where no room is: FIELD, BRUSH, FOREST, HILLS or MOUNTAINS, of what is around, or water (waters.ts). */
  kind: Uint8Array;
  /** Cells to the nearest room, 0 in one. */
  dist: Float32Array;
  /** Heights at the corners, (w+1) x (h+1). `height` reads them smoothly. */
  corner: Float32Array;
  /** The highest and the lowest corner. */
  top: number;
  bottom: number;
  // ---- per room
  inside: Uint8Array;
  /** What a cave or a hall looks like from outside: 0 rock, COVERED or MOUND (earth.ts). */
  earth: Uint8Array;
  /** Which land each room lies in, and how it looks there (atlas.ts). */
  atlas: Atlas;
  island: Int32Array;
  islands: Island[];
  /** The ground's height in the middle of the room; rooms of another layer LAYER_STEP a layer above or below it (the board's). */
  floor: Float32Array;
  /** SIDE for N S E W, with NEXT. */
  side: Uint8Array;
  links: Links;
}

export const LAYER_STEP = 1.6;

/** What a terrain wishes for: its height, and how much. */
const WISH: readonly (readonly [number, number])[] = [
  [0.4, 0.05], // undefined
  [0.4, 0.03], // indoors
  [0.45, 0.5], // city
  [0.3, 0.35], // field
  [0.6, 0.3], // forest
  [1.9, 0.5], // hills
  [4.6, 0.5], // mountains
  [-0.15, 1], // shallow
  [-0.35, 1.2], // water
  [-0.2, 1], // rapids
  [-0.5, 1], // underwater
  [0.35, 0.06], // road: follows the land
  [0.45, 0.35], // brush
  [1.3, 0.04], // tunnel
  [1.5, 0.05], // cavern
];
const PULL = 2.6;
const SWEEPS = 14;
const wet = (t: number): boolean => t >= T.SHALLOW && t <= T.UNDERWATER;
export const isWet = wet;

export const buildWorld = (map: MapData): World => whole(slowWorld(map));
/** `of`, `all`: it is a place's own map, and this is the world of the whole one: what a room is does not hang on where it is drawn. */
function* slowWorld(map: MapData, of?: Part, all?: World): Slow<World> {
  const place = of?.area?.place;
  const b = map.bounds;
  const x0 = b.minX - PAD;
  const y0 = b.minY - PAD;
  const w = b.maxX - b.minX + 1 + 2 * PAD;
  const h = b.maxY - b.minY + 1 + 2 * PAD;
  const n = map.roomCount;
  const size = w * h;

  const room = groundRooms(map, x0, y0, w, h);
  yield;
  const inside = all ? all.inside.slice() : yield* insides(map, (r, d) => (map.z[r] === 0 ? (room[(map.y[r]! + DY[d]! - y0) * w + map.x[r]! + DX[d]! - x0] ?? -1) : -1));
  if (place?.roof) for (const r of of!.area!.rooms) inside[r] = place.roof(of!.file, r, inside[r]!);
  yield;
  const atlas = all ? { ...all.atlas, near: yield* nearest(room, w) } : yield* atlasOf(map, room, x0, y0, w, (r) => inside[r] !== OUTSIDE);
  yield;
  const cellOf = (x: number, y: number): number => (y - y0) * w + x - x0;
  const earth = place?.deep ? new Uint8Array(n) : yield* earthOver(map, (r) => inside[r] === HALL, (r) => inside[r] === CAVE, (r) => landOf(atlas, r).deep === true, (x, y) => (x < x0 || y < y0 || x >= x0 + w || y >= y0 + h ? -1 : room[cellOf(x, y)]!));
  yield;
  const [island, islands] = yield* islandsOf(map, inside, room, x0, y0, w);
  const { kind, dist, wild } = yield* spread({ map, room, inside, earth, island, islands, w, h });
  yield;
  yield* place?.around?.({ map, x0, y0, w, h, room, dist, kind, wild }) ?? [];
  yield;
  yield* waters(map, room, kind, (r) => inside[r] === OUTSIDE, x0, y0, w, h);
  yield;
  const cell = yield* heights(map, room, kind, wild, inside, earth, x0, y0, w, h);

  // Corners: the mean of the four cells around.
  const cw = w + 1;
  const corner = new Float32Array(cw * (h + 1));
  for (let j = 0; j <= h; j++) {
    if (j % 64 === 0) yield;
    const a = Math.max(0, j - 1) * w;
    const d = Math.min(h - 1, j) * w;
    for (let i = 0; i <= w; i++) {
      const l = Math.max(0, i - 1);
      const m = Math.min(w - 1, i);
      const v = (cell[a + l]! + cell[a + m]! + cell[d + l]! + cell[d + m]!) / 4;
      corner[j * cw + i] = v;
    }
  }
  yield;
  place?.heights?.({ map, x0, y0, w, h, room, dist, kind, wild }, corner);
  yield;
  let top = -Infinity;
  let bottom = Infinity;
  for (const v of corner) {
    if (v > top) top = v;
    if (v < bottom) bottom = v;
  }
  yield;
  const world: World = { map, x0, y0, w, h, room, kind, dist, corner, top, bottom, inside, earth, atlas, island, islands, floor: new Float32Array(n), ...(yield* sides(map, room, x0, y0, w, h)) };
  for (let r = 0; r < n; r++) {
    if (r % 4096 === 0) yield;
    if (map.z[r] === AWAY) continue;
    world.floor[r] = heightAt(world, map.x[r]! + 0.5, map.y[r]! + 0.5) + map.z[r]! * LAYER_STEP;
  }
  return world;
}

/** The land without the places that have a map of their own: that of the whole map, the same height everywhere, and no rooms where theirs were. */
function* without(map: MapData, all: World): Slow<World> {
  const { w, h, x0, y0 } = all;
  const [room, kind] = [all.room.slice(), all.kind.slice()];
  const gone: number[] = [];
  for (let c = 0; c < room.length; c++) if (room[c]! >= 0 && map.z[room[c]!] === AWAY) (room[c] = -1), gone.push(c);
  // (The ground there goes on as what lies nearest.)
  const open = new Set(gone);
  const wild = (c: number): number => (room[c]! < 0 ? kind[c]! : (LAND as readonly number[]).includes(kind[c]!) ? kind[c]! : T.FIELD);
  for (let round = gone; round.length; ) {
    yield;
    const found: [number, number][] = [];
    for (const c of round) {
      const by = [c - 1, c + 1, c - w, c + w].filter((q) => q >= 0 && q < kind.length && !open.has(q));
      const at = by.find((q) => room[q]! < 0) ?? by[0];
      if (at !== undefined) found.push([c, wild(at)]);
    }
    if (!found.length) break;
    for (const [c, k] of found) (kind[c] = k), open.delete(c);
    round = round.filter((c) => open.has(c));
  }
  yield;
  const dist = Float32Array.from(room, (r) => (r < 0 ? 1e6 : 0));
  measure(dist, w);
  yield;
  const own: World = { ...all, map, room, kind, dist, ...(yield* sides(map, room, x0, y0, w, h)) };
  return own;
}

const WORLDS = new WeakMap<MapData, World>();
/** The world of a map, made the first time it is asked for. */
export function worldOf(map: MapData): World {
  let w = WORLDS.get(map);
  if (!w) w = whole(worldSlowly(map));
  return w;
}
/** The same in pieces. */
export function* worldSlowly(map: MapData, shelf?: Shelf | null): Slow<World> {
  const had = WORLDS.get(map);
  if (had) return had;
  const part = partOf(map);
  const all = part && (yield* worldSlowly(part.file, shelf));
  const w: World = all ? (part!.area ? yield* slowWorld(map, part!, all) : yield* without(map, all)) : { map, ...(yield* kept(shelf, 'world', function* () {
    const { map: _, ...rest } = yield* slowWorld(map);
    return rest;
  })) };
  WORLDS.set(map, w);
  return w;
}

const ATLASES = new WeakMap<MapData, Atlas>();
const INSIDES = new WeakMap<MapData, Uint8Array>();
/** What each room of a whole map is under, if it is known: made with its world or its atlas. */
export const insideNow = (map: MapData): Uint8Array | null => WORLDS.get(map)?.inside ?? INSIDES.get(map) ?? null;
/** The atlas of a whole map, if it is made: with its world, or by itself (`atlasSlowly`). */
export const atlasNow = (map: MapData): Atlas | null => WORLDS.get(map)?.atlas ?? ATLASES.get(map) ?? null;
/** The atlas alone, for a map that is not drawn in 3D (map-land.ts). */
export function* atlasSlowly(map: MapData): Slow<Atlas> {
  const { minX, minY, maxX, maxY } = map.bounds;
  const [x0, y0, w] = [minX - PAD, minY - PAD, maxX - minX + 1 + 2 * PAD];
  const room = groundRooms(map, x0, y0, w, maxY - minY + 1 + 2 * PAD);
  yield;
  const inside = yield* insides(map, (r, d) => (map.z[r] === 0 ? (room[(map.y[r]! + DY[d]! - y0) * w + map.x[r]! + DX[d]! - x0] ?? -1) : -1));
  yield;
  const atlas = yield* atlasOf(map, room, x0, y0, w, (r) => inside[r] !== OUTSIDE);
  INSIDES.set(map, inside);
  ATLASES.set(map, atlas);
  return atlas;
}
/** The grid of layer 0: the room at each place, or -1. */
function groundRooms(map: MapData, x0: number, y0: number, w: number, h: number): Int32Array {
  const room = new Int32Array(w * h).fill(-1);
  for (let r = 0; r < map.roomCount; r++) {
    if (map.z[r] !== 0) continue;
    const c = (map.y[r]! - y0) * w + map.x[r]! - x0;
    if (room[c] === -1) room[c] = r;
  }
  return room;
}

/** The ground's height at a place: a cubic B-spline over the corners (HEIGHT_GLSL reads a texture of them the same way). */
export function heightAt(o: Pick<World, 'x0' | 'y0' | 'w' | 'h' | 'corner'>, x: number, y: number): number {
  const u = Math.min(o.w, Math.max(0, x - o.x0));
  const v = Math.min(o.h, Math.max(0, y - o.y0));
  const i = Math.floor(u);
  const j = Math.floor(v);
  const cw = o.w + 1;
  let sum = 0;
  for (let q = -1; q <= 2; q++) {
    const row = Math.min(o.h, Math.max(0, j + q)) * cw;
    let s = 0;
    for (let p = -1; p <= 2; p++) s += spline(p, u - i) * o.corner[row + Math.min(o.w, Math.max(0, i + p))]!;
    sum += s * spline(q, v - j);
  }
  return sum;
}
/** A room's terrain, as the land has it. */
export const terrainOf = (o: Pick<World, 'map' | 'x0' | 'y0' | 'w' | 'kind'>, r: number): number => (o.map.terrain[r] === T.INDOORS && o.map.z[r] === 0 ? o.kind[(o.map.y[r]! - o.y0) * o.w + o.map.x[r]! - o.x0]! : o.map.terrain[r]!);
/** The weight of the corner `k` (-1..2) at `f` between corner 0 and 1. */
function spline(k: number, f: number): number {
  const g = 1 - f;
  if (k === -1) return (g * g * g) / 6;
  if (k === 0) return (3 * f * f * f - 6 * f * f + 4) / 6;
  if (k === 1) return (3 * g * g * g - 6 * g * g + 4) / 6;
  return (f * f * f) / 6;
}

/** The room of a layer at a place, or -1. */
export function roomOn(o: World, x: number, y: number, layer: number): number {
  const i = Math.floor(x) - o.x0;
  const j = Math.floor(y) - o.y0;
  if (i < 0 || j < 0 || i >= o.w || j >= o.h) return -1;
  if (layer === 0) return o.room[j * o.w + i]!;
  let rooms = LAYERS.get(o);
  if (!rooms) {
    LAYERS.set(o, (rooms = new Map()));
    for (let r = 0; r < o.map.roomCount; r++) if (o.map.z[r] !== 0) rooms.set(`${o.map.x[r]},${o.map.y[r]},${o.map.z[r]}`, r);
  }
  return rooms.get(`${Math.floor(x)},${Math.floor(y)},${layer}`) ?? -1;
}
const LAYERS = new WeakMap<World, Map<string, number>>();

/** The numbers of N S E W in the grid. */
const DX = [0, 0, 1, -1] as const;
const DY = [1, -1, 0, 0] as const;

/** Which rooms have a roof: by their terrain; and water, roads and the like that lie among such. */
function* insides(map: MapData, beside: (r: number, d: number) => number): Slow<Uint8Array> {
  const n = map.roomCount;
  const out = new Uint8Array(n);
  for (let r = 0; r < n; r++) {
    const t = map.terrain[r]!;
    out[r] = t === T.INDOORS || (t === T.CITY && /^aboard the ferry\b/i.test(map.names[r]!)) ? BUILDING : t === T.TUNNEL || t === T.CAVERN || t === T.UNDERWATER ? CAVE : OUTSIDE;
  }
  // A little pond of open rooms that only caves lead to is in the cave.
  const seen = new Uint8Array(n);
  const own: number[] = [];
  for (let s = 0; s < n; s++) {
    if (seen[s] || out[s] !== OUTSIDE) continue;
    own.length = 0;
    own.push(s);
    seen[s] = 1;
    let caves = 0;
    let dry = 0;
    for (let q = 0; q < own.length; q++) {
      if (q % 2048 === 2047) yield;
      const r = own[q]!;
      if (!wet(map.terrain[r]!)) dry++;
      for (let k = map.outStart[r * DIR_COUNT]!; k < map.outStart[r * DIR_COUNT + 6]!; k++) {
        const to = map.outTo[k]!;
        if (out[to] === CAVE) caves++;
        else if (out[to] === OUTSIDE && !seen[to]) {
          seen[to] = 1;
          own.push(to);
        }
      }
    }
    if (caves > 0 && own.length <= 40 && (dry === 0 || caves >= own.length)) for (const r of own) out[r] = CAVE;
  }
  yield;
  const halls = yield* hallsOf(map, out, beside);
  for (let r = 0; r < n; r++) if (halls[r]) out[r] = halls[r] === HALL_HERE && perilOf(map, r) < 0 ? HALL : CAVE; // (nobody has laid a floor where one falls)
  // (What would have had a house, and lies under the sky by its own words.)
  for (let r = 0; r < n; r++) if (out[r] === BUILDING && openAs(map, r) >= 0) out[r] = OUTSIDE;
  // (And a city's shops and homes, which it calls town as it does the streets. The places that have a map of their own have theirs as they were laid out.)
  if (!partOf(map)?.area) {
    const housed = housedOf(map, (r) => out[r] === OUTSIDE, beside);
    for (let r = 0; r < n; r++) if (housed[r]) out[r] = BUILDING;
  }
  return out;
}

/** Rooms that touch side by side on a layer are an island. */
function* islandsOf(map: MapData, inside: Uint8Array, room: Int32Array, x0: number, y0: number, w: number): Slow<[Int32Array, Island[]]> {
  const n = map.roomCount;
  const island = new Int32Array(n).fill(-1);
  const list: Island[] = [];
  const high = new Map<string, number>();
  for (let r = 0; r < n; r++) if (map.z[r] !== 0) high.set(`${map.x[r]},${map.y[r]},${map.z[r]}`, r);
  const q: number[] = [];
  let seen = 0;
  for (let s = 0; s < n; s++) {
    if (island[s] !== -1 || map.z[s] === AWAY) continue;
    if (seen > 1500) (seen = 0), yield;
    const id = list.length;
    const o: Island = { room: s, count: 0, inside: 0, minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
    const kinds = [0, 0, 0, 0];
    q.length = 0;
    q.push(s);
    island[s] = id;
    for (let k = 0; k < q.length; k++) {
      const r = q[k]!;
      const [x, y, z] = [map.x[r]!, map.y[r]!, map.z[r]!];
      o.count++;
      kinds[inside[r]!]!++;
      o.minX = Math.min(o.minX, x);
      o.maxX = Math.max(o.maxX, x);
      o.minY = Math.min(o.minY, y);
      o.maxY = Math.max(o.maxY, y);
      for (let d = 0; d < 4; d++) {
        const to = z === 0 ? (room[(y + DY[d]! - y0) * w + x + DX[d]! - x0] ?? -1) : (high.get(`${x + DX[d]!},${y + DY[d]!},${z}`) ?? -1);
        if (to >= 0 && island[to] === -1) {
          island[to] = id;
          q.push(to);
        }
      }
    }
    // (Halls and caves are one rock.)
    if (kinds[HALL]! + kinds[CAVE]! > Math.max(kinds[OUTSIDE]!, kinds[BUILDING]!)) o.inside = CAVE;
    else o.inside = kinds.indexOf(Math.max(kinds[OUTSIDE]!, kinds[BUILDING]!));
    seen += o.count;
    list.push(o);
  }
  return [island, list];
}

/** What the ground beside a room of this terrain is: its place in LAND, or -1 (what the rest around says). */
const LAND = [T.FIELD, T.BRUSH, T.FOREST, T.HILLS, T.MOUNTAINS] as const;
/** Heights of LAND where no room is. */
const LAND_Z = [0.3, 0.45, 0.6, 2.1, 6] as const;
/** Rooms that float; and those of them that lie in wider water. */
const VESSEL = /\bon the \w+ ship$|\baftdeck\b|^ferry (at|in|on)\b|^aboard the ferry\b/i;
const SAILS = /\bship$|\baftdeck\b|\bat\b/i;
/** A cave so large that there must be a mountain over it (Moria, Goblin-town). */
const DEEP = 90;

/** From 0 in some cells: how far each other one is from those. */
function measure(dist: Float32Array, w: number): void {
  const size = dist.length;
  const pass = (from: number, to: number, step: number): void => {
    for (let c = from; c !== to; c += step) {
      let m = dist[c]!;
      if (m === 0) continue;
      const a = c - step;
      const b = c - step * w;
      if (a >= 0 && a < size) m = Math.min(m, dist[a]! + 1);
      if (b >= 0 && b < size) m = Math.min(m, dist[b]! + 1);
      if (b - step >= 0 && b - step < size) m = Math.min(m, dist[b - step]! + 1.4);
      if (b + step >= 0 && b + step < size) m = Math.min(m, dist[b + step]! + 1.4);
      dist[c] = m;
    }
  };
  pass(0, size, 1);
  pass(size - 1, -1, -1);
}

/**
 * The kind of every cell, how far it is from a room (3-4 chamfer, in cells),
 * and the height it wishes for where no room is. The rooms' kinds run out
 * over the empty cells through ever coarser grids and back, so that they
 * blend, far out too, and a wave in the borders keeps them from being straight.
 */
function* spread(o: { map: MapData; room: Int32Array; inside: Uint8Array; earth: Uint8Array; island: Int32Array; islands: Island[]; w: number; h: number }): Slow<{ kind: Uint8Array; dist: Float32Array; wild: Float32Array }> {
  const { map, room, inside, earth, w, h } = o;
  const size = w * h;
  const dist = new Float32Array(size);
  const kind = new Uint8Array(size);
  const N = LAND.length;
  let at: Float32Array = new Float32Array(size * (N + 1));
  for (let c = 0; c < size; c++) {
    if (c % 65536 === 0) yield;
    const r = room[c]!;
    dist[c] = r < 0 ? 1e6 : 0;
    if (r < 0) continue;
    let t = map.terrain[r]!;
    // (Under the sky after all: of its own kind, or as what lies beside.)
    const open = inside[r] === OUTSIDE ? openAs(map, r) : -1;
    if (open >= 0) t = open || landBeside([w, -w, 1, -1].map((d) => (room[c + d]! < 0 ? 0 : map.terrain[room[c + d]!]!)));
    kind[c] = t;
    let k = -1;
    let much = 1;
    if (inRock(inside[r]!) && !earth[r]) {
      const deep = o.islands[o.island[r]!]!.count >= DEEP;
      k = deep ? 4 : 3;
      much = deep ? 1 : 0.25;
    } else if (earth[r] || t === T.INDOORS || t === T.CITY || wet(t) || t === T.ROAD) {
      k = 0;
      much = 0.15;
    } else k = (LAND as readonly number[]).indexOf(t);
    if (k < 0) continue;
    at[c * (N + 1) + k] = much;
    at[c * (N + 1) + N] = much;
  }
  yield;
  measure(dist, w);

  // Down: sums of four; up: what is thin is filled from the coarser one.
  const S = N + 1;
  const levels: { a: Float32Array; w: number; h: number }[] = [{ a: at, w, h }];
  while (levels.at(-1)!.w > 2 || levels.at(-1)!.h > 2) {
    const f = levels.at(-1)!;
    const [cw, ch] = [(f.w + 1) >> 1, (f.h + 1) >> 1];
    const a = new Float32Array(cw * ch * S);
    for (let j = 0; j < f.h; j++) {
      if (j % 64 === 0) yield;
      for (let i = 0; i < f.w; i++) {
        const p = (j * f.w + i) * S;
        const q = ((j >> 1) * cw + (i >> 1)) * S;
        for (let k = 0; k < S; k++) a[q + k] = a[q + k]! + f.a[p + k]!;
      }
    }
    // (No more than full: a wide field is not surer than a small one.)
    for (let q = 0; q < a.length; q += S) {
      const m = a[q + N]!;
      if (m > 1) for (let k = 0; k < S; k++) a[q + k] = a[q + k]! / m;
    }
    levels.push({ a, w: cw, h: ch });
  }
  const mix = new Float32Array(S);
  for (let l = levels.length - 2; l >= 0; l--) {
    const f = levels[l]!;
    const g = levels[l + 1]!;
    for (let j = 0; j < f.h; j++) {
      if (j % 24 === 0) yield;
      const v = (j - 0.5) / 2;
      const j0 = Math.max(0, Math.floor(v));
      const j1 = Math.min(g.h - 1, j0 + 1);
      const fy = Math.min(1, Math.max(0, v - j0));
      for (let i = 0; i < f.w; i++) {
        const p = (j * f.w + i) * S;
        const own = f.a[p + N]!;
        if (own >= 1) continue;
        const u = (i - 0.5) / 2;
        const i0 = Math.max(0, Math.floor(u));
        const i1 = Math.min(g.w - 1, i0 + 1);
        const fx = Math.min(1, Math.max(0, u - i0));
        let m = 0;
        for (let k = 0; k < S; k++) {
          const top = g.a[(j0 * g.w + i0) * S + k]! * (1 - fx) + g.a[(j0 * g.w + i1) * S + k]! * fx;
          const low = g.a[(j1 * g.w + i0) * S + k]! * (1 - fx) + g.a[(j1 * g.w + i1) * S + k]! * fx;
          m = mix[k] = top * (1 - fy) + low * fy;
        }
        if (m <= 0) continue;
        const add = (1 - own) / m;
        for (let k = 0; k < S; k++) f.a[p + k] = f.a[p + k]! + mix[k]! * add;
      }
    }
  }
  at = levels[0]!.a;
  const wild = new Float32Array(size);
  for (let c = 0; c < size; c++) {
    if (c % 4096 === 0) yield;
    if (room[c]! >= 0) continue;
    const p = c * S;
    const x = c % w;
    const y = (c / w) | 0;
    let best = -1;
    let z = 0;
    for (let k = 0; k < N; k++) {
      const m = at[p + k]!;
      z += m * LAND_Z[k]!;
      const v = m + 0.16 * wave(x * 0.21 + k * 17.3, y * 0.21 - k * 9.1) + 0.08 * wave(x * 0.63 - k * 5.7, y * 0.63 + k * 3.3);
      if (m > 0.02 && v > best) {
        best = v;
        kind[c] = LAND[k]!;
      }
    }
    if (best < 0) kind[c] = T.FIELD;
    wild[c] = z;
  }
  // A ship or a ferry that the map has out in no water lies in its own, and that goes on to the river if one is near.
  for (let r = 0; r < map.roomCount; r++) {
    if (map.z[r] !== 0 || inside[r] !== BUILDING || !VESSEL.test(map.names[r]!)) continue;
    const at = room.indexOf(r);
    if (at < 0) continue;
    const [x, y] = [at % w, (at / w) | 0];
    const beside = (n: number): number[] => {
      const out: number[] = [];
      for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) if (x + i >= 0 && x + i < w && y + j >= 0 && y + j < h && Math.hypot(i, j) < n + 0.5) out.push(at + j * w + i);
      return out;
    };
    const river = (c: number): boolean => room[c]! >= 0 && inside[room[c]!] === OUTSIDE && (kind[c] === T.WATER || kind[c] === T.SHALLOW || kind[c] === T.RAPIDS);
    if ([w, -w, 1, -1].some((d) => river(at + d))) continue;
    const pour = (c: number): void => { if (room[c]! < 0) { kind[c] = T.WATER; wild[c] = 0; } };
    beside(SAILS.test(map.names[r]!) ? 2 : 1).forEach(pour);
    const to = beside(7).filter(river).sort((a, b) => Math.hypot((a % w) - x, ((a / w) | 0) - y) - Math.hypot((b % w) - x, ((b / w) | 0) - y))[0];
    if (to === undefined) continue;
    let [i, j] = [x, y];
    while (i !== to % w || j !== ((to / w) | 0)) {
      const [dx, dy] = [(to % w) - i, ((to / w) | 0) - j];
      if (Math.abs(dx) >= Math.abs(dy)) i += Math.sign(dx); else j += Math.sign(dy);
      pour(j * w + i);
    }
  }
  return { kind, dist, wild };
}

/** A soft wave in -1..1, the same every time. */
function wave(x: number, y: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const f = x - i;
  const g = y - j;
  const h = (a: number, b: number): number => {
    let n = Math.imul(a, 374761393) + Math.imul(b, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1;
  };
  const u = f * f * (3 - 2 * f);
  const v = g * g * (3 - 2 * g);
  return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
}

/** Heights of the cells: the wishes made smooth. */
function* heights(map: MapData, room: Int32Array, kind: Uint8Array, wild: Float32Array, inside: Uint8Array, earth: Uint8Array, x0: number, y0: number, w: number, h: number): Slow<Float32Array> {
  const size = w * h;
  const wish = new Float32Array(size);
  const much = new Float32Array(size);
  /** How hard it holds on to the one before in the row, and in the column. */
  const kx = new Float32Array(size).fill(PULL);
  const ky = new Float32Array(size).fill(PULL);
  const run = (c: number): number => (room[c]! < 0 ? 0 : wet(kind[c]!) ? 2 : kind[c] === T.ROAD ? 1 : 0);
  for (let c = 0; c < size; c++) {
    if (c % 32768 === 0) yield;
    const r = room[c]!;
    if (r >= 0) {
      const t = earth[r] ? T.INDOORS : inRock(inside[r]!) ? T.CAVERN : kind[c]!;
      [wish[c], much[c]] = WISH[t]!;
      const f = run(c);
      if (f && run(c - 1) === f) kx[c] = PULL * 4;
      if (f && run(c - w) === f) ky[c] = PULL * 4;
    } else {
      [wish[c], much[c]] = wet(kind[c]!) ? WISH[kind[c]!]! : [wild[c]!, 0.2];
    }
  }
  yield;
  // Up and down to the room beside: a step between the two (`sx`, `sy`: how much higher than the one before).
  const sx = new Float32Array(size);
  const sy = new Float32Array(size);
  for (let r = 0; r < map.roomCount; r++) {
    if (map.z[r] !== 0) continue;
    for (const d of [4, 5]) {
      const s = r * DIR_COUNT + d;
      for (let k = map.outStart[s]!; k < map.outStart[s + 1]!; k++) {
        const to = map.outTo[k]!;
        const dx = map.x[to]! - map.x[r]!;
        const dy = map.y[to]! - map.y[r]!;
        if (map.z[to] !== 0 || Math.abs(dx) + Math.abs(dy) !== 1) continue;
        const c = (map.y[r]! - y0) * w + map.x[r]! - x0;
        const up = d === 4 ? 0.5 : -0.5;
        if (dx === 1) sx[c + 1] = up;
        else if (dx === -1) sx[c] = -up;
        else if (dy === 1) sy[c + w] = up;
        else sy[c] = -up;
      }
    }
  }
  yield;
  // The wide shapes on a grid of 4 x 4 first, then every cell.
  const z = yield* coarse(wish, much, w, h);
  for (let s = 0; s < SWEEPS; s++) {
    yield;
    const back = (s & 1) === 1;
    for (let q = w + 1; q < size - w - 1; q++) {
      const c = back ? size - 1 - q : q;
      const a = kx[c]!;
      const b = kx[c + 1]!;
      const d = ky[c]!;
      const e = ky[c + w]!;
      const sum = wish[c]! * much[c]! + (z[c - 1]! + sx[c]!) * a + (z[c + 1]! - sx[c + 1]!) * b + (z[c - w]! + sy[c]!) * d + (z[c + w]! - sy[c + w]!) * e;
      z[c] = z[c]! + 1.4 * (sum / (much[c]! + a + b + d + e) - z[c]!);
    }
  }
  return z;
}

function* coarse(wish: Float32Array, much: Float32Array, w: number, h: number): Slow<Float32Array> {
  const F = 4;
  const cw = Math.ceil(w / F);
  const ch = Math.ceil(h / F);
  const a = new Float32Array(cw * ch);
  const m = new Float32Array(cw * ch);
  for (let j = 0; j < h; j++) {
    if (j % 64 === 0) yield;
    for (let i = 0; i < w; i++) {
      const c = j * w + i;
      const q = ((j / F) | 0) * cw + ((i / F) | 0);
      a[q] = a[q]! + wish[c]! * much[c]!;
      m[q] = m[q]! + much[c]!;
    }
  }
  const z = new Float32Array(cw * ch);
  for (let q = 0; q < z.length; q++) z[q] = a[q]! / m[q]!;
  for (let s = 0; s < 24; s++) {
    if (s % 4 === 0) yield;
    for (let j = 0; j < ch; j++) {
      for (let i = 0; i < cw; i++) {
        const q = j * cw + i;
        const n = z[j * cw + Math.max(0, i - 1)]! + z[j * cw + Math.min(cw - 1, i + 1)]! + z[Math.max(0, j - 1) * cw + i]! + z[Math.min(ch - 1, j + 1) * cw + i]!;
        z[q] = (a[q]! + n * PULL) / (m[q]! + 4 * PULL);
      }
    }
  }
  const out = new Float32Array(w * h);
  for (let j = 0; j < h; j++) {
    if (j % 64 === 0) yield;
    const v = Math.min(ch - 1, Math.max(0, (j + 0.5) / F - 0.5));
    const j0 = Math.floor(v);
    const j1 = Math.min(ch - 1, j0 + 1);
    for (let i = 0; i < w; i++) {
      const u = Math.min(cw - 1, Math.max(0, (i + 0.5) / F - 0.5));
      const i0 = Math.floor(u);
      const i1 = Math.min(cw - 1, i0 + 1);
      out[j * w + i] = (z[j0 * cw + i0]! * (1 - u + i0) + z[j0 * cw + i1]! * (u - i0)) * (1 - v + j0) + (z[j1 * cw + i0]! * (1 - u + i0) + z[j1 * cw + i1]! * (u - i0)) * (v - j0);
    }
  }
  return out;
}

/** The sides of the rooms, and the exits that lead elsewhere than to the room beside. */
function* sides(map: MapData, room: Int32Array, x0: number, y0: number, w: number, h: number): Slow<{ side: Uint8Array; links: Links }> {
  const n = map.roomCount;
  const side = new Uint8Array(n * 4);
  const from: number[] = [];
  const to: number[] = [];
  const dir: number[] = [];
  const back: number[] = [];
  const pair = new Map<number, number>();
  for (let r = 0; r < n; r++) {
    if (r % 2048 === 0) yield;
    if (map.z[r] === AWAY) continue;
    for (let d = 0; d < 6; d++) {
      const s = r * DIR_COUNT + d;
      const f = map.exitFlags[s]!;
      let next = false;
      for (let k = map.outStart[s]!; k < map.outStart[s + 1]!; k++) {
        const q = map.outTo[k]!;
        if (d < 4 && map.z[q] === map.z[r] && map.x[q] === map.x[r]! + DX[d]! && map.y[q] === map.y[r]! + DY[d]!) {
          next = true;
          continue;
        }
        if (q === r) continue;
        const key = Math.min(q, r) * n + Math.max(q, r);
        const had = pair.get(key);
        if (had === undefined) {
          pair.set(key, from.length);
          from.push(r);
          to.push(q);
          dir.push(d);
          back.push(255);
        } else if (from[had] === q && back[had] === 255) back[had] = d;
      }
      if (d > 3) continue;
      const door = map.doorFlags[s]!;
      const what = !(f & EXIT_FLAG.EXIT) ? SIDE.WALL : f & EXIT_FLAG.DOOR ? (door & DOOR_FLAG.HIDDEN ? SIDE.HIDDEN : SIDE.DOOR) : f & EXIT_FLAG.CLIMB ? SIDE.CLIMB : SIDE.OPEN;
      side[r * 4 + d] = what | (next ? NEXT : 0);
    }
  }
  return { side, links: { count: from.length, from: Int32Array.from(from), to: Int32Array.from(to), dir: Uint8Array.from(dir), back: Uint8Array.from(back) } };
}
