// What a drag in a dock does, as the web client's cockpit has it
// (src/layout/cockpit.ts, ADR 0179): where a dropped pane lands and which
// boundary is under the pointer. Pure: cells in, a layout out.

import { DOCK_GAP, type DockBox, FLOAT_STANDARD_H, FLOAT_STANDARD_W, GAME_MIN_COLS, GAME_MIN_ROWS, INPUT_ROWS, type LayoutResult, type PaneBox, type PartBox, type Rect, type SplitBox, type TrackBox, clampFloat, floatMin, inputFitsGameColumn, isSideDock, paneCrossMin } from '../../src/layout/allocate';
import { edgeBandCells, gameStripReach, paneZone } from '../../src/layout/drop-zones';
import { aloneInTrack, findPane, floatPane, isNoopNewPart, isNoopNewTrack, movePane, moveToNewPart, moveToNewTrack, scaleDock, setDesired, setTrackSize, shiftBoundary, shiftParts, shiftSplitBoundary, shiftTracks, splitPane } from '../../src/layout/model';
import { type DockId, type LayoutModel, type PaneId, defaultDockSize, isScriptPaneId } from '../../src/layout/types';

/** Cells at a side of the screen that open a hidden dock; the top one's rows. */
const EDGE = 2;
const TOP_EDGE = 0.5;

const has = (r: Rect, x: number, y: number): boolean => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
const lowIsEdge = (d: DockId): boolean => d === 'left' || d === 'top';
const across = (d: DockId, r: Rect): number => (isSideDock(d) ? r.w : r.h);
/** A track of only a script's panes without a heading: a bar (ADR 0065). */
const isBar = (t: TrackBox, r: LayoutResult): boolean => t.panes.every((id) => isScriptPaneId(id) && r.panes.some((p) => p.id === id && p.docked?.head === 0));

export interface Drop {
  layout: LayoutModel;
  id: PaneId;
  x: number;
  y: number;
  /** The pressed place from the pane's corner. */
  grab: { x: number; y: number };
  /** Shift: it floats wherever it is. */
  float: boolean;
  /** It has a heading in a dock. */
  titled: boolean;
  /** A cell in px. */
  cell: { w: number; h: number };
  barCells: number;
  /** With a frame when it floats. */
  framed: boolean;
}

/** The layout after the drop; the same one when nothing changes. */
export function dropPane(r: LayoutResult, d: Drop): LayoutModel {
  if (r.tooSmall) return d.layout;
  return (d.float ? null : docked(r, d)) ?? floated(r, d);
}

function floated(r: LayoutResult, d: Drop): LayoutModel {
  const box = r.panes.find((p) => p.id === d.id);
  const keep = box?.dock === 'float' ? box.rect : null;
  const size = keep ? { w: keep.w, h: keep.h } : { w: FLOAT_STANDARD_W, h: FLOAT_STANDARD_H };
  const [x, y] = [Math.floor(d.x) - Math.floor(Math.min(d.grab.x, size.w - 1)), Math.floor(d.y) - Math.floor(Math.min(d.grab.y, size.h - 1))];
  return floatPane(d.layout, d.id, clampFloat({ x, y, ...size }, floatMin(d.id, d.framed), r.cols, r.rows));
}

