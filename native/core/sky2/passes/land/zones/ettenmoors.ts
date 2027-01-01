// The Ettenmoors with Angmar: high cold moors that break off sheer, one behind the other, with mist in the rifts between them, loose stone at the foot of their walls and firs
// that hang on at the edge; black pools on the top, the Bruinen in its gorge. Angmar is all else: a black castle with horned towers over its gate, dead trees that reach for one, a lake like an eye.

import { sst } from '../../../../../../src/weather/worker/env';
import { FIR, type Shape, WATER } from '../draw';
import { type Grown, type Off, STONE as ROUND } from '../grown';
import { grass } from '../places';
import { type Depth, Drawn, type Made, SHORE, dice } from '../scenes';
import { heap, old, tufts } from '../woods';
import { dead, horned, horns, pool, limb, teeth } from './dark';
import { boulder, scrub, track } from './ruin';
import { lea, turf } from './turf';
import type { Zone } from './zone';

const TURF = 32, STONE = 34, SCRUB = 35, TRACK = 36, HORNED = 39, TEETH = 40, LIMB = 41, TABLE = 42, TOR = 43, POOL = 44;
const SHAPES: readonly Shape[] = [
  turf(TURF), boulder(STONE), scrub(SCRUB), track(TRACK), horned(HORNED), teeth(TEETH), limb(LIMB),
  // A moor that is broken off: flat above, a sheer face in steps, and at its foot what has fallen from it. a: to which side; how much of its height is loose stone; how far that runs out, px; how light its turf.
  { kind: TABLE, name: 'table', glsl: `
  vec3 table() {
    float u = uSize.y / 1440.0, H = vBox.w, seed = vHow.y, x = q.x * vA.x, y = q.y / H, edge = vBox.z - vA.z * 2.0;
    // Where the face is at this height: it goes back in a few steps, each uneven.
    float n = noise(vec2(y * 0.34 + seed, 0.3)).r - 0.5, m = noise(vec2(q.y / u * 0.014, seed)).g - 0.5, face = edge + H * (0.10 * (1.0 - y) + 0.24 * n + 0.016 * m), s = sat(y / max(vA.y, 0.01));
    float stone = edge + H * 0.10 + vA.z * 1.5 * pow(1.0 - s, 1.7) * (0.8 + 0.5 * noise(vec2(q.x / u * 0.004, seed)).r) - H * 0.12 * s, in_ = max(face - x, (y < vA.y ? stone - x : -9.0));
    float top = H * (0.93 + 0.05 * (noise(vec2(q.x / u * 0.0012 + seed, 0.7)).r - 0.5)) + (noise(vec2(q.x / u * 0.006, seed)).g - 0.5) * 6.0 * u, d = min(top - q.y, in_);
    float down = (top - q.y) / u, rock = 0.15 + 0.10 * (noise(vec2(x / H * 0.55 + 0.15 * n + seed, y * 0.10)).r - 0.5) + 0.05 * (noise(vec2(x / H * 0.2, y * 0.7 + seed)).b - 0.5), loose = smoothstep(-6.0, 14.0, (stone - x) / u) * smoothstep(vA.y * 1.05, vA.y * 0.65, y + 0.12 * n);
    // Turf lies over its edge.
    float tone = mix(rock, 0.27 + 0.06 * m, loose); tone = mix(0.40 * vA.w, tone, smoothstep(3.0, 16.0, down + 9.0 * m));
    return vec3(cov(d) * smoothstep(-vBox.z, -vBox.z * 0.96, x) * step(-1.0, q.y), tone, 0.0);
  }` },
  // Rock that the wind has left in a pile: slabs on each other, no two of one size. a: how light; how many (3 to 6).
  { kind: TOR, name: 'tor', glsl: `
  vec3 tor() {
    float d = -99.0, tone = vA.x, H = vBox.w, W = vBox.z, seed = vHow.y, y0 = 0.0, sum = 0.0;
    for (int i = 0; i < 6; i++) { if (float(i) >= vA.y) break; sum += 0.7 + hash(vec2(float(i) + 1.0, seed * 37.0)); }
    for (int i = 0; i < 6; i++) {
      float n = float(i); if (n >= vA.y) break;
      float a = hash(vec2(n + 1.0, seed * 37.0)), b = hash(vec2(n + 9.0, seed * 37.0)), h = H * (0.7 + a) / max(sum, 0.1), w = W * (0.96 - 0.62 * n / vA.y) * (0.78 + 0.34 * b); vec2 p = q - vec2((b - 0.5) * W * 0.20, y0 + h * 0.5); p.y += p.x * (a - 0.5) * 0.30;
      vec2 r = vec2(w, h * 0.60); float bend = (noise(p / W * 0.45 + seed + n).r - 0.5) * 0.62, e = 1.0 - pow(pow(abs(p.x) / r.x, 3.0) + pow(abs(p.y) / r.y, 3.0), 0.3333) + bend * 0.6, in_ = e * min(r.x, r.y * 1.6);
      if (in_ > d) { d = in_; tone = vA.x * (0.80 + 0.40 * a) * (1.0 - 0.45 * smoothstep(-0.55, -0.95, p.y / r.y)); } y0 += h * 0.86;
    }
    return vec3(cov(d) * step(-2.0, q.y), tone, 0.0);
  }` },
  pool(POOL),
];

