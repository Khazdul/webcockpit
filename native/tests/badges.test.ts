import { describe, expect, it } from 'vitest';
import { LOAD_FLAGS, MOB_FLAGS } from '../../src/map/model';
import { ACROSS, BADGES, CELL, DOWN, FLAGS, SHAPE_AT, type Drawn, type Flag, type Rgb, badgesOf, discOf, draw, paintOf } from '../core/map3d/badges';

const mob = (...f: string[]): number => f.reduce((n, k) => n | (1 << (MOB_FLAGS as readonly string[]).indexOf(k)), 0);
const load = (...f: string[]): number => f.reduce((n, k) => n | (1 << (LOAD_FLAGS as readonly string[]).indexOf(k)), 0);
const named = (m: number, l: number): Flag[] => badgesOf(m, l).map((i) => FLAGS[i]!);
const drawn = [...draw()].filter((d): d is Drawn => !!d);

describe("the Landscape's signs", () => {
  it('has one for every mark of the map', () => {
    expect([...FLAGS].sort()).toEqual([...MOB_FLAGS, ...LOAD_FLAGS].sort());
    expect(new Set(FLAGS.map((f) => BADGES[f].says)).size).toBe(FLAGS.length);
  });
  it('says the most telling first, and nothing twice', () => {
    expect(named(mob('shop', 'weapon_shop', 'quest_mob'), load('water'))).toEqual(['weapon_shop', 'water', 'quest_mob']);
    expect(named(mob('guild', 'mage_guild'), 0)).toEqual(['mage_guild']);
    expect(named(mob('aggressive_mob', 'elite_mob', 'super_mob'), load('deathtrap', 'herb'))).toEqual(['deathtrap', 'super_mob', 'herb']);
    expect(named(mob('shop'), 0)).toEqual(['shop']);
    expect(named(0, 0)).toEqual([]);
  });
  it('is told apart by its shape alone, at the smallest', () => {
    expect(drawn.map((d) => d.at)).toEqual(Object.values(SHAPE_AT));
    expect(drawn.length).toBeLessThanOrEqual(ACROSS * DOWN);
    // Paint and accent as one, 12 x 12: what is left at 9 px in black and white.
    const N = 12;
    const small = drawn.map(({ data }) => {
      const out = new Float32Array(N * N);
      const s = CELL / N;
      for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) out[Math.floor(y / s) * N + Math.floor(x / s)]! += Math.max(data[(y * CELL + x) * 2]!, data[(y * CELL + x) * 2 + 1]!) / 255 / (s * s);
      return out;
    });
    const names = Object.keys(SHAPE_AT);
    for (const [i, a] of small.entries()) {
      const sum = a.reduce((n, v) => n + v, 0) / a.length;
      expect(sum, names[i]).toBeGreaterThan(0.12);
      expect(sum, names[i]).toBeLessThan(0.75);
      for (let j = 0; j < i; j++) {
        // (A horse and a mule are to be alike.)
        if (names[i] === 'mule' && names[j] === 'horse') continue;
        const b = small[j]!;
        const off = a.reduce((n, v, k) => n + Math.abs(v - b[k]!), 0) / a.length;
        expect(off, `${names[i]} and ${names[j]}`).toBeGreaterThan(0.12);
      }
    }
  });
  it('is light on a dark disc', () => {
    const lum = (c: Rgb): number => c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i]!, 0);
    for (const f of FLAGS) expect((lum(paintOf(BADGES[f])) + 0.05) / (lum(discOf(BADGES[f])) + 0.05), f).toBeGreaterThan(5);
  });
});
