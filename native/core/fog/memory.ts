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
  // Those there is no doubt of say how far the whole map was moved since: what most of them say.
  const moved = new Map<string, number>();
  const doubt: { x: number; y: number; z: number; alike: number[] }[] = [];
  let sure = 0;
  for (let at = 0; at + ROW <= rows.byteLength; at += ROW) {
    const id = v.getUint32(at, true);
    const [x, y, z] = [v.getInt16(at + 8, true), v.getInt16(at + 10, true), v.getInt16(at + 12, true)];
    const r = id ? map.byServerId.get(id) : undefined;
    // (Another id is another room, however alike.)
    const alike = r !== undefined ? [r] : (map.byNameDesc.get(v.getUint32(at + 4, true)) ?? []).filter((q) => !id || !map.serverId[q] || map.serverId[q] === id);
    if (alike.length !== 1) {
      doubt.push({ x, y, z, alike });
      continue;
    }
    const one = alike[0]!;
    out.add(one);
    sure++;
    const by = `${map.x[one]! - x},${map.y[one]! - y}`;
    moved.set(by, (moved.get(by) ?? 0) + 1);
  }
  if (!doubt.length) return out;
  const [by, n] = [...moved].reduce((a, b) => (b[1] > a[1] ? b : a), ['0,0', 0]);
  const [dx, dy] = by.split(',').map(Number) as [number, number];
  // A room whose text was mended since is where it was, if nearly all the others are.
  const places = new Map<string, number>();
  if (n > sure * 0.9 && doubt.some((d) => !d.alike.length)) for (let r = 0; r < map.roomCount; r++) places.set(`${map.x[r]},${map.y[r]},${map.z[r]}`, r);
  for (const d of doubt) {
    let r = places.get(`${d.x + dx},${d.y + dy},${d.z}`) ?? -1;
    let best = Infinity;
    for (const q of d.alike) {
      const far = Math.abs(map.x[q]! - d.x - dx) + Math.abs(map.y[q]! - d.y - dy) + 50 * Math.abs(map.z[q]! - d.z);
      if (far < best) [best, r] = [far, q];
    }
    if (r >= 0) out.add(r);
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
