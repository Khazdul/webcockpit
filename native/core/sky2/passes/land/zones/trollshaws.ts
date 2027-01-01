// The Trollshaws with the troll warrens: beeches on steep ridges, dark old pines, boulders with moss on them, and on the tops what is left of the castles of Rhudaur.
// Heather and stone on the open ground between.

import { sst } from '../../../../../../src/weather/worker/env';
import { FIR, type Shape, WATER } from '../draw';
import { BLOCK, CRAG, type Grown, HOLE, type Off, STONE as ROUND } from '../grown';
import { grass } from '../places';
import { type Depth, Drawn, type Made, SHORE, dice } from '../scenes';
import { heap, tufts } from '../woods';
import { leafed } from './leafed';
import { bank, boulder, hanger, masonry, ruin, scrub, track, wooded } from './ruin';
import { snag } from './snag';
import { lea, turf } from './turf';
import type { Zone } from './zone';

const TURF = 32, LEAFED = 33, WALLS = 34, STONE = 36, TRACK = 37, BANK = 39, SCRUB = 40, WOOD = 41, LOG = 42, SNAG = 43;
const SHAPES: readonly Shape[] = [
  turf(TURF), leafed(LEAFED), masonry(WALLS), boulder(STONE), track(TRACK), bank(BANK), scrub(SCRUB), hanger(WOOD),
  snag(SNAG),
  // A dead trunk that lies aslant, from its root high up at the right down to the left, with the stumps of its boughs. a: half its width at the root and at its end, px.
  { kind: LOG, name: 'log_', glsl: `
  float limb_(vec2 p, vec2 a, vec2 v, float w0, float w1) { p -= a; float t = sat(dot(p, v) / dot(v, v)); return mix(w0, w1, t) - length(p - v * t); }
  vec3 log_() {
    float W = vBox.z * 0.80, H = vBox.w, seed = vHow.y; vec2 a = vec2(W, H * 0.62), v = vec2(-2.0 * W, -H * 0.62), p = q + (vec2(noise(q / W * 0.30 + seed).r, noise(q / W * 0.30 + seed + 0.4).g) - 0.5) * vA.x * 1.3;
    float d = limb_(p, a, v, vA.x, vA.y);
    d = max(d, limb_(p, a + v * 0.36, vec2(-0.10 * W, H * 0.50), vA.x * 0.34, 0.6)); d = max(d, limb_(p, a + v * 0.36 + vec2(-0.06 * W, H * 0.30), vec2(0.10 * W, H * 0.14), vA.x * 0.16, 0.4));
    d = max(d, limb_(p, a + v * 0.60, vec2(0.05 * W, H * 0.34), vA.x * 0.26, 0.8)); d = max(d, limb_(p, a + v * 0.80, vec2(-0.16 * W, H * 0.40), vA.x * 0.24, 0.5)); d = max(d, limb_(p, a + v * 0.80 + vec2(-0.09 * W, H * 0.225), vec2(-0.12 * W, H * 0.06), vA.x * 0.13, 0.4));
    for (int i = 0; i < 5; i++) { float an = -1.5 + 0.72 * float(i); d = max(d, limb_(p, a, vec2(cos(an) * 0.16 * W, sin(an) * H * 0.34), vA.x * 0.55, 0.8)); }
    return vec3(cov(d), 0.10, 0.0);
  }` },
];

/** A beech by itself: broad, low in its boughs. */
const beech = (o: Drawn, d: Depth, X: number, y: number, tall: number, seed: number, half = 0.44): void =>
  o.put(d, X, y, { kind: LEAFED, half: tall * half, tall, seed, a: [0, Math.max(0.8, tall * 0.026 * o.u), 0, 0.24], b: [0.85, 1, 0.09, 0.20] });
