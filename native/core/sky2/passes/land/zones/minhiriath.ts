// Minhiriath, Enedwaith and the South Downs: the wide dry land between the rivers. Where the forest was that Númenor's ships were made of there are the stumps, old and large as houses;
// one tree on the plain, so wide that it frightens; downs in steps of grass; the Greenway with its deep ruts, grown over, and a signpost nobody reads; a river between banks of red clay.

import { sst } from '../../../../../../src/weather/worker/env';
import { type Shape, WATER } from '../draw';
import type { Grown, Off } from '../grown';
import { grass } from '../places';
import { type Depth, Drawn, type Made, SHORE, dice } from '../scenes';
import { heap, slender, tufts } from '../woods';
import { boulder, scrub } from './ruin';
import { little, small } from './small';
import { lea, turf } from './turf';
import type { Zone } from './zone';

const TURF = 32, SCRUB = 33, STONE = 34, SMALL = 35, STUMP = 36, SPREAD = 37, THISTLE = 38, STEPS = 39, TABLE = 40, RUTS = 41, SIGN = 42, CLAY = 43, QUAY = 44;
const LINE = `float line_(vec2 p, vec2 a, vec2 b, float w0, float w1) { vec2 v = b - a; p -= a; float t = sat(dot(p, v) / dot(v, v)); return mix(w0, w1, t) - length(p - v * t); }`;
const SHAPES: readonly Shape[] = [
  turf(TURF), scrub(SCRUB), boulder(STONE), small(SMALL),
  // The stump of a great tree, felled an age ago: its roots go out over the ground, its cut is pale. a: half its trunk (part of its box), its tone, the tone of the cut, how far the cut slopes.
  { kind: STUMP, name: 'stump', glsl: `
  vec3 stump() {
    float H = vBox.w, s = vHow.y; vec2 p = q / vBox.z; float y = q.y / H, sd = step(0.0, p.x), n = noise(vec2(p.x * 0.35 + s, y * 0.10)).r - 0.5, foot = exp(-y * 5.2) * (1.0 - vA.x) * (0.62 + 0.76 * noise(vec2(s + sd * 0.4, 0.3)).g), w = min(vA.x * (1.0 + 0.10 * n) + foot, 0.60 + 0.40 * exp(-y * 9.0));
    float cut = 0.86 + vA.w * p.x / vA.x + 0.05 * (noise(vec2(p.x * 0.55, s)).g - 0.5), d = min((w - abs(p.x)) * vBox.z, (cut - y) * H), a = cov(d);
    vec2 e = vec2(p.x / vA.x, (y - cut) * H / (vBox.z * vA.x * 0.15)); float r = length(e), face = cov((1.0 - r) * vBox.z * vA.x * 0.15), ring = 0.5 + 0.5 * sin(r * 17.0 + 2.0 * noise(e * 0.05 + s).r);
    float bark = noise(vec2(p.x / (w + 0.05) * 0.42 + s, y * 0.05)).b, tone = vA.y * (0.66 + 0.70 * bark);
    return vec3(max(a, face), mix(tone, vA.z * (0.90 + 0.10 * ring), face), 0.0);
  }` },
  // One huge tree on flat land: a short trunk like a tower, long boughs nearly level, and its crown a roof, far wider than high. a: half its trunk's width, px, its tone, how many holes it has.
  { kind: SPREAD, name: 'spread', glsl: `
  ${LINE}
  vec3 spread_() {
    float H = vBox.w, W = vBox.z, s = vHow.y, y = q.y / H, a = 0.0; vec2 p = q + (vec2(noise(q / H * 0.36 + s).r, noise(q / H * 0.36 + s + 0.3).g) - 0.5) * H * 0.13 * smoothstep(0.0, 0.3, y); float d = min(vA.x * (1.0 - 0.30 * min(y / 0.40, 1.0) + 1.2 * exp(-y / 0.05)) - abs(p.x), (0.50 - y) * H);
    for (int i = 0; i < 8; i++) {
      float n = float(i), side = mod(n, 2.0) * 2.0 - 1.0; vec2 h = hash2(vec2(n + 2.0, s * 47.0)), from = vec2(side * vA.x * 0.3, H * (0.27 + 0.030 * n)), to = vec2(side * W * (0.86 - 0.10 * n), H * (0.36 + 0.055 * n + 0.05 * h.x)), knee = mix(from, to, 0.42) + vec2(0.0, H * (0.15 + 0.05 * h.y));
      d = max(d, max(line_(p, from, knee, vA.x * 0.42, vA.x * 0.24), line_(p, knee, to, vA.x * 0.24, vA.x * 0.05)));
    }
    // Its crown goes down to the ground on both sides like a tent; the light comes through only by the trunk.
    float k = q.x / W, kk = k * k, lift = noise(vec2(k * 0.55 + s, 0.2)).r - 0.5, over = (0.60 + 0.37 * pow(max(1.0 - kk, 0.0), 0.55) - 0.40 * kk * kk * kk + 0.12 * lift) * H, under = (0.58 - 0.12 * kk - 0.36 * kk * kk + 0.16 * (noise(vec2(k * 0.9, s)).g - 0.5)) * H, sz = max(H * 0.026, 2.2);
    float leaf = min(min(over - q.y, q.y - under) / (H * 0.085), (0.985 - abs(k)) * 9.0) + (noise(q / sz * 0.110 + s).g - 0.5) * 1.4 + (noise(q / sz * vec2(0.030, 0.052) + s).r - 0.5) * 1.8 * vA.z; a = smoothstep(0.0, 0.7, leaf) * 0.97 * step(abs(k), 1.0);
    return vec3(max(cov(d) * smoothstep(0.0, H * 0.010 + 1.0, q.y), a), vA.y * mix(0.7, 1.0, a), 0.0);
  }`.replace('vec3 spread_()', 'vec3 spread()') },
  // A thistle, near. a: how far it leans, px, its stalk's width, px, its tone, the tone of its flowers.
  { kind: THISTLE, name: 'thistle', glsl: `
  float head_(vec2 p, float r, out float bloom) {
    vec2 b = p / r; float ball = 1.0 - length(b * vec2(1.0, 0.92)), an = atan(b.y, b.x), spike = 0.10 * abs(fract(an * 3.2) - 0.5); float up = b.y - 0.55, fan = min(0.50 + 0.62 * up - abs(b.x), min(up + 0.1, 1.95 + 0.20 * sin(b.x * 17.0) - 0.35 * b.x * b.x - b.y)); bloom = smoothstep(0.0, 0.10, fan) * smoothstep(0.60, 0.75, b.y); return max(ball - spike, fan) * r;
  }
  vec3 thistle() {
    float H = vBox.w, s = vHow.y, t = q.y / H, x = q.x - vA.x * t * t, r = H * 0.050, d = min(vA.y * (0.6 - 0.25 * t) - abs(x), (0.84 - t) * H), b0 = 0.0, b1 = 0.0, b2 = 0.0; vec2 p = vec2(x, q.y);
    // Three heads: its own, and one on each of two side stalks.
    float c = head_(p - vec2(0.0, H * 0.86), r, b0); vec2 e1 = vec2(H * 0.13, H * (0.74 + 0.05 * hash(vec2(s, 1.0)))), e2 = vec2(-H * 0.10, H * (0.66 + 0.06 * hash(vec2(s, 2.0))));
    vec2 v = e1 - vec2(0.0, H * 0.50), g = p - vec2(0.0, H * 0.50); float k = sat(dot(g, v) / dot(v, v)); d = max(d, vA.y * 0.36 - length(g - v * k + vec2(-H * 0.02 * k * (1.0 - k) * 4.0, 0.0)));
    v = e2 - vec2(0.0, H * 0.46); g = p - vec2(0.0, H * 0.46); k = sat(dot(g, v) / dot(v, v)); d = max(d, vA.y * 0.34 - length(g - v * k + vec2(H * 0.02 * k * (1.0 - k) * 4.0, 0.0)));
    c = max(c, max(head_(p - e1, r * 0.82, b1), head_(p - e2, r * 0.70, b2)));
    // Leaves with teeth, in turn to each side, the lowest the longest.
    for (int i = 0; i < 7; i++) {
      float n = float(i), side = mod(n, 2.0) * 2.0 - 1.0, at = 0.04 + 0.085 * n, len = H * (0.31 - 0.030 * n); vec2 l = vec2((p.x) * side, p.y - at * H); float m = l.x / len; if (m < 0.0 || m > 1.0) continue;
      float mid = len * (0.75 * m - 0.62 * m * m), wide = len * 0.15 * pow(max(sin(3.1416 * pow(m, 0.62)), 0.0), 0.8) * (0.30 + 0.70 * fract(3.6 - m * 3.6)); d = max(d, wide + 0.6 - abs(l.y - mid));
    }
    float bloom = max(b0, max(b1, b2)), a = max(cov(d), cov(c)); return vec3(a * smoothstep(0.0, 0.05, t), mix(vA.z * (0.8 + 0.4 * t), vA.w, bloom), 0.0);
  }` },
  // A down in steps of grass, each some ten feet above the one below, running round it at a level. a: how high a step is, px; its tone; where its top is (part of its half, from its middle); how steep it is.
  { kind: STEPS, name: 'steps', glsl: `
  vec3 steps() {
    float u = uSize.y / 1440.0, H = vBox.w, k = q.x / vBox.z - vA.z, c = vA.x, s = vHow.y, back = H * exp(-pow(abs(k) * vA.w, 2.2)) * 0.96 + (noise(vec2(q.x / u * 0.0007, s)).r - 0.5) * H * 0.10, n = floor(back / c), f = back / c - n, top = (n + smoothstep(0.18, 1.0, f)) * c;
    // On its side they go round it: lower the nearer its foot, drooping to both ends.
    float level = q.y + H * 0.10 * k * k + (noise(vec2(q.x / u * 0.00056 + s, q.y / H * 0.12)).g - 0.5) * c * 1.5, m = level / c - floor(level / c), lip = smoothstep(0.60, 0.94, m) * smoothstep(1.0, 0.97, m), riser = smoothstep(0.10, 0.36, m) * smoothstep(0.66, 0.44, m);
    float part = smoothstep(0.38, 0.62, noise(vec2(q.x / u * 0.00080 + s, floor(level / c + 0.12) * 0.37)).r), grass_ = noise(vec2(q.x / u * 0.0012 + s, q.y / u * 0.0040)).r, in_ = smoothstep(0.0, c * 0.5, top - q.y);
    return vec3(cov((top - q.y) * 0.8), vA.y * (0.86 + 0.28 * grass_ + in_ * part * (0.13 * lip - 0.26 * riser)), 0.0);
  }` },
  // A hill the wind has been at: a long bare back up to its brow, and there it breaks off, all of them to the same side, like seas that have stood still. a: its tone; where the brow is (part of its length); how far down it falls at once.
  { kind: TABLE, name: 'lee', glsl: `
  vec3 lee() {
    float u = uSize.y / 1440.0, H = vBox.w, s = vHow.y, p = (q.x / vBox.z + 1.0) * 0.5, b = vA.y, up = sin(1.5708 * pow(sat(p / b), 1.35)), e = sat((p - b) / (1.0 - b)), down = 1.0 - vA.z * smoothstep(-0.04, 0.34, e) - (1.0 - vA.z) * (1.0 - pow(1.0 - e, 1.8));
    float top = H * (0.95 * min(up, down) + 0.030 * (noise(vec2(q.x / u * 0.0012, s)).r - 0.5)), d = top - q.y, in_ = smoothstep(b - 0.02, b + 0.05, p + 0.05 * (1.0 - q.y / H) - 0.02), rock = noise(vec2(q.x / u * 0.0030 + s, q.y / u * 0.0009)).g, back = noise(vec2(q.x / u * 0.0009 + s, (q.y - top) / u * 0.0040)).r;
    return vec3(cov(d * 0.85), vA.x * mix(0.84 + 0.32 * back, 0.62 + 0.30 * rock, in_), 0.0);
  }` },
  // The Greenway in its bend: from the right at one's feet over to the left and back to the far end; grass in its middle, two deep ruts. a: where it ends (x from its foot's middle), how far it bends, half its width at the foot, px; its tone.
  { kind: RUTS, name: 'ruts', glsl: `
  vec3 ruts() {
    float t = sat(q.y / vBox.w), k = 1.0 - t; float mid = vA.x * (1.0 - k) + vA.y * sin(3.1416 * pow(k, 0.55)) * (0.25 + 0.75 * k) , e = -(vA.x) + vA.y * (sin(3.1416 * pow(min(k + 0.01, 1.0), 0.55)) * (0.25 + 0.75 * min(k + 0.01, 1.0)) - sin(3.1416 * pow(k, 0.55)) * (0.25 + 0.75 * k)) * 100.0;
    float w = vA.z * (0.030 + 0.97 * pow(k, 1.25)), slope = e / vBox.w * 0.30, x = (q.x - mid) / (w * sqrt(1.0 + slope * slope)), n = noise(vec2(x * 0.30, log(k + 0.05) * 0.7)).r - 0.5, a = smoothstep(1.06, 0.84, abs(x + n * 0.22));
    float rut = exp(-pow((abs(x + n * 0.10) - 0.52) / 0.13, 2.0)), sward = max(smoothstep(0.30, 0.14, abs(x + n * 0.5)), 0.9 * smoothstep(0.50, 0.66, noise(vec2(q.x / uSize.y * 1.3, t * 2.6 + vHow.y)).g)); if (abs(x) > 1.4) return vec3(0.0);
    return vec3(a * (0.96 - 0.58 * sward) * smoothstep(1.0, 0.94, t), vA.w * (0.92 + 0.30 * n) * (1.0 - 0.48 * rut), 0.0);
  }` },
  // A signpost that has been leaning for longer than anyone can say; one of its boards still points, the other hangs by its last nail. a: its tone.
  { kind: SIGN, name: 'sign_', glsl: `
  float board_(vec2 p, vec2 at, float an, float len, float high) { p -= at; p = vec2(p.x * cos(an) + p.y * sin(an), p.y * cos(an) - p.x * sin(an)); return min(p.x + 0.09, min(high - abs(p.y), (len - p.x - abs(p.y) * 0.9) * 0.74)); }
  vec3 sign_() {
    vec2 p = q / vBox.w; p.x -= 0.16 * p.y; float d = min(0.026 + 0.006 * (1.0 - p.y) - abs(p.x), 0.97 - p.y); d = max(d, board_(p, vec2(0.0, 0.82), -0.10, 0.52, 0.062)); d = max(d, board_(vec2(-p.x, p.y), vec2(0.0, 0.62), -0.95, 0.42, 0.054));
    return vec3(cov(d * vBox.w) * step(0.0, q.y), vA.x * (0.8 + 0.4 * noise(p * vec2(0.2, 0.9)).r), 0.0);
  }` },
  // A steep bank of clay along a river: turf hangs over its edge, below it all is one red wall with runs of the rain. a: how much of its half stands high, from the outer side; its tone; which side is outer (1: the right).
  { kind: CLAY, name: 'clay', glsl: `
  vec3 clay() {
    float u = uSize.y / 1440.0, H = vBox.w, W = vBox.z, s = vHow.y, k = (q.x * vA.z / W + 1.0) * 0.5, in_ = 1.0 - vA.x, up = smoothstep(0.0, 1.0, sat(k / max(in_, 0.05))), top = H * 0.92 * pow(up, 0.85) + (noise(vec2(q.x / u * 0.0011, s)).r - 0.5) * H * 0.12 * up, d = min(top - q.y, k * W * 0.6);
    float over = smoothstep(H * 0.030 + 7.0 * u * noise(vec2(q.x / u * 0.0090, s)).g, 0.0, top - q.y), runs = noise(vec2(q.x / u * 0.0040 + s, q.y / u * 0.0007)).g, bed = noise(vec2(q.x / u * 0.0004, q.y / u * 0.0060 + s)).b;
    return vec3(cov(d * 0.9) * step(0.0, q.y), vA.y * (0.72 + 0.34 * runs + 0.26 * bed) * (1.0 - 0.72 * over), 0.0);
  }` },
  // A quay of the old kings' time, on a river nobody sails: a wall, a broad stair that goes down into the water, and by it two pillars where the ships were made fast. a: its tone; where the stair is and half its width (parts of its half).
  { kind: QUAY, name: 'quay', glsl: `
  vec3 quay() {
    float u = uSize.y / 1440.0, H = vBox.w, W = vBox.z, x = q.x / W, s = vHow.y, top = H * 0.40, d = min(top - q.y - 4.0 * u * noise(vec2(q.x / u * 0.0013, s)).r, W - abs(q.x) - H * 0.05 * hash(vec2(floor(q.y / (H * 0.10)), s))), tone = vA.x;
    float n = floor(q.y / (H * 0.0667)), f = fract(q.y / (H * 0.0667)), g = vA.z * (1.0 - 0.30 * q.y / top) - abs(x - vA.y); if (g > 0.0 && q.y < top) tone *= 0.86 + 0.62 * smoothstep(0.62, 0.90, f); else tone *= (0.84 + 0.24 * noise(q / u * vec2(0.0010, 0.0021) + s).r) * (1.0 - 0.22 * smoothstep(0.10, 0.03, abs(fract(q.y / (H * 0.1333)) - 0.5)));
    // (The pillars: foot, shaft, a carved head like a bud. One has leaned over.)
    for (int i = 0; i < 2; i++) { float side = float(i) * 2.0 - 1.0; vec2 p = vec2(q.x - (vA.y + side * (vA.z + 0.075)) * W, q.y - top); p.x -= p.y * (i == 0 ? 0.0 : 0.11); float t = p.y / (H * 0.60), w = H * (0.052 - 0.012 * t + 0.022 * exp(-t * 16.0) + 0.020 * smoothstep(0.68, 0.72, t) * smoothstep(0.80, 0.74, t)); if (t > 0.78) w = H * 0.060 * pow(max(sin(3.1416 * pow(sat((t - 0.78) / 0.22), 0.62)), 0.0), 0.8); float c = min(w - abs(p.x), min(p.y + 3.0, H * 0.60 - p.y)); if (c > d) { d = c; tone = vA.x * 0.92; } }
    return vec3(cov(d) * step(0.0, q.y), tone, 0.0);
  }` },
];
const NEAR: Depth = { base: 1420, rise: 18, waves: 1.0, air: 0.04, low: 0.10, pool: 80, soft: 0.8, phase: [2.0, 3.0, 4.4] };
const flat = (y: number, air: number, low = air + 0.12, pool = 90): Depth => ({ base: y, rise: 0, air, low, pool, soft: 0.8 + air * 1.2, phase: [0, 0, 0] });
const bush = (o: Drawn, d: Depth, X: number, y: number, half: number, tall: number, tone = 0.12): void => o.put(d, X, y, { kind: SCRUB, half, tall, seed: (X * 0.173) % 1, a: [tone, 0, 0, 0] });
const stump = (o: Drawn, d: Depth, X: number, y: number, half: number, tall: number, slope = 0.03): void => o.put(d, X, y, { kind: STUMP, half, tall, seed: (X * 0.137) % 1, a: [0.60, 0.20, 0.60, slope] });

