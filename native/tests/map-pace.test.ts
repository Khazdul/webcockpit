import { describe, expect, it } from 'vitest';
import { LEAST, Pace } from '../core/map3d/pace';

/** A card that needs `all` ms for a picture with all its dots, for `n` pictures; `fixed`: so much of that whatever the dots. */
const run = (p: Pace, all: number, n = 60, fixed = 0.45): number[] => Array.from({ length: n }, () => {
  const ms = all * (fixed + (1 - fixed) * p.coarse ** 2);
  p.took(ms);
  return ms;
});

describe('the pace of a moving map', () => {
  it('leaves a quick card alone', () => {
    const p = new Pace();
    run(p, 9);
    expect(p.coarse).toBe(1);
  });
  it('finds within a few pictures how coarse it must be, and stays there', () => {
    const p = new Pace();
    expect(run(p, 21, 4).at(-1)).toBeLessThan(15);
    const at = p.coarse;
    run(p, 21);
    expect(p.coarse).toBe(at);
    expect(at).toBeGreaterThan(LEAST);
  });
  it('comes out right too where more or less of the time goes by the dots', () => {
    for (const fixed of [0.34, 0.62]) {
      const p = new Pace();
      expect(run(p, 19, 60, fixed).at(-1)).toBeLessThan(15.5);
      expect(p.coarse).toBeGreaterThan(0.55);
    }
  });
  it('is not moved by one slow picture, never goes under the least, and comes back', () => {
    const p = new Pace();
    p.took(11);
    p.took(60);
    p.took(11);
    expect(p.coarse).toBe(1);
    run(p, 200);
    expect(p.coarse).toBe(LEAST);
    run(p, 9, 200);
    expect(p.coarse).toBe(1);
  });
});
