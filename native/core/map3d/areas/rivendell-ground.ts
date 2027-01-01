// The ground of Rivendell: a deep valley hidden in the moor. Its sides rise all round what one walks on, with oak and
// beech low down, dark pines above, and bare moor along the rim; the Bruinen falls into it at its head in the east and
// leaves through a gorge in the west. Which cell is what, and how high: worked out once for a map. Pure.

import type { MapData } from '../../../../src/map/model';
import type { Fall } from '../land/flow';
import type { Slow } from '../slow';
import { type World, heightAt } from '../world';
import type { Ground, Plant } from './place';
import { ROOMS } from './rivendell-rooms';

/** Terrain (world.ts `T`; not imported: that file asks for the places). */
const [FIELD, FOREST, HILLS, WATER, RAPIDS] = [3, 4, 5, 8, 9] as const;

/** The moor over the floor of the valley, rooms. */
export const MOOR = 6.4;
/** So many cells out from what one walks on the sides begin to rise; and how steeply. */
const FROM = 0.9;
const STEEP = 0.62;
/** The cliff low on the sides: how high, and how far out its foot is. */
const BAND = { high: 1.5, from: 1.0 } as const;
/** How steeply one looks down on a room at the least, where the picture's far side is counted too: so high over it, rooms a room out, may the land and what grows there reach. */
export const SIGHT = { land: 0.8, tree: 1.05 } as const;
/** Bays between the rooms up to twice this wide belong to the valley's floor. */
const BAY = 4.5;

