# Track life: the small living things

What comes by in the app's own sky (`core/sky2/life/`, and the passes `birds`, `meteors`, `aurora`, `night`,
`drift`, `glass`, `perch`, `small`, `wonders`). A plan (`life/plan.ts`) decides what comes when, by weather, hour, season,
terrain, area and chance, with quiet after each; shooting stars keep the web's clock. Season and area:
`life/world.ts`, from GMCP and MUME's calendar.

- Birds: flocks by terrain, geese in a wedge, swans, starlings in a cloud at dusk, swallows before rain, an eagle, bats, an owl.
  One at times sits on a pane's edge, looks about, and flies when much text comes or the weather turns.
- Night: shooting stars, a fireball with a train that drifts apart, showers on a few nights of the year, fireflies, moths, northern lights.
- Seasons: leaves (they lie on floats and in the corner by the dock), petals, thistledown, dust in the sun's rays.
- Glass: drops that grow, run and join; dew; frost flowers; icicles; seldom a spider's web.
- Wonders, only where they belong: a dragon before the moon, fireworks in the Shire, the evening star, a shadow over the stars.
  (The owner took the white ship away; the fireball, the web, the dragon and the drops stay, the northern lights are right.)
- Small things (the owner: "many small things that happen make the client alive"; `passes/small.ts`), more often than the
  wonders and one at a time: they wait while anything else is there, and come rather when it is quiet.

| word | when |
|---|---|
| `snail` | up the iron after rain, at dawn, in fog; leaves a trail; draws in when much text comes |
| `beetle` | a ladybird along an edge, spring and summer days; flies |
| `butterfly`, `dragonfly` | rests on an edge and opens its wings on warm days; by water |
| `mouse`, `rings` | in a building when it is quiet; smoke rings where there is a hearth, a hobbit's hole |
| `roost` | a bat that hangs in a cave |
| `eyes`, `fires` | at night: eyes in the dark; fires on a far hill |
| `feather` | by day; sometimes after a flock has gone over |
| `twin` | two shooting stars at once |
| `drip` | drops down the dock's iron on coming in from the rain |
| `gleam` | a light down the irons when a level is gained |

Crows may come up after much text.

The owner's rule (weather complements the text): what is large lies behind the text, under the shared limit
(`reach.ts`, the engine's "calm"). `openSky()` (`life/life.ts`) says where the free sky is; the rare things aim for it.
In front there are only things on the irons and in the panes' outermost corners, leaves on a float's top edge, moths at
a hood, and what sits: birds and the small things take only an edge where nothing is written or painted above it and no map
is (`life/clear.ts`; the core tells the sky every 0.9 s, when it has changed, where words, bars, shields, portrait and map
are). They go when something comes there. What flies to its edge passes behind all that. In `sky-sheet.mjs`
words keep 87 to 97 % of their contrast in 16 scenes, 76 to 83 % when a long line runs across the sky (the limit
is 75); nothing in front hides a word.

## Try it

    tools/lab-build.sh, then start the program it names (the new weather is on in the lab)
    #weather demo life                       all of it in about six minutes; #weather stop
    #weather night winter aurora             #weather xyz lists all the words
    #weather day autumn leaves perch         spring, summer, autumn, winter hold a season
    #weather                                 the game's own again

## Cost

The app at 1716 x 1056, 2x, on mains, before the sky's rain, fog and snow were merged in, with other tracks at work on the
machine. Share of one core and of the card's time, over 3 s each:

| | processor | card |
|---|---|---|
| clear sky, nothing there | 3 to 6 % | 3 to 10 % |
| northern lights | 3 to 7 % | 4 to 10 % |
| leaves, a bird on a pane | 3 to 8 % | 6 to 10 % |
| drops | 1 to 8 % | 1 to 11 % |
| starlings (420), fireworks | 6 to 9 % (was 16 to 24) | 8 to 14 % (was 15 to 25) |
| the small things, one at a time | 3 to 14 % | not measured |

The card's share is at 1200 to 1400 MHz; at its idle clock of 300 MHz the same work reads 13 to 27 %, as for anything at 30
pictures a second. The cloud of starlings thinks in 0.21 ms a step (was 2.64).

A thing that is not there is not drawn. Programs are made one step at a time between pictures in the first seconds, and a
thing comes only when all are ready (`gl.ts` `later`, `prepare`). With the shader cache off, 14 things asked for one after the other: the longest
hold of a picture was 141 ms and more before, and is one of 47 ms now; single steps of 4 to 70 ms before the first thing comes.

## Movement

Filmed from the engine at 30 pictures a second of its own time (`sky-sheet.mjs`, `film` with `crop`), not from the window: there is no
recorder on the machine. Looked at in stills from the films and measured picture to picture: no jump in the sky. Found and put right:
soaring birds pointed up to 11 degrees beside their way; swallows, bats and starlings could turn round on the spot (a test
holds them now); geese began far under the text; the starlings went in under it for most of their time.

## Not done

- Nobody has watched it move in the window: only films of the engine, by stills and numbers.
- How often things come is a guess (a test holds a summer's day to 9 to 64 things an hour, the small ones with them).
- Drops and the web are drawn at one px a logical px, as all behind the text: softer than the panes.
- MUME names few areas: the wonders go by room names too, and are missed where neither says it.
- `scenes.mjs`: `settings` and `play` differ from the reference, as they do in a lab build without this track.

## Next

Watch a real evening and set how often things come; draw the sky itself more seldom under
what moves at 30 a second (0.4 ms a picture; track sky's).
