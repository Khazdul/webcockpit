// The Grey Havens: white towers over the gulf, quays of pale stone, a grey ship that waits with its sails furled; wide calm water, and no far shore to it.

import { REED, type Shape, WATER } from '../draw';
import { grass } from '../places';
import { type Depth, Drawn, type Hearth, type Made, SHORE, dice, house } from '../scenes';
import { boulder } from './ruin';
import { little, small } from './small';
import { lea, turf } from './turf';
import { greyShip, quayside, ship, tower, whiteTower } from './white';
import type { Zone } from './zone';

const TURF = 32, TOWER = 33, SHIP = 34, QUAY = 35, STONE = 36, TREE = 37, VINES = 38, BOLLARD = 39, STRAND = 40, BOAT = 41, RAMPART = 42, BANK = 43;
const SHAPES: readonly Shape[] = [
  turf(TURF), whiteTower(TOWER), greyShip(SHIP), quayside(QUAY), boulder(STONE), small(TREE),
  // A field of vines on a slope: soft rows that come together far off, and go under the grass at its sides, not at a line. a: where they meet (x from its middle, px), how far between two at its foot, px; its tone.
  { kind: VINES, name: 'vines', glsl: `
  vec3 vines() {
    float t = sat(q.y / vBox.w), k = 1.0 - 0.80 * t, x = (q.x - vA.x * t) / k / vA.y, n = floor(x), f = abs(fract(x) - 0.5) * 2.0, leaf = noise(vec2(q.x, q.y * 1.6) / uSize.y * 5.0).r - 0.5;
    float row = smoothstep(0.10, 0.62, 1.0 - f + leaf * 0.9 * k), wide = noise(vec2(q.x / uSize.y * 0.9, 0.6)).g - 0.5, edge = smoothstep(0.0, 0.62, 1.0 - abs(q.x) / vBox.z + 0.10 * leaf + 0.45 * wide * smoothstep(0.0, 0.2, 1.0 - abs(q.x) / vBox.z) + 0.16 * (noise(q / uSize.y * vec2(3.0, 9.0)).b - 0.5) - 0.10) * smoothstep(1.0, 0.72, t + 0.08 * leaf + 0.30 * wide) * smoothstep(0.0, 0.06, t);
    return vec3(edge * mix(0.35, 0.92, row), vA.z * mix(1.6, 0.85 + 0.2 * hash(vec2(n, 2.0)), row), 0.0);
  }` },
  // A post on the quay, with a rope's turn about it. a: half its width, px; its tone.
  { kind: BOLLARD, name: 'bollard', glsl: `
  vec3 bollard() { float x = abs(q.x), y = q.y / vBox.w, w = vA.x * (0.80 + 0.30 * smoothstep(0.66, 0.86, y) + 0.22 * smoothstep(0.10, 0.0, y)); return vec3(cov(min(w - x, vBox.w - q.y)), vA.y * (1.0 - 0.3 * smoothstep(0.10, 0.02, abs(y - 0.42))), 0.0); }` },
  // The sea far off: flat and silver, with streaks where it is still. a: its tone.
  { kind: STRAND, name: 'strand', glsl: `
  vec3 strand() { float d = vBox.w - q.y, n = noise(vec2(q.x / uSize.y * 0.5, q.y / uSize.y * 26.0)).r - 0.5, near_ = smoothstep(0.0, 0.8, d / vBox.w); return vec3(cov(d) * (0.50 + 0.9 * n * near_), vA.x, 0.0); }` },
  // A boat drawn up on the sand, high at both ends, over on its side a little. a: half its length, px, how far it leans, its tone.
  { kind: BOAT, name: 'boat', glsl: `
  vec3 boat() {
    float S = vA.x, c = cos(vA.y), s = sin(vA.y); vec2 p = mat2(c, -s, s, c) * (q - vec2(0.0, S * 0.10)) / S + vec2(0.0, 0.06); float x = p.x, rim = 0.20 + 0.20 * x * x + 0.24 * pow(abs(x), 6.0), keel = 0.20 * pow(abs(x), 3.0) - 0.02;
    float d = min(min(rim - p.y, p.y - keel) * 0.86, 1.0 - abs(x)) * S, in_ = min(min(rim - 0.018 - p.y, p.y - rim + 0.075 * (1.0 - x * x)) * 0.86, 0.90 - abs(x)) * S, plank = smoothstep(0.012, 0.004, abs(rim - 0.13 - p.y)) * step(abs(x), 0.94);
    return vec3(cov(d), vA.z * (1.0 - 0.55 * cov(in_) - 0.12 * plank), 0.0);
  }` },
  // The city's wall: smooth, with battlements; its left end goes down into the water in steps. a: its tone, how wide a tooth is, px.
  { kind: RAMPART, name: 'rampart', glsl: `
  vec3 rampart() {
    float x = q.x + vBox.z, t = vA.y, f = abs(fract(x / t / 2.0) - 0.5) * 2.0 * t, top = vBox.w * 0.86, tooth = min(f - t * 0.42, vBox.w - q.y), d = max(top - q.y, tooth), lip = smoothstep(1.2, -0.2, abs(top - t * 0.55 - q.y) - 1.0);
    return vec3(cov(min(d, x)), vA.x * (1.0 - 0.10 * lip) * (0.96 + 0.04 * noise(q / uSize.y * 1.4).r), 0.0);
  }` },
  // Sand that lies bare in the water. a: its tone.
  { kind: BANK, name: 'sandbank', glsl: `
  vec3 sandbank() { float k = q.x / vBox.z, top = vBox.w * (pow(max(1.0 - k * k, 0.0), 0.8) * (0.7 + 0.6 * noise(vec2(k * 0.4 + vHow.y, 0.3)).r)); return vec3(cov((top - q.y) * 0.8) * smoothstep(-0.5, 2.5, q.y), vA.x * (0.86 + 0.3 * noise(vec2(k * 0.7, q.y * 0.004 + vHow.y)).g), 0.0); }` },
];
const NEAR: Depth = { base: 1420, rise: 20, waves: 1.0, air: 0.04, low: 0.10, pool: 80, soft: 0.8, phase: [2.0, 3.0, 4.4] };
const at = SHORE * 1440;
const sea = (o: Drawn): void => void o.things.push({ kind: WATER, x: o.W / 2, y: o.H, half: o.W / 2 + 20, tall: o.H * (1 - SHORE), seed: 0, soft: 1.6, air: 0.96, low: 0.12, foot: o.H, pool: 1 });

