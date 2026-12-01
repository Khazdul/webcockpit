# Stage 91 — Presentation film 3

Status: **In progress** (manuscript draft 5, 2026-12-01).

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
- [ ] Full cut, music, owner feedback rounds.
- [ ] Master and 4K.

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

