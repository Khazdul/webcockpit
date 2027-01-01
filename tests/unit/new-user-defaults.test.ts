// New-user defaults (ADR 0078, ADR 0092, ADR 0183): the default layout as
// allocated (Character, Group, the map, Spells, Comm and UI in one track; in the
// owner's window down to the screen bottom beside the input row (ADR
// 0102); the Map search pane floating at the game pane's top-right
// corner),
// the Map search float under a floated map (the ADR 0078 layout), its
// migration, and the bundled scripts a new install starts with
// (fresh-install detection).
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { type AllocateInput, type LayoutResult, type Rect, allocate, autoFloatRect, floatBelow } from '../../src/layout/allocate';
import { setFloatRect, movePane } from '../../src/layout/model';
import { MAPSEARCH_PANE, type LayoutModel, type PaneId, defaultLayout, defaultMapSearchFloat } from '../../src/layout/types';
import { NEW_PLAYER_TILESET, tilesetChoice } from '../../src/map/tilesets';
import { keepMapSearch } from '../../src/settings/keep-mapsearch';
import { SettingsStore, defaultSettings, migrateSettings, phoneDefaultSettings } from '../../src/settings';
import { NEW_USER_SCRIPTS, ScriptLibrary } from '../../src/scripts';
import { barCells } from '../../src/menubar/menubar';
import { adr0078Layout, adr0078Settings } from './legacy-defaults';

const FIND = MAPSEARCH_PANE;
/** The Map search pane as a new user had it until ADR 0219: who has it on keeps it so. */
const FIND_TOGGLE = { on: false, color: 'black', border: true, glass: true } as const;
const withFind = (): LayoutModel => {
  const m = defaultLayout();
  return { ...m, floating: [defaultMapSearchFloat(), ...m.floating] };
};

/**
 * The default settings' toggles, `on` overrides; Map search present, for
 * who has its script on; the desktop menu bar (26 cells) at the
 * input row's end (ADR 0102).
 */
function input(
  cols: number,
  rows: number,
  layout: LayoutModel = defaultLayout(),
  on: Partial<Record<PaneId, boolean>> = {},
  toggles = defaultSettings().panes,
): AllocateInput {
  const panes: Partial<Record<PaneId, { on: boolean; border: boolean }>> = {};
  for (const [id, t] of Object.entries({ ...toggles, [FIND]: FIND_TOGGLE })) {
    panes[id as PaneId] = { on: on[id as PaneId] ?? t!.on, border: t!.border };
  }
  return { layout, panes, present: new Set<PaneId>([FIND]), cols, rows, barCells: barCells(true) };
}

/** The ADR 0078 defaults: its layout and its toggles (Character and UI on). */
const input0078 = (cols: number, rows: number, layout: LayoutModel = adr0078Layout(), on: Partial<Record<PaneId, boolean>> = {}): AllocateInput =>
  input(cols, rows, layout, on, adr0078Settings().panes);

const rect = (r: LayoutResult, id: PaneId): Rect | undefined => r.panes.find((p) => p.id === id)?.rect;
const content = (r: LayoutResult, id: PaneId): Rect | undefined => r.panes.find((p) => p.id === id)?.content;

describe('new-player settings (ADR 0092)', () => {
  it('Character on; Spells, Statistics and UI off (ADR 0183), no Map search (ADR 0219); the map framed and glass when floated (ADR 0183 addendum); the weather on; the tileset of a new player on a transparent map', () => {
    const s = defaultSettings();
    expect(s.panes.character.on).toBe(true);
    expect(s.panes.timers.on).toBe(false);
    expect(s.panes.statistics.on).toBe(false);
    expect(s.panes.ui.on).toBe(false);
    expect(FIND in s.panes).toBe(false);
    for (const id of ['character', 'map', 'group', 'comm'] as PaneId[]) expect(s.panes[id]!.on).toBe(true);
    expect(s.weather.enabled).toBe(true);
    expect(s.panes.map.border).toBe(true);
    expect(s.panes.map.glass).toBe(true);
    expect(s.mapper.tileset).toBe(NEW_PLAYER_TILESET);
    expect(s.mapper.background).toBe(tilesetChoice(NEW_PLAYER_TILESET).background ?? 'transparent');
  });

  it('a phone keeps Character on and the weather off, with the rest of the new defaults', () => {
    const p = phoneDefaultSettings();
    expect(p.panes.character.on).toBe(true);
    expect(p.panes.ui.on).toBe(false);
    expect(p.weather.enabled).toBe(false);
    expect(p.mapper).toEqual(defaultSettings().mapper);
    expect(p.layout).toEqual(defaultLayout());
  });
});

