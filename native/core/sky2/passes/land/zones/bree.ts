// Bree-land: the village that climbs its hill, houses of dark timber and pale clay with thatch and shingles over them, the inn with its arch and its lit windows, the
// high hedge about it all and a gate in that; outside, meadows and old tracks between wild hedges; and the Chetwood, light and friendly, oak and birch with glades.

import { sst } from '../../../../../../src/weather/worker/env';
import { CROWN, GLOW, HOUSE, type Shape, WALL } from '../draw';
import { type Grown, LEAVES, type Off } from '../grown';
import { grass } from '../places';
import { type Depth, Drawn, type Hearth, type Made, dice, trees } from '../scenes';
import { heap, slender, tufts } from '../woods';
import { knoll, rise, rises, way } from './knoll';
import { leafed } from './leafed';
import { little, small } from './small';
import { lea, turf } from './turf';
import type { Zone } from './zone';

const TURF = 32, LEAFED = 33, KNOLL = 34, WAY = 35, FRAMED = 36, HEDGE = 37, GATE = 38, FENCE = 39, SMALL = 40;
const SHAPES: readonly Shape[] = [
  turf(TURF), leafed(LEAFED), knoll(KNOLL), way(WAY), small(SMALL),
  // A house of timber and clay: draw.ts's, with its beams seen and its upper floor a little out over the lower. a: its length, its walls, its roof, its gable's width, px;
  // b: the chimney's x, half its width, its top, px, and which way it looks times (1 + how many of its windows are lit); more: how many floors, how pale its clay is, an arch through it: half its width, px.
  { kind: FRAMED, name: 'framed', glsl: `
  vec3 framed() {
    float w = vA.x, h = vA.y, r = vA.z, g = vA.w, big = vBox.z * 1.6, lap = max(0.035 * big, 0.8), lit = abs(vB.w) - 1.0, floors = vMore.y, fh = h / floors;
    float x = q.x * (vB.w < 0.0 ? -1.0 : 1.0) + w * 0.5, y = q.y + 0.020 * r * (1.0 - pow(abs(q.x) / (w * 0.5), 2.0)) + (noise(vec2(q.x / big * 0.35, vHow.y)).r - 0.5) * 0.05 * r * smoothstep(h * 0.8, h, q.y), up = (y - h) / r;
    float ga = abs(x - g * 0.5), slope = r / (g * 0.5), c = inversesqrt(1.0 + slope * slope), jut = 0.012 * big * step(fh, y);
    float front = min(g * 0.5 + jut - ga, (h + r - ga * slope - y) * c), to = (h + r + lap * 0.5 - ga * slope - y) * c, board = min(min(to, lap * 1.1 - to), g * 0.5 + lap - ga), side = min(min(x - g, w - x), h - y);
    float roof = min(min(x - (g - g * 0.5 * up), w + lap - g * 0.5 * up - x), min(h + r - y, y - h + lap * 0.7)); if (g > w - 1.0) { roof = -99.0; side = -99.0; }
    float chim = min(vB.y - abs(x - vB.x), min(vB.z - y, y - h - r * (g > w - 1.0 ? 0.0 : 0.93)));
    float body = max(cov(side), cov(front)), over = max(cov(roof), cov(board)), a = max(max(body, over), vB.y > 0.0 ? cov(chim) : 0.0);
    // The walls: posts, sills, a brace here and there, and clay between them.
    float in_ = step(0.0, front), s = in_ > 0.5 ? x : x - g, len = in_ > 0.5 ? g : w - g, n = max(floor(len / (fh * 0.88) + 0.5), 1.0), cw = len / n, at = s / cw, i = clamp(floor(at), 0.0, n - 1.0), fl = min(floor(y / fh), floors), f = (at - i - 0.5) * cw, v = y - (fl + 0.5) * fh, t = max(0.0085 * big, 0.55);
    vec2 h2 = hash2(vec2(i + 7.0 * in_, fl + vHow.y * 57.0)); float post = cw * 0.5 - abs(f), sill = fh * 0.5 - abs(v), brace = abs(v - f * (h2.x < 0.5 ? 1.0 : -1.0) * fh / cw) * 0.72 + step(0.42, h2.y) * 99.0;
    float wood = smoothstep(t + 0.6, t - 0.4, min(min(post, sill), brace)), clay = vMore.z * (0.80 + 0.45 * noise(q / big * 0.5 + vHow.y).r) * (0.72 + 0.28 * smoothstep(0.0, h, y));
    float tone = mix(clay, 0.05, wood), lamp = 0.0;
    // Windows, in some of the fields between the posts; one by itself in the gable.
    vec2 e = vec2(f, v - fh * 0.05), half_ = vec2(min(cw * 0.27, fh * 0.24), fh * 0.23); bool has = h2.y >= 0.42 && y < h && cw > 4.0;
    if (y > h) { e = vec2(x - g * 0.5, y - h - r * 0.30); half_ *= 0.85; has = in_ > 0.5; }
    if (has) {
      vec2 b = half_ - abs(e); float pane = smoothstep(-0.7, 0.7, min(b.x, b.y)), on = step(h2.x, lit), bar = 1.0 - 0.6 * smoothstep(0.9, 0.3, min(abs(e.x), abs(e.y - half_.y * 0.25))) * smoothstep(2.4, 4.5, half_.x);
      tone = mix(tone, 0.03, smoothstep(-t - 0.6, -t + 0.4, min(b.x, b.y))); tone += 0.07 * pane * (1.0 - on);
      lamp += on * (pane * bar * (0.62 + 0.38 * h2.y) + 0.22 * max(exp(-dot(e, e) / (fh * fh * 0.075)) - 0.03, 0.0));
    }
    if (vMore.w > 0.0) {
      // The way in to its yard, and a lamp over it.
      vec2 p = vec2(x - mix(g, w, 0.55), y); float R = vMore.w, arch = min(R - abs(p.x), R * 1.15 + sqrt(max(R * R - p.x * p.x, 0.0)) - p.y), o_ = smoothstep(-0.7, 0.7, arch); tone = mix(mix(tone, 0.02, smoothstep(-t * 2.2 - 0.6, -t * 2.2 + 0.6, arch)), 0.0, o_);
      lamp = mix(lamp * smoothstep(0.0, -t * 2.0, arch), 0.42 * smoothstep(R * 2.4, 0.0, length(p - vec2(0.0, R * 0.5))), o_);
      vec2 l = p - vec2(0.0, R * 2.55); lamp += 0.95 * smoothstep(1.25, 0.5, length(l) / max(R * 0.13, 1.2)) + 0.30 * exp(-dot(l, l) / (R * R * 0.55));
    }
    float row = (h + r - y) / max(big * 0.026, 3.0), worn = noise(vec2(x / big * 0.45 + floor(row) * 0.37, floor(row) * 0.13 + vHow.y)).r - 0.5, lie = 0.50 + 0.22 * sat(up) + smoothstep(100.0, 150.0, big) * (worn * 0.34 - 0.12 * smoothstep(0.72, 0.95, fract(row)));
    lie = max(lie * cov(roof) + smoothstep(2.2, 0.0, abs(h + r - y)) * cov(roof) * 0.25, cov(board) * 0.58);
    float roofed = max(over, body < 0.5 ? 1.0 : 0.0); if (front > 0.0) roofed = cov(board);
    tone = mix(tone, lie, roofed); if (vB.y > 0.0 && body < 0.5) tone = mix(tone, 0.10 + 0.4 * smoothstep(2.0, 0.5, vB.z - y), cov(chim) * (1.0 - cov(roof)));
    return vec3(a, sat(tone), lamp * body * (1.0 - roofed));
  }` },
  // The high hedge about the village, thick and never cut quite even. a: where its middle is along all of it, px; how large a bush is, px; how long its ends take to go down to the ground, px.
  { kind: HEDGE, name: 'hedge', glsl: `
  vec3 hedge() {
    float u = uSize.y / 1440.0, x = (q.x + vA.x) / u, s = vA.y / u, H = vBox.w, big = noise(vec2(x / s * 0.055, 0.3 + vHow.y)).r, top = H * (0.80 + 0.26 * (big - 0.5) + 0.20 * (noise(vec2(x / s * 0.21, 0.7)).g - 0.5));
    vec2 g = vec2(x, q.y / u) / s; top += (noise(g * 0.55).g - 0.5) * H * 0.20 + (noise(g * 1.7).r - 0.5) * H * 0.13;
    if (vA.z > 0.0) { float e = sat((vBox.z - abs(q.x)) / vA.z * (0.8 + 0.5 * big)); top *= sqrt(e * (2.0 - e)); }
    float d = min(top - q.y, vBox.z - abs(q.x)); return vec3(cov(d) * smoothstep(-H * 0.02, H * 0.10, q.y - H * 0.10 * noise(g * 0.8 + 0.5).r), 0.10 + 0.10 * noise(g * 0.22 + 0.3).r + 0.08 * smoothstep(0.3, 1.0, q.y / H), 0.0);
  }` },
  // The gate in it, open: two strong posts with a beam and a little roof over them, a lantern under that, and one leaf that stands in. a: half the way between its posts, half a post's width, px.
  { kind: GATE, name: 'gate', glsl: `
  vec3 gate() {
    float H = vBox.w, W = vA.x, p = vA.y, x = abs(q.x), post = min(p - abs(x - W), H * 0.80 - q.y), beam = min(H * 0.035 - abs(q.y - H * 0.76), W + p * 1.8 - x), roof = min((H * 1.0 - q.y - x * (H * 0.20 / (W + p * 4.0))) , min(q.y - H * 0.80, W + p * 4.0 - x));
    float brace = min(p * 0.45 - abs((W - x) - (q.y - H * 0.52)) * 0.71, min(q.y - H * 0.52, H * 0.76 - q.y)); float k = (q.x + W) / (W * 0.62), leaf = min(min(q.x + W, W * 0.62 - q.x - W), min(q.y - H * 0.03, H * (0.60 - 0.07 * k) - q.y));
    float gap = abs(fract(k * 5.0) - 0.5) * W * 0.62 / 5.0, d = max(max(post, beam), max(roof, brace)); float a = max(cov(d), cov(leaf)), tone = mix(0.13 + 0.09 * smoothstep(0.0, 1.2, W * 0.062 - gap), 0.09, cov(max(max(post, beam), brace))); tone = mix(tone, 0.52, cov(roof));
    vec2 l = q - vec2(0.0, H * 0.655); float r = max(H * 0.030, 1.4), e = length(l * vec2(1.0, 0.72)) / r; return vec3(max(a, smoothstep(1.4, 0.9, e)), tone, 0.95 * smoothstep(1.3, 0.5, e) + 0.20 * exp(-dot(l, l) / (H * H * 0.030)));
  }` },
  // Rails on posts, old. a: posts so far apart, half a post's width, px; where its middle is along all of it, px; how steep the ground is.
  { kind: FENCE, name: 'fence', glsl: `
  vec3 fence() {
    q.y += q.x * vA.w; float x = q.x + vA.z, i = floor(x / vA.x), f = x - (i + 0.5) * vA.x; vec2 h = hash2(vec2(i, 3.0));
    float post = min(vA.y - abs(f - (h.x - 0.5) * 0.14 * q.y), vBox.w * (0.86 + 0.14 * h.y) - q.y), rail = vA.y * 0.62 - min(abs(q.y - vBox.w * 0.74 + (h.y - 0.5) * 0.05 * f), abs(q.y - vBox.w * 0.40 - (h.x - 0.5) * 0.05 * f)), d = min(max(post, rail), vBox.z - abs(q.x));
    return vec3(cov(d), 0.12 + 0.22 * smoothstep(0.0, vA.y, rail), 0.0);
  }` },
];

