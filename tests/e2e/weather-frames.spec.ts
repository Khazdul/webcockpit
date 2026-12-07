// ADR 0194: the weather's two paths. While the sky is quiet the worker's
// frames are drawn on the page's own 2d canvases (read back here with
// getImageData: a placeholder has no 2d context to read); while it is busy
// (rain) the worker draws on the transferred placeholders and the page's
// pair is hidden. ADR 0195: where the canvases draw on the CPU (Firefox) a
// drifting night (12 frames a second) and a cloudy day (15) are on the page
// path too; where they draw on the GPU (Chromium) neither is (the cloudy
// day at 20, and since stage 97 the night: ADR 0195's addendum).
import { expect, type Page, test } from '@playwright/test';

type Path = { now: string; toPage: number; toPlaceholder: number; posted: number; dropped: number; shown?: number; shownPath?: string };

const path = (page: Page) => page.evaluate(async () => ((await window.__wc!.app.weather!.controller!.engine.stats()).path ?? null) as Path | null);

/** Opaque pixels on the page's back canvas, sampled on a grid over its top half. */
const backPixels = (page: Page) =>
  page.evaluate(() => {
    const c = document.querySelector<HTMLCanvasElement>('.wc-cockpit > canvas.wc-weather-back')!;
    if (!c.width || !c.height) return 0;
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, Math.floor(c.height / 2)).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4 * 97) if (d[i]! > 0) n++;
    return n;
  });

/** On the page path, shown, and through with the switches so far (each to the placeholders followed by one back). */
const onPage = async (page: Page): Promise<boolean> => {
  const p = await path(page);
  return !!p && p.now === 'page' && p.shownPath === 'page' && p.toPage === p.toPlaceholder;
};

const hidden = (page: Page) =>
  page.evaluate(() =>
    ['wc-weather-back', 'wc-weather-front', 'wc-weather-ph-back', 'wc-weather-ph-front'].map((c) => document.querySelector<HTMLCanvasElement>(`.wc-cockpit > canvas.${c}`)!.hidden),
  );

