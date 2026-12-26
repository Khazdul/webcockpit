// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 The WebCockpit Authors
// Derived from MMapper 26.06.0 (https://github.com/MUME/MMapper),
// Copyright (C) 2019-2026 The MMapper Authors. Modified for WebCockpit
// (2026-12-24): which connections are drawn and where they begin and end
// follows display/Connections.cpp by way of src/map/render/connections.ts;
// see THIRD_PARTY_NOTICES.md "MMapper-derived code".
//
// What the board (board.ts) is put together of, worked out of the map: a
// piece for every room, walls, doors, signs, beads along an edge that is not
// like others, stairs and shafts, cords between rooms apart. What a room
// shows is asked of the flat map's own `visitRoom`, so that the two tell the
// same. Pure; numbers for instanced meshes, in chunks for what is in sight.

import { DIR_COUNT, DOOR_FLAG, EXIT_FLAG, INFOMARK_SCALE, INFOMARK_TYPE, type MapData, OPPOSITE, RIDABLE } from '../../../src/map/model';
import { infomarkColor } from '../../../src/map/render/infomarks';
import { NAMED_COLORS, NC, WATER } from '../../../src/map/render/palette';
import { CATEGORIES, type Category, visitRoom } from '../../../src/map/render/rooms';
import { L128 } from '../../../src/map/render/textures';
import { type Flag, FLAGS, badgesOf } from '../../../src/map/signs';
import { Floats } from './gl';
import { type World, OUTSIDE, SIDE, T, isWet, roomOn } from './world';

export const CHUNK = 16;
/** Heights, in rooms: a piece on the table, water in it, walls, the low border between places outdoors, doors. */
export const THICK = 0.13;
const SUNK = 0.05;
export const WALL = 0.19;
const BORDER = 0.065;
const DOOR = 0.19;
/** How high a pit's floor lies, and how much higher a storey is than what it stands on. */
const PIT = 0.03;
const STOREY = 0.3;
/** What a beam is made of. */
export const MADE = { WALL: 0, BORDER: 1, DOOR: 2, HIDDEN: 3, POST: 4 } as const;

/** The parts and how many numbers one of each has. */
export const PARTS = {
  /** x, y, top, inside (+ 2 x the sides N S E W, as bits, with no room beyond) | over N S E W (how much higher what stands there is; -1: open to the room beside) | tile, trail, tint + 4 x FLOOR + 16 x the sides with doors (N S E W, as bits), terrain */
  piece: 12,
  /** x, y, side, made of | from, to, thickness, alone | foot, top, inside (+ 2: no room beyond), seed */
  beam: 12,
  /** x, y, height, inside | tile, r, g, b (what flows; the rooms' signs are inlays) */
  sign: 8,
  /** x, y, height, inside | kind (FLAGS; -1: no riding), how far from its middle (as the eye sees it), its half size | that middle | which of the room's it is, + 4 where something goes up or down */
  inlay: 11,
  /** x, y, height, inside | side, rungs, r, g | b (a row of beads or rungs along a side) */
  bead: 9,
  /** x, y, height, inside | climb, r, g, b (a shaft down) */
  shaft: 8,
  /** the same, stairs up */
  stair: 8,
  /** x, y, height, inside | up, -, -, - (a trap door) */
  hatch: 8,
} as const;
export type PartName = keyof typeof PARTS;
export const PART_NAMES = Object.keys(PARTS) as PartName[];

export interface Level {
  z: number;
  /** x, y, x, y of what is in each chunk, and where each part's chunks begin (one more than there are chunks). */
  chunks: { box: [number, number, number, number] }[];
  parts: Record<PartName, { data: Float32Array; starts: number[] }>;
}

/** The tops of the pieces: flat steps, higher where the land is. The same whatever layer they are of. */
export function topsOf(o: World): Float32Array {
  const { map } = o;
  const out = new Float32Array(map.roomCount);
  const rise = (r: number): number => Math.max(0, o.floor[r]! - 0.75);
  // What lies by itself lies on the table, however high up it is.
  const low = new Float32Array(o.islands.length).fill(Infinity);
  for (let r = 0; r < map.roomCount; r++) low[o.island[r]!] = Math.min(low[o.island[r]!]!, rise(r));
  for (let r = 0; r < map.roomCount; r++) {
    const t = map.terrain[r]!;
    if (map.z[r] !== 0) continue;
    const land = 0.15 * (rise(r) - low[o.island[r]!]!);
    out[r] = isWet(t) && t !== T.UNDERWATER ? SUNK + land * 0.8 : THICK + land + (t === T.MOUNTAINS ? 0.09 : t === T.HILLS ? 0.04 : t === T.FOREST ? 0.015 : 0);
  }
  // The other layers lie in the same board: a pit where it is below the land, a block that stands up where it is above.
  for (let r = 0; r < map.roomCount; r++) {
    const z = map.z[r]!;
    if (z === 0) continue;
    const under = roomOn(o, map.x[r]!, map.y[r]!, 0);
    const wet = isWet(map.terrain[r]!) && map.terrain[r] !== T.UNDERWATER;
    out[r] = z < 0 ? (wet ? PIT * 0.4 : PIT) : (under < 0 ? THICK : out[under]!) + STOREY * z;
  }
  return out;
}

