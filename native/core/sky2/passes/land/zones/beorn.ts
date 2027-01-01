// Beorn's land: clover and honey. The only land with flowers all through its ground, in long pale drifts; a hall as long as a ship under grass and two oaks, straw hives as large as
// barrels, grass so high that a stag is seen to its shoulders, and the Carrock, a whole hill of one stone, with the Great River on both sides of it.

import { type Shape, WATER } from '../draw';
import { grass } from '../places';
import { type Depth, Drawn, type Hearth, type Made, SHORE } from '../scenes';
import { leafed } from './leafed';
import { ribbon, river } from './ribbon';
import { hanger, wooded } from './ruin';
import { little, small } from './small';
import type { Zone } from './zone';

const CLOVER = 32, LEAFED = 33, HALL = 34, SKEP = 35, STAG = 36, ROCK = 37, RIBBON = 38, SMALL = 39, WOOD = 40, TALL = 41, SPUR = 42;
const SHAPES: readonly Shape[] = [
  leafed(LEAFED), ribbon(RIBBON), small(SMALL), hanger(WOOD),
  // A meadow: turf, and flowers in it, in long drifts that lie as the ground does; near by they are dots, far off a pale breath. As draw.ts's hill; more: how light its grass is, how many flowers.
  { kind: CLOVER, name: 'clover', glsl: `
  vec3 clover() {
    float u = vB.w, X = (uSize.x - (vBox.x + q.x)) / u;
    float top = vBox.w * 0.5 + vA.x * (0.5 * sin(X * 0.0021 * vA.y + vB.x) + 0.3 * sin(X * 0.0053 * vA.y + vB.y) + 0.2 * sin(X * 0.0113 * vA.y + vB.z)) + (noise(vec2(X * 0.0032, vB.x)).r - 0.5) * vA.z;
    float d = top - q.y; if (d < -4.0) return vec3(0.0);
    float down = max(d, 0.0) / u, v = 2.2 * log(1.0 + down * 0.03), n = noise(vec2(X * 0.0009 + vB.y, v * 0.30)).r, m = noise(vec2(X * 0.0050, v * 1.1 + vB.x)).g;
    float tone = vMore.y * (1.0 + 0.6 * ((n - 0.5) * 2.0 + (m - 0.5) * 0.9)) * smoothstep(-2.0, 10.0, down) + 0.08 * smoothstep(6.0, 0.0, down);
    // Where they stand together: long, and thin out at both sides.
    float drift = smoothstep(0.42, 0.62, noise(vec2(X * 0.0011 + vB.z, v * 0.62 + vB.y)).g * 0.75 + 0.25 * m) * vMore.z, row = floor(log(1.0 + down * 0.05) * 3.0), size = 3.4 + 1.15 * row;
    vec2 g = vec2(X, down * 1.7) / size + row * 17.3; g.x += 5.7 * hash(vec2(floor(g.y), row)); vec2 i = floor(g), h = hash2(i + 5.0); float r = length(g - i - 0.25 - 0.5 * h.yx), dot_ = smoothstep(0.40, 0.16, r) * step(1.0 - drift * 0.75, h.x);
    float seen = smoothstep(10.0, 70.0, down); tone = mix(tone, 0.86 + 0.18 * h.y, max(dot_ * seen * 0.85, drift * 0.50 * (1.0 - 0.55 * seen)) * smoothstep(2.0, 12.0, down));
    return vec3(cov(d), clamp(tone, 0.0, 1.05), 0.0);
  }` },
  // The hall: low and very long, hipped at both ends, grass on its roof, which comes far out over a porch on whole trunks. a: half its length, half its ridge's, how high its eaves are, px; b: half its door, px, how light its roof is.
  { kind: HALL, name: 'beornHall', glsl: `
  vec3 beornHall() {
    float W = vA.x, R = vA.y, E = vA.z, H = vBox.w, seed = vHow.y, x = q.x, ax = abs(x), y = q.y, u = uSize.y / 1440.0, k = sat((ax - R) / (W - R));
    // (Its back hangs a little; the turf is thick and uneven.)
    float back = mix(H * (0.955 - 0.035 * (1.0 - x * x / (R * R + 1.0))), E, pow(k, 1.15)) + H * 0.05 * (noise(vec2(x / H * 0.35, seed)).r - 0.5) + H * 0.028 * (noise(vec2(x / H * 1.7, seed)).g - 0.5) * step(ax, W);
    float under = E - H * 0.075 + H * 0.012 * sin(x / H * 9.0), roof = min(min(back - y, y - under), W * 1.02 - ax), wall_ = min(min(E - y, y + 4.0), W * 0.86 - ax);
    float a = max(cov(roof), cov(wall_)), tone = 0.05 + 0.03 * noise(vec2(x / H * 0.6, y / H * 3.0)).b, lamp = 0.0;
    // A door that stands open, and shutters, with the fire behind them.
    vec2 g = vec2(x + W * 0.10, y); float door = min(vB.x - abs(g.x), E * 0.74 - g.y - vB.x * 0.35 * (g.x / vB.x) * (g.x / vB.x)); lamp += 0.85 * smoothstep(-0.8, 0.8, door);
    lamp += 0.20 * exp(-dot(g - vec2(0.0, E * 0.35), g - vec2(0.0, E * 0.35)) / (E * E * 0.55));
    for (int i = 0; i < 3; i++) { vec2 w = vec2(x - W * (i == 0 ? -0.58 : i == 1 ? 0.30 : 0.62), y - E * 0.50), s = vec2(E * 0.13, E * 0.115); lamp += 0.62 * smoothstep(-0.7, 0.7, min(s.x - abs(w.x), s.y - abs(w.y))) + 0.10 * exp(-dot(w, w) / (E * E * 0.10)); }
    // The posts: whole trunks, no two as thick, forked under the eaves.
    float post = -9.0; for (int i = 0; i < 7; i++) { float n = float(i); vec2 h = hash2(vec2(n + 1.0, seed * 31.0)); float px = W * (-0.90 + 0.30 * n + 0.07 * (h.x - 0.5)), w = E * (0.050 + 0.030 * h.y); vec2 p = vec2(x - px - (h.x - 0.5) * 0.12 * y, y);
      post = max(post, min(w + w * 0.5 * exp(-y / (E * 0.10)) - abs(p.x), E - y)); post = max(post, min(w * 0.55 - abs(abs(p.x) - max(y - E * 0.62, 0.0) * 0.75) * 0.8, min(y - E * 0.62, E - y))); }
    float on = cov(post) * step(-2.0, y); a = max(a, on); tone = mix(tone, 0.20, on); lamp *= 1.0 - on;
    float r = cov(roof), n = noise(vec2(x / H * 0.55, y / H * 1.6 + seed)).r; tone = mix(tone, vB.y * (0.72 + 0.6 * n) + 0.10 * smoothstep(H * 0.05, 0.0, back - y), r); tone = mix(tone, 0.07, r * smoothstep(H * 0.028, H * 0.012, y - under)); lamp *= 1.0 - r;
    return vec3(a, tone, lamp * a * step(0.0, y));
  }` },
  // A hive of straw on its stool: a bell laid round by round, a dark hole low down. a: how light.
  { kind: SKEP, name: 'skep', glsl: `
  vec3 skep() {
    vec2 p = q / vBox.w; float y = (p.y - 0.17) / 0.83, w = vBox.z / vBox.w * 0.94 * pow(max(1.0 - pow(max(y, 0.0), 2.3), 0.0), 0.5) * (1.0 - 0.06 * smoothstep(0.25, 0.0, y));
    float round_ = y * 8.0, wavy = 0.018 * (0.5 - abs(fract(round_) - 0.5)) * 2.0, bell = min(min(w + wavy - abs(p.x), y), (0.985 - y) * 0.8), stool = min(vBox.z / vBox.w * 1.02 - abs(p.x), 0.03 - abs(p.y - 0.155));
    float legs = min(0.045 - abs(abs(p.x + p.y * 0.10 * sign(p.x)) - vBox.z / vBox.w * 0.72), 0.15 - p.y), hole = 0.085 - length(p - vec2(0.03, 0.27)), H = vBox.w;
    float b = cov(bell * H), tone = mix(0.08, vA.x * (0.88 + 0.20 * smoothstep(0.10, 0.40, abs(fract(round_) - 0.5))) * (0.90 + 0.25 * noise(vec2(p.x * 0.5, round_ * 0.22 + vHow.y)).r), b);
    return vec3(max(b, cov(max(stool, legs) * H)) * step(0.0, q.y), mix(tone, 0.02, cov(hole * H)), 0.0);
  }` },
  // A stag that looks up out of the grass, to the left: its legs are in it.
  { kind: STAG, name: 'stag', glsl: `
  float limb_(vec2 p, vec2 a, vec2 b, float ra, float rb) { vec2 v = b - a; float t = sat(dot(p - a, v) / dot(v, v)); return mix(ra, rb, t) - length(p - a - v * t); }
  vec3 stag() {
    vec2 p = q / vBox.w * 2.0;
    float d = max(limb_(p, vec2(-0.30, 0.76), vec2(0.04, 0.75), 0.205, 0.165), limb_(p, vec2(0.04, 0.75), vec2(0.27, 0.79), 0.165, 0.170));
    d = max(d, max(limb_(p, vec2(-0.36, 0.84), vec2(-0.56, 1.20), 0.150, 0.075), limb_(p, vec2(-0.38, 0.92), vec2(-0.52, 1.06), 0.150, 0.10)));
    // Its head, an ear, and a short tail.
    d = max(d, max(limb_(p, vec2(-0.57, 1.23), vec2(-0.78, 1.14), 0.072, 0.034), limb_(p, vec2(-0.52, 1.27), vec2(-0.41, 1.31), 0.030, 0.012))); d = max(d, limb_(p, vec2(0.43, 0.84), vec2(0.48, 0.73), 0.034, 0.014));
    d = max(d, max(limb_(p, vec2(-0.40, 0.66), vec2(-0.40, 0.0), 0.070, 0.032), limb_(p, vec2(-0.26, 0.66), vec2(-0.24, 0.0), 0.065, 0.030))); d = max(d, max(limb_(p, vec2(0.32, 0.70), vec2(0.35, 0.0), 0.100, 0.032), limb_(p, vec2(0.24, 0.68), vec2(0.22, 0.0), 0.095, 0.030)));
    for (int i = 0; i < 2; i++) {
      // One beam of antler that goes back and up and then forward, with four points; the other a little behind it.
      vec2 g = p - vec2(-0.545 + 0.045 * float(i), 1.285); g.x *= i == 0 ? 1.0 : -0.82; float w = 0.021;
      d = max(d, max(limb_(g, vec2(0.0), vec2(0.17, 0.22), w * 1.2, w), limb_(g, vec2(0.17, 0.22), vec2(0.13, 0.52), w, 0.007)));
      d = max(d, max(limb_(g, vec2(0.03, 0.04), vec2(-0.13, 0.13), w * 0.9, 0.006), limb_(g, vec2(0.11, 0.14), vec2(-0.03, 0.29), w * 0.9, 0.006))); d = max(d, limb_(g, vec2(0.17, 0.30), vec2(0.27, 0.46), w * 0.8, 0.006));
    }
    return vec3(cov(d * vBox.w * 0.5), 0.10, 0.0);
  }` },
  // The Carrock: a hill of one stone, straight up out of the water, its head flat and a little aslant, one step in it. a: how light.
  { kind: ROCK, name: 'carrock', glsl: `
  vec3 carrock() {
    float H = vBox.w, k = q.x / vBox.z, y = q.y / H, seed = vHow.y, side = step(0.0, k), rough = (noise(vec2(y * 0.55, seed + side * 0.5)).r - 0.5) * 0.17 + (noise(vec2(y * 2.2, seed + side * 0.5)).g - 0.5) * 0.045;
    float left = 0.90 - 0.30 * pow(sat(y), 1.7) - 0.16 * smoothstep(0.52, 0.60, y), right = 0.92 - 0.22 * sat(y), d = min((left + rough + k) * vBox.z, (right + rough - k) * vBox.z);
    float top = H * (0.93 - 0.07 * k + 0.07 * (noise(vec2(k * 0.55, seed)).r - 0.5) + 0.03 * (noise(vec2(k * 2.0, seed)).g - 0.5)), lies = top - q.y; d = min(d, lies);
    float crack = noise(vec2(k * 1.05 + 0.08 * rough, y * 0.13 + seed)).b, bed = noise(vec2(k * 0.10, y * 0.9 + seed)).r;
    float tone = vA.x * (0.66 + 0.46 * smoothstep(0.25, 0.70, crack) + 0.30 * (bed - 0.5)); tone = mix(tone, 0.42, smoothstep(H * 0.055, H * 0.02, lies + H * 0.03 * noise(vec2(k * 1.2, 0.8)).r));
    return vec3(cov(d * 0.8) * step(0.0, q.y + 2.0), tone, 0.0);
  }` },
  // One low rise of the meadow, that goes over into it at its foot without an edge. a: how light.
  { kind: SPUR, name: 'spur', glsl: `
  vec3 spur() {
    float k = q.x / vBox.z, H = vBox.w, u = uSize.y / 1440.0, seed = vHow.y, c = cos(clamp(k, -1.0, 1.0) * 3.1416) * 0.5 + 0.5, top = H * c * (0.86 + 0.28 * noise(vec2(k * 0.5, seed)).r), d = top - q.y; if (d < -4.0) return vec3(0.0);
    float n = noise(vec2(q.x / u * 0.0012 + seed, d / u * 0.014)).r, m = noise(vec2(q.x / u * 0.0060, d / u * 0.05 + seed)).g;
    return vec3(cov(d) * smoothstep(0.0, H * 0.55, q.y) * smoothstep(0.0, 0.10, c), vA.x * (1.0 + 0.7 * (n - 0.5) + 0.3 * (m - 0.5)) * smoothstep(-6.0, 5.0, d), 0.0);
  }` },
  // Grass as high as a man, blade by blade, over all the width, wind-laid in long waves. a, b: as the ground's; more: how light it is, how high its blades are, px.
  { kind: TALL, name: 'highGrass', glsl: `
  vec3 highGrass() {
    float u = vB.w, X = (uSize.x - (vBox.x + q.x)) / u, line = vBox.w * 0.5 + vA.x * (0.5 * sin(X * 0.0021 * vA.y + vB.x) + 0.3 * sin(X * 0.0053 * vA.y + vB.y) + 0.2 * sin(X * 0.0113 * vA.y + vB.z)), S = vMore.z, up = (q.y - line) / u;
    if (up > S * 1.05) return vec3(0.0);
    float a = 0.0, tone = 0.0, sway = noise(vec2(X * 0.0011, vB.x)).r;
    for (int k = 0; k < 3; k++) {
      // (Nearer rows stand lower, and hide the feet of those behind.)
      float n = float(k), c = S * (0.085 + 0.02 * n), y = up + n * S * 0.26, x = X + n * 37.7, lean = (0.10 + 0.32 * sway) * pow(sat(y / S), 1.8) * S;
      for (int j = -1; j < 2; j++) {
        float i = floor((x + lean) / c) + float(j); vec2 h = hash2(vec2(i, n * 7.0 + vB.y * 11.0)), g = hash2(vec2(i + 31.0, n + 2.0)); float high = S * (0.55 + 0.45 * h.x) * (0.80 + 0.4 * noise(vec2(i * c * 0.0045, vB.z)).g);
        float t = sat(y / high), mid = (i + 0.2 + 0.6 * g.x) * c + (g.y - 0.5) * 0.5 * S * t * t, w = c * mix(0.30, 0.03, t), ear = h.y < 0.40 ? min(c * 0.24, 2.3) * smoothstep(0.80, 0.86, t) * smoothstep(1.0, 0.95, t) : 0.0;
        float here = cov(min(w + ear - abs(x + lean - mid), high - y) * u); if (here > a) a = here;
        if (here > 0.4) tone = vMore.y * (0.20 + 1.25 * t * t * (0.5 + 0.5 * h.y)) * (0.7 + 0.7 * sway) + 0.14 * step(0.001, ear);
      }
    }
    float solid = smoothstep(S * 0.30, S * 0.02, up); return vec3(max(a, solid), mix(vMore.y * 0.20, tone, a), 0.0);
  }` },
];

