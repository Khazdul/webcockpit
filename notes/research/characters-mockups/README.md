# Characters mockups

Throwaway mockups for the planned **Characters** page: the account's own
characters, as the game last told them, reached from the start menu. They
are not app code; nothing here goes into `src/`.

## Round 1 (2026-11-29)

Open `round1.html` from disk (1.3 MB, no network). The first row of buttons
picks **Variant A** or **Variant B**, the second the screen: Start menu,
Overview (desktop), Character page (desktop), Change portrait, Phone (the
overview and the page side by side at 390 × 844). Clicking a card opens that
character's page; the Start menu's Characters row opens the overview; Back
goes up. In A the page's folder tabs (Stats, Lore, Chronicle) switch. The
address keeps the place (`#a.page.hallas.stats`; add `.bare` for the stage
alone).

### The owner's decisions this round is drawn from

- A start-menu row **Characters** in the "mine" zone, directly under the
  account row, only when logged in.
- Only the account's own characters (those played while logged in).
- A snapshot from the last time the game said it, never live; its age is
  shown plainly ("last played 1 h ago", "As of 29 Nov 16:57").
- **Overview**: a grid of small cards, 8–10 on a 1440 × 900 screen without
  scrolling, last played first. Each card: portrait, name, level, age and
  its age phase, the in-game stats `%G` (Str Int Wis Dex Con Wil Per), race,
  last played.
- **Character page**: head (big portrait, Change portrait into the look
  picker with Automatic / Library / My images and "Show my look to others",
  full name or title, race, sex, level ring, alignment); age (years, months,
  days, its phase and modifiers as the Character pane shows them, beside the
  `%G` stats); the stats table Base `%B`, Current `%b` with the training
  difference (improve / neglect) and age's effect (`%G − %b`); life and
  belongings (gold, citizenships, height, weight, played time, XP and TP
  to the next level, war fame); whereabouts (last room and area, where
  rented, rent a day, how long the money lasts); a derived timeline; notes;
  "Runs with …" and "Remove from my characters". No OB/DB/PB, no stones, no
  vitals: nothing live.
- Phone layouts for both.

### The two variants

- **A, the Character pane's language.** A hall of iron cards: the square
  iron portrait with the name in its glass band and the level ring on its
  corner (gold: xp toward the next level, teal: tp), as the stage 77 pane.
  The page is the pane grown large: the fixed left column, the pane's cells
  and the vertical folder tabs (Stats, Lore, Chronicle); the notes on
  parchment. Ten cards in 5 × 2.
- **B, the start menu's ledger.** The Account page's head, ruled slips in
  three columns (square portrait, name in small capitals, level, race and
  age, a ruled strip of `%G`, last played, first citizenship), the kit's
  section rules, dotted leaders and mono figures. The page is one ledger
  with everything on one desktop screen, in three ruled columns; up to
  twelve slips fit on the overview.

### Screens (`img/`, headless Chromium, desktop 1440 × 900, phone 390 × 844)

| File | Shows |
|---|---|
| `start.jpg` | The start menu logged in, with the Characters row (selected), letter R, "(10)" |
| `a-overview.jpg` | A: the ten iron cards |
| `a-page-stats.jpg` | A: Rasta, Stats tab (the `%G` cells with age's deltas, age box with the seven ages and the modifiers, Base / Training / Current / Age / In game, the level bars) |
| `a-page-lore.jpg` | A: Rasta, Lore tab (life and belongings, whereabouts) |
| `a-page-chron.jpg` | A: Rasta, Chronicle tab (timeline, notes on parchment) |
| `a-page-hallas.jpg` | A: Hallas, the elderly one (6th age maluses; Wil improved, Per neglected) |
| `a-picker.jpg` | A: the look picker over the page, Library tab, Orcs |
| `a-phone.jpg`, `a-phone-scroll.jpg` | A on the phone: overview and page, top and scrolled to the end |
| `b-overview.jpg` | B: the ten slips |
| `b-page.jpg` | B: Rasta's ledger |
| `b-page-hallas.jpg` | B: Hallas's ledger |
| `b-picker.jpg` | B: the look picker over the ledger |
| `b-phone.jpg`, `b-phone-scroll.jpg` | B on the phone: overview and page, top and scrolled to the end |

### Data

Rasta is real, from the owner's log of 2026-11-29 16:57 (`info`,
`info %B`, `%b`, `%G`, `rent`, GMCP `Room.Info` and `Char.StatusVars`). The
other nine are invented: Azrubel (Black Númenórean), Aldereth (Noldo),
Brokkr (Longbeard), Hrodgar (Beorning), Hallas (Eriadorian, 76, 6th age),
Dorlas (Dúnadan), Lugrash (hill troll), Nimloth (Silvan, a library picture),
Gittan (Harfoot, 29, 1st age). Their age phases and modifiers come from
`src/gmcp/age.ts`; their `%G` is `%b` plus `help age`'s rounded ability
modifiers.

