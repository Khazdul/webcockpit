// Stage 96 (ADR 0196): the balloons' clocks. Where the browser paints as
// soon as it can (Firefox with layout.frame_rate 0) the first notice finds
// it out and the balloons' animations are paused and stepped by a timer
// loop; elsewhere they run on the browser's own clock, as before. Either
// way the balloon is where its plan says, and its clock moves.
import { type Browser, type Page, expect, test } from '@playwright/test';
import { LEGACY_STATE } from './legacy-state';

async function type(page: Page, text: string): Promise<void> {
  await page.locator('.wc-input-field').fill(text);
  await page.keyboard.press('Enter');
}

/** The oldest balloon: its clock, its animation's state, and how far its box is from `flightAt` for that clock (px). */
const probe = (page: Page) =>
  page.evaluate(async () => {
    type Flight = typeof import('../../src/weather/balloons/flight');
    const m = (window as unknown as { __flight: Flight }).__flight;
    const b = (await window.__wc!.app.weather!.controller!.balloons())!;
    const f = b.flights()[0]!;
    const r = f.el.getBoundingClientRect(), l = f.el.parentElement!.getBoundingClientRect();
    const t = Number(f.anim!.currentTime) / 1000, fr = m.flightAt(f.plan, t), w = f.el.offsetWidth;
    return {
      t,
      state: f.anim!.playState,
      mode: b.frameRate(),
      attr: document.documentElement.dataset.wcBalloonClock ?? null,
      off: Math.max(Math.abs(r.left - l.left - (fr.x - (w * fr.scale) / 2)), Math.abs(r.top - l.top - fr.y), Math.abs(r.width - f.plan.bw * fr.scale)),
      // the parts' animations (the rig's CSS ones and the passenger's), by state
      parts: f.el
        .querySelector('.rig')!
        .getAnimations({ subtree: true })
        .map((a) => a.playState),
    };
  });

async function fly(page: Page): Promise<Awaited<ReturnType<typeof probe>>[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?replay');
  await expect(page.locator('.wc-app')).toBeVisible();
  await page.evaluate(() => window.__wc!.settings.update({ weather: { enabled: true, balloons: true } }));
  await expect(page.locator('.wc-cockpit > .wc-balloons')).toHaveCount(2);
  await page.addScriptTag({ type: 'module', content: `import * as m from '/src/weather/balloons/flight.ts'; window.__flight = m;` });
  await page.waitForFunction(() => '__flight' in window);
  // a notice on a page at rest, as a kill comes (the weather's start keeps Firefox painting for a moment;
  // a test then says 'vsync' and the next balloon onto an empty sky tests again)
  await page.waitForTimeout(3000);
  await type(page, '#weather balloon good');
  await expect(page.locator('.wc-balloons .wc-balloon')).toHaveCount(1);
  const seen = [await probe(page)];
  for (let i = 0; i < 3; i++) {
    const t = seen.at(-1)!.t;
    await expect.poll(async () => (await probe(page)).t).toBeGreaterThan(t + 0.5);
    seen.push(await probe(page));
  }
  for (const s of seen) expect(s.off, JSON.stringify(s)).toBeLessThan(0.1);
  expect(errors).toEqual([]);
  return seen;
}

test('the balloons on the browser\'s own clock where frames come with the screen', async ({ page }) => {
  const seen = await fly(page);
  for (const s of seen) expect(s).toMatchObject({ mode: 'vsync', attr: 'frames', state: 'running' });
});

test('Firefox with layout.frame_rate 0: the balloons\' clocks stepped by the timer, the balloon on its plan', async ({ browserName, browser, baseURL }) => {
  test.skip(browserName !== 'firefox', 'a Firefox setting');
  let own: Browser | null = null;
  try {
    own = await browser.browserType().launch({ firefoxUserPrefs: { 'layout.frame_rate': 0 } });
    const ctx = await own.newContext({ storageState: LEGACY_STATE, ...(baseURL ? { baseURL } : {}) });
    const page = await ctx.newPage();
    const seen = await fly(page);
    for (const s of seen) {
      expect(s).toMatchObject({ mode: 'asap', attr: 'timer' });
      // the flight and every running part paused by the steps (the first probe may come before the first step)
      if (s === seen[0]) continue;
      expect(s.state).toBe('paused');
      expect(s.parts.filter((p) => p === 'running'), JSON.stringify(s)).toEqual([]);
    }
    // the steps move the clock at the wall clock's pace
    const t0 = (await probe(page)).t, w0 = Date.now();
    await page.waitForTimeout(2000);
    const dt = (await probe(page)).t - t0, dw = (Date.now() - w0) / 1000;
    expect(dt / dw).toBeGreaterThan(0.85);
    expect(dt / dw).toBeLessThan(1.1);
    await ctx.close();
  } finally {
    await own?.close();
  }
});
