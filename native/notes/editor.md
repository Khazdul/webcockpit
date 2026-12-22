# The text editor

One editor for profiles and scripts, decided 2026-12-22.

**The text lives in the core**, in `@codemirror/state` with CodeMirror's own
history and search (`core/ui/buffer.ts`), without its view, which needs a
browser. Reasons: the web's profile model, tokenizers, brace scan, problems
and (for Lua) completion are all in the core and want the text; keys go
through the core already; and undo, change mapping and regexp replace are
parts one should not write again.

**The window draws it in cells** with the game's glyphs (`['cells', ...]`,
`app/src/scene.rs` `Cells`): only the rows in view are sent, already
coloured. What changes while one types is in cells (text, fields, the list,
line and column); what does not is in SVG sheets, which the paint thread
makes. So a key never waits for the painter. When a page opens its cells
wait for its sheets (`painted()`).

| Part | File |
|---|---|
| keys, words, wrapping, scrolling, undo, find | `core/ui/buffer.ts` |
| colours, numbers, selection, caret, mouse | `core/ui/code-view.ts` |
| tt++: closing braces, indent, problems | `core/ui/lang-tt.ts` |
| well with find and replace, dialogs | `core/ui/kit.ts` |
| Lite / the editor page / the list | `core/ui/profile-lite.ts`, `profile-editor.ts`, `profiles-page.ts` |
| Lua: closing, indent, long strings | `core/ui/lang-lua.ts` |
| Lua: completion, call help, hover, spelling | `core/ui/lua-assist.ts` |
| Lua: problems at their line | `core/ui/lua-lint.ts` |
| script editor / the Scripts page / both manuals | `core/ui/script-editor.ts`, `scripts-page.ts`, `manual.ts` |
| paths, import and export | `core/ui/files.ts` |
| windows of their own | `core/ui/tools.ts`, `tools` in `app/src/main.rs` |
| a new text into the running game | `core/apply.ts` |
| text that was never saved | `core/drafts.ts` |

Reused from the web as it is: `src/editor/profile/model.ts` (applying and
rebasing on changes from elsewhere), `logic.ts`, `place.ts`, `syntax.ts`,
`help.ts`, `src/script/doc`, `src/import`, and for Lua the tables and rules
of `src/editor/lua-*.ts`.

**The game goes first.** Text from the game and the editor share the core's
thread, so nothing in the editor may take long: only rows in view are
tokenized, whole-text scans wait for a pause, and beside a running game a
profile is tried for warnings only if that took under 8 ms the last time.

**Not as on the web:** Tab in the text indents (Esc leaves the text, and
Tab goes on from there); files come and go by a path with Tab completion.
A big box is cut into a sharp rim and a soft middle painted in few px
(`ironWall`): whole it took the painter 600 ms.

**Scripts and the account.** `script` is not a kind the app writes to the
real account (`REAL` in `app/src/cloud.rs`), so a script changed here stays
here: the page and the editor say so, log out counts it, and one that is
changed on the web too is kept beside the web's as a copy of its own.
Settings of a script (`scriptData`) are written, but never deleted there
while the code stays here: a rename in the app would take the web's.
