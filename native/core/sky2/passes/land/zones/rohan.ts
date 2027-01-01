// Rohan and the Gap: grass without an end, that the wind goes over in waves; a thatched hall on its height, an old white road,
// mounds with small white flowers, the Isen between steep banks. Now and then horses, far off. No mountains (the owner): what is far is the grass itself, wave behind wave.

import { sst } from '../../../../../../src/weather/worker/env';
import { HOUSE, REED, type Shape, STAKE, TUFT, type Thing, WATER } from '../draw';
import { grass } from '../places';
import { type Depth, Drawn, type Hearth, type Made, SHORE, dice, house } from '../scenes';
import { leafed } from './leafed';
import type { Zone } from './zone';

const SWARD = 33, KNOLL = 34, HALL = 35, HORSE = 36, ROAD = 37, STONE = 38, LEAFED = 39;
const SHAPES: readonly Shape[] = [
  leafed(LEAFED),
  // Grass over rolling land: the hill is draw.ts's own (a, b as there; more: how near it is, 0 to 1, then one sees its blades).
  { kind: SWARD, name: 'sward', glsl: `
  // The wind has laid it, in long swathes: lighter where one sees along the blades. (X, how far down, px of 1440; how near.)
  float laid(float X, float down, float near_) {
    float v = log(1.0 + down * 0.05), a = noise(vec2(X * 0.00033 + v * 0.05, v * 0.17 + vB.x)).r, b = noise(vec2(X * 0.0011 - v * 0.13, v * 0.52 + vB.y)).g, blade = noise(vec2(X * 0.016 - down * 0.0045, down * 0.0017 + vB.z)).r;
    return 0.20 + 0.46 * smoothstep(0.30, 0.74, a * 0.62 + b * 0.38) + 0.24 * (b - 0.4) + near_ * (blade - 0.42) * (0.34 + 0.5 * a);
  }
  vec3 sward() {
    float u = vB.w, X = (uSize.x - (vBox.x + q.x)) / u;
    float top = vBox.w * 0.5 + vA.x * (0.5 * sin(X * 0.0021 * vA.y + vB.x) + 0.3 * sin(X * 0.0053 * vA.y + vB.y) + 0.2 * sin(X * 0.0113 * vA.y + vB.z)) + (noise(vec2(X * 0.0032, vB.x)).r - 0.5) * vA.z;
    // (Its edge is of blades too.)
    top += vMore.y * u * 5.0 * (noise(vec2(X * 0.034, vB.y)).g - 0.3);
    float d = top - q.y; if (d < -4.0) return vec3(0.0);
    return vec3(cov(d), (0.19 + 0.74 * max(laid(X, d / u, vMore.y), 0.0)) * smoothstep(0.0, 7.0, d / u) + 0.22 * smoothstep(6.0, 0.0, d / u), 0.0);
  }` },
  // A height by itself, or a mound that somebody is laid in. a: how flat its top is (0 to 1), how much of its side is bare stone, how many flowers are on it, whether it is heaped up (1: round); b: as the ground's.
  { kind: KNOLL, name: 'knoll', glsl: `
  vec3 knoll() {
    float k = q.x / vBox.z, seed = vHow.y, u = vB.w, X = q.x / u + seed * 900.0, bend = k + (noise(vec2(q.y / vBox.w * 0.10, seed)).r - 0.5) * 0.10;
    float s = max(abs(bend) - 0.30 * vA.x, 0.0) / (1.0 - 0.30 * vA.x), top = vBox.w * (0.96 * (1.0 - smoothstep(0.0, 1.0, s)) + 0.05 * (noise(vec2(k * 0.22 + seed, 0.4)).r - 0.5) * (1.0 - abs(k)));
    if (vA.w > 0.5) top = vBox.w * (0.93 * max(1.0 - bend * bend, 0.0) * smoothstep(1.02, 0.55, abs(bend)) + 0.05 * (noise(vec2(k * 0.22 + seed, 0.4)).r - 0.5));
    float d = top - q.y, down = max(d, 0.0) / u; if (d < -4.0) return vec3(0.0);
    float tone = 0.24 + 0.26 * smoothstep(0.30, 0.72, noise(vec2(X * 0.0013 + down * 0.0010, down * 0.0019 + seed)).r) + 0.16 * (noise(vec2(X * 0.012 - down * 0.004, down * 0.0022 + seed)).r - 0.45) + 0.08 * smoothstep(5.0, 0.0, down);
    // Where it is steepest the rock looks out of it.
    float bare = vA.y * smoothstep(0.50, 0.62, noise(vec2(X * 0.0046, down * 0.0040 + seed)).g) * smoothstep(0.10, 0.3, s) * smoothstep(0.85, 0.5, s);
    tone = mix(tone, 0.10 + 0.55 * noise(vec2(X * 0.012, down * 0.016)).r, bare);
    // Small white flowers, like stars in it.
    if (vA.z > 0.0) { vec2 g = vec2(X, down * 1.7) / 5.0, i = floor(g), h = hash2(i + 3.0); float r = length((g - i - 0.25 - 0.5 * h.yx) * vec2(1.0, 0.8)); tone += (0.5 + 0.9 * h.y) * step(1.0 - vA.z * smoothstep(0.38, 0.62, noise(i * 0.012 + seed).r), h.x) * smoothstep(0.30, 0.12, r); }
    return vec3(cov(d * 0.8) * smoothstep(-0.02, 0.10, q.y / vBox.w), tone, 0.0);
  }` },
  // The hall: long, with a roof of straw nearly to the ground, its gable to the left, crossed beams over each end. a: its length, its wall's and its roof's height, its gable's width, px; b: how many of its lights are lit.
  { kind: HALL, name: 'hall', glsl: `
  vec3 hall() {
    float w = vA.x, h = vA.y, r = vA.z, g = vA.w, x = q.x + w * 0.5, y = q.y, along = sat((x - g * 0.5) / (w - g * 0.5));
    // (Its ridge hangs a little between the ends; the straw is thick and round at the eaves.)
    float ridge = h + r - r * 0.10 * sin(along * 3.14159), ga = x - g * 0.5, slope = r / (g * 0.5), eave = h - r * 0.13, c = inversesqrt(1.0 + slope * slope);
    float front = min(min(g * 0.5 - abs(ga), (h + r - abs(ga) * slope - y) * c), y), verge = (h + r + g * 0.05 - abs(ga) * slope - y) * c, board = min(min(verge, g * 0.105 - verge), y - eave + g * 0.04);
    float in_ = clamp((y - h) / r, -0.2, 1.0) * g * 0.5, roof = min(min(x - g * 0.5 - (g * 0.5 - in_), w - x + g * 0.10 - 0.18 * in_), min(ridge - y, y - eave + g * 0.03 * sin(x * 0.6 / vHow.z)));
    float wall_ = min(min(x - g, w - x), min(h - y, y));
    // Two beams that cross at the end of the ridge, cut like horses' heads; and over the fire a small roof to let the smoke out.
    vec2 e = vec2(abs(ga), y - h - r); float horn = min(g * 0.032 + 0.3 - abs(e.x - e.y * 0.62) * 0.8, min(e.y + g * 0.10, g * 0.30 - e.y)); horn = max(horn, g * 0.055 - length(e - vec2(g * 0.20, g * 0.27)));
    vec2 l = vec2(abs(x - w * 0.60), y - ridge); float louver = min(min(g * 0.17 - l.x, l.y + g * 0.1), (g * 0.24 - l.x * 0.75 - l.y) * 0.8);
    float a = max(max(cov(front), cov(board)), max(cov(roof), max(max(cov(wall_), cov(horn)), cov(louver))));
    float straw = noise(vec2(x / r * 0.55, y / r * 0.030 + vHow.y)).r, layer = fract((ridge - y) / r * 4.0 + 0.10 * straw), on = cov(roof);
    float tone = 0.06 + 0.10 * cov(wall_) * step(0.5, fract(x / g * 5.0)), lamp = 0.0;
    tone = mix(tone, 0.56 + 0.22 * (straw - 0.5) - 0.05 * smoothstep(0.75, 1.0, layer), on);
    tone = mix(tone, 0.62, cov(board)); tone = mix(tone, 0.56, max(cov(horn), cov(louver) * 0.8));
    // Its door, open at the end of the day, between carved posts; narrow lights along the wall.
    vec2 f = vec2(ga, y); float door = min(g * 0.105 - abs(f.x), h * 0.86 - f.y), post = min(g * 0.018 + 0.3 - abs(abs(f.x) - g * 0.27), h * 0.95 - f.y); tone = mix(tone, 0.34, cov(post) * cov(front));
    lamp += (smoothstep(-0.7, 0.7, door) * 0.95 + 0.30 * exp(-dot(f - vec2(0.0, h * 0.4), f - vec2(0.0, h * 0.4)) / (g * g * 0.055))) * cov(front);
    float n = (x - g) / (w - g) * 6.0, i = floor(n); vec2 v = vec2((n - i - 0.5) * (w - g) / 6.0, y - h * 0.50); float lit = step(hash(vec2(i, vHow.y * 50.0)), vB.x) * step(0.0, i) * step(i, 5.0) * (1.0 - on);
    lamp += lit * (smoothstep(-0.6, 0.6, min(g * 0.036 - abs(v.x), h * 0.16 - abs(v.y))) * 0.8 + 0.12 * exp(-dot(v, v) / (h * h * 0.10)));
    return vec3(a, tone, lamp * a);
  }` },
  // A horse, that looks to the left. a: it grazes (1) or looks up (0); how its legs stand (-1 to 1).
  { kind: HORSE, name: 'horse', glsl: `
  float bone(vec2 p, vec2 a, vec2 b, float ra, float rb) { vec2 v = b - a; float t = sat(dot(p - a, v) / dot(v, v)); return mix(ra, rb, t) - length(p - a - v * t); }
  vec3 horse() {
    vec2 p = q / (vBox.w / 1.42), n = mix(vec2(-0.83, 1.20), vec2(-0.86, 0.42), vA.x), m = mix(vec2(-1.08, 1.02), vec2(-0.99, 0.09), vA.x); float k = vA.y;
    float d = max(bone(p, vec2(-0.40, 0.79), vec2(0.06, 0.76), 0.205, 0.19), bone(p, vec2(0.06, 0.77), vec2(0.40, 0.82), 0.19, 0.205));
    d = max(d, max(bone(p, vec2(-0.44, 0.86), n, 0.165, 0.080), bone(p, n, m, 0.082, 0.045)));
    d = max(d, bone(p, n + vec2(0.03, 0.04), n + vec2(0.05, 0.13), 0.03, 0.008));
    // (A leg bends at its knee and at its hock.)
    d = max(d, max(bone(p, vec2(-0.42, 0.68), vec2(-0.45 - 0.05 * k, 0.34), 0.085, 0.042), bone(p, vec2(-0.45 - 0.05 * k, 0.34), vec2(-0.46 - 0.02 * k, 0.0), 0.038, 0.030)));
    d = max(d, max(bone(p, vec2(-0.32, 0.68), vec2(-0.30 + 0.07 * k, 0.34), 0.080, 0.040), bone(p, vec2(-0.30 + 0.07 * k, 0.34), vec2(-0.28 + 0.12 * k, 0.0), 0.036, 0.028)));
    d = max(d, max(bone(p, vec2(0.44, 0.74), vec2(0.53 + 0.03 * k, 0.40), 0.130, 0.045), bone(p, vec2(0.53 + 0.03 * k, 0.40), vec2(0.49 + 0.06 * k, 0.0), 0.040, 0.030)));
    d = max(d, max(bone(p, vec2(0.36, 0.72), vec2(0.42 - 0.06 * k, 0.39), 0.120, 0.042), bone(p, vec2(0.42 - 0.06 * k, 0.39), vec2(0.35 - 0.08 * k, 0.0), 0.038, 0.028)));
    d = max(d, max(bone(p, vec2(0.57, 0.92), vec2(0.70, 0.70), 0.040, 0.055), bone(p, vec2(0.70, 0.70), vec2(0.71, 0.34), 0.055, 0.012)));
    // The mane along its neck.
    vec2 c = mix(vec2(-0.44, 1.02), n + vec2(0.06, 0.08), 0.55) + vec2(0.05, 0.03); d = max(d, max(bone(p, vec2(-0.34, 1.0), c, 0.05, 0.06), bone(p, c, n + vec2(0.05, 0.08), 0.06, 0.03)));
    return vec3(cov(d * vBox.w / 1.42), 0.10 + 0.55 * smoothstep(0.14, 0.02, d) * smoothstep(0.55, 0.95, p.y), 0.0);
  }` },
  // An old road of pale stones that goes away over the plain, as far as the crest of its wave. a: half its width at its foot, px; how far to the side its end is (from its foot's middle, px); how it bends; how much of it is overgrown. b.x: how wide it still is at its end, part of its foot; b.y: how much lighter it is; b.w: as the ground's.
  { kind: ROAD, name: 'road', glsl: `
  vec3 road() {
    float t = q.y / vBox.w; if (t < 0.0 || t > 1.0) return vec3(0.0);
    float z = pow(1.0 - t, 1.7), way = 1.0 / (z + 0.05), mid = vA.y * (1.0 - z) + vA.z * sin(2.9 * (1.0 - z)) * z, w = vA.x * (z + vB.x), x = (q.x - mid) / w;
    float ragged = 0.90 + 0.34 * (noise(vec2(way * 0.045, step(0.0, x) * 0.5 + vHow.y)).r - 0.4) + 0.22 * z * (noise(vec2(q.x * 0.012 / vB.w, q.y * 0.004 / vB.w)).g - 0.5), d = (ragged - abs(x)) * w; if (d < -4.0) return vec3(0.0);
    // A pale way; only at one's feet a few flat stones are told apart in it.
    vec2 g = vec2(x * 3.1, way * 4.2); g += (vec2(noise(g * 0.045 + 0.3).r, noise(g * 0.045 + 0.7).g) - 0.5) * 1.7; float row = floor(g.y); g.x += 0.5 * mod(row, 2.0) + 0.35 * hash(vec2(row, 3.0));
    vec2 f = fract(g), e = min(f, 1.0 - f); float seen = smoothstep(26.0, 60.0, w / vB.w) * smoothstep(0.36, 0.56, noise(vec2(x * 0.09 + 0.3, way * 0.06)).r), joint = smoothstep(0.0, 0.22, min(e.x, e.y * 0.8));
    float grown = smoothstep(0.50, 0.74, noise(vec2(x * 0.11, way * 0.055)).g) * vA.w;
    return vec3(cov(d) * 0.80 * mix(1.0, joint, 0.46 * seen) * (1.0 - 0.7 * grown), 0.88 + vB.y, 0.0);
  }` },
  // Flat stones that look out of the grass, or what is left of a wall. a: is it one flat stone (1), one that stands (2), or the stump of a round tower with its wall running out from it (3).
  { kind: STONE, name: 'stone', glsl: `
  vec3 stone() {
    vec2 p = q / vBox.w; float W = vBox.z / vBox.w, seed = vHow.y, n = floor((p.x / W * 0.5 + 0.5) * 4.0 + (noise(vec2(p.y * 0.2, seed)).r - 0.5) * 0.6), h = hash(vec2(n, seed * 37.0));
    float top = (0.45 + 0.50 * h) * (1.0 - pow(abs(p.x / W), 6.0)) + 0.16 * (h - 0.5) * (p.x - (n - 1.5) * W * 0.5) + 0.07 * (noise(vec2(p.x * 0.16, seed)).g - 0.5), f = fract((p.x / W * 0.5 + 0.5) * 4.0 + (noise(vec2(p.y * 0.2, seed)).r - 0.5) * 0.6);
    if (vA.x > 0.5) { top = 0.86 * pow(max(1.0 - pow(abs(p.x / W), 2.6), 0.0), 0.6) * (0.9 + 0.3 * (noise(vec2(p.x * 0.10, seed)).g - 0.5)); f = 0.5; }
    if (vA.x > 2.5) {
      float x = p.x / W, n_ = noise(vec2(x * 0.55, seed)).r - 0.5, m_ = noise(vec2(x * 2.2, seed)).g - 0.5, tower = min(0.30 - abs(x - 0.12), 0.70 + 0.30 * smoothstep(0.40, -0.16, x) + 0.16 * m_ - p.y), wall = 0.30 * smoothstep(1.0, 0.2, abs(x)) + 0.22 * n_ + 0.06 * m_ - p.y;
      float door = min(0.055 - abs(x - 0.12), 0.26 - p.y); return vec3(cov(max(tower, wall) * vBox.w * 0.8), 0.18 * smoothstep(0.02, -0.02, door), 0.0);
    }
    if (vA.x > 1.5) { float w = W * (0.92 - 0.30 * p.y) + 0.05 * (noise(vec2(p.y * 0.25, seed + step(0.0, p.x) * 0.5)).r - 0.5); top = 0.95 - 0.10 * p.x / W - 0.10 * pow(abs(p.x / W), 3.0); return vec3(cov(min(top - p.y, w - abs(p.x)) * vBox.w), 0.16 + 0.10 * (noise(p * 0.3 + seed).g - 0.5), 0.0); }
    float d = min(top - p.y, W - abs(p.x)); return vec3(cov(d * vBox.w), (0.10 + 0.16 * noise(p * 0.3 + seed).g + 0.12 * smoothstep(0.30, 0.0, top - p.y)) * mix(0.5, 1.0, smoothstep(0.0, 0.10, min(f, 1.0 - f))), 0.0);
  }` },
];

