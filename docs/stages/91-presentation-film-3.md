# Stage 91 — Presentation film 3

Status: **Done** (2026-12-03, round 11 is the film; the 4K file goes to YouTube).

## Goal

A new general presentation film of the whole client at 0.31, on film 2's
model (stage 70): the same music ("Sunset Plains") and the same length
(5:29.67). The panes come in through Default instead of one by one; the
dock's looks are shown (Iron, Braid, Light, ending on Iron · Blue · Glass);
one balloon after the first wolf; the phone's Character, Group and Comm;
the Characters page instead of Create account; Community as an overview
instead of the Hall of Fame publish. Manuscript: `video/manuscript-3.md`.
Pipeline: ADR 0133, `video/README.md`.

## Owner decisions (2026-12-01)

- Default from the Panes popup; no per-pane introductions.
- The dock shown first as Iron · Plain · Glass; Braid and Light shown
  briefly; it lands on Iron · Blue · Glass.
- No font list in Settings. Balloons switched on under Weather effects;
  one balloon after the first wolf, followed for a while before the
  devices. None on the tablet or the phone.
- The phone: Character pulled down (~5 rows), swipe to Group, Character
  away, Comm up (~5 rows) and dragged taller, a few chats, Comm closed.
- History's replay about 7–8 s. Spotlights removed.
- The account as a caption only; logged in from the start.
- Characters: Gittan plus four invented characters of mixed races.
- Scripts: the window only shown under a caption; no Mercenaries, no
  settings, no script pane.
- The run's own pony enters Group when Gittan groups it after logging
  in (Group's NPCs: All, not only labelled); Group holds her, the pony
  and the mercenary through the wolves.
- Comm's talkers have tokens: Eilwen (Elf, woman), Hamlin (Hobbit,
  man), Thyra (Dwarf, woman).
- Community as an overview; no export editor or Hall of Fame publish.

## Plan (2026-12-01, the manuscript approved as draft 5)

Pipeline: ADR 0133 and `video/README.md`. Film 3 is built from film 2's
code, kept beside it (film 2's scenes, composition and takes stay as they
are, for reference):

