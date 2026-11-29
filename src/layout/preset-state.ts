// Applying a layout (stage 81, ADR 0175; stage 83 part K). The bundled
// Default (src/layout/presets.ts), a layout the player saved
// (`Settings.savedLayouts`) and the undo slot are all a `LayoutSnapshot`:
// the built-in panes' layout and toggles, and the docks' look. Applying
// one:
//
// - sets the built-in panes' places and toggles from it, and keeps every
//   script pane where it is (its dock, track and index, or its float) with
//   its toggles untouched;
// - keeps the state it replaced in `Settings.layoutUndo` (one slot, saved
//   and synced with the rest of the settings), so "Previous layout" swaps
//   back, and pressing it again swaps forth. Going from one named layout
//   (Default, a saved one) to another keeps a slot that holds a layout
//   with no name, so trying them in turn never loses it.
//
// States are compared by structure (keys in any order), never by identity.
// A named layout sets the dock look without the theme (ADR 0178) and takes
// the theme from the state it is applied to; an undo slot stored before
// stage 82 has no dock look and leaves it alone.
//
// The player's own layouts (part K): at most `SAVED_LAYOUTS_MAX`, each
// under a name of 1 to `LAYOUT_NAME_MAX` characters that no other has
// (without regard to case) and that is not "Default". `saveLayout`,
// `overwriteLayout`, `renameLayout` and `deleteLayout` change the list;
// none of them changes what is shown or the undo slot.

