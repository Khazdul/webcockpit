# Stage 98: loaded clients, and the last ideas tried

Status: Done (2026-12-08, closed by stage 99's owner decisions and
feedback; owner testing from 2026-12-07). Follows stage 97
(`97-smooth-balloons-and-a-quiet-page.md`). Its method, tools, reviews
(r8, r9), bench and **decision rules** apply unchanged, except where the
owner's answers below say otherwise.

A long unattended session, like stage 97's night. It must end with
something the owner can try on 5173: what was built, merged on `main`,
with a test guide. No questions during the run; decide by the rules.

## Goal

1. **Loaded clients (the owner, 2026-12-07).** Today tt++ and Mudlet run
   bare, while MUME Cockpit is a fully configured client: built-in
   triggers, aliases, highlights, the panes' parsers, GMCP handling and a
   log of everything. Measure what tt++ and Mudlet read with a
   comparable load. Not an exact mirror of MUME Cockpit, but about the
   same amount and kinds of work per line.
   - **First, count** what MUME Cockpit does per incoming line and per
     command (built-in triggers and their patterns, aliases, highlights/
     substitutions, GMCP packages handled, what is logged and how). Write
     the inventory (counts by kind, with `file:line`) in the trial log.
   - **Three loaded clients**, each through MMapper like today's rows:
     - **tt++, synthetic profile** in kitty: about the same number of
       actions (regex triggers), aliases, substitutions/highlights,
       GMCP/`#event` handlers, and `#log` on. Patterns realistic for MUME
       (prompts, vitals, combat lines, comm channels), not trivial ones that
       never match. Kept in `notes/research/latency/loaded/tt/`.
     - **Mudlet, synthetic profile** (Mudlet 5.1.2, its own Xwayland as
       README §5–6): the same counts as Lua/regex triggers, aliases, GMCP
       event handlers, logging on. Kept in `notes/research/latency/loaded/mudlet/`.
     - **The owner's real Cockpit** (`/home/ole/MUME`: tt++ + Lua + tmux),
       as its own row: started the way its README says, pointed at the
       bench through MMapper. **Read-only:** never modify anything under
       `/home/ole/MUME`; if it needs a different host/port, use an
       override outside it (environment, a wrapper, a copied config in the
       scratch/cache). Note that it is a different pipeline (tmux).
   - **Measure** on `performance` (and `balanced` if time allows): the
     loaded clients beside today's bare ones and Firefox instant paint,
     unprompted and typed, two runs a state, ABBA, the method's rules.
   - **In the chart** if it makes a difference: a loaded row joins the
     main chart when it differs from its bare row by at least 1 ms and more
     than either's run spread (r9's rule), in median or slow tenth.
     Otherwise one line in the report: "with a comparable load tt++ and
     Mudlet read the same".
2. **Build the two quiet-page fixes (the owner: build on `main`).** M40:
   under instant paint a pulsing spell timer and group-mates' bars sliding
   in a fight burn about 45 W each. Step them by a timer, **only in 'asap'**
   (the ADR 0196 machinery; default Firefox and Chromium unchanged):
   - the pulse at 20 Hz (r8 F5: steps up to 0.086 opacity; 30 Hz if a
     frame-by-frame look shows steps);
   - the group bars at 20 Hz.
   Measured in a final series on two builds that differ only by the
   change, reviewed, ADR, unit and e2e tests. The owner checks by eye on
   5173 afterwards and may ask for a rollback. Also check, before building,
   any other transition that runs often in play under 'asap' (stage 97's
   inventory lists them).
3. **The balloons' timer, made even** (lead 1's trials, never measured):
   on `balanced` the ADR 0196 timer read 12–18 % uneven pictures against
   under 1 % for the compositor flight (M38). Try `bal-parts` (the flight
   left on the compositor, only the rig's parts stepped), `bal-step:MS`
   (the timer at the measured paint rate), `bal-snap` (steps snapped to
   whole frames), on `trial/97`. Build the one that is as even as the
   compositor flight and keeps most of the saving.
   - **The recorder must be fixed first:** stage 97's moving capture
     regions piled up Hyprland screencopy sessions (one per region, never
     freed) and degraded the compositor. Capture a fixed region (or a
     coarse grid of fixed regions), one recorder process per block.
     Check Hyprland's idle CPU before and after every block
     (`/proc/<pid>/stat`, 10 s; normal about 1 %). If it climbs, stop:
     the cure is stage 97's (a headless output, eDP-1 disabled and
     re-enabled with its rule from `hyprmoncfg-monitors.lua`, the headless
     output removed).
   - Also make the 'asap' test more reliable (M38: it missed in 1 of 5
     `balanced` runs and in 3 of 4 in the first try; the saving is then
     lost for the session).
   - No battery runs. The owner's ten-second check on battery stays in the
     test guide.
4. **Other ideas, if time is left**, in this order:
   - instant paint's slow tenth at night (10.4 against 7.3 with the
     weather off, M41): where the late tenth comes from;
   - stage 97's lead 4: the balloons' watts in default Firefox
     (invisible only);
   - default Firefox: a pulsing timer holds the text at 29–31 ms (M40),
     like the balloons; whether stepping helps there too;
   - open leads in `notes/research/latency/webcockpit-ideas.md` that are
     still open (lead 23, the typed command in default Firefox).
