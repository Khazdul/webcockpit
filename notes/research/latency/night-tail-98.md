# The night's slow tenth with instant paint (stage 98, goal 4, first idea)

Analysis only, over stored dumps (no runs). Question: Firefox with
`layout.frame_rate` 0 on `performance` has a night slow tenth of 10.3–10.4
ms unprompted (10.0–10.7 typed) against 7.1–7.4 weather off and 7.0–7.4 on
a still day (M41, stage 97; median 6.3 everywhere). Where does it come from?

Dumps: `~/.cache/webcockpit-latency/s97/m41-p-r{1,2}/*firefox0*` (build
`dist-f97b`, seed `wx-seed` 1, `wx-sky:quiet`). Scripts:
`review/scripts/n98/` (`look.mjs` one run send by send, `phase.mjs` the
sky's phase against the DOM write, `cause.mjs` the late sends by cause and
what each cause costs the slow tenth, `spells.mjs` the 60 fps spells).
Rule W as M41 (first whole-window commit at or after the output DOM write
+ 3.6 ms). "Late" = over 8 ms.

## How the commits read

At night every page-path sky picture is a whole-window commit on the 12 fps
grid (gaps 81.8–82.3 ms), so the sky's pictures can be told from the
text's by their phase: the sky's commit lands on its own grid, the text's
4–5 ms after the DOM write. Commits damaged on the content area only
(`0,170,3456,1944`) are the placeholders' pictures (a shooting star at 60
fps). The worker's counters agree: the 60 fps frames of a run are not page
frames (p r1 u: 112 frames at 60 during the sends, 393 page frames of 405
at 12).

## Two causes, about half each

Per run, the late sends (send 3, late in every state and every browser at
17–29 ms, a bench start artefact, left out):

| run | p90 | late | in a 60 fps spell | behind a 12 fps picture | DOM write late (> 2.5 ms) | other |
|---|---|---|---|---|---|---|
| night u p r1 | 10.4 | 16 | 5 (42–46) | 6 | 2 | 3 (8.3–9.2) |
| night u p r2 | 10.3 | 12 | 4 (4, 42, 43, 45) | 5 | 1 | 2 |
| night c p r1 | 10.0 | 13 | 7 (36–40, 78, 79) | 6 | 0 | 0 |
| night c p r2 | 10.7 | 13 | 6 (37–41, 78, 79) | 3 | 2 | 2 |
| cloudy u p r1 / r2 | 7.5 / 7.8 | 7 / 7 | 0 | 1 / 4 | 3 / 0 | 3 / 3 |
| cloudy c p r1 / r2 | 9.0 / 7.4 | 9 / 3 | 0 | 7 / 1 | 1 / 2 | 1 / 0 |
| still day u, c (4 runs) | 7.0–7.4 | 1–4 | 0–1 | 0–2 | 0–1 | 0–1 |
| off u, c (4 runs) | 6.8–7.4 | 0–4 | 0 | 0–1 | 0–4 | 0 |

**1. The shooting star (seeded, the same in every run).** With `wx-seed`
1 a star crosses at 18.3–18.4 s after the first send in all four night
runs: 2.0–2.7 s at 60 fps on the placeholders, then up to `PAGE_HOLD_MS`
(1000) at 12 fps on the placeholders. The typed runs, 4–5 s longer
(39.7–39.8 s against 34.7–35.2), catch a second star at 38.9–39.0 s on their
last two sends (r9 F5's "faster-content spell near the end": this is what
moved them to `ph`). A short 60 fps spell of 0.37 s at 1.3–1.7 s is in
every night run too. Every send during a star is late, 8.6–21.3 ms (median
about 10): on the placeholders the text's paint commits a picture without
the text 5–6 ms after the DOM write and the text one picture later (the
ADR 0190 effect), whatever the star's phase. 4–7 sends a run, which by
themselves sit at the slow tenth's edge (the eighth slowest of 79).

**2. A 12 fps sky picture already under way.** When the sky's commit lands
0 to +5 ms after the DOM write (median +2.7 to +3.4 ms; its paint started
about 2 ms before the text was written), the text misses that paint and
comes 6.0–6.9 ms after the sky's commit: 9.9–12.6 ms, about +4–5 over a
clean send (5.9–6.5). Sky commits 2–20 ms *before* the DOM write cost
nothing (phase histograms, `PH=1 phase.mjs`). Of the sends in the
collision window 46 of 49 were late (`phase.mjs` "behind"); the window is about 5 ms of each 82 ms
picture, so 3–7 sends a run (4–9 %). So yes: these sends are the text
waiting for a sky picture already under way, one composite, never two.

