# 0192 — The latency report rewritten from one reviewed data file

- Status: Accepted (2026-12-05), stage 93. The report's subject and its
  three charts are the owner's direction (2026-12-05 00:35, stage file
  "Owner's directions for the night"); the rest is technical. Not
  published: the owner reads it first.
- Superseded for the data path by ADR 0189's addendum of 2026-12-07
  (stage 97): `r4-numbers.json`, `transfer-r4/r5/r6.mjs` and
  `data-93.json` are no longer read. The rebuild now:
  `m41-numbers.mjs`, `m42-numbers.mjs`, `m54-numbers.mjs` →
  `page/build-latency-page.mjs` → `page/render-charts.mjs`. Later
  report addenda are in ADR 0189.
- Supersedes: the page of ADR 0189 (`public/latency.html`, its content,
  its charts and About's `RESPONSE TIME` text). ADR 0189's technical
  frame stands: one static file with no script, inline style and SVG,
  local fonts, served at `/latency`.
- Related: ADR 0190 (the map's frames), ADR 0191 (a page at rest),
  `notes/research/latency/review/r4-method.md` and `r4-numbers.json`,
  `notes/research/latency/page/`, `src/chrome/frames/about.tsx`.

## Context

The page of stage 92 told the journey of the investigation and was
overtaken by stage 93: two fixes changed the figures, tt++ and Mudlet
were measured through MMapper, the weather turned out to be two states,
and the laptop's power profile turned out to move a browser's reply more
than anything else. The reviews of the old page found its main defects in
the wording of claims: still-page figures under the words "default
settings", "level" and "ahead" where single runs did not carry them, and
numbers retyped into prose.

## Decision

1. **The page describes the client as it is now**, not the journey:
   the short answer; how we measured; five charts (the clients; what
   MMapper adds; the weather; the power profile; what puts Firefox on
   the screen's rhythm); what you can do, in the order power profile,
   Firefox setting, weather; what it does not show; every number in
   tables. The product is called MUME Cockpit, as every text a player
   reads (`src/looks/picker.tsx`).
2. **One data file.** `notes/research/latency/page/data-93.json` is made
   from the method review's `r4-numbers.json` by `transfer-r4.mjs`; no
   number is retyped. `build-latency-page.mjs` reads it and writes
   `public/latency.html` and the charts as standalone SVG
   (`page/out/`); `render-charts.mjs` renders those to PNG at twice
   their size in `public/latency/`, with the site's DejaVu Sans Mono.
   The page links each PNG.
3. **The build enforces the rules of claims.**
   - No figure is typed into the prose: every digit outside a
     `data-ref` span or a `<code>` fails the build.
   - "Ahead", "behind" and "no difference we could measure" are printed
     by `versus()` from the review's own comparison of the pair
     (`compare` in the data: the gap between the runs' extremes against
     the run-to-run spread, once). A pair the review does not compare
     cannot be printed.
   - A sentence that states a direction in its own words names what it
     assumes (`assume`), and the build fails when the review's verdict
     no longer carries it.
   - Chart text that collides or leaves the picture fails the build
     (boxes computed from the mono face's advance).
   - About's `RESPONSE TIME` section is built from the same data, and
     the build fails when `about.tsx` does not hold exactly that text
     (`--about` prints it).
4. **Weather rows** follow review r4, F1: rule S3, the per-run range in
   the prose, and in the chart the same replies sorted by the state of
   the sky (quiet, moving; rain at about 30 pictures a second). For
   Firefox as installed while pictures flow the row spans S3 to S4.
5. **The charts** are dark only, like the page. Three hues for three
   kinds of client (tt++, Mudlet, MUME Cockpit), validated on the page's
   surface for colour-blind readers, and every row carries its name. On
   the page a chart is one column; the shareable one is laid out 1200 px
   wide with no text under 14 px. There is no hover layer: the page has
   no script, and the tables carry every value.
6. **About** names the three things to do in the same order and links
   the page. `powerprofilesctl set performance` is a `cmd` token like
   `about:config`. The rest of About keeps the name WebCockpit until the
   owner has decided about it.

## Left out

- The journey, the corrections of earlier versions, the connection test
  (WebSocket against telnet) and the server's pulse: stage 92's page is
  in git (`35e9268a` and before).
- Key press to command sent, and the whole trip from the key: the review
  gives reply to picture only.
- Chromium's own caret painting at rest, and pictures per second with
  `layout.frame_rate` 0 during sends (review r4, F5: not for the page).
- A light variant of the charts.
- Night, snow, and the share of play under a quiet or a moving sky: not
  measured.

## Consequences

- New numbers mean a new `r4-numbers.json` (or its successor), then
  `transfer-r4.mjs`, `build-latency-page.mjs`, `render-charts.mjs`, and
  pasting `--about` into `about.tsx` if the build asks for it.
- The standalone SVGs and the PNGs are generated files in git.

## Addendum, 2026-12-05: the reader and claims review

The reader and claims review (`notes/research/latency/review/r4-reader.md`)
found the numbers sound and the framing in the client's favour. Its eleven
must items and most should items are applied:

- The short answer opens with "tt++ through MMapper was ahead in every
  scene" and with the page as it first opens (Firefox as installed, weather
  on), then gives the gap to tt++ for each of the three browser setups.
- "As most players have them" never stands without MMapper's hidden window;
  the page says that MUME Cockpit's own connection was not encrypted.
- Every chart's subtitle defines the measure itself; a room's time is "to
  the text", with the map's own picture time in the footnote.
- Chart labels state their rule in the legend (one number: runs within
  1 ms, the middle). Rain rows are the runs as they fell.
- The build checks what can be checked by rule: the hidden window, a
  weather figure without the two states, the measure in each subtitle,
  chart 5's "the measurements suggest", About's scene and "two runs each",
  encryption without MUME Cockpit's connection, and "ahead in every scene"
  against the review's verdict for each pair.

Not done: A20 (shorter "What this says" lists), A21 (About's two product
names, an owner decision), B24 and B27 (facts the review's file does not
hold).

## Addendum, 2026-12-06: Firefox with the weather on, by rule W

Decision 4 is corrected for Firefox (as installed and with
`layout.frame_rate` 0). Rule S3 took the first commit over the output pane
after the DOM mark. Stage 94's method review
(`notes/research/latency/review/r5-method.md`, F1) and its settling check
(`docs/stages/94-text-as-fast-as-a-terminal.md`, M19) showed that with the
weather's canvases on the page that commit is the canvases' early composite
and does not hold the text. The text is in the first whole-window commit
(rule W). With the weather off the two rules agree; Chromium is not
affected. The page was not published with the old figures.

- **Numbers.** `review/scripts/r8final.mjs --r5` writes
  `review/r5-numbers.json` from the same dumps (`s93/m9`): r4's content,
  with the eight rows `ff.*` and `ffs.*` that have `clear` or `rain`, their
  fourteen `weather` states and the comparisons that use them by rule W.
  Each corrected row carries `rule: "W"`, a note and its S3 figure. Without
  the flag the script still writes `r4-numbers.json`, byte for byte.
- **Data.** `page/transfer-r5.mjs` (renamed from `transfer-r4.mjs`) fills
  `data-93.json` from `r5-numbers.json`. The build refuses a Firefox
  weather row that is not by rule W.
- **What changed on the page.** Text on its own, weather on, typical:
  Firefox as installed 19.9–24.1 ms (was 14.7–14.8) against 11.9–12.3 with
  it off; with the setting 18.3–20.9 (was 9.4–9.9) against 11.8–12.1. The
  S3-to-S4 range of decision 4 is gone: a weather row is one figure.
- **Sentences rewritten, not renumbered.** "With the Firefox setting the
  weather did not cost text" (short answer, chart 3's text, the setting's
  section, the weather advice, About) now says that it costs text with the
  setting too; the advice for Firefox with the setting is the same as for
  Firefox as installed. "Two pictures can each be the first that holds the
  text, and we cannot tell which" is replaced by what was found: the first
  picture is the weather's own, and the clock stops at the one with the
  text. "A machine kept awake by the weather" is withdrawn. After a
  command the weather no longer shows as a gain in Firefox: no difference
  in the typical reply, a later slowest tenth with the setting.
- **Checks.** The `assume` lines for the setting now require "behind" for
  text on its own and with the map moving, and "level" after a command.

To rebuild: `node notes/research/latency/review/scripts/r8final.mjs --r5`,
then `transfer-r5.mjs`, `build-latency-page.mjs`, `render-charts.mjs`.

## Addendum, 2026-12-06: the weather from stage 95's final series

ADR 0194 shows a still sky through the page's own canvases, so the
weather rows of stage 93 (the worker canvases always) no longer describe
the client. The page's weather now comes from stage 95's final series
M30 (`notes/research/latency/review/r6-numbers.json`, reviewed by
`r6-method.md`): a sky set for the test (still, mixed, moving), this
version against the one before, tt++ through MMapper in the same series.

- **Data.** `page/transfer-r6.mjs` (renamed from `transfer-r5.mjs`) adds
  to r5's content the keys `<ff|ffs|cr>.<still|mixed|busy>[b].text.<own|cmd>`
  (`b`: the version before), `<b>.off95`, `tt.mm95`, the power of each
  sky against the weather off (`power95.*`), a few facts of the stage
  file (the real sky's rates and share, M29e; rule W's possible overstatement
  with the setting, r6 / M29a), and the comparisons of those keys by the
  same rule as `r8final.mjs` (gap between the runs' extremes against
  s = 0.5 / 1.2 / 2). It also compares `ffs.perf.text.cmd` with
  `ff.perf.text.cmd` (stage 93, M10; M28 measured the same again).
- **What changed on the page.** Chart 3 and its text, the weather in the
  short answer, chart 5's weather rows, the "why", the setting's section,
  the weather advice and the limits use the new keys. Chromium being
  about 1 ms later than the version before under a still sky is said
  plainly. The setting's section and About say that the setting keeps
  its worth on the performance profile. Stage 93's weather tables stay,
  captioned "Before this version".
- **Checks.** The weather `assume` lines are replaced by ones on the new
  pairs (a still sky costs Firefox as installed; this version is sooner
  under a still sky by more than 3 ms; a moving sky costs Firefox and
  Chromium; the setting costs less under every sky; the setting is worth
  having on performance).

To rebuild: `r8final.mjs --r5`, `review/scripts/r6/m30numbers.mjs`, then
`transfer-r6.mjs`, `build-latency-page.mjs`, `render-charts.mjs`. Not
published.

## Addendum, 2026-12-09: the release review

A fact-check of the public texts before the release (the report
`public/latency.html` and About's RESPONSE TIME) found statements the
data or the record did not carry. The owner approved every correction,
his own wording included. All are made in the source
(`page/build-latency-page.mjs`, `page/facts-97.json`,
`page/facts-101.json`), the pages regenerated; no figure of a series
changed and the charts' pictures are untouched.

- **About.** Not "on a par with tt++ and Mudlet" but "level with tt++
  and within about 2 ms of Mudlet" (`parWords`: per client, level by the
  rule or "within about N ms", N at most 3). Not "a few milliseconds, a
  fraction of one screen picture" but "under one screen picture (a few
  milliseconds to about 16)": the largest typical gap between the
  browser rows, 15.6 ms, from the data (`browserGapMax()`, also in the
  report's short answer; the review's draft said "about 15"). Firefox
  as installed comes "up to about 12 ms (two thirds of a screen
  picture) after Chromium, and more while a kill slides into the
  Statistics pane" (11.6 ms; M55b 33.5 against 15.2), not "up to half a
  screen picture".
- **"Steadier in the slowest tenth"** carries its condition: with the
  weather off or under a still day sky; under a night sky, level
  (`steadierWords`, by the verdicts; a cloudy day is steadier too and is
  not named).
- **What was measured, said plainly** in "How we measured": the date
  and the machine (facts `m41.date`, `hw.laptop`, `hw.screen`,
  `ver.hyprland`); the chart's series ran on a test build of 7 December
  (`bench/97-feat` d163541e), the still page read again at the same
  level later, on balanced only (checked against M41's cells); how the
  setup differs between the clients (a new Firefox profile driven by a
  test tool, protocol logging for every client, the browser's picture
  found by a rule and not by pixels, MMapper with TLS against a plain
  WebSocket, Mudlet in a rootful Xwayland and the faster of its two
  readings: M42's 5.1 / 5.9 and 10.6 / 13.7 are printed). "A production
  build" is gone. "Check it yourself" says that each run's figures and
  the tools are in the source and that the per-reply logs are not
  published.
- **Figures put in their context.** The start page's 3.5 to 4.6 W over
  Firefox as installed was measured before the wordmark sheen was
  stepped (ADR 0204) and not again. Chromium's frame-limit flag: an
  early series of 4 December, the slowest tenth near 20 ms (README §4).
  Resting in Firefox as installed: "about 18 to 19 → 11.8 ms (against
  the released version; two series)" (fact `rest.released`: M56b main
  18.2, M56 19.4), not 14.4, which was ADR 0201's 3 Hz vignette, never
  released. A seventh endless mover, the weather demo's bar (ADR 0205),
  is named beside the six.
- **Wording.** No series or file names in the prose ("M50", "final
  series, two builds", "the quiet page's speed"). Chart 2 prints its
  note list, as chart 1 does.
- **The version.** "The version after 0.31.6" is one value,
  `meta.asOf` in `page/facts-97.json` (the builder's `AS_OF`): the
  release number goes there at release.
- Not changed, the owner's judgment: About's "Keystrokes go to the game
  at once, macros and actions fire without delay".

## Addendum, 2026-12-10: one series on the final product (M69)

**The owner (2026-12-10):** the report must hold no test that does not
correspond to the final product; what is no longer current goes, and
what is needed is measured again. Until now the page joined M41 (a bench
build of 7 December, the skies pinned by a bench-only flag, Chromium on
a weather path that ADR 0195's addendum removed), M42, M54 and a dozen
shorter series of stages 96 to 101, several of them on builds that no
longer exist.

**Decision.** Every figure on `public/latency.html` and in About's
Response time is from M69: one sitting on 10 December 2026, a plain
production build of main at 73b99cf5 (version 0.32.0), 334 runs, none
left out (`review/m69-numbers.json`, `series-102-m69.sh`,
`m69-numbers.mjs`). The one exception is M67's sentence, which compares
the released 0.31.6 with main on its own stated date.

- **Data.** The builder reads `review/m69-numbers.json`,
  `page/m69-facts.json` (printed nowhere: every one of its figures is
  checked against the builder's own reduction of the runs) and a new
  `page/facts-102.json` (the version, the machine, the clients'
  versions, the bench's constants, the load's counts, M67). A fact the
  page does not use stops the build. `facts-97.json`, `facts-100.json`,
  `facts-101.json`, `r8-final-numbers.json`, `r10-m42-numbers.json` and
  `m54-numbers.json` stay in the tree as the history of their stages
  (older reducers read them); the report reads none of them.
  `meta.asOf` is "version 0.32.0".
- **The skies live.** The chart's "calm weather" rows are "weather on":
  the default page under a day, a night and a cloudy sky that nothing
  holds still, the bar the sky with the slowest tenth, as before
  (`SKIES`, `SKY_NAME`, footnote 2, the weather section). Four runs a
  cell of 80 replies, 200 under a sky.
- **One series.** MUME Cockpit for the terminal, powwow, the loaded
  clients and tt++ taking GMCP are rows of the same series (two runs a
  profile), so "the second series", "the third series", their link rows
  and their footnotes' cross-readings are gone, with the `M42_CLIENT`
  and `M54_CLIENT` adapters. The builder checks its verdicts against the
  reducer's (`verdicts`) and that each loaded client reads as bare.
- **Things that move** are cells of the same file (`bal.<who>.timers.u`,
  `.stats.u`, `.tipday.u`, `.tipnight.u`), so they go through the same
  rule of claims as the chart: a spell timer pulsing with a group-mate's
  bars, and a kill sliding into the Statistics pane, each against the
  still page of the series; a small table prints them.
- **Struck, because M69 did not measure them:** the balloons' figures;
  the six endless movers (Playwright's Firefox 155) and the seventh; the
  wordmark sheen and the whole start-page watt chain; the Statistics
  list's scrollbar; fog; the Chromium frame-limit flag's figure; the
  resting and sleeping figures (one sentence in words stays: the
  darkening is gone, ADR 0202); the count of 66 movers; the watts before
  the timers were stepped ("Instant paint and things that move");
  Mudlet's "same as on 5 December" and "the faster of its two readings";
  "its fastest replies equal powwow's"; kitty's input delay for long
  replies; and of the second Firefox setting everything but a day and a
  night sky (cloudy, the pulse, the bars, a still page, "1 changes
  nothing", "with instant paint it is not needed", the slow-tenth and
  rest-power lines, the two Mozilla bug numbers). `STEP_ALL`, `TIP`,
  `M57`, `START_FIXED`, `STATS_STEP`, the still-page check against
  `m41.date`'s cells and the unused `skyTag` went with them.
- **What the data changed in the words.**
  - "Steadier in the slowest tenth" holds with the weather off only.
    Under the living skies instant paint's slowest tenth is level with
    tt++'s or, for text on its own under a day sky, about 3.5 ms later
    (14.1 against 10.8); the headline and the chart's caption say so
    (`wxTailWords`, from the verdicts of every sky and both replies).
    The typical reply is level with tt++ with the weather off and on.
  - Firefox as installed: with the weather on its text on its own takes
    11.5 to 15.4 ms on performance, said in the short answer; the
    balanced paragraph prints each browser's range under the skies.
  - MUME Cockpit for the terminal on balanced: beside Firefox with
    instant paint its reply to a typed command is about 2 ms sooner
    (11.8 against 13.8); the four comparisons are printed as they fall.
  - The second Firefox setting: a clear gain under a night sky (14.5
    against 20.4, every run), a small and uncertain one under a day sky
    (14.2 against 16.0, level by the rule).
  - Instant paint's power: while kills slide into the Statistics pane it
    drew 13.2 W against 4.3 W as installed, which the setting's "three
    things to know" now says.
  - The start page: six runs of power at rest, three a side, overlap; the
    page says that it says nothing of the start page.
  - "On balanced every client is later" became "the browsers and Mudlet
    are later; tt++ moves by about 1 ms, within its own spread".
  - "How we measured" says in one sentence that the clock starts at the
    server's send, so no figure holds the link to the game, and that the
    wait of 30 to 60 ms before the reply to a typed command stands for an
    ordinary link to MUME.
- **About.** The same three sentences from M69: "under one screen
  picture (a few milliseconds to about 15)" (14.9 ms: instant paint
  against Firefox as installed, the reply to a typed command, weather
  off, performance); "level with tt++ and within about 2 ms of Mudlet"
  (1.9 and 2.2); Firefox as installed "up to about 10 ms (more than half
  a screen picture) after Chromium" (10.1 ms, 0.6 of a picture: the
  reply to a typed command under a night sky, performance; `shareWords`
  now says "more than half" from 0.55 to 0.63 and "two thirds" only from
  0.63), "and more while a kill slides into the Statistics pane" (33.5
  against 14.3). The gaps to Chromium are taken sky by sky, the same sky
  on both sides.
- **Rounding.** The page prints the mean of the runs' figures to one
  decimal; `series-m69-reduced.txt` rounds to two decimals first, so a
  few figures differ by 0.1 between the two (7.1 and 7.2 for instant
  paint under a day sky).

## Addendum, 2026-12-10: one row from a second series (M70)

The owner asked for one more bar: MMapper's own client (the Client Panel
built into MMapper 26.06.0, its own window with the map beside the text).
It was measured that evening in a short series of its own, M70
(`review/m70-numbers.json`, `m70-numbers.mjs`: 32 runs, none left out,
23:07–23:51, the same bench, rule and server bytes, both power profiles in
M69's turns, four runs a cell and profile, 80 replies a run), with tt++
through MMapper run again beside it as the check.

- **The rule bends once, under a condition.** Every figure on the report
  stays M69's except the row `mmc.mm` ("MMapper's own client⁵"), which the
  build reads from M70 (`--numbers70`, the same `loadNumbers()`; `M()`
  takes who `mmc` from M70, everyone else from M69). The build stops
  unless M70's tt++ through MMapper reads within 0.5 ms (`TIE_MS`) of
  M69's in every profile, scene, typical reply and slowest tenth (it reads
  within 0.2), unless M70 is of M69's day and after its last run, in the
  same block order, and unless both record the MMapper of the fact
  `ver.mmapper`.
- **Counted apart.** The row is marked `series: 'M70'`; its runs are
  checked on their own (`RUNS_70`), never folded into M69's `RUNS_MAIN`.
  Footnote ⁵ says it is a series of its own, four runs a bar, in which tt++
  read the same as in the main series; the Method note says "4 for row ⁵";
  "How we measured" says it in two sentences with the 0.2 ms and M70's run
  count, and "in one sitting" now names the evening's series beside it.
- **Hue.** Mudlet's blue: the two clients with a window of their own (Qt
  programs), where tt++'s green stands for the clients in kitty. A fourth
  hue still fails the palette's floors.
- **No verdict prose.** The row adds no sentence of comparison. The
  sentences that claim across every charted client stay true and are
  computed over the new row too (powwow is still the fastest of all;
  Mudlet is called faster than MUME Cockpit, never the fastest). Title,
  meta description, subtitle and the main chart's title name MMapper's own
  client; the "MMapper hidden" limit now says it was hidden behind the
  other clients, and the setup paragraph says where its picture is timed.
- **About is unchanged** (`--about` identical, `about.tsx` untouched).
