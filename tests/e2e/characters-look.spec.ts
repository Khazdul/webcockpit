// Stage 84 part E (§6): "Look for <Name>", the look picker's content as a
// page of the start menu's frames, opened by PORTRAIT on a character page.
// It opens on the tab of the stored look with nothing newly chosen; a
// library token chosen and Use this look is stored (the `looks` item is
// pushed to the account) and shown by the page and the overview's slip;
// Cancel and Back change nothing. The in-game dialog is looks-picker.spec.
//
// With `WC_CHAR_SHOTS=<dir>` the page is saved there at 1440 × 900 and
// 390 × 844 (notes/research/characters-mockups/img/built-picker*.png).

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { type Page, expect, test } from '@playwright/test';
import { NAME, PASSWORD, PHONE_Q, SKY, frame } from './account-pages';
import { device, seedCharacters } from './characters-play';
import { FakeAccountServer, fakeAccountApi, seedAccount } from './cloud-account-fake';
import { awayFromMenu, logIn } from './sync-pages';
import { stubTurnstile } from './turnstile-stub';

test.use({ viewport: { width: 1440, height: 900 } });
test.setTimeout(120_000);

const row = (page: Page) => page.locator('.wc-start .wc-sm-item[data-key="characters"]');
const slip = (page: Page, key: string) => frame(page).locator(`.wc-ch-slip[data-char="${key}"]`);
const charPage = (page: Page) => frame(page).locator('[data-page="character"]');
const lookPage = (page: Page) => frame(page).locator('[data-page="character-look"]');
const btn = (page: Page, id: string) => frame(page).locator(`[data-btn="${id}"]`);
const tabOf = (page: Page, id: string) => lookPage(page).locator(`[role="tab"][data-tab="${id}"]`);

function syncServer(): FakeAccountServer {
  const server = new FakeAccountServer();
  server.flags = { accounts: true, sync: true };
  return server;
}

async function shot(page: Page, name: string): Promise<void> {
  const dir = process.env.WC_CHAR_SHOTS;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(dir, `${name}.png`), scale: 'css' });
}

/** Logged in, the ten records seeded, Rasta's page open. */
async function rastaPage(page: Page): Promise<void> {
  await logIn(page);
  await seedCharacters(page);
  await page.reload();
  await awayFromMenu(page);
  await expect(row(page)).toBeVisible({ timeout: 15_000 });
  await row(page).click();
  await slip(page, 'rasta').click();
  await expect(charPage(page)).toBeVisible();
}

