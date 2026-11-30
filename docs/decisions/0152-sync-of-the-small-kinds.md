# 0152 — Sync of settings, script data, Comm history and timers

- Status: Accepted (technical; stage 62, decided in the night pass of
  2026-11-15 without the owner; the points that touch what a player
  sees are listed for him in `docs/stages/62-sync-settings-comm.md`,
  "Waiting for the owner").
- Date: 2026-11-15
- Related: ADR 0146 and its addendum (the kinds, last writer, Comm and
  timers), ADR 0150 (the spaces), ADR 0151 (the engine), spec §7.4,
  §7.12 (62), `docs/stages/62-sync-settings-comm.md`.

## Context

Stage 61 built the spaces and the engine for `profile` and `script`.
Stage 62 adds the four small kinds of ADR 0146: `settings` (per device
type), `scriptData`, `comm` (pieces per day, merged by record) and
`timers` (per character). Their stores (src/core/db.ts) are unlike the
first two:

- `settings` is one record under the key `main` (src/settings/store.ts),
  phone parts included; the store has no reload and no outside-write
  listener; `webcockpit.appearance` in localStorage mirrors its
  appearance for the first paint.
- `scriptData` is one record per script *name*, bundled and user, written
  at most about once a second by a script's store API.
- `comm` is an autoIncrement store of records (`character, ts, channel,
  talker, talkerType, destination, text`), seven days, written per
  message during play.
- `timers` is one record per character, written up to every 250 ms
  during play.

## Decision

### The kinds

| Kind | Local key | Body (`v` 1) | Policy | In use during play |
|---|---|---|---|---|
| `settings` | the device type (`desktop`, `tablet`, `phone`) | `{type, record}`: the whole `Settings` record | last writer | this device type's item |
| `scriptData` | the script name | the `ScriptDataRecord` | last writer | the enabled scripts' names |
| `timers` | the character | the `TimersRecord` (`character, savedAt, state`) | last writer | the character being played |
| `comm` | the UTC day, `YYYY-MM-DD` | `{day, records}`, records without `seq`, sorted | **merge** | none |

- The device type is `deviceType()` of src/cloud/device-info.ts, the one
  the heartbeat sends: a tablet on "Desktop site" is a tablet.
- **Settings of the other device types** are kept in the account's
  `settings` store under the keys `device:desktop`, `device:tablet`,
  `device:phone` (this device's own type is always `main`). The game
  reads only `main`. Keeping them is what keeps the engine simple: an
  item the adapter would not store would look deleted at the next scan
  and be pushed as a delete.
- **A settings record from a newer client** (`record.version >
  SETTINGS_VERSION`) decodes as `newer` (ADR 0151): left untouched,
  "update the client". An older one is stored as pulled and migrated by
  the settings store when it loads it (`migrateSettings`), as a record
  from disk is. The migrated record is not pushed back until the player
  changes something (the hash is over what is stored).
- **Script data** of bundled and user scripts alike (bundled scripts are
  not items; their data is, ADR 0146). A user script's rename moves its
  data record (library.ts), so it is a delete and a create of two
  `scriptData` items: last writer needs nothing more.
- **Timers:** the hub's record as stored; `state` already holds what a
  tracker needs to go on (`serialize()`), and `savedAt` lets the hub age
  it on load as it does after a reload today.

### Comm: pieces per day, merged by record

- **The piece** is one item per UTC day (two devices in different time
  zones agree on it), all characters together. A record's identity is
  its canonical JSON without `seq` (`character, ts, channel, talker,
  talkerType, destination, text`): two devices never see the same tell
  from the game (one connection per character), so identical records
  come only from the sync itself and are one record.
- **The policy `merge`** is new in the engine (`KindSpec.merge(local,
  remote) → body`): where the table of ADR 0151 says "edited | edited →
  per kind", the union of both record sets (sorted by `ts`, then the
  identity) is written locally and pushed on the remote's rev. Every
  other row of the table stands (an unchanged local takes the remote; an
  edit beats a delete).
