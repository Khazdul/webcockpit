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
