# 0220 — The player's own notes on rooms: the kind `mapNotes`

- Status: Accepted (2026-12-26), stage 109, session 6a (no interface yet: session 6b).
- Context: the desktop app keeps notes and pins on rooms in a file, `map-notes.json`. The web gets them too, and they are to follow the account
  to both. It is the player's own text.
- Related: ADR 0146, 0151, 0152 (the sync), 0172 (`looks`), 0180 (`character`), 0184 (the last push). The plan: stage 109, section 6.

## Decision

1. **One item for the account**, kind `mapNotes`, local key `notes`, `v: 1`, gzipped, policy `merge`. Open on the server with no flag; a small item
   like the others; no migration. On the device: store `mapNotes`, `DB_VERSION` 13, one record under `notes`.
   ```ts
   { notes: { uid, at, text, pin, color, server, hash, name, x, y, z }[], gone: [uid, at][] }   // both sorted by uid
   ```
   Each uid is in one of the two, once. `src/map/map-notes.ts` is the shape and the merge, pure; `map-notes-store.ts` the store and its API.
2. **The merge is a union by uid under one total order**: the newest `at`; at the same `at` a note beats a deletion, and of two notes the greater
   as canonical JSON. So it is commutative, associative and idempotent. `looks` and `character` give a tie to the pulled one, which depends on
   who merges; here two devices would then push at each other.
3. **What a client does not know is kept**: a pin's name, fields of a note (they go with its version) and fields of the whole (of two values the
   greater). A new pin or an extra field needs no new `v`. This departs on purpose from the rule in `items.ts`.
4. **A body with a note that cannot be read** (no uid, time or text) is `unreadable`: the account's item is left alone, as for Comm.
   A longer text than 300 characters is kept whole: only this client's own writing is cut.

## Where the plan's rules were changed

- **"An `at` more than a day ahead is read as now" is not built.** Read at two moments the same record would be two records: two devices would never
  agree, and the merge would not be associative. Instead a change is dated **after the version it replaces**: `max(now, its at + 1)`. So
  whoever has seen a note from a wrong clock can change and delete it at once. What is left: a wrong clock wins or loses against a change of the
  *same* note made without having seen it, as the plan accepted.
- **The merge drops nothing at the limits.** The newest 1000 of what each device happens to know depends on the order they meet in, and dropping
  notes would lose the player's text. 1000 notes is asked **before a new one is made** (`set` answers null); two devices that filled up apart may
  have more together, and all are kept. If that is ever over the 1 MB of an item, the server says `item_too_large` and it stays on the device as `full`.
- **Deletions are cut to the 1000 newest when this device writes** a note or a deletion, never in a merge. **Not by age** ("after a year at the
  latest"): a clock a year ahead would forget every deletion at once, and 1000 of them are some 40 KB at most. A forgotten deletion can only bring a note back, never
  lose one, and only from a device that was away since before it and has changes of its own.
- **A pull replaces the stored record** when nothing was written since the sync's scan, and is merged into it otherwise. `looks` always merges; here
  each device would give back the deletions that another had let go of, and the list would grow for ever.

## A server that does not know the kind

It answers 400 (before the kind) or 403 (closed), which ends a sync as `refused`: kinds after this one would not be sent, and the client would say
offline. `KindSpec.mayBeUnknown`, set for `mapNotes` alone: such an answer leaves the item waiting (`waiting: 1`, listed at Log out), the sync goes on, and the
next one tries again. Every other refusal, and every other kind, ends the sync as before. Needed when a Worker is rolled back under open tabs.

## Old clients

Tried with the released code itself (0.35.1 and the app's 0.2.0, engine, adapters and `writing`) against the server model with a client of this branch: the blob is kept
unread and up to date, each sync ends `synced` with nothing waiting, only their own kinds are written. After the update the kept blob is read. A tab of 0.35.1
beside a new one is told that it is superseded, as at every new `DB_VERSION`.

The app built from this code: its own list of kinds (`KINDS`) has no `mapNotes`, so it is such an old client. It gets the empty store, and its daily
copy of the account has the notes in words. `map-notes.json`, `own-notes.ts` and `REAL` are as they were.

## When it is sent

Some 5 s after a change, in play too, and with the last push of a page that closes. There it comes after all the others, so it takes no room from them, and the notes
are read and hashed only once one was written in the game. A thousand notes cost about 3 ms to hash and 5 ms to pack, fifty under 1 ms (node, 2026-12-26).

## Delete account

The notes stay on the device, as profiles, scripts and runs do (the owner, 2026-12-26). `handBack` (`src/cloud/space/spaces.ts`) merges the account's record into the
device's by uid, in one transaction, before the runs: a note only one side has is kept, of one that both have the newer stands, and a deletion made in the account takes
that uid alone. Nothing is cut at the limit; over 1000 only a new note is refused. An account without a record changes nothing. When it fails it is a pending hand-back like
the rest: the account's copy stays on the device and every load tries again, and the same merge twice gives the same record. Log out hands nothing back, as before.
Looks, Comm history and characters are still not handed back.

## Left as it is

- Logged out, two open tabs do not see each other's change before a reload; neither overwrites the other. As looks.
