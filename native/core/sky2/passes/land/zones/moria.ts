// Moria's gates and the Dimrill Dale: what dwarves have cut and set up in cold blue stone, long since left. A stair that climbs into the clouds, pillars of a road that goes down into black
// water, a wall as smooth as if it were poured, with a door in it that is only seen by night; and the Mirrormere, that has stars in it by day. Only what lies outdoors.

import { type Shape, WATER } from '../draw';
import { grass } from '../places';
import { type Depth, Drawn, type Made, SHORE } from '../scenes';
import { dead, limb, pool } from './dark';
import { fell, ranges } from './fell';
import { boulder, scrub } from './ruin';
import { lea, turf } from './turf';
import type { Zone } from './zone';

const TURF = 32, STONE = 33, SCRUB = 34, PEAKS = 35, POOL = 36, LIMB = 37, PILLAR = 38, FLIGHT = 39, CLIFF = 40, PAVED = 41, STAR = 42, ARM = 43;
const SHAPES: readonly Shape[] = [
  turf(TURF), boulder(STONE), scrub(SCRUB), fell(PEAKS), pool(POOL), limb(LIMB),
  // A pillar as dwarves make them: thick, on steps, a broad band of angles cut round it, and where it is whole a head as broad as its foot. a: half its width, px; how much of it is broken off above (0: none); how light.
  { kind: PILLAR, name: 'pillar', glsl: `
  vec3 pillar() {
    float H = vBox.w, w = vA.x, x = abs(q.x), u = uSize.y / 1440.0, seed = vHow.y, foot = q.y < w * 0.34 ? 1.62 : q.y < w * 0.68 ? 1.42 : q.y < w * 0.95 ? 1.22 : 1.0;
    float d = w * foot - x, top = H - q.y, tone = 0.0;
    if (vA.y > 0.0) top = H * (1.0 - vA.y * (0.5 + 0.5 * noise(vec2(q.x / w * 0.16 + seed, seed)).r + 0.30 * q.x / w)) - q.y; else d = max(d, min(min(w * 1.42 - x, top), w * 1.42 - x - (H - w * 1.1 - q.y) * 1.2));
    d = min(d, top);
    // Eight sides: the three one sees are told apart by a breath; and the band.
    float side = smoothstep(-0.6 * u, 0.6 * u, x - w * 0.42) * step(foot, 1.1), y = (q.y - w * 3.0) / (w * 1.3), z = abs(fract(q.x / w * 1.5 + 0.5) - 0.5) * 2.0, cut = step(0.0, y) * step(y, 1.0) * smoothstep(0.16, 0.05, abs(abs(y - 0.5) - 0.40 * z)) + 0.8 * smoothstep(0.07, 0.02, min(abs(y + 0.10), abs(y - 1.10)));
    tone = vA.z * (0.90 + 0.24 * noise(vec2(q.x / w * 0.2 + seed, q.y / w * 0.12)).r) * (1.0 - 0.18 * side) * (1.0 - 0.40 * cut * smoothstep(0.0, 6.0 * u, w - 5.0 * u));
    return vec3(cov(d) * step(-2.0, q.y), tone, 0.0);
  }` },
  // Stairs that wind up a cleft: a run to the one side, a turn, a run to the other, to where they are lost. a: half their width at the foot and at their end, px; how light; how many steps; b: how far to the side they are at the first turn, the second and their end, px.
  { kind: FLIGHT, name: 'flight', glsl: `
  vec3 flight() {
    float t = q.y / vBox.w; if (t < 0.0 || t > 1.0) return vec3(0.0);
    // (r: which step; they lie closer the farther up. Three broad ones among them are landings.)
    float u = uSize.y / 1440.0, e = pow(t, 0.62), w = mix(vA.x, vA.y, e), k1 = sat(t / 0.36), k2 = sat((t - 0.40) / 0.26), k3 = sat((t - 0.69) / 0.31), mid = mix(vB.x * k1, mix(vB.y, vB.z, k3), k2), x = q.x - mid, r = vA.w * 0.17 * t / (1.0 - 0.83 * t), i = floor(r), f = r - i, land = step(abs(t - 0.38), 0.022) + step(abs(t - 0.675), 0.013), h = hash(vec2(i, vHow.y * 7.0));
    float side = w * (1.0 + 0.016 * (h - 0.5)) - abs(x), wide = fwidth(r), far_ = smoothstep(0.42, 0.16, wide), worn = 0.10 * exp(-pow(x / w, 2.0) * 7.0) * (0.6 + 0.8 * h);
    // The front of a step is dark, its edge has the light; worn down in the middle by all who went there.
    float edge = smoothstep(0.52 - worn - wide, 0.60 - worn, f), tone = vA.z * (0.62 + 0.10 * h) + vA.z * (0.36 * edge + 0.16 * land) * far_ + vA.z * 0.20 * (1.0 - far_);
    // A low wall on both sides, darker, its top light.
    float wall = max(w * 0.13, 1.4 * u), rail = abs(x) - w; if (rail > -wall * 0.3) tone = vA.z * mix(0.46, 0.80, smoothstep(wall * 0.55, wall * 0.75, rail + wall * 0.3)); side += wall * 0.8;
    return vec3(cov(side) * smoothstep(1.0, 0.72, t), tone, 0.0);
  }` },
  // A wall of rock without a crack, higher than one sees, that ends to the left. a: a door's x from its middle, half the door's width, px (0: none), how light the rock, how bright the door; b: how far its end is from its middle.
  { kind: CLIFF, name: 'cliff', glsl: `
  vec3 cliff() {
    float u = uSize.y / 1440.0, y = q.y / vBox.w, seed = vHow.y, edge = -vB.x - vBox.w * (0.16 * (1.0 - y) * (1.0 - y) + 0.10 * (noise(vec2(y * 0.45 + seed, 0.2)).r - 0.5) + 0.012 * (noise(vec2(q.y / u * 0.010, seed)).g - 0.5));
    float top = vBox.w * (0.94 + 0.10 * (noise(vec2(q.x / u * 0.0010 + seed, 0.6)).r - 0.5)) - q.y, d = min(q.x - edge, top), glow = 0.0;
    float n = noise(vec2(q.x / u * 0.0014 + seed, q.y / u * 0.0007)).r, tone = vA.z * (0.80 + 0.40 * n) + 0.05 * smoothstep(7.0 * u, 0.0, top);
    if (vA.y > 0.0) {
      // The door: two pillars with a tree each, an arch, and a star under it; thin lines of silver.
      vec2 p = vec2(abs(q.x - vA.x), q.y) / vA.y; float px = u / vA.y, w = 1.1 * px, r = length(p - vec2(0.0, 1.70)), line = 9.0;
      if (p.y < 1.70) line = min(abs(p.x - 1.0), abs(p.x - 0.80)); else line = min(abs(r - 1.0), abs(r - 0.80));
      line = min(line, max(abs(p.x), p.y - 1.70 - 0.80)); line = max(line, -p.y);
      vec2 t = vec2(p.x - 0.42, p.y); float tree = max(abs(t.x + 0.05 * sin(t.y * 5.0)), t.y - 1.30); for (int i = 0; i < 4; i++) { float k = 0.55 + 0.24 * float(i), a = abs(length(t - vec2(0.0, k)) - 0.20 + 0.02 * float(i)); if (t.y > k - 0.05) tree = min(tree, a); }
      float crown = length(p - vec2(0.0, 2.05)), an = atan(p.x, p.y - 2.05), star = max(crown - 0.19 * (0.45 + 0.55 * pow(abs(cos(an * 4.0)), 6.0)), 0.0);
      glow = smoothstep(w * 1.6, w * 0.3, line) + 0.7 * smoothstep(w * 1.4, w * 0.3, tree) * step(0.0, p.y) + smoothstep(w, 0.0, star); glow = min(glow, 1.0) + 0.05 * exp(-dot(p - vec2(0.0, 1.2), p - vec2(0.0, 1.2)) * 0.5);
    }
    return vec3(cov(d) * step(-1.0, q.y), tone, glow * vA.w);
  }` },
  // A way of great slabs, from one's feet to where the water takes it. a: where it ends (x), half its width at the foot and at its end, px; how light.
  { kind: PAVED, name: 'paved', glsl: `
  vec3 paved() {
    float t = sat(q.y / vBox.w), z = 1.0 / mix(1.0, vA.z / vA.y, t), w = vA.y / z, x = (q.x - vA.x * t) / w, u = uSize.y / 1440.0, r = z * 5.2, row = floor(r), h = hash(vec2(row, vHow.y * 9.0)), c = (x * 0.5 + 0.5) * 3.0 + 0.55 * (h - 0.5), col = floor(c);
    float fw = fwidth(r) + 0.02, fx = 3.0 * u / w + 0.02, joint = max(smoothstep(fw * 1.2, fw * 0.2, min(fract(r), 1.0 - fract(r))), smoothstep(fx, fx * 0.2, min(fract(c), 1.0 - fract(c)))), g = hash(vec2(col, row + 3.0)), gone = step(0.86, g) * step(0.5, z);
    float edge = 1.0 - abs(x) + 0.10 * (hash(vec2(row, 5.0 + sign(x))) - 0.6);
    return vec3(smoothstep(0.0, 0.03, edge) * smoothstep(1.0, 0.90, t) * (0.90 - 0.75 * gone) * step(-2.0, q.y), vA.w * (0.82 + 0.32 * g) * (1.0 - 0.45 * joint), 0.0);
  }` },
  // An arm of a mountain, that comes down from above the picture in one long hollow line. a: to which side it falls (1: to the right), how light.
  { kind: ARM, name: 'arm_', glsl: `
  vec3 arm_() {
    float u = uSize.y / 1440.0, k0 = q.x * vA.x / vBox.z * 0.5 + 0.5, k = (k0 - vA.z) / (1.0 - vA.z), seed = vHow.y, top = vBox.w * (0.86 * pow(1.0 - max(k, 0.0), 1.5) + 0.14 * (1.0 - max(k, 0.0))) * (1.0 + 0.34 * (noise(vec2(k * 0.55 + seed, 0.2)).r - 0.5)) + (noise(vec2(q.x / u * 0.0070, seed)).g - 0.5) * 16.0 * u * smoothstep(1.0, 0.7, k), d = top - q.y;
    float n = noise(vec2(k * 0.5 + q.y / vBox.w * 0.35 + seed, q.y / vBox.w * 0.12 - k * 0.2)).r;
    return vec3(cov(d) * step(0.0, k0), vA.y * (0.72 + 0.56 * n) * smoothstep(-4.0, 8.0, d / u), 0.0);
  }` },
  // A star that lies in water. a: how bright.
  { kind: STAR, name: 'star_', glsl: `
  vec3 star_() { vec2 p = vec2(q.x, q.y - vBox.w * 0.5) / vBox.z; float l = length(p), a = exp(-l * l * 40.0) + 0.45 * exp(-abs(p.x) * 34.0) * exp(-abs(p.y) * 5.0) + 0.45 * exp(-abs(p.y) * 34.0) * exp(-abs(p.x) * 5.0); return vec3(sat(a) * vA.x * smoothstep(1.0, 0.6, l), 0.96, 0.0); }` },
];
const peaks = ranges(PEAKS);

