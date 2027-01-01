import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import { DIR_COUNT, type MapData } from '../../src/map/model';
import { wayTree } from '../../src/map/search';
import { AWAY } from '../../src/map/view';
import { type Areas, PLACES, areasOf, areasSlowly, mapOf, nearGates, partOf, roomBy } from '../core/map3d/areas';
import { whole } from '../core/map3d/slow';
import { CAVE, HALL, OUTSIDE, T, heightAt, worldOf } from '../core/map3d/world';

let map: MapData;
let areas: Areas;
beforeAll(async () => {
  map = await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2')));
  areas = areasOf(map);
});
const area = (id: string) => areas.list.find((a) => a.place.id === id)!;
const at = (id: number): number => map.extId.indexOf(id);

/** The ways n/e/s/w to a room that is drawn right there; elsewhere; of those on the wrong side; and eight cells off or more. (The table in notes/key-places.md.) */
function drawn(m: MapData, rooms: readonly number[]): number[] {
  const own = new Set(rooms);
  const n = [0, 0, 0, 0];
  for (const r of rooms) for (let d = 0; d < 4; d++) for (let k = m.outStart[r * DIR_COUNT + d]!; k < m.outStart[r * DIR_COUNT + d + 1]!; k++) {
    const q = m.outTo[k]!;
    if (!own.has(q) || q === r) continue;
    const [dx, dy] = [m.x[q]! - m.x[r]!, m.y[q]! - m.y[r]!];
    const [ax, ay] = ([[0, 1], [0, -1], [1, 0], [-1, 0]] as const)[d]!;
    if (dx === ax && dy === ay) n[0]!++;
    else {
      n[1]!++;
      if (dx * ax + dy * ay <= 0 && (dx || dy)) n[2]!++;
      if (Math.abs(dx) + Math.abs(dy) >= 8) n[3]!++;
    }
  }
  return n;
}

it('finds the three places in the bundled map', () => {
  expect(areas.list.map((a) => [a.place.id, a.rooms.length])).toEqual([['bree', 218], ['moria', 1373], ['rivendell', 331]]);
  const gates = (id: string) => area(id).gates.map((g) => [map.extId[g.inside], map.extId[g.outside], g.both]);
  expect(gates('bree')).toEqual([[117064, 117063, true], [117096, 117097, true]]);
  expect(gates('moria')).toEqual([[17903, 16350, true], [34357, 14967, true]]);
  expect(new Set(gates('rivendell').filter((g) => g[2]).map((g) => g[1])).size).toBe(8);
  expect(gates('rivendell').filter((g) => !g[2])).toEqual([[17785, 6978, false], [20660, 6969, false]]);
});
it('draws them as the file does, until a table moves their rooms', () => {
  for (const [id, was] of [['bree', [384, 26, 4, 4]], ['moria', [2634, 165, 28, 50]], ['rivendell', [522, 65, 4, 11]]] as const) {
    const a = area(id);
    expect(drawn(map, a.rooms)).toEqual(was);
    // (Never fewer beside one another than in the file.)
    expect(drawn(mapOf(map, areas, a), a.rooms)[0]).toBeGreaterThanOrEqual(was[0]);
  }
});

describe('in another map file', () => {
  it('a room is known by its number and text, else by its text alone, never by its number alone', () => {
    const [id, hash] = PLACES[1]!.inside[0]!;
    const r = at(id);
    expect(roomBy(map, [id, hash])).toBe(r);
    expect(roomBy(map, [id + 1, hash])).toBe(r);
    expect(roomBy(map, [id, hash + 1])).toBe(-1);
    // (Two with the same text: either might be it.)
    const twins = { ...map, extId: map.extId.map((v) => v + 7), byNameDesc: new Map([[hash, [r, r + 1]]]) };
    expect(roomBy(twins, [id, hash])).toBe(-1);
  });
  it('with all rooms numbered anew it finds the same', () => {
    expect(whole(areasSlowly({ ...map, extId: map.extId.map((v) => v + 1_000_000) }, [...PLACES])).list.map((a) => a.rooms.length)).toEqual([218, 1373, 331]);
  });
  it('no place where the size is far off, or where it floods', () => {
    const sized = (rooms: number): number => whole(areasSlowly(map, [{ ...PLACES[0]!, known: '', rooms }])).list.length;
    expect([sized(218), sized(430), sized(440), sized(110), sized(108)]).toEqual([1, 1, 0, 1, 0]);
    // (Two places that have grown into one: the second is none.)
    expect(whole(areasSlowly(map, [PLACES[1]!, { ...PLACES[1]!, id: 'x' }])).list.length).toBe(1);
  });
});

