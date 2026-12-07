# Stage 98: loaded clients, and the last ideas tried

Status: Planned (2026-12-07). Follows stage 97
(`97-smooth-balloons-and-a-quiet-page.md`). Its method, tools, reviews
(r8, r9), bench and **decision rules** apply unchanged, except where the
owner's answers below say otherwise.

A long unattended session, like stage 97's night. It must end with
something the owner can try on 5173: what was built, merged on `main`,
with a test guide. No questions during the run; decide by the rules.

## Goal

1. **Loaded clients (the owner, 2026-12-07).** Today tt++ and Mudlet run
   bare, while MUME Cockpit is a fully configured client: built-in
   triggers, aliases, highlights, the panes' parsers, GMCP handling and a
   log of everything. Measure what tt++ and Mudlet read with a
   comparable load. Not an exact mirror of MUME Cockpit, but about the
   same amount and kinds of work per line.
   - **First, count** what MUME Cockpit does per incoming line and per
     command (built-in triggers and their patterns, aliases, highlights/
     substitutions, GMCP packages handled, what is logged and how). Write
     the inventory (counts by kind, with `file:line`) in the trial log.
   - **Three loaded clients**, each through MMapper like today's rows:
     - **tt++, synthetic profile** in kitty: about the same number of
       actions (regex triggers), aliases, substitutions/highlights,
       GMCP/`#event` handlers, and `#log` on. Patterns realistic for MUME
       (prompts, vitals, combat lines, comm channels), not trivial ones that
       never match. Kept in `notes/research/latency/loaded/tt/`.
     - **Mudlet, synthetic profile** (Mudlet 5.1.2, its own Xwayland as
       README §5–6): the same counts as Lua/regex triggers, aliases, GMCP
       event handlers, logging on. Kept in `notes/research/latency/loaded/mudlet/`.
     - **The owner's real Cockpit** (`/home/ole/MUME`: tt++ + Lua + tmux),
       as its own row: started the way its README says, pointed at the
       bench through MMapper. **Read-only:** never modify anything under
       `/home/ole/MUME`; if it needs a different host/port, use an
       override outside it (environment, a wrapper, a copied config in the
       scratch/cache). Note that it is a different pipeline (tmux).
   - **Measure** on `performance` (and `balanced` if time allows): the
     loaded clients beside today's bare ones and Firefox instant paint,
     unprompted and typed, two runs a state, ABBA, the method's rules.
   - **In the chart** if it makes a difference: a loaded row joins the
     main chart when it differs from its bare row by at least 1 ms and more
     than either's run spread (r9's rule), in median or slow tenth.
     Otherwise one line in the report: "with a comparable load tt++ and
     Mudlet read the same".
2. **Build the two quiet-page fixes (the owner: build on `main`).** M40:
   under instant paint a pulsing spell timer and group-mates' bars sliding
   in a fight burn about 45 W each. Step them by a timer, **only in 'asap'**
   (the ADR 0196 machinery; default Firefox and Chromium unchanged):
   - the pulse at 20 Hz (r8 F5: steps up to 0.086 opacity; 30 Hz if a
     frame-by-frame look shows steps);
   - the group bars at 20 Hz.
   Measured in a final series on two builds that differ only by the
   change, reviewed, ADR, unit and e2e tests. The owner checks by eye on
   5173 afterwards and may ask for a rollback. Also check, before building,
   any other transition that runs often in play under 'asap' (stage 97's
   inventory lists them).
3. **The balloons' timer, made even** (lead 1's trials, never measured):
   on `balanced` the ADR 0196 timer read 12–18 % uneven pictures against
   under 1 % for the compositor flight (M38). Try `bal-parts` (the flight
   left on the compositor, only the rig's parts stepped), `bal-step:MS`
   (the timer at the measured paint rate), `bal-snap` (steps snapped to
   whole frames), on `trial/97`. Build the one that is as even as the
   compositor flight and keeps most of the saving.
   - **The recorder must be fixed first:** stage 97's moving capture
     regions piled up Hyprland screencopy sessions (one per region, never
     freed) and degraded the compositor. Capture a fixed region (or a
     coarse grid of fixed regions), one recorder process per block.
     Check Hyprland's idle CPU before and after every block
     (`/proc/<pid>/stat`, 10 s; normal about 1 %). If it climbs, stop:
     the cure is stage 97's (a headless output, eDP-1 disabled and
     re-enabled with its rule from `hyprmoncfg-monitors.lua`, the headless
     output removed).
   - Also make the 'asap' test more reliable (M38: it missed in 1 of 5
     `balanced` runs and in 3 of 4 in the first try; the saving is then
     lost for the session).
   - No battery runs. The owner's ten-second check on battery stays in the
     test guide.
