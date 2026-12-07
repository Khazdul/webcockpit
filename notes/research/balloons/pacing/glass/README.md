# The glass recorder (stage 97 M38, remade in stage 98)

Tools that measure how evenly a balloon moves on the screen. The recorder copies the screen through Hyprland's
wlr-screencopy on every frame the compositor renders and finds two marker squares the bench's CSS puts on the
balloon. Research tools on `trial/97` / `trial/98`, never merged.

| file | what |
|---|---|
| `glass-cap.c` | the recorder (`serve` / `rec` / `probe`), fixed capture boxes; build with `build.sh` |
| `hypr-idle.sh` | Hyprland's health: its CPU over 10 s, % of a core; exit 1 above 3 % |
| `glass-98.sh` | the bench (`series-93-lib.sh`) with one recorder process per block, Hyprland checked before and after |
| `run-m44.sh` | stage 98's M44 series (not run yet) |
| `glass-metrics.mjs`, `glass-check.mjs`, `glass-table.mjs` | analysis (unchanged in kind from M38) |
| `asap-count.mjs` | the 'asap' test's answers per run ('timer' / 'frames', and how it decided) |
| `glass-99.sh`, `run-m49.sh` | stage 99 (trial/99b): glass-98.sh with a clip (the same process and box records 4 s more and keeps its frames: `rec <s> <out> <box> <frames>`), the verify reads `window.__wcT99`; M49's runner (not run here) |
| `glass-clip.mjs` | the owner's clips from those frames: put on the 60 Hz grid by their timestamps (an unrendered refresh repeats the picture), real time, a quarter of the speed, a still strip |
| `uneven-99.mjs`, `reduce-m49.mjs` | why the timer is uneven (commits against the latch deadline, `../../uneven-99.md`); M49's reduction (W, text, bad, hold, lag, the loop's steps) |
| `glass-97.sh`, `run-m38.sh` | stage 97's runner, retired: both now exit at once. Its binary `s97/glass-cap` was made non-executable (2026-12-07) |

## Why the boxes are fixed

Hyprland 0.57 keeps one screencopy "managed session" for each (client, capture box) and never drops it. Sessions
go only when the monitor disconnects. Stage 97's recorder followed each balloon with a small region of its own, so
it asked for a new box almost every frame. Tens of thousands of sessions piled up and every render of the
compositor got slower (M38: a still desktop forced to render managed 40 renders/s at 81 % of a core, 14 W).

The read is from `src/managers/screenshare/ScreenshareManager.cpp` in `/home/ole/src/hyprland-src`, which is
v0.55.4 (the running Hyprland is 0.57.2). Two more things from the same source:

- A session that was ever used stays "active" (`isActive()` is "not stopped", and nothing stops it). So
  `isOutputBeingSSd` is true from the first recording until the cure, and the monitor keeps its mirror
  framebuffer. That costs memory, and very likely little per frame. Even a fixed recorder therefore leaves the
  compositor slightly different from a fresh one. Keep the number of sessions small, and cure after a series if
  idle has risen.
- The frame's damage is the whole buffer ("TODO: add a damage ring"). Every frame copies the whole box, so the
  cost of a box is its area, every frame.

So now:

- **The boxes are fixed at launch.** `--box X,Y,W,H` (logical px) gives the sky's column where the balloons fly.
  In the M38 data the markers lie at x 950–1325, y 100–1080 logical; `glass-98.sh` uses `940,90,400,990` by
  default.
  - **single** (default): the one box, copied whole every frame.
  - **`--grid N`**: the box plus N overlapping horizontal bands of it, at most N + 1 boxes. Each balloon is copied
    through its band, and the whole box is searched every 6th frame.
- **Single, not grid** (2026-12-07, `glass-cap probe`, a still desktop, forced renders, 4 s each). The whole
  column (800 × 1980 device px, 6.3 MB a frame) ran at 59.7 copies/s, round trip p50 16.7 ms, with Hyprland at
  18.7 % of a core. One band (800 × 248, 0.8 MB) ran at 60.1/s, p50 16.8 ms, Hyprland at 23.2 %. The cost is the
  forced render itself, not the size of the copy, so the single box keeps up and is the default. `--grid` stays
  as the fallback for a slower machine.
- **The guard.** Every capture goes through `request()`, which accepts only a box of the launch set (otherwise
  the process aborts). A `rec` command whose box is not the launch box is refused: the process stops with exit 3
  and the block stops. At the end the process writes the number of distinct boxes it used (1 in single mode, at
  most N + 1 in grid mode), both in the recording and in the ledger.
- **One process per block.** `glass-cap serve` waits on a FIFO and asks the compositor for nothing while it
  waits. Each run sends `rec <s> <out> <box>`.
- **The ledger.** `~/.cache/webcockpit-latency/glass-sessions.log` gets a line per process: its boxes. The
  recorder prints the sum since the last `# cure` line, which is the number of sessions this tool has left in
  Hyprland.

## Hyprland's health