/** Null: over no dock, so it floats. */
function docked(r: LayoutResult, { layout, id, x, y, titled, cell, barCells }: Drop): LayoutModel | null {
  const least = (dock: DockId): number => paneCrossMin(id, dock, titled);
  /** A new track's size: the default, less when the game has no room; null when the pane does not fit. */
  const fresh = (dock: DockId): number | null => {
    const size = Math.min(defaultDockSize(dock), isSideDock(dock) ? r.game.w - GAME_MIN_COLS : r.game.h - GAME_MIN_ROWS);
    return size < least(dock) ? null : size;
  };
  const newTrack = (dock: DockBox, where: 'edge' | 'game'): LayoutModel | null => {
    const at = where === 'edge' ? dock.tracks[0]!.index : dock.tracks.at(-1)!.index + 1;
    if (isNoopNewTrack(layout, id, dock.id, at)) return null;
    const from = findPane(layout, id);
    const own = from && from.dock === dock.id && aloneInTrack(layout, from) ? layout.docks[dock.id].tracks[from.track]!.size : null;
    const size = own ?? fresh(dock.id);
    return size === null ? null : moveToNewTrack(layout, id, dock.id, at, size);
  };
  const newPart = (dock: DockId, t: TrackBox, sp: SplitBox, part: PartBox, toward: 'edge' | 'game'): LayoutModel | null => {
    const need = sp.parts.reduce((n, q) => n + (q.panes.length === 1 && q.panes[0] === id ? 0 : q.min), 0);
    if (across(dock, sp.rect) - need < least(dock)) return null;
    const [where, at] = [{ track: t.index, item: sp.item }, toward === 'edge' ? part.index : part.index + 1];
    return isNoopNewPart(layout, id, dock, where, at) ? null : moveToNewPart(layout, id, dock, where, at);
  };
  const split = (dock: DockId, t: TrackBox, b: PaneBox): LayoutModel | null => {
    if (b.id === id || across(dock, t.rect) < paneCrossMin(b.id, dock, b.docked?.head !== 0) + least(dock)) return null;
    return splitPane(layout, id, b.id, 'game');
  };
  /** A split's first and last row put the pane before and after it. */
  const strip = (dock: DockId, t: TrackBox, sp: SplitBox, px: number, py: number): LayoutModel | null => {
    const entries = t.splits.length + r.panes.filter((p) => p.dock === dock && p.track === t.index && p.part === null).length;
    if (sp.parts.length < 2 && entries < 2) return null;
    const side = isSideDock(dock);
    const depth = side ? 1 : Math.max(1, Math.min(3, Math.floor(sp.rect.w / 10)));
    const pos = side ? py - sp.rect.y : px - sp.rect.x;
    const item = pos < depth ? sp.item : pos >= (side ? sp.rect.h : sp.rect.w) - depth ? sp.item + 1 : null;
    const to = item === null ? layout : movePane(layout, id, dock, { track: t.index }, item);
    return to === layout ? null : to;
  };
  const overTrack = (dock: DockBox, t: TrackBox, px: number, py: number): LayoutModel => {
    const did = dock.id;
    const b = r.panes.find((p) => p.dock === did && p.track === t.index && has(p.rect, px, py));
    // (Nearest edge in px: cells are higher than they are wide.)
    const zone = (sides: { game: boolean; edge: boolean }) => paneZone(px * cell.w, py * cell.h, { x: b!.rect.x * cell.w, y: b!.rect.y * cell.h, w: b!.rect.w * cell.w, h: b!.rect.h * cell.h }, did, sides);
    const sp = t.splits.find((q) => has(q.rect, px, py));
    const st = sp && strip(did, t, sp, px, py);
    if (st) return st;
    if (!b) return layout;
    const part = sp?.parts.find((q) => q.index === b.part);
    if (sp && part) {
      const z = zone({ game: true, edge: !(t === dock.tracks[0] && part === sp.parts[0]) });
      const to = z === 'game' || z === 'edge' ? newPart(did, t, sp, part, z) : null;
      if (to) return to;
    } else if (zone({ game: true, edge: false }) === 'game') {
      const to = split(did, t, b);
      if (to) return to;
    }
    const after = zone({ game: false, edge: false }) === 'after';
    return movePane(layout, id, did, b.part === null ? { track: t.index } : { track: t.index, item: b.item, part: b.part }, b.index + (after ? 1 : 0));
  };
  const overDock = (dock: DockBox, px: number, py: number): LayoutModel => {
    const [did, d, first] = [dock.id, dock.rect, dock.tracks[0]!];
    if (titled && isBar(first, r) && has(first.rect, px, py)) {
      // A bar's track stays the bar's: the next one in, or a new one inside it.
      const n = dock.tracks[1]?.rect;
      if (n) return overTrack(dock, dock.tracks[1]!, Math.max(n.x, Math.min(n.x + n.w - 0.5, px)), Math.max(n.y, Math.min(n.y + n.h - 0.5, py)));
      const size = fresh(did);
      return size === null ? layout : moveToNewTrack(layout, id, did, first.index + 1, size);
    }
    const from = did === 'left' ? px - d.x : did === 'right' ? d.x + d.w - px : did === 'top' ? py - d.y : d.y + d.h - py;
    const nt = from < edgeBandCells(did, across(did, d)) ? newTrack(dock, 'edge') : null;
    if (nt) return nt;
    const t = dock.tracks.find((q) => has(q.rect, px, py));
    return t ? overTrack(dock, t, px, py) : layout;
  };

  const docks = Object.values(r.docks);
  const over = docks.find((k) => has(k.rect, x, y));
  if (over) return overDock(over, x, y);
  for (const dock of docks) {
    const { x: l, y: t, w, h } = dock.rect;
    const reach = DOCK_GAP + gameStripReach(dock.id);
    const area = { left: { x: l + w, y: t, w: reach, h }, right: { x: l - reach, y: t, w: reach, h }, top: { x: l, y: t + h, w, h: reach }, bottom: { x: l, y: t - reach, w, h: reach } }[dock.id];
    const to = has(area, x, y) ? newTrack(dock, 'game') : null;
    if (to) return to;
  }
  // The sides of the screen: a hidden dock opens, a shown one takes the pane at its nearest place.
  const leftEnd = r.input.y + r.input.h;
  const under = r.docks.right ? r.inputSpan === 'screen' : !inputFitsGameColumn(r.game.w - defaultDockSize('right') - DOCK_GAP, barCells);
  const side: DockId | null =
    y < 0 || y >= r.rows ? null
    : x < EDGE && y < leftEnd ? 'left'
    : x >= r.cols - EDGE && y < (under ? r.input.y : leftEnd) ? 'right'
    : y < TOP_EDGE && x >= r.game.x && x < r.game.x + r.game.w ? 'top'
    : y >= r.rows - EDGE ? 'bottom'
    : null;
  if (!side) return null;
  const shown = r.docks[side];
  if (shown) {
    const s = shown.rect;
    return overDock(shown, Math.max(s.x, Math.min(s.x + s.w - 0.01, x)), Math.max(s.y, Math.min(s.y + s.h - 0.01, y)));
  }
  if (r.collapsed.includes(side)) return null;
  return setTrackSize(movePane(layout, id, side, { track: 0 }, layout.docks[side].tracks[0]?.items.length ?? 0), side, 0, defaultDockSize(side));
}

