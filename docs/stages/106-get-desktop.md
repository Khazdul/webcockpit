# Stage 106 — Get the desktop app

Status: **Waiting for the owner** (looks and texts, 2026-12-23). Branch `stage-106-get-desktop`, nothing on `main`.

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
- [ ] The owner's picks.
- [ ] The button (code, keyboard, light and dark sky, narrow windows) with unit and e2e tests.
- [ ] `_headers` for `/windows` and `/mac`; tests of the pages and their links.
- [ ] `native-release.yml`: the names without a version; an ADR.
- [ ] The dialogs' words against a real Windows and a real Mac (not verified; from public descriptions and memory).
- [ ] The files on `native-latest` (the owner's word), then push and release (the owner's word).

## Feedback
