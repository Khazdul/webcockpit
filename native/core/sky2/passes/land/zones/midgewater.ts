// The Midgewater: reeds and sedge out of black water as far as one sees, islands of mud, lily pads on a pond; about it bleak plains where the wind has bent every
// thorn the same way, the long scarp that parts them from the marsh, and the old road under its high hedge. A sick yellow-green air that lies low.

import { sst } from '../../../../../../src/weather/worker/env';
import { type Shape, WATER } from '../draw';
import { type Grown, LEAVES, type Off } from '../grown';
import { grass } from '../places';
import { type Depth, Drawn, type Made, SHORE, dice } from '../scenes';
import { heap, tufts } from '../woods';
import { cattails, pads, sedge } from './marsh';
import { boulder, scrub, track } from './ruin';
import { lea, turf } from './turf';
import { pine, thorn } from './windblown';
import type { Zone } from './zone';

const TURF = 32, SEDGE = 33, PADS = 34, THORN = 36, PINE = 37, SCARP = 38, HEDGE = 39, SCRUB = 40, STONE = 41, TRACK = 42;
const SHAPES: readonly Shape[] = [
  turf(TURF), sedge(SEDGE), pads(PADS), thorn(THORN), pine(PINE), scrub(SCRUB), boulder(STONE), track(TRACK),
  // A long low cliff of crumbling sandstone: its top nearly level, cut down by gullies, its foot in what has come down from it. a: its tone.
  { kind: SCARP, name: 'scarp', glsl: `
  vec3 scarp() {
    float u = uSize.y / 1440.0, x = q.x / u, H = vBox.w, s = vHow.y, end_ = smoothstep(1.0, 0.70, abs(q.x) / vBox.z);
    // (Three waves of it that never fall together, or it would be a comb.)
    float gully = smoothstep(0.9, 2.3, sin(x * 0.0113 + s * 6.0) + sin(x * 0.0179 + 1.0 + s) + sin(x * 0.0067 + 2.0) * 0.8), top = H * end_ * (0.86 + 0.40 * (noise(vec2(x * 0.00043 + s, 0.3)).r - 0.5)) * (1.0 - 0.40 * gully) + (noise(vec2(x * 0.0031, s)).r - 0.5) * H * 0.07 * end_, d = (top - q.y) * 0.8; if (d < -4.0) return vec3(0.0);
    float t = q.y / max(top, 1.0), bed = noise(vec2(x * 0.0016 + s, (q.y / u + 7.0 * noise(vec2(x * 0.003, s)).g) * 0.017)).b, foot = smoothstep(0.52 + 0.3 * (noise(vec2(x * 0.006, s)).r - 0.5), 0.10, t);
    return vec3(cov(d), mix(vA.x * (0.62 + 0.75 * bed) * (1.0 - 0.35 * gully) + 0.10 * smoothstep(5.0 * u, 0.0, d), vA.x * 0.95, foot), 0.0);
  }` },
  // A hedge of thorns, old and high, that runs from the right away into the distance; its foot goes with the ground, from the box's foot at the right up to its far end.
  // a: how high the ground is at the far end, how high the hedge stands there, both px; from where on it is there at all (part of its length), its tone.
  { kind: HEDGE, name: 'hedge', glsl: `
  vec3 hedge() {
    float u = uSize.y / 1440.0, k = clamp(0.5 + 0.5 * q.x / vBox.z, 0.0, 1.0), kk = k * k, size = mix(vA.y / (vBox.w * 0.86), 1.0, kk), foot = vA.x * (1.0 - kk), S = 110.0 * u * size, x = log(size) * 1.7;
    float top = foot + vBox.w * 0.86 * size * smoothstep(-0.02, 0.16, k) * (1.0 + 0.30 * (noise(vec2(x * 0.31, 0.3)).r - 0.5) + 0.14 * (noise(vec2(x * 1.13, 0.7)).g - 0.5)), d = min(top - q.y, (q.y - foot) * 1.6), leaf = (noise(q / S * 0.23).r - 0.5) * 0.9 + (noise(q / S * 0.71).g - 0.5) * 0.8;
    return vec3(smoothstep(-0.06, 0.06, d / S + leaf * 0.22) * smoothstep(vA.z, vA.z + 0.24, k + 0.001 + step(vA.z, 0.001)) * step(-vBox.z, q.x), vA.w * (0.7 + 0.5 * noise(q / S * 0.33).b), 0.0);
  }` },
];
const NEAR: Depth = { base: 1420, rise: 18, waves: 1.0, air: 0.04, low: 0.10, pool: 80, soft: 0.8, phase: [2.0, 3.0, 4.4] };
const bush = (o: Drawn, d: Depth, X: number, y: number, half: number, tall: number, tone = 0.10): void => o.put(d, X, y, { kind: SCRUB, half, tall, seed: (X * 0.173) % 1, a: [tone, 0, 0, 0] });

