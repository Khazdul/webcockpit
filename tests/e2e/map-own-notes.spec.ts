// Stage 109 session 6b (ADR 0220): the player's own notes and pins on rooms: written in the box of a room,
// seen on the map, in the game's text and in the search. Against the login mock, which keeps every byte the
// page sends: nothing of a note does, and none is ever markup or a command, nor in a run.
//
// WC_NOTE_SHOTS=<folder>: the pictures for the owner are written there too.
import { deflateSync, inflateSync } from 'node:zlib';
import { type Browser, type Page, expect, test } from '@playwright/test';
import { readMm2 } from '../../src/map/mm2';
import { writeMm2 } from '../../src/map/mm2-write';
import { gridMap } from '../unit/map-grid';
import { LOOKS, VIEW, apart, box, canvas, card, content, field as search, inn, line, login, map, me, nearest, over, place, pressRoom, putNotes, resting, rows } from './map-play';
import type { LoginMock } from './mume-login-mock';
import { NAME, PASSWORD, btn, dialog, openAccount, openStart } from './account-pages';
import { FakeAccountServer, fakeAccountApi, seedAccount } from './cloud-account-fake';
import { account, getIdb, logIn } from './sync-pages';
import { stubTurnstile } from './turnstile-stub';

const SHOTS = process.env.WC_NOTE_SHOTS;
const note = (page: Page) => page.locator('.wc-rbox-field');
const mine = (page: Page) => page.locator('button.wc-rbox-note');
const pencil = (page: Page) => page.locator('.wc-rbox-act-note');
const pin = (page: Page) => page.locator('.wc-rbox-act-pin');
const said = (page: Page) => page.locator('.wc-rbox-said');
const game = (page: Page) => page.locator('.wc-game');
const stored = async (page: Page): Promise<Record<string, unknown>[]> => ((await getIdb(page, 'webcockpit', 'mapNotes'))[0] as { notes: Record<string, unknown>[] } | undefined)?.notes ?? [];
const texts = async (page: Page): Promise<unknown[]> => (await stored(page)).map((n) => n.text).sort();
const say = (m: LoginMock, text: string): void => m.server().send(Buffer.from(text));
const own = (page: Page) => expect(content(page));

/** The box of the player's room: in the middle, once the view has come home. */
async function here(page: Page): Promise<void> {
  const name = page.locator('.wc-rbox:not([data-going]) .wc-rbox-name');
  await expect(async () => {
    const c = (await canvas(page).boundingBox())!;
    await page.mouse.click(c.x + c.width / 2, c.y + c.height / 2);
    await expect(name).toHaveText(map.names[inn]!, { timeout: 700 });
  }).toPass({ timeout: 10_000 });
}

const errors: string[] = [];
test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
});
test.afterEach(() => expect(errors).toEqual([]));

