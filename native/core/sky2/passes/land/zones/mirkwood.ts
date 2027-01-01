// Mirkwood and its mountains: the dark trunks, webs and eyes that it has had from the first, the old road that is still open under them, and the black
// stream; black firs on torn heights; and outside, grass gone yellow before a wall of trees that lets no light in.

import { sst } from '../../../../../../src/weather/worker/env';
import { FIR, PEAK, type Shape, WALL, WATER } from '../draw';
import { BLOCK, CRAG, type Grown, type Off, STONE, THREAD } from '../grown';
import { grass } from '../places';
import { type Depth, Drawn, type Made, SHORE, dice } from '../scenes';
import { heap, mirkwood as today, old, tufts } from '../woods';
import { snag } from './snag';
import { lea, turf } from './turf';
import type { Zone } from './zone';

const EDGE = 32, SPIRE = 33, WAY = 34, ROCK = 35, TOOTH = 36, TURF = 37, SNAG = 38;
const over = (X: number) => (W: number, H: number): [number, number][] => [[W - (X * H) / 1440, 2 * W]];
const SHAPES: readonly Shape[] = [
  turf(TURF),
  // A steep blunt hill, all wood: its line is uneven with the tops of trees, more here and less there; those that stand out of it are put on it (`tooth()`). a: how large they are, px; how far its top leans.
  { kind: TOOTH, name: 'tooth', glsl: `
  vec3 tooth() {
    float k = q.x / vBox.z - vA.y * 0.4, s = vHow.y * 6.283, top = vBox.w * pow(max(1.0 - pow(abs(k), 1.8), 0.0), 1.15) * (0.86 + 0.09 * sin(k * 3.1 + s) + 0.05 * sin(k * 7.3 + s * 2.7));
    float g = q.x / vA.x, some = smoothstep(0.30, 0.70, noise(vec2(g * 0.028 + vHow.y, 0.3)).r); top += vA.x * ((noise(vec2(g * 0.11 + vHow.y, 0.6)).g - 0.5) * 1.5 + (noise(vec2(g * 0.42 + vHow.y, 0.9)).r - 0.5) * 1.6 * some);
    return vec3(cov(min((top - q.y) * 0.8, vBox.z - abs(q.x))), 0.15, 0.0);
  }` },
  // The edge of the wood: crowns grown into each other, and under them trunks before the dark. a: where its middle is along all of it, px; how large a crown is, px; a hollow way in: its x from the middle and half its width (0: none); b: how far it goes down at its left end.
  { kind: EDGE, name: 'edge', glsl: `
  vec3 edge() {
    float x = q.x + vA.x, S = vA.y, i = floor(x / S), top = -99.0, near = 0.0;
    for (int k = -1; k < 2; k++) {
      float n = i + float(k); vec2 h = hash2(vec2(n, vHow.y * 31.0)); float c = (n + 0.3 + 0.4 * h.x) * S, e = 1.0 - pow(abs(x - c) / (S * (0.70 + 0.35 * h.y)), 2.0), t = vBox.w * (0.62 + 0.30 * h.y) + S * 0.42 * (e - 1.0); if (t > top) { top = t; near = h.x; }
    }
    vec2 g = q / S; top += (noise(g * 0.30 + vHow.y).r - 0.5) * S * 0.34 + (noise(g * 1.1 + vHow.y).g - 0.5) * S * 0.20; top *= mix(1.0, smoothstep(-vBox.z, -vBox.z * 0.35, q.x), vB.x);
    float d = min(top - q.y, vBox.z - abs(q.x)), y = q.y / vBox.w, leaf = noise((g + vec2(0.0, 0.10)) * 0.42 + vHow.y).r - noise(g * 0.42 + vHow.y).r;
    float tone = 0.03 + 0.05 * near - leaf * 0.10 + 0.10 * smoothstep(S * 0.30, 0.0, d);
    // Trunks, pale beside what is between them.
    float n = floor(x / S * 3.4), f = abs(fract(x / S * 3.4) - 0.5 + (hash(vec2(n, 2.0)) - 0.5) * 0.5) * S / 3.4, stem = smoothstep(1.0, -0.5, f - S * 0.035 * (0.6 + hash(vec2(n, 8.0)))) * smoothstep(0.40, 0.18, y + 0.10 * near);
    tone = mix(tone, 0.0, smoothstep(0.36, 0.20, y + 0.12 * (near - 0.5)) * 0.95) + 0.17 * stem;
    if (vA.w > 0.0) { vec2 p = vec2((q.x - vA.z) / vA.w, q.y / (vA.w * 2.1)); float in_ = 1.0 - length(p * vec2(1.0 + 0.15 * sin(p.y * 7.0), 1.0)); tone *= smoothstep(0.02, -0.10, in_); tone += 0.17 * smoothstep(0.10, 0.0, abs(in_ + 0.05)) * smoothstep(1.1, 0.8, p.y); }
    return vec3(cov(d), sat(tone), 0.0);
  }` },
  snag(SNAG),
  // A needle of rock, broken off. a: how far it leans.
  { kind: SPIRE, name: 'spire', glsl: `
  vec3 spire() {
    float y = q.y / vBox.w, n = noise(vec2(y * 0.30, vHow.y)).r - 0.5, m = noise(vec2(y * 1.1, vHow.y + 0.4)).g - 0.5, x = q.x - vA.x * y * vBox.w - n * vBox.z * 0.7, w = vBox.z * (0.86 * pow(sat(1.0 - y), 0.55) * (1.0 + 0.5 * m) + 0.12 * step(y, 0.96));
    float d = min(w - abs(x), vBox.w * (0.94 + 0.10 * sign(x) * n) - q.y), face = smoothstep(-1.0, 1.0, x / w); return vec3(cov(d), 0.08 + 0.10 * face + 0.10 * noise(vec2(x / vBox.z * 0.12, y * 0.4 + vHow.y)).b, 0.0);
  }` },
  // The old road over open land: from one's feet to where it is lost. a: where it ends (x from its foot's middle), how far it winds, half its width at the foot, all px.
  { kind: WAY, name: 'way', glsl: `
  vec3 way() {
    float t = sat(q.y / vBox.w), k = 1.0 - t, mid = vA.x * (1.0 - k * k) + vA.y * sin(t * 5.0) * k * t * 2.0, w = vA.z * (0.035 + 0.965 * pow(k, 1.7)), x = (q.x - mid) / w;
    float ruts = smoothstep(0.30, 0.10, abs(abs(x) - 0.46)), n = noise(vec2(x * 0.12, log(k + 0.06) * 0.8)).r, d = (1.0 - abs(x) + 0.35 * (n - 0.5)) * w;
    return vec3(smoothstep(-0.10 * w - 0.6, 0.12 * w + 0.6, d) * smoothstep(1.0, 0.93, t) * 0.95, 0.52 + 0.30 * n - 0.20 * ruts, 0.0);
  }` },
  // A great boulder with moss on it.
  { kind: ROCK, name: 'rock', glsl: `
  vec3 rock() {
    float k = q.x / vBox.z, a = abs(k), top = vBox.w * sqrt(max(1.0 - pow(a, 2.4), 0.0)) * (0.84 + 0.22 * sin(k * 2.4 + vHow.y * 7.0)) + (noise(vec2(k * 0.20 + vHow.y, 0.3)).r - 0.5) * vBox.w * 0.30 * (1.0 - a), d = min((top - q.y) * 0.8, (1.0 - a) * vBox.z);
    return vec3(cov(d), 0.07 + 0.10 * noise(vec2(k * 0.10, q.y / vBox.z * 0.10) + vHow.y).r, 0.0);
  }` },
];

