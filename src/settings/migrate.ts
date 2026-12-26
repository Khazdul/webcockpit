// Loading stored settings safely (Inv §3.1 lesson: one default object
// fills missing keys on upgrade). `migrateSettings` accepts anything —
// an old version, a partial object, garbage — and always returns a
// complete, valid `Settings`: missing or invalid values take the
// default, numbers are clamped, enums checked, colours normalised, and a
// damaged layout is repaired so every pane appears exactly once. Script
// panes (ADR 0053) keep their well-formed entries in `panes` and the
// layout, so they return where they were when their script runs again. Keys
// that are no longer part of `Settings` (e.g. `corners`, removed after the
// stage 2 feedback) are dropped silently. Panes of retired bundled scripts
// (`RETIRED_PANES`) are dropped once, from settings stored before the
// version that retired them.

import {
  DEFAULT_PANE_DESIRED,
  DOCK_IDS,
  type DockId,
  type DockItem,
  type DockPart,
  type DockState,
  type DockPane,
  type LayoutModel,
  PANE_COLORS,
  PANE_IDS,
  type PaneId,
  type ScriptPaneId,
  appendToDock,
  builtinLayout,
  defaultDockSize,
  defaultMapFloat,
  defaultStatsFloat,
  defaultPaneRows,
  isPaneId,
  isScriptPaneId,
  normalizeDock,
} from '../layout/types';
import { defaultFloatSize } from '../layout/allocate';
import { MAP_BG_TRANSPARENT, isNamedMapBg } from '../map/backgrounds';
import { TILESET_IDS } from '../map/tilesets';
import { normalizeHex } from '../theme/color';
import { DEFAULT_INPUT_COLOR, INPUT_COLOR_IDS, LEGACY_INPUT_COLOR } from '../theme/presets';
import {
  type AppearanceSettings,
  COMM_FILTERS_MAX,
  COMM_PUBLIC_DEFAULT_OFF,
  COMM_CHAT_WINDOWS,
  COMM_FILTER_KEY_MAX,
  COMM_LIST_WIDTH_MAX,
  COMM_LIST_WIDTH_MIN,
  type CommSettings,
  CURSOR_STYLES,
  DEFAULT_DOCK_LOOK,
  DOCK_BACKGROUNDS,
  DOCK_THEMES,
  type DockLook,
  CHARACTER_HEIGHTS,
  SPELL_STONES_MODES,
  type SpellStonesMode,
  CHARACTER_POLL_EVERY,
  type CharacterPollEvery,
  type CharacterHeight,
  type CharacterSettings,
  type ColorSetting,
  GROUP_AWAY_MODES,
  GROUP_NPC_MODES,
  type GroupSettings,
  FONT_IDS,
  FONT_SIZE_MAX,
  FONT_SIZE_MIN,
  type InputSettings,
  LAYOUT_NAME_MAX,
  type LayoutSnapshot,
  MAP_HOVER_MODES,
  MAP_HOVER_SIZES,
  type MapperSettings,
  PHONE_COMM_ROWS_MAX,
  PHONE_COMM_ROWS_MIN,
  PHONE_HOTKEY_COMMAND_MAX,
  PHONE_DEFAULTS_MARK,
  PHONE_HOTKEY_COUNT,
  PHONE_HOTKEY_LABEL_MAX,
  PHONE_HOTKEY_SPECIALS,
  PHONE_KEYBOARD_LAYOUTS,
  PHONE_LENS_LEVELS,
  PHONE_STRIP_PANES,
  PHONE_UNREAD_MODES,
  type PhoneHotkey,
  type PhoneLensLevel,
  type PhoneLensWant,
  PHONE_LENS_SIZE_MAX,
  PHONE_LENS_SIZE_MIN,
  type PhoneSettings,
  type PhoneStripEntry,
  type PhoneStripPane,
  defaultPhoneSettings,
  PADDING_MAX,
  PADDING_MIN,
  PADDING_STEP,
  type OutputSettings,
  type PaneSettings,
  type PaneSettingsMap,
  SCRIPT_PANE_DEFAULTS,
  SAVED_LAYOUTS_MAX,
  type SavedLayout,
  SCROLLBACK_CHOICES,
  SETTINGS_VERSION,
  TIMER_GROUPS_ON_CARD,
  SPLIT_SHARE_MAX,
  SPLIT_SHARE_MIN,
  SPOTLIGHT_PERIODS,
  type Settings,
  type SpotlightSettings,
  TIMER_COLOR_HEX,
  TIMER_COLOR_ORDER,
  TIMER_COLS_MAX,
  TIMER_COLS_MIN,
  TIMER_GROUP_LAYOUTS,
  TIMER_LAYOUTS,
  TIMER_LEGACY_DEFAULT_COLOR,
  TIMER_SIGNALS,
  TIMER_STYLES,
  TIMER_WARN_CHOICES,
  type TimerColor,
  type TimerCols,
  type TimersSettings,
  WEATHER_CATEGORIES,
  type WeatherSettings,
  WINDOW_IDS,
  type WindowRect,
  type WindowSettings,
  defaultSettings,
  defaultGroupSettings,
  defaultTimersSettings,
  LEGACY_APPEARANCE,
  LEGACY_MAPPER,
} from './types';
import { TIMER_GROUPS, type TimerGroup } from '../timers/entry';

/** Largest dock size / desired value kept, in cells (a sanity bound only). */
export const MAX_CELLS = 1000;
/** Most script pane entries kept in `panes` and in the layout (a sanity bound only). */
export const MAX_SCRIPT_PANES = 200;

/**
 * Panes of bundled scripts that were removed, with the settings version
 * that removed them: settings stored before that version drop the pane
 * from `panes` and from the layout (docks and floats), so no slot is
 * left behind. Settings of that version or newer keep it, so a user
 * script that later takes the name and the pane id is never touched.
 */
export const RETIRED_PANES: readonly { id: ScriptPaneId; version: number }[] = [
  // The pane bar (ADR 0065), replaced by the menu bar's Panes popup (ADR 0111).
  { id: 'panebar/bar', version: 3 },
];

