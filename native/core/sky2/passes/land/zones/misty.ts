// The Misty Mountains with Redhorn and Goblin-town: peak behind peak with cloud between them, passes between walls of rock, gorges with white water, deep valleys of old
// firs, a burned forest. Redhorn is of red stone under its snow. Goblin-town is a rock with holes in it, and there is fire in them. Today's mountains and orc-town are layouts here.

import { FIR, GLOW, HILL, type Shape, STAKE, WATER } from '../draw';
import { foul, heights as today } from '../places';
import { type Depth, Drawn, type Made, SHORE, dice, trees } from '../scenes';
import { bluff, crags, fell, ranges } from './fell';
import { leafed } from './leafed';
import { lea, turf } from './turf';
import type { Zone } from './zone';

const PEAKS = 32, MOUTH = 33, BRIDGE = 34, BURNT = 35, ROCK = 36, PATH = 37, EAGLE = 38, BLUFF = 40, TURF = 41, LEAFED = 42;
const SHAPES: readonly Shape[] = [
  fell(PEAKS), bluff(BLUFF),
  turf(TURF), leafed(LEAFED),
  // The mouth of a cave: a low crooked arch in a rim of paler stone, a ledge before it that one can stand on, and fire in its depth. a: how much fire there is; how wide it is (part of its half).
  { kind: MOUTH, name: 'mouth', glsl: `
  vec3 mouth() {
    vec2 p = vec2(q.x / vBox.z, q.y / vBox.w); float k = vHow.y * 40.0; vec2 g = p + vec2(0.05 * sin(p.y * 6.0 + k) + 0.03 * sin(p.y * 15.0 + k * 1.7), 0.04 * sin(p.x * 9.0 + k * 2.1) + 0.02 * sin(p.x * 21.0 + k));
    float px = 1.4 * vHow.z / vBox.w, l = length(vec2(g.x / (0.55 * vA.y), max(g.y, 0.0) / 0.66)), hole = smoothstep(px, -px, (l - 1.0) * 0.5) * step(0.0, q.y), rim = smoothstep(1.30, 1.12, l + 0.05 * sin(g.x * 13.0 + k)) * step(0.0, q.y);
    float ledge = smoothstep(-px, px, min(0.012 - p.y + 0.03 * sin(p.x * 5.0 + k), p.y + 0.10 * (1.0 - p.x * p.x))) * smoothstep(0.86, 0.60, abs(p.x)), a = max(max(rim * 0.85, hole), ledge);
    float in_ = 0.22 + 0.85 * exp(-dot(vec2(g.x - 0.06, g.y * 1.2), vec2(g.x - 0.06, g.y * 1.2)) * 9.0), out_ = max(exp(-dot(p, p) * 3.0) - 0.05, 0.0);
    float tone = mix(0.62, 0.95, ledge); tone = mix(tone, 0.0, hole * (1.0 - ledge));
    return vec3(a, tone, vA.x * (hole * (1.0 - ledge) * in_ + 0.30 * out_ * (1.0 - hole)) * max(a, 0.6 * step(0.0, p.y)));
  }` },
  // One arch of stone over a gorge. a: how thick it is at its crown, px; how high its walls stand over the way, px; how much snow lies on it.
  { kind: BRIDGE, name: 'bridge', glsl: `
  vec3 bridge() {
    float k = q.x / vBox.z, way = vBox.w - vA.y - vBox.w * 0.10 * k * k, under = (vBox.w - vA.y - vA.x) * sqrt(max(1.0 - k * k * 1.10, 0.0)) - vBox.w * 0.02;
    float wall = way + vA.y * (0.86 + 0.14 * hash(vec2(floor(q.x / (vA.y * 0.9)), 3.0))), d = min(min(wall - q.y, q.y - under), vBox.z - abs(q.x));
    // The stones of the arch, on end round it.
    float r = q.y - under, an = atan(q.y, q.x) * vBox.z * 0.8 / vA.x, joint = smoothstep(0.0, 0.14, min(fract(an), 1.0 - fract(an))), ring = smoothstep(vA.x * 0.75, vA.x * 0.62, r);
    float stone = hash(vec2(floor(q.x / (vA.x * 0.8)), floor(q.y / (vA.x * 0.45)))), tone = mix(0.17 + 0.025 * stone, (0.21 + 0.03 * hash(vec2(floor(an), 7.0))) * mix(0.84, 1.0, joint), ring);
    return vec3(cov(d), mix(tone, 0.36, vA.z * smoothstep(vA.y * 0.45, 0.0, wall - q.y)), 0.0);
  }` },
  // What a fire has left of a fir: a pole, bent a little, with stumps of boughs. a: half its width at the foot, px; how many stumps (0 to 7).
  { kind: BURNT, name: 'burnt', glsl: `
  vec3 burnt() {
    float t = max(q.y / vBox.w, 0.0), seed = vHow.y, x = q.x - (noise(vec2(t * 0.16, seed)).r - 0.5) * vBox.z * 0.9 * t, w = vA.x * (1.0 - 0.78 * t) + vA.x * 0.8 * exp(-t * 26.0);
    float d = min(w - abs(x), (1.0 - t) * vBox.w * 0.4 - abs(x) + vA.x * 0.2 * sin(q.x * 2.0)), lit = smoothstep(-0.2, 0.9, x / w) * 0.24 + 0.10 * noise(vec2(x * 0.004, q.y * 0.0006 + seed)).g;
    for (int i = 0; i < 7; i++) {
      float n = float(i); if (n >= vA.y) break;
      vec2 h = hash2(vec2(n + 1.0, seed * 43.0)); float side = (i & 1) == 0 ? 1.0 : -1.0, o_ = x * side, len = vBox.z * (0.22 + 0.78 * h.x) * (1.0 - 0.45 * t), at = vBox.w * (0.26 + 0.60 * (n + h.y) / 7.0);
      float k = o_ / len; if (k < 0.0 || k > 1.0) continue;
      d = max(d, vA.x * (0.30 - 0.22 * k) * (1.0 - 0.5 * t) + 0.35 - abs(q.y - at + len * ((0.30 + 0.35 * h.y) * k - 0.42 * k * k)));
    }
    return vec3(cov(d), lit, 0.0);
  }` },
  // A boulder, or some that have fallen together. a: how much snow lies on it.
  { kind: ROCK, name: 'rock', glsl: `
  vec3 rock() {
    vec2 p = q / vBox.w; float W = vBox.z / vBox.w, seed = vHow.y, d = -9.0, tone = 0.0;
    for (int i = 0; i < 3; i++) {
      vec2 h = hash2(vec2(float(i) + 1.0, seed * 29.0)); float s = i == 0 ? 1.0 : 0.42 + 0.35 * h.x; vec2 c = i == 0 ? vec2(0.0) : vec2((h.y > 0.5 ? 1.0 : -1.0) * W * (0.35 + 0.3 * h.x), 0.0), v = (p - c) / vec2(W * 0.62 * s, 0.92 * s);
      float cut = (h.x - 0.5) * 0.8, e = 1.0 - max(max(abs(v.x) * 0.92 + v.y * 0.36, v.y + cut * v.x), abs(v.x - 0.2 * h.y) * 0.45 + v.y * 0.98); e += (noise(p * 0.12 + seed + h).r - 0.5) * 0.22;
      if (e * s > d) { d = e * s; tone = 0.05 + 0.07 * noise(p * 0.14 + seed).g; tone = mix(tone, 0.30, vA.x * smoothstep(0.42, 0.78, v.y + (noise(p * 0.30 + seed).r - 0.5) * 0.9)); }
    }
    return vec3(cov(d * vBox.w * 0.7), sat(tone), 0.0);
  }` },
  // A way that winds up a slope, narrower the farther up. a: half its width at the foot and at the end, px; how many bends; how far they go to the side (part of its half); b.y: how much lighter it is.
  { kind: PATH, name: 'path', glsl: `
  vec3 path() {
    float t = sat(q.y / vBox.w), far_ = 1.0 - pow(1.0 - t, 1.8), side = vA.w * vBox.z * (1.0 - 0.82 * t) * sin(far_ * vA.z * 3.14159 + vHow.y * 6.0) + (noise(vec2(t * 0.35, vHow.y)).r - 0.5) * vBox.z * 0.3;
    float w = mix(vA.x, vA.y, sqrt(t)) * (0.85 + 0.5 * noise(vec2(q.x * 0.0012, t * 1.1)).g), d = w - abs(q.x - side);
    return vec3(cov(d) * smoothstep(0.0, 0.06, t) * smoothstep(1.0, 0.94, t) * 0.7, 0.27 + vB.y + 0.16 * noise(q * 0.0035).r, 0.0);
  }` },
  // An eagle on wide still wings, far off.
  { kind: EAGLE, name: 'eagle', glsl: `
  vec3 eagle() {
    vec2 p = vec2(abs(q.x) / vBox.z, (q.y - vBox.w * 0.5) / vBox.z); float mid = 0.16 * p.x - 0.13 * p.x * p.x + 0.02, w = 0.085 * (1.0 - 0.35 * p.x) * smoothstep(1.02, 0.86, p.x);
    float wing = w - abs(p.y - mid), body = 0.075 - length(vec2(p.x, (p.y - 0.02) * 0.55)), d = max(wing, body) * vBox.z; return vec3(cov(d), 0.14, 0.0);
  }` },
];

