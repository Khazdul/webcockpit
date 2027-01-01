// Fangorn: the oldest trees there are, straight up out of sight, grey and brown, with beards of lichen from every bough; still air that nothing has moved for long, and the light
// that is left of a light. Not evil, and not kind: it has only stood there longer than all else. Now and then one of them is shorter than the others, and has a beard of its own.

import { type Shape, WATER } from '../draw';
import { BEARD, type Grown, type Off } from '../grown';
import { grass } from '../places';
import { type Depth, Drawn, type Made, SHORE, dice } from '../scenes';
import { heap, tufts } from '../woods';
import { lea, turf } from './turf';
import type { Zone } from './zone';

type At = (t: number) => [number, number, number];
/** Lichen along a bough that was just drawn, behind it: here much, there none. */
function beards(o: Grown, f: Off, end: (t: number) => [number, number], from: number, to: number, long: number, r: () => number): void {
  o.behind(1, () => {
    for (let k = from; k < to; k += 0.09 + 0.17 * r() * (r() < 0.3 ? 2 : 1)) {
      const [x, y] = end(k), [x1, y1] = end(k - 0.03), [x2, y2] = end(k + 0.03), l = long * (0.35 + 1.0 * r()) * (1.15 - 0.45 * k), slope = Math.max(-1, Math.min(1, (y2 - y1) / (x1 - x2 || 1)));
      o.put(f, BEARD, x, y, 9 + l * (0.13 + 0.15 * r()), l, r(), [0.94, 0.62, slope]);
    }
  });
}
/** One of the old ones: `w` px to each side of its middle; its foot spreads like a hill, its boughs are as thick as trees, and lichen hangs from them. `rich`: how many of those. */
function elder(o: Grown, f: Off, X: number, y: number, w: number, lean: number, r: () => number, rich: number, long = 1): At {
  if (rich >= 1) for (let i = 0; i < 6; i++) {
    const side = i % 2 ? 1 : -1, out = w * (1.5 + 1.9 * r());
    o.bough(f, X - side * w * (0.45 + 0.25 * r()), y - 20 - w * (0.75 - 0.08 * i), side * out, w * (0.60 + 0.30 * r()), w * (0.40 - 0.030 * i), w * 0.06, side * w * (0.20 + 0.16 * r()), w * 0.10, r(), 0, 0.6);
  }
  const at = o.trunk(f, X, y, y + 60, w, w * (0.22 + 0.25 * r()), w * 0.85, 0, lean, r, 0.55);
  if (rich <= 0) return at;
  o.behind(1, () => {
    for (let i = 0, n = Math.round(2 + 3 * rich); i < n; i++) {
      // (Out, and a little down at last under what it carries.)
      const t = 0.44 + 0.50 * ((i + r()) / n), side = i % 2 ? 1 : -1, [x, yy, ww] = at(t), out = (w * (3.0 + 3.0 * r()) + 60) * long, dy = out * (-0.10 + 0.30 * r());
      const end = o.bough(f, x, yy, side * out, dy, ww * (0.26 + 0.12 * r()), ww * 0.06, -side * out * (0.06 + 0.08 * r()), out * 0.035, r(), 0, 0.5);
      beards(o, f, end, 0.10 + 0.14 * r(), 0.97, 50 + w * 2.0, r);
    }
  });
  return at;
}

