// Dunland: hills red with dead bracken under a smoky sky, and people who live close together behind stakes: round huts of wattle with high thatch and a thread of smoke from each, folds of
// woven hurdles, towers of crooked poles; felled wood, reed beds, a hill cut into rings of earth. A poor land and a proud one; one is seen there before one sees.

import { FIR, REED, type Shape, WATER } from '../draw';
import { type Grown, type Off, SAWN } from '../grown';
import { grass } from '../places';
import { type Depth, Drawn, type Hearth, type Made, SHORE, dice } from '../scenes';
import { heap, tufts } from '../woods';
import { boulder, scrub } from './ruin';
import { lea, turf } from './turf';
import type { Zone } from './zone';

const TURF = 32, STONE = 33, SCRUB = 34, HUT = 35, STAKES = 36, LOOKOUT = 37, HURDLE = 38, RINGS = 39, SPINE = 40, BOAT = 41, GATE = 42;
const SHAPES: readonly Shape[] = [
  turf(TURF), boulder(STONE), scrub(SCRUB),
  // A round hut: a low wall of woven rods and clay, over it a high roof of thatch, blunt at its top, frayed at its eaves; a low door with the hearth's light in it. a: the wall's half width and height, px; the door's x (part of the half); how much light; b: how light the thatch.
  { kind: HUT, name: 'hut', glsl: `
  vec3 hut() {
    float w = vA.x, h = vA.y, H = vBox.w, u = uSize.y / 1440.0, seed = vHow.y, x = abs(q.x), eave = h * 0.80 - 0.10 * h * cos(q.x / w * 1.2) + (noise(vec2(q.x / u * 0.030, seed)).r - 0.5) * h * 0.30, up = sat((q.y - eave) / (H - eave));
    float roof = min((w * 1.24 * pow(1.0 - up, 0.90) + w * 0.075 * smoothstep(1.0, 0.9, up) - x) * 0.8, min(q.y - eave, H - q.y)), wall = min(w - x, eave + 1.0 - q.y);
    // Thatch lies in rows, each a little over the next.
    float row = fract((up + 0.018 * noise(vec2(q.x / w * 0.4, seed)).g) * 5.0), strand = noise(vec2(q.x / u * 0.055 / (1.15 - up), up * 0.6 + seed)).g, thatch = vB.x * (0.80 + 0.34 * strand) * (1.0 - 0.26 * smoothstep(0.22, 0.0, row));
    float rods = 0.13 * (0.8 + 0.4 * noise(vec2(q.x / u * 0.02, q.y / u * 0.09 + seed)).r), tone = mix(rods, thatch, smoothstep(-0.8 * u, 0.8 * u, roof));
    vec2 d = vec2((q.x - vA.z * w) / (w * 0.20), q.y / (h * 0.86)); float door = smoothstep(1.06, 0.94, max(abs(d.x), length(vec2(d.x, max(d.y - 0.55, 0.0) * 2.1)))) * step(roof, 0.0);
    return vec3(cov(max(roof, wall)) * step(-1.0, q.y), mix(tone, 0.02, door), vA.w * (door * (0.45 + 0.55 * exp(-d.y * d.y * 2.0)) + 0.10 * exp(-dot(d, d) * 0.35)));
  }` },
  // Stakes side by side, each as it grew: no two of one height, some lean, a rail lashed along them. a: from one to the next, px; how uneven they are; how high the rail (part of its height); how light.
  { kind: STAKES, name: 'stakes', glsl: `
  vec3 stakes() {
    float d = -99.0, seed = vHow.y, tone = vA.w, at = floor(q.x / vA.x);
    for (int k = -1; k < 2; k++) {
      float i = at + float(k); vec2 h = hash2(vec2(i, seed * 23.0)); float g = hash(vec2(i, seed * 41.0 + 2.0)), H = vBox.w * (1.0 - vA.y * h.x) * (g > 0.94 ? 0.62 : 1.0), t = q.y / H, x = q.x - (i + 0.5 + 0.22 * (h.y - 0.5)) * vA.x - (g - 0.5) * vA.x * 0.9 * t, w = vA.x * (0.36 + 0.20 * h.y);
      float e = min(w - abs(x), (H - q.y) * 0.30 + 0.1 * vA.x * (h.y - 0.5) - abs(x) * 0.62); if (e > d) { d = e; tone = vA.w * (0.78 + 0.44 * g) * (0.86 + 0.14 * smoothstep(-w, w, x)); }
    }
    float rail = vBox.w * vA.z * 0.03 + 0.7 - abs(q.y - vBox.w * vA.z + 2.0 * sin(q.x * 0.013 + seed * 9.0)); if (vA.z > 0.0 && rail > 0.0) { tone = vA.w * 1.35; d = max(d, rail); }
    return vec3(cov(min(d, vBox.z - abs(q.x))) * step(-2.0, q.y), tone, 0.0);
  }` },
  // A gate without its doors: two trunks as they grew, and a third laid over both and tied. a: how far each post stands from the middle, half its width, px; how high the beam lies (part of its height); how light.
  { kind: GATE, name: 'gate', glsl: `
  vec3 gate() {
    float H = vBox.w, s = q.x < 0.0 ? -1.0 : 1.0, t = q.y / H, n = noise(vec2(q.y / H * 0.5, s * 0.2 + vHow.y)).r - 0.5, x = abs(q.x) - vA.x - n * vA.y * 0.9 + s * vA.y * 0.5 * t, high = H * (s < 0.0 ? 1.0 : 0.955);
    float post = min(vA.y * (1.10 - 0.25 * t) - abs(x), (high - q.y) * 0.8 - abs(x) * 0.4), y = q.y - H * vA.z - q.x * 0.022 - 1.5 * sin(q.x / vA.x * 2.0), beam = min(vA.y * (0.78 - 0.14 * q.x / vA.x) - abs(y), vA.x * 1.34 - abs(q.x));
    // The rope round both, where they cross.
    float tie = smoothstep(0.9, 0.6, abs(y) / (vA.y * 1.15)) * smoothstep(1.25, 1.0, abs(x) / vA.y), turns = 0.5 + 0.5 * sin((x + y) / vA.y * 9.0);
    return vec3(cov(max(max(post, beam), min(vA.y * 1.15 - abs(x), vA.y * 1.05 - abs(y)))) * step(-2.0, q.y), vA.w * (0.85 + 0.30 * smoothstep(-vA.y, vA.y, beam > post ? y : x)) * (1.0 - 0.45 * tie * turns), 0.0);
  }` },
  // A lookout: four crooked legs, poles lashed across, a floor with a rail, and a lean-to of thatch on it. a: half its width at the foot and the floor, px; how high the floor (part of its height); how light.
  { kind: LOOKOUT, name: 'lookout', glsl: `
  float pole(vec2 p, vec2 a, vec2 b, float w) { vec2 v = b - a; float t = sat(dot(p - a, v) / max(dot(v, v), 1.0)); return w - length(p - a - v * t + vec2(sin(t * 6.0 + a.x) * w * 0.7, 0.0)); }
  vec3 lookout() {
    float H = vBox.w, f = H * vA.z, w0 = vA.x, w1 = vA.y, r = max(w1 * 0.050, 0.9), d = -99.0;
    d = max(d, pole(q, vec2(-w0, 0.0), vec2(-w1 * 0.86, f), r * 1.3)); d = max(d, pole(q, vec2(w0 * 1.06, 0.0), vec2(w1 * 0.90, f * 1.02), r * 1.3)); d = max(d, pole(q, vec2(-w0 * 0.42, 0.0), vec2(-w1 * 0.30, f), r)); d = max(d, pole(q, vec2(w0 * 0.50, 0.0), vec2(w1 * 0.22, f), r));
    d = max(d, pole(q, vec2(-w0 * 0.95, f * 0.12), vec2(w1 * 0.94, f * 0.56), r * 0.8)); d = max(d, pole(q, vec2(w0 * 0.98, f * 0.30), vec2(-w1 * 0.90, f * 0.90), r * 0.8)); d = max(d, pole(q, vec2(-w0 * 0.98, f * 0.46), vec2(w0 * 0.96, f * 0.50), r * 0.8));
    // The floor, its rail, and the posts of the roof.
    d = max(d, min(r * 1.6 - abs(q.y - f - q.x * 0.03), w1 * 1.16 - abs(q.x))); d = max(d, min(r * 0.8 - abs(q.y - f - H * 0.085 + q.x * 0.02), w1 * 1.08 - abs(q.x)));
    d = max(d, pole(q, vec2(-w1, f), vec2(-w1 * 0.96, H * 0.86), r)); d = max(d, pole(q, vec2(w1, f), vec2(w1 * 0.94, H * 0.80), r)); d = max(d, pole(q, vec2(0.1 * w1, f), vec2(0.1 * w1, f + H * 0.085), r * 0.7));
    float eave = H * 0.80 - q.x * 0.10, up = (q.y - eave) / (H - eave), roof = min(q.y - eave + 2.0 * sin(q.x * 0.4), (w1 * 1.42 * (1.0 - up) - abs(q.x + w1 * 0.12)) * 0.6);
    return vec3(cov(max(d, roof)) * step(-2.0, q.y), vA.w * (roof > 0.0 ? 1.1 : 0.9), 0.0);
  }` },
  // A fence of woven rods. a: how far from stake to stake, px; how light; how much it sags.
  { kind: HURDLE, name: 'hurdle', glsl: `
  vec3 hurdle() {
    float u = uSize.y / 1440.0, seed = vHow.y, k = q.x / vBox.z, i = floor(q.x / vA.x + 0.5), x = q.x - i * vA.x, h = hash(vec2(i, seed * 19.0)), rows = max(vBox.w / 6.5, 3.0 * u), n = floor(q.y / rows), way = mod(i + n, 2.0) < 0.5 ? 1.0 : -1.0;
    float top = vBox.w * (0.82 - 0.10 * h) - vA.z * u * sin(q.x / vA.x * 3.14159) * 0.0 + (noise(vec2(q.x / u * 0.012, seed)).r - 0.5) * vBox.w * 0.16, f = fract((q.y + way * rows * 0.24 * cos(x / vA.x * 3.14159)) / rows), rod = min(f, 1.0 - f), d = min(top - q.y, vBox.z - abs(q.x));
    float stake = min(max(vA.x * 0.055, 0.8 * u) - abs(x - (h - 0.5) * vA.x * 0.16 * q.y / vBox.w), vBox.w * (0.92 + 0.12 * h) - q.y);
    return vec3(max(cov(stake), cov(d) * (0.80 + 0.20 * smoothstep(0.05, 0.25, rod))) * step(-2.0, q.y), mix(vA.y * (0.62 + 0.55 * smoothstep(0.04, 0.34, rod)), vA.y * 0.75, cov(stake)), 0.0);
  }` },
  // A hill that people have cut rings into: bank and ditch, bank and ditch, up to a flat top. a: how light; how wide its top (part of its half); how many rings.
  { kind: RINGS, name: 'rings', glsl: `
  vec3 rings() {
    float u = uSize.y / 1440.0, k = abs(q.x / vBox.z), seed = vHow.y, s = sat((k - vA.y) / (1.0 - vA.y)), line = 1.0 - s, cut = s * vA.z, f = fract(cut), b = smoothstep(0.0, 0.42, f) * smoothstep(1.0, 0.62, f);
    float top = vBox.w * (0.96 * pow(line, 1.35) + 0.050 * b * smoothstep(0.0, 0.06, s) * smoothstep(1.0, 0.90, s)) + (noise(vec2(q.x / u * 0.0050, seed)).g - 0.5) * 5.0 * u, d = top - q.y;
    // On its face the rings go round: ellipses, seen flat.
    float y = 1.0 - (q.y / vBox.w) / 0.96, e = pow(max(y, 0.0), 1.0 / 1.35), bow = e - 0.050 * (1.0 - pow(sat(k / max(vA.y + (1.0 - vA.y) * e, 0.02)), 2.0)) * (0.4 + e), ring = fract(max(bow, 0.0) * vA.z), lit = smoothstep(0.02, 0.24, ring) * smoothstep(0.62, 0.36, ring), shade = smoothstep(0.58, 0.74, ring) * smoothstep(1.0, 0.86, ring);
    float n = noise(vec2(q.x / u * 0.0016 + seed, q.y / u * 0.004)).r;
    return vec3(cov(d) * smoothstep(1.0, 0.94, k), vA.x * (0.86 + 0.30 * n) * (1.0 + (0.10 * lit - 0.24 * shade) * smoothstep(0.02, 0.10, e) * smoothstep(1.0, 0.8, e)) * smoothstep(-3.0, 8.0, d / u), 0.0);
  }` },
  // The bare back of a hill: rock that comes through its turf all along the crest, slab leaning by slab. a: how light; how wide a slab, px; which way they lean.
  { kind: SPINE, name: 'spine', glsl: `
  vec3 spine() {
    float u = uSize.y / 1440.0, seed = vHow.y, k = q.x / vBox.z, arch = pow(max(1.0 - k * k, 0.0), 0.8), d = -99.0, tone = vA.x;
    float at = floor((q.x - vA.z * q.y) / vA.y);
    for (int j = -2; j < 3; j++) {
      float i = at + float(j); vec2 h = hash2(vec2(i, seed * 31.0)); float c = (i + 0.5 + 0.5 * (h.x - 0.5)) * vA.y, kk = c / vBox.z, high = vBox.w * pow(max(1.0 - kk * kk, 0.0), 0.8) * (0.42 + 0.58 * h.y) * (0.6 + 0.8 * noise(vec2(kk * 0.9 + seed, 0.4)).r), x = q.x - vA.z * q.y - c, w = vA.y * (0.50 + 0.36 * h.x);
      float e = min(min(w - x, w + x - q.y * 0.16), (high - q.y) * 0.8 - x * (0.35 + 0.3 * h.x)) + (noise(q / u * 0.010 + seed + h).r - 0.5) * vA.y * 0.15; if (e > d) { d = e; tone = vA.x * (0.80 + 0.45 * h.y); }
    }
    return vec3(cov(d), tone, 0.0);
  }` },
  // A boat made of one trunk, lying on its bank or at its mooring.
  { kind: BOAT, name: 'boat', glsl: `
  vec3 boat() {
    float k = q.x / vBox.z, H = vBox.w, top = H * (0.62 + 0.38 * pow(abs(k), 3.0)), low = H * 0.86 * pow(abs(k), 5.0), d = min(min(top - q.y, q.y - low), (1.0 - abs(k)) * vBox.z);
    return vec3(cov(d), 0.12 + 0.16 * smoothstep(H * 0.20, H * 0.05, top - q.y), 0.0);
  }` },
];

