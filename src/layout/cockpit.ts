// Cockpit view (ADR 0010 "Docking", ADR 0012): the game pane, the docks
// with their panes and the input line, positioned absolutely in whole
// cells from `allocate()`.
//
//   .wc-cockpit
//     .wc-game          the output pane (src/ui/output-pane.ts) goes in here
//     .wc-input-slot    the input row (src/ui/input-pane.ts), under the game pane; in
//                       a narrow game column on under the right dock to the screen's
//                       right edge (ADR 0101, ADR 0102); before the panes in paint
//                       order (see the constructor)
//     .wc-dock × 0–4    the docks as one unit each (src/layout/dock-layer.ts, ADR 0178): surface,
//                       edge strips toward the game, joints, separators; before the panes
//     .wc-pane × 6      pane shells (src/panes/pane.ts; the map included), then script panes
//     .wc-handles       invisible resize handles over the gaps, lane and pane boundaries
//     .wc-drop-bar      insertion bar while a pane is dragged to a dock
//     .wc-drop-ghost    outline where a pane dragged over the game will float, or of the box a drop in a dock gives
//     .wc-too-small     "Window too small" (below 60 × 18 cells)
//     .wc-drag-shield   transparent cover with the drag cursor while a drag runs (the cockpit
//                       has `data-shield` meanwhile: layout.css hides the hover set by it)
//
// Relayout is one atomic pass per animation frame after a size change of
// the cockpit element (window resize, padding), a cell size change or a
// settings change. Game output never triggers it: the game pane has a
// fixed size and `contain: strict`, so new lines lay out only inside it.
// NAWS follows from the output pane's own ResizeObserver when the game
// pane's size changes.
//
// Pointer interaction (no animation):
// - Drag a pane by its title row (the frame's top row; with the border off,
//   the top content row) to a dock or a position in a dock. A borderless
//   script pane's top row is a soft grip (ADR 0065): its links and text
//   get the press, and it becomes a move only once the pointer travels
//   DRAG_THRESHOLD px (the click at its end is eaten then). A script
//   pane's grip cells (`pane:setGrip`, ADR 0065 round 1) on any row work
//   as the title row: the press is a move at once, never a click. The insertion
//   bar shows where it lands. Dropping on the screen edge of a dock that is
//   not shown opens that dock at its default size. The edge zones follow
//   the docks' extent (ADR 0101, ADR 0102): the left one ends at the input
//   row's bottom, the right one there too or, when the input row runs
//   under the right dock, at its top; the bottom one runs along the whole
//   bottom edge.
// - Tracks and splits (ADR 0179; lanes and spans in ADR 0064, 0067): a
//   dock is a list of tracks from the screen edge inward, columns of a
//   side dock, rows of the top/bottom dock; a track is a stack of panes
//   and splits, a split parts side by side, each a stack of panes. Where a
//   dragged pane lands (ADR 0179 "Dropping a pane", stage 83 part I2; the
//   geometry is src/layout/drop-zones.ts), for a docked and a floating
//   pane alike, as soon as the pointer is over a shown dock:
//   - Over a pane, its box is cut by the edge the pointer is nearest. Its
//     ends along the dock: the dragged pane goes into that pane's stack,
//     before it from its first half and after it from its second. Its side
//     toward the game (at most a third of it): a pane that is an item of
//     its track is split in two, the dragged pane on the game side
//     (`splitPane`); a pane in a split gets a new part beside its part
//     there. Its side toward the screen edge (a quarter), only for a pane
//     in a split whose part is not at the dock's screen edge: a new part on
//     that side. The track keeps its width in each case.
//   - The dock's band at the screen edge (two columns, a row of the bottom
//     dock, half a row of the top dock; `edgeBandCells`): a new track of
//     the dock's whole length there. The dock's edge strip toward the game
//     (its gap cell and a column, or half a row, beyond it into the game):
//     a new track at the game edge. It has the dock's default size, less
//     when the game has no room, and is no target when the pane's minimum
//     does not fit; a pane alone in a track of that dock takes its track
//     along at its size.
//   - A split's first row (side dock; the first clamp(floor(len / 10), 1,
//     3) columns in the top/bottom dock) is a strip that puts the pane
//     into the track just before the split, its last row (columns) one
//     that puts it just after.
//   - A bar track at the screen edge (only bare script panes, ADR 0065)
//     stays the bar's: a pane with a heading dropped on it joins the next
//     track in, or opens a new track just inside the bar.
//   - With Shift held the pane floats wherever it is; the key changes the
//     target at once.
//   The preview is the insertion bar (`.wc-drop-bar`, `data-kind`; in a
//   track that shows a split, among the track's own panes, track-wide and
//   `data-span`) and a dashed, tinted outline (`.wc-drop-ghost[data-kind]`)
//   of the box the pane gets: its size and place across the dock from the
//   layout after the drop, laid along the dock where the drop is now.
//   A part or track the last pane leaves is removed, and a split left
//   with one part dissolves into its track.
// - Floating panes (ADR 0014): drop a docked pane over the game area and it
//   floats there at the standard size, 36 × 14 cells (an outline shows
//   where). Drag a floating pane
//   by its title row to move it; over a dock it docks (above), with Shift
//   it stays a float there.
//   Its edges and corners resize it. Pressing on it brings it to front.
// - Hovering a pane shows a close cross (`.wc-pane-close`, " × ") in its
//   title row, one cell in from the right edge (borderless: at the edge,
//   ADR 0095 round 1); clicking it switches the
//   pane off (`panes[id].on = false`, the same as Settings). A script pane
//   made with `cross = false` has none (ADR 0084 addendum, CSS). Hovering a
//   borderless pane outlines it (ADR 0084, CSS), but not the map or a
//   script pane made with `outline = false` (addendum 2). (The name tag a
//   hover showed, ADR 0087, is gone: ADR 0095 round 3.)
// - Left of the cross, hovering shows three look buttons (`.wc-pane-btn`,
//   ADR 0095, src/layout/pane-buttons.ts): Colour steps the tint, Border
//   flips the frame, Background flips glass and clear. Like the cross they
//   take no focus and start no drag; none on a temporary pane (no
//   settings) unless it names a settings entry for its look
//   (`PaneShell.lookId`: the remote editor and viewer, ADR 0208 addendum
//   2), or where the cross is hidden. On a narrow pane the hood moves
//   left to make room for them (`PaneShell.hoverCells`); where it still
//   reaches under them they show over its right part on an iron shelf, and
//   only those that would cover its left end drop, from the left
//   (`syncLook`, ADR 0123 "Hood position and hover buttons").
// - With `onGear` (the App's settings popups, ADR 0107), the Map, Comm,
//   Timers, Group and Character panes have a Gear left of them (`GEAR_PANES`): its
//   click calls `onGear(id)`, which toggles the pane's settings popup; the
//   cockpit never imports the chrome. `markGear(id)` marks the Gear whose
//   popup is open (`data-open`). The Gear is dropped first when narrow.
// - Drag the gap between the game pane and a dock to resize the dock
//   (every track in proportion to its size at the press, a bar track
//   fixed, minimums kept, `scaleDock`; the parts of a split follow by
//   their weights), the boundary between two tracks or two parts of a
//   split (the right part of the left one's last column, or the lower part
//   of the upper one's last row) to move cells between them, or the
//   boundary between two panes of a stack (the lower part of the upper
//   pane's last row, or the right part of the left pane's last column) to
//   resize them. A boundary of a track's stack with a split on one side or
//   both moves cells between the panes that end at it and those that begin
//   at it, in every part.
// - Every drag previews live and writes the settings once, on release.
// - Grips and handles never take focus; after a drag or a click the focus
//   goes back to the input (Inv §1.3).
// - Script panes (ADR 0053) join with `addPane` while their script runs
//   and leave with `removePane`; only added ones take part in allocation
//   (`present`). Their place in the settings stays when they leave.
// - Temporary script panes (`addPane(shell, temp)`, ADR 0053 feedback
//   round 1) are never in the settings: the cockpit keeps their place and
//   on/off in memory. They float above every other pane, at their wanted
//   size where `temp.at` says (centred over the game pane by default) until
//   the user moves or resizes them, never dock, and their close cross
//   calls `temp.onClose` (the owner removes them). The surface keeps the
//   user's rectangle per device (src/layout/temp-places.ts).
//
// Phone (ADR 0136, `device().phone`, decided once at construction; a
// tablet in the phone layout has the flag too, ADR 0140): the phone's
// layout, in the live game and over a replay. `allocatePhoneGame`
// (src/layout/phone-game.ts) instead of `allocate`, and the cockpit is
// marked `data-phone-game` (the scope of src/phone/phone.css). There is no
// arranging: no grips, close crosses, float handles or resize handles, and
// pointer presses never start a drag, so nothing is written to the layout.
// The phone layer (src/phone/) draws its chrome over the cockpit and reads
// the rectangles from `phoneGameLayout`. Every pane is hidden (the game
// text and the command row only) but the map pane, which is the layer's
// map lens when it asks for one (`setPhoneLens`, ADR 0136 §4: borderless
// in a rectangle of whole cells), the one pane of the open pane strip
// (`setPhoneStrip`, §5) and Comm when it is open (`setPhoneComm`, §6),
// both borderless in the allocator's rows; temporary script panes still
// show over the game text. Ctrl/Alt+1…9 go to the strip
// (`setPhonePageKey`). The cockpit carries its own theme mark there
// (`data-ph-light` while its settings' background is light): phone.css
// keys its Paper rules on it, not on `<html data-light>`, because a
// cockpit in the run log player has the recorded theme, not the page's.
//
// The same layout over a replay (stage 55, the `phoneReplay` option): there
// is no command line. The command row's rows are kept only when the player
// docks its transport bar there (`bar`), else the game text has them.
// (The old phone layout of ADR 0075 §3, a tab strip with one view at a
// time, went with stage 55.)

import { onTitleFont } from '../panes/title-font';
import './layout.css';
import './docks.css';
import './dock-themes/iron.css';
import './dock-themes/braid.gen.css';
import './dock-themes/braid.css';
import './dock-themes/light.css';
import { type DockLayer, type DockWeather, dockLayer } from './dock-layer';
import { dockFrame, dockInset } from './dock-frame';
import { type CellSource, type PaneContext, createPaneContext } from '../panes/context';
import { PANE_FACTORIES } from '../panes/factories';
import type { PaneCell, PaneShell } from '../panes/pane';
import { onTempPlacesForgotten, saveTempPlace, tempPlace, type TempPaneAt } from './temp-places';
import { type TileCorner, originFor, tileCorner, tileRects } from './tiles';

/** Where a tiled group's place is kept (temp-places.ts). */
const groupKey = (key: string): string => `group:${key}`;
import type { SettingsStore } from '../settings';
import {
  DOCK_GAP,
  GAME_MIN_COLS,
  GAME_MIN_ROWS,
  FLOAT_STANDARD_H,
  FLOAT_STANDARD_W,
  INPUT_ROWS,
  type LayoutResult,
  MIN_VIEW_COLS,
  MIN_VIEW_ROWS,
  type DockBox,
  type PaneBox,
  type Rect,
  type PartBox,
  type SplitBox,
  type TrackBox,
  allocate,
  clampFloat,
  floatMin,
  inputFitsGameColumn,
  isSideDock,
  paneCrossMin,
} from './allocate';
import {
  aloneInTrack,
  findFloat,
  findPane,
  floatPane,
  isNoopNewPart,
  isNoopNewTrack,
  movePane,
  moveToNewPart,
  moveToNewTrack,
  raisePane,
  resizeRect,
  scaleDock,
  setDesired,
  setFloatRect,
  setTrackSize,
  shiftBoundary,
  shiftParts,
  shiftSplitBoundary,
  shiftTracks,
  splitPane,
  lookPatch,
  togglePatch,
} from './model';
import { type PaneZone, edgeBandCells, gameStripReach, paneZone } from './drop-zones';
import { type FloatHoles, floatHoles } from './float-holes';
import {
  CROSS_CELLS_BORDERLESS,
  CROSS_CELLS_FRAMED,
  DOCK_ICON,
  DOCK_LABEL,
  GEAR_ICON,
  LOOK_BUTTON_CELLS,
  LOOK_ICONS,
  type PaneButton,
  dockedButtons,
  dockedSlot,
  floatButtons,
  gearLabel,
  hasGear,
  hoverFit,
  lookButtonsFit,
  lookLabel,
  lookOn,
  lookSlot,
  paneButtons,
} from './pane-buttons';
import { type Settings, paneSettingsOf } from '../settings/types';
import { device } from '../core/device';
import { isLight } from '../theme/color';
import { PHONE_MIN_COLS, PHONE_MIN_ROWS, type PhoneGameHide, type PhoneGameLens, type PhoneGameResult, allocatePhoneGame, commMinRows, commandRows, ownKeyboardReserve, phonePaneRect } from './phone-game';
import { landscapeLayout, screenLandscape } from './phone-viewport';
import {
  type DockId,
  defaultDockSize,
  type LayoutModel,
  PANE_IDS,
  PANE_SHORT,
  type PaneId,
  type ScriptPaneId,
  type StackRef,
  isBuiltinPaneId,
  isScriptPaneId,
  isTempPaneId,
  paneScript,
} from './types';

/** A script pane on screen now (Options → Panes lists them, ADR 0053). */
export interface ScriptPaneInfo {
  id: ScriptPaneId;
  /** The script that owns it. */
  script: string;
  /** Its title (the frame label). */
  title: string;
}

export type { CellSource } from '../panes/context';

/** Where a temporary pane opens until the user moves it (`createPane{at}`). */
export type { TempPaneAt } from './temp-places';
export { TEMP_PANE_AT } from './temp-places';

/** A temporary script pane's place, kept by the cockpit (never in the settings). */
export interface TempPaneOptions {
  /** Where it opens (default centred over the game pane). */
  at?: TempPaneAt;
  /** Wanted content size in cells (centred over the game pane). */
  rows: number;
  cols: number;
  /** Outer rectangle once the user moved or resized it (null: centred). */
  rect?: Rect | null;
  /** Shown (default true). */
  on?: boolean;
  /** The user clicked its close cross. */
  onClose(): void;
  /** The user moved or resized it (`tempPane(id).rect` changed). */
  onPlace?(): void;
  /**
   * A tiled group (stage 12 round 8): the key `<script>/<group>`, and the
   * grid's columns. Members tile from `at`'s corner in opening order; a
   * drag moves the whole group and a resize sets its tile size, kept per
   * device (temp-places.ts).
   */
  group?: { key: string; cols: number };
}

/** What the cockpit keeps of a temporary pane. */
export interface TempPaneState {
  rows: number;
  cols: number;
  at: TempPaneAt;
  rect: Rect | null;
  on: boolean;
}

interface TempPane extends TempPaneState {
  onClose(): void;
  onPlace(): void;
  group: string | null;
  /** Opening order (groups tile by it; the Map order is the z-order). */
  seq: number;
  /** A grouped pane's rectangle from the last layout. */
  box: Rect | null;
}

/** A tiled group's state: its grid, and where the player put it. */
interface TempGroup {
  cols: number;
  corner: TileCorner;
  /** Tile size (outer cells): the player's, else the first member's. */
  tile: { w: number; h: number };
  /** The first tile's corner when the player moved the group. */
  origin: { x: number; y: number } | null;
  /** The last layout (for a drop). */
  laid: { cols: number; h: number } | null;
}

/** The phone's map lens as the phone layer asks for it, in CSS px (`Cockpit.setPhoneLens`). */
export interface PhoneLensPx {
  /** The lens's full diameter. */
  size: number;
  /**
   * Its least diameter (stage 52): with less room than `size` the lens
   * shrinks in whole rows down to this, and hides below it. Absent: it
   * never shrinks.
   */
  min?: number;
  /** Air above it (under the fight card, or the top edge) and right of it. */
  gapTop: number;
  gapRight: number;
  /** Landscape (stage 52c): air between the left column (or the left edge) and the lens. Absent: none. */
  gapLeft?: number;
  /** The height from the cockpit's bottom edge the lens must stay out of (the keys there). */
  clearBottom: number;
  /**
   * A height from the bottom edge the lens stays out of also where
   * `clearBottom` does not apply (landscape with our own keyboard open:
   * the hot key box, which stays while it is typed in). Absent: none.
   */
  clearAlways?: number;
}

/** A lens's box as the phone layer wants it shown, px from the cockpit's top left corner (`Cockpit.setPhoneLensFit`). */
export interface PhoneLensSpot {
  left: number;
  top: number;
  size: number;
}

/**
 * Phone game layout: the phone layer's answer for a lens the user moved or
 * resized, asked at every layout with the allocation `g`, the cell's size
 * and the cockpit's size in px: the lens's box, null (no room: hidden), or
 * undefined (not moved or resized: the allocator's place stands).
 */
/**
 * Desktop: the z-index of the map pane as a shared run's lens (stage 71,
 * ADR 0160; `Cockpit.setDeskLens`): above the floating panes (`FLOAT_Z` and
 * up), under the player's chrome (50). The lens's dressing is one above.
 */
export const DESK_LENS_Z = 40;

export type PhoneLensFit = (g: PhoneGameResult, cell: { w: number; h: number }, W: number, H: number) => PhoneLensSpot | null | undefined;

