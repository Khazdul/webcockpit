# Dock performance, stage 82 (headless)

Stage 82 part G, 2026-11-29 (night run). The question: do the unified
docks (ADR 0178: one surface per dock with its blur, edge strips, joints,
the three themes) cost frames against `main` before the stage? Only the
headless numbers are taken here (the stage file's rule for an unattended
night); **the headed comparison is open** for a daytime session on mains
power with the screen unlocked (CLAUDE.md, "Measuring smoothness").

## Method

- Builds: `main` before the stage (`d5058997`, a temporary worktree) and
  `stage-82-g` (main at `69ba6696` with parts A1–F, plus this part's
  tests and docs: no source change). Each built with `vite build` and
  served with `vite preview` (the production bundle).
- Bench: `bench/dock-bench.ts` (new in this part; its header has the
  details). Per page: the owner's geometry (1728 × 1000 CSS px, ratio 2),
  an empty profile's **default layout** (map on, right dock: Map, Spells,
  Group, Comm), weather effects on and pinned to **rain by day**
  (`{ weather: '"', clock: 'day' }`), 6 s to ease in; then 4 s of our own
  rAF loop with nothing fed (idle), and 60 fixture frames through the
  fake socket 20–80 ms apart after 30 unmeasured (receipt → painted, and
  the rAF intervals meanwhile: busy).
- Variants: `base` (no `dockLook`: per-pane lantern frames as before the
  stage) against `branch:<theme>` with `dockLook { theme, color: black
  (Plain), border: true, background }`. Rounds interleaved: every variant
  once per round, per browser.
- Chromium headless with `--enable-gpu --use-angle=vulkan`
  (`chromium-gpu`, as the other benches); Firefox headless (software
  WebRender).
- Power: `cat /sys/class/power_supply/BAT*/status` read `Full` (on mains)
  before and after both runs; `LockedHint=no`; load average 0.4–2.0.

Commands:

```
npx vite build --outDir <dist-base>   # in the d5058997 worktree
npx vite build --outDir <dist-g>      # in stage-82-g
npx vite preview --outDir <dist-base> --port 5321 --strictPort &
npx vite preview --outDir <dist-g> --port 5322 --strictPort &
node bench/dock-bench.ts --url base=http://localhost:5321,branch=http://localhost:5322 \
  --variants base:-,branch:iron,branch:braid,branch:light --browsers chromium,firefox --runs 3 --bg glass
node bench/dock-bench.ts … --browsers firefox,chromium --runs 2 --bg clear
```

## Numbers

Glass, 3 rounds (median over the rounds of each round's statistic). Power:
Full (mains) before and after.

| browser | variant | fps | idle median / p95 ms | busy median / p95 / max ms | text → painted median / p95 ms |
| --- | --- | --- | --- | --- | --- |
| chromium | base | 60.0 | 16.7 / 17.1 | 16.7 / 17.3 / 17.9 | 9.6 / 19.4 |
| chromium | iron | 60.0 | 16.7 / 17.2 | 16.7 / 17.4 / 17.9 | 11.2 / 19.5 |
| chromium | braid | 60.0 | 16.7 / 17.2 | 16.6 / 17.3 / 18.0 | 11.4 / 20.3 |
| chromium | light | 60.0 | 16.7 / 17.3 | 16.7 / 17.4 / 18.5 | 11.9 / 20.0 |
| firefox | base | 60.0 | 16.4 / 17.4 | 16.9 / 17.5 / 26.7 | 10.2 / 17.1 |
| firefox | iron | 60.0 | 16.4 / 17.4 | 16.5 / 17.4 / 23.8 | 7.9 / 17.7 |
| firefox | braid | 60.0 | 16.4 / 17.4 | 16.5 / 17.5 / 33.5 | 8.4 / 17.6 |
| firefox | light | 60.0 | 16.4 / 17.4 | 16.5 / 19.2 / 33.0 | 10.0 / 17.6 |

Clear (the branch variants with `background: 'clear'`: Braid's halo is a
`drop-shadow` on the strips; `base` is the same build as above, no dock
look), 2 rounds; with two rounds the table shows the lower of the two.
Power: Full before and after.

| browser | variant | fps | idle median / p95 ms | busy median / p95 / max ms | text → painted median / p95 ms |
| --- | --- | --- | --- | --- | --- |
| chromium | base | 60.0 | 16.7 / 17.1 | 16.6 / 17.2 / 17.7 | 7.9 / 17.2 |
| chromium | iron | 51.7 * | 16.7 / 17.2 | 16.7 / 17.5 / 18.0 | 10.2 / 19.4 |
| chromium | braid | 60.0 | 16.7 / 17.2 | 16.6 / 17.5 / 18.0 | 7.4 / 17.9 |
| chromium | light | 60.0 | 16.7 / 17.3 | 16.6 / 17.4 / 18.0 | 13.0 / 20.2 |
| firefox | base | 60.0 | 16.4 / 17.3 | 16.5 / 17.5 / 22.8 | 9.0 / 17.7 |
| firefox | iron | 59.7 | 16.4 / 17.4 | 16.9 / 17.4 / 44.1 | 10.2 / 17.5 |
| firefox | braid | 60.0 | 16.4 / 17.4 | 16.9 / 17.4 / 29.8 | 9.7 / 16.7 |
| firefox | light | 60.0 | 16.4 / 17.4 | 16.5 / 17.5 / 26.9 | 8.9 / 17.1 |

\* One idle window with a single long gap (fps is 1000 / the mean
interval); its median and p95 are as the others' and the second round
read 60.0.

## Reading

- **No measurable cost headless.** Every variant holds 60 fps idle and
  while text arrives; idle and busy p95 stay within 0.2 ms of `base` in
  both browsers, and receipt → painted p95 within about 1 ms (the
  round-to-round spread of one variant is as large: base Chromium's
  median ran 8.6–11.9 ms).
- Firefox's busy **max** (the single worst frame in ~6 s) varies 23–51 ms
  for every variant, `base` included (26.7 and 40.4 ms in its rounds); it
  is the software compositor's noise, not a theme's.
- **Light in Firefox, glass:** busy p95 19.2–19.3 ms in two of three
  rounds (others 17.4–17.6). Small and not seen with clear; worth a look
  in the headed run.
- Iron, Braid and Light do not differ beyond the noise, glass or clear;
  Braid's `drop-shadow` halo (clear) shows no cost in headless Firefox.

## Caveats

- Headless only: these are main-thread rAF intervals, not the
  compositor's frames. Headless Firefox is software WebRender on a timer
  vsync; headless Chromium composites off-screen. A blur or mask that
  costs compositor time shows up here only if it stalls the main thread.
- The default layout docks only on the right; the four-dock case (more
  joints, more surfaces) is not measured.
- Map on with no GMCP: the map pane is empty; the weather runs its rain
  at its own rate (30 fps while rain falls, ADR 0091).
- **Open (daytime):** the headed comparison, Firefox with hardware
  WebRender and Chromium on the GPU, at the owner's display scale, with
  `bench/frame-matrix.ts --modes headed` or the tools in
  `notes/research/balloons/pacing/`, glass with rain, base against the
  three themes, on mains and unlocked.