/** The retired panes settings stored at `fromVersion` still hold. */
function retiredPanes(fromVersion: number): ReadonlySet<PaneId> {
  return new Set(RETIRED_PANES.filter((r) => fromVersion < r.version).map((r) => r.id));
}

const NONE: ReadonlySet<PaneId> = new Set();

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

function oneOf<T>(v: unknown, allowed: readonly T[], dflt: T): T {
  return allowed.includes(v as T) ? (v as T) : dflt;
}

function int(v: unknown, lo: number, hi: number, dflt: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return dflt;
  return Math.min(hi, Math.max(lo, Math.round(v)));
}

function bool(v: unknown, dflt: boolean): boolean {
  return typeof v === 'boolean' ? v : dflt;
}

function hex(v: unknown, dflt: string): string {
  return normalizeHex(v) ?? dflt;
}

/** The pre-ADR 0078 appearance defaults (src/settings/types.ts). */
export { LEGACY_APPEARANCE };

/** The settings version whose stored Steel input colour is a choice, not the old default (ADR 0035). */
const INPUT_COLOR_SWITCH_VERSION = 6;

/** The settings version whose stored caret blink is a choice, not the old default (ADR 0191). */
const CURSOR_BLINK_OFF_VERSION = 13;

/**
 * A complete, valid appearance from anything (see `LEGACY_APPEARANCE`).
 *
 * `fromVersion` is the version of the stored settings the appearance came
 * with. Before version 6 the input colour's default was Steel and it was
 * stored with every appearance, so a stored Steel moves to today's default
 * (Amber) once (ADR 0035, addendum "the one-time switch"). Before version
 * 13 the caret's blink was on by default and stored with every appearance,
 * so it is turned off once, whatever is stored (ADR 0191); turned on at
 * version 13 or newer it is a choice and stays. Without a version (the
 * localStorage mirror, a recording's VIEW) nothing is switched.
 */
export function migrateAppearance(raw: unknown, fromVersion = SETTINGS_VERSION): AppearanceSettings {
  const d = isObj(raw) ? { ...defaultSettings().appearance, ...LEGACY_APPEARANCE } : defaultSettings().appearance;
  const a = isObj(raw) ? raw : {};
  const ansiRaw = Array.isArray(a.ansi) ? a.ansi : [];
  let padding = int(a.padding, PADDING_MIN, PADDING_MAX, d.padding);
  padding -= padding % PADDING_STEP;
  return {
    font: oneOf(a.font, FONT_IDS, d.font),
    size: int(a.size, FONT_SIZE_MIN, FONT_SIZE_MAX, d.size),
    padding,
    fg: hex(a.fg, d.fg),
    bg: hex(a.bg, d.bg),
    ansi: d.ansi.map((c, i) => hex(ansiRaw[i], c)),
    cursorStyle: oneOf(a.cursorStyle, CURSOR_STYLES, d.cursorStyle),
    cursorBlink: fromVersion < CURSOR_BLINK_OFF_VERSION ? false : bool(a.cursorBlink, d.cursorBlink),
    inputColor:
      fromVersion < INPUT_COLOR_SWITCH_VERSION && a.inputColor === LEGACY_INPUT_COLOR ? DEFAULT_INPUT_COLOR : oneOf(a.inputColor, INPUT_COLOR_IDS, d.inputColor),
    boldBright: bool(a.boldBright, d.boldBright),
  };
}

function paneEntry(raw: unknown, d: Readonly<PaneSettings>): PaneSettings {
  const x = isObj(raw) ? raw : {};
  return {
    on: bool(x.on, d.on),
    color: oneOf(x.color, PANE_COLORS, d.color),
    border: bool(x.border, d.border),
    // Before ADR 0095 every pane was glass.
    glass: bool(x.glass, d.glass),
  };
}

/**
 * Every built-in pane, then the script panes with a well-formed id (at
 * most MAX_SCRIPT_PANES). Stored toggles never take the new-user script
 * pane entries of `defaultSettings()` (ADR 0078), and a stored map whose
 * UI entry is damaged keeps the UI frame on (the default before ADR 0078),
 * and one whose Spells entry is damaged keeps Spells on (before ADR 0183).
 * A missing map (a new user, garbage) is the defaults. Ids in `drop`
 * (retired panes) are left out.
 */
function migratePanes(raw: unknown, drop: ReadonlySet<PaneId> = NONE): PaneSettingsMap {
  if (!isObj(raw)) return defaultSettings().panes;
  const d = defaultSettings().panes;
  // A damaged entry in a stored map takes the defaults before ADR 0078/0092.
  d.ui = { ...d.ui, on: true, border: true };
  d.character = { ...d.character, on: true };
  // Spells was on for everyone before ADR 0183.
  d.timers = { ...d.timers, on: true };
  d.map = { ...d.map, border: true, glass: true };
  const p = raw;
  const out = {} as PaneSettingsMap;
  for (const id of PANE_IDS) out[id] = paneEntry(p[id], d[id]);
  let n = 0;
  for (const [id, x] of Object.entries(p)) {
    if (!isScriptPaneId(id) || !isObj(x) || drop.has(id)) continue;
    if (++n > MAX_SCRIPT_PANES) break;
    out[id] = paneEntry(x, SCRIPT_PANE_DEFAULTS);
  }
  return out;
}

/**
 * A dock of the lanes model (ADR 0064, ADR 0067) as tracks (ADR 0179 "Old
 * data"): `lanes` from the screen edge inward (none of them empty), the
 * spanning panes before (`head`) and after (`tail`) them.
 */
export function legacyDock(
  dock: DockId,
  head: DockPane[],
  lanes: { size: number; panes: DockPane[] }[],
  tail: DockPane[],
): DockState {
  if (lanes.length >= 2 && head.length + tail.length === 0) {
    return { tracks: lanes.map((l) => ({ size: l.size, items: [...l.panes] })) };
  }
  if (lanes.length >= 2) {
    const size = Math.min(MAX_CELLS, lanes.reduce((n, l) => n + l.size, 0));
    return { tracks: [{ size, items: [...head, { parts: lanes.map((l) => ({ weight: l.size, panes: l.panes })) }, ...tail] }] };
  }
  // One lane, or spans alone: one track (that model folded the spans into lane 0).
  const items = [...head, ...(lanes[0]?.panes ?? []), ...tail];
  return { tracks: items.length > 0 ? [{ size: lanes[0]?.size ?? defaultDockSize(dock), items }] : [] };
}

