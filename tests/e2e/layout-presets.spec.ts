// Stage 81 part B (ADR 0175): the Panes popup's Layouts section. Each
// preset applies at once (the built-in panes shown and placed as its data
// says), the one shown is marked, "Previous layout" swaps back and forth,
// the undo slot survives a reload, and a script pane keeps its place.
// Driven by the offline GMCP demo, so the panes have content.
//
// WC_SHOTS=<dir> saves a screenshot of each preset (docs/stages/img/81-b-<preset>.png)
// and of the popup on a dark and a Paper background.
import { type Page, expect, test } from '@playwright/test';

const SHOTS = process.env.WC_SHOTS;
const DEMO = '/?fixture=gmcp-demo.log&speed=0';

const popup = (page: Page) => page.locator('.wc-pop-panes');
const preset = (page: Page, id: string) => popup(page).locator(`[data-preset="${id}"]`);
const previous = (page: Page) => popup(page).locator('[data-act="previous"]');
const pane = (page: Page, id: string) => page.locator(`.wc-pane[data-pane="${id}"]`);
const settings = (page: Page) => page.evaluate(() => window.__wc!.settings.get());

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

/** The preset rows marked as shown. */
const checked = (page: Page) =>
  popup(page)
    .locator('[data-preset][aria-checked="true"]')
    .evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.preset));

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

