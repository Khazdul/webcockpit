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

## Addendum: as built (2026-12-12)

What the build settled that the decision left open, and one departure.

- **Phone: over the game text, not a tab** (departs from §2). "A tab" was
  decided on 2026-10-07 for the phone layout of that time (ADR 0075's tab
  strip, one view at a time), which stage 55 replaced. Today's pane strip
  (ADR 0136 §5) is a band of about a fifth of the screen, too small to
  write a mail in, and its pages are settings-placed panes. The editor and
  the viewer are temporary panes on the phone too, which the phone layout
  already lays over the game text, clamped to it: nearly the whole screen.
  Their buttons do what the desktop keys do. The owner's phone test
  decides whether this stays.
- **Code.** `src/remote/text.ts` (parsing, checks, justify, quote,
  replacements; pure), `src/remote/privacy.ts` (what runs and scripts get),
  `src/remote/service.ts` (the sessions, in App, also in a log player),
  `src/remote/pane.ts` + `remote.css` (the panes, a lazy chunk with
  CodeMirror, loaded on the first Edit or View).
- **Pane ids** are temporary pane ids `remote/~edit-<id>` and
  `remote/~view-<n>`, so they never reach the settings. One saved
  rectangle per kind (`remote/~edit`, `remote/~view` in temp-places), so
  the next editor opens where the player left the last; a second one open
  at the same time is offset by two columns and a row.
- **Records.** Edit and View are recorded under their own package with
  `text` replaced by `size` (UTF-8 bytes): `{"id","title","max-size",
  "size"}`, `{"title","size"}`. Our Write is recorded as
  `WebCockpit.RemoteWrite {"id","title","size"}` (new bus event
  `remote.write`); a reader that does not know it ignores it. A replay
  prints `[edited: <title>]` at the Edit and `[viewed: <title>]` at the
  View (`[edited]` / `[viewed]` without a title); the Write marker prints
  nothing. The profile's `IAC SB GMCP` events get the same reduced JSON as
  the scripts' `gmcp` table.
- **Replies.** A Write or CancelEdit reply names its edit by `id`; one
  without an id (or with an unknown one) answers the oldest edit waiting
  for that kind of reply. CancelEdit closes the pane at once and the
  session waits for the reply only to report an error. A `MUME.Client.
  Error` makes an editor waiting for a Write reply editable again (no
  reply follows the error). An Edit with an id already open replaces that
  editor without a reply.
- **Keys.** Ctrl/Cmd+S send, Esc close (S / D / K answer the question),
  Alt+J justify, Alt+Q quote, Tab types two spaces (ADR 0108: the focus
  never wanders). The editor takes the focus when it opens (the player
  just asked for it); a viewer does not.
- **Plain quotes** also covers « », the minus sign, the figure, thin and
  narrow no-break spaces and Tab (four spaces), and replaces only
  characters that are outside the ranges and whose stand-in is inside
  them. An em dash becomes `--`, an ellipsis `...`.
- **A malformed `allowed-ranges` array** (a bad pair) checks nothing, as
  a string does.

## Addendum 2: look and action row (2026-12-12)

The owner's first look at the build: the editor should have the Colour,
Border and Background buttons of an ordinary floating pane, and its
buttons should fit the panes' look instead of reading as TUI text.

- **Look buttons.** The editor and the viewer get the hover buttons of
  every floating pane (ADR 0095: icons, cycling, the hood rules), from the
  cockpit's own wiring. A pane shell can name the settings entry its look
  comes from (`PaneShellOptions.look`, `PaneShell.lookId`, default its own
  id); a temporary pane that names one gets the look buttons, draws with
  that entry's colour, glass and border (borderless: the content fills the
  same outer rectangle), and the buttons write that entry. A temporary
  pane without one is as before (framed, Plain, glass, no buttons). On the
  phone there are none, as on every pane there (ADR 0136); the stored look
  still applies.
- **Storage: one look per kind**, `remote/edit` for every editor and
  `remote/view` for every viewer, in `Settings.panes` beside every other
  pane's look, so it persists and syncs the same way. The panes stay
  temporary (`remote/~edit-<id>`, `remote/~view-<n>`) and never reach the
  settings. Per kind rather than one shared look: it matches the per-kind
  place (temp-places), and the two differ in use (a viewer shows MUME's
  colours, where a clear or tinted background reads differently than for
  the text one writes). The entries' `on` means nothing. A shared replay
  drops them with every script pane entry.
