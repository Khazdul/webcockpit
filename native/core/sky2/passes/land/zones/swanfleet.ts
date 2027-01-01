// The Swanfleet, where the Glanduin loses itself in a delta before it meets the Hoarwell: a flat wide land all silver and reeds, a river in long loops, swans; and Tharbad on the Greyflood,
// a city of thieves in crooked houses that go straight down into the water, half of it drowned.

import { sst } from '../../../../../../src/weather/worker/env';
import { HOUSE, type Shape, WATER } from '../draw';
import { grass } from '../places';
import { type Depth, Drawn, type Hearth, type Made, SHORE, dice } from '../scenes';
import { manse } from './manse';
import { sedge } from './marsh';
import { scrub } from './ruin';
import { lea, turf } from './turf';
import { pine } from './windblown';
import type { Zone } from './zone';

const TURF = 32, SEDGE = 33, SCRUB = 34, PINE = 35, LOOPS = 36, SWAN = 37, ROOTS = 38, PLUME = 39, POOL = 40, PIERS = 41, CAUSEWAY = 42, MANSE = 43;
const SHAPES: readonly Shape[] = [
  turf(TURF), sedge(SEDGE), scrub(SCRUB), pine(PINE), manse(MANSE),
  // A river that comes in long loops from the edge of the sight, over land as flat as a table. a: how far it swings at one's feet, px; half its width there, px; where in a loop it begins; its tone (below 0: what is
  // drawn is the land about it, of that tone). b: how many loops, how far the second arm is from the first (part of the swing; 0: none), x of the far end from the foot's middle, px; 1: it is real water, laid as an image is (its quad from the far end downwards, `mirror`).
  { kind: LOOPS, name: 'loops', glsl: `
  float arm_(float t, float n) { return vA.x * pow(t, 0.72) * (0.78 * sin(vB.x * log(t) + vA.z + n) + 0.22 * sin(vB.x * 2.3 * log(t) + vA.z * 1.7)) + vB.z * (1.0 - t); }
  float reach_(float t, float n, float w) { float c = arm_(t, n), e = (arm_(t * 1.04, n) - arm_(t * 0.96, n)) / (0.08 * t * vBox.w) ; return w - abs(q.x - c) / sqrt(1.0 + 0.09 * e * e) ; }
  vec3 loops() {
    float t = vB.w > 0.5 ? q.y / vBox.w : 1.0 - q.y / vBox.w; if (t < 0.012 || t > 1.0) return vec3(0.0); float w = vA.y * t * (0.86 + 0.5 * noise(vec2(log(t) * 0.21, vHow.y)).r), d = reach_(t, 0.0, w), soft = 0.8 + 0.05 * w;
    if (vB.y > 0.0) d = max(d, reach_(t, vB.y, w * 0.55));
    float a = smoothstep(-soft, soft, d + (noise(vec2(q.x / uSize.y * 1.7, t * 4.0)).g - 0.5) * w * 0.20), far = smoothstep(0.012, 0.05, t);
    if (vA.w < 0.0) return vec3((1.0 - a) * far, -vA.w * (0.70 + 0.60 * noise(vec2(q.x / uSize.y / (0.25 + t) * 0.13, log(t) * 0.9 + vHow.y)).g) * (1.0 - 0.45 * smoothstep(w * 0.22 + 3.0, 0.0, -d)), 0.0);
    if (vB.w > 0.5) return vec3(a * far * 0.97 / (0.95 * (1.0 - 0.35 * t)), 0.0, 0.0);
    return vec3(a * far * 0.94, vA.w * (0.86 + 0.14 * smoothstep(0.0, w * 0.5, d)), 0.0);
  }` },
  // A swan on the water; it looks to the left. a: its tone, how far its wings are lifted.
  { kind: SWAN, name: 'swan', glsl: `
  float bow_(vec2 p, vec2 a, vec2 b, float w0, float w1) { vec2 v = b - a; p -= a; float t = sat(dot(p, v) / dot(v, v)); return mix(w0, w1, t) - length(p - v * t); }
  vec3 swan() {
    vec2 p = q / vBox.w; float hull = min((1.0 - length((p - vec2(0.16, 0.13)) / vec2(0.55, 0.20))) * 0.20, p.y);
    vec2 g = p - vec2(0.24, 0.27 + 0.05 * vA.y); float c = 0.955, s = 0.296; g = vec2(g.x * c + g.y * s, g.y * c - g.x * s); float wing = (1.0 - length(g / vec2(0.44, 0.15 + 0.08 * vA.y))) * 0.17, tail = bow_(p, vec2(0.50, 0.20), vec2(0.78, 0.35), 0.075, 0.004);
    float neck = max(max(bow_(p, vec2(-0.24, 0.16), vec2(-0.36, 0.34), 0.092, 0.062), bow_(p, vec2(-0.36, 0.34), vec2(-0.345, 0.55), 0.062, 0.046)), max(bow_(p, vec2(-0.345, 0.55), vec2(-0.27, 0.74), 0.046, 0.041), bow_(p, vec2(-0.27, 0.74), vec2(-0.315, 0.90), 0.041, 0.044)));
    float head = max(bow_(p, vec2(-0.315, 0.90), vec2(-0.40, 0.895), 0.056, 0.046), 0.0 + bow_(p, vec2(-0.40, 0.89), vec2(-0.54, 0.83), 0.034, 0.014)), d = max(max(hull, max(wing, tail)), max(neck, head));
    float bill = smoothstep(-0.44, -0.47, p.x) * step(0.7, p.y), fold = smoothstep(0.0, 0.02, wing) * smoothstep(0.05, 0.02, wing);
    return vec3(cov(d * vBox.w), vA.x * (1.0 - 0.10 * fold) * (1.0 - 0.75 * bill), 0.0);
  }` },
  // The roots of a tree whose ground is gone: they come together where its trunk begins, over open water. a: half the trunk's width, px; its tone.
  { kind: ROOTS, name: 'roots', glsl: `
  vec3 roots() {
    float H = vBox.w, W = vBox.z, s = vHow.y, y = q.y / H, d = -99.0; if (y > 1.0) return vec3(0.0);
    for (int i = 0; i < 8; i++) {
      float n = float(i); vec2 h = hash2(vec2(n + 3.0, s * 41.0)); float at = (n - 3.5) / 3.5, to = W * (at * 0.86 + 0.14 * (h.x - 0.5)), top = 0.66 + 0.34 * h.y, yy = min(y / top, 1.0), x = to * (1.0 - pow(yy, 1.5 + h.y)) + vA.x * 0.7 * at + (noise(vec2(y * 0.35, s + n * 0.17)).r - 0.5) * H * 0.16 * (1.0 - yy);
      float slope = abs(to) * 2.0 * yy / H; d = max(d, (vA.x * mix(0.13, 0.42, yy * yy) * (0.7 + 0.6 * h.x) - abs(q.x - x)) / sqrt(1.0 + slope * slope));
    }
    d = max(d, min(vA.x * (1.0 - 0.35 * smoothstep(0.75, 1.0, y)) - abs(q.x) - (1.0 - y) * H * 1.3, (1.0 - y) * H + vA.x * 0.4)); return vec3(cov(d), vA.y, 0.0);
  }` },
  // Reed grass with its plume, which hangs to the lee. a: how far it leans, px; its stalk's width, px; its tone.
  { kind: PLUME, name: 'plume', glsl: `
  vec3 plume() {
    float H = vBox.w, t = q.y / H, way = sign(vA.x), x = q.x - vA.x * t * t, d = vA.y * 0.5 * (1.0 - 0.6 * t) - abs(x), k = (t - 0.60) / 0.39, a = cov(min(d, H * 0.97 - q.y)) * smoothstep(0.0, 0.10, t), tone = vA.z * 0.5;
    // (Its hairs hang from the stalk to the lee, the lowest the longest.)
    if (k > 0.0 && k < 1.0) { float side = x * way, wide = H * 0.085 * pow(1.0 - k, 0.7) * smoothstep(0.0, 0.16, k), hair = noise(vec2(side / H * 1.3 + vHow.y, (q.y + side * 1.5) / H * 1.9)).g, b = smoothstep(-0.02 * H, 0.004 * H, side) * smoothstep(wide * 1.15, wide * 0.15, side + (hair - 0.5) * wide * 1.3) * 0.92; tone = mix(tone, vA.z * (0.85 + 0.3 * hair), b); a = max(a, b); }
    return vec3(a, tone, 0.0);
  }` },
  // A still pool lying in the grass, its edge uneven. a: its tone.
  { kind: POOL, name: 'pool_', glsl: `
  vec3 pool_() {
    vec2 p = vec2(q.x / vBox.z, q.y / vBox.w * 2.0 - 1.0); float s = vHow.y, e = 0.80 + 0.14 * sin(p.x * 3.1 + s * 40.0) * sign(p.y) + 0.30 * (noise(vec2(p.x * 0.11 + s, 0.3 + 0.2 * step(0.0, p.y))).r - 0.5), d = e - length(p);
    return vec3(smoothstep(0.0, 0.05, d) * 0.96, vA.x, 0.0);
  }` },
  // Old stone along or over water, one tone: a bridge, a causeway with holes for the floods, a quay. a: how many arches, how high they are (part of its height), how much of a bay is open, its tone. b: broken from here
  // to here (x from its middle, px), how far its back rises to the middle, px; how rough its top is.
  { kind: PIERS, name: 'piers', glsl: `
  vec3 piers() {
    float H = vBox.w, W = vBox.z, s = vHow.y, u = uSize.y / 1440.0, k = q.x / W, top = H - vB.z * k * k - vB.w * (0.5 + 0.5 * noise(vec2(q.x / u * 0.0016, s)).r) * step(0.01, vB.w), d = min(W - abs(q.x), top - q.y);
    if (vA.x > 0.0) { float bay = 2.0 * W / vA.x, x = (fract(q.x / bay + 0.5 * mod(vA.x + 1.0, 2.0) + 0.5) - 0.5) * bay, r = bay * 0.5 * vA.z, h = (H - vB.z * k * k) * vA.y; d = min(d, (length(vec2(x / r, max(q.y, 0.0) / h)) - 1.0) * min(r, h)); }
    if (vB.y > vB.x) { float step_ = H * 0.10, n = hash(vec2(floor(q.y / step_), s)) - 0.5, m = 0.5 * (vB.x + vB.y), g = 0.5 * (vB.y - vB.x) * (0.80 + 0.26 * q.y / H) + n * step_ * 1.1; d = min(d, abs(q.x - m) - g); }
    return vec3(cov(d), vA.w * (0.82 + 0.36 * noise(q / u * 0.0012 + s).r) + 0.10 * smoothstep(5.0 * u, 0.0, top - q.y) * step(0.0, top - q.y), 0.0);
  }` },
  // A road on a bank of its own over flat wet land: from the left near us it bends away to the right; one sees its pale top, and its stone side with holes where the floods go through. a: tone of its top, of its side; where
  // it ends to the right of its middle, px.
  { kind: CAUSEWAY, name: 'causeway', glsl: `
  vec3 causeway() {
    // Along the way: k = 0 far, 1 at the left edge; where it is, how broad it looks, how high it stands.
    float H = vBox.w, x = vA.z - q.x, k = x / (vBox.z + vA.z); if (k < 0.0) return vec3(0.0); float mid = H * (0.985 - 0.60 * pow(k, 0.42)), wide = H * (0.012 + 0.24 * k), high = H * (0.02 + 0.22 * k), top = mid + wide * 0.5, brow = mid - wide * 0.5, foot = brow - high;
    float d = min(top - q.y, q.y - foot), a = cov(d) * smoothstep(0.0, 0.01, k), side = smoothstep(0.8, -0.8, q.y - brow), v = log(k + 0.02) * 3.6, n = floor(v), f = (fract(v) - 0.5) * 2.0, hole = side * smoothstep(1.0, 0.86, length(vec2(f / 0.34, max(q.y - foot, 0.0) / (high * 0.62)))) * step(0.12, k);
    float rut = smoothstep(0.10, 0.0, abs(abs((q.y - mid) / wide) - 0.22)) * (1.0 - side); return vec3(a, mix(vA.x * (1.0 - 0.18 * rut), vA.y, side) * (0.88 + 0.24 * noise(q / uSize.y * 1.2).r) * (1.0 - 0.8 * hole), 0.0);
  }` },
];
const NEAR: Depth = { base: 1420, rise: 18, waves: 1.0, air: 0.04, low: 0.10, pool: 80, soft: 0.8, phase: [2.0, 3.0, 4.4] };
const flat = (y: number, air: number, low = air + 0.12, pool = 90): Depth => ({ base: y, rise: 0, air, low, pool, soft: 0.8 + air * 1.2, phase: [0, 0, 0] });
const clump = (o: Drawn, d: Depth, X: number, y: number, half: number, tall: number, ground = 0, tone = 0.30): void => o.put(d, X, y, { kind: SEDGE, half, tall, seed: (X * 0.173) % 1, a: [ground, tone, Math.max(1.6, tall * 0.045) * o.u, 0] });
const bush = (o: Drawn, d: Depth, X: number, y: number, half: number, tall: number, tone = 0.12): void => o.put(d, X, y, { kind: SCRUB, half, tall, seed: (X * 0.173) % 1, a: [tone, 0, 0, 0] });
const sheet = (o: Drawn, W: number, H: number, low = 0.12): void => void o.things.push({ kind: WATER, x: W / 2, y: H, half: W / 2 + 20, tall: H * (1 - SHORE), seed: 0, soft: 1.6, air: 0.98, low, foot: H, pool: 1 });
/** Swans, the first the nearest; each with its image. */
const swan = (o: Drawn, X: number, y: number, tall: number, air: number, lift = 0, image = true): void => {
  for (const m of image ? [true, false] : [false]) o.put(flat(y, air, air + 0.04, 20), X, y, { kind: SWAN, half: tall * 0.86, tall, seed: 0.5, a: [0.98, lift, 0, 0], mirror: m, ...(m ? { soft: 1.8 * o.u } : {}) });
};
/** One of Tharbad's houses: high, narrow, out of plumb. */
function crooked(o: Drawn, d: Depth, X: number, y: number, w: number, h: number, r: () => number, lit: number, hearths?: Hearth[]): void {
  const { u } = o, roof = w * (0.62 + 0.5 * r()), lean = (r() - 0.5) * 0.07, gable = r() < 0.7, cx = (r() < 0.5 ? -1 : 1) * w * (0.2 + 0.12 * r()), top = h + roof * 0.95, seed = 0.1 + 0.8 * r(), chimney = r() < 0.6;
  o.put(d, X, y, { kind: MANSE, half: w * 0.62, tall: h + roof + w * 0.12, seed, a: [w * u, h * u, roof * (gable ? 1 : 0.8) * u, gable ? 1 : 0], b: [cx * u, chimney ? w * 0.045 * u : 0, top * u, lit], more: [lean, 0.55, 0, 0] });
  if (hearths && chimney && w > 70) hearths.push({ x: o.W - X * u + cx * u + lean * top * u, y: (y - top) * u, size: w * u, air: d.air, seed });
}

