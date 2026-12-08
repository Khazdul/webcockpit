# Stage 99: text first while things move

Status: Done (2026-12-08). Follows stage 98
(`98-loaded-clients-and-the-last-ideas.md`). Its method, tools, reviews
(r8–r12), bench and stage 97's **decision rules** apply, except where the
owner's answers below say otherwise.

A long unattended session, like stages 97 and 98. It must end with
something the owner can try on 5173: what was built, merged on `main`,
with a test guide. No questions during the run; decide by the rules.

## Why (the owner, 2026-12-07)

"The whole idea of MUME Cockpit is that it is a fast client. Animations
are secondary ornaments." Focus is the text.

- Under instant paint (`layout.frame_rate` 0) Firefox paints as fast as
  it can while anything moves. The quiet page (ADR 0197) fixed the two
  states in play, but the owner finds the laptop **hot on the start menu**
  (probably the sky), and **balloons choppy and hot**. Neither the start
  page nor its sky under instant paint was ever measured (ADR 0197's
  inventory left the start page out).
- In default Firefox and Chromium, anything that moves holds the text
  back: Chromium mostly 42–62 ms (up to 70) against about 14 on a still
  page (balanced), default Firefox about 25–29. The owner: "sounds
  catastrophically bad". M46's stepping (one build, a trial flag) brought
  Chromium to about 20 ms; the owner wants lower still if it can be done.

## Goal

1. **The start page under instant paint.** Measure what draws the power
   (sky worker, the page path's frame copies, the placeholders, any CSS
   animation, the compositor), on `balanced` and `performance`, against
   default Firefox on the same page. Bring it down to about default
   Firefox's watts. An invisible fix is built by the normal rule (final
   series, review). A visible one (a lower sky rate, say) is built only if
   it stays within the look the owner approved (see decisions); otherwise
   a proposal with pictures.
2. **Balloons under instant paint: choose between visible options.** Five
   invisible variants failed (M38, M44, M47). Today's ADR 0196 timer runs
   at 60 Hz (`STEP_MS`), reads 4–14 % uneven pictures and about 25 W; the
   compositor flight is even but about 55 W. Owner: aim for 60 Hz if it
   gives enough; the balloons look unnatural more easily than other
   animations, so lower rates are a risk. Measure (watts, uneven pictures,
   the text) and record pictures/clips for the owner to choose from:
   - 60 Hz made even: the timer's steps locked to the screen's cadence
     (why it is uneven first: timer jitter against the 60 Hz scan-out);
   - 30 Hz (each picture held two scan-outs; may be more even than 60);
   - fewer moving parts at 60 Hz (the rig still, only the flight);
   - the compositor flight with a cap, if one exists.
   **Nothing built here without the owner's choice.** The test guide
   shows the options side by side with their figures.
3. **Text while things move, in every browser.** Stepping the pulse and
   the group fills in every mode (M46), built properly, and then lower:
   - **first explain** why Chromium holds the text 1–3 frames while any
     animation runs, and why default Firefox stays at about 25 ms under a
     stepped pulse when a still page gives 12. The cause decides the fix;
   - stepping at 20 Hz in every browser: final series on two builds
     (`balanced` and `performance`; default Firefox at least six runs a
     side, r8), a state with heavy text and a pulse together (does the
     pulse hitch?), review, build. If the asap test is then no longer
     needed for the quiet page, remove it there (the balloons keep theirs);
   - **below 20 ms:** try what the cause suggests, for example writes that
     never fall on the frame the text needs (steps placed just after a
     paint, or held while text arrives), or the stepped element moved to a
     layer that does not hold the main frame. Target: the still page's
     figure while things move;
   - the other continuous animations in vsync browsers: an inventory
     (balloons, sky placeholders, the start page) and, where they hold the
     text, the same treatment. The balloons in Chromium and default
     Firefox (about 28–30 ms while one flies): stepping them only if the
     owner's goal 2 choice allows it.
4. **Report and About** regenerated and reviewed (a new method review),
   screenshots. **About → Response time made short (the owner,
   2026-12-07):** a few concentrated sentences, no chart. What it must
   say: with Firefox and instant paint MUME Cockpit is on a par with
   Mudlet and tt++ (within a few ms); roughly what it costs to run
   without the setting (default Firefox, Chromium), in words a player
   understands (for example "about one screen picture later on a 60 Hz
   screen"); which settings help; a link to the report. The main chart
   lives in the report only, near its top (it is already there: check it
   stays first).
5. **Cleanup:** the trial, bench and docs worktrees and branches of
   stages 93–98 outside `main`. Review each branch's content before
   removing it; anything worth keeping (a script, a note) goes to `main`
   first. List what was removed in the trial log.

6. **powwow (the owner, 2026-12-07 evening, during the run).** Add
   powwow (<https://github.com/MUME/powwow>, a terminal client like tt++)
   to the client comparison with the same set-up as tt++ and Mudlet:
   built from source outside the repo, in kitty, through MMapper, bare
   and with a synthetic load like stage 98's (where powwow's language
   allows it), measured in the M41/M42 way (`performance` and
   `balanced`, ABBA, two runs a state, Firefox instant paint and bare
   tt++ in the same series as anchors), and a row in the report's main
   chart.

## Decided by the owner (2026-12-07), not to be reopened

- The pulse's 20 Hz steps under instant paint look fine: **kept**. The
  owner assumes the group fills look as good. (The Character card's bars
  have no slide by design: nothing to check.)
- **Text first; animations are ornaments.** A change that makes the text
  faster may change how an animation moves, within the approved look:
  steps of 20 Hz or more for the pulse and the bars. Anything coarser, or
  any change to another animation's look (sky, balloons), is a proposal
  with pictures, except where goal 1 or 2 says otherwise.
- Stepping in every browser: **yes**, if measurement and review hold.
- The balloons under instant paint: the owner chooses from measured
  options; prefer 60 Hz.
- The report's row label "MUME Cockpit for the terminal (tt++ + Lua +
  tmux)": **kept**.
- **Publishing:** after the owner has reviewed the report, as the last
  thing; not in this stage.
- Out of the stage: the shooting stars' lull, the balloons' watts in
  default Firefox, lead 23, the release (a short session after testing).
- **Unattended, the same rules as stages 97 and 98.** No battery runs.

## Method

As stage 98. Final series on two builds that differ only by the change.
An independent method reviewer (r13, r14, …) before anything is called an
improvement or goes into the report. Agents measure one at a time; light
reading may run beside a series, builds and tests may not. Never port
5173; always set `WC_E2E_PORT`. Nothing pushed or published. Wait loops
wait on a PID. Profile restored to `balanced` (trap). Every headed block
notes `BAT*/status`, `LockedHint`, the profile, and Hyprland's idle CPU.
Recorders capture one fixed region per block (stage 98's glass recorder);
check Hyprland's idle CPU before and after every block. Never touch
`/home/ole/MUME`. Firefox may be closed.

**Tools on `main` (brought from the stage 98 trial branches before the
stage):** the glass recorder with its fixed region and
`hypr-idle.sh` (`notes/research/balloons/pacing/glass/`, README there;
build `glass-cap` with `build.sh`), the bench's `WC_GROUP_HZ` (a fight's
Group.Update) and `WC_PHASE_FILE` (`commit-bench.mjs`), the M43–M47 series
and reductions (`notes/research/latency/series-98-*.sh`, `run-m4*.sh`,
`reduce-m4*.mjs`). The trial builds' `src` changes stay on their branches:
`trial/98q` holds `q-all` (stepping in every mode, the start of goal 3),
`trial/98` asap-v2, `trial/98b` the balloon variants. Keep those three
until goal 3 and goal 2 are done; the cleanup comes last.

## Tasks

- [x] Session plan written in the trial log
- [x] Start page under instant paint: measured, cause found, fixed (M48, M48b, M48c; r14, r16; ADR 0199, merged 17dc3261)
- [x] Balloons under instant paint: why the 60 Hz timer is uneven; options measured, pictures for the owner (M49; nothing built, the owner chooses)
- [x] Chromium's hold and default Firefox's 25 ms explained (M50)
- [x] Stepping in every browser: final series, review, built, ADR, tests, merged (M51; r13, r15; ADR 0198, merged 95dc9173)
- [x] Below 20 ms: trials (M50, M52); a settings tip for Firefox as installed holds (r18); nothing more in the page
- [x] Inventory of other continuous animations in vsync browsers (M53; proposals)
- [x] Report and About regenerated and reviewed (r19; merged 9b1939a3)
- [x] Cleanup of old worktrees and branches (below)
- [x] Full e2e, test guide, session log: 2416 passed, 4 failed under load, all pass alone
- [x] powwow in the client comparison (goal 6: M54, r17)

## Trial log

### Session plan, 2026-12-07 19:55 (unattended night)

