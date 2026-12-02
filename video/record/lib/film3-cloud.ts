// Film 3's cloud (video/manuscript-3.md, stage 91), all on the e2e fakes
// (record/lib/community.ts; nothing reaches a real server):
//
//   - the captured community content, as film 2;
//   - the film's own fake account, logged in off camera through the start
//     page's Log in (a real login keeps its keys in IndexedDB, so the
//     account's space and sync come up as a user's would);
//   - the Comm talkers' shared looks (ADR 0173/0174): `/api/look/find`
//     answered for Eilwen, Hamlin and Thyra (invented names), so Comm draws
//     their tokens as it would any shared look;
//   - four invented characters (Durgin, Linnadhel, Tobold, Grubnak) put in
//     the account's `characters` store beside Gittan's own record, which the
//     client collects from the played run (ADR 0180).
import type { Page } from '@playwright/test';
import { startMenu } from '../../../scripts/lib/mume-feed.ts';
import { type CommunityFakes, communityServer, serveCommunity } from './community.ts';

/** The film's own account (fakes only). */
export const FILM3_ACCOUNT = { name: 'demo', password: 'starlight-over-bree' } as const;

/** The talkers' looks (invented names; library tokens from public/tokens/tokens.json). */
export const TALKER_LOOKS: Record<string, { race: string; subrace: null; sex: 'male' | 'female'; token: string }> = {
  eilwen: { race: 'elf', subrace: null, sex: 'female', token: 'elf-f-sindar' },
  hamlin: { race: 'hobbit', subrace: null, sex: 'male', token: 'hobbit-m-adventurer' },
  thyra: { race: 'dwarf', subrace: null, sex: 'female', token: 'dwarf-f-warrior' },
};

const H = 3_600_000;
const D = 24 * H;

type St = { str: number; int: number; wis: number; dex: number; con: number; wil: number; per: number };
const st = (str: number, int: number, wis: number, dex: number, con: number, wil: number, per: number): St => ({ str, int, wis, dex, con, wil, per });

interface Rec {
  name: string;
  /** ms before now: last seen. */
  ago: number;
  snap: Record<string, unknown>;
  room: [string, string];
  rent: { room: string; area: string; perDay: [number, number, number]; lasts: string };
  notes: string;
  timeline: [number, string, string][];
}

/**
 * The five characters on the Characters page (owner round 1, item 13):
 * Gittan with her real values (her runs of 2026-11-29: `info`, `info %b`,
 * `info %B`, `rent`), the four others invented, every field filled.
 */
