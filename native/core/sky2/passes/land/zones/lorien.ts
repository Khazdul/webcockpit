// Lothlórien: tall silver trunks, gold over them and gold under them, and high up platforms with pale lamps. Light and still: nothing here is old in
// the way of other woods. Caras Galadhon is a green hill of the greatest trees behind its wall, with a white bridge; the Silverlode runs under boughs that meet.

import { sst } from '../../../../../../src/weather/worker/env';
import { type Shape, WATER } from '../draw';
import { type Grown, LEAVES, type Off, STONE } from '../grown';
import { grass } from '../places';
import { type Depth, Drawn, type Made, SHORE, dice } from '../scenes';
import { heap, tufts } from '../woods';
import { leafed } from './leafed';
import { lea, turf } from './turf';
import type { WoodScene, Zone } from './zone';

const MALLORN = 32, SPAN = 33, SWAN = 34, HEDGE = 35, SWELL = 36, TURF = 37;
/** Whose crowns stand up out of the haze by day, so far from the right edge, px of 1440. */
const over = (X: number) => (W: number, H: number): [number, number][] => [[W - (X * H) / 1440, 2 * W]];
const SHAPES: readonly Shape[] = [
  turf(TURF),
  leafed(MALLORN),
  // A slender white bridge in one bow. a: how high it rises, how thick it is, px.
  { kind: SPAN, name: 'span', glsl: `
  vec3 span() {
    float k = q.x / vBox.z, way = vA.x * (1.0 - k * k), d = min(vA.y * (1.0 + 1.6 * k * k) * 0.5 - abs(q.y - way), (1.0 - abs(k)) * vBox.z), rail = min(0.75 - abs(q.y - way - vBox.w * 0.30), (1.0 - abs(k)) * vBox.z);
    float n = fract(k * 9.0) - 0.5, post = min(0.75 - abs(n) * vBox.z / 9.0, min(q.y - way, way + vBox.w * 0.30 - q.y)); float g = k * 1.5, arch = 0.0;
    vec2 f = vec2(abs(k) * vBox.z - vBox.z * 0.93, q.y - way - vBox.w * 0.44); float l = length(f) / max(vBox.w * 0.050, 1.3);
    return vec3(max(cov(d), max(cov(rail), cov(post)) * 0.9), 1.0 - 0.10 * smoothstep(way, way - vA.y, q.y), 0.9 * smoothstep(1.3, 0.4, l) + 0.15 * exp(-l * l / 18.0));
  }` },
  // A grey boat whose prow is a swan's neck; it looks to the left.
  { kind: SWAN, name: 'swan', glsl: `
  vec3 swan() {
    float k = q.x / vBox.z, y = q.y / vBox.w, top = 0.22 + 0.10 * k * k + 0.30 * smoothstep(0.72, 1.0, k), foot = 0.20 * pow(abs(k), 4.0), hull = min(top - y, y - foot) * vBox.w; hull = min(hull, (0.98 - abs(k)) * vBox.z);
    vec2 p = vec2(q.x + vBox.z * 0.86, q.y) / vBox.w; float bow = p.y * p.y * 0.0, x = p.x + 0.16 * sin(p.y * 4.6) - 0.02, neck = min(0.075 * (1.2 - p.y * 0.6) - abs(x), min(p.y - 0.12, 0.86 - p.y));
    float head = 0.095 - length((p - vec2(0.10, 0.88)) * vec2(0.8, 1.0)), bill = min(0.035 - abs(p.y - 0.85 - (p.x + 0.10) * 0.25), min(-p.x + 0.04, p.x + 0.19)), d = max(hull, max(neck, max(head, bill)) * vBox.w);
    return vec3(cov(d), 0.92 + 0.08 * smoothstep(3.0, 0.0, (top - y) * vBox.w), 0.0);
  }` },
  // A green rise by itself. a: how flat its top is (2: round).
  { kind: SWELL, name: 'swell', glsl: `
  vec3 swell() {
    float k = abs(q.x / vBox.z), top = vBox.w * exp(-pow(k * 1.9, vA.x)) * (1.0 + 0.10 * (noise(vec2(q.x / uSize.y * 0.9, 0.2)).r - 0.5)), d = top - q.y; return vec3(cov(d * 0.8) * smoothstep(1.0, 0.9, k), 0.30 + 0.30 * smoothstep(9.0, 0.0, d) + 0.30 * noise(q / uSize.y * 2.1).r, 0.0);
  }` },
  // The green wall of the city: a high even hedge on its bank, lamps along its top. a: how far between two, px; where its middle is along all of it.
  { kind: HEDGE, name: 'hedge', glsl: `
  vec3 hedge() {
    float x = q.x + vA.y, top = vBox.w * (0.86 + 0.16 * (noise(vec2(x / uSize.y * 0.9, 0.3)).r - 0.5) + 0.07 * (noise(vec2(x / uSize.y * 4.0, 0.7)).g - 0.5)), d = min(top - q.y, vBox.z - abs(q.x));
    float n = noise(q / uSize.y * 3.4 + 0.2).r, i = floor(x / vA.x), h = hash(vec2(i, 5.0)); vec2 f = vec2(x - (i + 0.3 + 0.4 * h) * vA.x, q.y - top * 1.03); float l = length(f) / max(vBox.w * 0.030, 1.1);
    return vec3(cov(d), 0.16 + 0.42 * n * (q.y / vBox.w) + 0.35 * smoothstep(6.0, 0.0, d), step(0.35, h) * (0.9 * smoothstep(1.3, 0.4, l) + 0.15 * exp(-l * l / 18.0)));
  }` },
];

