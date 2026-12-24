# Stage 107 — The desktop app's response time

Status: **Released in 0.35.1** (2026-12-24). ADR 0215.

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

**After four blocks (04:32):** 60 of 64 figures level with M69; four moved by the rule (one later, three sooner, by 1 to 3 ms), about what
two runs beside four give by chance. As decided, the rows are then measured in full: four more blocks, `pbbp`, so four runs a cell
as M69, and the charts' browser rows become M72's. The things that move stay M69's, beside M69's own still page.

**The whole of it (06:36):** 128 runs, none left out. 61 of 64 figures level with M69; the others moved by 1.0 to 2.6 ms.

## Results (performance; typical / slowest tenth, ms)

| | text by itself | reply to a command |
|---|---|---|
| the app, weather off | 1.5 / 1.7 | 1.0 / 1.2 |
| the app, weather on (the slowest sky) | 1.0 / 1.6 | 0.9 / 1.1 |
| the app, as in play | 1.1 / 1.8 | 1.0 / 2.3 |
| powwow, the same night | 1.7 / 1.8 | 1.1 / 1.3 |

Level with powwow in every state, on both profiles, by the page's rule. The weather costs the app no time, so nothing had to be
mended. The one figure that stands out is as in play, the reply's slowest tenth (runs 1.5 to 2.8).

## Tasks

- [x] The bench: the app by WebSocket with the browsers' GMCP; the series, its reducer, a smoke run
- [x] M71 run and reduced; block 9 (the run over midnight)
- [x] M72: the browsers at 0.35.0
- [x] The report rebuilt: the app's rows, instant paint and the second setting gone (`facts-107.json`)
- [x] About's text and its tests
- [x] Tests, ADR 0215, progress
- [x] The owner reads
- [x] Release on the owner's word
- [ ] The text to the community

## Test guide (the owner)

1. `npm run dev`, then the start page → About → Response time. Is the choice clear: the app for the fastest, else the browser?
2. `/latency.html`: the first chart, the box under it, "The weather". Is anything claimed too strongly, or too modestly?
3. The two pictures to share: `public/latency/chart-1-main.png` and `chart-2-balanced.png`.