- **Takes.** `film3-a` (acts 0–3: night, Bree and the dock, the wilds,
  the wolves with the balloon; from film2-a), the device takes on 0.31
  (`film3-tablet`, `film3-phone`; the phone's new pane sequence), and
  `film3-b` (acts 5–8: Profile, Scripts shown, History, Characters,
  Community, dawn; from film2-b).
- **State.** `record/lib/film-state.ts` (or a film-3 variant): a new
  profile (stage 87's Default after Panes → Default), Group's NPCs All,
  logged in from the start with the film's fake account, the Characters
  records (Gittan plus Durgin, Linnadhel, Tobold, Grubnak) and the Comm
  talkers' looks (Eilwen, Hamlin, Thyra) in the cloud fakes, balloons off
  until switched on on camera.
- **Composition.** `Film3` in `src/compositions/`, registered in
  `src/Root.tsx`, the music laid under once; the film ends with it.
- **Rounds.** Each round first as a **preview** (as the Character film's
  rounds 2–3): the takes at `--mode intel-0.6-png` (or the fastest mode
  that keeps the timing), the composition at `--scale=0.5`, H.264
  960×540, yuv420p, AAC, faststart, copied to
  `~/Downloads/film3-rN-preview.mp4` with a contact sheet. The full
  quality takes, the master and 4K only after the owner approves a
  preview.

## Tasks

- [x] Manuscript drafts 2–5 (`video/manuscript-3.md`).
- [x] Owner's approval of draft 5 (2026-12-01).
- [x] Round 1 preview (2026-12-01): `~/Downloads/film3-r1-preview.mp4`.
- [x] Staged characters in the cloud fakes; logged-in start.
- [x] Takes: Bree and the dock, the wilds, the wolves with the balloon (preview quality).
- [x] The device act on 0.31, with the phone's new pane sequence (preview quality).
- [x] Take B: Profile, Scripts, History, Characters, Community, dawn (preview quality).
- [x] Full cut, music, owner feedback rounds (rounds 1–5).
- [x] Master and 4K (2026-12-01).

## Round 1 (preview, 2026-12-01)

The owner's review copy: `/home/ole/Downloads/film3-r1-preview.mp4`
(960×540 H.264, yuv420p, AAC, faststart, 5:29.67). The takes `film3-a`,
`film3-tablet`, `film3-phone` and `film3-b` at `--mode intel-0.6-png`,
`Film3` rendered at `--scale=0.5`. Timing and story are the cut's; only
the sharpness is not. Code: `video/record/scenes/film3-*.ts`,
`video/record/lib/film3-state.ts`, `film3-cloud.ts`,
`video/src/compositions/Film3.tsx`, `DEVICES3` in `video/src/devices.ts`;
ADR 0133 addendum of 2026-12-01.

| Film | Beat |
|---|---|
| 0:05.0 | Night start page, logged in; shooting star |
| 0:11.5 | Enter MUME; welcome, name, masked password |
| 0:22.7 | Gittan in Bree, no panes |
| 0:26.4 | Panes → Default: the dock comes in (Iron · Plain · Glass) |
| 0:27.4 | The pony led and grouped: it enters Group |
| 0:33.8 | Thyra on Public, Eilwen's tell in Comm (tokens) |
| 0:38.0 | Gittan answers in Comm's reply line; Eilwen twice |
| 0:52.6 | The mercenary joins Group |
| 1:00.0 | Settings: Weather effects on |
| 1:02.4 | Balloons on |
| 1:06.6 | Background Paper |
| 1:09.2 | Teal |
| 1:11.8 | Black |
| 1:15.4 | Rain, heavy rain |
| 1:19.2 | The strike |
| 1:22.8 | Map's Dock button: Braid |
| 1:25.4 | Light |
| 1:28.0 | Iron |
| 1:29.6 | Tint Blue: Iron · Blue · Glass |
| 1:32.0 | Out of the West Gate |
| 1:35.4 | Spells: stones on the Character card |
| 1:40.6 | The storm clears; the walk |
| 1:47.6 | The first wolf |
| 1:57.1 | The kill: the balloon rises, held about 6 s |
| 2:03.4 | `l`: the second wolf |
| 2:05.2 | Act 4: `k wolf`; wide view; the tablet picks up |
| 2:29.3 | The phone picks up |
| 2:32.1 | The walk into Bree on the compass |
| 2:37.6 | Strip opened on Character |
| 2:41.4 | Swipe to Group (pony, mercenary) |
| 2:45.2 | Strip closed |
| 2:46.8 | Comm opened |
| 2:48.8 | Comm dragged taller |
| 2:50.8 | Tells from Eilwen and Hamlin (tokens) |
| 2:55.2 | Eilwen's chat |
| 2:57.8 | Hamlin's chat |
| 3:00.6 | Comm closed |
| 3:01.8 | Back to the desktop (take B) |
| 3:12.5 | Profile: `fk` → `kill wolf` |
| 3:25.5 | Scripts window shown |
| 3:34.2 | Exit to the night start page |
| 3:42.3 | History: the Bree log player in the wolf fight (7.5 s) |
| 3:53.9 | The owner row under the account caption |
| 4:00.4 | Characters: five slips |
| 4:06.9 | Gittan's page |
| 4:30.2 | Community overview |
| 4:39.5 | A run's watch page (the morph), played |
| 4:47.4 | Back to Community, Back |
| 4:52.6 | Night start page; the dawn dissolves in |
| 5:16.5 | End card |
| 5:29.7 | End, with the music |

### Deviations from the manuscript

- **The phone's Comm opens at the top, not from below.** In 0.31 Comm
  opens from its lens key, under the strip; nothing is pulled up from the
  bottom. It opens at 8 rows, set off camera. Its least is about 7 rows,
  so "about 5" is not possible. Its band is then dragged down to make it
  taller. The strip is not pulled down either: it opens on Character from
  the panes key, at 10 rows set off camera. The same key puts Character
  away.
- **Group lists the pony and the mercenary**, not Gittan herself: Group
  shows the others, and Gittan is on the Character card.
- **The phone's tells arrive while Comm is open.** Film 2 had them during
  the walk; this way the tokens are seen as the tells come in.
- **The times run early** against the manuscript's grid. Act 4 starts at
  2:05 (not 2:12), act 5 at 3:12 and Community at 4:30. The night start
  page is back at 4:53, so the night page and the dawn under the end card
  hold for about 35 s. Round 2 should rebalance this: longer holds on the
  dock looks, Characters and Community, or a slower act 1.
- **Gittan's page shows only what the client collected from the run**:
  level, XP and the last room. Age, belongings and rent are empty, because
  the run has no `info` and no rent. The page fits without scrolling, so
  the "calm pass" is a still.
- **The balloon is recorded in real time**, not frame-stepped, so it may
  step a little. At 0.6 scale it is small and low in the frame.
- **Comm's Says shows `You say 'open'`**, from the run's `sa open` at the
  gate.

### Test guide

Open `~/Downloads/film3-r1-preview.mp4` and check each act:

- Default brings in the dock, and the pony enters Group.
- Settings: weather on, balloons on, then the backgrounds.
- The dock's looks: Braid, Light, Iron, then the tint Blue.
- The balloon after the first wolf.
- The phone: Character, Group, then Comm with the tokens.
- Scripts is only shown.
- History.
- The account caption.
- Characters: five slips, then Gittan's page.
- Community and the watch page.
- The dawn.

Feedback wanted:

- The pace of each act. The film runs about 30 s early before the end
  card: where should it hold longer?
- The phone's Comm: it opens at the top; is its height right?
- The balloon's size and how long it is held.
- The captions' wording and timing.
- Anything that reads wrong.

## Owner feedback

### Owner feedback, round 1 (2026-12-01)

Captions:

1. Remove "One click gives you the standard dock."
2. "Your character, your group, the map and your conversations – each in
   a pane of its own." about 5 s later, top left, wrapped to about half
   its width.
3. In the game, every caption top left instead of bottom left, never over
   the dock.
4. Except from Profile and Scripts on, and for everything on the start
   menu to the end: those bottom left.
5. "Spells and their timers show on your character" becomes "Spells,
   buffs, debuffs and more are shown as runes on your character."

Dock looks:

6. Braid shown with the tint Grey, held 1–2 s, then back to Iron with the
   final setting. Never Light. The final dock is Iron · Grey · Glass.

Character card:

7. From about 1:40 the moves bar jumps up and down: keep it steady and
   real.
8. OB, DB, PB and ABS are missing on the desktop and on the phone: they
   must show. (Addendum: Gittan's real values from the owner's runs of
   2026-11-29, not staged ones.)

Balloon:

9. It stutters as it rises: it must be wholly smooth (frame-stepped,
   checked with `record/motion.ts`).

Phone:

10. Hamlin's tell shows a message icon first and then the portrait pops
    in: the token must be there from the start.

Profile:

11. `cl` = `cast 'lightning bolt'` instead of `fk` → `kill wolf`.

Start menu:

12. First the account caption (everything synced), then Characters.
13. Every character with full information: the slips' stats and every
    detail on Gittan's page (age, belongings, whereabouts, rent, timeline,
    notes, Base/Rerolled/Trained/Current). Gittan's are her real values;
    the four others staged.
14. On Gittan's page, choosing a portrait: open Portrait, try another,
    back to the one she had.
15. Then Runs from Gittan's page instead of History's replay (no run
    opened, no playback); the replay caption adapted.

Community:

16. The log player's text one size smaller; longer in the player: a click
    on the rail where something dies, and a few seconds more so the death
    is seen.

End and timing:

17. The end view (night → dawn) far too long; the end card reads "MUME
    Cockpit 0.31 / mumecockpit.com · Free and open source", up about
    5–7 s, then the film ends. The time freed gives the rest more room.
18. The film ends when the song ends, with a fade over the last second so
    the sound is at 0 on the last frame.

## Round 2 (preview, 2026-12-01)

The owner's review copy: `/home/ole/Downloads/film3-r2-preview.mp4`
(960×540 H.264, yuv420p, AAC, faststart, 5:29.67). It covers every item
of the owner's round 1. Manuscript draft 6; ADR 0133 addendum "film 3,
round 2".

| Film | Beat |
|---|---|
| 0:05.0 | Night start page, logged in; shooting star |
| 0:11.5 | Enter MUME; welcome, name, masked password |
| 0:22.7 | Gittan in Bree, no panes |
| 0:26.7 | Panes → Default: the dock comes in (Iron · Plain · Glass) |
| 0:27.4 | The pony led and grouped: it enters Group |
| 0:34.4 | Thyra on Public; Eilwen's tell in Comm |
| 0:39.0 | Answer in Comm's reply line; Eilwen twice |
| 0:54.6 | The mercenary joins Group |
| 1:02.8 | Settings: Weather effects on |
| 1:05.4 | Balloons on |
| 1:10.0 | Paper |
| 1:13.0 | Teal |
| 1:16.0 | Black |
| 1:19.4 | Rain, heavy rain |
| 1:23.4 | The strike |
| 1:27.4 | Dock: Braid |
| 1:28.2 | Tint Grey (held) |
| 1:30.0 | Iron: Iron · Grey · Glass |
| 1:33.4 | Out of the West Gate |
| 1:36.8 | Spells: runes on the card; OB/DB/PB/ABS with them |
| 1:44.5 | Cut to the stepped take: the walk |
| 1:49.5 | The first wolf |
| 1:58.5 | The kill: the balloon rises (stepped, smooth) |
| 2:04.3 | `l`: the second wolf |
| 2:06.1 | Act 4: `k wolf`, wide view; the tablet |
| 2:30.2 | The phone picks up |
| 2:33.0 | The walk into Bree |
| 2:38.5 | Strip on Character |
| 2:42.3 | Swipe to Group |
| 2:46.1 | Strip closed |
| 2:47.7 | Comm opened |
| 2:49.7 | Comm dragged taller |
| 2:51.7 | Tells: Eilwen, Hamlin (tokens at once) |
| 2:56.1 | Eilwen's chat |
| 2:58.7 | Hamlin's chat |
| 3:01.5 | Comm closed |
| 3:02.7 | Back to the desktop |
| 3:13.4 | Profile: `cl` → `cast 'lightning bolt'` |
| 3:28.5 | Scripts window shown |
| 3:37.3 | Exit |
| 3:40.8 | Owner row: the account caption |
| 3:48.5 | Characters: five slips |
| 3:57.0 | Gittan's page |
| 4:06.9 | Portrait: Library, another tried |
| 4:16.5 | Back: her own portrait |
| 4:20.5 | Runs: her sessions (none opened) |
| 4:38.1 | Community overview |
| 4:51.7 | Watch page (morph); text smaller |
| 4:58.3 | A death on the rail; plays on |
| 5:08.6 | Back to Community, Back |
| 5:13.8 | Night start page; dawn dissolves in |
| 5:23.2 | End card: MUME Cockpit 0.31 |
| 5:29.7 | End, with the song (fade over the last second) |

### How the feedback was met

- Captions: in the game, top left in two or three short lines, clear of
  the dock. From Profile on, bottom left. The Default caption is gone.
- Dock: Braid with the tint Grey, held about 2.6 s, then Iron. It ends Iron
  · Grey · Glass, in every later take too.
- Card: OB, DB, PB and ABS, the purse and the stats are Gittan's real
  values from her 2026-11-29 runs. They are applied through the dev hook,
  because the mock sends no XML prompts and so the client never polls.
  OB 50, DB 18, PB 60, ABS 38 hold until her spells; then DB 59 and ABS 70
  (her own values with shield and armour on). Moves stay at 93 of 93.
- Balloon: the walk, the wolf and the balloon are a frame-stepped take
  (`film3-balloon`) spliced in at the walk. `record/motion.ts` over the
  balloon's span (from it first showing to the end of the take): 60 new
  pictures a second, 0 repeated frames, the longest hold 33 ms.
- Phone: the talkers' looks are pre-cached, so Hamlin's token is there
  from his first tell.
- Profile: `cl` → `cast 'lightning bolt'`.
- Start menu: the account caption first, then Characters. The five slips
  are full; Gittan's page has her real age, stats, belongings, rent (The
  Crown of Arnor Inn, Fornost, 7g 14s a day) and a timeline. Then
  Portrait (Library, another portrait tried, Back), then Runs (her
  sessions listed, none opened). No History replay.
