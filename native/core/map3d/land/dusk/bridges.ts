// Bridges, piers and the ferry: of each people and of what the map says that
// they are of (crossing.ts). A bridge lies along x from land to land, -SPAN to
// SPAN; z = 0 is the line between its ends, and it goes UNDER into the river.
// Those of several rooms are pieces from side to side of a room, whose arches
// and piers go on evenly from one to the next. Pure.

import { type Part, SPAN, type Style, rise } from '../crossing';
import { Kit, M, type Model, type V, rand } from './kit';

const UNDER = 0.48;
type Detail = 0 | 1 | 2;
type Line = (x: number) => number;

/** A vault: its middle, half its width, how high its top is over where it springs, that height; how it is bent. */
interface Vault { at: number; half: number; springs: number; tall: number; form: 'round' | 'pointed' | 'corbel' }
const over = (v: Vault, x: number): number => {
  const t = Math.min(1, Math.abs(x - v.at) / v.half);
  return v.springs + v.tall * (v.form === 'round' ? Math.sqrt(1 - t * t) : v.form === 'pointed' ? 1 - t ** 1.7 : Math.min(1, (1 - t) * 2.2));
};

interface Masonry {
  from: number;
  to: number;
  deck: Line;
  vaults: readonly Vault[];
  /** Half the way's width, and the parapet: how thick, how high (by side). */
  wide: number;
  thick: number;
  high: (x: number, side: number) => number;
  wall: number;
  way: number;
  /** The parapet's stones on top stand out so far. */
  cope?: number;
  copeOf?: number;
}
/** A bridge of masonry: walls with vaults through them, the way on top, parapets. */
function masonry(k: Kit, d: Detail, m: Masonry): void {
  const n = d === 0 ? 12 : d === 1 ? 6 : 3;
  const xs = [m.from, m.to];
  for (const v of m.vaults) for (let i = 0; i <= n; i++) xs.push(v.at - v.half * (v.form === 'round' ? Math.cos((i / n) * Math.PI) : 1 - (2 * i) / n));
  const steps = d === 0 ? 12 : d === 1 ? 6 : 3;
  for (let i = 1; i < steps; i++) xs.push(m.from + ((m.to - m.from) * i) / steps);
  const at = [...new Set(xs.map((x) => Math.round(x * 1e4) / 1e4))].filter((x) => x >= m.from - 1e-6 && x <= m.to + 1e-6).sort((a, b) => a - b);
  const out = m.wide + m.thick;
  for (let i = 0; i + 1 < at.length; i++) {
    const [a, b] = [at[i]!, at[i + 1]!];
    const v = m.vaults.find((q) => Math.abs((a + b) / 2 - q.at) < q.half);
    const [ua, ub] = v ? [over(v, a), over(v, b)] : [-UNDER, -UNDER];
    const [za, zb] = [m.deck(a), m.deck(b)];
    k.quad([a, -m.wide, za], [b, -m.wide, zb], [b, m.wide, zb], [a, m.wide, za], m.way, { nv: d ? 1 : 2, soft: 0.8 });
    if (v) k.quad([b, -out, ub], [a, -out, ua], [a, out, ua], [b, out, ub], m.wall, { nv: d ? 1 : 3, soft: 0.5 });
    for (const s of [-1, 1]) {
      const [ha, hb] = [za + m.high(a, s), zb + m.high(b, s)];
      const q = (p: V, r: V, t: V, w: V, part: number, nv = 1): void => void (s < 0 ? k.quad(p, r, t, w, part, { nv }) : k.quad(r, p, w, t, part, { nv }));
      q([a, s * out, ua], [b, s * out, ub], [b, s * out, hb], [a, s * out, ha], m.wall, d ? 1 : 3);
      q([b, s * m.wide, zb], [a, s * m.wide, za], [a, s * m.wide, ha], [b, s * m.wide, hb], m.wall);
      const c = d ? 0 : (m.cope ?? 0);
      const [i0, i1] = [m.wide - c, out + c];
      if (c) {
        q([a, s * i1, ha], [b, s * i1, hb], [b, s * i1, hb + 0.016], [a, s * i1, ha + 0.016], m.copeOf ?? m.wall);
        q([b, s * i0, hb], [a, s * i0, ha], [a, s * i0, ha + 0.016], [b, s * i0, hb + 0.016], m.copeOf ?? m.wall);
      }
      const up = c ? 0.016 : 0;
      q([a, s * i1, ha + up], [b, s * i1, hb + up], [b, s * i0, hb + up], [a, s * i0, ha + up], m.copeOf ?? m.wall);
    }
  }
  // The upright sides of what stands between the vaults.
  for (const v of m.vaults) for (const s of [-1, 1]) {
    const x = v.at + s * v.half;
    if (x <= m.from || x >= m.to) continue;
    const z = over(v, x);
    if (s < 0) k.quad([x, -out, -UNDER], [x, out, -UNDER], [x, out, z], [x, -out, z], m.wall, { nv: d ? 1 : 2 });
    else k.quad([x, out, -UNDER], [x, -out, -UNDER], [x, -out, z], [x, out, z], m.wall, { nv: d ? 1 : 2 });
  }
  if (d > 1) return;
  // The ring of stones round each vault.
  for (const v of m.vaults) {
    const r = d ? 5 : 11;
    for (let i = 0; i < r; i++) for (const s of [-1, 1]) {
      const p = (j: number, w: number): V => { const t = (j / r) * 2 - 1; const x = v.at + v.half * (v.form === 'round' ? -Math.cos((j / r) * Math.PI) : t); const o = over(v, x); return [v.at + (x - v.at) * (1 + w / v.half), s * (out + 0.007), Math.max(o, v.springs) + w * (v.form === 'round' ? Math.sin((j / r) * Math.PI) : 1)]; };
      const [a, b] = [i + 0.05, i + 0.95];
      const w = 0.03 + 0.006 * (i % 2);
      if (s < 0) k.quad(p(a, 0), p(b, 0), p(b, w), p(a, w), m.copeOf ?? m.wall);
      else k.quad(p(b, 0), p(a, 0), p(a, w), p(b, w), m.copeOf ?? m.wall);
    }
  }
}
/** A stout post where a parapet ends. */
const post = (k: Kit, x: number, y: number, z: number, w: number, high: number, part: number, cap = part): void =>
  void k.box(x - w, x + w, y - w, y + w, -UNDER, z + high, part, 'b', 2).box(x - w * 1.25, x + w * 1.25, y - w * 1.25, y + w * 1.25, z + high, z + high + w * 0.45, cap, '');
/** What parts the stream before a pier, pointed, up to a slanting top. */
function cutwater(k: Kit, x: number, half: number, y: number, long: number, top: number, part: number): void {
  for (const s of [-1, 1]) {
    const [a, b, c]: V[] = [[x - half, s * y, -UNDER], [x, s * (y + long), -UNDER], [x + half, s * y, -UNDER]] as V[] as [V, V, V];
    const up = (p: V, z: number): V => [p[0], p[1], z];
    const [p, q, r] = s < 0 ? [a!, b!, c!] : [c!, b!, a!];
    k.quad(p, q, up(q, top - 0.05), up(p, top), part, { nv: 2 }).quad(q, r, up(r, top), up(q, top - 0.05), part, { nv: 2 }).tri(up(p, top), up(q, top - 0.05), up(r, top), part);
  }
}

