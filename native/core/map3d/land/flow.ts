// How water goes: which way and how fast, where it is white, where it stands
// still, how far it is to its shore, and where it falls. Pure.

import { DIR_COUNT, EXIT_FLAG } from '../../../../src/map/model';
import { placeOf } from '../areas';
import type { Slow } from '../slow';
import { BUILDING, NEXT, OUTSIDE, SIDE, T, type World, isWet } from '../world';

const DX = [0, 0, 1, -1] as const;
const DY = [1, -1, 0, 0] as const;
/** Water that stands. (Nothing with a stream's name.) */
const STILL = /\b(lake|pools?|pond|mere|mirrormere|tarn|basin|spring|swamps?|swampy|marsh(es|y)?|mire|bog|boggy|morass|sedges|reeds|lagoon|well)\b/i;
const RUNS = /\b(river|stream|brook|creek|rapids|cascades?|waterfall|falls|anduin|torrent|rivulet|gulf|sea)\b/i;
const WHITE = /\b(rapids|cascades?|cataracts?|white ?waters?|rushing|raging|torrent|turbulent)\b/i;
/** In it at noon one sees the stars. */
const MIRROR = /\bmirrormere\b/i;
const FALL = /\b(waterfall|falls|cascades?|cataracts?)\b/i;
/** One stands under it, or over it; or it is only seen from there. */
const UNDER = /\b(bottom|base|below|beneath|under|pool|lake)\b/i;
const GREAT = /\b(roaring|massive|great) .*fall/i;
const ABOVE = /\b(above|atop|top|nearing)\b/i;

export interface Flow {
  /** By cell: the way it runs (0..255 each, 128: none), how white it is, how still (255: a mirror). */
  data: Uint8Array;
  /** How far from the shore, 0..255 for 0 to 4 rooms. */
  deep: Uint8Array;
}
/** Which way it runs out of a room, by the map: a bit a side. */
const outOf = (o: World, r: number): number => {
  let is = 0;
  for (let d = 0; d < 4; d++) if (o.map.exitFlags[r * DIR_COUNT + d]! & EXIT_FLAG.FLOW) is |= 1 << d;
  return is;
};

