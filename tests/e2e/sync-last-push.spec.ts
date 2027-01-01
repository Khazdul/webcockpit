// Stage 89 (ADR 0184): the prepared last push. During a live game the page
// keeps the small kinds' pushes sealed and ready; when the page goes away
// (`pagehide`) they go out at once as keepalive PUTs, without the full
// sync's pull. Against the e2e fake of the account API: a Comm message in
// play on one desktop is in the account right after the pagehide, with no
// pull before it, and the other desktop has it.

import { type Request, expect, test } from '@playwright/test';
import { NAME, PASSWORD, watchErrors } from './account-pages';
import { FakeAccountServer, fakeAccountApi, seedAccount } from './cloud-account-fake';
import { logIn } from './sync-pages';
import { stubTurnstile } from './turnstile-stub';

test.use({ viewport: { width: 1440, height: 900 } });
test.setTimeout(120_000);

const IAC = 255;
const WILL = 251;
const SB = 250;
const SE = 240;
const GMCP = 201;
const gmcp = (pkg: string, data: unknown): Buffer => Buffer.concat([Buffer.from([IAC, SB, GMCP]), Buffer.from(`${pkg} ${JSON.stringify(data)}`), Buffer.from([IAC, SE])]);

test('a Comm message in play goes on pagehide as a keepalive PUT, without a pull first', async ({ browser }) => {
  const server = new FakeAccountServer();
  server.flags = { accounts: true, sync: true };
  await seedAccount(server, NAME, PASSWORD);
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await fakeAccountApi(page, { server });
  await stubTurnstile(page, { auto: true });
  let ws: import('@playwright/test').WebSocketRoute | null = null;
  await page.routeWebSocket('wss://mume.org/ws-play/', (route) => {
    ws = route;
    route.send(Buffer.concat([Buffer.from([IAC, WILL, GMCP]), Buffer.from('\r\nBy what name do you wish to be known? ')]));
  });
  const errors = watchErrors(page);
  await logIn(page);
  const comm = (): number => server.items(NAME).all().filter((i) => i.kind === 'comm' && !i.deleted).length;

  await page.mouse.move(1, 1);
  await page.locator('.wc-start .wc-sm-item[data-key="enter"]').click();
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^login/);
  ws!.send(gmcp('Char.Name', { name: 'Testchar', fullname: 'Testchar the Tester' }));
  const pane = page.locator('.wc-pane[data-pane="comm"]');
  await expect(pane).toHaveAttribute('data-active', '');
  // Whatever syncs the start of the game asks for are over (the character's 5 s note included).
  await page.waitForTimeout(7000);
  const log: { url: string; method: string }[] = [];
  page.on('request', (r: Request) => {
    if (r.url().includes('/api/u/sync/')) log.push({ url: new URL(r.url()).pathname, method: r.method() });
  });

  ws!.send(gmcp('Comm.Channel.Text', { channel: 'tells', talker: 'Gibur', 'talker-type': 'player', text: "Gibur tells you 'over here'" }));
  await expect(pane.locator('.wc-cm-ent[data-key="gibur"]')).toBeVisible();
  expect(comm()).toBe(0);
  // The pushes are made ready 4 s after the write (nothing is sent meanwhile).
  await page.waitForTimeout(5000);
  expect(log).toEqual([]);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false })));
  await expect.poll(comm, { timeout: 5000 }).toBe(1);
  // The keepalive PUT, with no pull before it (the full sync starts with `changes`).
  expect(log[0]).toMatchObject({ method: 'PUT' });
  expect(log[0]!.url).toMatch(/^\/api\/u\/sync\/items\/comm\//);
  expect(log.filter((r) => r.url.endsWith('/changes'))).toEqual([]);
  // Once: a second pagehide sends nothing.
  const n = log.length;
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false })));
  await page.waitForTimeout(500);
  expect(log.length).toBe(n);
  expect(errors).toEqual([]);
  await ctx.close();
});
