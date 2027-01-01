// Pane hover buttons (stage 29, ADR 0095): Colour, Border and Background,
// left of the close cross in a pane's title row, shown while the pointer
// is over the pane (layout.css). The cockpit (cockpit.ts `attach`) makes
// them for every pane that has a close cross and settings of its own: not
// on a phone (no cross there), not on temporary script panes (no settings);
// a script pane made with `cross = false` has them hidden with its cross
// (CSS `data-no-cross`).
//
//   framed:      … [Gear][Colour][Border][Background][ × ]▕   the last cell is the corner's
//   borderless:  … [Gear][Colour][Border][Background][ × ]    the cross at the right edge
//
// A docked pane (ADR 0178, the owner's decision 10) shows none of the
// pane's own look buttons: its heading has the Gear (where the pane has
// one), the Dock button and the cross, the cross at the right edge:
//
//   docked:      … [Gear][Dock][ × ]    the title fades under the set on hover
//
// The Dock button opens the Dock popup (src/menubar/dock-look.ts), which
// changes the look of every dock at once. It exists where the cockpit has
// a dock handler (the App with a menu bar), like the Gear.
//
// The Gear (stage 30 S6, ADR 0095 addendum 30c) is on the Map, Comm,
// Timers, Group and Character (stage 77) panes only (`GEAR_PANES`), where the cockpit has a gear
// handler (the App's settings popups): it opens the pane's settings popup.
// It is the leftmost button, so it is the first one dropped.
//
// (ADR 0095 round 1: on a borderless pane the cross moved to the edge and
// the top row becomes a title bar on hover, the name tag at its left.)
//
// Each button is two cells wide; the cross keeps its three. The icons are
// small inline SVGs in `currentColor` (the cross's colour, the accent on
// hover), not font glyphs, so they look the same in every font the user
// can pick. Each icon shows its state:
//
// - Colour: a muted colour wheel round a dot in the pane's tint (CSS, from
//   `--pane-border`), so the dot tells the tint and the ring the action.
// - Border: an outlined rounded square; with the border off, the same
//   outline dimmed.
// - Background: the border icon's inverse, a filled square. Glass: the
//   square of frosted glass with a sheen across its corner. Clear: a
//   two-by-two checkerboard, the usual sign of "transparent".
//
// Pure helpers here; the cockpit does the DOM wiring and the settings.

import type { PaneLook } from './model';
import type { PaneSettings } from '../settings/types';
import { PANE_TINTS } from '../theme/presets';

/** The buttons from the left, Colour first; the cross comes after them. */
export const PANE_LOOKS: readonly PaneLook[] = ['color', 'border', 'glass'];

/** A hover button: a look button, the Gear (left of them) or the Dock button (docked panes only). */
export type PaneButton = PaneLook | 'gear' | 'dock';

/** The panes with a Gear (their settings popup, ADR 0107). */
export const GEAR_PANES: readonly string[] = ['map', 'comm', 'timers', 'group', 'character'];

/** True when pane `id` has a Gear. */
export const hasGear = (id: string): boolean => GEAR_PANES.includes(id);

/**
 * A pane's hover buttons from the left: the Gear first where it has one,
 * then the Dock button where there is one, then the look buttons. A
 * floating pane shows the Gear and the look buttons, a docked one the Gear
 * and the Dock button (`floatButtons`, `dockedButtons`).
 */
export function paneButtons(gear: boolean, dock = false): readonly PaneButton[] {
  return [...(gear ? (['gear'] as const) : []), ...(dock ? (['dock'] as const) : []), ...PANE_LOOKS];
}

/** The buttons a floating pane shows, from the left: all but the Dock button. */
export const floatButtons = <T extends { what: PaneButton }>(btns: readonly T[]): T[] => btns.filter((b) => b.what !== 'dock');

/** The buttons a docked pane shows, from the left: the Gear and the Dock button (no look buttons). */
export const dockedButtons = <T extends { what: PaneButton }>(btns: readonly T[]): T[] => btns.filter((b) => b.what === 'gear' || b.what === 'dock');

/** The Dock button's tooltip and aria-label. */
export const DOCK_LABEL = 'Dock look';

/**
 * The slot from the cross (0: next to it) of each of a docked pane's
 * buttons `set` (from the left, as `dockedButtons` gives them): the last
 * one next to the cross.
 */
export const dockedSlot = (set: readonly { what: PaneButton }[], what: PaneButton): number => set.length - 1 - set.findIndex((b) => b.what === what);

/** The Gear's tooltip and aria-label: `Comm settings`. */
export const gearLabel = (paneLabel: string): string => `${paneLabel} settings`;

/** Cells per button (the cross has three). */
export const LOOK_BUTTON_CELLS = 2;
/** Cells from the pane's right edge to the cross's left edge, framed: the corner cell and the cross. */
export const CROSS_CELLS_FRAMED = 4;
/** … borderless: the cross at the edge (round 1). */
export const CROSS_CELLS_BORDERLESS = 3;

/** The tooltip and aria-label: what the button changes and the state now. */
export function lookLabel(what: PaneLook, p: Readonly<PaneSettings>): string {
  switch (what) {
    case 'color':
      return `Colour: ${PANE_TINTS[p.color].label}`;
    case 'border':
      return `Border: ${p.border ? 'on' : 'off'}`;
    case 'glass':
      return `Background: ${p.glass ? 'glass' : 'clear'}`;
  }
}

/** Whether the button's icon shows its "on" state (Colour: always). */
export function lookOn(what: PaneLook, p: Readonly<PaneSettings>): boolean {
  return what === 'border' ? p.border : what === 'glass' ? p.glass : true;
}

