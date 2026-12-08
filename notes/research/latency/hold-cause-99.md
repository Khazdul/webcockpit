# Stage 99 goal 3, "first explain": why moving things hold the text

**Outcome (M50, 2026-12-07/08; stage 99, `docs/stages/99-text-first-while-things-move.md`,
section M50; review r22 F7).** This note was written before the traces. They
settled it as follows; where this note and M50 differ, M50 holds.

- **Chromium, confirmed in substance:** while something animates, every
  frame waits for a Wayland frame callback, but in the browser process's
  `WaylandFrameManager` (13.5 ms there, the commit 0.2–0.3 ms after a
  `HandleFrameCallback` in 19 of 19 sends), and the impl thread draws
  without the text's main frame (activation → submit 5.2 ms against 0.6).
  **Refuted:** a queue of two pending swaps in viz (section (a),
  "+2 frames (queue)": `pending_swaps` 0 at 568 of 569 draws), and "a
  MISSED BeginFrame dropped" (section (a), "Why stepping works": no MISSED
  frame at all under stepping); fix #3 (keep the renderer subscribed) is
  dropped. The queue's depth (one or two frames ahead of the text) is a
  start-up phase, each frame 16.7 ms.
- **Default Firefox, confirmed:** the compositor observes vsync while the
  steps come and the text's composite waits for the next vsync (render
  reason VSYNC 18 of 19); on a still page it composites within 1 ms.
  **Prediction wrong:** fix #2 with `gfx.vsync.compositor.unobserve-count`
  1–2: 1 changes nothing (between 20 Hz steps there are only two idle
  vsyncs, and the compositor unobserves only when its count *exceeds* the
  pref); only 0 works (M50 −8 ms on two runs a side; the final series M52
  and review r18: the report's tip).
- **Still open (M50 lead 3):** why the content refresh driver ticks about
  45 times a second while the pulse steps at 20 Hz.

Date: 2026-12-07 (night session). Read-only research: no browser, build or
timed run was started for it (a series ran on the machine). Sources: the
stage 98 dumps (`~/.cache/webcockpit-latency/s98/m46-*`, M46: Chromium
158, Firefox 161, Hyprland, 60 Hz, `balanced`), the bench
(`commit-bench.mjs`, `reduce-m43.mjs`), r11 F3, and the Chromium and Gecko
sources (links at the end). Every claim below is marked **seen** (in the
dumps or the source) or **hypothesis** (fits both, not yet traced).

## 0. What the bench times

"Text shown" is a `wl_surface.commit` read from `WAYLAND_DEBUG`: the first
commit after the page's `wc-domOut` mark (the output pane's flush, which
runs in a `requestAnimationFrame` callback, `src/ui/output-pane.ts`) whose
damage covers the output pane (Chromium, S3) or the whole window 3.6 ms
or more after the mark (Firefox, rule W). So the figure has two parts,
which this note separates for the first time:

- **send → DOM**: until the browser runs the page's animation frame;
- **DOM → text commit**: the browser's own pipeline from that frame to the
  buffer handed to Hyprland.

Re-read of M46 (one run each shown; the other runs read the same), medians
in ms, p10–p90 in brackets (script: per send, the first `domOut` mark,
then the first matching commit):

| | send → DOM | DOM → text commit | send → text |
|---|---|---|---|
| Chromium still | 7.2 [5.0–9.2] | 6.6 [5.5–11.2] | 13.8 |
| Chromium pulse, running (m-r1) | 12–15 | **≈ 50** (2–3 animation-only commits first) | 60–66 |
| Chromium pulse, stepped 20 Hz (f-r1) | **11.3** [6.2–20.3] | **8.1** [6.5–11.3] | 21.2 |
| Firefox still | 3.6 [1.8–5.9] | 6.8 [4.5–8.5] | 10.7 |
| Firefox pulse, running (m-r1) | 10.7 [3.4–16.8] | **17.9** [16.3–21.1] | 29.9 |
| Firefox pulse, stepped 20 Hz (f-r1) | 5.5 [2.2–14.7] | **17.1** [11.9–21.1] | 25.5 |

