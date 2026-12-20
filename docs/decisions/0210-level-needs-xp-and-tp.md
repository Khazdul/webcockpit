# 0210 — A level needs its XP and its TP

- Status: Accepted (2026-12-20), a fix outside the stages (the owner,
  2026-12-20: a downloaded runlog said level 28 for a level 26 character;
  "make the fix").
- Context: the level was derived from XP alone (`levelFromXp`; ADR 0016
  "Game data", ADR 0018 "Level", Inv §2.2), because `Char.StatusVars.level`
  is not resent after a death's level-drop. MUME gives a level only when
  the character has both the XP and the TP for it. The owner's runlog of
  2026-12-20 (Riekor):
  `Char.StatusVars {"level":26,"next-level-tp":45400,"next-level-xp":6540000,…}`,
  `Char.Vitals {"xp":7349159,"tp":43492,…}` and the game's own words
  "You need 0 exp. points and 1,908 travel points to reach the next
  level". 7,349,159 XP is past level 28's 7,340,000, so every place that
  asked `levelFromXp` said 28: the run's `run_start`, History, the export,
  Statistics, the Character pane (whose TP bar was drawn through level 28
  and stood empty) and the character record.
- Checked against the 12 characters in the owner's runlogs (levels 1–74,
  a troll among them): `next-level-tp` is the TP table's value for the
  next level in every one (the troll's a tenth), and each has at least
  the TP of its own level.
- Extends: ADR 0016 "Game data", ADR 0018 "Level" (both said "from XP").
- Related: `src/gmcp/levels.ts` (`levelOf`, `levelFromTp`),
  `src/gmcp/char.ts`, `src/gmcp/character-record.ts`,
  `src/runs/events.ts`, `src/runs/stats.ts`,
  `tests/unit/gmcp-levels.test.ts`.

## Decision

1. **The level is the lower of two.** `levelOf(xp, tp, race)` is the
   lower of the level the XP gives and the level the TP allows
   (`levelFromTp`, a troll's thresholds × 0.1). `levelFromXp` stays, as
   the XP scale only (the Statistics ruler).
2. **The TP caps only when the race is known.** A troll needs a tenth of
   the TP, so TP without a race would put a troll far too low. With the
   TP or the race unknown the XP decides alone, as before. StatusVars
   (with the race) comes before the first Vitals at login, so this is the
   rare case.
3. **StatusVars' level is still not the source.** It is not resent after
   a death, so it stays the fallback while the XP is unknown, as before.
4. **The Character pane.** Level from `levelOf`. Both bars run through
   that level: with the XP already past it the XP bar is full and "to
   next" is 0 (the game's "You need 0 exp. points"), and the TP bar shows
   the way left.
5. **Run events.** The deriver keeps the race from StatusVars (dropped
   when Char.Name names another character) and takes the level from
   `levelOf` after each Vitals, whether the XP or the TP came: a
   `level_up` is written when the missing TP arrives, and none when XP
   alone passes a threshold. A race that arrives after the first Vitals
   can only lower the level, which is never an event.
6. **Statistics.** A run's events carry no race, so the model takes the
   lower of the level its events carried (which knows the TP) and the
   level the XP now gives (which follows a death's drop).
7. **The character record.** An `info` answer's level still wins; without
   one, `levelOf`.
8. **Runs already stored are not rewritten.** Their `run_start` and
   summary keep the level written then; a run of a character whose XP was
   ahead of its TP still says the higher level. No migration: the events
   hold no race to recompute with, and the case is rare.
9. **The demo runs** (`tests/fixtures/runs-demo.gen.ts`): the invented
   Gittan had level 14's XP and level 8's TP; the TP is now level 14's
   and the backup regenerated. The generator now holds the view the logs
   were recorded with (stage 6's defaults) instead of asking for today's
   defaults: the player's tests play them as logs older than the dock
   looks, and a regeneration with today's view broke 13 of them.
