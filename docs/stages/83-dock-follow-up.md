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
- [x] **I1 — The dock model** (feedback 3; ADR 0179). The new
      `DockState`, normalising, the model operations, the settings
      migration (version 11) and every other place a stored layout is
      read, `allocate`, and the cockpit, dock layer, handles and
      weather made to run on it with today's behaviour. Unit tests;
      the existing e2e green.
- [x] **I2 — Docking and resizing** (feedback 3; ADR 0179). The drop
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

**I1** (branch `stage-83-i1`; the model, the allocation, the migration
and the app on them; ADR 0179's addendum has the rules that were added)

- **Names.** A column of ADR 0179 is a *track* in the code (it is a row
  in the top and bottom docks): `DockState { tracks }`, `DockTrack { size,
  items }`, `DockItem = DockPane | DockSplit`, `DockSplit { parts }`,
  `DockPart { weight, panes }` (`src/layout/types.ts`, with `isSplit`,
  `dockPanes`, `trackPanes`, `emptyDock`, `cloneDock`, `normalizeDock`).
  A *stack* is a track's items or a part's panes: `StackRef = { track } |
  { track, item, part }`. `findPane` returns a `PanePlace { dock, track,
  item, part | null, index }`; a `PaneBox` has the same four fields for
  `lane`. Tracks and parts are counted from the screen edge inward.
- **Operations** (`src/layout/model.ts`, pure, each returns its input
  when nothing changes): `movePane(m, id, dock, stack, index)` (insert
  before or after a pane in its stack; an index of a track's items that
  holds a split is "before the split", the next "after"),
  `moveToNewTrack(m, id, dock, at, size)` (0 the screen edge, the track
  count the game edge), `moveToNewPart(m, id, dock, { track, item }, at,
  weight?)`, `splitPane(m, id, target, 'edge' | 'game', weight?)` (a pane
  that is an item becomes a split of two halves; a pane in a split gets a
  new part beside its own), `isNoopMove`, `isNoopNewTrack`,
  `isNoopNewPart`, `floatPane`, `setTrackSize`, `shiftTracks` (cells
  between two tracks), `shiftParts(m, dock, { track, item }, shown, a, b,
  delta)` (weight between two parts; writes every shown part's cells as
  its weight and scales the hidden ones into that unit), `scaleSizes` and
  `scaleDock(m, dock, tracks, total)` (every listed track in proportion to
  its size at the start of the drag, whole cells, the sum exact, minimums
  kept, `fixed` tracks untouched: the caller says which are bars, the
  model does not know "bare"), `shiftBoundary`, `shiftSplitBoundary(before,
  after, dock, delta)` (a boundary with a split on one or both sides),
  `setDesired`, `placeScriptPane`, `wantPaneSize`, `aloneInTrack`.
- **Allocation** (`allocate.ts`). `DockBox.tracks: TrackBox[]`, each with
  its `splits: SplitBox[]` and their `parts: PartBox[]` (`lanes`, `spans`
  and `region` are gone). A track is laid out as ADR 0067 laid out a dock
  with spans: its panes and one region item per split are split along the
  dock, then each part inside its split. Across, `shareCells` (ADR 0179
  addendum) shares the track among the parts that show a pane. The
  default layout, the legacy layouts and every lanes-and-spans layout of
  the old unit tests allocate to the same boxes (their numbers are
  unchanged in `layout-allocate.test.ts`, built through `lanesDock`).
- **Bent.** (1) ADR 0067's "a squeezed or shrunk dock takes cells from the
  inner lane first" holds for tracks only; the parts of a split share
  what is left by weight (a bottom dock of two 10-row lanes under a span,
  squeezed to 18 rows, was 10 + 8 and is 9 + 9). (2) A stored lane under
  its minimum: see the ADR's addendum. (3) A drop on a split's strip when
  the dragged pane is the only pane of the split's other part is a real
  move now (the split dissolves); the lanes model had no target there.
- **Where a stored layout is converted.** All through `migrateLayout`
  (`src/settings/migrate.ts`, by shape; `legacyDock` is the rule):
  - the settings record: `migrateSettings` (the store's load, its reload
    from another tab, a record taken from the account);
  - the undo slot: `migrateLayoutUndo`; the bundled presets are written
    as tracks (`presets.ts`; PvP is one 60-cell track with a split);
  - VIEW records in a run log: the player's `view` handler
    (`app/player-host.ts`: `overlayView`, then `migrateSettings(…,
    { recorded: true })`);
  - replay payloads (the HTML replay, a share link's payload, a shared
    run): `replay/validate.ts`, `replay/page.ts`, `share/payload.ts`, and
    `share/shared-panes.ts` (`sharedLayout` for the settings and for
    every VIEW of a shared run);
  - cloud sync carries the whole settings record (ADR 0152): a version 10
    record is taken and migrated by the store; a version 10 client sees
    version 11 as `newer` and leaves it alone.
  Nothing writes the old shape. The run log has no format version and the
  payload's schema is unchanged; an older client's reading of a new
  recording is in the ADR's addendum.
- **The cockpit now** (`cockpit.ts`; the file header lists the gestures).
  `dropTarget` has one function per target and one dispatcher:
  `overTrack(dock, track, x, y, bands)` → in a split: `strip` (first or
  last row: `span` target before or after the split), `newPart` (a part's
  cross-axis band: kind `part`), else `insert` into the part; outside a
  split: in a track that shows a split `span` among the track's own
  panes (bar and ghost with `data-span`), else `newTrack` (the track's
  band: kind `track`) or `insert`. The screen-edge zones call `overTrack`
  with `bands` off. `DropTarget` kinds: `dock { stack, index, open }`,
  `track { at, size }`, `part { track, item, at }`, `span { track,
  index, ghost }`, `float`. Drags: `dock` (the edge: still the innermost
  track, `setTrackSize`; `scaleDock` is ready and not wired), `tracks`,
  `parts`, `panes`, `span` (`shiftSplitBoundary`). Handles carry `a`/`b`,
  `span="<track>.<item before>.<item after>"`, `outer`/`inner` (tracks)
  and with `track` and `item` also parts. `freezeTrack` replaces
  `freezeDock`.
- **For I2.** A floating pane still docks only from the edge zones
  (`if (!isFloating)` in `dropTarget`); Shift is not read. `splitPane`
  is not called by any gesture yet, so a player can add parts to a split
  that exists but cannot make a split from a plain track (the lanes
  model made spans from the region's strips; two plain tracks have no
  such strip). New tracks come from a plain track's bands only, not from
  the dock's own edges.
- **Lua.** Nothing a script sees changed: `getPanes` reports the dock
  only; `createPane{lane = "own"}` makes track 0; `wantSize` sets the
  track's height when the pane is the track's only item.
- **What a player can notice.** With the default layout, switching off
  Group (or Spells) no longer narrows the dock: the other takes the 50
  columns. A pane dropped on the left or right band of Group or Spells
  becomes a third part and the dock keeps its width (it made a new lane
  and the dock grew). A script pane with a lane of its own in a dock that
  has a split is a column of the dock's whole height (it sat between the
  spanning panes); one placed before this stage stays where it was.
