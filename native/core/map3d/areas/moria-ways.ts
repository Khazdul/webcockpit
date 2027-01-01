// The ways up and down in Moria: for each one what is seen of it in the room (a flight the dwarves laid, a winding stair, rough steps,
// a ladder, a rope, a stairwell, a shaft, a hatch ...), by how it is climbed, its door and the room's words, and where in the room.
// Up is in the north-east and rises into light, down in the north-west and sinks into the dark, as everywhere on the map
// (stairs.ts). A way down is a true hole: the floor is left out there (`HOLE`, moria-look.ts). Pure but for its shaders.

import type { MapData } from '../../../../src/map/model';
import { type Way, stairsOf } from '../stairs';
import type { Slow } from '../slow';
import type { World } from '../world';
import { MORIA_GLSL } from './moria-glsl';
import { type Cells, FINE, noise } from './moria-plan';
import { MADE, Shape, box } from './moria-things';
import { flat, tells } from '../told';

const { stone, metal, iron, rock, wood } = MADE;
/** What only these are made of: a step that was laid, one that was hewn, rope, foam, nothing but dark. */
const OF = { tread: 20, hewn: 21, rope: 22, foam: 23, dark: 24 } as const;

/** Half the opening in the floor, at size 1; all of a thing keeps within REACH. */
export const HOLE = 0.13;
export const REACH = 0.16;
/** How far down one sees. */
const DEEP = -0.5;

type V = readonly [number, number, number];
type P = readonly [x: number, y: number];