/** Grass over all of a depth; `near`: its blades are seen. */
function sward(o: Drawn, d: Depth, near: number): void {
  o.hill(d);
  Object.assign(o.things.at(-1)!, { kind: SWARD, more: [0, near, 0, 0] });
}
type Put = Pick<Thing, 'kind' | 'half' | 'tall' | 'seed'> & Partial<Thing>;
const knoll = (o: Drawn, d: Depth, X: number, y: number, half: number, tall: number, seed: number, flat: number, bare: number, flowers: number, more: Partial<Put> = {}): void =>
  o.put(d, X, y, { kind: KNOLL, half, tall, seed, a: [flat, bare, flowers, flowers ? 1 : 0], b: [0, 0, 0, o.u], ...more });
/** How high a knoll stands at X, over its foot (as its shape has it, without what is uneven). */
const over = (X: number, at: number, half: number, tall: number, flat: number): number => tall * 0.96 * (1 - sst(0, 1, Math.max(Math.abs(X - at) / half - 0.3 * flat, 0) / (1 - 0.3 * flat)));

/** The plain, as far as one sees: long low waves of grass, each paler than the one before it, until the last is hardly told from the sky. */
function plain(o: Drawn, turn: number, down = 0): Depth {
  let d!: Depth;
  for (const [i, base, rise, air] of [[0, 1080, 34, 0.88], [1, 1106, 38, 0.80], [2, 1136, 42, 0.68], [3, 1170, 44, 0.54]] as const)
    sward(o, d = { base: base + down, rise, waves: 0.5 + 0.07 * i, air, low: Math.min(0.97, air + 0.14), pool: 60, soft: 3.2 - 0.6 * i, phase: [turn + i * 1.7, 1.2 + i * 2.3, 3.0 + turn] }, 0);
  return d;
}
/** Long grass at one's feet, heavy, all of it leaning one way. */
function mead(o: Drawn, seed: number, tall: number, thick: (X: number) => number): void {
  grass(o, seed, tall, thick);
  const d: Depth = { base: 1420, rise: 0, air: 0.07, low: 0.12, pool: 60, soft: 0.75, phase: [0, 0, 0] }, r = dice(seed + 1);
  for (let X = -10; X < o.wide * 0.8; X += 16 + 34 * r()) {
    const high = tall * (0.55 + 0.75 * r()) * (0.5 + 0.6 * thick(X));
    o.put(d, X, 1424 + 10 * r(), { kind: TUFT, half: high * 0.9 + 20, tall: high, seed: r(), a: [(14 + 22 * r()) * o.u, 0.16 + 0.22 * r(), (0.7 + 0.7 * r()) * o.u, 0] });
    // (Some are in ear.)
    if (r() < 0.22) o.put(d, X + 8, 1428, { kind: REED, half: high * 0.4 + 14, tall: high * 1.25, seed: r(), a: [high * (0.18 + 0.22 * r()) * o.u, 0, 0.9 * o.u, 1] });
  }
}

