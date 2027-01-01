// A new install (ADR 0078, ADR 0092, ADR 0183): an empty browser starts
// with Hack 17 and bright bold, the right dock with Character, Group, the
// map, Spells (off) and Comm, each the dock's full width, then a frameless
// UI pane (off); the weather on, the new player's tileset on a transparent map. No bundled
// script is on: the map has a search of its own (ADR 0219). Map search can
// be turned on, and floats at the game pane's top-right corner. Who had it
// from the start, and has stored no settings, keeps it as it was. The rest of the suite starts as an existing
// install (legacy-state.ts).
import { type Page, expect, test } from '@playwright/test';
import { NEW_PLAYER_TILESET, tilesetChoice } from '../../src/map/tilesets';

test.use({ storageState: { cookies: [], origins: [] }, viewport: { width: 1990, height: 1125 } });

const FIND = 'mapsearch/main';
const pane = (page: Page, id: string) => page.locator(`.wc-pane[data-pane="${id}"]`);
const box = async (page: Page, id: string) => (await pane(page, id).boundingBox())!;

async function enabled(page: Page): Promise<string[]> {
  return page.evaluate(() => window.__wc!.shell.scripts.enabledNames());
}

test('new install: Hack 17, Character, Group, the map and Comm docked in one column, the weather on, no script; Map search floats at the corner once turned on', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?replay');
  await expect(page.locator('.wc-cockpit')).toBeVisible();

  const s = await page.evaluate(() => window.__wc!.settings.get());
  expect(s.appearance).toMatchObject({ font: 'hack', size: 17, boldBright: true });
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--font-mono'))).toContain('Hack');
  // ADR 0092: the weather on, the new player's tileset on a transparent map; UI off. ADR 0183: Character on, Spells off.
  expect(s.weather.enabled).toBe(true);
  expect(s.mapper).toMatchObject({ tileset: NEW_PLAYER_TILESET, background: tilesetChoice(NEW_PLAYER_TILESET).background ?? 'transparent' });
  expect(s.panes.character.on).toBe(true);
  expect(s.panes.timers.on).toBe(false);
  expect(s.panes.ui.on).toBe(false);
  expect(s.layout.floating.map((f) => f.id)).toEqual(['statistics']);
  expect(s.panes.statistics.on).toBe(false);
  await expect(page.locator('.wc-cockpit[data-weather]')).toHaveCount(1);

  // No script runs (ADR 0219); no pane bar (ADR 0111).
  expect(await enabled(page)).toEqual([]);
  expect(await page.evaluate(() => window.__wc!.shell.scripts.get('panebar'))).toBeNull();
  expect('panebar/bar' in s.panes).toBe(false);
  await expect(pane(page, FIND)).toHaveCount(0);
  await expect(pane(page, 'timers')).toBeHidden();
  await expect(pane(page, 'ui')).toBeHidden();
  await expect(pane(page, 'character')).toBeVisible();
  const character = await box(page, 'character');
  const map = await box(page, 'map');
  const group = await box(page, 'group');
  const comm = await box(page, 'comm');
  // One column, each pane the dock's full width: Character at the top, then Group, the map and Comm.
  expect(character.y).toBeLessThan(1);
  for (const b of [group, map, comm]) {
    expect(b.x).toBeCloseTo(character.x, 0);
    expect(b.width).toBeCloseTo(character.width, 0);
  }
  expect(group.y).toBeGreaterThanOrEqual(character.y + character.height - 1);
  expect(map.y).toBeGreaterThanOrEqual(group.y + group.height - 1);
  expect(comm.y).toBeGreaterThanOrEqual(map.y + map.height - 1);
  expect(map.height).toBeGreaterThan(group.height);
  // The owner's window is wide (ADR 0102): Comm is the dock's last pane and runs down
  // beside the input row, which ends at the game pane's right edge with the menu bar
  // at its end, left of the dock.
  expect(await page.evaluate(() => window.__wc!.app.cockpit.layout?.inputSpan)).toBe('game');
  const input = (await page.locator('.wc-input-slot').boundingBox())!;
  const gamePane = (await page.locator('.wc-game').boundingBox())!;
  expect(comm.y + comm.height).toBeCloseTo(input.y + input.height, 0);
  expect(input.x + input.width).toBeCloseTo(gamePane.x + gamePane.width, 0);
  const menubar = (await page.locator('.wc-menubar').boundingBox())!;
  expect(menubar.x + menubar.width).toBeCloseTo(input.x + input.width, 0);
  expect(menubar.x + menubar.width).toBeLessThan(comm.x);
  // Docked: one unit with its dock, no lantern frame of its own (ADR 0178).
  await expect(pane(page, 'comm')).toHaveAttribute('data-docked', '');
  await expect(pane(page, 'comm')).not.toHaveAttribute('data-framed', '');

  // Ctrl+F away from the map is the browser's own.
  await page.mouse.move(gamePane.x + 40, gamePane.y + 200);
  expect(await page.evaluate(() => document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', code: 'KeyF', ctrlKey: true, bubbles: true, cancelable: true })))).toBe(true);
  await expect(page.locator('.wc-ms')).toBeHidden();

  // Turned on, Map search floats at the game pane's top-right corner (no map float to sit under).
  await page.evaluate(() => window.__wc!.shell.scripts.setEnabled('mapsearch', true));
  await expect(pane(page, FIND)).toBeVisible();
  const game = (await page.locator('.wc-game').boundingBox())!;
  const find = await box(page, FIND);
  expect(find.y).toBeCloseTo(game.y, 0);
  expect(find.x + find.width).toBeCloseTo(game.x + game.width, 0);
  expect(find.x + find.width).toBeLessThanOrEqual(map.x);

  // Turned off, Map search stays off after a reload.
  await page.evaluate(() => window.__wc!.shell.scripts.setEnabled('mapsearch', false));
  await page.reload();
  await expect(page.locator('.wc-cockpit')).toBeVisible();
  await expect.poll(() => enabled(page)).toEqual([]);
  await expect(pane(page, FIND)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('who got Map search from the start and never changed a setting keeps it: running, its pane off and in its place', async ({ page }) => {
  await page.goto('/?replay');
  await expect(page.locator('.wc-cockpit')).toBeVisible();
  // As an earlier release left it: the script on, and no settings record.
  await page.evaluate(() => window.__wc!.shell.scripts.setEnabled('mapsearch', true));
  await expect(pane(page, FIND)).toBeVisible();
  await page.evaluate(async () => {
    // (What the page has not written yet would come after.)
    await window.__wc!.settings.flush();
    const dbs = await indexedDB.databases();
    for (const { name } of dbs) {
      const db = await new Promise<IDBDatabase>((ok, no) => {
        const r = indexedDB.open(name!);
        r.onsuccess = () => ok(r.result);
        r.onerror = () => no(r.error);
      });
      if (db.objectStoreNames.contains('settings')) {
        await new Promise<void>((ok) => {
          const t = db.transaction('settings', 'readwrite');
          t.objectStore('settings').clear();
          t.oncomplete = () => ok();
        });
      }
      db.close();
    }
  });
  await page.reload();
  await expect(page.locator('.wc-cockpit')).toBeVisible();
  await expect.poll(() => enabled(page)).toEqual(['mapsearch']);
  await expect.poll(() => page.evaluate((id) => window.__wc!.settings.get().panes[id as 'map']?.on, FIND)).toBe(false);
  expect(await page.evaluate(() => window.__wc!.settings.get().layout.floating[0])).toEqual({ id: FIND, x: 0, y: 0, w: 36, h: 15, auto: true, below: 'map' });
  await expect(pane(page, FIND)).toBeHidden();
});
