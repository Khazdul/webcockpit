// Layouts by name (stage 81, ADR 0175; stage 83 part K): the bundled
// Default is the new user's layout and stable under the store's repair;
// the player's own layouts are saved, applied, renamed, overwritten and
// deleted, at most three, and repaired when stored damaged; applying keeps
// script panes; the undo slot toggles; the rows to mark are found by
// structure; the settings are at version 12.
import { describe, expect, it } from 'vitest';
import { allocate } from '../../src/layout/allocate';
import {
  activeLayouts,
  applyDefaultLayout,
  applySavedLayout,
  canSaveLayout,
  currentNamed,
  deleteLayout,
  findSavedLayout,
  hasPreviousLayout,
  layoutNameError,
  layoutState,
  namedState,
  overwriteLayout,
  renameLayout,
  restorePreviousLayout,
  sameLayoutState,
  saveLayout,
  withScriptPanes,
} from '../../src/layout/preset-state';
import { DEFAULT_LAYOUT_DESCRIPTION, DEFAULT_LAYOUT_LABEL, type NamedLayout, defaultNamedLayout } from '../../src/layout/presets';
import { type DockSplit, MAPSEARCH_PANE, PANE_IDS, builtinLayout, defaultLayout, defaultMapFloat, defaultStatsFloat, dockPanes, emptyDock, isBuiltinPaneId } from '../../src/layout/types';
import { resetLayout } from '../../src/menubar/panes-popup';
import { SettingsStore } from '../../src/settings';
import { cleanLayoutName, migrateLayout, migrateLayoutUndo, migrateSavedLayouts, migrateSettings } from '../../src/settings/migrate';
import { DEFAULT_SETTINGS, LAYOUT_NAME_MAX, type LayoutSnapshot, SAVED_LAYOUTS_MAX, SETTINGS_VERSION, type SavedLayout, defaultSettings } from '../../src/settings/types';

const store = () => new SettingsStore({ factory: null, storage: null, win: null });
const ids = (m: ReturnType<typeof defaultLayout>) => [...Object.values(m.docks).flatMap(dockPanes), ...m.floating].map((p) => p.id);
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const dflt = (id: (typeof PANE_IDS)[number]) => ({ ...DEFAULT_SETTINGS.panes[id] });

/**
 * Two layouts a player could have saved (the stage 81 presets PvP and Airy
 * as test data): one 60-cell track with a split over Comm, the fight panes
 * red; and one narrow track with the map floating, no frames.
 */
const FIGHT: SavedLayout = {
  name: 'Fight',
  layout: {
    docks: {
      left: emptyDock(),
      right: {
        tracks: [
          {
            size: 60,
            items: [
              {
                parts: [
                  { weight: 30, panes: [{ id: 'map', desired: 24 }, { id: 'timers', desired: 12 }] },
                  { weight: 30, panes: [{ id: 'character', desired: 9 }, { id: 'group', desired: 24 }] },
                ],
              },
              { id: 'comm', desired: 6 },
              { id: 'ui', desired: 5 },
            ],
          },
        ],
      },
      top: emptyDock(),
      bottom: emptyDock(),
    },
    floating: [defaultStatsFloat()],
  },
  panes: {
    character: { on: true, color: 'red', border: true, glass: true },
    timers: { on: true, color: 'black', border: true, glass: true },
    group: { on: true, color: 'red', border: true, glass: true },
    comm: { on: true, color: 'black', border: true, glass: true },
    ui: dflt('ui'),
    map: { on: true, color: 'black', border: false, glass: false },
    statistics: dflt('statistics'),
  },
  dockLook: { color: 'black', border: true, background: 'glass' },
};

