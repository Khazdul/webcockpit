# Stage 82 — technical plan

The plan behind `82-the-dock-as-one-unit.md`. Made on 2026-11-29 by a
planning pass over the real code, then adjusted to the owner's
decisions. It is a plan, not a contract: where the code disagrees,
follow the code, and log the change in the stage file under "Decisions
made in the build".

Names that do not exist yet, besides the new modules: `PaneShell.docked`,
`PaneBox.docked`, the `bare` input to `allocate`, `host.docks`,
`DOCK_HEAD_ROWS`, `data-titled`, `data-docked`. Line numbers below are
approximate.

Theme ids in code are `iron`, `braid` and `light` (the UI names Iron,
Braid, Light; the mockups' working names were Lyktans kant, Flätband,
Ljuskant, variants 31, 32, 33).

## 0. What the planning pass read, and what it did not

Read in full or in the relevant parts: `src/layout/` (`types.ts`,
`allocate.ts`, `layout.css`, `pane-buttons.ts`, `float-holes.ts`,
`presets.ts`, `preset-state.ts`; of `cockpit.ts` the header,
constructor, `attach`, `syncLook`, `relayoutNow`, `renderHandles`,
pointer move/up, `softGrip`; `model.ts` in parts), `src/panes/`
(`pane.ts`, `frame.ts`, `pane-theme.ts`, `shade.ts`, the frame-keyed
parts of `comm.css`, `character.css`, `character-layout.ts`, `map.ts`,
`script-pane.ts`), `src/settings/types.ts` and `migrate.ts`,
`src/weather/` (`protocol.ts`, `geometry.ts`, `weather.css`,
`worker/env.ts`, `worker/glint.ts`, `worker/rimshape.ts`, parts of
`worker/engine.ts` and `worker/weather.ts`), `src/menubar/panes-popup.ts`, `src/share/shared-panes.ts`,
`replay-settings.ts`, `src/player/fit.ts`, `desk-lens.ts`, ADR 0091.

**Not read, so check before relying on the plan there:**
`src/weather/index.ts`, `worker/sky.ts`, `fog.ts`, `beams.ts`;
`script-surface.ts`, `script-content.ts`, `scripts/host.ts` beyond the
`createPane` argument checks; the sync engine (`src/cloud/sync`, ADR
0150, 0151); `src/player/viewer.ts`, `pane-tooltip.ts`,
`temp-places.ts`, `tiles.ts`, `veil-watch.ts`; the settings pages under
`src/chrome/`; the e2e specs themselves; the full text of ADRs 0012,
0064, 0067, 0101, 0102, 0122, 0136.

## 1. Geometry on the cell grid

### Today

- `allocate()` puts `DOCK_GAP = 1` cell between the game column and each
  side dock, one gap row between the top dock and the game, and one
  between the input row and the bottom dock.
- In the `inputSpan = 'screen'` case there is no gap between the right
  dock and the input row.
- A framed pane costs `FRAME_CELLS = 2` on each axis.
- Cell width and height are whole device px (`src/theme/cells.ts`).

### The edge strip lives in the gap that already exists

The game keeps its columns and rows, so NAWS does not change at the
update.

1. **Vertical edge (side docks).** The strip is the existing gap
   column. `DOCK_GAP` stays 1 and now means "edge cell".
2. **Horizontal edge (top and bottom docks).** The strip is drawn in the
   existing gap row, in the part next to the game or the input row, `E`
   px thick. The rest of that row (`cell.h − E`) is dock surface.
   Allocation still spends a whole row; only the paint is half. The
   alternative, a game pane at a fractional row offset, would break the
   global cell grid that floats, float holes, drop targets and the
   weather's `protect` assume.
3. **Right dock above the input row (`inputSpan = 'screen'`).** There is
   no gap row, so the dock's last row becomes the edge row: upper part
   surface, lower `E` px strip. The right dock's pane area is `h − 1`
   rows in that case only. `place('right', …)` gets the reduced rect;
   `DockBox` gains `edgeRow?: Rect`. A shown side dock still always fits
   one pane.
