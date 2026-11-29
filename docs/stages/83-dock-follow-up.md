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
- [ ] **J — Headings and Iron's inside** (feedback 2 and 4).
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

## Test guide

(written as the parts land)

## Owner feedback

(after testing)