function stones(o: Drawn, d: Depth, all: readonly (readonly [number, number, number])[], tone = 0.16, down = 7): void {
  for (const [X, half, tall] of all) o.put(d, X, o.ground(d, X) / o.u + down, { kind: STONE, half, tall, seed: (X * 0.137) % 1, a: [tone, 0, 0, 0] });
}
const bush = (o: Drawn, d: Depth, X: number, y: number, half: number, tall: number, tone = 0.10): void => o.put(d, X, y, { kind: SCRUB, half, tall, seed: (X * 0.173) % 1, a: [tone, 0, 0, 0] });
/** Pines among them, on a slope of their own. */
function pines(o: Drawn, d: Depth, all: readonly (readonly [number, number, number])[]): void {
  for (const [X, tall, s] of all) o.put(d, X, o.ground(d, X) / o.u + 12, { kind: FIR, half: tall * (0.17 + 0.07 * s), tall, seed: s, a: [16, 0.8, 0, 0], more: [(s - 0.5) * 0.08, 0, 0, 0] });
}
const NEAR: Depth = { base: 1420, rise: 20, waves: 1.0, air: 0.04, low: 0.10, pool: 80, soft: 0.8, phase: [2.0, 3.0, 4.4] };
/** What is left of a castle on a top: its keep, a wall that goes down from it, a tower's stump. X, y: the keep's foot; k: how large. */
function castle(o: Drawn, d: Depth, X: number, y: (X: number) => number, k: number): void {
  const at = (dx: number, half: number, tall: number, seed: number, r: Parameters<typeof ruin>[8]): void => ruin(o, d, WALLS, X - dx * k, y(X - dx * k) + 12 * k, half * k, tall * k, seed, { course: 7 * k, ...r });
  // (It goes down the slope: its foot lies deeper.)
  ruin(o, d, WALLS, X + 92 * k, y(X + 92 * k) + 34 * k, 60 * k, 80 * k, 0.31, { course: 7 * k, left: 0.62, right: 0.95 });
  at(62, 58, 70, 0.62, { left: 0.95, right: 0.55, gate: [0.1, 9 * k] });
  at(132, 30, 92, 0.17, { left: 0.98, right: 0.60 });
  at(-14, 40, 158, 0.44, { left: 0.72, right: 1.0, window: [0.15, 0.56] });
}

/** 0: heather and stones before the wood; 1: a castle's ruin on a low rise over old fields. */
function open(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o, t = seat * 1.9;
  o.hill({ base: 1146, rise: 40, waves: 0.8, air: 0.74, low: 0.95, pool: 90, soft: 2.6, phase: [2.4 + t, 1.2, 0.2] });
  if (seat === 0) {
    wooded(o, { base: 1202, rise: 30, waves: 0.8, air: 0.50, low: 0.84, pool: 90, soft: 1.6, phase: [0.8, 3.0, 2.0] }, WOOD, 40, 0.16);
    const w: Depth = { base: 1254, rise: 34, waves: 0.7, air: 0.32, low: 0.62, pool: 80, soft: 1.2, phase: [3.6, 0.4, 1.0] };
    wooded(o, w, WOOD, 62, 0.16), pines(o, { ...w, air: 0.30, base: w.base + 14 }, [[612, 130, 0.4], [668, 96, 0.7], [250, 118, 0.2], [1130, 140, 0.5]]);
  } else {
    wooded(o, { base: 1196, rise: 34, waves: 0.8, air: 0.52, low: 0.86, pool: 90, soft: 1.7, phase: [2.0, 1.0, 2.0] }, WOOD, 34, 0.16);
    const rise: Depth = { base: 1262, rise: 84, waves: 0.85, air: 0.30, low: 0.62, pool: 110, soft: 1.2, phase: [0.80, 1.4, 5.0] };
    castle(o, { ...rise, air: 0.26, low: 0.50, pool: 40 }, 372, (X) => o.ground(rise, X) / u, 1);
    lea(o, rise, TURF, 0.36);
    bush(o, { ...rise, air: 0.26, low: 0.4 }, 500, o.ground(rise, 500) / u + 9, 34, 24), bush(o, { ...rise, air: 0.26, low: 0.4 }, 252, o.ground(rise, 252) / u + 9, 28, 20);
  }
  const c: Depth = { base: 1316, rise: 34, waves: 0.8, air: 0.20, low: 0.42, pool: 90, soft: 1.0, phase: [1.4 + t, 4.0, 2.2], rough: 5 };
  lea(o, c, TURF, 0.44);
  if (seat === 0) stones(o, { ...c, air: 0.15, low: 0.26 }, [[386, 58, 44], [446, 30, 22], [322, 20, 13], [900, 60, 38], [1260, 36, 22]]), bush(o, { ...c, air: 0.16, low: 0.28 }, 706, o.ground(c, 706) / u + 10, 50, 32);
  else beech(o, { ...c, air: 0.14, low: 0.26 }, 610, o.ground(c, 610) / u + 8, 156, 0.83, 0.5), bush(o, { ...c, air: 0.16, low: 0.28 }, 1050, o.ground(c, 1050) / u + 10, 70, 36);
  const e: Depth = { base: 1382, rise: 30, waves: 0.8, air: 0.10, low: 0.24, pool: 90, soft: 0.9, phase: [5.1 + t, 1.0, 0.3], rough: 5 };
  lea(o, e, TURF, 0.36);
  if (seat === 0) stones(o, { ...e, air: 0.07, low: 0.14 }, [[560, 42, 26], [1090, 50, 30]]);
  lea(o, { ...NEAR, phase: [2.0 + t, 3.0, 4.4] }, TURF, 0.22);
  grass(o, 1031 + seat, 52, (X) => 0.5 + 0.5 * Math.sin(X * 0.0051 + t));
  return { things: o.things };
}