- **The action row** is a footer strip two cells high under a hairline in
  the pane's tint (`--pane-border`), the editor above it. The buttons are
  at the left: Send a pill filled with the theme's accent (`--c-accent`,
  ink in the terminal background) with its keycap (⌃S, ⌘S on a Mac); the
  others quiet buttons in the pane's shades (`--pane-shade-*`), an inline
  SVG icon in `currentColor` and a label, outlined and lit on hover. A
  button that cannot act (Send over the limit, with characters not
  allowed, while sending) is muted (`aria-disabled`) with the reason in
  its tooltip; a click says it in the status too. The status is at the
  right: a note (MUME's refusal, "Copied", the disconnected line), the
  not-allowed count as a red pill (the first character in it and in its
  tooltip), line:column, and the bytes with a slim meter that turns yellow
  from 90 % of `max-size` and red over it. The Esc question takes the
  strip: a yellow dot and "The text has changed.", then Send / Discard /
  Keep editing with their keys (S, D, K) as keycaps. The viewer has the
  same strip with Close and its line count. Every colour is a theme or
  pane token, so it follows the theme, the pane colour, glass and clear.
- **Fit.** Container queries on the strip: crowded (a note or the
  not-allowed pill) under 900 px, Justify and Quote show icons only and
  the first bad character goes to the tooltip; under 640 px every
  secondary button of the editor is an icon; under 520 px (a phone) the
  keycaps, the meter and the words "bytes" and "not allowed" go too, and a
  question's buttons show words without icons or keys. On a touch screen
  (`pointer: coarse`) the strip is at least 44 px and a button 34 px high.
  Disconnected, Plain quotes and the not-allowed pill are left out
  (nothing can be sent; the marks stay in the text).
- Keys and accessible names are unchanged: every button has its label as
  its name (also when the label is hidden) and its key in the tooltip.

## Addendum 3: no column guide (2026-12-12)

The owner found the hairline after column 79 odd at the editor's right
edge. It is removed; a line past column 79 still has its overflow shaded
(`.wc-re-long`), which shows only when it matters. Justify still fills to
79. Supersedes §11's "79-column guide".

## Addendum 4: the phone's own keyboard in the editor (2026-12-12)

The owner's phone and iPad test: a tap in the editor gave a caret, but
every key of our own keyboard typed into the command line, so nothing
could be written. The editor's content element was already marked and
registered for our keyboard (`ownKeyboardExtension`, ADR 0139 §6:
`pageKeyboard()` is `device().phone`, which a tablet is, ADR 0140), but
only the pages' keyboard took such an editor as a field; the game
layout's took plain `<input>` and `<textarea>` only, and fell back to the
command line.

- **The game layout's keyboard takes a code editor in a pane as a field**,
  as it takes Comm's reply and search (`ownField`, src/phone/index.ts):
  a tap in its text opens the keyboard for it (or retargets it), a focus
  while the keyboard is up moves the keys to it (an editor that opens
  while the command line is typed in takes the keys at once), and the
  keys follow the focus back to the line. The shell hands the layer
  `ownEditorOf` and `sendOwnKey`; the phone chunk imports no CodeMirror.
- **One target for both mounts** (`editorTarget`, keyboard-fields.ts):
  text through `OwnEditor.insert`; Enter (a line break), Backspace and the
  caret keys as marked key events at the focused content element. In the
  game layout no frame stack routes keys: the event reaches CodeMirror's
  own keydown handling, which runs the editor's keymap; the input pane and
  the macros ignore marked keys (ADR 0139 §4). The game layout's keyboard
  has no caret, Esc or Tab keys: its history arrows move the caret a line
  up and down in an editor, and Cancel is the footer's button (a physical
  Esc works as before). The symbols stay the text order (a mail, not
  code), and the digit row follows the stored state.
- **Closing**: Send, Cancel or Esc removes the pane, the field watcher
  drops the dead target and the keys (and the focus) go back to the
  command line, as for a Comm field that closes.
- **The caret above the keyboard**: when the keyboard's place changes
  (it comes up, its digit row, a rotation) the editor is asked to bring
  its caret's line into view (`OwnEditor.reveal`); the pane itself is
  clamped over the game text, which ends above the keyboard.
- **The Esc question**: while it is up no text is typed
  (`EditorView.inputHandler`), since our letters come as text and not as
  keys that the question's key handler would take.
- Not verified on a real iPad: there the content element's
  `inputmode="none"` is what keeps the device's keyboard down, as for the
  pages' editors.
