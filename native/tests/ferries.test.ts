import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import { OVER, crossingsOf } from '../core/map3d/parchment/crossing';
import { type World, worldOf } from '../core/map3d/world';

let o: World;
let over: Map<number, number>;
beforeAll(async () => {
  o = worldOf(await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2'))));
  const go = crossingsOf(o);
  let at = go.next();
  while (!at.done) at = go.next();
  over = at.value;
});

describe('ferries on the parchment', () => {
  it('are boats also in a harbour that the map has no water for, with a stage at each quay', () => {
    for (const name of ['Ferry at Alqualonde', 'Aboard the Ferry', 'Ferry at Avallone']) {
      const r = o.map.names.indexOf(name);
      expect(r, name).toBeGreaterThanOrEqual(0);
      expect((over.get(r) ?? 0) & 7, name).toBe(name === 'Aboard the Ferry' ? OVER.ferry : OVER.wood);
    }
  });
});
