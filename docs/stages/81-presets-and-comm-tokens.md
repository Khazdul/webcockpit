# Stage 81 — Layout presets, and tokens in Comm

This stage is not a spec §5 row. The owner asked for it on 2026-11-28,
after 0.24.0 shipped. It has three parts:

1. The menu bar: the Panes icon moves into the right-hand group.
2. The Panes popup gets layout presets.
3. Comm shows tokens (stage 80's looks) in its column and its thread.

**Status: in progress.**

## The owner's decisions (2026-11-28)

- **Menu bar order:** `CLOCK (dot) | PROFILE SCRIPTS SETTINGS | PANES
  FULLSCREEN EXIT`. The separator sits left of Panes. Without page
  fullscreen the order is `| PANES EXIT`.
- **Presets in the Panes popup.** A preset sets the built-in panes'
  layout: which panes are shown, where they sit (docked or floating),
  and each pane's colour, border and glass (background). Script panes
  are left alone. Pick three presets. The owner will study them in a
  later session, so the presets must be easy to change: plain data in
  one file.
- **A preset applies at once, and it can be undone.** A "Previous
  layout" row gives back what you had before the last preset.
- **"Standard" replaces "Reset layout".** Standard is today's default
  layout with the default pane settings. The Reset layout button and
  its confirm go away.
- **Comm column:** a private chat's avatar shows the player's token
  when the look is known, and the initial as today when it is not. The
  Group entry shows the group leader's token largest, a few smaller
  member tokens below it, and `+n` when not all of them fit, like the
  map's tokens for a group in the same room. Public keeps its icon.
- **Comm thread:** wherever the look of a character is known, its token
  shows by every message (Public, Group and private chats) and by the
  Group notes ("joined", "left").

## Design (technical, decided in the build session)

### Presets

- Data in `src/layout/presets.ts`: an id, a label, a short one-line
  description, a `LayoutModel` and the `PaneSettings` for each built-in
  pane. No logic other than building those values.
- The three presets:
  - **Standard**: `defaultLayout()` and the default pane settings.
  - **PvP**: fight first. Group and Character large and close to the
    text, the map large, Comm small, Timers shown. Red or another
    strong tint where it helps the fight panes stand out.
  - **Airy**: few panes, no frames, clear (glass off). The game text
    gets most of the screen, the map floats.
- Applying a preset keeps the snapshot before it (layout + the built-in
  panes' settings) in the settings store, one slot, so it survives a
  reload. "Previous layout" shows only while such a snapshot exists and
  differs from the current state. Pressing it swaps back.
- The preset that matches the current state is marked in the popup.
- Desktop only. The phone's layout is its own (ADR 0136).

### Comm tokens

- One place resolves a name to a look (`src/looks/resolve.ts`, as Group
  and the map do). A token is drawn only for a known look: yourself, an
  assignment for the name, a directory row, an NPC library match. The
  neutral silhouette and the type icon count as unknown.
- The token drawing is shared with Group (moved out of
  `src/panes/group.ts` into one module). Group looks the same as before.
- Comm keeps ADR 0134's performance rules: a message renders once, no
  layout reads per message, a picture is baked or fetched once per look.
- A replay and the log player draw no looks (`mode: 'none'`), as in
  stage 80.

## Tasks

- [ ] A. Menu bar order; `barCells` and the tests follow.
- [ ] B. Presets: data, apply, Previous layout, Standard replaces Reset,
      active mark; unit tests and e2e; ADR.
- [ ] C. Comm tokens: shared token module, column (chats, Group
      cluster), thread (messages, notes); unit tests and e2e; ADR.
- [ ] D. Merge, full e2e alone, test guide, session log.

## Test guide

(written when the parts are merged)

## Owner feedback

(after the owner's test)
