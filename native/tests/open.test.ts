import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { inflateZlib, readMm2 } from '../../src/map/mm2';
import { LOAD_FLAGS } from '../../src/map/model';
import { bridgeAt } from '../core/map3d/land/crossing';
import { perils } from '../core/map3d/land/peril';
import { plunges } from '../core/map3d/land/flow';
import { RIFT, rifts } from '../core/map3d/land/rift';
import { BUILDING, OUTSIDE, inRock, worldOf } from '../core/map3d/world';

describe('rooms under the sky', async () => {
  const map = await readMm2(new Uint8Array(fs.readFileSync('public/map/arda.mm2')), inflateZlib);
  const o = worldOf(map);
  const gone = rifts(o);
  const all = Array.from({ length: map.roomCount }, (_, r) => r);

  it('every death trap looks like one: a drop, a fall, or a peril in the rock', () => {
    const traps = all.filter((r) => map.loadFlags[r]! >> LOAD_FLAGS.indexOf('deathtrap') & 1 && map.z[r] === 0);
    expect(traps.length).toBeGreaterThan(45);
    expect(traps.filter((r) => !(inRock(o.inside[r]!) ? perils(o)[r] : gone[r] || plunges(o, r))).map((r) => `${r} ${map.names[r]}`)).toEqual([]);
  });
  it('yards, gardens and glades have no house, and what is a house keeps it', () => {
    for (const r of [3583, 15189, 25881, 16089, 6901, 28595, 9239]) expect(o.inside[r], map.names[r]).toBe(OUTSIDE);
    for (const r of [1134, 1676, 3131, 4260, 14504, 15143, 18168, 21826, 22239, 27009]) expect(o.inside[r], map.names[r]).toBe(BUILDING);
    for (const r of [9360, 10928, 4310, 3644]) expect(o.inside[r], map.names[r]).not.toBe(OUTSIDE);
  });
  it('a bridge over a ravine has it under it, one over water has none', () => {
    for (const [r, way] of [[11229, RIFT.ALONG], [12605, RIFT.ACROSS], [23763, RIFT.ALONG], [27916, RIFT.ALONG], [24382, RIFT.ACROSS]] as const) {
      expect(gone[r], map.names[r]).toBe(way);
      expect(bridgeAt(o, r)?.north, map.names[r]).toBe(way === RIFT.ALONG);
    }
    for (const r of [14440, 25370]) { expect(gone[r]! & RIFT.DROP).toBe(RIFT.DROP); expect(bridgeAt(o, r)).toBeNull(); }
    for (const r of [3549, 6462, 26173, 21763]) expect(gone[r], map.names[r]).toBe(0);
  });
});
