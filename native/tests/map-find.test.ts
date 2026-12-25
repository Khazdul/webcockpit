import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { DIR_COUNT, type MapData } from '../../src/map/model';
import { readMm2 } from '../../src/map/mm2';
import { farWord, findRooms, placeOf, stepOf, wayFrom, wayTo } from '../core/map-find';
import { ribbon, threadOf } from '../core/map-over';
import { type OwnNote, OwnNotes, findRoom, ownRows, roomKey } from '../core/own-notes';
import { type FinderEnv, MapFinder } from '../core/views/map-finder';
import { stepWords } from '../core/ui/map-card';

const map: MapData = await readMm2(new Uint8Array(readFileSync(new URL('../../public/map/arda.mm2', import.meta.url))));
const here = map.names.indexOf('Sign of the Prancing Pony Inn');
const none = new Map<number, OwnNote>();
const find = (text: string, more: object = {}, own = none) => findRooms(map, { text, ...more }, here, own);

it('finds names, notes, doors, contents and flags at once, the nearest first', () => {
  expect(find('smith').hits.slice(0, 2).map((h) => h.name)).toEqual(['Armour Shop', 'Weapon Shop']);
  expect(find('trapdoor').hits[0]!.why).toMatchObject({ k: 'door' });
  const steps = find('trapdoor').hits.filter((h) => h.why?.k === 'door').map((h) => h.steps ?? Infinity);
  expect(steps).toEqual([...steps].sort((a, b) => a - b));
  // Every word, each in any of them.
  expect(find('bree inn').hits.map((h) => h.name)).toContain('Sign of the Prancing Pony Inn');
  expect(find('xyzzy')).toMatchObject({ hits: [], total: 0 });
  expect(find(' ')).toMatchObject({ hits: [], total: 0 });
});
it('finds the rooms where a herb grows, not every passage', () => {
  const f = find('sage');
  // (Seventeen steps nearer there is a "Stone Passage".)
  expect(f.hits.slice(0, 10).every((h) => h.why?.k === 'note' && h.why.text === 'Herb: sage')).toBe(true);
  expect(f.hits[0]!.why!.at).toEqual([6, 10]);
  expect(f.hits.some((h) => /passage/i.test(h.name) && !h.why)).toBe(false);
  expect(f.by).toMatchObject({ all: f.total, note: 27, name: 2 });
  // Every one of them is given for the map, those of descriptions last and weaker.
  expect(f.rooms).toHaveLength(f.total);
  expect(f.weak).toBeLessThan(f.total);
  expect(f.rooms.slice(f.weak).every((r) => /sage/i.test(map.descs[r]!))).toBe(true);
  // The middle of a word is found when no word begins so.
  expect(find('rancing').hits[0]!.name).toBe('Sign of the Prancing Pony Inn');
});
it('looks in one place when that is asked for', () => {
  const all = find('sage').by!;
  for (const scope of ['name', 'note', 'herb', 'text'] as const) expect(find('sage', { scope }).total).toBe(all[scope]);
  expect(find('sage', { scope: 'name' }).hits.every((h) => /sage/i.test(h.name))).toBe(true);
  expect(find('sage', { scope: 'text' }).hits.every((h) => h.why?.k === 'desc' || h.why?.k === 'contents')).toBe(true);
  expect(find('', { scope: 'herb' }).total).toBeGreaterThan(900);
  expect(find('', { scope: 'name' }).total).toBe(0);
  expect(placeOf('note:sage')).toEqual({ scope: 'note', text: 'sage' });
  expect(placeOf('Herbs: ')).toEqual({ scope: 'herb', text: '' });
  expect(placeOf('sage')).toBe(null);
  expect(placeOf('to:sage')).toBe(null);
});
it("looks at doors and the map's flags when that is written", () => {
  const doors = find('exit:trapdoor');
  expect(doors.total).toBeGreaterThan(5);
  expect(doors.hits.every((h) => h.why?.k === 'door' && /trapdoor/i.test(h.why.text))).toBe(true);
  expect(find('door:trapdoor').total).toBe(doors.total);
  expect(find('flag:climb').hits[0]!.why).toMatchObject({ k: 'flag', text: expect.stringMatching(/^climb, /) });
  // Not the rooms one cannot ride in; both words when there are two; none without a word.
  expect(find('flag:ride').total + find('flag:noride').total).toBeLessThanOrEqual(map.roomCount);
  expect(find('flag:climb hidden').total).toBeLessThan(find('flag:climb').total);
  expect(find('flag:')).toMatchObject({ total: 0 });
  expect(find('flag:shop').hits[0]!.why?.k).toBe('flag');
});
it('has the descriptions last', () => {
  expect(find('magnificent scenery overwhelms').hits[0]!.why?.k).toBe('desc');
});
it('takes a quick choice with or without words', () => {
  const inn = find('', { pick: 'inn' });
  expect(inn.hits[0]).toMatchObject({ name: 'Lodging Foyer', steps: 2 });
  expect(find('river', { pick: 'inn' }).total).toBeLessThan(inn.total);
});
it("finds the player's own notes, and says that they are", () => {
  const n: OwnNote = { id: 1, text: 'Grim ale', pin: 'star', color: 1, ...roomKey(map, here) };
  const own = new Map([[here, n]]);
  expect(find('grim', {}, own).hits[0]).toMatchObject({ room: here, why: { k: 'own', text: 'Grim ale' } });
  expect(find('', { scope: 'note' }, own).total).toBe(1);
  expect(find('grim', { scope: 'note' }, own).hits[0]!.why).toEqual({ k: 'own', text: 'Grim ale', at: [0, 4] });
  expect(find('sage', { scope: 'herb' }, new Map([[here, { ...n, text: 'Herb: sage' }]])).hits[0]!.room).toBe(here);
});
it('works without a place to stand', () => {
  const f = findRooms(map, { text: 'prancing' }, null, none);
  expect(f.total).toBeGreaterThan(0);
  expect(f.hits[0]).toMatchObject({ steps: null });
});

