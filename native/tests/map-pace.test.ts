import { describe, expect, it } from 'vitest';
import { EVEN, Even, LEAST, Pace } from '../core/map3d/pace';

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

describe('one sharpness, in movement and at rest', () => {
  /** Moves for `n` pictures on a card that needs `all` ms for one with all its dots; what each was drawn with. */
  const go = (e: Even, all: number, n = 120, wakes = 1): number[] => (e.begins(), Array.from({ length: n }, (_, i) => {
    e.took(all * (i < 5 ? wakes : 1) * (0.45 + 0.55 * e.coarse ** 2));
    return e.coarse;
  }));
  it('leaves a quick card alone, also when it wakes slowly each time', () => {
    const e = new Even();
    for (let i = 0; i < 50; i++) go(e, 10, 40, 4);
    expect(e.coarse).toBe(1);
  });
  it('comes to what there is time for in small steps, and stays there from one movement to the next', () => {
    const e = new Even(), first = go(e, 20);
    for (let i = 1; i < first.length; i++) expect(first[i - 1]! - first[i]!).toBeLessThan(0.016);
    expect(20 * (0.45 + 0.55 * e.coarse ** 2)).toBeLessThan(15.5);
    const at = e.coarse;
    for (let i = 0; i < 50; i++) for (const c of go(e, 20 + (i % 5) - 2, 40, 3)) expect(c).toBeCloseTo(at, 5);
  });
  it('never goes under its least; and gets its dots back slowly when there is plenty of time', () => {
    const e = new Even();
    go(e, 60);
    expect(e.coarse).toBe(EVEN);
    expect(Math.max(...go(e, 8, 100))).toBe(EVEN);
    const back = go(e, 8, 4000);
    for (let i = 1; i < back.length; i++) expect(back[i]! - back[i - 1]!).toBeLessThan(0.0021);
    expect(e.coarse).toBe(1);
  });
  it('draws about as many dots when the picture gets another size', () => {
    const e = new Even();
    go(e, 17);
    const was = e.coarse;
    e.sized(1.2);
    expect(e.coarse ** 2 * 1.2).toBeCloseTo(was ** 2, 5);
    e.sized(0.1);
    expect(e.coarse).toBe(1);
  });
});
