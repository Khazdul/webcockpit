// The menu bar and its popups without a window: what is painted, and when,
// and the keys.

import { beforeEach, expect, it, vi } from 'vitest';
import { SettingsStore } from '../../src/settings/store';
import { existsSync } from 'node:fs';
import { FONTS, fontChoices } from '../../src/theme/fonts';
import { fontFiles, lookOf, mixOklab } from '../core/look';
import { Bar, type BarButton } from '../core/ui/bar';
import { ExitPopup } from '../core/ui/bar-popups';
import { Popup } from '../core/ui/popup';
import { SettingsPopup } from '../core/ui/settings-popup';
import { Ui } from '../core/ui/ui';

const painted: string[] = [];
Object.assign(globalThis, {
  host: {
    measure: (_f: string, _b: boolean, _i: boolean, size: number, track: number, t: string) => t.length * (size * 0.60205 + track),
    sheet: (id: string) => painted.push(id),
    unsheet: (id: string) => painted.push(`-${id}`),
  },
});

const setup = () => {
  const store = new SettingsStore({ win: null });
  const ui = new Ui(() => {});
  const kept: number[][] = [];
  const pressed: BarButton[] = [];
  const bar = new Bar({
    store, shown: () => true, clock: () => null, profile: () => 'default', capture: () => '',
    place: () => ({ right: 1200, y: 1031, h: 20, top: 1026, foot: 1056, cw: 10, notice: kept.at(-1)![1]! > 0 }),
    keep: (...k) => kept.push(k),
    open: () => (ui.top instanceof Popup ? ui.top.id : null),
    press: (b) => pressed.push(b), reconnect: () => {},
  }, ui);
  ui.always(bar);
  bar.measure();
  ui.resize(1716, 1056, 2);
  ui.flush();
  return { store, ui, bar, kept, pressed };
};
beforeEach(() => void (painted.length = 0));

it('mixes as the browser and has the window\'s own defaults', () => {
  expect(mixOklab('#ff0000', '#0000ff', 50)).toBe('#8c53a2');
  const l = lookOf(new SettingsStore({ win: null }).get());
  // app/src/look.rs starts with these.
  expect([l.size, l.input, l.fg, l.bg, l.boldFg, l.ansi[1], l.scrollback]).toEqual([17, 0xf6b345, 0xc0c0c0, 0, 0xffffff, 0x800000, 20_000]);
  // and app/src/font.rs with Hack's sizes.
  expect([l.padding, l.blink, l.autosuggest]).toEqual([0, false, false]);
  expect(l.font).toEqual({ regular: [], bold: [], advance: 1233 / 2048, block: 2442 / 2048, margin: 0.5 });
});

it('gives a family as files that are there, its special faces first', () => {
  for (const id of fontChoices()) {
    const f = fontFiles(FONTS[id]);
    for (const n of [...f.regular, ...f.bold]) expect(existsSync(`public/fonts/${n}`), n).toBe(true);
  }
  // A bold that lacks the block borrows it.
  expect(fontFiles(FONTS.agave).bold).toEqual(expect.arrayContaining(['Agave-Bold.woff2', 'Agave-Regular.woff2']));
});

it('paints the bar only when it shows something else', () => {
  const { ui, bar, kept, pressed } = setup();
  expect(painted).toEqual(['bar']);
  bar.clock();
  bar.link(40, false);
  bar.state('connecting');
  bar.state('playing');
  bar.link(38, false);
  ui.flush();
  expect(painted).toEqual(['bar']);
  bar.link(900, true);
  ui.flush();
  expect(painted).toEqual(['bar', 'bar']);
  expect(kept.at(-1)).toEqual([21, 0]);
  bar.state('disconnected');
  expect(kept.at(-1)).toEqual([21, 31]);
  ui.mouse('down', 1187, 1041, 1);
  expect(pressed).toEqual(['exit']);
  bar.state('connecting');
});

it('Exit takes stars and Y, and Esc closes it', async () => {
  const { store, ui, bar } = setup();
  const did: unknown[] = [];
  const h = { rateable: () => true, rating: async () => 2, rate: async (n: number) => void did.push(n), exit: () => did.push('exit') };
  ui.push(new ExitPopup(ui, bar, store, h));
  ui.key('Escape', '');
  expect(ui.top).toBeUndefined();
  ui.push(new ExitPopup(ui, bar, store, h));
  ui.key('4', '4');
  ui.key('Y', 'y');
  await vi.waitFor(() => expect(did).toEqual([4, 'exit']));
});

it('Settings goes by the keys', () => {
  const { store, ui, bar } = setup();
  ui.push(new SettingsPopup(ui, bar, store, { isOn: () => true, setOn: () => {} } as never, { imported: false, line: '', note: { text: '', fail: false } } as never, { get: () => false, set: () => {} }));
  const keys = (...names: string[]): void => names.forEach((n) => (ui.flush(), ui.key(n, n.length === 1 ? n : '')));
  // The cross, the tabs, size, font colour, background.
  keys('Tab', 'Tab', 'Tab', 'Tab', 'ArrowRight', 'Tab', 'Tab', 'Enter', 'ArrowDown', 'Enter');
  const a = store.get().appearance;
  expect(a.size).toBe(18);
  expect(a.fg).not.toBe('#c0c0c0');
  // Nothing is painted twice.
  ui.flush();
  const at = painted.length;
  ui.flush();
  expect(painted.length).toBe(at);
  keys('Escape');
  expect(ui.top).toBeUndefined();
});

it('leaving with the stars it had saves the run too: it may be a later one of a saved evening', async () => {
  const { store, ui, bar } = setup();
  const did: string[] = [];
  ui.push(new ExitPopup(ui, bar, store, {
    rateable: () => true, rating: async () => 4, rate: async (n) => void did.push(`rate ${n}`), exit: () => did.push('exit'),
  }));
  await Promise.resolve();
  ui.key('y', 'y');
  await vi.waitFor(() => expect(did).toEqual(['rate 4', 'exit']));
});

it('a window that is to close asks with the stars, and says when it is not to after all', async () => {
  const { store, ui, bar } = setup();
  const did: unknown[] = [];
  const h = { rateable: () => true, rating: async () => 3, rate: async (n: number) => void did.push(n), exit: () => did.push('quit'), closing: (on: boolean) => did.push(on) };
  ui.push(new ExitPopup(ui, bar, store, h));
  ui.key('Escape', '');
  expect(did).toEqual([true, false]);
  ui.push(new ExitPopup(ui, bar, store, h));
  ui.key('5', '5');
  ui.key('Enter', '\r');
  await vi.waitFor(() => expect(did).toEqual([true, false, true, 5, 'quit']));
});