const peaks = ranges(PEAKS), crag = crags(PEAKS);
function rocks(o: Drawn, d: Depth, seed: number, step: number, tall: number, snow: number, thick: (X: number) => number): void {
  const r = dice(seed);
  for (let X = -step; X < o.wide * 0.84; X += step * (0.4 + 1.2 * r())) {
    const [a, b, c] = [r(), r(), r()];
    if (a < thick(X)) o.put(d, X, o.ground(d, X) / o.u + tall * 0.34, { kind: ROCK, half: tall * (0.7 + 0.8 * c) * (0.5 + b), tall: tall * (0.5 + b), seed: c, a: [snow, 0, 0, 0] });
  }
}
/** The ground at one's feet: broken stone. */
const LEDGE: Depth = { base: 1418, rise: 26, waves: 1.3, air: 0.04, low: 0.12, pool: 90, soft: 0.8, phase: [2.8, 0.4, 1.6], rough: 44 };
/** Cloud that lies between two depths. */
const cloud = (o: Drawn, base: number, rise: number, air: number, turn: number): void => o.hill({ base, rise, waves: 0.8, air, low: 0.98, pool: 60, soft: 16, phase: [turn, turn * 1.7, turn * 0.6], rough: 30 });

/** The pass: a way that winds up between two walls to the gap under a great peak. `red`: Redhorn's, with its bridge. */
function pass(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o;
  peaks(o, { base: 1120, air: 0.66, low: 0.97, soft: 2 }, 1500, 900, 210, 0.41, 0.1, 0.8, 0.9);
  peaks(o, { base: 1130, air: 0.42, low: 0.95, soft: 1.5, pool: 260 }, 392, 560, 400, 0.13, -0.02, 1.0, 1.25, { snow: 0.72 });
  cloud(o, 1130, 26, 0.90, 1.3);
  // The slopes that come down to the gap from both sides.
  peaks(o, { base: 1235, air: 0.30, low: 0.90, soft: 1.2, pool: 170 }, 860, 420, 300, 0.77, 0.25, 0.85, 0.85, { snow: 0.30, light: -1 });
  peaks(o, { base: 1235, air: 0.26, low: 0.88, soft: 1.2, pool: 170 }, 20, 390, 330, 0.29, 0.1, 0.95, 0.9, { snow: 0.30 });
  const c: Depth = { base: 1300, rise: 40, waves: 0.9, air: 0.24, low: 0.74, pool: 110, soft: 1.0, phase: [0.6, 2.0, 4.0], rough: 26 };
  o.hill(c);
  o.put({ ...c, air: 0.34, low: 0.60, pool: 60 }, 400, 1424, { kind: PATH, half: 120, tall: 1424 - o.ground(c, 372) / u - 6, seed: 0.35, a: [24 * u, 2.4 * u, 3.1, 0.62] });
  trees(o, c, 611, 26, 58, 1, (X) => (X > 300 && X < 520 ? 0 : 0.40 + 0.4 * Math.sin(X * 0.011 + 0.8)));
  const wall: Depth = { ...LEDGE, air: 0.26, low: 0.66, pool: 270, soft: 1.8 };
  crag(o, wall, 850, 1450, 330, 520, 0.62, 1, 2.8, 0.34), crag(o, { ...wall, air: 0.22 }, 10, 1450, 250, 500, 0.24, -1, 2.6, 0.34), crag(o, wall, 1700, 1450, 520, 420, 0.81, -1, 1.8, 0.42);
  o.hill(LEDGE);
  rocks(o, LEDGE, 613, 120, 44, 0.5, (X) => 0.45 + 0.4 * Math.sin(X * 0.009 + 1.2));
  return { things: o.things };
}
/** Above the clouds: peak behind peak as far as one sees, one of them higher than the others; in the side of a dark one there are fires. */
function above(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o;
  for (const [X, half, tall, seed] of [[2300, 640, 150, 0.31], [1560, 620, 170, 0.57], [900, 560, 180, 0.83], [260, 520, 160, 0.45]] as const) peaks(o, { base: 1060, air: 0.70, low: 0.97, soft: 2 }, X, half, tall, seed, 0.1, 0.85, 0.9, { others: 0.8 });
  cloud(o, 1056, 16, 0.93, 0.4);
  peaks(o, { base: 1130, air: 0.52, low: 0.96, soft: 1.6 }, 1240, 560, 250, 0.71, -0.2, 0.9, 1.05);
  // The warrior of stone.
  peaks(o, { base: 1140, air: 0.40, low: 0.95, soft: 1.4, pool: 220 }, 350, 330, 430, 0.93, 0.04, 1.75, 1.5, { snow: 0.66, others: 0.48 });
  cloud(o, 1148, 22, 0.90, 2.6);
  const dark = { base: 1262, air: 0.22, low: 0.90, soft: 1.1, pool: 150 };
  peaks(o, dark, 700, 460, 215, 0.19, 0.22, 0.8, 0.95, { snow: 0.24, light: -1 });
  peaks(o, dark, 96, 330, 190, 0.66, -0.1, 0.9, 0.9, { snow: 0.24 });
  peaks(o, dark, 1700, 560, 240, 0.37, -0.1, 0.8, 0.9, { snow: 0.24 });
  // (Three and uneven: two alone would be eyes.)
  for (const [X, y, k] of [[566, 1196, 1], [540, 1210, 0.7], [604, 1214, 0.8], [158, 1178, 0.6]] as const) o.put({ ...LEDGE, air: 0.2, low: 0.4 }, X, y, { kind: GLOW, half: 13 * k, tall: 30 * k, seed: 0.4, a: [0.85, 0, 0, 0] });
  cloud(o, 1272, 26, 0.86, 4.0);
  const c: Depth = { base: 1352, rise: 58, waves: 1.0, air: 0.14, low: 0.60, pool: 120, soft: 0.95, phase: [4.4, 1.1, 2.7], rough: 40 };
  o.hill(c), rocks(o, c, 617, 70, 30, 0.7, (X) => 0.35 + 0.4 * Math.sin(X * 0.008)), trees(o, c, 619, 70, 64, 1, () => 0.22);
  o.hill(LEDGE), rocks(o, LEDGE, 621, 130, 60, 0.6, (X) => 0.40 + 0.4 * Math.sin(X * 0.007 + 2));
  return { things: o.things };
}
/** Redhorn. 3: the mountain itself, and before it a gorge with the old bridge; 4: the trail along its side, under the wall. */
function redhorn(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o;
  peaks(o, { base: 1110, air: 0.68, low: 0.97, soft: 2 }, 1500, 860, 190, 0.41, 0.1, 0.8, 0.9);
  if (seat === 3) {
    peaks(o, { base: 1160, air: 0.40, low: 0.94, soft: 1.8, pool: 240 }, 380, 620, 460, 0.47, 0.04, 1.0, 1.2, { snow: 0.40, others: 0.56 });
    cloud(o, 1168, 24, 0.90, 1.9);
    const back: Depth = { base: 1290, rise: 34, waves: 1.0, air: 0.20, low: 0.78, pool: 100, soft: 1.0, phase: [0.6, 2.0, 4.0], rough: 30 };
    o.hill(back), trees(o, back, 631, 40, 50, 1, () => 0.3);
    const near: Depth = { ...LEDGE, air: 0.17, low: 0.48, pool: 160, soft: 1.2 };
    o.put({ ...near, air: 0.10, low: 0.26 }, 366, 1400, { kind: BRIDGE, half: 252, tall: 124, seed: 0.4, a: [21 * u, 15 * u, 0.8, 0] });
    crag(o, near, 735, 1460, 270, 225, 0.62, 1, 3.0, 0.5), crag(o, near, 28, 1460, 230, 236, 0.24, -1, 3.0, 0.5), crag(o, near, 1480, 1460, 500, 240, 0.81, -1, 1.6, 0.5);
    o.hill({ ...LEDGE, base: 1432, rise: 12 }), rocks(o, { ...LEDGE, base: 1432, rise: 12 }, 633, 110, 34, 0.8, (X) => (X > 230 && X < 530 ? 0.1 : 0.7));
  } else {
    peaks(o, { base: 1150, air: 0.36, low: 0.94, soft: 1.4, pool: 220 }, 520, 520, 330, 0.71, 0.0, 1.0, 1.1, { snow: 0.52 });
    cloud(o, 1160, 24, 0.90, 0.7);
    // The wall that one goes under, with the trail as a ledge along its foot; and the depth beside it.
    peaks(o, { base: 1290, air: 0.24, low: 0.90, soft: 1.1, pool: 140 }, 1150, 520, 210, 0.19, -0.1, 0.8, 0.95, { snow: 0.3 });
    const wall: Depth = { ...LEDGE, air: 0.30, low: 0.60, pool: 280, soft: 1.8 };
    crag(o, wall, 90, 1450, 400, 680, 0.35, -1, 2.2, 0.26), crag(o, { ...wall, air: 0.24 }, 60, 1450, 330, 300, 0.77, -1, 2.0, 0.24);
    const ledge: Depth = { base: 1392, rise: 26, waves: 0.8, air: 0.07, low: 0.24, pool: 80, soft: 0.85, phase: [5.2, 1.0, 0.3], rough: 24 };
    o.hill(ledge), rocks(o, ledge, 637, 120, 38, 1, () => 0.55);
    o.hill({ ...LEDGE, base: 1428, rise: 14 });
  }
  return { things: o.things };
}

