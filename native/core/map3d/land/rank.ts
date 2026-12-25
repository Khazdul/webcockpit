// Which of its three shapes a thing of the landscape is drawn with, and which
// blocks of the land are in the picture at all: decided here, once a picture,
// for all that stands on the land. Pure.
//
// The land is in blocks of 16 x 16 rooms (grow.ts CHUNK) and every kind's list
// goes block by block. A block that is out of sight is skipped; the others say
// how large a room is there, so that in a slanting picture what is far off is
// plainer than what is near.

import type { Camera } from '../camera';
import { type World } from '../world';
import type { Slow } from '../slow';
import { CHUNK } from './grow';

export const FULL = 0;
export const PLAIN = 1;
export const FAR = 2;
export type Rank = typeof FULL | typeof PLAIN | typeof FAR;
/** Something of each rank: a shape's triangles, its mesh. */
export type Trio<T> = readonly [full: T, plain: T, far: T];
/** `full` alone, or without a far one: the plainest there is stands for the rest. */
export const trio = <T>(full: T, plain: T = full, far: T = plain): Trio<T> => [full, plain, far];

/** Below so many CSS px a room it is plain, then far, then not there at all. */
export interface Steps { plain: number; far: number; none: number }
/** What the eye does not miss: a tree is then some 8 CSS px high, a wall 1 wide. */
export const STEPS = {
  tree: { plain: 17, far: 6.5, none: 0 },
  /** Bushes, stones, doors, boats, barrels. */
  small: { plain: 17, far: 11, none: 5.5 },
  /** Fallen trunks; ferns, which come up out of the ground from `none` on and are grown at twice that. */
  log: { plain: 17, far: 11, none: 9 },
  /** What is leaves or threads only, near by. */
  web: { plain: 70, far: 70, none: 70 },
  fern: { plain: 30, far: 24, none: 22 },
  /** (Its far shape keeps the roof's two sides and a light in a window.) */
  house: { plain: 17, far: 6.5, none: 0 },
  /** Walls, fences, the rock round caves. */
  wall: { plain: 17, far: 7, none: 0 },
  /** Reeds: only where one sees that they are. */
  reed: { plain: 50, far: 30, none: 24 },
  /** What stands in a room and is seen only near by. */
  inside: { plain: 30, far: 17, none: 9 },
} as const satisfies Record<string, Steps>;

export const rankAt = (s: Steps, px: number): Rank | null => (px < s.none ? null : px < s.far ? FAR : px < s.plain ? PLAIN : FULL);

/** So much of all that is drawn from afar of what grows and lies about, `px` device px a room: fewer trees, and larger. */
export const shareAt = (px: number): number => (px > 24 ? 1 : Math.max(0.3, 0.3 + (0.7 * (px - 4)) / 20));

/** What is drawn: instances `first`.. of the shape of a rank. */
export type Draw = (rank: Rank, first: number, n: number) => void;

/** Some blocks, and how large a room is in each. */
export class Seen {
  constructor(readonly blocks: readonly number[], private readonly px: readonly number[]) {}
  /**
   * The runs of a kind that are to be drawn, rank by rank, blocks that follow on each other as one. `start`: where each block begins
   * in its list (`Grown.slowly`). `share`: so much of each block, its first ones. `from`: no finer than this.
   */
  each(start: Int32Array, steps: Steps, share: number, draw: Draw, from: Rank = FULL): void {
    for (const rank of [FULL, PLAIN, FAR] as const) {
      let first = -1;
      let end = -1;
      for (let i = 0; i < this.blocks.length; i++) {
        const c = this.blocks[i]!;
        const a = start[c]!;
        const all = start[c + 1]! - a;
        const n = share >= 1 ? all : Math.ceil(all * share);
        if (!n) continue;
        const own = rankAt(steps, this.px[i]!);
        if (own === null || Math.max(own, from) !== rank) continue;
        if (a !== end) {
          if (first >= 0) draw(rank, first, end - first);
          first = a;
        }
        end = a + n;
      }
      if (first >= 0) draw(rank, first, end - first);
    }
  }
}