/** 0: the hall on its height; 1: only grass, and flat stones in it; 2: a farm left to itself under a line of downs. */
function open(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o, hearths: Hearth[] = [], r = dice(811 + seat);
  plain(o, 0.6 + seat * 1.9);
  if (seat === 0) {
    // The height with the town on its side, a wall of stakes round its foot, and over it all the hall.
    const at = 372, half = 330, tall = 168, foot = 1290, d: Depth = { base: foot, rise: 0, air: 0.27, low: 0.56, pool: 80, soft: 1.1, phase: [0, 0, 0] };
    const y = (X: number): number => foot - over(X, at, half, tall, 0.55);
    knoll(o, { ...d, air: 0.36, low: 0.62 }, 150, foot, 250, 84, 0.71, 0.2, 0.3, 0);
    knoll(o, d, at, foot, half, tall, 0.33, 0.55, 0.8, 0);
    const spot = (X: number, down: number): Depth => ({ ...d, base: y(X) + down, air: 0.23, low: 0.3 });
    o.put({ ...d, air: 0.17, low: 0.24 }, at - 4, y(at) + 5, { kind: HALL, half: 96, tall: 104, seed: 0.41, a: [168 * u, 25 * u, 46 * u, 50 * u], b: [0.7, 0, 0, 0] });
    hearths.push({ x: W - (at - 4) * u + 16 * u, y: (y(at) - 78) * u, size: 74 * u, air: 0.17, seed: 0.05 });
    for (const [X, down, w, s, lit] of [[520, 12, 34, 7, 0.6], [476, 30, 38, 11, 0], [238, 16, 36, 5, 0.5], [292, 34, 40, 17, 0.5]] as const) {
      const smoke = house(o, spot(X, down), X, w, dice(s), lit, 0, 0.8);
      if (smoke) hearths.push(smoke);
    }
    for (let X = 90; X < 660; X += 5.2) if (Math.abs(X - 402) > 11) o.put({ ...d, air: 0.20, low: 0.34 }, X, foot - over(X, at, half, tall, 0.55) * 0.42 + 6, { kind: STAKE, half: 3, tall: 15 + 3 * r(), seed: r(), a: [2.1 * u, 0, 0, 0] });
    for (const X of [390, 414]) o.put({ ...d, air: 0.16, low: 0.3 }, X, foot - over(X, at, half, tall, 0.55) * 0.42 + 7, { kind: STAKE, half: 5, tall: 27, seed: 0.5, a: [3.4 * u, 0, 0, 0] });
    sward(o, { base: 1296, rise: 26, waves: 0.8, air: 0.20, low: 0.42, pool: 90, soft: 1.0, phase: [1.4, 4.0, 2.2] }, 0.3);
    sward(o, { base: 1362, rise: 30, waves: 0.7, air: 0.11, low: 0.26, pool: 90, soft: 0.9, phase: [5.1, 1.0, 0.3] }, 0.8);
  } else if (seat === 1) {
    sward(o, { base: 1222, rise: 44, waves: 0.62, air: 0.34, low: 0.56, pool: 80, soft: 1.2, phase: [1.4, 4.0, 2.2] }, 0.1);
    const c: Depth = { base: 1290, rise: 46, waves: 0.7, air: 0.20, low: 0.36, pool: 90, soft: 1.0, phase: [4.7, 0.6, 1.3] };
    sward(o, c, 0.45);
    // One old stone that somebody has raised, by itself in all that grass.
    o.put({ ...c, air: 0.13, low: 0.20 }, 366, o.ground(c, 366) / u + 9, { kind: STONE, half: 27, tall: 92, seed: 0.31, a: [2, 0, 0, 0], more: [0.05, 0, 0, 0] });
    for (let i = 0; i < 9; i++) o.put({ ...c, air: 0.12, low: 0.16 }, 326 + 9 * i + 6 * r(), o.ground(c, 366) / u + 13, { kind: TUFT, half: 40, tall: 18 + 16 * r(), seed: r(), a: [20 * u, 0.2 * r(), 0.8 * u, 0] });
    sward(o, { base: 1366, rise: 34, waves: 0.8, air: 0.10, low: 0.20, pool: 90, soft: 0.9, phase: [2.1, 1.0, 0.3] }, 1);
  } else {
    // The downs: one long back behind the other.
    sward(o, { base: 1150, rise: 70, waves: 0.8, air: 0.54, low: 0.84, pool: 90, soft: 1.6, phase: [2.0, 0.6, 2.2] }, 0);
    sward(o, { base: 1214, rise: 78, waves: 0.75, air: 0.36, low: 0.66, pool: 110, soft: 1.2, phase: [4.4, 2.4, 1.0] }, 0.1);
    const c: Depth = { base: 1304, rise: 34, waves: 0.8, air: 0.19, low: 0.40, pool: 90, soft: 1.0, phase: [0.8, 0.6, 1.3] }, y = (X: number): number => o.ground(c, X) / u;
    sward(o, c, 0.45);
    o.put({ ...c, air: 0.17, low: 0.24 }, 292, y(292) + 6, { kind: LEAFED, half: 66, tall: 128, seed: 0.62, a: [0, 4.4 * u, 0, 0.28], b: [1, 1, 0.08, 0.20] });
    o.put({ ...c, air: 0.15, low: 0.24 }, 392, y(392) + 7, { kind: HOUSE, half: 90, tall: 100, seed: 0.37, a: [140 * u, 42 * u, 46 * u, 58 * u], b: [100 * u, 5.5 * u, 98 * u, 1], more: [0, 0, 0, 0] });
    o.put({ ...c, air: 0.17, low: 0.26 }, 532, y(532) + 6, { kind: HOUSE, half: 60, tall: 70, seed: 0.71, a: [92 * u, 28 * u, 36 * u, -4 * u], b: [0, 0, 0, 1], more: [-0.05, 0, 0, 0] });
    // (Grass along their walls: nobody cuts it.)
    for (let X = 312; X < 596; X += 4 + 9 * r()) if (X < 466 || X > 484) o.put({ ...c, air: 0.24, low: 0.32 }, X, y(X) + 17 + 5 * r(), { kind: TUFT, half: 36, tall: 9 + 15 * r(), seed: r(), a: [18 * u, 0.3 * (r() - 0.3), 0.8 * u, 0] });
    sward(o, { base: 1372, rise: 30, waves: 0.8, air: 0.10, low: 0.20, pool: 90, soft: 0.9, phase: [2.1, 3.0, 0.3] }, 1);
  }
  o.hill({ base: 1420, rise: 18, waves: 1.0, air: 0.04, low: 0.10, pool: 80, soft: 0.8, phase: [2.0, 3.0, 4.4] });
  mead(o, 821 + seat, seat === 1 ? 104 : 70, (X) => 0.6 + 0.4 * Math.sin(X * 0.0051 + seat * 2));
  return { things: o.things, hearths };
}