/** The rivers where no room is: x, y, how high the water stands, how white it is; each runs from its first cell to its last. */
type Course = readonly (readonly [x: number, y: number, z: number, white: number])[];
const run = (x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, white: number): Course => {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  return Array.from({ length: n + 1 }, (_, i) => [x0 + Math.sign(x1 - x0) * i, y0 + Math.sign(y1 - y0) * i, z0 + ((z1 - z0) * i) / Math.max(1, n), white] as const);
};
/** The great fall: its lip in the moor's edge, and the pool at its foot; the water comes over it towards the south, where one sees it from. */
export const FALL = { x: 403, y: -21.5, top: 4.72, foot: 1.05 } as const;
const BRUINEN: Course = [
  ...run(424, -12, 414, -12, 5.6, 5.3, 0.2), ...run(414, -13, 411, -13, 5.3, 5.2, 0.3), ...run(410, -14, 407, -14, 5.2, 5.05, 0.4), ...run(406, -15, 405, -15, 5.0, 5.0, 0.4), ...run(404, -16, 404, -18, 4.95, 4.9, 0.4),
  [403, -18, 4.9, 0.4], [403, -19, 4.85, 0.5], [402, -20, 4.8, 0.6], [403, -20, 4.8, 0.6], [402, -21, 4.72, 0.8], [403, -21, 4.72, 0.8],
  [403, -23, 1.05, 0.9], [402, -23, 1.05, 0.9], [403, -24, 1.03, 0.8], [402, -24, 1.02, 0.8], [403, -25, 1.0, 0.5], [402, -25, 1.0, 0.6], [401, -25, 0.98, 0.6], [401, -24, 0.98, 0.6],
  [400, -24, 0.95, 0.8], [400, -25, 0.92, 0.7], [399, -24, 0.9, 0.7], [399, -25, 0.85, 0.7], [399, -26, 0.75, 0.6],
  [399, -27, 0.72, 0.6], [398, -27, 0.65, 0.5], [397, -27, 0.6, 0.5], [396, -27, 0.55, 0.4], [395, -27, 0.5, 0.4], [394, -27, 0.45, 0.6],
  [392, -27, 0, 0], [391, -27, 0, 0], [390, -27, 0, 0], [389, -27, -0.02, 0.1], [389, -26, -0.02, 0.4], [388, -26, -0.04, 0.4], [387, -26, -0.05, 0.3], [387, -25, -0.06, 0.2], [386, -25, -0.07, 0.15],
  [385, -25, -0.08, 0.1], [385, -24, -0.09, 0.1], [384, -24, -0.1, 0.1], [383, -24, -0.1, 0.1], [383, -23, -0.12, 0.1],
  ...run(381, -23, 377, -23, -0.15, -0.25, 0.25), [377, -24, -0.27, 0.35], [376, -24, -0.3, 0.4], [375, -24, -0.32, 0.4], [375, -25, -0.35, 0.4], ...run(374, -25, 368, -25, -0.38, -0.55, 0.5), [368, -26, -0.6, 0.5], ...run(367, -26, 345, -26, -0.62, -1.1, 0.4),
];
const TRIBUTARY: Course = [
  [377, -7, 1.55, 0], [377, -8, 1.52, 0], [376, -8, 1.5, 0], [376, -9, 1.48, 0], [376, -10, 1.45, 0], [376, -11, 1.4, 0.1], [376, -12, 1.32, 0.3], [375, -12, 1.28, 0.3], [375, -13, 1.15, 0.4], ...run(374, -13, 374, -20, 1.1, 0.25, 0.35),
  [374, -21, 0.12, 0.4], [375, -21, 0.05, 0.4], [375, -22, -0.05, 0.4], [376, -22, -0.15, 0.4], [376, -23, -0.24, 0.3],
];
/** From a spring under the bank down under the Graceful Bridge and along the ledges to the pool. */
const BROOK: Course = [[383, -3, 1.98, 0.3], [383, -4, 1.85, 0.3], [383, -6, 1.72, 0.2], [383, -7, 1.66, 0.2], ...run(383, -8, 378, -8, 1.6, 1.53, 0.15)];
/** Narrower than any river: out of the cliff in the east, over a terrace of the meadow, down its edge into a pool, and in bends through the grass to the brook. */
export const RILL = [[399.2, -10.5], [397.2, -10.5], [396.2, -10.72], [395.1, -10.35], [394.0, -10.62], [393.0, -10.15], [392.1, -9.72], [391.55, -9.95], [391.5, -11.0], [391.3, -11.65], [390.2, -12.05], [388.9, -11.65], [387.6, -12.02], [386.3, -11.5], [385.3, -10.7], [384.1, -10.45], [383.45, -9.4], [383.5, -7.9]] as const;
/** Where it stands in a pool: x, y. */
export const POOL = [391.35, -11.6] as const;
/** Half as wide it is, rooms. */
export const RILLS = 0.15;
/** Where it falls: x, y of the fall's middle, turned, how large. */
export const CASCADES = [{ x: 398.15, y: -10.5, turn: -Math.PI / 2, size: 0.42 }, { x: 391.5, y: -10.52, turn: 0, size: 0.44 }] as const;
/** How far a place is from it. */
export function offRill(x: number, y: number): number {
  let d = Math.hypot(x - POOL[0], y - POOL[1]) - 0.25;
  for (let i = 1; i < RILL.length; i++) {
    const [[a, b], [c, e]] = [RILL[i - 1]!, RILL[i]!], [u, v] = [c - a, e - b], t = Math.min(1, Math.max(0, ((x - a) * u + (y - b) * v) / (u * u + v * v)));
    d = Math.min(d, Math.hypot(x - a - u * t, y - b - v * t));
  }
  return d;
}
/** As far as its ragged edge ever goes. */
const WETS = RILLS + 0.17, WITHIN = [0, 0.2, 0.4, 0.6, 0.8, 1];
/** It is painted (rivendell-glsl.ts): the cells it lies in, and no more: ground that may be wet is dearer to draw. */
export const poured = (o: World, x: number, y: number): boolean => HAD.has(o.map) && !HAD.get(o.map)!.river.has((y - HAD.get(o.map)!.y0) * HAD.get(o.map)!.w + x - HAD.get(o.map)!.x0) && offRill(x + 0.5, y + 0.5) < 1.1 && WITHIN.some((a) => WITHIN.some((b) => offRill(x + a, y + b) < WETS));
/** The terrace: how high it lies over the lower meadow at a corner without a room; null: as the ground will. */
const TERRACE = { high: 2.56, low: 1.7 } as const;
const terrace = (x: number, y: number): number | null => (x < 386 || x > 397 || y > -9 || y < -12 ? null : y >= (x >= 393 ? -11 : -10) ? TERRACE.high - 0.05 * (397 - x) : TERRACE.low);
/** The great oak and the beech: rooms up in their crowns (the map's x and y). So much lower is the ground they stand on, a cell out. */
export const aloft = (x: number, y: number): boolean => x >= 369 && x <= 375 && y >= -11 && y <= 1 && !(x === 375 && y < -4);
/** The vineyards round the path through them, where no room is: 0 none, 1 in use (on the house's side), 2 given up long ago (on the pines'). */
export const vineyard = (x: number, y: number): 0 | 1 | 2 => ((y === -17 && x >= 382 && x <= 389) || (y === -18 && x >= 380 && x <= 385) ? 1 : y === -13 && x >= 381 && x <= 386 ? 2 : 0);
/** The rope bridge between the oak and the beech. */
export const ROPE = { x: 371.86, y: -7 } as const;
const CROWN = 2.45;
const DOWN = 1.25;
/** So much lower is the ground under a balcony, rooms. */
const CLIFF = 0.75;
/** Water that has rooms, and what goes over water: room, how high it stands. */
const WET: Readonly<Record<number, number>> = { 103423: 0.32, 8030: 0.34, 7987: 0, 7988: 0, 20660: 0, 8035: -0.13, 113503: 1.56, 111186: 1.78 };