/** 0: a loop of the river among reed beds, and swans; 1: old pines on their bare roots over the pools; 2: the drowned half of Tharbad and its broken bridge. */
function water(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o, at = SHORE * 1440;
  o.hill({ base: at - 10, rise: 26, waves: 0.8, air: 0.84, low: 0.96, pool: 60, soft: 2.8, phase: [1.0 + seat, 1.2, 0.2] });
  if (seat === 0) {
    for (const [X, half, tall] of [[140, 190, 22], [560, 240, 18], [1050, 260, 24], [1500, 200, 20]] as const) clump(o, flat(at + 2, 0.62, 0.80, 30), X, at + 4, half, tall, 0.3);
    sheet(o, W, H, 0.20);
    o.put({ ...flat(1440, 0.62, 0.14, 300), soft: 1.0 }, 470, 1452, { kind: LOOPS, half: 1500, tall: 1452 - at - 2, seed: 0.3, foot: 1440 * u, pool: 300 * u, a: [620 * u, 470 * u, 1.1, -0.40], b: [3.4, 0.9, 40 * u, 0] });
    for (const [X, y, half, tall, air] of [[96, 1176, 170, 44, 0.34], [700, 1164, 150, 34, 0.40], [980, 1196, 210, 58, 0.28], [1400, 1190, 200, 54, 0.30], [20, 1300, 170, 96, 0.13], [1150, 1330, 230, 110, 0.10]] as const) clump(o, flat(y, air, air + 0.10, 40), X, y, half, tall);
    swan(o, 372, 1262, 62, 0.20), swan(o, 482, 1236, 44, 0.28, 0.8), swan(o, 610, 1196, 24, 0.40);
  } else if (seat === 1) {
    for (const [X, half, tall] of [[140, 200, 34], [560, 220, 26], [900, 220, 38], [1400, 260, 34]] as const) clump(o, flat(at + 2, 0.60, 0.80, 40), X, at + 4, half, tall, 0.3);
    for (const [X, tall, s, way] of [[700, 150, 0.2, 1], [980, 190, 0.6, -1], [80, 170, 0.8, -1]] as const) o.put(flat(at, 0.62, 0.78, 60), X, at + 2, { kind: PINE, half: tall * 0.56, tall, seed: s, a: [way, tall * 0.03 * u, 0.13, 0] });
    sheet(o, W, H, 0.10);
    const tree = (X: number, y: number, root: number, tall: number, w: number, s: number, way: number, air: number): void => {
      for (const m of [true, false]) {
if (!m) o.put(flat(y, air, air + 0.10, 60), X, y - root * 0.80, { kind: PINE, half: tall * 0.56, tall, seed: s, a: [way, w * u, 0.12, 0] });
        o.put(flat(y, air, air + 0.10, 60), X + way * tall * 0.56 * 0.30, y + 4, { kind: ROOTS, half: root * 1.15, tall: root, seed: s, a: [w * 1.12 * u, 0.11, 0, 0], mirror: m, ...(m ? { soft: 1.8 * u } : {}) });
      }
    };
    tree(860, at + 34, 54, 250, 9, 0.44, -1, 0.34), tree(350, at + 86, 104, 400, 17, 0.31, 1, 0.12);
    for (const [X, y, half, tall, air] of [[600, at + 26, 90, 38, 0.34], [1080, at + 60, 170, 70, 0.22], [120, at + 130, 130, 84, 0.10], [1300, at + 190, 240, 120, 0.08]] as const) clump(o, flat(y, air, air + 0.10, 40), X, y, half, tall, 0.12);
  } else {
    const r = dice(4021);
    for (const [X, w, h] of [[60, 60, 70], [130, 50, 100], [190, 66, 78], [800, 56, 84], [860, 64, 66], [1180, 60, 90], [1250, 70, 70], [1420, 60, 84]] as const) crooked(o, flat(at, 0.62, 0.80, 80), X, at + 6, w, h, r, 0.1);
    sheet(o, W, H, 0.10);
    for (const m of [true, false]) o.put(flat(at + 44, 0.26, 0.40, 90), 738, at + 44, { kind: PIERS, half: 800, tall: 132, seed: 0.3, a: [9, 0.70, 0.76, 0.14], b: [312 * u, 566 * u, 34 * u, 5 * u], mirror: m, ...(m ? { soft: 2.0 * u } : {}) });
    // Roofs to the eaves in it, a gable that still stands.
    const drowned = (X: number, y: number, w: number, h: number, roof: number, air: number, lean: number, g: number): void => { for (const m of [true, false]) o.put(flat(y, air, air + 0.08, 50), X, y, { kind: HOUSE, half: w * 0.66, tall: h + roof + 14, seed: (X * 0.137) % 1, a: [w * u, h * u, roof * u, g * u], b: [w * 0.76 * u, w * 0.045 * u, (h + roof + 10) * u, 1], more: [lean, 0, 0, 0], mirror: m, ...(m ? { soft: 1.8 * u } : {}) }); };
    drowned(330, at + 100, 190, 14, 74, 0.13, 0.05, -20), drowned(690, at + 86, 120, 22, 64, 0.17, -0.06, 50), drowned(1010, at + 130, 210, 10, 84, 0.10, -0.04, -26);
  }
  return { things: o.things };
}

