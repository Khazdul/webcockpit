# The others of the group on the map

Who is outside the picture has a plate at its edge, with an arrow and a name; a press takes the map there, and it goes with them until one ends it. `core/map-company.ts` (the map's thread: who is outside, whom the view follows), `core/beacons.ts` (where the plates stand, short names, whom a word means), `core/views/map-company.ts` and `core/ui/map-company.ts` (the pane: plates and the sign), `core/views/group.ts` (a press on a name).

## What was chosen

- The plates are the pane's sheets, not the map's: one look on all four maps, sharp, with hand and word, and beside everything else that takes the pointer (they read `Scene.hots`, so a new button needs nothing done here). The maps' own arrows to characters are off (`SceneContext.pointers` in `src/`, the web has them as before); a script's marks have theirs.
- Oneself has a plate too ("You") when the view is elsewhere; a press goes home. Animals and hirelings have none: MUME only tells of them while they are in one's own room.
- Whole names where there is room, by how many there are and not by where, or they would change while the map moves. Else as few letters as tell everyone in the group apart (Bor, Bof).
- Ends it: the sign's x, the home button, Ctrl+G, `#map center`, `#map follow` alone, a press on the same name in the Group pane; all these go home. A drag of more than 16 px ends it too, and leaves the map where it was dragged; one's next step brings it home, as before. The wheel does not end it.
- They leave: the sign says so, 5 s, then home. A room that the map does not know: 20 s, and it goes on if they come back to one that it does; one's own step takes it home when 5 s have gone.
- They are further off than 7 rooms from one message to the next (a portal, a gate that the map draws elsewhere): it fades over, as the search does.
- The light on the maps in 3D is that of the one who is followed: daylight over Bree though one stands in a cave oneself.

## How sure is a member's place

Counted in the owner's own recorded runs (35 runs, read only, numbers alone kept; 2026-12-26):

- **It comes at every step, wherever they are.** `Group.Update {id, mapid, room}`: 18 663 of them for players in another room than oneself, half within 0.5 s of the one before.
  `mapid` is MUME's own number for the room, no guess from names. So the place is as fresh as one's own.
- **A quarter of those steps (4657) go to rooms whose number the map file has not**: 25 162 of its 30 074 rooms have none. Of these the map knows some more
  (763 steps) by having learned them where the player has walked. The rest are "somewhere the map does not know", though the room is often drawn on it.
  Such a stretch is over in 1.5 s for one in four, 5.5 s for half, 20 s for three in four: from there `DOUBT_MS` (5 s) and `LOST_MS` (20 s).
- **Not built**: the room's name is told too, and in some four of ten of these steps exactly one neighbour of the last room has it and lacks a number. The map could so go on with them
  more often; but that is a guess, and here one relies on whose place one sees.
- Who leaves is a bare `Group.Remove`, whatever the reason: the game does not say if they left, died or logged out, so the sign only says that they are not in the group. Three of nine came back
  (`Group.Add`) in 1 to 3 s, one of them under another id: they are found again by name.
- Nobody's name changed in any run. If it did, the sign would say that they have left.

## Tried

`tools/lab-mume.ts`: `mates Borin 40 6 Elanor -30 2` puts players so many rooms east and north, `mate Borin walk 8 400`, `goto #n | name`, `nowhere`, `gone`, `away` and `back` (under another id), `renamed Name`; `cut` drops the line. Tests: `tests/map-company.test.ts`.