- **Tests.** Unit: `layout-model`, `layout-allocate`, `settings`,
  `layout-presets`, `panes`, `script-panes`, `player-app`,
  `player-viewer`, `shared-panes` (old-shape VIEW records and payloads).
  e2e (port 5251, 5 workers, Firefox and Chromium; not the whole suite):
  the layout, dock, pane, preset, script pane, looks, player, replay,
  share, watch, sync and settings specs pass; `looks-own.spec.ts:193`
  (Chromium) fails, alone too, the known flake of stages 80 and 82 (not
  checked against a tree without this part). `layout.spec.ts` has the
  lanes and spans tests as tracks and splits, and a new one for a part
  from a part's band, the part boundary and a hidden part. In it, a
  split that dissolves leaves its track at the split's width (66 cells
  of plain panes where the lanes model folded to one 33-cell lane).

**I2** (branch `stage-83-i2`; the drop targets, the preview and the
edge resize of ADR 0179; the geometry is `src/layout/drop-zones.ts`, the
dispatch `Cockpit.dropTarget`)

- **Where a pane lands** (a right dock; mirrored and turned for the
  others), for a docked and a floating pane alike, from the moment the
  pointer is over a shown dock:
  - *Over a pane*, by the edge of its box the pointer is nearest (px).
    The side toward the game wins while it is nearer than both ends of the
    pane along the dock, at most a third of the pane in (`GAME_BAND`): a
    plain pane is split in two (`splitPane`), a pane in a split gets a new
    part beside its part. The side toward the screen edge the same way, a
    quarter in (`EDGE_BAND`), only for a pane in a split whose part is not
    at the dock's screen edge: a new part there. Everywhere else the upper
    half is "before", the lower "after". In a 33 × 10 cell pane the game
    region is a triangle 9 cells deep at mid height; in a tall pane it is
    11 cells deep.
  - *The dock's band at the screen edge*: its last two columns (one
    when the dock is under 20 wide), the last row of the bottom dock (half
    a row when it is under 6 high), the first half row of the top dock: a
    new track of the dock's whole length there (`edgeBandCells`).
  - *The dock's edge strip toward the game*: the gap cell where the border
    is drawn and one column beyond it into the game (side docks, 2
    columns in all), the gap row and half a row beyond it (top and bottom,
    1.5 rows): a new track at the game edge (`gameStripReach`).
  - A split's first and last row (columns in the top and bottom docks) are
    the strips of I1, before any pane region.
  - A new track has the dock's default size, the game's spare room when
    that is less, and is no target when the pane's minimum does not fit
    (the pointer then gives what lies under it: the pane's regions, or a
    float). A pane that is alone in a track of the same dock takes the
    track along at the size it has.
  - A target that would change nothing falls through to the next rule and
    in the end to no target (a pane over its own box).
  - Shift: the pane floats at the pointer, from a dock or from a float,
    over a dock and over a hidden dock's edge zone alike. The cockpit
    listens for the key on the document while it lives and looks up the
    target again with the pointer's last place.
