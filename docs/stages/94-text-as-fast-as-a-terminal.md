# Stage 94: Text as fast as a terminal

**Status: Done (2026-12-06). Next: stage 95.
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
- **Runs:** 76 × 120 sends, 12:20–14:08, mains, unlocked, at rest, none
  invalid; profile, platform profile and brightness put back. Raw:
  `s94/m11.txt`, `m11/`, `m11-r7.txt`. Under `performance` the state
  lines read `epp=performance platform=performance`: the profile is EPP
  and the firmware's platform profile together.
- **Result,** reply → the text's picture (S2; terminals first commit),
  median / p90 ms, each run:

  | | `bal` | `bal-c1` | `perf` | `perf-c1` | `bal-poll` |
  |---|---|---|---|---|---|
  | Firefox, unprompted | 12.1 / 14.5, 11.9 / 15.3, 11.7 / 13.9 | 11.0 / 15.2, 10.9 / 14.1 | 5.9 / 7.0, 5.9 / 6.8 | 5.3 / 6.3, 5.3 / 6.0 | 6.5 / 7.5, 6.6 / 7.8 |
  | `frame_rate` 0, after a command | 13.8 / 16.5, 13.7 / 16.4, 14.2 / 16.8 | 12.3 / 15.4, 12.3 / 15.9 | 6.1 / 6.9, 5.9 / 7.0 | 5.4 / 6.3, 5.3 / 6.2 | 6.7 / 7.6, 6.3 / 7.3 |
  | Chromium, unprompted | 14.4 / 23.5, 14.3 / 19.8, 14.4 / 20.4 | 13.4 / 19.3, 13.4 / 21.8 | 8.8 / 13.8, 8.8 / 13.0 | 8.3 / 12.0, 8.3 / 11.2 | 10.7 / 14.1, 10.6 / 14.1 |
  | Chromium, after a command | 22.3 / 34.5, 23.3 / 37.4 | 22.3 / 33.1, 22.8 / 33.8 | 12.3 / 23.5, 12.4 / 23.0 | 11.0 / 21.8, 11.8 / 22.2 | |
  | tt++ through MMapper, unprompted | 8.2 / 12.3, 7.8 / 12.1, 7.7 / 11.8 | 8.4 / 12.5, 7.4 / 12.2 | 6.3 / 10.7, 7.2 / 11.2 | 6.7 / 10.2, 6.2 / 10.3 | 6.2 / 10.1, 6.0 / 10.6 |
  | tt++ through MMapper, after a command | 8.7 / 12.9, 8.2 / 12.1 | 7.0 / 11.6, 7.2 / 11.3 | 6.6 / 10.7, 5.6 / 9.8 | 6.0 / 9.9, 6.1 / 9.9 | |
  | tt++ through MMapper, a room | 10.5 / 15.8, 10.9 / 15.8 | 10.9 / 16.6, 11.3 / 15.8 | 6.8 / 12.0, 8.2 / 12.2 | 7.6 / 11.8, 7.9 / 11.5 | |
  | Mudlet through MMapper, unprompted | 8.8 / 11.4, 8.7 / 11.8 | 9.5 / 10.7, 9.7 / 10.7 | **4.2 / 5.1, 4.5 / 5.1** | 3.8 / 4.4, 3.7 / 4.4 | |

  Package power in the sends: `bal` 2.4–3.7 W, `bal-c1` 3.4–4.4,
  `perf` 3.4–6, `bal-poll` 46.
- **Verdict (before review):**
  - **The gain is the frequency side (EPP and the platform profile), not
    the deep idle states.** Shutting out C6 and deeper is worth 1.0 ms to
    Firefox, 1.5 to `frame_rate` 0 and 1.0 to Chromium unprompted
    (prediction 0.5–1.5: right) and nothing shown to the terminals; on
    top of `perf` it adds 0.5–0.7. `perf` alone is 6 ms (Firefox), 8
    (`frame_rate` 0), 5.6 and 10 (Chromium).
  - `bal-poll` is nearly `perf` for Firefox (6.5 against 5.9) but not for
    Chromium (10.7 against 8.8): prediction "as fast or faster" wrong by
    0.6 and 1.9 ms.
  - **The target moves too.** Under `perf` tt++ through MMapper is 1–1.5
    ms sooner for plain text (as predicted), 3 ms for a room (predicted
    2–3), and **Mudlet through MMapper 4.4 ms sooner** (predicted 1–2:
    wrong), at 4.2–4.5 / 5.1 the fastest client measured.
  - On `perf`, plain text unprompted: Firefox 5.9 against tt++ through
    MMapper 6.3–7.2 (level or ahead; slow tenth 7 against 11) and Mudlet
    4.2–4.5 (1.5 behind). After a command `frame_rate` 0 6.0 against
    tt++ 5.6–6.6. Chromium 8.8 and 12.3: 2 and 6 behind tt++.

### M12, 2026-12-05: the page keeping the machine awake (screening)

- **Trial build:** branch `trial/94` (4e79e988), `s94/dist-t94`: flags in
  `localStorage['wc-trial']`, `src/core/trial-awake.ts`. Nothing paints;
  everything stops when the page is hidden (emulated in headless
  Firefox and Chromium). Found on the way: the game's WebSocket is read
  on the main thread; `vite preview` is cross-origin isolated, the
  deployed site is not (the worker's clock is then 1 ms in Firefox;
  `Atomics.wait` still works on a shared `WebAssembly.Memory`).
- **Screening:** eleven states × Firefox and Chromium, unprompted text,
  two shuffled rounds of 80 sends, tt++ through MMapper in each;
  `series-94-m12.sh`. The survivors then get all four scenes and
  `frame_rate` 0 at 120 sends.
