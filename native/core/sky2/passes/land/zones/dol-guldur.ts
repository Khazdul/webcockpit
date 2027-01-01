// Dol Guldur: a bald hill of black rock, the tower on it with its broken crown and a light in it that is no fire; a sick yellow haze over everything; and trees that
// died bowed down, their tops in the ground, hung with grey lichen. Nothing here is green, and nothing stands upright but what was made to frighten.

import { REED, type Shape, WATER } from '../draw';
import { type Depth, Drawn, type Hearth, type Made, SHORE, dice } from '../scenes';
import { lea, turf } from './turf';
import type { Zone } from './zone';

const TURF = 32, BOWED = 33, KEEP = 34, BASALT = 35, SLABS = 36, PALISADE = 37, WATCH = 38, GIBBET = 39, RIBS = 40, STUMP = 41, SPAN = 42;
/** A line that grows thinner; the first of the shapes brings it for the others. */
const LINE = `float bar(vec2 p, vec2 a, vec2 b, float w0, float w1) { vec2 v = b - a; float t = sat(dot(p - a, v) / dot(v, v)); return mix(w0, w1, t) - length(p - a - v * t); }`;
const SHAPES: readonly Shape[] = [
  turf(TURF),
  // A dead tree bowed over until its top is in the ground. a: half its stem, px, which way (1: to the right), how much lichen hangs from it, its tone.
  { kind: BOWED, name: 'bowed', glsl: `${LINE}
  vec3 bowed() {
    float W = vBox.z, H = vBox.w, seed = vHow.y; vec2 p = vec2(q.x * vA.y, q.y); vec2 n2 = vec2(noise(q / H * vec2(0.35, 0.35) + seed).r, noise(q / H * 0.9 + seed + 0.3).g) - 0.5; p += (n2.x * 0.16 + n2.y * 0.05) * H * vec2(0.5, 1.0);
    // Along the half of an ellipse, thick where it grew and thin where it ends.
    vec2 r = vec2(W * 0.70, H * 0.80), c = vec2(W * 0.02, -H * 0.02), v = (p - c) / r; float e = max(length(v), 1e-3), grad = length(v / r) / e, along = 1.0 - atan(max(v.y, 0.0), v.x) / 3.1416, w = vA.x * (1.05 - 0.86 * along + 0.9 * exp(-along / 0.045));
    float d = min(w - abs(e - 1.0) / max(grad, 1e-6), q.y + 1.0);
    // Thorns that were its boughs: out of its back, short and bent.
    for (int i = 0; i < 7; i++) {
      float n = float(i); vec2 h = hash2(vec2(n + 1.0, seed * 57.0)); float t = 3.1416 * (1.0 - (0.14 + 0.115 * n + 0.05 * h.x)); vec2 o = vec2(cos(t), sin(t)), a = c + o * r, out_ = normalize(o / r), to = a + (out_ * (0.55 + 0.4 * h.y) + vec2(0.55, 0.10)) * H * (0.13 + 0.15 * h.x) * (1.0 - 0.06 * n), m = mix(a, to, 0.5) + vec2(-out_.y, out_.x) * H * 0.03;
      float w0 = vA.x * (0.42 - 0.035 * n); d = max(d, max(bar(p, a, m, w0, w0 * 0.6), bar(p, m, to, w0 * 0.6, 0.4)));
    }
    // And what hangs from it: rags, each as long as it likes, thin at their ends.
    float rag = 0.0, X = p.x / (H * 0.045), i0 = floor(X);
    for (int k = -1; k < 2; k++) {
      float n = i0 + float(k); vec2 h = hash2(vec2(n, seed * 91.0)); if (h.x > vA.z) continue;
      float x = (n + 0.5 + 0.5 * (h.y - 0.5)) * H * 0.045, k2 = (x - c.x) / r.x; if (abs(k2) > 0.94) continue;
      float top = c.y + r.y * sqrt(1.0 - k2 * k2), long_ = H * (0.10 + 0.42 * h.y * h.y) , t = (top - p.y) / long_; if (t < -0.05 || t > 1.0) continue;
      float wide = H * 0.018 * (1.0 - t * t) * (0.6 + 0.8 * noise(vec2(p.y / H * 1.6, h.x)).r); rag = max(rag, cov((wide - abs(p.x - x - H * 0.02 * sin(t * 4.0 + h.x * 20.0))) * 0.8) * 0.80);
    }
    float a = cov(d); return vec3(max(a, rag * step(0.0, q.y)), mix(vA.w * 1.7, vA.w, a), 0.0);
  }` },
  // The tower: a broad root of rock and wall, shaft on shaft, each with its spikes, and a crown of prongs of which some are broken; slits with light. a: its tone, how much light.
  { kind: KEEP, name: 'keep', glsl: `
  vec3 keep() {
    float H = vBox.w; vec2 p = q / H; float d = -9.0, x = p.x, y = p.y, lamp = 0.0;
    float w = y < 0.30 ? mix(0.150, 0.100, y / 0.30) : y < 0.62 ? mix(0.086, 0.070, (y - 0.30) / 0.32) : mix(0.058, 0.052, (y - 0.62) / 0.2);
    d = min(w - abs(x), 0.82 - y);
    // Its ledges, that stand out in hooks.
    for (int i = 0; i < 3; i++) { float n = float(i), yy = i == 0 ? 0.30 : i == 1 ? 0.62 : 0.82, ww = i == 0 ? 0.118 : i == 1 ? 0.092 : 0.076; d = max(d, min(ww - abs(x), 0.012 - abs(y - yy))); vec2 s = vec2(abs(x), y); d = max(d, max(bar(s, vec2(ww - 0.012, yy), vec2(ww + 0.022, yy + 0.035), 0.013, 0.009), bar(s, vec2(ww + 0.022, yy + 0.035), vec2(ww + 0.012, yy + 0.095 - 0.012 * n), 0.009, 0.001))); }
    // The crown: prongs that bend in over it, one broken short.
    for (int i = 0; i < 5; i++) { float n = float(i) - 2.0, x0 = n * 0.030, h = i == 1 ? 0.045 : i == 2 ? 0.175 : i == 4 ? 0.125 : 0.110; vec2 m = vec2(x0 * 1.35, 0.82 + h * 0.55), t = vec2(x0 * 0.95, 0.82 + h); d = max(d, max(bar(p, vec2(x0, 0.81), m, 0.013, 0.010), bar(p, m, t, 0.010, i == 1 ? 0.007 : 0.001))); }
    // Lesser towers grown out of its sides.
    vec2 l = p - vec2(-0.135, 0.0), r = p - vec2(0.150, 0.0); d = max(d, min(mix(0.050, 0.030, sat(l.y / 0.44)) - abs(l.x), 0.44 - l.y)); d = max(d, bar(l, vec2(0.0, 0.43), vec2(-0.008, 0.555), 0.030, 0.001));
    d = max(d, min(mix(0.055, 0.036, sat(r.y / 0.27)) - abs(r.x), 0.27 - r.y)); d = max(d, max(bar(r, vec2(-0.024, 0.26), vec2(-0.030, 0.335), 0.012, 0.001), bar(r, vec2(0.024, 0.26), vec2(0.034, 0.315), 0.012, 0.001)));
    for (int i = 0; i < 5; i++) { float n = float(i); vec2 e = p - (i == 0 ? vec2(0.0, 0.745) : i == 1 ? vec2(-0.024, 0.515) : i == 2 ? vec2(0.030, 0.42) : i == 3 ? vec2(-0.135, 0.36) : vec2(0.012, 0.185)); float k = i == 0 ? 1.7 : 1.0; lamp += cov(min(0.0062 * k - abs(e.x) * (1.0 + 0.4 * abs(e.y) / 0.02), 0.021 * k - abs(e.y)) * H) + (i == 0 ? 0.30 : 0.10) * exp(-dot(e, e) * (i == 0 ? 500.0 : 1500.0)); }
    float a = cov(d * H); return vec3(a, vA.x * (0.92 + 0.12 * noise(p * 2.0).r) + 0.04 * smoothstep(3.0, 0.0, d * H), lamp * vA.y * a);
  }` },
  // Black basalt: columns side by side, each broken off at its own height, highest at one place. a: how wide a column is, px, where it is highest (-1 to 1), how steeply it falls off from there, its tone.
  { kind: BASALT, name: 'basalt', glsl: `
  vec3 basalt() {
    float c = vA.x, seed = vHow.y, best = -99.0, tone = 0.0; vec2 p = q; p.x += (noise(vec2(q.y / uSize.y * 0.5, seed)).r - 0.5) * c * 0.9;
    // Two rows of them, the nearer one lower.
    for (int j = 0; j < 2; j++) {
      float n = float(j), X0 = p.x / c + 0.5 * n + seed * 13.0, X = X0 + 0.55 * sin(X0 * 0.9 + n * 2.0) * 0.8, i = floor(X), f = X - i, k = ((i + 0.5 - 0.5 * n - seed * 13.0) * c) / vBox.z, off = abs(k - vA.y);
      float h = hash(vec2(i, n + 2.0 + seed)), big = noise(vec2(i * 0.060 + seed, 0.2 + 0.3 * n)).r, top = vBox.w * (1.0 - 0.26 * n) * max(1.0 - vA.z * pow(off, 0.8), 0.0) * (0.52 + 0.62 * big) * (1.0 - 0.26 * h * h) * smoothstep(1.0, 0.86, abs(k)) - c * 0.16 * abs(f - 0.4), d = top - q.y;
      if (d > -3.0) { best = max(best, d); float side = f < 0.36 ? 1.20 : f < 0.74 ? 0.86 : 0.58, t = vA.w * side * (0.84 + 0.32 * h) * (1.0 - 0.20 * n) + 0.10 * smoothstep(c * 0.16, 0.0, d); tone = mix(tone, t, cov(d)); }
    }
    return vec3(cov(best), tone, 0.0);
  }` },
  // Ground of bare grey stone, broken into slabs, weeds in the cracks. It comes together far off over its own middle. a: how large a slab is, px, its tone, half as wide as it is at one's feet, px (0: no end), how uneven its far edge is, px.
  { kind: SLABS, name: 'slabs', glsl: `
  vec3 slabs() {
    float u = uSize.y / 1440.0, X = q.x / u, top = vBox.w - vA.w * (1.0 + 0.6 * sin(X * 0.0021 + 1.1) + 0.4 * sin(X * 0.0047 + 2.0)), d = top - q.y; if (d < -3.0) return vec3(0.0);
    float down = max(d / u, 0.0) + 7.0, z = 1.0 / down, road = step(0.5, vA.z), away = 1.0 - min(down / 190.0, 1.0); X += road * (330.0 * away * away - 40.0 * sin(down * 0.030)); vec2 g = vec2(X * z * 1.15, 900.0 * z * 0.12 + 0.0) * (130.0 / vA.x), i = floor(g), f = g - i; float m1 = 9.0, m2 = 9.0, who = 0.0, lost = 0.0;
    for (int a = -1; a < 2; a++) for (int b = -1; b < 2; b++) { vec2 c = vec2(float(a), float(b)), h = hash2(i + c + 7.0), v = c + 0.12 + 0.76 * h - f; float l = dot(v, v); if (l < m1) { m2 = m1; m1 = l; who = h.x; lost = h.y; } else m2 = min(m2, l); }
    float crack = smoothstep(0.02, 0.10 + 1.2 * z, sqrt(m2) - sqrt(m1)), tone = vA.y * (0.72 + 0.50 * who + 0.16 * (noise(g * 0.4).r - 0.5));
    // A road: slab by slab it is gone, more of them the farther out and the farther off, and the turf has come up between those that are left.
    float out_ = abs(X) * 178.0 * z / max(vA.z / u, 1.0), left_ = smoothstep(-0.10, 0.10, 0.95 - 0.70 * out_ * out_ - 0.60 * smoothstep(130.0, 34.0, down) - 0.5 * (noise(vec2(q.x, q.y * 2.5) / u * 0.0016).b - 0.5) - lost), edge = mix(1.0, left_ * crack * smoothstep(20.0, 52.0, down) * smoothstep(1.5, 1.1, out_), road);
    // (Far off nothing of them is told apart.)
    return vec3(cov(d) * edge, mix(vA.y * 0.85, mix(vA.y * 0.22, tone, crack), smoothstep(18.0, 60.0, down)) * smoothstep(-1.0, 16.0, down - 4.0), 0.0);
  }` },
  // Sharpened logs, none as high or as straight as the next. a: half a log, px, its tone.
  { kind: PALISADE, name: 'palisade', glsl: `
  vec3 palisade() {
    float c = vA.x * 1.86, X = q.x / c, i = floor(X), a = 0.0, tone = 0.0;
    for (int k = -1; k < 2; k++) { float n = i + float(k); vec2 h = hash2(vec2(n, vHow.y * 31.0)); if (h.x > 0.94) continue; float top = vBox.w * (0.70 + 0.28 * h.y), x = q.x - (n + 0.5) * c - (h.x - 0.5) * 0.24 * q.y, w = vA.x * (0.92 + 0.16 * h.x) * min(1.0, (top - q.y) / (vA.x * 2.8)), d = cov(min(w - abs(x), vBox.z - abs(q.x))); if (d > a) tone = vA.y * (0.75 + 0.5 * h.y); a = max(a, d); }
    float rail = cov(min(vA.x * 0.34 - abs(q.y - vBox.w * 0.46), vBox.z - abs(q.x))); return vec3(max(a, rail), mix(tone, vA.y * 0.6, rail), 0.0);
  }` },
  // A guard tower of logs: four crooked legs, a floor with a breastwork, a roof of hides, a light. a: its tone.
  { kind: WATCH, name: 'watch', glsl: `
  vec3 watch() {
    vec2 p = q / vBox.w; float s = abs(p.x), d = bar(vec2(s, p.y), vec2(0.205, 0.0), vec2(0.130, 0.62), 0.015, 0.013); d = max(d, max(bar(p, vec2(-0.19, 0.10), vec2(0.150, 0.48), 0.009, 0.009), bar(p, vec2(0.19, 0.12), vec2(-0.150, 0.46), 0.009, 0.009)));
    float tooth = 0.020 * abs(fract(p.x * 13.0) - 0.5); d = max(d, min(0.185 - s, min(p.y - 0.60, 0.715 + tooth - p.y))); d = max(d, bar(vec2(s, p.y), vec2(0.150, 0.70), vec2(0.150, 0.86), 0.010, 0.010));
    d = max(d, min((0.985 - p.y) * 0.62 - s * 0.42 + 0.02 * sin(p.x * 21.0), p.y - 0.835 + 0.10 * s)); vec2 e = p - vec2(0.03, 0.775); float l = smoothstep(0.022, 0.012, length(e * vec2(1.0, 0.8))) + 0.22 * exp(-dot(e, e) * 240.0);
    return vec3(max(cov(d * vBox.w), 0.6 * sat(l)), vA.x, l);
  }` },
  // A post by the road, on its arm a cage of iron with something in it. a: its tone, which way (1: to the right).
  { kind: GIBBET, name: 'gibbet', glsl: `
  vec3 gibbet() {
    vec2 p = vec2(q.x * vA.y, q.y) / vBox.w; float d = bar(p, vec2(-0.13, 0.0), vec2(-0.10, 0.99), 0.021, 0.016); d = max(d, bar(p, vec2(-0.14, 0.93), vec2(0.20, 0.955), 0.015, 0.011)); d = max(d, bar(p, vec2(-0.105, 0.78), vec2(0.03, 0.94), 0.010, 0.010));
    vec2 c = p - vec2(0.150, 0.0); d = max(d, 0.0035 - max(abs(c.x), abs(c.y - 0.90) - 0.050));
    float k = (c.y - 0.62) / 0.225, w = 0.092 * sqrt(max(1.0 - pow(abs(k), 2.6), 0.0)), iron = -9.0; if (abs(k) < 1.0) { for (int i = 0; i < 5; i++) iron = max(iron, 0.0052 - abs(c.x - w * sin((float(i) - 2.0) * 0.72))); iron = max(iron, min(0.006 - min(abs(k - 0.42), min(abs(k + 0.42), abs(abs(k) - 0.97))) * 0.225, w - abs(c.x))); }
    // Bones, sunk down in a heap.
    float heap = min(min(0.052 - 0.5 * abs(c.x) - (c.y - 0.445), c.y - 0.402), w - abs(c.x)), skull = 0.026 - length(c - vec2(0.012, 0.520)); return vec3(cov(max(max(d, iron), max(heap, skull)) * vBox.w), vA.x, 0.0);
  }` },
  // The ribs of something large, half sunk. a: its tone (over 0.9: that of bone).
  { kind: RIBS, name: 'ribs', glsl: `
  vec3 ribs() {
    vec2 p = q / vBox.w; float d = -9.0;
    for (int i = 0; i < 6; i++) {
      float n = float(i), h = 0.94 - 0.085 * abs(n - 2.0) - 0.03 * n; vec2 c = vec2(-0.72 + 0.37 * n + 0.04 * sin(n * 5.0), -0.02), r = vec2(0.44, h), v = (p - c) / r; float e = max(length(v), 1e-3), up = atan(max(v.y, 0.0), -v.x) / 3.1416, grad = length(v / r) / e, end_ = i == 4 ? 0.30 : 0.60;
      d = max(d, min((0.054 - 0.050 * sat(up / 0.60)) - abs(e - 1.0) / max(grad, 1e-6), (end_ - up) * 1.2));
    }
    return vec3(cov(min(d, p.y) * vBox.w), vA.x, 0.0);
  }` },
  // What is left of a tree: broken off, splinters up, its roots about it. a: half its width, px, its tone.
  { kind: STUMP, name: 'stump', glsl: `
  vec3 stump() {
    float w = vA.x, H = vBox.w, y = q.y / H, k = q.x / w, tear = 0.62 + 0.30 * sin(k * 2.1 + vHow.y * 30.0) * 0.6 + 0.26 * (noise(vec2(k * 0.55, vHow.y)).r - 0.5) + 0.10 * abs(fract(k * 1.9 + vHow.y) - 0.5); float d = min(w * (0.84 + 1.0 * exp(-max(y, 0.0) / 0.13)) - abs(q.x + H * 0.10 * y * (vHow.y - 0.5)), H * tear - q.y);
    return vec3(cov(d) * step(-1.0, q.y), vA.y * (0.86 + 0.24 * noise(vec2(k * 0.5, y * 0.4 + vHow.y)).r), 0.0);
  }` },
  // A bridge of rock over a gap: flat above, broken below, no rail. a: its thickness at its middle, part of its height; its tone.
  { kind: SPAN, name: 'span', glsl: `
  vec3 span() {
    float k = q.x / vBox.z, top = vBox.w * (0.94 + 0.05 * noise(vec2(k * 0.6, 0.2)).r), low = vBox.w * (0.94 - vA.x - (0.94 - vA.x) * pow(abs(k), 3.2)) - vBox.w * 0.10 * (noise(vec2(k * 1.1, 0.7)).g - 0.5); return vec3(cov(min(top - q.y, q.y - low)), vA.y, 0.0);
  }` },
];
const at = SHORE * 1440, DEAD = 0.10;
const NEAR: Depth = { base: 1420, rise: 20, waves: 1.2, air: 0.03, low: 0.10, pool: 80, soft: 0.8, phase: [2.4, 1.0, 4.4], rough: 5 };
const bowed = (o: Drawn, d: Depth, X: number, y: number, tall: number, seed: number, { way = -1, wide = 0.95, stem = 0.030, rags = 0.42, tone = DEAD, mirror = false } = {}): void =>
  o.put(d, X, y, { kind: BOWED, half: tall * wide, tall, seed, a: [tall * stem * o.u, way, rags, tone], ...(mirror ? { mirror: 'below' as const, soft: 2.4 * o.u } : {}) });
