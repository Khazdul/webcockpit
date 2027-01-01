import { legacyLayout } from './legacy-defaults';
import { describe, expect, it } from 'vitest';
import { DEFAULT_BOTTOM_DESIRED } from '../../src/layout/allocate';
import {
  findFloat,
  findPane,
  floatPane,
  isNoopMove,
  isNoopNewTrack,
  movePane,
  moveToNewTrack,
  raisePane,
  resizeRect,
  setDesired,
  setFloatRect,
  setTrackSize,
  shiftBoundary,
  shiftTracks,
  shiftSplitBoundary,
  shiftParts,
  scaleSizes,
  scaleDock,
  splitPane,
  moveToNewPart,
  isNoopNewPart,
  aloneInTrack,
  togglePatch,
  lookPatch,
  nextPaneColor,
  placeScriptPane,
  wantPaneSize,
} from '../../src/layout/model';
import {
  type DockId,
  type DockItem,
  type DockState,
  type LayoutModel,
  PANE_IDS,
  type PaneId,
  builtinLayout,
  defaultLayout,
  defaultMapFloat,
  defaultStatsFloat,
  dockPanes,
  isSplit,
  normalizeDock,
  trackPanes,
} from '../../src/layout/types';
import { defaultSettings } from '../../src/settings/types';

const order = (m: LayoutModel, d: DockId) => dockPanes(m.docks[d]).map((p) => p.id);
/** The map's default floating entry (ADR 0020). */
const MAP = defaultMapFloat();
/** Statistics' default floating entry (ADR 0109). */
const STATS = defaultStatsFloat();

function everyPaneOnce(m: LayoutModel): void {
  const ids = [
    ...order(m, 'left'),
    ...order(m, 'right'),
    ...order(m, 'top'),
    ...order(m, 'bottom'),
    ...m.floating.map((f) => f.id),
  ];
  expect(ids.sort()).toEqual([...PANE_IDS].sort());
}

describe('movePane', () => {
  it('reorders within a dock (index = insertion point in the current list)', () => {
    const m = legacyLayout();
    expect(order(movePane(m, 'ui', 'right', { track: 0 }, 0), 'right')).toEqual(['ui', 'character', 'timers', 'group', 'comm']);
    expect(order(movePane(m, 'character', 'right', { track: 0 }, 5), 'right')).toEqual(['timers', 'group', 'comm', 'ui', 'character']);
    expect(order(movePane(m, 'character', 'right', { track: 0 }, 2), 'right')).toEqual(['timers', 'character', 'group', 'comm', 'ui']);
    expect(order(movePane(m, 'comm', 'right', { track: 0 }, 1), 'right')).toEqual(['character', 'comm', 'timers', 'group', 'ui']);
  });

  it('moves between docks and keeps every pane exactly once', () => {
    const m = movePane(legacyLayout(), 'group', 'left', { track: 0 }, 0);
    expect(order(m, 'left')).toEqual(['group']);
    expect(order(m, 'right')).toEqual(['character', 'timers', 'comm', 'ui']);
    everyPaneOnce(m);
    const m2 = movePane(m, 'timers', 'left', { track: 0 }, 99);
    expect(order(m2, 'left')).toEqual(['group', 'timers']);
    everyPaneOnce(m2);
  });

  it('keeps desired between side docks and resets it across axes', () => {
    let m = setDesired(legacyLayout(), { comm: 14 });
    m = movePane(m, 'comm', 'left', { track: 0 }, 0);
    expect(dockPanes(m.docks.left)[0]).toEqual({ id: 'comm', desired: 14 });
    m = movePane(m, 'comm', 'bottom', { track: 0 }, 0);
    expect(dockPanes(m.docks.bottom)[0]).toEqual({ id: 'comm', desired: DEFAULT_BOTTOM_DESIRED });
    m = movePane(m, 'comm', 'right', { track: 0 }, 0);
    expect(dockPanes(m.docks.right)[0]).toEqual({ id: 'comm', desired: 10 });
    m = movePane(m, 'comm', 'top', { track: 0 }, 0);
    expect(dockPanes(m.docks.top)[0]).toEqual({ id: 'comm', desired: DEFAULT_BOTTOM_DESIRED });
    m = setDesired(m, { comm: 40 });
    m = movePane(m, 'comm', 'bottom', { track: 0 }, 0);
    expect(dockPanes(m.docks.bottom)[0]).toEqual({ id: 'comm', desired: 40 });
    everyPaneOnce(m);
  });

  it('does not mutate its input', () => {
    const m = legacyLayout();
    const before = JSON.stringify(m);
    movePane(m, 'ui', 'bottom', { track: 0 }, 0);
    setTrackSize(m, 'right', 0, 40);
    setDesired(m, { ui: 9 });
    expect(JSON.stringify(m)).toBe(before);
  });

  it('knows a no-op move', () => {
    const m = legacyLayout();
    expect(isNoopMove(m, 'timers', 'right', { track: 0 }, 1)).toBe(true);
    expect(isNoopMove(m, 'timers', 'right', { track: 0 }, 2)).toBe(true);
    expect(isNoopMove(m, 'timers', 'right', { track: 0 }, 3)).toBe(false);
    expect(isNoopMove(m, 'timers', 'left', { track: 0 }, 0)).toBe(false);
  });

  it('finds a pane', () => {
    expect(findPane(legacyLayout(), 'comm')).toEqual({ dock: 'right', track: 0, item: 3, part: null, index: 3 });
    expect(findPane(legacyLayout(), 'map')).toBeNull();
  });
});

