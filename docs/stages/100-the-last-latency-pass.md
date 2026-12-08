# Stage 100: the last latency pass

Status: Done (2026-12-08). Owner feedback below; what it asks for is
stage 101 (`101-what-the-owner-saw.md`). Follows stage 99
(`99-text-first-while-things-move.md`). Its method, tools, reviews
(r13–r19), bench and stage 97's **decision rules** (M38 onwards) apply,
except where the owner's words below say otherwise.

A long unattended session, like stages 97–99: the machine untouched, on
mains, the screen lock off, the owner not reachable, no questions. It
ends with something the owner can try on 5173: merged on `main`, with a
test guide.

## Why (the owner, 2026-12-08)

The last response-time pass. Text first; animations are ornaments. Stage
99's inventory (M53) left one known mover unmeasured (the Statistics
pane's slide-ins, proposal C) and the owner wants a search for anything
else that moves and was missed, a last review of the whole latency work
(stages 93–100), and About rewritten as he described.

## Goal

1. **The Statistics pane's slide-ins** (M53 C). A bench state; measure how
   much they hold the text in Chromium, default Firefox and Firefox with
   `layout.frame_rate` 0. Build a fix on `main` if it is invisible or
   within the approved look (steps of 20 Hz or more); otherwise a proposal
   with pictures and figures.
2. **Anything else that moves.** A systematic pass over the source (CSS
   animations, transitions, rAF loops, Web Animations, timers that change
   style) in every view and pane: start, watch, editor, the map, menus,
   morphs. An inventory with the mechanism, when it shows, and the cost to
   the text, measured or estimated. What holds the text measurably is
   handled by goal 1's rules.
3. **A last review of the whole** (stages 93–100), independent: what is
   built, what is measured, what contradicts, dead flags / code / tools
   left from the trials, ADRs that need updating, and whether the report
   says anything that no longer holds. Fix what is invisible; the rest as
   proposals. Also: does `gfx.vsync.compositor.unobserve-count` 0 add
   anything on top of `frame_rate` 0 (expected: no)?
4. **About and the report.** About rewritten: no "our laptop", no Linux
   (that belongs in the report). A few sentences: with `layout.frame_rate`
   0 Firefox is on a par with tt++/Mudlet; without it somewhat behind (in
   practice the odds of waiting one more screen picture, 16.7 ms on a
   60 Hz screen), a risk every measured client has to some degree. How to
   get the best: Firefox with the setting (else Chromium), and the
   computer's performance mode. Then a heading Firefox and a heading
   Chromium, each describing the performance and the setting briefly (how
   to set it, restart, applies to every site). `unobserve-count` only in
   the report. Report regenerated with the new figures; both reviewed
   independently; screenshots in this file.

## Decided by the owner, not to be reopened

- Balloons keep today's 60 Hz timer (ADR 0196).
- Stepping in every browser (ADR 0198) stays, on the assumption that the
  group bars look fine.
- Everything stage 99 lists under "Decided by the owner": text first;
  steps of 20 Hz or more are within the approved look for the pulse and
  the bars, and (the owner, goal 1) for the Statistics slide-ins; any
  change to another animation's look is a proposal with pictures.
- No release, push or publishing.

## Method

As stage 99. A prediction file before the first run of each series; ABBA
by arm; r9's verdict rule (different only when the sides' run medians do
not overlap beyond their spreads); watts at rest and client CPU in every
run; an independent method reviewer before each build and before anything
goes into the report. Final series on two builds that differ only by the
change (`git diff -- src` checked). One thing at a time on the machine
while it measures (`MEASURING` lock under `~/.cache/webcockpit-latency/s100/`);
light reading beside a series, no builds or tests. Never port 5173: every
server gets its own `WC_E2E_PORT` / bench port. Wait loops wait on a PID.
Profile restored to `balanced` (trap). Every block notes `BAT*/status`,
`LockedHint`, the profile and Hyprland's idle CPU before and after. No
screen recorder with moving regions: one fixed box per block, Hyprland's
idle checked before and after, and stage 99's compositor cure after every
recorded block. Never touch `/home/ole/MUME`. The owner's Firefox may be
closed.

## Tasks

