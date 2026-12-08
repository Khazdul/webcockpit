# 0189 — The latency report is a static page without script

- Status: Accepted (2026-12-04), stage 92. Decision 1's "edited by hand"
  and the snapshot consequence are replaced by the addenda below (a
  generator from the 2026-12-04 evening on); the page's content was
  superseded by ADR 0192 (stage 93), then by the addenda of stages 97–99
  below. The technical frame (one static file, no script) stands.
- Related: ADR 0144 (the site's headers and CSP), ADR 0132 (About as one
  leaf), ADR 0047 addendum (`#perf`: `cmd -> first reply`),
  `notes/research/latency/README.md`, `public/latency.html`,
  `src/chrome/frames/about.tsx`.

## Context

The owner feels tt++ in kitty answer a little sooner than WebCockpit, and
the community holds tt++ in a terminal to be the quickest client. The
measurements of 2026-12-03 and 12-04 (`notes/research/latency/`) say
where the time goes: the WebSocket costs nothing against telnet (≤ 2 ms);
the difference is how a browser hands frames to the compositor, about
5–15 ms at the median and up to about 20 ms at p90 with default settings;
Firefox with `layout.frame_rate` 0 is at kitty's level. Players should be
able to read this in plain words and know what to set.

## Decision

1. **A static page under `public/`.** `public/latency.html` is one file
   with inline CSS, inline SVG charts and no script. It needs nothing of
   the app (no bundle, no service of ours), passes the site's CSP as it is
   (`script-src` is not used; `style-src 'unsafe-inline'` and `font-src
   'self'` are already there), loads its fonts from `public/fonts` with
   relative addresses, and makes no request outside the site. Cloudflare's
   `html_handling` serves it at `/latency`; `_headers` gives that path
   `no-cache` like the other pages. It is edited by hand; the charts'
   numbers are those of README §4.
2. **A section in About.** `RESPONSE TIME` (letter R) after `BUILT FOR
   PVP` gives the finding in a few sentences, the Firefox setting and the
   link. A player who wonders whether a browser client is fast enough
   looks there first. The link is a site file like `LICENSE.txt`
   (`LOCAL_FILES`), opened in a new tab; `about:config` and
   `layout.frame_rate` are `cmd` tokens so they are set in the terminal
   font and are never links.
3. **What we recommend.** Firefox with `layout.frame_rate` 0, with its
   caveats said plainly: the pref is for the whole profile, it is the mode
   Mozilla uses for its own tests and not a supported everyday setting, it
   cost 1–2 W more with the weather on and nothing on a quiet page, other
   sites are not measured (a separate profile is the careful way), Linux
   only.
4. **What we do not recommend.** Chromium's `--disable-frame-rate-limit`:
   it lowers the median (9.5 ms against 14) but keeps a p90 of about
   20 ms and doubles the power (the cores draw 7–8 W against 1.2–1.3 W).
   For Chromium, Chrome and Edge the page names no setting.
5. **The numbers come from `notes/research/latency/` only** (README §1,
   §3, §4; `series-2026-12-04-report.txt`). What was not measured is said
   to be not measured: the server's pulse inside the game, a 120/144 Hz
   screen, Windows, macOS, Chrome, Edge, light on the panel. The page
   never says WebCockpit is faster than tt++.

## Consequences

- The page is a snapshot (4 December 2026, WebCockpit 0.31.6, Firefox 161,
  Chromium 158). New measurements mean editing the file by hand, charts
  included.
- About has eleven sections; the tests that count them and list the
  letters were updated.
- If the CSP is tightened so that inline styles need a hash, this page
  needs one too (or a style sheet of its own).

## Addendum: Mudlet (2026-12-04)

Mudlet 5.1.2 was measured the same afternoon (README §5,
`series-2026-12-04-mudlet.txt`, 8 runs with kitty beside it as the
control) and is in the report as a second desktop client.

- tt++ in kitty stays the reference (the dashed line, the wording).
  Mudlet has a row of its own under it in the three charts (green,
  `#8fbf7f`) and in both tables. The kitty rows keep the numbers of §4;
  the control runs of §5 are named in a note under the tables.
- The finding as the page puts it: the two desktop clients are level, the
  browser is what differs. Of how Mudlet draws the page says only what the
  data shows: its times did not depend on what happened just before.
- The caveats are on the page: a new, empty profile with default
  settings; the project's X11 build, so through Xwayland, one hop more
  than the others; its keys typed with another tool (XTEST), so the page
  gives no key → command number for it. Not measured: a profile with many
  triggers, a Wayland build, an X11 desktop.
- The run count on the page is 35 (27 + 8). About names Mudlet in one
  clause. The numbers now come from README §5 as well.