4. **Other ideas, if time is left**, in this order:
   - instant paint's slow tenth at night (10.4 against 7.3 with the
     weather off, M41): where the late tenth comes from;
   - stage 97's lead 4: the balloons' watts in default Firefox
     (invisible only);
   - default Firefox: a pulsing timer holds the text at 29–31 ms (M40),
     like the balloons; whether stepping helps there too;
   - open leads in `notes/research/latency/webcockpit-ideas.md` that are
     still open (lead 23, the typed command in default Firefox).
5. **The report and About** regenerated from the new data
   (`build-latency-page.mjs`; its claims check and r9's rule): the loaded
   rows if they qualify, the quiet page's watts if the fixes are built.
   A method reviewer reads the claims before it is final. **Nothing
   published.**

## Decided by the owner (2026-12-07), not to be reopened

- tt++ loaded: **both** a synthetic profile in kitty and the owner's real
  Cockpit (tt++ + tmux) as its own row; Cockpit read-only.
- The quiet-page fixes: **built on `main`** if measurement and review
  hold, in 'asap' only; the owner checks by eye and may roll back.
- **Unattended, the same rules as stage 97.** No battery runs.
- Everything stages 96 and 97 list.

## Method

As stage 97. Final series on two builds that differ only by the change.
An independent method reviewer (r10, r11, …) before anything is called an
improvement or goes into the report. Agents measure one at a time; light
reading may run beside a series, builds and tests may not. Never port
5173; the e2e config defaults to 5173, so always set `WC_E2E_PORT`.
Nothing pushed. Wait loops wait on a PID. Profile restored to `balanced`
(trap). Every headed block notes `BAT*/status`, `LockedHint`, the profile,
and Hyprland's idle CPU.

## Tasks

- [ ] MUME Cockpit's load counted (inventory)
- [ ] tt++ synthetic profile, Mudlet synthetic profile, Cockpit's start against the bench
- [ ] Loaded-client series; verdict per row (r10)
- [ ] Quiet-page fixes: trial, final series, review, built (ADR, tests), merged
- [ ] Balloons: recorder fixed, trials measured, the 'asap' test made reliable; built if one holds
- [ ] Further ideas (as time allows)
- [ ] Report and About regenerated; reviewed
- [ ] Full e2e, test guide, session log

## Trial log

### Session plan, 2026-12-07 09:00 (unattended)

Machine at start: mains (`Full`), profile `balanced`, governor
`powersave` (no governor block), `LockedHint=no`, no Firefox running,
Hyprland idle 1.5 % of a core, the owner's 5173 untouched.

1. **Preparation, in parallel (no measurement running):**
   (a) MUME Cockpit's load counted (read-only), the synthetic tt++ and
   Mudlet profiles written from it, Cockpit's start against the bench
   through a wrapper outside `/home/ole/MUME`, each smoke-tested;
   (b) the quiet-page fixes built on `feat/98-quiet-page` (pulse and
   group fills stepped at 20 Hz in 'asap' only), with the other 'asap'
   transitions checked, unit tests; (c) the glass recorder remade with
   fixed capture regions on `trial/98`, and the 'asap' test's misses
   studied.
2. **Series, one at a time, the machine at rest:** M42 the loaded
   clients (`performance`, ABBA, two runs a state); M43 the quiet page
   on two builds that differ only by the change (`frame_rate` 0,
   default Firefox and Chromium as controls); M44 the balloons' timer
   trials with the fixed recorder (`balanced`), Hyprland's idle CPU
   checked around every block.
3. **Reviews** (r10: M42 and M43; r11: M44), read-only, beside the next
   series. Build and merge what passes (ADR, unit, e2e).
4. **Further ideas** in the stage's order as time allows.
5. **Report and About regenerated**, reviewed (r12); full e2e at 5
   workers alone; test guide; session log.

## Test guide (owner)

## Feedback
