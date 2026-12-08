# Stage 97: the last latency stage: smooth balloons, Chromium's night, a quiet page, the report

Status: Done (2026-12-08, closed by stage 99's owner decisions and
feedback; owner testing from 2026-12-07). Follows stage 96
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
- [x] Choppiness reproduced and measured (lead 1, M38: open on the proxy; closed by the rules)
- [x] Candidates for a smooth flight, smoothness and watts; owner shown (not measured: the proxy cannot read them; closing report). Closed in stage 99: options measured in M49, the owner keeps the 60 Hz timer (stage 99 feedback, 2026-12-08)
- [x] Chromium's night on the placeholders built, series (lead 2; built on `feat/97-chromium-night`, series M39 holds; review and merge open). Done: merged as ADR 0195's addendum (stage 97, 15558ddf)
- [x] The quiet page: inventory and watts (lead 3; M40 measured: pulse and group fills ~45 W, timer-stepped prototypes on `trial/97q`; eye check, review, build open). Done: built in stage 98 (ADR 0197); the steps' look settled in stage 99 ("Decided by the owner")
- [x] Balloons' watts in default Firefox (lead 4, optional: not reached). Done in stage 98 M47 (nothing holds)
- [x] Final comparison series against tt++ (direct, through MMapper) and Mudlet (M41)
- [x] Report and About rewritten for the finished cockpit; reviewed (r9; merged 82087082)
- [x] Reviewed; built; final series (r8, r9; M39, M41)
- [x] Full e2e, test guide, session log: 2411 passed, 3 failed under load, all pass alone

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

### M38, 2026-12-06/07: the flight on the glass (lead 1)

**Stopped early: the recorder degraded the compositor.** Lead 1 is not
closed; nothing is built; ADR 0196 stays as it is for now.

**Method** (`trial/97` 2cb9f9ee, `notes/research/balloons/pacing/glass/`).
The bench (`series-93-lib.sh`, `commit-bench.mjs`) runs the system Firefox
headed on a production build, with balloons up (`bal:10`; `bal-seed:1` on
`trial/97`). The run's CSS puts a 10 px magenta square on `.wc-balloon` (the
flight) and a cyan one on `.rig-envb` (a swinging part). Beside the bench,
`glass-cap` (wlr-screencopy, `copy_with_damage`) copies a small region around
each balloon on every frame Hyprland renders. It finds the markers in device
pixels and stamps each frame with the compositor's time.
`glass-metrics.mjs` puts the frames on the 60 Hz grid and fits the motion
locally. Where the balloon moves at least 1.5 px a refresh, it counts:
- **bad**: refreshes where the balloon stood still or moved about twice;
- **cv**: how much the step size varies;
- **new/s**: new places a second;
- **lag**: how far the picture is from the fit, in ms.

`glass-check.mjs` checks the recorder against Firefox's own frame callbacks
in the bench's Wayland log. Each run has 80 sends, the watts of which are
the run's cost line (no recorder then), then 40–70 s idle with the recorder.

Builds:
- `dist-m97`: `bench/96-main`, whose `src` is 4d708cdf's: the compositor
  flight.
- `dist-t97`: `trial/97` = main + BENCH95/96 + TRIAL97 flags (`bal-clock`,
  `bal-parts`, `bal-step`, `bal-snap`, `bal-seed`).

Dumps: `~/.cache/webcockpit-latency/s97/`.

**Validation** (m38-val, 22:27, balanced, `frame_rate` 0, one run each,
prediction: a 25 ms timer clearly worst): the compositor flight
(`bal-clock:frames`) is 0.6 % bad (cv 0.18, lag p90 3.1 ms, 56 W). The
60 Hz timer is 18.3 % bad (cv 0.45, lag p90 9.9 ms, 19 W). The provoked
25 ms timer is **43.8 %** bad (cv 0.72, 15 W). The method sees the
provoked fault.

**Prediction** (written before m38b/m38c): on `balanced`, the timer is
12–20 % bad against the compositor's under 3 %. On `power-saver`
everything is choppier, and the timer worse than the compositor by more
than 10 points. Watts: `power-saver` m 10–17 W, timer 9 W; `balanced`
m 55, timer 19–29.

**Runs.**
- m38 (22:31–23:10, ABBA): watts and the clock test only. The recorder
  had a bug: after a lost track it never searched again.
- m38b (23:22–00:09, ABBA). Its r1 blocks are the cleanest data
  (below).
- m38c (00:46–01:25): every row degraded (next point).
- Mains (`Full`) and `LockedHint=no` throughout; profiles switched with
  20 s settle. Daily timers (fstrim 00:21, snapper, logrotate) overlapped
  m38b-m-r2 and a check run.

**What went wrong.** Hyprland 0.57 keeps one screencopy "managed session"
per (client, capture box) and never drops it. In
`ScreenshareManager::getManagedSession`, a session goes only when the
monitor disconnects. A region that follows a balloon is a new box almost
every frame, so tens of thousands of sessions piled up. Every render of the
compositor got slower with them:
- at 01:40, a static desktop forced to render (`probe-render`) managed 40
  renders/s at 81 % of a core, and the package drew 14 W;
- default Firefox with no balloon drew **12.4 W against M35's 5.6 W**;
- the compositor flight on `balanced` went from 0.4 % bad (23:22) to
  65–81 % (00:46).

Only a Hyprland restart (log out and in) or the monitor's disconnect
clears it. Figures after about 23:45 are not valid. Until Hyprland is
restarted, every watt and latency figure on this machine is suspect,
leads 2–3 and the final series included.

