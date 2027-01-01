// Stage 109 session 5a (ADR 0219): the search on the map. Against the login
// mock, which keeps every byte the page sends: nothing of the search does.
// (map-search.spec.ts is the script API's.)
//
// WC_SEARCH_SHOTS=<folder>: the pictures for the owner are written there too.
import { expect, test } from '@playwright/test';
import { formatGmcpRecord, formatInbound } from '../../src/capture/format';
import { LOOKS, MINT, VIEW, apart, box, canvas, card, content, field, glass, inked, inn, kept, line, login, map, nearest, over, place, pressRoom, rows } from './map-play';

const SHOTS = process.env.WC_SEARCH_SHOTS;
const T0 = Date.UTC(2026, 11, 26, 12) * 1000;

const errors: string[] = [];
test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
});
test.afterEach(() => expect(errors).toEqual([]));

test('the glass, sage, a room pointed at, chosen and marked; what is found is lit; Esc; the game hears nothing', async ({ page }) => {
  test.setTimeout(120_000);
  const m = await login(page);
  await place(page, 'float');
  await line(page).focus();
  await page.keyboard.type('say hel');
  const raw = m.raw.length;
  await page.mouse.move(5, 5);
  await expect(glass(page)).toBeHidden();
  await over(page);
  await expect(glass(page)).toBeVisible();
  await expect(line(page)).toBeFocused();
  const before = await inked(page, MINT);

  await glass(page).click();
  await expect(field(page)).toBeFocused();
  await expect(page.locator('.wc-ms-pick')).toHaveCount(11);
  await page.keyboard.type('sage');
  await expect(rows(page).first()).toBeVisible();
  await expect(page.locator('.wc-ms-place[data-on]')).toContainText('All');
  const steps = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.wc-ms-far')].slice(0, 8).map((e) => parseInt(e.dataset.tip ?? '0', 10)));
  expect(steps.length).toBeGreaterThan(2);
  // The map draws out to the nearest of them, and they are lit.
  await expect.poll(() => inked(page, MINT), { timeout: 10_000 }).toBeGreaterThan(before + 20);

  // Pointing lights; a click chooses, and the pointer no longer takes the light.
  await rows(page).nth(1).hover();
  await rows(page).nth(2).hover();
  await expect(rows(page).nth(2)).toHaveAttribute('data-sel', '');
  await rows(page).nth(1).click();
  await expect(rows(page).nth(1)).toHaveAttribute('data-chosen', '');
  await rows(page).nth(2).hover();
  await expect(rows(page).nth(2)).not.toHaveAttribute('data-sel', '');
  await rows(page).nth(0).locator('.wc-ms-mark').click();
  await expect(rows(page).nth(0)).toHaveAttribute('data-marked', '');
  await expect(field(page)).toBeFocused();
  // Enter takes the map there.
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.locator('.wc-map-home')).toHaveAttribute('data-on', '');
  await page.keyboard.press('Shift+Enter');
  await expect(page.locator('.wc-ms-row[data-marked]')).toHaveCount(2);

  await page.keyboard.press('Escape');
  await expect(card(page)).toBeHidden();
  await expect(line(page)).toBeFocused();
  await page.keyboard.type('lo');
  await expect(line(page)).toHaveValue('say hello');
  // (The map is back where it was.)
  await expect(page.locator('.wc-map-home')).not.toHaveAttribute('data-on', '');
  await expect(kept(page)).toContainText('2 marked');
  await page.locator('.wc-ms-kept-go').click();
  await expect(field(page)).toHaveValue('sage');
  await page.locator('.wc-ms-close').click();
  await expect(line(page)).toBeFocused();
  await page.locator('.wc-ms-kept-x').click();
  await expect(kept(page)).toBeHidden();

  expect(m.raw.slice(raw)).toEqual([]);
  await page.keyboard.press('Enter');
  await expect.poll(() => m.sent.flat().at(-1)).toBe('say hello');
});