- Community: the player's text one size smaller (Medium); a click on a
  kill on the rail, then about 8 s of play.
- End: the night start page is back at 5:14 and dissolves to the dawn.
  The card reads "MUME Cockpit 0.31" and is up 6.5 s. Picture and sound
  fade over the last second, with the song.

### Deviations and open points

- **The end time.** The owner wrote "start the end view by 4:53 at the
  latest", but also "the film ends with the song", which ends at 5:29.67.
  Both cannot hold, so I kept the song's length, shortened the end view to
  about 15 s and gave the freed time to the holds before it. The end view
  therefore starts at 5:14, not 4:53.
- **The phone's Comm** still opens at the top, under the strip, as 0.31
  does.
- **The act 0 caption** still reads "Live demo of WebCockpit 0.31". Only
  the end card was renamed.
- **In the stepped stretch** the pointer is not drawn; it rests out of
  sight.
- **The film's alignment text for Gittan** is her `info` line ("must have
  been sent to Arda…"), not a single word.

### Test guide

Open `~/Downloads/film3-r2-preview.mp4` and check each round 1 item:

- caption places and wording;
- the dock's Braid and Grey, then Iron;
- the card's shields and moves from 1:40 on;
- the balloon after the first wolf (about 1:58);
- Hamlin's token;
- the Characters page and Gittan's page, Portrait and Runs;
- the player's death;
- the end.

Feedback wanted: whether the end and the pace feel right now, and
anything still off.

### Owner feedback, round 2 (2026-12-01)

1. The Discord link at Gittan's login does not look clickable: it must
   be a link, as MUME sends it in XML mode (stage 90, ADR 0187).
2. Her spells (armour, shield, invis) do not show as runes on the
   Character card: they must, each as it lands.
3. Remove the dock's looks entirely (the Dock popup, Braid, its
   caption). The dock stays Iron · Plain · Glass the whole film.
4. Portrait: no other portrait chosen; open the portrait view, show it,
   close it.
5. Paper and Teal: each held 1 s longer.
6. Recompose so it flows, the length the same (5:29.67, ending with the
   song and its 1 s fade); the freed time to less hurried holds, not to
   the end view.

## Round 3 (preview, 2026-12-01)

The owner's review copy: `/home/ole/Downloads/film3-r3-preview.mp4`
(960×540 H.264, yuv420p, AAC, faststart, 5:29.67). Manuscript draft 7.