export interface CockpitOptions {
  /** Parent element; the cockpit fills it. */
  root: HTMLElement;
  settings: SettingsStore;
  cells: CellSource;
  /** Returns the focus to the input line. */
  onFocusInput?: () => void;
  /** Frame scheduler (default requestAnimationFrame). */
  requestFrame?: (cb: () => void) => void;
  /**
   * The context the side panes are built with (App passes the real one).
   * Default: `createPaneContext` with this cockpit's document, settings,
   * cells and frame scheduler. The cockpit emits `view.size` on its bus.
   */
  paneContext?: PaneContext;
  /**
   * The Gear's click on pane `id` (ADR 0107: the App toggles its settings
   * popup). Without it no pane has a Gear.
   */
  onGear?: (id: PaneId) => void;
  /**
   * The Dock button's click on docked pane `id` (ADR 0178, the owner's
   * decision 10: the App toggles the Dock popup, anchored to `button`).
   * Without it no docked pane has a Dock button.
   */
  onDock?: (id: PaneId, button: HTMLElement) => void;
  /**
   * With the phone flag: the phone's layout is mounted over a replay (the
   * run log player and Spotlights on a phone or tablet, stage 55). No
   * command line exists there. `bar` true keeps the command row's rows
   * (`commandRows`) free for the player's transport bar; false lays out no
   * command row, and the game text reaches the bottom edge. Without the
   * phone flag it does nothing.
   */
  phoneReplay?: { bar: boolean };
  /**
   * A side dock too wide for the window gives up columns before it
   * collapses (`AllocateInput.squeezeSides`): a log player App, whose
   * window may be a phone's width (the shared replay in its frame).
   */
  squeezeSides?: boolean;
}

/**
 * Where a dragged pane would land (ADR 0179 "Dropping a pane"): a place in
 * a stack of a dock, a new track of a dock, a new part of a split, a split
 * of one pane, or a floating rectangle (`rect`, outer cells). Every dock
 * target has `bar`, the insertion bar in px relative to the cockpit, and
 * `ghost`, the box the pane would get (cells; null when the drop would not
 * show it).
 */
export type DropTarget =
  | {
      kind: 'dock';
      dock: DockId;
      /** The model stack (`movePane`): a track's items or a part of a split; track 0 when the dock has no tracks yet. */
      stack: StackRef;
      /** Index in that stack (`movePane`). */
      index: number;
      /** The dock is not shown now; the drop opens it (track 0) at its default size. */
      open: boolean;
      bar: Rect;
      ghost: Rect | null;
    }
  | {
      /** A new track of the dock's whole length (`moveToNewTrack`). */
      kind: 'track';
      dock: DockId;
      /** Track position of the new track: 0 at the screen edge. */
      at: number;
      /** Its size in cells across the dock. */
      size: number;
      bar: Rect;
      ghost: Rect | null;
    }
  | {
      /** A new part of the split at `item` of `track` (`moveToNewPart`). */
      kind: 'part';
      dock: DockId;
      track: number;
      item: number;
      /** Part position of the new part: 0 toward the screen edge. */
      at: number;
      bar: Rect;
      ghost: Rect | null;
    }
  | {
      /** Pane `target`, an item of its track, becomes a split of two parts, the dragged pane on its game side (`splitPane`). */
      kind: 'split';
      dock: DockId;
      target: PaneId;
      bar: Rect;
      ghost: Rect | null;
    }
  | {
      /** Into the items of a track that shows a split (ADR 0179; the spans of ADR 0067). */
      kind: 'span';
      dock: DockId;
      track: number;
      /** Index in the track's items (`movePane`). */
      index: number;
      /** The track-wide insertion bar (px). */
      bar: Rect;
      ghost: Rect | null;
    }
  | { kind: 'float'; rect: Rect };

/**
 * Where a drop's outline lies along the dock, on the layout as it is now
 * (the dragged pane may leave a stack of the same dock, and the box it
 * gets in the layout after the drop then lies somewhere else than the
 * place the pointer is at): over the cells [`from`, `to`), or with its own
 * length from `at`, kept inside [`lo`, `hi`).
 */
type GhostFit = { from: number; to: number } | { at: number; lo: number; hi: number };

/** A dock target before its outline is known (`DropTarget` without `ghost`), with how to lay the outline. */
type DockDrop<T = Exclude<DropTarget, { kind: 'float' }>> = T extends unknown ? Omit<T, 'ghost'> & { fit?: GhostFit } : never;

/** The extent of `r` along `dock`: rows of a side dock, columns of the top and bottom docks. */
function alongOf(dock: DockId, r: Rect): { from: number; to: number } {
  return isSideDock(dock) ? { from: r.y, to: r.y + r.h } : { from: r.x, to: r.x + r.w };
}

/** The outline `g` (the box after the drop) laid along `dock` as `fit` says. */
function fitGhost(dock: DockId, g: Rect, fit: GhostFit | undefined): Rect {
  if (!fit) return g;
  const side = isSideDock(dock);
  let start: number;
  let len: number;
  if ('from' in fit) {
    start = fit.from;
    len = fit.to - fit.from;
  } else {
    len = Math.min(side ? g.h : g.w, fit.hi - fit.lo);
    start = Math.max(fit.lo, Math.min(fit.hi - len, fit.at));
  }
  return side ? { ...g, y: start, h: len } : { ...g, x: start, w: len };
}

/** The layout after pane `id` is dropped on `t` (the drop itself, and the outline's allocation). */
function applyDrop(m: LayoutModel, id: PaneId, t: DockDrop | DropTarget): LayoutModel {
  switch (t.kind) {
    case 'float':
      return floatPane(m, id, t.rect);
    case 'track':
      return moveToNewTrack(m, id, t.dock, t.at, t.size);
    case 'part':
      return moveToNewPart(m, id, t.dock, { track: t.track, item: t.item }, t.at);
    case 'split':
      return splitPane(m, id, t.target, 'game');
    case 'span':
      return movePane(m, id, t.dock, { track: t.track }, t.index);
    case 'dock': {
      const out = movePane(m, id, t.dock, t.stack, t.index);
      return t.open ? setTrackSize(out, t.dock, 0, defaultDockSize(t.dock)) : out;
    }
  }
}

/** Resize handles of a floating pane, by the edges they move. */
const FLOAT_EDGES = ['n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se'] as const;

/** Pointer travel (px) before a press on a title row becomes a drag. */
const DRAG_THRESHOLD = 4;
/** Width in cells of the screen-edge zone that opens a hidden dock. */
const EDGE_CELLS = 2;
/**
 * Height in rows of the top screen-edge zone. Panes are dragged by their
 * title row, so a deeper zone would keep a floating pane from row 0.
 */
const TOP_EDGE_ROWS = 0.5;

type Drag =
  | {
      kind: 'move';
      id: PaneId;
      pointerId: number;
      x0: number;
      y0: number;
      /** The pressed cell relative to the pane's top-left cell. */
      grab: { x: number; y: number };
      active: boolean;
      target: DropTarget | null;
      /** The pointer's last place (cockpit px) and whether Shift was down: a Shift press or release finds the target again. */
      x: number;
      y: number;
      shift: boolean;
      /**
       * A soft grip (ADR 0065): pressed on a borderless script pane's top
       * content row. Nothing is captured until the pointer moves past
       * DRAG_THRESHOLD, so a press without a move is an ordinary click.
       */
      soft?: boolean;
    }
  | {
      kind: 'float';
      id: PaneId;
      edges: string;
      pointerId: number;
      x0: number;
      y0: number;
      rect: Rect;
      min: { w: number; h: number };
      base: LayoutModel;
      /** A temporary pane: the preview goes to `tempPreview`, not the layout. */
      temp: boolean;
    }
  | {
      /**
       * The gap handle (ADR 0179 "Resizing"): every shown track scales in
       * proportion to its size at the press (`scaleDock`); a bar (only
       * bare script panes, ADR 0065) is `fixed`.
       */
      kind: 'dock';
      dock: DockId;
      tracks: { track: number; size: number; min: number; fixed: boolean }[];
      pointerId: number;
      base: LayoutModel;
    }
  | {
      /** A track boundary: cells move between `outer` and `inner` (shown sizes at the press). */
      kind: 'tracks';
      dock: DockId;
      pointerId: number;
      outer: { track: number; size: number; min: number };
      inner: { track: number; size: number; min: number };
      cell0: number;
      base: LayoutModel;
    }
  | {
      /**
       * A boundary between two parts of the split at `at` (ADR 0179): cells
       * move between part `outer` and part `inner`; `shown` is every shown
       * part with its size at the press (`shiftParts`).
       */
      kind: 'parts';
      dock: DockId;
      pointerId: number;
      at: { track: number; item: number };
      shown: { part: number; size: number; min: number }[];
      outer: number;
      inner: number;
      cell0: number;
      base: LayoutModel;
    }
  | {
      kind: 'panes';
      dock: DockId;
      pointerId: number;
      a: { id: PaneId; size: number };
      b: { id: PaneId; size: number };
      cell0: number;
      base: LayoutModel;
    }
  | {
      /**
       * A boundary of a track's stack beside a split (ADR 0179; a span
       * stack and the lanes in ADR 0067): `before` are the panes that end
       * at it, `after` those that begin at it (content sizes at the press;
       * `shiftSplitBoundary`).
       */
      kind: 'span';
      dock: DockId;
      pointerId: number;
      before: { id: PaneId; size: number }[];
      after: { id: PaneId; size: number }[];
      cell0: number;
      base: LayoutModel;
    };

export class Cockpit {
  readonly el: HTMLDivElement;
  /** The game pane's container. */
  readonly gameEl: HTMLDivElement;
  /** The input line's container. */
  readonly inputEl: HTMLDivElement;
  private readonly handlesEl: HTMLDivElement;
  private readonly barEl: HTMLDivElement;
  private readonly ghostEl: HTMLDivElement;
  private readonly tooSmallEl: HTMLDivElement;
  /**
   * Shown over the whole cockpit while a drag runs and carries its cursor,
   * so a drag start or end restyles this one element, not every element
   * under the cockpit (the output rows included; ADR 0044 rule 2).
   */
  private readonly shieldEl: HTMLDivElement;
  private readonly shells = new Map<PaneId, PaneShell>();
  /** Close crosses by pane (their tooltip follows the label). */
  private readonly closers = new Map<PaneId, HTMLDivElement>();
  /** The holes under floating panes (float-holes.ts), recut after every layout. */
  private readonly holes: FloatHoles;
  /** The docks' own elements (dock-layer.ts, ADR 0178), drawn after every layout. */
  private readonly dockEls: DockLayer;
  /** Script panes that are bare in a dock: their script made them with `border = false` (ADR 0178, ADR 0065). */
  private readonly bare = new Set<PaneId>();
  /** The handle being dragged (`handleKey`), marked `data-hot` after every `renderHandles`. */
  private hotHandle: string | null = null;
  /** The dock whose edge handle is under the pointer (its strip is hot). */
  private hoverEdge: DockId | null = null;
  /** Hover buttons by pane (the Gear, Colour, Border, Background, ADR 0095), from the left; none on temporary panes without a look of their own. */
  private readonly lookers = new Map<PaneId, { what: PaneButton; el: HTMLDivElement }[]>();
  private readonly onGear: ((id: PaneId) => void) | null;
  private readonly onDock: ((id: PaneId, button: HTMLElement) => void) | null;
  /** The pane whose Gear popup is open (`markGear`). */
  private gearOpen: PaneId | null = null;
  /** Script panes added with `addPane` (ADR 0053). */
  private readonly present = new Set<PaneId>();
  /** Temporary script panes, back to front (insertion order is the z-order). */
  private readonly temps = new Map<PaneId, TempPane>();
  private readonly groups = new Map<string, TempGroup>();
  private tempSeq = 0;
  /** A temporary pane's rectangle while it is dragged or resized. */
  private tempPreview: { id: PaneId; rect: Rect } | null = null;
  private readonly paneListeners = new Set<() => void>();
  private readonly layoutListeners = new Set<() => void>();
  /** A soft-grip drag ended: the click that follows must not reach a link. */
  private swallowClick = false;
  private readonly settings: SettingsStore;
  private readonly cells: CellSource;
  private readonly onFocusInput: () => void;
  private readonly requestFrame: (cb: () => void) => void;
  /** The context the panes were built with. */
  readonly paneContext: PaneContext;
  private readonly unsubs: (() => void)[] = [];
  private lastSize = '';
  private readonly ro: ResizeObserver | null = null;
  private last: LayoutResult | null = null;
  /** Cells the input row keeps for the menu bar or the clock (`setBarCells`, ADR 0102). */
  private inputBar = 0;
  private preview: LayoutModel | null = null;
  private drag: Drag | null = null;
  /** Drop outlines of the running drag by target (`dropGhost`, ADR 0179), so a move over the same target allocates once. */
  private readonly ghosts = new Map<string, Rect | null>();
  /** The layout the cached outlines were computed for. */
  private ghostsOf: LayoutModel | null = null;
  private scheduled = false;
  private disposed = false;
  private wasTooSmall = false;
  /** Set by a handled pointerdown so the following mousedown keeps the focus. */
  private swallowMouseDown = false;
  /** The phone's layout (ADR 0136, the device's phone flag), fixed at construction. */
  private readonly phone: boolean;
  /** Phone game layout over a replay (`phoneReplay`), fixed at construction; null: the live game. */
  private readonly phoneReplay: { bar: boolean } | null;
  /** A side dock gives up columns before it collapses (`CockpitOptions.squeezeSides`). */
  private readonly squeezeSides: boolean;
  /** Phone game layout: a fight is on, the fight card has its rows (`setPhoneFight`). */
  private pgFight = false;
  /** Phone game layout: the last allocation. */
  private pgLast: PhoneGameResult | null = null;
  /** Phone game layout: the map lens as the phone layer wants it, px (`setPhoneLens`); null: no lens. */
  private pgLens: PhoneLensPx | null = null;
  /** Desktop: a shared run's map lens, px of the cockpit (`setDeskLens`); null: none. */
  private deskLens: PhoneLensSpot | null = null;
  /** Desktop: the map pane's cells as the lens's, at the last layout (null: no lens laid out). */
  private deskLensRect: Rect | null = null;
  /** The lens's box that `deskLensRect` was laid out for (it may differ from `deskLens` until the next layout). */
  private deskLensLaidBox: PhoneLensSpot | null = null;
  /** Phone game layout: the place of a lens the user moved or resized (`setPhoneLensFit`); null: no one to ask. */
  private pgLensFit: PhoneLensFit | null = null;
  /** Phone game layout: the pane the strip shows (`setPhoneStrip`); null: the strip is closed. */
  private pgStrip: PaneId | null = null;
  /** Phone game layout: Comm open at these rows (null: the default share), or null: closed (`setPhoneComm`). */
  private pgComm: { rows: number | null } | null = null;
  /** Phone game layout: the strip's stored rows (`setPhoneStripRows`); null: the default share. */
  private pgStripRows: number | null = null;
  /** Phone game layout: the height from the bottom edge the strip, fight card and Comm stay above, px (`setPhoneLimit`). */
  private pgLimit: number | PhoneLimit | null = null;
  /** Phone game layout: open parts left out of the layout for now (`setPhoneHide`); null: none. */
  private pgHide: PhoneGameHide | null = null;
  /** Phone game layout: Comm holds the own keyboard's target (`setPhoneCommKeep`). */
  private pgCommKeep = false;
  /** Phone game layout, landscape: the left column's stored width in columns (`setPhoneSideCols`); null: the default share. */
  private pgSideCols: number | null = null;
  /** Phone game layout, landscape: the width from the right edge the left column never reaches, px (`setPhoneSideClear`). */
  private pgSideClear = 0;
  /** Phone game layout: the window is wider than tall, as of the last layout (without the phone layer: the last with the device's keyboard down). */
  private pgLandscape = false;
  /** Phone game layout: what a keyboard of our own takes from the bottom edge, px, for a shape (`setPhoneBottom`); null: none. */
  private pgBottom: ((landscape: boolean, height: number) => number) | null = null;
  /** Phone game layout: whether the px the reserve comes to are enough for the keyboard (`setPhoneBottom`); null: any. */
  private pgBottomFits: ((lift: number) => boolean) | null = null;
  /** Phone game layout: the last layout left the wanted reserve out (no rows, or `pgBottomFits` said no). */
  private pgBottomRefused = false;
  /** A drag the layout follows is on (`holdSize`: a phone band, a desktop resize): the game's size is not reported until it ends. */
  private pgHold = false;
  /** Counts the calls of `holdSize`, so a late end knows it was overtaken. */
  private pgHoldTurn = 0;
  /** The size kept back while `pgHold`, and who gets it. */
  private pgHeld: { cols: number; rows: number } | null = null;
  private pgSizeSend: ((cols: number, rows: number) => void) | null = null;
  /** Phone game layout: Ctrl/Alt+1…9 (`setPhonePageKey`). */
  private pgPageKey: ((index: number) => boolean) | null = null;