const basalt = (o: Drawn, d: Depth, X: number, y: number, half: number, tall: number, seed: number, { column = 22, top = 0.2, steep = 0.8, tone = 0.24 } = {}): void => o.put(d, X, y, { kind: BASALT, half, tall, seed, a: [column * o.u, top, steep, tone] });
/** Withered stalks, few, most of them broken over. */
function weeds(o: Drawn, d: Depth, seed: number, n: number, tall: number, y: (X: number) => number, free: readonly [number, number] = [0, 0]): void {
  const r = dice(seed);
  for (let i = 0; i < n; i++) {
    const X0 = o.wide * 0.68 * r(); if (X0 > free[0] && X0 < free[1]) continue;
    for (let k = 0; k < 2 + 4 * r(); k++) { const X = X0 + 26 * (r() - 0.5), high = tall * (0.4 + 0.8 * r()), lean = high * (r() - 0.35) * 0.9; o.put(d, X, y(X) + 5, { kind: REED, half: Math.abs(lean) + 10, tall: high, seed: r(), a: [lean * o.u, (r() - 0.5) * 9 * o.u, (0.9 + 0.8 * r()) * o.u, 0] }); }
  }
}
/** The black forest far off: bowed trees behind and through each other, along a line. */
function thicket(o: Drawn, d: Depth, from: number, to: number, y: (X: number) => number, tall: number, step: number, seed: number): void {
  const r = dice(seed);
  for (let X = from; X < to; X += step * (0.3 + 1.2 * r())) bowed(o, d, X, y(X) + 6, tall * (0.6 + 0.6 * r()), r(), { way: r() < 0.7 ? -1 : 1, stem: 0.040, rags: 0.15 });
}

