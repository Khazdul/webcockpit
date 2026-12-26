// What stands out of doors between the houses: walls and fences as each
// people make them, gates, lamps, wells and all that lies about in a yard.
// Walls lie along x from -0.5 to 0.5 and follow the ground. Pure.

import { arcade, pier } from './houses';
import { Kit, M, type Model, type V, rand } from './kit';

export const YARD = ['drystone', 'rail', 'picket', 'hedge', 'bank', 'arches', 'kerb', 'palisade', 'broken', 'gatePale', 'gateBloom', 'gateSlim', 'gateHedge', 'gateWall', 'gateRock', 'gateHewn', 'doorSecret', 'lamp', 'lampElf', 'lampHewn', 'well', 'fountain', 'crates', 'cart', 'stall', 'logs', 'bales', 'scarecrow', 'flowers', 'bench', 'signpost', 'statue', 'campfire', 'stepping', 'lantern', 'barrow', 'barrowDoor', 'stones', 'cabbages', 'beans', 'washing', 'wheelbarrow', 'rubble', 'talan', 'talanRail', 'talanEdge', 'gangway'] as const;
export type Yard = (typeof YARD)[number];
/** Half as wide as a floor among the crowns is, and its eight corners. */
export const TALAN = 0.44;
const TALAN_AT = (i: number): [number, number] => { const a = (i / 8 + 1 / 16) * 2 * Math.PI, r = TALAN / Math.cos(Math.PI / 8); return [Math.cos(a) * r, Math.sin(a) * r]; };

// A door out of doors is a gate in a piece of fence, hedge or wall, from side to side of its place: a house's door alone in the grass is a thing on a stage.
/** A hedge at each side. */
function green(k: Kit, fine: boolean): void {
  for (const s of [-1, 1]) for (const [x, h] of [[0.255, 0.13], [0.35, 0.115], [0.44, 0.095]] as const) k.lump([s * x, 0.01 * s, h * 0.6], [0.092, 0.07, h], fine ? 1 : 0, 0.14, 5 + s + Math.round(x * 20), M.LEAF);
}
/** A wall of loose stones. */
function stones(k: Kit, fine: boolean): void {
  const n = fine ? 3 : 1;
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
    const [a, b] = [0.2 + (0.31 * i) / n, 0.2 + (0.31 * (i + 1)) / n];
    k.box(Math.min(s * a, s * b), Math.max(s * a, s * b), -0.036, 0.036, -0.2, 0.135 + 0.012 * Math.sin(i * 2.3 + s), M.STONE, 'b', 2);
  }
}
/** The rock itself, at its sides and over it. */
function rocks(k: Kit, fine: boolean): void {
  for (const s of [-1, 1]) k.lump([s * 0.29, 0, 0.07], [0.115, 0.13, 0.225], fine ? 1 : 0, 0.22, 7 + s, M.STONE, 0.9).lump([s * 0.42, 0.02 * s, 0.02], [0.1, 0.1, 0.12], 0, 0.25, 9 + s, M.STONE, 0.9);
  k.lump([0.03, 0, 0.345], [0.24, 0.115, 0.075], fine ? 1 : 0, 0.18, 4, M.STONE, 0.9);
}
/** An ordinary gate of boards between two posts, as high as a fence; both sides alike. `slim`: the Elves', of light laths that rise to the middle. */
function wicket(k: Kit, fine: boolean, slim: boolean): void {
  const wood = slim ? M.PALE : M.BEAM;
  const w = slim ? 0.011 : 0.018;
  for (const x of [-0.172, 0.172]) {
    k.box(x - w, x + w, -w, w, -0.2, 0.22, wood, 'b');
    if (slim && fine) k.lathe(x, 0, [[0.017, 0.22], [0.012, 0.24], [0, 0.262]], 6, M.GOLD, 0.4);
  }
  const n = fine ? (slim ? 7 : 6) : 3;
  const step = 0.3 / n;
  for (let i = 0; i < n; i++) {
    const x = -0.15 + (i + 0.5) * step;
    const high = slim ? 0.14 + 0.05 * Math.cos((x / 0.15) * (Math.PI / 2)) : 0.145 + 0.032 * Math.cos((x / 0.15) * (Math.PI / 2));
    const half = step * (slim ? 0.34 : 0.46);
    k.box(x - half, x + half, -0.008, 0.008, 0.012, high, M.DOOR, 'b');
  }
  for (const z of [0.042, 0.112]) k.box(-0.155, 0.155, -0.014, 0.014, z, z + 0.017, M.DOOR, '');
  if (!fine) return;
  if (!slim) for (const t of [-1, 1]) k.beam([-0.13, t * 0.012, 0.055], [0.13, t * 0.012, 0.115], 0.013, M.DOOR);
  // (Hinges, a latch.)
  if (!slim) for (const z of [0.045, 0.115]) k.box(-0.15, -0.03, -0.017, 0.017, z + 0.004, z + 0.012, M.IRON, '');
  k.box(0.115, 0.135, -0.022, 0.022, 0.085, 0.1, M.IRON, '');
}
/** A few boards or laths at each side of a gate, lower towards the end. */
function pales(k: Kit, fine: boolean, slim: boolean): void {
  const wood = slim ? M.PALE : M.PLANK;
  const n = fine ? (slim ? 4 : 6) : 3;
  for (const s of [-1, 1]) {
    const x = (i: number): number => s * (0.215 + (i * 0.27) / (n - 1));
    const high = (i: number): number => (slim ? 0.155 : 0.128) - (0.035 * i) / (n - 1) + (slim ? 0 : 0.007 * Math.sin(i * 4 + s));
    const half = slim ? 0.007 : fine ? 0.019 : 0.034;
    for (let i = 0; i < n; i++) k.box(x(i) - half, x(i) + half, -0.007, 0.007, -0.12, high(i), wood, 'b');
    for (const z of slim ? [0.042, 0.1] : [0.036, 0.086]) for (let i = 0; i < 2; i++) { const [a, b] = [0.185 + i * 0.15, 0.335 + i * 0.15]; k.beam([s * a, slim ? 0 : 0.013, z - 0.02 * (a - 0.185)], [s * b, slim ? 0 : 0.013, z - 0.02 * (b - 0.185)], slim ? 0.009 : 0.013, wood); }
    if (!slim) k.box(s * 0.492 - 0.015, s * 0.492 + 0.015, -0.015, 0.015, -0.2, 0.112, M.BEAM, 'b');
  }
}

