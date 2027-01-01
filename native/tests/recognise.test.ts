// The places keep their own look in a map file where some of their rooms are changed, gone or new.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import { DIR_COUNT, EXIT_FLAG, type MapData, buildIndexes, roomHash } from '../../src/map/model';
import { subsetMap } from '../../src/map/subset';
import { type Area, type Areas, areasOf, areasSlowly, mapOf, placeOf, PLACES } from '../core/map3d/areas';
import { BREE } from '../core/map3d/areas/bree';
import { LAYOUT as BREE_LAYOUT } from '../core/map3d/areas/bree-layout';
import type { Hand } from '../core/map3d/areas/place';
import { LAYOUT as MORIA_LAYOUT } from '../core/map3d/areas/moria-layout';
import { cellsOf } from '../core/map3d/areas/moria-plan';
import { lonesOf, pillarsOf } from '../core/map3d/areas/moria-things';
import { LAYOUT as RIVENDELL_LAYOUT } from '../core/map3d/areas/rivendell-layout';
import { namesOf } from '../core/map3d/labels';
import { readKnown, writeKnown } from '../core/map3d/recognise';
import { whole } from '../core/map3d/slow';
import { worldOf } from '../core/map3d/world';

let map: MapData;
let areas: Areas;
beforeAll(async () => {
  map = await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2')));
  areas = areasOf(map);
});
const IDS = ['bree', 'moria', 'rivendell'] as const;
const area = (all: Areas, id: string): Area => all.list.find((a) => a.place.id === id)!;
const ANCHORS = { bree: [117064, 117096, 117079, 117728], moria: [17903, 34357, 37201, 37771], rivendell: [7996, 8001, 8026, 8035] };
/** `n` rooms of a place: first those that its look hangs on, then any, spread out. */
function some(id: (typeof IDS)[number], n: number): number[] {
  const { rooms } = area(areas, id);
  const step = rooms.length / n;
  return [...new Set([...ANCHORS[id].map((e) => map.extId.indexOf(e)), ...Array.from({ length: n }, (_, i) => rooms[Math.floor(i * step)]!)])].slice(0, n);
}
const without = (gone: readonly number[]): MapData => {
  const less = new Set(gone);
  return subsetMap(map, Array.from({ length: map.roomCount }, (_, r) => r).filter((r) => !less.has(r)));
};
/** With a new room by each of `by`, a cell to the north of it in the file, and a way there and back. */
function withNew(by: readonly number[]): MapData {
  const n = map.roomCount, all = n + by.length;
  const src = Array.from({ length: all }, (_, r) => (r < n ? r : by[r - n]!));
  const pick = <T extends Int32Array | Uint32Array | Uint8Array>(a: T): T => (a.constructor as unknown as { from(q: readonly number[]): T }).from(src.map((r) => a[r]!));
  const [outStart, outTo] = [new Uint32Array(all * DIR_COUNT + 1), [] as number[]];
  const flags = new Uint16Array(all * DIR_COUNT), doors = new Uint16Array(all * DIR_COUNT);
  const at = new Map(by.map((r, i) => [r, n + i]));
  for (let r = 0; r < all; r++) for (let d = 0; d < DIR_COUNT; d++) {
    const s = r * DIR_COUNT + d;
    outStart[s] = outTo.length;
    if (r < n) {
      [flags[s], doors[s]] = [map.exitFlags[s]!, map.doorFlags[s]!];
      for (let k = map.outStart[s]!; k < map.outStart[s + 1]!; k++) outTo.push(map.outTo[k]!);
      if (d === 0 && at.has(r)) outTo.push(at.get(r)!), (flags[s]! |= EXIT_FLAG.EXIT);
    } else if (d === 1) outTo.push(by[r - n]!), (flags[s] = EXIT_FLAG.EXIT);
  }
  outStart[all * DIR_COUNT] = outTo.length;
  const m: MapData = {
    ...map, roomCount: all, x: pick(map.x), y: pick(map.y), z: pick(map.z), serverId: pick(map.serverId), terrain: pick(map.terrain), light: pick(map.light), align: pick(map.align),
    portable: pick(map.portable), ridable: pick(map.ridable), sundeath: pick(map.sundeath), mobFlags: pick(map.mobFlags), loadFlags: pick(map.loadFlags),
    extId: Uint32Array.from(src, (r, i) => (i < n ? map.extId[r]! : 5_000_000 + i)),
    names: src.map((r, i) => (i < n ? map.names[r]! : `A New Room ${i}`)), descs: src.map((r, i) => (i < n ? map.descs[r]! : 'Nobody has been here.')),
    areas: src.map((r) => map.areas[r]!), contents: src.map((r) => map.contents[r]!), notes: src.map((r) => map.notes[r]!),
    exitFlags: flags, doorFlags: doors, outStart, outTo: Uint32Array.from(outTo), inStart: new Uint32Array(0), inFrom: new Uint32Array(0), byServerId: new Map(), byNameDesc: new Map(), layers: new Map(),
  };
  for (let i = n; i < all; i++) [m.serverId[i], m.y[i]] = [0, m.y[i]! + 1];
  buildIndexes(m);
  return m;
}
const reworded = (rooms: readonly number[], more: Partial<MapData> = {}): MapData => {
  const descs = map.descs.slice();
  for (const r of rooms) descs[r] = `${descs[r]} Something is written here since.`;
  const m = { ...map, descs, byServerId: new Map(), byNameDesc: new Map(), layers: new Map(), ...more };
  buildIndexes(m);
  return m;
};
/** All of it that is made by where rooms lie, as the Landscape asks for it. */
function made(own: MapData): { world: ReturnType<typeof worldOf>; things: string[] } {
  const world = worldOf(own);
  const things: string[] = [];
  const hand: Hand = { add: (name, x, y, turn, how, o) => void things.push([name, x, y, turn, how, o?.size].join()), spot() {} };
  const place = placeOf(own)!;
  place.builds?.(world, hand);
  if (place.id === 'moria') {
    const cells = cellsOf(world);
    things.push(...pillarsOf(cells, own).map((p) => `${p.kind},${p.x},${p.y}`), ...lonesOf(cells, own).map((p) => `${p.kind},${p.x},${p.y}`));
  }
  whole(namesOf(world));
  return { world, things };
}
/** Of the map that is changed: the place, its own map, and that all is well with it. */
function stands(m: MapData, id: string): { a: Area; own: MapData; things: string[] } {
  const all = areasOf(m);
  const a = area(all, id);
  expect(a.is, id).not.toBe(null);
  const own = mapOf(m, all, a);
  expect(placeOf(own)).toBe(a.place);
  const cells = a.rooms.map((r) => `${own.x[r]},${own.y[r]},${own.z[r]}`);
  expect(new Set(cells).size).toBe(cells.length);
  for (const [r, q] of a.is!.known) expect([own.x[r], own.y[r], own.z[r]]).toEqual([q.x, q.y, q.z]);
  return { a, own, things: made(own).things };
}