/** 0: the foothills, bare, with the trail over them and an old thorn by it; 1: a river in its dale, with high banks. (No mountains: one would think one stood among them.) */
function open(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o;
  const fir = (d: Depth, X: number, y: number, tall: number, seed: number): void => o.put(d, X, y, { kind: FIR, half: tall * 0.17, tall, seed, a: [17, 0.75, 0, 0], more: [(seed - 0.5) * 0.06, 0, 0, 0] });
  if (seat === 0) {
    lea(o, { base: 1112, rise: 96, waves: 0.8, air: 0.76, low: 0.96, pool: 110, soft: 3.0, phase: [2.2, 0.9, 1.4] }, TURF, 0.3, 0.4);
    lea(o, { base: 1162, rise: 104, waves: 0.9, air: 0.58, low: 0.92, pool: 120, soft: 1.9, phase: [4.9, 2.2, 0.3] }, TURF, 0.36, 0.4);
    const a: Depth = { base: 1236, rise: 96, waves: 0.9, air: 0.38, low: 0.76, pool: 130, soft: 1.3, phase: [0.7, 0.2, 2.6] };
    lea(o, a, TURF, 0.40, 0.4);
    for (const [X, tall, s] of [[690, 44, 0.3], [712, 58, 0.62], [752, 36, 0.81], [1180, 52, 0.44], [1236, 40, 0.13]] as const) fir({ ...a, air: 0.34, low: 0.6 }, X, o.ground(a, X) / u + 5, tall, s);
    const b: Depth = { base: 1330, rise: 74, waves: 0.8, air: 0.18, low: 0.46, pool: 130, soft: 1.0, phase: [2.6, 0.3, 3.1] };
    lea(o, b, TURF, 0.42, 0.4);
    o.put({ ...b, air: 0.34, low: 0.42 }, 420, 1424, { kind: PATH, half: 110, tall: 1424 - o.ground(b, 420) / u - 4, seed: 0.72, a: [22 * u, 3 * u, 2.4, 0.6], b: [0, 0.45, 0, 0] });
    o.put({ ...b, air: 0.13, low: 0.17 }, 318, o.ground(b, 318) / u + 8, { kind: LEAFED, half: 82, tall: 132, seed: 0.37, a: [0, 4.6 * u, 0, 0.30], b: [1, 1, 0.08, 0.22], more: [0.10, 0, 0, 0] });
  } else {
    lea(o, { base: 1120, rise: 60, waves: 0.8, air: 0.76, low: 0.96, pool: 90, soft: 3.0, phase: [2.2, 0.9, 1.4] }, TURF, 0.3, 0.4);
    // Its sides, one behind the other, now from the left and now from the right.
    const side = (d: Pick<Depth, 'air' | 'low' | 'pool' | 'soft'>, X: number, y: number, half: number, tall: number, seed: number, way: number): void =>
      o.put({ ...LEDGE, ...d, base: y }, X, y, { kind: BLUFF, half, tall, seed, a: [way, 0.40, 0, 0], b: [0, 0, 0, u] });
    side({ air: 0.64, low: 0.93, pool: 110, soft: 1.9 }, 1080, 1200, 800, 128, 0.22, 1), side({ air: 0.56, low: 0.90, pool: 120, soft: 1.8 }, 10, 1216, 520, 150, 0.61, -1);
    side({ air: 0.42, low: 0.80, pool: 150, soft: 1.4 }, 1250, 1286, 860, 200, 0.83, 1);
    const bed: Depth = { base: 1282, rise: 14, waves: 0.8, air: 0.72, low: 0.22, pool: 150, soft: 4, phase: [1.0, 2.0, 0.2] };
    lea(o, bed, TURF, 0.36, 0.4);
    // (The nearer the less air: it is one flat ground.)
    Object.assign(o.things.at(-1)!, { foot: 1430 * u });
    // The river, pale, and gone behind the next bend.
    o.put({ ...bed, air: 0.84, low: 0.70, pool: 110 }, 440, 1440, { kind: PATH, half: 190, tall: 168, seed: 0.12, a: [64 * u, 6 * u, 2.3, 0.62], b: [0, 0.9, 0, 0] });
    side({ air: 0.24, low: 0.56, pool: 170, soft: 1.1 }, -60, 1400, 520, 236, 0.35, -1), side({ air: 0.18, low: 0.48, pool: 170, soft: 1.0 }, 1600, 1410, 1050, 270, 0.47, 1);
    for (const [X, tall, s] of [[664, 150, 0.52], [712, 112, 0.21], [246, 128, 0.71]] as const) fir({ ...bed, air: 0.15, low: 0.34 }, X, 1392, tall, s);
  }
  o.hill(LEDGE), rocks(o, LEDGE, 661 + seat, 210, 30, 0, (X) => 0.3 + 0.3 * Math.sin(X * 0.008 + seat * 2));
  return { things: o.things };
}

