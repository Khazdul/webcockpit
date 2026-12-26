import { IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CaptureStore } from '../../src/capture/store';
import { DB_NAME, DB_VERSION, openWebcockpitDb } from '../../src/core/db';
import { allocate } from '../../src/layout/allocate';
import { DEFAULT_SHARE, type DockPane, PANE_IDS, defaultMapFloat, defaultStatsFloat, dockPanes, trackPanes } from '../../src/layout/types';
import { legacyLayout, legacySettings } from './legacy-defaults';
import { INPUT_COLOR_IDS } from '../../src/theme/presets';
import {
  DEFAULT_SETTINGS,
  MIRROR_KEY,
  SettingsStore,
  PHONE_FONT_SIZE,
  defaultSettings,
  phoneDefaultSettings,
  migrateAppearance,
  migrateComm,
  migrateTimers,
  migrateSpotlights,
  migrateWindows,
  migrateOutput,
  migrateInput,
  migrateMapper,
  SCROLLBACK_CHOICES,
  DEFAULT_SPLIT_SHARE,
  SPLIT_SHARE_MAX,
  SPLIT_SHARE_MIN,
  SETTINGS_VERSION,
  defaultTimersSettings,
  TIMER_COLOR_HEX,
  migrateGroup,
  migrateLayout,
  migrateSettings,
  readAppearanceMirror,
  viewSnapshot,
} from '../../src/settings';

class MemStorage implements Storage {
  private m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  clear() {
    this.m.clear();
  }
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null;
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
}

class FakeWin extends EventTarget {}

const stores: SettingsStore[] = [];
function make(opts: { factory: IDBFactory; storage?: Storage; safe?: boolean; phone?: boolean; tablet?: boolean; win?: FakeWin }) {
  const s = new SettingsStore({
    factory: opts.factory,
    storage: opts.storage ?? new MemStorage(),
    win: (opts.win ?? null) as unknown as Window | null,
    safe: opts.safe ?? false,
    phone: opts.phone ?? false,
    tablet: opts.tablet ?? false,
    debounceMs: 20,
  });
  stores.push(s);
  return s;
}

afterEach(async () => {
  for (const s of stores.splice(0)) await s.dispose();
  vi.useRealTimers();
});

async function stored(factory: IDBFactory): Promise<unknown> {
  const db = await openWebcockpitDb(factory);
  const r = db.transaction('settings').objectStore('settings').get('main');
  const v = await new Promise((res) => (r.onsuccess = () => res(r.result)));
  db.close();
  return v;
}