- **The adapter's write is additive.** A `put` of a day adds the
  piece's records the store does not have and removes none; only a
  `remove` (a whole day) deletes. So a message that the game writes
  between the engine's scan and its write is never lost; the store then
  differs from the record and is pushed at the next sync.
- **Seven days.** `list` returns only days of the last seven (by the
  records' `ts`, as `prune()` does); a pulled piece of an older day is
  not stored. Such a day then has a record and no local item, so the
  engine pushes its delete: the account's pieces go with the device's
  retention. The cloud keeps Comm history 7 days, as the device (owner,
  2026-11-15). Tombstones of days are one a day: no cap needed.
- **Compression.** A `comm` body is gzip (`CompressionStream`) of the
  canonical JSON, then sealed; the other kinds are not compressed (a
  few KB). The kind's spec says so (`compress: true`), and `encodeBody`
  / `decodeBody` become async for it.
- **Size.** 1 MB per item and 2 MB of small items per account (spec
  §7.4) stand. A day over 1 MB compressed (some 5 MB of text) is split
  into `YYYY-MM-DD.2` …, newest records in the last piece. Stage 62
  measures real Comm days from the owner's session logs and reports the
  figure (stage file); if seven days of a heavy player do not fit beside
  profiles and scripts, raising the small-item limit is the owner's
  call.

### When the small kinds push

ADR 0146's addendum: Comm and timers are also pushed when the game is
left, when the tab is hidden and every 5 minutes of play.

- **During play** a store write of `comm`, `timers`, `scriptData` or
  `settings` does not start the 5 s sync (they write per message, per
  tick, per second; the cockpit writes its settings by itself, pane sizes
  and window rects). They ride the play schedule: every 5 minutes, on
  `visibilitychange` to hidden, and when the game is left (the start page
  shows). Off play every change notes at 5 s, and the tab visible again
  syncs. (Settings in play rode the 5 s until the stage 62 review.)
- **A sync during play is cheap.** The Comm adapter keeps each day's
  body and hashes cached under (record count, highest `seq`), so a day
  that got no message is neither read in full nor hashed again; in
  practice only today's piece is encoded. The engine's local work
  yields to the game between items (`setTimeout(0)` between kinds and
  between pushes), and the §1.3 benchmark must not move.
- **Closing the tab** in a game: the flushes on `pagehide` stay local; the
  sync of what was not pushed happens at the next load. `visibilitychange`
  to hidden comes before a close on phones and on most desktops, so in
  practice the last minutes are pushed.

### In use and held

`InUse` of ADR 0151 grows: this device type's settings, the enabled
scripts' data, the character in play's timers. Their pulled changes
wait for the start page (spec §7.4 step 5). Comm is never held: the
write is additive, and the pane reads the store only when it opens.

### Applying a pulled change

- **Settings:** `SettingsStore.reload()` (new) reads `main` again,
  migrates it and tells its subscribers, as a change made in the store
  does, without writing it back; it then rewrites the
  `webcockpit.appearance` mirror. The sync's BroadcastChannel
  (`webcockpit-sync@<space>`, ADR 0151 as built) carries `settings` too,
  so every tab of the space reloads it.
- **Script data:** `ScriptLibrary.reload()` already keeps records with
  unflushed store data.
- **Timers:** the hub loads at `Char.Name`; a pulled record is read then.
- **Comm:** the pane reads at open.

### The first copy of the settings

Spec §7.4: at a login, when the account has no settings for this device
type, they start as a copy of the device's. Stage 61 copies the
device's `settings` store when the account's space is made. That copy
must give way to the account's settings if it has them: it is marked as
a **seed** in `syncMeta` (`settingsSeed`: the hash of the copied
record), and like an untouched seed profile (ADR 0151 as built) it is
not an item while its hash is still the seed's and it has no agreed
sync record. A pulled `settings` item of this type then replaces it. If
the first full pull finds none, the seed becomes an item and is pushed.
A copy the player changed before that is an item like any change (last
writer).

### Create account

The move (ADR 0150, `move.ts`) stays profiles and scripts (and the runs
of stage 63). The new kinds are **copied** into the new account's space
when it is made, not moved: the device's settings (as today, all its
keys), its `scriptData`, its Comm history and its timers. They are then
pushed as the account's first items. The device keeps its own: its
look, its scripts' settings and its history stay as they were for the
next guest of the device, which is the device's owner. (A moved user
script's data stays behind on the device unused, as it does today.)

