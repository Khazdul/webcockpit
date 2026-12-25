// Moving panes with the mouse: where they land, and the docks' boundaries.

import { beforeEach, expect, it, vi } from 'vitest';
import { type PaneId, scriptPaneId } from '../../src/layout/types';
import { floatPane, splitPane } from '../../src/layout/model';
import { SettingsStore } from '../../src/settings/store';
import { Cockpit } from '../core/cockpit';

Object.assign(globalThis, { host: { measure: (_f: string, _b: boolean, _i: boolean, size: number, _k: number, t: string) => t.length * size * 0.6, sheet: () => {}, unsheet: () => {} } });

const IDS: PaneId[] = ['character', 'map', 'group', 'timers', 'comm', 'ui'];
let store: SettingsStore;
let cockpit: Cockpit;
let drawn: PaneId[];

beforeEach(() => {
  drawn = [];
  store = new SettingsStore({ win: null });
  cockpit = new Cockpit(store, {}, () => {}, () => {}, () => {}, () => {}, new Set());
  for (const id of IDS) cockpit.add({ id, title: () => id, render: () => void drawn.push(id) });
  const { layout, panes } = store.get();
  store.update({ layout: splitPane(layout, 'timers', 'group', 'game'), panes: { ...panes, timers: { ...panes.timers, on: true } } });
  cockpit.resize(170, 58, { w: 10, h: 18, dpr: 1, W: 1700, H: 1044 });
  cockpit.flush();
});

const box = (id: PaneId) => cockpit['boxes'].find((b) => b.id === id)!.rect;
/** The dock's right side as `a (b | c) d`, a column a line. */
const shape = (): string[] => store.get().layout.docks.right.tracks.map((t) => t.items.map((i) => ('parts' in i ? `(${i.parts.map((p) => p.panes.map((q) => q.id).join(' ')).join(' | ')})` : i.id)).join(' '));
const drag = (from: [number, number], to: [number, number], shift = false): void => {
  cockpit.mouse('', 'move', ...from);
  cockpit.mouse('', 'down', ...from);
  cockpit.mouse('', 'move', ...to, shift);
  cockpit.flush();
  cockpit.mouse('', 'up', ...to, shift);
  cockpit.flush();
};
const title = (id: PaneId): [number, number] => [box(id).x + 3, box(id).y + 0.5];
const middle = (id: PaneId): [number, number] => [box(id).x + box(id).w / 2, box(id).y + box(id).h / 2];

it('puts a pane before or after the one it is dropped on', () => {
  const b = box('map');
  drag(title('comm'), [b.x + b.w / 2, b.y + 1]);
  expect(shape()[0]).toMatch(/^character \(group \| timers\) comm map ui$/);
});

it('splits the pane whose side toward the game it is dropped on', () => {
  const b = box('map');
  drag(title('comm'), [b.x + 1, b.y + b.h / 2]);
  expect(shape()[0]).toMatch(/^character \(group \| timers\) \(map \| comm\) ui$/);
});

it('makes a third part beside one of a split', () => {
  const b = box('timers');
  drag(title('character'), [b.x + 0.5, b.y + b.h / 2]);
  expect(shape()[0]).toContain('(group | timers | character)');
});

it('makes a new column at the screen edge and at the game', () => {
  drag(title('comm'), [169, 20]);
  expect(shape()[0]).toBe('comm');
  expect(shape()).toHaveLength(2);
  const x = box('timers').x;
  drag(title('character'), [x - 1, 30]);
  expect(shape()).toHaveLength(3);
  expect(shape()[2]).toBe('character');
});

it('floats with Shift, and docks a floating pane again', () => {
  drag(title('comm'), middle('map'), true);
  expect(store.get().layout.floating.map((f) => f.id)).toContain('comm');
  drag(title('comm'), [box('character').x + 25, box('character').y + 0.2]);
  expect(store.get().layout.floating.map((f) => f.id)).not.toContain('comm');
});

it('opens a hidden dock at the screen edge', () => {
  drag(title('comm'), [0.5, 20]);
  expect(store.get().layout.docks.left.tracks[0]!.items).toMatchObject([{ id: 'comm' }]);
});

it('moves the boundaries of parts, columns and the dock', () => {
  const [g, t] = [box('group'), box('timers')];
  drag([g.x, g.y + 3], [g.x - 5, g.y + 3]);
  expect([box('group').w, box('timers').w]).toEqual([g.w + 5, t.w - 5]);

  drag(title('comm'), [169, 20]);
  const [comm, map] = [box('comm'), box('map')];
  drag([comm.x, 20.5], [comm.x + 4, 20.5]);
  expect([box('comm').w, box('map').w]).toEqual([comm.w - 4, map.w + 4]);
  expect(box('map').x).toBe(map.x);

  const all = box('comm').w + box('map').w;
  const x = box('map').x;
  drag([x - 0.5, 20.5], [x - 10.5, 20.5]);
  expect(box('comm').w + box('map').w).toBe(all + 10);
});

