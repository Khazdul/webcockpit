// What stands in Rivendell and nowhere else, made by hand, and where it stands.

import { HIDES, Kit, M, type Model, type V, rand } from '../land/dusk/kit';
import { DX, DY, SPAN, rise } from '../land/crossing';
import { SPOT } from '../land/dusk/touch';
import { OUTSIDE, SIDE, T, type World, heightAt, terrainOf } from '../world';
import type { Hand } from './place';
import { CASCADES, CLASS, FALL, ROPE, aloft, lot, valleyOf, vineyard } from './rivendell-ground';

type Detail = 0 | 1 | 2;

/** The Bruinen comes over the moor's edge towards -y, out over a ledge and down into its pool: 0 is the pool's water. */
function greatFall(d: Detail): Model {
  const k = new Kit();
  const next = rand(41);
  const high = FALL.top - FALL.foot;
  // In four steps. Of each: its height, how far out the shelf begins behind, its lip and where the water comes down; its middle, half as wide; and the
  // strands the water parts into over the lip, across it (-1..1).
  const steps = [
    [high - 0.06, 1.02, 0.74, 0.42, 0, 0.60, [[-1, -0.26], [-0.3, 0.52], [0.44, 1]]],
    [high * 0.70, 0.50, 0.16, -0.12, -0.07, 0.74, [[-1, -0.62], [-0.5, 0.14], [0.08, 0.66], [0.80, 1]]],
    [high * 0.44, -0.04, -0.46, -0.76, 0.08, 0.78, [[-1, -0.30], [-0.36, 0.26], [0.42, 1]]],
    [high * 0.20, -0.70, -1.06, -1.42, -0.02, 0.92, [[-1, -0.70], [-0.58, -0.02], [-0.10, 0.46], [0.58, 1]]],
  ] as const;
  const lip = (s: number, x: number): number => 0.07 * Math.sin(x * 5.1 + s * 2.3) + 0.035 * Math.sin(x * 13 + s);
  steps.forEach(([z, back, front, foot, mid, wide, strands], s) => {
    const to = s < 3 ? steps[s + 1]![0] : -0.12, drop = z - to;
    // The rock it goes over: a shelf with a broken edge, wider than the water.
    const n = [14, 8, 4][d]!, half = wide + 0.32;
    for (let i = 0; i < n; i++) {
      const at = (q: number, y: number, h: number): V => { const x = -half + (2 * half * q) / n; return [mid + x, y + lip(s, x) + (d ? 0 : 0.03 * Math.sin(q * 9.1 + h * 5)), h]; };
      const part = (i * 3 + s) % 4 ? M.WET : M.ROCK;
      k.quad(at(i, front + 0.03, z - 0.035), at(i + 1, front + 0.03, z - 0.035), at(i + 1, back + 0.3, z - 0.03), at(i, back + 0.3, z - 0.03), part);
      k.quad(at(i, foot + 0.13, to - 0.1), at(i + 1, foot + 0.13, to - 0.1), at(i + 1, front + 0.03, z - 0.035), at(i, front + 0.03, z - 0.035), part);
    }
    // The water: still on the shelf, then over the lip in strands of their own width and length.
    strands.forEach(([from, till], a) => {
      const m = Math.max(2, Math.round((till - from) * [9, 5, 2][d]!)), rows = [5, 3, 1][d]!;
      const out = 0.06 * Math.sin(a * 2.7 + s * 1.9), long = 1 - 0.05 * ((a + s) % 2);
      const at = (i: number, j: number): [V, [number, number]] => {
        const q = from + ((till - from) * i) / m, side = (2 * i) / m - 1;
        // (j < 0: on the shelf, white where the water above came down on it. Down over the lip each strand draws in a little, and spreads at its foot.)
        const t = Math.max(0, j) / rows, draws = j < 0 ? 1.12 : 1.02 - 0.05 * Math.sin(Math.PI * Math.min(1, t * 1.15));
        const x = wide * ((from + till) / 2 + ((till - from) / 2) * side * draws) + 0.008 * Math.sin(j * 0.9 + q * 5);
        const y = j < -1 ? back + 0.26 : j < 0 ? (back + front) / 2 + 0.02 : front + out * t + (foot - front) * t ** 0.7;
        return [[mid + x, y + lip(s, x) * (j < 0 ? 0 : 1) - 0.035 * (1 - side * side), z - (drop * long + 0.02) * t ** 1.5], [q * wide * 1.25 + s * 0.37, j < -1 ? (s ? 0.34 : -0.2) : j < 0 ? (s ? 0.07 : -0.12) : 0.05 + drop * t * 0.95]];
      };
      for (let i = 0; i < m; i++) for (let j = -2; j < rows; j++) {
        const [p, q, u, w] = [at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), at(i, j)];
        k.tri(p[0], q[0], u[0], M.FALL, [p[1], q[1], u[1]], 0).tri(p[0], u[0], w[0], M.FALL, [p[1], u[1], w[1]], 0);
      }
    });
  });
  // Crags on both sides, no two alike, and half in the hill.
  for (const s of [-1, 1]) for (const [t, out, wide, tall] of (s < 0
    ? [[0.02, 1.12, 0.26, 0.4], [0.24, 1.2, 0.34, 0.66], [0.5, 1.08, 0.2, 0.34], [0.62, 1.24, 0.3, 0.55], [0.93, 0.98, 0.27, 0.36], [1.06, 1.3, 0.34, 0.26]]
    : [[0.05, 1.18, 0.3, 0.5], [0.36, 1.12, 0.26, 0.42], [0.55, 1.22, 0.32, 0.7], [0.82, 1.0, 0.24, 0.34], [0.98, 1.0, 0.32, 0.4]]) as readonly (readonly [number, number, number, number])[]) {
    k.lump([s * out, -0.72 + 1.5 * t, high * t - 0.12], [wide, wide * 0.9, tall], d ? 0 : 1, 0.17, Math.floor(next() * 99), t < 0.3 ? M.WET : M.ROCK, 0.72);
  }
  // Stones that part it, on the shelves and in the pool.
  for (const [x, y, z, q] of [[-0.44, -0.28, high * 0.44, 0.13], [0.36, -0.30, high * 0.44, 0.10], [0.48, 0.30, high * 0.70, 0.12], [-0.2, 0.84, high * 0.97, 0.10], [0.42, -0.98, high * 0.2, 0.12], [-0.62, -1.62, 0, 0.14], [0.55, -1.66, 0, 0.17], [0.1, -1.85, 0, 0.09]] as const) k.lump([x, y, z], [q * 1.3, q, q], 0, 0.22, Math.round(q * 900), M.WET, 1);
  return k.done(true);
}

