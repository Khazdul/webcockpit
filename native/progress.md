# Native client: progress

## Start here

**The lab is the app's own (0.2.0, 2026-12-26).** All of `native/lab` is on `main`: Landscape, Board and Parchment beside Flat, the new sky,
the room's box, following, the search. `notes/lab.md` has what the owner chose and the rules that still hold; `notes/lab/<track>.md` each
part. `releases/<version>.md` is the text a release shows. What happened on the way is under 2026-12-26 below. Next, in this order:

1. What disturbs the owner in daily play.
2. Battery, measured with the owner: under the latency series the machine took 16-17 W with the 3D map as in play, against 8-10 W for 0.1.0.
3. The owner's word on trees, caves and platforms that move when they open (they said: later).
**Before an app from `main` is tried in the owner's folder:** since stage 109 session 6a the database is version 13. An app that has opened a folder
once with it leaves 0.2.0 and older unable to save there (`src/core/db.ts`, `VersionError`). Try it with `--dir` till the next release is out;
going back to an older release after that needs the folder as it was before.

4. Small and known: Windows builds two or three of Landscape's programs anew each start; Parchment made slowly while Landscape is drawn on
   a computer without a graphics card (81 s); a campfire's light on the ground ends in a hard edge at night near room #242; without OpenGL
   ES 3 the app ends with a line in `log.txt` and no window. No real Windows PC or Mac has been tried with 0.2.0, only GitHub's machines
   and a virtual one.
5. On `main`, not pushed and not released: a key that is already down when the window gets the keys is no longer typed (X11 and Windows; 0.2.0
   and all before have it). With software drawing the app sometimes crashed when it was closed while the map was made (about 1 in 10, inside
   LLVM; a real card not tried). Under heavy load a word typed just after the start may not reach the game (in 0.1.2 too).
   Read in the code, not tried (2026-12-26): a script that takes its own mark off the map takes the search's marks instead, since `core/map.ts`
   gives every `unmark` to the guide. Stage 109 session 3 gives the guide's message another name, which mends it.
6. The film is on `video/desktop-film` (`video/manuscript-desktop.md`, `video/desktop/`), its takes in `~/.cache/webcockpit-film`. A session
   started in the root goes on with it. Draft 4 (2026-12-26) waits for the owner's word: from the Ford west to Bree, no Moria,
   the client with a large map. Before the last takes: the map's uneven motion in the client's takes (the manuscript, "Later").

2026-12-23, the night: nearly all of the web client is in the app, on `main`
and pushed (`notes/plan-night.md`: what was asked and what is allowed).

1. The owner's folder is repaired (2026-12-23 08:04, on their word) and has
   synced once; their binary has been the newest `main` since then. The copy
   from before is `~/.config/mumecockpit.before-repair-2026-12-23-08-04-43`:
   private, theirs to delete.
2. What the owner says disturbs them.
3. The web fixes found here are released (0.34.2, 2026-12-23). Open rows of the app,
   small or a matter of taste: `notes/second-look.md`.
4. Not built: motion in the menus. Sharing runs and Community stay on the web
   (the owner, 2026-12-23): the app has buttons that open the browser there. Share's
   link (`?share=<session>`) is in the web since 0.34.3. The owner's launcher starts the released AppImage in
   `~/.local/opt/mumecockpit/` (2026-12-23), no longer the one in `app/target/release`.
5. Other systems (`notes/platforms.md`): steps 1 and 2 are built (2026-12-23), a
   session and a worktree each, started in `platforms/<system>/`; each has its
   own `progress.md`. This file is the app's and what they share. The update (`spec.md` 6b) and Linux's
   package are built; **0.1.0 is published for all three (2026-12-23)**, by `.github/workflows/native-release.yml`. Next is step 3's page on the site. The signing key is made (2026-12-23) and in `KEYS`.

Waits for the owner: how many daily backups to keep.

## From the web, not in the app yet