describe('default layout (ADR 0092, ADR 0183)', () => {
  it("lays out the owner's 174 × 51 window: dock 50 wide, the full height (wide case); Character 10, Group 6, the map 21, Comm 14 (ADR 0178, ADR 0183)", () => {
    const r = allocate(input(174, 51));
    expect(r.hidden).toEqual([]);
    // The right dock: 50 cells after a one-cell gap, all 51 rows: a 123-cell
    // game column leaves 95 to type beside the bar (ADR 0102).
    expect(r.docks.right!.rect).toEqual({ x: 124, y: 0, w: 50, h: 51 });
    expect(r.game).toEqual({ x: 0, y: 0, w: 123, h: 50 });
    expect(r.inputSpan).toBe('game');
    expect(r.input).toEqual({ x: 0, y: 50, w: 123, h: 1 });
    expect(r.docks.right!.mode).toBe('scaled');
    // One track, each pane the dock's full width, with a heading row (ADR 0178):
    // Character on top (its reserved 9 content rows), then Group, the map and Comm.
    expect(rect(r, 'character')).toEqual({ x: 124, y: 0, w: 50, h: 10 });
    expect(content(r, 'character')!.h).toBe(9);
    expect(rect(r, 'group')).toEqual({ x: 124, y: 10, w: 50, h: 6 });
    expect(rect(r, 'map')).toEqual({ x: 124, y: 16, w: 50, h: 21 });
    expect(content(r, 'map')!.h).toBe(20);
    // Spells is off: its spells show as Character stones (ADR 0182).
    expect(rect(r, 'timers')).toBeUndefined();
    expect(rect(r, 'comm')).toEqual({ x: 124, y: 37, w: 50, h: 14 });
    // UI is off: Comm ends at the screen bottom, beside the input row.
    expect(rect(r, 'ui')).toBeUndefined();
    // No floats: the map is docked, Map search and Statistics are off.
    expect(rect(r, FIND)).toBeUndefined();
    expect(rect(r, 'statistics')).toBeUndefined();
    expect(defaultLayout().floating.map((f) => f.id)).toEqual(['statistics']);
  });

  it('with Spells on: Group 5, the map 17, Spells 8, Comm 11 (ADR 0183)', () => {
    const r = allocate(input(174, 51, defaultLayout(), { timers: true }));
    expect(r.hidden).toEqual([]);
    expect(rect(r, 'character')).toEqual({ x: 124, y: 0, w: 50, h: 10 });
    expect(rect(r, 'group')).toEqual({ x: 124, y: 10, w: 50, h: 5 });
    expect(rect(r, 'map')).toEqual({ x: 124, y: 15, w: 50, h: 17 });
    expect(rect(r, 'timers')).toEqual({ x: 124, y: 32, w: 50, h: 8 });
    expect(rect(r, 'comm')).toEqual({ x: 124, y: 40, w: 50, h: 11 });
  });

  it('with Spells, UI and Map search on: Character 10, Group 5, the map 15, Spells 7, Comm 10, UI 4; Map search at the top-right corner', () => {
    const r = allocate(input(174, 51, withFind(), { timers: true, ui: true, [FIND]: true }));
    expect(r.hidden).toEqual([]);
    expect(rect(r, 'character')).toEqual({ x: 124, y: 0, w: 50, h: 10 });
    expect(content(r, 'character')!.h).toBe(9);
    expect(rect(r, 'group')).toEqual({ x: 124, y: 10, w: 50, h: 5 });
    expect(rect(r, 'map')).toEqual({ x: 124, y: 15, w: 50, h: 15 });
    expect(rect(r, 'timers')).toEqual({ x: 124, y: 30, w: 50, h: 7 });
    expect(rect(r, 'comm')).toEqual({ x: 124, y: 37, w: 50, h: 10 });
    // UI (borderless when floating) has a heading in the dock (ADR 0178): three rows of messages
    // under it, the last the screen's bottom row.
    expect(rect(r, 'ui')).toEqual({ x: 124, y: 47, w: 50, h: 4 });
    expect(content(r, 'ui')!.h).toBe(3);
    expect(r.panes.find((p) => p.id === 'ui')!.framed).toBe(false);
    // No map float to sit under: the game pane's top-right corner, 36 × 15.
    expect(rect(r, FIND)).toEqual({ x: 87, y: 0, w: 36, h: 15 });
  });

  it('every pane keeps room in a small window; a taller one gives the map and Comm more', () => {
    const all = { timers: true, ui: true };
    const tall = allocate(input(200, 70, defaultLayout(), all));
    const base = allocate(input(174, 51, defaultLayout(), all));
    expect(content(tall, 'map')!.h).toBeGreaterThan(content(base, 'map')!.h);
    expect(content(tall, 'comm')!.h).toBeGreaterThan(content(base, 'comm')!.h);
    expect(content(tall, 'character')!.h).toBe(9);
    const small = allocate(input(100, 30, defaultLayout(), all));
    expect(small.hidden).toEqual([]);
    for (const id of ['character', 'map', 'group', 'timers', 'comm', 'ui'] as PaneId[]) expect(content(small, id)!.h).toBeGreaterThanOrEqual(1);
    // 100 columns: a 49-cell game column, too narrow to type beside the bar: the dock ends above the input row (ADR 0101).
    expect(small.inputSpan).toBe('screen');
    // Its last row there is the edge row toward the input row (ADR 0178).
    expect(small.docks.right!.rect.h).toBe(28);
  });

  it('a pane switched off gives its rows to the others; Character and Group off leave the map and Comm the dock', () => {
    const r = allocate(input(174, 51, defaultLayout(), { character: false, group: false }));
    expect(rect(r, 'character')).toBeUndefined();
    expect(rect(r, 'group')).toBeUndefined();
    expect(rect(r, 'map')!.h + rect(r, 'comm')!.h).toBe(51);
    expect(rect(r, 'comm')!.h).toBeGreaterThan(13);
  });
});