/** 0: a deep valley, all of it old firs, and the mountains stand over it; 1: the burned forest: black poles in ash and smoke. */
function wood(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o, r = dice(673 + seat);
  if (seat === 0) {
    peaks(o, { base: 1010, air: 0.52, low: 0.96, soft: 1.7 }, 360, 540, 330, 0.55, 0.0, 1.0, 1.1, { snow: 0.7, soft: 0 }), peaks(o, { base: 1010, air: 0.62, low: 0.97, soft: 2 }, 1400, 800, 250, 0.31, 0.1, 0.8, 0.9, { soft: 0 });
    // The two sides of the valley, and its floor.
    const side = (d: Depth, seed: number, step: number, tall: number, k: number): void => {
      const rise = (X: number): number => k * Math.min(1, Math.abs(X - 384) / 900) ** 0.8;
      o.hill({ ...d, rise: 24, base: d.base });
      const q = dice(seed), row: [number, number][] = [];
      for (let X = -30; X < o.wide * 0.86; X += step * (0.5 + 0.8 * q())) row.push([X, q()]);
      for (const [X, b] of row) { const high = tall * (0.62 + 0.62 * b); o.put(d, X, o.ground({ ...d, rise: 24 }, X) / u - rise(X) + tall * 0.1, { kind: FIR, half: high * (0.17 + 0.06 * q()), tall: high, seed: q(), a: [13 + 8 * q(), 0.6 + 0.3 * q(), 0, 0], more: [(q() - 0.5) * 0.05, 0, 0, 0] }); }
    };
    side({ base: 1110, rise: 24, air: 0.56, low: 0.95, pool: 130, soft: 1.8, phase: [1, 2, 3] }, 677, 9, 74, 150);
    side({ base: 1190, rise: 24, air: 0.40, low: 0.92, pool: 170, soft: 1.4, phase: [2, 0.4, 1] }, 683, 17, 128, 150);
    side({ base: 1284, rise: 24, air: 0.24, low: 0.84, pool: 220, soft: 1.1, phase: [0.4, 1, 2.2] }, 691, 36, 220, 120);
    const near: Depth = { base: 1410, rise: 30, waves: 1, air: 0.07, low: 0.40, pool: 240, soft: 0.85, phase: [4.2, 0.9, 2.7], rough: 20 };
    o.hill(near);
    for (const [X, tall, s] of [[604, 560, 0.35], [694, 470, 0.71], [226, 520, 0.52], [130, 600, 0.13], [1010, 520, 0.88], [1190, 600, 0.27], [1500, 540, 0.62], [1730, 600, 0.44]] as const) o.put(near, X, o.ground(near, X) / u + 24, { kind: FIR, half: tall * 0.19, tall, seed: s, a: [22, 0.75, 0, 0], more: [(s - 0.5) * 0.04, 0, 0, 0] });
  } else {
    peaks(o, { base: 1060, air: 0.66, low: 0.97, soft: 2 }, 560, 800, 220, 0.55, 0.2, 0.9, 0.9, { snow: 0.6, soft: 0 });
    const row = (d: Depth, step: number, tall: number, w: number): void => {
      o.hill(d);
      for (let X = -20; X < o.wide * 0.86; X += step * (0.35 + 1.3 * r())) {
        const high = tall * (0.42 + 0.75 * r());
        o.put(d, X, o.ground(d, X) / u + 10, { kind: BURNT, half: high * (0.09 + 0.08 * r()), tall: high, seed: r(), a: [w * (0.7 + 0.6 * r()) * u, 2 + 5 * r(), 0, 0], more: [(r() - 0.5) * (r() < 0.12 ? 0.8 : 0.16), 0, 0, 0] });
      }
    };
    row({ base: 1136, rise: 40, air: 0.70, low: 0.96, pool: 170, soft: 2.0, phase: [1.2, 0.3, 2.0], rough: 14 }, 15, 170, 2.0);
    row({ base: 1210, rise: 42, air: 0.50, low: 0.93, pool: 220, soft: 1.5, phase: [3.4, 1.2, 0.4], rough: 14 }, 30, 290, 3.4);
    row({ base: 1300, rise: 40, air: 0.28, low: 0.84, pool: 280, soft: 1.1, phase: [0.4, 2.9, 1.3], rough: 14 }, 66, 450, 6);
    const near: Depth = { base: 1404, rise: 30, waves: 1, air: 0.07, low: 0.42, pool: 220, soft: 0.85, phase: [2.2, 4.4, 5.0], rough: 24 };
    o.hill(near);
    for (const [X, tall, w, s, lean] of [[332, 690, 13, 0.23, 0.03], [498, 470, 9, 0.61, -0.07], [180, 560, 10, 0.87, 0.05], [900, 640, 12, 0.41, -0.03], [1080, 420, 8, 0.19, 0.12], [1480, 660, 12, 0.73, 0.04]] as const) o.put(near, X, o.ground(near, X) / u + 18, { kind: BURNT, half: tall * 0.13, tall, seed: s, a: [w * u, 7, 0, 0], more: [lean, 0, 0, 0] });
  }
  o.hill({ ...LEDGE, base: 1428, rise: 16 });
  return { things: o.things };
}