describe('tracks (ADR 0179; the lanes of ADR 0064)', () => {
  const lanes = (m: LayoutModel, d: DockId) => m.docks[d].tracks.map((l) => [l.size, trackPanes(l).map((p) => p.id)]);
  /** Right dock: lane 0 = character, timers, comm, ui; lane 1 (inner, 20 wide) = group. */
  const twoLanes = () => moveToNewTrack(legacyLayout(), 'group', 'right', 1, 20);

  it('moves a pane into a new lane at a lane position, with its size', () => {
    const m = twoLanes();
    expect(lanes(m, 'right')).toEqual([
      [33, ['character', 'timers', 'comm', 'ui']],
      [20, ['group']],
    ]);
    // At the screen edge (position 0).
    const e = moveToNewTrack(m, 'ui', 'right', 0, 25.6);
    expect(lanes(e, 'right')).toEqual([
      [26, ['ui']],
      [33, ['character', 'timers', 'comm']],
      [20, ['group']],
    ]);
    everyPaneOnce(e);
  });

  it('moves a pane into a lane, before an index of that lane', () => {
    const m = movePane(twoLanes(), 'timers', 'right', { track: 1 }, 0);
    expect(lanes(m, 'right')).toEqual([
      [33, ['character', 'comm', 'ui']],
      [20, ['timers', 'group']],
    ]);
    // Reordering within a lane: the index counts the moving pane.
    const r = movePane(m, 'timers', 'right', { track: 1 }, 2);
    expect(lanes(r, 'right')[1]).toEqual([20, ['group', 'timers']]);
    everyPaneOnce(r);
  });

  it('removes a lane its last pane leaves, and keeps lane order', () => {
    const m = twoLanes();
    const back = movePane(m, 'group', 'right', { track: 0 }, 2);
    expect(lanes(back, 'right')).toEqual([[33, ['character', 'timers', 'group', 'comm', 'ui']]]);
    const floated = floatPane(m, 'group', { x: 1, y: 1, w: 20, h: 8 });
    expect(lanes(floated, 'right')).toHaveLength(1);
    // Out of lane 0 into a new lane: lane 0 goes, the old lane 1 is lane 0 now.
    let only = moveToNewTrack(legacyLayout(), 'group', 'right', 1, 20);
    for (const id of ['character', 'timers', 'comm', 'ui'] as const) only = movePane(only, id, 'left', { track: 0 }, 99);
    expect(lanes(only, 'right')).toEqual([[20, ['group']]]);
    expect(lanes(only, 'left')).toEqual([[33, ['character', 'timers', 'comm', 'ui']]]);
    everyPaneOnce(only);
  });

  it('creates lane 0 at the default size when a pane enters an empty dock', () => {
    const m = movePane(legacyLayout(), 'comm', 'bottom', { track: 0 }, 0);
    expect(m.docks.bottom.tracks).toEqual([{ size: 10, items: [{ id: 'comm', desired: DEFAULT_BOTTOM_DESIRED }] }]);
    // Lane indices past the end go into the last lane.
    const t = movePane(twoLanes(), 'ui', 'right', { track: 7 }, 99);
    expect(lanes(t, 'right')[1]).toEqual([20, ['group', 'ui']]);
  });

  it('knows no-op moves into a lane and into a new lane', () => {
    const m = twoLanes();
    expect(isNoopMove(m, 'group', 'right', { track: 1 }, 0)).toBe(true);
    expect(isNoopMove(m, 'group', 'right', { track: 0 }, 0)).toBe(false);
    expect(movePane(m, 'group', 'right', { track: 1 }, 1)).toBe(m);
    // Alone in its lane: a new lane right beside it changes nothing.
    expect(isNoopNewTrack(m, 'group', 'right', 1)).toBe(true);
    expect(isNoopNewTrack(m, 'group', 'right', 2)).toBe(true);
    expect(isNoopNewTrack(m, 'group', 'right', 0)).toBe(false);
    expect(isNoopNewTrack(m, 'group', 'left', 0)).toBe(false);
    expect(moveToNewTrack(m, 'group', 'right', 2, 30)).toBe(m);
    // Not alone: a new lane beside its own lane is a real move.
    expect(isNoopNewTrack(m, 'ui', 'right', 0)).toBe(false);
    expect(isNoopNewTrack(m, 'ui', 'right', 1)).toBe(false);
  });

  it('keeps desired along the same axis across lanes and resets it across axes', () => {
    let m = setDesired(legacyLayout(), { comm: 14 });
    m = moveToNewTrack(m, 'comm', 'left', 0, 30);
    expect(dockPanes(m.docks.left)[0]).toEqual({ id: 'comm', desired: 14 });
    m = moveToNewTrack(m, 'comm', 'right', 1, 30);
    expect(m.docks.right.tracks[1]!.items[0]).toEqual({ id: 'comm', desired: 14 });
    m = moveToNewTrack(m, 'comm', 'bottom', 0, 6);
    expect(m.docks.bottom.tracks[0]).toEqual({ size: 6, items: [{ id: 'comm', desired: DEFAULT_BOTTOM_DESIRED }] });
    m = setDesired(m, { comm: 40 });
    m = moveToNewTrack(m, 'comm', 'top', 0, 6);
    expect(m.docks.top.tracks[0]!.items[0]).toEqual({ id: 'comm', desired: 40 });
    expect(m.docks.bottom.tracks).toEqual([]);
    // A floating pane docks into a new lane with the default for the axis.
    const f = moveToNewTrack(m, 'map', 'right', 1, 30);
    expect(f.docks.right.tracks[1]!.items[0]).toEqual({ id: 'map', desired: 20 });
    everyPaneOnce(f);
  });

  it('shifts cells between two lanes within the lane minimum, sum constant', () => {
    const m = twoLanes();
    const a = { track: 0, size: 33 };
    const b = { track: 1, size: 20 };
    expect(lanes(shiftTracks(m, 'right', a, b, 5), 'right').map((l) => l[0])).toEqual([38, 15]);
    expect(lanes(shiftTracks(m, 'right', a, b, 50), 'right').map((l) => l[0])).toEqual([43, 10]);
    expect(lanes(shiftTracks(m, 'right', a, b, -50), 'right').map((l) => l[0])).toEqual([10, 43]);
    expect(shiftTracks(m, 'right', a, b, 0)).toBe(m);
    expect(shiftTracks(m, 'right', a, { track: 5, size: 3 }, 1)).toBe(m);
    // Top/bottom lanes: minimum 3 rows.
    let t = moveToNewTrack(legacyLayout(), 'comm', 'bottom', 0, 10);
    t = moveToNewTrack(t, 'ui', 'bottom', 1, 6);
    expect(lanes(shiftTracks(t, 'bottom', { track: 0, size: 10 }, { track: 1, size: 6 }, 99), 'bottom').map((l) => l[0])).toEqual([13, 3]);
    const before = JSON.stringify(m);
    shiftTracks(m, 'right', a, b, 5);
    moveToNewTrack(m, 'ui', 'right', 0, 20);
    expect(JSON.stringify(m)).toBe(before);
  });
});