| Film | Beat |
|---|---|
| 0:05.0 | Night start page, logged in; shooting star |
| 0:11.5 | Enter MUME |
| 0:22.7 | Bree, no panes; the Discord address a link |
| 0:26.6 | Panes → Default: the dock (Iron · Plain · Glass) |
| 0:27.4 | The pony enters Group |
| 0:34.4 | Thyra on Public; Eilwen's tell |
| 0:39.0 | Reply in Comm; Eilwen twice |
| 0:54.6 | The mercenary joins Group |
| 1:02.8 | Weather effects on |
| 1:05.4 | Balloons on |
| 1:10.1 | Paper (4 s) |
| 1:14.0 | Teal (4 s) |
| 1:18.0 | Black |
| 1:22.4 | Rain, heavy rain |
| 1:28.4 | The strike |
| 1:33.4 | Out of the West Gate |
| 1:36.8 | Spells: a rune for each on the card |
| 1:44.5 | The walk (stepped take) |
| 1:49.5 | The first wolf |
| 1:58.5 | The kill: the balloon |
| 2:04.3 | `l`: the second wolf |
| 2:06.1 | Act 4: wide view, the tablet |
| 2:30.2 | The phone |
| 2:38.5 | Strip on Character |
| 2:42.3 | Swipe to Group |
| 2:47.7 | Comm opened, then taller |
| 2:51.7 | Tells from Eilwen and Hamlin |
| 2:56.1 | Two chats |
| 3:01.5 | Comm closed |
| 3:02.7 | Back to the desktop |
| 3:13.4 | Profile: `cl` → `cast 'lightning bolt'` |
| 3:28.3 | Scripts shown |
| 3:36.7 | Exit |
| 3:40.2 | Account caption |
| 3:47.9 | Characters: five slips |
| 3:58.3 | Gittan's page |
| 4:09.8 | Portrait view shown, closed |
| 4:19.6 | Runs: her sessions |
| 4:37.2 | Community overview |
| 4:52.5 | Watch page, smaller text |
| 4:59.0 | A death on the rail; plays on |
| 5:09.3 | Back, Back |
| 5:14.4 | Night start page; the dawn |
| 5:23.2 | End card: MUME Cockpit 0.31 |
| 5:29.7 | End with the song (1 s fade) |

### How round 2's items were met

- **The Discord link.** MUME's notice is sent as in XML mode: `<xml>`
  first, then the address in `<link href>` (`arrival(…, { xmlLink })`).
  The client draws it as a link, with the dotted underline.
- **Spells as runes.** There were two causes, both in the film's feed
  and state, none in the product:
  - Each segment's prime sent `Char.Name` again, and the client reloads
    the character's timers on it, which dropped the spells just cast.
    The prime now leaves `Char.Name` out.
  - The staged info poll answered "no affects" (`affects: []`), which
    reconciles the spells away. It now answers `null` (not read).

  Shield, armour and shroud now land as three runes on the card, one as
  each spell lands (checked on frames at about 1:37–1:42).
- **No dock looks.** The Dock popup, Braid and the dock caption are gone.
  The dock is Iron · Plain · Glass in every take.
- **Portrait.** The view is opened, held about 3.5 s and closed; nothing
  is chosen.
- **Paper and Teal** are held 4 s each, 1 s longer than before.
- **The length** stays 5:29.67 with the song and its 1 s fade. The time
  freed by the dock went to a longer rain before the gate. The time freed
  by the portrait went to the slips, Gittan's page and Community. The end
  view still starts at about 5:14.

### Test guide

Open `~/Downloads/film3-r3-preview.mp4` and check:

- the Discord link at 0:23;
- the runes as the spells land (about 1:37–1:42);
- that no dock looks are left;
- the Portrait view at about 4:10;
- the pace overall.

Feedback wanted: anything still off before the full-quality takes and
the master.

### Owner feedback, round 3 (2026-12-01)

1. At the hand-over to the tablet the desktop's picture (the game, the
   balloon) freezes as it goes dark: it must keep moving, the balloon
   flying on smoothly, while the desktop is seen.
2. Gittan's portrait page: browse the portraits so the range is seen,
   choose none, close.
3. Backgrounds: only Paper as the example, then back to Black (no Teal).
4. A new moment after Settings (about 1:20–1:33, with the weather behind
   it): Comm dragged out of the right dock to float, then to the top
   dock, then back to its place in the right dock. Caption (top left):
   "Panes can float as windows or dock along any side of the screen."
5. Then Comm's chat list folded away. The whole right dock two
   characters narrower, throughout the film.

## Round 4 (preview, 2026-12-01)

The owner's review copy: `/home/ole/Downloads/film3-r4-preview.mp4`
(960×540 H.264, yuv420p, AAC, faststart, 5:29.67). Manuscript draft 8.

| Film | Beat |
|---|---|
| 0:05.0 | Night start page, logged in; shooting star |
| 0:11.5 | Enter MUME |
| 0:22.7 | Bree, no panes; the Discord link |
| 0:26.6 | Panes → Default (the dock 48 wide, Iron · Plain · Glass) |
| 0:27.4 | The pony enters Group |
| 0:34.4 | Thyra on Public; Eilwen's tell |
| 0:39.0 | Reply in Comm |
| 0:54.6 | The mercenary joins Group |
| 1:02.8 | Weather effects on |
| 1:05.4 | Balloons on |
| 1:10.1 | Paper (4 s) |
| 1:14.0 | Black |
| 1:20.1 | Comm dragged out: floats |
| 1:22.4 | Rain |
| 1:24.6 | Comm in the top dock |
| 1:28.4 | The strike |
| 1:29.3 | Comm back in the right dock |
| 1:31.0 | Comm's chat list folded |
| 1:33.4 | Out of the West Gate |
| 1:36.8 | Spells: runes on the card |
| 1:44.5 | The walk (stepped take) |
| 1:49.5 | The first wolf |
| 1:58.5 | The kill: the balloon |
| 2:04.3 | `l`: the second wolf |
| 2:06.1 | Act 4: wide view; the tablet (the desktop and its balloon move on as it dims) |
| 2:30.2 | The phone |
| 2:38.5 | Strip on Character |
| 2:42.3 | Swipe to Group |
| 2:47.7 | Comm opened, then taller |
| 2:51.7 | Tells from Eilwen and Hamlin |
| 2:56.1 | Two chats |
| 3:01.5 | Comm closed |
| 3:02.7 | Back to the desktop |
| 3:13.4 | Profile: `cl` → `cast 'lightning bolt'` |
| 3:28.1 | Scripts shown |
| 3:36.7 | Exit |
| 3:40.3 | Account caption |
| 3:48.0 | Characters: five slips |
| 3:56.9 | Gittan's page |
| 4:05.9 | Portrait: the library browsed, nothing chosen |
| 4:25.8 | Runs: her sessions |
| 4:41.7 | Community overview |
| 4:56.6 | Watch page, smaller text |
| 5:03.3 | A death on the rail; plays on |
| 5:12.0 | Back, Back |
| 5:17.5 | Night start page; the dawn |
| 5:23.2 | End card: MUME Cockpit 0.31 |
| 5:29.7 | End with the song (1 s fade) |

### How round 3's items were met

- **The hand-over to the tablet.** The desktop goes on playing while it
  dims, until the camera is in on the tablet: the device act's new
  `desktopRunsTo` (`DEVICES3`). The stepped balloon take now runs that
  far, so the balloon flies on smoothly. After the hand-over only the
  game's output plays on the desktop; no commands are typed there.
