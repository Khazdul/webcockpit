import { describe, expect, it } from 'vitest';
import { anyFloor, floorFs } from '../core/map3d/land/dusk/ground';

/** The one-line functions of the ground's shader, as they stand there, reckoned here. */
const src = floorFs(new Proxy({}, { get: () => '' }) as Parameters<typeof floorFs>[0], anyFloor(false));
const smoothstep = (a: number, b: number, x: number): number => ((x = Math.min(1, Math.max(0, (x - a) / (b - a)))), x * x * (3 - 2 * x));
const fn = (name: string): ((...of: number[]) => number) => {
  const [, args, body] = new RegExp(`^float ${name}\\(([^)]*)\\) \\{ return (.*); \\}$`, 'm').exec(src)!;
  const f = new Function('smoothstep', ...args!.split(',').map((a) => a.trim().split(' ')[1]!), `return ${body}`);
  return (...of) => f(smoothstep, ...of) as number;
};

describe('a cobbled street', () => {
  const [paved, verge] = [fn('paved'), fn('verge')];
  const some = [0.25, 0.4, 0.5, 0.6, 0.75];
  it('is stone all over where it is wholly paved, but for the joints', () => {
    for (const n of some) for (const n2 of some) expect(paved(1, 0.6, n, n2)).toBeGreaterThan(0.99);
  });
  it('is bare ground where nothing is paved, whatever the noise says', () => {
    for (const n of some) for (const n2 of some) expect(paved(0, 1, n, n2)).toBe(0);
    for (const n2 of some) expect(verge(0, n2)).toBeLessThan(0.1);
  });
  it('ends stone by stone, with grass outside the last of them', () => {
    const last = (high: number): number => [...Array(101).keys()].map((i) => i / 100).find((m) => paved(m, high, 0.5, 0.5) > 0.5)!;
    expect(last(0.9)).toBeLessThan(last(0.3) - 0.15);
    expect(verge(last(0.9), 0.5)).toBeGreaterThan(0.95);
  });
});