/** 0: a river between walls; 1: a mountain lake that has the peaks in it. */
function water(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o, at = SHORE * 1440;
  const lake = (): void => void o.things.push({ kind: WATER, x: W / 2, y: H, half: W / 2 + 20, tall: H * (1 - SHORE), seed: 0, soft: 1.6, air: 0.96, low: 0.12, foot: H, pool: 1 });
  if (seat === 0) {
    peaks(o, { base: at - 40, air: 0.58, low: 0.97, soft: 1.8 }, 430, 460, 290, 0.71, 0.05, 1.15, 1.05, { snow: 0.7 });
    cloud(o, at - 24, 16, 0.92, 1.1);
    lake();
    const bank = (d: Partial<Depth>, X: number, half: number, tall: number, seed: number, side: number, snow: number): void => {
      const e: Depth = { ...LEDGE, base: at + 4, ...d };
      for (const mirror of [true, false]) crag(o, e, X, e.base, half, mirror ? tall * 0.7 : tall, seed, side, 3.0, snow, { more: [0, 0, 1, 0.26], b: side > 0 ? [0.95, 2.2, 0.74, 0.03] : [2.2, 0.95, 0.74, 0.03], ...(mirror ? { mirror, soft: 3 * u } : {}) });
    };
    bank({ air: 0.52, low: 0.90, pool: 170, soft: 2.0 }, 900, 400, 280, 0.22, 1, 0.4), bank({ air: 0.52, low: 0.90, pool: 170, soft: 2.0 }, 90, 270, 300, 0.57, -1, 0.4);
    bank({ air: 0.46, low: 0.84, pool: 220, soft: 1.8, base: at + 22 }, 1120, 480, 420, 0.82, 1, 0.3), bank({ air: 0.42, low: 0.80, pool: 220, soft: 1.8, base: at + 26 }, 10, 240, 420, 0.24, -1, 0.24);
    const r = dice(701);
    for (const [X, y, k] of [[300, 1210, 0.8], [356, 1226, 0.5], [540, 1262, 1.2], [620, 1250, 0.7], [210, 1330, 1.7], [980, 1300, 1.5], [1300, 1270, 1.1]] as const) for (const mirror of [true, false]) o.put({ ...LEDGE, air: 0.14, low: 0.24 }, X, y, { kind: ROCK, half: 46 * k, tall: 34 * k, seed: r(), a: [0, 0, 0, 0], mirror, ...(mirror ? { soft: 2.4 * u } : {}) });
  } else {
    // (What is mirrored is a little lower than what stands: else its summit would be under one's feet.)
    const both = (X: number, half: number, tall: number, air: number, seed: number, l: number, r_: number, snow: number): void => {
      for (const mirror of [true, false]) peaks(o, { base: at - 2, air, low: mirror ? 0.86 : 0.95, soft: mirror ? 3.4 : 1.5, pool: tall * (mirror ? 0.3 : 0.55) }, X, half, mirror ? tall * 0.6 : tall, seed, 0.02, l * (mirror ? 1.6 : 1), r_ * (mirror ? 1.6 : 1), { snow, mirror, down: 0, soft: 0 });
    };
    both(1700, 760, 230, 0.62, 0.41, 0.8, 0.9, 0.6), both(1000, 480, 210, 0.58, 0.83, 0.9, 0.9, 0.6), both(360, 520, 390, 0.40, 0.67, 1.0, 1.15, 0.66);
    lake();
    // (The water is laid over what is under its shore: what it mirrors comes after it.)
    const mirrored = o.things.filter((t) => t.mirror);
    o.things.push(...mirrored);
    const shore: Depth = { base: at + 3, rise: 12, air: 0.36, low: 0.78, pool: 40, soft: 1.3, phase: [2.0, 0.4, 3.1], rough: 16 };
    trees(o, shore, 709, 13, 48, 1, (X) => 0.35 + 0.6 * Math.sin(X * 0.0075 + 0.6), undefined, true);
    const spit: Depth = { base: at + 40, rise: 20, air: 0.16, low: 0.34, pool: 40, soft: 1.0, phase: [0.9, 1.4, 0.2], ends: 330 };
    o.hill(spit, true), o.hill(spit), trees(o, spit, 719, 26, 150, 1, () => 0.8, 270, true);
  }
  o.hill({ ...LEDGE, base: 1430, rise: 18 }), rocks(o, { ...LEDGE, base: 1430, rise: 18 }, 727 + seat, 120, 46, 0, (X) => 0.45 + 0.4 * Math.sin(X * 0.009 + seat));
  return { things: o.things };
}

