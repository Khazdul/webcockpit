// What the ground is like, land by land (land/soil.ts).
import { readFileSync } from 'node:fs';
import { beforeAll, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import { landNamed } from '../core/map3d/atlas';
import { LANDS } from '../core/map3d/atlas-lands';
import { whole } from '../core/map3d/slow';
import { SOILS, type Soil, soilOf } from '../core/map3d/land/soil';
import { type World, worldOf } from '../core/map3d/world';

let o: World;
let soil: Soil;
beforeAll(async () => {
  o = worldOf(await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2'))));
  soil = whole(soilOf(o));
});
const of = (c: number, k: number): number => soil.sheets[k >> 2]![c * 4 + (k & 3)]!;
/** The mean of a soil over the rooms of a land. */
const mean = (id: string, k: number): number => {
  const l = landNamed(id);
  const cells = [...o.room.keys()].filter((c) => o.room[c]! >= 0 && o.atlas.land[o.room[c]!] === l);
  return cells.reduce((s, c) => s + of(c, k), 0) / cells.length / 255;
};

it('gives a land the ground the atlas says', () => {
  for (const [id, ground] of [['dol-guldur', 'blighted'], ['south-downs', 'downs'], ['rohan', 'prairie'], ['shire', 'farmland'], ['mirkwood', 'needle litter'], ['midgewater', 'marsh']] as const) {
    expect(LANDS[landNamed(id)]!.ground).toBe(ground);
    expect(mean(id, SOILS.indexOf(ground)), id).toBeGreaterThan(0.6);
  }
  // A meadow is what is left.
  expect(Math.max(...SOILS.map((_, k) => mean('anduin', k)))).toBeLessThan(0.15);
});
it('has no more than there is room for, and goes over from land to land without a step', () => {
  let [over, step] = [0, 0];
  for (let c = 0; c < o.w * o.h - 1; c++) {
    let sum = 0;
    for (let k = 0; k < SOILS.length; k++) {
      sum += of(c, k);
      if ((c + 1) % o.w) step = Math.max(step, Math.abs(of(c, k) - of(c + 1, k)));
    }
    over = Math.max(over, sum);
  }
  expect(over).toBeLessThan(262); // (each is rounded)
  expect(step).toBeLessThan(70);
});
it('lets no flowers grow in ash and needles', () => {
  const flowers = SOILS.length + 3;
  expect(mean('dol-guldur', flowers)).toBeLessThan(0.2);
  expect(mean('anduin', flowers)).toBeGreaterThan(0.85);
});
