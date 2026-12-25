# The others of the group on the map

Who is outside the picture has a plate at its edge, with an arrow and a name; a press takes the map there, and it goes with them until one ends it. `core/map-company.ts` (the map's thread: who is outside, whom the view follows), `core/beacons.ts` (where the plates stand, short names, whom a word means), `core/views/map-company.ts` and `core/ui/map-company.ts` (the pane: plates and the sign), `core/views/group.ts` (a press on a name).

## What was chosen

- The plates are the pane's sheets, not the map's: one look on all four maps, sharp, with hand and word, and beside everything else that takes the pointer (they read `Scene.hots`, so a new button needs nothing done here). The maps' own arrows to characters are off (`SceneContext.pointers` in `src/`, the web has them as before); a script's marks have theirs.
- Oneself has a plate too ("You") when the view is elsewhere; a press goes home. Animals and hirelings have none: MUME only tells of them while they are in one's own room.
- Whole names where there is room, by how many there are and not by where, or they would change while the map moves. Else as few letters as tell everyone in the group apart (Bor, Bof).
- Ends it: the sign's x, the home button, Ctrl+G, `#map center`, `#map follow` alone, a press on the same name in the Group pane; all these go home. A drag of more than 16 px ends it too, and leaves the map where it was dragged; one's next step brings it home, as before. The wheel does not end it.
- They leave: the sign says so, 5 s, then home. A room that the map does not know: 10 s, and it goes on if they come back to one that it does. If one walks oneself meanwhile it is home at once.
- They are further off than 7 rooms from one message to the next (a portal, a gate that the map draws elsewhere): it fades over, as the search does.
- The light on the maps in 3D is that of the one who is followed: daylight over Bree though one stands in a cave oneself.

## How sure is a member's place

- It is `mapid` in `Group.Set`, `Group.Add` and `Group.Update`: MUME's own number for the room, no guess from names. The map has it if the room's number is in the map file, or was learned by walking there oneself.
- **Seen in captures** (`notes/research/gmcp-group.md`): a player's `mapid` when they join, wherever they are, and one's hirelings' at every step, as they are in one's own room.
- **Not seen in any capture**: a player's `mapid` while they walk far from oneself. The owner has seen others move on the map in play, and MMapper draws them by the same message, so it comes; how often (each step, or only sometimes) nobody has measured. There is no time on it either, so a place that has gone old looks as sure as a new one.
- Unknown: a member with `mapid` 0 or none, or in a room newer than the map file. They have no plate, and following says so.

A recording from an evening in a group would settle how often: count `Group.Update` with `mapid` for one id against that player's steps.

## Tried

`tools/lab-mume.ts`: `mates Borin 40 6 Elanor -30 2` puts players so many rooms east and north, `mate Borin walk 8 400`, `goto #n | name`, `nowhere`, `gone`. Tests: `tests/map-company.test.ts`.