describe('migrateSettings', () => {
  it('returns the defaults for garbage, with the mapper an existing user\'s (ADR 0092)', () => {
    // A stored record is an existing user's: no mapper section means the MMapper look.
    const d = defaultSettings();
    d.mapper = { ...d.mapper, tileset: 'default', background: '#2e3436' };
    // No pane map: the new-user toggles, Character on (ADR 0183), so the one-time switch of a record
    // from before version 8 runs (ADR 0166 point 172, addendum 30): Herblores, Buffs and Debuffs off,
    // marked, as a new player's.
    expect(d.panes.character.on).toBe(true);
    for (const raw of [undefined, null, 42, 'x', [], {}]) {
      expect(migrateSettings(raw)).toEqual(d);
    }
  });

  it('an existing user keeps the MMapper look: a stored mapper without, or with an invalid, tileset or background (ADR 0092)', () => {
    expect(migrateSettings({ mapper: { notes: true } }).mapper).toMatchObject({ tileset: 'default', background: '#2e3436' });
    expect(migrateSettings({ mapper: { tileset: 'nope', background: 'navy' } }).mapper).toMatchObject({ tileset: 'default', background: '#2e3436' });
    expect(migrateSettings({ mapper: { tileset: 'shimrod', background: 'transparent' } }).mapper).toMatchObject({ tileset: 'shimrod', background: 'transparent' });
  });

  it('weather on an update (ADR 0092): on for an existing desktop user without a choice, off on a phone; a stored choice is kept', () => {
    // Desktop: every record from main lacks the section; an invalid `enabled` counts as none.
    expect(migrateSettings({ profile: 'x' }).weather.enabled).toBe(true);
    expect(migrateSettings({ weather: { enabled: 'yes' } }).weather.enabled).toBe(true);
    expect(migrateSettings({ weather: { enabled: false } }).weather.enabled).toBe(false);
    // Phone: off unless the user turned it on.
    expect(migrateSettings({ profile: 'x' }, { phone: true }).weather.enabled).toBe(false);
    expect(migrateSettings({ weather: { enabled: 1 } }, { phone: true }).weather.enabled).toBe(false);
    expect(migrateSettings({ weather: { enabled: true } }, { phone: true }).weather.enabled).toBe(true);
    // The categories default on either way.
    expect(migrateSettings({}, { phone: true }).weather).toMatchObject({ sky: true, precipitation: true, lightning: true });
  });

  it('a damaged Character or UI entry in a stored pane map falls back to on, a damaged map entry to framed (ADR 0092)', () => {
    const p = migrateSettings({ panes: { character: 'x', ui: { color: 'black' }, comm: { on: true } } }).panes;
    expect(p.character.on).toBe(true);
    expect(p.ui.on).toBe(true);
    expect(migrateSettings({ panes: { character: { on: false }, ui: { on: false } } }).panes.character.on).toBe(false);
    // The map's frame: a damaged entry keeps it, a stored false is kept.
    expect(migrateSettings({ panes: { map: 'x' } }).panes.map.border).toBe(true);
    expect(migrateSettings({ panes: { map: { on: true } } }).panes.map.border).toBe(true);
    expect(migrateSettings({ panes: { map: { on: true, border: false } } }).panes.map.border).toBe(false);
  });

  it('a new player\'s map floats framed and glass (ADR 0183 addendum); a stored map without the glass setting stays glass', () => {
    expect(migrateSettings(undefined).panes.map.glass).toBe(true);
    expect(migrateSettings(undefined).panes.map.border).toBe(true);
    expect(migrateSettings({ panes: { map: { on: true, border: false } } }).panes.map.glass).toBe(true);
    expect(migrateSettings({ panes: { map: 'x' } }).panes.map.glass).toBe(true);
    expect(migrateSettings({ panes: { map: { glass: false } } }).panes.map.glass).toBe(false);
  });

  it('a pane entry without the glass setting migrates to glass; a stored clear pane stays clear (ADR 0095)', () => {
    const p = migrateSettings({ panes: { comm: { on: true, color: 'red', border: true }, timers: { glass: false }, group: { glass: 'no' } } }).panes;
    expect(p.comm).toEqual({ on: true, color: 'red', border: true, glass: true });
    expect(p.timers.glass).toBe(false);
    expect(p.group.glass).toBe(true);
    // Script panes too.
    expect(migrateSettings({ panes: { 's/x': { on: true }, 's/y': { glass: false } } }).panes['s/y']!.glass).toBe(false);
    expect(migrateSettings({ panes: { 's/x': { on: true } } }).panes['s/x']!.glass).toBe(true);
  });

  it('default layout (ADR 0078, ADR 0092, ADR 0179, ADR 0183): one 50-cell track, Character, Group, the map, Spells, Comm and UI (no pane bar, ADR 0111); Map search under the map', () => {
    const right = DEFAULT_SETTINGS.layout.docks.right;
    expect(right).toEqual({
      tracks: [
        {
          size: 50,
          items: [
            { id: 'character', desired: 9 },
            { id: 'group', desired: DEFAULT_SHARE.group },
            { id: 'map', desired: DEFAULT_SHARE.map },
            { id: 'timers', desired: DEFAULT_SHARE.timers },
            { id: 'comm', desired: DEFAULT_SHARE.comm },
            { id: 'ui', desired: DEFAULT_SHARE.ui },
          ],
        },
      ],
    });
    // Stable under the migration; the lanes-and-spans default (settings version 10) becomes the
    // tracks default of ADR 0179 (Character and the map over Group | Timers), not today's.
    expect(migrateLayout(DEFAULT_SETTINGS.layout)).toEqual(DEFAULT_SETTINGS.layout);
    expect(JSON.stringify(migrateLayout(DEFAULT_SETTINGS.layout))).toBe(JSON.stringify(DEFAULT_SETTINGS.layout));
    const v10 = {
      docks: {
        left: { lanes: [], head: [], tail: [] },
        right: {
          lanes: [
            { size: 25, panes: [{ id: 'group', desired: 80 }] },
            { size: 25, panes: [{ id: 'timers', desired: 80 }] },
          ],
          head: [{ id: 'character', desired: 9 }, { id: 'map', desired: 330 }],
          tail: [{ id: 'comm', desired: 125 }, { id: 'ui', desired: 31 }],
        },
        top: { lanes: [], head: [], tail: [] },
        bottom: { lanes: [], head: [], tail: [] },
      },
      floating: DEFAULT_SETTINGS.layout.floating,
    };
    expect(migrateLayout(v10)).toEqual({
      ...DEFAULT_SETTINGS.layout,
      docks: {
        ...DEFAULT_SETTINGS.layout.docks,
        right: {
          tracks: [
            {
              size: 50,
              items: [
                { id: 'character', desired: 9 },
                { id: 'map', desired: 330 },
                { parts: [{ weight: 25, panes: [{ id: 'group', desired: 80 }] }, { weight: 25, panes: [{ id: 'timers', desired: 80 }] }] },
                { id: 'comm', desired: 125 },
                { id: 'ui', desired: 31 },
              ],
            },
          ],
        },
      },
    });
    // Statistics: an auto float near the game pane's top right corner, 46 × 20, off (ADR 0109, ADR 0183).
    expect(DEFAULT_SETTINGS.layout.floating).toEqual([
      { id: 'mapsearch/main', x: 0, y: 0, w: 36, h: 15, auto: true, below: 'map' },
      { id: 'statistics', x: 0, y: 0, w: 46, h: 20, auto: true },
    ]);
    expect(DEFAULT_SETTINGS.panes.statistics).toEqual({ on: false, color: 'black', border: true, glass: true });
    expect(DEFAULT_SETTINGS.layout.docks.left.tracks).toEqual([]);
    // Spells off (ADR 0183): its spells show as Character stones (ADR 0182).
    expect(DEFAULT_SETTINGS.panes.timers).toEqual({ on: false, color: 'black', border: true, glass: true });
    // Character on (ADR 0183); UI off and without a frame; Map search off; no pane bar entry.
    expect(DEFAULT_SETTINGS.panes.character).toEqual({ on: true, color: 'black', border: true, glass: true });
    expect(DEFAULT_SETTINGS.panes.ui).toEqual({ on: false, color: 'black', border: false, glass: true });
    expect('panebar/bar' in DEFAULT_SETTINGS.panes).toBe(false);
    expect(DEFAULT_SETTINGS.panes['mapsearch/main']).toEqual({ on: false, color: 'black', border: true, glass: true });
    expect(Object.isFrozen(DEFAULT_SETTINGS.appearance.ansi)).toBe(true);
  });

  it('the defaults are stable under migration, key order included (no spurious change on the first update)', () => {
    expect(JSON.stringify(migrateSettings(JSON.parse(JSON.stringify(defaultSettings()))))).toBe(JSON.stringify(defaultSettings()));
  });

  it('appearance defaults (ADR 0078): Hack 17, bold brightens; padding, colours and scrollback as before; the input colour Amber (2026-11-12)', () => {
    const a = DEFAULT_SETTINGS.appearance;
    expect(a).toMatchObject({ font: 'hack', size: 17, boldBright: true, padding: 0, fg: '#c0c0c0', bg: '#000000', inputColor: 'amber' });
    expect(DEFAULT_SETTINGS.output.scrollback).toBe(20000);
  });

  it('an existing user keeps the old look: a stored appearance without font, size or boldBright takes DejaVu 15, no bright bold (ADR 0078)', () => {
    expect(migrateSettings({ appearance: { fg: '#808080' } }).appearance).toMatchObject({ font: 'dejavu', size: 15, boldBright: false });
    expect(migrateSettings({ appearance: { font: 'nope', size: 'x', boldBright: 1 } }).appearance).toMatchObject({ font: 'dejavu', size: 15, boldBright: false });
    // Stored values are kept.
    expect(migrateSettings({ appearance: { font: 'jetbrains', size: 20, boldBright: true } }).appearance).toMatchObject({ font: 'jetbrains', size: 20, boldBright: true });
    // A stored pane map keeps its own UI frame; a damaged UI entry keeps the old framed default.
    expect(migrateSettings({ panes: { ui: { on: true } } }).panes.ui.border).toBe(true);
    expect(migrateSettings({ panes: { ui: { on: true, border: false } } }).panes.ui.border).toBe(false);
    // Stored toggles never gain the new-user script pane entries.
    const old = migrateSettings({ panes: { comm: { on: true, color: 'black', border: true, glass: true } } });
    expect('mapsearch/main' in old.panes).toBe(false);
    // A stored layout is kept: no Map search placed into it.
    const kept = migrateSettings({ layout: legacyLayout() }).layout;
    expect(kept).toEqual(legacyLayout());
  });

  it('fills missing keys and clamps values', () => {
    const s = migrateSettings({
      appearance: { size: 99, padding: 13, fg: '#ABC', bg: 'nope', ansi: ['#123456'], cursorStyle: 'x' },
      panes: { ui: { on: false, color: 'pink' } },
      corners: 'block',
      profile: '',
    });
    expect(s.appearance.size).toBe(32);
    expect(s.appearance.padding).toBe(12);
    expect(s.appearance.fg).toBe('#aabbcc');
    expect(s.appearance.bg).toBe('#000000');
    expect(s.appearance.ansi[0]).toBe('#123456');
    expect(s.appearance.ansi[15]).toBe('#ffffff');
    expect(s.appearance.ansi).toHaveLength(16);
    expect(s.appearance.cursorStyle).toBe('beam');
    expect(s.appearance.font).toBe('dejavu');
    expect(s.panes.ui).toEqual({ on: false, color: 'black', border: true, glass: true });
    // The removed corner style setting is dropped silently.
    expect('corners' in s).toBe(false);
    expect(s.profile).toBe('default');
    expect(migrateSettings({ appearance: { size: 1, padding: -4 } }).appearance).toMatchObject({
      size: 6,
      padding: 0,
    });
  });

  it('input colour: Amber (the gold) by default and where none is stored; a stored colour is kept, Steel too (ADR 0035, addendum of 2026-11-12)', () => {
    expect(DEFAULT_SETTINGS.appearance.inputColor).toBe('amber');
    expect(phoneDefaultSettings().appearance.inputColor).toBe('amber');
    // Never chosen (no value stored, or an unreadable one): the gold.
    expect(migrateSettings({ appearance: { fg: '#808080' } }).appearance.inputColor).toBe('amber');
    expect(migrateSettings({}).appearance.inputColor).toBe('amber');
    expect(migrateSettings({ appearance: { inputColor: 'pink' } }).appearance.inputColor).toBe('amber');
    expect(migrateSettings({ appearance: { inputColor: 3 } }).appearance.inputColor).toBe('amber');
    // A stored value is kept.
    expect(migrateSettings({ appearance: { inputColor: 'sand' } }).appearance.inputColor).toBe('sand');
    expect(migrateSettings({ appearance: { inputColor: 'none' } }).appearance.inputColor).toBe('none');
  });

  it('the one-time switch: Steel stored before version 6 becomes Amber; any other colour, and Steel since, is kept (ADR 0035)', () => {
    expect(SETTINGS_VERSION).toBeGreaterThanOrEqual(6);
    const at = (version: number | undefined, inputColor: string) =>
      migrateSettings({ ...(version === undefined ? {} : { version }), appearance: { font: 'dejavu', size: 15, inputColor } });
    // Old settings that say Steel (the default of that time, stored with every appearance): the gold.
    for (const v of [undefined, 1, 4, 5]) {
      const s = at(v, 'steel');
      expect(s.appearance.inputColor, String(v)).toBe('amber');
      expect(s.version).toBe(SETTINGS_VERSION);
      // Nothing else of the stored look moves.
      expect(s.appearance).toMatchObject({ font: 'dejavu', size: 15, boldBright: false });
    }
    // Old settings with another colour: a choice, kept.
    for (const c of INPUT_COLOR_IDS.filter((c) => c !== 'steel')) expect(at(5, c).appearance.inputColor).toBe(c);
    // This version or newer: Steel is a choice, kept.
    expect(at(6, 'steel').appearance.inputColor).toBe('steel');
    expect(at(SETTINGS_VERSION, 'steel').appearance.inputColor).toBe('steel');
    expect(at(SETTINGS_VERSION + 1, 'steel').appearance.inputColor).toBe('steel');
    // Once: the migrated settings carry the new version, so picking Steel afterwards holds.
    const switched = at(5, 'steel');
    const back = migrateSettings({ ...JSON.parse(JSON.stringify(switched)), appearance: { ...switched.appearance, inputColor: 'steel' } });
    expect(back.appearance.inputColor).toBe('steel');
    expect(migrateSettings(JSON.parse(JSON.stringify(back))).appearance.inputColor).toBe('steel');
  });

  it('the one-time switch leaves what is not a stored setting alone: the mirror, a VIEW, a replay payload', () => {
    // An appearance with no version (the localStorage mirror, a recording's VIEW appearance).
    expect(migrateAppearance({ inputColor: 'steel' }).inputColor).toBe('steel');
    expect(migrateAppearance({ inputColor: 'steel' }, 5).inputColor).toBe('amber');
    // A replay's embedded settings (src/replay/page.ts): recorded, never switched.
    expect(migrateSettings({ version: 5, appearance: { inputColor: 'steel' } }, { recorded: true }).appearance.inputColor).toBe('steel');
    expect(migrateSettings({ appearance: { inputColor: 'steel' } }, { recorded: true }).appearance.inputColor).toBe('steel');
    // The other version steps still apply to a recorded payload.
    expect(migrateSettings({ version: 1, mapper: { hover: 'minimal' } }, { recorded: true }).mapper.hover).toBe('full');
  });

  it('SettingsStore: a stored version-5 Steel loads as Amber, and Steel picked afterwards is saved and kept', async () => {
    const factory = new IDBFactory();
    const put = async (value: unknown) => {
      const db = await openWebcockpitDb(factory);
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('settings', 'readwrite');
        tx.objectStore('settings').put(value, 'main');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    };
    const old = JSON.parse(JSON.stringify(defaultSettings())) as ReturnType<typeof defaultSettings>;
    old.version = 5;
    old.appearance.inputColor = 'steel';
    await put(old);
    const storage = new MemStorage();
    storage.setItem(MIRROR_KEY, JSON.stringify(old.appearance));
    const a = new SettingsStore({ factory, storage, win: null, debounceMs: 0 });
    // Before the load: the mirror's look (no version there), Steel for one paint.
    expect(a.get().appearance.inputColor).toBe('steel');
    await a.load();
    expect(a.get().appearance.inputColor).toBe('amber');
    expect(a.get().version).toBe(SETTINGS_VERSION);
    // The mirror follows, so the next first paint is gold.
    expect((JSON.parse(storage.getItem(MIRROR_KEY)!) as { inputColor: string }).inputColor).toBe('amber');
    await a.dispose();
    // Nothing changed, nothing written: the next load switches the same way.
    const b = new SettingsStore({ factory, storage, win: null, debounceMs: 0 });
    await b.load();
    expect(b.get().appearance.inputColor).toBe('amber');
    // The user picks Steel: stored with the new version, and kept from then on.
    b.update({ appearance: { inputColor: 'steel' } });
    await b.dispose();
    const c = new SettingsStore({ factory, storage, win: null });
    await c.load();
    expect(c.get().version).toBe(SETTINGS_VERSION);
    expect(c.get().appearance.inputColor).toBe('steel');
    await c.dispose();
  });

  it('bold brightens: on by default, off for older data, kept when a boolean (ADR 0060, ADR 0078)', () => {
    expect(DEFAULT_SETTINGS.appearance.boldBright).toBe(true);
    expect(migrateSettings({ appearance: { fg: '#808080' } }).appearance.boldBright).toBe(false);
    expect(migrateSettings({ appearance: { boldBright: true } }).appearance.boldBright).toBe(true);
    expect(migrateSettings({ appearance: { boldBright: 'yes' } }).appearance.boldBright).toBe(false);
    const on = migrateSettings({ appearance: { boldBright: true } });
    expect(migrateSettings(JSON.parse(JSON.stringify(on))).appearance).toEqual(on.appearance);
  });

  it('adds the group and comm options with defaults (older stored data; Public without the chat channels, ADR 0134)', () => {
    const old = { appearance: {}, panes: {}, layout: DEFAULT_SETTINGS.layout, profile: 'pvp' };
    const s = migrateSettings(old);
    expect(s.group).toEqual({ showPlayers: true, npcMode: 'labeled', away: 'room', fight: false, colors: { hp: 'auto', mana: 'auto', mp: 'auto' }, tokens: true });
    expect(s.comm).toEqual({ filters: { tells: false }, npcs: false, chatWindow: 30, folded: false, listWidth: null });
    expect(s.profile).toBe('pvp');
  });

  it("adds the Character gear's switch, on (stage 77; older stored data)", () => {
    const poll = {
      pollEvery: 10,
      pollOn: { mood: true, position: true, equipment: true, affects: true, herblore: true },
      stones: { buffs: true, debuffs: true, herblores: true, flags: true, sanctuary: true, spells: 'auto' },
      shareLook: true,
    };
    expect(migrateSettings({ version: 7 }).character).toEqual({ fetchInfo: true, height: 'auto', ...poll });
    expect(migrateSettings({ character: { fetchInfo: 'no', height: 'compact' } }).character).toEqual({ fetchInfo: true, height: 'auto', ...poll });
    const off = migrateSettings({ character: { fetchInfo: false, height: 'medium', gone: 1 } });
    expect(off.character).toEqual({ fetchInfo: false, height: 'medium', ...poll });
    expect(migrateSettings(JSON.parse(JSON.stringify(off))).character).toEqual({ fetchInfo: false, height: 'medium', ...poll });
  });

  it("the poll's repeat and event switches (stage 77 F1): checked, additive", () => {
    const c = migrateSettings({ character: { pollEvery: 60, pollOn: { mood: false, equipment: 'x', herblore: false } } }).character;
    expect(c.pollEvery).toBe(60);
    expect(c.pollOn).toEqual({ mood: false, position: true, equipment: true, affects: true, herblore: false });
    expect(migrateSettings({ character: { pollEvery: 15 } }).character.pollEvery).toBe(10);
    expect(migrateSettings({ character: { pollEvery: '60' } }).character.pollEvery).toBe(10);
    // 20 s was the default before addendum 20: such stored settings load, with the new default.
    expect(migrateSettings({ character: { pollEvery: 20, pollOn: { mood: false } } }).character).toMatchObject({
      pollEvery: 10,
      pollOn: { mood: false, position: true },
    });
    expect(migrateSettings({ character: { pollOn: [] } }).character.pollOn.mood).toBe(true);
  });

  it('the stone switches (stage 77 F2a): all on, checked, additive', () => {
    const all = { buffs: true, debuffs: true, herblores: true, flags: true, sanctuary: true, spells: 'auto' };
    expect(migrateSettings({ character: { fetchInfo: false } }).character.stones).toEqual(all);
    expect(migrateSettings({ character: { stones: 'x' } }).character.stones).toEqual(all);
    const c = migrateSettings({ character: { stones: { buffs: false, flags: 'no', sanctuary: false, gone: false } } }).character;
    expect(c.stones).toEqual({ ...all, buffs: false, sanctuary: false });
    expect(migrateSettings(JSON.parse(JSON.stringify({ character: c }))).character.stones).toEqual(c.stones);
  });

  it('checks group and comm values; comm filters keep only disabled channels', () => {
    const s = migrateSettings({
      version: 5,
      group: { showPlayers: 'no', npcMode: 'some' },
      comm: {
        filters: { tells: false, says: true, narrates: 0, '': false, ['x'.repeat(65)]: false, yells: false },
        showHeader: false,
      },
    });
    expect(s.group).toMatchObject({ showPlayers: true, npcMode: 'labeled' });
    expect(s.comm).toEqual({ filters: { tells: false, yells: false }, npcs: false, chatWindow: 30, folded: false, listWidth: null });
    expect(migrateSettings({ version: 5, comm: { npcs: true } }).comm.npcs).toBe(true);
    expect(migrateSettings({ version: 5, comm: { npcs: 'yes' } }).comm.npcs).toBe(false);
    expect(migrateGroup({ showPlayers: false, npcMode: 'all' })).toMatchObject({ showPlayers: false, npcMode: 'all' });
    expect(migrateComm({ filters: [false] }).filters).toEqual({ tells: false });
  });

  it('comm (ADR 0134): stored filters are kept; window, fold and width are checked', () => {
    expect(migrateComm({ filters: {} }).filters).toEqual({});
    expect(migrateSettings({ version: 5, comm: { filters: { says: false } } }).comm.filters).toEqual({ says: false });
    expect(migrateComm({ chatWindow: 60 }).chatWindow).toBe(60);
    expect(migrateComm({ chatWindow: 'all' }).chatWindow).toBe('all');
    expect(migrateComm({ chatWindow: 45 }).chatWindow).toBe(30);
    expect(migrateComm({ folded: true }).folded).toBe(true);
    expect(migrateComm({ folded: 'yes' }).folded).toBe(false);
    expect(migrateComm({ listWidth: 151.6 }).listWidth).toBe(152);
    expect(migrateComm({ listWidth: 5 }).listWidth).toBe(40);
    expect(migrateComm({ listWidth: 9999 }).listWidth).toBe(400);
    expect(migrateComm({ listWidth: 'wide' }).listWidth).toBeNull();
    expect(migrateComm({ listWidth: Number.NaN }).listWidth).toBeNull();
    // Stored before v5 (the old pane): the chat channels go off once, the rest is kept.
    expect(migrateSettings({ version: 4, comm: { filters: { tales: false } } }).comm.filters).toEqual({ tales: false, tells: false });
    expect(migrateSettings({ version: 4, comm: { filters: {} } }).comm.filters).toEqual({ tells: false });
    expect(migrateComm({ filters: {} }, 4).filters).toEqual({ tells: false });
    // Turned on again later (v5 stored): kept on.
    expect(migrateSettings({ version: 5, comm: { filters: { tales: false } } }).comm.filters).toEqual({ tales: false });
    // Stored before v7: questions and socials go on once, the rest is kept.
    const v6 = { tells: false, questions: false, socials: false, tales: false };
    expect(migrateSettings({ version: 6, comm: { filters: v6 } }).comm.filters).toEqual({ tells: false, tales: false });
    expect(migrateComm({ filters: { socials: false } }, 6).filters).toEqual({});
    // Turned off again at v7 or newer: a choice, kept.
    expect(migrateSettings({ version: 7, comm: { filters: v6 } }).comm.filters).toEqual(v6);
    expect(migrateComm({ filters: v6 }).filters).toEqual(v6);
    const many = Object.fromEntries(Array.from({ length: 150 }, (_, i) => [`c${i}`, false]));
    expect(Object.keys(migrateComm({ filters: many }).filters)).toHaveLength(100);
  });

  it('a comm filter is re-enabled by patching it to true', () => {
    const store = new SettingsStore({ factory: null, storage: null, win: null });
    store.update((d) => void (d.comm.filters = {}));
    store.update({ comm: { filters: { tells: false, says: false } } });
    expect(store.get().comm.filters).toEqual({ tells: false, says: false });
    store.update({ comm: { filters: { tells: true } } });
    expect(store.get().comm.filters).toEqual({ says: false });
    store.update({ group: { npcMode: 'all' } });
    expect(store.get().group).toEqual({ showPlayers: true, npcMode: 'all', away: 'room', fight: false, colors: { hp: 'auto', mana: 'auto', mp: 'auto' }, tokens: true });
  });

  it('adds the timers options with defaults (ADR 0122)', () => {
    const s = migrateSettings({ appearance: {}, profile: 'pvp', panes: { character: { on: false } } });
    // A record from before version 8 with Character off: Herblores, Buffs and Debuffs on, their old default.
    const d = defaultTimersSettings();
    for (const g of ['herb', 'buff', 'debuff'] as const) d.groups[g].enabled = true;
    d.stonesOff = false;
    expect(s.timers).toEqual(d);
    expect(migrateSettings({ version: SETTINGS_VERSION }).timers).toEqual(defaultTimersSettings());
    expect(Object.keys(s.timers.groups)).toEqual(['herb', 'sanct', 'spell', 'buff', 'debuff', 'stored', 'blind', 'charm']);
    expect(s.timers.groups.blind).toEqual({ enabled: true, color: 'auto', layout: 'default' });
    expect(s.timers).toMatchObject({
      style: 'bars',
      layout: 'flow',
      cols: 'auto',
      headers: true,
      timeText: true,
      signal: 'text',
      warnAt: 20,
      soonestFirst: true,
    });
    expect(TIMER_COLOR_HEX.violet).toBe('#b388ff');
  });

  it('migrates the old timers options: swatch names by value, old keys dropped, values checked', () => {
    const t = migrateTimers({
      groups: {
        spell: { enabled: false, color: 'orange', cols: 9, clock: true, bar: false },
        buff: { enabled: 'no', color: 'green', cols: 0, clock: 1 },
        debuff: { color: '#ABC', layout: 'grid' },
        blind: { color: 'cyan', layout: 'columns' },
        charm: { color: 'violet' },
        stored: 'junk',
        bogus: { cols: 3 },
      },
      headers: false,
      compact: 'x',
    });
    expect(t.groups.spell).toEqual({ enabled: false, color: '#ff9933', layout: 'default' });
    // Its old default swatch; not a boolean: the default, off since version 8.
    expect(t.groups.buff).toEqual({ enabled: false, color: 'auto', layout: 'default' });
    expect(t.groups.debuff).toEqual({ enabled: false, color: '#aabbcc', layout: 'grid' });
    expect(t.groups.blind).toEqual({ enabled: true, color: 'auto', layout: 'default' });
    expect(t.groups.charm.color).toBe('auto');
    expect(t.groups.stored).toEqual(defaultTimersSettings().groups.stored);
    expect(t.groups.sanct).toEqual({ enabled: true, color: 'auto', layout: 'default' });
    expect(t.groups.herb).toEqual({ enabled: false, color: 'auto', layout: 'default' });
    expect(Object.keys(t.groups)).toEqual(['herb', 'sanct', 'spell', 'buff', 'debuff', 'stored', 'blind', 'charm']);
    expect(t.headers).toBe(false);
    expect('compact' in t).toBe(false);
    expect('cols' in t.groups.spell).toBe(false);
    const bad = migrateTimers({ style: 'pie', layout: 'grid', cols: 9.4, timeText: 0, signal: 'blink', warnAt: 15, soonestFirst: false });
    expect(bad).toMatchObject({ style: 'bars', layout: 'grid', cols: 6, timeText: true, signal: 'text', warnAt: 20, soonestFirst: false });
    expect(migrateTimers({ cols: 0 }).cols).toBe(1);
    expect(migrateTimers({ cols: 'auto', warnAt: 60, style: 'circles', signal: 'pulse' })).toMatchObject({ cols: 'auto', warnAt: 60, style: 'circles', signal: 'pulse' });
    const store = new SettingsStore({ factory: null, storage: null, win: null });
    store.update({ timers: { groups: { debuff: { color: '#123456' } } } });
    expect(store.get().timers.groups.debuff).toEqual({ enabled: false, color: '#123456', layout: 'default' });
  });

  describe('version 8: Timers is Spells; Herblores, Buffs and Debuffs off where Character shows them (ADR 0166 point 172)', () => {
    const v7 = (characterOn: boolean, on = true): Record<string, unknown> => {
      const s = JSON.parse(JSON.stringify(defaultSettings())) as Record<string, unknown> & { panes: { character: { on: boolean } }; timers: { groups: Record<string, { enabled: boolean }> } };
      s.version = 7;
      s.panes.character.on = characterOn;
      for (const g of Object.values(s.timers.groups)) g.enabled = on;
      // A v7 record has no mark (ADR 0166 addendum 30).
      delete (s.timers as { stonesOff?: boolean }).stonesOff;
      return s;
    };
    const three = (s: { timers: { groups: Record<string, { enabled: boolean }> } }) => ['herb', 'buff', 'debuff', 'spell', 'sanct', 'stored', 'blind', 'charm'].map((g) => s.timers.groups[g]!.enabled);

    it('a v7 record with Character on: the three off once, the other groups and keys as stored', () => {
      const raw = v7(true);
      const s = migrateSettings(raw);
      expect(s.version).toBe(SETTINGS_VERSION);
      expect(three(s)).toEqual([false, false, false, true, true, true, true, true]);
      expect({ ...s.timers, groups: null }).toEqual({ ...(raw.timers as object), groups: null, stonesOff: true });
    });

    it('a v7 record with Character off: nothing changes, on or off', () => {
      expect(three(migrateSettings(v7(false)))).toEqual([true, true, true, true, true, true, true, true]);
      expect(three(migrateSettings(v7(false, false)))).toEqual([false, false, false, false, false, false, false, false]);
      // Absent switches take their old default (on).
      const raw = v7(false) as { timers: { groups: Record<string, unknown> } };
      raw.timers.groups = {};
      expect(three(migrateSettings(raw)).slice(0, 3)).toEqual([true, true, true]);
    });

    it('once: a player who turns them on again keeps them, through a store and storage', () => {
      const store = new SettingsStore({ factory: null, storage: null, win: null });
      store.update(() => migrateSettings(v7(true)));
      expect(three(store.get()).slice(0, 3)).toEqual([false, false, false]);
      store.update({ timers: { groups: { herb: { enabled: true }, buff: { enabled: true } } } });
      expect(three(store.get()).slice(0, 3)).toEqual([true, true, false]);
      const again = migrateSettings(JSON.parse(JSON.stringify(store.get())));
      expect(three(again).slice(0, 3)).toEqual([true, true, false]);
    });

    it('a phone: Character on in the strip is what counts', () => {
      const raw = v7(false) as { phone: { strip: { panes: { id: string; on: boolean }[] } } };
      raw.phone.strip.panes = raw.phone.strip.panes.map((e) => ({ ...e, on: true }));
      expect(three(migrateSettings(raw, { phone: true })).slice(0, 3)).toEqual([false, false, false]);
      raw.phone.strip.panes = raw.phone.strip.panes.map((e) => ({ ...e, on: e.id !== 'character' }));
      expect(three(migrateSettings(raw, { phone: true })).slice(0, 3)).toEqual([true, true, true]);
    });

    it('a recording keeps the look it was made with', () => {
      expect(three(migrateSettings(v7(true), { recorded: true })).slice(0, 3)).toEqual([true, true, true]);
      // Absent in an old recording: the default of its version (on); in a new one, today's (off).
      const old = v7(true) as { timers: { groups: Record<string, unknown> }; version: number };
      old.timers.groups = {};
      expect(three(migrateSettings(old, { recorded: true })).slice(0, 3)).toEqual([true, true, true]);
      old.version = SETTINGS_VERSION;
      expect(three(migrateSettings(old, { recorded: true })).slice(0, 3)).toEqual([false, false, false]);
    });

    it('new settings: the three off, the rest on', () => {
      expect(three(defaultSettings())).toEqual([false, false, false, true, true, true, true, true]);
    });
  });

  it('adds the group options (ADR 0122): away, the fight card and vital colours, checked', () => {
    expect(migrateGroup({ showPlayers: false, npcMode: 'all' })).toEqual({
      showPlayers: false,
      npcMode: 'all',
      away: 'room',
      fight: false,
      colors: { hp: 'auto', mana: 'auto', mp: 'auto' },
      tokens: true,
    });
    expect(migrateGroup({ away: 'dim', colors: { hp: '#FF0000', mana: 'blue', mp: 'auto' } })).toMatchObject({
      away: 'dim',
      colors: { hp: '#ff0000', mana: 'auto', mp: 'auto' },
    });
    expect(migrateGroup({ away: 'far' }).away).toBe('room');
    // Off by default (owner, 2026-11-05): a missing or bad key is off; a stored choice stays.
    expect(migrateGroup({ fight: true }).fight).toBe(true);
    expect(migrateGroup({ fight: false }).fight).toBe(false);
    expect(migrateGroup({ fight: 'no' }).fight).toBe(false);
  });

  it('adds the window places (ADR 0103): none placed, whole cells, garbage dropped', () => {
    expect(migrateSettings({ profile: 'x' }).windows).toEqual({ profile: null, scripts: null });
    expect(defaultSettings().windows).toEqual({ profile: null, scripts: null });
    expect(
      migrateWindows({ profile: { x: 3.4, y: -2, w: 80, h: 0 }, scripts: { x: 1, y: 2, w: 'wide', h: 3 }, other: { x: 1 } }),
    ).toEqual({ profile: { x: 3, y: 0, w: 80, h: 1 }, scripts: null });
    expect(migrateWindows({ profile: { x: 1e9, y: 0, w: 70, h: 20 } }).profile).toEqual({ x: 10000, y: 0, w: 70, h: 20 });
    const store = new SettingsStore({ factory: null, storage: null, win: null });
    store.update({ windows: { scripts: { x: 5, y: 6, w: 70, h: 22 } } });
    expect(store.get().windows).toEqual({ profile: null, scripts: { x: 5, y: 6, w: 70, h: 22 } });
    store.update({ windows: { scripts: { x: 9, y: 6, w: 70, h: 22 } } });
    expect(store.get().windows.scripts).toEqual({ x: 9, y: 6, w: 70, h: 22 });
  });

  it('adds the Spotlights filters with defaults and checks each key (Inv §3.8)', () => {
    const open = { allCharacters: true, characters: [], period: 'all' };
    expect(migrateSettings({ profile: 'x' }).spotlights).toEqual({ achievements: true, deaths: true, levelUps: true, pvp: true, ...open });
    expect(migrateSpotlights({ deaths: false, pvp: 'no', levelUps: 0 })).toEqual({
      achievements: true,
      deaths: false,
      levelUps: true,
      pvp: true,
      ...open,
    });
    expect(migrateSpotlights(null)).toEqual(defaultSettings().spotlights);
    const store = new SettingsStore({ factory: null, storage: null, win: null });
    store.update({ spotlights: { achievements: false } });
    expect(store.get().spotlights).toMatchObject({ achievements: false, deaths: true });
  });

  it('the Spotlights characters and period (ADR 0110): an existing user gets all characters and all time; values checked', () => {
    // A user from before 30e: the four kinds only.
    const old = migrateSettings({ spotlights: { achievements: true, deaths: false, levelUps: true, pvp: true } }).spotlights;
    expect(old).toEqual({ achievements: true, deaths: false, levelUps: true, pvp: true, allCharacters: true, characters: [], period: 'all' });
    expect(migrateSpotlights({ allCharacters: false, characters: ['Rasta', '', 3, 'Gittan', 'Rasta'], period: '3months' })).toMatchObject({
      allCharacters: false,
      characters: ['Rasta', 'Gittan'],
      period: '3months',
    });
    expect(migrateSpotlights({ allCharacters: 'no', characters: 'Rasta', period: 'decade' })).toMatchObject({
      allCharacters: true,
      characters: [],
      period: 'all',
    });
    // A patch replaces the subset whole.
    const store = new SettingsStore({ factory: null, storage: null, win: null });
    store.update({ spotlights: { characters: ['A', 'B'] } });
    store.update({ spotlights: { characters: ['B'] } });
    expect(store.get().spotlights.characters).toEqual(['B']);
  });

  it('adds the scrollback depth with its default and keeps only offered depths (ADR 0046)', () => {
    expect(migrateSettings({ profile: 'x' }).output).toEqual({ scrollback: 20000, splitShare: 0.3 });
    expect(migrateOutput({ scrollback: 5000 })).toEqual({ scrollback: 5000, splitShare: 0.3 });
    expect(migrateOutput({ scrollback: 50000 })).toEqual({ scrollback: 50000, splitShare: 0.3 });
    for (const bad of [12345, '5000', -1, 1e9, null]) expect(migrateOutput({ scrollback: bad }).scrollback).toBe(20000);
    expect(SCROLLBACK_CHOICES).toContain(defaultSettings().output.scrollback);
    expect(viewSnapshot(defaultSettings())).not.toHaveProperty('output');
    const store = new SettingsStore({ factory: null, storage: null, win: null });
    store.update({ output: { scrollback: 10000 } });
    expect(store.get().output.scrollback).toBe(10000);
  });

  it('adds the split share, 0.3 by default, clamped to its bounds (ADR 0117)', () => {
    expect(defaultSettings().output.splitShare).toBe(DEFAULT_SPLIT_SHARE);
    expect(DEFAULT_SPLIT_SHARE).toBe(0.3);
    expect(migrateOutput({ scrollback: 5000, splitShare: 0.45 }).splitShare).toBe(0.45);
    expect(migrateOutput({ splitShare: 0 }).splitShare).toBe(SPLIT_SHARE_MIN);
    expect(migrateOutput({ splitShare: -3 }).splitShare).toBe(SPLIT_SHARE_MIN);
    expect(migrateOutput({ splitShare: 7 }).splitShare).toBe(SPLIT_SHARE_MAX);
    for (const bad of ['0.4', null, NaN, Infinity, {}]) expect(migrateOutput({ splitShare: bad }).splitShare).toBe(0.3);
    const store = new SettingsStore({ factory: null, storage: null, win: null });
    store.update({ output: { splitShare: 0.5 } });
    expect(store.get().output).toEqual({ scrollback: 20000, splitShare: 0.5 });
  });

  it('adds the input line options, both off, and keeps only booleans (ADR 0063)', () => {
    expect(defaultSettings().input).toEqual({ autoClear: false, autosuggest: false });
    expect(migrateSettings({ profile: 'x' }).input).toEqual({ autoClear: false, autosuggest: false });
    expect(migrateInput({ autoClear: true, autosuggest: true })).toEqual({ autoClear: true, autosuggest: true });
    expect(migrateInput({ autoClear: 1, autosuggest: 'yes' })).toEqual({ autoClear: false, autosuggest: false });
    expect(migrateInput(null)).toEqual({ autoClear: false, autosuggest: false });
    expect(viewSnapshot(defaultSettings())).not.toHaveProperty('input');
    const store = new SettingsStore({ factory: null, storage: null, win: null });
    store.update({ input: { autosuggest: true } });
    expect(store.get().input).toEqual({ autoClear: false, autosuggest: true });
  });

  it('viewSnapshot picks the screen settings', () => {
    const v = viewSnapshot(DEFAULT_SETTINGS);
    expect(Object.keys(v).sort()).toEqual(['appearance', 'comm', 'dockLook', 'group', 'layout', 'panes', 'timers']);
    expect(v.layout).toBe(DEFAULT_SETTINGS.layout);
  });

  it('repairs a damaged layout: duplicates, unknown ids, missing panes', () => {
    const s = migrateSettings({
      layout: {
        docks: {
          left: { size: 20, panes: [{ id: 'comm', desired: 12 }, { id: 'bogus', desired: 3 }] },
          right: { size: -5, panes: [{ id: 'comm', desired: 4 }, { id: 'ui' }] },
        },
      },
    });
    // The shape before ADR 0064 (one strip) becomes one track.
    expect(s.layout.docks.left).toEqual({ tracks: [{ size: 20, items: [{ id: 'comm', desired: 12 }] }] });
    expect(s.layout.docks.right.tracks).toHaveLength(1);
    expect(s.layout.docks.right.tracks[0]!.size).toBe(1);
    expect(dockPanes(s.layout.docks.right).map((p) => p.id)).toEqual(['ui', 'character', 'timers', 'group']);
    expect(s.layout.docks.right.tracks[0]!.items[0]).toEqual({ id: 'ui', desired: 5 });
    expect(s.layout.docks.bottom).toEqual({ tracks: [] });
    // Layouts stored before the top dock existed get an empty one.
    expect(s.layout.docks.top).toEqual({ tracks: [] });
    const all = Object.values(s.layout.docks).flatMap((d) => dockPanes(d).map((p) => p.id));
    // The map floats at its default spot (ADR 0020), Statistics at its own (ADR 0109).
    expect(s.layout.floating).toEqual([defaultMapFloat(), defaultStatsFloat()]);
    expect([...all, 'map', 'statistics'].sort()).toEqual([...PANE_IDS].sort());
  });
});