interface Home { lit?: number; gable?: boolean; floors?: number; arch?: boolean; low?: number; flip?: number }
/** A house `w` px along with its foot at y: near one with its beams, far off draw.ts's own. */
function home(o: Drawn, d: Depth, X: number, y: number, w: number, r: () => number, hearths: Hearth[], { lit = 0.3, gable = r() < 0.28, floors = r() < 0.55 ? 2 : 1, arch = false, low = 1, flip = r() < 0.5 ? -1 : 1 }: Home = {}): void {
  const { u } = o, long = gable ? w * 0.60 : w, h = w * (floors > 2 ? 0.46 : floors > 1 ? 0.35 + 0.05 * r() : 0.21 + 0.03 * r()) * low, g = gable ? long : w * (0.37 + 0.08 * r()), high = (gable ? long * 0.62 : g * 0.86) * (0.92 + 0.14 * r());
  const chimney = r() < 0.75, at = gable ? long * 0.70 : g * 0.5 + (long - g) * (r() < 0.5 ? 0.94 : 0.5), top = h + high * (gable ? 0.86 : 1) + w * 0.075, cw = Math.max(w * 0.026, 1.1), seed = r();
  const near = w > 74;
  o.put(d, X, y, {
    kind: near ? FRAMED : HOUSE, half: w * 0.62, tall: h + high + w * 0.13, seed, a: [long * u, h * u, high * u, g * u], b: [at * u, chimney ? cw * u : 0, top * u, flip * (1 + lit)], more: near ? [0, floors, 0.30, arch ? h * 0.24 * u : 0] : [0, 0, 0, 0],
  });
  if (chimney) hearths.push({ x: o.W - X * u + flip * (at - long / 2) * u, y: (y - top) * u, size: w * u, air: d.air, seed });
}
const oak = (o: Drawn, d: Depth, X: number, y: number, tall: number, seed: number, wide = 0.56): void => tall < 165 ? little(o, d, SMALL, X, y, tall, seed, { wide }) : void o.put(d, X, y, { kind: LEAFED, half: tall * wide, tall, seed, a: [0, tall * 0.036 * o.u, 0, 0.30], b: [1, 1.35, 0.10, 0.27] });
const hedge = (o: Drawn, d: Depth, X: number, y: number, half: number, tall: number, size: number, seed = 0.3, ends = tall * 1.6): void => void o.put(d, X, y, { kind: HEDGE, half, tall, seed, a: [-X * o.u, size * o.u, ends * o.u, 0] });
function fence(o: Drawn, d: Depth, a: number, b: number, tall: number): void {
  const step = tall * 1.6;
  for (let X = a; X < b; X += step) o.put(d, X, o.ground(d, X) / o.u + tall * 0.10, { kind: FENCE, half: step * 0.5 + 0.3, tall, seed: 0.5, a: [step * o.u, Math.max(0.7, tall * 0.042) * o.u, -X * o.u, (o.ground(d, X - step / 2) - o.ground(d, X + step / 2)) / (step * o.u)] });
}
/** An old wall of loose stones along the ground, whole here and fallen there. */
function wall(o: Drawn, d: Depth, a: number, b: number, tall: number, whole: (X: number) => number): void {
  for (let X = a; X < b; X += 12) if (whole(X) > 0.12) o.put(d, X, o.ground(d, X) / o.u + 3, { kind: WALL, half: 6.6, tall: 4 + tall * Math.min(1, whole(X)), seed: 0.5, a: [-X * o.u, 0, 0, 0], b: [0, 0, 0, o.u] });
}

