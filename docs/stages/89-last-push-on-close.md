# Stage 89: A quick push when the tab closes mid-game

**Status: done. Released 0.29.2 (2026-11-30); the owner verified it live.**

## The problem

A player who closes the tab or the browser window mid-game, without
quitting, has the last minutes (the character's snapshot, timers,
settings, script data, today's Comm) only on this device. The full sync
that a hidden tab in play starts (pull every page, scan, seal, push one at
a time) is rarely through before the page dies. Nothing is lost (it goes
at this device's next load), but the owner's phone does not see it
meanwhile.

## Plan (ADR 0184)

1. `SyncEngine.preparePushes(kinds, {want})`: for each dirty item of the
   kinds (local hash ≠ the record's, record `synced` or none), the sealed
   blob and its base rev, with the engine's own hashing and codec; no
   pull, nothing written; the records read before the local items.
2. `src/cloud/space/last-push.ts` (`LastPush`, `lastRequests`): during a
   live game (game lock, not a replay, the sync running), 4 s after the
   first write of `character`, `timers`, `settings`, `scriptData` or
   `comm` since the last preparation, the requests are made ready: the
   played character first, then the other characters, timers, settings,
   script data, today's Comm, within 60 KiB of bodies.
3. On `pagehide`, and on hidden in play, they go out at once as
   `fetch(…, {keepalive: true, credentials: 'same-origin'})` PUTs with
   `If-Match`, nothing awaited, once per set.
4. Correctness rests on the engine: a landed push is adopted at the next
   sync, a stale one is a `409` that overwrites nothing.

## Tasks

- [x] `SyncEngine.preparePushes` and `PreparedPush`
- [x] `last-push.ts`; `remote.ts` exports `itemPath` and `putHeaders`
- [x] The runtime: `onStored` → `lastPush.noted`, `pagehide` and hidden in
      play → `fire`, cleared on leaving play and on pause, stopped with
      the page sync; the shell's `replaying()` service; header comment
- [x] Unit tests (`tests/unit/cloud-last-push.test.ts`): only dirty items,
      no writes; held and full left out; a keepalive without its record is
      adopted for each of the five kinds, a later edit goes on top; a stale
      base rev is a `409`; beside the full sync; order and budget; fired
      once, with keepalive, only in a live game of an account's space (not
      off play, the log player, a replay, paused)
- [x] e2e `tests/e2e/sync-last-push.spec.ts`: a Comm message in play is in
      the fake account right after a `pagehide`, as a PUT with no pull
      before it, once
- [x] Typecheck, unit tests, the sync and characters e2e specs
- [x] ADR 0184
- [x] Cost in play (ADR 0184 addendum): the preparation starts on idle
      (`requestIdleCallback`, 2 s timeout) and yields between items; a
      Comm piece sealed over the budget is skipped for the rest of the
      game; unit tests for both
- [x] Measured: `bench/last-push-cost.spec.ts` (results in
      `bench/results/last-push-cost.md`: no long task, no frame gap, on
      or off, at 1000 and 3000 Comm messages); `npm run bench` on `main`
      and the branch (it does not run the sync)
- [x] The owner's test

## Test guide

1. On the desktop, logged in to your account, play a character for a
   while: move around, get a tell or two, let some timers run.
2. Without quitting in the game and without Exit session, close the
   browser window (or the tab).
3. Within about 10 s, open the Characters page on the phone (or reload
   it if it is already open). Expect the character's record updated: the
   room, the stats and the time of the moment you closed the window.
4. On the phone, open Comm: the tells from just before you closed the
   window should be there. If you use timers, they should be as you left
   them when you play the character on the phone.
5. Optional: open the desktop again, log in as usual, and check that
   nothing is doubled or marked as a conflict.

Feedback wanted: is the phone current every time after closing the
window mid-game, also in Firefox; does anything feel slower during play
(the preparation runs a few seconds after each burst of messages)?

## Owner feedback

(none yet)

## Owner feedback

- 2026-11-30: tested live in production (the browser closed mid-game,
  the phone updated): "fungerar bra". No further remarks.
