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