describe('sizes', () => {
  it('sets a lane size (whole cells, at least 1)', () => {
    expect(setTrackSize(legacyLayout(), 'right', 0, 40.4).docks.right.tracks[0]!.size).toBe(40);
    expect(setTrackSize(legacyLayout(), 'right', 0, -3).docks.right.tracks[0]!.size).toBe(1);
    const m = legacyLayout();
    expect(setTrackSize(m, 'right', 0, 33)).toBe(m);
    // No such lane: unchanged.
    expect(setTrackSize(m, 'bottom', 0, 5)).toBe(m);
    expect(setTrackSize(m, 'right', 1, 5)).toBe(m);
  });

  it('sets desired sizes clamped to the minimum', () => {
    const m = setDesired(legacyLayout(), { character: 1, ui: 12 });
    expect(dockPanes(m.docks.right).find((p) => p.id === 'character')!.desired).toBe(3);
    expect(dockPanes(m.docks.right).find((p) => p.id === 'ui')!.desired).toBe(12);
  });

  it('shifts a boundary between two panes within their minimums', () => {
    const a = { id: 'character' as const, size: 9 };
    const b = { id: 'timers' as const, size: 8 };
    expect(shiftBoundary(a, b, 'right', 2)).toEqual({ a: 11, b: 6 });
    expect(shiftBoundary(a, b, 'right', 20)).toEqual({ a: 16, b: 1 });
    expect(shiftBoundary(a, b, 'right', -20)).toEqual({ a: 3, b: 14 });
    // Bottom dock minimum is 8 columns each.
    expect(shiftBoundary(a, b, 'bottom', 20)).toEqual({ a: 9, b: 8 });
    expect(shiftBoundary(a, b, 'bottom', -20)).toEqual({ a: 8, b: 9 });
  });
});

describe('floating panes', () => {
  const zOrder = (m: LayoutModel) => m.floating.map((f) => f.id);

  it('floats a docked pane in front, in whole cells, and keeps every pane once', () => {
    const m0 = legacyLayout();
    const m = floatPane(m0, 'comm', { x: 10.4, y: 3, w: 33, h: 12 });
    expect(order(m, 'right')).toEqual(['character', 'timers', 'group', 'ui']);
    // The map's default entry stays backmost (ADR 0020).
    expect(m.floating).toEqual([MAP, STATS, { id: 'comm', x: 10, y: 3, w: 33, h: 12 }]);
    expect(findPane(m, 'comm')).toBeNull();
    expect(findFloat(m, 'comm')).toBe(2);
    everyPaneOnce(m);
    const m2 = floatPane(m, 'ui', { x: -4, y: 0, w: 0, h: 5 });
    expect(m2.floating.at(-1)).toEqual({ id: 'ui', x: 0, y: 0, w: 1, h: 5 });
    expect(zOrder(m2)).toEqual(['map', 'statistics', 'comm', 'ui']);
    everyPaneOnce(m2);
    expect(JSON.stringify(m0)).toBe(JSON.stringify(legacyLayout()));
  });

  it('moves a floating pane (floatPane again) to the front', () => {
    let m = floatPane(legacyLayout(), 'comm', { x: 1, y: 1, w: 20, h: 8 });
    m = floatPane(m, 'ui', { x: 5, y: 5, w: 20, h: 8 });
    m = floatPane(m, 'comm', { x: 7, y: 2, w: 20, h: 8 });
    expect(m.floating).toEqual([
      MAP,
      STATS,
      { id: 'ui', x: 5, y: 5, w: 20, h: 8 },
      { id: 'comm', x: 7, y: 2, w: 20, h: 8 },
    ]);
    everyPaneOnce(m);
  });

  it('sets a floating rectangle in place and knows no-ops', () => {
    let m = floatPane(legacyLayout(), 'comm', { x: 1, y: 1, w: 20, h: 8 });
    m = floatPane(m, 'ui', { x: 5, y: 5, w: 20, h: 8 });
    const r = setFloatRect(m, 'comm', { x: 2, y: 3, w: 25, h: 9 });
    expect(r.floating).toEqual([
      MAP,
      STATS,
      { id: 'comm', x: 2, y: 3, w: 25, h: 9 },
      { id: 'ui', x: 5, y: 5, w: 20, h: 8 },
    ]);
    expect(setFloatRect(m, 'comm', { x: 1, y: 1, w: 20, h: 8 })).toBe(m);
    expect(setFloatRect(m, 'timers', { x: 1, y: 1, w: 20, h: 8 })).toBe(m);
  });

  it('raises a floating pane to the front and persists the z-order', () => {
    let m = floatPane(legacyLayout(), 'comm', { x: 1, y: 1, w: 20, h: 8 });
    m = floatPane(m, 'ui', { x: 5, y: 5, w: 20, h: 8 });
    m = floatPane(m, 'group', { x: 9, y: 9, w: 20, h: 8 });
    const r = raisePane(m, 'comm');
    expect(zOrder(r)).toEqual(['map', 'statistics', 'ui', 'group', 'comm']);
    expect(raisePane(r, 'comm')).toBe(r);
    expect(raisePane(r, 'timers')).toBe(r);
  });

  it('docks a floating pane with the default size for the axis', () => {
    let m = floatPane(legacyLayout(), 'comm', { x: 1, y: 1, w: 20, h: 8 });
    expect(isNoopMove(m, 'comm', 'right', { track: 0 }, 0)).toBe(false);
    const right = movePane(m, 'comm', 'right', { track: 0 }, 1);
    expect(order(right, 'right')).toEqual(['character', 'comm', 'timers', 'group', 'ui']);
    expect(dockPanes(right.docks.right)[1]).toEqual({ id: 'comm', desired: 10 });
    expect(right.floating).toEqual([MAP, STATS]);
    everyPaneOnce(right);
    m = movePane(m, 'comm', 'top', { track: 0 }, 99);
    expect(dockPanes(m.docks.top)).toEqual([{ id: 'comm', desired: DEFAULT_BOTTOM_DESIRED }]);
    everyPaneOnce(m);
  });

  it('keeps floating panes when desired sizes are set', () => {
    const m = floatPane(legacyLayout(), 'comm', { x: 1, y: 1, w: 20, h: 8 });
    expect(setDesired(m, { comm: 3 })).toBe(m);
  });

  it('resizes from edges and corners within the minimum and the area', () => {
    const r = { x: 10, y: 5, w: 20, h: 10 };
    const min = { w: 10, h: 5 };
    expect(resizeRect(r, 'e', 4, 9, min, 100, 40)).toEqual({ x: 10, y: 5, w: 24, h: 10 });
    expect(resizeRect(r, 's', 4, 3, min, 100, 40)).toEqual({ x: 10, y: 5, w: 20, h: 13 });
    expect(resizeRect(r, 'w', -3, 0, min, 100, 40)).toEqual({ x: 7, y: 5, w: 23, h: 10 });
    expect(resizeRect(r, 'n', 0, -2, min, 100, 40)).toEqual({ x: 10, y: 3, w: 20, h: 12 });
    expect(resizeRect(r, 'se', 2, 2, min, 100, 40)).toEqual({ x: 10, y: 5, w: 22, h: 12 });
    expect(resizeRect(r, 'nw', 1, 1, min, 100, 40)).toEqual({ x: 11, y: 6, w: 19, h: 9 });
    // Minimum: the opposite edge stays put.
    expect(resizeRect(r, 'w', 50, 0, min, 100, 40)).toEqual({ x: 20, y: 5, w: 10, h: 10 });
    expect(resizeRect(r, 'n', 0, 50, min, 100, 40)).toEqual({ x: 10, y: 10, w: 20, h: 5 });
    expect(resizeRect(r, 'se', -50, -50, min, 100, 40)).toEqual({ x: 10, y: 5, w: 10, h: 5 });
    // The area: up to the window edges.
    expect(resizeRect(r, 'se', 500, 500, min, 100, 40)).toEqual({ x: 10, y: 5, w: 90, h: 35 });
    expect(resizeRect(r, 'nw', -500, -500, min, 100, 40)).toEqual({ x: 0, y: 0, w: 30, h: 15 });
  });
});

