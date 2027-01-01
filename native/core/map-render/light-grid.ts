// The map's layers as squares of a grid (one a room, one floor of the map),
// so that a picture can be made of them at any size: the rooms as they are
// for a near view, and three softer ones in which a lone room grows to a
// patch and close ones flow together, for a view from afar.

import type { MapData } from '../../../src/map/model';
import type { RoomLayers } from '../../../src/map/render/renderer';

/** How far a room's light reaches in the soft grids, in rooms (a bell's deviation), each twice the one before. */
export const REACH = [0.7, 1.4, 2.8] as const;
export const LEVELS = 1 + REACH.length;
/** Room round the map's edge for the light that reaches over it. */
const MARGIN = 9;
/** A map wider than this is not lit beyond it. */
const MOST = 4096;

export interface Grid {
  /** The world square of the first one. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export function gridOf(m: MapData): Grid {
  const { minX, maxX, minY, maxY } = m.bounds;
  return { x: minX - MARGIN, y: minY - MARGIN, w: Math.min(MOST, maxX - minX + 1 + 2 * MARGIN), h: Math.min(MOST, maxY - minY + 1 + 2 * MARGIN) };
}
const at = (g: Grid, m: MapData, r: number): number => {
  const [x, y] = [m.x[r]! - g.x, m.y[r]! - g.y];
  return x < g.w && y < g.h ? y * g.w + x : -1;
};

/**
 * What takes long here is worked out in steps: a `Steps` goes on to the next
 * `yield` (well under a millisecond), and who runs it stops when the time is
 * out (field.ts). `whole` runs one to its end.
 */
export type Steps<T> = Generator<void, T, void>;
export function whole<T>(steps: Steps<T>): T {
  for (;;) {
    const s = steps.next();
    if (s.done) return s.value;
  }
}

/** A part of the grid (from its square x, y), one picture for each reach asked for, 0…255 a square. */
export interface Patch {
  x: number;
  y: number;
  w: number;
  h: number;
  levels: Uint8Array[];
}

/** One layer on floor `z`: as it is (reach 0), and softened so that a lone room is 1 - 1/e in its middle and close ones flow together. Null: nothing is lit there. */
function* patch(m: MapData, g: Grid, z: number, rooms: Uint8Array, reaches: readonly number[]): Steps<Patch | null> {
  const on: number[] = [];
  let [l, t, r, b] = [Infinity, Infinity, -1, -1];
  for (let i = 0; i < m.roomCount; i++) {
    if (!rooms[i] || m.z[i] !== z) continue;
    const p = at(g, m, i);
    if (p < 0) continue;
    on.push(i);
    const x = p % g.w;
    const y = (p - x) / g.w;
    [l, t, r, b] = [Math.min(l, x), Math.min(t, y), Math.max(r, x), Math.max(b, y)];
  }
  yield;
  if (!on.length) return null;
  const far = Math.ceil(Math.max(...reaches) * 3);
  const [x, y] = [Math.max(0, l - far), Math.max(0, t - far)];
  const [w, h] = [Math.min(g.w, r + far + 1) - x, Math.min(g.h, b + far + 1) - y];
  const raw = new Uint8Array(w * h);
  for (const i of on) raw[(m.y[i]! - g.y - y) * w + m.x[i]! - g.x - x] = rooms[i]!;
  yield;
  const levels: Uint8Array[] = [];
  for (const reach of reaches) levels.push(reach ? yield* soften(raw, w, h, reach) : raw);
  return { x, y, w, h, levels };
}
/** 1 - e^-s, where s is the sum of the bells of all rooms near. */
function* soften(raw: Uint8Array, w: number, h: number, reach: number): Steps<Uint8Array> {
  const n = Math.ceil(reach * 3);
  const bell = Float32Array.from({ length: n + 1 }, (_, i) => Math.exp((-i * i) / (2 * reach * reach)));
  const across = new Float32Array(w * h);
  const lit = new Uint8Array(h);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const v = raw[row + x]! / 255;
      // (Most of the map is not lit: only what is, is spread.)
      if (v === 0) continue;
      lit[y] = 1;
      for (let i = Math.max(0, x - n), end = Math.min(w - 1, x + n); i <= end; i++) across[row + i]! += v * bell[Math.abs(i - x)]!;
    }
    if (lit[y] || !(y & 31)) yield;
  }
  const out = new Uint8Array(w * h);
  const sum = new Float32Array(w);
  for (let y = 0; y < h; y++) {
    let any = false;
    for (let j = Math.max(0, y - n), end = Math.min(h - 1, y + n); j <= end; j++) {
      if (!lit[j]) continue;
      if (!any) sum.fill(0);
      any = true;
      const k = bell[Math.abs(j - y)]!;
      const row = j * w;
      for (let x = 0; x < w; x++) sum[x]! += across[row + x]! * k;
    }
    if (!any) continue;
    const row = y * w;
    for (let x = 0; x < w; x++) if (sum[x]! > 0) out[row + x] = Math.round(255 * (1 - Math.exp(-sum[x]!)));
    yield;
  }
  return out;
}

