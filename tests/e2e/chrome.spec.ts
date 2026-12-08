// Stage 2 package C: start page, profiles, Options and the page flow,
// against a mocked MUME WebSocket (nothing reaches the real server). The
// ESC menu is the phone's since stage 30f (ADR 0112):
// tests/e2e/phone-esc-menu.spec.ts. Options left the start page in stage
// 32 and its TUI frames went with the old phone layout in stage 55: the
// settings are the Settings popup's (tests/e2e/settings-popup.spec.ts).
import { type Page, type WebSocketRoute, expect, test } from '@playwright/test';
import { lookBox } from './look';

const IAC = 255;
const WILL = 251;
const GMCP = 201;

interface Mock {
  server: () => WebSocketRoute | null;
  opened: () => number;
}

async function mockMume(page: Page): Promise<Mock> {
  let server: WebSocketRoute | null = null;
  let opened = 0;
  await page.routeWebSocket('wss://mume.org/ws-play/', (ws) => {
    server = ws;
    opened++;
    ws.send(Buffer.concat([Buffer.from([IAC, WILL, GMCP]), Buffer.from('\r\nBy what name do you wish to be known? ')]));
  });
  return { server: () => server, opened: () => opened };
}

const start = (page: Page) => page.locator('.wc-start');
const overlay = (page: Page) => page.locator('.wc-overlay');
const startSel = (page: Page) => page.locator('.wc-start .wc-frame:not([hidden]) .wc-sm-item.is-sel .wc-sm-label');
const startRow = (page: Page, key: string) => page.locator(`.wc-start .wc-sm-item[data-key="${key}"]`);
/** The Profile list (the new look, ADR 0125). */
const plist = (page: Page) => page.locator('.wc-start .wc-frame:not([hidden]) .wc-pl');
const plCursor = (page: Page) => plist(page).locator('.wc-pl-row.is-on');
const plFlash = (page: Page) => plist(page).locator('.wc-lk-flash');
const settings = (page: Page) => page.evaluate(() => window.__wc!.settings.get());

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

async function openStart(page: Page): Promise<Mock> {
  const mock = await mockMume(page);
  await page.goto('/');
  await expect(startSel(page)).toHaveText('Enter MUME');
  return mock;
}

async function enterMume(page: Page): Promise<Mock> {
  const mock = await openStart(page);
  await page.keyboard.press('Enter');
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^login/);
  return mock;
}