/** 0: a sea of tall reed grass with its plumes to the lee; 1: the wet meadow, tussocks standing in still pools. */
function open(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o, r = dice(4041 + seat);
  o.hill({ base: 1160, rise: 20, waves: 0.8, air: 0.80, low: 0.96, pool: 70, soft: 2.7, phase: [2.4 + seat, 1.2, 0.2] });
  if (seat === 0) {
    // (Field behind field of it, each a softer line.)
    lea(o, { base: 1214, rise: 14, waves: 0.8, air: 0.60, low: 0.88, pool: 60, soft: 2.2, phase: [0.8, 3.0, 2.0] }, TURF, 0.44);
    const row = (y: number, air: number, step: number, tall: number, w: number, keep: (X: number) => number): void => {
      for (let X = -20; X < o.wide * 0.8; X += step * (0.2 + 1.6 * r())) { const h = tall * (0.52 + 0.48 * r()), lean = -h * (0.12 + 0.20 * r()); if (r() < keep(X)) o.put(flat(y, air, air + 0.10, 60), X, y + 6, { kind: PLUME, half: Math.abs(lean) + h * 0.14, tall: h, seed: r(), a: [lean * u, w * u, 0.60, 0] }); }
    };
    for (const [y, air, step, tall, w] of [[1276, 0.46, 7, 56, 1.3], [1326, 0.30, 11, 96, 1.7], [1380, 0.17, 19, 150, 2.2]] as const) {
      row(y, air, step, tall, w, (X) => 0.55 + 0.45 * Math.sin(X * 0.0061 + y));
      for (let X = -40; X < o.wide * 0.8; X += tall * (1.1 + 0.8 * r())) clump(o, flat(y, air, air + 0.10, 60), X, y + 10, tall * 1.1, tall * (0.42 + 0.2 * r()), 0, 0.40);
      lea(o, { base: y, rise: 6, waves: 0.8, air, low: air + 0.12, pool: 60, soft: 1.2, phase: [y, 1.7, 0.8] }, TURF, 0.34);
    }
    row(1430, 0.07, 26, 250, 3.0, (X) => 0.25 * sst(200, 0, X) + 0.62 * sst(470, 800, X)), grass(o, 4043, 70, () => 1);
  } else {
    lea(o, { base: 1212, rise: 12, waves: 0.8, air: 0.52, low: 0.80, pool: 60, soft: 1.8, phase: [0.8, 3.0, 2.0] }, TURF, 0.36);
    for (const [X, y, half, tall] of [[470, 1268, 250, 26], [1010, 1256, 230, 18], [60, 1300, 190, 32], [360, 1352, 300, 52], [980, 1336, 300, 50], [1420, 1300, 230, 34]] as const) o.put(flat(y, 0.62, 0.50, 40), X, y, { kind: POOL, half, tall, seed: (X * 0.31) % 1, a: [0.98, 0, 0, 0] });
    // Round them the sedge in tufts, each by itself, by the edges.
    for (const [X, y, tall, air] of [[640, 1250, 36, 0.42], [262, 1262, 34, 0.42], [820, 1258, 40, 0.38], [1190, 1260, 40, 0.38], [560, 1318, 74, 0.25], [150, 1320, 84, 0.22], [720, 1346, 92, 0.18], [1240, 1330, 80, 0.22], [40, 1396, 130, 0.09], [600, 1400, 118, 0.08], [1090, 1404, 140, 0.08]] as const) for (const [dx, k] of [[-0.55, 0.7], [0.5, 0.8], [0, 1]] as const) clump(o, flat(y, air, air + 0.10, 30), X + dx * tall, y + 4 * k, tall * 0.62 * k, tall * k, 0, 0.44);
    swan(o, 392, 1336, 46, 0.18, 0, false);
  }
  lea(o, { ...NEAR, base: 1428, rise: 8 }, TURF, 0.20);
  return { things: o.things };
}

