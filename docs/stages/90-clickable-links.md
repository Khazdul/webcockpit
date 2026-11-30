# Stage 90: Clickable links in game output

**Status: done. Released 0.31.0 (2026-12-01); the owner verified it live.** ADR 0187.

## Background

MUME news (2026-11-30): "For some clients the game may now emit clickable
links, typically in help text and such. Using `change url` you can set
this to auto, on, or off." In the game the owner's `change url` says:
"Clickable links are set to auto, which is on for your client."

## Findings

1. **The format is an XML tag, not OSC 8.** MUME's `help change_url`:
   "MUME sends links to clients it knows can show them (such as Mudlet,
   powwow, and the kitty, WezTerm, and Ghostty terminals), and as `<link>`
   tags in XML mode". `auto` = "send links if your client is known to show
   them, or in XML mode". `help change_xml` lists `link` (`href`): "a
   clickable link; has an `href="<url>"` attribute (not sent with
   `change url off`)". WebCockpit runs in XML mode
   (`MUME.Client.XML {"enable":true,"silent":true}`), which is why `auto` is on
   for us.
2. **The line layer already parses it.** `src/text/assembler.ts` turns
   `<link href="…">ESC[33mhttps://…ESC[0m</link>` into a line whose `tags`
   holds `{tag:"link", start, end, attrs:{href}}`, with entities decoded
   (`&amp;` → `&`). Checked with a throwaway unit test on 2026-11-30.
3. **Nothing renders it.** The output pane (`src/ui/output-pane.ts`) builds
   rows from style runs only and writes text through text nodes. The link
   shows as plain yellow text, as before the news.
4. **Substitutions drop tags.** The script engine's display copy keeps
   `tags` unless a substitution changed the line
   (`src/script/engine/engine.ts`, `tags: substituted ? [] : line.tags`).
   A substituted line would lose its link.
5. **Run logs drop tags.** `Line.raw` keeps only SGR, so a recorded run
   (and its replay) has no `<link>`. The 2026-11-30 run log
   (`help discord`) cannot show what MUME sent for this reason. It also
   shows the text the same as a Cockpit log from 2026-09-26.
6. **At the login prompt MUME sends no links.** A WebSocket probe on
   2026-11-30 (TTYPE WebCockpit, Mudlet, TinTin++, xterm, MTTS) got
   `Help files … at ESC[33mhttps://mume.org ESC[0m` after `?`, with no tag
   and no OSC. XML mode is not on yet at that point.
7. **No reference client handles it yet.** Neither MUME/play-mume nor
   MUME/MMapper had link code on 2026-11-30.
8. **The other two news items need no work.** The game's `link` command
   showed "Round-trip time: 30.1 ms (WebSocket ping)". The browser answers
   WebSocket pings itself. The Char.Vitals precision change gives us better
   data through the existing exact/band logic (`src/gmcp/char.ts`).

## The owner's answers (2026-11-30)

- A plain click opens a new tab; a drag over a link still selects and
  copies; a tap on a phone opens it.
- Only MUME's own `<link>` tags; no linkified bare URLs.
- Hard requirement: play must not get slower in any way.

## As built

1. **Output pane** (`src/ui/output-pane.ts` `renderLine`): a line whose
   XML spans include `link` gets `<a class="wc-link" target="_blank"
   rel="noopener noreferrer" draggable="false">` over each link range
   with an `http:`/`https:` `href` (anything else is plain text). The text
   is cut at run and link boundaries; text stays text nodes. Look: the
   run's colour, a faint dotted underline in that colour, solid on hover,
   pointer cursor (`src/ui/ui.css`). Lines without a link tag are built
   exactly as before after a scan of their few XML spans.
2. **Drag and click**: Chromium never starts a selection on a press in a
   link, so a press lifts the link's `href` until the button comes up
   (one delegated `mousedown`); a click that ends a selecting drag opens
   nothing (one delegated `click`). The split scrollback's tail clones
   keep the links.
3. **Substitutes** keep the links they leave whole, moved; a link inside
   replaced text is lost (`keepLinks`, `src/script/engine/runs.ts`).
4. **Run logs**: unchanged; a replay shows the URL as plain text.
5. **Tests**: `tests/unit/output-pane.test.ts` (links: identical DOM
   without links, ranges across runs, several links, scheme filter,
   background rows, clones, click after drag),
   `tests/unit/script-engine.test.ts` (substitute keeps links),
   `tests/e2e/links.spec.ts` (attributes and look, click opens a tab,
   drag selects and copies and opens nothing, split tail),
   `tests/e2e/phone-links.spec.ts` (tap opens a tab).
6. **Cost** (ADR 0187, Consequences): no measurable change on lines
   without links; a link line ≈ 1.6–3.3 µs more to build.

## Tasks

- [x] Investigation (above)
- [x] The owner's answers
- [x] Plan, ADR 0187, build, tests, benchmark before/after
- [x] The owner's test and feedback

## Test guide (owner)

Open the dev build and enter MUME (XML mode is on by itself; `change
url` should say "auto, which is on for your client").

1. Type `help discord`, and `help change url`. The URLs show in their
   usual yellow with a faint dotted underline; under the mouse it turns
   solid and the cursor is a hand.
2. Click a URL: it opens in a new tab. The game tab keeps the focus in
   the command line when you come back.
3. Drag over a URL (start inside it, and once start before it): the text
   is selected and copied (paste somewhere to check); no tab opens.
4. Scroll back (PgUp) so the split shows, with the link in the lower
   part: click it there too.
5. On the phone (or tablet): tap a URL; it opens in a new tab.

Feedback wanted: is the underline too faint, too strong, or right? Should
a single click open the link, or should it need Ctrl/Cmd+click after all?
Anything slower or odd in play?

## Feedback

- Owner, live (2026-12-01): "testat och det ser bra ut." No changes
  wanted to the look or the click.