/** An island in it at (X, y), and what the water has of it. `tall`: its blades. */
function isle(o: Drawn, X: number, y: number, half: number, tall: number, air: number, tone = 0.34): void {
  const d: Depth = { base: y, rise: 0, air, low: air + 0.10, pool: tall * 0.7, soft: 0.8 + air, phase: [0, 0, 0] }, t = { kind: SEDGE, half, tall, seed: (X * 0.0137 + y * 0.031) % 1, a: [0.14, tone, Math.max(1.6, tall * 0.055) * o.u, 0] as [number, number, number, number] };
  o.put(d, X, y, { ...t, tall: tall * 0.8, mirror: true, soft: 2 * o.u }), o.put(d, X, y, t);
}
/** A tussock of it on dry land. */
const clump = (o: Drawn, d: Depth, X: number, y: number, half: number, tall: number): void => o.put(d, X, y, { kind: SEDGE, half, tall, seed: (X * 0.0137) % 1, a: [0, 0.20, Math.max(1.6, tall * 0.05) * o.u, 0] });
/** 0: islands of sedge one behind the other, black water between them, and cattails near by; 1: the black pond, all pads. */
function water(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o, at = SHORE * 1440, r = dice(2011 + seat);
  o.hill({ base: at - 16, rise: 16, waves: 0.7, air: 0.80, low: 0.96, pool: 60, soft: 2.8, phase: [1.0 + seat, 1.2, 0.2], rough: 6 });
  o.things.push({ kind: WATER, x: W / 2, y: H, half: W / 2 + 20, tall: H * (1 - SHORE), seed: 0, soft: 1.6, air: 0.92, low: 0.05, foot: H, pool: 1 });
  // The far reeds: one uneven edge of them all along the water.
  for (let X = -40; X < o.wide * 0.9; X += 60 + 90 * r()) isle(o, X, at + 3 + 5 * r(), 80 + 70 * r(), 30 + 34 * r() * r(), 0.60 + 0.08 * r());
  if (seat === 0) {
    // (How near, and there: where, how wide.)
    for (const [k, X, half] of [[0.10, 560, 130], [0.13, 60, 150], [0.16, 1080, 220], [0.22, 330, 120], [0.27, 760, 190], [0.33, 1420, 240], [0.40, 90, 190], [0.48, 1060, 230], [0.52, 520, 130], [0.70, 1500, 280], [0.80, 800, 230]] as const) isle(o, X, at + 12 + 290 * k, half, 44 + 78 * k, 0.50 - 0.50 * k ** 0.7);
    const d: Depth = { base: 1330, rise: 0, air: 0.10, low: 0.13, pool: 110, soft: 0.85, phase: [0, 0, 0] };
    cattails(o, { ...d, air: 0.30, low: 0.46, base: 1230 }, 474, 1222, 40, 150, 11, 2021), cattails(o, { ...d, air: 0.24, low: 0.40, base: 1260 }, 900, 1262, 60, 190, 15, 2022);
    isle(o, 268, 1352, 170, 84, 0.10), cattails(o, d, 262, 1350, 104, 330, 26, 2023);
    cattails(o, { ...d, air: 0.05, low: 0.10, base: 1440 }, 1240, 1440, 150, 370, 26, 2024);
  } else {
    o.put({ base: 1440, rise: 0, air: 0.34, low: 0.05, pool: 270, soft: 0.8, phase: [0, 0, 0] }, 600, 1440, { kind: PADS, half: 860, tall: 262, seed: 0.42, a: [46 * u, 0.54, 0.34, 0] });
    isle(o, 700, at + 30, 170, 66, 0.36), isle(o, 90, at + 44, 190, 78, 0.28), isle(o, 1250, at + 52, 260, 84, 0.26);
    cattails(o, { base: at + 44, rise: 0, air: 0.20, low: 0.34, pool: 90, soft: 0.9, phase: [0, 0, 0] }, 118, at + 42, 90, 210, 18, 2031);
    cattails(o, { base: at + 52, rise: 0, air: 0.20, low: 0.34, pool: 90, soft: 0.9, phase: [0, 0, 0] }, 1160, at + 50, 100, 190, 16, 2032);
  }
  return { things: o.things };
}