**Results, cleanest period** (m38-val and m38b r1, 22:27–23:46; one run
each; `frame_rate` 0 unless said; bad %, cv, new places/s, lag p90; package
W of the sends, no recorder):

| | `balanced` | W | `power-saver` (proxy) | W |
|---|---|---|---|---|
| m97 compositor (4d708cdf) | **0.4 %**, 0.17, 60/s, 3.0 ms | 55.5–56.2 | 94.5 %, 26/s, 21.8 ms | 13.8–17.5 |
| t97 compositor (`bal-clock:frames`) | 0.6 / 7.6 %, 60/s, 3.1 / 6.3 ms | 55.1–57.7 | 95.1 %, 26/s, 22.5 ms | 11.8–17.0 |
| t97 timer (ADR 0196, forced) | **18.3 / 11.9 %**, 0.45 / 0.37, 54–56/s, 9.9 / 6.7 ms | 19.2–23.6 | 94.3 %, 21/s, 29.8 ms | 8.9 |
| default Firefox (reference) | m 24.9 %, t 5.4 % | 14.6–19.5 | 88.5 / 97.0 % | 8.6–9.2 |

- **`balanced`:** the timer is measurably choppier than the compositor
  flight: 12–18 % of moving refreshes stand still or jump, against
  0.4–0.6 % (one t97 run 7.6 %). By eye the owner found mains smooth, so
  a share this size is below what he notices there.
- **`power-saver`:** the recorder is not valid there. Under the CPU cap
  it missed about half the frames: it saw 21–24 refreshes/s where default
  Firefox's callbacks were answered 33–41/s. Every build reads 88–97 %
  bad; the readings cannot tell them apart. What the bench does show:
  Firefox cannot keep up on `power-saver`. Default Firefox gets 33–41
  frames/s. `frame_rate` 0 paints 43/s on the timer and 100–220/s on the
  compositor flight. Every build is "in between", as the owner saw on
  battery.
- **Watts on `power-saver`:** the compositor flight costs only
  **11–17.5 W** there (the package is capped; r8 F4: the two blocks differ by 3–5 W), against the timer's 9 W. On
  `balanced` it is 55–56 W against 19–24 W.
- **New, about ADR 0196's test:** on `power-saver` main's clock test
  (`detectAsap`) said **'frames' in 3 of 3 runs** of the valid period (m38, m38b; a fourth, at 23:50, is after the cut: r8). The page's
  frames come slowly under the cap, so no 4 intervals under 3.5 ms arrive.
  So on the battery proxy, main already flies on the compositor. If the
  owner's battery behaves like `power-saver`, his choppy balloons there
  are not the timer's doing. On `balanced` the test said 'timer' in 4 of 5
  (`frames` once, m38 t r1: 56.9 W).
- **Trials (a)/(b)/(c)** are on `trial/97` as flags (`bal-parts`,
  `bal-step:MS`, `bal-snap`) but were **not measured**: the compositor was
  already degraded.

**Verdict.** Lead 1 stays open. The rule's question, whether the timer is
choppier than the compositor flight on the proxy, could not be answered.
On the proxy main does not even use the timer (the test says 'frames').
On `balanced` the timer is choppier by the measure (12–18 % against under
1 %) but not by the owner's eye. When unsure, don't build: no change.

**To go on:**
- Restart Hyprland first.
- Remake the recorder so its capture boxes are bounded: snap the regions
  to a coarse grid and keep one recorder process per block.
- Then rerun m38b's design (ABBA, two rounds) and the three trials.
- Make sure the recorder keeps up on `power-saver`: `glass-check.mjs`
  must show the recorder's refreshes at least equal to the frames
  answered.

**The compositor cleared, 01:35–01:40 (main session).** Hyprland idle at
14 % of a core on a still desktop (normally about 1 %); DPMS off/on did
not help. A headless output was added (`hyprctl output create headless`),
eDP-1 disabled and enabled again with its own rule from
`hyprmoncfg-monitors.lua` (`hyprctl eval 'hl.monitor({...})'`), the
headless output removed: Hyprland back to 1.6 % of a core, workspaces 1
and 10 on eDP-1 as before. Every figure from here on is on the cleared
compositor; nothing measured after about 23:45 is used.

**Lead 1 closed (main session, by the rules).** Not rerun: on the proxy
every flight reads choppy (default Firefox too, 33–41 pictures a second),
so a cleaner recorder would not answer the rule's question; and on the
proxy main is not on the timer at all ('frames' in 3 of 3 valid runs),
so **if `power-saver` stands for the battery** the timer is not what the
owner sees there (r8 F3: not checked; on `balanced` the test picks the
timer in 4 of 5 runs). Read as "not decided, ADR 0196 kept", by the rule
"when unsure, don't build". The owner can settle it in ten seconds: on
battery, a balloon flying in the `frame_rate` 0 Firefox, read
`<html data-wc-balloon-clock>` in the inspector ('frames' = the
compositor flight, as before stage 96). ADR 0196 stays; the
three trials stay unmeasured on `trial/97`. Two things go to the owner
in the closing report: (1) on `balanced` the timer is measurably less
even than the compositor flight (12–18 % against under 1 % bad
pictures), below his eye on mains; his choice whether to keep the
saving (about 20 W against 55 W while balloons fly, `frame_rate` 0
only); (2) the asap test missed in 1 of 5 `balanced` runs (and in 3 of
4 auto runs of the first m38 try), so the saving is not always taken.