/** The city on its slope, from the water up: houses in rows with slate on them, trees between, and the towers. `mid`: where it is highest; `k`: how near it is. */
function city(o: Drawn, foot: number, mid: number, k: number, hearths: Hearth[], air = 0): void {
  const r = dice(1201), y = (X: number, up: number): number => foot - up * k * Math.exp(-(((X - mid) / (430 * k)) ** 2));
  for (const [n, up, size, a] of [[0, 150, 30, 0.50], [1, 96, 36, 0.40], [2, 44, 44, 0.30], [3, 2, 52, 0.22]] as const) {
    const d: Depth = { base: foot, rise: 0, air: a + air, low: Math.min(0.94, a + air + 0.16), pool: 80 * k, soft: 1.0 + a, phase: [0, 0, 0] };
    const wide = (560 - 90 * (3 - n)) * k;
    // (The towers of this row, behind its roofs.)
    for (const [X, tall, row, s, top] of [[-26, 330, 0, 0.37, 1], [150, 236, 1, 0.71, 1], [-190, 210, 1, 0.12, 1], [300, 150, 3, 0.55, 1], [58, 186, 2, 0.83, 0]] as const) if (row === n) tower(o, { ...d, air: Math.min(0.26, d.air - 0.12) + air, low: Math.min(0.34, d.air) + air }, TOWER, mid + X * k, y(mid + X * k, up) + 6, tall * k, s, { top, wide: 0.066, lit: 0.55 });
    for (let X = mid - wide; X < mid + wide; ) {
      const w = size * k * (0.75 + 0.6 * r()), Y = y(X + w / 2, up);
      if (r() < 0.24) little(o, { ...d, air: d.air + 0.02 }, TREE, X + w * 0.5, Y + 4, w * (0.9 + 0.5 * r()), r(), { light: 0.20 });
      else {
        const h = house(o, { ...d, base: Y, low: d.air + 0.08 }, X + w / 2, w, r, 0.34);
        if (h && r() < 0.3) hearths.push(h);
      }
      X += w * (0.62 + 0.5 * r() * r());
    }
  }
}