interface Timber { from?: number; to?: number; deck: Line; wide: number; boards: number; part?: number; gaps?: boolean; next: () => number }
/** Boards across, on two beams. */
function boards(k: Kit, d: Detail, t: Timber): void {
  const { from = -SPAN, to = SPAN, part = M.PLANK } = t;
  const n = d === 0 ? t.boards : d === 1 ? Math.ceil(t.boards / 2) : 4;
  for (let i = 0; i < n; i++) {
    const [a, b] = [from + ((to - from) * i) / n, from + ((to - from) * (i + (d > 1 ? 1 : 0.9))) / n];
    if (t.gaps && d < 2 && i > 1 && i < n - 2 && t.next() < 0.14) continue;
    const [w0, w1] = [t.wide + (d ? 0 : 0.012 * (t.next() - 0.5) * (t.gaps ? 3 : 1)), t.wide + (d ? 0 : 0.012 * (t.next() - 0.5) * (t.gaps ? 3 : 1))];
    const tilt = t.gaps && !d ? 0.012 * (t.next() - 0.5) : 0;
    const [za, zb] = [t.deck(a), t.deck(b)];
    const [p, q, r, s]: [V, V, V, V] = [[a, -w0, za - tilt], [b, -w0, zb - tilt], [b, w1, zb + tilt], [a, w1, za + tilt]];
    const low = (v: V): V => [v[0], v[1], v[2] - 0.018];
    k.quad(p, q, r, s, part).quad(low(p), low(q), q, p, part).quad(low(r), low(s), s, r, part);
    if (!d) k.quad(low(q), low(r), r, q, part).quad(low(s), low(p), p, s, part);
  }
  if (d > 1) return;
  const m = d ? 4 : 8;
  for (const y of [-t.wide * 0.68, t.wide * 0.68]) for (let i = 0; i < m; i++) { const [a, b] = [from + ((to - from) * i) / m, from + ((to - from) * (i + 1)) / m]; k.beam([a, y, t.deck(a) - 0.038], [b, y, t.deck(b) - 0.038], 0.032); }
}
/** A line that hangs or lies along the bridge. */
function along(k: Kit, from: number, to: number, n: number, y: number, z: Line, thick: number, part: number): void {
  for (let i = 0; i < n; i++) { const [a, b] = [from + ((to - from) * i) / n, from + ((to - from) * (i + 1)) / n]; k.beam([a, y, z(a)], [b, y, z(b)], thick, part, 4); }
}

const piece = (style: string): { style: Style; part: Part; worn: boolean } => {
  const [s, p, w] = style.split('-') as [Style, Part | undefined, string | undefined];
  return { style: s, part: p ?? 'alone', worn: w === 'worn' };
};

/** `what`: a style, for those of several rooms with its part (`road-from`, `road-to-worn`), or `pier`, `mole`, `stumps`, `ferry`, a ship. */
export function spanModel(what: string, d: Detail): Model {
  const k = new Kit();
  k.foot = [0, 0];
  const next = rand(what.length * 7 + what.charCodeAt(1));
  if (what === 'pier') pier(k, d, next);
  else if (what === 'stage') stage(k, d);
  else if (what === 'mole') mole(k, d);
  else if (what === 'stumps') stumps(k, d, next);
  else if (what === 'ferry') ferry(k, d);
  else if (what === 'ropeferry') ropeferry(k, d);
  else if (what === 'skiff') skiff(k, d);
  else if (what === 'greyship') greyship(k, d);
  else if (what === 'swan') swan(k, d);
  else if (what === 'ship') ship(k, d);
  else if (what === 'fallhigh') fall(k, d, next);
  else if (what === 'sill') sill(k, d);
  else if (what === 'sillLeft' || what === 'sillRight') bank(k, d, next, what === 'sillLeft' ? -1 : 1);
  else {
    const { style, part, worn } = piece(what);
    const deck: Line = (x) => rise(style, part, x);
    MAKE[style](k, d, deck, next, part, worn);
  }
  return k.done(d > 1, 0.9);
}

