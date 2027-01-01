// Stage 90 (ADR 0187): MUME's `<link>` tags in XML mode become anchors in
// the output pane. A click opens a new tab; a drag over a link selects (and
// copies) instead and opens nothing. The game is a `page.routeWebSocket`
// mock and the link's site a `context.route`; nothing reaches the network.
import { type BrowserContext, type Page, expect, test } from '@playwright/test';

const IAC = 255;
const WILL = 251;
const GMCP = 201;

const URL_TEXT = 'https://mume.example/help?a=1&amp;b=2';
const HREF = 'https://mume.example/help?a=1&b=2';
const LINE = `Help files are at <link href="${URL_TEXT}">\x1b[33m${URL_TEXT}\x1b[0m</link> for all.\r\n`;

async function play(page: Page, context: BrowserContext): Promise<void> {
  await context.route('https://mume.example/**', (r) =>
    r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>linked</title>' }),
  );
  await page.routeWebSocket('wss://mume.org/ws-play/', (ws) => {
    ws.send(Buffer.concat([Buffer.from([IAC, WILL, GMCP]), Buffer.from('<xml>' + LINE + 'Next line.\r\n', 'utf8')]));
  });
  await page.goto('/');
  await expect(page.locator('.wc-start .wc-sm-item.is-sel .wc-sm-label')).toHaveText('Enter MUME');
  await page.keyboard.press('Enter');
  await expect(page.locator('.wc-rows .wc-row', { hasText: 'Next line.' })).toHaveCount(1);
}

const link = (page: Page) => page.locator('.wc-rows .wc-row a.wc-link');

test('a <link> is an anchor in the run colour: new tab, no opener, not draggable', async ({ page, context }) => {
  await play(page, context);
  const a = link(page);
  await expect(a).toHaveCount(1);
  await expect(a).toHaveText('https://mume.example/help?a=1&b=2');
  await expect(a).toHaveAttribute('href', HREF);
  await expect(a).toHaveAttribute('target', '_blank');
  await expect(a).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(a).toHaveAttribute('draggable', 'false');
  await expect(a.locator('xpath=..')).toHaveText('Help files are at https://mume.example/help?a=1&b=2 for all.');
  const look = await a.locator('span').first().evaluate((s) => {
    const cs = getComputedStyle(s);
    return { cls: s.className, line: cs.textDecorationLine, cursor: cs.cursor };
  });
  expect(look).toEqual({ cls: 'wc-f3', line: 'underline', cursor: 'pointer' });
});

test('a click opens the link in a new tab', async ({ page, context }) => {
  await play(page, context);
  const popup = context.waitForEvent('page');
  await link(page).click();
  const p = await popup;
  await p.waitForLoadState();
  expect(p.url()).toBe(HREF);
  await p.close();
});

test('a drag over a link selects its text and opens nothing', async ({ page, context }) => {
  await play(page, context);
  let opened = 0;
  context.on('page', () => opened++);
  // The pane copies a mouse selection on mouseup, then the input takes the focus (and the selection) back.
  await page.evaluate(() => {
    const w = window as unknown as { __copied: string[] };
    w.__copied = [];
    navigator.clipboard.writeText = async (t: string) => void w.__copied.push(t);
  });
  const copied = () => page.evaluate(() => (window as unknown as { __copied: string[] }).__copied.splice(0));
  const box = (await link(page).boundingBox())!;
  const y = box.y + box.height / 2;
  // Within the link, from its start to near its end.
  await page.mouse.move(box.x + 2, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, y, { steps: 5 });
  await page.mouse.move(box.x + box.width - 2, y, { steps: 5 });
  await page.mouse.up();
  const inside = await copied();
  expect(inside).toHaveLength(1);
  expect(inside[0]!.length).toBeGreaterThan(20);
  expect(HREF).toContain(inside[0]!.slice(1, -1));
  // From inside the link to past its end.
  await page.mouse.move(box.x + box.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width + 40, y, { steps: 8 });
  await page.mouse.up();
  const across = await copied();
  expect(across).toHaveLength(1);
  expect(across[0]).toMatch(/b=2 fo/);
  await page.waitForTimeout(300);
  expect(opened).toBe(0);
  expect(context.pages()).toHaveLength(1);
});

test('the split scrollback tail keeps the link working', async ({ page, context }) => {
  await context.route('https://mume.example/**', (r) =>
    r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>linked</title>' }),
  );
  await page.routeWebSocket('wss://mume.org/ws-play/', (ws) => {
    const filler = Array.from({ length: 300 }, (_, i) => `Filler line ${i}.\r\n`).join('');
    ws.send(Buffer.concat([Buffer.from([IAC, WILL, GMCP]), Buffer.from('<xml>' + filler + LINE + 'Next line.\r\n', 'utf8')]));
  });
  await page.goto('/');
  await expect(page.locator('.wc-start .wc-sm-item.is-sel .wc-sm-label')).toHaveText('Enter MUME');
  await page.keyboard.press('Enter');
  await expect(page.locator('.wc-rows .wc-row', { hasText: 'Next line.' })).toHaveCount(1);
  await page.locator('.wc-input-field').focus();
  await page.keyboard.press('PageUp');
  const tailLink = page.locator('.wc-output .wc-split-tail a.wc-link');
  await expect(tailLink).toBeVisible();
  await expect(tailLink).toHaveAttribute('href', HREF);
  const popup = context.waitForEvent('page');
  await tailLink.click();
  const p = await popup;
  await p.waitForLoadState();
  expect(p.url()).toBe(HREF);
  await p.close();
});
