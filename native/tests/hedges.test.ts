import { expect, it } from 'vitest';
import { PARCEL_GLSL, orchard, parcelAt } from '../core/map3d/land/hedges';

it('a field without rooms is some rooms wide, with a hedge all round it and nowhere else', () => {
  let hedged = 0, orchards = 0;
  const seen = new Set<number>();
  for (let x = 0; x < 60; x += 0.25) for (let y = 0; y < 60; y += 0.25) {
    const p = parcelAt(x, y), q = parcelAt(x + 0.05, y);
    // (Over from one parcel to the next: only where a hedge stands.)
    if (Math.abs(p.of - q.of) > 1e-6) expect(Math.min(p.hedge, q.hedge)).toBeLessThan(0.08);
    if (p.hedge < 0.125) hedged++;
    if (orchard(p.of)) orchards++;
    seen.add(Math.round(p.of * 1e6));
  }
  expect(seen.size).toBeGreaterThan(150);
  expect(hedged / 57600).toBeLessThan(0.16);
  expect(orchards / 57600).toBeGreaterThan(0.1);
});
it('the paint goes by the same parcels', () => {
  const f = (n: number): number => n - Math.floor(n);
  const [, long, wide] = /\/ ([\d.]+)\), col = .*\/ ([\d.]+) \+ 0\.37 \* row\)/.exec(PARCEL_GLSL)!.map(Number) as [number, number, number];
  for (const [x, y] of [[3.2, 9.1], [-40.7, 12.3], [156.4, -68.2]] as const) {
    const row = Math.floor((0.88 * x + 0.47 * y + 0.45 * Math.sin(y * 0.61)) / long), col = Math.floor((0.88 * y - 0.47 * x + 0.45 * Math.sin(x * 0.53)) / wide + 0.37 * row);
    expect(parcelAt(x, y).of).toBeCloseTo(f(row * 0.7549 + col * 0.5698), 9);
  }
});
