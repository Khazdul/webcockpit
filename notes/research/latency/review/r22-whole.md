# r22: a review of the whole latency work (stages 93–99, the start of 100)

Reviewer: independent, read-only (stage 100 goal 3). Nothing was built,
tested or started.

- **Commit:** `main` = `b9fbee7998232d78f22f25f4be92736f00ba4d23`
  (`git rev-parse main`, 2026-12-08).
- **Read in full:** ADRs 0189–0199; `src/core/frame-rate.ts`,
  `src/core/quiet-page.ts`, `src/weather/page-frames.ts`, the page-path
  part of `src/weather/worker/engine.ts` (`present`, `postFrame`, `send`,
  `flush`, `swap`), the frame-rate parts of
  `src/weather/balloons/balloons.ts` and `src/start/sky/index.ts`,
  `src/main.ts` (quiet page, `__wc*`); `public/latency.html` (its text);
  About's `RESPONSE TIME` (`src/chrome/frames/about.tsx:100–101`);
  `page/facts-97.json`; stage 100; stage 99 M50, test guide, feedback;
  `hold-cause-99.md`; r18 (wording), r19.
- **Read in part:** the stage files 93–98 (status, tasks, M41, M46, M37h);
  `README.md` (§1–2, §8–10); `webcockpit-ideas.md` (structure);
  `build-latency-page.mjs` (inputs, the moving-text, balloon and tip
  templates); r6 (S2/S3 table), r9 (S2/S3 check), the verdict lines of
  r1–r17; the latency ADRs' back-links in 0020, 0044, 0066, 0091, 0099,
  0124, 0166, 0168.
- **Grepped:** `src`, `tests`, `bench` and `notes/research/latency` for
  trial flags (`wx-*`, `bal-*`, `q-*`, `st-slide`, `sky-tick`,
  `cr-layers`, `wc-trial`), `localStorage`/`sessionStorage` reads,
  `window.__wc*`, the constants and exports ADR 0198 removed, the
  `data-wc-*` attributes, and exports of the scoped files used by nothing
  else.

**Verdict:** the code on `main` does what ADRs 0190–0199 say, and no trial
flag, trial switch or bench-only branch is left in `src`. What needs work
is the paper around it. Several amended ADRs have no back-link or still
carry stale bullets. Stage 97 and 98 are still marked "Owner testing". The
report points to a note whose Chromium mechanism M50 partly refuted. And
one balloon figure on the report is compared against a baseline from
another series. All of it is invisible to players except the report's
wording (not published).

Severities: **fix-now invisible** (docs, comments, notes, unpublished
report text; no behaviour change), **proposal** (needs the owner or
touches what a reader of the report sees), **note** (recorded, no action
needed).

---

## 1. What is built, and does it do what the ADR says

### F1 — note: code and ADRs agree

Checked claim by claim:

- **ADR 0190.** `MAP_PROTOCOL_VERSION = 2` (`src/map/protocol.ts:71`). The
  worker calls `transferToImageBitmap` (`src/map/worker/core.ts:873`). The
  page does one `drawImage` in the handler (`src/map/client.ts:110`).
- **ADR 0191.** `cursorBlink: false` (`src/settings/types.ts:946`),
  `SETTINGS_VERSION = 13` (`:904`), `RING_STEPS = 120`
  (`src/menubar/bar-clock.ts:49`), `fillSteps` = half a px
  (`src/panes/character-dom.ts:413`).
- **ADR 0193.** `caret-animation: manual` is set on the command line
  (`src/ui/ui.css:378`).
- **ADR 0194/0195.**
  - `PAGE_MAX_FPS = 15` and `PAGE_MAX_FPS_GPU = FPS_STILL`, chosen by
    `env.cpu` in one condition (`engine.ts:91, 99, 883`).
  - `PAGE_HOLD_MS = 1000`, `PAGE_MAX_PENDING = 4`.
  - Frames are copies through `host.copyBitmap ?? createImageBitmap`, and
    an ordered `outbox` sends them (`engine.ts:900–955`).
  - `PageFrames` closes the bitmaps in `finally` and warns once
    (`page-frames.ts`).