/** The West Road, white, away over the plain; by it the mounds of those who fell at the fords. */
function road(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o;
  const next = plain(o, 2.4, -6), near: Depth = { base: 1214, rise: 30, waves: 0.8, air: 0.30, low: 0.30, pool: 10, soft: 1.2, phase: [1.4, 4.0, 2.2] };
  // (And seen again, a thin line, on the next wave.)
  const far = o.ground(next, 600) / u;
  o.put({ ...next, air: 0.40, low: 0.44 }, 570, 1226, { kind: ROAD, half: 120, tall: 1226 - far, seed: 0.7, a: [7 * u, -46 * u, 60 * u, 0], b: [0.28, 0.5, 0, u] });
  sward(o, near, 0.5);
  // (The nearer the less air: it is one plain, not a row of hills.)
  Object.assign(o.things.at(-1)!, { air: 0.44, low: 0.10, foot: 1430 * u, pool: 230 * u });
  // Over the rise and gone.
  const top = o.ground(near, 540) / u;
  o.put({ ...near, air: 0.34, low: 0.12 }, 450, 1432, { kind: ROAD, half: 420, tall: 1432 - top, seed: 0.4, foot: 1430 * u, pool: 230 * u, a: [88 * u, -90 * u, 90 * u, 0.5], b: [0.05, 0, 0, u] });
  for (const [X, foot, half, tall, s] of [[268, 1306, 116, 50, 0.21], [690, 1268, 80, 30, 0.45], [1160, 1320, 140, 56, 0.45]] as const) knoll(o, { ...near, air: 0.20, low: 0.24, base: foot, pool: 20 }, X, foot, half, tall, s, 0.25, 0, 0.22);
  o.hill({ base: 1426, rise: 10, waves: 1.0, air: 0.04, low: 0.10, pool: 80, soft: 0.8, phase: [2.0, 3.0, 4.4] });
  mead(o, 841, 66, (X) => 0.25 + 0.75 * sst(170, 330, Math.abs(X - 470)));
  return { things: o.things };
}

