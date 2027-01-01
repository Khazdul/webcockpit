// The account's sessions come by themselves (core/downloads.ts): newest first,
// never in a game, and one that cannot be had stops no other.

import { afterEach, expect, it } from 'vitest';
import type { RunCloudRow } from '../../src/cloud/runs/types';
import { type RunCloudHook, setRunCloudHook } from '../../src/runs/cloud-hook';
import { Downloads, downloading, onDownloads } from '../core/downloads';

afterEach(() => setRunCloudHook(null));

const setup = (why: Record<string, string> = {}) => {
  const rows = new Map(['a', 'b', 'c'].map((runId, i) => [runId, { runId, state: 'remote', startedUs: i } as RunCloudRow]));
  rows.set('here', { runId: 'here', state: 'up', startedUs: 9 } as RunCloudRow);
  const asked: string[] = [];
  const o = { playing: false, after: (_id: string): void => {} };
  setRunCloudHook({
    saved: () => {}, removed: () => {},
    fetch: async ([id]: readonly string[]) => {
      asked.push(id!);
      expect(downloading()).toBe(true);
      o.after(id!);
      if (why[id!]) return { ok: false, why: why[id!] };
      rows.set(id!, { ...rows.get(id!)!, state: 'up' });
      return { ok: true };
    },
  } as unknown as RunCloudHook);
  return { asked, o, why, d: new Downloads(async () => rows.values(), () => !o.playing) };
};

it('brings every one, the newest first, and says how many came', async () => {
  const { asked, d } = setup();
  const said: number[] = [];
  const off = onDownloads((n) => said.push(n));
  await Promise.all([d.run(), d.run()]);
  await d.run();
  off();
  expect(asked).toEqual(['c', 'b', 'a']);
  expect(said).toEqual([0, 3]);
  expect(downloading()).toBe(false);
});

it('stops when a game begins, and goes on after it', async () => {
  const { asked, o, d } = setup();
  o.after = () => void (o.playing = true);
  await d.run();
  await d.run();
  expect(asked).toEqual(['c']);
  o.playing = false;
  o.after = () => {};
  await d.run();
  expect(asked).toEqual(['c', 'b', 'a']);
});

it('goes past one that is gone and does not ask for it again; offline it waits', async () => {
  const { asked, why, d } = setup({ c: 'missing', b: 'offline' });
  await d.run();
  expect(asked).toEqual(['c', 'b']);
  delete why.b;
  await d.run();
  expect(asked).toEqual(['c', 'b', 'b', 'a']);
});
