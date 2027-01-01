// The Angle, and the road through it that nobody has mended for a thousand years: ochre grass and red earth. The road is slabs that the frost has heaved, in twos and threes with grass between them; the
// land is flat, and then cut: a table of land with a red face, long low steps, a stream that has eaten in under its own banks.

import { type Shape, WATER } from '../draw';
import { grass } from '../places';
import { type Depth, Drawn, type Made, SHORE, dice } from '../scenes';
import { lea, turf } from './turf';
import type { Zone } from './zone';

const TURF = 32, SLAB = 33, MILE = 34, DRYWALL = 35, TABLE = 36;
const SHAPES: readonly Shape[] = [
  turf(TURF),
  // One great paving stone, heaved, and sunk again: its top seen flat from above, its near edge in shade and thicker where it tips up, the grass over its foot and over one end of it. a: how it tips; where it is cracked (-1..1; 2: whole); how light; how it leans away (px a height).
  { kind: SLAB, name: 'slab', glsl: `
  vec3 slab() {
    float W = vBox.z, H = vBox.w, seed = vHow.y, u = uSize.y, y = q.y / H, x = (q.x - vA.w * q.y) / W, n = noise(vec2(x * 0.35 + seed, 0.2)).r - 0.5, m = noise(vec2(seed, y * 0.4)).g - 0.5;
    float tip = vA.x * x, low = 0.34 + tip + 0.12 * n, high = 0.90 + tip * 0.55 + 0.14 * n, d = min(min(high - y, y - low + (0.13 + 0.30 * sat(0.5 + x * sign(vA.x))) * step(-0.2, y)) * H, (0.94 - 0.10 * (y - low) + 0.10 * m - abs(x)) * W);
    d = min(d, (1.28 - abs(x) * 0.8 - abs((y - low) / max(high - low, 0.05) - 0.5) * 0.9) * W * 0.6);
    float c = abs(x - vA.y - 0.24 * (y - 0.6) - 0.30 * (noise(vec2(y * 0.6, seed + 0.4)).r - 0.5)) * W - H * 0.045; d = min(d, vA.y > 1.5 ? d : c);
    float tone = vA.z * (0.93 + 0.22 * (noise(q / u * vec2(1.6, 4.0) + seed).r - 0.4)), edge = smoothstep(1.0, -1.0, (y - low) * H); tone = mix(tone, vA.z * 0.14, edge);
    // (In drifts.)
    float px = q.x / u * 1440.0, sod = 0.08 + 0.44 * noise(vec2(px * 0.0050 + seed, 0.3)).r + 0.07 * noise(vec2(px * 0.035, seed)).g, over_ = sat((-x * sign(vA.x + 0.0001) - 0.15 - 0.5 * hash(vec2(seed, 5.0))) * 1.8); sod += over_ * 0.95;
    return vec3(cov(d) * smoothstep(sod - 0.04, sod + 0.08, y), mix(tone, 0.34, 0.6 * smoothstep(sod + 0.22, sod, y)), 0.0);
  }` },
  // A milestone: a squat square post with a worn head, two lines cut across it. more.x: how it leans. a: how light.
  { kind: MILE, name: 'milestone', glsl: `
  vec3 milestone() {
    float W = vBox.z, H = vBox.w, seed = vHow.y, u = uSize.y, x = (q.x - vMore.x * q.y) / W, y = q.y / H, n = noise(vec2(y * 0.5, seed + step(0.0, x))).r - 0.5;
    float top = 0.985 - 0.16 * pow(abs(x), 2.4) - 0.05 * x + 0.05 * (noise(vec2(x * 0.5, seed)).g - 0.5), d = min((top - y) * H, (0.86 + 0.10 * (1.0 - y) + 0.09 * n - abs(x)) * W);
    float tone = vA.x * (0.94 + 0.20 * (noise(q / u * 5.0 + seed).r - 0.4)) * (1.0 - 0.09 * smoothstep(0.30, 0.42, x)) * (1.0 - 0.80 * smoothstep(0.035, 0.015, abs(x - 0.36))), cut_ = max(smoothstep(0.016, 0.006, abs(y - 0.70)), smoothstep(0.016, 0.006, abs(y - 0.62))) * step(abs(x + 0.18), 0.40);
    tone = mix(tone, 0.12, 0.8 * cut_); tone = mix(tone, 0.42, smoothstep(0.24, 0.02, y - 0.3 * (noise(vec2(x * 0.7, seed + 0.2)).g - 0.4))); return vec3(cov(d) * smoothstep(0.0, 0.05, y), tone, 0.0);
  }` },
  // A wall of field stones, laid without mortar, over all the width: whole, then down to a heap, then whole. a: where it has fallen (X), how wide, px; how light.
  { kind: DRYWALL, name: 'drywall', glsl: `
  vec3 drywall() {
    float u = uSize.y / 1440.0, H = vBox.w, X = (uSize.x - (vBox.x + q.x)) / u, seed = vHow.y, y = q.y / H, k = abs(X - vA.x) / vA.y, dip = 0.80 * smoothstep(1.15, 0.45, k + 0.35 * (noise(vec2(X * 0.0030, seed)).r - 0.5)) + 0.26 * smoothstep(0.58, 0.70, noise(vec2(X * 0.0011, seed + 0.4)).g);
    float row = floor(q.y / u / 11.0 + 0.5 * (noise(vec2(X * 0.0022, seed)).r - 0.5)), wide = 24.0 + 26.0 * hash(vec2(row, 7.0)), s = X / wide + hash(vec2(row, 3.0)), one = floor(s), h = hash(vec2(one, row + 4.0));
    vec2 f = vec2(min(fract(s), 1.0 - fract(s)) * wide, 0.0); float fy = fract(q.y / u / 11.0 + 0.5 * (noise(vec2(X * 0.0022, seed)).r - 0.5)); f.y = min(fy, 1.0 - fy) * 11.0;
    float top = 1.0 - dip - 0.07 * h, d = (top - y) * H; if (d < -4.0) return vec3(0.0);
    float gap = smoothstep(-0.4, 1.3, min(f.x, f.y + 0.4)), tone = vA.z * (0.96 + 0.13 * h) * mix(0.12, 1.0, gap); tone = mix(tone, 0.40, smoothstep(0.22, 0.0, y - 0.20 * noise(vec2(X * 0.0035, seed)).g));
    return vec3(cov(d) * smoothstep(-0.01, 0.03, y), tone, 0.0);
  }` },
  // Land that ends in a cut: grass above, hanging over a red face with runnels down it, and what has come down from it, grown again. a: as the ground's, and how light the grass is; b as the ground's; more: how light the face is, how high, px, how much of it is grass again at the foot (0: none).
  { kind: TABLE, name: 'tableland', glsl: `
  float tableTop(float X) { return vA.x * (smoothstep(-0.36, 0.20, 0.62 * sin(X * 0.0036 * vA.y + vB.x) + 0.38 * sin(X * 0.0083 * vA.y + vB.y)) - 0.5 + 0.022 * sin(X * 0.0090 * vA.y + vB.z)); }
  vec3 tableland() {
    float u = vB.w, X = (uSize.x - (vBox.x + q.x)) / u, d = vBox.w * 0.5 + tableTop(X) - q.y; if (d < -4.0) return vec3(0.0);
    float down = d / u, flat_ = smoothstep(0.9, 0.25, abs(tableTop(X + 14.0) - tableTop(X - 14.0)) / (28.0 * u)), up = sat(tableTop(X) / vA.x + 0.5), high = vMore.z * (0.35 + 0.65 * up) * (0.82 + 0.40 * (noise(vec2(X * 0.0017, vB.y)).r - 0.4));
    float lip = 7.0 + 12.0 * noise(vec2(X * 0.0060, vB.x)).g, run = noise(vec2(X * 0.0058 + 0.10 * sin(down * 0.03), 0.35 + down * 0.0006)).r, foot = high * (0.86 + 0.34 * run);
    float grassy = vA.w * (0.90 + 0.75 * (noise(vec2(X * 0.0011 - down * 0.0006, down * 0.0060 + vB.y)).g - 0.4) + 0.35 * (noise(vec2(X * 0.0060 - down * 0.004, down * 0.022)).r - 0.5)), face = vMore.y * (1.0 + 0.26 * (run - 0.4)) * (1.0 - 0.86 * smoothstep(lip + 12.0, lip, down)) ;
    float red = smoothstep(lip - 1.5, lip + 1.5, down) * (vMore.w > 0.0 ? smoothstep(foot + 16.0, foot - 12.0, down) : 1.0) * mix(0.0, 1.0, flat_);
    return vec3(cov(d), mix(grassy, face, red) * smoothstep(-2.0, 7.0, down), 0.0);
  }` },
];