test('start page: wordmark, menu, quote and almanac over the sky; no connection until Enter MUME', async ({ page }) => {
  const errors = watchErrors(page);
  const mock = await openStart(page);
  await expect(start(page)).toBeVisible();
  await expect(page.locator('.wc-start .wc-start-skyhost')).toHaveCount(1);
  await expect(page.locator('.wc-start .wc-start-brand .wc-wordmark')).toBeVisible();
  // No pixel banner and no key-hint row (stage 41).
  await expect(page.locator('.wc-start .wc-banner')).toHaveCount(0);
  await expect(page.locator('.wc-start .wc-footer')).toHaveCount(0);
  const rows = page.locator('.wc-start .wc-frame:not([hidden]) .wc-sm-item .wc-sm-label');
  // Stage 67 (ADR 0149): Enter MUME, then Profile, Scripts and History, About last; Profile carries the profile's name.
  await expect(rows).toHaveText(['Enter MUME', 'Profile', 'Scripts', 'History', 'About']);
  await expect(startRow(page, 'profile').locator('.wc-sm-note')).toHaveText('(default)');
  await expect(page.locator('.wc-start .wc-sm-item u.wc-sk')).toHaveText(['E', 'P', 'S', 'H', 'A']);
  await expect(page.locator('.wc-start .wc-sm-quote cite')).not.toBeEmpty();
  await expect(page.locator('.wc-start .wc-start-almanac')).toContainText(/, the \d+(st|nd|rd|th) of /);
  await expect(page.locator('.wc-start .wc-start-almanac')).toContainText(/\d+:\d\d(am|pm) · (dawn|day|dusk|night) · T\.A\. \d+/);
  await expect(page.locator('.wc-start .wc-start-almanac')).toContainText(/WebCockpit \d+\.\d+\.\d+/);
  // The panel sits under the wordmark, the quote under the panel.
  const brand = await page.locator('.wc-start .wc-start-brand').boundingBox();
  const panel = await page.locator('.wc-start .wc-sm-panel').boundingBox();
  const quote = await page.locator('.wc-start .wc-sm-quote').boundingBox();
  expect(panel!.y).toBeGreaterThanOrEqual(brand!.y + brand!.height);
  expect(quote!.y).toBeGreaterThan(panel!.y + panel!.height);
  expect(mock.opened()).toBe(0);
  await expect(page.locator('.wc-app')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the almanac follows the game clock, a minute a second', async ({ page }) => {
  await openStart(page);
  const time = page.locator('.wc-start .wc-alm-m');
  const t0 = await time.textContent();
  await expect.poll(() => time.textContent(), { timeout: 4000 }).not.toBe(t0);
});

/** The wordmark sheen's animations, as `playState/iterations`. */
const sheenAnims = (page: Page) =>
  page.evaluate(() =>
    document
      .getAnimations()
      .filter((a) => (a.effect as KeyframeEffect | null)?.target?.closest('[data-wcw="sheen-band"]'))
      .map((a) => `${a.playState}/${a.effect!.getComputedTiming().iterations}`),
  );

test('the wordmark sheen passes once in a while and rests in between', async ({ page }) => {
  await openStart(page);
  // ADR 0126 addendum: one finite pass a few seconds after the page shows, no running animation otherwise.
  // ADR 0204: the pass stands paused between the quiet page's steps (never on the browser's clock), its time moved
  // about 20 times a second.
  expect(await sheenAnims(page)).toEqual([]);
  await expect.poll(() => sheenAnims(page), { timeout: 10_000, intervals: [200] }).toEqual(['paused/1']);
  const moves = await page.evaluate(async () => {
    const a = document.getAnimations().find((x) => (x.effect as KeyframeEffect | null)?.target?.closest('[data-wcw="sheen-band"]'))!;
    const seen = new Set<string>();
    const t0 = performance.now();
    while (performance.now() - t0 < 1000) {
      seen.add(String(a.currentTime));
      await new Promise((r) => setTimeout(r, 4));
    }
    return seen.size - 1;
  });
  expect(moves).toBeGreaterThanOrEqual(12);
  expect(moves).toBeLessThanOrEqual(22);
  await expect.poll(() => sheenAnims(page), { timeout: 10_000, intervals: [200] }).toEqual([]);
  await page.waitForTimeout(1500);
  expect(await sheenAnims(page)).toEqual([]);
});

test('a sheen pass running on Enter MUME stops with the leaving page', async ({ page }) => {
  await openStart(page);
  await expect.poll(() => sheenAnims(page), { timeout: 10_000, intervals: [200] }).toEqual(['paused/1']);
  await page.keyboard.press('Enter');
  await expect(page.locator('.wc-start.is-leaving')).toHaveCount(1);
  await expect.poll(() => sheenAnims(page), { timeout: 1000, intervals: [100] }).toEqual([]);
});

test('keyboard navigation, History, About and ESC', async ({ page }) => {
  await openStart(page);
  await page.keyboard.press('ArrowUp');
  await expect(startSel(page)).toHaveText('About');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  // History opens; Esc returns with the cursor kept.
  await expect(lookBox(page).locator('.wc-lk-hood-t')).toHaveText('History');
  await page.keyboard.press('Escape');
  await expect(startSel(page)).toHaveText('History');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Space');
  // About: the leaf with the version at its head (stage 47).
  await expect(lookBox(page).locator('.wc-lk-hood-t')).toHaveText('About');
  await expect(lookBox(page).locator('.wc-about-ver')).toHaveText(/^WebCockpit \d+\.\d+\.\d+/);
  await page.keyboard.press('Escape');
  await expect(startSel(page)).toHaveText('About');
  // ESC on the main page does nothing.
  await page.keyboard.press('Escape');
  await expect(startSel(page)).toHaveText('About');
  // A letter goes straight to its row.
  await page.keyboard.press('h');
  await expect(lookBox(page).locator('.wc-lk-hood-t')).toHaveText('History');
  await page.keyboard.press('Escape');
  await expect(startSel(page)).toHaveText('History');
  // Hover selects; clicking selects and activates.
  await startRow(page, 'history').hover();
  await expect(startSel(page)).toHaveText('History');
  await startRow(page, 'scripts').click();
  // Scripts: the large lantern box (stage 44).
  await expect(lookBox(page).locator('.wc-lk-hood-t')).toHaveText('Scripts');
  await expect(lookBox(page).locator('.wc-scr')).toBeVisible();
});

test('Enter MUME shows the cockpit and connects; Esc opens the Exit popup, no menu (ADR 0112)', async ({ page }) => {
  const mock = await enterMume(page);
  expect(mock.opened()).toBe(1);
  await expect(start(page)).toBeHidden({ timeout: 10_000 });
  const field = page.locator('.wc-input-field');
  await expect(field).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('.wc-pop-exit')).toBeVisible();
  await expect(overlay(page)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('.wc-pop')).toHaveCount(0);
  // The keys stay with the game input.
  await expect(field).toBeFocused();
  await page.keyboard.type('xyz');
  await expect(field).toHaveValue('xyz');
});

