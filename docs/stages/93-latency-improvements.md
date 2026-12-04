# Stage 93: Improve the response time

**Status: In progress** (started 2026-12-04).

## Goal

Investigate the improvement paths found by the latency study
(`notes/research/latency/webcockpit-ideas.md`) and others that turn up,
and make WebCockpit show text sooner where it can. Nothing is called an
improvement before an independent method reviewer has read the data.

Start (still page, reply arrived → the picture with the text handed over,
typical / slowest tenth, README §7): tt++ in kitty 7.4 / 11.5 ms; Firefox
as installed 23–31 / 35; Chromium 14–22 / 20–35; Firefox with
`layout.frame_rate` 0 12–14 / 14–17.

Out of scope: `public/latency.html` and About's `RESPONSE TIME` section
(not published, not polished; probably rewritten when the numbers have
landed). Nothing is released or pushed without the owner's word.

## Method (fixed for the whole stage)

- **The scene:** still page (weather and caret blink off),
  `WC_GMCP=vitals`, unprompted text and, for the command path,
  `WC_LOOP=1 WC_DELAY=45 WC_JITTER=15`. 120 sends a run, 15 warm.
- **The number:** reply arrived → the commit whose damage covers
  `.wc-output` (`review/scripts/r5text.mjs`, rule T), never the first
  commit after the DOM mark. Median / p90.
- **Every hypothesis:** its prediction is written in the log below before
  the run; before and after on the same scene, at least two runs per state
  in alternating or shuffled order.
- **A trial switch counts only if the page says it is on:** the run's
  header carries `verify=` read back from the page.
- **Promising changes** are also measured on the default page (weather
  on), with kitty as the control in the same series.
- **Trials are temporary** (a trial branch, switches read from
  `localStorage`). What holds is built properly by a build agent with
  tests and an ADR. What does not hold is written here with its numbers.
- **The machine:** untouched, an empty workspace, mains, unlocked; no
  heavy work while measuring. The series script refuses to start
  otherwise, and saves and restores the screen brightness by value
  (`~/.cache/webcockpit-latency/brightness.saved`).
- **Tools:** `notes/research/latency/commit-bench.mjs`,
  `series-93-*.sh`; dumps in `~/.cache/webcockpit-latency/s93/`; the
  production build for the bench served on 5412. Never port 5173.

## Plan

| Block | What | Untouched time |
|---|---|---|
| Prep | Bench: a DOM mark from `.wc-output`, `verify=`, a profiler switch, pane switches, the series script; production build | none |
| M1 | Idea 9, steps 1–3: panes on, all off, one off at a time; Firefox, Firefox `frame_rate` 0; Chromium on/off; kitty. Both DOM marks in every run | about 45 min |
| M2 | Idea 9, step 4: Firefox Profiler on one reply (panes on and off) and on Enter → reply | about 15 min |
| M3 | Idea 9, step 5: the text flush in the message task, verified; then what M1 and M2 point at (panes a frame after the text, panes in the first paint, the scroll in the append's task) | about 60 min |
| M4 | Idea 12 (a compositor-only animation; weather on and off with the best change) and idea 6 (the Enter path) | about 45 min |
| M5 | Confirmation: what held, together, production build against today's; still page and default page; three browsers and kitty; both scenes | about 45 min |
| Review | An independent method reviewer reads data and conclusions | none |
| Build | A build agent builds what held, with tests and an ADR | none |
| M6 | The same scenes on the built change | about 20 min |

Ideas 1, 2, 4, 7 and 11 follow in the order the data gives.

## Tasks

- [ ] Prep: bench marks, verification, profiler, pane switches, series script
- [ ] M1: panes on / off / one at a time
- [ ] M2: Firefox Profiler
- [ ] M3: flush in the message task (verified) and follow-up trials
- [ ] M4: idea 12 and the Enter path
- [ ] M5: confirmation series
- [ ] Method review
- [ ] Build what held (tests, ADR)
- [ ] M6: final check
- [ ] `webcockpit-ideas.md` current; README section for stage 93

## Trial log

One entry per trial: date, hypothesis, prediction (written before the
run), states and runs, result (median / p90), verdict.

*(nothing measured yet)*

## Dead ends (do not try again)

| What | Numbers | Why it is closed |
|---|---|---|

## Test guide (owner)

Written when something has been built.

## Feedback
