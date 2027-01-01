import { type LanesDock, lanesDock, legacyLayout } from './legacy-defaults';
import { describe, expect, it } from 'vitest';
import {
  type AllocateInput,
  type AxisItem,
  GAME_MIN_COLS,
  INPUT_TYPE_MIN,
  allocate,
  allocateAxis,
  clampFloat,
  dockedChrome,
  floatMin,
  inputFitsGameColumn,
  minRows,
  paneCrossMin,
  type Rect,
  shareCells,
  shrinkTracks,
  SIDE_DOCK_MIN,
} from '../../src/layout/allocate';
import { type BuiltinPaneId, DOCKED_BY_DEFAULT, DOCK_IDS, type DockId, type DockPane, type LayoutModel, PANE_IDS, type PaneId, defaultLayout, dockPanes, isSplit, normalizeDock } from '../../src/layout/types';
import { floatPane, movePane, moveToNewTrack, placeScriptPane, setDesired, setFloatRect, setTrackSize, splitPane } from '../../src/layout/model';

const MIN: Record<BuiltinPaneId, number> = { character: 3, timers: 1, group: 1, comm: 1, ui: 1, map: 3, statistics: 3 };
const DES: Record<BuiltinPaneId, number> = { character: 9, timers: 8, group: 6, comm: 10, ui: 5, map: 20, statistics: 24 };

const items = (ids: BuiltinPaneId[] = [...DOCKED_BY_DEFAULT], frame = 2): AxisItem[] =>
  ids.map((id) => ({ id, desired: DES[id], min: MIN[id], frame }));

const sizes = (r: ReturnType<typeof allocateAxis>): Record<string, number> =>
  Object.fromEntries(r.sizes.map((s) => [s.id, s.size]));

const total = (r: ReturnType<typeof allocateAxis>, frame = 2): number =>
  r.sizes.reduce((a, s) => a + s.size + frame, 0);

/**
 * Every pane on except `off`, the map (off by default, ADR 0020) unless
 * `mapOn`, and Statistics (off by default, ADR 0109) unless `statsOn`.
 */
function toggles(off: PaneId[] = [], noBorder: PaneId[] = [], mapOn = false, statsOn = false): AllocateInput['panes'] {
  return Object.fromEntries(
    PANE_IDS.map((id) => [
      id,
      { on: (id !== 'map' || mapOn) && (id !== 'statistics' || statsOn) && !off.includes(id), border: !noBorder.includes(id) },
    ]),
  ) as AllocateInput['panes'];
}

/**
 * Bar widths as fixtures: stage 30's menu bar with the fullscreen button
 * (26) and without it (24; ADR 0099). The allocator only takes a number;
 * the real bar is narrower since stage 31a (src/menubar/menubar.ts barCells).
 */
const BAR_FS = 26;
const BAR_NO_FS = 24;

/** The layout input; the bar at the input row's end as on desktop (ADR 0102 decides the input row's case with it). */
const input = (
  cols: number,
  rows: number,
  layout: LayoutModel = legacyLayout(),
  panes = toggles(),
  bar = BAR_FS,
): AllocateInput => ({
  layout,
  panes,
  cols,
  rows,
  barCells: bar,
});

describe('allocateAxis', () => {
  it('gives desired sizes and the leftover to the UI pane when everything fits', () => {
    const r = allocateAxis(items(), 60);
    expect(r.mode).toBe('fit');
    expect(sizes(r)).toEqual({ character: 9, timers: 8, group: 6, comm: 10, ui: 5 + (60 - 48) });
    expect(total(r)).toBe(60);
  });

  it('gives the leftover to Character when UI is not shown, then comm', () => {
    expect(sizes(allocateAxis(items(['timers', 'character', 'group']), 40)).character).toBe(9 + 40 - 29);
    expect(sizes(allocateAxis(items(['group', 'comm']), 30)).comm).toBe(10 + 30 - 20);
  });

  it('reserves a script pane its rows after Character in a full dock, if the others keep their minimums', () => {
    const even = (['character', 'timers', 'group', 'comm', 'ui'] as BuiltinPaneId[]).map((id) => ({
      id: id as PaneId,
      desired: id === 'character' ? 9 : 200,
      min: MIN[id],
      frame: 2,
    }));
    const merc = { id: 'mercenaries/main' as PaneId, desired: 9, min: 1, frame: 2 };
    const r = allocateAxis([...even, merc], 40);
    expect(r.mode).toBe('scaled');
    expect(sizes(r)).toMatchObject({ character: 9, 'mercenaries/main': 9 });
    expect(total(r)).toBe(40);
    // No room for both: the script pane scales with the rest.
    const tight = sizes(allocateAxis([...even, merc], 30));
    expect(tight.character).toBe(9);
    expect(tight['mercenaries/main']).toBeLessThan(9);
  });

  it('keeps exact desired sizes when they sum to the length', () => {
    const r = allocateAxis(items(), 48);
    const { map: _map, statistics: _stats, ...docked } = DES;
    expect(sizes(r)).toEqual(docked);
    expect(r.mode).toBe('fit');
  });

  it('reserves Character first and scales the others between min and desired', () => {
    const r = allocateAxis(items(), 40);
    expect(r.mode).toBe('scaled');
    const s = sizes(r);
    expect(s.character).toBe(9);
    expect(total(r)).toBe(40);
    for (const id of ['timers', 'group', 'comm', 'ui'] as const) {
      expect(s[id]).toBeGreaterThanOrEqual(MIN[id]);
      expect(s[id]).toBeLessThanOrEqual(DES[id]);
    }
    // Linear: comm (span 9) keeps more than group (span 5).
    expect(s.comm!).toBeGreaterThan(s.group!);
  });

  it('scales Character too when reserving it would starve the others', () => {
    // frames 10 + others' mins 4 + character 9 = 23 > 20.
    const r = allocateAxis(items(), 20);
    const s = sizes(r);
    expect(r.dropped).toEqual([]);
    expect(s.character).toBeLessThan(9);
    expect(s.character).toBeGreaterThanOrEqual(3);
    expect(total(r)).toBe(20);
  });

  it('drops panes in order group, timers, comm, character, ui when minimums do not fit', () => {
    // mins+frames: character 5, timers 3, group 3, comm 3, ui 3 = 17.
    expect(allocateAxis(items(), 17).dropped).toEqual([]);
    expect(allocateAxis(items(), 16).dropped).toEqual(['group']);
    expect(allocateAxis(items(), 13).dropped).toEqual(['group', 'timers']);
    expect(allocateAxis(items(), 10).dropped).toEqual(['group', 'timers', 'comm']);
    expect(allocateAxis(items(), 4).dropped).toEqual(['group', 'timers', 'comm', 'character']);
    const last = allocateAxis(items(), 3);
    expect(sizes(last)).toEqual({ ui: 1 });
    const none = allocateAxis(items(), 2);
    expect(none.mode).toBe('empty');
    expect(none.sizes).toEqual([]);
  });

  it('counts frames only for framed panes', () => {
    const r = allocateAxis(items(['character', 'ui'], 0), 20);
    expect(sizes(r)).toEqual({ character: 9, ui: 11 });
  });

  it('fills the length exactly in every mode', () => {
    for (let len = 17; len <= 80; len++) {
      const r = allocateAxis(items(), len);
      expect(total(r)).toBe(len);
      for (const s of r.sizes) expect(s.size).toBeGreaterThanOrEqual(minRows(s.id));
    }
  });

  it('treats a desired size below the minimum as the minimum', () => {
    const r = allocateAxis([{ id: 'character', desired: 1, min: 3, frame: 2 }, { id: 'ui', desired: 1, min: 1, frame: 2 }], 8);
    expect(sizes(r)).toEqual({ character: 3, ui: 1 });
  });
});