/** A meadow: as `o.hill`. */
function meadow(o: Drawn, d: Depth, light: number, flowers: number): void {
  o.hill(d);
  Object.assign(o.things.at(-1)!, { kind: CLOVER, more: [0, light, flowers, 0] });
}
function high(o: Drawn, d: Depth, tall: number, light: number): void {
  o.hill(d);
  Object.assign(o.things.at(-1)!, { kind: TALL, more: [0, light, tall, 0] });
}
const oak = (o: Drawn, d: Depth, X: number, y: number, tall: number, seed: number, wide = 0.66, lean = 0): void => void o.put(d, X, y, { kind: LEAFED, half: tall * wide, tall, seed, a: [0, tall * 0.036 * o.u, 0, 0.20], b: [0.80, 1.6, 0.20, 0.22], more: [lean, 0, 0, 0] });
const hive = (o: Drawn, d: Depth, X: number, y: number, tall: number, light = 0.60): void => void o.put(d, X, y, { kind: SKEP, half: tall * 0.44, tall, seed: (X * 0.173) % 1, a: [light, 0, 0, 0] });
const NEAR: Depth = { base: 1420, rise: 18, waves: 1, air: 0.05, low: 0.10, pool: 80, soft: 0.8, phase: [2.0, 3.0, 4.4] };

