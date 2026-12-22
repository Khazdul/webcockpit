// The panes' own settings: the popup beside its pane, and the colours.

import { beforeEach, expect, it } from 'vitest';
import type { PaneId } from '../../src/layout/types';
import { SettingsStore } from '../../src/settings/store';
import { Cockpit } from '../core/cockpit';
import { Bar } from '../core/ui/bar';
import { PanesPopup } from '../core/ui/bar-popups';
import { LayoutDialog } from '../core/ui/layout-dialog';
import { GEAR_IDS, GearPopup } from '../core/ui/gear-popups';
import { fromHsv, toHsv } from '../core/ui/pickers';
import { roomBox } from '../core/ui/room-box';
import { Ui } from '../core/ui/ui';

const sheets = new Map<string, { x: number; y: number; w: number; h: number; svg: string }>();
Object.assign(globalThis, {
  host: {
    measure: (_f: string, _b: boolean, _i: boolean, size: number, track: number, t: string) => t.length * (size * 0.60205 + track),
    sheet: (id: string, _z: number, _hit: boolean, x: number, y: number, w: number, h: number, _d: number, _o: number, svg: string) => sheets.set(id, { x, y, w, h, svg }),
    unsheet: (id: string) => sheets.delete(id),
  },
});

const drawn: PaneId[] = [];
const setup = () => {
  sheets.clear();
  const store = new SettingsStore({ win: null });
  const cockpit = new Cockpit(store, {}, () => {}, () => {}, () => {}, () => {}, GEAR_IDS);
  for (const id of ['map', 'group', 'character', 'comm'] as PaneId[]) cockpit.add({ id, title: () => id, render: () => void drawn.push(id) });
  cockpit.resize(170, 58, { w: 10, h: 18, dpr: 2, W: 1700, H: 1044 });
  cockpit.flush();
  const ui = new Ui(() => {});
  const bar = new Bar({ store, shown: () => false, clock: () => null, profile: () => '', capture: () => '', place: () => null, keep: () => {}, open: () => null, press: () => {}, reconnect: () => {} }, ui);
  ui.resize(1700, 1044, 2);
  const open = (pane: PaneId, shared = false): GearPopup => {
    const p = new GearPopup(ui, bar, pane, { store, cockpit, shared });
    ui.clear();
    ui.push(p);
    ui.flush();
    return p;
  };
  // (After every call from the window what has changed is drawn.)
  const key = (name: string, text = ''): void => (ui.key(name, text), ui.flush());
  /** Goes to a control by the keys. */
  const go = (id: string): void => {
    for (let i = 0; i < 60; i++) {
      key('Tab');
      if ((ui.top as GearPopup).ringed(id)) return;
    }
    throw new Error(`no ${id}`);
  };
  const panes = (): PanesPopup => {
    const p = new PanesPopup(ui, bar, store, cockpit);
    ui.push(p);
    ui.flush();
    return p;
  };
  return { store, cockpit, ui, open, go, key, panes };
};
let t: ReturnType<typeof setup>;
beforeEach(() => void (t = setup()));

it('stands beside its pane, toward the game', () => {
  const { pane, game } = t.cockpit.gearPlace('group')!;
  expect(pane.x).toBeGreaterThan(game.x);
  const p = t.open('group');
  const s = sheets.get('popup')!;
  // (Its picture has 40 px of room for the shadow, 30 over it.)
  expect(s.x + s.w - 40).toBeLessThanOrEqual(pane.x);
  expect(Math.round(s.y + 30)).toBe(Math.round(Math.max(4, pane.y)));
  expect(p.stands).toBe(true);
  t.cockpit.setOn('group', false);
  t.cockpit.flush();
  expect(p.stands).toBe(false);
});

it('changes what it says, by the keys', () => {
  t.open('group');
  t.go('Fight card');
  t.key('Enter');
  expect(t.store.get().group.fight).toBe(true);
  // The pane is drawn again, and no other.
  drawn.length = 0;
  t.cockpit.flush();
  expect(drawn).toEqual(['group']);
  t.go('Away members');
  t.key('ArrowRight');
  expect(t.store.get().group.away).toBe('dim');
});

it('offers the others’ looks only where there is a service to ask', () => {
  const text = (): string => sheets.get('popup')!.svg;
  t.open('character');
  expect(text()).not.toContain('looks');
  t.open('character', true);
  expect(text()).toContain('looks');
});

