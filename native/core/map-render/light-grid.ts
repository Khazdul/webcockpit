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

/** One layer on floor `z`, 0…255 a square. */
export function rawGrid(m: MapData, g: Grid, z: number, rooms: Uint8Array): Uint8Array {
  const out = new Uint8Array(g.w * g.h);
  for (let r = 0; r < m.roomCount; r++) {
    if (!rooms[r] || m.z[r] !== z) continue;
    const i = at(g, m, r);
    if (i >= 0) out[i] = rooms[r]!;
  }
  return out;
}

/** `raw` softened: 1 - e^-s, where s is the sum of the bells of all rooms near (a lone room is 0.63 in its middle). */
export function softGrid(raw: Uint8Array, { w, h }: Grid, reach: number): Uint8Array {
  const n = Math.ceil(reach * 3);
  const bell = Float32Array.from({ length: n + 1 }, (_, i) => Math.exp((-i * i) / (2 * reach * reach)));
  const pass = (from: ArrayLike<number>, across: number, along: number, stepA: number, stepB: number, scale: number): Float32Array => {
    const to = new Float32Array(w * h);
    for (let b = 0; b < across; b++) {
      for (let a = 0; a < along; a++) {
        const v = from[b * stepB + a * stepA]! * scale;
        // (Most of the map is not lit: only what is, is spread.)
        if (v === 0) continue;
        for (let i = Math.max(0, a - n), end = Math.min(along - 1, a + n); i <= end; i++) to[b * stepB + i * stepA]! += v * bell[Math.abs(i - a)]!;
      }
    }
    return to;
  };
  const both = pass(pass(raw, h, w, 1, w, 1 / 255), w, h, w, 1, 1);
  return Uint8Array.from(both, (s) => Math.round(255 * (1 - Math.exp(-s))));
}

/** All that is lit on floor `z`: pictures of four layers each (RGBA), `LEVELS` after one another for every four; then the ground's own, where there is one. */
export function lightSlices(m: MapData, l: RoomLayers, z: number, g = gridOf(m)): Uint8Array[] {
  const out: Uint8Array[] = [];
  for (let i = 0; i < l.lit.length; i += 4) {
    const four = Array.from({ length: LEVELS }, () => new Uint8Array(g.w * g.h * 4));
    l.lit.slice(i, i + 4).forEach((k, c) => {
      const raw = rawGrid(m, g, z, k.rooms);
      const all = [raw, ...REACH.map((r) => softGrid(raw, g, r))];
      all.forEach((one, level) => {
        const to = four[level]!;
        for (let p = 0; p < one.length; p++) to[p * 4 + c] = one[p]!;
      });
    });
    out.push(...four);
  }
  if (l.ground) {
    const px = new Uint8Array(g.w * g.h * 4);
    for (let r = 0; r < m.roomCount; r++) {
      const i = m.z[r] === z ? at(g, m, r) : -1;
      if (i < 0) continue;
      const c = l.ground[r]!;
      px.set([(c >> 16) & 255, (c >> 8) & 255, c & 255, 255], i * 4);
    }
    out.push(px);
  }
  return out;
}
