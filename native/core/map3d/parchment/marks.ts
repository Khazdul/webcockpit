// Where the parchment's drawings stand, for three scales: the whole land,
// a region, the rooms. Strewn by chance that is the same every time, thinner
// out where nobody has been, and never over a road, a river or a town. Pure.

import { placeOf } from '../areas';
import { next } from '../land/crossing';
import { isCoach, isFlet } from '../land/dusk/folk';
import { offTrail, trailsOf } from './ways';
import { CAVE, NEXT, SIDE, T, type World, inRock, isWet } from '../world';
import { landAt } from '../atlas';
import { stairsOf } from '../stairs';
import { type Drawn, DRAWN, chance } from './pen';
import { gateMarks } from '../gates';
import { hillOf, houseOf, treeOf } from './hands';
import { kindsOf } from './signs';

/** Numbers a mark: x, y, size, drawing, turned over (-1, 1; -2, 2 where no room is), strength. */
export const MARK = 6;
/** Marks are kept in squares of so many cells. */
export const TILE = 32;
/** So far inside the sheet its frame is (index.ts), cells. */
const FRAME = 19;
/** CSS px a room where one scale gives way to the next. */
export const SCALES = [0, 7, 16, 1e9] as const;

export interface Marks {
  /** Squares, tilesW to a row; each with its marks. */
  tilesW: number;
  tilesH: number;
  tiles: Float32Array[];
  /** The rooms that have a house (near only). */
  housed?: ReadonlySet<number>;
}

export const gateFoot = (g: { y: number }): number => Math.floor(g.y) + 0.29;
/** How large a gate is drawn, by scale (rooms); from afar it is not. */
export const GATE = [0, 2.2, 1.12] as const;

interface Strew {
  kinds: readonly number[];
  draw: readonly Drawn[];
  /** How far apart, how large (rooms), and how much larger or smaller by chance. */
  apart: number;
  size: number;
  vary: number;
  /** How far out from the rooms they go. */
  out: number;
  /** Chance that a place is left empty. */
  gap: number;
}
const M = [T.MOUNTAINS];
const H = [T.HILLS];
const F = [T.FOREST];
const FAR: readonly Strew[] = [
  { kinds: M, draw: ['peak'], apart: 6.4, size: 13, vary: 0.35, out: 15, gap: 0.05 },
  { kinds: H, draw: ['hill'], apart: 8, size: 8.5, vary: 0.25, out: 11, gap: 0.3 },
  { kinds: F, draw: ['tree', 'fir'], apart: 3.2, size: 5.6, vary: 0.2, out: 11, gap: 0.12 },
];
const MID: readonly Strew[] = [
  { kinds: M, draw: ['peak'], apart: 2.9, size: 4.8, vary: 0.4, out: 9, gap: 0.08 },
  { kinds: H, draw: ['hill'], apart: 3.1, size: 3.2, vary: 0.3, out: 7, gap: 0.35 },
  { kinds: F, draw: ['tree', 'fir'], apart: 1.75, size: 2.5, vary: 0.25, out: 7, gap: 0.12 },
  { kinds: [T.BRUSH], draw: ['reed'], apart: 2.2, size: 1.1, vary: 0.3, out: 5, gap: 0.5 },
];
const NEAR: readonly Strew[] = [
  { kinds: M, draw: ['peak'], apart: 1.7, size: 2.5, vary: 0.4, out: 7, gap: 0.12 },
  { kinds: H, draw: ['hill'], apart: 2, size: 1.8, vary: 0.3, out: 5, gap: 0.45 },
  { kinds: F, draw: ['tree', 'fir'], apart: 0.72, size: 0.95, vary: 0.25, out: 6, gap: 0.2 },
  { kinds: [T.BRUSH], draw: ['reed'], apart: 1.1, size: 0.55, vary: 0.3, out: 4, gap: 0.5 },
];

/** The room of a floor at each cell, or -1. */
export function floorOf(o: World, layer: number): Int32Array {
  if (layer === 0) return o.room;
  const out = new Int32Array(o.w * o.h).fill(-1);
  for (let r = 0; r < o.map.roomCount; r++) if (o.map.z[r] === layer) out[(o.map.y[r]! - o.y0) * o.w + o.map.x[r]! - o.x0] = r;
  return out;
}

