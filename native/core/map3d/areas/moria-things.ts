// What stands and lies in Moria's halls: rows of pillars, whole and broken, and what evil has left there (fires, torches, bones,
// fallen stone, how fouled each room is). Shapes and where they are; moria-look.ts draws them. Pure.

import { DIR_COUNT, EXIT_FLAG, type MapData } from '../../../../src/map/model';
import { burns } from '../land/crossing';
import { type Cells, DX, DY, FINE, type Lamp, WAY, noise, plazas } from './moria-plan';
import { flat, tells } from '../told';

/** What a part of a shape is made of (moria-glsl.ts `THING_FS`). */
export const MADE = { stone: 0, metal: 1, iron: 2, rock: 3, bone: 4, ember: 5, flame: 6, wood: 7, silver: 8, day: 9, ray: 10, face: 11, white: 12 } as const;
/** So many numbers a corner: place, normal, MADE. */
export const CORNER = 7;

type V = readonly [number, number, number];
export class Shape {
  readonly out: number[] = [];
  /** A face, its corners against the clock as seen from outside. */
  face(made: number, ...at: V[]): this {
    const [a, b, c] = at as [V, V, V];
    const [u, v] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]] as [number[], number[]];
    const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!] as const;
    const l = Math.hypot(...n) || 1;
    for (let k = 1; k + 1 < at.length; k++) for (const q of [at[0]!, at[k]!, at[k + 1]!]) this.out.push(...q, n[0] / l, n[1] / l, n[2] / l, made);
    return this;
  }
  /** Rings of `n` corners one over the other (how wide, how high, made of what up to there), round `x`, `y` at each height. */
  turned(n: number, rings: readonly (readonly [r: number, z: number, made: number, x?: number, y?: number])[], turn = 0): this {
    const at = (k: number, i: number): V => {
      const [r, z, , x = 0, y = 0] = rings[k]!;
      const a = ((i + turn) / n) * 2 * Math.PI;
      return [x + r * Math.cos(a), y + r * Math.sin(a), z];
    };
    for (let k = 1; k < rings.length; k++) for (let i = 0; i < n; i++) this.face(rings[k]![2], at(k - 1, i), at(k - 1, i + 1), at(k, i + 1), at(k, i));
    const top = rings.length - 1;
    this.face(rings[top]![2], ...Array.from({ length: n }, (_, i) => at(top, i)));
    return this;
  }
  /** Light that lies or hangs in the air: a face with how bright it is at each corner. */
  ray(...at: (readonly [x: number, y: number, z: number, bright: number])[]): this {
    for (let k = 1; k + 1 < at.length; k++) for (const [x, y, z, b] of [at[0]!, at[k]!, at[k + 1]!]) this.out.push(x, y, z, 0, 0, b, MADE.ray);
    return this;
  }
  /** All there is so far leans back: `by` for each room it is high. */
  leant(by: number): this {
    const { out } = this;
    for (let i = 0; i < out.length; i += CORNER) {
      out[i + 1]! += by * out[i + 2]!;
      out[i + 5]! -= by * out[i + 4]!;
      const l = Math.hypot(out[i + 3]!, out[i + 4]!, out[i + 5]!) || 1;
      for (let k = 3; k < 6; k++) out[i + k]! /= l;
    }
    return this;
  }
  done(): Float32Array {
    return Float32Array.from(this.out);
  }
}
const { stone, metal, iron, rock, bone, ember, flame, wood, silver, day, face, white } = MADE;
/** A half ring from side to side with its front at y0 and its back at y1, standing at height z; its feet go down to 0. */
const bow = (s: Shape, z: number, r0: number, r1: number, y0: number, y1: number, made: number, n = 12): Shape => {
  const at = (k: number, r: number, y: number): V => [Math.cos((k / n) * Math.PI) * r, y, z + Math.sin((k / n) * Math.PI) * r];
  for (let k = 0; k < n; k++) {
    s.face(made, at(k, r0, y0), at(k, r1, y0), at(k + 1, r1, y0), at(k + 1, r0, y0)).face(made, at(k + 1, r0, y1), at(k + 1, r1, y1), at(k, r1, y1), at(k, r0, y1));
    s.face(made, at(k, r1, y0), at(k, r1, y1), at(k + 1, r1, y1), at(k + 1, r1, y0)).face(made, at(k + 1, r0, y0), at(k + 1, r0, y1), at(k, r0, y1), at(k, r0, y0));
  }
  for (const x of [-1, 1]) box(s, (r1 - r0) / 2, (y1 - y0) / 2, 0, z, made, (x * (r0 + r1)) / 2, (y0 + y1) / 2);
  return s;
};
/** What is under a bow, filled, at y; seen from the front and from behind. */
const under = (s: Shape, z: number, r: number, y: number, made: number, n = 12): Shape => {
  const at = (k: number): V => [Math.cos((k / n) * Math.PI) * r, y, z + Math.sin((k / n) * Math.PI) * r];
  const round = [[-r, y, 0] as V, [r, y, 0] as V, ...Array.from({ length: n + 1 }, (_, k) => at(k))];
  return s.face(made, ...round).face(made, ...round.map(([a, , b]) => [a, y + 0.002, b] as V).reverse());
};
/** A line drawn on what looks to -y, through these points (x, z). */
const drawn = (s: Shape, y: number, wide: number, made: number, at: readonly (readonly [number, number])[]): Shape => {
  for (let k = 1; k < at.length; k++) {
    const [[x, z], [x1, z1]] = [at[k - 1]!, at[k]!];
    const l = Math.hypot(x1 - x, z1 - z) || 1;
    const [a, b] = [(-(z1 - z) / l) * wide, ((x1 - x) / l) * wide];
    s.face(made, [x - a, y, z - b], [x1 - a, y, z1 - b], [x1 + a, y, z1 + b], [x + a, y, z + b]);
  }
  return s;
};
const arc = (x: number, z: number, r: number, from: number, to: number, n = 14): [number, number][] => Array.from({ length: n + 1 }, (_, k) => {
  const a = (from + ((to - from) * k) / n) * Math.PI;
  return [x + r * Math.cos(a), z + r * Math.sin(a)];
});