/**
 * A valid layout from anything: known dock ids only, sizes and weights
 * clamped, each pane id at most once (docks first, each dock in stack
 * order, then `floating`; first occurrence wins), every dock normalised
 * (ADR 0179: no empty part, no split of one part, no empty track), and any
 * built-in pane missing from every dock and from `floating` appended to
 * track 0 of the right dock (made at its default size if the dock is
 * empty) with its default height (the map instead floats at its default
 * spot, `defaultMapFloat`, and Statistics at its own, `defaultStatsFloat`).
 * A dock missing from an older layout (the top dock) comes back empty.
 *
 * Older shapes are converted by their shape, whatever version the record
 * says, so the same function reads a settings record, a preset's or the
 * undo slot's layout, a VIEW record of a run log, a shared replay and a
 * share link (ADR 0179 "Old data"; `legacyDock`):
 *
 * - a dock of the shape before ADR 0064 (`{ size, panes }`) is one track;
 * - a dock of lanes (ADR 0064, ADR 0067: `{ lanes, head, tail }`) with one
 *   lane is one track of its panes (spans folded in, as that model did);
 *   with spans it is one track as wide as the lanes together, holding the
 *   head panes, a split with a part per lane (its weight the lane's size)
 *   and the tail panes; with several lanes and no span one track per lane.
 *
 * Script panes with a well-formed id keep their place (at most
 * MAX_SCRIPT_PANES); a missing one is placed again when its script creates
 * it (ADR 0053). Ids in `drop` (retired panes) are left out, and a float
 * `below` one of them loses its anchor.
 */
export function migrateLayout(raw: unknown, drop: ReadonlySet<PaneId> = NONE): LayoutModel {
  const d = defaultSettings().layout;
  const docksRaw = isObj(raw) && isObj(raw.docks) ? raw.docks : null;
  if (!docksRaw) return d;
  const seen = new Set<PaneId>();
  let scripts = 0;
  /** True when `id` is a pane id not seen yet (and within the script pane bound). */
  const take = (id: unknown): id is PaneId => {
    if (!isPaneId(id) || seen.has(id) || drop.has(id)) return false;
    if (isScriptPaneId(id) && ++scripts > MAX_SCRIPT_PANES) return false;
    seen.add(id);
    return true;
  };
  const pane = (p: unknown): DockPane | null => {
    if (!isObj(p)) return null;
    const id = p.id;
    if (!take(id)) return null;
    return { id, desired: int(p.desired, 1, MAX_CELLS, defaultPaneRows(id)) };
  };
  const list = (raw: unknown): DockPane[] => {
    const panes: DockPane[] = [];
    for (const p of Array.isArray(raw) ? raw : []) {
      const e = pane(p);
      if (e) panes.push(e);
    }
    return panes;
  };
  const out = { docks: {}, floating: [] } as unknown as LayoutModel;
  for (const dock of DOCK_IDS) {
    const x = isObj(docksRaw[dock]) ? (docksRaw[dock] as Obj) : {};
    const size = (v: unknown): number => int(v, 1, MAX_CELLS, defaultDockSize(dock));
    let state: DockState;
    if (Array.isArray(x.tracks)) {
      state = { tracks: [] };
      for (const t of x.tracks) {
        if (!isObj(t)) continue;
        const items: DockItem[] = [];
        for (const i of Array.isArray(t.items) ? t.items : []) {
          if (isObj(i) && Array.isArray(i.parts)) {
            const parts: DockPart[] = [];
            for (const q of i.parts) {
              if (!isObj(q)) continue;
              const panes = list(q.panes);
              if (panes.length > 0) parts.push({ weight: int(q.weight, 1, MAX_CELLS, 1), panes });
            }
            items.push({ parts });
            continue;
          }
          const e = pane(i);
          if (e) items.push(e);
        }
        state.tracks.push({ size: size(t.size), items });
      }
    } else {
      // Before ADR 0064 a dock was one strip `{ size, panes }`: one lane.
      const lanesRaw: unknown[] = Array.isArray(x.lanes) ? x.lanes : [{ size: x.size, panes: x.panes }];
      // Spanning panes (ADR 0067): the head wins over the lanes, the lanes over the tail.
      const head = list(x.head);
      const lanes: { size: number; panes: DockPane[] }[] = [];
      for (const l of lanesRaw) {
        if (!isObj(l)) continue;
        const panes = list(l.panes);
        if (panes.length > 0) lanes.push({ size: size(l.size), panes });
      }
      state = legacyDock(dock, head, lanes, list(x.tail));
    }
    normalizeDock(state);
    out.docks[dock] = state;
  }
  for (const f of isObj(raw) && Array.isArray(raw.floating) ? raw.floating : []) {
    if (!isObj(f)) continue;
    const id = f.id;
    if (!take(id)) continue;
    const size = defaultFloatSize(id);
    out.floating.push({
      id,
      x: int(f.x, 0, MAX_CELLS, 0),
      y: int(f.y, 0, MAX_CELLS, 0),
      w: int(f.w, 1, MAX_CELLS, size.w),
      h: int(f.h, 1, MAX_CELLS, size.h),
      ...(f.auto === true ? { auto: true } : {}),
      ...(f.auto === true && isPaneId(f.below) && f.below !== id && !drop.has(f.below) ? { below: f.below } : {}),
    });
  }
  // The map floats at its default spot (ADR 0020); a missing side pane
  // joins the right dock. The map goes first (backmost), under panes the
  // user already floats.
  if (!seen.has('map')) out.floating.unshift(defaultMapFloat());
  // Statistics (ADR 0109): its auto float, in front, near the game pane's top right corner (ADR 0183).
  if (!seen.has('statistics')) out.floating.push(defaultStatsFloat());
  for (const id of PANE_IDS) {
    if (!seen.has(id) && id !== 'map' && id !== 'statistics') appendToDock(out.docks, 'right', { id, desired: DEFAULT_PANE_DESIRED[id] });
  }
  return out;
}

