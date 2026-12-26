// Stage 109 session 3 (ADR 0218): a press on a room of the map opens its box
// beside the room: what the map knows of it, how far it is and the way. The
// line keeps the keys, Esc closes the box and not more, and the button at the
// lower right goes back to the character.
//
// WC_BOX_SHOTS=<folder>: the pictures for the owner are written there too.
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { type Page, expect, test } from '@playwright/test';
import { formatGmcpRecord, formatInbound } from '../../src/capture/format';
import type { MapData } from '../../src/map/model';
import { readMm2 } from '../../src/map/mm2';

const ARDA = new URL('../../public/map/arda.mm2', import.meta.url);
const SHOTS = process.env.WC_BOX_SHOTS;
let map: MapData;
test.beforeAll(async () => {
  map = await readMm2(new Uint8Array(readFileSync(ARDA)), async (z) => new Uint8Array(inflateSync(z)));
});

const T0 = 1790535600000000;
const INN = 'Sign of the Prancing Pony Inn';
const VIEW = { width: 1400, height: 820 };
const box = (page: Page) => page.locator('.wc-rbox:not([data-going])');
const canvas = (page: Page) => page.locator('.wc-pane-map .wc-map-canvas');
const content = (page: Page) => page.locator('.wc-pane-map .wc-pane-content');
const home = (page: Page) => page.locator('.wc-map-home');
const line = (page: Page) => page.locator('.wc-input-field');

async function open(page: Page, o: { url?: string; settings?: Record<string, unknown>; room?: number } = {}): Promise<number> {
  await page.setViewportSize(VIEW);
  await page.goto(o.url ?? '/?replay');
  await expect(page.locator('.wc-cockpit')).toBeVisible();
  await page.evaluate((s) => window.__wc!.settings.update(s as never), { panes: { map: { on: true } }, ...o.settings });
  await expect(content(page)).toHaveAttribute('data-map-state', 'loaded', { timeout: 30_000 });
  const r = o.room ?? map.names.indexOf(INN);
  await walk(page, r);
  return r;
}
async function walk(page: Page, r: number): Promise<void> {
  const text = [
    formatGmcpRecord(T0, 'Room.Info', JSON.stringify({ id: map.serverId[r], name: map.names[r], desc: map.descs[r], exits: {} })),
    formatInbound(T0, map.names[r]!),
    formatInbound(T0, '*=>'),
  ].join('\n');
  await page.evaluate((t) => window.__wc!.app.startReplay(t, 'walk.log', 0), `${text}\n`);
  await expect(content(page)).toHaveAttribute('data-map-room', String(r), { timeout: 15_000 });
}
/** The middle of the canvas: the player's room, while the view follows. */
async function middle(page: Page): Promise<{ x: number; y: number }> {
  const c = (await canvas(page).boundingBox())!;
  return { x: c.x + c.width / 2, y: c.y + c.height / 2 };
}
/** px a room on the player's layer at zoom 1, as the map starts (view.ts). */
const step = (r: number): number => 2640 / (60 - 7 * map.z[r]!);
/** A neighbour on the same level and beside `r`, with a way to it. */
function neighbour(r: number): { room: number; dx: number; dy: number } {
  for (let i = 0; i < map.roomCount; i++) {
    const [dx, dy] = [map.x[i]! - map.x[r]!, map.y[i]! - map.y[r]!];
    if (map.z[i] === map.z[r] && Math.abs(dx) + Math.abs(dy) === 1) return { room: i, dx, dy };
  }
  throw new Error('no neighbour');
}
/** The box lies in the window and not over the point. */
async function wellPlaced(page: Page, p: { x: number; y: number }): Promise<void> {
  const b = (await box(page).boundingBox())!;
  const size = page.viewportSize()!;
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.y).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(size.width);
  expect(b.y + b.height).toBeLessThanOrEqual(size.height);
  expect(p.x > b.x && p.x < b.x + b.width && p.y > b.y && p.y < b.y + b.height).toBe(false);
}

const errors: string[] = [];
test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
});
test.afterEach(() => expect(errors).toEqual([]));

test('a press opens the box of the room beside it; resting the pointer does nothing', async ({ page }) => {
  const r = await open(page);
  const p = await middle(page);
  await page.mouse.move(p.x, p.y);
  await page.waitForTimeout(3500);
  await expect(page.locator('.wc-rbox')).toHaveCount(0);
  await page.mouse.click(p.x, p.y);
  await expect(box(page).locator('.wc-rbox-name')).toHaveText(map.names[r]!);
  await expect(box(page).locator('.wc-rbox-far')).toHaveText('You are here');
  await wellPlaced(page, p);
  // Another room: the same box, with the way there.
  const n = neighbour(r);
  const q = { x: p.x + n.dx * step(r), y: p.y - n.dy * step(r) };
  await page.mouse.click(q.x, q.y);
  await expect(box(page)).toHaveCount(1);
  await expect(box(page).locator('.wc-rbox-name')).toHaveText(map.names[n.room]!);
  await expect(box(page).locator('.wc-rbox-far')).not.toHaveText('You are here');
  await wellPlaced(page, q);
  // Its x closes it.
  await box(page).locator('.wc-rbox-close').click();
  await expect(page.locator('.wc-rbox')).toHaveCount(0);
});

