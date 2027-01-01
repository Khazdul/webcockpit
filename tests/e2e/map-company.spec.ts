// Stage 109 session 4 (ADR 0218 addendum): who in the group is outside the
// map's picture has a plate at its edge; a press takes the map there and it
// goes with them, as a press on their name in the Group pane does. Against
// the login mock, which tells of a group spread over the real map as MUME
// does (native/notes/lab/company.md: the shapes and times of recorded runs).
//
// WC_FOLLOW_SHOTS=<folder>: the pictures for the owner are written there too.
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { type Page, expect, test } from '@playwright/test';
import { formatGmcpRecord, formatInbound } from '../../src/capture/format';
import type { MapData } from '../../src/map/model';
import { readMm2 } from '../../src/map/mm2';
import { type LoginMock, loginMock } from './mume-login-mock';

const SHOTS = process.env.WC_FOLLOW_SHOTS;
const T0 = Date.UTC(2026, 11, 26, 12) * 1000;
const VIEW = { width: 1400, height: 820 };
let map: MapData;
let inn = 0;
test.beforeAll(async () => {
  map = await readMm2(new Uint8Array(readFileSync(new URL('../../public/map/arda.mm2', import.meta.url))), async (z) => new Uint8Array(inflateSync(z)));
  inn = map.names.indexOf('Sign of the Prancing Pony Inn');
});

const content = (page: Page) => page.locator('.wc-pane-map .wc-pane-content');
const canvas = (page: Page) => page.locator('.wc-pane-map .wc-map-canvas');
const plates = (page: Page) => page.locator('.wc-mate');
const plate = (page: Page, id: number) => page.locator(`.wc-mate[data-mate="${id}"]`);
const you = (page: Page) => plate(page, -1);
const sign = (page: Page) => page.locator('.wc-mate-sign:not([data-none])');
const says = (page: Page) => sign(page).locator('.wc-mate-name');
const home = (page: Page) => page.locator('.wc-map-home');
const line = (page: Page) => page.locator('.wc-input-slot .wc-input-field');
const box = (page: Page) => page.locator('.wc-rbox:not([data-going])');
const name = (page: Page, id: number) => page.locator(`.wc-pane-group .wc-gp-row[data-key="m${id}"] .wc-gp-go`);

/** Another room with a number of MUME's, the nearest to so many rooms east and north of `from`. */
function nearest(from: number, dx: number, dy: number): number {
  let [best, far] = [from, Infinity];
  for (let r = 0; r < map.roomCount; r++) {
    const d = Math.hypot(map.x[r]! - map.x[from]! - dx, map.y[r]! - map.y[from]! - dy) + 1000 * Math.abs(map.z[r]! - map.z[from]!);
    if (d < far && map.serverId[r] && r !== from) [best, far] = [r, d];
  }
  return best;
}

class World {
  at = 0;
  readonly mates = new Map<number, { name: string; room: number }>();
  constructor(readonly page: Page, readonly m: LoginMock) {}
  me(room: number, moved?: string): void {
    this.at = room;
    if (moved) this.m.gmcp('Event.Moved', { dir: moved });
    this.m.gmcp('Room.Info', { id: map.serverId[room], area: map.areas[room], name: map.names[room], desc: map.descs[room], exits: {} });
  }
  one(id: number): object {
    const q = this.mates.get(id)!;
    return { id, name: q.name, type: 'ally', label: 0, 'hp-string': 'hurt', 'mp-string': 'rested', 'mana-string': 'full', position: 'standing', ride: false, room: map.names[q.room], mapid: map.serverId[q.room] };
  }
  /** Name, rooms east, rooms north. */
  group(...all: (readonly [string, number, number])[]): void {
    this.mates.clear();
    all.forEach(([name, dx, dy], i) => this.mates.set(i + 2, { name, room: nearest(this.at, dx, dy) }));
    this.m.gmcp('Group.Set', [
      { id: 1, type: 'you', name: 'Rasta', position: 'standing', mapid: map.serverId[this.at] },
      ...[...this.mates.keys()].map((id) => this.one(id)),
      { id: 99, type: 'npc', name: 'a pony', label: 'MIN', hp: 90, maxhp: 100, position: 'standing', mapid: map.serverId[this.at] },
    ]);
  }
  goes(id: number, room: number): void {
    this.mates.get(id)!.room = room;
    this.m.gmcp('Group.Update', { id, room: map.names[room], mapid: map.serverId[room] });
  }
}

