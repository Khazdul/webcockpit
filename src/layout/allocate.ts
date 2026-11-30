// Layout allocation (ADR 0010 "Docking", ADR 0012, Inv §2.1 "Heights").
//
// A pure function from the layout model, the pane toggles and the viewport
// (in cells) to rectangles in cells. No DOM: src/layout/cockpit.ts turns
// the result into pixels once per frame.
//
// Screen (C × R cells; ADR 0101, ADR 0102). The input row's extent
// depends on the room left to type (`inputSpan`). Wide: the typing field
// gets at least INPUT_TYPE_MIN cells beside the bar in the game column, so
// the input row stays in the game column and the right dock runs down like
// the left one (`inputSpan` = `game`):
//
//   +------+--+----------------------+--+---------+
//   | left |  |   top dock           |  |  right  |
//   | dock |g +----------------------+g |  dock   |
//   |      |a |      (gap row)       |a |         |
//   |      |p |        game          |p |         |
//   |      |  +----------------------+  |         |
//   |      |  | input    clock … bar |  |         |
//   +------+--+----------------------+--+---------+
//   |            (gap row)                        |
//   |     bottom dock, full screen width          |
//   +---------------------------------------------+
//
// Narrow: fewer than INPUT_TYPE_MIN cells; the input row runs on under the
// right gap column and the right dock to the screen edge, and the right
// dock ends above it (`inputSpan` = `screen`, ADR 0101):
//
//   +------+--+----------------------+--+---------+
//   | left |  |   top dock           |  |  right  |
//   | dock |g +----------------------+g |  dock   |
//   |      |a |      (gap row)       |a |         |
//   |      |p |        game          |p |         |
//   |      |  +----------------------+--+---------+
//   |      |  | input row      clock … menu bar   |
//   +------+--+-----------------------------------+
//   |            (gap row)                        |
//   |     bottom dock, full screen width          |
//   +---------------------------------------------+
//
// - The top dock sits between the side docks (and their gap columns),
//   above the game pane, as wide as it.
// - The input row (1 row: the input field, the notices, the clock or the
//   menu bar at its right end) starts at the game pane's left edge. The
//   case is decided from the wide geometry alone: the typing field there
//   is the game column's width less the prompt `> ` and the bar
//   (`barCells`, ADR 0099); transient notices do not count. It does not
//   depend on itself, so it cannot oscillate. Without a shown right dock
//   the two cases are the same (`game`). The game pane keeps its width in
//   both; only the narrow case's input row is wider than it.
// - The right dock runs from the top down to the gap row above the bottom
//   dock (wide) or to just above the input row (narrow).
// - The left dock runs from the top down to the gap row above the bottom
//   dock, beside the input row (to the bottom of the screen without a
//   bottom dock).
// - The bottom dock spans the whole screen width, under the side docks
//   (the left one, and the right one in the wide case) and the input row.
// - One gap cell separates the game column (and the input row) from each
//   side dock; one gap row separates the top dock from the game pane and
//   the input row and the side docks from the bottom dock. In the narrow
//   case the input row sits directly under the game pane and the right
//   dock. Panes inside a dock touch. Since ADR 0178 the gap is the dock's
//   *edge cell*: the edge strip toward the game is drawn in it
//   (src/layout/dock-frame.ts). In the narrow case the right dock's last
//   row is its edge row toward the input row (`DockBox.edgeRow`): its
//   panes get one row less.
// - Docked chrome (ADR 0178): a docked pane has no lantern frame. It has
//   DOCK_HEAD_ROWS heading row at the top of its rect (none for a *bare*
//   script pane, `AllocateInput.bare`), and its content is inset half a
//   cell left and right (the map takes no inset). See `dockedChrome` and
//   `PaneBox.docked` for the exact contract. Floating panes keep the frame.
// - Heights: the game pane keeps GAME_MIN_ROWS, so the right dock is
//   always at least that high (plus the top dock and its gap row); a side
//   dock loses the bottom dock with its gap row, and in the narrow case
//   the right dock the input row too. A side dock too short for its
//   panes drops them in DROP_ORDER like any track; one pane at its
//   minimum always fits, so a shown side dock is never empty.
// - Each dock is a list of tracks (ADR 0179; lanes in ADR 0064), from the
//   screen edge inward: columns of a side dock, rows of the top/bottom
//   dock. A side dock with two tracks (track 0 at the screen edge):
//
//     +----------------+--+---------+---------+
//     |      game      |g | track 1 | track 0 |
//     |                |a | (inner) | (outer) |
//
//   Tracks in a dock touch (no gap). A track takes part only if one of its
//   panes is shown, and then at its stored size whether all its panes are
//   shown or not; it is at least as wide as its shown panes need (each
//   pane's `paneCrossMin`, a split the sum of its shown parts' minimums:
//   SIDE_DOCK_MIN in a side dock; in the top/bottom dock the dock minimum
//   for a built-in pane, else a script pane's minimum rows plus the
//   heading, so a bare script pane can be a 1-row track; ADR 0065, 0178).
//   A dock is as wide (high) as the sum of its shown tracks.
// - Along a track its items are stacked. A pane gets its `desired` content
//   size if everything fits, the leftover going to the highest-priority
//   pane; otherwise Character is reserved first and the rest scale between
//   minimum and desired; if even the minimums do not fit, panes are dropped
//   in order (`allocateAxis`). A docked pane adds its chrome
//   (`dockedChrome`): its heading row along a side dock, its two half-cell
//   insets (one cell) along the top/bottom dock. A framed floating pane
//   adds two cells on each axis.
// - Splits (ADR 0179; lanes with spans in ADR 0067): an item of a track
//   can be a split, two or more parts side by side across the track, each
//   a stack of panes. In a side dock, and in the top/bottom dock:
//
//     +-----------------+        +------+-----------------+------+
//     |      pane       |        | pane |     part 1      | pane |
//     +--------+--------+        |      +-----------------+      |
//     | part 1 | part 0 |        |      |     part 0      |      |
//     +--------+--------+        +------+-----------------+------+
//     |      pane       |
//     +-----------------+
//
//   Along the track a split is a pseudo item whose minimum and desired
//   size are the largest of its parts' sums; each part is then split along
//   the split's length. Across the track the parts that have a shown pane
//   share the track's whole width in proportion to their weights
//   (`shareCells`), each at least its minimum; a part with no shown pane
//   takes no room, and a split with no shown pane is left out of the stack.
// - Narrow collapse: a side dock (all its tracks) is hidden when the game
//   pane would get fewer than GAME_MIN_COLS columns. With `squeezeSides`
//   (the log player's Apps, whose window may be a phone's width: the
//   shared replay in its frame) a side dock first gives up columns down to
//   its minimum, its tracks from the inside as a dragged dock, the right
//   dock first; it collapses only when its minimum does not fit either.
//   Without it the Map alone (50 columns) collapsed in a 60-column replay:
//   stage 65 feedback round 2. The model is
//   untouched, so the dock comes back as soon as the window is wide enough
//   again. A top/bottom dock that must shrink takes rows from its inner
//   tracks first, each down to its minimum, and collapses when its tracks
//   cannot all get their minimum.
// - Floating panes (ADR 0014) lie over everything else (the game pane, the
//   input line and the docks) and do not change the docked allocation.
//   Each is clamped into the window (shrunk if the window is smaller than
//   it) on every layout; the model keeps the stored rectangle.
// - Narrow collapse frees the side dock's width for the game column; the
//   input row starts at the game pane's left edge and spans at least the
//   game column, so it gets the freed width too. The input row's case is
//   decided after the collapse, from the game column that is left.
// - Below MIN_VIEW_COLS × MIN_VIEW_ROWS the result is `tooSmall`.
// - Script panes (ADR 0053) take part only while they are `present` (their
//   script runs and has created them); otherwise they take no space and
//   are not `hidden` either. Among the panes of a dock they get the
//   leftover last and are dropped right after the map.