/** 0: the city and its harbour from over the water; 1: on the Grand Quay, a ship beside one, the light at the end of the jetty. */
function town(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), hearths: Hearth[] = [], { u } = o;
  if (seat === 0) {
    sea(o);
    city(o, at - 14, 360, 1, hearths);
    const q: Depth = { base: at, rise: 0, air: 0.20, low: 0.24, pool: 40, soft: 1.0, phase: [0, 0, 0] };
    for (const mirror of ['below', false] as const) o.put(q, 330, at + 6, { kind: QUAY, half: 660, tall: 26, seed: 0, a: [0.44, 9 * u, -190 * u, 30 * u], mirror });
    ship(o, { ...q, air: 0.12, low: 0.14 }, SHIP, 520, at + 44, 124, { tall: 1.6, tone: 0.95 });
    ship(o, { ...q, air: 0.18, low: 0.20 }, SHIP, 176, at + 24, 60, { tall: 1.6, lamp: 0, tone: 0.95 });
  } else {
    // Out over the gulf: only the water and the air, the light, and one who sails.
    sea(o);
    const j: Depth = { base: at, rise: 0, air: 0.34, low: 0.44, pool: 40, soft: 1.2, phase: [0, 0, 0] };
    for (const mirror of ['below', false] as const) for (const [X, half, tall] of [[140, 160, 36], [246, 84, 24], [20, 150, 30]] as const) o.put(j, X, at + 10, { kind: STONE, half, tall, seed: X * 0.013, a: [0.26, 0, 0, 0], mirror });
    tower(o, { ...j, air: 0.24, low: 0.30 }, TOWER, 226, at - 8, 250, 0.4, { top: 2, wide: 0.080, gallery: 0.72, door: 0.30, lit: 0.3, mirror: true });
    ship(o, { ...j, air: 0.10, low: 0.12 }, SHIP, 560, 1376, 270, { tall: 1.72, tone: 0.95 });
    const q: Depth = { base: 1440, rise: 0, air: 0.06, low: 0.06, pool: 60, soft: 0.8, phase: [0, 0, 0] };
    for (const [X, tall] of [[330, 58], [820, 58]] as const) o.put(q, X, 1372, { kind: BOLLARD, half: 26, tall, seed: 0, a: [15 * u, 0.20, 0, 0] });
    o.put(q, W / u / 2, 1450, { kind: QUAY, half: W / u / 2, tall: 86, seed: 0, a: [0.50, 24 * u, 99999, 0] });
  }
  for (const t of o.things) if (t.mirror) t.mirror = 'below';
  return { things: o.things, hearths };
}