/** A colour setting from anything (ADR 0122): `auto`, or a hex normalised; else `auto`. */
export function colorSetting(v: unknown): ColorSetting {
  if (v === 'auto') return 'auto';
  return normalizeHex(v) ?? 'auto';
}

/** Group pane options from anything (ADR 0122 fields are additive). */
export function migrateGroup(raw: unknown): GroupSettings {
  const d = defaultGroupSettings();
  const g = isObj(raw) ? raw : {};
  const c = isObj(g.colors) ? g.colors : {};
  return {
    showPlayers: bool(g.showPlayers, d.showPlayers),
    npcMode: oneOf(g.npcMode, GROUP_NPC_MODES, d.npcMode),
    away: oneOf(g.away, GROUP_AWAY_MODES, d.away),
    fight: bool(g.fight, d.fight),
    colors: { hp: colorSetting(c.hp), mana: colorSetting(c.mana), mp: colorSetting(c.mp) },
    tokens: bool(g.tokens, d.tokens),
  };
}

/** Character pane options from anything (stage 77; additive, so no version). */
export function migrateCharacter(raw: unknown): CharacterSettings {
  const c = isObj(raw) ? raw : {};
  const d = defaultSettings().character;
  const height = CHARACTER_HEIGHTS.includes(c.height as CharacterHeight) ? (c.height as CharacterHeight) : d.height;
  const pollEvery = CHARACTER_POLL_EVERY.includes(c.pollEvery as CharacterPollEvery) ? (c.pollEvery as CharacterPollEvery) : d.pollEvery;
  const on = isObj(c.pollOn) ? c.pollOn : {};
  const pollOn = {
    mood: bool(on.mood, d.pollOn.mood),
    position: bool(on.position, d.pollOn.position),
    equipment: bool(on.equipment, d.pollOn.equipment),
    affects: bool(on.affects, d.pollOn.affects),
    herblore: bool(on.herblore, d.pollOn.herblore),
  };
  const so = isObj(c.stones) ? c.stones : {};
  const stones = {
    buffs: bool(so.buffs, d.stones.buffs),
    debuffs: bool(so.debuffs, d.stones.debuffs),
    herblores: bool(so.herblores, d.stones.herblores),
    flags: bool(so.flags, d.stones.flags),
    sanctuary: bool(so.sanctuary, d.stones.sanctuary),
    // Stage 86, additive (no version): missing or invalid reads `auto`.
    spells: SPELL_STONES_MODES.includes(so.spells as SpellStonesMode) ? (so.spells as SpellStonesMode) : d.stones.spells,
  };
  return { fetchInfo: bool(c.fetchInfo, d.fetchInfo), height, pollEvery, pollOn, stones, shareLook: bool(c.shareLook, d.shareLook) };
}

/**
 * Comm pane options from anything. Filters keep only disabled channels
 * (`false`) with a sane name; at most `COMM_FILTERS_MAX` of them; stored
 * filters are kept as they are (settings without filters, a new user's,
 * get the defaults). The column width is clamped; anything else is the
 * automatic width. A stored `showHeader` (the pane before ADR 0134) is
 * dropped.
 */
/** The settings version that turned questions and socials on in Public (ADR 0134, 2026-11-17). */
const COMM_PUBLIC_ON_VERSION = 7;
const COMM_PUBLIC_TURNED_ON: readonly string[] = ['questions', 'socials'];

export function migrateComm(raw: unknown, fromVersion = SETTINGS_VERSION): CommSettings {
  const d = defaultSettings().comm;
  const c = isObj(raw) ? raw : {};
  const filters: Record<string, boolean> = isObj(c.filters) ? {} : { ...d.filters };
  if (isObj(c.filters)) {
    let n = 0;
    for (const [k, v] of Object.entries(c.filters)) {
      if (v !== false || k === '' || k === '__proto__' || k.length > COMM_FILTER_KEY_MAX) continue;
      if (++n > COMM_FILTERS_MAX) break;
      filters[k] = false;
    }
  }
  // Settings from before the conversation view (v5): the chat channels go
  // off in Public once (ADR 0134, owner's first test).
  if (isObj(c.filters) && fromVersion < 5) for (const ch of COMM_PUBLIC_DEFAULT_OFF) filters[ch] = false;
  // Settings from before v7: questions and socials were off in Public by
  // default; they go on once (ADR 0134, addendum of 2026-11-17).
  if (fromVersion < COMM_PUBLIC_ON_VERSION) for (const ch of COMM_PUBLIC_TURNED_ON) delete filters[ch];
  const w = c.listWidth;
  const listWidth =
    typeof w === 'number' && Number.isFinite(w) ? Math.round(Math.min(COMM_LIST_WIDTH_MAX, Math.max(COMM_LIST_WIDTH_MIN, w))) : null;
  return {
    filters,
    npcs: bool(c.npcs, d.npcs),
    chatWindow: oneOf(c.chatWindow, COMM_CHAT_WINDOWS, d.chatWindow),
    folded: bool(c.folded, d.folded),
    listWidth,
  };
}

/**
 * A timer group's colour from anything (ADR 0122): a swatch name of the
 * old settings becomes `auto` when it was that group's default swatch,
 * else its hex; `auto` and a hex are kept; anything else is `auto`.
 */
function timerColor(group: TimerGroup, v: unknown): ColorSetting {
  if (TIMER_COLOR_ORDER.includes(v as TimerColor)) {
    const name = v as TimerColor;
    return group !== 'sanct' && group !== 'herb' && TIMER_LEGACY_DEFAULT_COLOR[group] === name ? 'auto' : TIMER_COLOR_HEX[name];
  }
  return colorSetting(v);
}