/** 0: the tower on its bald hill; 1: black columns of basalt, a rock like a spear, a bridge over the gap. */
function heights(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), hearths: Hearth[] = [];
  const far: Depth = { base: 1250, rise: 0, air: 0.68, low: 0.96, pool: 240, soft: 2.2, phase: [0, 0, 0] }, mid: Depth = { ...far, air: 0.36, low: 0.80, pool: 220, soft: 1.3 }, near: Depth = { ...far, base: 1400, air: 0.13, low: 0.36, pool: 170, soft: 1.0 };
  if (seat === 0) {
    basalt(o, far, 1120, 1290, 460, 210, 0.3, { column: 18, tone: 0.16 }), basalt(o, far, 20, 1290, 420, 260, 0.8, { column: 18, tone: 0.16 });
    o.put({ ...mid, air: 0.16, low: 0.24, pool: 300 }, 392, 1140, { kind: KEEP, half: 190, tall: 640, seed: 0, a: [0.10, 1, 0, 0] });
    basalt(o, { ...mid, air: 0.15, low: 0.48, pool: 230 }, 392, 1400, 620, 384, 0.5, { column: 24, top: 0.02, steep: 0.86, tone: 0.18 });
    basalt(o, near, 760, 1450, 330, 120, 0.1, { column: 30, top: 0.3, tone: 0.20 }), basalt(o, near, 40, 1450, 260, 170, 0.6, { column: 30, top: 0.4, tone: 0.20 });
  } else {
    basalt(o, far, 980, 1290, 620, 280, 0.6, { column: 18, tone: 0.16 });
    basalt(o, mid, 300, 1330, 150, 560, 0.2, { column: 20, top: 0.10, steep: 0.72, tone: 0.20 });
    basalt(o, mid, 210, 1330, 420, 260, 0.9, { column: 22, top: 0.3, tone: 0.20 });
    o.put({ ...near, air: 0.14 }, 560, 1322, { kind: SPAN, half: 330, tall: 116, seed: 0, a: [0.30, 0.22, 0, 0] });
    basalt(o, near, 1010, 1450, 420, 330, 0.4, { column: 30, top: 0.35, steep: 0.60, tone: 0.24 }), basalt(o, near, 150, 1450, 330, 250, 0.7, { column: 30, top: -0.35, steep: 0.62, tone: 0.24 });
  }
  lea(o, NEAR, TURF, 0.18), weeds(o, NEAR, 1511 + seat, 26, 34, (X) => o.ground(NEAR, X) / o.u);
  return { things: o.things, hearths };
}