- **Portrait.** The Library tab, the pointer over a row of portraits, a
  scroll, another row; nothing chosen; Back.
- **Backgrounds.** Paper only, then Black.
- **Comm moved.** In the rain, Comm is dragged out of the right dock to
  float, then to the top dock, then back to its place at the dock's
  foot, at its old height. Then its chat list is folded. The caption,
  top left: "Panes can float as windows or dock along any side of the
  screen."
- **The dock 48 wide.** The width is set in the same moment as Default's
  click (Default itself is 50), so the dock comes in at 48. The later
  desktop takes start from take A's saved layout
  (`film3-a.layout.json`). The Character card fits.

### Deviations

- The Comm caption's wording is the coordinator's example as given.
- The night start page is back at 5:17.5 (5:14 in round 3), because the
  portraits' browse is longer. The end view is about 12 s.
- The phone keeps its own layout: its Comm chat list is not folded,
  since its chats are opened from that list.

### Test guide

Open `~/Downloads/film3-r4-preview.mp4` and check:

- Comm floated, docked at the top and back, then folded (1:20–1:31);
- the dimming desktop with the balloon still flying (2:06–2:16);
- the portraits browsed (4:06);
- the pace.

### Owner feedback, round 4 (2026-12-01)

1. At about 1:43 the weather jumps behind the game (the clouds go in one
   step): the weather must never jump; continuous across every cut and
   segment.
2. At about 4:10 the library's portraits come in late: all must show at
   once when Library opens. No portrait pressed, no scroll. Instead:
   Library, a few seconds, the Dwarves group, then Trolls; closed,
   nothing chosen.
3. At about 4:56 the Community log player is slow to come up and looks
   laggy: it must come up almost at once.

(Also: 0.31.1's Characters page, TRAINED as whole points over REROLLED
with one decimal, no stats footnote: take B re-recorded on it.)

## Round 5 (preview, 2026-12-01)

The owner's review copy: `/home/ole/Downloads/film3-r5-preview.mp4`
(960×540 H.264, yuv420p, AAC, faststart, 5:29.67). Manuscript draft 9.
Recorded on 0.31.1: the recorder's dev server on 5189 was started fresh
on the current `main`.

| Film | Beat |
|---|---|
| 0:05.0 | Night start page, logged in; shooting star |
| 0:11.5 | Enter MUME |
| 0:22.7 | Bree, no panes; the Discord link |
| 0:26.6 | Panes → Default (dock 48 wide) |
| 0:27.4 | The pony enters Group |
| 0:34.4 | Thyra on Public; Eilwen's tell |
| 0:39.0 | Reply in Comm |
| 0:54.6 | The mercenary joins Group |
| 1:02.8 | Weather effects on |
| 1:05.4 | Balloons on |
| 1:10.1 | Paper (4 s) |
| 1:14.0 | Black |
| 1:20.1 | Comm floats |
| 1:22.4 | Rain |
| 1:24.6 | Comm in the top dock |
| 1:28.4 | The strike |
| 1:29.4 | Comm back in the right dock |
| 1:31.0 | Comm's chat list folded |
| 1:33.4 | Out of the West Gate |
| 1:35.0 | The storm clears (eased) |
| 1:36.8 | Spells: runes on the card |
| 1:44.5 | The walk (stepped take; the sky matches) |
| 1:49.5 | The first wolf |
| 1:58.5 | The kill: the balloon |
| 2:04.3 | `l`: the second wolf |
| 2:06.1 | Act 4: the tablet (the desktop moves on as it dims) |
| 2:30.2 | The phone |
| 2:38.5 | Strip on Character |
| 2:42.3 | Swipe to Group |
| 2:47.7 | Comm opened, then taller |
| 2:51.7 | Tells from Eilwen and Hamlin |
| 2:56.1 | Two chats |
| 3:01.5 | Comm closed |
| 3:02.7 | Back to the desktop |
| 3:13.4 | Profile: `cl` → `cast 'lightning bolt'` |
| 3:28.4 | Scripts shown |
| 3:38.6 | Exit |
| 3:42.0 | Account caption |
| 3:49.7 | Characters: five slips |
| 3:57.8 | Gittan's page (0.31.1) |
| 4:09.7 | Portrait: Library, all at once |
| 4:15.1 | Dwarves |
| 4:19.5 | Trolls |
| 4:27.9 | Runs: her sessions |
| 4:43.5 | Community overview |
| 4:53.8 | Watch page: the morph, then its player ready (load cut) |
| 5:00.7 | A death on the rail; plays on |
| 5:09.5 | Back, Back |
| 5:14.7 | Night start page; the dawn |
| 5:23.2 | End card: MUME Cockpit 0.31 |
| 5:29.7 | End with the song (1 s fade) |

### How round 4's items were met

- **The weather.** The jump at about 1:43 was the storm's end. The dev
  hook's `jump` pins at once, so the clouds went in one frame. The clear
  is now the weather controller's smooth pin (eased, as the game's own
  changes are). It also comes earlier, at 1:35, and keeps the rain's
  light fog, which moves slowly and would still have been thinning at the
  cut. The stepped take starts on the same settled sky (clear night, light
  fog).

  The film's joins:
  - Take A to the stepped take at 1:44.5: checked frame against frame,
    the sky and the text match.
  - The device act's camera move from the desktop to the other devices,
    and the monitor waking on take B: different screens by design, under
    the dimming.
  - Take B's own cut at the watch page: inside the morph, with no sky
    behind it.
  - The dawn dissolve.

  In the r5 preview's frames from 1:33 to 1:47 the clouds thin over about
  5 s, with no step.
- **The portraits.** Every library portrait is decoded off camera in take
  B's page, which stays the same document to the end. All 125 are there
  in the frame the Library opens (checked 0.3–1.2 s after the press). The
  pointer now goes only to the tabs and chips: Library, 3 s, Dwarves,
  Trolls, Back. No portrait is pressed and nothing is scrolled.
- **The watch page.** Warming it off camera did not shorten its load: the
  iframe is a new document, and it decodes a 4.4 MB log. So the
  composition cuts the 1.6 s load: the morph's first 0.3 s, then straight
  to its player with the big play button.
- **0.31.1's Characters page** shows TRAINED as whole points over
  REROLLED with one decimal. The staged records fit; Gittan's rows read
  as on the live page.

### Deviations

- The watch page "comes up at once" by a cut in the composition, not by a
  faster load.

### Test guide

Open `~/Downloads/film3-r5-preview.mp4` and check:

- the storm clearing (1:35–1:45);
- the Library with all portraits, then Dwarves and Trolls (4:10–4:24);
- the watch page coming up (4:54);
- Gittan's stats on 0.31.1 (3:58).

