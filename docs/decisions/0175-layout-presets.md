# 0175 — Layout presets and Previous layout

Date: 2026-11-28. Status: accepted (stage 81 part B). Related: ADR 0010
(settings and the layout model), ADR 0053 (script panes, temporary
panes), ADR 0064 and 0067 (lanes and spans), ADR 0078 and 0092 (the
default layout), ADR 0099 (the Panes popup), ADR 0108 (popup focus and
keys), ADR 0136 (the phone's own layout), ADR 0152 (settings sync),
ADR 0167 (the UI pane out of the menu), `docs/stages/81-presets-and-comm-tokens.md`.

## Context

The owner wants the Panes popup to offer a few ready layouts that set
which built-in panes show, where they sit and how they look (tint, frame,
glass), applied with one click and undoable. Script panes are left alone.
"Standard" (today's default) replaces "Reset layout" and its confirm. The
owner will tune the presets by hand later, so they must be plain data in
one file.

## Decision

### Where they live

- `src/layout/presets.ts`: plain data. Each preset has an `id`
  (`standard`, `pvp`, `airy`), a `label`, a one-line `description` (the
  row's tooltip and accessible description), a full `LayoutModel` with
  every built-in pane exactly once and no script pane, and the
  `PaneSettings` of every built-in pane. Standard is built from
  `defaultLayout()` (without the bundled Map search pane, a script pane)
  and `DEFAULT_SETTINGS.panes`, so it follows the default if that changes.
- `src/layout/preset-state.ts`: the logic. A preset and the undo slot are
  both a `LayoutSnapshot` (`src/settings/types.ts`): `{ layout, panes }`,
  the built-in panes' part of the layout (`builtinLayout`,
  `src/layout/types.ts`: script panes removed, docks normalised) and their
  toggles.
- A unit test runs every preset through `migrateLayout` (what the store
  does to every layout) and the allocator at 188 × 52 and 134 × 37 cells
  (1920 × 1080 and 1366 × 768): a preset must come out unchanged and show
  every pane it switches on. A hand edit that the store would repair, or
  that drops a pane on a small screen, fails there.

### Applying

- One click applies at once: the built-in panes take the preset's places
  and toggles. Script panes keep their place: the same dock, the same lane
  or span and index (clamped); a span in a dock that now has one lane
  joins that lane (the head at the front, the tail at the end); a lane
  index the preset lacks becomes a new lane at the old lane's width; a
  floating script pane keeps its index in the stack. Their toggles are
  not touched.
- A preset that matches what is shown changes nothing (the undo slot
  keeps what it had).
- Standard is the reset: it also forgets the places of temporary script
  panes (`forgetTempPlaces`), as Reset layout did. PvP and Airy do not.
  `resetLayout()` in `src/menubar/panes-popup.ts` stays as the name for
  the reset and applies Standard (it had no other caller left; the log
  player's own Reset layout, `src/player/viewer.ts`, is a different thing and
  unchanged).

### The undo slot

- `Settings.layoutUndo: LayoutSnapshot | null`, one slot, null by
  default. Additive: no settings version bump. `migrateLayoutUndo` takes
  anything: null unless it holds a layout with `docks`; the layout is
  repaired as any stored one and cut to its built-in panes; each built-in
  pane's toggles are validated, a damaged entry takes the default.
- Applying a preset stores the state it replaces. "Previous layout"
  swaps: the slot is applied, and the state it replaced becomes the slot,
  so pressing it again goes back. The row shows only while the slot
  exists and differs from what is shown.
- It is part of the settings record, so it is saved in IndexedDB,
  survives a reload, and syncs with the account like the layout itself
  (ADR 0152: one settings item per device type, last writer). Keeping it
  next to the layout it undoes means another device of the same type
  gets a consistent pair; a device-local slot could undo to a layout the
  synced settings no longer had. It is not in a VIEW record
  (`ViewSnapshot` picks named sections).

### Matching

- The popup marks the preset whose state equals the current one
  (`aria-checked`, a dot), compared by structure: canonical JSON with
  sorted keys of the built-in panes' layout and toggles. Any drag,
  resize, tint or switch makes it unmarked until a preset is picked
  again.

### The popup

- A "Layouts" section under the pane rows (subhead like "Script panes",
  a line above it): Standard, PvP, Airy as `role="radio"` rows in a
  `radiogroup`, then "Previous layout" (↶). The old foot with Reset layout
  and its inline confirm is gone. ↑↓ move over every visible row, Enter or
  Space press, Tab wraps, Esc closes (ADR 0108 as before).
- When rows come or go (Previous layout, script panes) the popup asks the
  bar to place it again, so it grows upwards and never covers the bar.
- Desktop only: the phone has no Panes popup (`#panes` opens its settings
  page) and its layout is its own (ADR 0136); presets do not touch
  `Settings.phone`.

## Consequences

- The owner tunes a preset by editing numbers in one file; the unit test
  says at once when a value would be repaired or a pane dropped.
- One slot only: two presets in a row lose the player's own layout
  (Previous layout then toggles between the two presets). Accepted for
  simplicity, as the owner asked for "what you had before the last
  preset".
- A hand-made layout is never named; it is just "no preset marked".

## Addendum (2026-11-28): trying presets in turn keeps your own layout

Applying a preset while another preset is shown keeps the undo slot when
the slot holds a layout that is no preset (the player's own). So
own → Airy → PvP → Standard still gives the own layout back on "Previous
layout". When the slot holds a preset, it is replaced as before.

## Addendum: presets carry the dock look (stage 82, 2026-11-29, ADR 0178)

`LayoutPreset.dockLook` sets everything of `dockLook` but the theme:
Standard and PvP Plain, border on, glass; Airy border off, clear.
`presetState(p, current)` fills a preset's missing keys from the current
look so `activePreset` still matches; the undo slot keeps the whole dock
look, theme included, and an old slot without one leaves the look alone.
PvP's red fight panes show their colour only when floating.

## Addendum: Default and the player's own layouts replace the presets (stage 83 part K, 2026-11-29)

The owner's feedback on stage 82: one bundled layout, Default, to go
back to, and layouts of one's own saved under a name, up to three.

- Standard, PvP and Airy are removed. `src/layout/presets.ts` holds
  `defaultNamedLayout()`: `defaultLayout()` without script panes,
  `DEFAULT_SETTINGS`' built-in pane entries and `DEFAULT_DOCK_LOOK`
  without the theme, which is exactly what Standard held. Default is the
  reset and forgets the temporary panes' places.
- `Settings.savedLayouts: SavedLayout[]` (`{ name, layout, panes,
  dockLook }`, the dock look's colour, border and background): at most
  three, a name of 1–24 characters, unique without regard to case, not
  "Default". In the settings record, so saved in IndexedDB and synced
  (ADR 0152). Settings version 12: the shape only gains the list, and
  the bump keeps a version 11 tab from writing the record back without
  it. `migrateSavedLayouts` repairs every entry as the undo slot is
  repaired and drops what cannot be a layout.
- Applying a saved layout is applying a preset: built-in panes and the
  dock look set, script panes left where they are (`withScriptPanes`),
  the replaced state in the undo slot. The addendum of 2026-11-28 holds
  for "named layouts" (Default and the saved ones) in place of
  "presets". Saving, renaming, overwriting and deleting change the list
  only: not what is shown, not the undo slot.
- Matching: every row whose state equals the present one is marked
  (`aria-current`), so a layout saved while Default shows marks both.
  The rows are buttons in a group, not radios.
- The popup: Default, the saved rows (each with Rename, Save here,
  Delete), "Save current as…" with a count, "Previous layout". Naming and
  the yes-or-no questions are look kit dialogs over the cockpit
  (`src/chrome/layout-dialogs.tsx`); a taken name is refused there;
  with three saved, saving asks which one to replace.
- The log player and the shared replay keep their own Reset layout and
  offer neither Default nor saving.

Alternatives: an inline name field in the popup (no kit to reuse, and
the popup is plain DOM outside the frame stacks); overwriting on a
duplicate name after a confirm (two meanings for one field; the row has
a button for it); keeping PvP and Airy as examples (the owner asked for
Default only).