describe('allocate', () => {
  it('lays out the default (wide case, ADR 0102): game left, the input row under it, right dock 33 wide and full height', () => {
    const r = allocate(input(120, 50));
    expect(r.tooSmall).toBe(false);
    // 86 − 2 − 26 = 58 cells to type: the input row stays in the game column.
    expect(r.inputSpan).toBe('game');
    expect(r.input).toEqual({ x: 0, y: 49, w: 86, h: 1 });
    expect(r.docks.right!.rect).toEqual({ x: 87, y: 0, w: 33, h: 50 });
    expect(r.game).toEqual({ x: 0, y: 0, w: 86, h: 49 });
    expect(r.panes.map((p) => p.id)).toEqual([...DOCKED_BY_DEFAULT]);
    const heights = r.panes.map((p) => p.content.h);
    // Character 9, the other 36 rows split evenly (ADR 0023); each pane has one heading row (ADR 0178).
    expect(heights).toEqual([9, 9, 9, 9, 9]);
    let y = 0;
    for (const p of r.panes) {
      expect(p.rect.y).toBe(y);
      expect(p.rect.x).toBe(87);
      // Docked chrome (ADR 0178): the heading row, then the content one column narrower (the two half insets).
      expect(p.framed).toBe(false);
      expect(p.docked).toEqual({ head: 1, inset: true });
      expect(p.content).toEqual({ x: 87, y: y + 1, w: 32, h: p.rect.h - 1 });
      y += p.rect.h;
    }
    expect(y).toBe(50);
    expect(r.hidden).toEqual([]);
  });

  it('ignores the stored border of a docked pane: it keeps its heading (ADR 0178)', () => {
    const r = allocate(input(120, 50, legacyLayout(), toggles([], ['timers'])));
    const t = r.panes.find((p) => p.id === 'timers')!;
    expect(t.framed).toBe(false);
    expect(t.docked).toEqual({ head: 1, inset: true });
    expect(t.content).toEqual({ x: t.rect.x, y: t.rect.y + 1, w: t.rect.w - 1, h: t.rect.h - 1 });
    expect(allocate(input(120, 50)).panes).toEqual(r.panes);
  });

  it('gives the docked map no inset: its content is the rect under the heading (ADR 0178)', () => {
    const m = movePane(legacyLayout(), 'map', 'right', { track: 0 }, 0);
    const r = allocate(input(120, 50, m, toggles([], [], true)));
    const map = r.panes.find((p) => p.id === 'map')!;
    expect(map.docked).toEqual({ head: 1, inset: false });
    expect(map.content).toEqual({ x: map.rect.x, y: map.rect.y + 1, w: map.rect.w, h: map.rect.h - 1 });
    // In the bottom dock the map adds nothing along the dock: its rect is its content width.
    const b = allocate(input(120, 50, movePane(legacyLayout(), 'map', 'bottom', { track: 0 }, 0), toggles([], [], true)));
    const bm = b.panes.find((p) => p.id === 'map')!;
    expect(bm.content).toEqual({ x: bm.rect.x, y: bm.rect.y + 1, w: bm.rect.w, h: bm.rect.h - 1 });
  });

  it('leaves out panes that are off and hides a dock with no pane on', () => {
    const r = allocate(input(120, 50, legacyLayout(), toggles(['group', 'comm'])));
    expect(r.panes.map((p) => p.id)).toEqual(['character', 'timers', 'ui']);
    const all = allocate(input(120, 50, legacyLayout(), toggles([...PANE_IDS])));
    expect(all.docks).toEqual({});
    expect(all.game).toEqual({ x: 0, y: 0, w: 120, h: 49 });
    expect(all.collapsed).toEqual([]);
  });

  it('drops panes when the window is short, without touching the toggles', () => {
    const r = allocate(input(120, 18));
    // Wide case: the right dock's 18 rows = every minimum with its heading (12) plus 6, so
    // Character is reserved its 9 (ADR 0178: a heading row where a frame took two).
    expect(r.hidden).toEqual([]);
    expect(r.panes.map((p) => p.content.h)).toEqual([9, 1, 1, 1, 1]);
    // Narrow case (the bar without room to type beside it): 17 rows above the input row, the
    // last of them the edge row toward it (ADR 0178): 16 for the panes.
    const n = allocate(input(120, 18, legacyLayout(), toggles(), 40));
    expect(n.docks.right!.edgeRow).toEqual({ x: 87, y: 16, w: 33, h: 1 });
    expect(n.panes.map((p) => p.content.h)).toEqual([4, 2, 1, 2, 2]);
    const r17 = allocate(input(120, 17));
    expect(r17.tooSmall).toBe(true);
  });

  it('shows the too-small state below 60 × 18', () => {
    expect(allocate(input(59, 40)).tooSmall).toBe(true);
    expect(allocate(input(100, 17)).tooSmall).toBe(true);
    const r = allocate(input(60, 18));
    expect(r.tooSmall).toBe(false);
  });

  it('collapses the side dock when the game pane would get fewer than 30 columns', () => {
    const wide = allocate(input(64, 30));
    expect(wide.game.w).toBe(GAME_MIN_COLS);
    expect(wide.docks.right).toBeDefined();
    const narrow = allocate(input(63, 30));
    expect(narrow.docks.right).toBeUndefined();
    expect(narrow.collapsed).toEqual(['right']);
    expect(narrow.hidden).toEqual([...DOCKED_BY_DEFAULT]);
    expect(narrow.game).toEqual({ x: 0, y: 0, w: 63, h: 29 });
    expect(narrow.input).toEqual({ x: 0, y: 29, w: 63, h: 1 });
  });

  it('keeps the right dock and collapses the left one first (narrow case)', () => {
    let m = movePane(legacyLayout(), 'comm', 'left', { track: 0 }, 0);
    m = setTrackSize(m, 'left', 0, 20);
    const both = allocate(input(120, 40, m));
    // Without a bottom dock the left dock runs to the bottom, beside the input row.
    expect(both.docks.left!.rect).toEqual({ x: 0, y: 0, w: 20, h: 40 });
    // Narrow: the right dock's last row above the input row is its edge row (ADR 0178).
    expect(both.docks.right!.rect).toEqual({ x: 87, y: 0, w: 33, h: 38 });
    expect(both.docks.right!.edgeRow).toEqual({ x: 87, y: 38, w: 33, h: 1 });
    expect(both.docks.left!.edgeRow).toBeUndefined();
    expect(both.game).toEqual({ x: 21, y: 0, w: 120 - 21 - 34, h: 39 });
    // The input row starts at the game pane and runs under the right dock to the screen edge.
    expect(both.input).toEqual({ x: 21, y: 39, w: 120 - 21, h: 1 });
    const r = allocate(input(80, 40, m));
    expect(r.collapsed).toEqual(['left']);
    expect(r.docks.right).toBeDefined();
    expect(r.game.x).toBe(0);
    // The freed width goes to the game column and the input row.
    expect(r.input).toEqual({ x: 0, y: 39, w: 80, h: 1 });
    expect(r.hidden).toEqual(['comm']);
  });

  // Stage 65 feedback round 2: the shared replay on a phone in portrait (a 60-column player) showed
  // Map beside Group but not Map alone: the map alone spans both default lanes (2 × 25 columns).
  it('the default layout in a 60-column player: Map alone collapses in the game; squeezed it shows, as Group alone and both do', () => {
    const only = (...on: BuiltinPaneId[]): AllocateInput['panes'] =>
      Object.fromEntries(PANE_IDS.map((id) => [id, { on: (on as PaneId[]).includes(id), border: true }])) as AllocateInput['panes'];
    const at = (on: BuiltinPaneId[], squeezeSides?: boolean): ReturnType<typeof allocate> =>
      allocate({ layout: defaultLayout(), panes: only(...on), cols: 60, rows: 40, ...(squeezeSides ? { squeezeSides } : {}) });
    // The game: the narrow collapse alone (unchanged).
    expect(at(['map']).collapsed).toEqual(['right']);
    // The player: every one of them, alone or together, shows.
    for (const on of [['map'], ['group'], ['timers'], ['map', 'group'], ['map', 'timers'], ['group', 'timers'], ['map', 'group', 'timers']] as BuiltinPaneId[][]) {
      const r = at(on, true);
      expect(r.collapsed, on.join('+')).toEqual([]);
      expect(r.hidden, on.join('+')).toEqual([]);
      expect(r.panes.map((p) => p.id).sort(), on.join('+')).toEqual([...on].sort());
      expect(r.game.w, on.join('+')).toBeGreaterThanOrEqual(GAME_MIN_COLS);
    }
    // The map alone gives up what the game pane lacks: 60 − 30 − 1 = 29 columns.
    const map = at(['map'], true);
    expect(map.docks.right!.rect.w).toBe(29);
    expect(map.game.w).toBe(GAME_MIN_COLS);
    // Where it fits, squeezing changes nothing.
    expect(allocate({ layout: defaultLayout(), panes: only('map'), cols: 120, rows: 40, squeezeSides: true })).toEqual(
      allocate({ layout: defaultLayout(), panes: only('map'), cols: 120, rows: 40 }),
    );
  });

  it('squeezed, both side docks give up columns, the right one first, down to their minimums', () => {
    let m = movePane(legacyLayout(), 'comm', 'left', { track: 0 }, 0);
    m = setTrackSize(m, 'left', 0, 20);
    // 70 columns: 30 for the game; the docks want 20 + 1 and 33 + 1 = 55.
    const r = allocate({ ...input(70, 40, m), squeezeSides: true });
    expect(r.collapsed).toEqual([]);
    expect(r.docks.left!.rect.w).toBe(20);
    expect(r.docks.right!.rect.w).toBe(70 - 30 - 21 - 1);
    expect(r.game.w).toBe(GAME_MIN_COLS);
    // 60 columns: the right dock at its minimum, the left one gives up the rest.
    const n = allocate({ ...input(60, 40, m), squeezeSides: true });
    expect(n.collapsed).toEqual([]);
    expect(n.docks.right!.rect.w).toBe(SIDE_DOCK_MIN);
    expect(n.docks.left!.rect.w).toBe(60 - 30 - 2 - SIDE_DOCK_MIN);
    expect(n.game.w).toBe(GAME_MIN_COLS);
  });

  it('keeps the left dock when only it fits', () => {
    let m = setTrackSize(legacyLayout(), 'right', 0, 50);
    m = movePane(m, 'ui', 'left', { track: 0 }, 0);
    m = setTrackSize(m, 'left', 0, 12);
    const r = allocate(input(70, 30, m));
    expect(r.collapsed).toEqual(['right']);
    expect(r.docks.left!.rect.w).toBe(12);
  });

  it('lays out the bottom dock under the input row at the full screen width, side by side (wide case, ADR 0101, 0102)', () => {
    let m = movePane(legacyLayout(), 'comm', 'bottom', { track: 0 }, 0);
    m = movePane(m, 'ui', 'bottom', { track: 0 }, 1);
    const r = allocate(input(120, 50, m));
    const b = r.docks.bottom!;
    // Game rows 0–37, input row 38, gap row 39, bottom dock rows 40–49.
    expect(b.rect).toEqual({ x: 0, y: 40, w: 120, h: 10 });
    expect(r.game).toEqual({ x: 0, y: 0, w: 86, h: 38 });
    expect(r.input).toEqual({ x: 0, y: 38, w: 86, h: 1 });
    // The right dock runs down beside the input row to the gap row.
    expect(r.docks.right!.rect).toEqual({ x: 87, y: 0, w: 33, h: 39 });
    const [comm, ui] = r.panes.filter((p) => p.dock === 'bottom');
    // Comm's 30 columns plus its two half insets (ADR 0178).
    expect(comm!.rect).toEqual({ x: 0, y: 40, w: 31, h: 10 });
    expect(comm!.content).toEqual({ x: 0, y: 41, w: 30, h: 9 });
    // UI takes the leftover columns, out to the screen edge.
    expect(ui!.rect).toEqual({ x: 31, y: 40, w: 120 - 31, h: 10 });
    expect(ui!.content.h).toBe(9);
    expect(r.docks.right!.edgeRow).toBeUndefined();
  });

  it('shrinks the bottom dock to keep the game pane 5 rows high, then hides it', () => {
    const m = movePane(legacyLayout(), 'comm', 'bottom', { track: 0 }, 0);
    const r = allocate(input(120, 18, setTrackSize(m, 'bottom', 0, 20)));
    // 18 rows: game 5 + input 1 + gap 1 leave 11 for the bottom dock.
    expect(r.game.h).toBe(5);
    expect(r.input).toEqual({ x: 0, y: 5, w: 86, h: 1 });
    expect(r.docks.bottom!.rect).toEqual({ x: 0, y: 7, w: 120, h: 11 });
    // Wide case: the right dock keeps the game pane's 5 rows and the input
    // row's; its panes drop in DROP_ORDER until Character (3 + its heading)
    // and UI (1 + 1) fit (ADR 0101, 0102, 0178).
    expect(r.docks.right!.rect).toEqual({ x: 87, y: 0, w: 33, h: 6 });
    expect(r.docks.right!.panes).toEqual(['character', 'ui']);
    expect(r.hidden).toEqual(['group', 'timers']);
    // A track below the minimum is shown at the minimum (ADR 0064).
    const small = allocate(input(120, 18, setTrackSize(m, 'bottom', 0, 2)));
    expect(small.docks.bottom!.rect.h).toBe(3);
    // A dock whose tracks cannot all get their minimum collapses: 4 tracks × 3 > 11.
    let four = m;
    for (const [k, id] of (['ui', 'group', 'timers'] as const).entries()) four = moveToNewTrack(four, id, 'bottom', k + 1, 3);
    expect(four.docks.bottom.tracks).toHaveLength(4);
    const c = allocate(input(120, 18, four));
    expect(c.collapsed).toEqual(['bottom']);
    expect(c.hidden).toEqual(expect.arrayContaining(['comm', 'ui', 'group', 'timers']));
    expect(c.game.h).toBe(17);
  });

  it('lays out the top dock above the game pane, side by side, between the side docks (narrow case)', () => {
    let m = movePane(legacyLayout(), 'comm', 'top', { track: 0 }, 0);
    m = movePane(m, 'group', 'left', { track: 0 }, 0);
    m = setTrackSize(m, 'left', 0, 20);
    const r = allocate(input(120, 50, m));
    const t = r.docks.top!;
    expect(t.rect).toEqual({ x: 21, y: 0, w: 120 - 21 - 34, h: 10 });
    expect(r.game).toEqual({ x: 21, y: 11, w: 120 - 21 - 34, h: 49 - 11 });
    expect(r.docks.left!.rect).toEqual({ x: 0, y: 0, w: 20, h: 50 });
    expect(r.docks.right!.rect).toEqual({ x: 87, y: 0, w: 33, h: 48 });
    expect(r.docks.right!.edgeRow).toEqual({ x: 87, y: 48, w: 33, h: 1 });
    const comm = r.panes.find((p) => p.id === 'comm')!;
    expect(comm).toMatchObject({ dock: 'top', index: 0, rect: t.rect });
    expect(r.panes.map((p) => p.dock)).toEqual(['left', 'right', 'right', 'right', 'top']);
    expect(r.input).toEqual({ x: 21, y: 49, w: 120 - 21, h: 1 });
  });

  it('fits top and bottom docks together and keeps the game pane 5 rows high (wide case)', () => {
    let m = movePane(legacyLayout(), 'comm', 'top', { track: 0 }, 0);
    m = movePane(m, 'ui', 'bottom', { track: 0 }, 0);
    const r = allocate(input(120, 50, m));
    // The top dock stays as wide as the game pane; the bottom dock spans the screen.
    expect(r.docks.top!.rect).toEqual({ x: 0, y: 0, w: 86, h: 10 });
    expect(r.docks.bottom!.rect).toEqual({ x: 0, y: 40, w: 120, h: 10 });
    expect(r.game).toEqual({ x: 0, y: 11, w: 86, h: 27 });
    expect(r.input).toEqual({ x: 0, y: 38, w: 86, h: 1 });
    // The right dock runs from the top past the top dock, the game pane and the input row down to the gap row.
    expect(r.docks.right!.rect).toEqual({ x: 87, y: 0, w: 33, h: 39 });
    // 18 rows: game 5 + input 1 leave 12 for docks and gaps.
    const s = allocate(input(120, 18, m));
    expect(s.game.h).toBe(5);
    expect(s.docks.top!.rect.h).toBe(3);
    expect(s.docks.bottom!.rect.h).toBe(7);
    expect(s.game.y).toBe(4);
    expect(s.input.y).toBe(9);
    expect(s.docks.bottom!.rect.y).toBe(11);
    // The bottom dock gives up rows so the top dock gets its minimum
    // (a lane of 2 counts as 3, ADR 0064).
    const t = allocate(input(120, 18, setTrackSize(setTrackSize(m, 'bottom', 0, 8), 'top', 0, 2)));
    expect(t.docks.top!.rect.h).toBe(3);
    expect(t.docks.bottom!.rect.h).toBe(7);
    // A top dock that cannot get its minimum collapses; the bottom dock stays.
    let tt = setTrackSize(m, 'bottom', 0, 8);
    tt = moveToNewTrack(tt, 'group', 'top', 1, 3);
    tt = moveToNewTrack(tt, 'timers', 'top', 2, 3);
    const u = allocate(input(120, 18, tt));
    expect(u.collapsed).toEqual(['top']);
    expect(u.hidden).toEqual(expect.arrayContaining(['comm', 'group', 'timers']));
    expect(u.docks.bottom!.rect.h).toBe(8);
    expect(u.game).toEqual({ x: 0, y: 0, w: 86, h: 17 - 9 });
  });

  it('stacks the centre column: top dock, game, input row; the bottom dock across the screen; either input row case (ADR 0101, 0102)', () => {
    let m = movePane(legacyLayout(), 'comm', 'top', { track: 0 }, 0);
    m = movePane(m, 'ui', 'bottom', { track: 0 }, 0);
    m = movePane(m, 'group', 'left', { track: 0 }, 0);
    const seen = new Set<string>();
    for (const [cols, rows] of [[120, 50], [100, 30], [70, 18], [200, 80], [160, 40]] as const) {
      const r = allocate(input(cols, rows, m));
      const t = r.docks.top;
      const b = r.docks.bottom;
      const rd = r.docks.right;
      seen.add(r.inputSpan);
      expect(r.input.h).toBe(1);
      expect(r.input.x).toBe(r.game.x);
      // Narrow: on under the right dock to the screen edge; wide (or no right dock): the game column.
      expect(r.inputSpan).toBe(rd && !inputFitsGameColumn(r.game.w, BAR_FS) ? 'screen' : 'game');
      expect(r.input.w).toBe(r.inputSpan === 'screen' ? cols - r.input.x : r.game.w);
      expect(r.input.y).toBe(r.game.y + r.game.h);
      expect(r.game.h).toBeGreaterThanOrEqual(5);
      expect(r.game.w).toBeGreaterThanOrEqual(GAME_MIN_COLS);
      if (t) expect(t.rect.y + t.rect.h + 1).toBe(r.game.y);
      if (b) {
        expect(r.input.y + 1 + 1).toBe(b.rect.y);
        expect(b.rect.y + b.rect.h).toBe(rows);
        expect(b.rect).toMatchObject({ x: 0, w: cols });
      } else {
        expect(r.input.y + 1).toBe(rows);
      }
      // The left dock ends at the gap row above the bottom dock (beside the
      // input row); the right dock there too (wide) or right above the input row (narrow).
      const l = r.docks.left;
      if (l) expect(l.rect).toMatchObject({ y: 0, h: b ? b.rect.y - 1 : rows });
      if (l) expect(l.rect.y + l.rect.h).toBe(r.input.y + 1);
      // Narrow: the right dock's last row is its edge row toward the input row (ADR 0178).
      if (rd) expect(rd.rect).toMatchObject({ y: 0, h: r.inputSpan === 'screen' ? r.input.y - 1 : r.input.y + 1 });
      if (rd) expect(rd.edgeRow).toEqual(r.inputSpan === 'screen' ? { x: rd.rect.x, y: r.input.y - 1, w: rd.rect.w, h: 1 } : undefined);
      if (rd) expect(rd.rect.x + rd.rect.w).toBe(cols);
    }
    expect([...seen].sort()).toEqual(['game', 'screen']);
  });

  it('never drops the input row, even when every dock is crowded', () => {
    let m = movePane(legacyLayout(), 'comm', 'top', { track: 0 }, 0);
    m = movePane(m, 'ui', 'bottom', { track: 0 }, 0);
    m = setTrackSize(setTrackSize(m, 'top', 0, 40), 'bottom', 0, 40);
    const r = allocate(input(60, 18, m));
    expect(r.input).toEqual({ x: 0, y: r.game.y + 5, w: r.game.w, h: 1 });
    expect(r.game.h).toBe(5);
  });

  it('never makes a side dock narrower than 10 cells', () => {
    const r = allocate(input(120, 30, setTrackSize(legacyLayout(), 'right', 0, 3)));
    expect(r.docks.right!.rect.w).toBe(10);
  });

  it('reports the model index of every shown pane', () => {
    const r = allocate(input(120, 50, legacyLayout(), toggles(['timers'])));
    expect(r.panes.map((p) => p.index)).toEqual([0, 2, 3, 4]);
  });

  it('lays floating panes over the game, in z-order, without changing the docks', () => {
    let m = floatPane(legacyLayout(), 'comm', { x: 10, y: 5, w: 30, h: 12 });
    m = floatPane(m, 'group', { x: 20, y: 8, w: 20, h: 6 });
    const r = allocate(input(120, 50, m));
    // The right dock holds the other three; the game pane is unchanged.
    expect(r.game).toEqual({ x: 0, y: 0, w: 86, h: 49 });
    expect(r.docks.right!.panes).toEqual(['character', 'timers', 'ui']);
    const floats = r.panes.filter((p) => p.dock === 'float');
    // Index 0 is the map's default entry (off, ADR 0020), 1 Statistics' (off, ADR 0109).
    expect(floats.map((p) => [p.id, p.index])).toEqual([
      ['comm', 2],
      ['group', 3],
    ]);
    expect(floats[0]!.rect).toEqual({ x: 10, y: 5, w: 30, h: 12 });
    expect(floats[0]!.content).toEqual({ x: 11, y: 6, w: 28, h: 10 });
    expect(r.panes.slice(0, 3).every((p) => p.dock === 'right')).toBe(true);
    // Off: not shown and not hidden-for-space.
    const off = allocate(input(120, 50, m, toggles(['comm'], ['group'])));
    expect(off.panes.filter((p) => p.dock === 'float').map((p) => p.id)).toEqual(['group']);
    expect(off.panes.find((p) => p.id === 'group')!.content).toEqual({ x: 20, y: 8, w: 20, h: 6 });
    expect(off.hidden).toEqual([]);
  });

  it('clamps floating panes into the whole window, shrinking them if needed', () => {
    const m = floatPane(legacyLayout(), 'comm', { x: 100, y: 45, w: 40, h: 30 });
    const r = allocate(input(120, 50, m));
    expect(r.panes.find((p) => p.id === 'comm')!.rect).toEqual({ x: 80, y: 20, w: 40, h: 30 });
    const small = allocate(input(60, 18, m));
    expect(small.panes.find((p) => p.id === 'comm')!.rect).toEqual({ x: 20, y: 0, w: 40, h: 18 });
    // It may lie over the input row.
    const low = allocate(input(120, 50, floatPane(legacyLayout(), 'comm', { x: 0, y: 45, w: 36, h: 14 })));
    expect(low.panes.find((p) => p.id === 'comm')!.rect).toEqual({ x: 0, y: 36, w: 36, h: 14 });
    // The model is untouched.
    expect(m.floating.find((f) => f.id === 'comm')).toEqual({ id: 'comm', x: 100, y: 45, w: 40, h: 30 });
    expect(allocate(input(59, 18, m)).tooSmall).toBe(true);
    expect(allocate(input(59, 18, m)).hidden).toContain('comm');
  });

  it('places the map at its default spot until it is moved (ADR 0020)', () => {
    const r = allocate(input(200, 60, legacyLayout(), toggles([], [], true)));
    const map = r.panes.find((p) => p.id === 'map')!;
    expect(map.dock).toBe('float');
    // Top-right corner of the game pane, 21 % × 27 % of the window (ADR 0078).
    expect(r.game).toEqual({ x: 0, y: 0, w: 166, h: 59 });
    expect(map.rect).toEqual({ x: 124, y: 0, w: 42, h: 16 });
    // A narrow window: shifted inside, never off screen.
    const narrow = allocate(input(70, 20, legacyLayout(), toggles([], [], true)));
    const n = narrow.panes.find((p) => p.id === 'map')!.rect;
    expect(n.x).toBeGreaterThanOrEqual(0);
    expect(n.x + n.w).toBeLessThanOrEqual(70);
    // Moved or resized: a stored rectangle without `auto`.
    const moved = setFloatRect(legacyLayout(), 'map', { x: 3, y: 4, w: 50, h: 20 });
    expect(moved.floating[0]).toEqual({ id: 'map', x: 3, y: 4, w: 50, h: 20 });
    const again = allocate(input(200, 60, moved, toggles([], [], true)));
    expect(again.panes.find((p) => p.id === 'map')!.rect).toEqual({ x: 3, y: 4, w: 50, h: 20 });
  });

  it('keeps a floating pane at least the frame plus its minimum content', () => {
    expect(floatMin('character', true)).toEqual({ w: 10, h: 5 });
    expect(floatMin('comm', false)).toEqual({ w: 8, h: 1 });
    expect(clampFloat({ x: 5, y: 5, w: 2, h: 2 }, floatMin('character', true), 100, 40)).toEqual({ x: 5, y: 5, w: 10, h: 5 });
  });
});