const RECORDS: Rec[] = [
  {
    name: 'Gittan',
    ago: 2 * 60_000,
    snap: {
      fullname: 'Gittan Underfoot, Archmage of Dwalin', race: 'Hobbit', subrace: 'Fallohide', subclass: 'Heroine', sex: 'female', level: 45,
      age: { years: 56, months: 8, days: 2 },
      stats: { base: st(10, 17, 18, 11, 10, 12, 17), rerolled: st(10, 17, 18, 11, 10, 12, 17), current: st(10, 17, 19, 11, 14, 13, 16) },
      xp: 28411703, tp: 138311, toNext: { xp: 138297, tp: 0 },
      height: 'three feet one', weight: 'four stone and thirteen pounds',
      alignment: 'must have been sent to Arda to free it from the sorrows that weigh upon it',
      citizen: ['Bree', 'Fornost', 'the Grey Havens', 'Rivendell', 'the Shire'],
      purse: { gold: 41, silver: 12, copper: 54 }, warFame: { words: 'spread throughout Arda', wp: 12 },
      played: { hours: 450, text: '18 days and 18 hours' },
    },
    room: ['The Prancing Pony', 'Bree'],
    rent: { room: 'The Crown of Arnor Inn', area: 'Fornost', perDay: [7, 14, 0], lasts: 'thirty days' },
    notes: 'Wolf furs for Barliman.\nRent in Fornost lasts thirty days: top up the purse.',
    timeline: [
      [2 * 60_000, 'rent', 'Rented at The Crown of Arnor Inn, Fornost'],
      [3 * D, 'fame', 'War fame: spread throughout Arda (12 wp)'],
      [9 * D, 'level', 'Reached level 45'],
      [21 * D, 'trained', 'Constitution trained up to 14'],
      [40 * D, 'citizen', 'Welcome in Rivendell'],
      [60 * D, 'first', 'First seen by MUME Cockpit, level 41'],
    ],
  },
  {
    name: 'Durgin', ago: 2 * D,
    snap: { fullname: 'Durgin Stonehand, Axeman of Erebor', race: 'Dwarf', subrace: 'Longbeard', subclass: 'Warrior', sex: 'male', level: 52, age: { years: 143, months: 2, days: 11 }, stats: { base: st(17, 9, 10, 13, 18, 14, 9), rerolled: st(18, 9, 10, 13, 18, 13, 9), current: st(19, 10, 10, 14, 19, 14, 10) }, xp: 41200450, tp: 166020, toNext: { xp: 1830000, tp: 4200 }, height: 'four feet five', weight: 'ten stone and two pounds', alignment: 'good', citizen: ['Erebor', 'Dale'], purse: { gold: 188, silver: 3, copper: 40 }, warFame: { words: 'known in the Misty Mountains', wp: 31 }, played: { hours: 987, text: '41 days and 3 hours' } },
    room: ['The Inn of the Seven Fathers', 'Ered Luin'], rent: { room: 'The Inn of the Seven Fathers', area: 'Ered Luin', perDay: [5, 2, 30], lasts: 'two months' },
    notes: 'Sharpen the axe before Moria.', timeline: [[2 * D, 'rent', 'Rented at The Inn of the Seven Fathers, Ered Luin'], [12 * D, 'level', 'Reached level 52'], [70 * D, 'first', 'First seen by MUME Cockpit, level 48']],
  },
  {
    name: 'Linnadhel', ago: 5 * H,
    snap: { fullname: 'Linnadhel of Lindon, Ranger of the North', race: 'Elf', subrace: 'Sindar', subclass: 'Ranger', sex: 'female', level: 38, age: { years: 412, months: 6, days: 20 }, stats: { base: st(12, 15, 14, 17, 12, 13, 18), rerolled: st(12, 15, 14, 17, 12, 13, 18), current: st(13, 15, 14, 18, 12, 14, 18) }, xp: 17950220, tp: 98400, toNext: { xp: 940000, tp: 0 }, height: 'six feet two', weight: 'nine stone and four pounds', alignment: 'good', citizen: ['the Grey Havens', 'Rivendell'], purse: { gold: 64, silver: 40, copper: 9 }, warFame: { words: 'heard of in Eriador', wp: 7 }, played: { hours: 463, text: '19 days and 7 hours' } },
    room: ['The Grey Havens Inn', 'Mithlond'], rent: { room: 'The Grey Havens Inn', area: 'Mithlond', perDay: [3, 18, 0], lasts: 'twenty days' },
    notes: 'Ask Eilwen about the wolves west of Bree.', timeline: [[5 * H, 'rent', 'Rented at The Grey Havens Inn, Mithlond'], [6 * D, 'level', 'Reached level 38'], [30 * D, 'first', 'First seen by MUME Cockpit, level 35']],
  },
  {
    name: 'Tobold', ago: 9 * D,
    snap: { fullname: 'Tobold Hornblower, Burglar of the Shire', race: 'Hobbit', subrace: 'Harfoot', subclass: 'Burglar', sex: 'male', level: 23, age: { years: 38, months: 1, days: 5 }, stats: { base: st(9, 13, 12, 18, 13, 11, 16), rerolled: st(9, 14, 12, 18, 13, 11, 15), current: st(9, 14, 12, 18, 13, 11, 15) }, xp: 2650310, tp: 31200, toNext: { xp: 214000, tp: 0 }, height: 'three feet four', weight: 'five stone and one pound', alignment: 'neutral', citizen: ['the Shire', 'Bree'], purse: { gold: 9, silver: 21, copper: 88 }, warFame: { words: 'unknown', wp: 0 }, played: { hours: 155, text: '6 days and 11 hours' } },
    room: ['The Green Dragon', 'Bywater'], rent: { room: 'The Green Dragon', area: 'Bywater', perDay: [1, 6, 50], lasts: 'eight days' },
    notes: 'Pipe-weed for Hamlin.', timeline: [[9 * D, 'rent', 'Rented at The Green Dragon, Bywater'], [10 * D, 'level', 'Reached level 23'], [25 * D, 'first', 'First seen by MUME Cockpit, level 19']],
  },
  {
    name: 'Grubnak', ago: 3 * D,
    snap: { fullname: 'Grubnak the Grim, Crusher of Bones', race: 'Troll', subrace: 'Olog-hai', subclass: 'Brute', sex: 'female', level: 61, age: { years: 88, months: 9, days: 14 }, stats: { base: st(20, 7, 8, 11, 19, 15, 8), rerolled: st(20, 7, 8, 11, 19, 15, 8), current: st(21, 7, 8, 12, 20, 16, 8) }, xp: 96400110, tp: 402300, toNext: { xp: 3920000, tp: 12000 }, height: 'nine feet seven', weight: 'thirty stone and six pounds', alignment: 'evil', citizen: ['the Trollshaws'], purse: { gold: 320, silver: 0, copper: 15 }, warFame: { words: 'feared in Arda', wp: 58 }, played: { hours: 1412, text: '58 days and 20 hours' } },
    room: ['The Troll Caves', 'the Trollshaws'], rent: { room: 'a camp', area: 'the Trollshaws', perDay: [0, 0, 0], lasts: 'ever' },
    notes: '', timeline: [[3 * D, 'rent', 'Camped in the Trollshaws'], [20 * D, 'level', 'Reached level 61'], [90 * D, 'first', 'First seen by MUME Cockpit, level 57']],
  },
];