describe('migrateLayout: floating panes', () => {
  it('keeps valid floating panes, repairs bad ones and keeps every pane once', () => {
    const s = migrateSettings({
      layout: {
        docks: { right: { size: 33, panes: [{ id: 'character', desired: 9 }, { id: 'timers', desired: 8 }] } },
        floating: [
          { id: 'comm', x: 4, y: 2, w: 30, h: 12 },
          { id: 'character', x: 1, y: 1, w: 10, h: 10 }, // already docked: dropped
          { id: 'group', x: -3, y: 'x', w: 0 }, // repaired
          { id: 'comm', x: 9, y: 9, w: 9, h: 9 }, // duplicate
          { id: 'nope', x: 1, y: 1, w: 1, h: 1 },
          'garbage',
        ],
      },
    });
    expect(s.layout.floating).toEqual([
      defaultMapFloat(),
      { id: 'comm', x: 4, y: 2, w: 30, h: 12 },
      { id: 'group', x: 0, y: 0, w: 1, h: 8 },
      defaultStatsFloat(),
    ]);
    expect(dockPanes(s.layout.docks.right).map((p) => p.id)).toEqual(['character', 'timers', 'ui']);
    expect(s.layout.docks.top).toEqual({ tracks: [] });
  });

  it('gives an older layout a floating list with only the map and Statistics, and a top dock', () => {
    const s = migrateSettings({ layout: { docks: { right: { size: 40, panes: [] } } } });
    expect(s.layout.floating).toEqual([defaultMapFloat(), defaultStatsFloat()]);
    expect(s.layout.docks.top.tracks).toEqual([]);
    // An empty old dock has no tracks; the missing panes make track 0 at the default size.
    expect(s.layout.docks.right.tracks.map((l) => l.size)).toEqual([33]);
    expect(dockPanes(s.layout.docks.right)).toHaveLength(5);
    const kept = migrateSettings({ layout: { docks: { right: { size: 40, panes: [{ id: 'ui', desired: 5 }] } } } });
    expect(kept.layout.docks.right.tracks.map((l) => l.size)).toEqual([40]);
  });
});

