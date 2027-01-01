// The Tower Hills: high downs of chalk that stand like waves about to break, all of them the same way, green on their long backs and white where they fall; on
// them the three towers of the Elves, white too, broad and near enough to be read; and all that grows there is combed by the wind from the sea.

import { type Shape, WATER } from '../draw';
import { grass } from '../places';
import { type Depth, Drawn, type Hearth, type Made, SHORE, dice } from '../scenes';
import { lea, turf } from './turf';
import { type White, tower, whiteTower } from './white';
import type { Zone } from './zone';

const TURF = 32, TOWER = 33, SCARP = 34, ZIGZAG = 35, FLAG = 36;
const SHAPES: readonly Shape[] = [
  turf(TURF), whiteTower(TOWER),
  // A down: up in a long back, and off in a white face with grass creeping up it from below. a: which way it falls (1: to the right), where its crest is along it, how light its turf is, how white its face; b: how far it goes over into what is before it, px.
  { kind: SCARP, name: 'scarp', glsl: `
  vec3 scarp() {
    float u = uSize.y / 1440.0, k = 0.5 + 0.5 * vA.x * q.x / vBox.z, c = vA.y, s = sat(k / c), t = sat((k - c) / (1.0 - c)), seed = vHow.y, H = vBox.w * 0.94;
    float back = pow(sin(s * 1.5708), 1.7), fall = pow(1.0 - t, 2.1), n = noise(vec2(q.x / u * 0.0011 + seed, 0.3)).r - 0.5, h = (k < c ? back : fall), top = H * h * (1.0 + 0.10 * n * (1.0 - h));
    float d = (top - q.y) * (k < c ? 1.0 : 0.62); if (d < -4.0) return vec3(0.0);
    float down = (top - q.y) / u, p = noise(vec2(q.x / u * 0.0012 + seed, down * 0.0030)).r - 0.5, m = noise(vec2(q.x / u * 0.0060, down * 0.010 + seed)).g - 0.5;
    float turf_ = vA.z * (1.0 + 0.9 * p + 0.4 * m) * smoothstep(-2.0, 10.0, down);
    // Chalk: it comes through the turf in tongues, more of it the steeper it falls; soft everywhere.
    float slope = (k - c) * vBox.z * 2.0 / u, run = noise(vec2((slope + down * 0.55) * 0.0046 + seed, (slope - down) * 0.0010)).r - 0.5, bare = smoothstep(0.0, 150.0, slope + 130.0 * run + 90.0 * p) * smoothstep(-0.10, 0.22, run + 0.35 * p) * smoothstep(0.10, 0.50, q.y / H + 0.45 * run);
    return vec3(cov(d) * smoothstep(0.0, max(vB.x, 1.0), q.y + vB.x * 0.4 * m), mix(clamp(turf_, 0.0, 0.76), 0.86 + 0.06 * run, bare * vA.w * smoothstep(0.18, 0.58, noise(vec2((slope + down * 0.8) * 0.0090, (down - slope * 0.5) * 0.0036 + seed)).g)), 0.0);
  }` },
  // The way up to a tower: worn into the turf from side to side, grass in it. a: half as wide as it swings, px, half its own width at its foot, px, where it ends (x from its middle, px).
  { kind: ZIGZAG, name: 'zigzag', glsl: `
  vec3 zigzag() {
    float u = uSize.y / 1440.0, t = q.y / vBox.w, g = 1.0 - pow(1.0 - min(t, 1.0), 1.5), w = 14.5 * g + 0.5 + 0.7 * (noise(vec2(t * 0.9, 0.37)).r - 0.5), A = vA.x * (1.0 - 0.80 * g) * (0.86 + 0.5 * noise(vec2(t * 1.7, 0.81)).g);
    float way = A * cos(w) + vA.z * g, turn = 1.0 + A * abs(sin(w)) * 21.7 * sqrt(max(1.0 - t, 0.02)) / vBox.w;
    float worn = noise(q / u * vec2(0.0065, 0.017)).r, half_ = vA.y * (1.0 - 0.70 * g) * (0.55 + 0.9 * noise(q / u * vec2(0.0024, 0.005) + 0.3).g), d = half_ - abs(q.x - way) / sqrt(1.0 + turn * turn * 0.8) + (worn - 0.5) * half_ * 0.9;
    return vec3(smoothstep(-0.25 * half_, 0.55 * half_, d) * (0.35 + 0.65 * smoothstep(0.30, 0.52, worn)) * 0.80 * smoothstep(0.0, 0.10, t) * smoothstep(1.0, 0.96, t), 0.88, 0.0);
  }` },
  // A tree that the wind has combed: a short stem bent over, and all its leaves streaming to one side in flat layers. a: half its stem, px, which way (1: to the right), its tone.
  { kind: FLAG, name: 'flag', glsl: `
  vec3 flag() {
    float H = vBox.w, W = vBox.z, x = q.x * vA.y, y = q.y / H, seed = vHow.y, bend = W * (-0.34 + 0.30 * y * y), stem = min(vA.x * (1.0 - 0.6 * y + 0.7 * exp(-y / 0.05)) - abs(x - bend), H * 0.74 - q.y), clear_ = 1.0;
    vec2 f = vec2(x, q.y) + (vec2(noise(q / H * vec2(0.30, 0.55) + seed).r, noise(q / H * vec2(0.30, 0.55) + seed + 0.4).g) - 0.5) * H * 0.10;
    for (int i = 0; i < 6; i++) {
      float n = float(i); vec2 h = hash2(vec2(n + 1.0, seed * 57.0)); float up = 0.42 + 0.095 * n + 0.03 * h.x, long_ = W * (0.52 + 0.16 * h.y) * (1.0 - 0.11 * abs(n - 1.6));
      vec2 c = vec2(-W * 0.26 + long_ * 0.72, H * up + 0.10 * (f.x + W * 0.3)), p = (f - c) / vec2(long_, H * (0.075 + 0.02 * h.x)); clear_ *= 1.0 - 0.95 * exp(-dot(p, p) * 1.15);
    }
    float s = max(H * 0.020, 2.2), leaf = smoothstep(0.42, 0.80, 1.0 - clear_ + (noise(q / s * vec2(0.060, 0.120) + seed).g - 0.5) * 0.44 + (noise(q / s * vec2(0.022, 0.050) + seed + 0.3).r - 0.5) * 0.34) * 0.97;
    // Two boughs hold it up.
    for (int i = 0; i < 3; i++) { float n = float(i); vec2 a = vec2(-W * 0.26 + W * 0.02 * n, H * (0.34 + 0.13 * n)), v = vec2(W * (0.50 - 0.10 * n), H * 0.13), p = vec2(x, q.y) - a; float t = sat(dot(p, v) / dot(v, v)); stem = max(stem, vA.x * mix(0.55, 0.14, t) - length(p - v * t)); }
    return vec3(max(cov(stem) * smoothstep(0.0, H * 0.014 + 1.0, q.y), leaf), mix(vA.z * 0.5, vA.z * (0.86 + 0.24 * y), leaf), 0.0);
  }` },
];
const NEAR: Depth = { base: 1420, rise: 22, waves: 1.0, air: 0.04, low: 0.12, pool: 80, soft: 0.8, phase: [4.0, 3.0, 1.4] };
/** A down whose crest is at X. `falls`: to the right (1) or the left. */
function down(o: Drawn, d: Depth, X: number, y: number, half: number, tall: number, seed: number, { crest = 0.68, light = 0.58, white = 0.9, falls = 1, foot = 60 } = {}): void {
  o.put(d, X + falls * half * (2 * crest - 1), y, { kind: SCARP, half, tall: tall / 0.94, seed, a: [falls, crest, light, white], b: [foot * o.u, 0, 0, 0] });
}
const flag = (o: Drawn, d: Depth, X: number, y: number, tall: number, seed: number, wide = 0.85): void => o.put(d, X, y, { kind: FLAG, half: tall * wide, tall, seed, a: [tall * 0.030 * o.u, -1, 0.15, 0] });
const ELVEN: White = { top: 0, wide: 0.115, gallery: 0.70, door: 0.36, tone: 0.97, lit: 0.4 };
/** Where the back of a down lies at X, as `down` has it. */
const back = (X: number, crest: number, y: number, half: number, tall: number, at = 0.68): number => y - tall * Math.sin(Math.min(1, Math.max(0, (0.5 + (crest + half * (2 * at - 1) - X) / half / 2) / at)) * Math.PI / 2) ** 1.7;