/** What is worked out is kept as long as the layer's own list of rooms is (map-layers.ts keeps one a layer and map). */
const kept = new WeakMap<Uint8Array, Map<string, Patch | null>>();
const LIT = [0, ...REACH] as const;
export function* patchOf(m: MapData, g: Grid, z: number, rooms: Uint8Array, reaches: readonly number[] = LIT): Steps<Patch | null> {
  let mine = kept.get(rooms);
  if (!mine) kept.set(rooms, (mine = new Map()));
  const key = `${z} ${reaches.join()}`;
  let p = mine.get(key);
  if (p === undefined) mine.set(key, (p = yield* patch(m, g, z, rooms, reaches)));
  return p;
}
const every = new WeakMap<MapData, Uint8Array>();
/** Every room of the map, as a layer. */
const allRooms = (m: MapData): Uint8Array => {
  let a = every.get(m);
  if (!a) every.set(m, (a = new Uint8Array(m.roomCount).fill(255)));
  return a;
};
/** How far round the rooms the 3D map steps back. */
const ROUND = [4] as const;

export const sliceCount = (l: RoomLayers, rooms: boolean): number => Math.ceil(l.lit.length / 4) * LEVELS + (l.ground ? 1 : 0) + (rooms ? 1 : 0);

/**
 * All that is lit on floor `z`, each picture given to `put` (which copies it,
 * its bytes are used again): four layers a picture (RGBA), `LEVELS` after one
 * another for every four; then the ground's own, where there is one; then,
 * when asked for, where rooms are at all.
 */
export function* lightSteps(m: MapData, l: RoomLayers, z: number, g: Grid, rooms: boolean, put: (slice: number, px: Uint8Array) => void): Steps<void> {
  const patches: (Patch | null)[] = [];
  for (const k of l.lit) patches.push(yield* patchOf(m, g, z, k.rooms));
  const round = rooms ? yield* patchOf(m, g, z, allRooms(m), ROUND) : null;
  const px = new Uint8Array(g.w * g.h * 4);
  const into = (p: Patch, level: number, c: number): void => {
    const from = p.levels[level]!;
    for (let y = 0, i = 0; y < p.h; y++) for (let x = 0, to = ((p.y + y) * g.w + p.x) * 4 + c; x < p.w; x++, to += 4) px[to] = from[i++]!;
  };
  let slice = 0;
  for (let i = 0; i < l.lit.length; i += 4) {
    for (let level = 0; level < LEVELS; level++) {
      px.fill(0);
      for (let c = 0; c < 4; c++) {
        const p = patches[i + c];
        if (!p) continue;
        into(p, level, c);
        yield;
      }
      put(slice++, px);
      yield;
    }
  }
  if (l.ground) {
    px.fill(0);
    for (let r = 0; r < m.roomCount; r++) {
      const i = m.z[r] === z ? at(g, m, r) * 4 : -1;
      if (i < 0) continue;
      const c = l.ground[r]!;
      px[i] = c >> 16;
      px[i + 1] = c >> 8;
      px[i + 2] = c;
      px[i + 3] = 255;
    }
    put(slice++, px);
    yield;
  }
  if (rooms) {
    px.fill(0);
    if (round) into(round, 0, 0);
    put(slice, px);
  }
}
/** Works out ahead what floor `z` will need. */
export function* ahead(m: MapData, l: RoomLayers, z: number, g: Grid, rooms: boolean): Steps<void> {
  for (const k of l.lit) yield* patchOf(m, g, z, k.rooms);
  if (rooms) yield* patchOf(m, g, z, allRooms(m), ROUND);
}