describe('migrateLayout: a dock of lanes (ADR 0064) becomes tracks (ADR 0179)', () => {
  it('lanes without spans: one track per lane, each repaired, empty ones removed, every pane once', () => {
    const s = migrateSettings({
      layout: {
        docks: {
          right: {
            lanes: [
              { size: 30, panes: [{ id: 'character', desired: 9 }, { id: 'timers', desired: 8 }] },
              { size: 20, panes: [] },
              { size: 'x', panes: [{ id: 'group', desired: 6 }, { id: 'character', desired: 3 }] },
              { size: 15, panes: [{ id: 'bogus', desired: 1 }] },
              'garbage',
              { size: 99999, panes: [{ id: 'comm', desired: 10 }] },
            ],
          },
          bottom: { lanes: [{ size: 4, panes: [{ id: 'ui', desired: 30 }] }, { size: 5 }] },
          top: { lanes: 'nope' },
        },
      },
    });
    const r = s.layout.docks.right.tracks;
    expect(r.map((l) => l.items.map((p) => (p as DockPane).id))).toEqual([['character', 'timers'], ['group'], ['comm']]);
    expect(r[0]!.size).toBe(30);
    expect(r[1]!.size).toBe(33);
    expect(r[2]!.size).toBeLessThan(99999);
    expect(s.layout.docks.bottom).toEqual({ tracks: [{ size: 4, items: [{ id: 'ui', desired: 30 }] }] });
    expect(s.layout.docks.top).toEqual({ tracks: [] });
    // The new shape survives a second migration unchanged.
    expect(migrateSettings(s).layout).toEqual(s.layout);
  });

  it('appends missing built-ins to track 0 of the right dock', () => {
    const s = migrateSettings({
      layout: { docks: { right: { lanes: [{ size: 25, panes: [{ id: 'ui', desired: 5 }] }, { size: 20, panes: [{ id: 'comm', desired: 4 }] }] } } },
    });
    expect(s.layout.docks.right.tracks.map((l) => trackPanes(l).map((p) => p.id))).toEqual([
      ['ui', 'character', 'timers', 'group'],
      ['comm'],
    ]);
  });
});