/** How far the gates lean back, for each room they are high. */
const LEAN = 0.62;

/** `n` blocks thrown about, as wide as 1 together. */
const heap = (s: Shape, n: number, made: number, size: number, high: number): Shape => {
  for (let k = 0; k < n; k++) {
    const [a, r] = [k * 2.4 + 0.4, Math.sqrt((k + 0.4) / n)];
    const [x, y, b] = [r * Math.cos(a), r * Math.sin(a), size * (0.6 + 0.8 * noise(k * 3.7, 1.5))];
    const up = high * (0.5 + noise(k * 5.1, 8.5)) * (1.2 - 0.6 * r);
    s.turned(4 + (k % 3), [[b, 0, made, x, y], [b * 0.9, up * 0.7, made, x + 0.05, y], [b * 0.45, up, made, x + b * 0.2, y + b * 0.15]], k * 0.37);
  }
  return s;
};
/** A bar on the ground from x, y to x1, y1. */
const bar = (s: Shape, x: number, y: number, x1: number, y1: number, w: number, z: number, made: number): void => {
  const l = Math.hypot(x1 - x, y1 - y);
  const [a, b] = [(-(y1 - y) / l) * w, ((x1 - x) / l) * w];
  s.face(made, [x - a, y - b, 0.004], [x1 - a, y1 - b, 0.004], [x1, y1, z], [x, y, z]).face(made, [x1 + a, y1 + b, 0.004], [x + a, y + b, 0.004], [x, y, z], [x1, y1, z]);
};
/** An upright box about x = 0, along x. */
export const box = (s: Shape, x: number, y: number, z: number, z1: number, made: number, at = 0, aside = 0): Shape => {
  const [y0, y1] = [aside - y, aside + y];
  return s.face(made, [at - x, y0, z], [at + x, y0, z], [at + x, y0, z1], [at - x, y0, z1]).face(made, [at + x, y1, z], [at - x, y1, z], [at - x, y1, z1], [at + x, y1, z1])
    .face(made, [at + x, y0, z], [at + x, y1, z], [at + x, y1, z1], [at + x, y0, z1]).face(made, [at - x, y1, z], [at - x, y0, z], [at - x, y0, z1], [at - x, y1, z1])
    .face(made, [at - x, y0, z1], [at + x, y0, z1], [at + x, y1, z1], [at - x, y1, z1]);
};
/** A patch of light on the floor, soft at its edge. */
const lies = (s: Shape, at: readonly (readonly [number, number])[], bright: number): Shape => {
  const [mx, my] = [at.reduce((n, q) => n + q[0], 0) / at.length, at.reduce((n, q) => n + q[1], 0) / at.length];
  const ring = (k: number, b: number): [number, number, number, number][] => at.map(([x, y]) => [mx + (x - mx) * k, my + (y - my) * k, 0.006, b]);
  const [a, b] = [ring(0.72, bright), ring(1.22, 0)];
  s.ray(...a);
  for (let k = 0; k < at.length; k++) s.ray(a[k]!, b[k]!, b[(k + 1) % at.length]!, a[(k + 1) % at.length]!);
  return s;
};
/** Each kind of thing, one room high and (a pillar) as wide as its shaft is: it is made wider than it is, 1 is the shaft. */
export type Pillar = 'round' | 'tree' | 'column' | 'pier' | 'stump';
export type Thing = Pillar | 'rubble' | 'bones' | 'fire' | 'torch' | 'door' | 'frame' | 'slab' | 'tower' | 'table' | 'doors' | 'arch' | 'leaves' | Glow;
/** Light, drawn over the rest. */
export type Glow = 'shaft' | 'daylight';
export const GLOWS: ReadonlySet<string> = new Set<Glow>(['shaft', 'daylight']);
/** What does not go out in the dark above. */
const WHOLE: ReadonlySet<Thing> = new Set(['frame', 'table', 'doors', 'arch', 'leaves', 'shaft', 'daylight']);
export const THINGS: Readonly<Record<Thing, () => Float32Array>> = {
  round: () => new Shape().turned(4, [[2.1, 0, stone], [2.1, 0.030, stone], [1.7, 0.034, stone]], 0.5).turned(10, [[1.45, 0.034, stone], [1.45, 0.05, metal], [1.05, 0.062, metal], [1, 0.07, stone], [0.9, 1, stone]]).done(),
  // (Its limbs go up and out under a roof nobody sees: thick, as those of an old tree.)
  tree: () => {
    const s = new Shape().turned(9, [[2.2, 0, stone], [1.6, 0.03, stone], [1.2, 0.08, stone], [1.0, 0.18, metal], [1.1, 0.20, metal], [1.0, 0.22, stone], [1.15, 0.36, stone], [1.5, 0.46, stone]]);
    for (let k = 0; k < 6; k++) {
      const a = ((k + 0.3) / 6) * 2 * Math.PI;
      const [c, d] = [Math.cos(a), Math.sin(a)];
      s.turned(5, [[0.85, 0.36, stone, 0.6 * c, 0.6 * d], [0.72, 0.52, stone, 1.3 * c, 1.3 * d], [0.60, 0.68, stone, 2.3 * c, 2.3 * d], [0.45, 0.80, metal, 3.4 * c, 3.4 * d]]);
    }
    return s.done();
  },
  // (Of bronze, "as thick as an ancient mallorn".)
  column: () => new Shape().turned(12, [[1.35, 0, stone], [1.35, 0.03, stone], [1.18, 0.045, metal], [1.18, 0.065, metal], [1.0, 0.08, stone], [1.0, 0.24, stone], [1.08, 0.25, metal], [1.08, 0.275, metal], [1.0, 0.285, stone], [0.94, 1, stone]]).done(),
  pier: () => new Shape().turned(4, [[2.2, 0, stone], [2.2, 0.04, iron], [1.55, 0.05, iron], [1.45, 0.20, stone], [1.65, 0.205, iron], [1.65, 0.225, iron], [1.45, 0.23, iron], [1.35, 1, stone]], 0.5).done(),
  stump: () => {
    const s = new Shape().turned(4, [[2.1, 0, stone], [2.1, 0.030, stone], [1.7, 0.034, stone]], 0.5).turned(9, [[1.45, 0.034, stone], [1.45, 0.05, metal], [1.05, 0.062, metal], [1, 0.07, stone], [0.97, 0.16, stone], [0.55, 0.22, stone, 0.25, 0.1]]);
    // Two of its drums lie beside it.
    s.turned(8, [[0.95, 0, stone, 2.9, 1.4], [0.95, 0.055, stone, 2.9, 1.4]], 0.2).turned(8, [[0.9, 0, stone, 1.2, -3.0], [0.8, 0.045, stone, 1.3, -3.0]], 0.4);
    return s.done();
  },
  rubble: () => heap(new Shape(), 9, rock, 0.26, 0.10).done(),
  bones: () => {
    const s = new Shape();
    for (let k = 0; k < 9; k++) {
      const [a, r, b] = [k * 2.4, 0.2 + 0.09 * k, k * 1.9 + 0.5];
      const [x, y] = [r * Math.cos(a), r * Math.sin(a)];
      bar(s, x, y, x + 0.42 * Math.cos(b), y + 0.42 * Math.sin(b), 0.055, 0.013, bone);
    }
    for (const [x, y] of [[0.05, 0.1], [0.5, -0.35], [-0.45, -0.3]] as const) s.turned(6, [[0.12, 0.002, bone, x, y], [0.16, 0.022, bone, x, y], [0.09, 0.040, bone, x, y]]);
    return s.done();
  },
  fire: () => {
    const s = new Shape();
    for (let k = 0; k < 7; k++) s.turned(5, [[0.24, 0, rock, Math.cos(k * 0.9), Math.sin(k * 0.9)], [0.13, 0.035, rock, Math.cos(k * 0.9), Math.sin(k * 0.9)]], k * 0.3);
    s.turned(8, [[0.78, 0.004, ember], [0.35, 0.025, ember]]);
    for (const [x, y, h, w] of [[0, 0, 0.17, 0.30], [0.28, 0.12, 0.11, 0.2], [-0.2, 0.24, 0.12, 0.2], [-0.12, -0.27, 0.09, 0.2]] as const) s.turned(5, [[w, 0.015, flame, x, y], [w * 0.8, h * 0.45, flame, x, y], [0.01, h, flame, x + 0.05, y]]);
    return s.done();
  },
  // (Two leaves, bound with the quarter's metal; and one of the rock itself, for a way that is hidden.)
  door: () => {
    const s = box(box(new Shape(), 0.082, 0.020, 0, 0.215, wood, -0.085), 0.082, 0.020, 0, 0.215, wood, 0.085);
    for (const z of [0.035, 0.155]) box(s, 0.168, 0.026, z, z + 0.022, metal);
    return box(s, 0.178, 0.030, 0.215, 0.24, stone).done();
  },
  // (Round a way that goes on elsewhere on the map: two posts and a bow of stone between them.)
  frame: () => bow(new Shape(), 0.17, 0.150, 0.205, -0.035, 0.035, stone, 8).done(),
  // (Up through the whole chimney, with its stair wound round it.)
  tower: () => {
    const rings: [number, number, number][] = [];
    for (let k = 0; k <= 9; k++) rings.push([1, -2.6 + k * 0.4, stone], [1.10, -2.56 + k * 0.4, stone], [1.10, -2.51 + k * 0.4, metal], [1, -2.50 + k * 0.4, stone]);
    const s = new Shape().turned(12, rings);
    for (let k = 0; k < 40; k++) {
      const [a, b, z] = [k * 0.42, (k + 1) * 0.42, -2.1 + k * 0.064];
      const at = (r: number, t: number, h: number): V => [r * Math.cos(t), r * Math.sin(t), h];
      s.face(stone, at(0.98, a, z), at(1.42, a, z), at(1.42, b, z), at(0.98, b, z)).face(stone, at(1.42, a, z - 0.05), at(1.42, b, z - 0.05), at(1.42, b, z), at(1.42, a, z));
    }
    return s.done();
  },
  // (Cut of a single block of stone.)
  table: () => box(box(box(box(new Shape(), 0.215, 0.125, 0, 0.018, white), 0.185, 0.095, 0.018, 0.034, white), 0.160, 0.072, 0.034, 0.115, white), 0.185, 0.092, 0.115, 0.140, white).done(),
  // The western gate from within, shut, in their arch: what is drawn on them in silver outside goes through (land/gates.ts).
  // (Both gates stand square to the way, so with north up one sees them from the side: they lean back, and show their face.)
  doors: () => {
    const s = bow(new Shape(), 0.24, 0.29, 0.36, -0.05, 0.09, stone, 14);
    under(s, 0.24, 0.29, 0, face, 14);
    const y = -0.006;
    drawn(s, y, 0.0060, silver, [[0.255, 0.012], ...arc(0, 0.24, 0.255, 0, 1), [-0.255, 0.012]]);
    drawn(s, y, 0.0030, silver, [[0.225, 0.012], ...arc(0, 0.24, 0.225, 0, 1), [-0.225, 0.012]]);
    drawn(s, y, 0.0035, silver, [[0, 0.012], [0, 0.15]]);
    // Lozenges one within another where the leaves meet, and steps that go up on each side of them.
    for (const [w, h] of [[0.060, 0.115], [0.038, 0.073], [0.016, 0.031]] as const) drawn(s, y, 0.0045, silver, [[0, 0.27 - h], [w, 0.27], [0, 0.27 + h], [-w, 0.27], [0, 0.27 - h]]);
    for (const m of [-1, 1]) for (const k of [0, 1] as const) {
      const [x, d] = [0.195 - k * 0.030, 0.03 * k];
      drawn(s, y, 0.0045, silver, [[m * x, 0.012], [m * x, 0.19 - d], [m * (x - 0.040), 0.19 - d], [m * (x - 0.040), 0.13 - d], [m * (x - 0.080), 0.13 - d], [m * (x - 0.080), 0.012]]);
    }
    return s.leant(LEAN).done();
  },
  // The Great Gates from within: day in the arch, and two pillars before it.
  arch: () => {
    const s = bow(bow(new Shape(), 0.24, 0.255, 0.30, -0.05, 0.05, stone, 14), 0.24, 0.295, 0.35, -0.08, 0.05, stone, 14);
    under(s, 0.24, 0.255, 0.03, day, 14).leant(LEAN);
    for (const x of [-0.43, 0.43]) s.turned(4, [[0.062, 0, stone, x, -0.05], [0.062, 0.03, stone, x, -0.05]], 0.5).turned(10, [[0.040, 0.03, stone, x, -0.05], [0.036, 0.46, stone, x, -0.05]]).turned(4, [[0.060, 0.46, stone, x, -0.05], [0.060, 0.50, stone, x, -0.05]], 0.5);
    return s.done();
  },
  // (Its two bronze leaves, open.)
  leaves: () => {
    const s = new Shape();
    for (const m of [-1, 1]) {
      const [c, d] = [Math.cos(1.12), Math.sin(1.12)];
      // (Along the leaf from its hinge, and through it.)
      const at = (u: number, v: number, z: number): V => [m * (0.25 - u * c + v * d), -0.05 - u * d - v * c, z];
      const board = (u: number, u1: number, v: number, z: number, z1: number, made: number): void => {
        const f = (...q: V[]): void => void s.face(made, ...(m > 0 ? q : q.reverse()));
        f(at(u, -v, z), at(u, -v, z1), at(u1, -v, z1), at(u1, -v, z));
        f(at(u1, v, z), at(u1, v, z1), at(u, v, z1), at(u, v, z));
        f(at(u, -v, z1), at(u, v, z1), at(u1, v, z1), at(u1, -v, z1));
        f(at(u1, -v, z), at(u1, -v, z1), at(u1, v, z1), at(u1, v, z));
      };
      board(0, 0.24, 0.010, 0.01, 0.40, stone);
      for (const z of [0.05, 0.20, 0.34]) board(0.004, 0.236, 0.014, z, z + 0.024, metal);
      board(0.205, 0.236, 0.013, 0.01, 0.40, metal);
    }
    return s.done();
  },
  // Down a shaft high in the eastern wall: the light on the floor, and that which hangs in the air above it.
  shaft: () => {
    const s = new Shape();
    // (One within the other, so that it is soft: it falls slanting from high in the east, and is wider the further down.)
    for (let k = 1; k <= 8; k++) {
      const q = k / 8;
      const low = ([[-0.30, -0.20], [0.26, -0.20], [0.26, 0.20], [-0.30, 0.20]] as const).map(([x, y]) => [x * q, y * q, 0.012, 0.022] as const);
      const high = ([[0.46, -0.08], [0.64, -0.08], [0.64, 0.08], [0.46, 0.08]] as const).map(([x, y]) => [0.55 + (x - 0.55) * q, y * q, 0.95, 0.034] as const);
      for (let i = 0; i < 4; i++) s.ray(low[i]!, low[(i + 1) % 4]!, high[(i + 1) % 4]!, high[i]!);
    }
    return s.done();
  },
  // (In by an open gate, over the floor.)
  daylight: () => {
    const s = new Shape();
    const rows = [[-0.09, 0.245, 0.20], [-0.35, 0.27, 0.16], [-0.70, 0.30, 0.08], [-1.10, 0.33, 0]] as const;
    for (let k = 1; k < rows.length; k++) {
      const [[y, w, b], [y1, w1, b1]] = [rows[k - 1]!, rows[k]!];
      s.ray([-w1 * 0.8, y1, 0.006, b1], [w1 * 0.8, y1, 0.006, b1], [w * 0.8, y, 0.006, b], [-w * 0.8, y, 0.006, b]);
      for (const m of [-1, 1]) {
        const q = [[m * w1 * 0.8, y1, 0.006, b1], [m * w1 * 1.1, y1, 0.006, 0], [m * w * 1.05, y, 0.006, 0], [m * w * 0.8, y, 0.006, b]] as const;
        s.ray(...(m > 0 ? q : [...q].reverse()));
      }
    }
    return s.done();
  },
  slab: () => box(new Shape(), 0.176, 0.034, 0, 0.255, rock).done(),
  torch: () => new Shape().turned(4, [[0.5, 0, iron], [0.12, 0.015, iron], [0.12, 0.155, iron], [0.34, 0.170, iron]]).turned(5, [[0.30, 0.165, ember], [0.26, 0.20, flame], [0.01, 0.255, flame]]).done(),
};