const DX = [0, 0, 1, -1] as const;
const DY = [1, -1, 0, 0] as const;
const roofed = (o: World, r: number): boolean => o.inside[r] !== OUTSIDE || o.map.terrain[r] === T.CITY;

/** What is said by a room's floor itself: warm light at night where there is an inn or a shop, and where one dies. */
export const FLOOR = { PLAIN: 0, WARM: 1, DEATH: 2 } as const;
const WARM: readonly Flag[] = ['rent', 'shop', 'weapon_shop', 'armour_shop', 'food_shop', 'pet_shop'];
export function floorOf(map: MapData, r: number): number {
  const has = badgesOf(map.mobFlags[r]!, map.loadFlags[r]!).map((k) => FLAGS[k]!);
  return has.includes('deathtrap') ? FLOOR.DEATH : has.some((f) => WARM.includes(f)) ? FLOOR.WARM : FLOOR.PLAIN;
}

/** Where in a room its signs lie: x, y and half their size, one, two or three of them, out of the way of stairs (up in the north-east) and shafts (down in the south-west). With neither they stand in a row that turns with the eye. */
const PLACES: Record<'up' | 'down' | 'both', readonly (readonly (readonly [number, number, number])[])[]> = {
  up: [[[0.38, 0.36, 0.24]], [[0.25, 0.32, 0.2], [0.66, 0.33, 0.2]], [[0.23, 0.25, 0.17], [0.62, 0.27, 0.17], [0.25, 0.68, 0.17]]],
  down: [[[0.61, 0.64, 0.24]], [[0.27, 0.71, 0.2], [0.71, 0.71, 0.2]], [[0.25, 0.71, 0.17], [0.62, 0.77, 0.17], [0.72, 0.4, 0.17]]],
  both: [[[0.27, 0.73, 0.2]], [[0.27, 0.73, 0.2], [0.68, 0.34, 0.2]], [[0.19, 0.8, 0.125], [0.4, 0.62, 0.125], [0.68, 0.34, 0.125]]],
};
/** Of `n` signs, k by k: how far from their middle as the eye sees it, half their size, that middle, and 4 if something goes up or down there. */
export function signsAt(up: boolean, down: boolean, n: number): [number, number, number, number, number, number][] {
  if (up || down) return PLACES[up && down ? 'both' : up ? 'up' : 'down'][n - 1]!.map(([x, y, half]) => [0, 0, half, x, y, 4]);
  const half = [0.24, 0.215, 0.19][n - 1]!;
  return ([[[0, 0]], [[-1.05, 0], [1.05, 0]], [[-1.05, 0.9], [1.05, 0.9], [0, -0.92]]][n - 1]! as [number, number][]).map(([u, v]) => [u * half, v * half, half, 0.5, 0.52, 0]);
}

