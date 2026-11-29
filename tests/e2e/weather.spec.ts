// Stage 28 (trial, ADR 0091): the weather effects switch (the Settings
// popup in play, ADR 0107) loads and unloads the engine live, and the
// bridge follows GMCP.
import { type Page, expect, test } from '@playwright/test';

const layers = (page: Page) => page.locator('.wc-cockpit > canvas.wc-weather-layer');
const toggle = (page: Page, label: string) => page.locator(`.wc-sp-settings .wc-ck-tg[aria-label="${label}"]`);

test('Settings → Weather effects turns the engine on and off live; the bridge follows GMCP', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/?replay');
  await expect(page.locator('.wc-app')).toBeVisible();
  await expect(layers(page)).toHaveCount(0);

  await page.locator('.wc-mb[data-mb="settings"]').click();
  await page.locator('.wc-ck-tab[data-tab="weather"]').click();
  await expect(toggle(page, 'Weather effects')).toHaveAttribute('aria-checked', 'false');
  // Group.Set comes at login, before the effects are loaded (owner item 116).
  await page.evaluate(() => window.__wc!.app.bus.emit('gmcp', { pkg: 'Group.Set', key: 'group.set', data: [{ bashed: false, id: 1, type: 'you' }] }));
  await toggle(page, 'Weather effects').click();
  expect(await page.evaluate(() => window.__wc!.settings.get().weather.enabled)).toBe(true);

  // Two canvases (back, front); the worker's first frame marks the cockpit.
  await expect(layers(page)).toHaveCount(2);
  await expect(page.locator('.wc-cockpit[data-weather]')).toHaveCount(1);

  // GMCP reaches the engine through the bridge.
  const state = () => page.evaluate(() => window.__wc!.app.weather!.controller?.state() ?? null);
  await page.evaluate(() => {
    const bus = window.__wc!.app.bus;
    bus.emit('gmcp', { pkg: 'Char.Vitals', key: 'char.vitals', data: { weather: '"', fog: '=', position: 'sleeping' } });
    bus.emit('gmcp', { pkg: 'Event.Sun', key: 'event.sun', data: { what: 'dark' } });
  });
  await expect.poll(state).toMatchObject({ weather: '"', fog: '=', position: 'sleeping', clock: 'night' });
  // A bash: your own Group member's `bashed` reads as stunned (owner item 116).
  await page.evaluate(() => {
    const bus = window.__wc!.app.bus;
    bus.emit('gmcp', { pkg: 'Char.Vitals', key: 'char.vitals', data: { position: 'fighting' } });
    bus.emit('gmcp', { pkg: 'Group.Update', key: 'group.update', data: { bashed: true, id: 1 } });
  });
  await expect.poll(state).toMatchObject({ position: 'stunned' });
  await page.evaluate(() => window.__wc!.app.bus.emit('gmcp', { pkg: 'Group.Update', key: 'group.update', data: { bashed: false, id: 1 } }));
  await expect.poll(state).toMatchObject({ position: 'fighting' });

  // A category and an appearance change apply live without errors.
  await toggle(page, 'Fog').click();
  expect(await page.evaluate(() => window.__wc!.settings.get().weather.fog)).toBe(false);
  // The blue day sky on its own (owner feedback 36).
  await expect(toggle(page, 'Blue day sky')).toHaveAttribute('aria-checked', 'true');
  await toggle(page, 'Blue day sky').click();
  await expect(toggle(page, 'Blue day sky')).toHaveAttribute('aria-checked', 'false');
  expect(await page.evaluate(() => window.__wc!.settings.get().weather)).toMatchObject({ sky: true, daySky: false });
  await page.evaluate(() => window.__wc!.settings.update({ appearance: { bg: '#f4ecd8', fg: '#000000' } }));
  const stats = await page.evaluate(() => window.__wc!.app.weather!.controller!.engine.stats());
  expect(stats.n).toBeGreaterThan(0);

  // Off: the worker, the canvases and the attribute are gone.
  await toggle(page, 'Weather effects').click();
  await expect(layers(page)).toHaveCount(0);
  await expect(page.locator('.wc-cockpit[data-weather]')).toHaveCount(0);
  expect(await page.evaluate(() => window.__wc!.app.weather!.controller)).toBeNull();
  expect(errors).toEqual([]);
});

