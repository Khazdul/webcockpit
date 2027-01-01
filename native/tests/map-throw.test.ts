import { describe, expect, it } from 'vitest';
import { Hand, Throw } from '../core/map-throw';

const view = {};
const fling = (v: number, fps: number, turns = false): number[] => {
  const t = new Throw();
  const at = [0];
  if (!t.go(turns, v, 0, 0, view)) return at;
  for (let i = 1; t.on && i < 200; i++) at.push(at[at.length - 1]! + t.step((i * 1000) / fps, view)![0]);
  return at;
};
const far = (v: number, fps = 60, turns = false): number => fling(v, fps, turns).pop()!;

describe('a map that is thrown', () => {
  it('goes the farther the faster the hand was, and never far', () => {
    expect(far(0)).toBe(0);
    expect(far(50)).toBe(0);
    expect(far(250)).toBeLessThan(32);
    expect(far(700)).toBeGreaterThan(60);
    expect(far(1500)).toBeGreaterThan(100);
    expect(far(20000)).toBeLessThan(160);
    expect(far(1500, 60, true)).toBeLessThan(far(1500) * 0.55);
  });
  it('begins as fast as the hand, only slows, and rests within some half a second', () => {
    const at = fling(900, 60);
    const by = at.slice(1).map((x, i) => x - at[i]!);
    expect(by[0]!).toBeGreaterThan((900 / 60) * 0.75);
    expect(by[0]!).toBeLessThan(900 / 60);
    for (let i = 1; i < by.length; i++) expect(by[i]!).toBeLessThan(by[i - 1]!);
    expect(by[by.length - 1]!).toBeLessThan(0.25);
    expect(at.length / 60).toBeLessThan(0.62);
    expect(at[30]! / at[at.length - 1]!).toBeGreaterThan(0.97);
  });
  it('is at the same place at the same time with many pictures and with few', () => {
    const [a, b, c] = [fling(1200, 60), fling(1200, 30), fling(1200, 10)];
    for (let i = 1; i < 10; i++) expect(b[i]!).toBeCloseTo(a[i * 2]!, 6);
    expect(c[2]!).toBeCloseTo(a[12]!, 6);
  });
  it('stops when something else moves the view', () => {
    const t = new Throw();
    t.go(false, 900, 0, 0, view);
    expect(t.step(16, view)).not.toBeNull();
    expect(t.step(33, {})).toBeNull();
    expect(t.on).toBe(false);
  });
});

describe('the hand', () => {
  const drag = (ms: readonly number[], speed: number): Hand => {
    const h = new Hand();
    h.down();
    for (const t of ms) h.at(t, (t * speed) / 1000, 0);
    return h;
  };
  const even = Array.from({ length: 40 }, (_, i) => i * 8);
  it('is as fast as it was at the last, by its own times', () => {
    expect(drag(even, 800).speed(316)[0]).toBeCloseTo(800);
    expect(drag([0, 9, 41, 44, 80, 81, 110], 800).speed(115)[0]).toBeCloseTo(800);
    // Slow for long, then a jerk.
    const h = drag(even, 0);
    for (let t = 320; t <= 400; t += 8) h.at(t, (t - 320) * 1.5, 0);
    expect(h.speed(402)[0]).toBeGreaterThan(1300);
  });
  it('that was held still before it let go has no speed', () => {
    expect(drag(even, 800).speed(312 + 60)).toEqual([0, 0]);
    const h = drag(even, 800);
    h.down();
    expect(h.speed(313)).toEqual([0, 0]);
  });
});
