# What only the desktop app does: how it was chosen (2026-12-24 to 26)

This was "the lab": experiments on a branch of their own, which the owner tried and kept, changed or dropped. On
2026-12-26 they chose to keep it all: it is the desktop app from 0.2.0 on, and what comes next is built on it. Read
this for WHY something looks or moves as it does; each part has its own file in `lab/`. Words like "the lab", "track" and
`native/lab-…` below are of that time; the branches and worktrees are gone. `core/lab.ts` and `lab.json` keep their name:
they hold the app's own switches, on the player's machine.

## Decided with the owner, 2026-12-24

- Hidden exits as text, as in MMapper, with a switch of its own; warnings (fall, no flee …) with another.
- A magnifying glass on the map, a route drawn to a room (the app never walks), notes and pins of one's own.
- A room pane (who is here). Map layers in a menu reached from the settings: not for daily play.
- The map is flat as today, **or** 3D, of which there are several: a living landscape; a board (today's tiles, tilted
  and a little raised); a parchment (a quick sketch: they may not like it). North is up from the start; the mouse
  turns it, one press brings it back. Today's flat map always stays.
- Caves and buildings: outdoor rooms fade on the map when one goes into a cave.
- The weather is for the whole client, not the map. Its many switches become three: Weather, Character effects (stunned,
  dying …), Balloons. A new sky drawn by the graphics card: "far more impressive", calm most of the time, grand at a
  sunrise, a thunderstorm and the like. The text must always be easy to read. Today's details (birds, shooting stars, rays
  that make the panes' borders gleam) are loved: none is lost, more are added.
- Being indoors is only black today. A cave, a building, a town and a forest get a feeling each, in the whole client. It
  belongs to Weather.
- Fog of war: a switch, off by default; per character, filled from the saved runs.
- Notices from the desktop when the app has not the keys: all that may be of interest, in few groups with a switch each.
- The map in full screen, on the one screen or another. The owner has only the laptop's now.
- It must look really good; battery is not the first concern, but the app stays efficient: full quality on mains, calmer on
  battery.
- **Not**: sound and music, seasons on the map, search through saved evenings, a film of a journey, pictures of areas.

Chosen from the pictures, 2026-12-24:

- Hidden exits in MMapper's short form on the exits line (A).
- Map layers: slanting bands where they overlap (A); no layer is missing.
- The Room pane changes by itself between cards and rows; no weapons.
- The route: a glowing thread with pins (A). A room's card opens by a right-click only.
- Weather, the owner's rule: "Weather effects that come behind the text must not make the text too hard to read. Weather
  effects shall complement the text." The rich is where no text is; under the lines only a suspicion.
- The cave: only a hint (B); then, on the weaker strength: right behind the text, a little stronger to the right of it.
- The landscape: natural colours drawn a bit towards the dark; caves seen from outside are low stone with a dark mouth.
- The landscape from afar is right as it is. The board: slate, iron and brass (A). The parchment lives on, with drawn mountains (A).
- Fog of war: ink not drawn yet (B), not mist. On entering a room (after the first film): no drawing-in; the ink shall feel like
  a mist that lifts and is swiftly gone. The full map: you and the group at the top left (A).
- Sunset in gold and orange. Northern lights as they are. Birds on the panes' edges, but not in front of the map. No white ship;
  the other rare things stay, and "please think up even more. Many small things that happen make the client alive."
- After trying the build (24 December, afternoon): all four map styles stay ("very impressive"). Map layers stay for now, perhaps
  not for good. Notices, weather, fog of war and the Room pane: fine. The full map over the game goes: "one does not want the mapper
  full screen over one's game screen"; who wants a large map takes the pane out to a window of its own. Search must also find by
  notes (sage: every room whose note says sage), as MMapper does, perhaps with a choice of where to look, useful and not cluttered.
- The parchment at night: a little darker, as in candlelight. The bundled script `mapsearch` is hidden in the app (the web keeps it).

