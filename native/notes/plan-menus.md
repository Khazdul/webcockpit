# Plan: start page, menu bar, and the web client's look (2026-12-22)

> The owner's word, 2026-12-22: a start page and the menu bar as in the web
> client, everything reachable without typing, and the parts the app has as
> near pixel-identical to the web client as can be. Weather, balloons and
> such come later. This amends `../intent.md`.

Order, when time runs out: menus first, then likeness.

1. **Start page.** The web's sky for the game's hour, the wordmark, the
   panel, quote and almanac, all still. Enter MUME, the owner row (log in,
   log out, the sync's state), Profile, Scripts, About. One account at a
   time, as the web: to change it is to log out and in; what would be lost
   is said first.
2. **Menu bar.** Clock, Profile (choose), Scripts (on and off), Panes,
   Settings, Fullscreen, Exit (back to the start page). The profile and
   script editors come later.
3. **Likeness.** Font, cell, frames, titles, panes and input row against
   pictures of the web client at the same size.

How:

- **Sheets.** What is not the cell grid (start page, dialogs, popups, bar)
  is a sheet: the core makes it as SVG with the web's own values, a thread
  of its own draws it (resvg), the window lays the finished picture over
  the rest. Game text never waits for one.
- **Canvas.** The sky is the web's own code (`src/start/sky`) on a small 2D
  canvas of the app's (tiny-skia).
- The start page connects nothing: Enter MUME does.
- Everything the menus write is of kinds the app writes already (its own
  settings, script on/off as the web stores it, the profile chosen).

Not without the owner: a push, a new kind of data to the account, an
official latency run.