/** The rill comes down the edge of a terrace: one white sheet over two ledges, wider at its foot, between stones with fern on them. As large and as high as greatFall, so that both are set alike. */
function cascade(d: Detail): Model {
  const k = new Kit();
  const high = FALL.top - FALL.foot;
  const line = [[1.0, 1.02, 0.40, 0.1], [0.42, 1.01, 0.42, 0.2], [0.16, 0.94, 0.45, 0.32], [-0.06, 0.60, 0.50, 0.5], [-0.34, 0.54, 0.56, 0.62], [-0.52, 0.18, 0.60, 0.82], [-0.86, 0.11, 0.68, 0.94], [-1.04, 0.03, 0.74, 1.06], [-1.5, 0.02, 0.60, 1.3]] as const;
  const m = d ? 2 : 6;
  const at = (j: number, i: number): [V, [number, number]] => {
    const [y, z, wide, down] = line[j]!, u = (2 * i) / m - 1, lip = 0.09 * Math.sin(u * 4.1 + j * 1.7);
    return [[u * wide * (1 + 0.16 * Math.sin(j * 2.9 + (u > 0 ? 2 : 0))) + 0.05 * Math.sin(j * 1.3), y + lip - 0.10 * u * u, z * high - 0.10 * u * u], [u * 0.95 + 0.12 * Math.sin(j * 2.1), 0.2 + down * 2.6 + 0.2 * Math.sin(u * 5 + j)]];
  };
  for (let j = 0; j + 1 < line.length; j++) for (let i = 0; i < m; i++) {
    const [a, b, c, e] = [at(j + 1, i), at(j + 1, i + 1), at(j, i + 1), at(j, i)];
    k.tri(a[0], b[0], c[0], M.FALL, [a[1], b[1], c[1]], 0.4).tri(a[0], c[0], e[0], M.FALL, [a[1], c[1], e[1]], 0.4);
  }
  const next = rand(77);
  for (const s of [-1, 1]) for (const [y, z, q] of [[0.55, 1.0, 0.24], [0.1, 0.92, 0.30], [-0.28, 0.55, 0.27], [-0.62, 0.2, 0.31], [-1.05, 0.02, 0.22], [-1.4, 0, 0.15]] as const) {
    const out = 0.62 + 0.22 * next() + (y < -0.5 ? 0.16 : 0);
    k.lump([s * out, y + 0.12 * (next() - 0.5), z * high - 0.05], [q * (1 + 0.4 * next()), q, q * high * 0.34], d ? 0 : 1, 0.2, Math.floor(next() * 99), next() < 0.4 ? M.WET : M.ROCK, 0.8);
    if (d < 2 && next() < 0.8) k.lump([s * (out + 0.26), y - 0.16, z * high + 0.1], [0.2, 0.18, 0.12 * high], 0, 0.3, Math.floor(next() * 99), M.LEAF);
  }
  for (const [x, y, z, q] of [[0.16, -0.36, 0.55, 0.10], [-0.3, -0.84, 0.12, 0.12], [0.34, -1.2, 0.02, 0.12]] as const) k.lump([x, y, z * high], [q * 1.3, q, q * 1.6], 0, 0.22, Math.round(q * 900), M.WET, 1);
  return k.done(true);
}

// (Along a room's side, which lies along x at y = 0; out is towards -y.)
/** The rim of a white floor: a flat kerb, and within it a stem that winds with leaves on both sides. */
function edge(d: Detail): Model {
  const k = new Kit();
  const z = 0.014;
  k.quad([-0.5, 0.002, z], [0.5, 0.002, z], [0.5, 0.04, z], [-0.5, 0.04, z], M.PALE, { nu: d ? 2 : 3 });
  if (d > 1) return k.done(true);
  const wind = (x: number): number => 0.088 + 0.012 * Math.sin(x * 4 * Math.PI);
  const n = d ? 6 : 12;
  for (let i = 0; i < n; i++) {
    const [a, b] = [i / n - 0.5, (i + 1) / n - 0.5];
    k.quad([a, wind(a) - 0.004, z], [b, wind(b) - 0.004, z], [b, wind(b) + 0.004, z], [a, wind(a) + 0.004, z], M.LEAF);
  }
  if (!d) for (let i = 0; i < 14; i++) {
    const x = (i + 0.5) / 14 - 0.5, y = wind(x), s = i % 2 ? 1 : -1;
    const [tx, ty] = [x + 0.03, y + s * 0.03];
    // (A leaf: two halves, pointed.)
    const [p, q, r, e]: V[] = [[x, y, z], [x + 0.021, y + s * 0.006, z + 0.002], [tx, ty, z], [x + 0.007, y + s * 0.021, z + 0.002]] as V[] as [V, V, V, V];
    if (s > 0) k.quad(p!, q!, r!, e!, M.LEAF); else k.quad(p!, e!, r!, q!, M.LEAF);
  }
  return k.done(true);
}
/** A balcony's side: slim posts with a rail, on a white wall that goes down into the cliff, with black flecks in it. 0 is the floor. */
function balcony(d: Detail): Model {
  const k = new Kit();
  k.box(-0.5, 0.5, -0.045, 0.03, -0.95, 0.012, M.PALE, 'b', d ? 1 : 3).box(-0.5, 0.5, -0.06, 0.036, 0.004, 0.026, M.PALE, 'b');
  k.box(-0.5, 0.5, -0.026, -0.002, 0.148, 0.166, M.PALE, '');
  const n = d > 1 ? 3 : 6;
  for (let i = 0; i <= n; i++) {
    const x = Math.max(-0.488, Math.min(0.488, i / n - 0.5));
    if (d) k.box(x - 0.008, x + 0.008, -0.022, -0.006, 0.02, 0.15, M.PALE, 'bt');
    else k.lathe(x, -0.014, [[0.013, 0.02], [0.007, 0.045], [0.0075, 0.12], [0.013, 0.15]], 5, M.PALE, 0.4);
  }
  if (d) return k.done(true, 1);
  const next = rand(7);
  for (let i = 0; i < 22; i++) {
    const [x, z, q] = [next() - 0.5, -0.06 - 0.8 * next(), 0.008 + 0.014 * next()];
    k.quad([x - q, -0.0465, z], [x - q * 0.2, -0.0465, z - q * 0.9], [x + q * 1.1, -0.0465, z + q * 0.2], [x + q * 0.1, -0.0465, z + q], M.DARK);
  }
  return k.done(false, 1);
}
/** Over the Bruinen: one thin curve of stone from bank to bank, with no rails. */
function bridge(d: Detail): Model {
  const k = new Kit();
  const n = [22, 10, 6][d]!;
  const top = (x: number): number => rise('elf', 'alone', x);
  const half = (x: number): number => 0.1 + 0.075 * (x / SPAN) ** 4;
  const thick = (x: number): number => 0.02 + 0.1 * (x / SPAN) ** 4;
  for (let i = 0; i < n; i++) {
    const [a, b] = [SPAN * ((2 * i) / n - 1), SPAN * ((2 * (i + 1)) / n - 1)];
    const at = (x: number, s: number, low: boolean): V => [x, s * (half(x) - (low ? 0.02 : 0)), top(x) - (low ? thick(x) : 0)];
    k.quad(at(a, -1, false), at(b, -1, false), at(b, 1, false), at(a, 1, false), M.PALE, { soft: 0.5 });
    k.quad(at(a, -1, true), at(b, -1, true), at(b, -1, false), at(a, -1, false), M.PALE, { soft: 0.5 }).quad(at(b, 1, true), at(a, 1, true), at(a, 1, false), at(b, 1, false), M.PALE, { soft: 0.5 });
    if (d < 2) k.quad(at(a, 1, true), at(b, 1, true), at(b, -1, true), at(a, -1, true), M.PALE, { soft: 0.5 });
    // (A thin line of gold along each edge, or it would be lost against the pale water.)
    if (!d) for (const s of [-1, 1]) { const p = (x: number, e: number): V => [x, s * (half(x) - e), top(x) + 0.0015]; if (s < 0) k.quad(p(a, 0.018), p(b, 0.018), p(b, 0.026), p(a, 0.026), M.GOLD); else k.quad(p(a, 0.026), p(b, 0.026), p(b, 0.018), p(a, 0.018), M.GOLD); }
  }
  return k.done(true, 1);
}