export interface Stands { x: number; y: number; kind: Thing; /** How wide its shaft is (half), and how high it goes. */ wide: number; high: number; stone: number; seed: number }

/** Rooms whose words speak of pillars, and of which kind (notes/lab/key-moria.md, 3). */
const range = (a: number, b: number): number[] => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const TOLD = new Map<number, Pillar>([
  ...[34285, 34297, 34305].map((e) => [e, 'tree'] as const),
  ...[34431, 34435, 34438].map((e) => [e, 'column'] as const),
  ...range(34417, 34424).map((e) => [e, 'pier'] as const),
  ...[34276, 34277, ...range(34426, 34430), ...range(36310, 36313), ...range(37246, 37253), 37444, 37445, ...range(37450, 37459), 37462].map((e) => [e, 'round'] as const),
]);

/** Has a room a way up (4) or down (5)? What is seen of it (moria-ways.ts) stands in its north-east or north-west: nothing else does. */
const leads = (map: MapData, r: number, d: 4 | 5): boolean => (map.exitFlags[r * DIR_COUNT + d]! & EXIT_FLAG.EXIT) !== 0;
/** Every pillar. */
export function pillarsOf(p: Cells, map: MapData): Stands[] {
  const out: Stands[] = [];
  // The tower in the middle of the chimney, where two rooms cross it.
  for (const e of [37771, 37452, 37521]) {
    const c = p.room.findIndex((r) => r >= 0 && map.extId[r] === e);
    if (c >= 0 && p.rooms[p.room[c + 1]!]?.cls === 'void') out.push({ x: p.x0 + (c % p.w) + 1, y: p.y0 + Math.floor(c / p.w) + 0.5, kind: 'tower', wide: 0.19, high: 1, stone: 0, seed: 0.3 });
  }
  const put = (x: number, y: number, kind: Pillar, wide: number, stone_: number, ruin: number): void => {
    const seed = noise(x * 7.3 + 0.5, y * 9.1 + 0.5);
    const broken = noise(x * 13.7 + 5.5, y * 11.3 + 2.5) < ruin;
    out.push({ x, y, kind: broken ? 'stump' : kind, wide, high: broken ? 1 : 1.25, stone: stone_, seed });
  };
  for (const [x, y, r] of plazas(p)) {
    const o = p.rooms[r];
    if (o?.cls === 'hall' && !o.balrog) put(x, y, TOLD.get(map.extId[r]!) ?? 'round', 0.075, o.stone, 0.22);
  }
  for (let c = 0; c < p.room.length; c++) {
    const r = p.room[c]!;
    const o = p.rooms[r];
    if (!o || o.cls !== 'hall' || o.balrog || o.round) continue;
    const told = TOLD.get(map.extId[r]!);
    const [x, y] = [p.x0 + (c % p.w) + 0.5, p.y0 + Math.floor(c / p.w) + 0.5];
    const way = (d: number): number => p.way[c * 4 + d]!;
    const goes = [0, 1, 2, 3].filter((d) => way(d) !== WAY.NONE);
    const ruin = /ruin|crumbl|decay|collaps|toppled|devast/i.test(map.names[r]!) ? 0.6 : 0.14;
    if (o.road) {
      // On both sides of the band, but not in a way out.
      const lies = way(2) === WAY.WIDE || way(3) === WAY.WIDE ? 2 : way(0) === WAY.WIDE || way(1) === WAY.WIDE ? 0 : -1;
      if (lies < 0) continue;
      for (const side of lies === 2 ? [0, 1] : [2, 3]) {
        if (way(side) === WAY.WIDE || way(side) === WAY.ARCH) continue;
        const at = told ? [-0.25, 0.25] : [0];
        for (const s of at) if (lies === 2 && side === 0 && s && leads(map, r, s > 0 ? 4 : 5)) continue;
        else if (lies === 0 && s >= 0 && leads(map, r, side === 2 ? 4 : 5)) continue;
        else if (way(side) === WAY.NONE || s) put(x + DX[side]! * 0.338 + (lies === 2 ? s : 0), y + DY[side]! * 0.338 + (lies === 2 ? 0 : s), told ?? 'round', told ? 0.050 : 0.041, o.stone, ruin);
      }
    } else if (told && goes.length < 4) for (const u of [-0.29, 0.29]) for (const v of [-0.29, 0.29]) if (v < 0 || !leads(map, r, u > 0 ? 4 : 5)) put(x + u, y + v, told, 0.054, o.stone, ruin);
  }
  return out;
}