const NEAR: Depth = { base: 1420, rise: 20, waves: 1.0, air: 0.04, low: 0.10, pool: 80, soft: 0.8, phase: [2.0, 3.0, 4.4] };
/** Firs that have stood in the wind all their lives: X, how high, seed. */
function firs(o: Drawn, d: Depth, all: readonly (readonly [number, number, number])[], y = (X: number): number => o.ground(d, X) / o.u): void {
  for (const [X, tall, s] of all) o.put(d, X, y(X) + tall * 0.05 + 3, { kind: FIR, half: tall * (0.19 + 0.07 * s), tall, seed: s, a: [14 + 4 * s, 0.75, 0, 0], more: [0.05 + 0.10 * s, 0, 0, 0] });
}
function stones(o: Drawn, d: Depth, all: readonly (readonly [number, number, number])[], tone = 0.17, down = 7): void {
  for (const [X, half, tall] of all) o.put(d, X, o.ground(d, X) / o.u + down, { kind: STONE, half, tall, seed: (X * 0.137) % 1, a: [tone, 0, 0, 0] });
}
/** A tableland: turf on it, broken off sheer to the one side (1: to the right), loose stone at the foot of its face. X: where it breaks off; gives how high its top is there, for what stands on it. */
function table(o: Drawn, d: Depth, X: number, tall: number, run: number, seed: number, side: 1 | -1, { apron = 0.34, light = 1, mirror = false } = {}): (X: number) => number {
  // (Its box goes as far to the open side as its stones do.)
  const half = Math.max(run, tall * 3, side > 0 ? 2700 - X : 0) / 2, mid = X + side * (half - tall * 0.9);
  o.put(d, mid, d.base, { kind: TABLE, half, tall, seed, a: [side, apron, tall * 0.45 * o.u, light], ...(mirror ? { mirror, soft: 3 * o.u } : {}) });
  return () => d.base - tall * 0.93;
}

