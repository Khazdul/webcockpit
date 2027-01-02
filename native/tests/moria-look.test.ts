import { readFileSync } from 'node:fs';
import { beforeAll, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import { DOOR_FLAG, EXIT_FLAG, type MapData } from '../../src/map/model';
import { areasOf, mapOf } from '../core/map3d/areas';
import { type Cells, DX, DY, FINE, WAY, cellsOf, fieldOf } from '../core/map3d/areas/moria-plan';
import { BALROG } from '../core/map3d/areas/moria-rooms';
import { floorsOf, plainOf } from '../core/map3d/areas/moria-look';
import { KINDS, REACH, type WayKind, holesOf, waysGiven, waysOf } from '../core/map3d/areas/moria-ways';
import { MADE, THINGS, marksOf, pillarsOf } from '../core/map3d/areas/moria-things';
import { namesOf } from '../core/map3d/labels';
import { whole } from '../core/map3d/slow';
import { worldOf } from '../core/map3d/world';

let map: MapData;
let p: Cells;
let field: Float32Array;
beforeAll(async () => {
  const all = await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2')));
  const areas = areasOf(all);
  map = mapOf(all, areas, areas.list.find((a) => a.place.id === 'moria')!);
  p = cellsOf(worldOf(map));
  field = whole(fieldOf(p));
});
/** How far from a wall it is, so far (rooms) from the middle of a cell. */
const at = (c: number, x: number, y: number): number => field[Math.floor((Math.floor(c / p.w) + 0.5 + y) * FINE) * p.w * FINE + Math.floor(((c % p.w) + 0.5 + x) * FINE)]!;
const cells = (): number[] => Array.from(p.room.keys()).filter((c) => p.room[c]! >= 0);

it('knows every room of Moria', () => {
  expect(cells().length).toBe(1373);
  expect(cells().filter((c) => !p.rooms[p.room[c]!])).toEqual([]);
});
it('has a wall between rooms side by side with no way between, and an opening where there is one', () => {
  let shut = 0;
  for (const c of cells()) for (let d = 0; d < 4; d++) {
    const way = p.way[c * 4 + d]!;
    const beside = p.room[c + DY[d]! * p.w + DX[d]!]! >= 0;
    if (way) expect(at(c, DX[d]! * 0.48, DY[d]! * 0.48), `${map.names[p.room[c]!]} ${d}`).toBeGreaterThan(0);
    else if (beside) {
      shut++;
      // (All along it.)
      for (let k = -0.45; k < 0.5; k += 0.1) expect(at(c, DX[d]! * 0.49 + DY[d]! * k, DY[d]! * 0.49 + DX[d]! * k), `${map.names[p.room[c]!]} ${d}`).toBeLessThan(0);
    }
  }
  expect(shut).toBeGreaterThan(500);
});
it('lays no dwarven stone in the halls of the Balrog', () => {
  const his = cells().map((c) => p.rooms[p.room[c]!]!).filter((r) => r.balrog);
  expect(his.length).toBe(BALROG.length);
  expect(his.filter((r) => r.stone || r.road || r.round)).toEqual([]);
});
it('puts nothing where one stands, nor in the rock', () => {
  const all = [...pillarsOf(p, map).filter((s) => s.kind !== 'tower'), ...marksOf(p, map, field).things.filter((s) => s.kind !== 'door' && s.kind !== 'slab')];
  expect(all.length).toBeGreaterThan(500);
  for (const s of all) {
    const [x, y] = [s.x - Math.floor(s.x) - 0.5, s.y - Math.floor(s.y) - 0.5];
    expect(Math.hypot(x, y)).toBeGreaterThan(0.3);
    expect(field[Math.floor((s.y - p.y0) * FINE) * p.w * FINE + Math.floor((s.x - p.x0) * FINE)]).toBeGreaterThan(0);
  }
});
it('has a door for every door', () => {
  const doors = marksOf(p, map, field).things.filter((s) => s.kind === 'door').length;
  expect(doors).toBe(cells().flatMap((c) => [0, 2].filter((d) => p.way[c * 4 + d] === WAY.DOOR)).length);
});
it('has an arch where a hall goes on elsewhere', () => {
  const { things } = marksOf(p, map, field);
  const stubs = cells().filter((c) => p.rooms[p.room[c]!]!.cls === 'hall' && !p.rooms[p.room[c]!]!.balrog).flatMap((c) => [0, 1, 2, 3].filter((d) => p.way[c * 4 + d] === WAY.STUB)).length;
  expect(things.filter((s) => s.kind === 'frame').length).toBe(stubs);
});
it('shows every way up and down that there is, each in its own room', () => {
  const o = worldOf(map);
  const all = whole(waysOf(p, o, field));
  const said: string[] = [];
  for (const c of cells()) for (const d of [4, 5]) if (map.exitFlags[p.room[c]! * 7 + d]! & EXIT_FLAG.EXIT) said.push(`${p.room[c]} ${d}`);
  expect(all.map((w) => `${w.room} ${w.up ? 4 : 5}`).sort()).toEqual(said.sort());
  expect(said.length).toBeGreaterThan(250);
  // Each is drawn, and none is where one stands, in the rock or in the other.
  const given = (Object.keys(KINDS) as WayKind[]).reduce((n, k) => n + waysGiven(all, k).length / 8, 0);
  expect(given).toBe(all.length);
  for (const w of all) {
    const is = p.rooms[w.room]!.cls;
    if (is === 'void' || is === 'lava') continue;
    const [x, y] = [w.x - Math.floor(w.x) - 0.5, w.y - Math.floor(w.y) - 0.5];
    const half = REACH * w.size;
    expect(w.up ? x - half : -x - half, `${map.names[w.room]}`).toBeGreaterThan(-0.001);
    expect(y - half).toBeGreaterThan(-0.001);
    expect(Math.max(Math.abs(x), y) + half).toBeLessThan(0.43);
    expect(at(w.cell, x, y), `${map.names[w.room]}`).toBeGreaterThan(0.05);
    expect(w.size).toBeGreaterThan(0.6);
  }
  // (Hidden ones keep their colour.)
  for (const w of all) expect(w.hidden).toBe((map.doorFlags[w.room * 7 + (w.up ? 4 : 5)]! & DOOR_FLAG.HIDDEN) !== 0);
});
it('tells of each what its room does', () => {
  const all = whole(waysOf(p, worldOf(map), field));
  const kind = (id: number, up: boolean): string | undefined => all.find((w) => map.extId[w.room] === id && w.up === up)?.kind;
  expect([kind(37190, true), kind(37190, false)]).toEqual(['flight', 'well']);
  expect([kind(38933, true), kind(38933, false)]).toEqual(['winding', 'windingDown']);
  expect([kind(37510, false), kind(37485, true)]).toEqual(['rungsDown', 'ladder']);
  expect([kind(37446, false), kind(37567, true)]).toEqual(['ropeDown', 'rope']);
  expect([kind(37312, false), kind(37589, false), kind(38167, false), kind(95081, false)]).toEqual(['hatch', 'hole', 'lid', 'whirl']);
});
it('keeps other things off the ways up and down', () => {
  const all = whole(waysOf(p, worldOf(map), field));
  const things = [...pillarsOf(p, map).filter((s) => s.kind !== 'tower'), ...marksOf(p, map, field).things.filter((s) => !['door', 'slab', 'frame'].includes(s.kind))];
  for (const w of all) if (p.rooms[w.room]!.cls !== 'void') for (const s of things) {
    expect(Math.max(Math.abs(s.x - w.x), Math.abs(s.y - w.y)), `${map.names[w.room]} ${s.kind}`).toBeGreaterThan(REACH * w.size - 0.001);
  }
});
it('leaves the floor open where a way goes down, and nowhere else', () => {
  const area = (at: Float32Array): number => { let n = 0; for (let i = 0; i < at.length; i += 9) n += Math.abs((at[i + 3]! - at[i]!) * (at[i + 7]! - at[i + 1]!) - (at[i + 6]! - at[i]!) * (at[i + 4]! - at[i + 1]!)) / 2; return n; };
  const all = whole(waysOf(p, worldOf(map), field));
  const open = [...holesOf(all).values()].flat().reduce((n, [, , r]) => n + 4 * r * r, 0);
  expect(open).toBeGreaterThan(5);
  expect(area(floorsOf(p, map)) - area(floorsOf(p, map, all))).toBeCloseTo(open, 1);
});
it('has a gate in the west and one in the east', () => {
  expect(cells().flatMap((c) => [0, 1, 2, 3].filter((d) => p.way[c * 4 + d] === WAY.GATE).map((d) => [map.extId[p.room[c]!], d])).sort()).toEqual([[17903, 2], [34357, 3]]);
});
it('has the names of its landmarks before all others', () => {
  const names = whole(namesOf(worldOf(map), () => 0));
  const first = ["durin's bridge", 'east gate moria', 'west gate moria', 'chamber of mazarbul'];
  expect(names.filter((n) => n.hand === 'town').slice(0, 4).map((n) => n.text.toLowerCase())).toEqual(first);
});
it('is a plan from far off alone, and has its great halls named there', () => {
  expect([plainOf(4), plainOf(9), plainOf(28), plainOf(30), plainOf(200)]).toEqual([1, 1, 0, 0, 0]);
  for (let px = 5; px < 40; px++) expect(plainOf(px)).toBeGreaterThanOrEqual(plainOf(px + 1));
  const names = whole(namesOf(worldOf(map), () => 0)).filter((n) => n.hand === 'town');
  const from = (px: number): string[] => names.filter((n) => n.from <= px && px < n.to).map((n) => n.text.toLowerCase());
  expect(from(4)).toEqual(expect.arrayContaining(['west gate moria', 'east gate moria', "durin's way", "hwain's way"]));
  // (Nearer, the map's own marks are there, and these are not.)
  expect(from(20)).toContain('durins way');
  expect(from(20)).not.toContain("durin's way");
});
it('has plain leaves of stone in its western gate: nothing is drawn on them, and nothing in them shines', () => {
  const made = new Set(THINGS.doors().filter((_, i) => i % 7 === 6));
  expect([...made].sort()).toEqual([MADE.stone, MADE.face].sort());
});
