# Stage 84 — Characters: your characters on the start page

This stage is not a spec §5 row. The owner asked for it (2026-11-29). An account
gets a Characters page on the start menu. It shows a lineup of your
characters as cards. Each card opens a full page: the character's stats
(Base, Rerolled, Trained, Age, Current), age, belongings, where they are,
a timeline, notes and the portrait. The game fills these pages while you
play. This file is the spec and the brief for the build.

**Status: released 0.26.0, fixes in 0.26.2 (2026-11-29); the owner's live test of the portrait passed. The rest of the test guide is the owner's to go through when he plays.** Three mockup rounds were held, and round 3
was approved by the owner ("Det här ser bra ut. Kör vidare."). The technical
decisions are in ADR 0180.

## How to read this file (for the session that builds it)

1. "The owner's decisions" are fixed. Do not reopen them.
2. "The design" is what to build. Where it gives numbers, they are the
   numbers. Where it says "your call", decide and add an addendum to ADR 0180.
3. "Parts" gives the order, and what must be true and tested before the
   next part starts.
4. The mockup `notes/research/characters-mockups/round3.html` is the
   source for the look (screenshots `img/r3-*.jpg`, notes in that folder's
   `README.md`). It is a test page with inline scripts and baked-in DOM:
   port the look, do not link or copy the page. Where the mockup and this
   file differ, this file wins ("Where the mockup is not the truth").
5. The start menu, frames, kit, look picker and Character pane already
   exist. Reuse them. Do not build a second copy of any of them.

## Words

- **Character record:** what the account keeps about one character. It
  holds a snapshot, the notes and the timeline.
- **Snapshot:** what the game last said about the character. It is never
  live. It carries the time it was taken (`at`).
- **%B, %b, %G:** MUME `info` format codes. **%B** is the base stats
  chosen at creation. **%b** is the stats after a reroll. **%G** is the
  stats with age's modifier and training, without affects; the game
  plays with these. **Age modifier:** `help age`'s ability modifier for the
  character's age and race, linear between the brackets
  (`src/gmcp/age.ts`). **Trained** = round(%G − age modifier).

## The owner's decisions (2026-11-29)

1. **Where.** The start menu gets a row "Characters" in the *mine* zone,
   directly under the account (owner) row. The row is shown only while
   you are logged in.
2. **Whose.** Only your own characters, meaning the ones played while
   logged in to this account. Characters belong to the account, and a
   guest has no Characters page. Characters are not collected while you
   are logged out.
