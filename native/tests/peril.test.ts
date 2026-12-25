import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { inflateZlib, readMm2 } from '../../src/map/mm2';
import { LOAD_FLAGS } from '../../src/map/model';
import { MARK, PERIL, gapes, perils } from '../core/map3d/land/peril';
import { HALL, inRock, worldOf } from '../core/map3d/world';

describe('what kills in the rock', async () => {
  const map = await readMm2(new Uint8Array(fs.readFileSync('public/map/arda.mm2')), inflateZlib);
  const o = worldOf(map);
  const marks = perils(o);
  const traps = Array.from({ length: map.roomCount }, (_, r) => r).filter((r) => map.loadFlags[r]! >> LOAD_FLAGS.indexOf('deathtrap') & 1 && inRock(o.inside[r]!));

  it('every death trap in the rock is marked, and none is a hall', () => {
    expect(traps.length).toBeGreaterThan(25);
    expect(traps.filter((r) => !marks[r] || o.inside[r] === HALL)).toEqual([]);
  });
  it('is what its words say', () => {
    const is = (r: number): number => marks[r]! & 3;
    for (const r of [16998, 16999, 18097, 18103, 22172]) expect(is(r), map.names[r]).toBe(PERIL.DEPTH);
    for (const r of [670, 17868, 18504, 18542, 26041, 26046]) expect(is(r), map.names[r]).toBe(PERIL.LAVA);
    for (const r of [28580, 10928]) expect(is(r), map.names[r]).toBe(PERIL.WATER);
    expect(marks[9360]).toBe(MARK | PERIL.FALLEN);
  });
  it('a bridge over it is a bridge, the way its ways go', () => {
    expect(marks[16835]).toBe(MARK | PERIL.DEPTH | 4);
    expect(marks[17867]! & 3).toBe(PERIL.LAVA);
    expect(marks[669]! & 3).toBe(PERIL.LAVA);
  });
  it('nobody else loses the floor', () => {
    const others = marks.reduce((l: number[], m, r) => (gapes(m) && !traps.includes(r) ? [...l, r] : l), []);
    expect(others.length).toBeLessThan(20);
    for (const r of others) expect(map.names[r]).toMatch(/lava|bridge|platform/i);
  });
});