const NEAR: Depth = { base: 1420, rise: 18, waves: 1.0, air: 0.04, low: 0.10, pool: 80, soft: 0.8, phase: [2.0, 3.0, 4.4] };
const at = (base: number, air: number, low: number, pool_: number, soft: number): Depth => ({ base, rise: 0, air, low, pool: pool_, soft, phase: [0, 0, 0] });
const pillar = (o: Drawn, d: Depth, X: number, y: number, half: number, tall: number, seed: number, broken = 0.3, light = 0.34, more: Parameters<Drawn['put']>[3] | object = {}): void =>
  o.put(d, X, y, { kind: PILLAR, half: half * 1.7, tall, seed, a: [half * o.u, broken, light, 0], ...more });
const stone = (o: Drawn, d: Depth, X: number, y: number, half: number, tall: number, light = 0.20): void => o.put(d, X, y, { kind: STONE, half, tall, seed: (X * 0.137) % 1, a: [light, 0, 0, 0] });
/** An arm of the mountain that comes down from the one side (1: from the left), and goes on level as far as any window is wide. */
const arms = (o: Drawn) => (d: Depth, X: number, half: number, tall: number, seed: number, side: 1 | -1): void => o.put(d, X + side * 600, d.base, { kind: ARM, half: half + 600, tall, seed, a: [side, 0.20, 600 / (half + 600), 0] });
/** Holly: dark, close, as broad as high. */
const holly = (o: Drawn, d: Depth, X: number, y: number, half: number, tall: number): void => o.put(d, X, y, { kind: SCRUB, half, tall, seed: (X * 0.173) % 1, a: [0.09, 0, 0, 0] });