/** 0: tableland behind tableland, mist in the rifts between them; 1: the high moor, flat, with black pools of peat water that have the sky in them. */
function open(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o;
  if (seat === 0) {
    lea(o, { base: 1160, rise: 20, waves: 0.6, air: 0.78, low: 0.95, pool: 60, soft: 2.8, phase: [0.4, 1.2, 3.0] }, TURF, 0.3);
    const at = (base: number, air: number, low: number, pool: number, soft: number): Depth => ({ base, rise: 0, air, low, pool, soft, phase: [0, 0, 0] });
    table(o, at(1240, 0.60, 1, 90, 2.2), 700, 150, 1500, 0.31, 1), table(o, at(1240, 0.62, 1, 90, 2.1), 330, 116, 700, 0.77, -1);
    table(o, at(1310, 0.40, 1, 130, 1.6), 600, 170, 1700, 0.52, 1);
    const y = table(o, at(1370, 0.22, 0.95, 170, 1.2), 270, 290, 1000, 0.18, -1);
    firs(o, { ...at(1346, 0.20, 0.3, 40, 1.0) }, [[252, 92, 0.72], [206, 58, 0.2]], y);
    lea(o, { base: 1392, rise: 40, waves: 0.8, air: 0.13, low: 0.44, pool: 80, soft: 0.95, phase: [1.0, 1.0, 0.3], rough: 5 }, TURF, 0.42);
  } else {
    lea(o, { base: 1166, rise: 16, waves: 0.6, air: 0.74, low: 0.95, pool: 60, soft: 2.6, phase: [2.4, 1.2, 3.0] }, TURF, 0.3);
    const plain: Depth = { base: 1206, rise: 10, waves: 0.7, air: 0.52, low: 0.10, pool: 224, soft: 1.5, phase: [3.6, 0.4, 1.0] };
    lea(o, plain, TURF, 0.42);
    Object.assign(o.things.at(-1)!, { foot: 1430 * u });
    // The nearer the larger, and none like another.
    const tarn = (X: number, y: number, half: number, tall: number, air: number, seed: number): void => o.put({ ...plain, base: y, air, low: air, pool: 10, soft: 1 }, X, y, { kind: POOL, half, tall, seed, a: [0.5, 0, 0, 0] });
    tarn(560, 1236, 74, 9, 0.62, 0.3), tarn(232, 1252, 96, 13, 0.60, 0.7), tarn(1010, 1262, 130, 15, 0.58, 0.5), tarn(424, 1322, 214, 44, 0.60, 0.12), tarn(1220, 1356, 220, 40, 0.50, 0.9), tarn(90, 1342, 90, 22, 0.5, 0.4);
    const e: Depth = { ...plain, air: 0.17, low: 0.24, pool: 40 };
    for (const [X, y, k] of [[660, 1300, 0.8], [180, 1302, 0.7], [610, 1352, 1.2], [880, 1340, 1.0], [300, 1240, 0.5], [780, 1250, 0.5], [1480, 1310, 1]] as const) o.put(e, X, y, { kind: SCRUB, half: 66 * k, tall: 22 * k, seed: (X * 0.173) % 1, a: [0.13, 0, 0, 0] });
    o.put(e, 668, 1300, { kind: FIR, half: 13, tall: 62, seed: 0.3, a: [14, 0.7, 0, 0], more: [0.16, 0, 0, 0] });
  }
  lea(o, { ...NEAR, phase: [2.0 + seat, 3.0, 4.4] }, TURF, 0.24);
  grass(o, 1111 + seat, 54, (X) => 0.5 + 0.5 * Math.sin(X * 0.0051 + seat * 2));
  return { things: o.things };
}

/** The trail at the foot of the cliffs: a wall of stone over it on the one side, and on the other nothing but mist. */
function road(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o;
  const at = (base: number, air: number, low: number, pool: number, soft: number): Depth => ({ base, rise: 0, air, low, pool, soft, phase: [0, 0, 0] });
  table(o, at(1236, 0.66, 0.97, 130, 2.2), 330, 190, 900, 0.31, -1), table(o, at(1262, 0.48, 0.94, 170, 1.7), 262, 290, 900, 0.62, -1);
  const floor: Depth = { base: 1256, rise: 12, waves: 0.7, air: 0.62, low: 0.10, pool: 170, soft: 1.6, phase: [1.4, 4.0, 2.2] };
  lea(o, floor, TURF, 0.42), Object.assign(o.things.at(-1)!, { foot: 1430 * u });
  table(o, at(1330, 0.27, 0.62, 230, 1.2), 150, 500, 900, 0.18, -1, { apron: 0.26 });
  o.put({ ...floor, air: 0.46, low: 0.10 }, 520, 1440, { kind: TRACK, half: 430, tall: 172, seed: 0.3, foot: 1430 * u, pool: 160 * u, a: [168 * u, -58 * u, 170 * u, 0.62] });
  const e: Depth = { ...floor, base: 1330, air: 0.15, low: 0.22, pool: 40, soft: 1 };
  // What has come down from it.
  for (const [X, y, half, tall] of [[196, 1352, 72, 56], [286, 1338, 36, 24], [120, 1384, 84, 60], [326, 1312, 20, 12], [842, 1352, 48, 26]] as const) o.put(e, X, y, { kind: STONE, half, tall, seed: (X * 0.137) % 1, a: [0.17, 0, 0, 0] });
  firs(o, { ...e, air: 0.22 }, [[1010, 126, 0.42], [1070, 84, 0.81]], () => 1318);
  lea(o, { ...NEAR, base: 1428, rise: 10 }, TURF, 0.24);
  grass(o, 1121, 52, (X) => 0.12 + 0.88 * sst(110, 300, Math.abs(X - 520)));
  return { things: o.things };
}