/** The South Road on its causeway over the wet, with holes for the floods, to the gate of Tharbad. */
function road(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o, r = dice(4061);
  o.hill({ base: 1164, rise: 20, waves: 0.8, air: 0.80, low: 0.96, pool: 70, soft: 2.7, phase: [4.2, 1.2, 3.0] });
  const c = flat(1224, 0.44, 0.60, 80);
  for (const [X, w, h] of [[232, 36, 58], [262, 30, 84], [292, 38, 62], [196, 34, 76], [160, 40, 54], [120, 34, 66], [80, 38, 50], [40, 34, 72]] as const) crooked(o, { ...c, air: 0.48 }, X, 1216, w, h, r, 0.15);
  o.put(c, 170, 1222, { kind: PIERS, half: 200, tall: 40, seed: 0.7, a: [0, 0, 0, 0.16], b: [0, 0, 0, 4 * u] }), o.put(c, 352, 1222, { kind: PIERS, half: 24, tall: 92, seed: 0.2, a: [1, 0.44, 0.46, 0.16], b: [0, 0, 0, 0] });
  lea(o, { base: 1222, rise: 5, waves: 0.8, air: 0.46, low: 0.62, pool: 60, soft: 1.6, phase: [0.8, 3.0, 2.0] }, TURF, 0.40);
  // It comes from the left near us, and bends away to the gate.
  o.put({ ...flat(1390, 0.36, 0.12, 170) }, 560, 1392, { kind: CAUSEWAY, half: 1120, tall: 176, seed: 0.4, foot: 1390 * u, pool: 170 * u, a: [0.60, 0.16, 208 * u, 0] });
  for (const [X, y, half, tall, air] of [[70, 1290, 120, 50, 0.26], [230, 1346, 150, 74, 0.14], [60, 1392, 140, 100, 0.08], [470, 1400, 130, 70, 0.08]] as const) clump(o, flat(y, air, air + 0.1, 40), X, y, half, tall);
  lea(o, { ...NEAR, base: 1430, rise: 8 }, TURF, 0.18);
  grass(o, 4071, 60, (X) => 0.5 + 0.5 * Math.sin(X * 0.0061));
  return { things: o.things };
}

