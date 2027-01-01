// Remote editing (stage 23, ADR 0208) against a mocked MUME socket that
// agrees UTF-8 (CHARSET) and speaks MUME.Client.*: nothing reaches MUME.
// Uses the dev-only `window.__wc`.
import { type Page, type WebSocketRoute, expect, test } from '@playwright/test';

const IAC = 255;
const SB = 250;
const SE = 240;
const GMCP = 201;
const CHARSET = 42;

const utf8 = (s: string): number[] => [...Buffer.from(s, 'utf8')];
const gmcp = (pkg: string, data: unknown): number[] => [IAC, SB, GMCP, ...utf8(`${pkg} ${JSON.stringify(data)}`), IAC, SE];

interface Game {
  play(...parts: (string | number[])[]): void;
  /** GMCP messages the client sent, decoded as UTF-8 (`Package {json}`). */
  gmcpSent(): string[];
  close(): void;
}

const pane = (page: Page) => page.locator('.wc-pane:has(.wc-re-edit)');
const viewer = (page: Page) => page.locator('.wc-pane:has(.wc-re-viewer)');
const editor = (page: Page) => pane(page).locator('.cm-content');
const status = (page: Page) => pane(page).locator('.wc-re-status');
const btn = (page: Page, label: string) => pane(page).locator('.wc-re-btn', { hasText: label });
const rows = (page: Page) => page.locator('.wc-output .wc-row');

/** In the game on a mocked socket that agreed UTF-8. */
async function play(page: Page): Promise<Game> {
  let server: WebSocketRoute | null = null;
  const raw: Buffer[] = [];
  await page.routeWebSocket('wss://mume.org/ws-play/', (ws) => {
    server = ws;
    ws.onMessage((m) => raw.push(typeof m === 'string' ? Buffer.from(m) : m));
    ws.send(Buffer.from([IAC, 251, GMCP, IAC, SB, CHARSET, 1, ...Buffer.from(';UTF-8'), IAC, SE]));
  });
  await page.setViewportSize({ width: 1500, height: 960 });
  await page.goto('/?replay');
  await page.waitForFunction(() => window.__wc?.app !== undefined);
  await page.evaluate(() => window.__wc!.app.connectLive());
  await expect.poll(() => server !== null).toBe(true);
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^login/);
  const game: Game = {
    play: (...parts) => void server!.send(Buffer.from(parts.flatMap((p) => (typeof p === 'string' ? utf8(p) : p)))),
    gmcpSent: () => {
      const all = Buffer.concat(raw);
      const out: string[] = [];
      for (let i = 0; i + 2 < all.length; i++) {
        if (all[i] !== IAC || all[i + 1] !== SB || all[i + 2] !== GMCP) continue;
        const end = all.indexOf(Buffer.from([IAC, SE]), i + 3);
        if (end < 0) break;
        out.push(all.subarray(i + 3, end).toString('utf8'));
        i = end;
      }
      return out.filter((s) => s.startsWith('MUME.Client.Write') || s.startsWith('MUME.Client.CancelEdit'));
    },
    close: () => void server!.close(),
  };
  game.play(gmcp('Char.Name', { name: 'Rasta', fullname: 'Rasta the Mock' }));
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^playing/);
  game.play('Welcome back.\r\n> ');
  return game;
}

test('Edit opens an editor; Ctrl+S sends Write in UTF-8; true closes it', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const game = await play(page);
  game.play(gmcp('MUME.Client.Edit', { id: 7, title: 'Mail to Gimli', text: 'Dear Gimli,\n', 'max-size': 2000 }));
  await expect(pane(page)).toBeVisible();
  await expect(pane(page)).toHaveAttribute('aria-label', 'Mail to Gimli');
  await expect(pane(page).locator('.wc-pane-title')).toContainText('Mail to Gimli');
  await expect(editor(page)).toBeFocused();
  await expect(status(page)).toContainText('1:1');
  await expect(status(page)).toContainText('12/2000 bytes');
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type('Café €5');
  await expect(status(page)).toContainText('23/2000 bytes');
  await page.keyboard.press('ControlOrMeta+s');
  await expect.poll(() => game.gmcpSent()).toEqual(['MUME.Client.Write {"id":7,"text":"Dear Gimli,\\nCafé €5\\n"}']);
  await expect(status(page)).toContainText('Sending');
  game.play(gmcp('MUME.Client.Write', { id: 7, result: true }));
  await expect(pane(page)).toHaveCount(0);
  await expect(page.locator('.wc-input-field')).toBeFocused();
  expect(errors).toEqual([]);
});

