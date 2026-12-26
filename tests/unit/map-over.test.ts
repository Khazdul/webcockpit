import { expect, it } from 'vitest';
import { ribbon, threadOf } from '../../src/map/render/over';

it('draws a line through the rooms, its corners rounded', () => {
  const line = threadOf([[0, 0, 0], [0, 1, 0], [1, 1, 0], [9, 1, 0]]);
  expect(line[0]!.p).toEqual([0, 0, 0]);
  expect(line.at(-1)).toEqual({ p: [9, 1, 0], s: 10 });
  expect(line.some((q) => q.p[0] === 0 && q.p[1] === 1)).toBe(false);
  const v = ribbon(line);
  expect(v).toHaveLength((line.length - 1) * 6 * 8);
  expect(v.every(Number.isFinite)).toBe(true);
  // Straight up: no length on the map, and no holes in the numbers.
  expect(ribbon(threadOf([[0, 0, 0], [0, 0, 1], [0, 1, 1]])).every(Number.isFinite)).toBe(true);
});
