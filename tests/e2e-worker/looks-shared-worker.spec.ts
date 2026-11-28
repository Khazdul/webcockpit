// Stage 81 part E (ADR 0176): an own image shown to other players, through
// the real local Worker (D1 and R2 of `wrangler dev`) on two browser
// contexts. A makes an account, enters a mocked MUME (nothing reaches MUME)
// and chooses an own image for the character; B, logged out, has A in the
// group and sees the picture as A's token. A's library look lets the copy
// go (the Worker serves it no more); the image again brings back the same
// id; the switch off removes the row and the copy.
//
// The two projects share one local D1: names are unique per run and
// project, letters only, and each context has an address of its own.

import { type Browser, type BrowserContext, type Page, type TestInfo, expect, test } from '@playwright/test';
import { btn, field, fillCreate, link, openAccount, pageOf, shownCode } from '../e2e/account-pages';
import { type LoginMock, loginMock } from '../e2e/mume-login-mock';
import { awayFromMenu, owner } from '../e2e/sync-pages';
import { stubTurnstile } from '../e2e/turnstile-stub';

test.use({ viewport: { width: 1440, height: 900 } });

const projectIndex = (info: TestInfo): number => info.config.projects.findIndex((p) => p.name === info.project.name);
const input = (page: Page) => page.locator('.wc-input-slot .wc-input-field');
const tkd = (page: Page, id: number) => page.locator(`.wc-pane[data-pane="group"] .wc-gp-row[data-key="m${id}"] .wc-gp-tkd`);
const wire = (s: string): number[] => [...Buffer.from(s, 'utf8')];
const gmcp = (pkg: string, data: unknown): number[] => [255, 250, 201, ...wire(`${pkg} ${JSON.stringify(data)}`), 255, 240];
const play = (m: LoginMock, ...parts: number[][]): void => void m.server().send(Buffer.from(parts.flat()));

const letters = (n: number): string => {
  let s = '';
  do {
    s = String.fromCharCode(97 + (n % 26)) + s;
    n = Math.floor(n / 26);
  } while (n > 0);
  return s;
};

async function device(browser: Browser, address: string): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, extraHTTPHeaders: { 'CF-Connecting-IP': address } });
  const page = await ctx.newPage();
  await stubTurnstile(page, { auto: true });
  return { ctx, page };
}

async function createAccount(page: Page, name: string): Promise<void> {
  await openAccount(page);
  await link(page, 'create').click();
  await fillCreate(page, name);
  await expect(btn(page, 'CREATE')).not.toHaveAttribute('aria-disabled', 'true');
  await btn(page, 'CREATE').click();
  await expect(pageOf(page, 'code')).toBeVisible({ timeout: 30_000 });
  const code = await shownCode(page);
  await field(page, 'last').fill(code.slice(-4));
  await awayFromMenu(page);
  await field(page, 'last').press('Enter');
  await expect.poll(() => owner(page), { timeout: 30_000 }).toMatch(new RegExp(`${name}.*synced`, 'i'));
}

/** A live login on the mock as `name` (with `?cloudtest`), Group and Character shown. */
async function enter(page: Page, name: string): Promise<LoginMock> {
  const m = await loginMock(page, { name });
  await page.goto('/?cloudtest');
  await expect(page.locator('.wc-start .wc-sm-item.is-sel .wc-sm-label')).toHaveText('Enter MUME');
  await page.evaluate(() => window.__wc!.settings.update({ character: { fetchInfo: false }, panes: { character: { on: true }, group: { on: true } } }));
  await page.keyboard.press('Enter');
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^login/);
  await expect(input(page)).toBeFocused();
  await page.keyboard.type(name.toLowerCase());
  await page.keyboard.press('Enter');
  await expect(input(page)).toHaveClass(/\bwc-masked\b/);
  await page.keyboard.type(m.password);
  await page.keyboard.press('Enter');
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^playing/);
  return m;
}