/** The dale: a hall's worth of pillars that has no roof but the sky, one of them whole; holly has grown up between them. */
function open(W: number, H: number): Made {
  const o = new Drawn(W, H);
  lea(o, { base: 1160, rise: 40, waves: 0.8, air: 0.76, low: 0.96, pool: 90, soft: 2.8, phase: [3.4, 1.2, 3.0] }, TURF, 0.3);
  const f = at(1226, 0.56, 0.93, 120, 1.8);
  pillar(o, f, 560, 1232, 13, 120, 0.3, 0.5), pillar(o, f, 330, 1232, 13, 176, 0.7, 0.25), pillar(o, f, 902, 1232, 14, 150, 0.52, 0.4);
  lea(o, { base: 1238, rise: 16, waves: 0.8, air: 0.44, low: 0.80, pool: 80, soft: 1.5, phase: [1.2, 0.4, 1.0] }, TURF, 0.38);
  const g = at(1300, 0.34, 0.72, 160, 1.2);
  pillar(o, g, 706, 1306, 22, 150, 0.15, 0.5), pillar(o, g, 212, 1306, 22, 108, 0.62, 0.7), pillar(o, g, 1190, 1306, 24, 250, 0.4, 0.2);
  holly(o, { ...g, air: 0.30, low: 0.5 }, 640, 1312, 46, 58);
  lea(o, { base: 1306, rise: 18, waves: 0.8, air: 0.24, low: 0.48, pool: 90, soft: 1.1, phase: [4.2, 2.4, 1.0] }, TURF, 0.42);
  const n = at(1396, 0.13, 0.32, 190, 0.95);
  pillar(o, n, 420, 1398, 40, 470, 0.33, 0), pillar(o, n, 860, 1398, 42, 180, 0.8, 0.55);
  // A drum of one lies where it fell.
  stone(o, { ...n, air: 0.11, low: 0.2 }, 282, 1396, 62, 58, 0.22), holly(o, { ...n, air: 0.10, low: 0.18 }, 160, 1402, 88, 96), holly(o, { ...n, air: 0.10, low: 0.18 }, 980, 1402, 60, 54);
  lea(o, { base: 1398, rise: 12, waves: 1, air: 0.09, low: 0.2, pool: 60, soft: 0.9, phase: [1.0, 2.0, 0.3] }, TURF, 0.36);
  lea(o, NEAR, TURF, 0.24), grass(o, 1201, 44, (X) => 0.4 + 0.5 * Math.sin(X * 0.0051 + 1));
  return { things: o.things };
}