/** 0: the stumps of the felled forest; 1: the one tree on the flat land; 2: in the thistles. */
function open(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o, t = seat * 1.9;
  o.hill({ base: 1164, rise: 18, waves: 0.7, air: 0.80, low: 0.96, pool: 80, soft: 2.7, phase: [2.4 + t, 1.2, 0.2] });
  if (seat === 0) {
    lea(o, { base: 1212, rise: 16, waves: 0.8, air: 0.56, low: 0.86, pool: 70, soft: 1.8, phase: [0.8, 3.0, 2.0] }, TURF, 0.36);
    const c: Depth = { base: 1250, rise: 12, waves: 0.8, air: 0.36, low: 0.14, pool: 170, soft: 1.2, phase: [1.4, 4.0, 2.2] };
    lea(o, c, TURF, 0.36), Object.assign(o.things.at(-1)!, { foot: 1430 * u });
    for (const [X, y, half, tall, air] of [[196, 1286, 50, 30, 0.31], [640, 1284, 54, 32, 0.30], [770, 1266, 34, 20, 0.36], [1020, 1290, 64, 40, 0.27], [860, 1322, 92, 58, 0.19], [1370, 1330, 110, 66, 0.17]] as const) stump(o, flat(y, air, air + 0.08, 40), X, y, half, tall, X % 4 ? 0.04 : -0.03);
    // As large as a cottage, and what has begun to grow on it.
    const g = flat(1390, 0.09, 0.15, 60);
    stump(o, g, 376, 1420, 300, 216, 0.05);
    for (const [X, half, tall] of [[520, 60, 34], [232, 80, 44]] as const) bush(o, g, X, 1414, half, tall);
  } else if (seat === 1) {
    lea(o, { base: 1222, rise: 6, waves: 0.7, air: 0.52, low: 0.12, pool: 200, soft: 1.6, phase: [0.8, 3.0, 2.0] }, TURF, 0.38), Object.assign(o.things.at(-1)!, { foot: 1430 * u });
    const y = 1262;
    o.put(flat(y, 0.24, 0.30, 90), 420, y + 6, { kind: SPREAD, half: 400, tall: 340, seed: 0.37, a: [38 * u, 0.09, 0.6, 0] });
    for (const [X, yy, half, tall] of [[900, 1250, 34, 18], [1200, 1264, 60, 30], [1240, 1258, 30, 18]] as const) bush(o, flat(yy, 0.34, 0.44, 30), X, yy, half, tall);
  } else if (seat === 2) {
    const s: Depth = flat(1290, 0.40, 0.74, 120);
    o.put({ ...s, air: 0.56, low: 0.86 }, 900, 1250, { kind: STEPS, half: 900, tall: 130, seed: 0.6, a: [34 * u, 0.50, -0.1, 1.7] });
    o.put(s, 260, 1310, { kind: STEPS, half: 900, tall: 190, seed: 0.3, a: [46 * u, 0.50, 0.0, 1.6] });
    const r = dice(5041), th = (d: Depth, X: number, y: number, tall: number): void => o.put(d, X, y, { kind: THISTLE, half: tall * 0.34, tall, seed: r(), a: [tall * 0.12 * (r() - 0.5) * u, tall * 0.030 * u, 0.20, 0.62] });
    const c: Depth = { base: 1330, rise: 14, waves: 0.8, air: 0.24, low: 0.40, pool: 90, soft: 1.0, phase: [1.4, 4.0, 2.2] };
    for (const [X, tall] of [[610, 44], [640, 56], [664, 40], [120, 48], [150, 38], [1010, 46], [1050, 58]] as const) th({ ...c, air: 0.20, low: 0.3 }, X, o.ground(c, X) / u + 8, tall);
    lea(o, c, TURF, 0.36);
    for (const [X, y, tall, air] of [[318, 1430, 150, 0.06], [352, 1428, 112, 0.09], [282, 1432, 128, 0.07], [386, 1430, 84, 0.10], [250, 1430, 78, 0.10], [806, 1430, 122, 0.08], [838, 1432, 92, 0.10], [1330, 1430, 140, 0.07], [1366, 1430, 100, 0.09]] as const) th(flat(y, air, air + 0.08, 100), X, y, tall);
  }
  lea(o, { ...NEAR, phase: [2.0 + t, 3.0, 4.4] }, TURF, 0.20);
  grass(o, 5031 + seat, 52, (X) => 0.5 + 0.5 * Math.sin(X * 0.0051 + t));
  return { things: o.things };
}

