// Weathertop and the Lone-lands: bare brown heath without an end, a thorn tree bent by the wind, pale stone where the thin turf has gone; the old East Road; and
// over it the lone hill with what is left of its ring of walls. On its head one stands among them and looks out over all the land.

import { sst } from '../../../../../../src/weather/worker/env';
import { FIR, REED, type Shape, WATER } from '../draw';
import { grass } from '../places';
import { type Depth, Drawn, type Made, SHORE, dice } from '../scenes';
import { leafed } from './leafed';
import { LONE_HILL, bank, boulder, bridge, masonry, ruin, scrub, span, track } from './ruin';
import { lea, turf } from './turf';
import type { Zone } from './zone';

const TURF = 32, LEAFED = 33, WALLS = 34, HILL = 35, STONE = 36, TRACK = 37, ARCH = 38, BANK = 39, SCRUB = 40;
const SHAPES: readonly Shape[] = [
  turf(TURF), leafed(LEAFED), masonry(WALLS), boulder(STONE), scrub(SCRUB), track(TRACK), bank(BANK),
  { kind: HILL, name: 'loneHill', glsl: LONE_HILL },
  span(ARCH),
];

/** A tree that has stood in the wind all its life; `lean`: to the right for each px up. */
const thorn = (o: Drawn, d: Depth, X: number, y: number, tall: number, seed: number, lean = 0, broad = 1, half = 0.62): void =>
  o.put(d, X, y, { kind: LEAFED, half: tall * half, tall, seed, a: [0, Math.max(0.8, tall * 0.030 * o.u), 0, 0.32], b: [broad, 1, 0.07, 0.17], more: [lean, 0, 0, 0] });
/** Bushes: low, some together, bare ground between. */
const bush = (o: Drawn, d: Depth, X: number, y: number, half: number, tall: number, tone = 0.12): void => o.put(d, X, y, { kind: SCRUB, half, tall, seed: (X * 0.173) % 1, a: [tone, 0, 0, 0] });
function brush(o: Drawn, d: Depth, seed: number, step: number, tall: number, thick: (X: number) => number): void {
  const r = dice(seed);
  for (let X = -20; X < o.wide * 0.86; X += step * (0.5 + 1.3 * r())) {
    const [a, b, c] = [r(), r(), r()], high = tall * (0.6 + 0.7 * b);
    if (a < thick(X)) bush(o, d, X, o.ground(d, X) / o.u + high * 0.18, high * (0.9 + 1.6 * c), high);
  }
}
function stones(o: Drawn, d: Depth, all: readonly (readonly [number, number, number])[], tone = 0.20, down = 6): void {
  for (const [X, half, tall] of all) o.put(d, X, o.ground(d, X) / o.u + down, { kind: STONE, half, tall, seed: (X * 0.137) % 1, a: [tone, 0, 0, 0] });
}
const NEAR: Depth = { base: 1420, rise: 20, waves: 1.0, air: 0.04, low: 0.10, pool: 80, soft: 0.8, phase: [2.0, 3.0, 4.4] };