/** A stretch of the wood's edge along the ground: `tall` px, crowns of `size`; `hollow`: where a way goes in, X. */
function edge(o: Drawn, d: Depth, X: number, half: number, tall: number, size: number, seed: number, falls = 0, hollow?: readonly [number, number]): void {
  o.put(d, X, d.base + 6, { kind: EDGE, half, tall, seed, a: [-X * o.u, size * o.u, hollow ? (X - hollow[0]) * o.u : 0, hollow ? hollow[1] * o.u : 0], b: [falls, 0, 0, 0] });
}
/** Black firs, of every size, close; `thick` as for trees. */
function firs(o: Drawn, d: Depth, seed: number, step: number, tall: number, thick: (X: number) => number, y = (X: number): number => o.ground(d, X) / o.u): void {
  const r = dice(seed);
  for (let X = -step; X < o.wide * 0.88; X += step * (0.4 + r())) {
    const [a, b, c, e] = [r(), r(), r(), r()], high = tall * (0.45 + 0.85 * b * b);
    if (a < thick(X)) o.put(d, X, y(X) + high * 0.05, { kind: FIR, half: high * (0.15 + 0.10 * c), tall: high, seed: e, a: [12 + 10 * c, 0.75 + 0.3 * e, 0, 0], more: [(c - 0.5) * 0.10, 0, 0, 0] });
  }
}
const dead = (o: Drawn, d: Depth, X: number, y: number, tall: number, seed: number, lean = 0): void => void o.put(d, X, y, { kind: SNAG, half: tall * 0.5, tall, seed, a: [lean, 0, 0, 0] });