/** 0: today's; 1: the front of Goblin-town: a black rock full of holes with fire in them, ladders and stakes before it. */
function town(W: number, H: number, seat: number): Made {
  if (seat === 0) return foul(W, H);
  const o = new Drawn(W, H), { u } = o, r = dice(733);
  peaks(o, { base: 1090, air: 0.62, low: 0.97, soft: 2 }, 1300, 900, 210, 0.31, 0.1, 0.8, 0.9), peaks(o, { base: 1090, air: 0.54, low: 0.96, soft: 1.8 }, 340, 520, 300, 0.77, 0.1, 1, 1);
  const back: Depth = { ...LEDGE, base: 1260, air: 0.44, low: 0.90, pool: 170, soft: 2.0 }, front: Depth = { ...LEDGE, base: 1370, air: 0.22, low: 0.44, pool: 130, soft: 1.8 };
  crag(o, back, 860, 1300, 460, 380, 0.44, 1, 1.4, 0), crag(o, back, 60, 1300, 330, 370, 0.15, -1, 1.5, 0), crag(o, back, 1750, 1300, 620, 340, 0.7, -1, 1.3, 0);
  for (const [X, half, tall, seed] of [[1240, 520, 310, 0.27], [410, 430, 380, 0.62]] as const) o.put(front, X, 1430, { kind: PEAKS, half, tall, seed, a: [0.8, 0, 1, 0.02], b: [1.3, 1.4, 0.82, 0.66], more: [0, 0.3, 1, 0] });
  // (All of them at the foot of the rock, where one can go in: nothing hangs in the air.)
  const holes: [number, number, number, number][] = [[430, 1392, 1.3, 1], [308, 1388, 0.62, 0.8], [1200, 1390, 1.1, 0.9]];
  for (const [X, y, k, fire] of holes) {
    o.put({ ...front, air: 0.10, low: 0.12, soft: 1.0 }, X, y, { kind: MOUTH, half: 62 * k, tall: 96 * k, seed: r(), a: [fire, 0.9 + 0.2 * r(), 0, 0] });
  }
  o.hill({ base: 1398, rise: 24, waves: 1.2, air: 0.05, low: 0.14, pool: 90, soft: 0.8, phase: [1.0, 2.6, 5.2], rough: 22 });
  // Stakes on both sides of the great hole, leaning outwards.
  const d: Depth = { base: 1398, rise: 24, waves: 1.2, air: 0.05, low: 0.12, pool: 60, soft: 0.8, phase: [1.0, 2.6, 5.2] };
  for (let X = -10; X < o.wide * 0.82; X += 24 + 46 * r()) if ((X < 250 || X > 525) && Math.abs(X - 1200) > 86 && r() < 0.6) o.put(d, X, o.ground(d, X) / u + 8, { kind: STAKE, half: 9, tall: 46 + 62 * r(), seed: r(), a: [(2.6 + 1.6 * r()) * u, 0, 0, 0], more: [(r() - 0.5) * 0.5, 0, 0, 0] });
  rocks(o, d, 739, 170, 40, 0, (X) => (X > 230 && X < 540 ? 0 : 0.5));
  return { things: o.things };
}