### Open points

- Rasta's real `%G − %b` (+2 +1 0 +3 +2 0 0) is not what `help age` gives
  a 58-year-old orc in the 2nd age (about +1 +1 0 +0.3 +1 +1 +0.3). `%G` may
  hold more than age (race?). The "Age" row and column say `G − b` as asked;
  the label wants checking. (`info`'s "Your base abilities are" line shows
  the `%G` values.)
- Guessed: the row's letter R (C is Community's) and its note "(10)"; how
  far into level 74 Rasta is (the ring and bars); the timeline's events and
  dates; the invented characters' alignments, citizenships, rents and war
  fame words; the subclass is shown only for Rasta (the only one with
  `Char.StatusVars`).
- The picker is drawn with its real classes (stage 80) on desktop only; the
  phone's own look page is not drawn.

## Round 2 (2026-11-29): the ledger (variant B) only

Open `round2.html` (1.3 MB, no network). `round1.html` is unchanged. There
is no variant switch now. The screen switch has Start menu, Overview, Character page,
Change portrait and Phone. The address is `#page.hallas`, `#phone.rasta`, …
(add `.bare` for the stage alone).

### The owner's changes

1. Overview: the `%G` values are plain (no green or red). The subtitle "as the
   game last told it, last played first" and the footer "Green and red …"
   are gone. The head says "olorin · 10 characters", and the foot only "122
   runs in History · kept with your account".