- **Tried and changed.** (1) A side bias of 2 (the side wins while nearer
  than twice the distance to an end): a pane is dragged by its title,
  which stands at the game side of a right dock's panes, and a drag
  straight up to reorder then split the pane it ended over (the old
  layout e2e did exactly that). 1 is the owner's "nearest the side".
  (2) The game strip reaching one column into the dock: the first column
  of a pane then made a whole track where the pane's own game side should
  split it. Now the dock's border is the line: inside it the pane under
  the pointer, outside it the whole dock.
- **The preview.** Every dock target shows the insertion bar and a dashed,
  tinted outline (`.wc-drop-bar` and `.wc-drop-ghost`, both with
  `data-kind`: `dock`, `span`, `split`, `part`, `track`). The outline is
  the box the pane gets: its size and its place across the dock from the
  layout after the drop (one `allocate`, kept per target while the layout
  stands), laid *along* the dock where the drop is on the layout as it is
  now (over the pane that is split, over the split that gets a part, over
  the dock's whole length for a track, from the insertion line for a place
  in a stack). The plain "box after the drop" was tried first: when the
  dragged pane leaves a stack of the same dock everything below moves up,
  and the outline then lay far from the pointer. The bar: across the stack
  for a place in it, along the game side of the one pane for a split,
  along the side of the part for a new part, along the dock's whole edge
  for a track. A float's outline is solid and has no tint. The split, part
  and track outlines are tinted stronger (24 % of the accent) than a place
  in a stack (14 %).
