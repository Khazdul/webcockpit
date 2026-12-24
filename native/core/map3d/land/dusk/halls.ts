// Houses of several rooms: a roof in pieces, one a room, that meet over the
// whole of it, with walls, windows and gables on the sides where the house
// ends. A piece is made for which of its sides go on (N, E, S, W): five
// shapes, turned. Pure.

import type { Roof } from './folk';
import { arcade, board, column, dormer, gate, pane, stack } from './houses';
import { Kit, M, type Model, type V } from './kit';

/** Which sides go on: at the end of a wing, along it, round a corner, three ways, four. */
export const PIECES = ['end', 'along', 'corner', 'tee', 'cross'] as const;
export type Piece = (typeof PIECES)[number];
/** N E S W as they are made here (turned to the left by quarter turns they are N -> W). */
const GOES: Readonly<Record<Piece, readonly [boolean, boolean, boolean, boolean]>> = {
  end: [true, false, false, false], along: [true, false, true, false], corner: [true, true, false, false], tee: [true, true, true, false], cross: [true, true, true, true],
};
/** The piece for a room whose sides N E S W go on, and how it is turned. */
export function pieceFor(sides: readonly boolean[]): { piece: Piece; turn: number } | null {
  for (const piece of PIECES) for (let q = 0; q < 4; q++) if (GOES[piece].every((g, i) => sides[(i + 4 - q) % 4] === g)) return { piece, turn: (q * Math.PI) / 2 };
  return null;
}

interface Style {
  /** The wall's place out from the middle, the eaves and the ridge, how far it hangs over. */
  w: number; eave: number; ridge: number; over: number;
  /** Height by how far out from the ridge (0..1), 0..1. */
  bend: (d: number) => number;
  part: number; soft: number;
  /** An end has a gable (else it leans in). */
  peaks: boolean;
}
const STYLE: Readonly<Record<Roof, Style>> = {
  tiled: { w: 0.405, eave: 0.41, ridge: 0.93, over: 0.075, bend: (d) => 1 - d - 0.10 * Math.sin(Math.PI * d) * d, part: M.ROOF, soft: 1, peaks: true },
  straw: { w: 0.385, eave: 0.235, ridge: 0.72, over: 0.10, bend: (d) => 1 - d ** 1.35, part: M.ROOF, soft: 0.3, peaks: false },
  turf: { w: 0.43, eave: -0.12, ridge: 0.5, over: 0.09, bend: (d) => 0.5 + 0.5 * Math.cos(Math.PI * d ** 1.35), part: M.TURF, soft: 0.1, peaks: false },
  leafed: { w: 0.33, eave: 0.43, ridge: 0.94, over: 0.15, bend: (d) => (1 - d) ** 1.55, part: M.ROOF, soft: 0.6, peaks: true },
  hewn: { w: 0.42, eave: 0.42, ridge: 0.66, over: 0.0, bend: (d) => (d < 0.42 ? 1 : d < 0.72 ? 0.56 : 0.0), part: M.WALL, soft: 1, peaks: false },
  boards: { w: 0.40, eave: 0.30, ridge: 0.76, over: 0.07, bend: (d) => 1 - d, part: M.ROOF, soft: 1, peaks: true },
};
const DEEP = -0.35;

