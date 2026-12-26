# Lab: search, the way, and one's own notes on the map

Branch `native/lab-search`. Pictures: `~/.cache/webcockpit-lab-pictures/search/`.
The owner has chosen (2026-12-24): the way as a glowing thread with small
arrows, notes as pins; a room's box opens by either button.

## What it does

- **Search.** A magnifying glass comes softly at the map's top left when the
  mouse is over the map. It opens a field on the map: names, own notes, map
  notes, contents, areas, flags and door names at once, every word in any of
  them, and descriptions last. Nearest first in steps (a weaker kind of match
  counts as some steps farther), each with name, how far and the line it was
  found by, the word lit; no directions. Pointing at a result, or the arrow keys, lights its room on the map (a gold dot from afar, its edge near); the map stays where it is (the owner, 2026-12-25: it flew about till one was giddy).
- **How far**, in the words of MUME's locate life (the owner, 2026-12-24): "Very near" to 15 steps, "Near" to 60, "Far away" to 200, and our own
  "Very far away". Resting on the word says the steps. "You are here", "No known way" when there is none, red when the way goes through a death trap.
- **Centre**: the row that is lit has the sight of the button "back to the character"; a press, or Alt+Enter, brings the map to that room, as near as it is. See "How the map goes there".
- **Two signs at the right of a row**, faint but on the row that is pointed at; each says its key when one rests on it. The pin is Set destination: the way (a room
  without one has no pin). The ring is Mark, on and off, for as many rooms as one likes; on, it is the filled ring with a tick that the map has too.
- **Keys**, said under the results where there is room. A click or Enter chooses a row (gold edge): the map lights its room whatever the pointer passes. Enter brings the map there too, a click does not. Enter again is the way, so Enter twice from
  the field. Shift+Enter marks the row or takes its mark away, Ctrl+Enter all that was found ("Mark all 40" in the head, "Unmark all" when all are on). Marking leaves the search open.
- **Where to look.** One row under the field: All, Names, Notes, Herbs, Text
  (descriptions, and who and what is there), each with how many it has of the same
  words. Backspace in an empty field goes back to All. `note:sage` in the field, or
  `#map note:sage`, does the same (name, note, herb, text). Herbs without a word has every
  herb, Notes the player's own. Under All, with nothing written, eleven places in two rows of words (Inn, Shop …).
- **Every hit on the map.** All rooms that are found are lit at once, turquoise (the way and the
  pointed room are gold), as a hollow ring from afar and the edge of the room's square near; weaker where
  only a description has the word. When one stops typing the view is drawn out to hold the player and the
  nearest twelve or fewer. That is a preview: it goes when the search is closed. **Marked rooms** stay, filled, with a tick in 3D. They stay
  through other searches, while one walks and while a way is shown, till a second press, or all of them by Esc or the plate's cross (or `#map stop`). The plate
  stands where the glass was: the room's name, "3 marked", or the words and the number when all of one search is marked; press it for that search. Escape is first the text's, when that is scrolled or searched.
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

## The limits of the words

Steps from five places (Bree, Rivendell, the Greenway, Moria, the Blue Mountains) to every sage, inn, shop, trainer and herb: a town's own shops are 1 to 6 steps
away, and between 6 and 15 there is next to nothing; the next village 20 to 60; the middle one of all sage or inns 260 to 330 (from the Blue Mountains 430 to 570), the farthest 430 to 820. From Bree that gives:

| | Very near (15) | Near (60) | Far away (200) | Very far away |
|---|---|---|---|---|
| sage, 40 | 0 | 6 | 11 | 23 |
| inns, 29 | 1 | 1 | 8 | 19 |
| shops, 76 | 5 | 4 | 29 | 38 |

`FAR` in `../src/map/find.ts`.

## Try it

0. `#map sage`; press Herbs; Ctrl+Enter; zoom out; walk; Esc.

1. Mouse over the map, press the glass, press Inn; point at the results; press the ring on two of them, then a pin. Rest on the words and signs.
2. Walk a few steps along the line, then a wrong one, then to the end.
3. `#map smith`, `#map trapdoor`, `#map herb`, `#map note:sage`, `#map stop`.
4. Right-click a room: write, choose a pin. Or `#map note danger Trolls at night`,
   `#map note remove` where you stand.
5. The Map pane's Gear: "Search button" and "My pins" turn them off.

## How the map goes there

Wherever the map goes to a place by itself (a result, the way's whole length, back when the search or a card closes, back to the character;
not when one walks). To what is in the picture, on the same layer: a glide of 0.6 to 0.9 s, gentle at both ends. Further off,
or in another layer: no flight over the land; the picture as it stood goes evenly over into the one of the other place, 0.35 s, and stands until that one is whole (its layers, its names; 0.7 s at the most)
(`map3d/leap.ts`, `StyledRenderer.leap`). The camera's springs (`camera.ts`) are untouched; in 3D they come some 0.13 s after, which the glide is shorter by.
Closing the search takes the view back to where it was before the search moved it, unless one has dragged or zoomed since: then it stays.

## The room's box (26 December)

