# Stage 90: Clickable links in game output

**Status: investigation done (2026-11-30); the plan waits for the owner's
answers to the open questions.**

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

## Open questions for the owner

- How a link looks and is clicked: one click opens a new tab, and a drag
  over it still selects and copies (recommended). Or Ctrl/Cmd+click only.
- Which links: only MUME's `<link>` tags (recommended to start with). Or
  also bare `https://` text, e.g. a URL a player narrates or in a replay.

## Draft plan

1. Output pane: a row with `link` tags gets `<a>` elements for those
   ranges (`href` only `http:`/`https:`, `target=_blank`,
   `rel="noopener noreferrer"`), text still through text nodes. A drag
   still selects. Split-scrollback clones keep the links.
2. Script engine: a substitution keeps a `link` tag when its range is
   untouched, or maps it. Decided in an ADR.
3. Optional: run logs keep the links (format change, ADR 0016 addendum) so
   replays show them.
4. Tests: unit (tag → anchor ranges, scheme filter), e2e with a replay
   fixture holding `<link>`.

## Tasks

- [x] Investigation (above)
- [ ] The owner's answers
- [ ] Plan, ADR, build, test guide