/** Bree on its hill: a long back with a shoulder to the left, highest at `mid`; the houses stand in clusters by the lanes along it, fewer and smaller the higher up, and trees on its top. */
function village(o: Drawn, mid: number, y: number, half: number, tall: number, air: number, size: number, seed: number, hearths: Hearth[], light = 0.30): void {
  const d: Depth = { base: y, rise: 0, air, low: Math.min(0.95, air + 0.32), pool: 110, soft: 1.2 + air, phase: [0, 0, 0] }, r = dice(seed), by = mid + half * 0.62;
  rise(o, { ...d, air: air + 0.05 }, KNOLL, by, y + 20, half * 0.95, tall * 0.66, 0.61, { round: 1.5, light, foot: 40 });
  rise(o, d, KNOLL, mid, y + 20, half, tall, 0.37, { round: 1.5, light, foot: 40 });
  const top = (X: number): number => Math.max(rises(X, mid, half, tall, 1.5), rises(X, by, half * 0.95, tall * 0.66, 1.5));
  for (let i = 0; i < 5; i++) { const X = mid + half * (0.05 + 0.10 * i * (0.7 + 0.5 * r())), high = size * (0.7 + 0.6 * r()); o.put({ ...d, air: air + 0.02 }, X, y + 20 - top(X) + high * 0.12, { kind: CROWN, half: high * 0.5, tall: high, seed: r() }); }
  for (const [k, share] of [[0.70, 0.34], [0.46, 0.55], [0.22, 0.75], [0.03, 0.9]] as const) {
    const at = { ...d, soft: 0.8 + air, air: air - 0.06 + 0.10 * k, low: Math.min(0.95, air + 0.10 + 0.14 * k) }, bend = 6.28 * r();
    for (let X = mid - half * 0.86; X < by + half * 0.80; ) {
      // (A cluster, and then a slope with nothing on it.)
      const n = 1 + Math.floor(4 * r() * r() + 1.2 * r()), here = r() < share && top(X) * k > size * 0.10 - (k < 0.1 ? 99 : 0) && (k < 0.5 || top(X) > tall * 0.55);
      for (let i = 0; i < n; i++) {
        const w = size * (1.02 - 0.42 * k) * (0.75 + 0.5 * r()), foot = y + 14 - top(X) * k * (1 + 0.12 * Math.sin(X / half * 5 + bend)) + 5 * r();
        if (here) home(o, at, X, foot, w, r, hearths, { lit: 0.34 });
        X += w * (0.72 + 0.35 * r());
      }
      if (here && r() < 0.5) { const w = size * (0.5 + 0.3 * r()); o.put(at, X, y + 16 - top(X) * k, { kind: CROWN, half: w * 0.5, tall: w * 0.95, seed: r() }); }
      X += size * (0.5 + 2.2 * r());
    }
  }
}