/** 0: two of the old ones, and grey air between them; 1: one that is slighter than the rest, in a small open place by itself; 2: a way between two uneven sides, tree after tree into the twilight. */
function* wood(o: Grown, seat: number): Generator<void, void> {
  const r = dice(1201 + seat * 17), rows = dice(1251 + seat), at = [384, 372, 380][seat]!, green = 0.22;
  const row = (f: Off, step: number, w: number, rich: number, free: number): void => {
    for (let X = step * 0.2; X < o.wide * 0.72; X += step * (0.4 + 1.3 * rows())) if (Math.abs(X - at) > free) elder(o, f, X, f.foot + 24 * (rows() - 0.5), w * (0.6 + 0.8 * rows()), (rows() - 0.5) * 60, rows, rich);
  };
  row({ air: 0.87, low: 1, foot: 1170, pool: 340, soft: 2.6 }, seat === 2 ? 74 : 104, 16, 0, 20);
  yield;
  row({ air: 0.72, low: 1, foot: 1220, pool: 330, soft: 1.9 }, seat === 2 ? 170 : 230, 27, 0.35, seat === 2 ? 40 : 90);
  yield;
  const mid: Off = { air: 0.44, low: 0.92, foot: 1330, pool: 290, soft: 1.2 }, near: Off = { air: 0.06, low: 0.24, foot: 1440, pool: 160, soft: 0.8 };
  const stems = [[[556, 38, 10], [1010, 46, -20], [1500, 42, 20]], [[640, 48, 20], [96, 44, -16], [1090, 50, 10], [1560, 46, 0]], [[740, 34, 12], [1190, 40, 16], [1420, 34, 0]]][seat]!;
  for (const [X, w, l] of stems as [number, number, number][]) elder(o, mid, X, 1334, w, l, r, 0.9), yield;
  o.ground(mid, 1308, 20, 1.0, 14, [1.2 + seat, 0.5, 3.1], green);
  const turns = [0.6 + seat, 2.9, 1.7] as const, y = o.line(1390, 22, 1.2, turns);
  if (seat === 1) {
    const n: Off = { air: 0.14, low: 0.40, foot: 1410, pool: 150, soft: 0.85 };
    ent(o, n, at, y(at) + 6, r), yield;
  }
  if (seat === 2) {
    // Two uneven sides, that come together where the last light is.
    const all = [[128, 19, 0.62, 1262], [-112, 21, 0.56, 1270], [205, 27, 0.47, 1290], [-178, 33, 0.38, 1312], [316, 44, 0.27, 1342], [-290, 50, 0.20, 1366]] as const;
    for (const [off, w, air, foot] of all) {
      const f: Off = { air, low: Math.min(0.94, air + 0.34), foot, pool: 230, soft: 0.8 + air };
      elder(o, f, at + off, foot + 6, w, -Math.sign(off) * w * 0.5, r, 1, 0.7);
      o.ground(f, foot - 8, 14, 1.0, 12, [off, 0.5, 3.1], green), tufts(o, f, () => foot - 8, r, 260, 10 + w * 0.2, green);
      yield;
    }
  }
  const big = [[[190, 92, 24], [860, 104, -30], [1420, 80, 20]], [[812, 96, -24], [1440, 84, 16]], [[930, 104, -24], [1540, 82, 12]]][seat]!;
  for (const [X, w, l] of big as [number, number, number][]) elder(o, near, X, y(X) + 36, w, l, r, 1.1), yield;
  o.ground(near, 1390, 22, 1.2, 16, turns, green);
  for (const [X, w] of big as [number, number, number][]) heap(o, near, X, y(X) + 10, w * 0.62, r(), green);
  tufts(o, near, y, rows, 120, 24, green);
}
/** It is a tree: old, slighter than the others, two boughs that hang as if it were tired, and a beard. Whoever looks twice may think what they like. */
function ent(o: Grown, f: Off, X: number, y: number, r: () => number): void {
  const w = 46;
  for (const [side, out, w0] of [[1, 118, 21], [-1, 104, 20], [1, 70, 15], [-1, 146, 13], [-1, 52, 12]] as const) o.bough(f, X - side * w * 0.6, y - 34, side * out, 46, w0, 2, side * 12, 6, r(), 0, 0.5);
  const at = o.trunk(f, X, y + 14, y + 74, w, 17, 44, 0, -30, r, 0.5);
  const twigs = (end: (t: number) => [number, number], side: number, long: number): void => {
    for (const k of [0.66, 0.84, 0.98]) { const [bx, by] = end(k); o.bough(f, bx, by, side * (6 + 30 * r()), long * (0.7 + 0.6 * r()), 3.4, 0.5, side * 8, 5, r()); }
  };
  o.behind(1, () => {
    const [x, yy] = at(0.36), end = o.bough(f, x, yy, 214, 132, 21, 4, -44, 9, 0.21, 0, 0.5);
    beards(o, f, end, 0.34, 0.9, 92, r), twigs(end, 1, 62);
    const [x2, y2] = at(0.60), high = o.bough(f, x2, y2, 230, -80, 19, 3, 22, 9, r(), 0, 0.5); beards(o, f, high, 0.25, 0.95, 116, r);
  });
  // (The other one comes out of it on this side, and the beard hangs where it does.)
  const [x, yy] = at(0.435), end = o.bough(f, x - w * 0.62, yy - 6, -(w * 1.2 + 190), 108, 27, 4, 40, 7, 0.55, 0, 0.5);
  o.behind(1, () => { for (const [k, l, wd] of [[0.10, 150, 20], [0.17, 226, 24], [0.25, 128, 18]] as const) { const [bx, by] = end(k); o.put(f, BEARD, bx, by - 4, wd, l, 0.37 + k, [0.90, 0.52, 0.15]); } });
  beards(o, f, end, 0.46, 0.9, 80, r), twigs(end, -1, 58);
}

