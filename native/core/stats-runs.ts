// What Statistics reads: the run being played with those it continues, by
// the web client's own `LiveRuns`, and an old session's events. Both are
// read a piece at a time: a run's events are thousands of records on the
// disk, and the game's text comes in on the thread that reads them.

import type { Recorder } from '../../src/capture/recorder';
import { yieldMacrotask } from '../../src/cloud/sync/engine';
import type { RunEvent, RunEventDeriver } from '../../src/runs/events';
import { RunLibrary } from '../../src/runs/library';
import { LiveRuns } from '../../src/runs/live';
import type { Session } from '../../src/runs/stitch';
import type { RunEventRecord, RunStore } from '../../src/runs/store';

/** Records read before the game's text gets its turn: well under a millisecond. */
const PIECE = 16;

/** The store, but a run's events come in pieces. */
function pieces(store: RunStore): RunStore {
  const getEvents = async (runId: string): Promise<RunEventRecord[]> => {
    const out: RunEventRecord[] = [];
    for (let from = 0; ; ) {
      const some = await new Promise<RunEventRecord[]>((done, fail) => {
        const r = store.db.transaction('runEvents', 'readonly').objectStore('runEvents').getAll(IDBKeyRange.bound([runId, from], [runId, Infinity]), PIECE);
        r.onsuccess = () => done(r.result as RunEventRecord[]);
        r.onerror = () => fail(r.error);
      });
      for (const e of some) out.push(e);
      if (some.length < PIECE) return out;
      from = some.at(-1)!.seq + 1;
      await yieldMacrotask();
    }
  };
  return Object.create(store, { getEvents: { value: getEvents } }) as RunStore;
}

/** The library, which looks for a run's chain once while the run is played: it is asked for at every kill, and all the character's runs are gone through for it. */
class PlayedLibrary extends RunLibrary {
  private kept: { id: string; chain: Session } | null = null;
  constructor(store: RunStore, private readonly playing: () => string | null) {
    super(pieces(store), { storage: null });
  }
  forget(): void {
    this.kept = null;
  }
  override async chainOf(runId: string, nowUs: number): Promise<Session | null> {
    if (this.kept?.id === runId && this.playing() === runId) return this.kept.chain;
    this.kept = null;
    const chain = await super.chainOf(runId, nowUs);
    // (Until its `run_start` is on the disk nothing says what it continues.)
    if (chain?.runs.some((r) => r.runId === runId && r.summary) && this.playing() === runId) this.kept = { id: runId, chain };
    return chain;
  }
}

/** `forget`: the stars and what the run continues are looked up again. */
export function playedRuns(o: { deriver: RunEventDeriver; recorder: Recorder; library: () => Promise<RunLibrary | null> }): { runs: LiveRuns; forget(): void } {
  let lib: PlayedLibrary | null = null;
  const runs = new LiveRuns({
    deriver: o.deriver,
    recorder: o.recorder,
    openLibrary: async () => {
      const all = await o.library();
      return all && (lib = new PlayedLibrary(all.store, () => (o.deriver.started ? o.recorder.runId : null)));
    },
  });
  return { runs, forget: () => lib?.forget() };
}

/** A session's events, in time order. */
export const eventsOf = (lib: RunLibrary, s: Session): Promise<RunEvent[]> => new RunLibrary(pieces(lib.store), { storage: null }).events(s.runs.map((r) => r.runId));
