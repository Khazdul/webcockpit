// Stage 82 part C (ADR 0178, the owner's decision 10): the dock look's
// settings UI. A docked pane's heading shows [Gear][Dock][ × ] on hover;
// the Dock button opens the Dock popup next to it, whose rows (Colour,
// Border, Background; Theme while more than one theme is built) change
// every dock at once. The same four settings are the Settings popup's Docks
// tab (stage 83 part K; the Panes popup's Docks section until then, which
// is gone). A floating pane keeps its own look and its own buttons.
//
// WC_SHOTS=<dir> saves docs/stages/img/82-c-dock-popup.png (the popup open
// on a docked heading), 83-k-docks-tab.png (the Settings popup's Docks tab)
// and 83-k-docks-tab-paper.png.
import { type Page, expect, test } from '@playwright/test';

const SHOTS = process.env.WC_SHOTS;
const DEMO = '/?fixture=gmcp-demo.log&speed=0';

const field = (page: Page) => page.locator('.wc-input-field');
const cockpit = (page: Page) => page.locator('.wc-cockpit');
const dockPop = (page: Page) => page.locator('.wc-pop-dock');
const panesPop = (page: Page) => page.locator('.wc-pop-panes');
const look = (page: Page) => page.evaluate(() => window.__wc!.settings.get().dockLook);

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

async function demo(page: Page): Promise<void> {
  await page.goto(DEMO);
  await expect(page.locator('.wc-rows .wc-row').filter({ hasText: '[SYSTEM] Replay finished.' })).toHaveCount(1);
  await page.evaluate(() => document.fonts.ready);
}

/** Moves the pointer onto pane `id`'s heading row. */
async function hoverHead(page: Page, id: string): Promise<void> {
  const b = (await page.locator(`.wc-pane-${id}`).boundingBox())!;
  await page.mouse.move(b.x + b.width / 3, b.y + 4);
}

/** Every dock's tint tokens (the dock layer's `--pane-bg` and `--pane-border`). */
const dockTints = (page: Page) =>
  page.locator('.wc-cockpit > .wc-dock').evaluateAll((els) =>
    els.map((e) => {
      const s = (e as HTMLElement).style;
      return `${s.getPropertyValue('--pane-bg')}|${s.getPropertyValue('--pane-border')}`;
    }),
  );

/** Floats pane `id` at `r` (cells), its own look set to `own`. */
async function floatPane(page: Page, id: string, r: { x: number; y: number; w: number; h: number }, own: Record<string, unknown>): Promise<void> {
  await page.evaluate(
    ({ id, r, own }) =>
      window.__wc!.settings.update((d) => {
        for (const k of ['left', 'right', 'top', 'bottom'] as const) {
          const D = d.layout.docks[k];
          // ADR 0179: out of the tracks' own items and the splits' parts; an emptied part or track goes, a split of one part dissolves.
          D.tracks = D.tracks.flatMap((t) => {
            const items = t.items.flatMap((i): typeof t.items => {
              if (!('parts' in i)) return [i].filter((p) => p.id !== id);
              const parts = i.parts.map((q) => ({ ...q, panes: q.panes.filter((p) => p.id !== id) })).filter((q) => q.panes.length > 0);
              return parts.length > 1 ? [{ parts }] : parts.flatMap((q) => q.panes);
            });
            return items.length > 0 ? [{ ...t, items }] : [];
          });
        }
        d.layout.floating = [...d.layout.floating.filter((f) => f.id !== id), { id: id as 'comm', ...r }];
        d.panes[id as 'comm'] = { ...d.panes[id as 'comm'], on: true, ...own };
      }),
    { id, r, own },
  );
  await expect(page.locator(`.wc-pane-${id}`)).toHaveAttribute('data-floating', '');
}

