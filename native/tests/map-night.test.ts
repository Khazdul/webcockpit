// The landscape's own light by night and with a low sun (core/map3d/land/night.ts).
import { describe, expect, it } from 'vitest';
import { NOON, lightOf } from '../core/map3d/light';
import { casts } from '../core/map3d/land/sun';
import { mellow, nightly } from '../core/map3d/land/night';

const lum = (c: readonly number[]): number => 0.3 * c[0]! + 0.59 * c[1]! + 0.11 * c[2]!;
const night = { ...NOON, sun: -1, day: 0, moonU: 0.5 };

describe('the light of the land', () => {
  it('has a full moon that is seen to be up, and yet a night', () => {
    const [none, full] = [nightly(lightOf({ ...night, moon: 0 })), nightly(lightOf({ ...night, moon: 1 }))];
    expect(lum(full.sun) + lum(full.sky)).toBeGreaterThan(1.3 * (lum(none.sun) + lum(none.sky)));
    expect(lum(full.sky)).toBeLessThan(0.5 * lum(lightOf(NOON).sky));
    expect(none.sky[2]).toBeGreaterThan(2 * none.sky[0]);
  });
  it('throws shadows by day and by the moon, in every weather, and none without one', () => {
    const at = (s: Parameters<typeof lightOf>[0]): number => casts(nightly(lightOf(s)).sun);
    expect(at({ ...night, moon: 0 })).toBe(0);
    expect(at({ ...night, moon: 0.5 })).toBe(1);
    for (const weather of [' ', '~', "'", '"', '*']) expect(at({ ...NOON, weather })).toBe(1);
  });
  it('leaves the day as it is, and takes some of the red of a low sun, not its strength', () => {
    const noon = lightOf(NOON), dawn = lightOf({ ...NOON, sun: 0.01 }), m = mellow(dawn);
    expect(mellow(nightly(noon))).toEqual(noon);
    expect(m.sun[0] / m.sun[2]).toBeLessThan(dawn.sun[0] / dawn.sun[2]);
    expect(m.sun[0]).toBeGreaterThan(m.sun[2]);
    expect(lum(m.sun) / lum(dawn.sun)).toBeCloseTo(1, 1);
  });
});