describe('togglePatch', () => {
  it('flips one pane', () => {
    const s = defaultSettings();
    expect(togglePatch(s.panes, 'group')).toEqual({ panes: { group: { color: 'black', border: true, on: false, glass: true } } });
  });
});

describe('lookPatch and nextPaneColor (ADR 0095)', () => {
  it('steps the tint in the Options order, Purple wrapping to Plain', () => {
    const seen = ['black'];
    for (let i = 0; i < 7; i++) seen.push(nextPaneColor(seen.at(-1) as never));
    expect(seen).toEqual(['black', 'red', 'green', 'blue', 'grey', 'orange', 'purple', 'black']);
  });

  it('changes one field of the whole entry, keeping the rest', () => {
    const s = defaultSettings();
    s.panes.group = { on: true, color: 'purple', border: true, glass: true };
    expect(lookPatch(s.panes, 'group', 'color')).toEqual({ panes: { group: { on: true, color: 'black', border: true, glass: true } } });
    expect(lookPatch(s.panes, 'group', 'border')).toEqual({ panes: { group: { on: true, color: 'purple', border: false, glass: true } } });
    expect(lookPatch(s.panes, 'group', 'glass')).toEqual({ panes: { group: { on: true, color: 'purple', border: true, glass: false } } });
  });

  it('a script pane without an entry gets the defaults with the change', () => {
    const s = defaultSettings();
    expect(lookPatch(s.panes, 's/new' as PaneId, 'glass')).toEqual({ panes: { 's/new': { on: true, color: 'black', border: true, glass: false } } });
  });
});

describe('one-row script pane placement and sizes (ADR 0065)', () => {
  const BAR = 'mybar/bar' as PaneId;
  const own = { rows: 1, cols: 80, lane: 'own' as const };

  it("lane 'own' opens a new track 0 at the screen edge of every dock, sized to the pane and its docked chrome (ADR 0178)", () => {
    const b = placeScriptPane(legacyLayout(), BAR, { dock: 'bottom', ...own, border: false });
    expect(b.docks.bottom.tracks).toEqual([{ size: 1, items: [{ id: BAR, desired: 80 }] }]);
    const t = placeScriptPane(moveToNewTrack(legacyLayout(), 'comm', 'top', 0, 6), BAR, { dock: 'top', ...own, border: true });
    // 1 row and its heading.
    expect(t.docks.top.tracks.map((l) => [l.size, trackPanes(l).map((p) => p.id)])).toEqual([[2, [BAR]], [6, ['comm']]]);
    const r = placeScriptPane(legacyLayout(), BAR, { dock: 'right', rows: 6, cols: 8, lane: 'own', border: false });
    expect(r.docks.right.tracks.map((l) => [l.size, trackPanes(l).map((p) => p.id)])).toEqual([[10, [BAR]], [33, ['character', 'timers', 'group', 'comm', 'ui']]]);
    expect(trackPanes(r.docks.right.tracks[0]!)[0]!.desired).toBe(6);
    const l = placeScriptPane(legacyLayout(), BAR, { dock: 'left', rows: 6, cols: 20, lane: 'own' });
    // 20 columns and the two half insets.
    expect(l.docks.left.tracks).toEqual([{ size: 21, items: [{ id: BAR, desired: 6 }] }]);
    // Placed already: nothing changes. A float ignores the lane.
    expect(placeScriptPane(b, BAR, { dock: 'top', ...own })).toBe(b);
    const f = placeScriptPane(legacyLayout(), BAR, { dock: 'float', ...own });
    expect(f.floating[0]).toMatchObject({ id: BAR, auto: true, w: 82, h: 3 });
  });

  it('shiftTracks keeps each lane at its own minimum', () => {
    let m = placeScriptPane(legacyLayout(), BAR, { dock: 'bottom', ...own, border: false });
    m = moveToNewTrack(m, 'comm', 'bottom', 1, 6);
    const r = shiftTracks(m, 'bottom', { track: 0, size: 3, min: 1 }, { track: 1, size: 6, min: 3 }, -5);
    expect(r.docks.bottom.tracks.map((l) => l.size)).toEqual([1, 8]);
    const g = shiftTracks(m, 'bottom', { track: 0, size: 1, min: 1 }, { track: 1, size: 6, min: 3 }, 9);
    expect(g.docks.bottom.tracks.map((l) => l.size)).toEqual([4, 3]);
  });

  it('wantPaneSize: side dock rows, a lane alone in top/bottom, cols along the lane; no-ops', () => {
    const b = placeScriptPane(legacyLayout(), BAR, { dock: 'bottom', ...own, border: false });
    const two = wantPaneSize(b, BAR, 2, undefined, false);
    expect(two.docks.bottom.tracks[0]!.size).toBe(2);
    expect(wantPaneSize(two, BAR, 2, undefined, false)).toBe(two);
    // Titled (not bare): the rows and the heading (ADR 0178).
    expect(wantPaneSize(b, BAR, 2, undefined, true).docks.bottom.tracks[0]!.size).toBe(3);
    expect(wantPaneSize(b, BAR, 1, 50, false).docks.bottom.tracks[0]).toEqual({ size: 1, items: [{ id: BAR, desired: 50 }] });
    // Shared lane: the rows are the lane's, not the pane's.
    const shared = movePane(b, 'comm', 'bottom', { track: 0 }, 1);
    expect(wantPaneSize(shared, BAR, 4, undefined, false)).toBe(shared);
    // Side dock: desired rows.
    const side = movePane(b, BAR, 'right', { track: 0 }, 0);
    expect(wantPaneSize(side, BAR, 7, undefined, false).docks.right.tracks[0]!.items[0]).toEqual({ id: BAR, desired: 7 });
    // A float or an unknown pane: unchanged.
    const fl = floatPane(b, BAR, { x: 1, y: 1, w: 20, h: 2 });
    expect(wantPaneSize(fl, BAR, 3, 5, false)).toBe(fl);
    expect(wantPaneSize(b, 'x/y' as PaneId, 3, 5, false)).toBe(b);
  });
});