it('moves the boundary between a pane and a split', () => {
  const [c, g, t] = [box('character'), box('group'), box('timers')];
  drag([g.x + 5, g.y], [g.x + 5, g.y + 1]);
  expect([box('character').h, box('group').h, box('timers').h]).toEqual([c.h + 1, g.h - 1, t.h - 1]);
});

it('draws a pane again that only moved', () => {
  const m = box('character');
  drawn = [];
  drag(title('comm'), [169, 20]);
  expect(box('character').w).toBe(m.w);
  expect(box('character').x).not.toBe(m.x);
  expect(drawn).toContain('character');
});

it('gives a sideways wheel, or one with Shift, to a script’s pane only', () => {
  const got: unknown[] = [];
  const id = scriptPaneId('almanac', 'main');
  const wheel = (dx: number, dy: number) => (got.push([dx, dy]), false);
  cockpit.add({ id, title: () => id, render: () => {}, onWheel: wheel });
  cockpit['panes'].get('map')!.onWheel = wheel;
  cockpit.place(id, { dock: 'right', rows: 8, cols: 30 });
  cockpit.flush();
  for (const p of [id, 'map' as PaneId]) {
    cockpit.wheel('', ...middle(p), 3, 0);
    cockpit.wheel('', ...middle(p), 0, 3, true);
  }
  expect(got).toEqual([[3, 0], [3, 0], [0, 3]]);
});

it('sends a pane that is turned on again to the window anew', () => {
  const sent: unknown[][] = [];
  Object.assign(cockpit, { out: (w: unknown[]) => void sent.push(w) });
  cockpit.setOn('map', false);
  cockpit.flush();
  cockpit.setOn('map', true);
  cockpit.flush();
  expect(sent.filter((w) => w[0] === 'pane' && w[1] === 'map')).toHaveLength(1);
});

it('opens the panes\' own windows with the game view, not over the start page', () => {
  const said: unknown[][] = [];
  cockpit = new Cockpit(store, { map: { cols: 60, rows: 20 } }, () => {}, (w) => void said.push(w as unknown[]), () => {}, () => {}, new Set());
  for (const id of IDS) cockpit.add({ id, title: () => id, render: () => {} });
  cockpit.waitOwn(true);
  cockpit.resize(170, 58, { w: 10, h: 18, dpr: 1, W: 1700, H: 1044 });
  cockpit.flush();
  const own = (): string[] => (said.filter((w) => w[0] === 'layout').at(-1)![1] as { boxes: { id: string; win: boolean }[] }).boxes.filter((b) => b.win).map((b) => b.id);
  expect(own()).toEqual([]);
  cockpit.waitOwn(false);
  cockpit.flush();
  expect(own()).toEqual(['map']);
});

it('shows the hand on the top row of a floating pane without a border, also over one with a mouse of its own', () => {
  const c = new Cockpit(store, {}, () => {}, () => {}, () => {}, () => {}, new Set());
  for (const id of IDS) c.add({ id, title: () => id, render: () => {}, ...(id === 'comm' ? { onMouse: () => true, cursorAt: () => 'text' } : {}) });
  c.resize(170, 58, { w: 10, h: 18, dpr: 1, W: 1700, H: 1044 });
  for (const id of ['comm', 'group'] as const) {
    const { layout, panes } = store.get();
    store.update({ layout: floatPane(layout, id, { x: 20, y: 10, w: 50, h: 20 }), panes: { ...panes, [id]: { ...panes[id], border: false } } });
    c.flush();
    const { content } = c['boxes'].find((b) => b.id === id)!;
    c.mouse('', 'move', content.x + 10, content.y + 0.6);
    expect(c['cursor']).toBe('grab');
    c.mouse('', 'move', content.x + 10, content.y + 3.5);
    expect(c['cursor']).toBe(id === 'comm' ? 'text' : 'default');
  }
});

it("a pane of the app's own is off and not in the settings until it is turned on", () => {
  const id = scriptPaneId('desktop', 'room');
  const before = JSON.stringify(store.get());
  cockpit.add({ id, title: () => 'Room', render: () => void drawn.push(id) }, { app: { dock: 'float', rows: 10, cols: 30 } });
  cockpit.flush();
  expect(cockpit.isOn(id)).toBe(false);
  cockpit.setOn(id, false);
  expect(JSON.stringify(store.get())).toBe(before);
  expect(drawn).not.toContain(id);
  cockpit.setOn(id, true);
  cockpit.flush();
  expect(drawn).toContain(id);
  expect(box(id)).toMatchObject({ w: 32, h: 12 });
  cockpit.setOn(id, false);
  expect(cockpit.isOn(id)).toBe(false);
});

