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

