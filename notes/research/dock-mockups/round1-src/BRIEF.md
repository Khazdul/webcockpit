# Brief: the dock as one unit, round 1

## Context

WebCockpit is a MUD client for MUME (Middle-earth) in the browser. Panes
(Character, Map, Group, Timers, Comm, …) sit on a cell grid, either
floating or in one of four docks round the game pane. Today every pane,
docked or not, wears its own lantern frame (ADR 0123 "Lykta": a thin iron
band, riveted corner brackets, a centred hood with the title, lit from
within). A dock therefore looks like floating panes that happen to stand
side by side.

**The owner wants (2026-11-28, Swedish, paraphrased):** a dock should feel
like a side bar: one coherent unit that is part of the client. The docked
panes share one outer border, perhaps ornamented. That border does not run
along the screen edges: the dock's content should feel as if it runs all
the way out to the screen edge. A docked pane keeps its content and its
own heading but has no border, background or colour of its own; the
heading may look different to melt into the dock. Between panes there is
a discreet separation that shows where the boundary is and where to drag
to resize or move. Floating panes stay exactly as today. The whole dock
must hang together visually and look good.

Decisions so far:

1. All docks share one look and one set of settings (theme, colour,
   border on/off, background glass/clear). Think **one frame round the
   game pane that the docks share**, not four separate dock borders.
2. The gap between dock and game: the designer chooses what looks best.
3. A dock can be tinted glass or fully clear, like a pane today, and the
   weather shows through it the same way.
4. There will be **three selectable dock themes**, one of them the
   default. They may differ a lot and need not be TUI-like. Inspiration:
   the Character pane, the bundled portraits (a tinted engraving: flat
   tinted fill, a wobbling ink outline, hatching for shadow, paper grain;
   `notes/research/portraits/style.md`, `public/portraits/`) and the
   balloons (`src/weather/balloons/`, `notes/research/balloons/`). One of
   the three should be sparse, with little or no ornament.
5. The new look applies to every user at the update.
6. Whether a docked pane keeps a small accent of its own colour is open:
   try both.

Round 1 is a direction pass: six variants, two in each of three
directions, so the owner can react. Dark page only (Paper comes in round
2 for what survives), but do nothing that cannot have a light counterpart.

## Directions

- **A, sparse (01, 02).** One unbroken surface. Little or no ornament:
  hairlines, spacing, typography, light. The quiet default candidate.
- **B, engraved (03, 04).** The portrait's engraving language moved to
  the dock: ink line, hatching, paper grain, growing things (leaves,
  vines, roots, knotwork). The border as a drawn thing.
- **C, crafted (05, 06).** The dock as a made object with material and
  depth: kin to the lantern frame (iron, rivets, lamp light), or carved
  wood, a tome's binding, a map cartouche, the balloons' playfulness.

The two variants of a direction must differ clearly from each other
(for instance in how much ornament, where the ornament sits, how the
headings are made, or whether the gap to the game is kept).

## Where the look lives

A right dock has the screen edge at its top and right, so the "shared
border" is really:

- **the edge toward the game** (and toward the input row under a right
  dock), and its two ends where it meets the screen edge;
- **the headings**, one per pane, which also are the separators between
  stacked panes and the grips for moving a pane (drag the heading) and
  resizing (drag its top line);
- **the split** between two lanes that stand side by side in a dock;
- **the surface**: the dock's one background (tint, glass, clear) and
  any texture or light on it;
- **the junctions** where docks meet each other (see the "all docks"
  layout): top dock between the side docks, right dock ending above the
  input row, bottom dock across the full width. They must read as one
  frame round the game.

## Geometry budget (so that it can be built on the cell grid)

The cell is 10 × 19 px at the default font (see the last section). Today each pane spends its outer ring of
cells on its frame, and one gap column or row lies between dock and game.

- **Screen edges:** no border. The surface runs to the edge; content may
  keep up to half a cell of padding.
- **Edge toward the game:** at most 2 cells wide (the gap column plus the
  ring cell the pane no longer needs). Toward the input row and for the
  top and bottom docks: at most 1 row high. Declare it in the json
  (`edge`: 1 or 2 cells).
