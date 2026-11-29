// Stage 84 parts C and D (ADR 0180): the start menu's Characters row, the
// overview and the character page. The row is there only logged in; ten
// records fit a 1440 × 900 screen, highest level first; Rasta's page shows
// his stats columns as the game gave them; a note typed on one desktop
// shows on another; Runs opens History filtered to him; Remove makes the
// record go and his next game brings it back. And the sync gap of part B:
// after MUME closes the connection (rent), Exit pushes the record within
// the normal off-play delay, no reload needed.
//
// With `WC_CHAR_SHOTS=<dir>` the overview and the page are saved there
// (1440 × 900 and 390 × 844; notes/research/characters-mockups/img/built-*).

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { type Browser, type Page, expect, test } from '@playwright/test';
import { SEED_CHARACTERS } from '../fixtures/characters-seed';
import { NAME, PASSWORD, PHONE_Q, SKY, accountRow, frame, openStart } from './account-pages';
import { DB, device, playRasta } from './characters-play';
import { FakeAccountServer, seedAccount } from './cloud-account-fake';
import { awayFromMenu, getIdb, logIn } from './sync-pages';

test.use({ viewport: { width: 1440, height: 900 } });
test.setTimeout(180_000);

const row = (page: Page) => page.locator('.wc-start .wc-sm-item[data-key="characters"]');
const slips = (page: Page) => frame(page).locator('.wc-ch-slip');
const charPage = (page: Page) => frame(page).locator('[data-page="character"]');
const btn = (page: Page, id: string) => frame(page).locator(`[data-btn="${id}"]`);
const items = (server: FakeAccountServer) => server.items(NAME).all().filter((i) => i.kind === 'character');
const live = (server: FakeAccountServer) => items(server).filter((i) => !i.deleted).length;
const lastSeq = (server: FakeAccountServer) => Math.max(0, ...items(server).map((i) => i.seq));

function syncServer(): FakeAccountServer {
  const server = new FakeAccountServer();
  server.flags = { accounts: true, sync: true };
  return server;
}

/** The ten records of the mockups into the account's database (then a reload reads them). */
async function seed(page: Page, now = Date.now()): Promise<void> {
  const recs = SEED_CHARACTERS.map((c) => ({
    name: c.name,
    snap: {
      ...c.snap,
      at: now - c.ago,
      played: { ...(c.snap.played as object), at: now - c.ago },
      room: { ...(c.snap.room as object), at: now - c.ago },
      ...(c.snap.rent ? { rent: { ...(c.snap.rent as object), at: now - c.ago } } : {}),
    },
    notes: { text: c.notes, at: c.notes ? now - c.ago : 0 },
    timeline: c.timeline.map((e) => ({ key: e.key, at: now - e.ago, kind: e.kind, text: e.text })),
  }));
  await page.evaluate(
    async ({ db, recs }) => {
      const conn = await new Promise<IDBDatabase>((res, rej) => {
        const r = indexedDB.open(db);
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
      await new Promise<void>((res, rej) => {
        const t = conn.transaction('characters', 'readwrite');
        for (const r of recs) t.objectStore('characters').put(r, r.name.toLowerCase());
        t.oncomplete = () => res();
        t.onerror = () => rej(t.error);
      });
      conn.close();
    },
    { db: DB, recs },
  );
}

async function shot(page: Page, name: string): Promise<void> {
  const dir = process.env.WC_CHAR_SHOTS;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(dir, `${name}.png`), scale: 'css' });
}

/** The overview from the start menu (R). */
async function openOverview(page: Page): Promise<void> {
  await awayFromMenu(page);
  await expect(row(page)).toBeVisible({ timeout: 15_000 });
  await page.keyboard.press('r');
  await expect(frame(page).locator('[data-page="characters"]')).toBeVisible();
}

/** The column `col` of the stats table, STR … PER. */
const column = (page: Page, col: string): Promise<string[]> => charPage(page).locator(`[data-stats] td[data-col="${col}"]`).allTextContents();

