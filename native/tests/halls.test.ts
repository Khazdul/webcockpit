import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import type { MapData } from '../../src/map/model';
import { rockiness } from '../core/map3d/halls';
import { COVERED, MOUND } from '../core/map3d/earth';
import { FLOOR, PAVED, floorOf, hallCell, isHall, paved, pillarsOf } from '../core/map3d/land/hall';
import { BUILDING, CAVE, HALL, T, type World, worldOf } from '../core/map3d/world';

let map: MapData;
let o: World;
beforeAll(async () => {
  map = await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2')));
  o = worldOf(map);
});
const of = (name: string): number[] => {
  const all = [...map.names.keys()].filter((r) => map.names[r] === name);
  expect(all.length, name).toBeGreaterThan(0);
  return all;
};
const kinds = (name: string): number[] => [...new Set(of(name).map((r) => o.inside[r]!))];

describe('halls in the rock', () => {
  it('the Halls of Mandos lie in it, though no way leads there', () => {
    expect(kinds('Halls of Mandos')).toEqual([HALL]);
  });
  it('a name and words speak for the rock or for a house', () => {
    expect(rockiness('Dungeon Cell', '', '')).toBeGreaterThan(1);
    expect(rockiness('A Hobbit Hole', '', '')).toBeGreaterThan(1);
    expect(rockiness('A Large Hall', 'Moria', '')).toBeGreaterThan(1);
    expect(rockiness('A Farmhouse', '', 'Large windows let in the light.')).toBeLessThan(-1);
    // (An inn dug out of nothing is an inn.)
    expect(rockiness('The Mine Inn', '', '')).toBeLessThan(0);
  });
  it('takes in Moria, Goblin-town, the smials and the dwarves of Ered Luin', () => {
    for (const n of ['The Royal Antechamber', 'Obsidian Hall', 'A Ceremonial Hall', 'Chamber of Mazarbul', 'Slave Pits', 'Deserted Smial']) expect(kinds(n), n).toEqual([HALL]);
  });
  it('and a road in Moria, that has no sky', () => {
    expect(of('The Copper Road').some((r) => map.terrain[r] === T.ROAD && o.inside[r] === HALL)).toBe(true);
  });
  it('leaves houses, towers and castles as they are', () => {
    expect(kinds("Durin's Tower")).not.toContain(HALL);
    for (const n of ['The Common Room', 'Banqueting Hall']) if (map.names.includes(n)) expect(kinds(n), n).not.toContain(HALL);
    const [halls, houses] = [HALL, BUILDING].map((k) => o.inside.filter((v) => v === k).length);
    expect(halls).toBeGreaterThan(1200);
    expect(halls).toBeLessThan(1700);
    expect(houses).toBeGreaterThan(1200);
  });
  it('touches no cave', () => {
    for (let r = 0; r < map.roomCount; r++) if (map.terrain[r] === T.CAVERN || map.terrain[r] === T.TUNNEL) expect(o.inside[r]).toBe(CAVE);
  });
});

describe('what lies over it', () => {
  const over = (name: string): number[] => [...new Set(of(name).filter((r) => o.inside[r] === HALL).map((r) => o.earth[r]!))];
  it('is a green mound over a hobbit\'s hole, all through', () => {
    for (const n of ['Bag End', "Twofoot's House", 'A Poor Smial', 'Deserted Smial', 'Inside Brandy Hall']) expect(over(n), n).toEqual([MOUND]);
  });
  it('is the ground as it was over cellars and tunnels in a field or a town', () => {
    for (const n of ['Entrance of the Sewer', 'Littered Cellar', 'Inside the Cairn']) expect(over(n), n).toContain(COVERED);
  });
  it('is rock over Moria and Goblin-town, and nothing over a house or under the sky', () => {
    for (const n of ['The Royal Antechamber', 'Obsidian Hall', 'Lore Stairs', 'Slave Pits', 'The Copper Road']) expect(over(n), n).toEqual([0]);
    for (let r = 0; r < map.roomCount; r++) if (o.earth[r]) expect(o.inside[r]).toBeGreaterThanOrEqual(CAVE);
  });
});

describe('how a hall looks', () => {
  it('has the floor its name says, one all through a smial, and pillars that leave the middle open', () => {
    expect(floorOf(o, of('Obsidian Hall')[0]!)).toBe(FLOOR.DARK);
    expect(floorOf(o, of('Deserted Smial')[0]!)).toBe(FLOOR.BOARDS);
    const all = [...map.names.keys()].filter((r) => o.inside[r] === HALL);
    expect(all.some((r) => pillarsOf(o, r, 0.2).length > 0)).toBe(true);
    for (const r of all) {
      for (const [x, y] of pillarsOf(o, r, 0.2)) expect(Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5))).toBeGreaterThan(0.2);
      const k = hallCell(o, r, 0.2);
      expect(k).toBeGreaterThanOrEqual(64);
      expect(k).toBeLessThan(256);
    }
    expect(hallCell(o, map.terrain.indexOf(T.CAVERN), 0)).toBe(0);
  });
});

// The one thing that hangs on names of this map alone (land/hall.ts, PAVED).
describe('First Hall and Durin\'s Way', () => {
  it('are in the map by those names: when this fails the map file was changed, and PAVED must follow it or go', () => {
    const all = [...map.names.keys()];
    expect(all.filter((r) => PAVED.hall.test(map.names[r]!)).length, 'no room is called First Hall of Moria any more').toBeGreaterThan(0);
    expect(all.filter((r) => PAVED.way.test(map.names[r]!)).length, "no room is called Durin's Way any more").toBeGreaterThan(0);
  });
  it('are paved on the landscape, and nothing else is that the map calls a cave', () => {
    const laid = [...map.names.keys()].filter((r) => paved(o, r));
    expect(new Set(laid.map((r) => map.names[r]))).toEqual(new Set(['First Hall of Moria', "Durin's Way", "Bend in Durin's Way"]));
    for (const r of laid) {
      expect(o.inside[r]).toBe(CAVE); // (as before for the other looks, the signs and the stairs)
      expect(hallCell(o, r, 0.2)).toBeGreaterThanOrEqual(64);
      expect(floorOf(o, r)).not.toBe(FLOOR.BOARDS);
    }
    expect([...map.names.keys()].filter((r) => isHall(o, r) && o.inside[r] !== HALL).length).toBe(laid.length);
  });
  it('are caves like the rest in a map without the names, and nothing breaks', () => {
    const other = { ...o, map: { ...map, names: map.names.map((n) => (/First Hall|Durin's Way/.test(n) ? 'A Long Tunnel' : n)) } } as World;
    for (let r = 0; r < map.roomCount; r++) if (paved(o, r)) expect(isHall(other, r) || hallCell(other, r, 0.2) !== 0).toBe(false);
  });
});