const BLUE = { tint: [0.96, 0.98, 1.08] as [number, number, number], from: 0.50, nightly: 0.43, to: 0.80, haze: 0.88, sway: 3, snow: 0.8, night: [0.9, 1.2] as const };
const FIRE = { lamps: 0.95, lamp: [1, 0.40, 0.14] as [number, number, number], flicker: true };
const RED = { tint: [1.06, 0.95, 1.02] as [number, number, number], near: [2.3, 0.90, 0.70] as [number, number, number], snow: 0.9 };
const SKY: Depth = { base: 190, rise: 0, air: 0.30, low: 0.30, pool: 10, soft: 0.7, phase: [0, 0, 0] };
/** An eagle that goes over the valley on still wings. */
const eagle = { make: (o: Drawn, X: number): void => o.put(SKY, X, 170, { kind: EAGLE, half: 23, tall: 24, seed: 0.5 }), from: [980, 930], to: [140, 850], seconds: 75, every: [260, 800], when: 'day', bob: [5, 11] } as const;
/** Torches in a row along a mountain's side: somebody is on the way home, and one does not want to meet them. */
const torches = (from: readonly [number, number], to: readonly [number, number]) => ({ make: (o: Drawn, X: number): void => [0, 15, 26, 45, 58].forEach((x, i) => o.put({ ...SKY, air: 0.2 }, X - x + 30, 186 + ((i * 7) % 5) - x * 0.06, { kind: GLOW, half: 8, tall: 17, seed: 0.3, a: [0.75 - 0.06 * i, 0, 0, 0] })), from, to, seconds: 150, every: [420, 1200], when: 'night', bob: [0.8, 1.7] }) as const;