describe('splits (ADR 0179; the spans of ADR 0067)', () => {
  const P = (id: PaneId, desired: number) => ({ id, desired });
  /** A dock's structure: per track its items, a pane by id and a split as its parts' pane ids. */
  const shape = (m: LayoutModel, d: DockId) =>
    m.docks[d].tracks.map((t) => t.items.map((i) => (isSplit(i) ? i.parts.map((p) => p.panes.map((x) => x.id)) : i.id)));
  const weights = (m: LayoutModel, d: DockId, track: number, item: number): number[] => {
    const i = m.docks[d].tracks[track]!.items[item]!;
    return isSplit(i) ? i.parts.map((p) => p.weight) : [];
  };
  const desired = (m: LayoutModel, d: DockId, id: PaneId) => dockPanes(m.docks[d]).find((p) => p.id === id)?.desired;
  const L = legacyLayout;
  /** Right dock, one 33-cell track: character, a split (timers at the screen edge | group), comm, ui. */
  const split = () => splitPane(L(), 'group', 'timers', 'game');
  const PART0 = { track: 0, item: 1, part: 0 } as const;
  /** Right dock, one 60-cell track: character, a split of group 30 | timers 20 | comm 10, ui. */
  const three = (w: [number, number, number] = [30, 20, 10]): LayoutModel => {
    const m = L();
    m.docks.right = {
      tracks: [
        {
          size: 60,
          items: [
            P('character', 9),
            { parts: [{ weight: w[0], panes: [P('group', 6)] }, { weight: w[1], panes: [P('timers', 8)] }, { weight: w[2], panes: [P('comm', 10)] }] },
            P('ui', 5),
          ],
        },
      ],
    };
    return m;
  };

  it('splits a pane that is an item of its track: two parts, the new one on the side asked for', () => {
    const a = split();
    expect(shape(a, 'right')).toEqual([['character', [['timers'], ['group']], 'comm', 'ui']]);
    // Half the track each (33: 17 and 16).
    expect(weights(a, 'right', 0, 1)).toEqual([17, 16]);
    expect(a.docks.right.tracks[0]!.size).toBe(33);
    expect(findPane(a, 'group')).toEqual({ dock: 'right', track: 0, item: 1, part: 1, index: 0 });
    expect(findPane(a, 'timers')).toEqual({ dock: 'right', track: 0, item: 1, part: 0, index: 0 });
    expect(findPane(a, 'comm')).toEqual({ dock: 'right', track: 0, item: 2, part: null, index: 2 });
    everyPaneOnce(a);
    // Toward the screen edge: the new part first.
    const e = splitPane(L(), 'group', 'timers', 'edge');
    expect(shape(e, 'right')).toEqual([['character', [['group'], ['timers']], 'comm', 'ui']]);
    expect(weights(e, 'right', 0, 1)).toEqual([16, 17]);
    // A weight for the new part: the target keeps the rest of the track.
    expect(weights(splitPane(L(), 'group', 'timers', 'game', 10), 'right', 0, 1)).toEqual([23, 10]);
    // The new pane is as long as the pane it splits (stage 83 I2): the split takes the room that pane had.
    const f = splitPane(L(), 'map', 'ui', 'game');
    expect(shape(f, 'right')).toEqual([['character', 'timers', 'group', 'comm', [['ui'], ['map']]]]);
    expect(desired(f, 'right', 'map')).toBe(desired(f, 'right', 'ui'));
    expect(desired(f, 'right', 'ui')).toBe(desired(L(), 'right', 'ui'));
    expect(findFloat(f, 'map')).toBe(-1);
    everyPaneOnce(f);
    // Across axes and along the same axis alike.
    const b = splitPane(movePane(setDesired(L(), { group: 14 }), 'comm', 'bottom', { track: 0 }, 0), 'group', 'comm', 'edge');
    expect(shape(b, 'bottom')).toEqual([[[['group'], ['comm']]]]);
    expect(desired(b, 'bottom', 'group')).toBe(desired(b, 'bottom', 'comm'));
    const u = splitPane(setDesired(L(), { group: 14 }), 'group', 'ui', 'game');
    expect(desired(u, 'right', 'group')).toBe(desired(u, 'right', 'ui'));
  });

  it('splitPane changes nothing for the pane itself, an unknown pane or a target that is not docked', () => {
    const m = L();
    expect(splitPane(m, 'timers', 'timers', 'game')).toBe(m);
    expect(splitPane(m, 'x/y' as PaneId, 'timers', 'game')).toBe(m);
    expect(splitPane(m, 'timers', 'map', 'game')).toBe(m);
    const before = JSON.stringify(m);
    splitPane(m, 'group', 'timers', 'game');
    moveToNewPart(split(), 'ui', 'right', { track: 0, item: 1 }, 0);
    expect(JSON.stringify(m)).toBe(before);
  });

  it('a pane inside a split gets a new part beside its own, on the side asked for', () => {
    const a = split();
    const g = splitPane(a, 'comm', 'timers', 'game');
    expect(shape(g, 'right')).toEqual([['character', [['timers'], ['comm'], ['group']], 'ui']]);
    // An equal share: the mean of the weights (17 and 16).
    expect(weights(g, 'right', 0, 1)).toEqual([17, 17, 16]);
    expect(g.docks.right.tracks[0]!.size).toBe(33);
    expect(shape(splitPane(a, 'comm', 'timers', 'edge'), 'right')).toEqual([['character', [['comm'], ['timers'], ['group']], 'ui']]);
    expect(shape(splitPane(a, 'comm', 'group', 'game'), 'right')).toEqual([['character', [['timers'], ['group'], ['comm']], 'ui']]);
    everyPaneOnce(g);
    // By part position, with a weight.
    const w = moveToNewPart(a, 'ui', 'right', { track: 0, item: 1 }, 0, 5);
    expect(shape(w, 'right')).toEqual([['character', [['ui'], ['timers'], ['group']], 'comm']]);
    expect(weights(w, 'right', 0, 1)).toEqual([5, 17, 16]);
    // A position past the end is the game side.
    expect(shape(moveToNewPart(a, 'ui', 'right', { track: 0, item: 1 }, 99), 'right')).toEqual([['character', [['timers'], ['group'], ['ui']], 'comm']]);
  });

  it('knows no-op new parts', () => {
    const a = split();
    const at = { track: 0, item: 1 };
    // Alone in its part: a new part right beside it changes nothing.
    expect(isNoopNewPart(a, 'group', 'right', at, 1)).toBe(true);
    expect(isNoopNewPart(a, 'group', 'right', at, 2)).toBe(true);
    expect(isNoopNewPart(a, 'group', 'right', at, 0)).toBe(false);
    expect(moveToNewPart(a, 'group', 'right', at, 2)).toBe(a);
    expect(splitPane(a, 'group', 'timers', 'game')).toBe(a);
    // To the other side of its neighbour: a real move.
    const swapped = splitPane(a, 'group', 'timers', 'edge');
    expect(shape(swapped, 'right')).toEqual([['character', [['group'], ['timers']], 'comm', 'ui']]);
    // Not alone: a part beside its own is a real move.
    const two = movePane(a, 'comm', 'right', PART0, 1);
    expect(isNoopNewPart(two, 'comm', 'right', at, 0)).toBe(false);
    expect(isNoopNewPart(two, 'comm', 'right', at, 1)).toBe(false);
    // An item that is no split, a part of another dock, an unknown pane: nothing.
    expect(moveToNewPart(a, 'ui', 'right', { track: 0, item: 0 }, 0)).toBe(a);
    expect(moveToNewPart(a, 'ui', 'left', at, 0)).toBe(a);
    expect(moveToNewPart(a, 'x/y' as PaneId, 'right', at, 0)).toBe(a);
  });

  it('moves a pane into a part, within it and out of it', () => {
    const a = setDesired(split(), { comm: 14 });
    const m = movePane(a, 'comm', 'right', PART0, 1);
    expect(shape(m, 'right')).toEqual([['character', [['timers', 'comm'], ['group']], 'ui']]);
    expect(findPane(m, 'comm')).toEqual({ dock: 'right', track: 0, item: 1, part: 0, index: 1 });
    expect(desired(m, 'right', 'comm')).toBe(14);
    // Reordering within a part: the index counts the moving pane.
    expect(shape(movePane(m, 'timers', 'right', PART0, 2), 'right')).toEqual([['character', [['comm', 'timers'], ['group']], 'ui']]);
    expect(isNoopMove(m, 'timers', 'right', PART0, 0)).toBe(true);
    expect(isNoopMove(m, 'timers', 'right', PART0, 1)).toBe(true);
    expect(isNoopMove(m, 'timers', 'right', PART0, 2)).toBe(false);
    expect(movePane(m, 'comm', 'right', PART0, 2)).toBe(m);
    // A part that does not exist, an item that is no split: nothing.
    expect(movePane(m, 'ui', 'right', { track: 0, item: 1, part: 5 }, 0)).toBe(m);
    expect(movePane(m, 'ui', 'right', { track: 0, item: 0, part: 0 }, 0)).toBe(m);
    // Out again, into the track.
    expect(shape(movePane(m, 'comm', 'right', { track: 0 }, 0), 'right')).toEqual([['comm', 'character', [['timers'], ['group']], 'ui']]);
    // A floating pane into a part.
    const f = movePane(a, 'map', 'right', { track: 0, item: 1, part: 1 }, 0);
    expect(shape(f, 'right')).toEqual([['character', [['timers'], ['map', 'group']], 'comm', 'ui']]);
    everyPaneOnce(f);
  });

  it('puts a pane before and after a split: an index of the track that holds the split', () => {
    const a = split();
    expect(shape(movePane(a, 'ui', 'right', { track: 0 }, 1), 'right')).toEqual([['character', 'ui', [['timers'], ['group']], 'comm']]);
    // The index counts the moving pane: before item 2 (Comm) is right after the split.
    expect(shape(movePane(a, 'character', 'right', { track: 0 }, 2), 'right')).toEqual([[[['timers'], ['group']], 'character', 'comm', 'ui']]);
    expect(shape(movePane(a, 'map', 'right', { track: 0 }, 2), 'right')).toEqual([['character', [['timers'], ['group']], 'map', 'comm', 'ui']]);
    // Out of the split to before it; the split keeps its other parts.
    const x = splitPane(a, 'comm', 'group', 'game');
    expect(shape(movePane(x, 'group', 'right', { track: 0 }, 1), 'right')).toEqual([['character', 'group', [['timers'], ['comm']], 'ui']]);
    expect(shape(movePane(x, 'group', 'right', { track: 0 }, 2), 'right')).toEqual([['character', [['timers'], ['comm']], 'group', 'ui']]);
    // No-ops among the track's items, across the split.
    expect(isNoopMove(a, 'comm', 'right', { track: 0 }, 2)).toBe(true);
    expect(isNoopMove(a, 'comm', 'right', { track: 0 }, 3)).toBe(true);
    expect(isNoopMove(a, 'comm', 'right', { track: 0 }, 1)).toBe(false);
  });

  it('normalises: an emptied part goes, a split of one part dissolves into its track, an emptied track goes', () => {
    const a = split();
    const plain = [['character', 'timers', 'comm', 'ui']];
    expect(shape(floatPane(a, 'group', { x: 1, y: 1, w: 20, h: 8 }), 'right')).toEqual(plain);
    expect(shape(movePane(a, 'group', 'left', { track: 0 }, 0), 'right')).toEqual(plain);
    expect(shape(moveToNewTrack(a, 'group', 'right', 1, 20), 'right')).toEqual([...plain, ['group']]);
    // Into the other part: one part is left, its panes take the split's place.
    expect(shape(movePane(a, 'group', 'right', PART0, 0), 'right')).toEqual([['character', 'group', 'timers', 'comm', 'ui']]);
    const two = movePane(a, 'comm', 'right', PART0, 1);
    expect(shape(floatPane(two, 'group', { x: 1, y: 1, w: 20, h: 8 }), 'right')).toEqual([['character', 'timers', 'comm', 'ui']]);
    // Three parts go down to two: still a split.
    const x = splitPane(a, 'comm', 'group', 'game');
    expect(shape(floatPane(x, 'group', { x: 1, y: 1, w: 20, h: 8 }), 'right')).toEqual([['character', [['timers'], ['comm']], 'ui']]);
    // A pane in a part is not alone in its track.
    expect(isNoopNewTrack(a, 'group', 'right', 0)).toBe(false);
    expect(aloneInTrack(a, findPane(a, 'group')!)).toBe(false);
    // normalizeDock itself.
    const X = P('a/x' as PaneId, 3);
    const Y = P('a/y' as PaneId, 4);
    const d: DockState = {
      tracks: [
        { size: 5, items: [{ parts: [{ weight: 1, panes: [] }, { weight: 2, panes: [X, Y] }] }] },
        { size: 9, items: [{ parts: [{ weight: 1, panes: [] }] }] },
        { size: 3, items: [] },
        { size: 7, items: [P('ui', 5), { parts: [{ weight: 1, panes: [P('comm', 1)] }, { weight: 4, panes: [] }, { weight: 2, panes: [P('group', 1)] }] }] },
      ],
    };
    normalizeDock(d);
    const kept: DockItem[] = [P('ui', 5), { parts: [{ weight: 1, panes: [P('comm', 1)] }, { weight: 2, panes: [P('group', 1)] }] }];
    expect(d).toEqual({ tracks: [{ size: 5, items: [X, Y] }, { size: 7, items: kept }] });
  });

  it('builtinLayout drops the script panes and normalises what they leave', () => {
    const S = 's/p' as PaneId;
    let m = placeScriptPane(split(), S, { dock: 'right', rows: 3, cols: 5 });
    m = splitPane(m, S, 'comm', 'game');
    expect(shape(m, 'right')).toEqual([['character', [['timers'], ['group']], [['comm'], [S]], 'ui']]);
    expect(shape(builtinLayout(m), 'right')).toEqual([['character', [['timers'], ['group']], 'comm', 'ui']]);
    const own = placeScriptPane(split(), S, { dock: 'right', rows: 3, cols: 5, lane: 'own' });
    expect(shape(own, 'right')).toEqual([[S], ['character', [['timers'], ['group']], 'comm', 'ui']]);
    expect(shape(builtinLayout(own), 'right')).toEqual([['character', [['timers'], ['group']], 'comm', 'ui']]);
  });

  it('shifts weight between two parts: the weights written are the shown cells, sum constant', () => {
    const m = three();
    const at = { track: 0, item: 1 };
    const shown = [{ part: 0, size: 30 }, { part: 1, size: 20 }, { part: 2, size: 10 }];
    expect(weights(shiftParts(m, 'right', at, shown, 0, 1, 5), 'right', 0, 1)).toEqual([35, 15, 10]);
    expect(weights(shiftParts(m, 'right', at, shown, 1, 2, -4), 'right', 0, 1)).toEqual([30, 16, 14]);
    // Each keeps the dock's minimum (10 columns in a side dock).
    expect(weights(shiftParts(m, 'right', at, shown, 0, 1, 50), 'right', 0, 1)).toEqual([40, 10, 10]);
    expect(weights(shiftParts(m, 'right', at, shown, 0, 1, -50), 'right', 0, 1)).toEqual([10, 40, 10]);
    expect(shiftParts(m, 'right', at, shown, 0, 1, 0)).toBe(m);
    // Weights in another unit (3 : 2 : 1 shown as 30, 20, 10) are written as cells.
    expect(weights(shiftParts(three([3, 2, 1]), 'right', at, shown, 0, 1, 5), 'right', 0, 1)).toEqual([35, 15, 10]);
    expect(weights(shiftParts(three([3, 2, 1]), 'right', at, shown, 0, 1, 0), 'right', 0, 1)).toEqual([30, 20, 10]);
    // A part that is not shown (Timers off: 45 and 15 shown) keeps its share in the new unit: 20 of 40 → 30 of 60.
    const two = [{ part: 0, size: 45 }, { part: 2, size: 15 }];
    expect(weights(shiftParts(m, 'right', at, two, 0, 2, -5), 'right', 0, 1)).toEqual([40, 30, 20]);
    // Its own minimums (a bar part of 1 row, ADR 0065).
    const own = [{ part: 0, size: 3, min: 1 }, { part: 1, size: 6, min: 3 }, { part: 2, size: 5, min: 3 }];
    expect(weights(shiftParts(m, 'right', at, own, 0, 1, -5), 'right', 0, 1)).toEqual([1, 8, 5]);
    expect(weights(shiftParts(m, 'right', at, own, 0, 1, 9), 'right', 0, 1)).toEqual([6, 3, 5]);
    // No such split or part, the same part twice: nothing.
    expect(shiftParts(m, 'right', { track: 0, item: 0 }, shown, 0, 1, 5)).toBe(m);
    expect(shiftParts(m, 'right', at, shown, 0, 7, 5)).toBe(m);
    expect(shiftParts(m, 'right', at, shown, 1, 1, 5)).toBe(m);
    const before = JSON.stringify(m);
    shiftParts(m, 'right', at, shown, 0, 1, 5);
    expect(JSON.stringify(m)).toBe(before);
  });

  it('shifts a boundary beside a split, clamped to every minimum', () => {
    const map = { id: 'map' as PaneId, size: 10 };
    const parts = [
      { id: 'character' as PaneId, size: 9 },
      { id: 'group' as PaneId, size: 4 },
    ];
    // A pane before the split: it grows, the first pane of every part shrinks.
    expect(shiftSplitBoundary([map], parts, 'right', 2)).toEqual({ map: 12, character: 7, group: 2 });
    // group keeps 1 row: the shift stops at 3.
    expect(shiftSplitBoundary([map], parts, 'right', 9)).toEqual({ map: 13, character: 6, group: 1 });
    // The map keeps 3 rows.
    expect(shiftSplitBoundary([map], parts, 'right', -20)).toEqual({ map: 3, character: 16, group: 11 });
    // The top/bottom dock: 8 columns each.
    expect(shiftSplitBoundary([{ id: 'map', size: 30 }], [{ id: 'comm', size: 10 }], 'bottom', 5)).toEqual({ map: 32, comm: 8 });
    // A pane after the split: the last pane of every part grows as it shrinks.
    const ui = { id: 'ui' as PaneId, size: 5 };
    expect(shiftSplitBoundary(parts, [ui], 'right', 2)).toEqual({ character: 11, group: 6, ui: 3 });
    expect(shiftSplitBoundary(parts, [ui], 'right', 9)).toEqual({ character: 13, group: 8, ui: 1 });
    expect(shiftSplitBoundary(parts, [ui], 'right', -9)).toEqual({ character: 6, group: 1, ui: 8 });
    // Two splits in a row.
    const next = [{ id: 'timers' as PaneId, size: 3 }, { id: 'comm' as PaneId, size: 7 }];
    expect(shiftSplitBoundary(parts, next, 'right', 5)).toEqual({ character: 11, group: 6, timers: 1, comm: 5 });
  });

  it('sets desired sizes of panes in parts', () => {
    const a = split();
    expect(desired(setDesired(a, { group: 12 }), 'right', 'group')).toBe(12);
    // Clamped to the side-dock minimum (3 rows for Character, 1 for Group).
    expect(desired(setDesired(a, { group: 0 }), 'right', 'group')).toBe(1);
    expect(setDesired(a, { group: 200 })).toBe(a);
  });

  it('wantPaneSize: a pane that shares its track does not set its height', () => {
    const BAR = 'bar/bar' as PaneId;
    const b = placeScriptPane(L(), BAR, { dock: 'bottom', rows: 1, cols: 40, border: false });
    expect(aloneInTrack(b, findPane(b, BAR)!)).toBe(true);
    const m = splitPane(b, 'comm', BAR, 'game');
    expect(shape(m, 'bottom')).toEqual([[[[BAR], ['comm']]]]);
    // Rows do not change the track; cols set its desired columns.
    expect(wantPaneSize(m, BAR, 4, undefined, false)).toBe(m);
    const w = wantPaneSize(m, BAR, 4, 50, false);
    expect(w.docks.bottom.tracks.map((t) => t.size)).toEqual(m.docks.bottom.tracks.map((t) => t.size));
    expect(desired(w, 'bottom', BAR)).toBe(50);
    // In a side dock rows still become its desired rows, in a part too.
    const s = wantPaneSize(splitPane(L(), 'map', 'ui', 'game'), 'map', 11, undefined, true);
    expect(desired(s, 'right', 'map')).toBe(11);
  });

  it('places script panes at the end of track 0, and "own" ones in a new track at the screen edge', () => {
    const id = 's/p' as PaneId;
    const a = split();
    expect(shape(placeScriptPane(a, id, { dock: 'right', rows: 4, cols: 9 }), 'right')).toEqual([['character', [['timers'], ['group']], 'comm', 'ui', id]]);
    const o = placeScriptPane(a, id, { dock: 'right', rows: 4, cols: 20, lane: 'own' });
    expect(shape(o, 'right')).toEqual([[id], ['character', [['timers'], ['group']], 'comm', 'ui']]);
    expect(o.docks.right.tracks.map((t) => t.size)).toEqual([21, 33]);
  });

  it('the default layout (ADR 0183): one 50-cell track, Character, Group, the map, Spells, Comm, UI; no split', () => {
    const m = defaultLayout();
    expect(shape(m, 'right')).toEqual([['character', 'group', 'map', 'timers', 'comm', 'ui']]);
    expect(m.docks.right.tracks[0]!.size).toBe(50);
    expect(m.docks.right.tracks[0]!.items.some((it) => 'parts' in it)).toBe(false);
    expect(findPane(m, 'timers')).toEqual({ dock: 'right', track: 0, item: 3, part: null, index: 3 });
    for (const d of ['left', 'top', 'bottom'] as const) expect(m.docks[d]).toEqual({ tracks: [] });
  });
});

