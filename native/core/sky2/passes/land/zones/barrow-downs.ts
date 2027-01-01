// The Barrow-downs: bare round heights, ridge behind ridge, and a white mist that lies in every hollow between them; green mounds over the dead of old kingdoms, doors of three stones
// in them, and standing stones on the tops. No tree but a thorn, no house, no light: grass the wind has bleached, and stillness.

import { type Shape, WALL } from '../draw';
import { grass } from '../places';
import { type Depth, Drawn, type Made, dice } from '../scenes';
import { knoll, rise, rises } from './knoll';
import { little, small } from './small';
import { lea, turf } from './turf';
import type { Zone } from './zone';

const TURF = 32, SMALL = 33, KNOLL = 34, STONE = 35, DOOR = 36, MIST = 37;
const SHAPES: readonly Shape[] = [
  turf(TURF), small(SMALL), knoll(KNOLL),
  // A standing stone: a rough slab set on end, flat, in one tone, its foot in the grass. a: how much narrower it is at its top (part of it), how its top slants, how light it is.
  { kind: STONE, name: 'stone', glsl: `
  vec3 stone() {
    float y = q.y / vBox.w, side = step(0.0, q.x) * 0.5, W = vBox.z, w = W * (0.96 - vA.x * y + 0.10 * (1.0 - y) * (1.0 - y) + 0.20 * (noise(vec2(y * 0.16, vHow.y + side)).r - 0.5) + 0.07 * (noise(vec2(y * 0.9, vHow.y + side)).g - 0.5));
    float k = q.x / W, top = vBox.w * (0.95 - 0.07 * k * k + vA.y * k + 0.06 * (noise(vec2(k * 0.20, vHow.y + 0.3)).g - 0.5)), d = min(w - abs(q.x), top - q.y), r = W * 0.35; vec2 c = vec2(w - abs(q.x), top - q.y);
    if (c.x < r && c.y < r) d = r - length(vec2(r) - c);
    float foot = smoothstep(-0.01, 0.07, y - 0.05 * noise(vec2(q.x / W * 0.5, vHow.y)).r); float cap = smoothstep(vBox.w * (0.05 + 0.05 * noise(vec2(k * 0.5, vHow.y)).r), 0.0, top - q.y); // (Snow lies on its top alone: what is under 0.12 carries none.)
    return vec3(cov(d) * foot, vA.z * (0.86 + 0.28 * noise(vec2(k * 0.10 + vHow.y, y * 0.16)).r) + 0.22 * cap, 0.0);
  }` },
  // The way into a barrow: two stones and one across, and the dark between them. a: half the opening, a stone's width, px; how light they are.
  { kind: DOOR, name: 'door', glsl: `
  vec3 door() {
    float n = noise(vec2(q.y / vBox.w * 0.25, vHow.y + step(0.0, q.x) * 0.5)).r - 0.5, x = abs(q.x), H = vBox.w, lie = H * 0.76 + q.x * 0.03, post = min(vA.y * (0.5 + 0.35 * n) - abs(x - vA.x - vA.y * 0.5 + (1.0 - q.y / H) * vA.y * -0.10), lie + 1.0 - q.y);
    float over = min(min(q.y - lie, H * (0.98 + 0.05 * n) + q.x * 0.02 - q.y), vA.x + vA.y * 1.55 - x - abs(q.y - H * 0.87) * 0.25), hole = min(vA.x + vA.y * 0.3 - x, lie + 1.0 - q.y), s = max(post, over);
    float tone = mix(0.0, vA.z * (0.84 + 0.32 * noise(q / H * 0.22 + vHow.y).r), cov(s)); // The turf sinks in a little about them: so old stone is told from it, also under snow.
    float all = max(cov(s), cov(hole)), rim = 0.40 * smoothstep(-0.055 * H, 0.0, max(s, hole)); return vec3(max(all, rim) * smoothstep(-0.01, 0.10, q.y / H), tone * all, 0.0);
  }` },
  // Mist that lies in a hollow: nothing but air, thickest low down, with no edge anywhere. a: how thick.
  { kind: MIST, name: 'mist', glsl: `
  vec3 mist() {
    float k = q.x / vBox.z, y = q.y / vBox.w, n = noise(vec2(q.x / uSize.y * 0.22 + vHow.y, y * 0.12)).r, top = 0.62 + 0.75 * (n - 0.5);
    return vec3(vA.x * smoothstep(top + 0.30, top - 0.42, y) * smoothstep(1.0, 0.45, abs(k)) * smoothstep(0.0, 0.28, y), 0.0, 0.0);
  }` },
];

const mist = (o: Drawn, X: number, y: number, half: number, tall: number, much: number, seed: number): void =>
  void o.put({ base: y, rise: 0, air: 0.93, low: 0.97, pool: 10, soft: 1, phase: [0, 0, 0] }, X, y, { kind: MIST, half, tall, seed, a: [much, 0, 0, 0] });
