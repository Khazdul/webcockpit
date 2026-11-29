# Stage 82 — The dock as one unit

This stage is not a spec §5 row. The owner asked for it on 2026-11-28
and approved the look on 2026-11-29 after four mockup rounds.

**Status: built in the night run of 2026-11-29 (parts A1–G), on `main`; waiting for the owner's test.** It is meant to be built in one long
unattended session (a night run) that builds this stage alone (the
owner, 2026-11-29: the other things he had in mind wait until this is
finished). Everything a fresh session needs is in
this file, in `82-the-dock-as-one-unit-plan.md` (the technical plan) and
in ADR 0178.

## What it is

Today every pane wears its own lantern frame (ADR 0123), docked or not,
so a dock looks like floating panes that happen to stand side by side.
After this stage a dock is one visual unit that is part of the client: a
side bar whose content runs out to the screen edges, with one border
toward the game. Floating panes stay exactly as they are.

## Read first

1. `CLAUDE.md`, `progress.md`.
2. This file, then `docs/stages/82-the-dock-as-one-unit-plan.md`.
3. `docs/decisions/0178-the-dock-as-one-unit.md`.
4. `notes/research/dock-mockups/README.md` (the design history and every
   owner decision, in order).
5. The approved look: open
   `notes/research/dock-mockups/round4-final.html` in a browser (it
   needs no server), or the artifact
   https://claude.ai/artifact/W5R5nnoaxshUhSqBFGn4f2. Its three themes
   are `round3-src/variants/31.css` (Iron), `32.css` (Braid) and
   `33.css` (Light); `round3-src/BRIEF.md`'s last section explains the
   mock's markup and geometry. Screenshots can be made with
   `node round3-src/shot.mjs "<page>?v=31&layout=all&bg=glass" <dir> <name>`.

The mockups are throwaway CSS over a simplified structure. The build
re-derives the look in the real code and does not copy them wholesale;
their colours, profiles and proportions are the reference.

**Which document wins:** this file, then ADR 0178, then the plan file,
then the mockups. On facts about the code, the code wins over all of
them (log the difference under "Decisions made in the build"). Known
places where the mockups are out of date: they still draw Colour, Border
and Background buttons in docked headings (decision 10 replaces them
with one Dock button), and they give the freed column to the game.

## The owner's decisions

1. **A dock is one unit.** Docked panes have no frame, background or
   colour of their own. Floating panes keep the lantern frame unchanged.
2. **All docks share one look and one set of settings:** theme, colour
   (the seven pane tints), border on/off, background.
3. **Three themes, all selectable**, named in the client:
   - **Iron** (mock 31, "Lyktans kant"): a thin band of dark iron with a
     lit and a shadowed hairline, pixel-for-pixel round 1's band (see
     the mock README, owner feedback 4). Inside: a nearly even dark
     paper, scored separators (a dark line with a lit lower lip).
   - **Braid** (mock 32, "Flätband"): a bold two-strand braid that
     floats over the game: no rule on the game side, and the surface
     under it is cut to the braid's own contour. Inside as Iron.
   - **Light** (mock 33, "Ljuskant"): one quiet lit hairline; the themed
     surface is that line's light dying away; no pool of light behind
     titles; one even, very quiet separator across the dock. On Plain
     the lines are iron grey and the glow only slightly warm. The line
     strengths are the final low ones (edge 24 % of the lamp, separators
     8 %; more over the weather when clear). "Iron grey" here means the
     light grey of the lantern frame's lit iron, as in `33.css`
     (`oklch(0.7 0.008 80)` before the alpha), not a dark grey.
4. **The default for every user is Iron, glass, Plain, border on.** The
   new look applies to everyone at the update. A user's coloured docked
   panes do not colour the dock.
5. **Background has three choices:** themed (opaque, the theme's own
   surface), glass (as a pane's glass today; the weather shows through
   with the blur), clear (no surface at all; nothing behind the
   headings).
