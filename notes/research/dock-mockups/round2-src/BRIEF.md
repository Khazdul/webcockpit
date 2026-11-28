# Brief: the dock as one unit, round 2

## Context

WebCockpit is a MUD client for MUME (Middle-earth) in the browser. Panes
sit on a cell grid, floating or in one of four docks round the game
pane. Floating panes wear the lantern frame (ADR 0123) and stay as they
are. The owner wants a dock to feel like a side bar: one coherent unit
that is part of the client, whose content runs out to the screen edges.
Round 1 (`../round1-docks.html`, sources in `../round1-src/`, the six
variants' CSS in `ref/`) tried six looks. Read `../README.md` for the
standing decisions.

## The owner's verdict on round 1 (2026-11-28)

- **01 Ljuskant** (one surface ending in a lit hairline, left-aligned
  Cinzel headings on a fading line): he likes its simplicity. **Its
  headings and inner separators are now the model for every variant.**
- **05 Lyktvägg**: he wants to try its iron border, but only as the
  border toward the game. Not between panes inside the dock, no
  rectangular junction boxes, no hoods.
- **03 Slingerranka, 04 Gravyrlist**: interesting borders with
  character, but (a) they stop short of the screen edge, which makes the
  dock feel like a free floating pane: **an edge must run all the way
  into the screen edge**; (b) neither feels fully designed yet; (c)
  their inner separators and headings are too busy.
- **Headings**: left-aligned, sparse. No plates, labels, hoods or signs.
- **Separators between stacked panes**: discreet.
- **Two panes side by side in a dock (lanes)**: no vertical divider at
  all, or one so faint it is almost not there. Otherwise the dock looks
  messy.
- **Per-pane accent**: unnecessary. Removed.
- **Clear background**: nothing at all behind the pane headings (01 put
  a dark band there; he found it ugly). Fully transparent.
- **Three backgrounds, not two**: *transparent*, *glass*, and a new
  **themed opaque background, which is the default**: a non-transparent
  surface that belongs to the theme, for instance a texture or a colour
  gradation that suits it.
- He wants more new variants and new paths to react to.

## What a variant is now

The inside of the dock is settled in principle and lives in the base:
sparse left-aligned headings, a discreet line between stacked panes,
(almost) nothing between lanes. A variant keeps that calm inside and
designs two things:

1. **The edge toward the game** (and toward the input row), including
   how it runs into the screen edge and how it turns or continues where
   docks meet. One continuous border, no boxes at the junctions. This is
   where the theme's character sits.
2. **The themed surface**: the opaque default background of the whole
   dock (texture, gradation, light), which must carry the same theme as
   the edge, follow the dock's tint, and stay quiet enough that pane
   content (13–17 px mono text, bars, portraits, the map) reads without
   effort. Then the same theme over glass, and with no surface at all.

A variant may tune the inside lightly so it belongs to its theme (the
heading's typeface among the bundled ones, the tone and stroke of the
separator line, a tiny mark before a title), but must not add
structure: no boxes, bands, plates or ornaments per pane.

The bar is "fully designed": it should look like the work of one hand
with a reason for every line, at device scale 1 as well as 2. Round 1's
engraved edges only showed their drawing at scale 2; at scale 1 they
were thin and fussy. Draw for scale 1 first: fewer, larger, surer forms.

## Geometry budget

The cell is 10 × 19 px at the default font (see the last section).

- **Screen edges:** no border; the surface runs to the edge. **The edge
  toward the game runs into the screen edge without an end piece that
  stops short of it** (it may be cropped by the screen, or meet it with
  a foot that touches it).
- **Edge toward the game:** at most 2 cells wide; toward the input row
  and for the top and bottom docks at most 1 row. Declare `edge` (1|2)
  and `edgeRow` (0.5|1). Corners are mitred, so pair them: `edge: 2`
  with `edgeRow: 1` (20 / 19 px) or `edge: 1` with `edgeRow: 0.5`
  (10 / 10 px); a mixed pair shows a step at the corners.
- **Heading:** 1 row. **Lane split:** 1 cell, visually empty or nearly.
- Ornaments work for any dock length and at font sizes 6–32: a
  repeating motif that the screen edge may crop anywhere. Size in
  `--cell-w` / `--cell-h` or em.
- Static paint only: gradients, shadows, masks, inline SVG data URIs.
  No animation, no `backdrop-filter` of your own.

## States you must handle

- **Background**: `themed` (default, opaque), `glass`, `clear`.
  Clear: no fill anywhere, nothing behind headings; titles and lines
  must still read over black and over the weather sky by their own
  means (a text shadow at most).
- **Tint**: the seven tints, set on the whole dock. Edge and themed
  surface follow it; Plain must look good. Test Plain, a warm, a cool.
- **Border off**: the edge is gone; the themed surface, headings and
  separators still make the dock one unit.
- **Behind**: black page, or the weather sky.
- **Layout**: default (right dock) and "all docks". In "all docks" the
  edge must read as one frame round the game.
- **Grips**: one heading, the lane split and the game edge carry
  `data-hot`: show the resize affordance (the lane split may show
  itself only then).

## Hard rules

- Do not change pane content or function. Every title stays readable.
- Do not restyle the floating lantern pane; the dock is its relative.
- Dark page only in this round, but nothing that cannot have a light
  counterpart.
- Write only your own files: `variants/NN.css` (every selector scoped
  under `.vNN`), `variants/NN.json`, and a `work-NN/` folder for builds,
  screenshots and any generator (keep it; if the CSS is generated, say
  so at the top of the CSS and in your report). Never touch another
  agent's files.
- `name` is 1–3 Swedish words, `lede` 1–2 Swedish sentences, `ideas`
  3–5 short plain Swedish bullets (edge, themed surface, how it handles
  glass / clear / border off).
- Look at your own screenshots in every state before you report, at
  scale 1 first, and fix what looks broken, thin or cheap. Report
  honestly what is still weak.

## Markup, tokens and tools

Written by the base's author.

### What changed since round 1

- **Three backgrounds**: `data-bg="themed|glass|clear"` on the scene
  (query `bg=`), `themed` the default and opaque. `data-clear="on|off"`
  is still set. New token `--dk-base`.
- **The inside is the base's** (01 Ljuskant's headings and separators).
  A variant tunes it through tokens (`--dk-title`, `--dk-sep`, …).
  Gone: the ornament hooks `dk-orn-a…d`, the `head` and `split` json
  fields (a heading is 1 row, the split 1 cell), the accent (control,
  query, `--accent*`, `data-accent`).
