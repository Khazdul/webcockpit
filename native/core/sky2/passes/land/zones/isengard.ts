// Isengard: a plain as flat and bare as a floor, cracked by drought, under dust the colour of old brass; a road as straight as if it were ruled, stones on both sides of it; and over all of it, slender
// and black, the tower in its ring of wall. Where the land goes up one looks down on it all. One dead tree, very large, stands by itself.

import { type Shape, WATER } from '../draw';
import { type Depth, Drawn, type Made, SHORE } from '../scenes';
import { dead, limb } from './dark';
import { bluff } from './fell';
import { boulder } from './ruin';
import type { Zone } from './zone';

const STONE = 32, LIMB = 33, BLUFF = 34, ORTHANC = 35, RING = 36, FLOOR = 37, RULED = 38, BOLLARD = 39, FALL = 40, ROUND = 41;
const SHAPES: readonly Shape[] = [
  boulder(STONE), limb(LIMB), bluff(BLUFF),
  // The tower: four piers of black stone run into one, that part again at the very top and end in four horns; narrow, straight, nowhere a course of stones to be seen. a: half its width at the foot, px; how light; how bright its one window.
  { kind: ORTHANC, name: 'orthanc', glsl: `
  vec3 orthanc() {
    float H = vBox.w, t = q.y / H, w = vA.x * (1.0 - 0.34 * smoothstep(0.0, 0.80, t)) + vA.x * 0.22 * exp(-t * 26.0), x = q.x, ax = abs(x), u = uSize.y / 1440.0;
    // Up to the floor between its horns it is one; over that each pier by itself, leaning out a little and to a point.
    float d = min(w - ax, (0.845 - t) * H), s = (t - 0.80) / 0.20;
    if (s > 0.0) { float a = w * 0.80 * (1.0 + 0.10 * s), b = w * 0.27 * (1.0 + 0.10 * s), k = max(1.0 - s, 0.0), kk = 1.0 - s / 0.86; d = max(d, w * 0.30 * pow(k, 0.75) - abs(ax - a + w * 0.03)); d = max(d, w * 0.23 * pow(max(kk, 0.0), 0.75) * sign(kk) - abs(ax - b)); }
    // The edges of its piers, hardly told apart; the one side has a breath of light.
    float e = min(abs(ax - w * 0.52), abs(ax - w * 0.06)), tone = vA.y * (0.72 + 0.30 * step(0.0, x - w * 0.06) + 0.22 * step(w * 0.52, x)) * (1.0 - 0.45 * smoothstep(1.6 * u, 0.3 * u, e));
    vec2 v = vec2((x - w * 0.28) / max(w * 0.060, 0.8 * u), (q.y - H * 0.63) / max(w * 0.34, 2.6 * u)); float slit = smoothstep(1.2, 0.7, max(abs(v.x), abs(v.y)));
    return vec3(cov(d) * step(-1.0, q.y), tone, vA.z * (slit + 0.04 * exp(-dot(v, v) * 0.004)));
  }` },
  // The ring of wall round it, seen from outside or from above. a: how much one sees into it (0: only its near side; else the ring's height as a part of its width); the wall's height, px; how light; half a gate's width, px. b: the gate's x from the middle, px.
  { kind: RING, name: 'ring', glsl: `
  vec3 ring() {
    float u = uSize.y / 1440.0, W = vBox.z, x = q.x, k = sat(1.0 - x * x / (W * W)), bow = sqrt(k) * W * vA.x, h = vA.y, near_ = W * vA.x - bow, far_ = W * vA.x + bow, tone = 0.0, a = 0.0, worn = (noise(vec2(x / u * 0.02, vHow.y)).r - 0.5) * 2.0 * u;
    if (vA.x > 0.0 && q.y > near_ && q.y < far_ + h * 0.8) { a = cov(far_ + h * 0.74 + worn - q.y) * cov(q.y - near_); tone = q.y > far_ ? vA.z * 1.25 : vA.z * 1.9 * (0.9 + 0.2 * noise(vec2(x / u * 0.004, q.y / u * 0.012)).r); }
    float d = min(near_ + h + worn - q.y, q.y - near_); d = min(d, W - abs(x)); float c = cov(d); tone = mix(tone, vA.z * (0.80 + 0.20 * smoothstep(-W, W, x)) + 0.10 * smoothstep(2.4 * u, 0.4 * u, near_ + h + worn - q.y), c); a = max(a, c); if (vA.x <= 0.0) a *= smoothstep(1.0, 0.72, abs(x) / W);
    if (vA.w > 0.0) { float g = abs(x - vB.x), top = near_ + h * 0.72 - g * g / vA.w * 0.35, open = smoothstep(1.0 * u, -1.0 * u, max(g - vA.w, q.y - top)) * step(near_, q.y); tone = mix(tone, 0.0, open); }
    return vec3(a * step(-1.0, q.y), tone, 0.0);
  }` },
  // The plain: flat to its edge, dust that lies in long streaks, and cracks that are wider the nearer they come. a: how light; how much it is cracked.
  { kind: FLOOR, name: 'floor_', glsl: `
  vec2 cracks(vec2 p) {
    // How far it is to the edge between the two nearest plates of dry earth, and which plate it is.
    vec2 i = floor(p), f = p - i; float a = 9.0, b = 9.0, who = 0.0;
    for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(float(x), float(y)), h = hash2(i + g); float d = length(g + 0.15 + 0.7 * h - f); if (d < a) { b = a; a = d; who = h.x; } else b = min(b, d); }
    return vec2(b - a, who);
  }
  vec3 floor_() {
    float u = uSize.y / 1440.0, X = q.x / u, down = (vBox.w - q.y) / u, d = vBox.w - q.y; if (d < -3.0) return vec3(0.0);
    float z = 1.0 / (down + 14.0); vec2 p = vec2((X - 420.0) * z * 5.0, 1900.0 * z); float n = noise(vec2(X * 0.0007 + vHow.y, log(down + 10.0) * 0.55)).r, m = noise(vec2(X * z * 1.4, p.y * 0.22)).g;
    vec2 c = cracks(p + (vec2(noise(p * 0.11).r, noise(p * 0.11 + 0.4).g) - 0.5) * 0.9); float wide = 0.05 + 0.05 * m, blur = 0.03 + 12.0 * z, crack = smoothstep(wide + blur, wide - blur * 0.5, c.x) * smoothstep(46.0, 130.0, down) * vA.y;
    return vec3(cov(d), clamp(vA.x * (1.0 + 0.55 * (n - 0.5) + 0.30 * (m - 0.5) + 0.12 * (c.y - 0.5) * smoothstep(40.0, 120.0, down)) * (1.0 - 0.52 * crack), 0.0, 0.76), 0.0);
  }` },
  // The road: straight, its edges ruled. a: where it ends (x from its foot's middle), half its width at the foot and at its end, px; how light.
  { kind: RULED, name: 'ruled', glsl: `
  vec3 ruled() {
    float t = sat(q.y / vBox.w), w = mix(vA.y, vA.z, t), x = (q.x - vA.x * t) / w, u = uSize.y / 1440.0, side = (1.0 - abs(x)) * w, z = vA.y / w;
    // Slabs, as they were laid: their joints are a breath, and only near by.
    float r = z * 4.6, row = floor(r), c = x * 1.5 + 0.5 * step(0.5, fract(row * 0.5)), fr = fwidth(r) + 0.01, fc = 1.6 * u / w * 1.5 + 0.01, joint = max(smoothstep(fr * 1.6, 0.0, min(fract(r), 1.0 - fract(r))), smoothstep(fc * 1.6, 0.0, min(fract(c), 1.0 - fract(c)))) * smoothstep(24.0 * u, 80.0 * u, w), g = hash(vec2(floor(c), row));
    return vec3(cov(side) * step(0.0, q.y) * smoothstep(1.0, 0.97, t), vA.w * (0.97 + 0.06 * g * smoothstep(24.0 * u, 80.0 * u, w) - 0.10 * joint), 0.0);
  }` },
  // A stone post by the road, square, its top cut aslant to both sides; from it a chain to the next one. a: half its width, px; how far to the next (0: none) and how much higher its top is, px; how light.
  { kind: BOLLARD, name: 'bollard', glsl: `
  vec3 bollard() {
    float w = vA.x, H = vBox.w, u = uSize.y / 1440.0, d = min(w * (1.0 + 0.10 * (1.0 - q.y / H)) - abs(q.x), H - q.y - max(abs(q.x) - w * 0.35, 0.0) * 0.8), tone = vA.w * (q.x > w * 0.3 ? 0.78 : 1.0);
    if (vA.y != 0.0) { float t = q.x / vA.y; if (t > 0.0 && t < 1.0) { float y = H * 0.78 + vA.z * t - 4.0 * H * 0.24 * t * (1.0 - t), size = max(w * mix(0.16, 0.16 * (1.0 + vA.z / H), t), 0.7 * u); d = max(d, size - abs(q.y - y)); } }
    return vec3(cov(d) * step(-2.0, q.y), tone, 0.0);
  }` },
  // Water that falls in one white line over a step of rock. a: half its width, px; how light.
  { kind: FALL, name: 'fall', glsl: `
  vec3 fall() {
    float t = q.y / vBox.w, u = uSize.y / 1440.0, w = vA.x * (1.0 + 0.9 * (1.0 - t) * (1.0 - t)), x = q.x / w, n = noise(vec2(x * 0.16 + vHow.y, q.y / u * 0.0012)).r, m = noise(vec2(x * 0.46, q.y / u * 0.0030 + vHow.y)).g;
    float a = smoothstep(1.0, 0.35, abs(x) + (n - 0.5) * 0.7) * (0.50 + 0.6 * m) * smoothstep(1.02, 0.97, t) * smoothstep(-0.02, 0.10, t); return vec3(a * 0.62, vA.y * (0.7 + 0.5 * n), 0.0);
  }` },
];