import {
  type BuiltinPaneId,
  DEFAULT_SIDE_DOCK_SIZE,
  type DockId,
  type LayoutModel,
  type PaneId,
  STATS_FLOAT,
  defaultPaneRows,
  dockPanes,
  isBuiltinPaneId,
  isSplit,
} from './types';

/** Smallest game pane (Inv §2.1 MAIN_MIN; ADR 0010). */
export const GAME_MIN_COLS = 30;
export const GAME_MIN_ROWS = 5;
/** Below this the "Window too small" screen replaces the view (Inv §2.1). */
export const MIN_VIEW_COLS = 60;
export const MIN_VIEW_ROWS = 18;
/** Cells a (floating pane's) lantern frame adds on each axis (top+bottom rows or left+right columns). */
export const FRAME_CELLS = 2;
/**
 * The edge cell: the gap between the game column and a side dock, the top
 * dock and the game pane, or the input row and side docks and the bottom
 * dock (ADR 0101, ADR 0102). Since ADR 0178 the dock's edge strip toward
 * the game is drawn in it.
 */
export const DOCK_GAP = 1;
/** Heading rows of a docked pane (ADR 0178): its title row, the grip. A bare script pane has none. */
export const DOCK_HEAD_ROWS = 1;
/** Cells the two half-cell insets of a docked pane's content add across its width (ADR 0178); the map has none. */
export const DOCK_INSET_CELLS = 1;
/** Narrowest side dock and lowest top/bottom dock (cells, frame included). */
export const SIDE_DOCK_MIN = 10;
export const BOTTOM_DOCK_MIN = 3;
export const TOP_DOCK_MIN = 3;

/** Smallest track (or part of a split) of `dock` for the built-in panes: SIDE_DOCK_MIN, TOP_DOCK_MIN or BOTTOM_DOCK_MIN. */
export function trackMin(dock: DockId): number {
  return dock === 'top' ? TOP_DOCK_MIN : dock === 'bottom' ? BOTTOM_DOCK_MIN : SIDE_DOCK_MIN;
}
/** Rows of the input line. */
export const INPUT_ROWS = 1;
/** Cells of the input row's prompt `> ` (src/ui/input-pane.ts). */
export const INPUT_PROMPT_CELLS = 2;
/**
 * Fewest cells the typing field keeps beside the bar for the input row to
 * stay in the game column, the right dock running down beside it (ADR
 * 0102). With fewer the input row runs under the right dock (ADR 0101).
 */
export const INPUT_TYPE_MIN = 50;

/**
 * Whether an input row as wide as a `gameCols` game column leaves at least
 * INPUT_TYPE_MIN cells to type beside a `barCells` bar (ADR 0102): the
 * wide case, the input row in the game column.
 */
export function inputFitsGameColumn(gameCols: number, barCells: number): boolean {
  return gameCols - INPUT_PROMPT_CELLS - barCells >= INPUT_TYPE_MIN;
}

/** Minimum content rows in a side dock (Inv §2.1 "Heights"). */
export const MIN_ROWS: Readonly<Record<BuiltinPaneId, number>> = {
  character: 3,
  timers: 1,
  group: 1,
  comm: 1,
  ui: 1,
  map: 3,
  statistics: 3,
};
/** Minimum content rows of a script pane in a side dock (ADR 0053). */
export const SCRIPT_MIN_ROWS = 1;

/** Minimum content rows of `id` in a side dock. */
export function minRows(id: PaneId): number {
  return isBuiltinPaneId(id) ? MIN_ROWS[id] : SCRIPT_MIN_ROWS;
}

/** Minimum content columns in the top/bottom dock (ADR 0012). */
export const MIN_COLS = 8;
/** Desired content columns of a pane that enters the top/bottom dock (ADR 0012). */
export const DEFAULT_BOTTOM_DESIRED = 30;

/** Who gets the leftover cells first (Inv §2.1); script panes after these, in stack order. */
export const LEFTOVER_PRIORITY: readonly BuiltinPaneId[] = ['map', 'ui', 'character', 'comm', 'timers', 'group', 'statistics'];
/**
 * Who is dropped first when even the minimums do not fit (Inv §2.1; the map
 * first, ADR 0020). Script panes go right after the map, the last in the
 * stack first (ADR 0053); Statistics after them (ADR 0109).
 */
export const DROP_ORDER: readonly BuiltinPaneId[] = ['map', 'statistics', 'group', 'timers', 'comm', 'character', 'ui'];

/**
 * The ids of `live` by leftover priority: the built-in order, then script
 * panes in stack order. An item with `rankAs` (a split's region, ADR 0179)
 * ranks as that pane.
 */
function leftoverOrder(live: readonly { id: PaneId; rankAs?: PaneId }[]): PaneId[] {
  const n = LEFTOVER_PRIORITY.length;
  const rank = (i: { id: PaneId; rankAs?: PaneId }, k: number): number => {
    const r = i.rankAs ?? i.id;
    return isBuiltinPaneId(r) ? LEFTOVER_PRIORITY.indexOf(r) : n + k;
  };
  return live
    .map((i, k) => ({ id: i.id, r: rank(i, k) }))
    .sort((a, b) => a.r - b.r)
    .map((x) => x.id);
}