The two browsers fail in opposite halves:

- **Chromium's hold is after the DOM change** (≈ 50 ms against 6.6) and
  stepping removes it completely (8.1). What is left of Chromium's
  18–21 ms is *before* the DOM change (10–16 ms against 7.2).
- **Firefox's 25 ms is after the DOM change** (17 ms against 6.8), and
  stepping does not touch that part at all (17.1 against 17.9). Stepping
  only gave back the wait before the DOM change (5.5 against 10.7).

## (a) Chromium: a full swap queue behind Wayland frame callbacks

### What the dumps show (seen)

- With the pulse running, Chromium commits once per vblank, and every
  commit comes **15–30 µs after the `wl_callback.done`** of the one before
  (`m46-m-r1_r1_chromium_pulse.wayland.log.gz`, e.g. 13:24:36.448201 done
  → .448270 commit). A frame that commits 20 µs after the callback was
  finished long before: the buffer was **waiting in a queue for the frame
  callback**.
- The page's animation frame (`wc-domOut`) lands 0.1–0.6 ms before one of
  these commits: Chromium's BeginFrame is on the same vblank phase.
- The text then comes on the **third** commit after that one, a constant
  number per run (71 of 79 sends in m-r1; r11 F3 saw 1 frame in one run
  and 2 in seven). The group's 0.4 s transitions give 1, 2 or 3 frames
  (31/27/21 of 79): the queue drains a little whenever a slide ends.
- Stepped at 20 Hz, Chromium commits every ~50 ms and the text is the
  **first** commit after the DOM change (79 of 79), DOM → commit 8 ms, the
  still page's figure.

### The mechanism (source seen; that it is the cause here is a hypothesis to trace)

