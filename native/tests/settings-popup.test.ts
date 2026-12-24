// The Settings popup as a whole: nothing outside it, its tabs in any width,
// and every row does what it says.

import { beforeEach, expect, it } from 'vitest';
import type { PaneId } from '../../src/layout/types';
import { SettingsStore } from '../../src/settings/store';
import { Cockpit } from '../core/cockpit';
import { LAB, type Lab, type MapStyle } from '../core/lab';
import { lab } from '../core/lab-now';
import { MapFiles } from '../core/map-files';
import { Bar } from '../core/ui/bar';
import { GEAR_IDS } from '../core/ui/gear-popups';
import { SettingsPopup } from '../core/ui/settings-popup';
import { Ui } from '../core/ui/ui';

const wide = (_f: string, _b: boolean, _i: boolean, size: number, track: number, t: string): number => t.length * (size * 0.60205 + track);
Object.assign(globalThis, { host: { measure: wide, sheet: () => {}, unsheet: () => {} } });

const setup = (W: number, H: number) => {
  const store = new SettingsStore({ win: null });
  const cockpit = new Cockpit(store, {}, () => {}, () => {}, () => {}, () => {}, GEAR_IDS);
  cockpit.add({ id: 'map' as PaneId, title: () => 'map', render: () => {} });
  cockpit.resize(Math.floor(W / 10), Math.floor(H / 18), { w: 10, h: 18, dpr: 2, W, H });
  cockpit.flush();
  const ui = new Ui(() => {});
  const files = new MapFiles(() => Promise.reject(new Error('none')), () => {}, () => {});
  const bar = new Bar({ store, shown: () => false, clock: () => null, profile: () => '', capture: () => '', place: () => null, keep: () => {}, open: () => null, press: () => {}, reconnect: () => {} }, ui);
  const flag = { on: false };
  const lines = { get: () => flag.on, set: (on: boolean) => void (flag.on = on) };
  ui.resize(W, H, 2);
  // (The bar stands at the window's lower edge.)
  bar.anchor = () => ({ left: W - 200, top: H - 30, right: W - 170 });
  const p = new SettingsPopup(ui, bar, store, cockpit, files, lines, lines);
  ui.push(p);
  const draw = () => p.draw({ w: W, h: H, dpr: 2 } as Parameters<SettingsPopup['draw']>[0]);
  const hot = (id: string) => draw().hots.find((h) => h.id === id);
  const press = (id: string): void => {
    const h = hot(id);
    if (!h) throw new Error(`no ${id}`);
    h.press!(h.rect.x + 1, h.rect.y + 1, 1);
  };
  const all = (): string => JSON.stringify([store.get(), lab.get(), flag.on, cockpit.isOn('map')]);
  return { store, p, draw, hot, press, all };
};
beforeEach(() => lab.update(structuredClone(LAB) as Lab));
const STYLES: MapStyle[] = ['flat', 'land', 'board', 'parchment'];
const TABS = ['appearance', 'text', 'mapper', 'docks', 'weather', 'notices'];

it('keeps all of a page inside the popup, wherever it is scrolled', () => {
  for (const [W, H] of [[1400, 860], [900, 600], [1716, 1056]] as const) {
    const t = setup(W, H);
    t.press('tab-mapper');
    for (const style of STYLES) {
      lab.update({ map: { style } });
      for (let i = 0; i < 12; i++) {
        const { sheets, hots } = t.draw();
        const box = hots.find((h) => h.id === 'popup')!.rect;
        for (const { rect: r } of [...sheets.filter((s) => !s.id.startsWith('popup') || s.id === 'popup-tiles' || s.id === 'popup-styles'), ...hots.filter((h) => /^(tile|map|fog|layers)/.test(h.id))]) {
          expect(r.y).toBeGreaterThanOrEqual(box.y);
          expect(r.y + r.h).toBeLessThanOrEqual(box.y + box.h);
          expect(r.x + r.w).toBeLessThanOrEqual(box.x + box.w);
        }
        t.p.key('PageDown', '');
      }
    }
  }
});

it('has room for its tabs in a narrow popup, and is as high whatever is chosen', () => {
  for (const W of [1400, 460, 330, 250]) {
    const t = setup(W, 700);
    const { hots } = t.draw();
    const box = hots.find((h) => h.id === 'popup')!.rect;
    const last = hots.find((h) => h.id === 'tab-notices')!.rect;
    expect(last.x + last.w).toBeLessThanOrEqual(box.x + box.w);
  }
  const t = setup(1716, 1056);
  const high = (): number => t.hot('popup')!.rect.h;
  const was = high();
  for (const tab of TABS) expect((t.press(`tab-${tab}`), high())).toBe(was);
  t.press('tab-mapper');
  for (const style of STYLES) expect((lab.update({ map: { style } }), high())).toBe(was);
});

it('shows the rows a style uses, and each row changes something', () => {
  const t = setup(1716, 2600);
  t.press('tab-mapper');
  const rows = (): string[] => ['mapbg', 'tile-shimrod-winter'].filter((id) => t.hot(id));
  expect(STYLES.map((style) => (lab.update({ map: { style } }), rows()))).toEqual([['mapbg', 'tile-shimrod-winter'], ['tile-shimrod-winter'], ['tile-shimrod-winter'], []]);
  const ids = {
    text: ['events', 'hidden-exits', 'exit-warnings', 'notes', 'autoclear', 'autosuggest', 'cursor-0', 'blink'],
    mapper: ['map-style-land', 'map-style-parchment', 'map-style-board', 'map-style-flat', 'fog', 'map', 'map-search', 'map-pins', 'tokens-0', 'npcs-0', 'hover-0', 'hover-size-2', 'tile-shimrod-winter'],
    weather: ['weather-body', 'weather-balloons', 'weather-enabled'],
    notices: ['notice-comm', 'notice-character', 'notice-group', 'notice-timers', 'notice-client', 'notices'],
  };
  for (const [tab, list] of Object.entries(ids)) {
    t.press(`tab-${tab}`);
    for (const id of list) {
      const was = t.all();
      t.press(id);
      expect(t.all(), id).not.toBe(was);
    }
  }
});

it('scrolls to what the Tab key comes to', () => {
  const t = setup(900, 500);
  t.press('tab-mapper');
  t.draw();
  for (let i = 0; i < 30; i++) {
    t.p.key('Tab', '');
    const { hots } = t.draw();
    const at = (t.p as unknown as { at: string }).at;
    if (at.startsWith('tile-') || at === 'fog') expect(hots.some((h) => h.id === at), at).toBe(true);
  }
});