/** A level's parts; gives way (yields) every so many rooms. */
export function* buildLevel(o: World, z: number, tops: Float32Array): Generator<void, Level> {
  const { map } = o;
  const cw = Math.ceil(o.w / CHUNK);
  const bins: number[][] = Array.from({ length: cw * Math.ceil(o.h / CHUNK) }, () => []);
  for (let r = 0; r < map.roomCount; r++) if (map.z[r] === z) bins[Math.floor((map.y[r]! - o.y0) / CHUNK) * cw + Math.floor((map.x[r]! - o.x0) / CHUNK)]!.push(r);
  yield;
  const f = Object.fromEntries(PART_NAMES.map((n) => [n, new Floats()])) as Record<PartName, Floats>;
  const starts = Object.fromEntries(PART_NAMES.map((n) => [n, [0]])) as unknown as Record<PartName, number[]>;
  const chunks: Level['chunks'] = [];
  const list = Object.fromEntries(CATEGORIES.map((c) => [c, []])) as unknown as Record<Category, number[]>;
  const each = (c: Category, fn: (tex: number, color: number) => void): void => {
    const l = list[c];
    for (let i = 3; i < l.length; i += 4) fn(l[i]! & 255, l[i]! >> 8);
  };
  let n = 0;
  for (const bin of bins) {
    if (!bin.length) continue;
    const box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const r of bin) {
      if (++n % 400 === 0) yield;
      const [x, y] = [map.x[r]!, map.y[r]!];
      box[0] = Math.min(box[0], x);
      box[1] = Math.min(box[1], y);
      box[2] = Math.max(box[2], x + 1);
      box[3] = Math.max(box[3], y + 1);
      const top = tops[r]!;
      const cover = o.inside[r] !== OUTSIDE ? 1 : 0;
      for (const c of CATEGORIES) list[c].length = 0;
      visitRoom(map, r, list);

      const over = [0, 0, 0, 0];
      let alone4 = 0;
      let doors = 0;
      for (let d = 0; d < 4; d++) {
        const own = o.side[r * 4 + d]! & 7;
        const q = roomOn(o, x + DX[d]!, y + DY[d]!, z);
        if (q < 0) alone4 |= 1 << d;
        const back = q < 0 ? SIDE.OPEN : o.side[q * 4 + (d ^ 1)]! & 7;
        // (A door that only the other room knows of is a door on both sides of the wall.)
        const s = own === SIDE.WALL && (back === SIDE.DOOR || back === SIDE.HIDDEN) ? back : own;
        if (s === SIDE.DOOR || (q >= 0 && back === SIDE.DOOR)) doors |= 1 << d;
        const shut = (k: number): boolean => k === SIDE.WALL || k === SIDE.DOOR || k === SIDE.HIDDEN;
        const high = q < 0 ? top : Math.max(top, tops[q]!);
        const tall = roofed(o, r) || (q >= 0 && roofed(o, q)) || s === SIDE.DOOR || s === SIDE.HIDDEN || (q >= 0 && back !== SIDE.WALL && shut(back));
        const up = high + (tall ? WALL : BORDER);
        if (shut(s)) {
          over[d] = up - top;
          const alone = q >= 0 && shut(back) ? 0 : 1;
          const beam = (made: number, from: number, to: number, thick: number, z1: number): void => f.beam.push(x, y, d, made, from, to, thick, alone, top, z1, cover + (q < 0 ? 2 : 0), (r * 7 + d) % 97);
          const what = tall ? MADE.WALL : MADE.BORDER;
          if (s === SIDE.WALL) beam(what, 0, 1, tall ? 0.062 : 0.045, up);
          else {
            const lift = high + DOOR;
            beam(what, 0, 0.24, 0.062, up);
            beam(what, 0.76, 1, 0.062, up);
            // A hidden one has no posts: a part of the wall with embers in its seams.
            if (s === SIDE.HIDDEN) beam(MADE.HIDDEN, 0.22, 0.78, 0.07, lift + 0.012);
            else {
              beam(MADE.POST, 0.2, 0.28, 0.095, lift + 0.05);
              beam(MADE.POST, 0.72, 0.8, 0.095, lift + 0.05);
              beam(MADE.DOOR, 0.28, 0.72, 0.055, lift);
            }
          }
        } else if (q >= 0 && shut(back)) over[d] = up - top;
        else if (q >= 0) over[d] = tops[q]! - top > 0.008 ? tops[q]! - top : -1;
      }

      let tile = 0;
      let trail = 0;
      each('terrain', (tex) => (tile = tex));
      each('trails', (tex) => (trail = tex));
      const tint = list.tintDark.length ? 1 : list.tintNoSundeath.length ? 2 : 0;
      f.piece.push(x, y, top, cover + 2 * alone4, over[0]!, over[1]!, over[2]!, over[3]!, tile, trail, tint + 4 * floorOf(map, r) + 16 * doors, map.terrain[r]!);

      const lie = top + 0.004;
      // A sign keeps inside its room, clear of the walls, and out of the way of stairs (up in the north-east) and shafts (down in the south-west).
      const ways = [false, false];
      each('upDown', (tex) => (ways[tex === L128.exitUp || tex === L128.exitClimbUp ? 0 : 1] = true));
      for (const c of ['streamIns', 'streamOuts'] as const) each(c, (tex) => f.sign.push(x, y, lie, cover, tex, WATER[0], WATER[1], WATER[2]));
      if (map.ridable[r] === RIDABLE.NOT_RIDABLE) f.inlay.push(x, y, lie, cover, -1, 0, 0, 0.075, 0.87, 0.13, 0);
      const kinds = badgesOf(map.mobFlags[r]!, map.loadFlags[r]!).slice(0, 3);
      if (kinds.length) signsAt(ways[0]!, ways[1]!, kinds.length).forEach(([u, v, half, cx, cy, has], k) => f.inlay.push(x, y, lie + 0.001, cover, kinds[k]!, u, v, half, cx, cy, k + has));
      each('dotted', (dir, color) => {
        const c = NAMED_COLORS[color]!;
        f.bead.push(x, y, lie + 0.002, cover, dir, color === NC.WALL_CLIMB ? 1 : 0, c[0], c[1], c[2]);
      });
      each('upDown', (tex, color) => {
        const c = NAMED_COLORS[color]!;
        const climb = tex === L128.exitClimbUp || tex === L128.exitClimbDown ? 1 : 0;
        f[tex === L128.exitUp || tex === L128.exitClimbUp ? 'stair' : 'shaft'].push(x, y, top, cover, climb, c[0], c[1], c[2]);
      });
      each('doors', (tex) => tex > 3 && f.hatch.push(x, y, top, cover, tex === 4 ? 1 : 0, map.doorFlags[r * DIR_COUNT + tex]! & DOOR_FLAG.HIDDEN ? 1 : 0, 0, 0));
    }
    chunks.push({ box });
    for (const p of PART_NAMES) starts[p].push(f[p].n / PARTS[p]);
  }
  return { z, chunks, parts: Object.fromEntries(PART_NAMES.map((p) => [p, { data: f[p].data.slice(), starts: starts[p] }])) as Level['parts'] };
}

