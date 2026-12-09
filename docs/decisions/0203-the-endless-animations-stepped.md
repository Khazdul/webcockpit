# 0203 — The endless animations stepped

- Status: Accepted (2026-12-08), stage 101 goal 3. Measured by the final
  series M61 (two builds that differ only by this change; reviewed in
  `notes/research/latency/review/r31-method-m61.md`); merged cd717906.
- Context: stage 100's movers inventory
  (`notes/research/latency/movers-100.md`, rows #25, #46, #54, #55, #59,
  #64): six infinite loops outside play that the quiet page did not
  handle. Under Firefox's `layout.frame_rate` 0 each repaints as fast as
  the machine can while it shows.
- The owner's decision (stage 101, `docs/stages/101-what-the-owner-saw.md`
  goal 3): step them. Steps of 20 Hz are within the approved look (stage 99).
- Extends: ADR 0197 and ADR 0198 (the quiet page, stepping in every
  browser); ADR 0200 (`quietStep`, `take`).
- Related: `src/core/quiet-page.ts` (`ENDLESS`, `animsOf`, the `global`
  option), `src/core/capped-loop.ts`, `src/replay/poster.ts`
  (`POSTER_PICK`), `src/chrome/frames/spotlights-viewer.tsx`,
  `src/app/perf-overlay.ts`, `src/app/perf-live.ts` (`FrameMeter.stall`),
  `tests/unit/endless-stepped.test.ts`, `tests/e2e/quiet-page.spec.ts`,
  `notes/research/latency/endless-101.mjs` (the watts harness),
  pictures `docs/stages/img/101-step-*-{main,feat}.png`.

## Context

A CSS animation, a Web Animation or a page loop that asks for every
animation frame keeps the browser painting for it. In default Firefox and
Chromium that paint follows the screen's refresh. Under `layout.frame_rate` 0
(the latency report's advice for the fastest text) it spins: the refresh
driver runs as fast as it can for as long as the animation shows. Stage 97
M40 measured this at about 45 W for a pulsing timer, against 2–3 W for the
still page. ADR 0197 and 0198 stepped the timers' pulse and the group fills.
ADR 0200 added the Statistics slide-ins in Blink. Six loops outside play
were left:

| # | what | file | mechanism |
|---|---|---|---|
| 54 | the import bar (and its reduced-motion pulse) | `chrome/frames/import.css` `wc-imp-run`, `wc-imp-pulse` | CSS keyframes, infinite |
| 46 | the account "working" mark | `chrome/start.css` `wc-so-breathe` on `.wc-so-mark.is-pulse::before` | CSS keyframes on a pseudo-element, infinite |
| 55 | the key-capture dot | `editor/profile.css` `wc-pe-pulse` | CSS keyframes, infinite |
| 64 | the replay poster's ring | `replay/poster.css` `wc-poster-breathe` | CSS keyframes of an SVG `fill`, infinite; in the HTML replay and the watch frame |
| 59 | the Spotlights reel's countdown, track and background | `chrome/frames/spotlights-viewer.tsx` | page rAF every frame while the reel plays |
| 25 | `#perf`'s frame meter | `app/perf-overlay.ts` | page rAF every frame while it is on |

## Decision

All six are stepped in every browser, as the pulse and the bars are. The
colours, periods and shapes stay the same. Only the pictures per second
change: at most 20.

1. **The import bar, the account mark and the key-capture dot are in
   `STEPPED`** (`ENDLESS`: `wc-imp-run`, `wc-imp-pulse`, `wc-so-breathe`,
   `wc-pe-pulse`). Their `animationstart` reaches the quiet page, which
   takes them as it takes the timers' pulse. It pauses them where they
   are and moves them on its 50 ms grid by the time that passed, so each
   keeps its phase and its tempo. They are infinite, so nothing finishes
   them. On a hidden page they stay paused.
2. **A pseudo-element's animation is taken with its element.** The
   account mark animates a `::before`. Its start event names the element,
   but `Element.getAnimations()` leaves a pseudo-element's animations out.
   The quiet page now reads `getAnimations({ subtree: true })` and keeps
   the ones whose effect targets that element (`animsOf`). The `::before`
   and `::after` animations are included. A descendant's own animations
   are not: they send their own start events. For a leaf element (a pulse
   or a fill) the cost is the same.
3. **The poster's ring is stepped by a quiet page of the poster's own.**
   The HTML replay and the watch page's frame start no page-wide quiet
   page (`main.ts` is not in those bundles). So `mountPoster` starts one
   with `pick: POSTER_PICK` (the ring's `wc-poster-breathe` only) and
   `global: false`. Such a page is never the one `quietStep` reaches.
   It stops when the poster goes,
   after the fade, or at once when there is no fade. A CSS `fill`
   animation is an ordinary `CSSAnimation`, so the quiet page can pause
   it and set its time like any other. No change to the CSS was needed,
   and a `steps()` timing was not used: it would change the ease-in-out
   shape, and Gecko still ticks its refresh driver for a running stepped
   animation.
4. **The Spotlights reel's loop is capped at 20 Hz** (`cappedLoop`,
   `src/core/capped-loop.ts`). While the reel plays, each picture is asked
   for from a timer on a drift-corrected 50 ms grid, one animation frame
   per step, so the writes still land in a frame. What is drawn is read
   from the engine's position (the countdown, the track and the
   background), so the tempo is the same in fewer pictures. The reel
   kicks the loop on every engine change. That includes the player's
   `'tick'`, which comes with every output: closer than 50 ms in a fight.
   A kick is drawn at the next frame only when the last picture is at
   least 50 ms old, and otherwise one period after the last picture
   (review r28 F1). So the cap holds however often the loop is kicked,
   and an event (a seek, a new spotlight, the end) waits at most one
   step. A kicked picture starts the grid again. The reel does not tell
   `'tick'` from `'state'`: the loop's own rule is enough, and it needs
   no change to the reel's API.