describe('allocate: dock tracks (ADR 0179; the lanes of ADR 0064)', () => {
  /** Right dock: track 0 (outer) = character, timers, comm, ui; track 1 (inner, 20 wide) = group. */
  const rightTwo = (): LayoutModel => moveToNewTrack(legacyLayout(), 'group', 'right', 1, 20);

  it('puts two tracks of the right dock side by side, track 0 at the screen edge (narrow case)', () => {
    const r = allocate(input(120, 50, rightTwo()));
    const d = r.docks.right!;
    // The last row above the input row is the edge row (ADR 0178).
    expect(d.rect).toEqual({ x: 67, y: 0, w: 53, h: 48 });
    expect(d.edgeRow).toEqual({ x: 67, y: 48, w: 53, h: 1 });
    expect(d.tracks.map((l) => [l.index, l.rect])).toEqual([
      [0, { x: 87, y: 0, w: 33, h: 48 }],
      [1, { x: 67, y: 0, w: 20, h: 48 }],
    ]);
    expect(d.tracks.map((l) => l.panes)).toEqual([['character', 'timers', 'comm', 'ui'], ['group']]);
    expect(d.panes).toEqual(['character', 'timers', 'comm', 'ui', 'group']);
    expect(r.game).toEqual({ x: 0, y: 0, w: 66, h: 49 });
    const group = r.panes.find((p) => p.id === 'group')!;
    expect(group).toMatchObject({ dock: 'right', track: 1, item: 0, part: null, index: 0, rect: { x: 67, y: 0, w: 20, h: 48 } });
    // Each track is split along its length on its own: track 0 fills the height above the edge row.
    const track0 = r.panes.filter((p) => p.track === 0);
    expect(track0.reduce((n, p) => n + p.rect.h, 0)).toBe(48);
    expect(r.input).toEqual({ x: 0, y: 49, w: 120, h: 1 });
    expect(r.panes.map((p) => p.id)).toEqual(['character', 'timers', 'comm', 'ui', 'group']);
  });

  it('puts two tracks of the left dock side by side, track 0 at the left edge', () => {
    let m = movePane(legacyLayout(), 'comm', 'left', { track: 0 }, 0);
    m = moveToNewTrack(m, 'ui', 'left', 1, 15);
    const r = allocate(input(140, 50, m));
    const d = r.docks.left!;
    expect(d.rect).toEqual({ x: 0, y: 0, w: 48, h: 50 });
    expect(d.tracks.map((l) => l.rect)).toEqual([
      { x: 0, y: 0, w: 33, h: 50 },
      { x: 33, y: 0, w: 15, h: 50 },
    ]);
    expect(r.game.x).toBe(49);
    expect(r.panes.find((p) => p.id === 'ui')).toMatchObject({ dock: 'left', track: 1, rect: { x: 33, y: 0, w: 15, h: 50 } });
  });

  it('stacks tracks of the top and bottom docks as rows, track 0 at the screen edge', () => {
    let m = moveToNewTrack(legacyLayout(), 'comm', 'top', 0, 6);
    m = moveToNewTrack(m, 'ui', 'top', 1, 4);
    m = moveToNewTrack(m, 'group', 'bottom', 0, 5);
    m = moveToNewTrack(m, 'timers', 'bottom', 1, 3);
    const r = allocate(input(120, 50, m));
    expect(r.docks.top!.rect).toEqual({ x: 0, y: 0, w: 86, h: 10 });
    expect(r.docks.top!.tracks.map((l) => l.rect)).toEqual([
      { x: 0, y: 0, w: 86, h: 6 },
      { x: 0, y: 6, w: 86, h: 4 },
    ]);
    expect(r.docks.bottom!.rect).toEqual({ x: 0, y: 42, w: 120, h: 8 });
    expect(r.docks.bottom!.tracks.map((l) => l.rect)).toEqual([
      { x: 0, y: 45, w: 120, h: 5 },
      { x: 0, y: 42, w: 120, h: 3 },
    ]);
    expect(r.game).toEqual({ x: 0, y: 11, w: 86, h: 41 - 11 - 1 });
    expect(r.panes.find((p) => p.id === 'timers')).toMatchObject({ dock: 'bottom', track: 1, rect: { x: 0, y: 42, w: 120, h: 3 } });
    // Dock by dock (left, right, top, bottom), track by track.
    expect(r.panes.map((p) => p.id)).toEqual(['character', 'comm', 'ui', 'group', 'timers']);
  });

  it('leaves out a track whose panes are all hidden: the dock is that much narrower (wide case)', () => {
    const r = allocate(input(120, 50, rightTwo(), toggles(['group'])));
    expect(r.docks.right!.rect).toEqual({ x: 87, y: 0, w: 33, h: 50 });
    expect(r.docks.right!.tracks.map((l) => l.index)).toEqual([0]);
    expect(r.game.w).toBe(86);
    // The outer track hidden: the inner one moves to the screen edge.
    const o = allocate(input(120, 50, rightTwo(), toggles(['character', 'timers', 'comm', 'ui'])));
    expect(o.docks.right!.tracks.map((l) => [l.index, l.rect])).toEqual([[1, { x: 100, y: 0, w: 20, h: 50 }]]);
    expect(o.panes.map((p) => [p.id, p.track])).toEqual([['group', 1]]);
  });

  it('a track keeps its stored size whichever of its panes are shown', () => {
    for (const off of [['timers'], ['character', 'timers', 'comm'], ['ui']] as PaneId[][]) {
      const r = allocate(input(120, 50, rightTwo(), toggles(off)));
      expect(r.docks.right!.tracks.map((l) => l.rect.w)).toEqual([33, 20]);
    }
  });

  it('counts a track below the side dock minimum as the minimum', () => {
    const m = setTrackSize(rightTwo(), 'right', 1, 4);
    expect(allocate(input(120, 50, m)).docks.right!.rect.w).toBe(43);
  });

  it('collapses a side dock with all its tracks when the game pane gets too narrow', () => {
    // 53 + 1 + 30 = 84 columns needed.
    expect(allocate(input(84, 30, rightTwo())).docks.right!.tracks).toHaveLength(2);
    const narrow = allocate(input(83, 30, rightTwo()));
    expect(narrow.docks.right).toBeUndefined();
    expect(narrow.collapsed).toEqual(['right']);
    expect(narrow.hidden).toEqual(['character', 'timers', 'comm', 'ui', 'group']);
    expect(narrow.game.w).toBe(83);
  });

  it('shrinks the inner tracks of the top/bottom dock first, down to their minimum', () => {
    let m = moveToNewTrack(legacyLayout(), 'comm', 'bottom', 0, 6);
    m = moveToNewTrack(m, 'ui', 'bottom', 1, 6);
    // 20 rows: game 5 + input 1 + gap 1 leave 13 of the wanted 12: fits.
    expect(allocate(input(120, 20, m)).docks.bottom!.tracks.map((l) => l.rect.h)).toEqual([6, 6]);
    // 18 rows leave 11: the inner track gives up one row.
    const r = allocate(input(120, 18, m));
    expect(r.docks.bottom!.rect).toEqual({ x: 0, y: 7, w: 120, h: 11 });
    expect(r.docks.bottom!.tracks.map((l) => [l.index, l.rect.h])).toEqual([[0, 6], [1, 5]]);
    // Down to the minimum: the inner track stops at 3, the outer gives up the rest.
    const big = setTrackSize(setTrackSize(m, 'bottom', 0, 6), 'bottom', 1, 4);
    const t = allocate(input(120, 18, moveToNewTrack(big, 'group', 'top', 0, 5)));
    expect(t.docks.top!.rect.h).toBe(3);
    expect(t.docks.bottom!.tracks.map((l) => l.rect.h)).toEqual([4, 3]);
    expect(t.game.h).toBe(5);
  });
});

