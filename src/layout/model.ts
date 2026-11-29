// Layout model operations (ADR 0010 "Docking", ADR 0012, ADR 0179). Pure:
// each returns a new LayoutModel (or settings patch) and never mutates its
// input, so the result can go straight into `settings.update`. An
// operation that changes nothing returns its input (the same object).

import { type PaneSettings, type PaneSettingsMap, paneSettingsOf } from '../settings/types';
import { DEFAULT_BOTTOM_DESIRED, FRAME_CELLS, type Rect, dockedChrome, isSideDock, minContent, paneCrossMin, shareCells, trackMin } from './allocate';
import {
  DOCK_IDS,
  type DockId,
  type DockItem,
  type DockPane,
  type DockPart,
  type DockSplit,
  type DockTrack,
  type FloatPane,
  type LayoutModel,
  PANE_COLORS,
  type PaneColor,
  type PaneId,
  type PanePlace,
  type StackRef,
  appendToDock,
  cloneDock,
  defaultDockSize,
  defaultPaneRows,
  isSplit,
  normalizeDock,
  stackList,
  stackOf,
} from './types';

function copy(m: LayoutModel): LayoutModel {
  const docks = {} as LayoutModel['docks'];
  for (const d of DOCK_IDS) docks[d] = cloneDock(m.docks[d]);
  return { docks, floating: m.floating.map((f) => ({ ...f })) };
}

/**
 * Restores the dock invariants of a copy (mutates it; ADR 0179
 * "Normalising"): empty parts removed, a split of one part dissolved into
 * its track, empty tracks removed.
 */
function normalize(m: LayoutModel): LayoutModel {
  for (const d of DOCK_IDS) normalizeDock(m.docks[d]);
  return m;
}

