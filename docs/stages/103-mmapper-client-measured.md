# Stage 103: MMapper's own client measured

Status: Done (2026-12-11), released in 0.32.1. A small measuring stage after the 0.32.0
release (stage 102).

## Why (the owner, 2026-12-10)

Someone asked whether the report could also measure the client built into
MMapper. The owner: measure it if possible; no text about it on About, but
add it to the chart on the latency page.

## Plan

1. **The bench:** a mode `mmclient` in `commit-bench.mjs`. MMapper (the
   flatpak, as in every terminal row) is started with its Client Panel
   shown and Play pressed, and its window stays on the measured workspace.
   The ruler is the project's: server write → MMapper's first Wayland
   commit with a new buffer after it. The server sends the same bytes as
   for the `tt++ through MMapper` row (no GMCP to the client).
2. **M70:** a series of four cells: MMapper's client and tt++ through
   MMapper, each with text on its own (`u`) and a typed `l` (`c`). Both
   power profiles, ABBA by block as M69, four runs a cell and profile.
   tt++ through MMapper is measured again as the check that the machine
   reads as it did in M69.
3. **The report:** one more bar on both charts of `public/latency.html`,
   from M70 (ADR 0192 addendum). Nothing on About.
4. **Publishing:** the page is in the site. It goes out with the next
   release, on the owner's word.

## Tasks

- [x] The bench mode `mmclient` and its smoke runs (e570e8d6)
- [x] `series-103-m70.sh`, `m70-numbers.mjs` (2bdefcb6, b946acfe), M70 run
- [x] M70's tt++ against M69's: the same within the run-to-run spread
- [x] The chart's new bar; `--check` clean; About unchanged (64c79c5a)
- [x] ADR 0192 addendum (64c79c5a); the page's "MMapper hidden" corrected; progress; commit

## The bench mode

- MMapper runs on native Wayland (`QT_QPA_PLATFORM=wayland` forced so a
  fallback cannot pass unseen), with a private copy of the owner's settings
  without its `Window State`, so the default docks show the Client Panel.
  The owner's Hyprland rule pins and floats MMapper; for this mode the bench
  unpins it and gives it the workspace's whole tiling area.
- Space does not press the panel's Play button, so `wlclick.c` (built to
  `~/.cache/webcockpit-latency/wlclick`) clicks it through the compositor's
  virtual pointer. Then the input line has the focus and wtype's `l` +
  Enter land there.
- The measured surface is MMapper's main window. The map is a subsurface of
  its own. At rest the main window commits about twice a second (the input
  caret's blink, a 20 × 36 px damage). The reducer takes the first commit
  taller than 40 px. In M70 a blink never came first (0 %), and the plain
  first-commit rule gives the same medians.
- The flatpak's older libwayland stamps WAYLAND_DEBUG with a 32-bit ms
  clock that wraps every 71.6 min; the parser unwraps it.

**Found on the way (concerns every "through MMapper" row since M41):** the
owner's Hyprland rule pins MMapper (floating, a third of the screen, on
every workspace). The bench moved it to workspace 8 and its header said
"window on hidden workspace 8", but a pinned window shows on every
workspace: in M69 (and before) MMapper's window sat visibly over the
measured tt++, Mudlet, Cockpit and powwow windows. The bench checked only
the workspace id. Close to real play (MMapper beside the client), but not
what the header claimed. M70's tt++ row ran the same way, so it compares
with M69. The rule file (`~/.config/hypr/config/rules.lua`, last changed
1 November) predates M69; seen live in this stage's smoke, not in M69's own
dumps (they record only the workspace). The report said "with its window
hidden, which is its best case" (live since 0.32.0): now it says the window
stayed on screen as a small floating window with its map, and the limit
"MMapper hidden" became "MMapper small". No figure changes.

## M70

2026-12-10 23:07–23:51, 32 runs of 80 sends, none left out, 8 blocks
`pbbppbbp`, mains, unlocked; workspace 9 cleared first (the owner's kitty
moved to 6 and back), so the measured window was full size as in M69.
Numbers `notes/research/latency/review/m70-numbers.json`; raw
`~/.cache/webcockpit-latency/s103`.

Mean of run medians / mean slow tenth, ms:

| | perf, text | perf, typed | bal, text | bal, typed |
|---|---|---|---|---|
| MMapper's client | 2.6 / 3.0 | 2.8 / 3.5 | 6.3 / 7.9 | 8.5 / 10.4 |
| tt++ through MMapper (M70) | 6.4 / 10.9 | 6.4 / 10.4 | 7.9 / 11.8 | 8.5 / 12.8 |
| tt++ through MMapper (M69) | 6.6 / 10.8 | 6.2 / 10.3 | 7.9 / 11.9 | 8.6 / 12.8 |

- The check holds: tt++ through MMapper is within 0.2 ms of M69 in every
  cell. M70 may stand beside M69.
- MMapper's own client is faster than tt++ on performance (about 4 ms
  typical, 7–8 ms in the slowest tenth), second only to powwow (1.7 / 1.1)
  and ahead of Mudlet (4.2 / 3.8). On balanced it is level with tt++ for a
  typed command and a little faster for text on its own.
- MMapper's CPU 0.7–3.6 %, package power as tt++'s.

## The report

MMapper's own client is the second bar on both charts (after powwow),
in Mudlet's blue (a program with a window of its own), footnote ⁵; "How we
measured" names the short series. The build checks M70's tt++ against
M69's (0.5 ms), the day, the order of the series and the MMapper version.
About is unchanged (`--about` identical). Not published: `public/` goes out
with the next release.

## Test guide

- Open `public/latency.html` from the dev server (or the PNGs
  `public/latency/chart-1-main.png`, `chart-2-balanced.png`).
- Look at the new bar and footnote ⁵, and "How we measured".
- Feedback wanted: the bar's colour (Mudlet's blue), and whether to release
  this as 0.32.1.
- Open: the balanced chart's caption says "the browsers and Mudlet are
  later" on balanced; MMapper's client is too (2.6 → 6.3). Not false, not
  complete; left for the owner (no new verdict prose).

## Owner feedback and release (2026-12-11)

- The balanced chart's caption: the owner chose to name MMapper's own
  client among the clients later on balanced (the build checks it by the
  rule, as the others).
- "Publicera sen": 0.32.1 (no app code changed since 0.32.0; the report,
  its charts and the research tools). `npm run build:site` locally 36
  passed; `main` and `v0.32.1` pushed; the production deploy green;
  `npm run test:prod` 36 passed; `/latency` on mumecockpit.com shows the
  new bar.
- The player's questions in the forum (what the two bars mean; whether a
  bare console is faster) answered by the owner with drafts from this
  session: both bars time the server's text to the picture, the second
  for the reply to a typed command; a console was not measured and would
  skip only the compositor's step.