describe('allocate: per-track minimum (ADR 0065)', () => {
  const BAR = 'mybar/bar' as PaneId;
  /** Built-in toggles plus the bar, present, bare in a dock (its script's `border = false`, ADR 0178) unless `framed`. */
  const withBar = (framed = false): Pick<AllocateInput, 'panes' | 'present' | 'bare'> => ({
    panes: { ...toggles(), [BAR]: { on: true, border: framed } },
    present: new Set<PaneId>([BAR]),
    ...(framed ? {} : { bare: new Set<PaneId>([BAR]) }),
  });
  const barLayout = (size = 1): LayoutModel =>
    placeScriptPane(legacyLayout(), BAR, { dock: 'bottom', rows: size, cols: 80, border: false, lane: 'own' });

  it('a bare script pane alone in a bottom track is one row, the input row right above the gap', () => {
    const r = allocate({ ...input(120, 40, barLayout()), ...withBar() });
    expect(r.docks.bottom!.tracks.map((l) => [l.index, l.rect.h, l.min])).toEqual([[0, 1, 1]]);
    expect(r.docks.bottom!.rect).toEqual({ x: 0, y: 39, w: 120, h: 1 });
    // No heading; the half insets still apply (ADR 0178).
    expect(r.panes.find((p) => p.id === BAR)).toMatchObject({
      rect: { x: 0, y: 39, w: 120, h: 1 },
      content: { x: 0, y: 39, w: 119, h: 1 },
      framed: false,
      docked: { head: 0, inset: true },
    });
    expect(r.input.y).toBe(37);
  });

  it('bare follows the `bare` input only: the stored border does not matter in a dock (ADR 0178)', () => {
    // Stored border off, not bare: a heading, a 2-row track.
    const titled = allocate({ ...input(120, 40, barLayout()), panes: { ...toggles(), [BAR]: { on: true, border: false } }, present: new Set([BAR]), bare: new Set() });
    expect(titled.panes.find((p) => p.id === BAR)!.docked).toEqual({ head: 1, inset: true });
    expect(titled.docks.bottom!.tracks[0]!.rect.h).toBe(2);
    // Stored border on, bare: no heading.
    const bare = allocate({ ...input(120, 40, barLayout()), ...withBar(true), bare: new Set([BAR]) });
    expect(bare.panes.find((p) => p.id === BAR)!.docked).toEqual({ head: 0, inset: true });
    // A built-in pane is never bare.
    const b = allocate({ ...input(120, 40), bare: new Set<PaneId>(['comm']) });
    expect(b.panes.find((p) => p.id === 'comm')!.docked!.head).toBe(1);
    expect(allocate(input(120, 40, legacyLayout(), toggles([], ['comm']))).panes.find((p) => p.id === 'comm')!.docked!.head).toBe(1);
    // Without the input (interim, until the cockpit passes it): a script pane with its stored border off is bare.
    const legacy = allocate({ ...input(120, 40, barLayout()), panes: { ...toggles(), [BAR]: { on: true, border: false } }, present: new Set([BAR]) });
    expect(legacy.panes.find((p) => p.id === BAR)!.docked).toEqual({ head: 0, inset: true });
  });

  it('a titled script pane track is at least 2; a track with a built-in keeps the dock minimum', () => {
    expect(allocate({ ...input(120, 40, barLayout()), ...withBar(true) }).docks.bottom!.tracks[0]!.rect.h).toBe(2);
    // Comm joins the bar's track: the track is at least 3 rows again.
    const m = movePane(barLayout(), 'comm', 'bottom', { track: 0 }, 1);
    const r = allocate({ ...input(120, 40, m), ...withBar() });
    expect(r.docks.bottom!.tracks[0]!.min).toBe(3);
    expect(r.docks.bottom!.tracks[0]!.rect.h).toBe(3);
  });

  it('a dock with a bar track collapses only below the sum of the track minimums', () => {
    // Bar (1) + a 3-row track of Comm: 18 rows leave 11 for the docks.
    let m = moveToNewTrack(barLayout(), 'comm', 'bottom', 1, 10);
    const r = allocate({ ...input(120, 18, m), ...withBar() });
    expect(r.docks.bottom!.tracks.map((l) => [l.index, l.rect.h])).toEqual([[0, 1], [1, 10]]);
    m = setTrackSize(m, 'bottom', 1, 20);
    const t = allocate({ ...input(120, 18, m), ...withBar() });
    expect(t.docks.bottom!.tracks.map((l) => [l.index, l.rect.h])).toEqual([[0, 1], [1, 10]]);
    expect(t.collapsed).toEqual([]);
  });

  it('shrinkTracks takes each track down to its own minimum, inner tracks first', () => {
    expect(shrinkTracks([1, 10, 6], 9, [1, 3, 3])).toEqual([1, 5, 3]);
    expect(shrinkTracks([1, 10], 4, [1, 3])).toEqual([1, 3]);
  });

  it('paneCrossMin: side docks SIDE_DOCK_MIN; built-ins 3; script panes 1 + the heading', () => {
    expect(paneCrossMin(BAR, 'right', false)).toBe(SIDE_DOCK_MIN);
    expect(paneCrossMin('comm', 'bottom', false)).toBe(3);
    expect(paneCrossMin('comm', 'top', true)).toBe(3);
    expect(paneCrossMin(BAR, 'top', false)).toBe(1);
    expect(paneCrossMin(BAR, 'bottom', true)).toBe(2);
  });

  it('dockedChrome: the heading along a side dock, the insets along the top/bottom dock; the map has no inset', () => {
    expect(dockedChrome('comm', 'right', false)).toEqual({ head: 1, inset: true, along: 1, cross: 1 });
    expect(dockedChrome('comm', 'bottom', false)).toEqual({ head: 1, inset: true, along: 1, cross: 1 });
    expect(dockedChrome('map', 'left', false)).toEqual({ head: 1, inset: false, along: 1, cross: 0 });
    expect(dockedChrome('map', 'top', false)).toEqual({ head: 1, inset: false, along: 0, cross: 1 });
    expect(dockedChrome(BAR, 'right', true)).toEqual({ head: 0, inset: true, along: 0, cross: 1 });
    expect(dockedChrome(BAR, 'bottom', true)).toEqual({ head: 0, inset: true, along: 1, cross: 0 });
  });

  it('built-in layouts allocate as before', () => {
    const r = allocate(input(120, 40));
    expect(r.docks.right!.tracks.map((l) => l.min)).toEqual([SIDE_DOCK_MIN]);
    const m = moveToNewTrack(legacyLayout(), 'comm', 'bottom', 0, 2);
    expect(allocate(input(120, 40, m)).docks.bottom!.tracks[0]!.rect.h).toBe(3);
  });
});