/** 0: the hall under its oaks; 1: the hives in the clover; 2: high grass, and a stag in it. */
function open(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o, hearths: Hearth[] = [], t = seat * 1.7;
  o.hill({ base: 1140, rise: 24, waves: 0.6, air: 0.82, low: 0.96, pool: 80, soft: 2.8, phase: [0.6 + t, 1.2, 3.0] });
  if (seat < 2) wooded(o, { base: 1186, rise: 22, waves: 0.8, air: 0.62, low: 0.88, pool: 80, soft: 2.0, phase: [2.6 + t, 0.4, 1.0] }, WOOD, 26, 0.16, 0.4);
  if (seat === 0) {
    meadow(o, { base: 1226, rise: 22, waves: 0.7, air: 0.42, low: 0.66, pool: 80, soft: 1.4, phase: [1.4, 4.0, 2.2] }, 0.40, 0.8);
    const d: Depth = { base: 1318, rise: 14, waves: 0.6, air: 0.18, low: 0.30, pool: 80, soft: 1.0, phase: [1.0, 2.0, 0.6] }, y = (X: number): number => o.ground(d, X) / u;
    oak(o, { ...d, air: 0.25, low: 0.38 }, 560, y(560) + 4, 330, 0.31), oak(o, { ...d, air: 0.23, low: 0.36 }, 196, y(196) + 4, 380, 0.61, 0.62);
    o.put({ ...d, air: 0.15, low: 0.22 }, 374, y(374) + 10, { kind: HALL, half: 268, tall: 118, seed: 0.37, a: [250 * u, 172 * u, 56 * u, 0], b: [13 * u, 0.42, 0, 0] });
    hearths.push({ x: W - 340 * u, y: (y(374) - 100) * u, size: 96 * u, air: 0.15, seed: 0.05 });
    meadow(o, d, 0.46, 0.7);
    for (const [X, dy, k] of [[704, 40, 50], [768, 34, 44], [672, 62, 54]] as const) hive(o, { ...d, air: 0.12, low: 0.20 }, X, y(X) + dy, k, 0.72);
    oak(o, { ...d, air: 0.16, low: 0.26 }, 1130, y(1130) + 12, 300, 0.83);
    meadow(o, { base: 1384, rise: 20, waves: 0.8, air: 0.10, low: 0.18, pool: 80, soft: 0.9, phase: [5.1, 1.0, 0.3] }, 0.46, 0.9);
  } else if (seat === 1) {
    const b: Depth = { base: 1232, rise: 30, waves: 0.8, air: 0.38, low: 0.62, pool: 80, soft: 1.3, phase: [1.4, 4.0, 2.2] };
    meadow(o, b, 0.42, 1);
    for (const [X, k] of [[268, 24], [300, 27], [470, 23], [760, 26], [1010, 24], [1044, 27]] as const) hive(o, { ...b, air: 0.34, low: 0.5 }, X, o.ground(b, X) / u + 20, k);
    const c: Depth = { base: 1300, rise: 34, waves: 0.7, air: 0.20, low: 0.38, pool: 80, soft: 1.0, phase: [3.9, 0.6, 1.3] };
    meadow(o, c, 0.46, 1);
    for (const [X, dy, k] of [[416, 44, 92], [326, 66, 104], [840, 56, 96], [1270, 40, 90]] as const) hive(o, { ...c, air: 0.13, low: 0.18 }, X, o.ground(c, X) / u + dy, k, 0.58);
    meadow(o, { base: 1392, rise: 20, waves: 0.8, air: 0.09, low: 0.16, pool: 80, soft: 0.9, phase: [2.1, 1.0, 0.3] }, 0.46, 1);
  } else {
    high(o, { base: 1190, rise: 30, waves: 0.7, air: 0.66, low: 0.88, pool: 80, soft: 1.8, phase: [3.0, 0.4, 1.0] }, 46, 0.5);
    high(o, { base: 1236, rise: 36, waves: 0.7, air: 0.46, low: 0.70, pool: 90, soft: 1.3, phase: [1.4, 4.0, 2.2] }, 66, 0.5);
    const c: Depth = { base: 1290, rise: 30, waves: 0.7, air: 0.26, low: 0.46, pool: 90, soft: 1.0, phase: [4.4, 0.6, 1.3] };
    o.put({ ...c, air: 0.22, low: 0.34 }, 392, o.ground(c, 392) / u + 20, { kind: STAG, half: 110, tall: 190, seed: 0.5 });
    high(o, c, 96, 0.5);
    high(o, { base: 1376, rise: 24, waves: 0.8, air: 0.12, low: 0.24, pool: 90, soft: 0.85, phase: [2.1, 1.0, 0.3] }, 140, 0.46);
  }
  if (seat < 2) meadow(o, { ...NEAR, phase: [2.0 + t, 3.0, 4.4] }, 0.26, 0.35), grass(o, 1401 + seat, 44, (X) => 0.5 + 0.4 * Math.sin(X * 0.0051 + t));
  else o.hill({ ...NEAR, base: 1428, rise: 8 });
  return { things: o.things, hearths };
}

