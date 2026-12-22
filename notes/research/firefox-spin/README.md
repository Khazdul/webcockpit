# Firefox painting without end under `layout.frame_rate` 0

Night of 2026-12-21/22, unattended. No product code was changed. Request: the
owner's Firefox stood at 240-290 % CPU and 42-49 W with WebCockpit still and the
weather off. Find a reproducible trigger and say whose fault it is.

## Status: parked (owner, 2026-12-22)

Seen once, not reproduced, possibly a single event. The owner takes it up again if
it comes back. Until then nothing is changed: not the product, not the latency
report, and nothing is sent to Mozilla. The proposals below are open, neither
accepted nor turned down.

**If it comes back:** close nothing and do not restart Firefox; a restart most
likely ends it and the evidence with it. Start with "What needs the owner",
steps 1 and 2. Steps 3-5 are not asked for while this is parked.

## Answer

- **The owner's state was not reproduced. There is no known trigger**, so there
  is no smallest trigger, no halving and no 3 x with/without series (step 6).
- **A clean Firefox does not spin by itself** at 0 (about:blank, new tab, static
  page), and neither does WebCockpit in any state that could be measured.
- **What can be shown** is that Firefox at 0 has a state with no brake. While its
  compositor holds one animation, it asks for the next frame as soon as the last
  is done, whatever the page does. Made by hand, that state gives 235-258 % CPU in
  the main process, about 0 % in the tab and 47-50 W.
- **In that state, setting -1 without a restart does not help** (3 of 3). So of the
  two things the owner changed at once, the restart is what would have ended a
  spin of this kind; -1 would then keep a new one down to the screen's rate.
