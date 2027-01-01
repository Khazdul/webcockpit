// The vale of the Great River: more water than land, and more sky than both. Anduin so wide that its other shore is a breath on the haze, a bar of sand, a heron; wild geese in the meadows. At the
// Gladden the banks are yellow with irises. The Wold has no tree and no hill to speak of: pale dry grass, the shadows of clouds that go over it, and far off the dark edge of a wood.

import { REED, type Shape, WATER } from '../draw';
import { GRASS, type Grown, LEAVES, type Off } from '../grown';
import { grass } from '../places';
import { type Depth, Drawn, type Made, SHORE, dice } from '../scenes';
import { heap, tufts } from '../woods';
import { hanger, wooded } from './ruin';
import { lea, turf } from './turf';
import type { Zone } from './zone';

const TURF = 32, IRIS = 33, HERON = 34, BAR = 35, WOLD = 36, GOOSE = 37, WOOD = 38;
const SHAPES: readonly Shape[] = [
  turf(TURF), hanger(WOOD),
  // Yellow irises: a sheaf of blades like swords, and among them stalks that carry a flower each: one petal up, two that hang. a: how many flowers (0 to 1); how light the blades are.
  { kind: IRIS, name: 'iris', glsl: `
  vec3 iris() {
    float W = vBox.z, H = vBox.w, seed = vHow.y, u = uSize.y / 1440.0, c = W / 5.0, a = 0.0, tone = 0.0; if (q.y < 0.0) return vec3(0.0);
    for (int i = 0; i < 11; i++) {
      vec2 h = hash2(vec2(float(i) + 1.0, seed * 91.0)); float x0 = (float(i) / 10.0 - 0.5) * W * 1.25 + (h.x - 0.5) * c * 0.8, tall = H * (0.55 + 0.34 * h.y), t = q.y / tall, lean = (x0 / W) * 0.42 + (h.y - 0.5) * 0.16;
      float d = H * 0.030 * pow(max(1.0 - t, 0.0), 0.60) * step(t, 1.0) + 0.3 - abs(q.x - x0 - lean * q.y * (0.45 + 0.75 * t)); float on = cov(d) * step(t, 1.0); tone = mix(tone, vA.y * (0.70 + 0.6 * h.x), on); a = max(a, on);
    }
    for (int i = 0; i < 5; i++) {
      vec2 h = hash2(vec2(float(i) + 31.0, seed * 47.0)); if (h.x > vA.x + 0.05) continue;
      float x0 = (float(i) / 4.0 - 0.5) * W * 0.95 + (h.y - 0.5) * c, tall = H * (0.74 + 0.20 * fract(h.x * 7.0 + h.y)), lean = (x0 / W) * 0.30, x = q.x - x0 - lean * q.y; float stalk = cov(H * 0.0085 + 0.25 - abs(x)) * step(q.y, tall); tone = mix(tone, vA.y, stalk * (1.0 - step(0.5, a))); a = max(a, stalk);
      // (Each turned its own way: from the side one sees one fall and not the other; some are still in bud. Two standards lean on each other, three falls hang, and all of it is thin, and lighter at its edges.)
      float k = fract(h.y * 13.0 + h.x * 3.0), turn = lean * 0.9 + (h.y - 0.5) * 0.9, big = H * (0.080 + 0.022 * k), face = (fract(h.x * 17.0) - 0.5) * 1.5; vec2 p = (q - vec2(x0 + lean * tall, tall)) / big; p = vec2(p.x * cos(turn) - p.y * sin(turn), p.x * sin(turn) + p.y * cos(turn)); float side = step(0.0, p.x) * 2.0 - 1.0, wide = clamp(1.0 + side * face, 0.30, 1.35), f, sheer; vec2 m = vec2(abs(p.x) / wide, p.y);
      p += 0.10 * (vec2(noise(p * 0.21 + h).r, noise(p * 0.21 + h.yx).g) - 0.5) * 2.0;
      if (k < 0.30) { f = 1.0 - length((p - vec2(0.02 * sin(p.y * 4.0), 0.35)) / vec2(0.17 * (1.1 - 0.5 * p.y), 0.62)); sheer = 0.94; }
      else {
        float up = 1.0 - length((m - vec2(0.13 + 0.12 * m.y, 0.50)) / vec2(0.20, 0.52)), fall = 1.0 - length((m - vec2(0.50, 0.12 - 0.70 * m.x * m.x)) / vec2(0.54, 0.24)), mid = 1.0 - length((p - vec2(0.30 * face, -0.34)) / vec2(0.24, 0.42));
        f = max(up, max(fall, mid)); sheer = mix(1.03, 0.90, sat(f * 1.6)) - 0.05 * step(up, max(fall, mid));
      }
      f = smoothstep(-0.16, 0.22, f); tone = mix(tone, sheer, f); a = max(a, f);
    }
    return vec3(a * smoothstep(0.0, H * 0.05, q.y), tone, 0.0);
  }` },
  // A heron, that stands and waits: a grey back like a cloak, a neck drawn in and out again, a long bill. a: which way it looks (-1, 1).
  { kind: HERON, name: 'heron', glsl: `
  float heronLimb(vec2 p, vec2 a, vec2 b, float r0, float r1) { vec2 v = b - a; float t = sat(dot(p - a, v) / dot(v, v)); return mix(r0, r1, t) - length(p - a - v * t); }
  vec3 heron() {
    float H = vBox.w; vec2 p = q / H; p.x *= vA.x;
    vec2 b = p - vec2(-0.02, 0.47); b = vec2(b.x * 0.80 + b.y * 0.60, -b.x * 0.60 + b.y * 0.80); float body = (1.0 - length(b / vec2(0.185, 0.088 - 0.10 * b.x))) * 0.08;
    float d = max(body, heronLimb(p, vec2(-0.08, 0.40), vec2(-0.21, 0.27), 0.040, 0.008)); d = max(d, heronLimb(p, vec2(0.075, 0.55), vec2(0.125, 0.69), 0.045, 0.026)); d = max(d, heronLimb(p, vec2(0.125, 0.69), vec2(0.055, 0.80), 0.026, 0.021)); d = max(d, heronLimb(p, vec2(0.055, 0.80), vec2(0.090, 0.915), 0.021, 0.024));
    d = max(d, heronLimb(p, vec2(0.090, 0.915), vec2(0.150, 0.925), 0.034, 0.020)); d = max(d, heronLimb(p, vec2(0.150, 0.922), vec2(0.330, 0.895), 0.017, 0.002)); d = max(d, heronLimb(p, vec2(0.085, 0.935), vec2(-0.045, 0.905), 0.011, 0.002));
    d = max(d, max(heronLimb(p, vec2(0.005, 0.42), vec2(0.030, 0.0), 0.011, 0.008), heronLimb(p, vec2(-0.040, 0.42), vec2(-0.045, 0.0), 0.011, 0.008)));
    return vec3(cov(d * H) * step(-0.01, p.y), 0.11, 0.0);
  }` },
  // A bar of sand, long and flat, its ends thin out in the water. a: how light.
  { kind: BAR, name: 'sandbar', glsl: `
  vec3 sandbar() {
    float k = q.x / vBox.z, seed = vHow.y, body = pow(max(1.0 - k * k, 0.0), 0.8) * (0.62 + 0.38 * noise(vec2(k * 0.32 + seed, 0.2)).r), top = vBox.w * body;
    return vec3(cov(top - q.y) * smoothstep(-1.0, 2.0, q.y) * smoothstep(0.0, 0.10, body), vA.x * (0.95 + 0.12 * (noise(vec2(k * 2.0, q.y / vBox.w * 0.3 + seed)).g - 0.4)), 0.0);
  }` },
  // The Wold: pale grass in long swells, and the shadows of clouds on it, soft at their edges, lying longer the farther off they are. a, b: as the ground's; more: how light it is, how deep the shadows are, where they are.
  { kind: WOLD, name: 'wold', glsl: `
  vec3 wold() {
    float u = vB.w, X = (uSize.x - (vBox.x + q.x)) / u, d = vBox.w * 0.5 + vA.x * (0.5 * sin(X * 0.0021 * vA.y + vB.x) + 0.3 * sin(X * 0.0053 * vA.y + vB.y) + 0.2 * sin(X * 0.0113 * vA.y + vB.z)) - q.y; if (d < -4.0) return vec3(0.0);
    float down = max(d, 0.0) / u, v = log(1.0 + down * 0.030), p = vMore.w * 6.3, n = 0.6 * sin(X * 0.0032 / (0.55 + 0.40 * v) + 1.1 * sin(v * 1.9 + p) + p * 3.0) + 0.5 * sin(v * 2.1 + X * 0.0009 + p * 5.0) + 0.25 * sin(X * 0.0085 / (0.55 + 0.40 * v) + p), shade = smoothstep(0.05, 0.55, n);
    float blades = noise(vec2(X * 0.0085 / (0.4 + v), v * 7.0)).g - 0.4, wide = noise(vec2(X * 0.0011 + down * 0.0007, v * 1.4 + vB.y)).g - 0.4;
    return vec3(cov(d), vMore.y * (1.0 + 0.16 * blades + 0.22 * wide) * (1.0 - vMore.z * shade) * smoothstep(-2.0, 5.0, down), 0.0);
  }` },
  // A wild goose on the ground, no larger than it is out there. a: which way it looks (-1, 1); how far its neck is down (0: up and watching, 1: in the grass); how light; whether it lies (1) or stands. more.x: how it tilts.
  { kind: GOOSE, name: 'goose', glsl: `
  float gooseLimb(vec2 p, vec2 a, vec2 b, float r0, float r1) { vec2 v = b - a; float t = sat(dot(p - a, v) / dot(v, v)); return mix(r0, r1, t) - length(p - a - v * t); }
  vec3 goose() {
    float H = vBox.w, n = vA.y; vec2 p = q / H; p.x *= vA.x; p.y += 0.20 * vA.w; float tilt = 0.16 * n - 0.06; vec2 b = p - vec2(-0.08, 0.42); b = vec2(b.x - tilt * b.y, b.y + tilt * b.x);
    float d = (1.0 - length(b / vec2(0.40, 0.185 + 0.07 * b.x))) * 0.17; d = max(d, gooseLimb(p, vec2(-0.40, 0.47 + 0.05 * n), vec2(-0.56, 0.50 + 0.07 * n), 0.055, 0.015));
    vec2 k = mix(vec2(0.33, 0.70), vec2(0.46, 0.40), n), h = mix(vec2(0.36, 0.93), vec2(0.58, 0.10), n); d = max(d, gooseLimb(p, vec2(0.18, 0.46), k, 0.115, 0.055)); d = max(d, gooseLimb(p, k, h, 0.055, 0.050)); d = max(d, gooseLimb(p, h, h + mix(vec2(0.14, -0.03), vec2(0.05, -0.10), n), 0.050, 0.012));
    if (vA.w < 0.5) d = max(d, max(gooseLimb(p, vec2(0.02, 0.26), vec2(0.03, 0.0), 0.024, 0.018), gooseLimb(p, vec2(-0.08, 0.26), vec2(-0.11, 0.0), 0.024, 0.018)));
    float sod = 0.04 + 0.16 * noise(vec2(q.x / uSize.y * 40.0, vHow.y)).g + 0.20 * vA.w; return vec3(cov(d * H) * smoothstep(sod - 0.04, sod + 0.04, p.y), vA.z, 0.0);
  }` },
];