describe('migrateLayout: lanes with spanning panes (ADR 0067) become one track with a split (ADR 0179)', () => {
  const lane = (size: number, ...panes: string[]) => ({ size, panes: panes.map((id) => ({ id, desired: 4 })) });
  const P = (id: string, desired = 4) => ({ id, desired });

  it('one lane: one track of its panes', () => {
    const s = migrateSettings({ layout: { docks: { right: { lanes: [lane(33, 'ui')], head: [], tail: [] } } } });
    expect(s.layout.docks.right).toEqual({ tracks: [{ size: 33, items: [P('ui'), P('character', 9), P('timers', 8), P('group', 6), P('comm', 10)] }] });
    for (const d of ['left', 'top', 'bottom'] as const) expect(s.layout.docks[d]).toEqual({ tracks: [] });
  });

  it('spans: one track as wide as the lanes together, the head panes, a split with a part per lane weighted by its size, the tail panes', () => {
    const s = migrateSettings({
      layout: {
        docks: {
          right: { head: [{ id: 'map', desired: 12 }], lanes: [lane(33, 'character', 'timers', 'comm'), lane(20, 'group')], tail: [{ id: 'ui', desired: 5 }] },
        },
      },
    });
    expect(s.layout.docks.right).toEqual({
      tracks: [
        {
          size: 53,
          items: [
            P('map', 12),
            { parts: [{ weight: 33, panes: [P('character'), P('timers'), P('comm')] }, { weight: 20, panes: [P('group')] }] },
            P('ui', 5),
          ],
        },
      ],
    });
    expect(s.layout.floating.some((f) => f.id === 'map')).toBe(false);
    expect(migrateSettings(s).layout).toEqual(s.layout);
    // A tail alone, three lanes.
    const t = migrateLayout({ docks: { bottom: { lanes: [lane(1, 'k/bar'), lane(6, 'comm'), lane(5, 'ui')], head: [], tail: [P('group', 30)] } }, floating: [] });
    expect(t.docks.bottom).toEqual({
      tracks: [{ size: 12, items: [{ parts: [{ weight: 1, panes: [P('k/bar')] }, { weight: 6, panes: [P('comm')] }, { weight: 5, panes: [P('ui')] }] }, P('group', 30)] }],
    });
  });

  it('spans with fewer than two lanes fold into the one track, as the lanes model folded them', () => {
    const s = migrateSettings({
      layout: {
        docks: {
          right: { head: [{ id: 'map', desired: 12 }], lanes: [lane(33, 'character', 'timers'), { size: 20, panes: [] }], tail: [{ id: 'ui', desired: 5 }] },
          left: { head: [{ id: 'group', desired: 6 }], lanes: [] },
        },
      },
    });
    expect(s.layout.docks.right.tracks).toHaveLength(1);
    expect(s.layout.docks.right.tracks[0]!.size).toBe(33);
    expect(s.layout.docks.right.tracks[0]!.items.map((p) => (p as DockPane).id)).toEqual(['map', 'character', 'timers', 'ui', 'comm']);
    // Spans alone: one track at the default size.
    expect(s.layout.docks.left).toEqual({ tracks: [{ size: 33, items: [{ id: 'group', desired: 6 }] }] });
    expect(migrateSettings(s).layout).toEqual(s.layout);
  });

  it('keeps every pane once across head, lanes and tail (head first), and drops garbage', () => {
    const s = migrateSettings({
      layout: {
        docks: {
          right: {
            head: [{ id: 'ui', desired: 5 }, 'junk', { id: 'nope', desired: 3 }, { id: 'ui', desired: 9 }, { desired: 2 }],
            lanes: [lane(33, 'ui', 'character', 'timers'), lane(20, 'group', 'comm')],
            tail: [{ id: 'group', desired: 1 }, { id: 'comm', desired: 'x' }, { id: 'map', desired: 4 }],
          },
          bottom: { head: 'garbage', tail: 7, lanes: [lane(10, 'map')] },
        },
      },
    });
    expect(s.layout.docks.right.tracks[0]!.items).toEqual([
      P('ui', 5),
      { parts: [{ weight: 33, panes: [P('character'), P('timers')] }, { weight: 20, panes: [P('group'), P('comm')] }] },
      P('map'),
    ]);
    // The map in the right tail came first; the bottom dock's lane is gone.
    expect(s.layout.docks.bottom).toEqual({ tracks: [] });
    const all = [...Object.values(s.layout.docks).flatMap((d) => dockPanes(d)), ...s.layout.floating].map((p) => p.id);
    expect(all.sort()).toEqual([...PANE_IDS].sort());
    expect(migrateSettings(s).layout).toEqual(s.layout);
  });

  it('allocates to the same boxes as the lanes it came from (the sizes of ADR 0067)', () => {
    const s = migrateSettings({
      panes: Object.fromEntries(PANE_IDS.map((id) => [id, { on: id !== 'statistics', color: 'black', border: true, glass: true }])),
      layout: {
        docks: {
          right: {
            head: [{ id: 'map', desired: 20 }],
            lanes: [
              { size: 33, panes: [{ id: 'character', desired: 9 }, { id: 'timers', desired: 8 }, { id: 'comm', desired: 10 }, { id: 'ui', desired: 5 }] },
              { size: 20, panes: [{ id: 'group', desired: 6 }] },
            ],
            tail: [],
          },
        },
        floating: [],
      },
    });
    const r = allocate({ layout: s.layout, panes: s.panes, cols: 200, rows: 70, barCells: 26 });
    const rect = (id: string) => r.panes.find((p) => p.id === id)!.rect;
    // tests/unit/layout-allocate.test.ts at stage 82: the map 34 rows over a 33 | 20 region of 36.
    expect(r.docks.right!.rect).toEqual({ x: 147, y: 0, w: 53, h: 70 });
    expect(rect('map')).toEqual({ x: 147, y: 0, w: 53, h: 34 });
    expect(rect('character')).toEqual({ x: 167, y: 34, w: 33, h: 10 });
    expect(rect('group')).toEqual({ x: 147, y: 34, w: 20, h: 36 });
  });
});

describe('migrateLayout: tracks and splits (ADR 0179)', () => {
  const P = (id: string, desired = 4) => ({ id, desired });

  it('repairs a stored dock of tracks: sizes and weights clamped, garbage dropped, every pane once, normalised', () => {
    const m = migrateLayout({
      docks: {
        right: {
          tracks: [
            {
              size: 'x',
              items: [
                P('character', 9),
                'junk',
                { id: 'nope', desired: 1 },
                {
                  parts: [
                    { weight: 0, panes: [P('group'), P('character')] },
                    { weight: 'w', panes: [] },
                    'garbage',
                    { weight: 99999, panes: [P('timers'), { desired: 2 }] },
                  ],
                },
                { parts: [{ weight: 3, panes: [P('comm')] }, { weight: 2, panes: [P('group')] }] },
                { parts: 'nope' },
                P('character', 3),
              ],
            },
            { size: 20, items: [] },
            'garbage',
            { size: 12, items: [{ parts: [{ weight: 5, panes: [] }] }] },
            { size: -4, items: [P('ui', 5)] },
          ],
        },
        top: { tracks: 'nope' },
        left: { tracks: [{ size: 7 }] },
      },
      floating: [],
    });
    expect(m.docks.right).toEqual({
      tracks: [
        // The split of one part left (Group was taken already) dissolved: Comm is an item.
        { size: 33, items: [P('character', 9), { parts: [{ weight: 1, panes: [P('group')] }, { weight: 1000, panes: [P('timers')] }] }, P('comm')] },
        { size: 1, items: [P('ui', 5)] },
      ],
    });
    expect(m.docks.top).toEqual({ tracks: [] });
    expect(m.docks.left).toEqual({ tracks: [] });
    expect(migrateLayout(m)).toEqual(m);
    expect(JSON.stringify(migrateLayout(m))).toBe(JSON.stringify(m));
  });

  it('a dock that names tracks is read as tracks, whatever else it holds', () => {
    const m = migrateLayout({ docks: { right: { tracks: [{ size: 30, items: [P('ui', 5)] }], lanes: [{ size: 20, panes: [P('comm')] }], head: [P('group')] } }, floating: [] });
    expect(m.docks.right.tracks[0]!.size).toBe(30);
    expect(m.docks.right.tracks[0]!.items[0]).toEqual(P('ui', 5));
    expect(m.docks.right.tracks).toHaveLength(1);
  });

  it('settings of version 10 come out as version 11 with the same panes in the same places', () => {
    const v10 = {
      version: 10,
      layout: {
        docks: {
          left: { lanes: [{ size: 30, panes: [P('comm', 12)] }], head: [], tail: [] },
          right: { lanes: [{ size: 25, panes: [P('group', 80)] }, { size: 25, panes: [P('timers', 80)] }], head: [P('character', 9)], tail: [P('ui', 31)] },
          top: { lanes: [], head: [], tail: [] },
          bottom: { lanes: [{ size: 6, panes: [P('k/bar', 40)] }, { size: 8, panes: [P('map', 30)] }], head: [], tail: [] },
        },
        floating: [],
      },
    };
    const s = migrateSettings(v10);
    expect(s.version).toBe(SETTINGS_VERSION);
    expect(SETTINGS_VERSION).toBeGreaterThanOrEqual(11);
    expect(s.layout.docks.left).toEqual({ tracks: [{ size: 30, items: [P('comm', 12)] }] });
    expect(s.layout.docks.right).toEqual({
      tracks: [{ size: 50, items: [P('character', 9), { parts: [{ weight: 25, panes: [P('group', 80)] }, { weight: 25, panes: [P('timers', 80)] }] }, P('ui', 31)] }],
    });
    // Several lanes and no span: one track per lane.
    expect(s.layout.docks.bottom).toEqual({ tracks: [{ size: 6, items: [P('k/bar', 40)] }, { size: 8, items: [P('map', 30)] }] });
  });

  it('a layout patch replaces a dock whole when it names its tracks', () => {
    const store = new SettingsStore({ factory: null, storage: null, win: null });
    const m = structuredClone(store.get().layout);
    // A whole model (as model operations return).
    m.docks.right.tracks[0]!.items.pop();
    m.docks.left = { tracks: [{ size: 20, items: [P('ui', 5) as DockPane] }] };
    store.update({ layout: m });
    expect(dockPanes(store.get().layout.docks.right).map((p) => p.id)).toEqual(['character', 'group', 'map', 'timers', 'comm']);
    expect(store.get().layout.docks.left).toEqual({ tracks: [{ size: 20, items: [P('ui', 5)] }] });
  });
});