/** `bare`: walls, roof and a light, for one who is high up. */
export function hallPiece(roof: Roof, piece: Piece, fine: boolean, bare = false): Model {
  const k = new Kit();
  const s = STYLE[roof];
  const [n, e, so, w] = GOES[piece];
  const far = s.w + s.over;
  // The ridge runs to every side that goes on; at an end with a gable right out.
  const arms = { n, e, s: so || (piece === 'end' && s.peaks), w };
  const out = (x: number, y: number): number => {
    const [ax, ay] = [Math.abs(x), Math.abs(y)];
    const [h, v] = [x > 0 ? arms.e : arms.w, y > 0 ? arms.n : arms.s];
    // (A hill has no corners.)
    if (roof === 'turf') {
      const m = 0.52;
      if (!h && !v) return Math.hypot(ax, ay);
      if (h && v) { const [p, q] = [Math.max(0, m - ax), Math.max(0, m - ay)]; return Math.min(Math.min(ax, ay), Math.max(0, m - Math.hypot(p, q)) + 0.02); }
    }
    return h && v ? Math.min(ax, ay) : h ? ay : v ? ax : Math.max(ax, ay);
  };
  const high = (x: number, y: number): number => s.eave + (s.ridge - s.eave) * s.bend(Math.min(1, out(x, y) / far)) + (roof === 'turf' ? 0.018 * Math.sin(x * 9 + y * 5) * Math.cos(y * 8 - x * 3) * (1 - Math.min(1, out(x, y) / far)) : 0);
  // Lines of the roof: finer where it bends; the same on both sides of the middle, so that valleys and hips are sharp.
  const steps = bare ? (roof === 'turf' ? [0, 0.62, 0.95] : [0, 1]) : roof === 'hewn' ? [0, 0.41, 0.425, 0.71, 0.725, 1] : fine ? (s.soft < 1 ? [0, 0.18, 0.36, 0.54, 0.72, 0.88, 1] : [0, 0.33, 0.66, 1]) : [0, 0.5, 1];
  const half = (goes: boolean): number[] => {
    const l = steps.map((t) => t * far).filter((t) => t < 0.499 && !(bare && goes && t > 0));
    if (goes) l.push(0.5);
    return l;
  };
  const line = (minus: boolean, plus: boolean): number[] => [...half(minus).slice(1).reverse().map((t) => -t), ...half(plus)];
  const [xs, ys] = [line(w, e), line(so, n)];
  const at = (x: number, y: number): V => [x, y, high(x, y)];
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < ys.length; j++) {
    const [a, b, c, d] = [at(xs[i]!, ys[j]!), at(xs[i + 1]!, ys[j]!), at(xs[i + 1]!, ys[j + 1]!), at(xs[i]!, ys[j + 1]!)];
    const part = roof === 'hewn' && Math.abs(a[2] - c[2]) < 0.01 && Math.abs(b[2] - d[2]) < 0.01 ? M.ROOF : s.part;
    // Cut along the ridge's own way.
    if (xs[i]! * ys[j]! >= 0 && (xs[i]! >= 0 && ys[j]! >= 0 || xs[i + 1]! <= 0 && ys[j + 1]! <= 0)) k.tri(a, b, c, part, undefined, s.soft).tri(a, c, d, part, undefined, s.soft);
    else k.tri(a, b, d, part, undefined, s.soft).tri(b, c, d, part, undefined, s.soft);
  }
  if (roof === 'straw') {
    // The ridge: a thick roll of it along every wing, tied down with rods.
    const [z, low] = [s.ridge + 0.03, s.eave + (s.ridge - s.eave) * s.bend(0.105 / far) + 0.004];
    [arms.n, arms.e, so, w].forEach((goes, q) => {
      const l = goes ? 0.5 : 0;
      if (l) k.put(0, 0, 0, [0, -Math.PI / 2, Math.PI, Math.PI / 2][q]!, () => {
        for (const m of [-1, 1]) {
          const [a, b] = m > 0 ? [0, l] : [l, 0];
          k.quad([m * 0.105, a, low], [m * 0.105, b, low], [0, b, z], [0, a, z], M.ROOF, { soft: 0.4 });
          if (fine) for (const t of [0.12, 0.29, 0.46]) if (t < l) k.quad([m * 0.112, t - (m > 0 ? 0.006 : -0.006), low - 0.004], [m * 0.112, t + (m > 0 ? 0.006 : -0.006), low - 0.004], [0, t + (m > 0 ? 0.006 : -0.006), z + 0.006], [0, t - (m > 0 ? 0.006 : -0.006), z + 0.006], M.BEAM);
        }
      });
    });
  }
  const thick = roof === 'straw' ? 0.06 : 0.035;
  const sides = [[0, n, w, e], [1, e, n, so], [2, so, e, w], [3, w, so, n]] as const; // which, goes on, what is to its right and left seen from outside
  for (const [q, goes, rightOn, leftOn] of sides) {
    if (goes || roof === 'turf') continue;
    // As a front that looks to −y: N is turned half round, E a quarter.
    const turn = [Math.PI, Math.PI / 2, 0, -Math.PI / 2][q]!;
    const [l0, l1] = [leftOn ? -0.5 : -s.w, rightOn ? 0.5 : s.w];
    // (Seen from outside its left is the side that comes after against the clock.)
    const [x0, x1] = [[l0, l1], [l0, l1]][0]!;
    const gabled = piece === 'end' && s.peaks && q === 2;
    k.put(0, 0, 0, turn, () => {
      k.with((p) => [p[0], p[1] - s.w, p[2]], () => {
        const eaves = roof === 'straw' ? s.eave + 0.05 : s.eave;
        const wall = roof === 'boards' ? M.PLANK : M.WALL;
        if (bare) k.quad([x0!, 0, DEEP], [x1!, 0, DEEP], [x1!, 0, eaves], [x0!, 0, eaves], wall);
        else if (roof === 'tiled') {
          k.quad([x0!, 0, DEEP], [x1!, 0, DEEP], [x1!, 0, 0.215], [x0!, 0, 0.215], M.STONE, { nv: fine ? 3 : 1, nu: fine ? 2 : 1 });
          k.quad([x0!, -0.02, 0.2], [x1!, -0.02, 0.2], [x1!, -0.02, eaves], [x0!, -0.02, eaves], wall, { nv: 2, nu: fine ? 2 : 1 }).quad([x0!, 0, 0.2], [x1!, 0, 0.2], [x1!, -0.02, 0.2], [x0!, -0.02, 0.2], M.BEAM);
        } else if (roof === 'leafed') {
          k.quad([x0!, 0, 0], [x1!, 0, 0], [x1!, 0, eaves], [x0!, 0, eaves], wall, { nv: fine ? 3 : 1 });
          k.box(x0! - (leftOn ? 0 : 0.14), x1! + (rightOn ? 0 : 0.14), -0.14, 0, DEEP, 0.03, M.PALE, 'nb');
        } else k.quad([x0!, 0, DEEP], [x1!, 0, DEEP], [x1!, 0, eaves], [x0!, 0, eaves], wall, { nv: fine ? 3 : 1, nu: fine ? 2 : 1 });
        if (gabled) {
          const g = roof === 'leafed' ? s.w * 0.7 : s.w;
          const top = s.ridge - 0.05;
          k.quad([-g, -0.012, eaves - 0.01], [g, -0.012, eaves - 0.01], [g * 0.5, -0.012, (eaves + top) / 2 - (roof === 'leafed' ? 0.1 : 0.02)], [-g * 0.5, -0.012, (eaves + top) / 2 - (roof === 'leafed' ? 0.1 : 0.02)], wall, { nu: 2 });
          k.tri([-g * 0.5, -0.012, (eaves + top) / 2 - (roof === 'leafed' ? 0.1 : 0.02)], [g * 0.5, -0.012, (eaves + top) / 2 - (roof === 'leafed' ? 0.1 : 0.02)], [0, -0.012, top], wall);
        }
        if (!fine) {
          for (const x of bare ? [0.1] : [-0.22, 0.22]) k.quad([x - 0.05, -0.03, 0.09], [x + 0.05, -0.03, 0.09], [x + 0.05, -0.03, 0.2], [x - 0.05, -0.03, 0.2], M.WINDOW, { unit: true }).gleam(x, -0.03, 0.15, 0.1);
          return;
        }
        const strip = (a: number, b: number, c: number, d: number, wide: number): void => {
          const l = Math.hypot(c - a, d - b) || 1;
          const [nx, nz] = [(-(d - b) / l) * wide * 0.5, ((c - a) / l) * wide * 0.5];
          k.quad([a - nx, -0.031, b - nz], [c - nx, -0.031, d - nz], [c + nx, -0.031, d + nz], [a + nx, -0.031, b + nz], M.BEAM);
        };
        if (roof === 'tiled') {
          strip(x0!, 0.215, x1!, 0.215, 0.03);
          strip(x0!, eaves - 0.02, x1!, eaves - 0.02, 0.028);
          for (const x of [x0! + 0.013, -0.13, 0.13, x1! - 0.013]) strip(x, 0.21, x, eaves, 0.026);
          strip(x0! + 0.03, 0.23, -0.15, eaves - 0.03, 0.02);
          strip(x1! - 0.03, 0.23, 0.15, eaves - 0.03, 0.02);
          k.put(0, -0.02, 0, 0, () => { pane(k, -0.055, 0.25, 0.085, 0.09); pane(k, 0.055, 0.25, 0.085, 0.09); });
          for (const x of [-0.24, 0.24]) pane(k, x, 0.07, 0.12, 0.09, { shut: true, box: x > 0 });
          if (gabled) { strip(0, eaves, 0, s.ridge - 0.08, 0.026); strip(-0.25, eaves, -0.02, eaves + 0.28, 0.02); strip(0.25, eaves, 0.02, eaves + 0.28, 0.02); k.put(0.0, -0.032, 0, 0, () => pane(k, 0, eaves + 0.07, 0.1, 0.1)); }
        } else if (roof === 'straw') {
          for (const x of [-0.23, 0.23]) pane(k, x, 0.075, 0.12, 0.09, { shut: true, box: x < 0 });
        } else if (roof === 'boards') {
          for (const x of [x0! + 0.015, 0, x1! - 0.015]) { k.quad([x - 0.016, -0.012, 0], [x + 0.016, -0.012, 0], [x + 0.016, -0.012, eaves], [x - 0.016, -0.012, eaves], M.BEAM); }
          pane(k, 0.2, 0.12, 0.1, 0.08);
        } else if (roof === 'hewn') {
          for (const x of [-0.25, 0.25]) k.quad([x - 0.03, -0.006, 0.13], [x + 0.03, -0.006, 0.13], [x + 0.03, -0.006, 0.28], [x - 0.03, -0.006, 0.28], M.WINDOW, { unit: true }).gleam(x, -0.02, 0.2, 0.1);
          for (const x of [-0.36, -0.14, 0.14, 0.36]) k.box(x - 0.03, x + 0.03, -0.03, 0, DEEP, 0.44, M.WALL, 'b');
          for (let i = -5; i <= 5; i++) k.box(i * 0.08 - 0.016, i * 0.08 + 0.016, -0.012, 0, 0.375, 0.4, M.GOLD, 'nb');
        } else if (roof === 'leafed') {
          for (const x of [-0.18, 0.18]) k.put(x, 0, 0, 0, () => { arch(k, 0.045, 0.1, 0.24); });
          const cols = [x0! - (leftOn ? 0 : 0.105), -0.165, 0.165, x1! + (rightOn ? 0 : 0.105)];
          for (const x of cols) if (Math.abs(x) < 0.49) column(k, x, -0.105, 0.03, 0.41, 0.0145, M.PALE, 6);
          for (let i = 0; i < 3; i++) { const [a, b] = [cols[i]!, cols[i + 1]!]; k.put(0, -0.105, 0, 0, () => arcade(k, (a + b) / 2, (b - a) / 2, 0.26, 0.385, 0.44, M.PALE, 0.01, 4)); }
        }
      });
      // The eaves' edge.
      if (roof !== 'hewn' && !bare) {
        const [a, b] = [leftOn ? -0.5 : -far, rightOn ? 0.5 : far];
        if (!gabled) k.quad([a, -far, s.eave - thick], [b, -far, s.eave - thick], [b, -far, s.eave], [a, -far, s.eave], roof === 'leafed' ? M.GOLD : s.part, { nu: fine ? 3 : 1 }).quad([b, -far, s.eave - thick], [a, -far, s.eave - thick], [a, -s.w, s.eave + 0.01], [b, -s.w, s.eave + 0.01], M.BEAM);
        else {
          for (let i = 0; i + 1 < xs.length; i++) {
            const [p, q2] = [at(xs[i]!, -far), at(xs[i + 1]!, -far)];
            k.quad([p[0], -far, p[2] - thick * 1.4], [q2[0], -far, q2[2] - thick * 1.4], [q2[0], -far, q2[2]], [p[0], -far, p[2]], roof === 'leafed' ? M.GOLD : M.BEAM);
          }
          if (roof === 'leafed') k.beam([0, -far, s.ridge - 0.02], [0, -far - 0.06, s.ridge + 0.1], 0.016, M.GOLD, 5);
        }
      }
    });
  }
  // Where two wings meet and nothing lies between them the walls come in.
  if (roof !== 'turf') for (const [a, b, x, y] of [[n, e, 1, 1], [so, e, 1, -1], [so, w, -1, -1], [n, w, -1, 1]] as const) {
    if (!a || !b) continue;
    const p = roof === 'boards' ? M.PLANK : M.WALL;
    k.quad([x * s.w, y * 0.5, DEEP], [x * s.w, y * s.w, DEEP], [x * s.w, y * s.w, s.eave], [x * s.w, y * 0.5, s.eave], p).quad([x * s.w, y * s.w, DEEP], [x * 0.5, y * s.w, DEEP], [x * 0.5, y * s.w, s.eave], [x * s.w, y * s.w, s.eave], p);
  }
  if (fine && roof === 'tiled') {
    // A roll of tiles along the ridge.
    const r = s.ridge + 0.004;
    if (n) k.beam([0, 0, r], [0, 0.5, r], 0.02, M.ROOF, 5);
    if (so || piece === 'end') k.beam([0, 0, r], [0, so ? -0.5 : -far, r], 0.02, M.ROOF, 5);
    if (e) k.beam([0, 0, r], [0.5, 0, r], 0.02, M.ROOF, 5);
    if (w) k.beam([0, 0, r], [-0.5, 0, r], 0.02, M.ROOF, 5);
    if (piece === 'along') k.put(0, 0, 0, Math.PI / 2, () => dormer(k, 0, 0.27, 0.54)).put(0, 0, 0, -Math.PI / 2, () => dormer(k, 0, 0.27, 0.54));
    if (piece === 'corner' || piece === 'tee') k.put(0, 0, 0, -Math.PI / 2, () => dormer(k, 0, 0.27, 0.54));
  }
  if (fine && roof === 'turf') for (let i = 0; i < 5; i++) { const [x, y] = [Math.sin(i * 4.1 + PIECES.indexOf(piece)) * 0.36, Math.cos(i * 2.7) * 0.36]; k.lump([x, y, high(x, y) + 0.015], [0.05, 0.05, 0.035], 0, 0.3, i + 3, i % 2 ? M.LEAF : M.BLOOM); }
  if (fine && roof === 'leafed' && (piece === 'end' || piece === 'corner')) {
    k.lathe(0, 0, [[0.085, 0.76], [0.07, 0.83]], 8, M.PALE, 1).lathe(0, 0, [[0.058, 0.83], [0.058, 0.95]], 8, M.LAMP, 1).lathe(0, 0, [[0.115, 0.935], [0.05, 1.01], [0.02, 1.1], [0, 1.28]], 8, M.ROOF, 0.5).gleam(0, -0.07, 0.89, 0.12);
  }
  k.foot = [n || so ? 0.42 : 0.4, 0.45];
  return k.done(!fine);
}
/** A window that ends in a point, as the front looks to −y. */
function arch(k: Kit, half: number, z: number, h: number): void {
  const n = 6;
  const at = (i: number, g: number): [number, number] => { const t = i / n; const s = Math.abs(t * 2 - 1); return [(t * 2 - 1) * (half + g), z + h * 0.55 + (h * 0.45 + g) * (1 - s ** 1.7)]; };
  for (let i = 0; i < n; i++) {
    const [[a, b], [c, d]] = [at(i, 0), at(i + 1, 0)];
    const u = (x: number, y: number): readonly [number, number] => [0.5 + x / half / 2, (y - z) / h];
    k.tri([a, -0.012, z], [c, -0.012, z], [c, -0.012, d], M.WINDOW, [u(a, z), u(c, z), u(c, d)]).tri([a, -0.012, z], [c, -0.012, d], [a, -0.012, b], M.WINDOW, [u(a, z), u(c, d), u(a, b)]);
    const [[p, q], [r, t]] = [at(i, 0.018), at(i + 1, 0.018)];
    k.quad([p, -0.018, q], [a, -0.018, b], [c, -0.018, d], [r, -0.018, t], M.GOLD);
  }
  k.gleam(0, -0.02, z + h * 0.45, 0.13);
}