const flat = (base: number, air: number, low: number, pool: number, soft: number): Depth => ({ base, rise: 0, air, low, pool, soft, phase: [0, 0, 0] });
/** The plain, from its far edge to one's feet: the nearer the less air. */
function plain(o: Drawn, base: number, air: number, light: number, cracked: number): void {
  o.put({ ...flat(base, air, 0.10, 1430 - base, 1.6), base: 1430 }, o.wide / 2, 1440, { kind: FLOOR, half: o.wide / 2 + 10, tall: 1440 - base, seed: 0.3, a: [light, cracked, 0, 0] });
}
const stone = (o: Drawn, d: Depth, X: number, y: number, half: number, tall: number, light = 0.15): void => o.put(d, X, y, { kind: STONE, half, tall, seed: (X * 0.137) % 1, a: [light, 0, 0, 0] });
/** The tower with its ring, its foot at (X, y); `k` how large (1: 430 px high), `into` how much one sees into the ring. */
function tower(o: Drawn, d: Depth, X: number, y: number, k: number, into = 0, gate = 0, mirror = false): void {
  const { u } = o, wide = 560 * k, high = 30 * k, more = mirror ? { mirror: 'below' as const, soft: 3 * u } : {};
  const black = (): void => o.put({ ...d, base: y }, X, y - wide * into, { kind: ORTHANC, half: 34 * k, tall: 430 * k, seed: 0.5, a: [24 * k * u, 0.12, mirror ? 0 : 0.9, 0], ...more });
  const ring = (): void => o.put({ ...d, base: y, pool: 60 * k }, X, y, { kind: RING, half: wide, tall: high + wide * into * 2 + 8, seed: 0.3, a: [into, high * u, 0.17, gate ? 19 * k * u : 0], b: [gate * k * u, 0, 0, 0], ...more });
  // (From outside its wall stands before its foot; from above it stands on the ring's floor.)
  if (into > 0) ring(), black(); else black(), ring();
}
const NEAR: Depth = { base: 1428, rise: 10, waves: 1.0, air: 0.04, low: 0.10, pool: 60, soft: 0.8, phase: [2.0, 3.0, 4.4], rough: 8 };

