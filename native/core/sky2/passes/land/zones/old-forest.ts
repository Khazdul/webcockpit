// The Old Forest: willows and oaks of a size that no other wood has any more, bent, leaning in over whoever goes there; roots over the path, deep folds in the ground, and
// a green dusk in it all. Unfriendly, not evil: no webs, no eyes, nothing dead. The Withywindle goes brown and slow through it, and outside it lies short turf under the light of one low house.

import { sst } from '../../../../../../src/weather/worker/env';
import { HOUSE, type Shape, WATER } from '../draw';
import { type Grown, LEAVES, type Off } from '../grown';
import { grass } from '../places';
import { type Depth, Drawn, type Hearth, type Made, SHORE, dice } from '../scenes';
import { heap, tufts } from '../woods';
import { knoll, rise, rises, way } from './knoll';
import { leafed } from './leafed';
import { little, small } from './small';
import { lea, turf } from './turf';
import type { Zone } from './zone';

const TURF = 32, LEAFED = 33, KNOLL = 34, WAY = 35, WILLOW = 36, SMALL = 37;
const SHAPES: readonly Shape[] = [
  turf(TURF), leafed(LEAFED), knoll(KNOLL), way(WAY), small(SMALL),
  // An old willow: a thick trunk that leans, a broad crown, and its withies hanging down from all of that, some to the water. Flat, in one tone, as leafed.ts.
  // a: half its trunk's width, px; how far it leans (part of its height); where its crown begins; how far down the withies hang (0: to its foot); b: how light it is, how broad to each side, px.
  { kind: WILLOW, name: 'willow', glsl: `
  vec2 arm(vec2 p, vec2 v, float sag) { float t = sat(dot(p, v) / max(dot(v, v), 1.0)); return vec2(length(p - v * t - vec2(0.0, sag * t * (1.0 - t) * 4.0)), t); }
  vec3 willow() {
    float H = vBox.w, W = vB.y, seed = vHow.y, y = max(q.y, 0.0) / H, mid = vA.y * H * y * (1.4 - 0.4 * y) + (noise(vec2(y * 0.30, seed)).r - 0.5) * vA.x * 2.2 * sat(y * 4.0);
    float w = vA.x * (1.0 - 0.45 * smoothstep(0.0, vA.z, y) + 0.75 * exp(-y / 0.045)) * (0.90 + 0.35 * noise(vec2(y * 1.3, seed + step(0.0, q.x - mid) * 0.4)).g), d = min(w - abs(q.x - mid), H * (vA.z + 0.12) - q.y);
    vec2 fork = vec2(vA.y * H * vA.z * (1.4 - 0.4 * vA.z), H * vA.z * 0.96);
    for (int i = 0; i < 6; i++) {
      float n = float(i); vec2 h = hash2(vec2(n + 2.0, seed * 41.0)); float an = mix(-1.25, 1.25, (n + 0.2 + 0.6 * h.x) / 6.0);
      vec2 to = vec2(sin(an) * W * 0.78 + vA.y * H * 0.10, cos(an) * H * (0.86 - vA.z) + H * 0.04) * (0.70 + 0.25 * h.y), l = arm(q - fork, to, H * 0.05); d = max(d, vA.x * mix(0.46, 0.05, sqrt(l.y)) + 0.2 - l.x);
    }
    // The withies: from every bough's end a bunch of them comes over and hangs, each as far as it will; dense above, thinner downwards, with the sky between.
    float much = 0.0, hue = 0.0, s = max(H * 0.0085, 2.4);
    for (int i = 0; i < 9; i++) {
      float n = float(i), t = (n + 0.5) / 4.5 - 1.0; vec2 h = hash2(vec2(n + 9.0, seed * 73.0)); float wide = W * (0.20 + 0.09 * h.y), cx = vA.y * H * 0.55 + t * W * 0.80 + (h.x - 0.5) * W * 0.10;
      float cy = H * (vA.z + 0.10 + (0.86 - vA.z) * sqrt(max(1.0 - 0.95 * t * t, 0.0)) * (0.80 + 0.20 * h.y)), k = (q.x - cx + (noise(vec2(q.y / H * 0.30, seed + n * 0.13)).r - 0.5) * wide * 0.5) / wide; if (abs(k) > 1.0) continue;
      float top = cy - wide * 0.75 * (1.0 - sqrt(max(1.0 - k * k, 0.0))) + (noise(vec2(q.x / s * 0.05, n * 0.17)).g - 0.5) * H * 0.030, end = H * (mix(0.36, 0.03, h.x * vA.w) + 0.16 * k * k) + (noise(vec2(q.x / s * 0.09, seed + n * 0.31)).r - 0.5) * H * 0.16;
      float down = (top - q.y) / max(top - end, 1.0); if (down < -0.05 || down > 1.0) continue;
      float x = (q.x - cx) / s * (1.0 - 0.18 * down), withe = noise(vec2(x * 0.052 + n * 0.21, q.y / H * 0.22 + seed)).b * 0.6 + noise(vec2(x * 0.13 + n * 0.37, q.y / H * 0.55 + seed * 2.0)).g * 0.4, thr = 0.31 + 0.30 * pow(max(down, 0.0), 0.7) + 0.08 * abs(k);
      float here = max(smoothstep(thr, thr + 0.10, withe), 0.92 * smoothstep(0.55, 0.30, down)) * smoothstep(0.0, 0.03, down) * smoothstep(1.0, 0.86, down); if (here >= much) { much = here; hue = withe - 0.5; }
    }
    float a = max(cov(d) * smoothstep(0.0, H * 0.012 + 1.0, q.y), much * 0.94); return vec3(a, vB.x * mix(0.40, 0.80 + 1.7 * hue, much), 0.0);
  }` },
];