/** Grid columns from anything: `auto`, or a whole number clamped 1–6. */
function timerCols(v: unknown, d: TimerCols): TimerCols {
  if (v === 'auto') return 'auto';
  return typeof v === 'number' && Number.isFinite(v) ? int(v, TIMER_COLS_MIN, TIMER_COLS_MAX, 1) : d;
}

/** The settings version that turned Herblores, Buffs and Debuffs off where Character shows them (ADR 0166 point 172). */
const TIMERS_CARD_OFF_VERSION = 8;
/** The settings version whose records always carry `timers.stonesOff` (ADR 0166 addendum 30). */
const TIMERS_MARK_VERSION = 9;

/**
 * Timers (Spells) options from anything (ADR 0122): every key falls back to
 * its default; the old per-group `cols`, `clock`, `bar` and the global
 * `compact` are dropped; a stored swatch name migrates by value
 * (`timerColor`), so it works from any version and in old VIEW records.
 * Settings from before version 8 (`fromVersion`) read an absent switch of
 * Herblores, Buffs and Debuffs as their old default (on).
 *
 * The one-time switch (ADR 0166 point 172, addendum 30): where `card` (the
 * Character pane shows the three as stones) and the mark `stonesOff` is not
 * set, the three go off and the mark is set. It is keyed by the mark, not by
 * the version, so a record that already says version 8 without having had
 * it (written while Character was off, or by a page that did not run the
 * step) gets it the first time Character is on; after that a group turned
 * on again stays on. Where Character is off nothing changes and the mark
 * stays unset. `recorded` (a recording's look): kept as recorded, marked.
 */
export function migrateTimers(raw: unknown, fromVersion = SETTINGS_VERSION, card = false, recorded = false): TimersSettings {
  const d = defaultTimersSettings();
  const t = isObj(raw) ? raw : {};
  const groups = isObj(t.groups) ? t.groups : {};
  const before = fromVersion < TIMERS_CARD_OFF_VERSION;
  // Absent: not had yet in a record from before version 9 (ADR 0166 addendum 30); a recording is as recorded.
  const had = recorded || bool(t.stonesOff, fromVersion >= TIMERS_MARK_VERSION);
  const switchNow = card && !had;
  for (const id of TIMER_GROUPS) {
    const x = isObj(groups[id]) ? (groups[id] as Obj) : {};
    const dg = d.groups[id];
    const onCard = (TIMER_GROUPS_ON_CARD as readonly TimerGroup[]).includes(id);
    d.groups[id] = {
      enabled: onCard && switchNow ? false : bool(x.enabled, before && onCard ? true : dg.enabled),
      color: timerColor(id, x.color),
      layout: oneOf(x.layout, TIMER_GROUP_LAYOUTS, dg.layout),
    };
  }
  return {
    groups: d.groups,
    style: oneOf(t.style, TIMER_STYLES, d.style),
    layout: oneOf(t.layout, TIMER_LAYOUTS, d.layout),
    cols: timerCols(t.cols, d.cols),
    headers: bool(t.headers, d.headers),
    timeText: bool(t.timeText, d.timeText),
    signal: oneOf(t.signal, TIMER_SIGNALS, d.signal),
    warnAt: oneOf(t.warnAt, TIMER_WARN_CHOICES, d.warnAt),
    soonestFirst: bool(t.soonestFirst, d.soonestFirst),
    stonesOff: had || switchNow,
  };
}

/**
 * Spotlights filters from anything (every kind shown, all characters, all
 * time by default; the character and period fields are additive, ADR 0110).
 */
export function migrateSpotlights(raw: unknown): SpotlightSettings {
  const d = defaultSettings().spotlights;
  const x = isObj(raw) ? raw : {};
  const names = Array.isArray(x.characters) ? x.characters.filter((n): n is string => typeof n === 'string' && n !== '') : [];
  return {
    achievements: bool(x.achievements, d.achievements),
    deaths: bool(x.deaths, d.deaths),
    levelUps: bool(x.levelUps, d.levelUps),
    pvp: bool(x.pvp, d.pvp),
    allCharacters: bool(x.allCharacters, d.allCharacters),
    characters: [...new Set(names)],
    period: oneOf(x.period, SPOTLIGHT_PERIODS, d.period),
  };
}

/**
 * Game window options from anything (a depth not offered takes the
 * default; a split share that is not a number takes the default, one out
 * of bounds is clamped, ADR 0117).
 */
export function migrateOutput(raw: unknown): OutputSettings {
  const d = defaultSettings().output;
  const x = isObj(raw) ? raw : {};
  const share =
    typeof x.splitShare === 'number' && Number.isFinite(x.splitShare)
      ? Math.min(SPLIT_SHARE_MAX, Math.max(SPLIT_SHARE_MIN, x.splitShare))
      : d.splitShare;
  return { scrollback: oneOf(x.scrollback, SCROLLBACK_CHOICES, d.scrollback), splitShare: share };
}

/** Input line options from anything (both default off, ADR 0063). */
export function migrateInput(raw: unknown): InputSettings {
  const d = defaultSettings().input;
  const x = isObj(raw) ? raw : {};
  return { autoClear: bool(x.autoClear, d.autoClear), autosuggest: bool(x.autosuggest, d.autosuggest) };
}

/**
 * Mapper options from anything (notes on, full hover, medium hover text;
 * ADR 0077; the default tileset, also for an unknown id, ADR 0082; the
 * default background for anything but a named colour, ADR 0085 and its
 * stage 25 round 3 addendum; a stored `backgroundCode` is dropped; the
 * remembered background a named colour or none, ADR 0088).
 * Stored before version 2, 'minimal' was the default and moves to the
 * new default 'full' once (ADR 0080).
 */
/** A map background: a hex colour, normalised, or Transparent (ADR 0085 addendum); else `dflt`. */
function mapBg(raw: unknown, dflt: string): string {
  return raw === MAP_BG_TRANSPARENT ? MAP_BG_TRANSPARENT : hex(raw, dflt);
}

/** A remembered map background (ADR 0088): a named colour, normalised, or `''`. */
function rememberedBg(raw: unknown): string {
  const h = mapBg(raw, '');
  return h !== '' && isNamedMapBg(h) ? h : '';
}

