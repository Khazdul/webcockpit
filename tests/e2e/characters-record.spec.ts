// Stage 84 part B (ADR 0180): the character record is collected while you
// play logged in, and syncs to the account's other devices; logged out
// nothing is collected. The game side is Rasta's log of 2026-11-29 16:57
// (~/Downloads/Rasta-2026-11-29T16-57-24.log) played through the login
// mock: its GMCP, the login poll answered with his %B, %b and %G, his rent
// at the Orc Sleeping Warrens, and MUME closing the connection.

import { type Browser, type Page, expect, test } from '@playwright/test';
import { ANSWER_FIELDS, ANSWER_VITALS, GA, XML_PROMPT, answerPulse, pollNonce, wire } from '../fixtures/info-poll-answer';
import { NAME, PASSWORD } from './account-pages';
import { FakeAccountServer, fakeAccountApi, seedAccount } from './cloud-account-fake';
import { type LoginMock, loginMock } from './mume-login-mock';
import { getIdb, logIn, spaceDbOf } from './sync-pages';
import { stubTurnstile } from './turnstile-stub';

test.use({ viewport: { width: 1440, height: 900 } });
test.setTimeout(120_000);

const DB = spaceDbOf(NAME);
const PROMPT = XML_PROMPT + GA;
const field = (page: Page) => page.locator('.wc-input-slot .wc-input-field');
const rows = (page: Page) => page.locator('.wc-rows .wc-row');
const gmcp = (pkg: string, data: unknown): number[] => [255, 250, 201, ...wire(`${pkg} ${JSON.stringify(data)}`), 255, 240];
const play = (m: LoginMock, ...parts: (string | number[])[]): void =>
  void m.server().send(Buffer.from(parts.flatMap((p) => (typeof p === 'string' ? wire(p) : p))));
const polls = (m: LoginMock): string[] => (m.sent.at(-1) ?? []).filter((l) => pollNonce(l) !== null);

// Rasta's GMCP and lines from the log.
const STATUS_VARS = { fullname: 'Rasta Fari', level: 74, name: 'Rasta', 'next-level-tp': 205300, 'next-level-xp': 85000000, race: 'Orc', subclass: 'Champion', subrace: 'Tarkhnarb Orc' };
const VITALS = { alertness: 'normal', mood: 'wimpy', 'spell-effort': 'normal', position: 'standing', light: 'o', xp: 82669258, tp: 405815, maxhp: 270, hp: 270, maxmana: 111, mana: 111, maxmp: 121, mp: 121, carrying: 'heavy' };
const ROOM = { area: 'Goblin-town', environment: 'cavern', exits: { d: { id: 16447611 }, n: { id: 11401093 } }, id: 15653542, name: 'Orc Sleeping Warrens' };
const B = 'Str:14 Int:15 Wis:16 Dex:8 Con:10 Wil:16 Per:8';
const G = 'Str:16 Int:16 Wis:16 Dex:11 Con:12 Wil:16 Per:8';
const g = (n: number): string => `\x1b[32m${n}\x1b[0m`;
const RENT = [
  `\x1b[32mTakhr the orkish warden tells you 'It will cost you ${g(16)} gold coins, ${g(5)} silver pennies, and ${g(50)} copper pennies per day.'\x1b[0m`,
  'You have enough money for ten months.',
  "\x1b[36mTakhr the orkish warden says 'Mighty warlord, your private niche is ready.' in Orkish.\x1b[0m",
  'Takhr the orkish warden stores your equipment in a private niche.',
  'Takhr the orkish warden helps you into your niche and locks it with the padlock.',
];
/** The poll's fields with his level, %G, age and citizenship (the rest ANSWER_FIELDS'). */
const FIELDS = ANSWER_FIELDS.map((f, i) => (({ 0: '74', 12: G, 13: '58', 14: '9', 15: '19', 21: 'GoblinTown' }) as Record<number, string>)[i] ?? f);

async function device(browser: Browser, server: FakeAccountServer | null) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  if (server) {
    await fakeAccountApi(page, { server });
    await stubTurnstile(page, { auto: true });
  }
  const m = await loginMock(page, { name: 'Rasta' });
  return { ctx, page, m };
}

/** Enter MUME, log in as Rasta and play the log up to his rent; MUME then closes the connection. */
async function playRasta(page: Page, m: LoginMock): Promise<void> {
  await page.bringToFront();
  await page.mouse.move(1, 1);
  await page.locator('.wc-start .wc-sm-item[data-key="enter"]').click();
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^login/);
  await expect(field(page)).toBeFocused();
  await page.keyboard.type('rasta');
  await page.keyboard.press('Enter');
  await expect(field(page)).toHaveClass(/\bwc-masked\b/);
  await page.keyboard.type(m.password);
  await page.keyboard.press('Enter');
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^playing/);
  await expect(rows(page).filter({ hasText: 'oO>' })).toHaveCount(1);
  play(m, gmcp('Room.Info', ROOM), gmcp('Char.Name', { fullname: 'Rasta Fari', name: 'Rasta' }), gmcp('Char.StatusVars', STATUS_VARS), gmcp('Char.Vitals', VITALS), `Your burden is heavy.\r\n\r\n${PROMPT}`);
  await expect(rows(page).filter({ hasText: 'Your burden is heavy.' })).toHaveCount(1);
  // The login poll, answered in its login form: %B, %b and %P after the vitals.
  await expect.poll(() => polls(m).length, { timeout: 15_000 }).toBe(1);
  const sent = polls(m)[0]!;
  expect(sent).toContain('%B | %b | %P | %f]');
  play(m, answerPulse(pollNonce(sent)!, { fields: FIELDS, vitals: [...ANSWER_VITALS, B, B, '1652'] }));
  await expect(page.locator('.wc-pane-character .wc-cc-vital[data-kind="hp"]')).toHaveAttribute('data-tip', 'Wimpy 120');
  // The rent, then MUME closes the connection.
  play(m, `${RENT.join('\r\n')}\r\n\r\n`);
  await expect(rows(page).filter({ hasText: 'stores your equipment' })).toHaveCount(1);
  m.quit();
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^disconnected/);
}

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
    played: { hours: 1652 },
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