## After an evening in MUME (the owner, 2026-12-24, 19:40): the second round

What they said, in their order:

- Settings from the menu bar is far too high: the Mapper tab takes too much room. Arrange it smarter (tabs under the tab, or something else). The window
  shall **not be higher than it was before the lab** (as `main` has it).
- The half moon that goes by at night has lots of small dots in its middle that go on and off.
- The map's search need not show directions in its results. After a press on a hit one chooses: set destination, mark it alone, or mark all.
- **Landscape is clearly the finest map, "absolutely the best we have made". It becomes the default, and it is what we put real effort in.** The other styles stay as they
  are. Near, buildings, chimneys and some details look primitive: more of a Tolkien feeling, several directions to choose between, at a cost that is not unreasonable.
- In Moria there are rooms that look like houses. A room beside cave rooms is a more civilized room in the cave, not a house.
- The picture of a cave behind the text when one goes into a cave does not look good at all. Under a roof the weather's effects just go away.
  The town's scene at the bottom, out of doors in a town, is fine.
- The text feels fast. (Measurements must catch small delays.)
- Many will play without weather effects but want them on the map: **the map always has its weather**, whatever the switch says, and more
  effort goes there than into the weather of the rest.
- Turning the 3D map with the right button in full screen lags, and the movement slips far behind, mostly after the first second or so of holding and moving. Zooming lags too.
- A floating map pane that is resized: the map moves faster than the frame.
- The Room pane and the notices are not important now.

Tracks of this round, each in its worktree: `settings` (in lab-notices), `search`, `smooth` (in lab-land), `place`, `sky` (the moon; then the map's weather),
`art-a`, `art-b`, `art-c` (directions for the landscape near).

Chosen on the question page, 2026-12-24, 20:00: the Mapper tab in three pages (A); nothing behind the text under any roof, houses too; the weather
behind the text is on from the start for a new player. The search's rows: Set destination and Mark as icons at the right with what they do and their key on hover; Mark is a toggle and
several can be on; distance in locate life's words (Very near, Near, Far away …), the steps on hover. The halls in the rock (Moria): right as they are.
The map's weather (20:44): rain and clouds right as they are; fog thinner about the player and dense farther off; snow a little darker and bluer; the moon's
path in the water a little weaker. The houses' style: they want to see more before they choose. The app is not locked to one map file: `map3d/atlas.ts` says which land a room is in.
The lands (pictures place/19, 20): "looks right, but we need to look closer later": take it up again when the houses' style is chosen.

From a quick try of the build, 2026-12-24, 21:40: ways up and down do not show on Parchment and Landscape: a cave's opening, stairs or the like (track `place`); an icon that
brings the map back to the character after the view has been dragged away (track `search`).

Later the same evening: the faint grid lines between rooms that Landscape once had are wanted back, they showed where one can go; a setting to toggle, and when on
as visible as in the owner's example in every weather and at every hour (track `land`).

Ways up and down (pictures place/21-28): good as they are; the marks from afar and on roofs are arrows up and down, not the flat map's dot and cross.

A second switch beside the grid: subtle lines between rooms whose connection is not to the room beside, so that one sees what leads where, spoiling the 3D feeling as
little as possible (track `place`).
Refined: three modes, Off / Near (at least 5 steps, to start with) / All, and for every kind of map, not Landscape alone. My addition, told to the owner: remembered for each kind
of map, and pointing at a room shows its connections whole.

**The landscape is chosen** (2026-12-24): C, "the film at dusk", best in general. From A the hobbit holes: inside one sees the hill's edges as outer walls, not walls, and
flower beds outside. From B the cobbles with grass edges. Room grid and connections: just right as they are.
A door that stands by itself out of doors is a short fence or boarding with a door or gate in it, never a hobbit hole's round door. It is in the landscape since 25 December
(`lab/art-c.md`); the old houses' code is gone.

From playing the new Landscape, 2026-12-25: dark contour lines in the light from houses at night (track `art-c`); an independent review of the whole for such oddities was asked
for (three reviewers; their lists in `~/.cache/webcockpit-lab-pictures/work/audit/`). Land that is no room must be seen not to belong: sketches land/34-40, the owner's own idea is
greyed land. Decided: greyed (D), soft edge, a switch that is on from the start; but it must show even more that the land does not belong: greyer, or grey and something else (new sketches).

The Landscape's room signs are to be made easier to tell apart, the shops' above all (brown on brown in the small pane; track `parchment`).

Land that is no room, decided: D1+6, greyer than the first sketch, with a rim round the rooms; soft towards the edge, a switch, on from the start.

## Rules that still hold

- **The text never waits.** Nothing new runs on the window's thread or in the core before the text is out. Pictures come as
  shared textures from the map's or the weather's thread. A thing nobody sees costs nothing.
- Switches of the app's own: `core/lab.ts`, read by `lab` in `core/lab-now.ts` (core's thread only), kept in `lab.json`; data of
  one's own in a file in the data folder (`host.read`, `host.write`). A new kind in the account only on the owner's word.
