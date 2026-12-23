# Stage 106 — Get the desktop app

Status: **Built, waiting for the owner's test** (2026-12-23). Branch `stage-106-get-desktop`, nothing on `main`. ADR 0214.

## Goal

The site and the README show the desktop app (0.1.0, Linux, Windows, macOS): a Desktop button on the start page,
an install page each for Windows and Mac that somebody unused to computers can follow, and a README that presents
MUME Cockpit as a whole. Source: "Get Desktop" in `native/notes/platforms.md`, the owner's words of 2026-12-23.

## Plan

- **Button:** "Desktop" with the three systems' marks; the visitor's own is brighter. Linux goes to GitHub's newest
  release, Windows to `/windows`, Mac to `/mac`. Not on a phone or tablet. A: at the bottom left (proposed); B: a row in the menu.
- **Pages:** `public/windows.html`, `public/mac.html`, `public/install/`: static, no script, as `/latency`. The steps' pictures are drawn in HTML.
- **Links that hold:** `native-release.yml` also puts each built system's file under a name without a version in the release
  `native-latest`. A system left out of a release keeps its last file there; `releases/latest/download/` would answer 404
  for it. 0.1.0's setup and `.dmg` are put there once by hand, on the owner's word, before the web release.

## Tasks

- [x] Drafts: both pages, README, the button in two places as pictures.
- [x] The owner's picks.
- [x] The button (code, keyboard, light and dark sky, narrow windows) with unit and e2e tests.
- [x] `_headers` for `/windows` and `/mac`; tests of the pages and their links.
- [x] `native-release.yml`: the names without a version; an ADR.
- [ ] The dialogs' words against a real Windows and a real Mac (not verified; from public descriptions and memory).
- [x] 0.1.0's three files on `native-latest` (2026-12-23, on the owner's word; fetched back, the sums are right, `latest.json` unchanged).
- [ ] Full e2e, merge, push and release (the owner's word).

## Feedback

- 2026-12-23: not quite happy with where the button is, nor sure that it shall be a button. Round 2: six other ways, on
  the real start page: 1 a line at the top right, 2 the almanac's mirror, 3 a sign in chains under the menu, 4 a picture of the app
  in its window, 5 a line under Enter MUME (proposed), 6 a balloon. Waiting for the pick. On the pages and the README: no word yet.
- 2026-12-23, after round 2: 2, but at the top right, and five more. One of them the owner's own: About under Community as a
  row like it, with an icon, and Desktop centred above the three marks at the menu's foot. Round 3 (numbers 7 to 12): 7 the
  mirror at the top right, 8 the owner's menu (proposed), 9 a quote now and then, 10 tabs at the menu's edge, 11 a signpost, 12 two
  ways in. For 8: with an account's Characters row the menu is 42 px higher; it must be tried in a low window.
- 2026-12-23, after round 3: 7 it is to be, with the marks alone, no names. Round 4: 7a the text over the marks, 7b one line,
  7c with the quote's ornament (proposed), 7d a sentence, 7e round iron buttons.
- 2026-12-23, the README: far too long, too many details and pictures; sum it up, and link to a page of screenshots. Done:
  1573 words to 386, one picture; the other 15 are in `docs/screenshots.md`. Waiting for the owner's word on it.
- 2026-12-23: 7a, and the README is good. Built: `src/chrome/start-apps.tsx`. Asked where the Linux mark goes.
- 2026-12-23: the text and the marks smaller, twice (9.5 and 16 px, were 12 and 22).

## Test guide

`npm run dev -- --port 5196` in the worktree `.claude/worktrees/stage-106`, then <http://localhost:5196>:

1. The marks at the top right: yours brighter, the name when the mouse rests on one, each goes where it should. D opens your own.
2. Open Profile, History and Community: the marks are gone, and come back with the menu.
3. The two install pages, read as somebody who has never installed anything.

The download buttons work since 2026-12-23.
- 2026-12-23: the look of the start page is approved as it is.
