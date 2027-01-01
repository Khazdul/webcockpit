// Drop zones of a dock (ADR 0179 "Dropping a pane", stage 83 part I2):
// the pure geometry behind `Cockpit.dropTarget`. A pane's box is cut into
// regions by the edge the pointer is nearest; the dock itself has a band at
// the screen edge and a strip toward the game for a new whole track.

import type { Rect } from './allocate';
import type { DockId } from './types';

/** Where over a docked pane the pointer is: its stack (`before`, `after`) or one of its sides across the dock. */
export type PaneZone = 'before' | 'after' | 'game' | 'edge';

/** The share of a pane's size across the dock that its side toward the game takes, at most. */
export const GAME_BAND = 1 / 3;
/** The same for its side toward the screen edge (only inside a split). */
export const EDGE_BAND = 1 / 4;
/**
 * How much a side is favoured over the pane's two ends along the dock: the
 * pointer is in a side's region while its distance to that side is under
 * `SIDE_BIAS` times its distance to the nearer end. 1 is "the nearest
 * edge" (the owner's words, stage 82 feedback 3): the regions meet on the
 * corners' diagonals. 2 was tried: a pane is dragged by its title, which
 * stands at the game side of a right dock's panes, and a drag straight up
 * or down to reorder then split the pane it ended over.
 */
export const SIDE_BIAS = 1;

/** The side of `dock` that faces the game pane. */
export function gameSide(dock: DockId): 'left' | 'right' | 'top' | 'bottom' {
  return dock === 'right' ? 'left' : dock === 'left' ? 'right' : dock === 'top' ? 'bottom' : 'top';
}

/**
 * The region of the pane box `rect` of `dock` that (x, y) is in (all in
 * px, or all in one other unit with square proportions). The pointer is
 * nearest one of the box's edges: a side across the dock that is offered
 * (`sides.game`: toward the game, `sides.edge`: toward the screen edge)
 * wins within its band (`GAME_BAND`, `EDGE_BAND` of the box) while it is
 * nearer than both ends along the dock (`SIDE_BIAS`); everywhere else the
 * first half along the dock is `before` and the second `after`.
 */
export function paneZone(x: number, y: number, rect: Rect, dock: DockId, sides: { game: boolean; edge: boolean }): PaneZone {
  const column = dock === 'left' || dock === 'right';
  const cross = column ? rect.w : rect.h;
  const len = column ? rect.h : rect.w;
  // From the screen-edge side across the dock, and from the start along it.
  const fromLow = column ? x - rect.x : y - rect.y;
  const along = column ? y - rect.y : x - rect.x;
  const lowIsEdge = dock === 'left' || dock === 'top';
  const toEdge = lowIsEdge ? fromLow : cross - fromLow;
  const toGame = cross - toEdge;
  const toEnd = Math.max(0, Math.min(along, len - along));
  if (sides.game && toGame < cross * GAME_BAND && toGame < SIDE_BIAS * toEnd) return 'game';
  if (sides.edge && toEdge < cross * EDGE_BAND && toEdge < SIDE_BIAS * toEnd) return 'edge';
  return along < len / 2 ? 'before' : 'after';
}

/**
 * Depth in cells of a shown dock's band at the screen edge (a new whole
 * track there), for a dock `cross` cells across: two columns of a side
 * dock (one when it is under 20 wide), a row of the bottom dock (half a
 * row when it is under 6 high), half a row of the top dock (panes are
 * dragged by their title row: a deeper band would keep a pane's first half
 * out of reach in a low dock).
 */
export function edgeBandCells(dock: DockId, cross: number): number {
  if (dock === 'top') return 0.5;
  if (dock === 'bottom') return cross >= 6 ? 1 : 0.5;
  return cross >= 20 ? 2 : 1;
}

/**
 * How far in cells the strip toward the game (a new whole track at the
 * game edge) reaches from the dock's gap cell into the game: a column of
 * a side dock, half a row of the top and bottom docks. With the gap cell
 * that is two columns or a row and a half. It does not reach into the
 * dock: inside the dock's border every place belongs to the pane under
 * the pointer (its game side splits it), outside it to the whole dock.
 */
export function gameStripReach(dock: DockId): number {
  return dock === 'left' || dock === 'right' ? 1 : 0.5;
}
