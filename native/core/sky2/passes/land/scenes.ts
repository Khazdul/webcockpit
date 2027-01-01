// What stands in each land, the farthest first. All is measured from the right edge of the window (there
// it is seen; a wider window shows more of it to the left) in parts of its height, and nothing hangs on chance
// from one start to the next: a town is the same town every time.

import { sst } from '../../../../../src/weather/worker/env';
import { CROWN, FIR, HILL, HOUSE, REED, TREE, type Thing, TOWER, WATER } from './draw';

export const dice = (seed: number): (() => number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** One depth of the land: a line of ground with what stands on it. */
export interface Depth {
  /** Where its ground lies, and how much that rises and falls (px of a window 1440 high); how close its waves are. */
  base: number;
  rise: number;
  waves?: number;
  rough?: number;
  air: number;
  /** The air at its foot, and how high the mist stands there. */
  low: number;
  pool: number;
  soft: number;
  phase: readonly [number, number, number];
  /** It is a tongue of land that ends so far from the right edge. */
  ends?: number;
}
export class Drawn {
  readonly things: Thing[] = [];
  readonly u: number;
  constructor(readonly W: number, readonly H: number) {
    this.u = H / 1440;
  }
  /** The ground's y at `X` (from the right edge, px of a window 1440 high). */
  ground(d: Depth, X: number): number {
    const k = d.waves ?? 1;
    let top = d.rise * (0.5 * Math.sin(X * 0.0021 * k + d.phase[0]) + 0.3 * Math.sin(X * 0.0053 * k + d.phase[1]) + 0.2 * Math.sin(X * 0.0113 * k + d.phase[2]));
    if (d.ends) top = (top + 0.7 * d.rise) * sst(0, 1, (d.ends - X) / (d.ends * 0.55));
    return (d.base - top) * this.u;
  }
  private airs(d: Depth): Pick<Thing, 'air' | 'low' | 'foot' | 'pool' | 'soft'> {
    return { air: d.air, low: d.low, foot: d.base * this.u, pool: d.pool * this.u, soft: Math.max(0.6, d.soft * this.u) };
  }
  hill(d: Depth, mirror = false): void {
    const { W, H, u } = this;
    const deep = d.ends ? d.rise * 1.4 + 30 : (1440 - d.base) * 1 + d.rise + 40;
    // (Its box is as high over its middle line as under it.)
    this.things.push({ kind: HILL, x: W / 2, y: d.ends ? d.base * u : (d.base + deep) * u, half: W / 2, tall: d.ends ? deep * u : deep * 2 * u, seed: 0, ...this.airs(d), a: [d.rise * u, d.waves ?? 1, (d.rough ?? 0) * u, d.ends ?? 0], b: [d.phase[0], d.phase[1], d.phase[2], u], mirror });
  }
  put(d: Depth, X: number, y: number, t: Pick<Thing, 'kind' | 'half' | 'tall' | 'seed'> & Partial<Thing>): void {
    this.things.push({ x: this.W - X * this.u, y: y * this.u, ...this.airs(d), ...t, half: t.half * this.u, tall: t.tall * this.u });
  }
  get wide(): number {
    return this.W / this.u;
  }
}

/** A chimney that smokes: where it ends (px), how large its house is (px), how much air is before it. */
export interface Hearth {
  x: number;
  y: number;
  size: number;
  air: number;
  seed: number;
}

/** A house of `w` px along; gives where its chimney ends. */
export function house(o: Drawn, d: Depth, X: number, w: number, r: () => number, lit: number, lean = 0, low = 1): Hearth | null {
  const { u } = o;
  const y = o.ground(d, X) / u + w * 0.03;
  const how = r();
  const h = w * (0.34 + 0.26 * r()) * low;
  let [g, rise, long] = [0, 0, w];
  // A gable towards us, a long side, or both at once, as one mostly sees a house.
  if (how < 0.24) [long, g, rise] = [w * 0.62, w * 0.62, w * (0.36 + 0.12 * r())];
  else if (how < 0.46) [g, rise] = [-w * (r() < 0.5 ? 0.02 : 0.16), w * (0.27 + 0.08 * r())];
  else [g, rise] = [w * (0.36 + 0.12 * r()), w * (0.30 + 0.10 * r())];
  const flip = r() < 0.5 ? -1 : 1;
  const chimney = r() < 0.72;
  // (By a gable end of the ridge, or in the middle of it.)
  const [a, b] = g > 0 ? [g * 0.5, long - g * 0.5] : [-g + w * 0.08, long + g - w * 0.08];
  const at = g === long ? long * 0.68 : a + (b - a) * (r() < 0.5 ? 0.86 : 0.55);
  const cw = Math.max(0.028 * w, 1.1);
  const top = g === long ? h + rise * 0.95 : h + rise + w * 0.075;
  const seed = r();
  const size = long * u;
  o.put(d, X, y, { kind: HOUSE, half: w * 0.62, tall: h + rise + w * 0.12, seed, a: [size, h * u, rise * u, g * u], b: [at * u, chimney ? cw * u : 0, top * u, flip * (1 + lit)], more: [lean, 0, 0, 0] });
  return chimney ? { x: o.W - X * u + flip * (at - long / 2) * u + lean * top * u, y: (y - top) * u, size: w * u, air: d.air, seed } : null;
}

/** A land: what stands in it, and what smokes. */
export interface Made {
  things: Thing[];
  hearths?: Hearth[];
}

export function town(W: number, H: number): Made {
  const o = new Drawn(W, H);
  const hearths: Hearth[] = [];
  const far: Depth = { base: 1160, rise: 74, waves: 0.8, air: 0.66, low: 0.95, pool: 90, soft: 2.6, phase: [0.9, 1.9, 4.0], rough: 20 };
  o.hill(far);
  const rows: [Depth, number, number, number][] = [
    [{ base: 1192, rise: 58, air: 0.50, low: 0.90, pool: 80, soft: 1.4, phase: [2.6, 0.7, 1.1] }, 34, 11, 0.16],
    [{ base: 1250, rise: 44, air: 0.34, low: 0.80, pool: 90, soft: 1.1, phase: [0.6, 2.4, 3.9] }, 62, 23, 0.20],
    [{ base: 1326, rise: 34, air: 0.17, low: 0.62, pool: 90, soft: 0.85, phase: [3.7, 5.1, 0.6] }, 104, 37, 0.22],
    [{ base: 1452, rise: 22, air: 0.04, low: 0.10, pool: 90, soft: 0.75, phase: [1.4, 3.3, 2.2] }, 158, 51, 0.20],
  ];
  rows.forEach(([d, size, seed, lit], n) => {
    const r = dice(seed);
    o.hill(d);
    for (let X = -size * r(); X < o.wide * 0.82; ) {
      const w = size * (0.78 + 0.5 * r());
      const y = o.ground(d, X + w / 2) / o.u;
      // The hall's tower and the temple's, one far off and one nearer.
      if (r() < 0.30) o.put(d, X + w * (r() < 0.5 ? 0.1 : 0.95), y + 2, { kind: CROWN, half: size * (0.32 + 0.20 * r()), tall: size * (0.66 + 0.5 * r()), seed: r() });
      const smoke = house(o, d, X + w / 2, w, r, lit);
      if (smoke) hearths.push(smoke);
      X += w * (r() < 0.80 ? 0.66 + 0.26 * r() : 1.05 + 0.5 * r());
      if (n === 3 && r() < 0.4) X += w * 0.5 * r();
    }
    const tower = n === 0 ? 860 : n === 1 ? 292 : -1;
    if (tower > 0) {
      const y = o.ground(d, tower) / o.u + 2, w = size * (n ? 0.42 : 0.5);
      o.put(d, tower, y, { kind: TOWER, half: w, tall: size * (n ? 3.3 : 3.2), seed: 0.3, a: [w * o.u, size * (n ? 1.75 : 1.7) * o.u, size * 1.4 * o.u, 0], b: [0.5, 0, 0, 0] });
      // (And its nave.)
      const long = size * 1.9;
      o.put(d, tower - long * 0.5, y, { kind: HOUSE, half: long * 0.62, tall: size * 1.3, seed: 0.61, a: [long * o.u, size * 0.62 * o.u, size * 0.52 * o.u, -size * 0.06 * o.u], b: [0, 0, 0, 1.3] });
    }
  });
  return { things: o.things, hearths };
}

/** Trees along a depth: from `at` to `to` (from the right edge), so far between, so tall. */
export function trees(o: Drawn, d: Depth, seed: number, step: number, tall: number, firs: number, thick: (X: number) => number, to = o.wide * 0.86, mirror = false, broad = false): [number, number, number][] {
  const r = dice(seed);
  const row: [number, Parameters<Drawn['put']>[3], number][] = [];
  for (let X = -step; X < to; X += step * (0.55 + 0.9 * r())) {
    const [a, b, c, e, f] = [r(), r(), r(), r(), r()];
    const k = thick(X);
    if (a > k) continue;
    const y = o.ground(d, X) / o.u + tall * (0.03 + 0.05 * f);
    const high = tall * (0.50 + 0.68 * b) * (0.7 + 0.3 * k);
    if (c < firs) row.push([X, { kind: FIR, half: high * (0.12 + 0.20 * e * e) * (tall < 70 ? 1.45 : 1), tall: high, seed: f, a: [(tall < 70 ? 10 : 17) + 14 * ((f * 7.3) % 1), 0.55 + 0.4 * ((f * 3.7) % 1), 0, 0], more: [(((f * 11.9) % 1) - 0.5) * 0.13, 0, 0, 0] }, y]);
    else if (broad) row.push([X, { kind: TREE, half: high * (0.46 + 0.10 * e), tall: high * 0.92, seed: f, a: [0.26 + 0.10 * e, 0.3, 0, 0] }, y]);
    else row.push([X, { kind: CROWN, half: high * (0.36 + 0.16 * e), tall: high * 0.80, seed: f }, y]);
  }
  if (mirror) for (const [X, t, y] of row) o.put(d, X, y, { ...t, mirror: true, soft: Math.max(1.5, d.soft * 2.2) * o.u });
  for (const [X, t, y] of row) o.put(d, X, y, t);
  return row.map(([X, t, y]) => [X, y, t.tall]);
}

export function wood(W: number, H: number): Made {
  const o = new Drawn(W, H);
  const waves = (a: number, b: number, k: number) => (X: number): number => a + b * Math.sin(X * 0.0042 * k + k);
  const far: Depth = { base: 1100, rise: 88, air: 0.68, low: 0.95, pool: 100, soft: 2.8, phase: [1.2, 0.3, 2.0], rough: 34 };
  o.hill(far);
  const a: Depth = { base: 1158, rise: 84, air: 0.50, low: 0.93, pool: 100, soft: 1.6, phase: [3.4, 1.2, 0.4] };
  o.hill(a), trees(o, a, 5, 9, 54, 0.75, () => 1);
  const b: Depth = { base: 1232, rise: 70, air: 0.33, low: 0.88, pool: 140, soft: 1.25, phase: [0.4, 2.9, 1.3] };
  o.hill(b), trees(o, b, 17, 17, 104, 0.66, () => 0.97);
  const c: Depth = { base: 1320, rise: 62, air: 0.16, low: 0.76, pool: 170, soft: 0.95, phase: [2.2, 4.4, 5.0] };
  o.hill(c), trees(o, c, 29, 33, 190, 0.62, waves(0.82, 0.18, 1.3));
  const e: Depth = { base: 1440, rise: 40, air: 0.03, low: 0.16, pool: 150, soft: 0.8, phase: [4.2, 0.9, 2.7] };
  o.hill(e), trees(o, e, 43, 40, 340, 1, (X) => 0.42 + 0.34 * Math.sin(X * 0.0038 + 1.4) + 0.30 * Math.sin(X * 0.0117 + 0.5));
  // Three that stand out where one looks, high and low, of the wood's own size.
  for (const [X, tall, seed] of [[262, 430, 0.83], [204, 300, 0.27], [330, 230, 0.55]] as const) o.put(e, X, 1452, { kind: FIR, half: tall * 0.19, tall, seed, a: [20, 0.85, 0, 0], more: [(seed - 0.5) * 0.06, 0, 0, 0] });
  return { things: o.things };
}

/** Where the water begins, part of the window's height. */
export const SHORE = 1120 / 1440;
export function water(W: number, H: number): Made {
  const o = new Drawn(W, H);
  const at = SHORE * 1440;
  const far: Depth = { base: at - 22, rise: 70, air: 0.68, low: 0.95, pool: 80, soft: 3, phase: [0.2, 2.2, 0.9], rough: 16 };
  o.hill(far);
  const shore: Depth = { base: at - 3, rise: 9, air: 0.50, low: 0.95, pool: 26, soft: 1.5, phase: [2.0, 0.4, 3.1] };
  // (The bank itself is only a paler edge: no line along the water.)
  o.hill({ ...shore, air: 0.86, low: 0.96, pool: 40, rough: 12 });
  o.things.push({ kind: WATER, x: W / 2, y: H, half: W / 2 + 20, tall: H * (1 - SHORE), seed: 0, soft: 1.6, air: 0.96, low: 0.12, foot: H, pool: 1 });
  trees(o, shore, 7, 12, 46, 0.34, (X) => 0.62 + 0.38 * Math.sin(X * 0.006 + 1), undefined, true);
  // A tongue of land from the right, nearer.
  const tongue: Depth = { base: at + 34, rise: 26, air: 0.24, low: 0.42, pool: 40, soft: 1.0, phase: [0.9, 1.4, 0.2], ends: 900 };
  o.hill(tongue, true), o.hill(tongue);
  trees(o, tongue, 21, 17, 104, 0.45, (X) => 0.95 - 0.55 * sst(300, 640, X), 700, true);
  // Reeds at one's feet.
  const near: Depth = { base: 1420, rise: 0, air: 0.04, low: 0.10, pool: 60, soft: 0.75, phase: [0, 0, 0] };
  const r = dice(61);
  for (const [X0, wide, n, tall] of [[90, 230, 30, 230], [1010, 130, 13, 150]] as const)
    for (let i = 0; i < n; i++) {
      const g = (r() + r() + r()) / 1.5 - 1;
      const high = tall * (0.45 + 0.6 * r()) * (1 - 0.45 * Math.abs(g));
      const lean = -high * (0.05 + 0.30 * r()) + g * high * 0.12;
      o.put(near, X0 + g * wide, 1432, { kind: REED, half: Math.abs(lean) + 14, tall: high, seed: r(), a: [lean * o.u, (r() - 0.5) * 5 * o.u, (1.7 + 1.3 * r()) * o.u, r() < 0.16 ? 1 : 0] });
    }
  return { things: o.things };
}
