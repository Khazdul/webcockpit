# Code review r21: `feat/100-stats-step` (stage 100 M55, ADR 0200), 2026-12-08

- Reviewed: `git diff main...feat/100-stats-step`, branch head
  `159a7d39` (5780f65d feat, 159a7d39 docs), merge base on `main`
  `459ff01b`. Worktree `.claude/worktrees/feat-100-stats-step`.
- Read: `src/core/quiet-page.ts` (whole), `src/core/engine.ts`,
  `src/chrome/stats-pane.ts` (diff, `reducedMotion`, the row list), the
  three tests, ADR 0200, the ADR 0198 amendment, r20, ADR 0198's figure
  table, `src/main.ts`, `src/app/player-host.ts`, `src/app/app.ts` (the
  stats view mount).
- Run: `npx tsc --noEmit` clean; `vitest run tests/unit` 373 files /
  6429 tests passed (the three touched files: 44 passed). No browser,
  server, build or e2e.
- Also compared with the measured trial: `git diff 2fe22f88
  feat/100-stats-step -- src/core/quiet-page.ts` changes comments only
  (the `take` / `quietStep` code is the code M55 measured), and
  `git diff a605bd4a feat/100-stats-step -- src/chrome/stats-pane.ts` is
  the trial hooks (`slideKills`, `slideSkipped`, `slideStarted`) replaced
  by `slide()` with the same keyframes and options.

## Verdict: **PASS with notes**

The mechanism is correct for every case asked about, the Gecko path is
provably the same as `main`, and nothing leaks. There is no must-fix.
Three comment and ADR wordings go against r20 (F1, F2, F3) and should be
fixed before the merge. The rest are notes.

## Correctness walk-through (no finding unless marked)

- **Paused in the same task.** `animate()` leaves the animation
  play-pending with a hold time of 0, so `live()` is true and
  `currentTime` is 0. `take` calls `pause()` and then sets
  `currentTime = t`. Setting the current time while a pause is pending
  completes the pause at once (Web Animations, "silently set the current
  time"), so the animation is paused before the task ends and no
  compositor animation is ever started. This is the trial's code
  unchanged.
- **On the grid.** From rest (`tracked.size === 0 && !timer`) `last` and
  `next` are reset, so the grid starts at the take: steps at 50, 100 and
  150, and the finish at 200 (the unit test checks this). With a grid
  already running, `plan()` keeps the pending timer (the test checks the
  timer's `at`). The first step then advances by `t0 − last`, the whole
  step, so the slide ends 200 − x ms after it began, x in [0, 50).
  "150–200 ms" in the comment and the ADR is right. When an `adopt` pass
  is pending with nothing tracked, `soon()` has already reset the clock,
  and `take` correctly leaves it alone.
- **Finished at its end.** `step` finishes it when `to >= endTime` (finite,
  rate > 0) and deletes it from `tracked`. With timer jitter a 5th step
  can happen (199.x < 200), which still fits "4–5 pictures".
- **Cancelled, or `finish()` by the pane.** `playState` becomes `idle` or
  `finished`, `live()` is false, and the next step drops it. A second
  `quietStep` is a no-op through `tracked.has(a) || !live(a)`, also after
  the animation is done. If the pane calls `play()` on it, `step` sees
  `running`, pauses it at its own time and steps on.
- **Hidden page.** A finite animation taken while hidden is finished at
  once. An infinite one is tracked and paused, and `plan()` declines while
  hidden. If the page is hidden mid-slide, `onVis` finishes the finite
  ones. This matches ADR 0198 point 1 for the pulse and the fills.
- **Reduced motion.** Both call sites test `reducedMotion(doc)` before
  `slide()`, so nothing is created or handed over.
- **No quiet page / destroyed.** `current` is null and the animation stays
  as created. `destroy()` clears `current` only if it is itself, and plays
  the paused ones again, taken slides included.
- **A row removed mid-slide.** `row.remove()` with `rows.delete(i)` leaves
  the Web Animation alive on a detached element (no style-driven cancel
  for `animate()`). It is stepped and finished within 200 ms and then
  released. The same holds for the pane's own `root.remove()`.
- **A burst of kills.** At most two slides per update: the row only when
  `appended && added === 1`, the card only when `fresh && newKill`. A
  second card slide on the same element overrides the paused first one by
  composite order (both replace `transform` and `opacity`), the same as
  on `main`. `tracked` is bounded by the slides started in the last
  200 ms. Each `take` calls `plan()`, which returns while a timer is
  pending, so a burst adds no timers.
- **Memory.** An entry leaves `tracked` when it finishes (step or hide),
  when it is cancelled or finished from outside (next step), or at
  `destroy`. The only way to stay longer is an infinite animation, and
  the slides are finite. No leak.

## Gecko (and WebKit): the same code path as `main`

With `isBlink()` false, `slide(e, frames)` is `e.animate(frames, SLIDE)`.
That is the same keyframes (literal, built per call as before) and the
same options values (`{ duration: 200, easing: 'cubic-bezier(.2,.7,.2,1)' }`;
the shared object is never mutated, and `animate()` copies it). The
return value is discarded at both call sites, as before. The guards
before the call (`reducedMotion`, `typeof animate`) are unchanged.

The only new work is `stepSlides ??= isBlink()`, which reads
`navigator.userAgentData` (undefined in Gecko) and `navigator.userAgent`
once per page. That has no side effect. In `quiet-page.ts` the only
runtime change outside `take` is `current = page` and its reset in
`destroy`: no listener, timer or DOM write. `animate()` sends no
`animationstart` or `transitionrun`, so the existing listeners never saw
these animations and still do not. `adopts()` stays 0 for the slides in
Gecko, as the M55b verify expects.

## Findings

### F1 (should-fix) The slide lag is quoted as 26–48 ms; r20 F1 corrected it to 28–41

`docs/decisions/0200-the-statistics-slide-ins-stepped-in-blink.md:30`
says "the pane's update and both slides start 26–48 ms before the text".
r20 F1 recomputed the lag (the text's DOM mark minus the latest slide
start): run medians **28–41 ms**, p10–p90 23–51 ms, and it says to "quote
those". The stage file still has 26–48 too (lines 144, 169), but that is
outside this branch. **Change:** "start 28–41 ms before the text (run
medians; p10–p90 23–51)" in the ADR, and fix the stage file in the
closing docs commit.

### F2 (should-fix) The stats-pane comment says "costs 2.5 ms" without the mechanism

`src/chrome/stats-pane.ts:39-47`: "under `layout.frame_rate` 0 the text
2.5 ms later stepped". r20 F8 and F5: "Do not write 'costs 2.5 ms'
without the mechanism". Here the stepped text sits on the page's floor,
and the unstepped slides are a spin that carries the text out sooner.
"no gain proven by default" is also softer than r20 F4's "undetermined"
(not "no gain"). **Change:** "(Firefox: undetermined by default; under
`layout.frame_rate` 0 the unstepped slides are a 200 ms paint spin that
carries the text out sooner, and stepped the text is back on the page's
floor, which a change that saves watts must not do; WebKit never
measured)".

