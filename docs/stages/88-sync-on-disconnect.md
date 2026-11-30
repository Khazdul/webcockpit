# Stage 88: Sync on the game connection's end

**Status: done. Released 0.29.1 (2026-11-30); the owner verified it live.**

## The problem

A player who quits in the game (MUME closes the connection) but stays in
the cockpit view is still "in play" for the account sync
(`src/core/playing.ts` follows the view, not the connection). The
character record's closing snapshot, and the last Comm, timers, settings
and script data, then wait for the 5-minute play schedule. The owner saw
a stale character on his phone right after quitting on the desktop. Only
Exit session pushed at once.

## Plan (ADR 0152 addendum of 2026-11-30)

1. A `character` write notes the 5 s sync in play too: its writes are
   rare (the login poll, at most one per 5 minutes, a rent, the game's
   end).
2. The end of this tab's live game connection is a sync moment: a tiny
   dependency-free signal `src/core/game-ended.ts` (`noteGameEnded` /
   `onGameEnded`), called by the App on `conn.state` → `disconnected`
   (not a replay, not a log player App). The sync runtime listens and
   syncs 5 s later; the collector's closing snapshot, written at once on
   the disconnect, moves that timer on with its own note, so one sync
   carries it. Nothing on the game path awaits anything.
3. Unchanged: pulled changes stay held while the cockpit is the view; a
   tab closed mid-game (planned: stage 89).

## Tasks

- [x] `src/core/game-ended.ts`; the App notes a live disconnect
- [x] The runtime: `character` always `soon()`; `onGameEnded` → `soon()`; header comment
- [x] Unit tests: a character write in play syncs at 5 s; the game's end syncs at 5 s (one sync with the closing snapshot); a replay's end notes nothing
- [x] Typecheck, unit tests, the sync and characters e2e specs
- [x] ADR 0152 addendum, ADR 0180 note
- [x] The owner's test

## Test guide

1. On the desktop, logged in to your account, play a character for a bit.
2. Quit in the game (`quit`, or rent) and stay in the cockpit view: do
   not press Exit session.
3. Within about 10 s, open the Characters page on the phone (or reload
   it if it is already open).
4. Expect the character's record updated: the room, the stats and the
   time of the game you just left, not the state from minutes before.

Feedback wanted: is the record on the phone current every time, and does
anything feel slower when the connection closes?

## Owner feedback

- 2026-11-30: verified live in production (quit in the game on the
  desktop, the character updated on the phone). No further remarks.