describe('database', () => {
  it('upgrades a version-1 capture database without losing runs', async () => {
    const factory = new IDBFactory();
    // Create a v1 database as stage 1 did.
    await new Promise<void>((resolve, reject) => {
      const r = factory.open(DB_NAME, 1);
      r.onupgradeneeded = () => {
        const runs = r.result.createObjectStore('runs', { keyPath: 'runId' });
        runs.createIndex('character', 'character');
        runs.createIndex('startedUs', 'startedUs');
        r.result.createObjectStore('runChunks', { keyPath: ['runId', 'seq'] });
        runs.put({ runId: 'A/1', character: 'A', startedUs: 1, endedUs: null, sealed: false, bytes: 0, lines: 0 });
      };
      r.onsuccess = () => {
        r.result.close();
        resolve();
      };
      r.onerror = () => reject(r.error);
    });
    const cap = await CaptureStore.open(factory);
    expect(cap.db.version).toBe(DB_VERSION);
    expect([...cap.db.objectStoreNames].sort()).toEqual(['characters', 'comm', 'mapNotes', 'exports', 'mapIds', 'maps', 'profiles', 'runChunks', 'runCloud', 'lookImages', 'looks', 'runEvents', 'runs', 'scriptData', 'scripts', 'settings', 'sync', 'syncMeta', 'timers'].sort());
    expect((await cap.listRuns()).map((r) => r.runId)).toEqual(['A/1']);
    cap.close();
  });
});

describe('SettingsStore', () => {
  it('starts with defaults, updates by patch and by draft, notifies', async () => {
    const s = make({ factory: new IDBFactory() });
    await s.load();
    expect(s.get()).toEqual(defaultSettings());
    expect(s.persistent).toBe(true);
    const seen: Array<[number, number]> = [];
    const off = s.subscribe((n, p) => seen.push([n.appearance.size, p.appearance.size]));
    s.update({ appearance: { size: 18 } });
    s.update((d) => {
      d.panes.ui.on = true;
    });
    s.update((d) => ({ appearance: { size: d.appearance.size + 1 } }));
    expect(s.get().appearance.size).toBe(19);
    expect(s.get().panes.ui.on).toBe(true);
    expect(s.get().appearance.fg).toBe('#c0c0c0');
    expect(seen).toEqual([
      [18, 17],
      [18, 18],
      [19, 18],
    ]);
    // No-op updates do not notify; values are clamped.
    s.update({ appearance: { size: 19 } });
    expect(seen).toHaveLength(3);
    s.update({ appearance: { size: 100 } });
    expect(s.get().appearance.size).toBe(32);
    off();
    s.update({ appearance: { size: 10 } });
    expect(seen).toHaveLength(4);
    expect(Object.isFrozen(s.get().panes.ui)).toBe(true);
  });

  it('on a phone a new store starts from the phone defaults; stored settings win (ADR 0081)', async () => {
    const factory = new IDBFactory();
    const s = make({ factory, phone: true });
    await s.load();
    expect(s.get()).toEqual(phoneDefaultSettings());
    expect(s.get().appearance.size).toBe(PHONE_FONT_SIZE);
    expect(s.get().panes.ui.on).toBe(false);
    expect(s.get().panes.character.on).toBe(true);
    s.update({ appearance: { size: 20 } });
    s.reset();
    expect(s.get()).toEqual(phoneDefaultSettings());
    s.update({ appearance: { size: 16 }, panes: { ui: { on: true } } });
    await s.dispose();
    const again = make({ factory, phone: true });
    await again.load();
    expect(again.get().appearance.size).toBe(16);
    expect(again.get().panes.ui.on).toBe(true);
    // Desktop defaults are unchanged.
    expect(make({ factory: new IDBFactory() }).defaults()).toEqual(defaultSettings());
  });

  it('a stored record without a weather section loads with the weather on a desktop, off on a phone (ADR 0092), on on a tablet (ADR 0140: what it stored is the desktop cockpit\'s, kept as it is)', async () => {
    for (const [phone, tablet] of [
      [false, false],
      [true, false],
      [true, true],
    ] as const) {
      const factory = new IDBFactory();
      const a = make({ factory, phone: false });
      await a.load();
      a.update({ profile: 'pvp' });
      await a.dispose();
      // Strip the weather section, as in a record saved on main.
      const rec = (await stored(factory)) as Record<string, unknown>;
      delete rec.weather;
      const db = await openWebcockpitDb(factory);
      await new Promise<void>((res, rej) => {
        const tx = db.transaction('settings', 'readwrite');
        tx.objectStore('settings').put(rec, 'main');
        tx.oncomplete = () => res();
        tx.onerror = () => rej(tx.error);
      });
      db.close();
      const b = make({ factory, phone, tablet });
      await b.load();
      expect(b.get().profile).toBe('pvp');
      const on = !phone || tablet;
      expect(b.get().weather.enabled).toBe(on);
      // An update keeps it (the draft path migrates for the same device).
      b.update({ appearance: { size: 20 } });
      expect(b.get().weather.enabled).toBe(on);
    }
    // A tablet with nothing stored starts from the phone's defaults (weather off).
    const fresh = make({ factory: new IDBFactory(), phone: true, tablet: true });
    await fresh.load();
    expect(fresh.get()).toEqual(phoneDefaultSettings());
    expect(fresh.get().weather.enabled).toBe(false);
  });

  it('arrays in a patch replace the whole array', async () => {
    const s = make({ factory: new IDBFactory() });
    await s.load();
    s.update({ layout: legacyLayout() });
    s.update({ layout: { docks: { right: { tracks: [{ size: 30, items: [{ id: 'ui', desired: 7 }] }] } } } });
    const right = s.get().layout.docks.right;
    expect(right.tracks).toHaveLength(1);
    expect(right.tracks[0]!.size).toBe(30);
    // The migration re-adds the panes the patch left out.
    expect(right.tracks[0]!.items[0]).toEqual({ id: 'ui', desired: 7 });
    expect(right.tracks[0]!.items).toHaveLength(5);
  });

  it('persists debounced, reloads, and mirrors appearance', async () => {
    const factory = new IDBFactory();
    const storage = new MemStorage();
    const a = make({ factory, storage });
    await a.load();
    a.update({ appearance: { bg: '#f4ecd8', font: 'jetbrains' }, profile: 'pvp' });
    expect(readAppearanceMirror(storage)?.bg).toBe('#f4ecd8');
    expect(await stored(factory)).toBeUndefined();
    await new Promise((r) => setTimeout(r, 60));
    expect((await stored(factory)) as { profile: string }).toMatchObject({ profile: 'pvp' });

    const b = make({ factory, storage: new MemStorage() });
    // Before load: nothing from IndexedDB yet, no mirror → defaults.
    expect(b.get().appearance.bg).toBe('#000000');
    let calls = 0;
    b.subscribe(() => calls++);
    await b.load();
    expect(b.get().appearance.bg).toBe('#f4ecd8');
    expect(b.get().profile).toBe('pvp');
    expect(calls).toBe(1);
  });

  it('uses the localStorage mirror for the first paint', () => {
    const storage = new MemStorage();
    storage.setItem(MIRROR_KEY, JSON.stringify({ size: 22, bg: '#0e141c' }));
    const s = make({ factory: new IDBFactory(), storage });
    expect(s.get().appearance.size).toBe(22);
    expect(s.get().appearance.bg).toBe('#0e141c');
    expect(s.get().appearance.fg).toBe('#c0c0c0');
    storage.setItem(MIRROR_KEY, '{not json');
    expect(readAppearanceMirror(storage)).toBeNull();
  });

  it('flushes on pagehide', async () => {
    const factory = new IDBFactory();
    const win = new FakeWin();
    const s = new SettingsStore({ factory, storage: null, win: win as unknown as Window, debounceMs: 250 });
    stores.push(s);
    await s.load();
    s.update({ profile: 'hidden' });
    win.dispatchEvent(new Event('pagehide'));
    await s.flush();
    expect(await stored(factory)).toMatchObject({ profile: 'hidden' });
  });

  it('safe mode: default appearance, nothing saved until a change', async () => {
    const factory = new IDBFactory();
    const storage = new MemStorage();
    const a = make({ factory, storage });
    await a.load();
    a.update({ appearance: { size: 32 }, panes: { comm: { color: 'grey' } } });
    await a.flush();

    const safeStorage = new MemStorage();
    safeStorage.setItem(MIRROR_KEY, JSON.stringify({ size: 32 }));
    const b = make({ factory, storage: safeStorage, safe: true });
    expect(b.get().appearance.size).toBe(17);
    await b.load();
    expect(b.isSafe).toBe(true);
    expect(b.get().appearance.size).toBe(17);
    expect(b.get().panes.comm.color).toBe('grey');
    await b.flush();
    expect(await stored(factory)).toMatchObject({ appearance: { size: 32 } });
    expect(readAppearanceMirror(safeStorage)?.size).toBe(32);

    b.update({ appearance: { padding: 4 } });
    await b.flush();
    expect(await stored(factory)).toMatchObject({ appearance: { size: 17, padding: 4 } });
    expect(readAppearanceMirror(safeStorage)).toMatchObject({ size: 17, padding: 4 });
  });

  it('replays changes made while loading on top of the stored data', async () => {
    const factory = new IDBFactory();
    const a = make({ factory });
    await a.load();
    a.update({ profile: 'stored' });
    await a.flush();

    const b = make({ factory });
    const p = b.load();
    b.update({ appearance: { size: 20 } });
    await p;
    expect(b.get().appearance.size).toBe(20);
    expect(b.get().profile).toBe('stored');
    await b.flush();
    expect(await stored(factory)).toMatchObject({ appearance: { size: 20 }, profile: 'stored' });
  });

  it('works in memory without IndexedDB', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const s = make({ factory: null as unknown as IDBFactory });
    await s.load();
    expect(s.persistent).toBe(false);
    s.update({ appearance: { size: 20 } });
    await s.flush();
    expect(s.get().appearance.size).toBe(20);
    warn.mockRestore();
  });
});