/** From the edge of the low plateau: the river far below in its loops. */
function heights(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o;
  o.hill({ base: 1040, rise: 16, waves: 0.8, air: 0.84, low: 0.96, pool: 90, soft: 2.8, phase: [2.2, 0.9, 1.4] });
  o.hill({ base: 1064, rise: 4, waves: 0.8, air: 0.78, low: 0.34, pool: 340, soft: 2.2, phase: [0.8, 3.0, 2.0] });
  lea(o, { base: 1068, rise: 4, waves: 0.8, air: 0.73, low: 0.30, pool: 340, soft: 4.0, phase: [0.8, 3.0, 2.0] }, TURF, 0.34);
  Object.assign(o.things.at(-1)!, { foot: 1420 * u });
  // (Real water, with its light and its waves; at the far end it is the haze's own.)
  o.put({ ...flat(1068, 0.22, 0.97, 330), soft: 1.4 }, 520, 1068, { kind: LOOPS, half: 1500, tall: 352, seed: 0.3, mirror: true, foot: 1068 * u, pool: 330 * u, a: [560 * u, 150 * u, 2.2, 0], b: [4.2, 0.8, -90 * u, 1] });
  // Its banks: reeds and low swells that hide a part of it here and there.
  for (const [X, y, half, tall, air] of [[470, 1130, 90, 12, 0.60], [700, 1150, 130, 16, 0.56], [330, 1172, 120, 20, 0.50], [820, 1206, 150, 26, 0.44], [540, 1232, 110, 24, 0.40], [150, 1262, 190, 40, 0.32], [960, 1300, 210, 50, 0.26], [430, 1336, 170, 46, 0.22], [1300, 1240, 200, 34, 0.38]] as const) {
    o.put(flat(y, air, air + 0.10, 30), X, y + 5, { kind: SCRUB, half: half * 0.7, tall: tall * 0.6, seed: (X * 0.11) % 1, a: [0.20, 0, 0, 0] });
    clump(o, flat(y, air, air + 0.10, 30), X + half * 0.3, y + 8, half, tall, 0, 0.34);
  }
  // The edge one stands on: a wedge of grass, steep to the right.
  const c: Depth = { base: 1376, rise: 110, waves: 0.62, air: 0.12, low: 0.30, pool: 160, soft: 1.0, phase: [3.8, 3.4, 5.2], rough: 6 }, y = (X: number): number => o.ground(c, X) / u;
  for (const [X, half, tall] of [[900, 70, 44], [990, 100, 60], [1240, 80, 46]] as const) bush(o, { ...c, air: 0.11, low: 0.2 }, X, y(X) + 14, half, tall);
  lea(o, c, TURF, 0.34);
  lea(o, { ...NEAR, base: 1424, phase: [0.4, 2.8, 1.1] }, TURF, 0.20);
  grass(o, 4081, 48, (X) => 0.5 + 0.5 * Math.sin(X * 0.0049));
  return { things: o.things };
}

