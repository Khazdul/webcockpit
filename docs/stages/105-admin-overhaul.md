# Stage 105 — The admin page overhauled

Status: **Building** (the owner's pick 2026-12-17: 6, with 8's icon menu and board). Decisions in ADR 0209.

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
- [x] D. The owner's picks, recorded here and in ADR 0209.
- [x] E. `m9.html`: the picks together, the drawing for the build (same
      link); the owner's yes is awaited before G.
- [x] F. Worker (branch `stage105-worker`, 3cc93590, not merged): hidden
      list, views, totals, follow the default, Cloudflare's figures,
      environment (ADR 0209 "As built"). Unit and worker 7053 passed. The
      Cloudflare queries have met only a stub: check them on staging.
- [x] G. The page after m9 (branch `stage105-page`, worktree
      `../webcockpit-stage105-page`, not merged): menu, board, rows, flags
      with info boxes, confirmations, words, phone (ADR 0209 "As built, the
      page"). Pictures: `img/105-*.png`.
- [ ] H. Checks: unit, worker, the page in both browsers and at phone
      width done (with G); left: the full e2e and an independent review of texts against the code again.
- [ ] I. The owner's token; staging; the owner's test; release on the owner's word.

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

Round 2 (2026-12-17, `BRIEF-round2.md`, same link), all in Calm's look with
one side menu, one theme button, things unfolding in place and a bottom
bar on the phone: **6 Sidomeny** (every place in the menu, compact rows,
one open at a time), **7 Fällbara boxar** (four places, each a page of
folding boxes that say their state when closed), **8 Tavla** (everything on
one screen; a box unfolds to full width).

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

**P5. The free-plan table becomes exact.** It leaves out most of the use,
so its 80 % warning can stay silent (A5). Cloudflare's own figures replace
it (the owner's decision below).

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

Decided by the owner (2026-12-17, "kör enligt rekommendationer"):

- **The free-plan table** is replaced by Cloudflare's own figures, with a
  warning on the overview at 80 % of a daily limit. It needs a read-only
  API token as a Worker secret, which the owner makes once; ask for it at
  the build, not before. (At a limit, login, sync, the Community, shared
  links and /admin stop until midnight UTC; the game goes on.) This
  reverses ADR 0157's "no GraphQL", to be recorded in this stage's ADR.
- **Beats** goes from the page (still collected: play time comes from it).
- **Replay** stays, shown only when it is not zero, since Online includes it.
- **24 h** goes for the daily graphs; the online graph keeps it.

Found beside the page: the text a visitor meets while `share` is off says
"Shared logs open soon", wrong for a temporary stop; the notes limit's
text is fixed at five.

## Test guide (owner)

On staging, at `/admin`, on the desktop and on the phone:

1. **Overview.** Is anything waiting, who is online, how does it go against
   last week: can you see it at once? Unfold a row in a box. The name
   `staging` at the bottom left is red, so that it is not taken for production.
2. **Features.** Rest the pointer on an i, and tap one on the phone. Do you
   understand what each does? Turn off Community and Hall of Fame: it asks
   first, and Random Runes and the others then say that they have no
   effect. Turn it on again.
3. **Reports.** Report a test log, hide it, find it under Hidden, show it
   again.
4. **Accounts.** Open one, change a limit, go back to the defaults.
5. **Numbers.** Open a graph and its table. At the bottom stand
   Cloudflare's own figures: compare them with Cloudflare's page.
6. **Dark**, at the bottom left (on the phone under More).

Wanted: what is hard to find, what is said in a way you would not say it,
and whether anything takes too much room.

## Owner feedback

### Round 1 (mockups 1–5), 2026-12-17

- Inbox's side menu at the left is good on the desktop, but menu + list +
  detail feels like two side menus and is hard to navigate. Better that
  things unfold into larger boxes as in Calm, but minimal, so that they do
  not take much room.
- Colours and look: Calm most. Dark/light as one single button is enough,
  but it is nice to have.
- Navigation at the bottom on the phone is liked.
- Wants three new proposals, and the consequences and a recommendation for
  questions 2 (the free-plan table) and 3 (Beats, Replay, the 24 h range).

### Round 2 (mockups 6–8), 2026-12-17

- Likes 6 most, but also that 8 has icons and a narrower side menu, and
  wants the overview to look more like a board, as in 8.
