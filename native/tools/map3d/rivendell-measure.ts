import type { MapData } from '../../../src/map/model';

export interface Way { from: number; to: number; /** 0..5: n s e w u d. */ d: number; /** Cells along x and y together. */ long: number; said: string }

/** How the ways within a place lie, with `layout` laid over the map file's own places. Rooms by the file's own number (`extId`). */
export function measure(map: MapData, rooms: readonly number[], layout: readonly (readonly [number, number, number])[]) {
  const index = new Map([...map.extId].map((e, i) => [e, i]));
  const at = new Map(rooms.map((r) => [r, [map.x[index.get(r)!]!, map.y[index.get(r)!]!] as [number, number]]));
  for (const [r, x, y] of layout) at.set(r, [x, y]);
  const taken = new Set<string>();
  const shared: number[] = [];
  for (const [r, [x, y]] of at) {
    const cell = `${x},${y},${map.z[index.get(r)!]}`;
    if (taken.has(cell)) shared.push(r);
    taken.add(cell);
  }
  const ways: Way[] = [];
  const wrong: Way[] = [];
  let [beside, elsewhere] = [0, 0];
  for (const r of rooms) {
    const i = index.get(r)!;
    for (let d = 0; d < 6; d++) {
      for (let k = map.outStart[i * 7 + d]!; k < map.outStart[i * 7 + d + 1]!; k++) {
        const to = map.extId[map.outTo[k]!]!;
        if (!at.has(to)) continue;
        const [a, b] = [at.get(r)!, at.get(to)!];
        const [x, y] = [b[0] - a[0], b[1] - a[1]];
        const way: Way = { from: r, to, d, long: Math.abs(x) + Math.abs(y), said: `${r} ${map.names[i]} ${'nsewud'[d]} ${to} ${map.names[map.outTo[k]!]}` };
        ways.push(way);
        if (d > 3) continue;
        const towards = [y, -y, x, -x][d]!;
        if (way.long === 1 && towards === 1) beside++;
        else elsewhere++;
        if (towards <= 0) wrong.push(way);
      }
    }
  }
  return { at, index, shared, ways, wrong, beside, elsewhere };
}
