# Walking, running, throwing the map

- **A roof fades where it stands** (`land/dusk/sight.ts` `FADES` 0.18 s, `Dusk.leaving`): the outside of the house one goes into, and what of the houses
  before it hides its rooms, is drawn after all else as it stood: its depth alone first, then its colours over the picture as one body. What is
  within is drawn the same way under it and is all there after 40 % of the time. Its shadow is of the other of two sheets, crossed over in the
  same time (`sun.ts` `hurry`). In a run (steps under 0.32 s apart, `Passing`) a house opens only when one is still in it 1.4 steps later, so that roofs do not
  come and go with every door. From house to house to house the third waits till the first has its roof again. Trees before the house still bow
  (0.35 s), and the rock of a cave still opens as it did.
- **One's own icon** (`stride.ts`): a single step it is through in 80 ms, and the view comes softly after (0.18 s, `Camera.after`). In a run (rooms under 0.6 s
  apart) it goes at the mean speed of the last ten steps, drawn only a little to where it should be by now, slows before the last room and is at most a
  twentieth of a room past it. The view then keeps the icon a steady quarter of a room ahead of the middle: what is worked out is the lead, not
  the view, so that whatever is uneven in the icon's way is the land's, and the icon does not tremble on the screen.
- **How far it trails**: half a room at the least, for whatever goes evenly and does not guess: it reaches a room as the next line comes, when it is
  a room behind again. Measured 0.65 to 0.76, before 1.1 to 1.3 at 8 rooms a second and 0.95 at 4.
- **The room is marked at once**: the ring lies round the room of the last line, not under the icon, which comes into it.
- **The others who walk** go by the camera's older spring (`Gait`: 1.1 times the mean of the last steps, GLIDE 0.18 s), and so does the view when it is not of one's own room.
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
