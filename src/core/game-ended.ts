// "This tab's game connection ended" (stage 88, ADR 0152 addendum of
// 2026-11-30): the App calls `noteGameEnded` when a live connection goes to
// `disconnected` (never in a replay, never in a log player); the sync
// (src/cloud/space/runtime.ts, loaded lazily) listens and pushes 5 s later,
// with the character record's closing snapshot. Called on the game path:
// listeners only set a timer. Tiny and dependency free: the App is in the
// entry chunk.

const fns = new Set<() => void>();

/** The game connection of this tab ended (quit, a lost link). */
export function noteGameEnded(): void {
  for (const fn of [...fns]) {
    try {
      fn();
    } catch {
      /* a listener's problem */
    }
  }
}

/** Calls `fn` after every `noteGameEnded`; returns the unsubscribe. */
export function onGameEnded(fn: () => void): () => void {
  fns.add(fn);
  return () => void fns.delete(fn);
}

/** Tests: no listeners. */
export function resetGameEndedForTests(): void {
  fns.clear();
}