/** The court's floor round its fountain: rings, and a star of long petals between them. */
function rings(d: Detail): Model {
  const k = new Kit();
  const n = [48, 24, 16][d]!, z = 0.013;
  const flat = (r0: number, r1: number, part: number, up = z): void => {
    for (let i = 0; i < n; i++) {
      const at = (t: number, r: number): V => [Math.cos((t / n) * 2 * Math.PI) * r, Math.sin((t / n) * 2 * Math.PI) * r, up];
      k.quad(at(i, r0), at(i, r1), at(i + 1, r1), at(i + 1, r0), part);
    }
  };
  flat(0.3, 0.46, M.PALE);
  flat(0.46, 0.485, M.GOLD);
  flat(0.86, 0.885, M.GOLD);
  flat(0.885, 0.95, M.PALE);
  for (let i = 0; i < 16; i++) {
    const t = (i / 16) * 2 * Math.PI, wide = i % 2 ? 0.045 : 0.07, far = i % 2 ? 0.72 : 0.845;
    const at = (r: number, q: number): V => [Math.cos(t) * r - Math.sin(t) * q, Math.sin(t) * r + Math.cos(t) * q, z];
    k.quad(at(0.5, 0), at(0.62, -wide), at(far, 0), at(0.62, wide), i % 2 ? M.PALE : M.CLOTH);
  }
  return k.done(true);
}
/** The fountain: a wide low basin of marble, the Lord of Waters in green copper on a rock in it, a crystal in his raised hand and water from his shell. */
function fountain(d: Detail): Model {
  const k = new Kit();
  const n = [36, 20, 12][d]!;
  k.lathe(0, 0, [[0.345, -0.06], [0.345, 0.018], [0.315, 0.024], [0.3, 0.062], [0.325, 0.074], [0.325, 0.088], [0.272, 0.088], [0.262, 0.05]], n, M.PALE, 0.7);
  k.lathe(0, 0, [[0.27, 0.064], [0, 0.064]], n, M.WATER, 1);
  if (d < 2) k.lathe(0, 0, [[0.3, 0.0885], [0.292, 0.0895]], n, M.GOLD, 1);
  // The rock he stands on, and waves of copper about his feet.
  for (const [x, y, q] of [[0, 0, 0.085], [0.06, -0.03, 0.05], [-0.055, 0.03, 0.055], [-0.03, -0.06, 0.045]] as const) k.lump([x, y, 0.06], [q, q, q * 0.95], d ? 0 : 1, 0.18, Math.round(q * 999), M.WET, 0.8);
  k.lathe(0, 0, [[0.072, 0.12], [0.05, 0.15], [0.043, 0.2], [0.036, 0.27], [0.046, 0.335], [0.05, 0.365], [0.02, 0.392], [0.014, 0.405]], d ? 8 : 14, M.CLOTH, 0.35);
  // His cloak goes out behind him as a wave does.
  if (d < 2) for (let i = 0; i < 6; i++) {
    const at = (q: number, z: number): V => { const t = (q / 6) * Math.PI, r = 0.052 + 0.085 * (1 - z) ** 2 + 0.008 * Math.sin(q * 3); return [Math.cos(t) * r, Math.sin(t) * r + 0.004, 0.13 + 0.235 * z]; };
    for (let j = 0; j < 4; j++) k.quad(at(i, j / 4), at(i + 1, j / 4), at(i + 1, (j + 1) / 4), at(i, (j + 1) / 4), M.CLOTH, { soft: 0.4 });
  }
  k.lump([0, -0.002, 0.428], [0.021, 0.023, 0.028], d ? 0 : 1, 0.04, 3, M.CLOTH).lump([0, -0.018, 0.402], [0.015, 0.014, 0.03], 0, 0.1, 5, M.CLOTH);
  if (!d) for (let i = 0; i < 7; i++) { const t = (i / 7) * 2 * Math.PI; k.beam([Math.cos(t) * 0.017, Math.sin(t) * 0.017, 0.446], [Math.cos(t) * 0.025, Math.sin(t) * 0.025, 0.474], 0.005, M.CLOTH, 3); }
  // One arm up with the crystal, the other down with the shell.
  k.beam([0.043, 0, 0.35], [0.085, -0.014, 0.41], 0.017, M.CLOTH, 5).beam([0.085, -0.014, 0.41], [0.088, -0.016, 0.475], 0.013, M.CLOTH, 5);
  k.lathe(0.088, -0.016, [[0.004, 0.478], [0.022, 0.505], [0.004, 0.55]], 6, M.LAMP, 0.9);
  k.beam([-0.043, 0, 0.35], [-0.075, -0.04, 0.3], 0.017, M.CLOTH, 5).beam([-0.075, -0.04, 0.3], [-0.06, -0.085, 0.285], 0.013, M.CLOTH, 5);
  k.lathe(-0.055, -0.095, [[0.008, 0.268], [0.03, 0.282], [0.036, 0.296], [0.02, 0.29]], 9, M.GOLD, 0.5);
  // Its water falls still, in threads.
  if (d < 2) for (const [x, y, t, z] of [[-0.055, -0.125, -1.57, 0.29], [-0.088, -0.105, -2.6, 0.29], [0.075, 0.035, 0.45, 0.12], [-0.07, 0.05, 2.5, 0.12]] as const) {
    const out = [Math.cos(t), Math.sin(t)] as const, wide = 0.011, drop = z - 0.066, far = 0.03 + drop * 0.32;
    const at = (q: number, s: number): V => [x + out[0] * far * q - out[1] * wide * s, y + out[1] * far * q + out[0] * wide * s, z - drop * q * q];
    for (let i = 0; i < 5; i++) {
      const [p, q] = [i / 5, (i + 1) / 5];
      const uv = (v: number, s: number): readonly [number, number] => [0.5 + s * 0.06, 0.12 + v * 0.2];
      k.tri(at(q, -1), at(q, 1), at(p, 1), M.FALL, [uv(q, -1), uv(q, 1), uv(p, 1)], 0.4).tri(at(q, -1), at(p, 1), at(p, -1), M.FALL, [uv(q, -1), uv(p, 1), uv(p, -1)], 0.4);
    }
  }
  k.gleam(0.088, -0.016, 0.51, 0.3);
  return k.done(true);
}