it('the table tells of every room of the bundled map, where the layouts have it (else: tools/map3d/known.mjs)', () => {
  const moved = new Map([...BREE_LAYOUT, ...MORIA_LAYOUT, ...RIVENDELL_LAYOUT].map(([e, x, y]) => [e, [x, y] as const]));
  for (const a of areas.list) {
    const now = a.rooms.map((r) => {
      const [x, y] = moved.get(map.extId[r]!) ?? [map.x[r]!, map.y[r]!];
      return { number: map.extId[r]!, hash: roomHash(map, r), terrain: map.terrain[r]!, x, y, z: map.z[r]! };
    });
    expect(writeKnown(now) === a.place.known, a.place.id).toBe(true);
    expect(readKnown(a.place.known)).toHaveLength(a.place.rooms);
    expect([a.is!.known.size, a.is!.fresh]).toEqual([a.place.rooms, []]);
  }
});

describe.each(IDS)('%s', (id) => {
  let was: ReadonlySet<string>;
  beforeAll(() => void (was = new Set(stands(map, id).things)));
  it.each([1, 5, 40])('with %i rooms changed', (n) => {
    const rooms = some(id, n);
    const { a, things } = stands(reworded(rooms), id);
    expect(a.rooms.length).toBe(a.place.rooms);
    expect(new Set(things)).toEqual(was);
  }, 60_000);
  it.each([1, 5, 40])('with %i rooms taken away', (n) => {
    const { a, things } = stands(without(some(id, n)), id);
    expect(a.rooms.length).toBe(a.place.rooms - n);
    // (What is gone is gone with its room, and with those beside it: most stands.)
    expect(things.filter((q) => was.has(q)).length).toBeGreaterThan(was.size * (1 - (n * 4) / a.place.rooms) - 12);
  }, 60_000);
  it.each([1, 5, 40])('with %i rooms added', (n) => {
    const by = some(id, n);
    const m = withNew(by);
    const { a, own } = stands(m, id);
    expect(a.is!.fresh.length).toBe(n);
    // By the room that they hang on, as near as there is a free cell.
    const far = by.map((r, i) => Math.hypot(own.x[map.roomCount + i]! - own.x[r]!, own.y[map.roomCount + i]! - own.y[r]!));
    expect(Math.max(...far)).toBeLessThan(12);
    expect(far.sort((p, q) => p - q)[n >> 1]).toBeLessThan(5);
    for (const r of a.is!.fresh) expect(own.extId[r]).toBe(0);
  }, 60_000);
  it('with other ground under a room, that room is what its ground says', () => {
    const [r] = some(id, 1);
    const terrain = map.terrain.slice();
    terrain[r!] = 3;
    const { own } = stands(reworded([], { terrain }), id);
    expect(own.extId[r!]).toBe(0);
    expect(own.extId.reduce((k, e, i) => k + (e !== map.extId[i] ? 1 : 0), 0)).toBe(1);
  }, 60_000);
  it('with other numbers on a few rooms, they are known by their text', () => {
    const rooms = some(id, 40).filter((r) => map.byNameDesc.get(roomHash(map, r))!.length === 1);
    const extId = map.extId.slice();
    for (const r of rooms) extId[r] = 6_000_000 + r;
    const { a, own } = stands(reworded([], { extId }), id);
    expect(rooms.length).toBeGreaterThan(5);
    expect(a.is!.known.size).toBe(a.place.rooms);
    for (const r of rooms) expect(own.extId[r]).toBe(map.extId[r]);
  }, 60_000);
  it('where more than a quarter is unknown the place is plain, and there all the same', () => {
    const extId = map.extId.slice();
    const descs = map.descs.slice();
    const { rooms, place } = area(areas, id);
    const [known] = place.inside[0]!;
    for (const r of rooms.filter((q, i) => i % 3 === 0 && map.extId[q] !== known)) [extId[r], descs[r]] = [7_000_000 + r, `${descs[r]} New.`];
    const m = reworded([], { extId, descs });
    const all = areasOf(m);
    const a = area(all, id);
    expect([a.is, a.rooms.length]).toEqual([null, place.rooms]);
    const own = mapOf(m, all, a);
    expect(own.x[rooms[5]!]).toBe(map.x[rooms[5]!]);
    expect(placeOf(own)!.builds).toBeUndefined();
    made(own);
  }, 60_000);
});

it('a number that is given to a room far away is not taken for the place', () => {
  const [r] = some('bree', 5).slice(4);
  const far = map.extId.indexOf(16350);
  const m = without([r!]);
  const now = m.extId.indexOf(16350);
  expect(far).toBeGreaterThan(0);
  m.extId[now] = map.extId[r!]!;
  const { a } = stands(m, 'bree');
  expect(a.rooms).not.toContain(now);
  expect(a.rooms.length).toBe(BREE.rooms - 1);
});
it('whatever is wrong in the table of a place, the map goes on', () => {
  const bad = PLACES.map((p) => ({ ...p, get known(): string { throw new Error('broken'); } }));
  expect(whole(areasSlowly(map, bad)).list.map((a) => [a.rooms.length, a.is])).toEqual([[218, null], [1373, null], [331, null]]);
});
