# Brief: dock look, round 6 (2026-11-29) — narrowing down

Round 5 (`BRIEF-round5.md`, the page `../round5-docks.html`) showed 30
variants. The owner's answer (Swedish, paraphrased):

## The hover, for every theme

Only **63 Frost**'s hover is liked: a few discreet studs/dots in the
heading row that say "you can drag here, at the top". Nothing more.
Every variant gets that, **adapted to its theme** (iron rivets in Iron,
something drawn/stitched or knotted in Braid, 63's own in Light), and
just as small and discreet as 63's.

**Otherwise no hover effect at all**: the title, and whatever the title
sits in (plate, label, board, cartouche), must not change on hover. No
band of tone, no texture on the row, no lift, no brighter ink. The
hover buttons appear as before (the base shows them).

Read 63's hover in `variants/63.css` (and `work-6x/63.part.css`) and
keep its size, placement (the middle of the row) and restraint.

## Iron — variants 100, 101

A mix of two round 5 variants:

- **from 43 Graverad**: the heading's text — no plate, the title
  engraved between two short tapering iron rules;
- **from 93 Lyktshuven**: the dock's background (the lantern window:
  lamp fall and vignette), **the light round the heading's title** (93's
  light spot under each title), and **the border** (the lantern's iron
  band toward the game, its corner brackets in the joints, the lamp-lit
  rivets at corners and screen ends).

100 is the straight mix. 101 is a close alternative of your choosing
(for example how strong the light round a title is, or the rules' length
and taper) so the owner can compare two.

## Braid — variants 110–113

Braid's base is **50 Braid idag**.

- **110**: Braid idag with only the hover fixed as above.
- **111**: the heading from **72 Röda boken** (the title on a paper
  label) and the dock's background texture from 72 (the leather), in
  Braid (Braid's band toward the game stays).
- **112**: the heading text and its box from **81 Fängelsevägg** (the
  small planed board with an iron band at each end), on Braid.
- **113**: the heading text and its box from **82 Krogtavla** (the
  parchment note with a nail), on Braid.

112 and 113 keep Braid's own background. Adapt colours so the borrowed
box sits well with the braid (not a foreign object). No hover change on
the box (the round 5 originals of 81 and 82 had one: drop it).

## Light — variants 120, 121

- the heading text from **62 I linjen** (the title set into the
  separator line, lit near the title);
- the dock's background and the border toward the game from
  **61 Kapitäl**.

120 is the straight mix. 121 a close alternative of your choosing.

## Rules

As in `BRIEF-round5.md` (visual only, CSS on the present structure, no
SVG-filter masks on boxes that resize, Swedish json, touch nothing
outside `round5-src/`, no git, no e2e). The new ids are three digits;
the round 6 page is built with them and the round 5 sources:

    node build.mjs ../round6-docks.html 100 101 110 111 112 113 120 121 43 93 50 72 81 82 61 62 63

Check each variant with the round 5 shots (glass over the weather with
hover first, themed, all docks in red, clear) and zoom in on the
heading rows, with and without hover: **nothing but the studs may
differ between the two**. In the json, name what comes from which round
5 variant.