const errors: string[] = [];
test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
});
test.afterEach(() => expect(errors).toEqual([]));

async function login(page: Page, o: { url?: string; touch?: boolean; panes?: Record<string, unknown>; view?: { width: number; height: number } } = {}): Promise<World> {
  const m = await loginMock(page);
  await page.setViewportSize(o.view ?? VIEW);
  await page.goto(o.url ?? '/');
  await expect(page.locator('.wc-start .wc-sm-item.is-sel .wc-sm-label')).toHaveText('Enter MUME');
  await page.evaluate((panes) => window.__wc!.settings.update({ character: { fetchInfo: false }, panes: panes as never }), { map: { on: true }, group: { on: true }, ...o.panes });
  await page.keyboard.press('Enter');
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^login/);
  if (o.touch) await line(page).tap();
  await expect(line(page)).toBeFocused();
  await page.keyboard.type('rasta');
  await page.keyboard.press('Enter');
  await expect(line(page)).toHaveClass(/\bwc-masked\b/);
  await page.keyboard.type(m.password);
  await page.keyboard.press('Enter');
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^playing/);
  await expect(content(page)).toHaveAttribute('data-map-state', 'loaded', { timeout: 30_000 });
  const w = new World(page, m);
  w.me(inn);
  await expect(content(page)).toHaveAttribute('data-map-room', String(inn), { timeout: 15_000 });
  return w;
}
/** Where the map pane is; the others leave the docks it is put in. */
async function place(page: Page, where: 'float' | 'bare' | 'docked', o: { w?: number; h?: number } = {}): Promise<void> {
  await page.evaluate(
    ([where, w, h]) =>
      window.__wc!.settings.update((d) => {
        for (const k of ['left', 'right', 'top', 'bottom'] as const) {
          const D = d.layout.docks[k];
          D.tracks = D.tracks.flatMap((t) => {
            const items = t.items.filter((i) => 'parts' in i || (i.id !== 'map' && i.id !== 'group'));
            return items.length > 0 ? [{ ...t, items }] : [];
          });
        }
        d.layout.floating = d.layout.floating.filter((f) => f.id !== 'map' && f.id !== 'group');
        d.layout.floating.push({ id: 'group', x: 3, y: 3, w: 40, h: 26 });
        if (where === 'docked') d.layout.docks.right.tracks[0]!.items.unshift({ id: 'map', desired: h });
        else d.layout.floating.push({ id: 'map', x: 48, y: 3, w, h });
        d.panes.map.border = where !== 'bare';
      }),
    [where, o.w ?? 64, o.h ?? 26] as const,
  );
  // (Laid out: a place measured before that is of where the pane was.)
  const at = async (): Promise<string> => JSON.stringify(await canvas(page).boundingBox());
  for (let was = ''; was !== (was = await at()); ) await page.waitForTimeout(200);
}
const FOUR = [['Borin', 60, 8], ['Elanor', -50, 30], ['Halbarad', 12, -60], ['Bofur', -70, -6]] as const;
const TEN = [['Borin', 60, 8], ['Bofur', 62, 14], ['Bombur', 58, -9], ['Elanor', -50, 30], ['Halbarad', 12, -60], ['Gimli', -70, -6], ['Gloin', -66, -20], ['Thorin', 5, 55], ['Mirabelle', 20, 62], ['Celeborn', -30, -58]] as const;

async function drag(page: Page, dx: number, dy: number): Promise<void> {
  const c = (await canvas(page).boundingBox())!;
  const p = { x: c.x + c.width / 2, y: c.y + c.height / 2 };
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move(p.x + dx, p.y + dy, { steps: 5 });
  await page.mouse.up();
}

