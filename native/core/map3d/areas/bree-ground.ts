// The ground of Bree: a town inside a hedge at the foot of its hill, with fields round about, the Chetwood in the
// north-east, the East Road that goes on out of both gates and the Greenway across it in the west. Which cell is what,
// how high it lies and what grows there. Pure.

import type { MapData } from '../../../../src/map/model';
import type { Slow } from '../slow';
import { type World } from '../world';
import type { Ground, Plant } from './place';
import { BREE_ROOMS } from './bree-rooms';

/** Terrain (world.ts `T`; not imported: that file asks for the places). */
const [FIELD, FOREST, SHALLOW, RAPIDS, BRUSH] = [3, 4, 7, 9, 12] as const;

export type Line = readonly (readonly [x: number, y: number])[];
/** The East Road where no room is, from the gates out into the mist. */
export const WEST_ROAD: Line = [[229.2, -97.5], [226.8, -97.6], [223.4, -96.7], [219.2, -96.9], [214, -98.2], [208, -97.4], [201, -95.4]];
export const EAST_ROAD: Line = [[243.8, -97.5], [246.4, -97.8], [250, -96.5], [255, -96.7], [261, -94.8], [269, -93.6]];
/** Through the town, from gate to gate: where the carts have gone. */
export const THROUGH: Line = [[230.95, -97.5], [234.15, -97.52], [234.48, -97.3], [234.6, -96.85], [234.95, -96.55], [237.1, -96.46], [237.5, -96.6], [237.62, -97.1], [237.5, -98.5], [237.5, -100.0], [237.7, -100.42], [238.2, -100.52], [241.05, -100.5]];
/** The old North Road: grass has grown over it. */
export const GREENWAY: Line = [[222.4, -72], [221.4, -81], [219.6, -88], [219.1, -96.9], [219.9, -103], [218.4, -110], [219.4, -122]];

