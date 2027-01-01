// Stage 81 part E (ADR 0176): an own image shown to other players, through
// the real local Worker (D1 and R2 of `wrangler dev`) on two browser
// contexts. A makes an account, enters a mocked MUME (nothing reaches MUME)
// and chooses an own image for the character; B, logged out, has A in the
// group and sees the picture as A's token. A's library look lets the copy
// go (the Worker serves it no more); the image again brings back the same
// id; the switch off removes the row and the copy.
//
// Stage 81 part F (ADR 0177): a block of A's image. The admin's route needs
// Cloudflare Access, which `wrangler dev` cannot give, so the test writes
// what it writes (the block, the cleared row, the copy's row gone) into the
// same local D1 with `wrangler d1 execute` (worker/test/lookblock.test.ts
// covers the route itself). Then B no longer gets A's image, A's next copy
// is refused by the real Worker (403) and A's picker says so; the unblock
// lets the next session's copy through again, with the same id.
//
// The two projects share one local D1: names are unique per run and
// project, letters only, and each context has an address of its own.

import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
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

/** SQL on the run's local D1 (the persist directory of playwright.sync-worker.config.ts). */
function d1(sql: string): void {
  const r = spawnSync(resolve('node_modules/.bin/wrangler'), ['d1', 'execute', 'DB', '--local', '--persist-to', resolve(process.env.WC_E2E_PERSIST ?? '.wrangler/sync-worker-e2e'), '--command', sql], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`wrangler d1 execute: ${r.stderr || r.stdout}`);
}

/** The own image chosen for `name` on A's page (made there); its shelf id. */
const chooseFace = (page: Page, name: string): Promise<string> =>
  page.evaluate(async (n) => {
    const looks = window.__wc!.app.looks!;
    await looks.images!.ready;
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    g.fillStyle = '#8f2a4d';
    g.fillRect(0, 0, 256, 256);
    const blob = await new Promise<Blob>((r) => c.toBlob((x) => r(x!), 'image/webp', 0.8));
    const img = await looks.images!.add(new Uint8Array(await blob.arrayBuffer()), 'face');
    looks.choose(n, { src: 'own', id: img.id }, true);
    return img.id;
  }, name);

const uploads = (page: Page): number[] => {
  const seen: number[] = [];
  page.on('response', (r) => {
    if (r.request().method() === 'PUT' && new URL(r.url()).pathname === '/api/u/look/image') seen.push(r.status());
  });
  return seen;
};

test('a blocked image: others no longer get it, the next copy is refused, the unblock lets it back', async ({ browser }, info) => {
  test.setTimeout(240_000);
  const ip = (n: number): string => `10.83.${projectIndex(info)}.${n}`;
  const tag = letters(Date.now() % 26 ** 6) + letters(projectIndex(info) + 1);
  const A = `Ab${tag}`;
  const B = `Bk${tag}`;
  const a = await device(browser, ip(1));
  const b = await device(browser, ip(2));
  await createAccount(a.page, `bl${tag}`.slice(0, 16));
  let sent = uploads(a.page);
  const ma = await enter(a.page, A);
  await enter(b.page, B);
  play(ma, gmcp('Char.StatusVars', { race: 'Elf', subrace: 'Noldo', level: 30 }));
  const ref = await chooseFace(a.page, A);
  await expect.poll(async () => (await find(b.page, A))?.image ?? null, { timeout: 30_000 }).toMatch(/^[A-Za-z0-9_-]{22}$/);
  const id = (await find(b.page, A))!.image!;
  expect((await imageStatus(b.page, id)).status).toBe(200);
  expect(sent).toEqual([200]);

  // The admin blocks the image (what POST /api/admin/look-blocks {kind: 'image'} writes).
  const name = A.toLowerCase();
  d1(
    `INSERT INTO look_block (kind, id, owner, name, created, note) SELECT 'image', image, owner, name, 0, '' FROM look_dir WHERE name = '${name}';` +
      ` UPDATE look_dir SET image = NULL WHERE image = '${id}'; DELETE FROM look_image WHERE id = '${id}';`,
  );
  expect((await find(b.page, A))?.image).toBeNull();
  expect((await imageStatus(b.page, id)).status).toBe(404);

  // A's client sends the copy again (another look, then the image): the Worker refuses it.
  await a.page.evaluate((n) => window.__wc!.app.looks!.choose(n, { src: 'lib', id: 'elf-f-noldor' }, true), A);
  await expect.poll(async () => (await find(b.page, A))?.token ?? null, { timeout: 20_000 }).toBe('elf-f-noldor');
  await a.page.evaluate(([n, r]) => window.__wc!.app.looks!.choose(n as string, { src: 'own', id: r as string }, true), [A, ref] as const);
  await expect.poll(() => sent, { timeout: 20_000 }).toEqual([200, 403]);
  expect((await find(b.page, A))?.image).toBeNull();
  expect((await imageStatus(b.page, id)).status).toBe(404);
  // Not again this session; the picker says why, A's own token is still the image.
  await a.page.waitForTimeout(1500);
  expect(sent).toEqual([200, 403]);
  await a.page.locator('.wc-pane-character .wc-cc-disc').click();
  await expect(a.page.locator('[data-dlg="look"] .wc-looks-share .wc-looks-d')).toHaveText('Not shown to other players: this image was blocked. Write to abuse@mumecockpit.com if you think this is wrong.');
  await expect(a.page.locator('.wc-pane-character .wc-cc-disc')).toHaveAttribute('data-look', new RegExp(`^own:${ref}`));
  await a.page.keyboard.press('Escape');

  // The unblock (what DELETE /api/admin/look-blocks/image/<id> writes); A's next session, its memory of the block gone.
  d1(`DELETE FROM look_block WHERE kind = 'image' AND id = '${id}';`);
  await a.page.evaluate(() => localStorage.removeItem('wc.lookImgBlock'));
  await a.page.close();
  a.page = await a.ctx.newPage();
  await stubTurnstile(a.page, { auto: true });
  sent = uploads(a.page);
  const ma2 = await enter(a.page, A);
  play(ma2, gmcp('Char.StatusVars', { race: 'Elf', subrace: 'Noldo', level: 30 }));
  await expect.poll(async () => (await find(b.page, A))?.image ?? null, { timeout: 30_000 }).toBe(id);
  expect(sent).toEqual([200]);
  expect((await imageStatus(b.page, id)).status).toBe(200);

  await a.ctx.close();
  await b.ctx.close();
});
