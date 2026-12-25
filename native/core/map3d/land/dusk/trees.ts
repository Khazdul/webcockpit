// Trees as they are seen near by: a crown of small tufts of leaves (cards
// with ragged edges, cut out by the shader) round a dark heart, on a stem
// with limbs. The same corners as ../shapes.ts (place, normal, part), so that
// they are put in the place of its near ones; a card's corner has CARD (or
// NEEDLE) plus its place on the card as part. Pure.

import { P } from '../shapes';
import { rand } from './kit';

type V = readonly [number, number, number];
export const CARD = 100;
export const NEEDLE = 400;
const WEB = 700;
const unit = (p: V): V => {
  const l = Math.hypot(...p) || 1;
  return [p[0] / l, p[1] / l, p[2] / l];
};
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** So many times as many leaves, each so much smaller, by how fine they are (levels.ts `crowns`). */
const FINE = [[1, 1], [3.4, 0.74], [9, 0.52]] as const;

export class Tree {
  readonly d: number[] = [];
  private readonly next: () => number;
  /** `fine`: which of FINE its leaves are. `share`: so many of them, each so much larger that the crown is as full. */
  constructor(seed: number, private readonly fine = 0, private readonly share = 1) {
    this.next = rand(seed);
  }
  private put(p: V, n: V, part: number): void {
    this.d.push(...p, ...n, part);
  }
  /** A limb from one place to another. */
  limb(a: V, b: V, r0: number, r1: number, sides = 5): this {
    const d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    const u = unit(cross(Math.abs(d[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], d));
    const w = cross(d, u);
    for (let i = 0; i < sides; i++) {
      const at = (k: number, p: V, r: number): [V, V] => {
        const t = (k / sides) * 2 * Math.PI;
        const n: V = [u[0] * Math.cos(t) + w[0] * Math.sin(t), u[1] * Math.cos(t) + w[1] * Math.sin(t), u[2] * Math.cos(t) + w[2] * Math.sin(t)];
        return [[p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r], n];
      };
      const [q, r, s, t] = [at(i, a, r0), at(i + 1, a, r0), at(i + 1, b, r1), at(i, b, r1)];
      for (const [p, n] of [q, r, s, q, s, t]) this.put(p, n, P.BARK);
    }
    return this;
  }
  /** The dark heart of a crown, so that one does not see through it. */
  heart(c: V, r: V, sides = 6): this {
    const at = (i: number, j: number): [V, V] => {
      const [t, h] = [(i / sides) * 2 * Math.PI, -Math.PI / 2 + (j / 4) * Math.PI];
      const n: V = [Math.cos(t) * Math.cos(h), Math.sin(t) * Math.cos(h), Math.sin(h)];
      return [[c[0] + n[0] * r[0], c[1] + n[1] * r[1], c[2] + n[2] * r[2]], n];
    };
    for (let i = 0; i < sides; i++) for (let j = 0; j < 4; j++) {
      const [q, r2, s, t] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      if (j > 0) for (const [p, n] of [q, r2, s]) this.put(p, n, P.LEAF);
      if (j < 3) for (const [p, n] of [q, s, t]) this.put(p, n, P.LEAF);
    }
    return this;
  }
  private card(c: V, face: V, n: V, wide: number, high: number, kind: number, up?: V): void {
    const a = this.next() * 6.28;
    let u = unit(cross(Math.abs(face[2]) > 0.95 ? [1, 0, 0] : [0, 0, 1], face));
    let w = cross(face, u);
    if (up) [u, w] = [unit(cross(up, face)), up];
    else [u, w] = [[u[0] * Math.cos(a) + w[0] * Math.sin(a), u[1] * Math.cos(a) + w[1] * Math.sin(a), u[2] * Math.cos(a) + w[2] * Math.sin(a)], [w[0] * Math.cos(a) - u[0] * Math.sin(a), w[1] * Math.cos(a) - u[1] * Math.sin(a), w[2] * Math.cos(a) - u[2] * Math.sin(a)]];
    for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) {
      const [p, q] = [(x - 0.5) * wide, (y - 0.5) * high];
      this.put([c[0] + u[0] * p + w[0] * q, c[1] + u[1] * p + w[1] * q, c[2] + u[2] * p + w[2] * q], n, kind + x * 1 + y * 2);
    }
  }
  /** Tufts over a ball: `n` of them, so large. */
  tufts(c: V, r: V, many: number, size: number, from = -0.55): this {
    const { next, fine, share } = this;
    const n = Math.round(many * 0.7 * share * FINE[fine]![0]);
    for (let i = 0; i < n; i++) {
      const z = from + (1 - from) * ((i + 0.5) / n);
      const t = i * 2.39996 + next() * 0.5;
      const f = Math.sqrt(1 - z * z);
      const b: V = [Math.cos(t) * f, Math.sin(t) * f, z];
      const k = 0.8 + 0.24 * next();
      const p: V = [c[0] + b[0] * r[0] * k, c[1] + b[1] * r[1] * k, c[2] + b[2] * r[2] * k];
      // (It lies half up, whichever side it is on: a crown is seen from above.)
      const face = unit([b[0] + (next() - 0.5) * 0.9, b[1] + (next() - 0.5) * 0.9, b[2] * 0.8 + 0.45 + (next() - 0.5) * 0.5]);
      const s = size * share ** -0.5 * FINE[fine]![1] * (0.92 + 0.56 * next());
      // (Sprays of leaves grow out of the crown and hang a little; a tuft has no way of its own.)
      const out = unit([b[0] + (next() - 0.5) * 1.1, b[1] + (next() - 0.5) * 1.1, b[2] * 0.5 - 0.30 + (next() - 0.5) * 0.7]);
      this.card(p, face, unit([b[0], b[1], b[2] + 0.18]), s, s, CARD, fine ? unit(cross(face, unit(cross(out, face)))) : undefined);
      // (What bears them, seen between them near by.)
      if (fine && i % 5 === 0) this.limb([c[0] + b[0] * r[0] * 0.1, c[1] + b[1] * r[1] * 0.1, c[2] - r[2] * 0.5], p, 0.009, 0.003, 3);
    }
    return this;
  }
  /** A spider's web, that looks this way. */
  web(c: V, face: V, wide: number): this {
    this.card(c, unit(face), [0, 0, 1], wide, wide, WEB);
    return this;
  }
  /** Boughs of needles in a ring, that hang a little. */
  boughs(z: number, r: number, n: number, droop: number, from: number): this {
    const { next, fine } = this;
    n = Math.round(n * [1, 1.5, 2.2][fine]!);
    for (let i = 0; i < n; i++) {
      const t = from + ((i + (next() - 0.5) * 0.5) / n) * 2 * Math.PI;
      const l = r * (0.84 + 0.3 * next());
      const [x, y] = [Math.cos(t), Math.sin(t)];
      const along = unit([x, y, -droop + (next() - 0.5) * 0.15]);
      const side: V = [-y, x, 0];
      const face = cross(side, along);
      const up = face[2] < 0 ? ([-face[0], -face[1], -face[2]] as V) : face;
      this.card([along[0] * l * 0.5, along[1] * l * 0.5, z + along[2] * l * 0.5], up, unit([x * 0.75, y * 0.75, 0.75]), l * 0.62, l, NEEDLE, along);
    }
    return this;
  }
  /** A curtain of leaves that hangs from there. */
  hang(from: V, wide: number, long: number): this {
    const t = Math.atan2(from[1], from[0]) + (this.next() - 0.5) * 0.7;
    const out: V = [Math.cos(t), Math.sin(t), 0];
    const down = unit([out[0] * 0.18, out[1] * 0.18, -1]);
    const face = unit([out[0], out[1], 0.18]);
    for (let i = 0; i < [1, 2, 3][this.fine]!; i++) this.card([from[0] + i * 0.02 + down[0] * long * 0.5, from[1] + down[1] * long * 0.5, from[2] + down[2] * long * 0.5], face, unit([out[0], out[1], 0.5]), wide, long, CARD, down);
    return this;
  }
  get data(): Float32Array {
    return new Float32Array(this.d);
  }
}