`hypr-idle.sh` reads Hyprland's CPU for 10 s (normal on this machine: about 1–1.6 % of a core). `glass-98.sh`
calls it before and after every block, with the empty bench workspace (9) shown (a window there, such as another agent's bench, reads 3 % or more). A series stops when it reads
above 3 %, or 1.5 points above the series' first reading.

Readings on 2026-12-07 (mains, unlocked, `balanced`), the healthy compositor after stage 97's cure:
- idle on the empty workspace 9: 0.0–1.4 % of a core;
- forced renders at 60/s on a still desktop (`probe`): 19–23 %;
- while recording Firefox `frame_rate` 0 with the compositor flight (360 commits/s): 15 %.

Stage 97's degraded compositor managed only 40 forced renders/s, at 81 %.

## The validation (m44-val2, 2026-12-07 09:35)

One run: `firefox0`, `bal:10,bal-seed:1,bal-clock:frames`, 10 sends, 40 s idle, a 30 s recording with the single
box.
- The recorder saw 1801 frames in 30.0 s (60.0/s, none failed) and found three balloons.
- The compositor flight read 0.4 % bad (cv 0.17, 60 new places/s, lag p90 2.8 ms). M38's cleanest figure was
  0.4–0.6 %, cv 0.17, lag p90 3.0–3.1 ms.
- Hyprland idle: 0.0 % before the block, 0.1 % after it.
- The ledger holds 3 sessions: the two probes and the block's recorder.
- `glass-check.mjs` has nothing to compare under `frame_rate` 0: that Firefox asks for no frame callbacks (only
  `wl_display.sync`). Seeing 60 refreshes a second with 360 client commits a second means every refresh was
  seen.

## The 'asap' test, made reliable (TRIAL98 `asap-v2`)

ADR 0196's test runs at a notice onto an empty sky. Once it says 'vsync', that answer stays until the sky is
empty again. With `bal:10` the sky is never empty, so one wrong answer loses the saving for the rest of the run.
The misses were M38's 'frames' runs in `frame_rate` 0. The test's gaps were not recorded then, so how it
decided is not known.

**`asap-v2`** leaves the test as it is and adds a watcher:
- In 'vsync' the balloon loop runs on animation frames anyway while a balloon flies. asap-v2 reads the spacing of
  those frames (`ASAP_WATCH`: a ring of the last 64 intervals). It asks for no frame and runs no timer, and it
  does nothing when no balloon flies, so it cannot keep the page painting.
- Once 4 of the last 64 intervals are under 3.5 ms (ADR 0196's own sign), the mode turns 'asap' mid-flight, and
  every running animation is paused where it is, as `toAsap` does.

The evidence is the stage 96–97 bench dumps, using the client's surface commits as a stand-in for its animation
frames:
- `frame_rate` 0 in 'frames': 213 of 213 runs had 64-commit windows with ≥ 4 gaps under 3.5 ms (94 % of
  windows).
- Default Firefox (181 runs) and Chromium (132 runs): none in any window, sends phases included.
- M38's 'frames' runs on `frame_rate` 0 had it in every window: 417 commits/s on `balanced`, 97–221 on
  `power-saver`.

So the watcher would put right every miss in the dumps within about 64 frames, which is 0.15–0.6 s of flight.

The trial build also logs every test on `<html data-wc-asap-gaps>`:
- each test: `A|V:<how>@<ms>: <gaps>`, where how is fast, steady, wait or cancel;
- each switch by the watcher: `A:watch@<ms> n/64`.

The series' verify lines already read that attribute. `asap-count.mjs` counts, per kind of run:
- 'timer' against 'frames' at the end of the run;
- how many of them the watcher decided;
- whether the first test said 'vsync', and by the wait or by steady frames.

## The cure (stage 97's; never run by a script)

The cure has to be run by hand, at the machine. It moves the windows away from the laptop's screen for a few
seconds. It removes every screencopy session (they go with the monitor's disconnect), and Hyprland went from 14 %
back to 1.6 % of a core in stage 97. DPMS off and on does not help. Logging out and in also cures it.

```sh
hyprctl output create headless WCTMP                     # somewhere for the workspaces to go
hyprctl eval 'hl.monitor({ output = "eDP-1", disabled = true })'
sleep 3
# eDP-1 back with its own rule from ~/.config/hypr/hyprmoncfg-monitors.lua:
hyprctl eval 'hl.monitor({ output = "desc:Samsung Display Corp. 0x414D", mode = "3456x2160@60.00", position = "0x0", scale = 2, vrr = 0, sdr_min_luminance = 0.2, sdr_max_luminance = 81 })'
sleep 4
hyprctl output remove WCTMP
hyprctl monitors all | grep -E '^Monitor|disabled:|active workspace|focused'   # eDP-1 enabled, workspaces on it
notes/research/balloons/pacing/glass/hypr-idle.sh                               # about 1–1.6 % again
echo "# cure $(date '+%F %T')" >> ~/.cache/webcockpit-latency/glass-sessions.log
```

Check after the cure that workspaces 1 and 10 are on eDP-1 again (`hyprctl workspaces`). If the rule in
`hyprmoncfg-monitors.lua` has changed, use the file's current values.

## Running

```sh
notes/research/balloons/pacing/glass/build.sh          # -> ~/.cache/webcockpit-latency/s98/glass-cap
# the cost of a box on a still desktop (forced renders, 4 s):
~/.cache/webcockpit-latency/s98/glass-cap probe 4 --box 940,90,400,990 --hypr-pid $(pidof Hyprland)
# one block (see glass-98.sh's header):
BLOCK_NAME=x DIST_NAME=dist-t98 CANDS="bal:10,bal-seed:1,bal-clock:frames" notes/research/balloons/pacing/glass/glass-98.sh
node notes/research/balloons/pacing/glass/glass-table.mjs ~/.cache/webcockpit-latency/s98/x.txt
node notes/research/balloons/pacing/glass/glass-check.mjs ~/.cache/webcockpit-latency/s98/x/*.glass.txt
```
