# Native client: progress

| Step | Status |
|---|---|
| P1a: window with text and input | built; the official measurement is not run |
| P1b: the shared core in V8 | started |
| Text play | |
| Panes and the key manager | |
| Map | |
| Popped-out panes, writing sync | |

## Log

### 2026-12-22

- Brainstorm with the owner written down (`notes/brainstorm.md`).
- P1a: winit, OpenGL ES 3 through glutin, swash; one draw call a picture,
  swap interval 0, drawn when the text comes and not on the frame clock.
- Unofficial, hidden window, no MMapper: server write → commit 0.55 ms
  median, 0.73 p90 (54 sends). Not comparable with M69's figures.
