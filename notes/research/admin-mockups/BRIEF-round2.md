# Round 2: three mockups from the owner's words (2026-12-17)

BRIEF.md still holds (files, views, hashes, checks). What the owner said of
round 1:

- A **side menu at the left** on the desktop is good, but Inbox's menu +
  list + detail felt like two side menus and hard to navigate. So: ONE side
  menu, ONE content column. No second column of choices, ever.
- Things **unfold in place** into a larger box with content, as in m5, but
  **minimal**, so that they do not take much room.
- **Colours and look of m5 (Calm)**, the one they like most. Keep its
  palette, type and light/dark themes; do not redesign them.
- Light/dark: **one single button** (sun/moon icon, with a label for screen
  readers) instead of the three-part control. It starts from the system's.
- The **bottom navigation on the phone** is liked. Keep one.

All three start as a copy of `m5.html` and differ in how the menu and the
unfolding work (each builder's own text). Shared rules for unfolding:

- A closed row is one line high on the desktop (about 40–44 px; 48–56 px on
  the phone), with its most useful value visible without opening it.
- Open content is compact: no big paddings, no box in a box, at most one
  border around it. The row does not jump; what was above stays where it is.
- One chevron, the whole row opens it (a real button, aria-expanded); a
  switch or an info button in the row does not open it. Motion under 160 ms,
  none with prefers-reduced-motion.
- A hash such as `accounts--tarn` opens that row in place.

Save only your own `mN.html` and `shots/mN-*` (overview, reports, features,
info, accounts with one open, numbers; desk and phone; plus
`mN-desk-overview-dark.png`). Limits stay editable; Unblock stays.