describe('default layout (ADR 0078)', () => {
  it("lays out the owner's 174 × 51 window: dock 40 wide, 51 rows; Character 10, the lanes 10, Comm 25, UI 6 (no pane bar since ADR 0111; ADR 0178)", () => {
    const r = allocate(input0078(174, 51));
    expect(r.hidden).toEqual([]);
    // Wide case (ADR 0102): the dock runs the full height beside the input row.
    expect(r.docks.right!.rect).toEqual({ x: 134, y: 0, w: 40, h: 51 });
    expect(r.game).toEqual({ x: 0, y: 0, w: 133, h: 50 });
    // Docked headings (ADR 0178): one row each where a frame took two.
    expect(rect(r, 'character')).toEqual({ x: 134, y: 0, w: 40, h: 10 });
    expect(rect(r, 'group')).toEqual({ x: 154, y: 10, w: 20, h: 10 });
    expect(rect(r, 'timers')).toEqual({ x: 134, y: 10, w: 20, h: 10 });
    expect(rect(r, 'comm')).toEqual({ x: 134, y: 20, w: 40, h: 25 });
    expect(rect(r, 'ui')).toEqual({ x: 134, y: 45, w: 40, h: 6 });
    // The map: 21 % × 27 % at the game pane's top-right corner. Map search is off.
    expect(rect(r, 'map')).toEqual({ x: 96, y: 0, w: 37, h: 14 });
    expect(rect(r, FIND)).toBeUndefined();
  });

  it('opened, Map search floats right under the map, as wide and left-aligned, 15 rows', () => {
    const r = allocate(input0078(174, 51, adr0078Layout(), { [FIND]: true }));
    expect(rect(r, FIND)).toEqual({ x: 96, y: 14, w: 37, h: 15 });
  });
});

describe('Map search under the map (FloatPane.below)', () => {
  const shown = { [FIND]: true };

  it('follows the map when the map is moved', () => {
    const m = setFloatRect(adr0078Layout(), 'map', { x: 10, y: 5, w: 50, h: 20 });
    const r = allocate(input0078(174, 51, m, shown));
    expect(rect(r, FIND)).toEqual(floatBelow({ x: 10, y: 5, w: 50, h: 20 }, 15));
  });

  it('without a shown map float: at the top-right corner of the game pane, at its stored size', () => {
    const off = allocate(input0078(174, 51, adr0078Layout(), { ...shown, map: false }));
    expect(rect(off, FIND)).toEqual({ x: 133 - 36, y: 0, w: 36, h: 15 });
    const docked = allocate(input0078(174, 51, movePane(adr0078Layout(), 'map', 'left', { track: 0 }, 0), shown));
    expect(rect(docked, FIND)!.y).toBe(0);
    expect(rect(docked, FIND)!.x + 36).toBe(docked.game.x + docked.game.w);
  });

  it('a short window keeps it on screen', () => {
    const r = allocate(input(174, 24, withFind(), shown));
    const f = rect(r, FIND)!;
    expect(f.y + f.h).toBeLessThanOrEqual(24);
  });

  it('moved or resized it keeps its own rectangle and drops `below`', () => {
    const m = setFloatRect(withFind(), FIND, { x: 3, y: 4, w: 40, h: 12 });
    expect(m.floating.find((f) => f.id === FIND)).toEqual({ id: FIND, x: 3, y: 4, w: 40, h: 12 });
  });

  it('the migration keeps `below` on an auto float only, and only a valid other pane id', () => {
    const s = migrateSettings(JSON.parse(JSON.stringify({ ...defaultSettings(), layout: withFind() })));
    expect(s.layout.floating.find((f) => f.id === FIND)).toEqual({ id: FIND, x: 0, y: 0, w: 36, h: 15, auto: true, below: 'map' });
    const bad = migrateSettings({
      layout: {
        docks: {},
        floating: [
          { id: 'x/a', x: 0, y: 0, w: 30, h: 10, auto: true, below: 'no such' },
          { id: 'x/b', x: 0, y: 0, w: 30, h: 10, below: 'map' },
          { id: 'x/c', x: 0, y: 0, w: 30, h: 10, auto: true, below: 'x/c' },
        ],
      },
    });
    for (const f of bad.layout.floating) expect('below' in f).toBe(false);
  });

  it('floatBelow and autoFloatRect agree on the map edge', () => {
    const game = { x: 0, y: 0, w: 133, h: 50 };
    const map = autoFloatRect(game, 174, 51);
    expect(floatBelow(map, 15)).toEqual({ x: map.x, y: map.y + map.h, w: map.w, h: 15 });
  });
});

