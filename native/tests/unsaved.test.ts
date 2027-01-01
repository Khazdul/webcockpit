// A disk that takes nothing, and one that takes its time: what is told, and what comes of the texts.

import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FileProfiles } from '../core/profiles';
import { AGAIN_MS, REMIND_MS, Unsaved } from '../core/unsaved';

const disk = new Map<string, string>();
let full = false;
/** Set: the disk does a thing only when it is told to. */
let slow: (() => void)[] | null = null;
const said: string[] = [];
const marks: (string | null)[] = [];
const done = async <T>(fn: () => T): Promise<T> => {
  if (slow) await new Promise<void>((r) => slow!.push(r));
  return fn();
};
const write = (p: string, t: string): Promise<void> => done(() => {
  if (full) throw new Error(`${p}: No space left on device`);
  disk.set(p, t);
});
Object.assign(globalThis, {
  answered: async (start: (id: number) => Promise<void>) => start(1),
  host: {
    write: (_: number, p: string, t: string) => write(p, t), read: (p: string) => disk.get(p) ?? null, changed: () => 1, remove: (_: number, p: string) => done(() => void disk.delete(p)),
    list: (dir: string) => [...disk.keys()].filter((p) => p.startsWith(`${dir}/`)).map((p) => p.slice(dir.length + 1)),
  },
});
const settle = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

beforeEach(() => {
  vi.useFakeTimers();
  disk.clear();
  disk.set('profiles/default.tin', '#nop old\n');
  full = false;
  slow = null;
  said.length = marks.length = 0;
});
afterEach(() => void vi.useRealTimers());
const made = (): Unsaved => new Unsaved({ say: (t) => said.push(t), mark: (w) => marks.push(w), write });

it('keeps what the disk does not take, says so, and saves it later', async () => {
  const u = made();
  const p = new FileProfiles(u);
  full = true;
  await p.save('default', '#nop new\n');
  await p.save('default', '#nop newer\n');
  await settle();
  expect(said.length).toBe(1);
  expect(said[0]).toContain('No space left');
  expect(marks.length).toBe(1);
  // The app reads what it wrote, not what lies there.
  expect(await p.text('default')).toBe('#nop newer\n');
  expect(disk.get('profiles/default.tin')).toBe('#nop old\n');
  vi.advanceTimersByTime(REMIND_MS + 1);
  await settle();
  expect(said.length).toBe(2);
  // The store's trouble is another: the mark stays until both are over.
  u.set('data', 'database or disk is full');
  full = false;
  vi.advanceTimersByTime(AGAIN_MS + 1);
  await settle();
  expect(disk.get('profiles/default.tin')).toBe('#nop newer\n');
  expect(marks.at(-1)).toBe('database or disk is full');
  u.set('data', null);
  expect(marks.at(-1)).toBe(null);
  expect(said.at(-1)).toBe('Everything is saved again.');
});

it('does not wait for a slow disk, and reads what is on its way there', async () => {
  const u = made();
  const p = new FileProfiles(u);
  slow = [];
  await p.save('default', '#nop 1\n');
  await p.save('default', '#nop 2\n');
  expect(await p.text('default')).toBe('#nop 2\n');
  expect(disk.get('profiles/default.tin')).toBe('#nop old\n');
  let idle = false;
  void u.idle().then(() => (idle = true));
  slow.shift()!();
  await settle();
  // The first is there; the second is still the one that counts.
  expect([disk.get('profiles/default.tin'), await p.text('default'), idle]).toEqual(['#nop 1\n', '#nop 2\n', false]);
  slow.shift()!();
  await settle();
  expect([disk.get('profiles/default.tin'), u.waiting('profiles/default.tin'), idle]).toEqual(['#nop 2\n', undefined, true]);
  expect(said).toEqual([]);
});

it('has a new folder’s first profiles before the disk has them', async () => {
  disk.clear();
  slow = [];
  const p = new FileProfiles(made());
  expect(await p.names()).toContain('default');
  expect(await p.text('default')).toBeTruthy();
  expect(disk.size).toBe(0);
});

it('gives a profile a new name only when the new file is there', async () => {
  const p = new FileProfiles(made());
  await p.create('one', '#nop one\n');
  full = true;
  await expect(p.rename('one', 'two')).rejects.toThrow('No space');
  expect(await p.names()).toEqual(['default', 'one']);
  full = false;
  slow = [];
  const renamed = p.rename('one', 'two');
  await settle();
  expect([...disk.keys()]).toEqual(['profiles/default.tin', 'profiles/one.tin']);
  slow.shift()!();
  await settle();
  expect([...disk.keys()]).toEqual(['profiles/default.tin', 'profiles/one.tin', 'profiles/two.tin']);
  slow.shift()!();
  await renamed;
  expect(disk.get('profiles/two.tin')).toBe('#nop one\n');
  expect(disk.has('profiles/one.tin')).toBe(false);
});
