# What the web client has and the app has not

2026-12-22, at `137c585d`. Made by reading the two side by side, with a few
runs against `tools/fake-login.mjs`. Paths without a folder are in `native/`;
`src/...` is the web client's.

- **Worth** for a daily player: high, middle, low.
- **Size**: small (an hour or so), middle, large.
- **Sure**: *run* = seen in the app; *read* = both codes read to the end of the
  matter; *part* = one step is assumed, and named.

In work already, so not listed: the Timers pane, the panes' gears and Settings
and layouts, the profile and script editors, the usage heartbeat, choosing and
sharing looks, History and playing runs. Known and later: weather, balloons,
motion, Statistics, Spotlights, Community, export, import. (**Done** since, as
the weather,
the Characters page: History with its runs, Statistics, the script editor, and
export and import of profiles and scripts.)

Rows marked **Done** were fixed in the night to 2026-12-23, and are left as they
were written. Of the backups (10) only the rights are done: 700 and 600.
Checks with real keys and a real mouse: `platforms/linux/tools/own-windows.sh`,
`platforms/linux/tools/two-starts.sh`, `platforms/linux/tools/mouse.sh`, `platforms/linux/tools/ending.sh`,
`platforms/linux/tools/login-restart.sh`.

Where the app does otherwise than the web: the search in the text is
Ctrl+Shift+F (Ctrl+F too when no macro has it; the library's mapsearch has),
the locked copy's buttons are on the Log in page, plain signs in MUME's editor
are Alt+P, and a sleep that broke the link is noticed.

## First

| # | What | Worth | Size | Sure |
|---|---|---|---|---|
| 1 | **Done.** A macro on a letter or a function key runs at MUME's password prompt, and its command is sent as the password | high | small | run |
| 2 | **Done.** A second start of the app shares the data folder with the first, and each writes over the other | high | small | run |
| 3 | **Done.** Up and Down in the input line lose the line that was being written | high | small | run |
| 4 | **Done.** A paste of several lines keeps the first and drops the rest, silently | high | small | read |
| 5 | **Done.** A write that fails (full disk) is told to nobody | high | small | read |
| 6 | **Done.** A macro runs while a pane's text field or the reply line has the keys | high | small | read |
| 7 | **Done.** `#exit` closes the app at once, with the character in the game | high | small | run |
| 8 | **Done.** A character's progress in the app never reaches the account's Characters page | high | middle | read |
| 9 | **Done.** Links in the game text cannot be opened | middle | middle | read |
| 10 | The account lies in plain text in `backup/`, a copy a day, also after log out | middle | small | read |
| 11 | **Done.** AltGr with a bound key runs the macro: `@` cannot be written with `2` bound | middle | small | part |
| 12 | **Done.** `#help` is not there | middle | small | run |

## Data, account, privacy

| What | The web | The app | Worth | Size | Sure |
|---|---|---|---|---|---|
| **Done.** Two instances | Web Locks over tabs: one records a character, one sweeps (`src/capture/recorder.ts`, `src/runs/library.ts` `sweepLocked`); a second tab says it does not record | The locks are a `Set` in the process (`core/main.ts` `held`). Both write whole records from a memory of their own (`core/idb.ts`) into one `data.sqlite`, so the last one wins: settings, timers, script data, profiles. Tried with two on one folder: the second one's sweep took the first one's newly begun run for an orphan and deleted it from the file; it came back only because the first wrote it again. `settings.json` is the last writer's too. A lock on a file in the folder at start is enough: say so and leave, or show the first window | high | small | run |
| **Done.** A failed write | "not saved" lines and the bar's capture state | `app/src/store.rs`: `eprintln!("store: not saved")` and no more. Memory goes on as if it were saved; all of it is gone at the next start. Started from a menu nobody sees stderr. (A read that fails stops the app, on purpose) | high | small | read |
| **Done.** Character record (ADR 0180) | `CharacterCollector` and the `character` kind: what the login poll says of the character, with a timeline | Not started in `core/main.ts`, not in `KINDS` (`core/cloud.ts`), not in `REAL` (`app/src/cloud.rs`). Evenings in the app are holes on the Characters page. **Writing it needs the owner's word** | high | middle | read |
| **Done.** Characters page (stage 84) | A row in the start menu, `src/chrome/frames/characters.tsx` | No row (`core/ui/start.ts` `rows`). In no plan | middle | large | read |
| `backup/<date>-<name>/` | Nothing in the clear; log out drops the account's copy (`dropSpace`) | `core/backup.ts` writes profiles and every item, Comm's private tells among them, readable, each day something is written; never deleted, not at log out either; files get the common rights (644 in a trial folder). Keep the last few, mode 700, and tell or ask at log out | middle | small | read |
| **Done.** A session ended elsewhere | Waits for the start page | `core/cloud.ts` `onPlaying` runs `sessionLostLater` as soon as the link is down, so the app restarts and the last text is gone, also when the player only meant to reconnect. Rare | low | small | read |
| **Done.** The locked copy | A notice on the start page: whose, what is in it, Remove (`lockedNotice`, `removeLocked`) | None is called. After a forced log out with unsent things the app is just logged out; the things come back only if that account logs in again, and nothing says so | middle | small | read |
| **Done.** Account page | Change password, new recovery code, sessions with "log out the others", delete, preferences (`src/chrome/frames/account/`) | Sync and log out (`core/ui/pages.ts`). The web site does the rest: a row that says so and opens it is enough. The delete and the recovery code are best left there | low | small | read |
| **Done.** Script panes in a recorded run | `RecordingPaneSurface` puts their content in the run (`src/app/app.ts`) | `PaneSurface` goes to the cockpit direct, and nothing emits `view.pane`: a run from the app plays without them | middle | small | read |
| "Not recorded" | Four reasons said in the text (`CAPTURE_WARNINGS`) | Only a failure (`core/main.ts` `onStatus`). Matters once two instances are handled | low | small | read |
| **Done.** New player's scripts | `mapsearch` is on for a fresh device (ADR 0078, `enableForNewUser`) | Never called. Not seen by the owner, whose scripts come with the account | low | small | read |
| **Done.** About | Credits, licence, privacy; links to `THIRD_PARTY_NOTICES.md` | Fonts and quotes only (`core/ui/pages.ts` `AboutPage`). The makers of tilesets, tokens and map, MMapper and the GPL are not named. Needed before anyone else gets the app | middle | small | read |

## The input line

| What | The web | The app | Worth | Size | Sure |
|---|---|---|---|---|---|
| **Done.** Macros and passwords | None in password mode (`src/ui/input-pane.ts` `runMacro`) | `app/src/main.rs` `on_press` asks `macros` before anything and never `input.masked`. Tried: `#macro {j}` at the prompt sent `macro fired` as the pass phrase | high | small | run |
| **Done.** Macros and fields | Another text field keeps its keys (`isOtherInteractive`) | The macros are asked before `panes.focus`: with letters or digits bound they cannot be written in Comm's reply, its search or a script's field, and each press sends its command. Let bare and Shift keys that write something go to the field | high | small | read |
| **Done.** The draft | Up keeps it, Down past the newest gives it back | `app/src/input.rs` `older` overwrites it, `newer` clears. Tried: `draft`, Up, Down, `X`, Enter sent `X` | high | small | run |
| **Done.** Paste of lines | Joined with spaces (`normalizePaste`) | `lines().next()` for Ctrl+V, the middle button, fields and menus (`app/src/main.rs`). A long tell copied over two rows is cut without a word | high | small | read |
| **Done.** AltGr | Never a macro | `app/src/keys.rs` has no AltGr and `on_press` does not ask. Assumed: that winit reports no modifier for it on Wayland | middle | small | part |
| **Done.** Autosuggest | From the history, taken with Tab, Right or End (`input.autosuggest`) | None; left out by a note in `core/ui/settings-popup.ts` | middle | middle | read |
| Escape | Also opens the Exit popup when nothing is scrolled | Only down to the newest text. Decide with the owner; a quirk if they hit Escape often in a fight | low | small | read |
| **Done.** Shift+Up, Shift+Down | Select to the start or the end | Go through the history | low | small | read |
| **Done.** Words | Alt+B, F, D and Backspace stop at signs; Ctrl+W at spaces | All at spaces (`Input::word`) | low | small | read |
| Input methods | Composing works (IME) | No `Ime` events and `set_ime_allowed` is not called. Swedish dead keys do not need it; Chinese or Korean does | low | middle | read |

## Game text

| What | The web | The app | Worth | Size | Sure |
|---|---|---|---|---|---|
| **Done.** Links | MUME's `<link>` tags open in the browser; a drag over one still copies (ADR 0187) | `core/main.ts` `show` sends runs only, no `tags`; nothing in `app/src` opens an address. Only http and https | middle | middle | read |
| **Done.** Selection and the middle button | The browser puts a selection in PRIMARY too | `copy` stores CLIPBOARD alone, while the middle button pastes PRIMARY (`app/src/main.rs`): mark a name and press the middle button, and something else is pasted. `store_primary` as well | middle | small | read |
| **Done.** Drag past the edge | The text scrolls along | `TextPane::drag` stops at what is shown: more than a page cannot be copied in one go | middle | small | read |
| **Done.** Find in the scrollback | The browser's Ctrl+F, for the rows it has | None. New rather than parity, but the daily player loses it | middle | middle | read |
| **Done.** Font | Fifteen or so (`appearance.font`) | Hack only (`app/src/gfx.rs`), and the setting is not shown | middle | middle | read |
| **Done but for blinking text.** Padding, blinking caret, blinking text | Followed (blink is off as standard) | Not followed; `core/ui/settings-popup.ts` leaves the first two out openly | low | small | read |

## Commands

`client()` in `core/main.ts` against `runClient` in `src/app/app.ts`.

| What | The web | The app | Worth | Size | Sure |
|---|---|---|---|---|---|
| **Done.** `#exit` | Opens the Exit popup, with the stars for the run | `['quit']` leaves the loop without the question that closing the window asks (`CoreEvent::Quit`), and without the stars. Tried: the app was gone in the game. Open the popup the bar already has | high | small | run |
| **Done.** `#help`, `#help <word>` | The manual in the game text (`src/app/help-command.ts`, no page needed) | "not in this client yet"; the colours for it are already in `core/main.ts` `CLS_STYLE` | middle | small | run |
| **Done.** `#settings`, `#scripts`, `#fullscreen` | Open what the bar opens | "not in this client yet", though the bar has all three | middle | small | read |
| `#profile`, `#panes` without a name | Open their window or popup | List in the text. As good: leave | low | small | read |
| `#runlog` | Saves the run's log as a file | Missing. Could write to the folder | low | small | read |
| `#replay` | Plays a log file | Missing; goes with playing runs | low | middle | read |
| **`#weather` done.** `#perf`, `#menu`, `#weather` | Browser's measuring; a hint; the weather's trial | **Quirk, leave out** the first two; the third comes with the weather | low | small | read |

The Lua API needs nothing more: the app gives `ScriptHost` all that the web
gives it (panes, map, storage, GMCP), and the API has no sound or clipboard.

## Panes and map

| What | The web | The app | Worth | Size | Sure |
|---|---|---|---|---|---|
| **Done.** Docks with columns and splits (ADR 0179) | Drop a pane beside a dock for a new column, or beside a pane to split; Shift changes the target | `core/cockpit.ts` `dropped`: into a stack, to a free edge, or floating. A layout with columns from the web shows, but cannot be made here | middle | middle | read |
| **Done.** Own map file | Settings, Mapper: import a `.mm2`, back to the bundled one (`src/map/store.ts`) | `core/views/map.ts` always loads `app:map/arda.mm2` | middle | middle | read |
| **Done.** Map's tokens | Off, on, with the HP arc; hover text in three sizes | Followed by the shared token code (`src/map/tokens-feed.ts`) but no control; the hover size is not followed | middle | small | read |
| **Done.** Link time | An HTTPS round trip to mume.org (ADR 0030) | No `linkFetch` in `core/main.ts`, so the dot's tooltip has the fallback, GMCP's ping, which waits for the game's pulse: up to 250 ms too much. The player thinks the link is bad | middle | small | read |
| **Done.** Clicks on the character card | Held back while MUME reads something of its own (`canCommand`) | Only asks for `playing` (`core/views/character.ts`): a click in a password prompt or during the hidden `info` goes to that reader | middle | small | read |
| Ctrl+F over Comm | Opens its search | Nothing; the button does | low | small | read |
| **Done.** Sideways wheel in script panes | `onWheel(dx, dy)` | `dx` is always 0 (`app/src/main.rs` `on_wheel`) | low | small | read |

## MUME's own editor (ADR 0208)

The app has a plain window (`core/remote.ts`, `app/src/editor.rs`). Limits,
characters MUME refuses, undo, and a text kept after a lost link: all there.

| What | The web | The app | Worth | Size | Sure |
|---|---|---|---|---|---|
| **Done.** Justify and quote | Alt+J sets a paragraph to 79 columns, Alt+Q quotes a mail | Missing | middle | small | read |
| **Done.** Column 79 and bytes left | Shaded; a meter | Rows wrap at the window; the limit shows only when Send is refused | middle | small | read |
| **Done.** Typographic signs | Offers to put plain ones in their place | Says which sign, once a try | low | small | read |
| Colours in a text to read | ANSI colours | Text as it comes, without colours | low | small | part (whether MUME sends any) |

## Around the game

| What | The web | The app | Worth | Size | Sure |
|---|---|---|---|---|---|
| A new version | A notice (ADR 0025) | None; matters when others get the app | low | small | read |
| **Done.** Connecting to nothing | The browser gives up | `app/src/net.rs`: no limit of its own, so the system's (minutes). `#reconnect` works meanwhile | low | small | read |
| **Done.** Sleep, lost net | Desktop: the ping says "lagging", nobody closes | The same code. Equal, but the app could do better: `checkAlive` in `src/net/session.ts` is ready to be called after a sleep | middle | small | read |
| **Done.** Errors | The browser's console | stderr, lost when started from a menu. A log file in the folder would help every report | middle | small | read |

## Looked for and fine

Password in the history or the echo; `change width` and window size at login;
the hidden `info` poll; MSSP; GMCP's cache for scripts; room notes; clock and
its time zone; ICU (names sort as on the web); a dead key after a macro; undo
of a remote edit; a move to a screen of another scale (winit sends a resize
after it); light backgrounds; copying in Comm; closing the window in the game.
The web has no sounds, notifications, unread marks in the title or menus of its
own on the right button, so none is missing.

## Not gone through

- Nothing was tried against a real or a local account service, on two screens,
  after sleep, or beside the running web client.
- The clipboard was left alone (it is the owner's), so the paste and PRIMARY
  rows are from the code.
- `docs/stages/`: the feedback parts were skimmed, not read; of the 211 ADRs the
  titles, and the text of those named here.
- `cockpit-inventory.md`: headings only.
- Not compared picture by picture: the Group, Character and Comm panes and the
  docks' looks. The second round (`plan-night.md`) should do that in the app.
- Accessibility: a screen reader finds nothing in the app, as everything is
  drawn. Not studied further.
