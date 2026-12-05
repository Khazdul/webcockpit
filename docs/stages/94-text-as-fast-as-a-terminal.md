# Stage 94: Text as fast as a terminal

**Status: In progress** (planned 2026-12-05 as the handoff from stage 93;
started the same day).

## Goal

The owner's words (2026-12-05): come as close as possible to **tt++
through MMapper in every parameter for the text**. How fast the map moves
is secondary. Investigate every lead that looks worth it, among them a
"performance mode" beside a "normal mode" that a player toggles in
Settings. Nothing is published or released; the report and About's
`RESPONSE TIME` stay unpublished working papers and are rewritten when
the numbers have moved.

## Where we stand (reviewed, `notes/research/latency/review/r4-method.md`)

Reply reaching the machine → the picture with the text handed over,
typical / slowest tenth, ms. One laptop at rest, power profile
`balanced`, weather off, build `dist-final` (main 2b854792).

| Scene | tt++ through MMapper (the target) | Firefox | Firefox, `layout.frame_rate` 0 | Chromium |
|---|---|---|---|---|
| Plain text, unprompted | 8.0–8.8 / 12.2 | 11.9–12.3 / 14.2–15.4 | 11.8–12.1 / 13.5–15.5 | 14.3–14.5 / 18.8–21.9 |
| A room, unprompted | 9.9–11.3 / 15.2–16.7 | 12.1–13.1 / 15.1–16.3 | 13.1 / 15.7 | 13.7–14.8 / 19.6–22.9 |
| Plain text after a command | 7.7–8.5 / 12.6 | 25.1–27.0 / 34.5–35.6 | 13.7–14.5 / 16.5 | 21.6–22.9 / 32.2–36.5 |
| A room after a command | 10.9–12.7 / 17.4–20.9 | 22.1–25.1 / 31.2–34.6 | not measured | not measured |

The gaps to close, typical: 3–4 ms for unprompted text in Firefox,
5.5–6.5 in Chromium; after a command 17–19 (Firefox), 5–7 (`frame_rate`
0), 13–15 (Chromium). With the weather on (the default) default Firefox
is 6–7 behind for text and its slowest tenth is 26–28.

What is known about where the time goes:

- **The machine asleep.** On the `performance` profile (EPP
  `balance_performance` → `performance`, governor `powersave` in both)
  Firefox unprompted is 5.8 / 6.9 (12 on `balanced`), `frame_rate` 0
  after a command 6.0 / 6.8 (14), Chromium 8.6 and 12.6 (14.5 and 22),
  tt++ direct 5.9 (7.4). The page's own DOM mark comes 2–2.5 ms sooner.
  A busy machine (another program on one core, 25–30 W) gave the same
  sign, and so does the weather with `frame_rate` 0 (9.4–9.9 against
  11.8–12.1; Chromium after a command 17.8–19.5 against 21.6–22.9).
  Cause not shown: "consistent with a machine kept awake".
- **Firefox's vsync wait.** Any paint puts Firefox's compositor on vsync
  for about 200 ms; text that arrives then waits for the refresh after
  its paint. The key's own echo does it (the after-command scene), the
  weather does it, a blinking caret does it. `layout.frame_rate` 0
  removes the wait. This is "the measurements suggest", not read in
  Firefox's source.
- **Chromium** is 2–3 ms behind Firefox unprompted and has a long slow
  tenth; not investigated.

## Leads, in the order to try them

Each is a hypothesis: a prediction written first, measured before and
after in the same scene, two runs per state in alternating order.

1. **Keep the machine awake from the page ("performance mode").** Can
   the page get the `performance` profile's gain while the profile stays
   `balanced`? Candidates, none tried: a worker that spins (one, two;
   full or duty-cycled, e.g. 1 ms busy every 2 ms); a worker waking on a
   tight timer or `Atomics.wait` with short timeouts; a silent
   AudioContext/AudioWorklet (keeps a real-time thread and often the
   CPU awake); a WebSocket or MessageChannel ping rhythm on the main
   thread; busy work on the thread that receives the socket versus any
   thread (is it the core's sleep state, the frequency, or the browser's
   own timers?). Nothing that keeps the machine awake may paint: a paint
   puts default Firefox on vsync and loses more than it gains. Measure
   for each: text latency in all four scenes, watts (RAPL package), CPU
   of the client, and that it stops when the session ends or the tab is
   hidden. First find the mechanism cheaply: `cpupower idle-set` /
   `/sys/devices/system/cpu/cpu*/cpuidle/state*/disable` and EPP alone
   (`energy_performance_preference`) as controls tell whether it is
   C-states or frequency, without the profile. Restore every such
   setting by value in a trap, as the brightness and the profile.