/** 0: under trees that have bowed over the way, sick light at its end; 1: where the lichen hangs thickest, and ribs in the moss. */
function wood(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), hearths: Hearth[] = [], { u } = o;
  const a: Depth = { base: 1230, rise: 16, waves: 1.0, air: 0.74, low: 0.92, pool: 160, soft: 2.1, phase: [1.0 + seat, 0.4, 2.0] }, b: Depth = { base: 1290, rise: 22, waves: 1.0, air: 0.46, low: 0.70, pool: 150, soft: 1.5, phase: [2.2 + seat, 1.4, 0.3] }, c: Depth = { base: 1352, rise: 26, waves: 1.0, air: 0.20, low: 0.42, pool: 140, soft: 1.1, phase: [0.4 + seat, 2.2, 1.1], rough: 6 };
  const line = (d: Depth) => (X: number): number => o.ground(d, X) / u;
  thicket(o, a, 10, o.wide * 0.72, line(a), 260, 120, 1521 + seat), lea(o, a, TURF, 0.26);
  if (seat === 0) {
    for (const [X, tall, s, way] of [[640, 380, 0.31, -1], [160, 420, 0.72, 1], [1010, 340, 0.15, -1], [1330, 400, 0.6, 1]] as const) bowed(o, b, X, line(b)(X) + 12, tall, s, { way });
    lea(o, b, TURF, 0.28);
    bowed(o, c, 420, line(c)(420) + 16, 620, 0.44, { way: 1, wide: 0.78, stem: 0.034 }), bowed(o, c, 1120, line(c)(1120) + 16, 520, 0.83, { way: -1 });
    lea(o, c, TURF, 0.26);
    bowed(o, { ...NEAR, soft: 0.9 }, 470, 1452, 900, 0.27, { way: -1, wide: 0.80, stem: 0.040, rags: 0.5 });
  } else {
    for (const [d, X, w] of [[b, 540, 26], [b, 96, 32], [b, 900, 24], [b, 1230, 30]] as const) o.put(d, X, line(d)(X) + 14, { kind: STUMP, half: w * 2.4, tall: 190 + w * 4, seed: (X * 0.0137) % 1, a: [w * u, DEAD, 0, 0] });
    bowed(o, b, 330, line(b)(330) + 12, 520, 0.52, { way: 1, wide: 1.05, rags: 0.86 });
    lea(o, b, TURF, 0.28);
    o.put({ ...c, air: 0.13, low: 0.22 }, 380, line(c)(380) + 26, { kind: RIBS, half: 260, tall: 210, seed: 0, a: [0.95, 0, 0, 0] });
    lea(o, { ...c, base: 1366 }, TURF, 0.26);
    bowed(o, { ...NEAR, soft: 0.9 }, 950, 1452, 780, 0.12, { way: 1, wide: 0.92, stem: 0.036, rags: 0.95 });
  }
  lea(o, NEAR, TURF, 0.20), weeds(o, NEAR, 1531 + seat, 22, 40, line(NEAR));
  return { things: o.things, hearths };
}

