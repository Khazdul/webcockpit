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
- [ ] Round 1 preview.
- [ ] Staged characters in the cloud fakes; logged-in start.
- [ ] Takes: Bree and the dock, the wilds, the wolves with the balloon.
- [ ] The device act on 0.31, with the phone's new pane sequence.
- [ ] Take B: Profile, Scripts, History, Characters, Community, dawn.
- [ ] Full cut, music, owner feedback rounds.
- [ ] Master and 4K.

## Test guide

To come with the first draft cut.

## Owner feedback
