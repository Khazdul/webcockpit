// Stage 90 (ADR 0187), phone: a tap on a MUME `<link>` opens it in a new
// tab. `phone` project (Pixel 7); the game is a `page.routeWebSocket` mock
// and the link's site a `context.route`.
import { expect, test } from '@playwright/test';

const IAC = 255;
const WILL = 251;
const GMCP = 201;
const HREF = 'https://mume.example/discord';

test('a tap on a link opens it in a new tab', async ({ page, context }) => {
  await context.route('https://mume.example/**', (r) =>
    r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>linked</title>' }),
  );
  await page.routeWebSocket('wss://mume.org/ws-play/', (ws) => {
    // Filler first: the link's row then lies clear of the phone's corner buttons.
    const filler = Array.from({ length: 12 }, (_, i) => `Filler line ${i}.\r\n`).join('');
    const line = filler + `Join us at <link href="${HREF}">\x1b[33m${HREF}\x1b[0m</link>\r\nNext line.\r\n`;
    ws.send(Buffer.concat([Buffer.from([IAC, WILL, GMCP]), Buffer.from('<xml>' + line, 'utf8')]));
  });
  await page.goto('/?phone=1');
  await page.locator('.wc-start .wc-sm-item[data-key="enter"]').tap();
  await expect(page.locator('.wc-rows .wc-row', { hasText: 'Next line.' })).toHaveCount(1);
  const a = page.locator('.wc-rows .wc-row a.wc-link');
  await expect(a).toHaveAttribute('href', HREF);
  const popup = context.waitForEvent('page');
  await a.tap();
  const p = await popup;
  await p.waitForLoadState();
  expect(p.url()).toBe(HREF);
  await p.close();
});