export function migrateMapper(raw: unknown, fromVersion = SETTINGS_VERSION): MapperSettings {
  // Stored settings keep the defaults before ADR 0092 (default tileset, default background).
  const d = { ...defaultSettings().mapper, ...LEGACY_MAPPER };
  const x = isObj(raw) ? raw : {};
  const hover = fromVersion < 2 && x.hover === 'minimal' ? 'full' : x.hover;
  const bg = mapBg(x.background, d.background);
  return {
    notes: bool(x.notes, d.notes),
    hover: oneOf(hover, MAP_HOVER_MODES, d.hover),
    hoverSize: oneOf(x.hoverSize, MAP_HOVER_SIZES, d.hoverSize),
    tileset: oneOf(x.tileset, TILESET_IDS, d.tileset),
    background: isNamedMapBg(bg) ? bg : d.background,
    backgroundBefore: rememberedBg(x.backgroundBefore),
    // Stage 80 (additive, no version): on unless stored off.
    tokens: bool(x.tokens, true),
    tokenHp: bool(x.tokenHp, true),
    // Stage 80 part G (additive, no version): the labeled NPCs unless stored otherwise.
    npcMode: oneOf(x.npcMode, GROUP_NPC_MODES, d.npcMode),
  };
}

/**
 * Weather effects from anything (additive in stage 28: every category on,
 * the blue day sky on). A missing or invalid `enabled` is on on a desktop
 * and off on a phone (ADR 0092): existing desktop users get the weather
 * with the update, a phone never starts with it; a stored choice is kept.
 * Balloons (stage 69, ADR 0159) are off unless stored on.
 *
 * `body` and `balloons` stand by themselves since stage 109 (ADR 0217). A
 * record without the mark `apart` is from before, when neither showed with
 * the weather off: they become what the player saw, and the mark is set.
 * No settings version for it: a higher one reads as "newer" in every older
 * client, whose settings would stop following. `apart` false (the desktop
 * app, `MigrateOptions.weatherApart`): the two are left as stored and the
 * mark is only kept, never set.
 */
export function migrateWeather(raw: unknown, phone = false, apart = true): WeatherSettings {
  const d = { ...defaultSettings().weather, enabled: !phone };
  const x = isObj(raw) ? raw : {};
  const out: WeatherSettings = { ...d, enabled: bool(x.enabled, d.enabled), daySky: bool(x.daySky, d.daySky), balloons: bool(x.balloons, false) };
  for (const k of WEATHER_CATEGORIES) out[k] = bool(x[k], d[k]);
  if (x.apart === true) return out;
  if (!apart) {
    delete out.apart;
    return out;
  }
  out.body &&= out.enabled;
  out.balloons &&= out.enabled;
  return out;
}

/** Largest window coordinate or size kept, in cells (a sanity bound only). */
export const MAX_WINDOW_CELLS = 10000;

/** A stored window rectangle from anything: whole cells (size at least 1), else null (ADR 0103). */
function windowRect(raw: unknown): WindowRect | null {
  if (!isObj(raw)) return null;
  const n = (v: unknown, lo: number): number | null =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(MAX_WINDOW_CELLS, Math.round(v))) : null;
  const x = n(raw.x, 0);
  const y = n(raw.y, 0);
  const w = n(raw.w, 1);
  const h = n(raw.h, 1);
  return x === null || y === null || w === null || h === null ? null : { x, y, w, h };
}

/** Window places from anything (additive in stage 30b: none placed yet). */
export function migrateWindows(raw: unknown): WindowSettings {
  const x = isObj(raw) ? raw : {};
  const out = {} as WindowSettings;
  for (const id of WINDOW_IDS) out[id] = windowRect(x[id]);
  return out;
}

/**
 * The layout undo slot from anything (ADR 0175): null unless it holds a
 * layout with docks; the layout repaired as any stored one and cut to its
 * built-in panes, every built-in pane's toggles (a damaged entry: the
 * default).
 */
export function migrateLayoutUndo(raw: unknown): LayoutSnapshot | null {
  if (!isObj(raw) || !isObj(raw.layout) || !isObj(raw.layout.docks)) return null;
  const d = defaultSettings().panes;
  const p = isObj(raw.panes) ? raw.panes : {};
  const panes = {} as LayoutSnapshot['panes'];
  for (const id of PANE_IDS) panes[id] = paneEntry(p[id], d[id]);
  const out: LayoutSnapshot = { layout: builtinLayout(migrateLayout(raw.layout)), panes };
  // A slot stored before stage 82 has no dock look: it leaves the dock look as it is (ADR 0178).
  if (isObj(raw.dockLook)) out.dockLook = migrateDockLook(raw.dockLook);
  return out;
}

/** A layout name as stored: outer blanks cut, inner runs of blanks one space. Not cut to length. */
export function cleanLayoutName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

/** The same name to a player (names differ by more than case). */
export const sameLayoutName = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/**
 * The player's own layouts from anything (stage 83 part K, settings
 * version 12): an entry is kept when it has a name and a layout with
 * docks, and is repaired like the undo slot (the layout as any stored one,
 * cut to its built-in panes; a damaged pane entry or dock look value takes
 * the default). The name is cleaned and cut to `LAYOUT_NAME_MAX`
 * characters; an entry without one, or with a name an earlier entry has,
 * is dropped, and so is everything after the first `SAVED_LAYOUTS_MAX`.
 */
export function migrateSavedLayouts(raw: unknown): SavedLayout[] {
  if (!Array.isArray(raw)) return [];
  const d = defaultSettings().panes;
  const out: SavedLayout[] = [];
  for (const x of raw as unknown[]) {
    if (out.length >= SAVED_LAYOUTS_MAX) break;
    if (!isObj(x) || typeof x.name !== 'string' || !isObj(x.layout) || !isObj(x.layout.docks)) continue;
    const name = [...cleanLayoutName(x.name)].slice(0, LAYOUT_NAME_MAX).join('').trim();
    if (name === '' || out.some((o) => sameLayoutName(o.name, name))) continue;
    const p = isObj(x.panes) ? x.panes : {};
    const panes = {} as SavedLayout['panes'];
    for (const id of PANE_IDS) panes[id] = paneEntry(p[id], d[id]);
    const { color, border, background } = migrateDockLook(x.dockLook);
    out.push({ name, layout: builtinLayout(migrateLayout(x.layout)), panes, dockLook: { color, border, background } });
  }
  return out;
}

