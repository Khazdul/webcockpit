# 0207 — The character's sex from GMCP; the probe removed

- Status: Accepted (2026-12-12), stage 104 (the owner, 2026-12-12: "handle
  it from GMCP now, and remove the probe").
- Context: MUME's change log: "Added sex as a field to GMCP
  Char.StatusVars to better enable portraits." The owner's runlog of
  2026-12-12 shows it at login, right after Char.Name:
  `Char.StatusVars {"fullname":"Rasta Fari","level":74,"name":"Rasta",…,"race":"Orc","sex":"male",…}`.
  Until then GMCP had no sex, and stage 77 part E2 (ADR 0166 addendum 13)
  sent a hidden probe, three plain `info`s beside the login poll, once per
  character, only in a window of 30 rows or more.
- Supersedes: ADR 0166 addendum 13 points 68 (one probe per character),
  69 (the probe), 74 (to see live), the probe parts of 76, 77 (a failed
  probe remembered as `unknown`) and 79 (the probe's 30 rows).
- Extends: ADR 0166 addendum 13 points 70–73 (the parser, the memory, the
  model, the typed `info`), ADR 0180 point 8 (the record's sex seeds the
  game's).
- Related: `src/gmcp/sex.ts` (`parseGmcpSex`), `src/gmcp/state.ts`
  (`statusSex`, `loadSex`), `tests/unit/gmcp-state.test.ts`,
  `tests/fixtures/sex-gmcp.log`, `tests/e2e/character-card.spec.ts`.

## Decision

1. **GMCP is the source.** A `sex` in Char.StatusVars sets `game.sex` at
   once, with the rest of that message (one `char` change). `male` and
   `female` are read with case and outer spaces ignored; any other value
   (or none) is no sex and changes nothing: neither a known sex nor the
   memory is cleared by it.
2. **It wins.** While GMCP has given the sex of the character being
   played, the fallbacks change nothing: the memory loaded at Char.Name is
   overridden by it, and a later typed `info` line or the character
   record's seed is ignored. A later StatusVars `sex` still applies.
3. **Whose sex it is.** The character is Char.Name's, as the state knows
   it. StatusVars also carries a `name`, but it is not trusted over
   Char.Name; it only guards against giving one character's sex to
   another:
   - With no Char.Name yet, a StatusVars sex waits, and is taken at the
     next Char.Name (over that name's memory), if the StatusVars named no
     one or named that character.
   - A StatusVars whose `name` differs from Char.Name's (another
     character's message before its own Char.Name) waits the same way and
     does not touch the current character.
   - Any Char.Name takes or drops what waits; a new connection or a live
     disconnect drops it and forgets the GMCP state with the character.
4. **Remembered as before.** The sex from GMCP is written to the per-name
   memory (`wc.charSex.v1`), not in a replay, and only when it changes
   (StatusVars come again with each level), so an old runlog or a server
   without the field still finds it.
5. **The fallbacks stay,** for old runlogs and a server without the field,
   unchanged: the memory loaded at Char.Name, a typed plain `info` whose
   race is the character's own, the character record's seed.
6. **The probe goes.** No `sexProbeCommand`, no filter kind `sex` and its
   `{`/`}` sentinels, no probe bookkeeping in the poll, no
   `PROBE_MIN_ROWS`, no `needSex`/`applySex`/`sexFailed` options, no
   `game.sexNeeded`/`sexProbeFailed`. The memory no longer has an
   `unknown` state: an old stored `unknown` is read as nothing and dropped
   at the next write. The login poll (`info <format>` with %B, %b, %P) is
   unchanged, and so is `answerFits` (the poll still goes only when its
   answer fits the window MUME is told).

## Consequences

- No hidden plain `info` is ever sent: the only command WebCockpit sends
  by itself at login is the fields poll. The pager risk of a short window
  (ADR 0166 points 75–76) is gone with it.
- A new character on a server with the field shows the right portrait at
  login, on every device, without a remembered sex.
- If MUME's StatusVars `name` ever differs from Char.Name's for the same
  character, the GMCP sex would wait and be dropped (the fallbacks still
  apply). Nothing seen so far does that; the owner's runlog has the same
  name in both.
