// Applying a layout preset (stage 81, ADR 0175). A preset (src/layout/
// presets.ts) and the undo slot are both a `LayoutSnapshot`: the built-in
// panes' layout and toggles. Applying one:
//
// - sets the built-in panes' places and toggles from it, and keeps every
//   script pane where it is (its dock, lane and index, or its float) with
//   its toggles untouched;
// - keeps the state it replaced in `Settings.layoutUndo` (one slot, saved
//   and synced with the rest of the settings), so "Previous layout" swaps
//   back, and pressing it again swaps forth. Going from a preset to
//   another keeps a slot that holds the player's own layout (no preset),
//   so trying the presets in turn never loses it.
//
// States are compared by structure (keys in any order), never by identity.
// A state also holds the docks' look (ADR 0178); a preset sets only some
// of it (never the theme) and takes the rest from the state it is applied
// to, and an undo slot stored before stage 82 has none and leaves it alone.

import type { SettingsStore } from '../settings';
import type { DockLook, LayoutSnapshot, PaneSettings, Settings } from '../settings/types';
import type { LayoutPreset, PresetId } from './presets';
import { LAYOUT_PRESETS } from './presets';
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
 * A preset as a state (a fresh copy). The dock look's keys the preset
 * leaves out (always the theme) come from `current`, the dock look it is
 * applied to or compared with.
 */
export function presetState(p: Readonly<LayoutPreset>, current: Readonly<DockLook>): LayoutSnapshot {
  return { layout: builtinLayout(p.layout), panes: clone(p.panes), dockLook: { ...current, ...p.dockLook } };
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
 * Applies preset `p` at once, keeping the state it replaces as the undo
 * slot. Nothing happens when the state is already the preset's (the slot
 * keeps what it had). Standard is the reset (it replaced "Reset layout"):
 * it also forgets where temporary script panes were put.
 */
export function applyPreset(settings: SettingsStore, p: Readonly<LayoutPreset>): void {
  settings.update((d) => {
    const before = layoutState(d);
    const want = presetState(p, d.dockLook);
    if (sameLayoutState(before, want)) return;
    // Going from one preset to another keeps a slot that holds the player's
    // own layout (one that is no preset), so trying the presets in turn
    // never loses it. The slot is a preset when it matches one completed
    // from its own dock look (its theme is never the preset's).
    const slot = d.layoutUndo;
    const keep = activePreset(d) !== null && slot !== null && !LAYOUT_PRESETS.some((q) => sameLayoutState(slot, presetState(q, slot.dockLook ?? d.dockLook)));
    applyLayoutState(d, want);
    if (!keep) d.layoutUndo = before;
  });
  if (p.id === 'standard') forgetTempPlaces();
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

/** The preset the current state matches, or null. */
export function activePreset(s: Readonly<Settings>, presets: readonly LayoutPreset[] = LAYOUT_PRESETS): PresetId | null {
  const now = layoutState(s);
  return presets.find((p) => sameLayoutState(now, presetState(p, s.dockLook)))?.id ?? null;
}