/** 0: the hill itself over the heath; 1: the long wall along a rise, fallen; 2: the plain, one thorn tree; 3: thorny brush. */
function open(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), t = seat * 1.7;
  o.hill({ base: 1150, rise: 26, waves: 0.6, air: 0.74, low: 0.95, pool: 70, soft: 2.5, phase: [0.6 + t, 1.2, 3.0] });
  if (seat === 0) o.put({ base: 1226, rise: 0, air: 0.30, low: 0.94, pool: 200, soft: 1.5, phase: [0, 0, 0] }, 440, 1250, { kind: HILL, half: 720, tall: 270, seed: 0.5 });
  const b: Depth = { base: 1210, rise: 34, waves: 0.7, air: 0.42, low: 0.72, pool: 80, soft: 1.4, phase: [3.2 + t, 0.4, 1.0] };
  lea(o, b, TURF, 0.36), brush(o, b, 911 + seat, 70, 12, (X) => 0.45 + 0.4 * Math.sin(X * 0.006 + t));
  const c: Depth = { base: 1296, rise: seat === 1 ? 64 : 42, waves: 0.75, air: 0.22, low: 0.46, pool: 90, soft: 1.1, phase: [1.4 + t, 4.0, 2.2], rough: 5 };
  if (seat === 1) {
    // It goes up over the rise and is lost behind it.
    const y = (X: number): number => o.ground(c, X) / o.u;
    for (const [X, half, tall, l, r] of [[720, 84, 44, 0.2, 0.8], [584, 86, 60, 0.8, 0.95], [440, 84, 84, 0.95, 0.42], [262, 78, 86, 0.35, 0.95], [120, 90, 76, 0.95, 0.7]] as const) ruin(o, { ...c, air: 0.19, low: 0.34 }, WALLS, X, y(X) + 14, half, tall, (X * 0.173) % 1, { left: l, right: r, course: 6 }, { more: [0, 0, 0, 0] });
  }
  lea(o, c, TURF, 0.44);
  if (seat === 0) brush(o, c, 921, 120, 20, (X) => (X > 240 && X < 480 ? 0.3 : 0.6)), thorn(o, { ...c, air: 0.15, low: 0.28 }, 612, o.ground(c, 612) / o.u + 5, 92, 0.61, 0.16);
  else if (seat === 1) stones(o, { ...c, air: 0.17, low: 0.3 }, [[332, 20, 11], [306, 12, 8], [352, 11, 7], [590, 15, 9], [900, 30, 15]]), brush(o, c, 923, 170, 18, (X) => sst(500, 900, X) * 0.7);
  else if (seat === 2) thorn(o, { ...c, air: 0.13, low: 0.22 }, 436, o.ground(c, 436) / o.u + 6, 148, 0.83, 0.17), brush(o, c, 925, 150, 17, (X) => sst(480, 700, X) * 0.6);
  else {
    // Thorny brush, taller than one would think, and bare ground between.
    for (const [X, down, half, tall] of [[566, 14, 56, 40], [262, 14, 66, 50], [172, 8, 40, 28], [880, 12, 78, 42], [1330, 10, 80, 46]] as const) bush(o, { ...c, air: 0.18, low: 0.30 }, X, o.ground(c, X) / o.u + down, half, tall);
  }
  const e: Depth = { base: 1372, rise: 34, waves: 0.8, air: 0.11, low: 0.26, pool: 90, soft: 0.9, phase: [5.1 + t, 1.0, 0.3], rough: 5 };
  lea(o, e, TURF, 0.40);
  if (seat === 3) {
    for (const [X, y, half, tall] of [[214, 1404, 86, 62], [600, 1404, 74, 46], [1190, 1400, 120, 64]] as const) bush(o, { ...e, air: 0.09, low: 0.14 }, X, y, half, tall);
  }
  stones(o, { ...e, air: 0.08, low: 0.16 }, seat === 0 ? [[292, 26, 14], [262, 13, 8], [1100, 34, 17]] : seat === 2 ? [[316, 22, 11], [900, 30, 15]] : [[470, 24, 12], [980, 28, 15]]);
  lea(o, { ...NEAR, phase: [2.0 + t, 3.0, 4.4] }, TURF, 0.24);
  grass(o, 931 + seat, 60, (X) => 0.5 + 0.5 * Math.sin(X * 0.0051 + t));
  return { things: o.things };
}

/** The old East Road, on and on over the empty plain. */
function road(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o;
  o.hill({ base: 1146, rise: 26, waves: 0.6, air: 0.74, low: 0.95, pool: 70, soft: 2.5, phase: [2.6, 1.2, 3.0] });
  const b: Depth = { base: 1190, rise: 22, waves: 0.6, air: 0.46, low: 0.72, pool: 70, soft: 1.5, phase: [1.2, 0.4, 1.0] };
  lea(o, b, TURF, 0.34), brush(o, b, 941, 90, 11, (X) => 0.5 + 0.4 * Math.sin(X * 0.006));
  const plain: Depth = { base: 1218, rise: 12, waves: 0.6, air: 0.32, low: 0.30, pool: 10, soft: 1.2, phase: [1.4, 4.0, 2.2] };
  lea(o, plain, TURF, 0.42);
  // (The nearer the less air: it is one plain.)
  Object.assign(o.things.at(-1)!, { air: 0.42, low: 0.10, foot: 1430 * u, pool: 220 * u });
  o.put({ ...plain, air: 0.36, low: 0.10 }, 640, 1440, { kind: TRACK, half: 560, tall: 220, seed: 0.3, foot: 1430 * u, pool: 210 * u, a: [270 * u, 60 * u, 190 * u, 0.62] });
  const c: Depth = { ...plain, base: 1262, rise: 8, air: 0.20, low: 0.26, pool: 40 };
  thorn(o, { ...c, air: 0.15, low: 0.22 }, 268, 1286, 128, 0.61, 0.15);
  for (const [X, y, k] of [[470, 1256, 0.8], [206, 1306, 1.2], [850, 1298, 1.3], [1180, 1266, 1]] as const) bush(o, { ...c, air: 0.27 - 0.09 * k, low: 0.32 - 0.1 * k }, X, y + 4, 36 * k, 24 * k);
  lea(o, { ...NEAR, base: 1428, rise: 10 }, TURF, 0.24);
  grass(o, 947, 58, (X) => 0.15 + 0.85 * sst(140, 330, Math.abs(X - 640)));
  return { things: o.things };
}