/** `slim`: its width, part of its height. */
const stone = (o: Drawn, d: Depth, X: number, y: number, tall: number, seed: number, slim = 0.34, lean = 0): void =>
  void o.put(d, X, y, { kind: STONE, half: tall * slim * 0.5, tall, seed, a: [0.10 + 0.16 * ((seed * 7.7) % 1), (((seed * 5.3) % 1) - 0.5) * 0.22, 0.15, 0], more: [lean, 0, 0, 0] });
const thorn = (o: Drawn, d: Depth, X: number, y: number, tall: number, seed: number): void =>
  little(o, d, SMALL, X, y, tall, seed, { wide: 0.62, lean: -0.18, light: 0.18 });
/** A barrow: a long green mound, and in its side (or not) the door. */
function barrow(o: Drawn, d: Depth, X: number, y: number, half: number, tall: number, seed: number, door = 0, at = 0): void {
  rise(o, d, KNOLL, X, y, half, tall, seed, { round: 1.75, light: 0.44, foot: tall * 0.16 });
  if (door) o.put({ ...d, air: Math.max(0.03, d.air - 0.04), soft: 1.5 }, X + at, y - tall * 0.02, { kind: DOOR, half: door * 1.02, tall: door * 1.18, seed, a: [door * 0.34 * o.u, door * 0.26 * o.u, 0.56, 0] });
}
/** The heights far off, each paler, and the mist between them. */
function ridges(o: Drawn, turn: number, high: number): void {
  for (const [i, air] of [0.82, 0.70, 0.58, 0.46].entries()) {
    const d: Depth = { base: 1140 + 46 * i, rise: high * (1 - 0.10 * i), waves: 0.85 + 0.12 * i, air, low: 0.94, pool: 170, soft: 2.6 - 0.45 * i, phase: [1.1 + turn + 2.1 * i, 0.4 + turn * 1.7 + 1.3 * i, 2.0 + 0.9 * i] };
    if (i) lea(o, d, TURF, 0.40); else o.hill(d);
    if (i) mist(o, o.wide * (0.16 + 0.14 * i), 1226 + 44 * i, o.wide * 0.55, 74 + 8 * i, 0.55, 0.2 * i + turn * 0.13);
  }
}

/** 0: a ring of standing stones on its hill; 1: a flat top like a saucer, and one tall stone in it; 2: the low way between two hills, and a barrow's door above it. */
function heights(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H);
  ridges(o, seat * 1.9, 120);
  const c: Depth = { base: 1400, rise: 0, air: 0.13, low: 0.66, pool: 150, soft: 0.95, phase: [0, 0, 0] };
  if (seat === 0) {
    const [mid, y, half, tall, round] = [350, 1420, 660, 192, 1.25], top = (X: number): number => y - rises(X, mid, half, tall * 1.02, round);
    // The ring as one sees it from below: those behind smaller, paler, a little lower on the far side.
    const spots = [[-124, 62], [-70, 70], [-6, 58], [66, 72], [118, 60]] as const, front = [[-156, 84], [-92, 104], [-14, 88], [92, 110], [160, 80]] as const;
    spots.forEach(([dx, high], i) => stone(o, { ...c, air: 0.30, low: 0.34 }, mid + dx, top(mid + dx) + 10, high, 0.17 + i * 0.19, 0.36, (i % 2 ? 1 : -1) * 0.05));
    rise(o, c, KNOLL, mid, y, half, tall, 0.31, { round, light: 0.44, foot: 10 });
    front.forEach(([dx, high], i) => stone(o, { ...c, air: 0.11, low: 0.13 }, mid + dx, top(mid + dx) + 13 + (i === 2 ? 5 : 0), high, 0.11 + i * 0.23, 0.38, [0.09, -0.04, 0.02, 0.05, -0.12][i]));
    barrow(o, { ...c, air: 0.22, low: 0.5 }, 1230, 1412, 330, 84, 0.72);
  } else if (seat === 1) {
    rise(o, { ...c, air: 0.22, low: 0.70 }, KNOLL, 1180, 1420, 520, 128, 0.52, { round: 1.6, light: 0.42 });
    // (Broad and flat, a green rim about it.)
    const top = (X: number): number => 1420 - rises(X, 330, 740, 160 * 1.02, 0.62);
    rise(o, c, KNOLL, 330, 1420, 740, 160, 0.44, { round: 0.62, light: 0.44, foot: 10 });
    stone(o, { ...c, air: 0.09, low: 0.10 }, 362, top(362) + 14, 176, 0.41, 0.36, -0.05);
  } else {
    // Two slopes that come down to each other, and the mist between them.
    rise(o, { ...c, air: 0.24, low: 0.78 }, KNOLL, 860, 1412, 620, 196, 0.21, { round: 1.7, light: 0.42, foot: 40 });
    mist(o, 470, 1400, 460, 90, 0.75, 0.37);
    const [mid, y, half, tall, round] = [60, 1424, 760, 224, 1.6], top = (X: number): number => y - rises(X, mid, half, tall * 1.02, round);
    rise(o, { ...c, air: 0.14, low: 0.40 }, KNOLL, mid, y, half, tall, 0.66, { round, light: 0.44, foot: 10 });
    barrow(o, { ...c, air: 0.10, low: 0.14 }, 300, top(300) + 84, 250, 108, 0.35, 74, 0);
    stone(o, { ...c, air: 0.10, low: 0.14 }, 470, top(470) + 34, 80, 0.29, 0.36, 0.07);
    lea(o, { base: 1384, rise: 12, waves: 0.8, air: 0.09, low: 0.20, pool: 80, soft: 0.9, phase: [1.0, 0.8, 0.3] }, TURF, 0.40);
  }
  lea(o, { base: 1420, rise: 18, waves: 1.0, air: 0.04, low: 0.12, pool: 90, soft: 0.8, phase: [0.4 + seat, 2.8, 1.1], rough: 8 }, TURF, 0.26);
  grass(o, 1011 + seat, 58, (X) => 0.5 + 0.45 * Math.sin(X * 0.0049 + seat));
  return { things: o.things };
}

