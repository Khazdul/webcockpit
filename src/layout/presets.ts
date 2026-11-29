// Layout presets (stage 81, ADR 0175): the rows of the Panes popup's
// "Layouts" section. Each preset is plain data: the built-in panes' place
// (a whole `LayoutModel` with every built-in pane exactly once, and no
// script pane) and each built-in pane's toggles (on, tint, frame, glass).
// Applying one (src/layout/preset-state.ts) sets exactly these and leaves
// the script panes' places and toggles alone.
//
// This file is meant to be tuned by hand: change a number, reload, look.
// tests/unit/layout-presets.test.ts checks that every preset survives the
// settings store's layout repair unchanged (`migrateLayout`), so a typo
// shows there and not as a silently repaired layout.
//
// Reading a dock (src/layout/types.ts): `lanes` go from the screen edge
// inward (lane 0 touches the edge, the last lane is next to the game
// text); a lane's `size` is its width in cells (left/right docks). `head`
// and `tail` span all lanes, above and below them, and exist only in a
// dock with two or more lanes. `desired` is the wanted content rows; when
// the window is too short every pane scales between its minimum and its
// desired rows, and a desired larger than any window (200) means "share
// what is left". A floating pane with `auto: true` sits at its default
// spot (the map: the game text's top-right corner, 21 % × 27 % of the
// window) until it is moved.
//
// Each preset also sets the docks' look (ADR 0178): colour, border and
// background, never the theme (that stays the player's).
//
// Statistics stays off in every preset (it is a live-only page, ADR 0109),
// and the UI pane (left out of the popup, ADR 0167) keeps its default.

import { DEFAULT_DOCK_LOOK, DEFAULT_SETTINGS, type DockLook, type PaneSettings } from '../settings/types';
import { type BuiltinPaneId, type DockState, type LayoutModel, defaultLayout, defaultMapFloat, defaultStatsFloat, emptyDock, isBuiltinPaneId } from './types';

/** A preset's id (stable: tests and the popup's `data-preset` use it). */
export type PresetId = 'standard' | 'pvp' | 'airy';

/** The built-in panes' toggles, every built-in pane once. */
export type BuiltinPaneSettings = Record<BuiltinPaneId, PaneSettings>;

/** What a preset sets of the dock look (ADR 0178): any of colour, border and background, never the theme. */
export type PresetDockLook = Partial<Omit<DockLook, 'theme'>>;

export interface LayoutPreset {
  id: PresetId;
  /** The row's label in the Panes popup. */
  label: string;
  /** One line: the row's tooltip and its accessible description. */
  description: string;
  /** Where the built-in panes sit. Every built-in pane once; no script pane. */
  layout: LayoutModel;
  /** Each built-in pane's on, tint, frame and glass. */
  panes: BuiltinPaneSettings;
  /** The docks' look it sets; a key left out keeps the current value. */
  dockLook: PresetDockLook;
}

const EMPTY_DOCK = (): DockState => emptyDock();

/** The default toggles of a built-in pane (a fresh copy). */
const dflt = (id: BuiltinPaneId): PaneSettings => ({ ...DEFAULT_SETTINGS.panes[id] });

// ---------------------------------------------------------------- Standard

/**
 * Standard: today's default layout (ADR 0078, ADR 0092, ADR 0179) and the
 * default toggles, what "Reset layout" gave before. The right dock:
 * Character and the map over a split (Group at the edge, Spells inside),
 * Comm and UI under it; Statistics floats, off.
 */
const STANDARD: LayoutPreset = {
  id: 'standard',
  label: 'Standard',
  description: 'The default layout: map, Group, Spells and Comm on the right',
  layout: {
    ...defaultLayout(),
    // The default layout also places the bundled Map search pane: a script pane, left alone.
    floating: defaultLayout().floating.filter((f) => isBuiltinPaneId(f.id)),
  },
  panes: {
    character: dflt('character'),
    timers: dflt('timers'),
    group: dflt('group'),
    comm: dflt('comm'),
    ui: dflt('ui'),
    map: dflt('map'),
    statistics: dflt('statistics'),
  },
  // The default dock look (Plain, border on, glass).
  dockLook: { color: DEFAULT_DOCK_LOOK.color, border: DEFAULT_DOCK_LOOK.border, background: DEFAULT_DOCK_LOOK.background },
};

// --------------------------------------------------------------------- PvP

/**
 * PvP: fight first. The right dock is one 60-cell track: a split of two
 * halves over Comm. Next to the game text (the inner part) Character on
 * top and Group under it, both red so the fight panes stand out; at the
 * screen edge the map, large, and Spells under it. Comm lies under the
 * split, a few rows only.
 */
const PVP: LayoutPreset = {
  id: 'pvp',
  label: 'PvP',
  description: 'Fight first: Character and Group by the text, a large map, a small Comm',
  layout: {
    docks: {
      left: EMPTY_DOCK(),
      right: {
        tracks: [
          {
            size: 60,
            items: [
              {
                parts: [
                  // Part 0, at the screen edge: the map large, Spells under it.
                  {
                    weight: 30,
                    panes: [
                      { id: 'map', desired: 24 },
                      { id: 'timers', desired: 12 },
                    ],
                  },
                  // Part 1, next to the game text: Character, then Group taking the rest.
                  {
                    weight: 30,
                    panes: [
                      { id: 'character', desired: 9 },
                      { id: 'group', desired: 24 },
                    ],
                  },
                ],
              },
              { id: 'comm', desired: 6 },
              { id: 'ui', desired: 5 },
            ],
          },
        ],
      },
      top: EMPTY_DOCK(),
      bottom: EMPTY_DOCK(),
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
  // Docked, the red of Character and Group does not show (ADR 0178): the dock has one look.
  dockLook: { color: 'black', border: true, background: 'glass' },
};

// -------------------------------------------------------------------- Airy

/**
 * Airy: few panes, no frames, clear. One narrow track on the right with
 * Group over Comm; the map floats over the game text's top-right corner.
 * Character and Spells are off (they keep their place in the dock for
 * when they are switched on).
 */
const AIRY: LayoutPreset = {
  id: 'airy',
  label: 'Airy',
  description: 'Few panes, no frames: the text gets the screen, the map floats',
  layout: {
    docks: {
      left: EMPTY_DOCK(),
      right: {
        tracks: [
          {
            size: 32,
            items: [
              { id: 'character', desired: 9 },
              // Group's rows, then Comm takes what is left of the window (the leftover goes to Comm first).
              { id: 'group', desired: 12 },
              { id: 'timers', desired: 8 },
              { id: 'comm', desired: 24 },
              { id: 'ui', desired: 5 },
            ],
          },
        ],
      },
      top: EMPTY_DOCK(),
      bottom: EMPTY_DOCK(),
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
  // No edge, no surface; the colour stays the player's.
  dockLook: { border: false, background: 'clear' },
};

/** The presets in the popup's order. */
export const LAYOUT_PRESETS: readonly LayoutPreset[] = [STANDARD, PVP, AIRY];

/** The Standard preset (the reset, ADR 0175). */
export const STANDARD_PRESET: LayoutPreset = STANDARD;
