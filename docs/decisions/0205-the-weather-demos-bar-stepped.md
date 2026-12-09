# 0205 — The weather demo's progress bar on the quiet page's steps

- Status: Accepted (2026-12-09; review r36, PASS with notes: F2, F4–F8,
  F10–F12 taken in), stage 101 (the owner's addition of
  2026-12-09: "`#weather demo` made the computer a little warm"). Measured
  by M64 (two builds that differ only by this change:
  `s101/dist-dm101` = `feat/101-demos` c7eecf41, `main` e2eb598c + the
  bench; `s101/dist-df101` = the same + this change;
  `notes/research/latency/run-m64.sh`, `reduce-m64.mjs`,
  `demos-101.mjs`). Review r36
  (`notes/research/latency/review/r36-demos-m64.md`).
- Extends: ADR 0198 (the quiet page steps in every browser), ADR 0200
  (`quietStep`), ADR 0203 (the endless animations stepped), ADR 0204
  (a caller's own Web Animation handed over).
- Related: `src/weather/demo.ts` (`Caption.runBar`), `src/weather/demo.css`,
  `tests/unit/weather-demo-bar.test.ts`, `notes/research/latency/demos-101.md`
  (the inventory of the demos and the figures).

## Context

The inventory (`demos-101.md`) found that every `#weather demo` scene
drives the same engine with the game's own inputs (pins, events; `setSpeed`
3× only in the whole demo's turns, a tempo, not a rate): the weather is
drawn with stages 93–101's paths and rates, and the demo's balloons are the
Balloons module with ADR 0196's clocks. One thing the demo adds breaks the
rules: the caption's progress bar was a CSS `transform` transition per
step, each the step's whole length, back to back, so one ran **for the
demo's whole length** (39–181 s) on the browser's clock. Under
`layout.frame_rate` 0 a running animation makes Firefox paint as fast as it
can.

Measured on `main`'s build (`s101/demos/pre-A-r*.txt`, `s101/demos-pre-reduced.txt`;
one run each; the same scene with the caption `display: none`, "nocap", is
the same weather, pins and events without what the caption adds):

| browser | scene | demo W | nocap W | same weather by GMCP, no demo |
|---|---|---|---|---|
| Firefox 161 `frame_rate` 0 | rain (39 s) | 57.2 | 9.0 | rain 9.2, heavy 7.6 |
| | snow (58 s) | 52.9 | 14.5 | snow by day 11.6 |
| | birds (43 s) | 57.1 | 11.6 | clear day 4.7 |
| | sunrise (80 s) | 54.2 | 10.1 | clear night 5.5, clear day 4.7 |
| | sunset (86 s) | 53.6 | 10.3 | |
| | the whole demo (181 s) | 53.8 | 12.5 | |
| Firefox 161 default | rain / sunrise / whole | 10.0 / 12.4 / 13.3 | 8.8 / 11.3 / 11.8 | heavy 7.6, night 7.0, day 5.4 |
| Chromium 158 | rain / sunrise / whole | 7.2 / 6.9 / 7.6 | 5.4 / 6.1 / 6.6 | heavy 5.5, night 4.3, day 3.8 |

Under `frame_rate` 0 the caption adds 38–48 W and about two cores
(CPU 240–260 % against 37–53 %) in every scene: the bar's transition,
seen running in every window's first second. In default Firefox it adds
1.0–1.4 W, in Chromium 0.8–1.7 W. Without it each scene costs about what
its weather costs by GMCP (the scenes change weather and run their
transitions at 30 Hz, so a little more).

## Decision