/** The East Road where it goes down between the ridges, the wood on both sides of it. */
function road(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o;
  wooded(o, { base: 1150, rise: 60, waves: 1.0, air: 0.70, low: 0.95, pool: 110, soft: 2.5, phase: [4.2, 1.2, 3.0] }, WOOD, 26, 0.14);
  // Two slopes that meet where the road is lost.
  wooded(o, { base: 1196, rise: 210, waves: 1.0, air: 0.38, low: 0.66, pool: 130, soft: 1.5, phase: [3.6, 1.0, 1.4] }, WOOD, 40, 0.14);
  const floor: Depth = { base: 1246, rise: 10, waves: 0.7, air: 0.36, low: 0.34, pool: 10, soft: 1.2, phase: [1.4, 4.0, 2.2] };
  lea(o, floor, TURF, 0.40);
  Object.assign(o.things.at(-1)!, { air: 0.38, low: 0.10, foot: 1430 * u, pool: 190 * u });
  o.put({ ...floor, air: 0.32, low: 0.10 }, 560, 1440, { kind: TRACK, half: 560, tall: 194, seed: 0.3, foot: 1430 * u, pool: 190 * u, a: [196 * u, -52 * u, 190 * u, 0.62] });
  // Old pines and dead trees, dark against the slopes; hardly one in leaf.
  const by = (air: number, y: number): Depth => ({ ...floor, air, low: air + 0.04, pool: 60, base: y });
  for (const [X, y, tall, s, air] of [[176, 1318, 250, 0.42, 0.17], [92, 1346, 330, 0.80, 0.11], [500, 1262, 96, 0.30, 0.32], [536, 1260, 70, 0.70, 0.34], [792, 1352, 330, 0.62, 0.11], [1080, 1290, 200, 0.20, 0.23], [1130, 1296, 140, 0.70, 0.22]] as const) o.put(by(air, y), X, y, { kind: FIR, half: tall * (0.17 + 0.07 * s), tall, seed: s, a: [16, 0.8, 0, 0], more: [(s - 0.5) * 0.10, 0, 0, 0] });
  for (const [X, y, tall, s, air, lean] of [[244, 1292, 196, 0.64, 0.20, 0.16], [706, 1300, 210, 0.27, 0.18, -0.14], [1420, 1330, 280, 0.91, 0.13, 0.06]] as const) o.put(by(air, y), X, y, { kind: SNAG, half: tall * 0.5, tall, seed: s, a: [lean, 0, 0, 0] });
  const e: Depth = { ...floor, base: 1330, air: 0.12, low: 0.18, pool: 40 };
  for (const [X, y, half, tall] of [[300, 1346, 34, 22], [270, 1352, 17, 11], [860, 1360, 46, 30]] as const) o.put(e, X, y, { kind: STONE, half, tall, seed: (X * 0.137) % 1, a: [0.16, 0, 0, 0] });
  lea(o, { ...NEAR, base: 1428, rise: 10 }, TURF, 0.22);
  grass(o, 1047, 54, (X) => 0.15 + 0.85 * sst(130, 320, Math.abs(X - 560)));
  return { things: o.things };
}