type Tree = { lamps?: number; flet?: number; w?: number; from?: number; wide?: number; mirror?: boolean };
function mallorn(o: Drawn, d: Depth, X: number, tall: number, seed: number, { lamps = 0, flet = 0, w = 0.019, from = 0.46, wide = 0.30, mirror = false }: Tree = {}, y = o.ground(d, X) / o.u + tall * 0.02): void {
  const t = { kind: MALLORN, half: tall * wide, tall, seed, a: [lamps, Math.max(0.8, tall * w * o.u), flet, from] as [number, number, number, number], b: [0, 1, 1, 0.72] as [number, number, number, number] };
  if (mirror) o.put(d, X, y, { ...t, mirror: true, soft: Math.max(1.5, d.soft * 2.2) * o.u });
  o.put(d, X, y, t);
}
/** Some of them along the ground, as `scenes.ts`' trees. */
function mellyrn(o: Drawn, d: Depth, seed: number, step: number, tall: number, thick: (X: number) => number, more: Tree = {}, to = o.wide * 0.9): void {
  const r = dice(seed);
  for (let X = -step; X < to; X += step * (0.55 + 0.9 * r())) {
    const [a, b, c, e] = [r(), r(), r(), r()];
    if (a > thick(X)) continue;
    mallorn(o, d, X, tall * (0.72 + 0.5 * b), e, { from: 0.34 + 0.16 * c, wide: 0.26 + 0.10 * e, ...more, lamps: more.lamps && a < 0.4 ? more.lamps : 0 });
  }
}

