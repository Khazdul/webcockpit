// The way the picture goes over to a place far away (core/map3d/leap.ts).
import { expect, it } from 'vitest';
import { overAt } from '../core/map3d/leap';

it('one picture goes evenly over into the other', () => {
  expect([overAt(0), overAt(0.5), overAt(1)]).toEqual([1, 0.5, 0]);
  for (let t = 0; t < 1; t += 0.05) {
    const step = overAt(t) - overAt(t + 0.05);
    expect(step).toBeGreaterThan(0);
    expect(step).toBeLessThan(0.08);
  }
});
