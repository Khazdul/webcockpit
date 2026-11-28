# Dock look: the dock as one unit — mockups and owner decisions

Research for a coming stage (not yet numbered). The owner wants a dock
to feel like a side bar: one coherent unit that is part of the client,
with one shared border that does not run along the screen edges, panes
without border, background or colour of their own, and a discreet
separation between them. Floating panes stay as today (ADR 0123).

## Files

- `round1-docks.html` — round 1 (2026-11-28): six variants, two in each
  of three directions (sparse 01–02, engraved 03–04, crafted 05–06),
  plus "Idag". Controls: tint, border, glass/clear, black/weather behind,
  accent, layout (default / all docks), grips.
  Artifact: https://claude.ai/artifact/CtUkWR4ZLpnNsDNLYM9D7P
- `round2-docks.html` — round 2 (2026-11-28): eight variants (11–18)
  on a reworked base: the inside is shared and sparse (round 1's 01),
  three backgrounds (themed opaque as the default, glass, clear), edges
  that run into the screen and mitre round the game, no accent.
  Artifact: https://claude.ai/artifact/Cy5Wn1xmGFrr54NQY5TTR7
- `round2-src/` — round 2 sources, same scheme as round 1; `ref/` holds
  round 1's variants. **`variants/15–18.css` are generated** from
  `work-NN/NN.src.css` + `work-NN/gen.mjs`.
- `round3-docks.html` — round 3 (2026-11-28): small variations inside
  the two chosen themes: Ljuskant 21–23 (how a heading is lit),
  Flätband 24–27 (braid floating over the game, three steps of dark
  paper, a bolder braid), and 28 Lyktans kant without rivets.
  Artifact: https://claude.ai/artifact/MHpgmpHsiH6yfRyGpWThTL
- `round3-src/` — round 3 sources; `ref/` holds the round 2 variants
  they build on, `owner/` the pictures the owner marked. **All of
  `variants/21–27.css` are generated** (`work-21/gen.mjs`,
  `work-24/gen.mjs`).
- `round1-src/` — sources: `BRIEF.md` (the owner's wishes, the geometry
  budget, the states, and the base's markup, hooks and tools),
  `base.html`, `build.mjs` (`node build.mjs out.html [NN…]`), `shot.mjs`,
  `capture/` (real pane content and tokens captured from the app),
  `variants/NN.css|json`. `variants/00` is a hook template, not a design.
  **`variants/03.css` and `04.css` are generated**: edit
  `work-03/03.src.css` / `work-04/04.src.css` or the `gen.mjs` beside
  them and rerun it. The work folders' screenshots are not committed.

The mockups are throwaway CSS over a simplified dock structure; never
copy them as is.

## Owner decisions so far (2026-11-28)

1. All docks share one look and one set of settings: think one frame
   round the game pane that the docks share.
2. The gap between dock and game: whatever looks best.
3. A dock can be tinted glass or fully clear like a pane, and the
   weather shows through it the same way.
4. Three selectable dock themes, one the default; they may differ a lot
   and need not be TUI-like. One should be sparse.
5. The new look applies to every user at the update.
6. A per-pane accent in a dock is open: try both.

## Known things round 1 glosses over

- Dark page only. Paper is for round 2, for the variants that survive.
- The cell is fixed at 10 × 19 px (the content is captured at that
  size), so font sizes 6–32 are untried.
- The weather worker models panes by rim and hood (snow, glints, light):
  it needs a dock shape. Not designed yet.
- A pane's stored colour, border and background while docked: proposed
  to be kept and ignored, and to return when it floats. Not decided.
- With the border off a 2-cell edge leaves an empty band; the build
  could give the room back.
- Hooks the variant authors missed, for a round-2 base: which end of a
  heading faces the game (and which lane is the inner one), a per-side
  gap, `data-meets` on the edge itself, arm stubs in joints.

## Owner feedback, in order

1. Round 1 (2026-11-28): likes the simplicity of **01 Ljuskant**; its
   headings and separators become the model. Wants **05 Lyktvägg**'s
   iron only as the border toward the game (not between panes, no
   junction boxes, no hoods). **03/04**: borders with character, but
   they must not stop short of the screen edge (that makes the dock
   look like a floating pane), are not fully designed, and their
   insides are too busy. Headings left-aligned and sparse, no plates or
   hoods. Separators between stacked panes discreet (read from "inte
   ska vara diskreta" in a paragraph asking for less; to confirm). No
   divider between panes side by side, or a very faint one. The accent
   per pane is unnecessary. Clear: nothing behind the headings. **Three
   backgrounds**: transparent, glass, and a themed opaque one that is
   the default. Wants more variants and paths.
2. Round 2 (2026-11-28): **two themes remain: 11 Ljuskant II (the
   best) and 16 Flätband** (the only acceptable ornamented border).
   Border off must also remove the lines dividing the panes. The lit
   effect behind a heading must not start with a sharp edge left of the
   title (`round3-src/owner/`). Flätband: drop the rule on the game
   side and let the boundary follow the braid's contour so it floats
   over the game; use 15 Bokranka's paper as surface, less pixelly and
   more restrained; pane dividers sunken like 12 Skiffer's. Then also
   asked for 13 Lyktans kant once more, without the rivets.
3. Round 3 is out for review.