it('a map of its own: numbers stay, the others are away, marks go with their rooms', () => {
  const land = mapOf(map, areas, null);
  const parts = areas.list.map((a) => mapOf(map, areas, a));
  const wrong = map.names.filter((_, r) => [land, ...parts].filter((m) => m.z[r] !== AWAY).map((m) => m.z[r]).join() !== `${map.z[r]}`);
  expect(wrong).toEqual([]);
  expect([land, ...parts].reduce((n, m) => n + m.infomarks.count, 0)).toBe(map.infomarks.count + 3); // (Three of the gates get a name: gates.ts.)
  expect(partOf(parts[1]!)!.id).toBe('moria');
  expect(partOf(map)).toBe(null);
  expect(parts[1]!.bounds.count).toBe(1373);
});
it('the land without them has every height it had, and is the same but where they were', () => {
  const o = worldOf(map);
  const own = worldOf(mapOf(map, areas, null));
  expect(own.corner).toBe(o.corner);
  expect([own.x0, own.y0, own.w, own.h]).toEqual([o.x0, o.y0, o.w, o.h]);
  let [gone, wrong] = [0, 0];
  const wild: number[] = [T.FIELD, T.BRUSH, T.FOREST, T.HILLS, T.MOUNTAINS, T.SHALLOW, T.WATER, T.RAPIDS];
  for (let c = 0; c < o.room.length; c++) {
    if (o.room[c] === own.room[c]) wrong += own.kind[c] === o.kind[c] ? 0 : 1;
    else {
      gone++;
      if (areas.of[o.room[c]!]! < 0 || !wild.includes(own.kind[c]!)) wrong++;
    }
  }
  expect(gone).toBeGreaterThan(1800);
  expect(wrong).toBe(0);
  const r = at(16350);
  expect(heightAt(own, map.x[r]!, map.y[r]!)).toBe(heightAt(o, map.x[r]!, map.y[r]!));
});
it('Moria lies in the rock, all of it but the peak', () => {
  const a = area('moria');
  const o = worldOf(mapOf(map, areas, a));
  expect(a.rooms.filter((r) => o.inside[r] !== HALL && o.inside[r] !== CAVE).map((r) => [map.names[r], o.inside[r]])).toEqual([['Upon the Peak of Zirakzigil', OUTSIDE]]);
  expect(new Set(Array.from(o.kind).filter((_, c) => o.room[c]! < 0 && ![T.SHALLOW, T.WATER].includes(o.kind[c] as 7)))).toEqual(new Set([T.MOUNTAINS]));
  expect(o.w * o.h).toBeLessThan(30_000);
});
it('knows how near a gate one is', () => {
  const near = (r: number): [string, number][] => [...nearGates(map, areas, r, 12)].map(([a, d]) => [a < 0 ? 'land' : areas.list[a]!.place.id, d]);
  expect(near(at(117063))).toEqual([['bree', 1]]);
  expect(near(at(17903))).toEqual([['land', 1]]);
  expect(near(area('moria').rooms.find((r) => /Mazarbul/.test(map.names[r]!))!)).toEqual([]);
});
it('has a way from the land to every room of the places, over an uncertain exit where there is no other', () => {
  const tree = wayTree(map, at(117063));
  for (const a of areas.list) expect(a.rooms.filter((r) => tree.cost[r] === Infinity), a.place.id).toEqual([]);
});
