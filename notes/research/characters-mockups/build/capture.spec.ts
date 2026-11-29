// Captures the real start page from a running dev server into build/skel/
// (Characters mockups, round 1), after the start-menu round 13 capture.
// Throwaway mockup tooling; never against 5173.
//
//   WC_E2E_PORT=5487 npx vite --port 5487 --strictPort
//   npx playwright test -c notes/research/characters-mockups/build/pw.config.ts
//
// Writes, per view (d = desktop 1440 × 900, p = phone 390 × 844):
//   <v>-in.html       `#app`, logged in, the sky emptied
//   <v>-hist.html     History (the big box)
//   <v>-account.html  the Account page
//   <v>-sky.jpg       the sky alone
//   <v>-html.json     <html>'s attributes
// and css.json (every stylesheet seen).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { type Page, devices, expect, test } from '@playwright/test';
import { FakeAccountServer, fakeAccountApi, seedAccount } from '../../../../tests/e2e/cloud-account-fake';
import { stubTurnstile } from '../../../../tests/e2e/turnstile-stub';

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'skel');
const SKY = 'skyHour=19.1&skyMonth=0&skyDay=21&skyYear=3040&skyFreeze';
const NAME = 'olorin';
const PASSWORD = 'correct horse battery';
fs.mkdirSync(out, { recursive: true });

const sheets: { id: string; css: string }[] = [];
async function collectCss(page: Page): Promise<void> {
  const list = await page.evaluate(() => [...document.querySelectorAll('style')].map((s) => ({ id: s.getAttribute('data-vite-dev-id') || '', css: s.textContent || '' })));
  for (const s of list) if (s.css && !sheets.some((x) => x.id === s.id && x.css === s.css)) sheets.push(s);
}

async function skeleton(page: Page, v: string, name: string, sky: boolean, wait = 2500): Promise<void> {
  await page.waitForTimeout(wait);
  await collectCss(page);
  if (sky) {
    const st = await page.addStyleTag({
      content: '.wc-start > :not(.wc-start-skyhost), .wc-okb-page, .wc-menu-host, .wc-ph-fs, .wc-fs-btn, [class*="fullscreen"] { visibility: hidden !important; }',
    });
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(out, `${v}-sky.jpg`), type: 'jpeg', quality: 72 });
    await st.evaluate((el) => el.remove());
  }
  await page.screenshot({ path: path.join(out, `${v}-${name}.png`) });
  const html = await page.evaluate(() => {
    const app = document.getElementById('app')!.cloneNode(true) as HTMLElement;
    for (const h of app.querySelectorAll('.wc-start-skyhost')) h.innerHTML = '';
    for (const c of app.querySelectorAll('canvas, iframe')) c.remove();
    return app.outerHTML;
  });
  fs.writeFileSync(path.join(out, `${v}-${name}.html`), html);
}
const attrs = (page: Page) => page.evaluate(() => Object.fromEntries([...document.documentElement.attributes].map((a) => [a.name, a.value])));
const frame = (p: Page) => p.locator('.wc-start .wc-frame:not([hidden])');
const ownerRow = (p: Page) => p.locator('.wc-start .wc-sm-item[data-key="owner"]');

async function run(page: Page, v: 'd' | 'p', touch: boolean): Promise<void> {
  page.on('pageerror', (e) => console.log(v, 'page error:', e.message));
  const server = new FakeAccountServer();
  server.flags = { accounts: true, sync: true, runs: true, share: true } as typeof server.flags;
  await seedAccount(server, NAME, PASSWORD, { created: new Date(2026, 8, 30).getTime() });
  await fakeAccountApi(page, { server });
  await stubTurnstile(page, { auto: true });
  const q = touch ? '&phone=1&kbd=en' : '';
  await page.goto(`/?cloudtest&${SKY}${q}`);
  await page.mouse.move(1, 1);
  await expect(ownerRow(page)).toBeVisible({ timeout: 15_000 });
  const tap = async (sel: string) => (touch ? page.locator(sel).tap() : page.locator(sel).click());
  await tap('.wc-start .wc-sm-item[data-key="owner"]');
  await frame(page).locator('[data-field="name"] input').fill(NAME);
  await frame(page).locator('[data-field="password"] input').fill(PASSWORD);
  await frame(page).locator('[data-field="password"] input').press('Enter');
  await expect.poll(async () => (await ownerRow(page).textContent().catch(() => '')) ?? '', { timeout: 30_000 }).toMatch(/olorin.*synced/i);
  await page.goto(`/?cloudtest&${SKY}${q}`);
  await expect.poll(async () => (await ownerRow(page).textContent().catch(() => '')) ?? '', { timeout: 30_000 }).toMatch(/olorin.*synced/i);
  await page.mouse.move(1, 1);
  await skeleton(page, v, 'in', true);
  fs.writeFileSync(path.join(out, `${v}-html.json`), JSON.stringify(await attrs(page), null, 1));

  await tap('.wc-start .wc-sm-item[data-key="history"]');
  await page.waitForTimeout(1500);
  await page.mouse.move(1, 1);
  await skeleton(page, v, 'hist', false, 1500);
  if (touch) await frame(page).locator('.wc-lk-back').first().tap();
  else await page.keyboard.press('Escape');
  await page.waitForTimeout(800);

  await tap('.wc-start .wc-sm-item[data-key="owner"]');
  await expect(frame(page).locator('[data-btn="LOGOUT"]')).toBeVisible({ timeout: 15_000 });
  await page.mouse.move(1, 1);
  await skeleton(page, v, 'account', false, 2000);
}

const PHONE = { ...(({ defaultBrowserType: _d, ...rest }) => rest)(devices['iPhone 13']), viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 };

test.describe.configure({ mode: 'serial' });

test.describe('desktop', () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test('capture', async ({ page }) => {
    test.setTimeout(240_000);
    await run(page, 'd', false);
  });
});

test.describe('phone', () => {
  test.use(PHONE);
  test('capture', async ({ page }) => {
    test.setTimeout(240_000);
    await run(page, 'p', true);
  });
});

test.afterAll(() => {
  for (const s of sheets) s.id = s.id.replace(/^.*\/(src\/)/, '$1');
  fs.writeFileSync(path.join(out, 'css.json'), JSON.stringify(sheets));
  console.log(sheets.map((s) => `${s.id} ${s.css.length}`).join('\n'));
});
