# 0204 — The wordmark sheen on the quiet page's steps

- Status: Proposed (2026-12-08), stage 101 (the owner's addition: what
  still moves or paints on the start page with its sky frozen). Measured
  by M62 (two builds that differ only by this change:
  `s101/dist-st101` = `main` 6af553fc, `s101/dist-ss101` =
  `feat/101-start-still`; `notes/research/latency/run-m62.sh`,
  `reduce-m62.mjs`, `start-still-101.mjs`). Not reviewed yet.
- Extends: ADR 0126's addendum (the sheen: one pass now and then, nothing
  in between), ADR 0198 (the quiet page steps in every browser), ADR 0200
  (`quietStep`), ADR 0203 (the endless animations stepped).
- Related: `src/start/wordmark.tsx` (the pass handed over),
  `src/start/wordmark-svg.ts` (`sweepSheen`: a pass paused between steps
  is not started again), `src/core/quiet-page.ts` (header),
  `tests/unit/wordmark.test.tsx`, `tests/e2e/chrome.spec.ts`.

## Context

M61 (ADR 0203's series) found the start page with its sky frozen
(`?skyFreeze`: no canvas call, no animation frame of the page's, no
timer) still drawing 20–50 W in Playwright's Firefox under
`layout.frame_rate` 0, and one unnamed Web Animation on a class-less
`DIV` in some runs (`other @DIV`).

A probe on `main`'s production build (headed, workspace 9; each second:
RAPL package W, the browser's CPU, `MozAfterPaint` events with
`dom.send_after_paint_to_content`, and every animation not finished with
its target's parents) found the one thing: **the wordmark sheen**
(`sweepSheen`, a `translateX` over 5000 ms on the class-less
`[data-wcw="sheen-band"]` inside `.wc-wordmark`; its first pass 4 s
after the page shows, then one after each random 20–45 s). For its 5 s
Firefox under `frame_rate` 0 paints 1 300–28 000 times a second at
47–62 W and 230–300 % CPU; before and after it the page paints nothing
and draws 2–4 W. The same in **system Firefox 161** (Marionette, a fresh
profile) and in Playwright's Firefox 155. Nothing else on the still page
runs: no CSS animation or transition, no SMIL, no video, no caret.

M61's "it stops after a restyle of the sky and stays stopped" is not
reproduced: without any restyle the page goes quiet as each pass ends.
The passes' random timing (a 40 s window holds none, one or two) fits
M61's spread (3.1–8.3 W with the nudge); its 20–50 W "until a restyle"
was not reconciled with a measurement here.

## Decision

1. Each sheen pass is handed to the quiet page's 20 Hz steps as it is
   made (`quietStep(anim)` in the Wordmark's `pass`), in every browser
   (ADR 0198; the start page shows no game text, so ADR 0200's Gecko
   exception for text does not apply). The pass is paused in the same
   task, moved on every 50 ms, finished at its end (its `finished`
   plans the next pass as before), finished at once on a hidden page,
   and dropped when cancelled (`stopSheen`).
2. `sweepSheen` returns a pass that stands paused between steps as one
   still running (it used to test `running` only, and would have started
   a second pass over a stepped one).
3. Unchanged: the pass's keyframes, duration, easing, the 4 s first
   delay, the 20–45 s gaps, reduced motion (no pass), the first paint's
   wordmark (nothing animates its band).

## Consequences

- **Look:** the band crosses the word in about 100 steps instead of the
  screen's 300 (60 Hz) or Firefox's thousands; steps of 20 Hz are within
  the approved look (stage 99). The band is soft and slow (560 % of its
  width in 5 s), so a step moves it a few per cent of its own width.
- **Watts (M62, 2026-12-08 23:06–23:22, mains, `balanced`, unlocked,
  Hyprland idle 0.0–0.2 %; 40 s after 5 s settle, ABBA by build; package
  W mean (min–max), `s101/m62-reduced.txt`):**
  - system Firefox 161, `frame_rate` 0, start page with the sky frozen:
    5.64 (5.62–5.66) → **2.84 (2.83–2.85) W**, −2.80 W, DIFFERENT; CPU
    20 → 7 %. The window caught only the last ~3 s of the first pass on
    `main` (paints 1 341–1 425 a second at its start) and no second one;
    the fix's runs read 20 paints a second during the pass, then 0.
  - the same, the sky as it is: 53.27 → 53.45 W (same): the sky, not the
    sheen (below).
  - default system Firefox 161: frozen 3.08 → 3.33 W, sky 15.84 →
    16.39 W; Chromium 158: frozen 2.28 → 2.33 W, sky 8.10 → 7.29 W (one
    run a side: check).
  - One pass, seen second by second (probe, system Firefox 161 and
    Playwright's Firefox 155, `frame_rate` 0): 47–62 W during its 5 s on
    `main`, 3.6–5.7 W stepped. Over a long stay on the start page (a pass
    every 25–50 s) that is about 5–10 W of the mean on `main`.
- The prediction (`s101/notes-m62.txt`) put `main`'s frozen page at
  8–25 W and the gain at −4 W or more: missed, because the 5 s settle
  hides most of the first pass and a 40 s window seldom holds a second.
  The fix's floor (2–4 W) and every other cell were as predicted.
- **Not fixed here, found on the way:** the start sky as it is (not
  frozen) is not on ADR 0199's timer under `frame_rate` 0 in either
  Firefox: its frames come 5–10 ms apart (100–210 a second, never 16
  within 8 ms), `data-sky-clock` stays `raf`, and the page draws
  47–60 W (M62: 53.1–53.7 W, 200 % CPU, 111–122 frames a second), not
  ADR 0199's 13–19 W. Default Firefox draws 16 W with the same sky. A
  matter for its own stage: each frame that repaints a layer seems to
  wait for its paint, so the loop never spins fast enough to be seen.