### Owner feedback, round 5 (2026-12-01)

1. At Panes → Default the dock comes in in pieces (some parts before
   others): it must feel like one moment, all panes together.
2. The Community log player at 0.5× speed.

Then the full-quality version at once (no further preview).

## Round 6 and master (2026-12-01)

The owner's round 5 is done, and the full-quality film was made at once,
as he asked. All takes were recorded in the film's own capture modes:
`intel-1.2-png`, with the tablet at `intel-1.5-png`, and `film3-balloon`
frame-stepped. `Film3` was then rendered at full scale with
`npm run render -- Film3 --out webcockpit-film3`. Manuscript draft 10.

| Film | Beat |
|---|---|
| 0:05.0 | Night start page, logged in; shooting star |
| 0:11.5 | Enter MUME |
| 0:22.6 | Bree, no panes; the Discord link |
| 0:26.7 | Panes → Default: the whole dock in one moment |
| 0:28.2 | The pony enters Group |
| 0:35.2 | Thyra on Public; Eilwen's tell |
| 0:39.8 | Reply in Comm |
| 0:55.4 | The mercenary joins Group |
| 1:02.0 | Weather effects on |
| 1:04.6 | Balloons on |
| 1:09.3 | Paper |
| 1:13.2 | Black |
| 1:19.2 | Comm floats |
| 1:21.6 | Rain |
| 1:23.8 | Comm in the top dock |
| 1:27.6 | The strike |
| 1:28.6 | Comm back in the right dock |
| 1:30.3 | Comm's chat list folded |
| 1:32.6 | Out of the West Gate |
| 1:34.2 | The storm clears (eased) |
| 1:36.0 | Spells: runes on the card |
| 1:43.7 | The walk (stepped take) |
| 1:48.7 | The first wolf |
| 1:57.7 | The kill: the balloon |
| 2:03.5 | `l`: the second wolf |
| 2:05.3 | Act 4: the tablet (the desktop moves on as it dims) |
| 2:29.4 | The phone |
| 2:37.7 | Strip on Character |
| 2:41.5 | Swipe to Group |
| 2:46.9 | Comm opened, then taller |
| 2:50.9 | Tells from Eilwen and Hamlin |
| 2:55.3 | Two chats |
| 3:00.7 | Comm closed |
| 3:01.9 | Back to the desktop |
| 3:12.6 | Profile: `cl` → `cast 'lightning bolt'` |
| 3:27.8 | Scripts shown |
| 3:36.4 | Exit |
| 3:40.1 | Account caption |
| 3:47.8 | Characters: five slips |
| 3:56.5 | Gittan's page |
| 4:08.5 | Portrait: Library |
| 4:14.1 | Dwarves |
| 4:18.7 | Trolls |
| 4:27.4 | Runs: her sessions |
| 4:43.1 | Community overview |
| 4:53.4 | Watch page (its load cut) |
| 4:56.2 | Played at 0.5× |
| 5:00.3 | A death on the rail; plays on |
| 5:09.2 | Back, Back |
| 5:14.7 | Night start page; the dawn |
| 5:23.2 | End card: MUME Cockpit 0.31 |
| 5:29.7 | End with the song (1 s fade) |

### Files

| File | What | Size |
|---|---|---|
| `video/out/webcockpit-film3-master.mov` | ProRes 4444, 1920×1080, 12-bit | 22.6 GB |
| `video/out/webcockpit-film3.mp4` | HEVC 10-bit, 1920×1080 | 84 MB |
| `video/out/webcockpit-film3-youtube.mp4` | H.264, 3840×2160 (the YouTube upload) | 882 MB |
| `video/out/webcockpit-film3-h264.mp4` | H.264, 1920×1080 | 127 MB |
| `video/out/webcockpit-film3-720p.mp4` | H.264, 1280×720 (phone) | 26 MB |

All are 5:29.67. The h264 and 720p files are copied to `~/Downloads/`.

### Round 5's items

- **The dock in as one.** In a fresh page the dock's panes draw over 2–3
  s: headings first, then the card, then the map ("Loading map…"). The
  take sets a `dock-ready` marker once the map has loaded and the card's
  art is in. `Film3` cuts from 0.05 s after Default's press, with the
  popup still up, to that marker. The 50→48 width change falls inside
  the cut. Checked frame by frame: the frame before the cut has no dock;
  from the frame after it every pane is drawn and nothing changes.
- **The player at 0.5×.** The player's own key `2`, pressed after Play.

### Checks on the full-quality takes

- The contact sheet: `video/out/webcockpit-film3-contact.png`.
- `record/motion.ts` over the stepped balloon take, from the balloon's
  first showing to the take's end: 60 new pictures a second, 0 repeated
  frames, the longest hold 33 ms.
- The joins: the dock cut, A to the stepped take (the same settled sky),
  the hand-over, the watch page's cut.
- The real-time takes were recorded on battery, so their capture rate is
  15–18 fps, held to 60. Scrolling text in them may look less fluid than
  at the ADR's measured rate on mains; the balloon's stretch, being
  stepped, is not affected.

### Owner feedback, round 6 (2026-12-02, on the master)

The main problem: lag everywhere in the real-time takes. Hover highlights
trail the pointer (menus, dropdowns, the colour list); a dragged pane
trails it; there is about 0.5–1 s from a click to its reaction (Eilwen in
Comm, the Settings toggles); the Characters click and every start-menu
step lag; even the night sky behind the start menu stutters. This is the
15–18 fps capture on battery, with the drawn pointer ahead of the page.

Fix at the root: every film 3 take frame-stepped, the pointer and the
page on one clock. Then:

1. At about 0:26, the open Panes menu held 1–2 s longer before Default.
2. At about 1:57, the lightning bolt lands at once after "You start to
   concentrate…": a real one takes 1–2 s.
3. At about 2:23, about 0.5–1 s after `butch corpse` before the fur.
4. The Profile caption: "Open the profile to create basic settings."
5. Gittan's Characters page on 0.31.2 (TRAINED in whole points again).
6. At about 5:17, no sunrise: the night sky as it is. From about 5:18
   everything fades to black but the MUME Cockpit logo; at about 5:24 the
   caption with the version and the link. The film ends with the song
   and its 1 s fade.
