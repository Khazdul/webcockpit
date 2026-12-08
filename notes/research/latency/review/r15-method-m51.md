# r15 — method review of M51 (stage 99 goal 3: stepping the pulse and the group bars at 20 Hz in every browser, ADR 0198)

Read-only review, 2026-12-08, written while M48b ran (no browsers, builds or
tests; only small `nice -n 19` node scripts over the dumps). Every figure
below was recomputed from the raw JSON dumps (`s99/m51-*/`, `s99/m51p-*/`)
by an own reader (text by time r8 F6, rule W / S3 re-implemented; package W
and client CPU from the dumps' raw energy and CPU counters, not from the
`.txt` lines; step times from `verifyEnd.q.stepT`), not by
`reduce-m51.mjs`. It reproduces `m51-reduced.txt` and `m51p-reduced.txt`
to the printed digit in all 76 runs. The scripts stay outside the repo
(scratchpad: `rc.mjs`, `sum.mjs`, `gaps.mjs`, `uneven3.mjs`, `pool.mjs`,
`lag.mjs`); nothing in them is new method, only re-implementation.

The stage file calls this review "r14" (lines 315 and 770). r14 is the
code review of the start sky (`review/r14`); this one is r15.

## Verdict: PASS with notes, for building ADR 0198 on `main`

Every stage 97 rule holds with a wide margin, in both profiles. The two
builds differ by the change only. The series is clean: ABBA in both
profiles, mains, unlocked, the right power profile in every run, one
outside job correctly excluded, no INVALID beyond the known one. Two
explanations in the stage text are wrong or too strong (F4, F6) and the
ADR still quotes M46 (F7): fix the wording before the figures go into the
report and ADR 0198. None of this changes the verdict.

## F1. The builds (holds)

- `git diff bench/99-main bench/99-feat -- src`: four files, the change
  only (`frame-rate.ts`, `quiet-page.ts`, `main.ts`, `balloons.ts`). The
  rest of the diff is ADR 0198 and three test files. Both branches stand on
  59eac4c7. The three bench commits on each side have the same
  `git patch-id --stable` (4e2f…, 15c7…, 7df4…), and
  `git diff 59eac4c7 48edc010` is byte-identical to
  `git diff 82d28125 a5f18fea`. `feat/99-step-all` is still at 82d28125,
  and `main` has not changed `src` since 59eac4c7.
- Dists: both built at 20:19, with no file newer than 20:25. With hashed
  names, commit strings and SRI hashes normalised, 1257 file groups are
  equal. Four differ: `frame-rate-*.js` and `index-*.js` (the change),
  one `notices-*.js` (an import rename only: `o as e, s as t` →
  `n as e, r as t`), and `index.html` / `privacy.html` (the boot sizes).
  Nothing else differs.
- Tools: block m51-m-r1's header names a2c050d2. The M51 runner was
  committed two minutes after the block started (12510b90, 23:48), but
  the m-r1 dumps already carry `reply-lines 40` and the step hook. The
  bench did not change during the series: only `reduce-m51.mjs` and docs
  changed after 12510b90. Note only.

## F2. Validity of the series (holds)

- **Order:** ABBA in both profiles (m-r1, f-r1, f-r2, m-r2; m51p the
  same).
- **Prediction:** `notes-m51.txt` mtime 23:45:29, before the first run
  (23:46:01), unchanged since.
- **State lines:** 164 (124 balanced, 40 performance). Every one says
  `bat=Full` and `locked=no`.
- **Profile:** every state line in the four `m51p` blocks, at each run's
  start and end, says `profile=performance epp=performance
  platform=performance`. Every state line in the balanced blocks says
  `balanced` / `balance_performance`. `m51.log`'s "profile=balanced" at
  each m51p block start is the moment before the lib's switch (the
  block's first state line is already `performance`), and the series ends
  on `balanced`.
- **Hyprland idle:** 0.0–0.2 % at every block's start and end.
- **Background jobs:** the `busy=` fields hold nothing over 5 % except
  the kworker burst of the profile switch itself.
- **INVALID:** 38 lines, all "fewer than four stones". 38 = every pulse
  and heavy run (balanced: default Firefox 12 + 4, Chromium 6 + 4,
  `frame_rate` 0 pulse 4; performance: 4 + 4). Nothing else.
  `sends with no commit` is 0 in all 76 runs.