4. **One thickness for every strip:**
   `E_d = min(cellW_d, ceil(cellH_d / 2))` in device px (10 at Hack 17,
   the mock's 10/10). The band lies against the game edge in both
   orientations; what is left of the cell is surface. A joint box is
   therefore `E × E` and profiles meet in a true mitre at every font
   size. Every box edge is rounded on the page's device-pixel grid from
   `PaneCell.ox/oy`, as `frameGeometry` does. Hairlines are
   `max(1, round(dpr))` device px.
5. **Dock-to-dock stretches** (left dock beside top dock, the gap row
   between side docks and the bottom dock, corner cells outside the
   frame): surface only, nothing drawn.
6. **Screen edges.** A dock's surface runs past the last whole cell to
   the cockpit box's edge (the slack `W mod cellW`, `H mod cellH`). With
   `appearance.padding > 0` it ends at the padding: the user's chosen
   margin.

### What a docked pane gets

`PaneBox.rect` stays in whole cells (the lane or span slot, as today).

- **Heading:** the first row of the rect (`DOCK_HEAD_ROWS = 1`). Today's
  `.wc-pane-grip` already covers that row.
- **Content:** the rect less the heading row, inset half a cell left and
  right. In px `padL = round(cellW·dpr/2)/dpr`, `padR = cellW − padL`,
  so text stays on device pixels. Two neighbours' insets make the
  1-cell lane split; allocation needs no split cell. The map takes no
  inset (its body is the whole pane width).
- **`AxisItem.frame`:** 1 along a side dock (the heading), 1 along a top
  or bottom dock (the two half insets); the map 0 there.
- **Net against today:** a framed docked pane gains 1 row and 1 column
  of content; a borderless docked pane (the default map) loses 1 row to
  its heading.

### Minimum sizes and stored layouts

- `SIDE_DOCK_MIN`, `TOP_DOCK_MIN`, `BOTTOM_DOCK_MIN`, `MIN_ROWS`,
  `MIN_COLS`, `MIN_VIEW_*`, `GAME_MIN_*`, `floatMin`,
  `FLOAT_STANDARD_*`, `defaultFloatSize`: unchanged.
- `paneCrossMin` for a script pane in the top or bottom dock becomes
  `SCRIPT_MIN_ROWS + head` (1 for a bare pane, see §5).
- `model.ts` `placeScriptPane` and `wantPaneSize` use the docked chrome
  (1) instead of `FRAME_CELLS` for docked sizes.
- No layout migration: `lane.size` and `desired` keep their meanings. In
  `fit` mode the freed row goes to the leftover-priority pane.

### Border off

Geometry is identical; nothing moves. The strip's cells become surface
(themed, glass) or nothing (clear). A look toggle must not change NAWS
and reflow the text.

## 2. DOM and paint

### Structure

Panes stay direct children of `.wc-cockpit` (reparenting would reset
Comm's scroll and break `:scope > .wc-pane` selectors and the float
holes).

    .wc-cockpit [data-dock-theme data-dock-bg data-dock-border]
      canvas.wc-weather-back
      .wc-game, .wc-input-slot, (.wc-float-veil…)
      .wc-dock [data-dock=left|right|top|bottom] [data-screen="t r b"]   NEW, before the panes; bbox incl. strip and slack
        .wc-dock-surface > i.wc-dock-tex + i.wc-dock-light    fill + backdrop-filter + clip-path, all on this one element
        .wc-dock-edge [data-side data-toward=game|input data-meets-a|b=screen|joint data-hot] > i.bg + i.line + i.orn
        .wc-dock-joint [data-corner data-kind] > .wc-dock-arm > .wc-dock-edge[data-arm]
        .wc-dock-sep [data-game-end]                          separators between stacked panes
      .wc-pane [data-docked data-titled] …                    no rim, frame or background
        .wc-pane-head > i.wc-pane-pool + span.wc-pane-head-t  NEW, shown only when docked
        .wc-pane-content, .wc-pane-grip, .wc-pane-btn…, .wc-pane-close
      .wc-handles …

### New modules

- **`src/layout/dock-frame.ts`** (pure). `dockFrame(r: LayoutResult)`
  returns, in cells, per-dock outline boxes, edge segments, joints and
  separators. Let `I` be the union of `r.game` and `r.input` (a
  rectangle, or an L when `inputSpan = 'screen'`). Every side of `I`
  that faces a shown dock gets a strip in the gap ring. At each end of a
  strip: if the neighbouring side also has a strip, a mitre joint
  (convex, or the concave elbow where the input row runs right);
  otherwise the strip extends to the cockpit edge. This covers every
  dock combination, collapsed docks included.
  `dockFramePx(frame, cell, dpr, W, H, metrics)` snaps it to device px.
- **`src/layout/dock-themes/metrics.ts`**. `themeMetrics(theme, E_d,
  dpr)` returns the strip profile in whole device px (free px toward the
  game, band, hairlines, the grip line's position), written as CSS
  variables and reused by the weather rim.
- **`src/layout/dock-layer.ts`** (DOM). `sync(frame, look, cell,
  settings)`: keyed diffing, writes only on change; called from
  `Cockpit.relayoutNow` after the panes are placed and before
  `holes.sync()`. It sets the dock's tint tokens (the same `--pane-bg`,
  `--pane-border`, `--pane-fill` and shade ramp as `paneTokens`); the
  `--lamp` / `--iron*` rule in `layout.css` moves from `.wc-pane` to
  `.wc-pane, .wc-dock`. It exposes `weatherGeometry()` for §4.

### Edges and joints

Keep the mock's "strips lie down" scheme: each strip is a `len × E` box
turned into place by a 90° matrix, so one CSS rule per theme draws all
four sides and the arms. Arms are clipped on the diagonal. These
transforms are not on ancestors of the blurred surface.

### Pane chrome modes (`pane.ts`)

`PanePlacement` gains `docked?: { head: 0 | 1; padL: number; padR:
number }`. `place()` sets `data-docked`, hides `.wc-pane-rim` and
`.wc-pane-frame`, and fills `.wc-pane-head` (title fitted with the
existing `fitTitle` and `titleWidth`).

Introduce **`data-titled`**: "the pane has a title row outside its
content", true for framed and for docked with a heading.

- Content CSS and JS that key on `:not([data-framed])` to mean "the
  hover set and grip lie over my top row" move to
  `:not([data-titled])`: `comm.css` (six selectors in three
  rules, lines 669–680), `character.css` (4),
  `character.ts` (`framed`, `crossDepth`), `script-pane.ts` (`soft`),
  `cockpit.ts` (`softGrip`).
- `data-framed` keeps meaning "lantern frame".
- In `layout.css` and `weather.css` every borderless rule
  `:not([data-framed])` becomes `:not([data-framed], [data-docked])`.
  **Must not be missed:** the three borderless-glass selectors in
  `weather.css` (lines 76, 82, 83) would otherwise put a `backdrop-filter` on every docked
  pane.

### Drag in and out

A move drag never previews the pane itself (only the bar and ghost), so
the chrome switches once, at the settings commit, through `place()`.
`data-dragging` is unchanged. Resize previews go through `allocate` and
the dock layer follows in the same frame.

### Grips and handles

- Move: the heading row (the existing grip).
- Resize between stacked panes: the handle is centred on the separator;
  the `borders()` extra bands in `renderHandles` go for docked panes.
- Lane split: a handle 1 cell wide on the boundary; it draws a faint
  line only while the pointer is on it or drags it.
- Dock size: the edge strip's handle (exists today).
- Hot look: handles get `data-kind` and draw their own amber or faint
  line on `:hover` and `[data-hot]`; the cockpit re-marks the dragged
  one after each `renderHandles`. The edge handle tells the dock layer
  to set `data-hot` on the strip and its arms.

### Themes

- Theme-independent structure in `src/layout/docks.css`, including a
  plain base look derived from the page's tokens (flat surface, 1 px
  line, plain separators) that is readable on the dark page and on
  Paper.
