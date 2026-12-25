// Sprays of single leaves, by kind of tree, for the finest crowns (levels.ts `crowns`): what a card of leaves shows
// instead of a tuft. Four numbers a dot: the leaf's tilt (2), how light it is, and how far the dot is from a leaf's
// edge (0.5: on it), which stays sharp near by and thins evenly from afar. Pure.

import type { Slow } from '../slow';
import type { Kind } from './grow';
import { rand } from './dusk/kit';

export const SPRAY = 256;
/** How far inside or outside a leaf, of the spray's width, is told. */
const EDGE = 0.028;

/** A leaf's half width at `u` (0: its stalk, 1: its tip), of 1; how long and how wide it is; how many, and how they stand out from the twig. */
interface Leaf { form(u: number): number; long: number; wide: number; many: number; out: number }
const oval = (at: number) => (u: number): number => Math.max(0, Math.sin(Math.PI * Math.min(1, u) ** at));
const LEAF = {
  /** Lobed. */
  oak: { form: (u: number) => oval(1.25)(u) * (0.8 + 0.2 * Math.cos(u * 25)), long: 0.22, wide: 0.07, many: 34, out: 0.95 },
  beech: { form: oval(0.95), long: 0.185, wide: 0.058, many: 42, out: 0.9 },
  birch: { form: (u: number) => (u < 0.3 ? Math.sqrt(u / 0.3) : ((1 - u) / 0.7) ** 0.9), long: 0.13, wide: 0.05, many: 56, out: 1.1 },
  willow: { form: oval(0.8), long: 0.3, wide: 0.026, many: 44, out: 0.45 },
  mallorn: { form: oval(1.05), long: 0.23, wide: 0.052, many: 38, out: 0.75 },
  dark: { form: (u: number) => oval(0.8)(u) * (0.86 + 0.14 * Math.cos(u * 40)), long: 0.2, wide: 0.045, many: 44, out: 0.8 },
} as const satisfies Record<string, Leaf>;
export type LeafOf = keyof typeof LEAF;
export const LEAVES_OF: Partial<Record<Kind, LeafOf>> = { oak: 'oak', birch: 'birch', gnarl: 'oak', bush: 'beech', murk: 'dark', elder: 'beech', willow: 'willow', mallorn: 'mallorn', bower: 'mallorn' };

export function* sprayOf(kind: LeafOf): Slow<Uint8Array<ArrayBuffer>> {
  const n = SPRAY;
  const leaf: Leaf = LEAF[kind];
  const next = rand(kind.length * 31 + kind.charCodeAt(0));
  const d = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) d.set([128, 128, 90, 0], i * 4);
  // From the outermost in, so that those by the tip lie under: one row over the other, as on a twig that hangs a little.
  for (let k = 0; k < leaf.many; k++) {
    if (k % 3 === 0) yield;
    // On twigs that go out to both sides, longest a little way up.
    const at = 1 - (k + 0.5) / leaf.many;
    const side = k % 2 ? 1 : -1;
    const along = (Math.floor(k / 2) * 0.618) % 1;
    const lean = side * leaf.out * (1 - 0.45 * at);
    const reach = along * 0.36 * Math.sin(Math.PI * (0.12 + 0.80 * at)) ** 0.8;
    const [x0, y0] = [0.5 + 0.05 * Math.sin(at * 4 + 1) + Math.sin(lean) * reach, 0.03 + 0.70 * at + Math.cos(lean) * reach * 0.6];
    const turn = lean * (along > 0.6 ? 0.8 : 1.25) + (next() - 0.5) * 1.1;
    const [ux, uy] = [Math.sin(turn), Math.cos(turn)];
    const long = leaf.long * (0.8 + 0.35 * next()) * (1 - 0.25 * at);
    const wide = leaf.wide * (0.85 + 0.3 * next());
    const light = 0.45 + 0.55 * next();
    const [tx, ty] = [(next() - 0.5) * 0.9, (next() - 0.5) * 0.9];
    const far = wide + EDGE;
    const span = (a: number, b: number): number[] => [Math.min(a, b) - far, Math.max(a, b) + far].map((v) => Math.min(n - 1, Math.max(0, Math.round(v * n))));
    const [ax, bx] = span(x0, x0 + ux * long) as [number, number];
    const [ay, by] = span(y0, y0 + uy * long) as [number, number];
    for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) {
      const [px, py] = [(x + 0.5) / n - x0, (y + 0.5) / n - y0];
      const u = (px * ux + py * uy) / long;
      const v = px * uy - py * ux;
      const past = Math.max(0, -u, u - 1) * long;
      const inside = past > 0 ? -Math.hypot(past, v) : leaf.form(u) * wide - Math.abs(v);
      const i = (y * n + x) * 4;
      const a = 255 * Math.min(1, Math.max(0, 0.5 + (0.5 * inside) / EDGE));
      if (a <= 0) continue;
      // (It throws its shade on those under it.)
      if (inside <= 0) d[i + 2] = d[i + 2]! * (1 - 0.62 * (1 + inside / EDGE) ** 2);
      if (inside > 0 || d[i + 3]! < 128 && a > d[i + 3]!) {
        // Light along its edges and dark along its rib; each half tilts its own way.
        const rib = Math.min(1, Math.abs(v) / (0.1 * wide + 0.0015));
        const half = Math.sign(v) * 0.35;
        d[i] = 128 + 110 * Math.max(-1, Math.min(1, tx + half * uy));
        d[i + 1] = 128 + 110 * Math.max(-1, Math.min(1, ty - half * ux));
        d[i + 2] = 255 * light * (0.7 + 0.3 * rib) * (0.72 + 0.28 * Math.min(1, Math.max(0, u) * 1.6));
      }
      d[i + 3] = Math.max(d[i + 3]!, a);
    }
  }
  return d;
}