1. **Wayland frame callbacks gate every buffer.** In Ozone/Wayland,
   `WaylandFrameManager::MaybeProcessPendingFrame()` plays back the front
   frame only when no frame callback is outstanding ("Frame callback
   hasn't been acked, need to wait"); frames queue in `pending_frames_`
   (up to 6) and the callback handler plays the next one. One buffer per
   vblank leaves the process, at the rate Hyprland sends `done`.
2. **viz lets two swaps be pending.** `SkiaOutputDeviceBufferQueue` sets
   3 buffers and `max_pending_swaps = number_of_buffers - 1` = 2.
   `DisplayScheduler` draws while `pending_swaps_` is below the limit; at
   the limit it marks the GPU busy and moves its deadline to `kLate`, but
   it keeps receiving BeginFrames.
3. **A producer at 60 Hz into a consumer at 60 Hz keeps whatever queue it
   built.** A compositor-thread animation (the opacity pulse, the
   transform slide) draws a new frame every vblank with no main thread at
   all. Once two swaps are pending, each new frame waits two vblanks for
   its turn: invisible for the pulse, two frames for anything that joins
   behind it. The depth is set by start-up timing and never drains while
   the animation runs: r11's "a pipeline phase set at the page's start".
   An `infinite` animation never drains; a 0.4 s slide drains when it
   ends; a still page has an empty queue.
4. **The cc scheduler adds the third frame.** With an impl-side animation
   wanting to draw, `SchedulerStateMachine::CurrentBeginImplFrameDeadlineMode()`
   returns `REGULAR` ("We have an animation or fast input path on the impl
   thread that wants to draw, so don't wait too long for a new active
   tree"), otherwise `LATE` (wait until frame time + interval for the
   main thread's tree). The REGULAR deadline is the BeginFrame deadline
   less the draw estimate. The text's frame needs BeginMainFrame (the rAF,
   style, layout, paint of the output pane), commit, **raster of the
   output pane's tiles** (≈ 2420 × 1872 device px) and activation, which
   misses that deadline, so the impl thread draws the animation without it
   and the text goes into the next BeginFrame's draw. On a still page
   nothing wants to draw, the mode is LATE (or IMMEDIATE when the tree is
   ready) and the text is in the frame its rAF ran in.

   Together: +1 frame (REGULAR deadline missed) + 2 frames (queue) = the
   third vblank after the rAF, ≈ 50 ms, as seen.

What does **not** fit: main-thread contention or input-vs-rendering
priority (the WebSocket message is handled 0.4–0.8 ms after the send in
every state; the main thread is idle while the compositor animates);
`main_thread_missed_last_deadline_` as a lasting "high latency mode"
(in today's state machine it does not feed the deadline mode; it only
records the miss); "commits cover only the animation's box" (r11 S3) is
the visible consequence, not a cause: the commits before the text are the
queued animation frames.

### Why stepping works, and what is left

A paused, stepped animation makes one frame per 50 ms step: the queue
drains in the two idle vblanks between steps and cc has nothing on the
impl side that wants to draw (LATE). The text then enters an empty
pipeline: DOM → commit 8.1 ms, the still page's 6.6 plus about a
millisecond.

The 4–7 ms left (send → DOM 10–16 against 7.2) is the wait for the
BeginFrame that runs the page's rAF. Binned by the time since Chromium's
last commit before the send (f-r1, f-r2): 0–17 ms → 9.4 / 6.7 ms; 17–34
ms → 16.2 / 16.4; 34–51 ms → 14.9 / 13.9. So a send that comes **after**
the step's frame has gone out waits longest, longer than a uniform wait
for the next vblank (≈ 8 ms). **Hypothesis:** the renderer stops
observing BeginFrames after the step's frame; when the text asks again it
receives a MISSED BeginFrame, and `Scheduler::BeginImplFrameWithDeadline()`
drops a MISSED frame whose deadline has passed ("latency recovery"), so
the rAF waits for the next normal BeginFrame. Why the still page does not
pay the same is not explained (viz's own BeginFrame source may be stopped
there and restart with a fresh timebase). To trace.

### What a Chromium trace should check (M50)

Categories: `cc,viz,gpu,benchmark,blink.user_timing,disabled-by-default-cc.debug.scheduler,disabled-by-default-cc.debug.scheduler.frames,disabled-by-default-devtools.timeline.frame,disabled-by-default-viz.gpu_composite_time`, plus Ozone's
Wayland events if the build has them (`wayland`). The bench already does
this (`WC_TRACE`, `WC_TRACE_CATS`); `wc-domOut` is in the trace.

1. **`PipelineReporter`** for the frame that carries the text (the first
   after `wc-domOut`): its stages `SendBeginMainFrameToCommit`, `Commit`,
   `EndCommitToActivation`, `Activation`, `EndActivateToSubmitCompositorFrame`,
   `SubmitCompositorFrameToPresentationCompositorFrame` and the latter's
   sub-stages (`ReceivedCompositorFrameToStartDraw`, `StartDrawToSwapStart`,
   `SwapStartToSwapEnd`, `SwapEndToPresentationCompositorFrame`).
   Predicted, pulse running: ≈ 1 frame between activation and submit
   (REGULAR deadline missed), ≈ 2 frames in viz → present (draw throttled
   or the buffer waiting for the frame callback). Stepped: none of that.
2. **The scheduler state** (`disabled-by-default-cc.debug.scheduler`,
   `Scheduler::BeginImplFrame` / `ScheduleBeginImplFrameDeadline` state
   dumps): deadline mode REGULAR vs LATE in the text's frame.
3. **viz's pending swaps**: `DisplayScheduler` state (`pending_swaps`, GPU
   busy, deadline `kLate`), the times of `Display::DrawAndSwap` against the
   commits in the Wayland log. Predicted: two pending while the pulse
   runs, zero when stepped.
4. **The send → DOM residual (stepped)**: the renderer's BeginFrame args
   type (MISSED/NORMAL), dropped BeginFrames (`DidNotProduceFrame`,
   latency recovery), and when the renderer starts and stops observing.
