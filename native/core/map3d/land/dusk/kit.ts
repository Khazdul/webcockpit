// What the near view's buildings are made with: triangles by hand, bent a
// little afterwards (nothing in these lands is quite straight), with soft
// normals where they shall be round, and with the shade that lies in every
// corner worked out for each point. Pure.
//
// A corner is CORNER numbers: place, normal, stuff (M; a roof's with what is over it by a chimney), u, v, shade.

export type V = readonly [number, number, number];
export const CORNER = 10;

/** Added to a skin (glsl.ts SKINS): its door is a hidden one. */
export const HIDES = 32;
/** What a surface is of; its colour comes from the house's skin (glsl.ts). */
export const M = {
  WALL: 0, ROOF: 1, BEAM: 2, STONE: 3, WINDOW: 4, DOOR: 5, TURF: 6, LEAF: 7, BARK: 8, PALE: 9, GOLD: 10, PLANK: 11,
  CLOTH: 12, DARK: 13, EMBER: 14, FLOOR: 15, HAY: 16, IRON: 17, LAMP: 18, BLOOM: 19, WATER: 20, CUT: 21, ROUND: 22, PAGES: 23, FLAME: 24,
  /** Dressed blocks, dark blocks, flags, and rock as it grew: bridges. */
  BLOCK: 25, BASALT: 26, FLAG: 27, ROCK: 28, STEEL: 29,
  /** Water that falls, and the wet stone about it. */
  FALL: 30, WET: 31,
  /** Boards of light oak, laid close and oiled: a good house's floor. */
  OAK: 32,
} as const;

/** A window, a door ajar or a lamp: where, which way it looks, how large. */
export interface Gleam {
  at: V;
  to: readonly [number, number];
  size: number;
}
export interface Model {
  data: Float32Array;
  gleams: readonly Gleam[];
  /** Where smoke comes out. */
  smoke: V | null;
  /** Half its size on the ground, for the shade it throws round itself. */
  foot: readonly [number, number];
}

const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V): V => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const mix = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const rand = (seed: number): (() => number) => {
  let s = seed * 7919 + 13;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
};

interface Tri {
  p: [V, V, V];
  uv: [number, number][];
  part: number;
  /** Cosine of the widest angle its normals are made soft over; 1: flat. */
  soft: number;
}
type Move = (p: V) => V;

export class Kit {
  private readonly tris: Tri[] = [];
  readonly gleams: Gleam[] = [];
  smoke: V | null = null;
  foot: [number, number] = [0.42, 0.36];
  private moves: Move[] = [];

  /** What `make` adds is moved. */
  with(move: Move, make: () => void): this {
    this.moves.push(move);
    make();
    this.moves.pop();
    return this;
  }
  /** Turned by so much round z, then moved. */
  put(x: number, y: number, z: number, turn: number, make: () => void, size = 1): this {
    const [c, s] = [Math.cos(turn) * size, Math.sin(turn) * size];
    return this.with((p) => [x + c * p[0] - s * p[1], y + s * p[0] + c * p[1], z + p[2] * size], make);
  }
  private moved(p: V): V {
    for (let i = this.moves.length; i--; ) p = this.moves[i]!(p);
    return p;
  }