/** The next pane of `live` to drop (DROP_ORDER); a region item is never one. */
function dropVictim(live: readonly { id: PaneId; region?: boolean }[]): PaneId {
  const panes = live.filter((i) => !i.region);
  if (panes.some((i) => i.id === 'map')) return 'map';
  for (let k = panes.length - 1; k >= 0; k--) if (!isBuiltinPaneId(panes[k]!.id)) return panes[k]!.id;
  return DROP_ORDER.find((id) => panes.some((i) => i.id === id))!;
}

/** True for the docks that stack panes vertically (left, right). */
export const isSideDock = (d: DockId): boolean => d === 'left' || d === 'right';

/**
 * The chrome of pane `id` docked in `dock` (ADR 0178), in cells:
 *
 * - `head`: heading rows at the top of its rect, DOCK_HEAD_ROWS, or 0 for
 *   a bare script pane;
 * - `inset`: its content is inset half a cell left and right (together
 *   DOCK_INSET_CELLS); false for the map, whose body is the whole width;
 * - `along`, `cross`: the cells the chrome adds along the dock's axis
 *   (`AxisItem.frame`) and across it (to a track's size): a side dock
 *   stacks vertically, so along is the heading and across the insets; the
 *   top/bottom dock the other way round.
 */
export function dockedChrome(id: PaneId, dock: DockId, bare: boolean): { head: 0 | 1; inset: boolean; along: number; cross: number } {
  const head: 0 | 1 = bare ? 0 : DOCK_HEAD_ROWS;
  const inset = id !== 'map';
  const w = inset ? DOCK_INSET_CELLS : 0;
  return isSideDock(dock) ? { head, inset, along: head, cross: w } : { head, inset, along: w, cross: head };
}

/**
 * The smallest size across `dock` (a track's or part's width or height, chrome included)
 * that pane `id` needs (ADR 0065, ADR 0178): SIDE_DOCK_MIN in a side dock;
 * in the top/bottom dock the dock minimum for a built-in pane, and a
 * script pane's minimum rows plus its heading (none for a bare pane: a
 * 1-row track). `titled` is false for a bare pane (`AllocateInput.bare`).
 */
export function paneCrossMin(id: PaneId, dock: DockId, titled: boolean): number {
  if (isSideDock(dock)) return SIDE_DOCK_MIN;
  if (isBuiltinPaneId(id)) return trackMin(dock);
  return SCRIPT_MIN_ROWS + (titled ? DOCK_HEAD_ROWS : 0);
}

/** Minimum content size of `id` along the axis of `dock`. */
export function minContent(id: PaneId, dock: DockId): number {
  return isSideDock(dock) ? minRows(id) : MIN_COLS;
}

/** Smallest floating pane (outer cells): the frame plus the pane's minimum content. */
export function floatMin(id: PaneId, framed: boolean): { w: number; h: number } {
  const f = framed ? FRAME_CELLS : 0;
  return { w: MIN_COLS + f, h: minRows(id) + f };
}

/**
 * Outer size (frame included) a docked pane gets when it is dragged out to
 * float (ADR 0014 amendment); clamped to the window. A floating pane that
 * is moved keeps its size.
 */
export const FLOAT_STANDARD_W = 36;
export const FLOAT_STANDARD_H = 14;

/** Size of a pane that starts floating without a shown rectangle to copy (settings migration). */
export function defaultFloatSize(id: PaneId): { w: number; h: number } {
  if (id === 'statistics') return { ...STATS_FLOAT };
  return { w: DEFAULT_SIDE_DOCK_SIZE, h: defaultPaneRows(id) + FRAME_CELLS };
}

/**
 * Default spot of a floating pane whose placement is not chosen yet
 * (`FloatPane.auto`, ADR 0020): the top-right corner of the game pane,
 * `w` × `h` of the window (the owner's MMapper position; size ADR 0023,
 * width 25 % → 21 % in ADR 0078).
 */
export const AUTO_FLOAT = { w: 0.21, h: 0.27 } as const;

/** The rectangle of an `auto` floating pane over `game` in a `cols` × `rows` window (before clamping). */
export function autoFloatRect(game: Rect, cols: number, rows: number): Rect {
  const w = Math.round(cols * AUTO_FLOAT.w);
  const h = Math.round(rows * AUTO_FLOAT.h);
  return { x: game.x + game.w - w, y: game.y, w, h };
}

/** The Statistics pane's `auto` float's gap to the game pane's top and right edges, in cells (ADR 0183). */
export const STATS_AUTO_INSET = { x: 3, y: 1 } as const;

/**
 * The rectangle of the Statistics pane's `auto` float (ADR 0109, ADR
 * 0183): its stored size cut to the game pane, near its top right corner
 * (`STATS_AUTO_INSET` in from the edges while the game pane has room).
 */
export function statsAutoFloatRect(game: Rect, size: { w: number; h: number }): Rect {
  const w = Math.max(1, Math.min(size.w, game.w));
  const h = Math.max(1, Math.min(size.h, game.h));
  const dx = Math.min(STATS_AUTO_INSET.x, game.w - w);
  const dy = Math.min(STATS_AUTO_INSET.y, game.h - h);
  return { x: game.x + game.w - w - dx, y: game.y + dy, w, h };
}

/** The rectangle of a built-in pane's `auto` float: the map's corner, or Statistics' (ADR 0183). */
function builtinAutoRect(id: PaneId, g: { w: number; h: number }, game: Rect, cols: number, rows: number): Rect {
  return id === 'statistics' ? statsAutoFloatRect(game, g) : autoFloatRect(game, cols, rows);
}

/**
 * The rectangle of a script pane's `auto` float (ADR 0053): its stored
 * size, at the top-right corner of the game pane, or just left of the
 * map's auto rectangle (`beside`) when that is shown, so the two do not
 * cover each other.
 */
export function scriptAutoFloatRect(game: Rect, size: { w: number; h: number }, beside: Rect | null): Rect {
  const right = beside ? beside.x : game.x + game.w;
  return { x: Math.max(game.x, right - size.w), y: game.y, w: size.w, h: size.h };
}

/**
 * The rectangle of an `auto` float placed under the float `above` (ADR
 * 0078, `FloatPane.below`): as wide as it, left-aligned, its top frame
 * touching `above`'s bottom frame, `h` rows high.
 */
export function floatBelow(above: Rect, h: number): Rect {
  return { x: above.x, y: above.y + above.h, w: above.w, h };
}

/**
 * The rectangle a floating pane shows at in a `cols` × `rows` area: at
 * least `min`, at most the area, moved inside it.
 */
