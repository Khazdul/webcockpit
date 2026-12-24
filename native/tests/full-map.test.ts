import { describe, expect, it } from 'vitest';
import { type FullPlan, type FullView, plan } from '../core/full-map';
import type { Rect } from '../core/ui/svg';

const view = (w: number, h: number): FullView => ({ w, h, pad: 6, cell: { w: 8, h: 18, dpr: 2 } });
const apart = (a: Rect, b: Rect): boolean => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;

describe('what lies over the map in all of a window', () => {
  for (const [w, h] of [[1716, 1056], [900, 600], [3440, 1400]] as const)
    it(`in ${w} x ${h}: inside the window, nothing over anything else`, () => {
      const p: FullPlan = plan(view(w, h));
      const always = [p.own, p.group, p.clock, p.leave, p.fog, p.text, p.line];
      for (const [i, a] of [...always, p.cards, p.keys].entries()) {
        expect(a.x).toBeGreaterThanOrEqual(0);
        expect(a.y).toBeGreaterThanOrEqual(0);
        expect(a.x + a.w).toBeLessThanOrEqual(w);
        expect(a.y + a.h).toBeLessThanOrEqual(h);
        for (const b of always.slice(i + 1)) expect(apart(a, b)).toBe(true);
      }
      // The search, the cards and the legend are never over what always lies there.
      for (const a of [p.cards, p.keys]) for (const b of always) expect(apart(a, b)).toBe(true);
      expect(p.cards.w).toBeGreaterThan(200);
      expect(p.tall).toBeLessThan(p.text.y);
    });
});