const NEAR: Depth = { base: 1420, rise: 18, waves: 1, air: 0.05, low: 0.10, pool: 80, soft: 0.8, phase: [2.0, 3.0, 4.4] };
const water_ = (o: Drawn, W: number, H: number, down = 0): void => void o.things.push({ kind: WATER, x: W / 2, y: H, half: W / 2 + 20, tall: H * (1 - SHORE) - down * o.u, seed: 0, soft: 1.6, air: 0.94, low: 0.10, foot: H, pool: 1 });
/** Rushes at one's feet, in clumps. */
function rushes(o: Drawn, seed: number, tall: number, at: readonly (readonly [number, number, number])[]): void {
  const r = dice(seed), near = { air: 0.07, low: 0.12, pool: 60, soft: 0.9, base: 1430 };
  for (const [X0, n, wide] of at) for (let i = 0; i < n; i++) {
    const g = r() + r() - 1, lean = (r() - 0.35) * 30 + g * 16, high = tall * (0.5 + 0.6 * r()) * (1 - 0.45 * Math.abs(g));
    o.put({ ...NEAR, ...near }, X0 + g * wide, 1434, { kind: REED, half: Math.abs(lean) + 14, tall: high, seed: r(), a: [lean * o.u, (r() - 0.5) * 5 * o.u, (1.6 + 1.2 * r()) * o.u, r() < 0.14 ? 1 : 0] });
  }
}
const irises = (o: Drawn, d: Depth, at: readonly (readonly [number, number, number, number])[]): void => {
  for (const [X, y, high, many] of at) { const tall = high * 0.67; o.put({ ...d, base: y }, X, y, { kind: IRIS, half: tall * 0.50, tall, seed: (X * 0.137) % 1, a: [many, 0.30, 0, 0] }); }
};
const wold = (o: Drawn, d: Depth, light: number, shade: number, where: number): void => { o.hill(d); Object.assign(o.things.at(-1)!, { kind: WOLD, more: [0, light, shade, where] }); };
/** The dark edge of a wood, far off: one long low mass, and it ends. */
const edge = (o: Drawn, base: number, air: number, phase: readonly [number, number, number]): void => {
  const d: Depth = { base, rise: 9, waves: 0.8, air, low: air + 0.10, pool: 40, soft: 1.8, phase };
  wooded(o, d, WOOD, 15, 0.10, 0.6);
};