5. **`#perf` samples frame pairs at 10 Hz.** The overlay measures the
   frame rate, so a 20 Hz cap on a plain loop would only report "20".
   Every 100 ms (a drift-corrected grid) it asks for two consecutive
   animation frames. Their interval is one sample, and `fps` is the mean
   of the last second's samples. That is at most 20 callbacks a second,
   and it still reads the screen's rate (60 on a 60 Hz screen, the
   browser's own under `frame_rate` 0). A long task between two pairs
   would go unseen by the frames. So the grid timer's lateness counts
   for the worst frame (`FrameMeter.stall`). So does the first frame's
   lateness after the grid time, which covers a task between the timer
   and that frame (review r28 F7). A hidden tab's lateness does not
   count.
6. **Reduced motion is unchanged.** The account mark, the key-capture dot
   and the poster's ring do not animate under it, so nothing is taken.
   The import bar becomes its slow opacity pulse (still infinite), and
   that is stepped too. The two loops have no reduced-motion rule and
   have none now.

## Consequences

- **Watts (M61, 2026-12-08, r31).** Two production builds (main
  d100c99f + the bench tools, and this branch + the same tools), ABBA by
  build, headed, workspace 9, mains, `balanced`; each animation shown
  alone (the start sky frozen and hidden on the start page's states, the
  same on both builds), 40 s after 5 s settle, two runs a side. **The
  browser is Playwright's Firefox 155** (the harness drives it), not the
  system Firefox 161; the mechanism transfers, the owner's own figures were
  not measured (r31 F5). Package W, main → this change, under
  `layout.frame_rate` 0: import bar 54.9 → 6.1, account mark 46.9 → 9.6,
  key-capture dot 43.2 → 3.7, Spotlights reel 33.9 → 14.8, replay poster
  36.0 → 6.2, `#perf` 29.2 → 3.3; CPU 1.3–3.0 cores →
  0.05–0.8; every one different by r9; the cockpit control level (+0.2).
  The CSS loops moved 255–264 times a second on main, 19–21 here (paused);
  the reel's rAF ≈ 96 000/s → 25/s, `#perf`'s ≈ 190 000/s → 20/s. Default
  Firefox (Playwright 155) and the system Chromium, one run a side: every
  loop 60 → 20 moves a second, small savings (the poster −6.0 / −2.8 W
  the largest); **default Firefox `#perf` +0.6 W** (CPU 4.9 → 9.1 %: the
  100 ms sampling grid wakes the refresh driver more than a vsync rAF; a
  diagnostic, off by default). Not claimed: the saving on a start page
  whose sky runs (`start-sky` ≈ 50 W in that browser on both builds, an
  open finding), the stepped account mark as free (+6.4 W over the start
  page), the reel's and the poster's own cost over their baselines.