- **Verify (own read of `verifyEnd`):**
  - feat: 'timer' in every run; `tests` 0; the pulse paused:8 or the
    fills paused:2 with nothing running.
  - main vsync runs: 'frames', and **0 step writes in every main
    default-Firefox and Chromium run** (`stepT.n` 0). Main is untouched
    by the hook.
  - main `frame_rate` 0: 'timer', stepping (1918–2169 writes).
- **plocate:** `plocate-updatedb.service` ran 00:54:41–00:55:25 (39.2 s
  CPU, the journal). Run `m51-f-r2` r3 default Firefox pulse: sends phase
  00:53:57–00:54:31, rest phase 00:54:31–00:55:31. The job falls wholly
  in the rest phase (19.70 W, cores 15.5 W) and starts 10 s after the
  last send. Excluding that rest phase and keeping its text (and its
  5.04 W sends phase) is right.
- **Other jobs in the window**, both small and not excluded:
  - the hourly snapper cleanup (snapperd 1.1–1.2 s CPU,
    `limine-snapper-sync` rewriting `/boot/limine.conf`) fell in the rest
    phase of `m51-f-r1` Chromium still (3.07 W, inside main's 2.27–3.59)
    and of `m51p-m-r1` Chromium group (6.33 W against 5.92 in m-r2). The
    latter may flatter feat's −0.37 W in performance Chromium group by
    up to ≈ 0.2 W. No rule depends on it.
  - snapper-timeline is instantaneous.

## F3. The text, recomputed (holds; figures in F9)

Default Firefox by rule W, Chromium by S3, text by time (r8 F6); per run
the median and p90 over 79 sends; per side the mean of the run medians.

- **Agreement with the reducer:** every run median, p90, idle W and CPU
  matches `m51-reduced.txt` / `m51p-reduced.txt` to the printed digit.
  - Default Firefox has a whole-window commit for 77–79 of 79 sends on
    both builds. Its step frames carry partial damage (the
    whole-window rect appears exactly 77 times a run), so rule W cannot
    pick a step frame.
  - Chromium's step damage lies outside the output pane (x ≥ 1230 CSS px
    against the pane's right edge at 1210), so S3 cannot pick a step
    frame either.
  - The low tail of feat's mark → text (performance Chromium: 5.1 ms
    median) is therefore real, not an early pick. Main never reads under
    6 ms.