/** 0: the meadows by the river, and wild geese in them; 1 (Gladden): irises, and mist over the wet land; 2 (the Wold): grass and the shadows of clouds. */
function open(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o;
  if (seat === 2) {
    o.hill({ base: 1148, rise: 16, waves: 0.6, air: 0.82, low: 0.96, pool: 70, soft: 2.6, phase: [0.6, 1.2, 3.0] }), edge(o, 1176, 0.50, [1.2, 2.0, 0.4]);
    wold(o, { base: 1190, rise: 12, waves: 0.6, air: 0.52, low: 0.46, pool: 90, soft: 1.6, phase: [2.6, 0.4, 1.0] }, 0.72, 0.55, 0.21);
    wold(o, { base: 1246, rise: 30, waves: 0.6, air: 0.30, low: 0.24, pool: 140, soft: 1.2, phase: [4.4, 4.0, 2.2] }, 0.74, 0.62, 0.47);
    wold(o, { base: 1356, rise: 34, waves: 0.7, air: 0.12, low: 0.14, pool: 90, soft: 0.95, phase: [1.2, 1.0, 0.3] }, 0.70, 0.62, 0.83);
    lea(o, { ...NEAR, base: 1424 }, TURF, 0.34), grass(o, 1803, 66, (X) => 0.6 + 0.4 * Math.sin(X * 0.0051));
    return { things: o.things };
  }
  o.hill({ base: 1150, rise: 16, waves: 0.6, air: 0.82, low: 0.96, pool: 70, soft: 2.6, phase: [0.6 + seat, 1.2, 3.0] });
  if (seat === 0) {
    // The river, as one sees it from its meadows: a bright line, and a second where it bends back.
    edge(o, 1188, 0.64, [3.2, 2.0, 0.4]);
    lea(o, { base: 1186, rise: 4, waves: 0.6, air: 0.58, low: 0.62, pool: 30, soft: 1.7, phase: [1.4, 4.0, 2.2] }, TURF, 0.50);
    o.put({ ...NEAR, base: 1206, air: 0.30, low: 0.32, soft: 1.5 }, 420, 1206, { kind: BAR, half: 1100, tall: 26, seed: 0.2, a: [1.12, 0, 0, 0] });
    const d: Depth = { base: 1218, rise: 10, waves: 0.8, air: 0.38, low: 0.14, pool: 200, soft: 1.2, phase: [2.4, 4.0, 2.2] };
    lea(o, d, TURF, 0.56, 0.25);
    for (const [X, y, tall, way, down, lies, tilt, tone] of [[300, 1238, 31, 1, 0, 0, 0.04, 0.10], [352, 1246, 33, -1, 1, 0, 0, 0.11], [388, 1240, 28, 1, 0.12, 1, 0, 0.10], [466, 1250, 34, -1, 0.42, 0, -0.06, 0.12], [1064, 1240, 30, 1, 0.9, 0, 0.05, 0.11], [1110, 1236, 29, -1, 0.05, 0, 0, 0.10]] as const) o.put({ ...d, base: y, air: 0.20, low: 0.24, pool: 30, soft: 1 }, X, y, { kind: GOOSE, half: tall * 0.75, tall, seed: (X * 0.173) % 1, a: [way, down, tone, lies], more: [tilt, 0, 0, 0] });
    lea(o, { base: 1394, rise: 14, waves: 0.9, air: 0.08, low: 0.14, pool: 70, soft: 0.9, phase: [2.4, 1.0, 0.3] }, TURF, 0.46);
  } else {
    const b: Depth = { base: 1212, rise: 12, waves: 0.7, air: 0.52, low: 0.80, pool: 60, soft: 1.5, phase: [1.4, 4.0, 2.2] };
    edge(o, 1190, 0.66, [0.4, 1.0, 2.4]), lea(o, b, TURF, 0.46);
    const d: Depth = { base: 1286, rise: 14, waves: 0.8, air: 0.26, low: 0.44, pool: 80, soft: 1.1, phase: [3.4, 0.6, 1.3] };
    irises(o, { ...d, air: 0.32, low: 0.44, pool: 40 }, [[200, 1300, 62, 0.8], [246, 1306, 50, 0.6], [470, 1300, 56, 0.7], [520, 1308, 66, 0.9], [900, 1300, 60, 0.7], [1180, 1304, 64, 0.9], [1240, 1300, 48, 0.6]]), lea(o, d, TURF, 0.46);
    lea(o, { base: 1372, rise: 16, waves: 0.8, air: 0.12, low: 0.24, pool: 80, soft: 0.95, phase: [5.1, 1.0, 0.3] }, TURF, 0.44);
    irises(o, { ...NEAR, air: 0.09, low: 0.14, pool: 60 }, [[312, 1432, 168, 0.95], [404, 1436, 196, 0.9], [362, 1438, 140, 0.5], [226, 1434, 128, 0.6], [720, 1434, 150, 0.8], [1090, 1436, 188, 0.9], [1180, 1432, 140, 0.7]]);
  }
  lea(o, { ...NEAR, base: 1426, phase: [2.0 + seat, 3.0, 4.4] }, TURF, 0.28), grass(o, 1801 + seat, 50, (X) => 0.5 + 0.4 * Math.sin(X * 0.0051 + seat * 2));
  void u;
  return { things: o.things };
}