export function clampFloat(r: Rect, min: { w: number; h: number }, cols: number, rows: number): Rect {
  const w = Math.max(1, Math.min(cols, Math.max(min.w, Math.round(r.w))));
  const h = Math.max(1, Math.min(rows, Math.max(min.h, Math.round(r.h))));
  const x = Math.max(0, Math.min(cols - w, Math.round(r.x)));
  const y = Math.max(0, Math.min(rows - h, Math.round(r.y)));
  return { x, y, w, h };
}

// ------------------------------------------------------------------ axis

export interface AxisItem {
  id: PaneId;
  /** Wanted content cells. */
  desired: number;
  /** Minimum content cells. */
  min: number;
  /** Cells the chrome adds along the axis (a docked pane's `dockedChrome(...).along`). */
  frame: number;
  /** A split's region (ADR 0179): never reserved, never dropped. */
  region?: boolean;
  /** Ranks for the leftover as this pane (a region: its highest-priority member). */
  rankAs?: PaneId;
}

export interface AxisResult {
  /** Content cells per surviving pane, in input order. */
  sizes: { id: PaneId; size: number }[];
  /** Panes that did not fit even at their minimum (DROP_ORDER). */
  dropped: PaneId[];
  /**
   * `fit`: every pane got at least its desired size. `scaled`: some got
   * less. `empty`: no pane survived.
   */
  mode: 'fit' | 'scaled' | 'empty';
}

const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);

/**
 * Splits `length` cells among `items` (Inv §2.1 "Heights"). The sizes plus
 * frames fill `length` exactly unless nothing survives.
 */
export function allocateAxis(items: readonly AxisItem[], length: number): AxisResult {
  const norm = items.map((it) => ({ ...it, desired: Math.max(it.min, Math.round(it.desired)) }));
  let live = norm;
  const dropped: PaneId[] = [];
  while (live.length > 0 && sum(live.map((i) => i.min + i.frame)) > length) {
    const victim = dropVictim(live);
    dropped.push(victim);
    live = live.filter((i) => i.id !== victim);
  }
  if (live.length === 0) return { sizes: [], dropped, mode: 'empty' };

  const size = new Map<PaneId, number>();
  const frames = sum(live.map((i) => i.frame));
  const wanted = sum(live.map((i) => i.desired)) + frames;
  const byPriority = leftoverOrder(live);

  if (wanted <= length) {
    for (const i of live) size.set(i.id, i.desired);
    const top = byPriority[0]!;
    size.set(top, size.get(top)! + (length - wanted));
    return { sizes: live.map((i) => ({ id: i.id, size: size.get(i.id)! })), dropped, mode: 'fit' };
  }

  // Character reserved first (ADR 0137 in Cockpit), if that leaves the
  // others their minimums; the rest scale between minimum and desired.
  // Script panes ask for a definite size (createPane rows/cols) and are
  // reserved the same way after Character, in stack order (ADR 0053 P2):
  // scaled against the built-ins' even share (EVEN_SHARE_DESIRED) they
  // would get a row or two.
  let scaled = live;
  let avail = length - frames;
  const reserve = [
    ...live.filter((i) => i.id === 'character'),
    ...live.filter((i) => !isBuiltinPaneId(i.id) && !i.region),
  ];
  for (const r of reserve) {
    if (scaled.length < 2) break;
    const othersMin = sum(scaled.filter((i) => i !== r).map((i) => i.min));
    if (r.desired + othersMin <= avail) {
      size.set(r.id, r.desired);
      scaled = scaled.filter((i) => i !== r);
      avail -= r.desired;
    }
  }
  const mins = sum(scaled.map((i) => i.min));
  const span = sum(scaled.map((i) => i.desired - i.min));
  const extra = avail - mins; // 0 ≤ extra < span here
  let given = 0;
  for (const i of scaled) {
    const e = span > 0 ? Math.floor(((i.desired - i.min) * extra) / span) : 0;
    size.set(i.id, i.min + e);
    given += e;
  }
  // Rounding remainder: one cell each, by priority, never past desired.
  let rest = extra - given;
  while (rest > 0) {
    let moved = false;
    for (const id of byPriority) {
      const it = scaled.find((i) => i.id === id);
      if (!it || rest === 0) continue;
      if (size.get(id)! < it.desired) {
        size.set(id, size.get(id)! + 1);
        rest--;
        moved = true;
      }
    }
    if (!moved) {
      const top = byPriority[0]!;
      size.set(top, size.get(top)! + rest);
      rest = 0;
    }
  }
  return { sizes: live.map((i) => ({ id: i.id, size: size.get(i.id)! })), dropped, mode: 'scaled' };
}

// ---------------------------------------------------------------- screen

/** A rectangle in cells. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PaneToggle {
  on: boolean;
  /** The lantern frame of a floating pane. A docked pane ignores it (ADR 0178; see `AllocateInput.bare`). */
  border: boolean;
}

export interface AllocateInput {
  layout: LayoutModel;
  /** Toggles by pane id; a script pane without an entry is on and framed. */
  panes: Readonly<Partial<Record<PaneId, PaneToggle>>>;
  /**
   * Script panes whose script runs and has created them (ADR 0053). Other
   * script panes in the layout take no space. Absent: none.
   */
  present?: ReadonlySet<PaneId>;
  /** Viewport in whole cells. */
  cols: number;
  rows: number;
  /**
   * Cells the input row keeps at its right end for the menu bar or the
   * clock strip (ADR 0099), whole cells; transient notices do not count.
   * It decides the input row's case (ADR 0102). Absent: 0.
   */
  barCells?: number;
  /**
   * A side dock too wide for the window gives up columns, down to its
   * minimum, before it collapses (the log player and the shared replay,
   * whose window can be a phone's width: see the file header). Absent:
   * the narrow collapse alone, as in the game.
   */
  squeezeSides?: boolean;
  /**
   * Script panes that are *bare* in a dock (ADR 0178, ADR 0065): their
   * script called `createPane` with `border = false` on this run. A bare
   * docked pane has no heading row. Independent of the stored
   * `PaneToggle.border`, which affects only floating panes.
   *
   * Absent (interim, until the cockpit passes the runtime flag; stage 82
   * part A3): the script panes whose stored border is off, the reading
   * before ADR 0178, so a bar stays one row. Pass a set, empty for none,
   * to get the ADR 0178 rule.
   */
  bare?: ReadonlySet<PaneId>;
}

/**
 * How a docked pane is drawn (ADR 0178), in cells. The pane's `rect` is
 * its slot; its `content` is the rect less `head` rows at the top and, when
 * `inset`, one column less wide (`content.x` = `rect.x`, `content.w` =
 * `rect.w - 1`): the DOM shifts the content right by the left half-cell
 * inset in px (`dockInset` in dock-frame.ts), so the two half insets add
 * up to the one cell. Without `inset` (the map) the content is the rect's
 * full width.
 */