/** From a hill over the vale: the Great River winds away through the meadows, and the Carrock stands in it. */
function heights(W: number, H: number): Made {
  const o = new Drawn(W, H);
  o.hill({ base: 1096, rise: 18, waves: 0.6, air: 0.86, low: 0.97, pool: 60, soft: 3, phase: [0.6, 1.2, 3.0] });
  wooded(o, { base: 1118, rise: 14, waves: 0.8, air: 0.74, low: 0.92, pool: 60, soft: 2.4, phase: [2.6, 0.4, 1.0] }, WOOD, 13, 0.14, 0.3);
  const d: Depth = { base: 1124, rise: 8, waves: 0.5, air: 0.62, low: 0.20, pool: 250, soft: 1.4, phase: [1.4, 4.0, 2.2] };
  meadow(o, d, 0.42, 0.3);
  Object.assign(o.things.at(-1)!, { air: 0.70, low: 0.20, foot: 1400 * o.u, pool: 280 * o.u });
  river(o, { ...d, base: 1400, air: 0.99, low: 0.78, pool: 270 }, RIBBON, 560, 1400, 1500, 272, [1.35, 1.30, 0.27, 0.22], 60, 3.6);
  // (Low rises of the meadow stand before its bends: it is lost behind them and comes again.)
  for (const [X, y, half, tall, air] of [[760, 1214, 330, 20, 0.50], [170, 1250, 380, 34, 0.36]] as const) o.put({ ...d, base: y, air, low: air * 0.8, pool: 60, soft: 1.2 }, X, y, { kind: SPUR, half, tall, seed: (X * 0.137) % 1, a: [0.42, 0, 0, 0] });
  o.put({ ...d, air: 0.32, low: 0.42, pool: 30, base: 1243 }, 478, 1243, { kind: ROCK, half: 31, tall: 50, seed: 0.37, a: [0.13, 0, 0, 0] });
  meadow(o, { base: 1392, rise: 96, waves: 0.9, air: 0.12, low: 0.24, pool: 90, soft: 0.95, phase: [2.4, 1.0, 0.3] }, 0.44, 1);
  meadow(o, { ...NEAR, phase: [0.4, 2.8, 1.1] }, 0.26, 0.35), grass(o, 1417, 44, (X) => 0.5 + 0.5 * Math.sin(X * 0.0049));
  return { things: o.things };
}