/** 0: over the river: houses that go straight down in it, the old tower; 1: an alley, black houses on both sides, one lamp. */
function town(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o, at = SHORE * 1440, r = dice(4101 + seat), hearths: Hearth[] = [];
  o.hill({ base: 1150, rise: 20, waves: 0.8, air: 0.84, low: 0.96, pool: 90, soft: 2.7, phase: [2.4 + seat, 1.2, 0.2] });
  if (seat === 0) {
    const line = (y: number, air: number, from: number, to: number, w0: number, h0: number, lit: number, smoke: boolean): void => { for (let X = from; X < to;) { const w = w0 * (0.7 + 0.6 * r()), h = h0 * (0.62 + 0.76 * r()); crooked(o, flat(y, air, air + 0.14, 110), X + w / 2, y, w, h, r, lit, smoke ? hearths : undefined); X += w * (0.86 + 0.16 * r()); } };
    line(at - 30, 0.64, -20, 1500, 60, 104, 0.12, false), line(at - 4, 0.40, -30, 1700, 84, 134, 0.16, true);
    const y = at + 24, d = flat(y, 0.17, 0.27, 90);
    sheet(o, W, H, 0.08);
    const front = [[-8, 104, 150], [92, 88, 206], [186, 112, 128], [292, 84, 178], [384, 110, 136], [660, 96, 158], [758, 116, 116], [1030, 100, 170], [1128, 90, 124], [1420, 110, 150]] as const;
    for (const [X, w, h] of front) crooked(o, d, X, y + 4, w, h, r, 0.20, hearths);
    for (const m of [true, false]) {
      for (const [X, half] of [[180, 268], [712, 130], [1080, 120], [1420, 90]] as const) o.put(d, X, y + 22, { kind: PIERS, half, tall: 26, seed: 0.3, a: [0, 0, 0, 0.12], b: [0, 0, 0, 3 * u], mirror: m, ...(m ? { soft: 1.8 * u } : {}) });
      // (A small bridge over the canal between them.)
      o.put({ ...d, air: 0.14 }, 515, y + 22, { kind: PIERS, half: 84, tall: 66, seed: 0.6, a: [1, 0.72, 0.74, 0.14], b: [0, 0, 16 * u, 0], mirror: m, ...(m ? { soft: 1.8 * u } : {}) });
    }
  } else {
    // (The lane goes on, roof behind roof, each paler, until the haze has it.)
    for (const [X, w, h, y, air] of [[250, 60, 120, 1236, 0.80], [330, 66, 150, 1236, 0.76], [404, 58, 104, 1236, 0.80], [470, 70, 134, 1236, 0.78], [548, 60, 116, 1236, 0.80], [290, 84, 176, 1262, 0.62], [376, 74, 120, 1262, 0.66], [560, 92, 210, 1262, 0.60], [486, 60, 92, 1262, 0.68]] as const) crooked(o, flat(y + 30, air, 0.97, 170), X, y + 30, w, h + 30, r, 0.16);
    for (const [X, w, h, y, air] of [[220, 130, 300, 1300, 0.34], [640, 140, 330, 1300, 0.34], [760, 130, 250, 1300, 0.36], [900, 150, 310, 1300, 0.34], [1080, 140, 260, 1300, 0.34], [1250, 150, 320, 1300, 0.34], [1420, 150, 270, 1300, 0.34]] as const) crooked(o, flat(y, air, air + 0.2, 200), X, y, w, h, r, 0.14);
    lea(o, { ...flat(1286, 0.72, 0.12, 170), rise: 6, soft: 7, foot: 1440 } as Depth, TURF, 0.16, 0.2), Object.assign(o.things.at(-1)!, { foot: 1430 * u, pool: 150 * u });
    // Overhead, from house to house, a passage.
    o.put(flat(1370, 0.20, 0.30, 200), 428, 1120, { kind: PIERS, half: 246, tall: 66, seed: 0.3, a: [1, 0.55, 0.86, 0.10], b: [0, 0, 10 * u, 0] });
    for (const [X, w, h, y, air] of [[90, 210, 420, 1392, 0.12], [-60, 180, 350, 1396, 0.10], [760, 200, 390, 1392, 0.13], [950, 220, 330, 1396, 0.11], [1160, 200, 400, 1396, 0.12], [1380, 230, 340, 1396, 0.11]] as const) crooked(o, flat(y, air, air + 0.12, 200), X, y, w, h, r, 0.16);
  }
  if (seat) lea(o, { ...NEAR, base: 1410, rise: 4 }, TURF, 0.18);
  return { things: o.things, hearths };
}