/** 0: under the scarp, a trail along its foot and the wet ground before it; 1: the bleak plain, where all that grows leans away from the wind. */
function open(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o;
  o.hill({ base: 1140, rise: 26, waves: 0.7, air: 0.76, low: 0.95, pool: 80, soft: 2.7, phase: [2.4 + seat, 1.2, 0.2] });
  if (seat === 0) {
    lea(o, { base: 1196, rise: 12, waves: 0.8, air: 0.56, low: 0.86, pool: 70, soft: 1.8, phase: [1.0, 2.0, 0.4] }, TURF, 0.36);
    const c: Depth = { base: 1296, rise: 0, air: 0.24, low: 0.56, pool: 120, soft: 1.2, phase: [0, 0, 0] };
    o.put({ ...c, air: 0.44, low: 0.76 }, 1330, 1240, { kind: SCARP, half: 820, tall: 92, seed: 0.31, a: [0.30, 0, 0, 0] });
    o.put(c, 130, 1296, { kind: SCARP, half: 700, tall: 196, seed: 0.62, a: [0.36, 0, 0, 0] });
    const d: Depth = { base: 1300, rise: 14, waves: 0.8, air: 0.18, low: 0.40, pool: 90, soft: 1.0, phase: [1.4, 4.0, 2.2], rough: 5 };
    lea(o, d, TURF, 0.42);
    for (const [X, half, tall] of [[470, 30, 20], [424, 15, 9], [900, 40, 24]] as const) o.put({ ...d, air: 0.16, low: 0.24 }, X, o.ground(d, X) / u + 8, { kind: STONE, half, tall, seed: (X * 0.137) % 1, a: [0.24, 0, 0, 0] });
  } else {
    lea(o, { base: 1206, rise: 20, waves: 0.8, air: 0.52, low: 0.84, pool: 90, soft: 1.7, phase: [0.8, 3.0, 2.0] }, TURF, 0.36);
    const b: Depth = { base: 1262, rise: 26, waves: 0.8, air: 0.32, low: 0.60, pool: 90, soft: 1.2, phase: [3.2, 1.0, 2.0] };
    for (const [X, half, tall, s] of [[640, 44, 44, 0.3], [160, 52, 56, 0.7], [1010, 40, 40, 0.5]] as const) o.put({ ...b, air: 0.30, low: 0.44 }, X, o.ground(b, X) / u + 6, { kind: THORN, half, tall, seed: s, a: [-1, tall * 0.05 * u, 0.14, 0] });
    lea(o, b, TURF, 0.40);
    const c: Depth = { base: 1336, rise: 26, waves: 0.8, air: 0.17, low: 0.38, pool: 90, soft: 1.0, phase: [1.0, 4.4, 2.2], rough: 5 };
    lea(o, c, TURF, 0.42);
    o.put({ ...c, air: 0.10, low: 0.18 }, 392, o.ground(c, 392) / u + 10, { kind: THORN, half: 158, tall: 186, seed: 0.23, a: [-1, 8.5 * u, 0.14, 0] });
    o.put({ ...c, air: 0.12, low: 0.20 }, 1180, o.ground(c, 1180) / u + 10, { kind: THORN, half: 120, tall: 128, seed: 0.81, a: [-1, 6 * u, 0.14, 0] });
    bush(o, { ...c, air: 0.13, low: 0.24 }, 780, o.ground(c, 780) / u + 10, 80, 34), bush(o, { ...c, air: 0.13, low: 0.24 }, 860, o.ground(c, 860) / u + 10, 40, 22);
  }
  const e: Depth = { base: 1382, rise: 22, waves: 0.8, air: 0.10, low: 0.24, pool: 90, soft: 0.9, phase: [5.1 + seat, 1.0, 0.3], rough: 5 };
  if (seat === 0) {
    // (The marsh begins at one's feet.)
    cattails(o, { ...e, air: 0.07, low: 0.12, base: 1430 }, 196, 1432, 70, 220, 30, 2041), cattails(o, { ...e, air: 0.07, low: 0.12, base: 1430 }, 840, 1434, 90, 170, 30, 2042);
    clump(o, { ...e, air: 0.08, low: 0.12, base: 1430 }, 196, 1424, 150, 84), clump(o, { ...e, air: 0.08, low: 0.12, base: 1430 }, 850, 1424, 190, 70);
    lea(o, { ...e, base: 1400 }, TURF, 0.30);
  } else lea(o, e, TURF, 0.34);
  lea(o, { ...NEAR, phase: [2.0 + seat, 3.0, 4.4] }, TURF, 0.20);
  grass(o, 2051 + seat, seat ? 40 : 70, (X) => 0.5 + 0.5 * Math.sin(X * 0.0051 + seat));
  return { things: o.things };
}