/** Dol Baran: one round crown of heather by itself, with what is left of an old watchtower on it, and the downs behind it going off in haze. */
function heights(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o;
  plain(o, 4.1, -10);
  sward(o, { base: 1236, rise: 70, waves: 0.7, air: 0.40, low: 0.74, pool: 100, soft: 1.5, phase: [5.0, 0.6, 2.2] }, 0);
  const at = 380, half = 760, tall = 262, foot = 1412, d: Depth = { base: foot, rise: 0, air: 0.22, low: 0.52, pool: 150, soft: 1.3, phase: [0, 0, 0] };
  o.put({ ...d, air: 0.17, low: 0.24 }, at - 6, foot - over(at - 6, at, half, tall, 0.30) + 8, { kind: STONE, half: 84, tall: 78, seed: 0.31, a: [3, 0, 0, 0] });
  knoll(o, d, at, foot, half, tall, 0.52, 0.30, 0, 0);
  sward(o, { base: 1396, rise: 30, waves: 0.8, air: 0.09, low: 0.20, pool: 90, soft: 0.9, phase: [2.1, 1.0, 0.3] }, 1);
  o.hill({ base: 1420, rise: 18, waves: 1.0, air: 0.04, low: 0.10, pool: 80, soft: 0.8, phase: [2.0, 3.0, 4.4] });
  mead(o, 851, 50, (X) => 0.5 + 0.5 * Math.sin(X * 0.006));
  return { things: o.things };
}

