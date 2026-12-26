// Stage 109 (ADR 0217): Weather, Character effects and Balloons under
// Settings → Weather are three switches, none under another. Each alone, in
// a real browser: what it loads, what it draws, and what it does not.
import { type Page, expect, test } from '@playwright/test';

const toggle = (page: Page, label: string) => page.locator(`.wc-sp-settings .wc-ck-tg[aria-label="${label}"]`);
const canvases = (page: Page) => page.locator('.wc-cockpit > canvas.wc-weather-layer');
const layers = (page: Page) => page.locator('.wc-cockpit > .wc-balloons');
const weather = (page: Page) => page.evaluate(() => window.__wc!.settings.get().weather);

function watch(page: Page) {
  const errors: string[] = [], workers: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('worker', (w) => workers.push(w.url()));
  return { errors, engines: () => workers.filter((u) => /weather\.worker/.test(u)).length };
}

async function open(page: Page): Promise<void> {
  await page.goto('/?replay');
  await expect(page.locator('.wc-app')).toBeVisible();
}

async function openTab(page: Page): Promise<void> {
  await page.locator('.wc-mb[data-mb="settings"]').click();
  await page.locator('.wc-ck-tab[data-tab="weather"]').click();
}

async function type(page: Page, text: string): Promise<void> {
  await page.locator('.wc-input-field').fill(text);
  await page.keyboard.press('Enter');
}

/** The game's weather at its worst: a downpour in a foggy night. */
const foul = (page: Page) =>
  page.evaluate(() => {
    const bus = window.__wc!.app.bus;
    bus.emit('gmcp', { pkg: 'Char.Vitals', key: 'char.vitals', data: { weather: '"', fog: '=', position: 'standing' } });
    bus.emit('gmcp', { pkg: 'Event.Sun', key: 'event.sun', data: { what: 'dark' } });
  });
const position = (page: Page, position: string) =>
  page.evaluate((position) => window.__wc!.app.bus.emit('gmcp', { pkg: 'Char.Vitals', key: 'char.vitals', data: { position } }), position);

/** The game pane under the floating map and above the prompt: nothing but the page, and what the weather draws. */
async function shot(page: Page): Promise<Buffer> {
  const b = (await page.locator('.wc-cockpit > .wc-game').boundingBox())!;
  return page.screenshot({ clip: { x: Math.round(b.x + b.width * 0.1), y: Math.round(b.y + b.height * 0.35), width: Math.round(b.width * 0.8), height: Math.round(b.height * 0.45) } });
}

/** The same, when the page has come to rest (the fonts have come): two alike, half a second apart. */
async function still(page: Page): Promise<Buffer> {
  let last = await shot(page);
  await expect.poll(async () => {
    const now = await shot(page), same = now.equals(last);
    last = now;
    return same;
  }, { intervals: [500], timeout: 20_000 }).toBe(true);
  return last;
}

test('each switch by itself, on the page: the finer rows dim under Weather only, and all is as it was after a reload', async ({ page }) => {
  const w = watch(page);
  await open(page);
  await openTab(page);
  for (const l of ['Weather', 'Character effects', 'Balloons']) await expect(toggle(page, l)).toHaveAttribute('aria-checked', 'false');
  await toggle(page, 'Character effects').click();
  await toggle(page, 'Balloons').click();
  expect(await weather(page)).toMatchObject({ enabled: false, body: true, balloons: true, apart: true });
  for (const r of ['sky', 'daySky', 'precipitation', 'lightning', 'fog', 'darkness']) await expect(page.locator(`.wc-sp-wx-${r}`)).toHaveClass(/is-dim/);
  for (const r of ['body', 'balloons']) await expect(page.locator(`.wc-sp-wx-${r}`)).not.toHaveClass(/is-dim/);
  await expect(canvases(page)).toHaveCount(2);
  await expect(layers(page)).toHaveCount(2);

  // The weather on and off again: the others are not touched, nor started again.
  await page.evaluate(() => document.querySelectorAll('.wc-balloons, canvas.wc-weather-layer').forEach((e) => e.setAttribute('data-first', '')));
  await toggle(page, 'Weather').click();
  await expect(page.locator('.wc-sp-wx-fog')).not.toHaveClass(/is-dim/);
  await toggle(page, 'Weather').click();
  expect(await weather(page)).toMatchObject({ enabled: false, body: true, balloons: true });
  await expect(page.locator('.wc-balloons[data-first]')).toHaveCount(2);
  await expect(page.locator('canvas.wc-weather-layer[data-first]')).toHaveCount(2);
  expect(w.engines()).toBe(1);

  await page.evaluate(() => window.__wc!.settings.flush());
  await page.reload();
  await expect(layers(page)).toHaveCount(2);
  await expect(canvases(page)).toHaveCount(2);
  expect(await weather(page)).toMatchObject({ enabled: false, body: true, balloons: true, apart: true });
  await openTab(page);
  await toggle(page, 'Character effects').click();
  await toggle(page, 'Balloons').click();
  await expect(canvases(page)).toHaveCount(0);
  await expect(layers(page)).toHaveCount(0);
  await expect(page.locator('.wc-cockpit[data-weather]')).toHaveCount(0);
  expect(await page.evaluate(() => window.__wc!.app.weather!.controller)).toBeNull();
  expect(w.errors).toEqual([]);
});