export const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** 0..1, the same every time. */
export const lot = (x: number, y: number, k: number): number => {
  let n = Math.imul(x + 4096, 73856093) ^ Math.imul(y + 4096, 19349663) ^ Math.imul(k + 1, 83492791);
  n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d);
  n = Math.imul(n ^ (n >>> 12), 0x297a2d39);
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296;
};
/** The same, soft from place to place. */
export function noise(x: number, y: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [a, b] = [x - i, y - j].map((t) => t * t * (3 - 2 * t)) as [number, number];
  return (lot(i, j, 7) * (1 - a) + lot(i + 1, j, 7) * a) * (1 - b) + (lot(i, j + 1, 7) * (1 - a) + lot(i + 1, j + 1, 7) * a) * b;
}
/** How far a place is from a line. */
export function off(line: Line, x: number, y: number): number {
  let d = Infinity;
  for (let i = 0; i + 1 < line.length; i++) {
    const [[ax, ay], [bx, by]] = [line[i]!, line[i + 1]!];
    const [dx, dy] = [bx - ax, by - ay];
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    d = Math.min(d, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return d;
}

// ---------------------------------------------------------------- the fields

/** A field is so long and so wide; they lie so much turned (radians). bree-glsl.ts paints the same ones. */
export const FIELDS = { long: 5.4, wide: 3.5, turn: 0.42, x: 235, y: -97 } as const;
/** Which field a place is in, and how far from its edge: along it and across. */
export function fieldAt(x: number, y: number): { i: number; j: number; end: number; side: number } {
  const { long, wide, turn } = FIELDS;
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const [px, py] = [x - FIELDS.x, y - FIELDS.y];
  const [qx, qy] = [c * px + s * py, c * py - s * px];
  const v = qy / wide + 0.22 * Math.sin(qx * 0.31 + 2);
  const j = Math.floor(v);
  const u = qx / long + 0.16 * Math.sin(qy * 0.37 + 1) + (((j % 2) + 2) % 2) * 0.46;
  const i = Math.floor(u);
  return { i, j, end: (0.5 - Math.abs(u - i - 0.5)) * long, side: (0.5 - Math.abs(v - j - 0.5)) * wide };
}

// ---------------------------------------------------------------- the hedge

/** Its course, outside every room: from the arch over the East Road in the west, round the south, to the stone wall by the east gate. */
const SOUTH: Line = [[229.3, -98.2], [229.45, -99.4], [229.9, -101], [229.9, -103.2], [229, -104.6], [227.4, -105.3], [226.5, -106.7], [226.4, -108.6], [227.3, -109.5], [229.5, -109.75], [231.6, -109.6], [232.9, -108.7], [235, -108.55], [236.4, -107.7], [236.65, -105.8], [236.8, -104.3], [237.7, -103.55], [239, -102.65], [240.2, -102.5], [241, -102.35]];
/** And from the last of the towers over the hill, down west of Westhill and back to the arch. */
const NORTH: Line = [[242.45, -97.0], [242.45, -95], [242.2, -93.4], [241.65, -92.3], [241.9, -90.6], [243.1, -89.2], [243.5, -87.9], [243.2, -86.7], [241.9, -86.3], [240.7, -85.7], [240.5, -84.4], [239.5, -83.5], [238.4, -82.6], [236.9, -82.55], [235.7, -83.2], [235.3, -84.4], [233.8, -84.9], [232, -84.5], [230.4, -84.9], [229, -85.5], [227.4, -85.55], [226, -85.6], [225.5, -86.6], [225.5, -88.4], [226.1, -89.5], [227.3, -89.9], [227.5, -91.2], [228.4, -92.1], [228.6, -93.3], [230.1, -93.7], [230.4, -94.5], [229.6, -95.3], [229.35, -96.1], [229.3, -96.8]];
/** Its two arms along the East Road from the arch to the timber wall of the gate. */
const ARMS: readonly Line[] = [[[229.4, -98.32], [230.95, -98.32]], [[230.95, -96.68], [229.4, -96.68]]];

/** The same line through the same places, without its corners: a place every `step`, and which way it goes there. */
export function soft(line: Line, step: number): { x: number; y: number; turn: number }[] {
  const fine: [number, number][] = [];
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b, c, d] = [line[Math.max(0, i - 1)]!, line[i]!, line[i + 1]!, line[Math.min(line.length - 1, i + 2)]!];
    for (let k = 0; k < 24; k++) {
      const t = k / 24;
      const at = (q: 0 | 1): number => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t);
      fine.push([at(0), at(1)]);
    }
  }
  fine.push([...line[line.length - 1]!]);
  let all = 0;
  for (let i = 1; i < fine.length; i++) all += Math.hypot(fine[i]![0] - fine[i - 1]![0], fine[i]![1] - fine[i - 1]![1]);
  const n = Math.max(1, Math.round(all / step)), each = all / n;
  const out: { x: number; y: number; turn: number }[] = [];
  let gone = -each / 2;
  for (let i = 1; i < fine.length; i++) {
    const [[ax, ay], [bx, by]] = [fine[i - 1]!, fine[i]!];
    const l = Math.hypot(bx - ax, by - ay);
    for (; gone + l >= 0 && out.length < n; gone -= each) out.push({ x: ax + ((bx - ax) * -gone) / l, y: ay + ((by - ay) * -gone) / l, turn: Math.atan2(by - ay, bx - ax) });
    gone += l;
  }
  return out;
}
/** So far lie its pieces from one another. */
export const PIECE = 0.42;
export const HEDGE = [SOUTH, NORTH, ...ARMS].flatMap((l) => soft(l, PIECE));
/** Where the hedge lies open for the East Road. */
export const OPEN = { x: 229.32, y: -97.5, half: 0.53 } as const;
/** The stone wall by the east gate: x, from y to y, on both sides of the gate and up to the towers. */
export const WALL = { x: 241, runs: [[-102.35, -101], [-100, -97]] } as const;
const RING: Line = [...SOUTH, [WALL.x, -97], ...NORTH];
/** Within the hedge? */
export function inTown(x: number, y: number): boolean {
  let is = false;
  for (let i = 0, j = RING.length - 1; i < RING.length; j = i++) {
    const [[ax, ay], [bx, by]] = [RING[i]!, RING[j]!];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) is = !is;
  }
  return is;
}
/** The line so far to the right of another: outside the hedge, which goes against the clock. */
const beside = (line: Line, far: number, step: number): Line => soft(line, step).map(({ x, y, turn }) => [x + Math.sin(turn) * far, y - Math.cos(turn) * far] as const);
/** From the middle of the hedge to the middle of its dike, and half as wide as the water is. */
const DIKE = 0.62;
export const WET = 0.2;
/** The dike: from the causeway of the East Road in the west round the south, past the stone wall, to the water under the bridge. */
export const DITCH: Line = [...beside(SOUTH, DIKE, 0.9).filter(([x, y]) => y < -98.7 && x < 241), [241.6, -103.0], [242.45, -102.5], [242.8, -101.5], [242.8, -99.6]];
/** In the north and by the road it is dry: a dip in the grass. */
export const DRY: readonly Line[] = [beside(NORTH, 0.52, 1.1).filter(([, y]) => y > -95.6), beside(SOUTH, 0.55, 0.7).filter(([, y]) => y > -98.7)];
export const WATERWAY = soft(DITCH, PIECE);
/** Where its water is painted (bree-glsl.ts): the cells it comes near. */
const WETTED = new Set(WATERWAY.flatMap((p) => [-1, 0, 1].flatMap((j) => [-1, 0, 1].map((i) => [Math.floor(p.x) + i, Math.floor(p.y) + j] as const))).filter(([x, y]) => WATERWAY.some((p) => Math.hypot(Math.max(x - p.x, 0, p.x - x - 1), Math.max(y - p.y, 0, p.y - y - 1)) < 0.6)).map(([x, y]) => `${x} ${y}`));
export const poured = (o: World, x: number, y: number): boolean => HAD.has(o.map) && WETTED.has(`${x} ${y}`);