  tri(a: V, b: V, c: V, part: number, uv?: readonly (readonly [number, number])[], soft = 1): this {
    const p: [V, V, V] = [this.moved(a), this.moved(b), this.moved(c)];
    if (!uv) {
      // Along the wall or the eaves, and up it.
      const n = unit(cross(sub(p[1], p[0]), sub(p[2], p[0])));
      const t: V = Math.abs(n[2]) > 0.95 ? [1, 0, 0] : unit([-n[1], n[0], 0]);
      const up = cross(n, t);
      uv = p.map((q) => [dot(q, t), dot(q, up)] as const);
    }
    this.tris.push({ p, uv: uv.map((q) => [q[0], q[1]]), part, soft });
    return this;
  }
  /** Four corners, against the clock seen from outside; cut in pieces for the shade's sake. */
  quad(a: V, b: V, c: V, d: V, part: number, o: { nu?: number; nv?: number; soft?: number; unit?: boolean } = {}): this {
    const { nu = 1, nv = 1, soft = 1 } = o;
    const at = (u: number, v: number): V => mix(mix(a, b, u), mix(d, c, u), v);
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const [u0, u1, v0, v1] = [i / nu, (i + 1) / nu, j / nv, (j + 1) / nv];
      const [p, q, r, s] = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)];
      this.tri(p, q, r, part, o.unit ? [[u0, v0], [u1, v0], [u1, v1]] : undefined, soft);
      this.tri(p, r, s, part, o.unit ? [[u0, v0], [u1, v1], [u0, v1]] : undefined, soft);
    }
    return this;
  }
  /** `skip`: sides left out: w e s n (−x +x −y +y), t b. */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, part: number, skip = 'b', n = 1): this {
    const o = { nv: n };
    if (!skip.includes('s')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], part, o);
    if (!skip.includes('n')) this.quad([x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], part, o);
    if (!skip.includes('e')) this.quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], part, o);
    if (!skip.includes('w')) this.quad([x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], part, o);
    if (!skip.includes('t')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], part);
    if (!skip.includes('b')) this.quad([x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0], part);
    return this;
  }
  /** Turned round z: rings of [radius, height]; `x`, `y`: its middle. */
  lathe(x: number, y: number, rings: readonly (readonly [number, number])[], sides: number, part: number, soft = 0.4, from = 0): this {
    let len = 0;
    for (let j = 0; j + 1 < rings.length; j++) {
      const [r0, z0] = rings[j]!;
      const [r1, z1] = rings[j + 1]!;
      const step = Math.hypot(r1 - r0, z1 - z0);
      const wide = Math.max(r0, r1);
      for (let i = 0; i < sides; i++) {
        const [a, b] = [from + (i / sides) * 2 * Math.PI, from + ((i + 1) / sides) * 2 * Math.PI];
        const at = (t: number, r: number, z: number): V => [x + Math.cos(t) * r, y + Math.sin(t) * r, z];
        const [u0, u1] = [a * wide, b * wide];
        if (r0 > 1e-4) this.tri(at(a, r0, z0), at(b, r0, z0), at(b, r1, z1), part, [[u0, len], [u1, len], [u1, len + step]], soft);
        if (r1 > 1e-4) this.tri(at(a, r0, z0), at(b, r1, z1), at(a, r1, z1), part, [[u0, len], [u1, len + step], [u0, len + step]], soft);
      }
      len += step;
    }
    return this;
  }
  /** A beam from one place to another, square, so thick. */
  beam(a: V, b: V, thick: number, part: number = M.BEAM, sides = 4): this {
    const d = unit(sub(b, a));
    const u = unit(Math.abs(d[2]) > 0.9 ? cross(d, [1, 0, 0]) : cross([0, 0, 1], d));
    const w = cross(d, u);
    const at = (p: V, k: number): V => {
      const t = ((k + 0.5) / sides) * 2 * Math.PI;
      const [c, s] = [Math.cos(t) * thick * 0.7, Math.sin(t) * thick * 0.7];
      return [p[0] + u[0] * c + w[0] * s, p[1] + u[1] * c + w[1] * s, p[2] + u[2] * c + w[2] * s];
    };
    for (let k = 0; k < sides; k++) this.quad(at(a, k), at(a, k + 1), at(b, k + 1), at(b, k), part, { soft: sides > 4 ? 0.3 : 1 });
    for (let k = 1; k + 1 < sides; k++) this.tri(at(b, 0), at(b, k), at(b, k + 1), part).tri(at(a, 0), at(a, k + 1), at(a, k), part);
    return this;
  }
  /** A round lump, uneven by `rough`. */
  lump(c: V, r: V, fine: number, rough: number, seed: number, part: number, soft = -1): this {
    const g = (1 + Math.sqrt(5)) / 2;
    const v = ([[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]] as V[]).map(unit);
    let f: [number, number, number][] = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    for (let i = 0; i < fine; i++) {
      const mid = new Map<number, number>();
      const half = (a: number, b: number): number => {
        const k = Math.min(a, b) * 4096 + Math.max(a, b);
        let m = mid.get(k);
        if (m === undefined) mid.set(k, (m = v.push(unit([v[a]![0] + v[b]![0], v[a]![1] + v[b]![1], v[a]![2] + v[b]![2]])) - 1));
        return m;
      };
      f = f.flatMap(([a, b, d]): [number, number, number][] => {
        const [x, y, z] = [half(a, b), half(b, d), half(d, a)];
        return [[a, x, z], [b, y, x], [d, z, y], [x, y, z]];
      });
    }
    const next = rand(seed);
    const k = v.map(() => 1 + (next() - 0.5) * 2 * rough);
    const at = (i: number): V => [c[0] + v[i]![0] * r[0] * k[i]!, c[1] + v[i]![1] * r[1] * k[i]!, c[2] + v[i]![2] * r[2] * k[i]!];
    for (const [a, b, d] of f) {
      if (this.moved([c[0], c[1], c[2] + r[2] * Math.max(v[a]![2], v[b]![2], v[d]![2])])[2] < 0.01) continue;
      this.tri(at(a), at(b), at(d), part, undefined, soft);
    }
    return this;
  }
  /** A flat round piece that stands and looks towards −y: a disc (r0 = 0) or a ring; `uv` 0..1 over it. */
  disc(x: number, y: number, z: number, r0: number, r1: number, sides: number, part: number, from = 0, to = 2 * Math.PI): this {
    for (let i = 0; i < sides; i++) {
      const [a, b] = [from + ((to - from) * i) / sides, from + ((to - from) * (i + 1)) / sides];
      const at = (t: number, r: number): V => [x + Math.cos(t) * r, y, z + Math.sin(t) * r];
      const uv = (t: number, r: number): readonly [number, number] => [0.5 + (Math.cos(t) * r) / r1 / 2, 0.5 + (Math.sin(t) * r) / r1 / 2];
      this.tri(at(a, r0), at(a, r1), at(b, r1), part, [uv(a, r0), uv(a, r1), uv(b, r1)]);
      if (r0 > 0) this.tri(at(a, r0), at(b, r1), at(b, r0), part, [uv(a, r0), uv(b, r1), uv(b, r0)]);
    }
    return this;
  }
  /** A ring round a door or a window, with thickness: it stands out to `y1`. */
  hoop(x: number, y0: number, y1: number, z: number, r0: number, r1: number, sides: number, part: number, from = 0, to = 2 * Math.PI): this {
    this.disc(x, y1, z, r0, r1, sides, part, from, to);
    for (let i = 0; i < sides; i++) {
      const [a, b] = [from + ((to - from) * i) / sides, from + ((to - from) * (i + 1)) / sides];
      const at = (t: number, r: number, y: number): V => [x + Math.cos(t) * r, y, z + Math.sin(t) * r];
      this.quad(at(a, r1, y0), at(b, r1, y0), at(b, r1, y1), at(a, r1, y1), part, { soft: 0.3 });
      this.quad(at(b, r0, y0), at(a, r0, y0), at(a, r0, y1), at(b, r0, y1), part, { soft: 0.3 });
    }
    return this;
  }
  /** Something bright to be seen from outside at `at` (as the kit is moved now), looking to −y of it. */
  gleam(x: number, y: number, z: number, size: number): this {
    const [a, b] = [this.moved([x, y, z]), this.moved([x, y - 1, z])];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    this.gleams.push({ at: a, to: [(b[0] - a[0]) / l, (b[1] - a[1]) / l], size });
    return this;
  }

  /** Bends all there is. */
  warp(move: Move): this {
    for (const t of this.tris) t.p = [move(t.p[0]), move(t.p[1]), move(t.p[2])];
    for (const g of this.gleams) g.at = move(g.at);
    if (this.smoke) this.smoke = move(this.smoke);
    return this;
  }
  /** Turns every triangle over (after a `warp` that mirrors). */
  over(): this {
    for (const t of this.tris) {
      t.p.reverse();
      t.uv.reverse();
    }
    return this;
  }
  /** How far it reaches, −x +x −y +y, of what is higher than `z`; but for one stuff. */
  reach(z: number, but = -1): [number, number, number, number] {
    const r: [number, number, number, number] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const t of this.tris) if (t.part !== but) for (const p of t.p) if (p[2] > z) r[0] = Math.min(r[0], p[0]), r[1] = Math.max(r[1], p[0]), r[2] = Math.min(r[2], p[1]), r[3] = Math.max(r[3], p[1]);
    return r;
  }
  get count(): number {
    return this.tris.length;
  }

  /** Normals, the shade in the corners, and all of it as numbers. `plain`: without the shade. `under`: it goes so far below 0, where no ground is. */
  done(plain = false, under = 0): Model {
    const { tris } = this;
    const flat = tris.map((t) => unit(cross(sub(t.p[1], t.p[0]), sub(t.p[2], t.p[0]))));
    const key = (p: V): number => (Math.round((p[0] + 4) * 2048) * 16384 + Math.round((p[1] + 4) * 2048)) * 16384 + Math.round((p[2] + 2) * 2048);
    const round = new Map<number, number[]>();
    tris.forEach((t, i) => {
      if (t.soft >= 1) return;
      for (const p of t.p) {
        const k = key(p);
        const l = round.get(k);
        if (l) l.push(i);
        else round.set(k, [i]);
      }
    });
    const shade = plain ? null : new Shade(tris.map((t) => (under ? (t.p.map((p) => [p[0], p[1], p[2] + under]) as unknown as [V, V, V]) : t.p)));
    const out = new Float32Array(tris.length * 3 * CORNER);
    const had = new Map<number, Map<number, number>>();
    let k = 0;
    tris.forEach((t, i) => {
      const f = flat[i]!;
      t.p.forEach((p, c) => {
        let n = f;
        if (t.soft < 1) {
          const sum: [number, number, number] = [0, 0, 0];
          for (const j of round.get(key(p))!) {
            const m = flat[j]!;
            if (tris[j]!.part === t.part && dot(m, f) >= t.soft) for (let q = 0; q < 3; q++) sum[q]! += m[q]!;
          }
          n = unit(sum);
        }
        let ao = 1;
        if (shade) {
          const [at, w] = [key(p), ((Math.round(n[0] * 6) + 6) * 13 + Math.round(n[1] * 6) + 6) * 13 + Math.round(n[2] * 6) + 6];
          let here = had.get(at);
          if (!here) had.set(at, (here = new Map()));
          const was = here.get(w);
          if (was === undefined) here.set(w, (ao = shade.at(under ? [p[0], p[1], p[2] + under] : p, n)));
          else ao = was;
        }
        // (Snow thaws round a chimney: how near it is, 0..0.4, goes with the roof's stuff.)
        const { smoke } = this;
        const warm = smoke && t.part === M.ROOF ? 0.4 * Math.max(0, 1 - Math.hypot(p[0] - smoke[0], p[1] - smoke[1]) / 0.24) : 0;
        out.set([p[0], p[1], p[2], n[0], n[1], n[2], t.part + warm, t.uv[c]![0], t.uv[c]![1], ao], k);
        k += CORNER;
      });
    });
    return { data: out, gleams: this.gleams, smoke: this.smoke, foot: this.foot };
  }
}