async function shot(page: Page, name: string): Promise<void> {
  if (!SHOTS || test.info().project.name !== 'chromium') return;
  // The popup closed and the map drawn (its tiles fill in after `ready`), so the picture is the layout.
  await expect(page.locator('.wc-pane-map .wc-pane-content')).toHaveAttribute('data-map-state', /^(ready|loaded)$/, { timeout: 15_000 });
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

test.describe('layout presets', () => {
  test.use({ viewport: { width: 1920, height: 1080 } });

  test('each preset applies at once and is marked; Previous layout swaps back and forth', async ({ page }) => {
    test.setTimeout(60_000);
    const errors = watchErrors(page);
    await demo(page);
    await openPanes(page);
    await expect(popup(page).locator('.wc-pop-layouts .wc-pop-sub')).toHaveText('Layouts');
    await expect(popup(page).locator('[data-preset]')).toHaveText(['Standard', 'PvP', 'Airy']);
    // The legacy test state (pre-ADR 0078 defaults) is none of the presets; nothing to go back to yet.
    expect(await checked(page)).toEqual([]);
    await expect(previous(page)).toBeHidden();
    const mine = await settings(page);

    // PvP: Character and Group by the text in red, the map large, Spells and a small Comm.
    await preset(page, 'pvp').click();
    await expect.poll(() => checked(page)).toEqual(['pvp']);
    await expect(previous(page)).toBeVisible();
    await expect.poll(() => shown(page)).toEqual(['character', 'comm', 'group', 'map', 'timers']);
    expect((await settings(page)).panes.group.color).toBe('red');
    const game = (await page.locator('.wc-game').boundingBox())!;
    const grp = (await pane(page, 'group').boundingBox())!;
    const map = (await pane(page, 'map').boundingBox())!;
    // Group in the lane next to the game text, the map at the screen edge.
    expect(grp.x).toBeGreaterThan(game.x + game.width);
    expect(map.x).toBeGreaterThan(grp.x);
    expect(map.height).toBeGreaterThan(grp.height * 0.8);
    await page.keyboard.press('Escape');
    await shot(page, '81-b-pvp');

    // Airy: Group and Comm without frames, the map floating over the text.
    await openPanes(page);
    await preset(page, 'airy').click();
    await expect.poll(() => checked(page)).toEqual(['airy']);
    await expect.poll(() => shown(page)).toEqual(['comm', 'group', 'map']);
    const s = await settings(page);
    expect(s.layout.floating.some((f) => f.id === 'map')).toBe(true);
    for (const id of ['group', 'comm', 'map'] as const) expect(s.panes[id]).toMatchObject({ border: false, glass: false });
    const g2 = (await page.locator('.wc-game').boundingBox())!;
    const m2 = (await pane(page, 'map').boundingBox())!;
    expect(m2.x).toBeLessThan(g2.x + g2.width);
    expect(g2.width).toBeGreaterThan(1920 * 0.75);
    await page.keyboard.press('Escape');
    await shot(page, '81-b-airy');

    // Previous layout: back to the player's own layout (kept while trying PvP and Airy), and again forth to Airy.
    await openPanes(page);
    await previous(page).click();
    await expect.poll(() => checked(page)).toEqual([]);
    expect((await settings(page)).layout).toEqual(mine.layout);
    await previous(page).click();
    await expect.poll(() => checked(page)).toEqual(['airy']);

    // Standard: the default layout and toggles (the reset).
    await preset(page, 'standard').click();
    await expect.poll(() => checked(page)).toEqual(['standard']);
    await expect.poll(() => shown(page)).toEqual(['comm', 'group', 'map', 'timers']);
    await page.keyboard.press('Escape');
    await shot(page, '81-b-standard');

    // From Standard, Previous layout still gives the player's own layout (ADR 0175 addendum).
    await openPanes(page);
    await previous(page).click();
    await expect.poll(() => checked(page)).toEqual([]);
    expect((await settings(page)).layout).toEqual(mine.layout);
    expect(errors).toEqual([]);
  });

  test('the keys: arrows reach the preset rows, Enter applies, Esc closes; the slot survives a reload', async ({ page }) => {
    const errors = watchErrors(page);
    await demo(page);
    await openPanes(page);
    // Up from the first row wraps to the last row: the last preset while there is no slot.
    await expect(popup(page).locator('.wc-pop-row').first()).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(preset(page, 'airy')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect.poll(() => checked(page)).toEqual(['airy']);
    await expect(preset(page, 'airy')).toBeFocused();
    // Previous layout is the last row now.
    await page.keyboard.press('ArrowDown');
    await expect(previous(page)).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await expect(preset(page, 'pvp')).toBeFocused();
    await page.keyboard.press(' ');
    await expect.poll(() => checked(page)).toEqual(['pvp']);
    await page.keyboard.press('Escape');
    await expect(popup(page)).toHaveCount(0);
    await expect(page.locator('.wc-input-field')).toBeFocused();

    // A reload: PvP is shown and the player's own layout is the previous one.
    await page.waitForTimeout(400);
    await demo(page);
    await openPanes(page);
    await expect.poll(() => checked(page)).toEqual(['pvp']);
    await expect(previous(page)).toBeVisible();
    await previous(page).click();
    await expect.poll(() => checked(page)).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('the dock look (stage 82): a change through the Docks rows unmarks a preset unless it still matches; Previous layout gives the dock look back', async ({ page }) => {
    const errors = watchErrors(page);
    await demo(page);
    await openPanes(page);
    const docks = popup(page).locator('.wc-pop-docks');
    const dockLook = async () => (await settings(page)).dockLook;
    // The player's own layout, its docks green: kept in the undo slot by the first preset.
    await docks.locator('.wc-dk-sw[data-value="green"]').click();
    expect((await dockLook()).color).toBe('green');
    await preset(page, 'standard').click();
    await expect.poll(() => checked(page)).toEqual(['standard']);
    expect(await dockLook()).toEqual({ theme: 'iron', color: 'black', border: true, background: 'glass' });
    // Another colour is no preset; back to Plain is Standard again.
    await docks.locator('.wc-dk-sw[data-value="red"]').click();
    await expect.poll(() => checked(page)).toEqual([]);
    await docks.locator('.wc-dk-sw[data-value="black"]').click();
    await expect.poll(() => checked(page)).toEqual(['standard']);
    // The same through the Dock popup on a docked heading.
    await page.keyboard.press('Escape');
    const comm = (await pane(page, 'comm').boundingBox())!;
    await page.mouse.move(comm.x + comm.width / 3, comm.y + 4);
    await pane(page, 'comm').locator('> .wc-pane-btn-dock').click();
    await page.locator('.wc-pop-dock [data-value="themed"]').click();
    await page.keyboard.press('Escape');
    await openPanes(page);
    await expect.poll(() => checked(page)).toEqual([]);
    await docks.locator('[data-value="glass"]').click();
    await expect.poll(() => checked(page)).toEqual(['standard']);
    // Airy sets border off and clear, and leaves the colour: a colour change keeps it marked, the border does not.
    await preset(page, 'airy').click();
    await expect.poll(() => checked(page)).toEqual(['airy']);
    expect(await dockLook()).toEqual({ theme: 'iron', color: 'black', border: false, background: 'clear' });
    await expect(docks.locator('.wc-dk-tg')).toHaveAttribute('aria-checked', 'false');
    await expect(docks.locator('[data-value="clear"]')).toHaveAttribute('aria-checked', 'true');
    await docks.locator('.wc-dk-sw[data-value="blue"]').click();
    await expect.poll(() => checked(page)).toEqual(['airy']);
    await docks.locator('.wc-dk-tg').click();
    await expect.poll(() => checked(page)).toEqual([]);
    // Previous layout: the player's own layout (ADR 0175 addendum) with its green docks, and the rows follow it.
    await previous(page).click();
    await expect.poll(() => checked(page)).toEqual([]);
    expect(await dockLook()).toEqual({ theme: 'iron', color: 'green', border: true, background: 'glass' });
    await expect(docks.locator('.wc-dk-sw[data-value="green"]')).toHaveAttribute('aria-checked', 'true');
    await expect(docks.locator('[data-value="glass"]')).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('.wc-cockpit')).toHaveAttribute('data-dock-border', 'on');
    expect(errors).toEqual([]);
  });

  test('a script pane keeps its place and toggles; the popup on Paper', async ({ page }) => {
    await demo(page);
    // A floating script pane entry and its toggles, as a script would leave them.
    await page.evaluate(() =>
      window.__wc!.settings.update((d) => {
        d.layout.floating.push({ id: 'keys/main', x: 5, y: 3, w: 30, h: 8 });
        (d.panes as Record<string, unknown>)['keys/main'] = { on: true, color: 'blue', border: false, glass: true };
      }),
    );
    await openPanes(page);
    await preset(page, 'pvp').click();
    await expect.poll(() => checked(page)).toEqual(['pvp']);
    const s = await settings(page);
    expect(s.layout.floating.find((f) => f.id === 'keys/main')).toEqual({ id: 'keys/main', x: 5, y: 3, w: 30, h: 8 });
    expect((s.panes as Record<string, unknown>)['keys/main']).toEqual({ on: true, color: 'blue', border: false, glass: true });

    // The popup on a dark and a light background.
    const pop = popup(page);
    if (SHOTS && test.info().project.name === 'chromium') await pop.screenshot({ path: `${SHOTS}/81-b-popup.png` });
    await page.evaluate(() => window.__wc!.settings.update({ appearance: { bg: '#f4ecd8' } }));
    await expect(pop).toBeVisible();
    const dot = pop.locator('[data-preset="pvp"] .wc-pop-dot');
    await expect(dot).toHaveClass(/is-on/);
    const bg = await dot.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(bg).not.toBe('rgba(0, 0, 0, 0)');
    if (SHOTS && test.info().project.name === 'chromium') await pop.screenshot({ path: `${SHOTS}/81-b-popup-paper.png` });
  });
});

test('at 1366×768 every preset shows its panes, none dropped', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await demo(page);
  const want: Record<string, string[]> = {
    pvp: ['character', 'comm', 'group', 'map', 'timers'],
    airy: ['comm', 'group', 'map'],
    standard: ['comm', 'group', 'map', 'timers'],
  };
  for (const id of ['pvp', 'airy', 'standard']) {
    await openPanes(page);
    await preset(page, id).click();
    await expect.poll(() => checked(page)).toEqual([id]);
    await expect.poll(() => shown(page)).toEqual(want[id]);
    await page.keyboard.press('Escape');
    await shot(page, `81-b-${id}-1366`);
  }
});
