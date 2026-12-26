# Lab: Flat, clearer

Branch `native/lab-flat`. Pictures: `~/.cache/webcockpit-lab-pictures/flat/`. The owner's word (2026-12-24): Flat keeps its
look; clearer, and with what it lacks beside the other three. The web client's map is as it was: what is new in `src/map` are
seams it never sets (`WebGLMapRenderer.ways`, `shareOf`, `underLines`).

## What it does

- **Names of its own** (`core/map-render/names.ts`). The lands from afar (a dark rim and a soft shade: read on snow, sand and black), then towns
  and rivers, then signs and doors. None over another or half in the fog; they come and go softly and give way for tokens. Laid out again only for
  another scale or layer, when somebody has moved, or when the view leaves the part laid out (a third of the picture beyond its edges).
- **Calm mazes** (`crowd.ts`). A connection is drawn weaker the more there are where it lies. The player's room's and the pointed room's are whole.
- **Under the ground** the land above is seen in its own tiles at a third (less from afar), under everything; no grey slab.
- **Hidden ways are violet** (`marks.ts`): door, stairs and line; at six tenths when the door has no name from either side (966 of the map's 2587: the
  shops' of Tharbad). The door's name stands at its door.
- **Dark rooms** (indoors, tunnel, cavern): pale marks for stairs, doors and walls. The card reads how dark the tile is, so it holds for every tileset.
- **Lines** have a dark rim over light tiles and a pale one on dark tiles with a light background; from afar the thin ones of a maze go without. A
  connection to another layer (602 on the map) is an arrow at the room's side, whole, at either end; its line is drawn only for the player's room and
  the pointed one: its cut ends lay about like marks of their own. By up and down there are the stairs.
- **The group's names and marks' labels** (`group-names.ts`) stand by their own token and give way to tokens, labels and each other; one room's keep
  together, and where a name stood it stays while it can.
- **Plates after the ground**: on light tiles the plate under a name is whole (the card reads the tile), on dark ones as MMapper has it.
- **Hidden doors' names in two steps**: the app begins at 44 px a room; from 30 all that find room, from 18 those about the player (7 rooms) and the mouse.
- **The room under the mouse** has a thin frame. From afar the player has a ring and the group dots of a least size.
- **What the player's room holds** stands as small signs (the 3D maps' badges) over the token's edge, from 28 px a room.
- **The arrow at the edge** keeps out of the corners, where the buttons lie.

## How to try it

1. Settings, Map, Flat. Zoom all the way out: the lands' names.
2. `#map Old Forest`: the maze; rest the mouse on a room.
3. Tharbad: hidden doors, and a stable's sign beside you.
4. Go into any cave: stairs up and down, and the land above you.
5. Drag yourself out of the picture: the arrow; Ctrl+G.

## Not done

- Flows and roads as MMapper has them; symbols that lie over each other in a tile are part of the tilesets (list 11).
- Hour and weather on Flat (list 12): the owner decides.

## Measured

On mains, 2026-12-25, 2400 x 1600 device px, three rounds by turns against native/lab before this work (a7e16807), 150 pictures each, ms a picture
with the card waited for. Ten cases (drag and zoom; Bree near and at 14 px, the maze, a cave, all of the land): median 2.6 before, 3.4 now; the worst
picture 14.4 and 16.1. The machine was not quite still (the same case differs by up to three times between rounds), so only the sum says something.
At rest no pictures are asked for; the first room with signs asks for one more when their picture has come. Once per map: about 45 ms to lay out crowds and names.

Cost of the four rounds, a picture's time on the card and all (base, new, turn about, one series): the ten views gave 3.45 and 3.95 ms at the median. A test for door names was then left out where none may show, and the four views that had differed most gave 3.5 and 3.2 ms (worst 8.5 and 7.8). The spread between two runs of one build is as large as the difference.