/** 0: the old road and the wall of the wood, with the way in; 1: tall yellow grass, thorn, a ruin's last stones; the wood behind all of it. */
function open(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o;
  o.hill({ base: 1150, rise: 50, waves: 0.8, air: 0.74, low: 0.95, pool: 90, soft: 2.6, phase: [2.0 + seat, 1.2, 0.2] });
  edge(o, { base: 1206, rise: 0, air: 0.50, low: 0.86, pool: 80, soft: 1.8, phase: [0, 0, 0] }, 700, 1300, 190, 62, 0.31);
  if (seat === 0) {
    edge(o, { base: 1258, rise: 0, air: 0.22, low: 0.40, pool: 70, soft: 1.1, phase: [0, 0, 0] }, 1000, 1040, 330, 118, 0.62, 0, [350, 58]);
    const c: Depth = { base: 1262, rise: 14, waves: 0.8, air: 0.24, low: 0.40, pool: 90, soft: 1.0, phase: [1.2, 0.4, 2.8] };
    lea(o, c, TURF, 0.42);
    o.put({ ...c, air: 0.05, low: 0.05 }, 560, 1436, { kind: WAY, half: 520, tall: 174, seed: 0.3, a: [210 * u, 50 * u, 128 * u, 0] });
    dead(o, { ...c, air: 0.10, low: 0.20 }, 640, 1300, 170, 0.44, 0.10);
    for (const [X, s] of [[232, 0.2], [214, 0.7], [486, 0.5]] as const) o.put({ ...c, air: 0.16 }, X, 1290, { kind: ROCK, half: 17 + 12 * s, tall: 14 + 10 * s, seed: s });
  } else {
    edge(o, { base: 1250, rise: 0, air: 0.30, low: 0.56, pool: 70, soft: 1.2, phase: [0, 0, 0] }, 1000, 1040, 250, 92, 0.17);
    lea(o, { base: 1256, rise: 6, waves: 0.8, air: 0.30, low: 0.50, pool: 70, soft: 1.0, phase: [0.2, 1.4, 2.8] }, TURF, 0.40);
    const c: Depth = { base: 1300, rise: 40, waves: 0.8, air: 0.18, low: 0.38, pool: 90, soft: 1.0, phase: [2.2, 1.4, 2.8], rough: 6 };
    lea(o, c, TURF, 0.46);
    for (const [X, wide, tall] of [[404, 62, 44], [330, 40, 78], [262, 74, 26]] as const) o.put({ ...c, air: 0.14, low: 0.30 }, X, o.ground(c, X) / u + 6, { kind: WALL, half: wide / 2, tall, seed: 0.4, a: [-X * u, 0, 0, 0], b: [0, 0, 0, u] });
    dead(o, { ...c, air: 0.10, low: 0.24 }, 470, o.ground(c, 470) / u + 8, 210, 0.71, -0.08), dead(o, { ...c, air: 0.12, low: 0.24 }, 1010, o.ground(c, 1010) / u + 8, 160, 0.23, 0.12);
  }
  lea(o, { base: seat ? 1410 : 1428, rise: 16, waves: 1, air: 0.04, low: 0.10, pool: 80, soft: 0.8, phase: [2.0, 3.0, 4.4] }, TURF, 0.24);
  grass(o, 737 + seat, seat ? 112 : 66, (X) => (seat ? 0.8 : sst(420, 760, Math.abs(X - 560) + 300) * 0.8 + 0.1));
  return { things: o.things };
}