/** A lamp of the Elves: a stem that bends over as a snowdrop's does, and the light hangs from it, towards -y. */
function lamp(d: Detail): Model {
  const k = new Kit();
  const at = (t: number): V => [0, t < 0.6 ? 0 : -0.075 * Math.sin(((t - 0.6) / 0.4) * Math.PI * 0.62), 0.33 * Math.min(1, t / 0.8) - (t > 0.8 ? 0.02 * ((t - 0.8) / 0.2) ** 2 : 0)];
  const n = d ? 4 : 10;
  k.lathe(0, 0, [[0.03, -0.04], [0.03, 0.008], [0.012, 0.02]], d ? 6 : 10, M.PALE, 0.5);
  for (let i = 0; i < n; i++) k.beam(at(i / n), at((i + 1) / n), 0.011 - 0.004 * (i / n), M.PALE, d ? 3 : 5);
  const [, y, z] = at(1);
  k.lathe(0, y, [[0.006, z + 0.004], [0.028, z - 0.012], [0.03, z - 0.02], [0.022, z - 0.018]], d ? 6 : 9, M.GOLD, 0.5);
  k.lathe(0, y, [[0, z - 0.078], [0.017, z - 0.062], [0.024, z - 0.038], [0.02, z - 0.016]], d ? 6 : 9, M.LAMP, 0.3);
  if (!d) for (const s of [-1, 1]) k.quad([0, 0, 0.17], [s * 0.022, -0.006, 0.2], [s * 0.026, -0.004, 0.235], [s * 0.003, 0, 0.2], M.LEAF).quad([s * 0.003, 0, 0.2], [s * 0.026, -0.004, 0.235], [s * 0.022, -0.006, 0.2], [0, 0, 0.17], M.LEAF);
  k.gleam(0, y, z - 0.04, 0.2);
  return k.done(true);
}
/** The hearth of the Hall of Fire, that never goes out: a half round of white stone against the wall (y = 0; the hall is towards -y), a bed of embers, and an arch over it. */
function hearth(d: Detail): Model {
  const k = new Kit();
  const n = d ? 8 : 16;
  const at = (t: number, [r, z]: readonly [number, number]): V => [-Math.cos(t * Math.PI) * r, -Math.sin(t * Math.PI) * r, z];
  const rings = [[0.27, -0.05], [0.27, 0.05], [0.255, 0.062], [0.205, 0.062], [0.195, 0.03]] as const;
  for (let i = 0; i < n; i++) {
    const [a, b] = [i / n, (i + 1) / n];
    for (let j = 0; j + 1 < rings.length; j++) k.quad(at(a, rings[j]!), at(b, rings[j]!), at(b, rings[j + 1]!), at(a, rings[j + 1]!), M.PALE, { soft: 0.7 });
    k.tri(at(a, [0.2, 0.034]), at(b, [0.2, 0.034]), [0, 0, 0.05], M.EMBER);
  }
  const next = rand(12);
  for (let i = 0; i < (d ? 5 : 13); i++) { const [t, r] = [0.1 + 0.8 * next(), 0.15 * Math.sqrt(next())], p = at(t, [r + 0.015, 0.045]); k.lump(p, [0.034, 0.028, 0.011], 0, 0.3, i, M.EMBER); }
  k.beam([-0.12, -0.05, 0.075], [0.1, -0.1, 0.085], 0.026, M.EMBER, 5).beam([-0.05, -0.13, 0.07], [0.08, -0.03, 0.105], 0.022, M.EMBER, 5);
  // The wall behind it, and the arch on two slim pillars.
  k.box(-0.3, 0.3, 0, 0.05, -0.05, 0.3, M.PALE, 'b', d ? 1 : 3).box(-0.325, 0.325, -0.03, 0.055, 0.3, 0.325, M.PALE, '');
  for (const s of [-1, 1]) k.lathe(s * 0.285, -0.02, [[0.03, -0.05], [0.026, 0.02], [0.016, 0.05], [0.015, 0.25], [0.028, 0.29], [0.03, 0.3]], d ? 6 : 9, M.PALE, 0.5).lathe(s * 0.285, -0.02, [[0.022, 0.325], [0.028, 0.345], [0, 0.4]], 6, M.GOLD, 0.4);
  k.gleam(0, -0.1, 0.09, 0.42);
  return k.done(true);
}

