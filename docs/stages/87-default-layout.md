# Stage 87: A new Default layout that also shows and hides panes

**Status: done, released 0.29.0 (2026-11-30) on the owner's word.**

## The owner's request (2026-11-30, translated)

> In the menu bar inside the game, at the bottom right, there is a Panes
> menu. When you choose a preset from it I want a preset to hold, besides
> where the panes sit, which panes are hidden or shown. Pressing a preset
> should also show or hide panes to follow the preset.
>
> The Default should place the panes roughly as in the attached picture
> (dock theme Iron, plain, glass): Character, Group, Map, Spells, Comm in
> the right dock; Statistics floating at the top right of the game. That is
> only placement. The Default has the Spells and Statistics panes hidden.

## Decisions taken (technical, the owner may overturn)

1. A layout already held each pane's on/off (ADR 0175): applying Default
   or a saved layout already shows and hides panes. Saving a layout saves
   which panes are on. Nothing new in the mechanism.
2. The Default changes (ADR 0183): right dock top to bottom Character,
   Group, Map, Spells, Comm, each the dock's full width; Statistics floats
   46 × 20 near the game pane's top right corner. On: Character, Group,
   Map, Comm. Off: Spells (its spells show as Character stones, Auto),
   Statistics, UI.
3. New users start with this Default. Existing players keep what they
   have until they choose Default ("Previous layout" undoes it).

## Tasks

- [x] `defaultLayout()`, `DEFAULT_SHARE`, default toggles, Statistics' float (ADR 0183)
- [x] Unit and e2e tests updated to the new default (vitest 6736 passed; full e2e 2384 passed, the rest load-only or not ours: `looks-own.spec.ts:193` fails on main too, `menu-sub-morph.spec.ts:174` flaky)
- [x] A damaged Spells entry in stored settings keeps Spells on (as before)
- [x] The owner's look ("tycker det ser bra ut")
- [x] A map dragged out of the dock has its frame and glass by default (ADR 0183 addendum 1)
- [x] Released 0.29.0

## Test guide

Open the game (staging), log in.

1. Panes popup (menu bar, bottom right) → **Default**. Expect the right
   dock: Character, Group, Map, Comm; no Spells pane (its spells show as
   stones on the Character card); no Statistics.
2. Switch Spells and Statistics on in the same popup. Expect Spells under
   the map, above Comm, and Statistics floating at the top right of the
   game text, as in your picture.
3. Save that as an own layout, choose Default, then your own one: the
   panes should come and go with each.
4. "Previous layout" should bring back what you had before.

Known overlap: a player whose map floats at the game's top right corner
(the old automatic map float) gets Statistics over that corner when
switching it on.

Feedback wanted: the panes' heights in the dock, Statistics' size and
place, and whether Character on by default is right for new players.

## The owner's feedback (2026-11-30, translated)

> Looks good. One small detail: a map pane dragged out of the dock should
> have borders and glass background on by default. When that is fixed,
> publish at once.

→ `panes.map` border and glass on in the defaults (ADR 0183 addendum 1).
