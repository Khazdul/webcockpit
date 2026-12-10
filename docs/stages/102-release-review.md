# Stage 102: the release review

Status: Done (2026-12-10), waiting for the owner's test and his word on the
open points below. Follows stages 92–101. Not a build stage: a review of
everything unreleased since v0.31.6 (400 commits, about 2 300 changed lines
in 49 shipped files, ADRs 0189–0206) before the owner publishes.

## Why (the owner, 2026-12-09)

"So many long sessions changed so many things that I am afraid we missed
something, or that the whole did not come out well." He asked for a review
of the code, the whole, the public claims and the measuring method; fixes
that are invisible and safe merged directly; trade-offs brought to him.

## How

Six read-only reviewers in parallel (core and chrome; weather and sky;
map, leftovers and tests; the design as a whole; the public claims; the
measuring method), then two fixing agents on branches, then a series of
v0.31.6 against main (M67), then the full suites.

## Verdict

- **Function:** no regression against v0.31.6 found in Firefox or
  Chromium. One real bug for old Safari (F1 below), fixed.
- **The whole:** one sound principle (paint nothing at rest; step what must
  move from a coarse timer) carried by about five mechanisms that grew
  separately. Coherent enough to ship. Loose ends are listed under "Open".
- **The numbers in public:** every figure matched its data file. Wording
  and missing context were corrected (below).
- **The method:** the ruler (server write → the client's Wayland commit,
  headed, ABBA) holds. Two runs a side cannot resolve 1 ms in Firefox as
  installed; the project's verdict rule errs both ways there.
- **The sum, measured for the first time (M67):** it holds, and in Firefox
  as installed it is smaller than the stage-by-stage figures suggest.

## M67: v0.31.6 against main, one interleaved series

2026-12-10 03:12–04:15, `balanced`, mains, unlocked, nobody at the machine;
Firefox 161.0.1 as installed, Chromium 158; 30 runs, none invalid, the
load guard clean 30 of 30. Builds: rel = v0.31.6 (8a1eeec5, its own
defaults: caret blink on), main = 540d5984, s3 = main with no weather page
path outside Gecko (`trial/102-s3` 4d503a7c). The sky is free (plain
builds have no pin), which is what users have. Rule W for Firefox, S3 for
Chromium. Tools: `notes/research/latency/series-102-release.sh`,
`reduce-102.mjs`; data in `~/.cache/webcockpit-latency/s102/`.

| Cell | Build | Run medians, mean (range) ms | Mean p90 | Later than 20 ms | W |
|---|---|---|---|---|---|
| A. Firefox, default page, text by itself (4+4 runs) | rel | 21.0 (20.2–22.1) | 30.7 | 55.7 % | 6.67 |
| | main | 16.6 (15.9–17.2) | 26.3 | 34.0 % | 6.12 |
| B. Firefox, default page, reply to a typed command (4+4) | rel | 25.0 (24.4–25.6) | 34.8 | 72.7 % | 7.54 |
| | main | 23.0 (21.6–24.0) | 31.9 | 63.4 % | 7.44 |
| C. Chromium, a pulsing timer and group bars, weather off (2+2) | rel | 59.4 (59.3–59.6) | 66.3 | 99.4 % | 5.01 |
| | main | 22.4 (22.2–22.6) | 30.5 | 60.8 % | 4.32 |
| D. Chromium, default page, text by itself (2+4+4) | rel | 14.9 (14.8–15.0) | 24.2 | 18.6 % | 5.10 |
| | main | 15.4 (14.4–17.5) | 23.3 | 20.1 % | 5.16 |
| | s3 | 14.8 (14.3–15.9) | 20.5 | 11.1 % | 4.74 |

Differences (bootstrap 95 % over pooled sends; runs as the unit in brackets):

- **A, main − rel:** median −4.6 ms [−5.6, −3.4] ([−5.8, −3.1]); late share
  −21.6 points. Different.