/** 0: Elostirion near, on the highest of the hills, its way up from side to side; the other two behind. 1: the downs one behind the other, a tower on one. */
function heights(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), hearths: Hearth[] = [], { u } = o;
  const far: Depth = { base: 1240, rise: 0, air: 0.62, low: 0.95, pool: 200, soft: 1.8, phase: [0, 0, 0] }, mid: Depth = { ...far, air: 0.40, low: 0.80, soft: 1.3 }, near: Depth = { ...far, base: 1400, air: 0.17, low: 0.40, pool: 180, soft: 1.0 };
  if (seat === 0) {
    down(o, far, 1080, 1260, 620, 190, 0.7);
    tower(o, { ...far, air: 0.50, low: 0.62 }, TOWER, 156, 1250 - 219, 190, 0.7, ELVEN);
    down(o, far, 120, 1250, 420, 230, 0.2);
    tower(o, { ...mid, air: 0.36, low: 0.46 }, TOWER, 906, 1310 - 200, 236, 0.2, ELVEN);
    down(o, mid, 860, 1310, 480, 210, 0.4);
    // (Every tower before its hill: the turf goes over its foot.)
    tower(o, { ...near, air: 0.12, low: 0.20 }, TOWER, 446, 1440 - 365, 480, 0.5, { ...ELVEN, wide: 0.105 });
    down(o, near, 372, 1440, 660, 390, 0.9, { crest: 0.62, foot: 30 });
    o.put({ ...near, air: 0.14, low: 0.14 }, 520, 1438, { kind: ZIGZAG, half: 300, tall: 366, seed: 0, a: [190 * u, 15 * u, 74 * u, 0] });
    for (const [X, tall, s] of [[742, 116, 0.3], [806, 82, 0.8]] as const) flag(o, near, X, back(X, 372, 1440, 660, 390, 0.62) + 8, tall, s);
  } else {
    for (const [d, X, y, half, tall, s] of [[far, 1230, 1220, 560, 150, 0.1], [far, 560, 1230, 520, 176, 0.5], [mid, 1020, 1300, 560, 190, 0.8], [mid, 250, 1300, 500, 250, 0.3]] as const) {
      if (X === 250) tower(o, { ...mid, air: 0.32, low: 0.42 }, TOWER, 298, 1300 - 240, 250, 0.4, ELVEN);
      down(o, d, X, y, half, tall, s);
    }
    down(o, near, 640, 1450, 720, 240, 0.6, { foot: 30 });
    for (const [X, tall, s] of [[742, 124, 0.3], [820, 88, 0.8]] as const) flag(o, near, X, back(X, 640, 1450, 720, 240) + 8, tall, s);
  }
  lea(o, NEAR, TURF, 0.30);
  grass(o, 1301 + seat, 44, (X) => 0.5 + 0.5 * Math.sin(X * 0.0061 + seat));
  return { things: o.things, hearths };
}

