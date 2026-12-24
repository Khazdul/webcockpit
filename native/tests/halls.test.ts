import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import type { MapData } from '../../src/map/model';
import { rockiness } from '../core/map3d/halls';
import { COVERED, MOUND } from '../core/map3d/earth';
import { FLOOR, floorOf, hallCell, pillarsOf } from '../core/map3d/land/hall';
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