type Three = [number, number, number];
const LAND = { tint: [1.34, 1.14, 1.12] as Three, near: [1.95, 1.50, 0.94] as Three, pale: [1.86, 2.02, 2.50] as Three, haze: 0.92, sway: 6, night: [0.95, 0.22] as const, from: 0.60, to: 0.82, lamps: 0.8, lamp: [1, 0.72, 0.42] as Three };
const over = (X: number) => (W: number, H: number): [number, number][] => [[W - (X * H) / 1440, 2 * W]];
export const swanfleet: Zone = {
  id: 'swanfleet',
  shapes: SHAPES,
  scenes: {
    water: { ...LAND, make: water, above: over(1100), top: 0.42, seats: 3, only: { tharbad: [2], swanfleet: [0, 1] }, best: [390, 380, 380], from: 0.56, to: 0.785, water: true, say: 'swans in a loop of the river among reeds; old pines on bare roots; the drowned half of Tharbad and its broken bridge' },
    open: { ...LAND, make: open, seats: 2, best: [360, 400], say: 'a sea of reed grass; tussocks in still pools' },
    road: { ...LAND, make: road, best: [330], say: 'the causeway over the wet to the gate of Tharbad' },
    heights: { ...LAND, make: heights, water: true, lamps: 0, above: over(1600), top: 0.60, best: [420], from: 0.58, say: 'the river in its loops, from the edge of the plateau' },
    town: { ...LAND, make: town, above: over(1000), top: 0.55, seats: 2, best: [400, 420], from: 0.56, tint: [1.16, 1.04, 1.02], near: [1.5, 1.2, 0.95], awake: true, own: { 0: { water: true, to: 0.785 } }, smoke: [0.6, 0.26, 0.1], say: 'crooked houses straight down in the river; a black alley' },
  },
};
