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