/** 0: vineyards down to the gulf, the white city by it; 1: the dunes, two grey boats drawn up, and the sea. */
function open(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), hearths: Hearth[] = [], { u } = o;
  if (seat === 1) {
    const s: Depth = { base: 1190, rise: 0, air: 0.44, low: 0.60, pool: 60, soft: 2.0, phase: [0, 0, 0] };
    o.put(s, W / u / 2, 1300, { kind: STRAND, half: W / u / 2 + 20, tall: 168, seed: 0.3, a: [0.95, 0, 0, 0], soft: 4 * u });
    ship(o, { ...s, air: 0.36, low: 0.50 }, SHIP, 210, 1172, 34, { sails: 1, tall: 1.72, lamp: 0, mirror: false });
    for (const [d, light, blades] of [
      [{ base: 1262, rise: 40, waves: 1.5, air: 0.34, low: 0.52, pool: 70, soft: 1.3, phase: [2.4, 0.9, 1.0] }, 0.60, 0],
      [{ base: 1330, rise: 58, waves: 1.3, air: 0.17, low: 0.34, pool: 80, soft: 1.0, phase: [0.2, 2.6, 3.0] }, 0.56, 15],
      [{ base: 1420, rise: 40, waves: 1.2, air: 0.06, low: 0.16, pool: 80, soft: 0.8, phase: [3.6, 1.2, 0.4] }, 0.44, 22],
    ] as const) {
      const y = (X: number): number => o.ground(d as unknown as Depth, X) / u, r = dice(1241 + blades);
      lea(o, d as unknown as Depth, TURF, light, 0.35);
      if (blades === 15) for (const [X, half, tilt] of [[452, 122, 0.10], [226, 82, -0.08]] as const) o.put({ ...(d as unknown as Depth), air: 0.10, low: 0.20 }, X, y(X) + 34, { kind: BOAT, half: half * 1.12, tall: half * 0.86, seed: 0, a: [half * u, tilt, 0.95, 0] });
      // Marram grass: in tufts on the backs of the dunes, all of it bent from the sea.
      for (let n = 0; n < blades; n++) {
        const X = o.wide * 0.66 * ((n + 0.9 * r()) / blades), k = blades === 22 ? 1.5 : 1;
        if (X > 120 && X < 600) continue;
        for (let i = 0; i < 6 + 6 * r(); i++) { const high = (26 + 42 * r()) * k, x = X + (r() - 0.5) * 44 * k; o.put({ ...(d as unknown as Depth), air: d.air * 0.7 }, x, y(x) + 5, { kind: REED, half: high * 0.7 + 8, tall: high, seed: r(), a: [high * (0.25 + 0.45 * r()) * u, 3 * u, (1.0 + 0.7 * r()) * k * u, 0] }); }
      }
    }
    return { things: o.things, hearths };
  }
  lea(o, { base: 1160, rise: 14, waves: 0.6, air: 0.70, low: 0.95, pool: 60, soft: 2.4, phase: [0.6, 1.2, 3.0] }, TURF, 0.34);
  city(o, 1238, 372, 0.66, hearths, 0.12);
  lea(o, { base: 1232, rise: 34, waves: 0.7, air: 0.36, low: 0.62, pool: 80, soft: 1.4, phase: [3.2, 0.4, 1.0] }, TURF, 0.42);
  const c: Depth = { base: 1310, rise: 40, waves: 0.75, air: 0.19, low: 0.38, pool: 90, soft: 1.1, phase: [1.4, 4.0, 2.2], rough: 4 };
  lea(o, c, TURF, 0.46);
  o.put({ ...c, air: 0.14, low: 0.12 }, 620, 1424, { kind: VINES, half: 560, tall: 118, seed: 0.3, a: [130 * u, 62 * u, 0.20, 0] });
  lea(o, NEAR, TURF, 0.26);
  grass(o, 1213, 48, (X) => 0.5 + 0.5 * Math.sin(X * 0.0051));
  return { things: o.things, hearths };
}