/** Trunks along a depth from the right edge, never twice as far from each other, up into the dusk. `free`: about that X there are none. */
function boles(o: Drawn, d: Depth, seed: number, step: number, w: number, tall: number, mirror = false, free: readonly [number, number] = [0, 0]): void {
  const r = dice(seed);
  for (let X = step * 0.3; X < o.wide * 0.98; X += step * (0.30 + 1.4 * r())) {
    const wide = w * (0.55 + 0.9 * r()), crook = r(), s = r(); if (Math.abs(X - free[0]) < free[1]) continue;
    bole(o, d, X, o.ground(d, X) / o.u + 6 + wide * d.rise * 0.004, wide, tall * (0.85 + 0.3 * s), s, { crook: wide * (0.3 + 0.5 * crook), mirror });
  }
}
function bole(o: Drawn, d: Depth, X: number, y: number, w: number, tall: number, seed: number, { crook = w * 0.4, mirror = false, light = 0.10, spread = 1.0, lean = 0, lost = 0 } = {}): void {
  const { u } = o;
  for (const m of mirror ? [true, false] : [false]) o.put(d, X, y, { kind: BOLE, half: w * (1.6 + spread) + crook + 6, tall, seed, a: [w * u, w * spread * u, crook * u, light], b: [lost, 0, 0, 0], more: [lean, 0, 0, 0], mirror: m, ...(m ? { soft: 3 * u } : {}) });
}

/** Long grass that nobody has gone through, and the forest behind it: no wall of leaves, but trunk behind trunk, up out of sight. */
function open(W: number, H: number): Made {
  const o = new Drawn(W, H);
  const row = (d: Depth, seed: number, step: number, w: number, tall: number): void => (boles(o, d, seed, step, w, tall), lea(o, d, TURF, 0.40));
  row({ base: 1186, rise: 26, waves: 0.7, air: 0.80, low: 0.95, pool: 130, soft: 3, phase: [0.4, 1.2, 3.0] }, 1311, 74, 12, 440);
  row({ base: 1214, rise: 30, waves: 0.8, air: 0.62, low: 0.88, pool: 130, soft: 2.2, phase: [2.2, 3.0, 1.0] }, 1313, 142, 21, 520);
  row({ base: 1254, rise: 30, waves: 0.8, air: 0.38, low: 0.64, pool: 120, soft: 1.4, phase: [1.0, 0.6, 2.4] }, 1319, 340, 36, 550);
  lea(o, { base: 1330, rise: 30, waves: 0.8, air: 0.17, low: 0.34, pool: 90, soft: 1.0, phase: [4.6, 1.0, 0.3] }, TURF, 0.50);
  lea(o, { base: 1420, rise: 18, waves: 1, air: 0.04, low: 0.10, pool: 80, soft: 0.8, phase: [2.0, 3.0, 4.4] }, TURF, 0.28);
  grass(o, 1283, 92, (X) => 0.65 + 0.35 * Math.sin(X * 0.0051));
  return { things: o.things };
}

/** The wood climbs a ridge, and goes on up behind it. */
function heights(W: number, H: number): Made {
  const o = new Drawn(W, H);
  const step = (d: Depth, seed: number, by: number, w: number, tall: number, free: readonly [number, number] = [0, 0]): void => (boles(o, d, seed, by, w, tall, false, free), lea(o, d, TURF, 0.34));
  step({ base: 1080, rise: 120, waves: 1.0, air: 0.86, low: 0.97, pool: 200, soft: 3, phase: [0.75, 1.4, 1.0], rough: 14 }, 1321, 84, 12, 380);
  step({ base: 1166, rise: 150, waves: 0.9, air: 0.66, low: 0.92, pool: 190, soft: 2.2, phase: [1.05, 0.8, 2.0], rough: 8 }, 1331, 190, 22, 420);
  const d: Depth = { base: 1286, rise: 170, waves: 0.8, air: 0.32, low: 0.58, pool: 190, soft: 1.25, phase: [0.85, 1.3, 0.4], rough: 8 };
  for (const [X, w, s] of [[172, 44, 0.31], [588, 34, 0.71], [1010, 48, 0.13], [1420, 38, 0.52], [1800, 46, 0.2]] as const) bole(o, d, X, o.ground(d, X) / o.u + 14 + w * 0.8, w, 560, s);
  lea(o, d, TURF, 0.36);
  lea(o, { base: 1420, rise: 26, waves: 1, air: 0.06, low: 0.14, pool: 80, soft: 0.8, phase: [0.4, 2.8, 1.1] }, TURF, 0.20);
  grass(o, 1291, 46, (X) => 0.5 + 0.5 * Math.sin(X * 0.006));
  return { things: o.things };
}