type Make = (k: Kit, d: Detail, deck: Line, next: () => number, part: Part, worn: boolean) => void;
const ends = [-SPAN, SPAN] as const;
const sides = [-1, 1] as const;
const MAKE: Readonly<Record<Style, Make>> = {
  stone(k, d, deck) {
    masonry(k, d, { from: -SPAN, to: SPAN, deck, vaults: [{ at: 0, half: 0.36, springs: -0.22, tall: 0.27, form: 'round' }], wide: 0.165, thick: 0.045, high: () => 0.075, wall: M.STONE, way: M.FLAG, cope: 0.008, copeOf: M.BLOCK });
    if (d < 2) for (const x of ends) for (const s of sides) post(k, x, s * 0.19, 0, 0.042, 0.1, M.STONE, M.BLOCK);
  },
  great(k, d, deck) {
    masonry(k, d, {
      from: -SPAN, to: SPAN, deck, vaults: [{ at: -0.41, half: 0.145, springs: -0.2, tall: 0.16, form: 'round' }, { at: 0, half: 0.185, springs: -0.18, tall: 0.2, form: 'round' }, { at: 0.41, half: 0.145, springs: -0.2, tall: 0.16, form: 'round' }],
      wide: 0.18, thick: 0.045, high: () => 0.08, wall: M.BLOCK, way: M.FLAG, cope: 0.01,
    });
    if (d < 2) for (const s of sides) for (const x of ends) post(k, x, s * 0.205, 0, 0.055, 0.125, M.BLOCK);
    if (d < 2) for (const x of [-0.225, 0.225]) {
      cutwater(k, x, 0.045, 0.22, 0.09, -0.03, M.BLOCK);
      // (Over each pier the parapet stands out, for those who meet a cart.)
      for (const s of sides) k.box(x - 0.045, x + 0.045, s < 0 ? -0.265 : 0.19, s < 0 ? -0.19 : 0.265, deck(x) - 0.05, deck(x) + 0.095, M.BLOCK, '');
    }
  },
  ruin(k, d, deck, next) {
    const fallen = Array.from({ length: 40 }, () => next());
    const high = (x: number, s: number): number => { const v = fallen[Math.max(0, Math.min(19, Math.round((x + SPAN) * 12))) + (s > 0 ? 20 : 0)]!; return v < 0.4 ? 0 : v < 0.65 ? 0.03 : 0.075; };
    masonry(k, d, { from: -SPAN, to: SPAN, deck: (x) => deck(x) - (d < 2 && Math.abs(x - 0.2) < 0.07 ? 0.02 : 0), vaults: [{ at: -0.05, half: 0.34, springs: -0.22, tall: 0.25, form: 'round' }], wide: 0.155, thick: 0.05, high, wall: M.STONE, way: M.FLAG });
    if (d > 1) return;
    for (let i = 0; i < 9; i++) k.lump([(next() - 0.5) * 1.1, (next() < 0.5 ? -1 : 1) * (0.25 + 0.14 * next()), -0.17], [0.05, 0.045, 0.05], 0, 0.3, i + 3, M.ROCK, 1);
    for (let i = 0; i < 5; i++) k.lump([(next() - 0.5) * 1.2, (i % 2 ? 1 : -1) * 0.15, deck(0) * 0.6 + 0.02], [0.03, 0.025, 0.022], 0, 0.3, i + 21, M.ROCK, 1);
    for (const [x, s] of [[-SPAN, -1], [SPAN, 1]] as const) post(k, x, s * 0.18, 0, 0.045, 0.08, M.STONE);
    for (const x of [-0.5, 0.42]) k.lump([x, -0.215, -0.02], [0.07, 0.025, 0.09], d ? 0 : 1, 0.2, 9, M.LEAF);
  },
  dwarf(k, d, deck) {
    masonry(k, d, { from: -SPAN, to: SPAN, deck, vaults: [{ at: -0.24, half: 0.185, springs: -0.2, tall: 0.2, form: 'corbel' }, { at: 0.24, half: 0.185, springs: -0.2, tall: 0.2, form: 'corbel' }], wide: 0.17, thick: 0.05, high: (x) => (Math.abs(Math.abs(x) - 0.38) < 0.13 || Math.abs(x) < 0.1 ? 0.095 : 0.07), wall: M.BASALT, way: M.FLAG });
    if (d > 1) return;
    for (const x of [...ends, 0]) for (const s of sides) {
      post(k, x, s * 0.2, x ? 0 : deck(0), 0.05, x ? 0.17 : 0.11, M.BASALT);
      if (x) k.box(x - 0.03, x + 0.03, s * 0.2 - 0.03, s * 0.2 + 0.03, 0.19, 0.215, M.BASALT, 'b').box(x - 0.053, x + 0.053, s * 0.2 - 0.053, s * 0.2 + 0.053, 0.12, 0.135, M.GOLD, '');
    }
    cutwater(k, 0, 0.055, 0.22, 0.07, -0.02, M.BASALT);
  },
  elf(k, d, deck) {
    // One slender leap from bank to bank.
    masonry(k, d, { from: -SPAN, to: SPAN, deck, vaults: [{ at: 0, half: 0.62, springs: -0.3, tall: 0.42, form: 'round' }], wide: 0.13, thick: 0.02, high: () => 0.02, wall: M.PALE, way: M.PALE });
    if (d > 1) return;
    const n = d ? 6 : 14;
    for (const s of sides) {
      along(k, -SPAN, SPAN, d ? 6 : 14, s * 0.14, (x) => deck(x) + 0.095, 0.012, M.PALE);
      for (let i = 0; i < n; i++) { const [a, b] = [-SPAN + (2 * SPAN * i) / n, -SPAN + (2 * SPAN * (i + 1)) / n]; const m = (a + b) / 2; if (!d) k.beam([a, s * 0.14, deck(a) + 0.02], [m, s * 0.14, deck(m) + 0.095], 0.007, M.PALE).beam([m, s * 0.14, deck(m) + 0.095], [b, s * 0.14, deck(b) + 0.02], 0.007, M.PALE); else k.beam([m, s * 0.14, deck(m)], [m, s * 0.14, deck(m) + 0.095], 0.008, M.PALE); }
      for (const x of ends) k.lathe(x, s * 0.14, [[0.03, -UNDER], [0.026, 0.0], [0.017, 0.05], [0.017, 0.12], [0.026, 0.15]], d ? 5 : 8, M.PALE, 0.4).lathe(x, s * 0.14, [[0.026, 0.15], [0.02, 0.18], [0, 0.225]], d ? 5 : 8, M.GOLD, 0.4);
    }
  },
  hobbit(k, d, deck, next) {
    boards(k, d, { deck, wide: 0.165, boards: 19, next });
    // Low walls of field stone at the banks, and a rail painted once.
    for (const s of sides) for (const x of ends) k.box(x > 0 ? x - 0.16 : x - 0.03, x > 0 ? x + 0.03 : x + 0.16, s * 0.185 - 0.035, s * 0.185 + 0.035, -UNDER, 0.085, M.STONE, 'b', 2);
    if (d > 1) { for (const s of sides) k.quad([-0.6, s * 0.17, 0.1], [0.6, s * 0.17, 0.1], [0.6, s * 0.17, 0.2], [-0.6, s * 0.17, 0.2], M.PLANK); return; }
    for (const s of sides) {
      along(k, -0.62, 0.62, d ? 4 : 10, s * 0.17, (x) => deck(x) + 0.115, 0.022, M.PLANK);
      along(k, -0.62, 0.62, d ? 4 : 10, s * 0.17, (x) => deck(x) + 0.06, 0.014, M.PLANK);
      for (const x of [-0.6, -0.36, -0.12, 0.12, 0.36, 0.6]) k.beam([x, s * 0.17, deck(x) - 0.07], [x, s * 0.17, deck(x) + 0.135], 0.024, M.BEAM);
      for (const x of [-0.3, 0.3]) k.beam([x, s * 0.13, -UNDER], [x, s * 0.13, deck(x) - 0.03], 0.045, M.BEAM).beam([x, s * 0.13, -0.12], [x * 0.35, s * 0.13, deck(x * 0.35) - 0.05], 0.028, M.BEAM);
      if (!d) for (const x of ends) for (let i = 0; i < 3; i++) k.lump([x + (x > 0 ? -1 : 1) * (0.02 + i * 0.05), s * 0.185, 0.095], [0.032, 0.028, 0.028], 0, 0.25, i + 4, i % 2 ? M.LEAF : M.BLOOM);
    }
    for (const x of [-0.3, 0.3]) k.beam([x, -0.17, -0.1], [x, 0.17, -0.1], 0.03, M.BEAM);
  },
  slab(k, d, deck, next) {
    // One great flat rock that lies from bank to bank.
    const n = [12, 6, 3][d]!;
    const edge = Array.from({ length: (n + 1) * 4 }, () => next());
    const at = (i: number, s: number, low: boolean): V => { const x = -SPAN + (2 * SPAN * i) / n; const v = edge[i * 4 + (s > 0 ? 2 : 0) + (low ? 1 : 0)]!; return [x, s * (0.17 + 0.07 * v - (low ? 0.05 : 0)), low ? deck(x) - 0.13 - 0.04 * v : deck(x) + 0.012 * v]; };
    for (let i = 0; i < n; i++) k.quad(at(i, -1, false), at(i + 1, -1, false), at(i + 1, 1, false), at(i, 1, false), M.ROCK).quad(at(i, -1, true), at(i + 1, -1, true), at(i + 1, -1, false), at(i, -1, false), M.ROCK).quad(at(i + 1, 1, true), at(i, 1, true), at(i, 1, false), at(i + 1, 1, false), M.ROCK).quad(at(i + 1, -1, true), at(i, -1, true), at(i, 1, true), at(i + 1, 1, true), M.ROCK);
    for (const x of ends) for (const s of sides) k.lump([x * 0.93, s * 0.17, -0.12], [0.17, 0.13, 0.15], d ? 0 : 1, 0.24, 5 + s + (x > 0 ? 3 : 0), M.ROCK, 0.9);
  },
  iron(k, d, deck, next) {
    boards(k, d, { deck, wide: 0.16, boards: 13, part: M.IRON, next });
    for (const x of ends) k.box(x - 0.07, x + 0.07, -0.22, 0.22, -UNDER, -0.01, M.BASALT, 'b', 2);
    if (d > 1) { for (const s of sides) k.quad([-SPAN, s * 0.17, 0], [SPAN, s * 0.17, 0], [SPAN, s * 0.17, 0.16], [-SPAN, s * 0.17, 0.16], M.IRON); return; }
    const n = d ? 4 : 8;
    for (const s of sides) {
      along(k, -SPAN, SPAN, n, s * 0.175, (x) => deck(x) + 0.13, 0.02, M.IRON);
      along(k, -SPAN, SPAN, n, s * 0.175, (x) => deck(x) - 0.03, 0.03, M.IRON);
      for (let i = 0; i < n; i++) {
        const [a, b] = [-SPAN + (2 * SPAN * i) / n, -SPAN + (2 * SPAN * (i + 1)) / n];
        k.beam([a, s * 0.175, deck(a) - 0.02], [b, s * 0.175, deck(b) + 0.13], 0.011, M.IRON).beam([a, s * 0.175, deck(a) + 0.13], [b, s * 0.175, deck(b) - 0.02], 0.011, M.IRON).beam([b, s * 0.175, deck(b) - 0.03], [b, s * 0.175, deck(b) + 0.135], 0.016, M.IRON);
      }
      for (const x of ends) post(k, x, s * 0.18, 0, 0.045, 0.17, M.BASALT, M.IRON);
    }
    k.quad([0.3, -0.12, -UNDER], [0.3, 0.12, -UNDER], [0.3, 0.12, deck(0.3) - 0.03], [0.3, -0.12, deck(0.3) - 0.03], M.IRON);
  },
  gilded(k, d, deck, next) {
    boards(k, d, { deck, wide: 0.14, boards: 21, part: M.PALE, next });
    const hangs: Line = (x) => 0.13 + 0.33 * (x / SPAN) ** 2;
    for (const s of sides) for (const x of ends) {
      k.lathe(x, s * 0.155, [[0.045, -UNDER], [0.038, 0.02], [0.022, 0.06], [0.019, 0.42], [0.034, 0.46]], d ? 5 : 8, M.PALE, 0.4).lathe(x, s * 0.155, [[0.034, 0.46], [0.03, 0.49], [0.012, 0.52], [0, 0.56]], d ? 5 : 8, M.GOLD, 0.4);
    }
    if (d > 1) return;
    const n = d ? 6 : 16;
    for (const s of sides) {
      along(k, -SPAN, SPAN, n, s * 0.155, hangs, 0.014, M.GOLD);
      along(k, -SPAN, SPAN, d ? 4 : 8, s * 0.145, (x) => deck(x) - 0.012, 0.018, M.GOLD);
      for (let i = 1; i < n; i++) { const x = -SPAN + (2 * SPAN * i) / n; k.beam([x, s * 0.145, deck(x)], [x, s * 0.155, hangs(x)], 0.006, M.GOLD); }
    }
    for (const x of ends) k.beam([x, -0.155, 0.4], [x, 0.155, 0.4], 0.018, M.PALE);
  },
  plank(k, d, deck, next) {
    boards(k, d, { deck, wide: 0.155, boards: 17, next });
    if (d > 1) { for (const s of sides) k.quad([-SPAN, s * 0.15, 0.06], [SPAN, s * 0.15, 0.06], [SPAN, s * 0.15, 0.16], [-SPAN, s * 0.15, 0.16], M.BEAM); return; }
    for (const s of sides) {
      along(k, -SPAN, SPAN, d ? 4 : 8, s * 0.15, (x) => deck(x) + 0.12, 0.022, M.BEAM);
      along(k, -SPAN, SPAN, d ? 4 : 8, s * 0.15, (x) => deck(x) + 0.065, 0.014, M.BEAM);
      for (const x of [-0.74, -0.5, -0.25, 0, 0.25, 0.5, 0.74]) k.beam([x, s * 0.15, deck(x) - 0.05], [x, s * 0.15, deck(x) + 0.14], 0.026, M.BEAM);
    }
    for (const x of [-0.42, 0, 0.42]) {
      for (const s of sides) k.beam([x, s * 0.2, -UNDER], [x, s * 0.12, deck(x) - 0.03], 0.045, M.BARK, d ? 4 : 6);
      k.beam([x, -0.19, deck(x) - 0.065], [x, 0.19, deck(x) - 0.065], 0.036, M.BEAM);
      if (!d) k.beam([x, -0.18, -0.24], [x, 0.14, deck(x) - 0.08], 0.018, M.BEAM).beam([x, 0.18, -0.24], [x, -0.14, deck(x) - 0.08], 0.018, M.BEAM);
    }
  },
  old(k, d, deck, next) {
    boards(k, d, { deck, wide: 0.14, boards: 16, gaps: true, next });
    if (d > 1) return;
    // One rail left, and that not whole.
    along(k, -SPAN, 0.1, d ? 3 : 5, 0.14, (x) => deck(x) + 0.1 + 0.012 * Math.sin(x * 9), 0.018, M.BARK);
    k.beam([0.12, 0.14, deck(0.12) + 0.09], [0.36, 0.17, deck(0.36) + 0.005], 0.018, M.BARK);
    for (const [x, s, h, l] of [[-0.74, 1, 0.13, 0.01], [-0.45, 1, 0.12, -0.02], [-0.16, 1, 0.125, 0.015], [0.1, 1, 0.115, 0.03], [0.5, 1, 0.07, 0.03], [0.74, 1, 0.12, 0], [-0.74, -1, 0.11, -0.01], [-0.3, -1, 0.05, -0.02], [0.3, -1, 0.09, -0.03], [0.74, -1, 0.12, 0.01]] as const) k.beam([x, s * 0.14, deck(x) - 0.05], [x + l, s * (0.14 + l * 0.6), deck(x) + h], 0.022, M.BARK);
    for (const x of [-0.4, 0.05, 0.45]) for (const s of sides) k.beam([x + 0.02 * s, s * 0.17, -UNDER], [x, s * 0.11, deck(x) - 0.03], 0.036, M.BARK);
  },
  covered(k, d, deck, next) {
    MAKE.plank(k, d, deck, next, 'alone', false);
    const [eave, ridge] = [0.36, 0.5];
    // The roof, an afterthought: of odd boards, on posts of its own.
    const n = d ? 2 : 6;
    for (let i = 0; i < n; i++) {
      const [a, b] = [-0.7 + (1.4 * i) / n, -0.7 + (1.4 * (i + 1)) / n];
      const h = d ? 0 : 0.012 * Math.sin(i * 2.7);
      k.quad([a, -0.24, eave - 0.03 + h], [b, -0.24, eave - 0.03 + h], [b, 0, ridge + h], [a, 0, ridge + h], M.ROOF, { nv: d ? 1 : 2 }).quad([b, 0.24, eave - 0.03 - h], [a, 0.24, eave - 0.03 - h], [a, 0, ridge - h], [b, 0, ridge - h], M.ROOF, { nv: d ? 1 : 2 });
      k.quad([b, -0.24, eave - 0.045 + h], [a, -0.24, eave - 0.045 + h], [a, 0, ridge - 0.02 + h], [b, 0, ridge - 0.02 + h], M.PLANK).quad([a, 0.24, eave - 0.045 - h], [b, 0.24, eave - 0.045 - h], [b, 0, ridge - 0.02 - h], [a, 0, ridge - 0.02 - h], M.PLANK);
    }
    if (d > 1) return;
    for (const x of [-0.62, 0, 0.62]) {
      for (const s of sides) k.beam([x, s * 0.18, deck(x) - 0.06], [x, s * 0.18, eave], 0.03, M.BEAM);
      k.beam([x, -0.2, eave], [x, 0.2, eave], 0.026, M.BEAM).beam([x, 0, eave], [x, 0, ridge - 0.02], 0.024, M.BEAM);
    }
    for (const s of sides) k.beam([-0.68, s * 0.18, eave], [0.68, s * 0.18, eave], 0.028, M.BEAM);
  },
  rope(k, d, deck, next) {
    boards(k, d, { deck, wide: 0.115, boards: 24, gaps: true, next });
    if (d > 1) return;
    const hand: Line = (x) => deck(x) + 0.115 + 0.06 * (x / SPAN) ** 2;
    const n = d ? 6 : 14;
    for (const s of sides) {
      for (const x of ends) k.beam([x + Math.sign(x) * 0.05, s * 0.15, -0.3], [x, s * 0.14, 0.26], 0.042, M.BARK, d ? 4 : 6);
      along(k, -SPAN, SPAN, n, s * 0.135, hand, 0.011, M.HAY);
      along(k, -SPAN, SPAN, n, s * 0.115, (x) => deck(x) - 0.012, 0.016, M.HAY);
      for (let i = 1; i < n; i++) { const x = -SPAN + (2 * SPAN * i) / n; k.beam([x, s * 0.115, deck(x) - 0.01], [x + 0.015, s * 0.135, hand(x)], 0.006, M.HAY); }
      // (Made fast in the ground behind the posts.)
      for (const x of ends) k.beam([x, s * 0.14, 0.24], [x + Math.sign(x) * 0.14, s * 0.19, -0.02], 0.011, M.HAY);
    }
    for (const x of ends) k.beam([x, -0.14, 0.05], [x, 0.14, 0.05], 0.03, M.BARK);
  },
  log(k, d, deck, next) {
    const n = d === 0 ? 10 : d === 1 ? 6 : 3;
    const round = d === 0 ? 10 : d === 1 ? 7 : 4;
    const [from, to] = [-SPAN - 0.06, SPAN + 0.14];
    const r = (x: number): number => 0.155 - 0.035 * ((x - from) / (to - from)) + (d ? 0 : 0.006 * Math.sin(x * 17));
    // Worn flat on top by feet.
    const at = (i: number, j: number): V => { const x = from + ((to - from) * i) / n; const t = ((j + 0.5) / round) * 2 * Math.PI; const q = r(x); return [x, Math.sin(t) * q, deck(x) - q * 0.86 + Math.min(0.86, Math.cos(t)) * q]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < round; j++) k.quad(at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), at(i, j), M.BARK, { soft: 0.4 });
    for (let j = 1; j + 1 < round; j++) k.tri(at(n, 0), at(n, j + 1), at(n, j), M.HAY).tri(at(0, 0), at(0, j), at(0, j + 1), M.BARK);
    if (d > 1) return;
    // Its root, torn out of the bank; stubs of boughs; moss.
    for (let i = 0; i < 9; i++) { const t = (i / 9) * 2 * Math.PI + 0.3 * next(); const l = 0.17 + 0.09 * next(); k.beam([from + 0.05, Math.sin(t) * 0.07, -0.1 + Math.cos(t) * 0.07], [from - 0.05 - 0.05 * next(), Math.sin(t) * l, Math.max(-0.2, -0.08 + Math.cos(t) * l)], 0.042, M.BARK); }
    k.lump([from - 0.02, 0, -0.1], [0.05, 0.13, 0.13], d ? 0 : 1, 0.25, 4, M.BARK);
    for (const [x, s, l] of [[-0.3, 1, 0.16], [0.18, -1, 0.2], [0.47, 1, 0.13], [0.62, -1, 0.16]] as const) k.beam([x, s * 0.08, deck(x) - 0.07], [x + 0.1, s * (0.1 + l), deck(x) + 0.02 + l * 0.3], 0.032, M.BARK);
    for (const [x, y, s] of [[-0.52, 0.11, 0.09], [-0.1, -0.12, 0.11], [0.34, 0.1, 0.08]] as const) k.lump([x, y, deck(x) - 0.045], [s, 0.045, 0.05], d ? 0 : 1, 0.2, Math.round(s * 100), M.TURF);
  },
  logs(k, d, deck, next) {
    const round = d === 0 ? 8 : d === 1 ? 6 : 4;
    for (const [i, y] of [-0.105, 0, 0.105].entries()) {
      const [a, b, r] = [-SPAN - 0.05 * next(), SPAN + 0.07 * next(), 0.054 + 0.006 * next()];
      k.beam([a, y, deck(a) - r * 0.6], [0.02 * i, y + 0.01 * (i - 1), deck(0) - r * 0.6], r * 1.45, M.BARK, round).beam([0.02 * i, y + 0.01 * (i - 1), deck(0) - r * 0.6], [b, y, deck(b) - r * 0.6], r * 1.45, M.BARK, round);
    }
    if (d > 1) return;
    for (const x of [-0.55, -0.02, 0.5]) { k.box(x - 0.018, x + 0.018, -0.17, 0.17, deck(x) - 0.09, deck(x) + 0.022, M.HAY, ''); }
    k.lump([0.3, 0.13, deck(0.3) - 0.03], [0.09, 0.03, 0.035], 0, 0.2, 3, M.TURF);
  },
  road(k, d, deck, next, part, worn) {
    // The dwarves' highway on its columns: two openings a room, all of the same width.
    const from = part === 'from' ? -SPAN : -0.5;
    const to = part === 'to' ? SPAN : 0.5;
    const vaults: Vault[] = [-0.25, 0.25].filter((x) => !(part === 'from' && x < 0) && !(part === 'to' && x > 0)).map((at) => ({ at, half: 0.175, springs: -0.2, tall: 0.215, form: 'round' }));
    const fallen = Array.from({ length: 12 }, () => next());
    const high = (x: number, s: number): number => (worn && s > 0 && d < 2 ? (fallen[Math.max(0, Math.min(11, Math.round((x + 0.5) * 9)))]! < 0.72 ? -0.012 : 0.05) : 0.08);
    masonry(k, d, { from, to, deck, vaults, wide: 0.18, thick: 0.045, high, wall: M.BLOCK, way: M.FLAG, cope: worn ? 0 : 0.01 });
    if (d > 1) return;
    for (const x of [-0.5, 0, 0.5]) {
      if (x <= from + 1e-6 && part === 'from') continue;
      if ((part === 'from' && x < 0) || (part === 'to' && x > 0)) continue;
      // (One that stands on the border between two rooms is made by the one after it.)
      if (x === 0.5) continue;
      if (x === -0.5 && part === 'from') continue;
      cutwater(k, x, 0.062, 0.222, 0.075, -0.03, M.BASALT);
      if (!(worn && x === 0)) for (const s of sides) k.box(x - 0.04, x + 0.04, s < 0 ? -0.245 : 0.17, s < 0 ? -0.17 : 0.245, deck(x) - 0.04, deck(x) + 0.12, M.BASALT, '');
    }
    for (const s of sides) if (part !== 'mid') post(k, part === 'from' ? -SPAN : SPAN, s * 0.205, 0, 0.055, 0.17, M.BASALT);
    if (worn) for (let i = 0; i < 8; i++) k.lump([-0.35 + 0.8 * next(), 0.28 + 0.16 * next(), -0.16], [0.07, 0.055, 0.06], 0, 0.3, i + 3, i % 3 ? M.BLOCK : M.BARK, 1);
  },
};