/** The ways one looks from a point for what hides the sky. */
const WAYS: readonly V[] = Array.from({ length: 22 }, (_, i) => {
  const z = 1 - (2 * i + 1) / 22;
  const r = Math.sqrt(1 - z * z);
  const a = i * 2.39996;
  return [Math.cos(a) * r, Math.sin(a) * r, z] as const;
});
const CELL = 0.045;
const SIDE = 40;
/** The thing in little cubes, to see from a point how much stands before the sky. */
class Shade {
  private readonly full = new Uint8Array(SIDE * SIDE * SIDE);
  // (Plain sums, no small lists: this is some millions of times.)
  constructor(tris: readonly (readonly [V, V, V])[]) {
    for (const [a, b, c] of tris) {
      const [ax, ay, az] = a;
      const [bx, by, bz] = [b[0] - ax, b[1] - ay, b[2] - az];
      const [cx, cy, cz] = [c[0] - ax, c[1] - ay, c[2] - az];
      const n = Math.max(1, Math.ceil(Math.max(Math.hypot(bx, by, bz), Math.hypot(cx, cy, cz), Math.hypot(...sub(c, b))) / (CELL * 0.7)));
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        const [x, y, z] = [ax + bx * u, ay + by * u, az + bz * u];
        for (let j = 0; i + j <= n; j++) {
          const v = j / n;
          const q = this.cell(x + cx * v, y + cy * v, z + cz * v);
          if (q >= 0) this.full[q] = 1;
        }
      }
    }
  }
  private cell(x: number, y: number, z: number): number {
    const i = Math.floor(x / CELL + SIDE / 2);
    const j = Math.floor(y / CELL + SIDE / 2);
    const k = Math.floor(z / CELL);
    return i < 0 || j < 0 || k < 0 || i >= SIDE || j >= SIDE || k >= SIDE ? -1 : (k * SIDE + j) * SIDE + i;
  }
  /** 1: open, less in a corner. */
  at(p: V, n: V): number {
    let shut = 0;
    let all = 0;
    const [px, py, pz] = p;
    const [nx, ny, nz] = n;
    for (let i = 0; i < WAYS.length; i++) {
      const w = WAYS[i]!;
      const wx = w[0], wy = w[1], wz = w[2];
      const c = wx * nx + wy * ny + wz * nz;
      if (c < 0.12) continue;
      all += c;
      for (let s = 1; s <= 5; s++) {
        const r = CELL * (0.7 + s * 1.35);
        const z = pz + nz * CELL * 0.9 + wz * r;
        const q = this.cell(px + nx * CELL * 0.9 + wx * r, py + ny * CELL * 0.9 + wy * r, z);
        if (z < 0 || (q >= 0 && this.full[q])) {
          shut += c * (1.1 - s * 0.14);
          break;
        }
      }
    }
    return Math.max(0.12, 1 - shut / (all || 1));
  }
}