  constructor(opts: CockpitOptions) {
    const doc = opts.root.ownerDocument;
    this.settings = opts.settings;
    this.cells = opts.cells;
    this.onFocusInput = opts.onFocusInput ?? (() => {});
    this.onGear = opts.onGear ?? null;
    this.onDock = opts.onDock ?? null;
    this.requestFrame =
      opts.requestFrame ??
      (typeof requestAnimationFrame === 'function'
        ? (cb) => void requestAnimationFrame(() => cb())
        : (cb) => void setTimeout(cb, 0));

    const div = (cls: string): HTMLDivElement => {
      const d = doc.createElement('div');
      d.className = cls;
      return d;
    };
    this.el = div('wc-cockpit');
    this.holes = floatHoles(this.el);
    this.dockEls = dockLayer(this.el, () => this.inputEl);
    this.gameEl = div('wc-game');
    this.inputEl = div('wc-input-slot');
    this.handlesEl = div('wc-handles');
    this.barEl = div('wc-drop-bar');
    this.barEl.hidden = true;
    this.ghostEl = div('wc-drop-ghost');
    this.ghostEl.hidden = true;
    this.tooSmallEl = div('wc-too-small');
    this.tooSmallEl.hidden = true;
    this.shieldEl = div('wc-drag-shield');
    this.shieldEl.hidden = true;
    this.phone = device().phone;
    // The scope of the phone layer's CSS (src/phone/phone.css).
    if (this.phone) this.el.dataset.phoneGame = '';
    this.phoneReplay = this.phone && opts.phoneReplay ? { bar: opts.phoneReplay.bar === true } : null;
    this.squeezeSides = opts.squeezeSides === true;
    this.markPhoneLight();
    this.paneContext =
      opts.paneContext ??
      createPaneContext({ doc, settings: this.settings, cells: this.cells, requestFrame: this.requestFrame });
    // The input row before the panes in paint order (ADR 0101): in a narrow
    // game column it runs under the right dock (ADR 0102), and painted after the panes it would overlap their
    // composited scrollers and be promoted to a layer of its own, which at
    // a fractional pixel ratio snaps differently and cuts the top device
    // pixel of accents (ADR 0042). The two never overlap on screen, and
    // floating panes are above both by z-index.
    this.el.append(this.gameEl, this.inputEl);
    for (const id of PANE_IDS) this.attach(PANE_FACTORIES[id](this.paneContext));
    this.el.append(this.handlesEl, this.barEl, this.ghostEl, this.tooSmallEl, this.shieldEl);
    opts.root.appendChild(this.el);

    this.el.addEventListener('pointerdown', this.onPointerDown);
    this.el.addEventListener('pointermove', this.onPointerMove);
    this.el.addEventListener('pointerup', this.onPointerUp);
    this.el.addEventListener('pointercancel', this.onPointerCancel);
    this.el.addEventListener('lostpointercapture', this.onPointerCancel);
    this.el.addEventListener('mousedown', this.onMouseDown);
    this.el.addEventListener('click', this.onClickCapture, true);
    this.el.addEventListener('mouseup', this.onMouseUp);
    this.el.addEventListener('pointerover', this.onPointerOver);
    this.el.addEventListener('pointerleave', this.onPointerOver);
    // Shift floats a dragged pane (ADR 0179): the key itself moves the target.
    doc.addEventListener('keydown', this.onShift, true);
    doc.addEventListener('keyup', this.onShift, true);
    this.unsubs.push(() => {
      doc.removeEventListener('keydown', this.onShift, true);
      doc.removeEventListener('keyup', this.onShift, true);
    });

    this.unsubs.push(
      this.settings.subscribe((next, prev) => {
        // At once, not with the layout a frame later: the page's own mark changes in this turn too.
        if (next.appearance.bg !== prev.appearance.bg) this.markPhoneLight();
        this.scheduleRelayout();
      }),
      onTempPlacesForgotten(this.onPlacesForgotten),
      this.cells.subscribe(() => this.scheduleRelayout()),
      // The title face loaded: the hoods take the measured label widths (ADR 0123).
      onTitleFont(() => this.scheduleRelayout()),
    );
    if (typeof ResizeObserver !== 'undefined') {
      this.ro = new ResizeObserver(() => this.scheduleRelayout());
      this.ro.observe(this.el);
    }
    // Phone: upright or on its side also reads the screen's orientation (`landscapeLayout`),
    // which iPadOS reports after the new size when turning in fullscreen (stage 73 round 3):
    // the size alone then laid the landscape window out upright, and nothing laid it out again.
    const win = doc.defaultView;
    if (this.phone && win) {
      const turned = (): void => this.scheduleRelayout();
      const so = (win.screen as Screen & { orientation?: EventTarget }).orientation;
      win.addEventListener('orientationchange', turned);
      so?.addEventListener?.('change', turned);
      this.unsubs.push(() => {
        win.removeEventListener('orientationchange', turned);
        so?.removeEventListener?.('change', turned);
      });
    }
    this.relayoutNow();
  }

  /** Gives the focus back to the game's input line (script pane text fields, ADR 0055). */
  focusInput(): void {
    this.onFocusInput();
  }

  /** The shell of pane `id` (content element, size, onResize). */
  pane(id: PaneId): PaneShell {
    return this.shells.get(id)!;
  }

  /** Adds the grip, close cross and float handles to `shell` and puts it on the cockpit. */
  private attach(shell: PaneShell, before: Element | null = null): void {
    const doc = this.el.ownerDocument;
    const div = (cls: string): HTMLDivElement => {
      const d = doc.createElement('div');
      d.className = cls;
      return d;
    };
    const id = shell.id;
    if (this.phone) {
      // No arranging on a phone (ADR 0136): no grip, close cross or float handles.
      this.shells.set(id, shell);
      this.el.insertBefore(shell.el, before);
      return;
    }
    const grip = div('wc-pane-grip');
    grip.dataset.grip = id;
    shell.el.append(grip);
    // The Gear and the look buttons (ADR 0095) before the cross; a temporary pane has no settings to
    // change unless it names a look of its own (`PaneShell.lookId`, ADR 0208 addendum 2).
    if (!this.temps.has(id) || shell.lookId !== id) {
      const gear = this.onGear !== null && hasGear(id);
      // The Dock button (ADR 0178) shows while the pane is docked, the look buttons while it floats (`syncLook`).
      const btns = paneButtons(gear, this.onDock !== null).map((what) => {
        const b = div(`wc-pane-btn wc-pane-btn-${what}`);
        b.setAttribute('role', 'button');
        b.dataset.look = what;
        b.style.setProperty('--slot', String(lookSlot(what)));
        if (what === 'gear') {
          b.innerHTML = GEAR_ICON;
          const text = gearLabel(shell.label);
          b.title = text;
          b.setAttribute('aria-label', text);
          b.dataset.mb = `pane:${id}`;
          b.addEventListener('click', () => this.onGear?.(id));
        } else if (what === 'dock') {
          b.innerHTML = DOCK_ICON;
          b.title = DOCK_LABEL;
          b.setAttribute('aria-label', DOCK_LABEL);
          b.setAttribute('aria-haspopup', 'dialog');
          b.addEventListener('click', () => this.onDock?.(id, b));
        } else {
          b.innerHTML = LOOK_ICONS[what];
          b.addEventListener('click', () => this.settings.update(lookPatch(this.settings.get().panes, shell.lookId, what)));
        }
        shell.el.append(b);
        return { what, el: b };
      });
      this.lookers.set(id, btns);
    }
    // The cells the hover set covers at the top right, so the hood keeps left of them where it can (ADR 0123).
    shell.hoverCells = CROSS_CELLS_FRAMED + LOOK_BUTTON_CELLS * floatButtons(this.lookers.get(id) ?? []).length;
    const close = div('wc-pane-close');
    close.textContent = ' × ';
    close.setAttribute('role', 'button');
    this.labelClose(close, id, shell.label);
    close.addEventListener('click', () => {
      const t = this.temps.get(id);
      if (t) t.onClose();
      else this.settings.update(togglePatch(this.settings.get().panes, id, false));
    });
    shell.el.append(close);
    this.closers.set(id, close);
    // The map has no hover outline either (ADR 0084 addendum 2).
    if (id === 'map') shell.el.toggleAttribute('data-no-outline', true);
    for (const edge of FLOAT_EDGES) {
      const h = div('wc-float-handle');
      h.dataset.edge = edge;
      shell.el.append(h);
    }
    this.shells.set(id, shell);
    this.el.insertBefore(shell.el, before);
  }

  /**
   * Brings pane `id`'s hover set (ADR 0095) up to date after it was placed
   * `paneW` px wide: each look button's label and state, which of them show
   * (`hoverFit`: over the hood's right part if need be; the rest are
   * dropped, the Gear first) and whether the set covers the hood
   * (`PaneShell.coverHood`). Attribute writes only on a change.
   */
  private syncLook(id: PaneId, shell: PaneShell, s: Readonly<Settings>, paneW: number, cellW: number): void {
    if (this.phone) return;
    const all = this.lookers.get(id) ?? [];
    if (shell.docked) this.syncDockedLook(shell, all, paneW, cellW);
    else {
      // The Dock button is a docked pane's.
      for (const b of all) if (b.what === 'dock') b.el.toggleAttribute('data-drop', true);
      shell.el.style.removeProperty('--hover-cells');
      const btns = floatButtons(all);
      const framed = shell.el.hasAttribute('data-framed');
      // Framed: the hood was moved left for them where it could; what still does not fit lies over the
      // hood's right part (an iron shelf under it on hover), and only buttons that would cover its left
      // end drop (ADR 0123 "Hood position and hover buttons"). A borderless pane has nothing to keep
      // clear (ADR 0095 round 3: no name tag).
      const { fit, cover } = framed
        ? hoverFit(paneW, cellW, btns.length, shell.titleEnd, shell.titleKeep)
        : { fit: lookButtonsFit(paneW, cellW, 0, CROSS_CELLS_BORDERLESS, btns.length, 0), cover: null };
      // A script pane made without a cross shows no hover set (ADR 0084 addendum).
      shell.coverHood(shell.el.hasAttribute('data-no-cross') ? null : cover);
      btns.forEach(({ what, el: b }, i) => {
        // Dropped from the left: the first `n - fit` go (the Gear first).
        b.toggleAttribute('data-drop', i < btns.length - fit);
        setSlot(b, lookSlot(what));
      });
    }
    if (!all.length) return;
    // The labels and states follow the pane's own settings, shown or not (a docked pane keeps them for when it floats).
    const p = paneSettingsOf(s.panes, shell.lookId);
    for (const { what, el: b } of all) {
      if (what === 'gear' || what === 'dock') continue;
      const text = lookLabel(what, p);
      if (b.title !== text) {
        b.title = text;
        b.setAttribute('aria-label', text);
      }
      b.toggleAttribute('data-on', lookOn(what, p));
    }
  }

  /**
   * The hover set of a docked pane (ADR 0178, the owner's decision 10): in
   * its heading, `[Gear][Dock][ × ]`, the cross at the right edge, the Dock
   * button beside it (it opens the Dock popup: the look of every dock) and
   * the Gear left of that where the pane has one. The pane's own Colour,
   * Border and Background are not offered while it is docked: the dock has
   * one look for all its panes. A heading too narrow for the set drops the
   * Gear first, then the Dock button; the title fades under what shows
   * (`--hover-cells`, docks.css). A bare script pane (no heading) shows the
   * same set over its top content row, as it shows its cross.
   */
  private syncDockedLook(shell: PaneShell, all: readonly { what: PaneButton; el: HTMLDivElement }[], paneW: number, cellW: number): void {
    shell.coverHood(null);
    const set = dockedButtons(all);
    const fit = lookButtonsFit(paneW, cellW, 0, CROSS_CELLS_BORDERLESS, set.length, 0);
    for (const { what, el: b } of all) {
      const at = set.findIndex((x) => x.what === what);
      // Dropped from the left: the first `n - fit` go (the Gear first).
      b.toggleAttribute('data-drop', at < 0 || at < set.length - fit);
      if (at >= 0) setSlot(b, dockedSlot(set, what));
    }
    const cells = String(CROSS_CELLS_BORDERLESS + LOOK_BUTTON_CELLS * fit);
    if (shell.el.style.getPropertyValue('--hover-cells') !== cells) shell.el.style.setProperty('--hover-cells', cells);
  }

  /**
   * Marks the Gear of pane `id` as open (its settings popup is shown), or
   * none (null). The App calls it when the popup opens or closes.
   */
  markGear(id: PaneId | null): void {
    if (id === this.gearOpen) return;
    const mark = (pid: PaneId | null, on: boolean): void => {
      const g = pid === null ? undefined : this.lookers.get(pid)?.find((b) => b.what === 'gear');
      g?.el.toggleAttribute('data-open', on);
    };
    mark(this.gearOpen, false);
    this.gearOpen = id;
    mark(id, true);
  }

  /** True when pane `id` has a box in the last layout (shown, not too small). */
  isShown(id: PaneId): boolean {
    const r = this.last;
    return !!r && !r.tooSmall && r.panes.some((p) => p.id === id);
  }

  private labelClose(close: HTMLElement, id: PaneId, label: string): void {
    const text = `${this.temps.has(id) ? 'Close' : 'Hide'} ${label}`;
    if (close.title === text) return;
    close.title = text;
    close.setAttribute('aria-label', text);
  }

  /**
   * Shows script pane `shell` (ADR 0053): it takes part in allocation from
   * the next layout, where the settings place it. The caller owns the
   * shell and disposes it after `removePane`.
   */
  addPane(shell: PaneShell, temp?: TempPaneOptions, opts: { bare?: boolean } = {}): void {
    const ok = temp ? isTempPaneId(shell.id) : isScriptPaneId(shell.id);
    if (!ok || this.disposed) throw new Error(`addPane: ${shell.id} is not a ${temp ? 'temporary ' : ''}script pane`);
    if (this.shells.has(shell.id)) throw new Error(`addPane: ${shell.id} is already shown`);
    if (temp) {
      const at = temp.at ?? 'center';
      const g = temp.group ?? null;
      if (g && !this.groups.has(g.key)) {
        const saved = tempPlace(groupKey(g.key));
        this.groups.set(g.key, {
          cols: Math.max(1, Math.floor(g.cols)),
          corner: tileCorner(at),
          tile: saved ? { w: saved.w, h: saved.h } : { w: temp.cols + 2, h: temp.rows + 2 },
          origin: saved ? { x: saved.x, y: saved.y } : null,
          laid: null,
        });
      }
      this.temps.set(shell.id, {
        rows: temp.rows,
        cols: temp.cols,
        at,
        rect: g ? null : (temp.rect ?? null),
        on: temp.on ?? true,
        onClose: temp.onClose,
        onPlace: temp.onPlace ?? (() => {}),
        group: g ? g.key : null,
        seq: ++this.tempSeq,
        box: null,
      });
    }
    this.attach(shell, this.handlesEl);
    if (temp) this.scheduleRelayout();
    else {
      if (opts.bare) this.bare.add(shell.id);
      else this.bare.delete(shell.id);
      this.present.add(shell.id);
      this.paneChanged();
    }
  }

  /** A temporary pane's place and on/off, or null when `id` is not one. */
  tempPane(id: PaneId): TempPaneState | null {
    const t = this.temps.get(id);
    if (!t) return null;
    // A grouped pane's place is the tiling's (runs record it as its rectangle).
    const rect = t.group ? t.box : t.rect;
    return { rows: t.rows, cols: t.cols, at: t.at, rect: rect && { ...rect }, on: t.on };
  }

  /** Changes a temporary pane's on/off or rectangle (null: back to its default place). */
  setTempPane(id: PaneId, patch: { on?: boolean; rect?: Rect | null }): void {
    const t = this.temps.get(id);
    if (!t) return;
    if (patch.on !== undefined) t.on = patch.on;
    if (patch.rect !== undefined) t.rect = patch.rect && { ...patch.rect };
    this.scheduleRelayout();
  }

  /** Brings a temporary pane to the front of the temporary panes. */
  private raiseTemp(id: PaneId): void {
    const t = this.temps.get(id);
    if (!t || [...this.temps.keys()].pop() === id) return;
    this.temps.delete(id);
    this.temps.set(id, t);
    this.scheduleRelayout();
  }

  /** Takes script pane `id` off the cockpit; its place in the settings stays. */
  removePane(id: PaneId): void {
    const temp = this.temps.delete(id);
    this.bare.delete(id);
    if (!this.present.delete(id) && !temp) return;
    const shell = this.shells.get(id);
    this.shells.delete(id);
    this.closers.delete(id);
    this.lookers.delete(id);
    if (shell) {
      shell.place(null, this.cells.get());
      shell.el.remove();
    }
    if (this.drag && 'id' in this.drag && this.drag.id === id) this.cancelDrag();
    if (temp) this.scheduleRelayout();
    else this.paneChanged();
  }

  /** The script panes on screen now, in the order they were added. */
  scriptPanes(): ScriptPaneInfo[] {
    const out: ScriptPaneInfo[] = [];
    for (const id of this.present) {
      if (!isScriptPaneId(id)) continue;
      out.push({ id, script: paneScript(id), title: this.shells.get(id)?.label ?? id });
    }
    return out;
  }

  /** Calls `fn` when a script pane is added, removed or retitled. Returns the unsubscribe. */
  onScriptPanes(fn: () => void): () => void {
    this.paneListeners.add(fn);
    return () => this.paneListeners.delete(fn);
  }

  /** A script pane's title changed (ScriptPane.setTitle). */
  paneRetitled(id: PaneId): void {
    const close = this.closers.get(id);
    const shell = this.shells.get(id);
    if (close && shell) this.labelClose(close, id, shell.label);
    for (const fn of [...this.paneListeners]) fn();
  }

  private paneChanged(): void {
    this.scheduleRelayout();
    for (const fn of [...this.paneListeners]) fn();
  }

  /** The last layout (cells), or null before the cockpit has a size. */
  get layout(): LayoutResult | null {
    return this.last;
  }

  /** True while a pane is being dragged or a resize runs (a press not yet past the threshold is not one). */
  get dragging(): boolean {
    const d = this.drag;
    return d !== null && (d.kind !== 'move' || d.active);
  }

  /** Calls `fn` after every layout (ADR 0065: the script pane list follows it). Returns the unsubscribe. */
  onLayout(fn: () => void): () => void {
    this.layoutListeners.add(fn);
    return () => this.layoutListeners.delete(fn);
  }

