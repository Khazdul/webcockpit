// Lhûn and the Blue Mountains: great pines with copper stems and flat dark crowns, a red floor of needles, slate-blue air; the wide slow river; and the work of
// the Dwarves in the stone: squat lamps by the way, stairs down into the water, a gate cut straight into the cliff, and the halls behind it.

import { GLOW, type Shape, type Thing, WATER } from '../draw';
import { grass } from '../places';
import { type Depth, Drawn, type Hearth, type Made, SHORE, dice } from '../scenes';
import { boulder, scrub } from './ruin';
import { lea, turf } from './turf';
import type { Zone } from './zone';

const TURF = 32, PINE = 33, STONE = 34, SCRUB = 35, LANTERN = 36, CART = 37, STAIR = 38, CLIFF = 39, GATE = 40, PILLAR = 41, DARK = 42;
const SHAPES: readonly Shape[] = [
  turf(TURF), boulder(STONE), scrub(SCRUB),
  // A great pine: a tall bare stem, a little crooked, and high up its crown in flat clouds on short boughs. a: half its stem, px, how far it leans (part of its half), where its crown begins, how light its needles are.
  { kind: PINE, name: 'pine', glsl: `
  vec3 pine() {
    float H = vBox.w, W = vBox.z, y = q.y / H, seed = vHow.y, bend = W * (vA.y * y + 0.10 * sin(y * 4.6 + seed * 40.0) * y), w = vA.x * (1.0 - 0.62 * y + 0.55 * exp(-y / 0.022)), stem = min(w - abs(q.x - bend), H * 0.93 - q.y), clear_ = 1.0;
    float fine = min(H * 0.6, uSize.y * 0.34); vec2 f = q + (vec2(noise(q / fine * vec2(0.34, 0.60) + seed).r, noise(q / fine * vec2(0.34, 0.60) + seed + 0.4).g) - 0.5) * fine * 0.10;
    for (int i = 0; i < 7; i++) {
      float n = float(i), side = mod(n, 2.0) * 2.0 - 1.0; vec2 h = hash2(vec2(n + 1.0, seed * 57.0)); float up = vA.z + (0.965 - vA.z) * (n + 0.35 * h.x) / 6.6, bx = W * (vA.y * up + 0.10 * sin(up * 4.6 + seed * 40.0) * up), out_ = W * (0.44 + 0.22 * h.y) * (n > 5.5 ? 0.12 : 1.0 - 0.07 * n) * side;
      vec2 c = vec2(bx + out_, H * up), r = vec2(W * (0.40 + 0.14 * h.x), H * (1.0 - vA.z) * (0.085 + 0.030 * h.y)), p = (f - c) / r; p.y *= p.y < 0.0 ? 1.7 : 1.0; clear_ *= 1.0 - 0.96 * exp(-dot(p, p) * 1.1);
      vec2 a = vec2(bx, H * (up - 0.050)), v = c - vec2(0.0, r.y * 0.5) - a, e = q - a; float t = sat(dot(e, v) / dot(v, v)); stem = max(stem, w * 0.42 * (1.0 - 0.75 * t) - length(e - v * t));
    }
    float s = max(fine * 0.018, 2.2), leaf = smoothstep(0.40, 0.76, 1.0 - clear_ + (noise(q / s * vec2(0.060, 0.115) + seed).g - 0.5) * 0.46 + (noise(q / s * vec2(0.020, 0.045) + seed + 0.3).r - 0.5) * 0.34) * 0.98;
    float bark = 0.92 + 0.10 * (noise(vec2(q.x / vA.x * 0.12, q.y / vA.x * 0.030 + seed)).r - 0.5);
    // (Where it goes up out of the picture it goes out softly.)
    return vec3(max(cov(stem) * smoothstep(0.0, H * 0.008 + 1.0, q.y), leaf) * smoothstep(0.24, 0.44, (vBox.y - q.y) / uSize.y), mix(max(bark, 0.90), vA.w * (0.84 + 0.26 * y), leaf), 0.0);
  }` },
  // A lamp of the Dwarves by the way: a squat stone, wider at its foot and its head, and in it a square fire. a: its tone; its fire's by day (over 0.9: that of what is palest).
  { kind: LANTERN, name: 'lantern', glsl: `
  vec3 lantern() {
    float y = q.y / vBox.w, x = abs(q.x) / (vBox.w * 0.34), w = y < 0.10 ? 1.0 : y < 0.56 ? mix(0.70, 0.56, (y - 0.10) / 0.46) : y < 0.63 ? 0.86 : y < 0.84 ? 0.68 : y < 0.93 ? 0.94 : 0.62;
    vec2 e = vec2(x * 0.34, y - 0.735) * vBox.w; float hole = cov(min(vBox.w * 0.125 - e.x, vBox.w * 0.085 - abs(e.y))) * (1.0 - cov(vBox.w * 0.012 - e.x)), glow = hole + 0.20 * exp(-dot(e, e) / (vBox.w * vBox.w * 0.045)), d = min((w - x) * vBox.w * 0.34, vBox.w - q.y);
    return vec3(max(cov(d), 0.35 * exp(-dot(e, e) / (vBox.w * vBox.w * 0.05))), mix(vA.x * (y > 0.84 ? 1.2 : 1.0), max(vA.y, vA.x * 0.4), hole), glow);
  }` },
  // A cart that was left: one wheel still under it, one leant against it, its shafts on the ground. a: its tone.
  { kind: CART, name: 'cart', glsl: `
  float bar(vec2 p, vec2 a, vec2 b, float w) { vec2 v = b - a; return w - length(p - a - v * sat(dot(p - a, v) / dot(v, v))); }
  float wheel(vec2 p, float r, float turn) {
    float l = length(p), an = atan(p.y, p.x) + turn, sp = abs(fract(an / 0.7854 + 0.5) - 0.5) * 0.7854 * l; return max(max(0.034 - abs(l - r), 0.045 - l), min(0.014 - sp, r - l));
  }
  vec3 cart() {
    vec2 p = q / vBox.w; float d = max(bar(p, vec2(-0.62, 0.44), vec2(0.66, 0.60), 0.040), wheel(p - vec2(0.22, 0.30), 0.28, 0.2));
    d = max(d, bar(p, vec2(-0.60, 0.44), vec2(-1.30, 0.04), 0.024)); d = max(d, wheel((p - vec2(0.86, 0.255)) * vec2(1.25, 1.0), 0.24, 0.5));
    // Its side: some boards, one gone.
    for (int i = 0; i < 5; i++) { float n = float(i), x = -0.52 + 0.27 * n; d = max(d, bar(p, vec2(x, 0.47 + 0.034 * n), vec2(x - 0.03, 0.72 + 0.034 * n - (i == 3 ? 0.16 : 0.0)), 0.020)); }
    d = max(d, bar(p, vec2(-0.56, 0.62), vec2(0.60, 0.765), 0.022));
    return vec3(cov(d * vBox.w), vA.x, 0.0);
  }` },
  // A stair of the Dwarves, seen from its side and out of the rock: broad worn steps from the right down to the left, into the water. a: how many, its tone.
  { kind: STAIR, name: 'stair', glsl: `
  vec3 stair() {
    float k = (q.x + vBox.z) / (2.0 * vBox.z), n = vA.x, i = floor(k * n * 1.25), top = vBox.w * min((i + 0.6) / n, 1.0) - vBox.w * 0.020 * noise(vec2(k * 3.0, 0.3)).r, d = min(top - q.y, q.x + vBox.z);
    float tread = smoothstep(2.6, 0.6, top - q.y), row = floor((vBox.w - q.y) / (vBox.w / n)), joint = smoothstep(0.03, 0.0, abs(fract(k * n * 0.52 + 0.37 * row + 0.2 * hash(vec2(row, 1.0))) - 0.5) - 0.47);
    return vec3(cov(d), vA.y * (0.84 + 0.10 * noise(q / uSize.y * 1.6).r + 0.45 * tread - 0.12 * joint), 0.0);
  }` },
  // A side of the mountain, hewn by nobody: great flat faces, each a little darker or lighter, its top going up to the right in blunt steps, soft against the sky. a: how high its left end is (part of it), its tone; how far it reaches in from the left before it is all there.
  { kind: CLIFF, name: 'cliff', glsl: `
  vec3 cliff() {
    float k = 0.5 + 0.5 * q.x / vBox.z, u = uSize.y, seed = vHow.y; vec2 g = q / u; g.x += (noise(vec2(g.y * 0.45, seed)).r - 0.5) * 0.10;
    float X = g.x * 6.5 + seed * 7.0, i = floor(X), f = X - i, a = hash(vec2(i, 3.0)), b = hash(vec2(i + 1.0, 3.0)), ledge = mix(a, b, smoothstep(0.70, 1.0, f)), rise_ = mix(vA.x, 1.0, smoothstep(0.0, vA.z, k));
    float top = vBox.w * rise_ * (0.68 + 0.32 * ledge) + (noise(vec2(g.x * 2.4, seed)).g - 0.5) * 0.030 * u, d = top - q.y; if (d < -12.0) return vec3(0.0);
    float face = mix(a, b, smoothstep(0.86, 1.0, f)), lie = noise(vec2(g.x * 0.5, g.y * 1.7 + 0.35 * g.x + seed)).b - 0.5;
    return vec3(smoothstep(-2.4 * vHow.z, 2.4 * vHow.z, d) * smoothstep(0.0, 0.05, k), vA.y * (0.72 + 0.56 * face + 0.30 * lie) + 0.05 * smoothstep(0.012 * u, 0.0, d), 0.0);
  }` },
  // The gate: a wall hewn smooth, in it a doorway whose top goes in by steps, frame within frame, its two leaves shut, a line of light between them; on either side a pillar with a lamp. a: how light the hewn stone is, how much light there is, how much of its lines is inlaid.
  { kind: GATE, name: 'gate', glsl: `
  float door(vec2 p, float w, float h) { float x = abs(p.x), s = h - w * 0.62 * smoothstep(0.42, 0.52, x / w) - w * 0.42 * smoothstep(0.72, 0.80, x / w); return min(w - x, s - p.y); }
  vec3 gate() {
    float H = vBox.w; vec2 p = q / H; float x = abs(p.x), wall = min(min(0.60 - 0.05 * p.y - x, 0.985 - p.y - 0.10 * smoothstep(0.34, 0.40, x)), 9.0) * H, tone = vA.x, lamp = 0.0;
    float d1 = door(p, 0.300, 0.86) * H, d2 = door(p, 0.262, 0.80) * H, d3 = door(p, 0.218, 0.73) * H;
    tone = mix(tone, vA.x * 1.75, cov(d1)); tone = mix(tone, vA.x * 0.95, cov(d2)); tone = mix(tone, vA.x * 0.34, cov(d3));
    // The leaves: a line about each, and a hammer's plain sign over their middle.
    float leaf = abs(d3 / H - 0.028) * H; tone += vA.x * 0.55 * smoothstep(1.6, 0.4, leaf) * cov(d3);
    float seam = cov(d3) * smoothstep(0.0065, 0.0015, x), low = smoothstep(0.75, 0.1, p.y); lamp += vA.y * (seam * 0.8 + 0.22 * cov(d3) * exp(-x * 34.0) * (0.4 + 0.6 * low));
    // The pillars.
    float px = abs(x - 0.425), pil = min(mix(0.052, 0.044, p.y) + 0.020 * smoothstep(0.80, 0.84, p.y) + 0.020 * smoothstep(0.08, 0.05, p.y) - px, 0.90 - p.y) * H; tone = mix(tone, vA.x * 1.55, cov(pil));
    vec2 l = vec2(px, p.y - 0.545); float pane = cov(min(0.024 - l.x, 0.036 - abs(l.y)) * H); lamp += pane + 0.24 * exp(-dot(l, l) * 170.0) + 0.05 * exp(-dot(l, l) * 26.0); tone = mix(tone, vA.x * 0.4, pane);
    tone = mix(tone, 0.95, max(vA.z * max(smoothstep(1.7, 0.5, abs(d1 - 0.010 * H)), smoothstep(1.7, 0.5, abs(d2 - 0.008 * H))), max(pane, seam * 0.8)));
    float a = max(cov(wall), cov(pil)); return vec3(a, tone * (0.94 + 0.12 * noise(q / uSize.y * 0.9).r), lamp * a);
  }` },
  // A pillar of the halls: eight-sided, one side of it lighter than the next, a broad square head and foot, a band of lines about it. a: half its width, px, its tone, which side has the light, how near (its lines are seen).
  { kind: PILLAR, name: 'pillar', glsl: `
  vec3 pillar() {
    float H = vBox.w, w = vA.x, y = q.y, head = smoothstep(H - w * 2.6, H - w * 1.1, y), foot = w * 0.9, ww = w * (1.0 + 0.62 * floor(head * 3.0) / 3.0 + 0.30 * step(y, foot) + 0.14 * step(y, foot * 1.6)), d = min(ww - abs(q.x), H - y);
    float s = q.x / ww * vA.z, side = s < -0.42 ? 0.55 : s < 0.42 ? 0.82 : 1.10, band = vA.w * smoothstep(0.10, 0.04, abs(abs(fract((y / w - 6.0) / 0.9) - 0.5) - 0.25)) * step(abs(y / w - 6.45), 0.45);
    return vec3(cov(d) * smoothstep(1.0, 0.70, y / H), mix(vA.y * side * (1.0 - 0.80 * smoothstep(0.30, 0.95, y / H)), 0.95, band), 0.0);
  }` },
  // The dark of a great room: everything behind it is gone, up into nothing, and its floor comes out of it by degrees (no edge: it would rule a line across the pillars). a: its tone at the floor; how high the floor's far edge is (part of it).
  { kind: DARK, name: 'dark', glsl: `
  vec3 dark() {
    float y = q.y / vBox.w, t = (vA.y - y) / vA.y, floor_ = smoothstep(0.0, 0.62, t + 0.16 * (noise(vec2(q.x / uSize.y * 0.8, 0.4)).r - 0.5)) * step(0.0, t), slab = 0.0;
    if (floor_ > 0.0) { float z = 1.0 / (t + 0.06), n = floor(z * 1.6), f = fract(z * 1.6); vec2 c = vec2(q.x / vBox.w * z * 1.3 + 0.5 * mod(n, 2.0), z); slab = 0.10 * hash(vec2(floor(c.x), n)) + 0.10 * noise(vec2(q.x / uSize.y * 0.6, t * 2.0)).r; }
    return vec3(1.0, mix(0.015, vA.x * (0.45 + 0.75 * t + slab), floor_), 0.0);
  }` },
];
const at = SHORE * 1440;
const NEAR: Depth = { base: 1420, rise: 22, waves: 1.0, air: 0.04, low: 0.12, pool: 80, soft: 0.8, phase: [4.4, 1.0, 2.4] };
const COPPER = 0.17;
/** A great pine. `stem`: how thick, part of its height. */
function pine(o: Drawn, d: Depth, X: number, y: number, tall: number, seed: number, { stem = 0.017, lean = 0, from = 0.56, wide = 0.24 } = {}, more: Partial<Thing> = {}): void {
  o.put(d, X, y, { kind: PINE, half: tall * wide, tall, seed, a: [tall * stem * o.u, lean, from, COPPER], ...more });
}
const stone = (o: Drawn, d: Depth, X: number, y: number, half: number, tall: number): void => o.put(d, X, y, { kind: STONE, half, tall, seed: (X * 0.0137) % 1, a: [0.24, 0, 0, 0] });
/** The edge of the forest far off, from X to X: crowns at every height, and their stems. */
function edge(o: Drawn, d: Depth, from: number, to: number, step: number, tall: number, seed: number, y = (X: number): number => o.ground(d, X) / o.u): void {
  const r = dice(seed);
  for (let X = from; X < to; X += step * (r() < 0.22 ? 2.2 + 1.6 * r() : 0.22 + 0.85 * r())) { const h = tall * (0.62 + 0.55 * r()); pine(o, d, X, y(X) + 8, h, r(), { stem: 0.016, lean: 0.24 * (r() - 0.5), from: 0.48 + 0.14 * r(), wide: 0.25 }); }
}