export function* flowOf(o: World): Slow<Flow> {
  const { map, w } = o;
  const place = placeOf(map);
  const n = w * o.h;
  const step = [w, -w, 1, -1] as const;
  const wet = (c: number): boolean => c >= 0 && c < n && isWet(o.kind[c]!);
  const flow = new Float32Array(n * 2);
  const white = new Float32Array(n);
  const still = new Float32Array(n);
  const said = new Uint8Array(n);
  for (let c = 0; c < n; c++) {
    if (c % 4096 === 0) yield;
    const r = o.room[c]!;
    const own = r < 0 && wet(c) ? place?.stream?.(o, o.x0 + (c % w), o.y0 + Math.floor(c / w)) : null;
    if (own) [flow[c * 2], flow[c * 2 + 1], white[c]] = own;
    if (!wet(c) || r < 0) continue;
    const name = map.names[r]!;
    const out = outOf(o, r);
    for (let d = 0; d < 4; d++) if (out >> d & 1) { flow[c * 2]! += DX[d]!; flow[c * 2 + 1]! += DY[d]!; said[c] = 1; }
    white[c] = o.kind[c] === T.RAPIDS ? 1 : WHITE.test(name) ? 0.7 : 0;
    still[c] = MIRROR.test(name) ? 1 : !out && !white[c] && STILL.test(name) && !RUNS.test(name) ? 0.8 : 0;
  }
  // A stream of which the map says nothing runs from its one end to the other, the more southern.
  const seen = new Int32Array(n).fill(-1);
  const walk = (from: number, mark: number): number[] => {
    const all = [from];
    seen[from] = mark;
    for (let i = 0; i < all.length; i++) for (const s of step) { const q = all[i]! + s; if (wet(q) && o.room[q]! >= 0 && seen[q] !== mark) { seen[q] = mark; all.push(q); } }
    return all;
  };
  for (let c = 0, mark = 0; c < n; c++) {
    if (c % 4096 === 0) yield;
    if (seen[c] !== -1 || !wet(c) || o.room[c]! < 0) continue;
    const one = walk(c, mark++).at(-1)!;
    const all = walk(one, mark++);
    const other = all.at(-1)!;
    if (all.length < 3 || all.some((q) => said[q])) continue;
    const down = Math.floor(one / w) <= Math.floor(other / w) ? all : walk(other, mark++);
    const at = new Map(down.map((q, i) => [q, i]));
    for (const q of down) for (let d = 0; d < 4; d++) {
      const to = at.get(q + step[d]!);
      if (to !== undefined && to < at.get(q)!) { flow[q * 2]! += DX[d]! * 0.6; flow[q * 2 + 1]! += DY[d]! * 0.6; break; }
    }
  }
  // It goes on where the map does not say how, and bends softly.
  for (let s = 0; s < 6; s++) {
    yield;
    for (let c = w; c < n - w; c++) {
      if (c % 65536 === 0) yield;
      if (!wet(c) || (flow[c * 2] !== 0 || flow[c * 2 + 1] !== 0) && s < 5) continue;
      for (const k of [0, 1]) flow[c * 2 + k] = 0.5 * flow[c * 2 + k]! + 0.24 * (flow[(c - 1) * 2 + k]! + flow[(c + 1) * 2 + k]! + flow[(c - w) * 2 + k]! + flow[(c + w) * 2 + k]!);
    }
  }
  const dist = new Float32Array(n);
  const data = new Uint8Array(n * 4);
  const deep = new Uint8Array(n);
  let edge: number[] = [];
  for (let c = w; c < n - w; c++) if (wet(c)) { if (step.some((s) => !wet(c + s))) { dist[c] = 1; edge.push(c); } }
  for (let k = 2; k < 6 && edge.length; k++) {
    const next: number[] = [];
    for (const c of edge) for (const s of step) if (wet(c + s) && !dist[c + s]) { dist[c + s] = k; next.push(c + s); }
    edge = next;
  }
  yield;
  for (let c = 0; c < n; c++) {
    if (c % 32768 === 0) yield;
    const [x, y] = [flow[c * 2]!, flow[c * 2 + 1]!];
    const l = Math.max(1, Math.hypot(x, y));
    let [foam, calm] = [white[c]!, still[c]!];
    if (c > w && c < n - w) {
      // (White water dies away over the room beside, and a lake's shore cells are as still as it is.)
      const by = (of: Float32Array): number => Math.max(...step.map((s) => of[c + s]!));
      if (wet(c)) { foam = Math.max(foam * 0.85, 0.32 * by(white)); if (!calm && Math.hypot(x, y) < 0.2) calm = 0.6 * by(still); }
      else calm = by(still);
    }
    data[c * 4] = 128 + (x / l) * 127;
    data[c * 4 + 1] = 128 + (y / l) * 127;
    data[c * 4 + 2] = foam * 255;
    data[c * 4 + 3] = calm * 255;
    deep[c] = Math.min(255, Math.max(0, dist[c]! - 0.5) * 64);
  }
  return { data, deep };
}

/** The water at a fall's foot, for the ground's shader: which cell (-1: no water there), and in the bits where a field has its crop (lay.ts) 4, which way it falls, and 8 for a high one. */
export function footOf(o: World, f: Fall): readonly (readonly [cell: number, bits: number])[] {
  const all: [number, number][] = [];
  for (let i = -f.wide[0]; i <= f.wide[1]; i++) {
    const [x, y] = [Math.floor(f.x + DX[f.way]! * 0.5 + (f.way < 2 ? i : 0)) - o.x0, Math.floor(f.y + DY[f.way]! * 0.5 + (f.way < 2 ? 0 : i)) - o.y0];
    const c = y * o.w + x;
    if (x >= 0 && x < o.w && isWet(o.kind[c] ?? 0)) all.push([c, 4 | f.way | (f.high ? 8 : 0)]);
  }
  return all;
}