test('a disconnect shows the Disconnected notice and opens no menu (ADR 0100, 0112); Enter or its button reconnects', async ({ page }) => {
  const mock = await enterMume(page);
  const notice = page.locator('.wc-mb-disc');
  await expect(notice).toBeHidden();
  await mock.server()!.close();
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^disconnected/);
  await expect(notice).toBeVisible();
  await expect(notice).toHaveText('DisconnectedReconnect Enter');
  await page.waitForTimeout(300);
  await expect(overlay(page)).toHaveCount(0);
  // Enter in the input reconnects (spec §2.2).
  await expect(page.locator('.wc-input-field')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^login/);
  await expect(notice).toBeHidden();
  expect(mock.opened()).toBe(2);
  // A user disconnect shows it too (ADR 0100); its button reconnects.
  await page.locator('.wc-input-field').fill('#disconnect');
  await page.keyboard.press('Enter');
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^disconnected/);
  await expect(notice).toBeVisible();
  await expect(overlay(page)).toHaveCount(0);
  await page.locator('.wc-mb-rc').click();
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^login/);
  await expect(notice).toBeHidden();
  await expect(page.locator('.wc-input-field')).toBeFocused();
  expect(mock.opened()).toBe(3);
});

test('no auto-open when the first connection never reaches login', async ({ page }) => {
  await page.routeWebSocket('wss://mume.org/ws-play/', (ws) => {
    void ws.close();
  });
  await page.goto('/');
  await expect(startSel(page)).toHaveText('Enter MUME');
  await page.keyboard.press('Enter');
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^disconnected/);
  await page.waitForTimeout(300);
  await expect(overlay(page)).toHaveCount(0);
});

test('Exit returns to the start page and closes the connection; Enter MUME again', async ({ page }) => {
  const mock = await enterMume(page);
  let closed = false;
  mock.server()!.onClose(() => (closed = true));
  // The bar's Exit popup (ADR 0099); the phone's Exit session: phone-esc-menu.spec.ts.
  await page.locator('.wc-mb[data-mb="exit"]').click();
  await expect(page.locator('.wc-pop-exit')).toBeFocused();
  await page.keyboard.press('y');
  await expect(start(page)).toBeVisible();
  await expect(startSel(page)).toHaveText('Enter MUME');
  await expect(page.locator('.wc-app')).toBeHidden();
  await expect(overlay(page)).toBeHidden();
  await expect.poll(() => closed).toBe(true);
  // And back in again.
  await page.keyboard.press('Enter');
  await expect(page.locator('.wc-app')).toBeVisible();
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^login/);
});