### F3 (should-fix) The quiet-page comment reads as if the page's floor were forbidden

`src/core/quiet-page.ts:54-56`: "…and stepped the text is back on the
still page's floor, which the rules forbid." Grammatically the rules
forbid the floor. What they forbid (r20 F5) is a watt-saving change that
costs the text anything measurable: 11.9 stepped against 9.3 unstepped.
**Change:** "…carries the text out about 2.5 ms sooner (at about +4.6 W);
stepped, the text is back on the still page's floor (11.9 against 11.8).
A change that mainly saves watts must not cost the text anything
measurable, so the rules forbid it there."

### F4 (note) The figures in the quiet-page header mix run ranges with means

`src/core/quiet-page.ts:9-13`: "Chromium showed the text 44–59 ms … 19.5–21.3
ms stepped". In ADR 0198's table, 44–59 is the run min–max (pulse
45.1–59.3, group 44.1–44.6). 19.5–21.3 are the means (the runs are
18.8–24.1). Firefox's 29.9 / 24.7 are means as well. **Change:** use one
kind, e.g. means "44.4–53.1 ms …, 19.5–21.3 stepped", or runs
"44–59 …, 19–24 stepped".

### F5 (note) ADR 0200 Consequences: "28 → 14.5 ms"

`0200-…:94-95`: 14.5 is the `off` arm; stepped is 14.4 (the ADR's own
table, and r20 F8: "(28 against 14.5) … the hold is gone (14.4)").
r20 F2 also asks for the event's scope: a 200 ms window half a second
after the death line, with Statistics shown (it is not shown by default),
and no averaging over play. The ADR has "only text in the 200 ms after
the kill" but neither the half-second offset nor the not-shown-by-default
point. **Change:** "about 14 ms sooner (28.3 → 14.4, M55), for text that
arrives in the 200 ms of the slides, half a second after the death line,
with Statistics shown".

### F6 (note) "Without a quiet page (… the log player)" is not accurate

The claim is in `src/core/quiet-page.ts:49`, `0200-…:52-53` and the test
name `stats-pane-slide.test.ts:45`. The in-app log player
(`src/app/player-host.ts`) runs its App in the main page, where
`main.ts:146` has started the quiet page. Its App never mounts the
Statistics view anyway (`app.ts:591`, `!player`). The exported HTML
replay is the other entry point, and it has no quiet page. Behaviour is
right in both cases; only the example is wrong. **Change:** "(unit
tests, the exported HTML replay)", or just "(unit tests)".

### F7 (note) The gate: dead exclusion, and known false positives

`src/core/engine.ts:25`.
- **Dead exclusion.** The `CriOS|EdgiOS|FxiOS|OPiOS` exclusion never
  fires: none of those agents contain `Chrome/` or `Chromium/` (the tests'
  own strings show it), so the first regex already rejects them. It is
  harmless as a guard, but the comment at lines 11-12 presents it as
  needed. **Change:** keep it and say "a guard; today's iOS agents do not
  say `Chrome/`", or drop it.
