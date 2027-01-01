import fs from 'node:fs';
import { expect, it } from 'vitest';
import { inflateZlib, readMm2 } from '../../src/map/mm2';
import { ferryOf, stageAt } from '../core/map3d/land/crossing';
import { Placing } from '../core/map3d/land/dusk/place';
import { Grown } from '../core/map3d/land/grow';
import { whole } from '../core/map3d/slow';
import { worldOf } from '../core/map3d/world';

it('what is set out among the trees takes none of them away, and the White Ship is a ship', async () => {
  const map = await readMm2(new Uint8Array(fs.readFileSync('public/map/arda.mm2')), inflateZlib);
  const o = worldOf(map);
  const grown = new Grown(o, false);
  whole(grown.grow());
  const trees = [...grown.places('oak')].length;
  const placing = new Placing(o, grown);
  whole(placing.all());
  expect(trees).toBeGreaterThan(1000);
  expect(grown.of('oak').data.length / 8).toBe(trees);
  expect([...grown.ship.values()].sort()).toEqual(['aft', 'deck', 'deck', 'fore', 'mid', 'quay']);
  // A ferry floats, though the map has no water by it; what floats is no house.
  expect([...grown.ferries].map((r) => ferryOf(o, r)).sort()).toEqual(['ferry', 'ropeferry', 'skiff', 'skiff', 'skiff', 'skiff', 'skiff', 'skiff']);
  // The boat to Avallone is three rooms in the map, and one boat between two landing stages.
  expect([...grown.ferries].filter((r) => stageAt(o, r) >= 0).map((r) => [map.names[r], stageAt(o, r)]).sort()).toEqual([['Ferry at Alqualonde', 2], ['Ferry at Avallone', 0]]);
  for (const r of [...grown.ferries, ...grown.ship.keys()]) expect(grown.home(r)).toBe(false);
}, 60_000);