- **ADR 0196.** 'asap' is taken from the page's answer or from
  `onFrameRate`. The timer is `1000/60`. `data-wc-balloon-clock` is set
  in `decide` (`balloons.ts:262–310`).
- **ADR 0197 as amended by 0198.**
  - The quiet page runs no test.
  - `STEPPED` covers `wc-tm-pulse*` and the `.wc-gp-fill` transform.
  - A 50 ms grid; the extra pass (`adopt`) writes only new animations.
  - A hidden page finishes the finite animations and leaves the infinite
    ones paused.
  - There is no start scan. `data-wc-quiet-clock="timer"` is set at the
    start (`quiet-page.ts:192`).
  - It starts before the Shell (`main.ts:146`).
  - Every name ADR 0198 §4 removed (`IDLE_TEST_MS`, `STILL_LOOKS`,
    `VSYNC_SURE_MS`, `HOLD_CAP_MS`, `frameRateSure`, `frameRateAt`, the
    `gaps` …) is gone from `src` and `tests`.
- **ADR 0199.** `SKY_ASAP = {16, 8 ms}` and `ASAP_STEP_MS = 1000/60`. The
  sky calls `noteFrameRate('asap')` after the step is scheduled
  (`sky/index.ts:144, 156, 494–497`). `data-sky-clock` is set.
- **Branches.** The BENCH95/96 commits (`71f63b51`, `d0d24203`,
  `be2a1160`) sit only on `bench/*` branches and are not ancestors of
  `main`.

### F2 — fix-now invisible: amendments recorded one way only

The newer ADR says "Amends X", but X has no "Amended by" (or the reverse):

