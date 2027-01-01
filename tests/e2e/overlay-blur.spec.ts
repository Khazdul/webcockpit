// ADR 0206 (stage 101, the account mark): a frame under an overlay keeps its glass but not the glass's blur, so a
// moving thing in a dialog (the account's "working" mark on 20 Hz steps) does not make Firefox draw the page's
// backdrop filters again in every step. The top frame's and the dialog's own glass keep theirs.

import { expect, test } from '@playwright/test';

/** Every drawn element with a backdrop filter: its `data-btn` or class, and whether it lies in a frame under an overlay. */
const blurred = () =>
  [...document.querySelectorAll<HTMLElement>('.wc-start *')]
    .filter((e) => {
      const c = getComputedStyle(e);
      return c.backdropFilter !== 'none' && e.getClientRects().length > 0;
    })
    .map((e) => ({ what: e.dataset.btn ?? String(e.className).split(' ')[0], under: !!e.closest('.wc-frame[data-under]') }));

test('the page under a dialog loses its glass blur; it comes back when the dialog goes', async ({ page }) => {
  await page.routeWebSocket('wss://mume.org/ws-play/', () => {});
  await page.goto('/?skyFreeze');
  await expect(page.locator('.wc-start .wc-sm-item.is-sel')).toHaveCount(1);
  await page.locator('.wc-start .wc-sm-item[data-key="profile"]').click();
  const top = page.locator('.wc-start .wc-frame:not([hidden])');
  await expect(top.locator('[data-btn="NEW"]')).toBeVisible();
  const before = await page.evaluate(blurred);
  // the Profiles page's own glass is blurred while it is the top frame
  expect(before.some((b) => b.what === 'NEW')).toBe(true);

  await top.locator('[data-btn="NEW"]').click();
  const dlg = page.locator('.wc-start .wc-lk-dialog');
  await expect(dlg).toBeVisible();
  await expect(page.locator('.wc-start .wc-frame[data-under]')).toHaveCount(1);
  const under = await page.evaluate(blurred);
  expect(under.filter((b) => b.under)).toEqual([]);
  // the Profiles page's buttons are still drawn under the veil
  await expect(page.locator('.wc-start .wc-frame[data-under] [data-btn="NEW"]')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(dlg).toHaveCount(0);
  await expect.poll(async () => (await page.evaluate(blurred)).some((b) => b.what === 'NEW')).toBe(true);
});
