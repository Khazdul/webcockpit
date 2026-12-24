# 0215 — The desktop app in the latency report; no browser setting is named

- Status: Accepted (2026-12-24), stage 107. The release waits for the owner's reading.
- Context: the desktop app is out (0.1.0). `/latency` and About's Response time told of the browser and of two Firefox settings.
- Amends: ADR 0192 (the report's figures come from one series; its addenda of 2026-12-10).

## Decision

1. **Two ways to play** (the owner, 2026-12-23): the desktop app for the fastest client, else the browser as it is. Instant paint
   (`layout.frame_rate`) and `gfx.vsync.compositor.unobserve-count` are named neither in About nor on the page: the build
   fails on them. Their runs stay in `review/m69-numbers.json`.
2. **A second series on the charts, M71** (`series-107-m71.sh`, `review/m71-numbers.json`): the released AppImage, four runs a
   cell and profile, powwow and tt++ through MMapper beside it. Two rows, "weather off" and "weather on", in a hue of
   their own (`#e6c229`), as M70's row stands: marked `series`, counted apart, with its own footnote.
3. **The clock stops at the first picture with game text**, which the app marks itself (`--marks`): with the weather on it draws all
   the time, and a picture of the sky is not an answer.
4. **The check, set before the series:** powwow and tt++ within 1 ms of M69 in every figure. One of sixteen was not: powwow's
   typical reply to a command on balanced, 2.3 ms against M69's 3.5 (two runs, 3.1 and 3.9). The limit was not moved. The page and
   the balanced chart's footnote tell of it, `TIE71_TOLD` names it (the build fails if it is any other, or none), and "as fast
   as powwow" must hold against powwow of both series.
5. **"As fast as" is the page's rule, not a feeling:** in no state (weather off, day, night, cloudy, as in play, through MMapper),
   profile, kind of reply, typical or slowest tenth is the app behind. Nearest: as in play, the reply to a command, the slowest
   tenth, 2.3 ms against 1.3; its runs lie between 1.5 and 2.8. The page says so beside the figure.
6. **The browsers' rows are M72's** (`review/m72-numbers.json`, 2026-12-24): Firefox and Chromium with 0.35.0, M69's script, order and
   four runs a cell, 128 runs and none left out. 61 of 64 figures are level with M69 (0.32.0). Text while things move was not run
   again: it stays M69's, beside M69's own still page.
7. **Linux only is said** in About, in the short answer and first among the limits.

## Consequences

- About's milliseconds are typical times on the performance power mode, and it says so: on balanced the app is at 2.0 to 3.2 ms.
- A new release of the app does not need a new series, but `ver.app` on the page is the version that was measured.
- The app is measured connected directly, as it plays; powwow and tt++ through MMapper, as they do. The app through MMapper
  is in the tables and is as fast as powwow too.
