import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { MapData } from '../../src/map/model';
import { readMm2 } from '../../src/map/mm2';
import { findRoom, ownRows, roomKey } from '../../src/map/own-notes';

const map: MapData = await readMm2(new Uint8Array(readFileSync(new URL('../../public/map/arda.mm2', import.meta.url))));
const here = map.names.indexOf('Sign of the Prancing Pony Inn');

it('finds the room of a note again, also in another map', () => {
  const n = roomKey(map, here, 77);
  expect(n.server).toBe(map.serverId[here] || 77);
  expect(findRoom(map, n)).toBe(here);
  // Its id is not in the map: the name and the description find it, and of several alike the nearest.
  expect(findRoom(map, { ...n, server: 0 })).toBe(here);
  expect(findRoom(map, { ...n, server: 0, hash: 1 })).toBe(here);
  expect(findRoom(map, { ...n, server: 0, hash: 1, x: n.x + 500 })).toBe(null);
});
it('is one row in the game\'s text, and none without words', () => {
  expect(ownRows({ text: 'Two lines' })[0]!.segs.map((s) => s.text).join('')).toBe('My note: Two lines');
  expect(ownRows({ text: '' })).toEqual([]);
});
