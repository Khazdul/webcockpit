import fs from 'node:fs';
import { expect, it } from 'vitest';
import { inflateZlib, readMm2 } from '../../src/map/mm2';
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
  expect([...grown.ship.values()].sort()).toEqual(['deck', 'deck', 'mid', 'quay']);
}, 60_000);