test('PORTRAIT: the look page; a library token, Use this look; the page and the slip show it; Cancel and Back change nothing', async ({ browser }) => {
  const server = syncServer();
  await seedAccount(server, NAME, PASSWORD);
  const d = await device(browser, server);
  const page = d.page;
  await page.goto(`/?${SKY}`);
  await rastaPage(page);
  // The automatic look: the engraved drawing.
  await expect(charPage(page).locator('.wc-ch-por.is-big')).toHaveAttribute('data-look', 'drawn');

  await btn(page, 'PORTRAIT').click();
  await expect(lookPage(page)).toBeVisible();
  await expect(frame(page).locator('.wc-lk-hood-t').last()).toHaveText('Look for Rasta');
  // It opens on the stored look's tab (none: Automatic), nothing newly chosen.
  await expect(tabOf(page, 'auto')).toHaveAttribute('aria-selected', 'true');
  await expect(lookPage(page).locator('.wc-looks-auto')).toHaveAttribute('aria-pressed', 'true');
  await expect(lookPage(page).locator('.wc-looks-auto')).toContainText('Follows your race and sex (Tarkhnarb orc, male)');
  await expect(lookPage(page).locator('.wc-ch-ring')).toHaveAttribute('data-level', '74');
  await expect(frame(page).locator('[data-row="character-share-look"]')).toContainText('Show my look to other MUME Cockpit players');

  // Library: the chips, Orcs, a token; the preview follows.
  await tabOf(page, 'lib').click();
  await expect(lookPage(page).locator('.wc-looks-it').first()).toBeVisible({ timeout: 10_000 });
  await lookPage(page).locator('[data-chip="orc"]').click();
  await expect(lookPage(page).locator('.wc-looks-it')).toHaveCount(15);
  // Seven columns at 1440 × 900.
  const tops = await lookPage(page).locator('.wc-looks-it').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(tops.filter((t) => t === tops[0]).length).toBe(7);
  await lookPage(page).locator('.wc-looks-it[data-id="orc-m-renegade"]').click();
  await expect(lookPage(page).locator('.wc-looks-it[data-id="orc-m-renegade"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(lookPage(page).locator('.wc-chl-por img')).toHaveAttribute('src', /orc-m-renegade/);
  await expect(frame(page).locator('.wc-chl-note')).toHaveText(/Orc-M-Renegade|nothing about your character is sent/);
  await shot(page, 'built-picker');

  // Cancel: back on the page, the drawing still.
  await btn(page, 'CANCEL').click();
  await expect(charPage(page)).toBeVisible();
  await expect(charPage(page).locator('.wc-ch-por.is-big')).toHaveAttribute('data-look', 'drawn');
  // Back (Esc) after a choice: the same.
  await btn(page, 'PORTRAIT').click();
  await tabOf(page, 'lib').click();
  await lookPage(page).locator('.wc-looks-it[data-id="orc-m-scarred"]').click();
  await page.keyboard.press('Escape');
  await expect(charPage(page)).toBeVisible();
  await expect(charPage(page).locator('.wc-ch-por.is-big')).toHaveAttribute('data-look', 'drawn');

  // Use this look: stored and pushed; the page and the slip show it.
  await btn(page, 'PORTRAIT').click();
  await tabOf(page, 'lib').click();
  await lookPage(page).locator('.wc-looks-it[data-id="orc-m-renegade"]').click();
  await btn(page, 'USE').click();
  await expect(charPage(page)).toBeVisible();
  await expect(charPage(page).locator('.wc-ch-por.is-big img')).toHaveAttribute('src', /orc-m-renegade/);
  await expect.poll(() => server.items(NAME).all().filter((i) => i.kind === 'looks' && !i.deleted).length, { timeout: 20_000 }).toBe(1);
  // Opened again: on Library, the stored token chosen.
  await btn(page, 'PORTRAIT').click();
  await expect(tabOf(page, 'lib')).toHaveAttribute('aria-selected', 'true');
  await expect(lookPage(page).locator('.wc-looks-it[data-id="orc-m-renegade"]')).toHaveAttribute('aria-pressed', 'true', { timeout: 10_000 });
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(slip(page, 'rasta').locator('.wc-ch-por img')).toHaveAttribute('src', /orc-m-renegade/);
  // After a reload too.
  await page.reload();
  await awayFromMenu(page);
  await row(page).click();
  await expect(slip(page, 'rasta').locator('.wc-ch-por img')).toHaveAttribute('src', /orc-m-renegade/);
  await d.ctx.close();
});

test('the phone: the look page in one column (screenshot)', async ({ browser }) => {
  const server = syncServer();
  await seedAccount(server, NAME, PASSWORD);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const page = await ctx.newPage();
  await fakeAccountApi(page, { server });
  await stubTurnstile(page, { auto: true });
  await page.goto(`/?${SKY}${PHONE_Q}`);
  await rastaPage(page);
  await btn(page, 'PORTRAIT').click();
  await expect(lookPage(page)).toBeVisible();
  await tabOf(page, 'lib').click();
  await lookPage(page).locator('[data-chip="orc"]').click();
  await lookPage(page).locator('.wc-looks-it[data-id="orc-m-renegade"]').click();
  // One column: the tabs under the preview; the foot's two keys side by side, inside the screen.
  const prev = (await lookPage(page).locator('.wc-chl-prev').boundingBox())!;
  const tabs = (await lookPage(page).locator('.wc-looks-tabs').boundingBox())!;
  expect(tabs.y).toBeGreaterThan(prev.y + prev.height - 1);
  const use = (await btn(page, 'USE').boundingBox())!;
  const cancel = (await btn(page, 'CANCEL').boundingBox())!;
  expect(Math.round(use.y)).toBe(Math.round(cancel.y));
  expect(use.x + use.width).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await frame(page).locator('.wc-chl-body').evaluate((el) => (el.scrollTop = 0));
  await shot(page, 'built-picker-phone');
  await btn(page, 'USE').click();
  await expect(charPage(page).locator('.wc-ch-por.is-big img')).toHaveAttribute('src', /orc-m-renegade/);
  await ctx.close();
});