/** 0: the inn under the hill, and the village up it; 1: Westhill, its houses down the slope between oaks, and low roofs beyond. */
function town(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), hearths: Hearth[] = [], r = dice(811 + seat);
  o.hill({ base: 1150, rise: 46, waves: 0.8, air: 0.72, low: 0.95, pool: 90, soft: 2.6, phase: [0.9 + seat, 1.9, 4.0], rough: 14 });
  if (seat === 0) {
    village(o, 330, 1240, 620, 216, 0.46, 46, 813, hearths);
    const b: Depth = { base: 1318, rise: 18, waves: 0.8, air: 0.20, low: 0.62, pool: 90, soft: 0.95, phase: [3.7, 5.1, 0.6] };
    lea(o, b, TURF, 0.24);
    for (const [X, w] of [[66, 112], [178, 90], [560, 104], [672, 112], [912, 96], [1010, 120], [1290, 104], [1392, 88]] as const) home(o, b, X, o.ground(b, X) / o.u + 5, w, r, hearths, { lit: 0.24 });
    for (const [X, tall] of [[258, 100], [484, 92], [820, 122], [1150, 96]] as const) oak(o, b, X, o.ground(b, X) / o.u + 5, tall, r());
    // The inn: long and high, its windows lit, an arch to its yard.
    const c: Depth = { base: 1420, rise: 12, waves: 0.8, air: 0.05, low: 0.12, pool: 90, soft: 0.78, phase: [1.4, 3.3, 2.2] };
    home(o, c, 356, 1424, 264, dice(8), hearths, { lit: 0.62, gable: false, floors: 3, arch: true, flip: 1, low: 0.94 });
    home(o, c, 128, 1432, 156, r, hearths, { lit: 0.22, floors: 2, gable: true }), home(o, c, 616, 1430, 172, r, hearths, { lit: 0.20, floors: 2, gable: false, flip: -1 });
    home(o, c, 960, 1432, 150, r, hearths, { lit: 0.25, floors: 1, gable: false }), home(o, c, 1160, 1430, 168, r, hearths, { lit: 0.2, floors: 2, gable: true });
    oak(o, c, 778, 1434, 214, 0.37), oak(o, c, 20, 1434, 180, 0.71);
    lea(o, { ...c, base: 1434, rise: 6, air: 0.04 }, TURF, 0.16);
  } else {
    const slope = (X: number): number => 1 - sst(80, 1080, X);
    // Low roofs in the haze to the left, and the hill's flank down from the right in three steps.
    const a: Depth = { base: 1226, rise: 20, waves: 0.8, air: 0.52, low: 0.90, pool: 80, soft: 1.4, phase: [2.6, 0.7, 1.1] };
    lea(o, a, TURF, 0.22);
    for (let X = 440; X < o.wide * 0.85; X += 34 + 60 * r() * r()) home(o, a, X, o.ground(a, X) / o.u + 3, 34 + 18 * r(), r, hearths, { lit: 0.25 });
    for (const [air, y, up, size, sd] of [[0.42, 1262, 250, 58, 821], [0.26, 1318, 178, 92, 823], [0.10, 1396, 96, 142, 825]] as const) {
      const d: Depth = { base: y, rise: 0, air, low: air + 0.32 - 0.5 * (0.42 - air), pool: 110, soft: 0.8 + air, phase: [0, 0, 0] }, q = dice(sd), half = 1000;
      rise(o, d, KNOLL, 40, y + 46, half, up + 46, 0.61 + air, { round: 1.5, light: 0.30, foot: 30 });
      const foot = (X: number): number => y + 46 - rises(X, 40, half, (up + 46) * 1.02, 1.5) + size * 0.10;
      const low = (X: number, w: number): number => Math.max(foot(X), foot(X + w * 0.42));
      const spots = air > 0.4 ? [70, 150, 214, 300, 372, 470, 560, 680] : air > 0.2 ? [30, 148, 286, 420, 640, 780] : [334, 548];
      for (const X of spots) {
        const w = size * (0.86 + 0.3 * q());
        home(o, d, X, low(X, w), w, q, hearths, { lit: 0.34 * (0.6 + slope(X)), floors: q() < 0.6 ? 2 : 1 });
        if (q() < 0.55) oak(o, d, X + w * 0.86, foot(X + w * 0.86), size * (0.9 + 0.5 * q()), q());
      }
    }
    const c: Depth = { base: 1408, rise: 14, waves: 0.8, air: 0.05, low: 0.12, pool: 90, soft: 0.8, phase: [1.4, 3.3, 2.2] };
    lea(o, c, TURF, 0.22), fence(o, c, -20, 250, 30), fence(o, c, 620, 1000, 30);
    oak(o, c, 146, o.ground(c, 146) / o.u + 8, 250, 0.83);
    grass(o, 829, 26, (X) => 0.4 + 0.3 * Math.sin(X * 0.007));
  }
  return { things: o.things, hearths };
}

