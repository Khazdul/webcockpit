# 0186 — Phone and tablet: Character first, Spells off, spell stones Always; no floating z z Z

- Status: Accepted (2026-11-30), main session, on the owner's four points
- Related: ADR 0136 §5 (the strip), ADR 0140 (a tablet uses the phone's
  layout), ADR 0166 point 172 (stones), ADR 0182 (spells as stones:
  Auto, Always, Off), `src/phone/phone-defaults.ts`,
  `src/weather/worker/body.ts`.

## Context

The owner (2026-11-30): on phone and tablet the Spells pane should be off
by default, Character should be the pane shown first, and the spells'
stones should be Always. The floating "z z Z" of the weather while
asleep is disturbing: remove it entirely.

## Decision

- **A new phone** (`phoneDefaultSettings()`) has the Spells pane
  (`timers`) off in the strip and `character.stones.spells = 'always'`.
  Character was already first and on. The strip opens on its first page,
  so Character is shown first. A computer's defaults do not change.
- **One-time set 4** (`PHONE_DEFAULTS_MARK` 3 → 4) for phones and tablets
  with stored settings: Character first and on in the strip whatever the
  order, the Spells pane off in it, the other pages as they were, and the
  spell stones Always. Unlike set 2 it moves Character in an order the
  player made: this is the owner's new default for every phone and
  tablet. It is applied once; afterwards the player's own choices win, as
  with the earlier sets.
- **An unmarked tablet** (settings from before it had the phone's
  layout, ADR 0140) still gets none of sets 1–3. It gets set 4 alone,
  because the owner named the tablet. Settings sync per device type, so
  a computer's settings are never touched.
- **The floating z z Z are gone.** The body module no longer builds or
  draws the letters. Sleeping keeps its slow, breathing darkening of the
  screen edges, and resting keeps its faint one.

## Consequences

- A phone player who had the Spells pane in the strip loses it once. It
  can be turned back on in the phone's settings, and the spells show as
  Character stones meanwhile.
