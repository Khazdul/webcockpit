# Stage 104: The character's sex from GMCP

Status: Done (2026-12-12), tested by the owner on the dev server; merged to `main`, not released. Not to be released yet: the owner plans
more sessions of other changes before the next release.

## Why (the owner, 2026-12-12)

MUME's change log: "Added sex as a field to GMCP Char.StatusVars to better
enable portraits." The owner's runlog of 2026-12-12 (Rasta) shows it at
login, right after Char.Name:

    Char.StatusVars {"fullname":"Rasta Fari","level":74,"name":"Rasta",…,"race":"Orc","sex":"male",…,"subrace":"Tarkhnarb Orc"}

Until now GMCP had no sex, so stage 77 part E2 (ADR 0166 addendum 13)
probed for it with three hidden `info`s at login, remembered it per name
and read a typed `info`. The owner: handle it from GMCP now, and remove
the probe (2026-12-12).

## Plan

1. **GMCP is the source.** A `sex` in Char.StatusVars (`male`/`female`,
   case ignored; anything else is no sex) sets `game.sex` at once. It
   wins over the memory, the typed `info` line and the character record's
   seed; while GMCP has given the current character's sex, the line and
   the seed change nothing. It is remembered per name as before (not in a
   replay), so an old log or a server without the field still finds it.
2. **The probe goes.** `sexProbeCommand`, the filter's `'sex'` kind,
   `foundSex`, the poll's probe bookkeeping, `PROBE_MIN_ROWS`,
   `needSex`/`sexFailed`/`sexProbeFailed` and the memory's `unknown`
   state (an old stored `unknown` is read as nothing). The login poll
   (`info <format>`, with %B, %b, %P) is unchanged.
3. **Kept as fallback:** the per-name memory, the typed `info` line, the
   character record's seed. They matter only for old runlogs and a
   server without the field.
4. **ADR 0207**, and an addendum to ADR 0166 pointing to it (addendum 13
   points 68, 69, 74 superseded). Comments in `sex.ts`, `state.ts`,
   `info-poll.ts`, `info-filter.ts`, `portrait.ts` brought up to date.
5. **Tests:** unit tests for the GMCP path (sets, overrides memory and
   line, replay not remembered, other values ignored, a new Char.Name);
   the probe's tests removed; an e2e that replays a short log with the
   StatusVars `sex` field and sees `data-sex="female"` on the card.

## Tasks

- [x] GMCP `sex` → `game.sex`, winning over the fallbacks (a StatusVars
      sex before Char.Name, or naming another character, waits for that
      Char.Name: ADR 0207 point 3)
- [x] The probe removed from poll, filter, state and App (and the video
      recorder's check for it)
- [x] Unit and e2e tests (`tests/fixtures/sex-gmcp.log`, a synthetic log)
- [x] ADR 0207, ADR 0166 addendum 49, comments
- [x] Typecheck, unit (6989 passed), `character-card.spec.ts` (64 passed)
- [x] Merged to `main` (no release, nothing pushed)

## Test guide (for the owner)

Restart the dev server on 5173 first (it keeps the version it started with).

1. **A known character:** log in with Rasta. The card shows the man at
   once. No hidden `info` goes to the game at login: only the usual
   poll (nothing extra in the text, no pager).
2. **A woman, or a character never played here:** log in with a female
   character, ideally after clearing `wc.charSex.v1` in local storage
   (DevTools → Application). The card shows the woman from the first
   frame, with no `info` typed.
3. **Replay:** play back today's runlog (`Rasta-2026-12-12T20-21-47.log`).
   The card shows the man.

Feedback wanted: that the right sex shows at once for every character you
try, and whether anything at login looks different from before.

## Owner feedback

2026-12-12: points 1–4 of the test guide verified on the dev server.
Nothing to change. Not released: the owner continues with other changes
in new sessions before anything is published.