/** The ground is drawn in smaller pieces, so many rooms wide: only those in the picture, and the plain ones by themselves. A block has a whole number of them each way. */
export const PATCH = 4;
/** What stands on a block may be so much higher than its ground, rooms. */
const TALL = 1.6;

/** Out of the picture: all corners of a box are beyond the same side of it. */
function gone(m: ArrayLike<number>, x: number, y: number, side: number, lo: number, hi: number): boolean {
  let [l, r, d, u, behind] = [0, 0, 0, 0, 0];
  for (let i = 0; i < 8; i++) {
    const [p, q, z] = [x + (i & 1) * side, y + ((i >> 1) & 1) * side, i > 3 ? hi : lo];
    const w = m[3]! * p + m[7]! * q + m[11]! * z + m[15]!;
    const a = m[0]! * p + m[4]! * q + m[8]! * z + m[12]!;
    const b = m[1]! * p + m[5]! * q + m[9]! * z + m[13]!;
    if (a < -w) l++;
    if (a > w) r++;
    if (b < -w) d++;
    if (b > w) u++;
    if (w <= 0) behind++;
  }
  return l === 8 || r === 8 || d === 8 || u === 8 || behind === 8;
}

export class Blocks {
  /** Lowest and highest ground of each block. */
  private readonly low: Float32Array;
  private readonly high: Float32Array;
  readonly cols: number;
  readonly rows: number;
  constructor(private readonly o: World) {
    this.cols = Math.ceil(o.w / CHUNK);
    this.rows = Math.ceil(o.h / CHUNK);
    this.low = new Float32Array(this.cols * this.rows);
    this.high = new Float32Array(this.cols * this.rows);
  }
  *measure(): Slow {
    const { o, cols, rows } = this;
    for (let c = 0; c < cols * rows; c++) {
      if (c % 64 === 0) yield;
      const [x, y] = [(c % cols) * CHUNK, Math.floor(c / cols) * CHUNK];
      let [lo, hi] = [Infinity, -Infinity];
      for (let j = y; j <= Math.min(o.h, y + CHUNK); j++) {
        for (let i = x; i <= Math.min(o.w, x + CHUNK); i++) {
          const h = o.corner[j * (o.w + 1) + i]!;
          if (h < lo) lo = h;
          if (h > hi) hi = h;
        }
      }
      this.low[c] = lo;
      this.high[c] = hi;
    }
  }
  /** Those a box on the ground touches, each with rooms of `px` CSS px. */
  within(b: { minX: number; maxX: number; minY: number; maxY: number }, px: number): Seen {
    const { o, cols, rows } = this;
    const out: number[] = [];
    const [x0, x1] = [Math.max(0, Math.floor((b.minX - o.x0) / CHUNK)), Math.min(cols - 1, Math.floor((b.maxX - o.x0) / CHUNK))];
    const [y0, y1] = [Math.max(0, Math.floor((b.minY - o.y0) / CHUNK)), Math.min(rows - 1, Math.floor((b.maxY - o.y0) / CHUNK))];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push(y * cols + x);
    return new Seen(out, out.map(() => px));
  }
  /** The patches of these blocks (numbered as blocks are, over the whole map); with an eye only those in its picture. */
  patches(blocks: readonly number[], cam: Camera | null): number[] {
    const { o, cols } = this;
    const n = CHUNK / PATCH;
    const out: number[] = [];
    for (const c of blocks) {
      const [x, y] = [(c % cols) * n, Math.floor(c / cols) * n];
      const [lo, hi] = cam ? [this.low[c]! * cam.lift - 0.5, this.high[c]! * cam.lift + TALL] : [0, 0];
      for (let j = y; j < y + n; j++) for (let i = x; i < x + n; i++) if (!cam || !gone(cam.matrix, o.x0 + i * PATCH, o.y0 + j * PATCH, PATCH, lo, hi)) out.push(j * cols * n + i);
    }
    return out;
  }
  /** Those in the picture. `far`: small things are seen from so many times as far (levels.ts). */
  seen(cam: Camera, far = 1): Seen {
    const { o, cols } = this;
    const m = cam.matrix;
    const blocks: number[] = [];
    const px: number[] = [];
    for (const c of this.within(cam.bounds(), 0).blocks) {
      const [x, y] = [o.x0 + (c % cols) * CHUNK, o.y0 + Math.floor(c / cols) * CHUNK];
      const [lo, hi] = [this.low[c]! * cam.lift - 0.5, this.high[c]! * cam.lift + TALL];
      if (gone(m, x, y, CHUNK, lo, hi)) continue;
      const [p, q, z] = [x + CHUNK / 2, y + CHUNK / 2, (lo + hi) / 2];
      const w = m[3]! * p + m[7]! * q + m[11]! * z + m[15]!;
      blocks.push(c);
      px.push(far * cam.scaleAt(Math.max(w, cam.distance * 0.6)));
    }
    return new Seen(blocks, px);
  }
}