const NEAR: Depth = { base: 1420, rise: 20, waves: 1.0, air: 0.04, low: 0.10, pool: 80, soft: 0.8, phase: [2.0, 3.0, 4.4] };
const flat = (base: number, air: number, low: number, pool: number, soft: number): Depth => ({ base, rise: 0, air, low, pool, soft, phase: [0, 0, 0] });
/** A hut, its foot at y, `w` px half its wall; and its smoke. */
function hut(o: Drawn, hearths: Hearth[], d: Depth, X: number, y: number, w: number, seed: number, { door = 0.15, lit = 0.8, smokes = true } = {}): void {
  const { u, W } = o, h = w * 0.62, tall = w * (2.05 + 0.35 * seed);
  o.put(d, X, y, { kind: HUT, half: w * 1.36, tall, seed, a: [w * u, h * u, door, lit], b: [0.30, 0, 0, 0] });
  if (smokes) hearths.push({ x: W - X * u, y: (y - tall * 0.97) * u, size: Math.max(w, 26) * 3.2 * u, air: d.air, seed });
}
const stakes = (o: Drawn, d: Depth, X: number, y: number, half: number, tall: number, step: number, seed: number, light = 0.19): void => o.put(d, X, y, { kind: STAKES, half, tall, seed, a: [step * o.u, 0.36, 0.52, light] });
const hurdle = (o: Drawn, d: Depth, X: number, y: number, half: number, tall: number, seed: number): void => o.put(d, X, y, { kind: HURDLE, half, tall, seed, a: [tall * 0.62 * o.u, 0.48, 0, 0] });
const lookout = (o: Drawn, d: Depth, X: number, y: number, tall: number, seed: number, lean = 0.02): void => o.put(d, X, y, { kind: LOOKOUT, half: tall * 0.34, tall, seed, a: [tall * 0.21 * o.u, tall * 0.13 * o.u, 0.66, 0.16], more: [lean, 0, 0, 0] });
function bracken(o: Drawn, d: Depth, seed: number, step: number, tall: number, thick: (X: number) => number, light = 0.30): void {
  const r = dice(seed);
  for (let X = -20; X < o.wide * 0.86; X += step * (0.5 + 1.3 * r())) { const [a, b, c] = [r(), r(), r()], high = tall * (0.6 + 0.7 * b); if (a < thick(X)) o.put(d, X, o.ground(d, X) / o.u + high * 0.2, { kind: SCRUB, half: high * (1.2 + 2.0 * c), tall: high, seed: c, a: [light, 0, 0, 0] }); }
}