### What is not in the account (Log out, the locked copy)

`unsynced()` (ADR 0151) covers every kind. Log out's list names them
per kind in words ("2 profiles, settings, Comm history of today"); the
layout follows the owner's pick (stage file). For the locked copy's
decision **timers do not count** (state the game writes, not the
player, and stale within hours); settings, script data and Comm history
do.

### The Worker

`SYNC_KINDS_OPEN` gains `settings`, `scriptData`, `comm` and `timers`
behind the flag `sync`; the limits and the endpoints are unchanged.

## Alternatives

- **One settings item for all types, with per-type parts inside.** The
  record would need a merge of parts, and a phone's edit would rewrite
  the desktop's item. Three items, last writer each, is what ADR 0146
  says.
- **Comm as one item per character, or one for everything.** Every push
  would rewrite a week of messages; per day, only today changes.
- **Comm records with a new `uid` field.** Needs a store upgrade and
  says nothing the content does not; identity by content is enough.
- **Moving Comm, timers and script data at Create account.** "Back to
  the starting set" would then also wipe the device's look and history,
  and a moved thing's removal needs the move's fingerprints for each
  record. Copying loses nothing and keeps the move as it is.
- **A sync on every small write during play.** A D1 write per tell and
  per tick; the play schedule is what the addendum decided.

## Consequences

- An account's database on a desktop holds the account's phone and
  tablet settings too (a few KB).
