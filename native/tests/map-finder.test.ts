import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import type { MapData } from '../../src/map/model';
import { readMm2 } from '../../src/map/mm2';
import { findRooms, stepWords } from '../../src/map/find';
import { MapNotes } from '../../src/map/map-notes-store';
import { type OwnNote, roomKey } from '../../src/map/own-notes';
import { type FinderEnv, MapFinder } from '../core/views/map-finder';

const map: MapData = await readMm2(new Uint8Array(readFileSync(new URL('../../public/map/arda.mm2', import.meta.url))));
const here = map.names.indexOf('Sign of the Prancing Pony Inn');
const none = new Map<number, OwnNote>();
const find = (text: string, more: object = {}, own = none) => findRooms(map, { text, ...more }, here, own);

it('tells the next step', () => {
  expect(stepWords([{ dir: 1 }, { dir: 1 }, { dir: 3 }])).toEqual({ main: 'South 2 times', on: '', then: 'then west' });
  expect(stepWords([{ dir: 5, door: 'trapdoor', hidden: true }, { dir: 0 }, { dir: 0 }])).toEqual({ main: 'Down', on: 'hidden door: trapdoor', then: 'then 2 north' });
  // A door in a run is a step of its own.
  expect(stepWords([{ dir: 0 }, { dir: 0, door: '' }]).then).toBe('then north');
  expect(stepWords([{ dir: 2 }]).then).toBe('then you are there');
});
it('a command in the search field is run, not looked for', () => {
  const run = vi.fn();
  const finder = new MapFinder({ show: () => true, glance: () => {}, own: { all: () => [] }, say: () => {}, changed: () => {}, box: () => ({ close: () => {}, wanted: false, hurried: false }), tip: () => {}, wake: () => {}, pins: () => true, focus: () => {}, run } as unknown as FinderEnv);
  finder.start('inn');
  finder.onField(0, { type: 'change', text: '#panes' });
  finder.onField(0, { type: 'submit', text: '#panes' });
  expect(run).toHaveBeenCalledExactlyOnceWith('#panes');
  expect(finder.keepsFocus).toBe(false);
});
const finding = () => {
  const said: Record<string, unknown>[] = [];
  const focus = vi.fn();
  const f = new MapFinder({ show: () => true, glance: () => {}, own: { all: () => [], in: () => undefined }, say: (m: never) => said.push(m), changed: () => {}, box: () => ({ close: () => {}, wanted: false, hurried: false }), tip: () => {}, wake: () => {}, pins: () => true, button: () => true, focus, run: () => {} } as unknown as FinderEnv);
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
it('a search the map does not answer in time goes, and a late answer does nothing', () => {
  const said: { t: string; n?: number }[] = [];
  const [focus, sys] = [vi.fn(), vi.fn()];
  const f = new MapFinder({ show: () => true, say: (m: { t: string }) => said.push(m), focus, box: () => ({ close: () => {}, wanted: false, hurried: false }), changed: () => {}, tip: () => {}, sys } as unknown as FinderEnv);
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

it('`#map note` with a pin alone keeps the words, and tells the words that it replaces or removes', () => {
  const own = new MapNotes();
  const said: string[] = [];
  const at = { room: 5, key: roomKey(map, 5), name: 'There' };
  const f = new MapFinder({ own, show: () => true, say: () => {}, focus: () => {}, changed: () => {}, tip: () => {}, sys: (l: string) => said.push(l), box: () => ({ close: () => {}, wanted: false, hurried: false, ask: (_: unknown, o: { then(a: unknown): void }) => o.then(at) }) } as unknown as FinderEnv);
  const now = () => own.all().map((n) => `${n.pin}:${n.text}`);
  f.command('note danger Trolls at night');
  f.command('note flag');
  expect(now()).toEqual(['flag:Trolls at night']);
  f.command('note Only wolves');
  expect(now()).toEqual(['flag:Only wolves']);
  f.command('note remove');
  expect(now()).toEqual([]);
  expect(said).toEqual(['Noted on There.', 'Noted on There.', 'Noted on There. It said: Trolls at night', 'Your note on There is removed. It said: Only wolves']);
});
it('tells the map of the notes when one has changed, and not again for its answer', () => {
  const own = new MapNotes();
  const said: { t: string }[] = [];
  const f = new MapFinder({ own, pins: () => true, say: (m: { t: string }) => said.push(m), changed: () => {} } as unknown as FinderEnv);
  own.subscribe(() => f.noted());
  own.set(roomKey(map, 5), { text: 'x' });
  f.take({ t: 'owned', rooms: [[1, 5]] });
  expect(said.map((m) => m.t)).toEqual(['own']);
  expect(own.in(5)).toHaveLength(1);
});
it('says that the search is open before the first word, once', () => {
  const { f, told, key } = finding();
  f.start();
  expect(told('ready')).toHaveLength(1);
  f.start('sage');
  key('ArrowDown');
  expect(told('ready')).toHaveLength(1);
  f.toggle();
  f.toggle();
  expect(told('ready')).toHaveLength(2);
});
it('an answer that comes after the time is up still draws the map out to what was found; one that is no longer asked for does not', () => {
  vi.useFakeTimers();
  const { f, answer, told, key } = finding();
  f.start('sage');
  vi.advanceTimersByTime(2000);
  expect(told('wide')).toEqual([]);
  answer();
  expect(told('wide')).toHaveLength(1);
  // The usual order: the answer first, and then the time.
  f.start('sage');
  answer();
  expect(told('wide')).toHaveLength(1);
  vi.advanceTimersByTime(2000);
  expect(told('wide')).toHaveLength(2);
  // Enter while it was awaited: the map goes to that room instead.
  f.start('sage');
  vi.advanceTimersByTime(2000);
  key('Enter');
  answer();
  expect([told('wide').length, f.searching]).toEqual([2, true]);
  vi.useRealTimers();
});
it('says how many of one\'s own notes are on rooms the map lacks, where they are listed', () => {
  const notes = new MapNotes();
  const f = new MapFinder({ show: () => true, own: notes, say: () => {}, changed: () => {}, box: () => ({ close: () => {} }), tip: () => {}, pins: () => true, focus: () => {} } as unknown as FinderEnv);
  const lost = (): string => (f as unknown as { lost(): string }).lost();
  for (const at of [1, 2, 3]) notes.set({ ...roomKey(map, 5), x: 90_000 + at, hash: at }, { text: `n${at}` });
  f.ready();
  f.look('notes');
  // (The map has not said yet where they are.)
  expect(lost()).toBe('');
  f.take({ t: 'owned', rooms: [[1, 5], [2, 6]] });
  expect(lost()).toBe('1 note is on a room that this map does not have');
  f.take({ t: 'owned', rooms: [[1, 5]] });
  expect(lost()).toBe('2 notes are on rooms that this map does not have');
  f.look('note:n1');
  expect(lost()).toBe('');
});