/** The Carrock in the river. */
function water(W: number, H: number): Made {
  const o = new Drawn(W, H), at = SHORE * 1440;
  const shore: Depth = { base: at - 2, rise: 12, waves: 0.8, air: 0.52, low: 0.84, pool: 60, soft: 1.6, phase: [2.0, 0.4, 3.1] };
  o.hill({ ...shore, base: at - 26, rise: 20, air: 0.80, low: 0.95, soft: 2.6 });
  wooded(o, { ...shore, base: at - 14, rise: 12, air: 0.66, low: 0.90, soft: 2.2, phase: [4.0, 1.4, 2.1] }, WOOD, 20, 0.14, 0.3);
  meadow(o, shore, 0.40, 0.8);
  o.things.push({ kind: WATER, x: W / 2, y: H, half: W / 2 + 20, tall: H * (1 - SHORE), seed: 0, soft: 1.6, air: 0.94, low: 0.10, foot: H, pool: 1 });
  const d: Depth = { base: at + 22, rise: 0, air: 0.20, low: 0.36, pool: 70, soft: 1.1, phase: [0, 0, 0] };
  for (const mirror of [true, false]) o.put(d, 392, at + 20, { kind: ROCK, half: 214, tall: mirror ? 216 : 262, seed: 0.37, a: [0.16, 0, 0, 0], mirror, ...(mirror ? { soft: 3 * o.u } : {}) });
  for (const [X, tall, s] of [[340, 62, 0.31], [374, 40, 0.61]] as const) little(o, { ...d, air: 0.20 }, SMALL, X, at - 218 + (X - 392) * 0.07, tall, s, { light: 0.24, wide: 0.66 });
  meadow(o, { base: 1424, rise: 14, waves: 1, air: 0.05, low: 0.10, pool: 60, soft: 0.8, phase: [2.0, 3.0, 4.4] }, 0.26, 0.5);
  grass(o, 1427, 70, (X) => 0.35 + 0.5 * Math.sin(X * 0.007 + 1));
  return { things: o.things };
}

