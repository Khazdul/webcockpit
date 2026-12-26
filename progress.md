**Released 0.29.0 (2026-11-30): stage 87, a new Default layout** (the right dock Character, Group, Map, Spells, Comm, each the full width; Spells and Statistics off, Character on; Statistics floats 46 × 20 at the game's top right; a map dragged out of the dock is framed and glass; new players start with it, others when they choose Default; ADR 0183; `v0.29.0` = `a0155180`, deploy green, `test:prod` 36 passed). **Released 0.28.1 (2026-11-30): stage 86, spells as stones** (the Spells pane's Spells, Stored and Charmies as Character stones under Stones → Spells: Auto while the Spells pane is closed, Always, Off; blinds and others' sanctuary stay in Spells; a charmie's × on its stone; short tooltips; Stored in gold; an icon per spell, stored spell and known charmie, the owner's picks from rounds 3 and 4, in the Spells pane too; ADR 0182). **Released 0.27.0 (2026-11-30): stage 85, the dock looks** (Iron engraved with the lantern's band, Braid in leather with paper labels, Light with the title in the line; one small hover mark per theme; ADR 0181). **Released 0.26.2 (2026-11-29): a look chosen on the start page reaches the game at once; the stats headings without codes.** **Released 0.26.0 (2026-11-29): stage 84, Characters** (a Characters row on the start menu while logged in: your characters as slips, highest level first; a page per character with Base %B, Rerolled %b, Trained, Age and Current %G, age, belongings, whereabouts and rent, a timeline, notes that sync, Runs and Remove; "Look for <Name>" as a full page; the sync kind `character`, encrypted, no flag; the login poll asks %B, %b and %P; ADR 0180). **Released 0.25.0 (2026-11-29): stages 81–83, the docks** (a dock is one unit with one edge toward the game, in three themes Iron, Braid and Light with their settings in Settings → Docks and on a docked heading's Dock button; docks hold columns and splits: drop on the side of a pane that faces the game to split it, on the dock's edges for a whole column, a floating pane docks anywhere over a dock and Shift keeps it floating; the dock's edge resizes its columns in proportion; Default and three own layouts in the Panes popup; tokens in Comm; an own image shown to others, with a lasting block in /admin; settings version 12, migrations 0010 and 0011; ADRs 0174–0179). **Released 0.24.0 (2026-11-28): stage 80, looks** (choose your character's picture: the engraved drawing, 125 library tokens or, with an account, an own image; round tokens with an HP arc for you and your group on the map and in Group, whose rows grow with the pane; the map's own NPC visibility; Beornings in bear form drawn as a bear; the picker as a page on phone and tablet; migration 0009; ADRs 0169–0173). The flag `looks` (shared looks between players) is off in production until the owner turns it on from /admin. **Released 0.23.2 (2026-11-26): the balloons fly on the compositor** (smoother flight, most of all in Firefox at high resolution and on battery; stage 79, ADR 0168; with it the Settings list that stays open while the game's text scrolls). **Released 0.23.1 (2026-11-25): the UI pane leaves the Panes menu** (the menu bar's and the players' Panes popups no longer list it; the pane stays, ADR 0167; `v0.23.1` = `942d4a01`, deploy green, `test:prod` 36 passed). **Release 0.23.0 published (2026-11-25, `v0.23.0` = `e1749ee8`, deployed, `test:prod` 36 passed).** Since the first prep (`a2af5579`): the glow round every pane's frame halved, Lykta and Paper (ADR 0123 "A smaller glow"); Piglet's run (sunlight's lines, panic's and unable to sneak's end lines, addendum 45); Melker's runs (the Black Númenórean's race pair, depression's start and end lines confirmed, addendum 46); Dubb's run (the Beorning's race pair; the race line stays "Beorning man", addendum 47). It holds stage 77, the Character pane as a card (an iron portrait per subrace and sex, the level ring, status cells in heat, D&D shields with OB/DB/PB/ABS, buffs, debuffs, herblores and your GMCP flags as stones with their own icons, parchment vitals, folder tabs Status/Stats/Lore, the compact card; Stats and Lore from a hidden `info` poll, also in a fight, switch in the gear; the shields in the run log as `WebCockpit.Shields`; Timers is Spells; Group's troll and NPC rows without mana; a phone reports at least 40 rows to MUME; ADR 0166 with addenda 1–47), the Balloons help text of stage 76, and About, /privacy (a shared log carries the four bonuses) and the README brought up to date. Stage 77 closed on the owner's verdict (closing test 1–7 ok, 8 verified). Next: the owner's word, then tag `v0.23.0`, push `main` and the tag, `test:prod`. **Stage 77 planned (2026-11-22): the Character pane as a card** (nine mockup rounds, round 9 approved as the source; Status from GMCP only, Stats and Lore from a hidden `info` poll; `docs/stages/77-character-pane.md`). Part A measured with Rasta: the six `carrying` words, `info` takes no queue slot, the raw answer; the other races parked. Part A done, the open points decided (ADR 0166). Part B (the model) done, on main. Part C (the hidden poll, `%y`, one poll at login) done on main, tested live, the line editor bug it found fixed and tested. Part D (the card) done on main, seen live by the owner. On a phone Character is the strip's first page and on by default. Part E (portraits, one per subrace) done, on main. **The portrait pass (2026-11-23): 55 engraved drawings, man and woman for every id, approved by the owner and merged into main** (`notes/research/portraits/mockup.html`; the Tarkhnarb redrawn as an orc). **E2 done on main (2026-11-23): the card shows the player's own sex** (no `%` code exists; on the owner's word one hidden plain `info` per character at the login poll, then remembered per name on the device; a typed `info` counts too; ADR 0166 addendum 13). Verified live by the owner on the desktop and the phone (both orientations): a phone or tablet now reports at least 40 rows to MUME so its pager stays away (ADR 0136 addendum), the probe needs 30 rows and is never repeated after a failure, and the two `Ok.` at login are hidden. **The direction pass held (2026-11-23…24):** the fight card stays in Group (round 10 reversed); Character takes buffs, debuffs, herblores and your GMCP flags as stones, a square iron portrait, a status row of cells, D&D shields and parchment vitals (round 12 decisions, ADR 0166 addenda 14–17); the info poll round 2 (read typed `stat`/`info`, `change` triggers, interval and event settings) decided. F0, F1, F2, G and H done (2026-11-25; one live check parked: a troll in Group). Next: close stage 77 (the owner's verdict, then a release on his word). Not released or pushed. **Released 0.22.0 (2026-11-21): stage 75, balloon passengers; `test:prod` 36/36 on mumecockpit.com** (eight passengers by the race you play on one shared rig, the approved round 5 look; a lazy chunk each; the sign faces bundled, IM Fell renamed WCB Engraved; 3 s readable, the burner leads the motion; `#weather balloon as <id>` and `#weather balloon race`; the fixed layers keep Firefox's software compositor at 60 fps; desktop only, off by default; ADR 0159 round 3). **Released 0.21.2 (2026-11-20): the demo video linked from About and the README; `test:prod` 36/36 on mumecockpit.com** (About's intro links youtu.be/6fVwlGGckUg; the README gains the demo and play links under the hero and an At a glance list). **Released 0.21.1 (2026-11-19): About and /privacy brought up to date; `test:prod` 36/36 on mumecockpit.com** (About in a new order with What the site knows before Licence, accounts, share links and the Community described; /privacy names saved runs in the account, what a deletion leaves, the share link's preview picture and the Discord posts of Hall of Fame logs; the weather fog fix). **Released 0.21.0 (2026-11-19): stage 74, smooth transitions; `test:prod` 36/36 on mumecockpit.com** (a log opened from the Community or Published runs is a frame on the start surface, no page load, ADR 0163; the morph's proxy on the compositor on phones and tablets, ADR 0164; the menu morphs to Profile and the account pages, and every morph runs on one quick clock, 140 + 380 + 220 ms, ADR 0165). **Released 0.20.1 (2026-11-18): Chrome on an iPad plays a shared run's fullscreen as the fill** (its frame fullscreen broke on a turn; Safari was always fine; the fullscreen-turn hardening of round 3; ADR 0160 addendum 3c). **Released 0.20.0 (2026-11-18): stage 73, the shared replay round 2** (a poster of frosted glass with the log's title and description; the desktop lens without keys, dragged to move, four zoom dots, Map/Group/Timers in the Panes popup; the map kept inside the lens in Firefox; on a phone/tablet a floating box that hides, no fight card or header, a larger lens, the Small font and a lower player upright; Back straight to the Community; Desert for shared runs; ADR 0162 and addenda to 0154, 0155, 0160). **Released 0.19.0 (2026-11-18): stage 72, Hall of Fame logs in MUME's Discord #log-status** (the cron posts each newly listed log as "MUME Cockpit" with our logo and deletes the post when the log leaves; flag `discord`, secret `DISCORD_WEBHOOK_URL`; ADR 0161). **Released 0.18.0 (2026-11-18): stage 71, the shared replay with the lens** (a shared run plays with the map lens always on: on a phone or tablet the game's phone layout with panes and fullscreen keys on the lens; on a computer a desktop lens with Group, Timers, fullscreen and move keys, pan, wheel zoom, follow, rim resize; Group and Timers float at the bottom right, off at the start; ADR 0160). **Released 0.17.2 (2026-11-17): the Hall of Fame shows a log only with at least five votes** (ADR 0155 addendum). **Released 0.17.1 (2026-11-17): Share on the watch page** (the run's link to the clipboard, or the share sheet on a touch device; S). **Released 0.17.0 (2026-11-17): stage 69, balloon notices** (kills, level up, death, achievement; a slow hot-air-balloon flight, readable low on the screen, varied departure and shrinking; always behind panes; desktop only; off by default; ADR 0159 with addendum). Next on balloons: the owner's images (WebP contract in `public/balloons/README.md`), then flight tuning. **Stage 69 on staging (2026-11-17): balloon notices** (a goblin in a balloon shows each kill, XP and the rating face; fast arrival, ~5–6 s readable, a slow varied drift in the sky lane up to a minute; switch under Weather effects, off by default; replaceable SVG/WebP skins; ADR 0159). Not released. Next: the owner's test (`docs/stages/69-balloons.md`). **Released 0.16.1 (2026-11-17): runes stay, the iPad placeholder, the `mume` flag; `test:prod` 36/36.** **Released 0.16.0 (2026-11-17): stage 68, the owner's four points (sun dawn+1 to dusk, Comm scroll and private chats, tablet landscape keyboard, link previews); `test:prod` 36/36.** **Stage 58 done (2026-11-16): part D, GitHub Pages retired (repository, and the owner's GitHub clicks, checked); staging `test:prod` 36/36; no release.** **Released 0.15.0 (2026-11-16): stage 66, the admin panel** (ADR 0157); migration 0007 in production; `test:prod` 36/36 on mumecockpit.com. `gallery`/`runes` still off in production (the owner's step, /admin → Flags and limits). **Stage 66 on staging (2026-11-16): the admin panel** (side bar, accounts with limits and clean-up, default limits, graphs of use, storage and sharing, the sealed audit log; ADR 0157). Reviewed and fixed, checks green; production untouched, no release. Next: the owner's test (`docs/stages/66-admin-panel.md`, "Waiting for the owner"). **Released 0.14.0 (2026-11-16): stage 65, the community, after three feedback rounds; `test:prod` 36/36 on mumecockpit.com; `gallery`/`runes` still off in production until the owner opens them from /admin.** **Stage 65 feedback round 2 on staging (2026-11-16): eleven points (log not run, the watch page's right column on wide windows, Map alone and Fullscreen on a phone, ten warlords, writer colours, Back inside the frame on phone and tablet, no "N online" on the start page); release 0.14.0 still untagged, `gallery`/`runes` off in production.** **Stage 65 night pass (2026-11-16): the owner's 13 points built, reviewed and on staging; release 0.14.0 prepared but not tagged (the session was not allowed to); `gallery`/`runes` off in production.** Next: the owner tags 0.14.0 (`docs/stages/65-community.md`, "Waiting for the owner") and turns the community on from /admin when he wants it. **Stage 65 on staging (2026-11-16): the community** (Hall of Fame from the export editor, the Community page with Random Runes and MUME's warlords, stars and comments on the watch page in the start frame, the counter and the reactions mark, Published runs as a view, comments and notes in the admin queue; ADR 0155). Reviewed and fixed, checks green; `gallery` and `runes` on in staging, off in production, no release. Next: the owner's test (`docs/stages/65-community.md`, "Waiting for the owner"), then part F only on his word. **Released 0.13.0 (2026-11-15): stage 64, share links open in production** (Link in the export editor, the watch page with the sandboxed frame and fullscreen, Published runs, Report with a mail to the owner, the admin's report queue; ADR 0154). `test:prod` 36/36 on mumecockpit.com. Next: stage 65, the community, in a session of its own. **Stage 64 on staging (2026-11-15): share links** (Link in the export editor, the share dialog with the rules, the watch page `/r/<id>` with the sandboxed frame, Published runs, Report, the admin's report queue; ADR 0154). Reviewed (security and `/code-review` high), fixed, checks green; `share` on in staging, off in production, no release. Next: the owner's test (`docs/stages/64-share-links.md`, "Waiting for the owner"), then part F only on his word. **Released 0.12.0 (2026-11-15): accounts open in production.** Stage 63 (runs in the cloud: R2, encrypted, 50 MB per account, the "Cloud storage full" dialog, History's tags, fetch on open, export docs) together with stages 60–62 (accounts, the two spaces, sync of profiles, scripts, settings, script data, Comm and timers); the flags `accounts`, `sync` and `runs` on in production on the owner's word after his test on staging; `test:prod` 30/30 on mumecockpit.com. Next: stage 64, share links, in a session of its own. **Stage 62 done on staging (2026-11-15): settings per device type, script data, Comm history (7 days) and timers sync; the Log out dialog in full. The owner's test passed; his picks 1a, 2a (pulled settings apply quietly) and 3b (no "Follows the account" line) are built; `/privacy`'s account section approved. Not released, production untouched. Next: stage 63, runs in the cloud, then accounts open in production, in a session of its own (`docs/stages/63-…` written from spec §5 row 63).** **Released 0.11.0 (2026-11-14): stage 67, the new start menu (three zones; the owner row behind `accounts`, off in production) and History with the tabs Sessions, Spotlights and Diary; the CSP enforced in production; `test:prod` 30/30 on mumecockpit.com. Next: stage 61 (sync of profiles and scripts on the two-space model). `stats` on in production (the owner, from /admin, after the release).** **Next: stage 67, the start menu and History with tabs, mockups first (`docs/stages/67-start-menu.md`). Decided with the owner 2026-11-14 (`notes/start-menu-decisions.md`, ADR 0146 and 0148 addenda, ADR 0149): two spaces on a device (logged out the device's things, logged in the account's, never a mixture), the move only at Create account, log out removes the account's copy; the order 67, 61, 62, 63, then accounts open in production, then 64–66. Stage 60 stays on staging, the flag `accounts` off in production until stage 63 is done.** **Stage 60 (accounts) in progress (2026-11-14): the Worker's account endpoints and `src/cloud/crypto` are built, reviewed and on staging, unreleased; the owner chose the mockup and did part C; next part B, the pages (`docs/stages/60-accounts.md`).** **Released 0.10.0 (2026-11-14): stage 59, usage statistics (ADR 0147, 0148): the heartbeat, "N online", About's "What the site knows", `/privacy`, `/admin` behind Cloudflare Access. The owner turned `stats` on in production the same day; `test:prod` 14/14.** **Stage 58: mumecockpit.com is served by the Cloudflare Worker since 2026-11-14 (`http` and `www` redirect). **Released 0.9.3 (2026-11-14), the first release through `deploy.yml`: live at once, `test:prod` 12/12, the files of 0.9.2 carried.** The owner saw the update notice, his History and a login (Profile, Scripts, the export and the phone too: all fine). Next: stage 59, usage statistics (`docs/stages/59-usage-statistics.md`: planned, nothing built); part D two releases later. Staging: <https://webcockpit-staging.olevong.workers.dev> (spec §7, ADR 0144–0148).** **Released 0.9.1 (2026-11-13): stage 57, the profile editor, the script editor and both manuals come back where they were left, until the page is reloaded (ADR 0143); approved by the owner.** **Released 0.9.0 (2026-11-13): stages 55 and 56 as one version, after the owner's closing test on phone and iPad (no comments); Pages deploy green, `test:prod` 10/10 against mumecockpit.com on the second run.** Stage 55 (ADR 0142): the old phone layout is scrapped; the run log player and Spotlights on a phone or tablet use the game's phone layout; "Desktop site" gives the desktop cockpit; a lower hot key box. Stage 56: notices in the phone menu, disabled text at 4.5:1, a phone's line marked for our keyboard from the start, the menu pages fitted to a tablet. (`TMPDIR` for e2e is no longer needed: `/tmp` is cleared and Vitest cleans up after itself.) **Released 0.8.3** (automatic login: the stored login runs out after three hours without a connection; the question after every login by hand, no answer remembered; a `rent` on the live game ends as a lost link and keeps the session armed, the owner's choice; ADR 0141 addenda). Released 0.8.2 (automatic login sends the name a second after the name prompt, so MUME does not show the prompt twice; to be seen by the owner) and 0.8.1 (a second name prompt is no longer taken as a refusal; ADR 0141 addendum). **Stage 54 released as 0.8.0 on the owner's word, before his test** (`docs/stages/54-tablet.md`, ADR 0140 and 0141): a tablet gets the phone's layout and a wider keyboard of ours by default; automatic login for the session on phone and tablet, reviewed and fixed, never run against live MUME before the release. **Next session:** the owner's verdict from the live site (test guides 54a and 54c in the stage file; step 4, `quit` while armed, decides whether a patch is needed at once). Stage 53 released as 0.7.0 (`docs/stages/53-own-keyboard.md`, ADR 0138 and 0139): our own on-screen keyboard is the only one on a phone (game layout, menu pages, code editors); the profile prompts are look dialogs; pane names on plates on the drag frames; the fight card under the top panes with a switch; the map lens is moved and resized by touch, four zoom levels; gold (Amber) is the default command-text colour everywhere, a stored Steel switched once (settings version 6); Pages deploy green, `test:prod` 10/10 against mumecockpit.com. **Next session:** the iPhone test of 0.7.0 first (nobody has seen our keyboard on iOS), then the iPad / tablet stage: a version like the phone's, fitted to a larger screen. After that stage 52 pass C (scrap the old phone layout with its kept device-keyboard code), D, E. Released 0.6.1 (the fullscreen keyboard rectangle taken out). Before: an investigation with the owner first (possible, cost, questions), no building before he decides; after it the separate pass that scraps the old phone layout (stage 52 file, C) and D, E. Released 0.6.0 (stage 52: the phone's layout round 2, ADR 0137: landscape column, dynamic lens, live resize, 1–6 see-through K keys, Timers and Group settings, keyboard fixes; merged and released on the owner's word before his test on the phone, test guide in `docs/stages/52-phone-round-2.md`; Pages deploy green, `test:prod` 10/10 against mumecockpit.com). Stage 51 done: the owner's quick test of 0.5.0 on the phone found nothing broken (2026-11-11). Released 0.5.0 (stage 51: the phone's layout in the game, ADR 0136: fight card, map lens, pane strip, Comm with unread count, compass, hot keys, menu sheet and phone settings, weather over the whole width; merged and released on the owner's word before a test on a real phone; Pages deploy green on the second run, the first failed on the runner's DNS; `test:prod` 10/10 against mumecockpit.com). Released 0.4.2 (Comm chats: bubbles only for talk to you, a whisper or an ask to you read from MUME's bare text, ADR 0134 addendum; Comm and UI lists reach the bottom in WebKit, ADR 0052 addendum; Pages deploy green, `test:prod` 10/10 against mumecockpit.com). Released 0.4.1 (Comm: Public shows NPCs only when turned on, a `PUBLIC SHOWS NPCs` switch in the Comm gear, ADR 0134 addendum; Pages deploy green, `test:prod` 10/10 against mumecockpit.com). Released 0.4.0 (stages 49 and 50: Comm as conversations with Public, Group, chats per person, search and a fold-away column; Statistics as a live kill feed with a session-relative rating, tiles with TNL and a Last kill card, ADR 0134; Firefox veils under large floats when it composites in software and `#perf` as a live overlay, ADR 0135; owner tests after the release). Released 0.3.3 (About cut down for newcomers: Getting started after MUME, about starting MUME with four beginner links; shorter What is inside; Credits → fonts/README.md; ADR 0132 addendum; Pages deploy green, `test:prod` 10/10 against mumecockpit.com). Released 0.3.2 (start menu panel 360 px in the production build too; Pages deploy green, `test:prod` 10/10 against mumecockpit.com). Released 0.3.1 (start menu rows centred as one left-aligned group; Pages deploy green, `test:prod` 10/10 on the live site). Released 0.3.0 (stages 41–47: the new start page and every start-menu page in the new look, ADR 0126–0132: layout B "Rummet växer" with the morph, the look kit, the Lykta window frame; Profile editor B with Lite/Editor/Help, Import page and receipt, Export B; Scripts page C, script editor, manual; History A with Stats/Rate/Delete and the run log player in the big box; Spotlights wall and viewer; Credits book, About leaf; approved by the owner 2026-11-08 after two feedback rounds; Pages deploy green, `test:prod` 10/10 on the live site). Released 0.2.6 (stage 40: the lantern pane look "Lykta", ADR 0123: iron band, centred Cinzel hood, lamp-lit window, frosted Group/Timers cards; Paper in pewter and brass with pale tint washes; approved by the owner 2026-11-06; Pages deploy green, `test:prod` 10/10 on the live site). Released 0.2.5 (stage 39: Group and Timers panes in a modern look, ADR 0122: fight card, status and position icons, contextual tooltips, Herblores and Sanctuary timer groups, bars or circles, flow or grid, free colours with Auto per background; approved by the owner 2026-11-05 after a code review and a performance round; also stage 38, the Scripts page, ADR 0121; Pages deploy succeeded, `test:prod` 10/10 against the live site). Released 0.2.4 (stage 37: `n` on the profile editor's kind row, no Ctrl+F / Ctrl+H in LITE, ADR 0119, approved by the owner 2026-11-04; tag pushed, Pages deploy was still queued at session end, `test:prod` against the live site not yet run). Released 0.2.3 (stage 36: tileset picker with previews in Settings → Mapper, ADR 0118, approved by the owner 2026-11-04; MMapper's set is called MMapper, not Default). Released 0.2.2 (stage 35: split scrollback on the computer, ADR 0117, approved by the owner 2026-11-03). Released 0.2.1 (stage 34: menu surfaces follow the background, ADR 0116, approved by the owner 2026-11-01; fullscreen in the run log and Spotlights boxes; player boxes fit in Firefox and at 320 px). Still open: owner test of stage 33 on the live site (test guide in its stage file), more start-page menu reviews. Released 0.2.0 (stage 33: Export Editor redesign, ADR 0115; full-width Scripts and About; new-player map clear and taller, ADR 0092 addendum). Later: a phone (and tablet) stage with improvements, above all for the phone (owner, 2026-11-01); the phone review for it is parked as a side quest in `notes/research/phone-review.md`. Stage 30 done on desktop (30e and fullscreen OK). Stage 32 approved 2026-11-01. Released 0.1.78 (stage 32: start menu without Options, Scripts under Profile; run log, Spotlights and HTML replay players in the ghost look, ADR 0114; shooting stars at 60 fps). Unreleased on main: shooting stars at 60 fps. The owner's deferred device tests (30e guide; 30f items 5, 9 and 10: Chrome fullscreen, tablet, phone; other open owner tests). Released 0.1.77 (stages 30 and 31: menu bar, windows, Statistics pane, Spotlights settings, ESC menu gone on desktop and tablet, ring clock, sunlight rule, smoother snow and birds). Stage 30f approved on desktop 2026-11-01. Stage 30e (Spotlights settings) built and merged, owner test deferred to later. The bundled pane bar script is removed (ADR 0111), unreleased. Stage 30d (Statistics pane) approved 2026-11-01, unreleased. Stage 30c (Settings popup, pane gears, popup focus and Tab) approved 2026-10-31, unreleased. Stage 30b (windows, Lite halves, Esc in fullscreen, profile applies in place, draggable scrollbars) approved 2026-10-31, unreleased. Stage 30a (menu bar, popups, Disconnected notice, dock structure ADR 0101/0102) approved 2026-10-31, unreleased. Released 0.1.76 (phone tab keys Ctrl/Alt+1…9, ADR 0098; the touch fullscreen button, ADR 0097). Released 0.1.75 (stage 29 round 4: framed panes resize from the whole border cell, floating and docked). Released 0.1.74 (stage 29 rounds 2 and 3: weather inside clear panes, icons-only borderless hover, no name tag, lit clear rims). Released 0.1.73 (stage 29 round 1: clear float hides game text, borderless title bar on hover, borderless glass). Released 0.1.72 (stage 29 pane buttons: colour, border and background on hover, ADR 0095). Released 0.1.71 (the stun effect knows your group id from login, stage 28 item 116). Released 0.1.70 (bashed shows the stun effect, stage 28 item 116). Released 0.1.69 (sleeping keeps the sky, stage 28 item 115). Released 0.1.68 (moonset fix, stage 28 item 114). Released 0.1.67 (About and README refresh, new screenshots; weather effects no longer a trial). Released 0.1.66 (stage 28 items 109–113: performance review, sunrise and sunset at 30 fps in Firefox, spikes, bugs, cleanup). Released 0.1.65 (stage 28 items 90–108: storm window, snow, overcast day sky, fast clouds, left band for all weather, the moon into the band, sun turns over the sky only, dusk light, new demo). Released 0.1.64 (stage 28 items 59–89: sunrise and sunset by the clock, ADR 0093). Released 0.1.63 (stage 28 weather effects, new-player defaults). Stage 28 merged to main: items 1–58 done, new-player defaults approved (ADR 0092). Handoff and known small defects in its stage file. Released 0.1.62 (JMC import fixes). Released 0.1.61 (replay map from kept content only). Released 0.1.60 (replay map margin 16, default tiles). Released 0.1.59 (replay export folds excluded state). Released 0.1.58 (stage 27 pane API, approved). Stage 26 (community tilesets) owner testing. Released 0.1.55 (stage 26 community tilesets, stage 25 pane name tag). Released 0.1.54 (Samsung Internet phone detection, ADR 0086; verified by the owner). Released 0.1.53 (stages 24 and 25). Stage 25 (polish round) owner testing. Stage 24 (loading indicators) done. Stage 23 (remote editing) parked by the owner: research and plan kept for later. Stage 22 (map tilesets) done. Released 0.1.52 (manual and GMCP docs). Stage 21 (room notes and map search; owner testing). Released 0.1.50 (stage 21, new-user defaults ADR 0078, hover default Full ADR 0080), owner testing. Phone new-user defaults (ADR 0081) shipped in 0.1.51. Stage 20 (Mudlet import; released 0.1.48, owner testing). Earlier: Stage 19 (phone access) done, 0.1.47 verified on the owner's phone. Stage 18 (almanac; released 0.1.44, owner testing). Stage 17 (foreign import) and 16 (readability) released in 0.1.42/0.1.43, owner testing. Stages 14 and 15 done. Stage 8 stays open: owner test of part D (fonts), then the v1 verdict.


## From the app, not in the web yet

What the desktop app has (0.2.0, 2026-12-26) and the owner wants in the web client too. The plan is stage 109
(`docs/stages/109-from-the-desktop-app.md`). A session takes a line away when it is built.

- The new search, with the way there.
- Own notes and pins on rooms, synced by both.

Stays in the app alone (the owner, 2026-12-26): the maps in 3D, the new sky, notices from the desktop.

## Stages

| # | Stage | Status | Stage file |
|---|---|---|---|
| 1 | Connect and play | Done | `docs/stages/01-connect-and-play.md` |
| 2 | Look and layout | Done | `docs/stages/02-look-and-layout.md` |
| 3 | Script engine and profile editor | Done | `docs/stages/03-script-engine-and-editor.md` |
| 4 | GMCP panes | Done | `docs/stages/04-gmcp-panes.md` |
| 5 | Timers and trackers | Done | `docs/stages/05-timers-and-trackers.md` |
| 6 | Runs | Done | `docs/stages/06-runs.md` |
| 7 | Sharing | Done | `docs/stages/07-sharing.md` |
| 8 | Hardening → v1 | Done (released long ago; carried items under Loose ends) | `docs/stages/08-hardening.md` |
| 9 | Map | Done | `docs/stages/09-map.md` |
| 10 | Scripts | Done | `docs/stages/10-scripts.md` |
| 11 | Script panes | Done | `docs/stages/11-script-panes.md` |
| 12 | Key manager | Done | `docs/stages/12-key-manager.md` |
| 13 | Dock lanes | Done | `docs/stages/13-dock-lanes.md` |
| 14 | Pane bar | Done | `docs/stages/14-panebar.md` |
| 15 | Spanning panes | Done | `docs/stages/15-spanning-panes.md` |
| 16 | Readability script | Done | `docs/stages/16-readability.md` |
| 17 | Foreign import | Done | `docs/stages/17-foreign-import.md` |
| 18 | Almanac | Done | `docs/stages/18-almanac.md` |
| 19 | Phone access | Done | `docs/stages/19-phone.md` |
| 20 | Mudlet import | Done | `docs/stages/20-mudlet-import.md` |
| 21 | Room notes and map search | Done | `docs/stages/21-map-search.md` |
| 22 | Map tilesets | Done | `docs/stages/22-tilesets.md` |
| 23 | Remote editing | Done (2026-12-12), tested live by the owner (mail, board posts, disconnect); merged, not released. ADR 0208 (addenda 1–3) | `docs/stages/23-remote-editing.md` |
| 24 | Loading indicators | Done | `docs/stages/24-loading.md` |
| 25 | Polish round | Done | `docs/stages/25-polish.md` |
| 26 | Community tilesets | Done | `docs/stages/26-community-tilesets.md` |
| 27 | Pane API | Done | `docs/stages/27-pane-api.md` |
| 28 | Weather effects | Done (approved 2026-10-21) | `docs/stages/28-weather-trial.md` |
| 29 | Pane buttons | Done (the menu strip became stage 30) | `docs/stages/29-pane-buttons.md` |
| 30 | Fixed menu | Done | `docs/stages/30-fixed-menu.md` |
| 31 | Menu bar clock and weather smoothness | Done | `docs/stages/31-clock-and-snow.md` |
| 32 | Players and the start menu | Done | `docs/stages/32-players.md` |
| 33 | Full-width Scripts and a new Export Editor | Done (owner: "look good", 2026-11-01) | `docs/stages/33-export-editor.md` |
| 34 | Menu surfaces | Done | `docs/stages/34-menu-surfaces.md` |
| 35 | Split scrollback | Done | `docs/stages/35-split-scrollback.md` |
| 36 | Tileset picker | Done | `docs/stages/36-tileset-picker.md` |
| 37 | Profile editor LITE keys | Done | `docs/stages/37-profile-lite-keys.md` |
| 38 | Scripts page | Done | `docs/stages/38-scripts-page.md` |
| 39 | Group and Timers panes | Done | `docs/stages/39-group-timers.md` |
| 40 | Lantern pane look | Done | `docs/stages/40-lantern-panes.md` |
| 41 | New start page | Done | `docs/stages/41-start-page.md` |
| 42 | Look pages base (big box, kit, windows, player core) | Done | `docs/stages/42-look-pages-base.md` |
| 43 | Profile editor, Import, Export | Done | `docs/stages/43-profile-pages.md` |
| 44 | Scripts page, editor, manual | Done | `docs/stages/44-script-pages.md` |
| 45 | History and run log player | Done | `docs/stages/45-history-player.md` |
| 46 | Spotlights gallery | Done | `docs/stages/46-spotlights.md` |
| 47 | Credits and About | Done | `docs/stages/47-credits-about.md` |
| 48 | Presentation film | Done | `docs/stages/48-presentation-film.md` |
| 49 | Comm and Statistics panes | Done, released 0.4.0 | `docs/stages/49-comm-stats-panes.md` |
| 50 | Firefox frame latency | Done, merged (one optional owner pick under Loose ends) | `docs/stages/50-firefox-frame-latency.md` |
| 51 | The phone's layout in the game | Done | `docs/stages/51-phone-layout.md` |
| 52 | The phone's layout, round 2 | Done, released 0.6.0 (C in 55, D in 56, E under Loose ends) | `docs/stages/52-phone-round-2.md` |
| 53 | An on-screen keyboard of our own | Done, released 0.7.0 | `docs/stages/53-own-keyboard.md` |
| 54 | The tablet's layout | Done, released 0.8.3 | `docs/stages/54-tablet.md` |
| 55 | Scrap the old phone layout | Done, released 0.9.0 | `docs/stages/55-scrap-old-phone-layout.md` |
| 56 | Phone and tablet: loose ends | Done, released 0.9.0 | `docs/stages/56-phone-tablet-loose-ends.md` |
| 57 | The profile editor and the manuals remember the place | Done, released 0.9.1 | `docs/stages/57-profile-remembers-place.md` |
| 58 | Move to Cloudflare | Done 2026-11-16 (part D: GitHub Pages retired, the owner's GitHub clicks done and checked) | `docs/stages/58-cloudflare-move.md` |
| 59 | Usage statistics | Done, released 0.10.0, `stats` on in production |  `docs/stages/59-usage-statistics.md` |
| 60 | Accounts | Done, released 0.12.0 (accounts open in production) | `docs/stages/60-accounts.md` |
| 61 | Sync of profiles and scripts, on the two spaces | Done, released 0.12.0 | `docs/stages/61-sync-profiles-scripts.md` |
| 62 | Sync of settings, script data, Comm history and timers | Done, released 0.12.0 | `docs/stages/62-sync-settings-comm.md` |
| 63 | Runs in the cloud; then accounts open | Done, released 0.12.0 (accounts, sync, runs on in production) | `docs/stages/63-runs-in-the-cloud.md` |
| 64 | Share links | Done, released 0.13.0 (`share` on in production) | `docs/stages/64-share-links.md` |
| 65 | The community | Released 0.14.0 (2026-11-16); `gallery`, `runes` opened in production by the owner from `/admin` (2026-11-30) | `docs/stages/65-community.md` |
| 66 | The admin panel | Done, released 0.15.0 | `docs/stages/66-admin-panel.md` |
| 68 | The owner's four points (sun, Comm, tablet keyboard, link previews) | Done; released 0.16.0, the owner's feedback in 0.16.1 (2026-11-17) | `docs/stages/68-owner-fixes.md` |
| 70 | Presentation film 2 | Done (round 3 approved 2026-11-19; 4K master for YouTube) | `docs/stages/70-presentation-film-2.md` |
| 69 | Balloon notices | Done, released 0.17.0 (desktop only, off by default; the owner's images and flight tuning later) | `docs/stages/69-balloons.md` |
| 67 | The start menu and History with tabs | Done, released 0.11.0 (with the enforced CSP) | `docs/stages/67-start-menu.md` |
| 71 | The shared replay with the lens | Done, released 0.18.0 | `docs/stages/71-shared-replay-lens.md` |
| 72 | Hall of Fame logs in Discord #log-status | Done, released 0.19.0 | `docs/stages/72-discord-log-status.md` |
| 73 | The shared replay, round 2 | Done, released 0.20.1 | `docs/stages/73-shared-replay-round-2.md` |
| 74 | Smooth transitions | Done, released 0.21.0 | `docs/stages/74-smooth-transitions.md` |
| 75 | Balloon passengers | Done, released 0.22.0 (desktop only, off by default) | `docs/stages/75-balloon-passengers.md` |
| 76 | The balloon film | Built (round 4 is the film); the upload is the owner's; the help text goes out with 0.23.0 | `docs/stages/76-balloon-film.md` |
| 77 | The Character pane as a card | Done (2026-11-25, the owner's closing test passed; ADR 0166 with addenda 1–47); released 0.23.0; open checks under Loose ends | `docs/stages/77-character-pane.md` |
| 78 | The Character pane film | Built (round 3 is the film, 2026-11-26); the upload is the owner's | `docs/stages/78-character-film.md` |
| 79 | Balloon smoothness | Done, released 0.23.2 (the owner: a considerable improvement, acceptable; round 2 stays on its branch) | `docs/stages/79-balloon-smoothness.md` |
| 80 | Looks: portraits you choose, tokens on the map and in Group | Released 0.24.0 (2026-11-28) on the owner's word; step 5 (shared looks) waits for `looks` on in production; ADRs 0169–0173, 0122 addendum | `docs/stages/80-character-tokens.md` |
| 81 | Layout presets, tokens in Comm, shared own images | Released 0.25.0 (2026-11-29; its presets replaced by stage 83's Default and own layouts); the owner's two-browser test of shared own images is still to do; ADRs 0174–0177 | `docs/stages/81-presets-and-comm-tokens.md` |
| 82 | The dock as one unit | Released 0.25.0 (2026-11-29) with stage 83's follow-up: Iron, Braid, Light with Paper, the Dock popup, the weather's rims; ADR 0178 | `docs/stages/82-the-dock-as-one-unit.md` |
| 83 | Dock follow-up (the owner's feedback on stage 82) | Released 0.25.0 (2026-11-29): smooth dock resize, a grip texture on hovered headings, Iron's inside as the lantern, dock columns and splits (ADR 0179; settings version 12), docking from anywhere over a dock, the Docks tab in Settings, Default and three own layouts. The owner will come back to the docks' visual parts | `docs/stages/83-dock-follow-up.md` |
| 84 | Characters: your characters on the start page | Released 0.26.0, fixes in 0.26.2 (2026-11-29), on the owner's word; he tests it live in production (test guide in the stage file). ADR 0180 | `docs/stages/84-characters.md` |
| 85 | Dock looks: Iron 100, Braid 111, Light 120 (mockup rounds 5–6) | Released 0.27.0 (2026-11-30) on the owner's word after his look at staging. ADR 0181 | `docs/stages/85-dock-looks.md` |
| 86 | Spells as stones in the Character pane (Auto / Always / Off) | Done, released 0.28.0 and 0.28.1 (2026-11-30) on the owner's word ("Det här blir bra. Publicera."); his icon picks from rounds 3 and 4. ADR 0182 | `docs/stages/86-spells-as-stones.md` |
| 87 | A new Default layout (Character, Group, Map, Spells, Comm; Spells and Statistics off) | Done, released 0.29.0 (2026-11-30) on the owner's word; ADR 0183 with addendum 1 | `docs/stages/87-default-layout.md` |
| 88 | Sync on the game connection's end (a character write and the disconnect push at 5 s in play) | Released 0.29.1 (2026-11-30) on the owner's word; the owner verified it live (2026-11-30). ADR 0152 addendum (2026-11-30) | `docs/stages/88-sync-on-disconnect.md` |
| 89 | A quick push when the tab closes (keepalive push of dirty small items on hidden, no pull first) | Released 0.29.2 (2026-11-30); the owner verified it live. ADR 0184 | `docs/stages/89-last-push-on-close.md` |
| 90 | Clickable links in game output (MUME's `<link href>` in XML mode) | Done, released 0.31.0 (2026-12-01) on the owner's word; the owner verified it live. ADR 0187 | `docs/stages/90-clickable-links.md` |
| 91 | Presentation film 3 (the whole client at 0.31.2; Default, Characters, Community, the balloon) | Done (2026-12-03, round 11 is the film; the owner uploads the 4K file to YouTube) | `docs/stages/91-presentation-film-3.md` |
| 92 | The latency report (a plain-words page at `/latency` against tt++ in kitty, and About's Response time section) | On hold (2026-12-04): reviewed and rebuilt, **not to be published yet** by the owner's word; a working paper for the improvement work (stage 93). No release from `main` until the owner decides about the About section and the page. ADR 0189 |
| 93 | Improve the response time (the improvement paths of the latency study: panes and the text's frame, weather, the Enter path) | Done (2026-12-05): ADR 0190, 0191, 0192; owner tested map, caret and ring; nothing published or pushed |
| 94 | Text as fast as a terminal (close the gap to tt++ through MMapper: keep the machine awake, a performance mode, the Enter path, the weather, Chromium) | Done (2026-12-06): M11–M20, review r5; built ADR 0193 only. Owner: `performance` profile is the answer to the slow clock; no deferred echo, no keep-awake, no Chromium layers. `docs/stages/94-text-as-fast-as-a-terminal.md` |
| 95 | The weather without the delay (the weather's placeholder canvases cost default Firefox 10 ms a line: remove it; balloons looked at) | Done (2026-12-06): M21–M30, review r6, ADR 0194 merged. Owner: Chromium's 1 ms accepted; night and cloudy skies on the page path next. `docs/stages/95-weather-without-the-delay.md` |
| 96 | Night, clouds and the balloons (the page path for a drifting sky at a lower cost; flying balloons cost the text 16 ms) | Done (2026-12-06): M31–M37h, review r7, ADR 0195, 0196 merged. Owner: balloons choppy under `frame_rate` 0 on battery (stage 97); Chromium's night back on the placeholders. `docs/stages/96-night-clouds-and-balloons.md` |
| 97 | The last latency stage: smooth balloons under `frame_rate` 0, Chromium's night on the placeholders, a quiet page, the report and About rewritten against tt++ | Done (2026-12-08, closed by stage 99's owner decisions and feedback; owner testing from 2026-12-07): M38–M41, reviews r8, r9; ADR 0195 addendum merged; report and About rewritten (not published). Then open, the owner's (settled in stage 99; publishing waits for his review of the report): balloons on battery (read `data-wc-balloon-clock`), the two 45 W states (proposals), publishing. `docs/stages/97-smooth-balloons-and-a-quiet-page.md` |
| 98 | Loaded clients (tt++ and Mudlet with a load like MUME Cockpit's, the owner's Cockpit as a row) and the last ideas tried (the quiet page's two fixes built, the balloons' timer made even) | Done (2026-12-08, closed by stage 99's owner decisions and feedback; owner testing from 2026-12-07): M42–M47, reviews r10–r12; the quiet page under `frame_rate` 0 built (ADR 0197); report and About regenerated (not published). Then open, the owner's (settled in stage 99; publishing waits for his review of the report): the eye check of the 20 Hz steps, the new row's label, publishing, balloons on battery, stepping in every browser (proposal). `docs/stages/98-loaded-clients-and-the-last-ideas.md` |
| 99 | Text first while things move (the start page and balloons under `frame_rate` 0, stepping in every browser and below 20 ms, powwow, cleanup) | Done (2026-12-08): M48–M54, reviews r13–r19; stepping in every browser (ADR 0198) and the start sky on a timer (ADR 0199) merged; report and About regenerated (About short; powwow row; a Firefox tip), not published. Owner: balloons keep the 60 Hz timer; the steps assumed fine; About to be rewritten in stage 100. `docs/stages/99-text-first-while-things-move.md` |
| 100 | The last latency pass (the Statistics slide-ins, anything else that moves, a review of stages 93–100, About rewritten) | Done (2026-12-08): M55–M58, reviews r20–r27; the Statistics slide-ins stepped in Blink (ADR 0200) and the resting vignette at 3 Hz in Gecko (ADR 0201) merged; 66 movers inventoried; `unobserve-count` adds nothing on top of `frame_rate` 0; About rewritten, report regenerated, not published. `docs/stages/100-the-last-latency-pass.md` |
| 101 | What the owner saw (the cloud flicker in Firefox, the resting and sleeping vignette removed, the six endless animations stepped, leftovers; the owner's addition: the start page's needless painting) | Done (2026-12-09), tested by the owner: M60–M66, reviews r28–r34; the vignette removed (ADR 0202), the six endless animations stepped (ADR 0203), the wordmark sheen stepped (ADR 0204), the start sky's timer engaging under rain and snow (ADR 0199 addendum), leftovers dropped; the cloud flicker not reproduced in four rounds (nothing built); report regenerated, not published; the owner's additions of 2026-12-09: About in his calmer wording (r35), the demo's progress bar stepped (ADR 0205, M64, r36), no glass blur under a dialog's veil (ADR 0206, M65, r37). `docs/stages/101-what-the-owner-saw.md` |
| 102 | The release review (everything unreleased since v0.31.6: the code, the whole, the public claims, the measuring method; the release measured against main; the report measured again on the final product) | Done (2026-12-10), waiting for the owner: six reviews; one boot bug for Safari before 16.4 and seven smaller things fixed and merged; the weather's page path Gecko-only (M68); version 0.32.0; M69 (334 runs on the final build) and the report and About rebuilt from it alone; the owner's iPad test good; **0.32.0 released** by tag. `docs/stages/102-release-review.md` |
| 103 | MMapper's own client measured (the owner's question from a player; a bar on the latency page's charts, nothing on About) | Done (2026-12-11), **released in 0.32.1**: bench mode `mmclient`, M70 (32 runs, tt++ within 0.2 ms of M69), the bar second on both charts, the page's "MMapper hidden" corrected. `docs/stages/103-mmapper-client-measured.md` |
| 104 | The character's sex from GMCP (MUME's new Char.StatusVars `sex`; the login probe removed) | Done (2026-12-12), tested by the owner (1–4 verified on the dev server); merged, not released (more sessions first) | `docs/stages/104-sex-from-gmcp.md` |
| 105 | The admin page overhauled (nicer, clearer, every flag explained; an independent audit; five mockups) | **Done**, released 2026-12-17 as 0.34.0 (ADR 0209) | `docs/stages/105-admin-overhaul.md` |
| 106 | The desktop app on the site (its marks at the top right of the start page, install pages for Windows and Mac, a short README) | Released in 0.35.0 (2026-12-23), ADR 0214 | `docs/stages/106-get-desktop.md` |
| 107 | The desktop app's response time (About and the latency report with the app; no browser setting named any more) | Released in 0.35.1 (2026-12-24), ADR 0215 | `docs/stages/107-desktop-response-time.md` |
| 108 | The desktop app on the admin page (who uses the web and who the app: online, devices, play time, versions, accounts) | Released in 0.36.0 (2026-12-26), ADR 0216 | `docs/stages/108-desktop-in-admin.md` |
| 109 | From the desktop app to the web | Building: sessions 1 (three switches), 2 (the shared core), 3 (the room's box, the home button), 4 (names at the edge, following) and 6a (notes, the kind; nothing seen yet) on `main` (2026-12-26), not released; next 5a (search) | `docs/stages/109-from-the-desktop-app.md` |

Statuses: Planned, Next, In progress, Owner testing, Done.

## Loose ends

- **Runs stored before 0.34.1 keep the level written then** (ADR 0210
  point 8): a run of a character whose XP was ahead of its TP still says
  the higher level in History and in a download. No migration (the
  events hold no race); the owner's call if one is wanted.

- **The docks' look, for a later session** (the owner, 2026-11-29): the
  heading text, the background textures and the hover texture on the
  heading row (stage 83 J built them; he keeps them for now).
- Stage 83: Braid in Firefox loses a few frames in a four-dock resize; a
  dock's edge moves a cell at a time; the left dock and bar columns
  under a real drag are unit-tested only; no fresh review of the whole
  diff; an old tab (settings 10) can write the docks back empty;
  `looks-own.spec.ts:193` in Chromium failed 4 of 4 alone on `main`
  before the stage (it was "1 in 5" at stage 80).

- Stage 81 (released in 0.25.0; staging and production have migrations
  0010 and 0011): the owner's live two-browser test of shared own
  images is still to do. Re-run the Comm bench (`node bench/pane-cost.ts
  --only comm --looks`); part E did not measure.
- Stage 80: `phone-own-keyboard-editors.spec.ts:218` (the phone's Lua
  editor on our keys) fails now and then, alone too, also before the
  stage (2 of 5 at 726af9d7). `looks-own.spec.ts:193` in Chromium
  failed 4 of 4 alone on `main` on 2026-11-29 (it was about 1 in 5 at
  stage 80): worth a look of its own. (`test:prod` on production passed
  36 of 36 after 0.25.0.)
- **Verify when grouped with a troll** (stage 77 H9 step 5, parked by the
  owner 2026-11-25): a troll member's row in Group shows HP and moves
  only, no mana bar (`noMana`, ADR 0166 point 198; built from the run
  exports' four troll allies, never seen live). A run from History with a
  troll in the group is enough to check it: no play needed. Also NPCs
  without mana (point 229). Remind the owner at the next Group or
  Character session.
- **Stage 77, watch in play** (the owner, 2026-11-25): four affect icons
  turned on unseen (bloodlust, some pipe-weed, potion: buffs; unable to
  void: a debuff): an up or down arrow on one means MUME names it
  otherwise (ADR 0166 point 255). Sunlight and unable to sneak were seen
  by name in Piglet's and Melker's lists (addenda 45, 46). The race
  strings are all confirmed (Zaugurz, Black Númenórean, Beorning: ADR
  0166 addenda 45–47). Not
  measured live: whether the poll's `%f` lists wounds and stored spells,
  long names' wrapping, whether your own bash or kick sets `waiting`
  (point 214). A poll needs about 17 rows at 80 columns (none in a lower
  game window; no decision needed).
- **Flaky unit tests under load** (2026-11-25): `info-poll` (F1b) and
  `watch-page` fixed (`d9bf0dc7`, `8554268f`: a helper decoded the whole
  sent stream on every 10 ms tick; a dynamic import of the replay page
  inside a test). Still seen under heavy load, not fixed: `app.test.ts`
  ("reports replay in the status…"), `panes-comm-ui.test.ts` ("seeds from
  the archive…"), `map-mm2.test.ts` ("reads the bundled map").

Collected 2026-11-17 from stage files and the session log; small things
with no stage of their own. Remove a line when it is done.

- Stage 76: after a login a session's first kill balloons read
  *calibrating* (`notices.ts` reads the chain at `run_start`, before the
  run is stored; the Statistics pane is right). A passenger's first-load
  hitch in the live client is unchecked. Balloon positions round to
  0.1 px (`balloons.ts:227`), now and then a still frame at rest. The two
  presentation films: at most 25 new pictures a second (fixed in the
  recorder, needs a new recording) and WebCockpit on their cards where
  the owner wants MumeCockpit (both the owner's call).
- Stage 75: the race strings of a Zaugurz orc, a Black Númenórean and a
  Beorning were confirmed in stage 77 (ADR 0166 addenda 45–47).
  Whether Balloons should be on by default (off; the owner's call).
  `script-code-editor.spec.ts:312` in Firefox failed under load in two
  full runs (passes alone). Any full e2e run rewrites `docs/stages/img`
  (restore with `git checkout -- docs/stages/img` before committing).
- Stage 74: Scripts' syntax check (the Lua runtime's compile) is one
  100-160 ms task on a throttled phone about a second after the page's
  first opening. A bare link's Back (`/r/<id>` loaded directly) is still
  a page load. Three proposals not built (stage file): one-layer fades
  for swaps and History's tabs, Enter MUME's sweep compositor-only,
  warming the pages' text layout at idle. On a 2560 px window the flight
  may want 460-480 ms (one number, `MOTION.clock.fly`). WebKit never run
  on the pieces proxy. `?morph=pieces|layout` stays as a switch.
- Flaky on main, from before stage 74: `phone-own-keyboard-editors.spec.ts:218`
  (a completion taken with Tab; fails 3 of 4 alone, may be a real fault),
  `profile-place.spec.ts:444` in Firefox (1 of 4), `import.spec.ts:148`
  in Firefox (once under load; 2026-11-23 once alone too, then 4 of 4).
- Stage 73: Chrome on an iPad plays a shared run's fullscreen as the
  fill (Safari keeps the real one); History's run log player and the game
  in Chrome on an iPad may break the same way on a turn (untested). The
  poster's date is the recording's, the watch band's the publication's.
  `phone-watch-lens.spec.ts` rewrites `docs/stages/img/71-*.png` on every
  run (restore with `git checkout -- docs/stages/img`). The worker's
  `follow` message and `client.follow()` are unused since stage 73.
- Stage 8, carried since October, unchecked since: the map pane's
  default height, replay font subsetting, the player's paint after a long
  seek, JetBrains Mono exports without DejaVu fallback glyphs, the reel's
  load time on a large library, `look` → Room.Info.
- Stage 50 (owner's pick, optional): in Firefox without GPU compositing,
  large floats stop showing the weather inside them (instead of ~9 fps).
- Stage 52 E: `scripts-settings.spec.ts:411` (a double click flips once),
  `script-panes.spec.ts:177` (order-dependent), the phone bench's slow
  first frame after idle.
- Stage 64: fullscreen on iPhone/iPad does not hold with the keyboard up
  (the owner, 2026-11-17: left as is for now).
- Stage 66 (owner, optional): S1 an admin host of its own, S8 one Access
  application per environment.
- Stage 68: whether Discord unfurls a staging link behind `noindex`;
  emote-at-you in private chats is a heuristic.
- Bug, for later (the owner, 2026-11-22: "not now"): a run shared before
  it has ended (runs can continue) gets into a strange state: what
  followed the first share cannot be shared, the run is locked to that
  first share. Seen by the owner in use; not investigated.
  Maybe related, not verified: `cloud-space-runs.test.ts:429` once found
  an upload of a run not sealed yet (1, expected 0), then passed 10 runs
  alone and 3 full suites. The owner takes it as the same real bug. That
  test is about the account's upload, not a share: check both paths.
- Not investigated (2026-11-22, seen in stage 77's live test): "Player
  called by another user" closes with 1006, which `isLinkLoss` takes for
  a lost link. Could a phone with automatic login then take the
  character back from the device that took it over?
- Tests: `playwright.config.ts` falls back to port 5173 and reuses the
  server there, so a worktree run without `WC_E2E_PORT` tests the owner's
  server (happened once in stage 77D: 4 tests, no harm found). It should
  refuse that in a worktree.

## Session log

### 2026-11-30 (day) — Stage 86 released (0.28.0, 0.28.1)

- **Done:** released 0.28.0 on the owner's word: local `build:site`
  36 passed, staging run 46447911380, tag `v0.28.0`, production run
  46449096920, `test:prod` 36 passed on both. Then the open item: a
  charmie's minutes (`21m`) in the `+n` list instead of `on`; released as
  0.28.1 (staging run 46451238920, production run 46452450718,
  `test:prod` 36 passed on both).
- **Next:** the owner's live use. Spells, Stored and Charmies stay one
  choice (the owner: keep it as it is; he comes back if needed).
- **Tests after release:** full e2e on `main` at 0.28.1 (5 workers,
  alone): 2387 passed, 4 failed under load; 3 pass alone,
  `looks-own:193` old (Loose ends).

### 2026-11-30 (day) — Stage 86: the owner's first look, icon round 4

- **Done:** the owner's feedback: Stored in gold (its raspberry read as a
  debuff; Spells pane too), stones ordered herb, buff, debuff, sanct,
  flag, spell, stored, charm; the Spells pane draws the stones' icons;
  his round 3 picks built; round 4 (shield/armour pairs, strength,
  shroud, protection from evil) and his picks from it built. ADR 0182
  addendum 1. Unit green; Timers, Character and phone pane e2e green.
  Staging redeployed, `test:prod` there 36 passed.
- **Next:** the owner's further look on staging; a release on his word.
- **Commits:** 8b856874…, merges `stage-86-b`, `stage-86-c`.

### 2026-11-30 (night) — Stage 86: spells as stones (to staging)

- **Done:** the owner's request (spells, stored spells and charmies as
  Character stones; blinds and others' sanctuary only in Spells; the
  charmie ×; short tooltips; `character.stones.spells` Auto/Always/Off,
  Auto default). Built in parallel: A (feature, `stage-86-a`) and I (icon
  round 3: five proposals for 42 spells and 4 charmies, Claude's picks
  built). ADR 0182. Unit 6737 green; full e2e 2386 passed, 5 failed under
  load, 4 pass alone, `looks-own:193` old. Staging run 46330432287;
  `test:prod` on staging timed out on the map and the menu right after
  the deploy (cold caches, 2 a.m. network), then 35 of 36 with one
  worker and the last alone passed; the local `build:site` passed 36.
- **Next:** the owner's look on staging (test guide in the stage file) and
  his icon picks from round3.html (artifact
  https://claude.ai/artifact/J2tzrZYZPQZ1KiGuzZoork).
- **Open:** whether Spells/Stored/Charmies should be separate choices; the
  `+n` list shows a charmie's time as `on`, not its minutes.
- **Commits:** a6274964…4ab4524d (merge `stage-86`) and this one.

### 2026-11-30 — Stage 85: the dock looks (mockups to staging)

- **Done:** mockup rounds 5 (30 variants) and 6 (narrowed) with the owner;
  his picks Iron 100, Braid 111, Light 120, one hover for all (small marks
  in the row's middle, nothing else changes). Built in parallel (A, B, C),
  merged, unit 6719 passed, full e2e 2384 passed (4 load-flaky pass alone,
  `looks-own:193` old); Firefox resize bench no slower. ADR 0181. Pushed
  `main`, deployed to staging only (no release, no tag).
- **Released 0.27.0** on the owner's word ("ser bra ut"): release
  commit `d5b95e1`; staging run 46322633138 and production run
  46323163190 (tag `v0.27.0`), `test:prod` 36 passed on both.
- **Next:** the owner's feedback from live use; Discord pictures in
  `notes/research/dock-mockups/release-0.27/` (untracked).
- **Open:** a headed resize bench on mains; `noiseImage` and the surface
  inks unused (drop if still so after the verdict).
- **Commits:** c5a2e764…, merge `stage-85` and this one.

### 2026-11-29 (late night) — 0.26.1 prepared, stage 84 follow-up

- **Done:** the owner's live test found that a look chosen on the start
  page's "Look for <Name>" did not reach the game until a reload (the
  game's looks store is made once per tab). Fixed (`08b9c9b2`: looks and
  own images read again on another store's write; unit test), released
  as 0.26.1 to **staging only** (run 46312798935, `test:prod` 36 passed).
  The owner asked for the %B/%b/%G under the stats headings to go
  (`fda6563b`), on main, to ship with the next release.
- **Released 0.26.2** on the owner's word (both fixes; 0.26.1 was never
  tagged): staging run 46313562321 and production run 46313986990,
  `test:prod` 36 passed on both.
- **Next:** the owner's live test of stage 84, feedback into the stage
  file.

### 2026-11-29 (night) — Release 0.26.0 (stage 84)

- **Done:** on the owner's word, released before his test. Local
  `build:site --target staging` 36 passed; release commit `e93a065`
  pushed; staging deployed (run 46310918507), `test:prod` there 36
  passed; tagged `v0.26.0`, production deployed (run 46311344772),
  `test:prod` on mumecockpit.com 36 passed.
- **Next:** the owner's live test of stage 84 (test guide in the stage
  file), feedback into the stage file.
- **Open:** `looks-own.spec.ts:193` (chromium) fails since before stage
  84 (the map pixel check); the start page's unshare has no e2e (the fake
  server has no `looks` flag). The uncommitted round 5/6 dock mockups in
  `notes/research/dock-mockups` belong to another session.

### 2026-11-29 (night) — Stage 84 parts E and F: the portrait page, tablets, docs

- **Done:** E: the look picker's model takes `who` + a plain
  `PickerSubject` (the game's read by `src/looks/picker-subject.ts`),
  `usePickerKeys` shared; "Look for <Name>" (`character-look.tsx`) opened by
  PORTRAIT, on the stored look's tab, Use stores the look (synced) and the
  page and slip show it; one column on a phone and in a low window. F:
  tablets checked (7 sizes, touch and not), About, `/privacy` (Characters
  row; the date is the newest section's), README, cloud inventory; the
  switch turned off on the page unshares at once. Test guide written.
- **Tests:** vitest 6717 green; build green; full e2e (5 workers, port
  5291) 2381 passed, 4 failed: `about.spec` ×2 (the new About row, spec
  fixed, passes), `profile-apply.spec:121` firefox (passes alone),
  `looks-own.spec.ts:193` chromium (fails as before the stage; its map
  pixel check, unchanged by the refactor).
- **Next:** the owner's test (stage file's Test guide), then a release on
  his word.
- **Open:** `looks-own:193` chromium; the start page's unshare has no e2e
  (the fake has no `looks` flag).
- **Commits:** ec72741f, d4936a31, 38b41570, bccc101f, the unshare fix, and this one.

### 2026-11-29 (later) — Stage 84 parts C and D: the Characters pages

- **Done:** the start menu row Characters (R, cameo icon, the count as its
  note; logged in, in the account's space only; the phone's menu too); the
  overview (slips in the large box, level first, three columns at 1440 × 900,
  empty state, keys); the character page (ring, Timeline box, Age, Stats,
  Life, Whereabouts, Notes synced; Runs → History filtered by the pill;
  Remove with its question; Portrait a seam for part E). The part B sync gap
  fixed (a record written as the game closes is pushed 5 s later). `%P`
  measured live (`[1674]`); Played shows MUME's words, else the hours.
  Screenshots `notes/research/characters-mockups/img/built-*.png`.
- **Next:** part E (picker refactor, "Look for <Name>" page), then F.
- **Open:** `looks-own.spec.ts:193` chromium still fails (as on 5a2452d2).
- **Commits:** 650e2f51, 4d2600a0, 20a8fbda and the docs commit.

### 2026-11-29 (late) — Stage 84 parts A and B: the character record

- **Done:** A: `help info format` has `%P` (playtime, hours), so the login
  poll asks `%B | %b | %P` (later polls do not); `LOGIN_ANSWER_CHARS` 720
  still fits Rasta's 225 × 63 and 80 × 24. Rent lines of every log as
  fixtures (wardens, inns, a steward, a camp, an offer; no "not enough
  money" line seen). B: sync kind `character` (open, no flag: an older
  client skips it, tested), DB v12 store `characters`,
  `src/gmcp/character-record.ts` (merge, decode, timeline, rent reader,
  collector), `src/characters/store.ts`, sex bridge. ADR 0180 addenda.
- **Tests:** vitest 6703 passed; e2e `characters-record` + sync/info-poll/
  looks/spaces/character-card: 169 passed, 5 looks failures under load;
  rerun alone all pass except `looks-own:193` (chromium), which fails on
  `5a2452d2` too.
- **Next:** stage 84 part C (start menu row and overview).
- **Open:** `%P`'s answer not yet seen live; leaving a game after MUME
  closed it did not start a sync in the e2e (a reload does).
- **Commits:** 395cb8ec, 20f43b0a, and this one.

### 2026-11-29 (night) — Stage 84 planned: Characters

- **Done:** the owner's brief for a Characters page (start menu, logged
  in only, own characters, snapshot never live; stats as %B Base, %b
  Rerolled, Trained, Age, %G Current). Three mockup rounds
  (`notes/research/characters-mockups/`), variant B chosen, round 3
  approved ("Det här ser bra ut. Kör vidare."). Spec and parts A–F in
  `docs/stages/84-characters.md`; ADR 0180 (sync kind `character`, merge
  per part, collected only while logged in, %B/%b in the login poll).
- **Next:** stage 84 part A (played-time code, rent line variants), then B.
- **Open:** whether older clients skip an unknown sync kind (part B).
- **Commits:** fbee51e5, 4e82914e, f62f1dca, and this one.

### 2026-11-29 (evening) — Release 0.25.0

- **Done:** the owner tested stage 83 in Firefox (all good, kept as it
  is) and asked for the release. `build:site --target staging` locally
  36 passed; staging deployed (run 46284772130, migrations 0010 and
  0011), `test:prod` there 35 passed, 1 failed (`update-notice:6` in
  Chromium, 6 of 6 alone); tagged `v0.25.0` = `39535ad2`, production
  deployed (run 46285295721), `test:prod` on mumecockpit.com 36 passed.
  The stage's worktrees and branches are removed.
- **Next:** the owner's two-browser test of shared own images (stage
  81); later the docks' visual parts (heading text, background textures,
  the hover texture), see "Loose ends".
- **Open:** the stage 83 line under "Loose ends".
- **Commits:** `39535ad2` (`v0.25.0`) and this one.

### 2026-11-29 (day) — Stage 83 built: dock follow-up

- **Done:** the owner's five points on stage 82, built by worktree
  agents and merged: H (Firefox re-rastered SVG-filter masks on every
  resize step, 390 → 16.7 ms per frame; one NAWS per drag), J (a grip
  texture on a hovered heading in all themes; Iron's surface and title
  plate after the lantern), I1 (docks as tracks, splits and parts, ADR
  0179, settings 11), I2 (a float docks anywhere over a dock, Shift
  floats; the game side of a pane splits it, the dock's edges make whole
  columns; the edge scales all columns), K (Docks tab in Settings;
  Default and three own layouts, settings 12; Standard, PvP, Airy gone).
- **Checked:** full e2e alone, 2363 passed, 6 failed: four pass alone,
  `watch-sandbox:115` fixed, `looks-own:193` fails on `main` too.
- **Next:** the owner's test (the stage 83 file's test guide).
- **Open:** `looks-own.spec.ts:193` in Chromium fails alone on `main`;
  Braid in Firefox drops a few frames in a four-dock resize; the left
  dock and bar columns under a real drag are unit-tested only; no fresh
  review of the whole diff; an old tab can write the docks back empty.
- **Commits:** `cdb74a5e` (plan) … the merge of `stage-83`, on `main`.

### 2026-11-29 (night run) — Stage 82 built: the dock as one unit

- **Done:** baseline on `main` (5 load-flaky failures, all pass alone);
  every part A1–G built by worktree agents, merged and checked against
  the mockups' screenshots: A1 geometry, A2 `dockLook` (settings v10),
  A3 the dock layer and base look, B Iron, C the Dock button, popup and
  Panes "Docks" section, D the weather's `rims`, E1 Light, E2 Braid (the
  real contour clip, no fallback), F Paper for all three, G player tests,
  the Lua manual, ADR addenda, headless perf (no measurable cost).
  A1–C merged after a full e2e; D+E1+E2, F and G each after their own
  full e2e. Everything is on `main`; nothing waits on a branch.
- **Next:** the owner's test (the stage file's test guide).
- **Open:** headed perf (Light on glass in Firefox looked 2 ms busier
  headless); the `bare` flag in recordings; snow on side edges is a
  night choice; Iron's and Braid's Paper insides designed separately;
  `layout.spec.ts:1075` a rare Firefox flake; pictures `82-c-*`,
  `82-a3-paper`, `82-e1-paper` show the state before E/F.
- **Commits:** `99520486` (baseline) … `42e5d652` (G merged), on `main`.

### 2026-11-29 (later) — Stage 82 packaged for a night run

- **Done:** the owner approved the three dock themes (Iron the default,
  with glass; Braid; Light) and answered the last detail questions (the
  Dock button and popup, headings always visible, the names, Plain for
  everyone). Wrote `docs/stages/82-the-dock-as-one-unit.md`, its plan
  file and ADR 0178 from a planning pass over the code; a cold read of
  them by a fresh agent followed.
- **Next:** a night run builds stage 82 alone (the owner dropped the
  idea of two more stages the same night). It starts with the baseline,
  then parts A1 and A2 (parallel), then A3.
- **Open:** nothing that blocks; the plan lists what its author did not
  read.
- **Commits:** this one and the next.

### 2026-11-29 — Dock look, the three final themes (no stage yet)

- **Done:** the owner's picks after round 3 (README): Lyktans kant (the
  default), Flätband and Ljuskant. Final mockups 31–33 published as
  https://claude.ai/artifact/W5R5nnoaxshUhSqBFGn4f2.
- **Next:** his approval or last corrections; then Paper, other font
  sizes and the weather on a dock shape, and a stage file with an ADR.
- **Open:** Grey keeps warm lines in Ljuskant while Plain has grey ones;
  border off on Plain leaves the smooth paper close to black.
- **Commits:** this one.

### 2026-11-28 (night, last) — Dock look, mockup round 3 (no stage yet)

- **Done:** the owner's verdict on round 2 (README): two themes remain,
  Ljuskant II and Flätband. Round 3 on a base with a soft heading light
  and border off removing the inner lines: Ljuskant 21–23, Flätband
  24–27 (floating braid, paper in three steps, a bolder braid) and 28
  Lyktans kant without rivets. Published as
  https://claude.ai/artifact/MHpgmpHsiH6yfRyGpWThTL.
- **Next:** his picks; then Paper, other font sizes, the weather on a
  dock shape, and a stage file with an ADR for the build.
- **Open:** a contoured edge (Flätband) needs the glass blur cut to the
  same contour in a real build.
- **Commits:** this one.

### 2026-11-28 (night, later) — Dock look, mockup round 2 (no stage yet)

- **Done:** the owner's verdict on round 1 (in the mockup README) and
  round 2 on a reworked base: a shared sparse inside, three backgrounds
  (themed opaque as the default, glass, clear), edges that run into the
  screen and mitre round the game. Eight variants (11–18); published as
  https://claude.ai/artifact/Cy5Wn1xmGFrr54NQY5TTR7.
- **Next:** the owner's reaction to round 2; narrow toward three themes,
  then Paper, other font sizes and the weather on a dock shape.
- **Open:** "separators discreet" is my reading of his sentence, to
  confirm; a build needs the frame's cut and a shared texture origin as
  CSS variables on each dock (every variant author asked for them).
- **Commits:** this one.

### 2026-11-28 (night) — Dock look, mockup round 1 (no stage yet)

- **Done:** the owner wants a dock to be one unit (a side bar with one
  shared border, panes without frames of their own). Grilled the idea;
  his six decisions are in `notes/research/dock-mockups/README.md`.
  Built a mockup base with real captured pane content and six variants
  (sparse 01–02, engraved 03–04, crafted 05–06); published as
  https://claude.ai/artifact/CtUkWR4ZLpnNsDNLYM9D7P.
- **Next:** the owner's reaction to round 1; then round 2 (the
  survivors, Paper, the weather on a dock shape) toward three themes.
  A stage file and an ADR come when the direction is chosen.
- **Open:** font sizes other than the default untried in the mockup;
  the weather worker's dock model; what a pane's own colour does while
  docked.
- **Commits:** this one.

### 2026-11-28 (end) — Stage 81 part F, a lasting block of an image

- The owner asked for a lasting block. Built by a worktree agent, merged: /admin → Shared looks looks up a name, shows its image, "Block image" / "Block all images of this player", a "Blocked images" list with Unblock; the Worker refuses a blocked copy (403 `image_blocked` / `images_blocked`) and never serves it; migration 0011 (`look_block`); the picker tells the player; /privacy and About say it; ADR 0177. Also fixed: a look changed and back before its report went now sends the newest.
- Tests: unit 6491 passed; full e2e at 5 workers 2225 passed, 2 failed (`gmcp-panes` passed alone; `looks-own.spec:193` the known flake).
- Before the release: staging needs migrations 0010 and 0011 before this Worker runs (else image routes answer 503).

### 2026-11-28 (later) — Stage 81 part E, every known token and shared own images

- The owner: Comm's cost is fine; show every token the service knows (map, Group, Comm); an own image chosen for a character is shown to others (same switch), nobody can pick someone else's; no moderation, a responsibility line at upload and abuse@mumecockpit.com in /privacy.
- Built by a worktree agent, merged on main: Comm's names asked of the directory in paced batches; public 128 px copies in R2 (`worker/lookimg.ts`, migration 0010), served only while the owner's row shows them, removed by the switch, the shelf, Delete account and the cron; resolver row 2 `pub`; intent Goal 16, /privacy and About updated; ADR 0176.
- Tests: unit 6474 passed; sync-worker 12 passed (agent); full e2e at 5 workers 2216 passed, 7 failed, all passing alone except the known `looks-own.spec:193` (chromium).
- Open: no lasting block for one image (only removing the row, which the next session sends again); a cached copy can live in a browser after removal; Comm bench not re-run after E.
- Next: the owner's word on a staging deploy (applies migration 0010), then his test with two browsers; not pushed.

### 2026-11-28 — Stage 81, layout presets and tokens in Comm

- The owner asked (after 0.24.0): Panes into the right-hand group of the bar, layout presets in the Panes popup, tokens in Comm. Four questions answered: a preset applies at once with Previous layout; Standard replaces Reset layout; the Group entry in Comm's column gets the leader-first cluster; tokens also by every line in the thread.
- Built by two worktree agents, merged on main: A (bar order), B (presets Standard/PvP/Airy in `src/layout/presets.ts`, `settings.layoutUndo`, ADR 0175 + addendum: trying presets in turn keeps your own layout), C (shared token module, chat avatars, Group cluster, thread tokens, the leader from MUME's lines, ADR 0174, ADR 0134 addendum).
- Fixed at the merge: a CSS rule in `group.css` broken by the move (Group's tokens hidden; caught by `looks-directory.spec`).
- Tests: unit 6446 passed; full e2e at 5 workers 2185 passed, 26 failed; every failure passed when rerun alone except `looks-own.spec` (own image as map token, chromium), which the agent saw fail the same way on 4de318c1.
- Owner decisions open: (1) Comm costs ~1.1–1.3 ms more per message with most talkers known, the 1000-message seed 6–10 ms longer (ADR 0174 "Measurements"); (2) whether to ask the directory for chat partners' looks too (privacy: the service sees who talks with whom).
- Next: the owner's test (guide in the stage file); not pushed, not deployed.
- Commits: 4de318c1, the merges fac29796 and f06b5e07, d225b207, 0d811dd6, and this log.

### 2026-11-28 — Stage 80 part G, the owner's feedback

- The owner tested: steps 1–4 OK, 6 (phone, tablet) OK; 5 waits for the
  deploy. Two changes asked for, built as part G by a subagent and
  verified here (screenshots, typecheck, unit 6416, full e2e 2191 passed,
  failures pass alone but the known flakes).
- The map has its own NPC visibility (`mapper.npcMode`, Off | Labeled |
  All, default Labeled), in Settings → Mapper and the map's gear; Show
  map pane and Room notes share a row to keep the page under Appearance.
- The HP arcs: no client fault found; every source moves them (new
  live-path e2e). NPCs' HP comes from MUME only as rare words, mostly
  after `group`. A hidden `group` with the poll is the owner's call.
  Fixed on the way: your own `Group.Update` became a nameless member in
  the map's group table.
- **Owner:** no hidden `group`; release at once, he tests on the live site.
  Released 0.24.0: `v0.24.0` = `ed4ef9ac`, deploy run 46141949260 green,
  0009 applied in production, `test:prod` 36 passed on mumecockpit.com.
- Staging brought level with production (0.24.0, run 46143191709). The
  Discord post and four screenshots for 0.24 made for the owner (scratch,
  not in the repo).
- **Next:** the owner's test on mumecockpit.com; `looks` on from /admin
  for step 5.
- **Commits:** 2c169d39…976d9cb4 and this one.

### 2026-11-27 — Stage 80 built in the night run (parts A–F)

- Built by subagents one part at a time, each verified in the main
  session (typecheck, all of vitest, full e2e at 5 workers alone,
  failures rerun alone, screenshots against mockup round 2): A the library
  (125 tokens, `scripts/tokens.ts`), the look model, the picker, the
  Character pane, bear form; B map tokens (texture array, one instanced
  draw, the fan, the HP arc; tokens off pixel-equal to before); C Group
  tokens and rows that follow the pane's height; D own images and the two
  sync kinds (migration 0009, a budget of their own); E the directory of
  shared looks (routes, owner rule, limits, flag, privacy text); F the
  picker as a phone and tablet page.
- Main-session fixes: Settings → Mapper's tokens as one row (two rows broke
  ADR 0118's height rule); `looks-bear` waits for a settled portrait.
- Tested: unit 6414 passed; last full e2e 2187 passed, 5 failed under
  load, all pass alone except the known flake; `test:sync-worker` 10
  passed; `build:site --target staging` passed. Staging deployed at
  `afc7290d` (run 45938802933, migration 0009 applied), `test:prod` on
  staging 36 passed, the route checks (`scripts/staging-looks-curl.sh`)
  all as expected. Staging deployed again at the end with part F
  (`325c16c`, run 45947606750), `test:prod` there 36 passed. Production
  untouched, `FLAG_LOOKS` false there.
- Benches (mains, `Full`, screen not locked): part B's before/after of
  the map and its token scene are in ADR 0171. At the end, budgets and map
  again: all as after B except Chromium's scrollback flush, 1.4 → 6.1 ms;
  726af9d7 (before the stage) run back to back gave 6.1 too, and HEAD
  5.9, so it is the machine's state, not the stage.
- **The owner's dev server on 5173 must be restarted** to show the stage.
- Next: the owner's test (stage file, "Test guide"), his verdict on the
  phone and tablet screenshots, then the release (notes drafted in the
  stage file) and whether `FLAG_LOOKS` goes on in production.
- Open: see Loose ends (two flaky e2e, `test:prod` and the flag).
- Commits: `f17cbcec` … this one (about 40), ADRs 0169–0173.

### 2026-11-26 — Stage 80 proposed: looks, tokens, the shared directory

- The owner's idea: choose the Character pane's picture, show it as a
  token on the map and in Group, tokens for group members, a community
  token set as a library. Brainstorm held; the owner decided: engraved
  drawings stay the default, the library for all and own images with an
  account, looks shared from the start (every client reports race,
  subrace and sex), an HP arc if the mockup convinces.
- Written: `docs/stages/80-character-tokens.md` (the spec, parts A–E) and
  mockup round 1 (`notes/research/token-mockups/`, published).
- Found: group members have no race or sex in GMCP, so the directory is
  the only source; the token set has 125 pictures and no licence.
- Round 1 answered the same day (decisions 7–15: arc C, the fan, round
  tokens with thinner rings, Group rows that follow the pane's height,
  50 own images, tokens on by default, the directory approved, the
  creator's Discord message is the permission). Round 2 is published.
- Round 2 answered too (decisions 16–20: ring R3, free scaling, 68 px,
  no red dot). The stage file is now the full spec and the brief for an
  unattended night run (parts A–F, staging allowed, production and MUME
  login not), with the kickoff prompt at its end. `intent.md` has
  Goal 16.
- The spec was reviewed against the code by a separate agent and its
  findings are folded in (routes, limits in blob bytes, the hue's owner,
  cell-based row steps, test material, build notes).
- Bear form: the owner's run with Dubb shows `race: "Bear"` in
  `Char.StatusVars` while changed. Two engraved bears drawn
  (`src/panes/portraits/bears.ts`, not wired; preview published); the
  wiring is in part A of the spec.
- Next: the owner starts the night run with the kickoff prompt.
- The owner approved the bears. In `src/` only the unwired
  `portraits/bears.ts` is new. No release, nothing pushed (`main` is
  ahead of origin; the night run pushes).
- Commits: `b2110429`, `f2b2ce93`, `b810123a`, `880ca54f`, `3ea00134`,
  `3d8f3159` and this one.

### 2026-11-26 — README: the Lua editor picture, the screenshot script

- **Done:** `scripts/screenshots.ts` now makes the README's pictures:
  a `FRAMES` table cuts the fifteen film frames with ffmpeg from
  `video/public/recordings/` (a run gives files identical to the
  committed ones), and the new browser shot `lua-editor` shows the
  script editor with Find open and the completion list with its help
  box. A run without arguments makes only the README's set; the
  release-post shots run when named. The browser shots the frames
  replaced (hero, startpage, appearance, map, night, rain) are gone.
  `docs/img/lua-editor.jpg` is in the README beside the Scripts window;
  the map moved to the weather pictures.
- **Next:** nothing.
- **Open:** no fog or standalone HTML player picture in the README
  (`weather-fog` and `exporteditor` still make them when named).
- **Commits:** this one.

### 2026-11-26 — README: new pictures, shorter text

- **Done:** the owner asked for a better-looking README with current
  pictures and fewer details. Three showcase mockups were turned down;
  of two that keep today's page, the owner chose the trimmed one.
  `README.md` keeps its sections, about 1,900 words became about 1,070,
  with a new Character paragraph and the balloons named. Hosting and
  Tailscale moved to `docs/hosting.md`. The ten PNGs in `docs/img/`
  are replaced by fifteen JPEGs, all frames of the film takes
  (`film2-a`, `film2-b`, `character-tour`, `balloons-fountain`,
  `devices-phone`), so no game text is invented.
- **Next:** nothing; pushed, and the owner has read it on GitHub: looks
  good.
- **Open:** no fog, Lua editor or standalone HTML player picture (not
  in the film material). `scripts/screenshots.ts` still writes the old
  PNG set. (Both seen to in the next entry.)
- **Commits:** this one.

### 2026-11-26 — Stage 79: balloon smoothness

- **Done:** the owner's report (subtle jerks, Firefox, high resolution)
  measured: the picture is sub-pixel smooth; on mains Firefox holds 60
  fps fullscreen at scale 2 with four balloons; on battery it paints at
  29–40. The flight moved to the compositor (one Web Animation per
  balloon, keyframes 4 s ahead; ADR 0168) on `stage-79-balloon-smoothness`:
  unit 6241 passed, balloons e2e 22 passed, a blocked main thread no
  longer stops a balloon (`stall.mjs`).
- **Owner:** a considerable improvement; small jerks remain now and then
  (after it stops, as it starts to leave); acceptable. Merged to main.
- **Round 2 (branch `stage-79-round-2`, not merged):** the layer change
  without a reparent (a layer per balloon, `z-index`). On battery one 33
  ms frame remains at the glide's start; it is the filtered rig rasterised
  again there, not the layer change (stage file, end).
- **On battery again:** the long frame at the glide comes in about half
  the flights whatever is switched off, except the filters; four balloons
  42 fps, filters off 50, rig hidden 60 (main-thread frames).
- **The owner: stop here and publish.** Released 0.23.2: typecheck clean,
  unit 6241 passed, full e2e 2113 passed and 23 failed under load on
  battery, all 23 pass alone (two of them only against a fresh dev
  server: the owner's on 5173 still says 0.22.0), `build:site` 36/36.
  `v0.23.2` = `f31e9a53`, deploy green, the live `release.json` says 0.23.2.
- **Next:** nothing owed. If ever wanted: a rig that is cheap for Firefox
  to draw (a stage of its own); `stage-79-round-2` waits on that.
- **Open:** on battery the main thread still paints the rig's parts at 29
  fps with four balloons, branch and main alike; whether Firefox with the
  GPU runs the flight on its compositor is reasoned, not observed.
- **Commits:** 6ac8bf64 (main); c7fdb158…11652c54 and this one (branch).

### 2026-11-26 — Stage 78: the Character pane film

- **Done:** music chosen from two rounds of ten (*No Good Layabout*, Kevin
  MacLeod, CC BY 4.0); the owner played Gittan's Tharbad run for it; the
  manuscript through drafts 0–5 (`video/manuscript-character.md`), three
  rounds with low-quality phone previews, the owner editing the played
  game text himself (`node video/record/character-played.ts`). Round 3 is
  the film: 3:06.35, the pie story in narrates, Comm, the achievement
  balloon alone on black, three still posters (sharp, 5120×2880, sources in
  `video/record/posters/`), the end card. Files in `video/out/character-film-r3*`
  (4K `-youtube.mp4` for the upload), H.264 copy in the owner's Downloads.
  YouTube title and description at the end of the manuscript.
- **Next:** the owner's upload (the music credit in the description from
  the first moment; the track is in Content ID).
- **Fixed (unreleased):** an open Settings list no longer closes when game
  text arrives (`src/chrome/popups/controls.tsx`, unit test). "You feel
  stronger" giving no buff stone is fine as it is (owner).
- **Commits:** 7bb4897f … 3596b69e and the builder's (stage file, Round 1–3).

### 2026-11-25 — Discord posters for the Character pane (0.23)

- **Done:** three 2560×1440 posters on plain black, made from real
  cards against a mocked MUME (invented characters, values modelled on
  the owner's runs): "Faces of Arda" (21 portraits, two Medium cards,
  one Paper), "Status · Stats · Lore", "The stones" (the fight card and
  34 stones listed by group with a line each). Owner approved them. In
  `video/out/posters-0.23/` (gitignored); scripts in the session's
  scratchpad only. A Discord post text was drafted in the chat.
- **Open:** the stone descriptions on poster 3 are paraphrases; the owner
  accepted them as they are.
- **Commits:** this one.

### 2026-11-25 — The UI pane leaves the Panes menu

- **Done:** on the owner's word the UI pane is no longer listed in the
  menu bar's Panes popup or the players' Panes popup (`MENU_HIDDEN`,
  ADR 0167). The pane itself stays; one already on keeps its cross.
- **Tested:** unit 5805 passed (two label lists updated); `player.spec`
  22/22. Full e2e not run (video work in the tree).
- **Later the same session:** released 0.23.1 (`942d4a01`, deploy green,
  `test:prod` 36/36); README's pane list without UI; the script manual
  says how to show the UI pane (`9b9bcee2`, unreleased: it waits for the
  next release, the owner's word).
- **Next:** removing the pane entirely only if the owner asks.
- **Commits:** `cf31f88e`, plus this one.

### 2026-11-25 — Stage 77: the smaller glow, three runs, release 0.23.0 again

- **Glow:** five strengths shot in the app side by side (Lykta and Paper,
  docked, floating, clear; one with the frame's edges polished); the
  owner picked B, half, without the polish (ADR 0123 "A smaller glow",
  `5e9bd1b4`).
- **Runs:** Melker (Black Númenórean: race pair, depression's lines both
  confirmed, played in the app, all as expected; addendum 46), Dubb
  (Beorning: race pair; the race line stays "Beorning man", the owner's
  way 1 of three; addendum 47). No code change. A renewed charm adds a
  second row (Inv §2.6.9): the owner, "we don't touch how charm works".
- **Tested:** unit 6219 passed; full e2e at 5 workers 2131 passed, 3
  failed under load (`menubar:163` Firefox, `menu-sub-morph:174`,
  `phone-community-page:139`), each 3/3 alone.
- **Release 0.23.0 published** on the owner's word: tag `v0.23.0` at
  `e1749ee8`, `main` and the tag pushed, deploy green, `test:prod` 36
  passed. **Next:** the next stage (spec §5); Loose ends as listed.

### 2026-11-25 — Stage 77 after the release prep: Piglet's run; the owner holds the release

- **Piglet's run** (`~/Downloads/Piglet-2026-11-25T17-09-33(3).log`, the
  longest of four copies): `"race":"Zaugurz","subrace":null` already gives
  the Zaugurz portrait and the balloon orc. Sunlight's start and end lines,
  panic's and unable to sneak's end lines confirmed and built (ADR 0166
  addendum 45, `3ae1b351`). Unit 6218 passed. Panic's start has no line
  and no GMCP (random after a flee, the owner): it starts from the lists
  only, by design.
- **Held by the owner:** not ready to publish. He logs a Black Númenórean
  and a Beorning for their race strings and more affects (the logs land in
  `~/Downloads`), and wants the glow round the borders of all panes
  smaller.
- **Next session (handoff):**
  1. The new logs: grep `Char.StatusVars` for `race`/`subrace`, run them
     through `raceKind`/`subraceKind` (`src/gmcp/race.ts`; the portrait
     and the balloon passenger); look for the six unseen affects
     (`notes/research/stone-icons/inventory.md` lists candidate lines) and
     add confirmed lines to `src/timers/data/affects.ts`.
  2. The glow: the Lykta frame in `src/layout/layout.css`: the outer lamp
     shadow (`.wc-pane[data-framed] > .wc-pane-frame`, 26 %, and 36 % for a
     clear pane), the window's lamp hairline and the band's lit hairline
     (`.wc-pane-rim::before`), the sheen. Show the owner two or three
     levels side by side first (a mockup or a dev switch), then build his
     pick for Lykta and Paper; an addendum to ADR 0123.
  3. Then the release again: redo `a2af5579`'s notes (progress.md top
     line, the stage file's "Released"), full e2e at 5 workers, and tag
     and push only on the owner's word.

### 2026-11-25 — Stage 77 closed, release 0.23.0 prepared

- **Closing review:** every part of the plan done; open checks listed and
  moved to Loose ends. Closing test guide written (stage file); the owner:
  1–8 ok.
- **Docs:** /privacy's share section names the four bonuses a shared log
  carries; About and the README describe the card and its hidden `info`;
  Timers → Spells in the README.
- **Icons:** panic confirmed by the owner, the six unseen others turned
  on (ADR 0166 addendum 43).
- **Bug found by the full e2e:** on a phone the charm × in Spells showed
  before a tap (Chromium's mouse `pointerover` after a tap's layout
  change; failed at G7c's own commit too); fixed for Spells and the
  card's stones (addendum 44).
- **Tested:** unit 6217 passed; full e2e at 5 workers 2131 passed, 3
  failed: two Firefox (`layout:211`, `spells-groups-off:108`) pass alone
  3/3, `phone-timers-touch:81` was the bug above (3/3 after the fix, the
  card and Spells files 89/89).
- **Release 0.23.0 prepared** (version, notes); not tagged or pushed.
- **Next:** on the owner's word: tag `v0.23.0`, push, `test:prod`.

### 2026-11-25 — Stage 77 H10, H11, H8

- **H9** tested by the owner on Gittan: 1–3 ok; 4–5 (a troll) not yet.
- **H10 built** (agent, rebased, `66227cb8`…`a0f8cf0d`): the tabs as
  round 20 G8, H3's icons gone, I/II/III where words do not fit
  (addendum 32). **Approved** ("ser bra ut").
- **H11 planned and built** (`2c66cfc3`…`2f2c9b13`): the owner measured
  `info` in a fight (OB/DB/PB/mood are values, only vitals `xxx`); the poll
  and its events now run in a fight; new rule: no poll while your GMCP
  `waiting` flag is on, or 1 s after (addendum 33).
- **H8 built** (`a7ee0f4e`…`f2810611`): every stone its pick
  (`src/panes/stone-icons.ts`), Spells the same icons, unable to quit on,
  seven unconfirmed affects generic until seen (addendum 34).
- **Tested:** unit 6194 passed; full e2e at 5 workers 2130 passed, 4
  failed, all pass alone (`phone-timers-touch:81` the known flake).
- **For the owner:** test guides H11 and H8 (stage file, first among the
  guides); open picks: a herblore's debuff phase drawn red on the card;
  Group's snared/wound keep their old icons; NPCs' mana bar in Group; the
  `waiting` rule also outside fights; a poll now needs 17 rows at 80 cols.
- **Later:** the owner tested H11 (ok), H9's troll card (ok), H8 (icons
  seen). His picks: Group's snared/wound take the stones' icons, NPCs
  without mana lose the bar (addendum 35). Bug: the wound stone stayed
  after a death (MUME sends no `wound: false`); fixed: your own `stat` /
  `info` list clears a stale wound or poison, the poll once it has listed
  that form; the stone's tooltip lists the wounds (addenda 36–37).
- **Light wounds:** MUME's `wound` flag is a bleeding wound (exports:
  off when it heals to light); a light wound is now a dimmed stone from the
  lists, apart from the flag (addendum 38).
- **Then:** light wounds 1–2 ok; deep → light blinked, fixed (GMCP's
  `wound: false` dims the stone at once); the stones' tooltips lost their
  source/kind lines; the bars' track lost its fibres (addendum 39). Every
  Character tooltip reviewed (`notes/research/character-tooltips.md`,
  T1–T47); the owner: all ok but T31 (the herblore `+`, kept; his wish
  for it still open); built (addendum 40).
- **Tooltips tested:** HP's tip is the wimpy alone; the herblore `+` a
  filled green button, shown only while hovering the stones (addendum 42).
  **Shields in a log** (addendum 41): the poll's OB/DB/PB/ABS go into the
  run log as `WebCockpit.Shields` (on change), every player applies them;
  `WebCockpit.*` hidden from scripts. A log follows the card's polls only
  (the owner: keep it so).
- **Tested:** full e2e at 5 workers 2129 passed, 5 failed, all pass alone.
  The flaky `info-poll` / `watch-page` unit tests fixed (test-only; full
  unit suite 6217 passed, also under double load).
- **Next:** close part H (the Group troll row parked under Loose ends).

### 2026-11-25 — Stage 77 H9

- **Built** (agent, fast-forwarded, `230720d0`…`67e93556`): H9, the poll
  pass. `%z %Z %e %E %j %J %f` in the one hidden `info` (`%f` last); the
  list goes through the `stat` reconcile; affects with no lines are
  untimed stones, unknown ones a generic Debuffs stone, no `potion` while a
  herblore runs; polled vitals into the one vitals store, a newer
  `Char.Vitals` wins by message order; the six herblores in the `+` menu; a
  troll's card without mana bar and Casts; a troll member in Group without
  mana bar (run exports: `"mana-string": 0`, no mana keys). ADR 0166
  addendum 31 (points 188–200).
- **Tested:** unit 6166 passed; full e2e at 5 workers 2125 passed, 5
  failed, all pass alone (`phone-timers-touch:81` again the known flake,
  4/4 on repeat).
- **Open:** a poll now needs 17 rows at 80 columns (was 12); NPCs in Group
  also send `mana-string: 0` and keep three bars (the owner's call); not
  measured live: `%f` and stored spells, wrapping of long names.
- **Next:** the owner's test of H9 (stage file, "Part H9, the poll pass"),
  then H10 (tabs G8), then H8 (stone icons).

### 2026-11-24 — Stage 77 H

- **G7c approved.** H list compiled (artifact); the owner: 1A–5A, 6B, 7A,
  stone icons (ADR 0166 addendum 28).
- **Built** (agents, fast-forwarded): H1 Stats drops the stones row where
  it does not fit, H2 one scale, H3 tab icons, H4 short forms, H6 Timers
  is Spells (addendum 29); H2 pass: the Spells groups' switch by its own
  mark (`timers.stonesOff`, settings v9; the v8 step missed records
  already written as v8) and round 16 C, heat cells (addendum 30).
  Owner tested H: 1, 2, 4 ok; 3 works but the tabs look "AI-generated"; 5
  was the bug above.
- **Tested:** unit 6100 passed; full e2e at 5 workers 2124 passed, 2
  failed (`account-pages:739` chromium, `script-manual:47` firefox), both
  pass alone. `phone-timers-touch:81` (G7c) flakes under parallel load,
  also on main before H.
- **Mockups:** round 16 (C chosen), round 17 and 18 (tabs; 18: shared
  ground, top tabs that move right when low), stone icons rounds 1–2 (all
  picks in `notes/research/stone-icons/picks.md`).
- **Decided for next:** `info %f` (affects) and `%z %Z %e %E %j %J`
  (vitals; `xxx` in a fight) into the hidden poll, measured live (stage
  file, "Affects from the poll", "Vitals from the poll"); herblores stay by
  hand; the six missing herblores into the `+` menu with the guide's
  times; unconfirmed affects get the generic icon, picks kept.
- **Waiting on the owner:** (H2 approved, all 5 steps ok; later all answered) a pick in
  round 18; confirm the round 2 icon numbers (read as 6, 8, 6, 6, 6).
- **Later the same day:** H2 approved by the owner; tab rounds 19–20, the
  owner picked **G8** (G1's iron sheet, G3's edge); a troll's card hides
  the mana bar and the Casts cell (no mana keys in its GMCP, `Stewash` run log), the Group
  pane the same for troll members if the data allows.
- **Next session:** the poll pass (%f + vitals + herblores + the troll's
  mana), then the tabs (G8), then the stone icons build. The round 2 icon
  numbers (6, 8, 6, 6, 6) confirmed.

### 2026-11-24 — Stage 77 G

- **Reconciled** both G lists with the tests: every unit item already
  covered; seven e2e added (G1–G7: your flags as stones, stones from game
  lines, the Stones switches, the whole click list, the poll's events,
  Group without you, the herblore × on touch). Approved by the owner.
- **G7 found** that one tap stopped a herblore on touch. The owner: a
  first tap shows ×, a tap on it stops, an untapped × goes after 3 s.
  Built as G7b (ADR 0166 addendum 26).
- **Tested:** unit 6071 passed; full e2e at 5 workers after G 2111
  passed; after G7b 2107 passed, 4 failed (`group-pane:105`,
  `popup-focus:102` firefox, `watch-page:386`, `phone-community-page:139`),
  all pass alone.
- **Open:** the owner's phone test of G7b (test guide "Part G7b"); the
  Timers pane's herblore × and charm × have the same one-tap problem on
  touch: asked the owner whether they get the same two taps.
- **Next:** H. Commits `7a55fc95`, `c6d14510`, `7aaadcb1`, `cfef0b81`,
  `643296f9`.
- **Later:** the owner tested G7b on the phone (steps 1–5 ok, 3 s right)
  and wanted the same in Timers: G7c (`06fa605f`, `66f36f4e`, ADR 0166
  addendum 27), the herblore and the charm × (the charm × hidden on touch
  until a tap). Unit 6077 passed; full e2e at 5 workers 2110 passed,
  3 failed (`script-code-editor:312`, `phone-community-page:139`,
  `phone-share-link:68`), all pass alone. Owner's test of G7c pending.

### 2026-11-24 — Stage 77 F2

- **Split** into F2a, F2b, F2c, one building agent each on a branch,
  fast-forwarded to main after the main session's check.
- **F2a:** the stones as data (`src/panes/character-stones.ts`), `+n`
  priority, purse steps, short forms; `character.stones` switches in the
  gear and on the phone (sub-page now "Character"). ADR 0166 addendum 23.
- **F2b:** the round 12–14 look at normal sizes, the phone strip the same;
  a shared `PopupMenu`. ADR 0166 addendum 24. **The owner tested: all 8
  steps good, no changes.**
- **F2c:** the steps 1–4, tabs only at ≥ 80 px, the vitals' heights, the
  compact card down to ~72 px; Small is now the compact card. Addendum 25.
- **Tested:** typecheck; unit 6064 passed; full e2e at 5 workers 2096
  passed, 2 failed (`profile-place.spec.ts:444`,
  `phone-community-page.spec.ts:139`), both pass alone.
- **Owner:** F2c steps 1–5 ok; the short forms and Small as compact ok.
- **Next:** G, H. Later a pass of its own: unique stone icons from the
  run logs in `~/Downloads`, a generic icon for the rest.
- **Open:** Medium's Stats cramped (H); text a
  little smaller just above Medium's 106 px; tiny tab words at 80–92 px;
  the herblore × on touch (two taps) not tried on a phone.

### 2026-11-24 — Stage 77 F0 and F1

- **F0:** mockup rounds 13–15 (`notes/research/character-pane-mockups/`,
  published). The owner added the purse in the stones row (g+s+c → g+s →
  g), the stones in Stats, War fame and War points in Lore, and a compact
  card for low panes (no portrait, ring, name or tabs; status with
  hand-made short forms + shields on one line). Feedback in the stage file.
- **F1 live:** from the owner's run logs your flags come in `type: "you"`;
  `stat`, `info`, `inf`, `info <format>` measured (stage file, "Part F1:
  live findings").
- **F1 built** (by a building agent, branch `stage77-f1`, fast-forwarded to
  main): selfFlags, typed stat/info read, the repeat setting (20 s
  default), quiet rules, four event triggers, the gear. ADR 0166 addenda
  18–19.
- **Tested:** typecheck; unit 6002 passed; full e2e at 5 workers 2080
  passed, 1 failed (`phone-community-page.spec.ts:139`, passes alone).
- **Next:** F2, the card in the round 12–15 look (the owner tested F1
  live: "Ser bra ut.").
- **Open:** the 8 s pending-cast limit; equipment wordings not yet seen;
  the short forms `trtr`, `pnts`, `vigl` (unconfirmed); Medium's Stats is
  cramped with the stones row (H). The rounds 13–15 look is ADR 0166
  addendum 22, F2's source with addendum 16.
- **F1b** (after the owner's live test, all 7 steps worked): poll quiet 1 s,
  coalesce 0.5 s, gap 2 s, repeat 10 s default (10 s/30 s/1/5 min), a
  position event, the gear fits (ADR 0166 addendum 20). Unit 6004 passed;
  9 related e2e files 107 passed.
- **F1c:** the shields missed positions: the burst rule took normal typing
  for a burst. Now a burst needs two commands < 2 s apart with no game
  prompt between (ADR 0166 addendum 21, the owner's ok). A MUME alias for
  the mood not reproduced (likely the same rule); the owner retests. Unit
  6011 passed; 5 related e2e files 69 passed.
- **Commits:** `dc79aa45` … `03194e57`, `bf03a9bd` … `ad97b0d6`,
  `5828f321` … `25dd7437`, `f0a3de3d` … `7089cf0d`, and the docs commits.

### 2026-11-23 … 24 — Stage 77, the direction pass for Group and Character

- **Done:** the direction pass with the owner, four mockup rounds
  (`notes/research/character-pane-mockups/round10.html` … `round12.html`,
  published; README lists them). Round 10 (fight card into Character)
  was reversed: Group and the phone's card stay. Round 11 tried the whole
  Timers pane in Character; round 12 settled the look. Decisions in the
  stage file ("Direction pass", "Round 11 feedback → round 12", "Round 12
  decisions", "The info poll, round 2") and ADR 0166 addenda 14–17, ADR
  0122 addendum. Decision 21 ("show yourself") struck: Group never showed
  you.
- **Next:** F0, a small round 13 mockup of exactly the chosen
  combination (the stones at the bottom beside the shields are unseen),
  then F1 (model and poll; check live that MUME sends your own flags in
  `type: "you"`, and measure typed `stat`/`info`), F2 (the card), G, H.
- **Open:** whether MUME sends your status flags for `you`; the output
  of `stat` and `info` to parse; more poll triggers (the owner may add).
- **Commits:** `19c12721` … `8e7d20eb` and this one (docs only; nothing
  built, nothing pushed).

### 2026-11-23 — Stage 77 E2, the owner's live test and two fixes

- **Owner:** E2 works on the desktop and on a phone upright; a woman's
  line is `You are a female Fallohide.`. On a phone in landscape MUME
  paged the probe and its pager stayed open.
- **Done:** the probe only with `view.size` rows ≥ 30, a failed probe
  remembered as `unknown` per name, the two `Ok.` answers to the login's
  width commands hidden (owner's word); ADR 0166 items 75–78.
- **Tested:** unit 5949 passed; full e2e at 5 workers 2071 passed, 6
  failed, all 6 pass alone (11 with their projects).
- **Verified:** the owner's phone test after the 40 rows passed (incognito, landscape).
- **Final full e2e** (after `cd98c170`, 5 workers): 2076 passed, 1 failed (`import.spec.ts:148` in Firefox, the known flaky one: alone it failed once and then passed 4 of 4; untouched by this pass).
- **Next:** the direction pass for Group and Character (F).
- **Then:** in an incognito tab in landscape MUME paged the login and
  the fields poll; on the owner's word a phone or tablet reports at least
  40 rows (`d89ad3e9`, ADR 0136 addendum); the phone e2e rewritten to tell
  grid, told size and NAWS apart (`cd98c170`). Full e2e before that
  commit: 2065 passed, 12 failed (11 the NAWS counts, now fixed, 112/112;
  1 load, passes alone).
- **Commits:** `328fad89`, `ef4d96d3`, `611ffc70`, `d89ad3e9`, `cd98c170`
  and the docs commits.

### 2026-11-23 — Stage 77 part E2, the card's sex

- **Found:** `help info_format` has no code for the sex, GMCP none, and
  nothing at login prints it; only a plain `info` does ("You are a male
  Tarkhnarb Orc."). The owner chose one hidden `info` per character.
- **Done:** `src/gmcp/sex.ts` (parser, per-name memory `wc.charSex.v1`),
  `game.sex`, the probe `info WC<n>{` / `info` / `info }WC<n>` in the
  login poll's write, hidden by the info filter, a typed `info` read when
  its race matches, the card's portrait by sex (`?sex=` stays for dev).
  ADR 0166 addendum 13, the stage file's E2 section and test guide.
- **Tested:** typecheck; unit 5926 passed; full e2e at 5 workers 2076
  passed, 1 failed (`new-user.spec.ts:21`, passes alone).
- **Next:** the owner's live test (Part E2 in the test guide), then the
  direction pass for Group and Character (F).
- **Open (live):** the four answers in one pulse; `{`/`}` come back as
  sent; a woman's exact line; whether a short page length pages `info`.
- **Commits:** `1eca5c5b`, `9cd25920`, `d9d65499`, `ad83c034`, and the
  docs commit after them.

### 2026-11-23 — Stage 77, the portrait pass approved and merged

- **Done:** the owner approved the pass, the redrawn Tarkhnarb and the
  four choices of ADR 0166 addendum 12, item 64 (item 66). The branch
  `stage-77-portraits` was fast-forwarded into main, and its worktree and
  branch were removed.
- **Tested on main:** typecheck, the build, and the full e2e at 5
  workers: 2068 passed and 3 failed. The three files pass alone (84).
  The Character portrait test measured the disc at 0 px under load, so
  it now waits for the disc's width.
- **Next:** E2, the player's own sex on the card (the stage file's plan
  E2: find the source live, then the model, the card and tests). After
  that, the direction pass for Group and Character (F).
- **Open:** the Firefox `#perf` cost of the portraits (the owner, later).
- **Commits:** see `git log` after `51f43c6a`.

### 2026-11-23 — Stage 77, the portrait pass (the night pass)

- **Done:** the brief's night pass, on the branch `stage-77-portraits`
  (worktree `../webcockpit-portraits`), not merged and not pushed.
  - 55 drawings in the balloon dwarf's engraving (28 ids × man and
    woman, plus one neutral hood). The style lead drew the dwarves and
    wrote `style.md`, six race agents drew the rest, a fresh review
    followed, and each step was judged and given fix rounds.
  - Built in: `src/panes/portraits/` with one lazy chunk per people,
    baked once into a `data:` PNG. Sex reaches the drawing and the
    `<id>-<sex>.webp` names. The old placeholders are gone. The replay
    runtime carries no drawings (−163 kB).
  - Docs: ADR 0166 addendum 12, README, the stage file's "Portrait
    pass" and its test guide. The sheets and `mockup.html` are in
    `notes/research/portraits/`.
- **Tested:**
  - Typecheck, 5894 unit tests, a production build, and the Character
    e2e file (28 passed).
  - The full e2e at 5 workers: 2069 passed and 2 failed (watch-page
    fullscreen, loading's short window). Both files pass alone (73).
- **Follow-up (the owner, the same morning):** orcs and goblins are not
  the same, so the Tarkhnarb was redrawn as an orc: the balloon orc's
  face in a black leather hood (ADR 0166 addendum 12, item 65). The
  sheets and the mockup were refreshed, and the unit tests passed.
- **Next:** the owner looks (mockup or `&portrait=…&sex=…` on the
  branch), then merges. Then the direction pass for Group and Character.
- **Open:**
  - The calls made for the owner, in addendum 12 item 64.
  - `#perf` in Firefox, which is the owner's to check live. A bake
    measured 5–30 ms headless.
  - The sex is not detected yet.
- **Commits:** c2b0ab9e…(the drawings' own on the branch)…c061a202 and
  this one.

### 2026-11-23 — Stage 77 part F stopped

- **Done:** E fast-forwarded to main on the owner's "kör vidare" (not
  pushed). F (Group's "show yourself") started on `stage-77f` and stopped
  by the owner before any commit; the changes were thrown away and the
  branch deleted.
- **Next, a new session:** a direction pass with the owner: what Group
  and Character each show (perhaps your own HP only in Character by
  default), and where the fight card belongs. No building before it.
- **Open:** the full e2e has not been run since the subrace portraits.
- **Also prepared:** a night pass for real portraits, before the
  direction pass if the owner starts it first:
  `notes/research/portraits/brief.md` (the balloon dwarf as the style,
  both sexes, still images, one agent per race).
- **Commits:** this one and the brief's.

### 2026-11-22 — Stage 77 part E, portraits

- **Done (on `stage-77e`, not merged):** nine placeholder portraits from
  round 9 and the neutral one, `portraitOf` on one shared classifier
  (`raceKind`, which the balloon passengers now use too), the raster
  contract `public/portraits/README.md` (none in the replays), dev-only
  `?portrait=` (ADR 0166 addendum 10).
- **Tested:** typecheck, 5890 unit, build; full e2e 2067 passed, 52
  skipped, 2 failed in Firefox (`script-code-editor:312`, `windows:104`),
  both files pass alone.
- **Next:** the owner looks (the stage file's Part E guide) and merges;
  then F on the owner's go.
- **Then, on the owner's word:** a portrait per subrace (18, from MUME's
  help: Dúnadan … Mountain Troll), the race's as the fallback; raster
  `<subrace>.webp`, then `<race>.webp` (ADR 0166 addendum 11). Unit 5893;
  the two Character e2e files pass; the full e2e not rerun after it.
- **Open:** in Medium the level ring covers the lower face (part H); the
  figures keep their fills on Paper; the framing waits for the layout.
- **Commits:** e3277ffa, 3024a750, 4311f238, 785098c6, 266f66d3,
  e79b7bdf and this one.

### 2026-11-22 — Stage 77: Character first on a phone

- **Done:** the owner tried D's line editor gate and the phone: both
  work. On the owner's word Character is on and the strip's first page
  by default; stored phones get it once where the strip is in the old
  default order (ADR 0166 point 47, ADR 0140 addendum).
- **Tested:** typecheck, 5883 unit; full e2e 2066 passed, 52 skipped, 3
  failed (`gmcp-panes` Firefox context setup, `new-user`, `watch-page`
  Chromium), all three files pass alone.
- **Next:** part E (portraits) in a new session, on the owner's word.
- **Commits:** the phone default and this one.

### 2026-11-22 — Stage 77 part D, the owner's look; the session closed

- **Done:** D merged by the owner and tried live: works, looks good.
  Stats and Lore keep their scroll (ADR 0166 point 46).
- **Not tried live:** a click in the line editor and the card on a phone
  (Character is off in the strip by default; the guide now says both).
- **Next, a new session:** E (portraits), F (Group), G (what is left of
  the tests), H (the owner's polish, once they have decided). Their
  order is the owner's; each part still stops for a go.
- **Open:** Character on by default on a phone? Nothing pushed, no
  release.
- **Commits:** this one.

### 2026-11-22 — Stage 77 part D, the card

- **Done:** the Character pane is the card of round 9 (three tabs,
  clicks, fight mode, height modes), the phone's switch, `#infopoll`
  gone, the repeated poll waits for 10 s of quiet (ADR 0166 addendum 7).
- **Tested:** typecheck, 5879 unit, build. Full e2e at 5 workers: 2066 passed, 52 skipped, 2 failed in Firefox (`group-pane:49`, `profile-place:444`); both files pass when run alone.
- **Slip:** one agent e2e run hit port 5173, the owner's test server (4
  tests; same process, clean checkout afterwards). Under Loose ends.
- **Next:** the owner merges and looks (the stage file's test guide);
  then part E on the owner's go.
- **Open:** Stats and Lore scroll at 9 rows: the owner decides. Not seen
  live, on a real phone or in Safari.
- **Commits:** 638f2c85, 422056c2, a6a07475, e9822c91, 153fe090,
  90e6c33c and this one.

### 2026-11-22 — Stage 77 part C, the live test

- **Done:** C merged by the owner; live with Gittan: the login poll, the
  values, the strength delta, the pager, the phone and the switch work.
  A second race pair, `%c` and a long `%q` written into the stage file.
- **Bug found by the second try:** the poll went into the line editor
  (its `: ` is an XML prompt too). Fixed: a game prompt ends with `>`
  (ADR 0166 point 32); 5790 unit, the poll's e2e.
- **Tested again (18:47), all pass:** the editor, a removed wimpy (0), a
  run log with no trace of the polls. C is done.
- **Next:** part D (the card) on the owner's go, branched from main.
- **Open:** the owner's answers on a phone switch and the moved title;
  `write` opens nothing with remote editing selected (stage 23, parked).
- **Commits:** 7cc2f650, f08e6e59, bc00097a and this one.

### 2026-11-22 — Stage 77 part C, the hidden poll

- **Done:** B merged to main and approved by the owner. C built on
  `stage-77c`: the filter before the bus, the safe-to-send gate, the
  login poll for the wimpy, the gear's switch, `#infopoll` (dev only).
  5785 unit; full e2e 2036 passed, 3 failed: one load, one test in both
  browsers fixed (the Gear moves Character's title 7 px, ADR 0123's rule).
- **Next:** fast-forward main, the owner's live test (stage file, "Part C,
  live"), then part D on the owner's go.
- **Open:** the line editor's prompt is unknown (assumed untagged); no
  switch on the phone; release from main only knowing that C is in it
  without D.
- **Commits:** 109f8197, a85d6854…79abac0a and this one.

### 2026-11-22 — Stage 76 closed for the session

- **Done:** the stage file, test guide and status point to round 4; the
  YouTube title and description are in the manuscript; the open faults
  moved to Loose ends.
- **Next:** the owner uploads round 4. The next release carries the
  Balloons help text (`ec5bc166`): main is not pushed, no version bump
  made. Run the full e2e then (only the balloons spec ran for it).
- **Commits:** this one.

### 2026-11-22 — Stage 76, the balloon film, round 4 (title fix)

- **Done:** the title says MUMECOCKPIT (the owner's fix). Rendered from
  round 3's take and compared with its master frame by frame. r4 files
  and the YouTube text (new name, chapters) are in the owner's Downloads.
- **Next:** the owner's OK for a 0.22.1 release (the Balloons help text in
  the film), then the owner uploads r4.
- **Open:** the presentation films say WebCockpit too; otherwise as in
  round 3.
- **Commits:** 3a0cf362 and this one.

### 2026-11-22 — Stage 76, the balloon film, round 3 (final)

- **Done:** the owner approved round 2 with two changes: the title's third
  line and a new help text for Balloons (a product change, ec5bc166).
  Recorded again, rendered 2:57.4 with a 4K file; checked on the files
  (4K: 60.0 new pictures a second, no repeat). The files and the YouTube
  text are in the owner's Downloads.
- **Next:** the owner watches and uploads. Before that a release: the film
  shows the new help text, which is the only product change since
  origin/main at this point. Not pushed.
- **Open:** as in round 2 (presentation films' 25-picture cap, the rating
  bug, first-load hitch); balloon positions round to 0.1 px
  (`balloons.ts:227`, a rare still step, left).
- **Commits:** 69a473fe, ec5bc166, ebf3d60c, f3bda497, d8325d98 and this one.

### 2026-11-22 — Stage 77 part B, the model

- **Done (built on `stage-77b`, main merged into it):** the card's values in `CharModel`, pure
  race, age and info-answer modules, exact or band kept through a shared
  run's folding, the goblin fix for Bear and Half-elven, the fixtures'
  `light` corrected. Typecheck and 5689 unit tests pass; the owner's run
  log reads right through the model. Full e2e at 5 workers: 2026 passed,
  52 skipped, 3 failed in Firefox under load, all pass alone.
- **Next:** fast-forward main to `stage-77b` if not done (not under a
  recording from the main checkout), remove the worktree, then part C on
  the owner's go.
- **Open:** wimpy is not in GMCP: the owner chose `%y` in the poll and
  one poll at login (part C); berserk now sets it to 0 in the model;
  `runs-demo.gen.ts` drifted from its fixture.
- **Merged again (17:00):** main (stage 76 rounds 3 and 4) into the
  branch, progress.md only conflicted. One intermittent unit failure
  outside this stage, and the owner's bug on sharing a run that goes on
  (for later): both under Loose ends.
- **Commits:** 579d11cd…7f6291e7, 390d95df and this merge.

### 2026-11-22 — Stage 76, the balloon film, round 2

- **Done:** a new manuscript from the owner's review (one slow take at the
  Bree fountain, typed commands, day); rendered 2:54. The stutter's causes
  found and fixed in the recorder (ADR 0133 addendum): the encoder kept at
  most 25 pictures a second, and the screencast dropped frames; this film
  is frame-stepped. Checked on the mp4: 60.0 new pictures a second, one
  33 ms hold at 1:59.4 (round 1: 23.4, 738 longer holds).
- **Next:** the owner's review of round 2 (test guide in the stage file).
- **Open:** both presentation films have the same 25-picture cap (checked
  on their takes) until recorded again: the owner's call. The balloons'
  rating bug after login (round 1) is still open. A passenger's first-load
  hitch in the live client is unchecked.
- **Commits:** 3637a0de, b1f3f57c, 55677fa4, 69c6a510, 5529da31 and this one.

### 2026-11-22 — Stage 77 part A closed

- **Done:** the owner said yes to the five open points (Casts cycle,
  click echo, no poll while idle, the race line, `peanuts`); written into
  the stage file's decisions; ADR 0166 for the poll, clicks and race
  matching; task checklist added.
- **Next:** part B (the model), on the owner's go.
- **Open:** part C checks the narrow wrap and a non-zero ability delta;
  the other races are parked. `main` is not pushed.
- **Commits:** 1eda16c6, 446c10a9 and this one.

### 2026-11-22 — Stage 77 part A, the live run

- **Done:** the owner's run log with Rasta read into the stage file
  ("Live results"): six `carrying` words (no `light`), `race` "Orc" +
  `subrace` "Tarkhnarb Orc", `info` keeps its place in the queue but
  takes no slot and does not break a cast, the answer wraps at the
  window's width. The other races are parked, with rules that work
  without them.
- **Next:** the owner's five decisions (stage file, "Open points") and
  go, then part B.
- **Open:** fixtures with the invented `light`; `passengerOf` misses a
  bare Bear and "Half-elven" (both part B); narrow wrap and a non-zero
  ability delta unchecked (part C).
- **Commits:** this one.

### 2026-11-22 — Stage 77 part A, before the live run

- **Done:** the facts MUME's help, the Cockpit logs and the code give
  (stage file, "Part A: findings"): `change spellcasting` with five
  speeds; `info` is answered on the 250 ms pulse, not at once; the live
  test guide, its lines run through the script engine.
- **Next:** the owner's run logs, then "Live results" and the open
  points decided with the owner. Part B waits for the owner's go.
- **Open:** does `info` take a queue slot or disturb a cast; the click
  echo; the poll while idle; the race line. Plan conflicts for part C:
  the non-Latin-1 sentinel, the recorder is before the gag.
- **Commits:** this one.

### 2026-11-22 — Stage 76, the balloon film, round 1

- **Done:** manuscript `video/manuscript-balloons.md` from two rounds of
  owner questions; music in two rounds (*Into The Wilds*, Scott Buckley,
  CC BY 4.0, Content ID: credit in the description); takes and the
  `Balloons` composition; round 1 rendered (82 s).
- **Next:** the owner's review of round 1 (test guide in the stage file).
- **Open:** product bug: the balloons' rating misses the chain's earlier
  runs after a login (`notices.ts` reads the chain at `run_start` before
  the run is stored), so a session's first kills read *calibrating*.
- **Commits:** d3eae8ed, cb4dd880, 36ff7019, 25f6c21a, b7d18ceb and this one.

### 2026-11-21 … 22 — Stage 77 planned (Character pane)

- **Done:** nine mockup rounds with the owner (`notes/research/character-pane-mockups/round1…9.html`, published as artifacts). Chosen: the quiet card, a fixed left column (name, round portrait, level ring, five icons), tabs Status/Stats/Lore on the right edge, vitals in the bar under it, in Group's columns; Status from GMCP only; Stats and Lore from a hidden `info` poll; clicks send commands and the value follows GMCP. Stage file written.
- **Next:** stage 77 part A (log `carrying`, `spell-effort`, `race`/`subrace` and a sentinel `info` live), then B–G.
- **Open:** compact mode parked; spell speeds and `change spell` unconfirmed; whether clicked commands show in the game pane.
- **Commits:** the nine mockup commits (dcf40d5a…dbdf6b63) and this one.

### 2026-11-21 — Release 0.22.0 (stage 75)

- **Done:** the owner tested all eight on staging (fine; a Tarkhnarb orc
  so far) and asked for Firefox, then a release. Firefox software
  compositing 40–45 → 60 fps with no change of look (the balloon layers
  `position: fixed`, ADR 0159 round 3); the IM Fell faces renamed WCB
  Engraved (Reserved Font Names; only the name table). Full e2e 2027
  passed, 2 Firefox tests failed under load and passed 3/3 alone. Merged,
  version 0.22.0, tag `v0.22.0`; deploy green, `test:prod` 36/36 on
  mumecockpit.com.
- **Next:** the owner's real kills with other races (Zaugurz, Black
  Númenórean, Beorning: their race strings unknown); whether Balloons
  should be on by default.
- **Open:** `script-code-editor.spec.ts:312` (Firefox) failed under load
  in two full runs, passes alone.
- **Commits:** the merge and this one.

### 2026-11-21 — Stage 75: all eight passengers on staging

- **Done:** the owner approved the dwarf ("Det ser bra ut"). The seven
  others ported in parallel, each look-checked against the mockup (equal
  heights, 0.10–0.13 % pixels; death's 0.5 px offset is the mockup
  sheet's centring). Integration: a lazy chunk each (16–20 kB gzip),
  the soft filter a rig option, the stage 69 goblin, raster skin, plank
  and `public/balloons/` removed, e2e for all eight and the race.
  `/code-review high`: 2 important (reduced motion read once; the load
  queue lost a notice after a throw) and 4 nits, all fixed. Full e2e
  2026 passed, 3 unrelated failed under load and passed 3/3 alone;
  staging deployed, `test:prod csp` 22/22 there.
- **Next:** the owner's test (stage file, "Test guide, all eight");
  merge and release only on his word.
- **Open:** Firefox software compositing ~45 fps while one arrives
  (the owner's call); IM Fell English's Reserved Font Names before
  release; an e2e run rewrites `docs/stages/img` (restore before commits).
- **Commits:** branch e39be46a..(the test guide); main: this one.

### 2026-11-21 — Stage 75: the dwarf proof on staging

- **Done:** resumed on the owner's word. The owner's answers: the sign
  text as in the mockup ("1,900 xp", " · "); READ_EXTEND 0.7 s (decided).
  Burn and race unit tests, race and sky per balloon, `#weather balloon
  as` / `race`, e2e for the rig, a balloon step in the CSP walk, ADR 0159
  round 3. Look check: the port matches the mockup (0.2–0.5 % of pixels,
  sub-pixel text). Gzip: dwarf 19.8 kB, rig 9.3 kB; fonts 237 kB, lazy.
  Unit 5,641 green; full e2e 2023 passed, 2 phone tests failed under load
  and passed 6/6 alone; deployed to staging, `test:prod csp` 22/22 there.
- **Next:** the owner's verdict on the dwarf (stage file, "Test guide,
  the dwarf"); then the seven others, the removals, review, release only
  on his word.
- **Open:** Firefox with software compositing ~45 fps while a dwarf
  arrives (rotation inside a moving element; Chromium 60): the owner's
  call. IM Fell English's Reserved Font Names before release.
- **Commits:** branch 8f248446..63f08cb6 and the test guide; main: this one.

### 2026-11-21 — Stage 75: balloon passengers, started and paused

- **Done:** CSP check: the mockup's techniques pass the enforced policy;
  only its Google Fonts are refused, so six Latin faces (Cinzel 500,
  Cormorant Garamond 600 and 600 italic, IM Fell English, its italic and
  SC) are bundled and loaded by FontFace from the balloons chunk only.
  Decided: CSS `zoom` for the sign's 85 % with a `transform` fallback.
  On branch `stage-75-balloon-passengers` (worktree
  `../webcockpit-s75`, not merged, not deployed): `rig.ts`,
  `passengers/dwarf.ts`, `burn` and the leading burner, `READ_S` 3 s,
  the 204 × 363 size, `passenger.ts`, `rest()` for distant balloons.
  Typecheck and unit suite green; never run in a browser.
- **Paused** on the owner's word (wait for more use before building on).
- **Next:** resume from the stage file's task list (branch): burn and
  race unit tests, the controller's race and sky, `#weather balloon as`
  / `race`, the look check against the mockup, gzip sizes, `#perf`, the
  e2e spec (still expects the old plank: fails), the ADR addendum; then
  the dwarf on staging for the owner's verdict.
- **Open:** IM Fell English declares Reserved Font Names; check before
  release whether the subsets need renaming. The sign text now follows
  the mockup ("1,900 xp", names joined with " · ") and the joined-kill
  extension is still 1.2 s (mockup 0.7 s): confirm with the owner.
- **Commits:** branch 824c6600, b4327f97, af5857c1; main: this one.

### 2026-11-21 — Stage 69: balloon notices, look round 5, the shared rig (mockup)

- **Done:** design only. The round 5 stage (`notes/research/balloons/round5/`):
  `fly` drives `burn` from the path 650 ms ahead, with a blast about 1 s
  before the leave (`trace.mjs` prints the flight as numbers; Chromium
  and Firefox: flame low about 1 s before the stop, roaring 0.8 s
  before the leave, no long frames). `rig.js` is the shared rig as code
  (`Rig.create(ctx, spec)`: envelope by condition, long ropes, burner
  hung under the mouth, flame behind the front lip, sign on two chains).
  `skins/dwarf.js` is the dwarf on it: smaller head, armour, a forge-pot
  burner with bellows, envelopes from a patched scrap bag to cloth of
  gold with a crown.
- **Owner's verdict on the dwarf (same day):** good, with four changes,
  all made: no bellows at the burner; a shorter arm with the gem on
  superb; level up and death with the helm off the whole time, held at
  the chest; on death he weeps, tears running the whole time.
  Second pass: the gem arm moves half as much on superb; the tears are
  paler, more see-through and run at half the speed.
- **The dwarf approved ("kör på"); the seven others drawn**, one
  subagent each on `rig.js` (which first got a height fit: every sign
  ends at or above 363 px): `skins/elf.js`, `human.js`, `hobbit.js`,
  `troll.js`, `goblin.js`, `orc.js`, `numenorean.js`. All eight run
  without page errors or rig warnings; flights traced in Chromium and
  Firefox without long frames. Looked at as night sheets only by the
  main session.
- **Owner's verdict on the eight (same day):** dwarf, goblin and orc
  OK; the troll not mentioned. Made: the elf's holding arm as a short
  forearm from inside the cloak, nothing held on unrated, hood and lit
  eyes on player kill; the woman smiles on great, laughs on superb with
  a wine cup (no horn), the garland on level up; the hobbit with both
  hands on the rim on unrated, beer, pie and a smoking pipe on superb,
  a helm on player kill; the Númenórean's palm flame from spark to
  blaze and a smile to a laugh over good, great, superb. **The deep
  car:** every car runs down behind its sign to `K.BD` (322), no bottom
  shown, the sign's cords on a lower band (`rig.js` checklist point 9).
- **Third verdict:** the troll OK; the goblin flies for an unknown
  race (decided). The signs rehung on all eight: shown at 85 %
  (`K.SS`, CSS `zoom`: Firefox 126+; real sizes in the build), cords
  about 45 px from just under the rim, straight down, `K.SY` 300,
  `K.BD` 326, the sign's own swing about halved. Smallest text 10.2 px.
- **Approved for building ("Godkänt, bygg så").** The owner's answers:
  the passenger by race only, no setting; a Beorning gets the human
  woman; tolerant race matching with a test command (only `Man` /
  `Dunadan` and `Elf` / `Noldo` are recorded); the image variant and
  the old goblin are removed; off by default and desktop only, as today.
- **Next:** stage 75, the build (`docs/stages/75-balloon-passengers.md`:
  plan, tasks, known weak spots, test guide draft). Start with the CSP
  check and the dwarf as the proof.
- **Open:** on a tightened sign (four kills, achievement) the text sits
  tight against the frame in several skins; skin-local copies of the
  rig's filter (elf, human, hobbit) should move into `rig.js`; the
  hobbit's rocket burst is borderline against rule 4; the visible flame is short (24 px between pot and mouth);
  the beard hides the breastplate; overcast and reduced motion not looked
  at; the pipe's smoke rings on good are borderline against rule 4.
- **Commits:** this one.

### 2026-11-21 — Stage 69: balloon notices, verdict on round 4 and the brief for round 5

- **Done:** no new mockups. The owner's verdict on round 4 and the plan
  are written down in `notes/research/balloons/round5-brief.md`. The
  concept is settled: a passenger in a balloon with a hung sign, and the
  passenger is the race the player plays (elf woman, dwarf, human
  woman, hobbit, troll, goblin for the Tarkhnarb orc, orc for the
  Zaugurz orc, Black Númenórean; from `Char.StatusVars`). All eight in
  the dwarf's engraved style, a sign per people, the rig at most 10 %
  taller. The
  envelope carries the rating, patched and saggy up to new and ornate,
  with ornament by people. Out: costumes, blowers, floating effects,
  the flame in front of the envelope.
- **Next:** round 5, design only: a revised look for each of the eight
  passengers, shared rig first (the dwarf). Building comes in the session after.
- **Open:** the passenger for an unknown race (assumed: the goblin).
  Six commits on main are not pushed.
- **Commits:** `19c8602a`, `30b382d2`, `573b5285`.

### 2026-11-21 — Stage 69: balloon notices, look round 4 (mockups)

- **Done:** the owner's verdict on round 3: the original goblin in a
  balloon is the best concept; he liked the warden dwarf's drawing and
  its living eyes, not its scene or its slate; the round 2 balloon was
  poorly animated; the rating steps must differ drastically (a party hat
  on superb); the sign must look hung from the basket; half the readable
  time. Seven balloon skins on a stage with a 3 s readable time
  (`notes/research/balloons/round4/`, published artifact, `local.html`):
  goblin as a tinted engraving with props; goblin whose envelope shows
  the rating, with a banner that unrolls; goblin in a costume per
  outcome, storybook look; the warden dwarf in a leather balloon; a
  hobbit; an orc; a troll too big for the basket. Every sign hangs on
  two ropes or chains redrawn each frame; faces blink and glance; the
  flame follows the climb. A usage limit stopped all seven subagents
  once; they were resumed. Nothing under `src/` changed.
- **Next:** the owner picks; then the chosen skin is built against
  `skin.ts` (a taller rig than today's 330 px plan, and the two-rope
  sign instead of the shared plank: an ADR 0159 addendum), and the
  readable time halved in `flight.ts`.
- **Open:** motion was judged from still series, not watched; skins
  are 60–80 KB of generated SVG each; envelopes are squat to fit 350 px;
  three balloons at once overlap in the lane; reduced motion untested
  in most.
- **Commits:** this one.

### 2026-11-20 — Stage 69: balloon notices, look round 3 (mockups)

- **Done:** the owner's verdict on round 2: the stars are best, none is
  perfect; a notice need not fly away (his ideas: somebody who looks up
  and ducks down, something lowered from the top). Five new skins on the
  same stage, each by a subagent with screenshots:
  `notes/research/balloons/round3/` (published artifact; `local.html`
  from disk). 1 The Gatewarden (a dwarf peers over the prompt's edge with
  a chalk slate), 2 Attercop (a spider lowers the kill in silk with a
  tag), 3 The Shadow Play (a lit screen, cut-paper puppets act the kill),
  4 The Cards (a woodcut fortune card is dealt and turned), 5 The
  Astrolabe (a brass instrument, the pointer reads the rating); the
  round 2 stars as a sixth tab. Nothing under `src/` changed.
- **Next:** the owner picks; the chosen one is refined, then built (none
  of these flies: a new notice kind beside `flight.ts`, an ADR 0159
  addendum).
- **Open:** the warden's level-up arm is clumsy and its skin puts
  fingers in a layer over the prompt; the puppet heap of four kills is a
  tangle; the astrolabe's limb words are too small to read; reduced
  motion little tested.
- **Commits:** this one.

### 2026-11-20 — Stage 69: balloon notices, look round 2 (mockups)

- **Done:** the owner's own generated images did not work out; he asked
  for five new directions, less childish (Tolkien and Pratchett, not a
  children's mobile game). A test stage with five skins, each drawn by a
  subagent and checked by screenshots:
  `notes/research/balloons/round2/` (`index.html` as the published
  artifact, `local.html` to open from disk, `shot.mjs` for screenshots).
  1 The Auditor (a goblin clerk in a patched balloon, a ledger entry),
  2 The Raven (a scroll with a wax seal), 3 The Lantern (a lit paper sky
  lantern), 4 Written in the Stars (a constellation with an atlas label,
  an ink form by day), 5 The Chronicle (a vellum leaf written as you
  watch). Nothing under `src/` changed.
- **Next:** the owner picks a direction (or a mix) in the browser; then
  the chosen one is refined and built as a skin (`skin.ts`; 4 and 5 do
  not fly, so they need more than a skin: an ADR 0159 addendum).
- **Open:** the goblin's face is small (subtle moods read alike); the
  raven is a blue line drawing at night; the lantern is squat; the
  four-kill sheaf of 4 is cluttered; reduced motion little tested.
- **Commits:** this one.

### 2026-11-20 — Release 0.21.2: the demo video linked

- **Done:** the owner asked where to share MUME Cockpit (Reddit, Discord,
  YouTube advice in chat), then for the demo video to be linked. About's
  intro ends with the video (youtu.be added to the About links); the
  README has the demo and play links under the hero and a new At a
  glance list. README otherwise checked: current with 0.21.1.
- **Tests:** unit 5631 pass; e2e about.spec 8 pass.
- **Production:** deploy run 44811706483 green; `test:prod` 36/36 on
  mumecockpit.com; release.json 0.21.2, the video link in the live bundle.
- **Open:** naming. README says WebCockpit, the Discord posts and the
  domain say MUME Cockpit (the terminal client's name); owner to decide.
- **Commits:** faa09e5c, e09c96c1, the release commit.

### 2026-11-19 — Release 0.21.1: About and /privacy reviewed

- **Done:** the owner asked for a review of About (What the site knows
  before Licence) and then of /privacy; two before/after proposals as
  artifacts, approved as a whole ("Kör på alla förslag och publicera").
  About: new order, Account and settings, Community row, "your MUME
  account", no more "only in this browser". /privacy: runs in Accounts,
  what a deletion leaves, the preview picture, the Discord posts, Delete
  account under Removing it; dates 19 November. THIRD_PARTY_NOTICES: five
  CodeMirror packages added. Released with the fog fix as 0.21.1.
- **Tests:** unit 5631 pass; e2e of About, /privacy, credits, watch page
  and the phone's About 144 pass.
- **Production:** deploy run 44609640326 green; `test:prod` 36/36 on
  mumecockpit.com; the new About text is in the live bundle.
- **Next:** stage 70's polish (as before).
- **After:** README brought up to date the same way (3be749b7); ADR 0132
  addendum for About's new order (6dcd83ab).
- **Commits:** 6a051a69, b2f68c07, 6a41cfc7, 3be749b7, 6dcd83ab, this one.

### 2026-11-19 — Stage 70: film 2, rounds 2 and 3

- **Done:** the owner's round-2 items (fog streaks, Group docked at its
  height, no Statistics, the tablet zoomed with the lens by touch, no phone
  landscape, a camera move back to the monitor, Mercenaries cost/autopay in
  Scripts, an account caption instead of the phone shot, export edits before
  Share) and round 3 (Comm reply to Eilwen, no "east east" echo, Profile
  without the Editor, quicker Mercenaries, the comment, the title "The wolf
  fur hunt", the big play button, a 7.5 s dawn). Every take re-recorded on
  0.21.0. Still 5:29.67, ending with the music.
- **Fix in the app:** fog streaks on the right edge at an odd canvas width
  (the engine cleared its half-size cache half a column short).
- **Next:** the owner's verdict on the round 3 demo; the master
  (`out/webcockpit-film2-*`: master .mov, HEVC, 4K YouTube, H.264) rendered after round 3 (a reboot killed the
  round-2 4K step). Test guide 70d.
- **Open:** "Loading the log" shows about 2 s on the watch page; the
  spotlight runs 10 s (12 s asked in round 1).
- **Commits:** 4e626c52…dfdc547e and this one.

### 2026-11-19 — Release 0.21.0 (stage 74)

- **Done:** the owner tried round 3 on computer and phone ("vi kör på
  detta") and asked for the release. Version 0.21.0, tag `v0.21.0`.
  The deploy failed twice on the runner (Ubuntu's package server, in
  `playwright install --with-deps`), green on the third run; `test:prod`
  36/36 on mumecockpit.com.
- **Next:** stage 70's polish. Loose from stage 74: Scripts' syntax
  check a moment after the page shows; the three proposals in the stage
  file; `phone-own-keyboard-editors.spec.ts:218` and
  `profile-place.spec.ts:444` flaky on main.
- **Commits:** this one.

### 2026-11-19 — Stage 74 round 3: one clock for every morph

- **Done:** the owner after round 2: the quick transition is the better
  one; the same everywhere. `MOTION.clock` (140 + 380 + 220 ms) for every
  pair, the CSS on the same numbers, hold slack 400 ms (ADR 0165
  addendum). Merged, on staging.
- **Next:** the owner's test (stage file, "Test guide, round 3"), then a
  release on his word.
- **Open:** Scripts' syntax check is a 100-160 ms task (throttled phone)
  a moment after the page shows; a large monitor may want 460-480 ms;
  `profile-place.spec.ts:444` flaky in Firefox on main.
- **Commits:** fa867abb, b9c9dc3e and this one.

### 2026-11-19 — Stage 74 round 2: the menu morphs to a normal box

- **Done:** the owner on staging: the changes feel good; fullscreen and
  a turn tried on phone and iPad. His wish: Profile and the account
  pages open softly too. Built: menu <-> normal/tall is a `swap` (140 +
  380 + 220 ms), the wordmark on the flight's clock, a flight follows a
  box that grows after mount (ADR 0165). Merged, on staging.
- **Next:** the owner's test (stage file, "Test guide, round 2"), then a
  release on his word. Stage 70's polish still waits.
- **Open:** as below; proposal 1 (one-layer swaps) explained, undecided.
- **Commits:** 5ddaefb5…d9dff9a9 and this one.

### 2026-11-19 — Stage 74: smooth transitions

- **Done:** owner report (a blink into and out of a log; choppy page
  transitions, the phone's first About above all). Part A: the watch
  page as a frame on the start surface from the Community and Published
  runs, `pushState` address, one way back (ADR 0163). Part B: a
  transition bench; the proxy in transform/opacity pieces on phones and
  tablets, laid out on desktops (`?morph=` to compare); Scripts' syntax
  check after the page settles (ADR 0164). Two worktree agents, merged.
- **Next:** the owner's test (the stage file's guide); step 3 decides
  whether the pieces stay. Then a release on his word. Stage 70's polish
  is still waiting.
- **Open:** nothing measured on a real phone; WebKit not run; fullscreen
  and a turn on a tablet in an embedded log untested on devices; three
  proposals in the stage file (one-layer swaps, Enter MUME's sweep,
  warming text layout).
  Full e2e: 1997 passed; `phone-own-keyboard-editors.spec.ts:218` (a
  completion taken with Tab on our keys) fails 3 of 4 alone, before this
  stage too.
- **Commits:** 68327fe4…fc38d075 and this one.

### 2026-11-18 — Fix: a bare watch link's Back goes to the Community

- **Done:** owner report: a run opened from a bare link (the Discord
  post's `/r/<id>`) had Back go to the start page. `backTarget` now
  defaults to `community` (only `?from=account|published` differ);
  `<base>?community` already falls back to the menu where the Community
  is not allowed. Unit tests and the watch/community e2e specs pass.
- **Next:** unchanged (stage 70 polish).
- **Commits:** this one.

### 2026-11-18 (close) — Stage 70: round 1 seen, session closed

- **Done:** the owner saw round 1 (5:29.67, ends with the music): "ganska
  bra". He wants no full-quality master or 4K for now.
- **Next:** a new session to polish film 2, starting from the stage file's
  "Where to start next session".
- **Open:** see the stage file (the Group strip's third row, loading
  flashes, no stars or comments on the real log).
- **Commits:** this one.

### 2026-11-18 — Stage 70: film 2, owner round 1 on the full draft

- **Done:** all eleven items: act 0 on the cloud fakes, Group pre-set,
  Paper/Teal/Black, Timers without time text, Group docked above the
  map (borderless, clear, a slim strip) carried through every take, the
  phone strip made smaller, Mercenaries with Tod (staged) and the cost by
  the pane, no dock demo, a longer spotlight; the film ends with the music
  (5:29.67, no loop). Every take re-recorded on main at 0.20.1, community
  re-captured (unchanged counts). ADR 0133 addendum.
- **Next:** the owner's view (test guide 70b, round 1).
- **Open:** the look buttons' pointer press sometimes needs a direct
  click (checked in the take); the account reload and the log player
  still show their app loading for a moment.
- **Commits:** 9e933cce…, and this one.

### 2026-11-18 — Stage 73: the shared replay, round 2, on staging

- **Done:** the owner's 13 points (desktop lens without keys, drag to move, four zoom dots, Panes popup back; the map outside the lens; phone/tablet floating box, no fight card, larger lens, iPad turn; the poster; Back straight to the Community; Desert for shared runs). Five parallel agent branches (A–E) merged on `stage-73`, then `main`. ADR 0160 addenda A/B, 0155 and 0154 addenda, ADR 0162 (the poster).
- **Decided:** the map always follows (no pan); the wheel steps the dots; the poster also in the exported file; Desert is swapped in by the watch page at view time (embedding it measured +2.9 MB per link: dropped).
- **Checks:** unit 5594 passed; full e2e alone 1959 passed, 3 failed (6/6 alone: load); review: four small findings fixed. Staging deploy run 44332944655, `test:prod` 36/36 on staging.
- **Open:** the iPad fix untested on a device; the poster's date is the recording's, the band's the publication's; on a phone upright the watch page's band pushes the poster's foot below the fold.
- **Round 1 (owner, on staging):** the map bug gone in Firefox; the lens's wheel no longer moves the log (it bubbled to the player's pause cursor); no header row on phone/tablet; the poster: three mockups, the owner picked glass with the title card's type, the publication's title and description, white, edge to edge, the control box hidden under it. Staging run 44356590248, `test:prod` 36/36.
- **Round 2 (owner):** a shared run on a phone opens with the Small font; the player a third lower upright. Released 0.20.0 on his word (deploy run 44359639115, `test:prod` 36/36 on mumecockpit.com).
- **Round 3 (owner's iPad, after 0.20.0):** turning in fullscreen left black areas sized from the other orientation. Fixed on emulation (the cockpit lays out again when the orientation catches up; the watch page's root no longer follows a stale measured viewport; both windows re-measure after each event; a relayout after leaving fullscreen) with `?fsdebug` for a readout on the device. Staging run 44369621496, `test:prod` 36/36; phone e2e 617/617. Not released: waits for the owner's iPad check. The owner's readout showed the cause is WebKit's: after a turn in the iframe's element fullscreen the page viewport shrinks ~136 pt and sits at the screen's foot. Three modes to try on the iPad (`?fsmode=frame|page|fill`, default `frame`), staging run 44373875165, `test:prod` 36/36. The owner: only Chrome was ever broken; `fill` works there, Safari fine on staging. Chrome on iOS takes the fill; released 0.20.1 (deploy run 44381996392, `test:prod` 36/36 on mumecockpit.com).

### 2026-11-18 — Stage 72: Hall of Fame logs in Discord #log-status

- **Done:** Nazgum made a webhook for MUME's `#log-status`. The owner picked: name "MUME Cockpit" with our logo; only new logs (the one listed today posted by hand); a post is deleted when its log leaves the Hall of Fame; tested against a fake Discord only. Built by an agent (`worker/discord.ts`, migration 0008, flag `discord` off everywhere, secret `DISCORD_WEBHOOK_URL`; ADR 0161), reviewed, merged. Unit 5557 passed, typecheck green.
- **Staging:** deploy run 44205436304 (migration 0008); `test:prod` 36/36 on staging.
- **Released** 0.19.0 on the owner's word (deploy run 44206370284; `test:prod` 36/36 on mumecockpit.com). Secret set in production (checked with a read-only GET first), flag `discord` turned on straight in D1 (so not in the admin's audit log), "Moria e-gate battle" queued by hand and posted at the 01:30 tick (message 1572408625144664125); cut-off stored.
- **Owner:** the post looks OK; stage 72 done.
- **Open:** `https\://` escaping not seen in real Discord; an edited title does not update the post.

### 2026-11-18 — Stage 71: the shared replay with the lens, on staging

- **Done:** the owner's direction and three picks recorded; built by an
  agent (ADR 0160), merged; the owner's round 1 from the screenshots (keys
  set into the ring, 44 px; Group and Timers the same height with a row
  of air between and under the lens). Full e2e alone at 5 workers 1934
  passed, 1 failed (`phone-player-layout` 320 × 568, 14/14 rerun alone:
  load); staging deploy; `test:prod` 36/36 on staging.
- **Fixed:** `worker/test/stats.test.ts`'s scheduled-handler test hung
  since the flag `mume` (on by default) made it fetch MUME; it runs with
  the flag off. It had stopped the staging build.
- **Released** as 0.18.0 on the owner's word after his quick test on
  staging ("Ser bra ut"). Published runs follow at once (the frame plays
  them with the site's runtime).
- **Commits:** f2be0f7a, 4f6a56fa…60e449d9, ae249819, 3af0e234, 0d80ef8f.

### 2026-11-18 — Stage 70: film 2, acts 5–8

- **Done:** community re-captured (still 1 listed run, 0 stars, 0
  comments, 2 notes, empty Hall of Fame); take `film2-b` (acts 5–8, one
  desktop take) and `film2-phone` (act 6's phone shot); `Film2` holds
  acts 0–8 (5:58), rendered to `video/out/film2-draft.mp4` and
  `film2-draft-small.mp4`. ADR 0133 addendum.
- **Next:** the owner's view (test guide 70b), above all where to cut
  to reach about 5:20.
- **Open:** the link field's address is rewritten on the page
  (dev server → mumecockpit.com); the phone's runs are restored, not
  synced; acts 0's start menu lacks the cloud rows that act 6's shows.
- **Commits:** 952ac14e…, and this one.

### 2026-11-17 — Stage 71: the shared replay with the lens (A–D)

- **Done:** every shared run (watch page frame, exported HTML) plays with the map lens (ADR 0160). Phone/tablet: the replay runtime decides the device flags and mounts the phone layer (lens with panes and fullscreen keys, no Comm; strip Group/Timers, off at start; bar without Fullscreen and Panes). Desktop: a new desk lens in the phone lens's look (Group, fullscreen, Timers, move keys; pan, wheel zoom, follow key and double click; rim resize); Group and Timers float at the bottom right, off at start; box without Panes. Map worker `follow` message.
- **Tests:** typecheck clean; unit 5527 passed (2 skipped); e2e of the touched areas (watch, replay, viewer, player, spotlights, map, phone watch/player/map specs; 3 workers) 285 passed, 1 skipped, 0 failed.
- **Next:** staging and the owner's test (stage file's test guide).
- **Open:** the replay runtime is ~17 % larger (it carries the phone layer); desktop lens zoom resets after a backward seek.
- **Commits:** 4f6a56fa…, on branch `stage-71-shared-replay-lens` (not merged).

### 2026-11-17 — Discord post for 0.9.0 → 0.17.2

- **Done:** the release post text (in chat, owner's edits: no balloons) and four 3200×1800 shots, reproducible as `discord3-community`, `discord3-watch`, `discord3-history`, `discord3-account` in `scripts/screenshots.ts` (cloud fakes as routes, `scripts/lib/cloud-fakes.ts`).
- **Found, not fixed:** the watch page's replay header line is drawn over the first row of game text and the map's top labels; the Diary writes MUME's `*Name*` asterisks into the prose; the e2e fake `/api/community` lacks the five-vote floor; login reload drops other query parameters.
- **Commits:** e1637cd1 and this one.

### 2026-11-17 — Hall of Fame logs in Discord's #log-status (investigation)

- **Done:** investigated how Elvenrunes logs reach MUME's Discord `#log-status` (likely a webhook from elvenrunes; unconfirmed) and how ours could join (webhook or a feed). Notes in `notes/research/discord-log-status.md`. Owner's scope: every listed Hall of Fame log goes in the flow. Nothing built.
- **Next:** the owner has written to Nazgum; act on the answer (webhook: post per listed log after its preview PNG; polling: a stable `/api/feed.json` / `/feed.xml`).
- **Commits:** this one.

### 2026-11-17 — The Hall of Fame's five-vote floor

- **Done:** the owner's rule: a log enters the Hall of Fame only with at least five votes (`HALL_OF_FAME_MIN_VOTES`, `GET /api/community`; all votes, not only ranking ones; the gallery's sorts unchanged). The Hall of Fame's texts say so. ADR 0155 addendum. Worker tests 387/387, community e2e 49/49.
- **Released** as 0.17.2 on the owner's word (deploy run 44157889005, `test:prod` 36/36; the live Hall of Fame is empty, as it should be). Next: the owner sees his log leave the Hall of Fame until it has five votes.
- **Commits:** this one.

### 2026-11-17 — Share on the watch page

- **Done:** the owner missed a Share button on the community's watch page. `Share` (S) in the band beside Report: the run's own link `<origin>/r/<id>` (no `?from=`), the share sheet on a touch device that has one, else the clipboard with "Link copied." Public view only (not the sender's hidden run, not `?admin`). E2e test added; watch-page specs green (desktop and phone).
- **Released** as 0.17.1 on the owner's word (deploy run 44154516516, `test:prod` 36/36). Next: the owner tries it on the live site.
- **Commits:** this one.

### 2026-11-17 — Stage 69 round 2 and release 0.17.0

- **Owner's feedback on staging:** desktop only (correct as seen); add
  level up, death, achievement; a slow, gradual balloon motion, readable
  near the bottom, varied shrinking on departure; always behind panes.
- **Done:** all of it by a worktree agent (ADR 0159 addendum; velocity
  continuity tested over all phase boundaries; e2e hit-tests behind docked
  and floating panes). Merged as fe98d570.
- **Checks:** full e2e alone at 5 workers 1 928 passed, 2 failed under load
  (both pass alone); released 0.17.0 on the owner's word (deploy run 44149495291;
  `test:prod` 36/36 on mumecockpit.com, the first run right after the
  deploy had 2 site-root failures that passed on the rerun).
- **Next:** balloons rest until the owner brings images; then flight and
  timing details. Open: on wide layouts the drift can go behind the right
  panes (hidden); arrival ~7 s at 1080 px (`V_ARRIVE`).

### 2026-11-17 — Stage 69, balloon notices

- **Done:** the owner's idea as a prototype artifact
  (`notes/research/balloons/prototype-v1.html`), then the stage built by a
  worktree agent: kill feed with the Statistics rating and merged signs,
  flight phases with varied leave paths and shrinking, the sky lane right of
  the text on wide screens, front/sky layers, the skin interface with the
  SVG goblin and a WebP image contract (ADR 0159, `public/balloons/README.md`),
  `#weather balloon …`, the switch off by default.
- **Checks:** unit 5 119 passed (watch-page timed out once while e2e ran,
  passes alone); full e2e alone at 5 workers 1 924 passed, 51 skipped;
  staging deploy run 44136222583; `test:prod` 36/36 on staging.
- **Next:** the owner's test on staging; his images from an image generator
  (brief given in chat, contract in ADR 0159).
- **Open:** opaque panes hide distant balloons; replays also send balloons;
  the raster skin not yet seen with real images; blink/wave hooks only.
- **Commits:** 15ff5900, 6a7b7e90…d6b9ed8c, merge 8a2486b2, and this one.

### 2026-11-17 — Clean-up pass: loose ends and the `mume` flag

- **Done:** stale stage statuses closed (8, 28, 29, 33, 49, 50, 52, 53);
  a "Loose ends" list in this file; stage 65's MUME boxes checked on
  staging (10 + 10 warlords, players); the server flag `mume` (default on,
  an emergency brake for the cron's fetch and the boxes; ADR 0155
  addendum); `/privacy` says comments and runes are public with the
  account name (dated 17 November). Typecheck, unit 5 481 passed.
- **Staging:** the owner pushed and dispatched the deploy (run
  44106949463, success); `/api/config` has `mume`; `test:prod` 36/36
  against staging. Production untouched. `test:prod` against production fails on
  the flag list until the next release carries `mume`.
- **Owner's test of 0.16.0:** fine except: Random Runes must stay
  forever (built: no 30-day prune, the board the newest 50; ADR 0155
  addendum, `/privacy`); iPad "Command" clipped after erasing (built: the
  placeholder drawn by us; not reproducible without WebKit, the owner
  checks on the iPad); Discord's image click opens a viewer (Discord's
  own behaviour, left as is). Merged to main, unit 5 482, e2e of both.
- **Released 0.16.1** on the owner's word after his iPad check on staging
  (staging run 44117546064; release run 44119321214); `test:prod` 36/36
  on mumecockpit.com; `mume` on, `gallery`/`runes` still off.
- **Owner, after 0.16.1:** the report mail arrives; /admin "ok for now";
  iOS fullscreen with the keyboard up does not hold, left as is.
- **Next:** the owner opens `gallery`/`runes` from /admin when he wants;
  the Loose ends as a polish stage.
- **Commits:** 9ab631f5 … f4a80919 (`v0.16.1`), and this one.

### 2026-11-17 — Stage 70: presentation film 2 started

- **Done:** the stage file and manuscript draft 1 (`video/manuscript-2.md`,
  nine acts, ~5:15, Sunset Plains for now with no beat lock); the owner's
  decisions (no balloons, simulated Comm, real community content). The real
  community content is captured from mumecockpit.com and served through
  the fakes. The device-transition prototype is rendered
  (`video/out/devices-proto.mp4`).
- **Then:** the prototype approved after round 1 (one device live at a time,
  the landscape tablet, the phone's Messages, panes and turn); manuscript
  draft 2 (the device act moves to act 4, after the wolves); acts 0–4
  built as `Film2` (`video/out/film2-draft.mp4`, 2:57), act 3 runs into
  act 4 without a cut.
- **Next:** the owner's view of the first half, then acts 5–8.
- **Open:** no stars or comments in production yet (act 7); a share on
  camera adds a second log.
- **Commits:** 5cc7c0bb, ee80685c, 310df3a4, d5bb3a3b, 4492fde3, 56f1425d,
  4b41824a and this one.

### 2026-11-17 — Stage 68: the owner's four points

- **Done:** sunlight dawn+1 to dusk everywhere (ADR 0093); Comm scroll fix
  and private chats with only talk to you, questions/socials on in Public
  (settings v7; ADR 0052, 0134); tablet landscape keyboard (ADR 0140);
  link previews with og tags and a drawn image (ADR 0158). Full e2e 1915
  passed. Released 0.16.0 on the owner's word (he tests afterwards);
  `test:prod` 36/36 on mumecockpit.com. Preview logo 192 px.
- **Next:** the owner's test in production (`docs/stages/68-owner-fixes.md`).
- **Open:** whether Discord unfurls on staging behind `noindex`; emote-at-you
  is a heuristic.

### 2026-11-16 — Stage 58 part D: GitHub Pages retired

- Removed `pages.yml`, `build:pages`/`--pages`, the static server's `pages` profile, `WC_PROD_PROFILE` and `tests/e2e-prod/profile.ts`; comments and spec §1.5/§7.12 no longer name Pages as a host; ADR 0028 superseded; ADR 0144 addendum (rollback is now on the Worker).
- There never was a Cloudflare Pages project (`wrangler pages project list` empty); the old host was GitHub Pages, still published with the domain.
- Checks: typecheck, unit 5454, `build:site --skip-live` (smoke 36/36); staging deploy run 43970978853 (a71de9b); `test:prod` 36/36 on staging.mumecockpit.com. No release (comments only in the app).
- The owner did the GitHub clicks (custom domain removed, site unpublished, `github-pages` environment deleted); checked read-only: old Pages URL 404, no environments. Stage 58 done.
- Commits: a4bc39a, a71de9b, plus this one.

### 2026-11-16 (release) — Stage 66 released as 0.15.0

- On the owner's word ("Vi nöjer oss så här. Publicera detta som en ny version."), without his own test on staging.
- Tag `v0.15.0`; deploy run 43968276609: the first attempt stopped in `build:site` (worker `stats.test.ts` "the scheduled handler runs the cron" past 5 s on the runner; 0.7 s locally), nothing deployed; rerun green, 0007 applied; `test:prod` 36/36 on mumecockpit.com. That test now has a 30 s timeout.
- Open for the owner: a look at /admin in production; optional S1 (admin host) and S8 (Access per environment); opening `gallery`/`runes` (stage 65).

### 2026-11-16 (late night) — Stage 66: the admin panel, on staging

- **Planned:** `docs/stages/66-admin-panel.md`, ADR 0157 (views by hash, SVG graphs of the page's own, the API, roll-up metrics with a backfill, a sealed append-only audit log, the deletion guard test, the Access walk); the contract on main before the agents.
- **Owner:** round 14 (artifact 9yMSTQ4zgef5q1deSduTFC): 1b side bar, 2b grid of small graphs, 3a clean-up per account, 4b default limits from /admin too.
- **Built** by agents in worktrees: B Worker (migration 0007, panel endpoints, default limits, graph metrics, the seal; two deletion gaps fixed: `session_end`, `pub_view`), C1 the page's shell and views, C2 the graphs.
- **Review:** security (no high/medium; S2–S7, S9, S11 fixed, S10 accepted, S1/S8 open for the owner) and `/code-review` high CR1–CR8, all fixed with tests.
- **Checks:** unit 5 454; full e2e 1 892 passed, 4 under load passed alone 12/12; entry 31.36 kB (no client change); bench key → send 0.04 ms; `test:sync-worker` 6/6.
- **Staging:** run 43966514559, 0007 applied; `test:prod` 36/36 against staging; production untouched, no tag.
- **Next:** the owner's test (stage file, "Waiting for the owner"); release 0.15.0 only on his word.

### 2026-11-16 (release) — Stage 65 released as 0.14.0

- On the owner's word: version 0.14.0 tagged and pushed; deploy (migration 0006, the Worker, the site) and Pages green; `test:prod` 36/36 on mumecockpit.com.
- `gallery` and `runes` stay off in production: opening is the owner's own step (/admin → Flags).

### 2026-11-16 (late) — Stage 65: the owner's feedback, round 3

- Map pinch-zoom by touch (the watch page's frame took a finger as a mouse; the lens gets pinch steps; ADR 0156); Back inside the window in every mode and on every start-menu page incl. the run log player (`back-placement.spec.ts`, ten modes); the Community's list rule and Log of the day on one line.
- Also fixed: the Spotlights viewer's player blocked the run log after a History tab change ("Another player is open").
- Checks: unit 5 354; full e2e 1 893 passed, 1 failed (passed alone 5/5); entry chunk 31 362; `test:sync-worker` 6/6; staging deployed, `test:prod` 36/36.
- Next: the owner's look (test guide 22–24); release 0.14.0 by the owner; production flags only on his word.

### 2026-11-16 (evening) — Stage 65: the owner's feedback, round 2

- Eleven points from the owner's look at staging, built by three agents in worktrees (fb2-watch, fb2-community, fb2-chrome), merged; ADR 0155 "As built — feedback round 2"; stage file "Feedback round 2" and test guide steps 16–21.
- Causes: a player's side dock collapsed in a 60-column portrait grid (now squeezed first, live game unchanged); a 360 px player box dropped Fullscreen with To the start; Back stretched up onto the frame on phone and tablet.
- Checks: independent review found nothing; unit 5 350; full e2e 1 838 passed, 2 failed (one test still measured Back's drawn height, fixed; one passed alone 3/3); entry chunk 31 362; `test:sync-worker` 6/6; benchmark unchanged.
- Staging deploy run 43921763376 (06a530ae), `test:prod` 36/36 against staging.
- Next: the owner's third look; release 0.14.0 (three commands in the stage file, still not allowed to this session); opening `gallery`/`runes` in production only on his word.

### 2026-11-16 (night pass) — Stage 65: the owner's feedback, round 1

- Owner on staging: 13 points (Share/Download words, published runs open, no Download as HTML, paused start, no level, Runes ≤ 40 % at the bottom, players figure, phone dashboard, search, short headings, sparse note field, shared runs only Map/Timers/Group off by default, stale data in a private window); "wake up to a new published version".
- Built by agents W1–W4 in worktrees; the stale data was the Worker's own 60 s Cache API copy (now `no-cache` to browsers, cleared by public writes); `/privacy` rewritten (share text, a community section); a night-only test clock fixed (`panes-comm-ui`).
- Second security review and `/code-review` high: all fixed (search limiter 20/min, cache-clear throttled, privacy words exact).
- Checks: unit 5 347; full e2e 1 837 passed, 2 under load (one old Firefox import flake that fails on the pre-stage commit too); bench as before; entry 31 362; `test:sync-worker` 6/6. Staging run 43791543857, `test:prod` 36/36.
- **Not done:** the release 0.14.0: the session's permission check refused the version bump and tag. The commands are in the stage file; `gallery`/`runes` stay off in production until the owner turns them on (`/admin` → Flags).
- Commits 8396a458…694515c5, and this one.

### 2026-11-15/16 — Stage 65: the community, on staging

- **Planned:** `docs/stages/65-community.md`, ADR 0155 (flags, migration 0006, the two vote sums and the 7-day rule, views per address, free-text rules, the counters, the board, reports of three kinds). MUME investigated (`notes/research/mume-war-lists.md`); owner: fetch `/news/war` and MSSP without asking, no source line.
- **Owner:** round 13 (artifact RxKtoMqiLZrXtj9gRpuGaP): 1b with his changes (newest first, sort by column headings, pages of 10, Runes under the list with whole notes ≤ 250, no top posters, no Published runs button, sender's runs page, run of the day with description, warlords in view), 3a inside the start frame with Back top left (stage 64's page too), the rest as drawn, reporters' count only.
- **Built** by agents in worktrees: B Worker, C5 MUME (PLAYERS filled: 34 in the probe, 29 on staging), C1 Community page and counter, C2 watch page in the frame with stars and comments, C3 Hall of Fame export, Published runs view, owner row's mark, C4 admin queue.
- **Review:** security S1–S9 (2 medium: ZWJ past the mark limit, views per /64) and `/code-review` high CR1–CR9; all fixed with tests (bcdd0d0c).
- **Checks:** unit 5 318; full e2e alone at 5 workers 1 820 passed, 1 old flake (phone editor, 17/18 alone); bench as stage 64; entry 31 382 (+16); `test:sync-worker` grown with the community, 4/4 twice.
- **Staging:** run 43775755927 (67d46d77), 0006 applied; `test:prod` 36/36; production unchanged, no tag.
- **Next:** the owner's test (stage file, "Waiting for the owner"); part F only on his explicit word. Open: a `/privacy` line on names shown with notes and comments; no flag to switch MUME's fetch off without a release. Commits d68f2c01…, and this one.

### 2026-11-15 — Stage 64: share links open in production (0.13.0)

- Owner's second look on staging: fullscreen fine on desktop, `/privacy`'s share text approved, "Öppna i produktionen." (no iPhone; the report mail not yet seen by him).
- Released 0.13.0: `FLAG_SHARE` on in production's vars; tag `v0.13.0`; deploy run 43757380385 applied 0005; `/api/config` has `share`; `test:prod` 36/36 against mumecockpit.com.
- Open: the first real report shows whether the mail arrives (Email Sending may need the domain); the iPhone's fullscreen fallback is untested on a device.
- Next: stage 65 (the community). Commits f90d93c1 (release), and this one.

### 2026-11-15 — Stage 64: the owner's feedback, round 1

- Owner on staging: works well; fullscreen from the link did nothing; a mail on every report wanted; the account list waits for stage 66; five reports hide until he has looked, as built (asked and answered).
- Built in worktrees: fullscreen (Firefox refused the sandboxed frame: `allow="fullscreen *"`; the iPhone fills the page), the mail on reports (`send_email` binding, the secret `REPORT_MAIL_TO` set by the owner on both Workers, 20 an hour then one collected mail). ADR 0154 "As built" for both.
- `test:sync-worker` met the API's 120 a minute between its two browsers (shown in the Worker's log, also on the commit before): a minute's rest between them.
- Checks: unit 5165; full e2e alone at 5 workers 1740 passed, 2 failed under load and passed alone 12/12 (import:148, Firefox script-code-editor:312); `test:sync-worker` 2/2 twice; staging deploy run 43756501555 (80274c3a), `test:prod` 36/36; production unchanged.
- Next: the owner's second look (fullscreen, the mail), then part F only on his word. Commits f7d756fd…80274c3a, and this one.

### 2026-11-15 — Stage 64: share links, on staging

- **Planned:** `docs/stages/64-share-links.md`; ADR 0154 (wire form, ids, the count reserved before R2, views, reports, `/r/*`, the frame document with its own CSP, the handshake, `validatePayload`, admin API, flag `share`); the contract in `shared/cloud/api.ts`. Owner: the rules' tick at the first link; the abuse address now.
- **Owner:** round 12 (artifact BFgBssf8Qq4RFm5z5u9q11) picks 1a, 2a, 3a, 4a, 5 and 6 as drawn. Payloads measured (`notes/research/payload-sizes.md`): median 3-minute cut 0.56 MB with the map, largest 3.6 MB; 5 MiB kept.
- **Built** by agents in worktrees: B1 Worker (migration 0005, pub, reports, moderation, deletion), B2 the frame and the hardened replay runtime (7 findings fixed), C1 Link, share dialog, Published runs, C2 the watch page, Report, `/privacy`, C3 the admin's queue.
- **Review:** an independent security review (no escape or injection; S1 a 61 KB payload taking 4.5–7.6 GB through map tiles, S2–S7) and `/code-review` high (CR1–CR10): fixed with tests (ADR 0154 "As built (stage 64, review fixes)"); S1's fix slowed the map's loading, caught by the full e2e, fixed (c9453b0c).
- **Checks:** unit 5157; full e2e alone at 5 workers 1733 passed, 2 failed under load and passed alone 12/12; bench as stage 63; entry chunk 31 192 → 31 366; `test:sync-worker` 2/2 (now with a share).
- **Staging:** deploy run 43746447651 (00a2af8f) with migration 0005; `test:prod` 36/36 against staging; production unchanged. No tag.
- **Next:** the owner's test; the `/privacy` words; then part F only on his word. Worktrees removed (all merged).
- **Commits:** f71b9c54…00a2af8f, and this one.

### 2026-11-15 — Stage 63: the owner's test; accounts open in production (0.12.0)

- The owner's test on staging passed ("Testerna gjorda. Allt ok. Kör på."), taken as the go-ahead for part E.
- Checked before: production's secrets `AUTH_PEPPER` and `TURNSTILE_SECRET` present; the D1 flag overrides hold only `stats`; migrations 0003 and 0004 pending.
- Released 0.12.0: `FLAG_ACCOUNTS`, `FLAG_SYNC`, `FLAG_RUNS` on in production's vars; tag `v0.12.0`, deploy run 43726017735 applied 0003 and 0004; `/api/config` all four flags on; `/api/u/*` 401 without a session; `test:prod` 30/30 against mumecockpit.com.
- After the release the owner created an account on mumecockpit.com: "Ser bra ut."
- Next: stage 64 (share links) in its own session. Open: none from stage 63.
- Commits: 9a5a73a (release), and this one.

### 2026-11-15 — Stage 63: runs in the cloud, on staging

- **Planned:** `docs/stages/63-runs-in-the-cloud.md`; ADR 0153 (one body per sealed run, gzip and segments in a Web Worker, `run` and `exportDoc` items, `runCloud` store in database version 10, upload queue off play, fetch on open, the move of runs, room reserved in D1 before R2, orphans, the flag `runs`); the runs contract in `shared/cloud/api.ts`.
- **Owner:** limit 50 MB after the measurement (`notes/research/run-sizes.md`: median about 150 KB per played hour, 50 MB ≈ 120–200 h); round 11 (artifact RTA5x1WwBouwWkSC8hWaZ6) picks 1a, 2b, 3a, 4 as drawn, 5 Spotlights and Diary only.
- **Built** by agents in worktrees: B1 Worker (migration 0004, R2 endpoints, quota, Delete account's prefix, cron sweep), B2 client core (body worker, kinds, queue, model with R2), C1 flows (adapters, queue wiring, the move, Log out, runs-view), C2 views. Review by a second agent (9 findings) and `/code-review` high (10): fixed with tests (ADR 0153 "As built (stage 63, review fixes)"), 16 of 17 new tests failing before.
- **Checks:** unit 4981; worker 161; full e2e alone at 5 workers 1647 passed, 5 failed under load and passed alone 10/10; bench as stage 62; entry chunk 31 119 → 31 192; `test:sync-worker` 2/2.
- **Staging:** pushed `main` (4c285f03), deploy run 43722278005 with migration 0004, `test:prod` 30/30 against staging. No tag, no release; production's flags unchanged.
- **Next:** the owner's test (test guide in the stage file); then part E only on his word. Worktrees removed (all merged).
- **Commits:** e3cfe3ce…4c285f03 (merges of stage63-worker, -core, -mockups, -flows, -views, -fixes), and this one.

### 2026-11-15 — Stage 62: the owner's feedback

- The owner's test on staging passed. Picks: 1a; 2a instead of 2b+2c (no "Settings from …" message); 3b instead of 3a (no follows line); 4–5 as built; `/privacy`'s account section approved.
- Built in a worktree: the message, the follows line and their plumbing removed (the settings body's `from`, the write's `held` flag); hashes unchanged (ADR 0152, "Owner's picks").
- Checks: unit 4865 passed; full e2e at 5 workers 1624 passed, 2 Firefox failures under load that passed alone 6/6 (layout.spec.ts:200, popup-focus.spec.ts:161); test:sync-worker 2/2; staging deploy run 43702069674 (27701fe5), test:prod 30/30 against staging.
- Next: stage 63 in its own session. Commits 788deb59, dd25bdf1, cbb4781e, 27701fe5.

### 2026-11-15 — Stage 62: the three small things

- Fixed with tests (worktree): the Account page fits 1440 × 900 in synced, offline and full with two devices; Comm is pruned by whole days the sync no longer keeps (no extra pushes; ADR 0152 "Small fixes"); `ScriptLibrary.reload()` drops a deleted data record.
- Owner's choice: `/privacy` says Comm is kept "about a week, never more than ten days".
- Checks: unit 4868 passed; full e2e 1625 passed, 3 Firefox failures under load passed alone 9/9 (chrome.spec.ts:287, keymanager.spec.ts:39, layout.spec.ts:331); staging deploy run 43705901675, test:prod 30/30 against staging. Next: stage 63 in its own session (not a night pass).

### 2026-11-15/16 — Stage 62 (night pass): the small kinds sync, on staging

- **Planned:** `docs/stages/62-sync-settings-comm.md`; ADR 0152 (keys
  and bodies of `settings` per device type, `scriptData`, `timers`,
  `comm` per UTC day merged by record, additive writes, gzip, the play
  schedule, the login's settings seed, Create account copies). Round 10
  mockups (artifact G1zwjmFCu8v8qXkDj2k3xw); built as recommended: 1a,
  2b with 2c, 3a; six points left for the owner to confirm.
- **Built** by agents in worktrees: B1 engine (merge policy, async
  bodies) and Worker (the four kinds open), B2 stores (settings reload,
  Comm days, timers), C1 adapters, triggers and flows, C2 Log out's
  kinds line, the Account line, the registration point, `/privacy`.
  Reviews: a second agent and `/code-review` high; 11 fixes with tests
  (the login seed that let the device's settings win, non-finite script
  values that stopped every sync, play detection, Comm's window).
- **Checks:** unit 4866; full e2e alone at 5 workers 1625 passed, 1
  failed under load (passes alone; test made robust); bench clean;
  entry chunk 30 876 → 31 119; `test:sync-worker` 2/2. Comm measured:
  a heavy real week is about 3 % of the 2 MB limit.
- **Staging:** pushed `main`, run 43673350330, `test:prod` 30/30
  against staging. Nothing released, no tag; production's flags as they
  were.
- **Open:** the owner's test and confirmations; Account page scrolls
  12 px at 1440 × 900. Worktrees removed (all merged).
- **Commits:** 0fd0d01c…27ca08f7 (merges 9fa61fbb, 613c1e18, 7cccc514,
  22d87608), and this one.

### 2026-11-14/15 — Stage 61: the two spaces and sync of profiles and scripts, on staging

- **Planned:** `docs/stages/61-sync-profiles-scripts.md`; ADR 0150 (a
  database per space, a change of space reloads the page). **Part A:**
  round 9 mockups (`notes/research/start-menu-mockups/round9/`,
  artifact JhBtNxsewN6KZ26EiFahWh); the owner took the recommendation
  on all seven points, and `warrior_from_phone_14Nov` as the
  keep-both name.
- **Built** by agents in worktrees: B1 spaces, B2 Worker (migration
  0003, item endpoints, why a session ended, flag `sync`), B3 engine
  (ADR 0151, property tests), C flows (the move, log in/out, the locked
  copy, Delete account hands back, owner row, Account sync section,
  `npm run test:sync-worker` against a local Worker). Reviews: a second
  agent and `/code-review` high; 15 fixes with tests. Delete account
  now hands back runs too (the session's call; text names runs).
- **Checks:** unit 4783; full e2e alone at 5 workers 1614 passed, 1
  failed under load (passes alone); bench clean; entry chunk 30 201 →
  30 876 bytes. **Staging:** run 43662153802, `test:prod` 30/30.
- **Owner's test:** steps 1–8 on staging, "looks OK" (2026-11-15).
  Turnstile error 110200 on the `workers.dev` address is expected:
  test on staging.mumecockpit.com. **Next:** stage 62.
- **Decided for stage 62 (owner, 2026-11-15, before the night pass):**
  registration point 1 becomes "Your profiles, scripts, settings,
  saved runs and Comm history, encrypted on this device before they
  are sent." (that tells are among it is said on /privacy); the cloud
  keeps Comm history 7 days, as the device; the pass may push to
  `main` and deploy to staging when every check is green (never
  production, no release); /privacy's account section is drafted
  behind the flag `accounts` for the owner's approval in the morning.
- Agent worktrees and stage 61 branches removed (all merged). **Open:** the entry chunk's +675 bytes
  (chunk wiring); tombstones have no cap of their own; `session_end`
  keeps the account id up to 180 days; nothing released.
- **Commits:** c0664be8…the staging fixes, merges 4143117b, 7853ed6a,
  0094442d, b127c0f7, 27a797f5, and this one.

### 2026-11-14 — Stage 67 part B and checks: the menu and History's tabs built

- **Built** by two agents in worktrees side by side: B1 History with
  the tab strip (P1, keys 1 2 3, Back returns to the tab, Credits →
  Diary in every text), B2 the menu in direction A (three zones, the
  owner row "Guest · log in" / the name, larger than the mockup, no
  visible U; About in the panel; a pure menu model; the kit gallery's
  Menu section). Merged B1, then B2 (three conflicts, resolved).
- **B3:** the old-row tests moved to the tabs, the shims removed, spec
  §2.5's letters. `/code-review` high: nine findings, all fixed (the
  owner row comes in on the next key or under a page, never under a
  resting pointer; a message line above About; the tab click's gate).
- **Checks:** unit 4639; full e2e 1597 passed, 2 failed under load
  (pass alone); Chromium passes every budget, Firefox's burst fails
  the same before and after the stage (the machine); entry chunk
  30 201 bytes, unchanged. Nothing deployed, nothing against staging
  or production.
- **Staging** on the owner's word: `deploy.yml` run 43643882994,
  `test:prod` 30/30 against staging.
- **Owner:** "Ser bra ut. Kör på." **Released 0.11.0:** `production:
  true` in `scripts/csp.ts`, tag `v0.11.0`; deploy and Pages green;
  D1 migration 0002 applied to production; the CSP enforced live;
  `test:prod` 30/30 on mumecockpit.com.
- **Then:** `stats` read off in production (a D1 `flag` row set from
  /admin, not by the release); the owner turned it on again, seen on.
- **Next:** stage 61, which has no stage file yet (spec §5, §7.12).
  **Open:** the first-form panel is 313 px; Community waits for
  `gallery` (stage 65).
- **Commits:** 8b900bbf…57f34bc0 (merges 1dece409, 5c68281e), 06ddf540, the release (`v0.11.0`) and this one.


### 2026-11-14 — Stage 67 part A: the mockups and the owner's picks

- **Done:** an agent built round 8 of the start menu mockups
  (`notes/research/start-menu-mockups/round8/`: three directions in
  three forms, the owner row in every state, History with the tab
  strip in two placements; desktop, phone, landscape, tablet; 112
  shots; one self-contained file, published as an artifact). Reviewed
  by the main session before the owner saw them. No code in `src/`.
- **The owner picked all seven points** (stage file, Owner feedback;
  ADR 0149, addendum): direction A with a quiet Community; A's owner
  row, larger on a desktop, no visible U; "Guest · log in"; About in
  the panel; tabs in placement P1 with the keys 1 2 3; the phone as
  drawn; the panel stays 360 px. Spec §2.5 carries the guest's words.
- **Next:** part B, on the owner's word: agents B1 (`stage67-tabs`)
  and B2 (`stage67-menu`) in worktrees, then B3 and part C.
- **Open:** the owner row's size on a desktop and the active tab's
  mark are to be judged by the owner on staging. Nothing was released
  and nothing ran against production; `accounts` stays off there.
- **Commits:** a46161aa and this one.

### 2026-11-14 — Decisions: the start menu, the account and the community

- **A decision session with the owner, no code.** The twelve points
  of the prep's agenda, one at a time; the record is
  `notes/start-menu-decisions.md`.
- **Decided:** two spaces on a device ("never a mixture"); the move
  only at Create account, automatic; a login moves nothing; log out
  always removes the account's copy; a lost session keeps a locked
  copy when something is unsynced; Delete account hands back. Comm
  history and timers sync (new). Guests keep Spotlights and Diary.
  Profile keeps its name. The menu: three zones, the owner row, About
  as a foot row; History with the tabs Sessions, Spotlights, Diary
  (Credits renamed). Community with a counter for everybody (the
  in-game notice goes), published runs as copies of their own
  (150 per account, outside the 50 MB), Random Runes in stage 65.
- **Written:** intent Goals 13 and 15; spec §2.5, §5, §7.0, §7.2,
  §7.4, §7.5, §7.7, §7.8, §7.10–7.13; addenda to ADR 0145, 0146 and
  0148; ADR 0149 (the menu); `docs/stages/67-start-menu.md`; the
  "After the session" table in the stage 60 file;
  `notes/community-reference.md` (the owner's picture of the old log
  site, in words).
- **Order:** 67 (menu, mockups first), 61, 62, 63, then accounts open
  in production in one step, then 64–66. The enforced CSP goes to
  production with stage 67's release.
- **Next:** stage 67 part A, the mockups, for the owner's choice.
- **Owner, at the end:** the account pages tested in overview on
  Android and desktop, they look good. The test account
  `wctestq7z7cg` removed from staging's D1 on his word (name
  reserved; his own two accounts untouched).
  He also played a while on staging under the enforced CSP: nothing
  odd (stage 60's step 13 done).
- **Open:** how MUME's war point lists can be fetched (stage 65); the
  run limit (stage 63).
- **Commits:** 4dcc41b3, 85215278 and the one after; pushed with
  682644b7 on the owner's word. Nothing released, nothing run against
  production.

### 2026-11-14 — Prep: the start menu, the account and the community

- **Owner, after a first look at staging:** the structure does not
  feel right yet (where things sit, what log in and log out do). His
  brainstorm is `notes/start-menu-brainstorm.md`.
- **Done:** `notes/start-menu-sync-prep.md`: the brainstorm against
  intent, spec, ADR 0145, 0146, 0148 and the built stage 60; what
  differs, what it costs, the nine questions answered, ten more, and
  an agenda of twelve decisions with recommendations.
- **The main point:** "logged out the device's things, logged in the
  account's, never a mixture" replaces ADR 0146's merge model and
  shapes stage 61's database; decide it first.
- **Next:** the sync session with the owner along the agenda; then
  the changes to intent, spec and ADRs, and the next stage's file.
  Stage 60 stays on staging, not released, until then.
- **Commits:** this one (not pushed).

### 2026-11-14 — Stage 60 part B: the client, the pages, the CSP

- **Done:** `src/cloud/account` (API client, flows, the keys in a
  database of their own, `webcockpit-account`: ADR 0145 addenda); the
  Account row (key U) and the pages Log in, Create account, recovery
  code, Recovery, Account and its dialogs, desktop, tablet and phone,
  with the real Turnstile widget, all behind the flag `accounts`; the
  CSP (ADR 0144 addendum), report-only then enforced on staging;
  `dev:cloud` fixed for account requests (proxy `Host`, Turnstile host
  names).
- **Not shown until their stages:** sync state and Sync now, storage,
  safety copy, the gallery notice, the keep / remove choice at log out.
- **Review** of the client by a second agent (code and ADR 0145 only):
  nothing critical or high, nine findings, all fixed.
- **Checked:** unit 4624; full e2e alone 1562 passed (3 failed: two
  under load, one a test race, fixed); the benchmark does not move
  (Firefox fails the same budgets on the old commit today); staging
  `test:prod` 30/30, live 30/30; the account flows walked on staging in
  a headed browser with the real widget, report-only and enforced; the
  Secure cookie works from `http://localhost` in Chromium and Firefox.
- **Next:** the owner's test (test guide in the stage file), then the
  release with `production: true` in `scripts/csp.ts` and the flag on;
  after that stage 61.
- **Open:** WebKit / iOS and a real phone untested; password managers
  not seen; Firefox not walked against staging; one test account left
  on staging (`wctestq7z7cg`); the Firefox benchmark fails three
  budgets on this machine today, old code and new alike.
- **Commits:** 82814f3c…02680aed and this one. Nothing released;
  production untouched.

### 2026-11-14 — Stage 60: server, crypto and mockups

- **Done:** `docs/stages/60-accounts.md` (goal, decisions, API
  contract, tasks). Three agents in worktrees: part A (migration 0002,
  the flag `accounts`, auth endpoints, sessions, attempt limits,
  Turnstile, limiters), `src/cloud/crypto` (KDF in a Web Worker, root
  key, wraps, blobs, segmented bodies, opaque ids, vectors made with
  `node:crypto`), and mockups of the account pages
  (`notes/research/account-mockups/`, 56 states). An independent
  review (code and ADR 0145 only): nothing critical or high, eleven
  findings, fixed or written down (ADR 0145 addenda). Merged, pushed,
  staging deployed (d30a124).
- **Checks:** unit 4496; full e2e alone 1459 passed, 3 failed under
  load and pass alone; `test:prod` 14/14 on staging, live site 12/14
  (the new `/api/config` check waits for the release). No roll-up row
  yet on staging: sampling began 01:10 UTC, after the 00:10 run.
- **Next:** the owner's decisions 1–7 on the mockups and part C (the
  Turnstile widget, `TURNSTILE_SECRET` and `AUTH_PEPPER` on both
  Workers); then the real site key, an end-to-end check of the account
  endpoints on staging, and part B (the pages, the stored keys, the
  CSP).
- **Open:** the account endpoints on staging answer 503
  `accounts_not_configured` until the secrets are set (`wrangler secret
  put` was refused by the permission check); they have not run against
  a deployed Worker. WebKit is not among the test browsers. The
  `Secure` cookie from `http://localhost` in dev is unchecked. Stage 61
  should know: players behind one address share 120 requests a minute.
- **Commits:** e92a35a7…d30a1244 and this one.
- **Later the same day:** the owner chose the mockup (entry A, key U;
  one page for Create account; the rest as mocked) and did part C: the
  Turnstile widget (site key in `wrangler.jsonc`, 1a0d0e8e), both
  secrets on both Workers. Staging answers `params`; the flows that
  need a Turnstile token wait for part B's pages. **Next: part B.**
- **Closing:** staging runs 1a0d0e8 with the real site key,
  `test:prod` 14/14 there. Every worktree and merged branch is removed
  (the three of this session, and the old `fix-sig-popup` and
  `fix-k-hold-landscape`): only `main` is left.

### 2026-11-14 — Stage 59: part C, release 0.10.0

- **Done:** Access vars in `wrangler.jsonc` (the AUD read from Access's
  redirect); `fix:` a beat that throws spun its timer at 0 ms (a CI
  timeout showed it; test now asserts the call count); staging
  redeployed; owner's part C and test guide 5 on staging; **0.10.0
  released** by tag: deploy and Pages green, D1 migration applied to
  production, `test:prod` 14/14 on mumecockpit.com, flag off there
  (beat 404, `/admin` behind Access).
- **Then:** the owner turned `stats` on in production; it counts
  (`{online:1}` seen). The locked worktree removed.
- **Next:** Email Routing for `abuse@`; then stage 60 (accounts) or stage 58
  part D.
- **Open:** none of the stage. Done by the owner afterwards: R2
  enabled (buckets made, bindings back, staging deployed; production
  gets the binding with the next release); the flag switch tried, Email Routing for `abuse@`, the D1
  jurisdiction confirmed as EU.
- **Commits:** 4e5ac11c…6cc2557 (`v0.10.0`) and this one.

### 2026-11-14 — Stage 59 night pass: parts A and B on staging

- **Done:** part A (Worker: D1 tables, beat, public stats, flags,
  crons, Access check, `/admin`, `provision.yml`, migrations in
  `deploy.yml`) and part B (`src/cloud/` beat and config, "N online",
  About section, `/privacy`) built by two agents in worktrees,
  reviewed, merged, pushed. `provision.yml` made both D1 databases (R2
  not enabled: bindings left out); staging deployed twice, with
  `staging.mumecockpit.com` and the crons.
- **Checks:** unit 4333; full e2e alone 1457 passed, 2 failed under
  load and pass alone; `test:prod` 14/14 on staging (both hosts), live
  site 10/14 (the four new checks wait for the release); a real
  browser beat and the cron sample seen on staging.
- **Next:** the owner's decisions and part C ("For the owner" in the
  stage file); then the Access vars into `wrangler.jsonc`, staging
  again, the admin page seen, release 0.10.0, the flag on from
  `/admin`.
- **Open:** R2; the D1 jurisdiction to confirm in the dashboard; a
  hidden game tab drops out of "online" (decision 2); the locked
  worktree of the client agent.
- **Commits:** b350a47d (part A merge), 8c036ec9, 1d9ed905 (part B
  merge) and this one.
- **Later the same day:** the owner approved decisions 1–5 and passed
  test guide 1–4 on staging. Decision 2 built (a playing tab beats
  while hidden), merged (4969be4), on staging; unit 4337. Waiting for
  the owner's part C (team domain and AUD tag to the session).

### 2026-11-14 — Stage 59 planned (handoff to the night pass)

- **Done:** `docs/stages/59-usage-statistics.md` (goal, decisions,
  the API contract, tasks A server, B client, C owner, D release, and
  **"The night pass"**: what the session may and must not do alone);
  the decisions as addenda to ADR 0144, 0147 and 0148;
  `shared/cloud/api.ts` wired into both tsconfigs and the router.
  Nothing of stage 59 is built.
- **Closing checks of this session:** full e2e on 0.9.3, alone, 5
  workers: 1430 passed, 2 failed (`profile-apply.spec.ts:185` firefox,
  `look-kit-box.spec.ts:182` chromium), both pass alone; unit 4259;
  typecheck clean. The stage-58a worktree and branch are removed.
- **Next (the owner starts it and sleeps):** read the stage file
  first, then spec §7.0, §7.6, §7.9, §7.11, ADR 0147 and 0148 "The
  admin page" with the addenda; two building agents (server, client)
  in worktrees from `main`; review, merge, staging; fill in "For the
  owner" in the stage file. No release, nothing against production.
- **Open:** whether R2 is enabled on the account; whether a custom
  domain for staging and Access on a path work as the addendum says
  (check the documentation first); `worktree`s `fix-sig-popup` and
  `fix-k-hold-landscape` are old and not this session's.
- **Commits:** 29f93476, 7a0efebd and this one.

### 2026-11-14 — Stage 58 part C: the switch

- **Done:** `triggers` action in `deploy.yml` (routes and domains
  only, no build), tried on staging; **0.9.2 released** by tag to
  Pages and to the production Worker (same commit 3ec8788, `test:prod`
  12/12 on `webcockpit.olevong.workers.dev`); the route committed with
  `routes: []` on staging; the owner deleted the apex records; the
  domain attached (run 43528948315); `test:prod` 12/12 against
  `https://mumecockpit.com`. Owner in the dashboard: Always Use HTTPS,
  `www` placeholder record and redirect rule; all redirects checked.
- **Next:** the owner's check (test guide), a patch release through
  the new workflow (old tab shows the notice), then D two releases
  later, and stage 59.
- **Open:** full e2e not run on 0.9.2 (client bundle as 0.9.1);
  code comments still say "until the switch"; `workers.dev` answers
  for production too (a second origin).
- **Later the same day:** 0.9.3 released by tag through `deploy.yml`
  (f89ca9f): live when the run ended, `test:prod` 12/12, all 99 files
  of 0.9.2 still served; Pages run green too.
- **Commits:** 8362f86a…a011cbc3 (`v0.9.2` = 3ec8788) and this one.

### 2026-11-14 — Stage 58 part A: the Worker, built and on staging

- **Done:** `wrangler.jsonc` (Worker `webcockpit`, environment
  `staging`, no domain route), `worker/` with `/api/health` and
  `/api/config` and tests in workerd (`@cloudflare/vitest-plugin`
  under Vitest 5), `public/_headers` and `404.html`, `build:site`
  (`build:pages` kept, without Cloudflare's files), the `cloudflare`
  profile of the static server and `test:prod`, `npm run dev:cloud`,
  `deploy.yml`. Built by an agent in a worktree, reviewed, merged.
- **Version rule changed:** the live version with the live commit may
  be built again (both workflows run on one tag); staging has no rule.
- **Staging:** workflow run 43526498453 green;
  <https://webcockpit-staging.olevong.workers.dev>; `test:prod` 12/12
  in Chromium and Firefox. Pages untouched: `test:prod` with
  `WC_PROD_PROFILE=pages` against mumecockpit.com 10 passed, 2 skipped.
- **Tests:** unit 4259 passed; two e2e files (24) on the branch. The
  full e2e was not run: the client bundle is the same.
- **Next:** part C with the owner. Before it, the production Worker
  needs its first deploy, which comes with the next `v*` tag.
- **Open:** on Cloudflare `/index.html` is a 307 to `/`, `.mm2` has no
  Content-Type, and a missing `/assets/` file is a 404 marked
  immutable (ADR 0144, "As built"); `npm` did not run the install
  scripts of `workerd` and `esbuild` (both work without).
- **Commits:** 331458b6…f9925fdc and this one.

### 2026-11-13 — Cloud plan: Cloudflare, accounts, sync, statistics, sharing

- The owner wants accounts that keep profiles, scripts, settings and
  saved runs in step between devices, anonymous usage statistics with
  an admin page, and cut runs shared by link and published to a
  gallery with stars, comments and a notice of new runs.
- **Done (documents only, no code):** intent Goals 13–15, the "no
  application server" constraint and the "no accounts" non-goal
  replaced; spec §7 with the API, the data model and stages 58–66
  step by step; ADR 0144 (Cloudflare Worker, D1, R2), 0145 (user name
  and password without e-mail, data encrypted in the browser), 0146
  (sync model, settings per device type, runs with a limit), 0147
  (heartbeat statistics), 0148 (share links, gallery, moderation,
  admin); `docs/stages/58-cloudflare-move.md`; research in
  `notes/research/cloud-data-inventory.md` and
  `cloudflare-platform.md`; CLAUDE.md's opening lines.
- **Next:** stage 58, part A (the build). Part B is done: the owner
  made the API token and both repository secrets the same evening.
  The owner approved the intent changes. Storage limit lowered to
  50 MB per account; the gallery notice has a switch in Settings.
- **Open:** the Cloudflare facts marked "Not verified" in the research
  note are tried in the stage that needs them; the gallery's
  name and letter, and whether "N online" stays on the start page,
  are decided in their stages.
- **Commits:** 32a7064e…a95389cf and this one, pushed.

### 2026-11-13 — Stage 57: the editors and the manuals remember the place

- A player asked for the profile editor to remember where he left off,
  and for a search in the profile. Owner: no search; remember the kind
  and the marked row, then also the Editor view, both manuals and the
  script editor.
- **Done** (ADR 0143, `docs/stages/57-profile-remembers-place.md`): in
  memory for the page's lifetime. Profile editor per profile name: the
  kind, each kind's marked row, the list's scroll, the view (Lite or
  Editor), the Editor buffer's scroll and cursor. Profile Help and the
  script manual: section and scroll. Script editor: scroll and cursor
  per script name. Merged to main.
- **Released 0.9.1** on the owner's word ("Det här blir bra.
  Publicera."): tagged `v0.9.1`, Pages deploy green, `test:prod` 10/10
  against mumecockpit.com.
- **Tests:** typecheck clean; unit 4240 passed; full e2e at 5 workers
  1428 passed, 4 failed under load (credits:103, message:37,
  popup-focus:78, script-code-editor:312, all firefox), all pass alone.
- **Next:** nothing owed for this stage; the player can be told that
  0.9.1 remembers the place and that the profile search is not planned.
  Otherwise unchanged from the entries below.
- **Open:** the test guide's four questions (reopen in Editor, Help by
  itself, the entry open for typing, surviving a reload) were not
  answered one by one; nothing tried by hand by an agent; the game's Scripts
  window and the phone's hosts of the script editor and manual have no
  e2e of their own for this; a renamed script is not tested.
- **Commits:** a8f46e06…c796593b (merge), the release `v0.9.1`, and
  this one.

### 2026-11-13 — News post for 0.9.0 (no stage)

- News post 0.4.1 → 0.9.0 written and posted by the owner, with five
  screenshots (phone, own keyboard, Paper, tablet, hot key box). The
  shots were made outside the repository: game content from the film's
  Bree session (`video/record/lib/run-feed.ts`), a pinned moonlit night.
  Nothing in the code changed.
- **Next:** unchanged from the entry below.

### 2026-11-13 — Release 0.9.0 (stages 55 and 56)

- **Owner, closing test on phone and iPad** (dev server over the
  tailnet): went through the guide in broad strokes, no comments. Go
  for the release. Written into both stage files.
- **Fixed while he tested** (two worktree agents, reviewed, merged):
  `phone-script-editor.spec.ts:76` was a test race, not a defect
  (CodeMirror parks a new tooltip at −10000 px for a frame; the test
  now waits for the placement); a refused K key hold in landscape no
  longer folds our keyboard (judged before anything changes; on a real
  screen it is never refused there).
- **The dev server no longer watches `.claude/`:** an edit in an agent
  worktree reloaded every page of the owner's test server.
- **Tests on `main` before the release:** typecheck clean; unit 4229;
  full e2e at 5 workers, alone: 1414 passed, 1 failed
  (`windows.spec.ts:80` on Firefox, a 30 s timeout setting up the
  context; the file 36/36 alone, three times over).
- **Open:** `openEditor` in `phone-script-editor.spec.ts` timed out
  once against a cold dev server (not seen again in 160 runs); Firefox
  context timeouts under load in the full run; the landscape hold fix
  not seen on a device; `opponent-hits` words unconfirmed.
- **Released:** `main` and `v0.9.0` pushed; Pages deploy green;
  `test:prod` against mumecockpit.com 9/10 on the first run right
  after the deploy (Firefox, `site-root.spec.ts:14`, a failed request,
  which one not caught), then 6/6 on that file and 10/10 on a full
  rerun.
- **Next:** the owner's use of 0.9.0 on phone and iPad.
- **Commits:** 000267de … bd2e5cd2 (the release), and this note.

### 2026-11-13 — Stage 55 follow-ups and stage 56 (same session)

- **Owner, stage 55 on the phone:** works. Two things, both built and
  accepted: the lens in the run log player is a share of the player's
  box (33 % of its width, 50 % of its height on its side) in the top
  right corner; the hot key box is 268 px instead of 416, its Save row
  pinned, Custom starts from nothing.
- **Stage 56** (`docs/stages/56-phone-tablet-loose-ends.md`), three
  rounds by subagents: 56a notices in the menu sheet, disabled text at
  4.5:1, the K key hold, the password field swap and
  `MapPane.forwardHidden` gone (ADR 0142 addenda); 56b the menu pages
  at tablet width (desktop buttons, 44 px targets); 56c the owner's
  answers on eight questions of taste (start menu centred, rail beside
  Help, a tools row in the script editor, the sheet as a 720 px
  column, dialogs above the keyboard). Also: a touch device on the
  desktop cockpit gets a password field at a password prompt.
- **Tests on `main` (ea26668b):** typecheck clean; unit 4229; full e2e
  at 5 workers on a quiet machine 1406 passed, 1 failed
  (`settings-popup.spec.ts:213` on Firefox, a 30 s timeout; the file
  24/24 alone).
- **`/tmp` again:** it was Vitest, about 40 MB left per run (377
  directories, 6.7 GB). `tests/setup/clean-tmp.ts` removes the run's
  directory; it leans on two undocumented Vitest fields, so look at
  `/tmp` after a Vitest upgrade. Old session directories removed on
  the owner's word; `/tmp` at 7 %.
- **Fixed on the way:** the phone specs' swipe took over 800 ms under
  load (`phone-game-panes.spec.ts:193`, failed in every full run).
- **Open:** `phone-script-editor.spec.ts:76` flaky on untouched `main`
  (6 of 30 at 3 workers); `opponent-hits` words not confirmable from
  Cockpit's logs; in landscape a refused K key hold can still fold the
  keyboard; nothing of either stage seen on a real iPad, and only
  stage 55's first build on the owner's phone.
- **Next:** the owner's closing test, then the release.
- **Commits:** 6281d25f … this one.

### 2026-11-13 — Stage 55: the old phone layout scrapped

- **Agreed with the owner:** the order for finishing phone and tablet
  (test baseline, stage 55, stage 56, one closing test guide), and the
  decisions in the stage file: the player reuses the phone layout,
  Desktop site gives the desktop cockpit, no send button in Comm, no
  compact Statistics, the old device tests struck.
- **Built in five rounds by subagents** (55a–55e), reviewed and merged
  on `main`: replay mode for the phone layer; device flags and the
  Reload cover; the player and Spotlights switched over; the old layout
  deleted, eager and chrome side. ADR 0142.
- **Tests:** unit 4205; full e2e 1354 passed, none failed (5 workers).
  Two baseline fixes first: a script's switch flipped once on two fast
  clicks (a real defect), and `script-panes.spec.ts:177` raced.
- **Found: `/tmp` (tmpfs, 87 % full of old session directories) crashes
  Playwright's Chromium.** Run e2e with `TMPDIR=/var/tmp/wc-pw` until
  the owner has cleared it. Likely behind much earlier "flaky under
  load".
- **Incident:** a worktree agent committed its `node_modules` link and
  the merge replaced the real directory. Fixed (`.gitignore`, `npm ci`).
  Worktree agents must not `git add` the link.
- **Next:** the owner's test on phone and iPad, then a release. Stage
  56 after that. Not pushed.
- **Open:** nothing seen on a device; Firefox was not run whole by the
  building agents, only in the final full run; the agent worktrees and
  branches `stage-55a`…`stage-55e` are merged and can be removed.
- **Commits:** abb9d15e … this one.


### 2026-11-13 — Stage 54 closed, handoff: finish phone and tablet

- **Owner:** 0.8.3 works; this session is rounded off. The goal of the
  coming sessions is to be done with phone and tablet, first what was
  put off. Start by putting this list to him and agreeing the order.
- **Put off, to build or decide:** (1) stage 52 pass C: scrap the old
  phone layout (needs a phone layout for the run log player and
  Spotlights, the `?phone=1` desktop e2e specs rewritten, "Desktop
  site" mode, the chunk-failed fallback); (2) stage 52 D, loose ends 1
  to 12 (Statistics in the strip, no send button in Comm, the update
  notice missing from the menu's status line, contrast of disabled
  controls, …); (3) the menu pages at tablet width, never reviewed;
  (4) stage 53: the kept device-keyboard code goes with pass C;
  (5) fullscreen: none on iPhone, flaky on iPad
  (`notes/research/tablet/ipad-fullscreen.md`), both left by the owner,
  not a priority; (6) the old owner device tests still open (30e, 30f
  items 5, 9, 10; stage 52 and 53 guides) — ask which still matter.
- **Automatic login: closed by the owner** (same day). `intent.md`
  Goal 12 carries it; the unseen endings (`quit`, idle kick, reboot,
  death), the three hour limit under a real clock and the missing off
  switch are taken as no problem until he reports one (ADR 0141, last
  addendum). Nothing is open.
- **Untested:** a real Android tablet (the owner has none); iPadOS
  taking the tablet path with no flag (emulated only; the owner used
  the iPad, not reported against 0.8.x).
- **Tests and tooling:** full e2e last run at 0.8.0 (1364 passed, 4
  flaky under load); stage 52 E list; one auto-login e2e case failed
  once at 0.8.3 (12/12 on repeat); bundle size not measured since the
  54c fixes. Branch `stage-54-tablet` and its worktree were merged and
  are removed.
- **Owner's own:** a possible clear-text password in an old Cockpit run
  log (told 2026-11-13).

### 2026-11-13 — Release 0.8.3: three hours, the question every time

- **Owner, 0.8.2 live:** the name prompt stands once now. A `rent`
  while armed: the sheet with Reconnect, and Reconnect logs in again
  (the live game ends a rent as 1006, no Goodbye: "to verify" 9).
- **Tried, rejected by the owner, never released:** taking the
  player's own `rent`/`quit` before a vanished link as a session ended.
- **Built on his word:** the session stays armed after a rent; a stored
  login is wiped after three hours without a connection (timer, and the
  wall clock asked wherever the login would be used); the question
  after every login by hand, no Yes or No remembered.
- **Tests:** unit 4221; auto-login e2e 24 (one case failed once, 12/12
  on repeat, cause not looked into). Full e2e not rerun since 0.8.0.
- **Next:** the owner's further use. Open: the flaky e2e cases under
  load; the full e2e; stage 52 C–E.

### 2026-11-13 — Release 0.8.2: the name waits a second

- **Owner, 0.8.1 live:** the automatic login works; the name prompt
  still stands twice, which is ugly.
- **Fix:** the name is sent `NAME_WAIT_MS` (1 s) after the name prompt
  (ADR 0141 addendum). The output pane shows a prompt once, so MUME
  sends it twice; the early answer is the likely trigger, not proven.
- **Tests:** unit 4216; auto-login e2e 24/24. Full e2e not rerun.
- **Next:** the owner sees whether the repeat is gone (if not: hide
  the repeated line in the output); step 4 (`quit` while armed).

### 2026-11-13 — Release 0.8.1: the name prompt twice

- **Owner, live site, phone:** the first automatic login stopped with
  "MUME asked for the name again"; the name prompt stood twice and MUME
  went on to the account password. Link loss (1006) kept the session
  armed and the reconnect came, as wanted.
- **Fix:** a name prompt while the password prompt is waited for is not
  answered and stops nothing (ADR 0141 addendum); the name is still
  sent once. Why MUME repeats the prompt is a guess (answered before
  the telnet negotiation is done), not proven.
- **Tests:** unit all green; `phone-auto-login.spec.ts` 22/22 with a
  new case (mock shows the prompt twice). Full e2e not rerun.
- **Next:** the owner tries again: does the login go through now, and
  step 4 (`quit` while armed).

### 2026-11-13 — Release 0.8.0 (stage 54)

- **Done:** on the owner's word ("publish so I can test live"), the
  full e2e run at 5 workers: 1364 passed, 4 failed (mercenaries on
  Firefox, scripts-settings narrow, two phone script-editor cases);
  the four files rerun at 2 workers: 37/37. Taken as flaky under load,
  not proven. `stage-54-tablet` merged into `main`, `chore: release
  0.8.0`, tag `v0.8.0`, pushed. The 54c test guide's steps renumbered
  1 to 7.
- **Risk taken knowingly:** automatic login has only met a mocked MUME.
  If a `quit` ends as an abnormal close (ADR 0141, to verify 9), an
  armed session logs the character in again; only a player who
  answered Yes on a phone or tablet is exposed. Patch at once if the
  owner's step 4 fails.
- **Next:** the owner's test on the live site. Later stage 52 C–E.
- **Commits:** the merge, the release commit, this one.

### 2026-11-12/13 — Stage 54: the tablet (phone layout kept), session auto-login

- **Owner:** iPhone looked over (works; no fullscreen on iOS, left).
  Tablet: no physical keyboard, both orientations, play in between
  phone and desktop; `intent.md` Non-goals reworded. Two mockup rounds
  (`notes/research/tablet/`) were **shelved**: the phone's layout on
  the iPad feels very good, so the tablet keeps it with minor
  improvements. Fullscreen on the iPad stays as it is (iPadOS's own
  typing alert and focus exit; `notes/research/tablet/ipad-fullscreen.md`).
- **54a built** (ADR 0140): a tablet gets the phone's layout and our
  keyboard by default (`?tablet=desktop` goes back); the keyboard uses
  a tablet's width (72 px keys, 53–56 px rows); stored settings kept.
- **54c built** (ADR 0141): automatic login for the session on phone
  and tablet, name and account password in page memory only. Reviewed
  by a fresh subagent; its findings fixed (a quit or clean close wipes,
  own lines after the password do not abort, tests assert on the
  vault, tablet weather migration).
- **Tests:** unit 4214; phone e2e 469 at 5 workers (flaky at 10 under
  load, cause not proven); 102 desktop login/gating e2e. Full e2e not
  run. Mocked MUME only: nothing has run against the live game.
- **All on branch `stage-54-tablet`** (worktree
  `.claude/worktrees/agent-a181b494ad8e681c7`), not merged, not
  released. Main has only the first docs commit (5fbd314f).
- **Next:** the owner's test on the phone and iPad against live MUME
  (stage file, test guides 54a and 54c; ADR 0141 "To verify", above all
  how a `quit` ends and whether a suspended phone closes cleanly); then
  the full e2e, merge, release. Later stage 52 C–E.
- **Open:** the owner to check a possible clear-text password in an old
  Cockpit run log (told 2026-11-13); bundle size not re-measured after
  the review fixes; menu pages at tablet width not reviewed.
- **Commits:** 82df9a41…30792501 on the branch, and this one.

### 2026-11-11 — Stage 53: investigation, release 0.6.1, round 53a

- **Investigated** (two subagents): how to keep the device's keyboard
  down, what is lost, what the code needs
  (`notes/research/own-keyboard.md`). The owner decided: ADR 0138, plan
  in the stage file (rounds 53a–e; ours is the only keyboard in the
  game layout or the stage is dropped; tablet is its own stage).
- **Owner's test of 0.6.0** (stage 52 file): the fullscreen keyboard fix
  collapsed the layout in portrait. **Released 0.6.1** (db8150bb,
  3d914a29, tag `v0.6.1`): the VirtualKeyboard rectangle is not used
  (ADR 0137 addendum); Pages green, `test:prod` 10/10 against
  mumecockpit.com; the owner confirmed the layout stays (the field is
  covered again as in 0.5.0, accepted).
- **53a built** on `stage-53-own-keyboard` (worktree
  `.claude/worktrees/agent-a9709118f0a72c8e6`, main merged in): a rough
  keyboard for the command field behind `?kbd=1`. Unit 3866, phone e2e
  274.
- **53a go** on the S21 (owner). **53b + 53c built** (63074c79…): model,
  layouts `sv` / `en`, digit row, symbols, history, the look, compass
  and K keys beside the keyboard (owner's additions). Unit 3904, phone
  e2e 301.
- **53b + 53c OK** on the S21 (owner, no changes). **53d built** and
  merged into the stage branch (3fa45aa0…, 4f7aa376): every field of
  the game layout on our keyboard, password masked the desktop way,
  layout and vibration settings. Unit 3938, phone e2e 319 of 320.
- **Next:** the owner's test of 53d (guide in the stage file) and its
  review; then 53e (key to echo, the gate removed, cleanup, docs, the
  release decision with an iPhone test).
- **Open issues:** the review of 53a; in landscape a hot key raises the
  device's keyboard after a send (left for stage 53).
- **Commits:** 89ec5749, e4b456e6, 82fdb0a6, db8150bb, 3d914a29,
  c6058579 on `main`; 31392f2d…(this commit) on the branch.

### 2026-11-11 — Release 0.6.0, handoff to stage 53

- **Done:** on the owner's word, `stage-52-phone-round-2` merged into
  `main` (8ca83960), `chore: release 0.6.0` (e98105b7), tag `v0.6.0`,
  pushed. Pages deploy green; `release.json` on mumecockpit.com says
  0.6.0; `test:prod` 10/10. `docs/stages/53-own-keyboard.md` written
  from the owner's thoughts on a keyboard of our own (phone, later
  tablet).
- **Next:** stage 53 starts as an investigation with the owner. The
  owner's test of 0.6.0 on the phone (stage 52 test guide) is open.
- **Open issues:** as in the stage 52 entry below.
- **Commits:** 8ca83960, e98105b7, and this one.

### 2026-11-11 — Stage 52 build (phone layout, round 2)

- **Done:** the owner's list and answers taken in (stage file, ADR
  0137) and built on `stage-52-phone-round-2` in rounds 52a–52e, each by
  a subagent, with screenshots looked at and a fresh review per round:
  menu close key, exit sheet, Quick buttons settings, 1–6 K keys,
  Timers and Group sub-page, once-only phone defaults; resizable strip,
  live resize, height limit, dynamic lens; the landscape column and
  lens; see-through keys with fixed sizes; keyboard fixes (blur when it
  folds, fullscreen measuring, `?vv=1`).
- **Numbers:** 3849 unit, phone e2e 256; full run after 52c 1116 passed,
  5 failed (three load-sensitive in firefox, `scripts-settings:411`
  twice).
- **Not done:** no merge, release or push. Nothing tried on a device:
  the fullscreen keyboard fix rests on a hypothesis.
- **Next:** the owner's test (guide in the stage file); then merge and
  release; then pass C (scrap the old phone layout), D and E.
- **Open issues:** B1 (opponent condition words) and B6 (iPhone Safari);
  possible hitch when the lens changes size during a drag; limits in
  the stage file's "Built".
- **Commits:** 46a8434b…(this commit).

### 2026-11-11 — Stage 51 closed, handoff to stage 52

- **Done:** the owner tested 0.5.0 quickly on the phone: nothing found
  that does not work. Stage 51 set to Done. `docs/stages/52-phone-round-2.md`
  written as the handoff: a slot for the owner's improvement list, and
  everything already known to need a look (A decisions, B to confirm
  live, C scrapping the old phone layout, D known limits, E tests).
- **Next:** stage 52: take in the owner's list first, sort it with the
  carried-over items into rounds, build round by round.
- **Open issues:** all in the stage 52 file.
- **Commits:** this one.

### 2026-11-11 — Release 0.5.0

- **Done:** owner's answers after the build summary: merge and release;
  the lens's fullscreen key is the page's fullscreen (as built; no map
  fullscreen exists, none added); `rescue` is already a quick pick; a
  tablet already gets the desktop layout (the phone flag needs a short
  side under 600 px). Merged `stage-51-phone-layout` into `main`
  (e3fba7b4), `chore: release 0.5.0` (4a2aa115), tag `v0.5.0`, pushed.
- **Deploy:** the first Pages run failed before our build (the runner
  could not resolve Ubuntu's package servers); the rerun succeeded.
  `release.json` on mumecockpit.com says 0.5.0; `test:prod` 10/10.
- **Next:** the owner tests on a real phone. To back out: revert the
  merge commit and release a patch; only the phone's own settings are
  lost.
- **Open issues:** as in the stage 51 entry below; the old phone layout
  is still in the code (player, forced flag, fallback): a cleanup stage.
- **Commits:** e3fba7b4, 4a2aa115, and this one.

### 2026-11-10/11 — Stage 51 build (unattended)

- **Done:** the phone's game layout on the branch
  `stage-51-phone-layout`, steps 51a–51g: allocator and shell, command
  row, compass, fight card; menu sheet and phone settings page; map
  lens; pane strip, Comm with unread count; hot keys; weather over the
  whole width, wake lock, automatic reconnect; Paper, contrast and
  small-screen tests. Each step built by a subagent, checked, compared
  with the mockups, reviewed by a fresh subagent and fixed; one
  whole-branch review for desktop impact (none found).
- **Numbers:** 3773 unit tests; phone e2e 188; chromium and firefox green
  but for load-sensitive cases (and `scripts-settings.spec.ts:411`, which
  fails on `main` too). Text speed equal to `main` after one fix
  (`bench/results/phone-51-compare.md`).
- **Not done:** no merge, release, tag or push. Nothing tried on a real
  phone or against the real MUME.
- **Next:** the owner's test (guide in the stage file), then the open
  decisions listed there, then merge and release.
- **Open issues:** MUME's real opponent condition words; wimpy 0; wake
  lock and vibration on a real device; `?phone=1` needs a phone-size
  window; the session was interrupted three times by the usage limit.
- **Commits:** 66896836, 922dc724, ac9b88a3, 376c1af9, 3907f1ce,
  0af4bfd2, 73efc8a6, 9c590d54, and the two that close the session.

### 2026-11-10 — Phone in-game makeover, mockups round 1

- **Done:** owner questions on direction (light play, Lykta look for the
  thumb, joystick-like movement plus flee, Comm easy to raise, map as a
  dim background as one idea). Five mockup directions, 20 phone screens,
  on a design canvas; sources and README in
  `notes/research/phone-makeover/`. No code changed, no stage opened.
- **Next:** the owner's reactions to the canvas, then a second round on
  the chosen mix; after that a stage file and an intent Goal 12 amendment
  (light play).
- **Open issues:** the mockups were written without rendering; not
  checked by eye.
- **Round 2 (same day):** the owner chose the base (A1 compass with Flee
  left of S, map in the top third behind the text, fight card, chat icon
  and tell card, Comm over the map area, pane strip from the top). 18 new
  screens in four directions on a second canvas, with a real Bree map;
  `notes/research/phone-makeover/round2/`. Next: the owner's reactions.
- **Round 3 (same day):** the layout is settled by the owner (strip,
  fight card under it, Comm under that, map as a glass lens with three
  zoom steps, unread badge only, compass from the bottom edge, small
  menu and settings). 10 screens on a third canvas, five lens looks;
  `notes/research/phone-makeover/round3/`. Next: the owner picks a lens,
  then a stage file and an intent Goal 12 amendment.
- **Round 4 (same day):** five variations of the iron porthole lens;
  three keys on the lens (panes, fullscreen, Comm) replace the top strip
  handle; hot keys K1 to K3 in a column at the right edge (K1 lowest),
  rebound by holding; fight card with names and bars only. 8 screens on a
  fourth canvas; `notes/research/phone-makeover/round4/`. Next: the owner
  picks a lens variation, then a stage file and an intent Goal 12
  amendment.
- **Final mockups (same day):** 8 screens on a fifth canvas with every
  owner decision; the settled design is listed in
  `notes/research/phone-makeover/README.md` ("The settled design").
  Next: the owner's verdict, then intent Goal 12, spec §2.12, an ADR and
  a stage file.
- **Plan for the build (same day):** the owner approved the design and
  the widening of intent Goal 12 to light play. Written: intent Goal 12,
  spec §2.12, §2.6 and the stage 51 row, ADR 0136 (every decision), and
  `docs/stages/51-phone-layout.md` (steps 51a–g, rules, how an
  unattended build session works, test guide).
- **Next:** a new session builds stage 51 overnight on the branch
  `stage-51-phone-layout`: no merge, no release, no push. Start by
  reading the stage file.
- **Open issues:** to verify in the build (ADR 0136, last section):
  `Char.Vitals` hp on the live game, MUME's opponent condition words,
  clipping the one map pane to a circle. The lens and keys cover line
  ends of the game text (accepted limit). No clock in the phone's game
  layout.
- **Commits:** 644083e9 and those after it, up to this one.

### 2026-11-10 — Release 0.4.2

- **Owner's decisions:** group tells stay marked bubbles; what opens a
  chat and counts unread stays as it was; publish first, test after.
- **Done:** merged `comm-directed-bubbles` and `fix-safari-scroll-bottom`
  into `main`. ADR 0052 addendum says WebKit (the owner's browser was
  Chrome on an iPad).
- **Tests:** typecheck clean; unit 3574 passed; full e2e 936/938 (1
  skipped; `scripts-settings:411` in Chromium failed once and passed
  alone, flaky on 0.4.1 too).
- **Released 0.4.2:** fe5bd02d, tag `v0.4.2`; Pages deploy green;
  `test:prod` 10/10 against mumecockpit.com.
- **Next:** owner tests live: bubbles and lines in a chat, a whisper and
  an ask to you as bubbles, and on the iPad that Public and the chats
  stay at the newest message.
- **Open issues:** not run in WebKit by the session. Unknown whether
  MUME sends GMCP for a whisper or an ask between two other players; a
  bare one would be drawn as a bubble.

### 2026-11-10 — Comm: bubbles only for talk to you (branch `comm-directed-bubbles`)

- **Done:** in a person's chat only private talk is a bubble
  (`ChatEntry.direct`): their tell, their whisper or question whose text
  is to you (`toYou`), your tell / whisper / question to
  them; group tells keep their marked bubble. Says, emotes, socials and
  undirected whispers and questions are lines as narrates. `formatComm`
  follows the text (`whispers to you` / `asks you` only when said). What
  opens, raises and counts in a chat is unchanged. ADR 0134 addendum.
- **Tests:** typecheck clean; unit 3572 passed; Comm e2e specs 107/108
  (one Firefox pane-buttons test failed once, passed alone; not Comm).
- **Owner's capture (run log, 2026-11-10):** MUME sends a whisper or an
  ask to you as the bare message (`test`), no destination. `toYou` now
  takes a bare text as to you; a bare message is shown whole (fixes a
  cut at apostrophes). Unit 3573 passed.
- **Open issues:** owner to decide: group tells as lines too? should
  only direct talk open a chat and count unread? Not looked at in a
  browser by the session.
- **Next:** owner tests the branch; then merge to `main` and release.
- **Commits:** 6ad20da6, 48463b40, plus this one.
### 2026-11-10 — Fix: Comm and UI lists at the bottom in Safari (branch `fix-safari-scroll-bottom`)

- **Owner's report:** on an iPad, Public opened scrolled to the top after
  a chat, with no `↓ N new` row.
- **Cause:** `AnchoredList` wrote `scrollTop = Number.MAX_SAFE_INTEGER`;
  WebKit's `scrollTop` is a 32-bit `long`, so it wrapped to -1 (the top).
  Every overflowing Comm thread and UI list in Safari, since ADR 0052.
- **Done:** the bottom is written as `scrollHeight`. Unit test with a
  32-bit `scrollTop` model (fails without the fix). ADR 0052 addendum.
  Other scroll writes checked: none affected.
- **Tests:** typecheck clean; unit 3567 passed; `comm-ui` e2e 20/20.
- **Open issues:** not run in WebKit (no build here); owner checks on the
  iPad after a release. Branch `comm-directed-bubbles` still waits for
  the owner's test.
- **Commits:** this branch, from `main`.

### 2026-11-10 — Comm: NPCs in Public, release 0.4.1

- **Done:** `comm.npcs` switch (default off): Public, its snippet and its
  unread leave out `talker-type` `npc` unless on. Comm gear: its own row
  `PUBLIC SHOWS NPCs` (heading style, switch at the right, owner);
  Options → Panes → Communication: `[ ]    NPCs`. ADR 0134 addendum,
  stage 49 file, README. `community-*` shots in `scripts/screenshots.ts`
  (Comm, Statistics, Comm settings; dark and Paper; `-zoom` crops).
- **Tests:** unit 3566 passed; full e2e 934/937, the 3 failures flaky on
  v0.4.0 too (player F11 and popup-focus in Firefox, scripts-settings).
- **Released 0.4.1:** 5e9f6a26, tag `v0.4.1`; Pages deploy green;
  `test:prod` 10/10 against mumecockpit.com.
- **Next:** owner tests 0.4.0/0.4.1 live.

### 2026-11-10 — Stages 49 and 50 merged, release 0.4.0

- **Done:** two owner feedback rounds on stage 49 built (Comm: reply focus,
  spine button, hover meta, grouptell mark, overheard lines, questions as
  chats, Public defaults; Statistics: empty layout, TNL, Kills list, one
  median line). Owner decisions: keep the Statistics slide; veils for
  software-WebRender Firefox; `#perf` overlay at the top left, plain.
  Text audit: About, Options → Comm heading, `#help perf`, README, spec
  rows 48–50. Both branches merged on `release-0.4.0`, then `main`.
- **Tests:** unit 3564 passed; full e2e 935/937 (the two known flaky
  specs, `look-kit-box` and `scripts-settings`, flaky on `main` too).
- **Bench (merged, Comm and Statistics on):** Chromium all budgets and the
  float check pass. Headless Firefox (software): float check passes
  (16.5 ms frames, veils); frame → paint 12.6 / 98 ms vs main 45–50 /
  137–150; keys under play p95 158 ms in one run (main 78–128), the
  software-compositing case; hardware WebRender was 60 fps in stage 50.
- **Released 0.4.0:** 4e5e78e7, tag `v0.4.0`; the first Pages deploy timed
  out at GitHub (syncing files), the rerun went green; `test:prod` 10/10
  against mumecockpit.com.
- **Next:** owner tests 0.4.0 live (stage 49 and 50 test guides; own
  `tell group` form).

### 2026-11-10 — Stage 50: Firefox frame latency (branch `stage-50-firefox-frame`)

- **Done:** matrix of floats over the weather in real and headless Firefox (`bench/frame-matrix.ts`, compositor read over Marionette). Hardware WebRender (the owner's Firefox): 60 fps, text 15 / 25 ms in every case, no problem. Software WebRender (real window or headless): any large framed float drops to ~9 fps while text arrives, text 55–77 / 140–180 ms.
- **Cause:** the even-odd clip that cuts the game text under see-through and clear floats (not the Lykta frame's effects); bisected, CPU on WebRender's software Renderer thread.
- **Fix (ADR 0135):** in Firefox, `FloatVeilWatch` switches to plain veils (page colour) when text stays late for 4 s: software WebRender back to 60 fps and text 10–14 / 20–25 ms; hardware unchanged. With the weather on those users lose the weather inside large floats; the live-image veil (`-moz-element`) kept the look but froze Firefox for 10 s, so dropped. browser-bench `float` section with budgets.
- **`#perf`:** alone toggles a live overlay (fps, worst frame, received → shown, key → send); `#perf report` prints the table (ADR 0047 addendum).
- **Next:** owner test (stage file's test guide): overlay numbers in the owner's Firefox, and a decision on the veil trade-off for software-WebRender users.
- **Open:** small/borderless floats and Paper keep some late frames (p95) in software WebRender. Headed runs were redone on the laptop display after an undock.
- **Commits:** ca654ddb … (see `git log main..stage-50-firefox-frame`).

### 2026-11-10 — Stage 49 build (Comm and Statistics panes)

- **Done:** 49a baseline, settings and pure models; 49b Statistics pane
  (live kill feed, rating, virtual list); 49c Comm pane (chats, Public,
  Group, search, fold-away column, reply line); merged on
  `stage-49-comm-stats`. Fresh review: 9 findings fixed (roster after a
  rebuild, search refresh, spine double-click, colours/unread, reply
  target, hidden timers). Docs: ADR 0134 addenda, ADR 0109, Inv pointers,
  README, test guide.
- **Tests:** unit 3545 passed; full e2e 931/936 on a quiet machine, the
  rest flaky on `main` too (`scripts-settings` double-click 1–3 in 6).
- **Performance:** after-tables in the stage file. To agree with the
  owner: Statistics' slide costs Chromium ~15 ms main thread per kill;
  Comm in Firefox ~1.7 ms more per message; both within a frame.
- **Open:** owner test; the live form of your own `tell group`; Firefox
  large framed float over the weather (main, 12–14 fps headless).
- **Next:** owner feedback, then merge to `main` and release.

### 2026-11-09 — Comm and Statistics panes: mockups round 1

- **Done:** five live mockups each for a reworked Comm pane and a live
  Statistics pane in the Lykta look (`notes/research/comm-stats-mockups/`,
  artifacts in its README). Kill rating relative to the session median.
- **Round 2:** owner chose Comm 2 "Samtal" and Stats 1 "Senaste fångst";
  three variants each (`comm-r2.html`, `stats-r2.html`, links in README).
- **Round 3:** one design each (`comm-r3.html`, `stats-r3.html`).
- **Round 4:** theming per tint/Paper/border/clear, Comm gear in the
  hover buttons, a Group entry (`comm-r4.html`, `stats-r4.html`).
- **Round 5:** Statistics r4 approved. Comm r5: three fold variants
  (`comm-r5.html`).
- **Round 6:** Comm r5 B chosen; r6 has three own-message markings
  (`comm-r6.html`).
- **Round 6:** owner chose "Stilla ton"; Comm and Statistics approved.
  ADR 0134 and `docs/stages/49-comm-stats-panes.md` written.
- **Next:** stage 49a: performance baseline on main first, then models.
- **Open issues:** freeze or re-rate kill ratings; Comm message font.
- **Commits:** this one.

### 2026-11-08 — About text for newcomers, release 0.3.3

- **Done:** side-by-side mockup of the About text, current vs proposed
  (`notes/research/about-rework/compare.html`, 09e18be7). The owner
  approved it with three changes: no `#weather demo`, no "in TinTin++
  syntax", Fonts refers to fonts/README.md. Built in 01083008: Getting
  started follows MUME and covers starting MUME (four beginner links);
  What is inside is shorter; `docs.mume.org` addresses are links. ADR 0132
  addendum.
- **Tests:** unit 3503 passed; about e2e 8/8 (Chromium and Firefox).
- **Released 0.3.3:** f4f503ae, tag `v0.3.3`, Pages deploy green,
  `WC_PROD_URL=https://mumecockpit.com npm run test:prod` 10/10; the live
  chunk carries the new text.

### 2026-11-08 — Stage 48: film published, branch merged

- **Done:** the film is on YouTube. A first HEVC 4K upload broke about
  1 s in the background changes; the H.264 4K re-encode played clean.
  `master.ts` now makes `-youtube.mp4` (H.264 4K, ADR 0133). Also:
  thumbnail (`video/record/thumbnail.ts`), YouTube description,
  manuscript final.
- **Tests:** typecheck clean (root and video); unit 3503 passed; chrome
  and loading e2e 60/60.
- **Merged:** `worktree-agent-aaa28cb01f9b220f5` into main
  (fast-forward) and pushed. Private and generated files (gitignored)
  moved to `video/` in the main checkout; only the latest takes, the
  upload file and the thumbnails were kept. Worktree removed.
- **Open:** "[SYSTEM] Offline replay mode." prints when Enter MUME is
  pressed before `shell.boot()` returns, on a real connection. Fix in a
  later session.

### 2026-11-08 — Stage 48: owner rounds 1–4, film approved

- **Done (subagent):** four owner feedback rounds, each re-recorded and
  re-rendered:
  - pony never labelled; Group and Timers settings shown calmly;
  - panes floating, stacked left of the map;
  - slower fight and barman; Mercenaries set to 20 silver;
  - the Half-Elf spotlight played whole; no montage, no dips.
  The film is 3:42, ending in a music fade from beat 295. The owner
  approved it ("Det här blir perfekt"). 4K made for YouTube, copied to
  ~/Downloads; YouTube description drafted.
- **Open:** the "Offline replay mode" bug (Enter MUME before
  `shell.boot()` returns); branch not merged to main.
- **Commits:** fe377fcc…f0dec365, plus this one.

### 2026-11-08 — Stage 48: presentation film, first full cut

- **Done (subagent, branch `worktree-agent-aaa28cb01f9b220f5`):** the film
  pipeline in `video/` (Remotion + Playwright screencast against a mocked
  MUME feed from the owner's runs, ADR 0133 and addenda); beat grid 81 bpm
  confirmed by ear; banding fixed with PNG capture, lossless intermediate
  and 10-bit masters (the night stays); the whole film from manuscript
  draft 3 in two takes, 3:10, HEVC 10-bit + H.264 in `video/out/` (not in
  git); polish pass: night on every start page, no quote under the end
  card, Timers caption after the spells land. Manuscript is now draft 4.
- **Next:** the owner watches the full cut; polish rounds; 4K for upload.
- **Open:** the owner's verdict on the strike look, the 1 s empty boxes,
  Paper 0.4 s late, 46 fps start page, the montage; whether to fix the
  "Offline replay mode" bug (Enter MUME before `shell.boot()` returns).
- **Commits:** d930c8ed…fcc9f243, plus this one. Not merged to main yet.

### 2026-11-08 — Start menu panel width, release 0.3.2

- **Found:** the live start menu panel was 760 px, not 360 px: the look
  kit's `.wc-lk-box-normal` and `.wc-sm-panel` have the same specificity,
  and the production build loads look.css last (the dev server did not).
  Fixed with `.wc-sm-panel.wc-lk-box`, 6b3c8cab; the owner approved it.
- **Tests:** unit 3503 passed; chrome, loading, phone-esc-menu e2e 67/67.
- **Released 0.3.2:** a6f47b80, tag `v0.3.2`, Pages deploy green,
  `WC_PROD_URL=https://mumecockpit.com npm run test:prod` 10/10; the live
  panel measures 360 px. (The 0.3.1 entry's `test:prod` ran against the
  local build, not the live site.)

### 2026-11-08 — Start menu centred, release 0.3.1

- **Done:** the start menu rows form one left-aligned group centred in
  the panel (3-column grid; the rule under Enter MUME keeps the full
  width), ac4b38dc. Checked at 1200 and 390 px; the owner approved it.
- **Tests:** unit 3503 passed; chrome + phone-esc-menu e2e 47/47.
- **Released 0.3.1:** a3f24b0b, tag `v0.3.1`, Pages deploy green,
  `test:prod` 10/10 on mumecockpit.com.
- **Open:** unchanged from the 0.3.0 entry below.

### 2026-11-08 — Owner feedback round 2, release 0.3.0

- **Round 2 (subagent):** the run log player fills the big box up to the
  frame, the "Run log" plate floats over it; F11 reached nothing because
  the run log page's key layer claimed every key: the frame stack now
  never blocks F11 (only a layer that asks gets it), the player pages let
  F-keys and Ctrl/Alt/Meta shortcuts through, F11 on the run log page is
  its Fullscreen (ADR 0130 round 2). The editor head drops "tt++ profile".
- **Owner:** "nöjd", approved stages 41–47; merge and release as 0.3.0.
- **Tests:** unit 3503 passed; full e2e 920/932 with 11 failures that all
  pass on rerun (several hit by a source edit mid-run); look-kit-box:182
  is load-flaky (6/6 alone), scripts-settings:411 load-flaky since 2b59b705.
- **Released 0.3.0:** merged in 61c2d706, tag `v0.3.0`, Pages deploy
  green, `test:prod` 10/10 on mumecockpit.com. After the
  tag: `scripts/screenshots.ts` drives the new start page (and pins the
  MUME date), README screenshots regenerated (4716afc7, 2679200d).
- **Open:** the settings change lost in a reload under 200 ms; the
  morph's 20–69 ms frames; real-window perf checks of 45–47. Done after
  the release: F11 tested by the owner in a real window; /tmp cleared;
  the 39 merged agent worktrees and their branches removed.

### 2026-11-08 — Owner feedback round 1 on stages 43 and 45

- **Done (two subagents, branch `stage-41-start-page`):** Profile → Editor
  has no "In the text" rail; the buffer fills from the box's left edge,
  Esc in the buffer goes to the views (stage 43, ADR 0128 note). The run
  log player opens in History's big box with the sky paused around it;
  Fullscreen puts the player's own element in browser fullscreen, and
  leaving fullscreen any way puts it back in the box (stage 45 decision 3
  superseded, ADR 0130 note; new `run-log.tsx`, `Shell.openRunLog`).
- **Tests:** typecheck clean, unit 3501 passed; full e2e 924/928 (1 skipped;
  3 failures pass alone: firefox layout:432 after a SWGL graphics crash,
  output:551, scripts-settings:411, which fails under parallel load on
  2b59b705 too).
- **Next:** the owner keeps testing stages 41–47 on the branch.
- **Commits:** 26c20299, 6a461d31, bacb1e1d, d7e4bc32, 9cdc6de5 and the merge.

### 2026-11-07/08 — Build pass: stages 42–47 (every start-menu page)

- **Done (three workflows, ~85 subagents, branch `stage-41-start-page`, not
  merged):** wave 1 stage 42 (kit split, layout B box and morph, controls,
  overlays and Esc rule, Lykta window frame and ESC-menu host, lantern
  CodeMirror and `LookManual`, player core; ADR 0127); wave 2 stages 43–47
  in 19 packages (Profile editor B with L/E/H views, import page and
  receipt, Export B incl. phone; Scripts page C, script editor, manual A;
  History A with Stats/Rate/Delete and player Back + h:mm:ss; Spotlights
  wall and viewer; Credits book, About leaf; ADRs 0128–0132); wave 3
  independent review per stage (24 confirmed findings), visual check,
  perf, 55 findings fixed, kit fold-in, dead-code sweep, docs.
- **Tests (tip d7227385):** unit 3500 passed; e2e Chromium 429/429, phone
  68/68, Firefox 425/429 (3 flakes pass alone: pane-buttons:257,
  script-code-editor:312, player-core:124); build OK.
- **Perf (headed, Iris Xe):** every large page idles at ~60 fps; morph
  still has 20–69 ms frames (target not met); typing p95 ~20–24 ms.
- **Open:** owner questions in each stage file; morph frame target; a
  settings change < 200 ms before reload is lost (old bug, test fixed);
  player Back overlaps the header's first char; /tmp nearly full of old
  vite temp dirs (Chromium crashes in big e2e runs).
- **Commits:** ed0a5922..(this commit).

### 2026-11-07 (afternoon) — Stage 41 rounds 2–4; build pass planned

- **Done:** Enter MUME transition reworked three more times with the owner
  (fade in place, almanac slides down, long zoom, 4 s fade sweeping up;
  6.3 s); wordmark sheen only now and then; case twins show their real
  spelling; owner: "känns okej" for stage 41, merge with the whole later.
- **Planned:** stage files 42–47 (subagents wrote them, one reconciled the
  names and wrote 42), ADR numbers 0127–0132 assigned, build plan
  `notes/research/start-menu-mockups/BUILD-PASS.md` (waves: 42, then
  43–47 in parallel, then integration).
- **Next:** a fresh session runs BUILD-PASS.md.
- **Open:** owner questions listed in each stage file with the default to
  build.
- **Commits:** 48f4e452…(this commit).

### 2026-11-07 (day) — Stage 41 owner feedback, round 1

- **Owner chose:** mithril inlay; round 7 directions for every page
  (recorded in the mockups README, "Round 7 decisions"); player = today's
  player plus Back.
- **Done (subagents, branch `stage-41-start-page`, not merged):** subtle
  mithril tint d for the wordmark, rivets, favicon, loading line and the
  round 6/7 mockups (ADR 0126 addendum); Profile list row actions (Select,
  Edit, Rename, Delete on the highlighted row; ADR 0125 addendum); profile
  name on Profile, not Scripts; Enter MUME folds the page, zooms the sky,
  fades into the game in 1.5 s (ADR 0125 addendum); a Credits e2e test
  no longer finishes endless animations.
- **Next:** owner re-test on the branch; then merge and release; then the
  stages for the other pages from the round 7 decisions.
- **Open:** the in-game window kit's cyan border stays for now (owner);
  defaults proposed for the unanswered questions (letters, Changed
  column, quote ink, sheen, case-only names, round 7 details).
- **Commits:** 7e30969…(this commit).

### 2026-11-07 (night pass) — Stage 41 built on a branch; round 7 mockups

- **Done (subagents, branch `stage-41-start-page`, not merged):** the new
  start page per the Baseline. ADR 0124 sky engine (`src/start/sky/`, own
  module, lazy chunk; calm weather director by game time), ADR 0126
  wordmark (cyan inlay, tint c "Turkos") and "M" favicon, ADR 0125 start
  surface and lantern kit (new-look frames over the sky; old frames on the
  grid as before), Profile list in the new look, ADR 0083 addendum (first
  paint draws the sky and wordmark in place; inline script 24.0 → 17.2 KB
  gzip). About/README/notices/spec/Inv texts. Independent review: three
  small fixes (failed sky mount cleanup, DPR change, cached wordmark box).
- **Tests:** unit 3219 passed; e2e 731/734 in each of two full runs; every
  failure passes alone (load flakes: import, map, map-tilesets, editor
  khazdul scroll in Firefox, script-panes). Perf (build,
  Iris Xe, headed): Chromium ~56 fps, Firefox 54–59 fps at 1728×1000@2 and
  390×844@3; backdrop glass costs nothing measurable.
- **Round 7 mockups** (not built; review pages and the owner's open
  questions in the mockups README): big-page layout, Profiles, Scripts, History and players,
  Spotlights, Credits and About, with in-game windows for the editors.
- **Next:** owner tests stage 41 (test guide in the stage file) and picks
  directions in round 7; then merge/release 0.2.7 and plan the sub-page
  stages.
- **Open:** quote pale on bright days (dark ink needs a lower threshold);
  wordmark sheen may cost 2–4 fps; `skyFreeze` paints no snow; README
  screenshot is the old page; names differing only in case look alike in
  Cinzel caps.
- **Commits:** efdbfae..(this commit).

### 2026-11-06/07 — Start page redesign: mockup rounds 1–6

- **Done:** owner Q&A and six mockup rounds with subagents in
  `notes/research/start-menu-mockups/` (README has every round, the owner's
  feedback and the **Baseline**; briefs `BRIEF*.md`). Chosen: the "Lyktans
  väg" direction, sky only (landscape dropped), quote style A, wordmark 3
  "Inlagd metall" with a **cyan-metal** inlay like the old pixel logo,
  favicon "M", almanac bottom right, no lanterns in the UI.
  Reference mockup: `round6/logo-3.html`.
- **Next:** the night pass in `notes/research/start-menu-mockups/NIGHT-PASS.md`:
  build stage 41 (`docs/stages/41-start-page.md`) on branch
  `stage-41-start-page`, not merged; mockups for every other page reached
  from the start menu (now incl. Spotlights and the run player; big pages
  in a near-full-window box); the in-game editor windows in the new look.
- **Open issues:** perf of the sky on real phones; first paint (ADR 0083)
  must be redesigned; the phone ESC menu still uses the pixel banner.
- **Commits:** 9e77537…(this commit). Round 2–6 shots are local only
  (gitignored).

### 2026-11-05/06 — Stage 40: Lantern pane look ("Lykta"), release 0.2.6

- **Done (subagents, branch `stage-40-lantern-panes`, unmerged):** ADR 0123.
  40a frame: iron band, riveted brackets, centred hood with Cinzel title
  (bundled, also in the HTML replay), lamp-lit window, glow in the gap;
  rim blur strips removed. 40a+ (owner): hood moves left on narrow panes,
  hover buttons on an iron shelf over it. 40b Group/Timers frosted cards
  and tube bars. 40c Paper: three proposals, owner chose P2 pewter and
  brass, and pale tint washes on a light page (Comm 4.5:1). 40d perf,
  docs, test guide.
- **Tests:** unit 3175 passed; e2e 727/730, three load flakes pass alone.
- **Perf:** Chromium same or better (a `:has()` drag guard cost 1.7 ms per
  flush, fixed with `data-shield`); Firefox painted frames 1–3 ms dearer
  (the band's gradient layers), all far under a frame.
- **Owner test (2026-11-06):** "mycket nöjd"; one fix: on Paper the
  band's dark outer edge now runs over the hood's top (also the shelf).
- **Released 0.2.6:** merged, README screenshots regenerated (the scripts
  shot fixed for the stage 38 Scripts page), tag `v0.2.6`, Pages deploy
  green, `test:prod` 10/10. Unit 3175 passed.
- **Next:** further lantern polish when the owner asks; the next pane
  redesign on the Group/Timers template.
- **Open:** Firefox band paint cost (cheaper band changes the look, or a
  cached rim image); Character dim labels on Paper (pre-existing). The
  flaky `layout.spec` "a drag shows its cursor on a shield" (also on main)
  is fixed: it pressed a float handle before the drop's relayout (74/74).
- **Commits:** 7de9a55..f33581e, merged in 191e841.

### 2026-11-05 — Pane look research ("Lykta")

- **Owner brief:** give the pane content depth and a softer, playful look
  matching the frame; then: frame and content must feel like one object.
- **Done:** three mockup rounds (5, 10 and 10 designs; subagents built
  rounds 2 and 3). The owner chose round 3 variant **17 "Lykta"** (lantern)
  as the new look for all panes. Mockups, sources and decisions in
  `notes/research/pane-lantern-mockups/` (README first).
- **Owner decisions:** all panes; title centred; outer glow kept but within
  the gap between panes; light (Paper) in the same stage; build carefully
  in a new session.
- **Next:** stage 40. Write `docs/stages/40-lantern-panes.md` (spec §5 has
  no entry: plan from the README), read `src/panes/frame.ts`,
  `src/layout/layout.css`, `src/weather/weather.css`, ADRs 0091, 0095,
  0122, then an ADR for the new frame before building. No code changed.
- **Commits:** this one.

### 2026-11-04 — Stage 39: Group and Timers panes, modern look

- **Owner brief:** leave the TUI look for Group and Timers (template for
  the other panes): icons with hover info, nicer bars, players vs NPCs,
  the fight, sanctuary as a key spell, blinds and charmies told apart.
- **Done:** four mockup rounds (canvases KQz9apKUpo9YMW5xhTscxf and
  14CWg5ad7j3Ut4rcywkBon); the owner chose 3c. ADR 0122. Built by
  subagents: 39a model (GMCP member fields, fight, away), settings v4 with
  migration, icon set and Auto palette, Sanctuary timer group with
  sanctuary on others (timed after your cast); 39b Group pane (DOM, fight
  zone, statuses, away modes, tooltips, gear); 39c Timers pane (bars or
  circles, flow or grid, headers, time text, ending-soon signal, colour
  picker, gear); 39d `state.group` fields, docs, e2e, test guide.
- **Tests:** unit 3165 passed; e2e 726/728, the two Firefox failures pass
  on re-run (outside this stage).
- **Owner rounds (2026-11-04/05):** Herblores group first with a + menu,
  claw foe icon, no divider, opponent alone when you tank, Fight card
  setting (off by default), solid bars, aligned one-line rows, icon pulse.
  Approved ("tillräckligt bra för att vi ska köra på detta").
- **Review and performance:** code review fixed (Group split into model and
  DOM, keyed rows, shared helpers); play speed unchanged vs main, pane
  updates cost ~1–1.5 ms more per frame (details in the stage file).
- **Optimisation round:** Group rows set values in place, fills by
  transform, Timers fills in half-percent steps, live tooltips, no layout
  reads on the tick; Group update frames back at main's level in Chromium
  (2.3–2.4 ms), Firefox 1.8–1.9 ms (main 1.0–1.1), all far under a frame.
- **Released 0.2.5** (stages 38 and 39): merged to main, tag `v0.2.5`
  pushed, Pages deploy green, `test:prod` 10/10 on the live site. Final
  checks: unit 3168 passed, build OK, e2e 726/728 (two unrelated Firefox
  flakes, 24/24 on re-run).
- **Next:** the owner's next pane (Character, Comm or UI) on the Group and
  Timers template.
- **Open:** recasting sanctuary on a glowing member keeps the old
  estimate; one-line Group fight row has no names; tiny Timers panes.
- **Commits:** 11c50a2..187a6b8 on `stage-39-group-timers`, merged.

### 2026-11-04 — Stage 38: Scripts page (layout A)

- **Owner feedback:** the Scripts page's help crowds out the settings, is
  hard to read in a small window, settings are not editable, and the
  right side does not visibly belong to the selected script.
- **Done:** four mockup directions on a design canvas
  (https://claude.ai/artifact/AnegkBudftdxxgbKjL9ZiZ); the owner chose A
  (pure TUI). ADR 0121; built by a subagent: framed detail joined to the
  selected row, settings controls saved at once, RESET ALL, typeset help
  in its own scrolling box, `@setting` ranges/steps/units/`choice`,
  `## ` help headings, `--c-panel` role, bundled headers updated.
- **Tests:** unit 3112 passed; e2e 711/712 (one flaky phone About
  scrollbar drag, not touched by this stage).
- **Owner feedback:** no join between the selected row and the frame, no
  `┤ ├` round the name (650d036). Approved; merged to main, not released.
- **Next:** the owner's further changes, then a release (0.2.5).
- **Open:** flaky phone About scrollbar-drag e2e (not this stage).
- **Commits:** 34f9b1d..650d036 on `stage-38-scripts-page`, merged.

### 2026-11-04 — GMCP Group research (between stages)

- **Owner question:** what does GMCP tell you about group mates
  (player/NPC, race …)? Answered from the owner's run exports and MUME's
  `help gmcp group`; the owner wants it documented ahead of a pane review.
- **Done:** `notes/research/gmcp-group.md` (fields, types, evidence,
  open questions, review inputs); ADR 0120: NPC members are room-scoped,
  players are not (Cockpit ADR 0096 was wrong for players). Corrected
  Inv §2.3/§8.2, spec §2.4, MMapper note §7, `group.ts` header, script
  manual, API reference, mercenaries help. No behaviour change. Unit 3091.
- **Open (for the Group pane review):** `enemy`/`neutral` players bypass
  Show players and run log composition (`type === 'ally'` only); status
  flags, `position`, `room` unused; points needing a live capture are
  listed in the note.
- **Commits:** this one (on `main`, after the 0.2.4 release).

### 2026-11-04 — Stage 37 profile editor LITE keys (released 0.2.4)

- **Owner brief:** `n` on the kind row (ACTIONS, HIGHLIGHTS …) adds an
  entry without going into the list; Ctrl+F / Ctrl+H only in EDIT and HELP.
  Owner's answers: Del stays list-only; Ctrl+F / Ctrl+H in LITE do nothing
  (not the browser's either); `n` on kind row and list only.
- **Done:** ADR 0119 (supersedes ADR 0070's LITE part), kind-row footer
  hints, dead LITE-search plumbing removed; e2e in editor, manual-find and
  profile-apply. Unit 3091 passed; e2e 698/699 (Firefox map-background
  reload, IndexedDB abort under load, 18/18 on rerun).
- **Owner:** "Fungerar bra. Publicera." Merged (20412fe), 0.2.4
  (4390c69), build:pages green (local smoke 10/10), tag v0.2.4 pushed.
- **Open:** the Pages run (41877258239) was still queued after 15 min at
  session end; check it deployed (live `release.json` 0.2.4) and run
  `npm run test:prod`.
- **Commits:** bebb6d4, 0fcf459, 4faeff6, 20412fe, 4390c69, this log.

### 2026-11-04 — Stage 36 tileset picker (released 0.2.3)

- **Owner brief:** checkable previews instead of the Tileset dropdown;
  Shimrod alternating shows all four seasons (variant A, quadrants); five
  per row, tilesets last, the popup must not grow.
- **Done:** mockup (`notes/research/tileset-picker-mockup/`), ADR 0118,
  built on branch `stage-36-tileset-picker`: pre-rendered previews
  (`scripts/build-tileset-previews.py`, 8 PNGs, ~120 KB), `CardGrid`
  control, Mapper page reordered. Mapper 484 px vs Appearance 538 px,
  popup 599 px unchanged. Unit 3091 passed; e2e 694/695 (the known flaky
  script editor Ctrl+F); prod smoke at a subpath green.
- **Owner:** "Default" renamed MMapper (round 1); approved, merged and
  released in 0.2.3 (tag `v0.2.3`).
- **Next:** open owner tests from earlier stages (stage 33 on the live
  site), the phone stage.

### 2026-11-03 — Stage 35 split scrollback (built, owner testing)

- **Owner answers:** no snap back on send while split; always on, no
  setting; computer first, touch keeps today's behaviour; 30 % default;
  the divider should look like one and show a drag cursor.
- **Done:** ADR 0117; built on branch `stage-35-split-scrollback`
  (OutputPane split, divider rule with drag, tail clones, NAWS from the
  whole window, `settings.output.splitShare`, no snap while split, off on
  touch and in the players); review fix: a selection stays in its half.
  Unit 3086 passed; output/scrolling/smoke e2e green in both engines.
- **Open:** full e2e had 2 failures outside the output pane (phone
  scrollbar drag, flaky on the base too; script editor Ctrl+F under
  load). Hover on Paper is subtle.
- **Owner:** "känns bra"; rule made grey like the scrollbar; approved.
  **Released 0.2.2**: tag v0.2.2, Pages deploy passed, `test:prod`
  against the live site 10/10.

### 2026-11-03 — Split scrollback (investigation, no stage)

- **Owner brief:** while scrolled back, keep live rows at the bottom of the
  game window (split screen), gone at the bottom, draggable border; only if
  nothing else gets worse. Investigate thoroughly.
- **Done:** `notes/research/split-scrollback.md`: feasible inside the output
  pane, no cost at the live tail; design (flex divider + cloned tail, NAWS
  from `.wc-output`, player off), cost, risks (ADR 0045 e2e tests, phone
  touch scrolling), files a stage would touch.
- **Next:** owner answers Q1–Q4 in the note (snap on send, default on with
  an off switch, phone, default size); then a stage.

### 2026-11-01 — Phone review (brainstorm, no stage)

- **Owner brief:** a broad review of the phone experience, phone first;
  not every feature on the phone; start and ESC menus not made for touch.
  Many questions first; mockups in several directions. Desktop must not be
  affected in any way.
- **Done:** code inventory and a 58-shot Playwright tour of today's phone
  UI; owner answers recorded; `notes/research/phone-review.md` (findings,
  principles, keep/simplify/new/computer-only map, three directions,
  details, open questions, a possible stage plan). Design canvas (artifact
  `LDJAQLb64W4Cnzkw4zfz56`): overview, today, directions A Terminal, B
  Hybrid, C Touch-native (13–14 screens each, L1 and L2), text width W01–05,
  tablet T01–03, platform and start pages P01–05.
- **Parked** by the owner the same day as a side quest: no choices now,
  resumed when phone support gets real effort (not soon). Then: owner
  picks a direction and answers §7 of the note; maybe an intent Goal 12
  amendment, spec and a phone stage. Canvas sources, brief, tour scripts
  and key shots saved under `notes/research/phone-review/`.
- **Commits:** `7759b7a`, plus the parking commit.

### 2026-11-01 — Stage 34 (menu surfaces follow the background)

- **Owner brief:** menus blend badly with some backgrounds, worst on
  Paper; make them harmonious, broad review.
- **Done:** `src/theme/surface.ts` derives `--sf-*` from the terminal
  background on every themed root (ADR 0116): a light card on Paper, a
  tinted panel on dark themes, black unchanged. Subagent swept menu bar
  popups and tooltip, Exit, settings/gear popups and control kit, player
  chrome, Spotlights card (kind colours fitted, `--kind-*`), window title
  bars. Unit 3073 passed; 17 related e2e specs 208/208. Screenshots on
  five backgrounds reviewed.
- **Owner:** "looks fantastic", approved. **Released 0.2.1**: tag
  v0.2.1, Pages deploy passed, `test:prod` 10/10.
- **Commits:** 764bff5…(this commit).

### 2026-11-01 — Stage 33 (full-width Scripts, Export Editor redesign)

- **Owner brief:** Scripts and the Export Editor leave black bands on a
  wide screen; the Export Editor feels clumsy (exclude from here, the
  `FORMAT: HTML` toggle). Owner picks: range selection, two export
  buttons, a panel on the right (ADR 0115).
- **Built** (subagent): Scripts help fills the width; the editor's log
  fills the width, drag/Shift selection, `excludeRange`/`includeRange`,
  HTML REPLAY / TEXT FILE, narrow fallback. Unit 3053; export, scrolling
  and scripts e2e 52/52. Full e2e had a few flaky failures elsewhere
  (load 17–21), all green on re-run.
- **After the owner's look:** About fills the width (scrollbar at the
  edge, text up to 110 cells). New-player defaults: the map clear and
  about 58 % of the dock (ADR 0092 addendum). Full e2e 673/675, the two
  Firefox failures green on re-run.
- **Released 0.2.0** at the owner's request (a minor bump for the
  larger changes): tag v0.2.0, Pages deploy passed, `test:prod` 10/10.
- **After 0.2.0:** Discord post drafted and 10 shots made
  (`npm run screenshots` with `WC_SHOT_OUT`, `discord-*` shots; the
  README `exporteditor` shot fixed for the new editor, `docs/img/` not
  refreshed). Fullscreen in the run log and Spotlights boxes (not on a
  phone). A width sweep found Close 5 px outside the box in Firefox
  (flex-basis spacer) and overflow at 320 px: fixed with a `data-tight`
  step and capped popups.
- **Tests:** full e2e 672/681; 8 of the 9 failures green on re-run.
  `phone-scrollbar-drag` (About thumb) fails about half the runs under
  parallel load (scrolls 43 px, allows 27), with the old About too:
  flaky, not today's change. Open.
- **Next:** menu background colours (owner); owner test 33; release
  later. Open: panel labels are centred
  (a little ragged); light-theme selection band unseen.
- **Commits:** 1c9744a…(this commit).

### 2026-11-01 — Stage 32 (players and the start menu)

- **Owner brief:** run log player and Spotlights out of the TUI look;
  ±10 s steps; Spotlights filter into the info card; panes and display
  icons; start page without Options, Scripts under Profile.
- **32a built** (subagent): start menu, texts, tests via the phone ESC
  menu for the TUI Options frames. Unit 3045, e2e 667/667.
- **32b:** mockups A (compact box, rail), B (timeline in the box),
  C (full-width bar), Spotlights and run log each, clickable, on the
  canvas; source `notes/research/player-mockups/`.
- **Owner pick:** A with changes (speed arrows, header kept, kind icons,
  slimmer rail, HTML replays too); revised as A2 on the canvas.
- **32c built** (subagent, ADR 0114): box, Panes/Display popups, rail
  with kind icons, Spotlights card with the filter (gear gone), ±10 s
  keys, HTML replay, phone widths. Unit 3046, e2e 671/671.
- **Released 0.1.78** at the owner's request, to test with real
  Spotlights: tag v0.1.78, Pages deploy passed, `test:prod` 10/10.
- **Owner:** tested on the live site, approved. Stage 32 done.
- **Stage 30 closed on desktop:** 30e (Spotlights) and fullscreen OK;
  tablet and phone left for a later phone stage with improvements.
- **Next session:** start-page menus to improve (the owner brings the
  list).
- **Commits:** d728229…(this one).

### 2026-11-01 — Stage 31 (menu bar clock, weather smoothness)

- **31a:** clock mockups on the owner's canvas (A–I); owner picked I2,
  a ghost sun or moon in a time-left ring, no time text; `~` at hour
  precision, empty slot with tooltip when not synced. Built
  (`src/menubar/bar-clock.ts`, ADR 0099 addendum); look approved.
- **Sunlight rule fixed:** the owner saw day an hour late. Cockpit logs:
  sunlit from "The sun rises in the east." (dawn hour) to "The night has
  begun." (dusk + 1). One rule for clock, sky, almanac and scripts; the
  sunrise turn runs the hour before dawn (ADR 0093 addendum).
- **31b:** snow ran at an even 30 fps, read as jerky; now 60, birds
  10 → 30 at sub-pixel places (ADR 0113, research note). `#weather demo
  snow`, `birds`, `rain` for testing without the console. Owner: looks good.
- **Tests:** unit 3045 passed; e2e full 666/667 after 31a (one load
  timeout), clock/weather/almanac specs green after the rule fix.
- **Owner:** weather looks good, birds at 60 (e8ccfef); the sunlight rule
  taken as right, checked while playing. Stage 31 done. Full e2e 666/667
  (phone-scrollbar-drag, the old flake, green alone).
- **Released 0.1.77** (stages 30 and 31): tag v0.1.77, Pages deploy
  passed, `test:prod` 10/10 against https://mumecockpit.com.
- **After the release:** owner confirmed the clock and the sky turn at
  the right time in play. Shooting stars at the screen's rate while one
  is on (f0330a3, ADR 0113 addendum); unreleased.
- **Next:** the owner tests (30e Spotlights guide; 30f tablet, phone),
  then a session to improve run logs and Spotlights from that feedback.
- **Commits:** 7201af9…cd95b35.

### 2026-11-01 — Stage 30f approved on desktop

- **Owner:** 30f guide items 1–4, 6–8 OK in Firefox. Item 5 (Chrome
  fullscreen) untested, no Chrome; 9 (tablet) and 10 (phone) later, with
  the deferred 30e test.
- **Roadmap:** stage 31 added for the next session (31a clock mockups,
  31b weather smoothness); release after it, device tests after that.
- **Next:** stage 31.
- **Commits:** d305101, this one.

### 2026-11-01 — Stage 30f build (ESC menu removed on desktop and tablet)

- **Done:** where the menu bar exists the ESC menu is never mounted. Esc:
  scrolled back → popup → window → Exit popup in fullscreen → nothing.
  `#menu` prints a hint naming the bar's commands; `☰` phone only; dead
  ESC-menu-beside-the-bar paths removed; phone unchanged (ADR 0112,
  addenda 0075, 0099, 0100, 0103, 0107, 0108, 0109). Spec §2.6 now "Menu
  bar and ESC menu"; help, manual, README updated.
- **Tests:** unit 3022 passed; full e2e 661/661. ESC menu specs moved to
  `phone-esc-menu.spec.ts`; desktop specs go through the bar.
- **Open:** `underscores.spec` lost its ESC-header target (no
  replacement found); `docs/img/appearance.png` not regenerated (script
  scene now uses the Settings popup).
- **Owner round 1 (same day):** `#menu` hint OK, nothing missed; Esc
  with nothing open now opens the Exit popup, in and out of fullscreen
  (ADR 0112/0103 addenda). e2e 654/661 on the full run: 4 ours (fixed,
  green), 3 load flakes (editor underscores, output selection; green
  alone). 30e test postponed further.
- **Next:** owner test of 30f in the browser, later 30e; then stage 30
  verdict and release.
- **Commits:** 8b98503, c9d57b0…46c860a, 0d58db4, round 1, this one.

### 2026-11-01 — Stage 30e build, pane bar script removed

- **Owner:** 30d approved; ESC → Statistics may go in 30f. The pane bar
  script goes entirely (the menu bar's Panes popup replaces it).
- **30e (built in a parallel worktree, merged e84482d):** Spotlights
  filters by kind, character and period; gear in the reel's control box
  opens a settings popup (control kit), the reel rebuilds live; Credits
  follows; filtered empty pages offer `Settings…`; Options → Spotlights
  removed on every device (ADR 0110, ADR 0032 addendum).
- **Pane bar:** bundled `panebar` removed; settings v3 drops its slot,
  the library its stored data; Lua pane API kept (ADR 0111).
- **Tests (merged main):** unit 3019 passed; full e2e 652/653, the one
  (`phone-scrollbar-drag`) fails as often on 92e6a0f under parallel load:
  an old flake, not ours.
- **Next:** 30f (ESC menu removed, incl. Statistics). The owner tests
  30e later and brings feedback then.
- **Commits:** 0297326…a9b30b5 (30e), b5a51a2…3690cc1 (pane bar),
  e84482d, 1be7ffe, this one.

### 2026-11-01 — Stage 30d build (Statistics pane)

- **Done:** 30d build plan. Built-in pane `statistics`, off by default,
  an auto float centred over the game text (80×24); not on the phone or
  in the player. View from the chrome chunk, one renderer shared with the
  ESC frame and History → STATS; wide and narrow layouts; live at most
  1 Hz, idle when hidden; `Run ended` / `No run yet` (ADR 0109, ADR 0018
  and 0065 addenda). `LiveRuns.chainEvents()` fix for unrecorded live runs.
- **Tests:** unit 3002 passed; full e2e 653/655, the 2 (one expectation in
  `chrome.spec.ts`) fixed and green on rerun.
- **Open:** pane bar leaves Statistics out (owner asked in the guide);
  the latest run is per tab, so `No run yet` after a reload.
- **Next:** owner test of 30d; merge 30e from its worktree (built in
  parallel), then 30f.
- **Commits:** 272b3b1, 3335c3e…af729c3, this one.

### 2026-10-31 — Stage 30c approved

- **Owner test:** round 1 approved ("Feels OK now"). 30c is done.
- **Not released:** 30a, 30b and 30c are on `main` after 0.1.76.
- **Open:** none from 30c.
- **Next:** 30d (Statistics pane: adaptive layout, latest run).
- **Commits:** d76c0f4, and after it the two small items: a swatch
  click selects the colour into the hex field (it could not be typed in;
  Picker… opens the native picker, ADR 0107 addendum); `panebar.lua`
  help points to the Panes box.

### 2026-10-31 — Stage 30c round 1 (font names, popup focus, Tab)

- **Owner feedback:** test items 1–4 OK. Font list in its own fonts
  (done, ADR 0107 addendum). Tab must not take the keys from the game;
  popups should take the keys on open, Esc gives them back; a mouse click
  keeps them in the popup (asked).
- **Done:** Tab/Shift+Tab in the input never move the focus (macro and
  autosuggest still work); bar icons and the Reconnect button out of the
  Tab order; bar and gear popups focus on open, Tab wraps inside, Page
  Up/Down scroll them; a focused window lets go for a popup (ADR 0108).
- **Tests:** unit 2984 passed; focus-related e2e 52/52; full e2e 634/649,
  the 15 (14 Firefox under load, the Ctrl+F flake) passed on rerun.
- **Next:** owner test of 30c round 1, then 30d (Statistics pane).
- **Commits:** 1b4a0c5, 419fb82…7f5c52c, this one.

### 2026-10-31 — Stage 30c build (Settings popup, pane gears)

- **Done:** 30c build plan. Settings popup (Appearance with preview and
  palette picker, Text input, Mapper, Weather effects) in a modern ghost
  control kit, a Preact surface in the chrome chunk adopted by the bar's
  one-popup rule; `#settings` toggles it (ADR 0107, ADR 0099 addendum).
  Gear button on Map, Comm, Timers, Group opening their settings beside
  the pane, closed when the pane hides (ADR 0095 and 0107 addenda).
  Options → Panes → Appearance on the phone only. Shared option models
  (`mapper-model.ts`, `pane-options-model.ts`) keep the TUI pages working.
- **Tests:** unit 2971 passed; e2e settings-popup 14/14, pane-gear 5/5
  (both browsers); full e2e 632/633 after part 2, the one failure
  (firefox loading.spec) passed on rerun.
- **Open:** native colour picker blocks typing in the hex field while
  open; `panebar.lua` help still names Options → Panes → Appearance;
  script manual says "Panes box" also for the phone.
- **Next:** owner test of 30c, then 30d (Statistics pane).
- **Commits:** 82d5ebd…65a6f8d, this one.

### 2026-10-31 — Stage 30b approved

- **Owner test:** 30b with round 1 approved ("Seems to work").
- **Not released:** 30a and 30b are on `main` after 0.1.76.
- **Open:** profile tickers restart and `#delay`s drop on each apply.
- **Next:** 30c (Settings popup, gear on Mapper, Comm, Timers, Group).
- **Commits:** this one.

### 2026-10-31 — Stage 30b round 1 (profile applies in place, scrollbars)

- **Owner feedback:** profile changes must apply with the window open;
  scrollbar thumbs could not be dragged.
- **Done:** LITE applies at commit points, Ctrl+S in LITE/EDITOR, quiet
  applies, held-back invalid entries, edits rebased onto outside changes
  (typed settings, variables) via `ProfileStore.subscribe`, session
  variables kept on apply (ADR 0105). Thumb drag on every TUI scrollbar
  via `barPress`; Commands box wraps again (ADR 0106).
- **Tests:** unit 2934 passed; e2e related specs 174/174 after merge;
  agents' full suites green after reruns/fixes.
- **Open:** each apply restarts profile tickers and drops `#delay`s.
- **Next:** owner test of 30b, then 30c.
- **Commits:** b648572…88ec5dc, this one.

### 2026-10-31 — Stage 30b build (windows)

- **Done:** Profile and Scripts as movable, resizable windows (cell-snapped,
  min 60×18, kept on screen, remembered globally), focus follows clicks,
  one key owner among frame stacks, X/Esc through the unsaved prompts,
  Esc order in the input, Exit popup warning (ADR 0103). Lite view: tabs
  centred, list/detail and list columns in halves, Commands fills the
  height, hints panel gone (ADR 0104). Owner request: Esc in fullscreen
  opens the Exit popup (Keyboard Lock, Chromium only).
- **Tests:** unit 2910 passed; e2e windows/editor/menubar/scripts-page/
  typed-settings 142/142 after the merge; full e2e before the merge
  575/580, the 5 passed on rerun.
- **Open:** ESC menu's Exit session discards window edits without a
  warning (menu goes in 30f); success flash after Apply not seen (window
  closes with the editor).
- **Next:** owner test of 30b, then 30c.
- **Commits:** c3e728a…aaa3cfc, this one.

### 2026-10-31 — Stage 30a approved

- **Owner test:** round 2 approved ("Feels good now"). 30a is done.
- **Not released:** 30a and its rounds are on `main` after 0.1.76.
- **Spec:** §2.3 points to the dock geometry ADRs (0012, 0101, 0102);
  §2.4 Clock row names the menu bar.
- **Next:** 30b (window frame; Profile and Scripts as windows).
- **Commits:** 5dc7a73, this one.

### 2026-10-31 — Stage 30a round 2 (bar placement by room to type)

- **Owner feedback:** keep the bar left of the right dock when there is
  room; under the right dock only when typing room is short.
- **Done:** the allocator keeps the input row in the game column (right
  dock down to the bottom dock) when the field gets >= 50 cells beside
  the bar, else round 1's layout; decided from columns only, no flapping
  (ADR 0102, amends 0101). Bottom dock full width in both.
- **Tests:** unit 2885 passed; full e2e 560/560.
- **Open:** whether 50 cells is the right switch point (owner test).
- **Next:** owner test of 30a, then 30b.
- **Commits:** 6d9caae, d5f064f, 43c3344, 9e758b3, b6598eb, this one.

### 2026-10-31 — Stage 30a round 1 (dock structure, pane bar default)

- **Owner feedback:** the bar must not sit left of the right dock; the
  pane bar script off by default (likely removed later).
- **Done:** `panebar` dropped from the new-user scripts (ADR 0078/0092
  addenda). New dock structure (ADR 0101, amends 0012/0014): right dock
  ends above the input row, the input row and bar reach the screen edge,
  bottom dock spans the full width under the left dock. Input row now
  before the panes in DOM order (a Chromium layer clipped accents).
- **Tests:** unit 2876 passed; targeted e2e 216 passed; full e2e 555/558,
  the 3 failures pass on rerun (script-editor Ctrl+F known flake).
- **Open:** `spec.md` still shows the old geometry (ADRs carry it).
- **Next:** owner test of 30a incl. round 1, then 30b.
- **Commits:** 496c265, fc42445, 0baf57e, 580a4fb, 9b03dac, 7332682,
  3fe6b5d, this one.

### 2026-10-31 — Stage 30a build (menu bar)

- **Done:** menu bar in the input row on desktop and tablet (`src/menubar/`):
  clock with SVG sun/moon, link dot only on a bad link, styled tooltips,
  Panes popup (show/hide, Reset layout), Exit popup (rating, Y/Esc),
  fullscreen, Disconnected notice; `#profile #scripts #panes #settings
  #fullscreen #exit`. Profile/Scripts/Settings open the ESC menu at that
  frame until 30b/30c. ADR 0099 (bar), ADR 0100 (notice; the ESC menu
  auto-opens on a drop only on the phone).
- **Tests:** typecheck clean; unit 2869 passed; e2e menubar 12/12; full
  e2e 554/556 (script-editor Ctrl+F flaky before this work, map-tilesets
  only under full-suite load).
- **Open:** tablet not tried on a device; the menu bar code is also in
  the HTML replay bundle (small, could be lazy).
- **Next:** owner test of 30a, then 30b.
- **Commits:** 96184a3, 6172c23, b11005a, 8796d12, 2d8be47, f79ecea,
  fb283ee, this one.

### 2026-10-31 — Stage 30 spec (fixed menu)

- **Owner brief:** remove the in-game ESC menu; every setting reachable
  live from a menu bar or from its pane; movable windows; Statistics as a
  pane; Spotlights settings in the reel (kinds, characters, period).
- **Done:** a question session (28 decisions). The spec S1–S10 and the
  steps 30a–f are in `docs/stages/30-fixed-menu.md`; the stage 30 row in
  spec §5 is updated. Look: mockup 2, ghost icons.
- **Mockups:** six 30a artboards on the owner's canvas (bar, Panes,
  Settings, Exit, pane gear, windows); source in
  `notes/research/fixed-menu-mockups/30a-*`. Round 2 after owner
  feedback: link dot only on a bad link, plain cyan-bordered windows,
  one separator less, scroll icon for Scripts.
- **Approved:** the owner approved the 30a mockups after round 2.
- **Next:** build 30a in a new session (stage file, steps table).
- **Canvas quirk:** artboards holding the Window mockup's plain text kept
  appearing on the canvas (likely a paste on the canvas); removed.
- **Open:** technical defaults marked *(Claude)* in the spec become ADRs
  as they are built.
- **Commits:** this one.

### 2026-10-28 — Phone tab keys (side task)

- **Player request:** on a phone with a physical keyboard, keys to jump
  between tabs (Ctrl+1 game, Ctrl+3 map …).
- **Done:** in the phone layout Ctrl+1…9 and Alt+1…9 select the strip's
  tab by position (1 = GAME); a bound macro wins (ADR 0098). E2E in
  `phone-layout.spec.ts`; full unit suite green.
- **Released 0.1.76:** tag v0.1.76, Pages deploy passed, `test:prod`
  green against `https://mumecockpit.com` (the github.io URL in ADR 0028
  now 301-redirects there; use the custom domain for `WC_PROD_URL`).
- **Open:** whether Android Chrome lets the page see Ctrl+digit; the
  player tests (Alt+digit is the fallback).
- **Next:** stage 30 design (fixed menu), from its stage file.
- **Commits:** 04cc86c, 05c34c7, this one.

### 2026-10-22 — iPad page scroll (side task, reverted)

- **Owner report:** on the iPad the page scrolls to a black strip below
  the input pane / start footer; a swipe up leaves fullscreen.
- **Tried:** the phones' visible-area layout for all touch devices
  (7e6212f). On the iPad the strip got larger and the on-screen keyboard
  would not open. Reverted (no ADR kept).
- **Owner decision:** leave it; the fullscreen button is enough.
- **Open issue:** the iPad strip and the swipe-up fullscreen exit remain
  (known, accepted for now).
- **Next:** stage 30 design (fixed menu), from its stage file. The
  fullscreen button is unreleased (after 0.1.75).
- **Commits:** 7e6212f, 759edc3, this one.

### 2026-10-22 — Fullscreen button on touch (side task)

- **Owner request:** fullscreen out of the menus; a discreet button in the
  top right corner, phones and iPads only.
- **Done:** menu rows removed (start menu back to 7 rows). Faint fixed
  icon button top right on touch devices with page fullscreen (ADR 0097);
  removed after a refused request (Firefox on iPad). Unit suite and the
  chrome/loading e2e specs pass; checked with `?touch=1`.
- **Owner feedback:** bigger, a bit more visible, further in: 44 px, 50 %,
  12 px from the corner.
- **Owner test:** works on the iPad.
- **Commits:** ffea52c, ede54e7.

### 2026-10-22 — Fullscreen menu row (side task)

- **Owner request:** fullscreen as a row in the start menu and the ESC menu.
- **Done:** `Fullscreen` / `Exit fullscreen` after Options in both menus;
  disabled where the browser has no page fullscreen (iPhone), so the start
  menu stays 8 rows (`START_MENU_ROWS`, shared with the first paint). The
  replay's fullscreen helpers moved to `src/core/fullscreen.ts`.
  Unit tests and the chrome/loading e2e specs pass; toggling checked live.
- **Note:** the ESC banner now needs one more row to show. Owner test:
  works in Chrome and Safari on iPad; Firefox on iPad keeps page
  fullscreen off but says it is on: a request that has not taken effect
  within 2 s flashes "This browser does not allow fullscreen." and
  disables the row for the page's life. Safari still works after the fix.
- **Next:** unchanged (stage 30 design).
- **Commits:** 9a612d0, b28eccf, d3606ca, this one.

### 2026-10-22 — Dev server over Tailscale (side task)

- **Done:** `npm run dev:tailnet` and `$WEBCOCKPIT_DEV_HOSTS` (ADR 0096):
  allowed hosts from the env (tailnet name never in the repo), loopback
  only, strict port 5173. Verified through the owner's `tailscale serve`
  door: 200 with COOP/COEP, HMR WebSocket upgrade 101. Plain `npm run dev`
  unchanged.
- **Owner test:** page and HMR work on the iPad. The `Script error.` the
  iPad reports on each load comes from a browser-injected script, not ours
  (reproduced on a bare page; ADR 0096).
- **Next:** the owner develops from the iPad for now (`npm run dev:tailnet`).
- **Commits:** this one.

### 2026-10-22 — Stage 30 design start (fixed menu)

- **Owner request:** a fixed menu at the right end of the input row in the
  clock's place: clock | Profile | Panes | Settings | Menu | Exit.
  Aesthetics first; Menu = Escape; the other actions undecided.
- **Done:** five mockups on the owner's design canvas (link in the stage
  file); source in `notes/research/fixed-menu-mockups/`. Stage 30 added to
  spec §5 and the table (Next).
- **Next:** the owner picks a direction (open questions in
  `docs/stages/30-fixed-menu.md`), then refine and build.
- **Commits:** this one.

### 2026-10-22 — Stage 29 round 4

- **Done:** framed panes resize from the whole left, right and bottom border
  cell (was 40 % of it), floating and docked. Top unchanged. Full suite
  green. Fix after owner test: a borderless pane in the dock no longer
  keeps the framed panes' game-facing border narrow (per-pane bands).
- **Released 0.1.75:** owner approved on the dev build; tag v0.1.75, Pages
  deploy passed.
- **Next:** the owner tests 0.1.74/0.1.75 (stage 29 handoff).
- **Open:** `layout.spec.ts` "a drag shows its cursor" fails when run alone
  with `-g` (also before this change); passes in the full file.
- **Commits:** 60876e6, 5f17819, 3d8c9dc, version 0.1.75, e318722, 497a3e2,
  plus this one.

### 2026-10-22 — Stage 29 wrap-up

- **Done this session:** stage 29 built and released in four rounds
  (0.1.72 buttons and clear background, 0.1.73 clear float holes and
  borderless glass, 0.1.74 weather inside clear panes, icons-only borderless
  hover, name tag gone, lit clear rims). ADR 0095 with three addenda; ADR 0087
  withdrawn.
- **Next:** the owner tests 0.1.74 (stage file handoff), then decides on the
  fixed menu strip and on removing Options → Panes → Appearance.
- **Open:** buttons cover top-row links on borderless panes (Timers `+`
  accepted); `×` on a borderless float's resize corner; flaky e2e
  (script-editor Ctrl+F, editor narrow window, map-tilesets timeout).
- **Commits:** this one.

### 2026-10-22 — Stage 29 rounds 2 and 3, on branch `pane-buttons-r2`

- **Round 2:** weather (rain, snow) falls inside clear panes, docked and
  floating; the worker's scene panes skip clear ones.
- **Round 3:** borderless hover shows only the icons (no bar, no boxes); the
  name tag is gone (ADR 0087 withdrawn, `tooltip` accepted, no effect); the
  weather lights a clear framed pane's rim (`Env.rims` vs solid `Env.panes`).
- **Checks:** unit 2803; full e2e 539/540 (Firefox editor narrow window,
  72/72 on repeat: flaky).
- **Released 0.1.74:** merged (version commit c1798ed), tag v0.1.74, Pages
  deploy passed.
- **Next:** the owner tests 0.1.74.
- **Commits:** bf3d70e..d3545f7 on the branch, plus this one.

### 2026-10-22 — Stage 29 round 1, release 0.1.73

- **Owner feedback on 0.1.72:** a clear float must hide the game text (only);
  borderless hover gets a full-row title bar, name left, `×` and buttons
  right; borderless panes get glass with weather on. Timers `+` accepted.
- **Done:** hole logic moved to `src/layout/float-holes.ts` (cockpit, weather
  on or off); title bar one outline step lighter than the tint; key manager
  `?` at width-10; ADR 0095 round 1 addendum.
- **Checks:** unit 2802, e2e 538/538 (one earlier run: the script-editor
  Ctrl+F flake).
- **Open:** rain does not fall inside a clear float; the `×` covers a
  borderless float's resize corner; other bundled scripts' top-row links.
- **Commits:** bf2aa65, d44996b, 9bd42cc, af34119, b2488ed, 24d5e14, e632942
  (merge), f3e5083 (version), plus this one.

### 2026-10-22 — Release 0.1.72 (stage 29)

- Merged `pane-buttons` to main (2cff382), version 0.1.72 (eb577be), tag
  v0.1.72; `build:pages` and the Pages deploy passed.
- **Next:** the owner tests stage 29 (stage file test guide).

### 2026-10-22 — Pane buttons (stage 29), on branch `pane-buttons`

- **Owner request:** change a pane's look right on the pane. Hovering shows
  Colour (steps the tints), Border and Background (glass vs clear) left of
  the `×`. New pane setting `glass` (ADR 0095). Options → Panes →
  Appearance stays until the fixed menu (a later stage).
- **Also:** the key manager's `?` moved left, clear of the buttons.
- **Checks:** typecheck clean, unit 2797, e2e pane-buttons 12/12; full e2e
  535/536 (script-editor Ctrl+F, passes alone: flaky).
- **Next:** release, then the owner tests (stage file test guide). Open: other
  bundled scripts' top-row links keep 4 cells, which is too few when the pane
  has no border.
- **Commits:** baf3048, 07ca850, f0df11c, b009598, 7b33fb5, c38d068, a3a5dc5, plus this one.

### 2026-10-21 — Stun fix, take two (stage 28 item 116), release 0.1.71

- **Owner test of 0.1.70:** no effect on a bash (log `…T23-36-57`).
- **Cause:** `Group.Set` (your id) comes at login, before the effects are
  loaded; the bridge never learned the id. The group model now keeps your id
  and `selfBashed`; the bridge reads it (ADR 0091 addendum updated).
- **Checks:** unit 2784, e2e 524/524 (the weather e2e sends `Group.Set`
  before the effects start).
- **Owner test:** 0.1.71 "it works"; item 116 approved. Item 115 (sleep)
  approved too.
- **Next:** stage 28 stays in owner testing; the owner's later findings.
- **Commits:** 40af205, b9a9e4d (version), plus this one.

### 2026-10-21 — Bashed shows the stun effect (stage 28 item 116)

- **Done:** the owner's troll log shows a bash sends no position, but
  `Group.Update {"bashed": true/false}` for your own member. The bridge reads
  it as `stunned` (ADR 0091 addendum). Unit 2782, e2e weather 6/6.
- **Next:** the owner tests getting bashed (released in 0.1.70).
- **Commits:** 9edb273, d1d1218 (version), 3829c07, plus this one.

### 2026-10-21 — Sleeping keeps the sky (stage 28 items 115, 116)

- **Done:** item 115: asleep the game sends no weather, which read as
  indoors. The signal bridge keeps the weather, fog and light seen last while
  sleeping, stunned, incapacitated or dying (ADR 0091 addendum). Unit 2780.
- **Open:** item 116, no stun effect: the effect fires on `position:
  stunned` (near death in MUME). Asked the owner how they were stunned.
- **Next:** done in the next entry (item 116, 0.1.70). Item 115
  released in 0.1.69.
- **Commits:** 93454a4, plus this one.

### 2026-10-20 — Moonset fix (stage 28 item 114)

- **Done:** the moon faded out about a minute before the game's set. The
  clock was right; the fade into the left band (sky's smootherstep) left it
  under 5 % for its last minute. `moonBandK` gives the moon its own
  square-root fade over the same strip (ADR 0091 addendum). Unit 2779.
- **Owner test:** 0.1.68 "seems to work"; item 114 approved.
- **Next:** stage 28 stays in owner testing (item 100).
- **Commits:** 83b8686, plus this one.

### 2026-10-20 — About and README refresh, release 0.1.67

- **Done:** owner asked for a sweep of About and README. Owner decisions: weather is no longer a trial; a short overview in About, proportional to the rest; high-resolution screenshots, no animated clip. About gains WHAT IS INSIDE, bundled scripts, tileset credits and wasmoon; README gains weather, tilesets, bundled scripts, phone, and fixes stale claims (weather default, layout, status). "Trial" dropped from the Options help and `#weather` hint; ADR 0091 addendum. `npm run screenshots` (`scripts/screenshots.ts`, mocked connection, fixture names only) makes 3200×1800 images in `docs/img/`.
- **Checks:** unit 2778 green, tsc clean, e2e chrome + scrolling 54/54, build:pages green (local smoke 10/10). Merged `docs-refresh` (191cdec), version 0.1.67 (6fdac22), pushed main and tag `v0.1.67`.
- **Open:** the snow shot reads weakly (the dusting on the panes is faint by design), so README leaves it out; `npm run screenshots -- weather-snow` remakes it if the snow is made stronger.
- **Next:** the owner's later findings; item 100 (the moon into the band).

### 2026-10-20 — Merge `weather-perf`, release 0.1.66

- **Done:** owner tested items 109–113 in Firefox and approved. Merged to main (85eead3), version 0.1.66 (30fbce1). build:pages green (unit, local smoke 10/10); full e2e 517/524 under load, the 7 failures pass alone (14/14). Pushed main and tag `v0.1.66`.
- **Released:** Pages run green, live release.json 0.1.66 (558a310), test:prod against the live site 10/10.
- **Next:** the owner's later findings; item 100 (the moon into the band).

### 2026-10-20 — Performance review (stage 28 items 109–113, branch `weather-perf`)

- **Done:** four read-only reviews (profiling, sky, particles, engine); Firefox drew sunrise/sunset at 15–19 fps (50–68 ms/frame). Items 109 (spikes), 110 (bugs: theme re-init on pane toggle, idle-loop turn, resize settle, spatter dpr), 111 (fog once per element, extent copies, wash, front canvas), 112 (turns in a half-res layer: Firefox 22–28 ms, steady 30 fps; `bench/weather-turn.ts`), 113 (cleanup, −71 lines). Text latency at 30 fps: a headless-only artefact; headed p95 18–20 ms; bench `WC_BENCH_HEADED=1`. ADR 0091 / 0093 addenda.
- **Checks:** unit 2778 green, tsc clean, e2e weather + layout 44/44.
- **Next:** owner tests in Firefox (`#weather demo sunset`, `#weather demo sunrise`, `#weather demo`); then merge and release.
- **Commits:** 6a621d8…(this commit).

### 2026-10-20 — Merge `weather-real-play`, release 0.1.65 prep

- **Done:** owner approved overall (items 104–108 looked over; item 100,
  the moon into the band, not inspected yet: to revisit later). Merged to
  main (946e657), version 0.1.65 (9b2f236). build:pages green (unit, local
  smoke 10/10).
- **Released:** the owner pushed main and tag `v0.1.65`; Pages run green,
  live release.json 0.1.65 (323a930), test:prod against the live site 10/10.
- **Next:** the owner's later findings; item 100 (the moon into the band).

### 2026-10-20 — Pre-release check of `weather-real-play`

- **Done:** full unit 2772 green; build green; full e2e 520/524 with the
  4 failures passing alone (the demo e2e made robust: it waits for the day
  and then the night instead of a quarter-second caption; 10/10 repeated). Fixed the demo's start: a moon not in its first state
  faded out over ~2 s; a jump now sets the moon at once. Turn frame cost
  ~19 → ~16 ms (main ~12.5; ADR 0093 addendum).
- **Next:** owner decides on merge and release (0.1.65).

### 2026-10-20 — Stage 28 item 108 (main session)

- **Done:** `#weather demo` rebuilt: one night-to-morning story, then cut
  to 3:00 (21 steps, merged steps); whole sunrises/sunsets at 3× (`speed`
  action), the moon by a demo clock (`moon` action). ADR 0091 Demo addendum, stage file item 108.
- **Tests:** weather unit 179/179; e2e weather 6/6; one real-time run
  checked by screenshots every 5 s.
- **Next:** owner test of items 104–108; the moon (item 100). Branch
  `weather-real-play` not merged or released.

### 2026-10-20 — Stage 28 item 107 (main session)

- **Done:** a sunset's rays (beams, glints) start to fall at -16 s, 40 %
  down at -10 s, then fade on their old curve. ADR 0093 addendum, stage file item 107.
- **Tests:** weather unit 178/178.
- **Next:** owner test of items 104–107; the moon (item 100). Branch
  `weather-real-play` not merged or released.

### 2026-10-19 — Stage 28 item 106 (main session)

- **Done:** dusk light concentrated round the sun (core + faint flat halo,
  not toward the bottom). ADR 0093 addendum, stage file item 106.
- **Tests:** weather unit 178/178; e2e weather 6/6.
- **Next:** owner test of items 104–106; the moon (item 100). Branch
  `weather-real-play` not merged or released.

### 2026-10-19 — Stage 28 item 105 (main session)

- **Done:** sunset fan opens to 60° up with its lift; red-orange dusk glow
  (-50 → -20 → -8 s). ADR 0093 addendum, stage file item 105.
- **Tests:** weather unit 178/178; e2e weather 6/6.
- **Next:** owner test of items 104–105; the moon (item 100). Branch
  `weather-real-play` (items 90–105) not merged or released.

### 2026-10-19 — Stage 28 item 104 (main session)

- **Done:** sunrise and sunset kept out of the left band (glow, rays,
  beams, ray front, glints, tint); the sunset sun at the band's solid edge;
  sunset rays dimmed to 60 %. ADR 0093 addendum, stage file item 104.
- **Tests:** weather unit 178/178; e2e weather 6/6.
- **Next:** owner test of item 104; the moon (item 100) still open. Branch
  `weather-real-play` (items 90–104) not merged or released.

### 2026-10-19 — Stage 28 items 101–103 (main session)

- **Done:** left band moved right twice (item 101: `band.ts` 0.61 / 0.51;
  item 102: 0.735 / 0.59; item 103: back to 0.70 / 0.57); `MOON_HOLD` 0.45. Weather unit tests green.
- **E2e:** weather + layout 43/44 at once; the Firefox "narrow window"
  layout test failed once under load and passed 3/3 alone (known flaky).
- **Next session:** the owner wants more work on sunrise and sunset; the
  owner will come back on the moon (item 100: fades over its second half
  now that the band is wide). Branch `weather-real-play` (items 90–103) is
  not merged or released: merge after the owner's test.

### 2026-10-19 — Stage 28: weather only over the sky, the moon into the band (items 99–100)

- **Done:** on branch `weather-real-play` (not merged). 99: one band curve
  (`worker/band.ts`) for the sky and every weather effect; rain, snow,
  lightning (bolt kept right), stars, shooting stars, day life fade per
  element, fog via the engine on its cache; sunrise/sunset, body and
  darkness untouched. 100: the moon's arc spans its real time up from the
  right edge at the rise into the band at the set (no lead); a clock just
  past the set keeps it hidden until the event. ADR 0091 addenda.
- **Tests:** unit 2771; e2e weather + layout 44/44 (Chromium, Firefox);
  weather-bench latency unchanged; power bench (headless) before/after
  within noise (notes in bench/results).
- **Next:** owner test of items 90–100, then merge and release.
- **Commits:** 8d19f54, 52c3216, 60e14f2, 4215208, this one.

### 2026-10-19 — Stage 28 items 97–98 (main session)

- **Done:** sky left fade moved ~9 % right (item 97); snow begins on the
  raw weather without the dwell and falls in from the top (item 98).
  Weather unit tests green; snow start checked in headless Chromium.
- **Next:** owner test of `weather-real-play` (items 90–98), then merge.
- **Commits:** 47a04ed, this one.

### 2026-10-19 — Stage 28 real play 2: snow start, clouds, overcast day, left band (items 93–96)

- **Done:** on branch `weather-real-play` (not merged). 93: snow starts at
  half its build-up, across the screen, as soon as the 3 s dwell is over
  (dwell kept); brighter at night. 94: cloud cover eases in (tau 2.5 s, most
  in ~5 s) and out (4 s). 95: the grey follows the clouds; an overcast day is
  a light blue-grey day sky as deep as the blue one, with day-lit clouds.
  96: left band a smootherstep to 46 % (the straight ramp's end was the
  bright stripe), also over the grey sky and the clouds. ADR 0091 addendum.
- **Tests:** unit 2768; e2e weather + layout 44/44 (Chromium, Firefox);
  weather-bench --rounds 2: key→send and text→painted unchanged (Chromium
  on 12.6/20.0 ms, Firefox 9.8/19.6); Firefox worker 51.6 ms, as before.
- **Next:** owner test of the branch (items 90–96), then merge and release.
- **Commits:** 8fb7cb7, 13a6f74, this one.

### 2026-10-19 — Stage 28 real play: lightning, snow, overcast (items 90–92)

- **Done:** on branch `weather-real-play` (not merged). Item 90 (owner-revised
  rule, ADR 0094): a flash line strikes and opens a 30 s window with 2–3 more
  strikes (5–30 s, spread) while the raw weather is rain or snow; a dry room,
  a new character or a pin ends it; timed in the worker. Item 91: snow fades
  out over 10 s. Item 92: snow and heavy rain fully overcast (cover 1, grey
  sky, evener deck); `~` stays partly cloudy. Screenshots in the stage file.
- **Tests:** unit 2761; e2e weather + layout 44/44 (Chromium, Firefox);
  `weather-bench --rounds 2`: key→send and text→painted unchanged vs off
  (Chromium on 11.2/20.7 ms, Firefox 9.6/20.4). Firefox worker 54.7 ms,
  18 fps: the same on main (55.1, 17.9), so not from this branch; it was
  36.9 ms in the 2026-10-16 baseline (later sky work; not investigated).
- **Next:** owner test of the branch, then merge and release.
- **Open:** XML `<weather>` tag still unverified live.
- **Commits:** 13fb0bc, b26d131, bce754d, f41ceea, this one.

### 2026-10-19 — Replay e2e failure (`replay.spec.ts:101`)

- **Done:** the failure was a test race, not an app bug. The 2.5 s comment
  hold is exact (measured 2 490–2 500 ms); the test waited 2 s after
  Playwright *saw* the comment, and poll lag (0–500 ms) put the check at
  ~2.5 s, right at the hold's end. Flaky ~1 in 5 on main (v0.1.55 5/5
  green; bisect landed on a docs commit, so the phase shift came from
  startup timing, not the hold). The page now times the hold itself
  (MutationObserver); 16/16 green in Chromium and Firefox.
- **Next:** the real-play findings (fog, lightning, clouds, snow, rain).
- **Commits:** 70e171a, this one.

### 2026-10-19 — Merge `sunrise-timing`, release 0.1.64

- **Done:** owner approved item 89. Full e2e before the merge: one stale
  test fixed (the clock strip expected the day at dawn, items 59/61;
  5e4924a); `replay.spec.ts:101` fails on main too (pre-existing), the
  other failures were flaky (pass alone). Merged to main (ee91b09), version
  0.1.64 (c0745a8). build:pages green (unit, local smoke 10/10).
- **Released:** the owner pushed main and tag `v0.1.64`; Pages run green,
  live release.json 0.1.64 (6f50f47), test:prod against the live site 10/10.
- **Next session:** find why e2e `replay.spec.ts:101` ("the HTML replay
  plays from file:// …", Chromium) fails, on main too: the last row shows a
  prompt (`* R:Fine>`) instead of `## Watch the tank here.` after 2 s. Then
  the real-play findings (fog, lightning, clouds, snow, rain).
- **Commits:** this one.

### 2026-10-19 — Ray layer cost before release (branch `sunrise-timing`)

- **Done:** owner approved item 89. A pre-release check found item 89's ray
  layer made a sunset's worker frame ~4× slower (44–51 ms vs 11–13 ms,
  headless software rendering). Now one half-resolution layer, one grain
  copy a frame: 16–21 ms. Look and flicker checked by screenshots and
  frame-to-frame measures. ADR 0093. Unit 2749; e2e weather + layout 44/44.
- **Next:** full e2e, merge `sunrise-timing` to main, version, build:pages;
  the owner pushes main and the tag.
- **Commits:** this one.

### 2026-10-19 — Stage 28 item 89, calm sunset rays (branch `sunrise-timing`)

- **Done:** item 89: ray flicker fixed (fixed spatial grain in place of
  item 88's dithering in time; shimmer a third, none at first); a sunset's
  blue fairly clear at -10 s, gone at 0; its rays run far to -3 s, then fade
  and shrink; the fan lifts so the last rays point right/up-right. ADR 0093.
  Unit 2749; e2e weather + layout 44/44.
- **Next:** owner tests item 89 (`#weather demo sunset`); then real-play
  findings; merge to main and release.
- **Commits:** this one.

### 2026-10-19 — Stage 28 item 88, sunset rays and stars (branch `sunrise-timing`)

- **Done:** item 88 (replaces 87): the ray fan's lowest ray reaches the
  bottom corner on the sun's side (no gap below the rays), under 1°/s; a
  sunset's rays fade in over 14 s, one at a time, with faint alphas
  dithered in time (`dith8`); stars just perceptible at the night's
  second, complete at +10 s. ADR 0093. Unit 2748; e2e weather + layout 44/44.
- **Next:** owner tests item 88 (`#weather demo sunset`); then real-play
  findings (fog, lightning, clouds, snow, rain); merge to main and release.
- **Commits:** this one.

### 2026-10-19 — Session end (branch `sunrise-timing`)

- **Owner verdict:** overall happy. Sunrise sun strength right (halved,
  kept); day sky better.
- **Next session:** item 87 (sunset stars: just perceptible at 0, complete
  at +5…6). Then the owner's findings from real play (fog, lightning,
  clouds, snow, rain). Then merge `sunrise-timing` to main and release.
- **Commits:** this one.

### 2026-10-19 — Stage 28 items 85–86, demo held from the game, first-pane glints (branch `sunrise-timing`)

- **Done:** item 85 (bug, owner-reported): the game's Event.Sun / Moon /
  Darkness and lightning/gust lines reached the engine past a demo's pins.
  Now held while any pin is active; sun/moon recorded and applied on
  release (a held rise/set rejoins at its place). Item 86: a ray glints
  only on the first pane it meets (`beamHits`). ADR 0091 Demo, ADR 0093.
  Unit 2747; e2e weather + layout 44/44.
- **Next:** owner tests items 83–86.
- **Open issues:** dev pins also drop real lightning until unpin; benches
  not rerun (no hot-path change).
- **Commits:** 268fc99, 269ae13, f00601a, 75e1437, plus this one.

### 2026-10-19 — Stage 28 items 83–84, sunset end and dithered day rays (branch `sunrise-timing`)

- **Done:** the sunset now reads as set at the night's second (its colours
  reached night blue at -7 s; new `lateFade`, `SET_C` blue only at 1); sun
  and glow halved (sunrise too), rays halved in both turns, glints kept.
  Sunset stars `lin(-9, 5)^1.2`: faint at -5, about half at 0, full at +5
  (`FULL_S` 5). Day sky: nine fainter rays; the choppy vanish was 8-bit
  alpha steps, fixed with dithered textures (still 3 fps). ADR 0093 two
  subsections. Unit 2739; e2e weather + layout 44/44.
- **Next:** owner tests items 83–84.
- **Open issues:** halved sunrise sun unconfirmed; day-ray grain not seen
  in Firefox by eye; no bench rerun for the textures.
- **Commits:** b7e0eef, 3298acd, 6b73f70, 30e12d3, 07f7441, 191a753,
  743767d, plus this one.

### 2026-10-19 — Stage 28 items 80–82, tiered rays and day rays (branch `sunrise-timing`)

- **Done:** one tiered fan for sunrise and sunset (15 places: 3 beams,
  4 middle, 8 weak rays, interleaved), its lower edge reaching steeply down
  (overrides item 75); sunrise rays fade in with the glow; glints by tier,
  held back the first ~18 s, fading with the rays. Sunset stars -7 → 0
  (`FULL_S` 0, a sync still joins up to 14 s late). Day rays: six, fainter,
  spread ±55°, fading down the screen. ADR 0093 "Tiered rays and a wider
  fan". Unit 2739; e2e weather + layout 44/44. Max ray speed 0.82 °/s.
- **Next:** owner tests items 76–82 with `#weather demo sunrise` / `sunset`
  and a clear day sky.
- **Open issues:** steepest sunrise rays pass the right dock (seen mostly as
  glints); weather bench not re-recorded (machine loaded).
- **Commits:** 79c5c2e, ba37d89, d3770e4, b3f5c36, 0f8a576, plus this one.

### 2026-10-18 — Stage 28 items 76–79, sky order and calm rays (branch `sunrise-timing`)

- **Done:** owner feedback "sun test 2". Sunrise: the haze builds over ~25 s,
  stars 50 % at -50 s and faint at -30 s, blue fades in from -30 s, the sun
  and rays are gone at the day's second. Sunset: the blue fades from -50 s
  into a warm dusk, the rays fade softly to 0 at the turn, stars only after
  (complete at +14 s). Rays: much fainter, evenly spread, sideways/down at a
  sunrise's start; faint-ray glints on frames much stronger; a new fan
  (`turnFan`) ends the fast swings (max 4.4–6.5 → <0.85 °/s). ADR 0093
  "Sky order and calm rays". Demos retimed. Unit 2734; e2e weather +
  layout 44/44 (Chromium, Firefox).
- **Next:** owner tests `#weather demo sunrise` / `sunset` (items 76–79).
- **Open issues:** ~5 s plain dark sky around the night's second; sunset
  worker frame higher from -50 s (≈4.5 ms avg in headless); weather-power
  bench not rerun.
- **Commits:** 9689414, 52554bf, 8d0310f, f8fc3fa, plus this one.

### 2026-10-18 — Stage 28 items 59–75, sun, moon and demo (branch `sunrise-timing`)

- **Done:** owner live feedback after 0.1.63. Rooms are lit from "The day
  has begun." (DAWN+1) to "The night has begun." (DUSK+1), verified in
  logs; the clock strip, almanac, scripts and weather follow. Sunrise and
  sunset run on the synced clock (`dayAt`/`nightAt`, `sunturn.ts`), not on
  `Event.Sun rise/set`: the last 60 s before the change, faint 40 s, builds
  up, over at the change; the new sky 0.74 then, full 14 s later. The old
  event moments and SKY_HOLD_S are gone. ADR 0093. Unit 2720, weather +
  layout e2e 44 (Chromium, Firefox). Item 62: faint rays from the turn's
  first second, a little more from -30 s (rays only; sunrise 0.2/0.3,
  sunset 0.35/0.5, set by eye). Item 63: the moon pre-rolls on its path
  from `moonRiseAt` (≈59 s at 1400×800) so it is ~80 % on screen at
  "The moon rises in the east."; pace 7.5 % slower, set unchanged. Unit 2724.
  Items 64–68: one sun model (`beams.ts` `sunPsi`: rise 0→40°, day
  40→140° by `sunU`, set 140→180°); no glimpses during turns; beams and
  rays share one drift; every ray glints. Item 69: the moon's place from
  `moonRiseAt`/`moonSetAt` and `Date.now()` (no lag on a hidden tab), pace
  capped ±50 %, fade on big jumps. Item 70: one `#weather demo` at speed
  1, 2:58, `slow` gone. Items 71–73: even turns (rays in one by one,
  linear climb, fade from -10 s to 0 at new-sky-complete +18 s; ray fan
  fix), sunset ends below the bottom-left, day glimpses a faint 20 s pulse
  at the 3 fps still rate. Item 74: `#weather demo sunrise|sunset`, one
  full clock-driven turn each (~1:35) with a countdown caption. Item 75:
  one turn horizon at 0.65H for both (sunset no longer in the lower-left
  corner); the ray fan stays above ~0.78H. Unit 2729.
- **Next:** new session continues small polish on branch
  `sunrise-timing` (owner wants more tweaks; test with `#weather demo
  sunrise|sunset`). Owner judgement pending: early ray strength (rise
  0.6, set 0.5), day pulse strength (0.14–0.30), the moon (item 69).
  Merge to main and release only when the owner approves.
- **Open issues:** look only checked in headless screenshots; perf bench
  not rerun; the moonrise fallback without a minute-synced clock has no
  worker test; a demo during a live turn untested.
- **Commits:** c752036…(this commit).

### 2026-10-18 — Merge stage 28, release 0.1.63

- **Done:** merged `weather-trial` to main (f1adffe), version 0.1.63
  (90f86ad); the owner pushed main and tag `v0.1.63` (the session may not
  deploy).
- **Checked:** build:pages green (unit, local smoke 10/10); Pages deploy
  green, live release.json 0.1.63 (bcab10a); test:prod against the live
  site 10/10.
- **Next:** owner live check of 0.1.63 (existing desktop users get the
  weather on). Known small defects of stage 28 in its stage file.

### 2026-10-18 — Stage 28 new-player defaults (branch `weather-trial`)

- **Done:** item 58, ADR 0092. New player: weather on, map docked under
  Character in a 50-cell right dock, Shimrod (alternating) on Transparent,
  Character/UI/Map search hidden (Map search at the game's top-right),
  the map borderless.
  Existing desktop users get the weather on (explicit off kept); phones
  default off and keep Character on. Old-default tests use
  `adr0078Settings()` in `tests/unit/legacy-defaults.ts`.
- **Checked:** typecheck; unit 2692; e2e 522/524 (two known flakies, also
  on 8e0998c).
- **Owner test:** approved ("looks good").
- **Next:** merge `weather-trial` to main and release.
- **Open:** a browser without OffscreenCanvas now shows the weather
  warning on every load (weather defaults on there).
- **Commits:** a8e6fff…(this commit).

### 2026-10-17 — Stage 28 owner feedback round 4 (branch `weather-trial`)

- **Done:** items 35–38. 36: "Blue day sky" switch (`weather.daySky`).
  37: three strong sun beams (`worker/beams.ts`), frame lines glint where
  a beam crosses them. 38: moon rises east (right), sets west (left).
  35: frame mockup (https://claude.ai/artifact/AA75geBq5rii2iJFydqc6H,
  `notes/research/frame-mockup/`), 16 boards over three rounds; the owner
  picked 14 "Light hanging plate" (frosted glass rim, light glass
  nameplate) and it is built: 6 px rim, plate same glass as the rim, glass
  blur inside panes with weather on (Chromium; Firefox gets a denser tint
  without blur, the blur cost too much CPU there). ADR 0091 addendum.
- **Checked:** typecheck, unit 2665, e2e layout/weather/script-panes/map/
  phone in all projects; latency unchanged without blur; Chromium ~+5 %
  CPU with weather on.
- **Round 5 (items 39–44) done:** title ink a touch lighter and its lip
  a touch darker, plate 1 px shorter, drips on the rim's edge, plate takes
  the dawn/dusk tint, demo caption a plain grey box, darker frame glass.
- **Round 6 (items 45–49) done:** frame lights follow the rounded rim
  (`worker/rimshape.ts`), no dark seams beside the plate, title ink L .28
  and softer lip, snow dusting on the rim (no band above), glints light
  the whole plate.
- **Round 7 (items 50–51) done:** floating panes (the map floats by
  default) use the docked panes' glass, so the transparent map matches;
  specular line 85 → 58 %, light seam 40 → 32 %, dark edge .62 → .56.
- **Round 8 (items 52–53) done:** day sun glimpses follow the sun
  (new `sunU`, at least once a minute, most and strongest at midday,
  6 fps); borderless panes are invisible to the weather (only framed panes
  in `env.panes`).
- **Round 9 (items 54–56) done:** plate's bottom edge gets the dark seam;
  glimpse rays, glow and glints a quarter weaker; transitions run at
  30 fps (`Director.moving()`), even vsync cadence, timed cloud key frames,
  steady clouds 20 fps (Firefox 15), far snow as dots on CPU canvases
  (Firefox snow 964 → 515 ms/s). Cost: clouds ~+0.1 core, a cover change
  ~+0.25 core while it lasts.
- **Round 10 (item 57) done:** float canvases removed; floats are
  see-through to the back canvas, and whatever lies under them is clipped
  out (`floatHoles`, `holeClip`), so a borderless float is in step with
  lightning in Chromium and Firefox. A pane under a float gets
  unblurred glass while covered (owner to judge). CPU unchanged.
- **Closed 2026-10-18:** the owner is fairly happy; remaining small
  defects listed in the stage file ("Known small defects").
- **Next:** session 1: new-player defaults (panes and arrangement,
  mapper background, map tileset, weather on by default, more from the
  owner). Session 2: merge `weather-trial` to main, review, release.
- **Commits:** c6dc691…(this commit) on `weather-trial`.

### 2026-10-17 — Stage 28 demo and see-through map (branch `weather-trial`)

- **Done:** item 33 `#weather demo [slow]` / `#weather stop`: 21 steps in
  1:36 (engine time scale 3× for sun, sky, fog, build-ups; smooth pins),
  caption box top left; `?weather` now works after login. Item 34:
  Mapper Transparent leaves the map's empty space see-through (alpha
  context, rooms opaque, lower floors dimmed solid; ADR 0085 addendum 2).
- **Checked:** typecheck, unit 2648, e2e weather/layout/map/map-background/
  phone-frames/script-panes (82); latency bench unchanged.
- **Open:** map canvas now always composited with alpha (not benched);
  a real `Event.Sun` during the demo can flip the sky; reloading
  mid-demo leaves the effects on.
- **Next:** owner tests round 3 with `#weather demo`.
- **Commits:** 901d8a7…(this commit) on `weather-trial`.

### 2026-10-17 — Stage 28 owner feedback round 3 (branch `weather-trial`)

- **Done:** items 26–32. Darkness only on `Event.Darkness` (room-line
  trigger and red sky dropped); sky fades in/out evenly over 5 s at 30 fps;
  day sky erased over the left 34 % (top left dark); sunrise/sunset 24/26 s
  with a held, 12 s day↔night change; 8 thinner rays; stars to 55 %/90 %.
  Frames: title gap in the line instead of the notch (`frameGap`,
  `PaneGeom.gap`); glints, rays and shadows skip the gap.
- **Checked:** typecheck, unit 2624, e2e weather/layout/phone-frames/
  script-panes/map*; latency and power benches unchanged.
- **Open:** `Event.Darkness` and the lightning XML tag unseen live;
  sunset glow still brightens the top left while it lasts.
- **Next:** owner tests round 3.
- **Commits:** 972a56f…(this commit) on `weather-trial`.

### 2026-10-17 — Stage 28 owner feedback round 2 (branch `weather-trial`)

- **Done:** items 10–25. Frames: 3 px glass line (SVG path), 6 px gaps
  both ways, title in a notch the line winds under, transparent close
  cross, map flush to the line, one weather canvas per floating pane (see-
  through at once, also when overlapping). Sky: magical darkness from the
  room line "A deep, impenetrable darkness lingers here." (not light `o`),
  moon by day and an even arc driven by Event.Moon/almanac, glints on
  frames (sun rays, shooting stars, lightning, glimpses), blue day sky with
  birds/tufts/glimpses, staggered clouds, no left-edge fade, more stars.
- **Checked:** typecheck, unit 2624, e2e weather/layout/map/phone-frames/
  script-panes; latency bench unchanged.
- **Open:** chromium "a drag shows its cursor on a shield" fails on main
  too (pre-existing). Sunrise glint still a straight band across the
  title notch. Darkness XML tag and live Event.Darkness unseen.
- **Owner test 3:** feedback items 26–32 recorded in the stage file
  (darkness only on events, smoother fades, dark top left, slower
  sunset/sunrise, thinner rays, lower stars, title gap back).
- **Next:** items 26–32 (stage file "third test").
- **Commits:** 93cf1a0…(this commit) on `weather-trial`.

### 2026-10-17 — Stage 28 owner feedback round 1 (branch `weather-trial`)

- **Done:** all nine feedback items. Frames: one colour, whole device
  pixels, label without a box, no weather glints on the line; floating
  panes see-through via a mid canvas. Power: 30/12/3 fps by content,
  caches, ratio 1 (Firefox calm 0.80 → ~0.15 core). Calm light day sky,
  moon path independent of text, clouds kept on pane moves, darkness sky
  indoors on light `o`, fog fades over 20–40 s, line sampling removed.
- **Found:** the owner's dev server served main's `layout.css` after a
  branch switch (no frames at all). Firefox never woke the NVIDIA GPU.
- **Checked:** typecheck, unit 2614, e2e weather/layout/phone-frames/
  map-background/script-panes, latency bench unchanged.
- **Open:** red sky shows in every dark room (`o`), owner's call; frame
  line brighter than before; hover close cross still opaque; sun glow
  subtle on black.
- **Next:** owner retests (restart the dev server first).
- **Commits:** e317193…(this commit) on `weather-trial`.

### 2026-10-16 — Stage 28 weather effects trial (branch `weather-trial`)

- **Done:** thin bevelled pane frames (A); weather engine in a Web Worker
  on OffscreenCanvas, a port of the v4 prototype (B); GMCP/almanac bridge
  plus lightning from the XML `<weather>` line (C); Options → Weather
  effects, off by default (D); latency bench (E): key→send and
  text→painted unchanged off vs on.
- **Fixed:** Weather effects placed last in Options (it had shifted
  Scripts and broke 60+ e2e menu walks).
- **Checked:** typecheck, unit 2601, e2e 513 passed, plus 3 flaky that
  pass alone.
- **Open:** `<weather>` tag unverified live; Firefox worker canvas is slow
  headless (~45 ms/frame). Screenshot task on three backgrounds partly
  done (engine shots). Not merged to main, not released.
- **Next:** owner tests on the branch; keep or drop.
- **Commits:** 5e0214a…(this commit) on `weather-trial`.

### 2026-10-16 — Weather effects research (not a stage)

- **Done:** prototypes of decorative weather effects over the whole
  client, outside the stage plan. `notes/research/weather-atelier/` holds
  round 2 (14 separate effects); `notes/research/weather-world/` holds
  rounds 3–4, one combined scene (sky, weather, fog, body modules) driven
  by GMCP vitals and Event.Sun/Moon/Darkness. It costs 0.2–0.6 ms per
  frame on average.
- **Owner decisions:** the sky follows the latest Event.Sun/Moon. Of the
  light flags, only `o` counts, and it gives the darkness sky. GMCP has
  no thunder value (`help weather`), so lightning fires only on a text
  trigger.
- **Next:** owner feedback on v4; then possibly a stage file and an ADR.
- **Commits:** this one.

### 2026-10-12 — Release 0.1.62

- **Done:** released 0.1.62 (tag v0.1.62, owner's go): the JMC import
  fixes below.
- **Checked:** build:pages (unit 2567, local smoke 10/10); Pages deploy
  green, live release.json 0.1.62 (7f66293).
- **Live check:** test:prod 10/10 with `--workers=1`. Parallel runs
  timed out on page loads while this machine's network was slow, and
  were still flaky after it recovered (2/10). e2e import spec 6/6.
- **Commits:** 7f66293, plus this one.

### 2026-10-12 — JMC substitute import fix

- **Found:** a player's imported JMC `#substitute`s came out wrong. JMC's
  `%0` is an ordinary wildcard; ours is the whole match, so
  `{%0 tells you '%1'} {%0 says %1}` repeated the whole line (actions too).
- **Done:** JMC action/substitute/highlight/gag arguments shifted by one;
  `#multisubstitute` added, plus a warning for JMC's first-match-only
  substitutes (ADR 0073 amendment). Unit suite green (2551).
- **Then:** audited all JMC commands against the JMC source; fixed
  speedwalk, unbraced #gag, $$var, #if/#math operators, colour codes
  only with colorcodes, #un… renumbering, cmds.h abbreviation order,
  hotkeys, open-ended regex; new warnings (ADR 0073 amendment 2).
  Unit suite green (2567).
- **Next:** release on the owner's go; ask the player to re-import.
- **Commits:** 3e58f89, 6d6a71d, 5f1a515, plus this one.

### 2026-10-11 — Release 0.1.61

- **Done:** released 0.1.61 (tag v0.1.61, owner's go): the replay map
  embeds only the clip's kept rooms.
- **Checked:** build:pages (unit 2549, smoke 10/10); Pages deploy green,
  live release.json 0.1.61, test:prod against the live site 10/10.
- **Verified:** the owner re-exported the goblin-cave clip; the map is
  right.
- **Commits:** fbe6ab5, plus this one; 1216b67 ignores
  `.claude/settings.local.json`.

### 2026-10-11 — Replay map from kept content

- **Found:** a clip export embedded Rivendell and the Anduin Vale (2342
  rooms for a goblin-cave clip): `extractVisits` counted the state
  records the payload keeps inside cuts.
- **Done:** visits come only from kept content plus the room each kept
  stretch starts in (ADR 0020 amendment). Real payload: 28 rooms, all in
  the clip's area. Unit suite and typecheck green.
- **Next:** release 0.1.61 on the owner's go (the version bump and
  build:pages were blocked by the permission classifier); owner
  re-exports the clip.
- **Commits:** 5c02e6e, eaf92c2, plus this one.

### 2026-10-10 — e2e demo clock

- **Done:** the demo-backup e2e specs (history, export, player,
  spotlights, scrolling) pin the page clock to 2026-09-28
  (`tests/e2e/demo-clock.ts`); they failed once the demo runs passed the
  14-day retention. Full e2e: 510/514 in one run, the 4 failures (map
  notes ×2, tileset swap, Firefox caret) pass when rerun alone (load
  flakiness).
- **Next:** owner tests 0.1.60 exports further.
- **Commits:** this one and the test commit before it.

### 2026-10-10 — Release 0.1.60

- **Done:** released 0.1.60 (tag v0.1.60, owner's go): replay map margin
  16, replays always embed the default tiles.
- **Checked:** build:pages (smoke 10/10); Pages deploy green, live
  release.json 0.1.60, test:prod against the live site 10/10.
- **Next:** owner re-exports a clip and checks size and map.
- **Commits:** e303cbb, plus this one.

### 2026-10-10 — Replay map margin and default tiles

- **Done:** owner feedback on 0.1.59 (colours no longer switch at the end;
  multi-clip export works). Replay map subset margin 8 → 16 (owner clip
  585 → 1115 rooms) and replays always embed MMapper's default tiles
  (Shimrod tiles were 5.7 of 6.7 MB); payload mapper settings as if
  Default were chosen. ADR 0020 amendment. Unit 2545 + tsc green;
  map-tilesets / tile-upload / replay e2e green in Chromium.
- **Next:** release on the owner's go; owner checks the export size.
- **Commits:** 85e87f3, a2dbc41, eb31b7b, plus this one.

### 2026-10-10 — Release 0.1.59

- **Done:** released 0.1.59 (tag v0.1.59, owner's go): replay export
  drops the excluded tail and folds excluded state before/between clips.
- **Checked:** build:pages (smoke 10/10); Pages deploy green, live
  release.json 0.1.59, test:prod against the live site 10/10.
- **Next:** owner re-exports a multi-clip log and tests the replay.
- **Commits:** f5c0ae8, plus this one.

### 2026-10-10 — Replay excluded-state folding

- **Done:** excluded ranges before/between kept clips now carry only the
  folded end state (verified per segment through the real models, else
  kept as is); fully excluded runs are left out (owner's choice, accepted
  effects: their UI connect lines, map hues, game clock anchor); run meta
  trimmed. Owner's clip: 0.94 M → 69 K chars, 701 → 7 Room.Info visits;
  map tracker and player digest identical at every cut on real data.
  ADR 0019 addendum. 2544 unit tests + tsc green.
- **Next:** release, owner re-exports a multi-clip log to verify.
- **Open issues:** e2e export/player specs fail on untouched HEAD too
  (demo fixtures past the 14-day retention); spotlights e2e on Chromium
  fails, cause not confirmed.
- **Commits:** 5f5e35c, b776027, 2c61cfa, e6b816d, 8dc67ba, plus this one.

### 2026-10-10 — Replay excluded-tail fix

- **Done:** owner report: an exported mid-session clip switched colours
  (and would switch layout) at its end. Cause: the trailing cut replayed
  every later VIEW/GMCP record in no time. Timeline now drops entries after
  the last kept one; the payload drops the tail and trailing runs (owner's
  file: 8 runs → 1, 4.6 M → 0.9 M chars). ADR 0019 addendum. Unit + tsc green.
- **Next:** owner re-exports a clip to verify; release when convenient.
- **Open issues:** the leading cut still carries every record before the
  clip (≈0.9 M chars, ~700 visited map rooms); trimming to the latest state
  is a possible later step. Replay with zero runs not browser-tested.
- **Commits:** 4d1c2b5, 4997dea, 4e9bf35, plus this one.

Newest first.

### 2026-10-09 — Stage 27 approved

- **Done:** owner tested 0.1.58 live and approved stage 27; marked Done.
- **Next:** stage 8 (hardening) remains in progress; 23 parked. Hover
  callback for custom hover colours deferred until someone needs it.
- **Commits:** this one.

### 2026-10-09 — Release 0.1.58

- **Done:** released 0.1.58 (tag v0.1.58, owner's go): stage 27 pane
  API, wrapText, key library empty state and `?` placement.
- **Checked:** build:pages (smoke 10/10); Pages deploy green, live
  release.json 0.1.58, test:prod against the live site 10/10.
- **Next:** owner tests stage 27 live.
- **Commits:** 3ddeb9c, plus this one.

### 2026-10-09 — Stage 27 pane API

- **Done:** partial-row gauges (`col`, `width`, `align`, `track`),
  `pane:theme()`, `pane:fillColor()`, `pane:onTheme()` (ADR 0090); game
  state now takes each GMCP message before scripts (guarantee documented);
  key manager `?` at width−5, clear of the close cross.
- **Checked:** tsc clean; unit 2529 passed, 1 skipped; e2e script panes,
  key manager, GMCP panes, panebar, almanac 52/52 (chromium, firefox).
- **Next:** owner test of stage 27 (unreleased; with wrapText); stage 8.
- **Commits:** cb9d8a2, 518cb09, 043411a, 6e81370, 9e61eb4, 65f5d11,
  plus this one.

### 2026-10-09 — Script API gaps, wrapText

- **Done:** key library empty state drops the locatel hint; new Lua
  global `wrapText(text, width[, indent])` (colour-aware word wrap for
  script panes, ADR 0089). Typecheck and full unit suite green.
- **Researched:** API gaps for rebuilding the Timers, Character and
  Group panes as scripts. Missing: timers engine access and change event,
  derived char data (level, XP/TP bars), unlabeled group NPCs, pane theme
  query, read access to built-in pane options. Not built; owner decides.
- **Next:** owner test of wrapText/key library (unreleased); stage 8.
- **Commits:** c78c7a0, f8dea21, 30cde78, plus this one.

### 2026-10-08 — Owner approvals

- **Done:** owner verified the open test guide points and approved
  stages 14, 16, 17, 18, 20, 21 and 25; all marked Done.
- **Next:** stage 8 (hardening) is the only one in progress; 23 parked.
- **Commits:** this one.

### 2026-10-08 — Release 0.1.57

- **Done:** released 0.1.57 (tag v0.1.57, owner's go): Ctrl+F toggles
  Map search (`setInput{keys}`), no name tag on the Character pane.
- **Checked:** build:pages (unit 2507, smoke 10/10); Pages deploy green,
  live release.json 0.1.57, test:prod against the live site 10/10.
- **Next:** done: owner verified round 7 (points 1–3) live in 0.1.57.
- **Session end:** full e2e 511/512; map-tilesets:151 (chromium) failed
  once under full load (extra pixmaps fetched), 18/18 on repeat: flaky,
  not from this session. Stage 25 file has round 7 feedback and guide.
- **Commits:** 81bfd9a, e5374a5, plus this one.

### 2026-10-08 — Ctrl+F toggles Map search

- **Done:** owner: Ctrl+F shows/hides the Map search pane, the cursor in
  Query. `mapsearch` binds it with `tempKey`; new `pane:setInput{keys}`
  lets a field report chosen keys to onKey, so Ctrl+F closes the pane
  from the field too (keys still never leak from fields otherwise).
  ADR 0055 addendum; API reference and manual updated.
- **Checked:** typecheck, vitest 2507 passed; e2e mapsearch-pane,
  new-user, script-fields pass.
- **Next:** in the next release.
- **Commits:** this one.

### 2026-10-08 — Character pane without the name tag

- **Done:** owner: the Character pane needs no name tag on hover. It is
  no longer marked `data-tooltip` (as the map). ADR 0087 addendum.
- **Checked:** typecheck, vitest 2506 passed, e2e script-panes 14/14.
- **Next:** in the next release.
- **Commits:** this one.

### 2026-10-08 — Release 0.1.56

- **Done:** released 0.1.56 (tag v0.1.56, owner's go): no hover outline
  on the pane bar and the map, `createPane{outline}`, Transparent map
  background.
- **Checked:** build:pages smoke 10/10; Pages deploy green, live
  release.json 0.1.56, test:prod against the live site 10/10.
- **Next:** owner tests 0.1.56 live.
- **Commits:** 6129eaa, plus this one.

### 2026-10-08 — No hover outline (pane bar, map); transparent map

- **Done:** owner asked that the pane bar get no hover outline, and that
  the API can choose it. New `createPane{outline = false}` (default true),
  `data-no-outline` + CSS, kept in SPANE records; panebar uses it; API
  reference and manual updated. ADR 0084 addendum 2. Then the same for
  the built-in map pane (always `data-no-outline`).
  Then Options → Mapper → Background colour: Transparent (the map draws
  on the pane's own background; ADR 0085 addendum).
- **Checked:** typecheck, vitest 2506 passed; e2e panebar,
  script-panes and map-* all pass.
- **Next:** in the next release; owner checks the bar and the map on
  hover, and Transparent with a tinted and a paper theme.
- **Commits:** this one.

### 2026-10-08 — Release 0.1.55

- **Done:** released 0.1.55 (tag v0.1.55, owner's go): stage 26
  community tilesets (Gefe & Rik, Gray's Map, Firefox tile resize fix)
  and stage 25 rounds 4–7 (pane name tag).
- **Checked:** build:pages smoke 10/10; Pages deploy green, live
  release.json 0.1.55, test:prod against the live site 10/10.
- **Next:** owner tests 0.1.55 live.
- **Commits:** 0e212cb, plus this one.

### 2026-10-08 — Stage 26 round 2 (approved)

- **Owner:** re-tested after round 1: looks good. Stage 26 done.
- **Open:** unknown whether Shimrod/Desert ever showed the Firefox
  resize bug; fixed for them too.
- **Next:** not released; the owner decides when (0.1.55 would carry
  stage 25 rounds 4–7 and stage 26).
- **Commits:** this one.

### 2026-10-08 — Stage 26 round 1

- **Owner:** Gefe's flow rooms solid cyan, Gray's door rooms black;
  wants lighter dark tints on the two white sets.
- **Cause:** Firefox's `createImageBitmap` resize ('high', alpha 'none')
  returns opaque bitmaps; every mixed-size tile filled its room. **Fix:**
  scale on the GPU (`uploadLayer`, blit). Tints: `Tileset.tints`
  (#e3dcdc / #f1eded), live and in the replay. ADR 0088 addendum.
- **Checked:** typecheck; unit 2504; e2e 510/510; Firefox before/after
  shots at the Bruinen ford and the Caravanserai (DPR 1, 35 px/room).
- **Next:** owner re-tests stage 26.
- **Commits:** 7c2e6a1, eb7097a, plus this one.

### 2026-10-08 — Stage 26 (community tilesets)

- **Done:** Gefe & Rik (v0.1, Octavia) and Gray's Map (v1.1, Sunnyl75),
  MIT, after Desert; files unmodified, our own flow chevrons
  (`scripts/build-flow-chevrons.py`). Catalogue fields `aliases` (Gray's
  rapids → its water), `background` (#ffffff) and `streamsAsIs`
  (untinted flow marks, live and in the HTML replay). Choosing a set
  switches the background to white; leaving it restores the user's
  (`chooseTileset`, `mapper.backgroundBefore`). Credits, ADR 0088.
- **Checked:** typecheck; unit 2503; e2e 507/508 (typed-settings:48 ff
  flaky under load, passes on rerun); tileset spec 6/6. Deploy +0.40 MB.
- **Next:** owner tests stage 26 (test guide in the stage file); not
  released.
- **Commits:** a32c0f1, 94ed83c, 11e8630, 5a03d85, d2ce86b, 23f130e,
  5a215da, dfdc81c, plus this one.

### 2026-10-08 — Stage 25 rounds 4–7 (pane name tag)

- **Done:** hovering a borderless pane shows its name centred on the top
  row, at once, in the close cross's colour, no background. Built-in
  panes but the map have it; script panes opt in with
  `createPane{tooltip = true}` (default off; API reference and manual).
  Recorded in runs like `cross`. ADR 0087 with addenda.
- **Owner:** approved.
- **Checked:** typecheck; unit 2494; e2e 504/506 (script-code-editor ff
  and replay flaky under load, both pass on rerun).
- **Next:** not released; the owner decides when. Stage 25 otherwise
  awaits the owner's live test.
- **Commits:** 859dcd6, 3e32abe, 7b44658, 6f1d14a, plus this one.

### 2026-10-08 — Release 0.1.53

- **Done:** released 0.1.53 (tag v0.1.53, owner's go): stage 24 loading
  indicators and stage 25 polish rounds 1–3.
- **Checked:** typecheck, unit 2491, e2e 500/502 (appearance:34 ff and
  map-notes:40 flaky, known), build:pages smoke 10/10; Pages deploy
  green, live release.json 0.1.53, test:prod against the live site 10/10.
- **Next:** owner tests stage 25 live.
- **Commits:** a998d91, plus this one.

### 2026-10-08 — Release 0.1.54

- **Done:** released 0.1.54 (tag v0.1.54, owner's go): Samsung Internet
  phone detection (ADR 0086).
- **Checked:** build:pages smoke 10/10; Pages deploy green, live
  release.json 0.1.54; test:prod against the live site.
- **Owner:** verified on the phone: Samsung Internet from the Discord
  link now gets the phone layout.
- **Commits:** 3501eb1, plus this one.

### 2026-10-08 — Samsung Internet phone detection

- **Owner:** Samsung Internet (opened from Discord) shows "Window too
  small" on the phone; Chrome works.
- **Cause:** Samsung Internet does not match `(pointer: coarse) and
  (hover: none)`, so neither device flag was set.
- **Done:** touch fallback: `maxTouchPoints > 0` and a short side < 600
  or Android (ADR 0086).
- **Checked:** typecheck, unit 2493, e2e phone-layout/phone-touch/chrome 45/45.
- **Next:** release on the owner's go; owner checks in Samsung Internet.
- **Commits:** 2b19be2, this one.

### 2026-10-08 — Stage 25 round 3

- **Owner (round 2):** drop the map colour code row; named colours only,
  with Black and White.
- **Done:** single cycler row, `backgroundCode` removed, White added
  (dark lines); ADR 0085 addendum.
- **Checked:** typecheck, unit 2491, e2e map-background/chrome/
  phone-frames 50/50.
- **Next:** owner tests; release 0.1.53 on the owner's go.
- **Commits:** f60edfd, 5b4d558, this one.

### 2026-10-08 — Stage 25 round 2

- **Owner (round 1):** key manager has no x (its `?` under it); outline
  should follow the main background; Mapper background as check-box rows,
  "Background colour", add Dark paper; "None" tint column unclear. Then:
  the x should sit on top, authors should not reserve cells.
- **Done:** x always on script panes, `createPane{cross=false}` opt-out
  (pane bar); `--pane-outline` from the bg; mapper check-box rows +
  `backgroundCode`, Dark paper with dark map lines; None → Plain + hint.
  ADR 0084/0085 addenda.
- **Checked:** typecheck, unit 2492, e2e 498/502 (appearance:34 ff,
  script-code-editor:122 ff, loading:52, map-notes:40 flaky; all pass
  alone).
- **Next:** owner tests round 2; release 0.1.53 on the owner's go.
- **Commits:** 06527f0..HEAD.

### 2026-10-08 — Stage 25 polish round

- **Owner:** feedback batch (script pane x/grab, hover outline, profile
  Enter = edit, Panes General → Appearance, map background, manual trims).
- **Done:** all items, three parallel agents; ADR 0084 (script pane x,
  outline), 0085 (map background), 0051 addendum (empty #lua arg = nil).
- **Checked:** typecheck, unit 2488, e2e 495/498 (3 editor.spec
  start-page timeouts under load, 48/48 on rerun).
- **Next:** owner tests stage 25; release on the owner's go (0.1.53
  would carry stages 24 and 25).
- **Commits:** e7233b6..HEAD.

### 2026-10-07 — Stage 24 closed

- **Owner:** round 2 approved ("looks good now"); no release yet.
- **Done:** stage 24 marked done; agent worktrees and branches removed.
- **Next:** release 0.1.53 on the owner's go (stage 24); then test the
  phone on mobile data.
- **Open:** flaky e2e under full-suite load: `map-notes.spec.ts:40`,
  `appearance.spec.ts:34` (Firefox caret), `replay.spec.ts:101`,
  `script-code-editor.spec.ts:122` (Firefox), `live-mock.spec.ts`
  (Firefox); all pass in isolation.
- **Commits:** this one.

### 2026-10-07 — Stage 24 round 2

- **Owner (round 2):** on Regular 3G `<< Enter MUME >>` still first, then
  the other rows; 4G and unthrottled fine; fade a third shorter.
- **Cause:** the DejaVu Sans Mono fallback face loaded only after the
  start page's first layout; while it loaded, `font-display: block` hid
  all regular-weight text, so the bold row faded in alone (video evidence,
  ADR 0083 item 5). Round 1's opacity samples and screenshots could not
  see it (screenshots wait for fonts).
- **Done:** fallback face preloaded and gated (`renderFaces`), reveal
  waits for `document.fonts.ready`, one 1350 ms fade for all rows;
  `scripts/throttle-proxy.ts` and Firefox/dev/video in
  `throttled-start.ts`; regression e2e in `loading.spec.ts`.
- **Checked:** Chromium and Firefox × dev / production build / preview at
  3G via the proxy, plus CDP 3G and a 30 s link: all rows on one curve.
  Typecheck, unit 2475, e2e 488/491 (appearance preload expectation
  updated; a Firefox caret test passed on rerun), prod smoke 10/10.
- **Next:** owner tests round 2; release on the owner's go.
- **Commits:** 024590a, 7cc9348, this one.

### 2026-10-07 — Stage 24 round 1

- **Owner (round 1):** <<Enter MUME>> still first on 3G and no visible
  fade; map bar should be modern, not TUI; banner should show at once;
  menus fade in slowly (~2 s).
- **Done:** banner drawn in index.html from the first paint (inlined
  font subsets, shared start layout), bar under it with real byte
  progress, font gate 4 s → 45 s safety net, ~2 s menu fade; map
  overlay as a small modern pill with a thin bar (ADR 0083).
- **Checked:** typecheck, unit 2476, e2e 487/489 (replay file:// and a
  Firefox editor test failed under load, 156/156 on rerun), CDP 3G/4G
  screenshot series (`scripts/throttled-start.ts`).
- **Next:** owner tests round 1; release on the owner's go.
- **Commits:** 827f7d1..46acf36, 67644dc, af67554, 439584f, this one.

### 2026-10-07 — Stage 24 finished (loading indicators)

- **Done:** parts A (start page loader, font gate, fade-in) and B (map
  overlay bar, worker progress) merged; the map bar now draws like the
  start loader (solid fill box, clipped `░` track, no seams). GitHub
  Pages gzips `arda.mm2`, so the build embeds its size as the byte total.
  ADR 0083 complete, test guide in the stage file.
- **Checked:** typecheck, unit 2469, e2e 483/484 (live-mock Firefox
  teardown timeout, passes 12/12 on rerun), build:pages smoke 10/10
  (`--skip-live`, 0.1.52 is live).
- **Next:** owner tests (stage file test guide); release on the owner's go
  (bump the version first).
- **Open:** the flaky `map-notes.spec.ts:40` hover-delay test.
- **Commits:** 9e4c877, 70548dd, plus this one.

### 2026-10-07 — Release 0.1.52

- **Done:** released 0.1.52 (tag v0.1.52, owner's go): the manual and
  GMCP documentation fixes of this session.
- **Checked:** typecheck, unit 2445, e2e 468/470 (map-notes hover flaky,
  fails on 0.1.51 too; caret test passed on rerun), build:pages smoke
  10/10; Pages deploy green, live release.json 0.1.52, test:prod against
  the live site 10/10 (one failure right after deploy, then 10/10 twice).
- **Open:** the flaky `map-notes.spec.ts:40` hover-delay test.
- **Commits:** dfa255f, plus this one.

### 2026-10-07 — Manual audit, GMCP audit, stage 23 planned

- **Done:** #script/#lua got their own sections in the profile manual;
  broad manual audit fixed (prompts, colours, pane paths, About, README,
  editor keys, Room.Chars …); GMCP reference completed and checked
  against the owner's runs backup (Room.UpdateExits confirmed, Group and
  Room.Chars fields).
- **Stage 23 (remote editing):** researched and planned, then parked
  by the owner; the stage file keeps research, decisions and plan.
- **Open:** MUME.Client Edit/View unhandled and recorded (stage 23,
  parked); the map ignores Room.UpdateExits (door changes); Room.Known
  parked by the owner; `#help replay` says "handled from the menus".
- **Commits:** 6f3afe2, a844c4e, f934670, 35ae682, 4cac068, acc9921,
  this one.

### 2026-10-06 — Stage 22 closed

- **Owner:** Shimrod set on the phone works well, no lag. Stage 22 done.
- **Also:** Discord post for 0.1.49 → 0.1.51 drafted with the owner.
- **Commits:** this one.

### 2026-10-06 — Stage 22 round 1, release 0.1.51

- **Owner:** Desert credit "Khazdul"; order Default, Shimrod
  (alternating), the four seasons, Desert last. Otherwise approved.
- **Done:** both changes (126bd2e). Released 0.1.51 (tag v0.1.51, owner's
  go), including phone new-user defaults (ADR 0081).
- **Checked:** typecheck, unit 2439, e2e 470/470, build:pages smoke 10/10;
  Pages deploy green, live release.json 0.1.51, test:prod 10/10.
- **Next:** owner tries a Shimrod set on the phone (stage 22 step 5).
- **Commits:** 126bd2e, baf9647, plus this one.

### 2026-10-06 — Stage 22 map tilesets

- **Owner:** selectable map tilesets in Options → Mapper: Desert (owner's
  edit of Shimrod's, OK'd by Shimrod), Shimrod's four seasons, and
  Shimrod alternating by MUME season. Replay uses the client's set.
- **Done:** ADR 0082. Catalogue `src/map/tilesets.ts` (folder + entry per
  set, per-file fallback to default pixmaps); mixed tile sizes (arrays
  ≤ 256²); live swap; `mapper.tileset`; replay embeds the resolved set.
- **Checked:** typecheck, unit 2439, e2e 468/470 (2 Firefox flakes pass
  on rerun), map bench, build:pages smoke 10/10.
- **Open:** owner to judge licensing of tiles derived from CC BY-NC/ND 3D
  models (noted in THIRD_PARTY_NOTICES); ~38 MB GPU per non-default set
  (watch phones). Not released.
- **Commits:** 1848b6e, cc3d25d…61f7d1a, plus this one.

### 2026-10-06 — Phone new-user defaults

- **Owner:** the banner shows on his phone only at Hack 15 or smaller;
  a new phone user should start smaller, without UI, pane bar or Map search.
- **Done:** ADR 0081. On a phone the store's defaults are Hack 14 and the
  UI pane off; the shell enables no bundled scripts. Stored settings and
  desktop unchanged.
- **Checked:** typecheck, unit 2424, phone e2e 26/26 (new
  `phone-new-user.spec.ts`), chromium e2e 219/220 (the known flaky replay
  file:// test; passes on rerun).
- **Next:** not released (owner: wait). Owner tries a fresh phone
  profile per the stage 19 file; ships with the next release.
- **Commits:** a5eb61f, plus this one.

### 2026-10-06 — Hover default Full, release 0.1.50

- **Owner:** 0.1.49 checked (stage 21 guide and a fresh profile) fine.
- **Done:** ADR 0080. Room info on hover defaults to Full;
  SETTINGS_VERSION 2 moves a stored Minimal (old default) to Full once.
- **Checked:** typecheck, unit 2423, e2e 465/465 (map-notes now starts
  from Minimal explicitly), build:pages smoke 10/10 in both browsers.
- **Released:** 0.1.50 (tag v0.1.50, owner's go). Pages deploy green, live
  release.json 0.1.50, test:prod against the live site 10/10.
- **Also:** Discord post for 0.1.47 → 0.1.49 drafted with the owner.
- **Commits:** 11b66d5, e2fc514, plus this one.

### 2026-10-06 — Release 0.1.49

- **Checked:** typecheck, unit 2422, e2e 465/465 (the known flaky tests
  all passed), build:pages smoke 10/10 in Chromium and Firefox.
- **Released:** 0.1.49 (tag v0.1.49, owner's go): stage 21 (room notes,
  map search, far fit ADR 0079) and new-user defaults (ADR 0078). Pages
  deploy green, live release.json 0.1.49, test:prod against the live site 10/10.
- **Next:** owner tests stage 21 per the guide and a fresh profile.
- **Open:** flaky e2e (replay file://, layout drag-cursor, scrolling
  stats, underscores profile list) worth stabilising.

### 2026-10-06 — Far search fit

- **Done:** stage 21 round 3 item 1, ADR 0079. When the player's room and
  a searched/marked room cannot both fit even at ZOOM_MIN, `fitRooms`
  fits the targets alone (else the nearest target) instead of centring
  halfway. Unit test added; 2422 unit tests pass.
- **Next:** owner check in 0.1.49; D1 full check and release.
- **Open issues:** none new.
- **Commits:** 26c49cc, plus this one.

### 2026-10-05 — New-user defaults

- **Done:** ADR 0078. New installs get Hack 17 with bright bold; a 40-cell
  right dock (Character over Group | Timers, then Comm, frameless UI, the
  pane bar); map 21 % wide; Map search pre-placed under the map (off,
  FIND dim); `panebar` and `mapsearch` enabled once per fresh install
  (no settings record + empty script library). Stored settings keep their
  look (legacy pins in the migration). Pane bar tooltips removed.
- **Checked:** typecheck, unit 2422, e2e 463/465 (replay file:// comment
  timing flaky, fails on the old code too; underscores profile list
  flaky, passes alone). The e2e suite now starts as an existing install
  (`tests/e2e/legacy-state.ts`); `new-user.spec.ts` covers a fresh one.
- **Open:** an install with no settings record but old use counts as new;
  an unmoved map is 4 % narrower for existing users too.
- **Next:** owner looks at a fresh profile (private window); release
  with 0.1.49 on the owner's go (not yet).
- **Commits:** 7e59808…646a320, plus this one.

### 2026-10-05 — Stage 21: Room notes and map search

- **Research:** MMapper notes/flags; arda.mm2 has 1 283 notes, 13 855
  contents, 6 241 flagged rooms. Notes were skipped by our reader.
- **Owner decisions:** notes toggle (on), hover Off/Minimal/Full (never
  area/terrain), search API, path text, marks until cleared with
  follow-on-move zoom, no own notes (ADR 0077, stage file).
- **Done:** A notes in the game window + hover box; B `mapSearch`,
  `mapPath`, `mapRoom`, `mapMark` duration 0 / focus "move", pane
  checkbox/radio; C bundled `mapsearch` pane; test guide.
- **Checked:** typecheck, unit 2398, e2e 458/461 (layout drag-cursor
  test fails on eb9eb6c too; scrolling stats flaky, passes alone); map
  bench within budgets with a 200-room endless mark.
- **Next:** owner's go for release, then owner test per the guide.
- **Open:** note/Room.Info arrival order unverified live; notes need the
  Map pane running; pre-existing layout.spec drag-cursor failure.
- **Owner round 1:** hover fixes (top edge, after click), green name,
  text size, MMapper-style Full preview outside the pane; no way, case
  or regex in Map search; pane bar gear menu (removed again in round 2). Unit
  2419, e2e 462/465 (same pre-existing failures).
- **Owner round 2:** pane bar gear reverted; hover box beside the
  pointer; no tooltips in Map search; hover sizes one step smaller.
  Notes in the game window confirmed fine. Unit 2404.
- **Next:** owner's go for release 0.1.49.

### 2026-10-05 — Stage 20: Mudlet import

- **Research:** owner's Mudlet profile analysed (`mudlet.md` §8–§9); a
  Lua-subset prototype translated 203/212 own items to tt++.
- **Owner decisions:** Mudlet into intent Goal 11; profile only, never
  scripts; third-party packages skipped with the built-in replacement.
- **Done:** intent, spec §2.11, ADR 0076, stage file. `src/import/`
  xml, zip, mudlet-lua (subset + inlining), mudlet; archive unpacking
  in the UI; help line. Owner sample: 204 translated, 23 kept, 7
  packages skipped; loads without errors.
- **Checked:** typecheck, unit 2356, e2e 454/454.
- **Next:** owner test (guide in the stage file), then release on go.
- **Owner round 1:** no `#class`, no `#nop` per untranslated item (one
  summary line; the report lists them), gate-prefix mechanism removed.
  Sample now: 203 translated, 24 not translated, 7 packages skipped.
- **Owner round 2:** colorizers with no visible colour (keep text,
  black background; verified against Mudlet's source) give no
  `#highlight`. Sample now: 195 translated, 32 not translated, 7
  packages skipped.
- **Released:** 0.1.48 (tag v0.1.48, owner's go). build:pages smoke
  green, Pages deploy green, live release.json 0.1.48, test:prod 10/10.
- **Parked (owner):** whether the colorizers show colour in Mudlet;
  revisit if a user reports missing highlights.
- **Next:** owner keeps using 0.1.48; feedback goes in the stage file.

### 2026-10-04 — Stage 19: phone access (touch fixes and phone layout)

- **Research:** `notes/research/mobile.md` (layout, input, menus, platform).
- **Owner decisions:** build A (touch fixes) and B (phone layout); a phone
  is for logging in and chatting; desktop must not change, desktop
  changes asked first. Approved for desktop too: clickable `ESC …` footer
  tokens and a `#menu` command.
- **Done:** intent Goal 12, spec §2.12, ADR 0075. Device flags
  (`?touch=1`/`?phone=1`), ☰ menu button, no input refocus on taps,
  whole-row taps, swipe scroll; `allocatePhone` with a tab strip,
  lowered phone guard, keyboard-aware visible area, safe areas,
  desktop-only notes.
- **Checked:** typecheck, unit 2266, desktop e2e 426/426 (rerun clean),
  phone e2e 9/9 (Pixel 7 emulation). Not yet on a real phone.
- **Released:** 0.1.45 (tag v0.1.45, owner's go). build:pages smoke
  green, Pages deploy green, live release.json 0.1.45, test:prod 10/10.
- **Owner round 1** (real Samsung phone): unreachable frame content
  (Scripts buttons, footers, Statistics, History), banner clipped at ~41
  cols (DPR 3.5, no width check), Chrome autofill bar over the keyboard
  (phone command line is now a one-row textarea; password prompt swaps in
  a real password input). Released 0.1.46: deploy green, test:prod 10/10.
- **Owner round 2:** map did not follow (hidden MAP tab stopped
  forwarding; phone now forwards while hidden), pinch zoom added, locate
  rows split by MUME at phone width (phone NAWS is now at least 80 cols),
  link check on resume with Reconnect selected (5 s ping). Released
  0.1.47: deploy green, test:prod 10/10. Disconnect on app switch is
  accepted (no keep-alive possible).
- **Verified by owner:** autofill bar gone, pinch, locatel, resume menu. Stage done.
  Left: profile editor lite cuts long rows at ~40 cols; script pane and
  editor fields are still `<input>`.
- **Commits:** 5a84db2 … 9d42a2b, plus this one.

### 2026-10-04 — Stage 18: almanac (game time API and showcase script)

- **Owner decisions:** tabbed almanac (NOW/PLAN/LORE) as a bundled
  showcase script; clock first, then API; events are data players can
  add; the event list is a first draft to review later.
- **Done:** ADR 0074, spec §2.10, research `notes/research/almanac-events.md`
  (Faine files). Clock: weekday fix, Event.Sun light/dark sync, moon and
  season model (`src/gmcp/gametime.ts`), Event.Moon check. Lua
  `gameTime`, `gameTimeFind`, `localTime`, `sysGameTimeEvent`. Bundled
  `almanac.lua` with condition text parser, add/export/import. Pane links
  now fire on press+release (a redraw could swallow the DOM click).
- **Checked:** typecheck, unit 2239, full e2e, almanac + script-pane e2e
  100/100 repeated.
- **Owner rounds 1–3:** MUME-time countdowns, click event editor with
  icons, Sundeath out; events from mumeinfo.txt and yllemo (unconfirmed
  left out); NOW clock ticks game minutes; PLAN as a day timeline with a
  now marker and click-to-mark days.
- **Released:** 0.1.44 (tag v0.1.44, owner's go). build:pages smoke
  green, Pages deploy green, live release.json 0.1.44, test:prod 10/10
  against mumecockpit.com (ADR 0028's khazdul.github.io URL now
  redirects; use ADR 0029's).
- **Open:** event list review; placement (own 50-col lane); reminders
  without sound.
- **Commits:** 5d29fdb … 0878804, plus this one.

### 2026-10-04 — Stage 17: JMC import fixes, release 0.1.43

- **Done:** owner test files `~/jmc-test` (MUME.set, MUME-extra.set,
  global.set). Fixes from running them: JMC `&x` colour codes → `<xyz>`,
  text `#if` comparisons quoted, `#N cmd` repeats, `#beep` → `#bell`,
  comments no longer inside `#class` blocks. Unit 2192 green.
- **Open:** a nested `#action` inside a JMC alias loses its priority and
  group without a report note.
- **Released:** 0.1.43 (tag v0.1.43). build:pages smoke green, Pages
  deploy green, live release.json 0.1.43, test:prod 10/10.
- **Next:** owner test.
- **Commits:** 58a13cd, 15892ab, 0a02b0f, f88f4e2, plus this one.

### 2026-10-04 — Stage 17: foreign import (tt++, JMC, Powwow), release 0.1.42

- **Owner decision:** import TinTin++, JMC and Powwow (Mudlet out), with
  feedback: detected format, translated / kept / skipped counts, why.
- **Done:** intent Goal 11, spec §2.11, ADR 0073, stage file. Pure core
  `src/import/` (decode, detect, keys, three translators, multi-file
  `#read`), lazy chunk; IMPORT takes several files and shows an import
  report frame (EDIT / OK). Output always loads in the engine.
- **Checked on real files:** Arctic JMC 750 translated, Powwow
  Config.demo 273, Cockpit's 21 tt++ files 796; all load. Unit 2184
  green, typecheck clean, import + chrome e2e green.
- **Found:** engine reads `\}` as an escaped brace, tt++ does not (stage
  file, Build notes); the importer rewrites it. Engine unchanged.
- **Released:** 0.1.42 (tag v0.1.42, also carries stage 16). build:pages
  smoke green, Pages deploy green, live release.json 0.1.42, test:prod 10/10.
- **Next:** owner test (stage file test guide).
- **Commits:** 6123901, cee672c, 092ca7e, 8dfe539, 977cbc3, 2b132ed,
  2e95e5a, a858ede, 150d27a, 48b00c8, 66d5456, 14a8779, plus this one.

### 2026-10-03 — Research: importing foreign client settings

- **Owner asks:** import settings from JMC, Mudlet, Powwow and tt++,
  with automatic format detection and translation into a new profile.
- **Done:** research only, from each client's source and real files.
  Notes in `notes/research/import/` (README overview plus one file per
  client). Conflicts with the intent non-goal "Import of existing tt++
  or Cockpit profiles": needs an owner decision before a stage is planned.
- **Found on the way:** our engine does not strip tt++ `/* */` comments,
  and tt++ GMCP event names/arguments differ from ours.
- **Next:** owner decision on scope; then intent/spec change and a stage.
- **Commits:** 54eb174, plus this one.

### 2026-10-03 — Stage 14 round 3: pane bar shrinks and scrolls, release 0.1.41

- **Owner asks:** the bar should fit narrow widths like the Char pane:
  buttons shrink to 2 cells, full names when there is room, symmetric;
  past that, two-finger sideways scroll and arrows at both ends.
- **Done:** one row always (no wrap); full / shrunk (mirror-even spare
  cells, names cut CHAR → CHA → CH) / scrolled (`←` `→` arrows, page per
  click, dim at the end). New `pane:onWheel(fn)` for all scripts (ADR
  0072; ADR 0065 round 3). Unit 2084 green, typecheck clean, panebar +
  script-panes e2e green (Chromium, Firefox).
- **Released:** 0.1.41 (tag v0.1.41). build:pages smoke green (run by
  the owner), Pages deploy green, live release.json 0.1.41, test:prod 10/10.
- **Next:** owner test (round 3 guide in the stage file): narrow names,
  arrows, swipe speed.
- **Commits:** d58c516, 5f962ba, a325f80, 790eb41, plus this one.

### 2026-10-03 — Stage 9 map fix: lookalike rooms west of Mirkwood, release 0.1.40

- **Owner report:** running west from The Entrance to Mirkwood the map
  stayed one room behind along the "Old Forest Road" rooms.
- **Done:** locator step 2 needs exits or description to agree (both
  from an unlocated origin); a lost tracker advances tentatively along a
  single-target exit; no id learning from a tentative origin; learned
  ids need name and exit set. ADR 0071. New `bench/map-locate-bench.ts`:
  Tracker 0.75–0.91 → 0.47–0.53 µs, locate() 0.30–0.41 → 0.07–0.12 µs
  per Room.Info. Unit 2070 green, typecheck clean, map e2e 8 green.
- **Released:** 0.1.40 (tag v0.1.40), also carries the manual find
  work. build:pages smoke green, Pages deploy green, live release.json
  shows 0.1.40, test:prod 10/10.
- **Next:** owner retests the Mirkwood walk.
- **Commits:** b682ffb, c00a066, 24f8ff0, plus this one.

### 2026-10-03 — Manual audit; Ctrl+F in the manuals and from LITE (not released)

- **Owner asks:** is the API manual current with the last days' work;
  Ctrl+F in the script and profile manuals; find/replace when editing a
  profile.
- **Done:** manual audit: script manual on pane shade tags, adaptive
  copy2cecho, gauge colours, all five bundled scripts; profile manual on
  #showme self-matches, bold brightening, the MANUAL button. Find panel
  in ManualView (both manuals); Ctrl+F/Ctrl+H in LITE open EDITOR search
  from the selected entry. ADR 0070. Unit 2065 green, typecheck clean,
  related e2e 122 green (Chromium, Firefox).
- **Owner test:** looks good; not released yet (owner's call).
- **Next:** release together with stage 16 when the owner says so.
- **Commits:** e7b2804, 06457f8, af5b57a, e8a4331, b62ffc3, a9e5e7c,
  da845f8, plus this one.

### 2026-10-03 — Fix: map loses the player in the Grey Havens, release 0.1.39

- **Owner report:** the map stops tracking in the Grey Havens; Cockpit
  (MMapper) keeps it on the same map file.
- **Found:** MUME sends UTF-8 (`Lhûn Street`), arda.mm2 is all ASCII
  (`Lhun Street`), and the Grey Havens rooms have no server id in the
  map, so the direction and text matches failed. Found from Cockpit's
  Forlond log; the browser run was not read.
- **Done:** ASCII folding in `normalizeText`/`hashNormalized`, ADR 0069,
  unit test (fails without the fix). Unit 2056 green, typecheck clean.
- **Open:** after a failed match the next move is tried from the stale
  room (the miss cascades). Left as is; it matters less now.
- **Verified:** owner ran the Grey Havens on the dev server; the map
  keeps tracking.
- **Released:** 0.1.39 (tag v0.1.39). Pages deploy green, live
  release.json shows 0.1.39, test:prod against mumecockpit.com 10/10.
- **Commits:** 4a0846e, c8a0905, 32bcc95, 1d9a047, plus this one.

### 2026-10-03 — Release 0.1.38: stage 16 readability

- **Released:** 0.1.38 (tag v0.1.38): readability script and adaptive
  colours. build:pages smoke green, Pages deploy green, live
  release.json shows 0.1.38, test:prod against mumecockpit.com 10/10.
- **Next:** owner test of stage 16 (test guide in the stage file).
- **Commits:** 2346db4, plus this one.

### 2026-10-03 — Stage 16: readability script, adaptive colours (not released)

- **Done:** adaptive colours (`~` in cecho/replaceLine/pane tags and
  highlight; `ADAPTIVE_COLOR | rgb`; 4.5:1 on the current bg, hue kept,
  unchanged when it passes; live per-root custom properties, so the
  scrollback recolours; script panes resolve on their own bg). ADR 0068.
  `lineTags()` API. Bundled `readability.lua`: Lamia's 446 mobs (converted
  by script), generic fallbacks, flags, movement, exits per word, six
  settings, help with credit.
- **Verified:** typecheck clean, unit 2055 green (+50), e2e 410/410
  (readability spec in both browsers); bench unchanged within noise.
  Script cost over 147k run-log lines: +2.1 µs/line, no prose rewritten.
- **Next:** release (owner; permission-gated), owner test per the stage
  file's test guide.
- **Commits:** ba5f2aa, e6adb8c, 069316c, 6b236e1, plus this one.

### 2026-10-03 — Bold orc in the Appearance preview, release 0.1.37

- **Owner request:** a bold example line in the Appearance preview to
  show what "Bold brightens colours" does, from a real enemy line.
- **Found:** Cockpit run logs show enemies as `ESC[31m*a Dwarf*ESC[0m,
  wielding ..., is standing here.` (red, not bold); no bold mob lines.
- **Done:** `*an Orc*, wielding a scimitar, is standing here.` with the
  name bold red via `wc-bold wc-f1`, so the option switches it to bright
  red. e2e for text, weight and the colour switch.
- **Released:** 0.1.37 (tag v0.1.37), build:pages smoke green, Pages
  deploy green, live release.json shows 0.1.37, test:prod 10/10.
- **Commits:** 40b8fec, 8033c2e, plus this one.

### 2026-10-03 — Release 0.1.36: stages 14 and 15 approved

- **Owner test:** overview test of the pane bar and spanning panes OK;
  both stages approved and closed.
- **Released:** 0.1.36 (tag v0.1.36), build:pages smoke green, Pages
  deploy green, live release.json on mumecockpit.com shows 0.1.36,
  test:prod 10/10. Includes Options → Text input (ADR 0066).
- **Note:** test:prod must target https://mumecockpit.com (the
  github.io URL redirects; ADR 0029).
- **Commits:** 40b3412, 067b595, plus this one.

### 2026-10-03 — Stage 15: spanning panes (not released)

- **Owner request:** a pane spanning all lanes of a dock (e.g. Map
  across two right columns). Mockup approved: strip drop target only,
  full-width spans before/after the lanes, fold into one lane, new panes
  stay in lane 0.
- **Done:** `DockState { lanes, head, tail }`, `LaneRef`, fold
  invariant, span-aware allocation (unchanged without spans), migration,
  strips + dock-wide bar + exact ghost, span↔lanes handle. ADR 0067.
  Built in a worktree, fast-forwarded onto main.
- **Verified:** typecheck clean, unit 2005 green, e2e 405/406; the
  failure (appearance.spec.ts:34 Firefox caret) passed 5/5 alone.
- **Next:** release 0.1.36 (owner; permission-gated), owner tests of
  stages 14 and 15.
- **Commits:** 9d29068, 6f8cee7, db6f920, f374c4c, ea66db5, plus this one.

### 2026-10-03 — Stage 14: owner feedback round 2 (not released)

- **Owner feedback:** hover = slightly lighter text and fill, readable off
  buttons, sticky hover, hover in the API, wrap only when a button truly
  does not fit.
- **Done:** `pane:setHover` and `{hover=}` on links (band default,
  lighten, none); position-based hover tracking (root cause: leaves onto
  the close cross / float handles were ignored); off = `@mid` on
  `@track` (~2.8:1); no close cross on borderless script panes; exact
  wrap. ADR 0065 round 2.
- **Verified:** unit 1976 green; e2e 401/402, the failure
  (replay.spec.ts:100 Chromium) passed 32/32 alone, a load flake.
- **In parallel:** stage 15 (spanning panes) is being built in a
  worktree; owner chose strip-only, full-width spans.
- **Commits:** 9f2c64b, 0fa9094, 913fdbe, plus this one.

### 2026-10-03 — Stage 14: owner feedback round 1 (not released)

- **Owner feedback:** grip to drag a one-row bar, padded equal-width
  buttons, always horizontal flow with wrap, Character-pane toggle
  colours, default place bottom of the right dock.
- **Done:** `pane:setGrip(row, col, len)` (grab cursor, immediate move),
  inverted hover on glow cells, panebar rework (`∷` grip, ` NAME `
  buttons, flow layout, right dock lane 0 last). ADR 0065 amended.
- **Verified:** typecheck clean, unit 1972 green, e2e 399/400 on the
  full run; the one failure (keymanager focus, Chromium) passed 40/40
  on its own, so it flakes under load.
- **Next:** release 0.1.36 (owner; permission-gated), owner test.
- **Commits:** a7ebdb0, 799671d, 796ccd3, plus this one.

### 2026-10-03 — Stage 14: pane bar; Options → Text input (not released)

- **Owner request:** a bundled menu bar script with short-name toggle
  buttons for every pane; mockup approved in a simplified form (no
  per-pane colours, light = on, dark = off). Owner: no frame, off by
  default, bottom dock. Options: new Text input menu, Elrond narrate
  line (palette 3) in the Appearance preview.
- **Done:** pane list Lua API (`getPanes`, `setPaneOn`, `pane:dock`,
  `pane:wantSize`, `sysPanesChanged`, `createPane{short,border,lane}`),
  shade tags in pane text, per-lane minimum (1-row bar lane), soft grip
  for borderless script panes, `panebar.lua`. ADR 0065. Text input menu
  and preview line, ADR 0066 (built in a worktree, merged).
- **Verified:** typecheck clean, unit 1963 green, e2e 400 green
  (Chromium + Firefox) on the merged main.
- **Not released:** the version bump and tag push were blocked by the
  session's permission check; the owner releases per ADR 0028.
- **Next:** release 0.1.36, owner test per `docs/stages/14-panebar.md`.
- **Commits:** 356bd14, f6f5010, 68810aa, df84aa4, 231baf5, 128eefb,
  8595aed, 18d6620, 70acc51, dd7368b, c2b43f2, 083c32f, plus this one.

### 2026-10-03 — Stage 13: dock lanes, release 0.1.35

- **Player request (via owner):** several columns in a side dock, several
  rows in the top/bottom dock.
- **Done:** `DockState = { lanes }`, lane 0 at the screen edge, empty
  lanes removed; old layouts migrate. A lane's cross-axis edge band
  (1–3 cells) makes a new lane; lane boundaries resize; the gap resizes
  the innermost lane. ADR 0064 (with implementation notes).
- **Verified:** typecheck clean, unit 1930 green, e2e 390 green
  (Chromium + Firefox). The Firefox float-corner cursor check in
  `layout.spec.ts:246` is flaky, also before this change.
- **Released:** 0.1.35 (tag v0.1.35), build:pages smoke green, Pages
  deploy green, live release.json shows 0.1.35.
- **Owner test:** overview test OK, approved; stage 13 closed.
- **Commits:** 6f1e22e, 36b3767, 4f5aa18, 0c8dc25, d692b2a, 98a38dd,
  plus this one.

### 2026-10-03 — Input options: auto-clear and autosuggest, release 0.1.34

- **Owner request:** two `[X]`/`[ ]` toggles directly in the Options hub,
  both default off: "Auto-clear input" (empty line after Enter) and
  "Input autosuggest" (Cockpit's inline history suggestion).
- **Done:** `Settings.input { autoClear, autosuggest }` (not in the VIEW
  snapshot); grey ghost text after a space, Right/End take all, Tab takes
  a word, macros still win; no suggestion while browsing history. ADR 0063.
- **Verified:** typecheck clean, unit 1913 green, chrome e2e green
  (Chromium + Firefox).
- **Released:** 0.1.34 (tag v0.1.34), build:pages smoke green, Pages
  deploy green, live release.json shows 0.1.34.
- **Next:** owner feedback on the two input options.
- **Commits:** fe26104, 1de3111, 537ee5b, cbc3b7f, f04589a, bce0c50,
  5e8c162, plus this one.

### 2026-10-03 — Themes for the dark backgrounds, release 0.1.33

- **Owner request:** tune the palette for every non-black background as
  for paper. Owner chose: a distinct theme per background, ≥ 4.5:1,
  black stays DOS, matching font colour.
- **Done:** `BACKGROUND_THEMES` (Kanagawa, Everforest, Tokyo Night,
  Tomorrow Night, Ayu, Dracula, Solarized, Gruvbox, Nord), lifted to
  4.5:1; `backgroundPatch` sets fg + palette on every preset; "Reset
  palette" follows the background. ADR 0061.
- **Verified:** typecheck clean, unit 1901 green, Appearance e2e green.
- **Preview:** room description one line shorter; three coloured lines
  added under the prompt (cyan, magenta, red); box 52 wide; the blanks
  around the flash row dropped so it fits at 800 px.
- **Font colours:** named presets sage, silver, mist, wheat, lavender,
  frost, ink (ash/stone/shadow removed); themes use them. ADR 0062.
- **Released:** 0.1.33 (tag v0.1.33), build:pages smoke green, Pages
  deploy green, live release.json shows 0.1.33.
- **Next:** owner feedback on the themes.
- **Commits:** d1904e8, a8f4484, cbb45e7, 9cec3d2, 7ed81a4, 6fa713c,
  0a4f8fb, plus this one.

### 2026-10-03 — Appearance option "Bold brightens colours", release 0.1.32

- **User report (Discord):** bold mob names (MUME `change colour`, bold
  in default colour) barely visible in DejaVu Sans Mono.
- **Owner decision:** add an option, default off (Cockpit look).
- **Done:** `boldBright` setting; bold colours via CSS tokens
  (`--bold-0..7`, `--bold-fg`), live without redraw; default silver →
  white; paper keeps black ink. Inverse runs not brightened. ADR 0060.
- **Verified:** typecheck clean, unit 1879 green, e2e green (one
  Firefox `scripts.spec` flake passed on rerun).
- **Released:** 0.1.32 (tag v0.1.32), build:pages smoke green.
- **Commits:** a98afac, 19279be, f62c659, 1edbffa, plus this one.

### 2026-10-03 — Map wheel always zooms, release 0.1.31

- **User report (Discord):** on a laptop trackpad, pinch / two-finger
  swipe changed map layer instead of zooming (arrives as Ctrl+wheel).
- **Owner decision:** drop manual layer change; every wheel zooms.
- **Done:** Ctrl branch and the `layer` message path removed; pinch
  (Ctrl, |deltaY| < 50 px) uses 40 px per notch. ADR 0059.
- **Verified:** typecheck clean, unit 1872 green, map e2e 16 green.
  Not tested on a real trackpad.
- **Released:** 0.1.31 (tag v0.1.31), build:pages smoke green.
- **Next:** ask the reporter to retest (pinch and two-finger swipe).
- **Commits:** f0ee7b5, 9c8fef2, c1560ba, 44f1659, plus this one.

### 2026-10-03 — Paper background sets ink and a paper palette, release 0.1.30

- **Owner request:** choosing paper sets ink as font colour and an ANSI
  palette tuned for paper; leaving paper restores the defaults.
- **Done:** `backgroundPatch` + `PAPER_PALETTE` (all ≥ 4.5:1), ADR 0058.
- **Verified:** unit 1872 green, typecheck clean, Appearance e2e green.
- **Released:** 0.1.30 (tag v0.1.30), build:pages smoke green.
- **Commits:** cf64ec1, 4a36598, 572708f, plus this one.

### 2026-10-03 — #showme self-loop fix, release 0.1.29

- **Owner report:** locate life printed "#showme → action loop deeper
  than 8" per row. Cause: the owner's stored khazdul profile still has
  `#action {^%1key: '%2'$} {#showme %0}` (dropped from the bundled
  profile in db28171); the owner removes it by hand.
- **Fix:** an action never fires on its own #showme line (like aliases);
  the depth guard stays for long chains of distinct actions.
- **Verified:** unit 1868 green, typecheck clean, build:pages smoke green.
- **Released:** 0.1.29 (tag v0.1.29).
- **Commits:** a8d4b4d, 5d8dc3e, plus this one.

### 2026-10-02 — About: Lua scripts, release 0.1.28

- **Owner request:** a short LUA SCRIPTS section in About after SETTINGS:
  Lua with its own API, and the editor that completes commands and shows
  syntax and help. A first, bulleted version was too long; cut to one
  paragraph.
- **Verified:** unit 1866 green, typecheck clean.
- **Released:** 0.1.28 (tag v0.1.28).
- **Next:** unchanged (stage 11 in a new session).
- **Commits:** 6aba300, c081e76, 4f1a27b, plus this one.

### 2026-10-02 — Stage 12 done

- **Owner:** satisfied after round 8; close the stage, no release yet.
- **Docs:** stage file marked done with carried-over items; spec §2.10
  key manager bullet follows what shipped (Port keys, TV, map marks).
- **Carried over:** scry/watch/failure line formats unverified in MUME;
  map marks not in runs; KEYS lines not light-theme adjusted.
- **Next:** release 0.1.28 when the owner says so; stage 8 part D owner
  test and the v1 verdict.
- **Commits:** this one.

### 2026-10-02 — Stage 12 round 8 feedback built

- **Owner:** `◻` stayed grey after its TV closed (bug: no redraw on
  close); open TV in light green; no cyan: names gold, buttons grey;
  mercenaries the same.
- **Built:** every TV open/close path redraws Port keys; bundled-script
  colour convention in ADR 0054 (gold names, grey buttons, colour only
  for meaning) used by key manager and mercenaries.
- **Verified:** typecheck, unit 1866, build; full e2e 376/382 under heavy
  load (Firefox output/replay specs), those specs green when rerun.
- **Next:** owner test round 9; release 0.1.28 when asked.
- **Commits:** 41f0c66, b6acb77, f6c4975, plus this one.

### 2026-10-02 — Stage 12 round 7 feedback built

- **Owner:** TVs open scattered; they should tile from the top left
  (1, right of 1, below 1, below 2) and close up without holes; a TV
  closes when its watch ends.
- **Built:** tiled groups of temporary panes (`group`, `grid`; group
  drag/resize kept per device; ADR 0053 addendum); TVs one per key,
  `tvclose` 0, closed only on the real drop.
- **Verified:** typecheck, unit 1864, build; full e2e 377/380 under load,
  each failure passes alone; keymanager and map e2e rerun green.
- **Next:** owner test round 8; release 0.1.28 when asked.
- **Commits:** a3855f1, 7259cd1, 74ea44f, 9478e27, plus this one.

### 2026-10-02 — Stage 12 round 6 feedback built

- **Owner:** a scry TV lives as long as the map blink (15 s) unless the
  key is watched; `◻` blinks cyan/red during a watch; a TV closed itself
  every second during a watch (bug); marks linger 3 min after the blink.
- **Built:** `mapMark{linger}` (steady, no ticker; ADR 0057); TVs know
  whether an event or the player opened them (the bug's fix); `◻` blink
  via `setText`.
- **Verified:** typecheck, unit 1859, build; full e2e 377/378 rerun by the
  main session (Firefox caret test flakes under load, 5/5 alone).
- **Next:** owner test round 7; release 0.1.28 when asked.
- **Commits:** 49ca986, 5173b67, 742ca65, 09f7079, plus this one.

### 2026-10-02 — Stage 12 round 6 built: scry marks on the map

- **Owner:** a scried room blinks magenta on the map for 15 s, with
  arrows when off view and a zoom-out to fit; a touched view stays put;
  map off does nothing; live only (no replay yet).
- **Built:** ADR 0057; worker room query, marks, focus, `drawMark`;
  `mapMark`/`mapUnmark`/`mapFind`; key manager marks each scry.
- **Verified:** typecheck, unit 1855, full e2e 378/378, build, map bench
  gate within budgets.
- **Open:** scry format unverified in MUME; XML room-name tags unused;
  marks not recorded in runs.
- **Next:** owner test rounds 5 and 6; release 0.1.28 when asked.
- **Commits:** ea27279, e1da999, 2655f60, c25111e, 1bd7135, 0f4aa8c,
  38285f7, 6690e41, plus this one.

### 2026-10-02 — Stage 12 round 4 feedback built

- **Owner:** gag the blank line and prompt after watch lines; learn
  watch length per character (last 3); steady hover while panes tick;
  `◻` TV button, no red dot, countdown with a tooltip; TV lost colours.
- **Built:** ADR 0056 (hover follows the pointer, `pane:setText`,
  tooltip-only links), `isPrompt()`; key manager fixes (dimming kept
  colours wrongly, now only default text dims).
- **Verified:** typecheck, unit 1842, e2e 375/376 (layout flake, passes
  rerun), build green.
- **Next:** owner test round 5; scry map marks designed in parallel
  (round 6).
- **Commits:** 78711cc, f1f719e, be460fd, b8139bb, a676148, plus this one.

### 2026-10-02 — Stage 12 round 4 built: TV for watch room and scry

- **Owner:** round 3 approved; `cast q 'teleport'` and long names
  verified in MUME.
- **Built:** `copy2cecho()`, more temporary pane places; TV panes
  (`tv1`–`tv4`, corners) with coloured lines, status in the title,
  learnt watch length, `tvgag`/`tvclose`, `tv`, `kecho` (ADR 0054).
- **Verified:** typecheck, unit 1837, e2e 375/376 (new scroll test flaked
  once under load, 36/36 repeated), build green.
- **Open:** TV line formats from the Mudlet script, unverified in MUME;
  failure lines unverified; TV history is memory only.
- **Next:** owner test round 4; release 0.1.28 when the owner says so.
- **Commits:** 54b3537, 9e6fc4d, 2b81d59, d349d9d, 928e952, plus this one.

### 2026-10-02 — Stage 12 feedback round 2 built

- **Owner:** the rename field showed the old name through it; a click
  outside left the row stuck (and undeletable); `skey` goes (star only);
  safe key messages name only the key.
- **Built:** opaque, readable pane text fields and `onBlur` (ADR 0055);
  key manager cancels a rename on blur or any row action.
- **Verified:** typecheck, unit 1832, e2e 373/374 (a different spec
  flakes in each full run, passes alone), build green.
- **Next:** owner test round 3 (stage file test guide).
- **Commits:** 01b775e, c98df8f, 4238fb3, 6f3e0ca, plus this one.

### 2026-10-02 — Stage 12 feedback round 1 built

- **Owner:** UI messages for library changes; pane "Port keys" without
  the character name; click a name to rename; no `dkey`/`rkey`; settings
  apply at once; panes scroll; temporary panes remember their place.
- **Built:** `sysSettingChanged` (mercenaries uses it too); script pane
  scrolling with `createPane{anchor}`; temporary panes `at` + per-device
  rectangles, forgotten by Reset layout (ADR 0053 addendum, ADR 0054).
- **Verified:** typecheck, unit 1830, e2e 373/374 (underscores flake in
  full runs, passes alone), build green.
- **Next:** owner test round 2 (stage file test guide).
- **Commits:** e0bb9c6, a6e88e2, 0cea8d4, dc6127c, ce8e646, plus this one.

### 2026-10-02 — Stage 12 round 1 built: key manager and pane text fields

- **Owner:** Mudlet Port Key Library is the reference
  (`notes/research/mudlet-portkeys/`); keys per character (12 h);
  Ctrl+S/Alt+S safe teleport; every locate is caught however it is cast;
  the key name is typed in the pick window; TV (scry/watch) a later round.
- **Built:** bundled `keymanager.lua` (Keys pane, pick window, safe key,
  `$name`, casts; ADR 0054); `pane:setInput` text fields (ADR 0055).
- **Verified:** typecheck, unit 1823, e2e 371/372 (one Chromium
  screenshot error in underscores, passes alone), build green.
- **Open:** failure lines, `cast q 'teleport'` and long names unverified
  in MUME; field uses a thin caret, not the block cursor.
- **Next:** owner test round 1 (stage file test guide); release on request.
- **Commits:** 733ac09, e82ca40, bed9c07, 308b34d, 534b79e, 31e3f9e, plus this one.

### 2026-10-02 — Stage 11 done

- **Owner:** round 1 tested and approved.
- **Docs:** spec §2.10 brought up to date (pane methods, temporary
  panes, `getEpoch`, scripts backup, mercenaries); API docs and the
  script manual already covered everything.
- **Next:** release 0.1.28 when the owner says so; stage 12 waits for
  the key manager reference script; stage 8 part D still open.
- **Commits:** this one.

### 2026-10-02 — Stage 11 feedback round 1

- **Owner:** overview tests OK. Mercenaries cost 10 silver or 1 gold
  (setting `cost`, header toggle, learnt from a mercenary's speech);
  orders are `ask <name> lead/ride/flee`; pay by clicking the PAY DUE
  bar. Temporary panes: `createPane{temporary = true}`, `pane:close()`,
  `pane:onClose(fn)`; not in menus, nothing persisted, recorded in runs.
- **Verified:** unit 1800, e2e 368 (both browsers), build green.
- **Open:** real price line and `ask` orders unverified in MUME.
- **Next:** owner test of round 1; release when the owner says so.
- **Commits:** 93a208a, 86f0b67, 0f46b4c, f22b289, plus this one.

### 2026-10-02 — Stage 11 built: script panes and mercenaries

- **P0:** dynamic pane ids (`<script>/<pane>`), `ScriptPane` on the
  frame/grid code, `createPane` and pane methods (+ `show/hide/visible/
  setTitle/onResize`), Options → Panes lists script panes. ADR 0053.
- **P1:** `ESC SPANE` records (full + change records, 0.6 MB/h for a
  busy pane); log player and HTML replay draw them without Lua.
- **P2:** bundled `mercenaries.lua` with a pane, orders and autopay;
  `getEpoch()` added; side docks reserve a script pane's rows.
- **P3:** EXPORT → all scripts backup, restore via IMPORT; contrast fix
  on tinted panes; test guide. Unit 1784, e2e 366, prod e2e 10, bench OK.
- **Open:** mercenary lines and 25 min/10 silver unverified against real
  MUME; bundled script sources in the cold-start chunk (+18 kB).
- **Next:** owner test (stage file test guide); release when the owner
  says so. Stage 12 waits for the key manager reference script.
- **Commits:** 1d42806 … 1d9be46, plus this one.

### 2026-10-02 — Scripts moves under Options

- **Owner feedback round 7:** Scripts leaves the start page and ESC
  menus and becomes Options → Scripts in both (last in the Options hub,
  only with a script library). Help topic and script manual updated.
- **Verified:** unit 1721 green; e2e 358 passed in both browsers.
- **Not released:** the owner holds it; it goes out with the next
  release (0.1.28 or later).
- **Next:** stage 11 (script panes) in a new session.
- **Commits:** 29657b4, feb3c6d, plus this one.

### 2026-10-02 — Session close

- **Owner:** coin looter tested in live play and approved; the note
  about mentioning scripts to the Valar is dropped.
- **Next (new session):** stage 11, script panes and mercenaries. Stage
  12 waits for the owner's Mudlet key manager script. Stage 8 part D
  (fonts) owner test and the v1 verdict are still open.
- **Commits:** this one.

### 2026-10-02 — Completion follows deletes, release 0.1.27

- **Owner feedback round 6:** the completion list lost track after
  Backspace (e.g. `gmcp.comm.channel.li` back to `gmcp.`). Fixed: a list
  stays valid only while the word grows, and a plugin reopens it after
  delete, Ctrl+Backspace, undo, redo, cut and paste when there are
  candidates. Cursor moves and ESC-closed lists don't reopen.
- **Verified:** unit 1721 green; editor e2e 64 passed in both browsers.
- **Released:** 0.1.27 (tag v0.1.27).
- **Next:** unchanged (stage 11 in a new session).
- **Commits:** aebe38f, 36d9dc2, 5fcb57c, plus this one.

### 2026-10-02 — Completion after a dot, release 0.1.26

- **Owner feedback round 5:**
  - no "F1 Manual" line in the pop-ups;
  - the member list opens right after `.` or `:`, for the libraries,
    `gmcp`, `state`, `settings`, `store` and string methods;
  - the list shows 10 rows and scrolls; the info panel is capped.
- **Verified:** unit 1716 green; editor e2e 44 passed in both browsers.
- **Released:** 0.1.26 (tag v0.1.26), deploy OK, live `release.json`
  reports 0.1.26 at 11d5d09, prod smoke 10/10.
- **Next:** unchanged (stage 11 in a new session).
- **Commits:** fbecb9e, d1f274c, 23ed424, 11d5d09, plus this one.

### 2026-10-02 — Script editor as a code editor, release 0.1.25

- **Owner feedback round 4:**
  - SAVE and MANUAL buttons removed (Ctrl+S, F1);
  - Tab indents and accepts completions;
  - live errors held back while typing on their line or on unfinished
    code (released by leaving the line, 1.5 s idle, or save);
  - Enter auto-closes blocks (`end`, `end)`, `until`);
  - case auto-correct of API and Lua names (undo once and it stays).
- **Verified:** unit 1712 green; editor e2e 38/38; full e2e flakes only
  in the replay file:// test (fails on base too) and the Statistics
  scroll test, both of which pass alone.
- **Released:** 0.1.25 (tag v0.1.25), deploy OK, live `release.json`
  reports 0.1.25 at ca48c68, prod smoke 10/10.
- **Next:** unchanged (stage 11 in a new session).
- **Commits:** 36d703e..cfb8653, ca48c68, plus this one.

### 2026-10-02 — Lua help, stage 10 done, release 0.1.24

- **Lua help (owner feedback):**
  - the editor shows pop-ups for every sandbox Lua function and keyword
    (`lua-ref.ts`, checked against the live sandbox);
  - signature help with the current parameter marked;
  - snippets for keywords;
  - the manual gains "Lua basics", "Lua patterns" and a generated Lua
    library index, but not the whole Lua manual (owner agreed).
- **Stage 10:** done. Coin looter feedback from live play becomes fixes.
- **Released:** 0.1.24 (tag v0.1.24). Local `build:pages` green, Pages
  deploy OK, live `release.json` reports 0.1.24 at 994191b, prod smoke
  10/10.
- **Next (new session):** stage 11, script panes and mercenaries
  (`docs/stages/11-script-panes.md`, starting points listed). Stage 12
  waits for the owner's Mudlet key manager script. Stage 8 part D owner
  test is still open.
- **Commits:** 6cc16b5, f9d0e07, bd8b5c9, 8fd80c2, c2edd38, 994191b,
  242447a, plus this one.

### 2026-10-02 — Script GMCP fixes, pixel scrolling in panes

- **Script API:**
  - parent GMCP events (`gmcp.Char` catches `Char.Vitals`);
  - only `Char.Vitals` and `Char.StatusVars` merge, every other
    message replaces;
  - a GMCP cache from app start seeds `gmcp`;
  - `cecho` accepts `<b>`, `<i>`, `<u>` and `#rrggbb`; `highlight`
    accepts cecho tags.
- **Owner decision:** the Comm, UI and Timers panes scroll by pixels;
  the log player's wheel cursor is unchanged (ADR 0052).
- **Verified:** unit 1671 green; full e2e 312 passed; text bench
  unchanged.
- **Next:** owner retest of stage 10, then stage 11.
- **Commits:** 792c721, b946bba, 8a1df9a, 8f8b7a4, dda9d3c, fb702a1,
  plus this one.

### 2026-10-02 — Stage 10 owner feedback round 1

- **Done:**
  - the `#script help` note is gone from the Scripts page;
  - new `#help script` topic;
  - Ctrl+F opens a TUI find/replace panel in both editors;
  - live syntax and header errors with line marks, and runtime errors
    marked on their line (code still applies on save only);
  - CLOSE is replaced by MANUAL: a script manual with 14 sections and
    an A–Z API reference from `lua-api.ts`, opened with F1 at the name
    under the cursor;
  - native pixel scrolling on chrome surfaces (`kit/scroll.tsx`).
- **Verified:** typecheck; unit 1664 green; affected e2e in Chromium and
  Firefox. Editor chunk is 156 KB gz (+29).
- **Open:** owner decision on pixel scrolling in the Comm, UI and
  Timers panes and in the log player's wheel cursor (Inv §2.7.5, §7.5).
  GMCP API fixes are running: parent events, merge vs replace, seeding,
  colour forms.
- **Commits:** dcf331d..0fb7508, plus this one.

### 2026-10-02 — Stage 10 built: Scripts page, editor, coin looter

- **Built:** P2 Scripts page (under Profile, start page and ESC menu)
  with list, help view, import/export, rename/delete, and a full-screen
  Lua editor with completion and hover. P3 bundled coin looter. API 1
  gained `setSetting` and `scriptName`, so `cl on/off` persists.
- **Verified:** typecheck; unit 1641 green; e2e scripts, scripts-page
  and chrome 34/34 (Chromium; P2 also ran Firefox); build. Editor chunk
  is 127 KB gz (+28); cold start unchanged.
- **Open:** the help view hides below about 70 columns; a disabled
  script gets no syntax check; the in-call hang marker is untested in
  Firefox.
- **Next:** owner test (stage 10 test guide), then stage 11.
- **Commits:** 89806f3..1755f55 (P2), 2a71500, 307614c (P3), d3c10f2,
  c8dec43, plus this one.

### 2026-10-02 — Stage 10 P1: script API

- **Built:** header parser, DB v8 (`scripts`, `scriptData`), the library
  service, a lazy script host with per-script owner registries, the
  `scripts` rule store, API v1 without panes, `#script` and `#lua`, and
  a hang guard (marker plus a pattern guard). ADR 0051 package notes.
- **Verified:** typecheck; unit 1611 green; e2e `scripts.spec.ts` in
  Chromium and Firefox. Bench: 15.4 µs per line with a Lua script, 14.5
  without (budget 200).
- **Open:** in Firefox the in-call hang marker is untested with a real
  hang.
- **Next:** P2 Scripts page and editor, and P3 coin looter (both running).
- **Commits:** 8aff713..fefaabf, plus this one.

### 2026-10-01 — Stage 10 P0: Lua runtime

- **Owner decisions:** scripts move ahead of v1; split into stages 10
  (engine, API, page, coin looter), 11 (script panes, mercenaries) and
  12 (key manager).
- **Built:** `src/lua/` with wasmoon 1.16.0, loaded lazily with
  self-hosted wasm. It has a sandbox with read-only libraries and no
  `load`, an instruction budget with poison, and a memory cap. The raw C
  API bridge costs 1.35 µs per line call. 39 unit tests; the bench is in
  `npm run bench`.
- **Open:** a single pathological Lua pattern search is not interrupted
  by the budget. P1 adds a safe-mode hang guard.
- **Next:** P1 script API (running), then P2 page and editor, then P3
  coin looter.
- **Commits:** 777d177..860b682, 4bebbbd, d96db38, 7ffd2c5, plus this one.

### 2026-10-01 — Scripts brainstorm and spec (stage 10)

- **Owner decisions:** user scripts are in scope as intent Goal 10
  (approved). They are written in Lua and kept in a separate library under
  *Profile*: a list with toggles, a help view, and a full-screen editor.
  Panes have gauges and clickable cells. Bundled scripts: coin looter,
  mercenaries and key manager. Full list in `notes/research/scripting.md`.
- **Spike:** wasmoon 1.16.0 fits. It is about 125 KB brotli, lazy, with
  1–1.5 µs per raw line call; the sandbox, instruction budget and memory
  cap work. ADR 0051.
- **Docs:** spec §2.10, stage file `10-scripts.md`.
- **Next:** stage 8 continues. Stage 10 starts after v1. The key manager
  waits for the owner's Mudlet reference script.
- **Commits:** ff7566e, 966b41d, plus this one.

### 2026-10-01 — Release 0.1.23

- **Released:** 0.1.23 (tag v0.1.23) with the player close-cross fix.
  Local `build:pages` green, Pages deploy OK, live `release.json`
  reports 0.1.23 at c0eefb6, prod smoke 10/10.
- **Open:** owner has not yet tested the fix in the browser.
- **Commits:** c0eefb6, plus this one.

### 2026-10-01 — Player: close cross sticks

- **Fix (owner report):** a pane hidden with its close cross in RUN LOG
  or the HTML replay came back after a seek; the player host now records
  it as a pane override, same as the gear's pane toggle.
- **Verified:** typecheck, unit 1497 green (new test fails without the
  fix), e2e viewer/replay/player 26/26.
- **Next:** unchanged (owner test of part D, then release).
- **Commits:** d1e5ff6, plus this one.

### 2026-10-01 — More fonts (stage 8 part D)

- **Fonts:** 13 more bundled families (Agave, Anonymous Pro, Cascadia
  Mono, Fantasque, Fira Code, Go Mono, Hack, Hermit, IBM 3270, IBM Plex
  Mono, Inconsolata, mononoki, Noto Sans Mono) plus Lucida Console, shown
  only when installed, never shipped or embedded in exports (ADR 0049).
- **Owner decisions:** Noto Sans Mono replaces the deprecated Noto Mono;
  own "WebCockpit Fill" faces draw the box/block glyphs Anonymous Pro,
  Hermit, Go Mono and Lucida lack. Ligatures off everywhere.
- **Credits:** licence texts in `public/fonts/`, THIRD_PARTY_NOTICES,
  About, and the export notice lists the fonts it embeds.
- **Verified:** typecheck, unit 1481 green, build; e2e 269/270 (replay
  file:// timing flake, green on rerun); seam sweep 6–32 px in Chromium
  and Firefox on Linux.
- **Open:** missing symbols (✦★⚠…) still come from DejaVu at its width;
  small-size underscore clipping in a few fonts;
  Windows/macOS untested.
- **Next:** owner test (part D test guide, D9), then release.
- **JetBrains Mono seams (owner OK'd):** `halfUpPx` + `cellMargin` 0.1
  instead of `wholePx` (which made 13 sizes taller); widths unchanged,
  rows 1 px lower at 16–17 and 25, 1 px taller at 8–9; no seams 6–32 in
  either browser.
- **Row clipping:** kit and pane rows clipped each glyph to its cell, so
  █/│ could stop a device px short (owner: JetBrains 18, Firefox 2x).
  Rows now clip sideways only; Firefox 1x/2x clean for all 16 fonts.
- **Device-pixel cells (owner OK'd, ADR 0050):** cells fit to device px
  at DPR != 1; DPR 1 cells identical (fixture test); re-measure on DPR
  change. Firefox clean at 100/125/150/200 %; Chromium clean at 100/200 %
  (except Lucida │ at 200 %), partial at 125/150 %; Firefox 175 % kit rows
  seam. Windows/macOS untested.
- **Commits:** 1851ae1, 1c7debd, 8fd1b98, 13d5ae5, c2e19de, 5669a3b,
  9344592, f0656a5, 7373890, plus this one.

### 2026-10-01 — Wheel speed, About, spotlight hint

- **Output:** the game text scrolls at half the browser's wheel and
  trackpad speed (`WHEEL_SCALE` in `src/ui/output-pane.ts`); the log
  player keeps the wheel for its cursor. Ctrl+wheel still zooms.
- **About:** the profile paragraph ends at "TinTin++ syntax." and points
  to HELP and #help; TinTin++ moved to CREDITS.
- **Spotlights:** header hints add `1–6 Speed`.
- **Menus:** chrome and editor frames moved 1–3 rows per wheel event, so
  a trackpad swipe ran away. They now sum the deltas
  (`src/chrome/kit/wheel.ts`): about 3 rows per mouse notch, one per
  40 px of swipe; tables one row per notch.
- **Owner:** tried the trackpad in the dev server; the speed feels right.
- **Next:** release (0.1.23) when the owner says so.
- **Commits:** 4bc0ddf, a18d97e, plus this one.

### 2026-10-01 — Release 0.1.22

- **Profile:** khazdul trimmed on owner request: sm/$mees, F8/F9, bb, rr,
  obk, oht and the `key:` action removed; s1, s2 ... is now a pattern
  alias like b1 (`cast $ss 'sleep' %1.$target`); char comment explains
  it names who followers protect and rescue.
- **Released:** 0.1.22 (tag v0.1.22). Local `build:pages` green, Pages
  deploy OK, live `release.json` reports 0.1.22 at a24e0ec, prod smoke
  10/10.
- **Open:** stored copies of khazdul are not reseeded; existing users
  keep the old profile.
- **Commits:** db28171, a24e0ec, plus this one.

### 2026-10-01 — Release 0.1.21

- **Released:** 0.1.21 (tag v0.1.21): top dock zone half a row, close
  cross on pane hover. Local `build:pages` green, Pages deploy OK, live
  `release.json` reports 0.1.21 at f49d6cd. Prod smoke against
  mumecockpit.com: first run 9/10 (Firefox site-root, right after the
  deploy), rerun 10/10.
- **Owner:** tested both changes and asked to publish.
- **Next:** the later parts of stage 8 (PvP fixes, polish).
- **Commits:** f49d6cd, plus this one.

### 2026-10-01 — Top dock zone

- **Fix:** the top screen-edge dock zone is now the upper half of row 0
  (was 2 rows), so a dragged floating pane can sit at row 0. Owner
  tested: OK.
- **Feature:** hovering a pane shows " × " in its title row; clicking it
  switches the pane off. ADR 0014 amended for both; unit and e2e tests.
- **Open issue:** e2e "a drag shows its cursor on a shield…" failed once
  in a single-file run, passed in the full run (270/270): flaky.
- **Next:** owner test of the cross, then release; later parts of stage 8.
- **Commits:** 7b02809, 5551a51, plus the close-cross commits.

### 2026-10-01 — Release 0.1.20

- **Released:** 0.1.20 (tag v0.1.20): stage 8 part C performance fixes
  and edge-to-edge EDITOR/HELP. Local `build:pages` green (Chromium and
  Firefox smoke), Pages deploy OK, live `release.json` reports 0.1.20 at
  c3a8d3f, prod smoke against mumecockpit.com 10/10.
- **Owner:** asked to publish directly; the full part C test guide was
  not run first.
- **Next:** the later parts of stage 8 (PvP fixes, polish).
- **Commits:** c3a8d3f, plus this one.

### 2026-10-01 — Editor edge to edge

- **Done:** EDITOR and HELP in the profile editor span the frame from
  cell 0 to the last cell at every width; the left margin is gone
  (ADR 0037, "Edge to edge"). LITE and the title row stay centred.
- **Tests:** unit all green, e2e 268/268.
- **Next:** unchanged: C17 release 0.1.20 when the owner asks.
- **Commits:** this one.

### 2026-10-01 — Stage 8 part C: performance fixes

- **Done:** C0–C16, built by parallel subagents in worktrees, merged.
  Caret timer blink, send first, scroll-mode and drag restyles gone,
  background rows, `content-visibility` chunks with the pane's own
  anchor (ADR 0045), 500-row catch-up, scrollback setting (ADR 0046),
  `#perf` (ADR 0047), ingest and recorder fixes (ADR 0048), pane row
  diff, small fixes. Benchmark at the owner's geometry (C15).
- **Measured** (quiet machine, base 26cf8e8): caret latency Firefox
  10–12 → 2.7–2.9 ms; scroll mode at 20k rows 118 → 17 ms (Chromium);
  colour page −74/−83 %; width change 45/57 → 6 ms; drag 89 → 0.3 ms;
  recorder task 12 → 4 ms. A Firefox flush regression from C8 was found
  and fixed. `notes/research/perf-review/part-c-results.md`.
- **Tests:** unit 1412 + 1 skipped, e2e 268/268, bench 19/19.
- **Owner:** played briefly on the local build: works well. Do not
  publish yet.
- **Next:** C17: release 0.1.20 when the owner asks; the full part C
  test guide; then the later parts of stage 8 (PvP fixes, polish).
- **Open issues:** C-P8 (Firefox ingest slices) not built: stress-only
  gain; Firefox may log a harmless ResizeObserver loop message while
  scrolled back (ADR 0045).
- **Commits:** c448d41…3832812, plus this one.

### 2026-09-30 — Stage 8 part B: performance review

- **Done:** five parallel subagent reviews, measured in headless Firefox
  and Chromium at pixel ratio 2, the owner's geometry (this machine has
  only Firefox): rendering, ingest, input latency, long sessions (12.9 h
  soak), panes and frames. The key comparisons were re-run on a quiet
  machine. Report with ranked proposals: `notes/research/performance-review.md`.
  Reports, patches and harnesses: `notes/research/perf-review/`. ADR 0044
  holds the outcome and the performance rules.
- **Found:** normal play is fast and nothing grows over the soak. The
  repro is one span per colour cell. The caret's CSS blink adds ~8 ms
  to every received line while the caret shows. Full-scrollback stalls
  of 85–171 ms come from scroll mode, width change and drag. Recorder
  chunk tasks reach 30–95 ms in bursts.
- **Owner decisions:** build all four groups (small fixes, medium fixes,
  `#perf`, the benchmark); caret blink by a timer; catch-up capped at 500
  rows per frame; scrollback depth becomes a setting (default 20 000).
- **Next:** stage 8 part C: C0–C17 in the stage file, in order.
- **Open issues:** `timers-replay.test.ts` still fails (C0). The bench's
  published frame → paint medians include the caret-blink wait. Its
  "map off" columns have the map on.
- **Commits:** 2cf02cb, plus this one.

### 2026-09-30 — Release 0.1.19

- **Released:** 0.1.19 (tag v0.1.19): clock-strip blank, light UI
  colours on paper (ADR 0041), full-width EDITOR/HELP, underscore glyph
  face (ADR 0043), `_send` removed (ADR 0040). Pages deploy OK; live
  `release.json` reports 0.1.19 at cca2bb8; the underscore face is
  served; prod smoke 10/10. A second Pages run for the same tag started
  and was refused by the version guard (already live), harmless.
- **Owner:** accepts the changes without further testing now and will
  watch for problems in use.
- **Next:** plan the rest of stage 8 (performance brief first).
- **Commits:** cca2bb8, plus this one.

### 2026-09-30 — Underscore glyph face

- **Done:** owner rejected ADR 0042's 1 px lift (it cut accent marks).
  Lift removed (also the editor's own rules from ADR 0037); a one-glyph
  face "WebCockpit Underscore" (U+5F raised 278/2048 units, built by
  `scripts/build-underscore-font.py`) sits ahead of DejaVu, also in the
  HTML replay (ADR 0043). Accents pixel-identical to before the lift;
  `_` whole at 256/256 settings; cell sizes unchanged. Firefox e2e now
  really sets the pixel ratio (`tests/e2e/dpr.ts`). Unit 1326/1327
  (known `timers-replay`), e2e 245–246/246 (flaky reruns pass).
- **Next:** owner tests; release 0.1.19; plan the rest of stage 8.
- **Open issues:** Windows/macOS rendering unmeasured (thin margin at
  Firefox DejaVu 10); pane frames and titles faint on paper; other
  Firefox specs using `deviceScaleFactor` still run at ratio 1; bench
  Chromium software-render scrollback/burst fails on HEAD too
  (environment).
- **Commits:** 2966d48, plus this one.

### 2026-09-30 — Clock blank, light chrome, full-width editor, underscores

- **Done:** owner request, four items. Clock strip is 8 cells with the
  time right-aligned and one blank before the icon. UI roles are
  light-aware on a light terminal background (ADR 0041). EDITOR and HELP
  fill the frame to its last cell at ≥ 79 cols (ADR 0037, "Full width").
  Underscore clipping fixed in the kit, input line, panes and player
  (ADR 0042). Unit 1323/1324 (known `timers-replay`), e2e 232/232,
  browser bench within its usual range. Not released (live is 0.1.18).
- **Next:** owner tests (guide in `docs/stages/08-hardening.md`, Owner
  feedback); release 0.1.19; plan the rest of stage 8.
- **Open issues:** pane frames and titles faint on paper; `_` on an
  output row above a background-coloured row still lost; the 1 px lift
  cuts capital accents at more sizes; editor.css line-height rules now
  duplicate the kit; the full e2e run sometimes times out launching a
  browser under load (passes on rerun); `timers-replay.test.ts`.
- **Commits:** ee45018, 820820b, 6b78ba1, eb873a6, plus this one.

### 2026-09-30 — `_send` removed, session wrap-up

- **Done:** owner decision: `_send` is gone from the engine; stored
  profiles are cleaned at `init()` and imported files on import
  (`stripSend`, ADR 0040, amends 0036). Unit 1312/1313 (known
  `timers-replay`), e2e 218/218, script bench passes. Not released:
  live is 0.1.18, which still honours `_send`.
- **Owner decisions:** `khazdul` is good as it is (candidate list
  closed). Paper-theme readability of `[SYSTEM]` and `#help` rows goes
  to a later session.
- **Next:** release 0.1.19 when the owner asks; paper-theme readability;
  plan the rest of stage 8 (performance brief first).
- **Open issues:** "alias missing in EDITOR" never reproduced (EDITOR
  has no search); underscore clipping may remain in chrome text outside
  the editor; `timers-replay.test.ts` fails on the new Cockpit log.
- **Commits:** this one.

### 2026-09-30 — Release 0.1.18

- **Released:** 0.1.18 (tag v0.1.18): reference `khazdul` profile,
  `_send` deprecated, editor HELP with navigation menu, `#help` from the
  manual, typed settings saved at once, `#message` with confirmation
  rows (ADRs 0036–0039). Pages deploy OK; live `release.json` reports
  0.1.18 at 0248453. Prod smoke against the live site not run.
- **Next:** owner tests live; khazdul candidate list; plan the rest of
  stage 8.
- **Commits:** 0248453, plus this one.

### 2026-09-30 — Reference profile and editor HELP

- **Done:** owner request. `khazdul.tin` rewritten as a reference
  profile (no `_send`, topic sections, `F1`–`F9`, helper aliases);
  `_send` deprecated but still honoured; plain commands are trimmed
  (ADR 0036). Profile editor gets a HELP view with a per-command manual
  kept as data and checked against the engine; underscores clipped in
  LITE fixed (ADR 0037). Unit 1226/1227 (known `timers-replay`), e2e
  204/204.
- **Owner feedback 1:** intro wording changed; HELP gets a navigation
  menu on the left (click or ↑/↓ jumps to a section; hidden below 77
  cols). Unit 1230/1231, e2e 210/210.
- **Owner feedback 2:** the five menu-covered client commands left the
  manual; `#help` lists commands and topics, `#help <command|topic>`
  prints the manual section in the HELP colours (ADR 0037). Definitions
  and `#un…` typed on the input line are written to the profile at once;
  script-made rules stay session-only (ADR 0038, amends 0015). Unit
  1283/1284, e2e 214/214.
- **Owner feedback 3:** system lines no longer name `#connect`,
  `#reconnect` or `#replay`.
- **Owner feedback 4:** `#message` (all on by default, per class
  on/off, saved in the profile) and confirmation rows for typed
  definitions, shown as the profile line with `#` and braces, lower
  case, lexer colours (ADR 0039). Unit 1309/1310, e2e 218/218.
- **Next:** owner tests (guide in `docs/stages/08-hardening.md`, Owner
  feedback); release; then plan the rest of stage 8.
- **Open issues:** "alias missing in EDITOR" not reproduced; underscore
  clipping may remain in chrome text outside the editor; EDITOR has no
  search; owner to decide on the khazdul candidate list.
- **Commits:** see `git log` for this date (feat/fix/docs), plus this one.

### 2026-09-30 — Release 0.1.17

- **Released:** 0.1.17 (tag v0.1.17): About cleanup (no COMMANDS/KEYS,
  TinTin++ note in GETTING STARTED). Pages deploy OK; live `release.json`
  reports 0.1.17 at 157923a. Prod smoke against the live site not run.
- **Next:** plan the rest of stage 8.
- **Commits:** 157923a, plus this one.

### 2026-09-30 — About without commands

- **Done:** removed the COMMANDS and KEYS sections from About at the
  owner's request (menus cover the commands; ESC is the one key to know).
  GETTING STARTED now says ESC opens the menu and explains in brief that
  a profile is TinTin++ syntax, with a link to the TinTin++ manual. The
  commands themselves and `#help` are unchanged.
- **Open issue:** `timers-replay.test.ts` fails on the new Cockpit log
  `Rasta/2026-09-30T00-11-08.log` (355 timer lines, test wants > 1000);
  not caused by this change. Check in stage 8.
- **Commits:** d919acb, 13890c6, plus this one.

### 2026-09-30 — Performance brief recorded

- **Done:** owner brief for a stage 8 performance part recorded in
  `docs/stages/08-hardening.md` (Owner feedback): `help 24-bit colours`
  stalls more than in Cockpit; deep subagent review of the output path,
  proposals first. Nothing investigated yet.
- **Next:** plan the rest of stage 8, starting with that review.
- **Commits:** this one.

### 2026-09-30 — Release 0.1.16

- **Released:** 0.1.16 (tag v0.1.16): Input color setting (ADR 0035).
  Pages deploy OK; live `release.json` reports 0.1.16 at 55158de. Prod
  smoke against the live site not run from the session.
- **Next:** owner tests live; then plan the rest of stage 8.
- **Commits:** 55158de, plus this one.

### 2026-09-30 — Input color setting

- **Done:** owner request: Options → Appearance → `Input color` (None,
  Steel default, Bright, Sand, Sage, Cyan, Amber) colours the command
  echo and the input line incl. `>`. Logs replay with the recorded
  choice (VIEW appearance); logs without it play Steel (ADR 0035,
  amends 0034). Unit 1150/1150, e2e 192/192.
- **Next:** owner tests locally or we release 0.1.16; then plan the rest
  of stage 8.
- **Commits:** b0b8f0a, 98d8e68, 34a17ed, d672531, plus this one.

### 2026-09-29 — Release 0.1.15

- **Released:** 0.1.15 (tag v0.1.15): steel command echo (ADR 0034).
  Pages deploy OK; live `release.json` reports 0.1.15 at d2c53c8. Prod
  smoke against the live site not run from the session.
- **Next:** owner tests live; then plan the rest of stage 8.
- **Commits:** d2c53c8, plus this one.

### 2026-09-29 — Steel command echo

- **Done:** owner request: own commands stand out a little. Five colours
  previewed in an artifact; owner picked "Stål" (steel). `.wc-echo` now
  uses the root token `--term-echo`: term fg 55 % mixed with a cool blue
  (darker blue on a light bg). Applies live, in the log player / run log,
  Spotlights and new HTML replays (ADR 0034). Unit 1144/1144, e2e 190/190.
- **Next:** owner tests live play and a replay; release with the next
  version; then plan the rest of stage 8.
- **Commits:** 15b9821, 12ee14f, fcdbb70, plus this one.

### 2026-09-29 — Release 0.1.14

- **Released:** 0.1.14 (tag v0.1.14): timers across export cuts, player
  `Font-size` label. e2e 188/188 locally; Pages deploy OK (build:pages
  smoke passed in CI). Prod smoke 10/10 (run by the owner).
- **Next:** owner tests live; then plan the rest of stage 8.
- **Commits:** 7919704, plus this one.

### 2026-09-29 — Timers across export cuts

- **Done:** owner report: an HTML replay with a cut part lost the timers
  running across the cut. The export now replays each run to its cut
  ends and embeds the timers state as a `WebCockpit.Timers` GMCP record
  the replay hub takes (ADR 0033). 1141 unit tests; replay/export e2e
  18/18.
- **Also:** the player's settings box says `Font-size` instead of `Font`
  (owner request).
- **Next:** owner tests an export with a cut; release with the next batch.
- **Open issues:** timers active at a run's start (from the live archive)
  are still not in replays (not captured).
- **Commits:** see `git log` (fix: timers across export cuts).

### 2026-09-29 — Tips without letters, release 0.1.13

- **Done:** owner reviewed the tips: lines drop the `L  ` prefix
  (ADR 0032 amendment). Released with the start-page update notice and
  the no-xp kill tips. 1137 unit tests; e2e 188/188.
- **Released:** 0.1.13 (tag v0.1.13), Pages deploy OK, prod smoke 10/10.
- **Next:** owner tests live; then plan the rest of stage 8.
- **Open issues:** `replay.spec.ts` "plays from file://" is flaky at the
  comment check (passed in the full run).
- **Commits:** 9da8eb4…45a3760, plus this one.

### 2026-09-29 — No xp in kill tips

- **Done:** owner feedback: kill marker tips read `Killed *Name the Race*`
  without the xp (ADR 0032 amendment). Review page of every tip kind with
  screenshots shared with the owner. 1137 unit tests; player/spotlights
  e2e pass.
- **Next:** owner reviews the tips; then release (with the start-page
  update notice).
- **Open issues:** `replay.spec.ts` "plays from file://" fails 2 of 3 runs
  at the `## Watch the tank here.` comment check, also without this
  change (pre-existing, to investigate). Old HTML replays keep the xp.
- **Commits:** see `git log` (fix: no xp in kill marker tips).

### 2026-09-29 — Update notice on every start frame

- **Done:** owner feedback: no update notice until Enter MUME (the start
  footer token was dim and on the main frame only). The notices now sit
  on the start surface's top row, right-aligned, over every start frame:
  `Update x.y.z available: reload` (C_YELLOW, click reloads) and
  `Storage: not saved` (ADR 0025 amendment). 1137 unit tests; chrome e2e
  13/13; checked in a production build with a faked newer release.json.
- **Next:** release with the next version bump; owner checks live.
- **Open issues:** none new.
- **Commits:** see `git log` (fix: update notice on every start frame).

### 2026-09-29 — Marker tips, bare Spotlights

- **Done:** owner feedback (ADR 0032). Spotlights reel shows no panes
  and no gear. Hovering a K/D/A/L marker shows what happened (`Killed
  *Name the Race* (60k xp)`, `Died (level 42)` …) left of the marker, in
  RUN LOG, Spotlights (with the character) and the HTML replay (tip in
  the payload; older files show the letter's name). 1137 unit tests;
  player/replay/spotlights/viewer e2e 28/28.
- **Released:** 0.1.12 (tag v0.1.12), Pages deploy OK, prod smoke 10/10.
- **Next:** owner tests live; then plan the rest of stage 8.
- **Open issues:** no tip on touch devices.
- **Commits:** see `git log` (feat: marker tips, bare reel).

### 2026-09-29 — Replay polish

- **Done:** owner feedback on the HTML replay (ADR 0031). Comment holds
  halved (`clamp(1 + len/30, 2.5, 10)` s, new exports only); a leading
  comment gets a blank row above it so the header row does not cover
  it; the chrome auto-hides in play with the settings section open too.
  1137 unit tests; e2e 187/188 (Firefox inline-map-worker test flaked
  under full load, passes 3/3 alone).
- **Released:** 0.1.11 (tag v0.1.11), Pages deploy OK, prod smoke 10/10.
- **Next:** owner checks a fresh export live.
- **Open issues:** none new.
- **Commits:** see `git log` (fix: replay polish, docs: ADR 0031).

### 2026-09-29 — Link readout matches ICMP ping

- **Done:** owner saw `Link:` ~115–160 ms vs Cockpit ~38 ms. Cause: the
  readout was the GMCP `Core.Ping` RTT, which waits on MUME's ~250 ms
  pulse; WebSocket vs telnet floors measured equal (55 vs 58 ms). `Link:`
  now shows an HTTPS HEAD round trip to mume.org over a warmed keep-alive
  connection (median of 3), Core.Ping as fallback and for `?` (ADR 0030).
  Chromium 35–44 ms, Firefox 40–49 ms vs ICMP ~38 ms. Probe is off where
  the page is cross-origin isolated (dev server), so dev shows Core.Ping.
- **Released:** 0.1.10 (tag v0.1.10), Pages deploy OK, prod smoke 10/10.
- **Next:** owner checks `Link:` live; then plan the rest of stage 8.
- **Open issues:** load on mume.org (~12 HEAD/min per player).
- **Commits:** a67f358, d33f9b2, d8c451c, plus this one.

### 2026-09-29 — Custom domain, Tailscale retired

- **Done:** owner bought `mumecockpit.com` (Cloudflare Registrar), set
  the DNS (A/AAAA to GitHub, www CNAME, proxy off) and verified the
  domain on GitHub. Repo Pages cname set, HTTPS enforced. App at the
  root; `npm run publish` and the Caddy smoke profile removed; ADR 0029
  (supersedes 0022, amends 0025 and 0028).
- **Published:** 0.1.9 (dddc671) by tag; live smoke test 10/10; http,
  www and khazdul.github.io/webcockpit/ redirect to the domain.
- **Next:** plan the rest of stage 8.
- **Open issues:** the owner switches off the Tailscale site (`tailweb`).
- **Commits:** dc5a113, eb9f8ca, dddc671, plus this one.

### 2026-09-29 — GitHub Pages deployment

- **Done:** owner decision: host on GitHub Pages at
  `khazdul.github.io/webcockpit/` (no custom domain), in parallel with
  Tailscale, publish on version tags. ADR 0028: `WEBCOCKPIT_BASE`,
  subpath audit, static-server `--base`/`--profile pages`, `build:pages`,
  `.github/workflows/pages.yml`. CI smoke test Chromium only (no GPU on
  runners). Environment rule for `v*` tags added by the owner.
- **Published:** 0.1.8 (5fa661f) to Pages and to Tailscale; live smoke
  test on Pages 10/10 (Chromium, Firefox). Tag `v0.1.7` points at an
  undeployed commit (harmless).
- **Next:** owner test on the Pages URL; plan the rest of stage 8;
  retire Tailscale later (warn users to export first: new origin).
- **Commits:** c8bec58…5fa661f, plus this one.

### 2026-09-29 — Bundled map data: decision

- **Done:** one of the MMapper authors replied: the MMapper authors hold no
  rights in the map; MUME's zone builders own the texts, no licence exists
  (`MUME/arda` declares none either). Owner decision: keep the owner's
  `arda.mm2` bundled, do not contact MUME separately (WebCockpit does what
  MMapper does). `public/map/README` and `THIRD_PARTY_NOTICES.md` now say
  the GPL does not cover the file; ADR 0020 amended.
- **Next:** plan the rest of stage 8.
- **Open issues:** none. README screenshots showing other players' names
  are fine (owner, 2026-09-29).
- **Commits:** 337455a.

### 2026-09-29 — PR #1: licence text on the site

- **Done:** reviewed and merged PR #1 (KasparMetsa): the build ships
  `LICENSE` as `LICENSE.txt` at the site root, About links it (GPL-2 §1),
  ADR 0027 amended, site-root smoke test checks it. Typecheck, 1114 unit
  tests and the prod smoke test (10/10) pass.
- **Published:** bedea9d (0.1.6); smoke test passes, `LICENSE.txt` live.
  Pushed to GitHub.
- **Next:** plan the rest of stage 8.
- **Commits:** 7ec10ec, 839abe0, bedea9d.

### 2026-09-29 — Source link, licence review

- **Done:** licence and etiquette review. About and the replay file notice
  now link the source (GPL-2 §3, ADR 0027). Published 1847920 (0.1.5).
- **Next:** plan the rest of stage 8.
- **Open issues (owner):** bundled `arda.mm2` is the owner's own map, not
  MUME's official `MUME/arda` (MMapper's author asked 2026-09-29, awaiting reply);
  README screenshots show other players' names; MUME not yet informed.
- **Commits:** see git log for 2026-09-29.

### 2026-09-29 — Licence: GPL-2.0-or-later, MMapper notices

- **Done:** MMapper's author reminded us of the GPL terms. Relicensed to
  GPL-2.0-or-later (owner decision, ADR 0027): LICENSE, package.json,
  README, About, replay notice. 15 MMapper-derived files under `src/map/`
  got SPDX, MMapper copyright and dated modification headers;
  THIRD_PARTY_NOTICES lists each with its MMapper sources and changes.
- **Published:** 6d2bfb4 (0.1.4); smoke test passes. Pushed to GitHub.
  The owner replies to MMapper's author.
- **Next:** plan the rest of stage 8.
- **Open issues:** none.
- **Commits:** see git log for 2026-09-29.

### 2026-09-28 — Public repository

- **Done:** repository published at https://github.com/Khazdul/webcockpit
  (public, full history, GPL-3.0 detected). Added README with six
  screenshots (`docs/img/`, browser bar cropped), LICENSE, map assets in
  THIRD_PARTY_NOTICES. The deployment host name is removed from current
  files (still in old commits, by owner choice). `arda.mm2` stays public
  (owner decision, noted in `public/map/README`). Remote is HTTPS.
- **Next:** plan the rest of stage 8. Optional: topics, a v0.1.3 release.
- **Open issues:** none.
- **Commits:** a41e1c6, plus this one.

### 2026-09-28 — Stage 8: dead-key macros

- **Done:** owner report (Firefox, Swedish): a macro on `´` left the accent
  in the input, and `¨` after it did not fire (open composition). Dead
  keys now reach macros during a composition, fire once per press, and
  the composition is cancelled (blur/refocus, value and caret restored).
  1114 unit, 188 e2e pass. Version 0.1.3.
- **Published:** 631bcf2 (0.1.3); smoke test passes against the live URL.
- **Owner test:** approved live in Firefox (0.1.3).
- **Next:** plan the rest of stage 8.
- **Open issues:** Chrome with a real Swedish layout not tested (Firefox
  verified by the owner).
- **Commits:** 97eed28…0452ab5, plus the version and this one.

### 2026-09-28 — Stage 8: printable key macros

- **Done:** ADR 0026. Macros can bind bare and Shift+ printable keys
  (letters, digits, punctuation, Space); the editor warns "overrides the
  input line (types text)" instead of refusing. Key labels follow the
  keyboard layout (Keyboard Map API, else learned from unshifted
  keydowns), so a Swedish keyboard shows `§`, `+`. Names stay code-based.
  1107 unit, 186 e2e pass.
- **Published:** 1399d1e (0.1.2); smoke test passes against the live URL.
- **Next:** owner tests on a Swedish keyboard (guide in the stage file).
- **Open issues:** dead key `´` untested in real browsers; Firefox shows
  US labels until a key is pressed once unshifted.
- **Commits:** 47129e4…0efc4d5, plus this one.

### 2026-09-28 — Stage 8: versioning and update notices

- **Done:** ADR 0025. Version 0.1.0 (public release) with the commit in
  About; publish refuses a version already live. Production tabs check
  `release.json` on focus/visibility and every 10 min; a newer release
  shows `Update: x.y.z` in the input row and one `[SYSTEM]` output line.
  Never reloads by itself. Lost lazy chunks and a DB upgraded by a newer
  tab ("Storage: not saved") are reported instead of failing silently.
  1097 unit, 182 e2e, 10 prod e2e pass.
- **Published:** 87eb347 (0.1.0), then 75db548 (0.1.1, test publish of the
  update notice); smoke test passes against the live URL.
- **Owner test:** approved live (0.1.1 notice shown, F5 loaded it).
- **Next:** owner shares on Discord; every later publish bumps the version
  first (`npm version patch --no-git-tag-version`, commit).
- **Open issues:** a failed map-worker load has no update hint (the Map
  pane reports it); after `--rollback` tabs are told the older build "is
  available".
- **Commits:** 6ff8322…87eb347, plus this one.

### 2026-09-28 — Stage 8: About page

- **Done:** About text grows sections on MUME, the PvP focus, website and
  Discord, and CREDITS (MMapper first, Cockpit, MUME, fonts, libraries).
  Web addresses are clickable links. 1080 unit tests pass.
- **Published:** 35bfa90; smoke test passes against the live URL.
- **Next:** owner reads the About page; plan the rest of stage 8.
- **Open issues:** none new.
- **Commits:** 8b11597.

### 2026-09-28 — Stage 8: bundled khazdul profile

- **Done:** ADR 0024. First run seeds `khazdul` (the owner's PvP profile,
  bundled as `src/profiles/khazdul.tin`) beside `default`; existing users
  unchanged, a deleted copy stays deleted. Owner-profile tests now read
  the bundled copy and always run. 1080 unit, 182 e2e pass.
- **Published:** 221b15c; smoke test passes against the live URL.
- **Next:** plan the rest of stage 8.
- **Open issues:** none new.
- **Commits:** (this commit).

### 2026-09-28 — Stage 8: new-user defaults

- **Done:** ADR 0023. Fresh settings: every pane tinted None; right dock
  keeps Character at 9 rows and shares the rest evenly between Timers,
  Group, Comm and UI (`EVEN_SHARE_DESIRED`). Black background, borders
  and the floating map were already default. Stored settings unchanged.
  Tests that need Cockpit's fixed heights pin them. 1078 unit, 182 e2e pass.
- **Map size:** default map float 25 % × 27 % of the window (was 50 % ×
  35 %), owner feedback after the first publish.
- **Published:** f9c6080, then 99981b7; smoke test passes against the live URL.
- **Next:** plan the rest of stage 8.
- **Open issues:** none new.
- **Commits:** (this commit).

### 2026-09-28 — Stage 8: private deployment

- **Done:** ADR 0022 (Tailscale Funnel at `:8443/`, Caddy serves
  `~/.local/share/tailweb/sajter/webcockpit/`, per-origin storage, headers).
  `npm run publish`: clean tree, typecheck + unit, build to a staging
  sibling, site-root smoke test (`tests/e2e-prod`, plain static server,
  Chromium + Firefox), carry the live hashed assets one release, swap with
  `mv --exchange`; `--dry-run`, `--rollback`. Tested against a scratch dir.
- **Published:** b7649b1 is live on the private deployment (ADR 0022);
  headers/MIME checked with curl, smoke test passes against the live URL
  (`WC_PROD_URL`).
- **Next:** plan the rest of stage 8.
- **Open issues:** `replay/replay.js` is unhashed (ADR 0022 consequences).
- **Commits:** (this commit).

### 2026-09-28 — Stage 8 part A (player viewer settings)

- **Done:** owner brief → stage 8 part A. Stage file, ADR 0021. Gear in
  the player control box folds out pane toggles, font (Default/S/M/L),
  colours (Default/Dark/Teal/Paper/Sepia/Slate; non-default → panes
  None), Reset layout. Drag/resize live in the player, sticky over VIEW
  records and seeks. Timers `+`/charm `×` and Comm filter clicks off in
  players. RUN LOG, HTML replay and reel. 1078 unit, 182 e2e.
- **Next:** owner tests (guide in the stage file); then stage 8 rest.
- **Open issues:** Sepia/ink and Slate/ink are black text on dark bg
  (owner asked); overrides not saved between opens (ADR 0021); gear
  glyph from the system font in JetBrains-only replays.
- **Owner test 1:** approved ("seems to work well"); Sepia and Slate
  get FG silver instead of ink. Part A done. Next session: plan the
  rest of stage 8 (PvP fixes, perf, polish, carried items).
- **Commits:** 146ca7f, ba8376a, 9a1a204, 360af71, f446b89, e122f63,
  8f620df, (this commit).

### 2026-09-28 — Stage 9 build (map)

- **Done:** owner moved the map before stage 8 and changed it to tiles
  (MMapper look, default tileset), arda.mm2 bundled, read-only, map in
  HTML replays. Research (`mmapper-rendering.md`), ADR 0020, stage file.
  P0 mm2 v42 reader, DB v7, pane `map`, worker + OffscreenCanvas; P1
  WebGL2 renderer (side-by-side with the owner's screenshot matches);
  P2 locator (id → direction+name → name+desc, learned ids persisted),
  prespam path, group mates by `mapid`; P3 Options → Panes → Mapper,
  log player map, replay map subset (+~0.5 MB for 30 rooms); P4 bench
  map on/off (all budgets pass on GPU Chromium and Firefox), e2e race
  fix in export/player specs. 1049 unit, 178 e2e.
- **Next:** owner tests (guide in the stage file), then stage 8.
- **Open issues:** group `mapid` for mates outside the room and Room.Info
  on `look` unverified live; headless SwiftShader Chromium misses the
  burst budget with the map on (not a user path); pane default height.
- **Owner test 1:** "everything seems to work"; a group mate shown on
  the map live (Group `mapid` confirmed). Older map import failed (v36);
  the reader now reads `.mm2` versions 17–42 like MMapper 26.06
  (`arda(1).mm2` renders identically to the bundled map). 1069 unit.
  Owner retests the import.
- **Owner test 2:** import works; Mapper page moved to Options → Mapper,
  map pane on by default (old VIEW records keep it off). 178 e2e.
- **Owner test 3:** approved ("looks good"). Stage 9 closed. Next
  session: write `docs/stages/08-…md` from spec §5 (fixes from PvP
  testing, perf pass, polish). Carry: map pane default height, replay
  font subsetting (~0.3 MB/file), player paint after a long seek, JetBrains
  Mono exports without DejaVu fallback glyphs, reel load time on a large
  library, live checks of stage 7, `look` → Room.Info unverified.
- **Commits:** c852dc3…(this commit).

### 2026-09-28 — Stage 7 build

- **Done:** stage file, ADR 0019. P0 DB v6 export docs, edits model,
  timeline cuts/comments/holds/spotlight windows, `PlayerView` modes,
  text export, replay payload, spotlight selection, chronicle. P1 export
  editor (History → EXPORT). P2 self-contained HTML replay (same player
  App, offline from `file://`, 0.7 MB demo / 2 MB for 5 h). P3 Spotlights
  reel, Credits, Options → Spotlights. Review fixes: info box over the
  game text; reel reads the login stretch for pane state. Owner fix
  during the build: output scrollbar only while scrolled back. 959 unit,
  158 e2e; bench as before.
- **Next:** owner tests (guide in the stage file), then stage 8.
- **Open issues:** Chromium burst max frame borderline (39–58 ms, stage
  8); replay fonts not subset (~0.3 MB); JetBrains Mono exports lack
  DejaVu fallback glyphs; a comment before the first line holds on a
  near-blank screen; reel load time on a large real library unmeasured.
- **Owner test 1:** login system line now an editor row (comment before
  it, exclude it; `hiddenSys` in the payload). Commands on the prompt
  line in the replay vs a new line in RUN LOG: not reproduced (identical
  rows in both players, e2e parity test added); asked the owner where.
  968 unit.
- **Owner test 2:** approved ("seems to work well"); item 2 dropped.
  Stage 7 closed. Next session: write `docs/stages/08-…md` from spec §5
  (fixes from PvP testing, perf pass, polish). Carry: Chromium burst
  frame (39–58 ms), player paint after a long seek, replay font
  subsetting (~0.3 MB/file), JetBrains Mono exports without DejaVu
  fallback glyphs, reel load time on a large library, live checks of
  stage 7 (Spotlights/Credits after real PvP, replay on another machine).
- **Commits:** 5dca49e…(this commit).

### 2026-09-28 — Stage 6 owner test 1 fixes

- **Done:** three player fixes from the owner's first test (stage file
  "Owner feedback"): the run lead-in (login GMCP, VIEW/SIZE up to the
  first text) plays instantly, also between runs, fixing existing
  recordings; the player fills the window with the recorded layout (no
  letterbox); header key hints. ADR 0018 amended + package note. 882
  unit, 140 e2e.
- **Next:** owner retest of the player, then stage 7.
- **Open issues:** as before (Chromium burst frame margin, post-seek
  paint).
- **Owner test 2:** approved ("looks good"). Stage 6 closed. Next
  session: write `docs/stages/07-…md` from spec §5 (export editor, HTML
  replay, Spotlights, Credits). The HTML replay reuses the player core
  (`src/player/{timeline,clock,socket,engine}.ts`, ADR 0018 P2 notes);
  Spotlights/Credits read `RunLibrary` events (`logUs` on deaths).
  Carried open issues: Chromium burst max frame ~49 ms (stage 8 perf
  pass); the player's output needs ~1 s to paint 20 000 rows after a
  long seek (owner did not mind); the player's header and control box
  float over the text by design (Cockpit).
- **Commits:** fad5cc4…(this commit).

### 2026-09-27 — Stage 6 build

- **Done:** stage file, ADR 0018. P0 run events (kill fold, pkill,
  death, level-up, achievement, group), `◆ KILL/PKILL/DEATH` lines, DB v5,
  run library (stitch, save/rate, delete, 14-day sweep, gzip JSONL
  backup/restore), stats model, `app.runs`, demo backup. P1 History,
  Statistics (ESC + History), Exit with rating, recorder buffer race
  fixed. P2 log player (replay clock, speeds, seek by rebuild, recorded
  layout, strip/markers/control box, echo of replayed commands).
  Sparklines smoothed (owner request). 874 unit, 138 e2e; bench passes.
- **Next:** owner tests (guide in the stage file), then stage 7.
- **Open issues:** Chromium burst max frame 48.9 ms (limit 50; stage 8);
  output needs ~1 s to paint after a long seek; runs from stages 1–5
  have no events.
- **Commits:** c875710…(this commit).

### 2026-09-27 — Stage 5 build

- **Done:** stage file, ADR 0017. P0 timers settings, IndexedDB v4
  `timers` store (per character, survives reloads), `TimersHub`, replays
  re-emit recorded commands. P1 game data (47 affects, 36 spells, 6
  herblores), six trackers behind one line router, `◆` UI lines,
  `timers-demo.log`. P2 Timers pane and Options → Panes → Timers.
  Merge slowed the replay burst; fixed (regex pre-checks, speed-0
  command frames). 781 unit, 124 e2e; bench passes.
- **Next:** owner tests (guide in the stage file), then stage 6.
- **Open issues:** a reconnect during the few-ms state load can drop
  that moment's lines; replays do not echo sent commands (stage 6);
  replay burst still ~15 % slower than stage 4 (real tracker work).
- **Owner test 1:** approved ("seems to work well"). Stage 5 closed.
  Next session: write `docs/stages/06-…md` from spec §5; the log player
  should echo replayed commands and drive trackers with the injected
  clock (ADR 0017).
- **Commits:** da5b76d…(this commit).

### 2026-09-27 — Stage 4 build

- **Done:** stage file, ADR 0016. Owner decision: the log player and
  HTML replay show every pane in the player's layout, so runs now
  record GMCP, layout snapshots and window size. P0 pane context,
  comm store, capture records, demo fixture. P1 Character, Group,
  clock (+MSSP), Options → Panes hub with Group. P2 Comm (archive per
  character, filters, solo), UI pane and its messages, Communication
  options. 696 unit, 114 e2e; bench passes.
- **Owner feedback during build:** the demo lacked MUME's blank lines
  (fixture only); fixed.
- **Next:** owner tests (guide in the stage file), then stage 5.
- **Open issues:** live checks 1–2 still open; MSSP day base unchecked;
  Comm header over the drag grip when borderless.
- **Owner test 1:** group pane follows the fight; carried live checks
  (idle timeout, ESC auto-open) pass; `[SYSTEM]` lines stay in both
  places. Comm talker names shortened as in Cockpit (fixed). Stage 4
  approved and closed. Next session: write `docs/stages/05-…md` from
  spec §5; timers state per character must survive sessions (owner
  wish); the Timers pane plugs into `PaneContext`/`GameState`.
- **Commits:** e93638a…(this commit).

### 2026-09-27 — Stage 3 build

- **Done:** stage file, ADR 0015. Owner decision: only profile-defined
  variables are written back at runtime. P1 lossless document model,
  command table, key table. P2 script engine (tt++ Must + Should),
  display pipeline (`text.display`), macros, `_send`, live profile and
  variable write-back, benchmarks. P3 profile editor (LITE + CodeMirror
  EDITOR), EDIT and ESC → Profile with live Apply. 540 unit, 88 e2e;
  all §1.3 budgets pass (500 rules 17–26 µs/line); cold start 418 ms.
- **Next:** owner tests with the PvP profile (test guide in the stage
  file); then stage 4.
- **Open issues:** idle-timeout and auto-open live checks still open;
  Chromium burst worst frame borderline (49.8 ms); the owner wants
  per-character state (timers, comm) to survive sessions (stages 4–5);
  Firefox e2e flaked once on a cold Vite dep cache.
- **Owner test 1:** approved ("seems to work well"); echo of all sent
  commands kept. Stage 3 closed. Next session: write
  `docs/stages/04-…md` from spec §5, carry the two live checks and the
  per-character persistence wish.
- **Commits:** a95ac8c…(this commit).

### 2026-09-27 — Stage 2 build

- **Done:** stage file, ADRs 0010–0013. Owner chose the MUME/COCKPIT
  wordmark. A: settings store, theme tokens, colour toolkit, bundled
  fonts, whole-pixel cell grid, custom caret, status line removed.
  B: docking engine (left/right/bottom), glyph pane frames, drag/resize/
  toggle, narrow collapse, size gate. C: Preact TUI kit, start page,
  profiles (import/export), Options (Panes, Appearance), About, ESC menu
  with auto-open. 334 unit, 60 e2e tests; bench passes; cold start
  ~0.3 s throttled.
- **Next:** start stage 3. Write `docs/stages/03-…md` from spec §5 and
  carry over the live checks (idle timeout, auto-open on a real
  disconnect).
- **Open issues:** idle-timeout live check still open; Chromium burst
  worst frame borderline (39–57 ms vs 50 ms); chrome not light-themed
  on "paper"; Panes grid clipped near 60 cols.
- **Owner test 1:** fonts OK, quotes OK. Asked for: corners always
  quadrant (setting removed), a top dock, and floating panes (per pane,
  free position and size). Done in ADR 0014; 348 unit, 66 e2e, bench
  passes. Owner retests the docking.
- **Owner test 2:** input line always directly under the game pane
  (side docks full height, bottom dock under the input); a docked pane
  dragged out floats at 36 × 14. Done (ADR 0014 amendment); 350 unit,
  70 e2e, bench passes.
- **Owner test 3:** approved; stage 2 closed.
- **Commits:** c815295…(this commit).

### 2026-09-27 — Stage 1 build

- **Done:** stage file, ADRs 0007–0009. Scaffold (Vite 8, TS 7, Vitest,
  Playwright). Event bus and types; telnet/GMCP/keep-alive/session;
  line layer (ANSI + MUME XML, ~100 MB/s); output and input panes;
  raw capture in IndexedDB; replay mode; browser benchmark (all §1.3
  budgets pass in Chromium and Firefox, `bench/results/latest.md`).
  193 unit tests, 16 e2e tests.
- **Next:** start stage 2. Write `docs/stages/02-look-and-layout.md` from
  spec §5 and carry over live check 5 (idle timeout ≥ 5 min).
- **Open issues:** idle-timeout check not done (carried to stage 2);
  Ctrl+W cannot be intercepted in a normal tab.
- **Owner live test 1:** speed and echo OK, XML confirmed on, `#runlog`
  OK. Fixed after: `Core.Ping` every 10 s so `Link:` shows during play;
  monotonic capture timestamps; `Link:` shows the 60 s minimum (MUME
  answers on a ~250 ms pulse). Idle timeout still untested.
- **53e built and merged into the stage branch (2026-11-12):** our
  keyboard is the default in the phone's game layout (`?kbd=0` keeps
  the old path), review fixes (a timing fallback for a browser that
  ignores `inputmode="none"` was built, misfired in review and was
  removed), benches (key to echo not settled by emulation:
  the owner's feel on the device decides), docs. **Next:** the owner's
  verdict on the S21 and one iPhone test (test guide 53e), then merge
  to main, release, and delete the old path ("After the release
  decision" in the stage file). Open: the owner's 53d feedback; Goal 12
  wording in `intent.md`.
- **2026-11-12, owner:** 53d and 53e OK on the S21; the iPhone test
  waits; our keyboard on the menu pages too, before the release (ADR
  0139, rounds 53f–53i). Fixed: the lens flicker on a refused K hold.
  **53f built and merged** (page mount, one-line fields). Next: 53f
  review, 53g (multi-line, new keys), 53h (CodeMirror, go / no-go),
  53i (device keyboard code removed), then the release decision.
- **53g and 53h built and merged** (multi-line fields, Esc / Tab /
  caret keys; the CodeMirror editors), and the four profile prompts
  moved to the look kit (owner's wish). Owner: 53g feels OK. **Next:**
  the owner's go / no-go on the editors (test guide 53h), the 53h
  review, then 53i (remove the device keyboard code and `?kbd=0`) and
  the release decision.
- **53i built and merged; the owner's go on the editors:** `?kbd=0`
  and the game layout's device keyboard code are gone (what the old
  phone layout needs is kept and listed in the stage file); Comm has
  its hood in portrait. **Next:** the 53i review, the owner's test
  (test guide 53i) and his release decision; then merge to main and
  release. Open: three window sizes on turning back to portrait.
- **53i review fixes and round 53j merged** (owner's items after 53i:
  the hot key box takes panes out when it needs the room; the kept
  line without a native selection; 16 px field text; pane names on
  plates on the drag frames, no hood rows on a phone). **Next:** the
  53j review, the owner's verdict on the plates, the release decision.
- **Round 53k and release 0.7.0** (owner: "all feels good", release):
  fight card under the top panes plus a switch; lens moved and
  resized by touch (`fitLens`), four zooms; Amber default everywhere
  with a one-time switch of a stored Steel; the 53j and 53k review
  findings fixed. Full e2e 1326 passed, 6 failed under load, all six
  pass alone. Merged to main, tagged `v0.7.0`, Pages green,
  `test:prod` 10/10.
- **Next:** the iPhone test of 0.7.0, then the iPad / tablet stage
  (like the phone's layout, for a larger screen); later stage 52 C–E.
- **Open:** iOS untested; the old phone layout (run log player,
  Spotlights) keeps the device keyboard; no undo key; a Paper keyboard
  under the dark start page; the lens in fullscreen not exercised by
  agents; `look-kit-box.spec.ts:182` fails now and then alone.
- **Commits:** 1336f54…1d04f97c (`v0.7.0`) and this one.

### 2026-09-27 — Intent and spec

- **Done:**
  - Grilling rounds 1–3.
  - `intent.md` approved.
  - Research: MUME WebSocket (direct connection verified), MMapper
    integration, Cockpit inventory.
  - `spec.md` approved.
  - ADRs 0001–0006.
- **Next:** start stage 1. Write `docs/stages/01-connect-and-play.md` from
  spec §5, then build.
- **Open issues to check live in stage 1:**
  - XML mode after login.
  - Idle timeout.
  - Echo form of sent commands.
  - Password ECHO signal.
  - Whether the raw capture is taken before substitution.
- **Commits:** 3f1a3be…4016cdd, plus this one.

### 2026-11-30 — Stage 87: a new Default layout

- **Done:** the owner asked that a layout also show and hide panes; it
  already did (ADR 0175). The Default changed (ADR 0183): right dock
  Character, Group, Map, Spells, Comm; Spells and Statistics off,
  Character on; Statistics floats 46 × 20 at the game's top right. His
  feedback: a floated map framed and glass (addendum 1). Released 0.29.0,
  deploy green, `test:prod` 36 passed.
- **Next:** the owner's word on new work.
- **Open:** `looks-own.spec.ts:193` (own image as map token) fails on
  main before this stage too; `menu-sub-morph.spec.ts:174` is flaky.
- **Commits:** e9c67ea8, 5bb032c3, 2f2721a5 (release), a0155180 (merge),
  plus this one.

### 2026-11-30 — Stage 88: sync when the game connection ends

- **Done:** the owner asked when account data is saved (a character looked
  stale on his phone after a quit in the game on the desktop). Cause: a
  quit while the cockpit stays the view counted as play, so the record
  rode the 5-minute period. Now a character write pushes at 5 s also in
  play, and a live connection's end (`src/core/game-ended.ts`) starts a
  sync 5 s later (ADR 0152 addendum, ADR 0180 note). Typecheck, unit
  (6738 passed) and the sync/characters e2e (31 passed) green.
- **Released** 0.29.1 straight to production (owner), deploy green,
  `test:prod` 36 passed. **Next:** the owner's live test (stage file).
  Stage 89 (a keepalive push when the tab closes) is planned.
- **Commits:** 259e9d2f, 832927af, 1d830e37 on `stage-88`, plus this one.

### 2026-11-30 — Stage 89: a prepared last push when the tab closes

- **Done:** during a live game the dirty small items (character first,
  timers, settings, script data, today's Comm; ≤60 KiB) are sealed 4 s
  after a write (`engine.preparePushes`, no pull, no write) and sent
  with `keepalive` on `pagehide` or hidden in play; the next sync adopts
  them (ADR 0184). Typecheck, unit (6758 passed), sync e2e green (one
  Firefox load failure passed alone).
- **Cost in play** (owner's question): preparation on idle, an over-budget
  Comm piece skipped; measured in Chromium and Firefox with 1000/3000 Comm
  messages: no frame gap over one frame, no long task (ADR 0184 addendum,
  `bench/results/last-push-cost.md`). `script-bench.ts` crashes under
  Node 26 on main too (a parameter property in `src/gmcp/info-typed.ts`).
- **Released** 0.29.2 on the owner's word. **Next:** his test (close the
  window mid-game, check the phone).
- **Commits:** c4f7fbd9, a9dea615, c1293175, a8094f19 on `stage-89`,
  plus this one.

### 2026-11-30 — Fix: the benches under Node 26

- **Done:** `script-bench.ts` crashed (`ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX`:
  parameter properties in `src/gmcp/info-typed.ts` and `src/gmcp/sex.ts`,
  which Node's strip-only TypeScript refuses), so `npm run bench` stopped
  early. Both are plain fields now; script and lua benches run and pass,
  browser-bench starts. Typecheck and unit tests green. No release needed.
- **Open:** other files still use parameter properties; a bench that comes
  to import one fails the same way (fix it the same way).

### 2026-11-30 — Fix: floats show the weather, the balloons and the game text (ADR 0185)

- **Done:** the owner (Firefox): floats showed no weather (glass or clear),
  no balloons behind them, and a black strip round their frames. All three
  were ADR 0135's veils (opaque boxes the size of the float's element),
  which `FloatVeilWatch` had switched on. Reproduced headless. Fix, on his
  wish to see the game text through floats: no hole in the game text or the
  input line at all, so the veils and the watch are gone; panes, docks and
  lower floats keep their holes under glass floats with weather on.
- **Speed:** the text clip was the one measured cost (ADR 0135). browser-bench
  `float`: headless Firefox (software WebRender) 16.6 / 17.6 ms interval,
  receipt → painted p95 19.4 ms, from the first line; Chromium the same.
- **Tests:** unit green; the float e2e files green (two load flakes pass alone).
- **Released 0.29.3** on the owner's word ("publicera direkt"): `v0.29.3` =
  `951fbe07`, deploy green, `test:prod` 36 passed.
- **Owner, live (2026-11-30):** "fungerar fint. Det ser okej ut." No
  setting for the holes and no lighter float glass wanted for now.
- **Next:** spec §5's plan is all built; the next stage is the owner's
  choice. The owner (2026-11-30): `gallery` and `runes` are open in
  production, the docks are done. Stage 79 round 2 (`stage-79-round-2`)
  stays unmerged: no visible gain measured; the owner: nothing more on the
  balloons for now, they work well enough. The dev server on 5173 still
  runs 0.29.2 until it is restarted (`about.spec`, `cloud-stats.spec`).

### 2026-11-30 — Fix: phone and tablet defaults (set 4), no floating z z Z (ADR 0186)

- **Done:** the owner's four points. On phone and tablet the Spells pane is
  off in the strip, Character is first and on (so it is the page shown
  first), and the spells are Character stones Always: a new phone starts
  that way, and stored phones and tablets get it once as one-time set 4
  (`PHONE_DEFAULTS_MARK` 4). An unmarked tablet gets set 4 alone. A
  computer's defaults do not change. The weather's floating z z Z while
  asleep are gone. The breathing edge darkening stays.
- **Tests:** typecheck and unit green; the phone, character-card, weather,
  sync and watch e2e files green (a watch-page fullscreen test failed once
  under load and passed alone).
- **Released 0.30.0** on the owner's word ("Publicera direkt"): `v0.30.0` =
  `0e5881a1`, deploy green, `test:prod` 36 passed.
- **Owner, live (2026-11-30):** "Ser bra ut."
- **Next:** the next stage is the owner's choice. The dev server on 5173
  still runs an older version until it is restarted (`about.spec`,
  `cloud-stats.spec`).

### 2026-11-30 — Stage 90 started: clickable links (investigation)

- **Done:** looked into MUME's three news items. `link` and WebSocket pings
  and the Char.Vitals precision change need no work. Links: MUME sends
  `<link href="…">` in XML mode (`help change_url`, `help change_xml`); the
  owner's `change url` says auto is on for us. The assembler already parses
  the tag with its `href`; nothing renders it, substitutions and run logs drop it.
  A WebSocket probe at the login prompt showed no links there.
- **Next:** the owner's answers (click behaviour, MUME links only or bare
  URLs too), then ADR and build per `docs/stages/90-clickable-links.md`.

### 2026-12-01 — Stage 90 built: clickable links

- **Done:** the owner's answers (a click opens a new tab, a drag selects;
  only MUME's `<link>` tags; play must not get slower). A subagent built it:
  anchors in the output pane, a delegated press/click pair for drag vs click,
  substitutes keep whole links (ADR 0187). Lines without links: no
  measurable change (renderLine micro-bench and browser-bench, both on battery).
- **Tests:** typecheck, unit green; links, phone-links and output e2e green.
- **Next:** the owner tests on the dev server (test guide in the stage file),
  then a release on his word. Loose ends: replays have no links (run log
  format unchanged); a link inside substituted text is lost.
- **Commits:** 7741d9e2, bee73db3, b896ce17, ada85359.
- **Released 0.31.0** on the owner's word ("publicera direkt istället så
  testar jag skarpt"): `v0.31.0` = `52298109`; the first deploy run failed
  on a Cloudflare API 503 at upload, the rerun was green; `test:prod` 36 passed.
- **Owner, live (2026-12-01):** "testat och det ser bra ut."
- **Next:** the next stage is the owner's choice. Loose ends of stage 90:
  replays have no links (run log format unchanged), a link inside
  substituted text is lost. The dev server on 5173 still runs an older
  version until it is restarted (`about.spec`, `cloud-stats.spec`).

### 2026-12-01 — README pictures in the new-player layout

- **Done:** the README's game pictures (hero, Character, Comm, Map, night,
  lightning, appearance) and the phone's three are browser shots again
  (`scripts/screenshots.ts` `readmeGame`, `readmePhone`): an empty profile,
  so the right dock of stage 87; the card filled in with vitals and a
  `stat` answer. `phone-timers` became `phone-character` (Spells is off on
  a phone since 0.30.0). README text: docks and their looks, own layouts,
  the card's shields and stones, clickable links.
- **Kept as film frames:** startpage, scripts, spotlights, shared-run,
  weather-balloons (balloons are off for a new player).

### 2026-12-01 — Stage 91, presentation film 3: manuscript

- **Done:** manuscript draft 2 (`video/manuscript-3.md`) from film 2 and
  the owner's answers: Default instead of per-pane introductions, the dock
  looks ending on Iron · Blue · Glass, one balloon after the first wolf,
  the phone's Character/Group/Comm, Characters with four invented
  characters, Community as an overview; stage file 91.
- **Draft 3:** Scripts only shown (no Mercenaries, settings or pane).
- **Drafts 4–5:** tokens for Comm's talkers; the run's own pony in Group
  (NPCs All).
- **Next:** the owner's approval of draft 5, then the staged characters,
  the logged-in start and the takes.

### 2026-12-01 — Stage 91, round 1 preview

- Built film 3's takes (`film3-a`, `film3-tablet`, `film3-phone`, `film3-b`), its state (logged in on the fakes, talker looks, invented characters) and the `Film3` composition; the device act takes a schedule.
- Preview: `~/Downloads/film3-r1-preview.mp4` (960×540, 5:29.67); beat table, deviations and test guide in the stage file.
- Found: film 2's `prepareFilm` throws on 0.31's docks (ADR 0133 addendum); film 3 has its own state.
- Next: the owner's feedback on round 1; rebalance the pace (it runs ~30 s early before the end card).
- Commits: 30220241, bb114d8a, dc974d29, 8db91e1d and the docs commit.

### 2026-12-01 — Stage 91, round 2 preview

- The owner's 18 round 1 items done: captions top left in the game, Braid · Grey → Iron · Grey · Glass, Gittan's real info (OB/DB/PB/ABS, stats, rent) through the dev hook, steady moves, a stepped balloon take spliced in (smooth by `motion.ts`), Hamlin's token pre-cached, `cl` alias, account → Characters → Portrait → Runs, smaller player text with a death, a short end with "MUME Cockpit" and a fade with the song.
- Preview: `~/Downloads/film3-r2-preview.mp4`; manuscript draft 6; ADR 0133 addendum.
- Open: the owner's "end by 4:53" conflicts with the song's 5:29.67; kept the song and a ~15 s end view.
- Next: the owner's feedback on round 2.

### 2026-12-01 — Stage 91, round 3 preview

- The owner's round 2: the Discord link sent as MUME does in XML mode; spells now runes on the card (the film's prime re-sent `Char.Name`, which reloads the timers, and the staged poll's `affects: []` reconciled them away); no dock looks (Iron · Plain · Glass throughout); Portrait only shown; Paper and Teal 1 s longer; length kept.
- Preview: `~/Downloads/film3-r3-preview.mp4`; manuscript draft 7.
- Next: the owner's feedback; then the full-quality takes and the master.

### 2026-12-01 — Stage 91, round 4 preview

- The owner's round 3: Comm floated, docked at the top and back, its list folded (new caption); the right dock 48 wide; the portraits browsed; Paper only; the desktop and its balloon move on at the hand-over (`desktopRunsTo`).
- Preview: `~/Downloads/film3-r4-preview.mp4`; manuscript draft 8.
- Next: the owner's feedback.


### 2026-12-01 — Characters page: TRAINED column (owner request, between stage 91 rounds)

- TRAINED is now what training moved a stat: %G − the unrounded age modifier − REROLLED (BASE without a reroll), signed, one decimal, "·" for 0. Training gives fractions and %G is rounded, so it is ±0.5. Negative is normal: training one stat up trains another down, not 1:1 (so no zero-sum constraint to sharpen it).
- AGE was already interpolated per `help age`; unchanged. The stats footnote removed.
- Commits: `cf02df86`, `1662d9a6`. Stage 91 continues as before.
- **Released 0.31.1** on the owner's word ("publicera"): `v0.31.1` = `7619fbdc`, deploy green, `test:prod` 36 passed. (`git push` of main hung after the remote had updated; killed, the tag pushed alone.)

### 2026-12-01 — Stage 91, round 5 preview

- The owner's round 4: the storm clears eased (the controller's smooth pin, earlier, the fog kept) so the cut to the stepped take matches; library portraits decoded ahead in take B's page, Library → Dwarves → Trolls; the watch page's 1.6 s load cut in the composition; take B on 0.31.1's Characters page.
- Preview: `~/Downloads/film3-r5-preview.mp4`; manuscript draft 9.
- Next: the owner's feedback; then full quality and the master.

### 2026-12-01 — Stage 91, round 6 and the master

- The owner's round 5: the dock in as one (its first draw cut at `dock-ready`), the watch player at 0.5×.
- Full-quality takes and `npm run render -- Film3 --out webcockpit-film3`: master, HEVC, 4K YouTube, h264, plus a 720p copy; manuscript draft 10; ADR 0133 addendum.
- Open: the real-time takes were recorded on battery (15–18 fps captured); re-record on mains if the owner finds the text scrolling uneven.

- **Owner, after 0.31.1:** no decimals on TRAINED (false precision): whole points again, signed, "·" for 0; AGE keeps one decimal. **Released 0.31.2** ("publicera"): `v0.31.2` = `b688c6b4`, deploy green, `test:prod` 36 passed.

### 2026-12-02 — Age model discussed, kept as is

- The owner asked whether `help age`'s integers are rounded samples of curves (and continue past 7th). Kept the linear model: help says linear with STR exactly 0.5 at 21, and Bullebu's log (Silvan, 242.5 y, 17.5 y past 7th) matches the 7th-age row exactly with a clean CON +2 / PER −2 training trade.
- Mob-rips and the fountain of youth return a character to the start of the 1st age, never younger (the model already holds still there).
- Parked idea: log (age, %G, maxima) samples at each change; a %G flip is an exact point (sum = x.5), testing the model, the post-7th question, and giving an exact TRAINED. Not built, the owner's call.

### 2026-12-02 — Stage 91, round 7 and the master

- Every film 3 take frame-stepped at full quality (a driver for parallel tracks, child frames on the clock, the Enter transition replayed): clicks react within 0–1 frames, the watch player at true 0.5×.
- Content: Panes menu held, the bolt's and the butchering's pauses, the Profile caption, no dawn (the logo alone, then the card), the full version 0.31.2, MUME Cockpit throughout.
- Master and films in `video/out/webcockpit-film3-*`; the h264, the 720p copy and `film3-r7-preview.mp4` are in `~/Downloads`.

### 2026-12-02 — Stage 91, round 8 preview

- The owner's round 7: the panes caption bottom left; the weather from its switch (a late worker on the frame clock keeps its own time); the dawn again (new stepped take `film3-dawn`). Preview `~/Downloads/film3-r8-preview.mp4`; manuscript draft 12. No master this round.

### 2026-12-02 — Stage 91, round 9 and the master

- The owner's round 8: the Superb balloon rated by the client itself (six small kills staged off camera, the kill's experience staged) and its caption "Balloons.. 😋" from the rise to the camera's move out. Full-quality stepped takes A, balloon and dawn; the master and its films in `video/out/webcockpit-film3-*`; the h264 and 720p in `~/Downloads`.

### 2026-12-02 — Stage 91, round 10 and the master

- The owner's round 9: commands in the game's input line (the focus was left in Comm's reply line), the balloon caption "Hot weather balloons. Because of reasons..", the kill's own 642 xp still Superb (smaller staged kills), the pointer over the log player (frame events timed by the page), the encryption caption, the superseded film 3 outputs deleted. Master and films in `video/out/webcockpit-film3-*`; h264 and 720p in `~/Downloads`.

### 2026-12-02 — Stage 91, round 11 and the master

- The balloon caption "Hot air balloons. Because why not."; the master set re-rendered (no new takes); h264 and 720p in `~/Downloads`.

### 2026-12-03 — Stage 91, presentation film 3: done

- **Done:** rounds 1–11 with the owner; every take frame-stepped (no lag
  on battery); the master set `video/out/webcockpit-film3-*` (5:29.67,
  4K `-youtube.mp4` sent to the owner's phone by Taildrop for the upload),
  h264 and 720p in `~/Downloads`. Superseded previews deleted; the current
  takes stay in `video/public/recordings/` for re-renders.
- **YouTube:** title "MUME Cockpit demo (v0.31.2)", chapters from the
  round 11 beat table (stage file).
- **Open:** the phone's Comm opens at the top and keeps its chat list (as
  0.31 does).

### 2026-12-03 — Fix between stages: accented character names

- **Done:** a player's Endlîng and Râada never showed in Characters: every
  character-name check was `[A-Za-z]`, so the record was written but
  dropped on each read. Now `\p{L}` in the character record, the looks
  directory (client and Worker), the admin look lookup and the phone's
  login rule (ADR 0188). Unit and Worker tests added; full vitest green.
- **Next:** release, so the player gets it; not yet tested in the browser.
- **Commits:** ad8b2002 and this log.

### 2026-12-03 — Release 0.31.3

- **Released 0.31.3** ("publicera"): accented character names (ADR 0188)
  and the new official demo film `youtu.be/tzQQyqaQVZc` in the README and
  the About page. Full e2e 2364 passed before; `v0.31.3` = `238b843`,
  deploy green, `test:prod` 36 passed.
- **Next:** the owner groups with Endlîng again to see the portrait.

### 2026-12-03 — Release 0.31.4: Windows Alt codes

- **Done:** a player's Alt+Numpad macros left ☺/♥ in the line (Windows
  types the Alt code's character on Alt's keyup). The input line now drops
  that character after a consumed Alt+Numpad macro (ADR 0026 addendum,
  unit test). Released 0.31.4, deploy green, `test:prod` 36 passed.
- **E2e:** the full run reused the owner's 5173 server (up since 11-25)
  and failed 41, all green on a fresh server (`WC_E2E_PORT`) except
  `looks-own.spec.ts:193`: its one screenshot after 800 ms came before
  the own token was drawn; it now polls (the feature was fine).
- **Open:** the Alt-code fix not yet tried on a real Windows machine.
- **Commits:** de6fceff, 0def7dba, the test fix and this log.

### 2026-12-03 — Fix between stages: no data's age in the Character pane

- **Done:** at the owner's wish Stats and Lore no longer show "info N s
  ago" under the data (nor "fetch off"); the line keeps only the ↓ more
  arrow, and the pane's timer no longer runs for it. `dataAge` removed.
- **Tests:** unit character-model/pane, e2e `character-card.spec` 60 passed.
- **Commits:** 94f1d9f3 and this log.

### 2026-12-03 — Release 0.31.5

- **Released 0.31.5** ("publicera"): no data's age under the Character
  pane's Stats and Lore. Unit 6761 passed, `character-card.spec` 60 passed
  (no full e2e run: a one-pane change); `v0.31.5` = `c2ac1422`, deploy
  green, `test:prod` 36 passed.
- **Commits:** c2ac1422 and this log.

### 2026-12-03 — Research: why tt++ feels snappier (latency)

- **Asked:** tt++ in kitty feels a little faster from command to text
  than WebCockpit in Firefox. Results in `notes/research/latency/`.
- **Measured:** WebSocket and TLS telnet answer alike (0.2 ms apart);
  MUME answers on a pulse (45–323 ms at the name prompt). Server text →
  picture handed to the compositor (`commit-bench.mjs`, Wayland log):
  kitty 8.0 ms median / 11.8 p90, Firefox 10.5 / 24.8. Our code is done
  after 2.3 ms; the rest is Firefox, which repaints the whole page for
  any change.
- **Done:** `#perf` has `cmd -> first reply` (ADR 0047 addendum). Unit
  6767 passed, `perf.spec` 4 passed. Not released.
- **Next:** find what makes Firefox repaint the whole content area per
  line; rerun the bench with panes at work and a split reply.
- **Commits:** 3f7423f4, 862c229c, and this log.

### 2026-12-04 — Release 0.31.6

- **Released 0.31.6** at the owner's word: `#perf` has `cmd -> first
  reply` (ADR 0047 addendum). Unit 6767 passed, typecheck clean,
  `perf.spec` 4 passed (no full e2e run: a small change, the machine in
  use); `v0.31.6` = `8a1eeec5`, deploy green, `test:prod` 36 passed.
- **Next:** the owner installs Chromium and compares by feel (`info`);
  a `#perf` report from a real session; `notes/research/latency/`.
- **Commits:** 8a1eeec5 and this log.

### 2026-12-04 — Research: latency, the night series

- **Done:** `commit-bench.mjs` grew Chromium, GMCP per reply, scrollback
  prefill and a command loop; 45 runs after the owner's system update
  (`notes/research/latency/README.md` §3, raw in `series-2026-12-04.txt`).
- **Found:** Firefox matches kitty (8 / 10 ms against 7 / 12, median / p90)
  only when the page has been still ~300 ms. Weather, caret blink or the
  player's own key shortly before cost about a frame (13–18 / 24–30).
  Weather + blink off fixes unprompted text, not the reply right after a
  command. Panes, pane data, scrollback, split replies, tmux: nothing.
- **Fault found:** the 12-03 runs were at `login` (no GMCP login sent).
- **Next (owner):** try weather + blink off, Firefox and Chromium; then
  profile Enter → reply in Firefox to see what can be saved in our code.
- **Commits:** this log.

### 2026-12-04 — Stage 92: the latency report

- **Measured:** the report series (27 runs, latency and power together,
  `notes/research/latency/README.md` §4). Firefox with `layout.frame_rate`
  0 is level with tt++ in kitty in every scene (key → picture 59–61 / 65 ms
  against 57 / 63) for 1–2 W more while the weather runs. Chromium's
  `--disable-frame-rate-limit` doubles the power: not recommended.
- **Built:** `public/latency.html` (static, no script, served at
  `/latency`), About's Response time section (letter R), ADR 0189.
  Typecheck clean, unit 6767 passed, About e2e 12 passed, build ok.
- **Not released:** the owner reads the report and the About text first.
- **Open:** Windows, macOS, Edge and Chrome unmeasured; a Firefox Profiler
  recording of Enter → reply.
- **Commits:** aab53763, 6c823333, 43290a47, 3f6789a2 and this log.

### 2026-12-04 — Stage 92: Mudlet in the latency report

- **Measured:** Mudlet 5.1.2 (the project's Linux build, through Xwayland,
  empty profile), 8 runs with kitty as the control (README §5): level with
  tt++ in kitty, 8–9 / 10–12 ms in every scene, kitty's power plus 0.3 W.
- **Built:** a Mudlet row in the report's three charts and tables, its
  prose, one clause in About; ADR 0189 addendum. Typecheck clean, About
  unit 50 and e2e 8 passed.
- **Not released:** waits for the owner's reading.
- **Commits:** 35a4ea2d, faf639ef, 02ca5d47, 880706fe and this log.

### 2026-12-04 (evening): stage 92, the review loop

- **Loop:** two independent reviewers (method, reader), two rounds each
  and a last claims check; every report and triage in
  `notes/research/latency/review/`.
- **Measured:** three more series, machine untouched (README §6, §7): 41
  runs (tt++'s 10 ms tick, one key source, pause, cost A B A B), 18 runs
  with text only, a 9-run trial. Browser numbers now come from the commit
  that holds the text.
- **Result:** Mudlet and tt++ in kitty level (7–8.5 / 10–12 ms); Firefox
  with `layout.frame_rate` 0 about 4–7 ms behind on a still page, Chromium
  7–15, Firefox as installed 15–25 (6–20 with the weather on). The earlier
  "level with kitty" was a counting error.
- **Built:** `public/latency.html` in two layers, generated by
  `notes/research/latency/page/build-latency-page.mjs`; About follows;
  ADR 0189 second addendum. Unit 50, typecheck, About e2e 12 passed.
- **For WebCockpit:** `notes/research/latency/webcockpit-ideas.md`, 12
  ideas. First: with the panes on, default Firefox hands the text over
  about 29 ms after the page has it (about 5 in one older panes-off run);
  flushing in the message task did not help; cause not found.
- **Next:** the owner's reading; then idea 9 (panes-off run on today's
  build, one pane at a time, Firefox Profiler). Raw dumps are outside the
  repo in `~/.cache/webcockpit-latency/`.
- **Not released, not pushed.** Commits: f4ac6aa6, 66e6c4d3, 2388e0ba,
  c1bfd398 and the two after.

### 2026-12-04 (late): stage 92 closed for now, handover

- **Owner's direction:** do not publish the report or the About text yet;
  the report is a working paper for us. Next session: a long
  investigation of the improvement paths
  (`notes/research/latency/webcockpit-ideas.md`), as stage 93.
- **Release hold:** `main` is 17 commits ahead of `origin` and carries the
  About section and `latency.html`. Nothing is released from it until the
  owner decides about them.
- **Kept outside the repo** (the scratchpad is a tmpfs):
  `~/.cache/webcockpit-latency/` has the raw dumps, Mudlet 5.1.2 unpacked
  and the built `xkeys`/`xfit`. The production build for the bench
  (`vite build --outDir <tmp>/dist`, preview on 5412) must be rebuilt.
- **Bench facts for the next session:** the text's commit is the one whose
  damage covers `.wc-output` (`review/scripts/r3text.mjs`); the quiet page
  (weather and blink off) with `WC_GMCP=vitals` gives one commit per reply
  and is the exact scene; vary the delay (`WC_DELAY=45 WC_JITTER=15`);
  `wtype` keys need the window focused on an untouched workspace;
  `MozAfterPaint` records nothing.

## 2026-12-04/05 — Stage 93: improve the response time

- **Found and built:** the map pane's canvas (a placeholder of the
  worker's OffscreenCanvas) cost default Firefox a screen refresh per
  reply; the map's frames now pass through a 2D canvas (ADR 0190):
  unprompted text 32 → 12 ms on a machine at rest. Caret blink off by
  default with a one-time move, the clock's ring and the stones in coarse
  steps (ADR 0191): slow tenth 22–27 → 14–15 ms.
- **Measured** (ten series, M1–M10, two method reviews `r3-`, `r4-method.md`):
  tt++ and Mudlet through MMapper (a room costs them 2–5 ms), every page
  state on the final build, and the laptop's power profile: on
  `performance` Firefox hands plain text over at 5.8 ms, level with tt++
  in kitty. Dead ends and predictions are in the stage file.
- **The report** rewritten from the reviewed numbers (ADR 0192):
  `public/latency.html`, five charts as PNG in `public/latency/`,
  About's `RESPONSE TIME`. Reader review: `review/r4-reader.md`.
- **Tests:** unit 6790 passed; full e2e 2395 passed, 13 failed under
  load, 11 passed alone, one old ring test adapted (2 failures).
- **Next:** the owner's testing and decisions (stage file, test guide):
  publish or hold the report; try to get the power profile's gain from
  the page itself (ideas file, lead 17); the weather default.
- **Release hold stands:** `main` is far ahead of `origin`; nothing is
  pushed. An earlier evening's figures were from a busy machine
  (corrected in README §8 and ADR 0190's addendum).
- **Outside the repo:** `~/.cache/webcockpit-latency/s93/` (dumps
  `m1`–`m10`, builds `dist-base`, `dist-built`, `dist-final`). The
  owner's Firefox was closed during the night with permission.
- **Owner's feedback, same day:** map, caret and ring fine; nothing is
  published; stage 93 closed and stage 94 written
  (`docs/stages/94-text-as-fast-as-a-terminal.md`): the goal is tt++
  through MMapper for the text in every scene, with a "performance
  mode" in Settings among the leads. Start there.

## 2026-12-05/06 — Stage 94: text as fast as a terminal

- **Measured** (M11–M20, about 540 runs, none invalid; review
  `notes/research/latency/review/r5-method.md`): the `performance`
  profile's gain is the processor's frequency, not deep sleep. The page
  can get it only with real busy time (a worker busy from about a third
  of a core): all the time costs 10 W; from a key until 0.3 s after it
  costs 3 J a command and takes a macro key ahead of tt++ through
  MMapper in Firefox. It works on a page that is not isolated too.
- **Corrected by the review:** with the weather on (the default) Firefox
  shows text at 21–24 ms, not 13–15 (the weather's placeholder canvases:
  ADR 0190's mechanism). Stage 93's weather rows were 5–10 ms too low;
  the report and About are corrected (`r5-numbers.json`, ADR 0192
  addendum), not published.
- **Built:** `caret-animation: manual` on the command line (ADR 0193).
  Trials live on `trial/94` (never merged).
- **Tests:** unit 6790 passed; full e2e 2405 passed, 4 failed under
  load, all pass alone.
- **Open, the owner's:** a "performance mode" (burst, deferred echo,
  all-the-time worker), Chromium's own layers. **Next proposed:** the
  weather without placeholder canvases (ideas file, lead 24): about
  8 ms on the default page; the trial helps on a quiet sky only.
- **Outside the repo:** `~/.cache/webcockpit-latency/s94/`. Nothing
  pushed; power profile and brightness restored after every block.
- **Owner's answers, same day:** stage 94 closed. Next is stage 95, the
  weather without the delay (`docs/stages/95-weather-without-the-delay.md`),
  as a long unattended pass; small visible changes to the weather are
  open to him with pictures; the balloons are in scope. Dropped: the
  deferred echo, every keep-awake, Chromium's layers. The `performance`
  profile gets a line in the report and About (stage 95).

## 2026-12-06 — Stage 95: the weather without the delay

- **Measured** (M21–M30, a long unattended pass, the owner's Firefox
  closed with permission): a seeded sky in the bench (quiet, busy,
  mixed); only a still sky was slow (placeholders: 23 ms); a page path
  costs watts on a busy sky (M22). Review `review/r6-method.md`
  corrected Chromium's tables (S2/S3) and the reason for what remains.
- **Built:** ADR 0194, merged (3b6a577c). The weather's frames go
  through page 2d canvases while the sky's content is still, and use
  the placeholders otherwise. M30 against main: default Firefox 23 → 15
  ms (still sky), 21 → 18 (mixed); `frame_rate` 0 level with the
  weather off; +0.3 W. Chromium +1 ms on a still sky (goal not met).
- **Report and About** from M30 (56b1ce94, ADR 0192 addendum);
  `frame_rate` 0 keeps its line on `performance` (21 → 6 ms, M28).
- **Tests:** unit 6807 passed; full e2e 2407 passed, 4 failed under
  load, all pass alone.
- **Open, the owner's** (test guide): Chromium's 1 ms; night and cloudy
  skies on the page path for `frame_rate` 0 (+2–2.7 W). **Next
  proposed:** the balloons (28–30 ms with 2–3 up, and they delay the
  DOM write by 7–9 ms).
- **Outside the repo:** `~/.cache/webcockpit-latency/s95/`; branches
  `trial/95`, `bench/95-main`, `bench/95-feat` (never merge). Nothing
  pushed; profile `balanced` and brightness restored.
- **Owner's answers, same day:** Chromium's 1 ms accepted; night and
  cloudy skies to the page path (Firefox with `frame_rate` 0 first, as
  long as Chromium stays acceptable). Stage 95 closed; stage 96 written
  (`docs/stages/96-night-clouds-and-balloons.md`): start there.

### 2026-12-06 (evening): stage 96, night, clouds and the balloons

- **Done:** M31–M36 (trial `trial/96`), review r7, built ADR 0195 (a
  night and Firefox's cloudy day on the page path, the frames copied) and
  ADR 0196 (the balloons' clocks on a 60 Hz timer under
  `layout.frame_rate` 0), final series M37/M37h, merged (2cb54b32).
- **Figures (M37):** `frame_rate` 0 night 19 → 11.7 ms, cloudy 19.8 → 11
  (level with the weather off; +0.4 / +1.2 W); default Firefox −1.4 to
  −3.7 ms (+0.9 / +1.8 W); Chromium night slow tenth +5–9 ms; balloons
  under `frame_rate` 0 50 → 19 W, text 12 → 9 ms.
- **Found by M37:** the build's test for `frame_rate` 0 said 'vsync' in a
  real Firefox window (frames 2–3.6 ms apart while loading); cut raised
  to 3.5 ms (3bc332ef), confirmed by M37h.
- **Tests:** unit 6841 passed; full e2e 2408 passed, 6 failed under load,
  all pass alone (still-page flaky once).
- **Open, the owner's** (test guide): the flight's smoothness by eye under
  `frame_rate` 0; Chromium's night slow tenth; balloons in default
  Firefox/Chromium still 28–30 ms (only fewer moving parts would help,
  visible). **Next proposed:** other long animations under `frame_rate`
  0 (any moving thing burns ~49 W, M34).
- **Outside the repo:** `~/.cache/webcockpit-latency/s96/`; branches
  `trial/96`, `bench/96-main`, `bench/96-feat` (never merge). Nothing
  pushed.
- **Owner's answers, same day:** balloons choppy in Firefox with
  `frame_rate` 0 on battery only (smooth on mains in all three browsers);
  Chromium's night back on the placeholders (build); balloons invisible
  only; the quiet page in scope. Stage 96 closed; stage 97 written
  (`docs/stages/97-smooth-balloons-and-a-quiet-page.md`): start there,
  lead 1 is the battery case.
- **Check-in before stage 97, same evening:** stage 97 is the last
  latency stage, unattended overnight. It decides by the owner's rules
  (in the stage file: faster text first within about +3 W and one core;
  invisible changes only; smooth balloons before watts; no release). It
  ends with the report and About rewritten for the finished cockpit,
  led by one chart against tt++ and Mudlet through MMapper on the
  `performance` profile (spec in the stage file). The owner has the
  prompt.

### 2026-12-06/07 (night, unattended): stage 97, the last latency stage

- **Done:** M38 (the flight on the glass: a screen recorder, validated;
  `power-saver` unreadable, main on 'frames' there; ADR 0196 kept, not
  decided), M39 (Chromium's night on the placeholders: slow tenth 24–27 →
  18–19 ms; built, r8 passed, merged 15558ddf), M40 (the quiet page: a
  pulsing timer and group bars in a fight burn ~45 W under `frame_rate`
  0; 20 Hz stepping cuts them to 4–6 W; not built, proposals), M41 (the
  final series, 120 runs, r9), report and About rewritten with the main
  chart first (82087082). Lead 4 (balloons' watts) not reached.
- **Figures (M41, `performance`):** instant paint, weather off 6.2 / 7.3
  u, 5.9 / 7.0 c; tt++ through MMapper 6.7 / 10.5, 6.5 / 10.1 (level in
  the median, 3 ms steadier in the slow tenth); Mudlet through MMapper
  4.5 / 5.1, 3.8 / 4.3 (fastest; r9: credible). `balanced`: every browser
  behind both terminals.
- **Incident:** the M38 recorder's moving capture regions piled up
  Hyprland screencopy sessions (14 % of a core idle); cleared at 01:40 by
  disabling and re-enabling eDP-1 behind a headless output. Rule for
  later: capture regions fixed, never moving.
- **Tests:** typecheck clean; unit 6847 passed; full e2e 2411 passed, 3
  failed under load, all pass alone (phone-own-keyboard-editors once
  alone, then 4 of 4).
- **Outside the repo:** `~/.cache/webcockpit-latency/s97/`; branches
  `trial/97`, `trial/97q`, `bench/97-main`, `bench/97-feat` (never merge);
  worktrees under `.claude/worktrees/`. Nothing pushed; profile `balanced`.
- **Next:** the owner reads the report and About (publish or not), checks
  the balloon clock on battery, says yes/no to the two stepped
  animations; then the release session.
- **Owner's answers, 2026-12-07 morning:** not testing stage 97 now. A
  continuation instead: every proposal and idea tried, and tt++ and Mudlet
  measured with a load comparable to MUME Cockpit's (a synthetic tt++ and
  Mudlet profile, and his real Cockpit as its own row, read-only). The two
  quiet-page fixes are to be built on `main` (in 'asap' only) if they hold.
  Unattended, the same rules. Stage 98 written
  (`docs/stages/98-loaded-clients-and-the-last-ideas.md`): start there.

### 2026-12-07 (day, unattended): stage 98, loaded clients and the last ideas

- **Done:** M42 (loaded clients: tt++ and Mudlet with Cockpit's load, 168
  triggers / 263 aliases / GMCP / a log, read the same as bare; the owner's
  MUME Cockpit 8.5 / 12.9 ms on `performance`, about 2 ms behind bare tt++,
  joins the chart; r10), M43/M43b (the quiet page: pulse and group fills
  stepped at 20 Hz in 'asap' only, 45–50 W → 4–5 W; one asap miss fixed
  first; r11; merged 9ac7d15c, ADR 0197), M44 (the recorder with one fixed
  box, Hyprland 0.2–0.9 %; no balloon-timer variant holds; ADR 0196 kept),
  M45 ('asap' on main 16 of 16), M46 (stepping in every browser: Chromium
  70 → 20 ms under a pulse; against the owner's "asap only", a proposal),
  M47 (balloons' watts in default Firefox: nothing invisible holds), the
  night's late tenth analysed (the star and 12 fps collisions; no invisible
  fix), report and About regenerated (r12; merged 1746aedd).
- **Tests:** typecheck clean; unit 6875 passed; full e2e 2414 passed, 3
  failed under load, all pass alone; the quiet-page Chromium case was
  headless Chromium starting the pulse late under load (spec made robust,
  da095065, 100 of 100 under load).
- **Note:** two early `git status` calls refreshed `/home/ole/MUME/.git/index`
  (a stat cache; no content); later checks used `--no-optional-locks`.
- **Outside the repo:** `~/.cache/webcockpit-latency/s98/`; branches
  `trial/98`, `trial/98b`, `trial/98q`, `bench/98-main`, `bench/98-feat`
  (never merge); worktrees under `.claude/worktrees/`. Nothing pushed;
  profile `balanced`.
- **Next:** the owner's test guide (stage file): eye check of the steps,
  the label "MUME Cockpit for the terminal", publishing, battery check,
  yes/no to the proposals; then the release session.

### 2026-12-07/08 (night, unattended): stage 99, text first while things move

- **Done:** M48/M48b/M48c (the start sky spun ~116 000 frames/s under
  `frame_rate` 0, 36–40 W; now a 60 Hz timer once it sees that: 13–19 W,
  3.5–4.6 W over default Firefox; ADR 0199, r14, r16; merged 17dc3261),
  M49 (balloon options measured with clips; keep the 60 Hz timer
  recommended; nothing built), M50 (the causes: Chromium's frames queue
  behind Wayland frame callbacks, Firefox's compositor keeps observing
  vsync), M51 (stepping in every browser: Chromium pulse 45–59 → 19–20 ms,
  fight 44 → 21; default Firefox pulse 30 → 25; ADR 0198, r13, r15; merged
  95dc9173), M52 (`gfx.vsync.compositor.unobserve-count` 0 as a Firefox tip,
  r18), M53 (inventory), M54 (powwow, the owner's addition: 1.7 / 1.9 ms,
  the fastest client; r17), report and About regenerated (About five
  sentences, no chart; r19; merged 9b1939a3), cleanup of stages 93–98
  (17 `archive/*` tags, 31 branches removed).
- **Incident:** the glass recorder degraded Hyprland even with one fixed box
  (M49: idle 10 %); cured at 23:03 and again after M48b (03:44). M49's
  second block's evenness is void.
- **Tests:** typecheck clean; unit 6902 passed; full e2e 2416 passed, 4
  failed under load, all pass alone (3 of 3).
- **Note:** `cac5dd2a` had overwritten `commit-bench.mjs` with an older copy
  (the M42 options lost); restored on main (204d62d3).
- **Outside the repo:** `~/.cache/webcockpit-latency/s99/` (dumps, dists,
  powwow build); branches `trial/99`, `trial/99b`, `bench/99-*`,
  `bench/99b`, `bench/99s-*` kept (cited; never merge). Nothing pushed;
  profile `balanced`.
- **Next:** the owner's test guide (stage file): the eye check of the steps
  in default Firefox and Chromium, the balloon choice, publishing; then the
  release session.

### 2026-12-08 — Stage 100, the last latency pass (unattended)

- **Built and merged:** the Statistics slide-ins in 20 Hz steps in Blink
  only (ADR 0200; M55b: Chromium 29.2 → 15.2 ms, slow tenth 47 → 35;
  Gecko level); the resting vignette at 3 Hz in Gecko with a real step
  (ADR 0201; M56b: default Firefox 18.2 → 14.2 ms, −3.8 W; instant paint
  level, −3.8 W).
- **Measured, not built:** the Statistics list's scrollbar (M58: hiding it
  costs 1.7–2.5 ms), fog at 4 Hz (watts only), the sleeping vignette
  (visible); `unobserve-count` 0 on top of `frame_rate` 0 level (M57).
- **Inventory:** 66 movers (`notes/research/latency/movers-100.md`); review
  of stages 93–99 (r22) with its invisible fixes on main.
- **About and report:** rewritten and regenerated (r27), screenshots in the
  stage file.
- **Tests:** typecheck clean; unit 6927 passed; full e2e 2414 passed, 6
  failed under load, all pass alone (10 of 10); screenshots restored.
- **Cleanup:** stage 100's tools on main (7ff9bd6f); 7 `archive/*-100*`
  tags, 10 branches and worktrees removed. Nothing pushed; profile
  `balanced`.
- **Next:** the owner's test guide and the six proposals (stage file).
- **Owner feedback (same day):** slide steps and About OK; remove the
  resting and sleeping vignette (stun, blood, heartbeat stay); step the six
  endless animations; leftovers as recommended; proposals 1, 2 and 4 no;
  clouds flicker in Firefox (brightness). Stage 100 Done; stage 101
  planned (`docs/stages/101-what-the-owner-saw.md`).

### 2026-12-08/09 — Stage 101, what the owner saw (unattended)

- **Built and merged:** the resting and sleeping vignette removed (ADR
  0202; M60: Firefox sleep 18.4 → 12.0 ms, −6 W; rest 14.4 → 11.8, −2.2 W;
  Chromium rest 15.6 → 13.4; stun/blood/heartbeat byte-identical); the six
  endless animations on 20 Hz steps (ADR 0203; M61: 29–55 → 3–15 W each
  under `frame_rate` 0, Playwright's Firefox); the `__wcQuiet` leftovers
  dropped; the owner's addition: the wordmark sheen stepped (ADR 0204,
  M62) and the start sky's timer engaging under rain/snow (ADR 0199
  addendum, M63: 53.7 → 18.1 W).
- **Not reproduced:** the cloud flicker in Firefox, four rounds (his
  profile, zoom 2.4, dev server, changing weather, rest/sleep, canvas
  backends, sun turn; r30); nothing built; the test guide asks for his
  exact state or a phone video.
- **Report** regenerated (r34), About unchanged; screenshots in the stage file.
- **Tests:** tsc clean; unit 6970 passed; full e2e 2421 passed, 6 failed
  under load, all pass alone; screenshots restored.
- **Incidents:** one M60 run beside a goal-1 Firefox (excluded, r29 F2);
  the runners now carry a foreign-load guard.
- **Cleanup:** tools on main; 5 `archive/*-101*` tags; 14 branches and 12
  worktrees removed. Nothing pushed; profile `balanced`.
- **Next:** the owner's test guide and three proposals (stage file).

### 2026-12-09 — Stage 101, the owner's additions (unattended, ~8 h)

- **About** in the owner's calmer wording, the report consistent (r35, F1–F3, F5, F6 applied); merged 1a333f5b.
- **The demos:** the weather already drew by the rules; the caption's progress bar did not. It is now on the 20 Hz steps (ADR 0205, M64: the whole demo 52.5 → 18.6 W under `frame_rate` 0; r36); merged ff42dea1.
- **The account mark:** the cost was Firefox redrawing every glass blur on each step, not the dot. A page under a dialog's veil now loses its blur (ADR 0206, M65: 6.20 → 4.96 W, CPU 31 → 21 %; r37); merged 2af6c311.
- **Incident:** the account-mark agent stalled 12:17–15:28, waiting for a job that had ended; woken by the coordinator.
- **Tests:** typecheck clean; unit 6978 passed. Full e2e: 2421 passed, 8 failed under load; 7 passed alone, `keymanager:469` failed once alone, then passed 5 times (flaky hover). Screenshots restored.
- **Cleanup:** 3 merged branches and worktrees removed. Nothing pushed; profile `balanced`.
- **Proposal 4 built** on the owner's word: the account mark is a still gold dot (ADR 0203 addendum, M66: the dialog 4.57 → 3.24 W under `frame_rate` 0, equal to no mark); merged aa5da4fc; the report's endless item says so. Typecheck, unit 6978, touched e2e 41 passed (one flake on the first run, all pass rerun).
- **Next:** the owner's test guide (stage file: both guides).

### 2026-12-09/10 — Stage 102, the release review (paused 20:10–03:03 for the owner's token allowance)

- **Reviewed** v0.31.6..main with six read-only reviewers: no regression in function in Firefox or Chromium; the whole is one principle in about five mechanisms.
- **Fixed and merged (invisible):** a regex lookbehind on the boot path (Safari before 16.4 would not start), the weather's page path falling back after a failed copy, `ready` after the first frame, the map's draw errors, the bar clock's stuck hover, a guard test for endless CSS animations, dead About code, ADR 0206's status.
- **The report and About corrected** on the owner's word (ADR 0192 addendum); his word on ADR 0197's 5 ms recorded.
- **M67**, the first series of the release against main (30 runs, none invalid): Firefox default page 21.0 → 16.6 ms, after a typed command 25.0 → 23.0, Chromium with a pulsing timer 59.4 → 22.4, Chromium still page level; the trial without the page path outside Gecko a hint only.
- **Tests:** typecheck clean; unit 6990 passed; full e2e 2423 passed, 6 failed, five pass alone; the phone's lens test was a real timing race since ADR 0190, fixed in the test (83056f3a).
- **Open for the owner** (stage file): the s3 trial, a sentence for the default page's 16.6 ms, the `frame_rate` 0 dependence, four things built without his word, one laptop, the lens hold under a stall; the iPhone test guide; the release checklist.
- **Cleanup:** merged branches and worktrees removed; `trial/102-s3` kept; eight stage 99 worktrees left for the owner. Nothing pushed, nothing published; profile `balanced`.

### 2026-12-10 — Stage 102, part two: the page path Gecko-only, 0.32.0, M69 and the report from it

- **The owner's words:** the s3 trial into this release; nothing in the report that is not the final product; a full re-run, the tip and the Statistics slide-ins measured again, rest and sleep figures struck; version 0.32.0.
- **Built:** `weatherPagePath()` true only for Gecko (ADR 0195 addendum, e509ae8a); M68 (Chromium, six a side): median level, slow tenth 24.8 → 22.2.
- **M69** (main 73b99cf5, 334 runs, none left out, fe08c8e1): instant paint level with tt++ in the typical reply, steadier in the slowest tenth only with the weather off; Firefox as installed ahead of Chromium only for weather-off text on its own; the tip a clear gain under a night sky, uncertain under a day; no start-page watt claim.
- **The report and About** rebuilt from M69 alone (`facts-102.json`, ADR 0192 addendum): old series, pinned skies, balloons, endless movers, trials and old dates struck; "How we measured" says no figure holds the link to the game (the owner's question).
- **Tests:** typecheck clean; unit 6992; full e2e 2425 passed, 4 failed at five workers, all pass alone 3 of 3.
- **Next:** the owner reads the new sentences and tests on an iPhone; then push `main`, a fresh build, restart 5173. Nothing pushed, nothing published.
- **Cleanup:** this session's worktrees and branches removed; eight stage 99 worktrees left for the owner.
- **Later the same day:** staging from the branch `staging-0.32.0` (the first build failed on `weather-body-golden`, whose full-precision logs differ on GitHub's runner; now nine significant digits, fa39c0bf); the owner's iPad test: all good; on his word About's Response time moved below Account and settings and lost the Statistics clause (3bb011fc); **0.32.0 released** by tag on his word.
- **After the release:** `test:prod` against the live site 36 passed; the staging branch removed; the eight stage 99 worktrees removed on the owner's word, their branches kept.

### 2026-12-10/11 — Stage 103, MMapper's own client measured

- **The owner's word:** measure MMapper's built-in client; a bar on the latency page's chart, nothing on About.
- **Built:** bench mode `mmclient` (native Wayland, the Client Panel's Play clicked through a virtual pointer, `wlclick.c`), `series-103-m70.sh`, `m70-numbers.mjs` (e570e8d6, 2bdefcb6, b946acfe).
- **M70** (23:07–23:51, 32 runs, none left out): MMapper's client 2.6 / 3.0 ms (typed 2.8 / 3.5) on performance, 6.3 / 7.9 (8.5 / 10.4) on balanced; tt++ through MMapper within 0.2 ms of M69 in every cell.
- **The report:** the bar second on both charts, footnote ⁵, ADR 0192 addendum (64c79c5a); About unchanged.
- **Found:** the owner's Hyprland rule pins MMapper, so its window was on screen over the terminals in M69 too, not "hidden" as the bench and the page said; the page corrected, no figure changed.
- **Release:** on the owner's word the caption names MMapper's client on balanced; **0.32.1 released** by tag, deploy green, `test:prod` 36 passed (49016fe8).
- **Next:** nothing open from this stage.


### 2026-12-12 — Stage 104, the character's sex from GMCP

- **The owner's word:** MUME now sends `sex` in Char.StatusVars (his runlog of Rasta); use it and remove the login probe; no release yet, more sessions of other changes follow.
- **Built:** a StatusVars `sex` sets `game.sex` at once and wins over the memory, a typed `info` line and the record's seed (kept as fallbacks for old logs); one before Char.Name, or naming another character, waits for that Char.Name. The three hidden `info`s at login, the filter's `'sex'` kind and the memory's `unknown` are gone; the login poll is unchanged (ADR 0207, ADR 0166 addendum 49).
- **Tests:** typecheck clean; unit 6989 passed; `character-card.spec.ts` 64 passed (a synthetic log `tests/fixtures/sex-gmcp.log`). Full e2e not run.
- **Commits:** 392e246e, 434ddf34, 75bdab78, 0ab29672, and this entry.
- **The owner's test:** points 1–4 verified on the dev server; stage closed.
- **Next:** the owner's other changes in new sessions; then a release. Nothing pushed, nothing released.

### 2026-12-12 — Stage 23, remote editing (resumed)

- **The owner's word:** after MUME's news of 2026-10-16 (characters outside Latin-1), resume the parked stage 23 and build it in this session.
- **Plan:** rewritten against MUME's current help page (`allowed-ranges` in Edit, `max-size` in bytes, no Latin-1 rule); the separate probe dropped, the owner's live test settles the facts (ADR 0208).
- **Built** (one agent in a worktree, merged): privacy (runs, scripts, replay markers), the session service, the edit and view panes (CodeMirror, 79-column guide, allowed ranges, byte count, justify, quote, plain quotes, Esc flow, disconnect with copy/download), `#help editing`, the script manual, About. Phone: over the game text, not a tab (addendum, the owner decides).
- **Tests:** typecheck clean; unit 7016 passed; e2e `remote-edit`, `phone-remote-edit`, `about`, `help` 25 passed. Full e2e not run.
- **Commits:** 035f2968, 9ea6754f..d781e684, merge 29f31da5, and this entry.
- **Next:** the owner's live test (test guide in the stage file); then a release. Nothing pushed, nothing released.
- **Owner's feedback (same session):** the editor gets a floating pane's Colour/Border/Background buttons (one look per kind, `remote/edit` and `remote/view` in `Settings.panes`), and the TUI buttons become a footer strip in the theme's look (ADR 0208 addendum 2). Merged; unit 7017 passed, e2e remote-edit, phone, pane-buttons, script-panes 51 passed.
- **Then:** the 79-column guide removed at the owner's word, overflow past column 79 still shaded (ADR 0208 addendum 3, 6443a4f1).
- **The owner's test:** mail and board posts sent and read, disconnect: good ("feels and looks good"). Phone, two edits at once, replay markers not tested; he comes back if something is off. Stage closed.
- **Next:** a release when the owner wants one (stages 104 and 23 wait in `main`). Nothing pushed, nothing released.

### 2026-12-12 — Fix outside the stages: dead-key macros on Windows

- **The owner's report:** bound `´ ¨ '` work on Windows but their character lands in the line afterwards; not on Linux.
- **Cause:** on Windows the dead state lives in the OS (no composition in the browser), `preventDefault` does not clear it, so the accent comes with the next character key.
- **Fix:** after a consumed dead key with no composition, the next character key is typed by the input line without the accent (ADR 0026 addendum 2026-12-12).
- **Tests:** typecheck clean; unit 7023 passed; e2e dead-key test (both browsers) passed. A real Windows keyboard is untested.
- **Commits:** a5196b67 and this entry.
- **Release (the owner's word, untested on Windows):** full e2e 2445 passed, 5 failed at five workers; four pass alone, `phone-own-keyboard-editors.spec.ts:218` (script editor, Tab completion) is flaky 2–4 of 6 alone and equally at v0.32.1, so not a regression. `build:site` 36 passed; **0.33.0 released** by tag (f365c53b), deploy green, `test:prod` 36 passed. Stages 104 and 23 and this fix are in it.
- **Next:** the owner's 5173 dev server needs a restart; the owner tells if dead keys still leak on Windows.
- **Then:** the flaky test's cause: CodeMirror ignores Tab for 75 ms after the list opens (`interactionDelay`); the test waits 150 ms at both completions (4ef94b41), the file 48 of 48 over three repeats. Test only, no release needed.

### 2026-12-12 — Fix outside the stages: the phone's keyboard in the remote editor

- **The owner's report:** on the phone and the iPad the remote editor got a caret, but our keyboard typed in the command line.
- **Cause:** the game layout's keyboard took only plain inputs in panes as fields; a CodeMirror buffer never was one. The pages' keyboard already had editor support.
- **Fix:** the editor target is shared by both mounts (`keyboard-fields.ts`). A tap in the remote editor opens the keyboard for it, and closing the editor gives the keys back to the line. The history arrows move the caret up and down there, and nothing is typed while the Esc question is up (ADR 0208 addendum 4).
- **Tests:** unit 7026 passed; e2e `phone-remote-edit` (phone, tablet size, retarget) plus all phone own-keyboard specs 148 passed; desktop remote-edit 16 passed. Not tried on a real phone or iPad.
- **Commits:** 1f2ce368, a664e2e1, 5e709809, 819c619f, 1bd3c95d and this entry. Not released.
- **Open:** the game keyboard has no Esc/Tab or left/right keys in the editor (Cancel is the footer button).
- **Then:** a test that taps between the line and the editor (1cef4542). **0.33.1 released** at the owner's word: full e2e 2451 passed, 3 failed at five workers (dock-grip Braid, start-sky-clock, quiet-page pulse: timing, all pass alone); `build:site` 36 passed; tag v0.33.1 (edde1797), deploy green, `test:prod` 36 passed.
- **The owner (2026-12-13):** works on the devices. Open (the owner's call if wanted): no Esc, Tab or left/right keys on the game keyboard in the editor.

### 2026-12-13 — Investigation outside the stages: duplicate locate hits

- **The owner's report:** with the key manager, every locate hit came twice (`locatel <name>` showed the owner's own character twice instead of storing the key).
- **Cause:** not the script. The owner's profile has `#action {^%1key: '%2'$} {#showme %0}` from the Cockpit khazdul profile. `#showme` runs the actions again, so the key manager catches each row twice. The bundled khazdul shipped this action in v0.1.7–v0.1.21 (221b15c0, removed in db28171f). Seeds are written once and never upgraded, so only users from those first days who use khazdul have it.
- **Decision (the owner):** no change to the script and no migration; the owner removes the action with `#unaction`.
- **Commits:** this entry only.

### 2026-12-16 — Stage 105, the admin page overhauled: audit, proposals, mockups

- **The owner's word:** a nicer, cleaner page that is easier to understand, inspired by the settings menu and the panes; an info box on every flag; an independent review; five mockups to pick from before any building. Free restructuring, a spread of styles, used for the state of the site and for reports, phone and desktop equally.
- **Audit** (an independent agent, code reading only): 41 findings, `notes/research/stage105-admin-audit.md`. Worst: a hidden run, comment or note cannot be restored from the page (A1), "Views a day" counts about double (A2); both checked again in the code.
- **Proposals** P1–P9 in the stage file. **Mockups:** Settings window, Cockpit, Inbox, Lantern, Calm, `notes/research/admin-mockups/`, <https://claude.ai/artifact/Hi7SJN4FGD5Eoty9U7tTRy>; every view opened at 1440, 390 and 360 px without errors or sideways scroll.
- **No code changed.** Nothing pushed.
- **Round 2 (2026-12-17):** the owner likes Calm's look, one side menu at the left, things unfolding in place and the phone's bottom bar; not Inbox's menu + list + detail. Three new mockups (6 Sidomeny, 7 Fällbara boxar, 8 Tavla), same link, tested as round 1.
- **Decided:** the free-plan table gets Cloudflare's own figures (a read-only token, asked for at the build) with a warning at 80 %; Beats goes; Replay only when not zero; no 24 h range on daily graphs.
- **The pick (2026-12-17):** 6, with 8's narrow icon menu and its board as the overview (ADR 0209).
- **Done since:** the final drawing `m9.html` (same link); the Worker part on branch `stage105-worker` (18e288cb..3cc93590, worktree `../webcockpit-stage105-worker`), not merged: typecheck clean, unit and worker 7053 passed.
- **The page built (2026-12-17, task G):** branch `stage105-page` (worktree `../webcockpit-stage105-page`, from `stage105-worker` with `main` merged), not merged, not deployed. Typecheck clean; unit 6545, worker 506; `admin-page.spec` 20 of 20 (Firefox, Chromium, desktop and 360 px). The full e2e was not run.
- **Documents:** spec §7.9 rewritten; the notes that `gallery` and `runes` are off in production corrected; ADR 0157 points to 0209.
- **The review (2026-12-17):** 0 must-fix, 5 should-fix, 10 minor; all fixed but M9 (accepted), see the stage file. A visible overview reads about 144,000 database rows in eight hours, before 6.1 million. Typecheck clean; unit and worker 7061 passed; `admin-page.spec` 24 of 24, now with the images' and accounts' actions pressed.
- **Full e2e** at five workers: 2475 passed, 3 failed under load (keymanager:469, script-code-editor:312, start-sky-clock:37, all Firefox), 12 of 12 alone.
- **Merged and on staging** (b3c05562, deploy run 49951380322, migration 0012 applied, the owner's go-ahead): `/admin` behind Access, `test:prod` 36 passed against staging. Both branches merged, their worktrees removed.
- **The owner's first look on staging:** good, after a brief test; Cloudflare's real figures come in. Fixed after it: the File storage bar out of line; a test that failed 1 in 15 as its page got shorter (the page itself was right).
- **Released as 0.34.0** (tag `v0.34.0`, deploy run 50057177872, migration 0012 applied in production) on the owner's word: `test:prod` 36 passed against mumecockpit.com, `/admin` behind Access.
- **Production seen by the owner:** `/admin` shows its real data. Cloudflare first refused the token there; the owner put the production secrets in again (no new version) and the figures come in. Hide and Show again were not tried by the owner.
- **Next:** what the owner finds in use. 5173 needs a restart.

### 2026-12-20 — Fix outside the stages: the level needs XP and TP

- **The owner's report:** a downloaded runlog (Riekor) said level 28; the character is level 26.
- **Cause:** the level was taken from XP alone. MUME gives a level only with both its XP and its TP; Riekor has level 28's XP and level 26's TP ("You need 0 exp. points and 1,908 travel points").
- **Fix (ADR 0210):** `levelOf(xp, tp, race)`, the lower of the two (the TP caps only when the race is known, for the trolls' tenth); used by the Character pane (bars too), the run events (`level_up` when the TP arrives), Statistics and the character record. Checked against the 12 characters in the owner's runlogs.
- **Not changed:** runs already stored keep the level written then.
- **Tests:** typecheck clean; unit 6561 passed. The demo runs' invented TP made realistic and the backup regenerated, with the view of stage 6 now frozen in the generator (today's defaults broke 13 player tests). Full e2e at five workers before that last change: 2464 passed, 14 failed (13 from the regenerated view, phone-share-link among them; keymanager:469 and start-sky-clock:37 under load); after it the eleven files concerned: 159 passed, start-sky-clock:37 failed under load and passes alone.
- **Released as 0.34.1** on the owner's word ("publicera", 2026-12-20): `build:site` 36 passed; tag `v0.34.1` (6b417fd0), deploy run 50666408765 green; `/release.json` on mumecockpit.com says 0.34.1; `test:prod` against it 35 passed, `site-root.spec:31` (Chromium) failed once and passes alone (8 of 8). The full e2e was not run again after the generator's frozen view.
- **Commits:** 6e3dc316 (the fix), 6b417fd0 (the release).
- **Full e2e on the released code** (0.34.1, five workers, on battery, 51 min): 2461 passed, 17 failed under load in twelve files (account-page, account-pages, chrome, looks-bear, looks-map-tokens, looks-shared, map-tilesets, menu-sub-morph, pane-buttons, player:148, script-manual, start-sky-clock); those twelve files alone at two workers: 222 passed, none failed.
- **Next:** what the owner finds in use. 5173 needs a restart.

### 2026-12-22 — Investigation outside the stages: Firefox painting without end at `layout.frame_rate` 0

- **The owner's report:** Firefox at 240-290 % CPU and 42-49 W with WebCockpit still and the weather off.
- **Result:** not reproduced, no trigger known. The system's Firefox 161 in a clean profile is quiet at 0 on its own and with WebCockpit connected and still, after each change that could be measured. A leftover animation in Firefox's compositor gives the same kind of load (made by hand: about 240 %, 47-50 W) and goes on when the pref is set to -1 without a restart; that it was the owner's case is not proven, and the thread shares differ.
- **Also found:** Enter MUME's 6.3 s transition costs about 60 W at 0, then ends.
- **Not tested** (95 C limit): balloons, a restored session with WebCockpit in front, a long session. No extensions, no real profile.
- **Parked (owner, 2026-12-22):** perhaps a single event; taken up again if it comes back. Then, before closing or restarting Firefox: record a profile, steps 1 and 2 in `notes/research/firefox-spin/README.md`.
- **Open, not decided:** a warning in the latency report, stepping the transition. A Bugzilla draft is in the README (not sent).
- **No product code changed.** Tools: `notes/research/firefox-spin/`.

### 2026-12-22 — The native client (merged into `main`, not pushed)

- A desktop client for the owner's machine, in `native/` with its own `progress.md`. Nothing in `src/` is changed.
- Official latency, same series as powwow: 1.61 ms against 1.66 (text), 1.15 against 1.10 (reply). The bench has a `native` mode (`series-native-p1.sh`).

### 2026-12-23 — Fixes outside the stages, found with the native client (released as 0.34.2)

- Runs played on a saved session were not saved unless the game ended with
  Exit: saved at every run's end and at the sweep now (ADR 0212).
- A cut to the last line in Share hid what was played later that evening: it
  ends where the log ended (ADR 0213; the owner's report).
- Scripts: game values go into Lua only when a script that can see them runs
  (ADR 0211, `gmcp-lazy`, the owner's yes).
- The HP arc in a one-line Group row; the Gear's help on own images.
- Unit 7096 passed; full e2e 2474 passed,
  4 failed and passed alone; 81 of what changed after that passed.
- Sync: an item marked as a newer client's asks for no update once the client
  knows that it is not (the desktop app stood at "update the client").
- **Released as 0.34.2** on the owner's word: `build:site` green (unit 7097),
  sync-worker 14, 94 e2e of sync and what changed, alone; tag `v0.34.2`
  (7e23cb3a), deploy run 51295117569 green; `/release.json` says 0.34.2;
  `test:prod` 33 passed, three of `update-notice` timed out at the page load
  under load and passed alone, twice.
- Do not run `build:site` beside e2e: its smoke test empties `test-results/`,
  where e2e keeps its storage state.

### 2026-12-23 — 0.34.3 released

- `?share=<session>` on the start page opens that session's Share (the desktop app's button). A
  session is renewed by its first request of a day, so "last seen" on the admin page names the
  right one (ADR 0145 addendum).
- Checked: unit 7097, worker 511, sync-worker 14, e2e 2479 passed and 3 failed; two passed alone.
  The third is unsteady before this release too (`keymanager.spec.ts:469` in Firefox: 1 of 8 on
  v0.34.2; the pointer's hover is lost). The live site: 36 passed, and the new link by hand.

### 2026-12-23 — Stage 106, the desktop app on the site — 0.35.0 released

- "Also on your desktop" with three marks at the top right of the start page (7a, the owner's pick after four rounds of
  mockups), `/windows` and `/mac` with a drawn picture per step, a README of 390 words with the pictures in `docs/screenshots.md`.
- `native-release.yml` puts each system's file on `native-latest` under a name without a version (ADR 0214); not run yet.
- Checked: unit 7106, sync-worker 14, e2e 2489 passed and 3 failed under load (`start-sky-clock:37`, `phone-map:760`,
  `phone-community-page:139`): the first two passed 4 of 4 alone; the third failed once more in 4, then passed 56 of 56, as on
  0.34.3. The live site: 40 passed, and D, both pages and both downloads by hand.
- 0.1.0's setup, `.dmg` and AppImage lie on `native-latest` (on the owner's word): the download buttons work.
- Next: the dialogs' words beside a real Windows and a real Mac; at 0.1.1, look that `native-latest` got its files.

### 2026-12-24 — Stage 107, the desktop app's response time — 0.35.1 released

- About's Response time and `/latency` tell of the desktop app 0.1.0, first on both charts. Instant paint and the other Firefox
  setting are gone from both (the owner): the app for the fastest client, else the browser as it is. ADR 0215.
- Measured: M71 (the app, powwow, tt++; 132 runs) and M72 (Firefox and Chromium at 0.35.0; 128 runs). The app is level with powwow in
  every state, weather and panes on; 0.9 to 1.5 ms typically on performance. Linux only.
- Checked: typecheck, unit 7104 passed and 2 whose expected words were old (mended, pass), e2e 2489 passed and 3 failed under load
  (`looks-own:84`, `start-sky-clock:37`, `quiet-page:136`), all 32 of 32 alone.
- Released on the owner's word; the live site: 40 passed, the report and its pictures as built.
- Next: the owner posts the text to the community (drafted 2026-12-24).

### 2026-12-26 — Stage 108, the desktop app on the admin page (branch `web/admin-desktop`)

- The Worker knows the app by the `User-Agent` every release has sent, so 0.1.0 to 0.1.2 are counted as the app as soon as the site
  is released; no app has to be. Migration 0013 adds one column. ADR 0216.
- `/admin` shows the app's part of online, devices, new devices, play time and versions, and which accounts are logged in in it. Days
  from before stay as they were counted. The privacy page says how the app is known.
- The app: its account's list of devices said Linux on every system; mended for the next version.
- Checked: typecheck; unit and worker 7109 passed, 4 failed under load (timing), all pass alone; the admin, About, privacy, looks and
  watch e2e in both browsers; native 224, Rust 73, the scenes; three real builds of the app against a local service. Not the full e2e.
- Next: the owner looks (test guide in the stage file), merge, release the site. Open: count the app's system or not.

### 2026-12-26 — Stage 108 — 0.36.0 released

- On the owner's word, with the new privacy words. `v0.36.0` = `988a1549`; the deploy applied migration 0013. The app's last three
  commits went to GitHub with it; no new app release.
- Checked: typecheck, unit 7115, native 685, sync-worker 14; the full e2e 2473 passed and 19 failed while two other sessions
  rendered and tested on the machine: 18 passed on the first rerun, `start-sky-clock:37` then 24 of 24 on a quiet machine. The
  live site: 40 passed. Staging was not used.
- Next: the owner looks at `/admin` (test guide in the stage file). Open: count the app's system, show download numbers.

### 2026-12-26 — Stage 109, sessions 1 and 2: three weather switches, the shared map core

- The owner answered the plan's questions 2, 4, 5 and 6 (stage file, "Answers").
- Session 1 (ADR 0217): Weather, Character effects and Balloons stand by themselves, marked by `weather.apart`; no new settings version. Sky off
  draws no night gradient any more. The app leaves its record unmarked until session 7.
- Session 2: the search, the guide, following, the room's facts, signs, pins and the drawn way moved from `native/core/` to `src/map/`; nothing
  seen in either client, the web's bundles the same size, the app's scenes on Linux the same to the pixel.
- Checked with 0.36.0 merged in: types; unit and worker 7169 passed; native 647 of 648 (`characters-page` "hears of a pull" once under load, then
  8 of 8 alone); e2e of weather, docks, settings and map: 354 passed and 7 failed under load, all pass on a quiet machine. The full e2e not run.
  Windows and macOS are first built when `main` is pushed (`native.yml`).
- Next: session 3 (box, pictures for the owner) and 6a's checks; then 4.

### 2026-12-26 — Stage 109, session 6a: the kind `mapNotes`

- The player's own notes on rooms as one item of the account, merged by note (ADR 0220, with four departures from the plan); database version 13,
  no migration of the account service. Nothing is seen before 6b. Deleting the account leaves the notes on the device (the owner).
- **An app built from `main` puts its folder at database 13: 0.2.0 cannot save there afterwards.** Use `--dir` until the next app release.
- Checked: unit and worker 7214 passed, native 648; e2e of cloud, sync, account and admin 285 of 285; sync-worker 14 (two after a spec's
  folder was mended); 0.35.1's and 0.2.0's code leave the item unread and untouched.
- For the release: site and worker together, the app after them.

### 2026-12-26 — Stage 109, session 3: the room's box and the home button

- A press on a room opens its box, hovering is gone; a home button when the view stands elsewhere (ADR 0218). The guide runs in the web's map
  worker, which grew from 102.8 to 129.6 kB (36.8 to 46.6 gzip). Its `unmark` is `unseek`: in the app a script's own `unmark` works again (since 0.2.0 it did not).
- Checked: native 649; e2e of map, player, phone and settings 227 passed; the app's scenes on Linux the same. Touch only simulated.
- The owner approved the box's look from the pictures, with the area's name in it. Next: session 4.

### 2026-12-26 — Stage 109, session 4: names at the edge, and following

- Who in the group is outside the picture has a plate at the map's edge; a press on it, or on the name in the Group pane, takes the map there and it
  follows them (ADR 0218, addendum; the table of cases is in the stage file). Lenses and saved runs are as before. The box's text fades where there is more.
- Checked: unit and worker 7224; native 649 (nine files timed out beside another suite, all pass alone); e2e of map, group, phone and player 356 passed, one
  fault in a new test mended; the app's scenes on Linux the same.
- Not tried: a real group in MUME, a real tablet, Safari. In a very small docked map with ten in the group the plates cover much.
- Next: session 5a (search), then 5b (the way). The owner is asked whether 1 to 4 are released before that.