/** A ring of points round the middle; `rough`: how uneven. */
const ring = (r: number, n = 16, rough = 0): P[] => Array.from({ length: n }, (_, k) => {
  const a = ((k + 0.5) / n) * 2 * Math.PI, q = r * (1 - rough * noise(k * 5.3 + 1.1, r * 90));
  return [q * Math.cos(a), q * Math.sin(a)];
});
const SQUARE: readonly P[] = [[-HOLE, -HOLE], [HOLE, -HOLE], [HOLE, HOLE], [-HOLE, HOLE]];
/** The hole itself: its sides, seen from within, and the dark at its bottom. */
function sunk(s: Shape, at: readonly P[], made: number): Shape {
  for (let k = 0; k < at.length; k++) {
    const [[x, y], [x1, y1]] = [at[k]!, at[(k + 1) % at.length]!];
    for (const [z, z1] of [[0, -0.12], [-0.12, -0.28], [-0.28, DEEP]] as const) s.face(made, [x1, y1, z], [x, y, z], [x, y, z1], [x1, y1, z1]);
  }
  return s.face(OF.dark, ...at.map(([x, y]): V => [x, y, DEEP]));
}
/** From the square opening in the floor in to these points, a little raised there; and a rim round it. */
function rimmed(s: Shape, at: readonly P[], made: number, high: number, wide: number): Shape {
  const n = at.length;
  const square = ([x, y]: P): P => { const k = (HOLE + 0.004) / Math.max(Math.abs(x), Math.abs(y)); return [x * k, y * k]; };
  const corner = (a: P, b: P): P | null => (Math.abs(Math.abs(a[0]) - Math.abs(b[0])) < 1e-6 && Math.abs(Math.abs(a[1]) - Math.abs(b[1])) < 1e-6) || Math.abs(a[0] - b[0]) < 1e-6 || Math.abs(a[1] - b[1]) < 1e-6 ? null : [Math.sign(a[0] + b[0]) * (HOLE + 0.004), Math.sign(a[1] + b[1]) * (HOLE + 0.004)];
  for (let k = 0; k < n; k++) {
    const [a, b] = [at[k]!, at[(k + 1) % n]!];
    const [c, d] = [square(a), square(b)];
    const m = corner(c, d);
    s.face(made, ...[a, c, ...(m ? [m] : []), d, b].map(([x, y]): V => [x, y, 0.002]));
    // (The rim: up on its inside, and down again outside.)
    const out = ([x, y]: P, by: number): P => { const l = Math.hypot(x, y); return [(x * (l + by)) / l, (y * (l + by)) / l]; };
    const h = high * (made === rock ? 0.35 + 1.1 * noise(k * 3.1, 7.7) : 1);
    const [e, f] = [out(a, wide), out(b, wide)];
    s.face(made, [b[0], b[1], 0], [b[0], b[1], h], [a[0], a[1], h], [a[0], a[1], 0]);
    s.face(made, [a[0], a[1], h], [b[0], b[1], h], [f[0], f[1], h * 0.8], [e[0], e[1], h * 0.8]);
    s.face(made, [e[0], e[1], 0], [e[0], e[1], h * 0.8], [f[0], f[1], h * 0.8], [f[0], f[1], 0]).face(made, [f[0], f[1], 0], [f[0], f[1], h * 0.8], [e[0], e[1], h * 0.8], [e[0], e[1], 0]);
  }
  return s;
}
/** A bar from one point to another, square, `w` its half width. */
function pole(s: Shape, a: V, b: V, w: number, made: number): Shape {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
  const l = Math.hypot(...d) || 1;
  const u: V = Math.abs(d[0]) > 0.9 * l ? [0, w, 0] : [w, 0, 0];
  const v: V = [((d[1] * u[2] - d[2] * u[1]) / l), ((d[2] * u[0] - d[0] * u[2]) / l), ((d[0] * u[1] - d[1] * u[0]) / l)];
  const at = (q: V, i: number, j: number): V => [q[0] + i * u[0] + j * v[0], q[1] + i * u[1] + j * v[1], q[2] + i * u[2] + j * v[2]];
  const round = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
  for (let k = 0; k < 4; k++) {
    const [[i, j], [m, n]] = [round[k]!, round[(k + 1) % 4]!];
    s.face(made, at(a, i, j), at(a, m, n), at(b, m, n), at(b, i, j));
  }
  return s.face(made, ...round.map(([i, j]) => at(b, i, j)));
}
/** A ladder from the foot of it to its head. */
function rungs(s: Shape, foot: V, head: V, half: number, made: number, w = 0.011): Shape {
  const at = (x: number, t: number): V => [foot[0] + x + (head[0] - foot[0]) * t, foot[1] + (head[1] - foot[1]) * t, foot[2] + (head[2] - foot[2]) * t];
  for (const x of [-half, half]) pole(s, at(x, 0), at(x, 1), w, made);
  const n = Math.max(3, Math.round(Math.hypot(head[1] - foot[1], head[2] - foot[2]) / 0.062));
  for (let k = 0; k < n; k++) pole(s, at(-half, (k + 0.5) / n), at(half, (k + 0.5) / n), w * 0.8, made);
  return s;
}
/** One step of a winding stair, solid down to z0: from angle a to b, at height z. */
function wedge(s: Shape, r: number, a: number, b: number, z0: number, z: number, side: number, top: number): Shape {
  const [p, q, m]: P[] = [[r * Math.cos(a), r * Math.sin(a)], [r * Math.cos(b), r * Math.sin(b)], [r * 1.03 * Math.cos((a + b) / 2), r * 1.03 * Math.sin((a + b) / 2)]] as const;
  s.face(top, [0, 0, z], [p![0], p![1], z], [m![0], m![1], z], [q![0], q![1], z]);
  s.face(side, [p![0], p![1], z0], [m![0], m![1], z0], [m![0], m![1], z], [p![0], p![1], z]).face(side, [m![0], m![1], z0], [q![0], q![1], z0], [q![0], q![1], z], [m![0], m![1], z]);
  return s.face(side, [0, 0, z0], [p![0], p![1], z0], [p![0], p![1], z], [0, 0, z]).face(side, [q![0], q![1], z0], [0, 0, z0], [0, 0, z], [q![0], q![1], z]);
}
/** Steps that go down to the west in a square hole. */
function down(s: Shape, n: number, tread: number, side: number, uneven = 0): Shape {
  const wide = (2 * HOLE) / n;
  for (let k = 0; k < n; k++) {
    const [x1, z] = [HOLE - k * wide, -0.035 - k * 0.062];
    const x = x1 - wide - (k === n - 1 ? 0 : uneven * 0.02 * noise(k * 2.7, 3.3));
    s.face(tread, [x, -HOLE, z], [x1, -HOLE, z], [x1, HOLE, z], [x, HOLE, z]).face(side, [x, HOLE, z - 0.09], [x, -HOLE, z - 0.09], [x, -HOLE, z], [x, HOLE, z]);
  }
  return s;
}

