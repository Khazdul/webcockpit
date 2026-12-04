# Round 1: what the two reviews asked for and what was decided

Reviews: `r1-method.md`, `r1-reader.md` (2026-12-04). Decided by the main
session; "M n" is the method review's finding n, "R" the reader's review.

## Accepted, measured again in round 2 (`series-2026-12-04-r2.txt`)

- **M1, tt++'s 10 ms tick and the fixed 40 ms delay.** Accepted as shown.
  The bench has `WC_JITTER`; every "after a command" scene now uses 45 ± 15
  ms. Kitty at fixed delays 36–50 ms tests the predicted sawtooth.
- **M2, which commit holds the text.** Accepted as an open question. The
  dump now holds every commit with its damage, the Wayland log is kept, and
  Firefox reports its paint events (`MozAfterPaint`, with the pref) in the
  validation runs, default and quiet. The pixel oracle is not built in this
  round (a new Wayland client; too large for the time).
- **M4, one key source.** `wtype` (installed by the owner) types for kitty,
  Firefox and Chromium, and the key's time is the client's own
  `wl_keyboard.key`. It did not reach Mudlet in its rootful Xwayland: Mudlet
  keeps XTEST, with the injection as the key's time.
- **M5, the first line after a quiet spell.** `WC_PAUSE`: 50 sends, then ten
  spells of 20 s, all five clients.
- **M6, statistics.** The clock is now `performance.timeOrigin +
  performance.now()`; run order is shuffled; two more rounds of the command
  scene and one of unprompted text. The report is to give shares ("within
  one refresh") and ranges, and to say which differences are inside the
  noise.
- **M7, cost.** Firefox against `layout.frame_rate` 0 as A B A B, 100 s of
  text and 100 s at rest, package and `psys`, default and quiet, with kitty
  and Chromium once each. The weather is not pinned (no switch for it yet).
- **R, all of (e):** the page's words follow the numbers ("within N ms", the
  browser and the scene named, the pulse "at the login prompt", the wait
  after the hand-over not called equal).

## Accepted for the page (round 2 build)

- Two layers with `<details>`; the four-question answer on top; "How big is
  10 ms"; the charts as the client's share on one axis with the refresh as a
  ruler; lining numerals; one name per thing; a chooser table and safer
  Firefox steps with an undo; tables with a sticky first column.

## Not done, and why

- **M3, the glass.** A flip trace needs root and `bpftrace`; not in this
  round. The page says plainly that nothing after the hand-over is measured
  and that a browser on its tick may lose more there.
- **M8, GMCP for the desktop clients, real profiles, a fight's load, other
  tabs, a long session.** Not in this round; listed as not measured.
- **M7, other pages under the Firefox setting.** Not in this round; the
  recommendation is worded as an experiment in a profile of its own.

## Ideas for WebCockpit itself (kept apart from the report)

See `../webcockpit-ideas.md`.
