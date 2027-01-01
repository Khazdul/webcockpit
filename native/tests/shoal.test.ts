// Which water can be waded (land/shoal.ts): every kind of map goes by the same word of the map file.
import { readFileSync } from 'node:fs';
import { beforeAll, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import { whole } from '../core/map3d/slow';
import { wadeOf } from '../core/map3d/land/shoal';
import { T, type World, worldOf } from '../core/map3d/world';

let o: World;
let wade: Uint8Array;
beforeAll(async () => {
  o = worldOf(await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2'))));
  wade = whole(wadeOf(o));
});

it('says of every room in the water whether one must swim there', () => {
  const n = { [T.SHALLOW]: 0, [T.WATER]: 0 };
  for (let c = 0; c < wade.length; c++) {
    const r = o.room[c]!;
    if (r < 0) continue;
    const t = o.map.terrain[r]!;
    if (t === T.SHALLOW) (expect(wade[c], o.map.names[r]).toBe(255), n[T.SHALLOW]++);
    else if (t === T.WATER || t === T.RAPIDS || t === T.UNDERWATER) (expect(wade[c], o.map.names[r]).toBe(0), n[T.WATER]++);
  }
  expect(n[T.SHALLOW]).toBeGreaterThan(600);
  expect(n[T.WATER]).toBeGreaterThan(1500);
});
it('lets a shore be as the water beside it', () => {
  const at = (x: number, y: number): number => wade[(y - o.y0) * o.w + x - o.x0]!;
  const old = o.map.names.indexOf('A Ford in the River Bruinen');
  const [x, y] = [o.map.x[old]!, o.map.y[old]!];
  // The road on its west side has the ford beside it and deep water at its corners.
  expect(at(x, y)).toBe(255);
  expect(at(x, y + 1)).toBe(0);
  expect(at(x - 1, y)).toBeGreaterThan(0);
  expect(at(x - 1, y)).toBeLessThan(255);
  expect(at(x - 4, y + 4)).toBe(0);
});
it('tells only of those that are asked for', () => {
  expect(whole(wadeOf(o, undefined, () => false)).some((v) => v > 0)).toBe(false);
});