/** The Old East Road by the marshes: high on the one side of it the hedge, on the other a ditch of black water. */
function road(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o;
  o.hill({ base: 1146, rise: 30, waves: 0.8, air: 0.76, low: 0.95, pool: 80, soft: 2.6, phase: [2.4, 1.2, 0.2] });
  lea(o, { base: 1204, rise: 14, waves: 0.8, air: 0.54, low: 0.80, pool: 90, soft: 1.8, phase: [1.0, 2.0, 0.4] }, TURF, 0.36);
  const d: Depth = { base: 1240, rise: 6, waves: 0.8, air: 0.36, low: 0.34, pool: 10, soft: 1.1, phase: [1.4, 4.0, 2.2] };
  lea(o, d, TURF, 0.40);
  Object.assign(o.things.at(-1)!, { air: 0.42, low: 0.10, foot: 1430 * u, pool: 190 * u });
  o.put({ ...d, air: 0.34, low: 0.10 }, 520, 1440, { kind: TRACK, half: 620, tall: 196, seed: 0.3, foot: 1430 * u, pool: 190 * u, a: [-96 * u, 60 * u, 200 * u, 0.62] });
  // (The same one three times, the nearer part of it the darker: so the air goes along it.)
  for (const [air, from] of [[0.42, 0], [0.24, 0.22], [0.10, 0.54]] as const) o.put({ ...d, air, low: air + 0.06, base: 1440, pool: 200 }, 290, 1440, { kind: HEDGE, half: 330, tall: 470, seed: 0.5, a: [190 * u, 34 * u, from, 0.14] });
  cattails(o, { ...d, air: 0.26, low: 0.34, base: 1290 }, 900, 1290, 70, 120, 22, 2061), cattails(o, { ...d, air: 0.12, low: 0.18, base: 1370 }, 1090, 1372, 120, 200, 34, 2062);
  clump(o, { ...d, air: 0.26, low: 0.32, base: 1294 }, 900, 1300, 130, 50), clump(o, { ...d, air: 0.11, low: 0.16, base: 1380 }, 1090, 1390, 230, 92);
  lea(o, { ...NEAR, base: 1428, rise: 10 }, TURF, 0.20);
  grass(o, 2071, 56, (X) => 0.15 + 0.85 * sst(130, 320, Math.abs(X - 540)));
  return { things: o.things };
}

