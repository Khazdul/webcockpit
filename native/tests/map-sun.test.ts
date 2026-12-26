// The shadows' sun and its two sheets (core/map3d/land/sun.ts).
import { describe, expect, it } from 'vitest';
import { Steps, lay, shadowSun } from '../core/map3d/land/sun';
import { NOON, lightOf } from '../core/map3d/light';

type V3 = [number, number, number];
const angle = (a: V3, b: V3): number => Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
const mixed = (a: V3, b: V3, t: number): V3 => {
  const d = a.map((v, i) => v + (b[i]! - v) * t) as V3, l = Math.hypot(...d);
  return d.map((v) => v / l) as V3;
};

describe('the steps of the shadows', () => {
  const day = (from: number, seconds: number, px: number) => {
    const s = new Steps();
    let a: V3 = [0, 0, 1], b: V3 = [0, 0, 1], sheets = 0, seen: V3 | null = null, back = 0, most = 0;
    for (let i = 0; i < seconds * 30; i++) {
      const dir = [...shadowSun(lightOf({ ...NOON, sun: from + (i / 30) / 840 }).dir)] as V3;
      const go = s.step(a, b, dir, i / 30, px, false);
      if (go === 'on') a = b;
      if (go !== 'keep') (b = dir), sheets++;
      const now = mixed(a, b, s.gone);
      if (seen) {
        most = Math.max(most, angle(seen, now));
        if (Math.atan2(now[0], -now[1]) - Math.atan2(seen[0], -seen[1]) > 1e-9) back++;
      }
      seen = now;
    }
    return { sheets, back, most };
  };
  it('goes one way only, and evenly', () => {
    for (const from of [0.05, 0.4, 0.7]) for (const px of [60, 88, 220]) {
      const d = day(from, 120, px);
      expect(d.back).toBe(0);
      expect(d.sheets).toBeGreaterThan(5);
      expect(d.sheets).toBeLessThan(75);
      // (The end of a shadow three rooms long goes less than a tenth of a dot from one picture to the next.)
      expect(d.most * 3 * px).toBeLessThan(0.1 * (px / 88));
    }
  });
});

describe('the sheet', () => {
  it('has its dots at the same places of the land wherever the picture goes', () => {
    const at = (x: number): { u: number; v: number; dot: number } => {
      const m = new Float32Array(16), s = { dir: shadowSun(lightOf(NOON).dir), dots: 2048, dot: 0 };
      lay(m, s, { minX: x, maxX: x + 20, minY: x / 2, maxY: x / 2 + 15 }, 6);
      const p = [31.3, 17.9];
      return { u: (((m[0]! * p[0]! + m[4]! * p[1]! + m[12]!) * 0.5 + 0.5) * 2048) % 1, v: (((m[1]! * p[0]! + m[5]! * p[1]! + m[13]!) * 0.5 + 0.5) * 2048) % 1, dot: s.dot };
    };
    const one = at(20);
    for (const x of [20.37, 23.1, 27.77]) {
      expect(at(x).dot).toBe(one.dot);
      expect(Math.abs(((at(x).u - one.u + 1.5) % 1) - 0.5)).toBeLessThan(0.02);
      expect(Math.abs(((at(x).v - one.v + 1.5) % 1) - 0.5)).toBeLessThan(0.02);
    }
  });
});
