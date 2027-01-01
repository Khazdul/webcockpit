import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import type { MapData } from '../../src/map/model';
import { LAYOUT } from '../core/map3d/areas/rivendell-layout';
import { ROOMS } from '../core/map3d/areas/rivendell-rooms';
import { measure } from '../tools/map3d/rivendell-measure';

let map: MapData;
let index: Map<number, number>;
beforeAll(async () => {
  map = await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2')));
  index = new Map([...map.extId].map((e, i) => [e, i]));
});
const rooms = ROOMS.map(([r]) => r);

describe('Rivendell on a map of its own', () => {
  it('knows each of its rooms once, and what it is', () => {
    expect(rooms.length).toBe(331);
    expect(new Set(rooms).size).toBe(331);
    expect(rooms.every((r) => index.has(r))).toBe(true);
    // All that MUME says is Rivendell and hangs together there.
    const area = [...map.areas.keys()].filter((i) => map.areas[i] === 'Rivendell' && rooms.includes(map.extId[i]!));
    expect(area.length).toBe(234);
  });

  it('moves rooms of its own, each once', () => {
    const moved = LAYOUT.map(([r]) => r);
    expect(new Set(moved).size).toBe(moved.length);
    expect(moved.every((r) => rooms.includes(r))).toBe(true);
  });

  it('lies no worse anywhere than in the map file, and better in most', () => {
    const [before, after] = [measure(map, rooms, []), measure(map, rooms, LAYOUT)];
    expect([before.beside, before.elsewhere, before.wrong.length]).toEqual([522, 65, 4]);
    expect(after.shared).toEqual([]);
    expect(after.ways.filter((w, i) => w.long > before.ways[i]!.long).map((w) => w.said)).toEqual([]);
    expect(after.beside).toBeGreaterThanOrEqual(528);
    const level = (m: typeof after): number => m.ways.filter((w) => w.d < 4 && w.long >= 8).length;
    expect([level(before), level(after)]).toEqual([11, 4]);
    // The archway has a room on each of its four sides already.
    expect(after.wrong.map((w) => [w.from, w.to])).toEqual([[105220, 110002], [110002, 105220]]);
  });
});
