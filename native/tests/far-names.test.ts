// What the names on the map in 3D say of harm, of hidden doors without a name, and of what nobody has seen (map3d/labels.ts).
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import { DIR_COUNT, DOOR_FLAG } from '../../src/map/model';
import { type Name, UNNAMED, byDoor, farByDoor, harmOf, known, namesOf } from '../core/map3d/labels';
import { whole } from '../core/map3d/slow';
import { pointed, pointersOf } from '../core/map3d/overlay';
import { type World, worldOf } from '../core/map3d/world';

let o: World, names: Name[], doorNames: ReadonlyMap<number, string>, flags: Uint16Array | Uint8Array;
beforeAll(async () => {
  const map = await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2')));
  o = worldOf(map);
  names = whole(namesOf(o));
  doorNames = map.doorNames;
  flags = map.doorFlags as typeof flags;
});

describe('harm', () => {
  it('is known by the map\'s own words', () => {
    expect(['timed DT !!!', 'DT up', 'Timed DT!'].map(harmOf)).toEqual(['death', 'death', 'death']);
    expect(['Webs! Fall damage.', 'fall !!!', 'no flee!', 'hatch - noflee up and down!!!', 'max 2 on bridge', 'web here, burn it'].map(harmOf)).toEqual(Array(6).fill('danger'));
    // (Where the bodies are is not where one dies.)
    expect(['corpses from cliff dts go to here!!!', 'to waterfall', 'exits change over time', 'Ferry', 'DTF', 'DT'].map(harmOf)).toEqual(Array(6).fill(null));
  });
  it('is told from farther off than anything that is only useful', () => {
    const from = (hand: string): number => Math.min(...names.filter((n) => n.hand === hand && n.floor === 0).map((n) => n.from));
    const death = names.filter((n) => harmOf(n.text) === 'death' && n.hand === 'danger');
    expect(death.length).toBeGreaterThan(3);
    for (const n of death) expect(n.from).toBeLessThan(6);
    expect(Math.max(...names.filter((n) => n.hand === 'danger').map((n) => n.from))).toBeLessThan(from('note'));
    expect(from('danger')).toBeLessThan(from('mob'));
    expect(from('mob')).toBeLessThan(from('door'));
  });
});

describe('a hidden door that the map has no name for', () => {
  it('has a question mark, and one only', () => {
    const marks = names.filter((n) => n.text === UNNAMED && n.hand === 'hidden');
    expect(marks.length).toBeGreaterThan(400);
    expect(new Set(marks.map((n) => `${n.x.toFixed(1)} ${n.y.toFixed(1)} ${n.floor}`)).size).toBe(marks.length);
    // Each is by a door that is hidden and without a name on that side.
    let n = 0;
    for (let s = 0; s < flags.length; s++) if (s % DIR_COUNT < 4 && flags[s]! & DOOR_FLAG.HIDDEN && !doorNames.get(s)) n++;
    expect(marks.reduce((k, m) => k + m.rooms!.length / 2, 0)).toBeLessThanOrEqual(n);
  });
  it('is not told before one of the rooms that have it has been seen, and gives way to the name', () => {
    const mark = names.find((n) => n.text === UNNAMED && n.hand === 'hidden' && n.twin)!;
    const [x, y] = mark.rooms!, only = (u: number, v: number) => ({ at: (a: number, b: number) => (a === u && b === v ? 1 : 0) });
    expect(known(mark, only(x!, y!))).toBe(true);
    expect(known(mark, only(-1, -1))).toBe(false);
    // (Who has only been on this side knows nothing of what it is called on the other.)
    expect(known(mark.twin!, only(x!, y!))).toBe(false);
    expect(mark.twin!.rank).toBeLessThan(mark.rank);
  });
});

it('a door\'s name stays by its door, nearer still away from the player', () => {
  for (const s of [45, 60, 88]) {
    const reach = (near: boolean): number => Math.max(...byDoor({ x: 0.5, y: 0.98 }, s, 20, near).map(([, v]) => Math.abs(v)));
    expect(reach(true)).toBeLessThan(s * 0.12 + 60);
    expect(reach(false)).toBeLessThan(40);
  }
  // (By a side that goes north it may stand right beside the bar; by one that goes east it stands over or under it.)
  const beside = (x: number, y: number): number => byDoor({ x, y }, 88, 20, true, 30).filter(([u, v]) => v === 0 && Math.abs(u) > 30).length;
  expect([beside(0.98, 0.5), beside(0.5, 0.98)]).toEqual([2, 0]);
});

it('a door of the room one stands in has room for its name in all directions', () => {
  const at = farByDoor(83, 12, 30);
  for (const [x, y] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) expect(at.some(([u, v]) => u * x > 0 && v * y > 0)).toBe(true);
  expect(Math.max(...at.map(([u, v]) => Math.hypot(u, v)))).toBeLessThan(83 * 1.2);
});

it('a note that the map points from has its line to the room, and one of death says so', () => {
  const all = pointersOf(o);
  expect(all.length).toBeGreaterThan(30);
  expect(all.filter((p) => p.to >= 0).length).toBeGreaterThan(15);
  // (The tip is at the room, whichever way it was drawn.)
  const inside = (x: number, y: number, z: number): boolean => o.map.z.some((l, r) => l === z && o.map.x[r] === Math.floor(x) && o.map.y[r] === Math.floor(y));
  expect(all.filter((p) => inside(p.x, p.y, p.z) && !inside(p.u, p.v, p.z))).toEqual([]);
  // (In the fog of war none is told to a room that has not been seen, nor to where no room is.)
  expect([pointed(5), pointed(-1), pointed(5, () => false), pointed(5, () => true), pointed(-1, () => false)]).toEqual([true, true, true, false, false]);
  // (The note of Moria's west gate is drawn from beside the gate, and that is where its tip belongs.)
  const gate = 12389, by = all.filter((p) => p.z === 0 && Math.hypot(p.u - o.map.x[gate]! - 0.5, p.v - o.map.y[gate]! - 0.5) < 1.6);
  expect(by.length).toBeGreaterThan(0);
  expect(by.some((p) => p.to === gate)).toBe(true);
  // (The timed one north of the Greyflood's swamp.)
  expect(all.some((p) => p.harm && p.to >= 0 && Math.hypot(p.x - 259.5, p.y + 160.6) < 2)).toBe(true);
});
