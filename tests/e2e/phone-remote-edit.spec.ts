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

// Our own keyboard types in the editor (ADR 0208 addendum 4): a tap in its text opens the keyboard
// for it, the keys land in the editor and never in the command line, and when the editor closes
// the keys go back to the line. The device's keyboard is never asked for (`inputmode="none"`).
const okb = (page: Page) => page.locator('.wc-ph-okb');
const okey = (page: Page, k: string) => okb(page).locator([...k].length === 1 ? `.wc-ph-okb-k[data-ch=${JSON.stringify(k)}]` : `.wc-ph-okb-k[data-act="${k}"]`);
const line = (page: Page) => page.locator('.wc-input-slot .wc-input-field');
const content = (page: Page) => pane(page).locator('.cm-content');
const docText = (page: Page) => content(page).evaluate((el) => [...el.querySelectorAll('.cm-line')].map((l) => l.textContent).join('\n'));

async function liveEditor(page: Page, query: string): Promise<{ server: () => WebSocketRoute; raw: Buffer[] }> {
  let server: WebSocketRoute | null = null;
  const raw: Buffer[] = [];
  await page.routeWebSocket('wss://mume.org/ws-play/', (ws) => {
    server = ws;
    ws.onMessage((m) => raw.push(typeof m === 'string' ? Buffer.from(m) : m));
    ws.send(Buffer.from([IAC, 251, GMCP]));
  });
  await page.goto(`/?replay${query}&kbd=en`);
  await expect(page.locator('html')).toHaveClass(/\bwc-phone\b/);
  await page.waitForFunction(() => window.__wc?.app !== undefined);
  await page.evaluate(() => window.__wc!.app.connectLive());
  await expect.poll(() => server !== null).toBe(true);
  server!.send(gmcp('Char.Name', { name: 'Rasta' }));
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^playing/);
  // The phone layer (its chunk) is mounted, and with it our keyboard.
  await expect(okb(page)).toHaveCount(1);
  await expect(page.locator('.wc-ph-pad')).toBeVisible();
  return { server: () => server!, raw };
}

async function typeInEditor(page: Page, query: string): Promise<void> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const { server, raw } = await liveEditor(page, query);
  server().send(gmcp('MUME.Client.Edit', { id: 5, title: 'Mail', text: 'Hello\n' }));
  await expect(pane(page)).toBeVisible();
  await expect(content(page)).toHaveAttribute('inputmode', 'none');
  await expect(content(page)).toHaveAttribute('data-okb-kind', 'editor');
  // A tap in the first line's text (near its start: the lens may stand over the screen's top right): the keyboard opens for the editor.
  const first = (await pane(page).locator('.cm-line').first().boundingBox())!;
  await page.touchscreen.tap(first.x + 12, first.y + first.height / 2);
  await expect(page.locator('html')).toHaveClass(/\bwc-okb\b/);
  await expect(okb(page)).toBeVisible();
  await expect.poll(() => content(page).evaluate((el) => el === document.activeElement)).toBe(true);
  // Enter is a line break here.
  await expect(okey(page, 'enter')).toHaveAttribute('data-enter', 'newline');
  // The keys type at the caret: the end of "Hello".
  await content(page).evaluate((el) => {
    const sel = getSelection()!;
    const t = el.querySelector('.cm-line')!.firstChild!;
    sel.collapse(t, t.textContent!.length);
  });
  for (const k of ['space', 'h', 'i', 'x', 'back', 'enter', 'o', 'k']) await okey(page, k).tap();
  await expect.poll(() => docText(page)).toBe('Hello hi\nok\n');
  await expect(line(page)).toHaveValue('');
  // The history arrows (on the digit row, brought up) move the caret a line up there (from column 2
  // of "ok"): the next letter lands on the first line.
  await okey(page, 'digits').tap();
  await expect(okey(page, 'older')).not.toHaveAttribute('aria-disabled', 'true');
  await okey(page, 'older').tap();
  await okey(page, 'z').tap();
  await expect.poll(() => docText(page)).toBe('Hezllo hi\nok\n');
  // The editor stands above the keyboard: its caret is not under the keys.
  const kb = (await okb(page).boundingBox())!;
  const caret = await page.evaluate(() => {
    const r = getSelection()!.getRangeAt(0).getBoundingClientRect();
    return { top: r.top, bottom: r.bottom };
  });
  expect(caret.bottom).toBeLessThanOrEqual(kb.y + 1);
  // Send: the editor closes when MUME says so, and the keys go back to the command line.
  const sent = await docText(page);
  await pane(page).locator('.wc-re-btn', { hasText: 'Send' }).tap();
  await expect.poll(() => Buffer.concat(raw).toString('utf8')).toContain(`MUME.Client.Write {"id":5,"text":${JSON.stringify(sent)}}`);
  server().send(gmcp('MUME.Client.Write', { id: 5, result: true }));
  await expect(pane(page)).toHaveCount(0);
  await okey(page, 'l').tap();
  await expect(line(page)).toHaveValue('l');
  expect(errors).toEqual([]);
}

