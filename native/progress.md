# Native client: progress

| Step | Status |
|---|---|
| P1a: raw core | passed 2026-12-22 |
| P1b: the shared core in V8 | passed 2026-12-22 |
| Text play | built, but for the owner's short session |
| Panes and the key manager | built |
| Map | built |
| Popped-out panes | built |
| Sync | not started |

Official, 2026-12-22 (`notes/research/latency/series-native-p1.sh`; through
MMapper, mains, performance, 3 runs of 40 a cell; ms, server write -> first
commit, mean of the runs' medians / p90s):

| | text | reply |
|---|---|---|
| powwow in kitty | 1.66 / 1.86 | 1.10 / 1.29 |
| the app, raw core | 1.25 / 1.46 | 0.78 / 0.95 |
| the app, shared core, panes and map on | 1.61 / 1.86 | 1.15 / 1.35 |

The gates were 2.5 / 3.5 and at most 0.5 more for the shared core (0.36 to
0.40). Not in it: a map that moves and panes fed by GMCP (the server sent
none to the client).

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
- Next: sync, the owner's short session.