| ADR | amended / superseded by | back-link in the older ADR |
|---|---|---|
| 0020 | 0190 | yes (status line) |
| 0044 rule 1, 0066, 0099 add. 2026-11-01, 0166 | 0191 | **none** |
| 0091 | 0194, then 0195 | addendum names 0194 only and still says "3 frames a second" (`0091-*.md:1570–1580`); 0195's 15 fps (CPU) is missing |
| 0168 | 0196 | **none** |
| 0124 | 0199 changes its loop | **none**; and 0199 lists 0124 under "Related", not "Amends" |
| 0189 | 0192 ("Supersedes: the page of ADR 0189") | **none**: 0189's status is plain "Accepted (2026-12-04)" |
| 0190 | 0194 (same mechanism for the weather) | 0190 still says the weather is "out of scope here" (Consequences, last bullet) |
| 0194 | 0195 (`PAGE_MAX_FPS` 3 → 15, copies instead of transfers) | **none** (status line, decision 2) |
| 0195 | its own addendum (Chromium's night on the placeholders, stage 97) | the status line does not mention the addendum |
| 0196 | 0197 (the test moved to the page), 0198 (no quiet-page test), 0199 (the start sky feeds the answer) | 0197 is recorded in an addendum; 0198/0199 are not (see F4) |
| 0197 | 0198 | yes |

**Change:** add one status-line clause per row ("Amended by ADR NNNN
(date): what"), add "Amends: ADR 0124 (the loop under 'asap')" to 0199,
and add one sentence to 0091's addendum for 0195's threshold.

### F3 — fix-now invisible: ADR 0197 keeps its pre-series bullets

`0197-*.md:247–255` still say:

- "Expected under `frame_rate` 0 (to be confirmed by M43 on the builds)";
- "**not yet checked by eye** … 30 Hz is the fallback";
- "stage 98 goal 4 may come back to it".

They sit beside the "Measured (M43b)" bullet. The owner has since checked
the pulse (stage 99 feedback), and ADR 0198 replaced the 'asap'-only rule.
**Change:** delete the "Expected" bullet. Mark the eye-check and the
goal 4 bullets "superseded: stage 99 feedback / ADR 0198".

### F4 — fix-now invisible: ADR 0196's stage 98 addendum describes removed code

The addendum (`0196-*.md:178–198`, the paragraph at 194–198) ends: "In 'vsync' browsers the page now
also runs one test on a still page about 3 s after the start (ADR 0197
point 3); its answer is shared…". ADR 0198 §2 removed that test. ADR 0198
says "ADR 0196 … is unchanged", which holds for the balloons' code but not
for this paragraph. ADR 0199 adds a new source of the page's 'asap' (the
start sky). **Change:** append a stage 99 addendum:

> Since ADR 0198 the quiet page runs no test; the balloons' tests are the
> page's only test in the cockpit. Since ADR 0199 the start sky records
> 'asap' from its own frames, which a later balloon takes without testing.

### F5 — fix-now invisible: the report's ADR thread is split and part stale

- ADR 0189 decision 1 ("It is edited by hand") and its Consequences ("The
  page is a snapshot … New measurements mean editing the file by hand,
  charts included") are no longer true. Its own evening addendum
  (generator) and the stage 97–99 addenda say so.
- ADR 0192 "Supersedes the page of ADR 0189", yet every later report
  addendum (stages 97, 98, 99) went into 0189, not 0192.
- ADR 0192's Consequences (`:88`) still give the rebuild chain
  `r4-numbers.json → transfer-r4.mjs → …`, and its last addendum gives
  `transfer-r6.mjs`. Both were dropped in stage 97 (ADR 0189 addendum
  2026-12-07: "`data-93.json` and `transfer-r6.mjs` … are no longer
  read").

**Change:**

- 0189's status: "Accepted; decision 1's 'edited by hand' and the
  snapshot consequence replaced by its addenda (generator, stage 92
  evening on); the page's content superseded by ADR 0192, then by the
  addenda below".
- 0192's status: "Superseded for the data path by ADR 0189's addendum of
  2026-12-07 (stage 97)", with the current rebuild in one line (`m41/m42/
  m54-numbers.mjs` → `build-latency-page.mjs` → `render-charts.mjs`).

### F6 — note (ADR wording): "no browser detection" against a user-agent test

ADR 0194 decision 4 (`:130`) says "No flag, no browser detection". ADR
0195's addendum makes the threshold depend on `Env.cpu`, which is
`!glassBlurCheap(navigator.userAgent)` (`engine.ts:307`). That in turn is
`/\bGecko\/\d/` (`src/weather/support.ts:11–12`): a user-agent test for
Gecko. The addendum calls it "where the canvases draw", which is the
intent, but the mechanism is a user-agent check. **Change:** one sentence
in 0195's addendum ("in effect per engine, by the user agent, as the
glass blur already was"), and a pointer from 0194 decision 4.

---

## 2. What was measured, and where the papers disagree

### F7 — fix-now invisible: the report cites a note that M50 partly refuted

The report's "Why" paragraph (built at `build-latency-page.mjs:648`) ends:
"This is our reading of the browsers' own traces
(`notes/research/latency/hold-cause-99.md`)". That note was written
**before** the traces. Its header says: "Read-only research: no browser,
build or timed run was started for it", and it has one commit,
`e3e31762`. It was never updated after M50.

M50 (stage 99, `99-*.md:496–653`) then showed three things:

- **Refuted:** "viz lets two swaps be pending" (hold-cause §(a)
  mechanism 2–3, "+2 frames (queue)"). `pending_swaps` was 0 at 568 of 569
  draws. The wait is in the browser's `WaylandFrameManager`.
- **Refuted:** "a MISSED BeginFrame dropped" (hold-cause, "Why stepping
  works"). There was no MISSED frame at all under stepping. The fix that
  idea suggested (keep the renderer subscribed) was dropped.
- **Wrong prediction:** hold-cause fix #2 predicted `unobserve-count` 1–2
  works. M50: "1 changes nothing"; only 0 works.

The report's own sentence is right (it follows M50, not the note). The
source it names is not. **Change:**

1. A header in `hold-cause-99.md`: "Outcome (M50, 2026-12-08): …
   confirmed / refuted …, see stage 99 M50".
2. In the report, name the stage 99 M50 section beside the note, or
   instead of it (regenerated with goal 4).

### F8 — note: Firefox's mechanism named three ways

M50 places default Firefox's hold in the compositor's vsync observation
(`CompositorVsyncScheduler`): it keeps observing for
`unobserve-count` = 10 idle vsyncs, about 167 ms at 60 Hz. The older
papers name it differently:

- ADR 0194 Consequences (`:153`): "puts Firefox's **refresh driver** on
  vsync for about 200 ms";
- ADR 0191 Context: "about 200 ms";
- stage 98 M46 and the stage 99 test guide: "Firefox's own **frame
  clock**".

The figures fit; the mechanism's name is pre-M50. **Change (optional):**
one line in 0194 ("the mechanism, per M50: the compositor observes vsync
for 10 idle vsyncs").

### F9 — fix-now invisible: `quiet-page.ts`'s header quotes the trial, not the final series

`src/core/quiet-page.ts:8–10` says "stage 98 M46: Chromium showed the text
53–75 ms … 18–21 ms stepped; default Firefox 28–30, 24–26 stepped". M46
was one build with a trial flag (ADR 0198 "Figures"). The final figures
are M51's: Chromium 44–59 → 19.5–21.3, default Firefox pulse 29.9 →
24.7. **Change:** quote M51 (comment only).

### F10 — note: M50's "−8 ms" for `unobserve-count` stays only as a lead

M50's bench gives −8.1 to −9.2 ms (two runs a side). M52's final series
gives −4.1 for the pulse, level by r9's rule. Stage 99 keeps both. r19
confirms that the page does not use −8. Consistent; nothing to do.

### F11 — fix-now invisible: stage 97 and 98 are still "Owner testing"

- `97-*.md` status: "Owner testing (2026-12-07)". `98-*.md` the same.
  `progress.md:103–104` the same.
- Stage 97's task list has four open boxes (`97-*.md:220–223`). Later
  work closed three of them:
  - "Chromium's night … review and merge open": merged as ADR 0195's
    addendum (progress row 97).
  - "The quiet page … build open": built in stage 98 (ADR 0197).
  - "Balloons' watts in default Firefox: not reached": stage 98 M47.
- Their open owner questions were answered in stage 99's "Decided by the
  owner" and its feedback (balloons, stepping, the steps' look).

**Change:**

- Status "Done (closed by stage 99's owner decisions)" in both stage files
  and both progress rows.
- The three boxes ticked, each with a pointer to where it was done.
- Stage 97's first box (candidates for a smooth flight) closed by stage
  99 M49 and the owner's "keep the 60 Hz timer".

### F12 — fix-now invisible: the folder's entry points are stale

- `notes/research/latency/README.md` is titled "WebCockpit against tt++"
  (dated 2026-12-03). It stops at stage 93 (§8) plus §10 (powwow setup).
  Stages 94–99, the final numbers files and the generator are not named.
  §9 "Not measured yet" still lists "what Firefox does in the 250 ms after
  a key" (answered by M50) and "a Firefox Profiler recording of Enter →
  reply". §2's reading ("Firefox keeps Hyprland ticking every vsync") is
  pre-M50.
- `webcockpit-ideas.md:3` says "None is decided or built", while its own
  later entries record ADR 0190 and 0193 as built. It ends at stage 95.

**Change:** a five-line "Where this stands" block at the top of each
file. Point to the stage files 93–100, `review/r8-final-numbers.json`,
`r10-m42-numbers.json`, `m54-numbers.json`, `page/facts-97.json`,
`page/build-latency-page.mjs`, and M50 for the mechanisms. Mark the
README's §1–8 as history and the ideas file as closed at stage 95.

---

## 3. Dead code, flags, tools

### F13 — note: `src` is clean of trials; the bench hooks left are documented

- **Trial flags.** No trial flag or trial `localStorage` key is read in
  `src`. The only storage read outside settings/space is
  `sessionStorage.getItem(PERF_OVERLAY_KEY)` (`app.ts:151`, not latency).
  The bench scripts' `localStorage.getItem('wc-trial')` (e.g.
  `series-98-m43.sh:20`) only reports what a trial build had.
- **`window.__wcQuiet` in production** (`main.ts:146`): documented (ADR
  0197 §7, 0198 §5, the comment at `main.ts:142–145`). Two of its members
  exist only for old verify lines:
  - `tests()` always returns 0 (`quiet-page.ts:237`), kept "so that the
    bench's verify line (`series-98-m43.sh`) still reads";
  - `mode()` is the balloons' answer, which the steps do not read.
  **Proposal (low):** drop both, and stop writing the constant
  `data-wc-quiet-clock="timer"`, the next time the bench scripts are
  edited. The verify lines would read `null`.
- **Exports used only by tests.** The re-export
  `export { ASAP_TEST, type FrameRate, detectAsap } from
  '../../core/frame-rate'` (`balloons.ts:92`) is used only by
  `tests/unit/weather-balloons-asap.test.ts:11`. It is a leftover of the
  move in ADR 0197, mentioned in 0196's addendum. **Invisible:** import
  from `src/core/frame-rate` in that test and drop the re-export. Every
  other export of the scoped files is used in `src` or by a test (sweep
  done).
- **`__wcSky` on `?skyStats`** (`start-surface.tsx:377`): from ADR 0124,
  not this work.
- **Tests.** None of them tests removed behaviour. `quiet-page.test.ts:225`
  ff. assert ADR 0198 ("runs no test"). `frame-rate`'s tests cover only
  what is still in the module. `still-page.spec.ts` covers ADR 0191/0193.

### F14 — fix-now invisible: leftovers in `notes/research/latency/page/`

- `page/data-93.json` and `page/transfer-r6.mjs` are not read by the build
  since stage 97 (`build-latency-page.mjs:40–43` reads `facts-97.json`
  and the three numbers files only). Git keeps them. Delete them, or add
  a README line "stage 93–95 data, not read since stage 97".
- `facts-97.json` `balloons.choice` = `"open"` ("the owner chooses") is
  stale: the owner decided on 2026-12-08 (stage 99 feedback; stage 100
  "not to be reopened"). No template reads it (the only unread key in the
  file). Set it to `"kept: 60 Hz timer (owner, 2026-12-08)"` or drop it.
- The generator keeps the pre-fix branches:
  - `STEP_ALL` false → `ffi.anim.text`, `ff.anim.text`,
    `chromium.anim.text` (`:611`);
  - `start.fixed` false (`:686`);
  - the `quiet.fixed` guard (`:679`).
  This is harmless (guarded by facts that are now true) and kept on
  purpose so the page cannot slip back. Note only.
- `run-m45.sh` and `m45-count.mjs` read `data-wc-asap-gaps`, which `main`
  no longer writes. ADR 0198 §5 says so. Documented history, no action.

---

## 4. ADRs that need updating (summary)

| ADR | what | finding |
|---|---|---|
| 0044, 0066, 0099, 0166 | "Amended by ADR 0191" | F2 |
| 0091 | addendum: 0195's 15 fps where the canvases draw on the CPU | F2 |
| 0124 | "Amended by ADR 0199"; 0199 gets "Amends: ADR 0124" | F2 |
| 0168 | "Amended by ADR 0196" | F2 |
| 0189 | status: decision 1 and the snapshot consequence replaced; content superseded by 0192 and the addenda | F2, F5 |
| 0190 | the weather's placeholders: "see ADR 0194" | F2 |
| 0192 | status: data path superseded (stage 97); rebuild line current | F5 |
| 0194 | "Amended by ADR 0195 (and its addendum)"; decision 4 against the user-agent test; mechanism per M50 | F2, F6, F8 |
| 0195 | status names its stage 97 addendum; the addendum says the user-agent test | F2, F6 |
| 0196 | stage 99 addendum (0198, 0199) | F4 |
| 0197 | stale "Expected / not yet checked / goal 4" bullets | F3 |
| 0196, 0197, 0198 | branch names now `archive/*` tags | F21 |

No figure in an ADR is contradicted by a later series without the ADR
saying so. The superseded figures (0190's 26 → 7, 0192's S3 weather rows)
carry their own addenda.

---

## 5. The report and About against `main`

### F15 — proposal (already the owner's direction): About's wording

`about.tsx:101` opens with "On our Linux laptop" and says "on our laptop"
again in the tip. The owner wants neither in About, and wants the
`unobserve-count` tip only in the report (stage 99 feedback, stage 100
goal 4).

One more point for the rewrite: About's tip says the setting brought text
"about 4–6 ms sooner … under a night or cloudy sky **or a pulsing spell
timer**". The report itself says the pulse is "no difference we could
measure" by the page's own rule (`m52.pulse`, r18 F1). r18 N3 allowed the
range, but About states a direction the page's rule does not give for one
of its three cases. It goes away with the tip.

### F16 — proposal: the balloon watts are set against another series' baseline

Report, "The weather and the balloons" (`build-latency-page.mjs:705`):
"the processor draws about 18 to 20 W, against 4.7 W under a still sky
without one".

- The 18–20 W is M37h (stage 96, `balloons.ffi.W`).
- The 4.7 W is M41's `bal.ffi.day.u` (stage 97), another series on
  another night.
- M37h's own baseline was about 5.6 W (stage 96 M37h verdict: "balloons
  cost about 12–14 W more than no balloons (about 5.6 W)"; M35 table
  5.6–5.8 W).

The cross-series pair inflates the gap by about 1 W. The page's
own rule elsewhere is "compared only within one series" (r15 F4 for CPU).
**Change:** take the baseline from M37h/M35 (a new fact
`balloons.none.W` [5.6, 5.8]), or write "about 12 to 14 W more than with
none".

### F17 — note: other wording in the report

- **"our laptop"** appears three times (the performance section, the tip's
  scope line, the power section). The owner moved "our laptop" and Linux
  *into* the report, so these stay.
- **"Our laptop starts on balanced, as most do"**: "as most do" is not
  measured. Suggest "Our laptop starts on balanced, as many do", or drop
  the clause.
- **"the same as two days earlier (4.2 to 4.5 ms then)"** (Mudlet) is a
  relative date, and the page never dates M41. Suggest "on 5 December".
- **Versions and dates** (Firefox 161.0.1, Chromium 158, kitty 0.51.1,
  tt++ 2.02.61, MMapper 26.06.0, powwow 2.0.0, "December 2026", "the
  version after 0.31.6", powwow's "2026-12-08") match `facts-97.json`
  and `package.json` (`0.31.6`). Fine.

### F18 — note: the chart's build predates ADRs 0197–0199, and that holds

M41 ran on `bench/97-feat` d163541e (`97-*.md:601–604`), before the quiet
page, stepping in every browser and the start sky. None of them touches
M41's states: still page, weather off, a still/night/cloudy sky, no
timers or group. Later series on later builds agree with M41's still
page:

- default Firefox 11.6–12.4 (M51) against 11.4–11.9 (M41, `balanced`);
- Chromium 14.0–14.3 against 14.1–14.3;
- instant paint 11.9–12.1 (M43b) against 12.0–12.1.

So "MUME Cockpit as of December 2026" holds for the chart. M41's Chromium
cells use rule S2. r9 checked S3 on them (within 0.4 ms, one cell
1.0 ms). Mixing S2 (M41, M37h) with S3 (M51) for Chromium on one page is
therefore not a problem. No change. Optionally, one sentence under "How
we measured" saying the chart's build is that of 2026-12-07 and later
changes touch only moving states.

### F19 — note: "With instant paint it is not needed" rests on one run a side

The tip paragraph says "With instant paint it is not needed". r18's table
backs this with `frame_rate` 0 at ±0.5 ms, "level, one run a side".
Stage 100's M57 (`unobserve-count` 0 on top of `frame_rate` 0, three
runs a side) is the real test. Keep the sentence only if M57 reads level.

### Nothing else found that no longer holds

The other moving-text figures, the cause paragraph's wording, the start
page's watts, the quiet page's power figures, the powwow and loaded
rows, and "Chromium holds the text back: 19.5 to 21.3 ms" all match
`facts-97.json`, ADR 0198/0199 and the stage files. r19's M1–M4 and S1–S4
are applied in `public/latency.html`.

---

## 6. Other things a careful reader would flag

### F20 — note: the same quantity rounded differently in different places

- **Chromium before stepping:**
  - report "44 to 59 ms" (`m51.cr.before` = [44.1, 59.3], pulse and
    group);
  - ADR 0198 "In short": "about 45–60" (heavy included, 44.1 rounded up);
  - progress and the stage 99 test guide: "45–59 → 19–20, 44 → 21".
  Suggest ADR 0198 "about 44–61 (pulse, group, heavy)" or "44–59 (pulse,
  group)".
- **The start page, default Firefox:** 8.9 W (ADR 0199, r16) against 9.0 W
  (report, 8.95 half-up). r19 kept it on purpose. Note only.
- **How many frames Chromium held:**
  - "3–5 frames" (stage 98 M46);
  - "one to three pictures" (ADR 0189 stage 98 addendum, r11 F3);
  - "one or two" (ADR 0198, hold-cause, M50: a start-up phase, each
    16.7 ms).
  Different series, all true of their runs. A reader of the ADRs alone
  sees three counts. Suggest ADR 0198's wording ("one to three held
  frames, set at start-up; M50") in 0189's addendum.

### F21 — note: ADRs cite branches the stage 99 cleanup removed

These ADRs name branches that are now `archive/*` tags (stage 99
cleanup, `progress.md`):

- ADR 0196: "`trial/96` stays unmerged";
- ADR 0197: `trial/97q`, `bench/98-main`, `bench/98-feat`;
- ADR 0198: `trial/98q`.

They exist only as tags (`archive/trial-96`, `archive/trial-97q`,
`archive/trial-98q`, `archive/bench-98-*`). The cited commits all
resolve (`d0728579`, `5c118c3d`, `651a735f`, `2491b3be`, `77fc9c43`,
`48edc010`, `a5f18fea`, `e25a9cbe`, `e6ebc44c`, `d163541e`). **Change:**
one line in the latency README ("`trial/NN` → `archive/trial-NN` since
2026-12-08"), not edits to each ADR.

### F22 — note: method points still standing behind claims in use

- **The balloon figures are from stage 96** (M37h, two runs a build,
  `balanced`). The report labels them "from an earlier series on the
  balanced profile", which is honest. Their watts baseline is F16.
- **Default Firefox at 1 ms resolution needs six runs a side** (r8 F2).
  The report's default Firefox verdicts at 1 ms come from M41 (two runs a
  cell) through the page's rule. The rule needs every run on one side, a
  gap of 1 ms or more, and a gap beyond either side's spread, so two
  runs can only fail to call a difference, never invent one. The page
  says "no difference we could measure" in those cases. Sound.
- **Client CPU %** is compared only within a series (r15 F4). The page
  gives CPU only as "about three cores" (M43b, same series). Sound.

---

## Invisible fixes I would make

1. F2: status-line back-links in ADRs 0044, 0066, 0099, 0166, 0168, 0124,
   0189, 0190, 0194, 0195; "Amends: ADR 0124" in 0199; one sentence for
   0195 in 0091's addendum.
2. F3: ADR 0197, delete or mark the stale "Expected / not yet checked /
   goal 4" bullets.
3. F4: ADR 0196, a stage 99 addendum (0198: no quiet-page test; 0199: the
   start sky records 'asap').
4. F5: ADR 0189 and 0192 status lines; 0192's rebuild line made current.
5. F6: one sentence each in 0194/0195 on the user-agent test behind
   `Env.cpu`.
6. F7: an "Outcome (M50)" header in `hold-cause-99.md`; the report's
   source pointer to stage 99 M50 (at goal 4's regeneration).
7. F9: `quiet-page.ts` header comment with M51's figures.
8. F11: stage 97/98 status and boxes, progress rows 97/98.
9. F12: a "Where this stands" block in the latency README and in
   `webcockpit-ideas.md`; F21's tag mapping in the README.
10. F13: the test imports `detectAsap`/`ASAP_TEST` from `core/frame-rate`;
    the re-export in `balloons.ts:92` dropped.
11. F14: `balloons.choice` updated or dropped; `data-93.json` and
    `transfer-r6.mjs` deleted or marked "not read".

## Proposals for the owner

1. F16: the balloons' power sentence against its own series' baseline
   (about 12–14 W more than with none, not "18–20 against 4.7").
2. F15: in the About rewrite, drop "our (Linux) laptop" and the tip (as
   directed). If any tip line survives, leave out the pulse, which the
   page's rule calls level.
3. F19: keep "With instant paint it is not needed" only if M57 reads
   level.
4. F17: "as most do" → "as many do" (or drop it); Mudlet's "two days
   earlier" → a date.
5. F13 (low): drop `__wcQuiet.tests()`/`mode()` and the constant
   `data-wc-quiet-clock` when the bench scripts are next touched.
