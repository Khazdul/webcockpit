// Stage 106 (ADR 0214): "Also on your desktop" beside the start menu, and the install pages.
import { type Page, expect, test } from '@playwright/test';
import { SKY, frame, selectedRow } from './account-pages';

const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
test.use({ viewport: { width: 1280, height: 720 }, userAgent: WINDOWS });

const apps = (page: Page) => page.locator('.wc-start-apps');
async function open(page: Page): Promise<void> {
  await page.goto(`/?${SKY}`);
  await expect(selectedRow(page).locator('.wc-sm-label')).toHaveText('Enter MUME');
}

test('three marks, the own one brighter; a click opens the install page', async ({ page }) => {
  await open(page);
  await expect(apps(page)).toBeVisible();
  await expect(apps(page)).toHaveText('Also on your desktop');
  await expect(apps(page).locator('a.is-own')).toHaveAttribute('data-app', 'windows');
  await expect(apps(page).locator('a.is-own')).toHaveCSS('color', 'rgb(255, 234, 184)');
  await expect(apps(page).locator('a[data-app="mac"]')).toHaveCSS('color', 'rgb(183, 162, 124)');
  const linux = apps(page).locator('a[data-app="linux"]');
  await expect(linux).toHaveAttribute('href', 'https://github.com/Khazdul/webcockpit/releases/latest');
  await expect(linux).toHaveAttribute('target', '_blank');
  await apps(page).locator('a[data-app="mac"]').click();
  await expect(page).toHaveURL(/\/mac\.html$/);
  await expect(page.locator('h1')).toHaveText('MUME Cockpit for Mac');
});

test('D opens the own system\'s page, on the menu only; another page hides the marks', async ({ page }) => {
  await open(page);
  await page.keyboard.press('p');
  await expect(frame(page).locator('.wc-sm')).toHaveCount(0);
  await expect(apps(page)).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(frame(page).locator('.wc-sm')).toBeVisible();
  await expect(apps(page)).toBeVisible();
  await page.keyboard.press('d');
  await expect(page).toHaveURL(/\/windows\.html$/);
  await expect(page.locator('h1')).toHaveText('MUME Cockpit for Windows');
});

test('never over the wordmark or the panel, whatever the window', async ({ page }) => {
  await open(page);
  for (const [width, height] of [[1920, 1000], [1280, 720], [905, 700], [905, 520], [880, 520], [700, 520], [660, 700]] as const) {
    await page.setViewportSize({ width, height });
    const hit = await page.evaluate(() => {
      const box = (s: string) => [...document.querySelectorAll(s)].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
      const mine = [...box('.wc-app-t'), ...box('.wc-app-m')];
      const others = [...box('.wc-start-brand > *'), ...box('.wc-start .wc-sm-panel')];
      return mine.some((a) => others.some((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom));
    });
    expect(hit, `${width}x${height}`).toBe(false);
  }
  await expect(apps(page)).toBeHidden();
});

for (const name of ['windows', 'mac']) {
  test(`${name}: six steps with a picture each, no side scroll on a phone`, async ({ page }) => {
    await page.goto(`/${name}.html`);
    await expect(page.locator('.steps > li')).toHaveCount(6);
    await expect(page.locator('.steps > li > figure')).toHaveCount(6);
    await page.setViewportSize({ width: 360, height: 740 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });
}
