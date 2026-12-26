# The Landscape's speed in full screen (lab, 2026-12-25)

3456 x 2160 dots, Iris Xe, on mains. The picture is of 4.4 million dots at rest (`FULL`, styled.ts) and fewer each way while a hand turns it (pace.ts).

## What was dear

- The ground: 8 to 12 ms everywhere. Not by its dots alone: a triangle of a few dots costs as much as one of twenty, and
  at 20 CSS px a room most were such.
- In the woods the trees: 9 to 13 ms, by their triangles (1.7 million counted with those behind).
- The card's compiler runs a large fragment program 8 dots at a time instead of 16 (SIMD8). `tools/map3d/simd.mjs` tells.

## What was done

- The backs of closed things are not drawn (`OPEN` lists what is open: something new of loose blades or leaves belongs there).
- The ground is drawn in patches of four rooms, each with the smallest program that does (`Has`: nothing, water, rock that is shut, anything; and by `Damp`: fair, only wet, any weather). **What few rooms need goes behind `WILD &&` (`OPEN &&`: only in an open cave or a chasm)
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

- Rain, snow and valley mist: the things that stand have no smaller program there (`quiet`). A ground program for snow alone gained 0.2 ms: not worth two more.
- A shape of a tree between the full one (110 triangles) and the plain one (26) would take some 2 ms from a wood at 17 to 30 px. It touches the zoom steps.
- A sharper enlarging of the moving picture than the card's own: not tried; it costs some of the dots it would hide the want of.

## How to look

