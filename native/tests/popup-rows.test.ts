// In every popup of settings, at every size of text and in narrow windows: no
// word under a control, and none that touches one.

import { beforeEach, expect, it } from 'vitest';
import type { PaneId } from '../../src/layout/types';
import { SettingsStore } from '../../src/settings/store';
import { FONT_SIZE_MAX, FONT_SIZE_MIN } from '../../src/settings/types';
import { Cockpit } from '../core/cockpit';
import { theFog, type FogKeeper } from '../core/fog/keeper';
import { LAB, type Lab, type MapStyle } from '../core/lab';
import { lab } from '../core/lab-now';
import { MapFiles } from '../core/map-files';
import { QUALITIES } from '../core/map3d/levels';
import { Bar } from '../core/ui/bar';
import { PanesPopup } from '../core/ui/bar-popups';
import { GEAR_IDS, GearPopup } from '../core/ui/gear-popups';
import type { Popup } from '../core/ui/popup';
import { SettingsPopup } from '../core/ui/settings-popup';
import type { Rect } from '../core/ui/svg';
import { Ui } from '../core/ui/ui';

const EACH = 0.60205;
Object.assign(globalThis, { host: { measure: (_f: string, _b: boolean, _i: boolean, size: number, track: number, t: string) => t.length * (size * EACH + track), sheet: () => {}, unsheet: () => {} } });
beforeEach(() => lab.update(structuredClone(LAB) as Lab));

const H = 6000;
const setup = (W: number, size: number) => {
  const store = new SettingsStore({ win: null });
  store.update({ appearance: { size } });
  const cockpit = new Cockpit(store, {}, () => {}, () => {}, () => {}, () => {}, GEAR_IDS);
  for (const id of GEAR_IDS as readonly PaneId[]) cockpit.add({ id, title: () => id, render: () => {} });
  cockpit.resize(Math.floor(W / 10), Math.floor(H / 18), { w: 10, h: 18, dpr: 2, W, H });
  cockpit.flush();
  const ui = new Ui(() => {});
  const files = new MapFiles(() => Promise.reject(new Error('none')), () => {}, () => {});
  const bar = new Bar({ store, shown: () => false, clock: () => null, profile: () => '', capture: () => '', place: () => null, keep: () => {}, open: () => null, press: () => {}, reconnect: () => {} }, ui);
  ui.resize(W, H, 2);
  bar.anchor = () => ({ left: W - 200, top: H - 30, right: W - 170 });
  const line = { get: () => false, set: () => {} };
  return {
    settings: () => new SettingsPopup(ui, bar, store, files, line, line),
    gear: (id: PaneId) => new GearPopup(ui, bar, id, { store, cockpit, files, look: { name: 'Ole', told: true, open: () => {} } }),
    panes: () => new PanesPopup(ui, bar, store, cockpit),
    press: (p: Popup, id: string): void => {
      const h = p.draw({ w: W, h: H, dpr: 2 }).hots.find((q) => q.id === id)!;
      h.press!(h.rect.x + 1, h.rect.y + 1, 1);
    },
    faults: (p: Popup): string[] => faults(p.draw({ w: W, h: H, dpr: 2 })),
  };
};
interface Word { t: string; x: number; y: number; w: number; size: number }
const words = (svg: string): Word[] =>
  [...svg.matchAll(/<text x="([\d.-]+)[^"]*" y="([\d.-]+)" ([^>]*)>([^<]*)<\/text>/g)].map(([, x, y, more, t]) => {
    const size = Number(/font-size="([\d.]+)"/.exec(more!)![1]);
    const track = Number(/letter-spacing="([\d.-]+)"/.exec(more!)?.[1] ?? 0);
    const plain = t!.replace(/&\w+;/g, '_');
    return { t: plain, x: Number(x), y: Number(y), w: plain.length * (size * EACH + track) - track, size };
  });
