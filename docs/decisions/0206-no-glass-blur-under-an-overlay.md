# 0206 — No glass blur under an overlay

- Status: Accepted (2026-12-09, reviewed r37:
  `notes/research/latency/review/r37-account-mark-m65.md`), stage 101, the
  owner's addition of 2026-12-09 (the account "working" mark). Measured by
  M65 (two bench builds that differ only by this change). Merged as
  `2af6c311`.
- Context: ADR 0203 stepped the account mark (`wc-so-breathe`) at 20 Hz.
  M61 still measured it at +6.4 W over the start page under
  `layout.frame_rate` 0 (review r31 F6), on markup put on the start page,
  not the real UI.
- Extends: ADR 0127 (where the glass is blurred), ADR 0203.
- Related: `src/chrome/kit/look-overlay.css` (the rule),
  `tests/e2e/overlay-blur.spec.ts`,
  `notes/research/latency/account-mark-101/` (the real-UI harness, the
  diagnostic spec, the bench build and the fake account API server, M65's
  runner and reducer).

## What each step costs (the diagnosis)

The real UI was reached for the first time in a bench: a production build
(`build-bench.mjs`: one build-time change, `automated()` answers false, so
the page calls the API under webdriver) served with the e2e fake of the
account API (`serve-bench.mjs`, `fake-api.ts`). Each run logs in for real,
opens the Account page and presses Log out. The dialog's first phase
("Looking at what is on this device…", the mark pulsing) waits on
`navigator.locks.query()`, which the run replaces just before the press
with one that never answers. The baseline is the same dialog with the
mark's `is-pulse` taken off.

- **The step works as built.** 20 steps, 20 restyles, 20 display lists and
  20 composites a second (a Gecko profile in the system Firefox 161,
  `m65-diag/prof-dialog.json`); nothing else moves.
- **Each step is a whole Firefox frame.** Gecko sends the page's whole
  display list to WebRender for any change, and WebRender builds and
  renders a whole frame. In the profile: about 4.5 ms of the content
  process's main thread and about 6 ms of WebRender's threads a step.
- **The mark's size does not matter.** The mark drawn in a 7 px canvas of
  its own on a 50 ms timer (no CSS animation, no display list:
  MozAfterPaint 0/s) cost the same (CPU 26 % against 28.6 %).
  `will-change: opacity` and `contain` did not change it.
- **The page's backdrop filters are drawn again in every frame.** Under the
  Log out dialog the Account page keeps seven: its window (584 × 684 px,
  `blur(9px) saturate(1.1)`) and six glass buttons. Without them (the rule
  below, injected) a step costs a third less: CPU 28.4 → 19.1 %, 6.1 →
  4.5 W (Playwright's Firefox, `m65-diag/diag5.txt`). Hiding the whole page
  under the dialog gave about the same (16.6 %). The key-capture dot (M61,
  +0.5 W) moves over the profile editor, which has no backdrop filter.
- **M61's +6.4 W** was the same thing on the start page: its markup lay on
  the start page, whose menu window is blurred glass
  (`blur(9px) saturate(1.1)`, 344 × 377 px) over the sky.

## Decision

A frame drawn under an overlay keeps its glass but not the glass's blur:
`.wc-stack > .wc-frame[hidden][data-under] * { backdrop-filter: none }`.
It covers every dialog over every start-surface page and window page, not
only Log out, because any moving thing in a dialog pays the same cost. The
rule names every descendant because the blur comes from several rules and
tokens (`.wc-lk-win`, `--lk-glass-blur`).

**The look.** Under the veil the change is at most 3/255 settled and 7/255 at the first frame of the veil's fade (Playwright's Chromium, review r37; its top-frame control differs by 168/255). Playwright's Firefox screenshots do not show the blur (control 2/255), so they prove nothing here. When the dialog goes the blur is back at once.

## What this does not fix

- The fixed cost of a Firefox frame. With the blur gone a step still
  costs about 1–2 W at 20 steps a second (M65). Only fewer steps would cut
  it, which is the look the owner approved (20 Hz): a proposal, not built.
- The mark in the start menu's owner row (a sync running): it lies on the
  menu's own blurred glass, which is the top frame. Measured at +2.6 W
  (Playwright's Firefox, `diag5.txt`); not changed.
- The Account page's sync section while it syncs: the page is the top
  frame, its glass keeps its blur.

## Consequences

- **Watts (M65, 2026-12-09 15:31–15:50).** Bench builds A = main
  e2eb598c, B = this change 5281c506 (`git diff -- src` patch-id 06f9698a,
  the CSS rule alone), each served with its own fake API; ABBA by build,
  workspace 9, mains, `balanced`, unlocked, Hyprland idle 0.0–0.1 %, the
  load guard before every run; 40 s after 5 s settle; the real Log out
  dialog, a real login each run. Prediction `s101/notes-m65.txt` (15:30)
  before the first run; table `s101/m65-reduced.txt`.

  | browser, state | main W (CPU) | this W (CPU) | this − main |
  |---|---|---|---|
  | Firefox 161, `frame_rate` 0, dialog (2) | 6.20 (31 %) | **4.96** (21 %) | **−1.24, different** |
  | the same, no mark (2) | 3.24 (7 %) | 3.25 (6 %) | +0.01, level |
  | Firefox 161 as installed, dialog / no mark (1) | 6.37 / 3.37 | 4.43 / 3.24 | −1.94 / −0.13, check |
  | Chromium 158, dialog / no mark (1) | 4.53 / 2.88 | 3.69 / 2.59 | −0.84 / −0.29, check |

  The mark's own cost (dialog − no mark) under `frame_rate` 0: +2.96 →
  +1.71 W. Every run: `wc-so-breathe` paused and moving, 20 paints a
  second (Firefox); 7–15 backdrop filters under the veil on main, 0 here.
  The prediction held in every `frame_rate` 0 cell; it missed in size for
  Firefox as installed (−1.94 against at most −1.0) and Chromium (−0.84
  against level): both redraw the page's filters with each step too.
- **Not clean in M65.** Each served build kept one fake server for its
  eight runs, so every login added a session: the Account page listed
  more devices (and glass buttons) run by run (main's filters under the
  veil 7 → 15). Both arms had the same number of runs in the same ABBA
  order, so the comparison holds; the absolute figures drift a little.
  Also: a foreign Chromium (the owner's) ran through the series; B's 4.35/5.57 W runs had the same page CPU (21 %), so the spread is outside the page; two no-mark runs painted (20/s, 13/s), unexplained. The CPU figure (31 → 21 %) is the robust one. No method
  review before the series (time); reviewed after it (r37).
- M65's main `frame_rate` 0 dialog runs had 13–14 backdrop filters under the veil, not 7 (the fake server's sessions). The −1.24 W is for that page; for one device the diagnostic's −1.6 W (`diag5`, Playwright's Firefox) is the closer figure, with no series behind it.
- A dialog opens with one more restyle of the page under it (the filters
  go), and closes with one (they come back).

## Addendum, 2026-12-09: the release review

- The account "working" mark that motivated the rule was made still the
  same day (ADR 0203's addendum, M66). No known moving thing is under a
  veil today.
- The rule stays, as a cheap general guard: whatever moves under an
  overlay later does not redraw the page's glass.
- M65's gain in watts (6.20 → 4.96 W; the runs 6.18/6.21 against
  4.35/5.57) is within the runs' own spread. The page's CPU share
  (31 → 21 %) is the usable evidence.