/** The Old East Road, and the gate in the hedge that it goes to; the hill and its lamps behind. */
function road(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o, hearths: Hearth[] = [], r = dice(841);
  o.hill({ base: 1150, rise: 46, waves: 0.8, air: 0.72, low: 0.95, pool: 90, soft: 2.6, phase: [2.9, 1.9, 4.0], rough: 14 });
  village(o, 500, 1236, 520, 170, 0.48, 40, 843, hearths);
  const b: Depth = { base: 1282, rise: 6, waves: 0.8, air: 0.24, low: 0.56, pool: 70, soft: 1.0, phase: [1.2, 0.4, 2.8] };
  lea(o, { ...b, base: 1270, air: 0.30, low: 0.40 }, TURF, 0.40);
  for (const [X, w] of [[150, 84], [236, 104], [470, 96], [590, 82], [840, 98]] as const) home(o, { ...b, air: 0.30 }, X, 1290, w, r, hearths, { lit: 0.3, floors: 2 });
  oak(o, { ...b, air: 0.30 }, 702, 1292, 130, 0.21), oak(o, { ...b, air: 0.30 }, 70, 1292, 120, 0.54);
  const at: Depth = { ...b, air: 0.15, low: 0.34 };
  hedge(o, at, 120, 1321, 204, 84, 26, 0.3, 0), hedge(o, at, 1210, 1321, 802, 84, 26, 0.6, 0);
  o.put({ ...at, air: 0.10, low: 0.22 }, 362, 1313, { kind: GATE, half: 84, tall: 112, seed: 0.3, a: [44 * u, 5.2 * u, 0, 0] });
  const c: Depth = { base: 1306, rise: 8, waves: 0.8, air: 0.14, low: 0.30, pool: 90, soft: 0.9, phase: [2.2, 1.4, 2.8] };
  lea(o, c, TURF, 0.40);
  o.put({ ...c, air: 0.05, low: 0.08 }, 520, 1440, { kind: WAY, half: 420, tall: 130, seed: 0.3, a: [158 * u, 34 * u, 92 * u, 0], b: [1.32, 0.32, 0.40, 0] });
  fence(o, { ...c, base: 1352, air: 0.08, low: 0.16 }, 900, 1330, 34);
  oak(o, { ...c, air: 0.06, low: 0.12 }, 118, 1392, 236, 0.61);
  lea(o, { base: 1430, rise: 14, waves: 1, air: 0.04, low: 0.10, pool: 80, soft: 0.8, phase: [2.0, 3.0, 4.4] }, TURF, 0.22);
  grass(o, 847, 44, (X) => sst(330, 620, Math.abs(X - 640) + 200) * 0.7);
  return { things: o.things, hearths };
}

