# 0187 — Clickable links from MUME's `<link>` tags

- Status: Accepted (2026-11-30), stage 90, on the owner's decisions of
  2026-11-30
- Related: ADR 0003 (MUME XML), ADR 0044 (output pane rows), ADR 0117
  (split scrollback), ADR 0075 (touch: no copy on tap),
  `src/ui/output-pane.ts`, `src/script/engine/runs.ts`.

## Context

MUME now sends clickable links. In XML mode (ours) they come as
`<link href="https://…">ESC[33mhttps://…ESC[0m</link>`; the assembler
already turns them into `Line.tags` entries `{tag:'link', start, end,
attrs:{href}}`. The owner: a plain click opens a new tab, a drag over a
link still selects and copies, a tap on a phone opens it; only MUME's own
tags become links (no linkified bare URLs); and play must not get slower
in any way.

## Decision

1. **Rows.** `renderLine` scans the line's XML spans for `tag ===
   'link'` (a few spans per line in XML mode). Without one the row is
   built exactly as before (byte-identical DOM). With one, a link whose
   `href` parses as a URL with protocol `http:` or `https:` (empty,
   reversed or overlapping ranges dropped, a range past the text clamped)
   becomes `<a class="wc-link" href target="_blank" rel="noopener
   noreferrer" draggable="false">`. The text is cut at every run and link
   boundary; inside a link every piece is a span (styled by its run or
   plain), so the faint dotted underline (solid on hover) is drawn in
   each run's own colour. Text stays text nodes; the `href` is the
   parsed URL's `href`. Any other scheme (`javascript:`, `data:`, …) and
   a missing `href` render as plain text. A link line never becomes a
   background row (ADR 0044 rule 5); such lines do not occur.
2. **Press, drag, click.** Chromium never starts a selection on a press
   inside an `<a href>` (only with Alt), whatever `draggable` says. So one
   delegated `mousedown` on the pane lifts a pressed link's `href` until
   the button comes up (a capture `mouseup` on the window puts it back,
   before the pane's own copy and before the click). The press then
   selects like any text in both browsers. One delegated `click` on the
   pane cancels the click that ends a drag which selected text (the
   pane's mouseup records that; the mouseup has already moved the focus
   to the input and may have dropped the selection, so the selection
   itself cannot tell). A plain click and a tap open the link natively;
   middle click, the context menu and the hover URL are the browser's.
   No listener per row; no work per frame.
3. **Split scrollback.** The tail's rows are `cloneNode(true)` copies;
   the anchors and their attributes come along, and the pane's delegated
   listeners cover the tail.
4. **Substitutes.** A substituted display copy used to drop all tags.
   It now keeps the `link` spans the substitutions leave whole (those
   before a replaced range as they are, those after it moved by the
   length change), and drops the rest, as before. The work is done only
   when a substitution actually replaces text on a line that has tags. A
   script replacement (`LineEdit.replace`) still drops all tags.
5. **Run logs** are unchanged (`Line.raw` keeps only SGR): a replay
   shows the URL as plain text. Accepted for now.

## Consequences

- Cost, measured 2026-11-30 (on battery, headless; a micro-benchmark of
  `renderLine` on 1 000 XML-mode-like lines with `room`/`name`/`exits`/
  `prompt` spans, main against this stage, median of 15): Chromium
  1 039–1 045 → 1 044–1 048 ns per line, Firefox 2 000–2 015 →
  2 004–2 026 ns (noise level). A link line costs ≈ 2.8 µs (Chromium)
  and ≈ 5.4 µs (Firefox) against ≈ 1.2 / 2.1 µs as plain text. The
  browser bench (`--quick`, budgets, play, colour, scroll) shows no
  change beyond run-to-run noise.
- A link inside a substituted part of a line is lost (the substitute
  owns that text).
