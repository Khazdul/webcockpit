# Stage 81 — Layout presets, and tokens in Comm

This stage is not a spec §5 row. The owner asked for it on 2026-11-28,
after 0.24.0 shipped. It has three parts:

1. The menu bar: the Panes icon moves into the right-hand group.
2. The Panes popup gets layout presets.
3. Comm shows tokens (stage 80's looks) in its column and its thread.

**Status: built** (merged on main 2026-11-28, not pushed). The owner looked it over; it is released together with the next passes, and the two-browser test of part E is done live after the release.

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
`81-b-popup.png` and `81-b-popup-paper.png`. (Removed with the three
presets in stage 83 part K; see ADR 0175's addendum.)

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

- [x] E1. Comm's names asked of the directory; privacy text.
- [x] E2. Own images shared: Worker route, R2, migration 0010, client
      upload/removal, resolver, map/Group/Comm drawing, the upload line.
- [x] E3. intent.md, /privacy, About, ADR 0176; worker, unit and e2e
      tests.
- [ ] E4. Staging deploy (migration 0010) and `test:prod` against staging.

### Part E as built (ADR 0176)

- **Comm's names**: `CommLooks` asks `LooksStore.wantDir(name)` for every
  player slot it resolves (chats, Public and Group talkers, the notes);
  never an NPC (`n:`) or yourself. The directory gathers them (300 ms),
  asks at most 40 a call, calls at least 2 s apart, none for a minute
  after a 429; the cache holds 600 names (24 h a hit, 1 h a miss). The
  flag off, a replay or no API: nothing is asked.
- **Own images shown**: logged in, switch on, the image on the shelf: the
  report says `own: true` and a 128 px copy, drawn again on a canvas and
  encoded anew (WebP, else JPEG; at most 16 KB; no metadata), follows it
  (`PUT /api/u/look/image?name=&ref=`, the bytes). Once per character,
  image and session. A report without `own` (another look, an older
  client) clears the row's image; removing the image from the shelf sends
  `DELETE /api/u/look/image?ref=`; the switch off and Delete account take
  every copy.
- **Worker** (`worker/lookimg.ts`, migration `0010_look_images.sql`):
  `look_dir.image`, table `look_image`; R2 `look/<id>`, the id a keyed hash
  of the owner and the shelf id (22 characters, the same image keeps its
  URL); type and size read from the bytes (PNG, WebP, JPEG; a square of
  16–256 px; no EXIF/XMP, no animation); only the row's owner;
  `GET /api/look/img/<id>` anonymous, immutable for a year, `noindex`,
  served only while a row of its owner shows it; the cron sweeps the rest.
- **Drawing**: the resolver's row 2 is the shared image (`pub`) before the
  library token; the automatic look and the picker leave it out, so it is
  never offered or shown in the picker, and a failed picture falls to the
  library token or the drawing. Group an `<img>`, Comm a sheet rule, the
  map worker fetches it as it fetches library tokens.
- **Texts**: the shelf's line "You are responsible for the images you add.
  The one you choose for your character is shown to other players as its
  token." (desktop and phone); the count says "Private until chosen"; the
  share note "Others see this image as your token."; intent Goal 16, the
  privacy page (a row "Your image", the names asked and not stored, the
  abuse address) and About.
- **Tests**: `worker/test/lookimg.test.ts` (14), `tests/unit/looks-shared.test.ts`
  (15), `tests/e2e/looks-shared.spec.ts` (6 × 2 browsers),
  `tests/e2e-worker/looks-shared-worker.spec.ts` (the real Worker, D1 and R2).

## Part F — a lasting block of an image (the owner, 2026-11-28)

### The owner's decisions

- The admin's removal of a row is not enough: the player's next session
  sends the image again. The owner wants a **lasting block**: of one image
  (by its id), and, stronger, of **every image of a player** (the owner
  behind a row). The rest of the directory keeps working for them.
- Unblock for both, and a list of current blocks, on /admin next to how
  looks are managed today (Flags and limits → Shared looks).
- The player sees a short plain line that the image is not shown to
  others, with the abuse address; their own view is unchanged.
- /privacy (and About) say a reported image can be blocked.

### Design (decided by the build, ADR 0177)

- Migration `0011_look_image_blocks.sql`: `look_block (kind, id, owner,
  name, created, note)`, `(kind, id)` the key; `kind` `image` (the copy's
  id) or `owner` (the owner hash). No player text; the admin's note cut to
  200 characters.
- A block deletes at once (the copy's row and R2 object, `image = NULL` on
  every row showing it) and refuses later uploads: 403 `image_blocked` /
  `images_blocked`, nothing stored. The same shelf image keeps its id
  (ADR 0176), so it stays blocked. The cron touches no block.
- Delete account deletes the owner's blocks: a new account is a new owner
  hash, so a kept block could never apply (ADR 0177 "Delete account takes
  its blocks").
- The client remembers a refusal for the session and on the device for
  24 h (`wc.lookImgBlock`), then the next session tries once more, so an
  unblock shows within a day.

### Tasks

- [x] F1. Worker: `worker/lookblock.ts` (admin list, block, unblock, the
      admin's view of a copy), the upload's refusal, the GET's guard,
      `deletionBatch`, migration 0011; the admin row's `image` and
      `imagesBlocked`.
- [x] F2. Admin page: the row's image, "Block image", "Block all images of
      this player", the "Blocked images" list with Unblock.
- [x] F3. Client: the refusal remembered, not re-sent; the picker's share
      note and the shelf's line.
- [x] F4. /privacy and About; ADR 0177; worker, unit and e2e tests.
- [ ] F5. Staging deploy (migration 0011) with part E's.

### Part F as built (ADR 0177)

- **Routes** (Access; writes with `X-WC` and the Origin):
  `GET /api/admin/look-blocks`, `POST /api/admin/look-blocks`
  `{kind: 'image'|'owner', name | image, note?}` (404 nothing named, 409
  `no_image`, 409 `already_blocked`), `DELETE
  /api/admin/look-blocks/<kind>/<id>` `{note?}`, `GET
  /api/admin/look-img/<id>` (the stored copy, `no-store`). Logged as
  `look.block-image`, `look.block-owner`, `look.unblock-image`,
  `look.unblock-owner` (the Log view's moderation filter).
- **Admin page** (Flags and limits → Shared looks): Look up shows the row,
  the shared image (96 px, through the admin route) and the buttons
  "Block image", "Block all images of this player" (left out when the
  player's images are blocked already: "No shared image: this player's
  images are blocked.") and "Remove", each with the confirm modal and its
  note. A new card "Blocked images": a table (Block, Name, Since, Note)
  with "Unblock" and its confirm.
- **Texts for the player** (the picker's share note, desktop and phone,
  and My images under the chosen image): "Not shown to other players: this
  image was blocked. Write to abuse@mumecockpit.com if you think this is
  wrong." / "Your images are not shown to other players. Write to
  abuse@mumecockpit.com if you think this is wrong."
- **/privacy** "Your image": "A reported image can be blocked: it is then
  deleted from the site and no longer shown to other players, also when it
  is sent again; you still see it yourself." **About**: "…, and a reported
  image can be blocked from being shown to others."
- **A fix on the way**: a look changed and changed back before its report
  went sent the report in between, not the newest (`report` now compares
  with what is pending too).
- **Tests**: `worker/test/lookblock.test.ts` (6), `tests/unit/looks-blocked.test.ts`
  (9), `tests/unit/admin-page-flags.test.ts` (+3), `tests/e2e/looks-shared.spec.ts`
  (+2 × 2 browsers), `tests/e2e-worker/looks-shared-worker.spec.ts` (+1 × 2
  browsers; the block written into the local D1, as `wrangler dev` has no
  Access).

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

### 4. Every known token, own images shared (part E; needs the Worker: staging, or `npm run dev:cloud` with the flag `looks`)
- Talk with players who use the client (Public, Group, a tell): their
  tokens show in Comm without being grouped with them first.
- Logged in, pick an own image for your character (My images). The shelf
  says you are responsible for it and that others see it. A second
  player who has you in the group, or talks with you, sees it in Group,
  on the map and in Comm, never in their picker.
- Choose another look, or turn off "Show my look": the other player sees
  your drawing again (after their cached answer, at most a day; a reload
  of their page after clearing `wc.lookDir` shows it at once).
- /privacy → Shared looks: the new "Your image" row and the names asked.
- Feedback wanted: the line on the shelf, and whether 128 px is sharp
  enough on the map.

### 5. Blocking an image (part F; /admin on staging once deployed)
- Logged in on a second device or browser, choose an own image for your
  character (as in step 4) and check that another player sees it.
- /admin → Flags and limits → Shared looks: look up the character. The
  row shows the shared image. Press "Block image" (a note is optional) and
  confirm. The image is gone for the other player at once (after their
  cached answer, at most a day; a reload after clearing `wc.lookDir` shows
  it at once), and the "Blocked images" list has the block.
- On the player's side: open the look picker. The share line says "Not
  shown to other players: this image was blocked. …", My images says the
  same under the image; your own token is still the image. Reload and
  play again: the image is not sent again (no 403 in the network tab).
- "Block all images of this player": every image of the player goes; the
  picker says "Your images are not shown to other players. …"; race and
  library token still work for them.
- "Unblock" in the list: the image shows again from the player's next
  session (on the same device within a day, or at once after clearing
  `wc.lookImgBlock`).
- /privacy → Shared looks → "Your image": the sentence on blocking.
- Feedback wanted: the admin page's buttons and the player's wording.

## Owner feedback

(after the owner's test)