  /**
   * The width in cells of the menu bar (or the clock strip) at the input
   * row's right end (ADR 0099). It decides whether the input row stays in
   * the game column or runs under the right dock (ADR 0102).
   */
  setBarCells(cells: number): void {
    const n = Math.max(0, Math.ceil(cells));
    if (n === this.inputBar) return;
    this.inputBar = n;
    this.scheduleRelayout();
  }

  /** The bar width the layout counts (`setBarCells`). */
  get barCells(): number {
    return this.inputBar;
  }

  /** Relayouts in the next animation frame (coalesced). */
  scheduleRelayout(): void {
    if (this.scheduled || this.disposed) return;
    this.scheduled = true;
    this.requestFrame(() => {
      this.scheduled = false;
      if (!this.disposed) this.relayoutNow();
    });
  }

  /** Relayouts at once. */
  relayoutNow(): void {
    const cells = this.cells.get();
    const W = this.el.clientWidth;
    const H = this.el.clientHeight;
    if (!(W > 0 && H > 0 && cells.w > 0 && cells.h > 0)) return;
    // The cockpit's place on the page (layout is clean after clientWidth), so
    // pane frames land on whole device pixels (ADR 0091 "Frames").
    const o = this.el.getBoundingClientRect();
    const cell: PaneCell = { w: cells.w, h: cells.h, ox: o.left, oy: o.top };
    const s = this.settings.get();
    if (this.phone) {
      this.relayoutPhoneGame(cell, W, H);
      return;
    }
    const layout = this.preview ?? s.layout;
    // A shared run's lens (ADR 0160): the map pane is the lens, never docked or floated.
    const lens = this.deskLens;
    const base = allocate({
      layout,
      panes: lens ? { ...s.panes, map: { ...paneSettingsOf(s.panes, 'map'), on: false } } : s.panes,
      present: this.present,
      cols: Math.floor(W / cell.w + 1e-6),
      rows: Math.floor(H / cell.h + 1e-6),
      barCells: this.inputBar,
      squeezeSides: this.squeezeSides,
      bare: this.bare,
    });
    const r = base.tooSmall || this.temps.size === 0 ? base : { ...base, panes: [...base.panes, ...this.tempBoxes(base, layout)] };
    this.last = r;
    this.el.dataset.cells = `${r.cols}x${r.rows}`;
    if (this.el.dataset.cells !== this.lastSize) {
      this.lastSize = this.el.dataset.cells;
      this.paneContext.bus.emit('view.size', { cols: r.cols, rows: r.rows });
    }
    this.el.dataset.collapsed = r.collapsed.join(' ');
    this.setTooSmall(r);

    placeEl(this.gameEl, r.game, cell);
    placeEl(this.inputEl, r.input, cell);
    const boxes = new Map(r.panes.map((p) => [p.id, p]));
    // The box stays while the map is off (stage 73 review fix): turned on again, the map
    // goes straight into the lens, never through a docked or floating layout.
    const lensMapOn = lens !== null && paneSettingsOf(s.panes, 'map').on;
    this.deskLensRect = lens && lensMapOn && !r.tooSmall ? lensCells(lens, cell, r.cols, r.rows) : null;
    this.deskLensLaidBox = this.deskLensRect && lens;
    const dpr = this.el.ownerDocument.defaultView?.devicePixelRatio || 1;
    const inset = dockInset(cell.w, dpr);
    for (const [id, shell] of this.shells) {
      shell.applyTheme(s);
      const b = boxes.get(id);
      if (id === 'map') {
        const lr = this.deskLensRect;
        shell.el.toggleAttribute('data-desk-lens', lr !== null);
        if (lr) {
          // Borderless in the whole cells that hold the circle; the lens clips and shifts it.
          shell.place({ rect: lr, content: lr, framed: false }, cell);
          shell.el.style.zIndex = String(DESK_LENS_Z);
          continue;
        }
      }
      // Docked (ADR 0178): the heading and the half-cell insets (none for the map).
      const docked = b?.docked && { head: b.docked.head, padL: b.docked.inset ? inset.padL : 0, padR: b.docked.inset ? inset.padR : 0 };
      shell.place(
        b ? { rect: b.rect, content: b.content, framed: b.framed, floating: b.dock === 'float' ? b.index : undefined, ...(docked ? { docked } : {}) } : null,
        cell,
      );
      if (b) this.syncLook(id, shell, s, b.rect.w * cell.w, cell.w);
    }
    // The docks behind their panes, before the float holes (they clip a dock too).
    this.dockEls.sync(r.tooSmall ? null : dockFrame(r), s.dockLook, cell, s, { W, H, dpr });
    this.renderHandles(r, cell);
    // Synchronously, before this layout is painted: what a float now covers is clipped out in the same frame.
    this.holes.sync();
    for (const fn of [...this.layoutListeners]) fn();
  }

  /**
   * Recuts the holes under floating panes now (float-holes.ts): the
   * weather calls it when it marks or unmarks the cockpit `data-weather`.
   */
  syncHoles(): void {
    if (!this.disposed) this.holes.sync();
  }

  /**
   * The shown docks for the weather (ADR 0178, dock-layer.ts
   * `weatherGeometry`), as of the last layout; empty on a phone. Stage 82
   * part D sends them.
   */
  docksForWeather(): DockWeather[] {
    return this.dockEls.weatherGeometry();
  }

  /**
   * Phone only: Ctrl/Alt+1…9, `index` 0 for the first key: the phone
   * layer's pane strip answers (`setPhonePageKey`, ADR 0136 §5). False
   * when no one does, and elsewhere.
   */
  phonePageKey(index: number): boolean {
    return this.pgPageKey?.(index) ?? false;
  }

  /** True with the phone's layout (ADR 0136): the device's phone flag. */
  get isPhoneGame(): boolean {
    return this.phone;
  }

  /** Phone game layout over a replay (`phoneReplay`): whether the command row's rows are kept for a bar; null in the live game and elsewhere. */
  get phoneReplayMode(): { bar: boolean } | null {
    return this.phoneReplay;
  }

  /**
   * Phone game layout: `data-ph-light` on the cockpit while its own
   * settings' background is light (the scope of phone.css's Paper rules;
   * see the file header). Elsewhere nothing is marked.
   */
  private markPhoneLight(): void {
    if (!this.phone) return;
    this.el.toggleAttribute('data-ph-light', isLight(this.settings.get().appearance.bg));
  }

  /** Phone game layout: the command row's rows at a cell `cellH` px high (a replay: the bar's, or none). */
  private pgInputRows(cellH: number): number {
    return this.phoneReplay && !this.phoneReplay.bar ? 0 : commandRows(cellH);
  }

  /** Phone game layout: the last allocation (cells), or null before the first layout and elsewhere. */
  get phoneGameLayout(): PhoneGameResult | null {
    return this.pgLast;
  }

  /** Phone game layout: a fight started or ended; the fight card gets or gives back its rows. */
  setPhoneFight(on: boolean): void {
    if (!this.phone || on === this.pgFight) return;
    this.pgFight = on;
    this.scheduleRelayout();
  }

  /**
   * Phone game layout: the map lens (ADR 0136 §4), or null for none. The
   * map pane is then placed borderless in a rectangle of whole cells that
   * holds a circle `size` px across (the phone layer clips and dresses it),
   * and is hidden when the allocator says it would collide.
   */
  setPhoneLens(lens: PhoneLensPx | null): void {
    if (!this.phone) return;
    const a = this.pgLens;
    if (a === lens || (a && lens && a.size === lens.size && (a.min ?? a.size) === (lens.min ?? lens.size) && a.gapTop === lens.gapTop && a.gapRight === lens.gapRight && (a.gapLeft ?? 0) === (lens.gapLeft ?? 0) && a.clearBottom === lens.clearBottom && (a.clearAlways ?? 0) === (lens.clearAlways ?? 0))) return;
    this.pgLens = lens && { ...lens };
    this.scheduleRelayout();
  }

  /**
   * Desktop: a shared run's map lens (stage 71, ADR 0160), or null for
   * none. The map pane is then left out of the docks and the floats and
   * placed borderless in the whole cells that hold the circle `box` (px
   * from the cockpit's top left corner), above the floats; the player's
   * lens (src/player/desk-lens.ts) clips it to the circle, shifts it by
   * the part of a cell that is left and dresses it. Nothing is written to
   * the layout. While the map pane is off the box is kept but nothing is
   * placed, so turning it on lays it out in the lens at once. Not on a
   * phone (it has `setPhoneLens`).
   */
  setDeskLens(box: PhoneLensSpot | null): void {
    if (this.phone) return;
    const a = this.deskLens;
    if (a === box || (a && box && a.left === box.left && a.top === box.top && a.size === box.size)) return;
    this.deskLens = box && { ...box };
    this.scheduleRelayout();
  }

  /** Desktop: the map pane's cells as the lens's at the last layout; null: no lens laid out. */
  get deskLensCells(): Readonly<Rect> | null {
    return this.deskLensRect;
  }

  /**
   * Desktop: the lens's box (px) the map pane's cells were laid out for at
   * the last layout (`deskLensCells`); null: none. A box given since by
   * `setDeskLens` waits for the next layout: the lens shifts and clips the
   * map for this one (stage 73, ADR 0160 addendum).
   */
  get deskLensLaid(): Readonly<PhoneLensSpot> | null {
    return this.deskLensLaidBox;
  }

  /**
   * Phone game layout: who places a lens the user moved or resized (round
   * 53k), or null. Asked at every layout after the allocation, so the
   * lens's box in px follows the room there is (the panes above, the
   * keyboard); the map pane is placed in the whole cells that hold the box
   * (`phoneGameLayout` `lens`, `lensPx`, `lensAt`), and the phone layer
   * shifts it by the part of a cell that is left. Setting it (again) lays
   * out once: the phone layer does so when what its answer depends on
   * changed. The game text's size is not touched by the lens, so no window
   * size goes out for it.
   */
  setPhoneLensFit(fit: PhoneLensFit | null): void {
    if (!this.phone || (fit === null && this.pgLensFit === null)) return;
    this.pgLensFit = fit;
    this.scheduleRelayout();
  }

  /**
   * Phone game layout: opens the pane strip on pane `id` (one pane at a
   * time, borderless, from the top edge; ADR 0136 §5), changes its page, or
   * closes it (null). The phone layer decides the pages and their order;
   * the cockpit places the pane. A pane that is not there shows nothing
   * (the strip's rows stay).
   */
  setPhoneStrip(id: PaneId | null): void {
    if (!this.phone || id === this.pgStrip) return;
    this.pgStrip = id;
    this.scheduleRelayout();
  }

  /**
   * Phone game layout: the strip's height in rows (stage 52: its band is
   * dragged like Comm's), or null for the default share of the screen. The
   * allocator fits it to the screen (`phoneGameLayout` `strip`, `stripRange`).
   */
  setPhoneStripRows(rows: number | null): void {
    if (!this.phone || rows === this.pgStripRows) return;
    this.pgStripRows = rows;
    if (this.pgStrip !== null) this.scheduleRelayout();
  }

  /**
   * Phone game layout: the height from the cockpit's bottom edge, px, that
   * the strip, the fight card and Comm together stay above (stage 52: the
   * top of the place of three hot keys, so they never reach under the quick
   * buttons), or null for none. Applied in portrait only: landscape has its
   * own arrangement (stage 52c).
   *
   * A function is asked at every layout with what a keyboard of our own
   * lifts the keys by (`lift`, px; 0 without one) and the cockpit's height:
   * the phone layer decides there whether the hot key columns stand above
   * the keyboard (the limit) or have no room (null), before the rows are
   * laid out, so the keyboard's opening and its digit row are one layout
   * each (stage 53d).
   */
  setPhoneLimit(px: number | PhoneLimit | null): void {
    if (!this.phone || px === this.pgLimit) return;
    this.pgLimit = px;
    this.scheduleRelayout();
  }

  /**
   * Phone game layout: a keyboard of our own is open (ADR 0138 §5) and
   * takes `px(landscape, height)` CSS px from the cockpit's bottom edge, or
   * null when it closed. The allocator keeps the whole rows that hold it
   * free under the command row (`phoneGameLayout` `bottom`). The cockpit
   * asks at every layout, so a rotation is one layout, with the height for
   * the new shape. The cockpit's own size does not change, and the game
   * text reports its new rows once (the output pane tells a size only when
   * it differs from the last). A new function is a new height (the digit
   * row folded up or down): one more layout. In portrait the keys at the
   * bottom right stand on the keyboard's top edge, and the limit of
   * `setPhoneLimit` and the lens's `clearBottom` are counted from there; in
   * landscape they stand beside the keyboard and neither applies.
   *
   * `fits(lift)` says whether the px the reserve comes to on this screen
   * are enough; where not, the layout leaves the reserve out at once
   * (`phoneBottomRefused`).
   */
  setPhoneBottom(px: ((landscape: boolean, height: number) => number) | null, fits: ((lift: number) => boolean) | null = null): void {
    if (!this.phone || px === this.pgBottom) return;
    this.pgBottom = px;
    this.pgBottomFits = px ? fits : null;
    this.scheduleRelayout();
  }

  /** Phone game layout: the last layout could not give the keyboard its rows (`setPhoneBottom`): the phone layer closes it. */
  get phoneBottomRefused(): boolean {
    return this.pgBottomRefused;
  }

  /**
   * Phone game layout: what a keyboard that asks for `px(landscape, height)`
   * would be given on the screen as it is now, px from the bottom edge to
   * the command row's foot (`ownKeyboardReserve`'s `lift`; 0: no row). The
   * phone layer asks before it opens its keyboard, so a tap on a screen too
   * low for it opens nothing (no layout, no window size).
   */
  phoneBottomLift(px: (landscape: boolean, height: number) => number): number {
    if (!this.phone) return 0;
    const cellH = this.cells.get().h;
    const W = this.el.clientWidth;
    const H = this.el.clientHeight;
    if (!(W > 0 && H > 0 && cellH > 0)) return 0;
    const win = this.el.ownerDocument.defaultView;
    return ownKeyboardReserve(H, cellH, px(landscapeLayout(W, H, win ? screenLandscape(win) : null), H), this.pgInputRows(cellH)).lift;
  }

  /**
   * Phone game layout: leaves the strip's pane and/or Comm out of the
   * layout for now though they stay open (round 53j: the hot key box, with
   * our keyboard typing in it, needs their rows), or brings them back
   * (null). Their rows are the game text's meanwhile (`phoneGameLayout`
   * `hidden`). Nothing of the panes themselves is touched: the strip keeps
   * its page and Comm its conversation. One layout, with whatever else was
   * asked in the same turn (the keyboard's rows): one window size.
   */
  setPhoneHide(hide: PhoneGameHide | null): void {
    const next = hide && (hide.strip || hide.comm) ? { strip: hide.strip, comm: hide.comm } : null;
    const was = this.pgHide;
    if (!this.phone || ((next?.strip ?? false) === (was?.strip ?? false) && (next?.comm ?? false) === (was?.comm ?? false))) return;
    this.pgHide = next;
    this.scheduleRelayout();
  }

  /**
   * Phone game layout: Comm holds the target of a keyboard of our own (its
   * reply line or its search field is typed in). While the keyboard is
   * open Comm then keeps its least rows as long as anything else can give
   * way (`allocatePhoneGame` `commKeep`; `phoneGameLayout` `overLimit`).
   */
  setPhoneCommKeep(on: boolean): void {
    if (!this.phone || on === this.pgCommKeep) return;
    this.pgCommKeep = on;
    this.scheduleRelayout();
  }

  /**
   * Phone game layout, landscape (stage 52c): the width in columns of the
   * left column that holds the strip and Comm (its band is dragged
   * sideways), or null for the default share of the screen. The allocator
   * fits it to the screen (`phoneGameLayout` `side`, `sideRange`). Not used
   * in portrait.
   */
  setPhoneSideCols(cols: number | null): void {
    if (!this.phone || cols === this.pgSideCols) return;
    this.pgSideCols = cols;
    if (this.pgLandscape && (this.pgStrip !== null || this.pgComm !== null)) this.scheduleRelayout();
  }

  /**
   * Phone game layout, landscape: the width from the cockpit's right edge,
   * px, that the left column never reaches (the lens at its least size or
   * its key row, the hot key columns, the compass).
   */
  setPhoneSideClear(px: number): void {
    if (!this.phone || px === this.pgSideClear) return;
    this.pgSideClear = px;
    if (this.pgLandscape && (this.pgStrip !== null || this.pgComm !== null)) this.scheduleRelayout();
  }

  /**
   * Wraps the game text's size report (NAWS) so that it can be kept back
   * while the layout follows a drag: a band of the phone's game layout
   * (`holdPhoneSize`), and on the desktop a resize of a dock, a lane or a
   * pane boundary (`holdSize`, stage 83 H: a dock's edge dragged over 50
   * columns told MUME 50 window sizes before).
   */
  phoneSizeGate(send: (cols: number, rows: number) => void): (cols: number, rows: number) => void {
    this.pgSizeSend = send;
    return (cols, rows) => {
      if (this.pgHold) this.pgHeld = { cols, rows };
      else send(cols, rows);
    };
  }

  /**
   * Phone game layout: a band's drag began (true) or ended (false). While
   * it lasts the layout follows the finger, and the game text's size is
   * kept back: MUME gets one window size for the whole drag, the last one,
   * after the release. The end waits two frames, so the release's own
   * relayout (next frame) and the size its resize reports (after that
   * frame's layout) are in.
   */
  holdPhoneSize(on: boolean): void {
    if (this.phone) this.holdSize(on);
  }