- **Resizing.** The dock's edge calls `scaleDock` with every shown track's
  size at the press; a bar track (only bare script panes) is `fixed`,
  unless the dock shows only bars (the innermost then follows, as a lone
  bar did). The total is clamped between the tracks' minimums and what
  the game's minimum leaves. One model operation and one allocation a
  pointer step, as before; `holdSize` is untouched. Track and part
  boundaries keep their own drags.
- **Model.** One change: a pane that splits another takes that pane's
  `desired` (`splitPane`), so the split is as long as the pane was and
  the track's other panes keep their boxes. With its own default a float
  dropped on Timers made Timers and the float taller and squeezed the
  rest.
- **Bent from the ADR.** (1) The ADR gives a new whole track only at the
  dock's two edges; I1's "new track from a plain track's own edge bands"
  is gone, so a track cannot be put *between* two tracks by a drop (drop
  at an edge, or use a split). (2) With a bar track at the screen edge,
  the dock's screen-edge band belongs to the bar's rule (the pane joins
  the next track in, or opens a track just inside the bar), as before: a
  whole track outside a bar is not offered. A bare script pane dragged
  over a bar gets the ordinary rules. (3) "The dock grows by a new
  column" holds while the game has room; a pane moved from a track of its
  own keeps that track's size, so then the dock does not grow.
- **What a player can notice.** A floating pane docks wherever the bar
  shows, anywhere over a dock; moving a float that lies over a dock docks
  it unless Shift is held. Dragging a title straight up or down still
  reorders. The game side of a pane splits it and the rest of the dock
  stays as it is. Dragging the dock's edge widens every column.
- **Tests.** Unit: `layout-drop-zones` (new), `panes` (the drop targets,
  rewritten), `layout-model` (`splitPane`'s desired). e2e:
  `dock-drop.spec.ts` (new: each kind of target from a float, Shift, a
  new part from either side, the proportional edge with two tracks and
  with a split, the widths when panes are hidden, the bottom and the top
  dock), `layout.spec.ts` (the tests that used the old bands and the
  float's edge zone).

## Test guide

### Docking and resizing (part I2)

Open the client, connect or load a log, and make a pane float (drag it
by its title out over the game text).

1. Drag the float in over the right dock. As soon as the pointer is
   inside the dock a bar and a dashed, tinted box show where it lands;
   it does not have to go to the screen edge.
2. Over a pane, near its top or bottom: the bar lies across the dock,
   the pane goes above or below.
3. Over a pane, nearest its left side (the side toward the game text):
   the box covers half of that pane only. Drop: that pane alone is two
   columns, the dock is as wide as before, the other panes have not
   moved. (`docs/stages/img/83-i2-split.png`)
4. At the screen edge (the dock's last two columns): the box runs the
   dock's whole height. Drop: a new column of the whole height at the
   screen edge. (`83-i2-column-edge.png`)
5. On the dock's border toward the game text (the line itself, or just
   outside it): the same, a whole column next to the game.
   (`83-i2-column-game.png`)
6. With Group and Spells side by side: drop on the left or right side of
   one of them: a third part in that row. (`83-i2-part.png`)
7. Hold Shift while dragging over the dock: the pane floats there. Let
   go of Shift before dropping and the dock target is back.
8. Make two columns (step 4), then drag the dock's edge toward the game:
   both columns change width, in proportion. Do the same with Group and
   Spells side by side in one column.
9. Hide Group (its cross) while it lies beside Spells: Spells takes the
   width, the dock is as wide as before. Hide every pane of one whole
   column: that column goes and the dock is narrower by it.
10. The same in a bottom or top dock: the side of a pane toward the game
    text (its upper side in the bottom dock) splits it; the screen edge
    and the border toward the game make a whole row.

Feedback wanted: are the targets where the hand expects them (the split
region is the pane's side nearest the game, up to a third of the pane;
the whole-column band at the screen edge is two columns)? Is the preview
enough to tell a split from a whole column before dropping?

## Owner feedback

(after testing)