/** A boundary the mouse can take. */
export interface Boundary {
  /** Along x (its cursor is ↔) or along y. */
  axis: 'x' | 'y';
  dock: DockId;
  /** What lights up: a line in cells, or null for the dock's whole edge toward the game. */
  line: Rect | null;
  /** The layout when it has moved so many cells. */
  moved(m: LayoutModel, by: number): LayoutModel;
}

/** The boundary at a place: a dock's edge, or between two tracks, parts, panes or splits. */
export function boundaryAt(r: LayoutResult, x: number, y: number): Boundary | null {
  if (r.tooSmall) return null;
  for (const dock of Object.values(r.docks)) {
    const { id: did, rect: d, tracks } = dock;
    const side = isSideDock(did);
    /** The place across the dock and along it. */
    const [p, q] = side ? [x, y] : [y, x];
    const [lo, len] = side ? [d.y, d.h] : [d.x, d.w];
    if (q < lo || q >= lo + len) continue;
    const sign = lowIsEdge(did) ? 1 : -1;
    const cross = (b: Rect): number => across(did, b);
    const low = (b: Rect): number => (side ? b.x : b.y);
    /** The side of a box that faces the game, and a line there. */
    const inner = (b: Rect): number => low(b) + (lowIsEdge(did) ? cross(b) : 0);
    const upright = (b: Rect): Rect => (side ? { x: inner(b), y: b.y, w: 0, h: b.h } : { x: b.x, y: inner(b), w: b.w, h: 0 });
    // The dock's edge: the gap cell between it and the game takes the drag too.
    const edge = inner(d);
    if (lowIsEdge(did) ? p >= edge - 0.3 && p < edge + 1 : p >= edge - 1 && p < edge + 0.3) {
      const sizes = tracks.map((t) => ({ track: t.index, size: cross(t.rect), min: t.min, fixed: isBar(t, r) }));
      if (sizes.every((t) => t.fixed)) sizes.at(-1)!.fixed = false;
      const least = sizes.reduce((n, t) => n + (t.fixed ? t.size : t.min), 0);
      const other = r.docks[{ left: 'right', right: 'left', top: 'bottom', bottom: 'top' }[did] as DockId];
      const taken = other ? cross(other.rect) + DOCK_GAP : 0;
      const most = (side ? r.cols - GAME_MIN_COLS : r.rows - INPUT_ROWS - GAME_MIN_ROWS) - DOCK_GAP - taken;
      return {
        axis: side ? 'x' : 'y', dock: did, line: null,
        moved: (m, by) => (most < least ? m : scaleDock(m, did, sizes, Math.max(least, Math.min(most, cross(d) + sign * Math.round(by))))),
      };
    }
    const near = (at: number, v: number): boolean => Math.abs(v - at) <= 0.3;
    for (let i = 1; i < tracks.length; i++) {
      const [a, b] = [tracks[i - 1]!, tracks[i]!];
      if (!near(inner(a.rect), p)) continue;
      const of = (t: TrackBox) => ({ track: t.index, size: cross(t.rect), min: t.min });
      return { axis: side ? 'x' : 'y', dock: did, line: upright(a.rect), moved: (m, by) => shiftTracks(m, did, of(a), of(b), sign * by) };
    }
    const t = tracks.find((k) => has(k.rect, x, y));
    if (!t) continue;
    const own = r.panes.filter((k) => k.dock === did && k.track === t.index);
    const long = (b: PaneBox): { id: PaneId; size: number } => ({ id: b.id, size: side ? b.content.h : b.content.w });
    const start = (b: Rect): number => (side ? b.y : b.x);
    const flat = (area: Rect, b: Rect): Rect => (side ? { x: area.x, y: b.y, w: area.w, h: 0 } : { x: b.x, y: area.y, w: 0, h: area.h });
    // Every pane of the track at its shown size, so only the touched ones move.
    const frozen = (m: LayoutModel, sizes: Partial<Record<PaneId, number>>): LayoutModel => setDesired(m, { ...Object.fromEntries(own.map((b) => [b.id, long(b).size])), ...sizes });
    const between = (stack: PaneBox[], area: Rect): Boundary | null => {
      for (let i = 1; i < stack.length; i++) {
        const [a, b] = [stack[i - 1]!, stack[i]!];
        if (!near(start(b.rect), q)) continue;
        return {
          axis: side ? 'y' : 'x', dock: did, line: flat(area, b.rect),
          moved: (m, by) => {
            const s = shiftBoundary(long(a), long(b), did, by);
            return frozen(m, { [a.id]: s.a, [b.id]: s.b });
          },
        };
      }
      return null;
    };
    // Between an item and the next, one of them a split.
    const items = [...own.filter((b) => b.part === null).map((b) => ({ item: b.item, rect: b.rect, parts: [[b]] })), ...t.splits.map((s) => ({ item: s.item, rect: s.rect, parts: s.parts.map((k) => own.filter((b) => b.item === s.item && b.part === k.index)) }))].sort((a, b) => a.item - b.item);
    for (let i = 1; i < items.length; i++) {
      const [a, b] = [items[i - 1]!, items[i]!];
      if (!near(start(b.rect), q)) continue;
      return {
        axis: side ? 'y' : 'x', dock: did, line: flat(t.rect, b.rect),
        moved: (m, by) => frozen(m, shiftSplitBoundary(a.parts.map((k) => long(k.at(-1)!)), b.parts.map((k) => long(k[0]!)), did, by)),
      };
    }
    const sp = t.splits.find((s) => has(s.rect, x, y));
    if (!sp) continue;
    for (let i = 1; i < sp.parts.length; i++) {
      const [a, b] = [sp.parts[i - 1]!, sp.parts[i]!];
      if (!near(inner(a.rect), p)) continue;
      const shown = sp.parts.map((k) => ({ part: k.index, size: cross(k.rect), min: k.min }));
      return { axis: side ? 'x' : 'y', dock: did, line: upright(a.rect), moved: (m, by) => shiftParts(m, did, { track: t.index, item: sp.item }, shown, a.index, b.index, sign * by) };
    }
    const part = sp.parts.find((k) => has(k.rect, x, y));
    const hit = part && between(own.filter((b) => b.item === sp.item && b.part === part.index), part.rect);
    if (hit) return hit;
  }
  return null;
}
