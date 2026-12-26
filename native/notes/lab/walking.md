# Walking, running, throwing the map

- **A roof fades where it stands** (`land/dusk/sight.ts` `FADES` 0.18 s, `Dusk.leaving`): the outside of the house one goes into, and what of the houses
  before it hides its rooms, is drawn after all else as it stood: its depth alone first, then its colours over the picture as one body. What is
  within is drawn the same way under it and is all there after 40 % of the time. Its shadow is of the other of two sheets, crossed over in the
  same time (`sun.ts` `hurry`). In a run (steps under 0.32 s apart, `Passing`) a house opens only when one is still in it 1.4 steps later, so that roofs do not
  come and go with every door. From house to house to house the third waits till the first has its roof again. Trees before the house still bow
  (0.35 s), and the rock of a cave still opens as it did.
- **One's own icon hops** (`stride.ts`; the owner's choice, 2026-12-25): every step takes it to its new room in 80 ms, at every pace, and it stands there until the
  next. That is how the game moves one, and what people are used to. No smoothing of a run, no lead: those were tried (it at the mean speed of the last steps),
  and left, for they made it trail by 0.7 room.
- **The land glides after it** (`Gait`, `Spring`): evenly, softly round corners and to rest, never back. So the icon is up to 1.8 rooms ahead of the middle. Where the
  rooms are large in the picture the glide is quicker (`AHEAD`), or the icon would leave it.
- **What the land has of one glides too** (`Frame.you`: the lantern's light, the lamp over the parchment, the grass that bows, the opening in the fog); only the
  icon (`Frame.icon`) and its ring hop. With the icon the light jumped sideways at every step.
- **The room is marked at once**: the ring lies round it in the first picture after the line, and the icon is there a moment later.
- **The real pace**, from a run of 144 minutes with its times (2206 steps that follow on another): the game lets one through every quarter of a second.
  Riding, and on foot outdoors: 0.5 s a room (middle half 0.49 to 0.51). Tunnels, towns, shallows: 0.25 s. Indoors and caverns: 0.25 or 0.5. Of 9206 more steps in those runs 12 came
  under 0.2 s (likely packets that the net held up), the quickest hundredth at 0.24: 8 rooms a second, which
  earlier measurings used, does not happen. Try walking with these, not with that.
- **Everybody else hops too** (`crowd.ts`; the owner, 2026-12-25), each by the same `Stride`, in all three styles. Each has a place of its own in the fan of those who share
  a room, and takes it along: it is changed only when the company has been another for 0.6 s (`KEEPS`; 0.3 s where nobody is large, and no name till then: one who goes a beat ahead would swell and shrink at every step), or at once when two would lie on each other, and always softly (0.22 s), all
  in the room together. So nobody changes places in a company on the march, though one lags.
- **How far apart they come** (the owner's own runs, 28 with GMCP: `Room.Info` against `Group.Update` `mapid`): NPCs who follow in the same packet as one's own room in 99 of 100
  steps (17739). Other players who come to one's room about then: 88 of 100 in the same packet (1279), nearly all others a whole beat or more off (0.25, 0.5, 0.75 s).
  Nothing in the client holds them back: they are drawn in the same picture.
- **By the screen's clock** (`Beat.seen`): what goes is drawn where it is when the picture will be seen, not when it happened to be begun.
- **When too many come late** (`Beat.missed`: the screen's pictures without one of ours): from 7 % they are made a little coarser (`Pace`), from 35 %
  every second one is left out, so that they come evenly; tried again after 6 s, then ever more seldom. (That a picture was shown is
  sometimes heard one late: only the mean of `shown` tells.)
- **A thrown map goes on** (`core/map-throw.ts`; `GLIDE_ON` 0.12 s is the one number for how much): speed of the hand's last 75 ms by its own times,
  at most 1300 px/s, so at most some 155 px. It pans as the hand does, from `map.ts` before each picture, and stops for good when anything else
  has moved the view. Turning goes on half as long.
- Tried with `tools/lab-mume.ts` (`UNEVEN=0.3`: steps that come unevenly). High, 8 rooms a second: the icon moves against the screen
  0.03 px from a picture to the next (0.84 before; one in twenty 0.2, before 2.2); its place 0.5 px off (14 before).
  Full screen on High some 52 to 56 of 60 pictures a second come through, as before.
