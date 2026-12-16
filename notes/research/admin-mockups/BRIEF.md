# Admin mockups, stage 105: the brief

Five clickable mockups of WebCockpit's `/admin`, for the owner to pick from.
WebCockpit is a browser client for the MUD MUME. The only user is its
owner. They open the page to **see the state of the site** and to **handle
reports**, on the **phone and the desktop equally**. Their complaints about
today's page (`ref/cur-desk-*.png`): not pretty, not clean, hard to
understand and navigate, flags unexplained. Their inspiration: the game's
settings menu (`ref/settings-*.png`: tabs, rows, toggles, segmented
controls) and its panes (`ref/cockpit.png`).

## Files

Each mockup is one folder-free page `mN.html` here, with its own CSS and JS
inline, loading `data.js` then `core.js` (read both first). `data.js` has ALL
content: use its texts as written, invent no figures, add no features. Text
you add yourself (headings, buttons) is short plain English, sentence case.
`core.js` has all behaviour: info box, switch, confirmation, actions,
graphs. Build the DOM with `ADMIN_UI.el`, set `ADMIN_UI.render`, call
`ADMIN_UI.start()`. Style every `m-*` class it produces (.m-pop, .is-sheet,
.m-fi*, .m-info, .m-switch, .m-veil, .m-ask, .m-btn, .m-field, .m-toast,
.m-chart parts, .m-read). Do not edit data.js or core.js; if one has a bug,
report it. Fonts only from `fonts/` by @font-face (or system-ui). No other
network. Never localStorage. Links only by plain hash through `go()`.

## Must be in every mockup

Views (names may vary with the concept; hashes fixed): `overview` (start;
also an empty or unknown hash), `reports` (Open and Hidden, with actions),
`images` (shared character images, blocked ones), `accounts` (list, search,
All/Active/Suspended), `accounts--<name>` (one account: use against limits,
actions, community, its limits), `numbers` (Use, Storage, Sharing by tabs or
similar), `features` (the ten flags, grouped, each with name, one line,
switch and info button; `flagsNote`), `limits` (defaults, grouped, with
help), `log`. Views may be shown together where the concept says so; every
hash must still land on the right thing.

- The info button works by hover, tap and keyboard (core does it); at phone
  width the box is a bottom sheet (`.m-pop.is-sheet`).
- A flag that differs from its default is marked quietly, never as an error.
- Overview answers within a glance: is anything waiting for me, who is
  online now, how is it going compared with before.
- 390 px and 1440 px designed with equal care: no sideways page scroll at
  360 px, touch targets at least 44 px on the phone, tables become lists.
- Text contrast at least 4.5:1 (the game's faintest grey #5b5b5b on black is
  too weak for text that must be read), visible keyboard focus,
  prefers-reduced-motion respected. Delete is never next to the most used
  button without distance.
- No emoji, no all-caps tracked labels above everything, no gradient
  washes, no row of identical stat cards as a reflex.

## Check before handing over

Write a Playwright script in your scratch folder (createRequire from the repo
root, `@playwright/test`, a small static server on your own port) that opens
every view at 1440x900, 390x844 and 360x740, fails on page errors and
sideways overflow, opens a flag's info box, turns a flag off (confirmation),
hides a report and restores it from Hidden. LOOK at the screenshots yourself
and improve the design at least twice. Leave final pictures in `shots/` as
`mN-desk-<view>.png` and `mN-phone-<view>.png` for overview, reports,
features (one with the info box open: `mN-desk-info.png`, `mN-phone-info.png`).
Do not commit, do not touch port 5173, change nothing outside this folder.
