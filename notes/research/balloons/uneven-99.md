# Why the balloons' 60 Hz timer is uneven under `layout.frame_rate` 0 (stage 99 goal 2)

Analysis of the stage 98 M44 dumps only (`~/.cache/webcockpit-latency/s98/m44-r{1,2}/`: glass recordings with the
fixed box, the bench's Wayland logs of Firefox's surface). No new measurement. Tool:
`notes/research/balloons/pacing/glass/uneven-99.mjs` (trial/99b), on top of `glass-metrics.mjs` (which now returns
each refresh it read).

## Method

- The glass recording gives, per screen refresh (60.001 Hz, the compositor's timestamp, CLOCK_MONOTONIC), whether
  the balloon's marker was **still** (moved < 0.35 of the fitted step), **double** (> 1.65) or normal.
- The Wayland log gives every `wl_surface.commit` of Firefox's window (the client's own send time, wall clock).
  The two clocks are tied by today's CLOCK_REALTIME − CLOCK_MONOTONIC offset (the machine has not slept since), and
  then by a **latch shift S**: a commit at time c is shown at the first refresh at or after c + S. S is searched in
  ±40 ms for the best agreement of commits per refresh with the glass (0 commits → still, 1 → normal, 2+ → double).
  Every timer run gives a clear peak at S = 5–8 ms (agreement 82–92 %, 79–80 % at shifts one period away); the
  compositor flight runs (300+ commits/s) do not constrain S and are left out.
- With S, each commit has a **margin**: ms from the commit to the latch deadline of the refresh it made it into
  (0 = just in time, 16.7 = just after the previous deadline).
- Not used: `wl_buffer.release`. In every timer run 92–94 % of commits come 0.7 ms after a release, which looks like
  Firefox waiting for a free buffer, but WAYLAND_DEBUG logs an event when the client *dispatches* it, and Mesa
  dispatches its surface queue inside the next swap. The release times say nothing about the compositor.

## Findings

| run (M44) | bad % | still / double | commits/s | S ms | commit interval p10/50/90 ms |
|---|---|---|---|---|---|
| timer r1 | 14.4 | 84 / 82 | 67.4 | 5 | 6.5 / 16.2 / 18.9 |
| timer r2 | 3.8 | 22 / 22 | 67.2 | 7.5 | 7.7 / 16.3 / 17.9 |
| `bal-step:16.6664` r1 | 15.7 | 90 / 90 | 67.0 | 8 | 7.2 / 16.2 / 18.4 |
| `bal-step:16.6664` r2 | 1.7 | 10 / 10 | 67.2 | 8 | 7.6 / 16.2 / 18.2 |
| `bal-snap` r1 | 12.9 | 74 / 74 | 66.6 | 7 | 7.7 / 16.2 / 18.8 |
| `bal-snap` r2 | 8.8 | 51 / 50 | 66.7 | 7 | 7.8 / 16.2 / 18.8 |

1. **Every miss is made up the refresh after.** Stills and doubles come in equal numbers in every run: no step is
   lost by the page, it reaches the screen one refresh late and the next one catches up. In still refreshes about
   half had no commit at all before the deadline (38 of 84, 47 of 90, 46 of 74); in double refreshes nearly all had
   two or more.
