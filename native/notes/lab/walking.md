# Walking, running, throwing the map

- **A roof fades where it stands** (`land/dusk/sight.ts` `FADES` 0.18 s, `Dusk.leaving`): the outside of the house one goes into, and what of the houses
  before it hides its rooms, is drawn after all else as it stood: its depth alone first, then its colours over the picture as one body. What is
  within is drawn the same way under it and is all there after 40 % of the time. Its shadow is of the other of two sheets, crossed over in the
  same time (`sun.ts` `hurry`). In a run (steps under 0.32 s apart, `Passing`) a house opens only when one is still in it 1.4 steps later, so that roofs do not
  come and go with every door. From house to house to house the third waits till the first has its roof again. Trees before the house still bow
  (0.35 s), and the rock of a cave still opens as it did.
- **One's own icon** (`stride.ts`): a single step it is through in 80 ms, and the view comes softly after (`Camera.after`, in the time of `Gait`, so
  the land flows on through a walk by hand; the icon is then up to 1.5 rooms ahead of the middle). In a run (into it under 0.33 s a room, out of it over 0.5:
  one limit made a wavering pace flip between the two) it goes at the mean speed of the last ten steps, drawn only a little to where it should be by now, and slows before the last room.
- **The view after it** is a spring that is told how fast the icon has gone of late, so it does not trail in a run, and keeps the icon a quarter of a
  room ahead of the middle. It must not hang on the icon: that held the icon still on the screen, but then the land stopped dead at the end of a run,
  turned in one picture in corners, and leapt at a walk of 0.4 to 0.7 s a step. So in a corner the icon drifts some px on the screen instead.
  `STOPS`: it never comes faster to the middle of the room than it can stop there, or it would go past and back.
- **It rests** only when it is slow too: the middle of a room it passes in a run is no place to stand.
- **How far it trails**: half a room at the least, for whatever goes evenly and does not guess: it reaches a room as the next line comes, when it is
  a room behind again. Measured 0.65 to 0.76, before 1.1 to 1.3 at 8 rooms a second and 0.95 at 4.
- **The room is marked at once**: at a single step the ring lies round the room of the last line, and the icon comes into it. In a run it lies under
  the icon: hopping on with every room it flickered.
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