/** The Greenway in its long bend, and an old signpost by it. */
function road(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o;
  o.hill({ base: 1156, rise: 30, waves: 0.7, air: 0.80, low: 0.96, pool: 80, soft: 2.7, phase: [4.2, 1.2, 3.0] });
  lea(o, { base: 1202, rise: 20, waves: 0.8, air: 0.58, low: 0.88, pool: 70, soft: 1.8, phase: [0.8, 3.0, 2.0] }, TURF, 0.36);
  const c: Depth = { base: 1240, rise: 8, waves: 0.7, air: 0.42, low: 0.10, pool: 200, soft: 1.3, phase: [1.4, 4.0, 2.2] };
  lea(o, c, TURF, 0.34), Object.assign(o.things.at(-1)!, { foot: 1430 * u });
  o.put({ ...c, air: 0.36, low: 0.08 }, 300, 1444, { kind: RUTS, half: 1000, tall: 206, seed: 0.3, foot: 1430 * u, pool: 200 * u, a: [-120 * u, -430 * u, 230 * u, 0.62] });
  o.put(flat(1330, 0.12, 0.16, 40), 262, 1334, { kind: SIGN, half: 110, tall: 176, seed: 0.3, a: [0.12, 0, 0, 0] });
  bush(o, flat(1336, 0.13, 0.18, 40), 268, 1340, 44, 22);
  for (const [X, y, half, tall, air] of [[140, 1262, 60, 28, 0.32], [1240, 1290, 130, 52, 0.26], [1100, 1300, 60, 34, 0.24], [60, 1330, 70, 40, 0.17]] as const) bush(o, flat(y, air, air + 0.06, 40), X, y, half, tall);
  lea(o, { ...NEAR, base: 1430, rise: 8 }, TURF, 0.18);
  grass(o, 5047, 54, (X) => 0.15 + 0.85 * sst(200, 420, Math.abs(X - 360)));
  return { things: o.things };
}