/** 0: ridge behind ridge, all wood, and a castle's ruin on the nearest top; 1: a bald hill of heather with great boulders, pines below. */
function heights(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o;
  wooded(o, { base: 1076, rise: 120, waves: 1.0, air: 0.74, low: 0.96, pool: 150, soft: 2.8, phase: [2.2 + seat, 0.9, 1.4] }, WOOD, 20, 0.12, 0.3);
  wooded(o, { base: 1160, rise: 150, waves: 1.1, air: 0.58, low: 0.94, pool: 150, soft: 1.9, phase: [4.8 + seat * 1.3, 2.4, 0.3] }, WOOD, 30, 0.14, 0.5);
  if (seat === 0) {
    const top: Depth = { base: 1292, rise: 176, waves: 1.15, air: 0.40, low: 0.86, pool: 190, soft: 1.3, phase: [0.62, 5.8, 3.6] }, y = (X: number): number => o.ground(top, X) / u;
    castle(o, { ...top, air: 0.24, low: 0.30, pool: 260 }, 372, y, 1.1);
    wooded(o, top, WOOD, 40, 0.16, 0.7, 372);
    wooded(o, { base: 1378, rise: 110, waves: 1.0, air: 0.16, low: 0.56, pool: 130, soft: 1.0, phase: [3.4, 1.6, 0.6] }, WOOD, 78, 0.16);
  } else {
    const b: Depth = { base: 1286, rise: 170, waves: 0.95, air: 0.28, low: 0.66, pool: 160, soft: 1.2, phase: [0.75, 1.0, 4.6], rough: 6 };
    // (They stand in the ground, not on it.)
    stones(o, { ...b, air: 0.23, low: 0.4 }, [[296, 64, 96], [226, 42, 58], [980, 46, 40]], 0.16, 30);
    lea(o, b, TURF, 0.40);
    for (const [X, down, half, tall] of [[430, 64, 44, 34], [474, 70, 20, 14]] as const) o.put({ ...b, air: 0.20, low: 0.34 }, X, o.ground(b, X) / u + down, { kind: STONE, half, tall, seed: (X * 0.137) % 1, a: [0.16, 0, 0, 0] });
    const c: Depth = { base: 1392, rise: 80, waves: 0.9, air: 0.14, low: 0.42, pool: 130, soft: 0.95, phase: [3.3, 1.7, 0.8], rough: 5 };
    pines(o, { ...c, air: 0.12, low: 0.32 }, [[590, 210, 0.41], [650, 140, 0.83], [196, 178, 0.23], [1160, 240, 0.6], [1300, 180, 0.1]]);
    lea(o, c, TURF, 0.38);
  }
  lea(o, { ...NEAR, phase: [0.4, 2.8, 1.1] }, TURF, 0.22);
  grass(o, 1057 + seat, 48, (X) => 0.5 + 0.5 * Math.sin(X * 0.0049 + seat));
  return { things: o.things };
}