test('Options → Text input: auto-clear and autosuggest apply live (ADR 0063, 0066)', async ({ page }) => {
  await enterMume(page);
  const field = page.locator('.wc-input-field');
  const ghost = page.locator('.wc-input-ghost');
  await field.focus();
  await page.keyboard.type('kill orc the great');
  await page.keyboard.press('Enter');
  await expect(field).toHaveValue('kill orc the great');

  // In play: the Settings popup's Text input tab (ADR 0107); the start page's frame below.
  await page.locator('.wc-mb[data-mb="settings"]').click();
  await page.locator('.wc-ck-tab[data-tab="input"]').click();
  const toggle = (label: string) => page.locator(`.wc-sp-settings .wc-ck-tg[aria-label="${label}"]`);
  await expect(toggle('Auto-clear input')).toHaveAttribute('aria-checked', 'false');
  await toggle('Auto-clear input').click();
  await expect(toggle('Auto-clear input')).toHaveAttribute('aria-checked', 'true');
  await toggle('Autosuggest').click();
  await expect(toggle('Autosuggest')).toHaveAttribute('aria-checked', 'true');
  expect((await settings(page)).input).toEqual({ autoClear: true, autosuggest: true });
  await page.keyboard.press('Escape');
  await expect(page.locator('.wc-pop')).toHaveCount(0);
  await expect(field).toBeFocused();

  // Autosuggest: greyed after a space, Tab takes a word, Right the rest.
  await page.keyboard.press('Control+a');
  await page.keyboard.type('kill');
  await expect(ghost).toBeHidden();
  await page.keyboard.type(' ');
  await expect(ghost).toBeVisible();
  await expect(ghost).toHaveText('orc the great');
  // The ghost starts where the caret stands, right after the line.
  const xs = await page.evaluate(() => {
    const g = document.querySelector('.wc-input-ghost')!;
    const r = document.createRange();
    r.selectNodeContents(g);
    return [r.getClientRects()[0]!.left, document.querySelector('.wc-caret')!.getBoundingClientRect().left];
  });
  expect(Math.abs(xs[0]! - xs[1]!)).toBeLessThan(1);
  await page.keyboard.press('Tab');
  await expect(field).toHaveValue('kill orc');
  await expect(field).toBeFocused();
  await expect(ghost).toHaveText(' the great');
  await page.keyboard.press('ArrowRight');
  await expect(field).toHaveValue('kill orc the great');
  await expect(ghost).toBeHidden();
  // Auto-clear: Enter leaves the line empty; Up still recalls.
  await page.keyboard.press('Enter');
  await expect(field).toHaveValue('');
  await page.keyboard.press('ArrowUp');
  await expect(field).toHaveValue('kill orc the great');
  await page.evaluate(() => window.__wc!.settings.reset());
});