/** The rock: caves, and what is empty between caves close to each other (1). */
export function* rockOf(o: World, room: Int32Array = o.room): Generator<void, Uint8Array> {
  const { w, h } = o;
  const size = w * h;
  const cave = new Uint8Array(size);
  yield* parts(size, (c) => {
    const r = room[c]!;
    if (r >= 0 && ((inRock(o.inside[r]!) && !o.earth[r]) || (o.inside[r] !== 0 && !o.earth[r] && o.islands[o.island[r]!]!.inside === CAVE))) cave[c] = 1;
  });
  /** Cells to the nearest place where `d` is 0. */
  const far = function* (d: Float32Array): Generator<void> {
    const at = (c: number, s: number): void => {
      let m = d[c]!;
      if (m === 0) return;
      const [a, b] = [c - s, c - s * w];
      if (a >= 0 && a < size) m = Math.min(m, d[a]! + 1);
      if (b >= 0 && b < size) m = Math.min(m, d[b]! + 1);
      if (b - s >= 0 && b - s < size) m = Math.min(m, d[b - s]! + 1.4);
      if (b + s >= 0 && b + s < size) m = Math.min(m, d[b + s]! + 1.4);
      d[c] = m;
    };
    yield* parts(size, (c) => at(c, 1));
    yield* parts(size, (c) => at(size - 1 - c, -1));
  };
  // Wider by some cells, then narrower by as many: gaps are closed.
  const near = new Float32Array(size);
  yield* parts(size, (c) => void (near[c] = cave[c] ? 0 : 1e6));
  yield* far(near);
  const out = new Float32Array(size);
  yield* parts(size, (c) => void (out[c] = near[c]! > 3.5 ? 0 : 1e6));
  yield* far(out);
  yield* parts(size, (c) => {
    if (out[c]! > 3.5 && room[c]! < 0) cave[c] = 1;
  });
  return cave;
}

/** So many cells at a time. (The work is a function of its own, which soon runs fast; a generator begins slowly after each stop.) */
export function* parts(n: number, f: (i: number) => void, at = 4096): Generator<void> {
  const some = (from: number, to: number): void => {
    for (let i = from; i < to; i++) f(i);
  };
  for (let i = 0; i < n; i += at) {
    some(i, Math.min(n, i + at));
    yield;
  }
}