const AIRY: SavedLayout = {
  name: 'Airy',
  layout: {
    docks: {
      left: emptyDock(),
      right: {
        tracks: [
          {
            size: 32,
            items: [
              { id: 'character', desired: 9 },
              { id: 'group', desired: 12 },
              { id: 'timers', desired: 8 },
              { id: 'comm', desired: 24 },
              { id: 'ui', desired: 5 },
            ],
          },
        ],
      },
      top: emptyDock(),
      bottom: emptyDock(),
    },
    floating: [defaultMapFloat(), defaultStatsFloat()],
  },
  panes: {
    character: { on: false, color: 'black', border: false, glass: false },
    timers: { on: false, color: 'black', border: false, glass: false },
    group: { on: true, color: 'black', border: false, glass: false },
    comm: { on: true, color: 'black', border: false, glass: false },
    ui: dflt('ui'),
    map: { on: true, color: 'black', border: false, glass: false },
    statistics: dflt('statistics'),
  },
  dockLook: { color: 'blue', border: false, background: 'clear' },
};

/** A store with Fight and Airy saved (Default shown). */
const withSaved = () => {
  const s = store();
  s.update((d) => void d.savedLayouts.push(copy(FIGHT), copy(AIRY)));
  return s;
};
/** The names marked as what is shown: `Default` and saved names. */
const marked = (s: SettingsStore): string[] => {
  const a = activeLayouts(s.get());
  return [...(a.default ? [DEFAULT_LAYOUT_LABEL] : []), ...s.get().savedLayouts.filter((_, i) => a.saved[i]).map((l) => l.name)];
};

describe('the bundled Default', () => {
  const p = defaultNamedLayout();

  it('has a label and a one-line description', () => {
    expect(DEFAULT_LAYOUT_LABEL).toBe('Default');
    expect(DEFAULT_LAYOUT_DESCRIPTION).toMatch(/^[^\n]{10,80}$/);
  });

  it('is what a new user gets: the default layout, pane toggles and dock look (no theme)', () => {
    const d = defaultSettings();
    expect(sameLayoutState(layoutState(d), namedState(p, d.dockLook))).toBe(true);
    expect(activeLayouts(d)).toEqual({ default: true, saved: [] });
    expect(p.layout).toEqual(builtinLayout(defaultLayout()));
    for (const id of PANE_IDS) expect(p.panes[id]).toEqual(DEFAULT_SETTINGS.panes[id]);
    expect(p.dockLook).toEqual({ color: 'black', border: true, background: 'glass' });
    expect('theme' in p.dockLook).toBe(false);
    // What the Standard preset of stage 81 held, so "Standard" users lose nothing.
    expect(currentNamed(d)).toEqual(p);
  });

  it('every built-in pane once, no script pane, unchanged by the store’s repair', () => {
    expect(ids(p.layout).sort()).toEqual([...PANE_IDS].sort());
    expect(Object.keys(p.panes).sort()).toEqual([...PANE_IDS].sort());
    expect(sameLayoutState({ layout: migrateLayout(p.layout), panes: p.panes }, { layout: p.layout, panes: p.panes })).toBe(true);
    expect(builtinLayout(p.layout)).toEqual(p.layout);
    expect(p.panes.statistics.on).toBe(false);
  });

  it('is a fresh copy each time', () => {
    defaultNamedLayout().panes.comm.on = false;
    expect(defaultNamedLayout().panes.comm.on).toBe(true);
  });

  it('the allocator shows every pane that is on at 1920×1080 and 1366×768 (in cells)', () => {
    const on = PANE_IDS.filter((id) => p.panes[id].on);
    for (const [cols, rows] of [
      [188, 52],
      [134, 37],
    ] as const) {
      const r = allocate({ layout: p.layout, panes: p.panes, cols, rows, barCells: 21 });
      expect(r.tooSmall).toBe(false);
      expect(r.hidden).toEqual([]);
      expect(r.panes.map((b) => b.id).sort()).toEqual([...on].sort());
      expect(r.game.w).toBeGreaterThan(cols / 2);
    }
  });

  it('a look change alone unmarks it, and applying it brings the look back but never the theme', () => {
    const s = store();
    expect(marked(s)).toEqual(['Default']);
    s.update((d) => void (d.dockLook = { theme: 'braid', color: 'black', border: true, background: 'clear' }));
    expect(marked(s)).toEqual([]);
    applyDefaultLayout(s);
    expect(s.get().dockLook).toEqual({ theme: 'braid', color: 'black', border: true, background: 'glass' });
    expect(marked(s)).toEqual(['Default']);
    // A theme change keeps it marked.
    s.update((d) => void (d.dockLook.theme = 'light'));
    expect(marked(s)).toEqual(['Default']);
  });

  it('resetLayout goes back to Default, undoably', () => {
    const s = withSaved();
    applySavedLayout(s, 'Fight');
    resetLayout(s);
    expect(marked(s)).toEqual(['Default']);
    restorePreviousLayout(s);
    expect(marked(s)).toEqual(['Fight']);
  });
});

