# 0188 — Character names are Unicode letters, not A–Z

- Status: Accepted (2026-12-03), fix between stages
- Related: ADR 0173 (the directory of shared looks), ADR 0180 (the
  character record), `src/gmcp/character-record.ts`,
  `shared/cloud/api.ts` (`LOOK_NAME_PATTERN`), `src/phone/login-rule.ts`.

## Context

A player's characters Endlîng and Râada never showed in Characters. MUME
names may have accented letters, but every check of a character name was
ASCII: `characterFields` dropped the record (on the store's read and the
sync's decode), the looks directory refused the report and the lookup
(client and Worker), the admin's look lookup refused the name, and the
phone's login rule did not take the name as a candidate.

## Decision

A character name is checked as Unicode letters (`\p{L}`, the `u` flag)
everywhere: `^\p{L}[\p{L}'-]{0,31}$` for the character record,
`^\p{L}{2,20}$` for the looks directory, the admin lookup and the login
rule. Keys stay `toLowerCase()` in JavaScript (never SQL `lower()`, which
is ASCII-only in SQLite). Text arrives NFC (UTF-8 or Latin-1 decoding), so
no normalisation is added; a decomposed name is still refused.

## Consequences

The record was written but dropped on every read, so each update started
from nothing: the stored record holds the latest snapshot only, its notes
and timeline lost. After the fix it shows at once and builds from there;
nothing is migrated. Account names (ADR 0145) stay ASCII.