/** How high the rooms lie that are not as those around them; the rest: `level`. (The valley's floor 0.3, the house's court 0.9, its upper floor and all in the north over it.) */
const HIGH: Readonly<Record<number, number>> = {
  // The trails down from the moor.
  8001: 3.5, 8000: 2.6, 7999: 1.75, 17785: 2.7, 8003: 1.7, 8002: 1.0, 18155: 1.0, 8044: 0.75, 8036: 0.5,
  7997: 0.15, 7998: 0.15, 7994: 0.4, 7995: 0.5, 7993: 0.7, 7996: 1.0, 17786: 1.1,
  8026: 4.3, 8027: 3.0, 8028: 1.95, 8029: 1.05,
  // The pier, and the way in over the bridge.
  7989: 0.12, 8037: 0.7, 113467: 1.68,
  // The hidden house by the fall.
  103424: 0.9, 103425: 1.0, 103420: 0.7, 103421: 0.75, 103422: 0.75,
};
function level(x: number, y: number): number {
  if (y <= -19) return x >= 395 ? 0.5 + 0.06 * (y + 25) : x <= 384 ? 0.85 + 0.12 * (y + 21) : 0.88 + (y > -21 ? 0.12 * (y + 21) : 0) - (y < -23 ? 0.16 * (-23 - y) : 0);
  if (y <= -13) return 1.62 + 0.05 * (y + 15);
  if (x <= 375) return CROWN;
  if (x <= 382 && y <= -9) return 1.98;
  if (x <= 386 && y <= -2) return y <= -6 ? 2.0 : 2.12 + 0.05 * (y + 5);
  return x >= 388 && y <= -8 ? 2.35 : 2.5;
}