- One box, by the left button or the right (`core/views/map-box.ts`), and nothing by hovering. The settings "Room info on hover" and "Hover text size" stay in the store for the web client.
  A drag over 4 px moves the map (right: turns it) and leaves the box. x, Escape and a press outside close it, and so does its room leaving the picture; a press on another room changes it.
- The map's thread says what lies under a point (`StyledRenderer.what`, `guide.under`) and what the box says (`../src/map/room-info.ts`): the one place for both. What stands over the picture (plates, compass, search, legend) is the
  pane's own spots and comes first.
- **The map's note is always in it**, near the top, at the sign it is about (`factsOf`): "Herbs: athelas". The sign that was pressed stands first. A herb without a note says that the map does not say which.
  `../tests/unit/map-room-info.test.ts` goes through all 30 000 rooms: no note is lost and no sign tells nothing. The player's own note stands under the exits with its pin.
- The exits leave out the map's sun mark: every exit in the open has it.
- Where it stands (`beside`): never over its room, over the player's token last of all, then where it covers what matters least (`MINDS` in cockpit.ts: the bars most, the game's text less than the map). It keeps its side while it can.
  Over or under its room it may be lower, and its text rolls. Without any place (a small pane, a small window of the map's own) it lies along the lower edge and the map gives way.
- Its look is the map's (`core/ui/room-box.ts`, `mannerOf`): dark glass, a torn slip (`style:slip`), slate, the game's own text. The room is lit on the ground (`map3d/room-light.ts`), in caves with a pale ink.
- **While a note is written the box never goes by itself**: its room led out of the picture, the map read anew, another look, its pane shut or its window closed, it stays where it was (in the client's window when it must) till Enter,
  Escape or a press beside it (`leave`, `loose`). Else the rest of the words would go to the game, as the reviewer saw. When another window has the keys the field keeps its place (`away` in main.rs, not `blur`).
  A press on the box or a drag of the map gives the field its keys back. `keys-kept.sh box led shut`; `tests/room-box.test.ts`.
- **Where the caret is drawn is where the keys go**, for every field of a pane: a menu over it holds the field (`held` in scene.rs) and gives it back when it closes. The core hears nothing of that. Who loses the game with the menu open has the field no more (`blur`).
  0.1.2 has the fault: a reply in Comm, F5 with `#macro {F5} {#settings}`, Escape, and the rest of the reply goes to the game. Branch `native/field-keys` is that one mend on `main`. `keys-kept.sh menu pin`.
- With wtype and keyboard.py in turns the first letter after the change of keyboard may be gone: one tool for all that has to be whole.
- **The map cannot be shown** (not read yet, the window too small): `#map note`, `#map` and Ctrl+F take nothing for the game: what was typed ahead stands in the input line, unsent (`noMap` in main.ts). A press in or beside a menu is no press beside the box. `keys-kept.sh unread small inmenu`.
- `#map note` where the map knows no room says so, and what was typed for it stands unsent in the line, as when the map is late.
- The painter is behind when the box leaps; its field is drawn where the painted box is (`drift` in gfx.rs).
- The keys stay the game's but while a note is written. Escape closes the box and leaves the input line alone. `#macro {Escape}` cannot be made, so it takes no player's key.
- Over the panes it is the cockpit's guest (`#room`), in the map's own window a part of the pane. From press to box: 2 ms, the first time up to 16.

## Back to the character

A sight on a coin at the map's lower right, in the place of the compass (over it when the map is turned, and over the way's box or the legend when they
reach so far). It comes softly when the character is more than a quarter of the picture from its middle, or on another layer than the one shown, and is
not there under the search or a room's card. A press, Ctrl+G (a macro of the player's own on it goes first) or `#map center` (`centre`) glides back; the zoom and
the turn stay. From far away it fades over. No arrow of its own: every look has one already, at the edge, for a character out of the picture.

When one walks the view goes back by itself at the first step, as on the web and in MMapper. That is as it was. A double click on the map or
on the character's token does nothing of its own (its presses are the drag's), so it is free. `core/views/map-home.ts`; `away` in `../src/map/guide.ts`, asked once a picture.

## In 3D, and in a small pane

All of it works on every look of the map. A click opens the room's box, a drag of the right button
turns the map. In a small pane the card is made smaller, down to letters of some 9 px; lower than
that it leaves out the pins and colours, but is whole. The layers' legend stands over the way's box. In a window
of its own, also one that fills the screen, the same cards stand in the same places.

## For the other renderers

`src/map/scene.ts`, all optional, in every `setScene`:

- `route: { rooms, light? }`: room indices from the player's room to the goal,
  both included; two in a row are one step (they may be far apart on the map, or on
  other layers). The array is a new one only when the way has changed. `light` 0…1
  while the line is lit once, else absent.
- `pins: { room, pin, color }[]`: `pin` is a name of `PINS` (../src/map/own-notes.ts),
  `color` 0xRRGGBB. `signSvg('star|15775823')`, `signSvg('goal')`, `'up'`, `'down'`
  (../src/map/pins.ts) give the pictures, for `host.drawing`.
