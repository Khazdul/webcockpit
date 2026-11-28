# 0177 — A lasting block of a shared image

Date: 2026-11-28. Status: accepted (stage 81 part F). Related: ADR 0173
(the directory, its admin route and the owner rule), ADR 0176 (own images
shown to others: the copies, their ids, `worker/lookimg.ts`), ADR 0157 (the
admin log), ADR 0148 (the admin page), `docs/stages/81-presets-and-comm-tokens.md`
"Part F".

## Context

ADR 0176 left one gap open for the owner: the admin's only remedy for an
offensive image was removing the character's directory row
(`DELETE /api/admin/look/<name>`), and the player's next session reports
again and sends the image again, so it comes back. The owner wants a block
that lasts: of one image, and, stronger, of every image of a player.

## Decision

### What a block is

- **Two kinds**, in one table `look_block` (migration `0011_look_image_blocks.sql`,
  additive): `kind` `image` (one public copy, `id` = the copy's id) or
  `owner` (every image of an owner, `id` = the owner, `look_dir.owner`);
  `owner` on both kinds; `name`, the character name the admin blocked it
  from (for the admin's list; `''` when blocked by the id alone);
  `created`; `note`, the admin's note cut to `LOOK_BLOCK_NOTE_MAX` = 200
  characters (the admin log keeps it whole). Nothing a player wrote is
  stored. Primary key `(kind, id)`, an index on `owner`.
- **Why the id is enough for one image**: a copy's id is
  `HMAC(pepper, "wc-look-img|" + owner + "|" + shelf id)` (ADR 0176), the
  same every time the same shelf image of the same owner is sent. So a
  block of the id holds for every later session's upload of it, for every
  character of the account. The same picture added to the shelf again is a
  new shelf id and so a new copy id: it is not caught by an image block.
  That is what the owner block is for.

### What a block does, at once

- **Image**: in one transaction with its admin log entry: the block row;
  every directory row that shows the copy gets `image = NULL`; the copy's
  `look_image` row goes; after the transaction its R2 object `look/<id>`
  goes (a failure is caught by the daily cron, as for every copy no row
  names). The rest of the rows (race, subrace, sex, library token) stay.
- **Owner**: the same for every copy of the owner and every row of theirs.
- **The upload refuses it**: `PUT /api/u/look/image` computes the owner
  and the id, then (after the existing checks, the rate counters included,
  so a misbehaving client stays bounded) answers 403 `images_blocked`
  (an owner block, checked first) or 403 `image_blocked` and stores
  nothing. Reports (`PUT /api/u/look`) are not refused: the directory keeps
  working for a blocked player.
- **Never served**: the public GET's query also refuses a copy that is
  blocked (a defence only: a blocked copy is deleted and cannot be stored
  again). `find` answers the rows, whose image is NULL.
- **The cron** changes nothing: it deletes copies no row shows and stray
  objects, and never touches blocks; nothing it does can bring a blocked
  copy back.
- The switch off and on again, removing the image from the shelf, the
  admin's removal of the row: none of them lifts a block.

### The admin's routes (worker/lookblock.ts, behind Access)

- `GET /api/admin/look/<name>` now also answers `image` (the row's copy or
  null) and `imagesBlocked` (an owner block exists for the row's owner).
- `GET /api/admin/look-img/<id>`: the stored copy, whether a row shows it
  or not, `no-store`, with the public GET's other headers; through Access,
  so the admin page's `img-src 'self'` shows it. A blocked copy is deleted,
  so it cannot be viewed after the block (the admin sees it before).
- `POST /api/admin/look-blocks` `{kind, name | image, note?}`: by a row's
  name (its current image, or its owner) or by a copy's id (its owner from
  `look_image`). 404 when there is no such row or copy, 409 `no_image` for
  an image block of a row without one, 409 `already_blocked`; the audit
  entry holds only when the block is new (the guard). Logged as
  `look.block-image` / `look.block-owner`, target the name (else the id).
- `DELETE /api/admin/look-blocks/<kind>/<id>` `{note?}`: the unblock,
  logged as `look.unblock-image` / `look.unblock-owner`; 404 when not
  blocked. Nothing comes back by itself: the player's client sends the copy
  again in a later session.
- `GET /api/admin/look-blocks`: the list, newest first, at most 500.
- All `look.*` actions are in the Log view's moderation filter already.
- The owner hash is shown to the admin only as the unblock's handle; it is
  a keyed hash and says nothing without the pepper.

### Delete account takes its blocks

`deletionBatch` deletes `look_block` rows of the account's look owner in
the same transaction (the player's Delete account and the admin's). Why
that is right and not a loophole: both kinds are keyed on the owner (an
image id is derived from it, an owner block is it), and the owner is
`HMAC(pepper, "wc-look|a|" + account id)`. A new account has a new id and
so a new owner hash: a kept block could never match anything it sends. A
block that survives deletion would only keep data about a deleted account.
A player who deletes the account to get round a block can be blocked again
on the new one; the suspension of an account (ADR 0153) is the stronger
remedy when that repeats.

### The client

- `src/looks/directory.ts`: a 403 whose error is `image_blocked` or
  `images_blocked` ends that copy's sending: remembered for the session
  (never retried in it) and on the device in `localStorage`
  `wc.lookImgBlock` (`{v: 1, blocks: {"image|<name>|<ref>": at,
  "owner|<name>": at}}`) for `BLOCK_MS` = 24 hours; `shareImage` sends
  nothing while it holds. After the 24 hours the next session sends once
  more, so an unblock shows by itself within a day, at the cost of at most
  one refused request a day. Another 403 (the Origin check) is retried
  later, as before. `imageBlocked(name, ref)` answers `image`, `owner` or
  null; `LooksStore.shareBlocked` passes it on, and the directory's emit
  draws the picker again.
- **The picker** (desktop and phone share the model): with the image
  chosen and blocked, the share note says, instead of "Others see this
  image as your token.":
  - image: "Not shown to other players: this image was blocked. Write to
    abuse@mumecockpit.com if you think this is wrong."
  - owner: "Your images are not shown to other players. Write to
    abuse@mumecockpit.com if you think this is wrong."
  and My images shows the same line under the chosen image (`data-mine="blocked"`).
  The player's own view is unchanged: the token is still the image.
- A fix found on the way: a look changed and changed back before its
  report went (the auto look, then the image again within the idle time)
  sent the report in between and dropped the newest (the newest equalled
  what was sent before). `report` now compares with what is pending too.

### The texts elsewhere

- /privacy, Shared looks, "Your image": "A reported image can be blocked:
  it is then deleted from the site and no longer shown to other players,
  also when it is sent again; you still see it yourself."
- About: "An image can be reported to the abuse address below, and a
  reported image can be blocked from being shown to others."

## Consequences

- Staging and production need migration 0011 before this Worker runs (the
  deploy applies it): without the table the upload, the public GET of a
  copy and the admin's row answer 503. Apply it first, as with 0010.
- Blocks are never pruned; there are expected to be few. Deleting the
  account removes them.
- A browser that cached a copy (immutable, a year) keeps the picture in its
  cache; no `find` answer names it any more, so it is no longer drawn once
  the other player's 24 h cache of the answer is renewed (as ADR 0176 said
  for a removal).
- The worker e2e cannot reach the admin routes (`wrangler dev` has no
  Access): it writes the block's rows into the local D1 itself; the routes
  are covered by `worker/test/lookblock.test.ts`.