test('panes are see-through with weather on: docked at once, a float at once and while it moves, over another float too', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?replay');
  await expect(page.locator('.wc-pane-character')).toBeVisible();
  // Group floats over the game text.
  await page.evaluate(() =>
    window.__wc!.settings.update((d) => {
      const R = d.layout.docks.right;
      // ADR 0179: out of the tracks' own items and the splits' parts; an emptied part or track goes, a split of one part dissolves.
      R.tracks = R.tracks.flatMap((t) => {
        const items = t.items.flatMap((i): typeof t.items => {
          if (!('parts' in i)) return [i].filter((p) => p.id !== 'group');
          const parts = i.parts.map((q) => ({ ...q, panes: q.panes.filter((p) => p.id !== 'group') })).filter((q) => q.panes.length > 0);
          return parts.length > 1 ? [{ parts }] : parts.flatMap((q) => q.panes);
        });
        return items.length > 0 ? [{ ...t, items }] : [];
      });
      d.layout.floating = [...d.layout.floating, { id: 'group', x: 5, y: 8, w: 36, h: 12 }];
      d.panes.group.on = true;
      // Every other pane glass (a new player's map is clear, ADR 0092 addendum).
      d.panes.map.glass = true;
    }),
  );
  const group = page.locator('.wc-pane-group');
  const fill = () => group.evaluate((el) => getComputedStyle(el.querySelector('.wc-pane-frame')!, '::before').backgroundColor);
  /** A pane's own fill (see-through: transparent). */
  const own = (sel: string) => page.evaluate((s) => getComputedStyle(document.querySelector(s)!).backgroundColor, sel);
  /** The game text's clip (owner item 57: the text under a float is clipped out, the back layer shows through the float). */
  const gameClip = () => page.evaluate(() => document.querySelector<HTMLElement>('.wc-game')!.style.clipPath);
  await expect(group).toHaveAttribute('data-floating', '');
  expect(await fill()).toBe('rgb(0, 0, 0)');

  await page.evaluate(() => window.__wc!.settings.update({ weather: { enabled: true } }));
  await expect(page.locator('.wc-cockpit[data-weather]')).toHaveCount(1);
  // Docked panes turn to light glass with the first frame: the pane colour at 55 % over a light blur
  // under the lamp's light (ADR 0091 "Frames", ADR 0123 "Window"); the band is opaque iron, no blur
  // there; the float gets the same glass (item 50) over a hole in the game text (item 57).
  // Firefox (`data-weather-flat`): no blur, a denser tint (64 %, a float too).
  const glass = await page.locator('.wc-pane-character').evaluate((el) => {
    const f = getComputedStyle(el.querySelector('.wc-pane-frame')!, '::before');
    const rim = getComputedStyle(el.querySelector('.wc-pane-rim')!);
    return { bg: f.backgroundColor, blur: f.backdropFilter, rimBlur: rim.backdropFilter, strips: el.querySelectorAll('.wc-pane-blur').length, flat: el.parentElement!.hasAttribute('data-weather-flat') };
  });
  const alpha = (a: string) => new RegExp(`^(rgba\\(0, 0, 0, ${a}\\)|color\\(srgb 0 0 0 \\/ ${a}\\))$`);
  expect(glass.flat).toBe(test.info().project.name === 'firefox');
  expect(glass.strips).toBe(0);
  expect(glass.rimBlur).toBe('none');
  if (glass.flat) {
    expect(glass.bg).toMatch(alpha('0\\.64'));
    expect(glass.blur).toBe('none');
  } else {
    expect(glass.bg).toMatch(alpha('0\\.55'));
    expect(glass.blur).toContain('blur(2.5px)');
  }
  await expect(group).toHaveAttribute('data-weather-see', '');
  expect(await fill()).toMatch(alpha(glass.flat ? '0\\.64' : '0\\.55'));
  expect(await own('.wc-pane-group')).toBe('rgba(0, 0, 0, 0)');
  expect(await gameClip()).toMatch(/^path\(evenodd, "M -64 -64 H .*Z M /);
  await expect(page.locator('canvas.wc-weather-float')).toHaveCount(0);

  // Moving it: see-through in the same frame, the hole in the game text moves with it.
  const before = await gameClip();
  const moved = await page.evaluate(() => {
    window.__wc!.settings.update((d) => {
      d.layout.floating = d.layout.floating.map((f) => (f.id === 'group' ? { ...f, x: 9, y: 14 } : f));
    });
    window.__wc!.app.cockpit.relayoutNow();
    const g = document.querySelector('.wc-pane-group')!;
    return [g.hasAttribute('data-weather-see'), document.querySelector<HTMLElement>('.wc-game')!.style.clipPath];
  });
  expect(moved[0]).toBe(true);
  expect(moved[1]).not.toBe(before);

  // Over the map (another float): both stay see-through, the lower one holed where the upper one lies
  // (and its glass without blur there: a clip would leave the blur nothing behind it).
  await page.evaluate(() => {
    const m = document.querySelector<HTMLElement>('.wc-pane-map')!;
    const cs = getComputedStyle(document.querySelector('.wc-cockpit')!);
    const cw = parseFloat(cs.getPropertyValue('--cell-w')), ch = parseFloat(cs.getPropertyValue('--cell-h'));
    const x = Math.round(parseFloat(m.style.left) / cw) - 10, y = Math.round(parseFloat(m.style.top) / ch) + 3;
    window.__wc!.settings.update((d) => {
      d.layout.floating = d.layout.floating.map((f) => (f.id === 'group' ? { ...f, x, y } : f));
    });
  });
  await expect(group).toHaveAttribute('data-weather-see', '');
  await expect(page.locator('.wc-pane-map')).toHaveAttribute('data-weather-see', '');
  expect(await own('.wc-pane-map')).toBe('rgba(0, 0, 0, 0)');
  await expect(page.locator('.wc-pane[data-floating][data-weather-under]')).toHaveCount(1);

  // Docked again: no mark.
  await page.evaluate(() =>
    window.__wc!.settings.update((d) => {
      d.layout.floating = d.layout.floating.filter((f) => f.id !== 'group');
      d.layout.docks.right.tracks[0]!.items.push({ id: 'group', desired: 10 });
    }),
  );
  await expect(group).not.toHaveAttribute('data-floating');
  await expect(group).not.toHaveAttribute('data-weather-see');

  // Off: everything opaque again.
  await page.evaluate(() => window.__wc!.settings.update({ weather: { enabled: false } }));
  await expect(page.locator('.wc-cockpit[data-weather]')).toHaveCount(0);
  await expect(page.locator('.wc-pane[data-weather-see]')).toHaveCount(0);
  await expect(page.locator('.wc-pane[data-weather-under]')).toHaveCount(0);
  expect(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.wc-cockpit > *')].filter((e) => e.style.clipPath).length)).toBe(0);
  expect(errors).toEqual([]);
});

// Owner feedback 33: `#weather demo` plays every effect with a caption box,
// then hands the effects back to the game. `x40` (hidden) runs the wall
// clock 40 times faster.
test('#weather demo: turns the effects on, captions each step, ends unpinned and off again; #weather stop aborts', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?replay');
  await expect(page.locator('.wc-app')).toBeVisible();
  const field = page.locator('.wc-input-field');
  const type = async (text: string): Promise<void> => {
    await field.fill(text);
    await page.keyboard.press('Enter');
  };
  const box = page.locator('.wc-cockpit > .wc-wdemo');
  const step = box.locator('.wc-wdemo-step');
  const state = () => page.evaluate(() => window.__wc!.app.weather!.controller?.state() ?? null);

  // Off before: the demo turns it on and off again.
  expect(await page.evaluate(() => window.__wc!.settings.get().weather.enabled)).toBe(false);
  await type('#weather demo x40');
  await expect(box).toBeVisible();
  await expect(box.locator('.wc-wdemo-title')).toHaveText('Weather demo');
  await expect(step).not.toHaveText('');
  await expect(box.locator('.wc-wdemo-hint')).toHaveText('#weather stop to end');
  await expect(page.locator('.wc-cockpit[data-weather]')).toHaveCount(1);
  // the step after the sunrise brings the day, the one after the sunset the
  // night (Event.Sun light / dark; ADR 0093); at x40 each lasts over a second
  // (a caption step lasts a quarter second there: too short to wait for)
  await expect.poll(state, { intervals: [50] }).toMatchObject({ clock: 'day' });
  await expect.poll(state, { intervals: [50] }).toMatchObject({ clock: 'night' });
  await expect(box).toHaveCount(0, { timeout: 10_000 });
  await expect(page.locator('.wc-rows .wc-row').filter({ hasText: 'Weather demo done; the effects are off again.' })).toHaveCount(1);
  expect(await page.evaluate(() => window.__wc!.settings.get().weather.enabled)).toBe(false);
  await expect(page.locator('.wc-cockpit > canvas.wc-weather-layer')).toHaveCount(0);

  // On before, with the game's values: unpinned afterwards, the game's values again.
  await page.evaluate(() => window.__wc!.settings.update({ weather: { enabled: true } }));
  await expect(page.locator('.wc-cockpit[data-weather]')).toHaveCount(1);
  await page.evaluate(() => {
    const bus = window.__wc!.app.bus;
    bus.emit('gmcp', { pkg: 'Char.Vitals', key: 'char.vitals', data: { weather: '~', fog: '-', position: 'resting' } });
  });
  await expect.poll(state).toMatchObject({ weather: '~', fog: '-', position: 'resting' });
  await type('#weather demo x40');
  await expect(box).toBeVisible();
  await expect.poll(state).toMatchObject({ position: 'standing' });
  await expect(box).toHaveCount(0, { timeout: 10_000 });
  expect(await state()).toMatchObject({ weather: '~', fog: '-', position: 'resting' });
  expect(await page.evaluate(() => window.__wc!.settings.get().weather.enabled)).toBe(true);

  // #weather stop ends it at once.
  await type('#weather demo');
  await expect(step).toHaveText('Night · stars');
  expect(await state()).toMatchObject({ clock: 'night', weather: ' ' });
  await type('#weather stop');
  await expect(box).toHaveCount(0);
  expect(await state()).toMatchObject({ weather: '~', fog: '-', position: 'resting' });
  await expect(page.locator('.wc-rows .wc-row').filter({ hasText: 'Weather demo stopped.' })).toHaveCount(1);
  expect(errors).toEqual([]);
});

// Stage 82 part D (ADR 0178): a dock is one entry in the worker's scene,
// with `rims` along the stretches that face the game; its docked panes go
// as borderless ones without a tint.
test('the worker is told the docks: the right dock with its rim along the game side, its panes borderless (stage 82 D)', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?replay');
  await expect(page.locator('.wc-pane-character')).toBeVisible();
  await page.evaluate(() => window.__wc!.settings.update({ weather: { enabled: true } }));
  await expect(page.locator('.wc-cockpit[data-weather]')).toHaveCount(1);
  const geo = () => page.evaluate(() => window.__wc!.app.weather!.controller!.engine.geometry());
  const dockOf = async () => (await geo()).panes.find((p) => p.id === 'dock:right');
  await expect.poll(async () => (await dockOf())?.rims?.length ?? 0).toBeGreaterThan(0);
  const g = await geo();
  const dock = g.panes.find((p) => p.id === 'dock:right')!;
  const gameRight = g.out.x + g.out.w;
  // Its game side is rim from the top of the game down past its bottom (the input row's edge too).
  const l = dock.rims!.filter((r) => r.side === 'l');
  expect(l.length).toBeGreaterThan(0);
  expect(Math.min(...l.map((r) => r.a0))).toBeLessThanOrEqual(g.out.y + 1);
  expect(Math.max(...l.map((r) => r.a1))).toBeGreaterThanOrEqual(g.out.y + g.out.h - 1);
  // No rim on the screen's edges.
  expect(dock.rims!.filter((r) => r.side === 't' || r.side === 'r')).toEqual([]);
  // The box from just right of the game (the band's outer edge, in the edge column) to the screen's edge.
  expect(dock.x).toBeGreaterThanOrEqual(gameRight - 0.5);
  expect(dock.x - gameRight).toBeLessThan(g.cell.w);
  expect(dock.x + dock.w).toBeCloseTo(g.W, 0);
  expect(dock.border).toBeGreaterThan(0);
  expect(dock.plate).toBeUndefined();
  expect([dock.clear, dock.floating, dock.z]).toEqual([false, false, 0]);
  // The docks first; every docked pane borderless, without a tint, inside the dock.
  expect(g.panes[0]!.id).toMatch(/^dock:/);
  const docked = g.panes.filter((p) => !p.id.startsWith('dock:') && !p.floating);
  expect(docked.map((p) => p.id)).toContain('character');
  for (const p of docked) {
    expect([p.id, p.border, p.bg, p.rims]).toEqual([p.id, 0, null, undefined]);
    expect(p.box.x).toBeGreaterThanOrEqual(dock.box.x - 0.5);
  }
  // The border off: the dock sends no band; clear: `clear`.
  await page.evaluate(() => window.__wc!.settings.update({ dockLook: { border: false } }));
  await expect.poll(async () => (await dockOf())?.border).toBe(0);
  await page.evaluate(() => window.__wc!.settings.update({ dockLook: { border: true, background: 'clear' } }));
  await expect.poll(async () => (await dockOf())?.clear).toBe(true);
  expect((await dockOf())!.border).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

// WC_SHOTS=<dir> (chromium): the stage pictures of part D, the default
// layout: snow clinging to the right dock's game-side band (and none on
// its docked panes), and a sunrise's light glinting on that edge.
test('stage 82 D pictures: snow on the right dock\'s edge, light on it', async ({ page }) => {
  const SHOTS = process.env.WC_SHOTS;
  test.skip(!SHOTS || test.info().project.name !== 'chromium', 'WC_SHOTS (chromium) only');
  test.setTimeout(150_000);
  await page.goto('/?fixture=gmcp-demo.log&speed=0');
  await expect(page.locator('.wc-rows .wc-row').filter({ hasText: '[SYSTEM] Replay finished.' })).toHaveCount(1);
  await page.evaluate(async () => {
    await window.__wc!.weather();
  });
  await expect(page.locator('.wc-cockpit[data-weather]')).toHaveCount(1);
  await expect(page.locator('.wc-pane-map .wc-pane-content')).toHaveAttribute('data-map-state', /^(ready|loaded)$/, { timeout: 15_000 });
  await page.mouse.move(400, 300);
  // Snow by day, built up 4× faster: the dusting settles over half a minute.
  await page.evaluate(() => {
    window.__weather!.jump({ clock: 'day', light: '*', sunU: 0.5, moonUp: false, moonU: -1, weather: '*', fog: '' });
    window.__weather!.setSpeed(4);
  });
  await page.waitForTimeout(35_000);
  await page.screenshot({ path: `${SHOTS}/82-d-snow.png` });
  // A clear sunrise, 22 s before the day: its beams cross the dock's edge and glint there.
  await page.evaluate(() => {
    window.__weather!.setSpeed(1);
    window.__weather!.jump({ clock: 'night', light: '', sunU: -1, weather: ' ', dayAt: Date.now() + 40_000 });
  });
  await page.waitForTimeout(18_000);
  await page.screenshot({ path: `${SHOTS}/82-d-glint.png` });
});