describe('saving a layout of your own', () => {
  it('saves the present built-in layout, toggles and dock look (no theme) under a cleaned name', () => {
    const s = store();
    s.update((d) => {
      d.panes.comm.color = 'purple';
      d.layout.docks.right.tracks[0]!.size = 44;
      d.layout.floating.push({ id: 'keys/c', x: 3, y: 4, w: 20, h: 6 });
      d.dockLook = { theme: 'braid', color: 'green', border: false, background: 'themed' };
    });
    expect(saveLayout(s, '  My   fight  ')).toBeNull();
    const l = s.get().savedLayouts;
    expect(l).toHaveLength(1);
    expect(l[0]!.name).toBe('My fight');
    expect(l[0]!.layout).toEqual(builtinLayout(s.get().layout));
    expect(ids(l[0]!.layout).every(isBuiltinPaneId)).toBe(true);
    expect(l[0]!.panes.comm.color).toBe('purple');
    expect(Object.keys(l[0]!.panes).sort()).toEqual([...PANE_IDS].sort());
    expect(l[0]!.dockLook).toEqual({ color: 'green', border: false, background: 'themed' });
    // Saving changes neither what is shown nor the undo slot, and the new row is what is shown.
    expect(s.get().layoutUndo).toBeNull();
    expect(marked(s)).toEqual(['My fight']);
  });

  it('a layout saved while Default shows marks both rows', () => {
    const s = store();
    saveLayout(s, 'Mine');
    expect(marked(s)).toEqual(['Default', 'Mine']);
  });

  it('refuses a bad name: empty, too long, Default, or one that is taken (whatever the case)', () => {
    const s = store();
    expect(saveLayout(s, '   ')).toBe('Enter a name.');
    expect(saveLayout(s, 'x'.repeat(LAYOUT_NAME_MAX + 1))).toBe(`At most ${LAYOUT_NAME_MAX} characters.`);
    expect(saveLayout(s, ' default ')).toMatch(/bundled/);
    expect(saveLayout(s, 'x'.repeat(LAYOUT_NAME_MAX))).toBeNull();
    expect(saveLayout(s, 'Fight')).toBeNull();
    expect(saveLayout(s, 'FIGHT')).toBe('"Fight" already exists.');
    expect(s.get().savedLayouts.map((l) => l.name)).toEqual(['x'.repeat(LAYOUT_NAME_MAX), 'Fight']);
    // The length is counted in characters, not UTF-16 units.
    expect(layoutNameError('🜂'.repeat(LAYOUT_NAME_MAX), [])).toBeNull();
    expect(layoutNameError('Fight', ['Fight'], 'fight')).toBeNull();
    expect(cleanLayoutName(' a \t b\n')).toBe('a b');
  });

  it('holds three at most: the fourth is refused, and the store never keeps more', () => {
    const s = store();
    expect(SAVED_LAYOUTS_MAX).toBe(3);
    for (const n of ['One', 'Two', 'Three']) {
      expect(canSaveLayout(s.get())).toBe(true);
      expect(saveLayout(s, n)).toBeNull();
    }
    expect(canSaveLayout(s.get())).toBe(false);
    expect(saveLayout(s, 'Four')).toBe('At most 3 layouts can be saved.');
    // A write past the functions is cut by the store's repair.
    s.update((d) => void d.savedLayouts.push({ ...copy(FIGHT), name: 'Four' }));
    expect(s.get().savedLayouts.map((l) => l.name)).toEqual(['One', 'Two', 'Three']);
  });

  it('overwrite keeps the name and the place and takes the present layout; a name that is not there does nothing', () => {
    const s = withSaved();
    s.update((d) => void (d.panes.group.color = 'green'));
    expect(marked(s)).toEqual([]);
    expect(overwriteLayout(s, 'fight')).toBe(true);
    expect(s.get().savedLayouts.map((l) => l.name)).toEqual(['Fight', 'Airy']);
    expect(s.get().savedLayouts[0]!.panes.group.color).toBe('green');
    expect(s.get().savedLayouts[0]!.layout).toEqual(builtinLayout(s.get().layout));
    expect(marked(s)).toEqual(['Fight']);
    expect(overwriteLayout(s, 'Nope')).toBe(false);
  });

  it('rename keeps what the layout holds; a taken or bad name is refused, its own name in another case is not', () => {
    const s = withSaved();
    expect(renameLayout(s, 'Fight', ' Brawl ')).toBeNull();
    expect(s.get().savedLayouts.map((l) => l.name)).toEqual(['Brawl', 'Airy']);
    expect(s.get().savedLayouts[0]!.layout).toEqual(FIGHT.layout);
    expect(renameLayout(s, 'Brawl', 'airy')).toBe('"Airy" already exists.');
    expect(renameLayout(s, 'Brawl', '')).toBe('Enter a name.');
    expect(renameLayout(s, 'Brawl', 'BRAWL')).toBeNull();
    expect(findSavedLayout(s.get(), 'brawl')!.name).toBe('BRAWL');
    expect(renameLayout(s, 'Gone', 'X')).toMatch(/no longer there/);
  });

  it('delete removes the row and leaves what is shown and the undo slot', () => {
    const s = withSaved();
    applySavedLayout(s, 'Airy');
    const shown = layoutState(s.get());
    const slot = s.get().layoutUndo;
    expect(deleteLayout(s, 'airy')).toBe(true);
    expect(s.get().savedLayouts.map((l) => l.name)).toEqual(['Fight']);
    expect(layoutState(s.get())).toEqual(shown);
    expect(s.get().layoutUndo).toEqual(slot);
    expect(marked(s)).toEqual([]);
    expect(deleteLayout(s, 'Airy')).toBe(false);
    // The room is free again.
    expect(canSaveLayout(s.get())).toBe(true);
  });
});

