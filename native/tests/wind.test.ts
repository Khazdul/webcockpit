import { expect, test } from 'vitest';
import { Wind, gustAt, swaysAt } from '../core/map3d/land/wind';

test('a change of weather changes a pace, never a place', () => {
  const w = new Wind();
  for (let t = 0; t < 3600; t += 0.1) w.step(t, 0.3);
  const was = { ...w };
  w.step(3600, 1);
  w.step(3600.1, 1);
  expect(w.clouds - was.clouds).toBeLessThan(0.4);
  expect(w.gusts - was.gusts).toBeLessThan(0.6);
  expect((w.sails - was.sails + 2 * Math.PI) % (2 * Math.PI)).toBeLessThan(0.3);
  expect(w.sway - was.sway).toBeLessThan(0.3);
});

test('it never lies still, and blows harder in a storm', () => {
  const mean = (wind: number): number => {
    let sum = 0;
    for (let t = 0; t < 2000; t += 0.5) {
      const much = gustAt(t, wind);
      expect(much).toBeGreaterThan(0.25);
      expect(much).toBeLessThanOrEqual(1);
      sum += much;
    }
    return sum / 4000;
  };
  expect(mean(1)).toBeGreaterThan(mean(0.3) + 0.1);
});

test('how much it sways has a number for each weather, and goes softly from one to the next', () => {
  for (const [wind, much] of [[0.1, 0.45], [0.3, 0.5], [0.7, 0.42], [1, 0.42]] as const) expect(swaysAt(wind)).toBeCloseTo(much);
  for (let w = 0; w < 1; w += 0.01) expect(Math.abs(swaysAt(w + 0.01) - swaysAt(w))).toBeLessThan(0.02);
});

test('gusts come and go softly, and at no beat', () => {
  const l: number[] = [];
  for (let t = 0; t < 1200; t += 0.1) l.push(gustAt(t, 0.3));
  for (let i = 1; i < l.length; i++) expect(Math.abs(l[i]! - l[i - 1]!)).toBeLessThan(0.04);
  // How long it is from one height of it to the next: as uneven as weather.
  const tops = l.flatMap((v, i) => (v > (l[i - 1] ?? 9) && v >= (l[i + 1] ?? 9) ? [i / 10] : []));
  const gaps = tops.slice(1).map((v, i) => v - tops[i]!);
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  expect(Math.sqrt(gaps.reduce((a, b) => a + (b - mean) ** 2, 0) / gaps.length) / mean).toBeGreaterThan(0.25);
});
