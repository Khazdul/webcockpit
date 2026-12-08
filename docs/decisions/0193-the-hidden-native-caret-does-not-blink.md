# 0193 — The hidden native caret does not blink

- Status: Accepted (2026-12-05), stage 94. Technical; nothing the player
  sees changes.
- Extends: ADR 0191 (a page at rest paints nothing).
- Related: ADR 0044 (the page draws its own caret, `.wc-caret`),
  `docs/stages/94-text-as-fast-as-a-terminal.md` ("Chromium: one reply
  traced", M18), `src/ui/ui.css` (`.wc-input-field`),
  `tests/e2e/still-page.spec.ts`.

## Context

The command line hides the browser's caret (`caret-color: transparent`
on `.wc-input-field`) and draws its own (`.wc-caret`), because the native
caret cannot be a block or an underline. ADR 0191 stopped the page's own
caret from blinking by default, so that a page at rest writes nothing.

A Chrome trace in stage 94 showed that the page still was not at rest in
Chromium: Blink blinks the native caret of the focused field every
600 ms even when it is transparent. Each blink is a full frame of about
6 ms that ends in a 1 × 18 px `wl_surface.commit`, 1.66 times a second,
with nothing to see. About 3 % of replies waited a tick for it.

## Decision

`.wc-input-field` carries `caret-animation: manual` beside
`caret-color: transparent`. It is plain CSS on the one rule that hides
the caret (the desktop `<input>` and the phone's one-row `<textarea>`
share the class); there is no script and no setting.

- **Only where the native caret is hidden in favour of ours.** That is
  the command line and nothing else. Every other field (the kit's
  fields, the editors, the Comm pane's line, the Look controls) shows the
  native caret in a colour of its own and keeps the browser's blink.
  `.wc-dock-surface` uses `caret-color` only to carry an ink for the dock
  layer to read; it is not editable and has no caret.
- **Our own caret is not touched.** `.wc-caret` is an element of the
  page; its blink (`appearance.cursorBlink`, off by default, ADR 0191) is
  a class toggled by a timer and does not depend on the property.
- **A browser without the property drops the declaration** and behaves
  as before. Firefox 161.0.1 (the installed release, asked through
  `@supports` in a headless window) and Playwright's Firefox do not
  support it; Chromium does.

## Evidence

- **The commits at rest** (Chromium 158, the stage's trace probe): 1.66
  a second without the rule, 0 with it.
- **No pixel changes.** Headless on the trial build (`trial/94`, now tag `archive/trial-94`), and
  again on this branch: screenshots of the cockpit with text typed in the
  command line are byte for byte the same with `manual` and with `auto`,
  in Chromium and in Playwright's Firefox.
- **No latency effect** (M18, two rounds of 80, median / p90 ms):
  unprompted text 14.2 / 19.5 and 14.5 / 19.6 against 14.2 / 20.0 and
  14.5 / 20.4 without; after a typed command 19.4 / 32.8 and 22.2 / 36.0
  against 23.0 / 34.9 and 21.3 / 33.7. All within the spread between two
  runs. The rule is built for ADR 0191's aim, a page at rest that draws
  nothing, not as a latency lever.
- `tests/e2e/still-page.spec.ts` keeps it: the command line's computed
  `caret-animation` is `manual` where `CSS.supports` knows the property
  (skipped elsewhere).

## What was not done

M18 tried three more page-side candidates from the same trace:

- **Own compositor layers (`cr-layers`)**: `will-change: transform` on
  the Character card and the input slot. About 1 ms in the typical and
  2–4 ms in the slow tenth for unprompted text in Chromium, but it
  changes 16 133 pixels of the cockpit there (where was not looked at).
  It is not free of looks, so it is left to the owner.
- **The tail chunk without containment (`tail-open`)**: no effect in
  either browser; the micro-benchmark that suggested it does not carry to
  the page. Not built.
- **No second caret frame from `selectionchange` (`no-selraf`)**: no
  effect. Not built.

## Consequences

- In Chromium a cockpit at rest, with the command line focused, commits
  no frames for the caret. Nothing visible changes in any browser.
- Firefox is unchanged until it supports the property. Whether its
  transparent caret costs frames at rest was not measured.
- A new field that hides its native caret for a drawn one takes both
  declarations together.
