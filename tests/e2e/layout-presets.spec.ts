// The Panes popup's Layouts section (stage 81 part B, ADR 0175; stage 83
// part K): one bundled layout, Default, and up to three of the player's
// own. Default goes back to the new user's layout; "Save current as…" asks
// for a name in a dialog of the look kit; a saved row applies at once, and
// its three buttons rename it, save the present layout over it and delete
// it, each after a dialog. The row that is shown is marked, "Previous
// layout" swaps back and forth, saved layouts and the undo slot survive a
// reload, and a script pane keeps its place. The popup has no Docks
// section. Driven by the offline GMCP demo, so the panes have content.
//
// WC_SHOTS=<dir> saves docs/stages/img/83-k-layouts.png (the section with
// Default and saved layouts), 83-k-save-prompt.png (the save dialog),
// 83-k-layouts-paper.png and 83-k-replace.png.
import { type Locator, type Page, expect, test } from '@playwright/test';

const SHOTS = process.env.WC_SHOTS;
const DEMO = '/?fixture=gmcp-demo.log&speed=0';

const popup = (page: Page) => page.locator('.wc-pop-panes');
const dflt = (page: Page) => popup(page).locator('[data-layout="default"]');
const savedRow = (page: Page, name: string) => popup(page).locator(`.wc-pop-lrow[data-saved="${name}"]`);
const saved = (page: Page, name: string) => savedRow(page, name).locator('.wc-pop-lay');
const mini = (page: Page, name: string, act: 'rename' | 'overwrite' | 'delete') => savedRow(page, name).locator(`.wc-pop-mini[data-act="${act}"]`);
const saveRow = (page: Page) => popup(page).locator('[data-act="save"]');
const previous = (page: Page) => popup(page).locator('[data-act="previous"]');
const dialog = (page: Page, dlg: string) => page.locator(`.wc-ld-host .wc-lk-dialog[data-dlg="layout-${dlg}"]`);
const pane = (page: Page, id: string) => page.locator(`.wc-pane[data-pane="${id}"]`);
const settings = (page: Page) => page.evaluate(() => window.__wc!.settings.get());
const names = async (page: Page) => (await settings(page)).savedLayouts.map((l) => l.name);

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

async function demo(page: Page): Promise<void> {
  await page.goto(DEMO);
  await expect(page.locator('.wc-rows .wc-row').filter({ hasText: '[SYSTEM] Replay finished.' })).toHaveCount(1);
}

async function openPanes(page: Page): Promise<void> {
  if ((await popup(page).count()) === 0) await page.locator('.wc-mb[data-mb="panes"]').click();
  await expect(popup(page)).toBeVisible();
}

/** The layout rows marked as what is shown, by their label. */
const current = (page: Page) =>
  popup(page)
    .locator('.wc-pop-lay[aria-current="true"] .wc-pop-lb')
    .evaluateAll((els) => els.map((e) => e.textContent));

/** The visible rows of the Layouts section, by their label. */
const rows = (page: Page) =>
  popup(page)
    .locator('.wc-pop-layouts .wc-pop-row .wc-pop-lb')
    .evaluateAll((els) => els.filter((e) => !(e.parentElement as HTMLElement).hidden).map((e) => e.textContent));

/** The built-in panes on screen, by id. */
const shown = (page: Page) =>
  page.locator('.wc-pane[data-pane]').evaluateAll((els) =>
    els
      .filter((e) => (e as HTMLElement).offsetParent !== null || getComputedStyle(e).position === 'fixed')
      .filter((e) => e.getBoundingClientRect().width > 0)
      .map((e) => (e as HTMLElement).dataset.pane!)
      .filter((id) => !id.includes('/'))
      .sort(),
  );

async function shot(target: Page | Locator, name: string): Promise<void> {
  if (!SHOTS || test.info().project.name !== 'chromium') return;
  // A dialog's veil fades in.
  await new Promise((r) => setTimeout(r, 700));
  await target.screenshot({ path: `${SHOTS}/${name}.png` });
}

/** Saves the present layout as `name` through the popup and its dialog. */
async function saveAs(page: Page, name: string): Promise<void> {
  await saveRow(page).click();
  const dlg = dialog(page, 'save');
  await expect(dlg).toBeVisible();
  await expect(dlg.locator('input')).toBeFocused();
  await page.keyboard.type(name);
  await page.keyboard.press('Enter');
  await expect(dlg).toHaveCount(0);
}