test('profiles: create, rename, delete, export and import', async ({ page }) => {
  await openStart(page);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(plist(page).locator('.wc-lk-hood-t')).toHaveText('Profiles');
  await expect(plCursor(page)).toContainText('default');
  await expect(plCursor(page).locator('.wc-pl-tag')).toHaveText('Selected');
  // The highlighted row's buttons (no Select on the selected profile); the page's at the foot.
  await expect(plist(page).locator('.wc-pl-acts')).toHaveCount(1);
  await expect(plCursor(page).locator('[data-btn="SELECT"]')).toHaveCount(0);
  await expect(plCursor(page).locator('[data-btn="EDIT"]')).not.toHaveAttribute('aria-disabled', 'true');
  await expect(plCursor(page).locator('[data-btn="DELETE"]')).toHaveAttribute('aria-disabled', 'true');
  await expect(plist(page).locator('.wc-pl-btns .wc-lk-btn')).toHaveText([/New/, /Import/, /Export/]);

  // NEW: invalid name, then a good one, then Blank. Tab: the row's Edit, then New.
  await page.keyboard.press('Tab');
  await expect(plist(page).locator('.wc-lk-btn.is-sel')).toHaveText(/Edit/);
  await page.keyboard.press('Tab');
  await expect(plist(page).locator('.wc-lk-btn.is-sel')).toHaveText(/New/);
  await page.keyboard.press('Enter');
  await expect(page.locator('.wc-lk-dialog[data-dlg="new"] .wc-lk-hood-t')).toHaveText('New Profile');
  await page.keyboard.type('9lives');
  await page.keyboard.press('Enter');
  await expect(page.locator('.wc-lk-dialog[data-dlg="new"] [role="alert"]')).toHaveText('The name must start with a letter.');
  await page.keyboard.press('Control+a');
  await page.keyboard.type('ranger');
  await page.keyboard.press('Enter');
  await expect(page.locator('.wc-lk-dialog[data-dlg="new-how"]')).toContainText('How should ranger start?');
  await page.keyboard.press('b');
  await expect(plFlash(page)).toHaveText('Created "ranger".');
  await expect.poll(async () => (await settings(page)).profile).toBe('ranger');
  await expect(plCursor(page)).toContainText('ranger');
  await expect(plCursor(page).locator('.wc-pl-tag')).toHaveText('Selected');

  // RENAME (its letter).
  await page.keyboard.press('r');
  await expect(page.locator('.wc-lk-dialog[data-dlg="rename"] .wc-lk-hood-t')).toHaveText('Rename Profile');
  await page.keyboard.press('Control+a');
  await page.keyboard.type('hunter');
  await page.keyboard.press('Enter');
  await expect(plFlash(page)).toHaveText('Renamed to "hunter".');
  await expect.poll(async () => (await settings(page)).profile).toBe('hunter');
  await expect(plist(page)).not.toContainText('ranger');

  // EXPORT.
  const download = page.waitForEvent('download');
  await page.locator('.wc-start [data-btn="EXPORT"]').click();
  expect((await download).suggestedFilename()).toBe('hunter.tin');
  await expect(plFlash(page)).toHaveText('Exported hunter.tin.');

  // DELETE: any other key cancels, y deletes.
  await page.locator('.wc-start [data-btn="DELETE"]').click();
  await expect(page.locator('.wc-lk-dialog[data-dlg="delete"]')).toContainText('Delete profile hunter?');
  await page.keyboard.press('x');
  await expect(page.locator('.wc-lk-dialog')).toHaveCount(0);
  await expect(plist(page).locator('.wc-lk-hood-t')).toHaveText('Profiles');
  await page.locator('.wc-start [data-btn="DELETE"]').click();
  await page.keyboard.press('y');
  await expect(plFlash(page)).toHaveText('Deleted "hunter".');
  await expect.poll(async () => (await settings(page)).profile).toBe('default');
  await expect(plist(page)).not.toContainText('hunter');

  // IMPORT: name from the file, _2 on a collision, becomes selected; the
  // import page (stage 43c: Choose files… opens the picker, Enter too) and
  // the receipt come first.
  for (const expected of ['My_Warrior', 'My_Warrior_2']) {
    // (The listener first: Chromium's chooser interception is set up asynchronously.)
    const chooser = page.waitForEvent('filechooser');
    await page.locator('.wc-start [data-btn="IMPORT"]').click();
    await expect(page.locator('.wc-start .wc-frame:not([hidden]) .wc-lk-hood-t:not(.is-out)')).toHaveText('Import');
    await page.keyboard.press('Enter');
    await (await chooser).setFiles({
      name: 'My Warrior.tin',
      mimeType: 'text/plain',
      buffer: Buffer.from('#alias {k} {kill %1}\n'),
    });
    // A native profile: the short receipt, then OK (ESC) back to the list.
    await expect(page.locator('.wc-start .wc-frame:not([hidden]) .wc-imp-ok')).toContainText('nothing changed');
    await page.keyboard.press('Escape');
    await expect(plFlash(page)).toHaveText(`Imported "${expected}" from My Warrior.tin.`);
    await expect.poll(async () => (await settings(page)).profile).toBe(expected);
  }
  const text = await page.evaluate(() => window.__wc!.shell.profiles.get('My_Warrior').then((r) => r?.text));
  expect(text).toBe('#alias {k} {kill %1}\n');

  // SELECT by keyboard in the list.
  await page.keyboard.press('Home');
  await expect(plCursor(page)).toContainText('default');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await settings(page)).profile).toBe('default');
  // Back returns to the menu, Profile still chosen.
  await plist(page).locator('.wc-lk-back').click();
  await expect(startSel(page)).toHaveText('Profile');
});