/** 0: down into a rift between two high moors, and firs that hang on at its edge; 1: on the top, where the rock comes through in piles. */
function heights(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H);
  const at = (base: number, air: number, low: number, pool: number, soft: number): Depth => ({ base, rise: 0, air, low, pool, soft, phase: [0, 0, 0] });
  if (seat === 0) {
    // (What the rifts are full of.)
    o.hill({ base: 1210, rise: 20, waves: 0.8, air: 0.94, low: 1, pool: 40, soft: 18, phase: [1, 2, 0.5] });
    table(o, at(1240, 0.74, 1, 210, 2.6), 520, 330, 1500, 0.4, 1), table(o, at(1240, 0.72, 1, 210, 2.5), 330, 260, 900, 0.9, -1);
    table(o, at(1330, 0.56, 1, 280, 1.9), 640, 420, 1700, 0.62, 1), table(o, at(1330, 0.50, 1, 280, 1.8), 236, 360, 900, 0.25, -1);
    const l = table(o, at(1444, 0.28, 0.90, 330, 1.3), 780, 594, 1800, 0.11, 1), r = table(o, at(1444, 0.24, 0.88, 330, 1.2), 118, 524, 900, 0.83, -1);
    firs(o, at(1410, 0.18, 0.26, 40, 1), [[846, 104, 0.72], [902, 70, 0.3], [1240, 92, 0.6]], l), firs(o, at(1410, 0.16, 0.22, 40, 1), [[74, 84, 0.5]], r);
  } else {
    lea(o, { base: 1150, rise: 70, waves: 0.6, air: 0.76, low: 0.96, pool: 110, soft: 2.8, phase: [2.2, 0.9, 1.4] }, TURF, 0.3);
    lea(o, { base: 1216, rise: 60, waves: 0.7, air: 0.56, low: 0.92, pool: 110, soft: 1.8, phase: [4.7, 2.2, 0.3] }, TURF, 0.36);
    const b: Depth = { base: 1326, rise: 46, waves: 0.8, air: 0.24, low: 0.44, pool: 90, soft: 1.1, phase: [1.2, 0.6, 3.6], rough: 6 }, y = (X: number): number => o.ground(b, X) / o.u + 16;
    o.put({ ...b, air: 0.38, low: 0.66 }, 640, y(640) - 30, { kind: TOR, half: 66, tall: 96, seed: 0.7, a: [0.17, 4, 0, 0] });
    o.put(b, 372, y(372), { kind: TOR, half: 124, tall: 262, seed: 0.23, a: [0.17, 6, 0, 0] }), o.put(b, 210, y(210), { kind: TOR, half: 78, tall: 104, seed: 0.56, a: [0.17, 3, 0, 0] }), o.put(b, 1150, y(1150), { kind: TOR, half: 120, tall: 170, seed: 0.91, a: [0.17, 5, 0, 0] });
    lea(o, b, TURF, 0.42);
    stones(o, { ...b, air: 0.19, low: 0.32 }, [[498, 34, 20], [540, 16, 9], [900, 40, 22]], 0.17, 16);
  }
  lea(o, { ...NEAR, phase: [0.4 + seat, 2.8, 1.1] }, TURF, 0.24);
  grass(o, 1131 + seat, 46, (X) => 0.5 + 0.5 * Math.sin(X * 0.0049 + seat));
  return { things: o.things };
}

