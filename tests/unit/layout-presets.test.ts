// Layout presets (stage 81, ADR 0175): the data is valid and stable under
// the store's repair, applying keeps script panes, the undo slot toggles,
// the active preset is found by structure, and the slot is migrated.
import { describe, expect, it } from 'vitest';
import { allocate } from '../../src/layout/allocate';
import {
  activePreset,
  applyPreset,
  hasPreviousLayout,
  layoutState,
  presetState,
  restorePreviousLayout,
  sameLayoutState,
  withScriptPanes,
} from '../../src/layout/preset-state';
import { LAYOUT_PRESETS, STANDARD_PRESET } from '../../src/layout/presets';
import { type DockSplit, MAPSEARCH_PANE, PANE_IDS, builtinLayout, defaultLayout, dockPanes, isBuiltinPaneId } from '../../src/layout/types';
import { resetLayout } from '../../src/menubar/panes-popup';
import { SettingsStore } from '../../src/settings';
import { migrateLayout, migrateLayoutUndo, migrateSettings } from '../../src/settings/migrate';
import { DEFAULT_SETTINGS, type LayoutSnapshot, defaultSettings } from '../../src/settings/types';

const store = () => new SettingsStore({ factory: null, storage: null, win: null });
const preset = (id: string) => LAYOUT_PRESETS.find((p) => p.id === id)!;
const ids = (m: ReturnType<typeof defaultLayout>) => [...Object.values(m.docks).flatMap(dockPanes), ...m.floating].map((p) => p.id);

describe('the presets data', () => {
  it('has Standard, PvP and Airy, each with a label and a one-line description', () => {
    expect(LAYOUT_PRESETS.map((p) => p.id)).toEqual(['standard', 'pvp', 'airy']);
    for (const p of LAYOUT_PRESETS) {
      expect(p.label).not.toBe('');
      expect(p.description).toMatch(/^[^\n]{10,80}$/);
    }
  });

  for (const p of LAYOUT_PRESETS) {
    it(`${p.id}: every built-in pane once, no script pane, unchanged by the store's repair`, () => {
      expect(ids(p.layout).sort()).toEqual([...PANE_IDS].sort());
      expect(Object.keys(p.panes).sort()).toEqual([...PANE_IDS].sort());
      // The store runs every layout through migrateLayout: a preset must come out as it went in.
      expect(sameLayoutState({ layout: migrateLayout(p.layout), panes: p.panes }, { layout: p.layout, panes: p.panes })).toBe(true);
      expect(builtinLayout(p.layout)).toEqual(p.layout);
      // Statistics off everywhere, the UI pane as by default.
      expect(p.panes.statistics.on).toBe(false);
      expect(p.panes.ui).toEqual(DEFAULT_SETTINGS.panes.ui);
    });

    it(`${p.id}: the allocator shows every pane that is on at 1920×1080 and 1366×768 (in cells)`, () => {
      const on = PANE_IDS.filter((id) => p.panes[id].on);
      for (const [cols, rows] of [
        [188, 52],
        [134, 37],
      ] as const) {
        const r = allocate({ layout: p.layout, panes: p.panes, cols, rows, barCells: 21 });
        expect(r.tooSmall).toBe(false);
        expect(r.hidden).toEqual([]);
        expect(r.panes.map((b) => b.id).sort()).toEqual([...on].sort());
        // The game text keeps the larger part of the width.
        expect(r.game.w).toBeGreaterThan(cols / 2);
      }
    });
  }

  it('Standard is the default layout and the default pane toggles (what Reset layout gave)', () => {
    expect(STANDARD_PRESET.id).toBe('standard');
    const d = defaultSettings();
    expect(sameLayoutState(layoutState(d), { layout: STANDARD_PRESET.layout, panes: STANDARD_PRESET.panes })).toBe(true);
    expect(activePreset(d)).toBe('standard');
  });

  it('PvP has the fight panes on and tinted; Airy has no frames and no glass, the map floating', () => {
    const pvp = preset('pvp');
    for (const id of ['character', 'group', 'timers', 'map', 'comm'] as const) expect(pvp.panes[id].on).toBe(true);
    expect(pvp.panes.group.color).not.toBe('black');
    const airy = preset('airy');
    for (const id of PANE_IDS) if (airy.panes[id].on) expect(airy.panes[id]).toMatchObject({ border: false, glass: false });
    expect(airy.layout.floating.some((f) => f.id === 'map')).toBe(true);
  });
});