7. The version in full, as released: 0.31.2, in the end card and in the
   act 0 caption ("Live demo of MUME Cockpit 0.31.2 / Try it at
   mumecockpit.com"). No "WebCockpit" anywhere on screen.

## Round 7 and master (2026-12-02)

Every film 3 take is now frame-stepped at full quality, and the master
was made without a further preview, as the owner asked. The battery state
at each take: discharging for A, the balloon take, the tablet and the
phone; not charging for the final B. Stepped capture does not depend on
it. `Film3` was rendered with
`npm run render -- Film3 --out webcockpit-film3`; the preview and the
phone copy are downscaled from its h264.

| Film | Beat |
|---|---|
| 0:05.0 | Night start page, logged in; shooting star |
| 0:11.5 | Enter MUME (the start page zooms and fades) |
| 0:22.7 | Bree, no panes; the Discord link |
| 0:27.8 | Panes → Default (menu held about 2 s): the dock in one moment |
| 0:31.5 | The pony enters Group |
| 0:38.5 | Thyra on Public; Eilwen's tell |
| 0:43.1 | Reply in Comm |
| 0:58.7 | The mercenary joins Group |
| 1:05.3 | Weather effects on |
| 1:07.9 | Balloons on |
| 1:12.5 | Paper |
| 1:16.5 | Black |
| 1:22.5 | Comm floats |
| 1:24.9 | Rain |
| 1:27.0 | Comm in the top dock |
| 1:30.9 | The strike |
| 1:31.7 | Comm back in the right dock |
| 1:33.5 | Comm's chat list folded |
| 1:35.9 | Out of the West Gate |
| 1:37.5 | The storm clears (eased) |
| 1:39.3 | Spells: runes on the card |
| 1:47.0 | The walk (balloon take) |
| 1:52.0 | The first wolf; the bolt lands ~1.6 s after its concentration |
| 2:01.0 | The kill: the balloon |
| 2:06.8 | `l`: the second wolf |
| 2:08.6 | Act 4: the tablet; `butch corpse`, its fur 0.8 s later |
| 2:32.7 | The phone |
| 2:41.0 | Strip on Character |
| 2:44.8 | Swipe to Group |
| 2:50.2 | Comm opened, then taller |
| 2:54.2 | Tells from Eilwen and Hamlin |
| 2:58.6 | Two chats |
| 3:04.0 | Comm closed |
| 3:05.2 | Back to the desktop |
| 3:15.9 | Profile: `cl` → `cast 'lightning bolt'` |
| 3:30.6 | Scripts shown |
| 3:39.1 | Exit |
| 3:42.5 | Account caption |
| 3:50.2 | Characters: five slips |
| 3:57.9 | Gittan's page (0.31.2) |
| 4:09.6 | Portrait: Library |
| 4:15.1 | Dwarves |
| 4:19.4 | Trolls |
| 4:27.7 | Runs: her sessions |
| 4:43.3 | Community overview |
| 4:53.6 | Watch page (up at once) |
| 4:56.1 | Played at 0.5× |
| 5:00.2 | A death on the rail; plays on |
| 5:08.9 | Back, Back |
| 5:13.8 | Night start page |
| 5:18.0 | All but the logo fades to black |
| 5:24.0 | End card: MUME Cockpit 0.31.2 |
| 5:29.7 | End with the song (1 s fade) |

### Files

| File | What | Size |
|---|---|---|
| `video/out/webcockpit-film3-master.mov` | ProRes 4444, 1920×1080 | 22.0 GB |
| `video/out/webcockpit-film3.mp4` | HEVC 10-bit, 1920×1080 | 90 MB |
| `video/out/webcockpit-film3-youtube.mp4` | H.264, 3840×2160 | 871 MB |
| `video/out/webcockpit-film3-h264.mp4` | H.264, 1920×1080 | 119 MB |
| `video/out/webcockpit-film3-720p.mp4` | H.264, 1280×720 | 26 MB |
| `video/out/film3-r7-preview.mp4` | H.264, 960×540 | 18 MB |

All are 5:29.67. The h264, 720p and preview files are copied to
`~/Downloads/`.

### How every take runs stepped

- **One clock for parallel tracks** (`record/lib/stepped-driver.ts`). The
  game, the pointer, the sky and the device act's touches each wait in
  film time. A frame is stepped only when every track waits.
  - Server output and typed keys therefore land in their frame.
  - A command is typed so that its Enter lands at its time
    (`record/lib/stepped-feed.ts`). This also gives the lightning bolt its
    ~1.6 s after "You start to concentrate…".
  - Elements are waited for in frames, never with Playwright's own waits,
    which wait in real time while the clock stands still.
- **The start page's Enter transition.** Its zoom and fade are delayed Web
  Animations, and those do not run on the clock. Take A plays the same
  zoom and fade itself, undelayed, at the same times.
- **Child frames on the clock.** The watch page's iframe is frozen when it
  comes and then stepped by the page's 1/60 s (`frame-clock.ts`), so the
  player runs at 0.5× of film time: its own clock goes 2 s per 4 s of film.
- **Devices.** The tablet and phone record at their own size.

### Checks

- **Clicks.** The picture reacts 0–1 frames after the release, for every
  press in A and B; the reply line's focus took 3 frames.
- **Drags.** The drag outline follows the pointer in the same frame. It
  snaps to the cell grid, so 35–70 % of the frames in a drag repeat while
  the pointer is still inside a cell. That is the client's own behaviour,
  not lag.
- **The balloon.** `record/motion.ts` gives 60 new pictures a second with
  no repeats in its span.
- **The dock.** In one frame after Default; no load shows on the stepped
  clock.
- **The joins.** A to the balloon take has the same sky; the hand-over is
  as before. The watch page needs no cut now.
- **The end.** The night start page, then all but the logo fades from
  5:18, then the card at 5:24. The last 0.1 s of sound is at most −48 dB
  (mean −59 dB).
- **Names.** No "WebCockpit" on screen: the start page's corner reads
  "MUME Cockpit 0.31.2" (a film-side text swap), and both captions read
  MUME Cockpit 0.31.2.

### Owner feedback, round 7 (2026-12-02, on the round 7 master)

1. The caption "Panes can float as windows or dock along any side of the
   screen." bottom left, not top left (never over the dock).
2. When Weather effects is switched on, no weather shows at all. It must
   come in the moment the switch is on, as live. No weather jump at any
   join.
3. The logo-only ending goes: back to the night start page dissolving
   into the sunrise under the end card (as in round 6), the card about
   5–7 s before the end, the song and its 1 s fade.

## Round 8 (preview, 2026-12-02)

The owner's review copy: `/home/ole/Downloads/film3-r8-preview.mp4`
(960×540, 5:29.67). No master. Take A and the new dawn take were
re-recorded stepped at preview size; the other takes are round 7's,
already stepped at full quality.

- **The panes caption** is bottom left.
- **The weather from its switch.** A worker born after the page's freeze
  (the weather's, which starts when Weather effects is switched on) was
  set to the page's film clock. That clock lags real time by the take's
  slowness, so the worker's time went about 100 s negative and it drew
  nothing until its time passed 0. A late worker now keeps its own time
  and is stepped by the page's 1/60 s (`frame-clock.ts`); timers set in
  real time keep their waits.
  - On the frames, the night sky comes in the frame after the switch
    (66.4 s dark, 66.8 s the sky), and the rain and the strike show.
  - At the join of take A and the balloon take the sky is the same.
  - The other joins are unchanged: the hand-over dims, the monitor wakes
    on take B, and the dawn dissolves.
- **The dawn again.** A stepped take at sunrise (`film3-dawn`) dissolves
  in over the night start page. The card "MUME Cockpit 0.31.2 /
  mumecockpit.com · Free and open source" is up 6.5 s before the end.
  The last 0.1 s of sound is at most −48 dB.

### Owner feedback, round 8 (2026-12-02, on the round 8 preview)

1. The moment the balloon rises after the first wolf, a caption
   "Balloons.. 😋" (a colour emoji), top left, gone at the very moment the
   camera starts out to the devices.
2. The balloon the Superb one, picked by the client itself (the kill's
   experience staged) rather than a forced skin.

Then the full-quality master directly.

## Round 9 and master (2026-12-02)

The full-quality master, made at once. Take A, the balloon take and the
dawn take were re-recorded stepped at full quality; the tablet, phone and
B takes are round 7's. Rendered with
`npm run render -- Film3 --out webcockpit-film3`.

| File | Size |
|---|---|
| `video/out/webcockpit-film3-master.mov` (ProRes 4444) | 23.0 GB |
| `video/out/webcockpit-film3.mp4` (HEVC 10-bit) | 94 MB |
| `video/out/webcockpit-film3-youtube.mp4` (3840×2160) | 926 MB |
| `video/out/webcockpit-film3-h264.mp4` (1080p) | 133 MB |
| `video/out/webcockpit-film3-720p.mp4` | 27 MB |

All are 5:29.67. The h264 and the 720p copy are in `~/Downloads/`.

- **The Superb balloon, rated by the client.** The balloon take sends six
  small kills off camera before the walk, with the balloons switched off
  meanwhile. The client then has a median (with fewer than five kills it
  says "calibrating"). From the first wolf's death on, the run's GMCP
  experience runs 40,000 higher, so the kill's experience (the balloon's
  sign reads 40,642) is far past 2.5 × the median, and the client picks
  Superb itself. The take logs `face: "superb"`.
- **"Balloons.. 😋"** (U+1F60B, colour emoji through Noto Color Emoji),
  top left. It comes in on the balloon's rise (`balloon-up`, 2:01.5) and
  has faded by the camera's first move out to the devices (2:12.0). On the
  frames: 2:01.45 has no caption, 2:01.8 has it, 2:11.95 has none, and
  the camera moves after.
- **Checks.**
  - The balloon (`record/motion.ts`): 60 new pictures a second, 0
    repeated.
  - The weather from its switch: the sky is in at 66.8 s, and the rain
    moves (18 of 60 frames repeat, never two in a row).
  - The join of take A and the balloon take: the same sky.
  - The end: the last 0.1 s of sound is at most −47.9 dB.

### Owner feedback, round 9 (2026-12-02, on the round 9 master)

1. From about 0:50, commands keep being typed in Comm's reply line. Only
   the tells to Eilwen go there; every other command goes in the game's
   input line. Check the whole film.
2. The balloon's caption, no smiley: "Hot weather balloons. Because of
   reasons..", same timing.
3. The wolf kill's experience on the balloon is wrong: the run's own (or
   789), still Superb, rated by the client (the staged earlier kills
   lower instead).
4. About 5:01, the pointer is not drawn as it clicks the log player's
   rail. Draw it there, and wherever else it is missing in take B.
5. About 3:42, a caption on encryption after the account caption.
   Wording pending; placeholder "Everything is encrypted in your browser
   before it is stored."
6. Clean up the superseded film 3 outputs and preview copies.

## Round 10 and master (2026-12-02)

The full-quality master, made at once. Take A, the balloon take and take
B were re-recorded stepped at full quality; the tablet, phone and dawn
takes are round 9's.

- **Commands in the game's input line.** After Gittan's answer in Comm,
  the keyboard focus stayed in Comm's reply line, so every later typed
  command went there as a tell. The film's command typing now puts the
  focus on the game's input line first, in every desktop take. Only the
  tell to Eilwen is typed in Comm; the tablet and the phone type on their
  own keyboard.
- **The balloon's caption** reads "Hot weather balloons. Because of
  reasons.." (top left), from the balloon's rise (2:01.5) to the camera's
  first move out (2:12.0).
- **The kill's experience.** Nothing is inflated any more. The client
  counts the wolf's kill at 642 xp: from the run's own GMCP, 28,338,163
  at the fight's start to 28,338,805 after the kill. The run's last
  figure before the kill is 28,338,334, a 471 step, but the client counts
  from the fight's start. The six staged rabbits are 150 xp each, so 642
  is above 2.5 × the median, and the client rates it Superb itself. The
  balloon's sign reads "A starved grey wolf, 642 xp, Superb".
- **The pointer over the log player.** The watch page's frame keeps its
  own clock on the frame clock, so its pointer events came with far-off
  times and the overlay never drew them. The page now times them as they
  arrive (`browser.ts`). On the frames the pointer is drawn on the rail's
  click at 5:03.7, and on the big play button before it.
- **The encryption caption.** "Everything is encrypted in your browser
  before it is stored." (the owner's choice) follows the account caption,
  bottom left. The account caption runs from 3:42.2 and gives way at
  3:47.8; the encryption caption runs from 3:48.1 to 3:52.4.
- **Cleanup.** Deleted:
  - in `video/out/`: `film3-r1…r8-preview.mp4`, `film3-r1…r4-contact.png`
    and `fail-film3-b.png`;
  - in `~/Downloads/`: `film3-r1…r8-preview.mp4`;
  - the probe logs in the session's scratchpad.

  Kept: the master set, its 720p copy, the current takes, and everything
  of film 2, the balloon film and the character film.

### Owner feedback, round 10 (2026-12-02)

1. The balloon's caption: "Hot air balloons. Because why not." (same
   place and timing).

## Round 11 and master (2026-12-02)

Only the caption changed; there was no re-recording. The full master set
was re-rendered with `npm run render -- Film3 --out webcockpit-film3`
(master, HEVC, 4K YouTube, h264), plus the 720p copy. The h264 and the
720p copy are in `~/Downloads/`.