/** 0: the gulf, wide and still, a grey ship going out, the towers behind it far off; 1: the mouth of the Lhûn: the city's wall down into the reeds, sandbanks. */
function water(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), hearths: Hearth[] = [], { u } = o;
  const s: Depth = { base: at - 30, rise: 16, waves: 0.8, air: 0.52, low: 0.66, pool: 40, soft: 1.6, phase: [2.0, 0.4, 3.1] };
  if (seat === 0) {
    lea(o, { ...s, ends: 620 }, TURF, 0.34);
    for (const [X, tall, sd] of [[206, 190, 0.37], [140, 128, 0.71], [268, 112, 0.12], [70, 96, 0.5]] as const) tower(o, { ...s, air: 0.30, low: 0.40 }, TOWER, X, o.ground(s, X) / u - 4, tall, sd, { wide: 0.076 });
    sea(o);
    ship(o, { ...s, air: 0.12, low: 0.14, base: 1230 }, SHIP, 474, 1210, 140, { sails: 1, tall: 1.72, tone: 0.95 });
  } else {
    sea(o);
    const w: Depth = { base: at, rise: 0, air: 0.24, low: 0.34, pool: 60, soft: 1.0, phase: [0, 0, 0] };
    tower(o, { ...w, air: 0.32, low: 0.40 }, TOWER, 206, at - 10, 330, 0.37, { wide: 0.066, lit: 0.5 });
    for (const mirror of [true, false]) o.put(w, 130, at + 25, { kind: RAMPART, half: 300, tall: 100, seed: 0.2, a: [0.95, 17 * u, 0, 0], mirror });
    tower(o, w, TOWER, 432, at + 15, 190, 0.6, { top: 0, wide: 0.17, gallery: 0.62, lit: 0.6, mirror: true });
    // Sandbanks, bare at low water.
    for (const [X, y, half, tall, air] of [[760, 1176, 190, 20, 0.26], [600, 1236, 270, 28, 0.16], [1110, 1290, 250, 26, 0.10]] as const) o.put({ ...w, air, low: air + 0.06 }, X, y, { kind: BANK, half, tall, seed: X * 0.0013, a: [0.76, 0, 0, 0] });
  }
  const near: Depth = { base: 1420, rise: 0, air: 0.04, low: 0.10, pool: 60, soft: 0.75, phase: [0, 0, 0] }, r = dice(1231 + seat);
  for (const [X0, wide, k, tall] of seat ? ([[300, 190, 34, 250], [70, 90, 14, 180], [1010, 130, 12, 150]] as const) : ([[1120, 130, 10, 110]] as const)) for (let i = 0; i < k; i++) {
    const g = (r() + r() + r()) / 1.5 - 1, high = tall * (0.45 + 0.6 * r()) * (1 - 0.45 * Math.abs(g)), lean = -high * (0.05 + 0.30 * r()) + g * high * 0.12;
    o.put(near, X0 + g * wide, 1432, { kind: REED, half: Math.abs(lean) + 14, tall: high, seed: r(), a: [lean * u, (r() - 0.5) * 5 * u, (1.7 + 1.3 * r()) * u, r() < 0.3 ? 1 : 0] });
  }
  for (const t of o.things) if (t.mirror) t.mirror = 'below';
  return { things: o.things, hearths };
}

type Three = [number, number, number];
const over = (X: number) => (W: number, H: number): [number, number][] => [[W - (X * H) / 1440, 2 * W]];
const LAND = { haze: 0.90, tint: [1.30, 1.36, 1.36] as Three, near: [2.60, 2.25, 1.60] as Three, pale: [3.0, 3.1, 3.1] as Three, sway: 4, night: [0.95, 0.35] as const, from: 0.56, nightly: 0.52, to: 0.80, lamps: 0.85, lamp: [1, 0.80, 0.50] as Three };

export const havens: Zone = {
  id: 'havens',
  shapes: SHAPES,
  scenes: {
    town: { ...LAND, make: town, above: over(1200), top: 0.40, seats: 2, best: [380, 420], to: 0.79, near: [1.50, 1.62, 1.66], water: true, smoke: [0.3, 0.2, 0], say: 'white towers over the harbour, grey ships at the quay; on the quay beside one, the light on its jetty' },
    open: { ...LAND, make: open, above: over(900), top: 0.5, seats: 2, best: [372, 400], own: { 0: { near: [1.50, 1.74, 1.36] as Three } }, from: 0.60, to: 0.82, night: [0.85, 0.22], say: 'vineyards above the white city; the dunes, two grey boats drawn up, the sea' },
    heights: { ...LAND, make: (W, H) => open(W, H, 1), best: [400], from: 0.60, to: 0.82, night: [0.85, 0.22], say: 'the dunes' },
    water: { ...LAND, make: water, above: over(900), top: 0.45, seats: 2, best: [400, 340], to: 0.785, near: [1.50, 1.62, 1.66], water: true, say: 'a grey ship going out on the gulf; the city wall among the reeds and sandbanks of the Lhûn' },
  },
};