export interface DockedChrome {
  /** Heading rows at the top of the rect: DOCK_HEAD_ROWS, or 0 for a bare script pane. */
  head: 0 | 1;
  /** Half-cell insets left and right (true for every pane but the map). */
  inset: boolean;
}

export interface PaneBox {
  id: PaneId;
  /** The dock, or `float` for a floating pane. */
  dock: DockId | 'float';
  /** Index of the track in the dock's model `tracks` (0 for a floating pane). */
  track: number;
  /** Index in the track's items of the pane itself or of the split that holds it (0 for a floating pane). */
  item: number;
  /** Index of its part in that split, or null for a pane that is an item itself (and for a floating pane). */
  part: number | null;
  /** Index of the pane in its model stack (the track's items, the part's panes, or `floating`: its z-order). */
  index: number;
  /** Outer rectangle (frame or docked chrome included). */
  rect: Rect;
  /**
   * Content rectangle: a floating pane's rect minus the frame; a docked
   * pane's rect minus its heading row and, when inset, one column (see
   * `DockedChrome`).
   */
  content: Rect;
  /** The pane wears the lantern frame: a floating pane with its border on. Always false when docked. */
  framed: boolean;
  /** Set for a docked pane (absent for a floating one): its chrome (ADR 0178). */
  docked?: DockedChrome;
}

/** A shown part of a split (ADR 0179). */
export interface PartBox {
  /** Index of the part in the split's model `parts`. */
  index: number;
  rect: Rect;
  /** Shown panes in order. */
  panes: PaneId[];
  /** `fit` or `scaled` (see AxisResult). */
  mode: 'fit' | 'scaled';
  /** Its smallest size across the dock: the largest `paneCrossMin` of its shown panes. */
  min: number;
}

/** A shown split of a track (ADR 0179): at least one of its parts is shown. */
export interface SplitBox {
  /** Index of the split in the track's model `items`. */
  item: number;
  /** The whole split: the track's full width (side dock) or height (top/bottom), its length along the track. */
  rect: Rect;
  /** Shown parts in model order (from the screen edge inward). */
  parts: PartBox[];
}

/** A shown track of a dock (ADR 0179). */
export interface TrackBox {
  /** Index of the track in the dock's model `tracks`. */
  index: number;
  rect: Rect;
  /** Shown panes in order: item by item, a split's panes part by part. */
  panes: PaneId[];
  /** `fit` or `scaled`: the split of the track's stack along the dock (panes and splits together). */
  mode: 'fit' | 'scaled';
  /** Its smallest size across the dock: what its shown panes need (ADR 0065). */
  min: number;
  /** Its shown splits, in stack order. */
  splits: SplitBox[];
}

export interface DockBox {
  id: DockId;
  /** The whole dock: its shown tracks. */
  rect: Rect;
  /** Shown panes in order: track by track from the screen edge, each in stack order. */
  panes: PaneId[];
  /** `scaled` if any track or part is (see AxisResult). */
  mode: 'fit' | 'scaled';
  /** Shown tracks in model order (from the screen edge inward). */
  tracks: TrackBox[];
  /**
   * The right dock in the narrow case (`inputSpan` = `screen`) only: its
   * last row, under `rect`, as wide as it, which holds the edge strip
   * toward the input row (ADR 0178). Its panes lie in `rect`, one row
   * shorter than the dock. Absent otherwise.
   */
  edgeRow?: Rect;
}

export interface LayoutResult {
  cols: number;
  rows: number;
  /** The viewport is below MIN_VIEW_COLS × MIN_VIEW_ROWS; nothing else is laid out. */
  tooSmall: boolean;
  game: Rect;
  /**
   * The input row, from the game pane's left edge: across the game column
   * (`inputSpan` = `game`) or on under the right dock to the screen's right
   * edge (`screen`; ADR 0101, ADR 0102).
   */
  input: Rect;
  /**
   * The input row's case (ADR 0102). `game`: it spans the game column and
   * the right dock runs down to the bottom dock's gap row (or the screen
   * bottom); also without a shown right dock. `screen`: it runs under the
   * right dock to the screen edge, and the right dock ends above it.
   */
  inputSpan: 'game' | 'screen';
  /** Shown docks only. */
  docks: Partial<Record<DockId, DockBox>>;
  /** Docks with panes switched on that are hidden for lack of space. */
  collapsed: DockId[];
  /**
   * Shown panes, dock by dock (left, right, top, bottom), track by track
   * from the screen edge inward, in stack order (a split's panes part by
   * part), then the floating panes bottom to top.
   */
  panes: PaneBox[];
  /** Panes switched on but not shown: dropped by allocation or in a collapsed dock. */
  hidden: PaneId[];
}

const EMPTY: Rect = { x: 0, y: 0, w: 0, h: 0 };
const DEFAULT_TOGGLE: PaneToggle = { on: true, border: true };

/** The toggles of `id`, or null when it takes no part (off, or a script pane not present). */
function shownToggle(input: AllocateInput, id: PaneId): PaneToggle | null {
  const builtin = isBuiltinPaneId(id);
  if (!builtin && !input.present?.has(id)) return null;
  const t = input.panes[id] ?? (builtin ? null : DEFAULT_TOGGLE);
  return t?.on ? t : null;
}

/** Pane `id` is bare in a dock (`AllocateInput.bare`; script panes only). */
function isBare(input: AllocateInput, id: PaneId): boolean {
  if (isBuiltinPaneId(id)) return false;
  if (input.bare) return input.bare.has(id);
  return input.panes[id]?.border === false;
}

/** A part of a split that takes part in allocation: at least one pane shown. */
interface PartItems {
  /** Index in the split's model `parts`. */
  index: number;
  weight: number;
  /** Smallest size across the dock: the largest `paneCrossMin` of its shown panes. */
  min: number;
  items: AxisItem[];
}

/** One entry of a track's stack that takes part: a shown pane, or a split with a shown part. */
type StackItems = { item: number; pane: AxisItem; parts?: undefined } | { item: number; pane?: undefined; parts: PartItems[] };

/** A track that takes part in allocation: at least one pane shown (ADR 0179). */
interface TrackItems {
  /** Index in the dock's model `tracks`. */
  index: number;
  /** Wanted size across the dock's axis: the stored size, at least `min`. */
  size: number;
  /** Smallest size across the dock's axis: what its shown panes need (ADR 0065). */
  min: number;
  stack: StackItems[];
}

/** The shown tracks of a dock; its wanted and smallest size across. */
interface DockItems {
  tracks: TrackItems[];
  /** Wanted size across the dock. */
  size: number;
  /** Smallest size across the dock. */
  min: number;
}