/** 0: bare slabs of grey stone, the black forest behind them; 1: the wood that was cut down, stumps, a palisade with its guard towers. */
function open(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), hearths: Hearth[] = [], { u } = o;
  const a: Depth = { base: 1214, rise: 18, waves: 0.8, air: 0.60, low: 0.84, pool: 110, soft: 1.9, phase: [1.0 + seat, 0.4, 2.0] };
  thicket(o, a, 6, o.wide * 0.72, (X) => o.ground(a, X) / u, seat ? 110 : 190, seat ? 64 : 82, 1541 + seat), lea(o, a, TURF, 0.34);
  if (seat === 0) {
    const s: Depth = { base: 1262, rise: 0, air: 0.16, low: 0.12, pool: 120, soft: 1.1, phase: [0, 0, 0] };
    o.put(s, 440, 1440, { kind: SLABS, half: W / u, tall: 190, seed: 0, a: [150, 0.72, 0, 8 * u] });
    bowed(o, { ...s, air: 0.12, low: 0.16 }, 366, 1330, 230, 0.37, { way: 1, wide: 1.0, stem: 0.034 });
    weeds(o, { ...s, air: 0.08, low: 0.08 }, 1551, 34, 56, () => 1376);
  } else {
    const b: Depth = { base: 1272, rise: 24, waves: 0.8, air: 0.32, low: 0.52, pool: 80, soft: 1.3, phase: [2.6, 1.4, 0.3] }, y = (X: number): number => o.ground(b, X) / u;
    o.put(b, 250, y(300) + 20, { kind: PALISADE, half: 330, tall: 118, seed: 0.3, a: [8 * u, 0.15, 0, 0] });
    for (const [X, tall] of [[430, 270], [150, 218]] as const) o.put({ ...b, air: 0.24, low: 0.38 }, X, y(X) + 16, { kind: WATCH, half: tall * 0.34, tall, seed: 0, a: [0.12, 0, 0, 0] });
    lea(o, b, TURF, 0.40);
    const c: Depth = { base: 1350, rise: 30, waves: 0.9, air: 0.14, low: 0.30, pool: 90, soft: 1.0, phase: [0.6, 3.2, 1.1], rough: 6 }, yc = (X: number): number => o.ground(c, X) / u;
    lea(o, c, TURF, 0.42, 1.0);
    for (const [X, w, tall] of [[610, 24, 74], [512, 17, 40], [270, 28, 62], [820, 20, 52], [905, 26, 88], [1180, 22, 46]] as const) o.put({ ...c, air: 0.09, low: 0.16 }, X, yc(X) + 14, { kind: STUMP, half: w * 2.4, tall, seed: (X * 0.0137) % 1, a: [w * u, 0.13, 0, 0] });
  }
  lea(o, NEAR, TURF, 0.22), weeds(o, NEAR, 1561 + seat, 26, 52, (X) => o.ground(NEAR, X) / u);
  return { things: o.things, hearths };
}

