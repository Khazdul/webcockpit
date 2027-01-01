// Where the small rider is firm (map3d/no-ride.ts): where one could ride up to a room that takes no mounts.
import { expect, it } from 'vitest';
import { isNews } from '../core/map3d/no-ride';
import { BUILDING, OUTSIDE } from '../core/map3d/world';
import type { MapData } from '../../src/map/model';

/** Rooms in a row, each with a way east to the next one. */
const row = (ridable: number[], terrain: number[]): MapData => {
  const outStart: number[] = [];
  const outTo: number[] = [];
  ridable.forEach((_, r) => {
    for (let d = 0; d < 7; d++) {
      outStart.push(outTo.length);
      if (d === 2 && r + 1 < ridable.length) outTo.push(r + 1);
      if (d === 3 && r > 0) outTo.push(r - 1);
    }
  });
  outStart.push(outTo.length);
  return { ridable, terrain, outStart, outTo } as unknown as MapData;
};
it('is news at the edge of a wood without mounts, not in the middle of it', () => {
  const o = { map: row([0, 2, 2, 2], [3, 4, 4, 4]), inside: new Uint8Array(4).fill(OUTSIDE) };
  expect([0, 1, 2, 3].map((r) => isNews(o, r))).toEqual([false, true, false, false]);
});
it('is news on a road, and never in a house', () => {
  const o = { map: row([2, 2, 1, 2], [11, 4, 3, 1]), inside: Uint8Array.of(OUTSIDE, OUTSIDE, OUTSIDE, BUILDING) };
  expect([0, 1, 2, 3].map((r) => isNews(o, r))).toEqual([true, true, false, false]);
});
it('is never news in water that must be swum: it says so by itself', () => {
  const o = { map: row([1, 2, 1, 2, 1, 2], [3, 8, 3, 9, 3, 7]), inside: new Uint8Array(6).fill(OUTSIDE) };
  expect([1, 3, 5].map((r) => isNews(o, r))).toEqual([false, false, true]);
});