/** 0: the double peak of the Emyn-nu-Fuin over firs; 1: needles of rock over the tops of the trees, a ledge; 2: Mirkwood's own hills, a row of dark teeth. */
function heights(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o;
  const peak = (X: number, y: number, half: number, tall: number, air: number, seed: number, at: number, l: number, r: number, crag = 0.34): void => {
    o.things.push({ kind: PEAK, x: W - X * u, y: y * u, half: half * u, tall: tall * 1.1 * u, seed, soft: Math.max(0.8, 1.5 * u), air, low: 0.96, foot: y * u, pool: tall * 0.55 * u, a: [crag, 0, 1, at], b: [l, r, 0, 0] });
  };
  if (seat === 2) {
    // (None of them whole: some lean, one is broken.)
    for (const [air, y, tall, size, all] of [
      [0.62, 1230, 170, 12, [[90, 120, 0.9], [300, 105, 1.1], [500, 130, 0.8], [740, 150, 1], [1000, 120, 1.15], [1280, 150, 0.9], [1560, 140, 1.1], [1840, 150, 0.9]]],
      [0.40, 1300, 250, 17, [[196, 128, 0.84], [408, 104, 1.22], [600, 116, 0.70], [900, 170, 0.9], [1220, 150, 1.05], [1620, 200, 0.8]]],
      [0.18, 1396, 190, 27, [[60, 190, 0.8], [660, 170, 0.62], [1120, 210, 0.75], [1560, 200, 0.6]]],
    ] as const) {
      const d: Depth = { base: y - 14, rise: 12, waves: 1, air, low: air + 0.30, pool: 130, soft: 0.9 + air, phase: [0.4, 1.0, 2.0] };
      const r = dice(781 + y);
      for (const [X, half, k] of all) {
        const [seed, lean, wide, high] = [(X * 0.137) % 1, (((X * 0.31) % 1) - 0.5) * 0.5, half * 1.45, tall * k * 0.86], s = seed * 6.283;
        // (As in the shape.)
        const top = (at: number): number => {
          const q = (X - at) / wide - lean * 0.4;
          return high * Math.max(1 - Math.abs(q) ** 1.8, 0) ** 1.15 * (0.86 + 0.09 * Math.sin(q * 3.1 + s) + 0.05 * Math.sin(q * 7.3 + s * 2.7));
        };
        // Old firs that stand out of the others: two or three together, then a long bare stretch; high and low.
        for (let at = X - wide * (0.9 - 0.3 * r()); at < X + wide * 0.85; at += size * (3 + 7 * r()))
          for (let i = 0, n = 1 + Math.floor(3.6 * r()), x = at; i < n; i++, x += size * (0.5 + 1.1 * r())) {
            const fir = size * (1.5 + 3.4 * r() * r());
            o.put(d, x, y - top(x) + size * 0.7, { kind: FIR, half: fir * (0.22 + 0.10 * r()), tall: fir, seed: r(), a: [9 + 8 * r(), 0.8, 0, 0], more: [(r() - 0.5) * 0.12, 0, 0, 0] });
          }
        o.put(d, X, y, { kind: TOOTH, half: wide, tall: high, seed, a: [size * u, lean, 0, 0] });
      }
      o.hill(d);
    }
  } else {
    if (seat === 0) {
      peak(1500, 1230, 760, 300, 0.66, 0.31, 0.1, 0.72, 0.76), peak(960, 1240, 520, 360, 0.56, 0.77, -0.1, 0.66, 0.7);
      peak(452, 1260, 300, 520, 0.34, 0.24, 0.05, 0.52, 0.42, 0.40), peak(252, 1260, 290, 452, 0.30, 0.61, -0.08, 0.40, 0.58, 0.40);
    } else {
      peak(1200, 1230, 900, 330, 0.62, 0.45, 0.2, 0.70, 0.76), peak(120, 1250, 460, 380, 0.46, 0.12, -0.1, 0.6, 0.66);
      for (const [X, half, tall, s, lean] of [[428, 34, 330, 0.31, 0.05], [356, 44, 430, 0.67, -0.03], [292, 28, 270, 0.12, 0.08], [236, 24, 180, 0.88, -0.06]] as const) o.put({ base: 1230, rise: 0, air: 0.26, low: 0.80, pool: 220, soft: 1.1, phase: [0, 0, 0] }, X, 1240, { kind: SPIRE, half, tall, seed: s, a: [lean, 0, 0, 0] });
    }
    const a: Depth = { base: 1212, rise: 90, waves: 0.9, air: 0.36, low: 0.84, pool: 120, soft: 1.4, phase: [2.6 + seat, 1.0, 0.4] };
    o.hill(a), firs(o, a, 741 + seat, 17, 74, () => 0.95);
    const b: Depth = { base: 1306, rise: 110, waves: 0.9, air: 0.16, low: 0.46, pool: 140, soft: 1.0, phase: [4.2 + seat * 2, 2.0, 1.4], rough: 8 };
    o.hill(b), firs(o, b, 743 + seat, 24, 150, (X) => 0.55 + 0.45 * Math.sin(X * 0.008 + 1));
  }
  const c: Depth = { base: 1398, rise: 44, waves: 1, air: 0.06, low: 0.20, pool: 110, soft: 0.85, phase: [1.4 + seat, 0.4, 2.0], rough: 10 };
  const r = dice(751 + seat);
  for (const [X, k] of [[520, 1], [142, 0.8], [980, 1.1], [1300, 0.8]] as const) o.put(c, X, o.ground(c, X) / u + 12, { kind: ROCK, half: 62 * k, tall: 54 * k, seed: r() });
  for (const [X, tall] of seat === 1 ? ([[610, 340], [676, 250], [86, 300]] as const) : ([[650, 380], [590, 230], [60, 330], [118, 210], [1180, 360]] as const)) o.put(c, X, o.ground(c, X) / u + 14, { kind: FIR, half: tall * 0.19, tall, seed: r(), a: [19, 0.85, 0, 0], more: [(r() - 0.5) * 0.08, 0, 0, 0] });
  o.hill(c);
  grass(o, 757 + seat, 26, () => 0.4);
  return { things: o.things };
}