- The engine gets a third policy and async bodies; the generated tests grow to the four kinds (merge: after every
  device has synced, every record any device wrote within seven days is
  in every device's store exactly once).
- Comm history of other players (their tells) is stored in the account,
  encrypted, for seven days. The registration's first point and
  `/privacy` say so (owner, 2026-11-15).

## As built (stage 62 B1)

Branch `stage62-engine`: the engine, the model and the Worker. The
adapters (`src/cloud/space/local.ts`) are part C.

- **Files.** `src/cloud/sync/types.ts` (`SettingsItem`, `ScriptDataItem`,
  `TimersItem`, `CommItem`, `CommPieceRecord`), `items.ts` (the four
  specs, `SYNC_SPECS`, gzip, `commIdentity`, `sortCommRecords`,
  `utcDay`, `COMM_DAY_PATTERN`), `codec.ts` (async bodies), `engine.ts`
  (merge, yields), `shared/cloud/api.ts` (`SYNC_KINDS_OPEN`).
- **The bodies** (`v` 1 each, no names):
  - `settings` `{type, record, from?}`, key `type`. **`from`** (added
    on the coordinator's request) is the writing device's sync label
    (`syncDeviceLabel`, `syncMeta.deviceLabel`), for "Settings from
    desktop, Chrome."; the adapter sets it when it lists the item. It is
    **not hashed**: `KindSpec.hashed(body)` (new) is what `itemHashes`
    hashes, and settings drop `from`, so two devices with the same
    settings are in step whoever wrote them. `record` must be an object
    with an integer `version` ≥ 1; above `SETTINGS_VERSION` it decodes
    as `newer`; nothing else of it is checked (the store migrates).
  - `scriptData` `{name, enabled?, settings, store}`, key `name`;
    `settings` and `store` objects, `enabled` a boolean or absent.
  - `timers` `{character, savedAt, state}`, key `character`; `state`
    any JSON (absent reads as null).
  - `comm` `{day, records}`, key `day` (`YYYY-MM-DD`, or `.2`, `.3` …).
    Each record is checked field by field (`character`, `ts`, `channel`,
    `talker`, `text` strings or a time; `talkerType`, `destination` a
    string or null); `seq` and unknown fields are dropped. Decode sorts
    by `ts`, then identity (canonical JSON), and keeps each identity
    once. Any bad record makes the piece unreadable.
- **The order** is `SYNC_SPECS`: profile, script, settings, scriptData,
  timers, comm. The engine's **default stays profile and script**: the
  space's adapters do not store the new kinds yet, and a kind the
  adapter lists as empty but whose pulls it drops would push deletes.
  Part C passes `specs: SYNC_SPECS` with the adapters.
- **Compression:** `compress: true` on `comm`; `encodeBody`/`decodeBody`
  are async; a body that is not gzip, or opens to more than 32 MB
  (`MAX_PLAIN_BYTES`, a gzip bomb), is unreadable.
- **Merge** is one line in the table's "edited | edited" row:
  `take(spec.merge(local, remote))`; the merged body is written locally
  (when it differs from the local) and pushed on the remote rev (when it
  differs from the remote). Comm emits no event for it.
- **Yields:** `SyncEngineOptions.yieldToGame` (default `setTimeout(0)`,
  `yieldMacrotask`) runs between kinds and between two pushes that send
  something. The model passes a microtask: thousands of syncs at 1 ms
  each took the generated runs from 6 s to 58 s.
- **The names pass** was already skipped for a kind without `names`
  (and `bare` equals `hash` there); unchanged.
- **Seven days, whole days.** The model's adapter keeps a day while its
  start (00:00 UTC) is within the last seven days (`commDayKept`), not
  by each record's `ts`: a day listed with part of its records pruned
  would shrink on one device and grow back from the others (an endless
  push). **The IndexedDB adapter must do the same:** `list` leaves out a
  day as soon as its start is older than seven days, and a `put` of such
  a day is dropped.
- **The adapter's comm contract** (as the model, tests/unit/cloud-sync-model.ts):
  `list` gives `{day, records}` for every kept day (and piece), records
  sorted by `ts` then identity; `put` adds the records the stored day
  lacks by identity and removes none; `remove` deletes the day (its
  piece); keys are the piece keys, so a split day is several items.
- **Worker:** `SYNC_KINDS_OPEN` is profile, script, settings,
  scriptData, comm, timers; `run` and `exportDoc` answer `403
  kind_closed`. No other change.
- **Tests.** Unit: `cloud-sync-items.test.ts` (28: decoders, newer
  settings, unhashed `from`, gzip round trip and cap, merge),
  `cloud-sync-engine.test.ts` (39: merge on both sides, a message
  written during the engine's write, seven days, last writer, in use,
  newer settings, yields). The generated runs cover all six kinds: 30 %
  of the steps are small-kind writes, deletes and Comm messages (some
  in a `.2` piece, some written while the engine writes); after the
  passes the last-writer kinds are equal everywhere and on the server
  and hold a version a player wrote, every message of a kept day is on
  every device exactly once (counted in the raw store) and on the
  server, and no day older than seven days is anywhere. 420 runs
  (36 000 steps, about 10 000 syncs, some 4 600 Comm messages, 500
  merges, 1 400 days aged out) in about 9 s; `SYNC_SCALE=10` (4 200
  runs) in about 80 s. Comm as last writer, a replacing put, or a list
  that keeps old days each fail them at once. Worker: a write, change
  and delete of each new kind; `run` and `exportDoc` closed (118 worker
  tests).

## As built (stage 62 B2)

- **`SettingsStore.reload(): Promise<'applied'|'same'|'local'|'none'>`**
  (src/settings/store.ts). A local change not flushed yet **wins**: it
  is flushed over the pulled record (the next scan pushes it, last
  writer) and the result is `local`; the same for a change made while
  the record is read. A write in flight is awaited before the read.
  `applied` tells the subscribers and rewrites the mirror; nothing is
  written back. Safe mode before its first change keeps the default
  appearance. A flush that committed notes `settings`.
- **store-events**: `StoredKind` adds `settings`, `scriptData`, `comm`,
  `timers`. The stores note only their own writes (the settings flush,
  a library write touching `scriptData`, a committed Comm append
  transaction, a timers `save`); the adapter-facing helpers below do
  not. The sync runtime still starts its 5 s sync only for `profile`
  and `script` (part C wires the rest).
- **CommArchive** (src/gmcp/comm-archive.ts): `commDays(now?)` →
  `{day, count, maxSeq}[]`, oldest first, within retention (`ts ≥ now −
  7 d`, as `loadRecent`); `dayRecords(day)` → records without `seq`,
  clipped to retention, sorted by `ts` then identity;
  `addDayRecords(records)` → count added, in one transaction (identity
  against the day's stored records, duplicates in the input are one;
  non-records and records outside retention skipped);
  `removeDay(day)` → count. Pure exports: `utcDay`, `dayBounds` (throws
  `RangeError` on anything but a real `YYYY-MM-DD`, so a split key
  `YYYY-MM-DD.2` is the adapter's to strip), `commFields`,
  `commIdentity` (canonicalJson of src/cloud/sync/items.ts),
  `sortCommRecords`.
- **TimersArchive**: `list()`, `put(record)` (as given, `savedAt` kept),
  `remove(character)`. The hub already reads a record put from outside
  at the next `Char.Name` (a test).
- **Measured** (stage file, "Measurements"): the owner's heaviest real
  day is 1 472 records, 267 KB of canonical JSON, 30 KB gzip; a heavy
  week is some 3 % of the 2 MB small-item limit.

## As built (stage 62 C1)

Branch `stage62-flows`: the adapters, the triggers and the flows.

- **Adapters** (`src/cloud/space/local.ts`, `idbLocalItems(open, hooks,
  {type, now})`): settings `main` ↔ `thisDeviceType()`, `from` =
  `syncMeta.deviceLabel`; the others under `device:<type>` as
  `{type, record, from?}`. scriptData by name, timers by character
  (rows as stored). Comm through `CommArchive.commDays/dayRecords/
  addDayRecords/removeDay`, days kept by their start (`commDayKept`, as
  the model); a day's pieces cached under `count:maxSeq` and returned as
  the same object while unchanged, and `itemHashes` caches the hashes of
  a `compress` kind's body by object (a WeakMap), so an unchanged day is
  neither read nor hashed again. A day over 4 MB of JSON
  (`COMM_PIECE_RAW`, some 450 KB gzip) is split into `day`, `day.2` …;
  a remove of one piece of a split day deletes only its records.
- **The seed:** `prepareAccountSpace(…, {copy})`: `'seed'` (Log in)
  stores `settingsSeed` = the hash of `{type, record: main}`; `main` is
  no item while it hashes so and has no agreed record. After a sync that
  ends `synced`, `settleSettingsSeed` drops the mark when there is no
  record of this type (or an agreed one); `main` is then pushed at once.
  A record holding a pulled version keeps it. `'all'` (Create account,
  `beginMove`) copies settings (no seed), `scriptData`, `comm` (without
  `seq`) and `timers`.
- **In use** while this tab is in play (`isPlaying()` or the cockpit's
  game lock, held from Enter MUME on, before the start page's leave
  ends) or a game runs in another tab: settings `{thisType}`, scriptData
  `scripts.enabledNames()`, timers the played character
  (`ChromeServices.playedCharacter`, the hub's `characterName`); a game
  in another tab holds every character's timers (its character is not
  known here). Comm never.
- **Triggers:** `profile`, `script`, `settings` writes note at 5 s;
  `scriptData`, `comm`, `timers` only off play. The 5-minute period runs
  on the start page and in play; `visibilitychange` (either way) syncs;
  leaving the game syncs. Nothing is awaited on the game path.
- **Applying:** the channel carries every kind; `settings` (this type
  only) runs `SettingsStore.reload()` and, when `applied`, posts "Settings
  from <from>." (or "…, held until the game ended." when the game was
  left with this type's record `held`; "another device" without `from`)
  to the start menu's line, in every tab of the space. `scriptData`
  reloads the library; `timers` and `comm` need nothing.
- **Unsynced:** `pendingChanges` (and so Log out's fallback) covers every
  kind; `notInAccount` (the locked copy's decision) all but timers; the
  locked notice's Remove list names settings, script data, Comm history.
- **Tests:** unit `cloud-space-kinds.test.ts` (adapters, seed, copy,
  three devices on the model server, the triggers); e2e
  `sync-kinds.spec.ts` (two desktops share, a phone keeps its own, Comm
  and timers across, held settings and the message);
  `test:sync-worker` with a settings change and a Comm message.

## As built (stage 62 C2)

Branch `stage62-ui`: the words and pages of round 10's picks 1a and 3a,
the registration's point and `/privacy`.

- **Log out (1a).** The "N changes not synced" row gets a second line,
  `unsyncedKindsWords` (src/cloud/space/unsynced-words.ts; C1 wrote none,
  so this one is kept): "2 profiles ·
  settings · Comm history, today". Profiles and scripts counted, then
  settings, script data, Comm history ("today" when its only day is
  today's UTC day, else "N days"; a split piece counts as its day),
  timers. N stays the number of items. The mark sits on the first line
  (`li.is-two`). Download and the other states are as built.
- **The Account page (3a).** `followsWords(type)` in sync-ui.tsx, this
  device's type first (`deviceType(device())`), under the sync section.
  Synced at 1440 × 900 everything shows; the body then scrolls by the
  empty message line under Leaving (12 px), and more in the offline and
  full states, which add their note (the page has had the scrolling form
  since stage 61).
- **The registration's first point** names Comm history (owner).
- **`/privacy`.** With the flag `accounts` on, `PrivacyFrame` loads
  src/chrome/frames/privacy-accounts.ts (`import()`, so guests' chunks
  do not carry it) and puts "ACCOUNTS" (rail "Accounts", O) where
  "COMING LATER" was, with the page's date of the draft; flag off, the
  page is as before. The draft's corrections are listed in the stage
  file. With the flag on, the two sentences of the intro and "What is
  sent" that an account makes untrue are replaced too (main session,
  after the merge).

## As built (stage 62, review fixes)

Branch `stage62-fixes`; tests in `tests/unit/cloud-sync-fixes62.test.ts`
(one `describe` per finding) and e2e `sync-kinds.spec.ts`.

- **F1, the login seed.** While `syncMeta.settingsSeed` is set and this
  type has no agreed record, `main` is no item whatever its hash (the
  shell's `profile` at boot, pane sizes and window rects change it). A
  pulled item of this type replaces it: the adapter's hook carries the
  record (`SettingsWritten.seedRecord`, over the channel too) and the
  store applies it with `SettingsStore.reload({ force, record })`, which
  drops a change not saved and writes the record back if a write of its
  own landed over it. Only a first full pull that ends `synced` with no
  record of this type settles the seed: `main` as it is then, changes
  included, is pushed. Changes made before the first pull give way to the
  account's (a login gives the account's settings).
- **F2, values that are not JSON.** `store.set` refuses `math.huge` and
  `0/0` anywhere in a value (a script error). The scriptData adapter lists
  stored values through `jsonSafe` (src/core/canonical-json.ts: not finite
  and holes become null). The engine leaves an item whose body cannot be
  hashed alone (event `unencodable`, counted as waiting, its record kept)
  and syncs the rest; `unsynced()` counts it as an edit.
- **F3, removing a split day.** A batch's removes resolve each day's
  pieces once (as the last list gave them, else a fresh read) and delete
  only the removed pieces' records; a message written since stays and is
  pushed next.
- **F4, pieces.** `COMM_PIECE_RAW` is 1 MB of JSON (a merge of two
  pieces stays far under 1 MB of gzip). Pieces are greedy from the day's
  first record; a day that only grew at its end (seq after the cached
  highest, later `ts`, count matching) keeps its earlier piece objects,
  so they are neither read nor hashed again.
- **F5, the guest's chunks.** `canonicalJson` is src/core/canonical-json.ts;
  `utcDay`, `dayBounds`, `commFields` (the record rule), `commIdentity` and
  `sortCommRecords` are src/gmcp/comm-records.ts, one copy each, imported
  by the archive and re-exported by items.ts. The comm-archive chunk went
  from 10 049 to 5 087 bytes and no longer loads the shared API module;
  the entry chunk 31 113 → 31 119 bytes (`npx vite build`,
  `assets/index-*.js`; +6, the shell's `setPlaying` of F7).
- **F6, "held until the game ended".** The engine marks a record held for
  in use (`SyncRecord.waited`); the write that later takes it passes the
  key in `LocalBatch.held`, and the settings hook says `held`. The
  runtime's page-wide flag is gone.
- **F7, playing.** `src/core/playing.ts` holds the flag (sync-view
  re-exports it); the shell sets it in `showCockpit` (with the game lock)
  and `showStart`, and for the run log player as before; the start page's
  show and hide no longer do. A leave whose fade never ends (a hidden
  tab, a cancelled transition) no longer leaves the sync thinking the
  game was never entered.
- **F8, work in play.** Settings ride the play schedule (above);
  `visibilitychange` syncs in play only to hidden, off play only to
  visible. `commDays` counts with a key cursor on `ts` (key `ts`, primary
  key `seq`). The Comm cache is per database connection, shared by every
  adapter of the page (the runtime's counts and in-use check use the
  engine's adapter). The Comm list yields (`setTimeout(0)`) after each day
  it reads.
- **F9, kept days.** A Comm day is listed while its start is within 8 days
  6 hours (`COMM_LIST_MS`; the model's `commDayKept` the same), read whole
  (`dayRecords(day, {all})`), and a pulled piece of it is taken
  (`addDayRecords(…, {since})`): a day is given up, and its tombstone
  pushed, only once all its records are past the seven days, with a
  margin for clocks. The generated runs step 4 hours on average so days
  still age out (265 and 723 days in the runs).
- **F10, scan and write.** `LocalItems.list(kind, {scan})` is the
  engine's scan; the settings and scriptData adapters remember each
  stored value's stamp then, and their write skips a put or remove over a
  value that changed since (the seed's `main` excepted, F1). The engine
  sees it dirty next round and pushes it: local wins as the last writer.
- **F11, cleanups.** Timers go through `TimersArchive.list` and a new
  `write` (one transaction); the small kinds' words are one table
  (`SMALL_KIND_WORDS`, `smallKindNames` in unsynced-words.ts) for Log out
  and the locked copy's Remove; `settleSettingsSeed` reads the mark first
  and the sync store once.

## Owner's picks (2026-11-15)

Round 10 (`notes/research/start-menu-mockups/round10/README.md`) left two
of stage 62's UI choices for the owner to confirm:

- **2a, applied quietly.** Pulled settings of this device type still apply
  on the start menu (and wait during play, as above), but no line says so:
  "Settings from desktop, Chrome." and "…, held until the game ended." are
  gone (`settingsFromWords`, its post in `applyWritten`,
  `SETTINGS_MESSAGE_MS`).
- **3b, as built.** The Account page's sync section has no "Follows the
  account: …" line (`followsWords`, `.wc-ac-sync-follows`).

The plumbing that only fed the message is removed:

- The settings body's `from` (the writer's sync label). The adapter no
  longer adds it to `main` or `device:<type>` bodies, and stores none.
  `settingsSpec.decode` drops a `from` in an older body, whatever it holds
  (a non-string one no longer makes it unreadable). The hash exclusion
  (`KindSpec.hashed`) is removed with it: `canonicalJson` leaves out
  `undefined` keys, so the old hashes (over `{...b, from: undefined}`)
  equal the new ones over `{type, record}`. Stored records, the seed's
  hash and bodies already in the account match as they are; no loop.
- `LocalBatch.held`, `SyncRecord.waited` and the engine's `Entry.waits`
  (a held version marked so that its later write could say it waited),
  and `from`/`held` of `SettingsWritten` and `SyncWrite.settings`, which
  keep only `seedRecord`. A stored record that still carries `waited` is
  read as before; the field is ignored.

Kept: the holding itself (in use during play, `state: 'held'`, the status
count), the seed (`seedRecord`, F1) and the write hook.

## Small fixes (2026-11-15)

- **Comm prune by whole days.** `CommArchive.prune()` deleted records
  older than seven days by `ts`, while the sync lists a day until its
  start is 8 days 6 hours old (F9). A prune in a day's last hours
  shrank a listed day: the engine saw an edit and pushed the smaller
  piece, the other devices (whose write is additive) pushed the whole
  day back, and the pruning device took it again until its next prune.
  `prune()` now deletes only the days past `commDayKept` (records before
  `commKeptFrom(now)`, the start of the oldest kept day); `COMM_LIST_MS`
  and `commDayKept` moved to src/gmcp/comm-records.ts (re-exported by
  src/cloud/space/local.ts). A listed day is never changed by pruning.
  The pane still shows seven days (`loadRecent`); a device now stores a
  day's records until the day's start is 8 days 6 hours old (at most
  about 9 days 6 hours), which the sync's re-adds already did since F9.
- **`ScriptLibrary.reload()`** drops a data record no longer in the
  database (a sync delete), unless it holds `store` values not flushed.

## Addendum (2026-11-30, stage 88): pushes when the game connection ends

**What was wrong.** "In play" (`src/core/playing.ts`) is the cockpit being
the view, not the game connection being open. A player who quits in the
game (MUME closes the connection) and stays in the cockpit was still in
play for the sync: the character record's closing snapshot (ADR 0180,
written at once on the disconnect), the last Comm, timers, settings and
script data rode the 5-minute play schedule. The owner saw a stale
character on his phone right after quitting on the desktop. Only Exit
session (the start page shown again) pushed promptly.

**What changed.**

- **A `character` write always notes the 5 s sync**, in play too. Its
  writes are rare (the login poll, at most one per 5 minutes, a rent, the
  game's end), unlike Comm, timers and settings. The runtime's condition
  is now `profile | script | looks | lookImage | character | !inPlay()`;
  the stage 84 special case (`character && !isPlaying()`) is folded in.
- **The end of the live game connection is a sync moment.** A new
  dependency-free signal, `src/core/game-ended.ts` (`noteGameEnded()` /
  `onGameEnded(fn)`, in the style of `playing.ts` and `store-events.ts`),
  is called by the App on `conn.state` → `disconnected`, never for a
  replay (`replay` flag or the App replaying) and never in a log player
  App (the watch page and the log player). The runtime listens and calls
  `soon()`: a sync 5 s later. The collector writes its closing snapshot at
  once on the same `disconnected`; that write's own note moves the 5 s
  timer on, so the one sync reads it. On the game path this is a function
  call and a timer (§7.0 rule 1); the runtime is not coupled to the bus.
- **Unchanged:** pulled changes stay held while the cockpit is the view
  (the in-use rules, the game lock); Comm, timers, settings and script
  data writes during a live game still ride the play schedule; a tab
  closed mid-game still has only the hidden-tab sync (a quick keepalive
  push on hide is planned as stage 89).

Tested in `tests/unit/cloud-space-kinds.test.ts` ("pushes in play when
the game ends") and `tests/unit/app.test.ts` ("the game connection's
end").
