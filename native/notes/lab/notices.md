# Track `notices`: notices from the desktop, and the map in a window of its own

## What it does

**Notices** (`core/notices.ts`, `app/src/system.rs` `Notices`, `platforms/linux/src/notices.rs`). While no
window of the app has the keys, the desktop tells of what is said to you, your character, your group, timers
and the client: Settings, Notices has the switch and the five kinds. Several about one thing become one; a new one takes the
old one's place; the same words are not told twice within a minute; all go when you are back. A press brings
the app forward. The title counts them (`(3) MUME Cockpit`) and the window asks for attention. The text goes to this
machine's notification service only, and never a password prompt's.

**The map in a window of its own** (`core/cockpit.ts`, `app/src/main.rs` `fill_screen`). The arrow in the Map pane's row, or
`#panes map window`. There the map goes to the window's edges, and its row has a button that fills the screen; F11 does the same
when no macro has it (in any pane's own window), and Esc goes back, after an open card. The core sends `fillOwn`; `UiEvent::Own` says
the window's px and whether it is filled. The size it has while filled is not kept for the next start. The search, the way, a room's card
and the legend are the pane's own and need nothing more. With the fog of war on, an eye beside the glass shows all, and fog again.

The map over the game (Alt+M, `#map full`) was tried by the owner on 2026-12-24 and taken away: whoever wants it large has
it in a window of its own. It is in the history at `6a0b4c76` to `b9c8ff12`.

## To try it

1. `#notice test`, then go to another program within five seconds.
2. Settings, Notices: the switches.
3. The arrow at the right of the Map pane's row; then the button in the new window's row, or F11; Esc.
4. There: the glass (Enter for the way), a right-click on a room, the eye with the fog of war on (Settings, Mapper).

## Checked how

`tests/notices.test.ts`, `tests/cockpit.test.ts`;
`platforms/linux/tools/notices.sh` (a stand-in service), `notices-seen.sh` (swaync) and `map-window-seen.sh` (the map's window and
the client's own full screen, with real keys and mouse), each in a
session bus or compositor of its own.

Of the reference scenes `settings` differs by the Notices tab and `play` by the season of the map's tiles;
neither picture was updated.

## What it costs

- Nothing while nothing happens: no timer of its own. Notices are worked out after the text is out.
- The latency from key to picture was not measured with `commit-bench.mjs`: that needs the machine alone.

## Not done

- Windows and macOS show no notices: honest stubs, not compiled or tried here. Nor has the map's window been filled there.

## Next

Notices on Windows and macOS.

## The Settings popup as a whole

- Tabs: Appearance, Text, Mapper, Docks, Weather, Notices. In a narrow popup they stand closer, then in smaller letters.
- Text (was "Text input"): what the app adds to the game text (Event lines, Hidden exits, Exit warnings, Room notes), and the line one types on.
- Mapper: three pages under the tab (`MAP_PAGES`, `mapper-rows.ts`), the same in the Map pane's Gear. Map: the style on four pictures, Landscape first
  (`app/pictures/map-*.jpg`, 480 x 300, drawn by `tools/map3d/look.mjs`, in the program as `style:<name>`), fog, and all that is changed often.
  Layers. Tiles and file: what one sets once. A popup opens on Map. What the chosen style does not use is pale, not away: nothing jumps.
  Whether the map shows at all is said in the panes' menu and by `#panes map`, not here. A row whose name does not fit beside its control has the control
  under it, over all of the width (`Pen.setting`; `popup-rows.test.ts` looks at every popup at five sizes of text and three widths).
- The popup is never higher than in `main` at be9960d6 (777 px at 1716 x 1056 and 1400 x 860, 560 at 900 x 600): a test holds it (`settings-popup.test.ts`).
  Before the pages it was 878, 820 and 560. A new row goes on the page where it belongs, and the test says when there is no room.
- Landscape is the default (`core/lab.ts`); a style that is in `lab.json` stays. When a look throws, made or drawn, the flat map is there and the text says so
  (`fell`, tried at a first start with both). The scenes of `reference/` are played with Flat, as their pictures were made.
- Weather: Weather behind the text (the map has its own, always), Character effects, Balloons. "New sky" and `weather.fresh` are gone: the app's sky is drawn on a dark page, the web's on a light one. None is under another since 2026-12-25 (`sky.md`).
- Pictures over a popup are cut to what shows of its body (`Pen.pictures`). They spilled past its edge before, in `main` too.
- The panel with its shadow is a sheet of its own (`popup-back`): a change on Mapper is painted in 15 to 60 ms instead of some 200 (at two dots a px).
- A page is never lower than the highest (`Popup.least`), scrolls only when its own rows need it, and follows the Tab key.