test('written in the box, on the map, in the text and in the search; text and nothing else, and the game hears none of it', async ({ page }) => {
  test.setTimeout(120_000);
  const evil = '<img src=x onerror="window.hit=1">#say {x};quit';
  const m = await login(page);
  await place(page, 'float');
  await line(page).focus();
  const raw = m.raw.length;
  await here(page);
  await expect(line(page)).toBeFocused();
  await pencil(page).click();
  await expect(note(page)).toBeFocused();
  // Keys that are macros and commands elsewhere are letters here; a click on the map's own things leaves them.
  await page.keyboard.type(evil);
  await expect(note(page)).toHaveValue(evil);
  await expect(line(page)).toHaveValue('');
  await page.keyboard.press('Enter');
  await expect(line(page)).toBeFocused();
  await expect(mine(page)).toHaveText(evil);
  await pin(page).click();
  await page.locator('.wc-rbox-pick[aria-label="Danger"]').click();
  await page.locator('.is-ink').nth(4).click();
  await expect.poll(async () => (await stored(page))[0]).toMatchObject({ text: evil, pin: 'danger', color: 0xb68ae6 });
  await own(page).toHaveAttribute('data-map-own', '1/drawn');
  await page.keyboard.press('Escape');
  await expect(page.locator('.wc-rbox-pins')).toHaveCount(0);
  await expect(box(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(box(page)).toHaveCount(0);
  // In the text: after the exits, and the switch turns it off.
  // (An exits line takes the Room.Info of the last second, if one has none yet: the login's.)
  await page.waitForTimeout(1100);
  say(m, `${map.names[inn]}\r\nExits: north.\r\n`);
  me(m, inn);
  await expect(game(page).locator('.wc-own-text')).toHaveText(evil);
  // In the search: Notes alone lists it.
  await over(page);
  await page.keyboard.press('Control+f');
  await search(page).fill('note:');
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).locator('.wc-ms-sub')).toHaveText(evil);
  await expect(rows(page).locator('.wc-pin')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(card(page)).toBeHidden();
  // The switch takes the pin off the map, and puts it there again.
  const pins = async (on: boolean): Promise<string> => {
    await page.evaluate((pins) => window.__wc!.settings.update({ mapper: { pins } }), on);
    await own(page).toHaveAttribute('data-map-own', on ? '1/drawn' : '1/off');
    return resting(page);
  };
  const drawn = await resting(page);
  const bare = await pins(false);
  expect(bare === drawn).toBe(false);
  expect((await pins(true)) === bare).toBe(false);
  expect(await page.locator('.wc-cockpit img[src="x"]').count()).toBe(0);
  expect(await page.evaluate(() => (window as unknown as { hit?: number }).hit)).toBeUndefined();
  expect(m.raw.slice(raw).join('')).not.toMatch(/img|quit|say/);
});

test('#map note: the field has the keys at once; a text is written on the room where one is; remove takes it away', async ({ page }) => {
  const m = await login(page);
  await place(page, 'float');
  await line(page).focus();
  const raw = m.raw.length;
  const type = async (t: string): Promise<void> => {
    await page.keyboard.type(t);
    await page.keyboard.press('Enter');
  };
  await page.keyboard.type('#map note');
  await page.keyboard.press('Enter');
  // (Not waited for: what is typed on is the note's from the first letter.)
  await page.keyboard.type('owes me ale; two pints');
  await expect(note(page)).toHaveValue('owes me ale; two pints');
  await page.keyboard.press('Enter');
  await expect(line(page)).toBeFocused();
  await expect.poll(() => texts(page)).toEqual(['owes me ale; two pints']);
  await page.keyboard.press('Escape');
  await line(page).fill('');
  await type('#map note herb sage; and mint');
  await expect(game(page)).toContainText(`Noted on ${map.names[inn]}. It said: owes me ale; two pints`);
  await expect.poll(async () => (await stored(page))[0]).toMatchObject({ text: 'sage; and mint', pin: 'herb' });
  await line(page).fill('');
  await type('#map note remove');
  await expect(game(page)).toContainText(`Your note on ${map.names[inn]} is removed. It said: sage; and mint`);
  await expect.poll(() => texts(page)).toEqual([]);
  // In a rule or a script it does nothing: only the player's own hand writes.
  await page.evaluate(() => (window.__wc!.app as unknown as { script: { input(t: string): void } }).script.input('#showme {x};#map note by a script'));
  await page.waitForTimeout(300);
  expect(await texts(page)).toEqual([]);
  expect(m.raw.slice(raw).join('')).not.toMatch(/ale|sage|pints/);
});

test('Esc closes what was opened last and loses nothing; whatever else closes the box saves', async ({ page }) => {
  test.setTimeout(90_000);
  await login(page);
  await place(page, 'float');
  await line(page).focus();
  await here(page);
  await pencil(page).click();
  await page.keyboard.type('half');
  await pin(page).click();
  await expect(note(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(note(page)).toHaveValue('half');
  await page.keyboard.press('Escape');
  await expect(said(page)).toContainText('Not saved: half');
  await expect(line(page)).toBeFocused();
  await page.locator('.wc-rbox-put').click();
  await page.keyboard.type(' a thought');
  // A press on the map beside the room: another box, and the words are the note.
  // (The open box lies to the right.)
  await pressRoom(page, true);
  await expect.poll(() => texts(page)).toEqual(['half a thought']);
  await expect(line(page)).toBeFocused();
  // The map is dragged away under it: the field stays, and the keys with it.
  await here(page).catch(() => {});
  if (!(await mine(page).count())) {
    await page.keyboard.press('Escape');
    await page.locator('.wc-map-home').click();
    await page.waitForTimeout(500);
    await here(page);
  }
  await mine(page).click();
  await page.keyboard.type('!');
  const c = (await canvas(page).boundingBox())!;
  await page.mouse.move(c.x + 30, c.y + c.height - 30);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(c.x + 30 + i * 60, c.y + c.height - 30 - i * 10);
  await page.mouse.up();
  await page.keyboard.type('!');
  await expect(note(page)).toBeFocused();
  await expect(line(page)).toHaveValue('');
  await page.keyboard.press('Enter');
  await expect.poll(() => texts(page)).toEqual(['half a thought!!']);
  await expect(line(page)).toBeFocused();
});

test('it is there after a reload and in a second tab at once; a note on a room the map lacks is told of', async ({ page, context }) => {
  test.setTimeout(120_000);
  await login(page);
  await putNotes(page, [
    { room: inn, text: 'mine' },
    { room: 0, text: 'elsewhere', key: { server: 0, hash: 1, name: 'No Such Room', x: 9e5, y: 0, z: 0 } },
    { room: inn, text: 'of a newer version', pin: 'constructor', at: 5000 },
  ]);
  const b = await context.newPage();
  await login(b);
  await place(b, 'float');
  await here(b);
  await expect(mine(b)).toHaveText(['of a newer version', 'mine']);
  await mine(b).nth(1).click();
  await b.keyboard.type(', changed');
  await b.keyboard.press('Enter');
  await b.keyboard.press('Escape');
  await over(b);
  await b.keyboard.press('Control+f');
  await search(b).fill('note:');
  await expect(rows(b)).toHaveCount(1);
  await expect(b.locator('.wc-ms-near')).toHaveText('1 note is on a room that this map does not have');
  const c = await context.newPage();
  await login(c);
  await place(c, 'float');
  await here(c);
  await expect(mine(c)).toHaveText(['mine, changed', 'of a newer version']);
  // Changed in one tab, seen in the open box of the other.
  await b.keyboard.press('Escape');
  await here(b);
  await mine(c).first().click();
  await c.keyboard.type('!');
  await c.keyboard.press('Enter');
  await expect(mine(b).first()).toHaveText('mine, changed!');
  // Nothing of what is not known here was lost.
  expect((await stored(b)).map((n) => n.pin).sort()).toEqual(['constructor', 'note', 'note']);
});

test('two tabs: what is being written in one is not lost when the other saves, on the same note or another', async ({ page, context }) => {
  test.setTimeout(120_000);
  await page.goto('/');
  await putNotes(page, [{ room: inn, text: 'first' }]);
  await login(page);
  const b = await context.newPage();
  await login(b);
  for (const p of [page, b]) {
    await place(p, 'float');
    await here(p);
    await expect(mine(p)).toHaveText('first');
  }
  await mine(page).click();
  await page.keyboard.type(', and mo');
  await note(page).evaluate((f: HTMLTextAreaElement) => f.setSelectionRange(5, 5));
  // The other tab changes the same note, and writes one on another room.
  await mine(b).click();
  await b.keyboard.press('Control+a');
  await b.keyboard.type('of the other tab');
  await b.keyboard.press('Enter');
  await b.keyboard.press('Escape');
  await pressRoom(b);
  await pencil(b).click();
  await b.keyboard.type('on another room');
  await b.keyboard.press('Enter');
  await expect(content(page)).toHaveAttribute('data-map-own', '2/drawn');
  // Its words, its caret and the keys are as they were.
  await expect(note(page)).toBeFocused();
  await expect(note(page)).toHaveValue('first, and mo');
  await page.keyboard.type(' (mine)');
  await page.keyboard.press('Enter');
  await expect.poll(() => texts(page)).toEqual(['first (mine), and mo', 'on another room']);
  // The other tab removes it while this one writes: the words are there all the same.
  await b.keyboard.press('Escape');
  await here(b);
  await expect(mine(b)).toHaveText('first (mine), and mo');
  await mine(page).click();
  await page.keyboard.type('!');
  await b.locator('.wc-rbox-act-pin').click();
  await b.locator('.wc-rbox-drop').click();
  await expect(content(page)).toHaveAttribute('data-map-own', '1/drawn');
  await expect(note(page)).toHaveValue('first (mine), and mo!');
  await page.keyboard.press('Enter');
  await expect.poll(() => texts(b)).toEqual(['first (mine), and mo!', 'on another room']);
});

test('another map file: the note waits while its room is not there, and finds it again', async ({ page }) => {
  test.setTimeout(90_000);
  await login(page);
  await place(page, 'float');
  await here(page);
  await pencil(page).click();
  await page.keyboard.type('still here');
  await page.keyboard.press('Enter');
  await expect.poll(() => texts(page)).toEqual(['still here']);
  await page.keyboard.press('Escape');
  await page.locator('.wc-mb[data-mb="settings"]').click();
  await page.locator('.wc-ck-tab[data-tab="mapper"]').click();
  const pop = page.locator('.wc-sp-settings');
  const small = await writeMm2(gridMap(7, 3), async (b) => new Uint8Array(deflateSync(b)));
  await pop.locator('.wc-sp-mapfile-input').setInputFiles({ name: 'small.mm2', mimeType: 'application/octet-stream', buffer: Buffer.from(small) });
  await own(page).toHaveAttribute('data-map-rooms', '21', { timeout: 15_000 });
  await page.keyboard.press('Escape');
  await expect(pop).toHaveCount(0);
  await over(page);
  await page.keyboard.press('Control+f');
  await search(page).fill('note:');
  await expect(page.locator('.wc-ms-none')).toHaveText('1 note is on a room that this map does not have');
  await page.keyboard.press('Escape');
  await page.locator('.wc-mb[data-mb="settings"]').click();
  await page.locator('.wc-ck-tab[data-tab="mapper"]').click();
  await pop.getByText('Use bundled map').click();
  await own(page).toHaveAttribute('data-map-rooms', '30091', { timeout: 20_000 });
  await page.keyboard.press('Escape');
  await over(page);
  await page.keyboard.press('Control+f');
  await search(page).fill('note:');
  await expect(rows(page).locator('.wc-ms-sub')).toHaveText('still here');
});

test('a run has none of it: not the saved run, its backup, its text file, its HTML replay or its link, nor the player that shows it', async ({ page }) => {
  test.setTimeout(120_000);
  const m = await login(page);
  await place(page, 'float');
  await putNotes(page, []);
  await line(page).focus();
  await page.keyboard.type('#map note star zyxgrub owes me ale');
  await page.keyboard.press('Enter');
  await expect.poll(() => texts(page)).toEqual(['zyxgrub owes me ale']);
  // (An exits line takes the Room.Info of the last second, if one has none yet: the login's.)
  await page.waitForTimeout(1100);
  say(m, `${map.names[inn]}\r\nExits: north.\r\n`);
  me(m, inn);
  // (A run begins with the first of these: without one it is not kept.)
  m.gmcp('Char.Vitals', { hp: 100, maxhp: 100, mana: 50, maxmana: 50, mp: 90, maxmp: 90, xp: 1000, tp: 10 });
  await expect(game(page).locator('.wc-own-text')).toHaveText('zyxgrub owes me ale');
  for (let i = 0; i < 4; i++) {
    say(m, `The clock strikes ${i}.\r\n`);
    await page.waitForTimeout(700);
  }
  m.quit();
  await expect(page.locator('.wc-app')).not.toHaveAttribute('data-status', /^playing/);
  // All that a run becomes, made by what the pages make it with: the backup (and so the account's copy), the
  // text file, the HTML replay and a share link's payload, the last two with their piece of the map.
  const made = () =>
    page.evaluate(async () => {
      const at = (p: string): Promise<Record<string, any>> => import(/* @vite-ignore */ p);
      const w = window.__wc!;
      const [text, html, codec, link, play] = await Promise.all([at('/src/share/text.ts'), at('/src/replay/export.ts'), at('/src/replay/codec.ts'), at('/src/share/link-payload.ts'), at('/src/share/payload.ts')]);
      const lib = await w.runs();
      const backup = await new Response((await lib.backup()).stream().pipeThrough(new DecompressionStream('gzip'))).text();
      const s = (await lib.listSessions(Date.now() * 1000))[0]!;
      const ids = s.runs.map((r) => r.runId);
      const [chain, events, doc] = await Promise.all([lib.chainLog(ids), lib.events(ids), lib.exportDoc(s.id)]);
      const settings = w.settings.get();
      const map = await w.shell.maps.source();
      const page_ = await (await html.buildReplayHtml(play.buildReplayPayload(chain, events, doc, settings), { map })).text();
      const inPage = new DOMParser().parseFromString(page_, 'text/html').getElementById(codec.PAYLOAD_ELEMENT_ID)!.textContent!.trim();
      const shared = await link.prepareLinkPayload(chain, events, doc, settings, map);
      return { backup, text: text.buildTextExport(chain, doc) as string, page: page_, replay: JSON.stringify(await codec.decodePayload(inPage)), link: shared.json as string };
    });
  await expect.poll(async () => (await made().catch((e: Error) => ({ link: e.message }))).link, { timeout: 30_000 }).toContain('The clock strikes 3');
  const all = await made();
  for (const [kind, t] of Object.entries(all)) {
    if (kind !== 'page') expect(t, kind).toContain('The clock strikes 3');
    // (The page has the client's own code, and so the words before a note.)
    expect((kind === 'page' ? /zyxgrub|owes me/ : /zyxgrub|My note|owes me/).test(t), kind).toBe(false);
  }
  // The piece of the map in them is the file's alone: it is packed, so it is read.
  for (const kind of ['replay', 'link'] as const) {
    const { map: piece } = JSON.parse(all[kind]) as { map?: Record<string, unknown> };
    const packed = Object.values(piece!).find((v): v is string => typeof v === 'string' && v.length > 200)!;
    const m2 = await readMm2(new Uint8Array(Buffer.from(packed.replace(/^data:[^,]*,/, ''), 'base64')), async (z) => new Uint8Array(inflateSync(z)));
    expect(m2.names).toContain(map.names[inn]);
    expect([...m2.notes, ...m2.names, ...m2.descs, ...m2.contents].join('\n')).not.toMatch(/zyxgrub/);
  }
  // The player on the same device, whose notes they are: none either.
  await page.goto('/');
  await expect(page.locator('.wc-start .wc-sm-item').first()).toBeVisible({ timeout: 20_000 });
  expect(await page.evaluate(() => window.__wc!.openPlayer())).toBe(true);
  const player = page.locator('.wc-player');
  await expect(player.locator('.wc-pane-map .wc-pane-content')).toHaveAttribute('data-map-room', String(inn), { timeout: 30_000 });
  await expect(player.locator('.wc-pane-map .wc-pane-content')).not.toHaveAttribute('data-map-own', /./);
  const c = (await player.locator('.wc-map-canvas').boundingBox())!;
  await page.mouse.click(c.x + c.width / 2, c.y + c.height / 2);
  await expect(page.locator('.wc-rbox-name')).toHaveText(map.names[inn]!);
  await expect(page.locator('.wc-rbox-act-note, button.wc-rbox-note')).toHaveCount(0);
  await expect(player).not.toContainText('zyxgrub');
});

test('a browser that stores nothing: said in the box, and there as long as the page', async ({ page }) => {
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...a: Parameters<typeof put>) {
      if (this.name === 'mapNotes') throw new DOMException('full', 'QuotaExceededError');
      return put.apply(this, a);
    };
  });
  await login(page);
  await place(page, 'float');
  await here(page);
  await pencil(page).click();
  await page.keyboard.type('x');
  await page.keyboard.press('Enter');
  await expect(said(page)).toHaveText(/did not store it/);
  await expect(mine(page)).toHaveText('x');
});