test('Esc: unchanged cancels; changed asks (keep, discard); Esc never opens the menu', async ({ page }) => {
  const game = await play(page);
  game.play(gmcp('MUME.Client.Edit', { id: 1, title: 'Note', text: 'x' }));
  await expect(editor(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect.poll(() => game.gmcpSent()).toEqual(['MUME.Client.CancelEdit {"id":1}']);
  await expect(pane(page)).toHaveCount(0);
  await expect(page.locator('.wc-pop-exit')).toHaveCount(0);

  game.play(gmcp('MUME.Client.Edit', { id: 2, title: 'Note', text: 'x' }));
  await expect(editor(page)).toBeFocused();
  await page.keyboard.type('yz');
  await page.keyboard.press('Escape');
  await expect(status(page)).toContainText('The text has changed.');
  await expect(btn(page, 'Keep editing')).toBeVisible();
  // K keeps: nothing typed, nothing sent.
  await page.keyboard.press('k');
  await expect(status(page)).toContainText('bytes');
  await expect(editor(page)).toHaveText('yzx');
  await page.keyboard.press('Escape');
  await btn(page, 'Discard').click();
  await expect(pane(page)).toHaveCount(0);
  expect(game.gmcpSent()).toEqual(['MUME.Client.CancelEdit {"id":1}', 'MUME.Client.CancelEdit {"id":2}']);
  await expect(page.locator('.wc-pop-exit')).toHaveCount(0);
  // The close cross on an unchanged one cancels it too.
  game.play(gmcp('MUME.Client.Edit', { id: 3, text: '' }));
  await expect(pane(page)).toBeVisible();
  await pane(page).hover();
  await pane(page).locator('.wc-pane-close').click();
  await expect(pane(page)).toHaveCount(0);
  expect(game.gmcpSent().at(-1)).toBe('MUME.Client.CancelEdit {"id":3}');
});

test('allowed ranges: characters outside are marked and block; plain quotes replace the typographic ones', async ({ page }) => {
  const game = await play(page);
  const latin1 = [
    [32, 126],
    [160, 255],
  ];
  game.play(gmcp('MUME.Client.Edit', { id: 4, title: 'Board post', text: '', 'max-size': 200, 'allowed-ranges': latin1 }));
  await expect(editor(page)).toBeFocused();
  await page.keyboard.type('“Hi” – é… €');
  await expect(pane(page).locator('.wc-re-bad')).toHaveCount(5);
  await expect(status(page)).toContainText('5 not allowed');
  await expect(btn(page, 'Send')).toBeDisabled();
  await page.keyboard.press('ControlOrMeta+s');
  await expect(status(page)).toContainText('not allowed');
  await btn(page, 'Plain quotes').click();
  await expect(editor(page)).toHaveText('"Hi" - é... €');
  await expect(status(page)).toContainText('1 not allowed (€ U+20AC)');
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.press('Backspace');
  await expect(pane(page).locator('.wc-re-bad')).toHaveCount(0);
  await expect(btn(page, 'Send')).toBeEnabled();
  await btn(page, 'Send').click();
  await expect.poll(() => game.gmcpSent()).toEqual(['MUME.Client.Write {"id":4,"text":"\\"Hi\\" - é... \\n"}']);
  // MUME refuses: a system message, the editor stays with its text.
  game.play(gmcp('MUME.Client.Write', { id: 4, result: 'Your post is too dull.' }));
  await expect(rows(page).filter({ hasText: 'MUME did not take "Board post": Your post is too dull.' })).toHaveCount(1);
  await expect(pane(page)).toBeVisible();
  await expect(status(page)).toContainText('Your post is too dull.');
  await expect(btn(page, 'Send')).toBeEnabled();
});

test('max-size is counted in UTF-8 bytes and blocks', async ({ page }) => {
  const game = await play(page);
  game.play(gmcp('MUME.Client.Edit', { id: 5, text: '', 'max-size': 4 }));
  await expect(editor(page)).toBeFocused();
  await page.keyboard.type('éé');
  await expect(status(page)).toContainText('5/4 bytes');
  await expect(status(page)).toContainText('1 too many');
  await expect(btn(page, 'Send')).toBeDisabled();
  await page.keyboard.press('Backspace');
  await expect(status(page)).toContainText('3/4 bytes');
  await page.keyboard.press('ControlOrMeta+s');
  await expect.poll(() => game.gmcpSent()).toEqual(['MUME.Client.Write {"id":5,"text":"é\\n"}']);
});

test('View opens a read-only viewer with colours; an invalid Edit and MUME.Client.Error are system messages', async ({ page }) => {
  const game = await play(page);
  game.play(gmcp('MUME.Client.View', { title: 'Board post 3', text: 'Plain line\n\x1b[31mRed line\x1b[0m\n' }));
  await expect(viewer(page)).toBeVisible();
  await expect(viewer(page)).toHaveAttribute('aria-label', 'Board post 3');
  await expect(viewer(page).locator('.wc-row')).toHaveText(['Plain line', 'Red line']);
  await expect(viewer(page).locator('.wc-row .wc-f1')).toHaveText('Red line');
  await expect(page.locator('.wc-input-field')).toBeFocused();
  game.play(gmcp('MUME.Client.View', { title: 'Second', text: 'Two' }));
  await expect(viewer(page)).toHaveCount(2);
  await viewer(page).last().locator('.wc-re-btn', { hasText: 'Close' }).click();
  await expect(viewer(page)).toHaveCount(1);
  game.play(gmcp('MUME.Client.Edit', { title: 'No id', text: '' }), gmcp('MUME.Client.Error', { message: 'Unknown edit.' }));
  await expect(rows(page).filter({ hasText: 'no valid id; ignored' })).toHaveCount(1);
  await expect(rows(page).filter({ hasText: 'Remote editing error from MUME: Unknown edit.' })).toHaveCount(1);
  await expect(pane(page)).toHaveCount(0);
  expect(game.gmcpSent()).toEqual([]);
});

test('disconnect during an edit: the editor stays, marked; copy and download; nothing sent after reconnect', async ({ page, browserName }) => {
  const game = await play(page);
  game.play(gmcp('MUME.Client.Edit', { id: 8, title: 'Description', text: 'A tall orc.' }));
  await expect(editor(page)).toBeFocused();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type(' Smells.');
  game.close();
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^disconnected/);
  await expect(pane(page)).toHaveAttribute('aria-label', 'Description (disconnected)');
  await expect(btn(page, 'Copy')).toBeVisible();
  await expect(btn(page, 'Download')).toBeVisible();
  await expect(btn(page, 'Send')).toHaveCount(0);
  await expect(status(page)).toContainText('Disconnected: nothing can be sent');
  const download = page.waitForEvent('download');
  await btn(page, 'Download').click();
  expect((await download).suggestedFilename()).toBe('Description.txt');
  if (browserName === 'chromium') {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await btn(page, 'Copy').click();
    await expect(status(page)).toContainText('Copied');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('A tall orc. Smells.');
  }
  await editor(page).click();
  await page.keyboard.press('ControlOrMeta+s');
  await expect(status(page)).toContainText('copy or download');
  // Esc asks before the text is lost; D closes it.
  await page.keyboard.press('Escape');
  await expect(status(page)).toContainText('closing loses the text');
  await page.keyboard.press('d');
  await expect(pane(page)).toHaveCount(0);
  expect(game.gmcpSent()).toEqual([]);
});

test('the editor and the viewer have the look buttons; a changed look comes back with the next editor', async ({ page }) => {
  const game = await play(page);
  const look = (p: ReturnType<typeof pane>, what: string) => p.locator(`.wc-pane-btn[data-look="${what}"]`);
  game.play(gmcp('MUME.Client.Edit', { id: 1, title: 'Note', text: '' }));
  await expect(pane(page)).toBeVisible();
  await pane(page).hover();
  for (const what of ['color', 'border', 'glass']) await expect(look(pane(page), what)).toBeVisible();
  await expect(look(pane(page), 'color')).toHaveAttribute('title', 'Colour: Plain');
  await look(pane(page), 'color').click();
  await expect(look(pane(page), 'color')).toHaveAttribute('title', 'Colour: Red');
  await look(pane(page), 'border').click();
  await expect(pane(page)).not.toHaveAttribute('data-framed');
  await look(pane(page), 'glass').click();
  await expect(pane(page)).toHaveAttribute('data-clear', '');
  // The look is kept for every editor; the temporary pane itself stays out of the settings.
  const panes = await page.evaluate(() => window.__wc!.settings.get().panes as Record<string, unknown>);
  expect(panes['remote/edit']).toMatchObject({ color: 'red', border: false, glass: false });
  expect(Object.keys(panes).filter((k) => k.includes('~'))).toEqual([]);
  await btn(page, 'Cancel').click();
  await expect(pane(page)).toHaveCount(0);

  game.play(gmcp('MUME.Client.Edit', { id: 2, title: 'Note', text: '' }));
  await expect(pane(page)).toBeVisible();
  await expect(pane(page)).not.toHaveAttribute('data-framed');
  await expect(pane(page)).toHaveAttribute('data-clear', '');
  await pane(page).hover();
  await expect(look(pane(page), 'color')).toHaveAttribute('title', 'Colour: Red');
  await expect(look(pane(page), 'border')).toHaveAttribute('title', 'Border: off');

  // The viewer has a look of its own.
  game.play(gmcp('MUME.Client.View', { title: 'Board', text: 'Hello' }));
  await expect(viewer(page)).toBeVisible();
  await expect(viewer(page)).toHaveAttribute('data-framed', '');
  await viewer(page).hover();
  await expect(look(viewer(page), 'color')).toHaveAttribute('title', 'Colour: Plain');
  await look(viewer(page), 'color').click();
  await expect(look(viewer(page), 'color')).toHaveAttribute('title', 'Colour: Red');
  expect(await page.evaluate(() => (window.__wc!.settings.get().panes as Record<string, { color: string }>)['remote/view']?.color)).toBe('red');
});

test('a replay with Edit and View shows markers only and opens no pane', async ({ page }) => {
  await page.goto('/?replay');
  await page.waitForFunction(() => window.__wc?.app !== undefined);
  await page.evaluate(() => {
    const base = 1_790_000_000_000_000;
    const ts = (s: number) => String(base + s * 1e6).padStart(16, '0');
    const log =
      `${ts(0)} \x1bGMCP Char.Name {"name":"Rasta"}\n` +
      `${ts(0.1)} \x1bGMCP MUME.Client.Edit {"id":1,"title":"Mail to Gimli","text":"old secret","max-size":9}\n` +
      `${ts(0.2)} \x1bGMCP MUME.Client.View {"title":"Board post","text":"secret view"}\n` +
      `${ts(0.3)} Later.\n`;
    window.__wc!.app.startReplay(log, 'test.log', 0);
  });
  await expect(rows(page).filter({ hasText: 'Replay finished.' })).toHaveCount(1);
  await expect(rows(page).filter({ hasText: '[edited: Mail to Gimli]' })).toHaveCount(1);
  await expect(rows(page).filter({ hasText: '[viewed: Board post]' })).toHaveCount(1);
  await expect(page.locator('.wc-output')).not.toContainText('secret');
  await expect(page.locator('.wc-re')).toHaveCount(0);
});