/** 0: the downs in their steps of grass; 1: bare hills, all broken off to the same side. */
function heights(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o;
  o.hill({ base: 1130, rise: 40, waves: 0.8, air: 0.80, low: 0.96, pool: 100, soft: 2.8, phase: [2.2 + seat, 0.9, 1.4] });
  if (seat === 0) {
    const down = (X: number, y: number, half: number, tall: number, step: number, air: number, s: number, at: number): void => o.put(flat(y, air, air + 0.36, tall * 0.7), X, y, { kind: STEPS, half, tall, seed: s, a: [step * u, 0.50, at, 1.7] });
    down(1020, 1220, 900, 190, 34, 0.60, 0.7, 0), down(220, 1376, 900, 380, 56, 0.34, 0.3, 0), down(1240, 1400, 860, 230, 60, 0.19, 0.55, 0);
    for (const [X, half, tall] of [[560, 80, 46], [470, 44, 28]] as const) bush(o, flat(1366, 0.13, 0.22, 40), X, 1366, half, tall);
    lea(o, { base: 1366, rise: 22, waves: 0.8, air: 0.14, low: 0.30, pool: 80, soft: 1.0, phase: [3.0, 1.7, 0.8] }, TURF, 0.36);
  } else {
    const lee = (X: number, y: number, half: number, tall: number, air: number, s: number, brow: number, fall: number): void => o.put(flat(y, air, air + 0.32, tall * 0.8), X, y, { kind: TABLE, half, tall, seed: s, a: [0.30, brow, fall, 0] });
    lee(900, 1230, 620, 130, 0.64, 0.3, 0.72, 0.40), lee(420, 1240, 620, 190, 0.50, 0.7, 0.66, 0.46), lee(1330, 1290, 640, 230, 0.34, 0.45, 0.70, 0.50);
    lea(o, { base: 1250, rise: 14, waves: 0.8, air: 0.38, low: 0.60, pool: 90, soft: 1.4, phase: [0.8, 3.0, 2.0] }, TURF, 0.36);
    // (Bare as it is: some boulders that came down from there, and grass.)
    const c: Depth = { base: 1350, rise: 44, waves: 0.8, air: 0.17, low: 0.38, pool: 100, soft: 1.0, phase: [3.4, 1.7, 0.8], rough: 6 };
    lea(o, c, TURF, 0.36);
    for (const [X, down, half, tall] of [[486, 24, 84, 62], [396, 30, 36, 24], [980, 24, 60, 40]] as const) o.put({ ...c, air: 0.12, low: 0.2 }, X, o.ground(c, X) / u + down, { kind: STONE, half, tall, seed: (X * 0.137) % 1, a: [0.22, 0, 0, 0] });
  }
  lea(o, { ...NEAR, phase: [0.4 + seat, 2.8, 1.1] }, TURF, 0.20);
  grass(o, 5057 + seat, 44, (X) => 0.5 + 0.5 * Math.sin(X * 0.0049 + seat));
  return { things: o.things };
}