/** Everything that lies on the map is inside it, beside everything else, and takes its own press. */
async function apart(page: Page, when = ''): Promise<void> {
  // (Pushed aside, a plate slides; and without a graphics card the map's next picture is late.)
  await page.waitForTimeout(500);
  const bad = () => page.evaluate(() => {
    const on = (e: Element): boolean => getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none';
    const pane = document.querySelector<HTMLElement>('.wc-pane-map')!;
    const map = pane.querySelector('.wc-map-canvas')!.getBoundingClientRect();
    const all = [...document.querySelectorAll('.wc-mate, .wc-mate-sign, .wc-map-home, .wc-rbox:not([data-going]), .wc-pane-map > .wc-pane-close, .wc-pane-map > .wc-pane-btn, .wc-pane-map > .wc-pane-head, .wc-pane-map .wc-pane-title')].filter(on);
    const say = (e: Element): string => `${e.className} ${(e.textContent ?? '').slice(0, 20)}`;
    const out: string[] = [];
    all.forEach((e, i) => {
      const a = e.getBoundingClientRect();
      const mine = e.matches('.wc-mate, .wc-mate-sign');
      if (mine && (a.left < map.left || a.top < map.top || a.right > map.right || a.bottom > map.bottom)) out.push(`${say(e)} is not inside`);
      for (const f of all.slice(i + 1)) {
        if (!mine && !f.matches('.wc-mate, .wc-mate-sign')) continue;
        const b = f.getBoundingClientRect();
        if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) out.push(`${say(e)} meets ${say(f)}`);
      }
      if (!mine) return;
      for (const x of [a.left + 2, (a.left + a.right) / 2, a.right - 3]) {
        const hit = document.elementFromPoint(x, (a.top + a.bottom) / 2);
        if (!hit || !e.contains(hit)) out.push(`${say(e)} is under ${hit ? say(hit) : 'nothing'}`);
      }
    });
    return out;
  });
  await expect.poll(bad, { message: when, timeout: 5000 }).toEqual([]);
  await page.waitForTimeout(200);
  expect(await bad(), when).toEqual([]);
}