describe('mapper settings (ADR 0077)', () => {
  it('defaults to notes on and a full hover, and clamps stored values', () => {
    // A new player: Shimrod on a transparent map (ADR 0092); a stored mapper keeps the MMapper look.
    expect(defaultSettings().mapper).toEqual({ notes: true, hover: 'full', hoverSize: 'medium', tileset: 'shimrod', background: 'transparent', backgroundBefore: '', tokens: true, tokenHp: true, npcMode: 'labeled' });
    expect(migrateSettings({ profile: 'x' }).mapper).toEqual({ notes: true, hover: 'full', hoverSize: 'medium', tileset: 'default', background: '#2e3436', backgroundBefore: '', tokens: true, tokenHp: true, npcMode: 'labeled' });
    expect(migrateMapper({ notes: false, hover: 'full' })).toEqual({ notes: false, hover: 'full', hoverSize: 'medium', tileset: 'default', background: '#2e3436', backgroundBefore: '', tokens: true, tokenHp: true, npcMode: 'labeled' });
    expect(migrateMapper({ hover: 'off', hoverSize: 'large', tileset: 'default' })).toEqual({ notes: true, hover: 'off', hoverSize: 'large', tileset: 'default', background: '#2e3436', backgroundBefore: '', tokens: true, tokenHp: true, npcMode: 'labeled' });
    expect(migrateMapper({ hoverSize: 'small' }).hoverSize).toBe('small');
    expect(migrateMapper({ hoverSize: 'tiny' }).hoverSize).toBe('medium');
    expect(migrateMapper({ hover: 'off' })).toEqual({ notes: true, hover: 'off', hoverSize: 'medium', tileset: 'default', background: '#2e3436', backgroundBefore: '', tokens: true, tokenHp: true, npcMode: 'labeled' });
    expect(migrateMapper({ notes: 'no', hover: 'huge' })).toEqual({ notes: true, hover: 'full', hoverSize: 'medium', tileset: 'default', background: '#2e3436', backgroundBefore: '', tokens: true, tokenHp: true, npcMode: 'labeled' });
    expect(migrateMapper(null)).toEqual({ notes: true, hover: 'full', hoverSize: 'medium', tileset: 'default', background: '#2e3436', backgroundBefore: '', tokens: true, tokenHp: true, npcMode: 'labeled' });
    // Transparent (ADR 0085 addendum) is kept, as a choice and remembered.
    expect(migrateMapper({ background: 'transparent', backgroundBefore: 'transparent' })).toMatchObject({ background: 'transparent', backgroundBefore: 'transparent' });
    expect(migrateMapper({ background: 'Transparent' }).background).toBe('#2e3436');
    expect(migrateMapper({ hover: 'minimal' }).hover).toBe('minimal');
    // Stage 80 part G: the map's NPC visibility, labeled unless stored otherwise.
    expect(migrateMapper({ npcMode: 'all' }).npcMode).toBe('all');
    expect(migrateMapper({ npcMode: 'off' }).npcMode).toBe('off');
    expect(migrateMapper({ npcMode: 'some' }).npcMode).toBe('labeled');
  });

  it('keeps a named map background, normalised, and drops anything else (ADR 0085, round 3)', () => {
    expect(migrateMapper({ background: '#000000' }).background).toBe('#000000');
    expect(migrateMapper({ background: '#E8DFC8' }).background).toBe('#e8dfc8');
    // A typed code from round 1/2 (not in the named list) falls back to the default.
    expect(migrateMapper({ background: '#ABCDEF' }).background).toBe('#2e3436');
    expect(migrateMapper({ background: '#abc' }).background).toBe('#2e3436');
    expect(migrateMapper({ background: 'navy' }).background).toBe('#2e3436');
    expect(migrateMapper({ background: 42 }).background).toBe('#2e3436');
    expect(migrateSettings({ mapper: { background: '#101c3c' } }).mapper.background).toBe('#101c3c');
  });

  it('drops a stored map colour code (ADR 0085, stage 25 round 3)', () => {
    const m = migrateMapper({ background: '#123456', backgroundCode: '#123456' });
    expect(m.background).toBe('#2e3436');
    expect('backgroundCode' in m).toBe(false);
    expect('backgroundCode' in migrateSettings({ mapper: { background: '#101c3c', backgroundCode: '#abc' } }).mapper).toBe(false);
  });

  it('moves a stored v1 minimal hover to full once (ADR 0080)', () => {
    expect(migrateSettings({ version: 1, mapper: { hover: 'minimal' } }).mapper.hover).toBe('full');
    expect(migrateSettings({ mapper: { hover: 'minimal' } }).mapper.hover).toBe('full');
    expect(migrateSettings({ version: 1, mapper: { hover: 'off' } }).mapper.hover).toBe('off');
    expect(migrateSettings({ version: 2, mapper: { hover: 'minimal' } }).mapper.hover).toBe('minimal');
    expect(migrateSettings({ version: 1, mapper: { hover: 'minimal' } }).version).toBe(SETTINGS_VERSION);
  });
});

describe('SettingsStore.reload (ADR 0152)', () => {
  /** Writes `value` as `main`, as the sync's adapter does. */
  async function putMain(factory: IDBFactory, value: unknown): Promise<void> {
    const db = await openWebcockpitDb(factory);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('settings', 'readwrite');
      tx.objectStore('settings').put(value, 'main');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }

  /** Counts the store's writes of `main`. */
  function countPuts(store: SettingsStore): () => number {
    let n = 0;
    const db = (store as unknown as { db: IDBDatabase }).db;
    const real = db.transaction.bind(db);
    db.transaction = ((names: string | string[], mode?: IDBTransactionMode) => {
      if (mode === 'readwrite') n++;
      return real(names, mode);
    }) as typeof db.transaction;
    return () => n;
  }

  it('a pulled appearance change reaches the subscribers and the mirror; nothing is written back', async () => {
    const factory = new IDBFactory();
    const storage = new MemStorage();
    const s = make({ factory, storage });
    await s.load();
    s.update({ appearance: { size: 15 } });
    await s.flush();
    const puts = countPuts(s);
    const seen: [number, number][] = [];
    s.subscribe((next, prev) => seen.push([next.appearance.size, prev.appearance.size]));
    const pulled = JSON.parse(JSON.stringify(s.get())) as ReturnType<typeof defaultSettings>;
    pulled.appearance.size = 19;
    pulled.panes.ui.on = !pulled.panes.ui.on;
    await putMain(factory, pulled);
    expect(await s.reload()).toBe('applied');
    expect(seen).toEqual([[19, 15]]);
    expect(s.get().appearance.size).toBe(19);
    expect(s.get().panes.ui.on).toBe(pulled.panes.ui.on);
    expect(readAppearanceMirror(storage)?.size).toBe(19);
    // The same record again: nothing to tell.
    expect(await s.reload()).toBe('same');
    expect(seen).toHaveLength(1);
    await new Promise((r) => setTimeout(r, 60));
    expect(puts()).toBe(0);
  });

  it('an older record migrates and stays as stored until a change', async () => {
    const factory = new IDBFactory();
    const s = make({ factory });
    await s.load();
    const puts = countPuts(s);
    const old = JSON.parse(JSON.stringify(defaultSettings())) as ReturnType<typeof defaultSettings>;
    old.version = 5;
    old.appearance.inputColor = 'steel';
    old.appearance.size = 20;
    await putMain(factory, old);
    expect(await s.reload()).toBe('applied');
    expect(s.get().appearance.size).toBe(20);
    expect(s.get().version).toBe(SETTINGS_VERSION);
    expect(s.get().appearance.inputColor).toBe('amber');
    await new Promise((r) => setTimeout(r, 60));
    expect(puts()).toBe(0);
    expect((await stored(factory)) as { version: number }).toMatchObject({ version: 5 });
  });

  it('a local change not saved yet wins: it is flushed and nothing is told', async () => {
    const factory = new IDBFactory();
    const s = make({ factory });
    await s.load();
    const pulled = JSON.parse(JSON.stringify(s.get())) as ReturnType<typeof defaultSettings>;
    pulled.appearance.size = 21;
    await putMain(factory, pulled);
    s.update({ appearance: { size: 13 } });
    const seen = vi.fn();
    s.subscribe(seen);
    expect(await s.reload()).toBe('local');
    expect(seen).not.toHaveBeenCalled();
    expect(s.get().appearance.size).toBe(13);
    expect((await stored(factory)) as { appearance: { size: number } }).toMatchObject({ appearance: { size: 13 } });
  });

  it('safe mode keeps the default appearance; no IndexedDB is none', async () => {
    const factory = new IDBFactory();
    const s = make({ factory, safe: true });
    await s.load();
    const pulled = JSON.parse(JSON.stringify(s.get())) as ReturnType<typeof defaultSettings>;
    pulled.appearance.size = 22;
    pulled.panes.ui.on = !pulled.panes.ui.on;
    await putMain(factory, pulled);
    expect(await s.reload()).toBe('applied');
    expect(s.get().appearance).toEqual(s.defaults().appearance);
    expect(s.get().panes.ui.on).toBe(pulled.panes.ui.on);
    const mem = new SettingsStore({ factory: null, storage: null, win: null });
    expect(await mem.reload()).toBe('none');
  });

  it('notes `settings` after each flush that committed', async () => {
    const { onStored } = await import('../../src/core/store-events');
    const kinds: string[] = [];
    const off = onStored((k) => kinds.push(k));
    const s = make({ factory: new IDBFactory() });
    await s.load();
    s.update({ appearance: { size: 18 } });
    await s.flush();
    off();
    expect(kinds).toEqual(['settings']);
  });
});

describe('the Spells groups\' one-time switch keyed by its mark (ADR 0166 addendum 30, settings version 9)', () => {
  type Rec = ReturnType<typeof defaultSettings>;
  /** A stored record of `version` without the mark, every group on, Character as given. */
  const stored = (version: number, characterOn: boolean): Rec => {
    const s = JSON.parse(JSON.stringify(legacySettings())) as Rec;
    s.version = version;
    s.panes.character.on = characterOn;
    for (const g of Object.values(s.timers.groups)) g.enabled = true;
    delete (s.timers as { stonesOff?: boolean }).stonesOff;
    return s;
  };
  const three = (s: { timers: { groups: Record<string, { enabled: boolean }> } }) => ['herb', 'buff', 'debuff'].map((g) => s.timers.groups[g]!.enabled);
  async function putMain(factory: IDBFactory, value: unknown): Promise<void> {
    const db = await openWebcockpitDb(factory);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('settings', 'readwrite');
      tx.objectStore('settings').put(value, 'main');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }

  it('a v8 record that never had the switch (Character off then, or a page that skipped it) gets it with Character on', () => {
    const s = migrateSettings(stored(8, true));
    expect(three(s)).toEqual([false, false, false]);
    expect(s.timers.stonesOff).toBe(true);
    expect(s.timers.groups.spell.enabled).toBe(true);
    // Character off: as stored, not marked.
    const off = migrateSettings(stored(8, false));
    expect(three(off)).toEqual([true, true, true]);
    expect(off.timers.stonesOff).toBe(false);
  });

  it('a marked record keeps what it stores, at any version; a v9 record without the mark counts as marked', () => {
    const r = stored(8, true);
    r.timers.stonesOff = true;
    expect(three(migrateSettings(r))).toEqual([true, true, true]);
    expect(three(migrateSettings(stored(SETTINGS_VERSION, true)))).toEqual([true, true, true]);
  });

  it('Character turned on later: the three go off at that change, once; a group turned on again stays on', () => {
    const store = new SettingsStore({ factory: null, storage: null, win: null });
    store.update(() => migrateSettings(stored(7, false)));
    expect(three(store.get())).toEqual([true, true, true]);
    store.update({ panes: { character: { on: true } } });
    expect(three(store.get())).toEqual([false, false, false]);
    store.update({ timers: { groups: { buff: { enabled: true } } } });
    store.update({ panes: { character: { on: false } } });
    store.update({ panes: { character: { on: true } } });
    expect(three(store.get())).toEqual([false, true, false]);
    expect(three(migrateSettings(JSON.parse(JSON.stringify(store.get()))))).toEqual([false, true, false]);
  });

  it('through IndexedDB: a stored v7 and a v8 without the mark load off; a pulled v7 (the sync) reloads off; the turn-on survives', async () => {
    for (const version of [7, 8]) {
      const factory = new IDBFactory();
      await putMain(factory, stored(version, true));
      const s = make({ factory });
      await s.load();
      expect(three(s.get())).toEqual([false, false, false]);
      s.update({ timers: { groups: { herb: { enabled: true } } } });
      await s.flush();
      await s.dispose();
      const again = make({ factory });
      await again.load();
      expect(three(again.get())).toEqual([true, false, false]);
      expect(again.get().version).toBe(SETTINGS_VERSION);
      // The sync writes the account's older record (another browser on the old client) and reloads.
      await putMain(factory, stored(7, true));
      expect(await again.reload()).toBe('applied');
      expect(three(again.get())).toEqual([false, false, false]);
      await again.dispose();
    }
  });

  it('a recording keeps its groups and is marked, so the player\'s later changes do not switch them', () => {
    const rec = migrateSettings(stored(8, true), { recorded: true });
    expect(three(rec)).toEqual([true, true, true]);
    expect(rec.timers.stonesOff).toBe(true);
    const store = new SettingsStore({ factory: null, storage: null, win: null });
    store.update(() => JSON.parse(JSON.stringify(rec)) as Rec);
    store.update({ appearance: { size: 16 } });
    expect(three(store.get())).toEqual([true, true, true]);
  });

  it('new settings carry the mark', () => {
    expect(defaultSettings().timers.stonesOff).toBe(true);
    expect(migrateSettings(defaultSettings()).timers.stonesOff).toBe(true);
  });
});