/** 0: on Weathertop's head, in the ring of walls, and far below the land; 1: the broken hills, an old wall up to a hilltop. */
function heights(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o;
  if (seat === 0) {
    // Far down: the plain, in long breaths of haze.
    for (const [base, air, light] of [[1108, 0.80, 0], [1142, 0.66, 0.30], [1186, 0.54, 0.34]] as const) lea(o, { base, rise: 20, waves: 0.5 + air * 0.3, air, low: 0.93, pool: 50, soft: 1.2 + 1.8 * air, phase: [air * 9, 1.2, 2.0] }, TURF, light);
    const far: Depth = { base: 1264, rise: 14, waves: 0.7, air: 0.26, low: 0.40, pool: 60, soft: 1.1, phase: [0.4, 1.0, 2.0] };
    // The far side of the ring stands along the edge; then the head of the hill, and its near stones.
    const y = (X: number): number => o.ground(far, X) / u;
    for (const [X, half, tall, l, r] of [[900, 96, 74, 0.35, 0.85], [716, 74, 62, 0.8, 0.3], [474, 60, 58, 0.35, 0.75], [222, 70, 92, 0.6, 0.95]] as const) ruin(o, far, WALLS, X, y(X) + 12, half, tall, (X * 0.173) % 1, { left: l, right: r, course: 7 });
    ruin(o, { ...far, air: 0.21, low: 0.34 }, WALLS, 352, y(352) + 16, 88, 150, 0.36, { left: 0.52, right: 0.98, gate: [-0.10, 21], course: 9 });
    lea(o, far, TURF, 0.42);
    const mid: Depth = { base: 1340, rise: 22, waves: 0.8, air: 0.12, low: 0.24, pool: 80, soft: 0.9, phase: [2.4, 1.0, 0.3], rough: 4 };
    ruin(o, { ...mid, air: 0.13, low: 0.24 }, WALLS, 1250, 1356, 190, 190, 0.58, { left: 0.95, right: 0.40, course: 13 });
    lea(o, mid, TURF, 0.42);
    stones(o, { ...mid, air: 0.09, low: 0.16 }, [[470, 34, 20], [508, 18, 11], [258, 24, 14], [800, 40, 22], [860, 20, 11]], 0.18, 8);
  } else {
    o.hill({ base: 1130, rise: 90, waves: 0.8, air: 0.72, low: 0.96, pool: 130, soft: 2.6, phase: [2.2, 0.9, 1.4] });
    lea(o, { base: 1190, rise: 110, waves: 0.9, air: 0.52, low: 0.92, pool: 140, soft: 1.7, phase: [4.6, 2.2, 0.3] }, TURF, 0.36);
    const b: Depth = { base: 1282, rise: 150, waves: 0.85, air: 0.30, low: 0.70, pool: 160, soft: 1.2, phase: [0.4, 1.6, 2.6], rough: 5 }, y = (X: number): number => o.ground(b, X) / u;
    for (const [X, half, tall, l, r] of [[596, 62, 36, 0.4, 0.9], [500, 62, 48, 0.95, 0.7], [396, 66, 60, 0.7, 0.95], [286, 60, 46, 0.9, 0.4]] as const) ruin(o, { ...b, air: 0.26, low: 0.5 }, WALLS, X, y(X) + 13, half, tall, (X * 0.173) % 1, { left: l, right: r, course: 6 }, { more: [0, 0, 0, 0] });
    lea(o, b, TURF, 0.40), brush(o, b, 951, 110, 17, (X) => (X < 640 ? 0 : 0.5));
    const c: Depth = { base: 1376, rise: 110, waves: 0.8, air: 0.14, low: 0.46, pool: 150, soft: 0.95, phase: [3.3, 1.7, 0.8], rough: 5 };
    lea(o, c, TURF, 0.42);
    stones(o, { ...c, air: 0.11, low: 0.3 }, [[320, 40, 26], [276, 20, 13], [900, 52, 30], [1240, 34, 20]], 0.20, 8);
    thorn(o, { ...b, air: 0.18, low: 0.30 }, 470, 1372, 112, 0.83, 0.14);
  }
  lea(o, { ...NEAR, phase: [0.4, 2.8, 1.1] }, TURF, 0.24);
  grass(o, 957 + seat, 58, (X) => 0.5 + 0.5 * Math.sin(X * 0.0049 + seat));
  return { things: o.things };
}