/** The Mitheithel, wild between steep banks: dark water round boulders, dead trees, and one that has fallen into it. */
function water(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o, at = SHORE * 1440;
  // The valley's sides: they come down steeply to where one looks up the river, the nearer the darker.
  const slope = (X: number, rise: number, air: number, size: number, low: number): void => wooded(o, { base: at + 12 - rise, rise, waves: 1, air, low, pool: rise * 0.9, soft: 0.9 + 2.2 * air, phase: [-1.571 - X * 0.0021, -1.571 - X * 0.0053, -1.571 - X * 0.0113] }, WOOD, size, 0.13);
  o.hill({ base: at - 40, rise: 40, waves: 0.8, air: 0.80, low: 0.96, pool: 80, soft: 2.8, phase: [1.0, 1.2, 0.2] });
  slope(560, 120, 0.66, 26, 0.92), slope(420, 190, 0.48, 38, 0.80), slope(480, 236, 0.30, 56, 0.58);
  o.things.push({ kind: WATER, x: W / 2, y: H, half: W / 2 + 20, tall: H * (1 - SHORE), seed: 0, soft: 1.6, air: 0.90, low: 0.06, foot: H, pool: 1 });
  const d: Depth = { base: at + 8, rise: 0, air: 0.30, low: 0.46, pool: 50, soft: 1.2, phase: [0, 0, 0] };
  const both = (f: Depth, X: number, y: number, t: Parameters<Drawn['put']>[3]): void => (o.put(f, X, y, { ...t, mirror: true, soft: 2.2 * u }), o.put(f, X, y, t));
  const side = (f: Depth, X: number, y: number, half: number, tall: number, seed: number, way: number, rise: number, stone = 0.7): ((X: number) => number) => {
    both(f, X, y, { kind: BANK, half, tall, seed, a: [way, stone, rise, 0] });
    return (x) => y - tall * 0.92 * sst(0, rise, 0.5 + (0.5 * way * (X - x)) / half);
  };
  const fir = (f: Depth, X: number, y: number, tall: number, s: number): void => o.put(f, X, y + 10, { kind: FIR, half: tall * (0.17 + 0.06 * s), tall, seed: s, a: [16, 0.8, 0, 0], more: [(s - 0.5) * 0.12, 0, 0, 0] });
  const dead = (f: Depth, X: number, y: number, tall: number, s: number, lean: number): void => o.put(f, X, y + 8, { kind: SNAG, half: tall * 0.5, tall, seed: s, a: [lean, 0, 0, 0] });
  const rocks = (f: Depth, all: readonly (readonly [number, number, number, number])[]): void => { for (const [X, y, half, tall] of all) both({ ...f, base: y }, X, y, { kind: STONE, half, tall, seed: (X * 0.137) % 1, a: [0.13, 0, 0, 0] }); };
  rocks({ ...d, air: 0.32, low: 0.44 }, [[540, at + 10, 30, 20], [580, at + 13, 15, 9], [450, at + 13, 20, 11]]);
  const n: Depth = { ...d, air: 0.17, low: 0.28 }, right = side(n, -60, at + 30, 340, 92, 0.13, 1, 0.16), left = side(n, 1500, at + 30, 780, 100, 0.55, -1, 0.12);
  for (const [X, tall, s] of [[126, 300, 0.42], [34, 370, 0.85], [946, 280, 0.2], [1040, 210, 0.62], [1270, 340, 0.8], [1520, 270, 0.35]] as const) fir({ ...n, air: 0.13, low: 0.16 }, X, (X < 500 ? right : left)(X), tall, s);
  dead({ ...n, air: 0.12, low: 0.20 }, 204, right(204), 230, 0.64, 0.24), dead({ ...n, air: 0.12, low: 0.20 }, 836, left(836), 180, 0.27, -0.20);
  // From the right bank down into the water, its crown under it; the boulders hold it.
  both({ ...n, air: 0.10, low: 0.16 }, 316, at + 66, { kind: LOG, half: 170, tall: 96, seed: 0.37, a: [15 * u, 7 * u, 0, 0] });
  const f: Depth = { ...n, air: 0.09, low: 0.14 };
  rocks(f, [[438, at + 74, 62, 44], [512, at + 82, 30, 18], [250, at + 92, 48, 26], [770, at + 88, 74, 50], [858, at + 100, 36, 20], [1180, at + 96, 56, 32]]);
  const near: Depth = { base: 1440, rise: 0, air: 0.03, low: 0.08, pool: 60, soft: 0.75, phase: [0, 0, 0] };
  rocks(near, [[128, 1396, 130, 74], [1010, 1404, 150, 66]]);
  return { things: o.things };
}