- **Predictions** (M11 says frequency, and the processor sets it per
  core, so what counts is work on the cores the reply's threads use):
  - `spin:1`: 3–5 ms sooner in both browsers (the busy tab of stage 93
    gave 5), at +8–15 W. `spin:2`: the same or 1 ms more, at twice the
    watts.
  - `duty:1000:2000` (half busy): 2–4 ms, +3–6 W. `duty:200:1000` (a
    fifth): 1–3 ms, +1–3 W.
  - `tick:1000`, `tick:250` (waking only): 0–1 ms (what `bal-c1` gave,
    at most), under +1 W.
  - `audio`, `worklet`: 0–1 ms, +0.5–1 W.
  - `mainping:1000`: 1–2 ms, `mainping:250`: 1–3 ms (it loads the very
    thread that reads the socket), +0.5–1.5 W.
- **Runs:** 46 × 80 sends, 14:09–14:55, at rest, none invalid; every
  candidate showed in `awake.running`. Raw: `s94/m12.txt`, `m12/`,
  `m12-r7.txt` (`s94/tab.mjs` makes the table).
- **Result,** unprompted text, median / p90 ms; package W; the client's
  CPU (100 % = one processor):

  | Candidate | Firefox | W | CPU | Chromium | W | CPU |
  |---|---|---|---|---|---|---|
  | none | 11.9 / 14.7, 12.4 / 16.1 | 3.9 | 11 % | 14.8 / 20.2, 14.1 / 21.7 | 3.0 | 9 % |
  | `spin:1` | **6.3 / 7.6, 6.4 / 7.3** | 22.5 | 106 % | **9.7 / 14.4, 9.3 / 11.9** | 19.5 | 105 % |
  | `spin:2` | 6.9 / 7.9, 6.5 / 7.7 | 34 | 206 % | 9.7 / 14.5, 9.9 / 13.9 | 30.5 | 205 % |
  | `duty:1000:2000` | **6.2 / 7.8, 6.3 / 7.5** | 12.8 | 56 % | **9.2 / 13.8, 9.4 / 12.5** | 14.8 | 55 % |
  | `duty:200:1000` | 12.4 / 14.8, 12.6 / 15.9 | 4.8 | 31 % | 16.0 / 21.2, 15.3 / 21.9 | 4.0 | 31 % |
  | `tick:1000` | 12.3 / 15.6, 12.3 / 16.2 | 4.4 | 14 % | 15.0 / 20.5, 14.8 / 21.6 | 4.2 | 13 % |
  | `tick:250` | 12.3 / 15.2, 12.4 / 15.7 | 4.5 | 15 % | 14.3 / 23.8, 15.3 / 20.5 | 3.8 | 16 % |
  | `audio` | 11.8 / 13.9, 11.1 / 13.3 | 4.5 | 15 % | 15.1 / 21.1, 14.5 / 18.6 | 3.6 | 11 % |
  | `worklet` | 12.0 / 14.4, 11.6 / 14.2 | 4.3 | 16 % | 15.1 / 20.5, 14.4 / 20.0 | 3.5 | 13 % |
  | `mainping:1000` | 12.8 / 15.1, 12.9 / 15.9 | 4.4 | 32 % | 16.3 / 21.4, 15.1 / 19.4 | 3.9 | 35 % |
  | `mainping:250` | 12.2 / 15.3, 12.7 / 15.6 | 4.7 | 44 % | 16.3 / 20.8, 15.7 / 22.7 | 3.9 | 46 % |

  tt++ through MMapper in the series: 7.2 / 11.9, 7.9 / 11.8.
- **Verdict (before review):**
  - **Only real busy time helps, and it is all or nothing.** One worker
    busy all the time or half the time gives the whole of the
    `performance` profile's gain (Firefox 6.2–6.4 against 5.9 on `perf`;
    Chromium 9.2–9.7 against 8.8). A fifth of the time gives nothing.
    Prediction for `spin:1` 3–5 ms: too low (6); `duty` 50 % 2–4: too low
    (6); `duty` 20 % 1–3: wrong (0); a second spinner adds nothing (as
    predicted).
  - **Waking often is worth nothing:** timers at 1 and 4 kHz, a live
    audio thread, pings to the main thread (0–0.5 ms later, if
    anything). Predictions of 0–1 right; `mainping` 1–3 wrong. (`audio`
    in Firefox 11.1–11.8 against 11.9–12.4: at most 0.5 ms, not shown.)
  - **The price is far above the profile's:** +9 W (half busy) to +19 W
    (one spinner) against the profile's +1 to +2.5 W for the same text.
    A page that is busy all the time is not an offer to make a player.
  - Why a busy worker on one processor makes the reply's threads on
    others fast is not shown (the frequency is set per core; a shared
    floor, or the scheduler, are guesses).
- **Next (M13):** where the threshold is between a fifth and a half and
  whether the period matters; and being busy only around activity
  (`burst`): from a key or Enter until the reply, and for some hundred
  ms after each message, so that a fight's lines and a command's reply
  find the machine awake while a page at rest costs nothing.

### M13, 2026-12-05: the threshold, and busy only around activity

- **Trial build:** `trial/94` 6717581c: `burst:<triggers>:<hold ms>[:B:P]`,
  one worker that sleeps (no timer) until a trigger (`key`, `enter`,
  `msg` = a WebSocket message, `send`) and is then busy until the hold
  after the last trigger.
- **M13a,** unprompted text, Firefox and Chromium, two rounds of 80:
  none; `duty` 300, 400, 500 of 1000 µs and 5000 of 10000;
  `burst:msg:100`, `:300`, `:700` (the bench sends every 300–600 ms, so
  700 is busy without a break, 300 has ended 0–300 ms before most
  replies and 100 200–500 ms before every reply).
- **M13b,** after a command (the key 45 ± 15 ms before the reply),
  Firefox, `frame_rate` 0 and Chromium: none; `burst:key:300`;
  `burst:enter:300`; `burst:key:300:1000:2000`; `spin:1` as the
  reference.