/** 0: a village of round huts in a fold of the land, a thread of smoke from each; 1: a cattle fold of woven hurdles on the dry plain, and a lookout by it. */
function open(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), hearths: Hearth[] = [];
  lea(o, { base: 1150, rise: 50, waves: 0.8, air: 0.74, low: 0.95, pool: 90, soft: 2.6, phase: [1.4 + seat * 2, 1.2, 3.0] }, TURF, 0.3);
  if (seat === 0) {
    lea(o, { base: 1206, rise: 46, waves: 0.8, air: 0.52, low: 0.88, pool: 100, soft: 1.7, phase: [4.4, 0.4, 1.0] }, TURF, 0.36);
    const a = flat(1266, 0.42, 0.70, 60, 1.4), b = flat(1300, 0.30, 0.52, 70, 1.15), c = flat(1340, 0.20, 0.34, 80, 1);
    hut(o, hearths, a, 556, 1254, 25, 0.3, { door: -0.3 }), hut(o, hearths, a, 306, 1258, 23, 0.8, { smokes: false }), hut(o, hearths, a, 470, 1250, 21, 0.55, { smokes: false });
    lea(o, { base: 1258, rise: 10, waves: 0.8, air: 0.34, low: 0.56, pool: 60, soft: 1.3, phase: [1.0, 2.4, 1.0] }, TURF, 0.40);
    hut(o, hearths, b, 622, 1296, 35, 0.12, { door: 0.3, smokes: false }), hut(o, hearths, b, 384, 1292, 37, 0.66), hut(o, hearths, b, 940, 1298, 34, 0.4, { door: -0.2 });
    lea(o, { base: 1300, rise: 10, waves: 0.8, air: 0.24, low: 0.40, pool: 60, soft: 1.1, phase: [3.0, 0.4, 2.0] }, TURF, 0.42);
    hut(o, hearths, c, 486, 1344, 52, 0.45, { door: -0.12 }), hurdle(o, { ...c, air: 0.17 }, 330, 1348, 84, 26, 0.3), hurdle(o, { ...c, air: 0.18 }, 640, 1346, 60, 24, 0.7);
    lea(o, { base: 1346, rise: 8, waves: 0.8, air: 0.15, low: 0.30, pool: 60, soft: 1, phase: [1.0, 1.4, 0.3], rough: 4 }, TURF, 0.42);
  } else {
    const plain: Depth = { base: 1212, rise: 14, waves: 0.7, air: 0.46, low: 0.12, pool: 210, soft: 1.4, phase: [3.6, 0.4, 1.0] };
    const far = flat(1214, 0.58, 0.72, 40, 1.7);
    // Somebody lives over there: three smokes.
    hut(o, hearths, far, 700, 1212, 12, 0.3, { lit: 0.5 }), hut(o, hearths, far, 664, 1213, 10, 0.7, { lit: 0.4, smokes: false }), hut(o, hearths, far, 1020, 1210, 12, 0.5, { lit: 0.5 });
    lea(o, plain, TURF, 0.42), Object.assign(o.things.at(-1)!, { foot: 1430 * o.u });
    const back = flat(1286, 0.25, 0.32, 40, 1.1), front = flat(1330, 0.17, 0.24, 50, 1);
    lookout(o, { ...back, air: 0.22 }, 262, 1296, 214, 0.4);
    // The fold, seen from a little above: its far side, its ends, and the side one could lean on.
    hurdle(o, back, 456, 1290, 150, 30, 0.2), hurdle(o, { ...back, air: 0.21 }, 624, 1306, 34, 36, 0.5), hurdle(o, { ...back, air: 0.21 }, 300, 1306, 26, 36, 0.8);
    hurdle(o, front, 566, 1334, 104, 46, 0.6), hurdle(o, front, 330, 1334, 62, 46, 0.1);
    bracken(o, { ...plain, base: 1330, rise: 0, air: 0.15, low: 0.2 }, 1301, 170, 22, (X) => (X > 230 && X < 690 ? 0 : 0.6));
  }
  lea(o, { base: 1392, rise: 22, waves: 0.8, air: 0.10, low: 0.24, pool: 80, soft: 0.9, phase: [4.1 + seat, 1.0, 0.3], rough: 5 }, TURF, 0.36);
  bracken(o, { base: 1398, rise: 22, waves: 0.8, air: 0.08, low: 0.18, pool: 80, soft: 0.9, phase: [4.1 + seat, 1.0, 0.3] }, 1303 + seat, 130, 30, (X) => 0.35 + 0.35 * Math.sin(X * 0.007 + seat), 0.24);
  lea(o, { ...NEAR, phase: [2.0 + seat, 3.0, 4.4] }, TURF, 0.24), grass(o, 1307 + seat, 70, (X) => 0.55 + 0.45 * Math.sin(X * 0.0051 + seat * 2));
  return { things: o.things, hearths };
}