/** An old tree of theirs, bent and dark, `w` px to each side of its middle; its boughs are bare, and some have broken off near the trunk. It leans `lean` px. */
function crooked(o: Grown, f: Off, X: number, y: number, w: number, lean: number, r: () => number, rich: number): (t: number) => [number, number, number] {
  const calm = 0.62;
  for (let i = 0, n = rich >= 1 ? 6 : 0; i < n; i++) {
    const side = i % 2 ? 1 : -1, long = w * (1.6 + 2.4 * r());
    o.bough(f, X - side * w * (0.4 + 0.25 * r()), y - 22 - w * (0.68 - 0.08 * i), side * long, w * (0.52 + 0.32 * r()), w * (0.40 - 0.032 * i), w * 0.05, side * w * (0.20 + 0.22 * r()), w * 0.15, r(), 0, calm);
  }
  const at = o.trunk(f, X, y, y + 60, w, w * (1.0 + 0.7 * r()), w * 0.85, 0, lean, r, calm);
  if (rich <= 0) return at;
  o.behind(1, () => {
    for (let i = 0, n = Math.round(3 + 4 * rich); i < n; i++) {
      const t = 0.34 + 0.62 * ((i + r()) / n), side = (i % 2 ? 1 : -1) * (r() < 0.8 ? 1 : -1), [x, yy, ww] = at(t);
      if (r() < 0.30) { o.bough(f, x, yy, side * w * (1.5 + 1.0 * r()), -w * (0.2 + 0.9 * r()), ww * 0.30, ww * 0.17, side * w * 0.1, w * 0.10, r(), 0, calm); continue; }
      // Out, down by its own weight, and up again at its end, as a knee.
      const long = w * (3.2 + 4.0 * r()) + 34, an = -0.55 + 0.85 * r(), end = o.bough(f, x, yy, side * long * Math.cos(an), long * Math.sin(an) * 0.7, ww * (0.24 + 0.12 * r()), ww * 0.05 + 0.3, side * long * (0.06 + 0.16 * r()), long * 0.075, r(), 0, calm);
      for (let k = 0.30 + 0.2 * r(); k < 1; k += 0.17 + 0.16 * r()) {
        const [bx, by] = end(k), l = long * (0.18 + 0.30 * r()) * (1.25 - 0.6 * k), up = r() < 0.62 ? -1 : 0.7, tx = side * l * (0.35 + 0.6 * r()), ty = up * l * (0.4 + 0.5 * r()), e = o.bough(f, bx, by, tx, ty, Math.max(0.8, ww * 0.075), 0.35, side * l * 0.12, l * 0.07, r());
        for (const kk of [0.45, 0.75]) { const [cx, cy] = e(kk); o.bough(f, cx, cy, tx * (0.1 + 0.5 * r()), ty * (0.2 + 0.4 * r()) - l * 0.12, Math.max(0.6, ww * 0.03), 0.3, 3, 2, r()); }
      }
    }
  });
  return at;
}
/** Thorns grown into each other: long canes that go up, over and down again. */
function thorns(o: Grown, f: Off, X: number, y: (X: number) => number, half: number, tall: number, r: () => number): void {
  for (let i = 0; i < 24; i++) {
    const side = r() < 0.5 ? 1 : -1, x = X + (r() + r() - 1) * half * 0.75, long = half * (0.5 + 0.9 * r()), high = tall * (0.35 + 0.65 * r()) * (1 - 0.4 * Math.abs(x - X) / half);
    const e = o.bough(f, x, y(x) + 8, side * long, y(x - side * long) - y(x) + 2, 1.7, 0.6, side * high, 5, r());
    for (let k = 0.25; k < 0.9; k += 0.22 + 0.2 * r()) { const [bx, by] = e(k); o.bough(f, bx, by, (r() - 0.5) * 34, -8 - 20 * r(), 0.9, 0.3, 4, 1, r()); }
  }
}
/** 0: bent old trunks on a steep slope, and one that has grown on a boulder, its roots all over it; 1: a wall of rock and a black hole under it, where something lives; 2: a gully full of thorns, and a dead trunk over it. */
function* wood(o: Grown, seat: number): Generator<void, void> {
  // (What stands by hand has its own dice: how many are in the rows hangs on how wide the window is.)
  const r = dice(1081 + seat * 7), rows = dice(1181 + seat), moss = 0.30, at = [390, 372, 400][seat]!;
  const row = (f: Off, y: (X: number) => number, step: number, w: number, rich: number, free: number): void => {
    for (let X = step * 0.2; X < o.wide * 0.72; X += step * (0.35 + 1.3 * rows())) if (Math.abs(X - at) > free) crooked(o, f, X, y(X) + 24, w * (0.55 + 0.9 * rows() * rows() + 0.2 * rows()), (rows() - 0.5) * 200, rows, rich);
  };
  // How the ground goes: up to the left (in the second: to the right), steeper the nearer. Its line crosses its middle where one looks.
  const steep = 1.1, turns = (k: number): readonly [number, number, number] => [-0.0021 * steep * 380 * (seat === 1 ? -1 : 1) + (seat === 1 ? Math.PI : 0) + k * 0.12, 1.0 + k, 2.0 + k * 1.7];
  const lay = (f: Off, k: number, base: number, rise: number, rough: number, green = moss): ((X: number) => number) => (o.ground(f, base, rise, steep, rough, turns(k), green), o.line(base, rise, steep, turns(k)));
  const blocks = (f: Off, y: (X: number) => number, all: readonly (readonly [number, number, number, number])[], pale: number): void => {
    for (const [X, half, tall, s] of all) o.put(f, BLOCK, X, y(X) + 30, half, tall + 14, s, [pale]);
  };
  const one: Off = { air: 0.85, low: 1, foot: 1160, pool: 330, soft: 2.5 }, two: Off = { air: 0.68, low: 0.99, foot: 1220, pool: 320, soft: 1.8 };
  row(one, o.line(1150, 56, steep, turns(0)), 72, 10, 0, 20), lay(one, 0, 1150, 56, 12, 0);
  yield;
  row(two, o.line(1200, 76, steep, turns(1)), 128, 16, 0.4, 50), lay(two, 1, 1200, 76, 16);
  yield;
  const far: Off = { air: 0.42, low: 0.90, foot: 1310, pool: 290, soft: 1.2 }, fy = o.line(1284, 92, steep, turns(2));
  const mid: Off = { air: 0.17, low: 0.48, foot: 1400, pool: 200, soft: 0.9 }, my = o.line(1356, 96, steep, turns(3));
  const near: Off = { air: 0.03, low: 0.18, foot: 1440, pool: 170, soft: 0.75 }, ny = o.line(1408, 70, steep, turns(4));
  const stand = function* (f: Off, y: (X: number) => number, all: readonly (readonly [number, number, number])[], rich: number): Generator<void, void> {
    for (const [X, w, l] of all) { crooked(o, f, X, y(X) + 28, w, l, r, rich); yield; }
  };
  const heaps = (f: Off, y: (X: number) => number, all: readonly (readonly [number, number])[]): void => { for (const [X, w] of all) heap(o, f, X, y(X) + 10, w, r(), moss); };
  if (seat === 0) {
    yield* stand(far, fy, [[560, 24, 90], [196, 28, -70], [820, 22, -80], [1100, 27, 60], [1500, 25, -50]], 0.8);
    blocks(far, fy, [[640, 70, 60, 0.3], [930, 70, 52, 0.7]], 0.30), lay(far, 2, 1284, 92, 18);
    yield;
    // A boulder as high as a troll, and an old tree that has grown on it: its roots go down over the stone on both sides.
    const X = 396, foot = my(X) + 34, top = foot - 196;
    crooked(o, mid, X + 14, top + 34, 34, -120, r, 0.9);
    o.put(mid, ROUND, X, foot, 206, 206, 0.52);
    for (const [dx, long, down, w, bend] of [[36, -104, 150, 15, -22], [22, -44, 190, 11, -8], [2, 22, 200, 12, -8], [-14, 66, 170, 9, 14], [-24, 118, 156, 14, 24]] as const) o.bough(mid, X + dx, top + 10, long, down, w, w * 0.35, bend, 7, r(), 0, 0.62);
    yield;
    yield* stand(mid, my, [[690, 34, -120], [1010, 40, 130]], 1);
    blocks(mid, my, [[212, 60, 50, 0.84], [800, 96, 70, 0.62]], 0.24), lay(mid, 3, 1356, 96, 18);
    heaps(mid, my, [[690, 26], [1010, 28], [300, 18], [508, 18]]), tufts(o, mid, my, rows, 110, 20, moss);
    yield;
    yield* stand(near, ny, [[800, 58, -170], [50, 52, 90], [1420, 56, 90]], 1.2);
    blocks(near, ny, [[190, 84, 48, 0.9]], 0.20), lay(near, 4, 1408, 70, 20);
    heaps(near, ny, [[800, 44], [50, 40], [1420, 42], [130, 16]]), tufts(o, near, ny, rows, 96, 26, moss);
    return;
  }
  if (seat === 1) {
    const wall: Off = { air: 0.36, low: 0.56, foot: 1330, pool: 330, soft: 1.3 };
    for (const [X, y, w] of [[176, 960, 14], [70, 850, 19], [452, 1130, 12]] as const) crooked(o, { ...wall, air: 0.44 }, X, y + 20, w, 30, r, 0.8);
    o.put(wall, CRAG, 210, 1350, 560, 900, 0.37, [4, 0, 0.26]);
    yield;
    yield* stand({ ...far, low: 0.8 }, fy, [[860, 26, 80], [1190, 24, -60], [1520, 28, 60]], 0.8);
    // The hole under it, what fell from there beside it; before it the ground is trodden bare.
    const before: Off = { air: 0.18, low: 0.40, foot: 1400, pool: 110, soft: 1.0 }, flat = [0.4, 1.9, 3.0] as const, by = o.line(1330, 22, 1, flat);
    o.put({ air: 0.05, low: 0.12, foot: 1340, pool: 90, soft: 1.4 }, HOLE, 372, 1352, 88, 214, 0.31, [38 * o.u]);
    o.put(before, BLOCK, 540, by(540) + 34, 84, 92, 0.16, [0.24]), o.put(before, BLOCK, 214, by(214) + 34, 66, 64, 0.84, [0.24]);
    yield* stand({ ...before, air: 0.16, low: 0.40 }, by, [[704, 38, -150], [1060, 34, 90]], 1);
    o.ground(before, 1330, 22, 1, 14, flat, 0);
    heaps(mid, by, [[704, 26], [1060, 24], [560, 14], [196, 14]]);
    const end = [1.6, 0.4, 2.2] as const, y = o.line(1402, 26, 1.2, end);
    yield* stand(near, y, [[92, 54, 150], [1330, 58, -80]], 1.2);
    blocks(near, y, [[640, 90, 50, 0.12]], 0.20), o.ground(near, 1402, 26, 1.2, 20, end, moss);
    heaps(near, y, [[92, 42], [1330, 44], [570, 18]]), tufts(o, near, y, rows, 96, 26, moss);
    return;
  }
  yield* stand(far, fy, [[560, 25, 110], [236, 27, -90], [900, 24, 70], [1260, 26, -60]], 0.8);
  lay(far, 2, 1284, 92, 18), thorns(o, far, 420, fy, 110, 74, r);
  yield;
  yield* stand(mid, my, [[148, 38, 130], [830, 36, -120], [1330, 40, 90]], 1);
  // It fell long ago: from the one side over to the other, its root still there.
  const a: [number, number] = [664, my(664) - 40], b: [number, number] = [214, my(214) - 26];
  for (let i = 0; i < 9; i++) o.bough(mid, a[0], a[1], -(24 + 40 * r()), -70 + 18 * i, 9 - 0.6 * i, 1.2, 8 * (r() - 0.5), 6, r(), 0, 0.6);
  const end = o.bough(mid, a[0], a[1], a[0] - b[0], b[1] - a[1], 30, 15, 12, 9, 0.37, 0, 0.62);
  for (const [dx, dy, w] of [[-46, -52, 16], [-60, -10, 17], [-50, 34, 16], [-8, -62, 13], [-14, 52, 14]] as const) o.bough(mid, a[0] - 8, a[1] - 2, dx, dy, w, 2, 5, 5, r(), 0, 0.6);
  for (const [t, dx, up] of [[0.52, 30, 120], [0.70, -24, 86], [0.86, 50, 100]] as const) { const [x, y] = end(t), e = o.bough(mid, x, y, dx, -up, 6, 0.8, 12, 6, r(), 0, 0.6), [cx, cy] = e(0.5); o.bough(mid, cx, cy, -dx, -up * 0.4, 2.2, 0.4, 5, 3, r()); }
  lay(mid, 3, 1356, 96, 18), heaps(mid, my, [[148, 26], [830, 26], [1330, 26]]);
  thorns(o, mid, 470, my, 150, 96, r), tufts(o, mid, my, rows, 120, 20, moss);
  yield;
  yield* stand(near, ny, [[1080, 56, -120], [-14, 50, 60]], 1.2);
  blocks(near, ny, [[640, 80, 50, 0.7]], 0.20), lay(near, 4, 1408, 70, 20);
  thorns(o, near, 250, ny, 150, 84, r), heaps(near, ny, [[1080, 42]]), tufts(o, near, ny, rows, 96, 26, moss);
}

