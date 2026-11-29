// The dock themes this build draws (stage 82, ADR 0178; the stage file's
// "A theme that is not built is not offered"). The Dock popup and the
// Panes popup's "Docks" section (src/menubar/dock-look.ts) offer exactly
// these, in this order; while only one is built their Theme row is hidden.
// A part that builds a theme (its CSS under src/layout/dock-themes/) adds
// its id here, and nothing else needs to change for it to be offered.

import type { DockTheme } from '../../settings/types';

/** The themes that are built, in the order the Theme row shows them. */
export const BUILT_DOCK_THEMES: readonly DockTheme[] = ['iron', 'braid', 'light'];

/** Each theme's name in the client (the owner's decision 3). */
export const DOCK_THEME_LABELS: Readonly<Record<DockTheme, string>> = {
  iron: 'Iron',
  braid: 'Braid',
  light: 'Light',
};
