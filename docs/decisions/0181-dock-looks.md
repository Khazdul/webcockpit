# 0181 — Dock looks: engraved Iron, leather Braid, Light in the line

- Status: Accepted (2026-11-30), main session; built in stage 85
- Related: stage 85 (`docs/stages/85-dock-looks.md`), ADR 0178 (the dock
  as one unit), stage 83 part J (the grips), mockup rounds 5 and 6
  (`notes/research/dock-mockups/README.md`).

## Context

After stage 83 the owner found the docks' look not quite right: the
hover texture behind a heading (brushed iron, a weave, a grain), the
dock's surface and the heading's box chafed most. Rounds 5 (30 variants:
the three themes refined, Middle-earth and tabletop themes, kin to the
start menu) and 6 (narrowed on the owner's picks) explored the look with
the dock's structure untouched.

## Decision

The owner picked one mockup per theme; the client now draws them:

- **Iron = mockup 100**: the title engraved between two short tapering
  rules (no plate); the lantern window's single fall of light from the
  top and its vignette; a light spot under each title; the lantern's band
  toward the game (8 px at E 10, with a lamp glow toward the game), its
  brighter brackets in the joints and lamp-lit rivets at the corners and
  screen ends.
- **Braid = mockup 111**: the braid band, corners and scored separators
  as before, on a leather surface (tiled pebble grain and mottle, a dye,
  a darkening toward the sides), the titles on paper labels.
- **Light = mockup 120**: the title set into a hairline through the
  middle of the heading row, lit near the title and fading; a dot where
  the line meets the lit edge beside the game (the dock layer's new
  `.wc-dock-node`, since a pane cannot paint outside its box); the
  separators are that line; a smooth surface without grain or veil.
- **One hover for all**: the grip (`.wc-pane-pool`) draws only a small
  mark in the middle of the heading row (Iron six rivets, Braid three
  cross-stitches, Light six studs), faded in as before. The title and
  what it sits in never change on hover. The grip textures are gone.
- **Paper** gets a counterpart of each in its metal and ink (not in the
  mockups; to be judged by the owner).

The stage 83 H rule stands: no SVG-filter masks on anything that changes
size in a resize; the leather and marks are tiled background images and
gradients.

## Consequences

- A docked title no longer sits on a plate in Iron; a narrow pane's
  title fits by the right rule shrinking.
- Light's headings start 12–13 px into the pane, not over the content's
  first column.
- `noiseImage` and the surface inks are unused for now.
- Tests assert the new looks (`dock-iron`, `dock-braid`, `dock-light`,
  `dock-grip`, `dock-resize` and the unit tests of the frame and metrics).