/** 0: under the pines, stem behind stem in the blue; 1: rocks as large as wagons, pines on them and between. */
function wood(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), hearths: Hearth[] = [], { u } = o;
  const a: Depth = { base: 1216, rise: 20, waves: 0.9, air: 0.72, low: 0.92, pool: 160, soft: 1.9, phase: [1.0 + seat, 0.4, 2.0] }, b: Depth = { base: 1280, rise: 30, waves: 0.9, air: 0.46, low: 0.72, pool: 150, soft: 1.4, phase: [2.2 + seat, 1.4, 0.3] };
  edge(o, a, 20, o.wide * 0.72, 84, 430, 1401 + seat), lea(o, a, TURF, 0.44);
  edge(o, b, 60, o.wide * 0.72, 210, 620, 1411 + seat), lea(o, b, TURF, 0.50);
  const c: Depth = { base: 1346, rise: 34, waves: 0.9, air: 0.20, low: 0.44, pool: 140, soft: 1.05, phase: [0.4 + seat * 2, 2.2, 1.1], rough: 4 }, y = (X: number): number => o.ground(c, X) / u;
  if (seat === 0) {
    for (const [X, tall, s, lean] of [[210, 860, 0.31, 0.10], [560, 980, 0.72, -0.12], [700, 760, 0.15, 0.16], [1080, 900, 0.55, 0.05]] as const) pine(o, c, X, y(X) + 14, tall, s, { lean, stem: 0.018, from: 0.60 });
    lea(o, c, TURF, 0.54);
    stone(o, { ...c, air: 0.14 }, 640, y(640) + 12, 58, 34);
  } else {
    pine(o, c, 742, y(742) + 14, 760, 0.45, { lean: -0.10, stem: 0.018 });
    pine(o, c, 318, y(318) - 104, 560, 0.72, { lean: 0.22, stem: 0.019, from: 0.50 });
    pine(o, c, 150, y(150) + 14, 820, 0.26, { lean: 0.06, stem: 0.018 });
    for (const [X, half, tall] of [[352, 176, 158], [532, 96, 84], [980, 120, 96]] as const) stone(o, c, X, y(X) + 22, half, tall);
    lea(o, { ...c, base: 1372, air: 0.16 }, TURF, 0.52);
  }
  const f: Depth = { ...NEAR, base: 1412 };
  pine(o, f, seat ? 1130 : 388, 1440, 1500, 0.63, { stem: 0.020, lean: seat ? 0.08 : -0.05, from: 0.70 });
  lea(o, f, TURF, 0.40);
  grass(o, 1421 + seat, 26, (X) => 0.4 + 0.4 * Math.sin(X * 0.0051));
  return { things: o.things, hearths };
}

