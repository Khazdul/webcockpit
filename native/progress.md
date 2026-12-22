# Native client: progress

| Step | Status |
|---|---|
| P1a: window with text and input | built; the official measurement is not run |
| P1b: the shared core in V8 | built; the official measurement is not run |
| Text play | built, but for the owner's short session |
| Panes and the key manager | built |
| Map | built |
| Popped-out panes | built |
| Sync | not started |

What is unofficial (hidden window, no MMapper, not comparable with M69):
server write → commit 0.8 ms median and 1.1 p90 with every pane and the
map on; 1.1 and 1.4 when the map moves at every line.

## Log

### 2026-12-22

- Brainstorm with the owner written down (`notes/brainstorm.md`).
- P1a: winit, OpenGL ES 3 through glutin, swash; one draw call a picture,
  swap interval 0, drawn when the text comes and not on the frame clock.
- Unofficial, hidden window, no MMapper: server write → commit 0.55 ms
  median, 0.73 p90 (54 sends). Not comparable with M69's figures.
- P1b and text play: the core in V8 (`core/`), split scrollback, selection,
  macros, password mask, profile files, Lua and the bundled scripts, storage
  in SQLite (recorded runs stay on the disk), runs recorded as on the web.
- Panes: Character, Group, Timers, Comm, script panes; docked, floating or
  in windows of their own. The key manager works, its map marks too.
- Map: the web client's worker and WebGL2 renderer, unchanged, in a second
  V8 with a GL context of its own (`app/src/map.rs`, `core/gl-shim.js`);
  finished pictures are shared textures, so text never waits for it.
- MUME's texts to edit open in a plain window (`app/src/editor.rs`).
- Never tried: a login on the real MUME (only its welcome screen).
- Next: the official measurement (the owner is told first), the owner's
  short session, sync.