/** An opening with a kerb, drawn on what it is in: what one sees in it, and a ladder's head. */
function gap(within: number, ladder: number): Float32Array {
  const s = new Shape().face(within, [-0.10, -0.10, 0.006], [0.10, -0.10, 0.006], [0.10, 0.10, 0.006], [-0.10, 0.10, 0.006]);
  for (const y of [-1, 1]) box(s, 0.135, 0.017, 0, 0.036, stone, 0, y * 0.117);
  for (const x of [-1, 1]) box(s, 0.017, 0.10, 0, 0.036, stone, x * 0.117);
  return rungs(s, [0, -0.10, 0.012], [0, 0.10, 0.012], 0.055, ladder, 0.012).done();
}

/** Up: rises to the north. Down: sinks. Each keeps within REACH of its middle, the floor at 0. */
export const KINDS = {
  /** Broad steps between two low walls. */
  flight: () => {
    const s = new Shape();
    for (let k = 0; k < 6; k++) {
      const [y, z] = [-REACH + (k + 0.5) * (REACH / 3), 0.030 + k * 0.052];
      box(s, 0.112, REACH / 6, 0, z, OF.tread, 0, y);
      for (const x of [-0.134, 0.134]) box(s, 0.024, REACH / 6, 0, z + 0.042, stone, x, y);
    }
    for (const x of [-0.134, 0.134]) box(s, 0.027, 0.027, 0, 0.115, stone, x, -REACH + 0.02), box(s, 0.020, 0.020, 0.115, 0.135, metal, x, -REACH + 0.02);
    return s.done();
  },
  /** A stair that winds up round its post. */
  winding: () => {
    const s = new Shape();
    for (let k = 0; k < 13; k++) wedge(s, 0.155, -2.2 + k * 0.44, -2.2 + (k + 1) * 0.44, 0, 0.026 + k * 0.029, stone, OF.tread);
    return s.turned(8, [[0.032, 0, stone], [0.032, 0.47, stone], [0.040, 0.475, metal], [0.030, 0.50, metal]]).done();
  },
  /** Rough steps hewn in the rock. */
  hewn: () => {
    const s = new Shape();
    for (let k = 0; k < 5; k++) {
      const [q, w] = [noise(k * 4.1, 2.2) - 0.5, 0.135 - 0.008 * k];
      const [y, y1, z] = [-0.155 + k * 0.062, 0.155, 0.032 + k * 0.058 + 0.012 * q];
      const [l, r] = [-w + 0.03 * q, w + 0.03 * q];
      s.face(OF.hewn, [l, y + 0.012, z], [q * 0.08, y - 0.006, z], [r, y + 0.014 * q, z], [r - 0.01, y1, z], [l + 0.01, y1, z]);
      s.face(rock, [l, y + 0.012, 0], [q * 0.08, y - 0.006, 0], [q * 0.08, y - 0.006, z], [l, y + 0.012, z]).face(rock, [q * 0.08, y - 0.006, 0], [r, y + 0.014 * q, 0], [r, y + 0.014 * q, z], [q * 0.08, y - 0.006, z]);
      s.face(rock, [r, y + 0.014 * q, 0], [r - 0.01, y1, 0], [r - 0.01, y1, z], [r, y + 0.014 * q, z]).face(rock, [l + 0.01, y1, 0], [l, y + 0.012, 0], [l, y + 0.012, z], [l + 0.01, y1, z]);
      s.face(rock, [r - 0.01, y1, 0], [l + 0.01, y1, 0], [l + 0.01, y1, z], [r - 0.01, y1, z]);
    }
    return s.done();
  },
  ladder: () => rungs(box(new Shape(), 0.12, 0.05, 0, 0.014, rock, 0, -0.04), [0, -0.09, 0], [0, 0.13, 0.46], 0.072, wood, 0.014).done(),
  /** A rope down a face of rock. */
  rope: () => {
    const s = new Shape();
    for (const [x, y, r, h] of [[-0.07, 0.09, 0.075, 0.24], [0.05, 0.10, 0.085, 0.33], [0.11, 0.06, 0.05, 0.13], [-0.11, 0.04, 0.045, 0.09]] as const) s.turned(6, [[r, 0, rock, x, y], [r * 0.95, h * 0.55, rock, x + 0.005, y], [r * 0.5, h, OF.hewn, x, y + 0.02]], x * 9);
    pole(s, [-0.005, -0.03, 0.01], [0, 0.02, 0.50], 0.011, OF.rope);
    for (let k = 0; k < 5; k++) s.turned(5, [[0.012, 0.055 + k * 0.09, OF.rope, 0, -0.026 + k * 0.009], [0.022, 0.070 + k * 0.09, OF.rope, 0, -0.025 + k * 0.009], [0.012, 0.085 + k * 0.09, OF.rope, 0, -0.024 + k * 0.009]]);
    return s.done();
  },
  /** A stairwell with a kerb on three sides. */
  well: () => {
    const s = down(sunk(new Shape(), SQUARE, stone), 6, OF.tread, stone);
    for (const y of [-1, 1]) box(s, REACH, 0.015, 0, 0.040, stone, 0, y * (HOLE + 0.015));
    box(s, 0.015, HOLE, 0, 0.040, stone, -HOLE - 0.015);
    for (const y of [-1, 1]) box(s, 0.020, 0.020, 0, 0.085, stone, HOLE + 0.010, y * (HOLE + 0.012)), box(s, 0.015, 0.015, 0.085, 0.10, metal, HOLE + 0.010, y * (HOLE + 0.012));
    return s.done();
  },
  /** One that winds down. */
  windingDown: () => {
    const at = ring(0.128);
    const s = rimmed(sunk(new Shape(), at, stone), at, stone, 0.034, 0.028);
    for (let k = 0; k < 13; k++) wedge(s, 0.126, 0.5 - (k + 1) * 0.44, 0.5 - k * 0.44, DEEP, -0.02 - k * 0.030, stone, OF.tread);
    return s.turned(8, [[0.024, DEEP, stone], [0.024, 0.03, stone], [0.030, 0.035, metal], [0.022, 0.055, metal]]).done();
  },
  /** A rough hole with steps of a kind. */
  pit: () => {
    const at = ring(0.142, 16, 0.22);
    return rimmed(down(sunk(new Shape(), SQUARE, rock), 5, OF.hewn, rock, 1), at, rock, 0.034, 0.030).done();
  },
  /** A shaft, and nothing in it. */
  shaft: () => rimmed(sunk(new Shape(), ring(0.126), stone), ring(0.126), stone, 0.045, 0.030).done(),
  /** A hole that nobody made. */
  hole: () => rimmed(sunk(new Shape(), ring(0.138, 16, 0.28), rock), ring(0.138, 16, 0.28), rock, 0.040, 0.034).done(),
  /** One goes down it by a rope that is tied to an iron stake. */
  ropeDown: () => {
    const at = ring(0.134, 16, 0.24);
    const s = rimmed(sunk(new Shape(), at, rock), at, rock, 0.036, 0.030);
    s.turned(5, [[0.016, 0, iron, 0.02, 0.145], [0.014, 0.11, iron, 0.02, 0.145]]);
    pole(pole(s, [0.02, 0.135, 0.07], [0.01, 0.085, 0.042], 0.011, OF.rope), [0.01, 0.085, 0.045], [0, 0.03, DEEP + 0.05], 0.012, OF.rope);
    return s.done();
  },
  /** A hole with a ladder in it. */
  rungsDown: () => rungs(rimmed(sunk(new Shape(), ring(0.140, 16, 0.18), rock), ring(0.140, 16, 0.18), rock, 0.030, 0.026), [0, 0.0, DEEP + 0.05], [0, 0.10, 0.12], 0.060, wood, 0.013).done(),
  /** A square one with a slab that has been lifted off it. */
  hatch: () => {
    const s = sunk(new Shape(), SQUARE, stone);
    for (const y of [-1, 1]) box(s, REACH, 0.012, 0, 0.018, stone, 0, y * (HOLE + 0.012));
    for (const x of [-1, 1]) box(s, 0.012, HOLE, 0, 0.018, stone, x * (HOLE + 0.012));
    // (It leans on the kerb behind.)
    const [y, z, y1, z1] = [0.118, 0.018, 0.175, 0.215];
    s.face(OF.tread, [-0.115, y, z], [0.115, y, z], [0.115, y1, z1], [-0.115, y1, z1]).face(stone, [0.115, y + 0.028, z], [-0.115, y + 0.028, z], [-0.115, y1 + 0.028, z1], [0.115, y1 + 0.028, z1]);
    s.face(stone, [-0.115, y1, z1], [0.115, y1, z1], [0.115, y1 + 0.028, z1], [-0.115, y1 + 0.028, z1]);
    for (const m of [-1, 1]) s.face(stone, ...(m > 0 ? ([[0.115, y, z], [0.115, y + 0.028, z], [0.115, y1 + 0.028, z1], [0.115, y1, z1]] as V[]) : ([[-0.115, y + 0.028, z], [-0.115, y, z], [-0.115, y1, z1], [-0.115, y1 + 0.028, z1]] as V[])));
    return rungs(s, [0, -0.02, DEEP + 0.05], [0, 0.07, 0.035], 0.062, wood, 0.012).done();
  },
  /** A lid in a floor that is no thicker than itself (the bridge over the Red Eye): what is under it shines up. */
  lid: () => gap(MADE.ember, iron),
  /** The same in a bridge over nothing: dark, and a ladder that goes down through it. */
  gap: () => gap(OF.dark, wood),
  /** Where water goes down: it turns round a dark eye. */
  whirl: () => {
    const s = new Shape().face(OF.dark, ...ring(0.050, 12).map(([x, y]): V => [x, y, 0.006]));
    for (let arm = 0; arm < 3; arm++) for (let k = 0; k < 9; k++) {
      const at = (t: number, w: number): V => { const [a, r] = [arm * 2.094 + t * 0.34, 0.052 + 0.0125 * t + w]; return [r * Math.cos(a), r * Math.sin(a), 0.008]; };
      const w = (t: number): number => 0.012 * (1 - t / 9) + 0.001;
      s.face(OF.foam, at(k, -w(k)), at(k, w(k)), at(k + 1, w(k + 1)), at(k + 1, -w(k + 1)));
    }
    return s.done();
  },
} as const satisfies Readonly<Record<string, () => Float32Array>>;
export type WayKind = keyof typeof KINDS;
/** For these the floor is open. */
export const OPENS: ReadonlySet<WayKind> = new Set<WayKind>(['well', 'windingDown', 'pit', 'shaft', 'hole', 'ropeDown', 'rungsDown', 'hatch']);
const RISES: ReadonlySet<WayKind> = new Set<WayKind>(['flight', 'winding', 'hewn', 'ladder', 'rope']);