### M39, 2026-12-07: Chromium's night on the placeholders, the final series (lead 2)

**Builds.** Two production builds that differ only by the change:
`dist-m97b` (`bench/97-main` 88b13a47 = `main` a01fd431 + BENCH95 + BENCH96,
cherry-picked from `trial/97`'s 0c892689 and 5195d02d) and `dist-f97b`
(`bench/97-feat` d163541e = `feat/97-chromium-night` da6cc18d + the same
two). `git diff bench/97-main bench/97-feat -- src` is `engine.ts` alone
(`PAGE_MAX_FPS_GPU`, one condition). Runner
`notes/research/latency/run-m39.sh` (series-96.sh: night seeded, quiet
sky, 80 sends a run); dumps `~/.cache/webcockpit-latency/s97/m39-*`,
`m39x-*`.

**Design.** ABBA by build (m r1, f r1, f r2, m r2), each round shuffled:
Chromium night u and c, Chromium weather off u (reference), Firefox
`frame_rate` 0 night u and default Firefox night u (controls), tt++
through MMapper u and c. Then **M39x**, BAAB (f r3, m r3, m r4, f r4):
default Firefox and Chromium night u again, because r1/r2 read default
Firefox 1.7–2.2 ms slower on f although its path is the same.

**Prediction** (written before the first run, 01:41): Chromium night u
15.1 / 23–27 → 14–15 / 18–19; c 19–20 → 16–17; Firefox (`frame_rate` 0
and default) unchanged; watts level; the worker's counters: Chromium's
night on the placeholders on f, on the page path on m.

**Runs.** M39 01:42–02:11, M39x 02:12–02:25. Mains (`Full`),
`LockedHint=no`, `balanced` at every block start; load 1.4–1.5 at the
start; no INVALID. Hyprland idle 0.4 % of a core before (01:41).

**Result** (per run, main → feat; Chromium rule S2, Firefox rule W; ms
median / slow tenth; package W and client CPU of the sends):

| State | main | feat | W main → feat | CPU |
|---|---|---|---|---|
| Chromium night u | 15.1, 16.8, 16.2, 15.6 / 25.6, 26.4, 26.8, 24.2 | **14.3, 13.4, 13.6, 14.4 / 18.2, 17.9, 18.9, 18.4** | 4.7, 4.3, 4.4, 4.2 → 4.2 ×4 | 27–29 → 23–24 % |
| Chromium night c | 17.4, 18.6 / 30.5, 30.1 | **17.0, 16.6 / 27.0, 26.2** | 5.7, 5.5 → 5.4, 5.5 | 33 → 31 % |
| Chromium weather off u | 14.1, 14.5 / 19.0, 19.0 | 14.5, 13.9 / 20.1, 20.3 | 2.8, 2.6 → 2.8, 2.7 | 7 % |
| Firefox `frame_rate` 0 night u | 11.6, 12.2 / 15.8, 15.7 | 11.9, 12.3 / 14.7, 15.7 | 8.3, 7.1 → 6.8, 7.0 | 38 % |
| default Firefox night u | 18.1, 18.0, 19.1, 21.9 / 29.0, 27.9, 27.7, 29.5 | 19.8, 20.2, 20.6, 20.4 / 29.2, 28.4, 27.9, 28.3 | 7.4, 7.2, 6.9, 6.7 → 6.8, 7.0, 7.0, 7.0 | 40–42 % |
| tt++ through MMapper u / c | 7.2–8.5 / 8.5–9.4 | 7.2–9.0 / 7.7–8.0 | | |

- **The paths** (the worker's counters at each run's end): on f
  Chromium's night drew **1 page frame** of 769–910 in all six runs (u and
  c, M39 and M39x), on m 529–561 of 771–910. Firefox (both kinds) on the
  page path on both builds (449–544 page frames), the same rates.
- **Chromium unprompted:** median −0.8 to −3.4 ms (runs' medians 15.9 →
  14.0), **slow tenth 24–27 → 18–19**, level with the weather off
  (14 / 19–20): back to the figures before stage 96, as predicted.
- **Chromium typed:** median −0.4 to −2.0 (17.4/18.6 → 17.0/16.6), slow
  tenth 30 → 26–27. Main read lower than the predicted 19–20 (M37's
  20.3/19.3), so the gain is smaller than predicted; the direction holds.
- **Watts:** level or a little lower (Chromium −0.1 to −0.5 W, client CPU
  −4 points unprompted, the bitmaps no longer copied).
- **Firefox `frame_rate` 0:** level (11.6/12.2 → 11.9/12.3; slow tenth
  15.7–15.8 → 14.7–15.7).
- **Default Firefox:** r1/r2 read +1.7–2.2 ms on f. Its code path is the
  same on both builds (the changed condition is only taken where
  `env.cpu` is false; the counters show the page path and the same frame
  rates on both). M39x: m 19.1, 21.9 against f 20.6, 20.4. Over four runs
  a build: main 18.0–21.9 (spread 3.9 ms), feat 19.8–20.6; means 19.3 →
  20.3 (+0.95), slow tenth level (27.7–29.5 against 27.9–29.2). M37
  measured this same code at 19.8, 19.6. Read as the run-to-run spread of
  default Firefox at night, not the change. **r8 (F2):** indistinguishable
  from noise (permutation p 0.07–0.17), but four runs a side cannot
  resolve the 1 ms rule: default Firefox passes it **on the code path**
  (the diff is one condition taken only where `env.cpu` is false), not on
  the numbers.