/** The heath over the marsh, and on it two old pines that the wind has bent. */
function heights(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o;
  o.hill({ base: 1120, rise: 40, waves: 0.8, air: 0.76, low: 0.96, pool: 90, soft: 2.8, phase: [2.2, 0.9, 1.4] });
  // (Down there it lies, all haze and still water.)
  lea(o, { base: 1204, rise: 26, waves: 0.8, air: 0.56, low: 0.90, pool: 90, soft: 1.8, phase: [4.8, 2.4, 0.3] }, TURF, 0.36);
  const c: Depth = { base: 1340, rise: 130, waves: 0.62, air: 0.22, low: 0.62, pool: 160, soft: 1.1, phase: [1.05, 0.5, 5.2], rough: 6 }, y = (X: number): number => o.ground(c, X) / u;
  for (const [X, tall, s, half] of [[438, 330, 0.31, 178], [322, 262, 0.77, 150]] as const) o.put({ ...c, air: 0.13, low: 0.18, base: y(X) }, X, y(X) + 12, { kind: PINE, half, tall, seed: s, a: [-1, tall * 0.036 * u, 0.13, 0] });
  lea(o, c, TURF, 0.40, 1.3);
  for (const [X, down, half, tall] of [[560, 20, 60, 26], [230, 40, 74, 30], [700, 16, 40, 20], [930, 14, 80, 30], [490, 56, 50, 22]] as const) bush(o, { ...c, air: 0.18, low: 0.34 }, X, y(X) + down, half, tall, 0.16);
  const e: Depth = { base: 1404, rise: 44, waves: 0.9, air: 0.12, low: 0.34, pool: 110, soft: 0.95, phase: [3.3, 1.7, 0.8], rough: 5 };
  lea(o, e, TURF, 0.36, 1.3);
  lea(o, { ...NEAR, phase: [0.4, 2.8, 1.1] }, TURF, 0.20);
  grass(o, 2081, 40, (X) => 0.5 + 0.5 * Math.sin(X * 0.0049));
  return { things: o.things };
}