- **The lane split draws nothing** at rest; a faint line when hot.
- **Edges**: no end pieces (`i.dk-end` is gone); `data-meets-a` /
  `data-meets-b` sit on `.dk-edge` itself. The base draws nothing on a
  stretch between two docks.
- **Joints are mitred arms**, not boxes: your edge rules draw the corners
  by themselves.
- **`--gap` moves to `.dkf`**, lands on whole px, and is exposed as px
  (`--gv`, `--gh`, and `--g` on every strip). The surface is cut to shape
  by the base: it always lies under dock-to-dock stretches and joints.
- **Border off** sets the gap to 0: the surface takes the strip.
- A horizontal edge of half a row is exactly 10 px everywhere (`--eT`,
  `--eB`, `--t` agree).
- New attributes: `data-game-end`, `data-under-edge` on headings,
  `data-lane` on lane panes.

### What you get

`base.html` is the whole client screen as one scene, 1600 × 900 px:
160 × 47 cells of **10 × 19 px** (the app's default, Hack 17). Everything
inside the panes is the **real app's DOM and CSS**, captured from a dev
build in a populated state (`capture/`): Character, Group, Spells (the
timers pane), Comm, the map as a picture, the game text, the input row
with the menu bar, and the bundled script panes Almanac, Mercenaries,
Port keys, Map search, plus Statistics. The floating "Kills" pane is the
app's own lantern frame. "Idag" in the picker is four real screenshots
(layout × behind).

You write `variants/NN.css` and `variants/NN.json`. Nothing else.

### Commands (run in `round2-src/`)

    node build.mjs work-NN/page.html NN        # one standalone page with only your variant
    node shot.mjs "work-NN/page.html?v=NN" work-NN default
    node shot.mjs "work-NN/page.html?v=NN&layout=all&tint=red&grips=on" work-NN all-red-grips
    node shot.mjs "work-NN/page.html?v=NN" work-NN default@2 --scale 2     # device scale 2
    node shot.mjs "work-NN/page.html?v=NN" work-NN page --page             # with the controls

`shot.mjs` shoots the scene alone (1600 × 900). Query keys; the first
value is the default (for `v`: the first variant built into the page):

| key | values |
| --- | --- |
| `v` | `NN`, `idag` (today, screenshots), `base` (the base without a variant) |
| `bg` | `themed`, `glass`, `clear` |
| `tint` | `black` (Plain), `red`, `green`, `blue`, `grey`, `orange`, `purple` |
| `border` | `on`, `off` |
| `behind` | `black`, `weather` |
| `layout` | `default`, `all` |
| `grips` | `off`, `on` |

`dev` adds "Grund" (the bare base) to the picker. Open the built page in
a browser to click through the states; hovering a pane shows its buttons.

### The json

    {
      "id": "13",                 must equal the file name
      "name": "…", "lede": "…", "ideas": ["…"],     Swedish, as the hard rules say
      "edge": 2,                  cells of the edge toward the game: 1 or 2
      "edgeRow": 1                rows of a horizontal edge (toward the input row, top and
                                  bottom docks): 1 or 0.5
    }

The base lays the screen out from these numbers. A dock is as wide as
today's dock with its gap when `edge` is 2; with 1 the game gets the cell.
Pane content keeps today's columns with half a cell of padding each side.
The map (and the Almanac, and the game) take what is left.

**Pick `edge: 2` with `edgeRow: 1` (20 and 19 px) or `edge: 1` with
`edgeRow: 0.5` (10 and 10 px)** if anything in your edge sits at a
distance from the game: the corners are mitres, and a profile only meets
itself round a corner when both strips are (nearly) as thick.

### The two layouts (ADR 0101/0102, the app's real rule)

    default: the game is wide enough to type in,        all docks: it is not, so the input row
    so the right dock runs to the screen bottom         runs under the right dock to the screen
    and the input row ends at its edge.                 edge, and the bottom dock spans the screen.

    +-------------------------+E+---------+             +------+D+--------------+D+---------+
    |                         |E| Charact.|             | Alma-|D|  Port keys   |D| Charact.|
    |          game           |E| Map     |             | nac  |J|EEEEEEEEEEEEEE|J| Map     |
    |                         |E| Sp.|S|Gr|             |      |E|     game     |E| Sp.|S|Gr|
    |                         |E| Comm    |             | Merc.|E|              |E| Comm    |
    | > input            menu |i|         |             |      |E|              |J|EEEEEEEEE|
    +-------------------------+-+---------+             |      |E| > input             menu |
                                                        |DDDDDD|J|EEEEEEEEEEEEEEEEEEEEEEEEEE|
    E edge toward the game or the input row             | Statistics            |S| Map sea.|
    D edge strip between two docks   J joint   S split  +-----------------------+-+---------+

Every E stretch starts or ends at a screen edge or a joint; nothing in
the base stops short of the screen.

### Markup

    #scene.scene.vNN  [data-bg data-clear data-tint data-border data-behind data-layout data-grips]
      .wc-app > .wc-cockpit [data-weather]         the app's own; do not style
        .sky                                       the weather behind everything
        .wc-game, .wc-input-slot                   the app's own
        .dkf [data-clear]                          THE DOCK FRAME: all docks, the tint tokens, --gap
          .dk [data-dock="right|left|top|bottom"]  one dock's rectangle (edge strips included)
            .dk-surface                            the one background, cut to shape by the base
              i.dk-tex  i.dk-light                 empty: your themed surface
            section.dk-pane [data-pane] [data-place="span|lane|row"] [data-lane="inner|outer"]
              header.dk-head [data-first] [data-under-edge] [data-game-end="l|r"] [data-hot] [data-hover]
                i.dk-head-bg                       the light behind the title (none when clear)
                i.dk-head-line                     the separator: the heading's top line, the resize grip
                span.dk-title > i.dk-glyph + span.dk-title-t
                i.dk-rule                          empty spacer
                span.dk-btns > span.dk-btn [data-btn="gear|color|border|glass|close"]
              .dk-body.wc-pane                     the real pane content: leave it alone
            .dk-split [data-kind="lane|pane"] [data-under-edge] [data-hot]
              i.dk-split-cap                       carries the headings' line across the split
              i.dk-split-line  i.dk-split-orn      the line shows only when hot
            .dk-edge [data-side="l|r|t|b"] [data-axis="v|h"] [data-toward="game|input|dock"]
                     [data-meets-a="screen|joint"] [data-meets-b="screen|joint"] [data-hot]
              i.dk-edge-bg  i.dk-edge-line  i.dk-edge-orn
            i.dk-over                              empty, over everything in the dock
          .dk-joint [data-corner="tl|tr|bl|br|in"] [data-kind="tee|elbow|input"]
            .dk-arm [data-arm="n|s|e|w"]           one per strip that turns here, cut along the diagonal
              .dk-edge [data-arm] [data-side] [data-toward] [data-meets-a|b="edge|mitre"]
                i.dk-edge-bg  i.dk-edge-line  i.dk-edge-orn
            i                                      empty, over the whole joint box
        .wc-pane[data-floating]                    the floating lantern pane: do not style

Every `i` is empty and yours. Pseudo-elements of `.dk`, `.dk-pane`,
`.dk-edge`, `.dk-split` and `.dk-joint` are free too.

**Edges lie down.** Write the edge as a horizontal bar: x runs along the
strip, y across it, and **the game (or the input row) is at the bottom**.
The base turns each strip into place, so one rule draws all four sides,
and the left dock's edge is the mirror image of the right dock's. On each
strip:

- `--t` its thickness in px (10 or 20 toward the game, 19 or 10 for a
  horizontal one), `--len` its length;
- `--off` how far along the whole edge it starts: use it as a negative
  `background-position-x` so a repeating motif stays in step from segment
  to segment and through the joints;
- `--g` the px of gap at its bottom: the surface covers the strip from
  the top down to `bottom: var(--g)`. `bottom: var(--g)` puts a line on
  the surface's rim.

Shadows and gradients turn with the strip; use `[data-side]` when light
must come from one screen direction.

**An edge runs into the screen.** A stretch with `data-meets-a="screen"`
starts at the screen edge (x = 0), `data-meets-b="screen"` ends there
(x = `--len`). Let the motif be cropped there, or draw a foot that touches
it; never an end piece that stops short.

**Joints draw themselves.** Where the frame turns a corner (`tl`, `tr`:
the top dock's edge meets a side dock's; `bl`: the left dock's edge lands
on the bottom dock's; `br`: the right dock's edge turns along the input
row), the joint holds one **arm** per strip: a piece of `.dk-edge` with
the same three children, lying down the same way, over the whole joint
box and cut along the box's diagonal. Whatever your `.dk-edge-*` rules
draw runs on into the corner and meets its neighbour in a mitre, with no
rule of yours. To treat the arms differently, select
`.dk-edge[data-arm]`; for something on the corner itself, use the joint's
empty `i`. `in` (default layout, where the input row meets the right
dock's edge) has no arms: the strip runs through.

**Between two docks** (`data-toward="dock"`: left dock ↔ top dock, left
dock ↔ bottom dock) the base draws nothing and the surface runs on, so
the docks are one. If you draw a seam there, it stops at the joint box;
`--joint` on such a strip is the box's length along it, should the seam
run on to the frame (`right: calc(-1 * var(--joint))`).

**The surface and the gap.** `--gap` (0…1, set it on `.vNN .dkf`) is the
share of the edge strip the surface leaves free toward the game and the
input row; there the page or the sky shows. In px, rounded down:
`--gv` beside a vertical strip, `--gh` beside a horizontal one. The base
cuts the surface to that outline (a `clip-path` on `.dk-surface`): it
keeps the corners of the frame square and always covers dock-to-dock
stretches and the joints outside the frame. On `.dk`: `--eL --eR --eT
--eB`, the px of its edge strip on each side.

### The inside (the base's; tune, do not rebuild)

- **Heading**: one row. The title in Cinzel capitals at the left, over
  the content's first column; a pool of lamp light behind it
  (`.dk-head-bg`); hover buttons at the right.
- **Separator between stacked panes**: the heading's top line, lit at
  the title and fading along the pane. Hidden on a heading with no pane
  above (`data-first`), and under a horizontal edge while the border is
  on (`data-under-edge`: the bottom dock).
- **Lane split**: nothing but `.dk-split-cap`, which carries the
  separator across the split's cell. Hot: a faint amber line.
- **Clear**: no `.dk-head-bg`, a dark text shadow on the title, a
  stronger separator over the weather. Nothing else behind a heading:
  keep it so.
- **Hot**: separator and edge line turn amber, 2 px, with a glow.

Tokens to tune it with (on `.dkf`): `--dk-title` (the title's ink),
`--dk-title-glow`, `--dk-sep-lit` and `--dk-sep` (the separator's two
ends), `--dk-pool` (the light behind a title). You may also change
`.dk-title-t`'s face (bundled ones only), size and tracking, and give
`.dk-glyph` a tiny mark. `data-game-end` says which end of a side dock's
heading meets the edge toward the game (`l` in the right dock, `r` in the
left), `data-lane="inner"` which lane is beside the game.

### Tokens

On `.dkf`, inherited by everything in a dock:

- The app's pane tokens, set per tint as `theme/apply.ts` sets them:
  `--pane-bg` (the tint's fill; when clear: the page colour),
  `--pane-fill` (the tint's fill, also when clear), `--pane-border`,
  and the shade ramp `--pane-shade-vtext`, `-label`, `-glow`, `-mid`,
  `-dim`, `-track`, `-pane-bg`, light to dark.
- As layout.css derives them for the lantern: `--lamp` (candle light in
  the tint's hue; Plain and Grey: plain candle), `--iron`, `--iron-hi`,
  `--iron-lo`, `--frost2`, `--frost-edge`, `--vignette`.
- **`--dk-base`**: the tint's opaque fill (= `--pane-fill`; Plain: the
  page's black). The pane content's colours are made for this colour, so
  a themed surface should stay near it in lightness.
- **`--dk-fill`**: what `.dk-surface` is painted with now. Themed:
  `--dk-base`. Glass: `--dk-base` over the black page (as in the app,
  where glass is opaque without weather), 55 % of it over a 2.5 px blur
  when the weather is behind. Clear: `transparent`.
- `--dk-ink` (= vtext), `--dk-ink-dim` (= label), `--dk-ink-faint`
  (= mid), `--dk-line` (the neutral edge line), `--dk-hot` (amber).
- Geometry: `--cell-w` (10px), `--cell-h` (19px), `--font-size`, `--edge`
  and `--edge-row` (px, from your json), `--gv`, `--gh`.
- The app's root tokens (`--term-bg`, `--term-fg`, `--ansi-0…15`,
  `--c-accent`, `--sf-*`).
- Faces (inlined): `Hack` 400/700 (the cell font), `Cinzel` 700,
  `Cormorant Garamond` (roman and italic), `Cormorant SC`. Nothing else
  may be loaded; inline SVG as data URIs.

State selectors: `.vNN[data-bg="themed"]`, `[data-bg="glass"]`,
`[data-bg="clear"]`, `.vNN[data-border="off"]`,
`.vNN[data-behind="weather"]`, `.vNN[data-tint="black"]`,
`.vNN[data-layout="all"]`, and `[data-hot]` / `[data-hover]` on the
elements themselves (grips on: the Map heading, the lane split and the
right dock's game edge are hot; Comm's heading shows its buttons).
`variants/00.css` is a template with one visible rule per hook: read it
first, it is short.

### What the base already does

- Without a variant: `--dk-base` as a flat surface, the inside above,
  one 1 px line toward the game and the input row (gap 0).
- **Themed** is opaque whatever is behind; you paint it on `.dk-tex` and
  `.dk-light`. In **glass** and **clear** your texture and light are
  still painted unless you turn them down: decide per state what is
  left (`.vNN[data-bg="glass"] .dk-tex { … }`).
- **Border off** hides every `.dk-edge` and `.dk-joint` and sets
  `--gap` to 0: the surface takes the strip's cells (the pane content
  does not move: it is captured at fixed widths).
- **Clear** also puts `data-clear` on each body, so the app's own cards
  put their backing in.
- The hover buttons are the app's icons; restyle `.dk-btn` (colour),
  not the icons.

### Traps

- **Do not put `filter`, `opacity`, `mask`, `clip-path`, `mix-blend-mode`,
  `will-change` or `transform` on `.dkf` or `.dk`**: the element becomes a
  backdrop root and the glass stops blurring the sky. Do not set
  `background`, `backdrop-filter` or `clip-path` on `.dk-surface` (the
  base's): paint on `.dk-tex`, `.dk-light`, `.dk-over`.
- `.dk-over` is not cut to the surface's outline: it covers the gap too.
- The arms are clipped along a diagonal: a motif is cropped there, and a
  line at `bottom: var(--g)` ends in a point. With strips of different
  thickness (edge 2 with edgeRow 0.5, edge 1 with edgeRow 1) profiles do
  not meet; see "The json".
- An arm's `.dk-edge` matches your `.dk-edge` rules, including
  `[data-toward]`; it has `data-meets-a|b="edge|mitre"`, never `screen`.
- `.dk-head` is a flex row: a pseudo-element of it becomes a flex item
  unless you position it absolutely. `.dk-glyph` has no size until you
  give it one.
- `.dk-body` is the app's `.wc-pane` (`overflow: hidden; contain: strict`):
  nothing you draw can hang out of it, and it must keep its box. It
  carries `data-framed` so that the content lays out as inside a frame.
  The map's body is the whole pane width; the others have half a cell of
  padding at the dock's outer sides.
- Lines must land on whole px: strips are 10, 19 or 20 px thick; halve
  with `round(down, calc(var(--t) / 2), 1px)`.
- The scene has 7 px under its last row (900 = 47 × 19 + 7), as the app
  has; the right dock (default layout) and the bottom dock run through
  them.
- The cell size is fixed in this mock (the content is captured at
  10 × 19). Size in `var(--cell-w)`, `var(--cell-h)` or `em` whatever
  should follow the font.
- The sky is the app's own: the weather is masked away under the game
  text, so it is dark at the left and at the bottom and brightest behind
  Character and the map. Test glass and clear over weather in the
  default layout.
- Themed Plain is black on a black page: only your own paint shows the
  dock.
- "Idag" only follows Layout and Bakom.
- `shot.mjs` parks the mouse over the game; in a browser the pane under
  the pointer shows its buttons.
- Scope every selector under `.vNN`. Do not touch `wc-*` classes, `.sky`
  or the floating pane.

### Files

    base.html            the page: structure CSS, geometry, markup, controls
    build.mjs  shot.mjs  the tools
    capture/             capture.mjs (how the app was captured; needs a dev server, do not run it),
                         capture.json, app.css, img/*.webp
    variants/00.*        the template (not a proposal)
    ref/                 round 1's six variants (old hooks: for ideas, not to copy)
    work-base/           the base author's verification pictures
