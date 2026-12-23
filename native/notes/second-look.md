# A second look (2026-12-23, night)

The app tried as a player would, by one who built none of it, beside the web
client where it has the same thing. Against a stand-in for MUME and a local
account service, in a compositor of its own. Worst first. "Sure" is what was
made to happen more than once or read in the code.

## Stops play or loses data

1. **Fixed (65dae395). A later run of a saved evening was not saved.** Exit
   with stars, play again within the evening, Exit with the stars as they
   stand: History said "Saved ****" for the whole evening, but the later run
   was not marked, did not go to the account, and would have been swept after
   14 days. `core/ui/bar-popups.ts` saved only when the stars were touched;
   the web always does. Sure. Runs missed before the fix are taken along the
   next time that evening is saved.
2. **Not fixed: the same loss when the game ends another way.** A later run of
   a saved evening that ends by closing the window is not marked as saved
   (seen). Rent, a lost connection and a crash go the same way by the code
   (`core/runs.ts` `ended()` saves nothing; not tried). `#runs` says "saved
   when it ends", which is then untrue. The web saves only at Exit as well, so
   it is a choice: `ended()` could save a run whose evening is saved already.
   Until then: save the evening once more in History, or by `#runs save`.
3. **Fixed (dd0249b0). A map turned off and on again stayed empty** until a
   restart: by the Panes popup, `#panes map`, its cross, or a layout brought
   back. `core/cockpit.ts` kept what it had sent, `app/src/scene.rs` had
   thrown it away. Sure.

## Annoying

4. **Fixed (0011e57f). "Storage full" on the start page** as soon as one script
   of one's own was made or changed in the app. Scripts are not written to the
   account, and the app's own refusal was read as the account's. Sure.
5. **Fixed (685b6797). After a log out the guest had no profile:** the account's stayed chosen, "Profile x not found; no profile loaded", so no
   aliases or macros. Sure.
6. **`[SPELL] shield up.` and the like in the game text**, a line for each
   spell that starts, is refreshed or ends. In the web they go to the UI pane,
   which is off by default. The app has no switch. `core/text.ts`, on
   `ui.message`; meant so by its comment. Sure.
7. **The app's own older lines keep their colours when the theme changes**:
   yellow and grey on Paper are hard to read, and a `Note:` label printed on
   Paper vanishes on black. The web colours them anew. `core/text.ts` sends
   fixed colours. Sure.
8. **A floating glass pane shows the game's text sharp behind it**, so the
   labels of a floating map are hard to read. The web blurs it. Sure.

## Small

9. The Account page says "2 of this app's own changes stay here (it writes
   profile, comm, timers, scriptData, ...)": internal words, and not that it is
   the scripts. The log out question says "2 changes" in the same way, where it
   matters what is thrown away. `core/cloud.ts`.
10. Closing the window in the game asks with a plain box, without Exit's stars.
11. Panes in windows of their own open already at the start page: the map shows
    a chance area, the group is empty, and a tiling desktop shrinks the page.
12. `#help` lists `#perf` and `#menu`, which the app lacks, and not its own
    `#login`, `#logout`, `#sync`, `#runs`, `#reconnect`, `#weather`.
13. The profile editor in a 450 px wide window: the name is cut to "…" and the
    empty list's text at both ends.
14. Scripts: names in small monospace, help as plain text, no "Reset all";
    About is shorter than the web's. History has no Diary.
15. A played run stands at the bottom, the web's begins at the top; after a
    lost connection in it the web empties the panes and the app keeps Comm.
16. **Fixed (8fef06a6).** A played run showed the login's `change width` commands.
17. **Fixed (25f199b3).** "Background" lay over "Themed" in the Dock popup.

## Tried, and worked

- First start with an empty folder, guest, wrong password, login, restart, log
  out (it asks first, and Enter alone throws nothing away).
- Every page of the start page by keys; most by mouse. A profile made, an
  action added in Lite and saved, a script made, saved and its fault shown.
- Panes docked, floating and in windows of their own; colour, border, glass,
  size; dock width and the split between panes by dragging; layouts saved and
  brought back; all of it after a restart.
- The Gears of Character, Group, Spells, Map and Comm open beside the pane.
  Rows changed in Group and Spells showed in the pane at once and were there
  after a restart; Character and Comm rows were changed, not looked at again.
- Settings: font, bold, dock theme and colour, tileset, tokens, reset, and the
  four rows of Text input. Those of the first three tabs after a restart too.
- Alias, macro, history, search, autosuggest, marking and copying, the editor
  beside the game, a reply and a search in Comm, a lost connection and
  `#reconnect`, Exit with stars, History, statistics, playing, skipping, pause.
- 900x600, 1280x720, 1716x1056, 2560x1400, scale 1.5 and 1.6, 26 px text, 32 px
  padding, Paper beside the web's.
- An hour of play in three minutes (13 565 lines): no error in log.txt, memory
  418 MiB at first and 207 at the end, 7 MiB of data.
- Deleting in History: it asks, and Enter alone deletes nothing.
- `ending.sh`, `two-starts.sh`, `login-restart.sh`, `own-windows.sh` and `mouse.sh`:
  all ok. Give `login-restart.sh` an address: without one it uses port 8797.

## Not tried

Links, a hidden password prompt, a dead link in the middle of a fight; import
of profiles and scripts, renaming; Characters: portrait, notes, removing;
History: backup, restore; the Map's Gear row by row; the palette, font
colours, scrollback; themes beside black and Paper; Gears in panes' own windows.