Machine at start: mains (`Charging`), profile `balanced`, governor
`powersave`, `LockedHint=no`, no Firefox or Chromium running, Hyprland
idle 0.6 % on the empty workspace 9 (7–13 % on workspace 10 with this
session's terminal printing: the terminal, not a pile-up), `/tmp` 41 %,
the owner's 5173 untouched. Nothing measures in parallel; preparation
may.

1. **Preparation, in parallel (no measurement running):**
   (a) the start page under instant paint: an inventory of what moves
   there (sky worker, page path, placeholders, banner stars' 12 Hz
   timer, CSS), bench states for it on `trial/99`;
   (b) stepping in every browser built properly on `feat/99-step-all`
   (the `q-all` paths of `trial/98q` as the default, unit tests, ADR
   0198 draft; whether the quiet page still needs its asap test), code
   review r13;
   (c) the balloon options on `trial/99b` as flags (60 Hz locked to the
   screen's cadence, 30 Hz, the rig still at 60 Hz, the compositor
   flight with a cap if one exists), and why the 60 Hz timer is uneven.
2. **Series, one at a time, the machine at rest, in the goals' order:**
   M48 the start page (`balanced` and `performance`, instant paint
   against default Firefox; cause, then a fix if invisible); M49 the
   balloon options with the fixed-box recorder (watts, uneven pictures,
   the text; clips and stills for the owner); M50 the cause of
   Chromium's hold and default Firefox's 25 ms (traces, not only
   timings); M51 the final series of stepping everywhere (two builds,
   `balanced` and `performance`, default Firefox at least six runs a
   side, heavy text with a pulse); M52 below 20 ms (what M50's cause
   suggests); M53 the inventory of other continuous animations in vsync
   browsers.
3. **Reviews** (r14 method for M48/M51, r15 for M52 and the report),
   read-only, beside the next series. Build and merge what passes (ADR,
   unit, e2e).
4. **Report and About regenerated** (About → Response time short, no
   chart; the main chart first in the report), reviewed.
5. **Cleanup** of the stage 93–98 worktrees and branches (each reviewed
   first; anything worth keeping to `main`), listed here.
6. Full e2e at 5 workers alone, test guide, session log.

### M48, 2026-12-07/08: the start page under instant paint (goal 1)

**Build.** `trial/99` 9440eeb5 (main + TRIAL99 switches, `src/bench99.ts`:
`sky-off`, `sky-no-paint`, `sky-no-bodies`, `sky-no-clouds`, `sheen-off`,
`sky-tick:MS`, `sky-tick-asap:MS`; and the sky's own `?skyFreeze`), one
production build `s99/dist-t99`; rebuilt from the branch before the first
run, byte-identical. The arm is the flag. Bench `WC_START=1` (no Enter
MUME, no connection, no sends): 15 s warm-up, then 45 s idle on the start
page (package W, client CPU, the main surface's commits a second, the
sky's TRIAL99 counters). Runner `notes/research/latency/run-m48.sh`
(`IDLE=45`), `series-99-m48.sh`, `reduce-m48.mjs`; pixel tool
`sky-pix-99.mjs` (trial/99 85482f41). Port 5501. Dumps
`s99/m48-{bala,perf}-r{1,2}/`, `s99/m48-reduced.txt`, `s99/m48-pix/`;
prediction `s99/notes-m48.txt` (20:21, before the first run).

**Runs.** ABBA by profile: `balanced` r1 20:22, `performance` r1,
`performance` r2, `balanced` r2 –22:16; 24 runs a block, shuffled
(Firefox `frame_rate` 0 × 9 arms, default Firefox base and `fix`,
Chromium base; sky pinned day 13:00 fair / night 23:00 clear, summer).
96 runs, 96 valid, 0 INVALID. **Machine:** mains (`Charging`, then `Full`)
in every state line, `LockedHint=no`, every block on its profile, the
trap restored `balanced`; Hyprland idle 0.2–0.8 % at every block's start
and end, no climb. Nothing else measured or built.

**Prediction:** Firefox `frame_rate` 0 base 16–22 W; default Firefox
7–10; `sky-off`/freeze 5–8; `sky-no-paint` within 3 W of base;
`sky-tick:16.667` within 2 W of default Firefox; `fix` more likely not
engaged (the page's test fooled by the sky, as in the headless smoke).

**Result** (package W, idle phase, median of two runs; spread ±0.0–1.3 W,
mostly ≤ 0.7; client CPU in brackets):

| arm (Firefox `frame_rate` 0 unless said) | `balanced` day | `balanced` night | `performance` day | `performance` night |
|---|---|---|---|---|
| base | 36.5 (163 %) | 39.6 (162 %) | 37.0 (163 %) | 39.7 (163 %) |
| `sky-no-paint` (loop on frames, no paints) | 33.5 (173 %) | 34.3 (172 %) | 32.5 (172 %) | 32.8 (172 %) |
| `sky-no-bodies` | 34.8 | 34.3 | 35.4 | 33.4 |
| `sky-no-clouds` | 31.3 | 35.3 | 32.4 | 34.3 |
| `sheen-off` | 35.3 | 39.1 | 35.7 | 39.0 |
| `sky-off` (no engine) | 7.7 (32 %) | 7.9 (31 %) | 8.9 (30 %) | 8.7 (30 %) |
| `?skyFreeze` (one still frame) | 7.8 (32 %) | 7.8 (31 %) | 8.5 (30 %) | 8.5 (30 %) |
| `sky-tick:16.667` (timer always) | 14.3 (73 %) | 17.2 (64 %) | 18.1 (48 %) | 21.5 (46 %) |
| **`fix`** (`sky-tick-asap:16.667`) | **14.3 (73 %)** | **17.6 (59 %)** | **18.2 (48 %)** | **21.4 (47 %)** |
| default Firefox base | 11.5 (40 %) | 13.4 (36 %) | 16.2 (27 %) | 18.1 (27 %) |
| default Firefox `fix` | 11.5 (39 %) | 12.9 (36 %) | 16.1 (28 %) | 17.8 (27 %) |
| Chromium base | 6.4 (38 %) | 7.7 (45 %) | 10.1 (15 %) | 12.6 (19 %) |

The sky's engine a second (loop steps / bodies / clouds painted): Firefox
`frame_rate` 0 base about **116 000** steps, bodies 36 (night) or 11
(day), clouds 36; `sky-no-paint` about 324 000 steps; `fix`, `sky-tick`,
default Firefox and Chromium 60 steps, bodies 30 (night) / 10 (day),
clouds 30. Every run on the high tier.

- **The cause** is the one hypothesised, larger than predicted: the sky's
  loop asks for an animation frame on every step (`src/start/sky/index.ts`,
  `tick`), and under `frame_rate` 0 Firefox gives one as soon as the last
  is done: about 116 000 steps a second, 1.6 cores, 36–40 W on either
  profile. The engine costs 28–32 W of it (base against `sky-off`). The
  loop alone, with no canvas paint at all, keeps 24–26 W of that
  (`sky-no-paint` against `sky-off`): **the spin, not the painting**.
  The canvases (bodies, clouds) are 1.5–6 W each, partly the per-step work
  they would save. The sheen is 0.5–1.3 W (inside one run's spread at
  night). Without the engine the page under instant paint sits at
  7.7–8.9 W, **below** default Firefox's 11.5–18.1 (whose sky runs on the
  screen's 60 Hz).
- **`fix` engaged in the real window, in all 8 of its `frame_rate` 0
  runs**: the page's test said `asap` about 3.1 s after the load, on a
  still look, from gaps of 0.00–0.06 ms (`As@3103–3112`), and the sky's
  clock read `timer`. The headless smoke's risk (the test reads the sky's
  steady software paints as a screen's refresh) did not occur on this
  machine's GPU. All 72 `frame_rate` 0 runs' tests said `As`; all 24 default
  Firefox and Chromium runs' said steady 16–17 ms (`Ss`): `fix` stayed `raf` there and is level (−0.4 to 0.0 W).
- **`fix` = `sky-tick:16.667`** within 0.4 W in all four cells: it saves
  **22 W on `balanced`** (36.5 → 14.3 day, 39.6 → 17.6 night) and **18–19
  W on `performance`** (37.0 → 18.2, 39.7 → 21.4), CPU 163 % → 47–73 %.
  It leaves instant paint **2.1–4.2 W over default Firefox** (14.3
  against 11.5 … 21.4 against 18.1), CPU 20–33 points over. The rest:
  under `frame_rate` 0 the page commits about 100 pictures a second even
  with the engine gone (`sky-off` 98–105/s against 42–60 for default
  Firefox), and each of the sky's 60 steps is painted at once off the
  screen's cadence; why that costs 3 W more than the same 60 steps on
  frames was not traced here (a profile would tell).
- **Pictures.** On a 60 Hz screen the sky shows 60 steps a second, its
  bodies at 30 (stars moving) or 10 Hz and its clouds at 30 Hz, each step
  drawn from the time of its step. Today under `frame_rate` 0 the layers
  repaint whenever 28 ms have passed on a spinning loop: 36 Hz, a rate no
  screen gives. On the 16.667 ms timer they are again at exactly 30 / 10
  / 30 Hz and the loop at 60 (the counters above), **the same rates as on
  a 60 Hz screen** (this one runs at 60.001 Hz). Each picture is a function
  of its step's time only; a timer step's phase against the scan-out is
  arbitrary, but so is an animation frame's phase against the engine's
  start. Headless check on a fake clock (`sky-pix-99.mjs`, Math.random
  seeded, the sky pinned, 1366 × 768, five instants 3–30 s): the clouds
  canvas is **identical (0 px) in every arm, both browsers**; the bodies
  canvas (twinkling stars) of the timer arms differs from the frame arm by
  1 100–25 000 px (0.1–2.4 %), and two frame runs of Firefox whose loops
  happened to start 11 ms apart differ by 8 600–10 400 px, the same order:
  the difference is the steps' phase, not the clock. Where two frame runs
  had the same step times (Chromium A/A′) they differ by 0–92 px (max
  channel 18; 0 at three of five instants). The timer's own jitter in a
  real window (0–2 ms late, on a drift-corrected grid) against the 60 Hz
  scan-out can hold or skip a picture where frames would not (ADR 0196's
  uneven pictures, 4–14 % for the balloons); on the sky's 30 and 10 Hz
  layers, which move a pixel or less a step, that is far below what the
  balloons show, but it was not recorded with the glass recorder here.
- **Text:** none on this page (no connection; the engine is disposed when
  the start surface is hidden, `start-surface.tsx`). Chromium as the
  control is the cheapest client on the start page (6.4–12.6 W).
- **Prediction:** wrong on the level (base 36–40 W, not 16–22; default
  Firefox 11.5–18, not 7–10) and wrong on `fix` (it engaged); right on
  `sky-off`/freeze on `balanced`, the sheen, and default Firefox's `fix`.

**Verdict by the stage 97 rules: a build candidate, not built yet.** `fix`
is a watts-only change of 18–22 W that costs the text nothing (no text on
the page) and paints the sky at the rates every 60 Hz screen already
shows; the stage asks for about default Firefox's watts and `fix` comes
within 2–4 W of it. It needs, by the rules, a final series on two builds
that differ only by the change and a method review (r14). The proposed
change and its series:

- **The build:** the sky's loop on a drift-corrected 16.667 ms timer while
  the page's answer is `asap`, on animation frames otherwise (no timer in
  vsync browsers: there the loop is locked to the scan-out today and a
  timer would only add ADR 0196's held and skipped pictures, for no
  watts). And the sky must not be able to fool or depend on one test: it
  sees its own animation frames' spacing (it keeps `intervals` already);
  four steps under 3.5 ms (ADR 0196's rule) are `asap` beyond doubt even
  on a slow painter (the headless smoke's 1 700 steps a second are 0.6 ms
  apart), so the sky switches itself and records the answer for the page
  (`noteFrameRate('asap')`). That also removes the first 3.1 s of spin
  before the page's test. (Holding the sky during the page's test or
  counting it as moving would work too, but a hold freezes the sky for up
  to 500 ms on a janky page, and a moving page only makes the test unsure,
  not right.)
- **The final series:** two builds (main, main + the change), ABBA by
  profile (`balanced` r1, `performance` r1, `performance` r2, `balanced`
  r2), states day and night, Firefox `frame_rate` 0 and default Firefox
  three runs a side each, Chromium one, 45–60 s idle on the start page;
  plus a run that enters the cockpit after the start page (the timer gone,
  the text as on main), and the glass recorder over the sky on one fixed
  box (held/skipped pictures, timer against default Firefox's frames).
  Pass: `frame_rate` 0 at or below default Firefox + 4 W, level elsewhere,
  no unevenness the recorder can tell from frames.

### M49, 2026-12-07/08: the balloons under instant paint, the options (goal 2)

**Why the 60 Hz timer is uneven** (`notes/research/balloons/uneven-99.md`,
from the M44 dumps, before M49): the timer and the scan-out have the same
rate (16.6667 against 16.6664 ms, 0.8 ms of drift in 45 s) but an
uncontrolled phase. The steps' commits gather in a cluster 2–4 ms wide.
When the cluster sits mid-refresh, 2 % of refreshes are bad; when it sits
within 2 ms of the compositor's latch deadline, Firefox's paint time
decides each step's refresh, and 15 % are bad, in bursts. Every miss is
made up the refresh after (stills = doubles). The jitter is Firefox's
paint more than the timer: in M49 the timer's own step gaps are
16.4–17.5 ms (p10–p90), and write → commit is 9.7 ms median, 14.2 ms p90.

**Build.** `trial/99b` 8e9d632d (flags `bal-lock`, `bal-30`, `bal-2x`,
`bal-rigstill`, `bal-capfr`, `bal-seed`, `bal-clock`; never to be
merged), tools 83a3b20f; one production build `s99/dist-b99` (bench/99b).
The arm is the flag. Runner `notes/research/balloons/pacing/glass/run-m49.sh`
(`glass-99.sh`), reduction `reduce-m49.mjs`, `uneven-99.mjs`, plus
`m49-rendered.mjs` (bad % only over refreshes the compositor rendered back
to back) and `m49-period.mjs` (the loop's step period). Port 5503. Dumps
`s99/m49-r{1,2}/`, log `s99/m49.log`; prediction `s99/notes-m49.txt`
(20:30, before the first run).

**Runs** (22:27–22:57, `balanced`, Firefox `frame_rate` 0, `bal:10,bal-seed:1`):
two blocks ABBA (F T L H X R C, then reversed), one run an arm a block:
80 sends (watts and text, no recorder), then 58 s idle with 45 s on the
glass recorder (one process and one fixed box a block, distinct boxes 1)
and 4 s more kept for the clip. 14 runs, 0 INVALID. **Machine:** mains
(`Full`), `LockedHint=no`, `balanced` throughout; Hyprland idle 0.8–1.5 %
at every check (no stop).

**The compositor degraded during the series; block r2's glass is not
usable.** Hyprland's CPU *while recording* was 58–68 % of a core in r1's
first four runs (M44: 19–44 % for the timer) and 84–92 % from `bal-2x`
on. Its renders fell from 60.0/s to 54/s (`bal-rigstill` r1) and to
37–57/s in all of r2, where 21–39 % of refreshes were never rendered.
Even the compositor flight then read 69 % bad. The idle check (0.8–1.5 %)
does not see it. Afterwards a probe (forced renders on a still desktop,
4 s) gave 49.5 renders/s at 78 % of a core on workspace 9, against 59.7/s
at 18.7 % on the morning of 2026-12-07. The ledger holds only 7 sessions,
all the same box, so this is not stage 97's session pile-up; the cause
is unknown. Only the hand cure in the glass README (or logging out) is
known to help, and it was not run (unattended). Hence the glass figures
below are r1's only. The figures that are clean are F, T, L, H and X
(≤ 3 % of refreshes not rendered). R and C are partly affected (8.8 % and
3.3 %), so the table also gives their bad % on rendered pairs. Watts and
the text have two runs each, but r2's watts may carry a little of the
compositor's extra load: r2 is 1.2–2.9 W over r1 in five of the seven
arms.

| arm | package W during sends r1 / r2 | client CPU | text median (p90) ms r1 / r2 | bad % r1 | cv r1 | lag p90 r1 ms |
|---|---|---|---|---|---|---|
| **T** today: ADR 0196 timer, 60 Hz | 27.2 / 28.6 | 165 / 161 % | 9.5 (13.1) / 9.8 (12.6) | **1.7** | 0.20 | 2.9 |
| **F** compositor flight | 59.7 / 53.5 | 290 / 253 % | **16.7 (23.0) / 20.6 (30.0)** | 6.6 | 0.32 | 6.1 |
| **L** `bal-lock` (a worker's animation frames) | 27.7 / 29.2 | 154 / 158 % | 9.3 (12.7) / 9.6 (13.2) | 23.9 | 0.51 | 10.0 |
| **H** `bal-30` (30 Hz) | **16.1 / 17.8** | 108 / 104 % | 10.5 (13.8) / 9.9 (14.7) | hold-bad 18.3 (H = 2) | – | 14.6 |
| **X** `bal-2x` (120 Hz) | 42.5 / 43.7 | 270 / 270 % | 9.2 (17.2) / 10.1 (17.3) | 7.9 (6.5 rendered pairs) | 0.36 | 7.5 |
| **R** `bal-rigstill` (60 Hz, the rig still) | 25.6 / 28.5 | 130 / 125 % | 8.9 (11.7) / 9.1 (12.2) | 29.4 (15.5 rendered pairs) | 0.60 | 11.8 |
| **C** `bal-capfr` (the flight with `steps()` at 60) | 55.6 / 53.3 | 309 / 313 % | 13.6 (21.0) / 14.0 (21.6) | 27.3 (22.7 rendered pairs) | 0.56 | 11.9 |

Package W in the idle phase (r1; the recorder running, so a few W over the
sends line's level of costs): F 53.6, T 31.4, L 32.0, H 23.7, X 46.4,
R 30.5, C 45.5. The client's pictures a second in the idle phase: F 297,
T 69, L 69, H 41, X 118, R 65, C 120.

- **`bal-lock`: the worker's animation frames are not the screen's.**
  The lock took over after 9 timer steps and stepped 6 563 times on the
  worker's ticks (both runs). But the ticks' period is 16.6667 ms
  (least squares over 1 483 steps), that is 1000/60, Firefox's software
  vsync, not the screen's 16.6664. On the glass, the commit cluster's
  margin wandered 13 → 15 ms, crossed the deadline at 15 s and sat at
  0–2 ms for the remaining 30 s: 50–64 bad refreshes in every 3 s bin.
  The prediction's more likely case (as unlocked as the timer).
- **`bal-30`**: 11 W less than the timer, and the text is the same.
  It is not more even: one picture in five or six is held for the wrong
  number of refreshes (18.3 % on clean stretches). Its motion is coarser
  too (see the strip).
- **`bal-2x`**: +15 W and +105 points of client CPU (about one more core)
  for 6.5–7.9 % bad. That is no better than the compositor flight, and
  worse than the timer in a good phase. The text's slow tenth is 17 ms
  against 13.
- **`bal-rigstill`**: the watts are the timer's (25.6–28.5 against
  27.2–28.6) at 30 points less CPU. Holding the rig still saves nothing
  measurable on the package, and it changes the look. Its evenness was
  not readable cleanly.
- **`bal-capfr`: no cap.** Firefox commits 106–120 pictures a second
  in the idle phase (the flight 297) and 215–252 during sends, at the
  flight's watts (53–56 W). It is less even than the flight (23–27 % bad)
  and costs the text 4 ms. A compositor animation keeps WebRender
  compositing whatever its values do, as M44 found for `bal-parts`.
- **The compositor flight** is still the only option that is even
  regardless of phase, at 54–60 W, 250–290 % CPU, and **7–11 ms slower
  text** (median 16.7–20.6 against 9.5–9.8). Under stage 97's rules
  (text first; no browser's median 1 ms or more worse) it is out.
- **The timer's 1.7 % in r1** was a lucky phase (the cluster at 3–9 ms of
  margin the whole run). M44 read the same arm at 3.8 and 14.4 %. With
  one clean run an arm, no arm's bad % here can be called different from
  the timer's lottery, except `bal-lock`'s and `bal-capfr`'s, which are
  worse.
- **Prediction:** right on F, L (software vsync), H's watts, C (no cap,
  the flight's watts); wrong on R's watts (25.6–28.5, not 16–20), X's
  evenness (6.5–7.9 %, not 1–4) and C's evenness (23–27 %, not 0–3). The
  timer read below its range (1.7, a good phase).

**Pictures for the owner** (block r1, the clean one; each column the same
fixed crop of the sky, the magenta square is the bench's marker):

- side by side, a quarter of the speed (16 s; each screen refresh four
  video frames, so a held or doubled picture is visible):
  [`img/99-balloons-side-by-side-quarter.mp4`](img/99-balloons-side-by-side-quarter.mp4);
  real time (4 s): [`img/99-balloons-side-by-side.mp4`](img/99-balloons-side-by-side.mp4);
  one still: ![the seven arms side by side](img/99-balloons-side-by-side.webp)
- eight successive screen refreshes per arm (stills): today's timer
  ![timer](img/99-balloons-strip-timer.webp), the compositor flight
  ![frames](img/99-balloons-strip-frames.webp), `bal-lock`
  ![lock](img/99-balloons-strip-lock.webp), 30 Hz
  ![30 Hz](img/99-balloons-strip-30.webp), 120 Hz
  ![120 Hz](img/99-balloons-strip-2x.webp), the rig still
  ![rig still](img/99-balloons-strip-rigstill.webp), the capped flight
  ![capped](img/99-balloons-strip-capfr.webp).
- Bad % inside the 4 s clip itself: timer 1.5, flight 4.5, lock 40.0,
  30 Hz hold-bad 43 (37 pictures), 120 Hz 10.0, rig still 24.5 (6.6 %
  not rendered), capped 27.2. The clips show those 4 s, not the run's
  average.

**Verdict: nothing built (the owner chooses); no option beats today's
ADR 0196 timer.** The 60 Hz timer stays the best trade: about 28 W, the
fastest text, even in a good phase, 4–15 % uneven in a bad one. Making
60 Hz even needs the screen's phase, and content under `frame_rate` 0
gets none: no frame callbacks, and the worker's vsync is a software
60.000 Hz. The only even option, the compositor flight, costs +27 W
and +7–11 ms of text. 30 Hz saves 11 W but is coarser and no evener.
Recommendation to the owner: **keep the 60 Hz timer as it is**. If the
unevenness bothers more than the text and the watts, the compositor
flight is the alternative to look at in the clip. **Open:** the glass
evenness of R, X and C on a healthy compositor (r2's glass lost), and the
compositor's degradation itself: run the README's cure by hand before any
further glass or timing series, since a slower compositor may also move
watts and text figures.

### Compositor cure, 2026-12-07 23:03

After M49 Hyprland idled at 10.0 % of a core on the empty workspace 9 (96 %
in `top` with this session's terminal shown), although the recorder had
used one fixed box (7 sessions on record). Stage 97's cure (README:
headless output, eDP-1 disabled and re-enabled with its rule from
`hyprmoncfg-monitors.lua`, unchanged) was applied by this session at
23:03: idle 1.0 %, then 0.2 %; eDP-1 3456×2160@60.001, scale 2,
workspaces 1, 2, 10 on it. Rule for the rest of the stage: a recorded
block is short and is followed by the cure; idle is checked before every
timed series. M49's r2 glass readings are void (its watts are likely a
little high); its r1 is the evidence.

### M50, 2026-12-07/08: why the text waits while things move (goal 3)

**Set-up.** Port 5506, `balanced` (checked, not changed), mains (`Full`),
`LockedHint=no`, weather off, no recorder. Hyprland idle on ws 9 before
and after every block 0.0–0.2 %. Builds `dist-m99` (bench/99-main 48edc010:
the pulse runs on the browser's clock in Chromium and default Firefox) and
`dist-f99` (bench/99-feat a5f18fea: 20 Hz steps everywhere; the verify shows
8 paused pulse animations, 20.0 steps/s, 0 tests). Traced and profiled runs:
20 sends, no idle phase (`m50t-m`, `m50t-f`, `m50t-u0`); bench runs: 80
sends + 30 s at rest (`m50b-f-r1`, `m50c-f-r1`). Machine time 23:10–23:36
(26 min). Predictions in `s99/notes-m50.txt` before the first run (and an
addendum before the extra blocks). Every INVALID line is the known
"fewer than four stones" of the pulse state (M40). Tools:
`notes/research/latency/series-99-m50.sh`, `run-m50.sh`,
`trace-hold-99.mjs` (Chrome trace + dump, per send), `gecko-hold-99.mjs`
(Gecko profile + dump, per send), `gecko-cadence-99.mjs`,
`chromium-observe-99.mjs`. Outputs `s99/m50-*.txt`. A trace or profile
slows the runs (Chromium's running pulse: send → text 43 ms traced against
60–66 in M46): the traces explain, the bench runs give the figures.

**Chromium, text frame by stage** (medians over 19 sends, ms; S3 commit):

| | still (m99) | pulse running (m99) | pulse running, `--double-buffer-compositing` | pulse stepped (f99) |
|---|---|---|---|---|
| send → BeginImplFrame of the rAF's frame | 4.0 (MISSED 16/19) | 8.5 (NORMAL) | 10.6 (NORMAL) | 6.7 (NORMAL 19/19) |
| renderer observing BeginFrames at the send | no 19/19 | always | always | yes 18/19 |
| send → `wc-domOut` | 8.2 | 14.7 | 17.9 | 11.0 |
| activation → submit | 0.6 | **5.2** | 5.2 | 0.6 |
| viz: received → draw | 0.2 | 0.3 | **15.4** | 0.2 |
| frame in the browser → its `wl_surface.commit` | 0.1 | **13.5** | 0.1 | 0.1 |
| commit 0.2–0.3 ms after a frame callback | – | 19/19 | – | – |
| Wayland commits between DOM and text | 0 | 1 | 1 | 0 |
| `wc-domOut` → text commit | 8.5 | **28.3** | 30.3 | 9.2 |
| send → text commit | 16.0 | 43.4 | 46.7 | 20.5 |
| viz pending swaps at any draw | 0 | 0 (568 of 569) | 0 | 0 |

**Chromium, what the trace says.**

1. **Refuted: a queue of 2 pending swaps in viz.** viz's
   `DisplayScheduler:pending_swaps` is 0 at the text's draw and at
   568 of 569 draws: the swap completes when the GPU process has handed
   the buffer to the browser process. **Confirmed in substance: the
   frames wait for Wayland frame callbacks**, but in the browser's
   `WaylandFrameManager`: with the pulse running every frame reaches the
   browser about 3 ms after viz draws and then waits 13.5 ms there; its
   `wl_surface.commit` follows a `HandleFrameCallback` by 0.2–0.3 ms in
   19 of 19 sends. A frame is drawn every vblank, so there is always one
   in flight and every frame waits for its predecessor's callback. In
   this traced run the text was the second commit after the DOM change
   (one frame ahead of it); M46's untraced ≈ 50 ms was the third (two
   ahead, r11 F3: one or two per run): the depth is a start-up phase,
   each frame of it 16.7 ms.
2. **Confirmed in effect, another mechanism: the impl thread draws
   without the text's main frame.** Not a missed REGULAR deadline (the
   first deadline after the DOM change is IMMEDIATE in 18 of 19): with an
   animation on the compositor thread the impl frame draws at once at
   each BeginFrame, before the main frame (rAF, layout, paint, raster,
   ≈ 10 ms) has committed, and the text's tree is drawn 0.2 ms into the
   *next* BeginImplFrame: activation → submit 5.2 ms against 0.6.
3. **`--double-buffer-compositing` gives nothing** (DOM → commit 30.3
   against 28.3): the wait moves from the browser's queue into viz
   (received → draw 15.4 ms). Dropped as a diagnostic.
4. **Stepped (f99): the after-DOM part is the still page's** (9.2 against
   8.5; nothing waits in viz or the browser). **The 3 ms left before the
   DOM change:** the renderer is still subscribed to BeginFrames when the
   reply comes (18 of 19): after each step's frame cc keeps observing for
   ≈ 48 ms (median; 30–100), so at 20 Hz it observes 86 % of the time
   and the rAF waits for the next NORMAL BeginFrame (0.6–15 ms, uniform).
   On a still page the renderer is not observing, and subscribing brings
   an immediate MISSED BeginFrame (16 of 19 rAF frames are MISSED, send
   → BeginImplFrame 4.0). The hypothesis "a MISSED BeginFrame dropped"
   is **refuted** (no MISSED frame at all under stepping), and with it
   the idea of keeping the renderer subscribed (it would make every send
   wait like this).

**Default Firefox, text by stage** (Gecko profiles, 19 sends, medians ms,
rule W):

| | still (f99) | pulse stepped (f99) | stepped, unobserve-count 1 | stepped, unobserve-count 0 | pulse running (m99) |
|---|---|---|---|---|---|
| send → the rAF's RefreshDriverTick | 4.1 | 6.4 (p90 17.3) | 4.3 | 4.0 | 11.4 |
| content ticks a second (over the sends) | 8 | 45 | 46 | 45 | 60 |
| compositor observing vsync at the text's transaction | no 18/19 | yes 19/19 | yes 19/19 | yes, but 10/19 composite at once | yes 19/19 |
| SetDisplayList → CompositeToTarget | **1.0** | **6.5** | 6.4 | 1.4 | 7.4 |
| a vsync waited for / reason VSYNC | 1/19 | 18/19 | 19/19 | 9/19 | 19/19 |
| scene + frame build + render | 0.8 + 1.2 + 1.3 | 0.9 + 2.0 + 1.7 | 0.8 + 1.9 + 1.7 | 0.8 + 1.6 + 1.3 | 0.9 + 2.4 + 1.6 |
| `wc-domOut` → text commit | 8.6 | 17.7 | 16.0 | 11.0 | 17.7 |

**Default Firefox, what the profiles say.** **Confirmed:** on a still page
the compositor is not observing vsync when the text's display list
arrives and composites within 1 ms (no VSYNC render reason); with the
pulse stepped at 20 Hz it observes every vsync (VsyncTimestamp 60/s over
the sends, gap always one frame) and the text's composite waits for the
next vsync (render reason VSYNC 18/19). WebRender's own work is the same
in both (≈ 4 ms). Before the DOM change the content refresh driver ticks
≈ 45 times a second between 20 Hz steps (so the still page's catch-up
tick is rare, send → tick 6.4 against 4.1); why it ticks more than
twice per step is open (lead below). **The pref, with a twist:
`gfx.vsync.compositor.unobserve-count` = 1 changes nothing** (the
profile confirms the pref was read as 1): between 20 Hz steps the
compositor has only two idle vsyncs, and it unobserves only when its
skip count *exceeds* the pref. **0 works:** the compositor stops
observing within each step period (vsync gaps of two frames appear) and
10 of 19 texts composite at once.

**Bench, dist-f99, default Firefox** (80 sends each; text W median / p90
by time, reduce-m51.mjs; idle W package, client CPU at rest):

| block | state | default (10) | unobserve-count 1 | unobserve-count 0 |
|---|---|---|---|---|
| m50b-f-r1 (ABBA) | pulse | 26.6 / 38.1, 23.1 / 36.5 | 27.5 / 34.4, 23.9 / 36.7 | – |
| m50b-f-r1 | still | 12.2 / 15.5 | 11.6 / 13.8 | – |
| m50c-f-r1 (ABBA) | pulse | 25.2 / 33.5, 26.3 / 34.0 | – | **17.1 / 30.7, 17.1 / 32.6** |
| idle W / CPU, pulse | | 4.20–4.26 W, 31–34 % | 4.25 W, 32–33 % | 4.21 / 4.68 W, 30 % |

Count 0 against the default in the same block: **−8.1 to −9.2 ms
median** (spreads 0.0 and 1.1 ms), p90 −1 to −3 ms; watts at rest not
different within its run spread (0.47 W); CPU −1 point. Count 1 equals
the default. Two runs a side, not the six of r8: a lead for a series,
not a result for the report.

**Fixes left for "below 20 ms", ranked** (look rule: ≥ 20 Hz steps):

1. **Stepping in every browser (M51, ADR 0198), as planned.** Chromium's
   whole after-DOM hold goes (28–50 ms → 9); text ≈ 18–21 ms. Default
   Firefox gains only the rAF wait (≈ 2–4 ms). Within the approved look.
2. **Default Firefox: `gfx.vsync.compositor.unobserve-count` = 0** as a
   settings tip (About and the report, beside `layout.frame_rate` 0):
   ≈ −8 ms median with the pulse stepped (25 → 17), invisible, cannot be
   set by the page. Needs a final series (six runs a side, watts and
   CPU, still and group states, and whether it changes anything with
   the balloons or the sky) and a reviewer before it is a tip. **Not 1.**
3. **Default Firefox: why the content refresh driver ticks ≈ 45/s while
   the pulse steps at 20 Hz** (and the state costs 4.2 W and 31–34 %
   client CPU at rest against 2.3 W and 1.5 % still). If the steps
   could leave the driver idle between them, the catch-up tick comes
   back (send → DOM ≈ −2 ms) and watts fall. Page-side, invisible; a
   profile of the step path first. The CPU figure also matters to M51.
4. **Chromium's 3 ms before the DOM change under stepping: nothing to
   do** within the look: cc observes ≈ 48 ms after each step's frame, so
   only steps slower than 20 Hz would leave it idle. Keeping the
   renderer subscribed (hold-cause note, fix 3) is **dropped**: it would
   make every send wait for a NORMAL BeginFrame.
5. **Anything else that animates on Chromium's compositor** (the
   balloons, the sky placeholders) holds the text by the same two
   mechanisms (next impl frame ≈ 5 ms + the frame-callback gate 13.5 ms
   + 16.7 per queued frame): stepping is the only page-side cure; goal 3's
   inventory (M53) and the owner's goal 2 choice decide.
6. Dropped: `--double-buffer-compositing` (no gain), writes placed
   just after a paint or held while text arrives (the after-DOM hold is
   gone with stepping in Chromium, and in Firefox it is the compositor's
   vsync observation, which no page timing within 20 Hz removes), own
   layers / `will-change` (not the cause).

**Target "the still page's figure while things move":** Chromium with
stepping is ≈ 3 ms off (the BeginFrame wait), unreachable from the page
at ≥ 20 Hz. Default Firefox with stepping is ≈ 13 ms off; count 0 takes
≈ 8 ms of it for players who set it, and lead 3 may take ≈ 2 more.

### M51, 2026-12-08: stepping in every browser, the final series (goal 3)

**Builds.** `dist-m99` = `bench/99-main` 48edc010 (ADR 0197: stepped only
in 'asap') and `dist-f99` = `bench/99-feat` a5f18fea (`feat/99-step-all`
82d28125, after code review r13, + the same three bench commits, identical
`git patch-id`). `git diff bench/99-main bench/99-feat -- src` is the
change only: `frame-rate.ts`, `quiet-page.ts`, `main.ts`, `balloons.ts`.
Both built 20:19 and not touched after.

**Set-up.** Port 5507, weather off, no recorder, mains (`Full` in all 164
state lines), `LockedHint=no`, Hyprland idle on ws 9 0.0–0.2 % before and
after every block. Machine time 23:46–02:16 (2 h 30, over the 2 h 15 aim:
the required counts with 60 s at rest a run do not fit in less).
Prediction `s99/notes-m51.txt` (23:45, before the first run). Tools
(main 12510b90, 832e329b): `run-m51.sh`, `series-99-m51.sh`,
`reduce-m51.mjs` (r13 F1 checks; `M51_NO_IDLE`, below), and in
`commit-bench.mjs` a new `WC_REPLY_LINES`. Dumps `s99/m51-*`,
`s99/m51p-*`; reductions `s99/m51-reduced.txt`, `s99/m51p-reduced.txt`.

- **balanced**, ABBA m f f m, 15 runs a block, shuffled: default Firefox
  pulse ×3, group ×3, still, heavy; Chromium still, heavy, and pulse +
  group 1+2 / 2+1 (crossed between blocks, so 3 a side each); Firefox
  `frame_rate` 0 pulse, group. Default Firefox pulse and group **6 a
  side**, Chromium pulse and group 3, the rest 2.
- **performance**, ABBA m f f m after it, 4 runs a block: default Firefox
  and Chromium × pulse, group (2 a side). The lib switched the profile in
  each block and put `balanced` back at its end; the runner's trap too.
- Each run: 80 unprompted sends, then 60 s at rest (package W, client CPU),
  as M43/M46. Text by time (r8 F6), rule W for Firefox, S3 for Chromium.
- **heavy (new)**: the pulse state with 40 more lines a reply (a fight in
  colour, ≈ 3.2 KB, about a screenful a reply), no rest phase (at rest it
  is the pulse state); its W and CPU are the sends phase's.
- **Step gaps (new):** the verify hooks `Animation.prototype.currentTime`'s
  setter after the warm-up and records every batch of writes (the quiet
  page's steps and extra passes). Main writes nothing in a vsync browser.

**Checks** (reduce-m51.mjs, r13 F1): every feat run says 'timer', tests 0,
the pulse paused:8 / the fills paused, 20.0 grid steps a second (group
18.4–19.4 + 3.0 extra passes); every main vsync run says 'frames' with
everything running; main `frame_rate` 0 'timer', stepped. Nothing else is
flagged. The only INVALID is the known "fewer than four stones" of every
pulse and heavy run (M40). **One run's rest phase left out:**
`m51-f-r2` r3 default Firefox pulse read 19.70 W at rest with the client
at 18.6 % CPU (cores 15.5 W): `plocate-updatedb.service` ran
00:54:41–00:55:25 (39 s of CPU, the journal), exactly its rest minute. Its
text (the sends phase, 5.04 W, before the job) is kept;
`M51_NO_IDLE=m51-f-r2:r3:firefox:pulse`. Two smaller jobs were left in
(r15 F2): the hourly snapper cleanup (snapperd 1.1–1.2 s of CPU,
`limine-snapper-sync` rewriting `/boot/limine.conf`) fell in the rest
phase of `m51-f-r1` Chromium still (3.07 W, inside main's 2.27–3.59) and
of `m51p-m-r1` Chromium group (6.33 W against 5.92 in m-r2; it may
flatter feat's −0.37 W there by up to about 0.2 W; no rule depends on
it).

**Result, balanced** (W and CPU at rest; text median by time: the runs'
medians min–max (spread), mean; slow tenth: mean; f − m of the means):

| client, state | main | feat | f − m |
|---|---|---|---|
| default Firefox still (2) | 1.94–2.26 W, 1 %; 11.8–12.4 (0.6) 12.1 / 14.6 | 1.99–2.08 W, 1 %; 11.6–12.1 (0.5) 11.9 / 13.9 | −0.2 / −0.8, level |
| **default Firefox pulse (6)** | 5.27–5.39 W, 80–81 %; 28.6–30.8 (2.1) 29.9 / 36.4 | **4.00–4.34 W, 31–32 %**; **23.3–25.9** (2.6) 24.7 / 36.0 | **−5.2** / −0.4; −1.1 W, −49 pts |
| default Firefox group (6) | 4.34–4.64 W, 35 %; 27.7–29.4 (1.7) 28.6 / 35.2 | 4.31–4.54 W, 39–40 %; 25.2–28.0 (2.9) 26.9 / 35.0 | −1.7 / −0.3, level by r9 (< feat's spread); +4 pts CPU |
| default Firefox heavy (2) | sends 6.41–6.59 W, 85–88 %; 29.4–31.0 30.2 / 35.5 | sends 5.08–5.15 W, 41 %; 23.6–24.8 24.2 / 32.8 | **−6.1** / −2.7; −1.4 W, −46 pts |
| Chromium still (2) | 2.27–3.59 W, 3–5 %; 14.0–14.3 14.1 / 18.6 | 2.40–3.07 W, 3 %; 14.1–14.2 14.2 / 18.8 | 0.0 / +0.1, level |
| **Chromium pulse (3)** | 4.03–4.26 W, 56–58 %; 45.1–59.3 (14.2) 53.1 / 61.4 | **3.76–3.93 W, 23–28 %**; **18.9–20.0** (1.1) 19.5 / 29.8 | **−33.7 / −31.6** |
| **Chromium group (3)** | 3.57–4.19 W, 30–34 %; 44.1–44.6 44.4 / 56.4 | 3.73–3.93 W, 25–26 %; 18.8–24.1 (5.3) 21.3 / 30.7 | **−23.1 / −25.7** |
| **Chromium heavy (2)** | sends 4.38–4.69 W, 60–61 %; 59.9–61.4 60.6 / 66.6 | sends 4.38–4.57 W, 28–29 %; 23.5–23.9 23.7 / 34.7 | **−36.9 / −31.8** |
| Firefox `frame_rate` 0 pulse (2) | 4.30–4.48 W, 29 %; 11.9 / 14.5 | 4.14–4.17 W, 28 %; 11.9–12.2 12.1 / 15.4 | +0.1 / +1.0, level |
| Firefox `frame_rate` 0 group (2) | 5.14–5.22 W, 35–36 %; 11.5–12.0 11.8 / 15.9 | 5.20–5.21 W, 36 %; 11.3–11.5 11.4 / 14.7 | −0.4 / −1.1, level |

**Result, performance** (2 runs a side: supporting evidence, not a second
test. Six a side are needed to resolve 1 ms in default Firefox, r8 F2;
the stage's six a side were met in `balanced` only, r15 F3):

| client, state | main | feat | f − m |
|---|---|---|---|
| default Firefox pulse | 9.36–9.61 W, 32 %; 26.3–26.7 26.5 / 34.4 | **6.31–6.41 W**, 13 %; **18.4–20.5** 19.5 / 31.3 | **−7.0** / −3.2; −3.1 W |
| default Firefox group | 6.74–7.25 W, 13 %; 25.2–26.8 26.0 / 34.0 | 7.17–7.18 W, 16 %; 25.8–27.2 26.5 / 32.9 | +0.5 / −1.0, level; +0.2 W |
| Chromium pulse | 6.05–6.58 W, 16–18 %; 52.7–57.0 54.8 / 64.3 | 5.71–5.85 W, 9–10 %; **11.7–15.5** 13.6 / 22.6 | **−41.2 / −41.7** |
| Chromium group | 5.92–6.33 W, 10–11 %; 42.4–51.7 47.1 / 56.0 | 5.66–5.84 W, 9–10 %; **11.8–13.1** 12.4 / 22.0 | **−34.6 / −33.9** |

**The heavy state: no hitch.** Feat's step writes in the sends phase
(batches a second; gap median / p99 / largest):

| | default Firefox | Chromium |
|---|---|---|
| heavy (2 runs each) | 20.0/s; 49.9 / 53.6–56.4 / 59.6–59.8 ms | 20.0/s; 49.8 / 56.5–58.9 / 61.0–65.0 ms |
| pulse, sends (6 runs / 3 runs, balanced) | 20.0/s; 49.9 / 51.4–56.2 / 55.2–59.3 | 20.0/s; 49.8 / 53.0–55.4 / 56.4–59.2 |
| pulse at rest | 20.0/s; 49.9 / 51.0–51.7 / 51.7–55.7 | 20.0/s; 49.8 / 51.0–51.1 / 51.4–55.6 |

No gap over 75 ms in any heavy or pulse run (balanced or performance). A
40-line reply moves a step by at most ≈ 15 ms (one 65 ms gap). The group
runs' p99 of 52–67 ms in the sends (largest 57–70) is the extra pass splitting a step period, not a
delay. Over 75 ms in the whole series: one gap of 75.5 ms (`m51-f-r2` default Firefox group at rest) and one of 350 ms: `m51p-f-r2` Chromium group,
**at rest** (1 of 1310), not under text. The text in the heavy state
costs nothing beyond the pulse state in default Firefox (feat 24.2
against 24.7; main 30.2 against 29.9). In Chromium a screenful a reply
costs ≈ 4 ms on feat (23.7 against 19.5), and main's hold (60.6) stays.

**Prediction (23:45) against the result.** Held: still and
`frame_rate` 0 level; Chromium pulse/group 19–21 from 44–53; no hitch.
Better than predicted: default Firefox pulse −5.2 ms (predicted −3 to −4).
Main's pulse in default Firefox costs 80 % CPU here (M46 54 %), so within
this series feat saves half a core, not adds one. The 80 % against 54 % is
not a different build or Firefox (r15 F4: M46 ran the same Firefox
161.0.1 and Chromium 158, the same 'frames' path, on `balanced` too): the
cores ran at a lower clock (cores 1.6–1.7 W against 3.2–3.4 W at the same
60 pictures a second), so the same work took more CPU time and less
energy; why the clock differed (night against afternoon, M46 before the
23:03 compositor cure) is not established. Client CPU % is comparable
only within one series; no CPU figure of M51 is set against M46's. Feat's 4.0–4.3 W and 31–32 % (M50's
45 refresh ticks a second) are **below** main's 5.3 W and 80 %, so the
rules' +3 W / one core do not come into it. In `performance` Chromium
reaches 12–14 ms, better than predicted.

**Verdict by the rules (stage 97, r9).**
- Faster text: default Firefox pulse −5.2 ms (balanced) and −7.0
  (performance), beyond both sides' spreads (2.1, 2.6; 0.4, 2.1). Chromium
  pulse and group −23 to −41 ms in both profiles. Heavy −6.1 / −36.9.
- No browser median 1 ms or more worse: the largest rise is +0.5
  (performance default Firefox group, level by r9), then `frame_rate` 0
  pulse +0.1. Pass.
- Chromium's slow tenth no more than 2 ms worse: still +0.1, the rest
  −25 to −42. Pass.
- Watts and CPU: no playing state over +3 W or one core against main.
  The largest rises are +0.2 W (performance Firefox group) and +4 points
  of a core (balanced Firefox group). Pass.
- Default Firefox group: −1.7 ms (balanced), +0.5 (performance), level by
  r9 in both, as in M46.

**A build candidate: pass on every rule, as predicted.** Merge only after
an independent method review (r15) passes. The eye check of the 20 Hz
steps in default Firefox and Chromium is the owner's (decided: 20 Hz
steps are within the approved look).

**For the method reviewer:**
1. The step-gap hook wraps a prototype setter in both builds. Check that
   main's vsync runs make no writes (they make none), and that feat's text
   would be the same without the hook (the M50 bench runs had no hook:
   feat Firefox pulse 23.1–26.6 there, 23.3–25.9 here).
2. The heavy state has no rest phase. Its W and CPU are the sends phase's,
   and there are only 2 runs a side.
3. The rest phase left out (plocate). The sends phase before it was
   normal (5.04 W). Check against the journal and the state lines.
4. Chromium pulse 3 a side over crossed blocks (1+2 / 2+1). Main's spread
   of 14.2 ms is r11 F3's held frame, one or two per run.
5. Main's default Firefox pulse at 80 % CPU against M46's 54 %: not a
   different build or Firefox (r15 F4): lower core clocks, the same
   Firefox; CPU comparable only within a series. Both builds ran in the
   same series.

Answered by the method review r15
(`notes/research/latency/review/r15-method-m51.md`, on `feat/99-step-all`):
items 1–5 by its F5, F4 (heavy), F2, F3 and F4 (80 %).

**Verdict (r15: PASS with notes): built** (ADR 0198 accepted; to be
confirmed at the merge).

### M53, 2026-12-08: other continuous animations in vsync browsers (goal 3, inventory)

Read-only (a series ran on the machine: no browser, build or test). Sources:
`src` at `main` 12510b90, ADR 0190/0194/0195/0196/0197, the trial logs of
stages 95–99 (M21, M27, M32–M34, M39–M41, M46–M48, M50) and their dumps
under `~/.cache/webcockpit-latency/s95–s99`. "By mechanism" means M50's two
mechanisms: **Chromium** holds the text while anything animates on its
compositor thread (the impl frame draws ahead of the text's main frame,
then the Wayland frame-callback gate: 28–50 ms after the DOM change against
9), and while the renderer still observes BeginFrames (≈ 48 ms after any
frame) the rAF waits for the next NORMAL BeginFrame (≈ +3 ms); **default
Firefox** holds it while its compositor observes vsync, which it keeps
doing until more than `gfx.vsync.compositor.unobserve-count` (10) vsyncs
pass without a composite, so **any page paint at more than ≈ 6 Hz** keeps
it observing (the stepped 20 Hz pulse: 25 ms against 12). Chromium figures
by S3 unless marked T/T~ (older rules; T~ may take a commit before the
text's); Firefox by rule W; `balanced`, unprompted, unless said.

| what | how it moves | in play | Chromium | default Firefox | measured | treatment within the look |
|---|---|---|---|---|---|---|
| timers' pulse | CSS `infinite` opacity (compositor) | while a timer ends | **holds** | **holds** | M46: 65.7–74.7 → stepped 18.2–21.2; FF 27.6–29.9 → 24.3–25.8 | stepped 20 Hz ('asap', ADR 0197); everywhere in M51/ADR 0198 |
| group fills | `transition: transform 0.4s` per Group.Update | a fight (3/s) | **holds** | **holds** | M46: 53.3–66.5 → 21.0–21.4; FF 26.9–27.2 → 24.5–26.3 | as the pulse |
| balloons (setting off by default) | Web Animation flight on the compositor + a rAF loop for the rig + ≈ 12 CSS `@keyframes` on rig and passenger + 320/430 ms one-shots | while one flies (≈ 20–30 s; kills, level, death, achievement) | **holds** | **holds** | Chromium `bal:10` 28.1–31.7 against 13.8–14.6 (M32), 30.1–30.8 (M47); flight by the loop, no WA, 25.1–26.5 (M33/M34, T~). FF 29.0–29.5 against 16.4–17.2 (M32), 27.2–29.4 (M47); hidden balloons 28.9, one moving 12 px dot 28–30 (M33/M34) | stepping only by the owner's goal 2 choice (proposal B) |
| sky on the placeholders | the weather worker's OffscreenCanvases (worker rAF); FF: content over 15 Hz (rain, transitions and sunset's sky selection 30; snow, birds, a shooting star 60); Chromium: everything but a settled day (night 12, cloudy 20, since M39) | weather on (the default): FF busy skies only, Chromium most of the time | **no** | small | Chromium night 13.6–15.0, cloudy 14.4–15.0 against off 14.1–14.3 (M41; `performance`: faster than off), busy 60 Hz 11.2–14.0 against 14.0–14.9 (M21, T). FF busy 60 Hz 15.1–18.8 against 11.9–12.5 (M21) | none needed in Chromium; FF: a lower rate is visible, not proposed |
| sky on the page path | worker posts bitmaps; the page draws them on its 2d canvases (a main-thread paint per frame) at the content rate: settled day 3 Hz, night 12, cloudy 15 (FF only) | weather on: FF on any slow sky, Chromium a settled day only | no (day 13.5–13.8 against 14.1–14.3, M41) | **holds**, by rate | FF night 21.0–21.9, cloudy 18.6–19.0, still day 13.3–15.3 against off 11.4–11.9 (M41); night 18.0–21.9 (M39) | none page-side (a lower rate is visible); the count-0 tip (proposal A) |
| start page sky | main-thread rAF canvas loop, 60 steps/s (M48); `wc-so-breathe` CSS `infinite` on a mark | start page only; disposed when it hides | (would hold) | (would hold) | no text on the page. The Enter MUME transition (Web Animations: zoom 0.45–6.3 s, fade 2.3–6.3 s, the sky loop running) is over the cockpit while it connects: the first lines may come in it. Not measured | nothing (one-shot, the login's lines; a change is visible) |
| map script-mark blink | map worker at 15 Hz while a mark blinks; each frame drawn on the page's 2d canvas (ADR 0190) | while a script's mark blinks (rare; `ms` Infinity until unmark) | ≈ +3 ms by mechanism (no compositor animation; renderer observing) | **holds** by mechanism (as the night sky) | only `frame_rate` 0: 12.3–12.8 against 11.8–11.9 (M40) | nothing built; slowing the blink shows (M40) |
| Statistics pane slide-ins | Web Animations, 200 ms transform + opacity (card, row) | each kill, while the pane is shown | **holds** by mechanism, ≈ 250 ms after a kill | **holds** by mechanism, same window | not measured; falls exactly on a kill's burst of lines | proposal C (measure first) |
| map loading bar / fade | 220 ms transform / 250 ms opacity transitions | while a map loads (start, map change) | holds by mechanism, one-shot | holds by mechanism | not measured | nothing |
| hover fades, comm column | 0.12–0.25 s opacity/colour transitions (dock head, comm handle, stones' `+`, tabs); comm column `width 0.18s` | pointer over them; fold/drag | holds while running, one-shot | as Chromium | not measured | nothing (user-driven) |
| clock ring, comm ages, timers' 1 Hz count | single writes by timers (3–9 s, 30 s, 1 s), no motion | clock synced; a list; timers running | ≈ none (a 48 ms observe tail after each) | small by mechanism (a 1 Hz paint keeps the compositor observing ≈ 170 ms of each second) | `frame_rate` 0 clock 12.1 against 11.8–11.9 (M40); vsync not measured | nothing |
| caret blink | a 500 ms class toggle (ADR 0044) | only with `cursor-blink` on (off by default, ADR 0191) | ≈ none | small by mechanism (≈ a third of the time observing) | not measured (the bench runs it off) | nothing |

**Which hold the text.** Measured: the pulse and the group fills (in hand:
M51), the **balloons in both browsers** (Chromium ≈ 30 against 14, default
Firefox ≈ 28–29 against 13–17), and the **sky in default Firefox** (the
page path at night ≈ +10 ms, cloudy ≈ +7, a still day ≈ +2–3; the
placeholders on a busy sky ≈ +3–7). **Chromium is not held by the sky**:
its placeholders (night, cloudy, busy) and its 3 Hz day page path read at
or below the weather-off figure in M21, M39 and M41. The worker's
OffscreenCanvas frames go to viz as their own surface and are no animation
on the renderer's compositor thread, so M50's first mechanism has nothing
to act on (hypothesis: fits every figure, not traced). By mechanism, not
measured: the Statistics pane's slide-ins (on every kill, exactly when
lines come), the script-mark blink in default Firefox, and one-shots (map
loading, hover fades, the Enter MUME transition).

**The start page's question** (does a rAF loop hold the text like a
compositor animation?): yes in default Firefox, the same 28–29 ms (M33:
the flight written by the loop 30.1, by a 16 ms timer 28.8, hidden
balloons 28.9: anything that paints every frame); in Chromium a little
less (25.1–26.5 T~ against 29.1 for the compositor flight: no impl-thread
draw ahead, but the renderer always observing and the main thread busy).
It does not matter there: the start page has no text and its sky is
disposed when the cockpit shows; only the Enter MUME transition overlaps
the first lines.

**Proposals** (nothing built; each needs a series):

- **A. Default Firefox, `gfx.vsync.compositor.unobserve-count` = 0** (M50
  fix 2) covers the sky too, by mechanism: a 12–15 Hz page path paints
  every 4–5 vsyncs, so with 0 the compositor stops observing between
  frames, as with the 20 Hz steps (M50: −8 ms). Predicted: night 21 →
  ≈ 13–15, cloudy 19 → ≈ 13–15; balloons little (a paint every vsync
  leaves nothing to unobserve). Measure in M50's tip series: default
  Firefox night and cloudy (`wx-sky:quiet`, page path), `bal:10`, pulse
  stepped, still; six runs a side; watts and client CPU (the compositor
  waking per frame instead of per vsync).
- **B. The balloons in vsync browsers, after the owner's goal 2 choice.**
  If he picks steps (60 Hz even, or 30 Hz), the same steps in Chromium
  remove the compositor-thread animation (M46's pattern), but the
  renderer would observe BeginFrames all the time at 30–60 Hz and the rig
  repaints each step (M32: the parts are 3 ms and a third of Chromium's
  CPU). Predicted Chromium 30 → ≈ 20–25 (M33's loop-written flight read
  25–26.5 T~ at 60 Hz). Default Firefox gains little at any rate ≥ 6 Hz
  (≈ 28 → 25, the pulse's −3 to −4). Measure: a seeded flight (`bal-seed`
  in the bench build first, M47), `bal:10`, Chromium S3 and default
  Firefox, the stepped flight against the compositor flight, four runs a
  side, plus the glass recorder's uneven pictures in each browser. A
  change of the balloons' look in vsync browsers is the owner's.
- **C. The Statistics pane's slide-ins: measure first.** A bench state
  with the pane shown and a kill folded into each send (the run's events,
  `src/runs/events.ts`), slide against no slide (a trial flag:
  `animate` skipped), Chromium S3 and default Firefox, two runs a side
  as a screen. If the lines after a kill are held, the options are all
  visible (the slide stepped at 20 Hz: 4 pictures in 200 ms; no slide;
  the slide started after the burst): a proposal with clips, not a build.
- Nothing proposed for the sky placeholders in Chromium (not held), the
  script mark (rare; measure only if a bench state for it comes back:
  M40's `q-mark` lived on the unmerged `trial/97q`), the one-shots, the
  1 Hz writes and the caret.

### M48b, 2026-12-08: the start sky's final series (goal 1)

**Builds.** `s99/dist-m99s` = `bench/99s-main` e25a9cbe, `s99/dist-f99s`
= `bench/99s-feat` e6ebc44c (`.commit` files checked; both = their
branch + BENCH95/96/98 + BENCH99S, the sky's paint counters on
`window.__wcSkyBench`). `git diff bench/99s-main bench/99s-feat -- src`
is `src/start/sky/index.ts` only, the same hunks as `feat/99-sky`
428e26c7 (ADR 0199 after r14; one context line differs by the BENCH99S
import). Runner `run-m48b.sh`, `series-99-m48b.sh`, `reduce-m48b.mjs`,
glass `glass-sky-99.sh`, `sky-glass-99.mjs`, recorder
`s99/glass-sky/glass-cap` (all on `feat/99-sky` 5bc1cf29). Port 5504.
Dumps `s99/m48b-*`, `s99/m48b-reduced.txt`, `s99/m48b-glass.txt`, log
`s99/m48b.log`; prediction `s99/notes-m48b.txt` (00:06, before the first
run; the series waited for M51's `GO-M48b`).

**Runs.** 02:19–03:42. Part 1 (watts, `WC_START=1`, 15 s warm-up, 45 s
idle on the start page; day 13:00 fair, night 23:00 clear): ABBA by
profile (`balanced` r1, `performance` r1, `performance` r2, `balanced`
r2) and by build inside each; per profile, state and build Firefox
`frame_rate` 0 ×3, default Firefox ×3, Chromium ×1; one cockpit run per
build (`balanced` r2). 58 runs, 56 counted (the two cockpit runs: see
below). Part 2 (glass, `balanced`): one recorder, one fixed box
(40,160,560,280 logical), sub-blocks main, feat, feat, main; 12 runs of
30 s recorded, about 13 min of recorder life. **Machine:** mains
(`Full`) in every state line, `LockedHint=no`, every block on its
profile, the trap restored `balanced` at 03:41:56. Hyprland idle 0.0–0.2
% at every block's start and end, 0.5 % after the glass part, **0.7 % at
03:42:13** (`HYPR_IDLE_WS=9 hypr-idle.sh 10`, after the series; the cure
left to the main session). During the recordings Hyprland rose from
8–10 % of a core (first sub-block) to 28–40 % (the rest): M49's
degradation, but the recorder got 1 800 frames in 30 s in every run and
main's two sub-blocks (before and after the climb) read the same.

**Result** (package W, idle phase, median of three runs ± half the range;
client CPU; every feat `frame_rate` 0 run's clock `timer`, every other
feat run `raf`; main has no clock attribute):

| profile, sky | Firefox `frame_rate` 0 main | feat | feat − main | default Firefox main / feat | Chromium main / feat | feat `frame_rate` 0 − default Firefox |
|---|---|---|---|---|---|---|
| `balanced` night | 37.7 ±1.7 (163 %) | **14.9 ±0.4** (90 %) | **−22.8** | 10.8 / 10.8 (75 %) | 7.0 / 6.3 | **+4.1** |
| `balanced` day | 36.4 ±0.8 (163 %) | **13.0 ±0.3** (83 %) | **−23.5** | 8.8 / 8.9 (73 %) | 6.3 / 5.7 | **+4.0** (just over) |
| `performance` night | 38.8 ±0.6 (162 %) | **19.4 ±0.3** (47 %) | **−19.4** | 14.7 / 14.8 (28 %) | 9.2 / 9.3 | **+4.6** |
| `performance` day | 36.5 ±0.3 (163 %) | **16.8 ±0.5** (48 %) | **−19.7** | 13.2 / 13.3 (29 %) | 8.4 / 8.8 | **+3.5** |

The sky's engine a second: main under `frame_rate` 0 about 118 000–121 000
loop steps, bodies 36 (night) / 11 (day), clouds 36; feat 60 steps,
bodies 30 / 10, clouds 30, as default Firefox and Chromium on both
builds. Pictures a second under `frame_rate` 0: main 111, feat 104–107
(default Firefox 42–60).

- **The saving:** −19.4 to −23.5 W, CPU 163 % → 47–90 %, every feat
  `frame_rate` 0 run on the timer at 60 steps a second. Which test engaged
  it is not known (r16 F7): these builds stand on a `main` before ADR 0198,
  where the quiet page's own test also said 'asap' (`quietClock` `timer`
  in every `frame_rate` 0 run) and the sky takes the timer from the page's
  answer too. After ADR 0198 only the sky's own test can engage it: checked
  on `main` as merged (M48c). Absolute watts are not compared with M48's
  (r16 F10: default Firefox fell 2.5–3.4 W between the two evenings, a
  machine-state shift; each series' internal comparisons stand).
- **Level elsewhere:** default Firefox feat − main +0.0 to +0.1 W,
  Chromium −0.7 to +0.4 W (one run a side), CPU level.
- **The glass** (box 40,160,560,280, `balanced`; new pictures a second,
  refreshes between two new pictures 1 / 2 / 3 / 4+ %, share off the
  most common spacing; median of two runs). The box saw the sky in every
  run (30–42 new pictures/s):

  | arm | night (stars, bodies 30 Hz) | day (clouds 30 Hz, bodies 10 Hz) |
  |---|---|---|
  | main `frame_rate` 0 (36 Hz spin) | 35.5/s, 31 / 68 / 1 / 0, off 32.0 % (31.6, 32.3) | 42.0/s, 57 / 43 / 0 / 0, off 43.0 % |
  | **feat `frame_rate` 0 (timer)** | **30.0/s, 8 / 84 / 8 / 0, off 16.0 %** (10.6, 21.4) | 38.6/s, 48 / 48 / 4 / 0, off 50.6 % |
  | feat default Firefox (frames) | 29.9/s, 10 / 81 / 9 / 1, off 19.3 % (20.7, 18.0) | 37.2/s, 46 / 47 / 7 / 0, off 51.7 % |

  At night the timer's pictures are **more even than main's** (16 %
  off the 2-refresh rhythm against 32 %) and **no less even than**
  default Firefox's frames (19 %; the timer's two runs, 11 and 21 %,
  bracket the frames' 21 and 18 %, so two runs a side cannot tell 16 from
  19 %); its held pictures (3 refreshes, 8 %) are as frequent as on
  frames (9 %). Frames are not "off near 0": about 19 % is this box's
  floor with the recorder and compositor (r16 F6). By day two layers at 30 and 10 Hz mix, so
  "off" (about 50 %) is the mix, not unevenness; there too feat equals
  default Firefox's frames (holds 4 % against 7 %). **No extra
  unevenness.**
- **The cockpit run** (Firefox `frame_rate` 0, 40 sends, 20 s idle, one a
  build): the sky's root gone and 0 sky paints between the verifies on
  both; send → commit median / p90 **12.5 / 16.6 ms (feat) against 12.8 /
  16.7 (main)**, idle 3.5 / 3.2 W. Both runs are marked INVALID by the
  lib's weather check ("the weather is not off"): a runner fault, the
  series' own `VERIFY_PAGE` has no `weather` / `weatherLayers` fields, so
  the check cannot pass; `WC_WEATHER=off` was set and the damage boxes
  are the same on both builds. One run a build cannot show "level" at
  r9's standard; r16 F4's reading: the change's code does not run in the
  cockpit (the engine is disposed when the start surface hides, its timer
  cleared), and one run a build read 12.5 vs 12.8 ms send → commit. Main's
  sky had not begun its spin before it was disposed (the counters show
  ~60 steps a second for its ~6 s; the spin starts at about 6–7 s, r16
  F5), so these runs compare "sky gone" with "sky gone". Send → frame
  shown is not taken in Firefox.
- **Prediction:** right on main (37–39 W), the saving, default Firefox
  and Chromium level, the cockpit run, and the glass's main-against-feat
  (feat more even than main). Wrong on the pass line (predicted a pass
  with one cell at risk: three cells are +4.0 to +4.6), and on default
  Firefox's glass (predicted near 0 % off at night: 19 %). Not confirmed:
  feat engaging "within the first second (own test)": when, and by which
  test, was not read (r16 F5, F7).

**Verdict by the stage 97 rules and M48's pass line: the pass line is
missed by 0.0–0.6 W in three of four cells** (`balanced` night +4.1,
`balanced` day +4.0, `performance` night +4.6, beyond the runs' spread
only at `performance` night; `performance` day +3.5 passes). Every other
part passes: feat − main −19 to −24 W under `frame_rate` 0, level in
default Firefox and Chromium, the glass shows no unevenness beyond
frames (less than main), the cockpit run shows the sky gone and the text
level (one run, flagged by a runner fault). As a watts-only change it
costs the text nothing that was measured. The line was declared before
the series, so it is reported as missed, not read as met; it does not
gate the build (stage 97's rules ask an invisible watts-only change to
cost the text nothing and pass review, not to reach the goal's target).
Instant paint on the start page stays **3.5–4.6 W (27–45 %) over default
Firefox**, 81–85 % of its excess gone: goal 1's "about default Firefox's
watts" is not reached. **The rest is mostly CPU-core power** (+3.3–3.7 W
in the cores, +10–19 points of client CPU), per sky step, **not traced**.
It is not the ~100 pictures a second instant paint commits: with the sky
off those cost less than default Firefox's page (M48). A Gecko profile
would tell. **(r16: PASS with notes**, `notes/research/latency/review/r16-method-sky.md`
on `review/r16`: build ADR 0199 after the engagement check on the merged
build, F7, M48c; the cockpit runs need no rerun; for the future, give
`series-99-m48b.sh`'s `VERIFY_PAGE` the lib's weather fields.)

### M54, 2026-12-08: powwow (goal 6)

**Set-up.** powwow 2.0.0 (github.com/MUME/powwow 2c702349, built outside
the repo in `s99/powwow/`, README §10) in kitty through MMapper, as tt++
and Mudlet in M41/M42: bare (`--no-config`) and loaded
(`loaded/powwow/loaded.pow`), beside Firefox instant paint weather off
(`s97/dist-f97b`, the M41/M42 page) and bare tt++ through MMapper as
anchors. Runner `run-m54.sh` (series `series-99-m54.sh`, port 5505),
reduction `m54-numbers.mjs` → `review/m54-numbers.json`, links
`m54-links.mjs`. ABBA by profile: p r1 03:45, b r1, b r2, p r2 –04:24;
every row × u/c once a block, shuffled then reversed, 80 sends a run:
32 runs, **0 INVALID**, no NOTE (every loaded run fired its triggers and
clock, logs complete, no powwow left). Prediction `s99/notes-m54.txt`
(02:19, before GO-M54 at 03:45). Mains (`Full` in all 72 state lines),
`LockedHint=no`, every run on its stated profile (`performance` epp
`performance`; `balanced` epp `balance_performance`), Hyprland idle
0.0–0.3 % before and after every block; profile restored to `balanced`
(04:24). No recorder in this block.

**Result** (mean of the two runs' medians / slow tenths, ms; run values in
`review/m54-numbers.json`):

| | `performance` u | c | `balanced` u | c |
|---|---|---|---|---|
| Firefox, instant paint, weather off | 6.1 / 7.0 | 6.0 / 6.8 | 11.4 / 14.0 | 13.9 / 16.8 |
| tt++ through MMapper | 6.2 / 10.8 | 6.6 / 10.6 | 6.5 / 11.9 | 9.0 / 13.2 |
| **powwow through MMapper** | **1.7 / 1.9** | **1.1 / 1.3** | **2.8 / 4.6** | **2.9 / 5.0** |
| powwow through MMapper, loaded | 1.4 / 1.9 | 1.4 / 1.6 | 3.3 / 5.3 | 3.9 / 5.7 |

Package W during the sends: powwow 3.8–4.3 (u) and 5.0–6.3 (c) on
`performance`, tt++ 3.6–4.4 and 5.1–5.9, loaded powwow +0.3 to +0.9 W
against bare (means of the runs; −0.2 to +1.4 by round; within about
1 W); client CPU 0–4 % for every terminal row. Key → command on the wire
(c): powwow 0.5–0.7 ms, tt++ 5.6–6.9.

**Verdicts (r9's rule: ≥ 1 ms and more than either row's run spread):**
- **powwow vs tt++: faster on every cell**, 3.7–6.1 ms in the median and
  7.3–9.3 in the slow tenth, both profiles, both scenes. powwow has no
  tick: it draws a reply in the pass of its `select()` loop that reads it;
  tt++ waits for its ~10 ms tick.
- **powwow vs Firefox instant paint: faster on every cell**, 4.4–4.9 /
  5.1–5.5 ms on `performance`, 8.6–11.1 / 9.4–11.8 on `balanced`.
- **powwow loaded vs bare: level** in 7 of 8 cells (−0.3 to +0.7 ms). The
  eighth, `balanced` typed median, is +1.1 ms (spreads 0.7 and 0.3): later
  by the letter of the rule, by a hair. The loaded row's 4 Hz redraws
  can bias a send either way: first by chance (at most 0.6–2.8 % of
  sends), or late when one lands just before the reply (kitty's repaint
  delay; 0–6 sends of 79 a run). In the `balanced` typed cell there were
  0 and 2 such sends, and leaving them out moves the median by < 0.1 ms:
  the +1.1 ms is the profile's own cost (12 matched lines a reply, each
  written to a file), small and real. Loaded powwow stays 5 ms ahead of
  tt++ there.
- Prediction: the anchors held on `performance`; on `balanced` tt++'s
  medians fell outside 7.5–8.5 (6.5 u, 9.0 c, its tick's phase) and
  Firefox's u median was 11.4 against 12–13; slow tenths as predicted.
  powwow bare 2–3.5 / 3–5 (`performance`)
  read faster than predicted (1.1–1.7 / 1.3–1.9); `balanced` 2.5–4.5 /
  4–7 held; loaded level held except the one cell above.

**Background commits (the caveat).** Loaded powwow's 4 Hz delayed
command redraws the prompt row: 3.5–4.5 extra kitty commits/s
unprompted, so a commit that is not the text may come first in 0.6–1.2 %
of sends (rate × median). Typed, every kitty row has about 3 commits/s
in the quiet stretches (tt++ and bare powwow too, so kitty's own, not
powwow's), 6.5–7.3/s loaded: shares 0.3–0.9 % bare powwow, 0.9–2.8 %
loaded powwow, 2.0–3.6 % tt++: bounds only. In the dumps (r17) every
bare-powwow send had exactly one commit within 30 ms and nothing painted
for hundreds of ms after it: the first commit is the reply, complete, in
632 of 632 bare-powwow sends; in the loaded sends that painted twice
within 20 ms the first commit came at the bare row's latency and the
second +5 to +20 ms later.

**Anchors against M41 and M42** (`m54-links.mjs`, r12's way, 16 link
comparisons each): against M41 15 of 16 level; the one is `balanced`
tt++ unprompted median, 6.5 against 7.9 (−1.4, sooner; M42 7.9 too).
Against M42 14 of 16 level (the same tt++ cell, and `balanced` tt++ typed
median 9.0 against 7.8, +1.2 later). Firefox instant paint is level with
both on all 8 cells (largest −0.9). tt++ on `balanced` moves ±1.4 ms
between series (its tick's phase); its slow tenths are level.

**The main chart's row.** Bare powwow, as tt++ and Mudlet are bare there
(the loaded row: one line, "loaded powwow reads the same, ~1 ms later on
`balanced` typed"). Figures: mean of the run medians / slow tenths, by
scene, per profile, as M41's rows:
`performance` u **1.7 / 1.9**, c **1.1 / 1.3** (the main chart);
`balanced` u **2.8 / 4.6**, c **2.9 / 5.0** (the balanced chart).
Mixing series: what the chart shows (powwow minus M41's tt++) differs
from the same-series gap by at most 0.5 ms on `performance` (c slow
tenth −8.8 against −9.3) and 1.4 ms on `balanced` (u median −5.1 against
−3.7); against M41's Firefox instant paint at most 0.9 (`balanced` u
slow tenth). Every verdict is the same either way. A footnote as
Cockpit's: "powwow 2.0.0 through MMapper: measured in a third series
(2026-12-08), without GMCP (powwow refuses it); in that series bare tt++
read 6.2 / 10.8 and Firefox with instant paint 6.1 / 7.0 for text on its
own" (`balanced`: 6.5 / 11.9 and 11.4 / 14.0). powwow is the fastest row
on the chart, ahead of Mudlet (M41 4.5 / 5.1, 3.8 / 4.3).

**Caveats.** No GMCP in either powwow row (it answers WILL GMCP with
DONT), so it does less than tt++ with GMCP on would; the bare tt++ row
gets no GMCP either (MMapper passes it only to a client that asks).
Measured in kitty, keys by `wtype`. powwow's draw is one write per loop
pass (its 4096-byte output buffer; always enough here), so its time is
MMapper's hop and kitty's paint, about 1 ms; tt++ waits for its ~10 ms
tick (its fastest sends equal powwow's). Every kitty row is timed with a
0.4 KB reply, which kitty draws at once; over 1 KB it waits up to 3 ms
more (its `input_delay`), for powwow and tt++ alike.

**Verdict (r17: PASS with notes;
`review/r17-method-powwow.md`).** The 1.1–1.7 ms on `performance` is
real: the first commit is the reply's whole text, measured from the same
point and with the same server bytes as tt++. Figures, verdicts, anchors,
the chart rows and the footnote checked; N1–N4 (wording only) applied
above. powwow joins the main chart as a bare row (`performance` u
1.7 / 1.9, c 1.1 / 1.3; `balanced` u 2.8 / 4.6, c 2.9 / 5.0), the loaded
row as one line of text.

### M48c, 2026-12-08: the start sky's engagement on `main` as merged (goal 1, r16 F7)

After ADR 0198 only the sky's own test (`SKY_ASAP`) can put its loop on
the timer; M48b's builds predated it (r16 F7). **Build:** `s99/dist-k99`
= `bench/99-final` ffef18d7 (`main` 543f7cd3, with ADR 0198 and ADR 0199
merged, + BENCH95/96/98/99S as `bench/99s-*`). **Checks first:** typecheck
and the full unit suite pass on `main`; e2e `start-sky-clock.spec.ts` and
`quiet-page.spec.ts` pass alone (port 5504). At 4 workers the Firefox
`frame_rate` 0 quiet-page case fails now and then (its 15–23 steps a
second bound, or a step gap): 5 of 48 repeats on `main` before the sky's
merge (32cd95aa), 4 of 48 after: a load flake of that spec, not the sky.
`start-sky-clock`'s vsync case read under 20 animation frames a second
once at 4 workers (headless Firefox under load), passing on reruns.
**Runs:** `run-m48c.sh` (`series-99-m48b.sh`, `WC_START=1`, 45 s idle),
Firefox `frame_rate` 0, day and night ×2, `balanced`, 04:32–04:37, mains
(`Full`), unlocked, Hyprland idle 0.0 % before and 0.1 % after, no glass,
MEASURING held and removed by the trap.

| sky | package W (runs) | client CPU | pictures/s | sky steps / bodies / clouds a second | clock |
|---|---|---|---|---|---|
| day | 13.2, 13.1 | 83 % | 105 | 60 / 10 / 30 | `timer` |
| night | 14.9, 15.8 | 89 % | 106 | 60 / 30 / 30 | `timer` |

At the first verify (15.4 s) every run had painted 843–844 steps: about
60 a second from the load, so the sky never spun before its own test
took it to the timer (main's spin would read over a million). Watts in
M48b's feat range (13.0 day, 14.9 night on `balanced`; night's second
run 15.8). **The M48b figures stand for the merged code.**

### M52, 2026-12-08: a settings tip for default Firefox (goal 3, below 20 ms)

**Question.** Is `gfx.vsync.compositor.unobserve-count` = 0 (M50 fix 2,
M53 proposal A) a tip for players on default Firefox, beside
`layout.frame_rate` 0? The page cannot set it (a startup pref).

**Set-up.** One build, `dist-f99` (bench/99-feat a5f18fea: stepping in
every browser, = main after ADR 0198); the arm is the pref in the
profile's `user.js` (A default 10, B 0). ABBA by arm (a-r1 b-r1 b-r2 a-r2),
shuffled within each block, `balanced` (checked, never changed), port
5509, no recorder, Firefox 161.0.1. Mains (`Full` in every state line),
`LockedHint=no`, Hyprland idle on ws 9 0.1–0.2 % before and after every
block. Machine time 04:39–06:18 (98 min). Prediction `s99/notes-m52.txt`
(02:38, before the first run). 48 runs: default Firefox still 4 a side,
pulse 6, group 4, night 3, cloudy 3 (night and cloudy 2+1 / 1+2 crossed
between blocks; M41's sky states, `wx-sky:quiet`, the page path),
balloons (`bal:10`, M47) 2; Firefox `frame_rate` 0 still and pulse 1 a
side (sanity). Each run 80 unprompted sends + 60 s at rest (package W,
client CPU); text by time, rule W. Tools (main 195e86d4): `run-m52.sh`,
`series-99-m52.sh`, `reduce-m52.mjs`; dumps `s99/m52-*`, reduction
`s99/m52-reduced.txt`. **Checks:** every run's `user.js` was copied while
the browser started (`<dump>.prefs`, 48 of 48) and holds exactly its
arm's prefs; every run 'timer' with 0 tests, the pulse paused:8, the
fills paused, the weather on in the sky and balloon states, 12 balloons
flown a balloon run; no INVALID but the pulse's known "fewer than four
stones". One rest reading lost: `m52-b-r1` B balloons read package
−4357 W at rest (the energy counter wrapped; cores 5.56 W, as its sends
phase); its rest W is left out (its sends phase 11.30 W against A's
11.03–14.18). Corrected for the one wrap of the counter
(`max_energy_range_uj` 262143328850; r18 F3) it drew **11.32 W** at rest
(cores 5.56 W): the B balloon pair 11.20 and 11.32 against A's 11.11 and
11.22, **+0.10 W, level**.

**Checks (r18 F2): Firefox acted on the pref.** Firefox's Wayland vsync
source asks for a frame callback (`{Default Queue} wl_surface.frame` /
`wl_callback.done`) only while something observes vsync; with count 0
the compositor stops observing sooner. Callbacks per run (sends + 60 s at
rest):

| state | A (pref default) | B (count 0) |
|---|---|---|
| still | 1699–1717 | 818–836 |
| pulse | 6749–6972 | 5118–6740 |
| group | 6719–6851 | 5726–5804 |
| night | 6774–6894 | 5623–5711 |
| cloudy | 6752–6829 | 5883–5999 |
| balloons | 6802, 6862 | 6781, 6797 |

In five of six states every B run is below every A run (20 of 20 B runs);
the balloons paint every vsync, so there is nothing to unobserve (their B
runs rest on the `.prefs` copies). In the B pulse runs the callback count
orders the run medians exactly (Spearman 1.0: 5118 → 18.0 … 6740 →
22.9): B's spread is the pref's own behaviour by session. `frame_rate` 0
runs have no vsync loop (45–47 callbacks).

**Result** (default Firefox unless said; W and CPU at rest; text: the
runs' medians min–max (spread) mean / slow tenth mean; B − A of the
means, r9):

| state | A: pref default | B: unobserve-count 0 | B − A |
|---|---|---|---|
| still (4) | 2.02–2.15 W, 1 %; 11.7–11.9 (0.2) 11.8 / 14.8 | 1.92–2.26 W, 1 %; 11.8–12.4 (0.6) 12.1 / 15.0 | +0.3 / +0.2, level; W −0.03 |
| pulse (6) | 4.00–4.21 W, 31–32 %; 21.0–27.2 (6.2) 24.6 / 35.5 | 4.03–4.30 W, 30–32 %; 18.0–22.9 (4.9) **20.5** / 31.6 | **−4.1** / −3.8, level by r9 (spreads 6.2, 4.9); W +0.03, CPU −0.4 |
| group (4) | 4.31–4.53 W, 38–39 %; 25.9–26.7 (0.8) 26.3 / 35.0 | 4.48–4.67 W, 38–39 %; 21.3–25.3 (4.0) 23.9 / 33.9 | −2.5 / −1.1, level by r9 (B's spread 4.0); W +0.16 |
| night (3) | 6.56–6.82 W, 34–35 %; 19.6–21.1 (1.5) 20.5 / 29.3 | 6.55–6.84 W, 34–35 %; 13.9–15.5 (1.7) **14.7** / 27.0 | **−5.8** / −2.3, **different**; W −0.02 |
| cloudy (3) | 6.92–7.90 W, 40–41 %; 19.4–20.1 (0.7) 19.8 / 28.8 | 7.10–7.22 W, 41 %; 14.9–17.7 (2.8) **16.1** / 26.9 | **−3.7** / −1.9, **different**; W −0.10 |
| balloons (2) | 11.11–11.22 W, 117 %; 28.2–28.8 (0.6) 28.5 / 35.6 | 11.20 W (1 run), 115 %; 27.9–30.1 (2.2) 29.0 / 36.5 | +0.5 / +0.9, level |
| `frame_rate` 0 still (1) | 2.46 W, 2 %; 11.9 / 13.8 | 2.45 W, 3 %; 12.4 / 14.3 | +0.5 / +0.5, level (one run a side) |
| `frame_rate` 0 pulse (1) | 4.31 W, 28 %; 12.2 / 14.9 | 4.26 W, 28 %; 12.0 / 14.6 | −0.2 / −0.3, level |

**The pulse.** The run medians spread more than in M50 or M51 (A
21.0–27.2, B 18.0–22.9; M51's feat 23.3–25.9), so the −4.1 ms reads level
by r9 although the two sides barely overlap: three of B's six runs are
below A's lowest, three of A's above B's highest (rank sum: Mann–Whitney
U = 4.5, n = 6 + 6, two-sided p ≈ 0.03). M50's two B runs (17.1, 17.1)
were the low end of what B gives; the gain is about half M50's −8 to −9.
The group fills (−2.5, B's spread 4.0) behave the same way, less
strongly. Slow tenths are lower in every moving state but the balloons
(−1.1 to −3.8).

**Prediction (02:38) against the result.** Held: still, balloons and
`frame_rate` 0 level; night −5.8 (predicted −5 to −8, B 14.7 within
13–15); cloudy −3.7 (−3 to −6); no watts or CPU (largest +0.16 W, group).
Missed: pulse −4.1 (predicted −7 to −9, B 20.5 against 16–18) and group
−2.5 (predicted at least −4).

**Verdict by the rules (stage 97, r9).**
- Faster text: night −5.8 and cloudy −3.7 ms, beyond both sides'
  spreads; pulse −4.1 and group −2.5 by the means, level by r9.
- No median 1 ms or more worse: the largest rise is +0.5 (balloons,
  level; `frame_rate` 0 still, one run a side). Pass.
- No state over +3 W or one core: the largest rise is +0.16 W and
  +0.5 points of a core. Pass. M50's open watts question (+0–0.4 W) is
  answered: nothing measurable at rest in any state.
- **Recommend it as a second Firefox tip** in the report and About, after
  `layout.frame_rate` 0, for players who keep the installed refresh: it
  takes 4–6 ms off text that arrives while the sky shows night or clouds
  or a timer pulses, costs nothing measurable on a still page or in
  watts, and does nothing for the balloons or under instant paint
  (harmless there). Not a different result for the pulse by r9: say
  "about 4 ms" for it, not M50's 8. Into the report only after the
  method reviewer.

**Suggested wording (About, under the Firefox tip):** "If you keep
Firefox's normal refresh, a second setting helps while something on the
page moves (a night or cloudy sky, a pulsing timer): in about:config set
`gfx.vsync.compositor.unobserve-count` to 0 and restart Firefox. Text
then comes about 4–6 ms sooner in those moments; nothing changes on a
still page, and we measured no extra power. It applies to every site in
that Firefox; easy to undo. With `layout.frame_rate` 0 it is not needed."

**Verdict (r18: PASS with notes;
`notes/research/latency/review/r18-method-tip.md`).** The tip goes into
the report and About. The pulse: "about 4 ms sooner on average (24.6 →
20.5), from about 2 to 7 ms depending on the session; level by the
stage's strict rule (run spreads 6.2 and 4.9), block means and rank tests
agree" (permutation p = 0.019, Mann–Whitney p ≈ 0.03; not M50's −8). The
group: "about 2 ms, not certain", not in About. Night and cloudy: three
runs a side, every run with the pref below every run without (not
"significant"). Wording N1–N4: name the cases (night or cloudy sky, a
pulsing timer; not the balloons); "no change we could measure on a still
page" (+0.3, level); "on our laptop" and the setup (Linux/Wayland, 60 Hz,
Firefox 161); "no extra power" (largest +0.16 W). Say 0 plainly: 1
changes nothing. Background: Mozilla bugs 1117870 (the pref's origin,
Firefox OS touch) and 1748270 (open, proposes a lower value for power).

**For the method reviewer:**
1. Pulse and group spreads (6.2, 4.0) are larger than M51's; is the
   rank-sum reading fair beside r9, and should the tip say "about 4 ms"
   or only name the sky?
2. One build, the arm is a startup pref: the `.prefs` copies prove
   what `user.js` held, not that Firefox read it (M50's profile showed it
   read as written for 1; the B night, cloudy and pulse figures fit the
   mechanism).
3. The lost rest reading (`m52-b-r1` B balloons, a wrapped counter).
4. Night and cloudy 3 a side, balloons 2: below r8's six; night and
   cloudy are different by r9 even so.

### Cleanup, 2026-12-08 06:25 (goal 5)

Reviewed first (a read-only pass over every branch and worktree of stages
93–98: merged or not, unmerged commits classified, worktree state). Three
files not on `main` were moved there first (ac22337c: `run-m40.sh`,
`series-97-m40.sh` from `trial/97q`; `run-m43b.sh`, untracked in the
`bench-98-main` worktree, checked byte-identical before its removal).
Every unmerged tip was kept reachable by a local tag `archive/<branch>`
(17 tags, not pushed), since stage files and ADRs cite their hashes.

Removed (worktree and branch): `trial/93-map`, `trial/94`, `trial/95`,
`trial/96`, `trial/97`, `trial/97q`, `trial/98`, `trial/98b`, `trial/98q`,
`bench/95-feat`, `bench/95-main`, `bench/96-feat`, `bench/96-main`,
`bench/97-feat`, `bench/97-main`, `bench/98-feat`, `bench/98-main` (all
tagged); `feat/93-map-frames`, `feat/93-report`, `feat/93-still-page`,
`feat/95-weather-frames`, `feat/96-night-and-balloons`,
`feat/97-chromium-night`, `feat/97-report`, `feat/98-quiet-page`,
`feat/98-report`, `docs/97-m38`, `docs/97-m39`, `docs/97-m41`,
`review/r8`, `review/r9` and six `worktree-agent-*` branches (all merged).
Of this stage's own: `feat/99-step-all`, `feat/99-sky`, `trial/99p`
(merged) and `review/r13`–`review/r17` (their files identical on `main`).

Kept: `stage-79-round-2` (the owner's word, stage 79); this stage's
unmerged `trial/99`, `trial/99b`, `bench/99-*`, `bench/99b`,
`bench/99s-*` (cited here; bench and trial `src` never to be merged).
Dumps and builds in `~/.cache/webcockpit-latency/s93`–`s99` are left.

## Test guide (owner)

What changed on `main` (nothing released, pushed or published). **Restart
the 5173 dev server first**: it keeps the version it was started with.

1. **Text while things move, every browser** (ADR 0198; M51, r13, r15).
   The pulsing spell timer and group-mates' sliding bars now move in 20
   steps a second in default Firefox and Chromium too, not only under
   instant paint. Measured (`balanced`, median text):
   - Chromium while a timer pulses **45–59 → 19–20 ms**, in a fight
     **44 → 21 ms**, with a screenful of fight text **61 → 24 ms**; on
     `performance` 55 → 14 and 47 → 12 ms. Its still page is 14 ms.
   - Default Firefox while a timer pulses 30 → 25 ms (`performance`
     27 → 20), with heavy text 30 → 24; in a fight level (about 27).
     Its still page is 12 ms. The rest of the gap is Firefox's own frame
     clock (M50): see point 5.
   - Watts level or lower; default Firefox uses half a core less while a
     timer pulses.
   - **Look at, by eye, in default Firefox and in Chromium:** a spell timer
     in its last 20 s (the pulse), and a group-mate taking a big hit in a
     fight (the bar's slide). You approved 20 Hz under instant paint; the
     bars have never been looked at in any browser. In vsync browsers 1–13 %
     of the steps land 33 or 67 ms apart instead of 50 (the screen's
     frames). Say "keep", "30 Hz" or "roll back".
2. **The start menu under instant paint** (ADR 0199; M48, M48b, M48c, r14,
   r16). The cause of the heat: the start sky asked for a new frame on every
   tick, about 116 000 times a second under `frame_rate` 0 (1.6 cores,
   36–40 W). Now the sky notices that and steps on a 60 Hz timer, at the
   same layer rates as on a 60 Hz screen: **36.4–38.8 W → 13.0–19.4 W**
   (−19 to −24 W). That is still 3.5–4.6 W above default Firefox on the same
   page (not traced; mostly CPU cores). Default Firefox and Chromium are
   unchanged. `<html>`'s sky root says `data-sky-clock="timer"` under instant
   paint, `raf` elsewhere. Look: the stars and clouds should move as before.
3. **Balloons under instant paint: choose** (M49; nothing built). Clips,
   all from one recording, each column the same crop:
   `img/99-balloons-side-by-side-quarter.mp4` (quarter speed, with watts),
   `img/99-balloons-side-by-side.mp4` (real time), strips
   `img/99-balloons-strip-*.webp`.

   | option | W while sending | text (ms) | uneven pictures |
   |---|---|---|---|
   | today: 60 Hz timer (ADR 0196) | 27–29 | 9.5–9.8 | 1.7 % (M44: 4–14 %) |
   | the compositor flight (before ADR 0196) | 54–60 | 16.7–20.6 | 6.6 % |
   | 60 Hz on the worker's tick (`bal-lock`) | 28–29 | 9.3–9.6 | 23.9 % |
   | 30 Hz | **16–18** | 9.9–10.5 | 18.3 % (held the wrong time) |
   | 120 Hz | 43–44 | 9.2–10.1 | 6.5–7.9 % |
   | 60 Hz, the rig still | 26–29 | 8.9–9.1 | not settled |
   | the flight capped at 60 | 53–56 | 13.6–14.0 | 23–27 % (no cap exists) |

   Why 60 Hz is uneven: the timer's steps sit at a random phase against the
   screen's deadline (Firefox under `frame_rate` 0 gives the page no screen
   timing), so in some stretches a picture shows one refresh late
   (`notes/research/balloons/uneven-99.md`). The session's recommendation:
   **keep today's 60 Hz timer**. 30 Hz saves 11 W but is coarser and no
   evener. The unevenness figures rest on one clean run per option: the
   compositor degraded during the second block (cured, see the log).
   Answer: keep, 30 Hz, or the compositor flight (smooth, +27 W, text
   slower).
4. **powwow** in the comparison (M54, r17): the fastest client measured:
   **1.7 / 1.9 ms** for text on its own and 1.1 / 1.3 after a typed command
   on `performance` (tt++ 6.2 / 10.8, Firefox with instant paint 6.1 / 7.0
   in the same series). It has no tick and writes each reply at once. A
   loaded powwow reads the same (about 1 ms later for a typed reply on
   `balanced`). It is a row in the report's main chart.
5. **The report** (`/latency.html`) and **About → Response time** (r19).
   About is now five sentences, no chart (`img/99-about.png`). The report
   (`img/99-report-top.png`, `-phone`, `-moving`, `-tip`): the main chart
   first with the powwow row, a section "Text while things move", the start
   page's watts, and **a second Firefox tip** (M52, r18): without instant
   paint, `gfx.vsync.compositor.unobserve-count` = 0 brought text 3.7–5.8 ms
   sooner under a night or cloudy sky and about 4 ms (2–7) with a pulsing
   timer, nothing on a still page or with balloons, no extra power. Try it
   in your default Firefox if you like (about:config, restart). Publish or
   not: your call, after reading.

**Proposals, not built:**

- **Stepped balloons in default Firefox and Chromium** (M53 B): only after
  your choice in point 3. Expected Chromium 30 → about 20–25 ms while one
  flies.
- **The Statistics pane's slide-ins** (M53 C): by mechanism they hold the
  text after each kill; not measured. A bench state first; any fix changes
  the look.
- **The start page's last 3.5–4.6 W** under instant paint: a Gecko profile
  would show where they go.
- **Shooting stars wait for a lull** (stage 98): unchanged.

Feedback wanted: the eye check (1), the balloon choice (3), the report and
About (5), publishing.

## Feedback

Owner, 2026-12-08:

- **Balloons:** keep today's 60 Hz timer (ADR 0196). M49's other options
  are closed.
- **The steps in every browser:** no eye check of the group bars possible;
  the working hypothesis is that they look fine (the pulsing spell bars
  looked fine, and a bar's slide is less critical). ADR 0198 stays.
- **About:** rewrite in the next session (stage 100): no "our laptop", no
  Linux (those go in the report); a few sentences: with `layout.frame_rate`
  0 Firefox is on a par with tt++/Mudlet, without it somewhat behind (in
  practice the odds of waiting one more screen picture, 16.7 ms at 60 Hz;
  every client measured has some such risk); how to get the best (Firefox
  with the setting, else Chromium; the performance power profile); then a
  Firefox heading and a Chromium heading. `unobserve-count` only in the
  report.
- **Next session:** the Statistics slide-ins, a search for anything else
  that moves, a last review of the whole latency work.