/** Angmar's castle: k how large; X, y: the middle of its foot; its wall: half its length, and over how much of it the ends go off into the haze. */
function castle(o: Drawn, d: Depth, X: number, y: number, k: number, fire: number, wall = 900, haze = 0): void {
  const far = { ...d, air: Math.min(0.9, d.air + 0.10), low: Math.min(0.96, d.low + 0.08) };
  const at = (f: Depth, dx: number, half: number, floor: number, tall: number, seed: number, more: Parameters<typeof horns>[9] = {}): void => horns(o, f, HORNED, X - dx * k, y, half * k, floor * k, tall * k, seed, { stone: 0.13, fire, ...more });
  // The citadel behind, higher the nearer its middle; no two alike.
  at(far, 36, 34, 400, 520, 0.2, { lit: 0.80, narrow: 0.36, bend: 0.35, many: 4 }), at(far, -46, 24, 296, 372, 0.6, { narrow: 0.3, many: 3 }), at(far, 112, 22, 262, 350, 0.8, { narrow: 0.34, many: 3 }), at(far, 196, 18, 190, 256, 0.35, { many: 3 }), at(far, -128, 16, 206, 262, 0.11, { many: 3 });
  // Its wall, and before that the keep's two towers with the gate between them.
  o.put(d, X, y, { kind: TEETH, half: wall * k, tall: 128 * k, seed: 0.4, a: [23 * k * o.u, 20 * k * o.u, haze * k * o.u, 0], b: [0, 0.13, 60 * k * o.u, 0] });
  at(d, -262, 26, 170, 214, 0.72, { many: 3, narrow: 0.12 }), at(d, 286, 24, 186, 240, 0.52, { many: 3, narrow: 0.14 });
  const near = { ...d, air: d.air * 0.72, low: d.low * 0.78 };
  at(near, -72, 30, 206, 262, 0.31, { many: 3, narrow: 0.14, lit: 0.66 }), at(near, 78, 32, 236, 304, 0.91, { many: 3, narrow: 0.16 });
  o.put(near, X, y, { kind: TEETH, half: 62 * k, tall: 158 * k, seed: 0.7, a: [21 * k * o.u, 20 * k * o.u, 0, 34 * k * o.u], b: [fire, 0.25, 96 * k * o.u, 0] });
}
/** Before the black gates. */
function town(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o, y = 1356;
  o.hill({ base: 1130, rise: 60, waves: 0.8, air: 0.72, low: 0.95, pool: 120, soft: 2.8, phase: [1.2, 0.4, 2.0], rough: 30 });
  castle(o, { base: y, rise: 0, air: 0.24, low: 0.56, pool: 230, soft: 1.1, phase: [0, 0, 0] }, 380, 1376, 1.18, 0.9);
  const d: Depth = { base: 1372, rise: 16, waves: 0.8, air: 0.12, low: 0.26, pool: 70, soft: 0.95, phase: [1.0, 2.6, 5.2], rough: 6 };
  o.hill(d);
  dead(o, { ...d, air: 0.10, low: 0.2 }, LIMB, 770, 1380, 340, 0.37, { form: 1, light: 0.05, turned: true }), dead(o, { ...d, air: 0.10, low: 0.2 }, LIMB, 1290, 1384, 380, 0.71, { form: 2, light: 0.05 });
  o.hill({ base: 1420, rise: 14, waves: 1, air: 0.03, low: 0.08, pool: 60, soft: 0.8, phase: [2, 3, 4], rough: 10 });
  void u;
  return { things: o.things };
}