/** 0: meadows before Bree-hill, an old wall and an oak; 1: a track between hedges gone wild; 2: the Chetwood's edge, and an oak that stands before it. */
function open(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o, hearths: Hearth[] = [];
  o.hill({ base: 1146, rise: 56, waves: 0.8, air: 0.72, low: 0.95, pool: 90, soft: 2.6, phase: [2.1 + seat * 1.3, 1.2, 0.2] });
  const a: Depth = { base: 1204, rise: 44, waves: 0.8, air: 0.50, low: 0.84, pool: 80, soft: 1.5, phase: [0.4 + seat * 1.9, 2.6, 1.0] };
  if (seat === 0) {
    village(o, 300, 1238, 330, 112, 0.46, 25, 851, hearths, 0.40);
    const b: Depth = { base: 1254, rise: 22, waves: 0.8, air: 0.28, low: 0.54, pool: 90, soft: 1.1, phase: [3.0, 1.6, 0.9] };
    lea(o, b, TURF, 0.42), hedge(o, { ...b, air: 0.32, low: 0.56 }, 330, 1258, 420, 22, 12, 0.3, 90), trees(o, b, 853, 52, 48, 0, (X) => (X < 640 ? 0 : 0.4 + 0.4 * Math.sin(X * 0.009)));
    const c: Depth = { base: 1350, rise: 44, waves: 0.8, air: 0.13, low: 0.30, pool: 90, soft: 0.9, phase: [5.0, 1.0, 0.3], rough: 5 };
    lea(o, c, TURF, 0.44), wall(o, { ...c, air: 0.09, low: 0.20 }, 520, 1500, 24, (X) => sst(520, 640, X) * (0.35 + 0.9 * Math.abs(Math.sin(X * 0.0047 + 0.6))));
    oak(o, c, 600, o.ground(c, 600) / u + 8, 226, 0.61);
  } else if (seat === 1) {
    lea(o, a, TURF, 0.40), trees(o, a, 857, 24, 30, 0, (X) => 0.35 + 0.5 * Math.sin(X * 0.007 + 1));
    const b: Depth = { base: 1270, rise: 40, waves: 0.8, air: 0.28, low: 0.52, pool: 90, soft: 1.1, phase: [2.4, 0.6, 0.9] };
    lea(o, b, TURF, 0.44);
    const c: Depth = { base: 1312, rise: 22, waves: 0.8, air: 0.14, low: 0.30, pool: 90, soft: 0.9, phase: [1.0, 1.0, 0.3], rough: 5 };
    // (The far piece of the track, before the nearer rise.)
    const far = o.ground(b, 300) / u;
    o.put({ ...b, air: 0.26, low: 0.40 }, 356, 1320, { kind: WAY, half: 160, tall: 1320 - far, seed: 0.7, a: [56 * u, -14 * u, 13 * u, 0], b: [1.28, 0.35, 0.45, 0] });
    lea(o, c, TURF, 0.46);
    // The track goes over the rise and is gone, and is seen again on the next slope.
    const over = o.ground(c, 384) / u;
    o.put({ ...c, air: 0.07, low: 0.10 }, 520, 1440, { kind: WAY, half: 420, tall: 1440 - over, seed: 0.3, a: [136 * u, 34 * u, 74 * u, 0], b: [1.32, 0.35, 0.26, 1] });
    // The hedges, nearer and nearer on both sides of it, with thorn trees in them.
    for (const [X, y, half, tall, air] of [[214, 1326, 108, 44, 0.20], [560, 1328, 128, 40, 0.20], [96, 1362, 150, 74, 0.11], [900, 1372, 200, 72, 0.10], [1330, 1392, 260, 88, 0.07]] as const) hedge(o, { ...c, air, low: air + 0.12 }, X, y, half, tall, tall * 0.42, X * 0.0013);
    oak(o, { ...c, air: 0.18 }, 268, 1326, 128, 0.29, 0.5), oak(o, { ...c, air: 0.18 }, 470, 1322, 92, 0.31, 0.5), oak(o, { ...c, air: 0.09 }, 846, 1374, 196, 0.61);
  } else {
    lea(o, a, TURF, 0.40);
    for (const [air, y, tall, step, sd] of [[0.58, 1222, 116, 34, 861], [0.44, 1246, 160, 62, 863], [0.31, 1278, 206, 128, 865]] as const) {
      const d: Depth = { base: y, rise: 14, waves: 0.8, air, low: air + 0.26, pool: 90, soft: 0.9 + air, phase: [1.0, 2.4, 0.6] }, q = dice(sd);
      lea(o, d, TURF, 0.40);
      for (let X = -20; X < 1320 - 760 * air; X += step * (0.5 + q())) if (q() < 1.05 - sst(500, 1300 - 760 * air, X)) oak(o, d, X, o.ground(d, X) / u + 4, tall * (0.55 + 0.75 * q()), q(), 0.40 + 0.16 * q());
    }
    const c: Depth = { base: 1346, rise: 30, waves: 0.8, air: 0.12, low: 0.28, pool: 90, soft: 0.9, phase: [3.4, 1.0, 0.3], rough: 5 };
    lea(o, c, TURF, 0.46);
    wall(o, { ...c, air: 0.09, low: 0.20 }, 640, 1500, 22, (X) => sst(640, 760, X) * (0.3 + 0.9 * Math.abs(Math.sin(X * 0.0043 + 1.1))));
    oak(o, { ...c, air: 0.09 }, 356, o.ground(c, 356) / u + 9, 250, 0.19);
  }
  lea(o, { base: 1420, rise: 18, waves: 1, air: 0.04, low: 0.10, pool: 80, soft: 0.8, phase: [2.0 + seat, 3.0, 4.4] }, TURF, 0.24);
  grass(o, 867 + seat, 62, (X) => (seat === 1 ? sst(300, 520, Math.abs(X - 580) + 180) * 0.7 : 0.5 + 0.45 * Math.sin(X * 0.0051 + seat)));
  return { things: o.things, hearths };
}

