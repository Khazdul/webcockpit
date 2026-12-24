# Lab: search, the way, and one's own notes on the map

Branch `native/lab-search`. Pictures: `~/.cache/webcockpit-lab-pictures/search/`.
The owner has chosen (2026-12-24): the way as a glowing thread with small
arrows, notes as pins; a room's card opens by the right button only.

## What it does

- **Search.** A magnifying glass comes softly at the map's top left when the
  mouse is over the map. It opens a field on the map: names, own notes, map
  notes, contents, areas, flags and door names at once, every word in any of
  them; descriptions only when nothing else has it. Nearest first in steps (a
  weaker kind of match counts as some steps farther), each with name, steps, way
  and why it was found. Thirteen quick choices, which can be combined with words.
  Pointing at a result, or the arrow keys, shows its room, and the view comes
  back. Enter or a click shows the way and gives the keys back to the game.
- **The way.** A line from the player to the room, lit once along its length. The
  box has the next step (doors by name, hidden ones said, climbs, water), what
  comes after, the steps left, copy and end. It shortens as one walks, is worked
  out anew when one leaves it, and ends on arrival. Nothing is sent to the game.
- **Notes and pins.** Right-click a room: a note, eight pins, six colours. On the
  map, in the box about a room, in the game text ("My note:", while Room notes
  is on) and in the search. In `map-notes.json` in the data folder, not synced.

## Try it

1. Mouse over the map, press the glass, press Inn; point at the results; Enter.
2. Walk a few steps along the line, then a wrong one, then to the end.
3. `#map smith`, `#map trapdoor`, `#map herb`, `#map stop`.
4. Right-click a room: write, choose a pin. Or `#map note danger Trolls at night`,
   `#map note remove` where you stand.
5. The Map pane's Gear: "Search button" and "My pins" turn them off.

## For the other renderers

`src/map/scene.ts`, all optional, in every `setScene`:

- `route: { rooms, light? }`: room indices from the player's room to the goal,
  both included; two in a row are one step (they may be far apart on the map, or on
  other layers). The array is a new one only when the way has changed. `light` 0…1
  while the line is lit once, else absent.
- `pins: { room, pin, color }[]`: `pin` is a name of `PINS` (core/own-notes.ts),
  `color` 0xRRGGBB. `signSvg('star|15775823')`, `signSvg('goal')`, `'up'`, `'down'`
  (core/ui/pins.ts) give the pictures, for `host.drawing`.
- `spot: { room, grown }`: the room pointed at; `grown` 0…1 as it comes.

The flat map draws them in `core/map-over.ts`, a `WebGLMapRenderer` with the hook
`under` (before the characters). `core/map.ts` gives it in `createRenderer`: a
track that chooses renderers there keeps `OverMap` as its flat one. A renderer with
another camera sets `guide.under` (which room is at a point), and `About.rect` in
`core/map-guide.ts` (where the card stands) is the flat projection's. `threadOf`
gives the rounded line.

Other seams: `MapWorkerCore.setOver`; `roomNotes` has `room`; `RoomNotes.note`
takes rows of the app's own; sheets named `over-…` lie over a pane's drawing
(`app/src/scene.rs`); `Pane.onMenu` is the right button; `--play` has `menu x y`.

## Cost

On the map's thread, in Node on this machine: a search 5–25 ms, the first
56 ms (it makes the index), the first in descriptions 170 ms; a new way 4 ms; 200
notes found again in a new map 0.4 ms. The game's text does not wait for that thread.
The line, pins and mark are drawn only when the map is drawn anyway. Not measured:
the frame's time with a long way on it, and the core's share while the mouse moves.

## Not done

- No way where the map has none (portals, ferries without exits): such rooms come
  last, as "no known way". Ways do not mind closed or locked doors.
- The notes are on this machine only: no export, no sync.
- A played run has no search.
- In the map's own window the search was tried from the command and keys, not with a
  real mouse there.
- A map pane smaller than the room's card shows only a part of it.

## Next

- A list of all notes, with export; "avoid" on a room or an area for the ways.
- Several ways kept by name; the way in the Landscape and Board maps.