/** 0: the Bruinen between its high banks, firs on them; 1: Angmar's black lake, and the castle over it. */
function water(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o, at = SHORE * 1440;
  const lake = (): void => void o.things.push({ kind: WATER, x: W / 2, y: H, half: W / 2 + 20, tall: H * (1 - SHORE), seed: 0, soft: 1.6, air: 0.96, low: 0.12, foot: H, pool: 1 });
  if (seat === 1) {
    o.hill({ base: at - 40, rise: 40, waves: 0.8, air: 0.74, low: 0.95, pool: 100, soft: 2.8, phase: [1.2, 0.4, 2.0], rough: 30 });
    const d: Depth = { base: at, rise: 0, air: 0.44, low: 0.90, pool: 210, soft: 1.8, phase: [0, 0, 0] };
    castle(o, d, 392, at + 2, 0.74, 0.55, 1400, 900), lake();
    const n = o.things.length; castle(o, { ...d, air: 0.16, low: 0.34, soft: 3 }, 392, at + 2, 0.74, 0.3, 1400, 900);
    for (const t of o.things.slice(n)) Object.assign(t, { mirror: 'below', soft: 3.4 * u });
    const s: Depth = { base: at + 3, rise: 10, waves: 1.2, air: 0.34, low: 0.60, pool: 40, soft: 1.3, phase: [2.0, 0.4, 3.1], rough: 12 };
    // The shore, low and black.
    for (const [X, half, tall] of [[340, 560, 30], [1180, 420, 34], [1700, 300, 26]] as const) for (const mirror of [true, false]) o.put({ ...s, air: 0.30, low: 0.5 }, X, at + 8, { kind: STONE, half, tall, seed: 0.3, a: [0.08, 0, 0, 0], ...(mirror ? { mirror: 'below' as const } : {}) });
    for (const [X, tall, sd, air] of [[128, 210, 0.23, 0.26], [40, 270, 0.61, 0.22], [700, 200, 0.87, 0.27], [792, 280, 0.41, 0.22], [1130, 230, 0.13, 0.26], [1400, 290, 0.5, 0.22]] as const) for (const mirror of ['below', false] as const) dead(o, { ...s, air, low: air + 0.16 }, LIMB, X, at - 8, tall, sd, { form: ([0, 1, 2] as const)[Math.round(sd * 100) % 3]!, light: 0.06, parts: 2, turned: X % 4 === 0, mirror });
    const e: Depth = { base: 1424, rise: 10, waves: 1, air: 0.03, low: 0.08, pool: 60, soft: 0.8, phase: [2, 3, 4], rough: 10 };
    o.hill(e);
    return { things: o.things };
  }
  // The gorge: its walls stand in the water.
  const d = (base: number, air: number, low: number, pool: number, soft: number): Depth => ({ base, rise: 0, air, low, pool, soft, phase: [0, 0, 0] });
  const wall = (e: Depth, X: number, tall: number, run: number, seed: number, side: 1 | -1): ((X: number) => number) => (table(o, { ...e, low: Math.min(1, e.low + 0.14) }, X, tall * 0.8, run, seed, side, { apron: 0.12, mirror: true }), table(o, e, X, tall, run, seed, side, { apron: 0.12 }));
  lake();
  wall(d(at + 2, 0.72, 1, 120, 2.6), 470, 130, 1500, 0.4, 1), wall(d(at + 2, 0.70, 1, 120, 2.5), 330, 100, 900, 0.9, -1);
  wall(d(at + 5, 0.52, 0.92, 150, 1.9), 610, 180, 1700, 0.62, 1);
  const r = wall(d(at + 12, 0.30, 0.74, 190, 1.3), 196, 240, 900, 0.25, -1), l = wall(d(at + 22, 0.24, 0.64, 220, 1.2), 850, 290, 1700, 0.11, 1);
  firs(o, d(at, 0.20, 0.3, 40, 1), [[930, 110, 0.72], [984, 70, 0.3], [1330, 96, 0.55]], l), firs(o, d(at, 0.26, 0.34, 40, 1), [[132, 92, 0.6], [92, 60, 0.15]], r);
  for (const [X, y, half, tall] of [[300, at + 52, 42, 24], [354, at + 62, 20, 11], [230, at + 104, 64, 36], [760, at + 70, 54, 32], [820, at + 84, 26, 14]] as const) for (const mirror of [true, false]) o.put(d(y, 0.13, 0.18, 30, 1), X, y, { kind: STONE, half, tall, seed: (X * 0.137) % 1, a: [0.15, 0, 0, 0], mirror });
  lea(o, { ...NEAR, base: 1430, rise: 12 }, TURF, 0.2), grass(o, 1141, 48, (X) => 0.4 + 0.5 * Math.sin(X * 0.006 + 1));
  return { things: o.things };
}

