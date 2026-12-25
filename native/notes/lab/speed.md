# The Landscape's speed in full screen (lab, 2026-12-25)

3456 x 2160 dots, Iris Xe, on mains. The picture is of 4.4 million dots at rest (`FULL`, styled.ts) and fewer each way while a hand turns it (pace.ts).

## What was dear

- The ground: 8 to 12 ms everywhere. Not by its dots alone: a triangle of a few dots costs as much as one of twenty, and
  at 20 CSS px a room most were such.
- In the woods the trees: 9 to 13 ms, by their triangles (1.7 million counted with those behind).
- The card's compiler runs a large fragment program 8 dots at a time instead of 16 (SIMD8). `tools/map3d/simd.mjs` tells.

## What was done

- The backs of closed things are not drawn (`OPEN` lists what is open: something new of loose blades or leaves belongs there).
- The ground is drawn in patches of four rooms, each with the smallest program that does (`Has`: nothing, water, anything). **What few rooms need goes behind `WILD &&`
  in dusk/ground.ts, and its cells into `wildPatches`**: a chasm for a few rooms had doubled the program of every meadow.
- What stands has a smaller program while no house is open, no tree has its leaves and the weather is fair (`quiet`).
- Four squares of ground a room only from 60 dots a room on, two from 26 on. The light is of each dot's own slope, so only the outline changes.
  The shadow sheet's ground is never finer than what is drawn, or the land throws shadows on itself.
- Pace: nearly half of a picture's time does not go by its dots (0.34 to 0.62 measured), not a quarter: it was coarser than it had to be.
- A turned map moved up to three dots sideways, most at the right and upper edges, when it got its dots back (`Stage.again`).

## Before and after

The card's time for a picture with all its dots, ms (sum of its passes). Before: the state this work began from; after: with all that others added since.

| view (CSS px a room) | before | after | | view | before | after |
|---|---|---|---|---|---|---|
| Mirkwood 30 | 22.4 | 15.4 | | Shire 20 | 19.4 | 13.1 (*) |
| Mirkwood 12 | 21.9 | 14.1 | | Bree 60 | 12.4 | 12.5 (*) |
| Lorien 18 | 26.3 | 16.4 | | Moria 40 | 15.0 | 15.5 |
| Bree 25 | 20.4 | 15.1 | | fields 40 | 14.0 | 13.5 |
| whole land 4 | 19.9 | 17.4 | | | | |

(*) From another run: in the last ones the card's clock was down just there. Night is as day, within the noise.

Turned by a hand, pictures a second (median ms), before and after, both in one turn alone on the card: Mirkwood 30 50 (15.3), 57 (12.6);
Mirkwood 12 54 (14.2), 60 (12.5); Lorien 18 43 (18.7), 53 (14.3); Bree 60 61, 60; Bree 25 50 (15.5), 54 (14.0); Shire 20 51 (15.5), 60 (12.6).
In the woods and at Bree 25 that is with half the dots each way, the least there is. Sharp again 0.16 to 0.18 s after the hand rests.

## What gained nothing

Near ones first; how deep the trees are before their colours; a leaner vertex program; single parts of the fragment sums (0.2 to 0.7 ms each);
ground with fewer triangles only where it is even (there is little such); a smaller program for the houses; the houses without their depth pass (dearer);
the shadow sheet (it is drawn anew once or not at all in a turn).

## Left

- Rain, snow and valley mist use the full programs: nothing of `Has` and `quiet` there.
- A shape of a tree between the full one (110 triangles) and the plain one (26) would take some 2 ms from a wood at 17 to 30 px. It touches the zoom steps.
- A sharper enlarging of the moving picture than the card's own: not tried; it costs some of the dots it would hide the want of.

## How to look

In a shot of `tools/map3d/look.mjs`: `passes: n` (the card's time by pass), `tries: [...]` with it (ways that take turns, `globalThis.TRY`),
`coarse: 0.5` (as if turned), `turn: s` (pictures a second, how coarse, how long till sharp), `unseen` (without the page).
The card's clock moves: the same picture took 16.0 and 20.7 ms a minute apart. Compare only what took turns in one run.
