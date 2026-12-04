# 0189 — The latency report is a static page without script

- Status: Accepted (2026-12-04), stage 92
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

