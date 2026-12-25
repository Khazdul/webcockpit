import fs from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import type { MapData } from '../../src/map/model';
import { inflateZlib, readMm2 } from '../../src/map/mm2';
import { landOf } from '../core/map3d/atlas';
import { burns } from '../core/map3d/land/crossing';
import { deepsOf } from '../core/map3d/land/dusk/deep';
import { dripsIn } from '../core/map3d/land/live';
import { KIND, LOOKS, SHINE, kindOf, lookOf, shineOf } from '../core/map3d/land/rock';
import { CAVE, type World, inRock, worldOf } from '../core/map3d/world';

let map: MapData;
let o: World;
beforeAll(async () => {
  map = await readMm2(new Uint8Array(fs.readFileSync(new URL('../../public/map/arda.mm2', import.meta.url))), inflateZlib);
  o = worldOf(map);
}, 60000);
const caves = (): number[] => Array.from({ length: map.roomCount }, (_, r) => r).filter((r) => map.z[r] === 0 && o.inside[r] === CAVE);

describe('the rock and its light', () => {
  it('has room in a cell for every look, and beside it for the colours of its things', () => {
    expect(LOOKS).toBeLessThanOrEqual(29);
    for (let r = 0; r < map.roomCount; r++) if (map.z[r] === 0 && inRock(o.inside[r]!)) expect(lookOf(o, r)).toBeLessThan(LOOKS);
  });
  it('tells the lands apart', () => {
    const of = (id: string): Set<number> => new Set(caves().filter((r) => landOf(o.atlas, r).id === id).map((r) => lookOf(o, r)));
    const [moria, goblins, trolls, mirkwood] = ['moria', 'goblin-town', 'warrens', 'mirkwood'].map(of) as [Set<number>, Set<number>, Set<number>, Set<number>];
    for (const a of [goblins, trolls, mirkwood]) for (const l of a) expect(moria.has(l) && l === lookOf(o, caves().find((r) => landOf(o.atlas, r).id === 'moria')!)).toBe(false);
    expect(caves().some((r) => kindOf(o, r) === KIND.laid)).toBe(true);
  });
  it('has light only where the words say so', () => {
    const lit = caves().filter((r) => shineOf(o, r) !== SHINE.NONE);
    expect(lit.length).toBeGreaterThan(200);
    expect(lit.length).toBeLessThan(400);
    for (const r of lit) if (shineOf(o, r) === SHINE.FIRE || shineOf(o, r) >= SHINE.TORCH) expect(burns(map, r)).not.toBeNull();
  });
  it('asks for no picture between two drops', () => {
    expect(dripsIn([], 100)).toBe(Infinity);
    const seen = Array.from({ length: 2000 }, (_, i) => dripsIn([0.3], i / 100));
    expect(seen.filter((v) => v === 0).length / seen.length).toBeLessThan(0.25);
    const from = seen.findIndex((v) => v > 0);
    expect(dripsIn([0.3], from / 100 + seen[from]! / 1000 + 0.001)).toBe(0);
  });
  it('reads what lies there', () => {
    expect(deepsOf('Dark Cave', 'Cobwebs hang from the roof, and the bones of a goat lie in a corner.')).toEqual(['web', 'skeleton']);
    expect(deepsOf('Deep Tunnel', 'You are at the roots of the mountains.')).toEqual([]);
    expect(deepsOf('Mine', 'Rusty rails lead east, past a mine cart and some rubble.')).toEqual(['cart', 'rails', 'rubble']);
  });
});
