// What people in Bree have about them at their work: ponds with a pier, the graves, the mill's timber, hides, pens,
// targets and scrap. Made by hand; low, and at the sides, where nobody's way goes.

import { homeModel } from '../land/dusk/houses';
import { yardModel } from '../land/dusk/yards';
import { CORNER, Kit, M, type Model, type V, rand } from '../land/dusk/kit';

type Detail = 0 | 1 | 2;

/** Water that stands: the river's own, as it is over a fall's lip, where it is not broken yet (M.FALL, v below 0). No snow lies on it. */
export function still(k: Kit, corners: readonly V[]): void {
  const uv = (p: V): readonly [number, number] => [p[0] + 0.4 * p[1], -0.25];
  for (let i = 1; i + 1 < corners.length; i++) k.tri(corners[0]!, corners[i]!, corners[i + 1]!, M.FALL, [uv(corners[0]!), uv(corners[i]!), uv(corners[i + 1]!)]);
}

/** Still water with a rim of stones and rushes, about as wide as a room. */
function pool(d: Detail): Model {
  const k = new Kit(), next = rand(33), n = [26, 14, 9][d]!;
  const far = (t: number): number => 0.40 + 0.035 * Math.sin(t * 2 + 1) + 0.022 * Math.sin(t * 5);
  const at = (i: number, q: number, z: number): V => { const t = (i / n) * 2 * Math.PI; return [Math.cos(t) * far(t) * q, Math.sin(t) * far(t) * q, z]; };
  for (let i = 0; i < n; i++) still(k, [[0, 0, 0.014], at(i, 1, 0.014), at(i + 1, 1, 0.014)]);
  if (d < 2) for (let i = 0; i < (d ? 9 : 19); i++) {
    const t = ((i + 0.6 * next()) / (d ? 9 : 19)) * 2 * Math.PI, r = 0.022 + 0.026 * next();
    k.lump([Math.cos(t) * far(t) * 1.02, Math.sin(t) * far(t) * 1.02, 0.004], [r * 1.3, r, r * 0.6], 0, 0.25, i + 2, M.STONE);
  }
  if (!d) for (let i = 0; i < 16; i++) { const t = 1.9 + 0.9 * next() + (i % 3 ? 0 : 2.6), q = 0.86 + 0.12 * next(), h = 0.09 + 0.07 * next(); const [x, y] = [Math.cos(t) * far(t) * q, Math.sin(t) * far(t) * q]; k.beam([x, y, 0], [x + 0.03 * (next() - 0.5), y + 0.03 * (next() - 0.5), h], 0.007, i % 4 ? M.LEAF : M.HAY, 3); }
  return k.done(true);
}
/** A brook along x, that goes under the hedge at its left end. */
function creek(d: Detail): Model {
  const k = new Kit(), next = rand(12), n = d ? 6 : 14;
  const mid = (x: number): number => 0.045 * Math.sin(x * 4.6 + 0.6), half = (x: number): number => 0.105 + 0.02 * Math.sin(x * 9);
  for (let i = 0; i < n; i++) {
    const [a, b] = [-0.78 + (1.52 * i) / n, -0.78 + (1.52 * (i + 1)) / n];
    still(k, [[a, mid(a) - half(a), 0.012], [b, mid(b) - half(b), 0.012], [b, mid(b) + half(b), 0.012], [a, mid(a) + half(a), 0.012]]);
  }
  if (d < 2) for (let i = 0; i < 22; i++) { const x = -0.6 + 1.2 * next(), s = i % 2 ? 1 : -1, r = 0.014 + 0.02 * next(); k.lump([x, mid(x) + s * (half(x) + 0.008), 0.004], [r * 1.4, r, r * 0.6], 0, 0.25, i, M.STONE); }
  return k.done(true);
}
/** Boards out over the pond (towards +y), and at their foot a shack. */
function jetty(d: Detail): Model {
  const k = new Kit(), n = d ? 5 : 13;
  for (let i = 0; i < n; i++) { const [a, b] = [-0.42 + (1.02 * i) / n, -0.42 + (1.02 * (i + 1)) / n]; k.box(-0.095, 0.095, a + 0.004, b - 0.004, 0.034, 0.05, M.PLANK, 'b'); }
  for (const y of [-0.36, 0.06, 0.55]) for (const s of [-1, 1]) k.beam([s * 0.092, y, -0.1], [s * 0.092, y, y > 0 ? 0.13 : 0.06], 0.02, M.BARK, d ? 3 : 5);
  k.put(0.3, -0.27, 0, 0, () => {
    k.box(-0.115, 0.115, -0.1, 0.1, -0.1, 0.17, M.PLANK, 'bt');
    k.quad([-0.145, -0.135, 0.145], [0.145, -0.135, 0.145], [0.145, 0, 0.26], [-0.145, 0, 0.26], M.HAY).quad([0.145, 0.135, 0.145], [-0.145, 0.135, 0.145], [-0.145, 0, 0.26], [0.145, 0, 0.26], M.HAY);
    k.tri([0.115, -0.1, 0.17], [0.115, 0.1, 0.17], [0.115, 0, 0.255], M.PLANK).tri([-0.115, 0.1, 0.17], [-0.115, -0.1, 0.17], [-0.115, 0, 0.255], M.PLANK);
    k.quad([-0.045, -0.103, 0], [0.045, -0.103, 0], [0.045, -0.103, 0.13], [-0.045, -0.103, 0.13], M.DOOR);
  });
  return k.done(true);
}
/** Stones in two rows, old ones that lean, with flowers before them; and a small light that somebody keeps. */
function graves(d: Detail): Model {
  const k = new Kit(), next = rand(9);
  for (const [j, y] of [[0, 0.14], [1, -0.2]] as const) for (let i = 0; i < 5; i++) {
    const x = -0.36 + i * 0.18, [p, q] = [next(), next()], w = 0.03 + 0.008 * p, h = 0.08 + 0.04 * q;
    k.put(x, y, 0, 0.12 * (p - 0.5), () => {
      if ((i + j) % 4 === 2) { k.box(-0.011, 0.011, -0.01, 0.01, -0.05, h + 0.04, M.BLOCK, 'b').box(-0.036, 0.036, -0.01, 0.01, h - 0.012, h + 0.008, M.BLOCK, ''); return; }
      k.box(-w, w, -0.012, 0.012, -0.05, h, M.BLOCK, 'bt');
      if (d < 2) for (const [a, b] of [[-1, 0], [0, 1]] as const) k.quad([a * w, -0.012, h], [b * w, -0.012, h], [b * w * 0.55, -0.012, h + (b ? 0.018 : 0.026)], [a * w * 0.55, -0.012, h + (a ? 0.018 : 0.026)], M.BLOCK);
      k.quad([-w, -0.012, h], [w, -0.012, h], [w, 0.012, h + 0.016], [-w, 0.012, h + 0.016], M.BLOCK);
    });
    if (d < 2) k.lump([x, y - 0.055, 0.004], [0.034, 0.046, 0.014], 0, 0.1, i, M.TURF);
    if (!d && p > 0.35) k.lump([x + 0.012, y - 0.04, 0.018], [0.02, 0.015, 0.014], 0, 0.25, i + 5, M.BLOOM);
  }
  for (const [x, y] of [[-0.27, -0.045], [0.18, -0.36]] as const) k.box(x - 0.012, x + 0.012, y - 0.012, y + 0.012, 0, 0.035, M.LAMP, 'b').gleam(x, y, 0.03, 0.12);
  return k.done(d > 0);
}
/** Trunks in a stack along x, their sawn ends pale. */
function logs(d: Detail): Model {
  const k = new Kit(), next = rand(6), r = 0.033;
  for (const [row, n] of [[0, 4], [1, 3], [2, 2]] as const) for (let i = 0; i < n; i++) {
    const [y, z] = [(i - (n - 1) / 2) * r * 2.02, r + row * r * 1.72], [a, b] = [-0.23 - 0.03 * next(), 0.23 + 0.03 * next()], sides = d > 1 ? 4 : d ? 6 : 8;
    k.beam([a, y, z], [b, y, z], r * 1.36, M.BARK, sides);
    if (d < 2) for (const s of [-1, 1]) k.put(s < 0 ? a - 0.002 : b + 0.002, y, 0, (s * Math.PI) / 2, () => k.disc(0, 0, z, 0, r * 0.86, sides, M.CUT));
  }
  for (const x of [-0.15, 0.15]) for (const s of [-1, 1]) k.beam([x, s * 0.15, -0.05], [x, s * 0.142, 0.13], 0.016, M.BEAM, 3);
  return k.done(d > 0);
}
/** Hides stretched in frames, side by side along x; they look to -y. */
function hides(d: Detail): Model {
  const k = new Kit();
  for (const [i, x] of [-0.25, 0, 0.25].entries()) k.put(x, 0, 0, 0, () => {
    const lean = (z: number): number => 0.05 * (z / 0.26);
    for (const s of [-1, 1]) k.beam([s * 0.1, 0, -0.03], [s * 0.1, lean(0.26), 0.26], 0.014, M.BEAM, 4);
    for (const z of [0.045, 0.235]) k.beam([-0.115, lean(z), z], [0.115, lean(z), z], 0.013, M.BEAM, 4);
    const P = [[-0.06, 0.065], [0.06, 0.065], [0.075, 0.1], [0.055, 0.15], [0.078, 0.2], [0.03, 0.222], [-0.03, 0.222], [-0.078, 0.2], [-0.055, 0.15], [-0.075, 0.1]] as const;
    for (let j = 0; j < P.length; j++) { const [a, b] = [P[j]!, P[(j + 1) % P.length]!]; const at = (q: readonly [number, number], o: number): V => [q[0], lean(q[1]) + o, q[1]]; k.tri(at([0, 0.145], -0.002), at(a, -0.002), at(b, -0.002), i === 1 ? M.HAY : M.CUT).tri(at([0, 0.145], 0.002), at(b, 0.002), at(a, 0.002), M.CUT); }
  });
  return k.done(d > 0);
}
/** A pen along x, its back at +y: hurdles, straw, a trough and three sheep. */
function pen(d: Detail): Model {
  const k = new Kit(), [x0, x1, y0, y1] = [-0.43, 0.43, -0.13, 0.13];
  k.quad([x0, y0, 0.012], [x1, y0, 0.012], [x1, y1, 0.012], [x0, y1, 0.012], M.HAY, { nu: 4 });
  const rail = (a: readonly [number, number], b: readonly [number, number]): void => { for (const z of [0.05, 0.095]) k.beam([a[0], a[1], z], [b[0], b[1], z], 0.011, M.PLANK, d ? 3 : 4); };
  rail([x0, y0], [x1, y0]); rail([x0, y1], [x1, y1]); rail([x0, y0], [x0, y1]); rail([x1, y0], [x1, y1]); rail([0.06, y0], [0.06, y1]);
  for (const x of [x0, -0.18, 0.06, 0.24, x1]) for (const y of [y0, y1]) k.box(x - 0.01, x + 0.01, y - 0.01, y + 0.01, -0.05, 0.12, M.BEAM, 'b');
  for (const [i, [x, y, t]] of ([[-0.3, 0.01, 0.3], [-0.1, -0.02, 2.6], [0.17, 0.02, 1.0]] as const).entries()) k.put(x, y, 0, t, () => {
    k.lump([0, 0, 0.062], [0.056, 0.036, 0.036], d ? 0 : 1, 0.1, i + 4, M.PALE, 0.3).lump([0.062, 0, 0.078], [0.021, 0.014, 0.017], 0, 0.05, 2, M.DARK);
    if (!d) for (const a of [-0.03, 0.03]) for (const s of [-1, 1]) k.beam([a, s * 0.018, 0], [a, s * 0.018, 0.04], 0.009, M.DARK, 3);
  });
  k.box(0.27, 0.39, 0.035, 0.08, 0, 0.045, M.PLANK, 'b');
  return k.done(true);
}
/** Butts of straw to shoot at, side by side along x; they look to -y. */
function butts(d: Detail): Model {
  const k = new Kit();
  for (const x of [-0.24, 0.02, 0.27]) k.put(x, 0, 0, 0, () => {
    for (const s of [-1, 1]) k.beam([s * 0.06, 0.01, -0.03], [s * 0.035, 0.03, 0.24], 0.013, M.BEAM, 4);
    k.beam([0, 0.1, -0.03], [0, 0.03, 0.22], 0.013, M.BEAM, 4);
    const n = d ? 9 : 16;
    k.hoop(0, 0.03, -0.012, 0.135, 0, 0.088, n, M.HAY);
    if (d < 2) k.disc(0, -0.014, 0.135, 0.052, 0.068, n, M.PALE).disc(0, -0.014, 0.135, 0.024, 0.038, n, M.CLOTH).disc(0, -0.014, 0.135, 0, 0.013, n, M.DARK);
    if (!d) k.beam([0.02, -0.014, 0.15], [0.035, -0.09, 0.165], 0.005, M.CUT, 3);
  });
  return k.done(true);
}
/** Old iron in a heap along x: bars, a wheel, a pot, sheets. */
function scrap(d: Detail): Model {
  const k = new Kit(), next = rand(19);
  for (let i = 0; i < (d ? 8 : 20); i++) { const [x, y, t, p] = [(next() - 0.5) * 0.6, (next() - 0.5) * 0.13, next() * 6, next()], l = 0.05 + 0.06 * p, h = 0.012 + 0.05 * next() * (1 - Math.abs(x) * 2.4); k.beam([x - Math.cos(t) * l, y - Math.sin(t) * l * 0.6, h], [x + Math.cos(t) * l, y + Math.sin(t) * l * 0.6, h + 0.03 * p], 0.012 + 0.008 * p, i % 3 ? M.IRON : i % 2 ? M.STEEL : M.BEAM, d ? 3 : 4); }
  k.put(-0.17, -0.055, 0, 0.3, () => { k.hoop(0, 0.008, -0.008, 0.07, 0.055, 0.07, d ? 8 : 14, M.BEAM); for (let i = 0; i < 4; i++) { const t = (i * Math.PI) / 4; k.beam([-Math.cos(t) * 0.058, 0, 0.07 - Math.sin(t) * 0.058], [Math.cos(t) * 0.058, 0, 0.07 + Math.sin(t) * 0.058], 0.008, M.BEAM, 3); } });
  k.lathe(0.2, -0.02, [[0.03, 0.02], [0.05, 0.045], [0.042, 0.085], [0.05, 0.095]], d ? 6 : 10, M.IRON, 0.4);
  return k.done(true);
}
/** The smith's coals, that burn before the forge in a basin of iron. */
function coals(d: Detail): Model {
  const k = new Kit(), n = d ? 7 : 12;
  k.lathe(0, 0, [[0.03, 0], [0.018, 0.05], [0.025, 0.075], [0.075, 0.1], [0.085, 0.125], [0.072, 0.125]], n, M.IRON, 0.5).lathe(0, 0, [[0.074, 0.118], [0, 0.135]], n, M.EMBER, 1);
  k.gleam(0, 0, 0.13, 0.16);
  return k.done(true);
}