- [x] Session plan written in the trial log
- [x] Goal 1: bench state for the slide-ins, screen series (M55), fix built if it holds (final series M55b, review, ADR, tests, merge)
- [x] Goal 2: inventory of everything that moves (M56); measured where it may hold the text
- [x] Goal 3: independent review of stages 93–100 (r2x); invisible fixes; `unobserve-count` on top of `frame_rate` 0 (M57)
- [x] Goal 4: About rewritten, report regenerated, both reviewed, screenshots
- [x] Full e2e at 5 workers alone, failures rerun alone, screenshots restored
- [x] Test guide, session log, stage 100 branches cleaned up

## Trial log

### Session plan, 2026-12-08 09:10 (unattended)

Machine at start: mains (`Full`), profile `balanced`, `LockedHint=no`,
the owner's Firefox running (to be closed before the first series), no
Chromium, `/tmp` 49 %, the owner's 5173 untouched. Stage 99's trial and
bench branches and worktrees are kept (cited); stage 100's own go at the
end.

1. **Preparation, in parallel, nothing measuring:**
   (a) on `trial/100` (worktree, own port): a bench state for the
   Statistics pane: the pane shown, each send carrying a kill (the kill
   line and its XP, as a real fight's last round), so each reply starts
   both slide-ins (card and row, 200 ms Web Animations) exactly when the
   text arrives; trial flags `st-slide:off` (no slide) and `st-slide:step`
   (the two slides handed to the quiet page's 20 Hz steps, ADR 0198); a
   verify line that proves the kill, the pane and the slides' play state;
   (b) a read-only inventory of everything that moves in `src` (goal 2),
   from the source, not from M53: every `@keyframes`, `transition`,
   `.animate(`, `requestAnimationFrame`, `setInterval`/`setTimeout` that
   writes style, with where it shows and when;
   (c) the series and reduction scripts for M55 and M57, from M52's.
2. **Series, one at a time, the machine at rest:** M55 the slide-ins as a
   screen (main against `st-slide:off` and `st-slide:step`, one build,
   flags as arms; Chromium S3, default Firefox, Firefox `frame_rate` 0;
   two runs a side). If they hold the text and `step` takes it back: the
   fix built on `feat/100-stats-step`, then the final series M55b on two
   builds (`bench/100-main`, `bench/100-feat`; six runs a side in default
   Firefox per r8, four in Chromium and `frame_rate` 0), method review,
   code review, ADR, unit and e2e, merge. M56 measures what goal 2's
   inventory ranks as likely to hold the text in play (not one-shots the
   user drives). M57: `unobserve-count` 0 on top of `frame_rate` 0 (still,
   pulse, night, cloudy; three runs a side; predicted level).
3. **Review r20** (method, M55), **r21** (code), **r22** (the whole of
   stages 93–100, read-only, beside a series), **r23** (report and
   About). Invisible fixes from r22 built and tested; the rest proposals.
4. **About and the report** regenerated with this stage's figures;
   screenshots here.
5. Full e2e at 5 workers alone, test guide, session log, cleanup of this
   stage's branches (reviewed first).

### M55, 2026-12-08 09:25–10:30: the Statistics slide-ins as a screen (goal 1)

**Set-up.** One build `s100/dist-t100` (`trial/100` a605bd4a: main b9fbee79 +
`WC_KILLS` + the trial switches `st-slide:off` / `st-slide:step`, the latter
the fix's shape: `quietStep()` hands the two Web Animations to the quiet
page's 20 Hz steps). Port 5510, `balanced` (checked), mains (`Full`),
`LockedHint=no`, the owner's Firefox closed at 09:25, no recorder. Hyprland
idle on ws 9 0.0–0.2 % before and after every block. Six blocks, one arm
each (none, off, step, step, off, none), clients shuffled. Each send: a
death line, Char.Vitals with more XP and a prompt 530 ms before the reply
(the run tracker counts a kill 500 ms after its line), so the pane's update
and both slides start 28–41 ms before the reply's text by median (p10–p90 23–51; r20 F1; 91–97 % of sends
inside a slide). The pane in a second track of the right dock
(`overOut:false` in every run). 80 sends + 60 s at rest. Prediction
`s100/notes-m55.txt` before the first run. Tools on `trial/100`:
`series-100-m55.sh`, `run-m55.sh`, `reduce-m55.mjs`; output
`s100/m55-reduced.txt`. Every verify as the arm says (slides started 82+83,
skipped 82+83, or paused and adopted 165).

**Result** (text median, mean of two run medians, min–max; W and CPU at rest):

| client | none | off | step | step − none | step − off |
|---|---|---|---|---|---|
| Chromium (S3) | 28.3 (27.7–29.0) | 14.5 (14.3–14.7) | **14.4** (13.6–15.2) | **−13.9, different** | −0.1, level |
| default Firefox (W) | 34.3 (34.1–34.5) | 28.7 (27.8–29.6) | 30.2 (27.7–32.7) | −4.1, level by r9 | +1.5, level |
| Firefox `frame_rate` 0 (W) | 9.3 (9.0–9.6) | 7.7 (7.6–7.9) | 11.9 (11.7–12.0) | **+2.5, different** | +4.1, different |

Controls (one run, `still`, other layout and send rate): Chromium 14.3,
default Firefox 11.5, `frame_rate` 0 11.8. Watts at rest level in every arm
(2.1–2.7 W). Sends phase under `frame_rate` 0: none 13.1–13.5 W / 57–58 %,
off 17.0–17.6 W / 79–84 % (unexplained), step 8.2–8.7 W / 38–40 %.

**Prediction against the result.** Held: Chromium none 28 (28–40), off
14.5 (13–17), step 14.4 (16–21: better than predicted, no BeginFrame tail
seen); default Firefox none 34 (22–32: higher) and step little gain.
Missed: default Firefox `off` 28.7 (predicted 13–18): the pane's own update
28–41 ms before the text keeps the compositor observing; `frame_rate` 0
step **worse** (predicted level).

**Reading.** In Chromium the slides hold the text the full M50 amount and
the 20 Hz steps take it all back. In default Firefox the kill's own update
already holds the text; the slides add ≈ 5.6 ms and the steps take back an
uncertain part. Under `frame_rate` 0 the steps cost 2.5 ms (rule: no
browser 1 ms or more worse), so a fix in every browser fails the rules.
Proposed: step only outside Gecko (method review r20 before any build).

### M55b, 2026-12-08 11:19–12:19: the slide steps in Blink, the final series (goal 1)

**Builds.** A `s100/dist-m100` = `bench/100-main` 2e94c0f6 (main 881ebbb8 +
the M55 bench tools + the M55b tools); B `s100/dist-f100` = `bench/100-feat`
2a8802a7 (`feat/100-stats-step` on 881ebbb8 + the same three commits,
identical `git patch-id`). `git diff A B -- src` is the fix only
(`stats-pane.ts`, `core/engine.ts`, `core/quiet-page.ts`). The fix
(after review r20 and code review r21): the two slides handed to the quiet
page's 20 Hz steps in Blink only (`isBlink()`: Client Hints brand
`Chromium`, else the user agent), ADR 0200. Port 5511, `balanced`, mains,
`LockedHint=no`, Hyprland idle 0.1–0.3 % before and after every block.
ABBA by build (main, feat, feat, main), clients shuffled. Chromium stats
4 a side and still 2; default Firefox and `frame_rate` 0 stats 2 a side
(the code path there is identical to main: r21). Prediction
`s100/notes-m55b.txt` before the first run. Verify without trial code:
`__wcQuiet.adopts()`, a probe kill after the rest phase with
`getAnimations()` 570 ms later. Every run as expected except one: in
`m55b-main-r1` default Firefox the probe kill was not counted before the
end verify (83 of 84; no measured figure touched).

**Result** (text median, mean of run medians, min–max; feat − main by r9):

| client, state | main | feat | feat − main | slow tenth | W rest / sends |
|---|---|---|---|---|---|
| Chromium stats (4) | 29.2 (28.5–30.0) | **15.2** (14.3–15.9) | **−14.1, different** | 47.4 → 34.8 (−12.6) | +0.11 / −0.10 W |
| Chromium still (2) | 14.0 | 14.3 | +0.3, level | −0.8 | −0.19 / +0.14 |
| default Firefox stats (2) | 33.6 | 33.5 | −0.1, level | +0.2 | +0.13 / −0.04 |
| Firefox `frame_rate` 0 stats (2) | 8.7 | 9.1 | +0.4, level | −0.8 | −0.10 / −0.31 |

Prediction held in every cell (Chromium B − A ≈ −14; Gecko level).
By the rules: faster in Chromium beyond r9, no browser 1 ms or more worse,
Chromium's slow tenth 12.6 ms better, watts level. Method review r23 next.

### M56, 2026-12-08 12:22–13:47: movers M53 missed (goal 2)

**Inventory first** (`notes/research/latency/movers-100.md`, read-only,
from `src` at b9fbee79): 66 movers. M53 missed the weather's GMCP-driven
modules (the resting/sleeping vignette at 12 Hz even indoors and by day,
fog at 12 Hz, stun/blood, the indoor/outdoor crossfade, lightning from a
text line), map frames on every move and HP change (tokens and HP arcs on
by default), several 1 Hz writers, the Enter MUME mask sweep (main thread),
Firefox's overlay scrollbar (below), and six infinite loops that spin
under `frame_rate` 0 outside play (the import bar, the account and
key-capture pulses, the replay poster ring, the Spotlights reel, `#perf`).
Ranked by likely cost in play: vignette, map frames, fog.

**The Statistics list's scrollbar** (r20 F3, found by the M56 bench agent):
each kill's `toBottom()` writes `scrollTop` on `.wc-st-scroll`
(`scrollbar-width: thin`, a visible thumb), so Firefox's GTK overlay
scrollbar shows and fades: ≈ 400 ms of 60 Hz repaints (as fast as possible
under `frame_rate` 0). Gone with `widget.gtk.overlay-scrollbars.enabled`
false. Real play: any kill with the pane shown and its list overflowing.
It is part of M55's `off` 28.7 ms in default Firefox. The output pane
already avoids this (ADR 0044 rule 2: a transparent thumb while pinned):
M58 measures the same pattern for the list.

**Set-up.** One build `s100/dist-t100b` (`trial/100` df982a6b: the bench's
`WC_POSITION`, `WC_FOG`, `WC_HP_FIGHT`; trial flags `rest-fps:N`,
`fog-fps:N`, `map-hp:off`), port 5511, `balanced`, mains, `LockedHint=no`,
Hyprland idle 0.0–0.2 % before and after every block. Blocks none, trial,
trial, none; 40 runs; 80 sends + 60 s at rest. States indoors by day,
weather on: `stand` (control), `rest`, `sleep`, `fog` (indoors: outdoors
the day's birds put the sky at 60 Hz), `fight` (an HP change every reply,
the map shown, weather off). Prediction `s100/notes-m56.txt` before the
first run. Every verify as its arm (body 12 Hz or 3 Hz, page path or
placeholders as expected, map frames 1 per reply or 0).

**Result** (text median, mean of two run medians; W and CPU at rest):

| client, state | none | trial arm | trial − none | over `stand` (none) |
|---|---|---|---|---|
| default Firefox stand | 11.9, 2.2 W, 2 % | – | – | – |
| default Firefox rest | 19.4 (17.6–21.1), 8.1 W, 39 % | rest 3 Hz: **15.3**, 4.3 W, 12 % | **−4.1 different**, −3.8 W, −28 % | +7.5, +5.9 W |
| default Firefox sleep | 16.9, 8.0 W, 40 % | 3 Hz: 15.2, 4.3 W | −1.6 level, −3.7 W | +5.0 |
| default Firefox fog | 19.5, 6.9 W, 33 % | fog 4 Hz: 19.6, 4.5 W | +0.1 level, −2.4 W | +7.6 |
| default Firefox fight | 13.7 | map-hp off: 12.8 | −0.9 level (slow tenth −6.3) | +1.8 |
| `frame_rate` 0 rest | 11.3, 7.95 W, 37 % | 3 Hz: 12.0, 4.25 W, 11 % | +0.7 level, −3.7 W | – |
| Chromium stand | 13.5, 2.6 W | – | – | – |
| Chromium rest | 15.7, 4.8 W, 25 % | 3 Hz (page path): 14.1, 3.5 W | −1.7 different, **slow tenth +6.2** | +2.2, +2.2 W |
| Chromium sleep | 15.4, 4.9 W | 3 Hz: 14.0 | −1.3, slow tenth +3.1 | +1.9 |
| Chromium fog | 14.2, 4.0 W | 4 Hz: 13.3, 3.1 W | −0.9 level, −0.8 W | +0.7 |
| Chromium fight | 15.0 | 14.4 | −0.6 level | – |

**Prediction against the result.** Held: Firefox rest/sleep held like the
night sky (19.4 / 16.9 against 19–23), rest 3 Hz 15.3 (12–15: at the top),
fog none 19.5, map frames small, Chromium rest/fog near level, watts lower
with the slower arms. Missed: fog at 4 Hz gains nothing in default Firefox
(predicted 13–16), and the vignette's watts (+6 W, 39 % of a core) were
much larger than expected.

**Reading.** The resting vignette is the most expensive mover found in
default play for Firefox: 6 W and 0.4 of a core at rest, +7.5 ms on the
text, indoors or out, whenever the character rests. At 3 Hz its per-step
change stays within one 8-bit level (`notes/research/latency/vignette-steps-100.md`:
0.94 levels at most; at 12 Hz 110 of 130 frames repaint an identical
picture), so the slower rate is invisible per step, at the same tempo once
the time step is real (r24 F2); sleeping at 3 Hz steps 4 levels
in bright corners (visible: not built). In Chromium the 3 Hz arm moves the
vignette to the page path and the slow tenth rises 6.2 ms (rule: at most
2): Gecko only. Fog at 4 Hz saves watts but not text and changes the
drift's look: a proposal. Map frames: nothing. Proposed build: the
resting-only vignette at 3 Hz in Gecko (method review r24 first, then the
final series M56b).

### M56b, 2026-12-08 14:52–16:07: the resting vignette at 3 Hz in Gecko, the final series (goal 2)

**Builds.** A `s100/dist-mv100` = `bench/100-vmain` 954bcfae (main + the M56
bench tools); B `s100/dist-fv100` = `bench/100-vfeat` c22f7c84
(`feat/100-rest-vignette` + the same tools). `git diff A B -- src` is the
fix only: the body module asks for 3 Hz in Gecko (`env.cpu`) when the
character only rests (no sleep, stun, blood or dying), with a real 3 Hz
step (`realStep`, `DT_MAX_STILL`) so the breathing keeps its tempo; ADR
0201 (Proposed). Port 5515, `balanced`, mains, `LockedHint=no`, Hyprland
idle 0.0–0.2 % before and after every block. ABBA by build (main, feat,
feat, main), clients shuffled; default Firefox rest 6 a side, `frame_rate`
0 rest 4, Chromium rest, stand and sleep 2. Prediction `s100/notes-m56b.txt`
before the first run. Every verify as its build (body 12 Hz on main, 3 Hz on
feat at rest, sleep 12 Hz on both; body clock 1.00 per wall second on both;
the page path in Gecko, placeholders in Chromium). The only check lines are
the `stand` runs' "weather path null→page": at stand the worker had drawn
no frame yet at the first check (≈ 15 s in), so no path was known; by the
end 4 frames, all on the page path, as wanted (r26 F3). Work in the
`feat-100-report` worktree (a checkout at 14:53, edits and two commits until
15:04) ran during block `main-r1`, against the lock: it can only have made
main faster (its two runs are main's lowest), not flattered the fix;
without them −4.2 and +0.6 (r26 F4).

**Result** (text median, mean of run medians, min–max; feat − main by r9;
W and CPU at rest):

| client, state | main | feat | feat − main | slow tenth | W / CPU at rest |
|---|---|---|---|---|---|
| default Firefox rest (6) | 18.2 (17.0–19.0), 8.13 W, 39 % | **14.2** (13.4–15.1), 4.34 W, 11 % | **−4.0, different** | 32.6 → 30.9 | **−3.8 W, −28 %** |
| default Firefox stand (2) | 11.8 | 11.9 | 0.0, level | +0.7 | −0.06 W |
| default Firefox sleep (2) | 17.9 | 18.4 | +0.5, level | +0.7 | +0.24 W |
| Firefox `frame_rate` 0 rest (4) | 11.1 (10.3–11.8), 7.81 W, 36 % | 11.9 (11.8–12.2), 4.01 W, 11 % | +0.8, level | +0.3 | **−3.8 W, −26 %** |
| Firefox `frame_rate` 0 stand (2) | 11.9 | 11.8 | −0.2, level | +0.7 | −0.23 W |
| Chromium rest (2) | 15.6 | 15.5 | −0.1, level | 20.7 → 22.3 (+1.6) | −0.10 W |

**Prediction against the result.** Held in direction and size in every
cell, with two small misses in the fix's favour (r26 F6): feat's 14.2 just
under the predicted 14.5–17, and the tails a little better rather than
level. Default Firefox rest −4.0 (predicted −3 to −4, different), watts
−3.8 (−3.5 to −4), CPU −28 points (about −25); stand and sleep level; `frame_rate` 0 rest +0.8
(predicted level, maybe +0.5 to +1 from the busy-machine effect, r20 F5),
watts −3.8; Chromium level (an identical code path there).

**By the rules.** Faster in default Firefox beyond r9; no browser 1 ms or
more worse (`frame_rate` 0 +0.8, level, at the still page's floor: feat's 11.9
equals `stand` beside it, 11.8–11.9, while main's 11.1 sits below it, the
busier machine writing the reply sooner, as in M58; r26 F5); Chromium's slow tenth +1.6 on an identical code path (within
2); watts 3.8 W lower at rest in both Gecko modes. Invisible: at 3 Hz each
step stays within one 8-bit level (`vignette-steps-100.md`), at the same
tempo. Method review r26 (`review/r26-method-m56b.md`): PASS with notes,
nothing stops the merge; F6–F7 applied. **Built:** `feat/100-rest-vignette`
rebased on main, its `src` patch-id equal to the measured build's, merged
(830322ca); ADR 0201 Accepted.

### M57, 2026-12-08 16:07–16:58: `unobserve-count` 0 on top of `frame_rate` 0 (goal 3)

**Set-up.** One build `s100/dist-q100` (`bench/100-m57` 8325871c: main +
stage 99's bench hooks), port 5513, `balanced`, mains, `LockedHint=no`,
Hyprland idle 0.0–0.2 % before and after every block. The arm is the pref:
A `layout.frame_rate` 0 alone, B the same plus
`gfx.vsync.compositor.unobserve-count` 0 (`user.js`, checked per run).
ABBA by arm, states shuffled; still, pulse (a spell timer), night and
cloudy (the weather on), three runs a side. Prediction `s100/notes-m57.txt`
(09:20, before any run): level everywhere, since under `frame_rate` 0 the
compositor does not run on the vsync loop and the pref has nothing to act
on. Every run as expected (no check lines).

| state | A `frame_rate` 0 | B + `unobserve-count` 0 | B − A | W at rest A → B |
|---|---|---|---|---|
| still | 11.8 (11.5–12.1) | 11.8 (11.6–12.0) | +0.1, level | 2.46 → 2.37 |
| pulse | 12.2 | 12.1 | −0.1, level | 4.37 → 4.33 |
| night | 11.9 | 11.6 | −0.3, level | 6.46 → 6.88 (one run 7.26) |
| cloudy | 11.5 | 11.3 | −0.2, level | 6.66 → 6.61 |

**Prediction against the result.** Held: every state level by r9 (all
|B − A| ≤ 0.3 ms, the spreads overlap), CPU level. One miss on watts:
night +0.42 W against the predicted |ΔW| < 0.3, from one B run (7.26 W; the
other two 6.61 and 6.77 against A's 6.41–6.50). **Verdict:** the pref adds
nothing on top of `frame_rate` 0. About names only `layout.frame_rate`;
`unobserve-count` stays in the report.

### M58, 2026-12-08 14:00–14:49: the Statistics list's scrollbar (goal 2)

**Set-up.** One build `s100/dist-s100` (`trial/100s` 720e96d4 = main's slide
fix + the trial flag `st-bar`), port 5514, `balanced`, mains,
`LockedHint=no`, Hyprland idle 0.0–0.3 % before and after every block.
Three blocks, arms shuffled within each; the M55b stats state with 30
warm-up kills so the list overflows from the first send; 80 sends + 30 s
at rest. Arms: `none` (main), `hide` (`scrollbar-width: none` on the list
while it follows the kills, its thin thumb back when scrolled up) and
`nobar` (Firefox's `widget.gtk.overlay-scrollbars.enabled` false, the
ceiling). The output pane's pattern (a transparent thumb while pinned,
ADR 0044) was tried first and failed in the smoke: Firefox repaints the
fade at 60 Hz with a transparent thumb too. Prediction `s100/notes-m58.txt`
before the first run. "Episodes": repaint bursts at the list's scrollbar
strip after a kill.

| client | none | hide | nobar | hide − none | sends phase W none → hide |
|---|---|---|---|---|---|
| default Firefox (3) | 31.4 (31.0–31.7), ep 0.27 a kill | 33.9 (33.4–34.5), ep 0 | 34.7, ep 0 | **+2.5, different** | 4.06–4.07 → 3.92–3.94 W (level; one `none` run read 31.65 W, see below) |
| Firefox `frame_rate` 0 (2) | 9.3, ep 0.62 (234 commits a kill) | 11.0, ep 0 | – | **+1.7, different** | 15.8 → 10.0 W, 67 → 40 % |
| Chromium (1) | 13.8 | 13.6 | – | −0.3 | level |

**Prediction against the result.** Held: the bursts gone with `hide` and
`nobar`, Chromium level, watts lower. Missed: the text is **slower**
without the bursts in both Gecko modes (predicted faster in default
Firefox). As r20 F5: with the bursts the machine is busier and the reply
is written sooner; without them it waits on the compositor's next vsync as
before (the pane's own update ≈ 30 ms before the text keeps it observing).

**Verdict by the rules.** A change that only saves watts must not cost the
text anything measurable: `hide` costs 1.7–2.5 ms. **Not built.** The
watts are real under `frame_rate` 0 (15.8 → 10.0 W in the sends phase,
both runs, while kills come every 1–1.5 s, the list overflowing, overlay
scrollbars on: GTK's default); in default Firefox they are level (≈ 0.1 W:
the reducer's mean of 13.3 W rests on one run, `m58-r1` none, whose sends
phase read 31.65 W at 16 % CPU, a counter artefact like M52's; the other
two read 4.06 and 4.07). The bench's kill rate is far above play's. A proposal for the owner: hide the
Statistics list's scrollbar while it follows new kills (as the other panes
hide theirs), trading ≈ 2 ms on text that arrives just after a kill for
the watts under instant paint.

### Cleanup, 2026-12-08 17:10

Reviewed first: every stage 100 worktree clean (no untracked files beside
the `node_modules` link). The bench tools on the trial and bench branches
moved to `main` first (7ff9bd6f: the M55–M58 runners, series and
reducers; `commit-bench.mjs` with both forks' options, M56's `WC_POSITION`
/ `WC_FOG` / `WC_HP_FIGHT` and M55b/M58's `WC_KILL_PROBE` / `WC_KILL_WARM`,
`node --check` clean). Every unmerged tip kept as a local tag (not
pushed), since this file cites their hashes: `archive/trial-100`,
`archive/trial-100s`, `archive/bench-100-main`, `archive/bench-100-feat`,
`archive/bench-100-vmain`, `archive/bench-100-vfeat`,
`archive/bench-100-m57`. Removed (worktree and branch): those seven, and
the merged `feat/100-stats-step` and `feat/100-rest-vignette`. The
runners name the old worktree paths; check out the tag to rerun one.
Stage 99's branches stay as stage 99 left them. `feat/100-report` was
removed after its merge (995e5980).

### Report and About, and the final checks, 2026-12-08 17:00–18:10

About's Response time rewritten to the owner's brief and the report
regenerated (`--final`, `--check --final` clean, every stage 100 fact
filled; facts in `notes/research/latency/page/facts-100.json`). Review
r27 (`review/r27-report-about.md`): PASS with notes; applied F1 (the parity
with tt++ and Mudlet holds in the performance mode: said so), F2 (one
sentence on every client's tail), F3 (`0` and `-1` as code: About's
old-style figures drew "o" and "-ı"), F4 (Chromium's still page "a few
milliseconds after" instant paint, 2.2–2.7 ms), F11 (stale lines); F6,
F7, F9, F10, F12 left as notes. Merged 995e5980. Then on `main`, alone:
`tsc` (app and worker) clean; unit 6927 passed; full e2e at 5 workers
(port 5541) 2414 passed, 6 failed, all six passed rerun alone (10 of 10:
`looks-own`, `quiet-page` ×2 projects, `start-sky-clock`, `account-pages`,
`phone-community-page`; load, not regressions); screenshots restored.

### Screenshots (goal 4)

About at Response time, and the regenerated report (Chromium, taken by a
throwaway spec on its own port; review r27 F5):

![About, Response time](img/100-about.png)
![The report, top](img/100-report-top.png)
![The report, text while things move and everything else that moves](img/100-report-moving.png)
![The report, instant paint and Chromium](img/100-report-tips.png)
![The report on a phone](img/100-report-phone.png)

## Test guide (owner)

What changed on `main` (nothing released, pushed or published). **Restart
the 5173 dev server first**: it keeps the version it was started with.

1. **The Statistics pane in Chromium** (ADR 0200; M55, M55b). With the
   pane shown, a kill's card and row now slide in twenty steps a second in
   Chromium (Firefox keeps the browser's own smooth slide). A reply that
   arrives while they slide came about 29 ms after it arrived; now about
   15 ms, as on a still page (slowest tenth 47 → 35 ms; watts level).
   Look: kill something with Statistics shown in Chromium. Does the slide
   still look right?
2. **A resting character in Firefox** (ADR 0201; M56, M56b). The faint
   breathing darkness at the screen's edges while you rest moves in three
   steps a second in Firefox instead of twelve: each step stays within one
   brightness level, and the breath keeps its 5.5 s. Firefox as installed:
   text while resting 18.2 → 14.2 ms (standing 11.8), 3.8 W less at rest
   and about a quarter of a core; with instant paint the text level (11.1
   → 11.9, the still page's floor) and the same watts saved. Chromium and
   sleeping unchanged. Look: `rest` in Firefox, indoors and out: does the
   vignette still breathe smoothly?
3. **About → Response time** rewritten (screenshot above), and the report
   (`latency.html`) regenerated with this stage's figures and a new part
   "Everything else that moves". Read both: is the tone right, and is
   anything said that you would not say?
4. **Nothing else changed in how things look.** The proposals below are
   not built.

Feedback wanted: points 1–3, and a yes or no on each proposal.

## Proposals for the owner (not built)

1. **The Statistics list's scrollbar** (M58). Hide it while the list
   follows new kills, as the other panes do. Saves 5.8 W under instant
   paint while kills come every second or so (far more often than in
   play), but the text after a kill comes 1.7–2.5 ms later. Recommended:
   no.
2. **Fog at 4 frames a second** (M56). Saves 2.4 W in Firefox, no time,
   and the drift would look different. Recommended: no.
3. **The sleeping vignette at 6 Hz** (ADR 0201). At 3 Hz it would flicker
   (4 levels a step); 6 Hz is about 2 levels, a taste question.
4. **The day sky's tempo at 3 Hz** (ADR 0201's finding). A settled day
   sky at 3 frames a second runs its life (tufts, the sun's ray pulse) at
   75 % of the designed tempo; one line would give it its designed tempo,
   a third faster than you have seen it.
5. **Six endless animations outside play under instant paint**
   (`movers-100.md`): the import bar, the account "working" pulse, the
   key-capture dot, the replay poster's ring, a playing Spotlights reel
   and `#perf`. Under instant paint they repaint as fast as the machine
   can while shown (watts, not text during play). They could step at
   20 Hz like the pulse; a small change of look.
6. **Small leftovers** (r22 F13, F16): `__wcQuiet.tests()` / `mode()` and
   the constant `data-wc-quiet-clock` could go when the bench next
   changes; the balloons' power sentence in the report could use its own
   series' baseline (about 12–14 W more than with none).

## Feedback (owner, 2026-12-08)

Test guide:

1. The Statistics pane in Chromium: OK.
2. The resting vignette: resting and sleeping make the weather fade a
   little at the edges. Not something the owner had noticed before, and it
   feels unnecessary: **remove the resting and sleeping vignette
   entirely.** Asked: the body module's other edge effects (stun, blood,
   the heartbeat wash near death) **stay** as they are.
3. About and the report: OK.

Proposals:

1. The Statistics list's scrollbar hidden: **no**.
2. Fog at 4 Hz: **no**.
3. The sleeping vignette at 6 Hz: moot, both vignettes go (point 2).
4. The day sky's tempo at 3 Hz: **no change**; nothing looks wrong as it
   is (ADR 0201's finding stays a finding).
5. The six endless animations outside play: **step them**.
6. Small leftovers: **as recommended** (`__wcQuiet.tests()` / `mode()`
   and `data-wc-quiet-clock` dropped; the balloons' power sentence against
   its own series' baseline).

Other: **in Firefox, with and without instant paint, clouds in the
cockpit's sky flicker clearly** (asked: their brightness blinks, it is not
the drift that jerks). Chromium looks OK.

All of it is stage 101.