**Verdict.** The change holds: Chromium's night is back on the
placeholders, its slow tenth back from 24–27 to 18–19 ms unprompted
(median −1 to −3) and −3 to −4 typed, watts level or lower; Firefox with
`frame_rate` 0 unchanged within 0.3 ms. Default Firefox is within its own
run spread (identical code path). By the decision rules it can be built
after the method review (r8).

**Reviewed (r8: PASS with notes) and merged to `main`** (15558ddf).

### M40, 2026-12-07: the quiet page under frame_rate 0 (lead 3)

**Build and tools.** `dist-q97` = `trial/97q` 5c118c3d (from
`bench/97-main`; never to be merged): flags `tm-warn:N` (the timers'
ending-soon threshold, so a timer pulses all the run), `q-mark` (a
blinking script mark of `ms` Infinity on room 0, 8 s after the map
starts, the view fitted once), and two fix candidates, `q-pulse:MS` and
`q-gp:MS` (the pulse animations, or the group fills' transform
transitions, paused and stepped every MS ms by a timer, as ADR 0196 does
for the balloons). The bench there has `WC_GROUP_HZ=N` (Group.Update
for a group-mate, hp and mana, N times a second from the connect).
Runner `notes/research/latency/series-97-m40.sh` and `run-m40.sh` on that
branch: each run 80 unprompted sends (the text's figures), then 60 s
with nothing sent, whose package W (RAPL) and client CPU are the state's
cost. Weather off, `balanced`, the clock not synced unless said. The
series lib's "fewer than four stones on the Character card" INVALID
appears on every `WC_STONES` run: with the Timers pane on, the spells are
in the pane, not on the card (the pane's verify shows 4 timer rows); not
a fault of the run.

**States.** still (default panes, connected, the clock not synced: no
ring timer); clock (state 4: the same with the clock seeded, the ring
stepping every 3–9 s; the comm pane's ages refresh every 30 s in both);
tmempty (the Timers pane on, no timer); timers (state 1: four spell timers
counting down, 1 Hz); pulse (state 2: the same with the Pulse signal and
`tm-warn:100000`, all four pulsing); group (state 3: a mate's vitals
3/s, the fills' 0.4 s transition always running); mark (state 5).

**Prediction** (written 02:30, after a 15 s pilot that showed pulse 52 W,
group 46 W): `frame_rate` 0 idle still 4–5 W, clock +0–0.3, timers
+0.5–1.5, pulse 45–55, group 40–50, mark +1–3. The pulse stepped at
10/20 Hz 5–8 W; CSS `steps(7)` no saving; the group without its
transition level +0.5–1; stepped at 20 Hz 7–10 W. Default Firefox still
4–5, pulse 8–12, group 7–10. M40b (03:36): default Firefox's pulse
stepped at 20 Hz: text 30 → 12–14 ms, 2.5–3.5 W.

**Runs.** M40 02:30–03:36 (two rounds; each `frame_rate` 0 with every
state and candidate, shuffled, then default Firefox with still, pulse,
group), M40b 03:36–03:57 (default Firefox, two rounds). Mains, unlocked,
`balanced`, load 1.4–1.5 at the starts.

**Result** (two runs each; idle package W, client CPU, text rule W
median / slow tenth):

| `frame_rate` 0 | idle W | CPU | text |
|---|---|---|---|
| still | 2.3, 2.7 | 2 % | 11.8, 11.9 / 13.9 |
| 4: clock ring (+ comm ages) | 2.3, 2.4 | 2–3 % | 12.1 / 13.8–14.5 |
| Timers pane, empty | 2.3, 2.3 | 2 % | 12.4, 12.0 / 14.1–15.0 |
| 1: four timers counting | 2.6, 2.5 | 4 % | 12.6, 12.9 / 14.6–14.7 |
| **2: the pulse** | **48.4, 48.8** | **342 %** | 12.5, 12.5 / 15.9–16.3 |
| **3: group vitals 3/s** | **46.9, 46.4** | **297 %** | 6.3–6.5 (r8 F6, by time)¹ |
| 5: a blinking script mark | 4.8, 5.0 | 32 % | 12.8, 12.3 / 15.4–15.9 |
| 2 fixed: stepped 10 Hz (`q-pulse:100`) | 3.7, 3.6 | 15–16 % | 11.7, 12.5 / 14.4–15.9 |
| **2 fixed: stepped 20 Hz (`q-pulse:50`)** | **4.3, 4.2** | 28–29 % | 12.2, 11.6 / 14.7–14.9 |
| 2 with CSS `steps(7)` | 34.8, 35.5 | 348 % | 7.1, 6.8 / 8.3 |
| 3 without the transition (CSS) | 3.4, 3.2 | 14 % | ¹ |
| **3 fixed: stepped 20 Hz (`q-gp:50`)** | **6.1, 6.5** | 41 % | ¹ |
| 3 with CSS `steps(4)` | 39.8, 40.1 | 402 % | ¹ |

| default Firefox | idle W | CPU | text |
|---|---|---|---|
| still | 1.9 ×4 | 1 % | 11.6–12.5 / 13.8–14.7 |
| 2: the pulse | 5.2, 5.2, 6.1, 5.2 | 81–82 % | **28.9–31.3 / 35–36** |
| 2 stepped 20 Hz | 3.9, 4.1 | 31–32 % | 26.2, 24.5 / 33.5–35.0 |
| 3: group vitals 3/s | 4.4, 4.2, 4.3, 4.3 | 35–36 % | ¹ |
| 3 stepped 20 Hz | 4.3, 4.3 | 38 % | ¹ |

¹ The group runs give no text figure: the bench's per-send DOM marks
take the group updates' writes too (no commit matched within 45 ms of a
mark); not cheap to separate, left.

- **What costs under `frame_rate` 0:** the timers' pulse (+46 W, 3.4
  cores) and the group's fill transition at a fight's rate (+44 W, 3
  cores): each is M34's "any long-running animation" (2400 pictures a
  second in the group runs). Both are far over the rules' +3 W and one
  core, in playing states. The script mark costs +2.5 W, 30 % of a core
  (the 15 Hz scene refresh, already on a timer); the 1 Hz timers, the
  clock ring and the comm ages cost nothing measurable (≤ 0.3 W).
- **CSS steps do not help:** Firefox keeps ticking a running animation
  whose value does not change (35–40 W). With the page painting all the
  time the text is fast (7 ms), at 35 W: not a candidate.
- **The pulse stepped by a timer** (the ADR 0196 machinery: paused, its
  `currentTime` set every 50 ms): 48.6 → **4.2 W** (+1.7 over still),
  CPU 342 → 28 %, the text level (11.6–12.2 against 11.8–11.9). At 10 Hz
  3.6 W. Invisible? The pulse is a 1.4 s ease-in-out opacity 1 ↔ 0.3; at
  20 Hz a step is at most 0.086 of opacity (r8 F5: the ease-in-out
  curve is 1.72× steeper than linear; the prototype's stepper also
  skips or repeats a step now and then; 30 Hz is the fallback). Probably below the eye,
  not checked by eye: a picture/video or the owner's look before it is
  called invisible.
- **The group transition stepped by a timer** at 20 Hz: 46.7 → **6.3 W**
  (+3.8 over still), CPU 41 %. Dropping the transition: 3.3 W, but a
  0.4 s slide becomes a jump: visible. A 0.4 s slide in 8 steps may show
  as a slightly coarser slide; same check needed. 3 updates/s is a busy
  fight with one mate; a bigger group in a fight updates more often (the
  stepping costs per running transition, the 46 W does not grow).
- **Default Firefox:** the pulse costs only +3.3 W there, but **holds
  the text: 12 → 29–31 ms** while any timer pulses (the balloons' finding
  of M32–M34: a running animation keeps the page on the frame clock).
  Stepped at 20 Hz: 4.0 W, the text 24.5–26.2: a little better, not
  back. The group: +2.4 W, stepping saves no watts, but r8 F6 read the
  group runs' text by matching marks to sends by time: in default
  Firefox a group fight holds the text at 29–31 ms, stepped 24.3–24.6.
  Under `frame_rate` 0 main's group state reads 6.3–6.5 ms only because
  the processor is kept busy; stepping returns it to the still page's
  10.8–11.5: by the letter of the 1 ms rule a fix that is a loss, so the
  owner must confirm the baseline (a still page, not a burning one).
  No Chromium runs in M40 (r8 F7).

**Verdict.** Two playing states cost about 45 W under `frame_rate` 0:
a pulsing timer (its last 20 s by default; all the time on a phone-style
setup with the time text off) and the group pane's fills in a fight. A
timer-stepped pulse (20 Hz) removes 44 of the 46 W with the text level,
and a timer-stepped group fill (20 Hz) 40 of 44 W; both are prototypes
on `trial/97q`, not built. Before either is built: (1) the eye check
(invisible or not; the group's coarser slide is the doubtful one), (2)
whether to step only in 'asap' (ADR 0196's detection) or everywhere
(default Firefox gains 1.2 W and 3–5 ms on the pulse, nothing on the
group), (3) a final series on two builds and the method review. The
script mark (+2.5 W) is left: rare, already on a timer, and slowing its
blink would show. Default Firefox's text delay under a pulse (+17 ms) is
the structural one of M32–M34 and goes into the report.
Hyprland idle 0.4 % of a core before (01:41), 0.8 % after (03:57);
profile `balanced` throughout, nothing to restore.

### M41, 2026-12-07: the final comparison series (goal 5)

**Build.** One production build, `dist-f97b` = `bench/97-feat` d163541e
(main + Chromium's night on the placeholders + BENCH95/BENCH96;
`release.json` says d163541e). A comparison against tt++ and Mudlet, not a
two-build change test. Runner `notes/research/latency/run-m41.sh`, series
`series-97-m41.sh`, reduction `m41-numbers.mjs` →
`review/r8-final-numbers.json` (every run, the cells, the chart rows).
Dumps `~/.cache/webcockpit-latency/s97/m41-{p,b}-r{1,2}/`, notes and
prediction `s97/notes-m41.txt`.

**Design.** ABBA by power profile: `performance` r1, `balanced` r1,
`balanced` r2, `performance` r2; each block every state once, shuffled
(30 runs of 80 a block; r9 F7): Firefox with `layout.frame_rate` 0 ("instant paint"),
default Firefox and Chromium × weather off, a still day, night, cloudy
(`wx-sky:quiet`, seeded as M37; night and day by the seeded clock, cloudy
by the server's sky `~`) × unprompted (u) and typed (c); tt++ in kitty
direct and through MMapper, Mudlet 5.1.2 through MMapper (new: its profile
points at MMapper's port; its own rootful Xwayland, keys by XTEST, README
§5–6), u and c. Rule W for Firefox, S2 for Chromium, the first commit for
the terminals. The CPU governor was `powersave`: no governor block.

**Prediction** (written 04:05, before the first run; `notes-m41.txt`):
`performance`: instant paint weather off 6.0–6.5 / 7–7.5 (u and c), still
day the same, night and cloudy 6.5–8 / 8–10; default Firefox off u 5.7–6 /
7, c 20–22 / 31–33, weather on u 9–14 / 18–22; Chromium off u 8–11 /
12–17, c 10–14 / 18–24; tt++ through MMapper 5.4–7.4 / 10–11, direct
5.9–7 / 7.4–11; **Mudlet through MMapper 7–9 / 9.5–12**. `balanced`:
instant paint 11–13 / 14–16.5, default Firefox night u 18–21, Chromium off
u 14 / 19–20, c 21–23.5; tt++ 7–9 / 10–12, Mudlet 8.5–10 / 10.5–12.5.

**Runs.** 04:05–06:15 (p r1 04:05–04:37, b r1 –05:10, b r2 –05:42, p r2
–06:15), 120 runs (+ a 3-run Mudlet/MMapper pilot at 04:02, not used).
Mains (`Full`), `LockedHint=no`, workspace 9 at every block start and
run; state lines: `performance` epp `performance` platform `performance`,
`balanced` epp `balance_performance` platform `balanced`, governor
`powersave`; load 0.26–1.25 at block starts. **No INVALID run**; nothing
rerun or cut. Two short `node` checks of the reduction script ran beside
the first two runs of p r1 (seconds each). Profile restored to `balanced`
by the runner's trap (06:14:50). Hyprland idle 0.7 % of a core before
(04:01), 0.4 % after (07:23). No browser, Mudlet or Xwayland :77 left.

**Result, `performance`** (two runs each: ms median, median / slow tenth,
slow tenth; package W; client CPU %):

| | u | W | CPU | c | W | CPU |
|---|---|---|---|---|---|---|
| instant paint, off | 6.2, 6.2 / 7.1, 7.4 | 4.8, 4.9 | 8–9 | 5.8, 6.1 / 6.8, 7.1 | 6.2–6.7 | 10–11 |
| instant paint, still day | 6.2, 6.3 / 7.1, 7.4 | 6.2 | 12 | 6.1, 6.2 / 7.0, 7.0 | 7.7–8.0 | 14 |
| instant paint, night | 6.3, 6.3 / **10.4, 10.3** | 9.6–9.7 | 25–26 | 6.3, 6.6 / **10.0, 10.7** | 11.2–12.0 | 28 |
| instant paint, cloudy | 6.2, 6.0 / 7.5, 7.8 | 10.2–10.4 | 28–29 | 6.2, 6.1 / 9.0, 7.4 | 11.6–12.0 | 31–32 |
| default Firefox, off | 5.8, 6.0 / 6.9, 7.4 | 5.1–5.2 | 6 | 20.8, 22.2 / 30.1, 33.5 | 6.5–6.9 | 9 |
| default Firefox, still day | 7.3, 9.0 / 17.4, 18.9 | 6.6–7.3 | 11 | 18.5, 17.2 / 29.2, 28.9 | 8.0–8.4 | 13 |
| default Firefox, night | 14.7, 13.5 / 19.9, 21.7 | 9.9–11.2 | 24–25 | 20.4, 21.1 / 28.7, 30.3 | 11.3–11.6 | 27–28 |
| default Firefox, cloudy | 15.8, 14.8 / 21.8, 21.6 | 10.9–11.1 | 28–29 | 21.2, 21.3 / 30.4, 31.6 | 12.4–12.8 | 31–32 |
| Chromium, off | 9.0, 8.9 / 11.8, 11.6 | 3.7–4.0 | 4 | 11.4, 12.7 / 23.4, 20.9 | 5.6–6.0 | 9 |
| Chromium, still day | 8.1, 8.1 / 11.6, 9.9 | 4.5–4.9 | 5–6 | 9.0, 9.5 / 19.2, 22.1 | 6.3 | 10 |
| Chromium, night | 8.1, 7.9 / 11.6, 10.2 | 6.1–6.7 | 9–10 | 8.9, 10.3 / 22.2, 20.0 | 7.8–8.6 | 14 |
| Chromium, cloudy | 8.0, 8.1 / 11.0, 12.0 | 6.9–7.2 | 11–12 | 9.4, 10.3 / 18.4, 19.6 | 8.4–8.6 | 15–16 |
| tt++ direct | 6.8, 6.5 / 10.8, 9.7 | 3.1–3.2 | 0 | 5.5, 6.1 / 9.7, 9.4 | 4.8–4.9 | 2 |
| tt++ through MMapper | 6.2, 7.1 / 10.3, 10.8 | 3.6–3.9 | 0 | 6.0, 7.0 / 10.1, 10.0 | 5.2–5.6 | 2 |
| Mudlet through MMapper | **4.5, 4.5 / 5.1, 5.1** | 3.6–3.7 | 1 | **3.8, 3.9 / 4.3, 4.3** | 3.9–4.0 | 2 |

**The main chart's rows** (`performance`; mean of the two runs' medians /
slow tenths; "weather on" = the slowest of still day, night, cloudy by
median, the sky named):

| row | u | c |
|---|---|---|
| Mudlet through MMapper | 4.5 / 5.1 | 3.8 / 4.3 |
| Firefox, instant paint, weather off | 6.2 / 7.3 | 5.9 / 7.0 |
| Firefox, instant paint, weather on | 6.3 / 10.4 (night) | 6.4 / 10.3 (night) |
| tt++ through MMapper | 6.7 / 10.5 | 6.5 / 10.1 |
| Firefox, weather off | 5.9 / 7.1 | 21.5 / 31.8 |
| Firefox, weather on | 15.3 / 21.7 (cloudy) | 21.2 / 31.0 (cloudy) |
| Chromium, weather off | 8.9 / 11.7 | 12.1 / 22.1 |
| Chromium, weather on | 8.1 / 10.8 (day)¹ | 9.8 / 19.0 (cloudy) |
| (tt++ direct, reference) | 6.7 / 10.2 | 5.8 / 9.6 |

¹ Chromium's skies are within 0.1 ms of each other unprompted (8.0–8.1);
its weather-on rows read *faster* than its weather-off rows (off 8.9 / 11.7,
c 12.1 / 22.1), as in M39's balanced off vs night: the sky's frames keep
Chromium's frame clock warm. Weather on is not the costlier case there.

**Result, `balanced`** (two runs each; ms median / slow tenth; W):

| | u | W | c | W |
|---|---|---|---|---|
| instant paint, off | 12.1, 12.0 / 14.6, 15.2 | 3.6–3.9 | 14.3, 14.5 / 16.6, 16.8 | 4.7–4.8 |
| instant paint, still day | 12.1, 12.2 / 13.7, 13.9 | 4.6–4.8 | 12.8, 13.2 / 16.5, 16.5 | 5.5 |
| instant paint, night | 11.3, 11.8 / 14.8, 13.7 | 6.9–7.1 | 12.2, 12.3 / 16.4, 16.2 | 8.4–8.5 |
| instant paint, cloudy | 11.0, 11.4 / 15.4, 15.4 | 7.5–7.8 | 11.6, 11.3 / 14.4, 15.6 | 8.5–8.6 |
| default Firefox, off | 11.9, 11.4 / 14.2, 14.4 | 3.7 | 23.7, 23.6 / 35.1, 32.8 | 4.7–5.0 |
| default Firefox, still day | 13.3, 15.3 / 25.3, 24.4 | 4.6–5.9 | 22.4, 23.3 / 30.8, 32.2 | 5.6–5.7 |
| default Firefox, night | 21.9, 21.0 / 28.2, 30.3 | 7.0–7.3 | 23.7, 21.3 / 32.6, 31.0 | 8.1 |
| default Firefox, cloudy | 19.0, 18.6 / 27.0, 27.9 | 7.5–7.9 | 24.1, 24.0 / 30.5, 34.5 | 8.5–8.9 |
| Chromium, off | 14.3, 14.1 / 18.7, 20.9 | 2.6–2.7 | 23.0, 23.8 / 32.4, 34.8 | 4.2 |
| Chromium, still day | 13.8, 13.5 / 16.7, 21.0 | 3.3–3.6 | 18.8, 18.3 / 25.6, 31.5 | 4.3–4.4 |
| Chromium, night | 15.0, 13.6 / 18.2, 18.9 | 4.2 | 18.2, 18.8 / 30.7, 30.4 | 5.5 |
| Chromium, cloudy | 15.0, 14.4 / 18.9, 19.0 | 4.5–4.6 | 16.9, 16.3 / 26.1, 27.1 | 5.7–6.7 |
| tt++ direct | 7.2, 7.9 / 11.4, 11.5 | 2.4 | 7.8, 7.7 / 11.7, 11.1 | 3.4–3.5 |
| tt++ through MMapper | 8.2, 7.6 / 12.3, 12.1 | 2.5–2.7 | 8.4, 8.2 / 12.4, 12.8 | 3.8 |
| Mudlet through MMapper | 9.1, 8.6 / 11.3, 11.5 | 2.5–2.8 | 8.7, 8.9 / 11.5, 11.3 | 2.6–2.7 |

Client CPU per run is in the JSON (`balanced`: instant paint 12–15 % off,
38–48 % night/cloudy; default Firefox the same; Chromium 7–16 % off, 24–35
% night/cloudy; tt++ 1–4 %, Mudlet 3–4 %).

- **The paths** (the worker's counters at each run's end): Chromium's
  night and cloudy on the placeholders (`pageFrames` 1, all 16 runs), its
  still day on the page path (146–164); Firefox (both kinds) on the page
  path for day and cloudy; Firefox night ended on `ph` in 4 of 8 runs per
  kind with 499–500 page frames (the path switched late in the run; the
  figures of those runs sit with the others; for the reviewer).
- **Against the prediction:** instant paint, default Firefox, Chromium
  and tt++ within or near the predicted ranges, Chromium on `performance`
  at the fast end (8–9 u). Two misses: (1) instant paint at night has a
  slow tenth of 10–11 ms on `performance`, not 8–10 (its median stays 6.3);
  cloudy is 7.4–9.0. (2) **Mudlet through MMapper is far faster on
  `performance` than predicted: 4.5 / 5.1 u, 3.8 / 4.3 c** (predicted 7–9 /
  9.5–12), against 8.6–9.1 / 11.3–11.5 on `balanced`. Checked: the damage
  pattern is the same on both profiles and the text area
  (`[0, 214, 1712, 811]`) is in the first commit after the send in 316 of 316 sends on
  `performance` and 314 of 316 on `balanced` (r9 F2: two caret commits
  came first, so Mudlet `balanced` typed is 8.9, not 8.8; the earlier
  "80 of 80" was the damage tally, not a per-send check). **r9 F1:
  credible.** The same event as tt++ (the commit to Hyprland, for Mudlet
  its Xwayland's, one hop late, never early), the same clock and path;
  and it reproduces stage 94 M11 (4.2 / 5.1 and 4.5 / 5.1 on
  `performance`, 8.7–8.8 on `balanced`); the prediction carried over the
  Dec 4 `balanced` figures. Event-driven clients roughly halve on
  `performance`; tt++ waits for its own 10 ms tick.
- **Watts (`performance`):** instant paint 4.8–4.9 W off, 6.2 still day,
  9.6–10.4 night/cloudy (25–29 % CPU); typed +1–2 W. tt++ 3.1–3.9 W u,
  4.8–5.6 c; Mudlet 3.6–4.0.

**Verdict.**
- **Where WebCockpit is level with or ahead of tt++:** on `performance`,
  Firefox with instant paint, weather off: 6.2 / 7.3 u and 5.9 / 7.0 c
  against tt++ through MMapper 6.7 / 10.5 and 6.5 / 10.1 (direct 6.7 /
  10.2, 5.8 / 9.6): level in the median (−0.5 to −0.6 ms), **3 ms better
  in the slow tenth**. With the weather on (worst sky, night) the median
  stays 6.3–6.4 and the slow tenth equals tt++'s (10.3–10.4 against
  10.1–10.5). A still day costs nothing (6.2 / 7.1–7.4). Default Firefox
  with the weather off is level unprompted (5.9 / 7.1) but not after a
  typed command (21.5 / 31.8).
- **Where not:** Mudlet through MMapper is ahead of every client on
  `performance` (4.5 / 5.1, 3.8 / 4.3): the chart's claim "on par with or
  faster than tt++ and Mudlet" holds against tt++, **not against Mudlet**
  on `performance` (on `balanced` Mudlet is 8.8 / 11.4, tt++ 7.9–8.3 /
  12.2–12.6). Default Firefox with the weather on (15–21 / 22–32) and
  Chromium (8–12 / 11–22) are behind tt++. On `balanced` every browser
  is behind both terminals: WebCockpit at its best 11.0–12.2 / 13.7–15.4
  u, 11.3–14.5 / 14.4–16.8 c against tt++ 7.2–8.4 / 11.1–12.8 and Mudlet
  8.6–9.1 / 11.3–11.5.
- The cost: instant paint draws 1.5–2 W more than tt++ with the weather
  off and 6–7 W more at night or cloudy on `performance`.
- Chart: the rows above; the chart cannot be sorted "WebCockpit first"
  honestly: Mudlet heads it on `performance`. Report and About to say so.

## Test guide (owner)

What changed on `main` (nothing released, nothing published; restart
the 5173 dev server first, it keeps the version it was started with):

1. **Chromium at night** (ADR 0195 addendum): a drifting night is drawn on
   the placeholders again in Chromium. Nothing should look different. Text
   at night: slow tenth back from 24–27 to 18–19 ms (M39). Firefox is
   unchanged (the page path, as stage 96).
2. **The report** (`/latency.html`) and **About → Response time**,
   rewritten for the finished cockpit from tonight's final series (M41),
   reviewed (r9). Read them as a player would; the main chart comes first
   (`img/97-report-top.png`, `img/97-report-phone.png`, `img/97-about.png`).
   What it says, in short: on the `performance` profile, Firefox with
   instant paint is **level with tt++ through MMapper** in the typical
   reply (6.2 against 6.7 ms) and about **3 ms steadier in the slow
   tenth** (7.3 against 10.5); **Mudlet through MMapper is faster than
   both** (4.5 / 5.1); on `balanced` every browser is 3–4 ms behind the
   terminals. Nothing is published: you decide.

Feedback wanted:

- **The report and About:** tone, the main chart (the label "Firefox,
  instant paint", the order, the footnotes), and whether to publish. On a
  phone the chart's text is about 10 px.
- **The balloons under instant paint, on battery** (lead 1, not
  decided): unplug, let a balloon fly in your instant-paint Firefox, and
  read `<html data-wc-balloon-clock>` in the inspector. 'frames' means the
  compositor flight (as before stage 96) is in use, and the choppiness is
  the battery's, not the timer's. 'timer' means the timer is in use:
  then say whether it looks worse than default Firefox. On mains the timer
  measured a little less even than the compositor flight (12–18 % against
  under 1 % uneven pictures) for about 35 W saved; you saw it as smooth.
  Your choice: keep the saving (now) or turn the timer off.
- **Optional proposals (not built, M40):** under instant paint two
  playing states burn about 45 W, as the balloons did: a **pulsing spell
  timer** (its last 20 s with the "pulse" signal, or all the time with
  the time text off) and **group-mates' bars sliding in a fight**.
  - Pulse stepped by a 20 Hz timer: 48.6 → 4.2 W, text unchanged. Opacity
    steps up to 0.086; probably invisible, not seen by eye (30 Hz the
    fallback).
  - Group bars stepped at 20 Hz: 46.7 → 6.3 W; the 0.4 s slide in 8 steps
    may look a little coarser. (Dropping the slide: 3.3 W, but a jump:
    visible.)
  - In default Firefox the pulse also holds the text: 12 → 29–31 ms while
    a timer pulses; stepped 24.5–26.
  - Moving pictures cannot be shown as stills; say if you want a trial
    build on 5173 to look at.

## Feedback
