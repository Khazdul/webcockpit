// The small things that stand in the landscape, as triangles made here: trees
// of several kinds, bushes, rocks, houses, walls and doors. Pure.
//
// A corner is 7 numbers: place, normal, part (what it is made of: P). A thing
// stands on z = 0 and is about 1 high; walls lie along x from -0.5 to 0.5.

import { SPAN } from './crossing';
import type { Kind } from './grow';
import { type Trio, trio } from './rank';

export const P = { BARK: 0, LEAF: 1, STONE: 2, PLASTER: 3, ROOF: 4, WINDOW: 5, WOOD: 6, CHIMNEY: 7 } as const;
export type V = readonly [number, number, number];

const rand = (seed: number): (() => number) => {
  let s = seed * 7919 + 13;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
};

export class Shape {
  readonly d: number[] = [];
  tri(a: V, b: V, c: V, na: V, nb: V, nc: V, part: number): this {
    for (const [p, n] of [[a, na], [b, nb], [c, nc]] as const) this.d.push(...p, ...n, part);
    return this;
  }
  flat(a: V, b: V, c: V, part: number): this {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] as const;
    const l = Math.hypot(...n) || 1;
    const m: V = [n[0] / l, n[1] / l, n[2] / l];
    return this.tri(a, b, c, m, m, m, part);
  }
  quad(a: V, b: V, c: V, d: V, part: number): this {
    return this.flat(a, b, c, part).flat(a, c, d, part);
  }
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, part: number): this {
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], part);
    this.quad([x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], part);
    this.quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], part);
    this.quad([x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], part);
    return this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], part);
  }
  /** A round lump, uneven by `rough`; its normals are the ball's: foliage. */
  lump(c: V, r: V, fine: number, rough: number, seed: number, part: number, edged = false): this {
    const g = (1 + Math.sqrt(5)) / 2;
    const v: V[] = ([[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]] as V[])
      .map((p) => norm(p));
    let f: number[][] = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    for (let i = 0; i < fine; i++) {
      const mid = new Map<number, number>();
      const half = (a: number, b: number): number => {
        const k = Math.min(a, b) * 4096 + Math.max(a, b);
        let m = mid.get(k);
        if (m === undefined) mid.set(k, (m = v.push(norm([v[a]![0] + v[b]![0], v[a]![1] + v[b]![1], v[a]![2] + v[b]![2]])) - 1));
        return m;
      };
      f = f.flatMap(([a, b, d]) => {
        const [x, y, z] = [half(a!, b!), half(b!, d!), half(d!, a!)];
        return [[a!, x, z], [b!, y, x], [d!, z, y], [x, y, z]];
      });
    }
    const next = rand(seed);
    const k = v.map(() => 1 + (next() - 0.5) * 2 * rough);
    const at = (i: number): V => [c[0] + v[i]![0] * r[0] * k[i]!, c[1] + v[i]![1] * r[1] * k[i]!, c[2] + v[i]![2] * r[2] * k[i]!];
    for (const [a, b, d] of f) {
      // What is under the ground is left out.
      if (c[2] + r[2] * Math.max(v[a!]![2], v[b!]![2], v[d!]![2]) < 0.02) continue;
      if (edged) this.flat(at(a!), at(b!), at(d!), part);
      else this.tri(at(a!), at(b!), at(d!), v[a!]!, v[b!]!, v[d!]!, part);
    }
    return this;
  }
  /** A skirt of branches: a cone with an uneven hem. */
  skirt(z0: number, z1: number, r: number, sides: number, seed: number, part: number): this {
    const next = rand(seed);
    const hem: V[] = [];
    for (let i = 0; i < sides; i++) {
      const a = ((i + next() * 0.4) / sides) * 2 * Math.PI;
      const q = r * (0.82 + 0.36 * next());
      hem.push([Math.cos(a) * q, Math.sin(a) * q, z0 + next() * 0.05]);
    }
    const up = r / (z1 - z0);
    const nz = (p: V): V => norm([p[0], p[1], Math.hypot(p[0], p[1]) * up + 0.05]);
    for (let i = 0; i < sides; i++) {
      const [a, b] = [hem[i]!, hem[(i + 1) % sides]!];
      this.tri(a, b, [0, 0, z1], nz(a), nz(b), [0, 0, 1], part);
    }
    return this;
  }
  stem(r0: number, r1: number, z: number, part: number, dx = 0, dy = 0, sides = 5): this {
    for (let i = 0; i < sides; i++) {
      const [a, b] = [(i / sides) * 2 * Math.PI, ((i + 1) / sides) * 2 * Math.PI];
      const p = (t: number, r: number, h: number): V => [Math.cos(t) * r + dx * (h / z), Math.sin(t) * r + dy * (h / z), h];
      const [na, nb]: [V, V] = [[Math.cos(a), Math.sin(a), 0], [Math.cos(b), Math.sin(b), 0]];
      this.tri(p(a, r0, 0), p(b, r0, 0), p(b, r1, z), na, nb, nb, part).tri(p(a, r0, 0), p(b, r1, z), p(a, r1, z), na, nb, na, part);
    }
    return this;
  }
  get data(): Float32Array {
    return new Float32Array(this.d);
  }
}
function norm(p: V): V {
  const l = Math.hypot(...p) || 1;
  return [p[0] / l, p[1] / l, p[2] / l];
}