/** Numbers of one cord: from, to (x, y, height), how it leaves and comes (x, y), rise, how it looks (0 as usual, 1 not to be trusted, 2 a line of the map's own), fading, r, g, b. */
export const CORD = 16;
/** Numbers of one end: x, y, height, direction (radians), form (0 a pin, 1 an arrow), r, g, b. */
export const END = 8;
export interface Cords {
  cords: Float32Array;
  ends: Float32Array;
  /** The two rooms of each cord (the map's own lines, which come last, have none), and which cord an end is of. */
  rooms: Int32Array;
  endOf: Int32Array;
}

/** Where a connection meets the side, up or down of its room (MMapper's places), and which way it goes on. */
const AT: readonly (readonly [number, number, number, number])[] = [
  [0.75, 0.88, 0, 1], [0.25, 0.12, 0, -1], [0.88, 0.75, 1, 0], [0.12, 0.25, -1, 0], [0.7, 0.76, 0, 0], [0.28, 0.25, 0, 0], [0.5, 0.5, 0, 0],
];
/** The same for the end of one that only goes there: along the edge, where no sign lies. */
const TO: readonly (readonly [number, number, number, number])[] = [
  [0.25, 0.89, 0, 1], [0.75, 0.11, 0, -1], [0.89, 0.25, 1, 0], [0.11, 0.75, -1, 0], [0.5, 0.1, 0, 0], [0.5, 0.1, 0, 0], [0.5, 0.1, 0, 0],
];