const lua = (name: string): { name: string; source: string } => ({ name, source: `-- @name ${name}\n-- @api 1\n` });
const BUNDLED = [lua('mapsearch'), lua('almanac')];

describe('bundled scripts for a new user', () => {
  it('are none: the map has a search of its own (ADR 0219)', () => {
    expect(NEW_USER_SCRIPTS).toEqual([]);
  });

  it('who has Map search on, and no settings stored, keeps its place and its switch, written once', async () => {
    const s = new SettingsStore({ factory: null, storage: null, win: null });
    await s.load();
    keepMapSearch(s);
    expect(s.get().layout).toEqual(withFind());
    expect(s.get().panes[FIND]).toEqual(FIND_TOGGLE);
    s.update((d) => void (d.panes[FIND]!.on = true));
    const now = s.get();
    keepMapSearch(s);
    expect(s.get()).toBe(now);
    // All settings reset: off and in its place, as it was then; who never had it does not get it.
    s.reset();
    expect(s.get().panes[FIND]).toEqual(FIND_TOGGLE);
    expect(s.get().layout).toEqual(withFind());
    const other = new SettingsStore({ factory: null, storage: null, win: null });
    await other.load();
    other.reset();
    expect(FIND in other.get().panes).toBe(false);
  });

  const NEW_USER_SCRIPTS_THEN = ['mapsearch'];
  it('an empty library enables them once, written as records, so a reload keeps them and a later call changes nothing', async () => {
    const factory = new IDBFactory();
    const lib = new ScriptLibrary({ factory, bundled: BUNDLED });
    expect(await lib.enableForNewUser(NEW_USER_SCRIPTS_THEN)).toBe(true);
    expect(lib.enabledNames()).toEqual(['mapsearch']);
    await lib.setEnabled('mapsearch', false);
    await lib.close();
    const again = new ScriptLibrary({ factory, bundled: BUNDLED });
    expect(await again.enableForNewUser(NEW_USER_SCRIPTS_THEN)).toBe(false);
    expect(again.enabledNames()).toEqual([]);
    await again.close();
  });

  it('an install with script data or a user script is never changed', async () => {
    const factory = new IDBFactory();
    const lib = new ScriptLibrary({ factory, bundled: BUNDLED });
    await lib.setEnabled('almanac', true);
    await lib.setEnabled('almanac', false);
    expect(await lib.enableForNewUser(NEW_USER_SCRIPTS_THEN)).toBe(false);
    expect(lib.enabledNames()).toEqual([]);
    await lib.close();

    const user = new ScriptLibrary({ factory: new IDBFactory(), bundled: BUNDLED });
    await user.create('mine');
    expect(await user.enableForNewUser(NEW_USER_SCRIPTS_THEN)).toBe(false);
    expect(user.enabledNames()).toEqual([]);
    await user.close();
  });
});

describe('SettingsStore.fresh (fresh-install detection)', () => {
  it('is true only when IndexedDB works and holds no settings record, outside safe mode', async () => {
    const factory = new IDBFactory();
    const a = new SettingsStore({ factory, storage: null, win: null, debounceMs: 0 });
    expect(a.fresh).toBe(false); // not loaded yet
    await a.load();
    expect(a.fresh).toBe(true);
    a.update({ profile: 'pvp' });
    await a.dispose();
    const b = new SettingsStore({ factory, storage: null, win: null });
    await b.load();
    expect(b.fresh).toBe(false);
    await b.dispose();

    const mem = new SettingsStore({ factory: null, storage: null, win: null });
    await mem.load();
    expect(mem.fresh).toBe(false);
    const safe = new SettingsStore({ factory: new IDBFactory(), storage: null, win: null, safe: true });
    await safe.load();
    expect(safe.fresh).toBe(false);
    await safe.dispose();
  });

  it('a new install loads the new-user defaults', async () => {
    const factory = new IDBFactory();
    const a = new SettingsStore({ factory, storage: null, win: null });
    await a.load();
    expect(a.get()).toEqual(defaultSettings());
    await a.dispose();
  });
});
