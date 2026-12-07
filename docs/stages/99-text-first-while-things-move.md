# Stage 99: text first while things move

Status: Planned (2026-12-07). Follows stage 98
(`98-loaded-clients-and-the-last-ideas.md`). Its method, tools, reviews
(r8–r12), bench and stage 97's **decision rules** apply, except where the
owner's answers below say otherwise.

A long unattended session, like stages 97 and 98. It must end with
something the owner can try on 5173: what was built, merged on `main`,
with a test guide. No questions during the run; decide by the rules.

## Why (the owner, 2026-12-07)

"The whole idea of MUME Cockpit is that it is a fast client. Animations
are secondary ornaments." Focus is the text.

- Under instant paint (`layout.frame_rate` 0) Firefox paints as fast as
  it can while anything moves. The quiet page (ADR 0197) fixed the two
  states in play, but the owner finds the laptop **hot on the start menu**
  (probably the sky), and **balloons choppy and hot**. Neither the start
  page nor its sky under instant paint was ever measured (ADR 0197's
  inventory left the start page out).
- In default Firefox and Chromium, anything that moves holds the text
  back: Chromium mostly 42–62 ms (up to 70) against about 14 on a still
  page (balanced), default Firefox about 25–29. The owner: "sounds
  catastrophically bad". M46's stepping (one build, a trial flag) brought
  Chromium to about 20 ms; the owner wants lower still if it can be done.

## Goal

1. **The start page under instant paint.** Measure what draws the power
   (sky worker, the page path's frame copies, the placeholders, any CSS
   animation, the compositor), on `balanced` and `performance`, against
   default Firefox on the same page. Bring it down to about default
   Firefox's watts. An invisible fix is built by the normal rule (final
   series, review). A visible one (a lower sky rate, say) is built only if
   it stays within the look the owner approved (see decisions); otherwise
   a proposal with pictures.
2. **Balloons under instant paint: choose between visible options.** Five
   invisible variants failed (M38, M44, M47). Today's ADR 0196 timer runs
   at 60 Hz (`STEP_MS`), reads 4–14 % uneven pictures and about 25 W; the
   compositor flight is even but about 55 W. Owner: aim for 60 Hz if it
   gives enough; the balloons look unnatural more easily than other
   animations, so lower rates are a risk. Measure (watts, uneven pictures,
   the text) and record pictures/clips for the owner to choose from:
   - 60 Hz made even: the timer's steps locked to the screen's cadence
     (why it is uneven first: timer jitter against the 60 Hz scan-out);
   - 30 Hz (each picture held two scan-outs; may be more even than 60);
   - fewer moving parts at 60 Hz (the rig still, only the flight);
   - the compositor flight with a cap, if one exists.
   **Nothing built here without the owner's choice.** The test guide
   shows the options side by side with their figures.
3. **Text while things move, in every browser.** Stepping the pulse and
   the group fills in every mode (M46), built properly, and then lower:
   - **first explain** why Chromium holds the text 1–3 frames while any
     animation runs, and why default Firefox stays at about 25 ms under a
     stepped pulse when a still page gives 12. The cause decides the fix;
   - stepping at 20 Hz in every browser: final series on two builds
     (`balanced` and `performance`; default Firefox at least six runs a
     side, r8), a state with heavy text and a pulse together (does the
     pulse hitch?), review, build. If the asap test is then no longer
     needed for the quiet page, remove it there (the balloons keep theirs);
   - **below 20 ms:** try what the cause suggests, for example writes that
     never fall on the frame the text needs (steps placed just after a
     paint, or held while text arrives), or the stepped element moved to a
     layer that does not hold the main frame. Target: the still page's
     figure while things move;
   - the other continuous animations in vsync browsers: an inventory
     (balloons, sky placeholders, the start page) and, where they hold the
     text, the same treatment. The balloons in Chromium and default
     Firefox (about 28–30 ms while one flies): stepping them only if the
     owner's goal 2 choice allows it.
4. **Report and About** regenerated and reviewed (a new method review),
   screenshots. **About → Response time made short (the owner,
   2026-12-07):** a few concentrated sentences, no chart. What it must
   say: with Firefox and instant paint MUME Cockpit is on a par with
   Mudlet and tt++ (within a few ms); roughly what it costs to run
   without the setting (default Firefox, Chromium), in words a player
   understands (for example "about one screen picture later on a 60 Hz
   screen"); which settings help; a link to the report. The main chart
   lives in the report only, near its top (it is already there: check it
   stays first).
5. **Cleanup:** the trial, bench and docs worktrees and branches of
   stages 93–98 outside `main`. Review each branch's content before
   removing it; anything worth keeping (a script, a note) goes to `main`
   first. List what was removed in the trial log.

6. **powwow (the owner, 2026-12-07 evening, during the run).** Add
   powwow (<https://github.com/MUME/powwow>, a terminal client like tt++)
   to the client comparison with the same set-up as tt++ and Mudlet:
   built from source outside the repo, in kitty, through MMapper, bare
   and with a synthetic load like stage 98's (where powwow's language
   allows it), measured in the M41/M42 way (`performance` and
   `balanced`, ABBA, two runs a state, Firefox instant paint and bare
   tt++ in the same series as anchors), and a row in the report's main
   chart.

## Decided by the owner (2026-12-07), not to be reopened

- The pulse's 20 Hz steps under instant paint look fine: **kept**. The
  owner assumes the group fills look as good. (The Character card's bars
  have no slide by design: nothing to check.)
- **Text first; animations are ornaments.** A change that makes the text
  faster may change how an animation moves, within the approved look:
  steps of 20 Hz or more for the pulse and the bars. Anything coarser, or
  any change to another animation's look (sky, balloons), is a proposal
  with pictures, except where goal 1 or 2 says otherwise.
- Stepping in every browser: **yes**, if measurement and review hold.
- The balloons under instant paint: the owner chooses from measured
  options; prefer 60 Hz.
- The report's row label "MUME Cockpit for the terminal (tt++ + Lua +
  tmux)": **kept**.