/** 0: the Nen Kalthar between its banks of red clay; 1: the ancient quay on the Glanduin. */
function water(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o, at = SHORE * 1440;
  o.hill({ base: at - 16, rise: 30, waves: 0.8, air: 0.82, low: 0.96, pool: 80, soft: 2.8, phase: [1.0 + seat, 1.2, 0.2] });
  if (seat === 0) {
    const clay = (d: Depth, X: number, y: number, half: number, tall: number, high: number, way: number, s: number): void => { for (const m of [true, false]) o.put(d, X, y, { kind: CLAY, half, tall, seed: s, a: [high, 0.52, way, 0], mirror: m, ...(m ? { soft: 2.2 * u } : {}) }); };
    clay(flat(at, 0.62, 0.72, 40), 640, at + 4, 420, 54, 0.6, -1, 0.7);
    for (const [X, half, tall] of [[720, 60, 30], [850, 90, 40]] as const) bush(o, flat(at, 0.60, 0.66, 40), X, at - 40, half, tall);
    o.things.push({ kind: WATER, x: W / 2, y: H, half: W / 2 + 20, tall: H * (1 - SHORE), seed: 0, soft: 1.6, air: 0.94, low: 0.12, foot: H, pool: 1 });
    const right = flat(at + 60, 0.17, 0.26, 90), left = flat(at + 40, 0.30, 0.42, 90);
    for (const [X, down, half, tall] of [[1040, 98, 100, 50], [1200, 124, 130, 76], [1420, 130, 120, 90]] as const) bush(o, { ...left, low: 0.34 }, X, at + 40 - down + 24, half, tall);
    clay(left, 1290, at + 40, 470, 132, 0.66, -1, 0.35);
    // (Over the edge it leans, its roots half out of the clay.)
    for (const [X, down, tall, s, lean, wide] of [[256, 128, 176, 0.62, -0.22, 0.66], [150, 172, 236, 0.3, -0.06, 0.60]] as const) little(o, { ...right, low: 0.2 }, SMALL, X, at + 60 - down + 14, tall, s, { lean, wide, light: 0.14 });
    for (const [X, down, half, tall] of [[110, 176, 90, 56], [10, 178, 110, 84]] as const) bush(o, { ...right, low: 0.2 }, X, at + 60 - down + 24, half, tall);
    clay(right, 130, at + 60, 370, 196, 0.56, 1, 0.15);
  } else {
    lea(o, { base: at - 12, rise: 22, waves: 0.8, air: 0.62, low: 0.90, pool: 50, soft: 2.0, phase: [0.8, 3.0, 2.0] }, TURF, 0.36);
    o.things.push({ kind: WATER, x: W / 2, y: H, half: W / 2 + 20, tall: H * (1 - SHORE), seed: 0, soft: 1.6, air: 0.96, low: 0.12, foot: H, pool: 1 });
    const q = flat(at + 46, 0.18, 0.26, 70);
    for (const [X, y, half, tall] of [[60, at - 34, 110, 60], [640, at - 32, 60, 34]] as const) bush(o, { ...q, air: 0.24 }, X, y, half, tall);
    for (const m of [true, false]) o.put(q, 330, at + 46, { kind: QUAY, half: 430, tall: 196, seed: 0.3, a: [0.40, -0.12, 0.30, 0], mirror: m, ...(m ? { soft: 2.0 * u } : {}) });
  }
  return { things: o.things };
}