/** The downs over the river's land: long, smooth, with not a tree on them. */
function heights(W: number, H: number): Made {
  const o = new Drawn(W, H);
  o.hill({ base: 1130, rise: 60, waves: 0.7, air: 0.80, low: 0.96, pool: 120, soft: 2.6, phase: [3.6, 0.9, 1.4] }), edge(o, 1186, 0.52, [2.2, 2.0, 0.4]);
  wold(o, { base: 1206, rise: 80, waves: 0.55, air: 0.48, low: 0.44, pool: 120, soft: 1.6, phase: [5.4, 2.4, 0.3] }, 0.72, 0.55, 0.33);
  wold(o, { base: 1290, rise: 150, waves: 0.55, air: 0.24, low: 0.30, pool: 160, soft: 1.1, phase: [1.0, 1.3, 4.6] }, 0.74, 0.62, 0.12);
  wold(o, { base: 1392, rise: 50, waves: 0.8, air: 0.10, low: 0.16, pool: 90, soft: 0.9, phase: [3.3, 1.7, 0.8] }, 0.66, 0.55, 0.61);
  lea(o, { ...NEAR, phase: [0.4, 2.8, 1.1] }, TURF, 0.32), grass(o, 1811, 56, (X) => 0.5 + 0.5 * Math.sin(X * 0.0049));
  return { things: o.things };
}

