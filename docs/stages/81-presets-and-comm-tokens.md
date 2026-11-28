# Stage 81 — Layout presets, and tokens in Comm

This stage is not a spec §5 row. The owner asked for it on 2026-11-28,
after 0.24.0 shipped. It has three parts:

1. The menu bar: the Panes icon moves into the right-hand group.
2. The Panes popup gets layout presets.
3. Comm shows tokens (stage 80's looks) in its column and its thread.

**Status: owner testing** (built and merged on main 2026-11-28, not pushed).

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

### Presets as built (part B, ADR 0175)

The data is `src/layout/presets.ts`; `tests/unit/layout-presets.test.ts`
says at once if an edit would be repaired by the store or drop a pane at
1920 × 1080 or 1366 × 768. Statistics is off and the UI pane at its
default in all three. Screenshots: `docs/stages/img/81-b-<preset>.png`
(1920 × 1080) and `81-b-<preset>-1366.png`; the popup in
`81-b-popup.png` and `81-b-popup-paper.png`.

- **Standard**: `defaultLayout()` and the default pane toggles. The right
  dock: Character (off) and the map spanning the top, Group (screen edge)
  and Spells in two 25-cell lanes, Comm and UI spanning the bottom.
  It is the reset: it also forgets the temporary panes' places.
- **PvP**: the right dock, two 30-cell lanes. Next to the text:
  Character (9 rows) and Group (24), both red. At the screen edge: the
  map (24 rows) and Spells (12). Comm spans the bottom, 6 rows. All
  framed and glass; the map unframed and clear as by default.
- **Airy**: one 32-cell lane on the right: Group (12 rows) over Comm
  (24, it takes what is left); Character and Spells off (kept in that
  lane). The map floats at its auto spot over the text's top-right
  corner. Every pane without frame and glass.

Applying keeps the script panes' places and toggles. The state replaced
is kept in `settings.layoutUndo` (saved, synced with the settings);
"Previous layout" swaps it back and forth and shows only while it
differs from what is shown. The matching preset has a dot.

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

- [x] A. Menu bar order; `barCells` and the tests follow.
- [x] B. Presets: data, apply, Previous layout, Standard replaces Reset,
      active mark; unit tests and e2e; ADR (0175).
- [x] C. Comm tokens: shared token module, column (chats, Group
      cluster), thread (messages, notes); unit tests and e2e; ADR 0174.
- [x] D. Merge, full e2e alone, test guide, session log.

### Comm tokens as built (part C, ADR 0174)

- Known = the resolver's answer is not the silhouette or the type icon
  (`knownLook`); Comm asks `resolveSelf` / `resolveMember` per name,
  memoized (`src/panes/comm-looks.ts`) and asked again when a look, the
  directory, the library, or your race, sex or name changes.
- Column: a chat's disc is the token when known, else the initial (list,
  rail, phone rail, the folded chip). Group, while in a group: you and the
  group's players as the map's fan (the leader whole at the top, three
  small along the lower edge, `+n`), rings in the map's hues; unknown
  members as the silhouette; the icon outside a group or when nobody's
  look is known.
- The leader: GMCP has none. `GroupLeader` (`src/gmcp/group-leader.ts`)
  reads MUME's join and transfer lines, the "is now a group member" line
  (you added someone) and the `group` table's first row (the leader is
  listed first, seen in the owner's run logs). Unknown: you first.
- Thread: a 1.1 em token before the sender's name in Public and Group
  lines, at the start of every bubble (theirs and yours), and by
  "joined" / "left". Unknown: nothing, no room taken (the name carries
  an attribute, so a look that becomes known later puts the token in
  place).
- Drawing: `src/panes/token.ts` (+ `token.css`, `token-model.ts`), moved
  out of `group.ts`; Group still uses `<img>` discs and its arc. Comm
  paints pictures as shared CSS backgrounds (`TokenSheet`, one rule per
  picture), no `<img>` per message; drawings baked off the render path.
- Open point for the owner: the directory is asked only for the group's
  players (ADR 0173). Asking it for chat partners too would show shared
  looks for people you only talk with; cheap, no backend change, but the
  service would then see who talks with whom (the privacy page would
  have to say so).
- Cost (for the owner, ADR 0134): with most talkers known, a message's
  frame is about 1.3 ms longer in Firefox and 1.1 ms in Chromium
  (median; Firefox 7.4–8.0 against 6.1–7.1 ms), the 1000-message seed
  6–10 ms longer; no new long frames in a burst. Numbers and what was
  tried in ADR 0174 "Measurements".
