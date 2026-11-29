# 0180 — The character record: what the account keeps per character

- Status: Accepted (2026-11-29), main session; to be built in stage 84
- Related: stage 84 (`docs/stages/84-characters.md`); ADR 0146 and
  0152 (sync kinds); ADR 0166 (the hidden info poll); ADR 0172 (looks
  sync)

## Context

The owner wants a Characters page on the start menu. It shows the
account's own characters with a snapshot of what the game last said:
stats as %B, %b and %G, age, belongings, whereabouts, a timeline and
notes. Today nothing from the info poll is persisted. The account has no
list of its characters, and the server sees only encrypted blobs.

## Decision

1. **One sync kind, `character`, with one item per character**, keyed by
   the lowercase name (the model is `timers`). It is in `SYNC_KINDS` and
   `SYNC_KINDS_OPEN` with no flag. It counts against the small items'
   budget. The server is unchanged except for the two lists, and needs no
   migration. The server never sees the name.
2. **The body is `{ v, name, snap, notes, timeline }`, merged per part.**
   - `snap` and `notes`: the newest `at` wins.
   - `timeline`: the union by key, keeping the newest 200.
   - So a game snapshot from one device and notes typed on another never
     overwrite each other.
3. **Collected only while logged in**, in the account's space. A guest
   collects nothing, and logging out removes the store with the space.
   This is the owner's decision.
4. **No new hidden command.** `%B` and `%b` are added to the existing
   **login** poll only (they change only through a reroll or
   training). Everything else comes from the models that exist: GMCP,
   `game.info`, the typed `info`/`stat`, `SexMemory`, `Room.Info` and the
   rent lines.
5. **Snapshots are written at moments, not continuously:**
   - after the login poll;
   - on a change seen in a later answer, at most once per 5 minutes;
   - at once on rent;
   - on quit, disconnect or a change of character.
   Writes are debounced to 2 s.
6. **Timeline entries are derived** by comparing a snapshot with the one
   before. Each entry carries a key that makes it idempotent, so two
   devices produce the same entry once.
7. **Remove is a tombstone.** Playing the character again while logged
   in creates a fresh record. There is no "never again" list: that would
   be one more kind of state to explain, for a rare case.
8. **The record's sex seeds `SexMemory`**, and a probe's result is
   written back. A synced device need not probe.

## Consequences

- An older client must tolerate an unknown kind in `/changes`. Stage 84
  part B checks this. If it does not, the kind sits behind a flag for
  one release.
- The record grows with the timeline, to a few KB at most (200 short
  entries).
- A character played only while logged out never appears. That is
  intended. Importing from runs is left for a later stage.