/** The road to it, of broken slabs; cages by it; and it stands at the end. */
function road(W: number, H: number): Made {
  const o = new Drawn(W, H), hearths: Hearth[] = [], { u } = o;
  const a: Depth = { base: 1226, rise: 12, waves: 0.7, air: 0.58, low: 0.84, pool: 130, soft: 1.8, phase: [2.0, 0.4, 2.0] };
  o.put({ ...a, air: 0.42, low: 0.97, pool: 250 }, 400, 1160, { kind: KEEP, half: 100, tall: 330, seed: 0, a: [0.10, 1, 0, 0] });
  lea(o, a, TURF, 0.32);
  const s: Depth = { base: 1262, rise: 0, air: 0.18, low: 0.12, pool: 120, soft: 1.1, phase: [0, 0, 0] };
  lea(o, { ...s, base: 1258, rise: 12, waves: 0.7, air: 0.34, low: 0.30, phase: [1.1, 2.0, 0.4] }, TURF, 0.36);
  o.put(s, 400, 1440, { kind: SLABS, half: 560, tall: 180, seed: 0, a: [54, 0.60, 470 * u, 0] });
  for (const [X, y, tall, way] of [[322, 1290, 150, 1], [560, 1322, 236, -1], [186, 1392, 400, -1]] as const) o.put({ ...s, air: tall > 300 ? 0.07 : tall > 200 ? 0.13 : 0.24, low: tall > 200 ? 0.14 : 0.30 }, X, y, { kind: GIBBET, half: tall * 0.30, tall, seed: 0, a: [0.11, way, 0, 0] });
  lea(o, { ...NEAR, base: 1432 }, TURF, 0.20), weeds(o, NEAR, 1571, 30, 46, () => 1418, [250, 560]);
  return { things: o.things, hearths };
}