2. **The rate is not the cause.** The timer's period is 16.6667 ms, the screen's 16.6664 ms: the phase between
   them drifts 0.0003 ms a refresh, 0.8 ms over a 45 s recording. `bal-step:16.6664` (the screen's period exactly)
   reads the same as the timer (15.7 / 1.7 % against 14.4 / 3.8 %).
3. **The phase is.** The commits gather in a cluster about 2–4 ms wide (the main 2 ms bins hold most of each 3 s
   bin's commits), whose place against the latch deadline is set by when the timer started (the first launch, or
   a restart after a stall of four periods) and by Firefox's write → commit time, and it **wanders by several ms
   within a run** (timer r2: the cluster's margin moves from 9–11 ms at 3 s to 14–16 ms at 18 s and back). Read in
   3 s bins over all six runs (bins with ≥ 30 refreshes read):

   | where the commits sit | bad |
   |---|---|
   | > 25 % of a bin's commits within 2 ms of the deadline | **14.7 %** of 3161 refreshes |
   | < 10 % within 2 ms of the deadline | **2.0 %** of 1946 refreshes |

   The bad refreshes come in bursts (timer r1, 3 s bins: 0 2 4 0 0 45 36 4 13 13 0 0 33 16 0): exactly the bins
   where the cluster sits on the deadline. The two runs of one arm differ (14.4 against 3.8 %) because one run's
   phase happened to sit there for longer.
4. **The jitter that turns a bad phase into misses is Firefox's paint, more than the timer.** With the timer loop,
   the bench's text (a DOM change, the same paint path) reaches the compositor 5.6–6.3 ms after the change (p90
   8.2–11.1 ms), against 1.6–1.9 ms (p90 2.2–2.8) when Firefox paints as fast as it can (the compositor flight,
   `bal-parts`). A step's paint restyles every animation of the rig (ADR 0196: about 7 ms a refresh-driver tick, two
   thirds of it paint) and varies with the balloons up and what else is painted (67 commits/s against 60 steps: the
   sky and the panes paint too). A drift-corrected `setTimeout` on a mostly idle main thread is late by well under
   that (not in these dumps: M49's runs record the page's step times, `window.__wcT99.times`, so `reduce-m49.mjs`
   reads the timer's own gap spread and write → commit separately).

**So: both, but in this order.** The 60 Hz timer and the 60 Hz scan-out have the same rate and an uncontrolled phase.
When the steps' commits sit mid-refresh (most of the time in a lucky run), the 2–4 ms spread of Firefox's paint is
harmless (2 % bad); when they sit within about 2 ms of the compositor's deadline, that spread decides per step
whether it makes this refresh or the next (15 % bad, in bursts). Neither the period (M44 `bal-step`) nor whole-period
clock steps (`bal-snap`) touch it; only the phase, or many more pictures than refreshes (the compositor flight's
300+ commits/s, which is why it is even and costs 55 W), does.

## What the page can see of the screen's cadence under `frame_rate` 0

- Firefox asks for no `wl_surface.frame` callbacks in this mode (the glass README; these logs: frame requests only
  from the default queue at startup), so its refresh driver has no vsync; the page's animation frames come as soon
  as the last paint is done (ADR 0196: 0.0–0.4 ms apart on a still page).
- The release events cannot help (above), and nothing else in content carries presentation times.
- A **worker's** `requestAnimationFrame` is driven by a vsync source of Firefox's own, not by the page's refresh
  driver: headless Firefox with `frame_rate` 0 gives a worker frames 16–18 ms apart (while the page's run as soon as
  possible). Whether that source is the window's Wayland frame callbacks (locked to the screen) or a software 60 Hz
  timer (as unlocked as ours) is not known from here: `bal-lock` steps on those ticks and M49 tells which (if the
  steps' commit cluster keeps one margin against the deadline in every run, it is the display's).

Hence the trial flags on `trial/99b` (balloons.ts, `TRIAL99B`):

| flag | what | what it tests |
|---|---|---|
| `bal-lock[:MS]` | steps on a worker's animation frames once they come at a screen's pace (8 gaps each 12–22 ms, median 15.5–18); the ADR 0196 timer until then and when they stop; a watchdog at 2.5 periods | is Firefox's worker vsync the screen's? then the phase is fixed (the step written just after a vsync) and the lottery ends |
| `bal-30` | 1000/30 ms (with `bal-lock`: every second tick) | half the paints; each picture held two refreshes (read by the hold measure) |
| `bal-2x` | 1000/120 ms | every refresh gets a new picture whatever the phase (how the compositor flight is even), at twice the paints |
| `bal-rigstill` | the rig still at the reduced-motion still form's pose from the launch (no lean or swing, the burner low, the passenger's life stopped, its CSS animations paused); only the flight moves | fewer writes, shorter paints: a narrower cluster, fewer misses at a bad phase, fewer watts |
| `bal-capfr` | the flight on the compositor with a `steps()` easing of one step per 1000/60 ms of its time, start times on that grid; the rig's parts stepped by the timer | a cap from the page: headless Firefox with `frame_rate` 0 paints a main-thread `left` animation 4228 times a second linear and 58 times with `steps(600)` over 10 s (2 with `steps(20)`): Firefox paints only when a value changes. A compositor animation paints nothing on the main thread (0.5/s either way), so whether WebRender composites less is only visible headed (commits/s in M49). Expected: no (Gecko keeps compositing while an animation is active) |
| `bal-seed:N`, `bal-clock:frames\|timer` | as TRIAL97 | the same flights every run; the clock forced |

`window.__wcT99` gives the bench the flags, the steps by timer / tick / watchdog, the lock's state and the last
3000 steps' times. Headless smoke (`notes/research/balloons/pacing/smoke-99b.mjs`): every flag switches, no errors;
the worker lock takes over after the first 9 ticks (231 of 241 steps by tick in 4 s).