/** 0: red heath by the edge of the forest, a lamp of the Dwarves by the way; 1: a plain that was a farm once, a cart left in it. */
function open(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), hearths: Hearth[] = [], { u } = o;
  const a: Depth = { base: 1200, rise: 24, waves: 0.8, air: 0.68, low: 0.90, pool: 80, soft: 2.0, phase: [1.0 + seat * 2, 0.4, 2.0] }, b: Depth = { base: 1268, rise: 36, waves: 0.8, air: 0.40, low: 0.62, pool: 90, soft: 1.4, phase: [2.6 + seat, 1.4, 0.3] };
  edge(o, a, seat ? 700 : 10, seat ? o.wide * 0.72 : 330, 44, 140, 1431 + seat), lea(o, a, TURF, 0.46);
  if (seat === 0) edge(o, { ...b, air: 0.34 }, 20, 210, 90, 250, 1437);
  lea(o, b, TURF, 0.68, 0.8);
  const c: Depth = { base: 1342, rise: 40, waves: 0.8, air: 0.18, low: 0.38, pool: 90, soft: 1.0, phase: [0.6 + seat * 1.4, 3.2, 1.1], rough: 5 }, y = (X: number): number => o.ground(c, X) / u;
  lea(o, c, TURF, 0.72, 0.9);
  const bush = (X: number, half: number, tall: number): void => o.put({ ...c, air: 0.13, low: 0.22 }, X, y(X) + 12, { kind: SCRUB, half, tall, seed: (X * 0.173) % 1, a: [0.15, 0, 0, 0] });
  if (seat === 0) {
    o.put({ ...b, air: 0.28, low: 0.42 }, 830, o.ground(b, 830) / u + 8, { kind: LANTERN, half: 40, tall: 62, seed: 0, a: [0.40, 0, 0, 0] });
    o.put({ ...c, air: 0.10, low: 0.16 }, 402, y(402) + 14, { kind: LANTERN, half: 110, tall: 172, seed: 0, a: [0.42, 0.95, 0, 0] });
    bush(270, 60, 30), bush(676, 84, 38), stone(o, { ...c, air: 0.12 }, 500, y(500) + 10, 30, 18);
  } else {
    o.put({ ...c, air: 0.10, low: 0.16 }, 404, y(404) + 16, { kind: CART, half: 176, tall: 128, seed: 0, a: [0.13, 0, 0, 0] });
    bush(248, 70, 40), bush(560, 48, 26), bush(900, 90, 44);
  }
  lea(o, NEAR, TURF, 0.36);
  grass(o, 1441 + seat, seat ? 86 : 50, (X) => 0.5 + 0.5 * Math.sin(X * 0.0049 + seat));
  return { things: o.things, hearths };
}