const oak = (o: Drawn, d: Depth, X: number, y: number, tall: number, seed: number, wide = 0.56, lean = 0, from = 0.26): void =>
  tall < 165 && d.air < 0.3 ? little(o, d, SMALL, X, y, tall, seed, { wide, lean, light: 0.22 }) : void o.put(d, X, y, { kind: LEAFED, half: tall * wide, tall, seed, a: [0, tall * 0.044 * o.u, 0, from], b: [1, 1.4, 0.10, 0.22], more: [lean, 0, 0, 0] });
/** The edge of the forest, tree behind tree, from the right edge to `to` px, uneven and old. */
function edge(o: Drawn, d: Depth, seed: number, step: number, tall: number, from: number, to: number): void {
  const r = dice(seed);
  for (let X = from; X < to; X += step * (0.45 + 1.1 * r())) oak(o, d, X, o.ground(d, X) / o.u + 5, tall * (0.50 + 0.80 * r()) * (1 - 0.35 * sst(to - 260, to, X) * r()), r(), 0.50 + 0.20 * r(), (r() - 0.5) * 0.34, 0.04 + 0.16 * r() * r());
}

/** 0: turf, the forest behind it, and Tom Bombadil's house with its door open; 1: the downs north of it, one behind the other. */
function open(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o, hearths: Hearth[] = [];
  o.hill({ base: 1146, rise: 50, waves: 0.8, air: 0.72, low: 0.95, pool: 90, soft: 2.6, phase: [1.1 + seat * 2, 1.2, 0.2] });
  if (seat === 0) {
    edge(o, { base: 1214, rise: 26, waves: 0.8, air: 0.52, low: 0.86, pool: 90, soft: 1.5, phase: [0.4, 2.6, 1.0] }, 901, 30, 128, -20, 1900);
    const b: Depth = { base: 1246, rise: 26, waves: 0.8, air: 0.34, low: 0.62, pool: 90, soft: 1.2, phase: [2.0, 1.6, 0.9] };
    lea(o, b, TURF, 0.36), edge(o, b, 903, 62, 190, 640, 1900);
    // The house under the brow of its hill, long and low, and a path to the door.
    const c: Depth = { base: 1392, rise: 0, air: 0.16, low: 0.30, pool: 130, soft: 1.0, phase: [0, 0, 0] };
    rise(o, { ...c, air: 0.26, low: 0.44 }, KNOLL, 60, 1360, 640, 170, 0.31, { round: 1.4, light: 0.40, foot: 14 });
    const y = 1356 - rises(356, 60, 640, 170, 1.4) + 30, w = 184, h = 36, top = 36 + 42 + 12;
    o.put({ ...c, air: 0.17, low: 0.26 }, 356, y, { kind: HOUSE, half: w * 0.62, tall: 36 + 42 + 22, seed: 0.35, a: [w * u, h * u, 42 * u, 46 * u], b: [w * 0.70 * u, 5 * u, top * u, -1.9], more: [0, 0, 0, 0] });
    hearths.push({ x: W - 356 * u - w * 0.20 * u, y: (y - top) * u, size: w * u, air: 0.17, seed: 0.05 });
    oak(o, { ...c, air: 0.18, low: 0.26 }, 236, 1356 - rises(236, 60, 640, 170, 1.4) + 6, 128, 0.61);
    const e: Depth = { base: 1346, rise: 24, waves: 0.8, air: 0.13, low: 0.28, pool: 90, soft: 0.9, phase: [3.4, 1.0, 0.3] };
    lea(o, e, TURF, 0.46);
    oak(o, { ...e, air: 0.09 }, 1010, o.ground(e, 1010) / u + 8, 250, 0.61, 0.6, 0.06);
  } else {
    for (const [i, air] of [0.56, 0.42, 0.28].entries()) {
      const d: Depth = { base: 1190 + 48 * i, rise: 96 - 8 * i, waves: 0.95, air, low: 0.92 - 0.06 * i, pool: 110, soft: 0.9 + air, phase: [1.2 + 2.3 * i, 0.6 + 1.7 * i, 2.0 + i] };
      lea(o, d, TURF, 0.38);
      if (i === 1) edge(o, d, 911, 46, 74, 700, 1300);
    }
    const c: Depth = { base: 1400, rise: 0, air: 0.13, low: 0.50, pool: 150, soft: 0.95, phase: [0, 0, 0] };
    rise(o, c, KNOLL, 300, 1420, 760, 170, 0.47, { round: 1.3, light: 0.42, foot: 10 });
    oak(o, c, 372, 1420 - rises(372, 300, 760, 172, 1.3) + 8, 150, 0.31, 0.56, -0.08);
  }
  lea(o, { base: 1420, rise: 18, waves: 1, air: 0.04, low: 0.10, pool: 80, soft: 0.8, phase: [2.0 + seat, 3.0, 4.4] }, TURF, 0.26);
  grass(o, 917 + seat, 36, (X) => 0.5 + 0.45 * Math.sin(X * 0.0051 + seat));
  return { things: o.things, hearths };
}