1. **The bar is a Web Animation handed to the quiet page** (`quietStep`,
   ADR 0204's pattern): each step runs `scaleX(from) → scaleX(to)` over the
   step's length, linear, paused in the same task and moved on the quiet
   page's 50 ms grid, finished at its end. The style holds `scaleX(to)`, so
   the bar stays at the step's end once the run is over; the next step's
   run starts where it ended (no jump). The rAF that started the
   transition goes.
2. A run still stepped when the box goes (the demo stopped mid-step) is
   cancelled with the box (after its 0.4 s fade), so the quiet page drops
   it and its timer stops.
3. **Unchanged:** the fades (the box's 0.4 s in and out; at each of the
   whole demo's 22 step changes the body fades out 0.22 s and back in
   0.22 s: one-shots, about 10 s of fades in the 180 s window, 1.7 s in
   rain's 38 s, 2.2 s in sunrise's 79 s; left on the browser's clock as
   every short one-shot is), the caption's 1 s clock line, the scripts,
   the weather's rates and paths, the balloons. Without Web Animations the
   bar is set to the step's end. Hidden mid-step, the bar shows the step's
   end until the next step (the quiet page's rule: finite runs are
   finished on a hidden page, as the group fills are); the transition kept
   time while hidden.

## Consequences

- **M64 (2026-12-09 11:31–12:13, mains, `balanced`, unlocked, Hyprland
  idle 0.0–0.2 % before and after every block; ABBA by build, blocks A-r1
  B-r1 B-r2 A-r2; one fresh browser a run, each scene over its own
  length; `s101/m64-reduced.txt`, the prediction `s101/notes-m64.txt`):**

  | browser | scene | A main | B the fix | B − A |
  |---|---|---|---|---|
  | Firefox 161 `frame_rate` 0 (2 a side) | rain | 54.70 (53.25–56.14) | 13.46 (12.28–14.64) | −41.2 W |
  | | sunrise | 54.03 (51.95–56.11) | 15.18 (15.03–15.33) | −38.9 W |
  | | the whole demo | 52.51 (52.19–52.83) | 18.56 (18.18–18.94) | −34.0 W |
  | Firefox 161 default (1 a side) | rain / whole | 9.57 / 12.79 | 9.71 / 13.52 | +0.1 / +0.7 W |
  | Chromium 158 (1 a side) | rain / whole | 6.91 / 7.31 | 6.03 / 7.06 | −0.9 / −0.3 W |

  CPU under `frame_rate` 0: 243–261 % → 62.7–84.9 %. The verify: A's bar
  `running` in every first second; B's a Web Animation `paused` (stepped),
  the quiet page's steps counting (about 20 a second of the scene: 1 598
  in the first run of the first B block, sys0 sunrise), about 20 paints a
  second while the demo runs.
  - Foreign load (r36 F10): the owner's Chromium ran through every block
    (the guard saw nothing over 20 % before any run). A-r1 began 13 s after
    the B build (load average 7.60 at the block's start). Under ABBA steady
    foreign load cancels for `frame_rate` 0; the AB-only cells (default
    Firefox, Chromium, n = 1) carry "no harm seen" and no more, and the
    window's foreign CPU was not recorded.
- **What stays above the weather under `frame_rate` 0:** B is 4.5–6.0 W
  over nocap (pre's single runs, another series: rain 13.46 against 8.97,
  sunrise 15.18 against 10.14, the whole demo 18.56 against 12.54); the
  20 Hz steps and the fades' one-shot spins (estimated 1–2.3 W) are not
  separated. Nocap removes the whole box (the fades, the clock line and the
  box's paint too), and it was measured at another hour, not ABBA. A
  hypothesis, not a finding: part of it is the 20 Hz steps' paints, of the
  same order as the account mark's stepped cost (M61, about 6 W), which
  the account-mark session is looking into. To separate them: a
  `nofade:<scene>` state (`.wc-wdemo, .wc-wdemo-body { transition: none
  !important }`) beside B's demo and nocap in one ABBA block.
- **Default Firefox and Chromium:** no gain beyond one run's noise. One
  run a side: read them as "no harm seen".
- **The prediction** (`s101/notes-m64.txt`, written 10:00:51, before the
  first run, the fix commit and the B build), cell by cell: `frame_rate` 0
  rain 8–20 W hit (13.46), the whole demo 15–30 W hit (18.56), CPU down by
  more than a core hit, the verify hit; three misses, none changing the
  conclusion: `frame_rate` 0 sunrise "under 15 W" missed narrowly (15.03
  and 15.33); default Firefox "0–3 W below A" missed (+0.14, +0.73);
  Chromium "within ±0.5 W" missed for rain (−0.88), hit for the whole demo
  (−0.25).
- **Text during a demo:** not measured. The bar runs for the whole demo, so
  it is stepped in every browser as ADR 0203's endless loops are (ADR 0198
  M51); ADR 0200's Gecko exception is for 200 ms one-shots.

- **Look:** the bar is 2 px high and about 500 px wide; it moves about
  2.8 px a second in the whole demo (at most about 17 px/s in a 30 s step
  of the one-turn demos); 20 Hz steps move it under a pixel each.
  Invisible as steps.
- What the demos still cost is the weather's: rain and transitions at 30,
  snow, birds, stars and strikes at 60, the balloons' 60 Hz timer under
  `frame_rate` 0. The whole demo plays the costliest weathers back to
  back; that is by design.
