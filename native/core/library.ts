// The script library as this app shows it: without the bundled scripts whose
// work the app does itself. The web client keeps them, and the account is
// shared: what is saved of one (on or off, its settings, its pane's place) is
// neither changed nor forgotten, and its name stays taken, but here it is not
// listed, does not run and so has no pane.

import type { HelpSection } from '../../src/editor/help';
import { scriptManualSections } from '../../src/editor/script-reference';
import { type ScriptInfo, ScriptLibrary } from '../../src/scripts/library';

/** `mapsearch`: the search on the map (views/map-finder.ts), with its key and its word. */
export const HIDDEN: ReadonlySet<string> = new Set(['mapsearch']);

export class AppLibrary extends ScriptLibrary {
  private all: ScriptInfo[] | null = null;
  private shown: ScriptInfo[] = [];
  override list(): ScriptInfo[] {
    const all = super.list();
    // (The same list while nothing has changed, as the library's own.)
    if (all !== this.all) [this.all, this.shown] = [all, all.filter((s) => !(s.bundled && HIDDEN.has(s.name)))];
    return this.shown;
  }
  override get(name: string): ScriptInfo | null {
    const s = super.get(name);
    return s?.bundled && HIDDEN.has(name) ? null : s;
  }
}

let sections: readonly HelpSection[] | null = null;
/** The script manual without what it says of them. */
export function appManual(): readonly HelpSection[] {
  const said = [...HIDDEN].map((n) => `- ${n}:`);
  return (sections ??= scriptManualSections().map((q) => ({ ...q, text: q.text.filter((t) => !said.some((h) => t.startsWith(h))) })));
}