export const misty: Zone = {
  id: 'misty-mountains',
  shapes: SHAPES,
  scenes: {
    heights: {
      ...BLUE, ...FIRE, top: 0.42, sway: 4, night: [0.85, 1.2],
      make: (W, H, seat) => (seat === 0 ? today(W, H) : seat === 1 ? pass(W, H) : seat === 2 ? above(W, H) : redhorn(W, H, seat)),
      seats: 5, only: { 'redhorn-pass': [3, 4] }, best: [330, 392, 350, 380, 400], own: { 0: { lamps: 0, flicker: false, snow: 0.55 }, 3: RED, 4: RED },
      say: 'the mountains as before; the pass between its walls; peaks over the clouds, fires in a mountain by night; Redhorn red under its snow, with the old bridge',
      goers: [eagle, torches([700, 1244], [420, 1226])],
    },
    road: { ...BLUE, top: 0.42, make: pass, best: [392], say: 'the way up to the High Pass between walls of rock', goers: [eagle] },
    open: { ...BLUE, top: 0.42, make: open, seats: 2, best: [360, 420], snow: 0, night: [0.95, 0.8], from: 0.58, to: 0.80, tint: [0.98, 1.06, 0.98], near: [1.45, 1.50, 0.98], say: 'bare foothills with a trail and an old thorn; a river in its dale between high banks', goers: [eagle] },
    wood: { ...BLUE, moonLow: 0.12, top: 0.42, make: wood, seats: 2, best: [384, 360], tint: [0.88, 1.02, 1.04], near: [0.80, 1.02, 0.92], own: { 1: { tint: [1.02, 0.98, 1.0], near: [1.1, 1.0, 0.95] } }, say: 'a deep valley of old firs under the peaks; the burned forest' },
    water: { ...BLUE, top: 0.42, make: water, seats: 2, best: [430, 360], to: 0.79, tint: [0.92, 1.0, 1.08], water: true, say: 'a river between walls of rock; a mountain lake with the peaks in it', goers: [eagle] },
    town: { make: town, seats: 2, best: [300, 430], from: 0.63, to: 0.83, haze: 0.92, tint: [1.10, 0.94, 0.76], near: [1.2, 0.95, 0.75], sway: 2, lamps: 0.95, lamp: [1, 0.36, 0.12], flicker: true, smoke: [0.5, 0.42, 0.75], own: { 1: { top: 0.42, from: 0.52, nightly: 0.48, tint: [1.02, 0.95, 0.94], bare: 1, bareFrom: 0.45 } }, say: "the orcs' town as before; the front of Goblin-town, a rock with fire in its holes" },
  },
};