test('plates for those outside the picture; a press on one goes there and with them, on the name in the Group pane too; the game hears nothing', async ({ page }) => {
  test.setTimeout(120_000);
  const w = await login(page);
  await place(page, 'float');
  await expect(plates(page)).toHaveCount(0);
  await expect(page.locator('.wc-mates')).toHaveCount(0);
  await line(page).focus();
  const raw = w.m.raw.length;
  w.group(...FOUR);
  await expect(plates(page)).toHaveText(['Borin', 'Elanor', 'Halbarad', 'Bofur']);
  // (The pony, and oneself in the picture, have none.)
  await expect(you(page)).toHaveCount(0);
  await expect(name(page, 99)).toHaveCount(0);
  await page.keyboard.type('say hel');

  await plate(page, 2).click();
  await expect(says(page)).toHaveText('Following Borin');
  await expect(line(page)).toBeFocused();
  await page.keyboard.type('lo');
  await expect(line(page)).toHaveValue('say hello');
  await expect(plate(page, 2)).toHaveCount(0);
  await expect(you(page)).toHaveText('You');
  await expect(name(page, 2)).toHaveAttribute('aria-pressed', 'true');

  // They walk, and are far away at once; oneself walks: the map stays with them.
  for (let i = 1; i <= 6; i++) {
    w.goes(2, nearest(inn, 60 + 2 * i, 8));
    await page.waitForTimeout(150);
  }
  await expect(plate(page, 2)).toHaveCount(0, { timeout: 5000 });
  w.goes(2, nearest(inn, -200, 90));
  await expect(plate(page, 2)).toHaveCount(0, { timeout: 5000 });
  await expect(plate(page, 3)).toBeVisible();
  w.me(nearest(inn, 1, 0), 'east');
  await expect(content(page)).toHaveAttribute('data-map-room', String(nearest(inn, 1, 0)));
  await page.waitForTimeout(1000);
  await expect(says(page)).toHaveText('Following Borin');
  await expect(you(page)).toBeVisible();

  // The name again: home. Then by the name, the x, one's own plate and the round button.
  await name(page, 2).click();
  await expect(sign(page)).toHaveCount(0);
  await expect(you(page)).toHaveCount(0);
  await expect(home(page)).not.toHaveAttribute('data-on', '');
  const ends: (() => Promise<void>)[] = [() => sign(page).locator('.wc-mate-end').click(), () => you(page).click(), () => home(page).click()];
  for (const end of ends) {
    await name(page, 4).click();
    await expect(says(page)).toHaveText('Following Halbarad');
    await expect(you(page)).toBeVisible();
    await expect(home(page)).toHaveAttribute('data-on', '');
    await end();
    await expect(sign(page)).toHaveCount(0);
    await expect(you(page)).toHaveCount(0);
  }
  // From one to another. A drag ends it where it is, until one's next step.
  await name(page, 4).click();
  await expect(says(page)).toHaveText('Following Halbarad');
  await name(page, 5).click();
  await expect(says(page)).toHaveText('Following Bofur');
  await expect(plate(page, 5)).toHaveCount(0);
  await drag(page, 90, 40);
  await expect(sign(page)).toHaveCount(0);
  await expect(name(page, 5)).toHaveAttribute('aria-pressed', 'false');
  await page.waitForTimeout(600);
  await expect(you(page)).toBeVisible();
  w.me(inn, 'west');
  await expect(you(page)).toHaveCount(0);

  await expect(line(page)).toBeFocused();
  expect(w.m.raw.slice(raw)).toEqual([]);
  expect(w.m.sent.flat()).toEqual(['rasta', w.m.password]);
});

test('left, back under another id, somewhere unknown, the line cut', async ({ page }) => {
  test.setTimeout(150_000);
  const w = await login(page);
  await place(page, 'float');
  w.group(...FOUR);
  const follow = async (): Promise<void> => {
    await name(page, 2).click();
    await expect(says(page)).toHaveText('Following Borin');
  };
  await follow();
  // Gone and back within the time, with another id.
  const borin = w.mates.get(2)!;
  w.m.gmcp('Group.Remove', 2);
  await expect(says(page)).toHaveText('Borin has left your group');
  await page.waitForTimeout(1000);
  w.mates.set(12, borin);
  w.m.gmcp('Group.Add', w.one(12));
  await expect(says(page)).toHaveText('Following Borin');
  await expect(name(page, 12)).toHaveAttribute('aria-pressed', 'true');
  // A place the map does not know, and out again.
  w.m.gmcp('Group.Update', { id: 12, room: 'A Strange Place', mapid: 99999999 });
  await expect(says(page)).toHaveText('Borin is somewhere the map does not know');
  w.goes(12, nearest(inn, 70, 8));
  await expect(says(page)).toHaveText('Following Borin');
  // Unknown for 20 s: home.
  w.m.gmcp('Group.Update', { id: 12, room: 'A Strange Place', mapid: 99999999 });
  await expect(says(page)).toHaveText('Borin is somewhere the map does not know');
  await page.waitForTimeout(15_000);
  await expect(sign(page)).toHaveCount(1);
  await expect(sign(page)).toHaveCount(0, { timeout: 8000 });
  await expect(you(page)).toHaveCount(0);
  // Unknown, and one's own step after 5 s: home.
  w.goes(12, nearest(inn, 70, 8));
  await name(page, 12).click();
  await expect(says(page)).toHaveText('Following Borin');
  w.m.gmcp('Group.Update', { id: 12, room: 'A Strange Place', mapid: 99999999 });
  await expect(says(page)).toHaveText(/does not know/);
  await page.waitForTimeout(5500);
  w.me(nearest(inn, 1, 0), 'east');
  await expect(content(page)).toHaveAttribute('data-map-room', String(nearest(inn, 1, 0)));
  await expect(sign(page)).toHaveCount(0, { timeout: 2000 });
  // The group dissolved: said, then home after 5 s.
  w.goes(12, nearest(inn, 70, 8));
  await name(page, 12).click();
  await expect(says(page)).toHaveText('Following Borin');
  w.m.gmcp('Group.Set', []);
  await expect(says(page)).toHaveText('Borin has left your group');
  await expect(sign(page)).toHaveCount(0, { timeout: 8000 });
  await expect(page.locator('.wc-mates')).toHaveCount(0);
  // The line cut: home at once, and nobody is said to have left.
  w.group(...FOUR);
  await follow();
  const heard = page.evaluate(() => new Promise<string[]>((done) => {
    const at = document.querySelector('.wc-mate-says')!;
    const all: string[] = [];
    new MutationObserver(() => all.push(at.textContent!)).observe(at, { childList: true, characterData: true, subtree: true });
    setTimeout(() => done(all), 3000);
  }));
  w.m.lose();
  await expect(sign(page)).toHaveCount(0, { timeout: 3000 });
  expect((await heard).filter((t) => /left/.test(t))).toEqual([]);
});