/** The Entwash, clear and quiet between the old trees; one of them holds a bough out over it. */
function water(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o, at = SHORE * 1440;
  const shore: Depth = { base: at - 3, rise: 8, air: 0.56, low: 0.90, pool: 90, soft: 1.8, phase: [2.0, 0.4, 3.1] };
  boles(o, { ...shore, base: at - 14, air: 0.86, low: 0.97, soft: 3 }, 1301, 86, 15, 430), boles(o, { ...shore, base: at - 8, air: 0.72, low: 0.94, soft: 2.4 }, 1303, 190, 24, 480);
  o.hill({ ...shore, air: 0.80, low: 0.94, rough: 8 });
  o.things.push({ kind: WATER, x: W / 2, y: H, half: W / 2 + 20, tall: H * (1 - SHORE), seed: 0, soft: 1.6, air: 0.92, low: 0.10, foot: H, pool: 1 });
  const other: Depth = { ...shore, base: at + 2, rise: 0, air: 0.46, low: 0.78, soft: 1.5 };
  o.hill({ ...other, base: at + 1, rise: 14, waves: 1.2 }, true);
  for (const [X, w, s] of [[520, 27, 0.31], [842, 34, 0.71], [936, 22, 0.13], [1390, 38, 0.52], [1760, 30, 0.27]] as const) { o.put({ ...other, air: 0.60 }, X, at + 6, { kind: BOLE, half: w * 3, tall: 230, seed: s, a: [w * u, w * u, w * 0.4 * u, 0.10], mirror: true, soft: 3 * u }); bole(o, other, X, at + 5, w, 560, s); }
  o.hill({ ...other, base: at + 1, rise: 14, waves: 1.2, ends: o.wide * 1.1 });
  // The near one stands on a point of the bank, and holds its bough out from there.
  const bank: Depth = { base: at + 34, rise: 26, air: 0.12, low: 0.22, pool: 70, soft: 1.0, phase: [0.9, 1.4, 0.2], ends: 520 }, y = o.ground(bank, 130) / u;
  o.put(bank, 336, y - 176, { kind: LIMB, half: 210, tall: 230, seed: 0.62, a: [25 * u, 0.20, 0, 0], b: [150 * u, 0.70, 0, 0] });
  o.put(bank, 130, y + 34, { kind: BOLE, half: 260, tall: 250, seed: 0.37, a: [74 * u, 85 * u, 26 * u, 0.10], b: [-1, 0, 0, 0], mirror: true, soft: 5 * u, air: 0.13, low: 0.13 });
  bole(o, bank, 130, y + 16, 74, 575, 0.37, { spread: 1.15, crook: 26, lost: 0.66 });
  o.hill(bank, true), o.hill(bank);
  lea(o, { base: 1424, rise: 14, waves: 1, air: 0.03, low: 0.08, pool: 60, soft: 0.8, phase: [2.0, 3.0, 4.4] }, TURF, 0.16);
  grass(o, 1307, 78, (X) => 0.4 + 0.5 * Math.sin(X * 0.007 + 1));
  return { things: o.things };
}

