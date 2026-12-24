import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import type { MapWorkerCore } from '../../src/map/worker/core';
import type { MapData } from '../../src/map/model';
import { readMm2 } from '../../src/map/mm2';
import type { View } from '../../src/map/view';
import { MapGuide } from '../core/map-guide';

const map: MapData = await readMm2(new Uint8Array(readFileSync(new URL('../../public/map/arda.mm2', import.meta.url))));
const here = map.names.indexOf('Sign of the Prancing Pony Inn');
const shop = map.names.indexOf('Weapon Shop');
const over = (room: number): View => ({ x: map.x[room]! + 0.5, y: map.y[room]! + 0.5, zoom: 0.4, layer: map.z[room]! });

afterEach(() => void vi.useRealTimers());

// Whoever walks while the view glides back from the way it showed is followed, and not left where they stood.
it.each([0, 900, 1800, 1900, 4000])('the map follows who walks %i ms after a way was chosen', async (ms) => {
  vi.useFakeTimers();
  const core = { map, view: over(here), tracker: { current: { room: here }, learned: new Map() }, setOver: () => {} };
  const guide = new MapGuide(core as unknown as MapWorkerCore, () => {}, () => Date.now());
  guide.told({ t: 'init', width: 600, height: 400 });
  guide.said({ t: 'status', room: here });
  guide.handle({ t: 'way', to: shop, look: true });
  await vi.advanceTimersByTimeAsync(ms);
  const far = map.names.indexOf('Small Cave');
  // (The worker follows by itself, then says so.)
  core.tracker.current.room = far;
  core.view = { ...over(far), zoom: core.view.zoom };
  guide.said({ t: 'status', room: far });
  await vi.advanceTimersByTimeAsync(5000);
  expect([Math.floor(core.view.x), Math.floor(core.view.y), core.view.layer]).toEqual([map.x[far], map.y[far], map.z[far]]);
  expect(core.view.zoom).toBeCloseTo(0.4);
});

it('what was found is marked while the search is open, and after it only what was kept', () => {
  vi.useFakeTimers();
  let found: { rooms: readonly number[] } | undefined;
  const core = { map, view: over(here), tracker: { current: { room: here }, learned: new Map() }, setOver: (o: { found?: typeof found } | null) => void (found = o?.found) };
  const guide = new MapGuide(core as unknown as MapWorkerCore, () => {}, () => Date.now());
  guide.told({ t: 'init', width: 600, height: 400 });
  const seek = (text: string): void => guide.handle({ t: 'seek', n: 1, query: { text } });
  seek('smith');
  const all = found!.rooms.length;
  expect(all).toBeGreaterThan(2);
  guide.handle({ t: 'kept' });
  expect(found).toBeUndefined();
  seek('smith');
  guide.handle({ t: 'keep', room: shop });
  guide.handle({ t: 'kept' });
  expect(found!.rooms).toEqual([shop]);
  // Another search over it, closed again.
  seek('sage');
  expect(found!.rooms.length).not.toBe(all);
  guide.handle({ t: 'kept' });
  expect(found!.rooms).toEqual([shop]);
  seek('smith');
  guide.handle({ t: 'keep', room: null });
  guide.handle({ t: 'kept' });
  expect(found!.rooms).toHaveLength(all);
  guide.handle({ t: 'unmark', all: true });
  guide.handle({ t: 'kept' });
  expect(found).toBeUndefined();
});