/** Caras Galadhon, on its hill behind the fosse. 0: from the south, by the bridge; 1: nearer, the wall and the high trees over it. */
function town(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o;
  o.hill({ base: 1150, rise: 30, waves: 0.7, air: 0.74, low: 0.95, pool: 90, soft: 2.6, phase: [1.4, 0.2, 2.0] });
  mellyrn(o, { base: 1160, rise: 26, waves: 0.8, air: 0.70, low: 0.95, pool: 90, soft: 2.0, phase: [0.4, 1.9, 0.7] }, 601, 34, 120, () => 0.9, { from: 0.30 });
  // The hill: highest where one looks.
  const mid = seat ? 420 : 350, city: Depth = { base: 1236, rise: 22, waves: 0.8, air: 0.38, low: 0.80, pool: 80, soft: 1.3, phase: [2.2, 0.6, 1.1] };
  const up = (X: number): number => (seat ? 90 : 120) * Math.exp(-(((X - mid) / 330) ** 2));
  const r = dice(611 + seat);
  for (const [k, air] of [[0.62, 0.52], [0.30, 0.42], [0, 0.32]] as const) {
    const d = { ...city, air, low: 0.74 + 0.2 * k };
    o.put(d, mid, 1310, { kind: SWELL, half: 620, tall: (seat ? 130 : 160) * (0.45 + 0.55 * k) + 40, seed: 0, a: [2, 0, 0, 0] });
    for (let X = mid - 460; X < mid + 470; X += 58 * (0.7 + 0.7 * r())) {
      const near = Math.exp(-(((X - mid) / 300) ** 2)), tall = (120 + 170 * near) * (0.75 + 0.45 * r()) * (seat ? 1.12 : 1);
      mallorn(o, d, X, tall, r(), { lamps: 2 + Math.round(5 * near * r()), flet: r() < 0.55 * near ? 0.9 : 0, from: 0.36 + 0.12 * r(), w: 0.022 }, 1246 - up(X) * (0.35 + 0.65 * k) + 6 * r());
    }
  }
  // The greatest of them, where the lord and the lady live.
  mallorn(o, { ...city, air: 0.22, low: 0.60 }, mid - 20, seat ? 470 : 400, 0.37, { lamps: 9, flet: 1.1, from: 0.40, wide: 0.27, w: 0.026 }, 1250);
  const wall: Depth = { base: 1262, rise: 10, waves: 0.8, air: 0.22, low: 0.50, pool: 70, soft: 1.1, phase: [2.2, 0.6, 1.1] };
  o.put(wall, o.wide / 2, 1312, { kind: HEDGE, half: o.wide / 2 + 20, tall: seat ? 92 : 66, seed: 0.3, a: [92 * u, 0, 0, 0] });
  const near: Depth = { base: 1352, rise: 26, waves: 0.9, air: 0.10, low: 0.24, pool: 80, soft: 0.9, phase: [0.3, 1.2, 2.6] };
  if (!seat) o.put({ ...near, air: 0.16, low: 0.26 }, 352, 1358, { kind: SPAN, half: 124, tall: 62, seed: 0, a: [34 * u, 8 * u, 0, 0] });
  lea(o, near, TURF, 0.42);
  if (seat) mallorn(o, { ...near, air: 0.08, low: 0.14 }, 812, 760, 0.71, { lamps: 3, from: 0.40, w: 0.020 });
  mallorn(o, { ...near, air: 0.08, low: 0.14 }, seat ? 1450 : 760, 640, 0.52, { lamps: 2, from: 0.38 });
  lea(o, { base: 1420, rise: 18, waves: 1, air: 0.04, low: 0.10, pool: 80, soft: 0.8, phase: [1.0, 2.0, 3.0] }, TURF, 0.28);
  grass(o, 617 + seat, 34, (X) => 0.4 + 0.4 * Math.sin(X * 0.006));
  return { things: o.things };
}

/** 0: Cerin Amroth, a green mound with two rings of trees; 1: the grass outside, and the edge of the Golden Wood that rises from it. */
function open(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H);
  if (seat === 0) {
    mellyrn(o, { base: 1176, rise: 30, waves: 0.8, air: 0.64, low: 0.95, pool: 90, soft: 1.9, phase: [1.4, 1.9, 0.7] }, 621, 30, 170, () => 0.95, { from: 0.28 });
    const mound: Depth = { base: 1270, rise: 40, waves: 0.8, air: 0.34, low: 0.62, pool: 90, soft: 1.2, phase: [2.4, 0.3, 1.0] };
    lea(o, mound, TURF, 0.40);
    const top = (X: number): number => 1268 - 74 * Math.exp(-(((X - 340) / 210) ** 2));
    o.put(mound, 340, 1310, { kind: SWELL, half: 400, tall: 116, seed: 0, a: [2, 0, 0, 0] });
    const r = dice(627);
    for (const [ring, air, tall] of [[210, 0.40, 150], [120, 0.30, 190]] as const) for (let i = 0; i < 9; i++) {
      const X = 340 + ring * Math.cos((i / 8) * Math.PI) + 12 * (r() - 0.5);
      mallorn(o, { ...mound, air, low: air + 0.12 }, X, tall * (0.85 + 0.3 * r()), r(), { from: 0.36, lamps: i % 3 ? 0 : 1 }, top(X) + 6);
    }
    mallorn(o, { ...mound, air: 0.20, low: 0.30 }, 338, 330, 0.29, { lamps: 5, flet: 1.1, from: 0.38, w: 0.022 }, top(338) + 8);
  } else {
    o.hill({ base: 1170, rise: 40, waves: 0.7, air: 0.72, low: 0.95, pool: 90, soft: 2.6, phase: [2.4, 1.2, 0.2] });
    const edge = (X: number): number => sst(1500, 560, X);
    for (const [air, tall, seed, step] of [[0.52, 210, 631, 30], [0.36, 270, 633, 42], [0.22, 330, 635, 64]] as const) {
      const d: Depth = { base: 1250 + (0.52 - air) * 120, rise: 26, waves: 0.8, air, low: 0.70 * air + 0.40, pool: 80, soft: 0.9 + air, phase: [1.0, 2.4, 0.6] };
      lea(o, d, TURF, 0.42);
      mellyrn(o, d, seed, step, tall, edge, { lamps: 2, from: 0.30 });
    }
  }
  const c: Depth = { base: 1352, rise: 34, waves: 0.9, air: 0.12, low: 0.30, pool: 90, soft: 0.9, phase: [3.2 + seat, 1.0, 2.2], rough: 4 };
  lea(o, c, TURF, 0.50);
  if (seat) mallorn(o, { ...c, air: 0.08, low: 0.16 }, 930, 520, 0.83, { from: 0.34, wide: 0.36 });
  lea(o, { base: 1420, rise: 18, waves: 1, air: 0.04, low: 0.10, pool: 80, soft: 0.8, phase: [2.0, 3.0, 4.4] }, TURF, 0.30);
  grass(o, 637 + seat, seat ? 74 : 40, (X) => 0.55 + 0.45 * Math.sin(X * 0.0051));
  return { things: o.things };
}