  /**
   * A drag that the layout follows began (true) or ended (false): see
   * `holdPhoneSize`. The desktop's resize drags call it from the press and
   * from `endDrag` (a cancelled drag too: the size is then the old one
   * again and the session sends nothing, telnet.ts).
   */
  private holdSize(on: boolean): void {
    // A new drag before the last one's end has run takes the hold over: that end then does nothing.
    const turn = ++this.pgHoldTurn;
    if (on) {
      this.pgHold = true;
      return;
    }
    if (!this.pgHold) return;
    this.requestFrame(() =>
      this.requestFrame(() => {
        if (turn !== this.pgHoldTurn) return;
        this.pgHold = false;
        const held = this.pgHeld;
        this.pgHeld = null;
        if (held && !this.disposed) this.pgSizeSend?.(held.cols, held.rows);
      }),
    );
  }

  /** Phone game layout: the pane the strip shows, or null (closed). */
  get phoneStrip(): PaneId | null {
    return this.pgStrip;
  }

  /**
   * Phone game layout: opens Comm full width above the fight card at `rows`
   * (null: the default share of the screen), or closes it (null; ADR 0136
   * §6). The allocator fits the height to the screen (`phoneGameLayout`
   * `comm`, `commRange`).
   */
  setPhoneComm(comm: { rows: number | null } | null): void {
    if (!this.phone) return;
    const a = this.pgComm;
    if (a === comm || (a && comm && a.rows === comm.rows)) return;
    this.pgComm = comm && { rows: comm.rows };
    this.scheduleRelayout();
  }

  /**
   * Phone game layout: who answers Ctrl/Alt+1…9 (`phonePageKey`: the index
   * is 0 for the first key). The phone layer's pane strip; null: no one.
   */
  setPhonePageKey(fn: ((index: number) => boolean) | null): void {
    if (this.phone) this.pgPageKey = fn;
  }

  /** The lens for the allocator, at a cell of `cell` px and a command row `inputPx` high. */
  private lensCells(cell: { w: number; h: number }, inputPx: number, own = false): PhoneGameLens | null {
    const l = this.pgLens;
    if (!l) return null;
    const up = (px: number, unit: number): number => Math.max(0, Math.ceil(px / unit - 1e-6));
    return {
      fullPx: l.size,
      minPx: l.min ?? l.size,
      cellW: cell.w,
      cellH: cell.h,
      gapTop: up(l.gapTop, cell.h),
      gapRight: up(l.gapRight, cell.w),
      gapLeft: up(l.gapLeft ?? 0, cell.w),
      // Above a keyboard of our own in landscape (`own`: the keys stand beside it) the lens's
      // corner keys stay off the command field (`PHONE_OWN_KBD_LENS_PX`); in portrait the keys
      // stand above it as ever.
      clearBottom: Math.max(own ? up(PHONE_OWN_KBD_LENS_PX, cell.h) : up(l.clearBottom - inputPx, cell.h), up((l.clearAlways ?? 0) - inputPx, cell.h)),
    };
  }

  /** Phone game layout: the relayout (allocatePhoneGame, ADR 0136 §2); see the file header. */
  private relayoutPhoneGame(cell: PaneCell, W: number, H: number): void {
    const s = this.settings.get();
    // Landscape (stage 52c) is the window's shape (a visible area made lower, as by a split
    // screen, can make a portrait screen wider than tall, and that is still portrait), unless
    // the screen itself says portrait.
    const win = this.el.ownerDocument.defaultView;
    this.pgLandscape = landscapeLayout(W, H, win ? screenLandscape(win) : null);
    const land = this.pgLandscape;
    const { g, refused } = this.allocPhoneGame(cell, W, H, land, { bottom: this.pgBottom, fits: this.pgBottomFits, commKeep: this.pgCommKeep, hide: this.pgHide });
    this.pgBottomRefused = refused;
    this.pgLast = g;
    const panes: PaneBox[] = [];
    if (!g.tooSmall && this.temps.size > 0) {
      // Temporary panes over the game text, kept inside it.
      const v = g.game;
      const base: LayoutResult = { ...EMPTY_LAYOUT, cols: g.cols, rows: g.rows, game: g.game, input: g.input };
      for (const b of this.tempBoxes(base, s.layout)) {
        const c = clampFloat({ ...b.rect, x: b.rect.x - v.x, y: b.rect.y - v.y }, floatMin(b.id, b.framed), v.w, v.h);
        const rect = { ...c, x: c.x + v.x, y: c.y + v.y };
        panes.push({ ...b, rect, content: b.framed ? { x: rect.x + 1, y: rect.y + 1, w: rect.w - 2, h: rect.h - 2 } : { ...rect } });
      }
    }
    const res: LayoutResult = { ...EMPTY_LAYOUT, cols: g.cols, rows: g.rows, tooSmall: g.tooSmall, game: g.game, input: g.input, panes };
    this.last = res;
    this.el.dataset.cells = `${g.cols}x${g.rows}`;
    if (this.el.dataset.cells !== this.lastSize) {
      this.lastSize = this.el.dataset.cells;
      this.paneContext.bus.emit('view.size', { cols: g.cols, rows: g.rows });
    }
    this.el.dataset.collapsed = '';
    this.setTooSmall(res);
    placeEl(this.gameEl, g.game, cell);
    placeEl(this.inputEl, g.input, cell);
    const boxes = new Map(panes.map((p) => [p.id, p]));
    for (const [id, shell] of this.shells) {
      shell.applyTheme(s);
      const b = boxes.get(id);
      // The map pane is the lens (ADR 0136 §4): borderless in the lens's cells. The strip's
      // pane and Comm lie in their rows (§5, §6), borderless, without the phone layer's resize
      // band (`phonePaneRect`: a part's last row in portrait, the column's last columns in
      // landscape). No row is a hood's (round 53j: the names are on the bands). Every other
      // pane but a temporary one is hidden.
      const strip = id === this.pgStrip && g.strip.h > 0 && !g.tooSmall;
      shell.el.toggleAttribute('data-phone-strip', strip);
      // In the left column: the resize band's grip reaches into the pane's right edge.
      shell.el.toggleAttribute('data-phone-side', strip && g.landscape);
      if (id === 'map' && g.lens && !g.tooSmall) shell.place({ rect: g.lens, content: g.lens, framed: false }, cell);
      else if (strip) shell.place({ rect: g.strip, content: phonePaneRect(g.strip, g), framed: false }, cell);
      else if (id === 'comm' && g.comm.h > 0 && !g.tooSmall) shell.place({ rect: g.comm, content: phonePaneRect(g.comm, g), framed: false }, cell);
      else shell.place(b ? { rect: b.rect, content: b.content, framed: b.framed, floating: b.index } : null, cell);
    }
    this.holes.sync();
    for (const fn of [...this.layoutListeners]) fn();
  }

  /**
   * Phone game layout: the allocation for a cockpit of `W` × `H` px, as
   * asked in `ask`: the rows of a keyboard of our own (`bottom`; null: none),
   * whether Comm is kept for it, and the open parts left out. Changes
   * nothing: `refused` says that the keyboard was wanted and left out.
   */
  private allocPhoneGame(cell: { w: number; h: number }, W: number, H: number, land: boolean, ask: PhoneAsk): { g: PhoneGameResult; refused: boolean } {
    const inputRows = this.pgInputRows(cell.h);
    // A keyboard of our own (`setPhoneBottom`): whole rows from the bottom edge, and what they are
    // on screen (`ownKeyboardReserve`). Portrait: the compass and the hot keys stand on the keyboard's
    // top edge (the phone layer lifts them), so the limit and the lens's clearance are counted from
    // there. Landscape: they stand beside the keyboard in its band, and the lens only stays off the
    // command field.
    const want = ask.bottom ? ask.bottom(land, H) : 0;
    let { bottom, lift } = ownKeyboardReserve(H, cell.h, want, inputRows);
    // A screen too low for the keyboard (`fits`: its rows would be under their least height): the
    // reserve is left out in this same layout, so the keyboard's closing is one window size, not
    // one with the rows it cannot use and one without.
    const refused = want > 0 && (bottom === 0 || (ask.fits !== null && !ask.fits(lift)));
    if (refused) bottom = lift = 0;
    const limit = typeof this.pgLimit === 'function' ? this.pgLimit(lift, H) : this.pgLimit;
    const g = allocatePhoneGame({
      cols: Math.floor(W / cell.w + 1e-6),
      rows: Math.floor(H / cell.h + 1e-6),
      inputRows,
      strip: this.pgStrip !== null,
      stripRows: this.pgStripRows,
      // Portrait (`setPhoneLimit`): whole rows from the top down to the limit.
      ...(limit !== null && W <= H ? { maxTop: Math.max(0, Math.floor((H - lift - limit) / cell.h + 1e-6)) } : {}),
      fight: this.pgFight,
      comm: this.pgComm,
      // Comm's least height holds its 40 px reply line at every text size (round 53k).
      commMin: commMinRows(cell.h, this.cells.get().px ?? 0),
      lens: this.lensCells(cell, inputRows * cell.h, bottom > 0 && land),
      ...(bottom > 0 ? { bottom, ...(ask.commKeep ? { commKeep: true } : {}) } : {}),
      ...(ask.hide ? { hide: ask.hide } : {}),
      // Landscape: the strip and Comm are one column from the left.
      ...(land
        ? { side: { cols: this.pgSideCols, clearRight: Math.max(0, Math.ceil(this.pgSideClear / cell.w - 1e-6)), band: phoneSideBandCols(cell.w) } }
        : {}),
    });
    // A lens the user moved or resized: the phone layer's box instead of the allocator's.
    if (this.pgLensFit && this.pgLens && !g.tooSmall) {
      const spot = this.pgLensFit(g, cell, W, H);
      if (spot === null) {
        g.lens = null;
        g.lensPx = 0;
        g.lensHidden = true;
      } else if (spot !== undefined) {
        const x = Math.max(0, Math.floor(spot.left / cell.w + 1e-6));
        const y = Math.max(0, Math.floor(spot.top / cell.h + 1e-6));
        const x1 = Math.max(x + 1, Math.min(g.cols, Math.ceil((spot.left + spot.size) / cell.w - 1e-6)));
        const y1 = Math.max(y + 1, Math.min(g.rows, Math.ceil((spot.top + spot.size) / cell.h - 1e-6)));
        g.lens = { x, y, w: x1 - x, h: y1 - y };
        g.lensPx = spot.size;
        g.lensHidden = false;
        g.lensAt = { left: spot.left, top: spot.top };
      }
    }
    return { g, refused };
  }

  /**
   * Phone game layout: the layout as it would be now with a keyboard of
   * our own that asks for `bottom` (null: closed; `fits` as in
   * `setPhoneBottom`) and with the open parts in `hide` left out (nothing
   * is laid out or changed; Comm is not kept for the keyboard). The phone
   * layer asks before it opens or folds the keyboard for something that
   * then needs room (the hot key box), and to find which parts must give
   * way for it. A keyboard the screen has no rows for is left out
   * (`bottom` 0 in the result). Null before the first layout.
   */
  phoneGameLayoutIf(ask: { bottom: ((landscape: boolean, height: number) => number) | null; fits?: ((lift: number) => boolean) | null; hide?: PhoneGameHide | null }): PhoneGameResult | null {
    if (!this.phone || !this.pgLast) return null;
    const cell = this.cells.get();
    const W = this.el.clientWidth;
    const H = this.el.clientHeight;
    if (!(W > 0 && H > 0 && cell.w > 0 && cell.h > 0)) return null;
    return this.allocPhoneGame(cell, W, H, this.pgLandscape, { bottom: ask.bottom, fits: ask.fits ?? null, commKeep: false, hide: ask.hide ?? null }).g;
  }

  /**
   * The temporary panes' boxes: above every floating pane, at their
   * rectangle or centred over the game pane at their wanted size, framed,
   * clamped to the window.
   */
  private tempBoxes(r: LayoutResult, layout: LayoutModel): PaneBox[] {
    const out: PaneBox[] = [];
    let index = layout.floating.length;
    const tiled = this.tileGroups(r);
    for (const [id, t] of this.temps) {
      if (!t.on) continue;
      const g = r.game;
      const w = t.cols + 2;
      const h = t.rows + 2;
      const want =
        this.tempPreview?.id === id ? this.tempPreview.rect : (tiled.get(id) ?? t.rect ?? tempDefaultRect(g, w, h, t.at));
      // Framed, unless the pane names a look with the border off (ADR 0208 addendum 2): the same outer rectangle.
      const framed = this.tempFramed(id);
      const rect = clampFloat(want, floatMin(id, framed), r.cols, r.rows);
      const content = framed ? { x: rect.x + 1, y: rect.y + 1, w: rect.w - 2, h: rect.h - 2 } : { ...rect };
      out.push({ id, dock: 'float', track: 0, item: 0, part: null, index: index++, rect, content, framed });
    }
    return out;
  }

  /** Whether temporary pane `id` is framed: its look's border (`PaneShell.lookId`; without a look of its own, framed). */
  private tempFramed(id: PaneId): boolean {
    const look = this.shells.get(id)?.lookId ?? id;
    return look === id || paneSettingsOf(this.settings.get().panes, look).border;
  }

  /**
   * The grouped panes' rectangles (tiles.ts), shown members only, in
   * opening order. A member whose rectangle changed is told (`onPlace`:
   * runs record the new place) after the layout.
   */
  private tileGroups(r: LayoutResult): Map<PaneId, Rect> {
    const out = new Map<PaneId, Rect>();
    if (this.groups.size === 0) return out;
    const members = new Map<string, [PaneId, TempPane][]>();
    for (const [id, t] of this.temps) {
      if (!t.group || !t.on) continue;
      const list = members.get(t.group) ?? [];
      list.push([id, t]);
      members.set(t.group, list);
    }
    const moved: TempPane[] = [];
    for (const [key, list] of members) {
      const g = this.groups.get(key)!;
      list.sort((a, b) => a[1].seq - b[1].seq);
      const lay = tileRects(r.game, list.length, { cols: g.cols, corner: g.corner, tile: g.tile, origin: g.origin });
      g.laid = { cols: lay.cols, h: lay.h };
      list.forEach(([id, t], i) => {
        const rect = clampFloat(lay.rects[i]!, floatMin(id, true), r.cols, r.rows);
        out.set(id, rect);
        const b = t.box;
        if (!b || b.x !== rect.x || b.y !== rect.y || b.w !== rect.w || b.h !== rect.h) {
          t.box = rect;
          moved.push(t);
        }
      });
    }
    if (moved.length > 0) queueMicrotask(() => moved.forEach((t) => t.onPlace()));
    return out;
  }

  /** A grouped pane was dropped at `rect`: the group follows (a move) or takes its size (a resize); kept per device. */
  private dropGrouped(id: PaneId, t: TempPane, rect: Rect, resize: boolean): void {
    const g = this.groups.get(t.group!);
    if (!g) return;
    const order = [...this.temps.entries()]
      .filter(([, x]) => x.group === t.group && x.on)
      .sort((a, b) => a[1].seq - b[1].seq)
      .map(([k]) => k);
    const index = Math.max(0, order.indexOf(id));
    if (resize) g.tile = { w: rect.w, h: rect.h };
    const h = resize ? rect.h : (g.laid?.h ?? g.tile.h);
    g.origin = originFor({ ...rect, h }, index, g.laid?.cols ?? g.cols, g.corner);
    saveTempPlace(groupKey(t.group!), { x: Math.max(0, g.origin.x), y: Math.max(0, g.origin.y), w: g.tile.w, h: g.tile.h });
    this.scheduleRelayout();
  }

  /** Reset layout forgot the saved places: groups go back to their corners and first sizes. */
  private readonly onPlacesForgotten = (): void => {
    for (const g of this.groups.values()) g.origin = null;
    for (const t of this.temps.values()) {
      const g = t.group ? this.groups.get(t.group) : undefined;
      if (g) g.tile = { w: t.cols + 2, h: t.rows + 2 };
    }
    this.scheduleRelayout();
  };

  /** Stops listening and removes the cockpit. */
  dispose(): void {
    this.disposed = true;
    for (const u of this.unsubs) u();
    this.paneListeners.clear();
    this.layoutListeners.clear();
    for (const s of this.shells.values()) s.dispose();
    this.ro?.disconnect();
    this.el.remove();
  }

  // ---------------------------------------------------------------- render

  private setTooSmall(r: LayoutResult): void {
    const small = r.tooSmall;
    if (small) {
      this.tooSmallEl.textContent =
        `Window too small\n\n` +
        `${r.cols} × ${r.rows} cells, needs ${this.phone ? PHONE_MIN_COLS : MIN_VIEW_COLS} × ${this.phone ? PHONE_MIN_ROWS : MIN_VIEW_ROWS}.\n` +
        `Enlarge the window or make the font smaller.`;
    }
    if (small === this.wasTooSmall) return;
    const hadFocus = this.el.contains(this.el.ownerDocument.activeElement);
    this.wasTooSmall = small;
    this.tooSmallEl.hidden = !small;
    this.el.toggleAttribute('data-too-small', small);
    for (const child of [this.gameEl, this.inputEl, ...[...this.shells.values()].map((s) => s.el)]) {
      child.inert = small;
    }
    if (small) this.cancelDrag();
    else if (hadFocus || this.el.ownerDocument.activeElement === this.el.ownerDocument.body) this.onFocusInput();
  }