/** A floor within the Last Homely House: light oak laid in a herringbone, and round each room a thin line of pale stone. */
const parquet = (z: number) => (d: Detail): Model => {
  const k = new Kit();
  const e = 0.476;
  if (d) k.quad([-e, -e, z], [e, -e, z], [e, e, z], [-e, e, z], M.OAK, { nu: 5, nv: 5 });
  else for (let i = 0; i < 6; i++) {
    // (Boards aslant, the other way in every other row: it is the wood's own lines that are turned.)
    const [a, b] = [-e + (i * e) / 3, -e + ((i + 1) * e) / 3], turn = i % 2 ? 0.8 : -0.8, [c, n] = [Math.cos(turn), Math.sin(turn)];
    const uv = (x: number, y: number): readonly [number, number] => [c * x - n * y + i * 0.37, n * x + c * y];
    for (let h = 0; h < 3; h++) {
      const [p, q] = [-e + (h * 2 * e) / 3, -e + ((h + 1) * 2 * e) / 3];
      k.tri([a, p, z], [b, p, z], [b, q, z], M.OAK, [uv(a, p), uv(b, p), uv(b, q)]).tri([a, p, z], [b, q, z], [a, q, z], M.OAK, [uv(a, p), uv(b, q), uv(a, q)]);
    }
  }
  for (const s of [-1, 1]) {
    const [p, q] = s < 0 ? [-0.5, -e] : [e, 0.5];
    k.quad([-0.5, p, z], [0.5, p, z], [0.5, q, z], [-0.5, q, z], M.PALE, { nu: d ? 1 : 3 }).quad([p, -e, z], [q, -e, z], [q, e, z], [p, e, z], M.PALE, { nv: d ? 1 : 3 });
  }
  return k.done(true);
};
/** The house's outer side: slim white columns with a light beam over them, and no roof; `way`: open in the middle, where one goes in and out. */
const columns = (way: boolean) => (d: Detail): Model => {
  const k = new Kit();
  const high = 0.27;
  k.box(-0.5, 0.5, -0.035, 0.03, -0.3, 0.026, M.PALE, 'b');
  for (const x of way ? [-0.488, -0.3, 0.3, 0.488] : [-0.488, -0.244, 0, 0.244, 0.488]) {
    if (d) k.box(x - 0.017, x + 0.017, -0.017, 0.017, 0.026, high, M.PALE, 'bt');
    else k.lathe(x, 0, [[0.027, 0.026], [0.026, 0.038], [0.016, 0.052], [0.0135, 0.21], [0.02, 0.236], [0.027, 0.252], [0.027, high]], 7, M.PALE, 0.5);
  }
  for (const [a, b] of way ? [[-0.505, -0.28], [0.28, 0.505]] : [[-0.505, 0.505]]) k.box(a!, b!, -0.027, 0.027, high, high + 0.03, M.PALE, '');
  if (!d) for (const [a, b] of way ? [[-0.505, -0.28], [0.28, 0.505]] : [[-0.505, 0.505]]) k.box(a!, b!, -0.031, 0.031, high + 0.018, high + 0.024, M.GOLD, '');
  return k.done(!!d);
};
/** The hallway's carpet, along x from side to side; `end`: it ends within the room, towards -x. */
const runner = (end: boolean) => (_: Detail): Model => {
  const k = new Kit();
  const z = 0.036, a = end ? -0.4 : -0.5;
  k.quad([a, -0.17, z], [0.5, -0.17, z], [0.5, 0.17, z], [a, 0.17, z], M.CLOTH, { nu: 2 });
  for (const s of [-1, 1]) k.quad([a, s * 0.145 - 0.009, z + 0.002], [0.5, s * 0.145 - 0.009, z + 0.002], [0.5, s * 0.145 + 0.009, z + 0.002], [a, s * 0.145 + 0.009, z + 0.002], M.GOLD);
  if (end) k.quad([a + 0.016, -0.136, z + 0.002], [a + 0.034, -0.136, z + 0.002], [a + 0.034, 0.136, z + 0.002], [a + 0.016, 0.136, z + 0.002], M.GOLD);
  return k.done(true);
};
/** A long table with chairs on both sides, along x; `half`: its length, `n`: chairs a side. */
const table = (half: number, n: number) => (d: Detail): Model => {
  const k = new Kit();
  k.box(-half, half, -0.055, 0.055, 0.088, 0.102, M.PLANK, '');
  for (const x of [0.06 - half, half - 0.06]) k.box(x - 0.014, x + 0.014, -0.04, 0.04, 0.01, 0.088, M.BEAM, 'bt');
  if (d < 2) k.box(0.06 - half, half - 0.06, -0.02, 0.02, 0.102, 0.1035, M.CLOTH, 'b');
  if (d) return k.done(true);
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * 1.94 * half, y = s * 0.09;
    k.box(x - 0.024, x + 0.024, y - 0.02, y + 0.02, 0.018, 0.056, M.BEAM, 'b').box(x - 0.024, x + 0.024, y + s * 0.02 - 0.004, y + s * 0.02 + 0.004, 0.05, 0.13, M.BEAM, 'b');
  }
  return k.done(false);
};
/** Shelves of books against a wall (y = 0; the room is towards -y). */
function shelves(d: Detail): Model {
  const k = new Kit();
  for (const [a, b] of [[-0.42, -0.145], [-0.135, 0.135], [0.145, 0.42]] as const) {
    k.box(a, b, -0.075, 0, 0.01, 0.25, M.PLANK, 'b');
    if (!d) for (const z of [0.035, 0.105, 0.175]) k.quad([a + 0.014, -0.0765, z], [b - 0.014, -0.0765, z], [b - 0.014, -0.0765, z + 0.052], [a + 0.014, -0.0765, z + 0.052], M.PAGES);
    else k.quad([a + 0.014, -0.0765, 0.03], [b - 0.014, -0.0765, 0.03], [b - 0.014, -0.0765, 0.23], [a + 0.014, -0.0765, 0.23], M.PAGES);
  }
  return k.done(true);
}
/** A narrow case beside a doorway, books on both sides (y = 0 its middle). */
function stack(d: Detail): Model {
  const k = new Kit();
  k.box(-0.095, 0.095, -0.036, 0.036, 0.01, 0.25, M.PLANK, 'b');
  for (const s of [-1, 1]) for (const [z, high] of d ? [[0.03, 0.2]] : [[0.035, 0.052], [0.105, 0.052], [0.175, 0.052]]) k.quad([s * 0.083, s * 0.0375, z!], [s * -0.083, s * 0.0375, z!], [s * -0.083, s * 0.0375, z! + high!], [s * 0.083, s * 0.0375, z! + high!], M.PAGES);
  return k.done(true);
}
/** One of the carven pillars along the Hall of Fire. */
function pillar(d: Detail): Model {
  const k = new Kit();
  k.lathe(0, 0, [[0.05, 0], [0.05, 0.03], [0.03, 0.05], [0.026, 0.3], [0.04, 0.345], [0.052, 0.375], [0.052, 0.39], [0, 0.392]], d ? 6 : 10, M.PALE, 0.5);
  if (!d) k.lathe(0, 0, [[0.034, 0.3], [0.041, 0.306], [0.034, 0.312]], 10, M.GOLD, 0.5);
  return k.done(true);
}