/** 0: the field of barrows in its mist; 1: grass and low downs, a thorn, a leaning stone where an old wall ends. */
function open(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H);
  ridges(o, 0.8 + seat * 2.3, 62);
  const r = dice(1021 + seat);
  if (seat === 0) {
    const b: Depth = { base: 1300, rise: 10, waves: 0.8, air: 0.26, low: 0.62, pool: 90, soft: 1.1, phase: [1.4, 0.6, 2.0] };
    lea(o, b, TURF, 0.40);
    for (const [X, half, tall] of [[70, 130, 40], [566, 170, 52], [850, 110, 34], [1110, 190, 50], [1540, 150, 42]] as const) barrow(o, { ...b, air: 0.28, low: 0.44 }, X, 1306 + 8 * r(), half, tall, r());
    mist(o, 760, 1326, 900, 62, 0.6, 0.61);
    const c: Depth = { base: 1352, rise: 14, waves: 0.8, air: 0.13, low: 0.28, pool: 90, soft: 0.95, phase: [3.4, 1.0, 0.3] };
    lea(o, c, TURF, 0.42);
    barrow(o, { ...c, air: 0.12, low: 0.20 }, 336, 1394, 330, 134, 0.27, 84, 14);
    barrow(o, { ...c, air: 0.13, low: 0.22 }, 1000, 1390, 260, 78, 0.58);
    stone(o, { ...c, air: 0.10 }, 640, 1380, 92, 0.41, 0.38, -0.10);
  } else {
    const b: Depth = { base: 1290, rise: 34, waves: 0.8, air: 0.26, low: 0.62, pool: 90, soft: 1.1, phase: [2.4, 1.6, 0.9] };
    lea(o, b, TURF, 0.42);
    mist(o, 500, 1330, 800, 56, 0.5, 0.18);
    const c: Depth = { base: 1362, rise: 36, waves: 0.8, air: 0.12, low: 0.30, pool: 90, soft: 0.9, phase: [4.6, 1.0, 0.3], rough: 5 }, y = (X: number): number => o.ground(c, X) / o.u;
    lea(o, c, TURF, 0.46);
    for (let X = 452; X < 1500; X += 12) { const k = Math.min(1, (X - 440) / 90) * (0.2 + 1.0 * Math.abs(Math.sin(X * 0.0052 + 0.4))); if (k > 0.2) o.put({ ...c, air: 0.09, low: 0.20 }, X, y(X) + 3, { kind: WALL, half: 6.6, tall: 4 + 24 * k, seed: 0.5, a: [-X * o.u, 0, 0, 0], b: [0, 0, 0, o.u] }); }
    stone(o, { ...c, air: 0.09, low: 0.14 }, 372, y(372) + 10, 148, 0.83, 0.33, 0.10);
    thorn(o, { ...c, air: 0.10, low: 0.18 }, 232, y(232) + 7, 112, 0.61), thorn(o, { ...c, air: 0.10, low: 0.18 }, 1010, y(1010) + 7, 128, 0.37);
  }
  lea(o, { base: 1420, rise: 18, waves: 1, air: 0.04, low: 0.10, pool: 80, soft: 0.8, phase: [2.0 + seat, 3.0, 4.4] }, TURF, 0.26);
  grass(o, 1031 + seat, 66, (X) => 0.55 + 0.45 * Math.sin(X * 0.0051 + 2 * seat));
  return { things: o.things };
}

const LAND = { haze: 0.86, tint: [1.20, 1.32, 1.20], near: [1.75, 1.95, 1.30], sway: 5, night: [1.05, 0.30] } satisfies Partial<Zone['scenes']['open'] & object>;

export const barrowDowns: Zone = {
  id: 'barrow-downs',
  shapes: SHAPES,
  scenes: {
    heights: { ...LAND, make: heights, top: 0.55, seats: 3, best: [350, 362, 330], from: 0.58, to: 0.81, say: 'ridge behind ridge with mist between; a ring of stones, one tall stone, or a barrow in the side of its hill' },
    open: { ...LAND, make: open, seats: 2, best: [336, 340], from: 0.61, to: 0.81, say: 'the field of barrows in its mist, or grass with a leaning stone where a wall ends' },
  },
};