/**
 * The dock look from anything (ADR 0178, settings version 10): absent or
 * garbage is the defaults (Iron, Plain, border on, glass) and each field is
 * checked by itself. Nothing is seeded from the panes' own colours (the
 * owner's decision): every user starts at the defaults.
 */
export function migrateDockLook(raw: unknown): DockLook {
  const d = DEFAULT_DOCK_LOOK;
  const x = isObj(raw) ? raw : {};
  return {
    theme: oneOf(x.theme, DOCK_THEMES, d.theme),
    color: oneOf(x.color, PANE_COLORS, d.color),
    border: bool(x.border, d.border),
    background: oneOf(x.background, DOCK_BACKGROUNDS, d.background),
  };
}

/** The phone's settings from anything (additive in stage 51, ADR 0136 §13: absent is the defaults). */
export function migratePhone(raw: unknown): PhoneSettings {
  const d = defaultPhoneSettings();
  const p = isObj(raw) ? raw : {};
  const l = isObj(p.lens) ? p.lens : {};
  const k = isObj(p.keyboard) ? p.keyboard : {};
  return {
    lens: {
      show: bool(l.show, d.lens.show),
      // A stored `size` (0.5.0's S/M/L) is dropped: the size follows the screen (stage 52).
      opensAt: migrateLensLevel(l.opensAt, d.lens.opensAt),
      // Additive (round 53k): absent (settings from 0.6.1) is a lens never moved or resized.
      portrait: migrateLensWant(l.portrait),
      landscape: migrateLensWant(l.landscape),
    },
    strip: { panes: migrateStripPanes(isObj(p.strip) ? p.strip.panes : undefined, d.strip.panes) },
    commRows: typeof p.commRows === 'number' && Number.isFinite(p.commRows) ? int(p.commRows, PHONE_COMM_ROWS_MIN, PHONE_COMM_ROWS_MAX, PHONE_COMM_ROWS_MIN) : null,
    stripRows: typeof p.stripRows === 'number' && Number.isFinite(p.stripRows) ? int(p.stripRows, PHONE_COMM_ROWS_MIN, PHONE_COMM_ROWS_MAX, PHONE_COMM_ROWS_MIN) : null,
    unread: oneOf(p.unread, PHONE_UNREAD_MODES, d.unread),
    hotkeys: migrateHotkeys(p.hotkeys, d.hotkeys),
    hotkeyCount: int(p.hotkeyCount, 1, PHONE_HOTKEY_COUNT, d.hotkeyCount),
    hotkeysOpen: bool(p.hotkeysOpen, d.hotkeysOpen),
    // (The same limits as the heights: the allocator fits it to the screen.) A stored `compassSize`
    // (0.5.0's S/M/L) is dropped: the keys are small in portrait and large in landscape (stage 52).
    sideCols: typeof p.sideCols === 'number' && Number.isFinite(p.sideCols) ? int(p.sideCols, PHONE_COMM_ROWS_MIN, PHONE_COMM_ROWS_MAX, PHONE_COMM_ROWS_MIN) : null,
    wakeLock: bool(p.wakeLock, d.wakeLock),
    autoReconnect: bool(p.autoReconnect, d.autoReconnect),
    // Absent (settings from 0.5.0, or a computer's): none had yet.
    defaults: int(p.defaults, 0, PHONE_DEFAULTS_MARK, 0),
    // Additive (ADR 0138): absent is the digit row folded away and the layout of the browser's language.
    keyboard: {
      digits: bool(k.digits, d.keyboard.digits),
      layout: oneOf(k.layout, PHONE_KEYBOARD_LAYOUTS, d.keyboard.layout),
    },
    // Additive (ADR 0138 §7; the key of 0.5.0, gone in 0.6.0, is read again): absent is off.
    vibrate: bool(p.vibrate, d.vibrate),
    // Additive (round 53k): absent (settings from 0.6.1) is the card shown, as it always was.
    fightCard: bool(p.fightCard, d.fightCard),
  };
}

/**
 * The lens's zoom level from anything (round 53k). 0.6.1 stored `near`,
 * `middle` or `far`; its nearest level is gone and the others moved up one
 * place: `near` and `middle` are the new nearest (`z1`, the same scale as
 * the old middle), `far` is `z2` (the same scale as the old far).
 */
export function migrateLensLevel(raw: unknown, dflt: PhoneLensLevel): PhoneLensLevel {
  if (raw === 'near' || raw === 'middle') return 'z1';
  if (raw === 'far') return 'z2';
  return oneOf(raw, PHONE_LENS_LEVELS, dflt);
}

/**
 * The lens's wanted place and size in one orientation from anything (round
 * 53k): the centre's two shares within 0 to 1, both or neither; the
 * diameter a whole number of px within its limits; anything else is unset.
 */
export function migrateLensWant(raw: unknown): PhoneLensWant {
  const w = isObj(raw) ? raw : {};
  const share = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : null);
  const x = share(w.x);
  const y = share(w.y);
  const at = x !== null && y !== null;
  return {
    x: at ? x : null,
    y: at ? y : null,
    size: typeof w.size === 'number' && Number.isFinite(w.size) ? int(w.size, PHONE_LENS_SIZE_MIN, PHONE_LENS_SIZE_MAX, PHONE_LENS_SIZE_MIN) : null,
  };
}

/**
 * The hot keys from anything: always `PHONE_HOTKEY_COUNT`, slot by slot (a
 * short list, such as the three of 0.5.0, is filled with the defaults of
 * the missing slots; a long one is cut). A label is cut to its length and a command to one line; a key
 * that would send nothing (no command and no known special) or show
 * nothing (no label) is the slot's default instead, so a stored key is
 * never a dead control.
 */
