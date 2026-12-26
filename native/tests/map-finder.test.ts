import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import type { MapData } from '../../src/map/model';
import { readMm2 } from '../../src/map/mm2';
import { findRooms } from '../../src/map/find';
import type { OwnNote } from '../../src/map/own-notes';
import { type FinderEnv, MapFinder } from '../core/views/map-finder';
import { stepWords } from '../core/ui/map-card';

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