/** The Hollin road, and the lake that has taken it: its pillars go on out into the water, one after the other, until the mist has them. */
function road(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o;
  o.hill({ base: SHORE * 1440 - 34, rise: 46, waves: 0.9, air: 0.80, low: 0.97, pool: 70, soft: 3, phase: [1, 2, 0.5] });
  o.things.push({ kind: WATER, x: W / 2, y: H, half: W / 2 + 20, tall: H * (1 - SHORE), seed: 0, soft: 1.6, air: 0.96, low: 0.12, foot: H, pool: 1 });
  // (Its line: where it lies at a depth z, 0 at the shore, growing outwards.)
  const line = (k: number): [number, number, number] => [470 - 92 * k, 1300 - 166 * k, 1 - 0.80 * k];
  for (const [k, side, tall, seed, broken] of [[0.96, 1, 250, 0.2, 0.3], [0.90, -1, 250, 0.9, 0.5], [0.76, 1, 250, 0.6, 0.35], [0.62, -1, 280, 0.35, 0.2], [0.42, 1, 230, 0.75, 0.6], [0.14, -1, 270, 0.12, 0.28]] as const) {
    const [X, y, s] = line(k), air = 0.24 + 0.50 * k, d = at(y, air, Math.min(0.95, air + 0.05), 90 * s, 1 + 1.4 * k), XX = X + side * 176 * s;
    pillar(o, { ...d, air: air * 0.7, low: air }, XX, y, 24 * s, tall * s * 0.6, seed, broken, 0.10, { mirror: true, soft: 4 * u }), pillar(o, d, XX, y, 24 * s, tall * s, seed, broken);
  }
  const shore: Depth = { base: 1318, rise: 10, waves: 0.9, air: 0.22, low: 0.12, pool: 100, soft: 1.1, phase: [2.4, 4.0, 2.2] };
  lea(o, shore, TURF, 0.36);
  o.put({ ...shore, air: 0.20 }, 510, 1440, { kind: PAVED, half: 330, tall: 134, seed: 0.3, a: [-24 * u, 270 * u, 128 * u, 0.50] });
  const n = at(1400, 0.10, 0.22, 90, 0.95);
  pillar(o, n, 794, 1404, 34, 330, 0.44, 0.35), pillar(o, n, 226, 1404, 34, 96, 0.9, 0.7);
  stone(o, n, 150, 1400, 50, 34), stone(o, n, 890, 1402, 44, 26);
  lea(o, { ...NEAR, base: 1430, rise: 8 }, TURF, 0.24), grass(o, 1211, 40, (X) => (Math.abs(X - 510) < 250 ? 0.1 : 0.7));
  return { things: o.things };
}

