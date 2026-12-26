# The near view of the land: the film at dusk

Direction c of three (art-a, art-b, art-c), chosen by the owner on 24 December, with a's hobbit holes and b's cobbles. It is the only near view: the old houses, walls and mounds are gone.

From some 30 px a room and nearer. The light and the air carry it: shade in every corner, warm windows that throw their light on the street, laid stone and turf with a grain of their own, a haze towards the sun.
All of it is made in code; nothing is taken from anybody's pictures or models. Lies in `core/map3d/land/dusk/`; the rest of the land only calls it.

## What is there

| File | What | Can it be taken alone |
|---|---|---|
| `kit.ts` | A builder of shapes with the shade in their corners reckoned in | yes, everything below uses it |
| `houses.ts`, `folk.ts` | 21 kinds of house for a room alone, near and plain (some in two shapes, the Elves' in three: `home:elven:2`); who builds what (the atlas says who lives there, the room's name says what it is) | with `kit`, `glsl`, `matter`, `place` |
| `halls.ts` | Houses of several rooms: one roof in pieces that meet (tiles, thatch, leaf, hewn stone, boards), on every house that is not a ruin; one that is wide both ways has long ridges side by side with gutters between (`valley`), porches, chimneys | as above |
| `insides.ts` | An open house: floor, walls cut off, and what the room is for (tavern, kitchen, bedroom, study, smithy, stable ...) | as above |
| `hobbits.ts` | Hobbits' holes: closed, a hill with a round door, beds and a fence; open, cut out of its hill, whose edge is the outer wall | as above |
| `yards.ts` | Walls, hedges, fences and gates by people; wells, lamps, carts, stalls, signposts, benches | as above |
| `trees.ts` | Trees with leaves and needles, from 70 px a room; a grove round what elves have built (`grow.ts`) | yes |
| `ground.ts`, `paint.ts` | The ground: cobbles and flags with grass at their edges, mud, grass, earth, wet shores, the kerb of a barrow, a cave's mouth | needs `matter` and `touch` |
| `matter.ts` | 14 materials, 512 x 512 each, painted on the card once | yes |
| `touch.ts` | A sheet over the whole map, 6 dots a room: shade round what stands, the windows' light, paving; a second one for the light of two of the four hours (21 MB) | yes |
| `glsl.ts` | The houses' shader; `film` (the tone) and `aired` (the haze), which the ground, trees and mist share; the glow round lamps | `film`/`aired` alone: two lines in each shader |

Rules kept: a room's middle and its ways out are free (tested); hidden doors stay violet; a house one is in opens, and so does a hobbits' hill; nothing is baked while the view moves; a still picture asks for no frames.

**Dusk**: `lastLight` (glsl.ts) lifts the ground and the trees between the lamps, most when it is half dark, not at all by day or in full night.
**Lit windows on the ground**: a house keeps one of four hours (`HOURS` in touch.ts; the first is up all night, with street lamps and hearths), and each hour's light has a channel of its own (`uTouch` g and b, `uHoused` r and g), so that the card may read between the dots.
There used to be one channel of light and one with the house's number. Read between two dots, the number went through other houses' numbers, some of which had gone to bed: thin dark lines along the light, late at night only (`late` in `sky`; without it `look.mjs` did not show them).
Check: `node native/tools/map3d/streaks.mjs <folder>` draws four places early and late and looks for thin lines in the one over the other (0.2 to 1.2 a thousand now; 6 and more then).
Rule: a sheet that is read between its dots holds amounts, never numbers of things.
**Gates**: a door out of doors is a gate in a short fence, a hedge, a wall or the rock, by its name on the map (`CALLED` in place.ts) or by the people there; a round door is only in a hole's own front.
**Hidden doors**: a skin + `HIDES` (glsl.ts) makes a house's own door violet; one in another wall is a low leaf against it (`yard:doorSecret`, `place.ts` `secrets`). Hidden stairs: a violet runner on the steps, a violet tinge in a ladder or a kerb.
**Stairs** (`../stairs.ts`) are of the houses' stuffs (`DUSK_GLSL`), pale among the Elves (`made` + 8), shaded and lit by `touch.ts` like the rest.
**`Dusk.bare`**: the houses without a roof; everything else covers its stairs (`Style.covers`).