/** 0: the fords: flat stones across it, the two mounds beyond; 1: the river alone, deep between its banks of grass. */
function water(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o, at = SHORE * 1440, r = dice(861 + seat);
  plain(o, 0.6 + seat * 2, -40);
  const shore: Depth = { base: at - 2, rise: 9, air: 0.44, low: 0.80, pool: 26, soft: 1.4, phase: [2.0, 0.4 + seat, 3.1] };
  sward(o, { ...shore, base: at - 7 }, 0.1);
  o.things.push({ kind: WATER, x: W / 2, y: H, half: W / 2 + 20, tall: H * (1 - SHORE), seed: 0, soft: 1.6, air: 0.96, low: 0.12, foot: H, pool: 1 });
  const both = (d: Depth, X: number, y: number, t: Put): void => (o.put(d, X, y, { ...t, mirror: true, soft: 2.4 * u }), o.put(d, X, y, t));
  const mound = (X: number, half: number, tall: number, seed: number, flowers: number): void => {
    for (const mirror of [true, false]) knoll(o, { ...shore, air: 0.27, low: 0.50, base: at + 6 }, X, at + 8, half, tall, seed, 0.25, 0.1, flowers, mirror ? { mirror, soft: 2.4 * u } : {});
  };
  if (seat === 0) {
    // One far off on the other shore, one on the holm that the stones lead to: long and low, and not alike.
    knoll(o, { ...shore, air: 0.42, low: 0.62, base: at - 6 }, 610, at - 4, 120, 24, 0.45, 0.25, 0, 0.1);
    mound(352, 176, 44, 0.21, 0.2);
    for (const mirror of [true, false]) knoll(o, { ...shore, air: 0.24, low: 0.34, base: at + 14 }, 330, at + 16, 330, mirror ? 11 : 18, 0.33, 1, 0, 0, mirror ? { mirror, soft: 2.4 * u } : {});
    // Stones, from one bank to the other.
    for (const [k, off, y0, big] of [[0.02, 0, 0, 1], [0.16, 9, 2, 0.8], [0.27, -7, -2, 1.2], [0.42, 6, 3, 0.8], [0.52, -12, 0, 1.1], [0.68, 14, -4, 0.75], [0.80, -10, 4, 1.05], [0.97, 18, 0, 0.9]] as const) {
      const X = 350 - 110 * k + 190 * k * k, y = at + 18 + 46 * k + 190 * k * k, w = (9 + 34 * k) * big;
      both({ ...shore, air: 0.24 - 0.12 * k, low: 0.26 - 0.12 * k, base: y }, X + off * (0.4 + k), y + y0, { kind: STONE, half: w, tall: w * (0.30 + 0.16 * r()), seed: r(), a: [1, 0, 0, 0] });
    }
  } else {
    // High banks, cut off by the water.
    const cut = (X: number, half: number, tall: number, foot: number, air: number, seed: number): void => { for (const mirror of [true, false]) knoll(o, { ...shore, air, low: air + 0.18, base: foot, pool: 50 }, X, foot, half, mirror ? tall * 0.8 : tall, seed, 1, 0.9, 0, mirror ? { mirror, soft: 2.6 * u } : {}); };
    cut(860, 330, 58, at + 14, 0.34, 0.33), cut(150, 300, 84, at + 34, 0.22, 0.71), cut(1500, 420, 86, at + 40, 0.22, 0.12);
    for (const [X, y, k] of [[520, at + 60, 1], [470, at + 84, 0.7], [640, at + 120, 1.3]] as const) both({ ...shore, air: 0.14, low: 0.2, base: y }, X, y, { kind: STONE, half: 34 * k, tall: 17 * k, seed: r(), a: [1, 0, 0, 0] });
  }
  const near: Depth = { base: 1420, rise: 0, air: 0.04, low: 0.10, pool: 60, soft: 0.75, phase: [0, 0, 0] };
  o.hill({ ...near, base: 1418, rise: 20 });
  mead(o, 871 + seat, 74, (X) => (seat ? 0.35 : 0.2) + 0.65 * sst(110, 300, Math.abs(X - 360)));
  return { things: o.things };
}