/** 0: the Dimrill Stair, flight over flight, up into the cloud; 1: a bowl among the summits, all still, and a black tarn in its bottom. */
function heights(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o, arm = arms(o);
  if (seat === 0) {
    // Two arms of the mountain, and the stairs up the cleft between them.
    arm(at(1200, 0.72, 0.97, 420, 2.6), 900, 640, 520, 0.4, 1), arm(at(1200, 0.70, 0.97, 420, 2.5), 60, 520, 500, 0.8, -1);
    // The mountain's own side between them: the stair lies on it all the way.
    o.hill({ base: 960, rise: 70, waves: 1.5, air: 0.80, low: 0.30, pool: 480, soft: 3, phase: [2.6, 1.0, 0.4], rough: 26 }), Object.assign(o.things.at(-1)!, { foot: 1440 * u });
    arm(at(1440, 0.46, 0.66, 420, 1.7), 1200, 940, 600, 0.15, 1), arm(at(1440, 0.40, 0.62, 420, 1.6), 30, 520, 560, 0.55, -1);
    const s = at(1440, 0.76, 0.10, 450, 1.1);
    o.put(s, 500, 1440, { kind: FLIGHT, half: 420, tall: 520, seed: 0.4, a: [138 * u, 11 * u, 0.50, 120], b: [150 * u, -70 * u, 20 * u, 0] });
    // Three pillars are left by its turns, no two alike.
    for (const [X, y, half, tall, broken, seed, air] of [[222, 1250, 15, 168, 0, 0.2, 0.34], [648, 1094, 8, 52, 0.45, 0.7, 0.58], [736, 1416, 31, 292, 0.24, 0.35, 0.14]] as const) pillar(o, at(y, air, Math.min(0.9, air + 0.16), tall * 0.4, 1 + air), X, y, half, tall, seed, broken);
    arm(at(1440, 0.16, 0.42, 260, 1.0), 1380, 640, 400, 0.72, 1);
  } else {
    peaks(o, { base: 1120, air: 0.66, low: 0.97, soft: 2.2, pool: 300 }, 356, 420, 430, 0.27, 0.0, 1.35, 1.25, { snow: 0.5, others: 0.5 });
    // The arms of the mountain come round on both sides.
    arm(at(1220, 0.58, 0.96, 330, 2.0), 1040, 760, 460, 0.2, 1), arm(at(1220, 0.54, 0.96, 330, 2.0), 120, 520, 420, 0.7, -1);
    const floor: Depth = { base: 1232, rise: 14, waves: 0.9, air: 0.72, low: 0.16, pool: 190, soft: 2, phase: [1, 2, 0.5] };
    lea(o, floor, TURF, 0.36), Object.assign(o.things.at(-1)!, { foot: 1430 * u });
    o.put(at(1290, 0.62, 0.62, 10, 1.3), 392, 1330, { kind: POOL, half: 270, tall: 62, seed: 0.45, a: [0.74, 0, 0, 0] });
    for (const [X, dy, h, tall] of [[610, 1322, 30, 17], [250, 1336, 40, 22], [218, 1342, 18, 9], [700, 1290, 20, 10]] as const) stone(o, at(dy, 0.30, 0.36, 30, 1.1), X, dy, h, tall);
    arm(at(1420, 0.30, 0.74, 330, 1.2), 1260, 660, 470, 0.5, 1), arm(at(1420, 0.26, 0.70, 330, 1.2), 20, 360, 420, 0.9, -1);
    stone(o, at(1400, 0.12, 0.28, 80, 1), 570, 1412, 70, 44), stone(o, at(1400, 0.10, 0.22, 80, 1), 486, 1418, 34, 18);
  }
  o.hill({ ...NEAR, rough: 24 }), grass(o, 1221 + seat, 30, (X) => 0.2 + 0.3 * Math.sin(X * 0.0049 + seat));
  return { things: o.things };
}