/** The Withywindle: brown and hardly moving between its willows; the oldest of them leans out over it. */
function water(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o, at = SHORE * 1440;
  const shore: Depth = { base: at - 4, rise: 8, air: 0.54, low: 0.90, pool: 60, soft: 1.5, phase: [2.0, 0.4, 3.1] };
  edge(o, { ...shore, air: 0.72, soft: 2.2 }, 921, 44, 230, -20, o.wide * 0.9), edge(o, shore, 923, 82, 150, -20, o.wide * 0.9);
  o.hill({ ...shore, air: 0.80, low: 0.94, rough: 10 });
  o.things.push({ kind: WATER, x: W / 2, y: H, half: W / 2 + 20, tall: H * (1 - SHORE), seed: 0, soft: 1.6, air: 0.92, low: 0.10, foot: H, pool: 1 });
  const willow = (d: Depth, X: number, y: number, tall: number, wide: number, w: number, lean: number, seed: number, hang = 1): void => {
    for (const mirror of [true, false]) o.put(d, X, y, { kind: WILLOW, half: tall * (wide + Math.abs(lean) * 0.6 + 0.06), tall, seed, a: [w * u, lean, 0.34, hang], b: [0.32, tall * wide * u, 0, 0], mirror, ...(mirror ? { soft: 2.4 * u } : {}) });
  };
  const other: Depth = { base: at + 4, rise: 0, air: 0.40, low: 0.66, pool: 90, soft: 1.2, phase: [0, 0, 0] };
  willow(other, 820, at + 7, 236, 0.60, 15, 0.12, 0.27), willow(other, 1190, at + 7, 280, 0.58, 18, -0.10, 0.71), willow(other, 1660, at + 7, 250, 0.60, 16, 0.10, 0.44);
  const bank: Depth = { base: at + 34, rise: 26, air: 0.14, low: 0.26, pool: 60, soft: 1.0, phase: [0.9, 1.4, 0.2], ends: 500 };
  o.hill(bank, true), o.hill(bank);
  willow({ ...bank, air: 0.20, low: 0.32 }, 92, o.ground(bank, 92) / u + 8, 330, 0.56, 22, 0.10, 0.83);
  willow(bank, 262, o.ground(bank, 262) / u + 12, 470, 0.62, 42, -0.24, 0.36);
  o.hill({ base: 1426, rise: 14, waves: 1, air: 0.03, low: 0.08, pool: 60, soft: 0.8, phase: [2.0, 3.0, 4.4] });
  grass(o, 927, 90, (X) => 0.4 + 0.5 * Math.sin(X * 0.007 + 1));
  return { things: o.things };
}