const LAND = { haze: 0.82, tint: [1.42, 1.20, 0.86], near: [1.90, 1.62, 0.74], pale: [2.35, 1.75, 1.75], sway: 4, lamps: 0.9, lamp: [1, 0.62, 0.24], smoke: [1, 0.40, 0], night: [0.95, 0.2] } satisfies Partial<Zone['scenes']['open'] & object>;
export const beorn: Zone = {
  id: 'beorn',
  shapes: SHAPES,
  scenes: {
    open: { ...LAND, make: open, seats: 3, best: [374, 370, 392], from: 0.60, to: 0.82, above: (W) => [[0, 2 * W]], top: 0.52, say: 'the long hall under two oaks; hives of straw in the clover; high grass, and a stag in it' },
    heights: { ...LAND, make: heights, best: [380], from: 0.58, to: 0.80, water: true, lamps: 0, smoke: undefined, say: 'the Great River away through the meadows, from above, and the Carrock in it' },
    water: { ...LAND, make: water, above: (W, H) => [[W - (800 * H) / 1440, 2 * W]], top: 0.5, best: [392], from: 0.56, to: 0.77, haze: 0.88, water: true, lamps: 0, smoke: undefined, tint: [1.18, 1.10, 0.92], near: [1.55, 1.45, 1.05], say: 'the Carrock in the river' },
  },
};