- **Predictions:**
  - Threshold: 30 % nothing; 40 % in between or unsteady; 50 % at a
    1 ms period the whole gain, and the same at a 10 ms period.
  - `burst:msg:700`: the whole gain (6 ms), at spin's watts.
    `burst:msg:300`: 0–2 ms in the typical (the machine falls asleep
    again within some ten ms, so only replies inside the hold gain; they
    are few). `burst:msg:100`: nothing.
  - `burst:key:300` and `burst:enter:300`: `frame_rate` 0 after a
    command 14 → 7–8, Chromium 22 → 13–15, default Firefox 25 → 21–22
    (its wait for the screen's refresh stays), as `spin:1` within 1 ms;
    the half-busy variant the same. In the bench (a command every half
    second) the price is near spin's; in play it is 0.3 s of one
    processor per command.
- **Runs:** M13a 34 × 80 sends 15:05–15:43, M13b 34 × 80 15:43–16:22,
  at rest, none invalid. Raw: `s94/m13a.txt`, `m13b.txt`, dumps, `-r7`.
- **M13a,** unprompted text, median / p90 ms; W; the client's CPU:

  | Candidate | Firefox | W | CPU | Chromium | W | CPU |
  |---|---|---|---|---|---|---|
  | none | 11.6 / 14.3, 12.0 / 16.3 | 3.9 | 11 % | 14.4 / 18.8, 13.9 / 20.9 | 3.3 | 8 % |
  | `duty:300:1000` | 12.1 / 14.5, 12.1 / 14.6 | 4.9 | 40 % | 12.4 / 18.2, 13.8 / 17.7 | 5.1 | 39 % |
  | `duty:400:1000` | **6.0 / 8.0, 6.5 / 11.2** | 11.5 | 47 % | **9.2 / 12.5, 9.2 / 13.8** | 12.9 | 46 % |
  | `duty:500:1000` | 6.3 / 7.8, 6.5 / 7.6 | 13.7 | 56 % | 9.4 / 12.9, 9.1 / 13.8 | 15 | 55 % |
  | `duty:5000:10000` | 6.4 / 8.3, 6.5 / 7.5 | 12.9 | 57 % | 9.2 / 14.7, 9.2 / 12.9 | 14.8 | 55 % |
  | `burst:msg:100` | 10.4 / 11.8, 10.3 / 12.3 | 7.7 | 32 % | 13.1 / 16.2, 13.5 / 18.4 | 7.5 | 29 % |
  | `burst:msg:300` | 10.1 / 12.0, 10.6 / 12.5 | 15.8 | 73 % | 13.3 / 17.8, 13.3 / 16.3 | 15.4 | 72 % |
  | `burst:msg:700` | 6.5 / 7.9, 6.4 / 7.2 | 22 | 105 % | 9.4 / 11.8, 9.4 / 13.4 | 19.8 | 104 % |

- **M13b,** plain text after a command (S2), median / p90 ms:

  | Candidate | Firefox | `frame_rate` 0 | Chromium | W | CPU |
  |---|---|---|---|---|---|
  | none | 25.0 / 35.6, 25.3 / 35.8 | 13.7 / 16.5, 13.8 / 16.0 | 22.5 / 33.4, 22.1 / 35.0 | 4–5 | 15 % |
  | `burst:key:300` | 21.7 / 33.7, 22.6 / 31.7 | **6.5 / 7.5, 6.5 / 7.3** | **13.3 / 24.0, 13.3 / 24.7** | 15 | 70 % |
  | `burst:enter:300` | 21.0 / 33.5, 20.9 / 29.0 | 6.6 / 7.6, 6.5 / 7.4 | 12.8 / 25.2, 12.9 / 23.1 | 15 | 68 % |
  | `burst:key:300:1000:2000` | 20.7 / 30.2, 21.8 / 33.4 | 6.6 / 8.3, 6.6 / 8.1 | 13.9 / 25.5, 14.1 / 24.7 | 10 | 41 % |
  | `spin:1` | 21.3 / 34.3, 21.6 / 31.8 | 6.6 / 7.5, 6.4 / 7.3 | 13.8 / 24.5, 13.5 / 26.6 | 20–23 | 109 % |

  tt++ through MMapper: unprompted 7.8, 6.4, 8.8, 7.7 / 11.6–12.5; after
  a command 8.1 / 12.7, 9.3 / 12.5. (W and CPU are the bench's, with a
  command every half second: the worker is busy 0.3 s of every 0.45.)
- **Verdict (before review):**
  - **The threshold is sharp:** a worker busy 40 % of one processor (by
    the client's CPU reading) gives nothing, 46 % gives everything.
    The period (1 or 10 ms) does not matter. Predicted.
  - **The machine falls asleep again at once.** Busy until 0–300 ms or
    200–500 ms before the reply leaves 1.5 ms of the 6 (Firefox
    10.1–10.6, Chromium 13.1–13.5); only being busy when the reply comes
    gives the rest. Predicted (0–2).
  - **Busy from the key until the reply gives the whole gain after a
    command:** `frame_rate` 0 13.7 → 6.5 (tt++ through MMapper 8–9: now
    ahead of it), Chromium 22.3 → 13 (4–5 behind tt++), default Firefox
    25 → 21–22 (its wait for the refresh stays: lead 4). 45 ms is enough
    to wake the machine; Enter alone as trigger is as good as any key;
    half busy is as good as fully busy. As predicted.
  - **What it costs in play:** 0.3 s at half a processor (+9 W) is about
    3 J per command; a command every two seconds would be +1.4 W, at
    rest nothing. Ending the burst when the reply has come would lower
    it (not tried). Unprompted text cannot be foreseen: there only the
    continuous half-busy worker helps (+9 W).
  - **A look at the frequencies** (cpufreq's `scaling_cur_freq`, six
    samples half a second apart): at rest every processor reads 400 MHz
    (the highest 0.9–1.8 GHz); with one half-busy loop one reads
    3.2–4.6 GHz and the median stays 400. So the others' own frequency
    is not seen to rise. A guess that fits: the shared part (ring and
    cache; `intel_uncore_frequency` 0.4–4 GHz) follows the fastest core.
    Its current value needs root to read. Not shown.

### M14, 2026-12-05: after a command in default Firefox (lead 4)

- **What is written between the key and the reply** (code survey by the
  trial agent, `main`): a macro key writes one thing, the command's echo
  row in the output pane (`src/ui/output-pane.ts:438`, drawn in a
  rAF). Enter writes the same echo, sets the input line again with the
  text selected (the default; the selection paints) and moves or hides
  the caret in a rAF. Nothing else listens to a sent command with a DOM
  write (the map worker is told; a move command's effect on the map
  before the reply was not checked).
- **Trial flags** (`trial/94` 12553155): `defer-send-paint` holds every
  such write until the next WebSocket message has been handled (so it
  goes out in the reply's paint), 250 ms at most, or the next key;
  `defer-echo` and `defer-line` hold one part each.
- **A new scene, `k`:** one bound key sends `l` (the bench presses
  Ctrl+F8, which the page sees as Ctrl+Escape, bound by a `#macro` in
  the stored profile), as numpad walking does: nothing is typed.
  A smoke run of ten: 26.6 ms without, 13.5 with `defer-send-paint`.
- **Blocks:** M14a default Firefox, scenes `c` (typed `l`, Enter) and
  `k`, five states: none, `defer-send-paint`, `defer-echo`,
  `defer-line`, `defer-send-paint` with `burst:key:300:1000:2000`.
  M14b `frame_rate` 0 and Chromium: none, `defer-send-paint`, and with
  the burst. Two rounds of 80, tt++ through MMapper in each.
- **Predictions:**
  - Default Firefox, macro key: none 24–26 (the echo's paint puts the
    compositor on the screen's rhythm, as Enter does); with
    `defer-send-paint` or `defer-echo` 12–13 (the still page's figure:
    nothing painted before the reply); `defer-line` as none; with the
    burst too 6–7.
  - Default Firefox, typed: no state helps (24–26; with the burst
    20–22): the typed letter's own paint comes a few ms before Enter.
  - `frame_rate` 0: `defer` changes nothing (13.7; 6.5 with the burst)
    in either scene.
  - Chromium: its 8 ms between unprompted (14) and after a command (22)
    may be the echo's frame in the way: macro key with `defer` 14–16,
    with the burst 9–10; typed 20–22.
- **Runs:** M14a 24 × 80 16:36–17:03, M14b 28 × 80 17:03–17:35, at rest,
  none invalid; every macro run shows 80 macros run and, with the flag,
  80 writes held and 80 let go by the reply (typed: 160 and 160).
- **Result,** plain text after a command (S2), median / p90 ms:

  | State | Firefox, typed | Firefox, macro key | `frame_rate` 0, typed | `frame_rate` 0, macro | Chromium, typed | Chromium, macro |
  |---|---|---|---|---|---|---|
  | none | 25.3 / 32.6, 25.1 / 33.9 | 24.2 / 31.5, 21.0 / 30.0 | 13.6 / 16.9, 13.3 / 16.6 | 12.7 / 16.3, 14.3 / 16.5 | 24.2 / 35.6, 21.0 / 34.1 | 22.3 / 32.6, 22.9 / 34.8 |
  | `defer-send-paint` | 22.5 / 30.9, 21.2 / 30.6 | **12.6 / 16.8, 13.0 / 16.2** | 15.0 / 17.1, 14.0 / 16.4 | 12.9 / 16.2, 13.5 / 16.1 | 20.0 / 31.2, 18.7 / 29.7 | **17.0 / 22.3, 17.0 / 25.8** |
  | `defer-echo` | 26.0 / 35.2, 26.9 / 36.4 | 12.6 / 17.2, 12.9 / 16.6 | | | | |
  | `defer-line` | 23.5 / 34.2, 26.5 / 35.8 | 22.2 / 30.1, 23.1 / 31.7 | | | | |
  | `defer-send-paint` + burst on a key | **14.8 / 22.6, 14.2 / 22.4** | **7.1 / 9.9, 6.9 / 10.0** | 7.0 / 8.6, 7.1 / 9.3 | 6.8 / 8.5, 7.0 / 8.9 | 11.7 / 22.1, 10.9 / 20.5 | 9.7 / 15.4, 10.1 / 16.7 |

  tt++ through MMapper after a command: 7.9, 7.7, 8.9, 8.4 / 12.4–12.9.
- **Verdict (before review):**
  - **A macro key in default Firefox: 21–24 → 12.6–13.0** when the echo
    waits for the reply's paint (slow tenth 30–31 → 16–17): the still
    page's figure, as predicted. The echo alone is the paint that
    matters there. With the burst too: **7.0 / 10**, ahead of tt++
    through MMapper (7.7–8.9 / 12.4–12.9).
  - **Typed in default Firefox:** the deferral alone gives 3–4 ms
    (21.2–22.5 against 25; predicted none), and neither part alone
    gives anything. With the burst 14.2–14.8 / 22.5 (predicted 20–22:
    too high); the burst alone gave 21–22 in M13b. So the two together
    do what neither does alone: 25 → 14.5.
  - `frame_rate` 0: the deferral changes nothing, as predicted.
  - **Chromium gains too:** macro key 22.6 → 17.0 (slow tenth 33 → 24),
    with the burst 9.9 / 16; typed 22.6 → 19.4, with the burst 11.3.
    Predicted 14–16 for the macro key: 1–3 ms too low.
  - The price of the deferral is on the screen: the echo of the
    player's own command appears with the reply, not at the key (after
    250 ms at the latest in the trial). On a round trip of 50 ms that is
    50 ms. The owner's decision.

### M15, 2026-12-05: the weather (lead 5)

> **Corrected after review (M19 below):** the weather-on figures here
> are by rule S3, which took a commit that does not hold the text.
> Read them with M19's table; the weather-off figures stand.

- **How its rate is set** (code survey, `main`): the weather's worker
  runs its own rAF at the fastest busy module's rate: 3 a second on a
  settled clear day, 12 slow, 30 rain, 60 for birds and insects
  (`daylife.ts:52`), a shooting star, snow, lightning. **Any message
  from the page to the worker lifts the loop to 12 a second at once**
  (`src/weather/worker/engine.ts:476`) until the next draw: probably
  the "7–10 a second while replies come" of stage 93 (every Char.Vitals
  is passed on). Its two canvases are placeholders of the worker's
  OffscreenCanvas, as the map's was.
- **Trial flags:** `wx-cap:N` (never more than N pictures a second;
  motion keeps real time), `wx-hold:MS` (no picture within MS ms after
  a WebSocket message or a key).
- **Block:** weather on (clear day), unprompted text, Firefox,
  `frame_rate` 0, Chromium; states none, weather off, `wx-cap:3`,
  `wx-cap:1`, `wx-hold:400` (in the bench, a reply every 300–600 ms,
  that is a weather that hardly draws at all: the most there is to
  gain). Two rounds of 80. Read with rule S3 (3.6 ms; Chromium 3.8).
- **Predictions (S3):**
  - Firefox: none 14.5–15 / 26–28; off 12 / 15; `wx-cap:3` 13.5–14.5 /
    24–27 (three pictures a second still leave it on the screen's rhythm
    60 % of the time); `wx-cap:1` 12.5–13 / 20–26; `wx-hold:400`
    12–12.5 / 15–16.
  - `frame_rate` 0: none 9.5–10; `wx-cap:3` 10.5–11.5; `wx-cap:1` and
    `wx-hold` 11.5–12 (the less it draws the less it keeps the machine
    awake).
  - Chromium: all within 1 ms of 14.5.
- **Runs:** 32 × 80 sends, 17:31–18:07, at rest, none invalid. Raw:
  `s94/m15.txt`, `m15/`; rule S3 in `m15-s3.txt` (`r7text.mjs --delta
  3.6`, Chromium 3.8).
- **Result,** unprompted text, weather on (clear day) but for "off",
  S3, median / p90 ms; package W:

  | State | Firefox | W | `frame_rate` 0 | W | Chromium | W |
  |---|---|---|---|---|---|---|
  | weather on | 13.3 / 27.6, 13.2 / 30.2 | 4.8 | 9.7 / 11.9, 9.7 / 11.6 | 6.6 | 14.2 / 19.4, 13.5 / 19.5 | 3.5 |
  | weather off | 12.1 / 15.7, 12.2 / 17.6 | 3.7 | 12.1 / 14.4, 12.1 / 13.8 | 3.7 | 14.7 / 19.8, 14.2 / 20.0 | 3.0 |
  | `wx-cap:3` | 16.1 / 28.9, 15.9 / 28.3 | 4.9 | 9.6 / 12.2, 9.6 / 11.8 | 5.0 | 13.4 / 18.7, 13.5 / 19.1 | 3.4 |
  | `wx-cap:1` | **10.2 / 21.5, 10.0 / 21.8** | 4.5 | 9.9 / 13.3, 10.1 / 13.1 | 4.3 | 13.7 / 19.9, 13.7 / 18.5 | 3.2 |
  | `wx-hold:400` | 11.6 / 26.9, 21.1 / 29.9 | 4.9 | 9.9 / 11.5, 9.9 / 12.0 | 4.6 | 14.0 / 23.6, 13.7 / 18.5 | 3.6 |

- **Verdict (before review):**
  - **`wx-hold:400` was a bad probe:** the weather still drew 2 pictures
    a second in the gaps (87 frames in the sends), just before the next
    reply. Its two Firefox runs differ by 9 ms. Not used.
  - **Three pictures a second is the worst rate for default Firefox**
    (16 / 28.5; the page as it is 13.3 / 28–30): prediction 13.5–14.5
    too low. One a second is the best: **10.1 / 21.6, 2 ms sooner in the
    typical than with the weather off** (prediction 12.5–13: wrong), the
    slow tenth between off (16–17) and on (28–30).
  - **With `frame_rate` 0 the weather's 2.3 ms does not depend on how
    much it draws** (9.6–10.1 at 3 and at 1 picture a second, against
    12.1 off; predicted to shrink: wrong), and at one picture a second
    it costs +0.6 W, not +2.9. So what keeps the path warm is not the
    pictures and not busy time (the CPU is 15 % against 11): something
    the weather's worker does without presenting. Its rAF loop is the
    first suspect; timers and pings to workers gave nothing in M12.
  - Chromium: all states within 1 ms (13.4–14.7), as predicted.
- **Next (M16):** a worker with a bare rAF loop and no weather
  (`rafworker`, with and without a canvas, drawing or not), and the
  weather at one picture every five seconds.

### M16, 2026-12-05: what in the weather's worker keeps the path warm

> **Corrected after review (M19 below):** the weather-on figures here
> are by rule S3, which took a commit that does not hold the text.
> Read them with M19's table; the weather-off figures stand.

- **Facts from the code** (trial agent): the weather draws with 2D
  canvases only. No message goes to its worker per line or per
  Char.Vitals, and the lift to 12 a second on a message lasts one frame:
  the guess under M15 was wrong, and the "7–10 a second" of a quiet sky
  is not explained. `wx-cap` draws the time it skipped in steps of a
  quarter second and presents the last, so at one picture a second the
  worker does about four full-page draws in a row once a second: a
  second suspect beside the rAF loop.
- **Trial flags** (`trial/94` 3d30f3f4), weather off: `rafworker` (a
  worker with a bare rAF loop, 60 callbacks a second, no canvas);
  `rafworker:canvas` (it also owns the OffscreenCanvas of an invisible
  1 px placeholder, never drawn); `rafworker:draw` (one pixel drawn into
  that per frame); `rafworker:own` (a 64 px canvas of its own, drawn
  into per frame, shown nowhere). And the weather on at `wx-cap:1` and
  `wx-cap:0.2` (a picture every five seconds).
- **Block:** unprompted text, Firefox and `frame_rate` 0 with all seven
  states and none; Chromium none, `rafworker`, `rafworker:own`. Two
  rounds of 80. Rule S3.
- **Predictions:** the rAF loop is it: every `rafworker` state gives
  Firefox 10–10.5 / 15–16 and `frame_rate` 0 9.7–10.2 (2 ms, and no
  slow tenth because nothing paints), at under +1 W; `wx-cap:0.2`
  10 / 15–17 in Firefox; Chromium nothing. The risk: a worker's rAF may
  put default Firefox on the screen's rhythm (then 20 and more).
- **Runs:** M16a 30 × 80 18:27–19:01, M16b 8 × 80 19:01–19:10, at rest,
  none invalid; then a diagnostic of four runs of 40 (`d17`). Rule S3.
- **Result,** unprompted text, median / p90 ms:

  | State | Firefox | `frame_rate` 0 | Chromium |
  |---|---|---|---|
  | none (weather off) | 11.9 / 15.4, 11.8 / 15.7 | 12.2 / 14.7, 12.3 / 14.4 | 14.5 / 19.4, 15.0 / 19.9 |
  | `rafworker` | 11.8 / 14.6, 11.5 / 14.8 | 11.7 / 13.2, 11.8 / 14.9 | 14.0 / 19.8, 14.1 / 19.1 |
  | `rafworker:canvas` | 11.7 / 14.1, 11.6 / 14.8 | 11.9 / 14.3, 11.5 / 13.5 | |
  | `rafworker:draw` | 11.8 / 14.6, 11.8 / 16.6 | 11.7 / 13.7, 11.6 / 13.9 | |
  | `rafworker:own` | 12.1 / 14.5, 11.5 / 14.0 | 11.8 / 13.5, 11.7 / 13.7 | 13.9 / 18.3, 14.6 / 20.3 |
  | weather on, `wx-cap:1` | 10.2 / 28.4, 10.4 / 22.5 | 9.9 / 11.9, 9.8 / 11.8 | |
  | weather on, `wx-cap:0.2` | **10.2 / 14.9, 9.9 / 13.3** | 9.8 / 12.2, 10.1 / 11.8 | |

- **Verdict (before review):**
  - **The rAF loop is not it** (prediction wrong): every `rafworker`
    state is within 0.5 ms of none in all three browsers. Closed.
  - **The weather on and all but still (a picture every five seconds)
    is the best state measured for default Firefox on `balanced`:
    10.0 / 14, 2 ms sooner than with the weather off and without the
    weather's slow tenth** (28–30 as it is, 22–28 at one a second).
  - **Why, as far as the dumps show** (`review/scripts/s94-seq.mjs`):
    with the weather's layers on the page every reply gives two
    commits: one that damages the content area only (below the
    browser's own bar), 10 ms after the reply, and one of the whole
    window 20–25 ms later (10 ms later with `frame_rate` 0). With the
    weather off there is one commit, of the whole window, at 12 ms.
    The page's own DOM mark is no sooner (4.0–4.6 against 3.9 ms), so
    this is not a machine kept awake: the picture leaves 2 ms sooner
    after the same DOM write. A reply of text only (no Char.Vitals)
    gives the same pair, so the second commit is not the vitals'.
  - **The open question for the review:** that the first, content-area
    commit holds the text. For: it follows the text's DOM write by
    5–6 ms in a reply where nothing else changes and the weather draws
    nothing. Against: no pixels were read, and the map's canvas once
    made a first commit without the text (ADR 0190). This also bears on
    stage 93's weather rows (same rule). A screen capture with times
    would settle it; the bench has none.
  - So "the weather makes text sooner" (stage 93) has two parts: its
    layers on the page (2 ms, this block), and with `frame_rate` 0
    nothing more from its drawing (9.6–10.1 at every rate).

### M17, 2026-12-05: the candidates together, every scene (the owner's decision material)

> **Corrected after review (M19 below):** the weather-on figures here
> are by rule S3, which took a commit that does not hold the text.
> Read them with M19's table; the weather-off figures stand.

- **States** on the trial build, profile `balanced`, weather off:
  none; **P** = `defer-send-paint` + `burst:key:300:1000:2000` (the
  echo with the reply; half busy from a key until 0.3 s after it);
  **P+** = P and `duty:500:1000` (half busy all the time).
- **Scenes:** unprompted text (`u`) and room (`m`), typed command with
  text (`c`) and with a room (`cm`), macro key (`k`). none in all five;
  P in `c`, `k`, `cm`; P+ in `u`, `m`, `k`. Firefox, `frame_rate` 0,
  Chromium; tt++ through MMapper in the four terminal scenes. Two rounds
  of 80. Then M17w, default Firefox with the weather on: none (`u`,
  `k`), P (`k`), `wx-cap:0.2` (`u`), `wx-cap:0.2` with P (`k`).
- **Predictions:** the figures of M12–M16 again within 1 ms. New cells:
  a room after a command without anything, `frame_rate` 0 14–16,
  Chromium 22–24; with P: Firefox 14–17, `frame_rate` 0 7–8.5, Chromium
  11–13. P+ unprompted: Firefox and `frame_rate` 0 6.3–7 (text), 7–8
  (room), Chromium 9.5–11. Weather on: macro key with P 8–11 typical
  and a slow tenth over 20 (the sky's pictures); with `wx-cap:0.2` too
  6–7 / 10.
- **Run:** 20:22–22:05, 86 runs, none invalid, profile and brightness
  restored. Data `s94/m17/`, `m17w/`; tables `m17-r7.txt` (S2),
  `m17w-s3.txt` (S3).
- **Result** (median / slow tenth ms, the two rounds; watts are the
  package while the bench sends, 2 commands or lines a second):

  | scene | state | Firefox | `frame_rate` 0 | Chromium | tt++ via MMapper |
  |---|---|---|---|---|---|
  | text, unprompted | none | 11.8 / 13.4–14.0 | 11.9 / 14 | 14.6–14.8 / 20–21 | 7.3–8.9 / 12 |
  | | P+ | 6.2–6.3 / 7.0–7.6 | 6.7–6.8 / 7.7 | 9.1–9.3 / 12–17 | |
  | room, unprompted | none | 12.6–12.8 / 15 | 12.9–13.4 / 16 | 14.6–15.2 / 20–22 | 10.9–11.7 / 16–17 |
  | | P+ | 6.9–7.1 / 8.0–8.5 | 7.8–8.0 / 8.5 | 9.8–9.9 / 13.5–15 | |
  | typed command, text | none | 24.4–25.2 / 34–35 | 12.8–13.2 / 16.7 | 21.4–22.8 / 31–34 | 7.3–9.1 / 12–13 |
  | | P | 14.0–14.3 / 21–22 | 6.9–7.0 / 9.4 | 11.6–12.1 / 19–21 | |
  | typed command, room | none | 22.6–23.1 / 33–34 | 13.8–14.3 / 17.5 | 22.8–23.3 / 34–36 | 11.6–12.9 / 19 |
  | | P | 14.4–14.5 / 21–22 | 7.6 / 9.1 | 12.1–12.2 / 21 | |
  | macro key | none | 22.8–23.4 / 30–31 | 13.2–14.0 / 16.5 | 21.3–21.8 / 33–34 | (as typed) |
  | | P | 6.7–7.0 / 10 | 6.8 / 8.6 | 9.5–9.8 / 14–15 | |
  | | P+ | 6.7 / 7.6–8.0 | 6.8 / 7.6 | 10.2–10.3 / 14 | |

  Watts: none 3.1–5.3; P 9.2–11.0 at two commands a second (the burst
  is on 60–70 % of the time in the bench; in play it is about 3 J per
  command); P+ 13.4–16 unprompted, 18.5–21.8 with keys too (against
  3.1–4.2: +10 W all the time).

  Weather on, default Firefox (S3):

  | scene | state | ms | W |
  |---|---|---|---|
  | text, unprompted | none | 15.2–15.6 / 28–30 | 4.7 |
  | | `wx-cap:0.2` | 9.9–10.0 / 14–20 | 4.4 |
  | macro key | none | 21.3–22.7 / 33 | 5.8 |
  | | P | 7.8–10.2 / 19–21 | 10.8–12.2 |
  | | `wx-cap:0.2` + P | 5.8–6.8 / 13–16 | 10 |
  | tt++ via MMapper, text | | 6.7–7.3 / 12 | 2.7 |

- **Predictions:** all held within 1 ms except: `frame_rate` 0 after a
  command without anything is 13–14, not 14–16; the weather's default
  rate cost unprompted text more this time (15.4 against 13.3 in M15).
- **Reading (before review):**
  - With P+ every scene but one is at or ahead of tt++ through MMapper
    in Firefox and with `frame_rate` 0 (6–8 against 7–13), and
    Chromium is within 1–2 ms of it or ahead. It costs about 10 W for
    as long as the page is open.
  - With P alone (no cost at rest) the macro key is ahead of the
    terminal in all three browsers and the typed command with
    `frame_rate` 0. **The typed command in default Firefox stays at
    14 / 21**: it is the one scene nothing in the page brings to the
    terminal (the caret's and the line's own pictures before the
    reply; `frame_rate` 0 removes it).
  - Unprompted text without P+ is unchanged at 12 (Chromium 14.7):
    nothing found short of continuous busy time or the `performance`
    profile moves it.
  - The weather at its default rates is the worst state for default
    Firefox (15 / 29); slowed to a picture every five seconds on a
    quiet sky it is the best state without extra power (10 / 14–20),
    subject to the review's question on which commit holds the text.

### Chromium: one reply traced (lead 6), 2026-12-05

A separate agent recorded Chrome traces over the sends (the bench's new
`WC_TRACE`; four traces of 39 replies; `s94/crtrace/`, `crtrace2/`;
scripts in `review/scripts/cr/`). Tracing adds about 3 ms, so the
budget is for proportions. Unprompted text, median / slow tenth ms:
reply → the renderer's main thread 1.0 / 1.7; the page's message task
1.35 / 2.5; → BeginMainFrame 0.4 / 1.3; → the output written 5.3 / 7.5
(three rAF callbacks, the flush forcing style 0.75 and layout 2.8 /
4.3 at `scrollTop = scrollHeight`); → commit 2.1–2.7 / 4.1; compositor
and raster 2.5; display compositor 0.6; waiting for the GPU process's
main thread before the swap 1.2 / 6.7; swap → `wl_surface.commit` 1.0.

- **Chromium starts a frame at once when idle** (35 of 39 replies; seen
  in the trace). A reply waits for the 60 Hz tick only when the
  renderer has already used a BeginFrame in the same 16.7 ms: 4 of 39,
  5–12 ms. Causes seen: the native caret's blink, and a BeginFrame the
  display compositor sends about 190 ms after each commit for timing.
- **The rAF does not delay the write** (0.4 ms): stage 93's dead end
  confirmed in the trace.
- **After a typed command** two stages grow: the wait for the tick
  (0.4 → 4.0 median, 15 in the slow tenth: the key, the echo and a
  third, empty frame from a rAF asked in the `selectionchange` handler
  come on consecutive ticks) and the GPU main thread before the swap
  (1.2 → 5.5: one 3456 × 512 tile of the root layer costs 4.5–8.4 ms).
- **The 1 × 18 px commit at rest** is Blink's own caret in the focused
  input (transparent, but it still blinks every 600 ms, a full frame of
  6 ms each time). About 3 % of replies wait a tick for it.
- **Layout in the flush grows with the rows rendered** (0.3–0.6 ms at
  250 objects, 5–7 at 850–900), not with the rows added; a
  micro-benchmark points at the tail chunk's containment (4.2–5.9 ms as
  now, 1.6–2.3 with none).
- **Probes** (untraced, 60 sends, two runs, S2 at 3.8): unprompted
  reference 14.6 / 20.2, 13.8 / 21.2; `will-change: transform` on the
  Character card and the input slot 13.3 / 17.4, 13.0 / 16.2; with
  `caret-animation: manual` too 13.4 / 16.5, 13.6 / 16.6; after a typed
  command reference 23.5 / 38.6, 21.2 / 36.8, both rules **17.6 / 27.9,
  17.5 / 28.0**. `caret-animation: manual` alone removes the caret's
  commits (0 against 1.66 a second) with no latency effect shown.
- **Only the browser can change:** the tick wait after a used
  BeginFrame, the single GPU main thread, the IPC hops (1 ms in, 1 ms
  out), a synchronous flush in the draw (0.55 ms).

### M18, 2026-12-05: Chromium's four page-side candidates

- **Trial flags:** `cr-layers` (own compositor layers for the Character
  card and the input slot), `caret-manual`, `tail-open` (the output's
  tail chunk without containment until it is sealed), `no-selraf` (no
  second caret frame from `selectionchange` after Enter), `cr-all`.
- **Block:** Chromium, unprompted and typed command, six states;
  Firefox none and `cr-all` in both scenes and `tail-open` unprompted
  (nothing may get slower there). Two rounds of 80.
- **Predictions:** Chromium unprompted: `cr-layers` 13–13.5 / 16–18
  (−1 / −4, as the probe); `caret-manual` no change in the typical;
  `tail-open` 12–13 (−1.5 to −2.5); `no-selraf` no change; `cr-all`
  11–12 / 15–16. Typed: `cr-layers` 17–19 / 28; `no-selraf` 20–22;
  `tail-open` 20–21; `cr-all` 14–17 / 25. Firefox: `cr-all` within
  0.5 ms of none in both scenes; `tail-open` 11–12 (its layout is not
  known to grow the same way).
- **Trial build:** `trial/94` cce0b97c. Headless checks by the trial
  agent: `caret-manual`, `no-selraf` and `tail-open` (with an `overflow:
  clip` it needed in Firefox) leave every pixel as it was; **`cr-layers`
  changes 16 133 pixels of the cockpit in Chromium** (where is not
  looked at; none in Firefox). Firefox 161 was not checked for
  `caret-animation` (Playwright's Firefox ignores it).
- **Runs:** M18a 28 × 80 19:32–20:04, M18b 14 × 80 20:04–20:20, at rest,
  none invalid. S2 at 3.8 (Chromium) and 3.6.
- **Result,** median / p90 ms:

  | State | Chromium, unprompted | Chromium, typed command | Firefox, unprompted | Firefox, typed |
  |---|---|---|---|---|
  | none | 14.2 / 20.0, 14.5 / 20.4 | 23.0 / 34.9, 21.3 / 33.7 | 12.1 / 16.3, 12.0 / 14.5 | 24.9 / 33.3, 23.9 / 34.0 |
  | `cr-layers` | **13.4 / 18.5, 13.0 / 16.4** | 17.4 / 27.2, 20.4 / 31.5 | | |
  | `caret-manual` | 14.2 / 19.5, 14.5 / 19.6 | 19.4 / 32.8, 22.2 / 36.0 | | |
  | `tail-open` | 14.5 / 22.5, 14.2 / 19.3 | 22.7 / 36.1, 22.6 / 35.1 | 11.6 / 14.5, 12.2 / 15.6 | |
  | `no-selraf` | 14.3 / 19.5, 14.3 / 19.9 | 25.4 / 36.3, 22.1 / 31.7 | | |
  | `cr-all` | 13.5 / 16.9, 13.4 / 15.6 | 19.0 / 31.3, 19.9 / 30.4 | 12.1 / 15.3, 11.9 / 15.8 | 25.5 / 35.7, 24.8 / 35.3 |

- **Verdict (before review):**
  - **`cr-layers`: about 1 ms in the typical and 2–4 in the slow tenth
    for unprompted text in Chromium** (as predicted); after a typed
    command 17.4 and 20.4 against 21.3–23.0, a gain of 1–5 ms that two
    runs do not pin down (the probe's 17.5 did not repeat with `cr-all`:
    19.0–19.9). It is not free of looks (the pixels above), so it is
    not built without a look at what changed.
  - **`tail-open`: nothing** in either browser (predicted −1.5 to
    −2.5: wrong; the micro-benchmark does not carry to the page).
    **`no-selraf`: nothing. `caret-manual`: nothing in the latency**
    (all as none within the spread between two runs). Closed as
    latency levers.
  - `caret-manual` still removes Chromium's 1.7 commits a second at
    rest (the trace agent's probe: 0 against 1.66), which is what ADR
    0191 wanted for a page at rest: worth building for that alone.
  - Firefox: nothing slower with all four (12.0 against 12.05; 25.2
    against 24.4 after a command, inside the spread).

### M19, 2026-12-05: which commit holds the text with the weather on (the review's F1)

The review (`notes/research/latency/review/r5-method.md`, F1) found
that with the weather on every reply has exactly one whole-window
commit, 33–35 ms after the reply when the sky is capped, and that the
content-area commit at 10 ms may be the canvases' early composite (ADR
0190's mechanism), not the text. Its two checks, default Firefox,
weather on with `wx-cap:0.2`, unprompted text, 80 replies each, about
7 minutes:

- `strip+`: the weather's two canvases narrowed to 8 px at the right
  edge (`WC_CSS`), off the output pane.
- `ap+`: `dom.send_after_paint_to_content`, so the bench's
  `MozAfterPaint` listener records the page's paint events; weather
  off with the pref as the control of the readout.
- **Prediction** (written before the run): the text is in the
  whole-window commit. With the strip the early commit's damage no
  longer reaches the pane (or the commit is gone) and S3 reads 30–35;
  the paint event covering the pane falls after the whole-window
  commit, and with the weather off after the 12 ms one.

- **Run:** 22:08–22:14, 6 runs of 80, none invalid. Rule W = the first
  whole-window commit at least 3.6 ms after the DOM mark
  (`review/scripts/r5/wrule.mjs`).

  | State | S3 | rule W |
  |---|---|---|
  | weather off | 12.0 / 14.4 | 12.0 / 14.5 |
  | weather off, paint pref | 11.7 / 14.8 | 11.6 / 14.8 |
  | `wx-cap:0.2` | 9.9 / 14.5 | 33.9 / 38.6 |
  | `wx-cap:0.2`, paint pref | 10.0 / 18.7 | 31.4 / 38.0 |
  | `wx-cap:0.2`, canvases in the strip | **33.1 / 37.0** | 33.1 / 37.0 |

- **Verdict: the prediction held; the text is in the whole-window
  commit.** With the canvases off the pane no commit touches the pane
  until 33 ms. The early commit is the canvases' own composite. The
  paint pref gave no events (`marks.paint` empty): no second readout.
- **What this overturns** (rule S3 took the early commit):
  - Default Firefox with the weather on shows unprompted text at
    **23–24 / 32–34**, not 13–15 (M15, M17w); with the sky capped it is
    later, not sooner (30–35): a cold compositor each time. "The best
    state", "the layers give 2 ms" and "three a second is the worst
    rate" in M15–M17 are withdrawn. Nothing about capping is built.
  - With `frame_rate` 0 the weather costs 8–9 ms (19.7–21.1 against
    12), it does not help.
  - Macro key with P, weather on: 14.9–15.3 / 23–24, not 7.8–10.2.
  - Stage 93's reviewed weather rows (r4) are 5–10 ms too low in
    Firefox; the review lists them. The report's data must follow.
  - The weather-off rows of both stages are not affected (one covering
    commit per reply).
  - So the default page (weather on) pays the delay ADR 0190 removed
    for the map: about 11 ms of every reply in default Firefox. Next:
    the weather's frames through the page (`wx-page`, M20).

### The method review (r5), 2026-12-05

`notes/research/latency/review/r5-method.md`; the reviewer's scripts in
`review/scripts/r5/`. Verdicts: M11 holds (deep idle is shown not to be
it; "frequency" is by elimination). M12/M13 hold: the threshold is a
worker busy 30–40 % by the run's CPU column (my "45 % of a core"
counted the page's own work); 2.5 J per command measured for a one-key
command. M14 holds (one paint carries echo and reply). M18 holds. No
invalid run, no drift, no order effect. Corrections taken:

- **F1, the weather:** above (M19).
- **F2, isolation:** every trial run was on a cross-origin isolated
  page (`vite preview`); the deployed site is not, and there the
  worker sleeps by `setTimeout`, not `Atomics.wait`. P and P+ are not
  shown for the site until that path is measured (M20).
- **F3, M17's reading:** against tt++ through MMapper pooled over the
  day's runs (7.8 text, 8.4 after a command; one run of 80 is
  ±1.5 ms): with P the macro key is ahead in Firefox and `frame_rate`
  0 only (Chromium 1–1.5 behind); default Firefox is behind in both
  typed scenes (text 14 against 8.4, room 14.5 against 11.6–12.9);
  Chromium is 3–4 behind after a typed command, 2 behind on the macro
  key with P+, 1.4 behind for unprompted text, level or ahead for
  rooms. The table is for the weather off.
- Smaller: M11's `bal` rows drew 2.4–4.6 W; Mudlet is 0.9 ms later
  with `bal-c1`; block times in this log are the plan's, off by up to
  20 minutes; two M14a runs had 2 W of other load.

### M20, 2026-12-05: the weather's frames through the page; the keep-awake on a page that is not isolated

Trial build `trial/94` 456753b8.

- **M20a, `wx-page`:** the weather's worker draws on canvases of its
  own and posts each frame to the page, which shows it on ordinary
  canvases (`bitmaprenderer`; `wx-page:2d` by `drawImage`;
  `wx-page:still` posts nothing while the sky is settled). No
  placeholder canvases, as ADR 0190 for the map. Headless: the picture
  differs from the default no more than two default runs do (the sky
  moves); main thread 0.04 ms a frame in Firefox (`2d` 1 ms).
  Weather on, three browsers, unprompted text: none, `wx-page`,
  `wx-page:still`, `wx-page:2d`, weather off; typed command: none,
  `wx-page`. Two rounds of 80, about 50 minutes. Rule S3, with rule W
  beside it for Firefox.
- **Predictions:** default Firefox unprompted: none 23–24 / 32–34 by
  rule W (13–15 by S3); `wx-page` and `:2d` 12–14 with a slow tenth of
  16–22 (the sky's pictures now and then put the compositor on the
  tick); `:still` 12 / 15 as with the weather off; S3 and rule W agree
  in all three. `frame_rate` 0: 20–21 → 10–12. Chromium: within 1 ms
  of none. Typed command, Firefox: none 26–28 by rule W, `wx-page`
  24–25 (as the weather off).
- **M20b, not isolated (`NOISO=1`: the preview without COOP/COEP, as
  the deployed site):** weather off, three browsers; unprompted none
  and `duty:1000:2000`; macro key and typed command, none and P. The
  worker sleeps by `Atomics.wait` on a shared wasm memory of its own.
  Two rounds of 80, about 45 minutes.
- **Predictions:** as on the isolated page within 1 ms (M17) if the
  busy share holds with Firefox's 1 ms clock; if it does not, Firefox
  shows no gain and Chromium the full one.

- **Runs:** M20a 22:34–23:20, M20b 23:20–00:01, 86 runs, none
  invalid, profile and brightness restored. `s94/m20a/`, `m20b/`;
  tables `m20a-s3.txt` (rule W by `r5/wrule.mjs`), `m20b-r7.txt`.
- **M20b, result: the predictions held.** Every browser run read
  `crossOriginIsolated: false`. Median / slow tenth, two rounds:

  | scene | state | Firefox | `frame_rate` 0 | Chromium |
  |---|---|---|---|---|
  | text, unprompted | none | 11.8–12.0 / 14–15 | 11.7–11.9 / 14 | 14.2 / 21 |
  | | `duty:1000:2000` | 6.3–6.4 / 7.5 | 6.5–6.8 / 7.7 | 9.4–9.6 / 13–14 |
  | macro key | none | 23.1–23.3 / 30–31 | 13.3 / 17 | 21.4–22.6 / 32–33 |
  | | P | 7.0 / 10 | 6.7–6.8 / 9–10 | 10.1–10.2 / 14 |
  | typed command | none | 25.0–26.2 / 32 | 12.8–13.0 / 16 | 21.7–22.8 / 35–37 |
  | | P | 14.3–15.6 / 22.5 | 7.0–7.2 / 8.5 | 11.4–13.0 / 20–23 |

  tt++ through MMapper in the block: text 6.5–8.1, after a command
  8.3–8.4. Watts as on the isolated page (P 9–10 at two commands a
  second, the continuous worker 13–14.5). **The review's F2 is
  answered: the keep-awake works on a page served as the site is.**
- **M20a, result: the prediction held only for a quiet sky.** The
  sky's own activity differed widely between runs (45 to 1,676 weather
  frames in a run of 55 s: the "clear day" has spells of 30–60
  pictures a second), which the block did not control. By rule W,
  median / slow tenth:

  | default Firefox, unprompted | ms | weather frames | CPU | W |
  |---|---|---|---|---|
  | weather off | 12.0–12.4 / 14.5 | – | 11 % | 3.8 |
  | weather on, as it is | 20.9 / 31, 24.2 / 30 | | 31 %, 18 % | 6.6, 4.7 |
  | `wx-page:still` | 14.6 / 18.7, 14.7 / 19.4 | 166 | 16 % | 4.5–4.7 |
  | `wx-page`, quiet sky | 16.0 / 30 | 278 | 21 % | 5.5 |
  | `wx-page`, busy sky | 26.3 / 35 | 1,560 | 83 % | 16.4 |
  | `wx-page:2d` | 20.1 / 29, 24.1 / 35 | 800–1,600 | 41–67 % | 10.5–15.5 |

  `frame_rate` 0, unprompted: weather off 12.1–12.3; as it is
  20.1–20.7; `wx-page` 14.5; `:still` 14.3–14.7; `:2d` 11.7–11.9.
  After a typed command: default Firefox 25.4 as it is, 26–27 with
  `wx-page` (the weather off: 24–25); `frame_rate` 0 17.5–18.6 →
  11.5–15.0. Chromium: 13.3–16.3 as it is, 14.0–15.2 with `wx-page`
  in runs with a quiet sky, 25 in two runs where a variant met a busy
  sky (66 % CPU).
- **Reading (not reviewed; two runs a cell and an uncontrolled sky):**
  - On a quiet sky the weather's frames through the page take default
    Firefox from 21–24 to 14.6–16 and `frame_rate` 0 from 20 to
    12–14.5, at the same power: most of the 11 ms the weather costs,
    not all (2.5 ms remain against the weather off).
  - On a busy sky posting two page-sized pictures 30–60 times a second
    costs up to +10 W and the text is no sooner (26; Chromium 25
    against 15). As written the candidate is not fit to build.
  - **Not built.** It needs: a sky the bench controls (a seeded quiet
    and a seeded busy spell); a cheaper path for busy spells (frames
    only for the layer that changed, a smaller picture, or the
    placeholder kept while the sky is busy and the page path when it
    is quiet); then a block with a review. This is the stage's largest
    open gain for the default page.

## Tasks

- [x] Plan the blocks, write predictions (per block, in the log below)
- [x] Lead 1: the mechanism (M11) and the page's keep-awake (M12, M13,
      M20b on a page that is not isolated)
- [x] Lead 3: the target under `performance` (M11)
- [x] Lead 4: after a command in default Firefox (M14, M17): a macro
      key reaches the terminal; a typed command does not (14 / 21)
- [x] Lead 5: the weather (M15–M17w corrected by M19; M20a): it costs
      default Firefox 11 ms, not 3; the cure is tried, not ready
- [x] Lead 6: Chromium (trace, M18)
- [ ] Leads 7–8 (the panes' 3 ms, the group bars, the upstream report):
      not touched
- [x] Method review (`review/r5-method.md`), its three corrections taken
- [x] Built: `caret-animation: manual` (ADR 0193). Nothing else: the
      rest is visible (the owner's decisions below) or not ready
- [x] The report's Firefox weather rows corrected (rule W); the built
      client's own figures have not moved, so no new final series

## Where the text stands after this stage

Profile `balanced`, median ms, by the corrected rules. tt++ through
MMapper: text 7.8, after a command 8.4, a room 11–12.

| scene | Firefox | `frame_rate` 0 | Chromium |
|---|---|---|---|
| text, unprompted, weather off | 12 | 12 | 14.5 |
| text, unprompted, weather on (the default) | 21–24 | 20 | 13–16 |
| room, unprompted, weather off | 12.7 | 13 | 15 |
| typed command, weather off | 24–25 | 13 | 22 |
| macro key, weather off | 23 | 13.5 | 21.5 |

Nothing built in this stage moves these (the one thing built is for a
page at rest). What would, and what each costs:

| lever | gives | costs | state |
|---|---|---|---|
| the laptop's `performance` profile | every scene: Firefox text 12 → 5.9, Chromium 14.5 → 8.8 | 1–2.5 W | the player's own setting; a line in the help |
| busy from a key until 0.3 s after it | macro key and typed command: `frame_rate` 0 13 → 7, Chromium 22 → 12, Firefox typed 25 → 14 | about 3 J a command | owner's decision |
| the echo painted with the reply | Firefox macro key 23 → 12.8 (with the burst 7) | the echo is not seen until the reply (250 ms at most) | owner's decision |
| a worker half busy all the time | unprompted text: Firefox 12 → 6.3, Chromium 14.5 → 9.3 | about 10 W while the page is open | owner's decision |
| the weather off | default Firefox 21–24 → 12 | no weather | a setting today |
| the weather's frames through the page | default Firefox 21–24 → 15 on a quiet sky | +10 W on a busy sky as tried | not ready (M20a) |
| own layers in Chromium | 1 ms, slow tenth 2–4 | pixels change (not looked at) | owner's decision after a look |

## Test guide (owner)

One thing was built, and it has nothing to see: in Chromium the hidden
text caret of the command line no longer blinks (ADR 0193).

1. Open the client in Chromium, connect or use `?replay`, type and
   edit a command: the caret (ours) looks and moves as before, in
   every caret style you use, and on the phone layout.
2. Firefox is unchanged (it does not know the rule).

To feel the levers before deciding (nothing here is built):

3. `powerprofilesctl set performance`, play a while in Firefox, then
   `powerprofilesctl set balanced`. This is the largest gain there is
   and the cheapest. Is the difference one you notice?
4. Settings → weather off, in default Firefox: this is 10 ms of every
   line today. Do you notice it?

Feedback wanted: the decisions in "Feedback" below.

## Feedback

Decisions asked of the owner, 2026-12-06 (answers go here):

1. A "performance mode" in Settings: build it, and with what in it
   (the burst after a key; the deferred echo; the all-the-time worker)?
2. The weather: is the next stage the weather without placeholder
   canvases (lead 24)?
3. Chromium's own layers: look at the pixel change and build, or drop?


Owner's answers, 2026-12-06:

- **The weather without placeholder canvases: yes, explore it properly**
  (the next stage).
- **The `performance` profile is the best and cheapest answer** to the
  machine's low clock: tell the player about it; no worker that runs
  all the time.
- **The echo with the reply: no.** A sent command must echo at once.
- **Chromium's own layers: dropped.**
- **The burst after a key (no visible change): dropped too.** It only
  helps a player without the `performance` profile.
- **The profile's advice** goes in the latency report and About, not
  in the client's help (stage 95).
- **Asked:** is `layout.frame_rate` 0 still needed with the profile?
  They cure different things (the profile the slow clock, the setting
  the wait for the screen after a key); default Firefox after a typed
  command on `performance` was not measured. Stage 95, lead 6.
