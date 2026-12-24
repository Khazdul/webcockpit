# The near view of the land, direction c: the film at dusk

From some 30 px a room and nearer. The light and the air carry it: shade in every corner, warm windows that throw their light on the street, laid stone and turf with a grain of their own, a haze towards the sun.
All of it is made in code; nothing is taken from anybody's pictures or models. Lies in `core/map3d/land/dusk/`; the rest of the land only calls it.

## What is there

| File | What | Can it be taken alone |
|---|---|---|
| `kit.ts` | A builder of shapes with the shade in their corners reckoned in | yes, everything below uses it |
| `houses.ts`, `folk.ts` | 21 kinds of house for a room alone, near and plain; who builds what (the atlas says who lives there, the room's name says what it is) | with `kit`, `glsl`, `matter`, `place` |
| `halls.ts` | Houses of several rooms: one roof in pieces that meet (tiles, thatch, turf, leaf, hewn stone, boards), porches, chimneys | as above |
| `insides.ts` | An open house: floor, walls cut off, and what the room is for (tavern, kitchen, bedroom, study, smithy, stable ...); hobbits' holes are furnished too (`den:`) | as above |
| `yards.ts` | Walls, hedges, fences and gates by people; wells, lamps, carts, stalls, signposts, benches | as above |
| `trees.ts` | Trees with leaves and needles, from 70 px a room; a grove round what elves have built (`grow.ts`) | yes |
| `ground.ts`, `paint.ts` | The ground: cobbles and flags under mud, grass, earth, wet shores, the kerb of a barrow, a cave's mouth | needs `matter` and `touch` |
| `matter.ts` | 14 materials, 512 x 512 each, painted on the card once | yes |
| `touch.ts` | A sheet over the whole map, 6 dots a room: shade round what stands, the windows' light, paving | yes |
| `glsl.ts` | The houses' shader; `film` (the tone) and `aired` (the haze), which the ground, trees and mist share; the glow round lamps | `film`/`aired` alone: two lines in each shader |

Rules kept: a room's middle and its ways out are free (tested); hidden doors stay violet; a house one is in opens, and so does a hobbits' hill; nothing is baked while the view moves; a still picture asks for no frames.

Seams outside the folder: `bake.ts` (`painters` takes another paint, `GROUND_GLSL` is exported), `grow.ts` (`built` off: no houses, walls or mounds; the elves' groves), `live.ts` (smoke comes from our chimneys, the mill's sails), `index.ts` (`Dusk` is made, drawn and let go; leaves are drawn twice).

## How it keeps its price

- What stands is drawn first as depth only, then coloured with `EQUAL`: each dot once, however many leaves lie behind each other. (A wood at 60 px a room: 64 ms before, 28 after, on a busy card.)
- `textureLod` with the size reckoned once, not `textureGrad`. The sheet of `touch.ts` has smaller sizes: read whole from high up it was most of the ground's extra price.
- From high up (26 dots a room and less) the ground has a program without what is only seen near.

- Shapes by rank (`../rank.ts`): three of each house and wall; the far one (`far.ts`) has some twenty triangles in the same materials.
- `discard` only in the program for trees with leaves: with it in the common one a wood cost 5 ms more, for the card then draws what is hidden too.
- The sea of mist and its drift are reckoned only where there is some of it.
- The finest sheets of the ground begin at 10 px a room, not 7: the smaller triangles cost 5 ms there and showed nothing.

## What it costs

Milliseconds a frame with the view moving, 3456 x 2160, Iris Xe. The land of `native/lab` (669524ba) and this one take turns, frame by frame, in one page
(`bench` in `look.mjs`; best eighth). The land's own coarser ground from 10 px down (ebbe6435) came after: at 8 and 9.5 px the old land may be some ms quicker than here. On battery, both alike; a busy card gives larger numbers for both.

| px a room | where | before | now | more |
|---|---|---|---|---|
| 110 | Bree | 10.2 | 12.5 | 2.3 |
| 60 | Bree | 11.6 | 13.9 | 2.3 |
| 60 | Bree, night | 12.2 | 14.5 | 2.3 |
| 60 | Bree, seen lower | 15.6 | 17.7 | 2.1 |
| 60 | a wood | 15.6 | 16.4 | 0.8 |
| 30 | Bree | 17.5 | 20.5 | 3.0 |
| 18 | Bree | 23.6 | 26.4 | 2.8 |
| 12 | Bree | 22.1 | 23.4 | 1.3 |
| 9.5 | Bree | 16.6 | 17.3 | 0.7 |
| 8 | Bree | 16.5 | 16.9 | 0.4 |
| 5 | Bree | 18.8 | 18.1 | -0.7 |

In the app (`drag.sh land`) only the run at `ZOOM=-9` was undisturbed: 51-66 pictures/s against 57-66. The near ones were spoilt by others on the card, and
that build is older than the last two savings: to be run again on a quiet machine, on mains.
Getting ready: 1.4 s of work in all on a fairly calm machine, some 0.3 s more than before (2.3 s on a busy one). Triangles in the picture: 430 000 to 880 000 (`TRIANGLES=1`, tests/dusk.test.ts).

## Weather

The near ground, houses and streets take wet, puddles, snow, flashes and valley mist from `../weather`. Two things mended on the way:
snow lay thinner on roads in squares (now it goes over from room to room), and the moon's road lay in the water while the sun was up (`weather/index.ts`: it went by how dark the day was).

## Not done, or not good enough

- Bag End from inside is a box with thick straight walls: a hobbit's hole should have round passages.
- Tables, stools and other small things are spidery close by.
- Rivendell's paving lies as islands in the grass with straight walks between; the elves' houses are much alike.
- The outsides of large caves are a flat field of rock with a kerb.
- Houses of very many rooms have no roof, as before, and stand out as brown floors from high up.
- Not looked at in the app's own window by eye, nor on Windows or macOS.

## Next

1. `drag.sh land` on a quiet machine, both builds, at 0, 6 and -9 notches.
2. Round walls for hobbits' holes; then the elves' courts.