/** Before the stockade: raw stakes on a bank of earth, a gate that stands open, a lookout over it, thatch and smoke behind. */
function town(W: number, H: number): Made {
  const o = new Drawn(W, H), hearths: Hearth[] = [];
  lea(o, { base: 1150, rise: 50, waves: 0.8, air: 0.74, low: 0.95, pool: 90, soft: 2.6, phase: [3.4, 1.2, 3.0] }, TURF, 0.3);
  const a = flat(1270, 0.50, 0.74, 110, 1.7), b = flat(1290, 0.38, 0.60, 110, 1.4);
  hut(o, hearths, a, 640, 1262, 58, 0.3), hut(o, hearths, a, 214, 1262, 52, 0.7, { smokes: false }), hut(o, hearths, a, 1080, 1262, 56, 0.2), hut(o, hearths, { ...b, base: 1330 }, 430, 1330, 74, 0.55, { door: 0, lit: 1 }), hut(o, hearths, b, 830, 1276, 62, 0.9, { smokes: false });
  const wall = flat(1322, 0.22, 0.38, 100, 1.1), mound: Depth = { base: 1326, rise: 14, waves: 0.9, air: 0.18, low: 0.30, pool: 80, soft: 1.05, phase: [1.0, 2.0, 0.3], rough: 6 };
  lookout(o, { ...wall, air: 0.24 }, 676, 1318, 300, 0.4, -0.02);
  stakes(o, wall, 1490, 1332, 970, 118, 17, 0.31), stakes(o, wall, 80, 1332, 254, 112, 17, 0.77);
  // Its gate: two heavy posts, a pole across, and through it one sees a hearth.
  o.put({ ...wall, air: 0.17 }, 428, 1336, { kind: GATE, half: 140, tall: 186, seed: 0.3, a: [94 * o.u, 10 * o.u, 0.84, 0.16] });
  lea(o, mound, TURF, 0.40);
  lea(o, { base: 1384, rise: 18, waves: 0.8, air: 0.10, low: 0.24, pool: 80, soft: 0.9, phase: [4.1, 1.0, 0.3], rough: 5 }, TURF, 0.36);
  bracken(o, { base: 1390, rise: 18, waves: 0.8, air: 0.08, low: 0.18, pool: 80, soft: 0.9, phase: [4.1, 1.0, 0.3] }, 1311, 150, 26, (X) => (X > 300 && X < 560 ? 0 : 0.5), 0.24);
  lea(o, NEAR, TURF, 0.24), grass(o, 1313, 50, (X) => (X > 330 && X < 540 ? 0.2 : 0.7));
  return { things: o.things, hearths };
}