type Row = { image?: string | null; token?: string | null } | undefined;
async function find(page: Page, name: string): Promise<Row> {
  return page.evaluate(async (n) => {
    const res = await fetch('/api/look/find', { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json', 'X-WC': '1' }, body: JSON.stringify({ names: [n] }) });
    return ((await res.json()) as { looks: Record<string, Row> }).looks[n.toLowerCase()];
  }, name);
}

const imageStatus = (page: Page, id: string) =>
  page.evaluate(async (i) => {
    const r = await fetch(`/api/look/img/${i}`, { cache: 'no-store' });
    return { status: r.status, type: r.headers.get('content-type'), cache: r.headers.get('cache-control'), robots: r.headers.get('x-robots-tag') };
  }, id);

test('an own image chosen for a character is the token others see; another look, and the switch off, take it away', async ({ browser }, info) => {
  test.setTimeout(240_000);
  const ip = (n: number): string => `10.82.${projectIndex(info)}.${n}`;
  const tag = letters(Date.now() % 26 ** 6) + letters(projectIndex(info) + 1);
  const A = `Aa${tag}`;
  const B = `Bb${tag}`;

  const a = await device(browser, ip(1));
  const b = await device(browser, ip(2));
  await createAccount(a.page, `sh${tag}`.slice(0, 16));
  const ma = await enter(a.page, A);
  const mb = await enter(b.page, B);
  play(ma, gmcp('Char.StatusVars', { race: 'Elf', subrace: 'Noldo', level: 30 }));
  play(mb, gmcp('Char.StatusVars', { race: 'Dwarf', subrace: 'Longbeard', level: 30 }));

  // A: an own image (a cream face on blue), chosen for the character.
  const ref = await a.page.evaluate(async (n) => {
    const looks = window.__wc!.app.looks!;
    await looks.images!.ready;
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    g.fillStyle = '#2a4d8f';
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#f2e6c8';
    g.beginPath();
    g.arc(128, 128, 90, 0, Math.PI * 2);
    g.fill();
    const blob = await new Promise<Blob>((r) => c.toBlob((x) => r(x!), 'image/webp', 0.8));
    const img = await looks.images!.add(new Uint8Array(await blob.arrayBuffer()), 'face');
    looks.choose(n, { src: 'own', id: img.id }, true);
    return img.id;
  }, A);
  await expect.poll(async () => (await find(b.page, A))?.image ?? null, { timeout: 30_000 }).toMatch(/^[A-Za-z0-9_-]{22}$/);
  const id = (await find(b.page, A))!.image!;
  expect(id).not.toBe(ref);
  expect(await imageStatus(b.page, id)).toEqual({ status: 200, type: expect.stringMatching(/^image\/(webp|jpeg)$/), cache: 'public, max-age=31536000, immutable', robots: 'noindex' });

  // B has A in the group: A's token is the picture, 128 px.
  const v = { hp: 70, maxhp: 160, position: 'standing' };
  play(mb, gmcp('Group.Set', [{ id: 2, type: 'ally', name: A, ...v }]));
  await expect(tkd(b.page, 2)).toHaveAttribute('data-look', `pub:${id}`, { timeout: 20_000 });
  await expect.poll(() => tkd(b.page, 2).locator('img').evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBe(128);

  // A library look: the row lets its copy go.
  await a.page.evaluate((n) => window.__wc!.app.looks!.choose(n, { src: 'lib', id: 'elf-f-noldor' }, true), A);
  await expect.poll(async () => (await find(b.page, A))?.token ?? null, { timeout: 20_000 }).toBe('elf-f-noldor');
  expect((await find(b.page, A))?.image).toBeNull();
  expect((await imageStatus(b.page, id)).status).toBe(404);
  // The image again: the same id (its URL stays good for whoever cached it).
  await a.page.evaluate(([n, r]) => window.__wc!.app.looks!.choose(n as string, { src: 'own', id: r as string }, true), [A, ref] as const);
  await expect.poll(async () => (await find(b.page, A))?.image ?? null, { timeout: 20_000 }).toBe(id);

  // The switch off: the row and the copy go.
  await a.page.evaluate(() => window.__wc!.settings.update({ character: { shareLook: false } }));
  await expect.poll(() => find(b.page, A), { timeout: 20_000 }).toBeUndefined();
  expect((await imageStatus(b.page, id)).status).toBe(404);

  await a.ctx.close();
  await b.ctx.close();
});
