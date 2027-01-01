// Water that the map speaks of and has no rooms for: the sea before a haven,
// and the stream under a bridge. Without it the quays of the Grey Havens lie
// in a wood, and a bridge spans a meadow. Pure.

import { DIR_COUNT, type MapData } from '../../../src/map/model';
import type { Slow } from './slow';
import { tells } from './told';

const [FIELD, SHALLOW, WATER, UNDERWATER] = [3, 7, 8, 10];
const wet = (t: number): boolean => t >= SHALLOW && t <= UNDERWATER;

/** A place at the sea, by its name; and it says so. (No sea of grass.) */
const COAST = /\b(quays?|piers?|jetty|docks?|harbou?r|lighthouse|gulf|bay|beach|shores?|wharf|ferry)\b/i;
const SALT = /\b(gulf|ocean|bay of|waves|sea(?! of)|salty?)\b/i;
/** What is built out over the water. */
const DECK = /\b(piers?|jetty|wharf|quays?)\b/i;
/** The sea goes so far out from where one is; then nobody knows, and it is the grey land's. (Farther out it lay in dark patches between the land and the mist.) */
const FAR = 4.6;
/** How far a haven is looked for. */
const REACH = 14;
/** What is no haven, but land that one sees the water from, holds the sea so much farther off. */
const LAND = 1.6;

export const BRIDGE = /bridge/i;
/** The room is beside the bridge, or below it; or it is no work of hands. */
export const NOT = /\b(under|beneath|below|near|nearing|before|behind|after|by|approaching|(north|south|east|west|end|path|trail|road|foot|top) (of|by|to|near)|overlook|natural|drawbridge)\b|bridgefields|crossing at|trail between|\binn\b/i;
const STREAM = /\b(streams?|brooks?|rivers?|creek|water|bruinen|greyflood|dike)\b/i;
const salt = tells('salt', (d, name) => COAST.test(name) && SALT.test(`${name} ${d}`));
const stream = tells('stream', (d, name) => BRIDGE.test(name) && STREAM.test(d));
/** A stream that has no rooms is seen so far to each side of its bridge. */
const LONG = 3;