describe('applying a layout', () => {
  /**
   * The default layout with Group | Spells as a split under the map (the
   * Default's shape before ADR 0183): a current layout with a split for the
   * script panes to sit in.
   */
  const splitLayout = (): ReturnType<typeof defaultLayout> => {
    const m = defaultLayout();
    const track = m.docks.right.tracks[0]!;
    const desired = (id: string): number => (track.items.find((it) => 'id' in it && it.id === id) as { desired: number }).desired;
    track.items = [
      { id: 'character', desired: desired('character') },
      { id: 'map', desired: desired('map') },
      {
        parts: [
          { weight: 25, panes: [{ id: 'group', desired: desired('group') }] },
          { weight: 25, panes: [{ id: 'timers', desired: desired('timers') }] },
        ],
      },
      { id: 'comm', desired: desired('comm') },
      { id: 'ui', desired: desired('ui') },
    ];
    return m;
  };

  it('sets the built-in panes and keeps script panes where they were, with their toggles', () => {
    const s = withSaved();
    s.update((d) => {
      // A script pane first in the track, one in part 1 of its split, one floating; and their toggles.
      d.layout = splitLayout();
      const track = d.layout.docks.right.tracks[0]!;
      (track.items[2] as DockSplit).parts[1]!.panes.push({ id: 'keys/b', desired: 5 });
      track.items.unshift({ id: 'keys/a', desired: 4 });
      d.layout.floating.push({ id: 'keys/c', x: 3, y: 4, w: 20, h: 6 });
      d.panes['keys/a'] = { on: true, color: 'blue', border: false, glass: true };
    });
    const before = s.get();
    expect(applySavedLayout(s, 'Fight')).toBe(true);
    const after = s.get();
    expect(marked(s)).toEqual(['Fight']);
    expect(after.panes['keys/a']).toEqual(before.panes['keys/a']);
    expect(after.panes[MAPSEARCH_PANE]).toEqual(before.panes[MAPSEARCH_PANE]);
    // Fight's right dock has a split too: the track and the split's part keep their script panes.
    const fight = after.layout.docks.right.tracks[0]!.items;
    expect(fight[0]).toEqual({ id: 'keys/a', desired: 4 });
    expect((fight[1] as DockSplit).parts[1]!.panes.map((p) => p.id)).toEqual(['character', 'keys/b', 'group']); // its index (1) kept
    expect(after.layout.floating.find((f) => f.id === 'keys/c')).toEqual({ id: 'keys/c', x: 3, y: 4, w: 20, h: 6 });
    expect(after.layout.floating.find((f) => f.id === MAPSEARCH_PANE)).toEqual(before.layout.floating.find((f) => f.id === MAPSEARCH_PANE));
    // Airy has one track and no split: both join the track, the split's pane where the split was.
    applySavedLayout(s, 'Airy');
    const right = s.get().layout.docks.right;
    expect(right.tracks).toHaveLength(1);
    expect(right.tracks[0]!.items.slice(0, 3)).toEqual([{ id: 'keys/a', desired: 4 }, { id: 'keys/b', desired: 5 }, { id: 'character', desired: 9 }]);
    expect(marked(s)).toEqual(['Airy']);
    // The saved layouts themselves never take a script pane.
    for (const l of s.get().savedLayouts) expect(ids(l.layout).every(isBuiltinPaneId)).toBe(true);
    expect(applySavedLayout(s, 'Nope')).toBe(false);
  });

  it('a track the layout does not have is made for a script pane, at its width', () => {
    const cur = defaultLayout();
    cur.docks.left.tracks = [{ size: 12, items: [{ id: 'x/y', desired: 3 }] }];
    cur.docks.right.tracks.push({ size: 17, items: [{ id: 'x/z', desired: 3 }] });
    const out = withScriptPanes(AIRY.layout, cur);
    expect(out.docks.left.tracks).toEqual([{ size: 12, items: [{ id: 'x/y', desired: 3 }] }]);
    expect(out.docks.right.tracks[1]).toEqual({ size: 17, items: [{ id: 'x/z', desired: 3 }] });
  });

  it('a part the layout’s split does not have is made for a script pane, at its weight; without a split it joins the track', () => {
    const cur = splitLayout();
    const split = cur.docks.right.tracks[0]!.items[2] as DockSplit;
    split.parts.push({ weight: 7, panes: [{ id: 'x/y', desired: 3 }] });
    const fight = withScriptPanes(FIGHT.layout, cur).docks.right.tracks[0]!.items;
    expect((fight[0] as DockSplit).parts.map((p) => [p.weight, p.panes.map((x) => x.id)])).toEqual([
      [30, ['map', 'timers']],
      [30, ['character', 'group']],
      [7, ['x/y']],
    ]);
    // The layout it came from: the same place again.
    expect(withScriptPanes(splitLayout(), cur).docks.right).toEqual(cur.docks.right);
    // Default has no split since ADR 0183: an item of the track where the split was.
    expect(withScriptPanes(defaultNamedLayout().layout, cur).docks.right.tracks[0]!.items[2]).toEqual({ id: 'x/y', desired: 3 });
    // Airy: no split, an item of the track where the split was.
    expect(withScriptPanes(AIRY.layout, cur).docks.right.tracks[0]!.items[2]).toEqual({ id: 'x/y', desired: 3 });
  });

  it('sets the dock look of the layout and keeps the theme', () => {
    const s = withSaved();
    s.update((d) => void (d.dockLook = { theme: 'braid', color: 'red', border: true, background: 'themed' }));
    const mine = s.get().dockLook;
    applySavedLayout(s, 'Airy');
    expect(s.get().dockLook).toEqual({ theme: 'braid', color: 'blue', border: false, background: 'clear' });
    expect(namedState(AIRY, mine).dockLook).toEqual({ theme: 'braid', color: 'blue', border: false, background: 'clear' });
    // A theme change keeps the row marked; any other look change unmarks it.
    s.update((d) => void (d.dockLook.theme = 'iron'));
    expect(marked(s)).toEqual(['Airy']);
    s.update((d) => void (d.dockLook.border = true));
    expect(marked(s)).toEqual([]);
    s.update((d) => void (d.dockLook.border = false));
    // Previous layout gives the look back with the layout.
    restorePreviousLayout(s);
    expect(s.get().dockLook).toEqual(mine);
    expect(marked(s)).toEqual([]);
  });

  it('keeps an undo slot that Previous layout swaps back and forth', () => {
    const s = withSaved();
    s.update((d) => {
      d.panes.comm.color = 'purple';
      d.layout.docks.right.tracks[0]!.size = 20;
    });
    const mine = layoutState(s.get());
    expect(s.get().layoutUndo).toBeNull();
    expect(hasPreviousLayout(s.get())).toBe(false);
    applySavedLayout(s, 'Airy');
    expect(s.get().layoutUndo).toEqual(mine);
    expect(hasPreviousLayout(s.get())).toBe(true);
    restorePreviousLayout(s);
    expect(sameLayoutState(layoutState(s.get()), mine)).toBe(true);
    expect(marked(s)).toEqual([]);
    // The state it replaced is the new slot: pressing again goes back to Airy.
    restorePreviousLayout(s);
    expect(marked(s)).toEqual(['Airy']);
    // A layout that is already shown changes nothing, the slot included.
    const slot = s.get().layoutUndo;
    applySavedLayout(s, 'Airy');
    expect(s.get().layoutUndo).toEqual(slot);
    // Back by hand to the slot's state: nothing to go back to.
    s.update((d) => {
      d.layout = copy(mine.layout);
      Object.assign(d.panes, copy(mine.panes));
    });
    // The dock look is part of the state (ADR 0178): Airy's is still shown.
    expect(hasPreviousLayout(s.get())).toBe(true);
    s.update((d) => void (d.dockLook = { ...mine.dockLook! }));
    expect(hasPreviousLayout(s.get())).toBe(false);
  });

  it('Default from a layout of your own is undone by Previous layout', () => {
    const s = store();
    s.update((d) => void (d.panes.comm.color = 'purple'));
    const mine = layoutState(s.get());
    applyDefaultLayout(s);
    expect(marked(s)).toEqual(['Default']);
    expect(s.get().layoutUndo).toEqual(mine);
    restorePreviousLayout(s);
    expect(sameLayoutState(layoutState(s.get()), mine)).toBe(true);
  });

  it('keeps your unsaved layout in the slot while you try the named ones in turn, whatever the theme', () => {
    const s = withSaved();
    s.update((d) => {
      d.panes.comm.color = 'purple';
      d.dockLook = { theme: 'light', color: 'red', border: true, background: 'glass' };
    });
    const mine = layoutState(s.get());
    applySavedLayout(s, 'Airy');
    applySavedLayout(s, 'Fight');
    applyDefaultLayout(s);
    expect(s.get().layoutUndo).toEqual(mine);
    restorePreviousLayout(s);
    expect(sameLayoutState(layoutState(s.get()), mine)).toBe(true);
  });

  it('a slot that is a named layout under another theme still counts as one, and is replaced', () => {
    const s = withSaved();
    // Default is shown; Fight makes Default (Iron) the slot.
    applySavedLayout(s, 'Fight');
    s.update((d) => void (d.dockLook.theme = 'light'));
    applySavedLayout(s, 'Airy');
    expect(sameLayoutState(s.get().layoutUndo!, namedState(FIGHT, s.get().dockLook))).toBe(true);
  });

  it('marks no row once a pane is moved or tinted', () => {
    const s = withSaved();
    applySavedLayout(s, 'Fight');
    s.update((d) => void (d.panes.timers.color = 'green'));
    expect(marked(s)).toEqual([]);
    expect(activeLayouts(s.get())).toEqual({ default: false, saved: [false, false] });
  });

  it('an undo slot without a look (stored before stage 82) leaves the look alone and matches without it', () => {
    const s = withSaved();
    s.update((d) => void (d.dockLook = { theme: 'iron', color: 'grey', border: false, background: 'themed' }));
    const old = layoutState(s.get());
    delete old.dockLook;
    s.update((d) => void (d.layoutUndo = copy(old)));
    expect(hasPreviousLayout(s.get())).toBe(false);
    applySavedLayout(s, 'Fight');
    s.update((d) => void (d.layoutUndo = copy(old)));
    restorePreviousLayout(s);
    // The layout came back; the look stayed Fight's.
    expect(s.get().dockLook).toEqual({ theme: 'iron', color: 'black', border: true, background: 'glass' });
  });
});