/** 0: the Great River, hardly another shore, a bar with a heron on it; 1 (Gladden): the river between irises. */
function water(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), at = SHORE * 1440;
  if (seat === 0) {
    o.hill({ base: at - 7, rise: 7, waves: 0.8, air: 0.80, low: 0.92, pool: 30, soft: 2.4, phase: [2.0, 0.4, 3.1] });
    water_(o, W, H);
    const d: Depth = { base: at + 90, rise: 0, air: 0.24, low: 0.26, pool: 40, soft: 1.1, phase: [0, 0, 0] };
    o.put({ ...d, base: at + 34, air: 0.50, low: 0.54, soft: 1.6 }, 1010, at + 34, { kind: BAR, half: 320, tall: 9, seed: 0.71, a: [0.98, 0, 0, 0] });
    o.put(d, 330, at + 96, { kind: BAR, half: 330, tall: 20, seed: 0.37, a: [0.98, 0, 0, 0] });
    o.put({ ...d, air: 0.5, low: 0.5, soft: 3 }, 388, at + 92, { kind: HERON, half: 50, tall: 84, seed: 0, a: [-1, 0, 0, 0], mirror: true });
    o.put({ ...d, air: 0.12, low: 0.14 }, 388, at + 90, { kind: HERON, half: 62, tall: 128, seed: 0, a: [-1, 0, 0, 0] });
    rushes(o, 1821, 150, [[150, 14, 60], [1090, 16, 90], [1240, 9, 50]]);
  } else {
    const far: Depth = { base: at - 4, rise: 10, waves: 0.9, air: 0.60, low: 0.84, pool: 50, soft: 1.6, phase: [2.0, 0.4, 3.1] };
    edge(o, at - 8, 0.66, [0.8, 1.4, 3.0]), lea(o, far, TURF, 0.46);
    water_(o, W, H);
    irises(o, { ...NEAR, air: 0.09, low: 0.14, pool: 60 }, [[232, 1436, 206, 0.95], [140, 1434, 150, 0.7], [330, 1438, 150, 0.6], [1010, 1436, 190, 0.9], [1110, 1438, 220, 0.95], [1230, 1434, 140, 0.6]]);
  }
  lea(o, { ...NEAR, base: 1428, rise: 10, phase: [2.0 + seat, 3.0, 4.4] }, TURF, 0.28), grass(o, 1823 + seat, 44, (X) => 0.4 + 0.5 * Math.sin(X * 0.007 + 1));
  return { things: o.things };
}