/** 0: the Lhûn, wide and slow, copper stems in it upside down; 1: a landing of the Dwarves, steps down into the river between two lamps. */
function water(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), hearths: Hearth[] = [], { u } = o;
  const far: Depth = { base: at - 14, rise: 18, waves: 0.8, air: 0.66, low: 0.88, pool: 60, soft: 1.9, phase: [1.0, 0.4, 2.0] };
  edge(o, far, 500, o.wide * 0.8, 40, 120, 1451 + seat), lea(o, far, TURF, 0.42);
  o.things.push({ kind: WATER, x: W / 2, y: H, half: W / 2 + 20, tall: H * (1 - SHORE), seed: 0, soft: 1.6, air: 0.96, low: 0.12, foot: H, pool: 1 });
  const d: Depth = { base: at, rise: 0, air: 0.24, low: 0.34, pool: 60, soft: 1.05, phase: [0, 0, 0] };
  if (seat === 0) {
    const trees = [[470, 250, 0.31, -0.18], [396, 360, 0.72, 0.10], [270, 300, 0.15, -0.08], [196, 390, 0.55, 0.14], [70, 330, 0.9, 0]] as const, rocks = [[500, 100, 34], [350, 130, 50], [160, 190, 62], [20, 120, 48]] as const;
    for (const mirror of ['below', false] as const) {
      for (const [X, tall, s, lean] of trees) pine(o, d, X, at - 18, tall, s, { lean, stem: 0.020, from: 0.50 }, mirror ? { mirror, soft: 2.4 * u, y: (at + 26) * u } : {});
      for (const [X, half, tall] of rocks) o.put(d, X, at + 10, { kind: STONE, half, tall, seed: (X * 0.0137) % 1, a: [0.26, 0, 0, 0], ...(mirror ? { mirror, soft: 2.4 * u } : {}) });
    }
    for (const [X, y, half, tall] of [[690, 1180, 44, 22], [1010, 1238, 60, 30]] as const) stone(o, { ...d, air: 0.16 }, X, y, half, tall);
  } else {
    for (const [X, tall, s, lean] of [[196, 330, 0.31, -0.14], [60, 400, 0.72, 0.1]] as const) pine(o, { ...d, air: 0.32, low: 0.42 }, X, at - (X > 100 ? 74 : 134), tall, s, { lean, from: 0.50 });
    o.put({ ...d, air: 0.28, low: 0.36 }, 20, at + 14, { kind: CLIFF, half: 300, tall: 220, seed: 0.33, a: [0, 0.28, 0.5, 0] });
    o.put({ ...d, air: 0.18, low: 0.24 }, 60, 1240, { kind: STAIR, half: 400, tall: 200, seed: 0, a: [9, 0.34, 0, 0] });
    for (const [X, y, tall] of [[428, 1230, 176], [66, 1116, 128]] as const) o.put({ ...d, air: 0.10, low: 0.14 }, X, y, { kind: LANTERN, half: tall * 0.66, tall, seed: 0, a: [0.42, 0.95, 0, 0] });
  }
  for (const t of o.things) if (t.mirror) t.mirror = 'below';
  return { things: o.things, hearths };
}