const LADDER = /\b(ladders?|pitons?|rungs?)\b/i;
const STEPS = /\b(stair\w*|steps?|staircase)\b/i;
const WINDS = /\b(spiral\w*|winding|endless stair|corkscrew)\b/i;
const HATCH = /flagstone|tile|stonecap|trapdoor|hatch|floor|slab|lid|moss|cover/i;
const SHAFT = /\b(pit|holes?|shaft|airshaft|wells?|fissure|crack|chimney|crevice|drain|pipe|maelstrom|drop-off|missing)\b/i;

const waySaid = tells('way', (d) => [STEPS, LADDER, WINDS, /\bhole\b/i, SHAFT].reduce((all, re, i) => all | (re.test(flat(d)) ? 1 << i : 0), 0));

/** What is seen of a way, by its climb, its door, and the words of the two rooms. */
export function kindOf(map: MapData, w: Way, cls: string, to: number, door: string): WayKind {
  const name = `${map.names[w.room]!}. ${to < 0 ? '' : map.names[to]!}`;
  const is = waySaid(map, w.room);
  const says = (re: RegExp, bit: number): boolean => (is & bit) !== 0 || re.test(name);
  const [stairs, ladder] = [says(STEPS, 1), LADDER.test(door) || says(LADDER, 2)];
  if (cls === 'void') return w.up ? 'ladder' : 'gap';
  if (w.up) {
    if (ladder) return 'ladder';
    if (w.climb) return 'rope';
    if (cls === 'hall' && says(WINDS, 4) && stairs) return 'winding';
    if (cls === 'hall' && (stairs || !(SHAFT.test(name) || says(/\bhole\b/i, 8) || HATCH.test(door)))) return 'flight';
    // (Up through a roof: by a ladder, where people dug.)
    if (cls === 'hall' || (cls === 'mine' && !stairs)) return 'ladder';
    return 'hewn';
  }
  if (cls === 'lava') return 'lid';
  if (cls === 'water') return 'whirl';
  if (HATCH.test(door)) return 'hatch';
  if (ladder) return 'rungsDown';
  if (w.climb) return 'ropeDown';
  if (cls === 'hall' && says(WINDS, 4) && stairs) return 'windingDown';
  if (SHAFT.test(name) || (!stairs && says(SHAFT, 16))) return cls === 'hall' ? 'shaft' : 'hole';
  if (cls === 'hall') return 'well';
  return cls === 'mine' && !stairs ? 'rungsDown' : 'pit';
}