- **B, main − rel:** median −2.0 ms [−3.1, −1.1] ([−3.5, −0.6]). "Level" by
  the fixed rule (main's run spread is 2.4), real by both intervals.
- **C, main − rel:** −37.1 ms, 60 → 29 pictures a second, 0.7 W less. A new
  state (one pulsing timer through an injected buff line), not M51's.
- **D, main − rel:** +0.5 ms, level.
- **D, s3 − main:** median −0.5 ms [−1.1, 0.0] ([−2.3, 0.8]); p90 −4.0
  [−5.4, −2.4] ([−8.2, 0.3]). A hint, not a proof: two of main's four runs
  ended on the placeholders (a free sky moved them), and one of those is
  main's slow run.

Notes:

- The release in Firefox read 21 ms here, not the 28–34 ms stage 95 measured
  for worker canvases under a pinned quiet sky. With a free sky the release
  drew 24–34 pictures a second, which probably kept the compositor on its
  clock; not tested.
- Main's default page in Firefox as installed reads 16.6 / 26.3 ms with a
  free sky. The report's "about 12" for a still page is the weather off;
  its calm-sky rows were measured under a pinned sky. See Open 2.
- One RAPL counter wrap (s3, block 03 r2) printed −2916 W; corrected by the
  counter's range to 5.19 W. `reduce-102.mjs` does not handle a wrap.

## M69: the whole report measured again on the final product

The owner (2026-12-10): "Rapporten ska inte innehålla tester som inte
motsvarar slutprodukten." Only M67 and M68 had run on the final code; the
report's browser rows had a pinned sky no user can reach, and its movers
came from older builds. He chose a full re-run, the Firefox tip and the
Statistics slide-ins measured again, the rest and sleep figures struck,
and version 0.32.0.

- **The series:** main 73b99cf5 (0.32.0), a plain build, 10 December
  10:10–19:39, 334 runs, none left out. Three browsers × weather off and
  a living day, night and cloudy sky × two kinds of reply × both power
  profiles, four runs a cell; tt++ (direct, through MMapper, with GMCP,
  loaded), Mudlet (bare, loaded), terminal Cockpit, powwow (bare, loaded);
  on balanced the pulsing timer with sliding bars, the Statistics
  slide-ins, the tip A/B under a day and a night sky, the start page's
  watts. Tools `series-102-m69.sh`, `m69-numbers.mjs`; numbers
  `review/m69-numbers.json`; raw data `~/.cache/webcockpit-latency/s102c`.
- **What it says** (performance, typical, text on its own / typed):
  instant paint 6.1 / 6.0 with the weather off, level with tt++ through
  MMapper (6.6 / 6.2) and steadier in the slowest tenth; under a sky the
  typical reply is still level but the slowest tenth is no longer better
  (day, text on its own: 14.1 against 10.8). Mudlet 4.2 / 3.8, powwow
  1.7 / 1.1. Firefox as installed 5.8 / 20.9 with the weather off and
  11.5–15.4 / 19.5–20.4 under a sky; Chromium 8.7 / 12.0. The weather-off
  cells and every terminal are within about 1 ms of M41.
- **Movers (balanced):** the pulse and bars cost instant paint nothing
  (12.4), Firefox as installed nearly a picture (25.8), Chromium a third
  (20.4). A kill sliding into Statistics: 9.1 / 33.5 / 14.3; instant paint
  draws 13.2 W there against 4.3 W as installed (now said in the report).
- **The tip** (`gfx.vsync.compositor.unobserve-count` 0): night 20.4 →
  14.5 ms, a clear gain; day 16.0 → 14.2, small and not certain.
- **The start page at rest:** 8.9 against 9.8 W at three runs a side, no
  clear difference; the report says nothing of it.
- **A judgement call:** the series' own luma check failed all 16 Chromium
  night runs (a living night grows lighter over a run); night is now told
  by colour and the clock's period, and all pass. Why Chromium's night is
  lighter than Firefox's was not found out.
- **The report and About** (merge of `docs/102-report-m69`, ADR 0192
  addendum): the builder reads M69 alone (`facts-102.json`; `m67.*` moved
  there). Struck: the balloons' figures, the six endless movers, the
  sheen, the start page's watt chain, the scrollbar and fog trials, the
  Chromium flag figure, the rest and sleep figures, the second and third
  series, the old dates. "How we measured" says, on the owner's question,
  that no figure holds the link to the game: the server's wait of 30 to
  60 ms stands for it.
- **For the owner to see:** the headline's bold part is now only "As fast
  as tt++ in the typical reply"; "under one screen picture" has one named
  exception (Firefox as installed while a kill slides into Statistics,
  33.5 ms); the chart keeps two rows a browser (weather off, and the
  slowest sky), the tables carry every sky; the page rounds the mean of
  the runs, so about a dozen figures differ by 0.1 from the reducer's
  text; the "Why" paragraph is a reading from earlier traces, kept and
  labelled as such.

## Found and fixed (merged, invisible)

Branch `fix/102-review`, merged in 540d5984's first parent chain:

- **F1. A regex lookbehind on the boot path** (`about.tsx` `LINK_RE`, from
  stage 100). Safari before 16.4 cannot parse it; the chrome chunk would
  fail and the app not start, where v0.31.6 started. Matched with captures
  now; `tests/unit/no-lookbehind.test.ts` guards `src/` outside
  `src/import/`.
- **F2. The weather's page path had no way back** when a frame's copy
  fails: an empty sky for as long as the content is quiet. A rejected copy
  now switches the page path off for the engine's life (v0.31.6 behaviour).
  `ready` leaves after the first frame, not before it; the loop does not
  idle while the way back to the page is held.
- **F3. The map:** a draw that throws is warned once, not an uncaught error
  a frame.
- **F4. The bar clock:** `hovered` is cleared when the page hides (it woke
  each second after a lost `pointerleave`).
- **F5. A guard test** (`tests/unit/endless-css-guard.test.ts`): an endless
  CSS animation that is neither stepped nor a named exception fails the
  test. Before, the list was only a document (`movers-100.md`).
- **F6.** The dead `[figure` path in About removed; stale comments; ADR
  0206's status and an addendum (its motivating mark is still now; M65's
  watt gain is within the runs' spread).

## The phone's lens test (found by the last full run)

`phone-round-53k.spec.ts:501` passes at v0.31.6 and failed on main whenever
it ran after another lens test in the same worker; stage 101 had written it
off as a flake under load. Cause: since ADR 0190 (9525c86f) the page shows
the map's picture itself, and in headless Chromium that stalls the page for
about 0.7 s just as the test's finger lands. The lens's hold-to-resize
timer (400 ms of wall clock, `src/phone/lens.ts:312`) then fires before the
first move arrives, and the drag becomes a resize. The lens code is
unchanged since the tag. Fixed in the test (83056f3a: `locate` waits for
the room's picture; no assertion loosened; 10 of 10). Whether a real phone
stalls long enough to meet it is not known: see Open 7 and the test guide.

## The public texts, corrected (the owner approved all, 2026-12-09)

Branch `docs/102-report`; ADR 0192 addendum. Through the builder, whose
check is clean.

- "Check it yourself" no longer says everything is in the source: each
  run's figures and the tools are; the per-reply logs are not published.
- "How we measured" names the date (7 December 2026), the machine (Dell
  XPS 15 9520, i7-12700H, 3456 × 2160 at 60 Hz, Hyprland 0.57.2), that the
  chart's series ran on a test build of that day, and how the setup differs
  between the clients (new profiles driven by a test tool, the rule that
  finds the browser's picture, MMapper with TLS against a plain WebSocket,
  Mudlet's Xwayland and its two readings).
- "Steadier in the slowest tenth" carries its condition (the weather off or
  a still day sky; under a night sky, level).
- Resting: "about 18 to 19 → 11.8 ms" against the released version (14.4
  was a state never released).
- The Chromium flag sentence, the start page's watts (measured before the
  sheen was stepped), "six things" plus the seventh, internal jargon out,
  chart 2's note list printed.
- The owner's three phrases: About now says "level with tt++ and within
  about 2 ms of Mudlet"; "the typical differences … under one screen
  picture (a few milliseconds to about 16)" (16, not the proposed 15: the
  largest typical gap is 15.6 ms); "up to about 12 ms (two thirds of a
  screen picture) after Chromium, and more while a kill slides into the
  Statistics pane".

