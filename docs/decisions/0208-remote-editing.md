# 0208 — Remote editing (MUME.Client Edit/View)

- Status: Accepted (2026-12-12), stage 23 (resumed by the owner,
  2026-12-12).
- Context: MUME can hand a text to the client to edit (mail, notes, board
  posts, descriptions) with `MUME.Client.Edit`, and to show with
  `MUME.Client.View`, when the player has typed `change editor mume` /
  `change viewer external`. WebCockpit subscribes to `MUME.Client 1` but
  answered nothing, so such a player's edits never opened. MUME's help
  `gmcp_mume.client` (read 2026-12-12) adds `allowed-ranges` to Edit and
  counts `max-size` in bytes; since MUME's news of 2026-10-16, board
  write/reply accept characters outside Latin-1.
- Related: `docs/stages/23-remote-editing.md`, ADR 0007 (CHARSET),
  ADR 0013/0015 (key routing), ADR 0051 (scripts' gmcp table),
  ADR 0053 (script panes, temporary placement).

## Decision

1. **The player opts in in the game.** The client never sends `change
   editor` or `change viewer`; the manual explains them (owner,
   2026-10-07).
2. **Edit opens a floating, closable editor pane** per edit session,
   placed like a temporary script pane; several can be open; on the phone
   it is a tab. **View opens a read-only pane** the same way, ANSI colours
   rendered (owner, 2026-10-07).
3. **The text travels in the negotiated charset.** `Write` goes through
   `session.sendGmcp` like every GMCP message: UTF-8 once CHARSET has
   agreed it (always, against MUME), Latin-1 otherwise. The 2026-10-07
   plan to force Latin-1 is dropped: the help page no longer says so.
4. **`max-size` is counted as UTF-8 bytes of `text`.** If MUME counts
   fewer (Latin-1 bytes, code points), the UTF-8 count is never smaller,
   so a text we allow is never too long. Submit is blocked over the limit.
5. **`allowed-ranges`.** As an array of `[start, end]` pairs (inclusive),
   characters outside are marked in the editor and block submit, and the
   editor offers to replace the usual typographic ones (smart quotes,
   dashes, ellipsis, non-breaking space) with plain ASCII. Newline is
   always allowed. As a string (`ansi-sgr`, `emoji`) or absent, the
   client checks nothing and MUME's `Write` result decides. CR is never
   sent: CRLF and CR become LF.
6. **Replies are shown.** A `Write`/`CancelEdit` result that is not
   `true`, and every `MUME.Client.Error`, become a system message in the
   game text; a failed Write leaves the editor open with the text. An
   Edit without a non-negative integer `id` is ignored with a system
   message.
7. **Closing.** Ctrl+S (Cmd+S) submits. ESC or the close button on an
   unchanged buffer sends CancelEdit; on a changed one it asks: submit,
   discard (CancelEdit), keep editing.
8. **Disconnect.** Open editors stay, marked disconnected: their ids die
   with the link, so submit becomes copy to clipboard and download as a
   file. Nothing is sent after reconnect.
9. **Tolerant of the unknowns.** The text is shown as MUME sent it
   (newlines normalised); on submit a non-empty text that does not end in
   a newline gets one, as the line editor gives. The owner's live test
   checks this against real payloads; this ADR gets an addendum if it is
   wrong.
10. **Privacy.** Edit/View text never reaches runs, exports or shared
    replays: the recorder writes a marker with the title and the size
    instead of the body, for Edit, View and our Write; the replay shows
    `[viewed: <title>]` / `[edited: <title>]` and never opens a pane. The
    scripts' `gmcp` table gets `MUME.Client.Edit`/`View` with `id`,
    `title` and `max-size` only, never `text` (owner, 2026-10-07: text
    kept out of recordings and exports).
11. **No MMapper code** (clean room); its behaviour is matched where
    useful: 79-column guide, justify to 79, quote lines, no soft wrap.

## Consequences

- A player with `change editor mume` set from MMapper now gets a working
  editor instead of a silent prompt (the stage 77 report of 2026-11-22).
- Old runs that recorded Edit/View before this change keep the text;
  nothing rewrites them.