Written by sessions on the web client (`../CLAUDE.md`), one line each: date, what
changed, the web's commit or stage. A session here takes the line away when it
is built, or when the owner says the app shall not have it.

- 2026-12-26, stage 109 session 1 (ADR 0217): the web's Character effects and Balloons no longer hang on its weather, marked by
  `weather.apart` in the settings. The app's store is opened with `weatherApart: false` and does not set that mark. Session 7 takes the pair in
  `weather.json` into the settings and that option away; read "Left for session 7" in the ADR first (folders begun with 0.2.0).
- 2026-12-26, stage 109 session 6a (ADR 0220): the account has a kind `mapNotes`, the player's own notes and pins on rooms. The app keeps it unread and
  writes nothing of it; `map-notes.json` is as it was. Session 7 reads it and takes the file in: "What session 7 needs" in `docs/stages/109-from-the-desktop-app.md`.

(Older differences: `notes/second-look.md`.)

## Status

| Step | Status |
|---|---|
| P1a: raw core | passed 2026-12-22 |
| P1b: the shared core in V8 | passed 2026-12-22 |
| Text play | built, played by the owner |
| Panes and the key manager | built |
| Map | built |
| Popped-out panes | built |
| Sync | on for the owner's account, all kinds of the first version, verified by the owner 2026-12-22 |
| Start page and menu bar | built; tried by the owner 2026-12-22. Log out and change of account tried on a local service only |
| The web's look in play | built: docks, Character, Group, Comm, Timers, Statistics, each with its Gear |
| Profile and script editors | built 2026-12-22; scripts are written to the account since 2026-12-23, on the owner's word |
| Looks: choose, own images, share | built; written to the account on the owner's word |
| Characters, History, Statistics, playing a run | built 2026-12-23 |
| Spotlights and Diary (tabs of History) | built 2026-12-23; tried by the owner, who asked for the choice of characters and the downloads below |
| Usage statistics | the site knows the app and its version by its `User-Agent` (the web's stage 108, ADR 0216; from the site's next release; until then `other`) |
| Weather | built, over the game and behind the start page; balloons, off by default |
| Intent and spec | approved 2026-12-23 |
| Other systems | step 1 done 2026-12-23: Linux green at GitHub, Windows and macOS compile (stubs). Step 2 built 2026-12-23, 0.1.0 published the same day: the update and Linux's AppImage; Windows (`platforms/windows/progress.md`); macOS (`platforms/macos/progress.md`) |

Official, 0.2.0's code, 2026-12-26 (M71's script, 3 performance blocks, 3 runs a cell, a build of 34f81bf6; seeded from 0.1.0's template, so
Landscape and the new sky are on; ms, median / p90):

| | text | reply |
|---|---|---|
| powwow through MMapper | 1.65 / 1.81 | 1.09 / 1.30 |
| the app, weather off | 0.95 / 1.13 | 0.95 / 1.14 |
| the app, a day sky | 0.90 / 1.08 | 0.88 / 1.04 |
| the app, as in play (every pane fed, a new room each reply, cloudy, Landscape) | 1.03 / 1.24 | 1.01 / 1.23 |

The uneven p90 of 0.1.0 as in play is gone. The app connects directly and powwow goes through MMapper: not the same route, so no
"faster than powwow" from this table. The site still tells 0.1.0's figures; new ones there need a web release.

Official, the released 0.1.0, 2026-12-23 (M71, `notes/research/latency/series-107-m71.sh`, web stage 107, ADR 0215; direct by
WebSocket, mains, performance, 4 runs a cell; ms, median / p90), as told on mumecockpit.com/latency.html:

| | text | reply |
|---|---|---|
| powwow through MMapper | 1.67 / 1.84 | 1.09 / 1.27 |
| the app, weather off | 1.53 / 1.73 | 0.98 / 1.17 |
| the app, a day sky | 1.03 / 1.60 | 0.88 / 1.14 |
| the app, as in play (every pane fed, a new room each reply, cloudy) | 1.06 / 1.79 | 0.99 / 2.28 |
| the app through MMapper, weather off | 1.63 / 1.82 | 1.16 / 1.32 |

Worth a look: as in play, the reply's p90 (runs 1.54 to 2.75) is the only figure that is not at powwow's.

Before the release, 2026-12-22 (`notes/research/latency/series-native-p1.sh`; through
MMapper, mains, performance, 3 runs of 40 a cell; ms, server write -> first
commit, mean of the runs' medians / p90s):

| | text | reply |
|---|---|---|
| powwow in kitty | 1.66 / 1.86 | 1.10 / 1.29 |
| the app, raw core | 1.25 / 1.46 | 0.78 / 0.95 |
| the app, shared core, panes and map on | 1.61 / 1.86 | 1.15 / 1.35 |

The gates were 2.5 / 3.5 and at most 0.5 more for the shared core (0.36 to
0.40). Not in it: a map that moves and panes fed by GMCP (the server sent
none to the client).

Official, as in play (`WALK=1`, 2026-12-22; a step in Bree with GMCP each
reply, group vitals twice a second; the app: first picture with text):

| | text | reply |
|---|---|---|
| powwow in kitty | 2.25 / 6.65 | 1.68 / 6.45 |
| the app, panes fed, map moving | 2.33 / 6.84 | 2.00 / 6.71 |
| powwow, without the two slow steps | 2.19 / 2.52 | 1.62 / 2.16 |
| the app, without them | 2.28 / 2.72 | 1.92 / 2.56 |

Two of the walk's twelve steps take 6-7 ms with both clients: MMapper's work,
by all signs. The median meets the 2.5 limit; p90 meets 3.5 only without those
steps, as powwow's. An hour before, with the panes worked out before the text,
the app had 2.91 / 7.26 and 2.31 / 7.06 (powwow 2.14 / 6.31, 1.81 / 6.92).

## Log

### 2026-12-22

- Brainstorm with the owner written down (`notes/brainstorm.md`).
- P1a: winit, OpenGL ES 3 through glutin, swash; one draw call a picture,
  swap interval 0, drawn when the text comes and not on the frame clock.
- Unofficial, hidden window, no MMapper: server write → commit 0.55 ms
  median, 0.73 p90 (54 sends). Not comparable with M69's figures.
- P1b and text play: the core in V8 (`core/`), split scrollback, selection,
  macros, password mask, profile files, Lua and the bundled scripts, storage
  in SQLite (recorded runs stay on the disk), runs recorded as on the web.
- Panes: Character, Group, Timers, Comm, script panes; docked, floating or
  in windows of their own. The key manager works, its map marks too.
- Map: the web client's worker and WebGL2 renderer, unchanged, in a second
  V8 with a GL context of its own (`app/src/map.rs`, `core/gl-shim.js`);
  finished pictures are shared textures, so text never waits for it.
- MUME's texts to edit open in a plain window (`app/src/editor.rs`).
- Never tried: a login on the real MUME (only its welcome screen).
- Sync (`core/cloud.ts`): the web client's login, crypto and engine, off
  without `--cloud <address>`. Reads only; writing (`--cloud-write`) is
  taken for a service on this machine alone. Keys and session in the
  keyring. `#login`, `#logout`, `#sync`. Checked with `tools/cloud-account.sh`
  against `npm run dev:cloud`: login, pull, push, a conflict, refused logins,
  logout. Not synced: settings (copied once), recorded runs, looks.
- Fixed: with a recorded run in the data file the next start read it as
  empty. A file that does not read now stops the app.
- Before the first write of a day the account, as the service has it, is
  copied to `backup/<date>-<name>/` (`core/backup.ts`): profiles as .tin, the
  rest in items.json. No copy, no write. Checked locally, the failure too.
  Copies are never deleted by the app.
- Writing profiles, Comm, timers, script data, saved runs and the app's settings to the real service is on since
  2026-12-22 (the owner's word); nothing else is: `may_write` and `allowed` in `app/src/cloud.rs`.
  `--cloud-write none` turns it off. A kind that may not be written waits
  here and no longer stops the rest of the round.
- The owner has seen an alias from the app on the web (2026-12-22).
- Fixed: `game.attach(bus)` was missing, so timers were never saved nor
  cleared on a new connection; the hidden `info` poll never ran (no OB, DB,
  PB, ABS). Closing the app now saves what the web saves on `pagehide` and
  sends the last changes to the account (3 s at most).
- Comm and timers checked locally between two folders: merged, nothing lost.
- The owner has seen Comm and timers from the app on the web (2026-12-22).
- Script data checked locally: a key from each of two folders reaches the other.
  One record per script, last writer, as between two browsers.
- The settings copied at the first login bring the web's panes: with
  Character off there it is off here (`#panes character on`).
- The hidden `info` poll works against real MUME (the owner, 2026-12-22).
- Script data verified both ways by the owner (2026-12-22).
- Recorded runs (`core/runs.ts`): `#runs`, `#runs save [n] [stars]`,
  `#runs remove <n>` (unsaved ones only); unsaved ones go after 14 days.
  Saved ones go up by the web's own queue; of the account's only the list is
  read (no player here). The app never deletes a run or a body in the account
  that it did not upload itself, and leaves the tidying of loose bodies to the
  web. Checked locally: upload, opened by the web's code, a folder that synced
  before runs were known.
- Runs verified by the owner on the web (2026-12-22).
- Panes in windows of their own, checked in a nested compositor with real
  keys: closing one hides the pane, it comes back in its own window, also at
  the next start; what is typed there goes to the input line, and so do
  Enter/Esc for the question at closing. Opens in 18-72 ms. `--play` never
  shows these windows. Not checked: the mouse button ↙ (`#panes <name> client`
  does the same).
- The app's settings and pane layout (`core/settings.ts`) are an item of their
  own in the account, type `native`. No web change and no release is needed:
  the web's engine leaves a type it does not know alone, and must not learn to
  store it (an older tab beside a newer one would delete it). Test beside the
  web's own engine: `npx vitest run --config native/vitest.config.ts`. Checked
  locally between two folders. Own windows and the chosen profile
  (`settings.json`) stay on the machine.
- Settings are written to the real account too (the owner's word,
  2026-12-22). Not written there: scripts' own code, looks.
- Verified by the owner: the app's settings sync, and the app and the web
  client keep a layout each (asked and decided, 2026-12-22).
- Drafts of `intent.md` and `spec.md`: wait for the owner's approval.
- `tools/own-windows.sh`: the panes' own windows checked with real keys.
- Merged to `main`; the web client's types, unit and worker tests and build
  pass with it there. Its e2e was not run: nothing in `src/` differs.
- Long sessions, sped up (`tools/evening.sh`; `--speed`, `--trace` in the
  app): evenings of up to 9 h, one with the text and pace of a real log of
  the owner's. RSS stays at 250-380 MB. Found and fixed: fake-indexeddb kept
  every finished transaction (live heap 7 to 86 MB in 9 h, the core's small
  work 5 times slower; now 16-17 MB and even over 6 h); a start after 6 h of
  recorded play took 0.75 s to connect, now 0.1; the first sight of a
  character Hack lacks held the window for fontconfig (44 ms seen).
- Latency as in play, unofficial, hidden window (`tools/pace.sh`): GMCP and
  text in one write 1.4 ms median, 1.7 p90 (text alone 0.9, 1.1). Fixed: text
  2 ms after its GMCP waited out the 3 ms between pictures (2.25 median, now
  0.65); only pictures with game text hold text back now.
- The bench reads `--marks`, so a map's picture never passes for the reply's.
  Tried through MMapper in a nested compositor: the panes are fed, the map
  moves.
- The official walk series run (table above).
- Game text is drawn before the panes are worked out (the owner's word).
  Unofficial, old and new build in turn: 1.42 and 1.45 ms median before, 1.05
  and 1.05 after. The official walk series run again: the median limit is met.

### 2026-12-23 (the night from the 22nd)

- Several builders in worktrees, each step reviewed, tried and merged alone;
  `main` pushed after each on the owner's word for this night.
- Built: the rows new in the table above, layouts, columns and splits, search
  in the text, links, MUME's editor. New kinds on the owner's word: looks,
  lookImage, character.
- `notes/parity.md`: 50 things the web has and the app had not. Fixed among
  them: a macro could answer a password prompt, two starts wrote over each
  other, a failed write was told to nobody.
- An incident: "Start here" 1. Since then a check without a folder of its own
  refuses to start (`folder::of`).
- Latency, unofficial: 0.1 ms more in the night's builds was a script that is
  on, not the weather (`pace.sh` starts in a new folder, where mapsearch is on
  since `be7b98c1`). The text now goes to the window before scripts get their
  copy: the core's step 0.58 to 0.44 ms median, 0.41 before the night.
- A long seek in a six-hour run holds the core 50 ms at most, was 222.
- `notes/second-look.md`: the app tried twice as a player would, by one who had
  not built it. Fixed among 30 rows: a later run of a saved evening was not
  saved; a map turned off and on stayed empty; a data file that cannot be
  opened ended the app without a word; old profiles lost their å, ä and ö.
- The accent after a hotkey (the owner's report) had a second cause: keys read
  at once while the app was busy. `own-windows.sh` provokes it now.
- The mark of a running script is a file (`running`), not a row in the
  database; `tools/hang.sh`.
- A damaged data file is told of at a start after a crash (`tools/damaged.sh`);
  a link that dies in silence ends after 20 to 30 s (`tools/dead-link.sh`).
- `pace.sh`, quiet machine on mains, four runs each in turns, middle of the
  medians: 1.50 ms with the build before the weather, 1.19 with `37e24f8a`.
- Six hours of play in six minutes with `37e24f8a`: memory 360 to 460 MB and
  even, no error. The card's memory was 4.7 GB (0.4 to 1.3 at the speed of
  play; 0.1 before the weather): the sun's rays went to the card as covers,
  200 MB a second. The card works them out itself now (`sky.rs`, `triangle`):
  0.4 GB and still. `evening.sh` has it in its `gpu` column: look at it.
- The repair: 59 rows deleted, one sync on the start page, closed. `--check`
  said ok to all but one: the Comm day 2026-12-15 had left the sync's list.
  That is its age (`COMM_LIST_MS`, 8 days 6 hours, passed at 07:00 that
  morning), not the repair; the check does not know of it.

### 2026-12-23 (the day)

- The owner's answers: scripts go to the account (tried on a local service:
  new, edited, deleted, edited on the web); `gmcp-lazy` merged; the powwow
  series when it suits.
- The saving of a saved evening's later runs moved into the web client's
  `RunLibrary.saveRest`, with its sweep; `core/runs.ts` calls it.
- The HP arc is drawn in a one-line Group row, as the web's is now.
- Checked: the web's unit tests 7092 and its full e2e (2474 passed; 4 failed
  under load and passed alone), 81 of e2e again after the later fixes; the
  app's own tests and window checks.
- The walk series beside powwow ran 09:09-09:17 under a locked screen
  (hyprlock since 05:22; `LockedHint` said no), so it is **not official**.
  Text: powwow 2.07 / 6.84, the app 2.07 / 6.81 (median / p90). No replies:
  the bench types only with the focus on its window. `locked` in
  `series-93-lib.sh` asks for hyprlock too now. To be run again, unlocked
  and with nobody at the machine (`P1_DIR=...-walk3` holds this one).
- "Update the client" stood on the start page for good: two of the web's settings
  items, met by a build that had no format for them, kept the mark `newer`. The
  engine corrects a stale mark now (`src/cloud/sync/engine.ts`).
- A borderless pane shows the hand on its top row also where it has a mouse of its
  own (Comm, the map, Statistics); the row could be dragged all along.
- Share (History) and Community (start page) are buttons that open the web
  client; the web got `?share=<session>`. "Last seen" of a session is renewed by the
  first request of a day (`worker/sessions.ts`). Both released in 0.34.3.
- Spotlights and Diary are tabs of History (`core/ui/history-tabs.ts`, `diary-page.ts`,
  `spotlights-page.ts`, `spotlight-viewer.ts`), with the web's own choice of moments
  and words. They read the runs; all they write is the kinds and the period of the filter,
  `settings.spotlights`, of the kind `settings`. The Diary cuts its own lines and pages. A reel is a `Player`
  with `ReelOptions`: no pane, no login line, the screen emptied before each moment.
- Not as the web's: a page turns at once, the viewer does not grow out of its card,
  the wall turns a row at a time, the period is chosen in a dialog.
- The app's tests run with `npx vitest run --config native/vitest.config.ts` from the
  root; `--dir native/tests` runs the web's instead, and says nothing of it.
- The owner on both tabs: each has its own choice of characters now
  (`core/ui/chosen.ts`): All at every start of the app, a name alone or several, not
  saved. The Diary heeds nothing of the Spotlights filter; its chapter buttons are gone
  (Up and Down go between chapters).
- The account's sessions come to the machine by themselves (`core/downloads.ts`): after
  a sync and when a game is left, never in one. Fetch all is gone. Tried against a
  local service: uploaded from one folder, told of in another's Diary.
- Before other systems, what was left: glass floats blur what is behind them
  (`app/src/glass.rs`; the text's median within 0.1 ms of before, two panes of glass over
  rain), the stray second click after a pane goes home, and the trials at the end of
  `notes/second-look.md`. A fixed place for the installed app is parked (the owner);
  `intent.md` and `spec.md` wait.

### 2026-12-23 (the ground for other systems, step 1)

- All that knows Linux went from ten files of `app/` to `platforms/linux/src`, a crate; the
  app calls it through `app/src/system.rs`. Windows and macOS have the same list as
  stubs. No glutin type is in the list: glutin has no EGL on a Mac.
- `reference/`: six scenes and their pictures; `tools/scenes.mjs` runs and compares
  them. New for checks: `--size 1200x760@1`, and `skyFreeze` in the start page's sky.
- The checks that need Hyprland moved to `platforms/linux/tools/`. (Entries above
  name them where they were.)
- `.github/workflows/native.yml`: Linux builds, tests and draws the scenes in a
  Weston without a screen; Windows and macOS build and test. No tag starts it, it publishes nothing.
- The same as before, old and new build beside each other: the scenes in play equal to the
  bit, the start page but for its moving sky; the window checks (own-windows, mouse,
  ending, two-starts, hang, damaged, dock-click, login-restart, two-accounts, dead-link) all
  pass; `pace.sh`, 3 runs of 91 each in turns, unofficial: medians 1.07, 1.11, 1.09 ms new and
  1.15, 1.10, 1.12 old.
- Not tried since the move: the two file dialogs (they open on the owner's desktop).
- ANGLE was read, not run: `platforms/macos/CLAUDE.md`. One question can upset the plan
  there: the lock that contexts sharing textures have in common.
- Commits: on `native/ground`, merged to `main`, which is not pushed.

### 2026-12-23 (the update, shared by all systems)

- `app/src/update.rs`, `core/update.ts`, `tools/release.mjs`; four new rows in `app/src/system.rs`, stubs for
  Windows and macOS. `spec.md` 6b. The owner's key was made the same day; an app built here never asks.
- The core is told the window's size at the first drawing too (X11 has no word for it), and a package
  goes to the real account service by itself.
- The scenes, the 222 tests, ending, two-starts, hang and login-restart pass. `pace.sh` was not run: it needs the machine alone.
- Details and what is left: `platforms/linux/progress.md`.

### 2026-12-24 (the lab: beyond the web client)

- Built by twelve tracks at once, chosen by the owner from pictures and by trying: the map as landscape, board or parchment beside
  the flat one; fog of war as ink that lifts; a search with every hit on the map, the way, pins and notes of one's own; map layers;
  the map in a window of its own fills a screen; a new sky and weather, caves, houses and towns behind the client, small living
  things; a Room pane; notices from the desktop; hidden exits in the text; the Settings popup set in order.
- Not wanted: sound, seasons on the 3D map, search in saved evenings, the map over the game. Waits: area pictures, the journey film.
- A tester played all of it together; its faults are mended (memory in 3D 1.1 GB to 0.5, the last character's place and route left).
- Latency, unofficial (`pace.sh`): p90 of the text 1.72 to 1.76 ms, today's app 1.78 to 1.90. Mesa made a text wait for the picture before
  it (`disable_throttling`, `platforms/linux`); the cure is a commit of its own (b0c805b9) and would help the released app.
- Faults that `main` has too, mended here: Settings' tileset pictures past the popup's edge; the app ended when stderr could not be
  written (bdc3959d); freed memory kept by every thread (ae8f6e96).
- A test started an old build on the owner's own folder for two minutes (no `--dir`): nothing was lost, the owner was told. No build is
  ever started without `--dir`.
- Checks: 356 native tests, the Rust tests, six scenes (the picture of Settings renewed). Not run: the web's e2e, Windows, macOS.

### 2026-12-24 (four mends from the lab, on the owner's word)

- The text no longer waits for the card to finish the picture before it (Mesa on Intel; `system::first`): with heavy rain p90 1.65
  against 1.83 and 2.11 ms, slowest 1.8 to 2.5 against 4.0 to 4.2 (`pace.sh`, two short runs each).
- An error line that cannot be written no longer ends the app. The tilesets in Settings are cut to the popup.
- glibc has two heaps, not one for each thread: here some 30 MB less in the sky's demo (460 to 426); the large gain is the lab's.
- 223 native tests, the Rust tests and the six scenes pass on Linux. Not pushed, not released.

### 2026-12-25 (the lab's night)
- On `native/lab` only (57b8d5de is the owner's test build): Landscape, Board, Parchment and Flat gone over by independent
  reviewers in turns and mended; `notes/lab/night.md` has the plan, the log and what was left. Nothing on `main`, nothing pushed.
- Keys: three ways for typed words to end up wrong with the map's search mended (277d53c0, 7f02529d); a reader's yes, and a list of rare
  cases that remain (night.md, 07:14).
- Full dots at 3456 x 2160, by turns with a12cbb32, ms a picture (Landscape medians of five runs): Bree near 13.0 to 16.7 (uneven: 14.4 to 20.4 between runs, why is not known), Mirkwood 25.4 to 18.3,
  Lorien 26.4 to 19.5, whole land 18.0 to 18.4, rain 15.2 to 17.1, snow 13.8 to 16.1; Board 7.6-9.6 to 9.1-10.9, rain 11.9;
  Parchment 7.8-9.3 to 9.5-11.3; Flat about 1 more. The app: first start 4.7 s (was 4.1), later starts 1.8 s.
- Next: the owner's answers (the page), harbour water and leaves on their branches (`native/lab-sea`, `native/lab-art-c`), the rare keys,
  battery, the official latency series, Windows and macOS, main's 91c9627d into the lab, what goes to `main`.
- Later the same morning, on the owner's four answers: the grey half as strong from afar, Moria's two halls paved, water at the Grey Havens and
  Tharbad (muted: no rooms). Bree near was uneven because the card's clock falls (950 MHz for 1400), not by our code (`tools/map3d/clock.mjs`
  shows it): at full clock 13.1 before the night, 14.4 after it, 13.8 now. The owner's build: 3f29d59e (decks, yards and gardens under the open sky in all three 3D looks; the Flowery Terrace stays dim, its text names a roof: may be lit).

### 2026-12-25 (0.1.2: Comm's reply field, on the owner's word)

- With a pane in a window of its own and the caret in its field, going to the client without a click left the keys in the field: a
  command went out as a tell. Each window now keeps its own field (`change_win`), and a window that closes takes its field along.
- `own-windows.sh` has it with real keys: it fails on 0.1.1's code, 34 of 34 pass now. 223 native and 73 Rust tests and the six scenes pass on Linux.

### 2026-12-26 (the web's stage 108, on `web/admin-desktop`)

- The admin page tells the app from the browsers by the name in `app/src/cloud.rs`; the beat is as it was. `tests/beat.test.ts` holds
  the two together: the name is changed in both places or not at all.
- `host.system()` (`NAME` in each `platforms/<system>`): the account's list of devices said "Desktop app on Linux" on Windows and
  macOS too. The Windows crate is not compiled here; `native.yml` does it.

### 2026-12-26 (0.2.0: the lab becomes the app)

- The room's box, following, the hopping icons and the three weather switches merged; `CLAUDE.md` at the root has how the web and the app live
  side by side.
- Windows (a virtual machine and GitHub's): Direct3D wrote loops out. One program of Landscape never ended, another was refused; both are
  written anew, and `tests/loops.test.ts` looks for the pattern. A program that takes over 60 s, or a start after one that died while a map
  was first made, gives Flat and a line. Text never waits for the programs.
- `tools/maps.mjs`, new in `native.yml`: every 3D map in every weather in the built app on all three systems, with a hard end between two
  starts. The six scenes had shown only Flat, which is why the Windows fault passed them.
- A late picture in a pane that grew was mirrored all over it: mended. A name on Flat a pixel off on macOS: mended in `src/`, so the web has it
  at its next release.
- Not done: following and the names on the arrows with a real group, any real Windows PC or Mac, battery.
- "gittan" for "Gittan" once in `x11-keys.sh` at GitHub, not seen again in some 700 starts here: cause not proven. A held-up app does not lose a
  Shift. Two things give just that word: a key held as the window gets the keys (ours, mended), and xdotool without the letter in its layout.
  The check now sets the layout, and shows what X sent when the first word is wrong.
- Released 2026-12-26 06:20 for all three (`native-v0.2.0`). GitHub had no Mac free three times; a rerun of the failed job was enough, and
  `publish` leaves the Mac on the version before until then.
- The lab's worktrees, branches and build folders are gone. Its three branches that were not merged, and `native/field-keys`, are in
  `~/.cache/webcockpit-lab-pictures/unmerged-branches.bundle`. The owner's copy of their data from the lab is still in `~/.cache/webcockpit-lab-app/data`
  (their notes and runs from those evenings may be only there): theirs to delete.
- X11's key check was red once ("gittan" for "Gittan") and green on the same commit after. Not explained; the check now says what X sent.

### 2026-12-26 (the system is counted; GitHub's `native-linux` red twice)

- The heartbeat says Linux, macOS or Windows in a header (`app/src/cloud.rs`; the web's ADR 0216, addendum). For the version after 0.2.0; the
  web release with its privacy line comes first.
- `native-linux.yml` on 988a1549: red once for "what is marked is copied", then for `play` on Ubuntu 22.04, each green in the other run.
  The second lacks the answer to `#weather off`, typed 1.2 s after the login: a word lost under load, known, not mended. The first
  is not explained: the check now waits up to 5 s and says how long it took.
