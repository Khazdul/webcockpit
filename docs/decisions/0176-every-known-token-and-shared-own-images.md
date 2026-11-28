# 0176 — Every known token, and own images shown to others

Date: 2026-11-28. Status: accepted (stage 81 part E). Related: ADR 0169
(the look model and the resolver), ADR 0171 (map tokens in the renderer),
ADR 0172 (own images and the shelf), ADR 0173 (the directory of shared
looks), ADR 0174 (tokens in Comm), ADR 0134 (Comm's performance rules),
`docs/stages/81-presets-and-comm-tokens.md` "Part E", intent Goal 16 and
"Privacy by construction".

## Context

The owner (2026-11-28), after part C: show every token the service can
know, on the map, in Group and in Comm. So the client asks the directory
for the group's players **and every player name in Comm** (private chats,
the talkers in Public and Group; never NPCs). And an own image chosen for
a character is shown to other players as its token, with the share switch
that already shares the look; nobody can pick someone else's image; no
moderation, but a line at upload that the player is responsible for it,
and the abuse address on the privacy page. This changed intent Goal 16's
"An own image is never shown to others" (the owner's word).

ADR 0173 kept the directory free of free text and of pictures: a row was
kinds and a library id. ADR 0172 kept own images on the device and in the
account's encrypted sync only.

## Decision

### Comm's names

- **Where they come from**: `CommLooks` (`src/panes/comm-looks.ts`) asks
  the store's `wantDir(name)` whenever it resolves a player's slot that is
  not in its memo (`p:<name>`: a private chat's disc, a Public or Group
  talker, a "joined"/"left" note). NPC slots (`n:`) and yourself (`self`,
  and a name that is your character's) never ask. So the names asked are
  exactly the players Comm draws, history included, and nothing is asked
  where no looks are drawn (`ctx.looks` absent, the log player, a replay).
  Hooking the live message stream instead was not needed: a channel not
  shown is resolved, and so asked, when it is opened.
- **The cost** of a memo miss is a Set check in the directory (a fresh,
  pending or failed name is skipped); a hit costs nothing. No new layout
  read, no new render (ADR 0134's rules hold; part C's measurements stand).
- **Pacing** (`src/looks/directory.ts`): the 300 ms gather stays; calls
  are now at least `ASK_GAP_MS` = 2 s apart (at most 30 a minute, half the
  Worker's 60 per address), at most 40 names each, the rest after the
  gap; after a 429 none for `PAUSE_MS` = 60 s. The cache keeps 600 names
  (was 300: Comm's talkers fill it faster), still 24 h for a hit and 1 h
  for a miss, a failed ask not again for 5 minutes. A seed of 1 000
  messages with 150 talkers is four calls over six seconds.
- The flag `looks` off, no API, a replay: `enabled()` is false and no
  request is made at all, as before.

### The public copy of an own image

- **What is sent**: only for your character, only logged in (the shelf is
  account only), only while the switch is on and the image is on the
  device's shelf. `src/looks/public-copy.ts` decodes the shelf's 256 px
  picture and draws it again on a canvas at `LOOK_SHARED_IMAGE_PX` = 128
  (the largest token that draws it: the map's 128 px texture layer;
  Group's and Comm's discs are smaller), then encodes it anew with the
  crop step's encoder (`encodeSquare` with a side): WebP stepped down
  until it is at most `LOOK_SHARED_IMAGE_MAX_BYTES` = 16 KB, else JPEG on
  the token's dark ground. A canvas re-encode carries no metadata. The
  shelf's private, encrypted copy is unchanged.
- **The report says `own`** (`LookReport.own`, optional): the feed
  (`directory-feed.ts`) reports `own: true` when the character's stored
  look is an own image, and then `shareImage(name, shelfId, make)`; the
  directory sends the copy after the report (a copy needs its row), once
  per name, image and session (and again after a report without `own`,
  which let it go), made only when it is sent. A report without
  `own` (a library look, the automatic one, an older client) clears the
  row's image, so changing your look away from the image removes it
  without a request of its own.
- **Removal from the shelf** (`LooksStore.removeImage`) calls
  `dropImage(shelfId)`: `DELETE /api/u/look/image?ref=…` clears it from
  every row of the account, also the rows of characters not being played.
- **The switch off** sends the rows' DELETE as before; it now takes the
  owner's copies too. **Delete account** (the player's and the admin's)
  deletes the copies' rows in the same transaction (`deletionBatch` reads
  their ids first, `afterDeletion` deletes the R2 objects after it).

### The Worker

- **Migration 0010** (additive, like 0009): `look_dir.image` (a copy's id
  or NULL) and the table `look_image (id, owner, type, bytes, created)`,
  indexes on the owner and on `look_dir.image`.
- **Routes** (`worker/lookimg.ts`): `PUT /api/u/look/image?name=&ref=`
  with the picture's bytes as the body (`Content-Type` image/webp,
  image/png or image/jpeg), through `accountApi` (session, X-WC, Origin,
  the flag `looks`), → `{image}`; `DELETE /api/u/look/image?ref=`; `GET
  /api/look/img/<id>` anonymous (GET and HEAD, `API_LIMITER` per address).
  Binary, not JSON with base64: `readBytesCapped` reads at most 16 KB, a
  third less than base64 would need.
- **The id** is `HMAC(AUTH_PEPPER, "wc-look-img|" + owner + "|" + ref)`,
  base64url, 22 characters (128 bits): unguessable, holds neither the
  account nor the shelf id, and the same image of the same owner keeps its
  id when it is sent again (every session), so the other players' cached
  `find` answers and the browsers' cached pictures stay good. Two
  characters with one image share one copy.
- **Checks**: the declared type must match the bytes (PNG's IHDR; WebP's
  VP8, VP8L or VP8X with a RIFF size equal to the body; JPEG's SOF), a
  square of 16–256 px; refused: an animated WebP, a WebP that says it has
  EXIF or XMP, a JPEG with an APP1 segment, SVG or anything else (400
  `bad_image`); more than 16 KB is 413. The name must be a row the account
  owns (409 `no_look` without one, `look_owned` for another owner's). The
  upload counts against the report limits (30 an hour per owner and
  address). R2 first, then the row, so a row never names a missing object.
- **Serving**: only while a row of the copy's own owner shows it (one
  query), else 404; `Cache-Control: public, max-age=31536000, immutable`
  (a new picture is a new id), `X-Robots-Tag: noindex`, `nosniff`,
  `Content-Security-Policy: default-src 'none'; sandbox`,
  `Cross-Origin-Resource-Policy: same-origin`, the stored type. Nothing of
  a request is logged.
- **What goes when**: a copy no row of its owner shows is deleted at once
  (`dropUnused`, after an upload, a report without `own`, a DELETE); a
  take-over of the name by another owner (ADR 0173's 30 days) clears the
  image in the same statement, and the admin's removal of a row leaves its
  copy unserved; the daily cron deletes copies no row shows and R2 objects
  under `look/` without a row (not those stored in the last hour: an
  upload puts its object before its row).
- **`find`** answers `image` with each row (null when none).

### The client draws it

- **The resolver** (`src/looks/resolve.ts`): a new look kind `pub` (the
  copy's id), row 2 for a player, before the directory's library token.
  `autoMember` (the picker's Automatic card and every pane's fallback,
  `alt`) leaves it out (`noShared`), so a copy that fails to load falls to
  the library token or the drawing, silently, and the picker never shows
  it: the picker resolves a member with `noShared` and only says "Shared by
  the player: an image of their own, shown as their token". Own images of
  others are in no list (the library is the manifest; My images is the
  account's shelf).
- **Group** (`paintToken`): an `<img>` on `lookImageUrl(id)`, cut as an
  own image (`is-own`). **Comm** (`TokenSheet`): one CSS rule per copy,
  probed once by an `Image` like a library picture. **The map**: the token
  look `{k:'pub', id}`; the worker fetches it itself as it fetches library
  tokens (same origin, `connect-src 'self'`; `img-src 'self'` for the
  panes), cropped as an own image.

### The texts

- The shelf: "You are responsible for the images you add. The one you
  choose for your character is shown to other players as its token." (the
  desktop picker and the phone page share `MineTab`); the count line says
  "Private until chosen"; the login card no longer says only you see them.
  The share note for an own image: "Others see this image as your token."
- intent Goal 16, the privacy page's Shared looks section (a row "Your
  image", the names asked, "does not store them", the abuse address) and
  About's paragraph, dated 28 November 2026.

## Consequences

- Staging and production need migration 0010 before this Worker runs (the
  deploy applies it); R2 `FILES` gets the prefix `look/`.
- The service now holds pictures in the clear and serves them to anyone
  with the id: the owner's decision, said on the privacy page. There is no
  moderation tool for an image as such: the admin's removal of the row
  (`DELETE /api/admin/look/<name>`) stops it at once, but the player's next
  session sends it again; a lasting block would be the account's
  suspension or a new admin action (open for the owner).
- An image cached by a browser (immutable, a year) stays in that browser
  after its removal; it is no longer named by any `find` answer, so it is
  not drawn once the 24 h cache of the answer is renewed.
- A player whose browser cannot encode WebP or JPEG on a canvas shares no
  copy: others see the drawing, as before.