/** What stands in one room alone, by its words: where in it, which way its front looks (turned so far against the clock from the south), its stone. */
const LONE: readonly (readonly [room: number, x: number, y: number, turn: number, ...of: (readonly [what: Thing, stone: number, size?: number])[]])[] = [
  // Mazarbul: its stone table in the middle, and the shaft high in the east wall that lets the day in.
  [37201, 0.47, 0.58, 0, ['table', 3], ['shaft', 0]],
  // The western gate, in the west wall.
  [34357, -0.08, 0.50, 90, ['doors', 1, 1.25]],
  // The eastern gate: two worn leaves of bronze, and the day outside.
  [17903, 1.05, 0.50, -90, ['arch', 3, 1.25], ['leaves', 12, 1.25], ['daylight', 0, 1.25]],
];
export function lonesOf(p: Cells, map: MapData): Stands[] {
  return LONE.flatMap(([room, x, y, turn, ...of]) => {
    const c = p.room.findIndex((r) => r >= 0 && map.extId[r] === room);
    return c < 0 ? [] : of.map(([kind, stone_, size = 1]) => ({ x: p.x0 + (c % p.w) + x, y: p.y0 + Math.floor(c / p.w) + y, kind, wide: size, high: size, stone: stone_, seed: (turn / 360 + 1) % 1 }));
  });
}

