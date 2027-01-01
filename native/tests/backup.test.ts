// The day's copy of the account: old ones are looked at only when the new one is whole.

import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Remote } from '../../src/cloud/sync/types';

const did: string[] = [];
let files: string[] = [];
let full = false;
beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ now: new Date(2026, 11, 7, 12) });
  did.length = 0;
  files = [];
  full = false;
  vi.stubGlobal('answered', async (start: (id: number) => void) => start(1));
  vi.stubGlobal('host', {
    list: (dir: string) => files.filter((f) => f.startsWith(`${dir}/`)).map((f) => f.slice(dir.length + 1)),
    write: (_: number, path: string) => {
      if (full) throw new Error('No space left on device');
      files.push(path);
      did.push(`write ${path}`);
    },
    tidyCopies: (name: string) => did.push(`tidy ${name}`),
  });
});
afterEach(() => (vi.useRealTimers(), vi.unstubAllGlobals()));

const remote = { changes: async () => ({ items: [], more: false, cursor: 0 }) } as unknown as Remote;
const run = async () => (await import('../core/backup')).backup(remote, null as never, 'ole');

it('tidies after the list is written, and not again that day', async () => {
  expect(await run()).toBe('backup/2026-12-07-ole');
  expect(did).toEqual(['write backup/2026-12-07-ole/items.json', 'tidy 2026-12-07-ole']);
  expect(await run()).toBe(null);
  expect(did.length).toBe(2);
});

it('tidies once a start where the copy was there already', async () => {
  files = ['backup/2026-12-07-ole/items.json'];
  await run();
  await run();
  expect(did).toEqual(['tidy 2026-12-07-ole']);
});

it('touches no old copy when the new one could not be written', async () => {
  full = true;
  await expect(run()).rejects.toThrow('No space');
  expect(did).toEqual([]);
});

it('is made once when two ask for it at the same time', async () => {
  const { backup } = await import('../core/backup');
  await Promise.all([backup(remote, null as never, 'ole'), backup(remote, null as never, 'ole')]);
  expect(did.length).toBe(2);
});