/** 0: oaks along a ridge, over a broad valley; 1: a small hill with a tree that is older than the village one sees far below. */
function heights(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o, hearths: Hearth[] = [];
  o.hill({ base: 1136, rise: 100, waves: 0.8, air: 0.72, low: 0.96, pool: 130, soft: 2.8, phase: [1.2 + 2 * seat, 0.9, 1.4] });
  o.hill({ base: 1190, rise: 110, waves: 0.9, air: 0.56, low: 0.93, pool: 130, soft: 1.7, phase: [3.6 + 2 * seat, 2.2, 0.3] });
  if (seat === 0) {
    const b: Depth = { base: 1270, rise: 60, waves: 0.8, air: 0.34, low: 0.74, pool: 150, soft: 1.2, phase: [0.4, 0.2, 2.6], rough: 4 };
    lea(o, b, TURF, 0.38), trees(o, b, 871, 40, 40, 0, (X) => 0.2 + 0.5 * Math.sin(X * 0.008 + 2));
    const c: Depth = { base: 1372, rise: 0, air: 0.13, low: 0.52, pool: 170, soft: 0.95, phase: [0, 0, 0] };
    const top = (X: number): number => 1412 - rises(X, 180, 900, 210 * 1.02, 1.1);
    rise(o, c, KNOLL, 180, 1412, 900, 210, 0.23, { round: 1.1, light: 0.42, foot: 10 });
    for (const [X, tall, s] of [[566, 118, 0.31], [452, 186, 0.62], [388, 150, 0.17], [246, 204, 0.83], [92, 172, 0.37], [800, 104, 0.71]] as const) oak(o, c, X, top(X) + 7, tall, s);
  } else {
    village(o, 700, 1262, 250, 80, 0.44, 19, 873, hearths, 0.38);
    lea(o, { base: 1264, rise: 22, waves: 0.8, air: 0.30, low: 0.70, pool: 120, soft: 1.2, phase: [2.6, 1.2, 2.6], rough: 4 }, TURF, 0.38);
    const c: Depth = { base: 1392, rise: 0, air: 0.12, low: 0.36, pool: 150, soft: 0.95, phase: [0, 0, 0] };
    rise(o, c, KNOLL, 300, 1424, 640, 176, 0.47, { round: 1.35, light: 0.44, foot: 10 });
    o.put(c, 344, 1424 - rises(344, 300, 640, 180, 1.35) + 9, { kind: LEAFED, half: 176, tall: 250, seed: 0.57, a: [0, 15 * u, 0, 0.26], b: [1, 1.2, 0.10, 0.26], more: [0.05, 0, 0, 0] });
  }
  lea(o, { base: 1418, rise: 24, waves: 1.0, air: 0.04, low: 0.12, pool: 90, soft: 0.8, phase: [0.4 + seat, 2.8, 1.1], rough: 8 }, TURF, 0.24);
  grass(o, 877 + seat, 66, (X) => 0.55 + 0.45 * Math.sin(X * 0.0049 + seat));
  return { things: o.things, hearths };
}

/** A birch: its white bark goes round it in thin sheets, and is black where they have torn. */
function birch(o: Grown, f: Off, X: number, y: number, w: number, r: () => number): void {
  const at = o.trunk(f, X, y, y + 60, w, w * (0.5 + 0.6 * r()), w * 0.8, 1, (r() - 0.5) * 80, r);
  for (let t = 0.03; t < 0.62; t += 0.018 + 0.050 * r()) {
    const [x, yy, ww] = at(t), side = r() < 0.5 ? 1 : -1, long = ww * (0.5 + 0.9 * r());
    o.bough(f, x + side * ww * 0.96, yy, side * long, -ww * 0.10 * r(), w * (0.07 + 0.10 * r()), 0.4, ww * 0.10, 0.4, r());
  }
  o.behind(1, () => {
    for (let i = 0; i < 9; i++) {
      const [x, yy, ww] = at(0.52 + 0.46 * ((i + r()) / 9)), side = i % 2 ? 1 : -1, long = (60 + w * 9) * (0.6 + 0.8 * r());
      const end = o.bough(f, x, yy, side * long * 0.75, -long * 0.42, ww * 0.20, 0.5, side * long * 0.16, long * 0.03, r());
      for (const k of [0.5, 0.75, 1]) { const [bx, by] = end(k), l = long * (0.35 + 0.5 * r()); o.bough(f, bx, by, side * l * 0.18, l, 0.9, 0.3, side * l * 0.12, l * 0.03, r()), o.put(f, LEAVES, bx - side * l * 0.1, by + l * 0.5, 12 + l * 0.30, 14 + l * 0.62, r(), [Math.max(3, 3 + w * 0.2) * o.u, 0.9]); }
    }
  });
}