/** 0: the Silverlode under boughs that meet, a white bridge; 1: the Anduin, gold on its bank, a swan's boat. */
function water(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o, at = SHORE * 1440;
  o.hill({ base: at - 30, rise: 60, waves: 0.8, air: 0.72, low: 0.95, pool: 80, soft: 2.6, phase: [1.8 + seat, 1.2, 0.9] });
  const shore: Depth = { base: at - 4, rise: 6, air: 0.52, low: 0.92, pool: 40, soft: 1.5, phase: [2.0, 0.4 + seat, 3.1] };
  o.hill({ ...shore, air: 0.84, low: 0.95, rough: 8 });
  o.things.push({ kind: WATER, x: W / 2, y: H, half: W / 2 + 20, tall: H * (1 - SHORE), seed: 0, soft: 1.6, air: 0.96, low: 0.12, foot: H, pool: 1 });
  mellyrn(o, shore, 641 + seat, 24, seat ? 130 : 190, (X) => (seat ? 0.55 + 0.4 * Math.sin(X * 0.005) : 0.9), { from: 0.26, mirror: true });
  const bank: Depth = { base: at + 16, rise: 16, air: 0.20, low: 0.36, pool: 50, soft: 1.0, phase: [0.9, 1.4, 0.2], ends: seat ? 640 : 300 };
  if (!seat) {
    for (const mirror of [true, false]) o.put({ ...bank, air: 0.18, low: 0.24 }, 408, at + 12, { kind: SPAN, half: 178, tall: 84, seed: 0, a: [54 * u, 9 * u, 0, 0], mirror });
    // Its other end stands on the other bank.
    const other: Depth = { ...bank, ends: 0 };
    for (const mirror of [true, false]) o.put({ ...other, air: 0.24 }, 1230, at + 14, { kind: SWELL, half: 1300, tall: 24, seed: 0, a: [14, 0, 0, 0], mirror });
    mellyrn(o, { ...other, rise: 0, base: at + 8, air: 0.24 }, 645, 74, 360, (X) => sst(560, 660, X) * 0.85, { mirror: true, lamps: 2, from: 0.30, wide: 0.34 }, 1700);
  }
  o.hill(bank, true), o.hill(bank);
  mellyrn(o, bank, 647 + seat, seat ? 56 : 62, seat ? 250 : 420, (X) => (X < (seat ? 480 : 250) ? 0.95 : 0), { mirror: true, lamps: 3, from: 0.30, wide: 0.33 }, 600);
  if (seat) for (const mirror of [true, false]) o.put({ ...bank, air: 0.10, low: 0.14 }, 470, at + 86, { kind: SWAN, half: 58, tall: 56, seed: 0.4, mirror });
  // (Lamps and the water are told apart by the far shore.)
  for (const t of o.things) if (t.mirror) t.mirror = 'below';
  return { things: o.things };
}

