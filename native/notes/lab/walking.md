# Walking, running, throwing the map

- **A roof fades where it stands** (`land/dusk/sight.ts` `FADES` 0.18 s, `Dusk.leaving`): the outside of the house one goes into, and what of the houses
  before it hides its rooms, is drawn after all else as it stood: its depth alone first, then its colours over the picture as one body. What is
  within is drawn the same way under it and is all there after 40 % of the time. Its shadow is of the other of two sheets, crossed over in the
  same time (`sun.ts` `hurry`). In a run (steps under 0.32 s apart, `Passing`) a house opens only when one is still in it 1.4 steps later, so that roofs do not
  come and go with every door. From house to house to house the third waits till the first has its roof again. Trees before the house still bow
  (0.35 s), and the rock of a cave still opens as it did.
- **One curve for the view and for all who walk** (`camera.ts` `Gait`, `Spring`; GLIDE 0.18 s): with two the icon ran up to half a room before the
  middle and back. The glide is 1.1 times the mean of the last steps, as they come unevenly over the net.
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
