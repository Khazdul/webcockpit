// A place with a map of its own (areas.ts) in a map file that is not the one its look was made from: which rooms are the
// ones it was made for, which have come since, and where those are to lie. A room that is changed, gone or new costs only
// itself; more than SHARE of them, and the place is not taken for the one that is known. Pure.

import { DIR_COUNT, type MapData, roomHash } from '../../../src/map/model';

/** So much of a place may be gone, and so much be new, for its own map to stand. */
export const SHARE = 0.25;

/** A room as it was: the file's number, nameDescHash of name and text, terrain, and its cell on the place's own map. */
export interface Was { number: number; hash: number; terrain: number; x: number; y: number; z: number }
const READ = new Map<string, readonly Was[]>();
/** The table of a place (areas/known.ts): `number.hash.terrain.x.y.z`, all in base 36, the number as so many more than the one before. */
export function readKnown(known: string): readonly Was[] {
  let all = READ.get(known);
  if (!all) {
    let number = 0;
    all = known.split(' ').filter(Boolean).map((one) => {
      const [n, hash, terrain, x, y, z] = one.split('.').map((v) => parseInt(v, 36)) as [number, number, number, number, number, number];
      return { number: (number += n), hash, terrain, x, y, z };
    });
    READ.set(known, all);
  }
  return all;
}
export const writeKnown = (all: readonly Was[]): string => {
  let number = 0;
  return [...all].sort((a, b) => a.number - b.number).map((q) => {
    const more = q.number - number;
    number = q.number;
    return [more, q.hash, q.terrain, q.x, q.y, q.z].map((v) => v.toString(36)).join('.');
  }).join(' ');
};

export interface Recognised {
  /** The rooms that it was made for, by room of the map at hand. */
  known: ReadonlyMap<number, Was>;
  /** Those that have come since. */
  fresh: readonly number[];
  /** Where each of both lies on the place's own map. */
  at: ReadonlyMap<number, readonly [x: number, y: number, z: number]>;
}

/** The rooms that a way leads to from `r`, and those with a way to it. (Not the ways of no direction: DIR_COUNT has one for them.) */
function* beside(map: MapData, r: number): Generator<number, void> {
  const s = r * DIR_COUNT;
  for (let k = map.outStart[s]!; k < map.outStart[s + 6]!; k++) yield map.outTo[k]!;
  for (let k = map.inStart[s]!; k < map.inStart[s + 6]!; k++) yield map.inFrom[k]!;
}

/** The rooms of `all` in this map; `may`: those that another place has not got. Null: too few of them. */
function find(map: MapData, all: readonly Was[], may: (r: number) => boolean): Map<number, Was> | null {
  const numbers = new Map(all.map((q) => [q.number, q]));
  const [same, changed, had] = [new Map<number, Was>(), new Map<number, Was>(), new Set<Was>()];
  for (let r = 0; r < map.roomCount; r++) {
    const q = numbers.get(map.extId[r]!);
    if (q && may(r)) (roomHash(map, r) === q.hash ? same : changed).set(r, q);
  }
  // (A file that numbers its rooms anew has these numbers on any rooms.)
  const out = same.size >= changed.size ? same : new Map<number, Was>();
  if (out === same) for (const [r, q] of changed) {
    // (And a number that is free may be given to a room far away.)
    for (const n of beside(map, r)) if (same.has(n) || changed.has(n)) {
      out.set(r, q);
      break;
    }
  }
  for (const q of out.values()) had.add(q);
  // Those that have another number now: by their text, where only one can be meant.
  const lost = new Map<number, Was[]>();
  for (const q of all) if (!had.has(q)) lost.set(q.hash, [...(lost.get(q.hash) ?? []), q]);
  for (const [hash, qs] of lost) {
    const rooms = (map.byNameDesc.get(hash) ?? []).filter((r) => !out.has(r) && may(r));
    if (qs.length === 1 && rooms.length === 1) out.set(rooms[0]!, qs[0]!);
  }
  return out.size >= all.length * (1 - SHARE) ? out : null;
}

/** What has come since: rooms that hang on known ones and are nobody else's. What is as large as may be new altogether is another part of the world that a new way leads to. */
function* come(map: MapData, known: ReadonlyMap<number, Was>, may: (r: number) => boolean, most: number): Generator<undefined, number[]> {
  const [seen, out] = [new Set<number>(), [] as number[]];
  for (const from of known.keys()) for (const first of beside(map, from)) {
    if (known.has(first) || seen.has(first) || !may(first)) continue;
    const all = [first];
    seen.add(first);
    for (let i = 0; i < all.length; i++) {
      if (i % 4096 === 4095) yield;
      for (const n of beside(map, all[i]!)) if (!seen.has(n) && !known.has(n) && may(n)) seen.add(n), all.push(n);
    }
    if (all.length <= most) out.push(...all);
  }
  return out;
}

const FAR = 6;
/** The free cell nearest to where a new room would lie if it lay as the file has it from one that is in place. */
function laid(map: MapData, known: ReadonlyMap<number, Was>, fresh: readonly number[]): Map<number, readonly [number, number, number]> {
  const at = new Map<number, readonly [number, number, number]>();
  const taken = new Set<string>();
  const put = (r: number, x: number, y: number, z: number): void => void (at.set(r, [x, y, z]), taken.add(`${x},${y},${z}`));
  for (const [r, q] of known) put(r, q.x, q.y, q.z);
  const wait = new Set(fresh);
  for (let more = true; more; ) {
    more = false;
    for (const r of wait) {
      let best: readonly [number, number, number] | null = null;
      let far = Infinity;
      for (const n of beside(map, r)) {
        const b = at.get(n);
        if (!b) continue;
        const [dx, dy, dz] = [map.x[r]! - map.x[n]!, map.y[r]! - map.y[n]!, map.z[r]! - map.z[n]!];
        const d = Math.abs(dx) + Math.abs(dy) + Math.abs(dz);
        if (d >= far) continue;
        // (Drawn far off in the file: here it comes near.)
        const k = Math.min(1, FAR / Math.max(1, Math.abs(dx), Math.abs(dy)));
        [best, far] = [[b[0] + Math.round(dx * k), b[1] + Math.round(dy * k), b[2] + dz], d];
      }
      if (!best) continue;
      const [x, y, z] = best;
      let cell: readonly [number, number] = [x, y];
      for (let q = 0, found = false; !found; q++) {
        let off = Infinity;
        for (let v = -q; v <= q; v++) for (let u = -q; u <= q; u += Math.abs(v) === q ? 1 : 2 * q || 1) {
          if (u * u + v * v < off && !taken.has(`${x + u},${y + v},${z}`)) [cell, off, found] = [[x + u, y + v], u * u + v * v, true];
        }
      }
      put(r, cell[0], cell[1], z);
      wait.delete(r);
      more = true;
    }
  }
  return at;
}

/** The place whose rooms `table` tells of, in `map`; null: it is not there, or no longer the same. `mine`: rooms that no other place has; `other`: of those, the ones that are the land's. */
export function* recognise(map: MapData, table: string, mine: (r: number) => boolean, other: (r: number) => boolean): Generator<undefined, Recognised | null> {
  const all = readKnown(table);
  const known = all.length ? find(map, all, mine) : null;
  yield;
  if (!known) return null;
  const fresh = yield* come(map, known, (r) => mine(r) && !other(r), all.length * SHARE);
  yield;
  return fresh.length > all.length * SHARE ? null : { known, fresh, at: laid(map, known, fresh) };
}