const TURF = 32, BOLE = 33, LIMB = 34;
const SHAPES: readonly Shape[] = [
  turf(TURF),
  // One of the old trunks: wide at its foot, and upwards lost in the dusk under its own crown. a: half its width, how far its foot spreads, how crooked it is, px; how light; b: from where it is lost, part of its height (0.42).
  { kind: BOLE, name: 'bole', glsl: `
  vec3 bole() {
    float t = sat(q.y / vBox.w), seed = vHow.y, mid = vA.z * (noise(vec2(t * 0.16, seed)).r - 0.5) * 2.0 * smoothstep(0.0, 0.15, t);
    float w = vA.x * (1.0 - 0.22 * t) + vA.y * exp(-max(q.y, 0.0) / (vA.x * 1.5)) + (noise(vec2(q.y / vA.x * 0.035 + seed, step(mid, q.x) * 0.5)).r - 0.5) * vA.x * 0.42, x = q.x - mid;
    float a = cov(w - abs(x)); if (a <= 0.0) return vec3(0.0);
    float k = clamp(x / w, -1.0, 1.0), fur = noise(vec2(k * 0.16 + seed, q.y / vA.x * 0.022 + seed)).b;
    return vec3(a * smoothstep(1.0, vB.x < 0.0 ? 0.0 : max(vB.x, 0.42), t) * smoothstep(-1.0, 5.0, q.y - 5.0 * noise(vec2(q.x / uSize.y * 9.0, seed)).r), vA.w * (0.72 + 0.75 * (fur - 0.25)) * (0.85 + 0.3 * abs(k)), 0.0);
  }` },
  // A bough that goes out to the left from where the trunk is, and the lichen that hangs from all of it. a: half its width where it begins, px; how far it hangs through; b: how long the lichen is, px; how light.
  { kind: LIMB, name: 'limb', glsl: `
  vec3 limb() {
    float seed = vHow.y, u = uSize.y / 1440.0, t = sat(0.5 - 0.5 * q.x / vBox.z), at = vBox.w * (0.86 - vA.y * 4.0 * t * (1.0 - t) * 0.8 - 0.16 * t + (noise(vec2(t * 0.42 + seed, 0.2)).r - 0.5) * 0.24), w = vA.x * mix(1.0, 0.10, pow(t, 0.7)) * (0.85 + 0.3 * noise(vec2(t * 0.9, seed)).g);
    float d = min(w - abs(q.y - at), vBox.z - abs(q.x)), a = cov(d), down = (at - q.y) / u, x = (q.x / u + (noise(vec2(q.y / u * 0.0009, seed)).r - 0.5) * 14.0) / 2.6;
    float long_ = vB.x / u * (0.10 + 1.0 * smoothstep(0.36, 0.72, noise(vec2(x * 0.012 + seed, 0.3)).r)) * smoothstep(1.0, 0.90, t) * smoothstep(0.02, 0.10, t), k = down / max(long_, 1.0);
    if (down < 0.0 || k > 1.0) return vec3(a, 0.13, 0.0);
    float hair = noise(vec2(x * 0.050 + seed * 3.0, down * 0.0007 + seed)).b * 0.55 + noise(vec2(x * 0.125 + seed, down * 0.0018)).g * 0.45, thr = 0.24 + 0.34 * pow(k, 0.8), here = smoothstep(thr, thr + 0.16, hair) * smoothstep(1.0, 0.72, k) * 0.94;
    return vec3(max(a, here), mix(vB.y * (0.72 + 1.0 * (hair - 0.40)), 0.13, a), 0.0);
  }` },
];

const LAND = { haze: 0.86, tint: [1.06, 1.02, 0.84], near: [1.45, 1.30, 0.90], sway: 3, night: [0.95, 0.2] } satisfies Partial<Zone['scenes']['open'] & object>;

export const fangorn: Zone = {
  id: 'fangorn',
  shapes: SHAPES,
  scenes: {
    open: { ...LAND, make: open, above: (W) => [[0, 2 * W]], top: 0.42, best: [380], from: 0.52, to: 0.80, night: [1.6, 0.1], tint: [1.10, 1.04, 0.80], near: [1.6, 1.45, 0.85], sway: 7, say: 'long grass before the forest, trunk behind trunk up out of sight' },
    heights: { ...LAND, make: heights, above: (W) => [[0, 2 * W]], top: 0.36, best: [396], from: 0.40, nightly: 0.40, to: 0.74, night: [1.4, 0.1], say: 'the old trunks up a ridge, and more of them behind it' },
    water: { ...LAND, make: water, bare: 0.85, bareFrom: 0.12, above: (W) => [[0, 2 * W]], top: 0.38, best: [360], from: 0.50, to: 0.77, haze: 0.90, tint: [0.98, 0.98, 0.88], near: [1.2, 1.12, 0.86], night: [2.0, 0], sway: 0, water: true, say: 'the Entwash, clear and quiet between trunks that are lost upwards; a bough with lichen over it' },
    wood: { grow: wood, like: 'light', seats: 3, best: [384, 372, 380], tint: { far: [0.76, 0.70, 0.66], lit: [0.70, 0.62, 0.55], leaf: [0.40, 0.45, 0.60], glow: [1.0, 0.76, 1.2] }, within: [384, 1060, 240, 260], say: 'very old trees with beards of lichen; one with two tired boughs and a beard; two uneven sides that come together in the twilight' },
  },
};
