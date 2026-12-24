// The pictures over a popup are sheets of their own: none past the edge of what shows.

import { expect, it } from 'vitest';
import type { PaneId } from '../../src/layout/types';
import { SettingsStore } from '../../src/settings/store';
import { Cockpit } from '../core/cockpit';
import { MapFiles } from '../core/map-files';
import { Bar } from '../core/ui/bar';
import { GEAR_IDS } from '../core/ui/gear-popups';
import { SettingsPopup } from '../core/ui/settings-popup';
import { Ui } from '../core/ui/ui';

const wide = (_f: string, _b: boolean, _i: boolean, size: number, track: number, t: string): number => t.length * (size * 0.60205 + track);
Object.assign(globalThis, { host: { measure: wide, sheet: () => {}, unsheet: () => {} } });

it('cuts the tilesets to the popup, wherever Mapper is scrolled', () => {
  const [W, H] = [900, 480];
  const store = new SettingsStore({ win: null });
  const cockpit = new Cockpit(store, {}, () => {}, () => {}, () => {}, () => {}, GEAR_IDS);
  cockpit.add({ id: 'map' as PaneId, title: () => 'map', render: () => {} });
  cockpit.resize(Math.floor(W / 10), Math.floor(H / 18), { w: 10, h: 18, dpr: 2, W, H });
  cockpit.flush();
  const ui = new Ui(() => {});
  const files = new MapFiles(() => Promise.reject(new Error('none')), () => {}, () => {});
  const bar = new Bar({ store, shown: () => false, clock: () => null, profile: () => '', capture: () => '', place: () => null, keep: () => {}, open: () => null, press: () => {}, reconnect: () => {} }, ui);
  ui.resize(W, H, 2);
  bar.anchor = () => ({ left: W - 200, top: H - 30, right: W - 170 });
  const p = new SettingsPopup(ui, bar, store, cockpit, files, { get: () => false, set: () => {} });
  ui.push(p);
  const draw = () => p.draw({ w: W, h: H, dpr: 2 } as Parameters<SettingsPopup['draw']>[0]);
  for (const id of ['tab-mapper', 'map-page-tiles']) {
    const tab = draw().hots.find((h) => h.id === id)!;
    tab.press!(tab.rect.x + 1, tab.rect.y + 1, 1);
  }
  let seen = 0;
  for (let i = 0; i < 30; i++) {
    const { sheets, hots } = draw();
    const box = hots.find((h) => h.id === 'popup')!;
    const pics = sheets.find((s) => s.id === 'popup-tiles');
    if (pics) {
      seen++;
      expect(pics.rect.y).toBeGreaterThanOrEqual(box.rect.y);
      expect(pics.rect.y + pics.rect.h).toBeLessThanOrEqual(box.rect.y + box.rect.h);
    }
    box.wheel!(2, 0, 0);
  }
  expect(seen).toBeGreaterThan(3);
});