/** 0: a hill with rings of earth round it and a stockade on its flat top; 1: hills whose rock comes through along their backs. */
function heights(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o, hearths: Hearth[] = [];
  lea(o, { base: 1120, rise: 90, waves: 0.9, air: 0.74, low: 0.96, pool: 130, soft: 2.8, phase: [2.2 + seat, 0.9, 1.4] }, TURF, 0.3);
  if (seat === 0) {
    lea(o, { base: 1200, rise: 70, waves: 0.9, air: 0.56, low: 0.93, pool: 120, soft: 1.8, phase: [0.4, 2.2, 0.3] }, TURF, 0.36);
    const d = flat(1340, 0.32, 0.72, 200, 1.25), top = 1350 - 236 * 0.955;
    hut(o, hearths, { ...d, air: 0.34, low: 0.36 }, 446, top + 8, 27, 0.3, { smokes: false }), hut(o, hearths, { ...d, air: 0.34, low: 0.36 }, 372, top + 8, 23, 0.7, { smokes: false });
    stakes(o, { ...d, air: 0.28, low: 0.32 }, 404, top + 10, 108, 34, 8.5, 0.4, 0.18);
    o.put(d, 404, 1350, { kind: RINGS, half: 840, tall: 236, seed: 0.3, a: [0.42, 0.15, 4, 0] });
    lea(o, { base: 1352, rise: 40, waves: 0.8, air: 0.16, low: 0.40, pool: 110, soft: 1, phase: [3.4, 1.7, 0.8], rough: 5 }, TURF, 0.40);
  } else {
    const spine = (d: Depth, X: number, y: number, half: number, tall: number, seed: number, lean: number): void => o.put(d, X, y, { kind: SPINE, half, tall, seed, a: [0.18, tall * 0.42 * u, lean, 0] });
    const a: Depth = { base: 1230, rise: 130, waves: 0.8, air: 0.52, low: 0.90, pool: 170, soft: 1.7, phase: [2.6, 2.2, 0.3] }, b: Depth = { base: 1330, rise: 170, waves: 0.75, air: 0.30, low: 0.70, pool: 190, soft: 1.2, phase: [0.5, 1.2, 2.6], rough: 6 };
    const back = (d: Depth, all: readonly (readonly [number, number, number, number])[]): void => { for (const [X, half, tall, s] of all) spine({ ...d, air: d.air * 0.86, low: d.low * 0.7 }, X, o.ground(d, X) / u + tall * 0.34, half, tall, s, 0.35); };
    lea(o, a, TURF, 0.40);
    back(b, [[440, 210, 128, 0.35], [250, 100, 60, 0.6], [1500, 240, 100, 0.75]]), lea(o, b, TURF, 0.42);
    bracken(o, { ...b, air: 0.24, low: 0.5, base: b.base + 60 }, 1321, 120, 20, () => 0.5);
    lea(o, { base: 1388, rise: 60, waves: 0.8, air: 0.14, low: 0.36, pool: 110, soft: 0.95, phase: [3.4, 1.7, 0.8], rough: 5 }, TURF, 0.38);
  }
  lea(o, { ...NEAR, phase: [0.4 + seat, 2.8, 1.1] }, TURF, 0.24), grass(o, 1331 + seat, 56, (X) => 0.5 + 0.5 * Math.sin(X * 0.0049 + seat));
  return { things: o.things, hearths };
}