/** A house whose people have drawn their curtains: no light comes out. */
const dark = (other: number) => (d: Detail): Model => {
  const m = homeModel('hut', d === 0, other)!;
  const data = m.data.slice();
  for (let i = 6; i < data.length; i += CORNER) if (Math.round(data[i]!) === M.WINDOW || Math.round(data[i]!) === M.LAMP) data[i] = M.DARK;
  return { ...m, data, gleams: [] };
};

const stall = (d: Detail): Model => yardModel('stall', d === 0), cart = (d: Detail): Model => yardModel('cart', d === 0), barrels = (d: Detail): Model => yardModel('crates', d === 0), well = (d: Detail): Model => yardModel('well', d === 0);
export const YARDS = { stall, cart, barrels, well, pool, creek, jetty, graves, logs, hides, pen, butts, scrap, coals, dark1: dark(0), dark2: dark(1) };
/** Which, in which room, how far from its middle, turned. (It looks to -y as it is made.) */
export const STAND: readonly (readonly [what: keyof typeof YARDS | 'fountain', room: number, x: number, y: number, turn: number, how?: 'lies' | 'stands', size?: number])[] = [
  ['pool', 117626, 0, 0, 0, 'lies', 1.08], ['creek', 117625, 0, 0, 0, 'lies'], ['jetty', 117627, 0, 0, 0, 'lies'], ['pool', 117648, 0, -0.04, 2, 'lies', 0.92],
  ['graves', 117686, -0.02, -0.08, 0, 'lies'], ['fountain', 117639, 0, -0.17, 0, 'stands', 1.2],
  ['logs', 117619, -0.14, 0.33, 0], ['logs', 117619, -0.36, -0.14, Math.PI / 2], ['logs', 117084, 0.385, 0.05, Math.PI / 2, 'stands', 0.9],
  ['hides', 117083, -0.41, 0.06, Math.PI / 2, 'lies', 0.95],
  ['pen', 117614, 0.33, 0.02, Math.PI / 2, 'lies', 1.08], ['pen', 117614, -0.32, 0.02, -Math.PI / 2, 'lies', 1.08],
  ['stall', 117084, -0.38, 0.27, Math.PI / 2, 'stands', 0.95], ['stall', 117084, -0.38, -0.22, Math.PI / 2, 'stands', 0.95],
  ['cart', 117092, -0.05, -0.33, Math.PI, 'stands', 1.1], ['barrels', 117092, 0.28, -0.37, Math.PI], ['cart', 117623, 0.34, 0.1, Math.PI / 2, 'stands', 1.1], ['well', 117629, 0.02, -0.28, 0, 'stands', 1.05],
  ['barrels', 117623, 0.38, -0.28, -Math.PI / 2], ['stall', 117074, -0.36, 0.05, Math.PI / 2, 'stands', 0.95], ['barrels', 117089, 0.3, -0.39, Math.PI], ['cart', 117073, 0.1, 0.35, 0, 'stands', 1.05], ['barrels', 117073, -0.3, 0.39, 0],
  ['butts', 117616, 0.25, 0.2, -0.75, 'lies', 0.85],
  ['scrap', 117651, 0.02, -0.36, 0, 'lies'], ['coals', 117651, -0.36, 0.26, 0],
];