/** The black pools: no wind comes here, dead trees stand in them. */
function water(W: number, H: number): Made {
  const o = new Drawn(W, H), at = SHORE * 1440;
  edge(o, { base: at + 2, rise: 0, air: 0.56, low: 0.90, pool: 90, soft: 1.8, phase: [0, 0, 0] }, 800, 1400, 230, 70, 0.41);
  o.things.push({ kind: WATER, x: W / 2, y: H, half: W / 2 + 20, tall: H * (1 - SHORE), seed: 0, soft: 1.6, air: 0.80, low: 0.06, foot: H, pool: 1 });
  const bank: Depth = { base: at + 24, rise: 18, air: 0.22, low: 0.44, pool: 60, soft: 1.0, phase: [0.9, 1.4, 0.2], ends: 520 };
  o.hill(bank, true), o.hill(bank);
  for (const mirror of [true, false]) {
    const y = (X: number): number => o.ground(bank, X) / o.u + 5;
    for (const [X, tall, s, lean] of [[380, 300, 0.27, 0.16], [246, 390, 0.64, -0.10], [120, 330, 0.91, 0.06]] as const) o.put(bank, X, y(X), { kind: SNAG, half: tall * 0.5, tall, seed: s, a: [lean, 0, 0, 0], mirror });
    for (const [X, tall, s, dy, air] of [[640, 210, 0.38, 46, 0.24], [1160, 260, 0.83, 60, 0.20], [500, 120, 0.15, 84, 0.14]] as const) o.put({ ...bank, air, low: air + 0.1 }, X, at + dy, { kind: SNAG, half: tall * 0.5, tall, seed: s, a: [s < 0.5 ? 0.18 : -0.14, 0, 0, 0], mirror });
  }
  o.hill({ base: 1424, rise: 14, waves: 1, air: 0.03, low: 0.08, pool: 60, soft: 0.8, phase: [2.0, 3.0, 4.4] });
  grass(o, 761, 96, (X) => 0.4 + 0.5 * Math.sin(X * 0.007));
  return { things: o.things };
}