const slab = (o: Drawn, d: Depth, X: number, y: number, half: number, tall: number, tip: number, crack: number, seed: number, lean = 0): void =>
  void o.put({ ...d, base: y }, X, y, { kind: SLAB, half, tall, seed, a: [tip, crack, 1.0, lean] });
const table = (o: Drawn, d: Depth, light: number, red: number, high: number, foot: number, mirror = false): void => {
  o.hill(d, mirror);
  const h = o.things.at(-1)!;
  Object.assign(h, { kind: TABLE, a: [h.a![0], h.a![1], 0, light], more: [0, red, high, foot] });
};
const NEAR: Depth = { base: 1420, rise: 18, waves: 1, air: 0.05, low: 0.10, pool: 80, soft: 0.8, phase: [2.0, 3.0, 4.4] };
/** A plain that goes away: hardly a wave in it. */
const plain = (o: Drawn, t: number): void => {
  o.hill({ base: 1150, rise: 14, waves: 0.6, air: 0.80, low: 0.95, pool: 70, soft: 2.6, phase: [0.6 + t, 1.2, 3.0] });
  lea(o, { base: 1186, rise: 12, waves: 0.6, air: 0.60, low: 0.84, pool: 80, soft: 1.9, phase: [2.6 + t, 0.4, 1.0] }, TURF, 0.56);
};