describe('the caret does not blink by default (ADR 0191, settings version 13)', () => {
  async function putMain(factory: IDBFactory, value: unknown): Promise<void> {
    const db = await openWebcockpitDb(factory);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('settings', 'readwrite');
      tx.objectStore('settings').put(value, 'main');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }
  async function getMain(factory: IDBFactory): Promise<{ version: number; appearance: { cursorBlink: boolean } }> {
    const db = await openWebcockpitDb(factory);
    const v = await new Promise<unknown>((resolve, reject) => {
      const r = db.transaction('settings', 'readonly').objectStore('settings').get('main');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    db.close();
    return v as { version: number; appearance: { cursorBlink: boolean } };
  }
  /** A whole stored record of `version` with the blink `on`. */
  const stored = (version: number, on: boolean, phone = false) => {
    const s = JSON.parse(JSON.stringify(phone ? phoneDefaultSettings() : defaultSettings())) as ReturnType<typeof defaultSettings>;
    s.version = version;
    s.appearance.cursorBlink = on;
    return s;
  };

  it('a new user has it off, on a computer and on a phone; the caret’s style is untouched', () => {
    expect(SETTINGS_VERSION).toBeGreaterThanOrEqual(13);
    expect(DEFAULT_SETTINGS.appearance.cursorBlink).toBe(false);
    expect(defaultSettings().appearance.cursorBlink).toBe(false);
    expect(phoneDefaultSettings().appearance.cursorBlink).toBe(false);
    expect(defaultSettings().appearance.cursorStyle).toBe('beam');
    expect(migrateSettings(undefined).appearance.cursorBlink).toBe(false);
    expect(migrateSettings({}, { phone: true }).appearance.cursorBlink).toBe(false);
  });

  it('settings stored before version 13 load with it off, whatever they say; from 13 on it is a choice', () => {
    for (const v of [0, 1, 6, 11, 12]) {
      expect(migrateSettings(stored(v, true)).appearance.cursorBlink).toBe(false);
      expect(migrateSettings(stored(v, true, true), { phone: true }).appearance.cursorBlink).toBe(false);
      expect(migrateSettings(stored(v, false)).appearance.cursorBlink).toBe(false);
    }
    // No version at all (very old, or garbage with an appearance).
    expect(migrateSettings({ appearance: { cursorBlink: true } }).appearance.cursorBlink).toBe(false);
    for (const v of [13, SETTINGS_VERSION, SETTINGS_VERSION + 1]) {
      expect(migrateSettings(stored(v, true)).appearance.cursorBlink).toBe(true);
      expect(migrateSettings(stored(v, false)).appearance.cursorBlink).toBe(false);
    }
    // Nothing else of the stored look moves.
    const old = stored(12, true);
    old.appearance.cursorStyle = 'block';
    old.appearance.size = 21;
    expect(migrateSettings(old).appearance).toEqual({ ...old.appearance, cursorBlink: false });
    // Once: the migrated settings carry the new version, so turning it on afterwards holds.
    const moved = migrateSettings(stored(12, true));
    expect(moved.version).toBe(SETTINGS_VERSION);
    const on = migrateSettings({ ...JSON.parse(JSON.stringify(moved)), appearance: { ...moved.appearance, cursorBlink: true } });
    expect(on.appearance.cursorBlink).toBe(true);
    expect(migrateSettings(JSON.parse(JSON.stringify(on))).appearance.cursorBlink).toBe(true);
  });

  it('what is not a stored setting is left alone: the mirror, a VIEW, a replay payload', () => {
    expect(migrateAppearance({ cursorBlink: true }).cursorBlink).toBe(true);
    expect(migrateAppearance({ cursorBlink: true }, 12).cursorBlink).toBe(false);
    expect(migrateSettings(stored(12, true), { recorded: true }).appearance.cursorBlink).toBe(true);
    expect(migrateSettings({ appearance: { cursorBlink: true } }, { recorded: true }).appearance.cursorBlink).toBe(true);
  });

  it('SettingsStore: a stored version-12 blink loads off (the mirror follows); turned on afterwards it is saved and kept', async () => {
    for (const phone of [false, true]) {
      const factory = new IDBFactory();
      const old = stored(12, true, phone);
      await putMain(factory, old);
      const storage = new MemStorage();
      storage.setItem(MIRROR_KEY, JSON.stringify(old.appearance));
      const a = new SettingsStore({ factory, storage, win: null, debounceMs: 0, phone });
      // Before the load: the mirror's look (no version there), blinking for one paint.
      expect(a.get().appearance.cursorBlink).toBe(true);
      await a.load();
      expect(a.get().appearance.cursorBlink).toBe(false);
      expect(a.get().version).toBe(SETTINGS_VERSION);
      expect((JSON.parse(storage.getItem(MIRROR_KEY)!) as { cursorBlink: boolean }).cursorBlink).toBe(false);
      await a.dispose();
      // Nothing changed, nothing written: the record still says 12 and on, and the next load moves it the same way.
      expect(await getMain(factory)).toMatchObject({ version: 12, appearance: { cursorBlink: true } });
      const b = new SettingsStore({ factory, storage, win: null, debounceMs: 0, phone });
      expect(b.get().appearance.cursorBlink).toBe(false);
      await b.load();
      expect(b.get().appearance.cursorBlink).toBe(false);
      // Any other change saves the record at the new version, with the blink off.
      b.update({ appearance: { size: 19 } });
      await b.flush();
      expect(await getMain(factory)).toMatchObject({ version: SETTINGS_VERSION, appearance: { cursorBlink: false } });
      // The user turns it on: stored with the new version, and kept from then on.
      b.update({ appearance: { cursorBlink: true } });
      await b.dispose();
      expect(await getMain(factory)).toMatchObject({ version: SETTINGS_VERSION, appearance: { cursorBlink: true } });
      for (let i = 0; i < 2; i++) {
        const c = new SettingsStore({ factory, storage, win: null, debounceMs: 0, phone });
        await c.load();
        expect(c.get().appearance.cursorBlink).toBe(true);
        c.update({ appearance: { size: 20 + i } });
        await c.dispose();
      }
    }
  });

  it('a change made before the load finished does not bring the old blink back', async () => {
    const factory = new IDBFactory();
    await putMain(factory, stored(12, true));
    const storage = new MemStorage();
    storage.setItem(MIRROR_KEY, JSON.stringify(stored(12, true).appearance));
    const s = new SettingsStore({ factory, storage, win: null, debounceMs: 0 });
    s.update({ appearance: { size: 19 } });
    await s.load();
    expect(s.get().appearance).toMatchObject({ size: 19, cursorBlink: false });
    await s.dispose();
    expect(await getMain(factory)).toMatchObject({ version: SETTINGS_VERSION, appearance: { cursorBlink: false } });
  });

  it('with an account (ADR 0152): a pulled older record reloads off, a pulled choice of on (version 13) reloads on', async () => {
    const factory = new IDBFactory();
    await putMain(factory, stored(12, true));
    const s = new SettingsStore({ factory, storage: new MemStorage(), win: null, debounceMs: 0 });
    await s.load();
    expect(s.get().appearance.cursorBlink).toBe(false);
    // Another browser on the old client pushed its record (blink on, as every old record): pulled, it stays off here.
    const other = stored(12, true);
    other.appearance.size = 22;
    await putMain(factory, other);
    expect(await s.reload()).toBe('applied');
    expect(s.get().appearance).toMatchObject({ size: 22, cursorBlink: false });
    // A browser on this client where the player turned it on: the choice follows the account.
    await putMain(factory, stored(SETTINGS_VERSION, true));
    expect(await s.reload()).toBe('applied');
    expect(s.get().appearance.cursorBlink).toBe(true);
    // And an old client's record over it turns it off again (last writer; an old record cannot say "chosen").
    await putMain(factory, stored(12, true));
    expect(await s.reload()).toBe('applied');
    expect(s.get().appearance.cursorBlink).toBe(false);
    // A login's seed that gave way to the account's record (`force`) is migrated the same way.
    expect(await s.reload({ force: true, record: other })).toBe('applied');
    expect(s.get().appearance).toMatchObject({ size: 22, cursorBlink: false });
    await s.dispose();
  });
});

describe('the weather\'s three switches (stage 109, ADR 0217)', () => {
  type W = Record<string, unknown>;
  /** `migrateWeather` as 0.35's, frozen: what an older web client or app 0.1 makes of a record, and writes. */
  const old035 = (raw: unknown): W => {
    const x = (raw ?? {}) as W;
    const b = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d);
    const out: W = { enabled: b(x.enabled, true), sky: true, daySky: b(x.daySky, true), precipitation: true, lightning: true, fog: true, darkness: true, body: true, balloons: b(x.balloons, false) };
    for (const k of ['sky', 'precipitation', 'lightning', 'fog', 'darkness', 'body']) out[k] = b(x[k], true);
    return out;
  };
  const pick = (w: object): [boolean, boolean, boolean] => {
    const x = w as { enabled: boolean; body: boolean; balloons: boolean };
    return [x.enabled, x.body, x.balloons];
  };
  /** What a player of the older client saw of the three. */
  const saw = (w: object): [boolean, boolean, boolean] => {
    const [e, b, a] = pick(w);
    return [e, e && b, e && a];
  };
  const ALL = Array.from({ length: 8 }, (_, i) => ({ enabled: !!(i & 4), body: !!(i & 2), balloons: !!(i & 1) }));
  const read = (weather: unknown, o = {}) => migrateSettings({ ...defaultSettings(), weather }, o).weather;

  it('an older record becomes what the player saw, whatever the finer rows say', () => {
    for (const r of ALL) for (const fog of [true, false]) {
      const raw = { ...old035({ ...r, fog }) };
      const w = read(raw);
      expect(pick(w), JSON.stringify(r)).toEqual(saw(raw));
      expect(w).toEqual({ ...raw, body: w.body, balloons: w.balloons, apart: true });
    }
  });

  it('a marked record stands as it is, all eight; only `true` is the mark', () => {
    for (const r of ALL) {
      const raw = { ...old035(r), apart: true };
      expect(read(raw)).toEqual(raw);
      for (const apart of [undefined, false, 1, 'true']) expect(pick(read({ ...raw, apart }))).toEqual(saw(raw));
    }
  });

  it('twice through an older client: the same with the weather on; with it off the two are off, and stay so', () => {
    for (const r of ALL) {
      let w: object = { ...old035(r), apart: true };
      // the older client shows it as it always did
      expect(saw(old035(w))).toEqual(saw(r));
      for (let i = 0; i < 2; i++) w = read(old035(w));
      expect(pick(w), JSON.stringify(r)).toEqual(saw(r));
      expect(w).toMatchObject({ apart: true });
    }
  });

  it('nothing stored: a computer has the weather and the character effects, a phone neither', () => {
    expect(pick(read(undefined))).toEqual([true, true, false]);
    expect(pick(read(undefined, { phone: true }))).toEqual([false, false, false]);
    expect(pick(phoneDefaultSettings().weather)).toEqual([false, false, false]);
  });

  it('the desktop app\'s store (`weatherApart` false) neither folds the two nor sets the mark, and keeps one that is there', async () => {
    for (const r of ALL) {
      const raw = old035(r);
      expect(read(raw, { weatherApart: false })).toEqual(raw);
      expect(read({ ...raw, apart: true }, { weatherApart: false })).toEqual({ ...raw, apart: true });
    }
    const s = new SettingsStore({ factory: null, storage: null, win: null, weatherApart: false });
    expect('apart' in s.get().weather).toBe(false);
    s.update({ weather: { enabled: false, balloons: true } });
    expect(s.get().weather).toMatchObject({ enabled: false, body: true, balloons: true });
    s.reset();
    expect('apart' in s.get().weather).toBe(false);
  });
});
