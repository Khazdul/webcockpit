import fs from 'node:fs';
import { beforeAll, expect, it } from 'vitest';
import { inflateZlib, readMm2 } from '../../src/map/mm2';
import type { MapData } from '../../src/map/model';
import { LAYOUT } from '../core/map3d/areas/bree-layout';
import { BREE_ROOMS } from '../core/map3d/areas/bree-rooms';
import { breeOf, measure, placesOf, worse } from '../tools/map3d/layout-bree.mjs';

let map: MapData;
let rooms: Map<number, number>;
beforeAll(async () => {
  map = await readMm2(new Uint8Array(fs.readFileSync('public/map/arda.mm2')), inflateZlib);
  rooms = breeOf(map);
}, 60_000);

it('knows every room of Bree, and moves each once', () => {
  expect(rooms.size).toBe(218);
  expect([...BREE_ROOMS.keys()].sort()).toEqual([...rooms.keys()].sort());
  const moved = LAYOUT.map(([e]) => e);
  expect(new Set(moved).size).toBe(moved.length);
  for (const [e, x, y] of LAYOUT) expect([x, y], `${e} does not move`).not.toEqual([map.x[rooms.get(e)!], map.y[rooms.get(e)!]]);
});

it('lies better than in the map file, and no exit lies worse', () => {
  const before = measure(map, rooms, placesOf(map, rooms));
  const after = measure(map, rooms, placesOf(map, rooms, LAYOUT));
  expect(before.sums).toMatchObject({ 'to the next cell': 384, elsewhere: 26, 'on the wrong side': 4, '8 cells or more': 4 });
  expect(after.shared).toEqual([]);
  expect(worse(before.exits, after.exits)).toEqual([]);
  expect(after.sums).toMatchObject({ 'to the next cell': 384, 'on the wrong side': 0, '8 cells or more': 0, '4 cells or more': 6 });
  // The two that still lie more to a side than ahead, there and back (notes/lab/key-bree.md).
  expect(after.exits.filter((x: { off: string }) => x.off).map((x: { key: string }) => x.key).sort()).toEqual(['117677 w 120172', '117712 n 117717', '117717 s 117712', '120172 e 117677']);
});
