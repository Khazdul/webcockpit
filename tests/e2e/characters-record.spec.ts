// Stage 84 part B (ADR 0180): the character record is collected while you
// play logged in, and syncs to the account's other devices; logged out
// nothing is collected. The game side is Rasta's log of 2026-11-29 16:57
// (~/Downloads/Rasta-2026-11-29T16-57-24.log) played through the login
// mock: its GMCP, the login poll answered with his %B, %b and %G, his rent
// at the Orc Sleeping Warrens, and MUME closing the connection.

import { type Page, expect, test } from '@playwright/test';
import { NAME, PASSWORD } from './account-pages';
import { B, DB, G, device, playRasta } from './characters-play';
import { FakeAccountServer, seedAccount } from './cloud-account-fake';
import { getIdb, logIn } from './sync-pages';

test.use({ viewport: { width: 1440, height: 900 } });
test.setTimeout(120_000);

interface Rec {
  name: string;
  snap: Record<string, unknown>;
  timeline: { key: string; text: string }[];
}

const records = async (page: Page, db: string): Promise<Rec[]> => (await getIdb(page, db, 'characters')) as unknown as Rec[];

test("logged in, Rasta's log makes his record, and it syncs to the account's other desktop", async ({ browser }) => {
  const server = new FakeAccountServer();
  server.flags = { accounts: true, sync: true };
  await seedAccount(server, NAME, PASSWORD);
  const a = await device(browser, server);
  await a.page.goto('/');
  await logIn(a.page);
  await playRasta(a.page, a.m);
  await expect.poll(async () => (await records(a.page, DB)).length, { timeout: 10_000 }).toBe(1);
  const [rec] = await records(a.page, DB);
  const stats = (s: string) => Object.fromEntries(s.split(' ').map((p) => [p.split(':')[0]!.toLowerCase(), Number(p.split(':')[1])]));
  expect(rec!.name).toBe('Rasta');
  expect(rec!.snap).toMatchObject({
    fullname: 'Rasta Fari',
    race: 'Orc',
    subrace: 'Tarkhnarb Orc',
    subclass: 'Champion',
    level: 74,
    age: { years: 58, months: 9, days: 19 },
    stats: { base: stats(B), rerolled: stats(B), current: stats(G) },
    purse: { gold: 380, silver: 5, copper: 49 },
    played: { hours: 1674 },
    xp: 82669258,
    toNext: { xp: 2330742, tp: 0 },
    room: { name: 'Orc Sleeping Warrens', area: 'Goblin-town', id: 15653542 },
    rent: { room: 'Orc Sleeping Warrens', area: 'Goblin-town', perDay: { gold: 16, silver: 5, copper: 50 }, lasts: 'ten months' },
  });
  expect(rec!.timeline.map((e) => e.text)).toEqual(['Rented at the Orc Sleeping Warrens, Goblin-town', 'First seen by MUME Cockpit, level 74, 58 years old']);
  // The device's own space got nothing.
  expect(await records(a.page, 'webcockpit')).toEqual([]);

  // Pushed at the next sync (the play schedule is 5 min; a load syncs); the server holds one encrypted item.
  await a.page.reload();
  await expect.poll(() => server.items(NAME).all().filter((i) => i.kind === 'character' && !i.deleted).length, { timeout: 30_000 }).toBe(1);
  const item = server.items(NAME).all().find((i) => i.kind === 'character')!;
  expect(item.id).not.toMatch(/rasta/i);

  // The account's other desktop pulls it at its login.
  const b = await device(browser, server);
  await b.page.goto('/');
  await logIn(b.page);
  await expect.poll(async () => (await records(b.page, DB)).map((r) => [r.name, r.snap.level]), { timeout: 30_000 }).toEqual([['Rasta', 74]]);
  await a.ctx.close();
  await b.ctx.close();
});

test('logged out, the same log makes no record', async ({ browser }) => {
  const d = await device(browser, null);
  await d.page.goto('/');
  await playRasta(d.page, d.m);
  await d.page.waitForTimeout(3000);
  expect(await records(d.page, 'webcockpit')).toEqual([]);
  await d.ctx.close();
});