/** Where rock comes out of Bree-hill's side, along it. */
export const LEDGES: readonly Line[] = [[[234.95, -91.0], [235.6, -90.86], [236.3, -90.98], [237.1, -90.84]], [[239.25, -91.5], [240.2, -91.35], [241.3, -91.55]], [[231.15, -91.75], [231.8, -91.45], [232.75, -91.2]]];
/** Ways that go on where the map has cells without rooms: Hill Road to Westhill, Stone Passage to Oak Hill, Mason Road to its south. */
export const TROD: readonly Line[] = [[[234.5, -92.1], [234.42, -91.4], [234.56, -90.7], [234.5, -89.95]], [[237.5, -92.1], [237.58, -91.4], [237.44, -90.7], [237.5, -89.95]], [[233.5, -101.95], [233.42, -103], [233.5, -104.05]]];

// ---------------------------------------------------------------- the land

export interface Town {
  x0: number;
  y0: number;
  w: number;
  h: number;
}
const HAD = new WeakMap<MapData, Town>();
/** The town of the map that a world was made of: null when its rooms lie elsewhere than this land was made for. */
export const townOf = (map: MapData): Town | null => HAD.get(map) ?? null;
const KNOWN = [[117079, 237, -96], [117094, 231, -98], [117071, 240, -101], [117667, 234, -90], [117728, 226, -89], [117639, 232, -108], [117717, 242, -88]] as const;

/** Where the Chetwood is: 0 none, over 0.5 trees. */
export const chetwood = (x: number, y: number): number => smooth(5, 8.5, 0.62 * (x - 243) + 0.78 * (y + 90) + 5 * (noise(x * 0.21, y * 0.21) - 0.5) + 1.6 * (noise(x * 0.7, y * 0.7 + 9) - 0.5));

export function* around(g: Ground): Slow {
  const at = (x: number, y: number): number => (y - g.y0) * g.w + x - g.x0;
  // (Another map file may have the rooms where its own layout says: then the land is as anywhere.)
  if (KNOWN.filter(([id, x, y]) => g.map.extId[g.room[at(x, y)] ?? -1] === id).length * 2 < KNOWN.length) return;
  HAD.set(g.map, { x0: g.x0, y0: g.y0, w: g.w, h: g.h });
  for (let c = 0; c < g.kind.length; c++) {
    if (c % 512 === 0) yield;
    if (g.room[c]! >= 0) continue;
    const [x, y] = [g.x0 + (c % g.w), g.y0 + Math.floor(c / g.w)];
    // (What is within the hedge is told from the fields by its terrain.)
    g.kind[c] = inTown(x + 0.5, y + 0.5) ? BRUSH : chetwood(x + 0.5, y + 0.5) > 0.5 && g.dist[c]! > 3 ? FOREST : FIELD;
  }
}
const isWet = (t: number): boolean => t >= SHALLOW && t <= RAPIDS;