describe('shareCells (ADR 0179)', () => {
  const total = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);

  it('gives the weights themselves when they sum to the total', () => {
    expect(shareCells(50, [25, 25])).toEqual([25, 25]);
    expect(shareCells(53, [33, 20], [10, 10])).toEqual([33, 20]);
  });

  it('is proportional, in whole cells, and sums to the total exactly', () => {
    expect(shareCells(60, [1, 2])).toEqual([20, 40]);
    expect(shareCells(10, [1, 1, 1])).toEqual([4, 3, 3]);
    expect(shareCells(11, [1, 1, 1])).toEqual([4, 4, 3]);
    for (let t = 30; t <= 140; t++) {
      const s = shareCells(t, [25, 33, 17], [10, 10, 10]);
      expect(total(s)).toBe(t);
      for (const v of s) expect(v).toBeGreaterThanOrEqual(10);
    }
  });

  it('a cell left over goes to the share furthest behind its proportion, the earlier share on a tie', () => {
    expect(shareCells(49, [25, 25])).toEqual([25, 24]);
    expect(shareCells(10, [2, 1])).toEqual([7, 3]); // 6.67 and 3.33
    expect(shareCells(11, [2, 1])).toEqual([7, 4]); // 7.33 and 3.67
  });

  it('a share under its minimum gets the minimum and the others share the rest', () => {
    expect(shareCells(40, [1, 9], [10, 10])).toEqual([10, 30]);
    expect(shareCells(45, [1, 5, 4], [10, 10, 10])).toEqual([10, 19, 16]);
    // Holding one up can push another under its minimum.
    expect(shareCells(31, [1, 10, 9], [10, 10, 10])).toEqual([10, 11, 10]);
  });

  it('weights of zero share evenly; a total under the minimums takes from the later shares', () => {
    expect(shareCells(9, [0, 0, 0])).toEqual([3, 3, 3]);
    expect(shareCells(25, [1, 1, 1], [10, 10, 10])).toEqual([10, 10, 5]);
    expect(shareCells(0, [1, 1])).toEqual([0, 0]);
    expect(shareCells(7, [])).toEqual([]);
  });
});