Not verified by the correcting agent: that M41's windows filled the screen
(left out); the i7-12700H is read from this machine, not from a file.

## Open: for the owner

1. **Chromium and WebKit without the weather's page path (the s3 trial).**
   Done on the owner's word (2026-12-10, "Ta med det i den här releasen"):
   `weatherPagePath()` is true only for Gecko (ADR 0195 addendum, merge
   e509ae8a). M68 (Chromium, default page, six runs a side): median 15.7
   against 15.3, slow tenth 24.8 against 22.2, late share 25 against 17 %.
   Safari is back on the path v0.31.6 had.
2. **The default page in Firefox as installed reads 16.6 ms, not 12.**
   Done on the owner's word (2026-12-10): the report's balanced item now
   says its figures are with the weather off and gives M67's default page
   under a free sky (15.9 to 17.2 ms, against 20.2 to 22.1 for 0.31.6);
   facts `m67.*` in `facts-101.json` (since M69 in `facts-102.json`).
3. **About half of the shipped changes help only under `layout.frame_rate`
   0** (ADRs 0196, 0197, 0199, 0203, 0204, 0205): they repair a power draw
   that the recommended setting itself causes. Defensible while the report
   recommends the setting; in Firefox as installed and Chromium they were
   checked at one run for "no harm". Nothing to decide now; it is the frame
   for any later "is this worth its code" question.