function faults({ sheets, hots }: ReturnType<Popup['draw']>): string[] {
  const { svg } = sheets.find((s) => s.id === 'popup')!;
  const box = hots.find((h) => h.id === 'popup')!.rect;
  // (A row that is pressed as a whole holds its own words.)
  const controls = hots.filter((h) => h.id !== 'popup' && !h.id.startsWith('bar') && h.rect.w < box.w - 4 && h.rect.y >= box.y);
  const out: string[] = [];
  // (The sample of the game text is cut at its own edge.)
  for (const a of words(svg.replace(/<g clip-path[^>]*>.*?<\/g>/gs, (g) => (g.includes('Tall beeches') ? '' : g)))) {
    // What is seen of the letters: from their height to a little under the line.
    const [top, foot] = [a.y - 0.7 * a.size, a.y + 0.1 * a.size];
    if (a.x + a.w > box.x + box.w) out.push(`"${a.t}" goes out of the popup`);
    for (const { id, rect: r } of controls) {
      const air = 0.4 * a.size;
      const inside = (q: Rect): boolean => a.x >= q.x - 0.5 && a.x + a.w <= q.x + q.w + 0.5;
      if (foot <= r.y || top >= r.y + r.h || inside(r)) continue;
      // (Those that touch are cells of one control.)
      if (controls.some((c) => c.rect !== r && Math.abs(c.rect.y - r.y) < 1 && inside(c.rect))) continue;
      if (a.x < r.x + r.w && a.x + a.w > r.x - air) out.push(`"${a.t}" at ${id}`);
    }
  }
  return out;
}

const SIZES = [FONT_SIZE_MIN, 14, 18, 24, FONT_SIZE_MAX];
const WIDTHS = [1400, 800, 560];
const all = (W: number, each: (t: ReturnType<typeof setup>) => string[]): string[] =>
  SIZES.flatMap((size) => each(setup(W, size)).map((f) => `${W}/${size} ${f}`));

it.each(WIDTHS)("the map's settings, in both popups, whatever is chosen: %d wide", (W) => {
  const found = all(W, (t) => {
    const s = t.settings();
    t.press(s, 'tab-mapper');
    const g = t.gear('map' as PaneId);
    const out: string[] = [];
    for (const style of ['land', 'flat'] as MapStyle[]) {
      for (const quality of QUALITIES) {
        lab.update({ map: { style, quality } });
        out.push(...t.faults(s), ...t.faults(g));
      }
    }
    for (const page of ['layers', 'tiles']) for (const p of [s, g]) (t.press(p, `map-page-${page}`), out.push(...t.faults(p)));
    return out;
  });
  expect([...new Set(found)]).toEqual([]);
});
it.each(WIDTHS)('the fog with its buttons, and when it asks: %d wide', (W) => {
  theFog.it = { name: 'Gittan', count: 1234, all: false, line: 'Gittan: 1 234 rooms, 5 %.' } as unknown as FogKeeper;
  lab.update({ map: { fog: true } });
  const found = all(W, (t) => {
    const g = t.gear('map' as PaneId);
    const out = t.faults(g);
    t.press(g, 'fog-ask');
    out.push(...t.faults(g));
    t.press(g, 'fog-keep');
    return out;
  });
  theFog.it = null;
  expect([...new Set(found)]).toEqual([]);
});
it.each(WIDTHS)("the other tabs and the other panes' popups: %d wide", (W) => {
  const found = all(W, (t) => {
    const s = t.settings();
    const out: string[] = [];
    for (const tab of ['appearance', 'text', 'docks', 'weather']) {
      t.press(s, `tab-${tab}`);
      out.push(...t.faults(s).map((f) => `${tab}: ${f}`));
    }
    for (const id of GEAR_IDS as readonly PaneId[]) out.push(...t.faults(t.gear(id)).map((f) => `${id}: ${f}`));
    return [...out, ...t.faults(t.panes()).map((f) => `panes: ${f}`)];
  });
  expect([...new Set(found)]).toEqual([]);
});
it('six buttons that do not fit beside their name go under it, over all of the width', () => {
  const t = setup(1400, 14);
  const hots = t.gear('map' as PaneId).draw({ w: 1400, h: H, dpr: 2 }).hots;
  const cells = hots.filter((h) => /^map-quality-\d$/.test(h.id)).map((h) => h.rect);
  const switchOf = (id: string): Rect => hots.find((h) => h.id === id)!.rect;
  const last = cells.at(-1)!;
  expect(cells.length).toBe(6);
  // (Less its edge.)
  expect(Math.abs(last.x + last.w + 1 - switchOf('fog').x - switchOf('fog').w)).toBeLessThan(0.1);
  expect(Math.abs(cells[0]!.x - 1 - hots.find((h) => h.id === 'map-style-land')!.rect.x)).toBeLessThan(0.1);
  // The switches stand in columns.
  expect(switchOf('map-search').x).toBeCloseTo(switchOf('map-grid').x, 3);
  expect(switchOf('map-pins').x).toBeCloseTo(switchOf('map-grey').x, 3);
  // The pane itself is shown and hidden in the panes' menu, not here.
  expect(hots.some((h) => h.id === 'map')).toBe(false);
  expect(t.panes().draw({ w: 1400, h: H, dpr: 2 }).hots.some((h) => h.id === 'pane-map')).toBe(true);
});