/** A floor of boards from side to side of its room, up in a tree. */
function deck(d: Detail): Model {
  const k = new Kit();
  const next = rand(23), n = d > 1 ? 4 : 8, m = d ? 2 : 4;
  for (let i = 0; i < n; i++) {
    const [a, b] = [i / n - 0.5, (i + 1) / n - 0.5];
    const gap = d ? 0.002 : 0.004, z = d ? 0.024 : 0.015 + 0.003 * next(), cut = d ? 9 : Math.floor(next() * m);
    for (let j = 0; j < m; j++) {
      const [p, q] = [j / m - 0.5, (j + 1) / m - 0.5];
      k.quad([p + (j === cut && j ? 0.005 : 0), a + gap, z], [q, a + gap, z], [q, b - gap, z], [p + (j === cut && j ? 0.005 : 0), b - gap, z], M.PLANK);
    }
  }
  // (Dark between them; from afar it would only come through them.)
  if (!d) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) k.quad([i / 4 - 0.5, j / 4 - 0.5, 0.011], [(i + 1) / 4 - 0.5, j / 4 - 0.5, 0.011], [(i + 1) / 4 - 0.5, (j + 1) / 4 - 0.5, 0.011], [i / 4 - 0.5, (j + 1) / 4 - 0.5, 0.011], M.DARK);
  // Where one room ends and the next begins.
  const rim = d ? 0.03 : 0.0195;
  for (const e of [-0.5, 0.485]) k.quad([-0.5, e, rim], [0.5, e, rim], [0.5, e + 0.015, rim], [-0.5, e + 0.015, rim], M.BARK, { nu: 4 }).quad([e, -0.5, rim], [e + 0.015, -0.5, rim], [e + 0.015, 0.5, rim], [e, 0.5, rim], M.BARK, { nv: 4 });
  return k.done(true);
}
/** Where the boards end: the living bough they rest on, with leaves on it. */
function bough(d: Detail): Model {
  const k = new Kit();
  const at = (t: number): V => [t - 0.5, -0.02 + 0.014 * Math.sin(t * 9), 0.014 + 0.01 * Math.sin(t * 14 + 1)];
  const n = d ? 3 : 7;
  for (let i = 0; i < n; i++) k.beam(at(i / n), at((i + 1) / n), 0.036 + 0.008 * Math.sin(i * 2.3), M.BARK, d ? 4 : 6);
  if (d < 2) for (let i = 0; i < 5; i++) { const t = 0.1 + i * 0.2; k.lump([t - 0.5, -0.06 - 0.02 * Math.sin(i * 5), 0.0], [0.075, 0.05, 0.045], d ? 0 : 1, 0.3, i + 3, M.LEAF); }
  return k.done(!!d);
}
/** The same where one could fall: slim posts of the tree's own shoots, and two ropes. */
function twigs(d: Detail): Model {
  const k = new Kit();
  const n = 4;
  for (let i = 0; i <= n; i++) { const x = i / n - 0.5; k.beam([x, 0.004, 0], [x + 0.012 * Math.sin(i * 3), 0.0, 0.14], 0.012, M.BARK, d ? 3 : 5); }
  for (const z of [0.075, 0.128]) for (let i = 0; i < n; i++) {
    const [a, b] = [i / n - 0.5, (i + 1) / n - 0.5], low = z - 0.012;
    k.beam([a, 0, z], [(a + b) / 2, 0, low], 0.006, M.HAY, 3).beam([(a + b) / 2, 0, low], [b, 0, z], 0.006, M.HAY, 3);
  }
  return k.done(!!d);
}
/** So long is the rope bridge. */
const HANGS = 1.9;
/** It hangs down between its ends, along x. */
function rope(d: Detail): Model {
  const k = new Kit();
  const half = HANGS / 2, n = d ? 14 : 30;
  const low = (x: number): number => 0.035 - 0.13 * (1 - (x / half) ** 2);
  for (let i = 0; i < n; i++) {
    const [a, b] = [HANGS * (i / n) - half, HANGS * ((i + 1) / n) - half], g = 0.006;
    k.quad([a + g, -0.085, low(a)], [b - g, -0.085, low(b)], [b - g, 0.085, low(b)], [a + g, 0.085, low(a)], M.PLANK).quad([b - g, -0.085, low(b) - 0.008], [a + g, -0.085, low(a) - 0.008], [a + g, 0.085, low(a) - 0.008], [b - g, 0.085, low(b) - 0.008], M.PLANK);
  }
  const m = d ? 6 : 12;
  for (const s of [-1, 1]) for (let i = 0; i < m; i++) {
    const [a, b] = [HANGS * (i / m) - half, HANGS * ((i + 1) / m) - half];
    k.beam([a, s * 0.1, low(a) + 0.13], [b, s * 0.1, low(b) + 0.13], 0.009, M.HAY, 3).beam([a, s * 0.09, low(a)], [b, s * 0.09, low(b)], 0.01, M.HAY, 3);
    if (!d) k.beam([a, s * 0.09, low(a)], [a, s * 0.1, low(a) + 0.13], 0.005, M.HAY, 3);
  }
  for (const x of [-half, half]) for (const s of [-1, 1]) k.beam([x, s * 0.1, -0.1], [x, s * 0.1, 0.2], 0.022, M.BARK, 5);
  return k.done(!!d);
}

/** Ivy on a row of arches (y = 0, along x): up the one post and out along the top, thinner as it goes, with a few pale flowers. */
function ivy(d: Detail): Model {
  const k = new Kit();
  const next = rand(29), n = d ? 6 : 15;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), up = Math.min(1, t / 0.35), out = Math.max(0, (t - 0.35) / 0.65), thin = (d ? 1.35 : 1) * (1 - 0.55 * out);
    const [p, q] = [next() - 0.5, next() - 0.5];
    k.lump([-0.49 + 0.72 * out + 0.03 * p, 0.03 * q, 0.03 + 0.32 * up - 0.05 * out * next()], [0.055 * thin * (1 + 0.5 * out), 0.042 * thin, 0.05 * thin], d ? 0 : 1, 0.3, i + 2, !d && i % 5 === 3 ? M.BLOOM : M.LEAF, 0.6);
  }
  // (And some that hangs.)
  if (!d) for (let i = 0; i < 5; i++) { const x = -0.36 + 0.14 * i + 0.05 * next(), l = 0.05 + 0.08 * next(); k.lump([x, 0.012 * (i % 2 ? 1 : -1), 0.32 - l], [0.018, 0.014, l], 0, 0.3, i + 40, M.LEAF, 0.6); }
  return k.done(true);
}
/** Rows of vines through a cell, along x, on low walls of loose white stone; `old`: nobody has cut them for long, and some are gone. */
const vines = (old: boolean) => (d: Detail): Model => {
  const k = new Kit();
  const next = rand(old ? 61 : 17);
  for (const y of [-0.31, 0.02, 0.35]) {
    const n = d ? 4 : 8;
    for (let i = 0; i < n; i++) {
      const [x, gone] = [(i + 0.5) / n - 0.5, old && next() < 0.38], [p, q, r] = [next(), next(), next()];
      if (gone) continue;
      const wide = 0.62 / n * (old ? 0.75 + 0.7 * p : 1), high = old ? 0.05 + 0.05 * q : 0.082 + 0.014 * q;
      k.lump([x + (old ? 0.05 * (p - 0.5) : 0), y + (old ? 0.09 : 0.015) * (r - 0.5), high * 0.95], [wide, old ? 0.055 + 0.03 * r : 0.05, high], d || old ? 0 : 1, 0.24, Math.floor(p * 999), M.LEAF, 0.6);
    }
    if (d > 1) continue;
    for (let i = 0; i <= (old ? 2 : 4); i++) { const x = i / (old ? 2 : 4) - 0.5, lean = old ? 0.05 * (next() - 0.5) : 0; k.beam([x, y, -0.03], [x + lean, y + lean, old ? 0.12 : 0.17], 0.01, M.BEAM, 3); }
    // (The wall that holds the tier, on its lower side.)
    if (!old) { const a = -0.5 + 0.34 * next(); for (const [p, q] of [[-0.5, a], [a + 0.05, a + 0.6]] as const) if (q - p > 0.08) k.box(p, Math.min(0.5, q), y - 0.098, y - 0.078, -0.05, 0.02, M.STONE, 'bn'); }
    else for (let i = 0; i < 2; i++) { const [x, q] = [next() - 0.5, next()]; k.lump([x, y - 0.09, 0.01], [0.04 + 0.03 * q, 0.022, 0.022], 0, 0.3, Math.floor(q * 99), M.STONE); }
  }
  return k.done(true);
};

export const MODELS: Readonly<Record<string, (d: Detail) => Model>> = { greatFall, cascade, edge, balcony, bridge, rings, fountain, lamp, hearth, parquet: parquet(0.02), parquetOn: parquet(0.05), columns: columns(false), columnsOpen: columns(true), runner: runner(false), runnerEnd: runner(true), table: table(0.36, 5), tableShort: table(0.145, 2), shelves, stack, pillar, deck, bough, twigs, rope, ivy, vines: vines(false), oldVines: vines(true) };

