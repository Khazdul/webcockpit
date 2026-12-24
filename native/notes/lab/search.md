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

## In 3D, and in a small pane

All of it works on every look of the map. A click of the right button opens the card at the room, a drag
turns the map (and closes the card). In a small pane the card is made smaller, down to letters of some 9 px; lower than
that it leaves out the pins and colours, but is whole. The layers' legend stands over the way's box.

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

The flat map draws them in `core/map-over.ts`: `OverMap`, the flat map with its layers, whose
`drawOver` comes after the fog and before the characters (`map3d/styled.ts` calls it). A renderer with
another camera gives a `Lens` (`core/map-guide.ts`); the map in 3D does
(`map3d/styled.ts` `lens`), and draws the way, pins and mark for all its styles in
`map3d/guide.ts` (ground3d.md says how). `threadOf` gives the rounded line.

Other seams: `MapWorkerCore.setOver`; `roomNotes` has `room`; `RoomNotes.note`
takes rows of the app's own; sheets named `over-…` lie over a pane's drawing
(`app/src/scene.rs`); `Pane.onMenu` is a click of the right button; `--play` has `menu x y`.

With fog of war on, the search still finds every room, and what it shows is seen through the fog (the fog's
track chose so); the card of an unseen room that is clicked says "Not seen yet".

## Cost

On the map's thread, in Node on this machine: a search 5–25 ms, the first
56 ms (it makes the index), the first in descriptions 170 ms; a new way 4 ms; 200
notes found again in a new map 0.4 ms. The game's text does not wait for that thread.
The line, pins and mark are drawn only when the map is drawn anyway.

A frame, 1700 x 1100 px, Iris Xe, on mains, median of 120 with the GPU waited for, four runs each
(`look.mjs`; other builds ran on the machine, so tenths say little):

| | without | a way of 312 rooms | and 60 pins |
|---|---|---|---|
| flat, near (30 px a room) | 1.3 to 3.1 ms | 1.6 to 2.2 | 1.4 to 2.2 |
| flat, far (4 px) | 1.0 to 1.6 | 1.0 to 1.7 | 1.0 to 2.4 |
| `land`, near | 5.2 to 7.0 | 5.2 to 8.1 | 5.3 to 6.8 |
| `land`, far | 6.7 to 7.7 | 7.1 to 10.5 | 7.3 to 10.2 |

So the way costs less than the noise of a loaded machine, some tenths of a ms.

The core while the mouse moves (from the move to all being sent, 100 moves 30 ms apart, in the app):
1 to 3 ms median over the map, and the same over the game's text, with the search button on or off;
over the open search 1 to 5 ms, with a room's card open 1 to 2. The highest 90th percentile was 9 ms, single moves
reached 22, both with other builds running. No cost of this track stands out from that.

## Not done

- No way where the map has none (portals, ferries without exits): such rooms come
  last, as "no known way". Ways do not mind closed or locked doors.
- The notes are on this machine only: no export, no sync.
- A played run has no search.
- In the map's own window the search was tried from the command and keys, not with a
  real mouse there.
- Over the map in all of the window (`#map full`) the way and pins are seen, but there is no search, box or
  card there: `#map inn` typed there goes back to the pane first.

## Next

- A list of all notes, with export; "avoid" on a room or an area for the ways.
- Several ways kept by name; the search over the map in all of the window.