it('gives a way whose every step is an exit, and follows it', () => {
  const shop = find('weapon shop').hits[0]!;
  const way = wayTo(map, here, shop.room)!;
  expect(way.dirs).toBe('5s w');
  expect(way.rooms).toHaveLength(way.steps.length + 1);
  way.rooms.slice(1).forEach((r, i) => expect(stepOf(map, way.rooms[i]!, r)?.dir).toBe(way.steps[i]!.dir));
  expect(wayFrom(map, way, here)).toBe(way);
  expect(wayFrom(map, way, way.rooms[2]!)!.dirs).toBe('3s w');
  // Beside it: a new one from there.
  const off = [...Array(DIR_COUNT).keys()].flatMap((d) => Array.from(map.outTo.slice(map.outStart[way.rooms[2]! * DIR_COUNT + d]!, map.outStart[way.rooms[2]! * DIR_COUNT + d + 1]!))).find((r) => !way.rooms.includes(r))!;
  const again = wayFrom(map, way, off)!;
  expect([again.rooms[0], again.to]).toEqual([off, shop.room]);
  expect(wayFrom(map, way, shop.room)!.steps).toEqual([]);
});
it('tells the next step', () => {
  expect(stepWords([{ dir: 1 }, { dir: 1 }, { dir: 3 }])).toEqual({ main: 'South 2 times', on: '', then: 'then west' });
  expect(stepWords([{ dir: 5, door: 'trapdoor', hidden: true }, { dir: 0 }, { dir: 0 }])).toEqual({ main: 'Down', on: 'hidden door: trapdoor', then: 'then 2 north' });
  // A door in a run is a step of its own.
  expect(stepWords([{ dir: 0 }, { dir: 0, door: '' }]).then).toBe('then north');
  expect(stepWords([{ dir: 2 }]).then).toBe('then you are there');
});
it('draws a line through the rooms, its corners rounded', () => {
  const line = threadOf([[0, 0, 0], [0, 1, 0], [1, 1, 0], [9, 1, 0]]);
  expect(line[0]!.p).toEqual([0, 0, 0]);
  expect(line.at(-1)).toEqual({ p: [9, 1, 0], s: 10 });
  expect(line.some((q) => q.p[0] === 0 && q.p[1] === 1)).toBe(false);
  const v = ribbon(line);
  expect(v).toHaveLength((line.length - 1) * 6 * 8);
  expect(v.every(Number.isFinite)).toBe(true);
  // Straight up: no length on the map, and no holes in the numbers.
  expect(ribbon(threadOf([[0, 0, 0], [0, 0, 1], [0, 1, 1]])).every(Number.isFinite)).toBe(true);
});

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