/** What MMapper draws as connections with an end on layer `z`. */
export function cordsOf(o: World, z: number, height: (room: number) => number): Cords {
  const { map } = o;
  const cords = new Floats();
  const ends = new Floats();
  const rooms: number[] = [];
  const endOf: number[] = [];
  const leads = (r: number, d: number, to: number): boolean => {
    const s = r * DIR_COUNT + d;
    for (let k = map.outStart[s]!; k < map.outStart[s + 1]!; k++) if (map.outTo[k] === to) return true;
    return false;
  };
  const cord = (r: number, q: number, d: number, e: number, oneway: boolean, fine: boolean): void => {
    if (map.z[r] !== z && map.z[q] !== z) return;
    const [dx, dy] = [map.x[q]! - map.x[r]!, map.y[q]! - map.y[r]!];
    // Between two side by side, by the sides that touch: nothing, the way is open.
    if (!oneway && map.z[r] === map.z[q] && d < 4 && dx === DX[d] && dy === DY[d] && e === (d ^ 1)) return;
    const a = AT[d]!;
    const b = (oneway ? TO : AT)[e]!;
    const p = [map.x[r]! + a[0], map.y[r]! + a[1], height(r) + 0.03];
    const w = [map.x[q]! + b[0], map.y[q]! + b[1], height(q) + 0.03];
    const far = Math.hypot(w[0]! - p[0]!, w[1]! - p[1]!);
    const c = fine ? [1, 1, 1] : [1, 0.16, 0.1];
    const reach = Math.min(0.9, 0.12 + far * 0.3);
    const k = rooms.length / 2;
    rooms.push(r, q);
    if (d < 4) endOf.push(k);
    if (oneway || e < 4) endOf.push(k);
    const up = d === 4 || e === 4 ? 0.1 : 0;
    cords.push(p[0]!, p[1]!, p[2]! + (d === 4 ? 0.2 : 0), a[2] * reach, w[0]!, w[1]!, w[2]! + (e === 4 && !oneway ? 0.2 : 0), b[2] * reach, a[3] * reach, b[3] * reach, Math.min(0.75, 0.1 + far * 0.13) + up, far, fine ? 0 : 1, c[0]!, c[1]!, c[2]!);
    if (d < 4) ends.push(p[0]!, p[1]!, p[2]! - 0.03, 0, 0, c[0]!, c[1]!, c[2]!);
    if (oneway) ends.push(w[0]!, w[1]!, w[2]! - 0.03, e < 4 ? Math.atan2(-b[3], -b[2]) : Math.atan2(w[1]! - p[1]!, w[0]! - p[0]!), 1, c[0]!, c[1]!, c[2]!);
    else if (e < 4) ends.push(w[0]!, w[1]!, w[2]! - 0.03, 0, 0, c[0]!, c[1]!, c[2]!);
  };
  for (let r = 0; r < map.roomCount; r++) {
    for (let d = 0; d < DIR_COUNT; d++) {
      const s = r * DIR_COUNT + d;
      const e = OPPOSITE[d]!;
      const is = (map.exitFlags[s]! & EXIT_FLAG.EXIT) !== 0;
      for (let k = map.outStart[s]!; k < map.outStart[s + 1]!; k++) {
        const q = map.outTo[k]!;
        const both = leads(q, e, r);
        if (!both) cord(r, q, d, e, true, is);
        else if (r <= q) cord(r, q, d, e, false, is && (map.exitFlags[q * DIR_COUNT + e]! & EXIT_FLAG.EXIT) !== 0);
      }
    }
  }
  return { cords: cords.data.slice(), ends: ends.data.slice(), rooms: Int32Array.from(rooms), endOf: Int32Array.from(endOf) };
}

/** The map's own lines and arrows (its texts are the names', labels.ts). */
export function linesOf(map: MapData, z: number, height: (x: number, y: number) => number): Cords {
  const cords = new Floats();
  const ends = new Floats();
  const im = map.infomarks;
  for (let i = 0; i < im.count; i++) {
    if (im.type[i] === INFOMARK_TYPE.TEXT || im.z1[i] !== z) continue;
    const [x, y, u, v] = [im.x1[i]!, im.y1[i]!, im.x2[i]!, im.y2[i]!].map((n) => n / INFOMARK_SCALE) as [number, number, number, number];
    const c = infomarkColor(im.type[i]!, im.cls[i]!);
    const [a, b] = [height(x, y) + 0.05, height(u, v) + 0.05];
    cords.push(x, y, a, 0, u, v, b, 0, 0, 0, 0, 0, 2, c[0], c[1], c[2]);
    if (im.type[i] === INFOMARK_TYPE.ARROW) ends.push(u, v, b - 0.04, Math.atan2(v - y, u - x), 1, c[0], c[1], c[2]);
  }
  return { cords: cords.data.slice(), ends: ends.data.slice(), rooms: new Int32Array(0), endOf: new Int32Array(0) };
}

/** The table's knowledge of what stands on it, a cell each: height of the piece (0..1 of 2 rooms), whether there is one, whether it is of the layer one is on (over or under the land). */
export function cellsOf(o: World, z: number, tops: Float32Array): Uint8Array {
  const out = new Uint8Array(o.w * o.h * 4);
  // (The land first, and in it the layer one is on.)
  for (const layer of z === 0 ? [0] : [0, z]) for (let r = 0; r < o.map.roomCount; r++) {
    if (o.map.z[r] !== layer) continue;
    const c = ((o.map.y[r]! - o.y0) * o.w + o.map.x[r]! - o.x0) * 4;
    let walls = 0;
    for (let d = 0; d < 4; d++) if ([SIDE.WALL, SIDE.DOOR, SIDE.HIDDEN].includes((o.side[r * 4 + d]! & 7) as 0)) walls |= 1 << d;
    out[c] = Math.round((tops[r]! + (roofed(o, r) ? WALL * 0.8 : BORDER * 0.5)) * 127);
    out[c + 1] = 255;
    out[c + 2] = layer !== 0 ? 255 : 0;
    out[c + 3] = walls * 16;
  }
  return out;
}