/** The Glanduin where it is half river and half reeds: beds of them one behind the other, a weir of rods, and a boat that is one hollow trunk. */
function water(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o, at = SHORE * 1440, r = dice(1341);
  lea(o, { base: at - 40, rise: 50, waves: 0.8, air: 0.72, low: 0.95, pool: 80, soft: 2.6, phase: [0.8, 1.2, 0.9] }, TURF, 0.32);
  o.things.push({ kind: WATER, x: W / 2, y: H, half: W / 2 + 20, tall: H * (1 - SHORE), seed: 0, soft: 1.6, air: 0.96, low: 0.12, foot: H, pool: 1 });
  // A bed: reeds as thick as they will stand, higher in its middle; all of them bow the same way.
  const bed = (X0: number, y: number, half: number, tall: number, k: number, air: number): void => {
    const d = flat(y, air, Math.min(0.9, air + 0.16), tall * 0.7, 0.8 + air * 1.6);
    for (const mirror of [true, false]) o.put(d, X0, y + 3, { kind: SCRUB, half: half * 1.04, tall: tall * 0.34, seed: (X0 * 0.013) % 1, a: [0.20, 0, 0, 0], mirror, ...(mirror ? { soft: 3 * u } : {}) });
    for (let i = 0; i < k; i++) { const g = r() * 2 - 1, high = tall * (0.62 + 0.5 * r()) * Math.sqrt(1 - 0.8 * g * g), lean = -high * (0.08 + 0.26 * r()); o.put(d, X0 + g * half, y + 2, { kind: REED, half: Math.abs(lean) + 9, tall: high, seed: r(), a: [lean * u, (r() - 0.5) * 4 * u, (0.7 + 1.5 * (1 - air) * (tall / 130)) * u, r() < 0.22 ? 1 : 0] }); }
  };
  bed(980, at + 6, 260, 40, 60, 0.60), bed(330, at + 6, 190, 36, 46, 0.62);
  bed(1330, at + 36, 300, 74, 60, 0.42), bed(690, at + 30, 120, 66, 34, 0.44), bed(120, at + 34, 150, 70, 36, 0.42);
  // The weir goes out from the reeds, bent, and one post stands by itself: there the boat lies.
  const w = flat(at + 84, 0.24, 0.32, 40, 1);
  for (const mirror of [true, false]) { o.put(w, 646, at + 84, { kind: HURDLE, half: 110, tall: 34, seed: 0.4, a: [21 * u, 0.30, 0, 0], mirror }); o.put({ ...w, air: 0.18, low: 0.24 }, 400, at + 112, { kind: BOAT, half: 96, tall: 25, seed: 0.4, mirror }); o.put({ ...w, air: 0.18 }, 262, at + 112, { kind: STAKES, half: 5, tall: 62, seed: 0.3, a: [11 * u, 0, 0, 0.16], mirror }); }
  bed(70, at + 150, 150, 150, 40, 0.16), bed(960, at + 170, 200, 170, 50, 0.13);
  o.hill({ ...NEAR, base: 1432, rise: 10, rough: 10 }), grass(o, 1343, 70, (X) => 0.5 + 0.5 * Math.sin(X * 0.006 + 1));
  return { things: o.things };
}

