// The scripts' hang guard (src/scripts/guard.ts) on the app's file.

import { expect, it } from 'vitest';
import { HANG_KEY, HangGuard } from '../../src/scripts/guard';
import { runningMark } from '../core/running';

/** One start of the app after another, on the same disk. */
function disk(old: string | null = null) {
  const file = { name: '', full: false, writes: 0 };
  const items = new Map<string, string>(old === null ? [] : [[HANG_KEY, old]]);
  const start = () => {
    const left = file.name || null;
    const setRunning = (n: string) => !file.full && (file.writes++, (file.name = n), true);
    return new HangGuard(runningMark({ leftRunning: () => left, setRunning }, { getItem: (k) => items.get(k) ?? null, setItem: (k, v) => void items.set(k, v), removeItem: (k) => void items.delete(k) }) as Storage);
  };
  return { file, items, start };
}

it('names the script whose call never ended, once', () => {
  const d = disk();
  const a = d.start();
  expect(a.takeLeftover()).toBeNull();
  a.enter('outer');
  const prev = a.enter('inner');
  expect(d.file.name).toBe('inner');
  a.exit(prev);
  expect(d.file.name).toBe('outer');
  expect(d.items.size).toBe(0);
  expect(d.start().takeLeftover()).toBe('outer');
  expect(d.start().takeLeftover()).toBeNull();
});

it('a call that ends leaves nothing, and many in one task write twice', async () => {
  const d = disk();
  const g = d.start();
  for (let i = 0; i < 9; i++) g.exit(g.enter('s'));
  await Promise.resolve();
  expect(d.file).toEqual({ name: '', full: false, writes: 2 });
  expect(d.start().takeLeftover()).toBeNull();
});

it('a script that hangs as it loads is named', async () => {
  const d = disk();
  await d.start().pin('s');
  expect(d.start().takeLeftover()).toBe('s');
});

it('a name left by a version before the file counts, and so does one the file did not take', () => {
  expect(disk('s').start().takeLeftover()).toBe('s');
  const d = disk();
  d.file.full = true;
  d.start().enter('s');
  expect(d.items.get(HANG_KEY)).toBe('s');
  d.file.full = false;
  expect(d.start().takeLeftover()).toBe('s');
  expect(d.start().takeLeftover()).toBeNull();
});
