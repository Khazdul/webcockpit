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
  // Out of the picture the box closes. (Taken at the right half of the map: the box lies over the left.)
  for (let i = 0; i < 3; i++) {
    await page.mouse.move(p.x + 90, p.y - 40);
    await page.mouse.down();
    await page.mouse.move(p.x + 90, p.y + 60, { steps: 4 });
    await page.mouse.up();
  }
  await expect(page.locator('.wc-rbox')).toHaveCount(0);
  await expect(home(page)).toHaveAttribute('data-on', '');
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
  for (const size of [{ width: 700, height: 420 }, { width: 620, height: 640 }]) {
    await page.setViewportSize(size);
    await expect.poll(async () => (await page.locator('.wc-cockpit').boundingBox())!.width).toBe(size.width);
    await page.waitForTimeout(500);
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

test('a saved run in the player: the box says nothing of how far or the way, and Esc closes it before the player', async ({ page }) => {
  const r = map.names.indexOf(INN);
  await page.setViewportSize(VIEW);
  await page.goto('/');
  // (The start page's first show would cover the player.)
  await expect(page.locator('.wc-start .wc-sm-item').first()).toBeVisible({ timeout: 20_000 });
  await page.evaluate(() => window.__wc!.settings.update({ panes: { map: { on: true } } }));
  const text = Array.from({ length: 60 }, (_, i) =>
    [
      formatGmcpRecord(T0 + i * 1_000_000, 'Room.Info', JSON.stringify({ id: map.serverId[r], name: map.names[r], desc: map.descs[r], exits: {} })),
      formatInbound(T0 + i * 1_000_000, map.names[r]!),
    ].join('\n'),
  ).join('\n') + '\n';
  const opened = await page.evaluate((text) => {
    const w = window as unknown as { __wc: { shell: { openPlayerChain(c: unknown[], e: unknown[], i: { character: string }): Promise<{ ok: boolean }> } } };
    const meta = { runId: 'Box/1', character: 'Box', startedUs: Number(text.slice(0, 16)), endedUs: null, sealed: true, bytes: text.length, lines: 0 };
    return w.__wc.shell.openPlayerChain([{ meta, text }], [], { character: 'Box' });
  }, text);
  expect(opened.ok).toBe(true);
  const player = page.locator('.wc-player');
  await expect(player.locator('.wc-pane-map .wc-pane-content')).toHaveAttribute('data-map-room', String(r), { timeout: 30_000 });
  const c = (await player.locator('.wc-map-canvas').boundingBox())!;
  const p = { x: c.x + c.width / 2, y: c.y + c.height / 2 };
  await page.mouse.click(p.x, p.y);
  await expect(box(page).locator('.wc-rbox-name')).toHaveText(map.names[r]!);
  await expect(box(page).locator('.wc-rbox-exits')).toBeVisible();
  await expect(box(page).locator('.wc-rbox-foot')).toHaveCount(0);
  await wellPlaced(page, p);
  await page.keyboard.press('Escape');
  await expect(page.locator('.wc-rbox')).toHaveCount(0);
  await expect(player).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(player).toBeHidden();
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

// The pictures for the owner, twice as large: only when asked for.
test.describe('pictures', () => {
  test.use({ deviceScaleFactor: 2 });
  test('pictures', async ({ page }) => {
    test.skip(!SHOTS, 'WC_BOX_SHOTS is not set');
    test.setTimeout(240_000);
    const known = (i: number): boolean => map.descs[i] !== '' && map.serverId[i] !== 0 && map.z[i] === 0;
    const first = (f: (i: number) => boolean): number => {
      for (let i = 0; i < map.roomCount; i++) if (known(i) && f(i)) return i;
      throw new Error('no room');
    };
    const rooms = {
      plain: first((i) => map.notes[i] === '' && map.mobFlags[i] === 0 && map.loadFlags[i] === 0 && map.areas[i] !== '' && /Road/.test(map.names[i]!)),
      shop: map.names.indexOf('Weapon Shop'),
      herb: first((i) => /herb/i.test(map.notes[i]!) && map.areas[i] !== ''),
    };
    const looks = { dark: { bg: '#000000', fg: '#d0d0d0' }, light: { bg: '#ffffff', fg: '#202020' } };
    /** The player a few rooms off, so that the box has a way; the room pressed is `r`. */
    const press = async (r: number): Promise<void> => {
      const n = neighbour(r);
      await walk(page, n.room);
      const p = await middle(page);
      await page.mouse.click(p.x - n.dx * step(r), p.y + n.dy * step(r));
      await expect(box(page).locator('.wc-rbox-name')).toHaveText(map.names[r]!);
      // (Chromium without a graphics card draws the map's next frame late.)
      await page.waitForTimeout(1800);
    };
    /** The box and its map alone. */
    const shot = async (name: string): Promise<void> => {
      const [a, b] = [(await box(page).boundingBox())!, (await page.locator('.wc-pane-map').boundingBox())!];
      const [x, y] = [Math.max(0, Math.min(a.x, b.x) - 24), Math.max(0, Math.min(a.y, b.y) - 24)];
      const [right, foot] = [Math.min(VIEW.width, Math.max(a.x + a.width, b.x + b.width) + 24), Math.min(VIEW.height, Math.max(a.y + a.height, b.y + b.height) + 24)];
      await page.screenshot({ path: `${SHOTS}/${name}.png`, clip: { x, y, width: right - x, height: foot - y } });
    };
    const place = (where: 'float' | 'docked') =>
      page.evaluate((where) => {
        window.__wc!.settings.update((d) => {
          for (const k of ['left', 'right', 'top', 'bottom'] as const) {
            const D = d.layout.docks[k];
            D.tracks = D.tracks.flatMap((t) => {
              const items = t.items.filter((i) => 'parts' in i || i.id !== 'map');
              return items.length > 0 ? [{ ...t, items }] : [];
            });
          }
          d.layout.floating = d.layout.floating.filter((f) => f.id !== 'map');
          if (where === 'float') d.layout.floating.push({ id: 'map', x: 44, y: 3, w: 64, h: 26 });
          else d.layout.docks.right.tracks[0]!.items.unshift({ id: 'map', desired: 12 });
        });
      }, where);
    await open(page);
    await place('float');
    await page.waitForTimeout(800);
    for (const [look, appearance] of Object.entries(looks)) {
      await page.evaluate((a) => window.__wc!.settings.update({ appearance: a }), appearance);
      for (const [name, r] of Object.entries(rooms)) {
        await press(r);
        await shot(`${name}-${look}`);
        if (name === 'herb') {
          // The same without the area's name: the owner's choice.
          await page.locator('.wc-rbox-area').evaluateAll((els) => els.forEach((e) => (e.style.display = 'none')));
          await shot(`${name}-${look}-without-area`);
        }
        await page.keyboard.press('Escape');
      }
    }
    // The way home, while the view stands elsewhere.
    const p = await middle(page);
    for (const look of ['light', 'dark'] as const) {
      await page.evaluate((a) => window.__wc!.settings.update({ appearance: a }), looks[look]);
      await page.mouse.move(p.x, p.y);
      await page.mouse.down();
      await page.mouse.move(p.x - 160, p.y - 90, { steps: 5 });
      await page.mouse.up();
      await expect(home(page)).toHaveAttribute('data-on', '');
      await page.waitForTimeout(1800);
      await page.locator('.wc-pane-map').screenshot({ path: `${SHOTS}/home-${look}.png` });
      await home(page).click();
    }
    await place('docked');
    await page.waitForTimeout(800);
    for (const look of ['dark', 'light'] as const) {
      await page.evaluate((a) => window.__wc!.settings.update({ appearance: a }), looks[look]);
      await press(rooms.shop);
      await shot(`docked-${look}`);
      await page.keyboard.press('Escape');
    }
  });
});