- **False positives, accepted.** These are the agent-string fallback
  only, so only on plain http, where there are no hints:
  - legacy EdgeHTML (`Chrome/70 … Edge/18`, end of life 2021);
  - a Firefox or Safari whose agent string is overridden to Chrome's (an
    extension, `general.useragent.override`, Safari's Develop menu). That
    puts the step on an unmeasured engine.

  In a secure context Firefox and Safari have no `userAgentData`, so the
  fallback is the only path for them in every context. A spoofed Chrome
  agent string in Firefox is therefore stepped even over https. This is
  rare and costs at most the frame_rate-0 regression of r20 F5. If wanted,
  a cheap feature check can confirm the result: Gecko has
  `CSS.supports('-moz-appearance', 'none')`; Blink exposes
  `window.chrome` on desktop but not in every WebView. Otherwise record it
  in the ADR as accepted.
- **False negatives.** I found none that matter.
  - Chrome, Edge, Opera, Brave, Vivaldi, Samsung Internet, Yandex, Android
    WebView and Electron: brands all include `Chromium`, and every agent
    string says `Chrome/`.
  - GREASE brands are not `Chromium`, and the check is exact.
  - On plain http (a LAN IP to the dev server) the fallback still says
    `Chrome/`.
  - iPadOS "desktop site" sends a Mac Safari agent string, which the gate
    correctly reads as WebKit (false).
- **Brave.** ADR 0200 lists it among the brands that name 'Chromium', and
  that is right. The `browserFamily` comment ("Brave … cannot be told
  from it") is about the agent string, so there is no conflict.

### F8 (note) Gaps in the tests

The three tests cover the main path (from rest, the grid kept, the
double take, hidden, without a page, after destroy) and the gate on real
agent strings. They do not cover the following, each a few lines in
`tests/unit/quiet-page.test.ts`:
1. A slide taken **mid-grid** finishes one step early: take at
   `advance(10)` after a pulse, then check `currentTime` is 50 at the
   first step and that it is finished at 190 ms. This is the
   "150–200 ms" claim.
2. `cancel()` and `finish()` **by the pane** while stepped: `stepped()`
   drops at the next step, and the timer stops if it was the only one.
3. `take` of an already finished or cancelled animation: no `adopts()`
   increment.
4. `destroy()` while a taken slide is paused: it runs again (`running`).
   The test only checks slides made after the destroy.
5. The pane's call sites: `stats-pane-slide.test.ts` tests the `slide()`
   helper with `step` forced, not that `slideIn` and the card path go
   through it, nor the default `isBlink()` cache. A spy on `quietStep`
   (or `adopts()` with a Blink agent string stubbed in
   `statistics-pane.test.tsx`) would close that gap.

### F9 (note) `current` after a destroy, and the `adopts()` semantics

- **`current`.** `quiet-page.ts:122` says `current` is "the last one
  started and not destroyed". Destroying the newest leaves `current`
  null even when an older one is still alive. It does not fall back. Only
  one is ever started (`main.ts`), so this is cosmetic. **Change:** "the
  last one started, until it is destroyed".
- **`adopts()`.** It now counts adopt *passes* (one per batch of CSS
  animations) and *taken animations* (one each). A taken animation that
  is finished at once on a hidden page is not counted. The ADR says the
  first two. For M55b's "about 165" verify this is right, as the `stats`
  state runs no pulse or fills. If a later bench mixes the two, the count
  is ambiguous. The comment at `quiet-page.ts:41` ("count both") could
  name the third kind.

### F10 (note) The ADR 0198 amendment line

`0198-…:8-9`: "Amended by ADR 0200 (stage 100: the Statistics slide-ins,
stepped in Blink only; proposed)." It is in the right place (the status
bullet) and accurate. ADR 0200 line 13 quotes it correctly. When 0200 is
accepted after M55b, drop "proposed" here in the same commit. ADR 0200's
status line also says "the code review r21 pending": update it to cite
this file.

## Checked and found right

- **The ADR 0200 table** against r20 F1's per-run figures:
  - Chromium 29.0/27.7 → 28.3, 14.3/14.7 → 14.5, 15.2/13.6 → 14.4,
    Δ −13.9;
  - default Firefox 34.5/34.1, 27.8/29.6, 32.7/27.7 → 34.3, 28.7, 30.2,
    Δ −4.1;
  - frame_rate 0: 9.0/9.6, 7.9/7.6, 11.7/12.0 → 9.3, 7.7, 11.9 (11.85),
    Δ +2.5 (2.55 unrounded).
- **Other figures.** The slowest tenth −17.7, watts level, 11–12 ms
  send → DOM against 4.1, +4.6 W, and 11.9 against 11.8 all agree with
  r20 F4 to F6.
- **ADR 0200's Firefox and WebKit wording** follows r20 F4, F5 and F8
  (undetermined, the mechanism given, no "costs").
- **Engine tests the ADR names** exist: `glassBlurCheap`
  (`src/weather/support.ts:11`), `textGridOf` (`src/theme/cells.ts:89`)
  and `browserFamily` (`src/cloud/device-info.ts:28`).
- **Committed files.** The worktree's `node_modules` is a link and is not
  tracked (`git ls-files node_modules` is empty). ADR number 0200 is free
  on `main`.
