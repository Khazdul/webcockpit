# Stage 82 — The dock as one unit

This stage is not a spec §5 row. The owner asked for it on 2026-11-28
and approved the look on 2026-11-29 after four mockup rounds.

**Status: planned, not started.** It is meant to be built in one long
unattended session (a night run), together with two unrelated stages
that have their own stage files. Everything a fresh session needs is in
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
their colours, profiles and proportions are the reference. Where this
file and a mockup disagree, this file wins.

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
     8 %; more over the weather when clear).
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
   except a faint line while that boundary is gripped. Nothing in a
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
- A script pane created with `border = false` (ADR 0065 bars) is bare in
  a dock: no heading.
- Presets (stage 81): Standard and PvP get Iron's defaults (Plain,
  border on, glass); Airy gets border off and clear. A preset does not
  set the theme. PvP's red fight panes no longer show when docked; the
  owner will go through the presets in a later session.
- The phone layout is untouched. The tablet and the desktop player use
  the cockpit and get the new docks.
- The default map (borderless and clear today) now sits on the dock's
  glass. Told to the owner in the test guide.
- Paper (the light page) gets a counterpart of each theme, designed in
  the build and shown to the owner in the test guide.
- Weather, first version: a dock is one surface; its game-facing edge is
  a rim where snow can rest and light can glint; no hoods. Shadows of
  docks, rivulets and the braid's contour in the worker are deferred.
- `SETTINGS_VERSION` goes to 10.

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
- **Branch and merge.** Work on a branch `stage-82` (worktrees branch
  from `main` by name; a worktree agent gets its own `WC_E2E_PORT`,
  never 5173, links `node_modules` and never adds that link). Merge to
  `main` only when unit tests, typecheck and the full e2e pass; if the
  stage is not green by the end, leave it on its branch with notes in
  this file. No push, no release, no version bump: those are the
  owner's.
- **e2e runs alone.** Full e2e at 5 workers with no building agent
  running; rerun a failing file alone before calling it a regression;
  restore `docs/stages/img` after a full run unless the pictures are
  this stage's own.
- **Parts that may run in parallel** are marked in the plan. A3 is done
  alone.
- **Keep this file current:** tick the tasks, and write the test guide
  as each part lands, not at the end.

## Tasks

Details, files and tests for every part are in the plan file.

- [ ] **A1** Geometry: docked chrome in `allocate`, `dock-frame.ts`,
      theme metrics. Unit tests.
- [ ] **A2** Data: `dockLook` in settings, migration to version 10, the
      `paneLook` resolver and its call sites, view and replay keys,
      presets and the undo slot. Unit tests.
- [ ] **A3** DOM: the docked mode of a pane, `data-titled`, the dock
      layer, a plain base look, handles, float holes, the weather's
      interim handling. The app runs with unified docks. e2e
      `dock-look.spec.ts`; the existing frame-measuring specs fixed.
- [ ] **B** Iron, dark: band, mitres, paper, scored separators, the
      three backgrounds, border off, grips. Screenshots.
- [ ] **C** Settings UI: the Dock button and its popup, the "Docks"
      section of the Panes popup, preset values.
- [ ] **D** Weather: the `rims` protocol and the worker.
- [ ] **E1** Light, dark.
- [ ] **E2** Braid, dark: generator, masks, the contour cut (spike
      first).
- [ ] **F** Paper counterparts of the built themes.
- [ ] **G** Player and replay e2e, screenshot scripts, performance
      numbers against `main`, the Lua manual's `border` text, ADR
      addenda (0065, 0091, 0095, 0123, 0175), the final test guide.

## Decisions made in the build

(none yet)

## Test guide

Written by the build session as the parts land. It must cover, for the
owner in the browser:

- the default after an update (an existing profile with coloured docked
  panes: the dock is Iron, glass, Plain; a pane dragged out floats in
  its old colour);
- each built theme in the three backgrounds, with the border on and off,
  in two or three colours, with the weather on;
- the Dock button and the Panes popup's "Docks" section;
- moving a pane by its heading, resizing between stacked panes, between
  lanes and at the game edge;
- all four docks at once (the frame's corners);
- Paper;
- what differs from the mockups (the one column, the half row of extra
  surface in the top and bottom docks, the map on glass) and anything
  that was deferred.

## Owner feedback

(after testing)
