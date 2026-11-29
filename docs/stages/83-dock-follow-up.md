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

- [x] **H — Dock resize follows the pointer** (feedback 1). Dragging a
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

**H** (branch `stage-83-h`; the measurements, the method and what was
ruled out: `notes/research/dock-drag-stage83.md`; the bench:
`bench/dock-drag-bench.ts`).

- **What was slow.** In Firefox a dock's resize ran at 2–5 frames a
  second. Iron's and Braid's surface textures (and Braid's strands) were
  CSS masks made of an SVG `feTurbulence` filter over a flat colour;
  Firefox rasters a masked layer again whenever its box changes, the
  filter with it, off the main thread. Light has no such mask and was
  never slow. Chromium was not measurably slow.
- **Numbers** (real windows, mains: battery status `Full` before and
  after, screen unlocked; 1728 × 1000 at ratio 2, rain, glass, the
  pointer at 500 px/s; the median over 3 drags; before → after):

  | browser, theme, layout, drag | frame interval median / p95 ms | pointer → shown, median / p95 ms |
  | --- | --- | --- |
  | Firefox, Iron, default, right edge | 208.9 / 225.0 → 16.7 / 17.2 | 113 / 210 → 13.6 / 19.7 |
  | Firefox, Iron, four docks, right edge | 393.4 / 418.7 → 16.6 / 17.3 | 250 / 410 → 15.1 / 21.0 |
  | Firefox, Iron, four docks, bottom edge | 16.8 / 449.9 → 16.7 / 17.2 | 221 / 436 → 12.8 / 22.5 |
  | Firefox, Braid, four docks, right edge | 417.2 / 423.3 → 16.7 / 21.8 | 256 / 415 → 16.1 / 22.0 |
  | Chromium, Iron, four docks, right edge | 16.8 / 17.7 → 16.7 / 18.1 | 13.9 / 21.9 → 14.0 / 21.0 |
  | Chromium, Braid, four docks, right edge | 16.7 / 18.3 → 16.7 / 27.9 | 16.0 / 26.2 → 15.4 / 26.9 |

  Headless Firefox (software WebRender, whose own floor is 20–39 ms a
  frame for one moving box): four docks, right edge 433 → 101 ms a
  frame; headless Chromium 16.7 ms before and after.
- **NAWS.** MUME was told a window size at every step of a drag (54–57
  in one drag of the right dock's edge). Now none during the drag and
  one two frames after the release, for a dock's edge, a lane, a span
  and a pane boundary; a drag that ends where it began sends nothing.
- **Changed.** The textures and Braid's drawings are images in the
  theme's colours, tiled as backgrounds (`dock-themes/texture.ts`; the
  dock layer reads the colours a theme declares as `--dock-fibres-ink`,
  `--dock-wash-ink` and `--dock-orn-ink` when the look changes). The old
  and the new page differ by at most 4 of 255 a channel. The dock's box
  variables moved from `.wc-dock` to its surface (a resize step restyled
  every strip and joint). Braid's contour clip has about a third of its
  points (within 0.04 px). The float holes read the cockpit's box only
  when there is a float.
- **A rule for the themes: no `mask` with an SVG filter on anything
  whose box changes when a dock is resized** (docks.css says so;
  `tests/e2e/dock-resize.spec.ts` fails on a mask on the surface or its
  layers in any theme).
- **Merging with part J** (it landed on `stage-83` while this part was
  built; this branch does not hold it and was not merged or tested with
  it). `iron.css` conflicts in the surface's two rules on each page: J
  replaced Iron's fibres and wash with the lantern's light (gradients
  and an inset shadow, no mask), so **take J's rules whole** and drop
  this part's `--dock-fibres-ink`, `--dock-wash-ink` and `background:
  var(--dock-fibres…)` / `var(--dock-wash…)` lines in `iron.css`; Iron
  then declares no ink and gets no texture, which the e2e allows.
  `braid.css` and `docks.css` merge by themselves. J's grip texture on a
  hovered heading is a mask with an SVG filter (`--grip-tex`), on a row
  that is hidden while a drag's shield is up: read, not measured; the
  bench should be run once more on the merged branch (Iron and Braid,
  Firefox, headed).
- **Not deferred.** The game text's re-wrap and the panes' own renders
  were measured and are small (a layout of about 47 objects, 1.5–2.8 ms
  a step: the scrollback's chunks keep it so), so they follow every
  step; nothing waits for the release but NAWS.
- **Left.** Braid in Firefox with four docks still loses a few frames
  in some drags (0–9 of about 60; its contour clip and the strands'
  tile cost about 3 ms a step each). Chromium loses 0–5 frames of 67 in
  some four-dock drags in both builds (its main thread is at 7.5 ms a
  step: each pane and dock resolves many relative-colour custom
  properties again when its box changes; a wrapper for the box would
  spare it, a restructure for I1/I2 to weigh). The edge moves a cell at
  a time, so the pointer leads it by up to a cell at any frame rate.
  Not measured: a real mouse (the bench makes the pointer events in the
  page), battery power, the weather worker's cost of a new geometry at
  every step, a floating pane's resize.
- The existing Braid e2e read the strands as masks and counted more
  than 500 path points: changed to the images and to more than 200.

**H, follow-up on the merged branch** (branch `stage-83-h2`, after J and
H were merged into `stage-83` at `47bb6ee8`).

- **J's grip was a mask with an SVG filter** (`--grip-tex`, Iron and
  Light: `feTurbulence` masking two flat colours on every docked heading
  row). Measured before changing it (Firefox, real window, mains,
  floor 16.7 ms, four docks, 2 runs each of Iron and Light): the pointer
  taken down the right dock and back so every row's grip fades in and
  out, 16.7 / 17.2–17.4 ms a frame with 0–1 late frames of 355; a pane
  dragged by its heading, 16.7 / 17.0–17.1 ms, none late; a dock's
  resize, where the rows are hidden under the drag's shield, as without
  it. **So it cost nothing measurable**: a row is one cell high, and it
  is hidden (`visibility`) whenever its box changes.
- **Converted all the same**, to keep the rule whole. The themes declare
  the texture and its two inks on their docks (`--grip-tex`,
  `--dock-grip-ink`, `--dock-grip-ink-2`); `syncInk` draws the texture
  in each and sets `--dock-grip-a` and `--dock-grip-b` on the cockpit
  (the panes are the docks' siblings); the rows tile them as
  backgrounds. `texture.ts` `inkedImage` now inks any drawing with one
  filter; the flood is in sRGB (in the filter's linear space a faint ink
  lost up to 7 grey levels). Braid's grip is a CSS hatch and is
  untouched. Pixels of a hovered row, old against new, both browsers,
  the three themes, the dark page and Paper, themed, glass and clear,
  Plain and blue (48 cases): at most 4 of 255 a channel (Braid 0).
- **Tests.** `dock-grip.spec.ts` reads the texture as two inked images
  and expects no mask on the row's layers; `dock-resize.spec.ts` now
  fails on an image used as a mask anywhere in a docked heading row as
  well as on the surface (a gradient fade on a hovered title stays).
- **The bench on the merged branch** (real windows, four docks, rain,
  glass, 3 drags each, the median; `m` is `47bb6ee8`, `h2` this
  branch; each browser started only with the 1-minute load under 2.5 and
  its floor printed: 16.7 ms, no late frame, for all of these).
  **The battery status read `Discharging` before and after these runs**
  (the laptop was off the mains for a while), so they must not be set
  beside the mains numbers above; two other agents ran e2e meanwhile and
  the load rose during some runs.

  | browser, theme | drag | m: frame interval median / p95 ms, late frames | h2: the same | pointer → shown median / p95 ms, m → h2 |
  | --- | --- | --- | --- | --- |
  | Firefox, Iron | right edge | 16.7 / 18.3, 1 of 67 | 16.7 / 17.3, 1 of 67 | 15.5 / 21.5 → 15.8 / 21.4 |
  | Firefox, Iron | bottom edge | 16.7 / 17.2, 0 of 34 | 16.7 / 17.2, 0 of 34 | 12.9 / 23.2 → 12.9 / 22.3 |
  | Firefox, Iron | hover down the dock | 16.7 / 17.2, 0 of 355 | 16.7 / 17.2, 0 of 355 | 15.1 / 19.2 → 15.1 / 19.2 |
  | Firefox, Iron | pane moved by its heading | 16.7 / 17.0, 0 of 149 | 16.7 / 17.0, 0 of 149 | 15.1 / 18.7 → 15.1 / 18.7 |
  | Firefox, Braid | right edge | 17.0 / 35.0, 12 of 54 | 16.7 / 21.7, 2 of 66 | 16.2 / 26.9 → 15.9 / 25.3 |
  | Firefox, Braid | bottom edge | 16.7 / 17.1, 0 of 34 | 16.7 / 17.1, 0 of 34 | 13.1 / 24.5 → 12.7 / 24.2 |
  | Chromium, Iron | right edge | 16.7 / 18.0, 0 of 67 | 16.7 / 18.8, 0 of 67 | 14.8 / 21.7 → 18.7 / 29.1 |
  | Chromium, Iron | bottom edge | 16.7 / 17.1, 0 of 33 | 16.7 / 17.1, 0 of 33 | 12.1 / 20.8 → 12.3 / 21.2 |
  | Chromium, Braid | right edge | 16.8 / 33.6, 5 of 62 | 16.7 / 17.7, 2 of 67 | 15.6 / 30.5 → 14.8 / 24.0 |
  | Chromium, Braid | bottom edge | 16.7 / 17.1, 0 of 34 | 16.6 / 17.3, 1 of 34 | 11.4 / 20.7 → 11.6 / 21.1 |

  Read with care: `m` and `h2` differ only in the grip, which is hidden
  in a resize, so the differences between the two columns of a resize
  row are the run-to-run spread (Braid's late frames, Chromium's
  slower Iron `h2` right drag: its frame work read 10.8 ms against 7.9,
  with the load rising). What the table does show: on the merged branch
  a resize holds the display's rate in both browsers with Iron, and
  hover and pane moves cost nothing.
- **Not taken.** Mains numbers for the merged branch: when the laptop
  was back on the mains, the headed Firefox window held 33 ms for
  anything painted in 8 windows running (the bench's floor guard) while
  the others' tests had the load at 10–26. **Light in Firefox on the
  merged branch is open**: its two runs (one on battery with the load at
  18, one with the 33 ms floor) read 35–55 ms a frame in a resize for
  `m` and `h2` alike, and the one clean run (mains, floor 16.7 ms,
  `m`, 2 drags) read 16.7 / 17.7 and 16.8 / 34.1 with 3 and 7 late
  frames of about 67; before J, Light read 16.7 / 17.3. It should be
  run again on a quiet machine on mains (`--theme light --quiet 2.5`)
  before the stage closes; if it holds, J's Light changes are the place
  to look (not the grip: `m` and `h2` agree).
- The bench gained `hover` and `move` runs, `--quiet <load>` and a
  floor guard that opens a new window when the first cannot show 60 fps.

## Test guide

(written as the parts land)

## Owner feedback

(after testing)
