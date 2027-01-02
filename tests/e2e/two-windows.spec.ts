// Two windows of one browser and their settings (issue 1 of Khazdul/webcockpit, ADR 0224): each saves what it changed
// itself, also a change made right before the page goes away, and a save that fails is told of.

import { type Page, expect, test } from '@playwright/test';

async function open(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => window.__wc?.settings !== undefined && window.__wc.shell !== undefined);
}

/** The stored record. */
const stored = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<{ appearance: { size: number; padding: number }; output: { scrollback: number } }>((resolve, reject) => {
        const r = indexedDB.open('webcockpit');
        r.onerror = () => reject(r.error);
        r.onsuccess = () => {
          const g = r.result.transaction('settings').objectStore('settings').get('main');
          g.onsuccess = () => {
            r.result.close();
            resolve(g.result);
          };
        };
      }),
  );

test('two windows: each saves its own change, and a reload shows both', async ({ page, context }) => {
  await open(page);
  await page.evaluate(async () => {
    window.__wc!.settings.update({ appearance: { size: 14, padding: 0 } });
    await window.__wc!.settings.flush();
  });
  const b = await context.newPage();
  await open(b);
  await page.evaluate(async () => {
    window.__wc!.settings.update({ appearance: { size: 19 } });
    await window.__wc!.settings.flush();
  });
  await b.evaluate(async () => {
    window.__wc!.settings.update({ output: { scrollback: 5000 } });
    await window.__wc!.settings.flush();
  });
  await expect.poll(async () => (await stored(page)).appearance.size).toBe(19);
  // A change and the page is gone, in the same breath: no timer and no answer from the database has come.
  await page.evaluate(async () => {
    window.__wc!.settings.update({ appearance: { size: 20 } });
    await window.__wc!.settings.flush();
  });
  await b.waitForTimeout(200);
  await Promise.all([
    b.waitForEvent('load'),
    b.evaluate(() => {
      window.__wc!.settings.update({ appearance: { padding: 6 } });
      location.reload();
    }),
  ]);
  await b.waitForFunction(() => window.__wc?.settings !== undefined);
  const s = await b.evaluate(() => window.__wc!.settings.get());
  expect(s.appearance.size).toBe(20);
  expect(s.appearance.padding).toBe(6);
  expect(s.output.scrollback).toBe(5000);
});

test('a save that fails is shown, and the notice goes when it is saved', async ({ page }) => {
  await open(page);
  const pill = page.locator('.wc-start-pill, .wc-start-notices').filter({ hasText: 'Storage: not saved' });
  await expect(pill).toHaveCount(0);
  await page.evaluate(async () => {
    const real = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...a: Parameters<typeof real>) {
      if (this.name === 'settings') throw new DOMException('full', 'QuotaExceededError');
      return real.apply(this, a);
    };
    (window as unknown as { mend: () => void }).mend = () => void (IDBObjectStore.prototype.put = real);
    window.__wc!.settings.update({ appearance: { size: 21 } });
    await window.__wc!.settings.flush();
  });
  await expect(pill.first()).toBeVisible();
  await page.evaluate(() => (window as unknown as { mend: () => void }).mend());
  // By itself, a few seconds later.
  await expect(pill).toHaveCount(0, { timeout: 10_000 });
  expect((await stored(page)).appearance.size).toBe(21);
});