/** The corner of the fountain's room (8006) towards the court's middle. */
const COURT = { x: 391, y: -21 } as const;
/** As a side is turned whose out is -y: N S E W. */
const OUT = [Math.PI, 0, Math.PI / 2, -Math.PI / 2] as const;
/** The Elves' white skin (land/dusk/glsl.ts SKINS). */
const ELVEN = 6;
/** Rain and snow do not reach what stands under Elrond's colonnades (`Hand`). */
const INDOORS = 2;
const [SILVER, BRONZE, LEAF] = [7, 17, 18];

/** How far the vines' rows bend from a straight line. */
const BEND = 0.26;
export function builds(o: World, hand: Hand): void {
  if (!valleyOf(o.map)) return;
  const { map } = o;
  const at = (x: number, y: number): number => o.room[(y - o.y0) * o.w + x - o.x0] ?? -1;
  hand.add('greatFall', FALL.x, FALL.y, 0, [FALL.foot, 0]);
  for (const { x, y, turn, size } of CASCADES) {
    // (From the ground behind it to the ground before it.)
    const to = (d: number): number => heightAt(o, x - Math.sin(turn) * d * size, y + Math.cos(turn) * d * size);
    const foot = to(-1.35) - 0.02;
    hand.add('cascade', x, y, turn, [foot, 0], { size, high: Math.max(0.12, (to(0.9) - foot + 0.03) / (FALL.top - FALL.foot)) });
  }
  // The fountain stands where the court's four middle rooms meet: nobody's way goes there.
  hand.spot(COURT.x, COURT.y, 0, 0.4, 0.4, SPOT.ROUND, 0.55);
  hand.spot(COURT.x, COURT.y, 0, 1.15, 1.15, SPOT.GLOW, 0.6, 1);
  hand.add('rings', COURT.x, COURT.y, 0, 'lies', { skin: ELVEN });
  for (let y = -18; y <= -11; y++) for (let x = 380; x <= 391; x++) {
    const is = vineyard(x, y);
    // (The rows go with the hill, in long bends; beside a room they come in straight.)
    if (is && at(x, y) < 0) hand.add(is === 1 ? 'vines' : 'oldVines', x + 0.5, y + 0.5 + BEND * Math.sin((x + 0.5) * 0.52 + 0.6), (is === 2 && (x * 7 + y * 3) % 2 ? Math.PI : 0) + Math.atan(BEND * 0.52 * Math.cos((x + 0.5) * 0.52 + 0.6)), 'lies');
  }
  // From the oak to the beech, past the house that hangs there.
  hand.add('rope', ROPE.x, ROPE.y, Math.PI / 2, [heightAt(o, 372.5, -5.5), 0]);
  hand.add('fountain', COURT.x, COURT.y, 0, 'stands', { skin: ELVEN, seed: 1 });
  const white = (r: number): boolean => r >= 0 && o.inside[r] === OUTSIDE && terrainOf(o, r) === T.CITY;
  const lights = new Set(LAMPS.map(([id, corner]) => id * 4 + corner));
  const light = (x: number, y: number, turn: number, how: 'stands' | readonly [number, number]): void => {
    hand.add('lamp', x, y, turn, how, { skin: ELVEN, seed: 1 });
    hand.spot(x + Math.sin(turn) * 0.09, y - Math.cos(turn) * 0.09, 0, 0.8, 0.8, SPOT.GLOW, 0.6, 1);
  };
  for (let r = 0; r < map.roomCount; r++) {
    if (map.z[r] !== 0) continue;
    for (const corner of [0, 1, 2, 3]) if (lights.has(map.extId[r]! * 4 + corner)) {
      const [sx, sy] = [corner & 1 ? 1 : -1, corner & 2 ? 1 : -1];
      // (It leans over the room.)
      light(map.x[r]! + 0.5 + sx * 0.43, map.y[r]! + 0.5 + sy * 0.43, Math.atan2(-sx, sy), 'stands');
    }
    if (aloft(map.x[r]!, map.y[r]!)) {
      const [x, y] = [map.x[r]! + 0.5, map.y[r]! + 0.5];
      hand.add('deck', x, y, y < -7 ? 0 : Math.PI / 2, 'lies');
      for (let d = 0; d < 4; d++) {
        const to = at(map.x[r]! + DX[d]!, map.y[r]! + DY[d]!);
        const out = to < 0 || !aloft(map.x[to]!, map.y[to]!);
        const put = (name: string): void => hand.add(name, x + DX[d]! * 0.5, y + DY[d]! * 0.5, OUT[d]!, 'lies');
        if (out) put('bough');
        // (Once between two rooms, and houses have walls of their own.)
        if (o.inside[r] === OUTSIDE && (o.side[r * 4 + d]! & 7) === SIDE.WALL && (out || (o.inside[to] === OUTSIDE && r < to))) put('twigs');
      }
    }
    if (map.extId[r] === HALL_OF_FIRE) {
      const [x, y] = [map.x[r]! + 0.93, map.y[r]! + 0.5];
      hand.add('hearth', x, y, -Math.PI / 2, 'stands', { skin: ELVEN, seed: 1 });
      hand.spot(x, y, 0, 0.36, 0.36, SPOT.ROUND, 0.6);
      hand.spot(x - 0.12, y, 0, 1.5, 1.5, SPOT.GLOW, 1, 1);
    }
    if (!white(r)) continue;
    const [x, y] = [map.x[r]!, map.y[r]!];
    const is = CLASS.get(map.extId[r]!);
    if (map.extId[r] === PIER || is === 'bridge') continue;
    const within = (is === 'house' || is === 'wood') && homely(x, y);
    if (within) {
      // (Beside the hill the ground is not even, and comes up through a thin floor when it is drawn in larger pieces.)
      const h = [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]].map(([u, v]) => heightAt(o, x + u!, y + v!));
      hand.add(Math.max(...h) - Math.min(...h) > 0.04 ? 'parquetOn' : 'parquet', x + 0.5, y + 0.5, 0, 'lies', { skin: ELVEN, seed: INDOORS });
      furnish(o, hand, r);
    }
    for (let d = 0; d < 4; d++) {
      const to = at(x + DX[d]!, y + DY[d]!);
      if (white(to)) {
        // Living walls: ivy on every other row of arches or so.
        if (r < to && [r, to].every((q, i) => (o.side[q * 4 + (d ^ i)]! & 7) === SIDE.WALL) && lot(x, y, d + 60) < 0.55) hand.add('ivy', x + 0.5 + DX[d]! * 0.5, y + 0.5 + DY[d]! * 0.5, (d < 2 ? 0 : Math.PI / 2) + (lot(x, y, d + 70) < 0.5 ? Math.PI : 0), 'stands', { skin: ELVEN });
        continue;
      }
      const [mx, my] = [x + 0.5 + DX[d]! * 0.5, y + 0.5 + DY[d]! * 0.5];
      if (is === 'terrace' && to < 0 && (o.side[r * 4 + d]! & 7) === SIDE.WALL) {
        const floor = heightAt(o, x + 0.5, y + 0.5);
        hand.add('balcony', mx, my, OUT[d]!, [floor, 0], { skin: ELVEN });
        // (On every other one's post.)
        if (d === 1 && (x + y) % 2 === 0) light(mx + 0.488, my - 0.014, Math.PI, [floor + 0.03, 0]);
      }
      if (within && is === 'house') hand.add((o.side[r * 4 + d]! & 7) === SIDE.WALL ? 'columns' : 'columnsOpen', mx, my, OUT[d]!, 'stands', { skin: ELVEN });
      else if (!within) hand.add('edge', mx, my, OUT[d]!, 'lies', { skin: ELVEN });
    }
  }
}
/** The Last Homely House itself, north in the valley. */
const homely = (x: number, y: number): boolean => x >= 388 && y >= -12;
/** What the rooms' texts tell of, by the walls: a room's middle is free. */
const HALLWAY = [8050, 111247, 8051, 8052], TABLES = [8057, 8061, 103727], BOOKS = [8053, 17945, 8063, 97483];
/** The turn that sets a thing's back (+y) to a room's side: N S E W. */
const BACK = [0, Math.PI, -Math.PI / 2, Math.PI / 2] as const;
export function furnish(o: World, hand: Pick<Hand, 'add'>, r: number): void {
  const id = o.map.extId[r]!, [x, y] = [o.map.x[r]! + 0.5, o.map.y[r]! + 0.5];
  const open = [0, 1, 2, 3].map((d) => (o.side[r * 4 + d]! & 7) !== SIDE.WALL);
  /** Its wall: one without a way out; the northern one shows it best. */
  const wall = [0, 3, 2, 1].find((d) => !open[d]);
  const by = (name: string, off: number, skin: number): void => { if (wall !== undefined) hand.add(name, x + DX[wall]! * off, y + DY[wall]! * off, BACK[wall]!, 'stands', { skin, seed: INDOORS }); };
  // (Where one goes on it goes on; at a wall it ends.)
  if (HALLWAY.includes(id)) hand.add(open[2] && open[3] ? 'runner' : 'runnerEnd', x, y, open[3] ? Math.PI : 0, 'lies', { skin: 0, seed: INDOORS });
  if (TABLES.includes(id)) {
    if (wall === undefined) hand.add('tableShort', x - 0.32, y + 0.31, 0, 'stands', { skin: ELVEN, seed: INDOORS });
    else by('table', 0.29, ELVEN);
  }
  if (BOOKS.includes(id)) {
    if (wall !== undefined) by('shelves', 0.47, ELVEN);
    // (Ways out on all sides: in the corners beside them, but for the stairs'.)
    else for (const [sx, sy] of [[-1, 1], [-1, -1], [1, -1]] as const) {
      hand.add('stack', x + sx * 0.36, y + sy * 0.435, 0, 'stands', { skin: ELVEN, seed: INDOORS });
      hand.add('stack', x + sx * 0.435, y + sy * 0.29, Math.PI / 2, 'stands', { skin: ELVEN, seed: INDOORS });
    }
  }
  if (id === HALL_OF_FIRE) for (const s of [-1, 1]) for (const q of [-0.3, 0.3]) hand.add('pillar', x + q, y + s * 0.36, 0, 'stands', { skin: ELVEN, seed: INDOORS });
}
/** Lamps, by the places' numbers: which corner (0 south-west, 1 south-east, 2 north-west, 3 north-east). They burn still, all night. Some balconies have theirs on a post besides. */
const LAMPS: readonly (readonly [room: number, corner: 0 | 1 | 2 | 3])[] = [
  // The way in, over the bridge to the court.
  [8034, 1], [8045, 3],
  // Through the vineyards.
  [101330, 0], [101332, 1], [101334, 0],
  // Along the balconies.
  [18141, 0], [18144, 1], [18145, 1], [18147, 3], [97485, 1], [104131, 0], [104123, 1], [8062, 1], [8066, 1], [115013, 0], [119443, 1], [111194, 0],
  // The gardens and what goes over the water.
  [113480, 2], [113482, 1], [113486, 1], [113488, 3], [113501, 0], [113499, 1], [113498, 2],
  [105081, 1], [104155, 0], [111193, 0], [111195, 1], [105221, 1], [105226, 0], [113457, 1], [8020, 0],
];
const HALL_OF_FIRE = 8056;
/** The pier on the Bruinen is of boards. */
const PIER = 7989;

