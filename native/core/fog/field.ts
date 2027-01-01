// How clear each place on the map is, 0 (never seen) to 1: a number a cell, that
// glides to what it is to be when a room is entered. Between the rooms it is
// blended, so that the fog's edge is round. Pure; veil.ts and the styles in 3D
// read it as a picture (`bytes`). The flat map's ink has a clock of its own, a swift
// one, with where it lifts from (`lifts`).

import { DIR_COUNT, DOOR_FLAG, EXIT_FLAG, type MapData } from '../../../src/map/model';
import { AWAY } from '../../../src/map/view';
import { PAD } from '../map3d/world';

/** A room beside one that has been visited, and one that is shown for a while (searched for, on the way, a friend's). */
export const NEAR = 0.4;
export const SHOWN = 0.8;
/** An exit that leads further away than this on the map tells nothing of what is beside. */
const FAR = 6;
/** How fast it clears, a second: a room comes into sight, a room that is entered is drawn (a second from NEAR to SHOWN, where it is whole in 3D), and what is hidden again. */
const COMES = 1.2;
const DRAWN = 0.4;
const GOES = 1.5;
/** How long the ink takes to lift from a room on the flat map, s. */
export const LIFTS = 0.6;
/** The number itself meanwhile, a second: a room is not called clear before the last wisps are gone (from NEAR). */
const SWIFT = 0.6 / LIFTS;

/** The rooms one step from `room` that can be seen from there: not through a hidden door. */
export function beside(map: MapData, room: number): number[] {
  const out: number[] = [];
  for (let d = 0; d < 6; d++) {
    const s = room * DIR_COUNT + d;
    if (!(map.exitFlags[s]! & EXIT_FLAG.EXIT)) continue;
    if (map.exitFlags[s]! & EXIT_FLAG.DOOR && map.doorFlags[s]! & DOOR_FLAG.HIDDEN) continue;
    for (let k = map.outStart[s]!; k < map.outStart[s + 1]!; k++) {
      const t = map.outTo[k]!;
      if (Math.abs(map.x[t]! - map.x[room]!) <= FAR && Math.abs(map.y[t]! - map.y[room]!) <= FAR) out.push(t);
    }
  }
  return out;
}

export class Field {
  /** The same grid as the land's in 3D (map3d/world.ts): cell (i, j) covers [x0+i, x0+i+1] x [y0+j, y0+j+1]. */
  readonly x0: number;
  readonly y0: number;
  readonly w: number;
  readonly h: number;
  /** What is seen now, 0..255: j * w + i. */
  readonly bytes: Uint8Array;
  /** For the flat map, four bytes a cell: what it was, what it becomes, how far it has come (255: there), and from where: 5 * (dy + 2) + dx + 2 cells, and 32: a room of this layer. */
  readonly lifts: Uint8Array;
  private readonly age: Float32Array;
  private dirtyLifts: [number, number, number, number] | null = null;
  private readonly now: Float32Array;
  private readonly to: Float32Array;
  /** The rooms of a cell: those of the layer in view, else of another. */
  private cells: Int32Array;
  private readonly going = new Set<number>();
  /** The cells changed since `taken`: x, y, w, h; null: none. */
  private dirty: [number, number, number, number] | null = null;

  constructor(private readonly map: MapData, private layer: number, private readonly level: (room: number) => number) {
    const b = map.bounds;
    this.x0 = b.minX - PAD;
    this.y0 = b.minY - PAD;
    this.w = b.maxX - b.minX + 1 + 2 * PAD;
    this.h = b.maxY - b.minY + 1 + 2 * PAD;
    const n = this.w * this.h;
    this.bytes = new Uint8Array(n);
    this.lifts = new Uint8Array(4 * n);
    this.age = new Float32Array(n).fill(1);
    this.now = new Float32Array(n);
    this.to = new Float32Array(n);
    this.cells = this.lay();
    this.all();
  }
  private cell(r: number): number {
    return (this.map.y[r]! - this.y0) * this.w + this.map.x[r]! - this.x0;
  }
  private lay(): Int32Array {
    const { map } = this;
    const c = new Int32Array(this.w * this.h).fill(-1);
    for (let r = 0; r < map.roomCount; r++) {
      if (map.z[r] === AWAY) continue;
      const at = this.cell(r);
      const had = c[at]!;
      if (had < 0 || (map.z[r] === this.layer && map.z[had] !== this.layer)) c[at] = r;
    }
    return c;
  }
  show(layer: number): void {
    if (layer === this.layer) return;
    this.layer = layer;
    this.cells = this.lay();
    this.all();
  }

