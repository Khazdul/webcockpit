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

## Addendum (2026-11-29): part B as built

- **An older client skips the kind.** The 0.25.0 engine reads a pulled
  item of a kind it has no spec for as `newer`: it keeps the blob in its
  sync record, emits nothing, and its rounds never visit the kind, so the
  sync ends `synced`, not `update` (`remote.ts` accepts any kind string in
  `/changes`). Once updated, the retry of `newer` records reads the blob
  it kept. Tested in `tests/unit/character-sync.test.ts` with the specs of
  0.25.0. **So no flag:** the kind is open from this release.
- **Collected only in an account's space**: `CharacterCollector`'s
  `enabled` is `currentSpace().kind === 'account'`. That needs the flag
  `sync` too (without it a login does not change space). In a replay
  nothing is collected (the replay flag of `conn.state`). The device's
  database has the store (one schema for both, version 12) but it stays
  empty.
- **Local store**: `characters`, out-of-line keys (the lowercase name).
  `CharacterStore.update` reads, applies and writes in one transaction;
  the sync adapter merges a put into what is stored (`mergeCharacter`),
  as `looks` does. The kind is not "in use" during play: a merge loses
  nothing.
- **The draft.** The collector rebuilds its snapshot at every change of
  the game state (`char`, `info`, Room.Info, the rent and played lines)
  and writes it at the moments of point 5. A lost connection resets the
  game state before the collector hears of it, so the last draft is what
  the disconnect writes.
- **"A change"** is a change of the snapshot without its times, the room
  and `played.at` (`snapshotSignature`). A change inside the 5 minutes
  after the last write is written when they end; a rent and the leaving
  moments are written at once, but never two writes within 2 s (a rent
  then the disconnect it causes become one or two writes).
- **A snapshot write keeps what it lacks**: the new snapshot is laid over
  the one before (`mergeSnapshot`), so a connection whose login poll did
  not answer still keeps %B/%b from before.
- **Level** is the poll's `%l`, else the level of Char.Vitals' xp, else
  Char.StatusVars'. `toNext` is from StatusVars' `next-level-xp` and
  `next-level-tp` (less the xp and tp, never below 0), else the level
  tables. `height` and `weight` are written back into MUME's words from
  the numbers the poll read ("four feet eleven", "eight stone and five
  pounds"): the answer's own text is not kept.
- **Timeline details** left open by the spec: the citizen entries use
  `%c`'s words ("Became a citizen of GoblinTown"); `trained` records a
  rise only (a fall is the rounding at an age's change) and only while
  `%b` is unchanged; `reroll` needs both `%b`s, and no entry when `%B`
  itself differs; `fame` and `alignment` need a known value before; a rent
  reads "Rented at the <room>, <area>" (no "the" when the room's name
  starts with an article) and a camp "Camped at …". All entries of one
  write carry the snapshot's `at`.
- **The sex bridge**: at a character's first Char.Name of a connection the
  collector reads the record; when the game knows no sex for it,
  `GameState.seedSex` takes the record's (and remembers it in
  `SexMemory`), so `sexNeeded()` is false and the login poll sends no
  probe. A probe's answer, or a typed `info`'s sex line, is in the next
  snapshot (`game.sex`).
- **Syncing** rides the play schedule (a write during play does not push
  at 5 s, like Comm and timers); off play a write notes `character` and is
  pushed 5 s later. A pulled change is noted (`noteSynced('character')`)
  for the pages of part C.
  *Amended by stage 88 (ADR 0152 addendum of 2026-11-30): a `character`
  write notes at 5 s in play too (the writes are rare), and the end of the
  live game connection asks for a sync 5 s later, so a record written when
  MUME closes the connection is pushed while the cockpit stays the view.*

## Addendum (2026-11-29): %P measured live

- **`info [%P]` answers `[1674]`** for Rasta (the owner, 2026-11-29: whole
  hours, no comma; the reader still takes commas). In the same session a
  plain `info` said "You have played 2 months, 8 days, and 21 hours (real
  time). Session: 30 mins." The two do not convert exactly (MUME's month
  is not known), so neither is made from the other.