describe('applying a preset', () => {
  it('sets the built-in panes and keeps script panes where they were, with their toggles', () => {
    const s = store();
    s.update((d) => {
      // A script pane first in the track, one in part 1 of its split, one floating; and their toggles.
      const track = d.layout.docks.right.tracks[0]!;
      (track.items[2] as DockSplit).parts[1]!.panes.push({ id: 'keys/b', desired: 5 });
      track.items.unshift({ id: 'keys/a', desired: 4 });
      d.layout.floating.push({ id: 'keys/c', x: 3, y: 4, w: 20, h: 6 });
      d.panes['keys/a'] = { on: true, color: 'blue', border: false, glass: true };
    });
    const before = s.get();
    applyPreset(s, preset('pvp'));
    const after = s.get();
    expect(activePreset(after)).toBe('pvp');
    expect(after.panes['keys/a']).toEqual(before.panes['keys/a']);
    expect(after.panes[MAPSEARCH_PANE]).toEqual(before.panes[MAPSEARCH_PANE]);
    // PvP's right dock has a split too: the track and the split's part keep their script panes.
    const pvp = after.layout.docks.right.tracks[0]!.items;
    expect(pvp[0]).toEqual({ id: 'keys/a', desired: 4 });
    expect((pvp[1] as DockSplit).parts[1]!.panes.map((p) => p.id)).toEqual(['character', 'keys/b', 'group']); // its index (1) kept
    expect(after.layout.floating.find((f) => f.id === 'keys/c')).toEqual({ id: 'keys/c', x: 3, y: 4, w: 20, h: 6 });
    expect(after.layout.floating.find((f) => f.id === MAPSEARCH_PANE)).toEqual(before.layout.floating.find((f) => f.id === MAPSEARCH_PANE));
    // Airy has one track and no split: both join the track, the split's pane where the split was.
    applyPreset(s, preset('airy'));
    const right = s.get().layout.docks.right;
    expect(right.tracks).toHaveLength(1);
    expect(right.tracks[0]!.items.slice(0, 3)).toEqual([{ id: 'keys/a', desired: 4 }, { id: 'keys/b', desired: 5 }, { id: 'character', desired: 9 }]);
    expect(activePreset(s.get())).toBe('airy');
  });

  it('a track the preset does not have is made for a script pane, at its width', () => {
    const cur = defaultLayout();
    cur.docks.left.tracks = [{ size: 12, items: [{ id: 'x/y', desired: 3 }] }];
    cur.docks.right.tracks.push({ size: 17, items: [{ id: 'x/z', desired: 3 }] });
    const out = withScriptPanes(preset('airy').layout, cur);
    expect(out.docks.left.tracks).toEqual([{ size: 12, items: [{ id: 'x/y', desired: 3 }] }]);
    expect(out.docks.right.tracks[1]).toEqual({ size: 17, items: [{ id: 'x/z', desired: 3 }] });
  });

  it('a part the preset’s split does not have is made for a script pane, at its weight; without a split it joins the track', () => {
    const cur = defaultLayout();
    const split = cur.docks.right.tracks[0]!.items[2] as DockSplit;
    split.parts.push({ weight: 7, panes: [{ id: 'x/y', desired: 3 }] });
    // PvP: its split (item 0) gets a third part.
    const pvp = withScriptPanes(preset('pvp').layout, cur).docks.right.tracks[0]!.items;
    expect((pvp[0] as DockSplit).parts.map((p) => [p.weight, p.panes.map((x) => x.id)])).toEqual([
      [30, ['map', 'timers']],
      [30, ['character', 'group']],
      [7, ['x/y']],
    ]);
    // Standard, where it came from: the same place again.
    expect(withScriptPanes(preset('standard').layout, cur).docks.right).toEqual(cur.docks.right);
    // Airy: no split, an item of the track where the split was.
    expect(withScriptPanes(preset('airy').layout, cur).docks.right.tracks[0]!.items[2]).toEqual({ id: 'x/y', desired: 3 });
  });

  it('keeps an undo slot that Previous layout swaps back and forth', () => {
    const s = store();
    s.update((d) => {
      d.panes.comm.color = 'purple';
      d.layout.docks.right.tracks[0]!.size = 20;
    });
    const mine = layoutState(s.get());
    expect(s.get().layoutUndo).toBeNull();
    expect(hasPreviousLayout(s.get())).toBe(false);
    applyPreset(s, preset('airy'));
    expect(s.get().layoutUndo).toEqual(mine);
    expect(hasPreviousLayout(s.get())).toBe(true);
    restorePreviousLayout(s);
    expect(sameLayoutState(layoutState(s.get()), mine)).toBe(true);
    expect(activePreset(s.get())).toBeNull();
    // The state it replaced is the new slot: pressing again goes back to Airy.
    restorePreviousLayout(s);
    expect(activePreset(s.get())).toBe('airy');
    // A preset that is already shown changes nothing, the slot included.
    const slot = s.get().layoutUndo;
    applyPreset(s, preset('airy'));
    expect(s.get().layoutUndo).toEqual(slot);
    // Back by hand to the slot's state: nothing to go back to.
    s.update((d) => {
      d.layout = JSON.parse(JSON.stringify(mine.layout));
      Object.assign(d.panes, JSON.parse(JSON.stringify(mine.panes)));
    });
    // The dock look is part of the state (ADR 0178): Airy's is still shown.
    expect(hasPreviousLayout(s.get())).toBe(true);
    s.update((d) => void (d.dockLook = { ...mine.dockLook! }));
    expect(hasPreviousLayout(s.get())).toBe(false);
  });

  it('keeps your own layout in the slot while you try the presets in turn', () => {
    const s = store();
    s.update((d) => void (d.panes.comm.color = 'purple'));
    const mine = layoutState(s.get());
    applyPreset(s, preset('airy'));
    applyPreset(s, preset('pvp'));
    applyPreset(s, preset('standard'));
    expect(s.get().layoutUndo).toEqual(mine);
    restorePreviousLayout(s);
    expect(sameLayoutState(layoutState(s.get()), mine)).toBe(true);
  });

  it('marks no preset once a pane is moved or tinted', () => {
    const s = store();
    applyPreset(s, preset('pvp'));
    s.update((d) => void (d.panes.timers.color = 'green'));
    expect(activePreset(s.get())).toBeNull();
  });

  it('resetLayout (the #-free callers of the old reset) applies Standard, undoably', () => {
    const s = store();
    applyPreset(s, preset('pvp'));
    resetLayout(s);
    expect(activePreset(s.get())).toBe('standard');
    restorePreviousLayout(s);
    expect(activePreset(s.get())).toBe('pvp');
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
    const s = store();
    applyPreset(s, preset('pvp'));
    const again = migrateSettings(JSON.parse(JSON.stringify(s.get())));
    expect(again.layoutUndo).toEqual(s.get().layoutUndo);
    expect(hasPreviousLayout(again)).toBe(true);
  });
});