/**
 * How many of `count` buttons (3, or 4 with the Gear) fit in a pane `paneW`
 * px wide (cells `cellW` px) when everything left of `freeFrom` px (the
 * title) must stay uncovered, with `gap` px between (default half a cell;
 * the lantern hood, ADR 0123, has room of its own: 0). `crossCells`:
 * from the right edge to the cross's left edge. The buttons go from the
 * left (the Gear, then Colour), so the ones that stay keep their places
 * beside the cross; the cross always stays.
 */
export function lookButtonsFit(
  paneW: number,
  cellW: number,
  freeFrom: number,
  crossCells = CROSS_CELLS_FRAMED,
  count = PANE_LOOKS.length,
  gap = cellW / 2,
): number {
  if (!(freeFrom > 0)) gap = 0;
  let n = 0;
  while (n < count && paneW - (crossCells + LOOK_BUTTON_CELLS * (n + 1)) * cellW >= freeFrom + gap) n++;
  return n;
}

/**
 * The hover set beside the lantern hood (ADR 0123 "Hood position and hover
 * buttons"): how many of `count` buttons show on a pane `paneW` px wide,
 * and where the set (the buttons that show and the cross) begins when it
 * lies over the hood (`cover`, px from the pane's left edge; null when it
 * is clear of the hood, which ends at `hoodEnd`, 0 without one). The
 * buttons may cover the hood's right part up to `keep` (the hood's left end
 * and rivet stay clear); only those that would reach past it drop, from the
 * left (`lookButtonsFit`). The cockpit has already moved the hood left to
 * make room where it could (frame.ts `framePlate`).
 */
export function hoverFit(
  paneW: number,
  cellW: number,
  count: number,
  hoodEnd: number,
  keep: number,
  crossCells = CROSS_CELLS_FRAMED,
): { fit: number; cover: number | null } {
  const fit = lookButtonsFit(paneW, cellW, keep, crossCells, count, 0);
  const x = paneW - (crossCells + LOOK_BUTTON_CELLS * fit) * cellW;
  return { fit, cover: hoodEnd > 0 && x < hoodEnd - 1e-6 ? x : null };
}

/**
 * The slot from the cross (0: next to it) of button `what` on a floating
 * pane, for its CSS place; the Gear's is 3. (The Dock button is a docked
 * pane's, `dockedSlot`; 0 here.)
 */
export function lookSlot(what: PaneButton): number {
  if (what === 'dock') return 0;
  return what === 'gear' ? PANE_LOOKS.length : PANE_LOOKS.length - 1 - PANE_LOOKS.indexOf(what);
}

/**
 * The Gear's icon (mockup 30a-5): a toothed ring round a hub, strokes in
 * `currentColor`, no ids. viewBox 24 × 24; the teeth are a dashed thick
 * circle, so they stay even at any size.
 */
export const GEAR_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor">' +
  '<circle cx="12" cy="12" r="8.2" stroke-width="3.6" stroke-dasharray="3.2 3.24"/>' +
  '<circle cx="12" cy="12" r="5.6" stroke-width="2.4"/>' +
  '<circle cx="12" cy="12" r="1.9" stroke-width="2"/>' +
  '</svg>';

/**
 * The Dock button's icon: a side bar beside a window. viewBox 12 × 12, the
 * window the Border icon's rounded outline (a little wider than high), the
 * bar a filled strip inside its right side; no ids.
 */
export const DOCK_ICON =
  '<svg viewBox="0 0 12 12" aria-hidden="true">' +
  '<rect x="1" y="2" width="10" height="8" rx="2" fill="none" stroke="currentColor" stroke-width="1.25"/>' +
  '<path d="M7.25 2.6h1.5a1.65 1.65 0 0 1 1.65 1.65v3.5a1.65 1.65 0 0 1-1.65 1.65h-1.5z" fill="currentColor"/>' +
  '</svg>';

/**
 * The icon markup (static). viewBox 12 × 12; the rounded square is the
 * same in the Border and Background icons so the two read as a pair.
 */
export const LOOK_ICONS: Readonly<Record<PaneLook, string>> = {
  // The ring and dot are CSS (a conic gradient is not SVG); an empty span.
  color: '<span class="wc-look-wheel"></span>',
  border:
    '<svg viewBox="0 0 12 12" aria-hidden="true">' +
    '<rect class="wc-look-line" x="1.5" y="1.5" width="9" height="9" rx="2.25" fill="none" stroke="currentColor" stroke-width="1.25"/>' +
    '</svg>',
  // No ids (a mask or clip by id would be shared by every pane and break
  // while the first one is hidden): the sheen is two holes in one evenodd
  // path, the checker two quarter paths with the tile's round corners.
  glass:
    '<svg viewBox="0 0 12 12" aria-hidden="true">' +
    '<path class="wc-look-glass" fill="currentColor" fill-rule="evenodd" d="' +
    'M3.5 1h5A2.5 2.5 0 0 1 11 3.5v5A2.5 2.5 0 0 1 8.5 11h-5A2.5 2.5 0 0 1 1 8.5v-5A2.5 2.5 0 0 1 3.5 1z' +
    'M2.2 3.4 3.4 2.2H5L2.2 5zM2.2 6.2 6.2 2.2H7.2L2.2 7.2z"/>' +
    '<g class="wc-look-clear" fill="currentColor">' +
    '<path d="M1 3.5A2.5 2.5 0 0 1 3.5 1H6V6H1z"/><path d="M6 6h5v2.5A2.5 2.5 0 0 1 8.5 11H6z"/>' +
    '<rect x="1.5" y="1.5" width="9" height="9" rx="2" fill="none" stroke="currentColor" stroke-width="1"/>' +
    '</g>' +
    '</svg>',
};