/** A platform of boards on piles, a whole room, so that piers go on into each other. */
function pier(k: Kit, d: Detail, next: () => number): void {
  boards(k, d, { from: -0.5, to: 0.5, deck: () => 0, wide: 0.5, boards: 13, next });
  if (d > 1) return;
  for (const x of [-0.46, 0, 0.46]) for (const s of sides) {
    k.lathe(x, s * 0.47, [[0.034, -UNDER], [0.032, 0.075], [0.022, 0.085], [0, 0.09]], d ? 5 : 7, M.BARK, 0.4);
    if (!d && x) k.lathe(x, s * 0.47, [[0.039, 0.028], [0.043, 0.036], [0.039, 0.044]], 7, M.HAY, 0.4);
  }
  if (d) return;
  // A coil of rope, a cask.
  k.lathe(0.3, -0.34, [[0.055, 0.0], [0.06, 0.012], [0.05, 0.028], [0.03, 0.028], [0.026, 0.008]], 9, M.HAY, 0.3);
  k.lathe(-0.34, 0.36, [[0.036, 0], [0.045, 0.045], [0.036, 0.092], [0, 0.092]], 8, M.PLANK, 0.3);
}
/** A landing stage out to a boat, narrow, of pale wood; its lamps are the harbour's. */
function stage(k: Kit, d: Detail): void {
  k.box(-0.5, 0.5, -0.17, 0.17, -0.05, d > 1 ? 0 : -0.012, M.PALE, d > 1 ? 'b' : 'bt');
  if (d > 1) return;
  const n = d ? 5 : 15;
  for (let i = 0; i < n; i++) k.box(-0.5 + i / n, -0.5 + (i + (d ? 1 : 0.92)) / n, -0.18, 0.18, -0.014, 0, M.OAK, 'b');
  for (const x of [-0.4, 0, 0.4]) for (const s of sides) k.lathe(x, s * 0.19, [[0.024, -UNDER], [0.021, 0.085], [0.028, 0.095], [0, 0.125]], d ? 5 : 8, M.PALE, 0.4);
  for (const s of sides) for (const x of [-0.4, 0]) along(k, x, x + 0.4, d ? 2 : 5, s * 0.19, (u) => 0.08 - 0.04 * (1 - ((u - x - 0.2) / 0.2) ** 2), 0.008, M.GOLD);
}
/** Of great blocks, with rings to make fast to. */
function mole(k: Kit, d: Detail): void {
  k.box(-0.5, 0.5, -0.5, 0.5, -UNDER, -0.03, M.BLOCK, 'bt', d ? 1 : 3).box(-0.5, 0.5, -0.5, 0.5, -0.03, 0, M.PALE, 'b');
  if (d > 1) return;
  k.quad([-0.44, -0.44, 0.002], [0.44, -0.44, 0.002], [0.44, 0.44, 0.002], [-0.44, 0.44, 0.002], M.FLAG, { nu: 2, nv: 2 });
  for (const x of [-0.42, 0.42]) for (const s of sides) k.lathe(x, s * 0.42, [[0.036, 0], [0.024, 0.03], [0.022, 0.06], [0.034, 0.075], [0, 0.088]], d ? 5 : 8, M.PALE, 0.4);
}
/** What the river has left of a pier: pillars, some of them broken. */
function stumps(k: Kit, d: Detail, next: () => number): void {
  for (let i = 0; i < 5; i += d > 1 ? 2 : 1) { const [x, y, z] = [-0.42 + i * 0.21, 0.1 * Math.sin(i * 3), 0.05 + 0.16 * next()]; k.box(x - 0.042, x + 0.042, y - 0.042, y + 0.042, -UNDER, z, M.STONE, 'b', d ? 1 : 2); }
  if (d > 0) return;
  for (let i = 0; i < 4; i++) k.lump([-0.35 + 0.7 * next(), 0.2 * (next() - 0.5) + 0.2, -0.02], [0.06, 0.05, 0.045], 0, 0.3, i + 2, M.ROCK, 1);
}
/** A stone in falling water: where it stands along it, how far down, how large. */
type Stone = readonly [number, number, number];
/**
 * A sheet of water that falls, `n` strips wide. Its u goes along it and its v down it (0 at the lip, `lip`), as the threads in it run
 * (glsl.ts): they part round the stones, and close again below them. `fine`: so much thinner and longer are they.
 */
