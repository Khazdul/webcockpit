// Stage 101 (the owner's addition): the account "working" mark in the real UI, Playwright's Firefox,
// `layout.frame_rate` 0, a dev server of this checkout with the fake account API (`?cloudtest`). The Log out
// dialog is held in its first phase ("Looking at what is on this device…", the mark pulsing) by a
// `navigator.locks.query` that never answers (the dialog's check for a game in another tab). Each variant is
// measured with the mark and without it (its `is-pulse` taken off the same element). Diagnostic only.
import { type Page, expect, test } from '@playwright/test';
import { NAME, PASSWORD, SKY, btn, dialog } from '../../../../tests/e2e/account-pages';
import { FakeAccountServer, fakeAccountApi, seedAccount } from '../../../../tests/e2e/cloud-account-fake';
import { account, logIn, owner } from '../../../../tests/e2e/sync-pages';
import { stubTurnstile } from '../../../../tests/e2e/turnstile-stub';
import { measure } from './probe';

const SECS = Number(process.env.WC_SECS ?? 8);
const SETTLE = Number(process.env.WC_SETTLE ?? 2);
/** Variants: a style put on the page for both windows (with and without the mark). */
const VARIANTS: Record<string, string> = {
  plain: '',
  'no-backdrop': '*, *::before, *::after { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }',
  'will-change': '.wc-so-mark.is-pulse::before { will-change: opacity; }',
  'no-shadow-filter': '*, *::before, *::after { filter: none !important; }',
  contain: '.wc-so-mark { contain: strict; } .wc-ac-dwork { contain: paint; }',
  canvas: '',
  span: '',
  'no-under': '.wc-stack > .wc-frame[hidden][data-under] { visibility: hidden !important; }',
  'no-sky': '[data-sky-mode], [data-sky-mode] * { visibility: hidden !important; }',
  'no-veil': '.wc-lk-veil { background: none !important; }',
  'no-dshadow': '.wc-lk-dialog { box-shadow: none !important; }',
  'no-grain': '.wc-lk-dialog { background: var(--lk-iron) !important; }',
  'under-noblur': '.wc-stack > .wc-frame[hidden][data-under] * { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }',
  'no-under-sky': '.wc-stack > .wc-frame[hidden][data-under], [data-sky-mode], [data-sky-mode] * { visibility: hidden !important; }',
};
/** The `span` variant: the same CSS animation on a child element of the mark instead of its `::before`. */
const SPAN = `(() => {
  const m = document.querySelector('.wc-lk-dialog .wc-ac-dwork .wc-so-mark.is-pulse'); if (!m) return false;
  m.classList.remove('is-pulse'); const d = document.createElement('span');
  d.style.cssText = 'display:block;width:7px;height:7px;border-radius:50%;background:var(--lk-gold);animation:wc-so-breathe 2.4s ease-in-out infinite';
  m.append(d); return true; })()`;
/** The `canvas` variant: the mark drawn in a 2D canvas of its own, redrawn on a 50 ms timer (no CSS animation). */
const CANVAS = `(() => {
  const m = document.querySelector('.wc-lk-dialog .wc-ac-dwork .wc-so-mark.is-pulse'); if (!m) return false;
  m.classList.remove('is-pulse');
  const dpr = devicePixelRatio, c = document.createElement('canvas'); c.width = 7 * dpr; c.height = 7 * dpr; c.style.cssText = 'width:7px;height:7px;display:block';
  m.append(c); const g = c.getContext('2d'); const gold = getComputedStyle(m).getPropertyValue('--lk-gold') || '#e8b04a'; const t0 = performance.now();
  const ease = (x) => { const a = 0.42, b = 0.58; let lo = 0, hi = 1, t = x; for (let i = 0; i < 20; i++) { t = (lo + hi) / 2; const bx = 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3; if (bx < x) lo = t; else hi = t; } return 3 * t * t * (1 - t) + t ** 3; };
  const draw = () => { const p = ((performance.now() - t0) % 2400) / 2400; const h = p < 0.5 ? p * 2 : (1 - p) * 2; g.clearRect(0, 0, c.width, c.height); g.globalAlpha = 0.35 + 0.65 * ease(h); g.fillStyle = gold; g.beginPath(); g.arc(c.width / 2, c.height / 2, c.width / 2, 0, 7); g.fill(); };
  draw(); window.__amCanvas = setInterval(draw, 50); return true; })()`;
/** Every element with a backdrop filter that is drawn, with its size. */
const CENSUS = `[...document.querySelectorAll('*')].filter((e) => { const c = getComputedStyle(e); return c.backdropFilter && c.backdropFilter !== 'none' && e.getClientRects().length && c.visibility !== 'hidden'; }).map((e) => { const r = e.getBoundingClientRect(); return (e.className && e.className.baseVal === undefined ? String(e.className).split(' ').slice(0, 2).join('.') : e.tagName) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' ' + getComputedStyle(e).backdropFilter + (e.closest('[data-under]') ? ' (under)' : ''); })`;
const pick = (process.env.WC_VARIANTS ?? Object.keys(VARIANTS).join(',')).split(',');

