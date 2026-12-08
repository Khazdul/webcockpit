# Stage 100: the last latency pass

Status: In progress (2026-12-08). Follows stage 99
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

- [ ] Session plan written in the trial log
- [ ] Goal 1: bench state for the slide-ins, screen series (M55), fix built if it holds (final series M55b, review, ADR, tests, merge)
- [ ] Goal 2: inventory of everything that moves (M56); measured where it may hold the text
- [ ] Goal 3: independent review of stages 93–100 (r2x); invisible fixes; `unobserve-count` on top of `frame_rate` 0 (M57)
- [ ] Goal 4: About rewritten, report regenerated, both reviewed, screenshots
- [ ] Full e2e at 5 workers alone, failures rerun alone, screenshots restored
- [ ] Test guide, session log, stage 100 branches cleaned up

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