const line = (o: Grown, f: Off, r: () => number, x0: number, y0: number, x1: number, y1: number, sag: number, much: number): void => o.put(f, THREAD, x0, y0, Math.abs(sag) + 2, 0, r(), [(x0 - x1) * o.u, (y1 - y0) * o.u, (x0 > x1 ? -sag : sag) * o.u, much * 0.8]);
/** 0: as it always was; 1: the Old Forest Road under leaning trunks; 2: the black stream; 3: the mountains' wood: knotted oaks on and under a wall of rock. */
function* wood(o: Grown, seat: number): Generator<void, void> {
  if (seat === 0) return yield* today(o);
  const r = dice(771 + seat);
  for (const [f, step, w, rich] of [[{ air: 0.86, low: 1, foot: 1180, pool: 330, soft: 2.6 }, 66, 9, 0], [{ air: 0.70, low: 1, foot: 1220, pool: 330, soft: 1.9 }, 128, 14, 0.6]] as const) {
    for (let X = step * 0.3; X < o.wide * 0.72; X += step * (0.45 + 1.1 * r())) if (seat !== 1 || Math.abs(X - 380) > step * 0.8) old(o, f, X, f.foot + 26 * (r() - 0.5), w * (0.6 + 0.8 * r()), r, rich);
    yield;
  }
  if (seat === 1) {
    // Away from one, nearer to each other on both sides; but none in a line with the next: here two together, there a gap, one half on the road.
    // How near, and at each [how far from the road's middle (1: its edge; under 0: right), how thick].
    const by: readonly (readonly [number, readonly (readonly [number, number])[]])[] = [
      [0.17, [[1.3, 0.9], [-2.4, 1.1]]], [0.23, [[-1.2, 0.8], [2.7, 1.2]]], [0.31, [[1.9, 0.7]]], [0.42, [[-1.7, 1.25], [-2.5, 0.6]]], [0.57, [[1.35, 0.75], [2.9, 1.1]]], [0.77, [[-1.05, 0.8]]], [1.02, [[1.12, 1.15], [-1.32, 0.95]]],
    ];
    for (const [i, [k, stand]] of by.entries()) {
      const y = 1190 + 212 * k, half = 216 * k + 24, middle = 380 + 86 * Math.sin(k * 3.9 + 0.2) * (0.35 + 0.65 * k), f: Off = { air: Math.max(0.03, 0.66 - 0.66 * k ** 0.6), low: Math.max(0.16, 1.0 - 0.85 * k), foot: y + 34 * k, pool: 80 + 200 * k, soft: 0.75 + 1.3 * (1 - Math.min(1, k)) };
      o.ground(f, y, 10 * k, 1, 14 * k, [1 + i, 0.5, 2.0]);
      for (const [off, w] of stand) {
        const X = middle + off * half, foot = y + (6 + 24 * r()) * k;
        old(o, f, X, foot, 46 * k * w, r, k > 0.5 ? 1.5 : 0.8), heap(o, f, X, foot, 30 * k, r(), 0);
      }
      // (Over it they reach each other.)
      if (k > 0.3) for (const [off] of stand) o.bough(f, middle + off * half * 0.94, 1190 - (560 + 220 * r()) * k, Math.sign(off) * (230 + 110 * r()) * k, -(60 + 90 * r()) * k, 9 * k, 1.2 * k, Math.sign(off) * 40 * k, 12 * k, r());
      // The road's old stones, where some are left.
      for (const side of [-1, 1]) for (let j = 0; j < 3; j++) if (r() < 0.6) o.put(f, STONE, middle + side * half * (0.45 + 0.25 * r()), y + (10 + 16 * j) * k, 14 * k * (0.7 + 0.7 * r()), 7 * k, r());
      yield;
    }
    const near: Off = { air: 0.02, low: 0.1, foot: 1440, pool: 90, soft: 0.8 };
    for (const [a, b, c, d, e] of [[560, 560, 226, 600, 40], [586, 760, 250, 700, 60], [548, 640, 330, 470, 20]] as const) line(o, near, r, a, b, c, d, e, 0.6);
    o.ground(near, 1426, 8, 1, 12, [0, 1, 2]);
    return;
  }
  if (seat === 2) {
    const far: Off = { air: 0.44, low: 0.94, foot: 1290, pool: 300, soft: 1.2 }, y = o.line(1276, 16, 1.1, [1.0, 0.4, 2.0]);
    for (const [X, w] of [[596, 27], [232, 30], [900, 24], [1340, 30], [30, 26]] as const) old(o, far, X, y(X) + 24, w, r, 1.2);
    o.ground(far, 1276, 16, 1.1, 14, [1.0, 0.4, 2.0]), tufts(o, far, y, r, 90, 26, 0);
    yield;
    // The stream: all black, and on it only long still lines of what light there is.
    const black: Off = { air: 0.0, low: 0.0, foot: 1440, pool: 90, soft: 1.4 };
    o.ground({ ...black, air: 0.34, low: 0.20 }, 1306, 3, 1, 0, [0, 0, 0]), o.ground(black, 1318, 3, 1, 0, [0, 0, 0]);
    for (let i = 0; i < 26; i++) {
      const t = r(), long = (40 + 150 * r()) * (0.4 + t);
      o.bough({ ...black, air: 0.30 - 0.2 * t, low: 0.30 - 0.2 * t }, 640 * r() + 90 + (i % 4 ? 0 : 700), 1322 + 74 * t, long, 0, 0.7 + 0.9 * t, 0.4, 0, 1.0, r(), 0.8);
    }
    yield;
    // A trunk that has fallen over it.
    const mid: Off = { air: 0.12, low: 0.24, foot: 1400, pool: 120, soft: 0.85 };
    o.bough(mid, 690, 1322, 420, 58, 30, 17, -10, 9, 0.37);
    for (const [t, l, s] of [[0.35, 90, 1], [0.52, 120, -0.4], [0.74, 80, 0.7]] as const) o.bough(mid, 690 - 420 * t, 1322 + 58 * t - 14, 50 * s, -l, 6, 0.8, 9, 5, r());
    const near: Off = { air: 0.02, low: 0.14, foot: 1440, pool: 120, soft: 0.75 }, yn = o.line(1398, 22, 1.4, [2.2, 0.8, 4.0]);
    const a = old(o, near, 186, yn(186) + 32, 52, r, 1.8);
    old(o, near, 1160, yn(1160) + 32, 46, r, 1.7);
    o.ground(near, 1398, 22, 1.4, 24, [2.2, 0.8, 4.0]), heap(o, near, 186, yn(186) + 6, 34, r(), 0), tufts(o, near, yn, r, 110, 34, 0);
    line(o, near, r, a(0.5)[0] + 40, a(0.5)[1], 590, 690, 50, 0.7), line(o, near, r, a(0.42)[0] + 40, a(0.42)[1], 604, 860, 70, 0.5);
    return;
  }
  // The mountains': a wall of rock goes up through the wood in steps, trees on its ledges; and blocks that have fallen from it.
  const wall: Off = { air: 0.36, low: 0.60, foot: 1320, pool: 330, soft: 1.3 };
  for (const [X, y, w] of [[228, 940, 13], [120, 800, 18], [452, 1180, 12]] as const) old(o, { ...wall, air: 0.42 }, X, y + 20, w, r, 0.9);
  o.put(wall, CRAG, 270, 1330, 500, 980, 0.37, [5, 0, 0.26]);
  yield;
  const mid: Off = { air: 0.22, low: 0.48, foot: 1340, pool: 260, soft: 1.05 };
  for (const [X, w] of [[620, 22], [860, 20], [1190, 27]] as const) old(o, { ...mid, air: 0.36, low: 0.86 }, X, 1310 + 0.05 * (X - 380), w, r, 1.1);
  o.put(mid, CRAG, 120, 1350, 330, 330, 0.81, [3, 0, 0.22]);
  for (const [X, half, tall, s] of [[486, 70, 80, 0.16], [980, 90, 74, 0.82]] as const) o.put(mid, BLOCK, X, 1338, half, tall, s, [0.36]);
  o.ground(mid, 1296, 40, 1, 30, [1.0, 0.4, 2.0]);
  yield;
  const near: Off = { air: 0.04, low: 0.22, foot: 1440, pool: 140, soft: 0.8 }, y = o.line(1392, 34, 1.4, [4.2, 0.8, 2.0]);
  old(o, near, 520, y(520) + 34, 40, r, 1.9), old(o, near, 1080, y(1080) + 30, 52, r, 1.7);
  yield;
  for (const [X, half, tall, s] of [[322, 124, 124, 0.12], [190, 80, 66, 0.86], [730, 96, 70, 0.90], [1330, 130, 100, 0.20]] as const) o.put(near, BLOCK, X, y(X) + 30, half, tall, s, [0.24]);
  o.ground(near, 1392, 34, 1.4, 34, [4.2, 0.8, 2.0]), tufts(o, near, y, r, 100, 30, 0);
}