test('profiles: Enter or a click on the selected profile edits it, on another selects it', async ({ page }) => {
  await openStart(page);
  await page.evaluate(async () => {
    await window.__wc!.shell.profiles.init();
    await window.__wc!.shell.profiles.create('scout', '');
  });
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(plist(page).locator('.wc-lk-hood-t')).toHaveText('Profiles');
  const row = (name: string) => plist(page).locator(`.wc-pl-row[data-name="${name}"]`);
  // The Profile editor's head names the profile (stage 43, ADR 0128).
  const editorTitle = page.locator('.wc-frame:not([hidden]) .wc-pe .wc-pe-name');
  await expect(plCursor(page)).toContainText('default');

  // Keyboard: Enter on the selected profile opens the editor, like Edit.
  await page.keyboard.press('Enter');
  await expect(editorTitle).toHaveText(/^default/);
  await page.keyboard.press('Escape');
  await expect(plist(page)).toBeVisible();

  // Enter on another profile selects it; a second Enter edits it.
  await page.keyboard.press('End');
  await expect(plCursor(page)).toContainText('scout');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await settings(page)).profile).toBe('scout');
  await expect(plist(page)).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(editorTitle).toHaveText(/^scout/);
  await page.keyboard.press('Escape');
  await expect(plist(page)).toBeVisible();

  // Mouse: hover highlights; a click on the highlighted row (its name: the
  // buttons sit in its middle) selects it, the next edits it.
  await row('default').hover();
  await expect(plCursor(page)).toContainText('default');
  await row('default').locator('.wc-pl-n').click();
  await expect.poll(async () => (await settings(page)).profile).toBe('default');
  await expect(plist(page)).toBeVisible();
  await row('default').locator('.wc-pl-n').click();
  await expect(editorTitle).toHaveText(/^default/);
  await page.keyboard.press('Escape');
  await expect(plist(page)).toBeVisible();
  // The row's own buttons show on the hovered row only: Select there, then it goes.
  await row('scout').hover();
  await expect(row('default').locator('.wc-lk-btn')).toHaveCount(0);
  await row('scout').locator('[data-btn="SELECT"]').click();
  await expect.poll(async () => (await settings(page)).profile).toBe('scout');
  await expect(row('scout').locator('[data-btn="SELECT"]')).toHaveCount(0);
  await expect(row('scout').locator('.wc-pl-tag')).toHaveText('Selected');
  // Its Edit opens the editor.
  await row('scout').locator('[data-btn="EDIT"]').click();
  await expect(editorTitle).toHaveText(/^scout/);
  await page.keyboard.press('Escape');
  await expect(plist(page)).toBeVisible();
  // Esc returns to the menu.
  await page.keyboard.press('Escape');
  await expect(startSel(page)).toHaveText('Profile');
});

test('the selected profile shows in the bar\'s Profile tooltip', async ({ page }) => {
  await openStart(page);
  await page.evaluate(async () => {
    await window.__wc!.shell.profiles.create('scout', '');
    window.__wc!.settings.update({ profile: 'scout' });
  });
  await page.keyboard.press('Enter');
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^login/);
  await page.locator('.wc-mb[data-mb="profile"]').hover();
  await expect(page.locator('.wc-mb-tip')).toHaveText('Profile: scout');
});

test('too small a window shows a notice instead of the menu', async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 200 });
  await mockMume(page);
  await page.goto('/');
  await expect(page.locator('.wc-start .wc-start-too-small')).toContainText('Window too small');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  await expect(page.locator('.wc-app')).toHaveCount(0);
  await page.setViewportSize({ width: 1000, height: 700 });
  await expect(startSel(page)).toHaveText('Enter MUME');
});

test('offline modes skip the start page; the bar is there and Esc opens the Exit popup, no menu', async ({ page }) => {
  await page.goto('/?replay');
  await expect(page.locator('.wc-app')).toBeVisible();
  await expect(start(page)).toHaveCount(0);
  await expect(page.locator('.wc-input-field')).toBeFocused();
  await expect(page.locator('.wc-mb-bar')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.wc-pop-exit')).toBeVisible();
  await expect(overlay(page)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('.wc-pop')).toHaveCount(0);
  await expect(page.locator('.wc-input-field')).toBeFocused();
});