/** 0: pines with all their dead boughs, two of them down and hung up in the others; 1: where they fell their wood: stumps, and a pile of trunks. */
function* wood(o: Grown, seat: number): Generator<void, void> {
  const r = dice(1351 + seat * 17), rows = dice(1381 + seat), at = [400, 392][seat]!, green = 0;
  /** A pine that has stood close to others: a trunk with a bend in it, and dead boughs all the way down, thin and many. */
  const pine = (f: Off, X: number, y: number, w: number, q: () => number, rich: number, up = 1): void => {
    const point = o.trunk(f, X, y, (y + 60) * up, w, w * (0.7 + 0.8 * q()), w * 0.8, 0, (q() - 0.5) * 120, q);
    if (rich > 0) o.behind(1, () => { for (let i = 0; i < 9 * rich; i++) { const [x, yy, ww] = point(0.16 + 0.80 * q()), s = q() < 0.5 ? -1 : 1, long = (24 + w * 3.2) * (0.35 + q()); const end = o.bough(f, x, yy, s * long, long * (0.35 * q() - 0.12), ww * 0.17, 0.45, -s * long * 0.12, long * 0.05, q()); if (q() < 0.6) { const [bx, by] = end(0.5); o.bough(f, bx, by, s * long * 0.3, -long * 0.22 * q(), ww * 0.07, 0.35, 2, 1, q()); } } });
  };
  const row = (f: Off, step: number, w: number, rich: number, free: number): void => { for (let X = step * 0.2; X < o.wide * 0.72; X += step * (0.35 + 1.35 * rows())) if (Math.abs(X - at) > free) pine(f, X, f.foot + 26 * (rows() - 0.5), w * (0.6 + 0.8 * rows()), rows, rich); };
  row({ air: 0.86, low: 1, foot: 1170, pool: 320, soft: 2.5 }, seat ? 80 : 58, 8, 0, seat ? 60 : 16);
  yield;
  row({ air: 0.68, low: 0.99, foot: 1225, pool: 320, soft: 1.8 }, seat ? 190 : 125, 13, 0.4, seat ? 170 : 40);
  yield;
  const mid: Off = { air: 0.36, low: 0.86, foot: 1320, pool: 280, soft: 1.15 }, near: Off = { air: 0.05, low: 0.24, foot: 1440, pool: 160, soft: 0.8 };
  const t1 = [1.2, 0.5, 3.1] as const, my = o.line(1300, 26, 1.0, t1), t2 = [0.6, 2.9, 1.7] as const, y = o.line(1396, 24, 1.2, t2);
  for (const [X, w] of seat ? ([[776, 20], [60, 19], [1120, 22], [1420, 24]] as const) : ([[590, 19], [668, 14], [212, 20], [900, 23], [1240, 21]] as const)) pine(mid, X, my(X) + 28, w, r, 1), yield;
  const stump = (f: Off, X: number, yy: number, w: number, tall: number): void => { for (const s of [-1, 1]) o.bough(f, X - s * w * 0.6, yy - w * 0.5, s * w * 1.5, w * 0.6, w * 0.5, w * 0.08, s * w * 0.2, 1, r()); o.bough(f, X, yy + 20, 0, -tall - 20, w * 1.12, w, 0, 0.6, r(), 0.3); o.bough(f, X + w * 0.86, yy - tall, w * 1.72, 0, w * 0.24, w * 0.2, 0, 0.5, r(), 1); };
  if (seat) for (const [X, w, tall] of [[604, 15, 36], [300, 14, 30], [250, 17, 40], [905, 16, 34]] as const) stump({ ...mid, air: 0.30, low: 0.62 }, X, my(X) + 14, w, tall);
  o.ground(mid, 1300, 26, 1.0, 14, t1, green), tufts(o, mid, my, rows, 110, 20, green);
  yield;
  if (seat) {
    // The pile, seen a little from its end: every log another thickness and length, its sawn end towards one, the rest of it going back to the right.
    const f: Off = { air: 0.17, low: 0.34, foot: 1410, pool: 150, soft: 0.95 };
    for (const [X, yy, w, long] of [[650, 1380, 25, 262], [596, 1386, 20, 300], [546, 1379, 27, 236], [490, 1387, 19, 214], [436, 1383, 23, 176], [621, 1340, 19, 250], [573, 1336, 24, 284], [517, 1344, 18, 190], [466, 1341, 21, 206], [596, 1299, 18, 226], [548, 1296, 21, 170]] as const) {
      const up = -long * (0.14 + 0.05 * r());
      o.bough(f, X, yy, long, up, w, w * 0.80, 4 * (r() - 0.5), 1.4, r(), 0.10), o.put({ ...f, air: 0.13, low: 0.24 }, SAWN, X + 1, yy + w, w * 0.66, w * 2, r(), [1]);
    }
    // One has rolled off it.
    o.bough(f, 742, 1404, 120, 22, 17, 13, 2, 1.4, r(), 0.10), o.put({ ...f, air: 0.13, low: 0.24 }, SAWN, 743, 1421, 13, 34, r(), [1]);
    yield;
    stump(near, 214, y(214) + 12, 34, 60), stump({ ...near, air: 0.08 }, 716, y(716) + 10, 26, 40), stump(near, 1060, y(1060) + 10, 32, 56);
  } else {
    // Two that have come down and hang in the others, and dry fern as high as one's knee.
    const f: Off = { air: 0.17, low: 0.40, foot: 1420, pool: 170, soft: 0.95 };
    for (const [X, yy, dx, dy, w] of [[640, 1404, 470, -560, 13], [1040, 1410, -330, -640, 15]] as const) { const end = o.bough(f, X, yy, dx, dy, w, w * 0.35, 14, 6, r()); for (let i = 0; i < 9; i++) { const [x, y0] = end(0.2 + 0.75 * r()), l = 26 + 44 * r(); o.bough(f, x, y0, (r() - 0.5) * l, l * (r() < 0.7 ? 0.8 : -0.5), 2.4, 0.5, 4, 2, r()); } }
    tufts(o, { ...near, air: 0.12, low: 0.32 }, (X) => y(X) - 6, rows, 60, 62, green);
  }
  yield;
  for (const [X, w] of seat ? ([[-10, 34], [1300, 38]] as const) : ([[738, 40], [92, 33], [1330, 38]] as const)) pine(near, X, y(X) + 36, w, r, 1.3), yield;
  o.ground(near, 1396, 24, 1.2, 16, t2, green);
  for (const X of seat ? [214, 716, 1300] : [738, 92, 1330]) heap(o, near, X, y(X) + 8, 34, r(), green);
  tufts(o, near, y, rows, 70, 34, green);
}

