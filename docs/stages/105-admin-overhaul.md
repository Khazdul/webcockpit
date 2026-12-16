# Stage 105 — The admin page overhauled

Status: **Audit and mockups.** Nothing on the page changes before the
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

- [ ] A. An independent audit of the whole page against the code (texts,
      figures, actions, flags, limits), kept in `notes/research/`.
- [ ] B. Concrete proposals from the audit.
- [ ] C. Five clickable mockups, desktop and phone, with example data.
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

## Test guide (owner)

After the build.

## Owner feedback
