// Stage 109 session 8 (ADR 0221): the large map on a phone and a tablet: a
// page over the game that has the lens's own map pane while it is open.
// Against the login mock, in both browsers (touch, `?phone=1`).
//
// WC_LARGE_SHOTS=<folder>: the pictures for the owner are written there too.
import { type Page, expect, test } from '@playwright/test';
import { type LoginMock, loginMock } from './mume-login-mock';
import { box, canvas, card, content, field, glass, inn, line, map, me, nearest, resting, rows } from './map-play';

test.use({ hasTouch: true, viewport: { width: 412, height: 839 } });
test.describe.configure({ timeout: 40_000 });

const SHOTS = process.env.WC_LARGE_SHOTS;
const shot = async (page: Page, name: string): Promise<void> => {
  if (!SHOTS) return;
  // (A frame of the software renderer takes most of a second.)
  await expect.poll(() => canvas(page).evaluate((c) => { const [e, r] = [c as HTMLCanvasElement, devicePixelRatio]; return Math.abs(e.width - e.clientWidth * r) + Math.abs(e.height - e.clientHeight * r) < 2; }), { timeout: 15_000 }).toBe(true);
  await resting(page);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${SHOTS}/${name}-${test.info().project.name}.png` });
};
const TURNED = { width: 839, height: 412 };

const pageEl = (page: Page) => page.locator('.wc-ph-map-ground');
const lens = (page: Page) => page.locator('.wc-ph-lens');
const key = (page: Page) => page.locator('.wc-ph-lens [data-sat="map"]');
const back = (page: Page) => page.locator('.wc-ph-map .wc-ph-back');
const home = (page: Page) => page.locator('.wc-map-home');
const keys = (page: Page) => page.locator('.wc-okb-page');
const pencil = (page: Page) => box(page).locator('.wc-rbox-act-note');
const note = (page: Page) => page.locator('.wc-rbox-field');
const said = (page: Page, text: string | RegExp) => page.locator('.wc-rows .wc-row').filter({ hasText: text });

const errors: string[] = [];
test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
});
test.afterEach(() => expect(errors).toEqual([]));

async function login(page: Page, o: { url?: string; settings?: object; view?: { width: number; height: number } } = {}): Promise<LoginMock> {
  // What the map's worker is made of: one, and one load.
  await page.addInitScript(() => {
    const told = ((window as unknown as { __told: string[] }).__told = []) as string[];
    // The rooms' boxes asked of it, and how many it has not answered yet.
    const asks = ((window as unknown as { __asks: { n: number; open: number } }).__asks = { n: 0, open: 0 });
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (this: Worker, m: unknown, ...rest: unknown[]) {
      const t = (m as { t?: string } | null)?.t;
      if (t === 'init' || t === 'load') told.push(t);
      if (t === 'init') this.addEventListener('message', (e: MessageEvent<{ t: string }>) => { if (e.data.t === 'box') asks.open--; });
      if (t === 'box') { asks.n++; asks.open++; }
      return (post as (...a: unknown[]) => void).call(this, m, ...rest);
    } as typeof post;
  });
  if (o.view) await page.setViewportSize(o.view);
  const m = await loginMock(page);
  await page.goto(o.url ?? '/?phone=1');
  await expect(page.locator('.wc-start .wc-sm-item.is-sel .wc-sm-label')).toHaveText('Enter MUME');
  await page.evaluate((s) => window.__wc!.settings.update(s as never), { character: { fetchInfo: false }, ...o.settings });
  await page.keyboard.press('Enter');
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^login/);
  await line(page).focus();
  await page.keyboard.type('rasta');
  await page.keyboard.press('Enter');
  await expect(line(page)).toHaveClass(/\bwc-masked\b/);
  await page.keyboard.type(m.password);
  await page.keyboard.press('Enter');
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^playing/);
  // (The offer to log in by itself lies over the game's text and the strip.)
  await page.locator('.wc-ph-ask-no').tap();
  await expect(page.locator('.wc-ph-ask')).toBeHidden();
  if (SHOTS) await expect(page.locator('.wc-start')).toBeHidden({ timeout: 20_000 });
  me(m, inn);
  return m;
}
async function lensed(page: Page, o: Parameters<typeof login>[1] = {}): Promise<LoginMock> {
  const m = await login(page, o);
  await expect(content(page)).toHaveAttribute('data-map-state', 'loaded', { timeout: 30_000 });
  await expect(content(page)).toHaveAttribute('data-map-room', String(inn), { timeout: 15_000 });
  return m;
}
async function open(page: Page): Promise<void> {
  await key(page).tap();
  await expect(pageEl(page)).toBeVisible();
  await expect(glass(page)).toBeVisible({ timeout: 10_000 });
}
/** A tap on a room's square at these parts of the map: its box comes. */
async function tapRoom(page: Page): Promise<void> {
  const c = (await canvas(page).boundingBox())!;
  const asks = () => page.evaluate(() => ({ ...(window as unknown as { __asks: { n: number; open: number } }).__asks }));
  for (const y of [0.45, 0.35, 0.55, 0.3, 0.65]) {
    for (const x of [0.6, 0.7, 0.4, 0.3, 0.8]) {
      const { n } = await asks();
      await page.touchscreen.tap(c.x + c.width * x, c.y + c.height * y);
      // A busy worker answers late: a second tap before that would open another room's box over the first.
      await expect.poll(async () => { const a = await asks(); return a.n > n && a.open === 0; }, { timeout: 15_000 }).toBe(true);
      if (await box(page).waitFor({ timeout: 1500 }).then(() => true, () => false)) return;
    }
  }
  throw new Error('no room there');
}

/** The lens has the map again: its circle, and none of what the large map had. */
async function closed(page: Page): Promise<void> {
  await expect(pageEl(page)).toHaveCount(0);
  await expect(lens(page)).toBeVisible();
  await expect.poll(() => page.locator('.wc-pane-map').evaluate((e) => getComputedStyle(e).clipPath)).toMatch(/^circle/);
  await expect(box(page)).toHaveCount(0);
  await expect(glass(page)).toBeHidden();
  await expect(home(page)).toBeHidden();
  const [p, l] = [(await page.locator('.wc-pane-map').boundingBox())!, (await lens(page).boundingBox())!];
  expect(p.x + p.width / 2).toBeCloseTo(l.x + l.width / 2, 0);
  expect(p.y + p.height / 2).toBeCloseTo(l.y + l.height / 2, 0);
}
/** So many of our own entries the page's history stands at. */
const steps = (page: Page) => page.evaluate(() => ((history.state as { wcBack?: string; n?: number } | null)?.wcBack ? (history.state as { n: number }).n : 0));
/** Nothing of these reaches past the map, and each is at least so large. */
async function fits(page: Page, sel: string, least = 44): Promise<void> {
  const [c, all] = [(await canvas(page).boundingBox())!, await page.locator(sel).all()];
  for (const e of all) {
    if (!(await e.isVisible())) continue;
    const b = (await e.boundingBox())!;
    expect(b.x, sel).toBeGreaterThanOrEqual(c.x - 0.5);
    expect(b.y, sel).toBeGreaterThanOrEqual(c.y - 0.5);
    expect(b.x + b.width, sel).toBeLessThanOrEqual(c.x + c.width + 0.5);
    expect(b.y + b.height, sel).toBeLessThanOrEqual(c.y + c.height + 0.5);
    expect(b.height, sel).toBeGreaterThanOrEqual(least);
  }
}
/** Fingers on the map, as pointer events (Playwright has one finger). */
const fingers = (page: Page, moves: readonly (readonly [number, number][])[]) =>
  canvas(page).evaluate((c, moves) => {
    const r = c.getBoundingClientRect();
    const send = (type: string, id: number, [x, y]: readonly [number, number]): void => void c.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 50 + id, pointerType: 'touch', isPrimary: id === 0, button: 0, clientX: r.left + r.width / 2 + x, clientY: r.top + r.height / 2 + y }));
    moves[0]!.forEach((p, id) => send('pointerdown', id, p));
    for (const m of moves.slice(1)) m.forEach((p, id) => send('pointermove', id, p));
    moves.at(-1)!.forEach((p, id) => send('pointerup', id, p));
  }, moves);
const type = async (page: Page, text: string): Promise<void> => {
  for (const k of text) await keys(page).locator(`[data-ch="${k}"]`).first().tap();
};
const command = async (page: Page, text: string): Promise<void> => {
  await line(page).focus();
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
};
const told = (page: Page) => page.evaluate(() => (window as unknown as { __told: string[] }).__told);
const vitals = (m: LoginMock, opponent: string | null): void => m.gmcp('Char.Vitals', { hp: 180, maxhp: 240, opponent, 'opponent-hits': opponent ? 'hurt' : null });

test('the fourth key opens a page with the whole map: one pane and one load; fingers move and zoom it; the lens gets it back', async ({ page }) => {
  const m = await lensed(page);
  const size = JSON.stringify(m.raw.filter((r) => r.includes('\xff\xfa\x1f')));
  await expect(page.locator('[data-sat="map"]:visible')).toHaveCount(1);
  await shot(page, 'lens');
  await open(page);
  await shot(page, 'page');
  // All of the game is under it.
  const c = (await canvas(page).boundingBox())!;
  expect([c.x, c.width]).toEqual([0, 412]);
  expect(c.height).toBeGreaterThan(780);
  for (const [x, y] of [[0.5, 0.02], [0.1, 0.5], [0.9, 0.95], [0.5, 0.99]] as const) {
    expect(await page.evaluate(([x, y]) => document.elementFromPoint(innerWidth * x, innerHeight * y)?.closest('.wc-ph-map, .wc-pane-map') !== null, [x, y] as const), `${x},${y}`).toBe(true);
  }
  await expect(page.locator('.wc-pane-map')).toHaveCount(1);
  expect(await told(page)).toEqual(['init', 'load']);
  await expect(home(page)).toBeHidden();
  await resting(page);
  await fingers(page, [[[0, 0]], [[40, 30]], [[150, 120]]]);
  await expect(home(page)).toBeVisible();
  await fits(page, '.wc-map-home, .wc-ms-glass');
  // Two fingers: nearer. The rooms' squares are larger, so the picture is another.
  const was = await resting(page);
  await fingers(page, [[[-40, 0], [40, 0]], [[-90, 0], [90, 0]]]);
  await expect.poll(() => resting(page), { timeout: 20_000 }).not.toBe(was);
  await home(page).tap();
  await expect(home(page)).toBeHidden();
  await back(page).tap();
  await closed(page);
  expect(await told(page)).toEqual(['init', 'load']);
  // MUME has heard nothing of it.
  expect(JSON.stringify(m.raw.filter((r) => r.includes('\xff\xfa\x1f')))).toBe(size);
});

test('a tap opens the room\'s box as a sheet from below, clear of its room, with keys for a finger; the phone turned it is at the side', async ({ page }) => {
  await lensed(page);
  await open(page);
  await tapRoom(page);
  const c = (await canvas(page).boundingBox())!;
  await expect.poll(async () => { const b = (await box(page).boundingBox())!; return Math.abs(b.y + b.height - c.y - c.height) < 1.5; }).toBe(true);
  const b = (await box(page).boundingBox())!;
  expect([b.x, b.width]).toEqual([0, 412]);
  expect(b.y).toBeGreaterThan(c.y + 0.35 * c.height);
  await fits(page, '.wc-rbox button');
  await fits(page, '.wc-map-home, .wc-ms-glass');
  await shot(page, 'sheet');
  const name = await box(page).locator('.wc-rbox-name').textContent();
  await page.setViewportSize(TURNED);
  await expect.poll(async () => (await box(page).boundingBox())?.width ?? 0).toBe(420);
  await expect(box(page).locator('.wc-rbox-name')).toHaveText(name!);
  const t = (await canvas(page).boundingBox())!;
  const s = (await box(page).boundingBox())!;
  expect(s.x).toBe(0);
  expect(s.y + s.height).toBeCloseTo(t.y + t.height, 0);
  await fits(page, '.wc-ms-glass, .wc-rbox button');
  await shot(page, 'sheet-turned');
  await page.setViewportSize({ width: 412, height: 839 });
  await expect.poll(async () => (await box(page).boundingBox())?.width ?? 0).toBe(412);
  await box(page).locator('.wc-rbox-close').tap();
  await expect(box(page)).toHaveCount(0);
  await expect(pageEl(page)).toBeVisible();
});

test('a note is written with the client\'s own keyboard, over which the sheet ends, also with the phone turned meanwhile', async ({ page }) => {
  await lensed(page);
  await open(page);
  await tapRoom(page);
  await pencil(page).tap();
  await expect(note(page)).toBeFocused();
  await expect(note(page)).toHaveAttribute('inputmode', 'none');
  await expect(keys(page)).toBeVisible();
  await type(page, 'sage');
  await expect(note(page)).toHaveValue('sage');
  const over = async (): Promise<void> => {
    await expect.poll(async () => {
      const [f, k, b] = [await note(page).boundingBox(), await keys(page).boundingBox(), await box(page).boundingBox()];
      return !!f && !!k && !!b && f.y + f.height <= k.y && Math.abs(b.y + b.height - k.y) < 2 && f.height >= 38;
    }).toBe(true);
    await fits(page, '.wc-rbox-act-note, .wc-rbox-act-pin, .wc-rbox-close');
  };
  await over();
  await shot(page, 'writing');
  await page.setViewportSize(TURNED);
  await over();
  await expect(note(page)).toBeFocused();
  await expect(note(page)).toHaveValue('sage');
  await type(page, 'x');
  await shot(page, 'writing-turned');
  await page.setViewportSize({ width: 412, height: 839 });
  await over();
  await keys(page).locator('[data-act="enter"]').tap();
  await expect(note(page)).toHaveCount(0);
  await expect(keys(page)).toHaveCount(0);
  await expect(box(page).locator('.wc-rbox-own')).toContainText('sagex');
  await expect(content(page)).toHaveAttribute('data-map-own', '1/drawn');
});

test('a fight that begins closes it and keeps the note that was being written; one that was on when it opened does not', async ({ page }) => {
  const m = await lensed(page);
  await open(page);
  await tapRoom(page);
  await pencil(page).tap();
  await expect(keys(page)).toBeVisible();
  await page.keyboard.type('Water, half wr');
  vitals(m, 'a wolf');
  await closed(page);
  await expect(keys(page)).toHaveCount(0);
  await expect(said(page, /Noted on .+: Water, half wr/)).toHaveCount(1);
  await expect(content(page)).toHaveAttribute('data-map-own', '1/drawn');
  // Opened in the fight: it stays, and its band says how it goes.
  await key(page).tap();
  await expect(pageEl(page)).toBeVisible();
  await expect(page.locator('.wc-ph-map-foe')).toHaveText(/a wolf · You 75%/);
  await shot(page, 'fight');
  vitals(m, 'a wolf');
  await page.waitForTimeout(300);
  await expect(pageEl(page)).toBeVisible();
  vitals(m, null);
  await expect(page.locator('.wc-ph-map-foe')).toHaveText('');
  vitals(m, 'a bear');
  await closed(page);
});

test('Back closes one thing at a time and never leaves the game; what the keys closed is no step of it', async ({ page }) => {
  await lensed(page);
  expect(await steps(page)).toBe(0);
  await open(page);
  await expect.poll(() => steps(page)).toBe(1);
  await tapRoom(page);
  await expect.poll(() => steps(page)).toBe(2);
  await pencil(page).tap();
  await expect.poll(() => steps(page)).toBe(3);
  await page.keyboard.type('By the well');
  const url = page.url();
  await page.evaluate(() => history.back());
  await expect(note(page)).toHaveCount(0);
  await expect(box(page).locator('.wc-rbox-own')).toContainText('By the well');
  await page.evaluate(() => history.back());
  await expect(box(page)).toHaveCount(0);
  await expect(pageEl(page)).toBeVisible();
  await page.evaluate(() => history.back());
  await closed(page);
  expect(await steps(page)).toBe(0);
  expect(page.url()).toBe(url);
  // Closed by its key with a box open: the history is where it was.
  await open(page);
  await tapRoom(page);
  await expect.poll(() => steps(page)).toBe(2);
  await back(page).tap();
  await closed(page);
  await expect.poll(() => steps(page)).toBe(0);
  await open(page);
  await expect.poll(() => steps(page)).toBe(1);
  await expect(page.locator('.wc-app')).toHaveAttribute('data-status', /^playing/);
});

test('the search: its own keyboard, an inn, the way there with its card; the way is in the lens too', async ({ page }) => {
  await lensed(page);
  await open(page);
  await glass(page).tap();
  await expect(field(page)).toBeFocused();
  await expect(keys(page)).toBeVisible();
  await fits(page, '.wc-ms, .wc-ms button:not(.wc-ms-all)');
  await type(page, 'inn');
  await expect(rows(page).first()).toBeVisible();
  await expect(card(page).locator('.wc-ms-rest')).toHaveCount(1);
  await fits(page, '.wc-ms');
  await shot(page, 'search');
  await page.setViewportSize(TURNED);
  await expect.poll(async () => (await canvas(page).boundingBox())!.width).toBe(839);
  await fits(page, '.wc-ms');
  await expect(card(page).locator('.wc-ms-rest')).toHaveCount(1);
  await shot(page, 'search-turned');
  await page.setViewportSize({ width: 412, height: 839 });
  // (A press on a list that is about to change does nothing: the answer to the last letter may be a second away here.)
  await expect(async () => {
    await rows(page).nth(1).tap();
    await expect(rows(page).nth(1)).toHaveAttribute('data-chosen', '', { timeout: 500 });
  }).toPass({ timeout: 15_000 });
  await expect(field(page)).toBeFocused();
  await rows(page).nth(1).locator('.wc-ms-way').tap();
  await expect(card(page)).toBeHidden();
  await expect(keys(page)).toHaveCount(0);
  await expect(page.locator('.wc-mw')).toBeVisible({ timeout: 10_000 });
  // (The map is as large as the page again a moment after the keyboard has gone.)
  await expect(() => fits(page, '.wc-mw')).toPass({ timeout: 10_000 });
  await fits(page, '.wc-mw button', 40);
  await page.waitForTimeout(3500);
  await shot(page, 'way');
  await back(page).tap();
  await closed(page);
  await shot(page, 'way-in-the-lens');
  // (The way is gone when the map's worker has heard of it.)
  await expect(async () => {
    await command(page, '#map stop');
    await expect(said(page, 'No way is shown, and nothing is marked on the map.').first()).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 10_000 });
});

test('#map on a phone: words and a note open it, a whole note and stop do not', async ({ page }) => {
  await lensed(page);
  await command(page, '#map note star Good beds; cheap');
  await expect(said(page, /Noted on Sign of the Prancing Pony Inn\./)).toHaveCount(1);
  await expect(content(page)).toHaveAttribute('data-map-own', '1/drawn');
  await expect(pageEl(page)).toHaveCount(0);
  await command(page, '#map inn');
  await expect(pageEl(page)).toBeVisible();
  await expect(field(page)).toHaveValue('inn');
  await expect(rows(page).first()).toBeVisible();
  // (What is typed on keys of the phone's own goes to the field, and Esc closes one thing at a time.)
  await page.keyboard.press('Escape');
  await expect(card(page)).toBeHidden();
  await page.keyboard.type('north');
  await page.keyboard.press('Escape');
  await closed(page);
  await expect(line(page)).not.toHaveValue(/north/);
  await command(page, '#map');
  await expect(pageEl(page)).toBeVisible();
  await expect(card(page)).toBeHidden();
  await back(page).tap();
  await closed(page);
  await command(page, '#map note');
  await expect(note(page)).toBeFocused({ timeout: 10_000 });
  await expect(note(page)).toHaveValue('Good beds; cheap');
  await expect(said(page, 'not shown')).toHaveCount(0);
});

test('a name in the Group strip opens it on that one, and the lens is about the player again', async ({ page }) => {
  const m = await lensed(page);
  const far = nearest(inn, 60, 8);
  m.gmcp('Group.Set', [
    { id: 1, type: 'you', name: 'Rasta', position: 'standing', mapid: map.serverId[inn] },
    { id: 2, name: 'Borin', type: 'ally', label: 0, 'hp-string': 'hurt', 'mp-string': 'rested', 'mana-string': 'full', position: 'standing', ride: false, room: map.names[far], mapid: map.serverId[far] },
  ]);
  await page.evaluate(() => {
    const s = window.__wc!.settings;
    s.update({ phone: { strip: { panes: s.get().phone.strip.panes.map((e) => ({ ...e, on: e.id === 'group' })) } } } as never);
  });
  await page.locator('.wc-ph-lens [data-sat="panes"]').tap();
  const go = page.locator('.wc-pane-group .wc-gp-row[data-key="m2"] .wc-gp-go');
  await expect(go).toBeVisible();
  expect((await go.boundingBox())!.height).toBeGreaterThanOrEqual(40);
  await shot(page, 'group-strip');
  await go.tap();
  await expect(pageEl(page)).toBeVisible();
  await expect(page.locator('.wc-mate-sign:not([data-none])')).toContainText('Borin', { timeout: 10_000 });
  await expect(page.locator('.wc-mate[data-mate="-1"]')).toBeVisible();
  await fits(page, '.wc-mate');
  await shot(page, 'following');
  await back(page).tap();
  await closed(page);
  await expect(page.locator('.wc-mate:visible')).toHaveCount(0);
});

test('a lost link closes it, with the note kept', async ({ page }) => {
  const m = await lensed(page);
  await open(page);
  await tapRoom(page);
  await pencil(page).tap();
  await page.keyboard.type('Stream');
  m.lose();
  await expect(pageEl(page)).toHaveCount(0);
  await expect(page.locator('.wc-ph-sheet')).toBeVisible();
  await expect(content(page)).toHaveAttribute('data-map-own', '1/drawn');
  await expect(said(page, /Noted on .+: Stream/)).toHaveCount(1);
});

test('the lens switched off: the key in the row opens it, on the player\'s room, and it goes again', async ({ page }) => {
  await login(page, { settings: { phone: { lens: { show: false } } } });
  await expect(lens(page)).toBeHidden();
  const k = page.locator('.wc-ph-satrow [data-sat="map"]');
  await shotRow(page, 'row');
  await k.tap();
  await expect(content(page)).toHaveAttribute('data-map-state', 'loaded', { timeout: 30_000 });
  await expect(content(page)).toHaveAttribute('data-map-room', String(inn), { timeout: 15_000 });
  await expect(glass(page)).toBeVisible({ timeout: 10_000 });
  await tapRoom(page);
  await back(page).tap();
  await expect(pageEl(page)).toHaveCount(0);
  await expect(page.locator('.wc-pane-map')).toBeHidden();
  await page.setViewportSize(TURNED);
  await expect(k).toBeVisible();
  await expect.poll(async () => (await page.locator('.wc-ph-satrow').boundingBox())!.width).toBeLessThanOrEqual(132);
  const a = (await k.boundingBox())!;
  expect(a.y + a.height).toBeLessThanOrEqual(412);
  await shotRow(page, 'row-turned');
  // `#map` does without the lens too, also for a note that is written at once.
  await command(page, '#map note Cold beer');
  await expect(said(page, /Noted on Sign of the Prancing Pony Inn\./)).toHaveCount(1);
});
const shotRow = async (page: Page, name: string): Promise<void> => void (SHOTS && (await page.waitForTimeout(3000), await page.screenshot({ path: `${SHOTS}/${name}-${test.info().project.name}.png` })));