test.describe('the dock look UI', () => {
  test.use({ viewport: { width: 1600, height: 900 } });

  test('a docked heading shows [Gear][Dock][ × ] on hover, the title fading under them', async ({ page }) => {
    const errors = watchErrors(page);
    await demo(page);
    const comm = page.locator('.wc-pane-comm');
    await expect(comm).toHaveAttribute('data-docked', '');
    await hoverHead(page, 'comm');
    const visible = comm.locator('> :is(.wc-pane-btn, .wc-pane-close):visible');
    expect(await visible.evaluateAll((els) => els.map((e) => e.className.replace('wc-pane-btn ', '')))).toEqual(
      expect.arrayContaining(['wc-pane-btn-gear', 'wc-pane-btn-dock', 'wc-pane-close']),
    );
    await expect(visible).toHaveCount(3);
    const cw = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cell-w')));
    const pane = (await comm.boundingBox())!;
    const cross = (await comm.locator('> .wc-pane-close').boundingBox())!;
    const dock = (await comm.locator('> .wc-pane-btn-dock').boundingBox())!;
    const gear = (await comm.locator('> .wc-pane-btn-gear').boundingBox())!;
    // The cross at the right edge, the Dock button beside it, the Gear left of that; two cells each, in the heading.
    expect(cross.x + cross.width).toBeCloseTo(pane.x + pane.width, 0);
    expect(dock.x + dock.width).toBeCloseTo(cross.x, 0);
    expect(dock.width).toBeCloseTo(2 * cw, 0);
    expect(gear.x + gear.width).toBeCloseTo(dock.x, 0);
    expect(dock.y).toBeCloseTo(pane.y, 0);
    await expect(comm.locator('> .wc-pane-btn-dock')).toHaveAttribute('title', 'Dock look');
    await expect(comm.locator('> .wc-pane-btn-dock')).toHaveAttribute('aria-label', 'Dock look');
    // A pane without a Gear: the Dock button beside the cross.
    const ui = page.locator('.wc-pane-ui');
    if (await ui.isVisible()) {
      await hoverHead(page, 'ui');
      await expect(ui.locator('> .wc-pane-btn:visible')).toHaveCount(1);
      await expect(ui.locator('> .wc-pane-btn-dock')).toBeVisible();
    }
    // The title fades out under the set (a mask from the right edge), only on hover.
    await hoverHead(page, 'comm');
    const mask = () => comm.locator('.wc-pane-head-t').evaluate((el) => {
      const s = getComputedStyle(el);
      return s.maskImage || s.webkitMaskImage || 'none';
    });
    expect(await mask()).toContain('linear-gradient');
    await page.mouse.move(800, 400);
    expect(await mask()).toBe('none');
    expect(errors).toEqual([]);
  });

  test('the Dock popup: next to its button, every control changes all docks at once, floats keep their own look', async ({ page }) => {
    const errors = watchErrors(page);
    await demo(page);
    // Timers floats green and framed: its look is its own.
    await floatPane(page, 'timers', { x: 4, y: 3, w: 34, h: 12 }, { color: 'green', border: true, glass: true });
    const timers = page.locator('.wc-pane-timers');
    const floatBg = await timers.evaluate((el) => getComputedStyle(el).getPropertyValue('--pane-bg'));
    const tints0 = await dockTints(page);
    expect(tints0.length).toBeGreaterThan(0);
    await expect(cockpit(page)).toHaveAttribute('data-dock-bg', 'glass');
    await expect(cockpit(page)).toHaveAttribute('data-dock-border', 'on');

    await hoverHead(page, 'comm');
    const btn = page.locator('.wc-pane-comm > .wc-pane-btn-dock');
    await btn.click();
    const pop = dockPop(page);
    await expect(pop).toBeVisible();
    await expect(btn).toHaveAttribute('data-open', '');
    // Next to the button, and it has the keys.
    const b = (await btn.boundingBox())!;
    const p = (await pop.boundingBox())!;
    expect(p.y >= b.y + b.height - 1 || p.y + p.height <= b.y + 1).toBe(true);
    expect(p.x).toBeLessThan(b.x + b.width);
    expect(p.x + p.width).toBeGreaterThan(b.x);
    expect(await page.evaluate(() => !!document.activeElement?.closest('.wc-pop-dock'))).toBe(true);
    await expect(pop.locator('.wc-pop-title')).toHaveText('Dock look');
    // More than one theme built (Iron, Braid, Light): the Theme row on top.
    await expect(pop.locator('.wc-dk-row:visible .wc-dk-l')).toHaveText(['Theme', 'Colour', 'Border', 'Background']);
    await pop.locator('[data-row="theme"] [data-value="braid"]').click();
    await expect(cockpit(page)).toHaveAttribute('data-dock-theme', 'braid');
    await pop.locator('[data-row="theme"] [data-value="iron"]').click();
    await expect(cockpit(page)).toHaveAttribute('data-dock-theme', 'iron');
    await expect(pop.locator('.wc-dk-sw')).toHaveCount(7);
    if (SHOTS && test.info().project.name === 'chromium') {
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${SHOTS}/82-c-dock-popup.png`, clip: { x: Math.max(0, Math.min(b.x, p.x) - 360), y: Math.max(0, Math.min(b.y, p.y) - 40), width: 640, height: 320 } });
    }

    // Colour: Red.
    await pop.locator('.wc-dk-sw[data-value="red"]').click();
    expect((await look(page)).color).toBe('red');
    await expect.poll(() => dockTints(page)).not.toEqual(tints0);
    const red = await dockTints(page);
    expect(new Set(red).size).toBe(1);
    // Border off.
    await pop.locator('.wc-dk-tg').click();
    await expect(cockpit(page)).toHaveAttribute('data-dock-border', 'off');
    await expect(pop.locator('.wc-dk-tg')).toHaveAttribute('aria-checked', 'false');
    // Background: Clear, then Themed.
    await pop.locator('[data-row="background"] [data-value="clear"]').click();
    await expect(cockpit(page)).toHaveAttribute('data-dock-bg', 'clear');
    await pop.locator('[data-row="background"] [data-value="themed"]').click();
    await expect(cockpit(page)).toHaveAttribute('data-dock-bg', 'themed');
    expect(await look(page)).toEqual({ theme: 'iron', color: 'red', border: false, background: 'themed' });
    // The popup stays open while it is used.
    await expect(pop).toBeVisible();

    // The float kept its own look.
    expect(await timers.evaluate((el) => getComputedStyle(el).getPropertyValue('--pane-bg'))).toBe(floatBg);
    await expect(timers).toHaveAttribute('data-framed', '');
    expect((await page.evaluate(() => window.__wc!.settings.get().panes.timers)).color).toBe('green');

    // Keys: ←→ within a row (applied at once), ↑↓ between rows, Tab between rows, Esc closes and gives the game its keys.
    await pop.locator('[data-row="background"] [data-value="themed"]').focus();
    await page.keyboard.press('ArrowRight');
    await expect(cockpit(page)).toHaveAttribute('data-dock-bg', 'glass');
    await expect(pop.locator('[data-row="background"] [data-value="glass"]')).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(pop.locator('.wc-dk-tg')).toBeFocused();
    await page.keyboard.press('Space');
    await expect(cockpit(page)).toHaveAttribute('data-dock-border', 'on');
    await page.keyboard.press('Shift+Tab');
    await expect(pop.locator('.wc-dk-sw[data-value="red"]')).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(pop.locator('.wc-dk-sw[data-value="black"]')).toBeFocused();
    expect((await look(page)).color).toBe('black');
    await page.keyboard.press('Tab');
    await expect(pop.locator('.wc-dk-tg')).toBeFocused();
    for (let i = 0; i < 9; i++) {
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => !!document.activeElement?.closest('.wc-pop-dock'))).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(dockPop(page)).toHaveCount(0);
    await expect(field(page)).toBeFocused();
    await expect(btn).not.toHaveAttribute('data-open', '');

    // A click outside closes it; a click on its button toggles it.
    await hoverHead(page, 'comm');
    await btn.click();
    await expect(dockPop(page)).toBeVisible();
    await page.locator('.wc-output').click({ position: { x: 40, y: 40 } });
    await expect(dockPop(page)).toHaveCount(0);
    await hoverHead(page, 'comm');
    await btn.click();
    await expect(dockPop(page)).toBeVisible();
    await hoverHead(page, 'comm');
    await btn.click();
    await expect(dockPop(page)).toHaveCount(0);
    // One popup at a time: Panes closes it.
    await hoverHead(page, 'comm');
    await btn.click();
    await page.locator('.wc-mb[data-mb="panes"]').click();
    await expect(dockPop(page)).toHaveCount(0);
    await expect(panesPop(page)).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('a floating pane still has Gear, Colour, Border, Background and the cross, and no Dock button', async ({ page }) => {
    await demo(page);
    await floatPane(page, 'comm', { x: 4, y: 3, w: 40, h: 12 }, {});
    const comm = page.locator('.wc-pane-comm');
    const b = (await comm.boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    for (const c of ['gear', 'color', 'border', 'glass']) await expect(comm.locator(`> .wc-pane-btn-${c}`)).toBeVisible();
    await expect(comm.locator('> .wc-pane-close')).toBeVisible();
    await expect(comm.locator('> .wc-pane-btn-dock')).toBeHidden();
    // Dragged back into a dock, the Dock button is there again (and the look buttons gone).
    await page.evaluate(() =>
      window.__wc!.settings.update((d) => {
        d.layout.floating = d.layout.floating.filter((f) => f.id !== 'comm');
        d.layout.docks.right.tracks[0]!.items.push({ id: 'comm', desired: 10 });
      }),
    );
    await expect(comm).toHaveAttribute('data-docked', '');
    await hoverHead(page, 'comm');
    await expect(comm.locator('> .wc-pane-btn-dock')).toBeVisible();
    await expect(comm.locator('> .wc-pane-btn-color')).toBeHidden();
  });

  test('the Dock popup closes when its pane leaves the dock', async ({ page }) => {
    await demo(page);
    await hoverHead(page, 'comm');
    await page.locator('.wc-pane-comm > .wc-pane-btn-dock').click();
    await expect(dockPop(page)).toBeVisible();
    await floatPane(page, 'comm', { x: 4, y: 3, w: 40, h: 12 }, {});
    await expect(dockPop(page)).toHaveCount(0);
  });

  test('the Settings popup’s Docks tab: each control changes all docks at once; the Panes popup has no Docks section', async ({ page }) => {
    const errors = watchErrors(page);
    await demo(page);
    // Panes in two docks, so "all docks" is more than one: Comm to the left dock.
    await page.evaluate(() =>
      window.__wc!.settings.update((d) => {
        const right = d.layout.docks.right;
        for (const t of right.tracks) t.items = t.items.filter((i) => 'parts' in i || i.id !== 'comm');
        d.layout.docks.left.tracks = [{ size: 40, items: [{ id: 'comm', desired: 20 }] }];
      }),
    );
    await expect(page.locator('.wc-cockpit > .wc-dock')).toHaveCount(2);
    await floatPane(page, 'timers', { x: 60, y: 3, w: 34, h: 12 }, { color: 'blue' });
    const floatBg = await page.locator('.wc-pane-timers').evaluate((el) => getComputedStyle(el).getPropertyValue('--pane-bg'));
    const tints0 = await dockTints(page);
    expect(tints0).toHaveLength(2);

    // The Panes popup: panes and Layouts, nothing of the docks.
    await page.locator('.wc-mb[data-mb="panes"]').click();
    const panes = panesPop(page);
    await expect(panes).toBeVisible();
    expect(await panes.evaluate((el) => [...el.children].map((c) => c.className))).toEqual(['wc-pop-head', 'wc-pop-list', 'wc-pop-layouts']);
    await expect(panes.locator('.wc-pop-sub')).toHaveText(['Layouts']);
    await expect(panes.locator('.wc-dk, .wc-dk-row, .wc-pop-docks')).toHaveCount(0);
    await expect(panes.getByText('Docks')).toHaveCount(0);

    // Settings → Docks (the Panes popup closes: one popup at a time).
    await page.locator('.wc-mb[data-mb="settings"]').click();
    const pop = page.locator('.wc-sp-settings');
    await expect(pop).toBeVisible();
    await expect(panes).toHaveCount(0);
    await expect(pop.locator('.wc-ck-tab')).toHaveText(['Appearance', 'Text input', 'Mapper', 'Docks', 'Weather effects']);
    // The five tabs fit the popup's width.
    expect(await pop.locator('.wc-ck-tabs').evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await pop.locator('.wc-ck-tab[data-tab="docks"]').click();
    const docks = pop.locator('.wc-sp-page[data-page="docks"]');
    await expect(docks).toBeVisible();
    await expect(docks.locator('.wc-ck-row > .wc-ck-l')).toHaveText([/^Theme/, /^Colour/, /^Border/, /^Background/]);
    // Nothing is cut off: every row fits.
    expect(await docks.locator('.wc-ck-row').evaluateAll((els) => els.every((e) => e.scrollWidth <= e.clientWidth + 1))).toBe(true);
    // It shows the look as it is.
    await expect(docks.locator('.wc-sp-dk-theme [aria-checked="true"]')).toHaveText('Iron');
    await expect(docks.locator('.wc-sp-dk-color [aria-checked="true"]')).toHaveAttribute('data-value', 'black');
    await expect(docks.locator('.wc-sp-dk-border [role="switch"]')).toHaveAttribute('aria-checked', 'true');
    await expect(docks.locator('.wc-sp-dk-background [aria-checked="true"]')).toHaveText('Glass');
    if (SHOTS && test.info().project.name === 'chromium') {
      await page.mouse.move(700, 300);
      await page.waitForTimeout(300);
      await pop.screenshot({ path: `${SHOTS}/83-k-docks-tab.png` });
    }

    // Theme: both docks at once (the theme is the cockpit's).
    await docks.locator('.wc-sp-dk-theme [data-value="braid"]').click();
    await expect(cockpit(page)).toHaveAttribute('data-dock-theme', 'braid');
    await docks.locator('.wc-sp-dk-theme [data-value="light"]').click();
    await expect(cockpit(page)).toHaveAttribute('data-dock-theme', 'light');
    await docks.locator('.wc-sp-dk-theme [data-value="iron"]').click();
    await expect(cockpit(page)).toHaveAttribute('data-dock-theme', 'iron');
    // Colour: every dock takes the tint, the same one.
    await docks.locator('.wc-sp-dk-color [data-value="purple"]').click();
    await expect.poll(async () => (await dockTints(page)).every((t, i) => t !== tints0[i])).toBe(true);
    const tinted = await dockTints(page);
    expect(tinted).toHaveLength(2);
    expect(new Set(tinted).size).toBe(1);
    await expect(docks.locator('.wc-sp-dk-color [data-value="purple"]')).toHaveAttribute('aria-checked', 'true');
    // Border and Background.
    await docks.locator('.wc-sp-dk-border [role="switch"]').click();
    await expect(cockpit(page)).toHaveAttribute('data-dock-border', 'off');
    await docks.locator('.wc-sp-dk-background [data-value="clear"]').click();
    await expect(cockpit(page)).toHaveAttribute('data-dock-bg', 'clear');
    await docks.locator('.wc-sp-dk-background [data-value="themed"]').click();
    await expect(cockpit(page)).toHaveAttribute('data-dock-bg', 'themed');
    expect(await look(page)).toEqual({ theme: 'iron', color: 'purple', border: false, background: 'themed' });
    // The floating pane keeps its own look.
    expect(await page.locator('.wc-pane-timers').evaluate((el) => getComputedStyle(el).getPropertyValue('--pane-bg'))).toBe(floatBg);

    // The keys: ←→ change a row's choice and keep the focus in it; Tab goes on to the next row.
    await docks.locator('.wc-sp-dk-background [data-value="themed"]').focus();
    await page.keyboard.press('ArrowRight');
    await expect(cockpit(page)).toHaveAttribute('data-dock-bg', 'glass');
    await expect(docks.locator('.wc-sp-dk-background [data-value="glass"]')).toBeFocused();
    await docks.locator('.wc-sp-dk-color [data-value="purple"]').focus();
    await page.keyboard.press('Home');
    await expect.poll(async () => (await look(page)).color).toBe('black');
    await expect(docks.locator('.wc-sp-dk-color [data-value="black"]')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(docks.locator('.wc-sp-dk-border [role="switch"]')).toBeFocused();
    await page.keyboard.press(' ');
    await expect(cockpit(page)).toHaveAttribute('data-dock-border', 'on');

    // It follows the Dock popup's change when opened again; Esc gives the keys back to the game.
    await page.keyboard.press('Escape');
    await expect(pop).toHaveCount(0);
    await expect(field(page)).toBeFocused();
    await page.evaluate(() => window.__wc!.settings.update((d) => void (d.dockLook.color = 'green')));
    await page.locator('.wc-mb[data-mb="settings"]').click();
    // The tab chosen last is kept while the page lives.
    await expect(docks).toBeVisible();
    await expect(docks.locator('.wc-sp-dk-color [aria-checked="true"]')).toHaveAttribute('data-value', 'green');
    // On Paper the swatches read too.
    await page.evaluate(() => window.__wc!.settings.update({ appearance: { bg: '#f4ecd8' } }));
    const sw = await docks.locator('.wc-dk-sw[data-value="red"] > i').evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(sw).not.toBe('rgba(0, 0, 0, 0)');
    if (SHOTS && test.info().project.name === 'chromium') {
      await page.waitForTimeout(300);
      await pop.screenshot({ path: `${SHOTS}/83-k-docks-tab-paper.png` });
    }
    expect(errors).toEqual([]);
  });

  test('the Paper page: the popup reads in the light surface', async ({ page }) => {
    await demo(page);
    await page.evaluate(() => window.__wc!.settings.update({ appearance: { bg: '#f4ecd8' } }));
    await hoverHead(page, 'comm');
    await page.locator('.wc-pane-comm > .wc-pane-btn-dock').click();
    const pop = dockPop(page);
    await expect(pop).toBeVisible();
    const sw = await pop.locator('.wc-dk-sw[data-value="red"] > i').evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(sw).not.toBe('rgba(0, 0, 0, 0)');
    if (SHOTS && test.info().project.name === 'chromium') await pop.screenshot({ path: `${SHOTS}/82-c-dock-popup-paper.png` });
  });
});

test('the player: no Dock button on its docked panes; its Panes popup has no dock controls and no layouts to save, only its own Reset layout', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 820 });
  await page.goto('/?player=runs-demo.jsonl.gz');
  const player = page.locator('.wc-player');
  await expect(player.locator('.wc-output')).toContainText('Rivendell Stables');
  await expect(player.locator('.wc-pane[data-docked]').first()).toBeAttached();
  await expect(player.locator('.wc-pane-btn-dock')).toHaveCount(0);
  const box = page.locator('.wc-player-chrome .wc-player-box');
  await box.locator('[data-act="panes"]').click();
  const panes = box.locator('.wc-pc-pop[data-pop="panes"]');
  await expect(panes).toBeVisible();
  await expect(panes.locator('.wc-dk, .wc-dk-row')).toHaveCount(0);
  // Stage 83 part K: no Default row and no saving in a player; its Reset layout (back to the recorded layout) is its own.
  await expect(panes.locator('.wc-pop-lay, .wc-pop-layouts, [data-act="save"], [data-layout]')).toHaveCount(0);
  await expect(panes.getByText(/Save current|Default/)).toHaveCount(0);
  await expect(panes.locator('[data-set="reset"]')).toHaveText('Reset layout');
  await expect(page.locator('.wc-pop-dock')).toHaveCount(0);
});