- Where the caret is drawn is where the keys go: words for a field never reach the game. `tools/keys-kept.sh` has a case for each.
- Where the character is: `core/place.ts`, from GMCP's Room.Info.
- The app's look (ink, iron, warm lantern light; Hack and Cinzel) holds: `core/ui/kit.ts`, `popup.ts`, `frame.ts`. Texts in
  the app are English, short, sentence case.
- Code derived from MMapper carries the header its other derived files have (`../src/map/search.ts`) and a row in
  `../THIRD_PARTY_NOTICES.md`.
- Pictures are looked at large and judged hard: one that is only correct is not done. Movement is judged on film, never on stills.
- Loops in shaders that Microsoft's compiler would unroll stop the map on Windows: `notes/platforms.md`, `platforms/windows/`.

## Known

- `tools/scenes.mjs` fails `play` when MUME's season has turned since its picture was made (the map's tiles are of the season: only
  the field's tiles differ), and `settings` for the new tab. Neither is a fault. The pictures are made again when the owner has chosen.

**The owner's answers, 2026-12-25 in the morning:** the grey from afar: B, half as grey when zoomed out, near as before. Moria's First Hall and
Durin's Way: paved halls, by name. Water at the Grey Havens and Tharbad where the map has none: yes, looks only. Parchment's caves at middle
distance: black, as now.

**The battery, the owner's word, 2026-12-25:** the living sky never stands still by itself, on the battery either. Who wants to save turns the
weather off. What saves without being seen is welcome.

**The owner on what moves, 2026-12-25 in the evening:** calm first. Shadows of trees and houses stand still and are soft; trees sway so little that one
hardly notices; fireflies are small dots in small companies with a faint light on the ground. Cloud shadows only a very little fainter than they were (half was far too much), the foam at shores a touch,
rings on the water slower, farther and more subtle. Camp fires, torches, rapids, chimney smoke and flocks of birds stay as they are. Nothing else that
moves is taken back without asking.

**How icons walk, 2026-12-25 at night:** one's own icon and everybody's hop to the new room at once, in step with the game, at every pace; only the land
(and the lantern's light) glides after. "People are used to the icon moving in jerks that come as fast as possible." Roofs of houses one only runs past stay on.

**The room's box, 2026-12-26:** a click on a room, a sign or a person opens it; hovering is gone. Landscape dark glass, Parchment a torn slip, Board slate, Flat as
the game's text; the room's ground lit with an edge. The map's own note (which herb) always near the top. It may go out over the panes.

**The group, 2026-12-26:** names on the arrows at the edge; a press there or on a name in the Group pane, and the map follows that one. The owner cannot try it
themselves: taken to be right until someone says otherwise (`lab/company.md`).

**Weather, Character effects and Balloons** are three switches, none under another (2026-12-25).