/** 0: the cracked plain, and far out the tower in its ring; 1: the great dead tree, alone in the flatness. */
function open(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H);
  o.hill({ base: 1184, rise: 14, waves: 0.6, air: 0.86, low: 0.97, pool: 50, soft: 6, phase: [1, 2, 0.5] });
  if (seat === 0) {
    tower(o, flat(1206, 0.46, 0.92, 170, 1.7), 392, 1206, 0.86);
    plain(o, 1200, 0.72, 0.36, 1);
    const n = (y: number): Depth => { const t = (y - 1200) / 230; return flat(y, 0.60 - 0.5 * t, 0.66 - 0.5 * t, 30, 1.2); };
    for (const [X, y, half, tall] of [[640, 1262, 22, 13], [598, 1268, 10, 6], [236, 1296, 34, 20], [930, 1320, 60, 40], [1004, 1330, 24, 13], [1420, 1290, 44, 26]] as const) stone(o, n(y), X, y, half, tall);
  } else {
    plain(o, 1206, 0.72, 0.36, 1);
    const d = flat(1352, 0.44, 0.40, 160, 1);
    dead(o, d, LIMB, 410, 1366, 450, 0.41, { form: 0, light: 0.17, thick: 0.040 });
    stone(o, d, 442, 1366, 34, 13, 0.10), stone(o, d, 352, 1368, 40, 15, 0.10), stone(o, flat(1290, 0.3, 0.4, 30, 1.1), 780, 1290, 30, 17), stone(o, flat(1330, 0.2, 0.3, 30, 1), 1190, 1332, 52, 30);
  }
  o.hill(NEAR);
  return { things: o.things };
}