/** What is left of the great forest is where nobody could get a ship's timber out of it: a ravine, high trees down both its sides, and the light in the bottom of it. */
function* wood(o: Grown): Generator<void, void> {
  const mid = 480, valley = (X: number): readonly [number, number, number] => [-Math.PI / 2 - X * 0.0021 * 1.5, -Math.PI / 2 - X * 0.0053 * 1.5, -Math.PI / 2 - X * 0.0113 * 1.5], green = 0.40;
  const r = dice(5081);
  for (const [f, base, rise, step, w, rich] of [
    [{ air: 0.86, low: 1, foot: 1230, pool: 330, soft: 2.5 }, 1190, 70, 80, 7, 0],
    [{ air: 0.70, low: 0.98, foot: 1270, pool: 320, soft: 1.8 }, 1214, 120, 150, 12, 0.4],
    [{ air: 0.46, low: 0.88, foot: 1330, pool: 300, soft: 1.2 }, 1262, 170, 250, 19, 0.8],
  ] as const) {
    const turns = valley(mid + (w - 10) * 6), y = o.line(base, rise, 1.5, turns);
    for (let X = step * 0.3; X < o.wide * 0.72; X += step * (0.35 + 1.3 * r())) if (Math.abs(X - mid) > 26 + w * 3) slender(o, f, X, y(X) + 26, w * (0.65 + 0.7 * r()), r, rich);
    o.ground(f, base, rise, 1.5, 14, turns, green);
    yield;
  }
  const near: Off = { air: 0.17, low: 0.44, foot: 1420, pool: 220, soft: 0.9 }, turns = valley(mid - 20), y = o.line(1334, 200, 1.5, turns);
  for (const [X, w] of [[214, 30], [800, 27], [1060, 34], [1470, 28]] as const) { slender(o, near, X, y(X) + 40, w, r, 0.9); yield; }
  o.ground(near, 1334, 200, 1.5, 18, turns, green);
  for (const [X, w] of [[214, 30], [800, 27], [1060, 34]] as const) heap(o, near, X, y(X) + 8, w, r(), green);
  tufts(o, near, y, r, 90, 26, green);
  yield;
  const n: Off = { air: 0.04, low: 0.18, foot: 1440, pool: 140, soft: 0.75 }, on = valley(mid + 30), z = o.line(1428, 150, 1.5, on);
  slender(o, n, 26, z(26) + 40, 42, r, 0.8);
  o.ground(n, 1428, 150, 1.5, 18, on, green), tufts(o, n, z, r, 80, 36, green);
}

