// Moving, resizing and dressing panes with the mouse, without a window.

import { beforeEach, expect, it, vi } from 'vitest';
import { floatPane } from '../../src/layout/model';
import type { PaneId } from '../../src/layout/types';
import { SettingsStore } from '../../src/settings/store';
import { Cockpit, type CockpitWire, type Pane } from '../core/cockpit';
import { frameShape, hoodEnd, hoodKeep } from '../core/ui/frame';
import { buttonBoxes } from '../core/ui/pane-buttons';

Object.assign(globalThis, {
  host: {
    measure: (_f: string, _b: boolean, _i: boolean, size: number, track: number, t: string) => t.length * (size * 0.60205 + track),
    sheet: () => {},
    unsheet: () => {},
  },
});

const names = (l: { what: string }[]): string => l.map((b) => b.what).join(' ');

it('places the buttons as the web does and drops them from the left', () => {
  const o = { framed: true, docked: false, temp: false };
  expect(buttonBoxes(40, o).map((b) => [b.what, b.x])).toEqual([['color', 28], ['border', 30], ['glass', 32], ['own', 34], ['close', 36]]);
  expect(buttonBoxes(40, { ...o, framed: false }).at(-1)).toEqual({ what: 'close', x: 37, w: 3 });
  expect(names(buttonBoxes(16, { ...o, keep: 6 }))).toBe('border glass own close');
  expect(names(buttonBoxes(8, { ...o, keep: 6 }))).toBe('own close');
  expect(names(buttonBoxes(40, { framed: false, docked: true, temp: false }))).toBe('dock own close');
  expect(names(buttonBoxes(40, { ...o, temp: true }))).toBe('close');
  // The Gear is first of all, so it goes first when there is no room.
  expect(buttonBoxes(40, { ...o, gear: true })[0]).toEqual({ what: 'gear', x: 26, w: 2 });
  expect(names(buttonBoxes(40, { framed: false, docked: true, temp: false, gear: true }))).toBe('gear dock own close');
  expect(names(buttonBoxes(18, { ...o, gear: true, keep: 6 }))).toBe('color border glass own close');
});

const setup = (border: boolean, more: Partial<Pane> = {}) => {
  const store = new SettingsStore({ win: null });
  const pressed = vi.fn();
  const dock = vi.fn();
  const said: CockpitWire[] = [];
  const c = new Cockpit(store, {}, () => {}, (w) => said.push(w), () => {}, dock);
  const pane = (id: PaneId, o: Partial<Pane> = {}): Pane => ({ id, title: () => id, render: (s) => s.hot({ x: 1, y: 0, w: 4, h: 2, go: pressed }), ...o });
  c.add(pane('comm', more));
  c.add(pane('group'));
  store.update((d) => {
    d.layout = floatPane(d.layout, 'comm', { x: 10, y: 10, w: 40, h: 14 });
    d.panes.comm = { ...d.panes.comm, border };
  });
  c.resize(170, 58, { w: 10, h: 18, dpr: 2, W: 1700, H: 1044 });
  c.flush();
  const rect = () => {
    const f = store.get().layout.floating.find((q) => q.id === 'comm');
    return f && { x: f.x, y: f.y, w: f.w, h: f.h };
  };
  const box = () => {
    const l = said.filter((w) => w[0] === 'layout').at(-1) as CockpitWire & ['layout', unknown];
    return l[1].boxes.find((b) => b.id === 'comm')!;
  };
  const mouse = (what: 'move' | 'down' | 'up', x: number, y: number): void => (c.mouse('', what, x, y), c.flush());
  const drag = (x: number, y: number, x1: number, y1: number): void => (mouse('move', x, y), mouse('down', x, y), mouse('move', x1, y1), mouse('up', x1, y1));
  const at = (w: string): string | undefined => said.filter((q) => q[0] === w).at(-1)?.[1] as string;
  return { store, c, pressed, dock, rect, box, mouse, drag, cursor: () => at('cursor') };
};
let t: ReturnType<typeof setup>;
beforeEach(() => void (t = setup(false)));

it('moves a borderless pane by its top row, over a link too, which still takes a click', () => {
  t.drag(30.5, 10.5, 35.5, 15.5);
  expect(t.rect()).toEqual({ x: 15, y: 15, w: 40, h: 14 });
  t.drag(18.5, 15.5, 13.5, 13.5);
  expect(t.rect()).toEqual({ x: 10, y: 13, w: 40, h: 14 });
  expect(t.pressed).not.toHaveBeenCalled();
  // 3 px is a click.
  t.drag(13.5, 13.5, 13.8, 13.5);
  expect(t.pressed).toHaveBeenCalledTimes(1);
  // Its second row is no title.
  t.drag(40.5, 14.5, 60.5, 20.5);
  expect(t.rect()).toEqual({ x: 10, y: 13, w: 40, h: 14 });
});