/** So far inside the plain crown its heart is, when it has all its leaves (the crown's own size). */
export const DEEP = 0.12;
/**
 * The leafy tree with the plain one's crown for a heart, `DEEP` inside where it was: grown out again (uFull) it is the plain tree, so that
 * none jumps where leaves begin. Stem and heart come first, then the cards of its leaves (`bodyOf`): any share of them is spread over it all.
 */
export function onHeart(leafy: Float32Array, plain: Float32Array, needles = false): Float32Array {
  const [body, cards]: [number[], Float32Array[]] = [[], []];
  let hearted = needles;
  for (let i = 0; i < leafy.length; ) {
    const card = leafy[i + 6]! >= CARD;
    const end = i + (card ? 42 : 7);
    if (card) cards.push(leafy.subarray(i, end));
    else if (leafy[i + 6] !== P.LEAF) body.push(...leafy.subarray(i, end));
    else hearted = true;
    i = end;
  }
  if (!hearted && body.length) return leafy; // (What is bare.)
  if (hearted) for (let i = 0; i < plain.length; i += 7) if (plain[i + 6] === P.LEAF) {
    const [x, y, z, a, b, c, part] = plain.subarray(i, i + 7) as unknown as [number, number, number, number, number, number, number];
    body.push(x - a * DEEP, y - b * DEEP, z - c * DEEP, a, b, c, part);
  }
  // By height, and from there by the golden ratio: each share has as much of the top, which is what one sees, as of the rest.
  const high = (c: Float32Array): number => c[2]! + c[9]! + c[16]! + c[23]! + c[30]! + c[37]!;
  const order = [...cards].sort((a, b) => high(a) - high(b)).map((c, i) => [(i * 0.6180339887) % 1, c] as const);
  for (const [, card] of order.sort((a, b) => a[0] - b[0])) body.push(...card);
  return new Float32Array(body);
}
/** How many corners come before its first card of leaves; 0: it is not of stem and heart first. */
export function bodyOf(d: Float32Array): number {
  let n = 0;
  while (n * 7 < d.length && d[n * 7 + 6]! < CARD) n++;
  for (let i = n; i * 7 < d.length; i++) if (d[i * 7 + 6]! < CARD) return 0;
  return n;
}

