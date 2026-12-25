import { expect, test } from 'vitest';
import { Wind, gustAt } from '../core/map3d/land/wind';

test('a change of weather changes a pace, never a place', () => {
  const w = new Wind();
  for (let t = 0; t < 3600; t += 0.1) w.step(t, 0.3, false);
  const was = { ...w };
  w.step(3600, 1, false);
  w.step(3600.1, 1, false);
  expect(w.clouds - was.clouds).toBeLessThan(0.4);
  expect(w.gusts - was.gusts).toBeLessThan(0.6);
  expect((w.sails - was.sails + 2 * Math.PI) % (2 * Math.PI)).toBeLessThan(0.3);
});

test('in fair weather a wood is still more than half of the time, and says when it will move; in a storm it never is', () => {
  const share = (wind: number, calm: boolean): number => {
    let on = 0;
    for (let t = 0; t < 4200; t += 0.5) {
      const [much, next] = gustAt(t, wind, calm);
      expect(much > 0 && next > 0).toBe(false);
      if (!next) on++;
      else expect(gustAt(t + next + 0.6, wind, calm)[1]).toBe(0);
    }
    return on / 8400;
  };
  expect(share(0.3, false)).toBeGreaterThan(0.4);
  expect(share(0.3, false)).toBeLessThan(0.65);
  expect(share(0.3, true)).toBeLessThan(0.4);
  expect(share(1, false)).toBe(1);
});

test('a gust comes and goes softly', () => {
  for (let t = 0; t < 200; t += 0.1) expect(Math.abs(gustAt(t + 0.1, 0.3, false)[0] - gustAt(t, 0.3, false)[0])).toBeLessThan(0.08);
});