it('gives a press in the top row to the pane when the mouse stays', () => {
  const heard: string[] = [];
  t = setup(false, { render: () => {}, onMouse: (what) => (heard.push(what), true) });
  t.drag(30.5, 10.5, 30.5, 10.5);
  expect(heard.filter((h) => h !== 'move' && h !== 'leave')).toEqual(['down', 'up']);
  t.drag(30.5, 10.5, 35.5, 10.5);
  expect(heard.filter((h) => h === 'down').length).toBe(1);
  expect(t.rect()!.x).toBe(15);
});

it('resizes a borderless pane by its sides', () => {
  t.drag(49.9, 15.5, 54.9, 15.5);
  expect(t.rect()).toEqual({ x: 10, y: 10, w: 45, h: 14 });
  t.mouse('move', 10.1, 10.1);
  expect(t.cursor()).toBe('nwse');
  t.drag(30.5, 10.05, 30.5, 12.05);
  expect(t.rect()).toEqual({ x: 10, y: 12, w: 45, h: 12 });
});

it('dresses a floating pane, which is drawn so', () => {
  expect(t.box().bg).not.toBeNull();
  const press = (what: string): void => {
    const f = t.store.get().panes.comm.border;
    const b = buttonBoxes(40, { framed: f, docked: false, temp: false }).find((q) => q.what === what)!;
    t.mouse('move', 10.5 + b.x, 10.5);
    t.mouse('down', 10.5 + b.x, 10.5);
    t.mouse('up', 10.5 + b.x, 10.5);
  };
  press('glass');
  expect([t.store.get().panes.comm.glass, t.box().bg]).toEqual([false, null]);
  press('glass');
  const plain = t.box().bg;
  press('color');
  expect(t.store.get().panes.comm.color).not.toBe('black');
  expect(t.box().bg).not.toBe(plain);
  expect(t.box().content).toEqual([10, 10, 40, 14]);
  press('border');
  expect(t.box().content).toEqual([11, 11, 38, 12]);
  t.drag(20.5, 10.5, 22.5, 12.5);
  expect(t.rect()!.x).toBe(12);
  t.mouse('move', 12.5 + 37, 12.5);
  t.mouse('down', 12.5 + 37, 12.5);
  expect(t.c.isOn('comm')).toBe(false);
});

it('gives a docked pane the look of the docks instead', () => {
  const l = t.c.states().find((p) => p.id === 'group')!;
  expect(l.dock).not.toBe('float');
  // Its heading: the right dock's edge.
  let found = false;
  for (let y = 0.5; y < 57 && !found; y++) {
    for (let x = 160.5; x < 170 && !found; x++) {
      t.mouse('move', x, y);
      t.mouse('down', x, y);
      t.mouse('up', x, y);
      found = t.dock.mock.calls.length > 0;
      if (!t.c.isOn('group')) t.c.setOn('group', true);
      if (t.c.isOwn('group')) t.c.popIn('group');
      t.c.flush();
    }
  }
  expect(found).toBe(true);
  expect(t.dock.mock.calls[0]![0]).toMatchObject({ w: 20, h: 18 });
});

it('keeps a hood left of the buttons, gives a map the frame to its band', () => {
  const c = { w: 10, h: 18, dpr: 2 };
  const wide = frameShape({ x: 40, y: 36, w: 520, h: 216 }, 'Comm', c, 12);
  expect(wide.plate!.x0 + wide.plate!.x1).toBe(wide.fw);
  const mid = frameShape({ x: 40, y: 36, w: 240, h: 216 }, 'Comm', c, 12);
  expect(hoodEnd(mid)).toBeLessThanOrEqual(120);
  expect(mid.plate!.x0).toBeGreaterThan(0);
  // Narrow: the buttons lie over it, and only its left end stays clear.
  const small = frameShape({ x: 40, y: 36, w: 180, h: 216 }, 'Comm', c, 12);
  expect(hoodEnd(small)).toBeGreaterThan(60);
  expect(hoodKeep(small, c)).toBeLessThan(60);

  const fill = vi.fn();
  const s = setup(true, { onFill: fill });
  expect(fill).toHaveBeenLastCalledWith({ w: 400 - 4 - 10, h: 252 - 4 - 10 });
  expect(s.box().content).toEqual([10.7, 10 + 7 / 18, 38.6, 238 / 18]);
});