test('#map words, #map stop; what follows goes to the game; nothing of the field does', async ({ page }) => {
  test.setTimeout(90_000);
  const m = await login(page);
  await place(page, 'float');
  await line(page).focus();
  const n = m.sent.flat().length;
  const raw = m.raw.length;
  // Typed on without a pause: every letter lands where the keys are.
  await page.keyboard.type('#map herb:');
  await page.keyboard.press('Enter');
  await page.keyboard.type('sage');
  await expect(field(page)).toHaveValue('sage');
  await expect(page.locator('.wc-ms-place[data-on]')).toContainText('Herbs');
  await expect(rows(page).first()).toBeVisible();
  await page.keyboard.press('Control+Enter');
  await expect(page.locator('.wc-ms-all')).toHaveText('Unmark all');
  await page.keyboard.press('Escape');
  await expect(kept(page)).toContainText('Herbs: sage');
  await expect(line(page)).toBeFocused();
  expect(m.raw.slice(raw)).toEqual([]);
  await line(page).fill('');
  await page.keyboard.type('#map stop;look');
  await page.keyboard.press('Enter');
  await expect(kept(page)).toBeHidden();
  await expect.poll(() => m.sent.flat().slice(n)).toEqual(['look']);
  await line(page).fill('#map stop');
  await page.keyboard.press('Enter');
  await expect(page.locator('.wc-output')).toContainText('No way is shown, and nothing is marked on the map.');
  // In an alias it does nothing, and says so.
  await line(page).fill('#alias {zz} {#map sage}');
  await page.keyboard.press('Enter');
  await line(page).fill('zz');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  await expect(card(page)).toBeHidden();
  await page.evaluate(() => window.__wc!.settings.update({ panes: { map: { on: false } } }));
  await expect(canvas(page)).toBeHidden();
  await line(page).fill('#map sage');
  await page.keyboard.press('Enter');
  await expect(page.locator('.wc-output')).toContainText('The map is not shown: turn on the Map pane.');
  expect(m.sent.flat().slice(n)).toEqual(['look']);
});

