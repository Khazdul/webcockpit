// The rooms a character has been in, as they are kept (keeper.ts): 14 bytes a
// room, so that they are found again on another map file: MUME's own id where
// the map has it (one room in six), else a hash of the name and description,
// and the place to choose between those that read alike. Pure.

import { type MapData, nameDescHash } from '../../../src/map/model';

export const ROW = 14;

/** `rooms` of `map` as rows. */
export function rowsOf(map: MapData, rooms: readonly number[]): Uint8Array {
  const out = new Uint8Array(rooms.length * ROW);
  const v = new DataView(out.buffer);
  rooms.forEach((r, i) => {
    const at = i * ROW;
    v.setUint32(at, map.serverId[r]!, true);
    v.setUint32(at + 4, nameDescHash(map.names[r]!, map.descs[r]!), true);
    v.setInt16(at + 8, map.x[r]!, true);
    v.setInt16(at + 10, map.y[r]!, true);
    v.setInt16(at + 12, map.z[r]!, true);
  });
  return out;
}

/** The rooms of `map` that the rows are. Those it does not have are left out (and kept by who has the rows). */
export function roomsOf(map: MapData, rows: Uint8Array): Set<number> {
  const out = new Set<number>();
  const v = new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
  const lost: [number, number, number][] = [];
  let same = 0;
  let found = 0;
  for (let at = 0; at + ROW <= rows.byteLength; at += ROW) {
    const id = v.getUint32(at, true);
    const [x, y, z] = [v.getInt16(at + 8, true), v.getInt16(at + 10, true), v.getInt16(at + 12, true)];
    let r = id ? (map.byServerId.get(id) ?? -1) : -1;
    if (r < 0) {
      let best = Infinity;
      for (const q of map.byNameDesc.get(v.getUint32(at + 4, true)) ?? []) {
        // (Another id is another room, however alike.)
        if (id && map.serverId[q] && map.serverId[q] !== id) continue;
        const d = Math.abs(map.x[q]! - x) + Math.abs(map.y[q]! - y) + 50 * Math.abs(map.z[q]! - z);
        if (d < best) [best, r] = [d, q];
      }
    }
    if (r < 0) {
      lost.push([x, y, z]);
      continue;
    }
    found++;
    if (map.x[r] === x && map.y[r] === y && map.z[r] === z) same++;
    out.add(r);
  }
  // A room whose text was mended since is where it was, if nearly all the others are.
  if (lost.length && same > found * 0.9) {
    const at = new Map<string, number>();
    for (let r = 0; r < map.roomCount; r++) at.set(`${map.x[r]},${map.y[r]},${map.z[r]}`, r);
    for (const p of lost) {
      const r = at.get(p.join());
      if (r !== undefined) out.add(r);
    }
  }
  return out;
}

/** What of a recorded run says where the character was: the `Room.Info` and `Event.Moved` lines after `since` (µs), as text. Only searching: the map's thread reads them. */
export function movesIn(text: string, since = 0): string[] {
  const out: string[] = [];
  const MARK = '\x1bGMCP ';
  for (let at = text.indexOf(MARK); at >= 0; ) {
    const from = at + MARK.length;
    let end = text.indexOf('\n', from);
    if (end < 0) end = text.length;
    // (Its line is a time of 16 digits, a space and this: else it is something somebody wrote.)
    const line = at - 17;
    if (line >= 0 && (line === 0 || text[line - 1] === '\n') && /^(room\.info|event\.moved) /i.test(text.slice(from, from + 12)) && Number(text.slice(line, line + 16)) >= since) out.push(text.slice(from, end));
    at = text.indexOf(MARK, end);
  }
  return out;
}
