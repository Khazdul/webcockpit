# Stage 23 — Remote editing

**Status: in progress (resumed by the owner 2026-12-12: "time to bring in
the functionality, in this session").** Parked 2026-10-07 to 2026-12-12;
the research and the owner's choices below are from then. The plan was
rewritten on 2026-12-12 against MUME's current help page (see "Protocol
as of 2026-12-12") and ADR 0208.

The separate probe (Part 0) is dropped: the owner's live test after the
build settles the remaining facts, and the client is built to be tolerant
of them (ADR 0208 point 9).

Owner request 2026-10-07: built-in support for MUME's remote editing.
When MUME asks the client to edit a text (mail, notes, board posts,
descriptions), a pane opens as a small text editor. Texts MUME sends to
be viewed are shown in a read-only pane.

Found by the GMCP audit of 2026-10-07: WebCockpit subscribes to
`MUME.Client 1` (`src/net/gmcp.ts`) but nothing handles
`MUME.Client.Edit`/`View`. A player with `change editor mume` set (for
example from MMapper) gets an edit session that never opens, and viewed
texts are shown to nobody. The recorder also stores these messages, so
mail and board text ends up in runs and shared replays.

Spec §2.1 (session), §5 (stage table); ADR 0013/0015 (key routing),
ADR 0055 (script pane text fields), ADR 0051 (scripts, gmcp table).

## Owner decisions

- 2026-10-07: **Edit is a floating, closable pane**, placed like a
  temporary script pane. The game stays visible; several edits can be
  open; on the phone it is a tab.
- 2026-10-07: **View is a read-only, scrollable pane**, also closable.
- 2026-10-07: **WebCockpit only explains** how to switch it on
  (`change editor mume`, `change viewer external`) in the manual and
  About. The client never sends these game commands itself.
- 2026-10-07: **Edit/View text is kept out of recordings and exports.**
  A replay shows only a marker such as `[viewed: <title>]`.

## Protocol (research 2026-10-07)

Sources: mume.org/help `gmcp_mume.client`, `change_editor`,
`change_pager`, `local_editor`; MMapper 26.06 `src/mpi/` read as a
behaviour reference only (clean room, no code).

Server → client:

- `MUME.Client.Edit {id, title?, text, max-size}`: open an editor. The
  client must answer with `Write` or `CancelEdit`.
- `MUME.Client.View {title?, text}`: show text. No id, no reply.
- `MUME.Client.Write` / `MUME.Client.CancelEdit {id?, result}`: reply to
  ours; `result` is `true` or an error text. MUME prints nothing itself,
  so an error must be shown.
- `MUME.Client.Error {message}`: protocol error; no Write reply follows.

Client → server:

- `MUME.Client.Write {id, text}`: ISO 8859-1 only, no NUL, at most
  `max-size` bytes.
- `MUME.Client.CancelEdit {id}`.

The player opts in with `change editor mume` and `change viewer
external`; the GMCP subscription alone is assumed not to be enough.

MMapper behaviour worth matching: one window per session, monospace,
about 80×24, no soft wrap; Ctrl+S submits; a 79-column guide and long
lines marked; justify to 79 (like MUME's `%j`); quote lines; closing an
edited buffer asks first, closing an unedited one cancels; on
disconnect the buffer is kept and offered for copy/save. MMapper ignores
`max-size`; we should not.

## Protocol as of 2026-12-12

MUME's help `gmcp_mume.client` (generated 2026-12-10) differs from the
2026-10-07 reading, after MUME's news of 2026-10-16 (characters outside
Latin-1 in say, tell, narrate, `info <format>`, board write/reply):

- `MUME.Client.Edit` has a new field `allowed-ranges`: an array of
  `[start, end]` code-point pairs, or one of the strings `ansi-sgr` or
  `emoji`. "The allowed ranges can be different for different texts."
- `max-size` is "the max number of bytes the `text` field in the
  corresponding write response may contain".
- `Write` is no longer said to be ISO 8859-1. Nothing on newlines.
- `MUME.Client.XML` (client → server) is listed; we already send it.
- `change viewer off|simple|external`, default `simple`;
  `change editor line|mume`.

Open facts for the owner's live test (no longer a separate probe):
real payloads (title, `max-size`, `allowed-ranges`, trailing newline),
whether `Write` wants a trailing newline, what happens to two edits at
once and to an edit at disconnect.

## Plan (2026-12-12)

The design is ADR 0208. In short:

### A. Privacy

- The recorder keeps `MUME.Client.Edit`/`View` and our `Write` out of
  runs: a marker with title and size instead of the text.
- The replay shows `[viewed: <title>]` / `[edited: <title>]`; replay and
  the log player never open an editor or viewer.
- Scripts' `gmcp` table: `MUME.Client.Edit`/`View` with `title`, `id`,
  `max-size` only, never `text`.

### B. Session model

- A remote-edit service keyed by MUME's id: open → submitted / cancelled,
  or disconnected. View has no id.
- `Write`/`CancelEdit` through `session.sendGmcp` (the negotiated
  charset, UTF-8 in practice). Bytes counted as UTF-8.
- `allowed-ranges` as code-point pairs is checked; the strings are passed
  on without a client check.
- `Write`/`CancelEdit` error results and `MUME.Client.Error` as system
  messages; an Edit without a non-negative integer id is ignored with a
  system message.
- Disconnect: open edits stay open, marked disconnected; submit becomes
  copy / download.

### C. Edit pane

- Floating, closable (temporary-pane placement), title from MUME; phone:
  its own tab.
- Plain-text CodeMirror: monospace, no soft wrap (no column guide: ADR 0208 addendum 3), long
  lines and characters outside `allowed-ranges` marked.
- Status row: line/column, bytes of `max-size` (submit blocked over it or
  with characters not allowed), checks.
- Ctrl+S submits; ESC with changes asks (submit / discard / keep
  editing), without changes cancels; ESC in the pane does not open the
  menu.
- Justify paragraph/selection to 79, quote lines; when characters are
  not allowed, offer to replace the usual ones (smart quotes, dashes,
  ellipsis, non-breaking spaces) with plain ones.

### D. View pane

- Floating, closable, read-only, scrollable; ANSI colours rendered;
  several can be open; phone: a tab.

### E. Docs

- Manual: what remote editing is, `change editor mume` and `change
  viewer external` (and back: `line`, `simple`), the keys. About: one
  line. The script manual's GMCP chapter: what scripts see.

### F. Tests

- Unit: session model, byte count, allowed ranges, justify, quoting,
  privacy in recorder/export/replay, scripts' gmcp table.
- E2E with a fake socket: Edit opens the pane, Ctrl+S sends Write, ESC
  flow, not-allowed characters block, View pane, disconnect, replay shows
  only a marker.

## Tasks

- [x] Research protocol and MMapper behaviour (2026-10-07)
- [x] Owner decisions (2026-10-07)
- [x] Parked by the owner (2026-10-07)
- [x] Resumed; plan rewritten against the current help page (2026-12-12)
- [x] Part 0 probe dropped: the live test settles the facts (ADR 0208)
- [x] ADR 0208 (design + privacy)
- [x] A. Privacy
- [x] B. Session model
- [x] C. Edit pane
- [x] D. View pane
- [x] E. Docs
- [x] F. Tests
- [x] Merged to `main` (29f31da5); typecheck, unit 7016 passed, e2e 25 passed
- [x] Owner feedback 1: look buttons (Colour, Border, Background) on the editor and the viewer, one look per kind; the action row redesigned as a footer strip (ADR 0208 addendum 2)
- [x] Owner test (live, 2026-12-12): mail and board posts sent and read, disconnect
- [ ] Release (with the next release; not yet)

## Test guide

### After building

Built 2026-12-12 and merged to `main` (ADR 0208 and its addendum); not
released. Restart the dev server on 5173 first (it keeps the version it
was started with). What to try, on a computer first and then on the phone:

1. **Switch it on.** In the game type `change editor mume` and `change
   viewer external`. (Back to MUME's own: `change editor line`, `change
   viewer simple`.) `#help editing` explains the keys.
2. **Mail to yourself.** `mail <your name>`: an editor pane opens over
   the game text with MUME's title, the caret in it. Type a few lines,
   try Alt+J (fill to 79 columns) and Alt+Q (quote), then Ctrl+S. The pane
   closes; check the mail arrives as you wrote it (line breaks, a final
   newline, nothing doubled).
3. **A board post with “smart quotes” and é / €.** Paste a text with
   curly quotes, a long dash, … and é and €. If MUME sends allowed ranges,
   the characters it does not take are red, the status row counts them,
   and Send waits; [Plain quotes] replaces the typographic ones. Send and
   read the post back. Note what MUME did with é and €.
4. **`view` on a post** (or any text MUME pages): a read-only pane with
   the colours; several can be open; [Close] or Esc in it.
5. **Esc.** Open an editor, press Esc without typing: it closes (MUME
   cancels). Open one, type, press Esc: Send / Discard / Keep editing
   (S, D, K). Esc must never open the Exit popup while you are in the
   editor. The pane's × does the same as Esc.
6. **Disconnect during an edit.** Open an editor, type, then disconnect
   (menu, or pull the network). The pane stays, titled "(disconnected)",
   with [Copy] and [Download]; nothing is sent after you reconnect.
7. **A replay** of that run: where the mail and the post were, the game
   text shows `[edited: <title>]` / `[viewed: <title>]` and no pane opens;
   the text is not in the run.
8. **Phone.** The same mail on the phone: the editor lies over the game
   text. Can you type into it with the phone's keyboard, and do the
   buttons ([Send ^S], [Cancel], …) do what you expect?

9. **Look and buttons (after the first feedback).** Hover the editor: the
   Colour, Border and Background buttons are at the top right as on any
   floating pane. Give it a colour, turn the border off and the background
   to clear; close it and open another mail: it comes back with that look.
   A viewer keeps a look of its own. The buttons at the bottom are now a
   footer strip: Send in the accent colour with its key, the others quiet
   icons with labels, the size as a small meter at the right (yellow near
   the limit, red over it), characters MUME does not take as a red count.
   Esc on a changed text asks in the same strip. Try another theme (Paper)
   and a narrow editor (the labels give way to icons). Screenshots:
   `img/23-remote-editor-look.png`, `img/23-remote-editor-paper-ask.png`,
   `img/23-remote-editor-phone.png`.

Feedback wanted: the real payloads (does MUME send `allowed-ranges`, and
which; the title; `max-size`), whether MUME wants the trailing newline we
add (does the mail end with an empty line?), what happens with two edits
at once, how the pane's size and place feel (it remembers where you put
it), and whether the phone way (over the game text instead of a strip
tab) is right.

## Owner feedback

2026-12-12, round 1: the editor should have a floating pane's Colour,
Border and Background buttons, and the bottom buttons should fit the
theme rather than look like a TUI (built: ADR 0208 addendum 2). The line
at the right (the 79-column guide) looked odd and had no clear use
(removed: addendum 3).

2026-12-12, round 2: "It feels and looks good." Tested live: sending and
reading mail and board posts, and disconnecting. Not tested: the phone,
two edits at once, the replay markers, the Esc flow in detail; the owner
comes back if something does not work as expected. Stage closed; it goes
out with the next release.

2026-12-12, phone and iPad: a tap in the editor gave a caret, but every
key of our own keyboard typed into the command line. Fixed: the game
layout's keyboard takes the editor as a field like Comm's (Enter a line
break, the history arrows move the caret up and down, Cancel and Send
give the keys back to the line); ADR 0208 addendum 4. Test: open a mail
on the phone, tap in the text, type, Send.
A tap on the command line and back in the editor moves the keys between
them (e2e 1cef4542). Released in 0.33.1; the owner tests on the devices
and comes back if it does not work as expected.
2026-12-13, the owner on 0.33.1: "seems to work".