/** Fields of long grass on the backs of the downs, silver where the wind goes; 0: the three towers over them; 1: the downs in a row, white where they fall. */
function open(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), hearths: Hearth[] = [], { u } = o, t = seat * 2.2;
  const far: Depth = { base: 1236, rise: 0, air: 0.56, low: 0.92, pool: 140, soft: 1.8, phase: [0, 0, 0] };
  if (seat === 0) {
    for (const [X, tall, s] of [[480, 176, 0.5], [312, 214, 0.2], [214, 150, 0.8]] as const) tower(o, { ...far, air: 0.36, low: 0.44 }, TOWER, X, back(X, 168, 1260, 760, 120, 0.74) + 13, tall, s, ELVEN);
    down(o, far, 168, 1260, 760, 120, 0.3, { crest: 0.74 });
  } else for (const [X, y, half, tall, s, air, crest] of [[1240, 1256, 620, 84, 0.8, 0.52, 0.62], [860, 1272, 560, 128, 0.4, 0.36, 0.52], [470, 1296, 640, 186, 0.1, 0.20, 0.36]] as const) down(o, { ...far, air, low: air + 0.22 }, X, y, half, tall, s, { crest, white: 1, foot: 24 });
  lea(o, { base: 1276, rise: 36, waves: 0.7, air: 0.34, low: 0.62, pool: 80, soft: 1.4, phase: [3.2 + t, 0.4, 1.0] }, TURF, 0.56, 1.0);
  lea(o, { base: 1346, rise: 38, waves: 0.8, air: 0.17, low: 0.38, pool: 90, soft: 1.0, phase: [1.4 + t, 4.0, 2.2] }, TURF, 0.60, 1.1);
  lea(o, { base: 1414, rise: 30, waves: 0.9, air: 0.06, low: 0.18, pool: 90, soft: 0.8, phase: [5.1 + t, 1.0, 0.3] }, TURF, 0.42);
  grass(o, 1321 + seat, 104, (X) => 0.55 + 0.45 * Math.sin(X * 0.0043 + t));
  return { things: o.things, hearths };
}