- Screenshots: `img/81-c-list.png`, `81-c-chat.png`, `81-c-group.png`,
  `81-c-group-cluster.png`, `81-c-rail-paper.png`, `81-c-list-paper.png`,
  `81-c-phone.png`.

## Part E — every known token, own images shared (the owner, 2026-11-28)

### The owner's decisions

- **Comm's cost is accepted** (ADR 0174 "Measurements": about 1.1–1.3 ms
  more per message, the seed 6–10 ms longer).
- **Show every token the service knows.** On the map, in Group and in
  Comm, a player's token shows whenever it can be known. So the client
  asks the directory for the group's players **and every player name in
  Comm** (private chats and every talker in Public and Group; never
  NPCs). The privacy text says plainly that the service sees which names
  a client asks for, and that it is not stored.
- **An own image is shown to others.** When a player picks an own
  uploaded image for their character, other players see it as that
  character's token: in Group, on the map and in Comm. It follows the
  share switch that already shares the look (on by default). Existing
  own images become visible once the release is out and the image is
  chosen. This changes intent.md's "An own image is never shown to
  others" (the owner's word, 2026-11-28).
- **Nobody can pick someone else's image.** A shared own image is never
  in the library, never offered in the picker, never listable. It is
  shown only as the token of the character that chose it.
- **No moderation.** When a player uploads an own image, a short line
  says that they are responsible for it and that other players will see
  it. The privacy page (and About where it fits) says images can be
  reported to `abuse@mumecockpit.com`.

### Design (decided by the build, ADR 0176)

- The public copy: the client makes a small square copy (the token size
  it needs, re-encoded so no metadata goes with it) and uploads it to the
  Worker only while the image is chosen for a character and the switch
  is on (account only, as own images are). R2 under an unguessable id;
  the directory row carries that id (migration 0010). A public `GET`
  serves it with long caching. The private, encrypted shelf is
  unchanged.
- Removed when no character uses it any more, when the switch goes off,
  when the image is removed from the shelf and on Delete account.
- The client resolves a directory row with an image before the library
  token and the drawing (ADR 0169's row 2); a picture that fails to
  load falls back silently, as today.
- The directory's find takes the extra names in batches inside the
  existing limits (40 names per call, 60 calls a minute per address),
  with the 24 h cache.

### Tasks

- [ ] E1. Comm's names asked of the directory; privacy text.
- [ ] E2. Own images shared: Worker route, R2, migration 0010, client
      upload/removal, resolver, map/Group/Comm drawing, the upload line.
- [ ] E3. intent.md, /privacy, About, ADR 0176; worker, unit and e2e
      tests; staging deploy and `test:prod` against staging.

## Test guide

On the owner's dev server (5173: restart it first, it keeps the version it
was started with) or on staging once deployed. Desktop, live game.

### 1. The menu bar
- Bottom right: `| Profile Scripts Settings | Panes Fullscreen Exit`.
  Panes sits in the right-hand group. Does the order feel right?

### 2. Presets (Panes popup → Layouts)
- Open Panes. Under "Layouts": Standard, PvP, Airy. The one that matches
  what you see has a dot.
- Press PvP, then Airy, then Standard. Each applies at once.
- "Previous layout" gives back your own layout from before the first
  preset, even after trying several. Press it again: back to the preset.
- Reload the page: the layout and "Previous layout" are still there.
- Script panes (e.g. a script's own pane) stay where they were.
- Feedback wanted: is the menu clear? The presets themselves are for a
  later session; first impressions are welcome.

### 3. Tokens in Comm
- Give a player a look (the picker on their Group token, or a name you
  assigned earlier). Their private chat in the Comm column shows the
  token instead of the initial. Unknown players keep the initial.
- In a group: the Group entry shows the leader large and up to three
  members small with `+n`. The leader is learnt from MUME's lines (join,
  transfer, the `group` table); type `group` once if it starts wrong.
- The thread: a small token before the name on every line from someone
  whose look is known (Public, Group, chats), and by "joined"/"left".
- Check paper (light) theme and the narrow column (rail).
- Feedback wanted: size of the thread tokens, the Group cluster, and
  whether lines without a token read well next to lines with one.

## Owner feedback

(after the owner's test)