- **The Played row** shows MUME's words when the record has them ("2
  months, 8 days, 21 hours"), else the hours ("1,674 hours"); with both,
  the words, and the hours as the value's tooltip. The tests use 1674.

## Addendum (2026-11-29): parts C and D as built

- **The row.** `StartRowKey` `characters`, letter R, the kit icon `cameo`,
  directly after `owner`, only while somebody is logged in and the page is
  in that account's space (`StartMenuInput.characters`). Its note is the
  count of records ("(10)", as Profile's name); with none, no note. The
  count (`CharacterStore.count`) is read when the menu is the top frame and
  after every write of a record (`onCharactersChanged`: `noteStored` and
  `noteSynced` of `character`). The phone's start menu is the same
  component, so it has the row too.
- **Where the pages live.** `src/chrome/frames/characters.tsx` (+ `.css`),
  exported through the account pages' lazy chunk (`openCharacters`), as
  Community's, so no chunk of its own splits the start page's. The pure
  part is `src/characters/view.ts` (unit-tested); the records and the
  looks for the portraits are `src/characters/page-data.ts`: one
  `CharacterStore` and one `LooksStore` (with the own images) per page
  load, on the current space's database. The portraits resolve with
  `resolveSelf` as the Character pane does; drawings are baked at the
  shown size × the device pixel ratio.
- **The frame** is the large box with History's width cap (1180 px), so
  the overview and the page sit in the same frame as History. The columns
  follow the page's own width (the `wc-page` container): three slips from
  1000 px, two to 640, then one; the page goes to one column under 760 px.
- **TRAINED brighter** when it differs from REROLLED (or BASE without
  %b). Alignment is "evil" (reddish) when its words hold evil, corrupt,
  wicked, malicious, Morgoth, Sauron or dark: MUME's scale is words, and
  this is a look, nothing is decided by it.
- **Height and weight** are kept as MUME's words (part B); the page reads
  the number words back for "4′11″ · 8 st 5 lb", and shows the words as
  they are when they do not read.
- **The ring** on the portrait: xp through the level by the level table
  and `toNext.xp` (gold), tp toward the next (teal), as the token's.
- **Notes**: saved 1 s after the last key and when the field is left
  (its `change`), and on leaving the page; written with
  `CharacterStore.edit`, which never makes a removed record again. A pull
  while the page is open puts the pulled notes in only when nothing typed
  here waits. The `at` is at least the stored one + 1, so a typed note
  always wins the merge on its own device.
- **RUNS** counts the runs (not the sessions) of `meta.character` equal
  to the name, any case, local and the account's
  (`listSessions(…, {remote: true})`), and opens History on Sessions with
  that character's pill chosen (`openHistory(nav, 'sessions', {character})`).
  History already had a character filter (the pills: All and one per
  character), so no chip was added: All takes it off. RUNS is off with 0
  runs.
- **REMOVE** asks with the spec's words (`Dialog` `remove-character`),
  removes the record (the sync's tombstone) and goes back to the overview
  with a flash.
- **PORTRAIT** is a seam for part E (`openPortrait` in characters.tsx):
  until the look page exists it says, in the frame's flash, that the
  portrait is chosen in the game (the Character pane). The in-game dialog
  needs a `GameState`, which the start page has not: that is part E's
  refactor.
- **Keys.** Overview: the arrows (↑ ↓ by the grid's columns), Tab, Home,
  End, Enter, Esc. Page: Tab and the arrows walk Portrait, Runs, Remove;
  Enter presses; P and R; N puts the keyboard in the notes; Esc leaves the
  field, then the page.
- **The sync gap of part B.** Leaving the game started a sync at once,
  which could run before the closing game's last snapshot was written (the
  cockpit still holds the game lock while it closes, so that write counted
  as "in play" and asked for no push). Now leaving the game also asks for
  a sync 5 s later, and a `character` write while the game is no longer the
  view (`isPlaying()` false, whatever the lock) is pushed as any change
  off play. e2e: after the rent and MUME's close, and after an Exit while
  still connected, the record is in the account within 15 s without a
  reload.

## Addendum (2026-11-29): parts E and F as built

- **The picker's subject.** `usePickerModel` takes `who`, the looks
  store and a plain `PickerSubject` (`name`, `race`, `subrace`, `sex`,
  `level`, the bars as fractions), or a getter of one, plus an optional
  `PickerMember` (`name`, `npc`) for another name. The game's are read
  by `src/looks/picker-subject.ts` (`gameSubject`, a getter read at
  every render so the dialog's Group row stays live as before;
  `gameMember`, read when the picker opens, as the old `useMemo` did).
  The race line on the Automatic card is `raceLine(race, subrace)`, the
  same words the game state made. The dialog's key ring is
  `usePickerKeys(model, root, setAt)`, shared with the page. The
  in-game dialog and the phone's page are otherwise unchanged; their
  e2e pass as before. `level` is carried but unused by the model: the
  page draws its ring from the record (`ringOf`), with xp and tp.
- **The page** (`src/chrome/frames/character-look.tsx`, `.css`, prefix
  `wc-chl-`) is a frame of the start menu's stack in the large box with
  History's width, pushed over the character page after the page's
  looks store has read its record (so it opens on the stored look's
  tab: Automatic without one). It uses the model with the record's
  race, subrace, sex and level, full bars, and `canLeave` true (logged
  in, no game). The selection previews on the page behind through the
  store's preview; Back, Esc and Cancel drop it, Use this look stores
  it with `own` (the character is yours) and pops: the `looks` item is
  pushed as any change off play (e2e: in the account within 20 s). The
  portrait and the ring moved from characters.tsx to
  `character-portrait.tsx` for both pages.
- **The share switch** on the page is the same setting
  (`character.shareLook`) as the dialog's. On the start page nothing is
  sent at once: the directory publishes the look when the character is
  next in the game, as it does for a look chosen while logged out of
  the game. The note says what others will see. Turned **off** on the
  page, the start page has no directory feed to hear the setting, so the
  page asks a directory of its own (`pageDirectory`) to unshare at once
  (the DELETE of the rows and the image's copy), as `/privacy` promises.
  A look chosen here that drops a shared own image lets the copy go at
  the next report, in the game.
- **Layout.** Wide: the 290 px preview column (the 236 px portrait with
  a 62 px ring, then the map token and the Group row side by side) and
  the tabs; the library grid takes `minmax(104px, 1fr)` columns, seven
  at 1440 × 900 (and at a tablet's 768 portrait, nine), and scrolls in
  its column. Under 720 px of the page's width, or under 560 px of the
  window's height (a phone or tablet on its side), one column: the
  116 px portrait, the map and the Group row in a row as on the phone's
  look page, the body scrolls, the foot keeps the switch and the two
  keys (two halves on a narrow page, one row in a low window). On a
  phone (`html.wc-phone`) the tabs, chips, search and grid get the
  phone look page's finger sizes (40, 32, 44 px; 56 px tokens).
- **Tablets** checked at 1024 × 768, 768 × 1024, 800 × 1280, 1280 × 800,
  1024 × 1366, 1366 × 1024 and 844 × 390, with and without touch: no
  horizontal scroll on the overview, the character page or the look
  page; the look page's low-window layout was the one fix.
- **Privacy.** The account section of `/privacy` has a Characters row;
  the page's date is the newest of its sections' dates
  (`latestChange`), so a later section's change is not hidden by an
  older one's. About has a Characters row in "What is inside"; the
  README a Characters paragraph. The account page lists no kinds, so it
  has no count of characters.
