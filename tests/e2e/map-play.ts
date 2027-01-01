// What the specs of the map's search and way share (map-field.spec.ts,
// map-way.spec.ts): a player on the real map against the login mock, the Map
// pane put in each of its places, and that nothing on the map lies on
// anything else.
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { type Page, expect } from '@playwright/test';
import type { MapData } from '../../src/map/model';
import { readMm2 } from '../../src/map/mm2';
import { roomKey } from '../../src/map/own-notes';
import { type LoginMock, loginMock } from './mume-login-mock';

export const VIEW = { width: 1400, height: 820 };
export const LOOKS = { dark: { bg: '#000000', fg: '#d0d0d0' }, light: { bg: '#ffffff', fg: '#202020' } };
export const map: MapData = await readMm2(new Uint8Array(readFileSync(new URL('../../public/map/arda.mm2', import.meta.url))), async (z) => new Uint8Array(inflateSync(z)));
export const inn = map.names.indexOf('Sign of the Prancing Pony Inn');

export const content = (page: Page) => page.locator('.wc-pane-map .wc-pane-content');
export const canvas = (page: Page) => page.locator('.wc-pane-map .wc-map-canvas');
export const line = (page: Page) => page.locator('.wc-input-slot .wc-input-field');
export const glass = (page: Page) => page.locator('.wc-ms-glass');
export const field = (page: Page) => page.locator('.wc-ms-input');
export const card = (page: Page) => page.locator('.wc-ms');
export const rows = (page: Page) => page.locator('.wc-ms-row');
export const kept = (page: Page) => page.locator('.wc-ms-kept');
export const box = (page: Page) => page.locator('.wc-rbox:not([data-going])');

/** The nearest room of MUME's to so many rooms east and north of `from`. */
export function nearest(from: number, dx: number, dy: number): number {
  let [best, far] = [from, Infinity];
  for (let r = 0; r < map.roomCount; r++) {
    const d = Math.hypot(map.x[r]! - map.x[from]! - dx, map.y[r]! - map.y[from]! - dy) + 1000 * Math.abs(map.z[r]! - map.z[from]!);
    if (d < far && map.serverId[r] && r !== from) [best, far] = [r, d];
  }
  return best;
}
export function me(m: LoginMock, room: number, moved?: string): void {
  if (moved) m.gmcp('Event.Moved', { dir: moved });
  m.gmcp('Room.Info', { id: map.serverId[room], area: map.areas[room], name: map.names[room], desc: map.descs[room], exits: {} });
}
export async function login(page: Page, o: { url?: string; touch?: boolean } = {}): Promise<LoginMock> {
  const m = await loginMock(page);
  await page.setViewportSize(VIEW);
  await page.goto(o.url ?? '/');
  await expect(page.locator('.wc-start .wc-sm-item.is-sel .wc-sm-label')).toHaveText('Enter MUME');
  await page.evaluate(() => window.__wc!.settings.update({ character: { fetchInfo: false }, panes: { map: { on: true }, group: { on: true } } } as never));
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
  me(m, inn);
  await expect(content(page)).toHaveAttribute('data-map-room', String(inn), { timeout: 15_000 });
  return m;
}
export async function place(page: Page, where: 'float' | 'bare' | 'docked', o: { w?: number; h?: number } = {}): Promise<void> {
  const at = async (): Promise<string> => JSON.stringify(await canvas(page).boundingBox());
  const old = await at();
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
  // (Docked again as it is, it does not move.)
  await expect.poll(at, { timeout: 4000 }).not.toBe(old).catch(() => undefined);
  for (let was = ''; was !== (was = await at()); ) await page.waitForTimeout(200);
}
export async function over(page: Page): Promise<{ x: number; y: number }> {
  const c = (await canvas(page).boundingBox())!;
  const p = { x: c.x + c.width * 0.8, y: c.y + c.height * 0.75 };
  await page.mouse.move(p.x, p.y);
  return p;
}
/** A press on a room in the right part of the map (or the left): its box comes. */
export async function pressRoom(page: Page, left = false): Promise<void> {
  const c = (await canvas(page).boundingBox())!;
  for (const y of [0.5, 0.6, 0.4, 0.7, 0.3]) {
    for (const x of [0.75, 0.65, 0.85, 0.7, 0.8]) {
      await page.mouse.click(c.x + c.width * (left ? 1 - x : x), c.y + c.height * y);
      await page.waitForTimeout(150);
      if (await box(page).count()) return;
    }
  }
  throw new Error('no room there');
}
/** So many of the map's pixels have about this colour. */
export const inked = (page: Page, rgb: readonly [number, number, number]): Promise<number> =>
  canvas(page).evaluate((c, [r, g, b]) => {
    const { data } = (c as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, (c as HTMLCanvasElement).width, (c as HTMLCanvasElement).height);
    let n = 0;
    for (let i = 0; i < data.length; i += 4) if (Math.abs(data[i]! - r) + Math.abs(data[i + 1]! - g) + Math.abs(data[i + 2]! - b) < 60) n++;
    return n;
  }, rgb);