6. **The only border is the edge toward the game and toward the input
   row.** It runs into the screen edges and turns the game's corners as
   one continuous frame with clean mitres: no boxes, bosses or rivets at
   the junctions. Nothing is drawn along a screen edge; the surface runs
   to it.
7. **Inside every theme:** one heading row per pane with a left-aligned
   title; no plates, hoods or per-pane ornaments; a discreet separator
   between stacked panes; nothing between panes that stand side by side
   except a faint line while the pointer is on that boundary or drags
   it. Nothing in a
   heading may begin with a visible step (the owner marked this twice).
8. **Border off** removes the edge and also the separator lines between
   panes. **Headings stay visible** (they are the grips).
9. **No per-pane accent** in a dock.
10. **Where the settings sit.** On hover a docked pane's heading shows
    its own Gear (where the pane has one), **one new Dock button**, and
    the close cross. The Dock button opens a small popup with Theme,
    Colour, Border and Background, which act on all docks. The same four
    controls are a "Docks" section in the Panes popup in the menu bar.
    A floating pane keeps today's buttons (Gear, Colour, Border,
    Background, cross).

## Decided by the main session (technical; change them if the code says otherwise, and log it)

- A pane's own stored colour, border and glass are kept and ignored
  while it is docked, and apply again when it floats. The same for a
  colour a script set with `createPane`.
- **The game keeps its columns and rows** (no NAWS change at the
  update). The edge strip lives in the gap column and gap row that exist
  today; a docked pane's content gains the cells its frame used. The
  mock gave the freed column to the game instead: a one-column
  difference that the owner is told about in the test guide. Border off
  does not move anything either.
- The strip is half a row thick on horizontal edges but allocation still
  spends a whole row there; the other half is dock surface.
- **Bare script panes.** A docked script pane has no heading exactly
  when its script calls `createPane` with `border = false` (ADR 0065
  bars). That is the script's own argument on this run, which today only
  seeds the stored setting (`src/panes/script-surface.ts`, about line
  320), so it has to be carried as a runtime flag. The user's stored
  Border setting affects only the floating look: a pane the user made
  borderless still gets a heading in a dock, and a bar the user framed
  while it floated is still bare in a dock.
- **Per-pane look controls for a docked pane.** Wherever a pane's own
  Colour, Border or Background is offered outside its hover buttons (the
  Gear popup `chrome/popups/pane-settings.tsx`, any settings page under
  `src/chrome/`; the planning pass did not read the pages), hide those
  controls while the pane is docked.
- **The Theme row** is hidden while only one theme is built.
- Presets (stage 81): Standard and PvP get Iron's defaults (Plain,
  border on, glass); Airy gets border off and clear. A preset does not
  set the theme. PvP's red fight panes no longer show when docked; the
  owner will go through the presets in a later session.
- **Phone and tablet are untouched.** A tablet uses the phone's layout
  (ADR 0140; `src/core/device.ts` turns `phone` on with `tablet`, and
  the cockpit then uses `allocatePhoneGame`), so neither draws docks.
  Only the desktop, the desktop player, `?tablet=desktop` and a phone in
  "Desktop site" mode reach the docked path.
- The default map (borderless and clear today) now sits on the dock's
  glass. Told to the owner in the test guide.
- Paper (the light page) gets a counterpart of each theme, designed in
  the build and shown to the owner in the test guide.
- Weather, first version: a dock is one surface; its game-facing edge is
  a rim where snow can rest and light can glint; no hoods. Shadows of
  docks, rivulets and the braid's contour in the worker are deferred.
- `SETTINGS_VERSION` goes up by one (it is 9 today, so 10, unless
  another stage of the same night took 10 first: then the next free
  number, and the migration steps in merge order). If a stale tab of an
  older version can still write the record back without `dockLook`, the
  migration's defaults apply again and the user loses a chosen dock
  look: accept it, and note it in the test guide.