type Three = [number, number, number];
const GRASS = { tint: [1.27, 1.24, 0.92] as Three, near: [2.05, 1.76, 0.96] as Three, from: 0.58, to: 0.755, haze: 0.86, sway: 9, wind: 0.6 };
const LAMPS = { lamps: 0.85, lamp: [1, 0.62, 0.26] as Three };
const STRIP: Depth = { base: 190, rise: 0, air: 0.14, low: 0.20, pool: 10, soft: 0.65, phase: [0, 0, 0] };
/** Horses, some of a herd: [px from the first, how high, does it graze, how its legs stand]. */
const herd = (all: readonly (readonly [number, number, number, number])[]) => (o: Drawn, X: number): void => all.forEach(([x, tall, grazes, legs]) => o.put(STRIP, X - x, 190 - (30 - tall) * 0.5, { kind: HORSE, half: tall * 0.95, tall, seed: 0.5, a: [grazes, legs, 0, 0] }));
const some = herd([[0, 30, 1, 0.3], [52, 28, 0, -0.4], [-44, 26, 1, -0.2]]), two = herd([[0, 30, 0, 0.2], [46, 27, 1, 0.5]]);
const stand = (make: typeof some, X: number, y: number) => ({ make, from: [X, y], to: [X, y], seconds: 130, every: [240, 900], when: 'day' }) as const;

