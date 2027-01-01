// The map's own thread (core/map.ts) as it gets its messages, without a window: which part of it takes which.
import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import type { FromMap, ToMap } from '../core/map';

const said: FromMap[] = [];
const same = (v: unknown): unknown => v;
Object.assign(globalThis, { host: { post: (m: FromMap) => said.push(m), pack: same, unpack: same, madeNot: () => '', system: () => 'Linux', now: () => performance.now(), inflate: (z: Uint8Array) => z } });
// Loaded here and not in the test: they are the most of its time, and no part of what it says. (The thread takes its
// `host` from the start, so it is put in place first.)
await import('../core/map');
const { readMm2 } = await import('../../src/map/mm2');
const map = await readMm2(new Uint8Array(readFileSync(new URL('../../public/map/arda.mm2', import.meta.url))));

it('a mark of a script goes when the script takes it away, and what a search lit when the search says so', async () => {
  const say = (m: ToMap): void => (globalThis as unknown as { mapMessage(m: unknown): void }).mapMessage(m);
  say({ t: 'load', req: 1, source: { kind: 'data', map, name: 'arda' } });
  await vi.waitFor(() => expect(said.some((m) => m.t === 'loaded')).toBe(true));
  const ended = (): unknown[] => said.filter((m) => m.t === 'markEnded');
  say({ t: 'mark', id: 7, target: { rooms: [5, 6] }, style: { color: 0xff00ff, blink: true, fade: 0, arrows: true }, ms: Infinity });
  expect(said.at(-1)).toEqual({ t: 'marked', id: 7, rooms: [5, 6], total: 2 });
  // The search's own word leaves the script's mark alone.
  say({ t: 'seek', n: 1, query: { text: 'smith' } });
  say({ t: 'unseek' });
  expect(ended()).toEqual([]);
  say({ t: 'unmark', id: 7 });
  expect(ended()).toEqual([{ t: 'markEnded', id: 7 }]);
});
