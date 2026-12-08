# 0204 — The wordmark sheen on the quiet page's steps

- Status: Accepted (2026-12-08; review r32, merged be3a838a), stage 101 (the owner's addition: what
  still moves or paints on the start page with its sky frozen). Measured
  by M62 (two builds that differ only by this change:
  `s101/dist-st101` = `main` 6af553fc, `s101/dist-ss101` =
  `feat/101-start-still`; `notes/research/latency/run-m62.sh`,
  `reduce-m62.mjs`, `start-still-101.mjs`). Review r32
  (`notes/research/latency/review/r32-sheen-m62.md`): PASS with notes
  (F4, F5, F8, F9, F10, F12, F13 taken in).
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
   made (`quietStep(anim)` in the Wordmark's `pass`), in every browser.
   That rests on ADR 0198's rule (stepping in every browser), not on a
   gain measured here: outside `frame_rate` 0 M62 has one run a side and
   shows no gain and no harm. The start page shows no game text, so ADR
   0200's Gecko exception for text does not apply. The pass is paused in the same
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
  the approved look (stage 99). The band (30 % of the layer wide, at most
  0.06 alpha, a soft gradient) travels 560 % of its own width in 5 s: an
  average step is about 5.6 % of its width, about 9 % at the ease's
  steepest, about 20 px on a mark some 700 px wide. Visible as steps if
  one looks for them; faint.
- **Watts (M62, 2026-12-08 23:06–23:22, mains, `balanced`, unlocked,
  Hyprland idle 0.0–0.2 %; 40 s after 5 s settle, ABBA by build; package
  W mean (min–max), `s101/m62-reduced.txt`):**
  - system Firefox 161, `frame_rate` 0, start page with the sky frozen:
    5.64 (5.62–5.66) → **2.84 (2.83–2.85) W**, −2.80 W, DIFFERENT; CPU
    20 → 7 %. What this measures: the 40 s window starts at ≈ 6.4 s
    (the first pass begins at ≈ 4.2 s; 5 s settle plus the 1 s verify)
    and so holds ≈ 2.9 s of the first pass on every run, deterministic,
    not random, and no second pass (the next comes 25–50 s after the
    first ends). `main` read 1 341–1 425 paints a second at the window's
    start; the fix 20 a second during the pass, then 0.
  - the same, the sky as it is: 53.27 → 53.45 W (same): the sky, not the
    sheen.
  - default system Firefox 161: frozen 3.08 → 3.33 W, sky 15.84 →
    16.39 W; Chromium 158: frozen 2.28 → 2.33 W, sky 8.10 → 7.29 W (one
    run a side: check).
  - One pass, seen second by second (the probe before M62, system
    Firefox 161 and Playwright's Firefox 155, `frame_rate` 0;
    `s101/m62-probe/`, transcribed from the session's output, the harness
    printed it only): 1 300–28 000 paints a second and 47–62 W during its
    5 s on `main`, 3.6–5.7 W and 20 paints a second stepped.
  - The saving over a long stay on the start page (a pass every
    25–50 s): **about 4–12 W of the mean, estimated** from the probe's
    per-pass figures, **not measured**.
- **Method note:** before the harness waited for a system Firefox's
  restarted processes, some early probe runs left one open (found and
  killed at 22:55, before M62). M62's record cannot rule out a stray idle
  probe Firefox during its blocks; the indirect evidence says no effect
  (no leftover was found after M62, the A and B runs agree within
  0.04–0.6 W, Hyprland idle 0.0–0.2 %). `run-m62.sh` now logs
  `pgrep -a 'firefox|chromium'` at each block's start.
- The prediction (`s101/notes-m62.txt`) put `main`'s frozen page at
  8–25 W and the gain at −4 W or more: missed, because the 5 s settle
  and the verify put the window's start at ≈ 6.4 s (≈ 2.9 s of the first
  pass left) and the next pass comes after the window ends.
  The fix's floor (2–4 W) and every other cell were as predicted.
- **Not here:** the start sky as it is (not frozen) under `frame_rate` 0
  (about 53 W, ADR 0199's timer not engaging) is a separate fix.
