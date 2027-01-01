// A page at rest paints nothing (ADR 0191). In Firefox any paint of the
// page puts the compositor on the screen's refresh rhythm for about 200 ms,
// and game text that arrives then is shown 8–15 ms later (stage 93). So a
// cockpit with nobody typing and no text arriving must not touch the DOM:
// the caret does not blink by default, and the menu bar's day/night ring
// is written only when its end has moved about half a px.
//
// The page: a new install (nothing stored: the default settings) offline
// (`/?replay`, as menubar.spec.ts), the weather turned off (it paints by
// design and is the owner's choice), the game clock synced to the minute
// (the saved clock in localStorage, as menubar.spec.ts `seedClock`), no
// countdown running.
import { type Page, expect, test } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

/** Seeds the saved game clock: 2973-04-12 (Astron) at `hour`:00, synced to the minute just now. */
async function seedClock(page: Page, hour: number): Promise<void> {
  // Game seconds since the anchor (src/gmcp/clock.ts momentSeconds): year, month 3, day 12.
  const sec = 2973 * 518_400 + 3 * 43_200 + 11 * 1440 + hour * 60;
  await page.addInitScript((sec) => {
    if (localStorage.getItem('wc.clock') !== null) return;
    const nowS = Math.floor(Date.now() / 1000);
    localStorage.setItem('wc.clock', JSON.stringify({ epoch: nowS - sec, precision: 'minute', lastSync: nowS, reason: null }));
  }, sec);
}

/** Every DOM write in the document over `ms`: `selector@what`, in order. */
function watch(page: Page, ms: number): Promise<string[]> {
  return page.evaluate(
    (ms) =>
      new Promise<string[]>((done) => {
        const name = (n: Node): string => {
          const e = n instanceof Element ? n : n.parentElement;
          if (!e) return '#document';
          const cls = e.getAttribute('class');
          return e.tagName.toLowerCase() + (cls ? '.' + cls.trim().split(/\s+/).join('.') : '');
        };
        const records: MutationRecord[] = [];
        const mo = new MutationObserver((list) => void records.push(...list));
        mo.observe(document, { attributes: true, childList: true, characterData: true, subtree: true });
        setTimeout(() => {
          records.push(...mo.takeRecords());
          mo.disconnect();
          done(records.map((r) => `${name(r.target)}@${r.type === 'attributes' ? r.attributeName : r.type}`));
        }, ms);
      }),
    ms,
  );
}

/** The map has been drawn, with its tokens, and its overlay has left. (Hidden alone it is also before the map has begun to load.) */
async function mapDrawn(page: Page): Promise<void> {
  await expect(page.locator('.wc-map')).toHaveAttribute('data-map-drawn-ms', /./, { timeout: 20_000 });
  // (The players' tokens come after it, with their pictures.)
  await expect(page.locator('.wc-map')).toHaveAttribute('data-map-tokens', /./, { timeout: 20_000 });
  await expect(page.locator('.wc-map-loading')).toBeHidden({ timeout: 20_000 });
}

/** Waits until the page has written nothing but the ring for a second (the start of the page is over). */
async function settle(page: Page): Promise<void> {
  await expect
    .poll(async () => (await watch(page, 1000)).filter((w) => !w.startsWith('path.wc-mb-ring-arc@d')), { timeout: 30_000, intervals: [0] })
    .toEqual([]);
}

