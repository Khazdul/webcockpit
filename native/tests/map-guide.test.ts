import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import type { MapWorkerCore } from '../../src/map/worker/core';
import type { MapData } from '../../src/map/model';
import { readMm2 } from '../../src/map/mm2';
import type { View } from '../../src/map/view';
import { MapGuide } from '../../src/map/guide';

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

it('what was found is lit while the search is open; what is marked stays, and is not lit twice', () => {
  vi.useFakeTimers();
  let now: { found?: { rooms: readonly number[]; weak: number }; kept?: readonly number[] } | null = null;
  const core = { map, view: over(here), tracker: { current: { room: here }, learned: new Map() }, setOver: (o: typeof now) => void (now = o) };
  const guide = new MapGuide(core as unknown as MapWorkerCore, () => {}, () => Date.now());
  guide.told({ t: 'init', width: 600, height: 400 });
  const seek = (text: string): void => guide.handle({ t: 'seek', n: 1, query: { text } });
  seek('smith');
  const { rooms, weak } = now!.found!;
  expect(rooms.length).toBeGreaterThan(2);
  guide.handle({ t: 'marks', rooms: [rooms[1]!, shop] });
  expect(now!.kept).toEqual([rooms[1], shop]);
  expect(now!.found!.rooms).toEqual(rooms.filter((r) => r !== rooms[1] && r !== shop));
  expect(now!.found!.weak).toBeLessThan(weak);
  guide.handle({ t: 'unmark' });
  expect(now).toEqual({ kept: [rooms[1], shop] });
  guide.handle({ t: 'marks', rooms: [] });
  expect(now).toBe(null);
});

it('says when the view stands elsewhere than at the player, and goes back as near as it was', async () => {
  vi.useFakeTimers();
  const said: { t: string; on?: boolean }[] = [];
  const core = { map, view: over(here), tracker: { current: { room: here }, learned: new Map() }, setOver: () => {} };
  const guide = new MapGuide(core as unknown as MapWorkerCore, (m) => said.push(m), () => Date.now());
  const away = () => said.filter((m) => m.t === 'away').map((m) => m.on);
  guide.told({ t: 'init', width: 600, height: 400 });
  guide.looked();
  // A little: they are still about the middle (17.6 px a room).
  core.view = { ...core.view, x: core.view.x + 7 };
  guide.looked();
  expect(away()).toEqual([]);
  core.view = { ...core.view, x: core.view.x + 3 };
  guide.looked();
  guide.looked();
  expect(away()).toEqual([true]);
  core.view = { ...over(here), x: core.view.x + 60, y: core.view.y + 70, zoom: 0.6 };
  guide.looked();
  expect(away()).toEqual([true]);
  guide.handle({ t: 'home' });
  await vi.advanceTimersByTimeAsync(1000);
  guide.looked();
  expect(away()).toEqual([true, false]);
  expect(core.view).toMatchObject({ x: map.x[here]! + 0.5, y: map.y[here]! + 0.5, zoom: 0.6, layer: map.z[here] });
});

it('says that the view is home again when a route has been shown', async () => {
  vi.useFakeTimers();
  const said: { t: string; on?: boolean }[] = [];
  const core = { map, view: over(here), tracker: { current: { room: here }, learned: new Map() }, setOver: () => {} };
  const guide = new MapGuide(core as unknown as MapWorkerCore, (m) => said.push(m), () => Date.now());
  guide.told({ t: 'init', width: 600, height: 400 });
  core.view = { ...core.view, x: core.view.x + 60 };
  guide.looked();
  guide.handle({ t: 'way', to: shop, look: true });
  await vi.advanceTimersByTimeAsync(6000);
  core.view = over(here);
  guide.looked();
  expect(said.filter((m) => m.t === 'away').map((m) => m.on)).toEqual([true, false]);
});

it('a room near by is glided to, gently; one far away is faded over to; what is only lit moves nothing', async () => {
  vi.useFakeTimers();
  const core = { map, view: over(here), tracker: { current: { room: here }, learned: new Map() }, setOver: () => {} };
  const guide = new MapGuide(core as unknown as MapWorkerCore, () => {}, () => Date.now());
  const left: View[] = [];
  guide.over = (v) => void left.push(v);
  guide.told({ t: 'init', width: 600, height: 400 });
  guide.handle({ t: 'spot', room: shop, still: true });
  await vi.advanceTimersByTimeAsync(1000);
  expect(core.view).toEqual(over(here));
  guide.handle({ t: 'spot', room: shop, near: true });
  // Never more than some pixels between two pictures.
  let most = 0;
  let at = 0;
  for (let ms = 0; ms < 1000; ms += 15) {
    const was = core.view;
    await vi.advanceTimersByTimeAsync(15);
    const d = Math.hypot(core.view.x - was.x, core.view.y - was.y) * 17.6;
    if (d > 0) at = ms;
    most = Math.max(most, d);
  }
  expect(core.view).toMatchObject(over(shop));
  expect(at).toBeGreaterThan(550);
  expect(at).toBeLessThan(950);
  expect(most).toBeLessThan(13);
  expect(left).toEqual([]);
  const far = map.names.indexOf('Small Cave');
  guide.handle({ t: 'spot', room: far, near: true });
  await vi.advanceTimersByTimeAsync(30);
  expect(core.view).toMatchObject(over(far));
  expect(left).toMatchObject([over(shop)]);
  // The search is closed: back to where it was, the same way.
  guide.handle({ t: 'spot', room: null, home: true });
  await vi.advanceTimersByTimeAsync(30);
  expect(core.view).toEqual(over(here));
  expect(left.length).toBe(2);
});
