# Stage 83 — Dock follow-up

Not a spec §5 row. It answers the owner's feedback on stage 82
(2026-11-29; the five items are quoted in
`docs/stages/82-the-dock-as-one-unit.md`, "Owner feedback").

**Status: in progress (2026-11-29).**

## Read first

1. `CLAUDE.md`, `progress.md`.
2. `docs/stages/82-the-dock-as-one-unit.md` (decisions, "Decisions made
   in the build", owner feedback) and ADR 0178.
3. ADR 0179 (dock columns and splits) for parts I1 and I2.

## Parts

- [ ] **H — Dock resize follows the pointer** (feedback 1). Dragging a
      dock's edge (and the boundaries inside a dock) trails the pointer
      and stutters, worst with several docks of several panes. Measure
      first (what runs per pointer move: allocation, DOM writes, each
      pane's own re-render, the game text's re-wrap, the map, the
      weather, backdrop filters), then fix. Goal: the edge and the pane
      boxes follow the pointer every frame in Chromium and Firefox with
      all four docks filled. Content that is costly to redraw (the game
      text's wrap, the map) may catch up when the pointer rests or on
      release, as long as nothing jumps or flashes. NAWS is sent once,
      at the end. Numbers before and after go in this file.
- [x] **J — Headings and Iron's inside** (feedback 2 and 4).
      - Hover: no light on a hovered heading in any theme. The whole
        heading row gets a subtle background texture while its pane is
        hovered (Iron, Braid, Light; dark and Paper), enough to read as
        "this row is a grip", nothing that glows.
      - Iron is the client's default and matches the floating panes:
        its themed background is the floating pane's background fitted
        to a dock (the warm fall of light from the top of a lantern
        pane, see `notes/research/dock-mockups/owner-float-reference.png`
        and a real floating pane in the client), and each heading's
        title sits in a container like the floating pane's plate,
        simpler and fitted to a dock row (left-aligned, one row high,
        no hood, no visible step where the row begins: stage 82
        decision 7). Glass and clear keep working. Paper gets the
        counterpart.
      - Braid's inside copied Iron's rules in stage 82; Braid keeps its
        present inside (only the hover changes there).
- [ ] **I1 — The dock model** (feedback 3; ADR 0179). The new
      `DockState`, normalising, the model operations, the settings
      migration (version 11) and every other place a stored layout is
      read, `allocate`, and the cockpit, dock layer, handles and
      weather made to run on it with today's behaviour. Unit tests;
      the existing e2e green.
- [ ] **I2 — Docking and resizing** (feedback 3; ADR 0179). The drop
      targets (a float docks from anywhere over a dock, Shift floats;
      the game side of a pane splits it; the screen edge and the game
      edge make a whole column), proportional resize from the dock's
      edge, weights between parts. e2e.
- [ ] **K — Docks tab and own layouts** (feedback 5). The Panes popup
      loses its "Docks" section; Settings gets a "Docks" tab with
      Theme, Colour, Border and Background (the Dock button's popup in
      a docked heading stays). "Layouts" in the Panes popup: one
      bundled **Default** (today's default layout and pane toggles;
      pressing it goes back to it) and up to three layouts of the
      player's own: save the present layout under a name, apply,
      rename, overwrite, delete. A saved layout holds what a preset
      held (ADR 0175: the built-in panes' places and toggles, the dock
      look without the theme). Standard, PvP and Airy are removed. The
      undo slot stays.
- [ ] **Z — Closing.** Full e2e alone, review of the whole diff, ADR
      addenda, the test guide, `progress.md`.

Order: H and J in parallel (different files); then I1; then I2 and K in
parallel; then Z.

## Decided by the main session

- The dock structure, the width rules, the drop rules and the Shift key:
  ADR 0179.
- Three own layouts. They live in the settings record (so they sync
  with an account). A name is 1–24 characters.
- A column whose panes are all hidden is left out and the dock is
  narrower by it; hiding a pane inside a split never changes the
  dock's width (ADR 0179).
- The settings version goes to 11 in I1; K takes 12 if it needs one.

## Rules for the builders

- Branch `stage-83` from `main`; each part on `stage-83-<part>` in its
  own worktree, branched by name. Link `node_modules` from the main
  checkout and never `git add` the link.
- Every e2e run sets `WC_E2E_PORT` to a free port that is not 5173.
- A part is done when its unit and e2e tests and the typecheck pass.
  Log choices under "Decisions made in the build". Do not tidy outside
  the part.
- No push, no release, no version change.
- Never copy from `/home/ole/MUME`.

## Baseline

Stage 82's (same day): unit 6491 passed; full e2e 5 load-flaky
failures that pass alone (listed in the stage 82 file).

## Decisions made in the build

**J (headings and Iron's inside)**

- What the owner saw as a light on hover was the title's pool of light
  growing: on hover the title's box ran to the pane's right edge (for
  the fade under the hover buttons) and the pool followed it. The
  title's box now keeps its size on hover; the fade is measured from the
  row's width (`100cqw`, the heading is a size container).
- The grip is `.wc-pane-pool` (the whole heading row): hidden at rest,
  faded in over 120 ms while its pane is hovered (`docks.css`); each
  theme gives it a texture in two tones, a light and a dark one, so it
  defines the row on themed, glass and clear alike:
  - Iron: brushed iron, long fine horizontal streaks (a stretched noise
    mask) in the lit iron over the same streaks in black; on Paper
    engraved streaks over white ones.
  - Braid: a fine weave, thin diagonal strands in the pen crossed by
    strands in shadow; on Paper engraved, crossed in white.
  - Light: a fine grain, specks of the lamp's hue and specks of shade;
    on Paper the hood's ink and white.
  The hover buttons are later siblings of the heading and paint over it.
- Iron's surface is the lantern window's (`layout.css`
  `.wc-pane-frame::before`): the same two falls of light and the same
  vignette on the surface's two layers, over the surface's fill, so the
  seven tints and the glass work as on a float (glass keeps the full
  light over the 55 % fill, as a float's glass does). The fibres and
  the wash are gone. Clear still has no surface.
- The fall of light is per dock. Per pane was tried: every pane then
  begins with a lit step at its separator, which reads as a row of
  boxes. Differing from the float: the wide fall is a little weaker
  (16 % / 5 % of the lamp for 19 % / 6 %), the hot spot at the top is
  10 % for 16 % (no hood hangs there), and the lamp lifts the whole
  ground by 4 % (Plain 5.5 %), because a dock is taller than a lantern
  and its lower panes would stand on black.
- Iron's plate is the title's own box: the hood's iron and sheen, a dark
  hairline round it, a lit line under its top edge and one along its
  bottom, a soft shadow, the hood's lettering and glow. No rivets, all
  four corners round (3 px), a px free above and two below, nothing
  outside the row. It begins 2 px inside the pane and pads the title by
  0.7 cell, so in Iron a title stands 4 px right of the content's first
  column (10 × 19 cell); `fitTitle` and the cell geometry are unchanged
  (the plate ends inside the three cells kept for the cross). On Paper
  the plate is the hood's `--metal` with its engraved outline. The plate
  stays on clear (it is the title's container, not a surface). Iron's
  pool of light is gone; Braid keeps its pool.
- On Paper a title's ink now stands on the plate's metal, as a hood's
  title does: about 2.9 : 1 on brass, where it was over 4.5 on bare
  parchment. The test's floor went from 4.5 to 2.7.
- Braid's inside is unchanged; its pool's reach became the title box's
  padding so the hover mask no longer cuts it.
- Tests: `dock-grip.spec.ts` (new), `dock-iron.spec.ts` (the plate for
  the pool; the mitre test allows the surface px beyond the band to
  differ between two docks, each lit by its own light).

## Test guide

(written as the parts land)

## Owner feedback

(after testing)
