# Track life: the small living things

What comes by in the app's own sky (`core/sky2/life/`, and the passes `birds`, `meteors`, `aurora`, `night`,
`drift`, `glass`, `perch`, `wonders`). A plan (`life/plan.ts`) decides what comes when, by weather, hour, season,
terrain, area and chance, with quiet after each; shooting stars keep the web's clock. Season and area:
`life/world.ts`, from GMCP and MUME's calendar.

- Birds: flocks by terrain, geese in a wedge, swans, starlings in a cloud at dusk, swallows before rain, an eagle, bats, an owl.
  One at times sits on a pane's edge, looks about, and flies when much text comes or the weather turns.
- Night: shooting stars, a fireball with a train that drifts apart, showers on a few nights of the year, fireflies, moths, northern lights.
- Seasons: leaves (they lie on floats and in the corner by the dock), petals, thistledown, dust in the sun's rays.
- Glass: drops that grow, run and join; dew; frost flowers; icicles; seldom a spider's web.
- Wonders, only where they belong: a dragon before the moon, a white ship, fireworks in the Shire, the evening star, a shadow over the stars.

The owner's rule (weather complements the text): what is large lies behind the text, under the shared limit
(`reach.ts`, the engine's "calm"). `openSky()` (`life/life.ts`) says where the free sky is; the rare things aim for it.
In front there are only things on the irons and in the panes' outermost corners, leaves on a float's top edge, moths at
a hood, and the sitting bird, which keeps to a float's top or a line with the map above it. In `sky-sheet.mjs`
words keep 87 to 97 % of their contrast in 16 scenes, 76 to 83 % when a long line runs across the sky (the limit
is 75); nothing in front hides a word.

## Try it

    tools/lab-build.sh, then start the program it names (the new weather is on in the lab)
    #weather demo life                       all of it in about four minutes; #weather stop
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
| starlings (420), then fireworks | 16 to 24 % | 15 to 25 % |

A thing that is not there is not drawn. The first time a thing comes its program is made, some 100 to 400 ms on the
weather's own thread in the check page: the sky may stand still for that moment, the text does not wait.

## Not done

- Nobody has watched it move at full rate: it is judged from strips of pictures and stills of the app.
- How often things come is a guess (a test holds a summer's day to 9 to 44 things an hour).
- Drops and the web are drawn at one px a logical px, as all behind the text: softer than the panes.
- MUME names few areas: the wonders go by room names too, and are missed where neither says it.
- `scenes.mjs`: `settings` and `play` differ from the reference, as they do in a lab build without this track.

## Next

Watch a real evening and set how often things come; let the starlings cost less (new arrays for every neighbour, each step);
make the programs one by one while nothing happens, so that the first of a kind does not stop the sky.