const turned = new WeakMap<Float32Array, Float32Array>();
/**
 * Every triangle goes round against the clock as one looks at the side its normals point out of, so that its back need not be drawn
 * (CULL_FACE): of what is closed half are backs. `each` numbers a corner: its place, its normal, and what more there is.
 */
export function turnedOut(d: Float32Array, each: number): Float32Array {
  let out = turned.get(d);
  if (out) return out;
  out = d.slice();
  for (let i = 0; i < d.length; i += each * 3) {
    const at = (k: number, j: number): number => d[i + k * each + j]!;
    const [ux, uy, uz, vx, vy, vz] = [at(1, 0) - at(0, 0), at(1, 1) - at(0, 1), at(1, 2) - at(0, 2), at(2, 0) - at(0, 0), at(2, 1) - at(0, 1), at(2, 2) - at(0, 2)];
    const n = (j: number): number => at(0, 3 + j) + at(1, 3 + j) + at(2, 3 + j);
    if ((uy * vz - uz * vy) * n(0) + (uz * vx - ux * vz) * n(1) + (ux * vy - uy * vx) * n(2) >= 0) continue;
    out.set(d.subarray(i + each * 2, i + each * 3), i + each);
    out.set(d.subarray(i + each, i + each * 2), i + each * 2);
  }
  turned.set(d, out);
  return out;
}

/** Corners that are the same are one, `each` numbers a corner: the card then works each out once. */
export function joined(d: Float32Array, each: number): Joined {
  let j = done.get(d);
  if (!j) done.set(d, (j = join(d, each)));
  return j;
}
export interface Joined { data: Float32Array; index: Uint16Array }
/** (Shapes are made once for good, a map's meshes with every map.) */
const done = new WeakMap<Float32Array, Joined>();
function join(d: Float32Array, each: number): Joined {
  const bits = new Uint32Array(d.buffer, d.byteOffset, d.length);
  const index = new Uint16Array(d.length / each);
  // (A table of our own: a key of text for each corner took a third of all the time a house's shape takes.)
  let mask = 16;
  while (mask < index.length * 2) mask *= 2;
  const table = new Int32Array(mask--).fill(-1);
  const at: number[] = [];
  for (let i = 0; i < index.length; i++) {
    const from = i * each;
    let h = 0;
    for (let k = from; k < from + each; k++) h = Math.imul(h ^ bits[k]!, 0x9e3779b1) ^ (h >>> 15);
    let slot = (h ^ (h >>> 16)) & mask;
    for (; ; slot = (slot + 1) & mask) {
      const k = table[slot]!;
      if (k < 0) {
        index[i] = table[slot] = at.length;
        at.push(from);
        break;
      }
      const o = at[k]!;
      let q = 0;
      while (q < each && bits[o + q] === bits[from + q]) q++;
      if (q === each) {
        index[i] = k;
        break;
      }
    }
  }
  const data = new Float32Array(at.length * each);
  at.forEach((o, i) => data.set(d.subarray(o, o + each), i * each));
  return { data, index };
}