async function openDialog(page: Page): Promise<void> {
  await page.evaluate(() => {
    const l = navigator.locks as unknown as { query: () => Promise<unknown> };
    l.query = () => new Promise(() => {});
  });
  await btn(page, 'LOGOUT').click();
  await expect(dialog(page, 'ac-logout').locator('.wc-ac-dwork .wc-so-mark.is-pulse')).toBeVisible({ timeout: 10_000 });
}

test('the account mark in the real UI', async ({ page }) => {
  const server = new FakeAccountServer();
  server.flags = { accounts: true, sync: true };
  await seedAccount(server, NAME, PASSWORD);
  await fakeAccountApi(page, { server });
  await stubTurnstile(page, { auto: true });
  await logIn(page);
  await page.goto(`/?cloudtest&${SKY}`);
  await expect.poll(() => owner(page), { timeout: 30_000 }).toMatch(/synced/);
  if (process.env.WC_OWNER === '1') {
    // the start menu's owner row while a sync runs (its answers held; the client gives up after 20 s)
    console.log('census menu', JSON.stringify(await page.evaluate(CENSUS)));
    await page.route('**/api/u/sync/**', async (route) => {
      await new Promise((r) => setTimeout(r, 60_000));
      await route.fallback().catch(() => {});
    });
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await account(page);
    await btn(page, 'SYNCNOW').click();
    await page.keyboard.press('Escape');
    await expect(page.locator('.wc-start .wc-sm-item[data-key="owner"] .wc-so-mark.is-pulse')).toBeVisible({ timeout: 10_000 });
    await page.mouse.move(1, 1);
    await measure(page, 'owner row syncing, pulse', 7, 1);
    await page.evaluate(() => document.querySelectorAll('.wc-so-mark.is-pulse').forEach((e) => e.classList.remove('is-pulse')));
    await measure(page, 'owner row, no mark', 7, 0);
    await page.unroute('**/api/u/sync/**');
    await page.waitForTimeout(8000);
  }
  await account(page);
  await page.mouse.move(1, 1);
  console.log('census account', JSON.stringify(await page.evaluate(CENSUS)));
  await measure(page, 'account page, synced', SECS, SETTLE);
  if (process.env.WC_SHOTS) {
    // the page under the Log out dialog with its glass blurred (as main) and without (the fix), the mark taken off
    const out = process.env.WC_SHOTS;
    const F1 = '.wc-stack > .wc-frame[hidden][data-under] { --lk-glass-blur: none; } .wc-stack > .wc-frame[hidden][data-under] .wc-lk-win { backdrop-filter: none; }';
    await openDialog(page);
    await page.evaluate(() => document.querySelectorAll('.wc-so-mark.is-pulse').forEach((e) => e.classList.remove('is-pulse')));
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${out}-blur.png` });
    await page.evaluate((css) => { const s = document.createElement('style'); s.id = 'wc-am-f1'; s.textContent = css; document.head.append(s); }, F1);
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${out}-noblur.png` });
    await page.evaluate(() => document.getElementById('wc-am-f1')?.remove());
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${out}-blur2.png` });
    await page.keyboard.press('Escape');
    await expect(dialog(page, 'ac-logout')).toHaveCount(0);
  }
  for (const v of pick) {
    await page.evaluate((css) => {
      let s = document.getElementById('wc-am-variant');
      if (!s) {
        s = document.createElement('style');
        s.id = 'wc-am-variant';
        document.head.append(s);
      }
      s.textContent = css;
    }, VARIANTS[v]);
    await openDialog(page);
    if (v === 'plain') console.log('census dialog', JSON.stringify(await page.evaluate(CENSUS)));
    if (v === 'canvas') await page.evaluate(CANVAS);
    if (v === 'span') await page.evaluate(SPAN);
    await measure(page, `${v}: dialog, pulse`, SECS, SETTLE);
    if (process.env.WC_NOMARK === '0' && v !== 'plain') {
      await page.evaluate(() => document.querySelectorAll('.wc-so-mark.is-pulse').forEach((e) => e.classList.remove('is-pulse')));
      await page.keyboard.press('Escape');
      await expect(dialog(page, 'ac-logout')).toHaveCount(0);
      continue;
    }
    await page.evaluate(() => {
      document.querySelectorAll('.wc-so-mark.is-pulse').forEach((e) => e.classList.remove('is-pulse'));
      clearInterval((window as unknown as { __amCanvas?: number }).__amCanvas);
      document.querySelectorAll('.wc-so-mark canvas, .wc-so-mark > span').forEach((e) => e.remove());
    });
    await measure(page, `${v}: dialog, no mark`, SECS, 1);
    await page.keyboard.press('Escape');
    await expect(dialog(page, 'ac-logout')).toHaveCount(0);
  }
});