3. **Not live.** The data is the last snapshot the game gave. Nothing on
   the page claims to be current, and the page says how old it is ("As of
   29 Nov 16:57"). No OB/DB/PB, stones, buffs, vitals or anything else
   that changes from moment to moment.
4. **Look: variant B** (the start menu's ledger), as in round 3.
5. **Overview:** small cards, 10 of them visible at 1440×900 without
   scrolling. Each card has the portrait, name, level, race, age and age
   phase, and the seven %G values plain (no colour). The cards are always
   ordered by level, highest first, and there is no sorting control. The
   head has no subtitle beyond the count.
6. **Character page:**
   - **Head:** a large portrait with the level ring built into it, the
     name, the full name, sex, race and subclass, and "As of …". The
     buttons are PORTRAIT, RUNS (with the count) and REMOVE (with a trash
     icon), in that order on one row.
   - **Top right:** TIMELINE, in a fixed-height box that scrolls.
   - **Below the head**, three columns starting on one line:
     - **AGE** and **STATS**.
     - **LIFE AND BELONGINGS** (alignment first) and **WHEREABOUTS**.
     - **NOTES**.
7. **AGE:** years, months and days; the seven phases, with the current
   one marked and the next bracket's age shown; and the POINTS and REGEN
   modifiers for HP, mana and moves. Positive modifiers are green and
   negative ones are red.
8. **STATS** (not "Abilities") has the columns BASE `%B`, REROLLED `%b`,
   TRAINED, AGE and CURRENT `%G`, with a one-line legend under them.
9. **Portrait** is not a pop-up. "Look for <Name>" is a full page in the
   start menu's frames, with the same content as the in-game picker. It
   has Cancel and Use this look, and both go back to the character's
   page.
10. **Not wanted:** a reroll countdown (dropped), a weekly play-time chart
    (later, if ever), and syncing "live" values.

## What exists today (checked 2026-11-29)

- **Start menu:**
  - `src/chrome/frames/start-menu-model.ts` holds `StartRowKey`,
    `START_LETTERS` and `startMenu()`.
  - `src/chrome/frames/start-main.tsx` holds `LABELS`, `ICONS`, the `does`
    map, `useAccountRow` and the lazy account chunk.
  - The owner row exists only while the flag `accounts` is on.
- **Sync:**
  - `shared/cloud/api.ts` holds `SYNC_KINDS` and `SYNC_KINDS_OPEN`.
  - `src/cloud/sync/items.ts` holds the `KindSpec` per kind, with the
    policies `lastWriter` and `merge`.
  - `worker/sync.ts` accepts the kinds in the lists. The server sees only
    encrypted blobs and never sees a character's name.
  - `timers` is the model for "one item per character".
  - No D1 migration is needed for a new kind.
- **The hidden info poll:**
  - `src/gmcp/info-answer.ts` holds `INFO_FIELDS` and `pollFormat()`. It
    already has `%G`, level, age, height, weight, alignment, citizen,
    purse and war fame.
  - `src/gmcp/info-poll.ts` sends a login poll once per connection and
    character, then polls while a view of the card is open.
  - `src/gmcp/info-typed.ts` reads the player's own typed `info` and
    `stat`.
  - `src/gmcp/info-model.ts` holds `game.info`, and nothing in it is
    persisted.
- **Sex:** `SexMemory` (`src/gmcp/sex.ts`) is stored on the device only,
  in localStorage `wc.charSex.v1`.
- **Age:** `src/gmcp/age.ts` has the brackets, the race factors, the
  phases and the modifiers. The Character pane shows them.
- **Looks:**
  - `src/looks/picker.tsx` is mounted with `mountLookPicker(host,
    services, {who, looks, game})`. It needs a `GameState` for race,
    subrace and sex.
  - `src/looks/phone-page.tsx` is the phone's page.
  - `src/looks/store.ts` holds the per-name looks, synced as `looks`.
- **Runs:** each run's meta carries `character` (IDB index `character`).
  History is `src/chrome/frames/history*`.

## The design

### 1. The character record and its sync

The technical decisions are in ADR 0180, and this section sums them up.

- **Kind and id.** A new sync kind `character`, one item per character,
  keyed by the lowercase name like `timers`. It is open to all accounts:
  it goes in `SYNC_KINDS` and `SYNC_KINDS_OPEN`, with no flag. It counts
  against the small items' budget.
- **Body, version 1:**
  ```ts
  interface CharacterItem {
    v: 1;
    name: string;            // as GMCP Char.Name gives it ("Rasta")
    snap: CharacterSnapshot; // the newest wins (snap.at)
    notes: { text: string; at: number };          // the newest wins (at)
    timeline: TimelineEntry[];                    // union by key, newest 200
  }
  interface CharacterSnapshot {
    at: number;              // ms, when the game last said it
    fullname?: string; race?: string; subrace?: string; subclass?: string; sex?: Sex;
    level?: number;
    age?: { years: number; months: number; days: number };
    stats?: { base?: Stats; rerolled?: Stats; current?: Stats };  // %B %b %G
    xp?: number; tp?: number; toNext?: { xp: number; tp: number };
    height?: string; weight?: string;  // as MUME words them
    alignment?: string; citizen?: string[]; purse?: Purse; warFame?: { words: string; wp?: number };
    played?: { text: string; at: number };  // from a plain `info`, see §2
    room?: { name: string; area?: string; id?: number; at: number };
    rent?: { room: string; area?: string; perDay: Purse; lasts?: string; at: number };
  }
  interface TimelineEntry { key: string; at: number; kind: TimelineKind; text: string }
  ```
  Each field of the snapshot is optional. A missing value shows as "—"
  and is never invented.
- **Merge** (`policy: 'merge'`):
  - `snap`, `notes`: the newest `at` wins. A snapshot from the game never
    overwrites notes typed on another device, and notes never overwrite
    a snapshot.
  - `timeline`: the union of both sides by `key`, newest first, keeping
    200.
- **Local store.** An IDB store `characters` in the account's space, keyed
  by the lowercase name. Logging out removes it with the rest of the
  space's data. The device's (guest) space never gets one.
- **Remove.** REMOVE writes a tombstone, which deletes the item. If you
  play the character again while logged in, it comes back with a fresh
  timeline. The confirm dialog says so, and says that runs stay in
  History.
- **Sex.** The record's `sex` and `SexMemory` feed each other. A new
  device that has synced the record does not probe again. A probe result
  is written into the record.

### 2. Collecting: what is written, from where, when

Collection runs only while logged in and in the game as that character. It
lives in a module `src/gmcp/character-record.ts` with no DOM. It takes the
values from the existing models and adds no new hidden command beyond the
two codes below.

| Field | Source |
|---|---|
| name, fullname | GMCP `Char.Name` |
| race, subrace, subclass | GMCP `Char.StatusVars` |
| level, age, height, weight, alignment, citizen, purse, war fame, %G | the info poll (`game.info`), as today |
| **%B, %b** | **new:** two fields `base` (`%B`) and `rerolled` (`%b`) added to the **login poll only**, since they almost never change |
| xp, tp, toNext | GMCP `Char.Vitals` and the existing derivation |
| sex | `SexMemory` and the probe |
| played | the "You have played …" line of a plain `info`: the sex probe's answer, or one the player types (`info-typed.ts`). It keeps its own `at`. Part A checks whether MUME has a `%` code for it. If one exists, it goes into the login poll instead |
| room | GMCP `Room.Info` (`name`, `area`, `id`) when a snapshot is written |
| rent | the rent lines (part A collects the variants): "It will cost you X gold coins, Y silver pennies, and Z copper pennies per day." and "You have enough money for <words>.", plus the current room and area |

**When a snapshot is written** (debounced, one write per 2 s at most):

- after the login poll's answer (the first snapshot of a connection);
- after a later poll answer or a typed `info`/`stat`, if a recorded field
  changed, and no more than once per 5 minutes;
- at once on the rent lines;
- on `quit`, on losing the connection, and on leaving the character
  (the room and `at`).

The sync engine pushes on its normal schedule.

**Timeline**, derived when a snapshot is written by comparing it with the
one before. The key makes each entry idempotent across devices.

| kind | when | text | key |
|---|---|---|---|
| `first` | first record | "First seen by MUME Cockpit, level 71, 57 years old" | `first` |
| `level` | level went up | "Reached level 74" | `level:74` |
| `phase` | age phase went up | "Entered the 3rd age" | `phase:3` |
| `citizen` | a town added or lost | "Became a citizen of Goblin-town" / "No longer welcome in …" | `citizen:+goblin-town:<day>` |
| `reroll` | %b changed, %B not | "Rerolled: Str 14→15, Dex 8→9" | `reroll:<day>` |
| `trained` | Trained changed by ≥1 for a stat, %b not | "Dexterity trained up to 11" | `trained:dex:11` |
| `rent` | the rent lines | "Rented at the Orc Sleeping Warrens, Goblin-town" | `rent:<day>` |
| `fame` | war fame's words changed | "War fame: “Your supremacy …” (17 wp)" | `fame:<words>` |
| `alignment` | alignment's words changed | "Alignment: totally corrupted …" | `alignment:<words>` |

`<day>` is the local date `YYYY-MM-DD`. Two rents on one day keep the
latest text.

### 3. The start menu row

- `StartRowKey` gets `'characters'` with the letter **R** (C is
  Community's), the label "Characters", the cameo icon from the mockup
  (a kit icon in the menu's set), and the count as its note, e.g. "10".
- It goes directly after `owner` in `startMenu()`, and only when
  logged in: `StartMenuInput.characters: { count } | null`.
- With no records yet, the row shows no count and opens the empty state.
- The phone's start menu gets the same row.

### 4. The overview (mockup screen "Overview")

- **Frame:** the start menu's big frame, titled "Characters", with Back.
- **Head:** the account name, and under it "10 characters".
- **Grid:** three columns of slips at 1440×900, showing 10–12 without
  scrolling. Narrower windows get two columns, and a phone gets one. More
  characters scroll.
- **Slip:** a square portrait (the resolved look, `src/looks/resolve.ts`),
  the name in small capitals, "L74" on the right, then "Tarkhnarb orc ·
  58, 2nd age", the ruled %G strip (STR … PER, plain), "played 1 h ago"
  on the left and the last area (or the first citizenship) on the right.
- **Order:** level, highest first; then the name.
- **Foot:** "122 runs in History · kept with your account".
- **Empty state:** "Play a character while logged in and it shows up
  here."
- **Keyboard:** the arrows move between slips, Enter opens one, and Esc
  goes back. The same focus ring as the start menu.

### 5. The character page (mockup screen "Character page")

- **Head (left):**
  - The portrait, 178 px on desktop and 116 px on the phone, with the
    level ring on its lower right corner (the token's ring: gold for xp,
    teal for tp, the level in the middle).
  - Beside it: the name, the full name in italics, "male Tarkhnarb orc ·
    Champion", and a faint "As of 29 Nov 16:57".
  - The buttons PORTRAIT, RUNS 23 and REMOVE (trash icon, the quiet
    danger style). The kit hides icons on touch.
- **TIMELINE (top right):** a fixed-height box (196 px on desktop) that
  scrolls, newest first, with a fade at its foot as the scroll hint.
- **Column 1:**
  - **AGE:** years, months and days; "2nd age · 3rd at 64" (the next
    bracket's age for the race); the strip of seven phases with the
    current one marked; and the table POINTS/REGEN × HP/MANA/MOVES from
    `age.ts`, with positive values green and negative values red.
  - **STATS:** rows STR … PER, columns BASE (%B), REROLLED (%b),
    TRAINED, AGE and CURRENT (%G).
    - AGE has one decimal, with "·" for 0.
    - TRAINED is round(%G − the unrounded age modifier).
    - A REROLLED or TRAINED value that differs from the column before it
      is a little brighter, with no colour.
    - CURRENT is the emphasised column.
    - The legend: "Base: at creation. Rerolled: after a reroll. Trained:
      current less age. Age: what `help age` gives now. Current: what the
      game uses."
    - Without %B/%b (a record from before this stage's poll), those
      columns show "—" and TRAINED still shows.
- **Column 2:**
  - **LIFE AND BELONGINGS**, as dotted-leader rows: Alignment (italic,
    reddish when evil), Purse (gold, silver and copper with the coin dots),
    Citizen, Height · weight, Played, Experience, Travel points and War
    fame.
  - **WHEREABOUTS:** Last room, Area, Rented at, Rent a day and Money
    lasts.
- **Column 3:** **NOTES**, a textarea in the kit's look. It is saved 1 s
  after the last key and on blur, up to 4000 characters. It starts on the
  same line as LIFE AND BELONGINGS.
- **RUNS** opens History on Sessions, filtered to the character. If
  History has no character filter yet, add one as a removable chip
  "Rasta ×". The count is the number of runs with `meta.character` equal
  to the name, from local and account runs.
- **REMOVE** asks first: "Remove Rasta from your characters? The notes
  and the timeline go. Your runs stay in History. Rasta comes back if you
  play it again while logged in."
- **Phone order:** head, buttons (full width), Timeline (230 px), Age,
  Stats, Life, Whereabouts, Notes.

### 6. The portrait page (mockup screen "Change portrait")

- PORTRAIT opens "Look for <Name>" as a full page in the same frame. Back
  and Cancel return to the character page without a change. Use this
  look saves the look (`looks` store, as the in-game picker does) and
  returns. The page then shows the new portrait.
- **Content:** the stage 80 picker's content in a wide layout.
  - **Left:** the preview column, with the large preview and the level
    ring, the map token and the Group row.
  - **Right:** the tabs Automatic, Library (7 columns of tokens, and the
    chips, sex, Mounts/Mobs and search) and My images (the shelf and
    Add image).
  - **Foot:** the switch "Show my look to other MUME Cockpit players" with
    its note, then Cancel and Use this look.
- **Refactor:** the picker's state and parts must take `who` plus a plain
  `{race, subrace, sex, level}` instead of a `GameState`. The in-game
  dialog and this page then share one implementation, and the dialog
  keeps its look. The page opens on the tab of the current look.
- The phone uses the same page in one column (`phone-page.tsx`'s layout).

### 7. Privacy and docs

- The character record is an encrypted sync item like the others. The
  server learns its size and that it exists, but not the character's
  name.
- Update the About text, `/privacy` (the account data list) and
  `notes/research/cloud-data-inventory.md`.
- The account page's data summary, if it lists kinds, counts "N
  characters".

### 8. Not in this stage

- Other players' characters, and any directory of characters.
- A reroll countdown, and play-time charts.
- Collecting while logged out, and importing characters from old runs.
  Runs already carry `meta.character`, so a later stage may offer "add
  from History".
- Live values (OB/DB/PB, vitals, affects).

### Where the mockup is not the truth

- The mockup invents the timeline entries, the other nine characters,
  the account name `olorin` and the run counts.
- The library pictures other than the orcs and Elf-F-Scout are blurry in
  the large preview only because the mockup embeds their thumbnails. The
  real page uses the full images.
- The mockup opens the portrait page on Library with Orc-M-Renegade
  chosen. The real page opens on the current look's tab with nothing
  newly chosen.
- The mockup's start-menu row says "Characters (10)". The real row
  carries the count as its note, the way Profile carries its name.

## Parts

### A. Measure (no UI)

- Find out whether MUME has an `info` `%` code for played time. Check
  `help info` on mume.org and in Cockpit's logs (`/home/ole/MUME`, read
  only). If one exists, use it in the login poll. If not, the played line
  comes from a plain `info` (§2).
- Collect the rent lines' variants (inns, wardens, receptionists, and "not
  enough money") from Cockpit's session logs and WebCockpit run logs. Put
  them in `tests/fixtures/` and in an addendum to ADR 0180.
- Confirm `info [%B]` and `[%b]` answer in the poll's separated form, from
  Rasta's log `~/Downloads/Rasta-2026-11-29T16-57-24.log`, and that the
  login poll's answer still fits (`answerFits`).
- **Done when:** the addendum is written, and the fixtures and their
  parser tests are in.

### B. The record, the kind and collection

- Add `character` to `SYNC_KINDS` and `SYNC_KINDS_OPEN` and a
  `characterSpec` with merge and decode. Check what an older client does
  with an unknown kind in `/changes`: it must skip it, not fail. If it
  fails, gate the kind behind a flag for one release (ADR addendum).
- Add `%B` and `%b` to the login poll, the IDB store, `character-record.ts`
  (snapshot, write moments, timeline derivation, rent parsing) and the
  sex bridge.
- **Unit tests:** merge (snap, notes, timeline), decode, the timeline
  rules, the rent parser, and the write moments with an injected clock.
- **e2e:** a replayed log while logged in (the e2e account fake) creates
  Rasta's record with %B/%b/%G, age, purse, room and rent. Logged out,
  nothing is created.
- **Done when:** the tests are green and the record is seen syncing to a
  second context.

### C. The start menu row and the overview

- The row, its gating, its letter and count; the overview (§4); the empty
  state; the keyboard.
- **e2e:** the row is absent while logged out and present while logged
  in. 10 seeded records fit at 1440×900. The cards are ordered by level.
- **Done when:** screenshots match round 3's overview.

### D. The character page

- §5 complete, with Notes saving and syncing, RUNS with the History
  filter, and REMOVE with its confirm.
- **e2e:** the stats columns for Rasta (BASE 14 15 16 8 10 16 8, AGE +1.0
  +1.0 · +0.3 +1.0 +1.0 +0.3, TRAINED 15 15 16 11 11 15 8, CURRENT 16 16
  16 11 12 16 8). A note typed in one context shows in a second one.
  Remove makes the record go and come back after replaying the log.
- **Done when:** screenshots match round 3's page.

### E. The portrait page

- The picker refactor (§6), the page, and the phone page.
- **e2e:** choose a library token, Use this look, and the page and the
  slip show it. Cancel changes nothing. The in-game dialog still works
  (its existing tests pass).

### F. Phone, tablet, docs

- Phone and tablet layouts, About and `/privacy`, the cloud data
  inventory, and the README's feature list.
- A full e2e run at 5 workers, alone on the machine.
- Write the test guide below, and record the session.

## Documents

- ADR 0180 (the character record, its sync and its collection), with
  addenda from parts A and B.
- `notes/research/characters-mockups/` (rounds 1–3, `README.md`).
- Related: ADR 0166 (the info poll), ADR 0172 (looks sync), ADR 0149 (the
  start menu).

## Test material

- `~/Downloads/Rasta-2026-11-29T16-57-24.log`: login, `info [%B]`,
  `[%b]`, `[%G]`, a plain `info`, `stat` and `rent` at the Orc Sleeping
  Warrens.
- The existing fixtures `gmcp-demo.log` and the Rasta, Dubb and Melker
  run logs used in stage 77.

## Tasks

- [x] Mockup rounds 1–3, round 3 approved (2026-11-29)
- [x] This file and ADR 0180
- [x] A. Measure: played-time code, rent variants, %B/%b in the poll
  (2026-11-29). `help info format` has `%P` (playtime in hours): the login
  poll asks `%B | %b | %P` after the vitals. Seven rent samples (wardens,
  a crouched orc, an innkeeper, a steward, a camp, an offer) in
  `tests/fixtures/rent-lines.ts`; no "not enough money" line in any log.
  The login answer is about 105 characters longer: `LOGIN_ANSWER_CHARS`
  720; Rasta's 225 × 63 fits, 80 × 24 fits, 80 × 17 waits. ADR 0180
  addendum "what part A measured".
- [x] B. Record, sync kind, collection, timeline (2026-11-29). Kind
  `character` open with no flag (an older client skips it: tested);
  DB version 12, store `characters`; `src/gmcp/character-record.ts`
  (record, merge, decode, timeline, rent reader, `CharacterCollector`),
  `src/characters/store.ts`; App collects only in an account's space and
  not in a replay; the sex bridge (`GameState.seedSex`). Unit tests
  `character-record.test.ts` (32), `character-sync.test.ts` (4); e2e
  `characters-record.spec.ts` (Rasta's log logged in → his record,
  pushed and pulled by a second desktop; logged out → none). ADR 0180
  addendum "part B as built". For part C: `CharacterStore.list()` and
  `onSynced('character')` are there to read the records.
- [x] C. Start menu row and overview (2026-11-29). Row `characters` (R,
  the kit icon `cameo`, the count as its note) under the owner row, logged
  in and in the account's space only, the phone's menu too; the overview in
  the large box (History's width), three columns at 1440 × 900, level first,
  the empty state, the keys. `src/characters/view.ts` (pure),
  `src/characters/page-data.ts`, `src/chrome/frames/characters.tsx`.
  Screenshots `notes/research/characters-mockups/img/built-overview.png`,
  `built-phone-overview.png`.
- [x] D. Character page (2026-11-29). Head with the ring, Timeline box,
  Age, Stats (Rasta's columns as the spec), Life, Whereabouts, Notes
  (1 s / blur, synced), Runs → History's Sessions with the character's
  pill, Remove with its question; PORTRAIT a seam for part E (says where
  to choose it today). The part B sync gap (a record written as the game
  closes was not pushed until the next period) fixed in the sync runtime.
  `%P` measured live (`[1674]`); Played shows MUME's words, else the hours.
  Unit `characters-view.test.ts`; e2e `characters-pages.spec.ts` (the
  helpers shared with part B's in `characters-play.ts`). ADR 0180 addenda
  "%P measured live" and "parts C and D as built". Screenshots
  `built-page.png`, `built-phone-page.png`, `built-phone-page-scroll.png`.
- [x] E. Portrait page (2026-11-29). The picker's model takes `who` and a
  plain `PickerSubject` (`src/looks/picker-subject.ts` reads the game's);
  the dialog's keys are `usePickerKeys`; "Look for <Name>"
  (`src/chrome/frames/character-look.tsx`) in the large box, opened by
  PORTRAIT, on the stored look's tab; Use stores the look (synced) and the
  page and the slip show it; one column on a phone. e2e
  `characters-look.spec.ts`; the in-game picker's e2e pass. Screenshots
  `built-picker.png`, `built-picker-phone.png`. ADR 0180 addendum "parts E
  and F as built".
- [x] F. Phone, tablet, docs, full e2e, test guide (2026-11-29). Tablets
  checked at 1024 × 768, 768 × 1024, 800 × 1280, 1280 × 800, 1024 × 1366,
  1366 × 1024 and 844 × 390, touch and not: no horizontal scroll; the look
  page got a low-window layout. About, `/privacy` (a Characters row; the
  page's date is the newest section's), the README, the cloud data
  inventory; the account page lists no kinds. Full e2e at 5 workers: 2381
  passed, 4 failed; alone: `about.spec` (both browsers, the new About row:
  the spec updated) and `profile-apply.spec:121` (firefox, passes alone)
  done; `looks-own.spec.ts:193` (chromium) still fails as before the
  stage (its map-pixel check, not the picker).

## Test guide

Built on 2026-11-29, parts A–F. Everything is on `main` (not pushed). Not
on staging and not released.

### Before you start

- **Restart your dev server on 5173**: it serves the version it was
  started with and knows nothing of this stage. The Characters page needs
  an account, so start it with the local Worker: `npm run dev:cloud`, and
  once give the local database the flags `accounts` and `sync`:
  `npx wrangler d1 execute DB --local --command "INSERT OR REPLACE INTO flag VALUES ('accounts', 1), ('sync', 1)"`.
  Then make an account (or log in to the one you made before) from the
  start menu's owner row.
- Desktop: <http://localhost:5173/>, real MUME, Rasta (or any character
  of yours). A second browser (or a private window) on the same address
  for the sync tests.
- Logged out nothing is collected and the row is not there: that is
  intended.

### 1. The row and the overview

1. Logged in, the start menu has **Characters** (letter R) directly under
   your account's row, with the count as its note, e.g. "(3)"; none
   before your first character.
2. Open it: the large frame "Characters", your account name and "N
   characters". With no records: "Play a character while logged in and it
   shows up here."
3. The slips: portrait, name, L74, "Tarkhnarb orc · 58, 2nd age", the
   seven %G values, "played … ago" and the last area. Highest level first,
   then the name; three columns at full width, two narrower.
4. Keys: arrows (↑ ↓ by the columns), Home, End, Enter opens, Esc back.

### 2. Playing Rasta while logged in creates and updates his card

1. Log in to MUME as Rasta from the start page. The hidden login poll
   now also asks `%B | %b | %P` (base, rerolled, play time); nothing shows
   in the game text.
2. Type `info` once: its "You have played 2 months, 8 days …" line becomes
   the Played row's words (without it the row shows the hours of `%P`).
3. Walk a bit, then `rent` at the Orc Sleeping Warrens (or any keeper):
   the rent is written at once. MUME closes the connection; go back to
   the start page.
4. Characters → Rasta: "As of" is the time of the rent. Whereabouts has
   the last room, area, "Rented at", "Rent a day" with the coins and
   "Money lasts" ("ten months"); the Timeline has "Rented at the Orc
   Sleeping Warrens, Goblin-town" (and "First seen by MUME Cockpit …" the
   first time).

### 3. The character page

1. Head: the large portrait with the level ring (gold xp, teal tp), the
   name, "Rasta Fari", "male Tarkhnarb orc · Champion", "As of …", and
   PORTRAIT, RUNS n, REMOVE in one row.
2. STATS for Rasta should read:
   - BASE `%B` 14 15 16 8 10 16 8
   - REROLLED `%b` the same (he never rerolled)
   - TRAINED 15 15 16 11 11 15 8
   - AGE +1.0 +1.0 · +0.3 +1.0 +1.0 +0.3
   - CURRENT `%G` 16 16 16 11 12 16 8
3. AGE: years, months, days; "2nd age · 3rd at 64"; the seven phases
   with the current one marked; POINTS and REGEN for HP, mana and moves
   (green up, red down).
4. LIFE AND BELONGINGS: alignment (reddish when evil), purse, citizen,
   height · weight, played, experience, travel points, war fame.

### 4. Notes sync to a second device

1. On Rasta's page press N (or click NOTES) and type a line. It is saved
   a second after the last key.
2. In the second browser, log in to the same account, Characters →
   Rasta: the note is there within a few seconds (a reload if it is not).
   Type there; the first browser shows it when it is open on the page.

### 5. RUNS, REMOVE and coming back

1. RUNS (with the count of Rasta's runs) opens History on Sessions with
   Rasta's pill chosen. All takes the filter off; Esc goes back.
2. REMOVE asks: "Remove Rasta from your characters? The notes and the
   timeline go. Your runs stay in History. Rasta comes back if you play
   it again while logged in." Remove: back on the overview, Rasta gone
   (also in the second browser after a sync).
3. Play Rasta again while logged in and leave the game: he is back, with
   a fresh timeline and no notes.

### 6. PORTRAIT: "Look for Rasta"

1. PORTRAIT opens "Look for Rasta" in the same frame: the preview column
   (the large portrait with the ring, the map token, the Group row) and
   the tabs Automatic, Library, My images. It opens on the tab of his
   current look with nothing newly chosen.
2. Library: chips (Orcs …), Male/Female, Mounts/Mobs, the search; seven
   columns at full width. Pick one: the preview follows.
3. Cancel (or Back, or Esc): the page shows the old portrait.
4. Pick again and **Use this look**: back on the page with the new
   portrait; Back: the slip shows it too. Start the game as Rasta: the
   Character pane has the same look, and the second browser gets it
   with the sync.
5. My images: your shelf (Add image works as in the game's dialog).
6. The switch "Show my look to other MUME Cockpit players" is the same
   setting as in the game's dialog.

### 7. Phone and tablet

1. Phone (or the browser's device mode, 390 × 844): the row, the
   overview in one column, the page in the order head, buttons,
   Timeline, Age, Stats, Life, Whereabouts, Notes; PORTRAIT gives the
   look page in one column, the preview's three pieces in a row, the
   switch and Cancel / Use this look at the foot.
2. A tablet (iPad or 1024 × 768, 768 × 1024, both ways): two columns of
   slips, the page in three columns or one; the look page side by side
   or one column. On its side (a low window) the look page is one column
   that scrolls with the foot in one row.

### Feedback wanted

- The overview and the page with your own characters: is anything you
  care about missing or wrong (the stats columns, Played, Whereabouts)?
- The timeline's entries after a few days of play: too many, too few?
- The look page: is it the in-game picker you know, at the right size?
- Phone and tablet: a yes or no on the layouts.
- Whether this goes into the next release (the kind `character` is open
  with no flag: an older client skips it).

## Owner feedback

- **2026-11-29, live in production (0.26.0):** a portrait changed on the
  start page's "Look for Rasta" did not show in the game after logging in
  as Rasta again. Cause: the game's looks store is made once per tab and
  did not read a write by the page's store. Fixed in 0.26.2 (`08b9c9b2`).
- **2026-11-29:** remove %B, %b and %G under the stats columns' headings
  (`fda6563b`, in 0.26.2).
- **2026-11-29, live in production (0.26.2):** changing the portrait now
  works as expected (the owner).