/** The normalised copy `out`, or `m` itself when the two are the same layout. */
function settle(out: LayoutModel, m: LayoutModel): LayoutModel {
  normalize(out);
  return JSON.stringify(out) === JSON.stringify(m) ? m : out;
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** Index of `id` in `floating` (its z-order), or -1 when it is docked. */
export function findFloat(m: LayoutModel, id: PaneId): number {
  return m.floating.findIndex((f) => f.id === id);
}

/** Where docked pane `id` sits (`PanePlace`), or null (also when it floats). */
export function findPane(m: LayoutModel, id: PaneId): PanePlace | null {
  for (const dock of DOCK_IDS) {
    const tracks = m.docks[dock].tracks;
    for (let track = 0; track < tracks.length; track++) {
      const items = tracks[track]!.items;
      for (let item = 0; item < items.length; item++) {
        const it = items[item]!;
        if (!isSplit(it)) {
          if (it.id === id) return { dock, track, item, part: null, index: item };
          continue;
        }
        for (let part = 0; part < it.parts.length; part++) {
          const index = it.parts[part]!.panes.findIndex((p) => p.id === id);
          if (index >= 0) return { dock, track, item, part, index };
        }
      }
    }
  }
  return null;
}

/** True when the pane at `at` is the only pane of its track (the track's one item). */
export function aloneInTrack(m: LayoutModel, at: Readonly<PanePlace>): boolean {
  return at.part === null && m.docks[at.dock].tracks[at.track]?.items.length === 1;
}

/** The desired size a pane gets when it enters `dock` from another axis. */
export function defaultDesired(id: PaneId, dock: DockId): number {
  return isSideDock(dock) ? defaultPaneRows(id) : DEFAULT_BOTTOM_DESIRED;
}

/**
 * Takes `id` out of the copy `out` (its dock stack or `floating`) and
 * returns its dock entry: the old one when it was docked (`desired` reset
 * when the axis changes for `dock`), a fresh one for a floating pane. The
 * part and track it leaves may be empty now; the caller normalises.
 */
function take(out: LayoutModel, id: PaneId, dock: DockId): DockPane | null {
  const from = findPane(out, id);
  if (from) {
    const [entry] = stackList(out.docks[from.dock], stackOf(from))!.splice(from.index, 1) as [DockPane];
    if (isSideDock(from.dock) !== isSideDock(dock)) entry.desired = defaultDesired(id, dock);
    return entry;
  }
  const fi = findFloat(out, id);
  if (fi < 0) return null;
  out.floating.splice(fi, 1);
  return { id, desired: defaultDesired(id, dock) };
}

/** True when `id` is in the layout (docked or floating). */
function placed(m: LayoutModel, id: PaneId): boolean {
  return findPane(m, id) !== null || findFloat(m, id) >= 0;
}

/**
 * Moves `id` into the stack `stack` of `dock` (a track's items, or a part
 * of a split, ADR 0179) before what is now at `index` (an index into that
 * stack *including* the moving pane when it is there already; `index` =
 * the stack's length appends). Reordering is a move within a stack; an
 * index of a track's items that holds a split puts the pane before the
 * split, the next one after it. A track index is clamped to the dock's
 * tracks; a dock without tracks gets one at its default size. A part that
 * does not exist returns `m`. `desired` is kept when the axis stays the
 * same (any stack of left/right, any of top/bottom) and reset to the
 * default for the new axis otherwise; a floating pane is docked with the
 * default for the dock's axis. The dock the pane leaves is normalised (an
 * emptied part goes, a split of one part dissolves, an emptied track
 * goes). Returns `m` when nothing changes.
 */
export function movePane(m: LayoutModel, id: PaneId, dock: DockId, stack: Readonly<StackRef>, index: number): LayoutModel {
  if (!placed(m, id)) return m;
  const out = copy(m);
  const d = out.docks[dock];
  let ref: StackRef = stack;
  if (ref.part === undefined) {
    if (d.tracks.length === 0) d.tracks.push({ size: defaultDockSize(dock), items: [] });
    ref = { track: clamp(ref.track, 0, d.tracks.length - 1) };
  }
  const list = stackList(d, ref);
  if (!list) return m;
  // By reference: taking the pane out may shift the indexes of its own stack.
  const at = clamp(Math.round(index), 0, list.length);
  let anchor = list[at];
  const entry = take(out, id, dock)!;
  if (anchor === entry) anchor = list[at];
  list.splice(anchor ? list.indexOf(anchor) : list.length, 0, entry);
  return settle(out, m);
}

/** True when `movePane(m, id, dock, stack, index)` would change nothing. */
export function isNoopMove(m: LayoutModel, id: PaneId, dock: DockId, stack: Readonly<StackRef>, index: number): boolean {
  return movePane(m, id, dock, stack, index) === m;
}

/**
 * Moves `id` into a new track of `dock` inserted at track position `at`
 * (0 = at the screen edge, the dock's track count = innermost, at the
 * game), `size` cells wide (left/right) or high (top/bottom), at least 1.
 * `desired` follows the axis rule of `movePane`. A no-op (`m` returned)
 * when the pane is alone in its track and the new track would sit right
 * beside it.
 */
export function moveToNewTrack(m: LayoutModel, id: PaneId, dock: DockId, at: number, size: number): LayoutModel {
  if (isNoopNewTrack(m, id, dock, at)) return m;
  const out = copy(m);
  const tracks = out.docks[dock].tracks;
  const track: DockTrack = { size: Math.max(1, Math.round(size)), items: [] };
  tracks.splice(clamp(at, 0, tracks.length), 0, track);
  track.items.push(take(out, id, dock)!);
  return normalize(out);
}

/** True when `moveToNewTrack(m, id, dock, at, size)` would change nothing. */
export function isNoopNewTrack(m: LayoutModel, id: PaneId, dock: DockId, at: number): boolean {
  const from = findPane(m, id);
  if (!from) return findFloat(m, id) < 0;
  return aloneInTrack(m, from) && from.dock === dock && (at === from.track || at === from.track + 1);
}

/** The whole weight a new part gets beside `parts`: their mean, so it takes an equal share. */
function meanWeight(parts: readonly DockPart[]): number {
  return Math.max(1, Math.round(parts.reduce((n, p) => n + p.weight, 0) / Math.max(1, parts.length)));
}

/**
 * Moves `id` into a new part of the split at `at` (a track and an item of
 * it) of `dock`, inserted at part position `part` (0 = toward the screen
 * edge, the split's part count = toward the game). Its `weight` defaults
 * to the mean of the split's weights (an equal share); the track keeps
 * its size, so the other parts get narrower. Returns `m` when the item is
 * no split, the pane is unknown, or the pane is alone in a part of that
 * split and the new part would sit right beside it.
 */
export function moveToNewPart(
  m: LayoutModel,
  id: PaneId,
  dock: DockId,
  at: { track: number; item: number },
  part: number,
  weight?: number,
): LayoutModel {
  if (isNoopNewPart(m, id, dock, at, part)) return m;
  const out = copy(m);
  const split = out.docks[dock].tracks[at.track]!.items[at.item] as DockSplit;
  const fresh: DockPart = { weight: Math.max(1, Math.round(weight ?? meanWeight(split.parts))), panes: [] };
  split.parts.splice(clamp(part, 0, split.parts.length), 0, fresh);
  fresh.panes.push(take(out, id, dock)!);
  return normalize(out);
}

/** True when `moveToNewPart(m, id, dock, at, part)` would change nothing. */
export function isNoopNewPart(m: LayoutModel, id: PaneId, dock: DockId, at: { track: number; item: number }, part: number): boolean {
  const it = m.docks[dock].tracks[at.track]?.items[at.item];
  if (!it || !isSplit(it) || !placed(m, id)) return true;
  const from = findPane(m, id);
  if (!from || from.part === null || from.dock !== dock || from.track !== at.track || from.item !== at.item) return false;
  return it.parts[from.part]!.panes.length === 1 && (part === from.part || part === from.part + 1);
}

/**
 * Puts `id` beside docked pane `target` (ADR 0179 "Dropping a pane"), on
 * its side toward the game (`game`) or toward the screen edge (`edge`):
 *
 * - a target that is an item of its track becomes a split of two parts,
 *   the target and `id`, each half the track (`weight`, when given, is the
 *   new part's cells and the target keeps the rest);
 * - a target inside a split gets a new part beside its own on that side
 *   (`moveToNewPart`, an equal share unless `weight` is given).
 *
 * `desired` follows the axis rule of `movePane` for a new part of a split
 * that exists; a pane that splits another takes that pane's `desired`, so
 * the split is as long as the pane was. Returns `m` when the
 * target is not docked, `id` is unknown or the target itself, or nothing
 * would change.
 */
export function splitPane(m: LayoutModel, id: PaneId, target: PaneId, side: 'edge' | 'game', weight?: number): LayoutModel {
  const at = findPane(m, target);
  if (!at || id === target || !placed(m, id)) return m;
  if (at.part !== null) return moveToNewPart(m, id, at.dock, { track: at.track, item: at.item }, side === 'edge' ? at.part : at.part + 1, weight);
  const out = copy(m);
  const track = out.docks[at.dock].tracks[at.track]!;
  const kept = track.items[at.item] as DockPane;
  const entry = take(out, id, at.dock)!;
  // As long as the pane it splits, so the split takes the room that pane had and the track's
  // other panes keep theirs (stage 83 part I2).
  entry.desired = kept.desired;
  const size = Math.max(2, track.size);
  const wNew = weight === undefined ? Math.floor(size / 2) : clamp(Math.round(weight), 1, size - 1);
  const mine: DockPart = { weight: size - wNew, panes: [kept] };
  const fresh: DockPart = { weight: wNew, panes: [entry] };
  // Taken by reference: the take may have shifted the track's items.
  track.items[track.items.indexOf(kept)] = { parts: side === 'game' ? [mine, fresh] : [fresh, mine] };
  return normalize(out);
}

/** A whole-cell rectangle with a size of at least 1 × 1 and no negative origin. */
function cells(r: Rect): Rect {
  return {
    x: Math.max(0, Math.round(r.x)),
    y: Math.max(0, Math.round(r.y)),
    w: Math.max(1, Math.round(r.w)),
    h: Math.max(1, Math.round(r.h)),
  };
}

/**
 * Makes `id` float at `rect` (outer cells), in front of the other floating
 * panes. Works from a dock or from floating (a move).
 */
export function floatPane(m: LayoutModel, id: PaneId, rect: Rect): LayoutModel {
  const from = findPane(m, id);
  const fi = findFloat(m, id);
  if (!from && fi < 0) return m;
  const out = copy(m);
  if (from) stackList(out.docks[from.dock], stackOf(from))!.splice(from.index, 1);
  else out.floating.splice(fi, 1);
  out.floating.push({ id, ...cells(rect) });
  return normalize(out);
}

/** Sets a floating pane's rectangle, keeping its z-order (no-op when docked or unchanged). */
export function setFloatRect(m: LayoutModel, id: PaneId, rect: Rect): LayoutModel {
  const fi = findFloat(m, id);
  if (fi < 0) return m;
  const r = cells(rect);
  const f = m.floating[fi]!;
  if (!f.auto && f.x === r.x && f.y === r.y && f.w === r.w && f.h === r.h) return m;
  const out = copy(m);
  out.floating[fi] = { id, ...r };
  return out;
}

/** Brings a floating pane to the front (no-op when docked or already in front). */
export function raisePane(m: LayoutModel, id: PaneId): LayoutModel {
  const fi = findFloat(m, id);
  if (fi < 0 || fi === m.floating.length - 1) return m;
  const out = copy(m);
  const [f] = out.floating.splice(fi, 1) as [FloatPane];
  out.floating.push(f);
  return out;
}

/** Which edges a floating-pane resize handle moves: any of n, s, e, w. */
export type ResizeEdges = string;

/**
 * The rectangle after dragging the `edges` of `r` by `dx` × `dy` cells:
 * whole cells, at least `min`, inside `cols` × `rows`. The opposite edges
 * stay put.
 */
export function resizeRect(
  r: Rect,
  edges: ResizeEdges,
  dx: number,
  dy: number,
  min: { w: number; h: number },
  cols: number,
  rows: number,
): Rect {
  let { x, y, w, h } = r;
  if (edges.includes('e')) w = clamp(r.w + Math.round(dx), min.w, cols - r.x);
  if (edges.includes('w')) {
    const right = r.x + r.w;
    x = clamp(r.x + Math.round(dx), 0, right - min.w);
    w = right - x;
  }
  if (edges.includes('s')) h = clamp(r.h + Math.round(dy), min.h, rows - r.y);
  if (edges.includes('n')) {
    const bottom = r.y + r.h;
    y = clamp(r.y + Math.round(dy), 0, bottom - min.h);
    h = bottom - y;
  }
  return { x, y, w, h };
}

/** Sets the width (left/right) or height (top/bottom) of track `track` of `dock` in cells (≥ 1). */
export function setTrackSize(m: LayoutModel, dock: DockId, track: number, size: number): LayoutModel {
  const t = m.docks[dock].tracks[track];
  const s = Math.max(1, Math.round(size));
  if (!t || t.size === s) return m;
  const out = copy(m);
  out.docks[dock].tracks[track]!.size = s;
  return out;
}

/**
 * Moves the boundary between two shown tracks of `dock` by `delta` cells
 * (positive: track `a` grows, `b` shrinks; ADR 0179 "Resizing"). `a.size`
 * and `b.size` are their current shown sizes; both stay at or above their
 * minimum (`min`, the shown track's `TrackBox.min`, ADR 0065; default the
 * dock's track minimum) and their sum stays constant, so the game pane
 * keeps its size. Both tracks are written with the result.
 */
export function shiftTracks(
  m: LayoutModel,
  dock: DockId,
  a: { track: number; size: number; min?: number },
  b: { track: number; size: number; min?: number },
  delta: number,
): LayoutModel {
  const tracks = m.docks[dock].tracks;
  if (!tracks[a.track] || !tracks[b.track] || a.track === b.track) return m;
  const minA = a.min ?? trackMin(dock);
  const minB = b.min ?? trackMin(dock);
  const total = a.size + b.size;
  const na = Math.max(minA, Math.min(total - minB, a.size + Math.round(delta)));
  const nb = total - na;
  if (na < minA || nb < minB) return m;
  if (tracks[a.track]!.size === na && tracks[b.track]!.size === nb) return m;
  const out = copy(m);
  out.docks[dock].tracks[a.track]!.size = na;
  out.docks[dock].tracks[b.track]!.size = nb;
  return out;
}

/**
 * Moves the boundary between two shown parts of the split at `at` of
 * `dock` by `delta` cells (positive: part `a` grows, `b` shrinks; ADR
 * 0179 "Resizing"). `shown` lists every shown part of the split with its
 * shown size across the dock and its minimum (`PartBox`; default the
 * dock's track minimum); `a` and `b` are two of them, by model part
 * index. Both stay at or above their minimum and their sum stays
 * constant. The weights written are cells: every shown part gets its
 * shown size (the two with the shift), so later rounding is stable, and a
 * part that is not shown has its weight scaled into the same unit, so it
 * comes back at the share it had.
 */
export function shiftParts(
  m: LayoutModel,
  dock: DockId,
  at: { track: number; item: number },
  shown: readonly { part: number; size: number; min?: number }[],
  a: number,
  b: number,
  delta: number,
): LayoutModel {
  const it = m.docks[dock].tracks[at.track]?.items[at.item];
  const pa = shown.find((s) => s.part === a);
  const pb = shown.find((s) => s.part === b);
  if (!it || !isSplit(it) || !pa || !pb || a === b) return m;
  if (shown.some((s) => !it.parts[s.part])) return m;
  const minA = pa.min ?? trackMin(dock);
  const minB = pb.min ?? trackMin(dock);
  const total = pa.size + pb.size;
  const na = Math.max(minA, Math.min(total - minB, pa.size + Math.round(delta)));
  const nb = total - na;
  if (na < minA || nb < minB) return m;
  const cellsShown = shown.reduce((n, s) => n + s.size, 0);
  const weightShown = shown.reduce((n, s) => n + it.parts[s.part]!.weight, 0);
  const unit = weightShown > 0 ? cellsShown / weightShown : 1;
  const out = copy(m);
  const parts = (out.docks[dock].tracks[at.track]!.items[at.item] as DockSplit).parts;
  parts.forEach((p, i) => {
    const s = shown.find((x) => x.part === i);
    p.weight = Math.max(1, Math.round(i === a ? na : i === b ? nb : s ? s.size : p.weight * unit));
  });
  return JSON.stringify(out) === JSON.stringify(m) ? m : out;
}

/**
 * The sizes of a dock's tracks scaled to `total` cells in all (ADR 0179
 * "Resizing", the dock's edge toward the game): each in proportion to its
 * `size` (its size at the start of the drag), in whole cells, the
 * rounding spread so the sum is `total` exactly (`shareCells`), each at
 * or above its `min`. A `fixed` track (a bar: only bare script panes, ADR
 * 0065) keeps its size. A `total` under what the minimums and the fixed
 * tracks need gives exactly that.
 */
export function scaleSizes(tracks: readonly { size: number; min?: number; fixed?: boolean }[], total: number): number[] {
  const free = tracks.map((t, i) => ({ t, i })).filter((x) => !x.t.fixed);
  const fixed = tracks.reduce((n, t) => n + (t.fixed ? t.size : 0), 0);
  const mins = free.map((x) => Math.max(1, x.t.min ?? 1));
  const least = mins.reduce((n, v) => n + v, 0);
  const shares = shareCells(Math.max(least, Math.round(total) - fixed), free.map((x) => x.t.size), mins);
  const out = tracks.map((t) => t.size);
  free.forEach((x, k) => (out[x.i] = shares[k]!));
  return out;
}

/**
 * Scales the shown tracks of `dock` to `total` cells across in all
 * (`scaleSizes`): `tracks` lists them by model index with the size each
 * showed at the start of the drag, its minimum (`TrackBox.min`; default
 * the dock's track minimum) and whether it is fixed (a bar). Tracks that
 * are not listed (none of their panes is shown) keep their stored size.
 * The parts of a split follow by their weights.
 */
export function scaleDock(
  m: LayoutModel,
  dock: DockId,
  tracks: readonly { track: number; size: number; min?: number; fixed?: boolean }[],
  total: number,
): LayoutModel {
  const known = tracks.filter((t) => m.docks[dock].tracks[t.track]);
  const sizes = scaleSizes(known.map((t) => ({ size: t.size, min: t.min ?? trackMin(dock), fixed: t.fixed })), total);
  if (known.every((t, k) => m.docks[dock].tracks[t.track]!.size === sizes[k])) return m;
  const out = copy(m);
  known.forEach((t, k) => (out.docks[dock].tracks[t.track]!.size = sizes[k]!));
  return out;
}

/** The dock entry of docked pane `id` in `m`, with its dock, or null. */
function entryOf(m: LayoutModel, id: PaneId): { dock: DockId; pane: DockPane } | null {
  const at = findPane(m, id);
  if (!at) return null;
  return { dock: at.dock, pane: (stackList(m.docks[at.dock], stackOf(at)) as DockItem[])[at.index] as DockPane };
}

/**
 * Sets the desired content size of the given panes (drag end of a resize
 * between panes). Values are clamped to the pane's minimum in its dock.
 */
export function setDesired(m: LayoutModel, sizes: Partial<Record<PaneId, number>>): LayoutModel {
  const out = copy(m);
  let changed = false;
  for (const [id, v] of Object.entries(sizes) as [PaneId, number][]) {
    const e = entryOf(out, id);
    if (!e) continue;
    const d = Math.max(minContent(id, e.dock), Math.round(v));
    if (e.pane.desired !== d) {
      e.pane.desired = d;
      changed = true;
    }
  }
  return changed ? out : m;
}

/**
 * Moves the boundary between two neighbouring shown panes by `delta` cells
 * (positive: `a` grows, `b` shrinks). `a` and `b` are their current content
 * sizes; the result keeps both at or above their minimums and their sum
 * constant. Returns the new content sizes.
 */
export function shiftBoundary(
  a: { id: PaneId; size: number },
  b: { id: PaneId; size: number },
  dock: DockId,
  delta: number,
): { a: number; b: number } {
  const minA = minContent(a.id, dock);
  const minB = minContent(b.id, dock);
  const total = a.size + b.size;
  const na = Math.max(minA, Math.min(total - minB, a.size + Math.round(delta)));
  return { a: na, b: total - na };
}

/**
 * Moves a boundary of a track's stack that has a split on one side or on
 * both (ADR 0179; a span stack and the lanes in ADR 0067) by `delta`
 * cells along the dock: every pane of `before` (the panes that end at the
 * boundary: one pane, or the last shown pane of every shown part of a
 * split) grows by `delta` and every pane of `after` (those that begin at
 * it) shrinks by it (negative: the other way). All sizes are the current
 * content sizes; the shift is clamped so every pane keeps its minimum.
 * Returns the new content sizes by pane id (`setDesired` input). The
 * caller freezes the track's other panes at their shown sizes first, so
 * the rest of the track stays put.
 */
export function shiftSplitBoundary(
  before: readonly { id: PaneId; size: number }[],
  after: readonly { id: PaneId; size: number }[],
  dock: DockId,
  delta: number,
): Partial<Record<PaneId, number>> {
  let d = Math.round(delta);
  for (const b of before) d = Math.max(minContent(b.id, dock) - b.size, d);
  for (const a of after) d = Math.min(a.size - minContent(a.id, dock), d);
  const out: Partial<Record<PaneId, number>> = {};
  for (const b of before) out[b.id] = b.size + d;
  for (const a of after) out[a.id] = a.size - d;
  return out;
}

/**
 * The settings patch that switches `id` on or off (`on` absent: toggles).
 * The whole entry is written, so a script pane without one gets the defaults.
 */
export function togglePatch(
  panes: Readonly<PaneSettingsMap>,
  id: PaneId,
  on?: boolean,
): { panes: Partial<Record<PaneId, PaneSettings>> } {
  const cur = paneSettingsOf(panes, id);
  return { panes: { [id]: { ...cur, on: on ?? !cur.on } } };
}

/** The tint after `c` in the Options grid order, Purple wrapping to Plain (the pane's colour button, ADR 0095). */
export function nextPaneColor(c: PaneColor): PaneColor {
  return PANE_COLORS[(PANE_COLORS.indexOf(c) + 1) % PANE_COLORS.length]!;
}

/** What a pane's hover buttons change (ADR 0095). */
export type PaneLook = 'color' | 'border' | 'glass';

/**
 * The settings patch a pane's hover button gives (ADR 0095): the next
 * tint, or the border or glass background flipped. The whole entry is
 * written, like `togglePatch`, so a script pane without one gets the
 * defaults with the change.
 */
export function lookPatch(
  panes: Readonly<PaneSettingsMap>,
  id: PaneId,
  what: PaneLook,
): { panes: Partial<Record<PaneId, PaneSettings>> } {
  const cur = paneSettingsOf(panes, id);
  const next =
    what === 'color' ? { ...cur, color: nextPaneColor(cur.color) } : what === 'border' ? { ...cur, border: !cur.border } : { ...cur, glass: !cur.glass };
  return { panes: { [id]: next } };
}


/** Where a script pane goes when it is created for the first time (ADR 0053). */
export interface ScriptPanePlace {
  /** A dock, or `float` for an automatic float. */
  dock: DockId | 'float';
  /** Wanted content rows (a side dock, a float). */
  rows: number;
  /** Wanted content columns (the top/bottom dock, a float). */
  cols: number;
  /**
   * Framed (default true); written to the pane's settings entry at first
   * placement (ADR 0065). `false` also makes the pane bare in a dock (no
   * heading row, ADR 0178), which sizes its own track.
   */
  border?: boolean;
  /**
   * `own` (the Lua name, from the lanes of ADR 0064): a new track of its
   * own at the dock's screen edge (track 0, ADR 0179), as wide (left/right:
   * `cols`) or high (top/bottom: `rows`) as the pane plus its docked chrome
   * (ADR 0065, ADR 0178: the insets across a side dock, the heading row
   * across the top/bottom dock). Ignored for a float.
   */
  lane?: 'own';
}

/**
 * `m` with script pane `id` placed per `place` when it has no place yet
 * (first creation): as the last item of track 0 of the dock (created at
 * the dock's default size when the dock is empty) with `rows` (left/right)
 * or `cols` (top/bottom) as its desired size, or as an `auto` float of
 * `rows` × `cols` content cells. With `lane: 'own'` it gets a new track 0
 * of its own instead, sized to the pane (ADR 0065). Returns `m` when `id`
 * is already placed.
 */
export function placeScriptPane(m: LayoutModel, id: PaneId, place: ScriptPanePlace): LayoutModel {
  if (findPane(m, id) || findFloat(m, id) >= 0) return m;
  const out = copy(m);
  const rows = Math.max(1, Math.round(place.rows));
  const cols = Math.max(1, Math.round(place.cols));
  if (place.dock === 'float') {
    // Behind panes the user floats, like the map's first float.
    out.floating.unshift({ id, x: 0, y: 0, w: cols + FRAME_CELLS, h: rows + FRAME_CELLS, auto: true });
    return out;
  }
  const side = isSideDock(place.dock);
  const entry = { id, desired: Math.max(minContent(id, place.dock), side ? rows : cols) };
  if (place.lane === 'own') {
    const titled = place.border ?? true;
    const size = (side ? cols : rows) + dockedChrome(id, place.dock, !titled).cross;
    out.docks[place.dock].tracks.unshift({ size: Math.max(paneCrossMin(id, place.dock, titled), size), items: [entry] });
    return out;
  }
  appendToDock(out.docks, place.dock, entry);
  return out;
}

/**
 * `m` with the size docked pane `id` asks for (`pane:wantSize`, ADR 0065):
 * in a side dock `rows` becomes its desired rows; in the top/bottom dock
 * `rows` sets its track's height (plus the heading row when `titled`, ADR
 * 0178; false for a bare pane) only when it is alone in the track (ADR
 * 0179: otherwise the height is its neighbours' too), and `cols`, when
 * given, its desired columns. A floating pane, an unknown one or a
 * request that changes nothing returns `m`.
 */
export function wantPaneSize(m: LayoutModel, id: PaneId, rows: number, cols: number | undefined, titled: boolean): LayoutModel {
  const at = findPane(m, id);
  if (!at) return m;
  if (isSideDock(at.dock)) return setDesired(m, { [id]: rows });
  let out = m;
  if (aloneInTrack(m, at)) {
    const size = Math.max(paneCrossMin(id, at.dock, titled), Math.round(rows) + dockedChrome(id, at.dock, !titled).cross);
    out = setTrackSize(out, at.dock, at.track, size);
  }
  if (cols !== undefined) out = setDesired(out, { [id]: cols });
  return out;
}