- **r9:** I agree with every "different" / "level" in the stage.
  - Default Firefox pulse: −5.18 ms, beyond both spreads (2.1, 2.6). All
    six feat medians (23.3–25.9) lie below all six main medians
    (28.6–30.8): exact permutation p = 0.002 (two-sided, 924 splits).
  - Default Firefox group: −1.75 ms, level by r9 (feat's spread is 2.9).
    The permutation over the 12 run medians gives p = 0.006, so r9 is
    the conservative reading here. A gain of ≈ 1.5 ms is probable but
    not established by the rule: report it as "level by r9", as the
    stage does.
  - **performance, 2 runs a side:** a permutation cannot go below
    p = 0.33. The Chromium gains (−35 to −41 ms against spreads ≤ 9.3)
    and the default Firefox pulse (−7.0, spreads 0.4 / 2.1) are
    unambiguous anyway. The default Firefox group's +0.54 is the same
    sign in both block pairs (+0.4, +0.6) and passes the 1 ms rule. With
    two runs, the 1 ms rule is weakly resolved for default Firefox in
    `performance` (r8 F2: six a side are needed to resolve 1 ms there).
    The stage goal's "six a side" was met in `balanced` only, so the
    performance rows are supporting evidence, not a second test. Say so.
- **Pooled replies agree in sign and size:** default Firefox pulse 29.8 →
  24.7; group 28.5 → 26.9; heavy 29.6 → 24.4; Chromium still 14.0 → 14.1.
- **Chromium's 1+2 / 2+1 split:**
  - main pulse 55.1 (m-r1), 59.3 and 45.1 (m-r2); feat 20.0, 19.6
    (f-r1), 18.9 (f-r2). Group: main 44.6, 44.4 (m-r1), 44.1 (m-r2);
    feat 18.8 (f-r1), 20.9, 24.1 (f-r2).
  - The time balance is imperfect: the main pulse's runs sit later on
    average and the main group's earlier. The Chromium still page shows
    no drift across the blocks (14.0, 14.2, 14.1, 14.3), and the gaps
    (23–34 ms) are 2–20 times the spreads.
  - Main's 14.2 ms spread is r11 F3's held frame (45 = one frame, 55–59
    = two). Report main's pulse as a range (45–59), not its mean alone.
- **Chromium's slow tenth:** still +0.14 by the mean of the run p90s
  (18.61 → 18.75). The stage's "+0.2" rounds the rounded means; say
  +0.1. Pooled p90 +0.5. Far inside 2 ms either way. Every moving state
  is −25 to −42.

## F4. Watts and CPU (holds; one explanation wrong)

- **Rule (+3 W package or one core of client CPU per playing state):**
  no state comes near it.
  - The largest rise at rest is +0.18 W (performance default Firefox
    group), and +4.0 points of a core (balanced default Firefox group,
    35.0 → 39.0 %).
  - In the sends phase, which the stage does not tabulate, the largest
    are performance default Firefox group +0.50 W and +4.5 points.
    Balanced default Firefox group: 0.00 W, +3.5 points.
  - Everything else is lower on feat: default Firefox pulse −1.12 W and
    −49 points, heavy −1.39 W and −46 points; Chromium pulse −0.28 W
    and −31 points, heavy −0.06 W and −32 points.
- **Heavy:** W and CPU come from the sends phase (no rest phase, 2 runs a
  side), as the stage says. That is enough for a rule margin this
  large.
- **Main's 80 % against M46's 54 % (default Firefox pulse at rest):** the
  stage's explanation, "a different build and Firefox (161.0.1)", is
  **wrong**.
  - M46's header names the same Firefox 161.0.1 and Chromium
    158.0.8127.107. M46's arm without `q-all` runs the same 'frames'
    path as `dist-m99`. Both series ran on `balanced` /
    `balance_performance`.
  - What differs is the operating point: at the same 60 pictures a
    second, the cores' power fell from 3.22–3.41 W (M46) to 1.61–1.69 W
    (M51) while the client's CPU time rose 54 → 81 %. Package: 7.7–7.9 →
    5.3 W. The cores ran at a lower clock, so the same work took more
    CPU time and less energy.
  - The same holds on feat (M46 `q-all` 5.8–5.9 W / 24 % → M51 4.0–4.3 W
    / 31.5 %) and in Chromium (main 5.3–5.4 W / 46 % → 4.0–4.3 W / 57 %).
  - Cause not established: an afternoon against a night series. M46
    started with `busy=Hyprland:23`, before the 23:03 compositor cure.
  - **Consequence:** client CPU % is clock-dependent and comparable only
    within one series. M51's own comparison is sound (ABBA, same night),
    but neither "half a core saved" nor any CPU figure should be set
    against M46's.

## F5. The step hook and the step gaps (holds)

- **The hook:** it wraps `Animation.prototype.currentTime`'s setter after
  the warm-up, in both builds.
  - Main's vsync runs make no writes, so on main it is a no-op.
  - On feat it adds one accessor call per write (≈ 160 a second) and an
    array push per batch.
  - Feat's default Firefox pulse with the hook (23.3–25.9) sits where
    M50's bench runs without it put the same build (23.1–26.6), and
    `frame_rate` 0 (stepped on both builds, hooked on both) is level
    (+0.14 ms).
  - No bias found.
- **Write gaps (recomputed):** as the stage says.
  - Heavy: median 49.8–49.9 ms, p99 53.6–58.9, largest 59.6–65.0 ms.
  - Pulse sends: largest ≤ 59.3 (balanced), ≤ 54.4 (performance).
  - Nothing over 75 ms in any pulse or heavy run.
  - Over 75 ms in the whole series: 75.5 ms (m51-f-r2 default Firefox
    group, at rest) and 349.9 ms (m51p-f-r2 Chromium group, at rest,
    1 of 1311).
  - Performance's grid reads 50.2–50.3 ms against balanced's 49.7–49.9
    (timer slack). Harmless.
- **What the writes do not show, now measured from the commits:** a
  write is not a picture. For each write batch I took the first
  main-surface commit at or after it whose damage overlaps the step's
  rects (the commonest rects at rest), and the gaps between those
  commits. Text frames were excluded, because their damage covers the
  step's area.
  - Shown step gaps in a fight (pulse and heavy, sends phase): largest
    69.5–75.0 ms in balanced, ≤ 77.8 in performance; none over 75 ms in
    balanced pulse or heavy.
  - Share of step intervals one 60 Hz frame long or short (≈ 33 or
    67 ms, against 50):

    | | at rest | during the sends | heavy |
    |---|---|---|---|
    | Chromium (balanced) | 1.5 % (each way) | 4.1 % late, 1.4 % early | 5.5 % late, 0.5 % early |
    | default Firefox (balanced) | 5.6 % (each way) | 8.4 % (each way) | 4.7 % (each way) |
    | default Firefox (performance) | 8.9 % | 12.6 % | – |
    | `frame_rate` 0 | 0.7 % | 0.5–0.8 % | – |

  - The vsync browsers commit on frame callbacks, so these gaps are
    close to what reaches the screen. Under instant paint the commits are
    not vblank-aligned, so the 0.7 % understates what the scan-out
    shows: the same quantisation happens there in the compositor. These
    dumps cannot measure it.
  - So "no hitch" holds. A 40-line reply moves a step by at most one
    60 Hz frame (largest shown gap 74.6 ms Chromium, 70.1 ms default
    Firefox).
- **The 350 ms gap (Chromium, performance, group, at rest, 02:06:48):**
  - no write and no commit of any kind for 286 ms, then a commit of a
    500 × 473 CSS px region, so the page's main thread was held. The
    journal shows nothing at that second.
  - This is a property of the change, not of the bench. A stepped
    animation is driven from the main thread, so a long task now freezes
    the pulse or the bars. On main, Chromium (and Gecko's OMTA) would
    have kept a compositor opacity or transform animation moving.
  - Seen once in 1311 at rest and never under text. Not a reason to stop
    the change, but ADR 0198's consequences should say it (F7).

## F6. "No visible change beyond the approved look" (sound as a rate claim; the eye check stays the owner's)

- **What the owner approved:** the pulse's 20 Hz steps, seen under
  instant paint. He *assumed* the group fills look as good, and the
  approved look is written as "steps of 20 Hz or more for the pulse and
  the bars".
- **What the build does:** the same 50 ms grid, the same steps and the
  same code path in default Firefox and Chromium. Write cadence: median
  49.8–49.9 ms; the grid at 20.0 a second for the pulse; group 18.4–19.6
  plus 3 extra passes a second, as under `frame_rate` 0. So the claim
  holds as a rate claim: it is within the approved rule.
- **What is not identical:** the presentation in F5. In vsync browsers
  4–13 % of the step intervals in a fight are a frame long or short.
  Default Firefox shows this even at rest, 5.6–8.9 %. A 17 ms wobble on a
  20 Hz opacity pulse is very unlikely to be visible, but nobody has
  looked:
  - the owner's approval was for instant paint;
  - the group fills under stepping have never been eye-checked in any
    browser.
- **Wording to use:** "20 Hz steps as approved; on a 60 Hz screen they
  fall on the screen's frames, so about 1 step interval in 10–20 is one
  frame long or short (none longer than 75 ms during a fight)". The test
  guide must ask the owner to look at:
  - the pulse and a sliding group bar during a fight;
  - in default Firefox and in Chromium.

  Do not write "no visible change".

## F7. ADR 0198 (must-fix before acceptance, wording only)

- **Status and figures:** Status and "Figures:" still cite M46 only; the
  Consequences open with "Expected (M46, to be confirmed by M51)". Replace
  them with M51's figures (F9) and this review.
- **CPU:** the CPU line "M46: client CPU 46 → 24 % for the pulse, 22 →
  25 % for the group" must become M51's within-series figures (Chromium
  pulse 57 → 26 %, group 31 → 25 %; default Firefox pulse 81 → 31.5 %,
  group 35 → 39 %), with F4's caveat that CPU % is clock-dependent.
- **New consequence (F5):** the pulse and the bars now move on the main
  thread in every browser, so a long main-thread task stalls them (seen
  once: 350 ms at rest, Chromium); before the change, Chromium's
  compositor kept them moving.
- **Look (F6):** the steps are presented on the screen's frames: 1–13 %
  of the intervals are 33 or 67 ms.

## F8. Stage file (must-fix, wording only)

1. "method review (r14)" → r15 (lines 315 and 770). The trial log's "For
   the method reviewer" items 1–5 are answered by F5, F4 (heavy), F2,
   F3 and F4 (80 %) respectively.
2. Item 5 and the "Prediction against the result" paragraph: replace
   "a different build and Firefox (161.0.1)" with F4's explanation.
   "Feat saves half a core" holds within M51 only.
3. Chromium still slow tenth: +0.1, not +0.2.
4. Say that the performance rows are 2 a side and support, not test, the
   1 ms rule for default Firefox (F3).
5. Name the two snapper cleanups (F2) beside the plocate exclusion.

## F9. Figures allowed in the report and ADR 0198

Text: run medians min–max (mean), slow tenth = mean of the run p90s; f − m
of the means. Watts and CPU at rest (heavy: the sends phase). All in ms
unless stated.

**balanced**

| client, state (runs a side) | main | feat | f − m |
|---|---|---|---|
| default Firefox still (2) | 11.8–12.4 (12.1) / 14.6; 1.9–2.3 W | 11.6–12.1 (11.9) / 13.9; 2.0–2.1 W | level (−0.2 / −0.8) |
| default Firefox pulse (6) | 28.6–30.8 (29.9) / 36.4; 5.3 W, 81 % | 23.3–25.9 (24.7) / 36.0; 4.0–4.3 W, 31–32 % | **−5.2** / −0.4 (slow tenth level); −1.1 W |
| default Firefox group (6) | 27.7–29.4 (28.6) / 35.2; 4.3–4.6 W, 35 % | 25.2–28.0 (26.9) / 35.0; 4.3–4.5 W, 39 % | level by r9 (−1.7 / −0.3); +4 points CPU |
| default Firefox heavy (2) | 29.4–31.0 (30.2) / 35.5; 6.4–6.6 W, 85–88 % | 23.6–24.8 (24.2) / 32.8; 5.1 W, 40–41 % | **−6.1** / −2.7; −1.4 W |
| Chromium still (2) | 14.0–14.3 (14.1) / 18.6 | 14.1–14.2 (14.2) / 18.8 | level (0.0 / +0.1) |
| Chromium pulse (3) | 45.1–59.3 (53.1) / 61.4; 4.0–4.3 W, 56–58 % | 18.9–20.0 (19.5) / 29.8; 3.8–3.9 W, 23–28 % | **−33.7 / −31.6**; −0.3 W |
| Chromium group (3) | 44.1–44.6 (44.4) / 56.4; 3.6–4.2 W, 30–34 % | 18.8–24.1 (21.3) / 30.7; 3.7–3.9 W, 25–26 % | **−23.1 / −25.7**; level W |
| Chromium heavy (2) | 59.9–61.4 (60.6) / 66.6; 4.4–4.7 W, 60–61 % | 23.5–23.9 (23.7) / 34.7; 4.4–4.6 W, 28–29 % | **−36.9 / −31.8** |
| `frame_rate` 0 pulse (2) | 11.9 (11.9) / 14.5; 4.3–4.5 W | 11.9–12.2 (12.1) / 15.4; 4.1–4.2 W | level (+0.1 / +1.0) |
| `frame_rate` 0 group (2) | 11.5–12.0 (11.8) / 15.9; 5.1–5.2 W | 11.3–11.5 (11.4) / 14.7; 5.2 W | level (−0.4 / −1.1) |

**performance** (2 a side; supporting evidence)

| client, state | main | feat | f − m |
|---|---|---|---|
| default Firefox pulse | 26.3–26.7 (26.5) / 34.4; 9.4–9.6 W | 18.4–20.5 (19.5) / 31.3; 6.3–6.4 W | **−7.0** / −3.2; −3.1 W |
| default Firefox group | 25.2–26.8 (26.0) / 34.0; 6.7–7.3 W | 25.8–27.2 (26.5) / 32.9; 7.2 W | level (+0.5 / −1.0); +0.2 W (+0.5 W in the sends) |
| Chromium pulse | 52.7–57.0 (54.8) / 64.3 | 11.7–15.5 (13.6) / 22.6 | **−41.2 / −41.7** |
| Chromium group | 42.4–51.7 (47.1) / 56.0 | 11.8–13.1 (12.4) / 22.0 | **−34.6 / −33.9** |

**Steps (feat):**

- **writes:** 20.0 batches a second, gap median 49.8–49.9 ms; under a
  40-line reply p99 ≤ 58.9 and largest ≤ 65.0 ms.
- **shown on screen (commits):** largest gap in a fight ≤ 75 ms
  (balanced). 1–13 % of the intervals are one 60 Hz frame long or short.
- **at rest:** one 350 ms stall in 76 runs (F5).

**Short forms for the report and About:**

- Chromium while something moves: about 45–60 → about 19–21 ms (balanced),
  12–14 ms (performance).
- Default Firefox under a pulse: about 30 → 25 ms (balanced), 26.5 →
  19.5 ms (performance); with a group bar sliding: level.
- Nothing worse anywhere, and less power in every moving state except the
  default Firefox group (level, within 0.2 W at rest, 0.5 W in a fight).

Not allowed:

- "no visible change" (F6);
- any CPU comparison with M46 (F4);
- "default Firefox group −1.7 ms faster" as a result (level by r9);
- a performance figure presented as a test of the 1 ms rule for default
  Firefox (F3).
