# 0179 — Dock columns and splits

- Status: Accepted (2026-11-29), main session; the model, the allocation
  and the migration built in stage 83 part I1 (addendum below), the
  drop targets and the proportional edge drag in part I2
- Related: stage 83 (`docs/stages/83-dock-follow-up.md`), the owner's
  feedback on stage 82 (item 3). Replaces the dock structure of ADR 0064
  (lanes) and ADR 0067 (spans). Amends ADR 0014 (where a floating pane
  docks), ADR 0065 (a script pane's own lane), ADR 0175 (presets).

## Context

A dock is `{ head, lanes, tail }`: lanes of fixed cell width side by
side, and spanning panes before and after them (ADR 0064, ADR 0067).
The owner's test of stage 82 showed what that costs:

- The dock's width is the sum of its lanes. Hiding the only shown pane
  of a lane removes the lane, and the whole dock, spans included,
  shrinks.
- Dragging the dock's edge resizes only the lane next to the game.
- There can be only one group of lanes per dock, and a new lane always
  runs the lanes' whole length; where to drop to get one is hard to
  find.
- A floating pane docks only from a two-cell zone at the screen edge.

## Decision

**The model.** A dock is a list of *columns* from the screen edge
inward. A column runs the dock's whole length and has a width in cells.
A column is a stack of *items*; an item is a pane or a *split*. A split
is two or more *parts* side by side (from the screen edge inward), each
a stack of panes with a *weight*; the parts share the column's width in
proportion to their weights. Nothing nests deeper.

```ts
interface DockState { columns: DockColumn[] }
interface DockColumn { size: number; items: DockItem[] }      // never empty
type DockItem = DockPane | DockSplit
interface DockSplit { parts: DockPart[] }                     // at least two
interface DockPart { weight: number; panes: DockPane[] }      // never empty
```

(In the top and bottom docks the same words are turned: a "column" is a
row of the dock, its `size` a height, a split's parts lie above one
another. The names in the code may differ; the shape may not.)

`DockPane.desired` keeps its meaning along the dock. A split takes part
in its column's allocation as today's lane region does.

**Normalising.** A part without panes is removed; a split left with one
part dissolves into its column (the part's panes take the split's
place); a column without items is removed.

**Width.** A column's stored `size` is its width whether all its panes
are shown or not. A split's parts with no shown pane give their width
to the split's other parts; a split with no shown pane takes no room.
So hiding a pane inside a split never changes the dock's width. Only a
column with no shown pane at all is left out, and the dock is that much
narrower (the whole column is gone, there is nothing else to fill it).
Minimums still apply: a column is at least as wide as its panes need.

**Resizing.**

- The dock's edge toward the game scales every column in proportion to
  its width at the start of the drag (whole cells, the rounding spread
  so the sum follows the pointer; each column at or above its minimum).
  A column that only holds bare script panes (a bar, ADR 0065) keeps its
  size. Parts follow by their weights.
- The boundary between two columns moves cells from one to the other
  (as `shiftLanes` today).
- The boundary between two parts of a split moves weight from one to
  the other; the weights written are the shown cell widths, so later
  rounding is stable.

**Dropping a pane** (a side dock; turned for top and bottom):

- The upper and lower half of a pane: before or after it in its stack.
- The side of a pane that faces the game: the pane is split. A pane
  that is an item of a column becomes a split of two parts, the dropped
  pane on the game side. A pane inside a split gets a new part beside
  its own on that side.
- The side that faces the screen edge, for a pane inside a split whose
  part is not at the dock's screen edge: a new part on that side.
- The dock's band at the screen edge: a new column of the dock's whole
  length at the screen edge. The dock's edge strip toward the game: a
  new column there. A new column has the dock's default size, less when
  the game has no room; the dock grows by it.
- The first and last row of a split: an item of the column before or
  after the split (today's strips, ADR 0067).
- **A floating pane gets all of these as soon as the pointer is over a
  shown dock** (ADR 0014 let it dock only from the screen edge). With
  Shift held the pane floats wherever it is, so a float can still be
  put over a dock.
- The screen edge of a hidden dock opens it, as before.

**Old data.** Settings go to the next version. A dock with one lane
becomes one column of its panes. A dock with spans becomes one column
(width: the lanes' sum) of the head panes, a split with a part per lane
(weight: the lane's size) and the tail panes. A dock with several lanes
and no spans becomes one column per lane. Every stored layout is
converted where it is read: the settings record, preset and saved
layouts, the undo slot, VIEW records in run logs and shared replays,
share links, cloud sync. Old recordings must keep playing.

**Scripts.** `createPane` with a lane of its own (ADR 0065) makes a
column at the screen edge, as its lane was. `pane:wantSize` in the top
or bottom dock sets its column's height when the pane is alone in it.

## Consequences

- The default layout is one 50-cell column: Character, the map, a split
  (Group | Spells), Comm, UI. It looks as before.
- Several splits per dock are possible, and a split can be made from
  any pane.
- A float can no longer be dropped with the pointer over a dock without
  Shift.
- Layouts that had lanes and spans look the same after the migration;
  a dock of plain lanes keeps fixed columns.

## Alternatives considered

- **Keep lanes and spans, add a stored dock width with lanes as
  weights.** Fixes the shrinking, but still one lane group per dock and
  no way to split one pane.
- **One stored width per dock, columns as weights too.** A column whose
  panes are all hidden would hand its width to its neighbour, which
  then becomes twice as wide; and bars (ADR 0065) need fixed cells.
- **A free tree of splits (any depth).** More than the owner asked for;
  drop targets and handles become hard to read at depth.

## Addendum (2026-11-29, stage 83 part I1): as built

- **Names.** The code calls a column a *track* (`DockState.tracks`,
  `DockTrack { size, items }`), because in the top and bottom docks it is
  a row; split, part and weight are as above. The shape is this ADR's.
- **Sharing whole cells.** The parts of a split (and the tracks in
  `scaleDock`) get whole cells by the Sainte-Laguë divisor rule
  (`shareCells`): every share starts at its minimum and each further cell
  goes to the share furthest behind its proportion. Weights that sum to
  the width give the weights themselves, and one cell more in the total is
  one cell more for exactly one share and never a cell less for another.
  Largest-remainder rounding was tried first and can take a cell from one
  share as the total grows, which would make a boundary step backward
  under a dragged edge.
- **A new part** from a drop takes an equal share: its weight is the mean
  of the split's weights. A pane split in two gets two halves of its
  track. The track keeps its size.
- **Converted by shape, not by version.** `migrateLayout` reads a dock
  that names `tracks` as tracks and anything else as lanes and spans (or
  the one strip before ADR 0064), whatever version the record says, so
  one function serves the settings record, the undo slot, VIEW records,
  replay payloads and shared runs. Recordings and payloads have no layout
  version of their own.
- **Lane sizes under the minimum.** A stored lane narrower than its
  minimum counted as the minimum, so a dock of spans with such a lane was
  wider than the sum of its stored sizes. The track it becomes is as wide
  as the stored sizes together (at least what its parts need), so such a
  dock can come out a few cells narrower. Docks whose lanes were at or
  above the minimum allocate to the same boxes.
- **An older client.** A tab or device still on settings version 10
  leaves a version 11 record from the account alone (`newer`, ADR 0152).
  It does not know tracks: a recording, a shared replay or a share link
  made by a new client plays there with its four docks read as empty, so
  the built-in panes come up in one right dock at the default sizes and
  the map floats. The local settings store has no version guard between
  two tabs of one browser: an old tab that re-reads the record after a new
  tab wrote it reads the docks as empty and, if it then saves, stores that.
- **Presets** keep their script panes by track and by the track's n-th
  split (`withScriptPanes`).

## Addendum (2026-11-29): the drop targets and the resize as built (stage 83 part I2)

The stage file's "I2" entry has the numbers. Against "Dropping a pane":

- **Over a pane the nearest edge of its box decides**, not a fixed band:
  the side toward the game wins up to a third of the pane in (a split of
  a plain pane, a new part beside a pane's part in a split), the side
  toward the screen edge up to a quarter in and only for a part that is
  not at the dock's screen edge; elsewhere the upper half is "before" and
  the lower half "after".
- **A whole column comes only from the dock's two edges**: the band at
  the screen edge (two columns of a side dock, one when the dock is
  under 20 wide) and the edge strip toward the game (the gap cell and one
  column of the game). It cannot be dropped between two columns.
- A bar column at the screen edge keeps ADR 0065's rule: no whole column
  outside a bar.
- A pane that is alone in a column and is moved to a new column of the
  same dock takes its column's size along; the dock does not grow.
- `splitPane` gives the new pane the target's `desired`, so the split is
  as long as the pane was and the dock's other panes keep their boxes.
- Every dock target shows a bar and a dashed outline of the box the pane
  gets (`data-kind` `dock`, `span`, `split`, `part`, `track`).
- Shift floats the dragged pane anywhere, and re-targets at once when
  pressed or released.
- The dock's edge scales every shown column from its size at the press
  (`scaleDock`); bar columns are fixed unless the dock shows only bars.