/** 0: old pines close together on a steep slope; 1: great fallen stones, and the pines round them; 2: Angmar's, black and twisted, boughs down to the ground like arms. */
function* wood(o: Grown, seat: number): Generator<void, void> {
  const r = dice(1151 + seat * 17), rows = dice(1181 + seat), at = [390, 400, 384][seat]!, green = seat === 2 ? 0 : 0.25;
  const pine = (f: Off, X: number, y: number, w: number, q: () => number, rich: number): void => {
    // Straight and high; what boughs it has down here are dead, short, and point a little down.
    const point = o.trunk(f, X, y, y + 60, w, w * 0.30, w * 0.7, 0, (q() - 0.5) * 50, q);
    if (rich > 0) o.behind(1, () => { for (let i = 0; i < 4 + 4 * rich; i++) { const [x, yy, ww] = point(0.34 + 0.62 * q()), way_ = q() < 0.5 ? -1 : 1, long = (26 + w * 3.6) * (0.4 + q()); o.bough(f, x, yy, way_ * long, long * (0.05 + 0.40 * q()), ww * 0.22, 0.5, way_ * long * 0.10, long * 0.04, q()); } });
  };
  const twisted = (f: Off, X: number, y: number, w: number, lean: number, q: () => number, rich: number): ((t: number) => [number, number, number]) => {
    for (let i = 0; i < 6 && rich > 0.9; i++) { const s = i % 2 ? 1 : -1, long = w * (1.8 + 2.8 * q()); o.bough(f, X - s * w * 0.6, y - 22 - w * (0.66 - 0.08 * i), s * long, w * (0.55 + 0.35 * q()), w * (0.44 - 0.035 * i), w * 0.05, s * w * 0.5, w * 0.18, q()); }
    const point = o.trunk(f, X, y, y + 60, w, w * (1.0 + 0.7 * q()), w * 0.8, 0, lean, q);
    if (rich > 0) o.behind(1, () => {
      for (let i = 0; i < Math.round(3 + 3 * rich); i++) {
        const [x, yy, ww] = point(0.30 + 0.62 * ((i + q()) / (3 + 3 * rich))), s = i % 2 ? 1 : -1, long = w * (4 + 4.5 * q());
        // Out and down in a great bend, then fingers from it.
        const arm = o.bough(f, x, yy, s * long, long * (0.10 + 0.75 * q()), ww * 0.42, 0.7, s * long * 0.20, long * 0.05, q());
        for (let k = 0; k < 4 * rich; k++) { const [bx, by] = arm(0.35 + 0.62 * q()), l = long * (0.14 + 0.22 * q()); o.bough(f, bx, by, s * l * (0.2 + 0.7 * q()), l * (q() < 0.7 ? 0.9 : -0.6), ww * 0.13, 0.4, s * l * 0.16, l * 0.06, q()); }
      }
    });
    return point;
  };
  const row = (f: Off, step: number, w: number, rich: number, free: number): void => {
    for (let X = step * 0.2; X < o.wide * 0.72; X += step * (0.35 + 1.35 * rows())) if (Math.abs(X - at) > free) {
      const y = f.foot + 26 * (rows() - 0.5), wide = w * (0.6 + 0.8 * rows());
      if (seat === 2) twisted(f, X, y, wide, (rows() - 0.5) * 220, rows, rich); else pine(f, X, y, wide, rows, rich);
    }
  };
  row({ air: 0.86, low: 1, foot: 1170, pool: 320, soft: 2.5 }, seat === 2 ? 90 : 50, seat === 2 ? 9 : 8, 0, 16);
  yield;
  row({ air: 0.70, low: 1, foot: 1225, pool: 320, soft: 1.8 }, seat === 2 ? 190 : 110, seat === 2 ? 15 : 13, 0.3, 46);
  yield;
  const mid: Off = { air: 0.40, low: 0.90, foot: 1320, pool: 280, soft: 1.15 }, near: Off = { air: 0.05, low: 0.24, foot: 1440, pool: 160, soft: 0.8 };
  if (seat === 2) {
    for (const [X, w, l] of [[620, 24, 150], [190, 21, -120], [960, 28, -90], [1400, 30, 140]] as const) twisted(mid, X, 1330, w, l, r, 0.9), yield;
    o.ground(mid, 1304, 22, 1.0, 20, [1.2, 0.5, 3.1]);
    const turns = [0.6, 2.9, 1.7] as const, y = o.line(1392, 24, 1.2, turns);
    twisted(near, 708, y(708) + 34, 54, -170, r, 1.3);
    yield;
    twisted(near, 90, y(90) + 34, 46, 190, r, 1.2);
    yield;
    if (o.wide > 1500) twisted(near, 1330, y(1330) + 34, 52, 130, rows, 1);
    for (const [X, half, tall] of [[470, 54, 30], [520, 26, 15], [1010, 60, 36]] as const) o.put(near, ROUND, X, y(X) + 18, half, tall, r());
    o.ground(near, 1392, 24, 1.2, 26, turns);
    for (const X of [708, 90, 1330]) heap(o, near, X, y(X) + 8, 38, r(), 0);
    tufts(o, near, y, rows, 170, 24, 0);
    return;
  }
  const slope = seat ? 0.7 : 1.7, turns = (k: number): readonly [number, number, number] => [-0.0021 * slope * 380 + k * 0.12, 1.0 + k, 2.0 + k * 1.7];
  const my = o.line(1300, seat ? 70 : 105, slope, turns(1));
  for (const [X, w] of seat ? ([[640, 18], [170, 20], [910, 22], [1250, 19], [1500, 24]] as const) : ([[560, 20], [640, 15], [236, 19], [860, 24], [1010, 18], [1360, 24]] as const)) pine(mid, X, my(X) + 28, w, r, 0.9), yield;
  if (!seat) for (const [X, half, tall] of [[424, 58, 44], [486, 30, 20], [1120, 70, 48]] as const) o.put(mid, ROUND, X, my(X) + 24, half, tall, r());
  o.ground(mid, 1300, seat ? 70 : 105, slope, 14, turns(1), green), tufts(o, mid, my, rows, 120, 20, green);
  yield;
  const y = o.line(1396, 56, slope, turns(2));
  if (seat) {
    // What the hill has let go of: great stones against each other, and the pines go round them.
    const f: Off = { air: 0.19, low: 0.44, foot: 1425, pool: 190, soft: 0.95 };
    for (const [X, half, tall, up] of [[428, 176, 226, 14], [262, 88, 84, 0], [640, 44, 36, -8]] as const) o.put(f, ROUND, X, y(X) + 26 - up, half, tall, (X * 0.137) % 1);
  } else for (const [X, half, tall] of [[300, 92, 66], [214, 44, 30], [1230, 90, 60]] as const) o.put({ ...near, air: 0.12, low: 0.30 }, ROUND, X, y(X) + 26, half, tall, r());
  for (const [X, w] of seat ? ([[760, 34], [44, 30], [1330, 36]] as const) : ([[716, 40], [104, 34], [1150, 30], [1440, 40]] as const)) pine(near, X, y(X) + 36, w, r, 1.2), yield;
  o.ground(near, 1396, 56, slope, 16, turns(2), green);
  for (const X of seat ? [760, 44, 1330] : [716, 104, 1440]) heap(o, near, X, y(X) + 8, 36, r(), green);
  tufts(o, near, y, rows, 100, 26, green);
}