test('the map off: names are text that says why; on again it goes on with the one it followed', async ({ page }) => {
  const w = await login(page);
  await place(page, 'float');
  w.group(...FOUR);
  await name(page, 2).click();
  await expect(says(page)).toHaveText('Following Borin');
  const on = (v: boolean) => page.evaluate((v) => window.__wc!.settings.update({ panes: { map: { on: v } } }), v);
  await on(false);
  await expect(name(page, 2)).toHaveCount(0);
  await page.locator('.wc-gp-row[data-key="m2"] .wc-gp-name').hover();
  await expect(page.locator('.wc-ptip')).toContainText('Turn on the Map pane');
  // The group changes while nobody looks.
  w.goes(2, nearest(inn, -80, 40));
  await on(true);
  await expect(says(page)).toHaveText('Following Borin');
  await expect(name(page, 2)).toHaveAttribute('aria-pressed', 'true');
  await expect(plate(page, 2)).toHaveCount(0);
  // The token still opens the look picker, and follows nobody else.
  await page.locator('.wc-gp-row[data-key="m3"] .wc-gp-tk').click();
  await expect(says(page)).toHaveText('Following Borin');
});

for (const [look, appearance] of Object.entries({ dark: { bg: '#000000', fg: '#d0d0d0' }, light: { bg: '#ffffff', fg: '#202020' } })) test(`nothing lies on anything else, ${look}: four and ten, floating, borderless, docked and small, with the box open and the buttons shown`, async ({ page }) => {
  test.setTimeout(240_000);
  const w = await login(page);
  const kinds = ([['float', {}], ['float', { w: 34, h: 13 }], ['bare', {}], ['docked', { h: 11 }], ['docked', { h: 18 }]] as const).slice(0, look === 'dark' ? 5 : 2);
  {
    await page.evaluate((a) => window.__wc!.settings.update({ appearance: a }), appearance);
    for (const [where, size] of kinds) {
      for (const all of [FOUR, TEN]) {
        w.group();
        await expect(plates(page)).toHaveCount(0);
        await place(page, where, size);
        w.group(...all);
        await expect.poll(() => plates(page).count(), { message: `${where} ${JSON.stringify(size)} ${all.length}` }).toBeGreaterThan(2);
        // (The pointer on the pane: its buttons are there.)
        const c = (await canvas(page).boundingBox())!;
        await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
        const when = `${where} ${JSON.stringify(size)} ${all.length}`;
        await apart(page, when);
        await name(page, 3).click();
        await expect(says(page)).toBeVisible();
        await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
        await page.waitForTimeout(900);
        await apart(page, `${when}, following`);
        await page.mouse.click(c.x + c.width / 2, c.y + c.height / 2);
        await expect(box(page), when).toBeVisible();
        await page.waitForTimeout(900);
        await apart(page, `${when}, box`);
        await expect(sign(page).or(page.locator('.wc-mate-sign[data-none]'))).toHaveCount(1);
        await page.keyboard.press('Escape');
        await name(page, 3).click();
        await expect(page.locator('.wc-mate-sign')).toHaveCount(0);
      }
    }
  }
});