describe('allocate: splits (ADR 0179; the spans of ADR 0067)', () => {
  const box = (r: ReturnType<typeof allocate>, id: PaneId) => r.panes.find((p) => p.id === id);
  const rect = (r: ReturnType<typeof allocate>, id: PaneId) => box(r, id)?.rect;
  const P = (id: PaneId, desired: number): DockPane => ({ id, desired });
  /** `m` with `dock` replaced by `d`, written as lanes and spans; its panes are taken out of the rest of the layout. */
  const withDock = (m: LayoutModel, dock: DockId, d: LanesDock): LayoutModel => {
    const state = lanesDock(d, dock);
    const mine = new Set(dockPanes(state).map((p) => p.id));
    const out = structuredClone(m);
    for (const k of DOCK_IDS) {
      for (const t of out.docks[k].tracks) t.items = t.items.filter((i) => isSplit(i) || !mine.has(i.id));
      normalizeDock(out.docks[k]);
    }
    out.floating = out.floating.filter((f) => !mine.has(f.id));
    out.docks[dock] = state;
    return out;
  };
  /** Lane 0 (33) = character 9, timers 8, comm 10, ui 5; lane 1 (20) = group 6. */
  const TWO: LanesDock = {
    lanes: [
      { size: 33, panes: [P('character', 9), P('timers', 8), P('comm', 10), P('ui', 5)] },
      { size: 20, panes: [P('group', 6)] },
    ],
  };
  /** The right dock as two tracks (lanes without spans). */
  const twoRight = (): LayoutModel => withDock(legacyLayout(), 'right', TWO);
  /** The cells across each dock: its tracks, a split's parts for its track. */
  const columns = (r: ReturnType<typeof allocate>): Rect[][] =>
    Object.values(r.docks).map((d) => d.tracks.flatMap((t) => (t.splits.length > 0 ? t.splits.flatMap((s) => s.parts.map((p) => p.rect)) : [t.rect])));
  /** The same as allocate's result, without what tells a split apart (for equivalence checks). */
  const plain = (r: ReturnType<typeof allocate>) => ({
    game: r.game,
    input: r.input,
    panes: r.panes.map((p) => [p.id, p.rect]),
    columns: columns(r),
  });

  it('lanes with a span that is not shown allocate exactly as the lanes alone', () => {
    const base = twoRight();
    const withSpan = withDock(legacyLayout(), 'right', { ...TWO, head: [P('map', 20)] });
    expect(base.docks.right.tracks).toHaveLength(2);
    expect(withSpan.docks.right.tracks).toHaveLength(1);
    // The map is off: only the split shows.
    for (const [c, rw] of [[200, 70], [120, 40], [60, 18]] as const) {
      const a = allocate(input(c, rw, base));
      const b = allocate(input(c, rw, withSpan));
      expect(plain(b)).toEqual(plain(a));
    }
    // The legacy default: one track, no split.
    const d = allocate(input(120, 40));
    expect(d.docks.right!.tracks.map((t) => [t.rect, t.splits])).toEqual([[d.docks.right!.rect, []]]);
  });

  it('right dock: a pane across the track, the split below it (wide case)', () => {
    const m = withDock(legacyLayout(), 'right', { ...TWO, head: [P('map', 20)] });
    const r = allocate(input(200, 70, m, toggles([], [], true)));
    const dock = r.docks.right!;
    // The full 70 rows: the input row stays in the game column (ADR 0102).
    expect(dock.rect).toEqual({ x: 147, y: 0, w: 53, h: 70 });
    // The split's desired 36 (part 0 with its four headings), map 22 + 1: the 11 left over go to the
    // map (it ranks above the split's best, UI).
    expect(rect(r, 'map')).toEqual({ x: 147, y: 0, w: 53, h: 34 });
    expect(dock.tracks).toHaveLength(1);
    const track = dock.tracks[0]!;
    expect(track).toMatchObject({ index: 0, rect: dock.rect, mode: 'fit', min: 20 });
    expect(track.splits).toHaveLength(1);
    expect(track.splits[0]).toMatchObject({ item: 1, rect: { x: 147, y: 34, w: 53, h: 36 } });
    expect(track.splits[0]!.parts.map((p) => [p.index, p.rect, p.panes, p.min])).toEqual([
      [0, { x: 167, y: 34, w: 33, h: 36 }, ['character', 'timers', 'comm', 'ui'], 10],
      [1, { x: 147, y: 34, w: 20, h: 36 }, ['group'], 10],
    ]);
    expect(rect(r, 'character')).toEqual({ x: 167, y: 34, w: 33, h: 10 });
    expect(rect(r, 'group')!.y).toBe(34);
    expect(box(r, 'map')).toMatchObject({ dock: 'right', track: 0, item: 0, part: null, index: 0, framed: false, docked: { head: 1, inset: false } });
    expect(box(r, 'timers')).toMatchObject({ dock: 'right', track: 0, item: 1, part: 0, index: 1 });
    expect(box(r, 'group')).toMatchObject({ dock: 'right', track: 0, item: 1, part: 1, index: 0 });
    expect(dock.panes).toEqual(['map', 'character', 'timers', 'comm', 'ui', 'group']);
    expect(r.panes.slice(0, 2).map((p) => p.id)).toEqual(['map', 'character']);
  });

  it('a pane below the split, and the split gets the leftover when it holds the map (wide case)', () => {
    const m = withDock(legacyLayout(), 'right', {
      lanes: [
        { size: 33, panes: [P('character', 9), P('timers', 8), P('comm', 10)] },
        { size: 20, panes: [P('map', 20), P('group', 6)] },
      ],
      tail: [P('ui', 5)],
    });
    const r = allocate(input(200, 70, m, toggles([], [], true)));
    const dock = r.docks.right!;
    // ui: 5 + its heading at the bottom of the screen; the split (map in part 1) takes the rest.
    expect(rect(r, 'ui')).toEqual({ x: 147, y: 64, w: 53, h: 6 });
    expect(dock.tracks[0]!.splits[0]!.rect).toEqual({ x: 147, y: 0, w: 53, h: 64 });
    // In part 1 the map takes the split's leftover (Group: 6 + 1).
    expect(rect(r, 'map')).toEqual({ x: 147, y: 0, w: 20, h: 64 - 7 });
    expect(box(r, 'ui')).toMatchObject({ track: 0, item: 1, part: null, index: 1 });
  });

  it('left dock: panes above and below the split; top dock: left and right of it', () => {
    const m = withDock(twoRight(), 'left', {
      lanes: [
        { size: 33, panes: [P('group', 6)] },
        { size: 15, panes: [P('comm', 10)] },
      ],
      head: [P('timers', 8)],
      tail: [P('ui', 5)],
    });
    const r = allocate(input(200, 60, m));
    const left = r.docks.left!;
    expect(left.rect).toEqual({ x: 0, y: 0, w: 48, h: 60 });
    expect(rect(r, 'timers')).toMatchObject({ x: 0, y: 0, w: 48 });
    expect(rect(r, 'ui')).toMatchObject({ x: 0, w: 48 });
    expect(rect(r, 'ui')!.y + rect(r, 'ui')!.h).toBe(60);
    const split = left.tracks[0]!.splits[0]!;
    expect(split.parts.map((l) => [l.rect.x, l.rect.w])).toEqual([[0, 33], [33, 15]]);
    expect(split.rect.y).toBe(rect(r, 'timers')!.h);

    const t = withDock(legacyLayout(), 'top', {
      lanes: [
        { size: 10, panes: [P('comm', 30)] },
        { size: 6, panes: [P('ui', 30)] },
      ],
      tail: [P('group', 30)],
    });
    const rt = allocate(input(200, 60, t));
    const top = rt.docks.top!;
    expect(top.rect.h).toBe(16);
    // The pane after the split is at the right end, the full dock height.
    expect(rect(rt, 'group')).toMatchObject({ y: 0, h: 16 });
    expect(rect(rt, 'group')!.x + rect(rt, 'group')!.w).toBe(top.rect.x + top.rect.w);
    const ts = top.tracks[0]!.splits[0]!;
    expect(ts.parts.map((l) => [l.rect.y, l.rect.h])).toEqual([[0, 10], [10, 6]]);
    expect(ts.rect).toMatchObject({ x: top.rect.x, y: 0, h: 16 });
  });

  it('bottom dock: a pane at the left end covers both rows of the split', () => {
    const m = withDock(legacyLayout(), 'bottom', {
      lanes: [
        { size: 10, panes: [P('comm', 30)] },
        { size: 10, panes: [P('ui', 30)] },
      ],
      head: [P('group', 30)],
    });
    const r = allocate(input(200, 60, m));
    const b = r.docks.bottom!;
    // The full screen width, under the input row (ADR 0101).
    expect(b.rect).toEqual({ x: 0, y: 40, w: 200, h: 20 });
    const g = rect(r, 'group')!;
    expect(g).toMatchObject({ x: 0, y: 40, h: 20 });
    // The split's best pane (UI) ranks above Group: the split takes the leftover.
    // Group's 30 columns and its two half insets (ADR 0178).
    expect(g.w).toBe(31);
    const split = b.tracks[0]!.splits[0]!;
    expect(split.rect).toEqual({ x: 31, y: 40, w: 169, h: 20 });
    expect(split.parts.map((l) => l.rect)).toEqual([
      { x: 31, y: 50, w: 169, h: 10 },
      { x: 31, y: 40, w: 169, h: 10 },
    ]);
  });

  it('drops from the track and the binding part only when the minimums do not fit (narrow case)', () => {
    const S = 's/p' as PaneId;
    const A = 'a/x' as PaneId;
    const A2 = 'a/y' as PaneId;
    const A3 = 'a/z' as PaneId;
    // 16 rows above the edge row (ADR 0178). Before the split: timers, ui (4); part 0: character,
    // group, comm, a/x, a/y, a/z (14, binding); part 1: s/p (2). Every minimum with its heading.
    const m = withDock(legacyLayout(), 'right', {
      lanes: [
        { size: 33, panes: [P('character', 3), P('group', 1), P('comm', 1), P(A, 1), P(A2, 1), P(A3, 1)] },
        { size: 15, panes: [P(S, 1)] },
      ],
      head: [P('timers', 1), P('ui', 1)],
    });
    const r = allocate({ ...input(100, 18, m), present: new Set([S, A, A2, A3]) });
    // Plain DROP_ORDER would drop s/p (the last script pane); it is in a part that frees nothing.
    expect(r.hidden).toEqual([A3]);
    expect(box(r, S)).toBeDefined();
    // The map is dropped first: a 3-row bottom dock leaves the right dock 12 rows.
    let mm = withDock(legacyLayout(), 'right', { lanes: [{ size: 33, panes: [P('map', 20), P('character', 9), P('timers', 8), P('comm', 10), P('ui', 5)] }] });
    mm = withDock(mm, 'bottom', { lanes: [{ size: 3, panes: [P('group', 30)] }] });
    const rm = allocate(input(100, 18, mm, toggles([], [], true)));
    expect(rm.hidden).toEqual(['map']);
    expect(rm.docks.right!.tracks.map((t) => t.rect)).toEqual([{ x: 67, y: 0, w: 33, h: 12 }]);
  });

  it('a pane that is off or absent takes no part; a track whose split shows nothing keeps its width', () => {
    const S = 's/p' as PaneId;
    const m = withDock(legacyLayout(), 'right', { ...TWO, tail: [P(S, 4)] });
    // Not present: the split alone.
    expect(allocate(input(200, 70, m)).panes.map((p) => p.id)).not.toContain(S);
    const shown = allocate({ ...input(200, 70, m), present: new Set([S]) });
    expect(rect(shown, S)).toMatchObject({ x: 147, w: 53 });
    // Every pane of the split off: it takes no room along the track, and the track keeps its 53 columns.
    const off = toggles(['character', 'timers', 'group', 'comm', 'ui']);
    const alone = allocate({ ...input(200, 70, m, off), present: new Set([S]) });
    expect(alone.docks.right!.rect).toEqual({ x: 147, y: 0, w: 53, h: 70 });
    expect(alone.docks.right!.tracks[0]!.splits).toEqual([]);
    expect(rect(alone, S)).toEqual({ x: 147, y: 0, w: 53, h: 70 });
  });

  it('hiding a pane inside a split never changes the dock width: the other parts take the width (ADR 0179)', () => {
    const m = withDock(legacyLayout(), 'right', { ...TWO, head: [P('map', 20)] });
    const all = allocate(input(200, 70, m, toggles([], [], true)));
    expect(all.docks.right!.rect.w).toBe(53);
    // Group (all of part 1) off: part 0 is the track's 53 columns.
    const noGroup = allocate(input(200, 70, m, toggles(['group'], [], true)));
    expect(noGroup.docks.right!.rect).toEqual(all.docks.right!.rect);
    expect(noGroup.game).toEqual(all.game);
    expect(noGroup.docks.right!.tracks[0]!.splits[0]!.parts.map((p) => [p.index, p.rect.w])).toEqual([[0, 53]]);
    expect(rect(noGroup, 'character')).toMatchObject({ x: 147, w: 53 });
    // All of part 0 off: Group is the 53 columns.
    const onlyGroup = allocate(input(200, 70, m, toggles(['character', 'timers', 'comm', 'ui'], [], true)));
    expect(onlyGroup.docks.right!.rect.w).toBe(53);
    expect(rect(onlyGroup, 'group')).toMatchObject({ x: 147, w: 53 });
    // One pane of a part off: the parts keep their widths.
    const noTimers = allocate(input(200, 70, m, toggles(['timers'], [], true)));
    expect(noTimers.docks.right!.tracks[0]!.splits[0]!.parts.map((p) => p.rect.w)).toEqual([33, 20]);
    // The whole split off, the map on: the map alone, 53 wide.
    const mapOnly = allocate(input(200, 70, m, toggles(['character', 'timers', 'group', 'comm', 'ui'], [], true)));
    expect(mapOnly.docks.right!.rect.w).toBe(53);
    expect(mapOnly.docks.right!.tracks[0]!.splits).toEqual([]);
    // Every pane of the track off: the track, and here the dock, is gone.
    const none = allocate(input(200, 70, m, toggles(['character', 'timers', 'group', 'comm', 'ui'])));
    expect(none.docks.right).toBeUndefined();
    expect(none.game.w).toBe(200);
  });

  it('hiding every pane of a track removes that track only', () => {
    const m = moveToNewTrack(withDock(legacyLayout(), 'right', { ...TWO, head: [P('map', 20)] }), 'map', 'right', 1, 30);
    const all = allocate(input(200, 70, m, toggles([], [], true)));
    expect(all.docks.right!.tracks.map((t) => [t.index, t.rect.w])).toEqual([[0, 53], [1, 30]]);
    const noMap = allocate(input(200, 70, m));
    expect(noMap.docks.right!.tracks.map((t) => [t.index, t.rect.w])).toEqual([[0, 53]]);
    expect(noMap.game.w).toBe(all.game.w + 30);
  });

  it('the parts of a split share the track by their weights, each at least its minimum', () => {
    const three: LanesDock = {
      lanes: [
        { size: 30, panes: [P('group', 6)] },
        { size: 20, panes: [P('timers', 8)] },
        { size: 10, panes: [P('comm', 10)] },
      ],
      head: [P('character', 9)],
    };
    const m = withDock(legacyLayout(), 'right', three);
    const parts = (r: ReturnType<typeof allocate>): number[] => r.docks.right!.tracks[0]!.splits[0]!.parts.map((p) => p.rect.w);
    expect(parts(allocate(input(200, 70, m)))).toEqual([30, 20, 10]);
    // The track dragged wider and narrower: the parts follow by their weights.
    expect(parts(allocate(input(200, 70, setTrackSize(m, 'right', 0, 90))))).toEqual([45, 30, 15]);
    expect(parts(allocate(input(200, 70, setTrackSize(m, 'right', 0, 42))))).toEqual([19, 13, 10]);
    // Under the parts' minimums the track is as wide as they need.
    expect(allocate(input(200, 70, setTrackSize(m, 'right', 0, 12))).docks.right!.rect.w).toBe(30);
    // Timers off: Group and Comm share the 60 columns 3 : 1.
    expect(parts(allocate(input(200, 70, m, toggles(['timers']))))).toEqual([45, 15]);
  });

  it('two splits in one track, each with its own parts', () => {
    const m = structuredClone(legacyLayout());
    m.docks.right = {
      tracks: [
        {
          size: 40,
          items: [
            { parts: [{ weight: 1, panes: [P('character', 9)] }, { weight: 1, panes: [P('timers', 8)] }] },
            P('comm', 10),
            { parts: [{ weight: 3, panes: [P('group', 6)] }, { weight: 1, panes: [P('ui', 5)] }] },
          ],
        },
      ],
    };
    const r = allocate(input(200, 70, m));
    const t = r.docks.right!.tracks[0]!;
    expect(t.splits.map((s) => [s.item, s.parts.map((p) => p.rect.w)])).toEqual([[0, [20, 20]], [2, [30, 10]]]);
    expect(t.panes).toEqual(['character', 'timers', 'comm', 'group', 'ui']);
    // Stacked: first split, Comm, second split; together the dock's height.
    const [a, b] = t.splits;
    expect(a!.rect.y).toBe(0);
    expect(rect(r, 'comm')!.y).toBe(a!.rect.h);
    expect(b!.rect.y).toBe(rect(r, 'comm')!.y + rect(r, 'comm')!.h);
    expect(b!.rect.y + b!.rect.h).toBe(70);
    expect(box(r, 'ui')).toMatchObject({ track: 0, item: 2, part: 1, index: 0 });
  });

  it('collapses and shrinks a dock with a split as a whole', () => {
    // Narrow: the right dock collapses, the pane over the split is hidden.
    const m = withDock(legacyLayout(), 'right', { ...TWO, head: [P('map', 20)] });
    const narrow = allocate(input(80, 40, m, toggles([], [], true)));
    expect(narrow.collapsed).toEqual(['right']);
    expect(narrow.hidden).toContain('map');
    // Bottom dock with a split: its parts share the rows that are left by their weights (ADR 0179;
    // the inner lane gave up rows first in ADR 0067); the pane beside it covers the dock.
    const b = withDock(legacyLayout(), 'bottom', {
      lanes: [
        { size: 10, panes: [P('comm', 30)] },
        { size: 10, panes: [P('ui', 30)] },
      ],
      head: [P('group', 30)],
    });
    const r = allocate(input(200, 25, b));
    expect(r.docks.bottom!.rect.h).toBe(18);
    expect(r.docks.bottom!.tracks[0]!.splits[0]!.parts.map((l) => l.rect.h)).toEqual([9, 9]);
    expect(rect(r, 'group')!.h).toBe(18);
  });

  it('a pane that needs more than the parts ask for widens the track, and the parts share it', () => {
    const B1 = 'bar/a' as PaneId;
    const B2 = 'bar/b' as PaneId;
    const m = withDock(legacyLayout(), 'bottom', {
      lanes: [
        { size: 1, panes: [P(B2, 20)] },
        { size: 1, panes: [P(B1, 20)] },
      ],
      head: [P('comm', 30)],
    });
    const panes = { ...toggles(), [B1]: { on: true, border: false }, [B2]: { on: true, border: false } };
    const r = allocate({ ...input(200, 60, m, panes), present: new Set([B1, B2]), bare: new Set([B1, B2]) });
    const d = r.docks.bottom!;
    expect(d.rect.h).toBe(3);
    // Equal weights: the row left over goes to the part at the screen edge (the innermost lane took it in ADR 0067).
    expect(d.tracks[0]!.splits[0]!.parts.map((l) => l.rect.h)).toEqual([2, 1]);
    expect(rect(r, 'comm')!.h).toBe(3);
  });
});