/** The bridge into the valley and the fountain are its own, and up in the trees there are no hedges, lawns' things nor lamps from below. */
/** What Elves do not live in here: thatch, boards and huts. */
const RUSTIC = /^home:(cottage|hut|thatched|timber|gabled|barn|shop|hive|hovel)|:(straw|boards|tiled)\b/;
/** Three forms: the gable with its spire, the long hall, and a slender tower in two tiers here and there; the round pavilion where a room is one. */
const formAt = (x: number, y: number): string => ['home:elven', 'home:elven:3', 'home:elven:2', 'home:elven:3', 'home:elven'][Math.floor(5 * lot(Math.floor(x), Math.floor(y), 71))]!;
/** Roofs of silver, silver-green and pale leaf, and none of bronze: a skin of the Landscape's for the houses here. */
export function skin(_: World, key: string, had: number, x: number, y: number): number {
  if (!/^(home|hall|porch|inn|stack|tip|fill|valley)/.test(key)) return had;
  const hides = had >= HIDES ? HIDES : 0, own = had - hides;
  if (RUSTIC.test(key)) return hides + (/^home/.test(key) ? [ELVEN, LEAF, SILVER][Math.floor(3 * lot(Math.floor(x), Math.floor(y), 72))]! : LEAF);
  return own === BRONZE ? hides + (/^home/.test(key) && lot(Math.floor(x), Math.floor(y), 73) < 0.5 ? SILVER : LEAF) : had;
}
export function instead(o: World, key: string, x: number, y: number): string {
  if (/^home:(cottage|hut|thatched|timber|gabled|barn|shop|hive|hovel|elven|pavilion)/.test(key) && !/pavilion/i.test(o.map.names[o.room[(Math.floor(y) - o.y0) * o.w + Math.floor(x) - o.x0] ?? 0] ?? '')) return formAt(x, y);
  if (/^stack/.test(key) && RUSTIC.test(key)) return '';
  key = key.replace(/:(straw|boards|tiled)\b/, ':leafed');
  if (key.startsWith('span:elf') && Math.abs(x - 382.5) < 0.1 && Math.abs(y + 22.5) < 0.1) return 'ownAt:rivendell:bridge';
  if (key === 'yard:fountain' && Math.abs(x - 391.5) < 0.6 && Math.abs(y + 21.5) < 0.6) return '';
  if (key.startsWith('yard:') && !key.startsWith('yard:gate') && aloft(Math.floor(x), Math.floor(y))) return '';
  return key;
}