/** So high is Bree-hill where people live on it, and so much more its top north of the hedge. */
const HILL = 2.15;
const TOP = 0.9;
/** Its foot goes along the East Road's houses: earlier by Hill Road, last by the mill. */
export function hill(x: number, y: number): number {
  const foot = -94.1 - 1.7 * smooth(236.4, 234.2, x) + 1.5 * smooth(237.8, 239.4, x);
  const t = Math.min(1, Math.max(0, (y - foot) / (-89.4 - foot)));
  const away = Math.hypot(Math.max(225 - x, 0, x - 243.6), Math.max(0, y + 79));
  return (HILL * (0.25 * t + 0.75 * smooth(0.40, 0.92, t)) + TOP * smooth(-86, -79, y) * smooth(222, 229, x) * smooth(244, 236, x)) * (1 - smooth(0.6, 8.5, away));
}
/** How high the land lies there, rooms. */
export function level(x: number, y: number): number {
  // (Between the hedges it is even: houses stand there.)
  const rolls = 0.55 * (noise(x * 0.16, y * 0.16) - 0.5) * smooth(0, 5, Math.max(225 - x, x - 244, y + 82, -111 - y));
  return 0.3 + rolls + hill(x, y);
}
export function heights(g: Ground, corner: Float32Array): void {
  if (!HAD.has(g.map)) return;
  const [cw, ch] = [g.w + 1, g.h + 1];
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
    let wet = 0;
    for (const [a, b] of [[0, 0], [-1, 0], [0, -1], [-1, -1]] as const) {
      const [p, q] = [i + a, j + b];
      if (p >= 0 && q >= 0 && p < g.w && q < g.h && isWet(g.kind[q * g.w + p]!)) wet = 1;
    }
    corner[j * cw + i] = level(g.x0 + i, g.y0 + j) - 0.26 * wet;
  }
}

// ---------------------------------------------------------------- the streets

/** What a street is laid with (slabs down in the town, worn cobbles on the hill); over WHOLE it goes from wall to wall, else it has grass along it. */
export const LAID = { PAVING: 1, GRAVEL: 2, SLABS: 3, SAWDUST: 4, BRICK: 5, CLAY: 6, MUD: 7, DIRT: 8, LAWN: 9, COBBLES: 10 } as const;
export const WHOLE = 16;
/** Half as wide as each is, between its verges (rooms). */
export const HALF: readonly number[] = [0, 0.42, 0.36, 0.4, 0.37, 0.4, 0.34, 0.31, 0.33, 0.5, 0.4];
const BY: Readonly<Record<string, number>> = { gravel: LAID.GRAVEL, sawdust: LAID.SAWDUST, brick: LAID.BRICK, clay: LAID.CLAY, grass: LAID.MUD, dirt: LAID.DIRT, timber: LAID.DIRT, wool: LAID.DIRT };
/** A street keeps one ground from end to end, whatever a single room's text dwells on. */
const SAME: ReadonlyMap<number, number> = new Map<number, number>([
  ...[667, 674, 675, 676, 677, 678, 679, 722, 723, 724, 725, 726, 727, 729, 712].map((r) => [117000 + r, LAID.COBBLES] as const),
  ...[711, 713, 714].map((r) => [117000 + r, LAID.CLAY] as const), ...[707, 708, 709, 710].map((r) => [117000 + r, LAID.MUD] as const),
  [117630, LAID.SLABS], [117638, LAID.CLAY],
]);
/** What a room of the town under the sky has for its floor: one of LAID, and WHOLE; 0: what its terrain says. */
export function laid(ext: number): number {
  const [kind, made] = BREE_ROOMS.get(ext) ?? [];
  if (!kind || !made) return 0;
  if (SAME.has(ext)) return SAME.get(ext)!;
  if (kind === 'green' || kind === 'hill' || kind === 'graves' || (kind === 'yard' && made === 'grass')) return LAID.LAWN;
  if (kind === 'highroad') return made === 'stone' ? LAID.PAVING : LAID.GRAVEL;
  if (kind === 'gate') return LAID.PAVING + WHOLE;
  if (kind === 'square') return (made === 'stone' ? LAID.PAVING : BY[made] ?? LAID.SLABS) + WHOLE;
  if (kind === 'yard' || kind === 'house') return (made === 'stone' ? LAID.COBBLES : BY[made] ?? LAID.DIRT) + WHOLE;
  return kind === 'street' || kind === 'lane' || kind === 'alley' ? (made === 'stone' ? LAID.SLABS : BY[made] ?? 0) : 0;
}
export const marks = (o: World, room: number): number => (HAD.has(o.map) ? laid(o.map.extId[room]!) : 0);

// ---------------------------------------------------------------- what grows

/** TONE of land/grow.ts. */
const TONES = { oak: 0, beech: 1, bush: 7, rock: 9 } as const;
/** Some trees are warmer by where they stand (land/grow.ts `unturned`): none is here. */
const still = (x: number): number => (((x * 7.31) % 1) + 1) % 1 > 0.7 ? x - 0.045 : x;
/** Farther out the mist lies over the land. */
const SEEN = 14;