/** The damp wood by the river: alders, many thin dark stems from one foot, leaning apart; high sedge, and a green mist that never lifts. */
function* wood(o: Grown, seat: number): Generator<void, void> {
  const r = dice(1831 + seat), green = 0.55;
  const alder = (f: Off, X: number, y: number, w: number, n: number, rich: boolean): void => {
    for (let i = 0; i < n; i++) {
      const side = n > 1 ? (i / (n - 1) - 0.5) * 2 : 0, stem = o.trunk(f, X + side * w * 1.1, y, y + 80, w * (0.62 + 0.4 * r()), w * (2.4 + 1.6 * r()), w * 1.2, 0.24, side * (110 + 150 * r()) + 70 * (r() - 0.5), r, 0.6);
      if (!rich) continue;
      for (const t of [0.40, 0.52, 0.64, 0.78]) {
        const [x, yy, ww] = stem(t), out = (r() < 0.5 ? -1 : 1) * (70 + 60 * r()), end = o.bough(f, x, yy, out, -50 - 50 * r(), ww * 0.36, 0.6, 10, 6, r(), 0.2, 0.6);
        for (const k of [0.6, 1]) { const [bx, by] = end(k); o.put(f, LEAVES, bx, by, 74 + 40 * r(), 34 + 20 * r(), r(), [(4.2 + w * 0.08) * o.u, 0.85]); }
      }
    }
  };
  const sedge = (f: Off, y: number, step: number, tall: number): void => { for (let X = -20; X < o.wide * 0.75; X += step * (0.3 + 1.2 * r())) o.put(f, GRASS, X, y + 10 * (r() - 0.5), tall * 0.55, tall * (0.6 + 0.7 * r()), r()); };
  for (let X = 20; X < o.wide * 0.72; X += 120 * (0.4 + 1.2 * r())) alder({ air: 0.86, low: 1, foot: 1170, pool: 340, soft: 2.4 }, X, 1186, 6 + 3 * r(), 2, false);
  yield;
  for (let X = seat ? 90 : 160; X < o.wide * 0.72; X += 290 * (0.5 + r())) alder({ air: 0.64, low: 1, foot: 1210, pool: 340, soft: 1.7 }, X, 1236, 9 + 4 * r(), 3, true);
  yield;
  const mid: Off = { air: 0.34, low: 0.90, foot: 1310, pool: 300, soft: 1.1 };
  for (const [X, w, n] of (seat ? [[250, 15, 4], [900, 14, 3], [1420, 16, 4]] : [[470, 17, 4], [1120, 15, 3], [1600, 15, 4]]) as [number, number, number][]) alder(mid, X, 1330, w, n, true), yield;
  o.ground(mid, 1320, 14, 1.0, 10, [1.2 + seat, 0.5, 3.1], green), sedge(mid, 1330, 46, 74);
  yield;
  const near: Off = { air: 0.07, low: 0.30, foot: 1440, pool: 200, soft: 0.8 }, turns = [0.6 + seat, 2.9, 1.7] as const, y = o.line(1402, 16, 1.2, turns);
  for (const [X, w, n] of (seat ? [[620, 23, 3]] : [[196, 22, 3], [880, 24, 3]]) as [number, number, number][]) alder(near, X, y(X) + 30, w, n, true), heap(o, near, X, y(X) + 8, w * 1.8, r(), green), yield;
  o.ground(near, 1404, 16, 1.2, 12, turns, green), sedge(near, 1416, 46, 100), tufts(o, near, y, r, 90, 26, green);
}