async function loggedIn(browser: Browser, server: FakeAccountServer, query = '') {
  const d = await device(browser, server);
  await d.page.goto(`/?${SKY}${query}`);
  await logIn(d.page);
  return d;
}

test('the row: none for a guest; logged in it is under the owner row, R opens the empty overview', async ({ browser }) => {
  const server = syncServer();
  await seedAccount(server, NAME, PASSWORD);
  const d = await device(browser, server);
  await openStart(d.page);
  await awayFromMenu(d.page);
  await expect(accountRow(d.page)).toBeVisible({ timeout: 15_000 });
  await expect(row(d.page)).toHaveCount(0);
  await logIn(d.page);
  await expect(row(d.page)).toBeVisible();
  const keys = await d.page.locator('.wc-start .wc-sm > li').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.key ?? 'rule'));
  expect(keys.slice(0, 4)).toEqual(['enter', 'rule', 'owner', 'characters']);
  await expect(row(d.page).locator('.wc-sm-label')).toHaveText('Characters');
  await expect(row(d.page).locator('.wc-sm-note')).toHaveCount(0);
  await openOverview(d.page);
  await expect(frame(d.page).locator('[data-empty]')).toHaveText('Play a character while logged in and it shows up here.');
  await expect(frame(d.page).locator('.wc-ch-hsub')).toHaveText('0 characters');
  await d.page.keyboard.press('Escape');
  await expect(row(d.page)).toBeVisible();
  await d.ctx.close();
});

test('ten records: the count, highest level first, all ten on a 1440 × 900 screen, the keys', async ({ browser }) => {
  const server = syncServer();
  await seedAccount(server, NAME, PASSWORD);
  const d = await loggedIn(browser, server);
  const page = d.page;
  await seed(page);
  await page.reload();
  await expect(row(page).locator('.wc-sm-note')).toHaveText('(10)', { timeout: 15_000 });
  await openOverview(page);
  await expect(slips(page)).toHaveCount(10);
  await expect(frame(page).locator('.wc-ch-hsub')).toHaveText('10 characters');
  const want = [...SEED_CHARACTERS].sort((a, b) => (b.snap.level as number) - (a.snap.level as number)).map((c) => c.name.toLowerCase());
  expect(await slips(page).evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.char))).toEqual(want);
  // No scrolling: the body holds them all, every slip inside it.
  const body = frame(page).locator('.wc-ch-body');
  expect(await body.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  const bb = (await body.boundingBox())!;
  for (const b of await slips(page).evaluateAll((els) => els.map((e) => e.getBoundingClientRect().bottom))) expect(b).toBeLessThanOrEqual(bb.y + bb.height + 0.5);
  // Three columns.
  const tops = await slips(page).evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(tops.filter((t) => t === tops[0]).length).toBe(3);
  // Rasta's slip: L74, his race and age, %G plain.
  const rasta = slips(page).first();
  await expect(rasta.locator('.wc-ch-name')).toHaveText('Rasta');
  await expect(rasta.locator('.wc-ch-lvl')).toHaveText('L74');
  await expect(rasta.locator('.wc-ch-l2')).toHaveText('Tarkhnarb orc · 58, 2nd age');
  expect(await rasta.locator('.wc-ch-strip b').allTextContents()).toEqual(['16', '16', '16', '11', '12', '16', '8']);
  await expect(rasta.locator('.wc-ch-l4')).toContainText('played 1 h ago');
  await expect(rasta.locator('.wc-ch-por img')).toBeVisible();
  await shot(page, 'built-overview');
  // The keys: → ↓ move, Enter opens, Esc goes back (twice: to the menu).
  await expect(rasta).toHaveClass(/is-sel/);
  await page.keyboard.press('ArrowRight');
  await expect(slips(page).nth(1)).toHaveClass(/is-sel/);
  await page.keyboard.press('ArrowDown');
  await expect(slips(page).nth(4)).toHaveClass(/is-sel/);
  await page.keyboard.press('Enter');
  await expect(charPage(page)).toHaveAttribute('data-char', want[4]!);
  await page.keyboard.press('Escape');
  await expect(slips(page).nth(4)).toHaveClass(/is-sel/);
  await rasta.click();
  await expect(charPage(page)).toHaveAttribute('data-char', 'rasta');
  await expect(charPage(page).locator('.wc-ch-tl li')).not.toHaveCount(0);
  await shot(page, 'built-page');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(row(page)).toBeVisible();
  await d.ctx.close();
});