/** One of them that one stands under: only its trunk, straight and pale, and its lowest boughs with the gold on them. */
function trunk(o: Grown, f: Off, X: number, y: number, w: number, r: () => number, rich: number): (t: number) => [number, number, number] {
  for (let i = 0; i < 4 && rich >= 1; i++) {
    const side = i % 2 ? 1 : -1;
    o.bough(f, X - side * w * 0.95, y - 12 - w * (1.2 - 0.2 * i), side * w * (1.8 + 1.4 * r()), w * (0.95 + 0.4 * r()), w * 0.34, w * 0.06, side * w * 0.25, w * 0.08, r(), 0.9);
  }
  const at = o.trunk(f, X, y, y + 60, w, w * 0.22, w * 0.80, 1, (r() - 0.5) * 34, r), n = Math.round(rich * 7);
  o.behind(1, () => {
    for (let i = 0; i < n; i++) {
      const t = 0.60 + 0.38 * ((i + r()) / n), side = i % 2 ? 1 : -1, [x, yy, ww] = at(t), long = (120 + w * 7) * (0.6 + 0.7 * r());
      // (Out, and up at the end.)
      const end = o.bough(f, x, yy, side * long, -long * (0.10 + 0.25 * r()), ww * 0.26, 0.6, -side * long * 0.10, long * 0.02, r(), 0.9);
      for (let k = 0.35; k < 1.05; k += 0.16) {
        const [bx, by] = end(Math.min(1, k)), s = (34 + w * 1.7) * (0.7 + 0.6 * r());
        o.put(f, LEAVES, bx, by - s * 0.10, s * 1.35, s * 0.62, r(), [(3.4 + w * 0.10) * o.u, 0.95]);
      }
    }
  });
  return at;
}
/** Boughs of trees that one does not see: gold over all of it. */
function roof(o: Grown, f: Off, r: () => number, low: number, step: number, size: number): void {
  for (let X = -20; X < o.wide * 0.74; X += step * (0.6 + 0.8 * r())) o.put(f, LEAVES, X, low * r() * r() - 10, size * (0.8 + 0.7 * r()), size * (0.42 + 0.3 * r()), r(), [(3.0 + size * 0.022) * o.u, 0.9]);
}
/** A platform about a trunk, `wide` px, its rail, and what carries it; `down`: a ladder of rope so far. */
function flet(o: Grown, f: Off, X: number, y: number, w: number, wide: number, down: number, r: () => number): void {
  for (const side of [-1, 1]) o.bough(f, X - side * w * 0.7, y + wide * 0.24, side * wide * 0.34, -wide * 0.22, 4.4, 3.2, side * 3, 0, r(), 0.7);
  for (let i = 0; i < 7; i++) o.bough(f, X + wide * (0.49 - i * 0.163), y - 2, 0, -36, 1.4, 1.2, 0, 0, r(), 0.95);
  o.bough(f, X + wide * 0.52, y - 36, wide * 1.04, 0, 2.0, 2.0, 1.4, 0, r(), 0.95);
  o.bough(f, X + wide * 0.54, y, wide * 1.08, 0, 5.2, 5.2, 0, 0.5, r(), 0.9);
  if (!down) return;
  const x = X + wide * 0.36;
  for (const k of [-6, 6]) o.bough(f, x + k, y + 4, 2, down, 0.9, 0.9, 5, 0, r(), 0.9);
  for (let d = 16; d < down; d += 19) o.bough(f, x + 6 - 5 * 4 * (d / down) * (1 - d / down) * 0.6, y + 4 + d, 12, 0, 0.9, 0.9, 0, 0, r(), 0.9);
}