export interface Near { oak: Float32Array; pine: Float32Array; birch: Float32Array; gnarl: Float32Array; bush: Float32Array }
export function nearTrees(fine = 0, share = 1): Near {
  const oak = new Tree(3, fine, share).limb([0, 0, -0.1], [0.01, 0.01, 0.34], 0.07, 0.045, 6).limb([0.01, 0, 0.28], [0.2, 0.09, 0.52], 0.034, 0.014, 4).limb([0, 0.01, 0.26], [-0.18, -0.13, 0.52], 0.034, 0.014, 4)
    .heart([0, 0, 0.62], [0.24, 0.24, 0.22]).heart([0.2, 0.09, 0.54], [0.12, 0.12, 0.11], 5).heart([-0.17, -0.15, 0.54], [0.13, 0.13, 0.11], 5)
    .tufts([0, 0, 0.66], [0.31, 0.3, 0.28], 46, 0.25).tufts([0.22, 0.1, 0.54], [0.2, 0.2, 0.17], 18, 0.2).tufts([-0.19, -0.16, 0.55], [0.21, 0.2, 0.17], 18, 0.2).data;
  const pine = new Tree(5, fine, share).limb([0, 0, -0.1], [0, 0, 0.98], 0.04, 0.006, 5);
  for (let i = 0; i < 8; i++) pine.boughs(0.2 + i * 0.112, 0.33 * (1 - i / 9.2) ** 0.85, 9 - Math.floor(i * 0.6), 0.42 - i * 0.02, i * 0.7);
  pine.boughs(1.0, 0.07, 4, -0.8, 0.3);
  const birch = new Tree(11, fine, share).limb([0, 0, -0.1], [0.04, 0, 0.72], 0.026, 0.01, 5).limb([0.015, 0, 0.35], [-0.09, 0.07, 0.62], 0.011, 0.005, 3)
    .heart([0.03, 0, 0.64], [0.1, 0.1, 0.22], 5).tufts([0.03, 0, 0.66], [0.17, 0.17, 0.34], 44, 0.165, -0.85).data;
  const gnarl = new Tree(21, fine, share).limb([0, 0, -0.1], [0.05, 0.02, 0.3], 0.105, 0.065, 6).limb([0.05, 0.02, 0.28], [0.24, 0.06, 0.6], 0.055, 0.018, 5).limb([0.03, 0, 0.24], [-0.26, -0.12, 0.56], 0.05, 0.015, 5).limb([0.05, 0.02, 0.3], [0.03, 0.24, 0.6], 0.035, 0.012, 4)
    .heart([0.12, 0.05, 0.64], [0.28, 0.25, 0.1]).heart([-0.23, -0.12, 0.6], [0.16, 0.16, 0.07], 5)
    .tufts([0.12, 0.05, 0.66], [0.38, 0.35, 0.16], 52, 0.26, -0.4).tufts([-0.25, -0.12, 0.61], [0.22, 0.22, 0.12], 20, 0.21, -0.4).data;
  const bush = new Tree(31, fine, share).heart([0, 0, 0.26], [0.32, 0.3, 0.3], 6).tufts([0, 0, 0.3], [0.44, 0.4, 0.4], 26, 0.42, -0.1).tufts([0.38, 0.14, 0.2], [0.26, 0.24, 0.26], 10, 0.32, 0).data;
  return { oak, pine: pine.data, birch, gnarl, bush };
}