test('Balloons alone: no engine and no worker, also when one flies; the engine comes and goes under it', async ({ page }) => {
  test.setTimeout(90_000);
  const w = watch(page);
  await page.setViewportSize({ width: 1600, height: 900 });
  await open(page);
  await foul(page);
  const before = await still(page);
  await page.evaluate(() => window.__wc!.settings.update({ weather: { balloons: true } }));
  await expect(layers(page)).toHaveCount(2);
  expect((await shot(page)).equals(before)).toBe(true);
  await type(page, '#weather balloon levelup');
  const flying = page.locator('.wc-balloons-front .wc-balloon');
  await expect(flying).toHaveCount(1);
  // it goes up inside the cockpit: the layout was measured without an engine
  await expect.poll(async () => (await flying.boundingBox())?.y ?? 0, { timeout: 15_000 }).toBeLessThan(700);
  expect((await flying.boundingBox())!.x).toBeGreaterThan(0);
  expect(w.engines()).toBe(0);
  await expect(canvases(page)).toHaveCount(0);
  await expect(page.locator('.wc-cockpit[data-weather]')).toHaveCount(0);

  // The weather on while it flies: the same balloon, under the same text, over the weather's back.
  await page.evaluate(() => document.querySelector('.wc-balloon')!.setAttribute('data-first', ''));
  await page.evaluate(() => window.__wc!.settings.update({ weather: { enabled: true } }));
  await expect(page.locator('.wc-cockpit[data-weather]')).toHaveCount(1);
  expect(await page.evaluate(() => document.querySelector('.wc-cockpit > canvas.wc-weather-back')!.nextElementSibling!.className)).toBe('wc-balloons wc-balloons-sky');
  await page.evaluate(() => window.__wc!.settings.update({ weather: { enabled: false } }));
  await expect(canvases(page)).toHaveCount(0);
  await expect(page.locator('.wc-balloon[data-first]')).toHaveCount(1);
  expect(w.engines()).toBe(1);
  expect(w.errors).toEqual([]);
});

test('Character effects alone: nothing of a foul night shows; dying does', async ({ page }) => {
  test.setTimeout(90_000);
  const w = watch(page);
  await open(page);
  await foul(page);
  const before = await still(page);
  await page.evaluate(() => window.__wc!.settings.update({ weather: { body: true } }));
  await expect(page.locator('.wc-cockpit[data-weather]')).toHaveCount(1);
  // the weather's build-up run fast: whatever would come has come
  await page.evaluate(() => window.__wc!.app.weather!.controller!.engine!.setSpeed(40));
  await foul(page);
  await page.waitForTimeout(3000);
  expect((await shot(page)).equals(before)).toBe(true);
  await position(page, 'dying');
  await expect.poll(async () => (await shot(page)).equals(before), { timeout: 10_000 }).toBe(false);
  await position(page, 'standing');
  await expect.poll(async () => (await shot(page)).equals(before), { timeout: 40_000 }).toBe(true);
  expect(w.errors).toEqual([]);
});

test('without OffscreenCanvas: the first two say so, and Balloons fly', async ({ page }) => {
  await page.addInitScript(() => {
    delete (HTMLCanvasElement.prototype as { transferControlToOffscreen?: unknown }).transferControlToOffscreen;
  });
  await open(page);
  await openTab(page);
  await expect(page.locator('.wc-sp-settings .wc-ck-row').filter({ hasText: 'Not supported in this browser' })).toHaveCount(2);
  await toggle(page, 'Balloons').click();
  await toggle(page, 'Weather').click();
  await expect(layers(page)).toHaveCount(2);
  await expect(canvases(page)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await type(page, '#weather balloon great');
  await expect(page.locator('.wc-balloons-front .wc-balloon')).toHaveCount(1);
});