/** 0: a platform between the trunks, its ladder let down; 1: the greatest trunk close by, lamps high over it; 2: wide and light, two platforms farther in. */
function* wood(o: Grown, seat: number): Generator<void, void> {
  const row = (f: Off, seed: number, step: number, w: number, rich: number, skip: (X: number) => boolean = () => false): void => {
    const r = dice(seed + seat);
    for (let X = step * 0.2; X < o.wide * 0.72; X += step * (0.5 + r())) if (!skip(X)) trunk(o, f, X, f.foot + 20 * (r() - 0.5), w * (0.75 + 0.5 * r()), r, rich);
  };
  const r = dice(661 + seat * 7);
  roof(o, { air: 0.72, low: 0.9, foot: 1180, pool: 300, soft: 2.0 }, r, 330, 60, 110);
  row({ air: 0.84, low: 1, foot: 1190, pool: 300, soft: 2.3 }, 651, 78, 7, 0);
  yield;
  row({ air: 0.66, low: 0.99, foot: 1240, pool: 300, soft: 1.6 }, 653, 160, 12, 0.4);
  yield;
  const third: Off = { air: 0.40, low: 0.90, foot: 1330, pool: 260, soft: 1.1 };
  row(third, 655, 380, 18, 0.7, (X) => X < 520);
  yield;
  if (seat !== 1) {
    // (By hand, where one looks.)
    const f = { ...third, air: 0.30, low: 0.78 }, at = trunk(o, f, seat ? 440 : 318, 1336, seat ? 20 : 27, r, 0.8), y = seat ? 640 : 700, [x, , w] = at((1336 - y) / 1396);
    flet(o, f, x, y, w, seat ? 150 : 214, seat ? 0 : 560, r);
    if (seat) {
      const g = { ...third, air: 0.46, low: 0.92 }, two = trunk(o, g, 236, 1300, 15, r, 0.6), [x2, , w2] = two((1300 - 760) / 1360);
      flet(o, g, x2, 760, w2, 112, 0, r);
    }
    yield;
  }
  o.ground(third, 1310, 24, 1.0, 10, [2.0 + seat, 0.5, 3.1], 0.92);
  yield;
  const lines: readonly (readonly [Off, number, readonly [number, number, number], readonly (readonly [number, number])[]])[] = [
    [{ air: 0.15, low: 0.46, foot: 1400, pool: 170, soft: 0.8 }, 1360, [3.4 + seat, 1.0, 5.2], seat === 1 ? [[900, 24], [118, 20]] : [[1240, 24], [760, 21], [60, 22]]],
    [{ air: 0.04, low: 0.20, foot: 1440, pool: 160, soft: 0.75 }, 1400, [0.6 + seat, 2.9, 1.7], seat === 1 ? [[352, 58], [1390, 30]] : seat ? [[980, 36]] : [[1010, 38], [540, 27]]],
  ];
  for (const [f, base, turns, stems] of lines) {
    const y = o.line(base, 22, 1.2, turns);
    for (const [X, w] of stems) {
      trunk(o, f, X, y(X) + 30, w, r, 1);
      yield;
    }
    o.ground(f, base, 22, 1.2, 12, turns, 0.95);
    for (const [X, w] of stems) heap(o, f, X, y(X) + 4, w * 1.2, r(), 0.95);
    tufts(o, f, y, r, 120, 18, 0.95);
    yield;
  }
  roof(o, { air: 0.10, low: 0.1, foot: 1180, pool: 300, soft: 0.8 }, r, 230, 120, 170);
}
/** The road through the wood: a line of white stones on either side of it, and the trunks beside them, away to a light place. */
function* road(o: Grown): Generator<void, void> {
  const r = dice(701), mid = 372;
  roof(o, { air: 0.72, low: 0.9, foot: 1180, pool: 300, soft: 2.0 }, r, 360, 60, 110);
  for (let X = 10; X < o.wide * 0.72; X += 74 * (0.5 + r())) if (Math.abs(X - mid) > 46) trunk(o, { air: 0.84, low: 1, foot: 1190, pool: 300, soft: 2.2 }, X, 1192, 6 + 4 * r(), r, 0);
  yield;
  // The road winds, and what stands by it stands as it grew: here three together, there none for a while; thick and thin.
  // How near, and at each [how far from the road's middle (1: its edge; under 0: right), how thick].
  const by: readonly (readonly [number, readonly (readonly [number, number])[]])[] = [
    [0.13, [[1.5, 1.2], [-2.9, 0.9]]], [0.17, [[-1.3, 0.8], [3.6, 1.1]]], [0.22, [[2.2, 0.7]]], [0.28, [[1.2, 1.25], [-2.3, 1.1], [-3.0, 0.6]]], [0.37, [[2.9, 0.95]]],
    [0.47, [[-1.35, 0.75]]], [0.60, [[1.75, 0.8], [3.3, 1.2]]], [0.78, [[-1.15, 1.1]]], [1.0, [[1.15, 1.05], [4.0, 0.9]]],
  ];
  for (const [i, [k, stand]] of by.entries()) {
    const y = 1176 + 224 * k, half = 250 * k + 14, bend = 92 * Math.sin(k * 4.4 + 0.3) * (0.35 + 0.65 * k), f: Off = { air: Math.max(0.05, 0.78 - 0.76 * k ** 0.55), low: Math.max(0.16, 1.02 - 0.85 * k), foot: y + 30 * k, pool: 60 + 180 * k, soft: 0.75 + 1.4 * (1 - Math.min(1, k)) };
    const at = stand.map(([off, w]) => ({ X: mid + bend + off * half, y: y + (4 + 22 * r()) * k, w: 34 * k * w }));
    for (const t of at) trunk(o, f, t.X, t.y, t.w, r, k > 0.25 ? 0.9 : 0);
    // (Soft, and never two alike: it is one ground, not steps.)
    o.ground({ ...f, soft: 6 }, y + 4 * k, 26 * k, 1.8, 6 * k, [1 + i * 1.7, 0.5 + i, 2.0], 0.92);
    for (const t of at) heap(o, f, t.X, t.y - 4 * k, 40 * k, r(), 0.95);
    for (const side of [-1, 1]) for (const at of [6, 34]) if (r() < 0.8) o.put(f, STONE, mid + bend + side * half * (0.60 + 0.12 * r() + 0.004 * at), y + (at + 10 * r()) * k, 15 * k * (0.7 + 0.7 * r()), 9 * k * (0.7 + 0.6 * r()), r());
    yield;
  }
  o.ground({ air: 0.04, low: 0.12, foot: 1440, pool: 90, soft: 0.8 }, 1424, 8, 1, 6, [0, 1, 2], 0.9);
  roof(o, { air: 0.10, low: 0.1, foot: 1180, pool: 300, soft: 0.8 }, r, 220, 120, 170);
}

