# 0182 — The Spells pane's groups as Character stones

- Status: Accepted (2026-11-30), main session; built in stage 86
- Related: stage 86 (`docs/stages/86-spells-as-stones.md`), ADR 0166
  (the Character pane; point 172: Herblores, Buffs and Debuffs as stones),
  ADR 0122 (the Spells pane), stage 77 H8 (the stone icons).

## Context

Stage 77 kept spells in the Spells pane and gave the Character card the
buffs, debuffs, herblores, flags and your own sanctuary as stones. The
owner (2026-11-30) expects many players to prefer spells as stones too,
with Blinds and others' sanctuary as exceptions only the Spells pane
shows.

## Decision

1. `character.stones.spells: 'auto' | 'always' | 'off'`, default `auto`
   (`SpellStonesMode`). A missing or invalid value reads `auto`; no
   settings version bump.
2. The mode covers the Spells pane's groups **Spells, Stored and
   Charmies**. Blinds and others' sanctuary are never stones. Your own
   sanctuary keeps its own stone and toggle.
3. Auto shows them while the Spells pane is not shown
   (`spellsPaneShown`): on a computer `panes.timers.on` is false (closed,
   not in the layout); on a phone `timers` is not on in the strip. It is
   read from settings and compared by value on each settings change, so
   opening or closing Spells updates the stones at once.
4. Display order herb, buff, spell, stored, debuff, sanct, flag, charm;
   `+n` rank spell and stored 4 (with the buffs), charm 5.
5. One icon per spell name, active or stored (`SPELL_STONE`); the colour
   tells them apart: the Spells group's (blue) and Stored's (magenta), from
   `timers.groups[g].color`. Charmies in the Charmies colour (violet), by
   name (`CHARM_STONE`), else a generic charmie.
6. A charmie stone has a full bar and no time; its tooltip says
   `Charmie · 21 min` or `Charmie · permanent`. Its × (hover; on touch a
   first tap arms it, as a herblore's, ADR 0166 point 158) and the `+n`
   list's × call the hub's `dropCharm`, the Spells pane's ×. None in a log
   player.
7. Tooltips stay short: `Spell · 3:12 left`, `Stored · 1:12:00 left`,
   or the kind alone when untimed.
8. The icons are Claude's picks from round 3
   (`notes/research/stone-icons/round3.html`, five proposals each,
   `picks3.md`), pending the owner's choice.

## Addendum 1 (2026-11-30, the owner's first look)

- Stored's Auto colour is gold (`#e2b93b` dark, `#8a6a00` light), not the
  raspberry of ADR 0122 (`#d6407e`/`#8e1a50`), which read as a debuff. It
  changes the Spells pane's Stored group too (a stored `auto` follows).
- The display order is herb, buff, debuff, sanct, flag, spell, stored,
  charm (point 4 replaced).
- The Spells pane's Spells, Stored and Charmies items draw the stones'
  icons (`spellStoneIcon`, `charmStoneIcon`), as buffs and debuffs do.