import type { SettingsStore } from '../settings';
import { cleanLayoutName, sameLayoutName } from '../settings/migrate';
import { type DockLook, LAYOUT_NAME_MAX, type LayoutSnapshot, type PaneSettings, SAVED_LAYOUTS_MAX, type SavedLayout, type Settings } from '../settings/types';
import { DEFAULT_LAYOUT_LABEL, type NamedLayout, defaultNamedLayout } from './presets';
import { forgetTempPlaces } from './temp-places';
import {
  DOCK_IDS,
  type DockPart,
  type DockTrack,
  type LayoutModel,
  PANE_IDS,
  builtinLayout,
  isBuiltinPaneId,
  isSplit,
  normalizeDock,
} from './types';

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** JSON with every object's keys sorted: equal for structurally equal values. */
function canonical(v: unknown): string {
  return JSON.stringify(v, (_k, x: unknown) =>
    x && typeof x === 'object' && !Array.isArray(x)
      ? Object.fromEntries(Object.entries(x as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : x,
  );
}

/** The built-in panes' layout and toggles of `s` (a fresh copy). */
export function layoutState(s: Readonly<Settings>): LayoutSnapshot {
  const panes = {} as LayoutSnapshot['panes'];
  for (const id of PANE_IDS) panes[id] = { ...(s.panes[id] as PaneSettings) };
  return { layout: builtinLayout(s.layout), panes, dockLook: { ...s.dockLook } };
}

/**
 * A named layout as a state (a fresh copy). The dock theme, which a named
 * layout never holds, comes from `current`, the dock look it is applied to
 * or compared with.
 */
export function namedState(p: Readonly<NamedLayout>, current: Readonly<DockLook>): LayoutSnapshot {
  return { layout: builtinLayout(p.layout), panes: clone(p.panes), dockLook: { ...current, ...p.dockLook } };
}

/** The present state of `s` as a named layout's content (a fresh copy; the theme left out). */
export function currentNamed(s: Readonly<Settings>): NamedLayout {
  const now = layoutState(s);
  const { color, border, background } = s.dockLook;
  return { layout: now.layout, panes: now.panes, dockLook: { color, border, background } };
}

/** Every named layout of `s`: Default, then the saved ones. */
function namedLayouts(s: Readonly<Settings>): NamedLayout[] {
  return [defaultNamedLayout(), ...s.savedLayouts];
}

/**
 * True when two states are the same by structure. The dock look counts
 * only when both hold one (an undo slot from before stage 82 has none).
 */
export function sameLayoutState(a: Readonly<LayoutSnapshot>, b: Readonly<LayoutSnapshot>): boolean {
  const bare = (x: Readonly<LayoutSnapshot>): LayoutSnapshot => ({ layout: x.layout, panes: x.panes });
  return a.dockLook && b.dockLook ? canonical(a) === canonical(b) : canonical(bare(a)) === canonical(bare(b));
}

/**
 * `target` (built-in panes only) with the script panes of `current` put
 * back where they were (ADR 0175, on the tracks of ADR 0179): the same
 * dock and the same track, a track the target lacks made after its tracks
 * at the old one's size. In the track, a pane that was an item goes to the
 * same index of the items (clamped). A pane that was in a part of the
 * track's n-th split goes to the same part and index of the target
 * track's n-th split (a part that split lacks is made after its parts, at
 * the old weight); when the target track has no such split it becomes an
 * item at the index the split had. Floating script panes go to their
 * index in the stack (clamped).
 */
export function withScriptPanes(target: Readonly<LayoutModel>, current: Readonly<LayoutModel>): LayoutModel {
  const out = clone(target) as LayoutModel;
  const at = (i: number, n: number): number => Math.min(i, n);
  for (const dock of DOCK_IDS) {
    const dst = out.docks[dock];
    current.docks[dock].tracks.forEach((src, k) => {
      /** The target's track `k`, made at the source's size when a script pane needs it. */
      const track = (): DockTrack => {
        if (k < dst.tracks.length) return dst.tracks[k]!;
        const t: DockTrack = { size: src.size, items: [] };
        dst.tracks.push(t);
        return t;
      };
      let nth = -1;
      src.items.forEach((it, i) => {
        if (isSplit(it)) nth++;
        const ordinal = nth;
        if (!isSplit(it)) {
          if (isBuiltinPaneId(it.id)) return;
          const t = track();
          t.items.splice(at(i, t.items.length), 0, { ...it });
          return;
        }
        it.parts.forEach((part, pi) => {
          part.panes.forEach((p, j) => {
            if (isBuiltinPaneId(p.id)) return;
            const t = track();
            const host = t.items.filter(isSplit)[ordinal];
            if (!host) {
              t.items.splice(at(i, t.items.length), 0, { ...p });
              return;
            }
            let dp: DockPart | undefined = host.parts[pi];
            if (!dp) {
              dp = { weight: part.weight, panes: [] };
              host.parts.push(dp);
            }
            dp.panes.splice(at(j, dp.panes.length), 0, { ...p });
          });
        });
      });
    });
    normalizeDock(dst);
  }
  // Floating script panes at their index in the current stack (front to back order kept for a round trip).
  current.floating.forEach((f, i) => {
    if (!isBuiltinPaneId(f.id)) out.floating.splice(Math.min(i, out.floating.length), 0, { ...f });
  });
  return out;
}

/** Sets the built-in panes of `draft` from `state`; script panes keep their places and toggles. */
export function applyLayoutState(draft: Settings, state: Readonly<LayoutSnapshot>): void {
  draft.layout = withScriptPanes(state.layout, draft.layout);
  for (const id of PANE_IDS) draft.panes[id] = { ...state.panes[id] };
  // Absent (an undo slot from before stage 82): the dock look stays as it is.
  if (state.dockLook) draft.dockLook = { ...state.dockLook };
}

/**
 * Applies the named layout `pick` gives at once, keeping the state it
 * replaces as the undo slot. Nothing happens when `pick` gives none or the
 * state is already that layout's (the slot keeps what it had). True when
 * there was a layout to apply.
 */
function applyNamed(settings: SettingsStore, pick: (s: Readonly<Settings>) => NamedLayout | undefined): boolean {
  let found = false;
  settings.update((d) => {
    const p = pick(d);
    if (!p) return;
    found = true;
    const before = layoutState(d);
    const want = namedState(p, d.dockLook);
    if (sameLayoutState(before, want)) return;
    // Going from one named layout to another keeps a slot that holds a
    // layout with no name (the player's unsaved own), so trying them in
    // turn never loses it. The slot is a named one when it matches one
    // completed from its own dock look (its theme is never the layout's).
    const slot = d.layoutUndo;
    const all = namedLayouts(d);
    const shown = all.some((q) => sameLayoutState(before, namedState(q, d.dockLook)));
    const keep = shown && slot !== null && !all.some((q) => sameLayoutState(slot, namedState(q, slot.dockLook ?? d.dockLook)));
    applyLayoutState(d, want);
    if (!keep) d.layoutUndo = before;
  });
  return found;
}

/**
 * Back to Default: the new user's built-in panes and dock look, undoable
 * with "Previous layout". It is the reset (it replaced the Standard preset,
 * which replaced "Reset layout"): it also forgets where temporary script
 * panes were put.
 */
export function applyDefaultLayout(settings: SettingsStore): void {
  applyNamed(settings, () => defaultNamedLayout());
  forgetTempPlaces();
}

/** The saved layout called `name` (without regard to case), or undefined. */
export function findSavedLayout(s: Readonly<Settings>, name: string): SavedLayout | undefined {
  return s.savedLayouts.find((l) => sameLayoutName(l.name, name));
}

/** Applies the saved layout `name`, undoable; false when there is none by that name. */
export function applySavedLayout(settings: SettingsStore, name: string): boolean {
  return applyNamed(settings, (s) => findSavedLayout(s, name));
}

/**
 * Why `raw` cannot name a saved layout, or null when it can. `existing`
 * are the names taken; `except` (the layout being renamed) does not count.
 */
export function layoutNameError(raw: string, existing: Iterable<string>, except?: string): string | null {
  const name = cleanLayoutName(raw);
  if (name === '') return 'Enter a name.';
  if ([...name].length > LAYOUT_NAME_MAX) return `At most ${LAYOUT_NAME_MAX} characters.`;
  if (sameLayoutName(name, DEFAULT_LAYOUT_LABEL)) return `"${DEFAULT_LAYOUT_LABEL}" is the bundled layout's name.`;
  for (const n of existing) {
    if (sameLayoutName(n, name) && !(except !== undefined && sameLayoutName(n, except))) return `"${n}" already exists.`;
  }
  return null;
}

/** True while another layout can be saved without replacing one. */
export function canSaveLayout(s: Readonly<Settings>): boolean {
  return s.savedLayouts.length < SAVED_LAYOUTS_MAX;
}

/**
 * Saves the present layout under `raw` (cleaned) as a new saved layout,
 * last in the list. Returns why it could not (a bad or taken name, the
 * limit reached), or null when it is saved.
 */
export function saveLayout(settings: SettingsStore, raw: string): string | null {
  const s = settings.get();
  const err = layoutNameError(raw, s.savedLayouts.map((l) => l.name));
  if (err) return err;
  if (!canSaveLayout(s)) return `At most ${SAVED_LAYOUTS_MAX} layouts can be saved.`;
  const name = cleanLayoutName(raw);
  settings.update((d) => {
    d.savedLayouts.push({ name, ...currentNamed(d) });
  });
  return null;
}

/** Replaces what the saved layout `name` holds with the present layout (its name and place in the list stay); false when there is none. */
export function overwriteLayout(settings: SettingsStore, name: string): boolean {
  if (!findSavedLayout(settings.get(), name)) return false;
  settings.update((d) => {
    const i = d.savedLayouts.findIndex((l) => sameLayoutName(l.name, name));
    if (i >= 0) d.savedLayouts[i] = { name: d.savedLayouts[i]!.name, ...currentNamed(d) };
  });
  return true;
}

/** Renames the saved layout `from` to `raw` (cleaned). Returns why it could not, or null when it is renamed. */
export function renameLayout(settings: SettingsStore, from: string, raw: string): string | null {
  const s = settings.get();
  if (!findSavedLayout(s, from)) return `"${from}" is no longer there.`;
  const err = layoutNameError(raw, s.savedLayouts.map((l) => l.name), from);
  if (err) return err;
  const name = cleanLayoutName(raw);
  settings.update((d) => {
    const l = findSavedLayout(d, from);
    if (l) l.name = name;
  });
  return null;
}

/** Deletes the saved layout `name`; false when there is none. What is shown stays. */
export function deleteLayout(settings: SettingsStore, name: string): boolean {
  if (!findSavedLayout(settings.get(), name)) return false;
  settings.update((d) => {
    const i = d.savedLayouts.findIndex((l) => sameLayoutName(l.name, name));
    if (i >= 0) d.savedLayouts.splice(i, 1);
  });
  return true;
}

/** True while the undo slot holds a state that differs from the current one ("Previous layout" shows). */
export function hasPreviousLayout(s: Readonly<Settings>): boolean {
  return s.layoutUndo !== null && !sameLayoutState(s.layoutUndo, layoutState(s));
}

/** Swaps the undo slot and the current state ("Previous layout"); nothing without a slot. */
export function restorePreviousLayout(settings: SettingsStore): void {
  settings.update((d) => {
    const undo = d.layoutUndo;
    if (!undo) return;
    const before = layoutState(d);
    applyLayoutState(d, undo);
    d.layoutUndo = before;
  });
}

/** Which named layouts the current state matches: Default, and each saved layout by its place in the list. */
export interface ActiveLayouts {
  default: boolean;
  saved: boolean[];
}

/**
 * The rows to mark in the popup: every named layout whose state equals the
 * current one (a layout saved while Default shows marks both).
 */
export function activeLayouts(s: Readonly<Settings>): ActiveLayouts {
  const now = layoutState(s);
  const is = (p: Readonly<NamedLayout>): boolean => sameLayoutState(now, namedState(p, s.dockLook));
  return { default: is(defaultNamedLayout()), saved: s.savedLayouts.map(is) };
}
