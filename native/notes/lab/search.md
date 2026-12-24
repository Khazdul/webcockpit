# Lab: search, the way, and one's own notes on the map

Branch `native/lab-search`. Pictures: `~/.cache/webcockpit-lab-pictures/search/`.
The owner has chosen (2026-12-24): the way as a glowing thread with small
arrows, notes as pins; a room's card opens by the right button only.

## What it does

- **Search.** A magnifying glass comes softly at the map's top left when the
  mouse is over the map. It opens a field on the map: names, own notes, map
  notes, contents, areas, flags and door names at once, every word in any of
  them, and descriptions last. Nearest first in steps (a weaker kind of match
  counts as some steps farther), each with name, steps and the line it was
  found by, the word lit; no directions (the owner, 2026-12-24). The steps stay: the list is in their order. Pointing at a
  result, or the arrow keys, shows its room, and the view comes back.
- **A choice after it.** A click or Enter chooses a result, and nothing more: its room is shown and two buttons stand under
  it. "Set destination" (Enter) shows the way, "Mark" (Shift+Enter) marks that room alone. "Mark all 40" (Ctrl+Enter) stands once under
  the list. Enter twice is the way. Each gives the keys back to the game. A room without a known way has only Mark, on Enter. While one is
  chosen the map stays at it, whatever the pointer passes; the arrow keys go on to the next.
- **Where to look.** One row under the field: All, Names, Notes, Herbs, Text
  (descriptions, and who and what is there), each with how many it has of the same
  words. Backspace in an empty field goes back to All. `note:sage` in the field, or
  `#map note:sage`, does the same (name, note, herb, text). Herbs without a word has every
  herb, Notes the player's own. Under All, with nothing written, eleven places in two rows of words (Inn, Shop …).
- **Every hit on the map.** All rooms that are found are marked at once, turquoise (the way and the
  pointed room are gold): near, the room's square; from afar a dot that never gets smaller. Weaker where
  only a description has the word. When one stops typing the view is drawn out to hold the player and the
  nearest twelve or fewer. That is a preview: when the search is closed only what was chosen with Mark or Mark all is marked,
  while one walks and while a way is shown too. A small plate with the room's name, or the words and the number, stands where the glass was: press
  it for the list, its cross or Esc (or `#map stop`) takes the marks away. A new Mark takes the place of the old; Set destination, or a search that
  is only closed, leaves what was marked before. Escape is first the text's, when that is scrolled or searched.
- **Doors and flags** as typed prefixes only: `exit:trapdoor` (or `door:`) looks at door names, `flag:climb hidden` at
  all of the map's flags, exits', doors' and ridability with them. The words stay in the field as written.
- **Ctrl+F** opens the search with the keys in it, pressed again it closes; a macro of the player's own on the key goes
  first. Without a map it says so. `mapsearch words`, typed or in an alias, searches as `#map words` does, but never
  writes a note (`mapsearch note x` looks for the words).
- **The way.** A line from the player to the room, lit once along its length. The
  box has the next step (doors by name, hidden ones said, climbs, water), what
  comes after, the steps left, copy and end. It shortens as one walks, is worked
  out anew when one leaves it, and ends on arrival. Nothing is sent to the game.
- **Notes and pins.** Right-click a room: a note, eight pins, six colours. On the
  map, in the box about a room, in the game text ("My note:", while Room notes
  is on) and in the search. In `map-notes.json` in the data folder, not synced.

## Why "sage" failed (2026-12-24)

The owner looked for sage and did not see the rooms with that note. On the real map from Bree the search gave
470 rooms: a word was also found inside others, and every "Pas**sage**" went before the 27 notes. The first herb came
third, no map showed more than one room, and the note's line was grey. Now a word must begin a word (whole ones go
first, "bat" before "battlefield"); the middle of a word is looked for only when nothing begins so.
"Herb: sage" is worth as much as a name. Looked at in the same way: thyme, athelas, hemlock, trainer, key, troll, smith, bat,
old man, oak, fennel (in descriptions only).

MMapper's Find Rooms and `search` (its behaviour, read in its source): one kind at a time or all, a phrase inside any
word, every hit marked till `-clear`. Its regular expressions, exits and flags as kinds of their own are not taken over: flags and door names are found under All.

## The bundled script `mapsearch` is hidden

The owner's word of 2026-12-24. `core/library.ts`: the app's library leaves it out of its list, so it does not run and has no
pane, macro or alias here, and the script manual does not name it. Nothing in `src/` is changed. What the account has of it (on, its last
query, its pane's place) stays, its name stays taken, and a new player's record is written as the web does it.

What it did that the new search does not: single rooms could be marked by a click and a new search kept the marks of
the one before; it matched inside words also when others begin so ("hound" in "wolfhound"); it kept the last query to the next evening.

## Try it

0. `#map sage`; press Herbs; Ctrl+Enter; zoom out; walk; Esc.

1. Mouse over the map, press the glass, press Inn; point at the results; press one, then Set destination. Again, then Mark; again, then Mark all.
2. Walk a few steps along the line, then a wrong one, then to the end.
3. `#map smith`, `#map trapdoor`, `#map herb`, `#map note:sage`, `#map stop`.
4. Right-click a room: write, choose a pin. Or `#map note danger Trolls at night`,
   `#map note remove` where you stand.
5. The Map pane's Gear: "Search button" and "My pins" turn them off.

## In 3D, and in a small pane

All of it works on every look of the map. A click of the right button opens the card at the room, a drag
turns the map (and closes the card). In a small pane the card is made smaller, down to letters of some 9 px; lower than
that it leaves out the pins and colours, but is whole. The layers' legend stands over the way's box. In a window
of its own, also one that fills the screen, the same cards stand in the same places.

## For the other renderers

`src/map/scene.ts`, all optional, in every `setScene`:

- `route: { rooms, light? }`: room indices from the player's room to the goal,
  both included; two in a row are one step (they may be far apart on the map, or on
  other layers). The array is a new one only when the way has changed. `light` 0…1
  while the line is lit once, else absent.
- `pins: { room, pin, color }[]`: `pin` is a name of `PINS` (core/own-notes.ts),
  `color` 0xRRGGBB. `signSvg('star|15775823')`, `signSvg('goal')`, `'up'`, `'down'`
  (core/ui/pins.ts) give the pictures, for `host.drawing`.
- `found: { rooms, weak }`: what a search found, or the one room that is marked, the best first, from `weak` on only by a description; a new
  array only when it has changed. At most 3000.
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

On the map's thread, in Node on this machine: a search 10–45 ms with the descriptions, the first
80 ms (it makes the index); a new way 4 ms; 200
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

## Next

- A list of all notes, with export; "avoid" on a room or an area for the ways.
- Several ways kept by name.

A line in the search field that begins with `#` is a command: Enter shuts the search and runs it.
