# 0183 — The new Default layout: Character, Group, Map, Spells, Comm

- Status: Accepted (2026-11-30), main session; built in stage 87
- Related: stage 87 (`docs/stages/87-default-layout.md`), ADR 0078 and
  ADR 0092 (new-user defaults), ADR 0109 (Statistics' float), ADR 0175
  (layouts hold the panes' toggles), ADR 0179 (dock tracks and splits),
  ADR 0182 (spells as stones, Auto).

## Context

The owner (2026-11-30) wants a layout in the Panes popup to decide which
panes are shown, not only where they sit, and gave a picture of the
Default: in the right dock, from the top, Character, Group, Map, Spells
and Comm, each the full width of the dock; Statistics floating near the
top right corner of the game pane, about 46 × 20. In the Default, Spells
and Statistics are off. The dock theme in the picture is Iron, plain, with
glass.

A layout already held each built-in pane's `on` (ADR 0175), so applying
one already shows and hides panes. What changes is the Default itself.

## Decision

1. `defaultLayout()`'s right dock is one 50-cell track: Character, Group,
   Map, Spells (`timers`), Comm, UI. The Group | Spells split is gone.
   `DEFAULT_SHARE` is group 80, map 280, timers 150, comm 200, ui 31 (all
   larger than any window, so the dock is `scaled`). In a 174 × 51 window:
   Character 10, Group 6, Map 21, Comm 14 rows with Spells off; with it on
   Group 5, Map 17, Spells 8, Comm 11.
2. New settings (and so the Default layout, which is built from them)
   have Character on and Spells off. With Spells off its spells show as
   Character stones (Auto, ADR 0182). Statistics stays off, UI off.
   Stored settings keep their own toggles: an existing player gets this
   only by choosing Default.
3. Statistics' `auto` float (`defaultStatsFloat`) is 46 × 20
   (`DEFAULT_STATS_FLOAT`) and sits near the game pane's top right corner,
   3 cells in from the right and 1 from the top (`STATS_AUTO_INSET`),
   instead of centred (ADR 0109 point on placement superseded).
   `STATS_FLOAT` (82 × 26) stays the size it gets when undocked from a
   dock.
4. The dock look of the Default stays `DEFAULT_DOCK_LOOK` (black, border,
   glass); the theme is never part of a layout (ADR 0178) and new users
   already start in Iron.

## Consequences

- Choosing Default now hides Spells and Statistics and shows Character,
  whatever was on before; "Previous layout" brings the old state back.
- A phone is unaffected: its strip has its own order and toggles.

## Addendum 1 (2026-11-30): the map floats framed and glass

The owner: a map dragged out of the dock should have its frame and glass
background by default. New settings (and so the Default) have
`panes.map` border and glass on; docked it draws with the dock's look as
every docked pane does (ADR 0178), so the dock is unchanged. This
replaces the clear, borderless new-player map of ADR 0092 (and its
addendum) for the floating map. Stored settings keep their own toggles.
