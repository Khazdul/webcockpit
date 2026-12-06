# Stage 97: the last latency stage: smooth balloons, Chromium's night, a quiet page, the report

Status: Planned (2026-12-06). Follows stage 96
(`96-night-clouds-and-balloons.md`), whose method, tools, reviews (r6,
r7) and bench apply.

**The last latency stage** (the owner, 2026-12-06). It runs unattended,
overnight, with plenty of time. It should end with something finished
for the owner to try, not with new questions: it decides by the owner's
intentions and the rules below. Trying several things is welcome. Reach
the goals if possible, not at any price.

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
   Optional: only if time is left after 1–3 and 5.
5. **The report and About, rewritten for the finished cockpit**
   (`92-latency-report.md`, `public/latency.html`,
   `src/chrome/frames/about.tsx`'s Response time).
   - Describe how the cockpit performs now, from a final comparison
     series. Not the history of the stages.
   - **Show where WebCockpit is faster than tt++, and under which
     conditions,** if the figures say so, and say plainly where it is
     not. What is known (M28, stage 95, `performance` profile):
     - Firefox with `frame_rate` 0, weather off or a still sky:
       6.0–6.4 ms median, slow tenth 7, unprompted and typed.
     - tt++ through MMapper: 5.4–7.4 ms, slow tenth 10–11.
     - tt++ direct (stage 94 M11): 5.9 / 7.4.
     - On `balanced` the cockpit is behind: 11–12 ms against 7–9.
   - The final series: `performance` and `balanced`; Firefox with
     `frame_rate` 0, default Firefox, Chromium; weather off, a still day,
     night, cloudy (after this stage's changes); unprompted and typed;
     tt++ direct and through MMapper in every block; ABBA, the method's
     rules.
   - The charts redrawn from it. A method reviewer reads the report's
     claims against the data before it is final.
   - **Nothing published.** The report and About are ready for the owner
     to publish when he decides.
   - **The chart that says it all** (the owner, 2026-12-06): one chart, the
     report's first, showing that WebCockpit can be on par with or faster
     than tt++ and Mudlet through MMapper. About shows it too, or links
     to it.
     - **Rows**, all on the `performance` profile:
       - tt++ through MMapper;
       - Mudlet through MMapper;
       - WebCockpit at its best: Firefox, instant paint, weather off;
       - the same with the weather on;
       - default Firefox, weather on and off;
       - Chromium, weather on and off.
     - **"Weather on"** is the slowest of the common skies (still day,
       night, cloudy), said in a footnote: the claim stays on the safe
       side.
     - **Two markers per row:** text the game sends by itself, and the
       reply to the player's own command. A short legend says the
       difference in plain words.
     - **Each marker:** a bar to the median and a thin line to the slow
       tenth (one reply in ten is that late), with the figures. Sorted
       fastest first; WebCockpit's rows highlighted.
     - **Names:** never "Firefox with the setting". The label is
       **"Firefox, instant paint"**, with a footnote:
       "`layout.frame_rate` = 0 in about:config: Firefox shows a new
       picture as soon as it is ready instead of waiting for the screen's
       next refresh." A better name of one or two words may replace it.
     - **Footnote on power:** every client ran on the `performance` power
       profile; a few words on what it changes (e.g. "on the laptop's
       default `balanced` profile every client is slower; WebCockpit at
       its best 11–12 ms, tt++ 7–9"). The full balanced figures go
       further down the report.
     - A one-line footnote on the method (this laptop, Wayland, the
       moment the picture reaches the compositor, 2 × 80 replies, mains).
   - **More power than `performance`** (the owner's idea): the CPU
     governor `performance` needs root both to set and to restore, so
     the session cannot do it. Skip it unless the governor is already
     `performance` at the session's start (the owner set it). In that
     case run one side block, report it in the report's power section,
     and leave the governor as found.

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
4. **The final comparison series and the report** (goal 5), after
   1–3 are merged.
5. **Optional: balloons' watts in default Firefox** (invisible only): why a flight
   repaints the whole page (M33, the profiles), and whether a layer,
   containment or one picture per part cuts it.

## Decision rules (the owner, 2026-12-06)

The session decides by these and asks nothing during the run.

- **Faster text comes first.** The owner gives up a lot for it, but the
  machine must not be unreasonably loaded. Read as:
  - a change that makes the text faster may cost watts, as long as no
    playing state (balloons not flying) goes over about +3 W package
    against main or over about one core of client CPU;
  - no change makes any browser's median worse by 1 ms or more, nor
    Chromium's slow tenth worse by more than 2 ms;
  - a change that only saves watts must not cost the text anything
    measurable.
- **Built only when:** invisible, measured in a final series on two
  builds that differ only by the change, and passed by an independent
  method reviewer.
- **Visible ideas are not built.** They go in the closing report with
  before/after pictures, marked optional.
- **Balloons under `frame_rate` 0:** smoothness first. If the timer
  (ADR 0196) is choppier than the compositor flight on the battery proxy
  and no smooth variant keeps the saving, turn the timer off (about 50 W
  while balloons fly; balloons are rare).
- **When unsure:** don't build; explain why in the report.
- **No release.** Everything merged on `main` and testable on the
  owner's 5173; the version bump and release are a short session after
  the owner has tried it (stage 92's hold ends with his word on the
  report).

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
- [ ] Balloons' watts in default Firefox (lead 4, optional)
- [ ] Final comparison series against tt++ (direct, through MMapper)
- [ ] Report and About rewritten for the finished cockpit; reviewed
- [ ] Reviewed; built; final series
- [ ] Full e2e, test guide, session log

## Trial log

### Session plan, 2026-12-06 22:15 (unattended night)

Machine at start: mains (`Charging`), profile `balanced`, governor
`powersave` (not `performance`: the governor side block is skipped, as
the goal says), `LockedHint=no`, no Firefox running, the owner's 5173
untouched. Order: lead 1 (method that sees the flight, 4d708cdf against
main on `power-saver` and `balanced`, then the three trials), lead 2
(build + short series), lead 3 (inventory, watts, invisible fixes),
method review (r8), build and merge what holds, the final comparison
series (`performance` and `balanced`, tt++ and Mudlet through MMapper),
report and About rewritten with the main chart first, reviewed; lead 4
only if time is left; full e2e, test guide, session log. Agents run one
at a time: measurements need the machine at rest.

## Test guide (owner)

## Feedback