test('at the limit: 1000 notes, told in the box; 300 letters', async ({ page }) => {
  await page.goto('/');
  await putNotes(page, Array.from({ length: 1000 }, (_, i) => ({ room: i + 1, text: `n${i}` })));
  await login(page);
  await own(page).toHaveAttribute('data-map-own', '1000/drawn');
  await place(page, 'float');
  await here(page);
  await pencil(page).click();
  await expect(said(page)).toContainText('You have 1000 notes');
  await expect(line(page)).toBeFocused();
  await putNotes(page, []);
});

/** The box lies on nothing that is there to be pressed or read on the map, nor on the player's own figure, and its foot is on the screen. */
async function clear(page: Page, when: string): Promise<void> {
  await apart(page, when);
  const bad = () =>
    page.evaluate(() => {
      const b = document.querySelector('.wc-rbox:not([data-going])')!.getBoundingClientRect();
      const c = document.querySelector('.wc-pane-map .wc-map-canvas')!.getBoundingClientRect();
      const on = (r: { left: number; right: number; top: number; bottom: number }): boolean => r.left < b.right - 0.5 && r.right > b.left + 0.5 && r.top < b.bottom - 0.5 && r.bottom > b.top + 0.5;
      const out = [...document.querySelectorAll('.wc-mate, .wc-mate-sign, .wc-map-home, .wc-mw')].filter((e) => getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().width > 0 && on(e.getBoundingClientRect())).map((e) => e.className);
      const [x, y] = [c.left + c.width / 2, c.top + c.height / 2];
      if (on({ left: x - 3, right: x + 3, top: y - 3, bottom: y + 3 })) out.push('the player');
      if (b.left < 0 || b.top < 0 || b.right > innerWidth || b.bottom > innerHeight) out.push('outside');
      return out;
    });
  await expect.poll(bad, { message: when, timeout: 5000 }).toEqual([]);
}