const LAND = { haze: 0.86, tint: [1.28, 1.40, 1.26], near: [1.62, 1.86, 1.02], pale: [1.75, 1.85, 1.92], sway: 4, night: [0.95, 0.46] } satisfies Partial<Zone['scenes']['open'] & object>;
const IVORY = { tint: [1.62, 1.50, 1.18] as [number, number, number], near: [2.10, 1.86, 1.16] as [number, number, number], haze: 0.84 };
const GOLD: [number, number, number] = [2.05, 1.62, 0.62];
export const anduin: Zone = {
  id: 'anduin',
  shapes: SHAPES,
  scenes: {
    open: { ...LAND, make: open, seats: 3, only: { gladden: [1], wold: [2] }, best: [400, 380, 400], from: 0.60, to: 0.81, own: { 1: { pale: GOLD, bare: 0.9 }, 2: IVORY }, say: 'wild geese in the river meadows; irises; the Wold under the shadows of clouds' },
    heights: { ...LAND, ...IVORY, make: heights, above: (W) => [[0, 2 * W]], top: 0.55, best: [400], from: 0.58, to: 0.82, say: 'bare pale downs, the shadows of clouds, a wood far off' },
    water: { ...LAND, make: water, water: true, seats: 2, only: { gladden: [1] }, haze: 0.94, best: [388, 300], from: 0.54, to: 0.79, own: { 1: { pale: GOLD, bare: 0.9 } }, say: 'the Great River, a bar of sand and a heron; irises along the Gladden' },
    wood: { grow: wood, like: 'mirk', seats: 2, best: [470, 250], tint: { far: [0.96, 1.08, 0.86], lit: [1.0, 1.05, 0.90], leaf: [0.72, 0.95, 0.42], glow: [0.98, 1.08, 0.80] }, within: [420, 1100, 260, 260], say: 'alders in a green mist, high sedge' },
  },
};