/**
 * A label's characters as a reader counts them: grapheme clusters where
 * `Intl.Segmenter` exists, else code points (as src/phone/hotkey-model.ts
 * `characters`, which the phone's own chunk keeps for itself).
 */
function labelChars(text: string): string[] {
  // Every settings write on every device passes here (six labels): the common label, a few
  // ASCII letters, needs no segmenter, and the one for the rest is made once.
  if (/^[\x20-\x7e]*$/.test(text)) return text.split('');
  const Seg = (Intl as { Segmenter?: SegmenterCtor }).Segmenter;
  if (!Seg) return [...text];
  if (segmenter === null || segmenterCtor !== Seg) {
    segmenterCtor = Seg;
    segmenter = new Seg(undefined, { granularity: 'grapheme' });
  }
  return Array.from(segmenter.segment(text), (s) => s.segment);
}

type SegmenterCtor = new (l?: string, o?: { granularity: 'grapheme' }) => { segment(t: string): Iterable<{ segment: string }> };
/** The one grapheme segmenter, made at its first use (and again only if `Intl.Segmenter` itself was replaced: tests). */
let segmenter: InstanceType<SegmenterCtor> | null = null;
let segmenterCtor: SegmenterCtor | null = null;

function migrateHotkeys(raw: unknown, dflt: PhoneHotkey[]): PhoneHotkey[] {
  const list = Array.isArray(raw) ? raw : [];
  const out: PhoneHotkey[] = [];
  for (let i = 0; i < PHONE_HOTKEY_COUNT; i++) {
    const d = dflt[i]!;
    const e: unknown = list[i];
    if (!isObj(e)) {
      out.push(d);
      continue;
    }
    const special = oneOf(e.special, [...PHONE_HOTKEY_SPECIALS, null], null);
    const command = typeof e.command === 'string' ? e.command.replace(/[\r\n]+/g, ' ').trim().slice(0, PHONE_HOTKEY_COMMAND_MAX) : '';
    const label = typeof e.label === 'string' ? labelChars(e.label.replace(/\s+/g, ' ').trim()).slice(0, PHONE_HOTKEY_LABEL_MAX).join('').trim() : '';
    if (label === '' || (special === null && command === '')) {
      // The stored choice to hide the key is kept.
      out.push({ ...d, shown: bool(e.shown, d.shown) });
      continue;
    }
    out.push({ label, command: special === null ? command : '', special, shown: bool(e.shown, true) });
  }
  return out;
}

/**
 * The strip's panes from anything: every known pane exactly once, the
 * stored ones first in their stored order (a repeat or an unknown id is
 * dropped), then the missing ones in the default order, on or off as by default.
 */
function migrateStripPanes(raw: unknown, dflt: PhoneStripEntry[]): PhoneStripEntry[] {
  const out: PhoneStripEntry[] = [];
  const seen = new Set<string>();
  for (const e of Array.isArray(raw) ? raw : []) {
    if (!isObj(e) || typeof e.id !== 'string' || seen.has(e.id)) continue;
    if (!(PHONE_STRIP_PANES as readonly string[]).includes(e.id)) continue;
    seen.add(e.id);
    out.push({ id: e.id as PhoneStripPane, on: bool(e.on, true) });
  }
  for (const id of PHONE_STRIP_PANES) if (!seen.has(id)) out.push({ id, on: dflt.find((e) => e.id === id)?.on ?? true });
  return out;
}

/** Options for `migrateSettings`. */
export interface MigrateOptions {
  /** A phone (ADR 0081): sections that default differently there (the weather, ADR 0092). */
  phone?: boolean;
  /**
   * Settings recorded at a moment (a replay's payload), not a user's stored
   * ones: one-time switches of a stored look (the input colour, ADR 0035)
   * do not apply, so the recording keeps the look it was made with.
   */
  recorded?: boolean;
  /**
   * False: this client does not read `weather.body` and `weather.balloons` as
   * switches by themselves (the desktop app, which has a pair of its own
   * until it takes them from here): a record without the mark `apart` stays
   * without, so that the app can still tell when it does (ADR 0217).
   */
  weatherApart?: boolean;
}

/** A complete, valid `Settings` from anything (stored data of any version). */
export function migrateSettings(raw: unknown, opts: MigrateOptions = {}): Settings {
  const d = defaultSettings();
  const s = isObj(raw) ? raw : {};
  const profile = typeof s.profile === 'string' && s.profile !== '' ? s.profile : d.profile;
  const fromVersion = typeof s.version === 'number' ? s.version : 0;
  const retired = retiredPanes(fromVersion);
  const panes = migratePanes(s.panes, retired);
  const phone = migratePhone(s.phone);
  return {
    version: SETTINGS_VERSION,
    appearance: migrateAppearance(s.appearance, opts.recorded ? SETTINGS_VERSION : fromVersion),
    panes,
    layout: migrateLayout(s.layout, retired),
    profile,
    group: migrateGroup(s.group),
    character: migrateCharacter(s.character),
    comm: migrateComm(s.comm, fromVersion),
    // A recording keeps the look it was made with: its groups as recorded, absent ones the default of its version.
    timers: migrateTimers(s.timers, fromVersion, !opts.recorded && characterShown(panes, phone, opts.phone ?? false), opts.recorded ?? false),
    spotlights: migrateSpotlights(s.spotlights),
    output: migrateOutput(s.output),
    input: migrateInput(s.input),
    mapper: migrateMapper(s.mapper, fromVersion),
    weather: migrateWeather(s.weather, opts.phone ?? false, opts.weatherApart ?? true),
    windows: migrateWindows(s.windows),
    phone,
    layoutUndo: migrateLayoutUndo(s.layoutUndo),
    dockLook: migrateDockLook(s.dockLook),
    savedLayouts: migrateSavedLayouts(s.savedLayouts),
  };
}

/** The Character pane shows: on (a computer), on in the strip (a phone). */
function characterShown(panes: PaneSettingsMap, phone: PhoneSettings, onPhone: boolean): boolean {
  return onPhone ? phone.strip.panes.some((e) => e.id === 'character' && e.on) : panes.character.on;
}