/** Stunted pines in the thin soil, far apart, and an old oak among them. */
function wood(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o, r = dice(961);
  const pines = (d: Depth, step: number, tall: number, thick: (X: number) => number): void => {
    for (let X = -step; X < o.wide * 0.88; X += step * (0.25 + 1.5 * r())) {
      const [a, b, c, e] = [r(), r(), r(), r()], high = tall * (0.40 + 0.75 * b);
      if (a > thick(X)) continue;
      if (c < 0.70) o.put(d, X, o.ground(d, X) / u + high * 0.05, { kind: FIR, half: high * (0.20 + 0.10 * e), tall: high, seed: e, a: [11 + 7 * c, 0.6 + 0.3 * e, 0, 0], more: [0.02 + 0.10 * (b - 0.3), 0, 0, 0] });
      else thorn(o, d, X, o.ground(d, X) / u + 4, high * 0.72, e, 0.08, 1, 0.56);
    }
  };
  o.hill({ base: 1130, rise: 40, waves: 0.8, air: 0.72, low: 0.95, pool: 90, soft: 2.6, phase: [1.2, 0.3, 2.0], rough: 24 });
  const a: Depth = { base: 1172, rise: 36, waves: 0.8, air: 0.56, low: 0.92, pool: 100, soft: 1.8, phase: [3.4, 1.2, 0.4] };
  lea(o, a, TURF, 0.32), pines(a, 26, 74, (X) => 0.72 + 0.28 * Math.sin(X * 0.007));
  const b: Depth = { base: 1246, rise: 40, waves: 0.8, air: 0.36, low: 0.74, pool: 120, soft: 1.3, phase: [0.4, 2.9, 1.3] };
  lea(o, b, TURF, 0.36), pines(b, 62, 136, (X) => 0.62 + 0.38 * Math.sin(X * 0.0093 + 1));
  const c: Depth = { base: 1334, rise: 34, waves: 0.8, air: 0.16, low: 0.42, pool: 130, soft: 1.0, phase: [2.2, 4.4, 5.0], rough: 5 };
  lea(o, c, TURF, 0.40);
  thorn(o, { ...c, air: 0.13, low: 0.28 }, 372, o.ground(c, 372) / u + 10, 250, 0.61, 0.03, 1, 0.66);
  for (const [X, tall, s] of [[640, 236, 0.23], [712, 150, 0.61], [168, 196, 0.87], [1130, 270, 0.41], [1236, 176, 0.09], [1560, 240, 0.7]] as const) o.put({ ...c, air: 0.12, low: 0.28 }, X, o.ground(c, X) / u + 12, { kind: FIR, half: tall * 0.24, tall, seed: s, a: [15, 0.7, 0, 0], more: [0.05 + 0.06 * (s - 0.5), 0, 0, 0] });
  stones(o, { ...c, air: 0.11, low: 0.2 }, [[498, 30, 17], [536, 15, 9], [930, 40, 22]], 0.20, 8);
  lea(o, { ...NEAR, phase: [1.0, 2.0, 3.0] }, TURF, 0.24);
  grass(o, 967, 54, (X) => 0.5 + 0.4 * Math.sin(X * 0.006));
  return { things: o.things };
}