## Addendum 2026-12-04 (evening): the reviewed report

Two independent reviewers (method, reader) read the page and the data in
rounds; their reports and the triage are in
`notes/research/latency/review/`. What changed:

- **The page is generated** by
  `notes/research/latency/page/build-latency-page.mjs` (numbers in one `N`
  block, charts drawn from it); `public/latency.html` is its output and is
  not edited by hand. `shoot.mjs` beside it renders the page at two widths
  and reports clipped or overlapping chart text.
- **One page, two layers** (the owner's choice): four answers and the
  figures on top, everything deep in `<details>`.
- **What is counted changed twice.** The reply delay is varied (tt++ polls
  on a 10 ms tick and a fixed delay locked onto it); browser numbers are
  taken from the commit whose damage covers the output pane, not the first
  commit after the DOM mark (often the weather's or the map's picture).
  The page has a section on what its earlier versions got wrong.
- **The finding changed.** Mudlet and tt++ in kitty are level (7–8.5 /
  10–12 ms). No browser configuration is: Firefox with `layout.frame_rate`
  0 is about 4–7 ms behind on a still page, Chromium 7–15, Firefox as
  installed 15–25 (6–20 with the weather on). The advice keeps the Firefox
  setting, as "closest to a terminal", not "level".
- **Not claimed:** anything about the glass, other systems, or a cause in
  WebCockpit. The page says that the panes being on seem to cost default
  Firefox about 25 ms, that one trial fix changed nothing, and that the
  cause is not found (`notes/research/latency/webcockpit-ideas.md`, idea 9).


## Addendum 2026-12-07: the report for the finished cockpit (stage 97)

The report and About's section are rewritten from the final comparison
series (stage 97, M41) to say how the cockpit performs now, not how the
stages got there (stage 97 goal 5).

- **Two sources.** `build-latency-page.mjs` reads the series' numbers file
  (`notes/research/latency/review/r8-final-numbers.json`, written by
  `m41-numbers.mjs`) through one adapter, `loadNumbers()`, and the few
  figures from other series (the balloons, the pulsing timers, the
  versions) from `page/facts-97.json`, each with its source. `data-93.json`
  and `transfer-r6.mjs` are the stage 93–95 report's and are no longer read
  (deleted in stage 100, review r22 F14; they stay in git history).
- **The owner's chart first**: the `performance` profile; tt++ and Mudlet
  through MMapper, MUME Cockpit in Firefox with instant paint, Firefox as
  installed and Chromium, each with the weather off and with calm weather;
  two bars a row (text on its own solid, the reply to a command pale), each
  to the typical reply with a thin line on to the slowest tenth; fastest
  first by the mean of the two; MUME Cockpit's rows on a tinted band. Its
  footnotes: instant paint, calm weather, power, method. The same chart on
  `balanced` in the power section, on the same scale.
- **Calm weather** (review r9 F3): of a still day, a night and a cloudy
  day (no rain, snow or birds measured), the sky with the slowest tenth for
  each row and bar, named beside its figures. A sky that reads faster than
  the weather off is "no later" / "costs nothing", never "faster" (r9 F6).
- **"Instant paint"** is the page's name for `layout.frame_rate` 0, never
  "the setting" (the build refuses "with the setting").
- **The rule of claims** is now the page's own (review r9 F4): one figure
  is ahead of or behind another only when every run of the one is on the
  same side of every run of the other and the means differ by at least
  1 ms and by more than either side's own run-to-run spread (tt++'s is
  about 1 ms, its tick); otherwise "no difference we could measure". The
  typical reply and the slowest tenth are judged separately. The short
  answer's headline and which list ("as fast" / "not") a line goes in are
  chosen from these verdicts; Mudlet's sentences are chosen in one place.
  Sentences that state a direction in their own words are checked
  (`assume`, `behindBy`).