2. **A Settings toggle** if lead 1 holds: "Performance mode" (off =
   normal). What it turns on is decided by the data: the keep-awake, and
   whatever else measurably helps text (weather off? or weather capped?).
   Default, wording and what it switches are the owner's decisions:
   bring numbers and the cost in watts, then ask.
3. **The same on `performance`**: does the keep-awake still add
   anything there, and do tt++ and Mudlet through MMapper gain as much
   as the client does (they were not run under `performance`)? The
   target moves with the profile, so the comparison must be made in
   both profiles.
4. **After a command in default Firefox (17–19 ms behind, the largest
   gap).** The key's echo is the paint that puts the compositor on
   vsync. Ideas, none tried: no DOM write between Enter and the reply
   (defer the echo line and the input's clearing to the reply's own
   paint, or by a few ms; is a write without a visible change free?);
   find which write on Enter causes the paint and whether a smaller one
   (no layout, a text node only) is treated the same; whether typing
   itself (each key paints the input line) keeps it on vsync through a
   fast sequence anyway; a canvas-drawn input line. `frame_rate` 0 and
   Chromium are the controls. Also measure the room-after-a-command
   scene for `frame_rate` 0 and Chromium (missing above).
5. **The weather.** It keeps the machine awake (good) and puts default
   Firefox on vsync (bad). Its "clear day" has spells of 60 pictures a
   second (probably the birds, `src/weather/worker/daylife.ts:269`);
   a quiet sky draws 3–10. Try: a cap on the sky's frame rate; whether
   the weather's canvases (placeholders of a worker's OffscreenCanvas,
   as the map's was) cost a refresh the way the map's did and gain from
   the ADR 0190 route; what a weather that does not paint between
   replies would give. The weather stays on by default (owner).
