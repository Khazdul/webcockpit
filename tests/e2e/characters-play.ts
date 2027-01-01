// Rasta's log of 2026-11-29 16:57 played through the login mock (stage 84,
// ADR 0180): his GMCP, the login poll answered with his %B, %b and %G, his
// rent at the Orc Sleeping Warrens, and MUME closing the connection. Used by
// characters-record.spec.ts and characters-pages.spec.ts.

import { type Browser, type Page, expect } from '@playwright/test';
import { SEED_CHARACTERS } from '../fixtures/characters-seed';
import { ANSWER_FIELDS, ANSWER_VITALS, GA, XML_PROMPT, answerPulse, pollNonce, wire } from '../fixtures/info-poll-answer';
import { NAME } from './account-pages';
import { type FakeAccountServer, fakeAccountApi } from './cloud-account-fake';
import { type LoginMock, loginMock } from './mume-login-mock';
import { spaceDbOf } from './sync-pages';
import { stubTurnstile } from './turnstile-stub';

export const DB = spaceDbOf(NAME);
const PROMPT = XML_PROMPT + GA;
export const field = (page: Page) => page.locator('.wc-input-slot .wc-input-field');
export const rows = (page: Page) => page.locator('.wc-rows .wc-row');
const gmcp = (pkg: string, data: unknown): number[] => [255, 250, 201, ...wire(`${pkg} ${JSON.stringify(data)}`), 255, 240];
const play = (m: LoginMock, ...parts: (string | number[])[]): void =>
  void m.server().send(Buffer.from(parts.flatMap((p) => (typeof p === 'string' ? wire(p) : p))));
const polls = (m: LoginMock): string[] => (m.sent.at(-1) ?? []).filter((l) => pollNonce(l) !== null);

// Rasta's GMCP and lines from the log.
const STATUS_VARS = { fullname: 'Rasta Fari', level: 74, name: 'Rasta', 'next-level-tp': 205300, 'next-level-xp': 85000000, race: 'Orc', subclass: 'Champion', subrace: 'Tarkhnarb Orc' };
const VITALS = { alertness: 'normal', mood: 'wimpy', 'spell-effort': 'normal', position: 'standing', light: 'o', xp: 82669258, tp: 405815, maxhp: 270, hp: 270, maxmana: 111, mana: 111, maxmp: 121, mp: 121, carrying: 'heavy' };
const ROOM = { area: 'Goblin-town', environment: 'cavern', exits: { d: { id: 16447611 }, n: { id: 11401093 } }, id: 15653542, name: 'Orc Sleeping Warrens' };
export const B = 'Str:14 Int:15 Wis:16 Dex:8 Con:10 Wil:16 Per:8';
export const G = 'Str:16 Int:16 Wis:16 Dex:11 Con:12 Wil:16 Per:8';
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

export async function device(browser: Browser, server: FakeAccountServer | null) {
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
export async function playRasta(page: Page, m: LoginMock, o: { rent?: boolean } = {}): Promise<void> {
  await page.bringToFront();
  await page.mouse.move(1, 1);
  // A second game in the same page keeps the first one's lines: count what is new.
  const count = (t: string) => rows(page).filter({ hasText: t }).count();
  const was = { prompt: await count('oO>'), burden: await count('Your burden is heavy.'), rent: await count('stores your equipment') };
  await page.locator('.wc-start .wc-sm-item[data-key="enter"]').click();
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^login/);
  await expect(field(page)).toBeFocused();
  await page.keyboard.type('rasta');
  await page.keyboard.press('Enter');
  await expect(field(page)).toHaveClass(/\bwc-masked\b/);
  await page.keyboard.type(m.password);
  await page.keyboard.press('Enter');
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^playing/);
  await expect(rows(page).filter({ hasText: 'oO>' })).toHaveCount(was.prompt + 1);
  play(m, gmcp('Room.Info', ROOM), gmcp('Char.Name', { fullname: 'Rasta Fari', name: 'Rasta' }), gmcp('Char.StatusVars', STATUS_VARS), gmcp('Char.Vitals', VITALS), `Your burden is heavy.\r\n\r\n${PROMPT}`);
  await expect(rows(page).filter({ hasText: 'Your burden is heavy.' })).toHaveCount(was.burden + 1);
  // The login poll, answered in its login form: %B, %b and %P after the vitals.
  await expect.poll(() => polls(m).length, { timeout: 15_000 }).toBe(1);
  const sent = polls(m)[0]!;
  expect(sent).toContain('%B | %b | %P | %f]');
  play(m, answerPulse(pollNonce(sent)!, { fields: FIELDS, vitals: [...ANSWER_VITALS, B, B, '1674'] }));
  await expect(page.locator('.wc-pane-character .wc-cc-vital[data-kind="hp"]')).toHaveAttribute('data-tip', 'Wimpy 120');
  if (o.rent === false) return;
  // The rent, then MUME closes the connection.
  play(m, `${RENT.join('\r\n')}\r\n\r\n`);
  await expect(rows(page).filter({ hasText: 'stores your equipment' })).toHaveCount(was.rent + 1);
  m.quit();
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^disconnected/);
}

/** The ten records of the mockups into the account's database (then a reload reads them). */
export async function seedCharacters(page: Page, now = Date.now()): Promise<void> {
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