const LAND = { haze: 0.86, sway: 1.5, night: [0.75, 0.9] } as const;
export const mirkwood: Zone = {
  id: 'mirkwood',
  shapes: SHAPES,
  scenes: {
    open: { ...LAND, night: [0.8, 0.2], make: open, top: 0.5, seats: 2, best: [370, 350], from: 0.58, to: 0.80, tint: [1.28, 1.14, 0.70], near: [2.1, 1.75, 0.80], sway: 6, say: 'yellow grass and the old road, and the black wall of the wood' },
    heights: { ...LAND, night: [0.85, 1.15], moonLow: 0.3, make: heights, above: over(900), top: 0.36, seats: 3, only: { 'emyn-nu-fuin': [0, 1] }, best: [350, 350, 380], from: 0.46, nightly: 0.40, to: 0.80, tint: [0.72, 0.98, 0.98], near: [0.70, 1.0, 0.92], say: 'a torn double peak or needles of rock over black firs; Mirkwood itself only a row of dark hills' },
    water: { ...LAND, night: [0.7, 0.6], make: water, above: over(700), top: 0.42, best: [330], from: 0.58, to: 0.78, tint: [0.80, 1.06, 0.80], near: [0.80, 1.05, 0.74], water: true, say: 'black pools with dead trees in them' },
    wood: { grow: wood, like: 'mirk', eyes: true, seats: 4, only: { 'emyn-nu-fuin': [3] }, best: [640, 380, 400, 370], say: 'dark trunks and webs, and something looks; the old road; the black stream; in the mountains a wall of rock in steps' },
  },
};
