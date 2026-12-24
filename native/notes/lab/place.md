# The place one is in (track `place`)

The whole window takes after the place the character is in, behind the text and with **Weather** on. In place of the black there was indoors:

- **Cave**: rock at the edges in a carried flame's light, or nearly nothing without one (`light` is `o`). A tunnel is narrower than a cavern.
  A cavern has a pool where drops fall. Moria is cold, with hewn halls; others are damp, have webs, crystals or lava, by terrain, area and name.
- **Building**: an inn, a smithy (stone), a hobbit's hole, an Elven hall. The window has the hour, and the weather one came in from. An orc hole is a cave.
- **Out of doors** the weather goes on: a town's lit windows and smoke, a wood (Mirkwood dark, the Shire green), ridges, light on water; under water
  its own light. Road and field are as before.
- **In and out**: the daylight shrinks behind one and dies; out again it comes and settles. A place shows when it has lasted 1.1 s
  and stays at least 4 s, so running through doors changes nothing. Asleep or stunned keeps what was.
- **The map**: under a roof the rooms under the sky fall into shadow, outwards from the character; in a cave a lamp lights those within near one.
  The flat map does it itself (`map-render/under.ts`); the maps in 3D get the settled place in `SkyNow.place`. With the weather off nothing is dimmed.

## The owner's rule: it complements the text (2026-12-24)

The owner chose cave B ("I think B"): only a hint, and nothing behind the text that makes it hard to read; then "gladly a little stronger to the
right of the text". So the ceiling is low under the lines and higher beside them, behind the panes and at the edges (`MOST` and `quiet` in
`sky2/glsl.ts`). It is an asymptote: no flicker passes it; dust, embers and the candle's flame come after it and are dim. "Under the lines" is the first
82 columns always, and as far as the lines there now reach (`text()`, the sky's reach.ts): a long line dims what it runs over.
The sky's own light (day, moon, lightning) is not under this ceiling; the sky has its own.

Brightest spot between the letters (WCAG luminance) and the contrast of four colours there, pictures from the app, one moment each:

| | light | grey | dim grey | dark green | dark blue |
|---|---|---|---|---|---|
| cave / Moria / inn, under the lines | 0.008 / 0.007 / 0.006 | 9.5 / 9.6 / 9.8 | 4.6 / 4.7 / 4.8 | 3.5 / 3.6 / 3.7 | 1.1 / 1.2 / 1.2 |
| cave / Moria / inn, beside, no line there | 0.029 / 0.032 / 0.032 | 6.9 / 6.7 / 6.7 | 3.4 / 3.2 / 3.3 | 2.6 / 2.5 / 2.5 | 1.2 |
| cave / inn, beside, long lines over it | 0.006 / 0.007 | 9.7 / 9.6 | 4.7 | 3.6 | 1.2 |
| today's engine, clear day, under / beside | 0.003 / 0.217 | 10.4 / 2.0 | 5.1 / 1.0 | 3.9 / 1.3 | 1.2 / 4.1 |
| today's engine, lightning by day, under / beside | 0.006 / 0.335 | 9.9 / 1.4 | 4.8 / 1.4 | 3.7 / 1.9 | 1.2 / 5.9 |

Dark blue is hard to read on plain black too (1.3). `tools/sky-sheet.mjs` fails when a word keeps under three quarters of its contrast: the places keep 88 to 96 %.

## Try it

    #weather cave        (tunnel moria lava webs crystal den)
    #weather inn         (smithy tower elven smial)
    #weather town night  (forest mirkwood shire mountains river underwater field)
    #weather unlit       the same place without a light; "#weather" alone gives the game's back
    #weather demo places all of them in turn

## What it costs

On mains, window 1716x1056 at 2x, 6 s each, one run, with other work on the machine (so rough): the app's CPU and its share of the GPU
were 3 % and 4 % in a field, 3 % and 7 % in a cave, 3 % and 7 % in the inn. A cave with a flame asks for 14 pictures a second, without one 6.
A scene is worked out once, in 60 boxes, two a picture (50 to 80 ms of GPU in all), then only lit; four are kept.

## Checked

Types; 308 unit tests (`tests/place.test.ts` has the settling and the names). Of the reference scenes `play` differs by the season of the map's tiles and
`settings` by the Notices tab; neither picture was updated. Running in and out of a cave a dozen times: cave and map stood still.

## Not done

- By `#weather cave` the daylight does not shrink as it does when one walks in: the sky has gone first.
- Webs among Mirkwood's trees (only in caves). Lightning is not seen in a window.
- Not measured on battery, and not timed with a script for latency.
- Floating panes: seen only in the check page, not in the app.
- `area` and names are matched by words (`place-look.ts`): a room with an odd name gets the plain look of its kind.

## Next

Webs in Mirkwood; the daylight's end by `#weather` too; latency on a quiet machine.

## Without a connection

When the connection is gone all of the sky and the place fades to the plain page in 1.5 s (`gone`, `Sky2.veil`), and comes back with
the character. `#weather` with words, and the demo, show also then. The web's engine (light page) gets its kinds turned off instead.