  /** What cell (x, y) is to be. */
  private wish(x: number, y: number): number {
    const { w, cells } = this;
    const r = cells[y * w + x]!;
    if (r >= 0) return this.level(r);
    // Nobody's: as those around, less the further they are.
    let sum = 0;
    let all = 0.3;
    for (let j = -2; j <= 2; j++) {
      for (let i = -2; i <= 2; i++) {
        const q = cells[(y + j) * w + x + i];
        if (q === undefined || q < 0) continue;
        const k = 1 / (i * i + j * j) ** 1.5;
        sum += k * this.level(q);
        all += k;
      }
    }
    return sum / all;
  }
  /** Everything anew, at once. */
  all(): void {
    const { w, h } = this;
    // (Nothing but the unseen lies around most cells: only those near a room that is seen are worked out.)
    this.to.fill(0);
    for (let y = 2; y < h - 2; y++) {
      for (let x = 2; x < w - 2; x++) {
        const r = this.cells[y * w + x]!;
        if (r < 0 || this.level(r) === 0) continue;
        for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (this.to[(y + j) * w + x + i] === 0) this.to[(y + j) * w + x + i] = this.wish(x + i, y + j);
      }
    }
    this.now.set(this.to);
    for (let i = 0; i < this.now.length; i++) this.bytes[i] = Math.round(this.now[i]! * 255);
    this.age.fill(1);
    for (let i = 0; i < this.now.length; i++) {
      const r = this.cells[i]!;
      this.lifts[4 * i] = this.lifts[4 * i + 1] = this.bytes[i]!;
      this.lifts[4 * i + 2] = 255;
      this.lifts[4 * i + 3] = r >= 0 && this.map.z[r] === this.layer ? 44 : 12;
    }
    this.going.clear();
    this.dirty = [0, 0, w, h];
    this.dirtyLifts = [0, 0, w, h];
  }
  /** These rooms are seen otherwise than before: they and what is around them begin to glide. `from`: the room the character came to. */
  changed(rooms: Iterable<number>, from?: number): void {
    const [fx, fy] = from === undefined ? [-99, -99] : [this.map.x[from]! - this.x0, this.map.y[from]! - this.y0];
    for (const r of rooms) {
      if (this.map.z[r] === AWAY) continue;
      const c = this.cell(r);
      const [x, y] = [c % this.w, Math.floor(c / this.w)];
      for (let j = -2; j <= 2; j++) {
        for (let i = -2; i <= 2; i++) {
          const at = c + j * this.w + i;
          const was = this.to[at]!;
          const to = (this.to[at] = this.wish(x + i, y + j));
          if (to !== was) this.lift(at, was, to, fx - x - i, fy - y - j);
          if (this.to[at] !== this.now[at] || this.age[at]! < 1) this.going.add(at);
        }
      }
    }
  }
  /** The ink over a cell begins to lift, or to come back. */
  private lift(at: number, was: number, to: number, dx: number, dy: number): void {
    const { lifts, age } = this;
    // (Open is open, seen or only shown: what lifts goes on.)
    if (was < SHOWN || to < SHOWN) {
      const k = Math.min(1, age[at]! * 2.5);
      lifts[4 * at] = Math.round(lifts[4 * at]! + (was * 255 - lifts[4 * at]!) * k);
      age[at] = 0;
      lifts[4 * at + 2] = 0;
      lifts[4 * at + 3] = (lifts[4 * at + 3]! & 32) + (Math.abs(dx) <= 2 && Math.abs(dy) <= 2 ? 5 * (dy + 2) + dx + 2 : 12);
    }
    lifts[4 * at + 1] = Math.round(to * 255);
    this.dirtyLifts = this.wider(this.dirtyLifts, at);
  }
  private wider(q: [number, number, number, number] | null, at: number): [number, number, number, number] {
    const [x, y] = [at % this.w, Math.floor(at / this.w)];
    if (!q) return [x, y, 1, 1];
    const [l, t] = [Math.min(q[0], x), Math.min(q[1], y)];
    return [l, t, Math.max(q[0] + q[2], x + 1) - l, Math.max(q[1] + q[3], y + 1) - t];
  }
  /** On for `dt` seconds; true: something still glides. `flat`: only the ink is looked at. */
  step(dt: number, flat = false): boolean {
    for (const at of this.going) {
      const d = this.to[at]! - this.now[at]!;
      const by = dt * (flat ? SWIFT : d < 0 ? GOES : this.now[at]! < NEAR ? COMES : DRAWN);
      if (this.age[at]! < 1) {
        this.age[at] = Math.min(1, this.age[at]! + dt / LIFTS);
        this.lifts[4 * at + 2] = Math.round(this.age[at]! * 255);
        this.dirtyLifts = this.wider(this.dirtyLifts, at);
      }
      const there = Math.abs(d) <= by;
      this.now[at] = there ? this.to[at]! : this.now[at]! + Math.sign(d) * by;
      if (there && this.age[at]! >= 1) this.going.delete(at);
      this.bytes[at] = Math.round(this.now[at]! * 255);
      this.dirty = this.wider(this.dirty, at);
    }
    return this.going.size > 0;
  }
  /** The part changed since it was last asked for, row by row; null: none. */
  taken(): { x: number; y: number; w: number; h: number; data: Uint8Array } | null {
    const q = this.dirty;
    this.dirty = null;
    return q && this.part(this.bytes, 1, q);
  }
  /** The same of `lifts`; `all`: only that nothing is left to take. */
  takenLifts(all = false): { x: number; y: number; w: number; h: number; data: Uint8Array } | null {
    const q = this.dirtyLifts;
    this.dirtyLifts = null;
    return q && !all ? this.part(this.lifts, 4, q) : null;
  }
  private part(from: Uint8Array, n: number, [x, y, w, h]: [number, number, number, number]): { x: number; y: number; w: number; h: number; data: Uint8Array } {
    const data = new Uint8Array(w * h * n);
    for (let j = 0; j < h; j++) data.set(from.subarray(((y + j) * this.w + x) * n, ((y + j) * this.w + x + w) * n), j * w * n);
    return { x, y, w, h, data };
  }
  /** How clear it is at a point of the map now. */
  at(x: number, y: number): number {
    const [i, j] = [Math.floor(x) - this.x0, Math.floor(y) - this.y0];
    return i < 0 || j < 0 || i >= this.w || j >= this.h ? 0 : this.now[j * this.w + i]!;
  }
}