export interface Placed { room: number; cell: number; up: boolean; kind: WayKind; x: number; y: number; z: number; /** How far it is turned, against the clock. */ turn: number; size: number; stone: number; hidden: boolean }

/** Every way up or down, and where it is: as large as there is space for, out of the way of who stands in the middle. */
export function* waysOf(p: Cells, o: World, field: Float32Array): Slow<Placed[]> {
  const { map } = o;
  const all = stairsOf(o);
  const at = (x: number, y: number): number => field[Math.floor((y - p.y0) * FINE) * p.w * FINE + Math.floor((x - p.x0) * FINE)]!;
  const out: Placed[] = [];
  for (let c = 0; c < p.room.length; c++) {
    const r = p.room[c]!;
    const is = p.rooms[r];
    if (!is) continue;
    const [mx, my] = [p.x0 + (c % p.w) + 0.5, p.y0 + Math.floor(c / p.w) + 0.5];
    for (const down of [0, 1] as const) {
      const w = all.at(r, down);
      if (!w) continue;
      const slot = r * 7 + (w.up ? 4 : 5);
      const to = map.outStart[slot]! < map.outStart[slot + 1]! ? map.outTo[map.outStart[slot]!]! : -1;
      const kind = kindOf(map, w, is.cls, to, map.doorNames.get(slot) ?? '');
      const one: Placed = { room: r, cell: c, up: w.up, kind, x: mx, y: my, z: p.floor[c]!, turn: 0, size: 1, stone: is.cls === 'hall' && !is.balrog ? is.stone : 0, hidden: w.hidden };
      out.push(one);
      // On a bridge there is no other place than its middle, or by the tower that it goes to.
      if (is.cls === 'void') { Object.assign(one, w.up ? { x: mx + 0.17, z: 0, turn: -Math.PI / 2, size: 0.9 } : { x: mx - 0.02, z: 0, size: 0.85 }); continue; }
      if (is.cls === 'lava') { Object.assign(one, { x: mx, y: my + 0.17, z: -0.02 }); continue; }
      const side = w.up ? 1 : -1;
      const fits = (x: number, y: number, h: number): number => {
        let least = 9;
        for (const u of [-1, -0.5, 0, 0.5, 1]) for (const v of [-1, -0.5, 0, 0.5, 1]) least = Math.min(least, at(x + u * h, y + v * h));
        return least;
      };
      let best: readonly [score: number, x: number, y: number, size: number] | null = null;
      for (const size of p.way[c * 4] || is.road ? [1.1, 1.05, 0.95, 0.85, 0.75, 0.65] : [1.25, 1.15, 1.05, 0.95, 0.85, 0.75, 0.65]) {
        const h = REACH * size;
        // (A smaller one can be no better than this: the rest need not be tried.)
        if (best && best[0] >= size * 2 + 2 * (0.4101 - h)) break;
        // (A great road has a pillar between them.)
        for (let u = h + (is.road ? 0.055 : 0); u <= 0.4101 - h; u += 0.01) for (let v = h; v <= 0.4101 - h; v += 0.01) {
          if (best && size * 2 + u + v <= best[0]) continue;
          const clear = fits(mx + side * u, my + v, h);
          // (As large as may be, then as far off as may be.)
          const score = Math.min(0, clear) * 40 + size * 2 + u + v;
          if (!best || score > best[0] + 1e-9) best = [score, mx + side * u, my + v, size];
        }
      }
      if (best) [, one.x, one.y, one.size] = best;
      yield;
    }
  }
  return out;
}
/** Holes in the floor of a cell: x, y, half. */
export const holesOf = (all: readonly Placed[]): Map<number, (readonly [x: number, y: number, half: number])[]> => {
  const out = new Map<number, [number, number, number][]>();
  for (const w of all) if (OPENS.has(w.kind)) out.set(w.cell, [...(out.get(w.cell) ?? []), [w.x, w.y, HOLE * w.size]]);
  return out;
};
/** A list of them for the card: x, y, turned, size; height of the floor, stone, hidden, rising. */
export const waysGiven = (all: readonly Placed[], kind: WayKind): Float32Array =>
  Float32Array.from(all.filter((w) => w.kind === kind).flatMap((w) => [w.x, w.y, w.turn, w.size, w.z, w.stone, w.hidden ? 1 : 0, RISES.has(kind) ? 1 : 0]));

