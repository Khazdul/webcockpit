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
gives the text more room; the first Esc then goes to its end. A map in a window of its own fills its screen, and
one plays on in the client. It takes the map's picture as it is, so any style of the map works.

## To try it

1. `#notice test`, then go to another program within five seconds.
2. Settings, Notices: the switches.
3. Alt+M, walk, PageUp, Esc, Esc.
4. `#map full band` for the other placing, `#map full corners` for the first again.
5. `#macro {F6} {#map full}` binds another key. A macro of your own on Alt+M goes before the app's.

## Checked how

`tests/notices.test.ts`, `tests/full-map.test.ts`, the tests in `app/src/full.rs`;
`platforms/linux/tools/notices.sh` (a stand-in service), `notices-seen.sh` (swaync) and `full-seen.sh` (two outputs), each in a
session bus or compositor of its own. `--play` has a new step, `frame x.ppm`: a picture on the way.

Of the reference scenes `settings` differs by the Notices tab and `play` by the season of the map's tiles;
neither picture was updated. `bar.test.ts`, `gear.test.ts` and `balloon-notices.test.ts` fail on the lab's ground (`fcbe107c`) too.

## What it costs

- Nothing while nothing happens: no timer of its own. Notices are worked out after the text is out.
- The way in or out: 280 ms, about 38 pictures; it starts 7 to 15 ms after it is asked for (three runs, on mains, at a load of 26).
- A picture in all of the window took 0.3 to 0.4 ms (median) on the window's thread, against 0.8 to 1.0 ms with the panes,
  which are not drawn meanwhile. One run of each, with other tracks at work: no more than a hint.
- The latency from key to picture was not measured with `commit-bench.mjs`: that needs the machine alone.

## Not done

- Windows and macOS show no notices: honest stubs, not compiled or tried here. Nor has the full map been tried there.
- The magnifier, legends and the like that other tracks put in the Map pane are not over the full map. They would be
  parts of `FullMap.draw` and `FullMap.mouse`.
- The fight card of the Group pane belongs over the full map, but the stand-in never gives an opponent: not seen.
- On another screen the last lines are only shown: they are selected and scrolled in the client's window.

## Next

The owner's choice between `corners` and `band`; a row for it in Settings, Mapper if both stay; notices on Windows and macOS.
