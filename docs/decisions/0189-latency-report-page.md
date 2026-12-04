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