4. **Built without the owner's specific word**, proposed to stand: the
   start sky holds one picture for one refresh about once a minute in every
   normal browser (the probe for `frame_rate` 0, ADR 0199 addendum); the
   wordmark sheen (0204), the demo's bar (0205) and the replay poster's
   ring are stepped; `#perf`'s fps is a mean of ten sampled frame pairs a
   second.
5. **Recorded:** the owner keeps ADR 0197's 6.4 → 11.4 ms under
   `frame_rate` 0 (addendum there).
6. **Everything was measured on one laptop** (Linux, Wayland, 60 Hz).
   Chromium's large gains rest partly on Chromium under Wayland (M50); on
   Windows and macOS the steps may buy less for the same look. An hour with
   Chromium on X11 (`--ozone-platform=x11`) would show how much.

7. **A drag of the map lens taken for a resize** if the page stalls 400 ms
   or more as the finger lands (above). Seen only in headless Chromium.
   If the iPhone test shows it, the hold needs hardening (not arming when
   the page drew no frame during the hold); that changes when the resize
   arms, so it is the owner's call.

## Left as it is (known, small)

- Two tests for "is this `frame_rate` 0" with different strictness share
  one latch (`ASAP_TEST` in `frame-rate.ts`, the sky's own); a false
  'asap' (a screen of 360 Hz or more, perhaps clamped clocks) puts balloons
  and the start sky on a 60 Hz timer until reload. A downgrade, not a
  break.
- The map posts frames without an acknowledgement; a one-second stall under
  a blinking mark queues about 15 bitmaps. Bounded today.
- No redraw of the map's page canvas when a tab returns (WebKit may drop a
  2D canvas's store in the background; suspected, not seen).
- The 20 Hz steps go on in a Firefox window that is covered but not hidden.
- `window.__wcQuiet`, `data-wc-balloon-clock` and `data-sky-clock` ship
  (tests and the bench read them); negligible.
- The same drift-corrected timer grid is written out five times.
- Never measured: heavy combat output, long scrollback, scripts running in
  WebCockpit itself, phones, Safari, other refresh rates, slow machines.
- The report's `moving.dates` says 6 to 8 December; M62–M64 ran on the 9th.

## Tests

- Before the merges (main 895e2af6): typecheck clean; unit 6978 passed;
  full e2e 2420 passed, 9 failed under load (three agents working), all
  pass alone; `phone-round-53k:501` failed once alone, then 4 of 4 (flaky).
- After the merges (main 540d5984, the machine alone): typecheck clean;
  unit 6990 passed; full e2e 2423 passed, 6 failed; five pass alone 3 of 3;
  the sixth is the lens test above, fixed in the test and then 10 of 10.
  The three that fail at five workers in both runs and never alone
  (`start-sky-clock:37`, `quiet-page:136`, `81-comm-tokens:162`) are timing
  tests that do not hold at five workers.

- The final state (main with the report from M69, version 0.32.0, the
  machine alone): typecheck clean; unit 6992 passed; full e2e 2425 passed,
  4 failed at five workers (`keymanager:469`, `quiet-page:136` and `:140`,
  `start-sky-clock:37`), all pass alone 3 of 3.

## Test guide for the owner

**A. An iPhone or iPad (five minutes; Safari was never run with any of
this).** Open the dev server over the tailnet.

1. The start page loads and the sky moves. Open About: the Response time
   section reads well and `0` and `-1` are marked as values.
2. Enter MUME (or a replay). Turn the weather on in Settings: a sky shows
   behind the text and the panes keep their fill.
3. Get a spell with a timer near its end (the pulse) and a group with a
   moving bar: the pulse blinks and the bars slide and stop, none freezes
   half way.
4. Open the map lens, move a few rooms: the map follows.
5. With the lens showing, walk into a new room and at once drag the lens
   somewhere else, a few times: it moves; it does not start resizing.
6. Put Safari in the background for half a minute and return: the sky, the
   map and the timers are as they should be.

Wanted: anything frozen, blank or stuck; a screenshot if so.

**B. The texts.** Read About's Response time and `latency.html` once.
Both were rebuilt from M69 after the corrections above (see "M69" below):
About now says "about 15" and "up to about 10 ms (more than half a screen
picture) after Chromium"; the report's headline is "As fast as tt++ in the
typical reply" and no longer claims a steadier slowest tenth with the
weather on.

## Release (2026-12-10)

Staging from a branch `staging-0.32.0` (its first build failed on
`weather-body-golden`: full-precision logs differ on GitHub's runner; nine
significant digits now, fa39c0bf). The owner followed guide A on an iPad:
all good. `main` and `v0.32.0` pushed on his word; the production deploy
green, `npm run test:prod` against mumecockpit.com 36 passed. The staging
branch is removed from GitHub.

## Cleanup

Removed: every worktree and branch of this session, and on the owner's
word the eight stage 99 worktrees. Their branches are kept, local only
(`bench/99-feat`, `bench/99-final`, `bench/99-main`, `bench/99b`,
`bench/99s-feat`, `bench/99s-main`, `trial/99`, `trial/99b`): trial flags
and series scripts that are not on `main`.

## Owner feedback

- 2026-12-10, the iPad on staging: "Testguiden följd på Ipad. Allt ser bra
  ut."
- About: the clause "and more while a kill slides into the Statistics
  pane" out (too detailed, nothing a player meets daily); Response time
  below Account and settings (3bb011fc). The report still names the slide.
- The three choices left to him (two chart rows a browser, the "Why"
  paragraph kept as a reading, the page's rounding) stand unanswered.