test('whose the keys are: the field, the line after a click in the text, a room pressed while it is open', async ({ page }) => {
  test.setTimeout(90_000);
  const m = await login(page);
  await place(page, 'float');
  const raw = m.raw.length;
  await over(page);
  await glass(page).click();
  await page.keyboard.type('inn');
  await expect(rows(page).first()).toBeVisible();
  // A press on the map: the box, and the field keeps the keys.
  await page.waitForTimeout(1500);
  await pressRoom(page);
  await expect(field(page)).toBeFocused();
  // Esc closes what was opened last: the box, then the search. Opening the search closes a box.
  await expect(box(page)).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(box(page)).toHaveCount(0);
  await expect(field(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(card(page)).toBeHidden();
  await page.waitForTimeout(900);
  await pressRoom(page);
  await expect(box(page)).toHaveCount(1);
  await page.keyboard.press('Control+f');
  await expect(field(page)).toBeFocused();
  await expect(box(page)).toHaveCount(0);
  await page.keyboard.type('inn');
  await expect(rows(page).first()).toBeVisible();
  // The text of the game: the line has them, the search stays.
  const game = (await page.locator('.wc-game').boundingBox())!;
  await page.mouse.click(game.x + 20, game.y + game.height - 40);
  await expect(line(page)).toBeFocused();
  await page.keyboard.type('lo');
  await expect(field(page)).toHaveValue('inn');
  await expect(line(page)).toHaveValue(/lo$/);
  await expect(card(page)).toBeVisible();
  // Esc closes what lies on the map before it is the line's.
  await page.keyboard.press('Escape');
  await expect(card(page)).toBeHidden();
  await expect(box(page)).toHaveCount(0);
  // The map turned off while it is open: the line has the keys.
  await line(page).fill('');
  await over(page);
  await glass(page).click();
  await expect(field(page)).toBeFocused();
  await page.evaluate(() => window.__wc!.settings.update({ panes: { map: { on: false } } }));
  await expect(line(page)).toBeFocused();
  expect(m.raw.slice(raw)).toEqual([]);
});

test('Ctrl+F is the search only while the pointer is over the map, and not when the player has a macro on it', async ({ page }) => {
  const m = await login(page);
  await place(page, 'float');
  /** Pressed; true: the page took it, false: it is the browser's. */
  const press = () => page.evaluate(() => !document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', code: 'KeyF', ctrlKey: true, bubbles: true, cancelable: true })));
  await line(page).focus();
  await page.mouse.move(5, 5);
  expect(await press()).toBe(false);
  await expect(card(page)).toBeHidden();
  await over(page);
  await page.keyboard.press('Control+f');
  await expect(field(page)).toBeFocused();
  await page.keyboard.type('sage');
  await page.keyboard.press('Control+f');
  await page.keyboard.type('inn');
  await expect(field(page)).toHaveValue('inn');
  await page.keyboard.press('Escape');
  // The bundled Map search has the key elsewhere, not here.
  await page.evaluate(() => window.__wc!.shell.scripts.setEnabled('mapsearch', true));
  const find = page.locator('.wc-pane[data-pane="mapsearch/main"]');
  await expect(find).toBeVisible();
  await over(page);
  await page.keyboard.press('Control+f');
  await expect(field(page)).toBeFocused();
  await expect(find).toBeVisible();
  await page.keyboard.press('Escape');
  // A macro of one's own goes first, also here.
  await line(page).fill('#macro {Ctrl+F} {flee}');
  await page.keyboard.press('Enter');
  await over(page);
  await line(page).focus();
  await page.keyboard.press('Control+f');
  await expect.poll(() => m.sent.flat().at(-1)).toBe('flee');
  await expect(card(page)).toBeHidden();
});

for (const [look, appearance] of Object.entries(LOOKS)) test(`nothing lies on anything else, ${look}: floating, borderless, docked, and narrower than 24 columns`, async ({ page }) => {
  test.setTimeout(240_000);
  const m = await login(page);
  await page.evaluate((a) => window.__wc!.settings.update({ appearance: a }), appearance);
  m.gmcp('Group.Set', [
    { id: 1, type: 'you', name: 'Rasta', position: 'standing', mapid: map.serverId[inn] },
    ...([['Borin', 60, 8], ['Elanor', -50, 30], ['Halbarad', 12, -60], ['Bofur', -70, -6]] as const).map(([name, dx, dy], i) => ({ id: i + 2, name, type: 'ally', label: 0, position: 'standing', room: map.names[nearest(inn, dx, dy)], mapid: map.serverId[nearest(inn, dx, dy)] })),
  ]);
  const kinds = [['float', {}], ['float', { w: 22, h: 14 }], ['bare', {}], ['bare', { w: 22, h: 14 }], ['docked', { h: 11 }], ['docked', { h: 20 }]] as const;
  for (const [where, size] of kinds) {
    const when = `${where} ${JSON.stringify(size)}`;
    await place(page, where, size);
    await over(page);
    await expect(glass(page), when).toBeVisible();
    await page.waitForTimeout(600);
    await apart(page, when);
    await glass(page).click();
    await expect(field(page), when).toBeFocused();
    await page.waitForTimeout(400);
    await apart(page, `${when}, open`);
    await page.keyboard.type('sage');
    await expect(rows(page).first(), when).toBeVisible();
    await page.waitForTimeout(1500);
    await apart(page, `${when}, results`);
    await page.keyboard.press('Control+Enter');
    // Following one of them: the sign finds a place of its own, or has none.
    await page.locator('.wc-pane-group .wc-gp-row[data-key="m3"] .wc-gp-go').click();
    await page.waitForTimeout(1200);
    await apart(page, `${when}, following`);
    await field(page).focus();
    await page.keyboard.press('Escape');
    await expect(kept(page), when).toBeVisible();
    await page.waitForTimeout(600);
    await apart(page, `${when}, marked`);
    await page.locator('.wc-ms-kept-x').click();
    await page.locator('.wc-pane-group .wc-gp-row[data-key="m3"] .wc-gp-go').click();
  }
});

test.describe('touch', () => {
  test.use({ hasTouch: true });
  test('?tablet=desktop: the glass is always there, a tap opens, chooses and marks, each 44 px', async ({ page }) => {
    test.setTimeout(90_000);
    const m = await login(page, { url: '/?tablet=desktop', touch: true });
    await place(page, 'float');
    const raw = m.raw.length;
    await expect(glass(page)).toBeVisible();
    await glass(page).tap();
    await expect(field(page)).toBeFocused();
    await page.keyboard.type('sage');
    await expect(rows(page).first()).toBeVisible();
    await rows(page).nth(1).tap();
    await expect(rows(page).nth(1)).toHaveAttribute('data-chosen', '');
    if (await page.evaluate(() => document.documentElement.classList.contains('wc-touch'))) {
      for (const of of [rows(page).nth(1).locator('.wc-ms-mark'), page.locator('.wc-ms-close'), page.locator('.wc-ms-place').first()]) {
        const b = (await of.boundingBox())!;
        expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44);
      }
    }
    await rows(page).nth(1).locator('.wc-ms-mark').tap();
    await page.locator('.wc-ms-close').tap();
    await expect(kept(page)).toBeVisible();
    expect(m.raw.slice(raw)).toEqual([]);
  });
});

test('a saved run in the player has no search, and Ctrl+F is the browser\'s there', async ({ page }) => {
  await page.setViewportSize(VIEW);
  await page.goto('/');
  await expect(page.locator('.wc-start .wc-sm-item').first()).toBeVisible({ timeout: 20_000 });
  await page.evaluate(() => window.__wc!.settings.update({ panes: { map: { on: true } } }));
  const text = Array.from({ length: 60 }, (_, i) =>
    [
      ...(i ? [] : [formatGmcpRecord(T0, 'Char.Name', JSON.stringify({ name: 'Seeker', fullname: 'Seeker the Mock' }))]),
      formatGmcpRecord(T0 + i * 1_000_000, 'Room.Info', JSON.stringify({ id: map.serverId[inn], name: map.names[inn], desc: map.descs[inn], exits: {} })),
      formatInbound(T0 + i * 1_000_000, map.names[inn]!),
    ].join('\n'),
  ).join('\n') + '\n';
  await page.evaluate((text) => {
    const w = window as unknown as { __wc: { shell: { openPlayerChain(c: unknown[], e: unknown[], i: { character: string }): Promise<{ ok: boolean }> } } };
    const meta = { runId: 'Seeker/1', character: 'Seeker', startedUs: Number(text.slice(0, 16)), endedUs: null, sealed: true, bytes: text.length, lines: 0 };
    return w.__wc.shell.openPlayerChain([{ meta, text }], [], { character: 'Seeker' });
  }, text);
  const player = page.locator('.wc-player');
  await expect(player.locator('.wc-pane-map .wc-pane-content')).toHaveAttribute('data-map-room', String(inn), { timeout: 30_000 });
  await player.locator('.wc-map-canvas').hover();
  await expect(player.locator('.wc-ms-glass')).toHaveCount(0);
  expect(await page.evaluate(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', code: 'KeyF', ctrlKey: true, bubbles: true, cancelable: true })))).toBe(true);
});

// The pictures for the owner, twice as large: only when asked for.
test.describe('pictures', () => {
  test.use({ deviceScaleFactor: 2 });
  test('pictures', async ({ page }) => {
    test.skip(!SHOTS, 'WC_SEARCH_SHOTS is not set');
    test.setTimeout(240_000);
    await login(page);
    const shot = async (name: string, ...of: string[]): Promise<void> => {
      await page.waitForTimeout(1500);
      const all = (await Promise.all(of.map((s) => page.locator(s).boundingBox()))).filter((r) => r !== null);
      const [x, y] = [Math.max(0, Math.min(...all.map((r) => r.x)) - 12), Math.max(0, Math.min(...all.map((r) => r.y)) - 12)];
      const [right, foot] = [Math.min(VIEW.width, Math.max(...all.map((r) => r.x + r.width)) + 12), Math.min(VIEW.height, Math.max(...all.map((r) => r.y + r.height)) + 12)];
      await page.screenshot({ path: `${SHOTS}/${name}.png`, clip: { x, y, width: right - x, height: foot - y } });
    };
    for (const [look, appearance] of Object.entries(LOOKS)) {
      await page.evaluate((a) => window.__wc!.settings.update({ appearance: a }), appearance);
      // (In a small pane the results are beside it: they are in the picture.)
      for (const [size, where, o] of [['large', 'float', { w: 84, h: 34 }], ['docked', 'docked', { h: 40 }], ['narrow', 'float', { w: 22, h: 14 }]] as const) {
        await place(page, where, o);
        await over(page);
        await shot(`${look}-${size}-1-glass`, '.wc-pane-map');
        await glass(page).click();
        await shot(`${look}-${size}-2-open`, '.wc-pane-map', ...(size !== 'large' ? ['.wc-ms-rest'] : []));
        await page.keyboard.type('sage');
        await expect(rows(page).first()).toBeVisible();
        await rows(page).nth(0).locator('.wc-ms-mark').click();
        await rows(page).nth(1).locator('.wc-ms-mark').click();
        await over(page);
        await shot(`${look}-${size}-3-sage`, '.wc-pane-map', ...(size !== 'large' ? ['.wc-ms-rest'] : []));
        await rows(page).nth(2).hover();
        await page.mouse.move(...(await rows(page).nth(2).boundingBox().then((b) => [b!.x + 60, b!.y + 12] as const)));
        await shot(`${look}-${size}-4-pointed`, '.wc-pane-map', ...(size !== 'large' ? ['.wc-ms-rest'] : []));
        await page.keyboard.press('Enter');
        await shot(`${look}-${size}-5-enter`, '.wc-pane-map', ...(size !== 'large' ? ['.wc-ms-rest'] : []));
        await page.keyboard.press('Escape');
        await shot(`${look}-${size}-6-marked`, '.wc-pane-map');
        await page.locator('.wc-ms-kept-x').click();
      }
    }
  });
});