export function* strew(o: World, solid: Uint8Array, over: ReadonlyMap<number, number> = new Map()): Generator<void, Marks[]> {
  const out: Marks[] = [];
  // In the rock and close to it nothing stands: its plan is to be read. (From afar it is not read: there the peaks may.)
  const rock = new Uint8Array(o.w * o.h);
  for (let j = 1; j < o.h - 1; j++) {
    if ((j & 63) === 0) yield;
    for (let i = 1; i < o.w - 1; i++) if (solid[j * o.w + i]) for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) rock[(j + v) * o.w + i + u] = 1;
  }
  yield;
  const deep = (c: number): boolean => o.room[c]! >= 0 && solid[c] === 1 && o.islands[o.island[o.room[c]!]!]!.count >= 60;
  const shut = (c: number, level: number): boolean => {
    if (rock[c]) return level > 0;
    const r = o.room[c]!;
    if (r < 0) return false;
    const t = o.kind[c]!;
    return o.inside[r] !== 0 || (level === 1 && trails[r]! > 0) || t === T.ROAD || t === T.CITY || t === T.INDOORS || isWet(t);
  };
  const gates = gateMarks(o.map);
  /** What stands there would hide a gate, so large as those of its scale are. */
  const before = (x: number, y: number, size: number, own: number): boolean => gates.some((g) => Math.abs(x - g.x) < (size + own) * 0.45 && y < g.y + own * 0.4 && y > g.y - 0.3 * own - size * 1.15);
  const ways = stairsOf(o);
  const trails = trailsOf(o);
  yield;
  /** What stands at a place of a room, so large, hides its trail, or that of the room behind it. */
  const hides = (room: number, x: number, y: number, u: number, v: number, size: number): boolean => {
    const back = trails[o.room[(y + 1 - o.y0) * o.w + x - o.x0] ?? -1] ?? 0;
    for (const up of [0, 0.3, 0.6, 0.85]) if (offTrail(trails[room]!, u, v + up * size) < 0.05 + (up ? 0.3 * size : 0.04) || (back && offTrail(back, u, v + up * size - 1) < 0.05 + 0.26 * size)) return true;
    return false;
  };
  /** A room with so much to say has no space for a house beside its signs. */
  const full = (r: number): boolean => kindsOf(o.map, r).length + (ways.at(r, 0) || ways.at(r, 1) ? 2 : 0) > 1;
  /** The share of firs hereabouts: a wood is of one kind for some way. */
  const woods = (x: number, y: number): number => 0.5 + 0.45 * Math.sin(x * 0.21 + 1.7 * Math.sin(y * 0.13)) * Math.sin(y * 0.24 + 1.3 * Math.sin(x * 0.17));
  const place = placeOf(o.map);
  const wetAt = (c: number): boolean => c >= 0 && (o.room[c]! >= 0 ? isWet(o.kind[c]!) : !!place?.stream?.(o, o.x0 + (c % o.w), o.y0 + Math.floor(c / o.w)));
  for (const [level, list] of [FAR, MID, NEAR].entries()) {
    const tilesW = Math.ceil(o.w / TILE);
    const tilesH = Math.ceil(o.h / TILE);
    const tiles: number[][] = Array.from({ length: tilesW * tilesH }, () => []);
    const r = chance(level * 101 + 7);
    const own = GATE[level]!;
    const put = (x: number, y: number, size: number, kind: Drawn, a: number, side = 1): void => {
      if (own && before(x, y, size, own)) return;
      const [first, n] = DRAWN[kind];
      const t = Math.floor((y - o.y0) / TILE) * tilesW + Math.floor((x - o.x0) / TILE);
      tiles[t]?.push(x, y, size, first + Math.floor(r() * n), r() < 0.5 ? -side : side, a);
    };
    const kindAt = (x: number, y: number): number => {
      const i = Math.floor(x) - o.x0;
      const j = Math.floor(y) - o.y0;
      return i < 0 || j < 0 || i >= o.w || j >= o.h ? -1 : j * o.w + i;
    };
    for (const s of list) {
      const rows = Math.floor(o.h / (s.apart * 0.62));
      const cols = Math.floor(o.w / s.apart);
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const x = o.x0 + (i + (j & 1) * 0.5 + 0.5 + (r() - 0.5) * 0.7) * s.apart;
          const y = o.y0 + (j + 0.5 + (r() - 0.5) * 0.7) * s.apart * 0.62;
          const [q, big, what] = [r(), r(), r()];
          const c = kindAt(x, y);
          if (c < 0 || !s.kinds.includes(level === 0 && deep(c) ? T.MOUNTAINS : o.kind[c]!)) continue;
          const d = o.dist[c]!;
          const thin = Math.max(0, d / s.out - 0.35) / 0.65;
          if (q < (level === 0 && deep(c) ? 0.55 : 0) || q < s.gap + (1 - s.gap) * thin * thin || d > s.out) continue;
          // Rooms: near, each has its own small drawings (below).
          if (level === 2 && d === 0) continue;
          let size = s.size * (1 - s.vary + 2 * s.vary * big) * (1 - 0.3 * thin);
          for (let turn = 0; turn < 4; turn++) {
            let free = x - size * 0.4 > o.x0 + FRAME && x + size * 0.4 < o.x0 + o.w - FRAME && y > o.y0 + FRAME && y + size * 0.8 < o.y0 + o.h - FRAME;
            for (let v = 0; v <= size * 0.62 && free; v++) for (let u = -size * 0.36; u <= size * 0.36 && free; u += 0.9) {
              const e = kindAt(x + u, y + v);
              if (e >= 0 && (shut(e, level) || (level === 2 && o.room[e]! >= 0))) free = false;
            }
            // (Nor with its foot in the water: the wash goes a little past its rooms.)
            for (const [u, v] of [[-1, -0.35], [0, -0.45], [1, -0.35], [-1, 0.25], [1, 0.25]] as const) if (free && level > 0 && wetAt(kindAt(x + u * (size * 0.36 + 0.35), y + v))) free = false;
            if (free) {
              // (Firs where it is high, broad trees below.)
              const first = s.draw[0]!;
              const kind = first === 'tree' ? treeOf(o, c, 0.25 + 0.2 * o.corner[c]!, what, r()) : first === 'hill' && level > 0 ? hillOf(o, c, what) : first;
              put(x, y, size, kind, 1 - 0.55 * thin, d === 0 ? 1 : 2);
              break;
            }
            size *= 0.62;
          }
        }
        yield;
      }
    }
    // What the rooms themselves are: towns, and near small drawings at the back of each.
    const step = [12, 2, 1][level]!;
    /** A building has one house for rooms beside each other, not one in each. */
    const housed = new Set<number>();
    const joined = (room: number): boolean => [0, 1, 2, 3].some((d) => {
      const s = o.side[room * 4 + d]!;
      const to = s & NEXT && (s & 7) !== SIDE.WALL ? next(o, room, d) : -1;
      return to >= 0 && (housed.has(to) || [0, 1, 2, 3].some((e) => (o.side[to * 4 + e]! & 7) === 0 && o.side[to * 4 + e]! & NEXT && o.map.terrain[to] === T.INDOORS && housed.has(next(o, to, e))));
    });
    /** The trees of a room: where they happen to stand, over its borders too, closer in deep wood; not before a wall, nor in its middle when a sign is there. */
    const wood = (room: number, x: number, y: number): void => {
      const side = (d: number): boolean => (o.side[room * 4 + d]! & 7) !== 0;
      const beside = (d: number): boolean => {
        const c = (y - o.y0 + [1, -1, 0, 0][d]!) * o.w + x - o.x0 + [0, 0, 1, -1][d]!;
        return o.kind[c] === T.FOREST;
      };
      const deep = [0, 1, 2, 3].filter(beside).length;
      const signs = kindsOf(o.map, room).length > 0 || ways.at(room, 0) || ways.at(room, 1);
      const what = woods(x, y);
      const old = ['old', 'dark'].includes(landAt(o.atlas, (y - o.y0) * o.w + x - o.x0).woods);
      const row = r() * 0.5;
      // (From the back to the front, a row before the next in the gaps between.)
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
        const [q, big, a, b] = [r(), r(), r(), r()];
        if (q > (deep > 3 ? 0.68 : deep > 2 ? 0.56 : 0.44) + (old && deep > 1 ? 0.14 : 0)) continue;
        let u = ((i + 0.5 * j + row) * 0.5 + 0.5 * a) % 1;
        const v = 0.96 - (j + 0.92 * b) * 0.48;
        // Mostly middling, now and then a great one or a young one.
        let size = (deep > 3 ? 0.6 : 0.5) + 0.22 * big + (big > 0.86 ? 0.22 : big < 0.16 ? -0.2 : 0);
        if (signs && Math.abs(u - 0.5) < 0.36 && v < 0.5) continue;
        if (side(0) || !beside(0)) size = Math.min(size, (1 - v) / 0.66);
        if (size < 0.28) continue;
        const half = size * 0.34;
        if (side(2) || !beside(2)) u = Math.min(u, 1 - half);
        if (side(3) || !beside(3)) u = Math.max(u, half);
        // (By a trail it stands aside, or is a small one.)
        if (hides(room, x, y, u, v, size) && ((size = Math.min(size, 0.36)), hides(room, x, y, u, v, size))) continue;
        put(x + u, y + v, size, treeOf(o, (y - o.y0) * o.w + x - o.x0, what, r(), r()), 1);
      }
    };
    /** The peaks or hills of a room: as they happen to stand, over its borders where the next is high ground too, a great one with small ones by it. */
    const heights = (room: number, x: number, y: number, t: number): void => {
      const side = (d: number): boolean => (o.side[room * 4 + d]! & 7) !== 0;
      const beside = (d: number): boolean => o.kind[(y - o.y0 + [1, -1, 0, 0][d]!) * o.w + x - o.x0 + [0, 0, 1, -1][d]!] === t;
      const deep = [0, 1, 2, 3].filter(beside).length;
      const peak = t === T.MOUNTAINS;
      const say = kindsOf(o.map, room).length > 0;
      const q = r();
      const n = q < (deep > 2 ? 0.16 : 0.05) ? 0 : q < 0.66 ? 1 : 2;
      for (let k = 0; k < n; k++) {
        const [a, b, big] = [r(), r(), r()];
        let size = (peak ? 0.62 : 0.52) + 0.3 * big + (deep > 2 && big > 0.8 ? 0.34 : 0);
        if (k) size *= 0.62;
        const v = say ? 0.5 + 0.34 * b : 0.24 + 0.6 * b;
        // (Not over the wall behind it, nor over other land.)
        if (side(0) || !beside(0)) size = Math.min(size, Math.max(0.42, (1 - v) / 0.55));
        const half = size * 0.36;
        let u = a;
        if (side(2) || !beside(2)) u = Math.min(u, 1 - half);
        if (side(3) || !beside(3)) u = Math.max(u, half);
        if (hides(room, x, y, u, v, size) && ((size = Math.min(size, 0.4)), hides(room, x, y, u, v, size))) continue;
        put(x + u, y + v, size, peak ? 'peak' : hillOf(o, c0(x, y), r()), 1);
      }
    };
    const c0 = (x: number, y: number): number => (y - o.y0) * o.w + x - o.x0;
    for (let j = 0; j < o.h; j += step) {
      for (let i = 0; i < o.w; i += step) {
        const c = j * o.w + i;
        if (level < 2) {
          let [n, one] = [0, -1];
          for (let v = 0; v < step; v++) for (let u = 0; u < step; u++) {
            const e = (j + v) * o.w + i + u;
            if (i + u < o.w && j + v < o.h && o.room[e]! >= 0 && o.kind[e] === T.INDOORS && !rock[e]) {
              n++;
              one = o.room[e]!;
            }
          }
          if (level === 0 ? n > 14 : n > 1 && r() < 0.8) put(o.x0 + i + step * (0.35 + 0.3 * r()), o.y0 + j + step * (0.1 + 0.2 * r()), level === 0 ? 9 + Math.min(4, n / 12) : 1.8, level === 0 ? 'town' : houseOf(o, one, r()), 1);
          continue;
        }
        const room = o.room[c]!;
        if (room < 0 || rock[c]) continue;
        const [x, y] = [o.x0 + i, o.y0 + j];
        const t = o.kind[c]!;
        // (One stands among the crowns there: no stems on the floor.)
        if (isFlet(o.map, o, room)) continue;
        if (t === T.FOREST) {
          wood(room, x, y);
        } else if (t === T.MOUNTAINS || t === T.HILLS) heights(room, x, y, t);
        else if (t === T.BRUSH) put(x + 0.25 + 0.5 * r(), y + 0.6 + 0.12 * r(), 0.42, 'reed', 1);
        else if (t === T.INDOORS && (r() < 0.8 || isCoach(o.map.names[room]!)) && !full(room) && !over.has(room) && !joined(room)) {
          housed.add(room);
          put(x + 0.5, y + 0.44 + 0.06 * r(), 0.76, houseOf(o, room, r()), 1);
        }
      }
      yield;
    }
    if (own) for (const g of gates) tiles[Math.floor((g.y - o.y0) / TILE) * tilesW + Math.floor((g.x - o.x0) / TILE)]?.push(g.x, gateFoot(g), own, DRAWN[g.kind][0], 1, 1);
    const done: Float32Array[] = [];
    for (const t of tiles) {
      done.push(new Float32Array(t));
      if (done.length % 32 === 0) yield;
    }
    out.push({ tilesW, tilesH, tiles: done, housed });
  }
  return out;
}