function dockItems(input: AllocateInput, dock: DockId): DockItems {
  const tracks: TrackItems[] = [];
  input.layout.docks[dock].tracks.forEach((track, index) => {
    const axis = (list: readonly { id: PaneId; desired: number }[]): { items: AxisItem[]; min: number } => {
      const items: AxisItem[] = [];
      let min = 0;
      for (const p of list) {
        if (!shownToggle(input, p.id)) continue;
        const bare = isBare(input, p.id);
        items.push({ id: p.id, desired: p.desired, min: minContent(p.id, dock), frame: dockedChrome(p.id, dock, bare).along });
        min = Math.max(min, paneCrossMin(p.id, dock, !bare));
      }
      return { items, min };
    };
    const stack: StackItems[] = [];
    let min = 0;
    track.items.forEach((it, item) => {
      if (!isSplit(it)) {
        const a = axis([it]);
        if (a.items.length === 0) return;
        stack.push({ item, pane: a.items[0]! });
        min = Math.max(min, a.min);
        return;
      }
      const parts: PartItems[] = [];
      it.parts.forEach((part, k) => {
        const a = axis(part.panes);
        if (a.items.length > 0) parts.push({ index: k, weight: part.weight, min: a.min, items: a.items });
      });
      if (parts.length === 0) return;
      stack.push({ item, parts });
      min = Math.max(min, sum(parts.map((x) => x.min)));
    });
    if (stack.length > 0) tracks.push({ index, size: Math.max(min, track.size), min, stack });
  });
  return { tracks, size: sum(tracks.map((t) => t.size)), min: sum(tracks.map((t) => t.min)) };
}

/** The pseudo id of the split at `item` in the split along its track (ADR 0179). */
const regionId = (item: number): PaneId => `~region/${item}` as PaneId;

/**
 * Shrinks `sizes` (track sizes from the screen edge inward) to `total`
 * cells: the inner tracks give up cells first, each down to its own
 * minimum in `mins` (ADR 0065).
 */
export function shrinkTracks(sizes: number[], total: number, mins: readonly number[]): number[] {
  const out = [...sizes];
  let excess = sum(out) - total;
  for (let k = out.length - 1; k >= 0 && excess > 0; k--) {
    const give = Math.max(0, Math.min(excess, out[k]! - (mins[k] ?? 0)));
    out[k] = out[k]! - give;
    excess -= give;
  }
  return out;
}

/**
 * Shares `total` whole cells in proportion to `weights` (ADR 0179: the
 * parts of a split by their weights, a dock's tracks by their sizes), each
 * share at least its minimum in `mins`. The shares sum to `total` exactly.
 *
 * Every share starts at its minimum and the cells left are handed out one
 * at a time, each to the share that is furthest behind its proportion
 * (the largest `weight / (2 × cells + 1)`: the Sainte-Laguë divisor rule;
 * the earlier share on a tie). So weights that sum to the total give the
 * weights themselves, a share whose proportion is under its minimum keeps
 * the minimum while the others share the rest, and one cell more in
 * `total` is one cell more for exactly one share and never a cell less
 * for another: a dragged edge moves no boundary backward.
 *
 * When `total` is less than the minimums' sum the later shares give up
 * cells first (as `shrinkTracks`), so the sum still holds.
 */
export function shareCells(total: number, weights: readonly number[], mins: readonly number[] = []): number[] {
  const n = weights.length;
  const out = weights.map((_, i) => Math.max(0, Math.round(mins[i] ?? 0)));
  if (n === 0) return out;
  const all = Math.max(0, Math.round(total));
  let rest = all - sum(out);
  if (rest <= 0) return shrinkTracks(out, all, []);
  let w = weights.map((x) => (Number.isFinite(x) && x > 0 ? x : 0));
  if (w.every((x) => x === 0)) w = w.map(() => 1);
  for (; rest > 0; rest--) {
    let best = 0;
    let top = -1;
    for (let i = 0; i < n; i++) {
      const q = w[i]! / (2 * out[i]! + 1);
      // A relative margin, so two equal proportions tie whatever the float says.
      if (q > top * (1 + 1e-12)) {
        top = q;
        best = i;
      }
    }
    out[best]!++;
  }
  return out;
}