- One file per theme: `src/layout/dock-themes/iron.css`, `braid.css`,
  `light.css`, each with dark and Paper sections, scoped
  `.wc-cockpit[data-dock-theme=…] > …` (child combinators only).
- Theme, background and border attributes sit on the cockpit root (they
  change only on a settings change).
- Noise and paper are inline SVG data URIs (`character.css` and
  `look-tokens.css` already do this, so the CSP allows it).
- The headings share the base: left-aligned Cinzel caps title, a soft
  pool of light round the title where the theme has one (Iron and Braid:
  a dim one; Light: none), nothing that begins with a step.

### Braid generator

- `scripts/build-dock-braid.ts`, seeded and deterministic: a
  re-derivation of the mock's `work-24/gen.mjs`, not a copy.
- Output committed as `src/layout/dock-themes/braid.gen.css` (band and
  corner masks) and `braid-contour.gen.ts` (the envelope sampled over
  one period, plus the corner radii). A unit test regenerates and
  compares bytes.

### Glass blur once per dock

The `backdrop-filter: blur(2.5px) saturate(1.25)` and the 55 % fill go
on `.wc-dock-surface`, the element that carries the clip (as
`.wc-pane-frame::before` does today for a pane).

- Up to 4 filter elements instead of one per pane, over about the same
  area. Firefox has none (`data-weather-flat`: 64 %, no blur), as today.
  With the weather off: no blur, an opaque fill, as today. Themed has no
  filter.