/** The swamp: water that does not move, a tree bowed down into it, stumps, mist. */
function water(W: number, H: number): Made {
  const o = new Drawn(W, H), hearths: Hearth[] = [], { u } = o;
  const far: Depth = { base: at - 10, rise: 10, waves: 0.8, air: 0.66, low: 0.90, pool: 90, soft: 2.0, phase: [1.0, 0.4, 2.0] };
  thicket(o, far, 6, o.wide * 0.75, (X) => o.ground(far, X) / u, 130, 100, 1581), lea(o, far, TURF, 0.30);
  o.things.push({ kind: WATER, x: W / 2, y: H, half: W / 2 + 20, tall: H * (1 - SHORE), seed: 0, soft: 1.6, air: 0.96, low: 0.12, foot: H, pool: 1 });
  const d: Depth = { base: at, rise: 0, air: 0.16, low: 0.30, pool: 60, soft: 1.05, phase: [0, 0, 0] };
  for (const mirror of [true, false]) bowed(o, d, 330, at + 40, 330, 0.62, { way: -1, wide: 1.0, stem: 0.036, rags: 0.5, mirror });
  for (const [X, y, w, tall, air] of [[700, at + 14, 14, 58, 0.34], [612, at + 58, 20, 74, 0.20], [96, at + 96, 26, 104, 0.12], [930, at + 80, 22, 50, 0.16]] as const) for (const mirror of [true, false]) o.put({ ...d, air, low: air + 0.1 }, X, y, { kind: STUMP, half: w * 2.4, tall, seed: (X * 0.0137) % 1, a: [w * u, DEAD, 0, 0], ...(mirror ? { mirror: 'below' as const, soft: 2.4 * u } : {}) });
  const e: Depth = { ...NEAR, base: 1430 };
  lea(o, e, TURF, 0.18), weeds(o, e, 1591, 30, 96, (X) => o.ground(e, X) / u, [240, 470]);
  return { things: o.things, hearths };
}

