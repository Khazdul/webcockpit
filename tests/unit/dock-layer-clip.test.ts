// Stage 82 part B: the joints' staircase mitre and the glass reach under a
// later neighbouring dock (dock-layer.ts `armClip`, `reachUnder`).
import { describe, expect, it } from 'vitest';
import { SURFACE_REACH, armClip, reachUnder } from '../../src/layout/dock-layer';

/** The device pixels (column, row) a polygon of axis-parallel edges in CSS px covers, by their centres. */
function covered(clip: string, n: number, dpr: number): Set<string> {
  const pts = [...clip.matchAll(/(-?[\d.]+)px (-?[\d.]+)px/g)].map((m) => [Number(m[1]) * dpr, Number(m[2]) * dpr] as const);
  const inside = (x: number, y: number): boolean => {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i]!;
      const [xj, yj] = pts[j]!;
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  };
  const out = new Set<string>();
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (inside(x + 0.5, y + 0.5)) out.add(`${x},${y}`);
  return out;
}

describe('armClip staircase', () => {
  const joints = [
    { corner: 'tl', j: { dx: -1 as -1 | 1, dy: -1 as -1 | 1, kind: 'convex' as const }, arms: ['e', 's'] as const },
    { corner: 'tr', j: { dx: 1 as -1 | 1, dy: -1 as -1 | 1, kind: 'convex' as const }, arms: ['w', 's'] as const },
    { corner: 'bl', j: { dx: -1 as -1 | 1, dy: 1 as -1 | 1, kind: 'convex' as const }, arms: ['n', 'e'] as const },
    { corner: 'br', j: { dx: 1 as -1 | 1, dy: 1 as -1 | 1, kind: 'convex' as const }, arms: ['n', 'w'] as const },
    { corner: 'br concave', j: { dx: 1 as -1 | 1, dy: -1 as -1 | 1, kind: 'concave' as const }, arms: ['n', 'e'] as const },
  ];
  for (const { corner, j, arms } of joints)
    for (const [n, dpr] of [[10, 1], [20, 2], [13, 1.25], [1, 1]] as const)
      it(`${corner}: the two arms share the ${n} × ${n} box, every pixel wholly in one (dpr ${dpr})`, () => {
        const a = covered(armClip(j, arms[0], n, dpr), n, dpr);
        const b = covered(armClip(j, arms[1], n, dpr), n, dpr);
        expect(a.size + b.size).toBe(n * n);
        for (const p of a) expect(b.has(p)).toBe(false);
        // Every vertex on the device grid.
        for (const m of armClip(j, arms[0], n, dpr).matchAll(/(-?[\d.]+)px/g)) {
          const v = Number(m[1]) * dpr;
          expect(Math.abs(v - Math.round(v))).toBeLessThan(1e-3);
        }
      });

  it('without a size: the straight diagonal, as before', () => {
    expect(armClip({ dx: -1, dy: -1, kind: 'convex' }, 'e')).toMatch(/^polygon\(100% 100%, .*%\)$/);
    expect(armClip({ dx: 1, dy: 1, kind: 'convex' }, 'n')).toMatch(/^polygon\(0% 0%, /);
  });
});

describe('reachUnder', () => {
  const left = { id: 'left' as const, px: { x: 0, y: 0, w: 310, h: 722 } };
  const top = { id: 'top' as const, px: { x: 310, y: 0, w: 940, h: 133 } };
  const bottom = { id: 'bottom' as const, px: { x: 0, y: 722, w: 1600, h: 178 } };
  it('reaches only toward a dock painted after it, on the side they share', () => {
    expect(reachUnder(left, [top, bottom])).toEqual({ l: 0, t: 0, r: SURFACE_REACH, b: SURFACE_REACH });
    expect(reachUnder(top, [bottom])).toEqual({ l: 0, t: 0, r: 0, b: 0 });
    expect(reachUnder(bottom, [])).toEqual({ l: 0, t: 0, r: 0, b: 0 });
  });
  it('corners alone do not count', () => {
    const tr = { id: 'right' as const, px: { x: 310, y: 722 - 50, w: 100, h: 50 } };
    expect(reachUnder({ id: 'left', px: { x: 0, y: 0, w: 310, h: 672 } }, [tr])).toEqual({ l: 0, t: 0, r: 0, b: 0 });
  });
});