2. Page: ABILITIES became **STATS**, with the owner's definitions. The columns are:
   Base `%B` (at creation), Rerolled `%b` (after a reroll), Trained
   (`%G` − age, rounded), Age (`help age`'s ability modifier, linear between
   the brackets by the race's factor, one decimal, `·` for 0), and Current `%G`.
   A changed Rerolled or Trained value is lit. A one-line legend under the table
   gives the definitions.
3. The snapshot strip with the green dot is gone; a faint "As of 29 Nov
   16:57" sits at the very bottom right of the page.
4. The "xp · tp to level 75" text is gone. The level ring sits on the
   portrait's lower right corner, like a token's ring. The portrait grew from 132 to
   178 px (116 on the phone).
5. The Timeline is at the top right, with Notes and Remove under it. The
   rest is two columns under the head: Age and Stats, then Life and
   belongings and Whereabouts. Everything is still on one 1440 × 900 screen.
6. Phone: the same, in one column: head (with the ring on the portrait),
   Age, Stats, Life and belongings, Whereabouts, Timeline, Notes, Remove,
   "As of".

### The stats under the definitions

The age modifier is the one the Character pane's table uses
(`src/gmcp/age.ts`, `AGE_MODIFIERS.abilities`, interpolated as `ageAt`). It
is copied into the mockup. Rasta (orc, 58 y 9 m 19 d, 2nd age, 68 % of the way
to the 3rd) gets age +1.0 +1.0 · +0.3 +1.0 +1.0 +0.3. With his real `%G` 16 16
16 11 12 16 8, that makes him **Trained 15 15 16 11 11 15 8**. Since his Base and
Rerolled are both 14 15 16 8 10 16 8, he has trained Str +1, Dex +3 and Con +1,
and neglected Wil −1. The invented characters come from
`build/gen-data2.mjs` (Base, Rerolled and Trained chosen, then `%G` =
round(Trained + age)):

- **Rerolled:** Azrubel, Brokkr and Dorlas (each with a "Rerolled: …" line in the timeline).
- **Trained:** Azrubel, Aldereth, Brokkr, Hallas (Wil +2, Per −1), Dorlas and Nimloth.
- **Untouched:** Hrodgar, Lugrash and Gittan.

### Screens (`img/r2-*.jpg`)

| File | Shows |
|---|---|
| `r2-start.jpg` | The start menu with the Characters row (unchanged from round 1) |
| `r2-overview.jpg` | The ten slips, plain `%G` |
| `r2-page.jpg` | Rasta's page |
| `r2-page-hallas.jpg` | Hallas (6th age: negative ages, trained Wil and Per) |
| `r2-page-brokkr.jpg` | Brokkr (rerolled and trained, empty notes) |
| `r2-picker.jpg` | The look picker over the page |
| `r2-phone.jpg`, `r2-phone-scroll.jpg` | Phone: overview and page, top and scrolled to the end |

### Decided here

- Age is shown to one decimal, but Trained is computed from the unrounded
  modifier. So Hallas's Str reads 14 (current), −1.5 (age), 15 (trained),
  not 16: the true modifier is −1.46.
- A changed Rerolled or Trained value is lit (brighter), not coloured.
- On the phone, the Timeline comes after Whereabouts (not straight after
  the head), so the order reads as on the desktop's left half first.
- The overview slips keep "L74" as text (the ring is on the page only).

Build: `node build/gen-data2.mjs`, `node build/build.mjs 2`,
`node build/shoot.mjs 2` (from this folder's parent paths as above). Round
2's own sources are `data2.js`, `mock2.js`, `mock2.css` and `shell2.js`.
`build.mjs` and `shoot.mjs` take `2` for round 2.

## Round 3 (2026-11-29): the ledger, refined

Open `round3.html`; rounds 1 and 2 are unchanged. The address works as in round 2
(`#page.hallas`, `#phone.rasta`, `.bare`).

### The owner's changes

1. Age: the Points and Regen modifiers are green when positive, red when
   negative, and neutral at 0.
2. Notes starts on the same line as Age and Life and belongings: the
   page below the head is three columns from one line (Age + Stats | Life and
   belongings + Whereabouts | Notes). The Timeline, top right beside the
   head, is a fixed-height (196 px) well that scrolls, with a fade at its foot. More invented
   entries were added (Rasta has 15; Azrubel, Aldereth and Hallas got more too) so that it
   scrolls. Notes fills its column down to the foot of Whereabouts.
3. Alignment is now the first row of Life and belongings, in italic, red-ish
   for the evil ones.
4. "As of 29 Nov 16:57" is in the head under the race line, faint italic, and is
   gone from the bottom right.
5. The head's buttons are **Portrait**, **Runs 23** and **Remove**. Remove has the
   kit's own trash icon (`look-icons.tsx` `trash`) in the quiet danger style.
   The old Remove button and "The runs stay in History." under Notes are gone.
6. The overview has no sorting control; it is always highest level first.
7. On the phone the head is portrait and name, then the three buttons in one row across
   the width, then the Timeline box (230 px), Age, Stats, Life, Whereabouts and Notes.

8. **Look for Rasta is a page, not a pop-up.** Portrait opens it in the big
   frame, with the title "Look for Rasta" on the frame and Back to the page. Its content stays close to the
   stage 80 picker:
   - **Left: Preview.** The chosen look is shown large (236 px) with the level ring as on the page, above the map token and the Group row.
   - **Right: the tabs.**
     - Automatic: the engraved drawing.
     - Library: all 125 community tokens, with the picker's chips (race, Male/Female, Mounts/Mobs) and search, all working. The grid now has 7 columns.
     - My images: the shelf of 8 with Add image, which takes a real file here and crops it to a 256 px square.
   - **Footer:** the "Show my look to other MUME Cockpit players" switch with its note, then Cancel and Use this look. Both go back to the page. After Use this look, the page and the overview show the new portrait for the rest of the session in the file.
   - **Phone:** the page in one column, after `src/looks/phone-page.tsx`: the portrait, map and Group previews in one row; then the tabs, chips, search and 4-column grid; then the switch and the two buttons full width.
   - Size: round3.html is now 2.5 MB, because the whole library (125 thumbnails) and the orcs' large pictures are inside it.

### Screens (`img/r3-*.jpg`)

`r3-start`, `r3-overview`, `r3-page` (Rasta), `r3-page-hallas`,
`r3-page-brokkr`, `r3-picker` (the look page, Library, Orcs),
`r3-picker-phone` (the overview and the look page on the phone),
`r3-phone`, `r3-phone-scroll`.

Sources: `data3.js` (`data2.js` plus the extra timeline entries),
`mock3.js`, `mock3.css` and `shell3.js`. Build with `node build/build.mjs 3`
and shoot with `node build/shoot.mjs 3`.

### How it is made (`build/`)

    WC_E2E_PORT=5487 npx vite --port 5487 --strictPort      # never 5173
    npx playwright test -c notes/research/characters-mockups/build/pw.config.ts
    node notes/research/characters-mockups/build/portraits.mjs 5487
    node notes/research/characters-mockups/build/build.mjs
    node notes/research/characters-mockups/build/shoot.mjs

`capture.spec.ts` logs in with the e2e account fake and captures the start
page (menu, History's big box, Account) and every stylesheet into `skel/`;
`portraits.mjs` bakes the engraved drawings of `src/panes/portraits` as
WebP. `build.mjs` puts them together with `data.js`, `mock.js`, `mock.css`
and the shell. The frame, hood, Back, kit buttons, pills, section rules and
the picker are the built classes; the cards, slips and page contents are
`mka-*` / `mkb-*`.

## The built pages (stage 84 parts C and D, 2026-11-29)

`img/built-overview.png`, `img/built-page.png` (1440 × 900) and
`img/built-phone-overview.png`, `img/built-phone-page.png`,
`img/built-phone-page-scroll.png` (390 × 844): the client's pages with the
ten characters of round 3 seeded (`tests/fixtures/characters-seed.ts`),
taken by `tests/e2e/characters-pages.spec.ts` with `WC_CHAR_SHOTS=<dir>`.
What differs from round 3: the account's name is the test account's; the
level ring's gold arc is the real xp through the level (Rasta's is short);
RUNS is off and shows 0 where the seeded characters have no runs; the sky
is the tests' evening.