export const rohan: Zone = {
  id: 'rohan',
  shapes: SHAPES,
  scenes: {
    open: { ...GRASS, ...LAMPS, smoke: [0.6, 0.26, 0], make: open, seats: 3, best: [436, 366, 430], say: 'grass in the wind; the thatched hall on its height, flat stones in the plain, a farm left to itself; now and then horses', goers: [stand(some, 600, 1318), stand(two, 520, 1322)] },
    road: { ...GRASS, make: road, best: [400], say: 'the West Road, white stones away over the plain, mounds with small white flowers by it', goers: [stand(two, 720, 1300)] },
    heights: { ...GRASS, top: 0.42, make: heights, from: 0.56, nightly: 0.5, to: 0.80, haze: 0.86, wind: 0.35, best: [366], tint: [1.10, 1.06, 1.0], near: [1.62, 1.30, 1.36], night: [0.7, 0.8], say: 'Dol Baran, a round crown of heather with old stones, the downs behind it' },
    water: { ...GRASS, make: water, seats: 2, best: [376, 440], from: 0.56, to: 0.74, haze: 0.88, tint: [1.05, 1.08, 0.94], near: [1.85, 1.60, 0.80], sway: 6, water: true, say: 'the Isen: the fords with the two mounds, or deep between banks of grass' },
  },
};
