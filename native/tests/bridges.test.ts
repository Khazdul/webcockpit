import { describe, expect, it } from 'vitest';
import { SPAN, STYLES, rise } from '../core/map3d/land/crossing';
import { spanModel } from '../core/map3d/land/dusk/bridges';

const WHAT = [...STYLES.filter((s) => s !== 'road'), 'road-from', 'road-mid', 'road-to', 'road-to-worn', 'pier', 'mole', 'stumps', 'ferry', 'ropeferry', 'skiff', 'greyship', 'stage'];
describe('bridges, piers and the ferry', () => {
  it('are whole models, each rank cheaper than the one before', () => {
    for (const what of WHAT) {
      const n = ([0, 1, 2] as const).map((d) => spanModel(what, d).data.length);
      expect(n[2], what).toBeGreaterThan(0);
      expect(n[1]!, what).toBeLessThan(n[0]!);
      expect(n[2]!, what).toBeLessThan(n[1]!);
      for (const d of [0, 1, 2] as const) expect(spanModel(what, d).data.every(Number.isFinite), what).toBe(true);
    }
  });
  it('end on the banks', () => {
    for (const s of STYLES) if (s !== 'road') for (const x of [-SPAN, SPAN]) expect(Math.abs(rise(s, 'alone', x)), s).toBeLessThan(0.03);
  });
});