it('a command in the search field is run, not looked for', () => {
  const run = vi.fn();
  const finder = new MapFinder({ show: () => true, glance: () => {}, own: { all: () => [] }, say: () => {}, changed: () => {}, hush: () => {}, tip: () => {}, wake: () => {}, pins: () => true, focus: () => {}, run } as unknown as FinderEnv);
  finder.start('inn');
  finder.onField(0, { type: 'change', text: '#panes' });
  finder.onField(0, { type: 'submit', text: '#panes' });
  expect(run).toHaveBeenCalledExactlyOnceWith('#panes');
  expect(finder.keepsFocus).toBe(false);
});

const finding = () => {
  const said: Record<string, unknown>[] = [];
  const focus = vi.fn();
  const f = new MapFinder({ show: () => true, glance: () => {}, own: { all: () => [], in: () => undefined }, say: (m: never) => said.push(m), changed: () => {}, hush: () => {}, tip: () => {}, wake: () => {}, pins: () => true, button: () => true, focus, run: () => {} } as unknown as FinderEnv);
  const answer = (): void => {
    const q = said.findLast((m) => m.t === 'seek') as unknown as { n: number; query: { text: string } };
    f.take({ t: 'sought', n: q.n, ...find(q.query.text) });
  };
  const key = (k: string): void => f.onField(1, k === 'Enter' ? { type: 'submit', text: '' } : { type: 'key', key: k });
  const told = (t: string) => said.filter((m) => m.t === t);
  return { f, focus, answer, key, told, first: find('sage').hits[0]!, second: find('sage').hits[1]! };
};
it('a result is chosen first; Enter again shows the way to it', () => {
  const { f, key, answer, told, first, focus } = finding();
  f.start('sage');
  answer();
  key('Enter');
  expect(told('way')).toEqual([]);
  expect(told('spot').at(-1)).toMatchObject({ room: first.room });
  expect(f.searching).toBe(true);
  key('Enter');
  expect(told('way')).toMatchObject([{ to: first.room }]);
  expect(f.searching).toBe(false);
  expect(focus).toHaveBeenLastCalledWith(null);
  // Nothing was marked by that.
  expect(f.marked).toBe(false);
  expect(told('marks')).toEqual([]);
});
it('going through what was found moves nothing; Alt+Enter brings the map there', () => {
  const { f, key, answer, told, first, second } = finding();
  f.start('sage');
  answer();
  const from = told('spot').length;
  key('ArrowDown');
  key('ArrowDown');
  expect(told('spot').slice(from)).toEqual([{ t: 'spot', room: first.room, still: true }, { t: 'spot', room: second.room, still: true }]);
  key('Alt+Enter');
  expect(told('spot').at(-1)).toMatchObject({ room: second.room, near: true });
  key('Alt+Enter'); // (The hand has moved it since.)
  expect(told('spot').length).toBe(from + 4);
  expect(f.searching).toBe(true);
  expect(told('way')).toEqual([]);
  // Enter chooses that one still, and then shows the way.
  key('Enter');
  key('Enter');
  expect(told('way')).toMatchObject([{ to: second.room }]);
});
it('Alt+Enter before the answer is there waits for it', () => {
  const { f, key, answer, told, first } = finding();
  f.start('sage');
  key('Alt+Enter');
  expect(f.hurried).toBe(true);
  answer();
  expect(told('spot').at(-1)).toMatchObject({ room: first.room, near: true });
});
it('Enter twice before the answer is there does the same', () => {
  const { f, key, answer, told, first } = finding();
  f.start('sage');
  key('Enter');
  key('Enter');
  expect(told('way')).toEqual([]);
  answer();
  expect(told('way')).toMatchObject([{ to: first.room }]);
});
it('marks as many rooms as one likes, and nothing when the search is only closed', () => {
  const { f, key, answer, told, first, second } = finding();
  const rooms = () => told('marks').at(-1)?.rooms as number[];
  f.start('sage');
  answer();
  f.toggle();
  expect([f.marked, told('marks').length]).toEqual([false, 0]);
  f.start('sage');
  answer();
  key('Shift+Enter');
  key('ArrowDown');
  key('ArrowDown');
  key('Shift+Enter');
  expect(rooms()).toEqual([first.room, second.room]);
  expect([f.marked, f.searching, told('way').length]).toEqual([true, true, 0]);
  key('Shift+Enter');
  expect(rooms()).toEqual([first.room]);
  // All of another search beside it, and away again: the first one is still there.
  f.start('smith');
  answer();
  key('Ctrl+Enter');
  expect(rooms()).toHaveLength(1 + find('smith').total);
  key('Ctrl+Enter');
  expect(rooms()).toEqual([first.room]);
  f.toggle();
  expect(f.marked).toBe(true);
  f.unmark();
  expect(f.marked).toBe(false);
  expect(rooms()).toEqual([]);
});
it('one letter marks nothing', () => {
  const { f, key, answer, told } = finding();
  f.start('s');
  answer();
  key('Ctrl+Enter');
  expect(told('marks')).toEqual([]);
});
it('a quick choice written out has its rooms first, then all others with the word', () => {
  const inns = find('', { pick: 'inn' });
  const f = find('inn');
  expect(f.hits.slice(0, 20)).toMatchObject(inns.hits.slice(0, 20).map((h) => ({ room: h.room })));
  expect(new Set(f.rooms).size).toBe(f.rooms.length);
  expect(f.rooms.slice(0, inns.total)).toEqual(inns.rooms);
  expect(f.total).toBeGreaterThan(inns.total);
  expect(f.by!.all).toBe(f.total);
});
it('Enter twice at the room one stands in gives the game its line back', () => {
  const { f, key, answer, told, focus } = finding();
  f.start('prancing pony');
  answer();
  key('Enter');
  expect(f.searching).toBe(true);
  key('Enter');
  expect([f.searching, told('way').length]).toEqual([false, 0]);
  expect(focus).toHaveBeenLastCalledWith(null);
});
it('has the keys wait for a note\'s card, but not for ever, and not for a note that is written already', () => {
  const said: { t: string; n?: number }[] = [];
  const focus = vi.fn();
  const own = { in: () => undefined, set: vi.fn() };
  const f = new MapFinder({ show: () => true, say: (m: { t: string }) => said.push(m), focus, hush: () => {}, changed: () => {}, sys: () => {}, own } as unknown as FinderEnv);
  const answer = (): void => f.take({ t: 'about', n: said.at(-1)!.n!, about: { room: 5, key: 'k', name: 'A Room' } } as never);
  f.command('note');
  expect(f.hurried).toBe(true);
  answer();
  expect([f.hurried, f.listOpen]).toEqual([false, true]);
  expect(focus).toHaveBeenCalledTimes(1);
  f.closeList();
  f.command('note trolls');
  expect(f.hurried).toBe(false);
  answer();
  expect(own.set).toHaveBeenCalled();
  f.command('note');
  f.giveUp();
  expect([f.hurried, f.wanted]).toEqual([false, false]);
  answer();
  expect(f.listOpen).toBe(false);
  expect(focus.mock.calls.slice(1)).toEqual([[null]]);
});
it('a search the map does not answer in time goes, and a late answer does nothing', () => {
  const said: { t: string; n?: number }[] = [];
  const [focus, sys] = [vi.fn(), vi.fn()];
  const f = new MapFinder({ show: () => true, say: (m: { t: string }) => said.push(m), focus, hush: () => {}, changed: () => {}, tip: () => {}, sys } as unknown as FinderEnv);
  f.command('inn');
  const { n } = said.findLast((m) => m.t === 'seek')!;
  f.giveUp();
  expect(f.searching).toBe(true); // (nothing was pressed: nobody waits)
  f.onField(0, { type: 'submit', text: 'inn' } as never);
  expect(f.hurried).toBe(true);
  f.giveUp();
  expect([f.hurried, f.searching]).toEqual([false, false]);
  expect(focus).toHaveBeenLastCalledWith(null);
  expect(sys).toHaveBeenCalledTimes(1);
  const before = said.length;
  f.take({ t: 'sought', n, hits: [], total: 0, rooms: [], here: null, by: null } as never);
  expect([said.length, f.searching]).toEqual([before, false]);
});
it('does not open where the map cannot be seen', () => {
  const said = vi.fn();
  const f = new MapFinder({ show: () => false, say: said, focus: said } as unknown as FinderEnv);
  f.toggle();
  f.look('inn');
  expect(f.searching).toBe(false);
  expect(said).not.toHaveBeenCalled();
});
it('says how far in a word', () => {
  expect([1, 15, 16, 60, 61, 200, 201, 800].map(farWord)).toEqual(['Very near', 'Very near', 'Near', 'Near', 'Far away', 'Far away', 'Very far away', 'Very far away']);
});