test('at rest the page writes nothing but the ring’s coarse steps: no caret blink, no per-second clock', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // 14:00 of a day from 8:00 to 19:00 (660 s): a step of the ring is 5.5 s.
  await seedClock(page, 14);
  await page.goto('/?replay');
  await expect(page.locator('.wc-cockpit')).toBeVisible();
  await expect(page.locator('.wc-input-field')).toBeFocused();
  await page.evaluate(() => document.fonts.ready);

  // The defaults: the caret shows and does not blink; the clock is synced.
  const s = await page.evaluate(() => window.__wc!.settings.get());
  expect(s.appearance).toMatchObject({ cursorStyle: 'beam', cursorBlink: false });
  expect(await page.evaluate(() => document.documentElement.dataset.cursorBlink)).toBe('off');
  await expect(page.locator('.wc-caret')).toBeVisible();
  await expect(page.locator('.wc-mb-clock')).toHaveAttribute('data-sync', 'minute');
  await expect(page.locator('.wc-mb-clock')).toHaveAttribute('data-period', 'day');

  // The weather off: it paints by design.
  await page.evaluate(() => window.__wc!.settings.update({ weather: { enabled: false } }));
  await expect(page.locator('.wc-cockpit[data-weather]')).toHaveCount(0);
  // The start of the page is transient (the map loads and draws, its overlay leaves, ADR 0083): wait
  // until it has come to rest, a second without a write.
  await mapDrawn(page);
  await settle(page);

  // The ring's step is about half a CSS px of its rim at the default size (RING_STEPS in src/menubar/bar-clock.ts).
  const stepPx = await page.locator('.wc-mb-ring').evaluate((el) => {
    const r = el.getBoundingClientRect();
    return (2 * Math.PI * (11 / 24) * Math.min(r.width, r.height)) / 120;
  });
  expect(stepPx).toBeGreaterThan(0.35);
  expect(stepPx).toBeLessThan(0.65);

  const writes = await watch(page, 5000);
  // No caret toggles, no tooltip, no text: at most the ring's path, once per 5.5 s.
  expect(writes.filter((w) => !w.startsWith('path.wc-mb-ring-arc@d'))).toEqual([]);
  expect(writes.length).toBeLessThanOrEqual(2);
  // Nothing animates either.
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await expect(page.locator('.wc-caret')).not.toHaveClass(/wc-caret-off/);
  expect(errors).toEqual([]);
});

test('with the blink turned on the caret toggles twice a second, and stops when turned off', async ({ page }) => {
  await seedClock(page, 14);
  await page.goto('/?replay');
  await expect(page.locator('.wc-input-field')).toBeFocused();
  await page.evaluate(() => window.__wc!.settings.update({ weather: { enabled: false }, appearance: { cursorBlink: true } }));
  await mapDrawn(page);
  await page.waitForTimeout(1000);
  await expect(page.locator('.wc-input-field')).toBeFocused();
  const on = (await watch(page, 3000)).filter((w) => w.includes('.wc-caret') && w.endsWith('@class'));
  expect(on.length).toBeGreaterThanOrEqual(4);
  expect(on.length).toBeLessThanOrEqual(7);
  // The choice is stored and survives a reload (settings version 13: a stored `true` is a choice).
  await page.evaluate(() => window.__wc!.settings.flush());
  await page.reload();
  await expect(page.locator('.wc-input-field')).toBeFocused();
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.cursorBlink)).toBe('on');
  await page.evaluate(() => window.__wc!.settings.update({ appearance: { cursorBlink: false } }));
  await page.waitForTimeout(600);
  expect((await watch(page, 2000)).filter((w) => w.includes('wc-caret'))).toEqual([]);
});

test('the command line’s hidden native caret does not blink either (caret-animation: manual)', async ({ page }) => {
  await page.goto('/?replay');
  const field = page.locator('.wc-input-field');
  await expect(field).toBeFocused();
  // The native caret is hidden in favour of .wc-caret; Chromium would still blink it, a frame every 600 ms (ADR 0193).
  expect(await field.evaluate((el) => getComputedStyle(el).caretColor)).toMatch(/^(transparent|rgba\(0, 0, 0, 0\))$/);
  // A browser without the property drops the rule: nothing to check there.
  test.skip(!(await page.evaluate(() => CSS.supports('caret-animation', 'manual'))), 'caret-animation is not supported here');
  expect(await field.evaluate((el) => getComputedStyle(el).getPropertyValue('caret-animation'))).toBe('manual');
});