test.describe('layouts', () => {
  test.use({ viewport: { width: 1920, height: 1080 } });

  test('Default goes back to the new user’s layout; Previous layout swaps back and forth; no Docks section', async ({ page }) => {
    const errors = watchErrors(page);
    await demo(page);
    await openPanes(page);
    await expect(popup(page).locator('.wc-pop-sub')).toHaveText(['Layouts']);
    await expect(popup(page).locator('.wc-pop-docks, .wc-dk')).toHaveCount(0);
    // One bundled layout; Standard, PvP and Airy are gone.
    expect(await rows(page)).toEqual(['Default', 'Save current as…']);
    await expect(saveRow(page).locator('.wc-pop-n')).toHaveText('0/3');
    // The legacy test state (pre-ADR 0078 defaults) is not Default; nothing to go back to yet.
    expect(await current(page)).toEqual([]);
    await expect(previous(page)).toBeHidden();
    const mine = await settings(page);
    await page.evaluate(() => window.__wc!.settings.update((d) => void (d.dockLook = { theme: 'braid', color: 'green', border: false, background: 'clear' })));

    await dflt(page).click();
    await expect.poll(() => current(page)).toEqual(['Default']);
    await expect(dflt(page).locator('.wc-pop-dot')).toHaveClass(/is-on/);
    await expect(previous(page)).toBeVisible();
    await expect.poll(() => shown(page)).toEqual(['character', 'comm', 'group', 'map']);
    // What a new user gets: the default layout, pane toggles and dock look; the theme stays the player's.
    const want = await page.evaluate(async () => {
      const [t, l] = await Promise.all([(import('/src/settings/types.ts' as string) as Promise<typeof import('../../src/settings/types')>), (import('/src/layout/types.ts' as string) as Promise<typeof import('../../src/layout/types')>)]);
      const d = t.defaultSettings();
      return { layout: l.builtinLayout(d.layout), panes: Object.fromEntries(l.PANE_IDS.map((id: string) => [id, (d.panes as Record<string, unknown>)[id]])) };
    });
    const got = await page.evaluate(async () => {
      const l = await (import('/src/layout/types.ts' as string) as Promise<typeof import('../../src/layout/types')>);
      const s = window.__wc!.settings.get();
      return { layout: l.builtinLayout(s.layout), panes: Object.fromEntries(l.PANE_IDS.map((id: string) => [id, (s.panes as Record<string, unknown>)[id]])) };
    });
    expect(got).toEqual(want);
    expect((await settings(page)).dockLook).toEqual({ theme: 'braid', color: 'black', border: true, background: 'glass' });

    // Previous layout: the player's own layout and its dock look, and again forth to Default.
    await previous(page).click();
    await expect.poll(() => current(page)).toEqual([]);
    expect((await settings(page)).layout).toEqual(mine.layout);
    expect((await settings(page)).dockLook).toEqual({ theme: 'braid', color: 'green', border: false, background: 'clear' });
    await previous(page).click();
    await expect.poll(() => current(page)).toEqual(['Default']);

    // A change by hand unmarks it; Default again is the way back.
    await popup(page).locator('.wc-pop-row[data-pane="comm"]').click();
    await expect.poll(() => current(page)).toEqual([]);
    await dflt(page).click();
    await expect.poll(() => current(page)).toEqual(['Default']);
    expect(errors).toEqual([]);
  });

  test('own layouts: save under a name, apply, rename, save over, delete; they survive a reload', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    await demo(page);
    await openPanes(page);
    await dflt(page).click();
    await expect.poll(() => current(page)).toEqual(['Default']);

    // A layout of the player's own: Spells on (off in Default, ADR 0183), Group red, the docks blue and without a border.
    await popup(page).locator('.wc-pop-row[data-pane="timers"]').click();
    await page.evaluate(() =>
      window.__wc!.settings.update((d) => {
        d.panes.group.color = 'red';
        d.dockLook = { ...d.dockLook, color: 'blue', border: false };
      }),
    );
    await expect.poll(() => current(page)).toEqual([]);

    // Save current as…: the look kit's dialog over the cockpit, the popup still open under it.
    await saveRow(page).click();
    const save = dialog(page, 'save');
    await expect(save).toBeVisible();
    await expect(popup(page)).toBeVisible();
    await expect(save.locator('input')).toBeFocused();
    // An empty name and "Default" are refused in the dialog.
    await page.keyboard.press('Enter');
    await expect(save.locator('[role="alert"]')).toHaveText('Enter a name.');
    await page.keyboard.type('default');
    await page.keyboard.press('Enter');
    await expect(save.locator('[role="alert"]')).toContainText('bundled');
    await save.locator('input').fill('With spells');
    await shot(page, '83-k-save-prompt');
    // Blanks round the name and runs of them inside it are cleaned.
    await save.locator('input').fill('  With   spells ');
    await page.keyboard.press('Enter');
    await expect(save).toHaveCount(0);
    expect(await names(page)).toEqual(['With spells']);
    // The focus is back in the popup, on the new row, which is what is shown.
    await expect(saved(page, 'With spells')).toBeFocused();
    await expect.poll(() => current(page)).toEqual(['With spells']);
    await expect(saveRow(page).locator('.wc-pop-n')).toHaveText('1/3');
    const first = (await settings(page)).savedLayouts[0]!;
    expect(first.panes.timers.on).toBe(true);
    expect(first.panes.group.color).toBe('red');
    expect(first.dockLook).toEqual({ color: 'blue', border: false, background: 'glass' });

    // Esc in the dialog cancels; a taken name (whatever the case) is refused.
    await saveRow(page).click();
    await expect(dialog(page, 'save')).toBeVisible();
    await page.keyboard.type('WITH SPELLS');
    await page.keyboard.press('Enter');
    await expect(dialog(page, 'save').locator('[role="alert"]')).toHaveText('"With spells" already exists.');
    await page.keyboard.press('Escape');
    await expect(dialog(page, 'save')).toHaveCount(0);
    await expect(popup(page)).toBeVisible();
    await expect(saveRow(page)).toBeFocused();
    expect(await names(page)).toEqual(['With spells']);

    // Default, then the saved one again: applied at once, Spells on and the docks blue.
    await dflt(page).click();
    await expect.poll(() => shown(page)).toEqual(['character', 'comm', 'group', 'map']);
    await saved(page, 'With spells').click();
    await expect.poll(() => current(page)).toEqual(['With spells']);
    await expect.poll(() => shown(page)).toEqual(['character', 'comm', 'group', 'map', 'timers']);
    expect((await settings(page)).dockLook).toMatchObject({ color: 'blue', border: false });
    await expect(previous(page)).toBeVisible();

    // Rename: the name selected in the dialog, Enter renames, the row follows.
    await mini(page, 'With spells', 'rename').click();
    const ren = dialog(page, 'rename');
    await expect(ren.locator('input')).toHaveValue('With spells');
    await page.keyboard.type('Quiet');
    await page.keyboard.press('Enter');
    await expect(ren).toHaveCount(0);
    expect(await names(page)).toEqual(['Quiet']);
    await expect(saved(page, 'Quiet')).toBeFocused();
    await expect.poll(() => current(page)).toEqual(['Quiet']);

    // Save here: the present layout (Comm off too) replaces what Quiet holds, after a yes.
    await popup(page).locator('.wc-pop-row[data-pane="comm"]').click();
    await expect.poll(() => current(page)).toEqual([]);
    await mini(page, 'Quiet', 'overwrite').click();
    const over = dialog(page, 'overwrite');
    await expect(over).toBeVisible();
    // Any key but Y cancels.
    await page.keyboard.press('x');
    await expect(over).toHaveCount(0);
    expect((await settings(page)).savedLayouts[0]!.panes.comm.on).toBe(true);
    await mini(page, 'Quiet', 'overwrite').click();
    await expect(over).toBeVisible();
    await page.waitForTimeout(400);
    await page.keyboard.press('y');
    await expect(over).toHaveCount(0);
    expect((await settings(page)).savedLayouts[0]!.panes.comm.on).toBe(false);
    await expect.poll(() => current(page)).toEqual(['Quiet']);

    // Two more: three is the most.
    await dflt(page).click();
    await saveAs(page, 'Second');
    await saveAs(page, 'Third');
    expect(await rows(page)).toEqual(['Default', 'Quiet', 'Second', 'Third', 'Save current as…', 'Previous layout']);
    await expect(saveRow(page).locator('.wc-pop-n')).toHaveText('3/3');
    // Saved while Default shows: each of them is what is shown.
    await expect.poll(() => current(page)).toEqual(['Default', 'Second', 'Third']);
    await page.mouse.move(10, 10);
    await shot(popup(page), '83-k-layouts');

    // A fourth: the dialog asks which one to replace; the chosen one keeps its name.
    await popup(page).locator('.wc-pop-row[data-pane="map"]').click();
    await saveRow(page).click();
    const rep = dialog(page, 'replace');
    await expect(rep.locator('.wc-lk-row')).toHaveText([/Quiet/, /Second/, /Third/]);
    await shot(page, '83-k-replace');
    await page.waitForTimeout(400);
    await page.keyboard.press('2');
    await expect(rep).toHaveCount(0);
    expect(await names(page)).toEqual(['Quiet', 'Second', 'Third']);
    expect((await settings(page)).savedLayouts[1]!.panes.map.on).toBe(false);
    await expect.poll(() => current(page)).toEqual(['Second']);
    await expect(saved(page, 'Second')).toBeFocused();

    // A reload: the three are there, Second is shown, and the undo slot too.
    await page.waitForTimeout(400);
    await demo(page);
    await openPanes(page);
    expect(await rows(page)).toEqual(['Default', 'Quiet', 'Second', 'Third', 'Save current as…', 'Previous layout']);
    await expect.poll(() => current(page)).toEqual(['Second']);
    await saved(page, 'Quiet').click();
    await expect.poll(() => shown(page)).toEqual(['character', 'group', 'map', 'timers']);

    // Delete asks first: Cancel keeps it, Y deletes it; what is shown stays.
    await mini(page, 'Third', 'delete').click();
    const del = dialog(page, 'delete');
    await expect(del).toContainText('Third');
    await del.locator('button', { hasText: 'Cancel' }).click();
    await expect(del).toHaveCount(0);
    expect(await names(page)).toEqual(['Quiet', 'Second', 'Third']);
    await mini(page, 'Third', 'delete').click();
    await expect(del).toBeVisible();
    await page.waitForTimeout(400);
    await page.keyboard.press('y');
    await expect(del).toHaveCount(0);
    expect(await names(page)).toEqual(['Quiet', 'Second']);
    await expect(savedRow(page, 'Third')).toHaveCount(0);
    await expect.poll(() => current(page)).toEqual(['Quiet']);
    await expect(saveRow(page).locator('.wc-pop-n')).toHaveText('2/3');
    // The keys are still the popup's: Esc closes it and gives them to the game.
    await expect(popup(page).locator(':focus')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(popup(page)).toHaveCount(0);
    await expect(page.locator('.wc-input-field')).toBeFocused();

    // After a reload the deleted one is gone.
    await page.waitForTimeout(400);
    await demo(page);
    expect(await names(page)).toEqual(['Quiet', 'Second']);
    expect(errors).toEqual([]);
  });

  test('the keys: arrows reach the layout rows and a saved row’s buttons, Enter applies, Esc closes', async ({ page }) => {
    const errors = watchErrors(page);
    await demo(page);
    await openPanes(page);
    await saveAs(page, 'Mine');
    await expect(saved(page, 'Mine')).toBeFocused();
    // ↑ to Default, Enter applies it; Previous layout is the last row then.
    await page.keyboard.press('ArrowUp');
    await expect(dflt(page)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect.poll(() => current(page)).toEqual(['Default']);
    await expect(dflt(page)).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(saved(page, 'Mine')).toBeFocused();
    // → walks the row's buttons; Enter on Rename opens its dialog, Esc gives the focus back to the row.
    await page.keyboard.press('ArrowRight');
    await expect(mini(page, 'Mine', 'rename')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog(page, 'rename')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog(page, 'rename')).toHaveCount(0);
    await expect(saved(page, 'Mine')).toBeFocused();
    await page.keyboard.press(' ');
    await expect.poll(() => current(page)).toEqual(['Mine']);
    await page.keyboard.press('ArrowDown');
    await expect(saveRow(page)).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(previous(page)).toBeFocused();
    // ↓ from the last row wraps to the first pane row.
    await page.keyboard.press('ArrowDown');
    await expect(popup(page).locator('.wc-pop-row').first()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(popup(page)).toHaveCount(0);
    await expect(page.locator('.wc-input-field')).toBeFocused();
    expect(errors).toEqual([]);
  });

  test('the dock look is part of a layout: a change unmarks the row unless it still matches', async ({ page }) => {
    const errors = watchErrors(page);
    await demo(page);
    await openPanes(page);
    await dflt(page).click();
    await expect.poll(() => current(page)).toEqual(['Default']);
    const look = (patch: Record<string, unknown>) => page.evaluate((p) => window.__wc!.settings.update((d) => void Object.assign(d.dockLook, p)), patch);
    // Another colour is not Default; back to Plain is Default again.
    await look({ color: 'red' });
    await expect.poll(() => current(page)).toEqual([]);
    await look({ color: 'black' });
    await expect.poll(() => current(page)).toEqual(['Default']);
    // The theme is never part of a layout.
    await look({ theme: 'light' });
    await expect.poll(() => current(page)).toEqual(['Default']);
    // The same through the Dock popup on a docked heading.
    await page.keyboard.press('Escape');
    const comm = (await pane(page, 'comm').boundingBox())!;
    await page.mouse.move(comm.x + comm.width / 3, comm.y + 4);
    await pane(page, 'comm').locator('> .wc-pane-btn-dock').click();
    await page.locator('.wc-pop-dock [data-value="themed"]').click();
    await page.keyboard.press('Escape');
    await openPanes(page);
    await expect.poll(() => current(page)).toEqual([]);
    await saveAs(page, 'Themed');
    await expect.poll(() => current(page)).toEqual(['Themed']);
    await dflt(page).click();
    expect((await settings(page)).dockLook).toEqual({ theme: 'light', color: 'black', border: true, background: 'glass' });
    await saved(page, 'Themed').click();
    expect((await settings(page)).dockLook).toEqual({ theme: 'light', color: 'black', border: true, background: 'themed' });
    await expect(page.locator('.wc-cockpit')).toHaveAttribute('data-dock-border', 'on');
    expect(errors).toEqual([]);
  });

  test('a script pane keeps its place and toggles; the popup on Paper', async ({ page }) => {
    await demo(page);
    await openPanes(page);
    await saveAs(page, 'My own');
    // A floating script pane entry and its toggles, as a script would leave them.
    await page.evaluate(() =>
      window.__wc!.settings.update((d) => {
        d.layout.floating.push({ id: 'keys/main', x: 5, y: 3, w: 30, h: 8 });
        (d.panes as Record<string, unknown>)['keys/main'] = { on: true, color: 'blue', border: false, glass: true };
      }),
    );
    const kept = async (): Promise<void> => {
      const s = await settings(page);
      expect(s.layout.floating.find((f) => f.id === 'keys/main')).toEqual({ id: 'keys/main', x: 5, y: 3, w: 30, h: 8 });
      expect((s.panes as Record<string, unknown>)['keys/main']).toEqual({ on: true, color: 'blue', border: false, glass: true });
    };
    await dflt(page).click();
    await expect.poll(() => current(page)).toEqual(['Default']);
    await kept();
    await saved(page, 'My own').click();
    await expect.poll(() => current(page)).toEqual(['My own']);
    await kept();
    // A saved layout never holds a script pane.
    expect((await settings(page)).savedLayouts[0]!.layout.floating.some((f) => f.id.includes('/'))).toBe(false);

    // The popup on a light background.
    const pop = popup(page);
    await page.evaluate(() => window.__wc!.settings.update({ appearance: { bg: '#f4ecd8' } }));
    await expect(pop).toBeVisible();
    const dot = saved(page, 'My own').locator('.wc-pop-dot');
    await expect(dot).toHaveClass(/is-on/);
    const bg = await dot.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(bg).not.toBe('rgba(0, 0, 0, 0)');
    await page.mouse.move(10, 10);
    await shot(pop, '83-k-layouts-paper');
  });
});

test('at 1366×768 Default shows its panes, none dropped, and a long name fits its row', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await demo(page);
  await openPanes(page);
  await dflt(page).click();
  await expect.poll(() => current(page)).toEqual(['Default']);
  await expect.poll(() => shown(page)).toEqual(['character', 'comm', 'group', 'map']);
  // The longest name: 24 characters; the row's buttons stay inside the popup.
  await saveAs(page, 'W'.repeat(24));
  const row = (await savedRow(page, 'W'.repeat(24)).boundingBox())!;
  const del = (await mini(page, 'W'.repeat(24), 'delete').boundingBox())!;
  const pop = (await popup(page).boundingBox())!;
  expect(del.x + del.width).toBeLessThanOrEqual(pop.x + pop.width);
  expect(row.width).toBeLessThanOrEqual(pop.width);
  expect(await popup(page).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  // A 25th character is refused.
  await saveRow(page).click();
  await page.keyboard.type('W'.repeat(25));
  await page.keyboard.press('Enter');
  await expect(dialog(page, 'save').locator('[role="alert"]')).toHaveText('At most 24 characters.');
  await page.keyboard.press('Escape');
  await expect(dialog(page, 'save')).toHaveCount(0);
});