- **Best explanation, not proven:** an animation left behind in Firefox's
  compositor. Confidence: high that 0 removes the brake; low to moderate that a
  leftover animation was the owner's case (see "Against"). Who leaves it there
  (WebCockpit's pattern, an extension, Firefox itself) is unknown.
- **A separate finding in WebCockpit:** Enter MUME's 6.3 s transition runs on the
  browser's clock and costs about 60 W at 0. It ends by itself.

## Method

`run.mjs <scenario>` (scenarios in `scenarios.mjs`, the instrument in
`spin.mjs`): the system's Firefox 161.0.1 in a real window on an empty workspace,
a fresh profile each run, driven over Marionette, the game a local WebSocket
server, `mume.org` resolved to this machine. Once a second: CPU per process and
thread, package watts and temperature. WebCockpit is a production build of
b930c120, whose code is the released 0.34.1 (only docs differ), so one build
stands for both. Mains, power profile `performance`, unlocked, 60 Hz, scale 2.

Limits, all of which matter when reading the table:

- **Heat.** Every run is stopped at 95 C. The sensor jumps there on Firefox's
  start alone, so many runs were given up, most of them before the state
  under test. The load at 0 also reaches 95 C within seconds, so the hand-made
  state was measured for 3-6 s at a time, not 15-20 s.
- **A burst that is not a finding.** About 22 s after its start a fresh profile
  syncs its remote settings: 1-3 s of 100-170 % with the main thread and IndexedDB
  busy. It gives many quiet phases a mean near 20 %; read the median.
- **The cross-fade** was ended at once in most `mod` runs, to save heat. It ran in
  full in `play`, `mod: full` (the first), the `during` runs and the weather run.
- **Tab CPU** reads 0 in runs before 22:50 local (21:50 UTC): the tab processes
  were not recognised yet. Main-process figures are not affected.
- Short screening phases (`variants`) are 4 s.
- **Differs from the owner's Firefox:** fresh profile, no extensions, Marionette
  on, mains instead of battery, minutes instead of hours, no real game.

## Trials

Every measured phase and every run given up: [`trials.md`](trials.md) (made by
`table.mjs`; the per-second logs are in `~/.cache/webcockpit-latency/fxspin/runs`).
In short, at `frame_rate` 0:

| what | result |
|---|---|
| still page / endless CSS animation (the instrument) | 0-1 % / 232 %, 43 W; at -1 the same animation 8 %, 7 W |
| about:blank, new tab, static page | quiet |
| start page, weather off | 24-116 % (its sky moves) |
| Enter MUME | 6.3 s at 100-300 %, 55-64 W, then quiet |
| connected and still | quiet |
| full screen; hidden workspace and back during the cross-fade; empty tab in front | quiet |
| a tab put in front during the cross-fade | quiet |
| spell timers; the pulse on and off; the pulse under another tab | quiet |
| key manager opened and closed | quiet |
| 15 s of group bars, vitals and text; with 8 tab switches; with the page hidden half way | quiet |
| 360 lines and wheel scrolling | quiet |
| weather on, then `#weather off` | quiet |
| restored session, WebCockpit in a background tab (not loaded until chosen) | quiet |
| standalone: an animation finished, restarted, hidden, removed, paused, stepped as the quiet page does | quiet |
| standalone: a running animation while tabs are switched, reloaded, closed, moved to a window of their own | quiet |
| standalone: an endless animation on a `visibility: hidden` element | the *tab* spins (157 %), not the main process: another thing |
| Firefox's menu, site panel, notification and tab menu, opened and closed 8 times | quiet (the tooltip never opened: not tested) |
| **the hand-made leftover animation** | **235-258 % (201 % in a run cut short), 44-50 W; continues at -1, behind an empty tab and after the tab is closed** |

One round of a mixed session (key manager, fight, scrolling, pulse, full screen, a tab
over it, hidden workspace) was quiet, 1 %; the second round was stopped by the heat.

**Not tested**, all lost to the heat limit: balloons, a restored session with
WebCockpit in front, full screen during the cross-fade, a session longer
than about a minute and a half. **Not possible here:** the owner's profile, extensions, the real game.

## Cause

From Firefox's source (`release` branch, read 2026-12-21):

- `CompositorVsyncScheduler` decides once, when a window is made, whether it runs
  "asap" (`layout.frame_rate` 0). Then `ScheduleComposition` posts the next
  composite at once instead of waiting for the screen. The source calls this
  "used only for performance testing purposes".
- `WebRenderBridgeParent::MaybeGenerateFrame` schedules another frame whenever
  `OMTASampler::HasAnimations()`, that is, whenever the window's store of
  compositor animations is not empty. It does not ask if one still moves.
- An entry leaves the store when the page's process says so and a later frame of
  that page has been rendered, or when the page's resources are cleared.

So one entry that is never removed is an endless loop at 0, and one frame per
screen refresh at -1. The hand-made state (`orphan`: an animation is running and
the page's process is stopped with SIGSTOP) shows the loop and that a changed pref
does not reach it.

For it as the owner's case: the main process alone was busy, its main thread and the tab
nearly idle, no running animation in the page, no change behind an empty tab.

**Against:**

- No ordinary action left an entry behind, in WebCockpit or standalone.
- The threads differ. The owner: WRRenderBackend 81-91, glean.dispatcher 67-94,
  Compositor 33-50, Renderer 34-38. Hand-made: 44-47, 38-40, 10-11, 82-85. The
  owner's Firefox made more frames with less drawing in each. An animation with
  nothing visible to draw gets no closer (34, 30, 10, 70). Several leftover
  entries, a hidden window or something else that asks for composites could do it;
  none was tested.
- The hand-made case is artificial. Its survival after the tab is closed is partly
  an effect of SIGSTOP (a stopped process cannot say goodbye), so it shows what the
  state looks like, not that closing a tab cannot help.
- `document.getAnimations()` was read once, for one document. It does not see
  Firefox's own interface or an extension's pages.

The two alternatives in the request: "Firefox does it without WebCockpit" is ruled
out for a clean profile only. "Firefox's interface or an extension" is open:
menus and panels were quiet, extensions could not be tested.

Related reports, by title and search summary only (not read in full): bugs
[1372106](https://bugzilla.mozilla.org/show_bug.cgi?id=1372106) (frame_rate 0,
compositing as fast as possible after a tab switch),
[1756429](https://bugzilla.mozilla.org/show_bug.cgi?id=1756429) (idle CPU at 0,
Linux), [1760618](https://bugzilla.mozilla.org/show_bug.cgi?id=1760618) (the old
window keeps compositing after a tab is moved out),
[1372409](https://bugzilla.mozilla.org/show_bug.cgi?id=1372409).

## Proposal (the owner decides)

1. **Do not change WebCockpit for the endless spin yet.** There is nothing
   shown to fix. The next step is a profile of the real thing (below).
2. **The latency report: keep instant paint as an option, but stop presenting it
   as one of the settings that simply help, and add a warning.** Suggested text:
   "Firefox can get stuck drawing at full speed with this setting, even when the
   page is still: we have seen it once, at about 45 W, and do not know what starts
   it. If the fan runs while nothing moves, restart Firefox; changing the setting
   back is not enough until you do. Use it in a profile only for playing, and not
   on battery." The report already tells the reader to restart after a change, and
   describes the separate profile.
3. **Enter MUME's transition at 0** (`src/chrome/enter-transition.ts`): step its
   zoom and fade from a 60 Hz timer when the page's frames are 'asap', as the
   balloons do (ADR 0196). Expected from the balloons' figures: about 20 W instead of 60 for
   6 s. A small gain (once per login); worth doing only with other work there.

## What needs the owner

1. **Next time it spins, before closing anything.** Open `about:profiling` in a new
   tab, choose the preset *Graphics*, click *Start Recording*, wait 5 s, press
   Ctrl+Shift+2. In the tab that opens choose *Save as file*, without
   uploading. Send the file's path. In it, the Compositor thread's
   `SampleAnimation` markers name the animation and its window, and `Composite`
   gives the reason: that settles leftover animation or not.
2. **Then, still spinning,** note the main process's CPU after each: close the
   WebCockpit tab; open a new window and close the old one. Send the two numbers.
3. **To provoke it, on mains, in your own profile:** set `layout.frame_rate` to 0,
   restart Firefox, open WebCockpit and play as usual for 15 minutes with `top`
   open. Send: did it start, after how long, and what you did just before.
4. **If it starts,** do the same with Help > Troubleshoot Mode (extensions off).
   Send: does it start there too.
5. Send the list of active extensions (`about:support`, "Add-ons") and whether
   Firefox reopens your previous tabs at the start.

## Bugzilla draft (not sent; not ready)

Do not file before step 1 above has given a profile.

> **Title:** With layout.frame_rate=0 the compositor keeps generating frames for as
> long as the animation storage is non-empty; seen stuck at 250 % CPU on an idle page
>
> **Version:** 161.0.1, Linux, Wayland (Hyprland), Mesa 26.3.1, Intel Iris Xe
>
> **Seen once in daily use:** main process 240-290 % CPU for over 10 minutes with an
> idle page. WRRenderBackend 81-91 %, glean.dispatcher 67-94 %, Compositor 33-50 %,
> Renderer 34-38 %, main thread below 6 %, content process 0-6 %.
> `document.getAnimations()` had nothing running. Unchanged with an empty tab
> selected and the window on a hidden workspace. Gone after resetting the pref and
> restarting. No steps to reproduce yet. [profile to be attached]
>
> **Artificial demonstration of the loop:** set the pref to 0 and restart; open a page
> with an infinite CSS opacity animation; SIGSTOP its content process. The parent
> process stays at about 240 % CPU, and still does after the pref is set to -1.
>
> **From the code:** `MaybeGenerateFrame` calls `ScheduleGenerateFrame` whenever
> `OMTASampler::HasAnimations()`, and `CompositorVsyncScheduler` posts it at once when
> `mAsapScheduling`, which is read only at construction.
>
> **Question:** could the asap path be limited, or the loop stop when sampling yields
> no change?
