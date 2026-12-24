# Track `notices`: notices from the desktop, and the map in all of the window

## What it does

**Notices** (`core/notices.ts`, `app/src/system.rs` `Notices`, `platforms/linux/src/notices.rs`). While no
window of the app has the keys, the desktop tells of what is said to you, your character, your group, timers
and the client: Settings, Notices has the switch and the five kinds. Several about one thing become one; a new one takes the
old one's place; the same words are not told twice within a minute; all go when you are back. A press brings
the app forward. The title counts them (`(3) MUME Cockpit`) and the window asks for attention. The text goes to this
machine's notification service only, and never a password prompt's.

**The map in all of the window** (`core/full-map.ts`, `app/src/full.rs`). Alt+M, `#map full` or the button in the
Map pane's row; the same or Esc goes back. Over it: you and your group, the clock, the last lines (those that
have been read go after 40 s, the last four stay), the input line. The map can be dragged and zoomed. PageUp
gives the text more room; Esc closes first an open card, then goes to the text's end, then back to the panes. A map in a window of its own fills its screen, and
one plays on in the client. It takes the map's picture as it is, so any style of the map works.

The owner chose (2026-12-24) you and the group at the top left, the text at the bottom left.

What the Map pane has on the map is over the full map too: `plan` gives it a place of its own (`cards`, `keys`), where it
is never over you, the group, the clock or the input line; `MapView.renderWhole` draws the pane's own search, way, room's card and
legend there, `FullMap.mouse` presses them. The way's box is at the top, as the text has the foot. Their text fields go
to the window as those of a pane `map/full`; sheets named `full/over-…` lie over the game's text.

## To try it

1. `#notice test`, then go to another program within five seconds.
2. Settings, Notices: the switches.
3. Alt+M, walk, PageUp, Esc, Esc.
4. Over the full map: the glass beside your name (or `#map smith`), Enter for the way, a right-click on a room, a press
   on a layer in the legend, the eye that shows all under the fog of war.
5. `#macro {F6} {#map full}` binds another key. A macro of your own on Alt+M goes before the app's.

## Checked how

`tests/notices.test.ts`, `tests/full-map.test.ts`, the tests in `app/src/full.rs`;
`platforms/linux/tools/notices.sh` (a stand-in service), `notices-seen.sh` (swaync) and `full-seen.sh` (two outputs), each in a
session bus or compositor of its own.

Of the reference scenes `settings` differs by the Notices tab and `play` by the season of the map's tiles;
neither picture was updated.

## What it costs

- Nothing while nothing happens: no timer of its own. Notices are worked out after the text is out.
- The way in or out: 280 ms, about 38 pictures; it starts 7 to 15 ms after it is asked for (three runs, on mains, at a load of 26).
- A picture in all of the window took 0.3 to 0.4 ms (median) on the window's thread, against 0.8 to 1.0 ms with the panes,
  which are not drawn meanwhile. One run of each, with other tracks at work: no more than a hint.
- The latency from key to picture was not measured with `commit-bench.mjs`: that needs the machine alone.

## Not done

- Windows and macOS show no notices: honest stubs, not compiled or tried here. Nor has the full map been tried there.
- The fight card of the Group pane belongs over the full map, but the stand-in never gives an opponent: not seen.
- On another screen the last lines are only shown: they are selected and scrolled in the client's window.

## Next

Notices on Windows and macOS.

## The Settings popup as a whole

- Tabs: Appearance, Text, Mapper, Docks, Weather, Notices. In a narrow popup they stand closer, then in smaller letters.
- Text (was "Text input"): what the app adds to the game text (Event lines, Hidden exits, Exit warnings, Room notes), and the line one types on.
- Mapper: the style on four pictures (`app/pictures/map-*.jpg`, 480 x 300, drawn by `tools/map3d/look.mjs`, in the program as `style:<name>`), fog, layers,
  what is on the map, the map file; last what only some styles use: the background (Flat), the tileset (not Parchment).
- Weather: Weather, Character effects, Balloons. "New sky" and `weather.fresh` are gone: the app's sky is drawn on a dark page, the web's on a light one.
- Pictures over a popup are cut to what shows of its body (`Pen.pictures`). They spilled past its edge before, in `main` too.
- The panel with its shadow is a sheet of its own (`popup-back`): a change on Mapper is painted in 15 to 60 ms instead of some 200 (at two dots a px).
- A page is never lower than the highest (`Popup.least`), scrolls only when its own rows need it, and follows the Tab key.