5. Diagnostic only, not a fix for players: `--double-buffer-compositing`
   (fewer buffers; whether it lowers `max_pending_swaps` on this path is
   not clear from the source) should shorten the running-pulse hold by
   one frame if point 2 is right.

## (b) Default Firefox: the compositor keeps observing vsync

### Seen

- Still page: DOM → commit 6.8 ms [4.5–8.5]. Pulse running or stepped:
  17–18 ms [12–21], the same with or without steps.
- Send → DOM: still 3.6, running 10.7, stepped 5.5. Stepping gave back
  most of the wait before the DOM (that is M46's −3.7 ms), nothing after.

### The mechanism (source seen; cause here a hypothesis to trace)

1. **Before the DOM: the refresh driver's catch-up tick.** When a refresh
   driver whose timer had stopped is started again,
   `nsRefreshDriver::EnsureTimerStarted()` may run a "catch-up" tick at
   once if the shared timer ticked since this driver's last tick. On a
   still page, and between 20 Hz steps (the driver stops when a tick finds
   no reason to tick), the text's rAF runs within a few ms of the message
   (3.6, 5.5). With a running CSS animation the driver ticks every vsync
   and the rAF waits for the next one (10.7).
2. **After the DOM: the compositor's vsync observation.**
   `CompositorVsyncScheduler::ScheduleComposition()`: when the compositor
   is **not** observing vsync it starts observing **and posts an immediate
   composite** ("schedule an initial one now to get things started",
   render reason `START_OBSERVING_VSYNC`). When it already observes,
   the request waits for the next vsync (`mRendersDelayedByVsyncReasons`).
   It stops observing only after `gfx.vsync.compositor.unobserve-count`
   vsyncs with nothing to composite: **10** by default (StaticPrefList),
   ≈ 167 ms at 60 Hz.
3. **On Wayland the vsync is the window's frame callback**
   (`WaylandVsyncSource`: `wl_surface.frame` done → `NotifyVsync`; after
   idle the first vsync is the next frame callback, not at once).

So: a still page has a compositor that is not observing, and the text's
transaction composites at once (DOM → commit ≈ 7 ms: WebRender scene and
frame build, render, swap). A pulse that steps every 50 ms composites
every third vsync, far inside the 10-vsync window, so the compositor
**never stops observing**, and the text's composite waits for the next
frame callback (0–16.7 ms) and is then rendered (≈ 5–7 ms): 12–21 ms, as
seen. A running animation is the same with a vsync-aligned rAF in front.
WebRender's own threads (scene builder, render backend) need no extra
frame to explain the figures: the still page goes through the same
threads in 7 ms. `layout.frame_rate` is not involved: in default Firefox
it only sets the fallback timer; 0 ("ASAP") makes the compositor
composite at once whatever it observes (`mAsapScheduling`), which is why
instant paint gives 12 ms while things move.

### What a Gecko profile should check (M50)

`WC_PROFILE` (`gecko-prof-96.mjs` reads the profile), threads
`GeckoMain,Compositor,Renderer,WRSceneBuilder,WRRenderBackend,VsyncIOThread` (and the
parent's main thread, which carries the vsync observe/unobserve):

1. The composite that carries the text: its **render reasons**
   (`START_OBSERVING_VSYNC` on a still page; `VSYNC` / delayed while things
   step) and its start against the `wc-domOut` mark and against the
   preceding vsync.
2. The `RefreshDriverTick` markers: the text's tick at a vsync or a
   catch-up (between steps), and the paint/transaction (`Paint`,
   `ContentFullPaint`, `WebRenderBridgeParent` / `SetDisplayList`).
3. The WebRender markers `SceneBuilding`, `FrameBuilding`, `Renderer`
   (render and swap) for the text's frame: ≈ 7 ms in both states if the
   explanation holds, the difference all in the wait for the vsync.
4. Confirmation by a pref, bench only: `WC_PREFS='{"gfx.vsync.compositor.unobserve-count":1}'`
   (read at startup) should bring a stepped pulse's DOM → commit to the
   still page's 7 ms for texts that arrive two or more vsyncs after a
   step.

## (c) Fixes the causes suggest

The look rule: steps of ≥ 20 Hz for the pulse and group bars; nothing
coarser without the owner.

| # | Fix | Chromium | Default Firefox | Look |
|---|---|---|---|---|
| 1 | **Step the pulse and the fills at 20 Hz in every browser** (M46, `q-all`) | Removes the queue and the REGULAR deadline: DOM → commit 8 ms, send → text 18–21 (measured) | Removes the vsync-aligned rAF wait only: 25–26 against 28–30 (measured) | Approved |
| 2 | **Firefox: `gfx.vsync.compositor.unobserve-count` 1–2** (a settings tip, like `layout.frame_rate` 0; startup pref) | — | With 20 Hz steps the compositor stops observing between steps; a text two or more vsyncs after a step composites at once: predicted ≈ 12–15 ms median, the still page for most sends. Cost: an observe/unobserve per step (cheap; to measure) | None |
| 3 | Chromium: keep the renderer subscribed to BeginFrames (an empty rAF loop while something is stepped) | *If* the residual is the dropped MISSED frame: send → DOM toward 7–9, text ≈ 15–17. No queue builds (no damage, no draw). Needs the trace first | **Worse**: keeps the refresh driver ticking, loses the catch-up tick (back to ≈ 30) — Chromium only | None; a main-thread wake per vsync (watts to measure) |
| 4 | The step written in a rAF (timer → rAF → write) | Step frames land on BeginFrames, as they do now in effect; no change to the queue (already empty). ≈ 0 | No change to the compositor's observation. ≈ 0 | None |
| 5 | A step due when text arrives done in the text's frame (same task / same rAF) | Fewer frames, but the step's frame never delays the text (DOM → commit is already the still page's). ≈ 0 | ≈ 0 (the compositor observes anyway) | None (a step ≤ 50 ms early) |
| 6 | Hold the steps for N ms after a text write | Nothing for the first line of a reply (it was already in an empty pipeline); later lines of a burst gain ≤ 1–2 ms. | Only helps if N ≥ 10 vsyncs (167 ms) of no composite *before* the text: impossible to know ahead; with N ≥ 167 the pulse skips 3+ steps (≤ 6 Hz) during text | Coarser than 20 Hz while text flows: owner's call; not worth it |
| 7 | Lower duty: step only when no text came for X ms | Same as 6 | Same as 6 | Coarser: no |
| 8 | `will-change` / own layer for the stepped element | The pulse is already a composited layer while it animates; the hold is the swap queue fed by any per-frame draw, not a main-frame blocking commit. ≈ 0 (memory for the layer) | Compositor observation unchanged. ≈ 0 | None |
| 9 | `content-visibility` | Skips rendering work of off-screen content; the timers and group panes are on screen. 0 | 0 | — |
| 10 | Chromium `--double-buffer-compositing` | Possibly one frame less on a *running* animation; a launch flag players won't set: diagnostic only | — | — |

**Ranked:**

1. **Build #1** (stepping in every browser): the only change with a
   measured gain in both browsers (Chromium −40 to −50 ms, Firefox
   −3.7 ms on the pulse), invisible within the approved look. It also
   makes #2 and #3 possible (both need stretches with nothing drawing).
2. **Trial #2 in default Firefox** (bench: `WC_PREFS`, a stepped pulse,
   six runs a side): if it holds, it is a settings tip for the report and
   About ("which settings help"), next to `layout.frame_rate` 0. It cannot
   be set by the page.
3. **Trace before #3 in Chromium** (M50 point 4); try #3 only if the
   trace shows dropped MISSED BeginFrames, and measure its watts.
4. #4 and #5: harmless, no gain expected from the causes; not worth a
   series on their own.
5. #6–#9: no; #6/#7 change the look beyond 20 Hz for little or no gain,
   #8/#9 do not touch the cause.

**The target "the still page's figure while things move":** Chromium,
with #1, is 4–7 ms off and the gap is the BeginFrame wait (perhaps #3).
Default Firefox cannot reach it from the page while anything composites
at ≥ 20 Hz: the compositor keeps observing vsync for 10 vsyncs after each
composite by design. Only a pref (#2) or instant paint changes that.

## Sources

Chromium (main, read 2026-12-07):

- [cc/scheduler/scheduler_state_machine.cc](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/cc/scheduler/scheduler_state_machine.cc): `CurrentBeginImplFrameDeadlineMode()` (REGULAR when `needs_redraw_`, LATE otherwise), `ShouldTriggerBeginImplFrameDeadlineImmediately()`, `main_thread_missed_last_deadline_`.
- [cc/scheduler/scheduler.cc](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/cc/scheduler/scheduler.cc): `ScheduleBeginImplFrameDeadline()` (REGULAR = args deadline less the draw estimate; LATE = frame time + interval), MISSED BeginFrames dropped when their deadline passed in `BeginImplFrameWithDeadline()`.
- [components/viz/service/display/display_scheduler.cc](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/components/viz/service/display/display_scheduler.cc): `pending_swaps_`, `MaxPendingSwaps()`, GPU busy, `kLate` when throttled.
- [components/viz/service/display_embedder/skia_output_device_buffer_queue.cc](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/components/viz/service/display_embedder/skia_output_device_buffer_queue.cc): 3 buffers, `max_pending_swaps = number_of_buffers - 1`, `--double-buffer-compositing`.
- [ui/ozone/platform/wayland/host/wayland_frame_manager.cc](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/ui/ozone/platform/wayland/host/wayland_frame_manager.cc): frames wait for the frame callback (`MaybeProcessPendingFrame()`), up to 6 pending.
- [BeginFrameSource implementation for Wayland (review)](https://groups.google.com/a/chromium.org/g/ozone-reviews/c/cMues2Pj5Ps), [wayland-devel: wp_presentation vs wl_surface.frame](https://lists.freedesktop.org/archives/wayland-devel/2022-May/042197.html): Chromium waits on `wl_surface.frame`.

Gecko (mozilla-firefox/firefox main):

- [gfx/layers/ipc/CompositorVsyncScheduler.cpp](https://github.com/mozilla-firefox/firefox/blob/main/gfx/layers/ipc/CompositorVsyncScheduler.cpp): `ScheduleComposition()` immediate composite when starting to observe; unobserve after `gfx.vsync.compositor.unobserve-count` idle vsyncs; `mAsapScheduling`.
- [modules/libpref/init/StaticPrefList.yaml](https://github.com/mozilla-firefox/firefox/blob/main/modules/libpref/init/StaticPrefList.yaml): `gfx.vsync.compositor.unobserve-count` = 10 (`mirror: once`), `widget.wayland.vsync.enabled` = true, `layout.keep_ticking_after_load_ms` = 1000.
- [layout/base/nsRefreshDriver.cpp](https://github.com/mozilla-firefox/firefox/blob/main/layout/base/nsRefreshDriver.cpp): catch-up tick in `EnsureTimerStarted()`, the timer stopped by a tick with no reasons to tick, `layout.frame_rate` semantics.
- [widget/gtk/WaylandVsyncSource.cpp](https://github.com/mozilla-firefox/firefox/blob/main/widget/gtk/WaylandVsyncSource.cpp): vsync from the window's frame callbacks; the first vsync after idle is the next callback.

Repo: `notes/research/latency/commit-bench.mjs`, `reduce-m43.mjs`,
`review/r11-method.md` F3, `docs/stages/98-loaded-clients-and-the-last-ideas.md` M46,
`src/core/quiet-page.ts`, `src/ui/output-pane.ts`.
