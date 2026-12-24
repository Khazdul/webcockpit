import { describe, expect, it } from 'vitest';
import { type FullPlan, type FullView, plan } from '../core/full-map';

const view = (w: number, h: number): FullView => ({ w, h, pad: 6, cell: { w: 8, h: 18, dpr: 2 } });
const apart = (a: { x: number; y: number; w: number; h: number }, b: typeof a): boolean => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;

describe('what lies over the map in all of a window', () => {
  for (const look of ['corners', 'band'] as const)
    for (const [w, h] of [[1716, 1056], [900, 600], [3440, 1400]] as const)
      it(`${look} in ${w} x ${h}: inside the window, nothing over anything else`, () => {
        const p: FullPlan = plan(look, view(w, h));
        const parts = [p.own, p.group, p.clock, p.leave, p.text, p.line];
        for (const [i, a] of parts.entries()) {
          expect(a.x).toBeGreaterThanOrEqual(0);
          expect(a.y).toBeGreaterThanOrEqual(0);
          expect(a.x + a.w).toBeLessThanOrEqual(w);
          expect(a.y + a.h).toBeLessThanOrEqual(h);
          for (const b of parts.slice(i + 1)) expect(apart(a, b)).toBe(true);
        }
        expect(p.tall).toBeLessThan(p.text.y);
      });
});