/** 0, 1: the foothills: slabs of granite, crooked pines, the Blue Mountains soft behind; 2: the gate in the cliff. */
function heights(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), hearths: Hearth[] = [], { u } = o;
  const wall = (d: Depth, X: number, y: number, half: number, tall: number, seed: number, left: number, tone: number, all = 0.7): void => o.put(d, X, y, { kind: CLIFF, half, tall, seed, a: [left, tone, all, 0] });
  const far: Depth = { base: 1250, rise: 0, air: 0.74, low: 0.98, pool: 330, soft: 2.4, phase: [0, 0, 0] };
  if (seat === 2) {
    wall({ ...far, air: 0.60 }, 760, 1290, 900, 420, 0.3, 0.2, 0.20);
    wall({ ...far, base: 1400, air: 0.26, low: 0.46, pool: 260, soft: 1.2 }, 320, 1440, 800, 780, 0.7, 0.10, 0.22, 0.36);
    const g: Depth = { ...far, base: 1370, air: 0.12, low: 0.20, pool: 120, soft: 1.0 };
    o.put(g, 392, 1330, { kind: GATE, half: 310, tall: 480, seed: 0, a: [0.42, 1, 1, 0] });
    // Broad steps before it.
    for (let i = 0; i < 5; i++) o.put({ ...g, air: 0.12 - 0.015 * i }, 392, 1330 + 17 * (i + 1), { kind: STAIR, half: 250 + 26 * i, tall: 18, seed: 0, a: [1, 0.28 + 0.03 * i, 0, 0] });
    for (const [X, tall, s, lean] of [[806, 360, 0.31, -0.2], [900, 280, 0.72, 0.1]] as const) pine(o, { ...g, air: 0.18, low: 0.34 }, X, 1420, tall, s, { lean });
  } else {
    const t = seat;
    if (t) wall(far, 420, 1290, 900, 520, 0.15, 0.10, 0.24), wall({ ...far, air: 0.62 }, 1180, 1290, 620, 330, 0.62, 0.2, 0.24);
    else wall(far, 900, 1290, 900, 440, 0.44, 0.2, 0.24), wall({ ...far, air: 0.60 }, 130, 1290, 520, 380, 0.9, 0.10, 0.24);
    const m: Depth = { base: 1300, rise: 50, waves: 0.9, air: 0.36, low: 0.46, pool: 130, soft: 1.4, phase: [2.6 + t, 1.4, 0.3] };
    edge(o, m, 40, o.wide * 0.72, 150, 270, 1461 + t), lea(o, m, TURF, 0.50);
    const c: Depth = { base: 1376, rise: 34, waves: 0.8, air: 0.15, low: 0.36, pool: 120, soft: 1.0, phase: [0.6 + t, 3.2, 1.1] }, y = (X: number): number => o.ground(c, X) / u;
    wall(c, t ? 240 : 330, 1440, t ? 420 : 380, t ? 250 : 190, 0.33 + t * 0.4, 0.15, 0.24, 0.55);
    for (const [X, up, tall, s, lean] of t ? ([[300, 200, 300, 0.45, -0.34], [120, 210, 220, 0.8, 0.2]] as const) : ([[360, 108, 330, 0.72, 0.34], [250, 118, 230, 0.2, -0.16]] as const)) pine(o, c, X, 1440 - up, tall, s, { lean, stem: 0.022, from: 0.44, wide: 0.30 });
    wall({ ...c, air: 0.12 }, t ? 250 : 350, 1448, t ? 400 : 350, t ? 214 : 160, 0.33 + t * 0.4, 0.15, 0.27, 0.55);
    lea(o, c, TURF, 0.50);
    for (const [X, half, tall] of [[760, 80, 56], [860, 44, 28]] as const) stone(o, { ...c, air: 0.10 }, X, y(X) + 14, half, tall);
  }
  lea(o, NEAR, TURF, 0.34);
  grass(o, 1471 + seat, 30, (X) => 0.4 + 0.4 * Math.sin(X * 0.0051));
  return { things: o.things, hearths };
}