## Rules for an unattended run

- **No question stops the work.** For anything not answered here:
  choose the option closest to the approved mockups and to how the code
  already works, write the choice under "Decisions made in the build"
  below, and go on.
- **The cut line.** Must be done, in this order: parts A1, A2, A3, B, C.
  After them the stage is useful by itself. Then D, E1, E2, F, G as far
  as the session reaches. Stop a part cleanly rather than leave it half
  merged.
- **A theme that is not built is not offered.** If E1 or E2 does not get
  done, the Theme control lists only the themes that exist. If F does
  not get done, each built theme must still be readable on Paper (the
  base look in A3 is derived from the page's tokens for that reason),
  and the test guide says Paper is unfinished.
- **This stage is the night's only work.** Do not start anything else,
  and do not tidy or refactor outside what the parts need.
- **At the end, or when the session has to stop:** tick the tasks, fill
  in the test guide for what is built, write the session entry in
  `progress.md` (what is merged to `main`, what waits on which branch
  and why, what is next), update the stage table, and commit. Stop any
  dev server the run started.
- **Baseline first.** Before any change, run unit tests, typecheck and
  the full e2e on `main` and write the failures that already exist under
  "Baseline" below. "Green" then means: nothing fails that did not fail
  in the baseline (after rerunning a failing file alone).
- **Every e2e run sets `WC_E2E_PORT`** to a free port that is not 5173,
  in the main checkout too: `playwright.config.ts` defaults to 5173 with
  `reuseExistingServer`, and 5173 is the owner's server.
- **Branches.** Work on a branch `stage-82` from `main`. Worktrees
  branch from `main` or `stage-82` by name; a worktree agent links
  `node_modules` and never adds that link.
- **A part is done** when its own unit and e2e tests and the typecheck
  pass, it is merged into `stage-82`, and its box here is ticked. A part
  that cannot be finished is not merged: it stays on a branch of its own
  (`stage-82-<part>`), named here with what is missing.
- **Merging to `main`.** First when A1–C are done and the full e2e is
  green on `stage-82`. After that each later part is built on its own
  branch from `main` and merged only when the full e2e is green with it;
  a part that breaks it stays on its branch. No push, no release, no
  change of the app's version in `package.json`: those are the owner's.
- **e2e runs alone.** Full e2e at 5 workers with no building agent
  running; rerun a failing file alone before calling it a regression.
  This stage's own pictures are named `docs/stages/img/82-*.png`; after
  a full run restore every other file in that folder
  (`git checkout -- docs/stages/img`, then put the `82-*` ones back).
- **Performance numbers (part G)** from a real window are valid only on
  mains power with the screen unlocked (`CLAUDE.md`, "Measuring
  smoothness"). In an unattended night take only the headless benches
  and leave the headed comparison as an open task for a daytime
  session.
- **Parts that may run in parallel** are marked in the plan. A3 is done
  alone.
- **Keep this file current:** tick the tasks, and write the test guide
  as each part lands, not at the end.

## Tasks

Details, files and tests for every part are in the plan file.

- [x] **A1** Geometry: docked chrome in `allocate`, `dock-frame.ts`,
      theme metrics. Unit tests.
- [x] **A2** Data: `dockLook` in settings, migration to version 10, the
      `paneLook` resolver and its call sites, view and replay keys,
      presets and the undo slot. Unit tests.
- [x] **A3** DOM: the docked mode of a pane, `data-titled`, the dock
      layer, a plain base look, handles, float holes, the weather's
      interim handling. The app runs with unified docks. e2e
      `dock-look.spec.ts`; the existing frame-measuring specs fixed.
- [x] **B** Iron, dark: band, mitres, paper, scored separators, the
      three backgrounds, border off, grips. Screenshots.
- [x] **C** Settings UI: the Dock button and its popup, the "Docks"
      section of the Panes popup, preset values.
- [x] **D** Weather: the `rims` protocol and the worker.
- [x] **E1** Light, dark.
- [x] **E2** Braid, dark: generator, masks, the contour cut (spike
      first).
- [x] **F** Paper counterparts of the built themes.
- [x] **G** Player and replay e2e, screenshot scripts, performance
      numbers against `main`, the Lua manual's `border` text, ADR
      addenda (0065, 0091, 0095, 0123, 0175), the final test guide.

## Baseline

(the failures on `main` before the stage starts)

Taken 2026-11-29/30 on `main` at `d5058997`, on mains power. Unit tests:
6491 passed, 2 skipped. Typecheck: clean. Full e2e at 5 workers on port
5199: 2222 passed, 54 skipped, 5 failed, and all five pass when rerun
alone (load-flaky, not regressions):

- [firefox] `layout.spec.ts:772` too-small window shows a notice and recovers
- [firefox] `weather-balloons.spec.ts:452` stage 79 compositor flight
- [firefox] `windows.spec.ts:199` focus follows presses
- [chromium] `looks-own.spec.ts:193` own image as a map token
- [phone] `phone-community-page.spec.ts:139` All runs from the dashboard

A full run takes about 32 minutes.

## Decisions made in the build

**A1 (geometry)**

- `PaneBox.docked = { head: 0|1, inset }`; a docked pane's `content` is
  the rect less the heading row and, with the inset, one column narrower;
  the DOM shifts it by `padL` (`dockInset`). Only the map has no inset.
- Bare script panes keep the half-cell insets and lose only the heading.
- Until the cockpit passes `bare`, a script pane with its stored border
  off counts as bare (keeps ADR 0065 bars one row high in between).
- `DockBox.edgeRow` (narrow input case): the code had no gap row there,
  so the plan was followed (the right dock is one row shorter).
- Iron's band, measured in `round1-src/work-05/default.png` at y 300 and
  600: 2 px free toward the game before the contour (the plan said 0);
  `themeMetrics('iron', 10, 1)` is free 2, six 1 px marks, grip at 4.
- Light: free `floor(E/2)`, one hairline. Braid: the braid fills E less
  a hairline; the edge line takes the strip's last px on the pane side.
- The default layout's map gains one row (30) at 174 × 51; framed docked
  panes gain one row and one column as planned.

**A2 (data)**

- Plain's id is `'black'`. `paneLook(s, id, docked)` beside
  `paneSettingsOf`; `docked` is a required argument of `paneTokens`,
  `paneLight`, `applyPaneTheme`, `paneShade`, `paneTheme` so the
  typecheck finds every call site.
- `PaneShell.docked` / `setDocked` / `onDocked`; docking fires a script
  pane's `onTheme` even when the colours come out the same.
- The Gear popup asks a new `ChromeServices.paneDocked(id)`.
- The undo slot keeps the whole dock look, theme included; a preset sets
  everything but the theme.
- Sync (ADR 0152): another device on version 9 sees the record as
  `newer` and never pushes over it. A stale version-9 tab in the same
  browser does write its record back without `dockLook`; the next load
  then gives the defaults (the accepted loss, in the test guide).

**A3 (DOM)**

- The map has no inset, but its heading title sits at the half-cell
  inset so every title lines up.
- A heading title is fitted to its row less the cross's three cells.
- Docked hover set until part C: cross at the right edge, the Gear
  beside it; Colour, Border and Background are not offered.
- The surface's clip uses the theme's `surfaceGap`, so the band lies in
  front of the surface.
- No element for a `through` joint: the strip runs on.
- Handles carry `data-kind` `edge`, `sep` or `split`; the old border
  bands of docked panes are gone.
- The player has no `createPane` arguments, so it takes a script pane as
  bare when its recorded stored border is off (part G may improve this).
- Per-pane look controls outside the hover buttons: none exist (the Gear
  popup and `src/chrome/` only have timer and group colours), so nothing
  needed hiding.
- `dockLayer.sync` takes a fifth argument, the view `{ W, H, dpr }`.
- Not checked yet: block-art seams at dpr 1.25 and 1.5, and pane-tooltip
  anchoring against the content offset.

**B (Iron, dark)**

- The band on the right edge matches the reference pixels exactly
  (`#444444 #1d1d1d #313131 #090909` after 2 px free); on the left and
  top docks the hairlines swap as in the mock, the game half stays the
  darker one.
- Mitres are cut as a staircase on the device grid (`armClip` with the
  box's device size): a plain diagonal clip left a darker seam.
- The title's pool of light is an ellipse on the title's `::before`
  whose reach ends inside the pane, so nothing steps in from the left.
- Titles stay mixed-case Cinzel at the lantern's size (the mock forces
  capitals with wider tracking; `fitTitle` measures mixed case and
  narrow panes would overflow). They stand half a cell in, the mock's a
  whole cell.
- Blur seams between docks (plan risk 3): a dock's surface reaches 8 px
  under a dock painted after it only; a faint mirror seam is left over
  sharp high-contrast backdrops, none seen over the sky.
- Firefox cost (risk 4): headless rAF shows no difference between Iron,
  Iron without textures and the base look. Headed numbers wait for a
  daytime session (part G).
- At dpr 2 Iron's body halves are kept at least a hairline each (1 px
  halves read smooth).

**C (settings UI)**

- Docked heading on hover: Gear, Dock, cross (right to left from the
  edge); a narrow heading drops the Gear first, then the Dock button.
  Bare script panes get the Dock button beside their cross.
- The popup is titled "Dock look"; the Panes popup's section is
  "Docks"; "Colour" as in the rest of the code. The Panes popup is
  0.2em wider so the Background row fits.
- Swatches: a tint's fill with a dot of its colour lifted to the colour
  wheel's lightness (dark tints are otherwise black on black).
- Closing the popup gives the keys back to the game input, as the Gear
  popup does (hover buttons never take focus, ADR 0095). Any press
  outside closes it; it also closes when its pane leaves the dock.
- The Theme row is hidden while `BUILT_DOCK_THEMES`
  (`src/layout/dock-themes/built.ts`) holds one theme.
- Airy sets only border and background, so a colour change keeps Airy
  marked as the active preset.

**Tests fixed after A3**

- `layout.spec.ts` (frames at 1.25/1.5) read the DOM before the layout
  followed its settings update; it now waits.
- `pane-buttons.spec.ts` (borderless hover, Firefox) met Playwright
  Firefox's lost `:hover` once Timers floated; it hovers the title row
  as `character-card.spec.ts` does.

- After the first full run: `almanac.spec.ts` and `mercenaries.spec.ts`
  read a docked pane's title from `.wc-pane-frame` (now the heading's);
  `keymanager.spec.ts` and `pane-buttons.spec.ts` met the Firefox
  `:hover` quirk again and now move the pointer out and back until the
  pane is hovered (10/10 on repeat).