it('the map in a window of its own goes to its edges, and its button fills the screen', () => {
  const said: unknown[][] = [];
  const saved = vi.fn();
  cockpit = new Cockpit(store, { map: { cols: 60, rows: 20 }, comm: { cols: 60, rows: 20 } }, saved, (w) => void said.push(w as unknown[]), () => {}, () => {}, new Set());
  const holes: unknown[] = [];
  for (const id of IDS) cockpit.add({ id, title: () => id, render: () => {}, ...(id === 'map' ? { onFill: (s) => void holes.push(s) } : {}) });
  cockpit.resize(170, 58, { w: 10, h: 18, dpr: 1, W: 1700, H: 1044 });
  const cell = { w: 10, h: 18, dpr: 1 };
  for (const id of ['map', 'comm'] as const) cockpit.resizeOwn(id, 60, 20, cell, { w: 617, h: 371, full: false });
  cockpit.flush();
  const own = (id: string) => (said.filter((w) => w[0] === 'layout').at(-1)![1] as { boxes: { id: string; content: number[] }[] }).boxes.find((b) => b.id === id)!.content;
  expect(holes.at(-1)).toEqual({ w: 617, h: 371 });
  expect(own('map')).toEqual([0, 0, 61.7, 371 / 18]);
  expect(own('comm')).toEqual([0.5, 0, 60, 20]);

  // Its button is left of the Gear; another pane's window has none.
  const tip = () => said.filter((w) => w[0] === 'tip').at(-1)?.[4];
  cockpit.mouse('comm', 'down', 55, 0.5);
  cockpit.mouse('comm', 'up', 55, 0.5);
  expect(said.some((w) => w[0] === 'fillOwn')).toBe(false);
  cockpit.mouse('map', 'move', 55, 0.5);
  expect(tip()).toBe('Fill the screen (F11)');
  cockpit.mouse('map', 'down', 55, 0.5);
  expect(said.at(-1)).toEqual(['fillOwn', 'map']);

  // The screen's size is not the one it opens with next time.
  const times = saved.mock.calls.length;
  cockpit.resizeOwn('map', 191, 60, cell, { w: 1920, h: 1080, full: true });
  cockpit.flush();
  expect(saved.mock.calls.length).toBe(times);
  cockpit.mouse('map', 'move', 186, 0.5);
  expect(tip()).toBe('Leave the full screen (Esc or F11)');
});

it("a pane of the app's own opens docked under its neighbour where there is room, and else small", () => {
  const id = scriptPaneId('desktop', 'room');
  const at = { dock: 'float', rows: 20, cols: 46, under: 'group' } as const;
  cockpit.add({ id, title: () => 'Room', render: () => {} }, { app: at });
  cockpit.setOn(id, true);
  cockpit.flush();
  // (Group is one of two beside each other: under both.)
  expect(shape()).toEqual(['character (group | timers) desktop/room map comm ui']);

  store = new SettingsStore({ win: null });
  cockpit = new Cockpit(store, {}, () => {}, () => {}, () => {}, () => {}, new Set());
  for (const q of IDS) cockpit.add({ id: q, title: () => q, render: () => {} });
  cockpit.add({ id, title: () => 'Room', render: () => {} }, { app: at });
  cockpit.resize(90, 31, { w: 10, h: 19, dpr: 1, W: 900, H: 589 });
  cockpit.flush();
  cockpit.setOn(id, true);
  cockpit.flush();
  const b = box(id);
  expect(store.get().layout.floating.map((f) => f.id)).toContain(id);
  expect(b.w).toBeLessThanOrEqual(26);
  expect(b.h).toBeLessThanOrEqual(12);
});

it('a pane that has no room in a small window can stand over the text for a while', () => {
  const small = (cols: number, rows: number): void => (cockpit.resize(cols, rows, { w: 10, h: 18, dpr: 1, W: cols * 10, H: rows * 18 }), cockpit.flush());
  const { layout } = store.get();
  small(60, 26);
  expect(cockpit.size('map').cols).toBe(0);
  expect(cockpit.bring('map')).toBe(true);
  cockpit.flush();
  expect([cockpit.isLifted, cockpit.size('map').cols > 20]).toEqual([true, true]);
  // The newest lines are seen under it.
  expect(cockpit.game.y + cockpit.game.h - box('map').y - box('map').h).toBeGreaterThanOrEqual(6);
  // It is not dragged about, and the settings do not hear of it.
  drag(title('map'), [10, 20]);
  expect(store.get().layout).toEqual(layout);
  cockpit.lower();
  cockpit.flush();
  expect(cockpit.size('map').cols).toBe(0);
  small(28, 8);
  expect(cockpit.bring('map')).toBe(false);
  small(170, 58);
  expect(cockpit.bring('map')).toBe(true);
  expect(cockpit.isLifted).toBe(false);
});