export type Shapes = Readonly<Record<Kind, Trio<Float32Array>>>;

/** A crown seen as some dots: a tent of four sides, its light a ball's. */
const crown = (r: number, z0: number, z1: number, part: number): Float32Array => {
  const s = new Shape();
  const at = (i: number): V => [Math.cos(i * Math.PI / 2 + 0.6) * r, Math.sin(i * Math.PI / 2 + 0.6) * r, z0];
  for (let i = 0; i < 4; i++) {
    const [a, b] = [at(i), at(i + 1)];
    s.tri(a, b, [0, 0, z1], norm([a[0], a[1], 0.35 * r]), norm([b[0], b[1], 0.35 * r]), [0, 0, 1], part);
  }
  return s.data;
};
/** A wall along x: its two sides and its top, in `n` pieces that follow the ground. */
const bar = (n: number, half: number, z0: number, z1: number, part: number): Float32Array => {
  const s = new Shape();
  for (let i = 0; i < n; i++) {
    const [a, b] = [-0.5 + i / n, -0.5 + (i + 1) / n];
    s.quad([a, -half, z0], [b, -half, z0], [b, -half, z1], [a, -half, z1], part).quad([b, half, z0], [a, half, z0], [a, half, z1], [b, half, z1], part).quad([a, -half, z1], [b, -half, z1], [b, half, z1], [a, half, z1], part);
  }
  return s.data;
};