/** The halls: pillar behind pillar into the dark, a lamp by each, and at their end a door. No ceiling is seen. */
function town(W: number, H: number): Made {
  const o = new Drawn(W, H), hearths: Hearth[] = [], { u } = o, mid = 402, line = 1196;
  const d = (k: number, air: number): Depth => ({ base: 1440, rise: 0, air, low: air, pool: 60, soft: 0.8 + (1 - k) * 0.7, phase: [0, 0, 0] });
  o.put(d(1, 0.02), W / u / 2, 1440, { kind: DARK, half: W / u / 2 + 20, tall: 1440, seed: 0, a: [0.42, (1440 - line) / 1440, 0, 0] });
  o.put(d(0.2, 0.44), mid, line + 4, { kind: GATE, half: 80, tall: 112, seed: 0, a: [0.36, 2.0, 1, 0] });
  for (const k of [0.17, 0.25, 0.37, 0.56, 0.92]) for (const side of [1, -1]) {
    const X = mid + side * 440 * k * (1 + 0.10 * k), y = line + 226 * k, w = 66 * k, air = 0.52 * (1 - k) ** 1.6;
    o.put(d(k, air), X, y, { kind: PILLAR, half: w * 1.8, tall: 1000 * k + 40, seed: 0, a: [w * u, 0.62, side, k > 0.3 ? 1 : 0] });
    // Its lamp, towards the way.
    const lx = X - side * w * 1.75, ly = y + 22 * k, t = 150 * k;
    o.put(d(k, air), lx, ly, { kind: LANTERN, half: t * 0.66, tall: t, seed: 0, a: [0.44, 0.95, 0, 0] });
    o.put(d(k, air), lx, ly + 330 * k, { kind: GLOW, half: 420 * k, tall: 840 * k, seed: 0, a: [0.42, 0, 0, 0] });
  }
  return { things: o.things, hearths };
}