test('the phone: the overview in one column and the page (screenshots)', async ({ browser }) => {
  test.skip(!process.env.WC_CHAR_SHOTS, 'screenshots only');
  const server = syncServer();
  await seedAccount(server, NAME, PASSWORD);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const page = await ctx.newPage();
  const { fakeAccountApi } = await import('./cloud-account-fake');
  const { stubTurnstile } = await import('./turnstile-stub');
  await fakeAccountApi(page, { server });
  await stubTurnstile(page, { auto: true });
  await page.goto(`/?${SKY}${PHONE_Q}`);
  await logIn(page);
  await seed(page);
  await page.reload();
  await expect(row(page)).toBeVisible({ timeout: 15_000 });
  await row(page).click();
  await expect(slips(page)).toHaveCount(10);
  await shot(page, 'built-phone-overview');
  await slips(page).first().click();
  await expect(charPage(page)).toBeVisible();
  await shot(page, 'built-phone-page');
  await frame(page).locator('.wc-ch-body').evaluate((el) => (el.scrollTop = el.scrollHeight));
  await shot(page, 'built-phone-page-scroll');
  await ctx.close();
});

test('Exit while still connected: the record written as the game closes is pushed (5 s off play)', async ({ browser }) => {
  const server = syncServer();
  await seedAccount(server, NAME, PASSWORD);
  const a = await loggedIn(browser, server);
  await playRasta(a.page, a.m, { rent: false });
  await a.page.waitForTimeout(2500);
  await a.page.locator('.wc-mb[data-mb="exit"]').click();
  await a.page.keyboard.press('y');
  await expect(a.page.locator('.wc-start')).toBeVisible();
  await expect.poll(() => live(server), { timeout: 15_000 }).toBe(1);
  await a.ctx.close();
});