5. **The report and About** regenerated from the new data
   (`build-latency-page.mjs`; its claims check and r9's rule): the loaded
   rows if they qualify, the quiet page's watts if the fixes are built.
   A method reviewer reads the claims before it is final. **Nothing
   published.**

## Decided by the owner (2026-12-07), not to be reopened

- tt++ loaded: **both** a synthetic profile in kitty and the owner's real
  Cockpit (tt++ + tmux) as its own row; Cockpit read-only.
- The quiet-page fixes: **built on `main`** if measurement and review
  hold, in 'asap' only; the owner checks by eye and may roll back.
- **Unattended, the same rules as stage 97.** No battery runs.
- Everything stages 96 and 97 list.

## Method

As stage 97. Final series on two builds that differ only by the change.
An independent method reviewer (r10, r11, …) before anything is called an
improvement or goes into the report. Agents measure one at a time; light
reading may run beside a series, builds and tests may not. Never port
5173; the e2e config defaults to 5173, so always set `WC_E2E_PORT`.
Nothing pushed. Wait loops wait on a PID. Profile restored to `balanced`
(trap). Every headed block notes `BAT*/status`, `LockedHint`, the profile,
and Hyprland's idle CPU.

## Tasks

- [x] MUME Cockpit's load counted (inventory)
- [x] tt++ synthetic profile, Mudlet synthetic profile, Cockpit's start against the bench
- [x] Loaded-client series; verdict per row (r10: M42)
- [x] Quiet-page fixes: trial, final series, review, built (ADR, tests), merged (M43b, r11, 9ac7d15c)
- [x] Balloons: recorder fixed, trials measured (M44: none holds, nothing built), the 'asap' test reliable on `main` (M45: 16 of 16)
- [x] Further ideas: the night's tail (analysis), lead 4 (M47: nothing holds), stepping everywhere (M46: a proposal), lead 23 (a proposal)
- [x] Report and About regenerated (`feat/98-report`; screenshots `img/98-report-top.png`, `img/98-report-phone.png`, `img/98-about.png`)
- [x] Report and About reviewed (r12: PASS with notes; fixed, merged 1746aedd)
- [x] Full e2e, test guide, session log: 2414 passed, 3 failed under load, all pass alone (quiet-page's Chromium case an artefact, spec made robust, da095065)

## Trial log

### Session plan, 2026-12-07 09:00 (unattended)

Machine at start: mains (`Full`), profile `balanced`, governor
`powersave` (no governor block), `LockedHint=no`, no Firefox running,
Hyprland idle 1.5 % of a core, the owner's 5173 untouched.

1. **Preparation, in parallel (no measurement running):**
   (a) MUME Cockpit's load counted (read-only), the synthetic tt++ and
   Mudlet profiles written from it, Cockpit's start against the bench
   through a wrapper outside `/home/ole/MUME`, each smoke-tested;
   (b) the quiet-page fixes built on `feat/98-quiet-page` (pulse and
   group fills stepped at 20 Hz in 'asap' only), with the other 'asap'
   transitions checked, unit tests; (c) the glass recorder remade with
   fixed capture regions on `trial/98`, and the 'asap' test's misses
   studied.
2. **Series, one at a time, the machine at rest:** M42 the loaded
   clients (`performance`, ABBA, two runs a state); M43 the quiet page
   on two builds that differ only by the change (`frame_rate` 0,
   default Firefox and Chromium as controls); M44 the balloons' timer
   trials with the fixed recorder (`balanced`), Hyprland's idle CPU
   checked around every block.
3. **Reviews** (r10: M42 and M43; r11: M44), read-only, beside the next
   series. Build and merge what passes (ADR, unit, e2e).
4. **Further ideas** in the stage's order as time allows.
5. **Report and About regenerated**, reviewed (r12); full e2e at 5
   workers alone; test guide; session log.

### M42 preparation: MUME Cockpit's load, the loaded profiles

**How it was counted.** Cockpit 0.15.0 (`/home/ole/MUME`, read only) was
started against the bench through MMapper from a copy (below), and 12 s
after the bench's welcome line its game session wrote all its lists
(`#write`, plus `#class {core|khazdul} {write}`; `cockpit-bench.sh`
`COCKPIT_DUMP`, files in `~/.cache/webcockpit-latency/s98/cockpit-lists.tin*`).
So the counts are what is live at login with the owner's own settings
(`startup.conf`: profile `khazdul`; scripts autobow, autostab,
coinlooter, keymanager on, mercenaries off; panes status, timers, group,
comm, ui on, dev off; no readability modules), not a reading of the
source. File references are where each kind is registered.

| kind | live at login | where (file:line) |
|---|---|---|
| actions (every line is tried against all) | **168** | 3 Lua relay `main.tin:35-40`; 10 deaths/wimpy `ttpp/core/mud_events.tin:13-22`; 2 time lines `clock.tin:16-17`; 1 `system.tin:190`; core class 140: affects 108 `lua/core/affects.lua:484` (data in `affects_data.lua`), spellcast 12 `spellcast.lua:112-128`, stored spells 10 `stored_spells.lua:512-524`, charm 4 `charm.lua:364-384`, blinds 2 `blinds.lua:224,230`, stat 2 `stat_reconcile.lua:70-71`, keymanager 2 `keymanager.lua:735,743`; profile 12 (`ttpp/profiles/khazdul.tin`) |
| not live at login | 13 + dynamic | autobow 7 `autobow.lua:73-79` and autostab 2 `autostab.lua:54-55` (armed on their command), mercenaries 4 (off); catch-alls armed for a block by `stat_reconcile.lua:70` and `keymanager.lua:735` |
| aliases (every command is tried against all) | **263** | 42 unclassed (`system.tin`, `gmcp.tin:32`, `readability.tin`, the `_register_*` aliases, `cp -<script>` `lua/brain/registry.lua:68`, `_cockpit_help` `:105`); core 20 (keymanager 14 `keymanager.lua:770-783`, herblores 2 `herblores.lua:292-293`, charm 1, autostab 1, autobow 1, coinlooter 1); profile 201 |
| highlights / substitutions / gags | **22 / 2 / 0** | all in the profile (one, `MIN`, matches the bench's mule line); the keymanager actions do `#line gag` |
| macros | 10 | profile 9, keymanager 1 |
| tickers | 1, 4 Hz | `clock.tin:18` (sits in the profile class): `#lua {state.world.clock.tick()}` four times a second |
| tt++ events | 11 | per received line `RECEIVED LINE` (`run_log.tin:45`); per GMCP message `IAC SB GMCP` (`gmcp.tin:26`); per command `SENT OUTPUT` (`run_log.tin:55`) and `RECEIVED INPUT` (`input_ipc.tin:23`); `IAC WILL GMCP` (`gmcp.tin:20`); 6 session events (`system.tin:177-243`, `gmcp.tin:16`) |
| GMCP | 5 modules, 16 handlers, 21 subscribers | `Core.Supports.Set` Char, Comm.Channel, Event, Core, Group (`gmcp.tin:24`); each message is one `#lua` line to the Lua process, `load()`ed (`lua/brain.lua:34`), JSON decoded by dkjson (`lua/brain/gmcp.lua:38`), its handler (e.g. `char_state.lua:24`), then `events.emit` to its subscribers; Char.Vitals has four (`status_state.lua:88` JSON-encodes and writes `status.state` with a rename, `run_state.lua:61`, `group_collector.lua:402`, `run_log.lua:143`) |
| logging | every line and command | `RECEIVED LINE`: `#format %U` + `#line log` of the line to `data/runs/<char>/<time>.log`; `SENT OUTPUT`: the same with `> cmd`, then `#lua {USER_INPUT:…}` (three subscribers: `stored_spells.lua:223`, `charm.lua:210`, `blinds.lua:168`); a JSONL event stream (`run_log.lua`); `debug.log` / `ui.log` from Lua |
| panes | 6 Python processes | prompt_toolkit apps in tmux panes that poll state files: status 50 ms (`bridge/panes/status_pane.py:36`), timers and group 100 ms, comm and ui 250 ms, input 250 ms (clock), each also a 250 ms frame poll (`pane_frame.py:646`) |

Per incoming line, then: 168 actions, 22 highlights, 2 substitutions, one
`RECEIVED LINE` handler that writes the line to the run log; Lua only when
an action matches. Per GMCP message: one line to Lua, a JSON decode, a
handler and its subscribers (for Char.Vitals a state file written). Per
command: 263 aliases, two events, a log line, one line to Lua. At rest:
the 4 Hz clock into Lua, six pollers, a ping to mume.org every few seconds
(`bridge/services/ping_monitor.sh`). On the bench's reply only `MIN`
fires; in play the affect, cast and death lines do.

**A different pipeline.** Key → kitty → tmux client → tmux server → the
input pane (Python) → `tmux send-keys` → the game pane → `pty_coalesce.py`
(batches tt++'s output, 1 ms debounce, `bridge/launcher/pty_coalesce.py`)
→ tt++ → MMapper; and back tt++ → coalescer → tmux → kitty. The owner's
desktop entry runs it in alacritty (`~/.local/share/applications/cockpit.desktop`);
the bench runs it in **kitty** so that the row differs from "tt++ in kitty"
by Cockpit's own pipeline only. What is timed is kitty's `wl_surface`
commits, as for tt++; kitty's damage is always the whole window, and the
panes repaint through the same window, so the first commit after a send
may be a pane's. `m42-numbers.mjs` reports the first commit and the next
one (an upper bound) for Cockpit.

**Starting Cockpit read-only** (`notes/research/latency/loaded/cockpit/cockpit-bench.sh`,
run by the bench as `WC_KITTY_CMD`). Cockpit writes into its own tree all
the time (`bridge/runtime`, `logs/`, `data/runs`, `chmod +x` at start) and
every path in it is `$HOME/MUME/…`. So the tree is copied (rsync, `.git`
left out, fresh each run) to `~/.cache/webcockpit-latency/s98/cockpit/home/MUME`
and Cockpit runs there with `HOME` pointing at that copy, its own tmux
server (`TMUX_TMPDIR`), started as `start.sh --no-menu` (README: start.sh;
the launcher menu skipped). Only the copy's `startup.conf` changes:
`connection_mode=custom`, `127.0.0.1`, the bench's MMapper port (4703).
On exit the wrapper kills its tmux server and every process that carries
its marker. Keys: kitty's remote control and `wtype` both reach the input
pane (the focus check sees kitty). `/home/ole/MUME` after all smoke runs:
nothing newer than the stamps (`find -newer`), `git status` clean. One
slip of mine: my first two `git -C /home/ole/MUME status` calls (09:02,
09:08) refreshed `.git/index`'s stat cache (a git side effect, no content
changed); every later check used `git --no-optional-locks`, and the runner does.

**The synthetic profiles** (`notes/research/latency/loaded/gen-profiles.mjs`
writes `tt/loaded.tin`, `mudlet/loaded.xml` and `counts.json` from one list,
so the counts are exact and equal): 168 triggers (12 match the bench's
reply: mobs "is standing here", the pack horses, the mule, the exits, the
room name, the board, the prompt; the rest are MUME lines: 50 combat, 10
deaths and flight, 12 channels, 60 affects up/down, 12 casting, 12
status/time), 263 aliases (spells, doors, targets, travel, channels,
gear, skills, herbs, shop, group signals; none takes the bench's `l`), 22
highlights (3 match the reply), 2 substitutions (one matches the exits), 10
key bindings, a 4 Hz ticker (a stats line every 5 s), a handler for each
of the 16 GMCP packages Cockpit handles (Char.Vitals does its four
subscribers' work and writes a state file), every received line and sent
command logged with a time stamp, opened-appended-closed per line as
Cockpit's `#line log` does. Logs in `~/.cache/webcockpit-latency/s98/`
(`tt-loaded*.log`, `mudlet-loaded*.log`, `*-state.json`).

- tt++: `#action`/`#alias`/`#highlight`/`#substitute`/`#macro`/`#ticker`;
  `RECEIVED LINE` and `SENT OUTPUT` with `#format %U` + `#line log`;
  `IAC WILL GMCP` answers and asks for Cockpit's five modules; 16 `IAC SB
  GMCP <package> IAC SE` events (tt++ 2.02's name for them). Read before the
  session opens (`WC_TT_CONFIG`), so the session copies the lists.
- Mudlet: Perl-regex triggers (the 22 highlights are colourizer triggers
  and the 2 substitutions script triggers, so 193 trigger items with the
  log's catch-all), aliases, keys, a 0.25 s timer, one script with 37
  `registerAnonymousEventHandler` calls (16 primary + 21 subscribers, as
  Cockpit), `sysDataSendRequest` logs commands. Copied into the fresh home's
  profile as `current/…xml` (`WC_MUDLET_XML`); the profile file has no
  `HostPackage`, so Mudlet's settings stay at their defaults as in the bare row.

**Bench changes** (`commit-bench.mjs`, all opt-in; the bare rows' code
path unchanged): `WC_GMCP_TCP=1` (GMCP to MMapper as MUME sends it, the
login's five packages and Char.Vitals per reply, once MMapper said DO
GMCP; MMapper passes it to the clients that ask), `WC_TT_CONFIG`,
`WC_KITTY_CMD` (with `WC_CLIENT_PORT` for the wrapper), `WC_MUDLET_XML`,
`WC_CPU_MARK` (Cockpit's tmux server is a daemon outside kitty's process
tree; its CPU is counted by its marker), and `xfit` retried while no window
is mapped. Without `WC_GMCP_TCP` no terminal client gets any GMCP (M41):
Cockpit's run log would never start (it starts on Char.Name), so M42 sends
it to **every** terminal row, bare and loaded alike.

**Smoke tests** (not measurements: `balanced`, workspace 1 with the owner's
windows, other agents busy):

| client | sends | result |
|---|---|---|
| tt++ loaded | 30 typed (kitty remote control) | connected through MMapper, about 10 firings a reply (tt++ fires one action a line), 5 GMCP at login + 1 a reply reached the handlers, 368 lines logged, state file written; one earlier try had no kitty commits at all (passed on the rerun; something else on the desktop) |
| Mudlet loaded | 30 typed (XTEST) | profile loaded, about 18 firings a reply (Mudlet fires every matching trigger), GMCP handlers ran, log and state JSON written; bare Mudlet 15 typed also fine. Its window filled only part of the Xwayland root on workspace 1 (Hyprland tiles the root window); the series runs on the empty workspace 9 and notes a text area other than M41's `[0, 214, 1712, 811]` |
| Cockpit | 20 unprompted, 20 typed (remote control), 4 + 30 typed (wtype) | connected, logged in as the fixture's "Rasta", run log armed (240 lines for 20 sends), key → command on the wire about 15 ms (tt++ about 6); the first wtype try lost one command at send 5 (the loop stops: the series marks such a run INVALID); nothing left running |

**The runner (not run):** `notes/research/latency/run-m42.sh`
(`series-98-m42.sh` per block): `performance`, blocks `m42-p-r1` (12
states shuffled) and `m42-p-r2` (the same order backwards), 80 sends a run,
so two runs a state; `PROFILES="p b"` adds `balanced` as p r1, b r1, b r2,
p r2. Rows: Firefox instant paint weather off (`DIST` default
`s97/dist-f97b`, M41's build), tt++ bare and loaded, Mudlet bare and
loaded, Cockpit, each u and c. Around each block: `BAT*/status`,
`LockedHint`, the profile, Hyprland's idle CPU over 10 s, `/home/ole/MUME`
unchanged; the profile back to `balanced` by trap. After each run: the
loaded profile fired and got GMCP (stats file), Cockpit's run log is there
(copied beside the dump) and nothing of it lives on, all 80 sends made.
About 16 min a block, 33 min for `performance`, 66 with `balanced`. Numbers:
`node notes/research/latency/m42-numbers.mjs` (rule W for the page, the
first commit for tt++ and Cockpit, the first commit holding the text
area for Mudlet, r9 F2; the verdict per loaded row by r9's rule).

### M42, 2026-12-07: the loaded clients (goal 1)

**Runner** `notes/research/latency/run-m42.sh` (`PROFILES="p b"`), reduction
`m42-numbers.mjs`; dumps `~/.cache/webcockpit-latency/s98/m42-{p,b}-r{1,2}/`,
prediction `s98/notes-m42.txt` (written 09:40, before the first run).
ABBA by profile (p r1 09:39, b r1, b r2, p r2 –10:39), each block every
row once, shuffled then reversed, 80 sends a run. Rows: Firefox instant
paint weather off (`s97/dist-f97b`), tt++ bare and loaded, Mudlet bare and
loaded, MUME Cockpit, all terminals through MMapper with GMCP (Cockpit's
run log needs it), u and c. 48 runs, 0 INVALID; mains (`Full`, `Not
charging`, `Charging`), `LockedHint=no` in all 56 state lines, every run on
its stated profile and epp, Hyprland idle 0.6–2.6 % with no climb,
`/home/ole/MUME` unchanged after every block (two early `git status` calls
of the preparation refreshed its `.git/index` stat cache; no content).

**Prediction:** tt++ loaded level (+0–0.5); Mudlet loaded +0.3–1.5;
Cockpit +2–6 over bare tt++.

**Result** (two runs each, mean of run medians / slow tenths, ms):

| | `performance` u | c | `balanced` u | c |
|---|---|---|---|---|
| Firefox, instant paint, weather off | 6.3 / 7.2 | 6.0 / 6.9 | 12.2 / 14.1 | 13.2 / 16.5 |
| tt++ through MMapper | 6.4 / 11.0 | 6.6 / 9.8 | 7.9 / 12.2 | 7.8 / 12.9 |
| tt++ through MMapper, loaded | 7.0 / 10.7 | 6.6 / 10.0 | 8.1 / 12.3 | 7.8 / 12.5 |
| Mudlet through MMapper, loaded | 4.2 / 4.9 | 3.6 / 4.0 | 8.9 / 11.8 | 8.6 / 12.0 |
| (Mudlet bare, M41, no GMCP) | 4.5 / 5.1 | 3.8 / 4.3 | 8.8 / 11.4 | 8.9 / 11.4 |
| **MUME Cockpit** (tt++ + Lua + tmux, kitty) | **8.5 / 12.9** | **7.9 / 12.0** | **12.1 / 15.5** | **11.8 / 16.7** |

- **tt++ loaded: level** (within 0.6 ms and its own run spread of up to
  1.1 ms): its time is the wait for its ~10 ms tick.
- **Mudlet loaded: level with M41's bare** (−0.3 to +0.6 ms). M42's own
  bare Mudlet is **not** the comparison (r10 F2): with GMCP its fresh
  profile installs Mudlet's default packages and draws another layout
  (text area 1275×587, 17 regions; all 8 runs carry the series' NOTE) and
  reads 0.9–2.5 ms slower; the loaded profile replaces those packages and
  draws M41's picture (1712×811). The prediction's "+0.3–1.5" was wrong:
  168 triggers a line cost Mudlet nothing measurable.
- **MUME Cockpit: 1.4–2.2 ms behind bare tt++ on `performance`, 3.4–4.1
  on `balanced`** (prediction +2–6: at its low end). The first commit
  after the reply is its text (r10 F3: no background commit in 118 s of
  quiet unprompted; about 1 send in 79 typed met kitty's cursor first,
  bias under 0.1 ms; the reducer's "next commit" is kitty's second paint,
  dropped). Measured with the panes idle, in kitty (the owner runs
  alacritty); the key → wire step (12–18 ms through its input pane) is not
  in these figures.
- The synthetic tt++ handlers match Cockpit's counts, not all its work:
  the Char.Vitals handler appends a line where Cockpit runs Lua and
  rewrites a state file (r10 F1). Cockpit's own row carries the real work.
- Watts: loaded and bare within 0.1–1 W; Cockpit +0.8–1.4 W over tt++.

**Verdict (r10: PASS with the fixes above; figures rounded as the report's generator, r12).** By r9's rule only MUME
Cockpit joins the main chart, as its own row; loaded tt++ and Mudlet read
the same as bare (one line in the report). Mudlet's chart row stays
M41's. On `performance` Firefox with instant paint (6.3 / 7.2) is 2.2 ms
ahead of MUME Cockpit in the median and 5.6 in the slow tenth.

### M43 and M43b, 2026-12-07: the quiet page, the final series (goal 2)

**Builds.** `dist-m98` = `bench/98-main` 2491b3be (main a74dc2e6 + BENCH95,
BENCH96, BENCH98: `tm-warn`, `WC_GROUP_HZ`, the step counters) and
`dist-f98` = `bench/98-feat` (`feat/98-quiet-page` + the same commits);
`git diff bench/98-main bench/98-feat -- src` is the change only
(`frame-rate.ts`, `quiet-page.ts`, `main.ts`, `balloons.ts`). Built after
the code review r10 (`review/r10-code-quiet-page.md`: a capped hold, the
test on a still page, no answer from a hidden test, no scan per event in
'vsync'). Runners `run-m43.sh`, `run-m43b.sh`, `series-98-m43.sh`,
reduction `reduce-m43.mjs` (the text by time, r8 F6), on `bench/98-main`;
dumps `s98/m43-*`, predictions `s98/notes-m43.txt`.

**M43** (10:42–11:55, ABBA m f f m, `balanced`, weather off; Firefox
`frame_rate` 0, default Firefox and Chromium × still, pulse, group): one
miss: `m43-f-r1` Firefox `frame_rate` 0 group read 'vsync' (48.8 W all
run). In a fight the page is never still, so the still-page test never
ran, and an unsure 'vsync' was only retested on a still page. Fixed
(f9dcbbc9: an unsure 'vsync' is tested again while bars slide, nothing
held; no test in the first 2 s; each test's verdict on
`data-wc-asap-gaps`), feat rebuilt (77fc9c43). M43's feat runs are on the
earlier build and not used.

**M43b** (12:01–13:22, BAAB f m m f, rounds 3–4, every state, then two
feat blocks of `frame_rate` 0 group and pulse): **the final series**
(r11: M43 m r1–r4 and M43b f r3–r6).

| | main | feat |
|---|---|---|
| `frame_rate` 0 pulse | 44.9–50.1 W, 340 %, 12.7 / 16.7 ms | **4.1–4.4 W**, 28 %, 12.2 / 15.2 |
| `frame_rate` 0 group | 44.2–48.1 W, 299 %, 6.4 ms | **5.1–5.5 W**, 36 %, 11.4 ms |
| `frame_rate` 0 still | 2.2–2.3 W, 12.1 / 13.8 | 2.3 W, 11.9 / 13.3 |
| default Firefox pulse / group | 5.3–6.1 W, 29–31 ms / 4.3–4.7 W, 28–31 | the same |
| Chromium still / pulse / group | 2.3–2.6 / 3.6–4.4 / 3.2–3.8 W | the same |

- The quiet clock 'timer' in all 10 final feat `frame_rate` 0 runs; 20
  grid steps a second (the group 19.5–19.6 + 3 extra passes); 'frames', no
  steps and 2–3 tests a run in every default Firefox and Chromium run.
- Prediction (10:42): pulse 4–5 W, group 6–7 W, controls level, group text
  6.3 → ~11: held.
- **The group text, 6.4 → 11.4 ms:** main's 6.4 is the page painting
  about 2300 times a second on three cores. The rules (about +3 W, one
  core) would not allow that as a way to make text faster, so the still
  page (11.9–12.1) is read as the baseline and the fix as level. By the
  letter of the 1 ms rule it is a 5 ms loss in that one state: the
  session's reading, for the owner to confirm or roll back.
- Chromium holds its text 1–3 frames (42–62 ms) while any animation runs,
  on both builds (r11: S3 is right; the commits after the DOM change cover
  only the animation's box). A Chromium fact for the report, not a change
  effect.
- Not seen by anything recorded: whether the 20 Hz steps show (the
  pulse's largest step 0.086 of opacity; a fill can move 28 % of a change
  in one step). The owner checks by eye.

**Verdict (r11: PASS with notes).** Built: merged to `main` 9ac7d15c,
ADR 0197 Accepted (and the ADR 0196 addendum: the test belongs to the
page). The fix for a page that never goes still (f9dcbbc9) did not come
into play in M43b (every group run answered at its first test); unit and
e2e tests cover it.

### M44, 2026-12-07: the balloons' timer trials, the recorder fixed (goal 3)

**Recorder** (`trial/98` ea9c634e, `notes/research/balloons/pacing/glass/`):
one fixed capture box per run (940,90,400,990), one recorder process per
block, a guard that refuses any other box; `hypr-idle.sh` before and after
every block (stop over 3 % or +1.5 points). Validated (m44-val2, 09:24):
60.0 refreshes/s, the compositor flight 0.4 % bad, Hyprland idle 0.0–1.0 %.

**Runs** (13:22–14:05, `balanced`, `frame_rate` 0, `bal:10`, mains `Full`,
`LockedHint=no`): two blocks (F T P S N, then reversed), one run an arm a
block: 80 sends (the cost line, no recorder), then 45 s recorded idle.
Hyprland idle 0.2–0.9 % at every check, distinct boxes 1. Then the 'asap'
test's reliability (no recorder): 8 launches each.

| arm | bad % r1 / r2 | cv | lag p90 ms | W (sends) |
|---|---|---|---|---|
| compositor flight (`bal-clock:frames`) | 0.2 / 6.6 | 0.15 / 0.32 | 2.7 / 6.1 | 58.1 / 53.0 |
| ADR 0196 timer | 14.4 / 3.8 | 0.40 / 0.24 | 8.7 / 3.4 | 25.0 / 26.4 |
| `bal-parts` (flight on the compositor) | 0.0 / 2.3 | 0.17 / 0.27 | 3.0 / 4.8 | 54.3 / 55.0 |
| `bal-step:16.6664` | 15.7 / 1.7 | 0.42 / 0.19 | 9.9 / 2.8 | 24.4 / 25.8 |
| `bal-snap` | 12.9 / 8.8 | 0.38 / 0.33 | 8.8 / 6.1 | 23.4 / 23.2 |

- Prediction (13:24): frames 0.4–1 %, timer 11–18 %, step = timer, snap
  5–12 %, parts 1–3 % at 45–55 W: held, except the second block where the
  compositor flight read 6.6 % and the timer 3.8 %: one run an arm, the
  spread between blocks is as large as the difference.
- **`bal-parts` is as even as the compositor flight but keeps no saving**
  (54–55 W): a running compositor animation keeps Firefox painting under
  `frame_rate` 0, which answers stage 96's open question. `bal-step` is
  the timer (the screen's period is 16.6664 ms); `bal-snap` is no evener.
- **Verdict: none is as even as the compositor flight while keeping the
  saving: nothing built; ADR 0196 stays** (about 25 W against 53–58 W
  while balloons fly, a little less even on `balanced`, the owner's eye
  found it smooth on mains).

**The 'asap' test** (`asap-count.mjs`):

| arm | 'timer' | 'frames' | by the watcher | first test 'vsync' (wait) |
|---|---|---|---|---|
| `frame_rate` 0, the test as on `trial/98` (= ADR 0196) | 7 of 8 | 1 | — | 1 (wait) |
| `frame_rate` 0, `asap-v2` (the watcher) | **8 of 8** | 0 | 2 | 2 (wait) |
| default Firefox, `asap-v2` | 0 | **8 of 8** | 0 | 8 (steady) |

Every miss was a first test that ran out the 500 ms wait (the page busy
at launch). `trial/98`'s balloons are main's before stage 98; on `main`
now the page's own test (ADR 0197: on a still page about 3 s after the
start, retests) answers for the balloons too. Checked on `main` in M45.

### M45, 2026-12-07: the balloons' 'asap' test on `main` as merged (goal 3)

**Build and runner.** `dist-f98` = `bench/98-feat` 77fc9c43 (`main`
9ac7d15c's `src` + BENCH95/96/98 only; `git diff 9ac7d15c bench/98-feat --
src` touches no quiet-page or balloon file). Runner
`notes/research/latency/run-m45.sh`, count `m45-count.mjs` (`bench/98-feat`
dca9627c): M44's 'asap' part (glass-98.sh `CAP=none`) on the bench build:
`bal:10` (a balloon 1 s after the weather starts, then every 10 s; no
`bal-seed`, trial only), weather on, `wx-sky:quiet`, the clock seeded
(day), 10 sends, 15 s idle; 8 rounds, each shuffled, of Firefox
`frame_rate` 0 and default Firefox. Read at the end of each run:
`data-wc-balloon-clock`, `data-wc-quiet-clock`, the last quiet-page test
(`data-wc-asap-gaps`) and `__wcQuiet.tests()`. Own port 5497. Dumps
`s98/m45-asap/`, `m45-asap.txt`, prediction `s98/notes-m45.txt` (14:08).

**Machine.** 14:09–14:21, `balanced`, mains (`Full` in all 33 state
lines), `LockedHint=no`, Hyprland idle 0.7 % before and after, 0 INVALID.

**Prediction:** `frame_rate` 0 7–8 of 8 'timer', the quiet clock the same;
default Firefox 8 of 8 'frames'.

| arm | balloon clock 'timer' / 'frames' | quiet clock 'timer' / 'frames' | the same in each run | quiet-page tests |
|---|---|---|---|---|
| `frame_rate` 0, `main` | **8 / 0** | 8 / 0 | 8 of 8 | 0 (the balloons' first test said 'asap' first) |
| default Firefox, `main` | 0 / **8** | 0 / 8 | 8 of 8 | 2 a run, the last one `Sm` (steady) |
| (M44) ADR 0196's test, `trial/98` | 7 / 1 | — | — | — |
| (M44) `asap-v2` | 8 / 0 | — | — | — |

- In every `frame_rate` 0 run the balloons' own test (the first launch,
  1 s after the weather starts) answered 'asap' and the quiet page took it
  without a test of its own. None read the 500 ms wait as M44's one miss
  did. If it had, that 'vsync' is unsure and the quiet page's still-page
  test (3 s) or the next launch tests again: the shared answer is a second
  chance M44's build did not have.
- Default Firefox: 'frames' in all 8. The quiet page tested twice in each
  run (the still-page test, then the 5 s recheck of an unsure answer made
  while the balloons flew), each one steady 'vsync'.

**Verdict: the lead closes.** `main` is 8 of 8, as good as `asap-v2`; `asap-v2`
is not needed and is not built.

### M46, 2026-12-07: stepping in every mode (goal 4, the third idea)

**Build.** `trial/98q` 651a735f, from `bench/98-feat` 77fc9c43 (worktree
`.claude/worktrees/trial-98q`, `node_modules` linked, not committed):
TRIAL98Q `q-all` (`src/bench98.ts`, `src/core/quiet-page.ts`). With the flag
the quiet page steps the pulse and the group fills at 20 Hz in every mode,
as in 'asap': the early return for a known 'vsync' and the 'asap'-only
checks in `onStart` and `onVis` are bypassed. The test and the quiet clock
are unchanged. One production build, `s98/dist-q98`; the arm is the flag
(`WC_TRIAL`), so the two arms run the same build. Runner
`notes/research/latency/run-m46.sh` with `series-98-m46.sh`
(`series-98-m43.sh` + `QALL=1`, port 5496), reduction `reduce-m43.mjs`
(the text by time, r8 F6; rule W for Firefox, S3 for Chromium, as M43b
read Chromium). Dumps `s98/m46-{m,f}-r{1,2}/`, `m46-reduced.txt`,
prediction `s98/notes-m46.txt` (14:22).

**Runs.** 14:21–15:12, ABBA by arm (m r1, f r1, f r2, m r2; m = without
the flag, f = `q-all`). Each block ran default Firefox and Chromium × still,
pulse and group in shuffled order: 80 unprompted sends, then 60 s idle
(package W, client CPU). `balanced`, weather off, mains (`Full` in all 52
state lines), `LockedHint=no`, Hyprland idle 0.7–0.8 % at every block's
start and end. 24 runs. The only INVALID is the known one on the 8 pulse
runs ("fewer than four stones": the timers are in the pane, M40). Every
`q-all` pulse and group run ended with its animations paused, at 20 steps a
second (group 19.0–19.6 + 3 extra passes). Every run without the flag had
them running and made no steps. The quiet clock read 'frames' in all 24.

**Prediction:** still level; default Firefox pulse 29–31 → 24–26 ms,
group → 24–25; Chromium unsure, a guess of 15–25 ms from 42–62; watts
level or lower.

**Result** (two runs each; idle W, client CPU, text median / slow tenth by
time, ms):

| | without `q-all` | with `q-all` | change (mean) |
|---|---|---|---|
| default Firefox still | 2.42, 2.13 W; 1 %; 10.7, 11.4 / 13.0, 13.5 | 2.29, 2.08 W; 1 %; 11.0, 11.4 / 13.9, 14.6 | level (+0.2 / +1.0) |
| **default Firefox pulse** | 7.91, 7.67 W; 54 %; 29.9, 27.6 / 35.5, 33.4 | **5.88, 5.77 W**; 24 %; **25.8, 24.3** / 33.5, 32.1 | **−3.7 ms** / −1.7; −2.0 W |
| default Firefox group | 6.60, 6.28 W; 19 %; 27.2, 26.9 / 35.0, 33.7 | 6.21, 6.22 W; 27 %; 26.3, 24.5 / 32.4, 34.1 | −1.65 ms / −1.1; −0.2 W, +8 % CPU |
| Chromium still | 2.54, 2.31 W; 3 %; 13.8, 14.2 / 19.2, 18.6 | 2.57, 2.71 W; 4 %; 14.1, 13.8 / 18.6, 17.7 | level (−0.1 / −0.8) |
| **Chromium pulse** | 5.33, 5.41 W; 46 %; 65.7, 74.7 / 72.0, 81.6 | **4.15, 4.27 W**; 24 %; **21.2, 18.2** / 29.2, 29.8 | **−50.5 ms / −47.3**; −1.2 W |
| **Chromium group** | 5.12, 5.24 W; 22 %; 53.3, 66.5 / 75.8, 80.1 | **4.40, 4.35 W**; 25 %; **21.0, 21.4** / 31.7, 32.3 | **−38.7 ms / −46.0**; −0.8 W |

- **Chromium.** While a pulse or a slide runs, Chromium holds the text 3–5
  frames (53–75 ms in this series, 42–62 in M43b). With the animations
  paused and stepped by a timer it shows the text in 18–21 ms. That is not
  back to the still page's 14 ms, but 39–50 ms faster in the median and
  46–47 ms in the slow tenth, at 0.8–1.2 W less. The runs of each arm
  never overlap.
- **Default Firefox.** The pulse is 3.7 ms faster (24.3–25.8 against
  27.6–29.9, no overlap; the M40b reading again, 24.5–26.2) at 2 W less.
  The group is 1.65 ms faster, but by less than the stepped arm's own
  spread (1.8 ms), so by r9's rule it reads as level, at the same watts and
  +8 % of a core. Neither returns to the still page (11 ms): Firefox
  still waits for the frame clock when the 20 Hz steps write.
- The still page is level in both browsers, as it should be: with nothing
  animating the flag does nothing.

**Verdict by the stage 97 rules: a build candidate.** The text gets faster
by more than 1 ms and beyond the run spread in Chromium (pulse, group) and
in default Firefox (pulse). No browser's median is 1 ms worse. Chromium's
slow tenth is better, not worse. The watts are lower or level, far inside
+3 W. Not built (this session's brief). Before it is built:

1. It is the owner's call. He chose "in 'asap' only" for goal 2, and this
   reverses that for default Firefox and Chromium.
2. The eye check of the 20 Hz steps now covers every browser, not only
   instant paint (the same check goal 2 left to the owner on 5173).
3. A final series on two builds that differ only by the change, and a
   method review.

The build itself would be small: the `q-all` paths made the default,
`STEPPED` unchanged.

### M47, 2026-12-07: the balloons' watts in default Firefox, invisible changes only (goal 4)

**Build.** `trial/98b` a671462a (from `bench/98-feat` dca9627c; flags
`bal-sc`, `bal-sc:rig`, `bal-nouse`, tool `bal-ceil`;
`notes/research/balloons/watts-98.md`), typecheck clean, one production
build `s98/dist-b98`; the arm is the flag. Tools on `trial/98b` bd3e9dcb:
`pix-98b.mjs`, `rep-98b.mjs` (pixels), `series-98-m47.sh`, `run-m47.sh`,
`reduce-m47.mjs`. Ports 5498 (dev, pixels) and 5499 (preview). Dumps
`s98/m47-r{1..4}/`, `m47-pix/`, `m47-reduced-all.txt`; prediction
`s98/notes-m47.txt` (15:27, an addendum before r3–r4).

**Pixel check first** (headless, 1728 × 1080, scale 1 and 2, `?replay`,
`Math.random` seeded; human `great` day, goblin `death` day, elf `superb`
night; 2.5, 7.6 and 14 s after the command; the page frozen, each flag
applied in place, A/B and A/A' on raw RGBA; a `<style>` that matches
nothing changes 0 px, so a restyle alone is clean):

| flag | Firefox | Chromium |
|---|---|---|
| `bal-sc` | 646–11 158 px in all 18 (max 110); on repeat 7–18 px steady | 185–73 212 px in all 18 |
| `bal-sc:rig` | 3–47 px in 9 of 18 (max 1, once 30); on repeat 12 px steady | 36–30 452 px in all 18 |
| `bal-nouse` | **0 in all 18**, and 0 in 18 more alone on fresh pages | **0 in all 18**, and 0 alone |

Both `bal-sc` variants change the rig's raster (the new stacking contexts
are rasterized apart: edges and the glows): **dropped**, so the series ran
without them (no headed check needed: they fail headless already).

**Series** (15:27–16:06, `balanced`, mains `Full` in every state line,
`LockedHint=no`, Hyprland idle 0.5–0.8 % at every block's start and end,
0 INVALID). Weather on, `wx-sky:quiet`, clock day, `bal:10` (12 balloons
flown in every run; not seeded: the bench build has no `bal-seed`), 80
unprompted sends, then 60 s idle. r1 in order, r2 reversed; after r1–r2
two more pairs of default Firefox none / `nouse` (r3 in order, r4
reversed) to settle the text.

| state | idle W (each run) | client CPU | text median / slow tenth (ms) | mean |
|---|---|---|---|---|
| Firefox `bal:10` | 18.80, 19.56, 14.38, 15.88 | 92–115 % | 27.2, 28.8, 29.4, 28.4 / 33.9–35.9 | 17.16 W, 28.5 / 34.6 |
| Firefox `+bal-nouse` | 16.36, 16.40, 14.86, 16.29 | 97–106 % | 29.7, 28.7, 27.6, 27.7 / 33.5–36.3 | 15.98 W, 28.4 / 34.7 |
| Firefox `+bal-ceil` (visible tool) | 13.12, 12.44 | 71 % | 27.1, 28.7 / 33.3, 35.6 | 12.78 W, 27.9 / 34.4 |
| Chromium `bal:10` (S3) | 9.87, 10.38 | 98, 105 % | 30.1, 30.8 / 35.4, 37.6 | 10.13 W |
| Chromium `+bal-nouse` (S3) | 10.04, 10.44 | 81, 104 % | 28.8, 29.3 / 35.4, 37.3 | 10.24 W |
| Firefox `frame_rate` 0 `bal:10` | 23.23, 21.42 | 140, 135 % | 10.5, 9.5 / 16.1, 14.0 | 22.33 W |
| Firefox `frame_rate` 0 `+bal-nouse` | 17.54, 17.36 | 121, 133 % | 10.4, 9.3 / 13.2, 14.2 | 17.45 W |

- **Prediction** (nouse −0.1 to −0.3 W, ceil 7.5–9 W, Firefox none 12–13.5
  W): wrong on the level. This page idles at 14–20 W under `bal:10` in
  default Firefox, not M32's 12.5–13 W, and `bal-ceil` reads 12.4–13.1 W.
- **Default Firefox, `bal-nouse`**: r1–r2 said −2.8 W (16.4 against
  18.8–19.6), r3–r4 said +0.45 W (14.9, 16.3 against 14.4, 15.9). The
  state without the flag spread over 5.2 W across the four runs (the
  balloons are not seeded): the mean saving, 1.2 W, is far inside it.
  The text is level (28.4 against 28.5 ms, slow tenth 34.7 against 34.6).
- **Chromium**: level (+0.1 W; text 1.5 ms faster, inside the spread).
- **Firefox `frame_rate` 0** (the control): −4.9 W, the pairs 0.2 and
  1.8 W apart, text level (−0.1 / −1.4). Two runs a state only, and the
  default Firefox pairs show how far one pair can mislead.
- **`bal-ceil`**: the rig wholly at rest saves 4.4 W against the mean
  (6.4 against r1–r2), at 71 % CPU instead of 92–115 %: that is the most
  any change to the per-frame rig could buy in default Firefox.

**Verdict by the stage 97 rules: no build candidate.** `bal-sc` and
`bal-sc:rig` change pixels in both browsers and are out. `bal-nouse` is
pixel-identical and costs the text nothing in any browser, but its saving
in default Firefox (the goal) is not beyond the run spread; the
`frame_rate` 0 control's 4.9 W is the one hint left. Nothing built. If the
lead is taken up again: a seeded balloon flight (`bal-seed` in the bench
build) first, then `bal-nouse` in default Firefox and `frame_rate` 0 with
four runs a state; the larger saving (towards `bal-ceil`) needs the
visible change watts-98.md §3 describes, an owner's call with pictures.

### Goal 4, the other ideas: the night's late tenth, and lead 23

**Instant paint's slow tenth at night** (10.3–10.4 against 7.3 with the
weather off, M41; analysis over the M41 dumps only,
`notes/research/latency/night-tail-98.md`, scripts `review/scripts/n98/`):
two causes of about equal size, the text never waiting more than one
picture.
- **The shooting star** (4–7 late sends a run): the seeded star crosses at
  18.3 s in every night run, 2.0–2.7 s at 60 fps on the placeholders; every
  send during it is late (8.6–21 ms), the text one picture behind a picture
  without it (ADR 0190's effect). The typed runs catch a second star in
  their last sends (r9 F5's late switch).
- **A 12 fps sky picture already under way** (3–7 sends a run): when the
  sky's commit lands 0–5 ms after the DOM write, the text follows 6–7 ms
  later (46 of 49 such sends late). Cloudy (15 fps) has the same window.
- Upper bounds: without the star 8.0 (mean), without the collisions
  7.8–9.2, without both 6.8–7.3; the median stays 6.3.
- **No invisible fix.** The star's half needs the star to wait for a lull
  in the text (`wx-shoot:lull`, designed, not built): fewer stars in busy
  spells, a visible change to the owner's own request (2026-11-01), so a
  proposal. The 12 fps half has no invisible fix for unprompted text.

**Lead 23, the typed command in default Firefox** (14 / 21 on `balanced`
with everything on; stage 94): measured on `performance` in M41: default
Firefox weather off 21.5 / 31.8 typed against instant paint 5.9 / 7.0. The
untried cure (holding the input line's refill until the reply) keeps the
sent command in the line for one reply's time: visible, and close to the
owner's "a sent command echoes at once" (2026-12-06). Not built; instant
paint is the answer, as the report says.

## Test guide (owner)

What changed on `main` (nothing released, pushed or published; **restart
the 5173 dev server first**, it keeps the version it was started with):

1. **The quiet page under instant paint** (ADR 0197, M43b, r11). In the
   Firefox with `layout.frame_rate` 0, a pulsing spell timer and
   group-mates' bars sliding in a fight now move in 20 steps a second
   instead of as fast as Firefox can paint: about 45–50 W → 4–5 W, three
   cores → a third of one. Default Firefox and Chromium are unchanged.
   `<html data-wc-quiet-clock>` says `timer` (stepped) or `frames`.
   - **Look at, by eye, in the instant-paint Firefox:**
     - a spell timer in its last 20 s (the pulse; or the time text off,
       so it pulses all the time): does the fade look stepped? The
       largest step is 0.086 of opacity;
     - a group-mate taking a big hit in a fight: does the bar's 0.4 s
       slide look coarser (8 steps; one step can move 28 % of the
       change)?
   - Say "keep", "30 Hz" (the fallback, a little smoother, a little
     more power) or "roll back".
   - In a fight the text under instant paint goes from 6.4 to 11.4 ms,
     the still page's speed: the 6.4 came only from the page burning
     44 W on three cores. Read by the session as no loss; say if you
     disagree.
2. **The report** (`/latency.html`) and **About → Response time**,
   regenerated (r12). New: the main chart has a row **"MUME Cockpit for
   the terminal (tt++ + Lua + tmux)"**: your real Cockpit, 8.5 / 12.9 ms
   on `performance`, about 2 ms behind bare tt++ (Firefox with instant
   paint 6.3 / 7.2 in the same series). One line says that with a load
   like your Cockpit's, tt++ and Mudlet read the same as bare. The power
   section has the quiet page. Pictures: `img/98-report-top.png`,
   `img/98-report-phone.png`, `img/98-about.png`.
   - **The label** of the new row is the session's choice (the page is
     itself called "MUME Cockpit"): keep it or name it.
   - Publish or not: your decision, as before.
3. **Balloons under instant paint, on battery** (unchanged from stage
   97, the ten-second check): unplug, let a balloon fly, read
   `<html data-wc-balloon-clock>`. `frames` = the compositor flight;
   `timer` = ADR 0196's timer: then say whether it looks worse than
   default Firefox. On mains the timer read 4–14 % uneven pictures
   against 0.2–7 % for the compositor flight (M44), for about 25 W
   against 55 W.

**Optional proposals, not built** (visible, or against a decision of
yours):

- **Step the pulse and group bars in every browser** (M46, one build, a
  trial flag): Chromium's text while a timer pulses **70 → 20 ms**, in a
  fight **60 → 21 ms**; default Firefox's pulse 28.8 → 25.1 ms; watts
  lower or level. You decided "in 'asap' only", so not built. If you
  say yes: a final series on two builds, a review, then built.
- **Shooting stars wait for a lull in the text** (`wx-shoot:lull`, not
  measured): instant paint's slowest tenth at night 10.4 → about 8 ms;
  fewer stars while text flows steadily.
- **The balloons' watts in default Firefox:** nothing invisible holds
  (M47). A rig at rest saves at most about 4.4 W: only by a visible
  change (fewer moving parts).

Feedback wanted: the eye check (1), the label and publishing (2), the
battery check (3), yes/no to the proposals.

## Feedback

2026-12-07, the owner:

- The pulse's 20 Hz steps under instant paint look fine: kept. Group
  fills assumed as good.
- New: the laptop gets hot on the start menu (probably the sky) under
  instant paint; balloons choppy and hot under instant paint. Both go to
  stage 99.
- Chromium holding the text up to 70 ms while things move "sounds
  catastrophically bad": stepping in every browser, yes, and lower than
  20 ms if possible. "Animations are secondary ornaments"; focus is text.
- Balloons: aim for 60 Hz if it gives enough; lower rates may look
  unnatural.
- The row's label: kept. Publishing: last, after the owner has reviewed
  the report. About → Response time to be made short, without the chart
  (stage 99). The battery check: not yet.
- Next: stage 99 (`99-text-first-while-things-move.md`).
