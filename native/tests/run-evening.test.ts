// What is played of an evening after it was saved is saved too, however the
// game ends (core/runs.ts `ended`, `sweep`): with the recorder, the deriver of
// a run's events and the library themselves, over fake-indexeddb.

import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { type LockManagerLike, Recorder } from '../../src/capture/recorder';
import { Bus } from '../../src/core/bus';
import type { ConnState } from '../../src/core/types';
import { RunEventDeriver } from '../../src/runs/events';
import { RunStore } from '../../src/runs/store';
import { Runs } from '../core/runs';

beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('IDBKeyRange', IDBKeyRange);
});
afterEach(() => vi.unstubAllGlobals());

/** One start of the app over the same data. */
async function app() {
  const bus = new Bus();
  const deriver = new RunEventDeriver().attach(bus);
  const held = new Set<string>();
  const locks: LockManagerLike = {
    async request(name, _o, fn) {
      if (held.has(name)) return fn(null);
      held.add(name);
      try {
        await fn({ name });
      } finally {
        held.delete(name);
      }
    },
  };
  const store = await RunStore.open();
  const recorder = new Recorder(bus, { events: deriver, locks, win: null, openStore: async () => store });
  const said: string[] = [];
  const runs = new Runs(recorder, locks, (t) => said.push(t));
  deriver.subscribe(() => runs.noteRun());
  let state: ConnState = 'idle';
  const go = (to: ConnState, reason?: string): void => {
    const prev = state;
    state = to;
    bus.emit('conn.state', { state: to, prev, ...(reason ? { reason } : {}) });
  };
  const gmcp = (pkg: string, data: unknown): void => bus.emit('gmcp', { pkg, data, raw: '', ts: Date.now() * 1000 } as never);
  bus.on('conn.state', (s) => void (s.state === 'disconnected' && runs.ended()));
  return {
    runs, recorder, said, store,
    async play(): Promise<void> {
      go('connecting');
      go('login');
      gmcp('Char.Name', { name: 'Gandalf', fullname: 'Gandalf the Grey' });
      go('playing');
      gmcp('Char.Vitals', { hp: 10, maxhp: 10, xp: 100, tp: 0, level: 5 });
      await recorder.flush();
      expect(recorder.runId).not.toBeNull();
    },
    async end(reason: string): Promise<void> {
      go('disconnected', reason);
      await runs.settled();
    },
    saved: async () => (await store.listRuns()).sort((a, b) => a.startedUs - b.startedUs).map((r) => !!r.saved),
  };
}

it.each(['closed by server (code 1000)', 'closed by server (code 1006)', 'disconnected by user'])('a later run of a saved evening is saved when the game ends: %s', async (reason) => {
  const a = await app();
  await a.play();
  await a.runs.rate(4);
  await a.end('disconnected by user');
  expect(await a.saved()).toEqual([true]);
  await a.play();
  await a.end(reason);
  expect(await a.saved()).toEqual([true, true]);
  expect(a.said.at(-1)).toMatch(/^Recorded: 1 min with Gandalf, saved with the rest of the evening\.$/);
  const [s] = await (await a.runs.library())!.listSessions(Date.now() * 1000);
  expect([s!.runs.length, s!.rating]).toEqual([2, 4]);
});

it('saves nothing of an evening the player has not saved', async () => {
  const a = await app();
  await a.play();
  await a.end('closed by server (code 1000)');
  await a.play();
  await a.end('closed by server (code 1006)');
  expect(await a.saved()).toEqual([false, false]);
  expect(a.said.at(-1)).toMatch(/#runs save keeps it/);
  await (await app()).runs.sweep();
  expect(await a.saved()).toEqual([false, false]);
});

it('one that is removed stays removed, and what is played after it is not saved', async () => {
  const a = await app();
  await a.play();
  await a.runs.rate(5);
  await a.end('disconnected by user');
  const lib = (await a.runs.library())!;
  await a.play();
  await lib.remove((await lib.listSessions(Date.now() * 1000))[0]!);
  await a.end('closed by server (code 1000)');
  expect(await a.saved()).toEqual([false]);
});

it('after a crash the next start saves the rest of a saved evening, and seals it', async () => {
  const a = await app();
  await a.play();
  await a.runs.rate(3);
  await a.end('disconnected by user');
  await a.play(); // and nothing more is heard of it
  expect(await a.saved()).toEqual([true, false]);
  const b = await app();
  await b.runs.sweep();
  expect(await b.saved()).toEqual([true, true]);
  expect((await b.store.listRuns()).every((r) => r.sealed)).toBe(true);
});

it('a run that is played while the start is tidied up is left to its own end', async () => {
  const a = await app();
  await a.play();
  await a.runs.rate(3);
  await a.end('disconnected by user');
  await a.play();
  await a.runs.sweep();
  expect(await a.saved()).toEqual([true, false]);
  await a.end('closed by server (code 1000)');
  expect(await a.saved()).toEqual([true, true]);
});
