import { readFileSync } from 'node:fs';
import { beforeAll, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import type { MapData } from '../../src/map/model';
import { type Areas, areasOf, mapOf } from '../core/map3d/areas';
import { Camera } from '../core/map3d/camera';
import { besideGates, byGate, sidesIn, gateGrown, figuresOn, gateMarks, gateOf, gateUnder, throughOf } from '../core/map3d/gates';

let map: MapData;
let areas: Areas;
let land: MapData;
beforeAll(async () => {
  map = await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2')));
  areas = areasOf(map);
  land = mapOf(map, areas, null);
});
const at = (id: number): number => map.extId.indexOf(id);

it('stand on the land, and on no other map', () => {
  expect(gateMarks(land).map((g) => `${g.kind} ${g.name} ${map.extId[g.room]}`).sort()).toEqual(['arch Moria 16350', 'bare Moria 14967', 'dell Rivendell 6978', 'stone Bree 117063', 'timber Bree 117097']);
  expect(gateMarks(map)).toEqual([]);
  for (const a of areas.list) expect(gateMarks(mapOf(map, areas, a))).toEqual([]);
});
it('stand within their room, and are not higher than one', () => {
  for (const g of gateMarks(land)) {
    expect([Math.floor(g.x), Math.floor(g.y)]).toEqual([land.x[g.room], land.y[g.room]]);
    expect(g.half).toBeLessThanOrEqual(0.5);
    expect(g.high).toBeLessThan(0.75);
  }
});
it('stand square to the way in, and look to where one comes from', () => {
  for (const g of gateMarks(land)) {
    if (g.kind === 'dell') continue;
    // (Its front looks along (sin, -cos) of its turn.)
    const looks = Math.round(Math.sin(g.turn)) > 0 ? 'east' : 'west';
    expect(Math.abs(Math.cos(g.turn))).toBeLessThan(1e-9);
    expect([g.kind, looks]).toEqual([g.kind, g.kind === 'timber' || g.kind === 'bare' ? 'west' : 'east']);
  }
});
it('one that is a way up shows it alone', () => {
  expect(byGate(land, at(16350), 4)).toBe(true);
  expect(byGate(land, at(16350), 5)).toBe(false);
  expect(byGate(map, at(16350), 4)).toBe(false);
});
it('mark every way in to Rivendell, and nothing else', () => {
  const dell = gateMarks(land).find((g) => g.kind === 'dell')!;
  const said = sidesIn(land, dell).map(({ room, d }) => `${land.extId[room]} ${'NSEW'[d]}`);
  expect(said.sort()).toEqual(['6972 E', '6977 E', '6978 S', '7057 S', '7060 S', '7488 W', '7491 N', '7492 N']);
  expect(sidesIn(land, gateMarks(land).find((g) => g.kind === 'timber')!)).toEqual([]);
});
it('one for all the ways into Rivendell', () => {
  const outside = new Set(areas.list.find((a) => a.place.id === 'rivendell')!.gates.map((g) => g.outside));
  expect(new Set(gateMarks(land).find((g) => g.kind === 'dell')!.rooms)).toEqual(outside);
  expect(gateOf(land, at(7492))?.name).toBe('Rivendell');
  // (The road goes on between Bree's two.)
  expect(throughOf(land).map((g) => [g.x, g.y, g.d, land.extId[g.from], land.extId[g.to]])).toEqual([[211, -78, 2, 117097, 117063]]);
  expect(gateOf(land, at(6978))?.kind).toBe('dell');
});
it('the name is written once by each place, and beside a whole note about it', () => {
  const near = (id: number, name: RegExp): string[] => {
    const [x, y] = [land.x[at(id)]!, land.y[at(id)]!];
    return land.infomarks.text.filter((t, i) => name.test(t) && Math.hypot(land.infomarks.x1[i]! / 100 - x, land.infomarks.y1[i]! / 100 - y) < 7);
  };
  expect(near(16350, /moria/i)).toEqual(['Moria']);
  expect(near(14967, /moria/i)).toEqual(["West Moria gates (say 'friend' to enter)", 'Moria']);
  expect(near(117063, /^bree$/i)).toEqual(['Bree']);
  expect(near(6978, /rivendell/i)).toEqual(['Rivendell']);
});
it('is found under the pointer, and signs go off it', () => {
  const g = gateMarks(land).find((q) => q.kind === 'arch')!;
  const cam = new Camera();
  cam.resize(800, 600, 1);
  cam.step({ x: g.x - 0.5, y: g.y - 0.5, zoom: 1.5 }, 0);
  const flat = (): number => 0;
  const p = cam.project(g.x, g.y, g.high / 2)!;
  expect(gateUnder(land, cam, flat, p.x, p.y)).toBe(g);
  expect(gateUnder(land, cam, flat, p.x + 1.2 * cam.scale, p.y)).toBeNull();
  expect(gateUnder(map, cam, flat, p.x, p.y)).toBeNull();
  const { aside } = besideGates(land, cam, flat);
  const [dx, dy] = aside(p.x, p.y, 10);
  expect(gateUnder(land, cam, flat, p.x + dx, p.y + dy)).toBeNull();
  expect(aside(p.x + 3 * cam.scale, p.y, 10)).toEqual([0, 0]);
});
it("Moria's western wall has nothing in it that one sees, and is a way in all the same", () => {
  expect(gateMarks(land).length - figuresOn(land).length).toBe(1);
  expect(gateOf(land, at(14967))?.name).toBe('Moria');
});
it('take room in the picture only, wherever the eye is', () => {
  // (A gate beside the eye once took a room millions of px wide: a gigabyte of rubbish in seconds.)
  const g = gateMarks(land).find((q) => q.kind === 'timber')!;
  let some = 0;
  for (let dx = -40; dx <= 40; dx += 0.5) for (let dy = -40; dy <= 40; dy += 0.5) {
    const cam = new Camera();
    cam.resize(800, 600, 1);
    cam.step({ x: g.x + dx, y: g.y + dy, zoom: 1.5 }, 0);
    besideGates(land, cam, () => 0).over((l, t, r, b) => {
      some++;
      expect(l >= 0 && t >= 0 && r <= 800 && b <= 600 && l < r && t < b).toBe(true);
    });
  }
  expect(some).toBeGreaterThan(100);
});
it('its top is found near and far, however the map is turned, and what is beside it is not', () => {
  const flat = (): number => 0;
  for (const g of figuresOn(land)) for (const zoom of [0.6, 1.5, 3]) for (const turn of [0, 240, 480, -240]) {
    const cam = new Camera();
    cam.resize(800, 600, 1);
    const v = { x: g.x - 0.5, y: g.y - 0.5, zoom };
    cam.step(v, 0);
    cam.turn(turn, 0);
    for (let i = 0; i < 200; i++) cam.step(v, 0.05);
    if (turn) expect(Math.abs(cam.yaw)).toBeGreaterThan(1);
    const top = cam.project(g.x, g.y, g.high * gateGrown(cam.scale) * 0.95)!;
    expect(gateUnder(land, cam, flat, top.x, top.y)).toBe(g);
    expect(gateUnder(land, cam, flat, top.x, top.y - cam.scale)).not.toBe(g);
    expect(gateUnder(land, cam, flat, top.x + 1.3 * cam.scale * gateGrown(cam.scale), top.y)).not.toBe(g);
  }
});