/** 0: the Mirrormere: night-blue, and seven stars in it; 1: the lake under the walls, and the door that the night shows. */
function water(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o, y = SHORE * 1440;
  const lake = (): void => void o.things.push({ kind: WATER, x: W / 2, y: H, half: W / 2 + 20, tall: H * (1 - SHORE), seed: 0, soft: 1.6, air: 0.96, low: 0.12, foot: H, pool: 1 });
  if (seat === 0) {
    // The three of them, faint: the rooms speak of nothing else.
    const three = (mirror: boolean): void => {
      for (const [X, half, tall, seed, l, r] of [[760, 300, 210, 0.41, 1.2, 1.3], [420, 330, 300, 0.27, 1.3, 1.3], [150, 260, 190, 0.83, 1.1, 1.4]] as const) peaks(o, { base: y - 2, air: mirror ? 0.50 : 0.74, low: mirror ? 0.72 : 0.97, soft: mirror ? 3.4 : 2.4, pool: tall * 0.6 }, X, half, mirror ? tall * 0.8 : tall, seed, 0, l, r, { snow: 0.5, others: 0.4, mirror, down: 0 });
    };
    three(false), lake(), three(true);
    const s = at(y + 4, 0.42, 0.7, 40, 1.5);
    for (const [X, half, tall] of [[1300, 700, 20], [20, 240, 26]] as const) for (const mirror of [true, false]) o.put(s, X, y + 6, { kind: STONE, half, tall, seed: 0.3, a: [0.16, 0, 0, 0], mirror });
    // Durin's crown, by day too.
    for (const [X, dy, k] of [[528, 128, 0.8], [486, 98, 0.9], [440, 82, 1.0], [396, 76, 1.25], [350, 84, 1.0], [306, 102, 0.85], [268, 130, 0.8]] as const) o.put(at(1440, 0, 0, 10, 1), X, y + dy + 26, { kind: STAR, half: 27 * k, tall: 54 * k, seed: 0.5, a: [1, 0, 0, 0] });
    const n = at(y + 60, 0.20, 0.30, 50, 1);
    for (const mirror of [true, false]) { pillar(o, n, 664, y + 58, 21, mirror ? 130 : 176, 0.6, 0.35, 0.2, mirror ? { mirror, soft: 3 * u } : {}); o.put({ ...n, air: 0.16 }, 690, y + 66, { kind: STONE, half: 96, tall: 18, seed: 0.7, a: [0.15, 0, 0, 0], mirror }); }
  } else {
    const wall = (d: Depth, X: number, half: number, tall: number, seed: number, end: number, door: readonly [number, number] = [0, 0]): void => {
      o.put({ ...d, air: d.air * 0.9, low: 0.6, soft: 3.4 }, X, y + 2, { kind: CLIFF, half, tall: tall * 0.8, seed, a: [0, 0, 0.14, 0], b: [end * u, 0, 0, 0], mirror: 'below' });
      o.put(d, X, y + 2, { kind: CLIFF, half, tall, seed, a: [door[0] * u, door[1] * u, 0.17, 0.75], b: [end * u, 0, 0, 0] });
    };
    lake();
    // One wall, from end to end.
    wall(at(y + 2, 0.42, 0.80, 330, 1.7), 160, 1240, 590, 0.62, 960, [-236, 36]);
    for (const mirror of ['below', false] as const) o.put(at(y + 6, 0.32, 0.5, 30, 1.4), 330, y + 8, { kind: STONE, half: 600, tall: 17, seed: 0.3, a: [0.13, 0, 0, 0], ...(mirror ? { mirror } : {}) });
    // What is left of the hollies.
    for (const [X, dy, tall, seed] of [[720, 40, 120, 0.3], [806, 66, 84, 0.72], [632, 30, 56, 0.51], [1180, 56, 130, 0.17], [132, 74, 96, 0.9]] as const) for (const mirror of [true, false]) dead(o, mirror ? at(y + dy, 0.40, 0.5, 40, 2) : at(y + dy, 0.15, 0.26, 40, 1), LIMB, X, y + dy, tall, seed, { form: ([0, 1, 2] as const)[Math.round(seed * 100) % 3]!, thick: 0.045, light: 0.08, parts: 2, mirror });
  }
  o.hill({ ...NEAR, base: 1432, rise: 10, rough: 14 });
  return { things: o.things };
}