it('gives a bar a colour: a swatch, one of your own, and Auto again', () => {
  const p = t.open('group');
  const hp = (): string => t.store.get().group.colors.hp;
  t.go('vital-hp');
  t.key('Enter');
  t.key('Home');
  t.key('ArrowDown');
  t.key('Enter');
  expect(hp()).toBe('#4aa3df');
  expect(p.float).toBeNull();
  t.key('ArrowDown');
  t.key('ArrowDown');
  t.key('ArrowDown');
  t.key('Enter');
  for (const c of '#123456') t.key(c, c);
  expect(hp()).toBe('#123456');
  t.key('Escape');
  expect([p.float, t.ui.top]).toEqual([null, p]);
  t.key('Enter');
  t.key('End');
  t.key('ArrowDown');
  t.key('Enter');
  expect(hp()).toBe('auto');
});

it('mixes colours there and back', () => {
  for (const c of ['#000000', '#ffffff', '#ff0000', '#12ab9f', '#c46fd2', '#7f7f80']) expect(fromHsv(toHsv(c))).toBe(c);
});

it('draws a room in the size chosen, inside the window', () => {
  const info = { name: 'A Hill', desc: 'word '.repeat(400), exits: 'Exits: north.', note: 'one\ntwo' };
  const at = (hoverSize: 'small' | 'large', w = 1700) => {
    t.store.update({ mapper: { hoverSize } });
    return roomBox(info, t.store.get(), w - 10, 500, { w, h: 600, dpr: 2 });
  };
  const [small, large] = [at('small'), at('large')];
  expect(small.area.w).toBeLessThan(large.area.w);
  expect(large.area.x + large.area.w).toBeLessThanOrEqual(1696);
  expect(large.area.h).toBeLessThanOrEqual(592);
  expect(large.toString()).toContain('…');
  expect(large.toString()).toContain('two');
});

it('saves, renames, replaces and deletes a layout of your own', () => {
  const p = t.panes();
  const { store, ui, key, go } = t;
  const type = (s: string): void => [...s].forEach((c) => key(c.toUpperCase(), c));
  const names = (): string[] => store.get().savedLayouts.map((l) => l.name);
  const asked = (): boolean => ui.top instanceof LayoutDialog;
  go('save');
  key('Enter');
  expect(asked() && sheets.has('popup') && sheets.has('dialog-veil')).toBe(true);
  // A name that is not one is refused, and the question stands.
  type('default');
  key('Enter');
  expect(asked()).toBe(true);
  expect(names()).toEqual([]);
  key('Ctrl+A');
  type('one');
  key('Enter');
  expect(ui.top).toBe(p);
  expect(names()).toEqual(['one']);
  expect(p.ringed('saved-0')).toBe(true);
  // The row's buttons are beside it, by the arrows. The old name is chosen: typing replaces it.
  key('ArrowRight');
  key('Enter');
  type('first');
  key('Enter');
  expect(names()).toEqual(['first']);
  for (const n of ['two', 'three']) {
    go('save');
    key('Enter');
    type(n);
    key('Enter');
  }
  // A fourth takes the place of one.
  t.cockpit.setOn('group', false);
  go('save');
  key('Enter');
  key('2', '2');
  expect(names()).toEqual(['first', 'two', 'three']);
  expect(store.get().savedLayouts.map((l) => l.panes.group.on)).toEqual([true, false, true]);
  // Only a yes deletes.
  for (const [k, left] of [['Enter', 3], ['x', 3], ['y', 2]] as const) {
    go('delete-1');
    key('Enter');
    expect(asked()).toBe(true);
    key(k, k === 'Enter' ? '' : k);
    expect(asked()).toBe(false);
    expect(names().length).toBe(left);
  }
  expect(names()).toEqual(['first', 'three']);
});

it('Comm shows what its rows say', () => {
  t.open('comm');
  t.go('tales');
  t.key('Enter');
  expect(t.store.get().comm.filters.tales).toBe(false);
  t.key('Enter');
  expect('tales' in t.store.get().comm.filters).toBe(false);
  t.go('window');
  t.key('ArrowRight');
  expect(t.store.get().comm.chatWindow).toBe(60);
});
