# Stage 97: smooth balloons under frame_rate 0, Chromium's night, a quiet page

Status: Planned (2026-12-06). Follows stage 96
(`96-night-clouds-and-balloons.md`), whose method, tools, reviews (r6,
r7) and bench apply.

## Goal

1. **The balloons smooth again with `layout.frame_rate` 0.** Stage 96's
   ADR 0196 moved their clocks to a 60 Hz timer there (package 50 → 19 W,
   M37h). On mains the flight is smooth in all three browsers. **On
   battery** the owner sees it noticeably choppy in that Firefox, while
   default Firefox and Chromium feel "in between, quite okay" there
   (stage 96 Feedback). Find whether the timer makes the battery case
   worse than the compositor flight did. Smoothness comes first. Keep as much of the watt saving as a smooth
   flight allows; if none can be kept, that is the owner's trade-off to
   decide, with the figures.
2. **Chromium's night back on the placeholders.** Where the weather's
   canvases are on the GPU (`env.cpu` false), a night should not take
   the page path, just as the cloudy day already doesn't (ADR 0195's
   rule). Expected: Chromium's night back to main's figures (14–15 / 18–19
   ms against 15 / 23–27), Firefox unchanged. The owner decided: build it.
3. **A quiet page under `frame_rate` 0.** Any long-running animation
   burns about 49 W there (M34: one moving 12 px dot). Find what moves in
   the cockpit during play, measure the watts per state, and put what
   costs on a timer or stop it, invisibly.
4. **The balloons in default Firefox and Chromium**, invisible changes
   only: their watts (default Firefox 12–16 W against about 5 without).
   The text's delay with balloons up (28–30 ms) is structural (M32–M34)
   and not a goal. Balloons are rare and PvP players turn them off.

## What is known (stage 96)

- ADR 0196: in 'asap' (detected from the page's animation frames, cut
  3.5 ms since M37) a drift-corrected 1000/60 ms timer pauses **every**
  animation of a flying balloon, **the flight's compositor animation
  included**, and steps their `currentTime`. The flight then moves only
  when the main thread steps it and Firefox paints, no longer on the
  compositor (ADR 0168's point).
  - First suspect: the flight. Keep it running on the compositor and
    step only the rig's parts (swing, passengers, sign).
  - Second suspect: timer jitter against Firefox's back-to-back paints
    (steps of 0, 1 or 2 frames).
  - Not measured: whether a running compositor animation alone keeps
    Firefox painting every tick under `frame_rate` 0. M34's moving dot
    was a Web Animation and burnt 49 W, so it may well.
- The smoothness tools (`notes/research/balloons/pacing/`,
  `tick-steps-96.mjs`) sampled the balloon's box every 2 ms in a
  Playwright window. They did not see what the owner sees. A method
  that does is the first task (a screen recording of the real window,
  frame by frame? the compositor's presented frames?). CLAUDE.md's rules
  hold: mains, unlocked, note `BAT*/status` and `LockedHint`.
- `data-wc-balloon-clock` on `<html>` says 'timer' or 'frames';
  `Balloons.frameRate` can force either (tests).
- Bench branches `bench/96-main`, `bench/96-feat` (+ the asap test's gap
  recorder, e0e37402) and `trial/96` (flags `bal-tick`, `bal-noanim`,
  `bal-noparts`, `dot`, `wx-pmax`, …) stay; dumps in
  `~/.cache/webcockpit-latency/s96/`.

## Leads, in order

1. **Choppy balloons under `frame_rate` 0.**
   - Answered: on mains it is smooth, so the choppiness is a battery
     case. The owner does not remember `frame_rate` 0 on battery before
     stage 96; it may have been choppy then too. So the question is
     whether the timer is **worse** than the compositor flight there,
     not whether battery is smooth.
   - **No runs on battery.** The session runs overnight with nobody to
     pull the plug, and the machine cannot discharge on its own. It is a
     Dell XPS 15 9520: `BAT0` has only charge thresholds (root), no
     `charge_behaviour`/force-discharge. Use the `power-saver` profile
     on mains as the proxy (`powerprofilesctl`; restore `balanced`
     after) and say in every figure that it is a proxy.
   - Reproduce it with a method that sees it (headed, real Firefox).
     Compare `main` before the merge (4d708cdf) with now, on
     `power-saver` and on `balanced`.
   - If the timer is no worse than the compositor flight on the proxy,
     ADR 0196 stays and the lead closes. The owner can recheck by eye
     on battery afterwards.
   - Trials:
     - the flight left on the compositor, only the parts stepped;
     - the timer at the measured paint rate;
     - steps snapped to whole frames.
   - For each: the smoothness and the watts.
   - Show the owner the result before anything is built. If no smooth
     variant keeps the saving, offer the choice: ADR 0196 off (50 W,
     smooth) or kept.
2. **Chromium's night on the placeholders** (`env.cpu` false → night
   not on the page path). Build it with a unit test and an e2e case,
   amend ADR 0195, and run a short final series: Chromium night u and c,
   with Firefox as control.
3. **The quiet page:** what animates during play (CSS animations and
   transitions, rAF loops, timers that paint), watts per state with
   `frame_rate` 0 against a still page. Fixes invisible, or pictures and
   the owner's yes.
4. **Balloons' watts in default Firefox** (invisible only): why a flight
   repaints the whole page (M33, the profiles), and whether a layer,
   containment or one picture per part cuts it.

## Decided by the owner, not to be reopened

- Everything stage 96 lists. Also from 2026-12-06:
  - Chromium's night goes back on the placeholders.
  - Balloons: invisible changes only.
  - The quiet page is in scope.
  - Balloons are not critical: rare, off in PvP.

## Method

As stage 96 ("Method"): trials on a `trial/97` branch from `main`; final
series on two builds that differ only by the change; an independent
method reviewer before anything is called an improvement; a build
agent builds what holds. Never port 5173; nothing pushed. Wait loops
wait on a PID, never on `pkill -f`/`pgrep -f` with a pattern their own
command line contains (stage 96 killed its own shell that way). A
detection that runs in a real browser is checked in the bench's real
window, not only headless (stage 96's M37 lesson).

## Tasks

- [x] The owner's answers on the choppy flight (mains smooth; battery choppy)
- [ ] Choppiness reproduced and measured (lead 1)
- [ ] Candidates for a smooth flight, smoothness and watts; owner shown
- [ ] Chromium's night on the placeholders built, series (lead 2)
- [ ] The quiet page: inventory and watts (lead 3)
- [ ] Balloons' watts in default Firefox (lead 4)
- [ ] Reviewed; built; final series
- [ ] Full e2e, test guide, session log

## Trial log

## Test guide (owner)

## Feedback