export function yardModel(what: Yard, fine: boolean): Model {
  const k = new Kit();
  k.foot = [0, 0];
  const next = rand(YARD.indexOf(what) + 3);
  switch (what) {
    case 'lantern':
      // On a slender stem, bent over like a snowdrop's.
      for (const [a, b, w] of [[[0.02, -0.06], [0.03, 0.2], 0.014], [[0.03, 0.2], [0.055, 0.36], 0.012], [[0.055, 0.36], [0.1, 0.43], 0.01], [[0.1, 0.43], [0.15, 0.405], 0.008]] as const) k.beam([a[0], 0, a[1]], [b[0], 0, b[1]], w, M.PALE, 4);
      k.lathe(0.15, 0, [[0.006, 0.31], [0.026, 0.335], [0.022, 0.37], [0, 0.4]], fine ? 7 : 5, M.LAMP, 0.3).lathe(0.15, 0, [[0.024, 0.37], [0.008, 0.392], [0, 0.41]], fine ? 6 : 4, M.GOLD, 0.4);
      k.gleam(0.15, 0, 0.35, 0.2);
      break;
    case 'barrow':
    case 'barrowDoor': {
      // A long low mound, one end higher; before some of them two stones and a lintel, dark within.
      const [n, m] = fine ? [12, 5] : [7, 3];
      const at = (i: number, j: number): V => {
        const [a, q] = [(i / n) * 2 * Math.PI, 1 - j / m];
        const x = Math.cos(a) * 0.23 * (1 + 0.05 * Math.sin(a * 3)) * q;
        // (Before the door its end is cut off straight.)
        return [what === 'barrowDoor' ? Math.min(0.17, x) : x, Math.sin(a) * 0.155 * q, j ? (0.175 + 0.14 * x) * Math.cos((q * Math.PI) / 2) ** 0.45 : -0.06];
      };
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { if (j + 1 < m) k.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), M.TURF, { soft: 0.3 }); else k.tri(at(i, j), at(i + 1, j), at(i, m), M.TURF, undefined, 0.3); }
      if (what === 'barrowDoor') {
        for (const s of [-1, 1]) k.box(0.165, 0.225, s * 0.055 - 0.017, s * 0.055 + 0.017, -0.06, 0.125, M.ROCK, 'b');
        k.box(0.13, 0.235, -0.088, 0.088, 0.125, 0.158, M.ROCK).quad([0.19, -0.04, -0.02], [0.19, 0.04, -0.02], [0.19, 0.04, 0.126], [0.19, -0.04, 0.126], M.DARK);
      } else k.beam([-0.25, 0.02, -0.05], [-0.262, 0.02, 0.15], 0.05, M.ROCK, 5);
      break;
    }
    case 'rubble': {
      // The roof has come down: broken rock over all of the floor, beams in it.
      const n = fine ? 16 : 7;
      for (let i = 0; i < n; i++) { const [a, q] = [i * 2.4, 0.33 * Math.sqrt((i + 0.5) / n)]; const s = (fine ? 0.07 : 0.1) * (1.3 - q * 1.6) + 0.035 * next(); k.lump([Math.cos(a) * q, Math.sin(a) * q, 0.16 * (1 - q * 2.4) + 0.02], [s * 1.2, s, s * 0.85], 0, 0.24, i * 3 + 1, M.ROCK, 1); }
      for (const [x, y, u, w, z] of [[-0.32, -0.12, 0.2, 0.1, 0.3], [0.3, -0.24, -0.06, 0.12, 0.26], [-0.1, 0.33, 0.14, -0.05, 0.28]] as const) k.beam([x, y, -0.02], [u, w, z], 0.045, M.BEAM, 4);
      break;
    }
    case 'stones':
      for (const [x, y, h, w] of [[0, 0, 0.38, 0.06], [0.14, 0.05, 0.25, 0.05], [-0.12, 0.08, 0.17, 0.055]] as const) k.lump([x, y, h * 0.42], [w, w * 0.62, h * 0.6], fine ? 1 : 0, 0.14, Math.round(h * 100), M.ROCK, 0.9);
      break;
    case 'cabbages':
      k.box(-0.15, 0.15, -0.1, 0.1, -0.04, 0.012, M.BARK, 'b');
      for (let i = 0; i < (fine ? 12 : 6); i++) { const [c, q] = fine ? [4, 3] : [3, 2]; const s = 0.026 + 0.007 * next(); k.lathe(((i % c) - (c - 1) / 2) * (0.28 / c), (Math.floor(i / c) - (q - 1) / 2) * (0.19 / q), [[s * 1.25, 0.022], [s, 0.02 + s * 0.7], [s * 0.45, 0.02 + s * 1.1], [0, 0.02 + s]], 6, i % 5 === 2 ? M.TURF : M.LEAF, 0.2, next() * 3); }
      break;
    case 'beans':
      k.box(-0.15, 0.15, -0.07, 0.07, -0.04, 0.01, M.BARK, 'b');
      for (let i = 0; i < 4; i++) {
        const x = -0.12 + i * 0.08;
        for (const s of [-1, 1]) {
          k.beam([x, s * 0.05, 0], [x + 0.004 * s, -s * 0.012, 0.235], 0.007, M.BARK, 3);
          if (fine) for (let j = 0; j < 3; j++) k.lump([x, s * (0.045 - j * 0.017), 0.045 + j * 0.062], [0.026, 0.017, 0.032], 0, 0.3, i * 3 + j, (i + j) % 4 === 1 ? M.BLOOM : M.LEAF);
          else k.lump([x, s * 0.026, 0.1], [0.028, 0.02, 0.09], 0, 0.3, i, M.LEAF);
        }
      }
      k.beam([-0.14, 0, 0.215], [0.14, 0, 0.215], 0.007, M.BARK, 3);
      break;
    case 'washing': {
      const hang = (x: number): number => 0.25 - 0.022 * (1 - (x / 0.17) ** 2);
      for (const x of [-0.17, 0.17]) k.beam([x, 0, -0.08], [x, 0, 0.265], 0.014, M.BARK, 4);
      for (let i = 0; i < 4; i++) { const [a, b] = [-0.17 + i * 0.085, -0.085 + i * 0.085]; k.beam([a, 0, hang(a)], [b, 0, hang(b)], 0.004, M.HAY, 3); }
      for (const [x, w, l, m] of [[-0.12, 0.055, 0.1, M.PALE], [-0.05, 0.05, 0.075, M.CLOTH], [0.03, 0.075, 0.12, M.PALE], [0.115, 0.045, 0.07, M.CLOTH]] as const) for (const s of [0, 1]) {
        const [p, q, u, v]: [V, V, V, V] = [[x - w / 2, -0.01, hang(x) - l], [x + w / 2, 0.008, hang(x) - l + 0.004], [x + w / 2, 0, hang(x)], [x - w / 2, 0, hang(x)]];
        if (s) k.quad(q, p, v, u, m); else k.quad(p, q, u, v, m);
      }
      break;
    }
    case 'wheelbarrow':
      k.quad([-0.05, -0.045, 0.05], [0.07, -0.035, 0.045], [0.085, -0.055, 0.105], [-0.065, -0.065, 0.11], M.PLANK).quad([0.07, 0.035, 0.045], [-0.05, 0.045, 0.05], [-0.065, 0.065, 0.11], [0.085, 0.055, 0.105], M.PLANK).quad([0.07, -0.035, 0.045], [0.07, 0.035, 0.045], [0.085, 0.055, 0.105], [0.085, -0.055, 0.105], M.PLANK);
      k.quad([-0.055, -0.055, 0.09], [0.078, -0.047, 0.088], [0.078, 0.047, 0.088], [-0.055, 0.055, 0.09], M.HAY);
      for (const s of [-1, 1]) k.beam([0.1, s * 0.014, 0.03], [-0.16, s * 0.055, 0.08], 0.01, M.BEAM, 4).beam([-0.04, s * 0.045, 0.06], [-0.055, s * 0.05, -0.02], 0.01, M.BEAM, 3);
      k.put(0.1, 0, 0, 0, () => k.lathe(0, 0, [[0.01, 0.006], [0.036, 0.018], [0.036, 0.03], [0.01, 0.036]], 6, M.IRON, 0.5));
      break;
    case 'stepping': {
      const n = fine ? 9 : 6;
      for (let i = 0; i < n; i++) {
        const [x, y] = [-0.56 + (1.12 * (i + 0.15 * next())) / (n - 1), 0.035 * Math.sin(i * 2.4)];
        const [w, d] = [0.045 + 0.016 * next(), 0.052 + 0.02 * next()];
        const ring = (q: number, z: number): V[] => Array.from({ length: fine ? 8 : 5 }, (_, j) => { const t = ((j + 0.3 * Math.sin(i * 7 + j * 3)) / (fine ? 8 : 5)) * 2 * Math.PI; return [x + Math.cos(t) * w * q, y + Math.sin(t) * d * q, z]; });
        const [foot, rim, top] = [ring(1.25, -0.06), ring(1, 0.026 + 0.008 * (i % 3)), ring(0.8, 0.036 + 0.008 * (i % 3))];
        for (let j = 0; j < foot.length; j++) {
          const q = (j + 1) % foot.length;
          k.quad(foot[j]!, foot[q]!, rim[q]!, rim[j]!, M.ROCK, { soft: 0.6 }).quad(rim[j]!, rim[q]!, top[q]!, top[j]!, M.ROCK, { soft: 0.6 });
          if (j > 0 && j + 1 < foot.length) k.tri(top[0]!, top[j]!, top[q]!, M.ROCK);
        }
      }
      break;
    }
    case 'drystone': {
      const n = fine ? 7 : 4;
      const h = (i: number): number => 0.115 + 0.012 * Math.sin(i * 2.3);
      for (let i = 0; i < n; i++) {
        const [a, b] = [-0.51 + (1.02 * i) / n, -0.51 + (1.02 * (i + 1)) / n];
        const [p, q] = [h(i === 0 ? n : i), h(i + 1)];
        k.quad([a, -0.042, -0.2], [b, -0.042, -0.2], [b, -0.03, q], [a, -0.03, p], M.STONE, { nv: 2 }).quad([b, 0.042, -0.2], [a, 0.042, -0.2], [a, 0.03, p], [b, 0.03, q], M.STONE, { nv: 2 });
        if (fine) k.box(a + 0.004, b - 0.004, -0.04, 0.04, Math.min(p, q) - 0.004, Math.max(p, q) + 0.018, M.STONE, 'b');
        else k.quad([a, -0.03, p], [b, -0.03, q], [b, 0.03, q], [a, 0.03, p], M.STONE);
      }
      break;
    }
    // A floor among the crowns (Placing.flet), of eight sides, pale boards; it follows the ground a hand above it.
    case 'talan': {
      const n = fine ? 11 : 5, gap = fine ? 0.0045 : 0.007;
      const reach = (x: number): number => Math.min(TALAN, TALAN * 1.414 - Math.abs(x));
      // (In lengths, so that it lies on the ground all the way.)
      const strip = (a: number, b: number, z: number, part: number): void => {
        for (let q = 0; q < 6; q++) {
          const at = (x: number, t: number): V => [x, reach(x) * (t / 3 - 1), z];
          k.quad(at(a, q), at(b, q), at(b, q + 1), at(a, q + 1), part);
        }
      };
      for (let i = 0; i < n; i++) {
        const [a, b] = [-TALAN + (2 * TALAN * i) / n, -TALAN + (2 * TALAN * (i + 1)) / n];
        strip(a + gap, b - gap, 0.036 + 0.004 * next(), M.PALE);
        if (i) strip(a - gap, a + gap, 0.034, M.BEAM);
        // Where two boards meet end to end.
        if (fine) { const y = (next() - 0.5) * 0.5; k.quad([a + gap, y - 0.004, 0.0415], [b - gap, y - 0.004, 0.0415], [b - gap, y + 0.004, 0.0415], [a + gap, y + 0.004, 0.0415], M.BEAM); }
      }
      for (let i = 0; i < 8; i++) { const [p, q] = [TALAN_AT(i), TALAN_AT(i + 1)]; k.quad([p[0], p[1], -0.05], [q[0], q[1], -0.05], [q[0], q[1], 0.04], [p[0], p[1], 0.04], M.BEAM, { nu: 2 }); }
      return k.done(true);
    }
    // One side of it with its rail, along x; its edge at y = 0.
    case 'talanRail':
      for (const x of [-0.5, 0, 0.5]) k.beam([x * TALAN * 0.8284, 0, 0], [x * TALAN * 0.8284, 0.004, 0.128], 0.011, M.PALE);
      for (const z of [0.082, 0.128]) k.beam([-TALAN * 0.4142, 0, z], [0, 0.002, z + (z > 0.1 ? 0.008 : -0.008)], 0.009, M.PALE).beam([0, 0.002, z + (z > 0.1 ? 0.008 : -0.008)], [TALAN * 0.4142, 0, z], 0.009, M.PALE);
      break;
    // Where one walks off it: two posts, a lamp on the one.
    case 'talanEdge':
      for (const s of [-1, 1]) k.beam([s * 0.18, 0, 0], [s * 0.18, 0, 0.16], 0.013, M.PALE).lump([s * 0.18, 0, 0.168], [0.016, 0.016, 0.014], 0, 0, 1, M.GOLD);
      break;
    // Boards on two ropes, from its edge to the room's side; along y.
    case 'gangway':
      for (let i = 0; i < 3; i++) k.quad([-0.115, -0.06 + i * 0.04 + 0.004, 0.028], [0.115, -0.06 + i * 0.04 + 0.004, 0.028], [0.115, -0.06 + (i + 1) * 0.04, 0.028], [-0.115, -0.06 + (i + 1) * 0.04, 0.028], M.PLANK);
      return k.done(true);
    case 'broken':
      for (let i = 0, z = 0.2; i < 8; i++) { const [a, b] = [-0.5 + i / 8, -0.5 + (i + 1) / 8]; const q = Math.max(0.02, Math.min(0.3, z + (next() - 0.55) * 0.18)); k.quad([a, -0.035, -0.2], [b, -0.035, -0.2], [b, -0.03, q], [a, -0.03, z], M.WALL, { nv: 2 }).quad([b, 0.035, -0.2], [a, 0.035, -0.2], [a, 0.03, z], [b, 0.03, q], M.WALL, { nv: 2 }).quad([a, -0.03, z], [b, -0.03, q], [b, 0.03, q], [a, 0.03, z], M.STONE); z = q; }
      for (let i = 0; i < 6; i++) k.lump([next() - 0.5, (next() - 0.5) * 0.22, 0.008], [0.03, 0.024, 0.024], 0, 0.3, i, M.STONE, 1);
      break;
    case 'rail':
      for (const x of [-0.5, -0.17, 0.17, 0.5]) k.beam([x, 0, -0.15], [x + 0.008 * Math.sin(x * 20), 0.006, 0.145], 0.024);
      for (let i = 0; i < 3; i++) for (const z of [0.052, 0.112]) { const [a, b] = [-0.5 + i * 0.333, -0.5 + (i + 1) * 0.333]; k.beam([a - 0.02, 0.014, z + 0.008 * Math.sin(i * 3 + z * 50)], [b + 0.02, 0.014, z + 0.008 * Math.cos(i * 4 + z * 30)], 0.015, M.PLANK); }
      break;
    case 'picket':
      for (let i = 0; i < (fine ? 13 : 7); i++) { const x = -0.48 + (0.96 * i) / (fine ? 12 : 6); k.quad([x - 0.013, -0.008, -0.1], [x + 0.013, -0.008, -0.1], [x + 0.013, -0.008, 0.1], [x - 0.013, -0.008, 0.1], M.PLANK).tri([x - 0.013, -0.008, 0.1], [x + 0.013, -0.008, 0.1], [x, -0.008, 0.12], M.PLANK).quad([x + 0.013, 0.006, -0.1], [x - 0.013, 0.006, -0.1], [x - 0.013, 0.006, 0.105], [x + 0.013, 0.006, 0.105], M.PLANK); }
      for (const z of [0.035, 0.08]) for (let i = 0; i < 3; i++) k.beam([-0.5 + i * 0.333, 0.012, z], [-0.5 + (i + 1) * 0.333, 0.012, z], 0.011, M.PLANK);
      if (fine) for (let i = 0; i < 4; i++) k.lump([-0.38 + i * 0.25 + 0.05 * next(), (i % 2 ? 1 : -1) * 0.045, 0.02], [0.05, 0.03, 0.032], 0, 0.3, i + 5, i % 2 ? M.BLOOM : M.LEAF);
      break;
    // A bank of turf, thrown up long ago: low, and worn uneven.
    case 'bank': for (let i = 0; i < 5; i++) k.lump([-0.4 + i * 0.2, 0.018 * Math.sin(i * 2.7), 0], [0.155, 0.075 + 0.012 * Math.sin(i * 4.3), 0.058 + 0.016 * Math.sin(i * 1.9 + 1)], fine ? 1 : 0, 0.1, i + 11, M.TURF, 1); break;
    case 'hedge': for (let i = 0; i < 6; i++) k.lump([-0.42 + i * 0.168, 0.012 * Math.sin(i * 5), 0.055], [0.115, 0.066, 0.085 + 0.02 * Math.sin(i * 3.1)], fine ? 1 : 0, 0.13, i + 2, M.LEAF); break;
    case 'arches':
      for (const x of [-0.5, -0.167, 0.167, 0.5]) pier(k, x, 0, -0.05, 0.17, 0.334, 0.015, fine ? 7 : 5);
      for (let i = 0; i < 3; i++) arcade(k, -0.333 + i * 0.333, 0.155, 0.17, 0.3, 0.335, M.PALE, 0.012, fine ? 5 : 2);
      k.box(-0.52, 0.52, -0.02, 0.02, 0.333, 0.35, M.PALE, 'b');
      if (fine) for (const x of [-0.5, 0.5]) k.lathe(x, 0, [[0.02, 0.35], [0.012, 0.375], [0.018, 0.39], [0, 0.42]], 6, M.GOLD, 0.4);
      break;
    case 'kerb':
      for (const x of [-0.5, 0, 0.5]) k.box(x - 0.05, x + 0.05, -0.05, 0.05, -0.2, 0.2, M.STONE, 'b', 2).box(x - 0.034, x + 0.034, -0.034, 0.034, 0.2, 0.225, M.GOLD, 'b');
      for (const a of [-0.45, 0.05]) k.box(a, a + 0.4, -0.032, 0.032, -0.2, 0.13, M.STONE, 'b', 2).box(a, a + 0.4, -0.04, 0.04, 0.13, 0.148, M.STONE, 'b');
      break;
    case 'palisade':
      for (let i = 0; i < 12; i++) { const x = -0.46 + i * 0.084; const z = 0.2 + 0.05 * next(); k.lathe(x, 0.01 * Math.sin(i * 4), [[0.04, -0.15], [0.038, z], [0, z + 0.06]], fine ? 6 : 4, M.BARK, 0.5); }
      k.beam([-0.5, 0.045, 0.12], [0.5, 0.045, 0.125], 0.02);
      break;
    case 'gatePale': case 'gateBloom': case 'gateHedge': case 'gateSlim': {
      const slim = what === 'gateSlim';
      wicket(k, fine, slim);
      if (what === 'gateHedge') green(k, fine);
      else pales(k, fine, slim);
      if (what === 'gateBloom') for (const s of [-1, 1]) for (let i = 0; i < (fine ? 5 : 3); i++) { const [x, q] = [s * (0.23 + (i * 0.23) / (fine ? 4 : 2)), 0.024 + 0.008 * next()]; for (const t of fine ? [-1, 1] : [-1]) k.lathe(x + 0.015 * t, t * 0.034, [[q * 1.15, -0.012], [q, q * 0.75], [0, q * 1.35]], 5, (i + (t > 0 ? 1 : 0)) % 2 ? M.BLOOM : M.LEAF, -1); }
      break;
    }
    case 'gateWall': case 'gateRock':
      (what === 'gateWall' ? stones : rocks)(k, fine);
      for (const x of [-0.19, 0.19]) k.box(x - 0.026, x + 0.026, -0.026, 0.026, -0.2, 0.29, M.BEAM, 'b').box(x - 0.034, x + 0.034, -0.034, 0.034, -0.2, 0.05, M.STONE, 'b');
      k.box(-0.24, 0.24, -0.02, 0.02, 0.262, 0.29, M.BEAM, '');
      for (const s of [-1, 1]) { const q: V[] = [[-0.27, s * 0.085, 0.285], [0.27, s * 0.085, 0.285], [0.27, 0, 0.345], [-0.27, 0, 0.345]]; if (s > 0) q.reverse(); k.quad(q[0]!, q[1]!, q[2]!, q[3]!, M.ROOF); }
      k.box(-0.164, 0.164, -0.011, 0.011, -0.03, 0.225, M.DOOR, 'b');
      for (const z of [0.045, 0.17]) k.box(-0.164, 0.164, -0.016, 0.016, z, z + 0.018, M.IRON, '');
      k.box(0.1, 0.118, -0.028, 0.028, 0.105, 0.123, M.GOLD, '');
      break;
    case 'gateHewn':
      for (const x of [-1, 1]) for (const [a, b, h] of [[0.245, 0.38, 0.215], [0.38, 0.5, 0.13]] as const) k.box(Math.min(x * a, x * b), Math.max(x * a, x * b), -0.042, 0.042, -0.2, h, M.STONE, 'b', 2);
      for (const x of [-0.2, 0.2]) k.box(x - 0.045, x + 0.045, -0.05, 0.05, -0.2, 0.3, M.STONE, 'b', 2);
      k.box(-0.26, 0.26, -0.06, 0.06, 0.3, 0.37, M.STONE, '').box(-0.155, 0.155, -0.016, 0.016, -0.03, 0.3, M.DOOR, 'b').box(-0.155, 0.155, -0.021, 0.021, 0.12, 0.14, M.GOLD, '');
      break;
    case 'doorSecret':
      // Against a house's wall: a low leaf in a frame of old wood, without a step or a lamp.
      k.box(-0.066, 0.066, -0.012, 0.03, -0.1, 0.185, M.DOOR, 'bn');
      for (const x of [-0.074, 0.074]) k.box(x - 0.012, x + 0.012, -0.022, 0.03, -0.1, 0.2, M.BEAM, 'bn');
      k.box(-0.094, 0.094, -0.026, 0.03, 0.185, 0.212, M.BEAM, 'n').box(0.034, 0.044, -0.022, -0.01, 0.085, 0.1, M.IRON, '');
      break;
    case 'lamp':
      k.box(-0.02, 0.02, -0.02, 0.02, -0.1, 0.035, M.STONE, 'b').beam([0, 0, 0], [0, 0, 0.4], 0.018).beam([-0.01, 0, 0.385], [0.085, 0, 0.4], 0.012).beam([0, 0, 0.32], [0.05, 0, 0.39], 0.009);
      k.box(0.058, 0.09, -0.016, 0.016, 0.325, 0.37, M.LAMP, '').lathe(0.074, 0, [[0.028, 0.37], [0.008, 0.39], [0, 0.4]], 4, M.IRON, 1, Math.PI / 4).box(0.054, 0.094, -0.02, 0.02, 0.318, 0.326, M.IRON, '');
      k.gleam(0.074, 0, 0.345, 0.2);
      break;
    case 'lampElf':
      k.lathe(0, 0, [[0.035, -0.05], [0.035, 0.01], [0.012, 0.03], [0.009, 0.33], [0.02, 0.36]], 7, M.PALE, 0.5).lathe(0, 0, [[0.014, 0.36], [0.034, 0.39], [0.026, 0.43], [0, 0.47]], 8, M.LAMP, 0.3).lathe(0, 0, [[0.03, 0.43], [0.01, 0.46], [0, 0.52]], 6, M.GOLD, 0.4);
      k.gleam(0, 0, 0.41, 0.22);
      break;
    case 'lampHewn':
      k.lathe(0, 0, [[0.055, -0.1], [0.045, 0.02], [0.028, 0.05], [0.028, 0.17], [0.06, 0.22], [0.06, 0.24], [0.045, 0.235]], 6, M.STONE, 1).lathe(0, 0, [[0.05, 0.225], [0.03, 0.26], [0, 0.3]], 6, M.EMBER, 0.5);
      k.gleam(0, 0, 0.26, 0.24);
      break;
    case 'well':
      k.lathe(0, 0, [[0.125, -0.15], [0.125, 0.085], [0.13, 0.09], [0.13, 0.105], [0.092, 0.105], [0.092, 0.03]], 14, M.STONE, 0.75).lathe(0, 0, [[0.093, 0.045], [0, 0.045]], 12, M.WATER, 1);
      for (const x of [-0.115, 0.115]) k.beam([x, 0, 0.05], [x, 0, 0.31], 0.02);
      k.beam([-0.13, 0, 0.225], [0.15, 0, 0.225], 0.022, M.BARK, 6).beam([0.02, 0, 0.225], [0.02, 0, 0.13], 0.005).lathe(0.02, 0, [[0.018, 0.09], [0.024, 0.13], [0, 0.125]], 7, M.PLANK, 0.7).beam([0.15, 0, 0.225], [0.15, 0, 0.19], 0.01);
      for (const s of [-1, 1]) { const q: V[] = [[-0.165, s * 0.115, 0.275], [0.165, s * 0.115, 0.275], [0.165, 0, 0.375], [-0.165, 0, 0.375]]; if (s > 0) q.reverse(); k.quad(q[0]!, q[1]!, q[2]!, q[3]!, M.ROOF, { nu: 2 }); }
      break;
    case 'fountain':
      k.lathe(0, 0, [[0.2, -0.1], [0.2, 0.05], [0.21, 0.055], [0.21, 0.07], [0.18, 0.07], [0.18, 0.03]], 20, M.PALE, 0.8).lathe(0, 0, [[0.182, 0.05], [0, 0.05]], 16, M.WATER, 1);
      k.lathe(0, 0, [[0.04, 0.03], [0.022, 0.08], [0.018, 0.17], [0.085, 0.2], [0.088, 0.212], [0.075, 0.21], [0, 0.205]], 12, M.PALE, 0.5).lathe(0, 0, [[0.012, 0.2], [0.01, 0.26], [0.03, 0.28], [0, 0.3]], 8, M.PALE, 0.4);
      break;
    case 'crates':
      k.put(0.02, 0.02, 0, 0.3, () => { k.box(-0.05, 0.05, -0.05, 0.05, 0, 0.09, M.PLANK, 'b').box(-0.053, 0.053, -0.053, 0.053, 0.0, 0.012, M.BEAM, 'b').box(-0.053, 0.053, -0.053, 0.053, 0.08, 0.092, M.BEAM, ''); });
      k.lathe(-0.095, 0.02, [[0.036, 0], [0.045, 0.055], [0.036, 0.11], [0.03, 0.104], [0, 0.104]], 9, M.PLANK, 0.75).lathe(-0.095, 0.02, [[0.041, 0.02], [0.043, 0.028]], 9, M.IRON, 1).lathe(0.0, -0.09, [[0.04, -0.01], [0.046, 0.025], [0.024, 0.06], [0.03, 0.07], [0, 0.065]], 8, M.CLOTH, 0.3);
      break;
    case 'cart':
      k.put(0, 0, 0, 0.35, () => {
        for (const y of [-0.095, 0.095]) k.put(-0.02, y, 0.07, 0, () => { k.hoop(0, 0.008, -0.008, 0, 0.055, 0.07, 12, M.BEAM).put(0, 0, 0, Math.PI, () => k.disc(0, -0.008, 0, 0.055, 0.07, 12, M.BEAM)); for (let i = 0; i < 4; i++) { const t = (i / 4) * Math.PI; k.beam([Math.cos(t) * 0.06, 0, Math.sin(t) * 0.06], [-Math.cos(t) * 0.06, 0, -Math.sin(t) * 0.06], 0.009); } });
        k.with((p) => [p[0], p[1], p[2] - 0.13 * p[0]], () => { k.box(-0.14, 0.12, -0.075, 0.075, 0.085, 0.097, M.PLANK, ''); for (const y of [-0.078, 0.078]) k.box(-0.14, 0.12, y - 0.006, y + 0.006, 0.09, 0.14, M.PLANK, ''); k.box(-0.146, -0.134, -0.08, 0.08, 0.09, 0.14, M.PLANK, ''); for (const y of [-0.06, 0.06]) k.beam([0.1, y, 0.09], [0.32, y, 0.085], 0.012); k.lump([-0.03, 0, 0.12], [0.1, 0.07, 0.055], 1, 0.15, 3, M.HAY); });
      });
      break;
    case 'stall':
      for (const [x, y] of [[-0.18, -0.1], [0.18, -0.1], [-0.18, 0.1], [0.18, 0.1]] as const) k.beam([x, y, -0.1], [x, y, y < 0 ? 0.27 : 0.33], 0.016);
      for (let i = 0; i < 6; i++) { const [a, b] = [-0.21 + i * 0.07, -0.14 + i * 0.07]; k.quad([a, -0.15, 0.245], [b, -0.15, 0.245], [b, 0.12, 0.345], [a, 0.12, 0.345], i % 2 ? M.PALE : M.CLOTH, { nv: 2 }).quad([a, -0.15, 0.215], [b, -0.15, 0.215], [b, -0.15, 0.245], [a, -0.15, 0.245], i % 2 ? M.PALE : M.CLOTH); }
      k.box(-0.17, 0.17, -0.1, 0.03, 0, 0.095, M.PLANK, 'b');
      for (let i = 0; i < 6; i++) k.lump([-0.13 + i * 0.052, -0.04 + 0.03 * Math.sin(i * 2), 0.105], [0.024, 0.028, 0.02], 0, 0.2, i, [M.BLOOM, M.HAY, M.LEAF][i % 3]!);
      break;
    case 'logs': for (let i = 0; i < 9; i++) { const row = i < 4 ? 0 : i < 7 ? 1 : 2; const c = (i - [0, 4, 7][row]!) * 0.046 + row * 0.023 - 0.07; k.beam([c, -0.075, 0.022 + row * 0.04], [c, 0.075, 0.022 + row * 0.04], 0.032, M.BARK, 6); } break;
    case 'bales': k.put(0, 0, 0, 0.2, () => { k.lathe(-0.03, 0, [[0.085, -0.02], [0.105, 0.04], [0.095, 0.1], [0.07, 0.15], [0.03, 0.215], [0, 0.23]], 11, M.HAY, 0.2).beam([-0.03, 0, 0.2], [-0.025, 0.004, 0.27], 0.008); k.box(0.085, 0.16, -0.06, 0.05, -0.02, 0.055, M.HAY, 'b'); }); break;
    case 'scarecrow':
      k.beam([0, 0, -0.05], [0, 0, 0.3], 0.013).beam([-0.1, 0, 0.215], [0.1, 0.01, 0.225], 0.011);
      // A coat over the sticks, straw at the cuffs, and a hat.
      k.lathe(0, 0, [[0.052, 0.09], [0.034, 0.2], [0.012, 0.245]], 7, M.CLOTH, 0.4);
      for (const s of [-1, 1]) k.box(Math.min(s * 0.02, s * 0.085), Math.max(s * 0.02, s * 0.085), -0.014, 0.02, 0.185, 0.24, M.CLOTH, '').lump([s * 0.1, 0.004, 0.215], [0.02, 0.014, 0.016], 0, 0.3, 5 + s, M.HAY);
      k.lump([0, 0, 0.278], [0.028, 0.027, 0.032], 1, 0.06, 3, M.HAY).lathe(0, 0, [[0.055, 0.294], [0.026, 0.302], [0.018, 0.34], [0, 0.345]], 9, M.BARK, 0.3);
      break;
    case 'flowers':
      // A bed with a kerb of stone all round, dark earth, and flowers in rows, each a tuft with its bloom.
      // (Its sides slope, so that the sky reaches them.)
      k.with((p) => [p[0] * (1 + (0.03 - p[2]) * 1.2), p[1] * (1 + (0.03 - p[2]) * 2.6), p[2]], () => {
        for (const t of [-1, 1]) k.box(-0.17, 0.17, t * 0.094 - 0.011, t * 0.094 + 0.011, -0.015, 0.03, M.STONE, 'b').box(t * 0.159 - 0.011, t * 0.159 + 0.011, -0.083, 0.083, -0.015, 0.03, M.STONE, 'b');
      });
      k.quad([-0.15, -0.085, 0.018], [0.15, -0.085, 0.018], [0.15, 0.085, 0.018], [-0.15, 0.085, 0.018], M.BARK);
      for (let i = 0; i < (fine ? 14 : 6); i++) {
        const [cols, rows] = fine ? [5, 3] : [3, 2];
        const [x, y] = [((i % cols) - (cols - 1) / 2) * (0.27 / cols) + 0.016 * (next() - 0.5), (Math.floor(i / cols) - (rows - 1) / 2) * (0.16 / rows) + 0.012 * (next() - 0.5)];
        const q = (fine ? 0.021 : 0.034) + 0.006 * next();
        k.lathe(x, y, [[q * 1.15, 0.012], [q, 0.02 + q], [0, 0.024 + q * 1.5]], 5, M.LEAF, -1);
        if (i % 4) k.lathe(x + 0.004, y, [[q * 0.75, 0.024 + q * 1.1], [q * 0.8, 0.026 + q * 1.6], [0, 0.028 + q * 2.1]], 5, M.BLOOM, -1);
      }
      break;
    case 'bench': k.box(-0.13, 0.13, -0.03, 0.03, 0.05, 0.063, M.PLANK, '').box(-0.13, 0.13, 0.03, 0.04, 0.075, 0.125, M.PLANK, ''); for (const x of [-0.1, 0.1]) k.box(x - 0.012, x + 0.012, -0.028, 0.04, -0.05, 0.12, M.BEAM, 'b'); break;
    case 'signpost': k.beam([0, 0, -0.1], [0.008, 0, 0.32], 0.02); for (const [z, a, l] of [[0.285, 0.3, 0.17], [0.235, 2.2, 0.15], [0.19, 4.1, 0.14]] as const) k.put(0, 0, z, a, () => { k.box(0.0, l, -0.006, 0.006, -0.02, 0.02, M.PLANK, '').tri([l, -0.006, -0.02], [l + 0.03, 0, 0], [l, -0.006, 0.02], M.PLANK).tri([l, 0.006, 0.02], [l + 0.03, 0, 0], [l, 0.006, -0.02], M.PLANK); }); break;
    case 'campfire':
      // Ash and embers in a ring of stones, and the wood on them, end to end over the middle.
      k.lathe(0, 0, [[0.125, 0.0], [0.1, 0.012], [0, 0.016]], fine ? 12 : 7, M.DARK, 0.3).lump([0, 0, 0.018], [0.05, 0.05, 0.022], 0, 0.25, 4, M.EMBER);
      for (let i = 0; i < (fine ? 9 : 6); i++) { const a = (i / (fine ? 9 : 6)) * 2 * Math.PI; const r = 0.024 + 0.008 * next(); k.lump([Math.cos(a) * 0.118, Math.sin(a) * 0.118, 0.01], [r * 1.2, r, r], 0, 0.25, i + 2, M.STONE, 1); }
      for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.4; k.beam([Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0.016], [-Math.cos(a) * 0.012, -Math.sin(a) * 0.012, 0.085], 0.019, i % 2 ? M.BARK : M.DARK, fine ? 5 : 4); }
      if (fine) for (let i = 0; i < 4; i++) k.beam([0.235 + i * 0.014, -0.055, 0.014 + (i % 2) * 0.022], [0.235 + i * 0.014, 0.055, 0.014 + (i % 2) * 0.022], 0.022, M.BARK, 5);
      break;
    case 'statue': k.box(-0.08, 0.08, -0.08, 0.08, -0.1, 0.04, M.STONE, 'b').box(-0.06, 0.06, -0.06, 0.06, 0.04, 0.13, M.PALE, 'b').lathe(0, 0, [[0.045, 0.13], [0.034, 0.2], [0.04, 0.27], [0.034, 0.31], [0.014, 0.325]], 9, M.PALE, 0.3).lump([0, 0, 0.35], [0.021, 0.022, 0.028], 1, 0.05, 1, M.PALE).beam([0.035, -0.01, 0.29], [0.05, -0.05, 0.19], 0.016, M.PALE, 5).beam([0.05, -0.05, 0.1], [0.05, -0.05, 0.36], 0.008, M.PALE); break;
  }
  return k.done(!fine);
}
