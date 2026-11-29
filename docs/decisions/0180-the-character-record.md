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

## Addendum (2026-11-29): what part A measured

- **Played time has a code.** MUME's `help info format` (mume.org, read
  2026-11-29) lists `%P` "Playtime, in hours" and `%L` "Session time, in
  minutes", beside `%B` "Reference base abilities" and `%b` "Unmodified
  base abilities". So `%P` goes into the login poll with `%B` and `%b`
  (point 4 holds: still no new command), and `played` gets two parts:
  `hours` from `%P` and `text` from the line of a plain `info` the player
  types ("2 months, 8 days, and 20 hours"), each written when seen, with
  the newer one's `at`. `%P`'s answer was not seen live: it is read as
  whole hours, with or without thousands' commas; anything else is no
  value and the other fields are kept. The probe's hidden plain `info`
  is not read for it.
- **The login poll's form.** `%B | %b | %P` come after the six vitals and
  before `%f` (`LOGIN_FIELDS`, `pollFormat(true)`). An answer with three
  more fields is the login form; the parser takes either count and
  nothing between. `%B` and `%b` answer as `%G` does, `Str:14 Int:15
  Wis:16 Dex:8 Con:10 Wil:16 Per:8` (Rasta's log of 2026-11-29 16:57,
  `info [%B]` and `[%b]`, the same for him: he never rerolled), and are
  read by `%G`'s reader.
- **It still fits.** The login poll's answer is about 105 characters
  longer (two 46-character lists, `%P`, three separators):
  `LOGIN_ANSWER_CHARS` = 600 + 120 is used for `answerFits` while the
  login poll is due. Rasta's window (225 × 63, the log's `SIZE`) needs 4 +
  5 + 4 rows of 63 with his two affects; 80 × 24 still fits; 80 × 17 no
  longer does for the login poll (it did for the others), and the poll
  then waits as it would for any too-small window.
- **The rent lines** (fixtures: `tests/fixtures/rent-lines.ts`, from every
  `rent` and `offer` in Cockpit's session logs and the WebCockpit run logs
  in the owner's Downloads):
  - `<keeper> tells you 'It will cost you <coins> per day.'` with one to
    three coins ("18 gold coins and 74 copper pennies", "16 silver pennies
    and 10 copper pennies", "16 gold coins, 5 silver pennies, and 50
    copper pennies"); keepers seen: Takhr the orkish warden, a crouched
    orc, an elven innkeeper, the steward.
  - `You have enough money for at least <words> years!` or `… for <words>
    months.` (Rasta, 2026-11-29: "ten months.").
  - Some keepers say a line between ("Mighty warlord, your private niche
    is ready.").
  - The rent itself: `<keeper> stores your equipment in a private niche.`
    (wardens) or `<keeper> stores your stuff in the safe, and helps you into
    your chamber.` (inns), then MUME closes the connection.
  - A camp: `Renting will cost you no money per day.`, `You will be able
    to rent for a very long time.`, a blank line, `You finish building
    your camp and crawl into your tent to rest.`
  - `offer` prints the first two lines only.
  - **Not seen**, and not guessed: a keeper's line when the money does not
    last (`help rent` speaks of confiscation after an overstay, not of a
    refusal), a receptionist, a refusal of a high-level character.
- **So a rent is** the cost line, then the same keeper storing your things
  (the keeper's words must match: a player's tell of the same words is no
  rent), or the camp's cost line and its last line. A prompt drops a
  quote, so an `offer` records nothing. `lasts` is the words as sent
  ("at least nineteen years", "ten months", "a very long time"); a camp's
  rent has `camp: true` and a price of nothing.
