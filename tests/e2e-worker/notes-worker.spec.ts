// Stage 109 session 6a (ADR 0220): the player's own notes on rooms through
// the real local Worker, on two browser contexts (two devices) of one
// account. There is no interface yet: the page's own store is loaded from
// the dev server (the same modules as the app's, so its writes start the
// app's sync as the interface's will). A's note, made logged out, moves in
// with Create account; B logs in and has it; both change while apart: two
// notes on one room are both kept, the later change of one note stands, a
// deletion goes across. No interface text is asserted: session 6b's.

import { type Browser, type Page, type TestInfo, expect, test } from '@playwright/test';
import { btn, field, fillCreate, link, openAccount, openStart, pageOf, shownCode, watchErrors } from '../e2e/account-pages';
import { account, awayFromMenu, getIdb, logIn, owner, spaceDbOf, syncNow } from '../e2e/sync-pages';
import { stubTurnstile } from '../e2e/turnstile-stub';

const projectIndex = (info: TestInfo): number => info.config.projects.findIndex((p) => p.name === info.project.name);

async function device(browser: Browser, address: string): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, extraHTTPHeaders: { 'CF-Connecting-IP': address } });
  const page = await ctx.newPage();
  await stubTurnstile(page, { auto: true });
  return page;
}

/** One change through src/map/map-notes-store.ts; resolves to the note's uid once it is stored. */
const change = (page: Page, c: { room: number; text?: string; uid?: string; remove?: boolean }): Promise<string> =>
  page.evaluate(async (c) => {
    const at = (p: string): Promise<Record<string, any>> => import(/* @vite-ignore */ p);
    const { MapNotes } = await at('/src/map/map-notes-store.ts');
    const { openWebcockpitDb } = await at('/src/core/db.ts');
    const db = openWebcockpitDb();
    const s = new MapNotes({ openDb: () => db });
    await s.ready;
    const uid = c.remove ? (s.remove(c.uid), c.uid) : s.set({ server: 0, hash: c.room, name: `Room ${c.room}`, x: c.room, y: 0, z: 0 }, { text: c.text }, c.uid).uid;
    await s.stored();
    s.dispose();
    (await db).close();
    return uid as string;
  }, c);
const texts = async (page: Page, db: string): Promise<string[]> =>
  (((await getIdb(page, db, 'mapNotes'))[0] as { notes: { text: string }[] } | undefined)?.notes ?? []).map((n) => n.text).sort();

async function sync(page: Page): Promise<void> {
  await openStart(page);
  await account(page);
  await syncNow(page);
}

test('notes on rooms across two devices of one account', async ({ browser }, info) => {
  test.setTimeout(300_000);
  const name = `note${Date.now().toString(36).slice(-6)}`;
  const DB = spaceDbOf(name);
  const a = await device(browser, `10.109.${projectIndex(info)}.1`);
  const errors = watchErrors(a);
  await openStart(a);
  const inn = await change(a, { room: 1, text: 'the inn' });

  await openAccount(a);
  await link(a, 'create').click();
  await fillCreate(a, name);
  await expect(btn(a, 'CREATE')).not.toHaveAttribute('aria-disabled', 'true');
  await btn(a, 'CREATE').click();
  await expect(pageOf(a, 'code')).toBeVisible({ timeout: 30_000 });
  const code = await shownCode(a);
  await field(a, 'last').fill(code.slice(-4));
  await awayFromMenu(a);
  await field(a, 'last').press('Enter');
  await expect.poll(() => owner(a), { timeout: 30_000 }).toMatch(new RegExp(`${name}.*synced`, 'i'));
  expect(await texts(a, DB)).toEqual(['the inn']);
  expect(await texts(a, 'webcockpit')).toEqual(['the inn']);

  const b = await device(browser, `10.109.${projectIndex(info)}.2`);
  const errorsB = watchErrors(b);
  await openStart(b);
  await logIn(b, name);
  await expect.poll(() => texts(b, DB)).toEqual(['the inn']);

  // While apart: each writes on room 2, both change the inn's, B last.
  await change(a, { room: 2, text: 'from A' });
  await change(a, { room: 1, text: 'the inn, A', uid: inn });
  const fromB = await change(b, { room: 2, text: 'from B' });
  await change(b, { room: 1, text: 'the inn, B', uid: inn });
  await sync(a);
  await sync(b);
  await sync(a);
  for (const p of [a, b]) expect(await texts(p, DB)).toEqual(['from A', 'from B', 'the inn, B']);

  // A deletion goes across by itself: the store's write starts A's sync 5 s later.
  await change(a, { room: 2, uid: fromB, remove: true });
  await expect
    .poll(async () => ((await getIdb(a, DB, 'sync')) as { kind: string; rec: { rev: number } }[]).find((r) => r.kind === 'mapNotes')?.rec.rev ?? 0, { timeout: 20_000 })
    .toBeGreaterThan(3);
  await sync(b);
  expect(await texts(b, DB)).toEqual(['from A', 'the inn, B']);
  expect(errors).toEqual([]);
  expect(errorsB).toEqual([]);
});