In a shot of `tools/map3d/look.mjs`: `passes: n` (the card's time by pass), `tries: [...]` with it (ways that take turns, `globalThis.TRY`),
`coarse: 0.5` (as if turned), `turn: s` (pictures a second, how coarse, how long till sharp), `unseen` (without the page).
The card's clock moves: the same picture took 14.4 and 19.6 ms (below). Compare only what took turns in one run, or count cycles: `each: true`
beside `tools/map3d/clock.mjs`. In `tries` let a way run twice and one stand for nothing (the same program, another name): a program still being
built is not drawn with, and what is drawn instead is counted as if it were.

## The morning after: Bree at 60

**Why it was uneven (13.0 to 20.4 ms):** the card's clock. In the slow runs it stood at 950 to 1100 MHz instead of 1400 through the whole shot, with no
reason given for it (`throttle_reason_*` all 0); counted in cycles slow and fast are the same (18 to 20 million). The version before the night does it too. Nothing of
ours runs some times and not others.

**What the night cost** at 1400 MHz, ms, and after the mend (the clean series' view, 50 pictures):

| Bree 60 | before the night | the night | mended |
|---|---|---|---|
| day | 13.1 | 14.4 | 13.7 |
| night | 13.3 | 14.6 | 14.0 |
| rain | 15.1 | 17.2 | 15.9 |
| snow | 13.8 | 16.1 | 15.4 |

It was nearly all in the ground: by day a quarter of Bree's patches had the full program for the rock in them, in rain and snow all of them did, with the caves and
chasms of the night in it. Shut rock has a program of its own now, the small ones are there in all weathers, and how grey a dot is is worked out before the light, not after.
What is left is no one thing: in rain and snow taking out any of four (the gust, the soft sun, the grey, the wet's shine) gave the same 0.5, for the program lies at a limit
of the compiler's. The houses' share is 0.4: there are more of them, with more on them.

## Smooth, and five levels

The owner, playing on mains: movement on the map is jerky, tree shadows step once a second. The causes, all of time and none of the card:
the land had 10 pictures a second, smoke 15 and birds 30, each at moments of its own; the shadow sheet was made anew every other second, fitted
anew, so that every edge jumped; and pictures began every 15 ms on a screen that shows one every 16.7.

**The beat** (`core/map3d/beat.ts`). The window tells when the screen showed our last picture (`host.mapScreen`). The next begins so that it lies ready for the
one that is meant, in the middle of the time there is. What moves by itself is drawn at every, every second or every third of the screen's
pictures: from what a picture takes, against the share of the card's time that its level may have. Down after a quarter of a second, up only after ten seconds (after two and a half where it was under 30 a second).

**Two sheets of shadows, both still** (`core/map3d/land/sun.ts`). For a while the one sheet was drawn with every picture, and the owner saw every
edge float back and forth: a sheet's axes turn with the sun, so its dots fall on other places of an edge each time. Now the shadows' sun goes in
steps, one sheet for the last and one for the next, and the picture goes over from the one to the other as evenly as the sun goes. A step moves the end of a
shadow three rooms long by 2.5 dots, less than an edge is soft. A sheet lies flat on the land, and all is pushed down
on it along the light: so its dots lie fast on the ground, at whole numbers from the land's own origin and in a few fixed sizes, and a dot of ground is shaded or lit once as the sun goes by, never back.
Nothing sways in a sheet: crowns do, their shadows do not. The shadows' sun goes half as far round as the real one and is never under 20 degrees.

**Walking.** The glide of the view and of the token lasts nine tenths of the time between two rooms (at most 0.45 s), so that the pace is even. A
single step is as quick as before; while one runs the view is up to a room behind.

**The levels** are the table in `core/map3d/levels.ts` and nothing else; a look is made for one, and a change fades over from the old. Auto begins at High, goes down
when whole pictures take over 29 ms for six seconds (two over 70), up to Max only on a card that is about three times as quick as the laptop's, never to Extreme. Gone
down, it tries High once more after a quiet minute, for another program may have had the card; then no more. On battery Auto has at most 20 pictures a second; a level chosen by hand keeps its pace. A chosen level whose pictures take over
55 ms is said to be too much, in the map, with one press to the next one down. Such pictures leave the card free a good part of the time, for the text.

A trap: the app's WebGL knows only the constants written in `gl-shim.js`. A missing one is `undefined`, which GL takes for 0 and says nothing: the sheet had no size and the
land lay in shadow at noon, in the app only. `tests/gl-shim.test.ts` looks for that now.

**Numbers**, in the app, on a compositor of 3456x2160 that shows 60 a second, on mains, Bree and Mirkwood at rest: pictures a second, the usual gap between two in ms, and
ms a picture (the card's clock goes down in the pane, so those ms say little there).

| | pane | full screen | a picture, full screen |
|---|---|---|---|
| before | 10 (the land) | 10 | |
| Low | 30 (33.6) | 30 (33.6) | 14 to 17 at 700 MHz; 7.9 to 9.6 at 1400 |
| Medium | 30 (33.6) | 30 (33.6) | 17 to 18 at 1150; 11 to 14 at 1400 |
| High | 54 to 58 (16.8) | 30 (33.6) | 18 to 19 at 1400 |
| Max | 54 to 57 in the wood, 30 in Bree | 29 in the wood; 20 (50.4) at night and in Bree | 25 to 30 at 1400 |
| Extreme | 30, 20 in the wood | 7 to 9 | 80 to 88 at 1400 |
| Auto on battery | 20 (50.5) | 20 | |

Nine gaps in ten are within 0.5 ms of the usual one; the longest in five seconds is as a rule one picture of the screen more. Other programs on the card make longer ones. Low's work a picture against High's:
11.1 against 19.2 million cycles in Bree and 13.2 against 23.6 in Mirkwood, full screen; in the pane a tenth to a third less, and half as many pictures.
The app's graphics memory: 0.8 GB on High and 1.1 on Extreme with the map in its pane, 1.8 GB on Extreme with it full screen.
**The text** (server's write to picture, median ms, two series): before 1.51 and 1.54, now 1.35 and 1.39; Max 1.45; Extreme 1.48.
Not tried: a strong card, a screen of 120 or 144 Hz, more than one kind of card, and Extreme at the speed it is made for.