/** The road, ruled, to the gate in the ring; posts with chains along it; and right over the gate the tower. */
function road(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o, end = 1212, X1 = 396, X0 = 520;
  o.hill({ base: 1184, rise: 14, waves: 0.6, air: 0.86, low: 0.97, pool: 50, soft: 6, phase: [1, 2, 0.5] });
  tower(o, flat(end, 0.38, 0.70, 200, 1.5), X1, end, 1.16, 0, 0.001);
  plain(o, 1206, 0.66, 0.34, 0.7);
  const s: Depth = { ...flat(1430, 0.62, 0.08, 218, 1.1) };
  o.put(s, X0, 1440, { kind: RULED, half: 260, tall: 1440 - end, seed: 0.3, a: [(X0 - X1) * u, 122 * u, 9 * u, 0.43] });
  // The posts: how far along each stands follows from how far off it is, so that they are as far from each other as posts are.
  const at = (z: number): [number, number, number] => { const k = 1 / z, t = (1 - k) / (1 - 9 / 122); return [X0 + (X1 - X0) * t, 1440 - (1440 - end) * t, k]; };
  for (const side of [-1, 1]) for (let i = 7; i >= 0; i--) {
    if ((side < 0 && i === 3) || (side > 0 && i === 5)) continue;
    const [X, y, k] = at(1.22 + 1.15 * i), [XX, yy, kk] = at(1.22 + 1.15 * (i + 1)), out = 156, x = X - side * out * k, xx = XX - side * out * kk, air = Math.min(0.72, 0.10 + 0.13 * i), chain = !((side < 0 && i === 2) || (side > 0 && (i === 4 || i === 0))) && i < 7;
    // (The chain is drawn to the right only: so each hangs from the one that stands more to the left.)
    const [a, b, ka, kb] = x > xx ? [[x, y], [xx, yy], k, kk] : [[xx, yy], [x, y], kk, k], tall = 84;
    o.put(flat(y, air, Math.min(0.9, air + 0.10), 40 * k, 1), x, y, { kind: BOLLARD, half: 13 * k, tall: tall * k, seed: 0.5, a: [11 * k * u, 0, 0, 0.20] });
    if (chain) o.put(flat(y, air, Math.min(0.9, air + 0.10), 40 * k, 1), a![0]!, a![1]!, { kind: BOLLARD, half: Math.max(13 * ka, a![0]! - b![0]!), tall: tall * ka, seed: 0.5, a: [11 * ka * u, (a![0]! - b![0]!) * u, (a![1]! - b![1]! + tall * 0.78 * (kb - ka)) * u, 0.20] });
  }
  o.hill(NEAR);
  return { things: o.things };
}

/** From the height over the valley: far below the whole ring, like a coin on a floor, the tower in its middle and the road out of it. */
function heights(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o;
  o.hill({ base: 1066, rise: 20, waves: 0.6, air: 0.88, low: 0.97, pool: 60, soft: 7, phase: [1, 2, 0.5] });
  plain(o, 1080, 0.80, 0.32, 0.25);
  o.put(flat(1430, 0.70, 0.40, 240, 1.4), 800, 1440, { kind: RULED, half: 400, tall: 1440 - 1288, seed: 0.3, a: [390 * u, 46 * u, 9 * u, 0.42] });
  tower(o, flat(1290, 0.42, 0.68, 170, 1.4), 410, 1290, 0.62, 0.16, 0.001);
  // One's own edge: black rock in teeth, basalt, on both sides.
  const side = (d: Depth, X: number, y: number, half: number, tall: number, seed: number, way: number, light: number): void => o.put(d, X, y, { kind: BLUFF, half, tall, seed, a: [way, light, 0, 0], b: [0, 0, 0, u] });
  side(flat(1440, 0.30, 0.52, 200, 1.4), 1260, 1450, 700, 330, 0.22, 1, 0.20), side(flat(1440, 0.17, 0.32, 200, 1.1), 1440, 1450, 720, 440, 0.71, 1, 0.16), side(flat(1440, 0.20, 0.36, 160, 1.1), -120, 1450, 420, 250, 0.4, -1, 0.16);
  o.hill({ ...NEAR, rough: 22 });
  return { things: o.things };
}