type Three = [number, number, number];
const COLD = { tint: [0.86, 1.06, 1.22] as Three, near: [1.34, 1.62, 1.86] as Three, haze: 0.88, sway: 3, snow: 0, night: [1.25, 0.6] as const, from: 0.58, to: 0.82 };
const over = (X: number) => (W: number, H: number): [number, number][] => [[W - (X * H) / 1440, W]];

export const moria: Zone = {
  id: 'moria',
  shapes: SHAPES,
  scenes: {
    open: { ...COLD, make: open, top: 0.5, above: over(1000), best: [400], say: 'pillars of the dwarves in the dale, one of them whole, and holly between them' },
    road: { ...COLD, make: road, top: 0.5, above: over(300), best: [400], water: true, from: 0.52, to: 0.79, haze: 0.92, say: 'the old road goes down into the lake, and its pillars after it' },
    heights: { ...COLD, make: heights, seats: 2, above: over(1500), top: 0.42, best: [392, 384], from: 0.42, nightly: 0.40, to: 0.84, say: 'the Dimrill Stair up its cleft; a bowl among the summits with a black tarn' },
    water: { ...COLD, make: water, seats: 2, only: { moria: [1], 'dimrill-dale': [0] }, above: over(1700), top: 0.42, best: [400, 380], from: 0.44, nightly: 0.40, to: 0.79, haze: 0.92, lamps: 0.85, lamp: [0.62, 0.82, 1] as Three, pale: [5.2, 6.0, 7.4] as Three, water: true, say: 'the Mirrormere with stars in it; the lake under the walls, and by night the door' },
  },
};