- **During play.** Two of the six can show beside play on demand: the
  key-capture dot (the Profile window over the cockpit) and `#perf`. The
  text was not measured with them shown; the mechanism is ADR 0198's,
  measured level for text there.
- **The poster's pictures look the same on main and here.** Over the
  180 ms of the four frames the glow's alpha changes by less than one
  step of 1/255, so the strip shows only that the look is unchanged.
- **The look.** All six move in 20 Hz steps in every browser. As with the
  pulse (ADR 0198), the steps reach the screen on its frames, so on a
  60 Hz screen some intervals are 33 or 67 ms. The reel's countdown and
  track move in 50 ms steps. That is about 2–3 device pixels a step on
  the track at 1× speed, and more at higher speeds. Pictures:
  `docs/stages/img/101-step-<name>-{main,feat}.png` (four frames 60 ms
  apart, Chromium).
- **The steps run on the main thread** (as ADR 0198): a long task
  freezes these loops for its length. Before, the compositor would have
  kept the import bar, the mark and the dot moving.
- **`#perf` changes what it can see.** Its `fps` is a sampled mean (10
  samples a second, not every frame), and a single long frame between
  two pairs shows only as the timer's or the first frame's lateness.
  That is at least as long
  as the part of the task that came after the timer was due, so it can
  read shorter than the frame was. The figures it shows are unchanged
  in kind. It no longer keeps the renderer on every frame, so it also
  distorts less the latency it shows (movers #25).
- **A second quiet page in a realm.** The poster's page is the first
  local one (`global: false`). A later caller that needs a local page
  must use the same option, or it would take over `quietStep`.

## Addendum, 2026-12-09: the account mark still (stage 101, M66)

- **The owner's word** (2026-12-09, "Bygg förslaget" to the additions'
  proposal 4): the account "working" mark (`.wc-so-mark.is-pulse`: the
  Log out dialog's first phase, the Account page's sync section while
  syncing, the start menu's owner row) is a **still dot**, in every
  browser and every motion setting. This supersedes its entry in
  decision 1 above: `wc-so-breathe` is gone from `ENDLESS` and from
  `start.css`; the import bar's run and pulse and the key-capture dot
  stay stepped.
- **Why.** Stepped, each of its 20 steps a second was still one whole
  Firefox frame, so its cost was the page's, not the dot's: +1.7 W under
  the Log out dialog after ADR 0206, +2.6 W on the owner row (the menu's
  own blurred glass) under `layout.frame_rate` 0 (M65). Fewer steps
  would only shrink it; a still dot removes it. A sync is short.
- **The look.** The dot is what reduced motion showed: 7 px, gold
  (`--lk-gold`, full opacity). It is told from the synced dot by colour
  (green `--lk-ok` at 0.85), as before; offline stays the dim ring. The
  class name `is-pulse` and the `MARK` map's `pulse` are kept (a rename
  would touch the bench tools and e2e for nothing). The reduced-motion
  rule for it is gone (nothing to stop).
- **The mechanism stays.** The quiet page still takes a `::before`
  loop from its element (`animsOf`); none of the stepped loops uses one
  today.
- **Measured** (M66, the stage file): under `layout.frame_rate` 0 the
  Log out dialog 4.57 → 3.24 W (CPU 20.8 → 4.8 %), level with the same
  dialog without the mark (3.11 W); 20 → 0 paints a second.