/** Lays out the whole screen (see the file header). */
export function allocate(input: AllocateInput): LayoutResult {
  const cols = Math.max(0, Math.floor(input.cols));
  const rows = Math.max(0, Math.floor(input.rows));
  const res: LayoutResult = {
    cols,
    rows,
    tooSmall: false,
    game: EMPTY,
    input: { x: 0, y: Math.max(0, rows - INPUT_ROWS), w: cols, h: Math.min(rows, INPUT_ROWS) },
    inputSpan: 'game',
    docks: {},
    collapsed: [],
    panes: [],
    hidden: [],
  };
  if (cols < MIN_VIEW_COLS || rows < MIN_VIEW_ROWS) {
    res.tooSmall = true;
    res.game = { x: 0, y: 0, w: cols, h: Math.max(0, rows - INPUT_ROWS) };
    const all = [...Object.values(input.layout.docks).flatMap((d) => dockPanes(d)), ...input.layout.floating];
    res.hidden = all.map((p) => p.id).filter((id) => shownToggle(input, id) !== null);
    return res;
  }

  const dk: Record<DockId, DockItems> = {
    left: dockItems(input, 'left'),
    right: dockItems(input, 'right'),
    top: dockItems(input, 'top'),
    bottom: dockItems(input, 'bottom'),
  };
  const ids = (d: DockId): PaneId[] =>
    dk[d].tracks.flatMap((t) => t.stack.flatMap((e) => (e.pane ? [e.pane.id] : e.parts.flatMap((p) => p.items.map((i) => i.id)))));
  /** The dock has a shown pane. */
  const has = (d: DockId): boolean => dk[d].tracks.length > 0;
  const want = (d: DockId): number => dk[d].size;
  const need = (d: DockId, on: boolean): number => (on && has(d) ? want(d) + DOCK_GAP : 0);

  // Narrow collapse: keep both, else the right, else the left, else none.
  // Squeezing (`squeezeSides`): a dock fits when its minimum does.
  const squeeze = input.squeezeSides === true;
  const least = (d: DockId, on: boolean): number => (on && has(d) ? (squeeze ? dk[d].min : want(d)) + DOCK_GAP : 0);
  let showL = has('left');
  let showR = has('right');
  const fits = (l: boolean, r: boolean): boolean => cols - least('left', l) - least('right', r) >= GAME_MIN_COLS;
  if (!fits(showL, showR)) {
    if (showR && fits(false, true)) showL = false;
    else if (showL && fits(true, false)) showR = false;
    else showL = showR = false;
  }
  for (const [d, shown] of [['left', showL], ['right', showR]] as const) {
    if (!shown && has(d)) {
      res.collapsed.push(d);
      res.hidden.push(...ids(d));
    }
  }

  let leftW = showL ? want('left') : 0;
  let rightW = showR ? want('right') : 0;
  if (squeeze) {
    // The shown docks give up what the game pane lacks: the right first, each down to its minimum.
    let excess = need('left', showL) + need('right', showR) - (cols - GAME_MIN_COLS);
    const giveR = showR ? Math.max(0, Math.min(excess, rightW - dk.right.min)) : 0;
    rightW -= giveR;
    excess -= giveR;
    if (showL) leftW -= Math.max(0, Math.min(excess, leftW - dk.left.min));
  }
  const gx = showL ? leftW + DOCK_GAP : 0;
  const gw = cols - gx - (showR ? rightW + DOCK_GAP : 0);

  // Top and bottom docks: they shrink to keep the game pane GAME_MIN_ROWS
  // high above the input row, which is never dropped. The bottom dock is
  // sized first; if that leaves the top dock less than its minimum, the
  // bottom dock gives up rows down to its own minimum. A dock's minimum is
  // the sum of its shown tracks' minimums; a dock that still gets less is
  // collapsed. A shrunk dock takes the rows from its inner tracks first.
  const avail = rows - INPUT_ROWS - GAME_MIN_ROWS;
  const minOf = (d: DockId): number => dk[d].min;
  let bottomH = has('bottom') ? Math.min(want('bottom'), avail - DOCK_GAP) : 0;
  if (bottomH < minOf('bottom')) bottomH = 0;
  let topH = 0;
  if (has('top')) {
    topH = Math.min(want('top'), avail - DOCK_GAP - (bottomH > 0 ? bottomH + DOCK_GAP : 0));
    if (topH < minOf('top') && bottomH > 0) {
      const b = avail - 2 * DOCK_GAP - minOf('top');
      if (b >= minOf('bottom')) {
        bottomH = Math.min(bottomH, b);
        topH = Math.min(want('top'), avail - 2 * DOCK_GAP - bottomH);
      }
    }
    if (topH < minOf('top')) topH = 0;
  }
  for (const [d, h] of [['top', topH], ['bottom', bottomH]] as const) {
    if (h === 0 && has(d)) {
      res.collapsed.push(d);
      res.hidden.push(...ids(d));
    }
  }
  const gy = topH > 0 ? topH + DOCK_GAP : 0;
  const below = bottomH > 0 ? bottomH + DOCK_GAP : 0;
  res.game = { x: gx, y: gy, w: gw, h: rows - gy - INPUT_ROWS - below };
  // The input row's case (ADR 0102), from the wide geometry: the game
  // column as the input row. Too little room to type there: it runs on
  // under the right gap and the right dock to the screen edge (ADR 0101).
  const underRight = showR && !inputFitsGameColumn(gw, Math.max(0, input.barCells ?? 0));
  res.inputSpan = underRight ? 'screen' : 'game';
  res.input = { x: gx, y: rows - below - INPUT_ROWS, w: underRight ? cols - gx : gw, h: INPUT_ROWS };

  // One pane's box at `pos` along `area` (the stack's rectangle).
  const paneBox = (
    dock: DockId,
    at: { track: number; item: number; part: number | null; index: number },
    area: Rect,
    pos: number,
    id: PaneId,
    size: number,
  ): number => {
    const side = isSideDock(dock);
    const ch = dockedChrome(id, dock, isBare(input, id));
    const len = size + ch.along;
    const r: Rect = side ? { x: area.x, y: pos, w: area.w, h: len } : { x: pos, y: area.y, w: len, h: area.h };
    const iw = ch.inset ? DOCK_INSET_CELLS : 0;
    const c: Rect = { x: r.x, y: r.y + ch.head, w: Math.max(0, r.w - iw), h: Math.max(0, r.h - ch.head) };
    res.panes.push({ id, dock, ...at, rect: r, content: c, framed: false, docked: { head: ch.head, inset: ch.inset } });
    return pos + len;
  };

  // `w` cells across `rect`, `off` cells in from the dock's screen edge.
  const across = (dock: DockId, rect: Rect, off: number, w: number): Rect =>
    dock === 'left' ? { x: rect.x + off, y: rect.y, w, h: rect.h }
    : dock === 'right' ? { x: rect.x + rect.w - off - w, y: rect.y, w, h: rect.h }
    : dock === 'top' ? { x: rect.x, y: rect.y + off, w: rect.w, h: w }
    : { x: rect.x, y: rect.y + rect.h - off - w, w: rect.w, h: w };

  // A split's shown parts inside its rect `rect` (ADR 0179): they share its
  // whole width by their weights, and each is split along the rect's length.
  const placeParts = (dock: DockId, track: number, item: number, rect: Rect, parts: readonly PartItems[], box: DockBox, tb: TrackBox): void => {
    const side = isSideDock(dock);
    const sizes = shareCells(side ? rect.w : rect.h, parts.map((p) => p.weight), parts.map((p) => p.min));
    const sb: SplitBox = { item, rect, parts: [] };
    const model = input.layout.docks[dock].tracks[track]!.items[item] as { parts: { panes: { id: PaneId }[] }[] };
    let off = 0;
    parts.forEach((part, k) => {
      const pr = across(dock, rect, off, sizes[k]!);
      off += sizes[k]!;
      const ax = allocateAxis(part.items, side ? pr.h : pr.w);
      res.hidden.push(...ax.dropped);
      if (ax.mode === 'empty') return;
      const shown = ax.sizes.map((x) => x.id);
      sb.parts.push({ index: part.index, rect: pr, panes: shown, mode: ax.mode, min: part.min });
      tb.panes.push(...shown);
      if (ax.mode === 'scaled') box.mode = 'scaled';
      const list = model.parts[part.index]!.panes;
      let pos = side ? pr.y : pr.x;
      for (const { id, size } of ax.sizes) {
        pos = paneBox(dock, { track, item, part: part.index, index: list.findIndex((p) => p.id === id) }, pr, pos, id, size);
      }
    });
    if (sb.parts.length > 0) tb.splits.push(sb);
  };

  // One track inside its rect: its panes and splits are split along the
  // dock as one stack (each split a region item), then each split's parts
  // inside its region.
  const placeTrack = (dock: DockId, rect: Rect, t: TrackItems, box: DockBox): void => {
    const side = isSideDock(dock);
    const len = side ? rect.h : rect.w;
    const outer = (items: readonly AxisItem[]): number => sum(items.map((i) => i.min + i.frame));
    let stack: StackItems[] = t.stack.map((e) => (e.pane ? e : { item: e.item, parts: e.parts.map((p) => ({ ...p, items: [...p.items] })) }));
    const regionMin = (parts: readonly PartItems[]): number => Math.max(0, ...parts.map((p) => outer(p.items)));
    const need = (): number => sum(stack.map((e) => (e.pane ? e.pane.min + e.pane.frame : regionMin(e.parts))));
    // Too short for every minimum: drop from the panes and from the parts
    // that set a split's minimum (the others would free nothing).
    while (need() > len) {
      const pool = stack.flatMap((e) => {
        if (e.pane) return [e.pane];
        const rm = regionMin(e.parts);
        return rm > 0 ? e.parts.filter((p) => outer(p.items) === rm).flatMap((p) => p.items) : [];
      });
      if (pool.length === 0) break;
      const victim = dropVictim(pool);
      res.hidden.push(victim);
      stack = stack.filter((e) => e.pane?.id !== victim);
      for (const e of stack) if (e.parts) for (const p of e.parts) p.items = p.items.filter((i) => i.id !== victim);
    }
    // A part that lost every pane gives its width to the others; a split without parts leaves the stack.
    stack = stack.flatMap((e): StackItems[] => {
      if (e.pane) return [e];
      const parts = e.parts.filter((p) => p.items.length > 0);
      return parts.length > 0 ? [{ item: e.item, parts }] : [];
    });
    const items: AxisItem[] = stack.map((e) => {
      if (e.pane) return e.pane;
      return {
        id: regionId(e.item),
        min: regionMin(e.parts),
        desired: Math.max(...e.parts.map((p) => sum(p.items.map((i) => Math.max(i.min, Math.round(i.desired)) + i.frame)))),
        frame: 0,
        region: true,
        rankAs: leftoverOrder(e.parts.flatMap((p) => p.items))[0]!,
      };
    });
    const ax = allocateAxis(items, len);
    res.hidden.push(...ax.dropped);
    if (ax.mode === 'empty') return;
    if (ax.mode === 'scaled') box.mode = 'scaled';
    const tb: TrackBox = { index: t.index, rect, panes: [], mode: ax.mode, min: t.min, splits: [] };
    let pos = side ? rect.y : rect.x;
    for (const { id, size } of ax.sizes) {
      const e = stack.find((x) => (x.pane ? x.pane.id === id : regionId(x.item) === id))!;
      if (e.pane) {
        tb.panes.push(id);
        pos = paneBox(dock, { track: t.index, item: e.item, part: null, index: e.item }, rect, pos, id, size);
        continue;
      }
      const r: Rect = side ? { x: rect.x, y: pos, w: rect.w, h: size } : { x: pos, y: rect.y, w: size, h: rect.h };
      placeParts(dock, t.index, e.item, r, e.parts, box, tb);
      pos += size;
    }
    if (tb.panes.length === 0) return;
    box.tracks.push(tb);
    box.panes.push(...tb.panes);
  };

  // A dock's tracks from its screen edge inward inside `rect`.
  const place = (dock: DockId, rect: Rect): void => {
    const k = dk[dock];
    const box: DockBox = { id: dock, rect, panes: [], mode: 'fit', tracks: [] };
    const cross = isSideDock(dock) ? rect.w : rect.h;
    const sizes = shrinkTracks(k.tracks.map((t) => t.size), cross, k.tracks.map((t) => t.min));
    // More room than the tracks ask for: the innermost takes the rest.
    const short = cross - sum(sizes);
    if (short > 0 && sizes.length > 0) sizes[sizes.length - 1]! += short;
    let off = 0;
    k.tracks.forEach((t, i) => {
      placeTrack(dock, across(dock, rect, off, sizes[i]!), t, box);
      off += sizes[i]!;
    });
    if (box.tracks.length > 0) res.docks[dock] = box;
  };
  // ADR 0101, 0102: the left dock ends at the gap row above the bottom
  // dock, the right dock there too or (narrow case) above the input row;
  // the bottom dock spans the screen. In the narrow case the right dock's
  // last row is its edge row toward the input row (ADR 0178): its panes
  // get the rows above it.
  if (showL) place('left', { x: 0, y: 0, w: leftW, h: rows - below });
  if (showR) {
    const h = rows - below - (underRight ? INPUT_ROWS : 0);
    const edge = underRight ? DOCK_GAP : 0;
    place('right', { x: cols - rightW, y: 0, w: rightW, h: h - edge });
    const rd = res.docks.right;
    if (rd && edge > 0) rd.edgeRow = { x: cols - rightW, y: h - edge, w: rightW, h: edge };
  }
  if (topH > 0) place('top', { x: gx, y: 0, w: gw, h: topH });
  if (bottomH > 0) place('bottom', { x: 0, y: rows - bottomH, w: cols, h: bottomH });

  const mapAuto = input.layout.floating.some((f) => f.id === 'map' && f.auto) && shownToggle(input, 'map')
    ? clampFloat(autoFloatRect(res.game, cols, rows), floatMin('map', input.panes.map?.border ?? true), cols, rows)
    : null;
  /** The shown rectangle of a float that is not itself placed under another (ADR 0078: `below`). */
  const shownFloat = (id: PaneId): Rect | null => {
    const g = input.layout.floating.find((f) => f.id === id);
    const t = g && !g.below ? shownToggle(input, id) : null;
    if (!g || !t) return null;
    const want = !g.auto ? g : isBuiltinPaneId(id) ? builtinAutoRect(id, g, res.game, cols, rows) : scriptAutoFloatRect(res.game, g, mapAuto);
    return clampFloat(want, floatMin(id, t.border), cols, rows);
  };
  input.layout.floating.forEach((f, index) => {
    const t = shownToggle(input, f.id);
    if (!t) return;
    const framed = t.border;
    const under = f.auto && f.below ? shownFloat(f.below) : null;
    const want = !f.auto
      ? f
      : under
        ? floatBelow(under, f.h)
        : isBuiltinPaneId(f.id)
          ? builtinAutoRect(f.id, f, res.game, cols, rows)
          : scriptAutoFloatRect(res.game, f, mapAuto);
    const r = clampFloat(want, floatMin(f.id, framed), cols, rows);
    const c: Rect = framed ? { x: r.x + 1, y: r.y + 1, w: r.w - 2, h: r.h - 2 } : { ...r };
    res.panes.push({ id: f.id, dock: 'float', track: 0, item: 0, part: null, index, rect: r, content: c, framed });
  });
  return res;
}