type Three = [number, number, number];
const LAND = { tint: [1.22, 1.20, 0.76] as Three, near: [1.70, 1.55, 0.82] as Three, haze: 0.82, sway: 3, night: [0.85, 0.25] as const, from: 0.60, to: 0.82 };
const over = (X: number) => (W: number, H: number): [number, number][] => [[W - (X * H) / 1440, 2 * W]];

export const trollshaws: Zone = {
  id: 'trollshaws',
  shapes: SHAPES,
  scenes: {
    open: { ...LAND, make: open, seats: 2, best: [390, 372], say: "heather and stones before the wood; a castle's ruin on a rise" },
    road: { ...LAND, night: [1.3, 0.4], tint: [1.02, 1.00, 0.74], near: [1.10, 1.02, 0.66], make: road, best: [372], say: 'the East Road between wooded slopes' },
    heights: { ...LAND, make: heights, above: over(700), top: 0.55, seats: 2, best: [372, 350], from: 0.56, nightly: 0.44, to: 0.82, night: [1, 0.3], say: "wooded ridges behind one another, a castle's ruin on a top; a bald hill with great boulders" },
    water: { ...LAND, above: over(1700), top: 0.48, night: [1.3, 0.4], make: water, best: [420], from: 0.60, to: 0.79, haze: 0.90, tint: [0.92, 0.98, 0.84], near: [0.95, 1.00, 0.72], water: true, say: 'the Mitheithel, wild and dark between steep wooded banks, a dead trunk down in it' },
    wood: { grow: wood, like: 'mirk', webs: 0, eyes: false, seats: 3, best: [390, 372, 400], within: [420, 1040, 300, 260], tint: { far: [1.42, 1.09, 0.78], lit: [1.15, 1.10, 0.80], glow: [1.3, 1.1, 0.7] }, say: 'an old tree that grips a boulder with its roots; a black hole under a wall of rock; thorns, and a dead trunk over them' },
  },
};