/** The Weatherwater in its ravine: willows on its banks of pale stone, and the East Road over it in one arch. */
function water(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o, at = SHORE * 1440, from = o.things;
  lea(o, { base: at - 62, rise: 26, waves: 0.8, air: 0.66, low: 0.93, pool: 60, soft: 2.2, phase: [0.8, 1.2, 0.9] }, TURF, 0.32);
  const d: Depth = { base: at + 8, rise: 0, air: 0.40, low: 0.62, pool: 50, soft: 1.3, phase: [0, 0, 0] };
  o.things.push({ kind: WATER, x: W / 2, y: H, half: W / 2 + 20, tall: H * (1 - SHORE), seed: 0, soft: 1.6, air: 0.96, low: 0.12, foot: H, pool: 1 });
  const both = (f: Depth, X: number, y: number, t: Parameters<Drawn['put']>[3]): void => (o.put(f, X, y, { ...t, mirror: true, soft: 2.2 * u }), o.put(f, X, y, t));
  const top = 0.92, side = (f: Depth, X: number, y: number, half: number, tall: number, seed: number, way: number, rise = 0.42, stone = 0.6): ((X: number) => number) => {
    both(f, X, y, { kind: BANK, half, tall, seed, a: [way, stone, rise, 0] });
    return (at) => y - tall * top * sst(0, rise, 0.5 + (0.5 * way * (X - at)) / half);
  };
  // Far off the two sides come together behind the bridge.
  side({ ...d, air: 0.52 }, 1300, at + 3, 860, 64, 0.31, -1), side({ ...d, air: 0.52 }, 130, at + 3, 300, 66, 0.72, 1);
  bridge(o, { ...d, air: 0.20, low: 0.24 }, ARCH, 420, at + 3, 190, 92, [96, 0, 0], [24, 34]);
  const n: Depth = { ...d, air: 0.22, low: 0.36 };
  const right = side(n, 20, at + 16, 330, 96, 0.13, 1, 0.17), left = side(n, 1240, at + 16, 740, 96, 0.55, -1, 0.075);
  for (const [X, y, tall, s, lean] of [[212, right, 150, 0.27, -0.08], [84, right, 184, 0.64, -0.05], [668, left, 122, 0.41, 0.08], [830, left, 168, 0.83, 0.05], [1240, left, 150, 0.12, 0.05]] as const) thorn(o, { ...n, air: 0.18, low: 0.26 }, X, y(X) + 9, tall, s, lean, 1, 0.52);
  side({ ...n, air: 0.14, low: 0.24 }, 0, at + 58, 240, 60, 0.44, 1, 0.5, 0.4), side({ ...n, air: 0.14, low: 0.24 }, 1460, at + 62, 480, 70, 0.9, -1, 0.5, 0.4);
  const near: Depth = { base: 1420, rise: 0, air: 0.04, low: 0.10, pool: 60, soft: 0.75, phase: [0, 0, 0] }, r = dice(971);
  for (const [X0, wide, k, tall] of [[110, 180, 20, 160], [980, 130, 12, 140]] as const) for (let i = 0; i < k; i++) {
    const g = (r() + r() + r()) / 1.5 - 1, high = tall * (0.45 + 0.6 * r()) * (1 - 0.45 * Math.abs(g)), lean = -high * (0.05 + 0.30 * r()) + g * high * 0.12;
    o.put(near, X0 + g * wide, 1432, { kind: REED, half: Math.abs(lean) + 14, tall: high, seed: r(), a: [lean * u, (r() - 0.5) * 5 * u, (1.7 + 1.3 * r()) * u, r() < 0.2 ? 1 : 0] });
  }
  return { things: from };
}

type Three = [number, number, number];
const HEATH = { tint: [1.44, 1.13, 0.80] as Three, near: [2.15, 1.60, 1.02] as Three, haze: 0.80, sway: 5, night: [0.85, 0.25] as const };
const over = (X: number) => (W: number, H: number): [number, number][] => [[W - (X * H) / 1440, 2 * W]];

export const weathertop: Zone = {
  id: 'weathertop',
  shapes: SHAPES,
  scenes: {
    open: { ...HEATH, make: open, seats: 4, only: { weathertop: [0, 1], 'lone-lands': [2, 3] }, best: [356, 372, 400, 380], from: 0.62, to: 0.82, say: 'brown heath: under Weathertop with its ring of walls, by an old wall; the Lone-lands with a thorn tree, or thorny brush' },
    road: { ...HEATH, make: road, best: [360], from: 0.62, to: 0.82, say: 'the old East Road over the empty plain' },
    heights: { ...HEATH, make: heights, seats: 2, best: [352, 380], from: 0.60, to: 0.82, say: "on Weathertop's head, in the ring of walls over the wide land; the broken hills with their old wall" },
    wood: { ...HEATH, make: wood, above: over(900), top: 0.55, best: [372], from: 0.58, to: 0.82, tint: [1.16, 1.12, 0.86], near: [1.65, 1.5, 0.98], say: 'stunted pines in thin soil, an old oak among them' },
    water: { ...HEATH, make: water, best: [400], from: 0.60, to: 0.79, haze: 0.90, tint: [1.02, 1.03, 0.98], near: [1.55, 1.45, 1.0], sway: 3, water: true, say: 'the Weatherwater between banks of pale stone, one arch over it, willows' },
  },
};
