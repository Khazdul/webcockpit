# Stage 86: Spells as stones in the Character pane

**Status: in progress (2026-11-30, overnight build for the owner's look on staging).**

## The owner's request (2026-11-30, translated)

> We chose to keep spells apart in the Spells pane, but many will prefer them
> as stones in the Character pane. You should be able to choose "Spells" under
> stones in the Character pane's settings. Blinds and sanctuary (on others
> than yourself) are exceptions that can only be shown in the Spells pane.
> Charmies as stones must be removable by a press (like herblores). Hovering a
> spell stone shows a tooltip: which spell, time left etc. (short). We need
> stones for everything new (each spell, charmie etc.): five alternative icons
> for each, to choose among. Three modes for spells in the Character pane:
> Auto (when the Spells pane is not shown), Always (also when the Spells pane
> is on), Off. Auto is the default.

## Decisions taken (technical, the owner may overturn)

1. "Spells" as stones covers the Spells pane's groups **Spells, Stored and
   Charmies**. Blinds and others' sanctuary stay in the Spells pane only
   (the owner's exception). Your own sanctuary keeps its own stone and
   toggle, as before.
2. One setting `character.stones.spells: 'auto' | 'always' | 'off'`,
   default `auto`; no settings version bump (a missing key reads `auto`).
3. Auto: shown while the Spells pane is not shown: on a computer, the pane
   is not in the layout (closed); on a phone, Spells is not on in the strip.
4. One icon per spell name, shared by an active spell and a stored one; a
   stored spell is drawn in the Stored colour (magenta), an active spell in
   the Spells colour (blue), a charmie in the Charmies colour (violet).
5. A charmie stone: tooltip with its name and the minutes since it was
   charmed ("permanent" for an enslaved shadow); its × (hover on a mouse, a
   tap on touch, as a herblore's) drops it, the Spells pane's × exactly.
6. Overflow (`+n`) rank: spells and stored with the buffs, charmies after.
7. Icons: five proposals per spell (the 11 timed spells besides sanctuary
   and the storable spells), per known charmie (enslaved shadow, wood elf,
   dreadful warg) and a generic charmie; my pick of each is built, the
   round page shows all five so the owner can pick another.

## Tasks

- [x] A. Model, settings and UI: `stoneView` kinds `spell`, `stored`,
      `charm`; the mode in the desktop gear and the phone settings page;
      Auto from the Spells pane's visibility; tooltips; the charmie ×;
      unit and e2e tests. (Branch `stage-86-a`. Auto reads the settings:
      `panes.timers.on` on a computer, `phone.strip` on a phone, by
      `device().phone`; `spellsPaneShown` / `spellStonesOn` in
      `character-stones.ts`.)
- [ ] I. Icons: `notes/research/stone-icons/round3.html` with five proposals
      per item, `picks3.md` with the picks, the picks in
      `src/panes/stone-icons.ts` (`SPELL_STONE`, `CHARM_STONE`).
- [ ] Merge, full unit + e2e, ADR 0182, staging deploy, test guide.

## Test guide

(written at the end of the build)
