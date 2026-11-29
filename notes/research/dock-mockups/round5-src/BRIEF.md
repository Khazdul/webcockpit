# Brief: the dock as one unit, round 3

## Context

WebCockpit is a MUD client for MUME in the browser. A dock (panes
docked round the game pane) is becoming one coherent unit with a shared
sparse inside, an edge toward the game and a themed surface. Rounds 1
and 2 (`../round1-docks.html`, `../round2-docks.html`; the standing
decisions and all the owner's feedback are in `../README.md`) narrowed
it to **two themes**: **Ljuskant II** (round 2's 11) and **Flätband**
(round 2's 16). Their sources are in `ref/` (11, 16; also 12 Skiffer and
15 Bokranka, which lend parts). Round 3 offers **small variations inside
those two**, for the owner to pick from. The pictures he marked are in
`owner/`.

## The owner's verdict on round 2 (2026-11-28)

- **Border off also removes the lines that divide the panes inside the
  dock.** (Base.)
- **Ljuskant II is the best.** What chafes: the pool of light behind a
  pane heading starts with a **sharp vertical edge just left of the
  title** (`owner/pool-edge-ljuskant.png`, two marked places: at the
  dock's left end, and at the second lane's heading). It must be soft.
  The same in Flätband (`owner/pool-edge-flatband.png`).
- **Flätband is the only border he finds acceptable**, and better still
  if (`owner/braid-game-side-to-remove.png`, the red is what goes):
  - the innermost line (the rule on the game side) is removed;
  - nothing dark lies behind the braid on the game side: the boundary
    toward the game follows the braid's own contour, so the braid seems
    to float over the game window instead of ending in a straight line.
- **Flätband's surface** is not good. He wants **Bokranka's dark paper**
  (15) instead, a little less pixelly and more restrained: offer a few
  steps in that direction.
- **Flätband's dividers between stacked panes**: like **Skiffer's
  sunken (scored) lines** (12).

## Rules that still hold

- The inside stays sparse: left-aligned headings, no plates, no divider
  between panes side by side (a faint line only when gripped), nothing
  behind headings when the background is clear.
- The edge runs into the screen edge and turns the game's corners as
  one continuous border. Strips come in the pairs `edge: 1` +
  `edgeRow: 0.5` (10 / 10 px) or `edge: 2` + `edgeRow: 1` (20 / 19 px).
- Three backgrounds: `themed` (default, opaque, follows the tint and
  the theme), `glass`, `clear`. Seven tints; Plain must look good.
- Static paint only; no `backdrop-filter` of your own; sizes in
  `--cell-w` / `--cell-h` or em; draw for device scale 1 first.
- Dark page only in this round.
- Do not change pane content; do not restyle the floating lantern pane.
- Write only your own `variants/NN.css` (scoped under `.vNN`),
  `variants/NN.json` and `work-NN/` (keep it; say at the top of a
  generated CSS how to regenerate). Never touch another agent's files.
- `name` 1–3 Swedish words; `lede` one Swedish sentence saying what
  sets this variation apart from its siblings; `ideas` 2–4 short plain
  Swedish bullets.
- Look at your own screenshots at scale 1 in every state (default, all
  docks, three backgrounds over black and weather, three tints, border
  off, grips) before you report, and say which you did not open.

## Markup, tokens and tools

Written by the base's author.

### What changed since round 2

- **Border off also removes the lines between panes**: every heading's
  separator and the split's cap. Titles and the pool of light stay.
- **The pool of light hangs on the title** (new `i.dk-pool` inside
  `.dk-title`), soft on every side; `.dk-head-bg` is empty now. New
  token `--dk-pool-reach`.
- **On `.dk`**: `--dock-x --dock-y --dock-w --dock-h` (its box in the
  scene), `--cut-y` / `--cut-x` (where the game's frame cuts into it),
  `data-screen` (which sides are the screen's).
- **On every strip**: `--len-n` and `--t-n`, its length and thickness in
  px without the unit.
- **Arms carry `data-hot`** when their edge is hot.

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

### Commands (run in `round3-src/`)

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
      "id": "23",                 must equal the file name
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
          .dk [data-dock="right|left|top|bottom"] [data-screen="t r b l"]   one dock's rectangle (edge strips included)
            .dk-surface                            the one background, cut to shape by the base
              i.dk-tex  i.dk-light                 empty: your themed surface
            section.dk-pane [data-pane] [data-place="span|lane|row"] [data-lane="inner|outer"]
              header.dk-head [data-first] [data-under-edge] [data-game-end="l|r"] [data-hot] [data-hover]
                i.dk-head-bg                       the whole heading box: empty (see the traps)
                i.dk-head-line                     the separator: the heading's top line, the resize grip
                span.dk-title > i.dk-pool + i.dk-glyph + span.dk-title-t     the pool of light, a mark, the text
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
              .dk-edge [data-arm] [data-side] [data-toward] [data-meets-a|b="edge|mitre"] [data-hot]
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
  horizontal one), `--len` its length; `--t-n` and `--len-n` are the same
  numbers without the unit, for counting: a whole number of 60 px motifs
  along a strip is `background-size: calc(var(--len) / round(var(--len-n) / 60)) 100%`;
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
stretches and the joints outside the frame.

**On each `.dk`**:

- `--eL --eR --eT --eB`: the px of its edge strip on each side.
- `--dock-x --dock-y --dock-w --dock-h`: its box in the scene. A texture
  placed at `calc(-1 * var(--dock-x)) calc(-1 * var(--dock-y))` is
  anchored to the screen's corner, so it runs on from dock to dock.
- `--cut-y` (side docks in "all docks"): the y, in the dock, of the game
  frame's top corner: above it the edge strip faces the top dock, below
  it the game. `--cut-x` (the bottom dock): the x of the frame's left
  corner: left of it the strip faces the left dock. Not set where there
  is no cut: write `var(--cut-y, 0px)`.
- `data-screen`: the sides that are screen edges, e.g. `"t r b"` for the
  right dock in the default layout, `"t r"` in "all docks"
  (`.dk[data-screen~="b"]`).

### The inside (the base's; tune, do not rebuild)

- **Heading**: one row. The title in Cinzel capitals at the left, over
  the content's first column; hover buttons at the right.
- **The pool of light** behind a title is `i.dk-pool`: an ellipse round
  the title's middle, as high as the row and as wide as the title plus
  `--dk-pool-reach` (one cell) each side, fading to nothing on every
  side. To drop it: `--dk-pool: transparent`. To reshape it: restyle
  `.dk-pool` (its `left` / `right` / `background`), keeping it faded out
  at its own box: a title stands one cell from the pane's edge, so
  anything that still has light one cell left of the title shows a step
  there (the owner marked exactly that in rounds 1 and 2).
- **Separator between stacked panes**: the heading's top line, lit at
  the title and fading along the pane. Hidden on a heading with no pane
  above (`data-first`), and under a horizontal edge while the border is
  on (`data-under-edge`: the bottom dock).
- **Lane split**: nothing but `.dk-split-cap`, which carries the
  separator across the split's cell. Hot: a faint amber line.
- **Clear**: no pool, a dark text shadow on the title, a
  stronger separator over the weather. Nothing else behind a heading:
  keep it so.
- **Hot**: separator and edge line turn amber, 2 px, with a glow.

Tokens to tune it with (on `.dkf`): `--dk-title` (the title's ink),
`--dk-title-glow`, `--dk-sep-lit` and `--dk-sep` (the separator's two
ends), `--dk-pool` (the colour of the light behind a title) and
`--dk-pool-reach`. You may also change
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
- **Border off** hides every `.dk-edge` and `.dk-joint`, sets `--gap` to
  0 (the surface takes the strip's cells; the pane content does not
  move, it is captured at fixed widths), and **hides the lines that
  divide the panes**: every `.dk-head-line` (but a hot one) and
  `.dk-split-cap`. Titles, their pool of light and your surface are what
  is left: do not draw the lines back.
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
- **The base's hot rules are weak.** `.dk-edge[data-hot] > .dk-edge-line`
  and `.dk-head[data-hot] > .dk-head-line` lose to a rule of yours like
  `.vNN .dk-edge > .dk-edge-line { background: … }`. If you restyle a
  line, restate its hot state (`.vNN .dk-edge[data-hot] > .dk-edge-line`),
  for the arms too (they carry `data-hot` with their edge).
- **`.dk-head-bg` is cut by the heading's box**: light painted on it ends
  in a visible step at the pane's side. Leave it empty, or paint only
  what is uniform across the whole row.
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
    ref/                 round 2's variants 11, 12, 15, 16
    owner/               the pictures the owner marked
    work-base/           the base author's verification pictures (crop.mjs makes the zoomed crops)