/** One of its trees: `w` px to each side of its middle, bent, its foot spread wide and its roots far out over the ground; it leans `lean` px. Leaves only on what grows out of it. */
function giant(o: Grown, f: Off, X: number, y: number, w: number, lean: number, r: () => number, rich: number, calm = 0.5): (t: number) => [number, number, number] {
  const roots = rich >= 1 ? 7 : 0;
  for (let i = 0; i < roots; i++) {
    const side = i % 2 ? 1 : -1, long = w * (1.8 + 2.6 * r());
    o.bough(f, X - side * w * (0.35 + 0.25 * r()), y - 20 - w * (0.70 - 0.07 * i), side * long, w * (0.52 + 0.30 * r()), w * (0.40 - 0.030 * i), w * 0.06, side * w * (0.22 + 0.22 * r()), w * 0.17, r(), 0, calm);
  }
  const at = o.trunk(f, X, y, y + 60, w, w * (0.75 + 0.5 * r()), w * 0.95, 0, lean, r, calm);
  if (rich <= 0) return at;
  o.behind(1, () => {
    for (let i = 0, n = Math.round(3 + 3 * rich); i < n; i++) {
      // Boughs as thick as other trees, that go out and down; and what hangs from them.
      const t = 0.40 + 0.55 * ((i + r()) / n), side = (i % 2 ? 1 : -1) * (r() < 0.8 ? 1 : -1), [x, yy, ww] = at(t), long = w * (3.0 + 4.5 * r()) + 40, an = -0.35 + 0.75 * r();
      const end = o.bough(f, x, yy, side * long * Math.cos(an), long * Math.sin(an) * 0.6, ww * (0.30 + 0.14 * r()), ww * 0.05, -side * long * (0.10 + 0.12 * r()), long * 0.06, r(), 0, calm);
      for (let k = 0.30 + 0.2 * r(); k < 0.94; k += 0.13 + 0.12 * r()) {
        const [bx, by] = end(Math.min(1, k)), l = (44 + w * 2.2) * (0.5 + 0.9 * r()), out = side * l * (r() - 0.35) * 0.4;
        o.bough(f, bx, by, out, l, 0.8 + w * 0.03, 0.4, side * l * 0.12, l * 0.05, r());
        o.put(f, LEAVES, bx - out * 0.6, by + l * 0.52, 12 + l * 0.22, 12 + l * 0.60, r(), [(3.0 + w * 0.045) * o.u, 0.95]);
      }
    }
  });
  return at;
}