/** The Chetwood. 0: an old oak by a glade, birches farther in; 1: the woodcutters' trail, a felled trunk by it, birches. */
function* wood(o: Grown, seat: number): Generator<void, void> {
  // (The rows have their own dice: how many are in them hangs on how wide the window is.)
  const r = dice(881 + seat * 20), rows = dice(891 + seat), glade = seat ? 390 : 470;
  const row = (f: Off, step: number, w: number, rich: number, free: number): void => {
    for (let X = step * 0.3; X < o.wide * 0.72; X += step * (0.4 + 1.3 * rows())) if (Math.abs(X - glade) > free) slender(o, f, X, f.foot + 24 * (rows() - 0.5), w * (0.65 + 0.7 * rows()), rows, rich);
  };
  row({ air: 0.87, low: 1, foot: 1180, pool: 300, soft: 2.4 }, 84, 7, 0, 40);
  yield;
  row({ air: 0.70, low: 1, foot: 1236, pool: 300, soft: 1.7 }, 170, 11, 0.6, 90);
  yield;
  const third: Off = { air: 0.42, low: 0.92, foot: 1330, pool: 280, soft: 1.15 }, green = 0.62;
  row(third, 380, 16, 0.9, 200);
  o.ground(third, 1306, 26, 1.0, 12, [1.2 + seat, 0.5, 3.1], green), tufts(o, third, o.line(1306, 26, 1.0, [1.2 + seat, 0.5, 3.1]), rows, 70, 22, green);
  yield;
  const lines: readonly (readonly [Off, number, readonly [number, number, number], readonly (readonly [number, number])[]])[] = seat
    ? [[{ air: 0.18, low: 0.50, foot: 1400, pool: 170, soft: 0.8 }, 1358, [2.4, 1.0, 5.2], [[262, 13], [212, 10], [664, 14], [1210, 17]]], [{ air: 0.05, low: 0.22, foot: 1440, pool: 160, soft: 0.75 }, 1402, [0.6, 2.9, 1.7], [[96, 20], [820, 22], [874, 13]]]]
    : [[{ air: 0.18, low: 0.50, foot: 1400, pool: 170, soft: 0.8 }, 1358, [3.4, 1.0, 5.2], [[640, 14], [980, 18], [120, 15]]], [{ air: 0.05, low: 0.22, foot: 1440, pool: 160, soft: 0.75 }, 1402, [1.6, 2.9, 1.7], [[262, 38], [1340, 24]]]];
  for (const [f, base, turns, stems] of lines) {
    const y = o.line(base, 24, 1.2, turns), near = f.air < 0.1;
    for (const [X, w] of stems) {
      (w < 18 ? birch : slender)(o, f, X, y(X) + 30, w, r, 1);
      yield;
    }
    if (seat && near) {
      // It was cut last winter.
      o.bough(f, 640, y(560) - 14, 340, 22, 20, 14, -4, 4, 0.41, 0.5);
      for (const [t, l, s] of [[0.42, 46, 1], [0.70, 34, -0.6]] as const) o.bough(f, 640 - 340 * t, y(560) - 14 + 22 * t - 10, 26 * s, -l, 5, 1.6, 5, 3, r(), 0.5);
    }
    o.ground(f, base, 24, 1.2, 16, turns, green);
    for (const [X, w] of stems) heap(o, f, X, y(X) + 4, w * 1.3, r(), green);
    tufts(o, f, y, rows, 74, 28, green);
    yield;
  }
}

const LAND = { haze: 0.80, tint: [1.28, 1.26, 0.78], near: [2.05, 2.15, 0.95], pale: [2.5, 2.2, 1.7], lamps: 0.85, lamp: [1, 0.60, 0.25], sway: 4, smoke: [0.5, 0.30, 0], night: [1, 0.15] } satisfies Partial<Zone['scenes']['open'] & object>;
const TOWN = { ...LAND, haze: 0.90, tint: [1.18, 1.02, 0.84], near: [1.55, 1.34, 0.95], sway: 3 } satisfies typeof LAND;

export const bree: Zone = {
  id: 'bree',
  shapes: SHAPES,
  scenes: {
    town: { ...TOWN, make: town, top: 0.55, seats: 2, best: [366, 352], from: 0.62, to: 0.83, say: 'the inn with its lit arch and the village up the hill, or Westhill with houses down the slope between oaks' },
    road: { ...LAND, make: road, tint: [1.20, 1.10, 0.82], best: [362], from: 0.62, to: 0.82, say: 'the road to the gate in the high hedge, a lantern in it, and the hill behind',
      // Somebody who comes home late.
      goers: [{ make: (o, X) => o.put({ base: 190, rise: 0, air: 0.12, low: 0.12, pool: 10, soft: 0.8, phase: [0, 0, 0] }, X, 172, { kind: GLOW, half: 13, tall: 30, seed: 0.5, a: [0.8, 0, 0, 0] }), from: [1300, 1400], to: [560, 1396], seconds: 80, every: [300, 900], when: 'night', bob: [1.2, 0.9] }],
    },
    open: { ...LAND, make: open, seats: 3, best: [390, 372, 350], from: 0.62, to: 0.82, say: 'meadows before the hill with its village; a track between wild hedges; an oak before the Chetwood\'s edge' },
    heights: { ...LAND, make: heights, top: 0.55, seats: 2, best: [366, 350], from: 0.58, to: 0.82, say: 'oaks along a ridge, or an old tree on its hill and the village far below' },
    wood: { grow: wood, like: 'light', seats: 2, best: [380, 390], tint: { far: [1.06, 1.16, 0.80], glow: [1.25, 1.35, 0.9], leaf: [0.92, 1.12, 0.9] }, within: [430, 1080, 330, 240], say: 'the Chetwood: a glade by an old oak, birches, or a felled trunk and birches' },
  },
};
