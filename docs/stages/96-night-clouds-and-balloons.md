# Stage 96: night, clouds and the balloons

Status: Planned (2026-12-06). Follows stage 95
(`95-weather-without-the-delay.md`), whose method, tools, review (r6)
and bench apply.

## Goal

Two things the default page still costs the text after stage 95:

1. **A drifting sky** (night 12 fps, cloudy day 15 fps: 90 % of a clear
   night, nearly all of a cloudy day, M29e) stays on the worker's
   placeholder canvases (ADR 0194's content rule): default Firefox
   19–22 ms, Firefox with `layout.frame_rate` 0 about 20 against 12 with
   the weather off. The owner's direction: the path that gives the best
   figures (Firefox with `frame_rate` 0) matters most, as long as
   Chromium stays acceptable. Take the page path there too, and cut its
   cost in watts.
2. **Flying balloons** (ADR 0159, 0168): with 2–3 up, default Firefox
   shows text at 28–30 ms (12 without), Chromium 15–19 with a slow tenth
   of 28–36 (r6: 27–29.5 by S3); Firefox burns a core and a half
   (12.7–16.6 W); the balloons hold the output's DOM write itself by
   7–9 ms in both browsers (r6). Take that away without making the
   flight less smooth.

## What is known (stage 95)

- **The page path on a drifting sky** (M29g/h, trial `wx-page:auto:2d`
  with the loop-rate rule): `frame_rate` 0 night 20 → 11; default
  Firefox only 1–3 ms (every reply falls in the ~200 ms vsync window
  the sky's own page paints open, r6 F2); Chromium +2–3 ms median, slow
  tenth +10; Firefox +2 to +2.7 W (12–15 whole-window bitmap transfers a
  second: M22 found the transfer and the show cost ~8 + 9 W at 60 a
  second in Firefox; r6 F4: the transfer's own cost is not shown,
  the frequency rose).
- **What could cut the watts:** only the changed area posted (trial
  `wx-page:dirty`; the sun's pulse spoils it on a day sky, but at night
  there is no sun), a smaller picture for a slow drift (`wx-page:scale`:
  visible, pictures for the owner first), a lower drift rate (visible),
  the night's still layers (stars) apart from its moving ones.
- **Chromium** on the page path at 12–15 fps: the slow tenth is the
  concern; "acceptable" is the owner's word: show him the figures.
- **The balloons:** the flight is on the compositor (ADR 0168) but a
  main-thread loop and its raster run per frame; the cure of stage 95
  neither helps nor hurts (M27). A single balloon was not measured
  (M27 flew one every 10 s). The pacing tools:
  `notes/research/balloons/pacing/` (`measure.mjs` with `TRIAL`;
  `compositor.mjs` unverified since stage 79).

## Leads, in order

1. **Night and cloudy on the page path, measured as built:** a trial
   flag that lets ADR 0194's rule take drifting content (12–15 fps) too;
   night (`CLOCK=night`) and cloudy (`WEATHER=clouds`) seeded, three
   browsers, unprompted and typed; watts. The baseline for what follows.
2. **Its watts:** dirty rectangles at night; the stars apart; whatever
   M22-style splitting shows costs the most at 12–15 a second. A visible
   candidate (scale, rate) only with before/after pictures and the
   owner's yes.
3. **Chromium's slow tenth** on the page path: why (S2/S3 per reply),
   and whether something cheap removes it.
4. **The balloons, where the time goes:** one balloon and three, a
   Firefox profile of a flight, the main thread's work per frame, why
   the DOM write is held 7–9 ms (a long task? a style/layout flush per
   frame?).
5. **The balloons' candidates:** whatever 4 points at, measured for the
   text and for the flight's smoothness (headed, on mains, unlocked:
   note `BAT*/status` and `LockedHint`).
6. **Small, open from stage 95:** the series' INVALID rule caught one
   run in M29; a Firefox profile was never taken of the page path.

## Decided by the owner, not to be reopened

- From stage 94/95: no echo held back, no keep-awake worker, no own
  compositor layers in Chromium; the weather on by default; nothing
  pushed, released or published.
- Chromium about 1 ms later on a still sky is accepted; one path for
  every browser (2026-12-06).
- The weather may change a little where needed: before/after pictures
  and the owner's yes before anything visible is built.

## Method

As stage 95 ("Method"; the bench's seeded sky, rule W / S3 after a
strip check, `nocommit.mjs`'s INVALID rule and the load line, two runs
a state ABBA, tt++ through MMapper in every series, the machine at
rest, profile and brightness restored). Trials on `trial/96` from
`trial/95`; the final series on two builds that differ only by the
change (`bench/95-*`'s way). An independent method reviewer (r7)
before anything is called an improvement; a build agent builds what
holds, with tests and an ADR. Wait loops wait on a PID, never on
`pgrep -f` with a pattern their own command line contains (stage 95
lost 80 minutes to that).

## Tasks

- [ ] Night and cloudy on the page path, measured (lead 1)
- [ ] Its watts cut (lead 2); pictures for the owner if visible
- [ ] Chromium's slow tenth looked at (lead 3)
- [ ] The balloons' cost found (lead 4)
- [ ] The balloons' candidates measured, smoothness checked (lead 5)
- [ ] Reviewed (r7); built (ADR, tests); final series; report data
- [ ] Full e2e, test guide, session log

## Trial log

## Test guide (owner)

## Feedback