- `found: { rooms, weak }`: what a search found, without the marked ones, the best first, from `weak` on only by a description; a new
  array only when it has changed. At most 3000.
- `kept: number[]`: the rooms the player has marked.
- `spot: { room, grown }`: the room pointed at; `grown` 0…1 as it comes.

`../src/map/render/over.ts` (`OverLayer`) draws them on a flat map. The app has it in `core/map-over.ts`: `OverMap`, the flat map with its layers, whose
`drawOver` comes after the fog and before the characters (`map3d/styled.ts` calls it). A renderer with
another camera gives a `Lens` (`../src/map/guide.ts`); the map in 3D does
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

## After the review of the app (25 December)

- **The search is always seen.** `Cockpit.bring`: where a small window has no room for the map it is a panel over the upper part of the game's text (six lines at least stay free) while one searches,
  looks at a card or a way that was just chosen (4 s), and `Ctrl+G` shows it for 4 s; Esc takes it away at once. Too small for that, or not read yet: said in words, and nothing opens. A window made
  small with the search open takes it along.
- **No key is lost.** The window learns by a round trip that a menu closed or a field got the keys. After a key that may move them (all in a menu, Enter and
  Escape in a field, Ctrl+F, a line with `#`) it keeps the next ones until the core has answered `settled`, in their order (`main.rs` `settle`,
  `give_kept`). After Enter in the search the answer waits for what the map's thread finds, 1.5 s at most. Typing to the game never waits.
  `tools/keys-kept.sh` types it all in one breath.
- **The map's light** goes by the room at once (0.3 s); the sky behind the text keeps its calm (`weather.ts` `under`, `place-settle.ts`).
- One word, one answer: `inn` has the inns first, then the rest, typed in the field or after `#map`.
- Hits of one name say how many steps. The quick choices have the Landscape's signs (`badges.ts` `badgeSvg`).

## The keys, and two windows (25 December)

- What may open the search or a menu is known before it is sent: any `#` line, `mapsearch`, and the player's own aliases and macros that say one of them (`core/openers.ts`, told with the macros).
  An alias that begins with anything (`%1 inn`) is known by its plain parts (`keys::Shape`), which only those who have one pay for, well under a microsecond at Enter.
  Not held: an alias with a `{regex}`, `%d` or a variable in its pattern, one that is all wildcard, and one made in Lua. What a Lua alias opens shows only
  when its code has run: to be sure, the keys after every Lua alias would have to wait, and those are ordinary commands. `#map` is no command inside an alias.
- `#map note` waits for its card, 1.5 s at most.
- **When no answer comes in time** (1.5 s for the map, 2.5 s for a core that hangs) the search or the card goes, a line says so, and what was typed since stands in the input line, not sent: lines parted by `;`,
  also those of two windows, a macro's key left out (`keep_unsent`, `giveUp`). A late answer does nothing. In checks `slow ms` makes the map late and `until words` waits for a text (`play.rs`).
  - **Enter marks it, Enter once more sends it** (`Input::enter`), once: the line is empty then. Typing instead takes its place, and Arrow Up brings it back. An Enter held down does neither.
    With nothing typed yet only after `#map note`, for a line begun within 5 s: it may be the note. Else the next line is a command and goes at once.
    A line that the player empties is an ordinary one again.
  - `#map ...` typed after kept lines goes by itself at the first Enter, and they stay. `say hi;#map inn` works too (`typed` in main.ts); what follows `#map note` is the note's, `;` and all.
  - A search that opens after the core hung has not the keys (`deaf`): a click in it gives them. A menu (`#settings`) that opens so late still takes them: it lies over all.
- "Not saved, close anyway?" takes no Enter that is held down, or that was pressed within 0.3 s of the question being drawn.
  Pastes stand in the row too.
- **A field belongs to its window** (`change_win`): when another window gets the keys the field is left, and has them again with its window. Ctrl+F in the client still types in the map's own window, until the next change.
  `tools/keys-kept.sh` (played) and `platforms/linux/tools/own-windows.sh` (real focus) try it.
- The fog's file is written without waiting for the disk (`replace_soon`).

## Names from afar (25 December)

- `core/map3d/place-names.ts` tells a town from a spot from a note by how the rooms' own texts use the words (capitals or not) and by what stands about the mark: houses and streets within 6 rooms.
  No list of names. Notes ("to ...", what stands in brackets, abbreviations) are small and seen near only.
- The same name within 40 rooms stands once: where most houses are. The other is a note, seen when the first is not in the picture.
- A name is whole or not there. It moves in from the pane's edge by 56 px at most.
- Names keep off the signs, also Board's inlaid ones. A town whose middle is full has its name at its edge, six rooms off at most.
- The Flat map keeps its old rule for the marks (`src/map-render/names.ts`).
- A note or a person's name never leaves the square it is written in (`inCell`): the first place there that no sign has is its own from then on, and where it has no room it is not shown. Short ones begin at 28 px a room.
- Door names come all at once from 40 px a room, great names and towns too at their zoom; the others where the picture is near enough. A land's greater name ends exactly where the lesser begins, also on Flat.
- A person's or a mark's tag with no free place waits: it covers no sign.