test('ten: the shortest names that tell them apart, where the whole ones have no room', async ({ page }) => {
  const w = await login(page);
  await place(page, 'docked', { h: 11 });
  w.group(...TEN);
  await expect.poll(() => plates(page).count()).toBeGreaterThan(7);
  const texts = await plates(page).allTextContents();
  expect(new Set(texts).size).toBe(texts.length);
  for (const [id, short] of [[2, 'Bor'], [3, 'Bof'], [4, 'Bom']] as const) await expect(plate(page, id)).toHaveText(short);
});

test('a borderless Group pane: the first name is pressed through the grip that lies over it', async ({ page }) => {
  const w = await login(page);
  await place(page, 'bare');
  await page.evaluate(() => window.__wc!.settings.update({ panes: { group: { border: false } } }));
  w.group(...FOUR);
  await expect(name(page, 2)).toBeVisible();
  // (A redraw puts a new button in its place: none is there to be measured for a moment.)
  let r = { x: 0, y: 0, width: 0 };
  await expect(async () => {
    const b = await name(page, 2).boundingBox({ timeout: 500 });
    expect(b).not.toBeNull();
    r = b!;
  }).toPass({ timeout: 5000 });
  await page.mouse.click(r.x + r.width / 2, r.y + 5);
  await expect(says(page)).toHaveText('Following Borin');
  await expect(line(page)).toBeFocused();
});

test.describe('calm', () => {
  test('prefers-reduced-motion: there at once', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const w = await login(page);
    await place(page, 'float');
    w.group(...FOUR);
    await expect(plates(page)).toHaveCount(4);
    await page.evaluate(() => {
      (window as unknown as { leaps: number }).leaps = 0;
      new MutationObserver((all) => {
        for (const m of all) for (const n of m.addedNodes) if ((n as Element).classList?.contains('wc-map-leap')) (window as unknown as { leaps: number }).leaps++;
      }).observe(document.querySelector('.wc-pane-map')!, { childList: true, subtree: true });
    });
    await plate(page, 2).click();
    await expect(says(page)).toHaveText('Following Borin');
    await expect(plate(page, 2)).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { leaps: number }).leaps)).toBe(0);
  });
});

test.describe('touch', () => {
  test.use({ hasTouch: true });
  test('?tablet=desktop: a finger has 44 px, and a tap follows', async ({ page }) => {
    const w = await login(page, { url: '/?tablet=desktop', touch: true });
    await place(page, 'float');
    w.group(...FOUR);
    await expect(plates(page)).toHaveCount(4);
    if (await page.evaluate(() => document.documentElement.classList.contains('wc-touch'))) expect((await plate(page, 2).boundingBox())!.height).toBe(44);
    await plate(page, 2).tap();
    await expect(says(page)).toHaveText('Following Borin');
    await apart(page);
    await sign(page).locator('.wc-mate-end').tap();
    await expect(sign(page)).toHaveCount(0);
  });
});

