# Fog of war

Rooms the character has not been in are not drawn yet on the map. Off by default (`lab.map.fog`). The owner chose ink before mist (2026-12-24); the mist is in the history up to f521a2b2.
Settings, Mapper, "Fog of war". Code in `core/fog/`: `memory.ts` and `field.ts` (pure), `fog.ts` and `veil.ts` (the map's thread), `keeper.ts` (the core), `unseen.ts` (for shaders); rows in `core/ui/fog-rows.ts`.

## What it does

- Dark ink that lies like a mist: soft, in clouds, with a thin veil before the body of it at the edge. No strokes (the owner did not like the room being drawn, 2026-12-24; the pen is in the history
  at b451451b). The rooms beside (not through a hidden door) are a pen's faint outline with a breath of the tile. Far out lines follow the edge, like the shores of a drawn map.
- A room that is entered: the ink lifts from where the character stands and outwards, with an uneven front whose wisps are drawn out and curl. Most is gone within 0.3 s, all by 0.6 s; the rooms
  beside come up in the same movement. Where a typed step leads is only dim until one is there, or the ink would lift too early.
- How: `field.ts` `lifts`, four bytes a cell (what it was, what it becomes, how far it has come, from where), so any number of lifts overlap; what is on its way is not begun again by the
  next room. `veil.ts` makes the front of it in one pass, in tiles, so that what is dark or seen all over costs little. The number that the looks in 3D read glides as before (about a second).
  Nothing moves by itself. There is no setting for less motion in the app; there would be one line in `cell` to change.
- The parchment is not veiled: what is unseen is not drawn yet, and the ink runs out over the paper as one comes there. The other 3D looks take the plain way, the
  colour of the air (`misty`); how a style does better is in `ground3d.md`, "Fog of war".
- Shown through the fog: the way, scripts' marks, the group, and what one searches for (`route`, `pins`, `spot` of track `search`, untried until it is in). The map's layers lie under it.
- "Show all" lasts until one goes on or presses again. Resting the mouse on an unseen room, dim ones too, says "Not seen yet". "Forget…" asks first; the runs from before do not bring it back.
- Memory: `seen/<name>.json` in the app's folder, 14 bytes a room: server id, hash of name and text, place. Another map file: by id, else by text, else by place when nearly all the others
  have moved alike. It is kept also while the fog is off or the map hidden. Written when nothing has come from the game for 4 s, at disconnect and at the end. Not synced.
- Filling: the character's closed runs on this machine, only while the fog is on and nothing has come for 4 s or nobody is connected; 256 KB at a time, each run once.
  A run that was cut short by a restart is read again from its beginning. Runs that are only in the account are not fetched.

## Room.Known

By mume.org/help/gmcp_room.known MUME tells the ids of rooms a character **knows**: been in, or seen in an exit. So it is not "visited": these rooms are shown dim, and not kept. The app asks at login while the
fog is on (put on during play: at the next login). **It has never been tried against MUME**, only against `lab-mume.ts`, which was written from the same page. The map has ids for 4 912 of its 30 074 rooms, so most of what MUME tells
cannot be placed.

## Try it

1. Settings, Mapper, Fog of war: on. The first time it is on, old runs are read; the row says how far.
2. Walk to somewhere new. Zoom far out.
3. Rest the mouse for three seconds on the dark. Press "Show all", then walk a step.
4. Try Map: Parchment.
5. Without MUME: `DIR=/tmp/x LAB='{"map":{"fog":true}}' tools/lab-shot.sh steps out.png` with `type walk 30`, `key Enter`; the same `DIR` again remembers.

## Costs (Iris Xe, on this laptop with other tracks at work, so rough)

- A frame of the flat map at 3456x2000 dots (1728x1000 at two dots a px, as large as the whole window; load 6), the median of 60, three to six runs: 1.5 to 3.3 ms without the fog; with it
  3.4 to 4.5 at 44 px a room, 3.2 to 4.0 at 17, 3.3 to 4.1 at 4. An ordinary map pane: 1.2 to 2.0, without it 1.0 to 1.4.
- When nothing happens nothing is drawn, in 2D and in 3D (`--trace`: `map` is gone within five seconds of the last step). There is no drift.
- The file: about 1.5 KB for 81 rooms; a character who has seen all of the map would have some 560 KB.
- A made-up run of 2 500 moves was read in the first seconds after login. No `tick` on the core's thread was over 1.4 ms in those five seconds.

## Not done

- One made-up run and small ones in the tests are all that has been read: not hundreds, and not the owner's.
- `tools/scenes.mjs`: `settings` differs (new rows) and `play` (the season), as in `lab.md`; the pictures were not made again.

## Next

- Landscape and board: banks of mist that stand up, and trees and houses that are not there before one has been there.
- Try Room.Known on a real login; if the ids are many, ask MUME's people what "known" covers.