/** The broken road: its slabs come in from the left, close by, and are lost in the grass to the right; a milestone leans over them. */
function road(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o, r = dice(1701);
  plain(o, 0);
  const d: Depth = { base: 1226, rise: 10, waves: 0.7, air: 0.40, low: 0.16, pool: 200, soft: 1.3, phase: [1.4, 4.0, 2.2] };
  lea(o, d, TURF, 0.56);
  // (Along a bend: t 0 far off on the right, 1 at one's feet on the left, and on past it.)
  const at = (t: number): [number, number, number] => [150 + 380 * t + 560 * t * t * t, 1238 + 128 * t ** 1.15, 0.17 + 0.83 * t];
  const all: (() => void)[] = [];
  for (let t = 0.02; t < 1.12; t += 0.034 + 0.048 * t) for (const side of [-1, 0, 1]) {
    const [X, y, k] = at(t), [a, b, c, e, f] = [r(), r(), r(), r(), r()], half = 62 * k * (0.75 + 0.5 * a), yy = y + side * 27 * k + 9 * k * (b - 0.5);
    if (c < 0.30 + 0.12 * Math.abs(side) + 0.18 * Math.sin(t * 9 + side)) continue;
    const g = { ...d, air: Math.max(0.09, 0.42 - 0.34 * t), low: Math.max(0.12, 0.42 - 0.3 * t), pool: 60 };
    all.push(() => { slab(o, g, X + side * 30 * k + 40 * k * (a - 0.5), yy, half, 38 * k * (0.9 + 0.5 * e), 0.50 * (e - 0.5), f < 0.35 ? (f - 0.17) * 3 : 2, a, -0.5); });
  }
  for (const one of all) one();
  o.put({ ...d, air: 0.11, low: 0.16, base: 1372, pool: 80 }, 344, 1372, { kind: MILE, half: 30, tall: 132, seed: 0.37, a: [1.04, 0, 0, 0], more: [0.10, 0, 0, 0] });
  lea(o, { ...NEAR, base: 1424 }, TURF, 0.30), grass(o, 1711, 60, (X) => 0.5 + 0.5 * Math.sin(X * 0.0051 + 1));
  void u;
  return { things: o.things };
}

/** 0: a field wall over the plain, down in one place; 1: land that falls in long low steps, red where each is broken off. */
function open(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o;
  plain(o, seat * 2.2);
  const b: Depth = { base: 1232, rise: 14, waves: 0.7, air: 0.38, low: 0.62, pool: 90, soft: 1.3, phase: [1.4 + seat, 4.0, 2.2] };
  if (seat === 0) {
    lea(o, b, TURF, 0.60);
    const d: Depth = { base: 1318, rise: 0, air: 0.10, low: 0.16, pool: 80, soft: 1.0, phase: [0, 0, 0] };
    lea(o, { ...d, base: 1290, rise: 12, air: 0.24, low: 0.36, phase: [0.4, 2.0, 1.1] }, TURF, 0.60);
    o.put(d, o.wide / 2, 1350, { kind: DRYWALL, half: o.wide / 2 + 20, tall: 88, seed: 0.37, a: [400, 104, 1.02, 0] });
    for (const [X, y, half, s] of [[362, 1358, 26, 0.3], [412, 1366, 34, 0.7], [466, 1356, 20, 0.1], [436, 1382, 22, 0.9]] as const) slab(o, { ...d, air: 0.11, low: 0.15 }, X, y, half, half * 0.7, (s - 0.5) * 0.3, 2, s);
    lea(o, { base: 1384, rise: 16, waves: 0.8, air: 0.09, low: 0.18, pool: 80, soft: 0.9, phase: [2.4, 1.0, 0.3] }, TURF, 0.52);
  } else {
    table(o, { base: 1226, rise: 44, waves: 0.7, air: 0.42, low: 0.60, pool: 70, soft: 1.4, phase: [3.3, 0.6, 1.0] }, 0.58, 1.04, 30, 1);
    table(o, { base: 1292, rise: 74, waves: 0.62, air: 0.24, low: 0.36, pool: 80, soft: 1.1, phase: [2.05, 4.4, 2.6] }, 0.58, 1.04, 46, 1);
    table(o, { base: 1384, rise: 66, waves: 0.75, air: 0.10, low: 0.18, pool: 70, soft: 0.9, phase: [5.0, 1.6, 0.4] }, 0.54, 1.04, 40, 1);
  }
  lea(o, { ...NEAR, base: 1424, phase: [2.0 + seat, 3.0, 4.4] }, TURF, 0.30), grass(o, 1721 + seat, 58, (X) => 0.5 + 0.5 * Math.sin(X * 0.0051 + seat * 2));
  void u;
  return { things: o.things };
}