export const WAY_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec3 aN;
layout(location = 2) in float aMade;
layout(location = 3) in vec4 aI; // x, y, turned, size
layout(location = 4) in vec4 aJ; // height of the floor, stone, hidden, whether it rises
uniform mat4 uView;
out vec3 vP;
out vec3 vN;
flat out vec4 vOf; // made of, stone, hidden, whether it rises
out float vHigh;   // over its own floor
void main() {
  float c = cos(aI.z), s = sin(aI.z);
  vec2 q = aAt.xy * aI.w;
  vHigh = aAt.z;
  vP = vec3(aI.xy + vec2(c * q.x - s * q.y, s * q.x + c * q.y), aJ.x + aAt.z * aI.w);
  vN = vec3(c * aN.x - s * aN.y, s * aN.x + c * aN.y, aN.z);
  vOf = vec4(aMade, aJ.yzw);
  gl_Position = uView * vec4(vP, 1.0);
}`;
/** Up it is lighter for each step, as if there were light above; down it is lost in the dark. */
export const WAY_FS = /* glsl */ `#version 300 es
precision highp float;
${MORIA_GLSL}
in vec3 vP;
in vec3 vN;
flat in vec4 vOf;
in float vHigh;
out vec4 o;
void main() {
  int made = int(vOf.x + 0.5), of_ = int(vOf.y + 0.5);
  vec3 n = normalize(vN);
  vec4 a = tiled(vec2(vP.x + vP.y, vP.z) * 2.1), b = tiled(vP.xy * 1.7 + 0.3);
  vec3 c = made == ${stone} ? mix(DARK[of_], PALE[of_], 0.9) * (0.85 + 0.5 * a.b) + 0.010
    : made == ${OF.tread} ? (PALE[of_] * 1.15 + 0.045) * (0.80 + 0.4 * b.b)
    : made == ${OF.hewn} ? vec3(0.150, 0.134, 0.114) * (0.65 + 0.7 * b.b)
    : made == ${metal} ? INLAY[of_] * 0.85 : made == ${iron} ? vec3(0.105, 0.102, 0.105) * (0.7 + 0.6 * a.b)
    : made == ${rock} ? vec3(0.098, 0.089, 0.080) * (0.45 + 1.0 * a.b) * (vOf.w > 0.5 ? 1.0 : 1.0 + 1.9 * max(0.0, n.z) * step(0.004, vHigh)) : made == ${wood} ? vec3(0.300, 0.190, 0.105) * (0.75 + 0.5 * a.b)
    : made == ${OF.rope} ? vec3(0.46, 0.37, 0.23) * (0.8 + 0.4 * a.b) : made == ${OF.foam} ? vec3(0.23, 0.30, 0.32) : vec3(0.0);
  float up = smoothstep(0.0, 0.34, vHigh) * vOf.w, low = vHigh < 0.0 ? mix(1.25, 0.0, smoothstep(0.02, 0.42, -vHigh)) : 1.0;
  vec3 col = c * (lights(vP, n, 1.0, 1.0) + lampsAt(vP.xy)) * low;
  if (made == ${metal}) col += INLAY[of_] * own(vP, n) * SHINE[of_].x * 0.35;
  bool step_ = made == ${OF.tread} || made == ${OF.hewn};
  col += c * vec3(1.35, 1.22, 0.98) * up * (made == ${OF.tread} ? 1.5 * max(0.25, n.z) : step_ ? 0.9 * max(0.25, n.z) : 0.45);
  // (From afar the rim of a hole and the edges of steps are what one has to go by.)
  col *= 1.0 + 0.75 * (1.0 - smoothstep(24.0, 75.0, uPx)) * step(0.001, vHigh) * step(0.5, n.z);
  if (made == ${MADE.ember}) col = vec3(0.95, 0.24, 0.030) * (0.5 + 0.7 * b.b);
  // (In a plan it is a small dark or light spot in its room.)
  col = mix(col, planOf(cellAt(vP.xy)) * (vHigh < 0.0 ? 0.35 : vOf.w > 0.5 ? 1.9 : 0.9), 0.7 * uPlain);
  // One that is hidden is violet, as its sign.
  if (vOf.z > 0.5) col = mix(col, dot(col, vec3(0.35, 0.5, 0.15)) * vec3(1.35, 0.86, 1.95) + vec3(0.012, 0.003, 0.026) * low, 0.62);
  o = ended(col, vP);
}`;