test('a saved run in the player: the arrows as before, no plates and names that are text', async ({ page }) => {
  await page.setViewportSize(VIEW);
  await page.goto('/');
  await expect(page.locator('.wc-start .wc-sm-item').first()).toBeVisible({ timeout: 20_000 });
  await page.evaluate(() => window.__wc!.settings.update({ panes: { map: { on: true }, group: { on: true } } }));
  const text = Array.from({ length: 60 }, (_, i) =>
    [
      ...(i ? [] : [formatGmcpRecord(T0, 'Char.Name', JSON.stringify({ name: 'Company', fullname: 'Company the Mock' }))]),
      formatGmcpRecord(T0 + i * 1_000_000, 'Room.Info', JSON.stringify({ id: map.serverId[inn], name: map.names[inn], desc: map.descs[inn], exits: {} })),
      formatGmcpRecord(T0 + i * 1_000_000, 'Group.Set', JSON.stringify([{ id: 1, type: 'you' }, { id: 2, name: 'Borin', type: 'ally', label: 0, mapid: map.serverId[nearest(inn, 60, 8)], room: 'Dry Plain' }])),
      formatInbound(T0 + i * 1_000_000, map.names[inn]!),
    ].join('\n'),
  ).join('\n') + '\n';
  const opened = await page.evaluate((text) => {
    const w = window as unknown as { __wc: { shell: { openPlayerChain(c: unknown[], e: unknown[], i: { character: string }): Promise<{ ok: boolean }> } } };
    const meta = { runId: 'Company/1', character: 'Company', startedUs: Number(text.slice(0, 16)), endedUs: null, sealed: true, bytes: text.length, lines: 0 };
    return w.__wc.shell.openPlayerChain([{ meta, text }], [], { character: 'Company' });
  }, text);
  expect(opened.ok).toBe(true);
  const player = page.locator('.wc-player');
  await expect(player.locator('.wc-pane-map .wc-pane-content')).toHaveAttribute('data-map-room', String(inn), { timeout: 30_000 });
  await expect(player.locator('.wc-gp-name', { hasText: 'Borin' })).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(player.locator('.wc-gp-go')).toHaveCount(0);
  await expect(player.locator('.wc-mate')).toHaveCount(0);
});

// The pictures for the owner, twice as large: only when asked for.
test.describe('pictures', () => {
  test.use({ deviceScaleFactor: 2 });
  test('pictures', async ({ page }) => {
    test.skip(!SHOTS, 'WC_FOLLOW_SHOTS is not set');
    test.setTimeout(240_000);
    const w = await login(page);
    const looks = { dark: { bg: '#000000', fg: '#d0d0d0' }, light: { bg: '#ffffff', fg: '#202020' } };
    const shot = async (name: string, ...of: string[]): Promise<void> => {
      await page.waitForTimeout(1800);
      const all = await Promise.all(of.map(async (s) => (await page.locator(s).boundingBox())!));
      const [x, y] = [Math.min(...all.map((r) => r.x)) - 12, Math.min(...all.map((r) => r.y)) - 12].map((v) => Math.max(0, v)) as [number, number];
      const [right, foot] = [Math.min(VIEW.width, Math.max(...all.map((r) => r.x + r.width)) + 12), Math.min(VIEW.height, Math.max(...all.map((r) => r.y + r.height)) + 12)];
      await page.screenshot({ path: `${SHOTS}/${name}.png`, clip: { x, y, width: right - x, height: foot - y } });
    };
    for (const [look, appearance] of Object.entries(looks)) {
      await page.evaluate((a) => window.__wc!.settings.update({ appearance: a }), appearance);
      await place(page, 'float');
      w.group(...FOUR);
      await expect(plates(page)).toHaveCount(4);
      await page.mouse.move(5, 5);
      await shot(`four-${look}`, '.wc-pane-map');
      await name(page, 2).click();
      await expect(says(page)).toHaveText('Following Borin');
      await name(page, 2).hover();
      await shot(`following-${look}`, '.wc-pane-map', '.wc-pane-group');
      await page.mouse.move(5, 5);
      await shot(`group-${look}`, '.wc-pane-group');
      await sign(page).locator('.wc-mate-end').click();
      await expect(sign(page)).toHaveCount(0);
      w.group(...TEN);
      await place(page, 'docked', { h: 11 });
      await expect.poll(() => plates(page).count()).toBeGreaterThan(5);
      await page.mouse.move(5, 5);
      await shot(`ten-docked-${look}`, '.wc-pane-map');
      await plate(page, 4).click();
      await expect(sign(page)).toBeVisible();
      await page.mouse.move(5, 5);
      await shot(`ten-docked-following-${look}`, '.wc-pane-map');
      await sign(page).locator('.wc-mate-end').click();
    }
  });
});