const LAND = { haze: 0.80, tint: [1.85, 1.42, 0.58], near: [2.9, 2.25, 0.62], sway: 3, pale: [2.1, 2.2, 2.35], lamps: 0.85, lamp: [0.96, 0.95, 0.80], night: [1.0, 0.32], shafts: [0.45, 0.40] } satisfies Partial<Zone['scenes']['open'] & object>;
const TREES = { like: 'light' as const, tint: { far: [1.42, 1.18, 0.62], lit: [1.24, 1.24, 1.30], leaf: [1.55, 1.22, 0.50], glow: [2.5, 1.75, 0.70] }, lamp: [0.94, 0.95, 0.82] } satisfies Partial<WoodScene>;

export const lorien: Zone = {
  id: 'lorien',
  shapes: SHAPES,
  scenes: {
    town: { ...LAND, make: town, above: over(1800), top: 0.40, seats: 2, best: [350, 400], from: 0.52, nightly: 0.48, to: 0.80, say: 'Caras Galadhon: the greatest trees on their hill, lamps all through them, the green wall, a white bridge' },
    open: { ...LAND, make: open, above: over(1100), top: 0.45, seats: 2, best: [340, 330], from: 0.56, to: 0.80, say: 'Cerin Amroth with its rings of trees, or the golden edge of the wood over the grass' },
    water: { ...LAND, make: water, above: over(1700), top: 0.38, seats: 2, best: [400, 400], from: 0.54, to: 0.78, tint: [1.30, 1.16, 0.80], near: [2.7, 2.15, 0.70], water: true, say: 'the Silverlode under golden trees and a white bridge, or the Anduin with a swan boat' },
    wood: {
      ...TREES, grow: wood, seats: 3, best: [318, 352, 380], within: [360, 1080, 300, 250], say: 'silver trunks, gold over and under them, platforms with pale lamps',
      lamps: [[[420, 654, 7], [222, 652, 7], [310, 590, 5], [760, 560, 5]], [[492, 470, 8], [214, 560, 7], [250, 330, 6], [560, 640, 4], [880, 520, 6]], [[512, 598, 6], [368, 600, 6], [288, 726, 4], [186, 726, 4], [960, 480, 7]]],
    },
    road: { ...TREES, grow: road, best: [372], within: [380, 1130, 190, 210], lamps: [[[400, 392, 7], [768, 456, 6], [262, 640, 5], [500, 800, 4]]], say: 'the road between two lines of white stones' },
  },
};