/** A table of land, and another behind it: flat above, and red where it is cut. */
function heights(W: number, H: number): Made {
  const o = new Drawn(W, H);
  table(o, { base: 1120, rise: 110, waves: 0.8, air: 0.70, low: 0.95, pool: 150, soft: 2.2, phase: [2.6, 0.9, 1.4] }, 0.5, 1.04, 60, 1);
  lea(o, { base: 1200, rise: 14, waves: 0.7, air: 0.52, low: 0.76, pool: 80, soft: 1.6, phase: [2.6, 0.4, 1.0] }, TURF, 0.56);
  const c = { base: 1236, rise: 230, waves: 0.8, air: 0.24, low: 0.46, pool: 190, soft: 1.1, phase: [1.68, 4.6, 4.6] } satisfies Depth;
  table(o, c, 0.56, 1.04, 112, 1);
  lea(o, { base: 1384, rise: 30, waves: 0.8, air: 0.10, low: 0.22, pool: 90, soft: 0.9, phase: [3.3, 1.7, 0.8] }, TURF, 0.54);
  lea(o, { ...NEAR, phase: [0.4, 2.8, 1.1] }, TURF, 0.30), grass(o, 1731, 54, (X) => 0.5 + 0.5 * Math.sin(X * 0.0049));
  return { things: o.things };
}

/** The dark stream, under a bank that it has cut itself. */
function water(W: number, H: number): Made {
  const o = new Drawn(W, H), at = SHORE * 1440;
  plain(o, 1.1);
  const far: Depth = { base: at + 40, rise: 150, waves: 0.8, air: 0.22, low: 0.34, pool: 110, soft: 1.1, phase: [1.75, 4.6, 2.6] };
  table(o, { ...far, base: at + 24, rise: 60, air: 0.42, low: 0.6, phase: [3.1, 0.2, 1.0] }, 0.56, 1.04, 60, 0);
  table(o, far, 0.56, 1.04, 130, 0);
  table(o, { ...far, base: at + 52, rise: 120, air: 0.58, low: 0.40, soft: 3.5 }, 0.45, 1.04, 130, 0, true);
  o.things.push({ kind: WATER, x: W / 2, y: H, half: W / 2 + 20, tall: H * (1 - SHORE) - 46 * o.u, seed: 0, soft: 1.6, air: 0.62, low: 0.06, foot: H, pool: 1 });
  table(o, { base: 1406, rise: 110, waves: 0.7, air: 0.08, low: 0.12, pool: 60, soft: 0.9, phase: [2.9, 0.9, 2.2] }, 0.50, 1.04, 44, 0);
  lea(o, { ...NEAR, base: 1426, rise: 12 }, TURF, 0.30), grass(o, 1741, 60, (X) => 0.4 + 0.5 * Math.sin(X * 0.007 + 1));
  return { things: o.things };
}

const GREY: [number, number, number] = [1.66, 1.54, 1.38], RED: [number, number, number] = [2.05, 1.14, 0.76];
const LAND = { haze: 0.82, tint: [1.72, 1.34, 0.80], near: [2.25, 1.62, 0.66], pale: RED, bare: 0.85, sway: 4, night: [0.95, 0.42] } satisfies Partial<Zone['scenes']['open'] & object>;
export const brokenRoad: Zone = {
  id: 'broken-road',
  shapes: SHAPES,
  scenes: {
    road: { ...LAND, make: road, pale: GREY, best: [344], from: 0.60, to: 0.82, say: 'the broken road: heaved slabs in the grass, a milestone that leans' },
    open: { ...LAND, make: open, seats: 2, best: [440, 420], from: 0.60, to: 0.82, own: { 0: { pale: GREY } }, say: 'a dry stone wall over ochre grass; land in low red steps' },
    heights: { ...LAND, make: heights, above: (W) => [[0, 2 * W]], top: 0.55, best: [380], from: 0.58, to: 0.82, say: 'a table of land with a red face' },
    water: { ...LAND, make: water, water: true, haze: 0.90, best: [380], from: 0.58, to: 0.80, say: 'a dark stream under the bank that it has cut' },
  },
};
