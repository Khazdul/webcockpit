// A disk that takes nothing: what is told, and what comes of the texts.

import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FileProfiles } from '../core/profiles';
import { AGAIN_MS, REMIND_MS, Unsaved } from '../core/unsaved';

const disk = new Map<string, string>([['profiles/default.tin', '#nop old\n']]);
let full = false;
const said: string[] = [];
const marks: (string | null)[] = [];
const write = (p: string, t: string): void => {
  if (full) throw new Error(`${p}: No space left on device`);
  disk.set(p, t);
};
Object.assign(globalThis, { host: { write, read: (p: string) => disk.get(p) ?? null, list: () => ['default.tin'], changed: () => 1, remove: (p: string) => disk.delete(p) } });

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it('keeps what the disk does not take, says so, and saves it later', async () => {
  const u = new Unsaved({ say: (t) => said.push(t), mark: (w) => marks.push(w), write });
  const p = new FileProfiles(u);
  full = true;
  await p.save('default', '#nop new\n');
  await p.save('default', '#nop newer\n');
  expect(said.length).toBe(1);
  expect(said[0]).toContain('No space left');
  expect(marks.length).toBe(1);
  // The app reads what it wrote, not what lies there.
  expect(await p.text('default')).toBe('#nop newer\n');
  expect(disk.get('profiles/default.tin')).toBe('#nop old\n');
  vi.advanceTimersByTime(REMIND_MS + 1);
  expect(said.length).toBe(2);
  // The store's trouble is another: the mark stays until both are over.
  u.set('data', 'database or disk is full');
  full = false;
  vi.advanceTimersByTime(AGAIN_MS + 1);
  expect(disk.get('profiles/default.tin')).toBe('#nop newer\n');
  expect(marks.at(-1)).toBe('database or disk is full');
  u.set('data', null);
  expect(marks.at(-1)).toBe(null);
  expect(said.at(-1)).toBe('Everything is saved again.');
});