/** A room that is the fall itself, which the map has as one under a roof: water, no house. */
export const plunges = (o: World, r: number): boolean => o.map.z[r] === 0 && o.inside[r] === BUILDING && /^(the |a )?(roaring )?waterfall$/i.test(o.map.names[r]!);

/** A waterfall: where, which way it falls (0 N, 1 S, 2 E, 3 W), and whether from a cliff rather than over a sill in the stream. */
/** `wide`: a low one's rooms to its left and right as one looks along x or y, from bank to bank. */
export interface Fall { room: number; x: number; y: number; way: number; high: boolean; wide: readonly [number, number]; own?: boolean }
export function fallsOf(o: World): Fall[] {
  const { map } = o;
  const all: Fall[] = [];
  const taken = new Set<number>();
  const cell = (r: number): number => (map.y[r]! - o.y0) * o.w + map.x[r]! - o.x0;
  const step = [o.w, -o.w, 1, -1] as const;
  for (let r = 0; r < map.roomCount; r++) {
    const name = map.names[r]!;
    if (map.z[r] !== 0 || !FALL.test(name) || o.inside[r] !== OUTSIDE || !isWet(map.terrain[r]!)) continue;
    const c = cell(r);
    const by = (d: number): number => o.room[c + step[d]!] ?? -1;
    const wet = [0, 1, 2, 3].filter((d) => by(d) >= 0 && isWet(map.terrain[by(d)]!) && o.inside[by(d)] === OUTSIDE);
    const out = outOf(o, r);
    let down = [0, 1, 2, 3].find((d) => out >> d & 1 && wet.includes(d)) ?? -1;
    let up = wet.find((d) => outOf(o, by(d)) >> (d ^ 1) & 1) ?? -1;
    // (Water comes from over the other side, else from the rock.)
    if (down < 0) down = wet.find((d) => d !== up && !FALL.test(map.names[by(d)]!)) ?? wet.find((d) => d !== up) ?? -1;
    if (up < 0) up = down >= 0 ? (wet.includes(down ^ 1) ? down ^ 1 : wet.find((d) => d !== down) ?? down ^ 1) : [0, 3, 2, 1].find((d) => !(o.side[r * 4 + d]! & NEXT) || (o.side[r * 4 + d]! & 7) === SIDE.WALL) ?? 0;
    // (Over it: it lies where the room beside is called so, else where the water goes.)
    const named = [0, 1, 2, 3].find((d) => by(d) >= 0 && FALL.test(map.names[by(d)]!));
    const at = ABOVE.test(name) && !UNDER.test(name) ? named ?? (down >= 0 ? down : up ^ 1) : up;
    const way = at === up ? up ^ 1 : at;
    // One fall for the room over it and the room under it.
    const [here, there] = [c, c + step[at]!];
    if (taken.has(here) || taken.has(there)) continue;
    taken.add(here).add(there);
    const over = at === up ? there : here;
    const high = !isWet(o.kind[over]!) || GREAT.test(name) || (o.room[there]! >= 0 && GREAT.test(map.names[o.room[there]!]!));
    // (A low one goes over the whole river, as far as it is water on both sides.)
    const side = at < 2 ? 1 : o.w;
    const wide = [-1, 1].map((s) => {
      let n = 0;
      while (!high && n < 5) { const [p, q] = [here + s * side * (n + 1), there + s * side * (n + 1)]; if (!isWet(o.kind[p] ?? 0) || !isWet(o.kind[q] ?? 0)) break; taken.add(p).add(q); n++; }
      return n;
    });
    all.push({ wide: [wide[0]!, wide[1]!], room: r, x: map.x[r]! + 0.5 + DX[at]! * 0.5, y: map.y[r]! + 0.5 + DY[at]! * 0.5, way, high });
  }
  return [...(placeOf(map)?.falls?.(o, all) ?? all)];
}