/** Where there is most room for a rose and a title: the middles of the emptiest places, the best first, apart from each other. */
export function* empties(o: World, edge: number): Generator<void, { x: number; y: number; r: number }[]> {
  const out: { x: number; y: number; r: number }[] = [];
  const free = (i: number, j: number): number => Math.min(o.dist[j * o.w + i]!, i - edge, j - edge, o.w - i - edge, o.h - j - edge);
  for (let k = 0; k < 2; k++) {
    let best = { x: 0, y: 0, r: 0 };
    for (let j = 0; j < o.h; j += 3) {
      if (j % 24 === 0) yield;
      for (let i = 0; i < o.w; i += 3) {
        let r = free(i, j);
        for (const q of out) r = Math.min(r, Math.hypot(o.x0 + i - q.x, o.y0 + j - q.y) - q.r);
        if (r > best.r) best = { x: o.x0 + i, y: o.y0 + j, r };
      }
    }
    out.push(best);
  }
  return out;
}

/** Where there is room for something wide (`tall`: its height for its width), clear of the drawings round the rooms and of what lies there: its middle and half its width. */
export function* wideEmpty(o: World, edge: number, tall: number, taken: readonly { x: number; y: number; w: number; h: number }[]): Generator<void, { x: number; y: number; w: number } | null> {
  const CLEAR = 17;
  for (const w of [56, 50, 45, 40, 36, 32, 28, 24]) {
    const h = w * tall;
    let best = { x: 0, y: 0, w, free: 0 };
    for (let j = Math.ceil(edge + h); j < o.h - edge - h; j += 4) {
      if (j % 24 === 0) yield;
      for (let i = Math.ceil(edge + w); i < o.w - edge - w; i += 4) {
        const [x, y] = [o.x0 + i, o.y0 + j];
        if (taken.some((q) => Math.abs(q.x - x) < q.w + w + 3 && Math.abs(q.y - y) < q.h + h + 3)) continue;
        let free = 1e9;
        for (let v = -1; v <= 1 && free > CLEAR; v++) for (let u = -2; u <= 2; u++) free = Math.min(free, o.dist[Math.round(j + v * h) * o.w + Math.round(i + (u * w) / 2)]!);
        if (free > Math.max(CLEAR, best.free)) best = { x, y, w, free };
      }
    }
    if (best.free) return best;
  }
  return null;
}