/** 0: the path, and the trees on both sides leaning in over it; 1: a fold in the ground like a sunken road, roots out of its banks; 2: the one that stands there as if frozen, older than the rest. */
function* wood(o: Grown, seat: number): Generator<void, void> {
  // (What stands by hand has its own dice: how many are in the rows hangs on how wide the window is.)
  const r = dice(931 + seat * 13), rows = dice(971 + seat), at = [380, 384, 372][seat]!, green = 0.5;
  const lean = (X: number, much: number): number => (X > at ? 1 : -1) * -much * (0.5 + 0.8 * rows());
  const row = (f: Off, step: number, w: number, rich: number, free: number, much: number): void => {
    for (let X = step * 0.2; X < o.wide * 0.72; X += step * (0.45 + 1.2 * rows())) if (Math.abs(X - at) > free) giant(o, f, X, f.foot + 26 * (rows() - 0.5), w * (0.6 + 0.8 * rows()), lean(X, much), rows, rich);
  };
  row({ air: 0.86, low: 1, foot: 1180, pool: 320, soft: 2.5 }, 92, 13, 0, 24, 90);
  yield;
  row({ air: 0.70, low: 1, foot: 1230, pool: 320, soft: 1.8 }, 190, 21, 0.3, 70, 130);
  yield;
  if (seat === 0) {
    const mid: Off = { air: 0.36, low: 0.88, foot: 1330, pool: 270, soft: 1.1 };
    for (const [X, w, l] of [[560, 34, -150], [214, 30, 130], [900, 36, 60], [1380, 40, -80]] as const) giant(o, mid, X, 1332, w, l, r, 1), yield;
    o.ground(mid, 1306, 20, 1.0, 14, [1.2, 0.5, 3.1], green);
    // Roots from both sides over the path.
    const near: Off = { air: 0.05, low: 0.24, foot: 1440, pool: 150, soft: 0.8 }, turns = [0.6, 2.9, 1.7] as const, y = o.line(1392, 24, 1.2, turns);
    giant(o, near, 692, y(692) + 34, 70, -210, r, 1.2);
    yield;
    giant(o, near, 92, y(92) + 34, 62, 170, r, 1.1);
    yield;
    if (o.wide > 1500) giant(o, near, 1330, y(1330) + 34, 56, -120, rows, 1);
    for (const [X, dx, w, bend] of [[640, 300, 17, -26], [150, -240, 14, 24], [600, 190, 11, -18]] as const) o.bough(near, X, y(X) - 8, dx, 14 + 12 * r(), w, w * 0.3, bend, w * 0.9, r());
    o.ground(near, 1392, 24, 1.2, 18, turns, green);
    for (const X of [692, 92, 1330]) heap(o, near, X, y(X) + 8, 50, r(), green);
    tufts(o, near, y, rows, 96, 26, green);
    return;
  }
  if (seat === 1) {
    // The fold: the ground goes down from both sides to where one looks along it.
    const fold = (waves: number): [number, number, number] => [0.0021, 0.0053, 0.0113].map((k) => -Math.PI / 2 - at * k * waves) as [number, number, number];
    for (const [f, base, high, w, stems] of [
      [{ air: 0.52, low: 0.94, foot: 1330, pool: 300, soft: 1.3 }, 1210, 120, 24, [[520, -90], [262, 80], [760, -60], [1130, 90], [1560, -40]]],
      [{ air: 0.26, low: 0.72, foot: 1400, pool: 220, soft: 1.0 }, 1276, 150, 40, [[640, -190], [140, 150], [1010, 60], [1450, -80]]],
      [{ air: 0.05, low: 0.26, foot: 1440, pool: 200, soft: 0.8 }, 1346, 150, 58, [[742, -240], [30, 190], [1270, -90]]],
    ] as const) {
      const turns = fold(1.5), y = o.line(base, high, 1.5, turns);
      for (const [X, l] of stems) giant(o, f, X, y(X) + w * 1.1, w, l, r, f.air < 0.4 ? 1 : 0.7), yield;
      o.ground(f, base, high, 1.5, 22, turns, green);
      for (const [X] of stems) {
        heap(o, f, X, y(X) + 12, w * 0.7, r(), green);
        // Roots, bare, out of the bank and down it.
        const side = X > at ? 1 : -1;
        if (Math.abs(X - at) < 420) for (let i = 0; i < 4; i++) { const x = X - side * w * (0.9 + 1.1 * i * r()), to = x - side * w * (1.2 + 1.2 * r()); o.bough(f, x, y(x) + 2, (x - to), y(to) - y(x) + w * 0.4, w * (0.24 - 0.03 * i), w * 0.04, side * w * 0.35, w * 0.16, r()); }
      }
      tufts(o, f, y, rows, 100, 24, green);
      yield;
    }
    return;
  }
  const mid: Off = { air: 0.40, low: 0.90, foot: 1330, pool: 270, soft: 1.15 };
  for (const [X, w, l] of [[660, 26, 60], [120, 24, -60], [980, 32, -70], [1420, 36, 80]] as const) giant(o, mid, X, 1332, w, l, r, 0.8), yield;
  o.ground(mid, 1306, 24, 1.0, 14, [2.2, 0.5, 3.1], green);
  const near: Off = { air: 0.07, low: 0.24, foot: 1440, pool: 150, soft: 0.85 }, turns = [1.6, 2.0, 0.7] as const, y = o.line(1388, 24, 1.2, turns);
  giant(o, near, 356, y(356) + 36, 128, 60, r, 1.5, 0.72);
  yield;
  o.ground(near, 1388, 24, 1.2, 18, turns, green), heap(o, near, 356, y(356) + 10, 84, r(), green);
  tufts(o, near, y, rows, 96, 26, green);
}