/** A list of them for the card: x, y, turned, how wide; how high, stone, seed. */
export const givenOf = (all: readonly Stands[], kind: Thing): Float32Array =>
  Float32Array.from(all.filter((s) => s.kind === kind).flatMap((s) => [s.x, s.y, kind === 'round' ? 0 : kind === 'pier' ? 0 : s.seed * 6.283, s.wide, s.high, s.stone, s.seed, WHOLE.has(kind) ? 1 : 0]));

/** (What stands so high that light and floor go round it.) */
const WIDE: Readonly<Partial<Record<Thing, true>>> = { round: true, tree: true, column: true, pier: true, stump: true };
/** They are in the plan too, once the walls are cut: so they throw a shadow, and what is laid in the floor goes round them. */
export function shaded(p: Cells, field: Float32Array, all: readonly Stands[], fine: number): void {
  const w = p.w * fine;
  for (const s of all) {
    if (!(s.kind in WIDE)) continue;
    const [x, y] = [(s.x - p.x0) * fine, (s.y - p.y0) * fine];
    for (let j = Math.floor(y - 8); j < y + 8; j++) for (let i = Math.floor(x - 8); i < x + 8; i++) {
      const c = j * w + i;
      const far = Math.hypot(i + 0.5 - x, j + 0.5 - y) / fine - s.wide * 1.25;
      if (field[c]! > 0) field[c] = Math.min(field[c]!, far);
    }
  }
}