/** A small lake under the wall of rock, one white fall into it; far out over the land the tower. */
function water(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o, y = SHORE * 1440;
  o.hill({ base: y - 20, rise: 14, waves: 0.6, air: 0.86, low: 0.97, pool: 50, soft: 6, phase: [1, 2, 0.5] });
  tower(o, flat(y, 0.60, 0.93, 130, 2), 560, y + 1, 0.50);
  o.things.push({ kind: WATER, x: W / 2, y: H, half: W / 2 + 20, tall: H * (1 - SHORE), seed: 0, soft: 1.6, air: 0.96, low: 0.12, foot: H, pool: 1 });
  tower(o, flat(y, 0.5, 0.6, 60, 3), 560, y + 1, 0.42, 0, 0, true);
  const shore = (d: Depth, X: number, at: number, half: number, tall: number): void => { for (const mirror of [true, false]) o.put(d, X, at, { kind: STONE, half, tall, seed: 0.3, a: [0.16, 0, 0, 0], ...(mirror ? { mirror: 'below' as const } : {}) }); };
  shore(flat(y + 4, 0.52, 0.8, 30, 1.6), 900, y + 5, 900, 17);
  const wall = (d: Depth, X: number, at: number, half: number, tall: number, seed: number): void => { for (const mirror of [true, false]) o.put(d, X, at, { kind: BLUFF, half, tall: mirror ? tall * 0.55 : tall, seed, a: [-1, 0.19, 0, 0], b: [0, 0, 0, u], ...(mirror ? { mirror: 'below' as const, soft: 12 * u } : {}) }); };
  wall(flat(y + 10, 0.36, 0.66, 170, 1.5), 60, y + 12, 420, 370, 0.4);
  o.put(flat(y + 14, 0.20, 0.50, 60, 1.2), 158, y + 16, { kind: FALL, half: 30, tall: 292, seed: 0.3, a: [11 * u, 0.76, 0, 0] });
  wall(flat(y + 26, 0.22, 0.46, 170, 1.2), -90, y + 30, 330, 300, 0.8);
  for (const [X, dy, half, tall] of [[290, 34, 38, 24], [336, 40, 18, 10], [196, 58, 46, 32], [840, 80, 56, 26], [910, 92, 22, 11]] as const) for (const mirror of [true, false]) o.put(flat(y + dy, 0.16, 0.24, 30, 1), X, y + dy, { kind: STONE, half, tall, seed: (X * 0.137) % 1, a: [0.14, 0, 0, 0], mirror });
  o.hill({ ...NEAR, base: 1432 });
  return { things: o.things };
}

type Three = [number, number, number];
/** Old brass: dust in the air, and nothing that grows. */
const DUST = { tint: [1.40, 1.18, 0.78] as Three, near: [1.95, 1.60, 0.98] as Three, haze: 0.90, sway: 0, lamps: 0.9, lamp: [0.80, 0.92, 0.72] as Three, snow: 0.5, night: [0.85, 0.3] as const, top: 0.46, from: 0.50, nightly: 0.44, to: 0.82 };
const over = (X: number) => (W: number, H: number): [number, number][] => [[W - (X * H) / 1440, W]];

export const isengard: Zone = {
  id: 'isengard',
  shapes: SHAPES,
  scenes: {
    open: { ...DUST, make: open, seats: 2, above: over(720), best: [392, 400], say: 'a cracked plain and far out the tower in its ring; the great dead tree, alone in the flatness' },
    road: { ...DUST, make: road, above: over(700), best: [420], say: 'the straight road to the gate, posts with chains along it, the tower right over it' },
    heights: { ...DUST, make: heights, above: over(1700), top: 0.42, best: [410], from: 0.48, nightly: 0.42, to: 0.76, say: 'the whole ring far below, the tower in its middle' },
    water: { ...DUST, make: water, above: over(700), best: [400], to: 0.79, haze: 0.92, tint: [1.12, 1.14, 0.96], near: [1.40, 1.42, 1.14], water: true, say: 'a small lake under the wall of rock, one fall into it, and the tower far out' },
  },
};