describe('allocate: narrow case, the input row under the right dock (ADR 0101)', () => {
  /** Left dock (20): Comm; right dock: Character, Timers, UI; bottom dock: Group. */
  const three = (): LayoutModel => {
    let m = movePane(legacyLayout(), 'comm', 'left', { track: 0 }, 0);
    m = setTrackSize(m, 'left', 0, 20);
    return movePane(m, 'group', 'bottom', { track: 0 }, 0);
  };

  it('left, right and bottom docks: the bottom dock spans the screen under the left dock and the input row', () => {
    // A 75-cell game column leaves 75 − 2 − 26 = 47 < 50 to type: narrow.
    const r = allocate(input(130, 50, three()));
    expect(r.inputSpan).toBe('screen');
    // Bottom dock rows 40–49, gap row 39, input row 38.
    expect(r.docks.bottom!.rect).toEqual({ x: 0, y: 40, w: 130, h: 10 });
    expect(r.panes.find((p) => p.id === 'group')!.rect).toEqual({ x: 0, y: 40, w: 130, h: 10 });
    // The left dock ends at the gap row, beside the input row.
    expect(r.docks.left!.rect).toEqual({ x: 0, y: 0, w: 20, h: 39 });
    // The game pane keeps its width between the side docks; the input row runs on to the screen edge.
    expect(r.game).toEqual({ x: 21, y: 0, w: 130 - 21 - 34, h: 38 });
    expect(r.input).toEqual({ x: 21, y: 38, w: 130 - 21, h: 1 });
    // The right dock ends right above the input row; its last row is the edge row toward it (ADR 0178),
    // which its last pane touches.
    expect(r.docks.right!.rect).toEqual({ x: 97, y: 0, w: 33, h: 37 });
    expect(r.docks.right!.edgeRow).toEqual({ x: 97, y: 37, w: 33, h: 1 });
    const right = r.panes.filter((p) => p.dock === 'right');
    expect(right.at(-1)!.rect.y + right.at(-1)!.rect.h).toBe(r.input.y - 1);
    expect(r.hidden).toEqual([]);
  });

  it('the left dock runs to the bottom without a bottom dock and stops at the gap row with one', () => {
    let m = movePane(legacyLayout(), 'comm', 'left', { track: 0 }, 0);
    m = setTrackSize(m, 'left', 0, 20);
    expect(allocate(input(140, 50, m)).docks.left!.rect).toEqual({ x: 0, y: 0, w: 20, h: 50 });
    const b = allocate(input(140, 50, setTrackSize(movePane(m, 'ui', 'bottom', { track: 0 }, 0), 'bottom', 0, 6)));
    expect(b.docks.bottom!.rect).toEqual({ x: 0, y: 44, w: 140, h: 6 });
    expect(b.docks.left!.rect).toEqual({ x: 0, y: 0, w: 20, h: 43 });
    // The left dock's track and panes stop there too.
    expect(b.docks.left!.tracks[0]!.rect.h).toBe(43);
    expect(b.panes.find((p) => p.id === 'comm')!.rect).toEqual({ x: 0, y: 0, w: 20, h: 43 });
  });

  it('narrow collapse gives the freed width to the game column and the input row; the bottom dock stays full width', () => {
    // Every game column here leaves fewer than 50 cells to type: the narrow case wherever a right dock shows.
    // 20 + 1 + 30 + 1 + 33 = 85 columns keep both side docks.
    const both = allocate(input(85, 40, three()));
    expect(both.collapsed).toEqual([]);
    expect(both.input).toEqual({ x: 21, y: 28, w: 64, h: 1 });
    expect(both.game.w).toBe(GAME_MIN_COLS);
    // One column less: the left dock collapses first.
    const r = allocate(input(84, 40, three()));
    expect(r.collapsed).toEqual(['left']);
    expect(r.game).toEqual({ x: 0, y: 0, w: 50, h: 28 });
    expect(r.input).toEqual({ x: 0, y: 28, w: 84, h: 1 });
    expect(r.docks.bottom!.rect).toEqual({ x: 0, y: 30, w: 84, h: 10 });
    // Too narrow for the right dock even alone: it collapses, the left one stays.
    const n = allocate(input(62, 40, three()));
    expect(n.collapsed).toEqual(['right']);
    expect(n.input).toEqual({ x: 21, y: 28, w: 41, h: 1 });
    expect(n.game.w).toBe(41);
    // The right dock alone collapsing: the input row runs from the left dock's gap to the edge.
    let lo = setTrackSize(three(), 'right', 0, 50);
    lo = setTrackSize(lo, 'left', 0, 12);
    const k = allocate(input(70, 40, lo));
    expect(k.collapsed).toEqual(['right']);
    expect(k.input).toEqual({ x: 13, y: 28, w: 57, h: 1 });
    expect(k.game.w).toBe(57);
  });

  it('a split and the panes beside it in the bottom dock use the full screen width, under the left dock', () => {
    let m = movePane(legacyLayout(), 'character', 'left', { track: 0 }, 0);
    m = setTrackSize(m, 'left', 0, 24);
    // One 11-row track: Group, a split of Comm (6 rows, at the screen edge) and UI (5), Timers.
    m = moveToNewTrack(m, 'comm', 'bottom', 0, 11);
    m = splitPane(m, 'ui', 'comm', 'game', 5);
    m = movePane(m, 'group', 'bottom', { track: 0 }, 0);
    m = movePane(m, 'timers', 'bottom', { track: 0 }, 2);
    expect(m.docks.bottom.tracks).toHaveLength(1);
    const r = allocate(input(160, 50, m));
    const b = r.docks.bottom!;
    expect(b.rect).toEqual({ x: 0, y: 39, w: 160, h: 11 });
    expect(r.docks.left!.rect).toEqual({ x: 0, y: 0, w: 24, h: 38 });
    // Group at the screen's left edge, under the left dock; Timers at the right edge.
    const group = r.panes.find((p) => p.id === 'group')!.rect;
    const timers = r.panes.find((p) => p.id === 'timers')!.rect;
    expect(group).toMatchObject({ x: 0, y: 39, h: 11 });
    expect(timers).toMatchObject({ y: 39, h: 11 });
    expect(timers.x + timers.w).toBe(160);
    const split = b.tracks[0]!.splits[0]!;
    expect(split.rect).toEqual({ x: group.w, y: 39, w: 160 - group.w - timers.w, h: 11 });
    expect(split.parts.map((l) => [l.index, l.rect])).toEqual([
      [0, { x: group.w, y: 44, w: split.rect.w, h: 6 }],
      [1, { x: group.w, y: 39, w: split.rect.w, h: 5 }],
    ]);
    // Without a right dock the input row starts after the left dock's gap.
    expect(r.docks.right).toBeUndefined();
    expect(r.input).toEqual({ x: 25, y: 37, w: 135, h: 1 });
    expect(r.game).toEqual({ x: 25, y: 0, w: 135, h: 37 });
  });

  it('a right dock squeezed by the top and bottom docks keeps the game pane rows and drops panes, never all of them', () => {
    let m = movePane(legacyLayout(), 'comm', 'top', { track: 0 }, 0);
    m = movePane(m, 'ui', 'bottom', { track: 0 }, 0);
    m = setTrackSize(setTrackSize(m, 'top', 0, 40), 'bottom', 0, 40);
    // 110 columns: a 76-cell game column, 48 to type. 18 rows: top 3 + gap + game 5 = the right dock's 9 rows above
    // the input row, the last its edge row (ADR 0178); bottom 7.
    const r = allocate(input(110, 18, m));
    expect(r.inputSpan).toBe('screen');
    expect(r.docks.top!.rect.h).toBe(3);
    expect(r.docks.bottom!.rect).toEqual({ x: 0, y: 11, w: 110, h: 7 });
    expect(r.game).toEqual({ x: 0, y: 4, w: 76, h: 5 });
    expect(r.docks.right!.rect).toEqual({ x: 77, y: 0, w: 33, h: 8 });
    // Character 3 + 1, Timers 1 + 1 and Group 1 + 1 fit exactly (a heading row where a frame took two).
    expect(r.docks.right!.panes).toEqual(['character', 'timers', 'group']);
    expect(r.hidden).toEqual([]);
    // A script pane more does not fit: it drops first (after the map, ADR 0053).
    const X = 'x/y' as PaneId;
    const u = allocate({ ...input(110, 18, placeScriptPane(m, X, { dock: 'right', rows: 1, cols: 10 })), present: new Set([X]) });
    expect(u.docks.right!.panes).toEqual(['character', 'timers', 'group']);
    expect(u.hidden).toEqual([X]);
    // Taller windows give it the rows back.
    for (let rows = 18; rows <= 60; rows++) {
      const t = allocate(input(110, rows, m));
      const d = t.docks.right!;
      expect(d.rect.y + d.rect.h).toBe(t.input.y - 1);
      expect(d.edgeRow).toEqual({ x: d.rect.x, y: t.input.y - 1, w: d.rect.w, h: 1 });
      expect(d.panes.length).toBeGreaterThan(0);
      expect(t.game.h).toBeGreaterThanOrEqual(5);
    }
  });

  it('a right dock with a pane under a split ends it at the input row, above a bottom dock', () => {
    // One 53-column track: a split of Character and Timers (33) beside Group (20), UI under it.
    let m = setTrackSize(legacyLayout(), 'right', 0, 53);
    m = splitPane(m, 'group', 'character', 'game', 20);
    m = movePane(m, 'timers', 'right', { track: 0, item: 0, part: 0 }, 1);
    m = movePane(m, 'comm', 'bottom', { track: 0 }, 0);
    expect(m.docks.right.tracks[0]!.items).toHaveLength(2);
    // A 76-cell game column: narrow.
    const r = allocate(input(130, 50, m));
    const ui = r.panes.find((p) => p.id === 'ui')!.rect;
    // It ends at the edge row, right above the input row (ADR 0178).
    expect(ui.y + ui.h).toBe(r.input.y - 1);
    expect(r.input).toEqual({ x: 0, y: 38, w: 130, h: 1 });
    expect(r.docks.right!.rect).toEqual({ x: 77, y: 0, w: 53, h: 37 });
    expect(r.docks.right!.edgeRow).toEqual({ x: 77, y: 37, w: 53, h: 1 });
    expect(r.docks.bottom!.rect).toEqual({ x: 0, y: 40, w: 130, h: 10 });
    // Wide (a 106-cell game column): UI ends at the gap row, beside the input row.
    const w = allocate(input(160, 50, m));
    const wui = w.panes.find((p) => p.id === 'ui')!.rect;
    expect(w.input).toEqual({ x: 0, y: 38, w: 106, h: 1 });
    expect(wui.y + wui.h).toBe(39);
    expect(w.docks.right!.rect).toEqual({ x: 107, y: 0, w: 53, h: 39 });
  });
});

