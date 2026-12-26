// ADR 0194: the weather's two paths. While the sky is quiet the worker's
// frames are drawn on the page's own 2d canvases (read back here with
// getImageData: a placeholder has no 2d context to read); while it is busy
// (rain) the worker draws on the transferred placeholders and the page's
// pair is hidden. ADR 0195: a drifting night (12 frames a second) and a
// cloudy day (15) are on the page path too.
//
// All of that is Gecko's only (ADR 0195's addendum of stage 102): in every
// other engine (Chromium here, the phone project too) there is no page path
// at all. The placeholders are shown from the start and whatever the sky
// does, the page's pair stays hidden and is never drawn on, and the engine
// reports no path.
import { expect, type Page, test } from '@playwright/test';

type Path = { now: string; toPage: number; toPlaceholder: number; posted: number; dropped: number; shown?: number; shownPath?: string };

const path = (page: Page) => page.evaluate(async () => ((await window.__wc!.app.weather!.controller!.engine!.stats()).path ?? null) as Path | null);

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

/** The page's pair as made: never sized by a frame (a canvas is 300 × 150 until something sizes it). */
const pagePairUntouched = (page: Page) =>
  page.evaluate(() =>
    ['wc-weather-back', 'wc-weather-front'].every((c) => {
      const el = document.querySelector<HTMLCanvasElement>(`.wc-cockpit > canvas.${c}`)!;
      return el.width === 300 && el.height === 150;
    }),
  );

const frames = (page: Page) => page.evaluate(async () => (await window.__wc!.app.weather!.controller!.engine!.stats()).frames);

test('outside Gecko there is no page path: the placeholders always, whatever the sky', async ({ page, browserName }) => {
  test.skip(browserName === 'firefox', 'Gecko has the page path (the test below)');
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?replay');
  await expect(page.locator('.wc-cockpit')).toBeVisible();
  await page.evaluate(async () => {
    await window.__wc!.weather();
  });
  await expect(page.locator('.wc-cockpit[data-weather]')).toHaveCount(1);
  // The same four canvases in the same order (the balloons' sky goes after the page's back canvas); the
  // placeholders shown as soon as they are there, the page's pair hidden.
  expect(await page.evaluate(() => [...document.querySelectorAll('.wc-cockpit > canvas')].map((c) => c.className.split(' ').at(-1)))).toEqual([
    'wc-weather-ph-back',
    'wc-weather-back',
    'wc-weather-front',
    'wc-weather-ph-front',
  ]);
  expect(await hidden(page)).toEqual([true, true, false, false]);
  for (const cls of ['wc-weather-ph-back', 'wc-weather-ph-front']) await expect(page.locator(`.wc-cockpit > canvas.${cls}`)).toBeVisible();
  for (const cls of ['wc-weather-back', 'wc-weather-front']) await expect(page.locator(`.wc-cockpit > canvas.${cls}`)).toBeHidden();
  await page.mouse.move(400, 300);

  // A settled day (the state that was on the page path before stage 102), a drifting night, a cloudy day,
  // heavy rain and a settled day again (past the hold that led back to the page): the engine draws, reports
  // no path, and the page's pair is never shown or sized.
  const skies = [
    { clock: 'day', light: '*', sunU: 0.5, moonUp: false, moonU: -1, weather: ' ', fog: '' },
    { clock: 'night', light: '*', moonUp: false, moonU: -1, weather: ' ', fog: '' },
    { clock: 'day', light: '*', sunU: 0.5, moonUp: false, moonU: -1, weather: '~', fog: '' },
    { clock: 'day', light: '*', sunU: 0.5, moonUp: false, moonU: -1, weather: '"', fog: '' },
    { clock: 'day', light: '*', sunU: 0.5, moonUp: false, moonU: -1, weather: ' ', fog: '' },
  ];
  for (const s of skies) {
    await page.evaluate((st) => window.__weather!.jump(st as never), s);
    const f0 = await frames(page);
    await page.waitForTimeout(3500);
    expect(await frames(page)).toBeGreaterThan(f0);
    expect(await path(page)).toBeNull();
    expect(await hidden(page)).toEqual([true, true, false, false]);
    expect(await pagePairUntouched(page)).toBe(true);
  }

  // Off: all four canvases go.
  await page.evaluate(() => window.__wc!.settings.update({ weather: { enabled: false } }));
  await expect(page.locator('.wc-cockpit > canvas')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Gecko: a quiet sky is drawn on the page, a busy one on the placeholders', async ({ page, browserName }) => {
  test.skip(browserName !== 'firefox', 'the page path is Gecko\'s only (ADR 0195, addendum of stage 102)');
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

  // A clear night, its stars drifting at 12 frames a second: the page path too (ADR 0195), the frames
  // coming at its rate. (The night's crossfade and a shooting star run faster, on the placeholders: wait.)
  await page.evaluate(() => window.__weather!.jump({ clock: 'night', light: '*', moonUp: false, moonU: -1, weather: ' ', fog: '' }));
  await page.waitForTimeout(1500);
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

  // A partly cloudy day: 15 frames a second in Gecko (sky.ts CLOUD_FPS_CPU), the page path (ADR 0195).
  await page.evaluate(() => window.__weather!.jump({ clock: 'day', light: '*', sunU: 0.5, moonUp: false, moonU: -1, weather: '~', fog: '' }));
  await page.waitForTimeout(1500);
  await expect.poll(() => onPage(page), { timeout: 40_000 }).toBe(true);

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
