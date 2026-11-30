// The bundled layout (stage 81, ADR 0175; stage 83 part K): the Panes
// popup's "Layouts" section offers one layout that comes with the client,
// Default, and under it the layouts the player saved (`Settings.
// savedLayouts`, src/layout/preset-state.ts). Standard, PvP and Airy, the
// three presets of stage 81, are gone.
//
// Default is what a new user gets: `defaultLayout()` for the built-in
// panes' places (without the bundled Map search pane, a script pane),
// `DEFAULT_SETTINGS.panes` for their toggles (on, tint, frame, glass) and
// `DEFAULT_DOCK_LOOK` for the docks' colour, border and background. It is
// built from those, so it follows the defaults when they change. The dock
// theme is never part of a layout (ADR 0178): it stays the player's.
//
// Applying a layout (Default or a saved one) sets exactly the built-in
// panes' places and toggles and the dock look, and leaves the script
// panes' places and toggles alone.
//
// Statistics is off in Default (it is a live-only page, ADR 0109), and the
// UI pane (left out of the popup, ADR 0167) keeps its default.

import { DEFAULT_DOCK_LOOK, DEFAULT_SETTINGS, type PaneSettings, type SavedDockLook } from '../settings/types';
import { type BuiltinPaneId, type LayoutModel, PANE_IDS, defaultLayout, isBuiltinPaneId } from './types';

/** The built-in panes' toggles, every built-in pane once. */
export type BuiltinPaneSettings = Record<BuiltinPaneId, PaneSettings>;

/** What a layout holds (ADR 0175): a saved layout (`SavedLayout`) and Default have this shape. */
export interface NamedLayout {
  /** Where the built-in panes sit. Every built-in pane once; no script pane. */
  layout: LayoutModel;
  /** Each built-in pane's on, tint, frame and glass. */
  panes: BuiltinPaneSettings;
  /** The docks' colour, border and background; never the theme. */
  dockLook: SavedDockLook;
}

/** The Default row's label, and a name no saved layout can take. */
export const DEFAULT_LAYOUT_LABEL = 'Default';

/** The Default row's tooltip and accessible description. */
export const DEFAULT_LAYOUT_DESCRIPTION = 'The layout the client starts with: Character, Group, map and Comm on the right';

/** The bundled Default layout (a fresh copy): the new user's built-in panes and dock look. */
export function defaultNamedLayout(): NamedLayout {
  const layout = defaultLayout();
  const panes = {} as BuiltinPaneSettings;
  for (const id of PANE_IDS) panes[id] = { ...DEFAULT_SETTINGS.panes[id] };
  return {
    // The default layout also places the bundled Map search pane: a script pane, left alone.
    layout: { ...layout, floating: layout.floating.filter((f) => isBuiltinPaneId(f.id)) },
    panes,
    dockLook: { color: DEFAULT_DOCK_LOOK.color, border: DEFAULT_DOCK_LOOK.border, background: DEFAULT_DOCK_LOOK.background },
  };
}