test('typing goes on under an open box; Esc closes it and leaves the line alone', async ({ page }) => {
  await open(page);
  await line(page).click();
  const p = await middle(page);
  await page.mouse.click(p.x, p.y);
  await expect(box(page)).toBeVisible();
  await expect(line(page)).toBeFocused();
  await page.keyboard.type('look west');
  await expect(line(page)).toHaveValue('look west');
  await expect(box(page)).toBeVisible();
  // A press in the box leaves the keys where they are.
  await box(page).locator('.wc-rbox-exits').click();
  await expect(line(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('.wc-rbox')).toHaveCount(0);
  await expect(line(page)).toHaveValue('look west');
  // A press beside it closes it too.
  await page.mouse.click(p.x, p.y);
  await expect(box(page)).toBeVisible();
  await page.locator('.wc-game').click({ position: { x: 60, y: 120 } });
  await expect(page.locator('.wc-rbox')).toHaveCount(0);
});

test('a drag opens nothing, takes the box along, and the button goes back to the character', async ({ page }) => {
  await open(page);
  const p = await middle(page);
  await expect(home(page)).not.toHaveAttribute('data-on');
  await page.mouse.click(p.x, p.y);
  await expect(box(page)).toBeVisible();
  const before = (await box(page).boundingBox())!;
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move(p.x + 30, p.y + 40, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await box(page).boundingBox())!.y).not.toBe(before.y);
  // Out of the picture the box closes.
  for (let i = 0; i < 6; i++) {
    await page.mouse.move(p.x - 60, p.y);
    await page.mouse.down();
    await page.mouse.move(p.x + 60, p.y, { steps: 4 });
    await page.mouse.up();
  }
  await expect(page.locator('.wc-rbox')).toHaveCount(0);
  await expect(home(page)).toHaveAttribute('data-on', '');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/home-button.png` });
  await home(page).click();
  await expect(home(page)).not.toHaveAttribute('data-on');
  await expect(line(page)).toBeFocused();
});

test('the top row of a borderless map, under the title grip, opens a box as well', async ({ page }) => {
  const r = await open(page, { settings: { panes: { map: { on: true, border: false } } } });
  const p = await middle(page);
  const c = (await canvas(page).boundingBox())!;
  // The player's room is drawn up to the top row.
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move(p.x, c.y + 6, { steps: 6 });
  await page.mouse.up();
  expect(await page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)!.className, [p.x, c.y + 6])).toContain('wc-pane-grip');
  await page.mouse.click(p.x, c.y + 6);
  await expect(box(page).locator('.wc-rbox-name')).toHaveText(map.names[r]!);
});

test('a small window: the box is inside it', async ({ page }) => {
  await open(page);
  for (const size of [{ width: 700, height: 420 }, { width: 420, height: 620 }]) {
    await page.setViewportSize(size);
    if (!(await canvas(page).isVisible())) continue;
    const p = await middle(page);
    await page.mouse.click(p.x, p.y);
    await expect(box(page)).toBeVisible();
    await page.waitForTimeout(400);
    const b = (await box(page).boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.y).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(size.width);
    expect(b.y + b.height).toBeLessThanOrEqual(size.height);
    await page.keyboard.press('Escape');
    await expect(page.locator('.wc-rbox')).toHaveCount(0);
  }
});

test.describe('a finger', () => {
  test.use({ hasTouch: true });
  test('?tablet=desktop: a tap opens the box, its buttons are large enough', async ({ page }) => {
    const r = await open(page, { url: '/?replay&tablet=desktop' });
    const p = await middle(page);
    await page.touchscreen.tap(p.x, p.y);
    await expect(box(page).locator('.wc-rbox-name')).toHaveText(map.names[r]!);
    await wellPlaced(page, p);
    if (await page.evaluate(() => document.documentElement.classList.contains('wc-touch'))) {
      expect((await box(page).locator('.wc-rbox-close').boundingBox())!.width).toBeGreaterThanOrEqual(44);
    }
  });
});

// The pictures for the owner: only when asked for.
test('pictures', async ({ page }) => {
  test.skip(!SHOTS, 'WC_BOX_SHOTS is not set');
  test.setTimeout(180_000);
  const has = (w: RegExp) => (i: number) => w.test(map.notes[i]!) && map.descs[i] !== '' && map.serverId[i] !== 0;
  const first = (f: (i: number) => boolean): number => {
    for (let i = 0; i < map.roomCount; i++) if (f(i)) return i;
    throw new Error('no room');
  };
  const rooms = {
    plain: first((i) => map.notes[i] === '' && map.mobFlags[i] === 0 && map.loadFlags[i] === 0 && map.descs[i] !== '' && map.serverId[i] !== 0),
    shop: map.names.indexOf('Weapon Shop'),
    herb: first(has(/herb/i)),
  };
  const looks = { dark: { bg: '#000000', fg: '#d0d0d0' }, light: { bg: '#ffffff', fg: '#202020' } };
  await open(page);
  for (const [look, appearance] of Object.entries(looks)) {
    await page.evaluate((a) => window.__wc!.settings.update({ appearance: a }), appearance);
    for (const [name, r] of Object.entries(rooms)) {
      await walk(page, r);
      const p = await middle(page);
      await page.mouse.click(p.x, p.y);
      await expect(box(page)).toBeVisible();
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${SHOTS}/${name}-${look}.png` });
      await page.keyboard.press('Escape');
    }
  }
});