const FOUL = /\b(orcs?|orcish|goblins?|trolls?|uruks?|soot\w*|filth\w*|stench|refuse|excrement|dung|blood\w*|skulls?|corpses?|defac\w+|defiled|desecrat\w*|vandal\w*|scrawl\w*|garbage|rubbish|offal|grim(e|y)|foul\w*)\b/i;
const CLEAN = /\b(untouched|undisturbed|pristine|undefiled|escaped)\b|\bno orc/i;
const FALLEN = /\b(rubble|collapsed|cave-in|debris|fallen (stones?|rocks?|pillars?|columns?|masonry)|crumbled|boulders)\b/i;
const BONES = /\b(bones?|skulls?|corpses?|skeletons?|carcass\w*)\b/i;

/** 1: no evil came there; 2: it did; 4: the rock has fallen; 8: bones. */
const fouled = tells('fouled', (d, name) => [CLEAN, FOUL, FALLEN, BONES].reduce((all, re, i) => all | (re.test(flat(`${name}. ${d}`)) ? 1 << i : 0), 0));

export interface Marks {
  /** How fouled each cell is, 0..1. */
  evil: Float32Array;
  things: Stands[];
  /** Fires and torches. */
  lamps: Lamp[];
}
/** What evil has done to each room, by its words: all of it where orcs dug, here and there in the halls, none where the words say so. */
export function marksOf(p: Cells, map: MapData, field: Float32Array): Marks {
  const evil = new Float32Array(p.room.length);
  const things: Stands[] = [];
  const lamps: Lamp[] = [];
  const at = (x: number, y: number): number => field[Math.floor((y - p.y0) * FINE) * p.w * FINE + Math.floor((x - p.x0) * FINE)]!;
  for (let c = 0; c < p.room.length; c++) {
    const r = p.room[c]!;
    const o = p.rooms[r];
    if (!o || o.cls === 'open' || o.cls === 'void') continue;
    const is = fouled(map, r);
    const clean = is & 1 || map.extId[r] === 37496;
    evil[c] = o.balrog || clean ? 0 : o.cls === 'orc' ? 0.95 : is & 2 ? 0.8 : 0.2;
    // (An arch where a hall goes on elsewhere.)
    if (o.cls === 'hall' && !o.balrog) for (const d of [0, 1, 2, 3] as const) if (p.way[c * 4 + d] === WAY.STUB) things.push({ x: p.x0 + (c % p.w) + 0.5 + DX[d] * 0.5, y: p.y0 + Math.floor(c / p.w) + 0.5 + DY[d] * 0.5, kind: 'frame', wide: 1, high: 1, stone: o.stone, seed: d > 1 ? 0.25 : 0 });
    for (const d of [0, 2] as const) {
      const way = p.way[c * 4 + d]!;
      if (way !== WAY.DOOR && way !== WAY.HIDDEN) continue;
      const next = p.rooms[p.room[c + DY[d] * p.w + DX[d]]!];
      things.push({ x: p.x0 + (c % p.w) + 0.5 + DX[d] * 0.5, y: p.y0 + Math.floor(c / p.w) + 0.5 + DY[d] * 0.5, kind: way === WAY.DOOR ? 'door' : 'slab', wide: 1, high: 1, stone: o.stone || next?.stone || 0, seed: d ? 0.25 : 0 });
    }
    if (o.balrog || o.cls === 'water' || o.cls === 'lava') continue;
    const luck = (k: number): number => noise(r * 1.37 + k * 31.7 + 0.5, k * 7.9 + 0.5);
    // In the corners, where they are in nobody's way: the best of the four first.
    const [x, y] = [p.x0 + (c % p.w) + 0.5, p.y0 + Math.floor(c / p.w) + 0.5];
    const corners = ([[-0.28, 0.27], [0.28, 0.27], [-0.28, -0.26], [0.28, -0.26]] as const).filter(([u, v]) => v < 0 || !leads(map, r, u > 0 ? 4 : 5)).map(([u, v], k) => [x + u, y + v, Math.min(0.12, at(x + u, y + v)) + 0.03 * luck(k + 2)] as const).filter((q) => q[2] > 0.075).sort((a, b) => b[2] - a[2]);
    const put = (kind: Thing, wide: number, reach = 0): void => {
      const q = corners.shift();
      if (!q) return;
      const s: Stands = { x: q[0], y: q[1], kind, wide, high: 1, stone: o.stone, seed: luck(9) };
      things.push(s);
      if (reach) lamps.push({ x: s.x, y: s.y, color: kind === 'fire' ? [0.80, 0.36, 0.10] : [0.52, 0.27, 0.09], reach });
    };
    const lit = burns(map, r);
    if (lit) put(lit, lit === 'fire' ? 0.095 : 0.045, lit === 'fire' ? 3 : 2.2);
    if (is & 4) put('rubble', 0.13);
    if (is & 8) put('bones', 0.11);
  }
  return { evil, things, lamps };
}