**D (weather)**

- Each dock is one entry `dock:<id>` with `rims` (its game- and
  input-facing stretches), sent first; docked panes stay borderless
  entries without a fill. Glints, beam hits, the sun's lift, rain
  splashes, drips, eaves, lightning ledges and fog wisps only land on
  rims; dock shadows, the weaker beam inside a dock and rivulets are
  skipped.
- Snow: no dock has a visible top rim in the usual layouts (side docks
  face the game sideways, the bottom dock's top lies under the input
  row), so snow clings sparsely down the band's game-side edge
  (`makeCling` in `worker/weather.ts`); top rims get the normal dusting.
- Border off: the dock is treated as a borderless pane is today (no lit
  rim, no snow, no glints); its tint still shows. A clear dock keeps its
  lit edge but is not glass.
- Checked on Iron's real band after the merge: glints and snow sit on
  it at dpr 1.

**E1 (Light)**

- On Plain the line is iron grey `oklch(0.7 0.008 80)` at 28 %, the
  separators at 9 % (the mock's numbers); other tints the lamp at 24 % /
  8 %; clear over the weather 36 / 16.
- The light hangs on the edge strips and the joints (a quarter circle
  round each game corner), not on the surface, because the surface does
  not know where the corners are; with the border off those elements
  still draw, carrying only the light.
- Lines are placed by translation, not offsets: at dpr 2 Chromium drew a
  fractional `bottom` a device px off. The base look's line uses
  `bottom` and may show the same (not changed).
- Titles mixed case, as Iron.

**E2 (Braid)**

- The spike kept the real contour clip (`clip-path: path(evenodd, …)` on
  the surface with its blur): no artefacts, the same headless frame rate
  as a straight clip in Chromium and Firefox. The fallback was not
  needed.
- The braid fills the whole strip (A1's "E less a hairline" looked
  thinner than the mock); the edge line keeps the strip's last px.
- The contour is sampled over the whole 8-period tile, so it follows
  every eye's jitter; touching strips on one line form one run of whole
  periods, so the phase carries through the game-to-input joint.
- Iron's paper, separator and heading rules are repeated under Braid's
  attribute (folding both into `:is()` is a later tidy-up).
- The theme order in the popup is Iron, Braid, Light.
- Clear's halo is a `drop-shadow` filter on the strips; its Firefox cost
  is not measured (part G).

- **A1–C merged to `main`** after the second full e2e on `stage-82`:
  2260 passed, 7 failed, of which six pass alone (`menubar:163`,
  `settings-popup:213`, `share-link:230` in Firefox; `looks-directory:102`,
  `looks-bear:51`, `looks-own:193` in Chromium) and one was the
  flaky `pane-buttons:364`, fixed.

## Test guide

Restart the dev server on 5173 first (it keeps the version it was
started with). Pictures of every state are in `docs/stages/img/82-*.png`.

**On `main` now (A1–C): the docks as one unit, Iron, the Dock popup.**

1. **The default after the update.** Open your usual profile (with
   coloured docked panes if you have them). Every dock should be Iron
   with a glass background in Plain: a thin ribbed iron band only toward
   the game and the input row, nothing along the screen edges, the
   surface running out to them. A docked pane has no frame and no
   colour of its own, just a heading row with a left-aligned title. Drag
   a pane out by its heading: it floats in its old lantern frame and its
   old colour. Drag it back: the frame goes again.
2. **The Dock button.** Hover a docked heading: Gear (where the pane
   has one), the new Dock button and the cross. The Dock button opens
   "Dock look" with Colour, Border and Background (Theme is hidden while
   only Iron exists). Try two or three colours, Themed / Glass / Clear,
   and the border off (the band and the separators go, the headings
   stay, nothing moves). Turn on the weather and look at glass.
3. **The Panes popup** in the menu bar has the same controls as a
   "Docks" section between the panes and Layouts. The presets now set
   the dock look too (Standard and PvP: Plain, border, glass; Airy:
   border off, clear).
4. **Moving and resizing.** Move a pane by its heading; resize between
   stacked panes (on the separator), between two lanes side by side (a
   faint line shows only while the pointer is on it) and at the game
   edge (the band lights amber).
5. **All four docks at once**: the band should turn the game's corners
   as one frame with clean mitres, and run into the screen edges.
6. **A phone and a tablet** should look exactly as before.

What you are asked: does Iron in the real client read like mock 31?
Are the headings right (size, case, the dim pool behind the title)?

**What differs from the mockups, on purpose:**

- The docks are one column wider than in the mock (the freed column went
  to pane content, so the game keeps its size and nothing reflows at the
  update). The top and bottom docks have half a row more surface,
  because the half-row edge still costs a whole row on the cell grid.
- The default map, borderless and clear until now, sits on the dock's
  glass.
- Titles are mixed-case Cinzel at the lantern frame's size; the mock
  had wider spaced capitals.
- PvP's red fight panes show their colour only when floating.
- A browser tab of the old version left open while you use the new one
  can write the settings back without the dock look; the next load then
  shows the default dock again. Close old tabs after the update.

**Also on `main` (D, E1, E2): the weather on the edge, Light and Braid.**

7. **Themes.** The Dock popup and the Panes popup now have a Theme row:
   Iron, Braid, Light. Try each in Themed / Glass / Clear, with the
   border on and off, in Plain and in a warm and a cool colour.
   - Braid: the bold braid floats over the game; the dock's surface is
     cut along the braid's own outline, so the game shows between the
     strands.
   - Light: one quiet hairline toward the game whose light dies away
     into the dock; no pool behind the titles; on Plain the line is the
     lantern's light iron grey.
8. **Weather** (turn it on, try snow, rain and a sunrise): glints and
   light land on the dock's edge, not on each docked pane. Snow clings
   sparsely down the side edges, because no dock has a top edge toward
   the game in the usual layouts (a choice made in the night: say if
   you would rather have no snow there). Dock shadows and rivulets are
   not built.

What you are asked: do Braid and Light read like mocks 32 and 33? Is
the snow on the side edges welcome?

**Also on `main` (F): Paper.** Switch to the light page and go through
the three themes again (glass, themed, clear, border off, a warm and a
cool colour). Paper was never mocked, so this is the night's own design:
the dock should read as the same theme translated the way the lantern
was (brass or pewter metal, parchment, dark ink titles). Float a pane
next to the dock to compare. Iron's and Braid's insides were designed
separately; say if they should match more closely.

**Also checked:** the desktop player and a shared replay (replay a
recording: docks as one unit in the player; the shared replay's floating
panes keep their lanterns), and the Lua manual's `border` text.

**Open after the night:** the headed performance comparison (on mains,
screen unlocked, Firefox especially with Light on glass), and the
`bare` flag in recordings.

## Owner feedback

**2026-11-29, after testing the night's build.** Followed up in stage 83
(`docs/stages/83-dock-follow-up.md`).

1. Resizing a dock lags: the edge trails the pointer noticeably and the
   movement stutters, most with several docks holding several panes.
2. The light effect on a heading when a docked pane is hovered (Iron and
   Braid) is not liked. The idea is right (the heading becomes defined,
   so one sees where to drag); it should be a subtle background texture
   over the whole heading row, in all three themes, not a light.
3. Docking and dock sizes:
   - A floating pane has to be dragged all the way to the screen edge to
     dock, and can be moved to another column only after that. It should
     get every possible place as soon as the pointer crosses the dock's
     edge.
   - Resizing a dock with two columns changes only the column next to
     the game. With rows of several columns and panes of the dock's full
     width in one dock, the dock's width is set by the row with columns:
     hiding a pane there shrinks the whole dock. A dock's width should
     not be steered by its panes (unless it must grow to hold one), and
     panes in columns should resize in proportion when the dock does.
   - Making columns is not intuitive. Proposal: dropping on the side of
     a pane that faces the game splits that pane alone into two columns;
     dragging to the screen edge makes a new column of the dock's whole
     height.
4. Iron's themed background does not fit. Iron is the client's default
   look and should match the floating panes: a background very like a
   floating pane's (adapted to a dock), and a container for the heading
   text like a floating pane's plate, simpler, fitted to the dock.
   Reference picture: `notes/research/dock-mockups/owner-float-reference.png`.
5. "Docks" leaves the Panes popup for a tab of its own in Settings.
   "Layouts" offers only a bundled Default (press to go back to it) and
   layouts the player saves under a name of their own, for example up
   to three.