describe('the undo slot in the settings', () => {
  it('is null by default and for anything without a layout', () => {
    expect(defaultSettings().layoutUndo).toBeNull();
    for (const raw of [undefined, null, 3, 'x', {}, { layout: 1 }, { layout: {} }, { panes: {} }]) expect(migrateLayoutUndo(raw)).toBeNull();
    expect(migrateSettings({}).layoutUndo).toBeNull();
  });

  it('is repaired as a stored layout, cut to the built-in panes, with every built-in pane’s toggles', () => {
    const raw = {
      layout: { docks: { right: { lanes: [{ size: 30, panes: [{ id: 'group', desired: 6 }, { id: 'a/b', desired: 2 }] }] } }, floating: [] },
      panes: { group: { on: false, color: 'red', border: false, glass: false }, comm: { color: 'nope' } },
    };
    const u = migrateLayoutUndo(raw) as LayoutSnapshot;
    expect(ids(u.layout).every((id) => isBuiltinPaneId(id))).toBe(true);
    expect(ids(u.layout).sort()).toEqual([...PANE_IDS].sort());
    expect(u.panes.group).toEqual({ on: false, color: 'red', border: false, glass: false });
    expect(u.panes.comm.color).toBe(DEFAULT_SETTINGS.panes.comm.color);
    expect(Object.keys(u.panes).sort()).toEqual([...PANE_IDS].sort());
    // Stable: migrating again changes nothing.
    expect(migrateLayoutUndo(u)).toEqual(u);
  });

  it('survives the store (it is part of the saved settings)', () => {
    const s = withSaved();
    applySavedLayout(s, 'Fight');
    const again = migrateSettings(copy(s.get()));
    expect(again.layoutUndo).toEqual(s.get().layoutUndo);
    expect(hasPreviousLayout(again)).toBe(true);
  });

  it('a slot that holds a preset of stage 81 (PvP) is still a layout to go back to', () => {
    const s = store();
    s.update((d) => void (d.layoutUndo = { layout: copy(FIGHT.layout), panes: copy(FIGHT.panes), dockLook: { theme: 'iron', ...FIGHT.dockLook } }));
    expect(hasPreviousLayout(s.get())).toBe(true);
    restorePreviousLayout(s);
    expect(s.get().panes.group.color).toBe('red');
  });

  it('the undo slot keeps its look through the migration, and only a well-formed one', () => {
    const slot = layoutState(defaultSettings());
    expect(migrateLayoutUndo(copy(slot))!.dockLook).toEqual(DEFAULT_SETTINGS.dockLook);
    const noLook = { layout: slot.layout, panes: slot.panes };
    expect('dockLook' in migrateLayoutUndo(noLook)!).toBe(false);
    expect(migrateLayoutUndo({ ...noLook, dockLook: { theme: 'x', color: 'red' } })!.dockLook).toEqual({ ...DEFAULT_SETTINGS.dockLook, color: 'red' });
  });
});

