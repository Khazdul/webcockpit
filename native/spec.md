# MUME Cockpit for the desktop: specification

> Status: APPROVED by the owner 2026-12-23. Describes what is
> built; `intent.md` wins over it. Where it says "as the web", the web
> client's `../spec.md` holds.

## 1. Rules

- `native/` has its own CLAUDE.md, intent, spec and progress. The web client
  never imports from it. A change in `../src` for this client is a commit of
  its own and passes the web client's tests.
- Releases are tagged `native-v…` (`v*` deploys the web client). Every
  version names its core version.
- Core, models and drawing know nothing of the system. What differs between
  systems is in `platforms/<system>/`, a crate each, behind one list of functions:
  `app/src/system.rs`. Linux, Windows and macOS are filled in; each says in its own progress what
  is missing (`notes/platforms.md`).

## 2. Parts

| Thread | Does | Where |
|---|---|---|
| Window | input, drawing, windows; Rust | `app/src/main.rs`, `gfx.rs`, `textpane.rs`, `scene.rs`, `input.rs` |
| Core | the web client's TypeScript in V8: telnet, GMCP, rules, Lua, timers, recording, panes, sync | `app/src/js_core.rs`, `core/main.ts` |
| Map | the web client's map worker and WebGL2 renderer in a second V8 with a GL context of its own | `app/src/map.rs`, `core/map.ts` |
| Weather | the web client's weather engine, unchanged, in a third V8; its canvas steps are played in a GL context of its own | `app/src/sky.rs`, `core/sky.ts`, `gl-canvas.ts`, `weather.ts` |
| Paint | the menus' pictures, from SVG and canvas steps made by the core | `app/src/paint.rs`, `core/ui/` |
| Socket | reads MUME's WebSocket (or TCP) | `app/src/net.rs` |
| Storage | one SQLite file behind the core's IndexedDB | `app/src/store.rs`, `core/idb.ts` |

- The core and the window speak in batches (`app/src/model.rs`): what one
  piece of the game's text gave is one picture. The panes it changed come in
  the next, some ms later (the owner's word, 2026-12-22).
- The window never waits for the screen's clock (swap interval 0), and the
  text never waits for the map: finished map pictures are shared textures.
- The weather is two pictures, one under the text and one over it, shared as
  the map's. It draws the next when the window has shown the last, so a
  window that nobody sees has none, and 30 a second at most (12 without the
  keys, one now and then for a still sky). The thread starts with the first
  weather.
- After a picture without game text the next one's buffer is chosen at once (`draw_now`,
  `buffer_age`): left to the drawing, one text in a hundred waited 5 ms for
  a new buffer while anything moved.
- The balloons are the web's code, unchanged (`src/weather/balloons`), on a
  page just big enough for them (`core/page.ts`: elements, CSS, animations)
  in the weather's thread. Each part of one is a picture painted once, on a
  thread of its own, and laid by the graphics card (`core/page-paint.ts`);
  a balloon that is far away is one still picture (`core/balloons.ts`).
- The start page, its pages, the bar and the popups are sheets: pictures the
  paint thread makes and the window lays over the rest. Text never waits for
  one. Their numbers are the web's CSS, the sky is the web's own code.

## 2b. The start page

- The app opens on it and connects to nothing before Enter MUME (`--enter`
  goes straight in, for checks). Exit in the bar comes back to it.
- One account at a time: log out, then log in with the other; the password
  is typed each time. Logging out says first what only this app has.
- Profile: the list with its actions (new, rename, copy, delete, import and
  export by a path) and the web's editor with Lite, Editor and Help; over the
  start page in the window, in the game a window of its own (the bar's
  Profile, `#profile edit`). Text that is not saved is kept and offered again
  after a crash. How it is built: `notes/editor.md`.
- Scripts are turned on and off, set, written, imported and exported, with
  the web's completion, help and manual (`notes/editor.md`).
- Behind all its pages is the web's sky with its weather, sun, moon and
  stars, moving (`core/sky-start.ts`). `check-sky.txt` in the data folder
  holds a sky for a check, as the web's address does (`?skyWeather=snow&skyHour=22`).
- Characters, while logged in: the account's characters and each one's page,
  as the web's (ADR 0180), with its notes and Remove. The words and numbers
  are the web's `src/characters/view.ts`. Portrait opens the look picker
  over the page, with the record's race and sex; only the character being
  played is told to the directory. Runs, and what is said of runs, come with
  History (`CharactersHost.history`).

## 2c. The bar

