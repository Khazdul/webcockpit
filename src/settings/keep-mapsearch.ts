// The Map search pane of those who had it before ADR 0219: its place and its
// switch (off) were in the defaults. Where the defaults are taken for somebody
// who has it, both are written, so that nothing changes for them: at the first
// start of who never stored a setting, and when all settings are reset.

import { MAPSEARCH_PANE, defaultMapSearchFloat } from '../layout/types';
import type { SettingsStore } from './store';
import type { Settings } from './types';

/** The pane as the defaults had it: placed, and off. */
export function withMapSearch(s: Settings): Settings {
  s.layout.floating.unshift(defaultMapSearchFloat());
  s.panes[MAPSEARCH_PANE] = { on: false, color: 'black', border: true, glass: true };
  return s;
}

export function keepMapSearch(settings: SettingsStore): void {
  if (!(MAPSEARCH_PANE in settings.get().panes)) settings.update((d) => void withMapSearch(d));
}