  /**
   * The resize handles (invisible boxes over the boundaries; ADR 0012,
   * 0178, 0179), each with `data-kind`: `edge` over a dock's edge cell
   * (the gap toward the game: its strip turns hot through the dock
   * layer), `sep` between things stacked above one another, centred on
   * the separator, and `split` between things side by side, one cell wide
   * over the two half-cell insets. What a handle moves is in its data:
   * `a` and `b` (two panes of a stack), `span` (a boundary of a track's
   * stack beside a split: `<track>.<item before>.<item after>`), `outer`
   * and `inner` (two tracks, or with `track` and `item` two parts of that
   * split). The dragged one is marked `data-hot` again after every render
   * (`hotHandle`).
   */
  private renderHandles(r: LayoutResult, cell: { w: number; h: number }): void {
    const doc = this.el.ownerDocument;
    const frag = doc.createDocumentFragment();
    const add = (rect: Rect, axis: 'x' | 'y', kind: 'edge' | 'sep' | 'split', data: Record<string, string>): void => {
      const h = doc.createElement('div');
      h.className = 'wc-handle';
      h.dataset.axis = axis;
      h.dataset.kind = kind;
      Object.assign(h.dataset, data);
      if (this.hotHandle !== null && handleKey(h) === this.hotHandle) h.toggleAttribute('data-hot', true);
      const st = h.style;
      st.left = `${rect.x}px`;
      st.top = `${rect.y}px`;
      st.width = `${rect.w}px`;
      st.height = `${rect.h}px`;
      frag.append(h);
    };
    if (!r.tooSmall) {
      const hz = Math.max(4, Math.round(cell.h * 0.4));
      // A boundary between two docked panes or lanes: a `y` line centred on the separator,
      // an `x` line one cell wide (the two half-cell insets either side of it).
      const sepAt = (x: number, w: number, at: number, data: Record<string, string>): void =>
        add({ x: x * cell.w, y: at * cell.h - hz / 2, w: w * cell.w, h: hz }, 'y', 'sep', data);
      const splitAt = (at: number, y: number, h: number, data: Record<string, string>): void =>
        add({ x: (at - 0.5) * cell.w, y: y * cell.h, w: cell.w, h: h * cell.h }, 'x', 'split', data);
      for (const dock of Object.values(r.docks)) {
        const d = dock.rect;
        if (dock.id === 'right') {
          add({ x: (d.x - DOCK_GAP) * cell.w, y: 0, w: DOCK_GAP * cell.w, h: d.h * cell.h }, 'x', 'edge', { dock: 'right' });
        } else if (dock.id === 'left') {
          add({ x: (d.x + d.w) * cell.w, y: 0, w: DOCK_GAP * cell.w, h: d.h * cell.h }, 'x', 'edge', { dock: 'left' });
        } else if (dock.id === 'top') {
          add({ x: d.x * cell.w, y: (d.y + d.h) * cell.h, w: d.w * cell.w, h: DOCK_GAP * cell.h }, 'y', 'edge', { dock: 'top' });
        } else {
          add({ x: d.x * cell.w, y: (d.y - DOCK_GAP) * cell.h, w: d.w * cell.w, h: DOCK_GAP * cell.h }, 'y', 'edge', { dock: 'bottom' });
        }
        const side = isSideDock(dock.id);
        const towardEdge = dock.id === 'left' || dock.id === 'top';
        // A boundary across the dock between two neighbours `outer` and `inner` (tracks, or parts of
        // a split). A 1-row one (a bare script pane, ADR 0065) keeps its row: the handle goes on the
        // upper part of the lower one's first row then, and two 1-row neighbours get none.
        const crossAt = (outer: Rect, inner: Rect, data: Record<string, string>): void => {
          const first = towardEdge ? outer : inner;
          const second = towardEdge ? inner : outer;
          if (side) splitAt(first.x + first.w, first.y, first.h, data);
          else if (first.h > 1 && second.h > 1) sepAt(first.x, first.w, first.y + first.h, data);
          else if (first.h > 1) add({ x: first.x * cell.w, y: (first.y + first.h) * cell.h - hz, w: first.w * cell.w, h: hz }, 'y', 'sep', data);
          else if (second.h > 1) add({ x: second.x * cell.w, y: second.y * cell.h, w: second.w * cell.w, h: hz }, 'y', 'sep', data);
        };
        // The boundaries between the panes of one stack, across `l` (a track or a part).
        const stackAt = (l: Rect, boxes: readonly PaneBox[], splits: readonly SplitBox[] = []): void => {
          for (let i = 0; i + 1 < boxes.length; i++) {
            const a = boxes[i]!;
            const b = boxes[i + 1]!;
            // Two panes with a split between them: that boundary is the split's.
            if (splits.some((sp) => sp.item > a.item && sp.item < b.item)) continue;
            const data = { dock: dock.id, a: a.id, b: b.id };
            if (side) sepAt(l.x, l.w, b.rect.y, data);
            else splitAt(b.rect.x, l.y, l.h, data);
          }
        };
        const tracks = dock.tracks;
        for (const t of tracks) {
          const own = r.panes.filter((p) => p.dock === dock.id && p.track === t.index);
          stackAt(t.rect, own.filter((p) => p.part === null), t.splits);
          for (const sp of t.splits) {
            for (const part of sp.parts) stackAt(part.rect, own.filter((p) => p.item === sp.item && p.part === part.index));
            // Part boundaries (ADR 0179).
            for (let k = 0; k + 1 < sp.parts.length; k++) {
              const outer = sp.parts[k]!;
              const inner = sp.parts[k + 1]!;
              crossAt(outer.rect, inner.rect, { dock: dock.id, track: String(t.index), item: String(sp.item), outer: String(outer.index), inner: String(inner.index) });
            }
          }
          // A split and what lies before and after it in the track's stack (ADR 0179), across the whole track.
          const entries = trackEntries(r, dock.id, t);
          for (let k = 0; k + 1 < entries.length; k++) {
            const a = entries[k]!;
            const b = entries[k + 1]!;
            if (!('parts' in a) && !('parts' in b)) continue;
            const data = { dock: dock.id, span: `${t.index}.${a.item}.${b.item}` };
            const at = side ? b.rect.y : b.rect.x;
            if (side) sepAt(t.rect.x, t.rect.w, at, data);
            else splitAt(at, t.rect.y, t.rect.h, data);
          }
        }
        // Track boundaries (ADR 0179).
        for (let k = 0; k + 1 < tracks.length; k++) {
          const outer = tracks[k]!;
          const inner = tracks[k + 1]!;
          crossAt(outer.rect, inner.rect, { dock: dock.id, outer: String(outer.index), inner: String(inner.index) });
        }
      }
    }
    this.handlesEl.replaceChildren(frag);
  }

  /** Marks the edge strip of `dock` hot (its handle hovered or dragged), or none. */
  private markEdge(): void {
    const d = this.drag;
    const dragged = d && d.kind === 'dock' ? d.dock : null;
    this.dockEls.setHot(dragged ?? (this.drag ? null : this.hoverEdge));
  }

  /** The pointer moved onto another element: an edge handle under it lights its dock's strip. */
  private readonly onPointerOver = (e: PointerEvent): void => {
    const t = e.type === 'pointerleave' ? null : (e.target as HTMLElement | null);
    const h = t?.closest?.<HTMLElement>('.wc-handle[data-kind="edge"]');
    const dock = (h?.dataset.dock as DockId | undefined) ?? null;
    if (dock === this.hoverEdge) return;
    this.hoverEdge = dock;
    this.markEdge();
  };

  // ------------------------------------------------------------- pointers

  private local(e: PointerEvent | MouseEvent): { x: number; y: number } {
    const r = this.el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    this.swallowMouseDown = false;
    this.swallowClick = false;
    // A soft-grip press that never moved (released outside the cockpit) is forgotten.
    if (this.drag?.kind === 'move' && this.drag.soft && !this.drag.active) this.drag = null;
    // A phone never arranges panes (ADR 0075 §3).
    if (this.phone || this.drag || !this.last || this.last.tooSmall) return;
    const t = e.target as HTMLElement;
    const floating = t.closest<HTMLElement>('.wc-pane[data-floating]');
    if (floating) {
      const fid = floating.dataset.pane as PaneId;
      if (this.temps.has(fid)) this.raiseTemp(fid);
      else this.raise(fid);
    }
    if (e.button !== 0) return;
    const grip = t.closest<HTMLElement>('.wc-pane-grip');
    const edge = t.closest<HTMLElement>('.wc-float-handle');
    const handle = t.closest<HTMLElement>('.wc-handle');
    const { x, y } = this.local(e);
    const cell = this.cells.get();
    const boxOf = (id: PaneId): PaneBox | undefined => this.last!.panes.find((p) => p.id === id);
    if (edge && floating) {
      const id = floating.dataset.pane as PaneId;
      const b = boxOf(id);
      if (!b) return;
      this.drag = {
        kind: 'float',
        id,
        edges: edge.dataset.edge!,
        pointerId: e.pointerId,
        x0: x,
        y0: y,
        rect: b.rect,
        min: floatMin(id, b.framed),
        base: this.settings.get().layout,
        temp: this.temps.has(id),
      };
      this.showShield(edge.dataset.edge!);
    } else if (grip) {
      const id = grip.dataset.grip as PaneId;
      const b = boxOf(id);
      const grab = b ? { x: Math.floor(x / cell.w) - b.rect.x, y: Math.floor(y / cell.h) - b.rect.y } : { x: 0, y: 0 };
      this.drag = { kind: 'move', id, pointerId: e.pointerId, x0: x, y0: y, grab, active: false, target: null, x, y, shift: e.shiftKey };
    } else if (!handle && this.contentGrip(t, e)) {
      // A script pane's own grip cells (`pane:setGrip`, ADR 0065 round
      // 1): a move as from the title row, the grabbing cursor at once,
      // and the click at its end never reaches the pane.
      const id = t.closest<HTMLElement>('.wc-pane')!.dataset.pane as PaneId;
      const b = boxOf(id);
      const grab = b ? { x: Math.floor(x / cell.w) - b.rect.x, y: Math.floor(y / cell.h) - b.rect.y } : { x: 0, y: 0 };
      this.drag = { kind: 'move', id, pointerId: e.pointerId, x0: x, y0: y, grab, active: false, target: null, x, y, shift: e.shiftKey };
      this.swallowClick = true;
      this.shells.get(id)?.cancelPress();
      this.showShield('move');
    } else if (!handle && this.softGrip(t, y / cell.h)) {
      // A borderless script pane's top content row (ADR 0065): a move
      // only once the pointer travels; until then the press is the
      // pane's own (a link click, a text selection).
      const pane = t.closest<HTMLElement>('.wc-pane')!;
      const id = pane.dataset.pane as PaneId;
      const b = boxOf(id)!;
      const grab = { x: Math.floor(x / cell.w) - b.rect.x, y: Math.floor(y / cell.h) - b.rect.y };
      this.drag = { kind: 'move', id, pointerId: e.pointerId, x0: x, y0: y, grab, active: false, target: null, x, y, shift: e.shiftKey, soft: true };
      return;
    } else if (handle) {
      const dock = handle.dataset.dock as DockId;
      const base = this.settings.get().layout;
      if (handle.dataset.a && handle.dataset.b) {
        const box = (id: string): PaneBox | undefined => this.last!.panes.find((p) => p.id === id);
        const a = box(handle.dataset.a);
        const b = box(handle.dataset.b);
        if (!a || !b) return;
        const side = isSideDock(dock);
        const size = (p: PaneBox): number => (side ? p.content.h : p.content.w);
        // A track that is short of space is frozen at what it shows now, so
        // the boundary follows the pointer exactly (ADR 0012). A track
        // with a split (ADR 0179) is always frozen: its panes and parts
        // share the track's length.
        let frozen = base;
        const tb = this.last.docks[dock]?.tracks.find((t) => t.index === a.track);
        if (tb && (tb.splits.length > 0 || tb.mode === 'scaled')) frozen = this.freezeTrack(base, dock, tb.index);
        this.drag = {
          kind: 'panes',
          dock,
          pointerId: e.pointerId,
          a: { id: a.id, size: size(a) },
          b: { id: b.id, size: size(b) },
          cell0: side ? Math.floor(y / cell.h) : Math.floor(x / cell.w),
          base: frozen,
        };
      } else if (handle.dataset.span) {
        const [ti, ai, bi] = handle.dataset.span.split('.').map(Number) as [number, number, number];
        const tb = this.last.docks[dock]?.tracks.find((t) => t.index === ti);
        if (!tb) return;
        const side = isSideDock(dock);
        const size = (p: PaneBox): { id: PaneId; size: number } => ({ id: p.id, size: side ? p.content.h : p.content.w });
        const own = this.last.panes.filter((p) => p.dock === dock && p.track === ti);
        // The panes of item `item` that touch the boundary: the pane itself, or one of every shown part.
        const touching = (item: number, last: boolean): PaneBox[] | null => {
          const sp = tb.splits.find((x) => x.item === item);
          if (!sp) return own.filter((p) => p.item === item && p.part === null);
          const out: PaneBox[] = [];
          for (const part of sp.parts) {
            const bs = own.filter((p) => p.item === item && p.part === part.index);
            const b = last ? bs[bs.length - 1] : bs[0];
            if (!b) return null;
            out.push(b);
          }
          return out;
        };
        const before = touching(ai, true);
        const after = touching(bi, false);
        if (!before?.length || !after?.length) return;
        this.drag = {
          kind: 'span',
          dock,
          pointerId: e.pointerId,
          before: before.map(size),
          after: after.map(size),
          cell0: side ? Math.floor(y / cell.h) : Math.floor(x / cell.w),
          base: this.freezeTrack(base, dock, ti),
        };
      } else if (handle.dataset.outer && handle.dataset.inner && handle.dataset.item) {
        const at = { track: Number(handle.dataset.track), item: Number(handle.dataset.item) };
        const sp = this.last.docks[dock]?.tracks.find((t) => t.index === at.track)?.splits.find((x) => x.item === at.item);
        const outer = Number(handle.dataset.outer);
        const inner = Number(handle.dataset.inner);
        if (!sp || !sp.parts.some((q) => q.index === outer) || !sp.parts.some((q) => q.index === inner)) return;
        const side = isSideDock(dock);
        this.drag = {
          kind: 'parts',
          dock,
          pointerId: e.pointerId,
          at,
          shown: sp.parts.map((q) => ({ part: q.index, size: side ? q.rect.w : q.rect.h, min: q.min })),
          outer,
          inner,
          cell0: side ? Math.floor(x / cell.w) : Math.floor(y / cell.h),
          base,
        };
      } else if (handle.dataset.outer && handle.dataset.inner) {
        const tracks = this.last.docks[dock]?.tracks ?? [];
        const side = isSideDock(dock);
        const tb = (i: string): TrackBox | undefined => tracks.find((t) => t.index === Number(i));
        const outer = tb(handle.dataset.outer);
        const inner = tb(handle.dataset.inner);
        if (!outer || !inner) return;
        const cross = (t: TrackBox): number => (side ? t.rect.w : t.rect.h);
        this.drag = {
          kind: 'tracks',
          dock,
          pointerId: e.pointerId,
          outer: { track: outer.index, size: cross(outer), min: outer.min },
          inner: { track: inner.index, size: cross(inner), min: inner.min },
          cell0: side ? Math.floor(x / cell.w) : Math.floor(y / cell.h),
          base,
        };
      } else {
        const shown = this.last.docks[dock]?.tracks ?? [];
        if (!shown.length) return;
        const last = this.last;
        const cross = (t: TrackBox): number => (isSideDock(dock) ? t.rect.w : t.rect.h);
        const tracks = shown.map((t) => ({ track: t.index, size: cross(t), min: t.min, fixed: isBarTrack(t, last) }));
        // A dock of bars only: its innermost one follows the edge, as a lone bar always did.
        if (tracks.every((t) => t.fixed)) tracks[tracks.length - 1]!.fixed = false;
        this.drag = { kind: 'dock', dock, tracks, pointerId: e.pointerId, base };
      }
      this.hotHandle = handleKey(handle);
      handle.toggleAttribute('data-hot', true);
      this.showShield(handle.dataset.axis!);
      this.markEdge();
      // The game's size is told once, after the release (`endDrag`).
      this.holdSize(true);
    } else {
      return;
    }
    this.swallowMouseDown = true;
    e.preventDefault();
    try {
      // On the cockpit itself: handles are re-created by every relayout.
      this.el.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic events have no active pointer */
    }
  };

  /**
   * `m` with every shown pane of track `track` of `dock` frozen at the
   * content size it shows now (its `desired` along the dock), so a resize
   * in a track with a split (ADR 0179) moves only the cells it should.
   */
  private freezeTrack(m: LayoutModel, dock: DockId, track: number): LayoutModel {
    const side = isSideDock(dock);
    const all: Partial<Record<PaneId, number>> = {};
    for (const p of this.last?.panes ?? []) if (p.dock === dock && p.track === track) all[p.id] = side ? p.content.h : p.content.w;
    return setDesired(m, all);
  }

  /**
   * True when `t` (pressed at cockpit row `row`) is the top content row of
   * an ordinary script pane with no title row outside its content
   * (`data-titled`: borderless, or bare in a dock), and not one of its text fields or
   * its scroll indicator: a soft grip (ADR 0065).
   */
  private softGrip(t: HTMLElement, row: number): boolean {
    const pane = t.closest<HTMLElement>('.wc-pane-script');
    if (!pane || pane.hasAttribute('data-titled') || !this.el.contains(pane)) return false;
    const id = pane.dataset.pane as PaneId;
    if (this.temps.has(id) || !this.present.has(id)) return false;
    if (t.closest('.wc-spane-field, .wc-spane-more, .wc-pane-close, .wc-pane-btn, .wc-float-handle')) return false;
    const b = this.last?.panes.find((p) => p.id === id);
    return !!b && Math.floor(row) === b.content.y;
  }