Seams outside the folder: `bake.ts` (`painters` takes another paint, `GROUND_GLSL` is exported), `grow.ts` (`home`, `hole`: a hobbit's hole is a house among houses; the elves' groves), `live.ts` (smoke comes from our chimneys, the mill's sails), `index.ts` (`Dusk` is made, drawn and let go; leaves are drawn twice).

## No step as one zooms

What is switched by size changes the whole picture at one notch of the wheel; what is mixed by size does not. Check: `node native/tools/map3d/steps.mjs <folder>` (3 to 5 minutes) draws ten places from 210 to 3 px a room and
back, 2.5 % at a time, on 1 and 2 dots a CSS px, and ends with 1 when a change stands out from those beside it, or when a place is another when one comes back to it. What it found, and what is there instead:

- Leaves came at once at 70 px, and the woods turned another colour. Now the plain crown itself is the leafy tree's heart (`onHeart`, `dusk/trees.ts`): from `LEAFY` 70 px tufts grow at its edge (`uCards`), and the heart shrinks and darkens behind them (`uFull`, `uDark`) until `LEAVES` 90. A fir is its three cones with boughs that grow out of them. Of a tree's leaves only the share that size calls for is drawn (`grow`; in an order that spreads any share over the crown): at 70 px it has hardly more than a plain one. Stem and heart are drawn as what is solid (`Things.solid`: culled, the small program, no depth first); only the cards go the dear way (depth first, `discard`, both sides). Webs and the leaves on climbing trees begin there too (`STEPS.web`). Never two trees drawn at once: that cost 14 ms.
- The shadows of the houses' small parts went at 75 px: now at `FINE_SHADE` 40, where nobody sees them go.
- The clouds' shadows went at 13 px: now less and less from 33 down. The tussocks came at 110 dots: now from 90 to 190.
- A shadow map made from far away stayed when one came near: it is made anew when it is for more than 1.6 times as wide a picture.
- Round crowns became tents of four sides at 6.5 px, and a wood of oaks became firs: `ball()` in `shapes.ts`, 7 triangles.
- `cam.scale` is CSS px a room, `px`/`uPx` the screen's own dots. A switch by what one can see goes by dots, one by what a card can bear by either, but say which: some of these stood at half the size on the owner's screen.

## A map that is only looked at

- `Life` (`live.ts`: smoke, flames, flags, sails, birds, glow-worms, fish) is drawn as the rain is, on the land that is kept (`Style.air`), 15 pictures a second and 30 with birds. A picture with one sample a dot: cloth and sails have soft edges of their own (`edge()`).
- What changes the land itself (clouds' shadows, water, crowns) asks at one beat, `Frame.beat` (`core/map3d/beat.ts`): the screen's own pictures, every one, every second or every third. Never a time of one's own.
- Crowns ask from 24 px a room, with a wood in the picture, at the level's pace.
- The clouds' shadows ask when they have gone some 4 CSS px, at most ten times a second and at least four.
- The card's share of the time at rest, before and now by turns, 3456 x 2160, on mains (25 December, `rest` in `look.mjs`): Bree at 60 px 43 and 25 %, at 15 px 36 and 21, a wood at 45 px 39 and 30, Bree by night 52 and 31.
  At the battery's pace (the switch, still on mains): 35 and 20, 37 and 16, 50 and 17. A small sample, 3 s each: some points up or down mean nothing.
- A picture that has not been on the screen (`mapShown`, `app/src/main.rs`: the compositor says when) is the last one until somebody sees it: `platforms/linux/tools/map-rest.sh`.

## One wind (`wind.ts`)

There used to be one gust every 21 s for the whole land and stillness between, so that nothing asked for a picture: the owner saw jerks at even intervals. Now the wind never rests.
- `Wind.step` adds up what has been carried and turned, never the time that has gone times the wind: else a change of weather throws sails, clouds and crowns to another place. Weather changes a pace, never a place.
- `gust(p)` (`GUST_GLSL`): three fronts of lengths and paces that share no beat, bent across the wind, times a strength that is uneven in time (`gustAt`, never under 0.3). Grass, reeds, flags, washing, weathercocks, smoke and boats ask the same function.
- `swayed` (`SWAY_GLSL`): from a tree's place come its own pace, moment, strength, and direction; large ones are slower. `GIVES` says by tone how far a kind bends and how its leaves tremble (firs stiff, willows soft, birches shimmer). The crown's parts go after the stem, the cards of leaves tremble on top.
- The sway's clock begins anew after 2000 pi seconds and every pace is a whole number of turns in that time (`even`): nobody sees it.
- It fades from 40 to 24 px a room, trees and shadows alike, and only then stops asking for pictures.

What grows in a room: first what its own name says (`saysOf` in `grow.ts`: needles, birches, willows, holly, oaks and the like, beeches; several are mixed), then what a wood's text tells of the place itself (not of the north, the distance, needles on the ground, or trees with a "no" or a "like" just before them), then the block of 6 x 6 and the land.
Mirkwood, Fangorn, the Old Forest and Lorien keep their own broad-leaved trees, and give way only half where another sort is just told of. On the map of 25 December it changed about 625 of 6900 rooms with trees, 190 of them by name.

How much it sways: `SWAYS` in `wind.ts`, one number for each weather (a share of what the owner first saw and found a little too much, 25 December), and `SINGLE` for leaves seen one by one.
Followed in films at 30 pictures a second, a place in a wood moves 0.45 times as far a second as before in fair weather, 0.42 in rain, 0.63 in a storm (the rain itself is in that); never still.

## Levels (`levels.ts`, the woods' columns)

| | leaves come (px a room) | crowns | on the ground |
|---|---|---|---|
| Low | 78 to 130 | six in ten of the tufts, larger; three in four of the trees, larger | |
| Medium | 72 to 106 | most of the tufts, a little larger | |
| High | 70 to 90 | tufts | |
| Max | 44 to 68 | sprays of single leaves by kind of tree (`sprays.ts`), 3.4 times as many cards, twigs, bark in ridges, light through the leaves, the shadow of the leaves themselves | grass and flowers (`grass.ts`), a falling leaf a room |
| Extreme | 22 to 80 | 9 times as many | three times the grass, from 30 px; three falling leaves |

A spray is 192 x 192, painted in code once: how far a dot is from a leaf's edge, so that it stays sharp near by and thins evenly from afar; its edges are smoothed by the samples of a dot (alpha to coverage).
Grass keeps nothing for the map: one room's tufts are a mesh, each corner asks the ground's own pictures whether grass grows there (green, not paved, not wet, not on a stair), and is lit there, so that a dot of it costs next to nothing.

Milliseconds a picture, 3456 x 2160, Iris Xe at 1400 MHz, on mains, alone, the wind on (25 December, 7b39b94a; Extreme from four pictures each, the others from about twenty):

| | Mirkwood 30 px | 60 px | 100 px | Lorien 60 px | a meadow 110 px |
|---|---|---|---|---|---|
| Low | 10.4 | 8.2 | 7.8 | 9.1 | 7.8 |
| Medium | 15.7 | 12.4 | 13.6 | 13.0 | 10.9 |
| High | 18.9 | 14.6 | 17.0 | 15.8 | 13.4 |
| Max | 25.8 | 50.2 | 40.4 | 42.9 | 27.2 |
| Extreme | 142.5 | 154.2 | 126.6 | 137.5 | 65.3 |

That only four in ten leaves throw a shadow made Max no cheaper (49.2 to 50.2 at 60 px, in runs of their own). Shapes and sprays take some 3 MB on Extreme by reckoning.
Zooming (`steps.mjs`, Mirkwood and Lorien, 1 and 2 dots a px): no step on Low to Max. Extreme at 1 dot a px has small changes at 26 to 31 px in Mirkwood (under 1 of 255 in the mean); the cause is not found.

## How it keeps its price

- What stands is drawn first as depth only, then coloured with `EQUAL`: each dot once, however many leaves lie behind each other. (A wood at 60 px a room: 64 ms before, 28 after, on a busy card.)
- `textureLod` with the size reckoned once, not `textureGrad`. The sheet of `touch.ts` has smaller sizes: read whole from high up it was most of the ground's extra price.
- From high up (40 dots a room and less) the ground has a program without what is only seen near.

- Shapes by rank (`../rank.ts`): three of each house and wall; the far one (`far.ts`) has some twenty triangles in the same materials, from 12 px down; small things and porches go at 13.
- `discard` only in the program for trees with leaves: with it in the common one a wood cost 5 ms more, for the card then draws what is hidden too.
- The sea of mist and its drift are reckoned only where there is some of it.
- The finest sheets of the ground begin at 10 px a room, not 7: the smaller triangles cost 5 ms there and showed nothing.

## What it costs

Milliseconds a frame with the view moving, 3456 x 2160, Iris Xe, on mains, nobody else on the card (25 December). The land of `native/lab` before the merge (2b95e28f) and this
one, with everything in, take turns frame by frame in one page (`bench` in `look.mjs`; best eighth).

| px a room | where | before | now | more |
|---|---|---|---|---|
| 110 | Bree | 9.7 | 11.8 | 2.1 |
| 60 | Bree | 11.1 | 13.4 | 2.3 |
| 60 | Bree, night | 11.2 | 13.5 | 2.3 |
| 60 | Bree, seen lower | 14.2 | 16.5 | 2.3 |
| 60 | a wood | 15.5 | 16.5 | 1.0 |
| 30 | Bree | 16.1 | 17.6 | 1.5 |
| 18 | Bree | 21.1 | 21.9 | 0.8 |
| 12 | Bree | 17.8 | 18.3 | 0.5 |
| 9.5 | Bree | 15.5 | 15.6 | 0.1 |
| 8 | Bree | 16.2 | 16.2 | 0.0 |
| 5 | Bree | 18.0 | 18.2 | 0.2 |

In the app, full screen (`drag.sh land`, by turns, others on the card 1 %), pictures a second in the four seconds of a turn, then the wheel: near (`ZOOM=6`) 65, 66, 66, 65, 64 against 66, 66, 66, 66, 64;
`ZOOM=-9` 66, 66, 64, 56, 60 against 65, 66, 65, 56, 60; `ZOOM=-16` 65, 66, 64, 65, 59 against 65, 65, 64, 64, 58. With no notches 65, 66, 64, 66, 61 against 65, 66, 66, 64, 62 (these last with the gates in, and `ZOOM=-9` again: alike). The hand is 12 to 15 ms ahead near, against 10 to 12.
Getting ready: 1.45 s of work in all, the longest piece 122 ms. Triangles in the picture: `TRIANGLES=1`, tests/dusk.test.ts.

To compare two builds in the app, look at the pictures too (`PICTURE=`): two trees built in one target folder may both get the first one's TypeScript, for cargo goes by the files' times.
`touch app/build.rs` first, or give each a folder.

## Weather

The near ground, houses and streets take wet, puddles, snow, flashes and valley mist from `../weather`. Two things mended on the way:
snow lay thinner on roads in squares (now it goes over from room to room), and the moon's road lay in the water while the sun was up (`weather/index.ts`: it went by how dark the day was).

## Not done, or not good enough

- The outsides of large caves are a flat field of rock with a kerb.
- Rivendell still has many marks of ways up and down: they are what the map knows, and are left.
- Not looked at on Windows or macOS.

## The sun creeps (25 December, in native/lab as 57b8d5de)

The hour goes on in steps of 0.004 of the day and the light creeps there with the pictures the land draws anyway, one a
second at the least (one in two on battery). Card's share at rest, Bree 60 px, 3456 x 2160: 40 and 43 % before, 37 and
39 now; at battery's pace (set by hand, on mains) 34 and 35 before, 34 now.

## The leaves, 70 to 90 px (25 December)

Stem and heart are drawn solid, the cards of leaves by themselves, and only so many as have come. They come one after the other
(`Things.grow`), each over 0.6 of the stretch (`EACH_CARD`), in an order that gives every share as much of the crown's top as of the rest:
before, each kind's trees all got the same handful at one step, and that was what showed in Lorien whatever the curve was. `steps.mjs`: no step at
any of the ten places, with limits of 2/6/20 instead of 4/9/85. (Its first picture was of another moment of the wind; mended.)

Card's ms at 1400 MHz by turns in the same page, native/lab / this, 3456 x 2160, mains:

| px | Lorien | Mirkwood | pines |
|---|---|---|---|
| 45 | 17.7 / 17.8 | 16.5 / 16.3 | 16.9 / 16.9 |
| 55 | 16.3 / 16.3 | 14.9 / 14.8 | 15.4 / 15.3 |
| 65 | 15.2 / 15.2 | 13.6 / 13.7 | 14.0 / 14.1 |
| 72 | 18.7 / 15.3 | 24.1 / 16.3 | 20.1 / 14.6 |
| 76 | 18.2 / 15.3 | 23.8 / 17.8 | 19.4 / 15.1 |
| 80 | 17.9 / 15.9 | 23.3 / 18.9 | 19.0 / 16.4 |
| 84 | 17.1 / 15.7 | 22.9 / 19.1 | 18.4 / 16.8 |
| 90 | 15.5 / 14.6 | 21.5 / 18.2 | 18.1 / 16.9 |

(Lorien at 76 and the pines at 90: the clock was lower, 1 to 3 pictures counted; in cycles they are 25.0 / 21.2 and 23.8 / 22.0 million.)

## Fireflies and moths (live.ts, `Puff.WORM`, `flies`)

The owner found what flies at night too large and distinct. It was a soft disc of 0.055 rooms, so it grew with the zoom. Now it is a point of 1.5 CSS px at every zoom
that drifts slowly and comes and goes in long breaths. Fireflies keep to fields and brush beside a wood or water, low in the land; pale moths keep to lamps on posts.
A lamp has three moths; a place with fireflies has a company (`company`): mostly 5 to 9 (4 to 8 of them lit), often 11 to 16 where water
meets a wood, seldom one alone, 2 to 4 on Low. They wander about a middle that drifts, each with its own way, height and breath, and some always rest. At most `Level.flies` places are in the picture, always the same ones by lot, and the last of them fade as the view goes. From Medium up (`Level.pools`)
each firefly throws a faint light on the land under it, wider and fainter the higher it flies, broken by the ripples on water, and each fainter the larger the company is. It is one more puff, no light of its own.
None in rain, snow or fog, fewer when clouds come.
The small movements of fire, smoke, water, grass and leaves are as they were: the owner wants a say about them first (the reviewer has the list).
The light on the ground was first a square laid flat, and where the land's own bumps came through it there were holes with sharp edges in the light: the owner saw
shadows. Now each dot looks up where it meets the land in a small ball about the place. `node native/tools/map3d/pools.mjs` draws places with the light and without, and fails
where a dot is darker for it or the light has an edge on even land.

## Clouds' shadows, foam, rings (the owner's answers about what moves)

- Clouds' shadows: only a little fainter than they were (0.55 for 0.62), the same shape, edges and drift. Half as dark with wider rims was tried, and the owner found far too much taken away.
- Foam along shores (dusk/ground.ts, `lace`): it goes to and fro three quarters as far and a little slower, 13 % fainter. Where the water is white nothing is changed.
- A fish's rings (`Puff.RING`, `rings`, `FISH`): three on one quad, coming in softly, each slower, thinner and fainter the farther out, up to 0.78 rooms in up to 8.5 s (at most some 10 levels over the still water, where the first try had 40), bent and broken by the
  ripples, none on the shore, taken along by a stream. Where one came up it stays when the view goes. Fish begin only while something else moves the picture (birds, smoke); one
  that has begun is drawn to its end. Fewer begin than before (three in 14 s, not in 7).
- Camp fires, torches, rapids, smoke and birds are to stay as they are.