const LAND = { haze: 0.84, tint: [0.96, 1.18, 0.78], near: [1.5, 2.1, 0.95], lamps: 0.9, lamp: [1, 0.72, 0.34], sway: 4, smoke: [1, 0.30, 0], night: [0.95, 0.15] } satisfies Partial<Zone['scenes']['open'] & object>;
const OPEN = { ...LAND, make: open, top: 0.55, best: [350], from: 0.62, to: 0.82, say: 'short turf before the forest, and one low house with a golden light' } satisfies Zone['scenes']['open'];

export const oldForest: Zone = {
  id: 'old-forest',
  shapes: SHAPES,
  scenes: {
    open: OPEN,
    // (A handful of rooms, and mountains they are not: the downs next to the forest.)
    heights: { ...OPEN, make: (W, H) => open(W, H, 1), say: 'the downs north of the forest, one behind the other in the mist' },
    water: { ...LAND, make: water, above: (W, H) => [[W - (2100 * H) / 1440, 2 * W]], top: 0.42, best: [340], from: 0.56, to: 0.78, haze: 0.88, tint: [1.12, 1.18, 0.74], near: [1.3, 1.6, 0.75], night: [2.1, 0], bare: 0.8, bareFrom: 0.12, lamps: 0, sway: 5, water: true, say: 'the Withywindle, brown and slow, and an old willow that leans out over it' },
    wood: { grow: wood, like: 'light', seats: 3, best: [380, 384, 372], tint: { far: [0.62, 0.92, 0.56], lit: [0.62, 0.80, 0.54], leaf: [0.42, 0.66, 0.50], glow: [0.55, 1.0, 0.45] }, within: [380, 1090, 260, 260], say: 'great bent trees that lean in over the path; a deep fold with roots in its banks; one that is older than all the others' },
  },
};
