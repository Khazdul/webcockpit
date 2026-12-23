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
8. **Fixed (`app/src/glass.rs`). A floating glass pane showed the game's text sharp
   behind it**, so the labels of a floating map were hard to read. Blurred as in the web.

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

# A third look (the same night)

What the second look did not reach, in the same way. The numbers go on.

## Stops play or loses data

18. **Fixed (9601c283). A data file that could not be opened ended the start
    without a word**: a folder that may not be written, a full disk, a
    `data.sqlite` that is no database. The window closed and only the terminal
    said why. Now a small window says what is wrong and where, leaves the file
    as it is, and Enter tries again (`folder.rs` `no_data`). Sure.
19. **Fixed (96c80a76). A data file damaged further in ended the app without a
    word** at the first read of the damaged part, at every start. After a run
    that did not end in order (the file `open` is left in the folder) the whole
    file is looked through before anything of it is read. A window like 18's
    says so and names the newest daily copy; Enter looks again, O opens it as
    it is. Nothing is restored or removed (`platforms/linux/tools/damaged.sh`). A file damaged
    while the app was closed in order is still found only by a crash first.
20. **Fixed (e9cc2ffa). An old profile lost its letters at import.** A file in
    Latin-1 or Windows-1252 (an old JMC or TinTin++ one) got U+FFFD for each
    of its other letters, in the saved profile: `core/shim.js`'s TextDecoder
    never refused bad UTF-8, so the way for old files was never taken.
    Scripts read files by the same function. Sure for profiles; a script
    was not tried again. Profiles imported before must be imported again.

## Annoying

21. **Fixed (61d13a3d). A link that dies without closing** showed only as a small
    amber dot, and `flee` was echoed as if it went. What nobody has acknowledged
    for 20 s now ends the connection, as a lost one: some 20 s after a command,
    within 30 in silence (`platforms/linux/tools/dead-link.sh` drops the packets). Nothing
    reconnects by itself. A game that hangs while its machine still
    acknowledges is not found so: the dot is the only sign, as on the web.
22. **Fixed (b4bd376d, 262ece1d). After a login the guest's profiles, scripts and
    runs were out of sight and nothing said where they went.** A line says what
    is kept and that a log out brings it back, only when the guest had something.

## Small

23. Fixed (9990e627): the map's room text came only if the mouse was quite
    still for three seconds; the web allows 4 px.
24. Fixed (a6cb23f3): the palette's hex field kept the old colour after another
    background was chosen.
25. Fixed (fc757fb4): Group's Gear did not say that a token can be clicked.
26. Fixed (f001b37c, 3e212e40), for those who test: a start with `--tcp` opened
    the desktop's own file dialogs, for a picture and for a map file.
27. Fixed (623989a4): the box that asks for a picture's path, on a desktop
    without a file dialog, was seen through where the look picker lay under it.
28. Fixed (fc4e1baa): random bytes were imported as a profile ("33 kept as they
    were, 0 warnings"). A file that is no text, or is a zip, is refused with the
    reason, for scripts too.
29. Fixed: docking a pane from its own window left the pointer on the cross of the
    pane at the top, and a double click hid Character. The second press is not
    taken when the first closed its window (`platforms/linux/tools/dock-click.sh`).
30. Fixed (ca0d48c6): a window of its own for the map had a strip of the theme's
    background at the right and at the bottom. It has the map's own now.

## Tried, and worked

- A hidden password: stars, sent, not in the input history, nowhere in the data.
- Import of profiles: a name that is there becomes `_2`; a folder, a missing
  and an empty file. Of scripts: the text is shown first, it comes turned off,
  `_2` the second time, and it ran when turned on. Renaming: a taken name, a bad
  one, only the capitals, the selected one.
- History: delete, backup, restore; the same twice; a backup made by the web;
  one cut short, one with a bad line, one that is something else (each refused
  with a reason, nothing half restored).
- Characters: notes (kept though the app was ended 0.4 s later, and in the
  account), removing (Enter alone does not), a character that comes back
  into an old card, a picture of one's own: cropped, used, sent; 9000x9000 px; a
  file that is no picture.
- A login from a folder with its own things and back; the log out warns of a run
  that only the app has.
- The folder made read-only, and the disk full, in the middle of play: told,
  marked in the bar, kept, and saved when it could be.
- Links: http opens, `file:` does not.
- The Map's Gear: all rows changed something but "Show map pane" (not pressed)
  and the hover text's size (not compared). A map file, a wrong one, back to the
  bundled one; the rest after a restart.
- Gears in the own windows of Character, Group, Map and Comm open; a Map
  window and a dock without border after a restart.
- All eleven backgrounds, a font colour, an input colour, a palette colour.

## Not tried

The colour Picker.

Tried since (2026-12-23): the network really gone and back, and Gears in windows of
their own (the owner); two accounts after each other in one folder
(`platforms/linux/tools/two-accounts.sh`); 120,000 lines at the deepest scrollback (50,000): 6 ms for
the slowest picture; 300 sessions of 1 MB each: restored in some 6 s, backed up in
some 14 s, the same text again, but the app then holds 1 to 1.3 GB until it is
closed (1.7 GB at most).