/** The way in, on the side of a house that has one (it stands at its wall and looks to −y). */
export function porch(roof: Roof, inn: boolean): Model {
  const k = new Kit();
  const s = STYLE[roof];
  if (roof === 'turf') {
    // A round door in a front of plaster, the turf over it like a brow.
    k.put(0, 0, 0, 0, () => {
      const n = 12;
      for (let i = 0; i < n; i++) {
        const [a, b] = [Math.PI - (i / n) * Math.PI, Math.PI - ((i + 1) / n) * Math.PI];
        const at = (t: number, g: number): V => [Math.cos(t) * (0.3 + g), -0.4 - 0.08 * Math.sin(t), Math.sin(t) * (0.3 + g)];
        const [p, q] = [at(a, 0), at(b, 0)];
        k.quad([p[0], p[1], -0.2], [q[0], q[1], -0.2], q, p, M.WALL, { nv: 2 });
        const [r, t] = [at(a, 0.05), at(b, 0.05)];
        k.quad([p[0], p[1] - 0.035, p[2] - 0.02], [q[0], q[1] - 0.035, q[2] - 0.02], [t[0], t[1] - 0.02, t[2]], [r[0], r[1] - 0.02, r[2]], M.TURF, { soft: 0.2 });
        k.quad([r[0], r[1] - 0.02, r[2]], [t[0], t[1] - 0.02, t[2]], [t[0] * 0.9, -0.2, t[2] * 1.02 + 0.01], [r[0] * 0.9, -0.2, r[2] * 1.02 + 0.01], M.TURF, { soft: 0.2 });
      }
      k.put(0, -0.478, 0, 0, () => {
        k.disc(0, -0.02, 0.135, 0, 0.112, 18, M.DOOR).hoop(0, 0, -0.045, 0.135, 0.11, 0.145, 20, M.STONE).lump([0, -0.03, 0.135], [0.012, 0.012, 0.012], 0, 0, 1, M.GOLD).box(-0.13, 0.13, -0.08, 0, -0.2, 0.01, M.STONE, 'nb');
        k.box(0.166, 0.19, -0.05, -0.026, 0.165, 0.2, M.LAMP, '').gleam(0.178, -0.05, 0.18, 0.12);
      });
      for (const x of [-0.215, 0.215]) k.put(x, -0.452, 0, 0, () => { k.disc(0, -0.012, 0.125, 0, 0.045, 12, M.ROUND).hoop(0, 0, -0.026, 0.125, 0.043, 0.06, 12, M.BEAM).gleam(0, -0.02, 0.125, 0.09); });
    });
    return k.done();
  }
  k.put(0, -s.w - (roof === 'tiled' ? 0.002 : 0), 0, 0, () => {
    if (roof === 'hewn') {
      for (const x of [-1, 1]) k.box(x * 0.12 - 0.035, x * 0.12 + 0.035, -0.06, 0, -0.2, 0.3, M.STONE, 'nb');
      k.box(-0.18, 0.18, -0.07, 0, 0.3, 0.36, M.STONE, 'n').quad([-0.085, -0.03, -0.05], [0.085, -0.03, -0.05], [0.085, -0.03, 0.3], [-0.085, -0.03, 0.3], M.DOOR).disc(0, -0.034, 0.16, 0, 0.03, 8, M.GOLD);
      for (const x of [-0.16, 0.16]) k.lathe(x, -0.11, [[0.03, -0.1], [0.025, 0.1], [0.042, 0.13]], 6, M.STONE, 1).lathe(x, -0.11, [[0.04, 0.128], [0, 0.155]], 6, M.EMBER, 1).gleam(x, -0.13, 0.15, 0.13);
    } else if (roof === 'leafed') {
      k.quad([-0.07, -0.016, 0.02], [0.07, -0.016, 0.02], [0.07, -0.016, 0.24], [-0.07, -0.016, 0.24], M.DOOR).tri([-0.07, -0.016, 0.24], [0.07, -0.016, 0.24], [0, -0.016, 0.33], M.DOOR).disc(0, -0.02, 0.16, 0.022, 0.034, 10, M.GOLD);
      k.box(-0.12, 0.12, -0.22, 0, -0.2, 0.034, M.PALE, 'nb').box(-0.15, 0.15, -0.27, 0, -0.2, 0.016, M.PALE, 'nb').gleam(0, -0.05, 0.2, 0.2);
    } else if (inn) {
      // An inn's: a wide porch on posts with a lamp in it, a bench, and the board over the street.
      gate(k, 0, 0.15, 0.2, { lamp: false });
      k.quad([-0.07, -0.016, 0.1], [0.07, -0.016, 0.1], [0.07, -0.016, 0.19], [-0.07, -0.016, 0.19], M.WINDOW, { unit: true });
      for (const x of [-0.17, 0.17]) k.beam([x, -0.17, -0.1], [x, -0.17, 0.26], 0.022);
      for (const q of [-1, 1]) {
        const c: V[] = [[q * 0.21, -0.2, 0.235], [q * 0.21, 0, 0.235], [0, 0, 0.37], [0, -0.2, 0.37]];
        if (q < 0) c.reverse();
        k.quad(c[0]!, c[1]!, c[2]!, c[3]!, M.ROOF);
        k.beam([q * 0.21, -0.2, 0.235], [0, -0.2, 0.37], 0.02);
      }
      k.tri([-0.19, -0.19, 0.245], [0.19, -0.19, 0.245], [0, -0.19, 0.36], M.WALL);
      k.box(-0.014, 0.014, -0.185, -0.157, 0.2, 0.235, M.LAMP, '').gleam(0, -0.17, 0.21, 0.3);
      k.box(-0.36, -0.2, -0.1, -0.05, 0.045, 0.058, M.PLANK, 'b').box(-0.35, -0.335, -0.09, -0.06, -0.1, 0.045, M.PLANK, 'bt').box(-0.225, -0.21, -0.09, -0.06, -0.1, 0.045, M.PLANK, 'bt');
      board(k, 0.33, 0, 0.37);
    } else {
      gate(k, 0, 0.13, 0.185, { hood: roof === 'tiled', lamp: true });
    }
  });
  return k.done();
}
/** Over the place where four rooms meet: without it the roofs' slopes would leave a pit there. */
export function fill(roof: Roof): Model {
  const k = new Kit();
  const s = STYLE[roof];
  if (roof === 'turf') k.lathe(0, 0, [[0.92, 0.25], [0.8, 0.40], [0.64, 0.51], [0.46, 0.58], [0.26, 0.625], [0, 0.64]], 22, M.TURF, 0.1);
  else {
    const [r, z, top] = [0.5, s.ridge - 0.012, s.ridge + (roof === 'hewn' ? 0.02 : 0.16)];
    for (let q = 0; q < 4; q++) k.put(0, 0, 0, (q * Math.PI) / 2, () => k.tri([-r, -r, z], [r, -r, z], [0, 0, top], s.part, undefined, s.soft));
  }
  return k.done();
}
/** A chimney at a house's side, and one that stands in its roof. */
export function chimney(roof: Roof): Model {
  const k = new Kit();
  if (roof === 'turf') stack(k, 0.05, 0.08, 0.3, 0.66, 0.1, 0.1, { neck: 0 });
  else if (roof === 'tiled') stack(k, 0, -0.43, DEEP, 1.12, 0.21, 0.13, { pots: 2, neck: 0.55 });
  else if (roof === 'hewn') stack(k, 0.1, 0.1, 0.6, 0.86, 0.13, 0.13, { pots: 0, neck: 0, part: M.WALL });
  else stack(k, 0.06, 0.05, 0.4, 0.9, 0.14, 0.14, { neck: 0 });
  return k.done();
}