test('it keeps off all else on the map, in each place of the pane and both themes', async ({ page }) => {
  test.setTimeout(180_000);
  const m = await login(page);
  m.gmcp('Group.Set', [{ id: 1, type: 'you', name: 'Gibur' }, { id: 2, type: 'ally', name: 'Borin', mapid: map.serverId[nearest(inn, 40, 6)] }]);
  for (const [name, w, h, where] of [['float', 64, 26, 'float'], ['bare', 64, 26, 'bare'], ['narrow', 26, 20, 'float'], ['docked', 40, 12, 'docked']] as const) {
    await place(page, where, { w, h });
    for (const look of ['dark', 'light'] as const) {
      await page.evaluate((l) => window.__wc!.settings.update({ appearance: l } as never), LOOKS[look]);
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
      await here(page);
      // (The glass is there only while the pointer is over the map.)
      await pencil(page).hover();
      await clear(page, `${name} ${look}, the box`);
      await pencil(page).click();
      await page.keyboard.type('A long note, of more than one line, so that the box has to grow and find itself a place anew beside its room');
      await clear(page, `${name} ${look}, writing`);
      await pin(page).click();
      await clear(page, `${name} ${look}, the pins`);
      await expect(note(page)).toBeInViewport({ ratio: 1 });
      await expect(pin(page)).toBeInViewport({ ratio: 1 });
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
      await page.locator('.wc-rbox-do', { hasText: 'Drop' }).click();
      await page.keyboard.press('Escape');
    }
  }
  expect(await texts(page)).toEqual([]);
});