/** Alders in the wet: many stems from one root, and all of it in black water. */
function* wood(o: Grown): Generator<void, void> {
  const r = dice(2091), rows = dice(2092), green = 0.35;
  const alder = (f: Off, X: number, y: number, w: number, n: number, d: () => number, leafy: number): void => {
    for (let i = 0; i < n; i++) {
      const g = n > 1 ? (i / (n - 1) - 0.5) * 2 : 0, ww = w * (0.6 + 0.5 * d()), at = o.trunk(f, X - g * w * 1.5, y, y + 60, ww, w * (0.8 + 0.8 * d()), w * 0.35, 0, g * (120 + 150 * d()) + 40 * (d() - 0.5), d, 0.75);
      if (leafy > 0) o.behind(1, () => {
        for (let k = 0; k < 4 * leafy; k++) {
          const side = d() < 0.5 ? 1 : -1, [x, yy, tw] = at(0.34 + 0.6 * d()), long = w * (5 + 7 * d()) + 40, end = o.bough(f, x, yy, side * long, -long * (0.15 + 0.5 * d()), tw * 0.22, 0.6, side * long * 0.10, long * 0.05, d(), 0, 0.7);
          for (const t of [0.5, 0.75, 0.97]) { const [bx, by] = end(t); o.put(f, LEAVES, bx, by + 14, 34 + 20 * d(), 40 + 26 * d(), d(), [(5.0 + w * 0.06) * o.u, 0.75]); }
        }
      });
    }
  };
  for (const [f, step, w] of [[{ air: 0.86, low: 1, foot: 1180, pool: 320, soft: 2.5 }, 120, 6], [{ air: 0.70, low: 1, foot: 1226, pool: 320, soft: 1.8 }, 210, 9]] as const) {
    for (let X = step * 0.3; X < o.wide * 0.72; X += step * (0.4 + 1.3 * rows())) alder(f, X, f.foot + 20 * rows(), w, 2 + Math.floor(3 * rows()), rows, 0);
    yield;
  }
  // The water: black. Each lot of them stands in it, so it is drawn again before every one; on it long still lines of light, and a little grass about the roots.
  const pool = (y: number, air: number): void => o.ground({ air, low: air * 0.5, foot: 1440, pool: 120, soft: 1.4 }, y, 2, 1, 0, [0, 0, 0]);
  const lines = (from: number, to: number, n: number, air: number): void => { for (let i = 0; i < n; i++) o.bough({ air, low: air, foot: 1440, pool: 60, soft: 1.2 }, o.wide * 0.7 * rows(), from + (to - from) * rows(), (50 + 150 * rows()) * (from / 1500), 0, 0.9, 0.4, 0, 0.8, rows(), 0.75); };
  pool(1250, 0.56);
  for (const [base, air, all] of [
    [1284, 0.40, [[612, 13, 4], [214, 14, 3], [1010, 15, 5], [1480, 15, 4]]],
    [1334, 0.18, [[404, 21, 5], [1190, 22, 3]]],
    [1384, 0.05, [[820, 27, 4], [30, 26, 3], [1500, 28, 4]]],
  ] as const) {
    const f: Off = { air, low: air + 0.08, foot: base, pool: 200, soft: 0.8 + air };
    for (const [X, w, n] of all) alder(f, X, base + 16, w, n, r, air < 0.3 ? 1 : 0.6), yield;
    pool(base, air * 0.6), lines(base + 8, base + 44, 9, air * 0.6 + 0.16);
    for (const [X, w] of all) for (const [dx, k] of [[-3.4, 0.9], [0.4, 1.3], [3.8, 0.7]] as const) heap(o, f, X + dx * w, base + 4, w * k, r(), green);
    yield;
  }
  const near: Off = { air: 0.02, low: 0.10, foot: 1440, pool: 100, soft: 0.8 }, turns = [2.2, 0.8, 4.0] as const, y = o.line(1424, 10, 1.4, turns);
  o.ground(near, 1424, 10, 1.4, 18, turns, green), tufts(o, near, y, rows, 80, 46, green);
}

type Three = [number, number, number];
const LAND = { tint: [1.17, 1.25, 0.70] as Three, near: [1.42, 1.50, 0.66] as Three, haze: 0.90, sway: 5, night: [0.95, 0.22] as const, from: 0.60, to: 0.82 };
const over = (X: number) => (W: number, H: number): [number, number][] => [[W - (X * H) / 1440, 2 * W]];
export const midgewater: Zone = {
  id: 'midgewater',
  shapes: SHAPES,
  scenes: {
    water: { ...LAND, make: water, seats: 2, best: [330, 390], from: 0.58, to: 0.785, haze: 0.94, water: true, say: 'sedge and cattails out of black water; a pond full of lily pads' },
    open: { ...LAND, make: open, seats: 2, best: [330, 392], near: [1.62, 1.52, 0.80], say: 'under the long scarp by the marsh; the bleak plain, its thorns all bent by the wind' },
    road: { ...LAND, make: road, above: over(700), best: [380], near: [1.40, 1.36, 0.78], say: 'the Old East Road under its high hedge' },
    heights: { ...LAND, make: heights, above: over(800), top: 0.5, best: [380], from: 0.58, near: [1.70, 1.42, 0.98], say: 'heath over the marsh, and two bent pines' },
    wood: { grow: wood, like: 'mirk', webs: 0, eyes: false, best: [420], within: [430, 1080, 340, 220], tint: { far: [1.32, 1.36, 0.74], lit: [0.95, 1.05, 0.62], glow: [1.3, 1.3, 0.6] }, say: 'alders, many stems from one root, in black water' },
  },
};