6. **Chromium**: why 2–3 ms behind Firefox unprompted, and the slow
   tenth (19–22 against 15). It paints its own text caret 1.7 times a
   second at rest. Profile one reply (`chrome://tracing` or the
   DevTools protocol's tracing) before guessing.
7. **The remaining 3–4 ms in Firefox unprompted on `balanced`** once
   lead 1 is understood: with all panes off the text was 3 ms sooner
   (stage 93, M1, lead 13 in the ideas file); every text paint damages
   the whole window in Firefox (lead 15).
8. **Smaller, when the above is done:** the group pane's 0.4 s bar
   transition (the owner's decision if it costs); the map's own picture
   (secondary: 48 ms in default Firefox, half of it the cold
   compositor, which lead 1 may shorten); the upstream Firefox report.

## Method (the owner's rules, unchanged from stage 93)

- Every hypothesis: a prediction first, measured before and after in the
  same scene, at least two runs per state in alternating order.
- Scenes: the still page (weather and blink off, `WC_GMCP=vitals`), the
  map moving (`WC_GMCP=1`), after a command (`WC_LOOP=1 WC_DELAY=45
  WC_JITTER=15 WC_KEYS=wtype`), the default page (weather on), and kitty
  through MMapper as the control and the target in every series.
- The text's picture: rule S2 (the first commit covering the output pane
  at least 1.5 ms after the output's DOM mark); **rule S3 for any state
  that paints on its own** (weather): at least 3.6 ms after the mark,
  3.8 in Chromium. Terminals: the first commit after the send.
- The machine untouched on an empty workspace 9, on mains, unlocked, at
  rest: check `ps`/`top` for a busy process before every block (a busy
  tab made a whole evening 5 ms too fast). Record the power profile.
  Brightness and profile saved and restored by value.
- Trials are temporary (a trial branch with `localStorage['wc-trial']`
  flags, never merged). What holds is built properly by a build agent
  with tests and an ADR; what does not hold is written up with numbers.
- An independent method reviewer reads data and conclusions before
  anything is called an improvement.
- Never port 5173. Nothing pushed, released or published.

## Tools (all in the repo unless said)

- Bench: `notes/research/latency/commit-bench.mjs` (options in its
  header: `WC_GMCP`, `WC_LOOP`, `WC_KEYS`, `WC_PRE`, `WC_VERIFY`,
  `WC_WEATHER`, `WC_CLOCK`, `WC_STONES`, `WC_IDLE`, `WC_MMAPPER`,
  `WC_MMAPPER_ROOMS`, `WC_ROOMTEXT`, `WC_PROFILE`, `WC_PREFS`).
- Series library `series-93-lib.sh` (`series_init <block> <dist> [v13]`,
  `plan`, `plan_profile`, `series_run`, validity checks, `DRY=1`); the
  series `series-93-m9.sh` (page states) and `-m10.sh` (power profile)
  are the templates for new blocks.
- Analysis: `review/scripts/r7text.mjs <dump dir> [--json out]` (T, S2,
  S2-next, watts, pictures per second); the reviewer's `r8*.mjs` (S3,
  weather regimes, idle rates, the map's picture, the final tables).
- Production build for the bench: `npx vite build --outDir
  ~/.cache/webcockpit-latency/s93/dist-<name>`; a settings record must
  be stored at version 13 (`series_init … v13`).
- Outside the repo, `~/.cache/webcockpit-latency/`: Mudlet 5.1.2 and the
  key helpers; `s93/` holds dumps `m1`–`m10` and builds `dist-base`,
  `dist-built`, `dist-final`. MMapper is the flatpak
  `org.mume.MMapper`; the bench runs it with a private copy of its
  configuration and never touches the owner's.
- Trial flags of stage 93: branch `trial/93-map` (never merge).

## Trial log

Dumps and builds of this stage: `~/.cache/webcockpit-latency/s94/` (the
series run with `S93=…/s94`; `dist-final` stays in `s93/`). Blocks
continue stage 93's numbering.

**No root on the machine** (sudo asks for a password), so the idle
states' `disable` files and `energy_performance_preference` cannot be
written. Used instead: `/dev/cpu_dma_latency` (PM QoS, writable for the
group `audio`): a bound of 100 µs shuts out C6, C8 and C10 (exit latency
170–230 µs) and leaves C1E; 0 shuts out every idle state. Checked on the
idle counters: with 100 no processor entered C6 or deeper in 4 s and the
package drew 4.5 W (3.1–3.6 free); with 0 nothing but polling, 52.7 W.
The power profile (`powerprofilesctl`) changes EPP (governor `powersave`
in both) and may change the ACPI platform profile too (the firmware's
power limits; `platform=` in every state line says): that is as close to
"EPP alone" as the machine allows without root. The series lib
has `plan_dma <µs|free>`; the holder ends with the series' shell and the
kernel drops the bound when the file is closed.

### M11, 2026-12-05: the mechanism, and the target under `performance`

- **Question:** is the `performance` profile's gain the idle states or
  the frequency, and do tt++ and Mudlet through MMapper gain as much?
- **States:** `bal`, `bal-c1` (balanced, no state deeper than C1E),
  `perf`, `perf-c1`, each twice with eight runs (Firefox unprompted,
  `frame_rate` 0 after a command, Chromium unprompted and after a
  command, tt++ through MMapper unprompted, after a command and with
  rooms, Mudlet through MMapper); `bal-poll` (no idle state at all) twice
  with four runs and a short `bal` between. `series-94-m11.sh`.
- **Predictions:**
  - The deep idle states are a small part: `bal-c1` is 0.5–1.5 ms sooner
    than `bal` for the browsers (a reply wakes a handful of threads, at
    0.2 ms each), 0–0.5 for the terminals. Most of the 6 ms is the
    frequency (EPP): `perf-c1` equals `perf` within 0.5 ms.
  - `bal-poll` is as fast as `perf` or 0.5 ms faster (polling processors
    look busy, so the frequency goes up as well: it cannot tell the two
    apart; `bal-c1` is the clean control).
  - Under `perf`: tt++ through MMapper 1–2 ms sooner for plain text
    (kitty's own timer is most of its time), 2–3 ms for a room
    (MMapper's parsing gains); Mudlet through MMapper 1–2 ms. So the
    browsers close 4–5 ms of the gap on `perf`, and Firefox unprompted
    is within 1 ms of tt++ through MMapper there.

## Tasks

- [x] Plan the blocks, write predictions (per block, in the log below)
- [ ] Lead 1: the mechanism (C-states, EPP) and the page's keep-awake
- [ ] Lead 3: the target under `performance` (terminals through MMapper)
- [ ] Lead 4: after a command in default Firefox
- [ ] Lead 5: the weather
- [ ] Lead 6: Chromium
- [ ] Method review
- [ ] Build what holds (ADR, tests); the Settings toggle after the
      owner's decision
- [ ] Final series on the built client; the report's data file updated

## Test guide (owner)

Written when something has been built.

## Feedback