describe('the dock look in presets (ADR 0178)', () => {
  it('Standard and PvP set Plain, border on, glass; Airy border off and clear; none sets the theme', () => {
    expect(STANDARD_PRESET.dockLook).toEqual({ color: 'black', border: true, background: 'glass' });
    expect(preset('pvp').dockLook).toEqual({ color: 'black', border: true, background: 'glass' });
    expect(preset('airy').dockLook).toEqual({ border: false, background: 'clear' });
    for (const p of LAYOUT_PRESETS) expect('theme' in p.dockLook).toBe(false);
  });

  it('presetState fills the keys a preset leaves out from the current look', () => {
    const cur = { theme: 'light', color: 'green', border: true, background: 'themed' } as const;
    expect(presetState(preset('airy'), cur).dockLook).toEqual({ theme: 'light', color: 'green', border: false, background: 'clear' });
    expect(presetState(STANDARD_PRESET, cur).dockLook).toEqual({ theme: 'light', color: 'black', border: true, background: 'glass' });
  });

  it('applying sets the look but keeps the theme and the colour Airy leaves out; the active preset still matches', () => {
    const s = store();
    s.update((d) => void (d.dockLook = { theme: 'braid', color: 'blue', border: true, background: 'themed' }));
    const mine = s.get().dockLook;
    applyPreset(s, preset('airy'));
    expect(s.get().dockLook).toEqual({ theme: 'braid', color: 'blue', border: false, background: 'clear' });
    expect(activePreset(s.get())).toBe('airy');
    // A theme change keeps the preset marked; any other look change unmarks it.
    s.update((d) => void (d.dockLook.theme = 'iron'));
    expect(activePreset(s.get())).toBe('airy');
    s.update((d) => void (d.dockLook.border = true));
    expect(activePreset(s.get())).toBeNull();
    s.update((d) => void (d.dockLook.border = false));
    // Previous layout gives the look back with the layout.
    restorePreviousLayout(s);
    expect(s.get().dockLook).toEqual(mine);
    expect(activePreset(s.get())).toBeNull();
  });

  it('a look change alone unmarks Standard', () => {
    const s = store();
    expect(activePreset(s.get())).toBe('standard');
    s.update((d) => void (d.dockLook.background = 'clear'));
    expect(activePreset(s.get())).toBeNull();
    applyPreset(s, STANDARD_PRESET);
    expect(s.get().dockLook.background).toBe('glass');
  });

  it('trying presets in turn keeps your own slot, whatever the theme', () => {
    const s = store();
    s.update((d) => void (d.dockLook = { theme: 'light', color: 'red', border: true, background: 'glass' }));
    const mine = layoutState(s.get());
    applyPreset(s, preset('airy'));
    applyPreset(s, preset('pvp'));
    expect(s.get().layoutUndo).toEqual(mine);
  });

  it('a slot that is a preset under another theme still counts as a preset, and is replaced', () => {
    const s = store();
    // Standard is shown; PvP makes Standard (Iron) the slot.
    applyPreset(s, preset('pvp'));
    s.update((d) => void (d.dockLook.theme = 'light'));
    applyPreset(s, preset('airy'));
    expect(sameLayoutState(s.get().layoutUndo!, presetState(preset('pvp'), s.get().dockLook))).toBe(true);
  });

  it('an undo slot without a look (stored before stage 82) leaves the look alone and matches without it', () => {
    const s = store();
    s.update((d) => void (d.dockLook = { theme: 'iron', color: 'grey', border: false, background: 'themed' }));
    const old = layoutState(s.get());
    delete old.dockLook;
    s.update((d) => void (d.layoutUndo = JSON.parse(JSON.stringify(old))));
    expect(hasPreviousLayout(s.get())).toBe(false);
    applyPreset(s, preset('pvp'));
    s.update((d) => void (d.layoutUndo = JSON.parse(JSON.stringify(old))));
    restorePreviousLayout(s);
    // The layout came back; the look stayed PvP's.
    expect(s.get().dockLook).toEqual({ theme: 'iron', color: 'black', border: true, background: 'glass' });
  });

  it('the undo slot keeps its look through the migration, and only a well-formed one', () => {
    const slot = layoutState(defaultSettings());
    expect(migrateLayoutUndo(JSON.parse(JSON.stringify(slot)))!.dockLook).toEqual(DEFAULT_SETTINGS.dockLook);
    const noLook = { layout: slot.layout, panes: slot.panes };
    expect('dockLook' in migrateLayoutUndo(noLook)!).toBe(false);
    expect(migrateLayoutUndo({ ...noLook, dockLook: { theme: 'x', color: 'red' } })!.dockLook).toEqual({ ...DEFAULT_SETTINGS.dockLook, color: 'red' });
  });
});
