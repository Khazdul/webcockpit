# Brief: dock look, round 5 (2026-11-29) — visual exploration only

Read `BRIEF.md` in this folder first (the base, its markup, hooks, tokens,
commands). It was written for round 1 and still holds, with the changes
below. `ref/31–33.css` are round 4's final mockups of the three themes;
the client has moved on since (stage 83 part J: Iron's plate and lantern
light, the hover grips). The real CSS is in `src/layout/dock-themes/`
(`iron.css`, `braid.css`, `light.css`, `texture.ts`) and
`src/layout/docks.css`; stage 83 J's decisions are in
`docs/stages/83-dock-follow-up.md` ("Decisions made in the build", J).

## What the owner wants (Swedish, paraphrased)

The dock works well and must not be rebuilt. Explore **purely visual**
directions for:

1. borders (the edge toward the game, joints, screen ends);
2. the dock's background / texture;
3. **the hover effect behind the heading row** when the pointer is over a
   pane in the dock. Today: brushed iron, a weave, a grain — none feels
   right;
4. the separator between panes (today's are OK, alternatives welcome);
5. **the heading's "box"**: how a pane's title looks, what it sits in,
   and how it joins the whole dock;
6. possibly ornaments or visual things the dock does not have today.

What chafes most: **3, 2 and 5**.

Answers to our questions:

- **Themes**: all three (Iron, Braid, Light) *and* new themes in other
  directions — from small improvements to wholly new ideas. Think
  Tolkien, D&D, and one that answers better to how the client looks
  today (the start menu).
- **Hover**: three directions are wanted, show them all: (a) no texture,
  only tone (the row gets a band of light or shade); (b) the plate / title
  box reacts (lifts, sharpens, gets an edge) while the row stays still;
  (c) a pattern, but coarser — a grip that reads as a handle (ridges,
  knurling, studs, carving). Nothing that glows.
- **Background**: smooth with only light; a material; a discreet motif —
  all are of interest. **The owner mostly runs glass** (the default: the
  surface at 55 % over the weather). Every variant must look good on
  glass over the weather first; themed and clear must still work.
- **Ornament**: moderate by default (a few ornaments where they earn
  their place: the joints, the edge's ends at the screen, the heading's
  ends); some variants may go rich.

## Rules for this round

- **Visual only, small code changes.** Everything must be doable with CSS
  (and tiled images) on the dock's present structure: no new layout, no
  new behaviour, no geometry changes beyond the base's `edge` / `edgeRow`
  choices. Use only the hooks in `BRIEF.md`.
- **No `mask` with an SVG filter on anything whose box changes when a
  dock is resized** (the client's rule after stage 83 H: Firefox redraws
  it every frame). Textures are tiled background images (an SVG data URI
  without filters, or a filter-made noise used as a *background image*,
  not as a mask, is fine), gradients and box-shadows.
- **Hover**: the base has a new control `hover=on` ("Hovra"): the Comm and
  Map headings carry `data-hover`. Style the hover as
  `.vNN .dk-pane:hover > .dk-head …, .vNN .dk-head[data-hover] …` so it
  works with the real pointer too. Every variant must define its hover.
  Hover buttons sit at the row's right end and paint over it.
- Only Plain and one or two tints need to be checked (Plain, red, blue);
  do not break the others. Dark page only (no Paper this round).
- Fonts: only those the base inlines (Hack, Cinzel 700, Cormorant
  Garamond, Cormorant SC). Images: inline SVG data URIs or CSS.
- The names, ledes and ideas in the json are **Swedish** (short, plain
  words, what the owner sees and what differs from today). CSS comments
  English.
- Each variant: `variants/NN.css` + `variants/NN.json`, every selector
  starting with `.vNN`. Work files and screenshots in `work-NN/` (your
  own folder; not committed).
- Touch nothing outside `notes/research/dock-mockups/round5-src/` — no
  files under `src/`, no `git add`, no commits. Another session is
  building in this checkout at the same time.
- Never run the e2e suite. Screenshots with `shot.mjs` are fine.
- The owner's dev server on http://localhost:5173 may be looked at
  read-only (for example with Playwright) to see the real client; never
  edit sources while doing so.

## Checking your work

For every variant at least:

    node build.mjs work-NN/page.html NN
    node shot.mjs "work-NN/page.html?v=NN&bg=glass&behind=weather&hover=on" work-NN glass-hover
    node shot.mjs "work-NN/page.html?v=NN&bg=themed&hover=on" work-NN themed-hover
    node shot.mjs "work-NN/page.html?v=NN&bg=glass&behind=weather&layout=all&tint=red" work-NN all-red
    node shot.mjs "work-NN/page.html?v=NN&bg=clear&behind=weather&hover=on" work-NN clear-hover

Look at every shot (crop / zoom with `--scale 2` where detail matters,
especially the headings and the hover row). Fix what looks wrong: a step
of light where a title begins, a hover that reads as a glow, an ornament
that collides with a title or the hover buttons, text hard to read on
glass over the weather.

## What to report back

A few lines per variant: its number, name, what it changes (border,
background, hover, separator, heading box, ornament), and your own
honest verdict (what works, what does not). Mention the two or three you
think are strongest.
