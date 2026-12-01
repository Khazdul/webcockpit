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

/** The four invented characters (ADR 0180 records), levels around Gittan's 45. */
function invented(now: number) {
  const c = (name: string, ago: number, snap: Record<string, unknown>, room: string, area: string, notes: string) => ({
    name,
    snap: { ...snap, at: now - ago, room: { name: room, area, at: now - ago }, played: { text: snap.playedText, at: now - ago } },
    notes: { text: notes, at: notes ? now - ago : 0 },
    timeline: [
      { key: 'rent:0', at: now - ago, kind: 'rent', text: `Rented at ${room}, ${area}` },
      { key: 'level:1', at: now - ago - 3 * D, kind: 'level', text: `Reached level ${snap.level}` },
    ],
  });
  return [
    c('Durgin', 2 * D, { fullname: 'Durgin Stonehand', race: 'Dwarf', subrace: 'Longbeard', subclass: 'Warrior', sex: 'male', level: 52, playedText: '41 days, 3 hours' }, 'the Inn of the Seven Fathers', 'Ered Luin', 'Sharpen the axe before Moria.'),
    c('Linnadhel', 5 * H, { fullname: 'Linnadhel of Lindon', race: 'Elf', subrace: 'Sindar', subclass: 'Ranger', sex: 'female', level: 38, playedText: '19 days, 7 hours' }, 'the Grey Havens Inn', 'Mithlond', ''),
    c('Tobold', 9 * D, { fullname: 'Tobold Hornblower', race: 'Hobbit', subrace: 'Harfoot', subclass: 'Burglar', sex: 'male', level: 23, playedText: '6 days, 11 hours' }, 'the Green Dragon', 'Bywater', 'Pipe-weed for Hamlin.'),
    c('Grubnak', 3 * D, { fullname: 'Grubnak the Grim', race: 'Troll', subrace: 'Olog-hai', subclass: 'Brute', sex: 'female', level: 61, playedText: '58 days, 20 hours' }, 'the Troll Caves', 'the Trollshaws', ''),
  ];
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

/** The four invented characters into the account's `characters` store (a reload shows them). */
export async function seedInvented(page: Page): Promise<void> {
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
    { db: `webcockpit-u-${FILM3_ACCOUNT.name}`, recs: invented(now) },
  );
}