export function sheet(k: Kit, n: number, line: readonly (readonly [number, number])[], lip: number, at: (q: number, j: number) => V, stones: readonly Stone[], fine = 1): void {
  const down = line.map(() => 0);
  for (let j = 1; j < line.length; j++) down[j] = down[j - 1]! + Math.hypot(line[j]![0] - line[j - 1]![0], line[j]![1] - line[j - 1]![1]);
  const corner = (i: number, j: number): [V, [number, number]] => {
    const p = at(i / n, j);
    const v = down[j]! - down[lip]!;
    let u = p[0];
    for (const [x, y, q] of stones) if (v >= y) { const d = p[0] - x; u -= Math.sign(d) * q * 1.1 * Math.exp(-Math.abs(d) / (q * 1.6) - (v - y) / 0.16); }
    return [p, [u * fine, v / fine]];
  };
  for (let i = 0; i < n; i++) for (let j = 0; j + 1 < line.length; j++) {
    const [a, b, c, d] = [corner(i, j + 1), corner(i + 1, j + 1), corner(i + 1, j), corner(i, j)];
    k.tri(a[0], b[0], c[0], M.FALL, [a[1], b[1], c[1]], 0.5).tri(a[0], c[0], d[0], M.FALL, [a[1], c[1], d[1]], 0.5);
  }
}
/** Water off a cliff, towards -y; a room wide. */
function fall(k: Kit, d: Detail, next: () => number): void {
  const top = 0.78;
  const rock = (x: number, y: number, z: number, a: number, b: number, c: number): Kit => k.lump([x, y, z], [a, b, c], 0, 0.2, Math.floor(next() * 99), M.WET, 1);
  {
    const [x0, x1] = [-0.36, 0.34];
    // From the lip out and down; its middle hangs back, as water has worn it.
    const line: readonly (readonly [number, number])[] = d > 1 ? [[0.12, top], [-0.02, top * 0.9], [-0.12, -0.1]] : [[0.24, top * 0.96], [0.06, top], [-0.02, top * 0.93], [-0.065, top * 0.7], [-0.1, top * 0.32], [-0.13, -0.1]];
    const at = (i: number, j: number): V => {
      const q = 2 * i - 1;
      const narrow = 1 - (j > 1 ? 0.025 * j : 0);
      return [(x0 + x1) / 2 + ((x1 - x0) / 2) * q * narrow, line[j]![0] + 0.04 - 0.07 * q * q, line[j]![1] - (j < 5 && !d ? 0.012 * (1 + Math.sin(i * 11)) : 0)];
    };
    sheet(k, [10, 5, 3][d]!, line, d > 1 ? 0 : 1, at, d ? [] : [[-0.13, 0.2, 0.035], [0.16, 0.42, 0.045]], 1.7);
  }
  // The rock that it comes over, stepped and broken.
  for (const s of sides) {
    rock(s * 0.45, 0.06, top * 0.42, 0.13, 0.2, top * 0.75);
    if (d < 2) rock(s * 0.41, -0.13, 0.03, 0.08, 0.09, 0.2).lump([s * 0.33, 0.27, top * 0.55], [0.12, 0.12, top * 0.62], 0, 0.2, 5 + s, M.WET, 1);
  }
  for (const x of d > 1 ? [0] : [-0.24, 0, 0.22]) rock(x, 0.33, top * 0.34, d > 1 ? 0.4 : 0.19, 0.13, top * 0.62);
  if (d < 2) for (const [x, q] of [[-0.36, 0.14], [-0.1, 0.17], [0.15, 0.13], [0.38, 0.16]] as const) rock(x, 0.45, 0.04, q, 0.1, 0.2 + q);
  if (d) return;
  for (const [x, y, q] of [[-0.2, -0.21, 0.05], [0.06, -0.26, 0.04], [0.25, -0.19, 0.055], [-0.03, -0.17, 0.03]] as const) rock(x, y, 0.0, q, q, q * 0.8);
  for (const [x, y] of [[-0.44, 0.12], [0.42, 0.2]] as const) k.lump([x, y, top * 1.08], [0.08, 0.08, 0.04], 0, 0.25, 7, M.TURF);
}
/** How far up the river a sill's lip lies, along it (-0.5..0.5; ground.ts lays the foam below by the same line). */
export const SILL_GLSL = '0.035 * sin(x * 6.2832) + 0.018 * sin(x * 18.85)';
const sillLine = (x: number): number => 0.035 * Math.sin(x * 2 * Math.PI) + 0.018 * Math.sin(x * 6 * Math.PI);
/** A river goes over a low sill, one room of it; a piece fits the next, and at the banks `sillLeft` and `sillRight` end it. */
function sill(k: Kit, d: Detail): void {
  // From the river above, flat, over the lip, down and under. (The foam at its foot is the river's own: ground.ts.)
  const line: readonly (readonly [number, number])[] = d > 1 ? [[0.16, -0.02], [0.02, 0.09], [-0.14, -0.03]] : [[0.18, -0.02], [0.1, 0.05], [0.035, 0.088], [-0.02, 0.085], [-0.08, 0.042], [-0.14, -0.03]];
  // Wet stones stand up in the lip, no two alike, and some lie below it.
  const stones: readonly Stone[] = d > 1 ? [[-0.2, 0, 0.055]] : [[-0.31, 0.01, 0.058], [-0.22, 0.03, 0.03], [0.09, 0, 0.042], [0.36, 0.02, 0.05]];
  const at = (i: number, j: number): V => { const x = i - 0.5; return [x, line[j]![0] + sillLine(x), line[j]![1] * (1 + (d ? 0 : 0.1 * Math.sin(x * 4 * Math.PI + 1)))]; };
  sheet(k, [18, 6, 2][d]!, line, d > 1 ? 1 : 2, at, d ? [] : stones);
  stones.forEach(([x, y, q], i) => k.lump([x, sillLine(x) + 0.03 - y, 0.072 - y], [q * 1.35, q, q * 1.05], 0, 0.22, i * 7 + 1, M.WET, 1));
  if (!d) for (const [x, y, q] of [[-0.12, 0.17, 0.034], [0.02, 0.25, 0.024], [0.24, 0.15, 0.04], [-0.42, 0.21, 0.028]] as const) k.lump([x, sillLine(x) - y, 0], [q * 1.3, q, q], 0, 0.22, Math.round(q * 1000), M.WET, 1);
}
/** The bank's end of a sill: its water goes in under the stones there. */
function bank(k: Kit, d: Detail, next: () => number, s: number): void {
  const line = [[0.18, -0.02], [0.035, 0.095], [-0.02, 0.09], [-0.14, -0.03]] as const;
  sheet(k, 1, line, 1, (i, j) => [s > 0 ? i * 0.22 : (i - 1) * 0.22, line[j]![0], line[j]![1]], []);
  for (const [x, y, q, h] of (d > 1 ? [[0.2, 0.05, 0.16, 0.14]] : [[0.1, 0.06, 0.08, 0.11], [0.22, 0.1, 0.13, 0.17], [0.24, -0.08, 0.1, 0.11], [0.36, 0.02, 0.11, 0.12], [0.16, 0.24, 0.09, 0.08], [0.1, -0.12, 0.05, 0.05]]) as [number, number, number, number][]) k.lump([s * x, y, h * 0.35], [q, q * 0.9, h], 0, 0.22, Math.floor(next() * 99), M.WET, 1);
}
/** The White Ship: three rooms long, its bow to +x, a swan's neck there; three masts with their sails furled. */
function ship(k: Kit, d: Detail): void {
  const n = [18, 9, 5][d]!;
  const L = 1.32;
  const wide = (t: number): number => 0.3 * (t > 0 ? 1 - t ** 2.6 : 1 - 0.55 * (-t) ** 3.2) ** 0.75;
  const deck = (t: number): number => 0.115 + 0.09 * Math.abs(t) ** 2.2;
  const strakes: readonly (readonly [number, number])[] = d > 1 ? [[0.3, -0.24], [1, 1]] : [[0.12, -0.26], [0.68, -0.12], [0.93, 0.3], [1, 1]];
  // (Heights below 0 as they are, the others in parts of the rail's.)
  const at = (i: number, j: number, s: number): V => { const t = (2 * i) / n - 1; const [w, z] = strakes[j]!; const rail = deck(t) + 0.055; return [t * L * (1 - (z < 0 ? 0.09 : 0.05 * (1 - z)) * Math.abs(t)), s * wide(t) * w, z < 0 ? z : z * rail]; };
  for (let i = 0; i < n; i++) {
    for (let j = 0; j + 1 < strakes.length; j++) { k.quad(at(i, j, -1), at(i + 1, j, -1), at(i + 1, j + 1, -1), at(i, j + 1, -1), M.PALE, { soft: 0.4 }).quad(at(i + 1, j, 1), at(i, j, 1), at(i, j + 1, 1), at(i + 1, j + 1, 1), M.PALE, { soft: 0.4 }); }
    const [t, u] = [(2 * i) / n - 1, (2 * (i + 1)) / n - 1];
    const [a, b] = [wide(t) * 0.94, wide(u) * 0.94];
    k.quad([t * L, -a, deck(t)], [u * L, -b, deck(u)], [u * L, b, deck(u)], [t * L, a, deck(t)], M.PLANK);
    if (d < 2) for (const s of sides) k.beam([t * L, s * wide(t), deck(t) + 0.06], [u * L, s * wide(u), deck(u) + 0.06], 0.017, M.GOLD, 4);
  }
  // Its stern is cut off square; the bow rises into the swan's neck.
  for (let j = 0; j + 1 < strakes.length; j++) k.quad(at(0, j, 1), at(0, j, -1), at(0, j + 1, -1), at(0, j + 1, 1), M.PALE);
  const neck: readonly V[] = [[L - 0.12, 0, 0.14], [L + 0.07, 0, 0.26], [L + 0.13, 0, 0.4], [L + 0.07, 0, 0.53], [L + 0.06, 0, 0.63], [L + 0.13, 0, 0.69]];
  for (let i = 0; i + 1 < neck.length; i++) k.beam(neck[i]!, neck[i + 1]!, 0.1 - 0.012 * i, M.PALE, d ? 5 : 8);
  k.lump([L + 0.14, 0, 0.695], [0.05, 0.034, 0.034], d ? 0 : 1, 0.05, 2, M.PALE).beam([L + 0.18, 0, 0.685], [L + 0.25, 0, 0.655], 0.026, M.GOLD, 4);
  for (const [x, h, w] of [[0.66, 1.0, 0.27], [0.02, 1.28, 0.34], [-0.72, 0.82, 0.22]] as const) {
    const z = deck(x / L);
    k.beam([x, 0, z - 0.04], [x, 0, h], 0.036, M.PALE, d ? 4 : 7).lathe(x, 0, [[0.022, h], [0.016, h + 0.03], [0, h + 0.07]], d ? 4 : 7, M.GOLD, 0.4);
    // The yard, and the sail rolled up under it in soft folds.
    k.beam([x + 0.02, -w, h * 0.8], [x + 0.02, w, h * 0.8], 0.02, M.PALE, 4);
    const m = d ? 1 : 4;
    for (let i = 0; i < m; i++) for (const s of sides) k.lump([x + 0.03, s * w * ((i + 0.5) / m) * 0.92, h * 0.8 - 0.033], [0.035, (w / m) * 0.56, 0.032 + 0.006 * (i % 2)], 0, 0.12, i, M.PALE);
    if (d) continue;
    for (const s of sides) for (const b of [-0.13, -0.05, 0.05]) k.beam([x, s * 0.01, h * 0.93], [x + b, s * wide((x + b) / L) * 0.97, z + 0.05], 0.006, M.HAY, 3);
  }
  if (d > 1) return;
  // A cabin aft with lit windows, a lamp at the stern and one at the bow.
  k.box(-1.22, -0.92, -0.14, 0.14, 0.1, 0.3, M.PALE, 'b').quad([-1.26, -0.17, 0.3], [-0.88, -0.17, 0.3], [-0.88, 0, 0.36], [-1.26, 0, 0.36], M.GOLD).quad([-0.88, 0.17, 0.3], [-1.26, 0.17, 0.3], [-1.26, 0, 0.36], [-0.88, 0, 0.36], M.GOLD);
  for (const [x, z] of [[-L + 0.03, 0.42], [L - 0.2, 0.36]] as const) k.beam([x, 0, 0.18], [x, 0, z], 0.014, M.PALE, 4).lathe(x, 0, [[0.014, z], [0.032, z + 0.03], [0.024, z + 0.07], [0, z + 0.1]], 7, M.LAMP, 0.3).gleam(x, 0, z + 0.05, 0.2);
}
/** The hull of a small ship, its bow to +x: L half as long, W half as wide, its deck so high amidships. */
function hull(k: Kit, d: Detail, L: number, W: number, up: number, part: number): { wide: (t: number) => number; deck: (t: number) => number } {
  const n = [14, 8, 4][d]!;
  const wide = (t: number): number => W * Math.max(0, t > 0 ? 1 - t ** 2.4 : 1 - 0.5 * (-t) ** 3) ** 0.8;
  const deck = (t: number): number => up + 0.6 * up * Math.abs(t) ** 2.4;
  const lines = [[0.35, -0.2], [0.8, 0], [1, 1]] as const;
  const at = (i: number, j: number, s: number): V => { const t = (2 * i) / n - 1; const [w, z] = lines[j]!; return [t * L * (j ? 1 : 0.93), s * wide(t) * w, z > 0 ? deck(t) + 0.035 : z]; };
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < 2; j++) k.quad(at(i, j, -1), at(i + 1, j, -1), at(i + 1, j + 1, -1), at(i, j + 1, -1), part, { soft: 0.4 }).quad(at(i + 1, j, 1), at(i, j, 1), at(i, j + 1, 1), at(i + 1, j + 1, 1), part, { soft: 0.4 });
    const [t, u] = [(2 * i) / n - 1, (2 * (i + 1)) / n - 1];
    k.quad([t * L, -wide(t), deck(t)], [u * L, -wide(u), deck(u)], [u * L, wide(u), deck(u)], [t * L, wide(t), deck(t)], M.PLANK);
    if (d > 1) continue;
    k.quad([t * L, wide(t), deck(t)], [u * L, wide(u), deck(u)], [u * L, wide(u), deck(u) + 0.035], [t * L, wide(t), deck(t) + 0.035], part).quad([u * L, -wide(u), deck(u)], [t * L, -wide(t), deck(t)], [t * L, -wide(t), deck(t) + 0.035], [u * L, -wide(u), deck(u) + 0.035], part);
    for (const s of sides) k.beam([t * L, s * wide(t), deck(t) + 0.037], [u * L, s * wide(u), deck(u) + 0.037], 0.014, M.BEAM, 4);
  }
  for (let j = 0; j < 2; j++) k.quad(at(0, j, 1), at(0, j, -1), at(0, j + 1, -1), at(0, j + 1, 1), part);
  return { wide, deck };
}
/** A sail with three corners between two masts or a mast and its boom, seen from both sides. */
function jib(k: Kit, a: V, b: V, c: V, belly: number, d: Detail): void {
  const n = d ? 1 : 5;
  const p = (i: number, j: number): V => {
    const [u, v] = [i / n, j / n];
    const w = 1 - u - v;
    return [a[0] * w + b[0] * u + c[0] * v, a[1] * w + b[1] * u + c[1] * v + belly * 9 * u * v * w, a[2] * w + b[2] * u + c[2] * v];
  };
  const both = (x: V, y: V, z: V): void => { k.tri(x, y, z, M.CLOTH, undefined, 0.3).tri(z, y, x, M.CLOTH, undefined, 0.3); };
  for (let i = 0; i < n; i++) for (let j = 0; i + j < n; j++) { both(p(i, j), p(i + 1, j), p(i, j + 1)); if (i + j + 1 < n) both(p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)); }
}
/** The Grey Ship: two rooms long, two masts all but as tall, a great grey sail hanging between them, barrels and oars at the rail. */
function greyship(k: Kit, d: Detail): void {
  const L = 0.9;
  const { deck, wide } = hull(k, d, L, 0.27, 0.115, M.BEAM);
  for (const [x, h] of [[0.36, 1.02], [-0.46, 0.92]] as const) {
    k.beam([x, 0, deck(x / L) - 0.03], [x, 0, h], 0.03, M.BEAM, d ? 4 : 7);
    if (!d) for (const s of sides) for (const b of [-0.1, 0.06]) k.beam([x, s * 0.01, h * 0.94], [x + b, s * wide((x + b) / L), deck(x / L) + 0.04], 0.006, M.HAY, 3);
  }
  jib(k, [0.34, 0, 0.98], [-0.44, 0.02, 0.24], [0.33, -0.02, 0.24], 0.09, d);
  jib(k, [-0.48, 0, 0.88], [-0.84, 0.02, 0.27], [-0.48, -0.02, 0.27], 0.05, d);
  if (d > 1) return;
  k.beam([L - 0.08, 0, deck(0.9)], [L + 0.24, 0, deck(1) + 0.13], 0.026, M.BEAM, 5).beam([L + 0.22, 0, deck(1) + 0.12], [0.37, 0, 0.96], 0.006, M.HAY, 3);
  if (d) return;
  for (const [x, y] of [[-0.7, 0.13], [-0.62, 0.16], [-0.7, -0.13]] as const) k.lathe(x, y, [[0.024, deck(x / L)], [0.031, deck(x / L) + 0.035], [0.024, deck(x / L) + 0.07], [0, deck(x / L) + 0.07]], 8, M.BARK, 0.5);
  for (let i = 0; i < 4; i++) k.beam([-0.05, -0.2 + 0.012 * i, deck(0) + 0.012 + 0.012 * (i % 2)], [0.5, -0.17 + 0.01 * i, deck(0.4) + 0.014 + 0.012 * (i % 2)], 0.011, M.PLANK, 4);
}
/** A small boat of pale wood, its one sail furled along the boom, with golden ropes. */
function skiff(k: Kit, d: Detail): void {
  const { deck, wide } = hull(k, d, 0.43, 0.15, 0.06, M.PALE);
  const h = 0.72;
  k.beam([0.06, 0, 0.03], [0.06, 0, h], 0.022, M.PALE, d ? 4 : 7).beam([0.06, 0, 0.17], [-0.34, 0, 0.16], 0.016, M.PALE, 4);
  for (let i = 0; i < (d ? 1 : 5); i++) k.lump([d ? -0.14 : 0.02 - i * 0.08, 0, 0.19], [d ? 0.2 : 0.05, 0.024, 0.024], 0, 0.12, i, M.PALE);
  if (d > 1) return;
  for (const e of [[0.42, 0, deck(1) + 0.03], [-0.4, 0, deck(1) + 0.03], [0.02, wide(0), 0.09], [0.02, -wide(0), 0.09]] as V[]) k.beam([0.06, 0, h - 0.03], e, 0.006, M.GOLD, 3);
  k.box(-0.47, -0.42, -0.008, 0.008, -0.12, 0.13, M.GOLD, '');
}
/** The Swan that crosses the Celebrant: a white boat with a swan's neck and folded wings, and a pole. */
function swan(k: Kit, d: Detail): void {
  const { deck, wide } = hull(k, d, 0.44, 0.23, 0.075, M.PALE);
  const neck: readonly V[] = [[0.36, 0, 0.1], [0.47, 0, 0.17], [0.52, 0, 0.27], [0.47, 0, 0.37], [0.46, 0, 0.44], [0.51, 0, 0.48]];
  for (let i = 0; i + 1 < neck.length; i++) k.beam(neck[i]!, neck[i + 1]!, 0.075 - 0.009 * i, M.PALE, d ? 5 : 9);
  k.lump([0.52, 0, 0.485], [0.045, 0.03, 0.03], d ? 0 : 1, 0.04, 2, M.PALE).beam([0.555, 0, 0.478], [0.61, 0, 0.455], 0.022, M.GOLD, 4);
  if (d > 1) return;
  // Its wings lie along its sides, feather over feather.
  for (const s of sides) for (let i = 0; i < (d ? 2 : 6); i++) {
    const t = d ? i * 2.5 : i;
    const x = 0.2 - t * 0.085;
    k.lump([x, s * (wide(x / 0.44) + 0.012), deck(x / 0.44) + 0.02 + t * 0.007], [d ? 0.15 : 0.085, 0.02, 0.05], d ? 0 : 1, 0.05, i + 1, M.PALE, 0.5);
  }
  if (!d) k.beam([-0.36, -0.13, 0.1], [0.3, -0.15, 0.115], 0.011, M.PLANK, 5);
}
/** The raft on its rope: a wheel at its side that the rope runs over, from bank to bank, and some goods in the middle. */
function ropeferry(k: Kit, d: Detail): void {
  ferry(k, d);
  if (d > 1) return;
  k.beam([-0.98, 0.27, 0.12], [0, 0.27, 0.135], 0.011, M.HAY, 4).beam([0, 0.27, 0.135], [0.98, 0.27, 0.12], 0.011, M.HAY, 4);
  for (const x of sides) k.beam([x * 0.98, 0.27, -0.2], [x * 0.98, 0.27, 0.16], 0.03, M.BEAM, 5);
  if (d) return;
  k.hoop(0, 0.262, 0.247, 0.14, 0.045, 0.062, 12, M.BEAM);
  for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 4; k.beam([Math.cos(a) * 0.05, 0.255, 0.14 + Math.sin(a) * 0.05], [-Math.cos(a) * 0.05, 0.255, 0.14 - Math.sin(a) * 0.05], 0.008, M.BEAM, 4); }
  k.box(-0.27, -0.19, -0.05, 0.03, 0.056, 0.125, M.PLANK, 'b').box(-0.18, -0.12, -0.1, -0.04, 0.056, 0.105, M.BARK, 'b');
}
/** A broad flat raft with rails and a landing board at each end, and posts for the rope that it goes along. */
function ferry(k: Kit, d: Detail): void {
  const [l, w] = [0.4, 0.25];
  k.box(-l, l, -w, w, -0.03, 0.045, M.BEAM, 'bt');
  const n = d ? 4 : 13;
  for (let i = 0; i < n; i++) k.box(-l + (2 * l * i) / n, -l + (2 * l * (i + (d ? 1 : 0.9))) / n, -w - 0.008, w + 0.008, 0.04, 0.056, M.PLANK, 'b');
  if (d > 1) return;
  for (const x of sides) k.quad([x * l, x * -w * 0.8, 0.05], [x * (l + 0.12), x * -w * 0.8, 0.012], [x * (l + 0.12), x * w * 0.8, 0.012], [x * l, x * w * 0.8, 0.05], M.PLANK);
  for (const s of sides) {
    for (const x of [-l + 0.02, 0, l - 0.02]) k.beam([x, s * (w - 0.015), 0.04], [x, s * (w - 0.015), 0.17], 0.024, M.BEAM);
    k.beam([-l, s * (w - 0.015), 0.155], [l, s * (w - 0.015), 0.155], 0.02, M.PLANK).beam([-l, s * (w - 0.015), 0.105], [l, s * (w - 0.015), 0.105], 0.013, M.PLANK);
  }
  if (d) return;
  // A pole to push with, a lantern on its post.
  k.beam([-0.3, 0.19, 0.066], [0.34, 0.2, 0.07], 0.014, M.BARK).beam([l - 0.02, w - 0.015, 0.15], [l - 0.02, w - 0.015, 0.31], 0.018, M.BEAM).box(l - 0.045, l + 0.005, w - 0.04, w + 0.01, 0.31, 0.36, M.LAMP, '').box(l - 0.052, l + 0.012, w - 0.047, w + 0.017, 0.36, 0.372, M.IRON, '');
  k.box(-0.12, 0.06, -w + 0.04, -w + 0.1, 0.056, 0.085, M.PLANK, 'b');
}