/** The map's picture, once it has been the same for a while. */
export async function resting(page: Page): Promise<string> {
  let was = '';
  for (let same = 0; same < 3; ) {
    await page.waitForTimeout(250);
    const now = await canvas(page).evaluate((c) => (c as HTMLCanvasElement).toDataURL());
    same = now === was ? same + 1 : 0;
    was = now;
  }
  return was;
}
export const MINT = [0x46, 0xec, 0xd2] as const;

/** Nothing on the map lies on anything else, and the search and the way's card are inside what it lies on. */
export async function apart(page: Page, when: string): Promise<void> {
  const bad = () =>
    page.evaluate(() => {
      const on = (e: Element): boolean => getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0;
      const pane = document.querySelector<HTMLElement>('.wc-pane-map')!;
      const map = pane.querySelector('.wc-map-canvas')!.getBoundingClientRect();
      const all = [...document.querySelectorAll('.wc-mw, .wc-ms-glass, .wc-ms, .wc-ms-kept, .wc-ms-rest[data-out], .wc-mate, .wc-mate-sign, .wc-map-home, .wc-rbox:not([data-going]), .wc-pane-map > .wc-pane-close, .wc-pane-map > .wc-pane-btn, .wc-pane-map > .wc-pane-head, .wc-pane-map .wc-pane-title')].filter(on);
      const say = (e: Element): string => `${e.className} ${(e.textContent ?? '').slice(0, 20)}`;
      const out: string[] = [];
      all.forEach((e, i) => {
        const a = e.getBoundingClientRect();
        const mine = e.matches('.wc-mw, .wc-ms-glass, .wc-ms, .wc-ms-kept, .wc-ms-rest');
        if (mine) {
          const r = e.matches('.wc-ms-rest') ? { left: 0, top: 0, right: innerWidth, bottom: innerHeight } : map;
          if (a.left < r.left || a.top < r.top || a.right > r.right + 0.5 || a.bottom > r.bottom + 0.5) out.push(`${say(e)} is not inside`);
        }
        for (const f of all.slice(i + 1)) {
          if (!mine && !f.matches('.wc-mw, .wc-ms-glass, .wc-ms, .wc-ms-kept, .wc-ms-rest')) continue;
          const b = f.getBoundingClientRect();
          // (What lies on a side is not on it.)
          if (a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5) out.push(`${say(e)} meets ${say(f)}`);
        }
      });
      return out;
    });
  await expect.poll(bad, { message: when, timeout: 5000 }).toEqual([]);
}

/** Notes as another device would have left them. */
export const putNotes = (page: Page, notes: { room: number; text: string; pin?: string; color?: number; at?: number; key?: object }[]): Promise<void> =>
  page.evaluate(
    async (notes) => {
      const at = (p: string): Promise<Record<string, any>> => import(/* @vite-ignore */ p);
      const { openWebcockpitDb } = await at('/src/core/db.ts');
      const db = (await openWebcockpitDb()) as IDBDatabase;
      const t = db.transaction('mapNotes', 'readwrite');
      t.objectStore('mapNotes').put({ notes, gone: [] }, 'notes');
      await new Promise((r) => (t.oncomplete = r));
      db.close();
    },
    notes.map((n, i) => ({ uid: `u${String(i).padStart(4, '0')}`, at: n.at ?? 1000 + i, text: n.text, pin: n.pin ?? 'note', color: n.color ?? 0xffb400, ...(n.key ?? roomKey(map, n.room)) })).sort((a, b) => (a.uid < b.uid ? -1 : 1)),
  );