- **Publishing:** after the owner has reviewed the report, as the last
  thing; not in this stage.
- Out of the stage: the shooting stars' lull, the balloons' watts in
  default Firefox, lead 23, the release (a short session after testing).
- **Unattended, the same rules as stages 97 and 98.** No battery runs.

## Method

As stage 98. Final series on two builds that differ only by the change.
An independent method reviewer (r13, r14, …) before anything is called an
improvement or goes into the report. Agents measure one at a time; light
reading may run beside a series, builds and tests may not. Never port
5173; always set `WC_E2E_PORT`. Nothing pushed or published. Wait loops
wait on a PID. Profile restored to `balanced` (trap). Every headed block
notes `BAT*/status`, `LockedHint`, the profile, and Hyprland's idle CPU.
Recorders capture one fixed region per block (stage 98's glass recorder);
check Hyprland's idle CPU before and after every block. Never touch
`/home/ole/MUME`. Firefox may be closed.

**Tools on `main` (brought from the stage 98 trial branches before the
stage):** the glass recorder with its fixed region and
`hypr-idle.sh` (`notes/research/balloons/pacing/glass/`, README there;
build `glass-cap` with `build.sh`), the bench's `WC_GROUP_HZ` (a fight's
Group.Update) and `WC_PHASE_FILE` (`commit-bench.mjs`), the M43–M47 series
and reductions (`notes/research/latency/series-98-*.sh`, `run-m4*.sh`,
`reduce-m4*.mjs`). The trial builds' `src` changes stay on their branches:
`trial/98q` holds `q-all` (stepping in every mode, the start of goal 3),
`trial/98` asap-v2, `trial/98b` the balloon variants. Keep those three
until goal 3 and goal 2 are done; the cleanup comes last.

## Tasks

- [ ] Session plan written in the trial log
- [ ] Start page under instant paint: measured, cause found, fixed or proposed
- [ ] Balloons under instant paint: why the 60 Hz timer is uneven; options measured, pictures for the owner
- [ ] Chromium's hold and default Firefox's 25 ms explained
- [ ] Stepping in every browser: final series, review, built, ADR, tests, merged
- [ ] Below 20 ms: trials, and built if one holds
- [ ] Inventory of other continuous animations in vsync browsers
- [ ] Report and About regenerated and reviewed
- [ ] Cleanup of old worktrees and branches
- [ ] Full e2e, test guide, session log

## Trial log

### Session plan, 2026-12-07 19:55 (unattended night)

Machine at start: mains (`Charging`), profile `balanced`, governor
`powersave`, `LockedHint=no`, no Firefox or Chromium running, Hyprland
idle 0.6 % on the empty workspace 9 (7–13 % on workspace 10 with this
session's terminal printing: the terminal, not a pile-up), `/tmp` 41 %,
the owner's 5173 untouched. Nothing measures in parallel; preparation
may.

1. **Preparation, in parallel (no measurement running):**
   (a) the start page under instant paint: an inventory of what moves
   there (sky worker, page path, placeholders, banner stars' 12 Hz
   timer, CSS), bench states for it on `trial/99`;
   (b) stepping in every browser built properly on `feat/99-step-all`
   (the `q-all` paths of `trial/98q` as the default, unit tests, ADR
   0198 draft; whether the quiet page still needs its asap test), code
   review r13;
   (c) the balloon options on `trial/99b` as flags (60 Hz locked to the
   screen's cadence, 30 Hz, the rig still at 60 Hz, the compositor
   flight with a cap if one exists), and why the 60 Hz timer is uneven.
2. **Series, one at a time, the machine at rest, in the goals' order:**
   M48 the start page (`balanced` and `performance`, instant paint
   against default Firefox; cause, then a fix if invisible); M49 the
   balloon options with the fixed-box recorder (watts, uneven pictures,
   the text; clips and stills for the owner); M50 the cause of
   Chromium's hold and default Firefox's 25 ms (traces, not only
   timings); M51 the final series of stepping everywhere (two builds,
   `balanced` and `performance`, default Firefox at least six runs a
   side, heavy text with a pulse); M52 below 20 ms (what M50's cause
   suggests); M53 the inventory of other continuous animations in vsync
   browsers.
3. **Reviews** (r14 method for M48/M51, r15 for M52 and the report),
   read-only, beside the next series. Build and merge what passes (ADR,
   unit, e2e).
4. **Report and About regenerated** (About → Response time short, no
   chart; the main chart first in the report), reviewed.
5. **Cleanup** of the stage 93–98 worktrees and branches (each reviewed
   first; anything worth keeping to `main`), listed here.
6. Full e2e at 5 workers alone, test guide, session log.

## Test guide (owner)

## Feedback