/** `kind`: of every cell; those with no room that are water become so. `outside`: is that room under the sky? */
export function* waters(map: MapData, room: Int32Array, kind: Uint8Array, outside: (r: number) => boolean, x0: number, y0: number, w: number, h: number): Slow {
  const step = [w, -w, 1, -1] as const;
  /** A way out on that side, not one to somewhere quite else. */
  const goes = (r: number, d: number): boolean => {
    const to = room[(map.y[r]! - y0) * w + map.x[r]! - x0 + step[d]!] ?? -1;
    for (let k = map.outStart[r * DIR_COUNT + d]!; k < map.outStart[r * DIR_COUNT + d + 1]!; k++) if (map.outTo[k] === to) return true;
    return false;
  };
  const inner = (c: number): boolean => c >= 0 && c < w * h && c % w > 0 && c % w < w - 1;

  // ---- The sea: from the quays and the beaches out, as far as it is nearer to them than to other land.
  const near = new Float32Array(w * h).fill(Infinity);
  const sea = new Uint8Array(w * h);
  const coast = new Uint8Array(map.roomCount);
  for (let r = 0; r < map.roomCount; r++) {
    if (r % 2048 === 0) yield;
    if (map.z[r] !== 0) continue;
    if (outside(r) && COAST.test(map.names[r]!) && salt(map, r)) coast[r] = 1;
  }
  // (Only where some of it is seen: all the land's rooms within reach of a haven count.)
  const reach = new Uint8Array(w * h);
  for (let r = 0; r < map.roomCount; r++) {
    if (!coast[r]) continue;
    const [i, j] = [map.x[r]! - x0, map.y[r]! - y0];
    for (let v = Math.max(0, j - REACH); v <= Math.min(h - 1, j + REACH); v++) reach.fill(1, v * w + Math.max(0, i - REACH), v * w + Math.min(w, i + REACH + 1));
  }
  yield;
  const at: number[][] = [];
  const put = (c: number, d: number, of: number): void => {
    if (d >= near[c]!) return;
    near[c] = d;
    sea[c] = of;
    (at[Math.round(d * 5)] ??= []).push(c);
  };
  for (let c = 0; c < w * h; c++) {
    if (!reach[c] || room[c]! < 0) continue;
    const r = room[c]!;
    put(c, coast[r] ? 0 : LAND, coast[r]!);
  }
  for (let k = 0; k < at.length; k++) for (const c of at[k] ?? []) {
    if (Math.round(near[c]! * 5) !== k || near[c]! > FAR || !inner(c)) continue;
    const r = room[c]!;
    for (let d = 0; d < 4; d++) {
      const q = c + step[d]!;
      if (room[q]! >= 0 || !reach[q]) continue;
      // (No sea where a way goes on.)
      put(q, near[c]! + 1, r >= 0 && goes(r, d) ? 0 : sea[c]!);
    }
    for (const s of [w + 1, w - 1, 1 - w, -1 - w]) { const q = c + s; if (room[q]! < 0 && reach[q]) put(q, near[c]! + 1.4, sea[c]!); }
  }
  yield;
  const edge: number[] = [];
  for (let c = 0; c < w * h; c++) if (sea[c] && room[c]! < 0 && near[c]! <= FAR) edge.push(c);
  // (Its outer shore bends softly: what sticks out alone goes, what is cut in fills.)
  for (let go = 0; go < 2; go++) {
    const is = new Set(edge);
    const round = (c: number): number => { let n = 0; for (const v of [-w, 0, w]) for (let i = -1; i < 2; i++) if ((v || i) && (is.has(c + v + i) || (room[c + v + i] ?? -1) >= 0)) n++; return n; };
    const out = edge.filter((c) => near[c]! <= FAR - 1.5 || round(c) >= 4);
    for (const c of edge) for (const s of step) { const q = c + s; if (inner(q) && room[q]! < 0 && sea[q] && !is.has(q) && round(q) >= 6) is.add(q), out.push(q); }
    edge.splice(0, edge.length, ...out);
  }
  // A room of land is seen to be land: of what lies round it no more than five of eight are water, or its shore is worn off till it looks like water
  // to swim in. What has most land about it goes first. (A pier stands on its poles, a quay on its stones.)
  const drop = new Set<number>();
  const poured = new Set(edge);
  const eight = [w, -w, 1, -1, w + 1, w - 1, 1 - w, -1 - w];
  const blue = (q: number): boolean => (poured.has(q) && !drop.has(q)) || wet(kind[q] ?? 0);
  for (let r = 0; r < map.roomCount; r++) {
    if (map.z[r] !== 0 || !outside(r) || wet(map.terrain[r]!) || DECK.test(map.names[r]!)) continue;
    const c = (map.y[r]! - y0) * w + map.x[r]! - x0;
    if (room[c] !== r) continue;
    const by = eight.map((s) => c + s);
    let n = by.filter(blue).length;
    for (const q of by.filter((q) => poured.has(q) && !drop.has(q)).map((q) => [q, eight.filter((s) => !blue(q + s)).length] as const).sort((x, y) => y[1] - x[1])) if (n > 5) drop.add(q[0]), n--;
  }
  edge.splice(0, edge.length, ...edge.filter((c) => !drop.has(c)));
  // (No puddles: what is water has water beside it.)
  for (const c of edge) kind[c] = WATER;
  for (let go = 0; go < 2; go++) for (const c of edge) {
    if (step.filter((s) => wet(kind[c + s] ?? 0)).length >= 2) continue;
    const like = step.map((s) => c + s).find((q) => room[q] === -1 && !wet(kind[q]!));
    kind[c] = like === undefined ? FIELD : kind[like]!;
  }

  // ---- Streams under bridges.
  for (let r = 0; r < map.roomCount; r++) {
    if (map.z[r] !== 0 || !outside(r) || wet(map.terrain[r]!)) continue;
    const name = map.names[r]!;
    if (!BRIDGE.test(name) || NOT.test(name) || !stream(map, r)) continue;
    const c = (map.y[r]! - y0) * w + map.x[r]! - x0;
    const [ns, ew] = [goes(r, 0) && goes(r, 1), goes(r, 2) && goes(r, 3)];
    if (ns === ew) continue;
    for (const d of ns ? [2, 3] : [0, 1]) for (let i = 1; i <= LONG; i++) {
      const q = c + step[d]! * i;
      if (room[q] !== -1) break;
      kind[q] = i === 1 ? WATER : SHALLOW;
    }
  }
}