type Three = [number, number, number];
const LAND = { tint: [1.52, 1.24, 0.84] as Three, near: [1.86, 1.48, 0.86] as Three, pale: [2.0, 1.66, 1.10] as Three, haze: 0.88, sway: 6, night: [0.95, 0.22] as const, from: 0.60, to: 0.82 };
const over = (X: number) => (W: number, H: number): [number, number][] => [[W - (X * H) / 1440, 2 * W]];
export const minhiriath: Zone = {
  id: 'minhiriath',
  shapes: SHAPES,
  scenes: {
    open: { ...LAND, make: open, above: over(900), top: 0.60, seats: 3, only: { minhiriath: [0], enedwaith: [1], 'south-downs': [2] }, best: [376, 420, 400], from: 0.56, say: 'stumps of the felled forest; the huge tree on the flat land; in the thistles under the downs' },
    road: { ...LAND, make: road, best: [380], say: 'the Greenway, its ruts grown over, and an old signpost' },
    heights: { ...LAND, make: heights, above: over(1500), top: 0.55, seats: 2, only: { enedwaith: [1], minhiriath: [0], 'south-downs': [0] }, best: [380, 420], from: 0.58, say: 'downs in steps of grass; bare hills that all break off to the lee' },
    water: { ...LAND, make: water, above: over(900), top: 0.5, seats: 2, only: { enedwaith: [1], minhiriath: [0], 'south-downs': [0] }, best: [330, 380], from: 0.58, to: 0.785, tint: [1.30, 1.14, 0.98], near: [1.72, 1.36, 1.02], own: { 1: { near: [1.80, 1.52, 1.06] } }, water: true, say: 'a river between banks of red clay; the ancient quay' },
    wood: { grow: wood, like: 'light', webs: 0, eyes: false, best: [470], within: [430, 1080, 340, 220], tint: { far: [1.50, 1.26, 0.84], lit: [1.15, 1.02, 0.78], glow: [1.4, 1.15, 0.7] }, say: 'the last of the great forest, down both sides of a ravine' },
  },
};
