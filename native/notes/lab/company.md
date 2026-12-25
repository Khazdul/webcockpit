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

## Played through in the app (2026-12-26)

Against the stand-in, with the shapes and times of the recorded runs, a real mouse and keyboard in a compositor of its own. By pictures, all as it should be at the end:

| What | How it went |
| --- | --- |
| A press on a plate, on a name in the Group pane, on the same name again, on the x | goes there, ends; all four looks in the dock, Landscape by night and Board by night too |
| Plate in the map's own window, then full screen, back to the client | follows in each; a change of window or size keeps it only while the pane is not made anew |
| One walks oneself meanwhile | the map stays with them |
| They walk 6 to 10 rooms; are far off at once; in a house; underground | with them; fades over when far; their light, not one's own |
| A room without a number, and out again | "somewhere the map does not know", goes on; own step after 5 s goes home (was: at once, mended) |
| Removed, back in 1 s under another id | goes on |
| Removed for good; the group dissolved | "has left your group", 5 s, home |
| Ten in the group; Borin, Bofur, Bombur | the shortest letters that differ; beside each other |
| A pony, hirelings | no plate, cannot be followed |
| Oneself in a fight, stunned, dead and elsewhere | the sign and the place stay |
| The line cut while following | home (was: "has left", untrue, mended); in again, follows when asked |
| Look changed to each of the four, fog of war on, map off and on | goes on |
| Search opened, a find chosen, closed | back to the one followed |
| Ctrl+G, home button, `#map center`, `#map follow`, a drag | home; the drag stays till one's next step |
| `#map follow` borin, bo (several), Gandalf (nobody) | follows; says who it may be; says that there is none |
| What the game got | only what was typed, and what the client asks at every login |

Cost with nobody in the group: 1 us at most every 30 ms in the map's thread; ten: 3 us, and 32 us for the plates when they change.

**Not known without a real group in MUME**: what a member's place is when they are linkless, in another player's portal or shape-changed; if the game holds a place back in some
rooms or from some kinds of players; if a name can change; how it feels in a fight with ten who all move.
**Not played**: the map's thread hanging (nothing here can make it hang alone; the text and the core do not wait for it, by how it is built), the one followed riding (only a flag: the place comes the same way),
the way's card and the room's box open while following (the box is not merged yet), another map file loaded.