  /**
   * True when `t` lies in a script pane's content and the press `e` is on
   * its grip cells (`pane:setGrip`, ADR 0065 round 1); not on a text
   * field, the scroll indicator, the close cross or a float handle.
   */
  private contentGrip(t: HTMLElement, e: PointerEvent): boolean {
    const pane = t.closest<HTMLElement>('.wc-pane-script');
    if (!pane || !this.el.contains(pane) || !t.closest('.wc-pane-content')) return false;
    const id = pane.dataset.pane as PaneId;
    if (!this.present.has(id) && !this.temps.has(id)) return false;
    if (t.closest('.wc-spane-field, .wc-spane-more, .wc-pane-close, .wc-pane-btn, .wc-float-handle')) return false;
    return this.shells.get(id)?.gripAt(e.clientX, e.clientY) ?? false;
  }

  /** Eats the click that ends a soft-grip drag, so no link under it fires. */
  private readonly onClickCapture = (e: MouseEvent): void => {
    if (!this.swallowClick) return;
    this.swallowClick = false;
    e.stopPropagation();
    e.preventDefault();
  };

  private readonly onMouseDown = (e: MouseEvent): void => {
    // Grips, handles and the gaps between panes never take the focus.
    const t = e.target as HTMLElement;
    if (this.swallowMouseDown || t === this.el || t === this.handlesEl || t.closest('.wc-pane-close, .wc-pane-btn')) {
      e.preventDefault();
    }
    this.swallowMouseDown = false;
  };

  private readonly onMouseUp = (e: MouseEvent): void => {
    if (this.drag) return;
    const t = e.target as HTMLElement;
    // The output and input handle their own; a script pane's text field keeps its focus,
    // also one a link just focused (links fire on pointerup, before this mouseup).
    // The windows (ADR 0103) set their own focus on the press: a mouseup that
    // reaches here from inside one (an editor's CodeMirror, `data-wc-native-mouse`)
    // must not hand the keys back to the game.
    // A pane's own field (`data-wc-own-keys`: the Comm reply and search) keeps the keys too.
    if (t.closest('.wc-output, .wc-input-slot, .wc-spane-field, .wc-windows-host, [data-wc-own-keys]')) return;
    if ((this.el.ownerDocument.activeElement as HTMLElement | null)?.closest?.('.wc-spane-field, [data-wc-own-keys]')) return;
    const sel = this.el.ownerDocument.getSelection();
    if (sel && !sel.isCollapsed && this.el.contains(sel.anchorNode)) return;
    this.onFocusInput();
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointerId || !this.last) return;
    const { x, y } = this.local(e);
    const cell = this.cells.get();
    const r = this.last;
    if (d.kind === 'move') {
      if (!d.active) {
        if (Math.hypot(x - d.x0, y - d.y0) < DRAG_THRESHOLD) return;
        d.active = true;
        if (d.soft) {
          // The press becomes a move: take the pointer, drop any text
          // selection it started, and eat the click at its end.
          this.swallowClick = true;
          this.shells.get(d.id)?.cancelPress();
          this.el.ownerDocument.getSelection()?.removeAllRanges();
          try {
            this.el.setPointerCapture(e.pointerId);
          } catch {
            /* synthetic events have no active pointer */
          }
        }
        this.showShield('move');
        this.shells.get(d.id)!.el.toggleAttribute('data-dragging', true);
      }
      d.x = x;
      d.y = y;
      d.shift = e.shiftKey;
      d.target = this.dropTarget(x, y, d.id, d.grab, d.shift);
      this.showTarget(d.target);
      return;
    }
    if (d.kind === 'float') {
      const dx = Math.round((x - d.x0) / cell.w);
      const dy = Math.round((y - d.y0) / cell.h);
      const rect = resizeRect(d.rect, d.edges, dx, dy, d.min, r.cols, r.rows);
      if (d.temp) {
        const p = this.tempPreview;
        if (p?.id === d.id && sameRect(p.rect, rect)) return;
        this.tempPreview = { id: d.id, rect };
        this.scheduleRelayout();
        return;
      }
      this.setPreview(setFloatRect(d.base, d.id, rect));
      return;
    }
    if (d.kind === 'dock') {
      // The dock's new outer size from the pointer; every track takes its
      // share of it, in proportion to its size at the press (ADR 0179
      // "Resizing"). One model operation and one allocation a step.
      const H = r.rows;
      let size: number;
      let max: number;
      if (d.dock === 'bottom' || d.dock === 'top') {
        // The other of the two keeps what it shows now.
        const other = r.docks[d.dock === 'bottom' ? 'top' : 'bottom'];
        const row = Math.floor(y / cell.h);
        size = d.dock === 'bottom' ? H - DOCK_GAP - row : row;
        max = H - INPUT_ROWS - DOCK_GAP - GAME_MIN_ROWS - (other ? other.rect.h + DOCK_GAP : 0);
      } else {
        const col = Math.floor(x / cell.w);
        size = d.dock === 'right' ? r.cols - DOCK_GAP - col : col;
        const other = r.docks[d.dock === 'right' ? 'left' : 'right'];
        max = r.cols - GAME_MIN_COLS - DOCK_GAP - (other ? other.rect.w + DOCK_GAP : 0);
      }
      const min = d.tracks.reduce((n, t) => n + (t.fixed ? t.size : t.min), 0);
      if (max < min) return;
      this.setPreview(scaleDock(d.base, d.dock, d.tracks, Math.max(min, Math.min(max, size))));
      return;
    }
    if (d.kind === 'span') {
      const side = isSideDock(d.dock);
      const moved = (side ? Math.floor(y / cell.h) : Math.floor(x / cell.w)) - d.cell0;
      this.setPreview(setDesired(d.base, shiftSplitBoundary(d.before, d.after, d.dock, moved)));
      return;
    }
    if (d.kind === 'tracks' || d.kind === 'parts') {
      const side = isSideDock(d.dock);
      const moved = (side ? Math.floor(x / cell.w) : Math.floor(y / cell.h)) - d.cell0;
      // The outer one grows when the boundary moves away from the screen edge.
      const sign = d.dock === 'left' || d.dock === 'top' ? 1 : -1;
      if (d.kind === 'tracks') this.setPreview(shiftTracks(d.base, d.dock, d.outer, d.inner, sign * moved));
      else this.setPreview(shiftParts(d.base, d.dock, d.at, d.shown, d.outer, d.inner, sign * moved));
      return;
    }
    const side = isSideDock(d.dock);
    const delta = (side ? Math.floor(y / cell.h) : Math.floor(x / cell.w)) - d.cell0;
    const n = shiftBoundary(d.a, d.b, d.dock, delta);
    this.setPreview(setDesired(d.base, { [d.a.id]: n.a, [d.b.id]: n.b }));
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointerId) return;
    if (d.kind === 'move' && d.soft && !d.active) {
      // A plain click on a soft grip: the pane's own (a link).
      this.drag = null;
      return;
    }
    const temp = 'id' in d ? this.temps.get(d.id) : undefined;
    if (temp) {
      // A temporary pane: its new rectangle stays in memory.
      const rect = d.kind === 'move' ? (d.active && d.target?.kind === 'float' ? d.target.rect : null) : this.tempPreview?.rect;
      if (rect && temp.group) this.dropGrouped((d as { id: PaneId }).id, temp, rect, d.kind !== 'move');
      else if (rect) {
        temp.rect = { ...rect };
        temp.onPlace();
      }
    } else if (d.kind === 'move') {
      if (d.active && d.target) {
        const t = d.target;
        this.settings.update((draft) => {
          draft.layout = applyDrop(draft.layout, d.id, t);
        });
      }
    } else if (this.preview) {
      const m = this.preview;
      this.settings.update((draft) => {
        draft.layout = m;
      });
    }
    this.endDrag();
    this.onFocusInput();
  };

  private readonly onPointerCancel = (e: PointerEvent): void => {
    if (this.drag && e.pointerId === this.drag.pointerId) {
      // lostpointercapture also follows a normal pointerup, which already ended the drag.
      this.cancelDrag();
    }
  };

  private cancelDrag(): void {
    if (!this.drag) return;
    this.endDrag();
  }

  private endDrag(): void {
    // A resize held the game's size back (`holdSize`): the last one goes out after the release's relayout.
    if (this.drag && this.drag.kind !== 'move' && this.drag.kind !== 'float') this.holdSize(false);
    this.drag = null;
    this.hotHandle = null;
    for (const h of this.handlesEl.querySelectorAll('[data-hot]')) h.removeAttribute('data-hot');
    this.markEdge();
    this.preview = null;
    this.tempPreview = null;
    this.ghosts.clear();
    this.barEl.hidden = true;
    this.ghostEl.hidden = true;
    this.shieldEl.hidden = true;
    delete this.shieldEl.dataset.drag;
    this.el.removeAttribute('data-shield');
    for (const s of this.shells.values()) s.el.removeAttribute('data-dragging');
    this.scheduleRelayout();
  }

  /**
   * Shows the drag shield with the cursor for `kind` (`move`, a handle axis
   * or a float edge). Pointer capture stays on the cockpit, so the shield
   * only decides the cursor and keeps text from being selected; without
   * capture its events still bubble to the cockpit's listeners.
   */
  private showShield(kind: string): void {
    this.shieldEl.dataset.drag = kind;
    this.shieldEl.hidden = false;
    // An attribute, not `:has(> .wc-drag-shield…)` in layout.css: Chromium paid ≈ 1.7 ms of style
    // work per output flush for a `:not(:has())` guard on the hover rules (stage 40d).
    this.el.setAttribute('data-shield', '');
  }

  private setPreview(m: LayoutModel): void {
    if (this.preview && JSON.stringify(this.preview) === JSON.stringify(m)) return;
    this.preview = m;
    this.scheduleRelayout();
  }

  /** Brings a floating pane to the front (writes the settings if that changes the order). */
  private raise(id: PaneId): void {
    const layout = this.settings.get().layout;
    const m = raisePane(layout, id);
    if (m === layout) return;
    this.settings.update((draft) => {
      draft.layout = m;
    });
  }

  /**
   * Shows where the dragged pane would land: over the game the outline of
   * the float; in a dock the insertion bar and a dashed, tinted outline of
   * the box the pane gets (`data-kind`: `dock`, `span`, `split`, `part` or
   * `track`), so a split of one pane, a new part and a new whole track read
   * apart before the drop.
   */
  private showTarget(t: DropTarget | null): void {
    const docked = t !== null && t.kind !== 'float';
    const ghost = !t ? null : t.kind === 'float' ? t.rect : t.ghost;
    const span = t?.kind === 'span';
    this.barEl.hidden = !docked;
    this.ghostEl.hidden = !ghost;
    this.barEl.toggleAttribute('data-span', span);
    this.ghostEl.toggleAttribute('data-span', span);
    if (docked) {
      placePx(this.barEl, t.bar);
      this.barEl.dataset.dock = t.dock;
      this.barEl.dataset.kind = t.kind;
      this.ghostEl.dataset.kind = t.kind;
    } else {
      delete this.barEl.dataset.kind;
      delete this.ghostEl.dataset.kind;
    }
    if (ghost) placeEl(this.ghostEl, ghost, this.cells.get());
  }

  /** Shift went down or up while a pane is dragged: the target follows at once, without a pointer move (ADR 0179). */
  private readonly onShift = (e: KeyboardEvent): void => {
    const d = this.drag;
    if (e.key !== 'Shift' || !d || d.kind !== 'move' || !d.active) return;
    const shift = e.type === 'keydown';
    if (shift === d.shift) return;
    d.shift = shift;
    d.target = this.dropTarget(d.x, d.y, d.id, d.grab, shift);
    this.showTarget(d.target);
  };

  /**
   * The outline of dock target `t` for pane `id` (cells), or null when the
   * drop would not show the pane: the box it gets in the layout after the
   * drop (allocated; its size and its place across the dock), laid along
   * the dock where the drop is on the layout as it is now (`GhostFit`).
   * The allocation is kept per target while the layout stands, so a
   * pointer that moves over one target allocates once.
   */
  private dropGhost(id: PaneId, t: DockDrop, r: LayoutResult, s: Readonly<Settings>): Rect | null {
    if (this.ghostsOf !== s.layout) {
      this.ghosts.clear();
      this.ghostsOf = s.layout;
    }
    const { bar: _bar, fit, ...what } = t;
    const key = `${id}|${r.cols}x${r.rows}|${JSON.stringify(what)}`;
    let g = this.ghosts.get(key);
    if (g === undefined) {
      const res = allocate({
        layout: applyDrop(s.layout, id, t),
        panes: s.panes,
        present: this.present,
        cols: r.cols,
        rows: r.rows,
        barCells: this.inputBar,
        squeezeSides: this.squeezeSides,
        bare: this.bare,
      });
      g = res.panes.find((p) => p.id === id)?.rect ?? null;
      this.ghosts.set(key, g);
    }
    return g && fitGhost(t.dock, g, fit);
  }

  /**
   * Where pane `id` dragged to (x, y) px would land, or null (the drop
   * changes nothing). `grab` is the pressed cell relative to the pane's
   * top-left cell, so a floating pane keeps its offset under the pointer.
   * `float` (Shift held): the pane floats wherever the pointer is.
   *
   * A pane, docked or floating, docks anywhere over a shown dock (ADR 0179
   * "Dropping a pane"; the geometry is src/layout/drop-zones.ts and the
   * file header) and on the screen edge of a hidden dock (2 cells; the top
   * one half a row). Anywhere else, and always for a temporary pane, it
   * floats.
   */
  dropTarget(x: number, y: number, id: PaneId, grab: { x: number; y: number } = { x: 0, y: 0 }, float = false): DropTarget | null {
    const r = this.last;
    if (!r || r.tooSmall) return null;
    const cell = this.cells.get();
    const cx = x / cell.w;
    const cy = y / cell.h;
    const H = r.rows;
    const T = Math.max(2, Math.round(cell.h / 4));
    const s = this.settings.get();
    const layout = s.layout;
    // A temporary pane only floats: no dock takes it.
    const isTemp = this.temps.has(id);
    const isFloating = isTemp || findFloat(layout, id) >= 0;
    // The dragged pane has a heading row when docked (not a bare script pane, ADR 0065).
    const titled = isTemp || !this.bare.has(id);
    const W = r.cols * cell.w;
    const clampBar = (b: Rect): Rect => {
      const bx = Math.max(0, Math.min(W - b.w, b.x));
      const by = Math.max(0, Math.min(H * cell.h - b.h, b.y));
      return { ...b, x: bx, y: by };
    };

    const inRect = (d: Rect, px: number, py: number): boolean => px >= d.x && px < d.x + d.w && py >= d.y && py < d.y + d.h;
    // The low (left/upper) side of a box faces the screen edge in the left and top docks.
    const lowIsEdge = (dock: DockId): boolean => dock === 'left' || dock === 'top';
    const done = (t: DockDrop): DropTarget => {
      const { fit: _fit, ...target } = t;
      return { ...target, ghost: this.dropGhost(id, t, r, s) } as DropTarget;
    };

    // Into the stack of the pane under (px, py), among `boxes` (the shown
    // panes of one stack): before it from its first half, after
    // it from its second. Null when no pane is there.
    const place = (dock: DockId, boxes: readonly PaneBox[], px: number, py: number): { index: number; at: number } | null => {
      const side = isSideDock(dock);
      const pos = side ? py : px;
      for (const b of boxes) {
        const start = side ? b.rect.y : b.rect.x;
        const len = side ? b.rect.h : b.rect.w;
        if (pos < start || pos >= start + len) continue;
        return pos < start + len / 2 ? { index: b.index, at: start } : { index: b.index + 1, at: start + len };
      }
      return null;
    };
    // The insertion bar across `d` at `at` cells along the dock.
    const barAcross = (dock: DockId, d: Rect, at: number): Rect =>
      clampBar(
        isSideDock(dock)
          ? { x: d.x * cell.w, y: at * cell.h - T / 2, w: d.w * cell.w, h: T }
          : { x: at * cell.w - T / 2, y: d.y * cell.h, w: T, h: d.h * cell.h },
      );
    // The bar along the edge of `l` (a dock, a part or a pane) at its low (left/upper) or high side.
    const barAlong = (dock: DockId, l: Rect, low: boolean): Rect => {
      const side = isSideDock(dock);
      const edge = side ? (low ? l.x : l.x + l.w) : low ? l.y : l.y + l.h;
      return clampBar(
        side
          ? { x: edge * cell.w - T / 2, y: l.y * cell.h, w: T, h: l.h * cell.h }
          : { x: l.x * cell.w, y: edge * cell.h - T / 2, w: l.w * cell.w, h: T },
      );
    };

    // Into a stack (a track without a shown split, or a part) at the pane under (px, py).
    const insert = (dock: DockId, stack: StackRef, area: Rect, boxes: readonly PaneBox[], px: number, py: number): DockDrop | null => {
      const at = place(dock, boxes, px, py);
      if (!at || movePane(layout, id, dock, stack, at.index) === layout) return null;
      const { from: lo, to: hi } = alongOf(dock, area);
      return { kind: 'dock', dock, stack, index: at.index, open: false, bar: barAcross(dock, area, at.at), fit: { at: at.at, lo, hi } };
    };

    // The size of a new track of `dock`: its default, less when the game
    // pane has no room for that; null when the dragged pane's minimum does
    // not fit.
    const freshSize = (dock: DockId): number | null => {
      const room = isSideDock(dock) ? r.game.w - GAME_MIN_COLS : r.game.h - GAME_MIN_ROWS;
      const size = Math.min(defaultDockSize(dock), room);
      return size < paneCrossMin(id, dock, titled) ? null : size;
    };

    // A new track of the dock's whole length (ADR 0179), at its screen
    // edge or at its game edge; the bar runs along that edge of the dock.
    // A pane that is alone in a track of this dock takes the track there at
    // the size it has. `undefined`: no room, or the drop changes nothing.
    const newTrack = (dock: DockBox, where: 'edge' | 'game'): DockDrop | undefined => {
      const at = where === 'edge' ? dock.tracks[0]!.index : dock.tracks[dock.tracks.length - 1]!.index + 1;
      if (isNoopNewTrack(layout, id, dock.id, at)) return undefined;
      const from = findPane(layout, id);
      const own = from && from.dock === dock.id && aloneInTrack(layout, from) ? layout.docks[dock.id].tracks[from.track]!.size : null;
      const size = own ?? freshSize(dock.id);
      if (size === null) return undefined;
      return { kind: 'track', dock: dock.id, at, size, bar: barAlong(dock.id, dock.rect, (where === 'edge') === lowIsEdge(dock.id)), fit: alongOf(dock.id, dock.rect) };
    };

    // A new part (ADR 0179) beside `part` of a split, on its side toward
    // the game or toward the screen edge; the bar runs along that side of
    // the part. `undefined` when the track is too narrow for one more part
    // or the drop changes nothing (the insert applies then).
    const newPart = (dock: DockId, t: TrackBox, sp: SplitBox, part: PartBox, toward: 'edge' | 'game'): DockDrop | undefined => {
      const cross = isSideDock(dock) ? sp.rect.w : sp.rect.h;
      const need = sp.parts.reduce((n, q) => n + (q.panes.length === 1 && q.panes[0] === id ? 0 : q.min), 0);
      if (cross - need < paneCrossMin(id, dock, titled)) return undefined;
      const at = toward === 'edge' ? part.index : part.index + 1;
      if (isNoopNewPart(layout, id, dock, { track: t.index, item: sp.item }, at)) return undefined;
      return { kind: 'part', dock, track: t.index, item: sp.item, at, bar: barAlong(dock, part.rect, (toward === 'edge') === lowIsEdge(dock)), fit: alongOf(dock, sp.rect) };
    };

    // Pane `b`, an item of track `t`, split in two with the dragged pane
    // on its game side (ADR 0179); the bar runs along that side of the
    // pane. `undefined` when the track is too narrow for two parts or `b`
    // is the dragged pane (the insert applies then).
    const split = (dock: DockId, t: TrackBox, b: PaneBox): DockDrop | undefined => {
      if (b.id === id) return undefined;
      const cross = isSideDock(dock) ? t.rect.w : t.rect.h;
      if (cross < paneCrossMin(b.id, dock, b.docked?.head !== 0) + paneCrossMin(id, dock, titled)) return undefined;
      return { kind: 'split', dock, target: b.id, bar: barAlong(dock, b.rect, !lowIsEdge(dock)), fit: alongOf(dock, b.rect) };
    };

    // Into the items of a track that shows a split (ADR 0179; the spans of
    // ADR 0067) at `index`, with a track-wide bar at `at` (cells along the
    // dock). `undefined` when the move changes nothing.
    const span = (dock: DockId, t: TrackBox, index: number, at: number): DockDrop | undefined => {
      if (movePane(layout, id, dock, { track: t.index }, index) === layout) return undefined;
      const { from: lo, to: hi } = alongOf(dock, t.rect);
      return { kind: 'span', dock, track: t.index, index, bar: barAcross(dock, t.rect, at), fit: { at, lo, hi } };
    };

    // A split's strips (ADR 0179; ADR 0067): its first row (columns) puts
    // the pane into the track just before the split, its last row
    // (columns) just after. Not for a split that is all its track shows
    // and shows one part (it looks like a plain track).
    const strip = (dock: DockId, t: TrackBox, sp: SplitBox, px: number, py: number): DockDrop | undefined => {
      const g = sp.rect;
      if (sp.parts.length < 2 && trackEntries(r, dock, t).length < 2) return undefined;
      const side = isSideDock(dock);
      const depth = side ? 1 : Math.max(1, Math.min(3, Math.floor(g.w / 10)));
      const pos = side ? py - g.y : px - g.x;
      const len = side ? g.h : g.w;
      const start = side ? g.y : g.x;
      if (pos < depth) return span(dock, t, sp.item, start);
      if (pos >= len - depth) return span(dock, t, sp.item + 1, start + len);
      return undefined;
    };

    // Over track `t` of `dock` at (px, py): the region of the pane under
    // the pointer decides (`paneZone`, in px).
    const overTrack = (dock: DockBox, t: TrackBox, px: number, py: number): DockDrop | null => {
      const did = dock.id;
      const own = r.panes.filter((p) => p.dock === did && p.track === t.index);
      const zone = (b: PaneBox, sides: { game: boolean; edge: boolean }): PaneZone =>
        paneZone(px * cell.w, py * cell.h, { x: b.rect.x * cell.w, y: b.rect.y * cell.h, w: b.rect.w * cell.w, h: b.rect.h * cell.h }, did, sides);
      const sp = t.splits.find((q) => inRect(q.rect, px, py));
      if (sp) {
        const st = strip(did, t, sp, px, py);
        if (st) return st;
        const part = sp.parts.find((q) => inRect(q.rect, px, py));
        if (!part) return null;
        const boxes = own.filter((p) => p.item === sp.item && p.part === part.index);
        const b = boxes.find((p) => inRect(p.rect, px, py));
        if (b) {
          // The side toward the screen edge of the part at the dock's screen edge is the dock's own band.
          const outermost = t === dock.tracks[0] && part === sp.parts[0];
          const z = zone(b, { game: true, edge: !outermost });
          const np = z === 'game' || z === 'edge' ? newPart(did, t, sp, part, z) : undefined;
          if (np) return np;
        }
        return insert(did, { track: t.index, item: sp.item, part: part.index }, part.rect, boxes, px, py);
      }
      const direct = own.filter((p) => p.part === null);
      const b = direct.find((p) => inRect(p.rect, px, py));
      if (b && zone(b, { game: true, edge: false }) === 'game') {
        const cut = split(did, t, b);
        if (cut) return cut;
      }
      if (t.splits.length > 0) {
        // Among the track's own panes, beside a split: the track-wide bar.
        const at = place(did, direct, px, py);
        return at ? (span(did, t, at.index, at.at) ?? null) : null;
      }
      return insert(did, { track: t.index }, t.rect, direct, px, py);
    };

    // Over shown dock `dock` at (px, py), a point inside its box.
    const overDock = (dock: DockBox, px: number, py: number): DockDrop | null => {
      const did = dock.id;
      const d = dock.rect;
      const first = dock.tracks[0]!;
      if (titled && isBarTrack(first, r) && inRect(first.rect, px, py)) {
        // A bar track at the screen edge (only bare script panes, ADR
        // 0065) stays the bar's: the pane joins the next track in, at the
        // pointer along the dock, or opens a new track just inside the bar.
        const next = dock.tracks[1];
        if (next) {
          const n = next.rect;
          return overTrack(dock, next, Math.max(n.x, Math.min(n.x + n.w - 0.5, px)), Math.max(n.y, Math.min(n.y + n.h - 0.5, py)));
        }
        const size = freshSize(did);
        const at = first.index + 1;
        if (size === null || isNoopNewTrack(layout, id, did, at)) return null;
        // The bar's inner edge: its high side in the left/top dock.
        return { kind: 'track', dock: did, at, size, bar: barAlong(did, first.rect, !lowIsEdge(did)), fit: alongOf(did, d) };
      }
      // The band at the screen edge: a new track of the dock's whole length there.
      const fromEdge = did === 'left' ? px - d.x : did === 'right' ? d.x + d.w - px : did === 'top' ? py - d.y : d.y + d.h - py;
      if (fromEdge < edgeBandCells(did, isSideDock(did) ? d.w : d.h)) {
        const nt = newTrack(dock, 'edge');
        if (nt) return nt;
      }
      const t = dock.tracks.find((q) => inRect(q.rect, px, py));
      return t ? overTrack(dock, t, px, py) : null;
    };

    // The strip toward the game (ADR 0179): the dock's gap cell, where its
    // border is drawn, and `gameStripReach` beyond it into the game.
    const gameStrip = (dock: DockBox): Rect => {
      const d = dock.rect;
      const depth = DOCK_GAP + gameStripReach(dock.id);
      if (dock.id === 'right') return { x: d.x - depth, y: d.y, w: depth, h: d.h };
      if (dock.id === 'left') return { x: d.x + d.w, y: d.y, w: depth, h: d.h };
      if (dock.id === 'top') return { x: d.x, y: d.y + d.h, w: d.w, h: depth };
      return { x: d.x, y: d.y - depth, w: d.w, h: depth };
    };

    if (!isTemp && !float) {
      const docks = Object.values(r.docks);
      // Inside a dock: the pane under the pointer, or the dock's band at the screen edge.
      for (const dock of docks) {
        if (!inRect(dock.rect, cx, cy)) continue;
        const t = overDock(dock, cx, cy);
        return t && done(t);
      }
      // Outside every dock: a dock's strip toward the game.
      for (const dock of docks) {
        const nt = inRect(gameStrip(dock), cx, cy) ? newTrack(dock, 'game') : undefined;
        if (nt) return done(nt);
      }

      // Screen-edge zones: a hidden dock (not collapsed) opens with its
      // first track at its default size; a shown one takes the pane as at
      // the nearest point of its box (its edge row, ADR 0178, is not in
      // it). The zones follow the docks' extent
      // (ADR 0101, ADR 0102): the left one down to the input row's bottom
      // (where the gap row above the bottom dock starts), the right one there
      // too, or down to the input row's top when the input row runs under the
      // right dock (for a hidden right dock: when it would at its default
      // size), the top one over the game column, the bottom one along the
      // whole bottom edge below those.
      const E = EDGE_CELLS;
      if (cy >= 0 && cy < H) {
        const inGameCol = cx >= r.game.x && cx < r.game.x + r.game.w;
        const leftEnd = r.input.y + r.input.h;
        const underRight = r.docks.right
          ? r.inputSpan === 'screen'
          : !inputFitsGameColumn(r.game.w - defaultDockSize('right') - DOCK_GAP, this.inputBar);
        const rightEnd = underRight ? r.input.y : leftEnd;
        const zone: DockId | null =
          cx < E && cy < leftEnd ? 'left'
          : cx >= r.cols - E && cy < rightEnd ? 'right'
          : cy < TOP_EDGE_ROWS && inGameCol ? 'top'
          : cy >= H - E ? 'bottom'
          : null;
        const shown = zone ? r.docks[zone] : undefined;
        if (shown) {
          const d = shown.rect;
          const t = overDock(shown, Math.max(d.x, Math.min(d.x + d.w - 0.01, cx)), Math.max(d.y, Math.min(d.y + d.h - 0.01, cy)));
          return t && done(t);
        }
        if (zone && !r.collapsed.includes(zone)) {
          const g = r.game;
          // Each bar along the extent the dock opens with (ADR 0101).
          const bar: Record<DockId, Rect> = {
            left: { x: 0, y: 0, w: 2 * T, h: leftEnd * cell.h },
            right: { x: W - 2 * T, y: 0, w: 2 * T, h: rightEnd * cell.h },
            top: { x: g.x * cell.w, y: 0, w: g.w * cell.w, h: 2 * T },
            bottom: { x: 0, y: H * cell.h - 2 * T, w: W, h: 2 * T },
          };
          const index = layout.docks[zone].tracks[0]?.items.length ?? 0;
          return done({ kind: 'dock', dock: zone, stack: { track: 0 }, index, open: true, bar: bar[zone] });
        }
      }
    }

    // Float at the pointer: a floating pane keeps its size, a docked one
    // gets the standard size (ADR 0014 amendment). The pressed cell stays
    // under the pointer as far as the new width allows.
    const box = r.panes.find((p) => p.id === id);
    const keep = isFloating && box?.dock === 'float';
    const size = keep ? { w: box.rect.w, h: box.rect.h } : { w: FLOAT_STANDARD_W, h: FLOAT_STANDARD_H };
    const gx = Math.min(grab.x, size.w - 1);
    const gy = Math.min(grab.y, size.h - 1);
    const rect = clampFloat(
      { x: Math.floor(cx) - gx, y: Math.floor(cy) - gy, ...size },
      floatMin(id, isTemp ? this.tempFramed(id) : paneSettingsOf(s.panes, id).border),
      r.cols,
      H,
    );
    if (box?.dock === 'float' && sameRect(box.rect, rect)) return null;
    return { kind: 'float', rect };
  }
}