- **Heading:** 1 row is the target; up to 2 rows if the result earns it
  (today two stacked panes spend 2 rows on their rings). Declare `head`:
  1, 1.5 or 2.
- **Lane split:** 1 cell wide (2 at most). Declare `split`: 1 or 2.
- Ornaments must work for any dock length and width and at font sizes
  6–32: build them from a repeating motif plus end and corner pieces, not
  from one fixed picture. Narrowest dock: about 20 cells.
- Static paint only: gradients, shadows, masks, inline SVG as data URIs.
  No animation, no `backdrop-filter` of your own (the dock's one glass is
  the base's).

## States you must handle (the page's controls set them)

- **Tint**: the seven pane tints, now set on the whole dock. Material,
  ornament and headings follow the tint tokens; Plain must look good.
  Test Plain, one warm and one cool.
- **Border off**: no edge ornament, no end pieces. The headings and the
  split stay but may go quieter; the dock must still read as one unit.
- **Clear**: no fill; the game page or the weather sky shows through.
  Content and headings stay readable over black and over the sky.
- **Behind**: black page, or the weather sky.
- **Accent on/off**: with accent on, each docked pane carries
  `--accent` (the colour it would have as a floating pane). Use it
  sparingly (a heading glyph, a short rule) or ignore it; say which in
  the json.
- **Layout**: the default (right dock: Character, Map, two lanes with
  Group and Timers, Comm) and "all docks" (left, top and bottom docks
  added). Both must work.
- **Grips**: one heading, the lane split and the game edge are marked
  `data-hot` when the "grips" control is on: show the resize affordance.
  One heading shows its hover buttons.

## Hard rules

- Do not change content or function. The pane bodies are the real
  panes' content; leave them alone apart from what the dock's tokens
  give them. Every title stays readable.
- The floating pane in the scene is today's lantern frame: do not
  restyle it. Your dock must look like its relative.
- Write only your own files: `variants/NN.css` (every selector scoped
  under `.vNN`) and `variants/NN.json`. Work in `work-NN/` and remove it
  when done. Never delete a file you did not create.
- `name` is 1–3 Swedish words, `lede` 1–2 Swedish sentences, `ideas` 4–6
  short plain Swedish bullets (edge, headings, split, how it handles
  tint / border off / clear, and what it does with the accent).
- Look at your own screenshots in every state before you report, and
  fix what looks broken or cheap. Report honestly what is still weak.

## Markup, tokens and tools

Written by the base's author below this line.

### What you get

`base.html` is the whole client screen as one scene, 1600 × 900 px:
160 × 47 cells of **10 × 19 px** (the app's default, Hack 17; the brief's
"9 × 17" is the smaller built-in default). Everything inside the panes is
the **real app's DOM and CSS**, captured from a dev build in a populated
state (`capture/`): Character, Group, Spells (the timers pane), Comm, the
map as a picture, the game text, the input row with the menu bar, and the
bundled script panes Almanac, Mercenaries, Port keys, Map search, plus
Statistics. The floating "Kills" pane is the app's own lantern frame.
"Idag" in the picker is four real screenshots (layout × behind).

You write `variants/NN.css` and `variants/NN.json`. Nothing else.

### Commands (run in `round1-src/`)

    node build.mjs work-NN/page.html NN        # one standalone page with only your variant
    node shot.mjs "work-NN/page.html?v=NN" work-NN default
    node shot.mjs "work-NN/page.html?v=NN&layout=all&tint=red&grips=on" work-NN all-red-grips
    node shot.mjs "work-NN/page.html?v=NN" work-NN default@2 --scale 2     # device scale 2
    node shot.mjs "work-NN/page.html?v=NN" work-NN page --page             # with the controls

`shot.mjs` shoots the scene alone (1600 × 900). Query keys; the first
value is the default (for `v`: the first variant built into the page):

| key | values |
| --- | --- |
| `v` | `NN`, `idag` (today, screenshots), `base` (the structure without a variant) |
| `tint` | `black` (Plain), `red`, `green`, `blue`, `grey`, `orange`, `purple` |
| `border` | `on`, `off` |
| `clear` | `off` (glass), `on` |
| `behind` | `black`, `weather` |
| `accent` | `off`, `on` |
| `layout` | `default`, `all` |
| `grips` | `off`, `on` |

`dev` adds "Grund" (the bare structure) to the picker. Open the built page
in a browser to click through the states; hovering a pane shows its
buttons.

### The json

    {
      "id": "03",                 must equal the file name
      "name": "…", "lede": "…", "ideas": ["…"],     Swedish, as the hard rules say
      "edge": 2,                  cells of the edge toward the game: 1 or 2
      "head": 1,                  rows of a heading: 1, 1.5 or 2
      "split": 1,                 cells of the lane split: 1 or 2
      "edgeRow": 1,               optional: rows of a horizontal edge (toward the input row,
                                  top and bottom docks): 1 or 0.5
      "accent": "…"               a few Swedish words: what the accent colours, or "används inte"
    }

The base lays the screen out from these numbers. A dock is as wide as
today's dock with its gap when `edge` is 2; with 1 the game gets the cell.
Pane content keeps today's columns with half a cell of padding each side.
Bodies have whole rows; the map (and the Almanac, and the game) take what
your headings leave: the map is 16 rows in the default layout and 11 in
"all docks" with `head: 1`, and 12 and 6 with `head: 2`.

### The two layouts (ADR 0101/0102, the app's real rule)

    default: the game is wide enough to type in,        all docks: it is not, so the input row
    so the right dock runs to the screen bottom         runs under the right dock to the screen
    and the input row ends at its edge.                 edge, and the bottom dock spans the screen.

    +-------------------------+E+---------+             +------+E+--------------+E+---------+
    |                         |E| Charact.|             | Alma-|E|  Port keys   |E| Charact.|
    |          game           |E| Map     |             | nac  |J|EEEEEEEEEEEEEE|J| Map     |
    |                         |E| Sp.|S|Gr|             |      |E|     game     |E| Sp.|S|Gr|
    |                         |E| Comm    |             | Merc.|E|              |E| Comm    |
    | > input            menu |J|         |             |      |E|              |J|EEEEEEEEE|
    +-------------------------+-+---------+             |      |E| > input             menu |
                                                        |EEEEEE|J|EEEEEEEEEEEEEEEEEEEEEEEEEE|
    E edge strip   J joint   S split                    | Statistics            |S| Map sea.|
                                                        +-----------------------+-+---------+

### Markup

    #scene.scene.vNN  [data-tint data-border data-clear data-behind data-accent data-layout data-grips]
      .wc-app > .wc-cockpit [data-weather]         the app's own; do not style
        .sky                                       the weather behind everything
        .wc-game, .wc-input-slot                   the app's own
        .dkf [data-clear]                          THE DOCK FRAME: all docks, the tint tokens
          .dk [data-dock="right|left|top|bottom"]  one dock's rectangle (edge strips included)
            .dk-surface                            the one background (fill, glass or nothing)
              i.dk-tex  i.dk-light                 empty: your texture and light
            section.dk-pane [data-pane data-place="span|lane|row"]   --accent, --accent-deep, --accent-border
              header.dk-head [data-first] [data-hot] [data-hover]    flex row, --head high
                i.dk-head-bg                       the whole heading box
                i.dk-head-line                     its top line: the resize grip (hidden on [data-first])
                i.dk-orn.dk-orn-c                  absolute, at the heading's left end
                i.dk-orn.dk-orn-a                  in the row, before the title
                span.dk-title > i.dk-glyph + span.dk-title-t     the title text
                i.dk-orn.dk-orn-b                  in the row, after the title
                i.dk-rule                          takes the rest of the row
                span.dk-btns > span.dk-btn [data-btn="gear|color|border|glass|close"]
                i.dk-orn.dk-orn-d                  absolute, at the heading's right end
              .dk-body.wc-pane                     the real pane content: leave it alone
            .dk-split [data-kind="lane|pane"] [data-hot]      between two lanes / two panes side by side
              i.dk-split-line  i.dk-split-orn  i.dk-end.dk-end-a  i.dk-end.dk-end-b
            .dk-edge [data-side="l|r|t|b"] [data-axis="v|h"] [data-toward="game|input|dock"] [data-hot]
              i.dk-edge-bg  i.dk-edge-line  i.dk-edge-orn
              i.dk-end.dk-end-a [data-meets="screen|joint"]   the start
              i.dk-end.dk-end-b [data-meets="screen|joint"]   the end
            i.dk-over                              empty, over everything in the dock
          .dk-joint [data-corner="tl|tr|bl|br|in"] [data-kind="tee|elbow|input"] [data-arms="n s e"]
            i  i                                   two empty children
        .wc-pane[data-floating]                    the floating lantern pane: do not style

Every `i` is empty and yours. Pseudo-elements of `.dk`, `.dk-pane`,
`.dk-head`, `.dk-edge`, `.dk-split` and `.dk-joint` are free too.

**Edges and splits lie down.** Write them as a horizontal bar: x runs
along the strip, y across it, and **the game (or the input row) is at the
bottom**. The base turns each strip into place with a transform, so one
rule draws all four sides, and the left dock's edge is the mirror image
of the right dock's. On each strip: `--t` thickness in px (10 or 20 for
the edge toward the game, 19 or 10 for a horizontal one, 10 or 20 for a
split), `--len` its length, `--off` how far along the whole edge the
segment starts (use it as a negative `background-position-x` so a
repeating motif stays in step across joints). A split runs through the
heading row and the bodies; `left: var(--head)` starts it under the
headings. Shadows and gradients turn with the strip; use `[data-side]`
when light must come from one screen direction.