test('a tablet: the sheet is no wider than it needs; with the desktop\'s layout there is the Map pane and no page', async ({ page }) => {
  await lensed(page, { url: '/?tablet=phone', view: { width: 820, height: 1180 } });
  await open(page);
  await tapRoom(page);
  await expect.poll(async () => (await box(page).boundingBox())?.width ?? 0).toBe(560);
  await fits(page, '.wc-rbox, .wc-map-home, .wc-ms-glass');
  await shot(page, 'tablet');
  await page.goto('/?tablet=desktop');
  await expect(page.locator('.wc-start .wc-sm-item.is-sel .wc-sm-label')).toHaveText('Enter MUME');
  await expect(page.locator('[data-sat="map"]')).toHaveCount(0);
});

test('in light: the page\'s ground and words are the light ones', async ({ page }) => {
  await lensed(page);
  await page.locator('.wc-ph-menu').tap();
  await page.locator('.wc-ph-sheet .wc-ph-swatch.is-paper').tap();
  await expect(page.locator('html')).toHaveAttribute('data-light', '');
  await page.keyboard.press('Escape');
  await expect(page.locator('.wc-ph-sheet')).toBeHidden();
  await shot(page, 'light-lens');
  await open(page);
  await tapRoom(page);
  // Dark on light, in the sheet and in the band.
  const lum = (sel: string, prop: 'color' | 'backgroundColor') =>
    page.locator(sel).first().evaluate((e, prop) => {
      const x = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
      x.fillStyle = getComputedStyle(e)[prop];
      x.fillRect(0, 0, 1, 1);
      const [r, g, b] = x.getImageData(0, 0, 1, 1).data;
      return (0.2126 * r! + 0.7152 * g! + 0.0722 * b!) / 255;
    }, prop);
  expect(await lum('.wc-rbox', 'backgroundColor')).toBeGreaterThan(0.7);
  expect(await lum('.wc-rbox-text', 'color')).toBeLessThan(0.4);
  expect(await lum('.wc-ph-map-title', 'color')).toBeLessThan(0.45);
  await shot(page, 'light-sheet');
  await pencil(page).tap();
  await expect(keys(page)).toBeVisible();
  await shot(page, 'light-writing');
  await page.keyboard.press('Escape');
  await box(page).locator('.wc-rbox-close').tap();
  await glass(page).tap();
  await page.keyboard.type('inn');
  await expect(rows(page).first()).toBeVisible();
  await shot(page, 'light-search');
});