export function grows(o: World, x: number, y: number, put: Plant): boolean {
  const town = HAD.get(o.map);
  if (!town) return false;
  const c = (y - o.y0) * o.w + x - o.x0;
  const room = o.room[c]!;
  if (room >= 0) return o.kind[c] !== FOREST;
  const far = o.dist[c]!;
  if (far > SEEN || isWet(o.kind[c]!)) return true;
  /** So far from every room's edge, and from water. */
  const clear = (px: number, py: number, wide: number): boolean => {
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const q = c + j * o.w + i;
      if (o.room[q]! < 0 && !isWet(o.kind[q]!)) continue;
      const [dx, dy] = [Math.max(x + i - px, 0, px - x - i - 1), Math.max(y + j - py, 0, py - y - j - 1)];
      if (Math.hypot(dx, dy) < wide) return false;
    }
    if (Math.min(off(SOUTH, px, py), off(NORTH, px, py), ...ARMS.map((l) => off(l, px, py))) < 0.3 + wide) return false;
    if (off(DITCH, px, py) < WET + 0.05 + wide || TROD.some((l) => off(l, px, py) < 0.2 + wide) || LEDGES.some((l) => off(l, px, py) < 0.1 + wide)) return false;
    return Math.min(off(WEST_ROAD, px, py), off(EAST_ROAD, px, py)) > 0.3 + wide * 0.7 && off(GREENWAY, px, py) > 0.2 + wide * 0.5;
  };
  const tree = (px: number, py: number, k: number, size: number): void => {
    const s = lot(x, y, k), t = lot(x, y, k + 1);
    if (clear(px, py, size * 0.8)) put('oak', still(px), py, s * 40, size, size, size * (0.95 + 0.25 * t), (t > 0.5 ? TONES.beech : TONES.oak) + 0.6 * lot(x, y, k + 2));
  };
  if (o.kind[c] === FOREST) {
    for (let k = 0; k < 7; k++) {
      const [px, py] = [x + (((k * 2) % 5) + lot(x, y, k * 4 + 20)) / 5.5, y + (k + lot(x, y, k * 4 + 21)) / 7.2];
      tree(px, py, k * 4 + 22, 0.34 + 0.2 * lot(x, y, k + 70));
    }
    return true;
  }
  if (o.kind[c] === BRUSH) {
    // Behind the houses: bushes, a small apple tree here and there, and on the hill's side stones that come through the grass.
    const steep = Math.abs(hill(x + 0.5, y + 1) - hill(x + 0.5, y));
    for (let k = 0; k < 6; k++) {
      const [a, b, s, v] = [lot(x, y, k * 6 + 300), lot(x, y, k * 6 + 301), lot(x, y, k * 6 + 302), lot(x, y, k * 6 + 303)];
      const [px, py] = [x + a, y + b];
      if (k < 1 && v < 0.55) { if (clear(px, py, 0.2)) put('oak', still(px), py, s * 40, 0.2 + 0.07 * s, 0.2 + 0.07 * s, 0.2 + 0.09 * s, TONES.beech + 0.6 * v); }
      else if (steep > 0.3 && v < 0.3) { if (clear(px, py, 0.1)) put('rock', px, py, s * 6.28, 0.07 + 0.08 * s, 0.06 + 0.06 * s, 0.05 + 0.05 * s, TONES.rock + v); }
      else if (v < 0.62 && clear(px, py, 0.12)) put('bush', px, py, s * 6.28, 0.08 + 0.07 * s, 0.08 + 0.07 * s, 0.06 + 0.06 * s, TONES.bush + 0.99 * v);
    }
    return true;
  }
  // Hedgerows round the fields, with an oak here and there, and gaps where one drives in.
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    const [px, py] = [x + (i + 0.5) / 4, y + (j + 0.5) / 4];
    const f = fieldAt(px, py);
    const d = Math.min(f.end, f.side);
    if (d > 0.135) continue;
    const k = 100 + j * 4 + i;
    const row = f.side < f.end ? lot(f.i, f.j + (fieldAt(px, py + 0.4).j > f.j ? 1 : 0), 3) : 0.2 + 0.6 * lot(f.i, f.j, 4);
    if (row > 0.72 || lot(x, y, k) < 0.06) continue;
    const s = lot(x, y, k + 30);
    if (s > 0.93) tree(px, py, k + 200, 0.3 + 0.14 * lot(x, y, k + 60));
    else if (clear(px, py, 0.16)) put('bush', px, py, s * 6.28, 0.15 + 0.04 * s, 0.15 + 0.04 * s, 0.1 + 0.05 * s, TONES.bush + 0.99 * lot(x, y, k + 90));
  }
  return true;
}