**Edges come in segments**, cut at the joints: `data-toward="game"` and
`"input"` are the frame round the game; `data-toward="dock"` is the stretch
between two docks (left dock ↔ top dock, left dock ↔ bottom dock), which
you may draw quieter or hide to let the docks melt together. End pieces
say what they meet: `screen` (a true end at the screen edge) or `joint`.

**Joints** are boxes in screen directions, one edge-width wide and one
edge-row high, where strips meet: `tl`, `tr` (the top dock's edge meets
the side docks' edges: tee), `bl` (the left dock's edge lands on the
bottom dock's edge: tee), `br` (the right dock's edge turns along the
input row: elbow; the strips stop at this box, so draw the corner or
leave a hole), and `in` in the default layout (where the input row meets
the right dock's edge: nothing ends there, the strip runs through).
`data-arms` lists the directions that continue (`n s e`). The base draws
1 px lines that join the neutral edge lines; set `border: 0` to replace
them.

**The surface** runs under the edge strips by default. `--gap: 1` on
`.dk` stops it where the panes start (the edge strip then shows the page
or the sky); values between work.

### Tokens

On `.dkf`, inherited by everything in a dock (set per tint, glass or
clear, exactly as `theme/apply.ts` sets them on a pane today):

- `--pane-bg` the tint's fill (clear: the page colour), `--pane-fill`
  the tint's fill also when clear, `--pane-border` the tint's frame colour.
- `--pane-shade-vtext`, `-label`, `-glow`, `-mid`, `-dim`, `-track`,
  `-pane-bg`: the content's shade ramp, light to dark.
- As layout.css derives them for the lantern: `--lamp` (candle light in
  the tint's hue; Plain and Grey: plain candle), `--iron`, `--iron-hi`,
  `--iron-lo`, `--frost2`, `--frost-edge`, `--vignette`.
- The dock's shorthands: `--dk-ink` (= vtext), `--dk-ink-dim` (= label),
  `--dk-ink-faint` (= mid), `--dk-line` (a neutral separator, the border
  colour lifted), `--dk-hot` (the app's amber, for grips), `--dk-fill`
  (what the surface is painted with now: opaque fill, the 55 % glass over
  the weather, or `transparent` when clear).
- Geometry: `--cell-w` (10px), `--cell-h` (19px), `--font-size`, `--head`,
  `--edge`, `--split`, `--edge-row` (px, from your json); on `.dk`:
  `--eL --eR --eT --eB`, the px of its edge strip on each side.
- On `.dk-pane`: `--accent` (the pane's own tint at label lightness),
  `--accent-deep` (mid) and `--accent-border`. With the accent off they
  fall back to the dock's `--dk-ink-dim`, `--dk-ink-faint` and
  `--pane-border`, so `var(--accent)` always works; use
  `.vNN[data-accent="on"] …` for what should only show with the accent on.
- The app's root tokens are there too (`--term-bg`, `--term-fg`,
  `--ansi-0…15`, `--c-accent`, `--sf-*`).
- Faces (inlined): `Hack` 400/700 (the cell font), `Cinzel` 700 (the
  lantern's title face), `Cormorant Garamond` (roman and italic),
  `Cormorant SC`. Nothing else may be loaded; inline SVG as data URIs.

State selectors: `.vNN[data-border="off"] .dk-head { … }`,
`.vNN[data-clear="on"]`, `.vNN[data-behind="weather"]`,
`.vNN[data-tint="black"]`, `.vNN[data-layout="all"]`, and `[data-hot]` /
`[data-hover]` on the elements themselves (grips on: the Map heading, the
lane split and the right dock's game edge are hot; Comm's heading shows
its buttons). `variants/00.css` is a template with one visible rule per
hook: read it first, it is short.

### What the base already does

- Without a variant: a flat surface, plain heading rows (the title in the
  cell font), 1 px lines. Start from that.
- **Border off** hides every `.dk-edge` and `.dk-joint`
  (`visibility: hidden`). The room stays; headings and splits are yours.
- **Glass**: over black the surface is the tint's opaque fill (Plain: the
  page's black, so only your own paint shows the dock). Over the weather
  it is the app's glass (55 % fill, 2.5 px blur). **Clear**: no fill, and
  each body gets `data-clear`, so the app's own cards put their backing in.
- **Grips**: a 2 px amber line on the hot elements. Replace it.
- The hover buttons are the app's icons; restyle `.dk-btn` (colour, box),
  not the icons.

### Traps

- **Do not put `filter`, `opacity`, `mask`, `clip-path`, `mix-blend-mode`,
  `will-change` or `transform` on `.dkf`, `.dk` or `.dk-surface`**: the
  element becomes a backdrop root and the glass stops blurring the sky.
  Do not set `background` or `backdrop-filter` on `.dk-surface` either
  (it is the base's glass): paint on `.dk-tex`, `.dk-light`, `.dk-over`.
- When clear, texture and light on the surface are still painted unless
  you turn them down: decide what is left (`.vNN[data-clear="on"] .dk-tex`).
- `.dk-head` is a flex row: a pseudo-element of it becomes a flex item
  unless you position it absolutely. `.dk-orn-a/b` and `.dk-glyph` have no
  size until you give them one.
- `.dk-body` is the app's `.wc-pane` (`overflow: hidden; contain: strict`):
  nothing you draw can hang out of it, and it must keep its box. It
  carries `data-framed` so that the content lays out as inside a frame
  (borderless, Comm and Character leave their top row to the hover
  buttons). The map's body is the whole pane width; the others have half
  a cell of padding at the dock's outer sides.
- Lines must land on whole px: the strips are 10, 19 or 20 px thick, and a
  half is not always whole (`round(down, calc(var(--t) / 2), 1px)`).
  `head: 1.5` gives headings of 29 and 28 px.
- The scene has 7 px under its last row (900 = 47 × 19 + 7), as the app
  has: a dock that reaches the bottom is that much taller.
- The cell size is fixed in this mock (the content is captured at
  10 × 19). To honour "font sizes 6–32", size ornaments in `var(--cell-w)`,
  `var(--cell-h)` or `em` wherever they should follow the font, and build
  from repeating motifs.
- The sky is the app's own: the weather is masked away under the game
  text, so it is dark at the left and at the bottom and brightest behind
  Character and the map. Test clear + weather in the default layout.
- "Idag" only follows Layout and Bakom.
- The first heading of a side dock and the top dock's headings sit at the
  screen edge (`data-first`): no pane above, so no resize line there.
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
    work-base/           the base author's verification pictures