/** A grove on a ridge where the wind never stops: every tree streams the same way. */
function wood(W: number, H: number): Made {
  const o = new Drawn(W, H), hearths: Hearth[] = [], { u } = o, r = dice(1341);
  down(o, { base: 1240, rise: 0, air: 0.66, low: 0.95, pool: 200, soft: 1.9, phase: [0, 0, 0] }, 700, 1260, 900, 200, 0.4);
  for (const [d, light, trees] of [
    [{ base: 1262, rise: 40, waves: 0.8, air: 0.44, low: 0.76, pool: 120, soft: 1.4, phase: [0.6, 1.4, 2.0] }, 0.40, [[96, 170], [214, 190], [300, 150], [520, 176], [610, 200], [850, 160], [930, 184], [1180, 170], [1290, 150]]],
    [{ base: 1330, rise: 44, waves: 0.8, air: 0.24, low: 0.50, pool: 120, soft: 1.1, phase: [2.6, 0.4, 1.0] }, 0.42, [[170, 290], [470, 330], [760, 270], [1090, 300]]],
    [{ base: 1400, rise: 36, waves: 0.9, air: 0.07, low: 0.20, pool: 100, soft: 0.85, phase: [1.2, 3.0, 0.4] }, 0.34, [[320, 520], [980, 430]]],
  ] as const) {
    const D = d as unknown as Depth, y = (X: number): number => o.ground(D, X) / u;
    for (const [X, tall] of trees) flag(o, D, X, y(X) + 12, tall, r(), 0.72);
    lea(o, D, TURF, light);
  }
  grass(o, 1343, 56, (X) => 0.5 + 0.5 * Math.sin(X * 0.0052));
  return { things: o.things, hearths };
}

/** A lake in the hollow between two downs, and a tower that stands in it upside down. */
function water(W: number, H: number): Made {
  const o = new Drawn(W, H), hearths: Hearth[] = [], { u } = o, at = SHORE * 1440;
  const d: Depth = { base: at, rise: 0, air: 0.44, low: 0.66, pool: 140, soft: 1.4, phase: [0, 0, 0] };
  down(o, { ...d, air: 0.62, low: 0.9 }, 820, at + 20, 560, 150, 0.7);
  o.things.push({ kind: WATER, x: W / 2, y: H, half: W / 2 + 20, tall: H * (1 - SHORE), seed: 0, soft: 1.6, air: 0.96, low: 0.12, foot: H, pool: 1 });
  for (const mirror of ['below', false] as const) {
    const n0 = o.things.length;
    tower(o, { ...d, air: 0.22, low: 0.30 }, TOWER, 436, at - 57, 290, 0.5, ELVEN);
    down(o, d, 380, at + 12, 420, 80, 0.3, { crest: 0.60, foot: 4 });
    if (mirror) for (const t of o.things.slice(n0)) { t.mirror = 'below'; t.soft = 2.4 * u; t.y = 2 * at * u - t.y; }
  }
  flag(o, { ...d, air: 0.34 }, 560, back(560, 380, at + 12, 420, 80, 0.60) + 6, 78, 0.3);
  const e: Depth = { ...NEAR, base: 1432, rise: 26, phase: [0.9, 3.0, 1.4] };
  lea(o, e, TURF, 0.28);
  grass(o, 1361, 60, (X) => 0.5 + 0.5 * Math.sin(X * 0.0047));
  return { things: o.things, hearths };
}

type Three = [number, number, number];
const over = (X: number) => (W: number, H: number): [number, number][] => [[W - (X * H) / 1440, 2 * W]];
const LAND = { haze: 0.88, tint: [1.14, 1.46, 1.24] as Three, near: [1.90, 2.30, 1.62] as Three, pale: [2.5, 2.65, 2.45] as Three, sway: 7, night: [0.95, 0.30] as const, from: 0.60, nightly: 0.54, to: 0.82, lamps: 0.8, lamp: [1, 0.84, 0.56] as Three };

export const towerHills: Zone = {
  id: 'tower-hills',
  shapes: SHAPES,
  scenes: {
    heights: { ...LAND, make: heights, above: over(1100), top: 0.36, seats: 2, best: [400, 330], say: 'Elostirion on its hill, a white way up from side to side, the two others behind; downs of chalk like waves, a tower on one' },
    open: { ...LAND, make: open, above: over(800), top: 0.55, seats: 2, best: [330, 300], say: 'long grass, the three towers over it; the downs in a row, white where they fall' },
    wood: { ...LAND, make: wood, above: over(1440), top: 0.55, best: [360], say: 'trees combed by the wind' },
    water: { ...LAND, make: water, above: over(800), top: 0.5, best: [402], to: 0.785, water: true, say: 'a lake between the downs, a tower mirrored in it' },
  },
};
