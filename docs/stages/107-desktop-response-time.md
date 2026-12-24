# Stage 107 — The desktop app's response time

Status: **In progress** (begun 2026-12-23). ADR 0215.

## Goal

About's Response time and `/latency` tell of the desktop app (0.1.0) too, on the charts and in the words. If the figures
carry it: as fast as powwow, the fastest client measured, with panes, map and weather on. Last, a text to the community.

## The owner's word (2026-12-23)

- The whole plan is accepted: a new series with the released app, two rows on the charts ("weather off", "weather on") in a
  colour of its own, About leads with the desktop app, "timed on Linux only" said plainly, and if the weather costs more
  than 1 ms the app is mended and measured again before anything is published. The owner reads the pages before a push.
- Instant paint and the second Firefox setting leave About and the report altogether. The choice is simple: the desktop
  app for the fastest client, else the browser as it is.

## Why a new series

The app's figures of 2026-12-22 are from builds without the weather, on performance only; the morning's series
(2026-12-23) ran under a locked screen.

## M71

`notes/research/latency/series-107-m71.sh`: the AppImage of `native-v0.1.0` (unpacked, sha256 as the release's), 8 blocks
`pbbppbbp`, four runs a cell and profile. The app direct by WebSocket: weather off, day, night, cloudy, as in play (every pane
open and fed, a new room each reply, cloudy); through MMapper with the weather off. powwow and tt++ through MMapper as the
check against M69: within 1 ms in every figure, set before the run. A fresh folder each run (`native-seed.mjs`). Runs with a
busy program beside them are left out and made again.

**Found while it ran (2026-12-24, 01:20):**

- One run (`m71-05-p r3 app day.c`) has "no pictures". The app drew them: its log holds 201 marks of text. The run began a second
  before midnight UTC, and the bench reads the log's clock as if the day never turns. The bench's fault: the run is made again
  in a block 9, and the bench is mended once nothing is being measured.
- With six blocks done, powwow's reply to a typed command on balanced reads 1.1 ms sooner than in M69 (2.3 against 3.5). M69 has
  two runs of it, 3.1 and 3.9. The limit stays at 1 ms. If the whole series is still over it, the page says so, and the app is held to
  be as fast as powwow only where that is true against powwow of **both** series.

## M72: do the browser rows still hold?

Decided before it ran. The app is out thirteen days after the browser rows were measured (0.32.0), so Firefox as installed and
Chromium run again with the released 0.35.0: weather off, day, night, cloudy, both kinds of reply, four blocks `pbbp`, two runs a
cell and profile. The same script and rules as M69 (`series-102-m69.sh`, a plan of its own). The page keeps M69's figures; a cell that
differs from M69 by the page's own rule is reported to the owner, and the rows are then measured in full.

## Tasks

- [x] The bench: the app by WebSocket with the browsers' GMCP; the series, its reducer, a smoke run
- [ ] M71 run and reduced; block 9 (the run over midnight)
- [ ] M72: the browsers at 0.35.0
- [ ] The report rebuilt: the app's rows, instant paint and the second setting gone (`facts-107.json`)
- [ ] About's text and its tests
- [ ] Tests, ADR 0215, progress; the owner reads
- [ ] Release on the owner's word
- [ ] The text to the community