describe('scaling a dock (ADR 0179 "Resizing")', () => {
  const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);

  it('scales in proportion to the sizes, in whole cells, the sum exact', () => {
    const t = [{ size: 30 }, { size: 20 }, { size: 10 }];
    expect(scaleSizes(t, 90)).toEqual([45, 30, 15]);
    expect(scaleSizes(t, 60)).toEqual([30, 20, 10]);
    expect(scaleSizes(t, 30)).toEqual([15, 10, 5]);
    // The rounding: 30.5, 20.33, 10.17 → 31, 20, 10; 29.5, 19.67, 9.83 → 29, 20, 10.
    expect(scaleSizes(t, 61)).toEqual([31, 20, 10]);
    expect(scaleSizes(t, 62)).toEqual([31, 21, 10]);
    expect(scaleSizes(t, 59)).toEqual([29, 20, 10]);
  });

  it('follows the pointer: every cell of the total goes to one track, and no track ever steps back', () => {
    for (const sizes of [[33, 20], [25, 25, 25], [50, 33, 12, 7], [10, 1, 40]]) {
      const tracks = sizes.map((size) => ({ size, min: 3 }));
      let prev = scaleSizes(tracks, sizes.length * 3);
      expect(prev).toEqual(sizes.map(() => 3));
      for (let total = sizes.length * 3 + 1; total <= 300; total++) {
        const now = scaleSizes(tracks, total);
        expect(sum(now)).toBe(total);
        now.forEach((v, k) => expect(v - prev[k]!).toBeGreaterThanOrEqual(0));
        expect(sum(now.map((v, k) => v - prev[k]!))).toBe(1);
        prev = now;
      }
    }
  });

  it('keeps every track at or above its minimum, and a bar at its size', () => {
    expect(scaleSizes([{ size: 40, min: 10 }, { size: 10, min: 10 }], 30)).toEqual([20, 10]);
    expect(scaleSizes([{ size: 40, min: 10 }, { size: 10, min: 10 }], 25)).toEqual([15, 10]);
    // Under the minimums: the minimums.
    expect(scaleSizes([{ size: 40, min: 10 }, { size: 10, min: 10 }], 5)).toEqual([10, 10]);
    // A fixed track (a bar of bare script panes, ADR 0065) keeps its size; the others share the rest.
    expect(scaleSizes([{ size: 1, fixed: true }, { size: 33, min: 10 }, { size: 20, min: 10 }], 107)).toEqual([1, 66, 40]);
    expect(scaleSizes([{ size: 1, fixed: true }, { size: 33, min: 10 }, { size: 20, min: 10 }], 4)).toEqual([1, 10, 10]);
    expect(scaleSizes([{ size: 2, fixed: true }], 40)).toEqual([2]);
    expect(scaleSizes([], 40)).toEqual([]);
  });

  it('scaleDock writes the shown tracks, from their sizes at the start of the drag', () => {
    const m = moveToNewTrack(legacyLayout(), 'group', 'right', 1, 20);
    const start = [{ track: 0, size: 33 }, { track: 1, size: 20 }];
    const sizes = (x: LayoutModel): number[] => x.docks.right.tracks.map((t) => t.size);
    expect(sizes(scaleDock(m, 'right', start, 106))).toEqual([66, 40]);
    expect(sizes(scaleDock(m, 'right', start, 60))).toEqual([37, 23]);
    // The dock's minimum per track (10 columns) when none is given.
    expect(sizes(scaleDock(m, 'right', start, 22))).toEqual([12, 10]);
    expect(sizes(scaleDock(m, 'right', start, 5))).toEqual([10, 10]);
    expect(scaleDock(m, 'right', start, 53)).toBe(m);
    // From the sizes at the start, whatever the model holds meanwhile: there and back is exact.
    expect(sizes(scaleDock(scaleDock(m, 'right', start, 91), 'right', start, 53))).toEqual([33, 20]);
    // A track that is not listed (none of its panes shown) keeps its size; a fixed one too.
    expect(sizes(scaleDock(m, 'right', [{ track: 1, size: 20 }], 40))).toEqual([33, 40]);
    expect(sizes(scaleDock(m, 'right', [{ track: 0, size: 33, fixed: true }, { track: 1, size: 20 }], 73))).toEqual([33, 40]);
    expect(scaleDock(m, 'right', [{ track: 9, size: 20 }], 40)).toBe(m);
    const before = JSON.stringify(m);
    scaleDock(m, 'right', start, 80);
    expect(JSON.stringify(m)).toBe(before);
  });
});