export function shapes(): Shapes {
  const oak = new Shape().stem(0.075, 0.045, 0.45, P.BARK)
    .lump([0, 0, 0.62], [0.36, 0.35, 0.34], 1, 0.13, 3, P.LEAF)
    .lump([0.24, 0.1, 0.48], [0.22, 0.22, 0.2], 0, 0.1, 5, P.LEAF)
    .lump([-0.18, -0.2, 0.5], [0.22, 0.22, 0.2], 0, 0.1, 8, P.LEAF).data;
  const oak2 = new Shape().lump([0, 0, 0.56], [0.4, 0.4, 0.42], 0, 0.14, 3, P.LEAF).data;
  const pine = new Shape().stem(0.05, 0.03, 0.25, P.BARK, 0, 0, 4)
    .skirt(0.13, 0.55, 0.29, 8, 2, P.LEAF).skirt(0.36, 0.78, 0.22, 7, 4, P.LEAF).skirt(0.6, 1.05, 0.14, 6, 6, P.LEAF).data;
  const pine2 = new Shape().skirt(0.08, 0.68, 0.28, 5, 2, P.LEAF).skirt(0.48, 1.05, 0.17, 4, 4, P.LEAF).data;
  const birch = new Shape().stem(0.03, 0.02, 0.5, P.BARK, 0.04, 0, 4)
    .lump([0.03, 0, 0.64], [0.2, 0.2, 0.36], 1, 0.12, 11, P.LEAF).data;
  const birch2 = new Shape().lump([0, 0, 0.6], [0.23, 0.23, 0.42], 0, 0.1, 11, P.LEAF).data;
  const gnarl = new Shape().stem(0.1, 0.05, 0.5, P.BARK, 0.1, 0.05).stem(0.05, 0.02, 0.62, P.BARK, -0.24, -0.1, 4)
    .lump([0.1, 0.04, 0.66], [0.44, 0.4, 0.2], 1, 0.2, 21, P.LEAF).lump([-0.24, -0.12, 0.62], [0.24, 0.25, 0.14], 0, 0.16, 23, P.LEAF).data;
  const gnarl2 = new Shape().lump([0, 0, 0.6], [0.48, 0.45, 0.32], 0, 0.18, 21, P.LEAF).data;
  const bush = new Shape().lump([0, 0, 0.35], [0.5, 0.45, 0.5], 0, 0.16, 31, P.LEAF).lump([0.42, 0.16, 0.24], [0.32, 0.3, 0.36], 0, 0.14, 33, P.LEAF).data;
  const bush2 = new Shape().lump([0.1, 0, 0.3], [0.6, 0.5, 0.5], 0, 0.16, 31, P.LEAF).data;
  const rock = new Shape().lump([0, 0, 0.3], [0.5, 0.42, 0.62], 0, 0.24, 41, P.STONE, true).lump([0.4, -0.2, 0.12], [0.26, 0.24, 0.3], 0, 0.2, 43, P.STONE, true).data;
  const rock2 = new Shape().lump([0, 0, 0.25], [0.55, 0.45, 0.6], 0, 0.22, 41, P.STONE, true).data;

  // A house, its door to the south (-y), its ridge along x; 1 x 1, the walls 0.42 high and the ridge at 0.86.
  const h = new Shape().box(-0.42, 0.42, -0.34, 0.34, -0.3, 0.42, P.PLASTER);
  const [e, ov, rz] = [0.49, 0.44, 0.86];
  for (const s of [-1, 1] as const) {
    const [a, b, c, d]: V[] = [[-e, s * ov, 0.36], [e, s * ov, 0.36], [e, 0, rz], [-e, 0, rz]];
    if (s < 0) h.quad(a!, b!, c!, d!, P.ROOF);
    else h.quad(b!, a!, d!, c!, P.ROOF);
    // The end wall under the ridge.
    const x = s * 0.42;
    if (s < 0) h.flat([x, 0.34, 0.42], [x, -0.34, 0.42], [x, 0, 0.8], P.PLASTER);
    else h.flat([x, -0.34, 0.42], [x, 0.34, 0.42], [x, 0, 0.8], P.PLASTER);
    // Beams at the corners.
    h.box(x - 0.025, x + 0.025, -0.36, -0.31, -0.3, 0.42, P.WOOD);
    h.box(x - 0.025, x + 0.025, 0.31, 0.36, -0.3, 0.42, P.WOOD);
  }
  h.box(0.2, 0.31, 0.06, 0.17, 0.5, 1.0, P.CHIMNEY);
  h.box(-0.09, 0.09, -0.365, -0.33, -0.2, 0.3, P.WOOD);
  for (const x of [-0.27, 0.27]) h.quad([x - 0.07, -0.345, 0.12], [x + 0.07, -0.345, 0.12], [x + 0.07, -0.345, 0.29], [x - 0.07, -0.345, 0.29], P.WINDOW);
  for (const s of [-1, 1]) {
    const [y0, y1] = s > 0 ? [-0.07, 0.07] : [0.07, -0.07];
    h.quad([s * 0.425, y0, 0.12], [s * 0.425, y1, 0.12], [s * 0.425, y1, 0.29], [s * 0.425, y0, 0.29], P.WINDOW);
  }

  // From further off without beams, and from afar its walls, its roof and a light on each side.
  const plainer = (far: boolean): Float32Array => {
    const q = new Shape();
    const [x, y, w] = [0.42, 0.34, 0.42];
    const at: V[] = [[-x, -y, -0.3], [x, -y, -0.3], [x, y, -0.3], [-x, y, -0.3]];
    for (let i = 0; i < 4; i++) {
      const [a, b] = [at[i]!, at[(i + 1) % 4]!];
      q.quad(a, b, [b[0], b[1], w], [a[0], a[1], w], P.PLASTER);
    }
    q.quad([-e, -ov, 0.36], [e, -ov, 0.36], [e, 0, rz], [-e, 0, rz], P.ROOF).quad([e, ov, 0.36], [-e, ov, 0.36], [-e, 0, rz], [e, 0, rz], P.ROOF);
    q.flat([-x, y, w], [-x, -y, w], [-x, 0, 0.8], P.PLASTER).flat([x, -y, w], [x, y, w], [x, 0, 0.8], P.PLASTER);
    if (!far) q.box(0.2, 0.31, 0.06, 0.17, 0.5, 1.0, P.CHIMNEY).quad([-0.09, -0.36, -0.2], [0.09, -0.36, -0.2], [0.09, -0.36, 0.3], [-0.09, -0.36, 0.3], P.WOOD);
    for (const u of [-0.27, 0.27]) q.quad([u - 0.07, -0.345, 0.12], [u + 0.07, -0.345, 0.12], [u + 0.07, -0.345, 0.29], [u - 0.07, -0.345, 0.29], P.WINDOW);
    for (const s of [-1, 1]) q.quad([s * 0.425, -0.07 * s, 0.12], [s * 0.425, 0.07 * s, 0.12], [s * 0.425, 0.07 * s, 0.29], [s * 0.425, -0.07 * s, 0.29], P.WINDOW);
    return q.data;
  };

  // Walls in pieces along their length, so that they can follow the ground.
  const wall = new Shape();
  for (let i = 0; i < 4; i++) wall.box(-0.5 + i / 4, -0.25 + i / 4, -0.5, 0.5, -0.25, 1, P.STONE);
  // A wall in a hall: a foot, the wall, a ledge on top.
  const hewn = new Shape();
  for (let i = 0; i < 4; i++) {
    const [a, b] = [-0.5 + i / 4, -0.25 + i / 4];
    hewn.box(a, b, -0.4, 0.4, 0, 0.88, P.STONE).box(a, b, -0.55, 0.55, 0.88, 1, P.STONE).box(a, b, -0.55, 0.55, -0.3, 0.12, P.STONE);
  }
  // Eight-sided, with a foot and a head; as wide as from -1 to 1.
  const pillar = new Shape().box(-1, 1, -1, 1, -0.2, 0.1, P.STONE).stem(0.78, 0.66, 0.86, P.STONE, 0, 0, 8).box(-0.95, 0.95, -0.95, 0.95, 0.86, 1, P.STONE);
  // A hobbit's hole: the mound, and its front towards -y: a round door in a ring of stone, a round window on each side, a chimney.
  const mound = new Shape().lump([0, 0, -0.03], [0.6, 0.56, 0.42], 2, 0.035, 51, P.PLASTER);
  const hole = new Shape();
  const disc = (x: number, y: number, z: number, r: number, part: number): void => {
    for (let i = 0; i < 14; i++) {
      const [a, b] = [(i / 14) * 2 * Math.PI, ((i + 1) / 14) * 2 * Math.PI];
      hole.flat([x, y, z], [x + Math.cos(a) * r, y, z + Math.sin(a) * r], [x + Math.cos(b) * r, y, z + Math.sin(b) * r], part);
    }
  };
  const round = (x: number, y: number, back: number, z: number, r: number, part: number): void => {
    for (let i = 0; i < 14; i++) {
      const [a, b] = [(i / 14) * 2 * Math.PI, ((i + 1) / 14) * 2 * Math.PI];
      hole.quad([x + Math.cos(a) * r, y, z + Math.sin(a) * r], [x + Math.cos(a) * r, back, z + Math.sin(a) * r], [x + Math.cos(b) * r, back, z + Math.sin(b) * r], [x + Math.cos(b) * r, y, z + Math.sin(b) * r], part);
    }
  };
  round(0, -0.585, -0.2, 0.135, 0.175, P.CHIMNEY);
  disc(0, -0.585, 0.135, 0.175, P.CHIMNEY);
  disc(0, -0.59, 0.135, 0.135, P.PLASTER);
  disc(0, -0.595, 0.135, 0.016, P.BARK);
  for (const x of [-0.3, 0.3]) {
    round(x, -0.5, -0.2, 0.15, 0.08, P.CHIMNEY);
    disc(x, -0.5, 0.15, 0.08, P.CHIMNEY);
    disc(x, -0.505, 0.15, 0.058, P.WINDOW);
  }
  hole.box(0.12, 0.21, 0.06, 0.15, 0.2, 0.54, P.CHIMNEY);
  const crag = new Shape();
  const n = 6;
  const ring = [[-0.5, -0.4], [-0.44, 0.45], [-0.2, 0.95], [0.18, 1], [0.44, 0.5], [0.5, -0.4]] as const;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j + 1 < ring.length; j++) {
      const [a, b] = [ring[j]!, ring[j + 1]!];
      const [x, y] = [-0.5 + i / n, -0.5 + (i + 1) / n];
      crag.quad([x, a[0], a[1]], [x, b[0], b[1]], [y, b[0], b[1]], [y, a[0], a[1]], P.STONE);
    }
  }
  const turned = new Float32Array(crag.d.length);
  // (Wound the other way: outwards.)
  for (let t = 0; t < crag.d.length; t += 21) {
    for (let v = 0; v < 3; v++) for (let q = 0; q < 7; q++) turned[t + v * 7 + q] = crag.d[t + (2 - v) * 7 + q]! * (q > 2 && q < 6 ? -1 : 1);
  }
  const door = new Shape().box(-0.5, -0.36, -0.7, 0.7, -0.2, 1.15, P.STONE).box(0.36, 0.5, -0.7, 0.7, -0.2, 1.15, P.STONE)
    .box(-0.36, 0.36, -0.28, 0.28, -0.2, 0.98, P.WOOD).box(-0.52, 0.52, -0.6, 0.6, 1.02, 1.2, P.WOOD).data;
  const slab = new Shape().box(-0.47, 0.47, -0.47, 0.47, -0.12, 0, P.STONE).data;

  // Bridges lie along x, their deck's ends at z = 0 and its middle an arch (1) higher.
  const arc = (x: number): number => 1 - (x / SPAN) ** 2;
  const span = (x0: number, x1: number, y0: number, y1: number, over: number, under: number, part: number, to: Shape, under1 = under): void => {
    const [a, b] = [arc(x0), arc(x1)];
    const up = (x: number, y: number, z: number): V => [x, y, z];
    const [ta, tb, ba, bb] = [a + over, b + over, a + under, b + under1];
    to.quad(up(x0, y0, ta), up(x1, y0, tb), up(x1, y1, tb), up(x0, y1, ta), part);
    to.quad(up(x0, y0, ba), up(x1, y0, bb), up(x1, y0, tb), up(x0, y0, ta), part);
    to.quad(up(x1, y1, bb), up(x0, y1, ba), up(x0, y1, ta), up(x1, y1, tb), part);
    to.quad(up(x1, y0, bb), up(x1, y1, bb), up(x1, y1, tb), up(x1, y0, tb), part);
    to.quad(up(x0, y1, ba), up(x0, y0, ba), up(x0, y0, ta), up(x0, y1, ta), part);
  };
  // (Its height is times the arch, 0.13 of a room or 0.06.)
  const stone = (arches: readonly (readonly [number, number])[]): Float32Array => {
    const to = new Shape();
    const up = 0.13;
    const [foot, crown] = [-3.6, -0.62];
    const xs = [-SPAN, SPAN];
    const n = arches.length > 1 ? 8 : 14;
    for (const [c, r] of arches) for (let i = 0; i <= n; i++) xs.push(c - r * Math.cos((i / n) * Math.PI));
    xs.sort((a, b) => a - b);
    // How far down the wall goes there: to the vault, or into the water.
    const vault = (x: number, c: number, r: number): number => arc(c) + crown - (r - Math.sqrt(Math.max(0, r * r - (x - c) ** 2))) / up;
    for (let i = 0; i + 1 < xs.length; i++) {
      const [a, b] = [xs[i]!, xs[i + 1]!];
      if (b - a < 1e-6) continue;
      const over = arches.find(([c, r]) => Math.abs((a + b) / 2 - c) < r);
      const [ua, ub] = over ? [vault(a, ...over) - arc(a), vault(b, ...over) - arc(b)] : [foot, foot];
      span(a, b, -0.17, 0.17, 0, ua, P.STONE, to, ub);
      for (const s of [-1, 1]) span(a, b, s * 0.2 - 0.035, s * 0.2 + 0.035, 0.62, ua, P.STONE, to, ub);
    }
    // The ring of stones round each vault.
    for (const [c, r] of arches) {
      for (let i = 0; i < n; i++) {
        const at = (k: number, q: number): readonly [number, number] => [c - q * Math.cos((k / n) * Math.PI), arc(c) + crown - (r - q * Math.sin((k / n) * Math.PI)) / up];
        const [p, q, u, v] = [at(i + 0.06, r), at(i + 0.94, r), at(i + 0.94, r + 0.042), at(i + 0.06, r + 0.042)];
        for (const s of [-1, 1]) {
          const y = s * 0.243;
          const [d, e, g, h]: V[] = [[p[0], y, p[1]], [q[0], y, q[1]], [u[0], y, u[1]], [v[0], y, v[1]]];
          if (s < 0) to.quad(d!, e!, g!, h!, P.CHIMNEY);
          else to.quad(h!, g!, e!, d!, P.CHIMNEY);
        }
      }
    }
    for (const x of [-SPAN, SPAN]) for (const s of [-1, 1]) to.box(x - 0.055, x + 0.055, s * 0.2 - 0.055, s * 0.2 + 0.055, -1.5, 1.05, P.STONE);
    return to.data;
  };
  const planks = new Shape();
  for (let i = 0; i < 17; i++) {
    const [a, b] = [-SPAN + (i * 2 * SPAN) / 17, -SPAN + ((i + 0.8) * 2 * SPAN) / 17];
    span(a, b, -0.15 - (i % 3) * 0.008, 0.15 + (i % 2) * 0.01, 0, -0.35, P.WOOD, planks);
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) span(-SPAN + (i * SPAN) / 2, -SPAN + ((i + 1) * SPAN) / 2, s * 0.15 - 0.012, s * 0.15 + 0.012, 2.3, 1.85, P.WOOD, planks);
    for (const x of [-0.7, -0.35, 0, 0.35, 0.7]) planks.box(x - 0.018, x + 0.018, s * 0.15 - 0.018, s * 0.15 + 0.018, -5, 2.5 + arc(x), P.WOOD);
  }

  // A rowing boat, its stem towards +x; the water is at z = 0.
  const boat = new Shape();
  const ribs = [-0.5, -0.36, -0.12, 0.14, 0.34, 0.5];
  const wide = [0.09, 0.17, 0.21, 0.19, 0.11, 0.0];
  for (let i = 0; i + 1 < ribs.length; i++) {
    const [a, b] = [ribs[i]!, ribs[i + 1]!];
    const [u, v] = [wide[i]!, wide[i + 1]!];
    const rim = (x: number): number => 0.17 + 0.32 * x * x;
    for (const s of [1, -1]) {
      const q = (p: V, r: V, t: V, w: V): Shape => (s > 0 ? boat.quad(p, r, t, w, P.WOOD) : boat.quad(w, t, r, p, P.WOOD));
      q([b, s * v * 0.7, -0.06], [a, s * u * 0.7, -0.06], [a, s * u, rim(a)], [b, s * v, rim(b)]);
      // The rail, and the side from within.
      q([b, s * v, rim(b)], [a, s * u, rim(a)], [a, s * u * 0.82, rim(a)], [b, s * v * 0.82, rim(b)]);
      q([b, s * v * 0.82, rim(b)], [a, s * u * 0.82, rim(a)], [a, s * u * 0.6, 0.03], [b, s * v * 0.6, 0.03]);
    }
    boat.quad([a, -u * 0.6, 0.03], [b, -v * 0.6, 0.03], [b, v * 0.6, 0.03], [a, u * 0.6, 0.03], P.BARK);
  }
  boat.quad([-0.5, 0.09, -0.06], [-0.5, -0.09, -0.06], [-0.5, -0.09, 0.25], [-0.5, 0.09, 0.25], P.WOOD);
  for (const x of [-0.27, 0.03]) boat.box(x - 0.035, x + 0.035, -0.17, 0.17, 0.11, 0.135, P.WOOD);
  // A ferry: a flat deck of boards with rails.
  const ferry = new Shape();
  for (let i = 0; i < 11; i++) ferry.box(-0.5 + i / 11, -0.5 + (i + 0.86) / 11, -0.5, 0.5, -0.2, 0.2, P.WOOD);
  for (const s of [-1, 1]) {
    ferry.box(-0.46, 0.46, s * 0.47 - 0.015, s * 0.47 + 0.015, 0.55, 0.64, P.WOOD);
    for (const x of [-0.46, 0, 0.46]) ferry.box(x - 0.02, x + 0.02, s * 0.47 - 0.02, s * 0.47 + 0.02, 0.1, 0.78, P.WOOD);
  }
  // The rock round a cave, plainer: its foot, its shoulders, its back.
  const rock3 = new Shape();
  for (let i = 0; i < 2; i++) {
    const [a, b] = [-0.5 + i / 2, i / 2];
    const side = [[-0.5, -0.4], [-0.36, 0.72], [0.36, 0.74], [0.5, -0.4]] as const;
    for (let j = 0; j < 3; j++) {
      const [p, q] = [side[j]!, side[j + 1]!];
      rock3.quad([a, p[0], p[1]], [b, p[0], p[1]], [b, q[0], q[1]], [a, q[0], q[1]], P.STONE);
    }
  }
  const mound2 = new Shape().lump([0, 0, -0.03], [0.6, 0.56, 0.42], 1, 0.035, 51, P.PLASTER).data;
  const door2 = new Shape().box(-0.5, 0.5, -0.4, 0.4, -0.2, 1.1, P.WOOD).data;
  return {
    bridge: trio(stone([[0, 0.36]])), arches: trio(stone([[-0.41, 0.15], [0, 0.19], [0.41, 0.15]])), planks: trio(planks.data), boat: trio(boat.data), ferry: trio(ferry.data),
    oak: trio(oak, oak2, crown(0.44, 0.24, 0.98, P.LEAF)), pine: trio(pine, pine2, crown(0.27, 0.08, 1.05, P.LEAF)), birch: trio(birch, birch2, crown(0.26, 0.2, 1.02, P.LEAF)), gnarl: trio(gnarl, gnarl2, crown(0.52, 0.32, 0.94, P.LEAF)),
    bush: trio(bush, bush2, crown(0.62, 0, 0.82, P.LEAF)), rock: trio(rock, rock2, crown(0.55, 0, 0.85, P.STONE)),
    house: trio(h.data, plainer(false), plainer(true)), wall: trio(wall.data, bar(2, 0.5, -0.25, 1, P.STONE), bar(1, 0.5, -0.25, 1, P.STONE)),
    crag: trio(turned, rock3.data, bar(1, 0.42, -0.4, 0.72, P.STONE)), hewn: trio(hewn.data, bar(2, 0.5, -0.3, 0.98, P.STONE), bar(1, 0.5, -0.3, 0.98, P.STONE)),
    door: trio(door, door2), slab: trio(slab), pillar: trio(pillar.data, pillar.data, new Shape().box(-0.85, 0.85, -0.85, 0.85, -0.2, 1, P.STONE).data), mound: trio(mound.data, mound2), hole: trio(hole.data),
  };
}