- **Corrections** a method review makes to a run's figure go in
  `facts-97.json` (`corrections`), applied by the adapter, which builds the
  cells from the runs (r9 F2: Mudlet's `balanced` typed run by its text).
- **About** shows a small copy of the chart (`public/latency/chart-about.svg`,
  built with the page) through a new block of its text format,
  `[figure <file>.svg <w>x<h>] <alt>`, rendered as an `<img>` with its
  size and its words. Its paragraph and rows are built by the same script
  (`--about`), which fails when `about.tsx` does not hold them. The cmd
  tokens and the one link (`latency.html`) are unchanged.
- **Two charts** as pictures to share (`chart-1-main.png`,
  `chart-2-balanced.png`); the five old ones are gone.

## Addendum (stage 98, 2026-12-07): MUME Cockpit for the terminal, the loaded clients, the quiet page

- **A second numbers file.** `review/r10-m42-numbers.json` (M42, written by
  `m42-numbers.mjs` after review r10) is read by the same adapter; its runs
  join under their own client names (`cockpit`, `firefox0 m42`, `tt++ m42`),
  so they never mix with M41's cells.
- **The main chart's new row**, "MUME Cockpit for the terminal (tt++ + Lua +
  tmux)³": one name in chart, prose, tables and About, since the browser
  client carries the same name (review r12 F3; the owner's brief said
  "... through MMapper", which moved into the footnote, for him to confirm).
  Bare "MUME Cockpit" means the browser client only. Footnote 3: through
  MMapper, a second series the same day, kitty, panes idle, key-to-wire not
  included, and that series' bare tt++ and Firefox with instant paint beside
  this chart's (r12 F2); the build fails if bare tt++ (both scenes) or
  Firefox (text on its own) stop reading level across the series. The one
  cell that does not (balanced typed Firefox, 13.2 against 14.4) is said in
  "The second series". It takes tt++'s hue: a fourth hue fails the
  palette's all-pairs floors on this surface.
- **State words follow the rule** (r12 F1): "later" only where `verdict()`
  says behind, "no later" where ahead, else "unchanged"; About's weather
  line the same.
- **Loaded tt++ and Mudlet** are not rows: the caption says, in r10's
  words, that they read the same as bare, and the build fails if any M42
  verdict (loaded tt++ against bare, loaded Mudlet against M41's bare) says
  they differ, or if Cockpit's stops differing.
- **The quiet page** (ADR 0197): r11's wording in the power section; the
  stage 97 sentence ("looking at a fix") is gone and the build refuses
  `quiet.fixed: false`. Chromium's text held one to three pictures while
  anything animates (r11 F3) is in the Chromium line.
- **"Level"** in "How we measured" now states the rule the build applies
  (1 ms and more than either side's run spread), not "half a millisecond".

## Addendum (stage 99, 2026-12-08): About without a chart, powwow, things that move

- **About → Response time is short** (the owner, 2026-12-07): two
  paragraphs, no chart. `public/latency/chart-about.svg` and the generator's
  'about' chart are gone; the `[figure]` block stays in About's text format.
  What it says is chosen from the data: on a par with tt++ and Mudlet
  ("level with" where both scenes read level by the rule, otherwise "within
  about N ms of", and the build fails above 3 ms); the cost without instant
  paint in **screen pictures** on the measured screen (`picWords`: a third,
  half, one, two ... of a picture at 60 Hz), for the reply to your own
  command (M41, performance) and for text while something moves (balanced);
  the settings that help; the report.
- **The main chart stays first**: the build fails unless the page's first
  figure is chart 1, before the short answer and every section.
- **powwow** (M54) gets a row "powwow through MMapper⁴" from a fourth
  numbers file (`review/m54-numbers.json`, `m54-numbers.mjs --json`), read by
  the same adapter as M42 (`powwow`, `powwow loaded`, `firefox0 m54`,
  `tt++ m54`). The same rules as the terminal Cockpit's row: footnote 4 with
  that series' bare tt++ and Firefox beside this chart's, and the build
  fails if they stop reading level, or if loaded powwow stops reading as
  bare. Without the file the row is left out and listed as pending.
- **Text while things move** is a section of its own (`#moving`): the
  three browsers while a timer pulses or bars slide, against their still
  page, in ms and screen pictures, and the cause (M50,
  `hold-cause-99.md`). It describes main until `stepAll.built` (ADR 0198)
  is true, then M51's figures. The start page's watts under instant paint
  (M48; M48b's once `start.fixed`) are a sentence in the instant paint
  caveats.
- **Pending facts**: a fact waiting for its series carries `pending` (and
  `v: null`); the build lists them, `--final` refuses them, `--check`
  writes nothing.
- **With the data in (stage 99, after r15–r17):** `stepAll.built` and
  `start.fixed` are true (ADR 0198, 0199), the `m51.*` and `start.*` facts
  carry r15 F9's and r16 F2's allowed figures. powwow is the fastest row on
  both charts, so About's "on a par" names tt++ and Mudlet only and gives
  powwow one clause; the short answer has a powwow line (r17's reason: no
  tick). Loaded powwow is one line built from M54's verdicts (later by
  about 1 ms on balanced typed, the one cell that differs); the build stops
  if a cell differs by 2 ms or more, comes out sooner, or in the slow
  tenth. Footnote 4 says where bare tt++ moved by its tick's phase across
  the series (balanced, text on its own). The kitty caveat (r17 N4) is in
  "What we did not measure". M52's tip (`tip.unobserve`, pending) has a
  slot in "What you can do" and About, said only if it passes.
