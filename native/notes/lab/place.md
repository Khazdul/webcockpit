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

The owner chose cave B ("I think B"): only a hint. That is the ceiling here, not the start. `quiet` in `sky2/glsl.ts` bounds each place's light by where it
falls: under lines of 80, to the right of them, behind the panes (`MOST`). It is an asymptote, so a flicker cannot pass it; dust, embers and
the candle's flame are added after it and are dim. The sky's own light (day, moon, lightning) is not bounded by it.

Contrast at the brightest spot between the letters, in pictures from the app (one moment each):

| | light | grey | dim grey | dark green | dark blue |
|---|---|---|---|---|---|
| cave, under the lines | 0.008 | 9.5 | 4.6 | 3.5 | 1.1 |
| cave, right of them | 0.016 | 8.3 | 4.0 | 3.1 | 1.0 |
| Moria, right of them | 0.018 | 8.1 | 3.9 | 3.0 | 1.0 |
| inn, under the lines | 0.007 | 9.6 | 4.7 | 3.6 | 1.1 |
| inn, right of them | 0.021 | 7.7 | 3.7 | 2.9 | 1.1 |
| today's engine, clear noon, under / right | 0.002 / 0.146 | 10.5 / 2.8 | 5.1 / 1.4 | 3.9 / 1.0 | 1.3 / 3.0 |
| today's engine, rain with lightning, under / right | 0.003 / 0.217 | 10.4 / 2.0 | 5.1 / 1.0 | 3.9 / 1.3 | 1.2 / 4.1 |

Picture B itself was 0.017 under the lines and 0.020 to their right. Dark blue is hard to read on plain black too (1.3); a place makes it a little worse.

## Try it

    #weather cave        (tunnel moria lava webs crystal den)
    #weather inn         (smithy tower elven smial)
    #weather town night  (forest mirkwood shire mountains river underwater field)
    #weather unlit       the same place without a light; "#weather" alone gives the game's back
    #weather demo places all of them in turn

## What it costs

On mains, window 1716x1056 at 2x, 6 s each, one run, on a machine busy with other builds (so rough): the app's CPU and its share of the GPU were
3 % and 4 % in a field, 6 % and 8 % in a cave, 3 % and 6 % in the inn. A cave with a flame asks for 14 pictures a second, without one 6.
A scene is worked out once, in 60 boxes, two a picture (50 to 80 ms of GPU in all), then only lit; four are kept.

## Checked

Types; 282 unit tests (`tests/place.test.ts` has the settling and the names). Of the reference scenes `play` differs by the season of the map's tiles and
`settings` by the Notices tab; neither picture was updated. Running in and out of a cave a dozen times: cave and map stood still.

## Not done

- Webs among Mirkwood's trees (only in caves). Lightning is not seen in a window.
- Not measured on battery, and not timed with a script for latency.
- Floating panes: seen only in the check page, not in the app.
- `area` and names are matched by words (`place-look.ts`): a room with an odd name gets the plain look of its kind.

## Next

The owner's word on the new strength. Then: the same ceiling for the sky by day (0.15 to 0.22 to the right of the lines, today's engine too), which is
now by far the brightest thing behind text; webs in Mirkwood; a run against latency on a quiet machine.