// ------------------------------------------------------------- pictures

test('pictures', async ({ browser, browserName }: { browser: Browser; browserName: string }) => {
  test.skip(!SHOTS || browserName !== 'chromium', 'only for the owner (WC_NOTE_SHOTS)');
  test.setTimeout(300_000);
  for (const look of ['dark', 'light'] as const) {
    const ctx = await browser.newContext({ deviceScaleFactor: 2, viewport: VIEW });
    const page = await ctx.newPage();
    const shot = async (name: string): Promise<void> => {
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${SHOTS}/${name}-${look}.png` });
    };
    await page.goto('/');
    const [a, b, c, d, e] = [[4, 3], [-5, 2], [6, -4], [-3, -5], [9, 1]].map(([x, y]) => nearest(inn, x!, y!));
    await putNotes(page, [
      { room: inn, text: 'Butterbur buys wargfur. Ask him about the key to the back door.', pin: 'person', color: 0x57a6e8 },
      { room: a!, text: 'Sage, most mornings', pin: 'herb', color: 0x7fbf5a },
      { room: b!, text: '', pin: 'star' },
      { room: c!, text: 'Trolls at night', pin: 'danger', color: 0xe4572e },
      { room: d!, text: 'Our chest', pin: 'chest' },
      { room: e!, text: 'Meet here', pin: 'flag', color: 0xefe6d2 },
    ]);
    const m = await login(page);
    await page.evaluate((l) => window.__wc!.settings.update({ appearance: l } as never), LOOKS[look]);
    await place(page, 'float', { w: 80, h: 34 });
    say(m, `${map.names[inn]}\r\n${map.descs[inn]!.replace(/\n/g, '\r\n')}\r\nExits: north, south.\r\n`);
    me(m, inn);
    await shot('map-with-pins');
    await here(page);
    await shot('box-with-note');
    await mine(page).click();
    await page.keyboard.type(' He is in after dark.');
    await shot('writing');
    await pin(page).click();
    await shot('writing-with-pins');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await shot('not-saved');
    await page.locator('.wc-rbox-do', { hasText: 'Drop' }).click();
    await page.keyboard.press('Escape');
    await over(page);
    await page.keyboard.press('Control+f');
    await search(page).fill('note:');
    await expect(rows(page)).toHaveCount(6);
    await shot('search-notes');
    await search(page).fill('trolls');
    await expect(rows(page).first()).toBeVisible();
    await shot('search-word');
    await page.keyboard.press('Escape');
    await expect(card(page)).toBeHidden();
    await place(page, 'docked', { h: 12 });
    // (Without the Group pane the game's text is seen: the note after the exits.)
    await page.evaluate(() => window.__wc!.settings.update({ panes: { group: { on: false } } } as never));
    await shot('docked');
    await here(page);
    await shot('docked-box');
    await pencil(page).click();
    await pin(page).click();
    await shot('docked-writing');
    await ctx.close();
  }
});

test('pictures: the login page and Log out', async ({ browser, browserName }: { browser: Browser; browserName: string }) => {
  test.skip(!SHOTS || browserName !== 'chromium', 'only for the owner (WC_NOTE_SHOTS)');
  test.setTimeout(120_000);
  const server = new FakeAccountServer();
  server.flags = { accounts: true, sync: true };
  await seedAccount(server, NAME, PASSWORD);
  const ctx = await browser.newContext({ deviceScaleFactor: 2, viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await fakeAccountApi(page, { server });
  await stubTurnstile(page, { auto: true });
  const shot = async (name: string): Promise<void> => {
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${SHOTS}/${name}.png` });
  };
  await openStart(page);
  await putNotes(page, [{ room: inn, text: 'mine' }]);
  await openAccount(page);
  await expect(page.locator('.wc-ac-notes')).toBeVisible();
  await shot('dialog-login');
  await logIn(page);
  await account(page);
  await btn(page, 'LOGOUT').click();
  await expect(dialog(page, 'ac-logout').locator('[data-logout="all"]')).toBeVisible({ timeout: 15_000 });
  await shot('dialog-logout');
  await ctx.close();
});