type Three = [number, number, number];
const over = (X: number) => (W: number, H: number): [number, number][] => [[W - (X * H) / 1440, 2 * W]];
const LAND = { haze: 0.94, tint: [1.86, 1.50, 0.70] as Three, near: [1.75, 1.62, 1.18] as Three, pale: [2.5, 2.4, 1.9] as Three, sway: 1, night: [1.0, 0.12] as const, from: 0.56, nightly: 0.50, to: 0.78, awake: true, lamps: 0.9, lamp: [0.62, 1, 0.42] as Three };

export const dolGuldur: Zone = {
  id: 'dol-guldur',
  shapes: SHAPES,
  scenes: {
    heights: { ...LAND, make: heights, above: over(1000), top: 0.30, seats: 2, best: [392, 420], from: 0.50, nightly: 0.44, say: 'the tower on its bald hill; black columns of basalt, a rock like a spear, a bridge over the gap' },
    wood: { ...LAND, make: wood, above: over(1440), top: 0.36, seats: 2, best: [440, 380], from: 0.48, nightly: 0.46, say: 'dead trees bowed over the way; lichen in curtains, the ribs of something large' },
    open: { ...LAND, make: open, above: over(700), top: 0.58, seats: 2, best: [366, 400], from: 0.60, to: 0.80, say: 'slabs of grey stone before the black forest; stumps, a palisade with its guard towers' },
    road: { ...LAND, make: road, above: over(700), top: 0.52, best: [400], from: 0.58, to: 0.80, say: 'the broken road, cages by it, the tower at its end' },
    water: { ...LAND, make: water, above: over(700), top: 0.52, best: [330], to: 0.785, tint: [1.62, 1.48, 0.74], water: true, say: 'the swamp, a tree bowed down into it' },
  },
};