- In the right end of the input row while in the game: clock, Profile,
  Scripts, Settings, Panes, Fullscreen, Exit, as the web's. Exit hangs up and
  goes to the start page; a lost connection stays in the game view.
- Panes also keeps up to three layouts of the player's own: save, rename,
  replace and delete, each asked for in a dialog.
- Settings shows only what the app does. They are the app's own item in the
  account, not the web client's (section 6). A map file of the player's own is chosen in the
  desktop's dialog (`zenity` or `kdialog`) and stays on this machine.

## 3. Play

- Game text: the web's fonts and cells (Hack is in the program, the others are
  read from its files; a character a font lacks is Hack's), padding round the
  client if wanted, colours as the web, split scrollback, selection copied when the
  button comes up (for the middle button too), middle click pastes. A drag held
  at the edge scrolls. A link opens in the desktop's browser on a click, http
  and https only, and shows its address first.
- Input: one line, kept and selected after a send; history; macros; hidden
  for passwords, which go to the game only. If chosen: the rest of an earlier
  line greyed after the text (End or → takes it, Tab its next word), and a
  caret that blinks.
- No macro runs at a password prompt, and nothing but typing answers it (a
  rule on the game's text may). In a pane's text field, keys that write go to the field.
- A paste of several lines becomes one line, joined with spaces.
- A dead key (´ ¨ ^) can be bound; it leaves no accent for the next letter.
- What the disk does not take is told at once, marked in the bar, kept in
  memory and tried again every few seconds. One start at a time has the data
  folder. `log.txt` there has the app's errors, small and without anything quoted.
- The script that runs has its name in `running` in the data folder, written
  before its call goes on and taken away after: a start that finds one there
  turns that script off (the web's hang guard, ADR 0051).
- Commands and rules as the web. Typed settings (`#alias`, `#action`, …) are
  saved to the profile. The app's History has Spotlights and Diary too. The app's own commands: `#login`, `#logout`, `#sync`,
  `#runs`, `#profile`, `#panes`.
- Runs are recorded as on the web. `#runs` puts the one being played first;
  unsaved ones go after 14 days.
- Ctrl+Shift+F searches the text above, from the newest up, in the input
  line's place. Ctrl+F opens and closes the search on the map, unless a macro
  has it; the library's `mapsearch` is not in this app (`core/library.ts`). Ctrl+G brings a map
  that was dragged away back to the character, on the same terms. Enter goes to an older match, Shift+Enter to a newer, Esc ends it.
- MUME's texts to edit open in a plain window. Alt+J justifies to 79 columns,
  Alt+Q quotes, Alt+P writes plain signs; the rest of a row past 79 is shaded,
  and the bytes are counted against MUME's limit.
- What was sent and is not acknowledged for 20 s ends the connection as lost
  (`net.rs` `watch`; the core pings every 10 s); nothing reconnects by itself.
- Connecting gives up after 15 s. A link that did not live through a sleep is
  closed within seconds of waking; nothing reconnects by itself.
- The dot's link time is the web's request to mume.org, without a cookie or a
  name, and only while connected there: never in a check.
- When the compositor goes, or the desktop logs out, the app saves and ends
  in order (`platforms/linux/tools/ending.sh`).
- Closing the main window while connected asks with Exit's popup, stars and
  all; a second close ends the app, and so can the player when the core does not
  answer within a second (`App::close`).
- What is played of an evening the player has saved is saved with it however the
  game ends, after a crash at the next start (`core/runs.ts`).
- Spells, kills and what scripts report (`ui.message`) are in the game text only
  with Settings, Event lines; errors and warnings always.
- Weather effects as the web's, with its settings and defaults: under the
  text, under the panes that are Glass or Clear, and over all when the
  character is stunned or dying. `#weather rain night` tries one out,
  `#weather` alone gives the game's back, `#weather off` stops it.
- Balloons (off until turned on, as in the web client): the character's
  people come by in one with each kill, level, death and achievement. The
  ratings are Statistics'. `#weather balloon [as elf] [superb]` sends one up,
  `#weather balloon race` tells whose it would be.

## 4. Panes

- Character, Group, Timers, Comm with its reply line, the map and the script
  panes: docked, floating or in an ordinary window with an app id of its own
  (`mumecockpit-<pane>`).
- The Gear among the buttons of Map, Group, Character, Comm and Timers opens
  the pane's own settings beside it, as the web's; in a pane's own window it
  is left of ↙ and the settings open there.
- A dragged pane lands as on the web (ADR 0179, `core/docking.ts`): in a stack,
  beside a pane as a split, or in a column of its own; Shift floats it. Every
  boundary between them moves.
- Closing hides. Turned on again a pane comes back in the same form; only
  the player changes the form (↗ and ↙, or `#panes <name> window|client`).
  Back in the client it returns to its last place.
- Keys typed in a pane's window go to the input line, except in a text field
  the player clicked. Those windows open again at the next start.

## 5. Files

In `~/.config/mumecockpit` (`--dir` for another; a check, `--tcp` or `--play` for one, does not start without another):

| | |
|---|---|
| `profiles/*.tin` | profiles, when no account is used |
| `data.sqlite` | everything else the core stores. A file that does not read stops the app; it is never taken for empty. It is looked through after a run that did not end in order |
| `open` | there while the app runs: one found at a start is such a run's |
| `settings.json` | the chosen profile, the panes' own windows and Event lines: this machine's, never synced |
| `backup/<date>-<account>/` | the account before that day's first change. Never deleted by the app |

The account's keys and session are in the system keyring; the password is
never stored.

## 6. Account

Off without `--cloud <address>`. The web client's login, encryption and sync
engine, unchanged. No Turnstile: after two refused logins the app waits 15
minutes. New accounts, recovery and community are the web site's.

| | Read | Written to the owner's account |
|---|---|---|
| Profiles, Comm, timers, script data | yes | yes |
| Runs | yes, by themselves, never in a game (`core/downloads.ts`) | the saved ones |
| The characters' record (ADR 0180) | yes | yes (the owner, 2026-12-22) |
| The app's settings and layout | yes | yes, as an item of type `native` |
| The web's settings | once, into an account without the app's | never |
| Scripts' own code | yes | yes (the owner, 2026-12-23); one changed in two places is kept as both. Where `script` may not be written it stays in the app, which says so |
| Looks and own images | yes, joined name by name, the newest choice first | where `looks` and `lookImage` may be written: when chosen in the app, after the day's backup; else the choice stays in the app, which says so and counts it at log out |
| The shared directory of looks | others' are asked for (the group's players and their shared images), whatever the switch says | with `looks` only: the played character's name, race, sex and look, unless `character.shareLook` is off, which removes it; the token of an own image with `lookImage`. A guest's rows go by the guest's key before a login, never with the cookie |

- The heartbeat (the web's ADR 0147, `core/beat.ts`): a random number of this
  folder's, the core's version, `desktop`, `other`, and start page or game (the
  site knows the app and its version by its `User-Agent`, the web's ADR 0216),
  every five minutes and when that changes. Without a cookie, only with the
  service's flag `stats`, not from a check (`may_beat`), and not from a start
  page nobody sees.
- What may be written is a list in Rust (`REAL` in `app/src/cloud.rs`) that
  stops anything else at the door. A new kind is tried against a local
  service first and added only on the owner's word.
- No copy of the account, no write.
- The web client does not know the type `native` and leaves it alone. It must
  not learn to store it: an older tab beside a newer one shares its database
  and would delete the item.
- An account logged out from elsewhere is told of in the game; the app starts
  again at the start page. What the account did not get is kept, locked, until
  its login; the Log in page can remove it, after a question.
- The app deletes no run in the account that it did not upload itself.
- Nothing is replaced under a game being played; closing the app sends the
  last changes (3 s at most).

## 6b. New versions

`app/src/update.rs`, `core/update.ts`, `tools/release.mjs`; what the system does is four rows of
`app/src/system.rs` (`myself`, `update_to`, `update_put`, `update_back`).

- Only an app that is a package of ours asks (`update_to`): one built here never does, and shows
  nothing of all this. Whose signature is good is `KEYS` in `update.rs`; the secret half is the secret `RELEASE_KEY` at GitHub and a file of the owner's (`~/.config/mumecockpit-release-key/`), never read but to sign. A check asks nobody but a server on this machine
  (`--update <list> --update-key <hex>`; `node tools/release.mjs serve` is one).
- The list: `latest.json` of the release `native-latest`, `{ signed, signature }`. `signed` is text:
  a page's address, and for each system (`linux-x86_64`, `windows-x86_64`, `macos-aarch64`) a version, the
  file's address, size and SHA-256. The signature (Ed25519) is over that text, so it stands for the files and
  for which version they are. A system left out of a release keeps its row.
- A package goes to the real account service without being told (`--cloud none`: not at all); one built here needs `--cloud`.
- Asked 3 s after the start and every 4 hours; `updates` in `settings.json` (Settings, Look for updates) turns it off. Only a higher version is news.
- News: a line on the start page with **Update**, and `Update` in the bar. Pressed in the game it waits: it is fetched after Exit,
  and a fetch under way is stopped by Enter MUME. The app starts again only from the start page
  itself, and not with unsaved text in an editor. Where the app may not write, the press opens the list's page.
- The file is written beside the app, compared with the list's size and sum, and put in place;
  the version before stays beside it. `update.json` in the data folder follows the new one: `placed`, `tried` at its
  first start, gone when its start page is painted. It is taken back when it does not get there: at once, by the version before, which
  starts it and waits (60 s at most), or by its own next start. A close in order before the start page is no failure.
- `data.sqlite` is copied before a new version's first start and put back with the version before.
- A version taken back is told of once and never offered again; the next one is.

## 7. Checks

| | |
|---|---|
| `cargo test --release` in `app/` | the window's pure parts, and what may be written where |
| `npx tsc -p native/core` | the core's types |
| `npx vitest run --config native/vitest.config.ts` | the settings item beside the web's own engine; the app's IndexedDB |
| `tools/scenes.mjs` | the scenes of `reference/` beside their pictures, on every system |
| `../.github/workflows/native.yml` | builds and tests on Linux, Windows and macOS, and the scenes where the app draws, at each push of `main` and `native/**` |
| `platforms/linux/tools/play.sh` | the whole app against a stand-in for MUME, on a hidden workspace |
| `platforms/linux/tools/evening.sh` | hours of play sped up: memory, pace, what is stored |
| `platforms/linux/tools/pace.sh` | unofficial latency with a moving map and fed panes, hidden |
| `platforms/linux/tools/own-windows.sh` | the panes' own windows, and bound dead keys, with real keys in a nested compositor |
| `platforms/linux/tools/hang.sh` | a script that hangs, and the app killed: at the next start that script is off, and only then. In a compositor of its own |
| `platforms/linux/tools/damaged.sh`, `platforms/linux/tools/dead-link.sh` | a data file damaged further in; a link whose packets are dropped, in a network of its own |
| `platforms/linux/tools/two-starts.sh`, `platforms/linux/tools/mouse.sh`, `platforms/linux/tools/ending.sh`, `platforms/linux/tools/login-restart.sh`, `platforms/linux/tools/two-accounts.sh`, `platforms/linux/tools/dock-click.sh` | one folder, one app; clicks and drags; the ends that nobody asked for; the starts at a log in and out; two accounts in one folder; a double click that takes a pane home. In a compositor of their own |
| `platforms/linux/tools/update.mjs` | a new version put in place, and every way it can fail, with two builds and a server of its own |
| `platforms/linux/tools/x11.sh`, `desktop.sh` | run a command on an X11 of its own; in GNOME's or KDE's window manager without a screen |
| `platforms/linux/tools/desktop-vm.py` | whole GNOME and KDE desktops in a virtual machine, by hand |
| `platforms/linux/tools/x11-keys.sh`, `keyring.sh` | real keys, clipboards and windows on X11; the keyring without `secret-tool`, on a bus of its own |
| `../.github/workflows/native-linux.yml` | the package: built on an old system, updated by itself, and the scenes on Debian, Ubuntu, Fedora and Arch (X11, Mutter, KWin) |
| `tools/cloud-account.sh` | what the app wrote, read by the web's code (local service only) |
| `../notes/research/latency/series-native-p1.sh` | latency, with powwow in the same series (`WALK=1`: moving map, fed panes); mains, performance, nobody at the machine |

Limits: P1a's, 2.5 ms in median and 3.5 in p90, measured again before a
release and after a change in how text reaches the screen.

## 8. Known gaps

- With any script on, what scripts can read of the game is copied into Lua
  after the message's text has gone to the window, not before
  (`core/lua-later.ts`): at the latest when a script runs, or after 200 ms.
  The copying itself is as it was; the branch `gmcp-lazy` (ADR 0211) makes
  less of it, in the web client too.
- Through MMapper with a moving map, p90 is over the limit for every client
  (`progress.md`); the median meets it. Compositor to screen is not measured.
- Long sessions are watched only sped up, against a stand-in.
- The core's tests are the web client's; the app's own panes have none but
  the pictures of `platforms/linux/tools/play.sh`.
- 0.1.0 is published (2026-12-23), without paid signatures: Windows and macOS warn at the first start. No app has yet updated itself from the
  real list. The plan is `notes/platforms.md`.
- On GNOME (Wayland) a new window gets the title bar's height, 35 pixels, less than it asked for.