test("Rasta's game: pushed after Exit; his stats; notes sync; Runs opens History; Remove and play again", async ({ browser }) => {
  const server = syncServer();
  await seedAccount(server, NAME, PASSWORD);
  const a = await loggedIn(browser, server);
  await playRasta(a.page, a.m);
  // The gap of part B: MUME closed the connection; Exit pushes the record (5 s off play), no reload.
  await a.page.locator('.wc-mb[data-mb="exit"]').click();
  await a.page.keyboard.press('y');
  await expect(a.page.locator('.wc-start')).toBeVisible();
  await expect.poll(() => live(server), { timeout: 15_000 }).toBe(1);

  await openOverview(a.page);
  await expect(slips(a.page)).toHaveCount(1);
  await slips(a.page).first().click();
  await expect(charPage(a.page)).toBeVisible();
  expect(await column(a.page, 'base')).toEqual(['14', '15', '16', '8', '10', '16', '8']);
  expect(await column(a.page, 'age')).toEqual(['+1.0', '+1.0', '·', '+0.3', '+1.0', '+1.0', '+0.3']);
  expect(await column(a.page, 'trained')).toEqual(['15', '15', '16', '11', '11', '15', '8']);
  expect(await column(a.page, 'current')).toEqual(['16', '16', '16', '11', '12', '16', '8']);
  expect(await column(a.page, 'rerolled')).toEqual(['14', '15', '16', '8', '10', '16', '8']);
  await expect(charPage(a.page).locator('.wc-ch-pname')).toHaveText('Rasta');
  await expect(charPage(a.page).locator('.wc-ch-full')).toHaveText('Rasta Fari');
  await expect(charPage(a.page).locator('.wc-ch-who')).toHaveText('Tarkhnarb orc · Champion');
  await expect(charPage(a.page).locator('.wc-ch-asof')).toHaveText(/^As of \d+ [A-Z][a-z]{2} \d\d:\d\d$/);
  await expect(charPage(a.page).locator('.wc-ch-ring')).toHaveAttribute('data-level', '74');
  await expect(charPage(a.page).locator('[data-lead="citizen"] .wc-ch-v')).toHaveText('GoblinTown');
  await expect(charPage(a.page).locator('[data-lead="alignment"]')).toHaveClass(/is-evil/);
  await expect(charPage(a.page).locator('[data-lead="size"] .wc-ch-v')).toHaveText('4′11″ · 8 st 5 lb');
  await expect(charPage(a.page).locator('[data-lead="rented"] .wc-ch-v')).toHaveText('Orc Sleeping Warrens, Goblin-town');
  await expect(charPage(a.page).locator('[data-lead="lasts"] .wc-ch-v')).toHaveText('ten months');
  await expect(charPage(a.page).locator('.wc-ch-age em')).toHaveText('2nd age · 3rd at 64');
  await expect(charPage(a.page).locator('.wc-ch-tl li')).toHaveCount(2);

  // A note typed here is saved and pushed; the account's other desktop shows it.
  const mark = lastSeq(server);
  const notes = charPage(a.page).locator('[data-field="notes"] textarea');
  await a.page.keyboard.press('n');
  await expect(notes).toBeFocused();
  await a.page.keyboard.type('Keep 200 gold for the warden.');
  await expect.poll(() => lastSeq(server), { timeout: 20_000 }).toBeGreaterThan(mark);
  const b = await loggedIn(browser, server);
  await openOverview(b.page);
  await slips(b.page).first().click();
  await expect(charPage(b.page).locator('[data-field="notes"] textarea')).toHaveValue('Keep 200 gold for the warden.', { timeout: 15_000 });
  await b.ctx.close();

  // Runs: History on Sessions, filtered to Rasta.
  await notes.blur();
  await expect(btn(a.page, 'RUNS')).not.toHaveClass(/is-disabled/, { timeout: 10_000 });
  await expect(btn(a.page, 'RUNS').locator('.wc-lk-btn-n')).toHaveText(/^[1-9]\d*$/);
  await btn(a.page, 'RUNS').click();
  const hist = a.page.locator('.wc-start .wc-hist');
  await expect(hist).toBeVisible();
  await expect(hist.locator('.wc-hist-pills [aria-checked="true"], .wc-hist-pills .is-on').first()).toHaveText('Rasta');
  await a.page.keyboard.press('Escape');
  await expect(charPage(a.page)).toBeVisible();

  // Remove asks first, then the record goes (a tombstone in the account).
  await btn(a.page, 'REMOVE').click();
  const dlg = frame(a.page).locator('[data-dlg="remove-character"]');
  await expect(dlg).toContainText('Remove Rasta from your characters? The notes and the timeline go. Your runs stay in History. Rasta comes back if you play it again while logged in.');
  await dlg.locator('[data-btn="REMOVE"]').click();
  await expect(frame(a.page).locator('[data-empty]')).toBeVisible();
  await expect.poll(async () => (await getIdb(a.page, DB, 'characters')).length).toBe(0);
  await expect.poll(() => live(server), { timeout: 20_000 }).toBe(0);
  await a.page.keyboard.press('Escape');
  await expect(row(a.page)).toBeVisible();

  // Played again: he is back, with a fresh timeline and no notes.
  await playRasta(a.page, a.m);
  await a.page.locator('.wc-mb[data-mb="exit"]').click();
  await a.page.keyboard.press('y');
  await expect(a.page.locator('.wc-start')).toBeVisible();
  await expect(row(a.page).locator('.wc-sm-note')).toHaveText('(1)', { timeout: 15_000 });
  await openOverview(a.page);
  await slips(a.page).first().click();
  await expect(charPage(a.page).locator('[data-field="notes"] textarea')).toHaveValue('');
  expect(await column(a.page, 'current')).toEqual(['16', '16', '16', '11', '12', '16', '8']);
  await expect.poll(() => live(server), { timeout: 15_000 }).toBe(1);
  await a.ctx.close();
});