test('a quiet sky is drawn on the page, a busy one on the placeholders', async ({ page, browserName }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?replay');
  await expect(page.locator('.wc-cockpit')).toBeVisible();
  await page.evaluate(async () => {
    await window.__wc!.weather();
  });
  await expect(page.locator('.wc-cockpit[data-weather]')).toHaveCount(1);
  // Four canvases: the page's pair and the placeholders, one pair shown.
  await expect(page.locator('.wc-cockpit > canvas.wc-weather-layer')).toHaveCount(2);
  await expect(page.locator('.wc-cockpit > canvas.wc-weather-ph')).toHaveCount(2);
  // The balloons' sky goes after the page's back canvas, which comes after the placeholder's (both under it).
  expect(await page.evaluate(() => [...document.querySelectorAll('.wc-cockpit > canvas')].map((c) => c.className.split(' ').at(-1)))).toEqual([
    'wc-weather-ph-back',
    'wc-weather-back',
    'wc-weather-front',
    'wc-weather-ph-front',
  ]);
  await page.mouse.move(400, 300);

  // A clear, settled day: the page path, and the sky's pixels on the page's canvas.
  // (The start's crossfade runs at 30 frames a second, on the placeholders: wait until it is over.)
  await page.evaluate(() => window.__weather!.jump({ clock: 'day', light: '*', sunU: 0.5, moonUp: false, moonU: -1, weather: ' ', fog: '' }));
  await page.waitForTimeout(1500);
  await expect.poll(() => onPage(page), { timeout: 30_000 }).toBe(true);
  await expect.poll(() => backPixels(page), { timeout: 10_000 }).toBeGreaterThan(50);
  expect(await hidden(page)).toEqual([false, false, true, true]);
  const p0 = (await path(page))!;
  expect(p0.now).toBe('page');
  expect(p0.posted).toBeGreaterThan(0);
  expect(p0.shown).toBeGreaterThan(0);
  expect(p0.dropped).toBe(0);

  // A clear night, its stars drifting at 12 frames a second. Firefox (canvases on the CPU): the page path
  // too (ADR 0195), the frames coming at its rate. (The night's crossfade and a shooting star run faster,
  // on the placeholders: wait.) Chromium (canvases on the GPU): the placeholders, no frames posted
  // (ADR 0195's addendum, stage 97).
  await page.evaluate(() => window.__weather!.jump({ clock: 'night', light: '*', moonUp: false, moonU: -1, weather: ' ', fog: '' }));
  await page.waitForTimeout(1500);
  if (browserName === 'firefox') {
    await expect.poll(() => onPage(page), { timeout: 40_000 }).toBe(true);
    await expect.poll(() => backPixels(page), { timeout: 10_000 }).toBeGreaterThan(50);
    expect(await hidden(page)).toEqual([false, false, true, true]);
    const n0 = (await path(page))!;
    await page.waitForTimeout(1000);
    const n1 = (await path(page))!;
    if (n1.toPlaceholder === n0.toPlaceholder) {
      // a second without a shooting star: about 12 frames, each shown
      expect(n1.posted - n0.posted).toBeGreaterThanOrEqual(6);
      expect(n1.shown! - n0.shown!).toBeGreaterThanOrEqual(6);
    }
    expect(n1.dropped).toBe(0);
  } else {
    await expect.poll(async () => (await path(page))?.shownPath, { timeout: 20_000 }).toBe('placeholder');
    expect(await hidden(page)).toEqual([true, true, false, false]);
    // well past the crossfade and the hold: still on the placeholders, nothing posted, no way back taken
    await page.waitForTimeout(3000);
    const c0 = (await path(page))!;
    await page.waitForTimeout(1500);
    const c1 = (await path(page))!;
    expect(c1.now).toBe('placeholder');
    expect(c1.shownPath).toBe('placeholder');
    expect(c1.posted).toBe(c0.posted);
    expect(c1.toPage).toBe(c0.toPage);
    expect(c1.toPage).toBe(p0.toPage);
  }

  // A partly cloudy day: 15 frames a second where the canvases draw on the CPU (Firefox: the page path),
  // 20 where they draw on the GPU (Chromium: the placeholders; ADR 0195).
  await page.evaluate(() => window.__weather!.jump({ clock: 'day', light: '*', sunU: 0.5, moonUp: false, moonU: -1, weather: '~', fog: '' }));
  await page.waitForTimeout(1500);
  if (browserName === 'firefox') await expect.poll(() => onPage(page), { timeout: 40_000 }).toBe(true);
  else await expect.poll(async () => (await path(page))?.shownPath, { timeout: 20_000 }).toBe('placeholder');

  // Heavy rain: 30 frames a second, on the placeholders; the page's pair hidden.
  await page.evaluate(() => window.__weather!.jump({ clock: 'day', light: '*', sunU: 0.5, moonUp: false, moonU: -1, weather: '"', fog: '' }));
  await expect.poll(async () => (await path(page))?.shownPath, { timeout: 20_000 }).toBe('placeholder');
  expect(await hidden(page)).toEqual([true, true, false, false]);
  const p1 = (await path(page))!;
  expect(p1.now).toBe('placeholder');
  expect(p1.toPlaceholder).toBeGreaterThan(p0.toPlaceholder);
  // No frames are posted while on the placeholders.
  await page.waitForTimeout(1000);
  const p2 = (await path(page))!;
  expect(p2.now === 'placeholder' ? p2.posted : p1.posted).toBe(p1.posted);

  // The way back to the page path after the rain is not checked here: a rain's end keeps the sky's content
  // faster than PAGE_MAX_FPS for a while (the clouds parting, wet light, birds), and the engine waits for a
  // slower sky (ADR 0194, the content's rate). tests/unit/weather-page-path.test.ts covers the way back.

  // Off: all four canvases go.
  await page.evaluate(() => window.__wc!.settings.update({ weather: { enabled: false } }));
  await expect(page.locator('.wc-cockpit > canvas')).toHaveCount(0);
  expect(errors).toEqual([]);
});