test('our keyboard types in the editor, not the command line; Send gives the keys back to the line', async ({ page }) => {
  await typeInEditor(page, '&phone=1');
});

test('a tablet: our keyboard types in the editor', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await typeInEditor(page, '&tablet=phone');
});

test('an editor that opens with the keyboard up takes the keys; Cancel gives them back to the line', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const { server } = await liveEditor(page, '&phone=1');
  await line(page).tap();
  await expect(okb(page)).toBeVisible();
  await okey(page, 'a').tap();
  await expect(line(page)).toHaveValue('a');
  server().send(gmcp('MUME.Client.Edit', { id: 6, title: 'Mail', text: '' }));
  await expect(pane(page)).toBeVisible();
  await expect.poll(() => content(page).evaluate((el) => el === document.activeElement)).toBe(true);
  await okey(page, 'b').tap();
  await expect.poll(() => docText(page)).toBe('b');
  await expect(line(page)).toHaveValue('a');
  await pane(page).locator('.wc-re-btn', { hasText: 'Cancel' }).tap();
  // A changed text asks first. While the question is up our letters type nothing (a physical
  // letter key is the question's); then Discard.
  const discard = pane(page).locator('.wc-re-btn', { hasText: 'Discard' });
  await expect(discard).toBeVisible();
  await okey(page, 'x').tap();
  await expect.poll(() => docText(page)).toBe('b');
  await discard.tap();
  await expect(pane(page)).toHaveCount(0);
  await expect(okb(page)).toBeVisible();
  await okey(page, 'c').tap();
  await expect(line(page)).toHaveValue('ac');
  expect(errors).toEqual([]);
});

test('a tap on the command line and back in the editor moves the keys between them', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const { server } = await liveEditor(page, '&phone=1');
  server().send(gmcp('MUME.Client.Edit', { id: 7, title: 'Mail', text: '' }));
  await expect(pane(page)).toBeVisible();
  const tapEditor = async () => {
    const l = (await pane(page).locator('.cm-line').first().boundingBox())!;
    await page.touchscreen.tap(l.x + 12, l.y + l.height / 2);
  };
  await tapEditor();
  await expect(okb(page)).toBeVisible();
  await okey(page, 'a').tap();
  await expect.poll(() => docText(page)).toBe('a');
  // To the command line, with the keyboard up.
  await line(page).tap();
  await expect(line(page)).toBeFocused();
  await okey(page, 'b').tap();
  await expect(line(page)).toHaveValue('b');
  await expect.poll(() => docText(page)).toBe('a');
  // And back to the editor.
  await tapEditor();
  await expect.poll(() => content(page).evaluate((el) => el === document.activeElement)).toBe(true);
  await okey(page, 'c').tap();
  await expect.poll(() => docText(page)).toBe('ac');
  await expect(line(page)).toHaveValue('b');
  await expect(okb(page)).toBeVisible();
  expect(errors).toEqual([]);
});