- **Trap:** nothing on `.wc-dock` or above it may get `filter`,
  `opacity`, `mask`, `transform` or `will-change`, and no `clip-path`
  except the float holes' one below.
- **Float holes:** `float-holes.ts` adds `:scope > .wc-dock` to what it
  clips (as a pane, not text: its inline `clip-path` on the element
  itself) and marks it `data-weather-under`, so the dock goes to flat
  glass, without the blur, for as long as a glass float lies over it.
  The clip and the blur are therefore never on at the same time.
- Per-dock surfaces, not one full-cockpit surface (that would put the
  whole game text inside the filter's bounds).

### Braid's contour cut

The surface's `clip-path: path(…)` follows the braid's outer envelope
along game-facing strips, with arcs at the corners, built by the dock
layer from the generated samples, scaled to `E` and to a whole number of
periods per strip. That one clip cuts both fill and blur. The ornament
is a masked `i.orn`.

**Fallback if the spike in E2 shows cost or artefacts:** a straight clip
at the band's centre line for the blur, plus a masked, unblurred backing
sliver (the mock's method).

## 3. Settings, migration, presets, sync

### Shape (`settings/types.ts`)

Named `dockLook`, because `layout.docks` already exists.

    export type DockTheme = 'iron' | 'braid' | 'light';
    export type DockBackground = 'themed' | 'glass' | 'clear';
    export interface DockLook { theme: DockTheme; color: PaneColor; border: boolean; background: DockBackground }
    Settings.dockLook  // default { theme: 'iron', color: 'black', border: true, background: 'glass' }

### One resolver: "what look does this pane draw with"

New `paneLook(s, id, docked)` returns `{ color, glass, border }`. Docked
gives `dockLook.color` and `glass = background !== 'clear'`.

- About 15 call sites read `paneSettingsOf(...).color/glass` today and
  move to it: `theme/apply.ts` (`paneTokens`, `paneLight`,
  `applyPaneTheme`), `panes/shade.ts`, `pane-theme.ts`, `ui.ts`,
  `map.ts:560`, `comm.ts:1219`, `chrome/popups/pane-settings.tsx`,
  `script-surface.ts` (`theme()` and the `onTheme` key).
- `docked` comes from the shell's placement (`PaneShell.docked`), not
  from `s.layout`: on a phone or tablet, and in the desk lens, the model
  says "docked" but the pane is not drawn docked.
- `PaneShell.applyTheme`'s `themeKey` gains the docked flag and
  `dockLook`.
- A pane's own stored colour, border and glass are untouched.

### Migration

`migrateDockLook(raw)`: absent or garbage gives the defaults, so every
user gets Iron with glass, Plain. **No seeding from pane colours** (the
owner's decision).

Bump `SETTINGS_VERSION` to 10, so a stale old tab on another device of
the same type sees the record as `newer` and leaves it alone (ADR 0152)
instead of writing it back without `dockLook`. The sync code was not
read: verify the `newer` path.

### Presets (ADR 0175)

- `LayoutSnapshot` gains `dockLook?: DockLook`. Absent in an old undo
  slot means "leave as is"; `sameLayoutState` ignores it then.
- `LayoutPreset` gains `dockLook: Partial<DockLook>` without `theme`.
  `presetState(p)` takes one argument today (`preset-state.ts`, line 54)
  and is called in loops by `applyPreset` and `activePreset`; it becomes
  `presetState(p, current)`, which fills missing keys from the current
  state so `activePreset` still matches, and those callers change with
  it.
- Values: Standard and PvP `{ color: 'black', border: true, background:
  'glass' }`; Airy `{ border: false, background: 'clear' }`.

### Sync, VIEW, replays

- The settings record syncs whole per device type: `dockLook` travels
  with no cloud change.
- Add `dockLook` to `ViewSnapshot` / `viewSnapshot` and to `VIEW_KEYS`
  (`player/fit.ts`), so `announceView` records changes.
- Add it to `REPLAY_SETTINGS_KEYS` (sanitised by `migrateSettings`; an
  older site ignores the key; the schema stays 1). An old recording has
  no `dockLook`: the player shows the viewer's own.

### UI (the owner's decision 10)

- **Docked pane, on hover:** `[Gear][Dock][ × ]` (the Gear only on the
  panes that have one). The Dock button is one new two-cell button with
  its own inline SVG icon (a side bar beside a window); tooltip "Dock
  look". `syncLook` gets a docked branch; on hover the title fades under
  the set with a CSS mask.
- **The Dock popup** (opened by the Dock button, anchored to it): four
  compact rows.
  - Theme: one segment per built theme (Iron, Braid, Light).
  - Colour: 7 swatches from the existing `--pane-bg-<tint>` and
    `--pane-border-<tint>` root tokens.
  - Border: a switch.
  - Background: three segments (Themed, Glass, Clear).
  Everything applies at once to all docks; arrow keys move within a row;
  Esc and a click outside close it. Build it as one component used in
  both places.
- **Panes popup** (`menubar/panes-popup.ts`): the same four rows as a
  "Docks" section between the pane list and "Layouts".
- A floating pane keeps today's hover buttons.
- The player's viewer popup: no dock controls.

## 4. Weather

### Protocol

One optional field on `PaneGeom`; a dock is sent as one more entry.

    export interface RimSeg { side: 't' | 'b' | 'l' | 'r'; a0: number; a1: number }   // px along that side
    PaneGeom.rims?: RimSeg[]   // present: only these stretches are rim; square corners; never a plate. Absent: a framed pane, as today.

- Each shown dock becomes `{ id: 'dock:right', x, y, w, h, box, border,
  rims, floating: false, z: 0, clear, bg, label: '' }`: `x/y/w/h` the
  surface box with its game-facing sides at the band's outer edge (from
  `themeMetrics`); `border` the band's thickness, 0 when the dock border
  is off; `rims` the game- and input-facing stretches from `dockFrame`;
  `clear` when the background is clear; `bg` the tint only for glass
  with a non-page tint (themed is opaque: null).
- Docked panes are still sent, as today's borderless ones: `border: 0`,
  **`bg: null`** (otherwise `paneFills` would tint each content box).
- `measureGeometry` gets the docks from `host.docks?.()` (the dock
  layer's `weatherGeometry()`), not from the DOM. `geometryDiff`
  compares `rims`.

### Worker, minimal first version

- `env.Pane` carries `rims`. A small helper answers "does side s have a
  rim, and over which span", used in `rimshape.ts` `rimRects` (radius 0
  and span clamp when `rims` is set), `glint.ts` `line` and `near`,
  `weather.ts` (snow dust only on `t` rims, eaves and drips only on `b`
  rims, the lightning rim bands), `sky.ts` (the top-rim lift and the
  `beamHits` sides), `fog.ts:412` (tops only where there is a `t` rim).
  All of these are under `src/weather/worker/`. `sky.ts` and `fog.ts`
  were only grepped, not read: read them before trusting these two
  points.
- `paneTintRects`: with `rims`, the whole box.
- The `env.panes.find(id === 'comm' | 'map')` lookups already tolerate a
  miss.

### Deferred

Rivulets down vertical strips; dock shadow wedges (the shadow pass was
not read: skip shadows for docks in v1); the braid's contour in the
worker; light running round a mitre; theme-specific glint colours.

**Interim, from A3 until D:** docks are not sent; docked panes are sent
with `border: 0`, `bg: null`.

## 5. Everything that touches pane frames today: check list

- **Script panes API.** `pane:theme()`, `pane:fillColor()` and `onTheme`
  resolve through `paneLook` with the shell's docked flag; docking or
  undocking fires `onTheme`. `createPane{border = false}` (ADR 0065
  bars): a docked pane created this way is **bare** (no heading, 1-row
  lanes still possible, soft grip and cross over content as today),
  carried as a runtime flag from `createPane`, not read from the user's
  stored `border`. Unverified: that the `border` argument reaches the
  surface on every run and not only at first placement (check
  `script-surface.ts`, `host.ts`). `isBarLane` keys on the bare flag.
  The Lua manual is `src/editor/lua-api.ts` (lines 693–716): the text
  for `border` needs an update, and so does the sentence near line 716
  that says a pane's buttons colour it or drop its border, which is no
  longer true for a docked pane. The rule for which panes are bare is in
  the stage file ("Bare script panes") and wins over this bullet.
- **Borderless hover titles and the outline.** The hover outline and the
  borderless cross and button rules exclude `[data-docked]`.
- **Map.** `fitFrame` already falls back to content cells when unframed;
  docked, it gets the full pane width under the heading. The default map
  now sits on the dock's glass. A map with an opaque background paints
  over the surface.
- **Comm.** The top-bar offsets (`data-titled`); `comm.ts:1219` (edge
  shade from the pane colour, through the resolver).
- **Character.** `crossDepth` (docked: 0), the `pointer-events` rules,
  the layout thresholds with one more column.
- **UI pane.** `ui.ts:204` reads `s.panes.ui` directly.
- **Pane settings popup.** `pane-settings.tsx` uses
  `paneShade(...).light` for Timers and Group.
- **Pane tooltips.** Not read: check anchoring against the new content
  offset.
- **Hover buttons.** `attach` click handlers, `syncLook`, `hoverCells`,
  `lookLabel`.
- **Temp places and tiles.** Temporary panes always float: confirm they
  never take the docked path.
- **Veil-watch and float holes.** The dock is clipped under glass
  floats; veils stay text-only. Watch Firefox cost for a path clip on a
  large textured surface.
- **Phone and tablet (ADR 0136, 0140).** Both use `allocatePhoneGame`
  (`src/core/device.ts` turns `phone` on with `tablet`; `cockpit.ts`
  lines 106–108) and never dock; they are untouched as long as the
  resolver is driven by placement. Only `?tablet=desktop` and a phone in
  "Desktop site" mode reach the docked path. Unit test: a phone cockpit
  and a tablet cockpit never set `data-docked`.
- **Player and run log.** The desktop player uses `Cockpit` (with
  `squeezeSides`) and gets the new docks. The shared replay floats Group
  and Timers and uses the lens for the map (`desk-lens.ts`): lantern
  frames stay.
- **Shared panes.** `sharedSettings` spreads the settings, so `dockLook`
  passes.
- **Screenshot scripts.** `scripts/screenshots.ts`, `player-shots.ts`,
  `tablet-shots.ts`, `looks-shots.ts`. The README pictures are frames
  from film takes under `video/`: re-recording is not in this stage.
- **Tests that measure frames or pane sizes.**
  - e2e: `pane-buttons.spec.ts`, `layout.spec.ts`,
    `script-panes.spec.ts`, `keymanager.spec.ts`,
    `layout-presets.spec.ts`, `weather.spec.ts`, `pane-gear.spec.ts`,
    `group-pane.spec.ts`, `character-card.spec.ts`,
    `statistics-pane.spec.ts`, `mapsearch-pane.spec.ts`,
    `map-background.spec.ts`, `new-user.spec.ts`, `player*.spec.ts`.
  - unit: `layout-allocate`, `layout-model`, `layout-presets`, `panes`,
    `script-panes`, `pane-buttons`, `theme-apply`, `float-holes`,
    `weather`, `weather-engine`, `new-user-defaults`, `shared-panes`,
    `player-app`.

## 6. Parts

| Part | Scope | Main files | Tests | Parallel |
| --- | --- | --- | --- | --- |
| **A1** | Pure geometry: docked chrome in `allocate` (heading, insets, edge row in the `screen` case, `bare` input), `PaneBox.docked`, `model.ts` sizes, `dock-frame.ts`, `metrics.ts` | `layout/allocate.ts`, `model.ts`, new `dock-frame.ts`, `dock-themes/metrics.ts` | Rewrite `layout-allocate.test.ts`. New `dock-frame.test.ts` (right-only in both input cases, all four, left+bottom, top-only, collapsed, slack). New `dock-metrics.test.ts` (dpr 1/1.25/1.5/2 × sizes 6–32: whole device px, square joints). | With A2 |
| **A2** | Data: `dockLook`, migrate (v10), `paneLook` and all call sites, VIEW and replay keys, presets and undo | `settings/types.ts`, `migrate.ts`, `theme/apply.ts`, `panes/shade.ts`, `pane-theme.ts`, `ui.ts`, `comm.ts`, `map.ts`, `player/fit.ts`, `share/replay-settings.ts`, `layout/presets.ts`, `preset-state.ts` | Migrate (default, garbage), `theme-apply`, `layout-presets`, `shared-panes`, `player-app` | With A1 |
| **A3** | DOM: `pane.ts` docked mode, `data-titled`, `dock-layer.ts`, `docks.css` base look, CSS exclusions, handles, float-hole clip, the weather's interim handling. **Testable:** the app runs with unified docks in a plain look. | `panes/pane.ts`, `layout/cockpit.ts`, `layout.css`, new `dock-layer.ts`, `docks.css`, `float-holes.ts`, `weather/weather.css`, `geometry.ts`, `comm.css`, `character.css`, `character.ts`, `script-pane.ts` | `panes.test.ts`, `float-holes.test.ts`. Fix the e2e list in §5. New `dock-look.spec.ts`: strips abut the game rect; the surface reaches the cockpit edges; no `backdrop-filter` on docked panes and one per dock with weather; a float keeps its lantern; drag out and in switches chrome; the game rect is equal with border on and off. | After A1 and A2, alone |
| **B** | Iron, dark: profile, mitres, paper, scored separators, title pool, glass / clear / themed, border off, hot states. **The owner sees the default.** | `dock-themes/iron.css`, a little of `dock-layer.ts` | e2e screenshots per state into `docs/stages/img/`; a joint pixel check at dpr 1 and 2; the band's pixel row against the mock's (see "Iron's band" under the table) | With C and D |
| **C** | UI: the Dock button and popup, the Panes popup "Docks" section, preset values | `menubar/panes-popup.ts`, popup CSS, `layout/pane-buttons.ts`, `model.ts` (`lookPatch`), `cockpit.ts` (`attach`, `syncLook`) | `pane-buttons.test.ts`, `pane-buttons.spec.ts`, `layout-presets.spec.ts`, `popup-focus.spec.ts` | With B and D. In `cockpit.ts` only `attach` and `syncLook`. |
| **D** | Weather: `rims` protocol, `host.docks`, worker touch points | `weather/protocol.ts`, `geometry.ts`, `index.ts`, `worker/*` | `weather.test.ts`, `weather-engine.test.ts` (rims in `geometryDiff`, `rimRects` spans, scene and rim lists), `weather.spec.ts` | With B and C; needs A3's `weatherGeometry()` |
| **E1** | Light, dark | `dock-themes/light.css` | Screenshots | With E2 |
| **E2** | Braid, dark: generator, masks, contour clip (spike first: clip + backdrop-filter in Chromium, fill in Firefox) | `scripts/build-dock-braid.ts`, `braid.gen.css`, `braid-contour.gen.ts`, `braid.css`, the contour hook in `dock-layer.ts` | Generator byte test, contour path unit test, screenshots | With E1. Agree the contour hook's signature in B. |
| **F** | Paper counterparts of the built themes | The theme files | Contrast checks as ADR 0123 "Paper", screenshots | One worktree per theme |
| **G** | Player and replay e2e, screenshot scripts, performance numbers, ADR addenda (0065, 0091, 0095, 0123, 0175), the Lua manual, the final test guide | `tests/e2e/player*`, `scripts/*-shots.ts`, docs | Full e2e, alone at 5 workers | Last |

**Iron's band, the reference pixels.** Measured in the mock at device
scale 1, Plain, themed background, black page, default layout: the right
dock's edge, read from the game toward the panes at one height, is
`#000000` (free), `#444444` (the lit hairline), `#1d1d1d` (the body's
game half), `#313131` (the body's pane half), `#090909` (the dark
hairline), `#000000` (the contour), then the paper. In
`notes/research/dock-mockups/round1-src/work-05/default.png` that is
x = 1103…1106 at y = 600, and the same pixels come out of
`round4-final.html?v=31`. The alternation of a darker and a lighter half
is what the owner asked to keep (it looked "too smooth" without it). On
the left and top sides the order is mirrored.

**Paper before part F.** A3's base look must be readable on Paper: add
to `dock-look.spec.ts` a check on the light page that a heading's title
has a contrast of at least 4.5 against the dock surface behind it, in
glass and in themed.

Performance in G uses the tools in `notes/research/balloons/pacing/` and
the weather benches: against `main`, glass with rain, in Chromium and
Firefox, with the power state noted beside every number (CLAUDE.md,
"Measuring smoothness").

A1 and A2 share no files, except that both may want a constant from
`layout/types.ts`: put new layout constants in `allocate.ts`. A3 is the
one part that cannot be split.

## 7. Risks

1. **Half-row strips cost a whole row in allocation.** Accepted; the top
   and bottom docks get half a row of extra surface against the mock.
2. **Half-cell content offset.** Snap the inset to device px; check
   block-art seams in Character and Group at dpr 1.25 and 1.5.
3. **Seams between two docks' blurs.** Adjacent backdrop-filter boxes
   each clamp at their own edge; a faint line is possible where the left
   and bottom docks meet over moving weather. Check in B; if visible,
   extend each surface's box a few px under its neighbour and clip the
   fill only.
4. **Cost of textured, masked surfaces over the animated canvas in
   Firefox** (software WebRender; the ADR 0135 lesson). Measure in B
   before E builds on it. Fallback: bake each paper tile to a plain
   image once.
5. **Braid contour with blur.** Spike in E2; fallback in §2.
6. **The `data-titled` refactor.** Small, but it touches Comm and
   Character pointer rules; `comm-ui.spec.ts` and
   `character-card.spec.ts` are the guard.
7. **Settings version bump against stale tabs.** Verify the `newer`
   handling.
8. **Bare script panes.** Otherwise ADR 0065's 1-row bars grow to 2
   rows.
9. **Dock shadows in the weather.** Deferred, not designed.
10. **Mixed versions in replays.** An old site playing a new payload
    ignores `dockLook` and draws old frames. Accepted.
11. **The colour-wheel hover icon** reads `--pane-border` from the pane:
    it shows only on floating panes now.