/** A shown track of only bare script panes (no heading, ADR 0178): a bar (ADR 0065). */
function isBarTrack(t: TrackBox, r: LayoutResult): boolean {
  return t.panes.every((id) => isScriptPaneId(id) && r.panes.some((p) => p.id === id && p.docked?.head === 0));
}

/**
 * The shown entries of track `t` of `dock` in stack order: its own panes
 * (`PaneBox`, `part` null) and its splits (`SplitBox`), by model item.
 */
function trackEntries(r: LayoutResult, dock: DockId, t: TrackBox): (PaneBox | SplitBox)[] {
  const own = r.panes.filter((p) => p.dock === dock && p.track === t.index && p.part === null);
  return [...own, ...t.splits].sort((a, b) => a.item - b.item);
}

/** Sets a hover button's slot from the cross (layout.css `--slot`), writing only on a change. */
function setSlot(el: HTMLElement, slot: number): void {
  const v = String(slot);
  if (el.style.getPropertyValue('--slot') !== v) el.style.setProperty('--slot', v);
}

/** What identifies a resize handle across renders (its boundary), for `data-hot`. */
function handleKey(h: HTMLElement): string {
  const d = h.dataset;
  return [d.dock, d.a, d.b, d.track, d.item, d.outer, d.inner, d.span].map((v) => v ?? '').join('|');
}

const sameRect = (a: Rect, b: Rect): boolean => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

function placePx(el: HTMLElement, r: Rect): void {
  const st = el.style;
  st.left = `${r.x}px`;
  st.top = `${r.y}px`;
  st.width = `${r.w}px`;
  st.height = `${r.h}px`;
}

/** Phone game layout, landscape: the least width in px of the left column's resize band (a row's height in portrait). */
export const PHONE_SIDE_BAND_PX = 14;
/** The columns the left column's band takes at a cell `cellW` px wide. */
export function phoneSideBandCols(cellW: number): number {
  return cellW > 0 ? Math.max(1, Math.ceil(PHONE_SIDE_BAND_PX / cellW - 1e-6)) : 1;
}
/** The whole cells of a `cols` × `rows` grid that hold the lens's box `b` (px; at least one cell). */
export function lensCells(b: PhoneLensSpot, cell: { w: number; h: number }, cols: number, rows: number): Rect {
  const x = Math.max(0, Math.min(cols - 1, Math.floor(b.left / cell.w + 1e-6)));
  const y = Math.max(0, Math.min(rows - 1, Math.floor(b.top / cell.h + 1e-6)));
  const x1 = Math.max(x + 1, Math.min(cols, Math.ceil((b.left + b.size) / cell.w - 1e-6)));
  const y1 = Math.max(y + 1, Math.min(rows, Math.ceil((b.top + b.size) / cell.h - 1e-6)));
  return { x, y, w: x1 - x, h: y1 - y };
}

/** Phone game layout: what the lens keeps clear above the command row while a keyboard of our own is open, px (its corner keys' overhang). */
const PHONE_OWN_KBD_LENS_PX = 12;

/** Phone game layout: what one allocation is asked for (`Cockpit.allocPhoneGame`). */
interface PhoneAsk {
  bottom: ((landscape: boolean, height: number) => number) | null;
  fits: ((lift: number) => boolean) | null;
  commKeep: boolean;
  hide: PhoneGameHide | null;
}

/** Phone game layout: the limit of `setPhoneLimit` as a function of the own keyboard's lift and the cockpit's height, px. */
export type PhoneLimit = (lift: number, height: number) => number | null;

/** A layout with nothing in it (the phone game layout fills in its own parts). */
const EMPTY_LAYOUT: LayoutResult = {
  cols: 0,
  rows: 0,
  tooSmall: false,
  game: { x: 0, y: 0, w: 0, h: 0 },
  input: { x: 0, y: 0, w: 0, h: 0 },
  inputSpan: 'game',
  docks: {},
  collapsed: [],
  panes: [],
  hidden: [],
};

function placeEl(el: HTMLElement, r: Rect, cell: { w: number; h: number }): void {
  const st = el.style;
  st.left = `${r.x * cell.w}px`;
  st.top = `${r.y * cell.h}px`;
  st.width = `${r.w * cell.w}px`;
  st.height = `${r.h * cell.h}px`;
}

/**
 * A temporary pane's outer rectangle (`w` × `h` cells) before the user
 * moves it, over the game pane `g`: centred, or against the named edges
 * (`top`, `bottom` just above the input line, `left`, `right`, and the
 * four corners), centred along the other axis.
 */
export function tempDefaultRect(g: Rect, w: number, h: number, at: TempPaneAt): Rect {
  const cx = g.x + Math.floor((g.w - w) / 2);
  const cy = g.y + Math.floor((g.h - h) / 2);
  const left = g.x;
  const right = g.x + g.w - w;
  const top = g.y;
  const bottom = g.y + g.h - h;
  const [x, y] =
    at === 'top' ? [cx, top]
    : at === 'bottom' ? [cx, bottom]
    : at === 'left' ? [left, cy]
    : at === 'right' ? [right, cy]
    : at === 'top-left' ? [left, top]
    : at === 'top-right' ? [right, top]
    : at === 'bottom-left' ? [left, bottom]
    : at === 'bottom-right' ? [right, bottom]
    : [cx, cy];
  return { x, y, w, h };
}
