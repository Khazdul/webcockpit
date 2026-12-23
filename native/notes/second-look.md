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
2. **Fixed (6de5ab99): the same loss when the game ended another way.** What
   is played of a saved evening is saved with it at rent, a lost connection
   and a closed window, and after a crash at the next start (`core/runs.ts`
   `ended()`, `sweep()`). An evening that is not saved stays unsaved, and one
   that is removed stays removed. The web saves only at Exit.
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
6. **Fixed (ddcff09a). `[SPELL] shield up.` and the like in the game text.**
   Off now, as in the web; Settings, Event lines, shows them. Errors and
   warnings always show. `core/text.ts`.
7. **Fixed (2c657624). The app's own older lines kept their colours when the
   theme changed.** They carry a role now, which the window looks up as it
   draws (`core/look.ts` `ownColor`).
8. **A floating glass pane shows the game's text sharp behind it**, so the
   labels of a floating map are hard to read. The web blurs it. Sure.

## Small

9. **Fixed (8f607155).** The Account page and the log out question name the
   scripts that stay in the app, where they gave a number and internal words.
10. **Fixed (f819e534).** Closing the window in the game asks with Exit's stars.
    A second close ends the app; a core that does not answer within a second
    is asked for by the plain box.
11. **Fixed (bf25b9ce).** Panes in windows of their own opened already at the
    start page; they open with the game now. After Exit they stay where they
    are: opened anew they would lose the place the player gave them.
12. **Fixed (fe4e113e).** `#help` and the manual have the app's own commands,
    and not `#perf` and `#menu`.
13. **Fixed (97350928).** The profile editor in a 450 px wide window: the start
    of the name and the whole of the empty list's text show.
14. **Left.** Scripts: names in small monospace, help as plain text ("Reset all"
    is there, under a script that has settings); About is shorter than the
    web's; History has no Diary. The Diary is a page of its own to build, the
    rest is a matter of taste: for the owner to say.
15. **Left.** A played run stands at the bottom, the web's begins at the top:
    that is how the window lays out all its text (`app/src/textpane.rs`), and
    not worth a second way. After a lost connection in it the web empties the
    panes and the app keeps Comm: not looked into.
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
  all ok. `login-restart.sh` must be given an address.

## Not tried

Links, a hidden password prompt, a dead link in the middle of a fight; import
of profiles and scripts, renaming; Characters: portrait, notes, removing;
History: backup, restore; the Map's Gear row by row; the palette, font
colours, scrollback; themes beside black and Paper; Gears in panes' own windows.