function records(now: number, names?: string[]) {
  return RECORDS.filter((r) => !names || names.includes(r.name)).map((r) => ({
    name: r.name,
    snap: {
      ...r.snap,
      at: now - r.ago,
      played: { ...(r.snap.played as object), at: now - r.ago },
      room: { name: r.room[0], area: r.room[1], at: now - r.ago },
      rent: { room: r.rent.room, area: r.rent.area, perDay: { gold: r.rent.perDay[0], silver: r.rent.perDay[1], copper: r.rent.perDay[2] }, lasts: r.rent.lasts, ...(r.rent.room === 'a camp' ? { camp: true } : {}), at: now - r.ago },
    },
    notes: { text: r.notes, at: r.notes ? now - r.ago : 0 },
    timeline: r.timeline.map(([ago, kind, text], i) => ({ key: `${kind}:${i}`, at: now - ago, kind, text })),
  }));
}

/** The fakes with the film's account (one per scene). */
export function film3Server(): Promise<CommunityFakes> {
  return communityServer({ account: { name: FILM3_ACCOUNT.name, password: FILM3_ACCOUNT.password }, flags: { looks: true } as never });
}

/** The fakes and the talkers' looks on `page` (before it opens anything). */
export async function serveFilm3(page: Page, c: CommunityFakes): Promise<void> {
  await serveCommunity(page, c);
  await page.route('**/api/look/find', async (r) => {
    const names = ((r.request().postDataJSON() as { names?: string[] } | null)?.names ?? []) as string[];
    const looks = Object.fromEntries(names.filter((n) => TALKER_LOOKS[n.toLowerCase()]).map((n) => [n, TALKER_LOOKS[n.toLowerCase()]]));
    await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ looks }) });
  });
  await page.route(/\/api\/u\/look(\/image)?$/, (r) => r.fulfill({ status: 204 }));
  // (owner round 6) the start page's corner reads "MUME Cockpit", as the film names the client throughout
  await page.addInitScript(() => {
    const fix = (): void => {
      for (const el of document.querySelectorAll('.wc-alm-v')) if (el.textContent?.includes('WebCockpit')) el.textContent = el.textContent.replace('WebCockpit', 'MUME Cockpit');
    };
    new MutationObserver(fix).observe(document, { subtree: true, childList: true, characterData: true });
  });
  // the looks already in the directory's cache (owner round 1, item 10): a tell's token is there from
  // its first frame, never a message icon that the portrait replaces
  await page.addInitScript((looks) => {
    try {
      const at = Date.now() - 60_000;
      const names = Object.fromEntries(Object.entries(looks).map(([k, look]) => [k, { at, look }]));
      localStorage.setItem('wc.lookDir', JSON.stringify({ v: 1, names }));
    } catch {
      // no storage: the directory asks as usual
    }
  }, TALKER_LOOKS);
}

/** Off camera, on the start page: Log in with the film's account; the page reloads into its space. */
export async function logInFilm3(page: Page): Promise<void> {
  const owner = page.locator('.wc-start .wc-sm-item[data-key="owner"]').first();
  await owner.waitFor({ timeout: 20_000 });
  await owner.click();
  const frame = page.locator('.wc-start .wc-frame:not([hidden])');
  await frame.locator('[data-page="login"]').waitFor();
  await frame.locator('[data-field="name"] input').fill(FILM3_ACCOUNT.name);
  await frame.locator('[data-field="password"] input').fill(FILM3_ACCOUNT.password);
  await frame.locator('[data-field="password"] input').press('Enter');
  await page.waitForFunction((n) => new RegExp(`${n}.*synced`, 'i').test(document.querySelector('.wc-start .wc-sm-item[data-key="owner"]')?.textContent ?? ''), FILM3_ACCOUNT.name, { timeout: 30_000 });
  await startMenu(page);
}

/** Characters into the account's `characters` store (the page reads it as it opens): all five, or those named. */
export async function seedCharacters(page: Page, names?: string[]): Promise<void> {
  const now = await page.evaluate(() => Date.now());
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
    { db: `webcockpit-u-${FILM3_ACCOUNT.name}`, recs: records(now, names) },
  );
}