/** 0..1, soft, the same every time. */
export function noise(x: number, y: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [a, b] = [x - i, y - j].map((t) => t * t * (3 - 2 * t)) as [number, number];
  const h = (p: number, q: number): number => {
    let n = Math.imul(p, 374761393) + Math.imul(q, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b;
}
const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** 0..1: where along the sides the low cliff stands. */
const broken = (x: number, y: number): number => smooth(0.36, 0.54, noise(x * 0.27 + 60, y * 0.27));

/** How far each cell is from those that are 0 in `at`; the rest of it is not read. (`by`: so much it grows with each cell, from what they have.) */
function away(at: Float32Array, w: number, by = 1): Float32Array {
  const d = at;
  const step = (c: number, s: number): void => {
    // (Its outermost cells are never of use.)
    d[c] = Math.min(d[c]!, (d[c - s] ?? 1e6) + by, (d[c - s * w] ?? 1e6) + by, (d[c - s * (w + 1)] ?? 1e6) + 1.4 * by, (d[c - s * (w - 1)] ?? 1e6) + 1.4 * by);
  };
  for (let c = 0; c < d.length; c++) step(c, 1);
  for (let c = d.length - 1; c >= 0; c--) step(c, -1);
  return d;
}

export interface Valley {
  x0: number;
  y0: number;
  w: number;
  h: number;
  /** By cell: how far it is out from the valley's floor (0 on it), and how high the land is there. */
  out: Float32Array;
  high: Float32Array;
  /** The rivers' cells without a room: which way they run, how white, how high. */
  river: Map<number, readonly [dx: number, dy: number, white: number, z: number]>;
  corner: Float32Array;
  /** By corner: so high may what grows there reach (SIGHT). */
  sight: Float32Array;
}
const HAD = new WeakMap<MapData, Valley>();
/** The valley of the map that a world was made of. */
export const valleyOf = (map: MapData): Valley | null => HAD.get(map) ?? null;

function* made(g: Ground): Slow<Valley> {
  const { w, h, x0, y0, room, map } = g;
  const n = w * h;
  const cell = (x: number, y: number): number => (x < x0 || y < y0 || x >= x0 + w || y >= y0 + h ? -1 : (y - y0) * w + x - x0);
  const river: Valley['river'] = new Map();
  for (const course of [BRUINEN, TRIBUTARY, BROOK]) course.forEach(([x, y, z, white], i) => {
    const c = cell(x, y);
    if (c < 0 || room[c]! >= 0) return;
    const [a, b] = [course[Math.max(0, i - 1)]!, course[Math.min(course.length - 1, i + 1)]!];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(dx, dy) || 1;
    const pace = 0.35 + 0.6 * white;
    river.set(c, [(dx / l) * pace, (dy / l) * pace, white, z]);
  });

  yield;
  // The floor: the rooms with the bays between them.
  const near = away(Float32Array.from(room, (r) => (r >= 0 ? 0 : 1e6)), w);
  const open = away(Float32Array.from(near, (d) => (d > BAY ? 0 : 1e6)), w);
  const out = away(Float32Array.from(open, (d, c) => (room[c]! >= 0 || d > BAY ? 0 : 1e6)), w);

  yield;
  // Corners: held where rooms and water are, and between them as a cloth that is stretched.
  const [cw, ch] = [w + 1, h + 1];
  const z = new Float32Array(cw * ch).fill(1.5);
  const held = new Uint8Array(cw * ch);
  const by = new Float32Array(cw * ch);
  const sum = new Float32Array(cw * ch);
  const wet = new Float32Array(cw * ch).fill(Infinity);
  const round = (c: number): number[] => { const i = c % w, j = Math.floor(c / w); return [j * cw + i, j * cw + i + 1, (j + 1) * cw + i, (j + 1) * cw + i + 1]; };
  for (let c = 0; c < n; c++) {
    const r = room[c]!;
    if (r < 0) continue;
    const id = map.extId[r]!;
    const [x, y] = [x0 + (c % w), y0 + Math.floor(c / w)];
    const v = WET[id] ?? HIGH[id] ?? level(x, y);
    for (const q of round(c)) {
      [sum[q], by[q]] = [sum[q]! + v, by[q]! + 1];
      if (WET[id] !== undefined) wet[q] = Math.min(wet[q]!, v);
    }
  }
  for (const [c, [, , , v]] of river) for (const q of round(c)) wet[q] = Math.min(wet[q]!, v);
  // (Over the great fall the water keeps its height up to the edge.)
  for (let q = 0; q < z.length; q++) {
    if (wet[q]! < Infinity) [z[q], held[q]] = [wet[q]!, 1];
    else if (by[q]) [z[q], held[q]] = [sum[q]! / by[q]!, 1];
  }
  yield;
  // Under the balconies the ground falls away: they stand on a cliff.
  for (let c = 0; c < n; c++) {
    const r = room[c]!;
    if (r < 0 || CLASS.get(map.extId[r]!) !== 'terrace' || room[c - w]! >= 0 || WET[map.extId[r]!] !== undefined) continue;
    for (const q of [(Math.floor(c / w) - 1) * cw + (c % w), (Math.floor(c / w) - 1) * cw + (c % w) + 1]) if (!held[q]) [z[q], held[q]] = [z[q + cw]! - CLIFF, 1];
  }
  for (let q = 0; q < z.length; q++) if (!held[q]) { const v = terrace(x0 + (q % cw), y0 + Math.floor(q / cw)); if (v !== null) [z[q], held[q]] = [v, 1]; }
  // The platforms are up in a tree: round them it goes down to its foot.
  for (let c = 0; c < n; c++) {
    const [i, j] = [c % w, Math.floor(c / w)];
    if (room[c]! < 0 || !aloft(x0 + i, y0 + j)) continue;
    for (let b = -1; b <= 2; b++) for (let a = -1; a <= 2; a++) { const q = (j + b) * cw + i + a; if (!held[q]) [z[q], held[q]] = [CROWN - DOWN, 1]; }
  }
  for (let s = 0; s < 90; s++) {
    if (s % 15 === 0) yield;
    const [from, to, by] = s & 1 ? [ch - 2, 0, -1] : [1, ch - 1, 1];
    for (let j = from; j !== to; j += by) for (let q = j * cw + 1; q < j * cw + cw - 1; q++) if (!held[q]) z[q] = z[q]! + 1.8 * ((z[q - 1]! + z[q + 1]! + z[q - cw]! + z[q + cw]!) / 4 - z[q]!);
  }

  // A meadow is not a floor: it goes softly up and down.
  for (let q = 0; q < z.length; q++) if (!held[q]) z[q]! += 0.34 * (noise((q % cw) * 0.55 + 21, Math.floor(q / cw) * 0.55 + 13) - 0.5);

  // The sides. Along the river they are steep: a gorge.
  const damp = away(Float32Array.from({ length: n }, (_, c) => (river.has(c) ? 0 : 1e6)), w);
  const corner = new Float32Array(z.length);
  // From whichever side one looks, the land before a room is under the line of sight to it.
  const sight = away(Float32Array.from(z, (v, q) => (by[q] ? v : 1e6)), cw, SIGHT.land);
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
    if (i === 0 && j % 8 === 0) yield;
    const q = j * cw + i;
    const [i0, i1, j0, j1] = [Math.max(0, i - 1), Math.min(w - 1, i), Math.max(0, j - 1) * w, Math.min(h - 1, j) * w];
    const mean = (of: Float32Array): number => (of[j0 + i0]! + of[j0 + i1]! + of[j1 + i0]! + of[j1 + i1]!) / 4;
    const [x, y] = [x0 + i, y0 + j];
    const d = mean(out);
    if (d <= 0 || (held[q] && wet[q] === Infinity)) {
      corner[q] = z[q]!;
      continue;
    }
    const moor = MOOR + 1.5 * (noise(x * 0.11 + 5, y * 0.11) - 0.5) + 0.7 * (noise(x * 0.31, y * 0.31 + 9) - 0.5);
    const gone = Math.max(0, d - FROM + 1.5 * (noise(x * 0.33 + 3, y * 0.33) - 0.5));
    // (Where the map ends it lies under the mist: over its edge one would look in below it.)
    const ends = smooth(1, 6, Math.min(i, j, cw - 1 - i, ch - 1 - j));
    const steep = STEEP * (0.7 + 0.7 * noise(x * 0.19 + 31, y * 0.19 + 7));
    let v = z[q]! + steep * gone;
    // Shelves and steps in it: the rock comes through.
    const step = 1.25, t = v / step + noise(x * 0.17, y * 0.17 + 40), f = t - Math.floor(t);
    v += 0.6 * step * (smooth(0.3, 0.75, f) - f) * smooth(0.4, 2, gone);
    // Low down a broken band of cliff, close to where one walks: it says that here the valley's side begins.
    const band = BAND.high * broken(x, y), foot = BAND.from + 0.9 * (noise(x * 0.4, y * 0.4 + 90) - 0.5);
    v += band * smooth(foot, foot + 0.9, d) * smooth(BAND.from + 6, BAND.from + 2, d);
    // (Soft over the rim.)
    v = moor - Math.log(1 + Math.exp((moor - v) * 1.6)) / 1.6;
    v = Math.min(v, sight[q]!);
    // The river has cut its way through.
    if (wet[q]! < Infinity) v = wet[q]!;
    else { const from = mean(damp); if (from < 5) v = Math.min(v, z[q]! + Math.max(0, from - 0.55) * (y > -21 ? 0.95 : 1.4) + 0.3); }
    corner[q] = Math.max(v * ends, held[q] ? z[q]! : -9);
  }
  yield;
  const high = Float32Array.from({ length: n }, (_, c) => round(c).reduce((s, q) => s + corner[q]!, 0) / 4);
  // (A little less: that way counts what lies aslant as farther than it is.)
  const tops = away(Float32Array.from(z, (v, q) => (by[q] ? v : 1e6)), cw, SIGHT.tree * 0.94);
  return { x0, y0, w, h, out, high, river, corner, sight: tops };
}

/** Rooms that must lie where the valley was made for. */
const KNOWN = [[8006, 391, -22], [8035, 382, -23], [7999, 380, -22], [111186, 383, -5], [8026, 400, -22], [113503, 378, -7]] as const;
/** What the cells without a room are: water, the floor's grass, woods on the sides, moor over them. */
export function* around(g: Ground): Slow {
  // (Another map file may have the rooms where its own layout says: then the land is as anywhere.)
  if (KNOWN.filter(([id, x, y]) => g.map.extId[g.room[(y - g.y0) * g.w + x - g.x0] ?? -1] === id).length * 2 < KNOWN.length) return;
  const v = yield* made(g);
  yield;
  HAD.set(g.map, v);
  for (let c = 0; c < g.kind.length; c++) {
    if (c % 4096 === 0) yield;
    if (g.room[c]! >= 0) continue;
    const of = v.river.get(c);
    if (of) {
      g.kind[c] = of[2] > 0.75 ? RAPIDS : WATER;
      continue;
    }
    const [x, y] = [g.x0 + (c % g.w), g.y0 + Math.floor(c / g.w)];
    const up = v.high[c]! + 1.3 * (noise(x * 0.4, y * 0.4 + 70) - 0.5);
    g.kind[c] = v.out[c]! < 1 ? FIELD : up > MOOR - 0.75 ? HILLS : FOREST;
  }
}
export function heights(g: Ground, corner: Float32Array): void {
  const v = HAD.get(g.map);
  if (v) corner.set(v.corner);
}
const sill = (x: number, y: number, way: number): Fall => ({ room: -1, x, y, way, high: false, wide: [0, 0] });
/** White water: at the great fall's foot, over stones where the streams go down in steps, and by the pier, down the river as everywhere. */
export const falls = ({ map }: World, told: readonly Fall[]): readonly Fall[] =>
  HAD.has(map) ? [...told.filter((f) => Math.abs(f.x - 393) > 2 || f.y > -24), { room: -1, x: 393, y: -25.5, way: 3, high: false, wide: [1, 0] }, { room: -1, x: FALL.x + 0.5, y: -22.8, way: 1, high: false, wide: [1, 0], own: true }, sill(374.5, -14, 1), sill(374.5, -18, 1)] : told;
/** Of a cell without a room that is the river's. */
export function stream({ map }: World, x: number, y: number): readonly [number, number, number] | null {
  const v = HAD.get(map);
  const of = v?.river.get((y - v.y0) * v.w + x - v.x0);
  return of ? [of[0], of[1], of[2]] : null;
}
/** What each room is (rivendell-rooms.ts), by the file's number. */
export const CLASS = new Map(ROOMS.map(([r, what]) => [r, what]));

// ---------------------------------------------------------------- what grows

/** TONE of land/grow.ts. */
const TONES = { oak: 0, beech: 32, pine: 2, spruce: 3, birch: 4, bush: 7, rock: 9 } as const;
export const lot = (x: number, y: number, k: number): number => {
  let n = Math.imul(x + 4096, 73856093) ^ Math.imul(y + 4096, 19349663) ^ Math.imul(k + 1, 83492791);
  n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d);
  n = Math.imul(n ^ (n >>> 12), 0x297a2d39);
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296;
};
/** Some trees are warmer by where they stand (land/grow.ts `unturned`): none is here. */
const still = (x: number): number => (((x * 7.31) % 1) + 1) % 1 > 0.7 ? x - 0.045 : x;
/** Oak and beech low on the sides, pines over them, thinner towards the moor, where there are only stones; a floor's groves are of birch. */
export function grows(o: World, x: number, y: number, plant: Plant): boolean {
  const v = HAD.get(o.map);
  if (!v) return false;
  const c = (y - v.y0) * v.w + x - v.x0;
  // (In the great trees there are platforms, no trees.)
  if (o.room[c]! >= 0) return aloft(x, y);
  const [out, high] = [v.out[c]!, v.high[c]!];
  // (Farther out the mist lies over the moor.)
  const far = o.dist[c]!;
  if (far > 12 || v.river.has(c)) return true;
  const { corner, w } = v;
  const q = c + Math.floor(c / w);
  const four = [corner[q]!, corner[q + 1]!, corner[q + w + 1]!, corner[q + w + 2]!];
  const fall = Math.max(...four) - Math.min(...four);
  const wet = (i: number, j: number): boolean => { const p = c + Math.sign(j) * w + Math.sign(i); return v.river.has(p) || (o.room[p]! >= 0 && WET[o.map.extId[o.room[p]!]!] !== undefined); };
  if (vineyard(x, y)) return true;
  /** Smaller, or not at all, where it would stand before a room. */
  const put: Plant = (kind, px, py, turn, sx, sy, sz, tone) => {
    const [a, b, s] = [px - x, py - y, v.sight];
    const free = (s[q]! * (1 - a) + s[q + 1]! * a) * (1 - b) + (s[q + w + 1]! * (1 - a) + s[q + w + 2]! * a) * b + 0.12 - heightAt(o, px, py);
    const fits = free / (sz * 0.95);
    if (fits >= 1) plant(kind, px, py, turn, sx, sy, sz, tone);
    else if (fits > 0.7) plant(kind, px, py, turn, sx * fits, sy * fits, sz * fits, tone);
  };
  // Round the platforms is their own crown: leaves up to the boards' edge, and hardly over it.
  let crown = false;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (o.room[c + j * w + i]! >= 0 && aloft(x + i, y + j)) crown = true;
  if (crown) {
    for (let k = 0; k < 9; k++) {
      const [a, b, s] = [((k % 3) + 0.15 + 0.7 * lot(x, y, k * 5 + 20)) / 3, (Math.floor(k / 3) + 0.15 + 0.7 * lot(x, y, k * 5 + 21)) / 3, lot(x, y, k * 5 + 23)];
      let [near, water] = [9, 9];
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (i || j) {
        const off = Math.hypot(i > 0 ? 1 - a : i < 0 ? a : 0, j > 0 ? 1 - b : j < 0 ? b : 0);
        if (o.room[c + j * w + i]! >= 0) near = Math.min(near, off);
        if (wet(i, j)) water = Math.min(water, off);
      }
      if (near < 0.17 || water < 0.42 || (Math.abs(x + a - ROPE.x) < 0.36 && Math.abs(y + b - ROPE.y) < 1.15)) continue;
      const size = 0.46 + 0.16 * s, top = CROWN + 0.1 - 0.14 * s - 0.25 * Math.max(0, near - 0.45);
      const up = Math.min(1.35, Math.max(0.36, (top - heightAt(o, x + a, y + b)) / 0.86));
      plant('oak', still(x + a), y + b, s * 40, size, size, up, (y < -7 ? TONES.beech : TONES.oak) + 0.12 + 0.4 * noise((x + a) * 0.9, (y + b) * 0.9 + 70));
    }
    return true;
  }
  // (A cell that the river has nearly to itself lies under it.)
  if (Number(wet(1, 0)) + Number(wet(-1, 0)) + Number(wet(0, 1)) + Number(wet(0, -1)) + Number(wet(1, 1)) + Number(wet(-1, -1)) + Number(wet(1, -1)) + Number(wet(-1, 1)) > 0 && out < 1) return true;
  /** Not in the water, and not over a room's edge. (Stones lie in the rill too.) */
  const clear = (a: number, b: number, wide: number, stone = false): boolean => {
    if (!stone && offRill(x + a, y + b) < wide + 0.12) return false;
    for (const [i, j, d] of [[1, 0, 1 - a], [-1, 0, a], [0, 1, 1 - b], [0, -1, b]] as const) {
      if (d < wide + 0.12 && o.room[c + j * w + i]! >= 0) return false;
      if (d < wide + 0.3 && wet(i, j)) return false;
    }
    return true;
  };
  const share = Math.min(1, Math.max(0, high / MOOR));
  const glade = noise(x * 0.23 + 11, y * 0.23 + 3);
  const floor = out < 1;
  let trees = floor ? (noise(x * 0.5, y * 0.5 + 200) > 0.56 ? 4 : lot(x, y, 1) < 0.4 ? 1 : 0) : share > 0.93 ? (lot(x, y, 1) < 0.06 ? 1 : 0) : Math.round((share > 0.8 ? 3 : 7) * (glade < 0.3 ? 0.35 : 1) + 1.5 * lot(x, y, 1));
  if (fall > 1.05) trees = Math.min(trees, 2);
  for (let k = 0; k < trees; k++) {
    const [a, b, p, s] = [lot(x, y, k * 5 + 20), lot(x, y, k * 5 + 21), lot(x, y, k * 5 + 22), lot(x, y, k * 5 + 23)];
    if (!clear(a, b, 0.22)) continue;
    // (Over 0.7 leaves turn: there is no season here.)
    const tone = 0.15 * lot(x, y, k + 90) + 0.45 * noise((x + a) * 0.6, (y + b) * 0.6 + 50);
    const size = (floor ? 0.56 : 0.42) * (0.75 + 0.6 * s * s) * (share > 0.8 ? 0.75 : 1);
    const turn = p * 40;
    if (!floor && p < smooth(0.3, 0.62, share + 0.25 * (glade - 0.5))) put('pine', x + a, y + b, turn, size * 0.86, size * 0.86, size * 1.32, (p * 3 % 1 < 0.6 ? TONES.pine : TONES.spruce) + tone);
    else if (floor && p < 0.72) put('birch', still(x + a), y + b, turn, size, size, size * 1.15, TONES.birch + tone);
    else put('oak', still(x + a), y + b, turn, size * 1.05, size * 1.05, size * (p > 0.6 ? 1.2 : 1), (p > 0.6 ? TONES.beech : TONES.oak) + tone);
  }
  if (floor ? lot(x, y, 2) < 0.3 : share < 0.86 && lot(x, y, 2) < 0.4) {
    const [a, b, s] = [lot(x, y, 200), lot(x, y, 201), lot(x, y, 202)];
    if (clear(a, b, 0.1)) put('bush', x + a, y + b, s * 6.28, 0.13 + 0.06 * s, 0.13 + 0.06 * s, 0.09 + 0.05 * s, TONES.bush + s * 0.99);
  }
  const rocks = fall > 0.95 || (floor && fall > 0.6) ? 4 : fall > 0.7 ? 2 : share > 0.86 && far < 9 && lot(x, y, 3) < 0.12 ? 2 : 0;
  for (let k = 0; k < rocks; k++) {
    const [a, b, s] = [lot(x, y, k * 5 + 300), lot(x, y, k * 5 + 301), lot(x, y, k * 5 + 302)];
    const size = 0.09 + 0.17 * s * s;
    if (clear(a, b, size * 0.7, true)) put('rock', x + a, y + b, s * 6.28, size * 1.2, size, size * (1 + 0.6 * s), TONES.rock + s * 0.99);
  }
  return true;
}
