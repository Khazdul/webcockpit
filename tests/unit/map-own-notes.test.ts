import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { MapData } from '../../src/map/model';
import { readMm2 } from '../../src/map/mm2';
import { OwnNotes, findRoom, ownRows, roomKey } from '../../src/map/own-notes';

const map: MapData = await readMm2(new Uint8Array(readFileSync(new URL('../../public/map/arda.mm2', import.meta.url))));
const here = map.names.indexOf('Sign of the Prancing Pony Inn');

it('keeps notes in a file, and finds their rooms in another map', () => {
  let file = '';
  const own = new OwnNotes(null, (t) => (file = t));
  own.set(here, roomKey(map, here, 77), { text: ' Two\n lines ', pin: 'danger' });
  own.set(3, roomKey(map, 3), {});
  own.remove(3);
  const back = new OwnNotes(file, () => {});
  expect(back.all()).toHaveLength(1);
  const [n] = back.all();
  expect(n).toMatchObject({ text: 'Two lines', pin: 'danger', server: map.serverId[here] || 77 });
  expect(findRoom(map, n!)).toBe(here);
  // Its id is not in the map: the name and the description find it, and of several alike the nearest.
  expect(findRoom(map, { ...n!, server: 0 })).toBe(here);
  expect(findRoom(map, { ...n!, server: 0, hash: 1 })).toBe(here);
  expect(findRoom(map, { ...n!, server: 0, hash: 1, x: n!.x + 500 })).toBe(null);
  back.placed([[n!.id, here]]);
  // The colour follows the kind until one is chosen.
  expect(back.set(here, roomKey(map, here), { pin: 'flag' }).color).toBe(0x57a6e8);
  back.set(here, roomKey(map, here), { color: 0xefe6d2 });
  expect(back.set(here, roomKey(map, here), { pin: 'star' }).color).toBe(0xefe6d2);
  expect(ownRows(back.in(here))[0]!.segs.map((s) => s.text).join('')).toBe('My note: Two lines');
  expect(ownRows({ text: '' })).toEqual([]);
});
it('does not lose a file it cannot read', () => {
  expect(new OwnNotes('{ broken', () => {}).spoilt).toBe('{ broken');
});
