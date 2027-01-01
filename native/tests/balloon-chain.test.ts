// The balloons' rating after a new login: the kills of the evening so far
// count at once (the web's src/runs/live.ts `storedChainEvents`, through the
// app's own library), with a real recorder.
import { expect, it, vi } from 'vitest';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { Recorder } from '../../src/capture/recorder';
import { Bus } from '../../src/core/bus';
import type { ConnState } from '../../src/core/types';
import { type RunEvent, RunEventDeriver } from '../../src/runs/events';
import { RunLibrary } from '../../src/runs/library';
import { RunStore } from '../../src/runs/store';
import { playedRuns } from '../core/stats-runs';

vi.stubGlobal('IDBKeyRange', IDBKeyRange);

it('a run that has just started is asked for with the runs it continues', async () => {
  const bus = new Bus();
  const deriver = new RunEventDeriver().attach(bus);
  const factory = new IDBFactory();
  const recorder = new Recorder(bus, { openStore: () => RunStore.open(factory), locks: { request: (_n, _o, cb) => Promise.resolve(cb({})) }, events: deriver, win: null, flushMs: 60_000 });
  const { runs } = playedRuns({ deriver, recorder, library: async () => new RunLibrary((await recorder.getStore())!, { storage: null }) });
  const [now, stored]: Promise<RunEvent[]>[][] = [[], []];
  deriver.subscribe((e) => e.type === 'run_start' && (now!.push(runs.chainEvents()), stored!.push(runs.storedChainEvents())));
  let prev: ConnState = 'idle';
  const state = (s: ConnState): void => (bus.emit('conn.state', { state: s, prev }), void (prev = s));
  const play = (): void => {
    state('connecting');
    state('login');
    bus.emit('gmcp', { pkg: 'Char.Name', data: { name: 'Gittan' } });
    state('playing');
    bus.emit('gmcp', { pkg: 'Char.Vitals', data: { xp: 5_000_000, tp: 41_500 } });
  };
  play();
  deriver.onLine('An orc is dead! R.I.P.', Date.now() * 1000);
  state('disconnected');
  play();
  const types = async (p: Promise<RunEvent[]>): Promise<string[]> => (await p).map((e) => e.type);
  // Without the wait it is the new run alone: what the balloons were given before.
  expect(await types(now![1]!)).toEqual(['run_start']);
  expect(await types(stored![1]!)).toEqual(['run_start', 'kill', 'run_end', 'run_start']);
  recorder.dispose();
  deriver.dispose();
});
