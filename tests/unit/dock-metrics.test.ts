// The dock edge strip's profile per theme (ADR 0178; src/layout/dock-themes/metrics.ts).
import { describe, expect, it } from 'vitest';
import { edgeThickness } from '../../src/layout/dock-frame';
import { type DockThemeId, type StripMetrics, hairline, themeMetrics } from '../../src/layout/dock-themes/metrics';
import { defaultSettings } from '../../src/settings/types';
import { type TextGrid, nominalCell } from '../../src/theme/cells';

const THEMES: readonly DockThemeId[] = ['iron', 'braid', 'light'];
const RATIOS = [1, 1.25, 1.5, 2];

const whole = (v: number): boolean => Number.isInteger(v) && v >= 0;

/** Every number whole device px; the marks in order, inside the band, inside the strip. */
function sane(m: StripMetrics): void {
  const all = [m.E, m.hair, m.free, m.band.at, m.band.px, m.surfaceGap, m.grip.at, m.grip.px, ...m.marks.flatMap((k) => [k.at, k.px])];
  expect(all.every(whole), JSON.stringify(m)).toBe(true);
  expect(m.band.at).toBe(m.free);
  expect(m.band.at + m.band.px).toBeLessThanOrEqual(m.E);
  expect(m.surfaceGap).toBeLessThanOrEqual(m.E);
  expect(m.grip.px).toBeGreaterThan(0);
  expect(m.grip.at + m.grip.px).toBeLessThanOrEqual(m.E);
  let y = m.band.at;
  for (const k of m.marks) {
    expect(k.px).toBeGreaterThan(0);
    expect(k.at).toBe(y);
    y += k.px;
  }
  expect(y).toBe(m.band.at + m.band.px);
}

describe('themeMetrics', () => {
  it("Iron at E 10, dpr 1 is round 1's band: 2 free, contour, lit, game half, pane half, dark, contour, 2 of surface", () => {
    const m = themeMetrics('iron', 10, 1);
    expect(m.free).toBe(2);
    expect(m.marks.map((k) => [k.role, k.at, k.px])).toEqual([
      ['contour', 2, 1],
      ['hair-game', 3, 1],
      ['body-game', 4, 1],
      ['body-pane', 5, 1],
      ['hair-pane', 6, 1],
      ['contour', 7, 1],
    ]);
    expect(m.band).toEqual({ at: 2, px: 6 });
    // The surface leaves the free px and the band (the mock's --gap 0.8).
    expect(m.surfaceGap).toBe(8);
    // The grip: the amber line down the middle of the iron (31.css: top 4px, 2px high).
    expect(m.grip).toEqual({ at: 4, px: 2 });
  });

  it('Light at E 10: one hairline half the strip from the game, on the surface rim', () => {
    const m = themeMetrics('light', 10, 1);
    expect(m.marks).toEqual([{ role: 'line', at: 5, px: 1 }]);
    expect(m.surfaceGap).toBe(5);
    expect(m.grip).toEqual({ at: 5, px: 2 });
  });

  it('Braid at E 10: the braid over the whole strip, its edge line on the panes side; the surface leaves the strip', () => {
    const m = themeMetrics('braid', 10, 1);
    expect(m.free).toBe(0);
    expect(m.marks).toEqual([
      { role: 'braid', at: 0, px: 9 },
      { role: 'line', at: 9, px: 1 },
    ]);
    expect(m.surfaceGap).toBe(10);
  });

  it('scales with the ratio: hairlines max(1, round(dpr)), Iron at dpr 2 twice the reference', () => {
    expect(RATIOS.map(hairline)).toEqual([1, 1, 2, 2]);
    const m = themeMetrics('iron', 20, 2);
    expect(m.marks.map((k) => k.px)).toEqual([2, 2, 2, 2, 2, 2]);
    expect(m.free).toBe(4);
    expect(m.surfaceGap).toBe(16);
    // A strip a little thinner keeps the body's halves a hairline each; the free and inner px give way.
    const t = themeMetrics('iron', 18, 2);
    expect(t.marks.map((k) => [k.role, k.px])).toEqual([['contour', 2], ['hair-game', 2], ['body-game', 2], ['body-pane', 2], ['hair-pane', 2], ['contour', 2]]);
    expect(t.free + (t.E - t.surfaceGap)).toBe(6);
  });

  it('whole device px for dpr 1, 1.25, 1.5, 2 and font sizes 6 to 32, on every text grid; one E for both orientations (square joints)', () => {
    const base = defaultSettings().appearance;
    for (const grid of ['css', 'device', 'blink-device'] as TextGrid[])
      for (const dpr of RATIOS)
        for (let size = 6; size <= 32; size++) {
          const cell = nominalCell({ ...base, size }, dpr, grid);
          const E = edgeThickness(cell, dpr);
          const wd = Math.round(cell.w * dpr), hd = Math.round(cell.h * dpr);
          // It fits the gap column and half the gap row, so the strip and its joint box are E × E.
          expect(E).toBeGreaterThanOrEqual(1);
          expect(E).toBeLessThanOrEqual(wd);
          expect(E).toBeLessThanOrEqual(Math.ceil(hd / 2));
          for (const t of THEMES) {
            const m = themeMetrics(t, E, dpr);
            expect(m.E).toBe(E);
            expect(m.hair).toBe(hairline(dpr));
            sane(m);
          }
        }
  });

  it('degrades on thin strips without breaking: Iron drops its contours, then its hairlines', () => {
    for (const E of [1, 2, 3, 4, 5, 6, 7]) for (const t of THEMES) for (const dpr of RATIOS) sane(themeMetrics(t, E, dpr));
    expect(themeMetrics('iron', 4, 1).marks.map((k) => k.role)).toEqual(['hair-game', 'body-game', 'body-pane', 'hair-pane']);
    expect(themeMetrics('iron', 1, 1).marks.map((k) => k.role)).toEqual(['line']);
  });
});