type Three = [number, number, number];
/** Rust: the light is that of an evening that has smoke in it. */
const RUST = { tint: [1.40, 1.0, 0.84] as Three, near: [2.55, 1.26, 0.78] as Three, haze: 0.84, sway: 5, lamps: 0.9, lamp: [1, 0.46, 0.16] as Three, flicker: true, smoke: [1, 1.0, 0] as const, night: [1.25, 0.6] as const, from: 0.58, to: 0.82 };
const over = (X: number) => (W: number, H: number): [number, number][] => [[W - (X * H) / 1440, W]];

export const dunland: Zone = {
  id: 'dunland',
  shapes: SHAPES,
  scenes: {
    town: { ...RUST, make: town, top: 0.5, above: over(900), best: [430], say: 'a stockade of raw stakes, its gate open, a lookout of crooked poles, thatch and smoke behind' },
    open: { ...RUST, make: open, seats: 2, best: [440, 420], say: 'round huts of wattle, a thread of smoke from each; a fold of woven hurdles and a lookout' },
    heights: { ...RUST, make: heights, seats: 2, above: over(1000), top: 0.5, best: [404, 400], from: 0.52, nightly: 0.44, say: 'a hill with rings of earth round it and a stockade on its top; hills whose rock comes through along their backs' },
    water: { ...RUST, make: water, best: [440], from: 0.60, to: 0.79, haze: 0.90, tint: [1.22, 1.02, 0.90], near: [2.2, 1.40, 0.86], lamps: undefined, water: true, say: 'the Glanduin among its reed beds, a weir of rods, a boat made of one trunk' },
    wood: { grow: wood, like: 'mirk', webs: 0, seats: 2, best: [400, 440], within: [410, 1090, 330, 220], tint: { far: [1.60, 0.98, 0.74], lit: [1.7, 1.05, 0.80], leaf: [1.3, 0.8, 0.5], glow: [2.3, 1.20, 0.74] }, say: 'pines with all their dead boughs, two of them down and hung up in the others; stumps, and a pile of trunks' },
  },
};