type Three = [number, number, number];
const MOOR = { tint: [1.18, 1.06, 1.12] as Three, near: [2.15, 1.52, 1.72] as Three, haze: 0.84, sway: 4, night: [1.3, 0.5] as const, from: 0.60, to: 0.82 };
/** Angmar: a dirty red dusk that never lifts. */
const BLACK = { tint: [1.22, 0.84, 0.72] as Three, near: [1.05, 0.82, 0.80] as Three, haze: 0.86, lamps: 0.9, lamp: [1, 0.30, 0.10] as Three, flicker: true, night: [0.95, 0.5] as const };
const over = (X: number) => (W: number, H: number): [number, number][] => [[W - (X * H) / 1440, W]];

export const ettenmoors: Zone = {
  id: 'ettenmoors',
  shapes: SHAPES,
  scenes: {
    town: { ...BLACK, make: town, top: 0.42, above: over(760), best: [380], from: 0.46, nightly: 0.40, to: 0.86, say: "Angmar's black castle, horned towers over an iron gate with fire behind it" },
    open: { ...MOOR, make: open, seats: 2, best: [384, 404], say: 'moors that break off sheer, one behind the other, mist in the rifts; the flat top with its black pools' },
    road: { ...MOOR, make: road, best: [310], say: 'the trail at the foot of the cliffs' },
    heights: { ...MOOR, make: heights, seats: 2, above: over(900), top: 0.46, best: [384, 384], from: 0.54, nightly: 0.44, to: 0.82, say: 'down into a rift between two high moors; piles of rock on the top' },
    water: { ...MOOR, make: water, seats: 2, only: { angmar: [1] }, own: { 1: { ...BLACK, top: 0.42, from: 0.50, to: 0.80, haze: 0.90 } }, above: over(1700), top: 0.5, best: [400, 392], from: 0.58, to: 0.79, haze: 0.90, tint: [0.98, 1.02, 1.10], near: [1.45, 1.30, 1.34], water: true, say: "the Bruinen in its gorge; Angmar's black lake" },
    wood: { grow: wood, like: 'mirk', seats: 3, only: { angmar: [2] }, webs: 0, best: [390, 400, 384], within: [400, 1060, 320, 240], tint: { far: [1.36, 1.0, 1.30], lit: [1.36, 1.0, 1.28], glow: [1.60, 1.02, 1.36] },
      own: { 2: { eyes: true, within: [384, 1130, 260, 170], tint: { far: [1.35, 0.62, 0.62], lit: [1.10, 0.66, 0.66], glow: [2.7, 0.62, 0.58] } } }, say: "old pines on a steep slope; great fallen stones among them; Angmar's twisted wood" },
  },
};
