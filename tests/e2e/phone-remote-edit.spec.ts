// Remote editing on the phone (stage 23, ADR 0208 addendum): the editor
// and the viewer lie over the game text, inside the screen, and their
// buttons work by touch. `phone` project (Pixel 7), a mocked MUME socket.
import { type Page, type WebSocketRoute, expect, test } from '@playwright/test';

const IAC = 255;
const SB = 250;
const SE = 240;
const GMCP = 201;
const gmcp = (pkg: string, data: unknown): Buffer =>
  Buffer.concat([Buffer.from([IAC, SB, GMCP]), Buffer.from(`${pkg} ${JSON.stringify(data)}`, 'utf8'), Buffer.from([IAC, SE])]);

const pane = (page: Page) => page.locator('.wc-pane:has(.wc-re-edit)');

test('the editor fits the screen over the game text; Cancel by touch sends CancelEdit', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  let server: WebSocketRoute | null = null;
  const raw: Buffer[] = [];
  await page.routeWebSocket('wss://mume.org/ws-play/', (ws) => {
    server = ws;
    ws.onMessage((m) => raw.push(typeof m === 'string' ? Buffer.from(m) : m));
    ws.send(Buffer.from([IAC, 251, GMCP]));
  });
  await page.goto('/?replay&phone=1');
  await expect(page.locator('html')).toHaveClass(/\bwc-phone\b/);
  await page.waitForFunction(() => window.__wc?.app !== undefined);
  await page.evaluate(() => window.__wc!.app.connectLive());
  await expect.poll(() => server !== null).toBe(true);
  server!.send(gmcp('Char.Name', { name: 'Rasta' }));
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^playing/);
  server!.send(gmcp('MUME.Client.Edit', { id: 3, title: 'Mail', text: 'Hello there\n' }));
  await expect(pane(page)).toBeVisible();
  const vp = page.viewportSize()!;
  const b = (await pane(page).boundingBox())!;
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.y).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(vp.width + 1);
  expect(b.y + b.height).toBeLessThanOrEqual(vp.height + 1);
  await expect(pane(page).locator('.cm-content')).toHaveText('Hello there');
  // As every pane on the phone: no close cross or look buttons (ADR 0136); the action row is big enough for a finger.
  await expect(pane(page).locator('.wc-pane-btn, .wc-pane-close')).toHaveCount(0);
  for (const h of await pane(page).locator('.wc-re-btn').evaluateAll((bs) => bs.map((b) => b.getBoundingClientRect().height))) {
    expect(h).toBeGreaterThanOrEqual(32);
  }
  await pane(page).locator('.wc-re-btn', { hasText: 'Cancel' }).tap();
  await expect(pane(page)).toHaveCount(0);
  await expect.poll(() => Buffer.concat(raw).toString('utf8')).toContain('MUME.Client.CancelEdit {"id":3}');
  expect(errors).toEqual([]);
});
