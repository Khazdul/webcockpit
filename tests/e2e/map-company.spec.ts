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

/** The room with a number of MUME's that is nearest to so many rooms east and north of `from`. */
function nearest(from: number, dx: number, dy: number): number {
  let [best, far] = [from, Infinity];
  for (let r = 0; r < map.roomCount; r++) {
    const d = Math.hypot(map.x[r]! - map.x[from]! - dx, map.y[r]! - map.y[from]! - dy) + 1000 * Math.abs(map.z[r]! - map.z[from]!);
    if (d < far && map.serverId[r]) [best, far] = [r, d];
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

async function login(page: Page, o: { url?: string; panes?: Record<string, unknown>; view?: { width: number; height: number } } = {}): Promise<World> {
  const m = await loginMock(page);
  await page.setViewportSize(o.view ?? VIEW);
  await page.goto(o.url ?? '/');
  await expect(page.locator('.wc-start .wc-sm-item.is-sel .wc-sm-label')).toHaveText('Enter MUME');
  await page.evaluate((panes) => window.__wc!.settings.update({ character: { fetchInfo: false }, panes: panes as never }), { map: { on: true }, group: { on: true }, ...o.panes });
  await page.keyboard.press('Enter');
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
const place = (page: Page, where: 'float' | 'bare' | 'docked', o: { w?: number; h?: number } = {}) =>
  page.evaluate(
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
async function apart(page: Page): Promise<void> {
  // (Pushed aside, a plate slides.)
  await page.waitForTimeout(500);
  const bad = await page.evaluate(() => {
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
  expect(bad).toEqual([]);
}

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