type Three = [number, number, number];
const over = (X: number) => (W: number, H: number): [number, number][] => [[W - (X * H) / 1440, 2 * W]];
const LAND = { haze: 0.90, tint: [1.12, 1.18, 1.34] as Three, near: [3.1, 1.86, 1.12] as Three, pale: [2.9, 1.66, 0.98] as Three, sway: 3, bare: 0.9, bareFrom: 0.55, night: [0.95, 0.10] as const, from: 0.58, nightly: 0.52, to: 0.80, awake: true, lamps: 0.95, lamp: [1, 0.52, 0.18] as Three };
const ROCK: Three = [1.40, 1.46, 1.70];

export const lhun: Zone = {
  id: 'lhun',
  shapes: SHAPES,
  scenes: {
    wood: { ...LAND, make: wood, above: over(1440), top: 0.24, seats: 2, best: [388, 340], say: 'great pines, copper stems in blue air; rocks among them, a pine on the largest' },
    open: { ...LAND, make: open, bareFrom: 0.78, above: over(500), top: 0.6, seats: 2, best: [402, 404], from: 0.62, to: 0.82, say: 'red heath by the edge of the forest, a stone lamp of the Dwarves; a cart left on a plain' },
    water: { ...LAND, make: water, above: over(700), top: 0.40, seats: 2, best: [360, 300], to: 0.785, near: [2.2, 1.70, 1.35], water: true, say: 'the wide Lhûn, pines on its rocks; steps of the Dwarves down into it' },
    heights: { ...LAND, make: heights, above: over(1440), top: 0.42, seats: 3, only: { 'blue-mountains': [2] }, best: [350, 300, 392], from: 0.47, nightly: 0.44, to: 0.78, near: [2.1, 1.66, 1.35], own: { 2: { near: ROCK, tint: [1.0, 1.06, 1.26] } }, say: 'slabs of granite, crooked pines, the mountains soft behind; the gate in the cliff' },
    // (Under the mountain no snow lies.)
    town: { ...LAND, make: town, above: (W) => [[0, 2 * W]], top: 0, bare: 1, bareFrom: 0, best: [402], under: 0.75, lamps: 0.8, tint: [0.66, 0.70, 0.90], near: ROCK, from: 0.45, nightly: 0.45, haze: 0.8, say: 'the halls: pillars into the dark, lamps, a door far in' },
  },
};