describe('saved layouts in the settings (version 12)', () => {
  it('the settings are at version 12 or newer and a new user has none', () => {
    expect(SETTINGS_VERSION).toBeGreaterThanOrEqual(12);
    expect(defaultSettings().savedLayouts).toEqual([]);
    expect(migrateSettings({}).savedLayouts).toEqual([]);
  });

  it('a version 11 record gains an empty list and keeps its layout, undo slot and dock look', () => {
    const v11 = copy(defaultSettings()) as unknown as Record<string, unknown>;
    v11.version = 11;
    delete v11.savedLayouts;
    (v11.dockLook as { color: string }).color = 'green';
    v11.layoutUndo = { layout: copy(FIGHT.layout), panes: copy(FIGHT.panes) };
    const m = migrateSettings(v11);
    expect(m.version).toBe(SETTINGS_VERSION);
    expect(m.savedLayouts).toEqual([]);
    expect(m.dockLook.color).toBe('green');
    expect(m.layout).toEqual(defaultSettings().layout);
    expect(m.layoutUndo!.layout).toEqual(FIGHT.layout);
  });

  it('anything that is not a list is no layouts', () => {
    for (const raw of [undefined, null, 3, 'x', {}, { 0: FIGHT }]) expect(migrateSavedLayouts(raw)).toEqual([]);
  });

  it('well-formed layouts come through unchanged, and again', () => {
    const once = migrateSavedLayouts(copy([FIGHT, AIRY]));
    expect(once).toEqual([FIGHT, AIRY]);
    expect(migrateSavedLayouts(copy(once))).toEqual(once);
    const s = withSaved();
    expect(migrateSettings(copy(s.get())).savedLayouts).toEqual([FIGHT, AIRY]);
  });

  it('a damaged entry is repaired: the layout, the pane toggles, the dock look and the name', () => {
    const raw = [
      {
        name: `  Old   shape ${'x'.repeat(40)}`,
        // The lanes model of before version 11, with a script pane and without most panes.
        layout: { docks: { right: { lanes: [{ size: 30, panes: [{ id: 'group', desired: 6 }, { id: 'a/b', desired: 2 }] }] } }, floating: [] },
        panes: { group: { on: false, color: 'red', border: false, glass: false }, comm: { color: 'nope' }, 'a/b': { on: true } },
        dockLook: { theme: 'braid', color: 'nope', border: false },
      },
    ];
    const [l] = migrateSavedLayouts(raw);
    expect(l!.name).toBe(`Old shape ${'x'.repeat(40)}`.slice(0, LAYOUT_NAME_MAX));
    expect([...l!.name]).toHaveLength(LAYOUT_NAME_MAX);
    expect(ids(l!.layout).sort()).toEqual([...PANE_IDS].sort());
    expect(l!.layout.docks.right.tracks[0]!.items[0]).toEqual({ id: 'group', desired: 6 });
    expect(Object.keys(l!.panes).sort()).toEqual([...PANE_IDS].sort());
    expect(l!.panes.group).toEqual({ on: false, color: 'red', border: false, glass: false });
    expect(l!.panes.comm.color).toBe(DEFAULT_SETTINGS.panes.comm.color);
    // The theme is never kept; a bad value takes the default, a good one stays.
    expect(l!.dockLook).toEqual({ color: 'black', border: false, background: 'glass' });
    expect(migrateSavedLayouts([l])).toEqual([l]);
  });

  it('drops what cannot be a layout: no name, no layout, a name twice, and everything past three', () => {
    const ok = (name: string) => ({ ...copy(FIGHT), name });
    const out = migrateSavedLayouts([
      null,
      'x',
      { name: 'No layout' },
      { name: 'No docks', layout: {} },
      { ...copy(FIGHT), name: '   ' },
      { ...copy(FIGHT), name: 7 },
      ok('A'),
      ok('a'),
      ok('B'),
      ok('C'),
      ok('D'),
    ]);
    expect(out.map((l) => l.name)).toEqual(['A', 'B', 'C']);
  });

  it('nothing in the record names an active layout: the mark is found from the state', () => {
    // A record that claims one (no version ever wrote it) loses the key.
    const m = migrateSettings({ ...copy(defaultSettings()), activePreset: 'pvp', preset: 'airy' }) as unknown as Record<string, unknown>;
    expect('activePreset' in m).toBe(false);
    expect('preset' in m).toBe(false);
  });

  it('three full layouts are a small part of a settings record', () => {
    const s = store();
    const bare = JSON.stringify(s.get()).length;
    for (const n of ['One', 'Two', 'Three']) saveLayout(s, n.padEnd(LAYOUT_NAME_MAX, 'x'));
    // Far under the sync's 2 MB small-item limit (ADR 0152).
    expect(JSON.stringify(s.get()).length - bare).toBeLessThan(8000);
  });
});

/** The type is exported for the popup and the dialogs. */
const _named: NamedLayout = FIGHT;
void _named;
