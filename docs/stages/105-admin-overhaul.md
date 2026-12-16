# Stage 105 — The admin page overhauled

Status: **Waiting for the owner's pick (mockups 1–5 and P1–P9).** Nothing on the page changes before the
owner has picked a direction.

## Goal

`/admin` becomes nicer, cleaner and easier to understand and navigate,
with the game's settings menu (tabs, toggles) and panes as inspiration.
Every flag explains what it does on and off. Everything the page says is
correct, logical and understandable.

## The owner's answers (2026-12-16)

- **Scope:** free restructuring. Views may be merged, split, renamed and
  moved, and new ones proposed; no function goes without his approval.
- **Style:** a spread, from nearly the game's own menus and panes to a
  calmer admin page with traits of them.
- **Used for:** seeing the state of the site, and handling reports.
- **Devices:** phone and desktop equally.

## Tasks

- [x] A. An independent audit of the whole page against the code (texts,
      figures, actions, flags, limits): 41 findings,
      `notes/research/stage105-admin-audit.md`.
- [x] B. Concrete proposals from the audit (below).
- [x] C. Five clickable mockups, desktop and phone, with example data:
      <https://claude.ai/artifact/Hi7SJN4FGD5Eoty9U7tTRy>.
- [ ] D. The owner's picks, recorded here and in an ADR.
- [ ] E. The build, tests and test guide (planned after D).

## Mockup directions

1. **Settings window:** the game's settings popup as the whole page: tabs,
   rows, toggles, segmented controls, monospace.
2. **Cockpit:** every area a pane on one screen, docked as in the game;
   a pane opens large.
3. **Inbox:** what needs a decision first, a list and its detail; the
   state of the site in a thin strip.
4. **Lantern:** the start page's look (iron, gold, Cinzel), an overview
   that leads to pages.
5. **Calm:** an ordinary light and dark admin page with the game's tabs
   and toggles only.

Each has an info icon on every flag: hover on a desktop, a tap on the
phone, and the keyboard.

Files: `notes/research/admin-mockups/` (BRIEF.md, m1–m5.html).

## Proposals (from the audit; A-numbers are its findings)

**P1. Moderation without a dead end.** A Hidden list beside the queue, with
Show again and Delete (A1: today a hidden thing leaves the page and cannot
be restored from it). Character images move here from Flags (A20).

**P2. An overview as the start page.** What waits, who is online, how it
goes against before. Reports holds only reports; the doubles on it go
(account form, community and published cards, log card: A19, A38).

**P3. Flags become Features.** A plain name, one line, a toggle and an info
box each: on, off, stored data, turned on again, danger, needs (A3).
Turning off one that players notice asks first. "Follow the default"
(A12). The true delay is stated (A4).

**P4. Figures that are what they say.** Views a day no longer counts double
(A2; stored days halved as an estimate or marked); own images in every
storage total (A7); one definition of votes and comments (A8); splits
named for what they count (A9); new links and Hall of Fame apart (A10);
"How this is counted" (A16); a line when counting is off (A14).

**P5. The free-plan table goes or is made honest.** It leaves out most of the
use, so its 80 % warning can stay silent (A5). Proposal: remove it and
link to Cloudflare's own figures.

**P6. Confirmations that tell everything.** New texts for Hide, Show again,
Delete, Suspend, Restore, Delete account (A6, A11, A13, A33, A34).

**P7. Plain words.** No "stage 66", "rolled up", "D1", "R2", "beats"; "saved
logs" and "published logs"; one name for the log, written as sentences;
limits renamed and explained (A23–A27, A37).

**P8. The phone.** Lists instead of wide tables, 44 px targets, Delete away
from Hide, a bottom sheet for the info box.

**P9. Small faults.** Local time with UTC on hover (A29), daily "last seen"
(A30), words for a lost login (A21), environment named by the server
(A17), a header that does not go stale (A39), account page groups (A40).

Functions that would go, the owner's word needed: the free-plan table
(P5), the figures Beats and Replay, the 24 h range for daily graphs (A31).

Found beside the page: the text a visitor meets while `share` is off says
"Shared logs open soon", wrong for a temporary stop; the notes limit's
text is fixed at five.

## Test guide (owner)

After the build.

## Owner feedback