describe("allocate: the input row's case (ADR 0102)", () => {
  /** Left dock (20): Comm; right dock (33): Character, Timers, UI; bottom dock (10): Group. */
  const three = (): LayoutModel => {
    let m = movePane(legacyLayout(), 'comm', 'left', { track: 0 }, 0);
    m = setTrackSize(m, 'left', 0, 20);
    return movePane(m, 'group', 'bottom', { track: 0 }, 0);
  };
  /** Cells left to type in the wide case: the game column less `> ` and the bar. */
  const typing = (r: ReturnType<typeof allocate>, bar = BAR_FS): number => r.game.w - 2 - bar;

  it('wide: the right dock runs down to the bottom dock like the left one, the input row spans the game column', () => {
    const r = allocate(input(160, 50, three()));
    expect(typing(r)).toBe(105 - 28);
    expect(r.inputSpan).toBe('game');
    expect(r.game).toEqual({ x: 21, y: 0, w: 105, h: 38 });
    // The input row under the game pane only; the bar at its right end, left of the right gap column.
    expect(r.input).toEqual({ x: 21, y: 38, w: 105, h: 1 });
    // Both side docks end at the gap row above the bottom dock.
    expect(r.docks.left!.rect).toEqual({ x: 0, y: 0, w: 20, h: 39 });
    expect(r.docks.right!.rect).toEqual({ x: 127, y: 0, w: 33, h: 39 });
    const right = r.panes.filter((p) => p.dock === 'right');
    expect(right.at(-1)!.rect.y + right.at(-1)!.rect.h).toBe(39);
    // The bottom dock still spans the screen.
    expect(r.docks.bottom!.rect).toEqual({ x: 0, y: 40, w: 160, h: 10 });
    expect(r.hidden).toEqual([]);
  });

  it('narrow: the round 1 geometry, the input row under the right dock to the screen edge', () => {
    const r = allocate(input(120, 50, three()));
    expect(typing(r)).toBe(65 - 28);
    expect(r.inputSpan).toBe('screen');
    expect(r.game).toEqual({ x: 21, y: 0, w: 65, h: 38 });
    expect(r.input).toEqual({ x: 21, y: 38, w: 99, h: 1 });
    expect(r.docks.left!.rect).toEqual({ x: 0, y: 0, w: 20, h: 39 });
    // The right dock ends right above the input row, its last row the edge row (ADR 0178).
    expect(r.docks.right!.rect).toEqual({ x: 87, y: 0, w: 33, h: 37 });
    expect(r.docks.right!.edgeRow).toEqual({ x: 87, y: 37, w: 33, h: 1 });
    expect(r.docks.bottom!.rect).toEqual({ x: 0, y: 40, w: 120, h: 10 });
  });

  it('switches exactly at 50 cells to type: 50 is wide, 49 is narrow', () => {
    expect(INPUT_TYPE_MIN).toBe(50);
    // Default layout: the game column is cols − 34; to type: cols − 34 − 2 − 26.
    const at = allocate(input(112, 40));
    expect(typing(at)).toBe(50);
    expect(at.inputSpan).toBe('game');
    expect(at.input).toEqual({ x: 0, y: 39, w: 78, h: 1 });
    expect(at.docks.right!.rect).toEqual({ x: 79, y: 0, w: 33, h: 40 });
    const below = allocate(input(111, 40));
    expect(typing(below)).toBe(49);
    expect(below.inputSpan).toBe('screen');
    expect(below.input).toEqual({ x: 0, y: 39, w: 111, h: 1 });
    expect(below.docks.right!.rect).toEqual({ x: 78, y: 0, w: 33, h: 38 });
    expect(below.docks.right!.edgeRow).toEqual({ x: 78, y: 38, w: 33, h: 1 });
    expect(at.docks.right!.edgeRow).toBeUndefined();
    // The game pane is the same in both cases: only the input row and the right dock change.
    expect(inputFitsGameColumn(78, BAR_FS)).toBe(true);
    expect(inputFitsGameColumn(77, BAR_FS)).toBe(false);
  });

  it('the bar without the fullscreen button (24 cells) moves the threshold two columns', () => {
    expect(BAR_FS).toBe(26);
    expect(BAR_NO_FS).toBe(24);
    // 110 columns: a 76-cell game column, 50 to type beside 24 cells, 48 beside 26.
    expect(allocate(input(110, 40, legacyLayout(), toggles(), BAR_NO_FS)).inputSpan).toBe('game');
    expect(allocate(input(110, 40)).inputSpan).toBe('screen');
    expect(allocate(input(109, 40, legacyLayout(), toggles(), BAR_NO_FS)).inputSpan).toBe('screen');
    // No bar input at all counts as 0 cells.
    // 100 columns: a 66-cell game column, 64 to type without a bar, 38 beside the bar.
    const { barCells: _bar, ...noBar } = input(100, 40);
    expect(allocate(noBar).inputSpan).toBe('game');
    expect(allocate(input(100, 40)).inputSpan).toBe('screen');
  });

  it('without a right dock the input row spans the game column, however narrow', () => {
    let m = movePane(legacyLayout(), 'character', 'left', { track: 0 }, 0);
    for (const id of ['timers', 'group', 'comm', 'ui'] as const) m = movePane(m, id, 'left', { track: 0 }, 0);
    m = setTrackSize(m, 'left', 0, 20);
    const r = allocate(input(70, 30, m));
    expect(r.docks.right).toBeUndefined();
    expect(typing(r)).toBeLessThan(50);
    expect(r.inputSpan).toBe('game');
    expect(r.input).toEqual({ x: 21, y: 29, w: 49, h: 1 });
    // Every pane off: no docks, the input row is the screen's width.
    const none = allocate(input(70, 30, legacyLayout(), toggles([...PANE_IDS])));
    expect(none.inputSpan).toBe('game');
    expect(none.input).toEqual({ x: 0, y: 29, w: 70, h: 1 });
  });

  it('decides after narrow collapse, from the game column that is left', () => {
    // Left dock 50 wide, right 33: both need 50 + 1 + 30 + 1 + 33 = 115 columns.
    let m = movePane(legacyLayout(), 'comm', 'left', { track: 0 }, 0);
    m = setTrackSize(m, 'left', 0, 50);
    const both = allocate(input(115, 40, m));
    expect(both.collapsed).toEqual([]);
    expect(both.game.w).toBe(GAME_MIN_COLS);
    expect(both.inputSpan).toBe('screen');
    expect(both.docks.right!.rect.h).toBe(38);
    // One column less: the left dock collapses and the 80-cell game column leaves 52 to type: wide.
    const r = allocate(input(114, 40, m));
    expect(r.collapsed).toEqual(['left']);
    expect(r.game.w).toBe(80);
    expect(r.inputSpan).toBe('game');
    expect(r.input).toEqual({ x: 0, y: 39, w: 80, h: 1 });
    expect(r.docks.right!.rect).toEqual({ x: 81, y: 0, w: 33, h: 40 });
    // The right dock collapsing leaves no right dock: the game column.
    const k = allocate(input(70, 40, setTrackSize(setTrackSize(m, 'left', 0, 12), 'right', 0, 50)));
    expect(k.collapsed).toEqual(['right']);
    expect(k.inputSpan).toBe('game');
    expect(k.input).toEqual({ x: 13, y: 39, w: 57, h: 1 });
  });

  it('with and without a bottom dock: the right dock reaches the gap row or the screen bottom (wide), the input row (narrow)', () => {
    const plain = movePane(legacyLayout(), 'comm', 'left', { track: 0 }, 0);
    const withBottom = movePane(plain, 'group', 'bottom', { track: 0 }, 0);
    // Wide, no bottom dock: both side docks the full height.
    const a = allocate(input(160, 50, plain));
    expect(a.inputSpan).toBe('game');
    expect(a.docks.left!.rect.h).toBe(50);
    expect(a.docks.right!.rect.h).toBe(50);
    expect(a.input.y).toBe(49);
    // Wide, bottom dock: both end at the gap row.
    const b = allocate(input(160, 50, withBottom));
    expect(b.docks.right!.rect.h).toBe(b.docks.bottom!.rect.y - 1);
    expect(b.docks.left!.rect.h).toBe(b.docks.bottom!.rect.y - 1);
    expect(b.docks.bottom!.rect).toMatchObject({ x: 0, w: 160 });
    // Narrow, no bottom dock: the right dock ends above the input row (its last row the edge row), the left one at the bottom.
    const c = allocate(input(130, 50, plain));
    expect(c.inputSpan).toBe('screen');
    expect(c.docks.right!.rect.h).toBe(48);
    expect(c.docks.right!.edgeRow!.y).toBe(48);
    expect(c.docks.left!.rect.h).toBe(50);
    expect(c.input).toEqual({ x: c.game.x, y: 49, w: 130 - c.game.x, h: 1 });
    // Narrow, bottom dock: the right dock above the input row, the left one at the gap row.
    const d = allocate(input(130, 50, withBottom));
    expect(d.docks.right!.rect.h).toBe(d.input.y - 1);
    expect(d.docks.left!.rect.h).toBe(d.input.y + 1);
    expect(d.docks.bottom!.rect).toMatchObject({ x: 0, w: 130 });
  });

  it('does not depend on the rows or the bottom dock: the same columns give the same case', () => {
    const m = movePane(legacyLayout(), 'comm', 'bottom', { track: 0 }, 0);
    for (const cols of [100, 111, 112, 140]) {
      const spans = new Set([18, 30, 50, 80].map((rows) => allocate(input(cols, rows, m)).inputSpan));
      expect(spans.size).toBe(1);
    }
  });
});
