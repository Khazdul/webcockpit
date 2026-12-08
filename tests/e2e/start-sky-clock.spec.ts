// Stage 99 (ADR 0199): the start sky's clock. Where frames come with the screen the sky's loop stays on animation
// frames; in Firefox with layout.frame_rate 0 (frames as soon as the last is done) it tells from its own frames'
// spacing and steps on a 60 Hz timer instead of spinning (~100 000 steps a second before).
import { type Browser, type Page, expect, test } from '@playwright/test';
import { LEGACY_STATE } from './legacy-state';

/** Counts the page's requestAnimationFrame calls (`window.__rafCalls`). */
const COUNT_RAF = (): void => {
  const w = window as unknown as { __rafCalls: number };
  w.__rafCalls = 0;
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => {
    w.__rafCalls++;
    return raf(cb);
  };
};

/** A clear night: the stars twinkle (the bodies canvas changes every step it is painted). */
const NIGHT = '/?skyHour=23&skyWeather=clear';

const sky = (page: Page) => page.locator('.wc-start-sky[data-sky-ready="1"]');

/** Animation frames asked for over `ms` of the start page left alone. */
async function rafCalls(page: Page, ms: number): Promise<number> {
  const a = await page.evaluate(() => (window as unknown as { __rafCalls: number }).__rafCalls);
  await page.waitForTimeout(ms);
  return (await page.evaluate(() => (window as unknown as { __rafCalls: number }).__rafCalls)) - a;
}

test('the start sky on animation frames where they come with the screen', async ({ page }) => {
  await page.addInitScript(COUNT_RAF);
  await page.goto(NIGHT);
  await expect(sky(page)).toHaveCount(1);
  await page.waitForTimeout(3000);
  await expect(sky(page)).toHaveAttribute('data-sky-clock', 'raf');
  // never asap where frames come with the screen (r14 F1); the loop goes on (one frame a refresh, headless: 60 Hz or so)
  expect(await rafCalls(page, 1000)).toBeGreaterThan(20);
});

test('Firefox with layout.frame_rate 0: the start sky on its 60 Hz timer, not spinning', async ({ browserName, browser, baseURL }) => {
  test.skip(browserName !== 'firefox', 'a Firefox setting');
  let own: Browser | null = null;
  try {
    own = await browser.browserType().launch({ firefoxUserPrefs: { 'layout.frame_rate': 0 } });
    const ctx = await own.newContext({ storageState: LEGACY_STATE, ...(baseURL ? { baseURL } : {}) });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(COUNT_RAF);
    await page.goto(NIGHT);
    await expect(sky(page)).toHaveCount(1);
    await expect(sky(page)).toHaveAttribute('data-sky-clock', 'timer', { timeout: 5000 });
    // a few frames a second are the page's own (a test, a fade); the spin was thousands
    expect(await rafCalls(page, 1000)).toBeLessThan(400);
    // the sky still moves: its layers repaint (the bodies canvas changes over a second)
    const shot = () => page.locator('.wc-start-sky canvas').first().screenshot();
    const a = await shot();
    await page.waitForTimeout(1000);
    expect((await shot()).equals(a)).toBe(false);
    expect(errors).toEqual([]);
    await ctx.close();
  } finally {
    await own?.close();
  }
});