Cloudy (15 fps, page path, no star in these runs) has the same mechanism
and the same window (text 5.6–6.8 ms after the sky's commit) with 1–7
collisions a run: its 9.0 (c p r1) is 7 collisions, its 7.4–7.8 runs 1–4.
A still day (3 fps) collides 0–2 times. Weather off never.

What each cause costs (`cause.mjs`: each cause's late sends set to the
run's clean median, so an upper bound for removing it):

| night run | p90 | no star | no 12 fps collision | neither |
|---|---|---|---|---|
| u p r1 | 10.4 | 9.4 | 9.2 | 7.3 |
| u p r2 | 10.3 | 7.9 | 7.9 | 6.9 |
| c p r1 | 10.0 | 7.1 | 7.8 | 6.8 |
| c p r2 | 10.7 | 7.6 | 8.9 | 7.3 |

Neither cause alone brings the night to the weather off's 6.8–7.4; both
together do. The median is untouched (6.3) by either.

**A method point.** One seeded star is half the night's tail, so the
night's slow tenth depends on the seed and the run's length: a seed whose
star falls outside the sends would read about 7.9–9.4 unprompted with the
same code. Any night comparison should use the same seed and length on
both sides (M41 did), and the chart's "weather on" row at night is a night
*with a star*, which is fair (a star comes every 9–27 s, `sky.ts`
`drawShoot`).

`balanced` is not read here: there every text is already ~12 ms (the DOM
write itself late), and the night's slow tenth is level with the weather
off (13.7–14.8 against 14.6–15.2, M41).

## What an invisible fix could gain

1. **The star waits for a lull in the text** (largest, simple). The
   star's launch time is random already (9–27 s); putting it off while
   text is coming changes nothing a user sees in the star itself, only
   that it comes in a pause rather than mid-scroll. Gain on these runs: the
   "no star" column, night slow tenth 10.0–10.7 → 7.1–9.4 (mean 10.35 →
   8.0). Risk: fewer stars during long busy spells (an owner's call if the
   cap is long); the bench's steady text (a send every 0.3–0.6 s) means
   the star would fall at the cap, so the gain in the bench is the cap's
   doing and must be read as "no star during steady text".
2. **A shorter hold after a star** (`PAGE_HOLD_MS` 1000 → ~200 after a
   star only). Invisible (the way back draws a whole frame first, ADR
   0194), removes 0–1 late sends a run (r2 u 47, r2 c 42): ≤ 0.5 ms on the
   slow tenth. Cheap, small.
3. **Hold a sky picture while a typed command's reply is due** (page
   side): after Enter, a page-path frame that arrives is kept (the newest
   only, never a `show` frame) until the reply's text has been painted,
   at most ~100 ms and once per command. Typed runs only: collision
   column, 10.0 / 10.7 → 7.8 / 8.9; with 1, 6.8 / 7.3. Risk: a visible
   hitch in the drift when commands come fast (each one holds a frame);
   needs a cap per second. No help for text the server sends unprompted.
4. Not proposed: the star on the page path (`wx-pmax:60`): 60 copies of
   two page-sized bitmaps a second and ~3 ms of main thread each (ADR
   0195), the window would cover a third of each 16.7 ms frame; unknown
   and likely worse. Cheaper night pictures (posting only the changed box,
   48 % of the canvas, ADR 0195 lead 2) might shorten the 5 ms window by a
   fifth: −1 collision a run at most, not worth the per-frame bookkeeping.
   A slower night (8 fps) is visible.

## Proposed trial

`wx-shoot:lull[:MS[:CAP]]` (TRIAL98, trial build only; defaults MS 1500,
CAP 20 s):

- `src/weather/index.ts`: on each output flush (the output pane's DOM
  write) post `{ t: 'text' }` to the worker, at most once per 100 ms.
- `src/weather/protocol.ts`: `MainToWorker` gains `{ t: 'text' }`.
- `src/weather/worker/engine.ts`: on `text`, set `env.shared.lastText =
  now` (no wake, no frame).
- `src/weather/worker/sky.ts` `drawShoot`: when `sh.next <= 0` and
  `now - lastText < MS` and the star is less than CAP overdue, set
  `sh.next = 0.25` and do not launch; else launch as now.
- `src/weather/worker/bench95.ts`: parse the flag beside `wx-sky` and
  `wx-seed`.

Series: night u and c, `performance`, seed 1, `wx-shoot:lull` against none,
ABBA, firefox0 (plus default Firefox and Chromium as controls; Chromium's
night is on the placeholders, a star costs it nothing extra). Prediction:
slow tenth 10.0–10.7 → 7.5–9.4, median level, watts level or lower (no 60
fps spell). Check in the counters that `byRate[60]` during the sends falls
to ~0 and that the star still comes in a quiet spell (a `WC_PAUSE` run).
Add `wx-hold:MS` (engine.ts, `PAGE_HOLD_MS` read from the flag) in the
same build if a second cell is wanted; 3 only if the owner wants the
typed case pressed further.
