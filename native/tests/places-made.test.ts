// The places' own maps are made by the real renderer, on a card that is not
// there: whatever is looked at, what is begun gets done.
import { readFileSync } from 'node:fs';
import { beforeAll, expect, it } from 'vitest';
import type { MapData } from '../../src/map/mm2';
import { readMm2 } from '../../src/map/mm2';
import { areasOf } from '../core/map3d/areas';
import { Weather } from '../core/map3d/land/weather/state';
import { StyledRenderer } from '../core/map3d/styled';

let map: MapData;
beforeAll(async () => void (map = await readMm2(new Uint8Array(readFileSync(new URL('../../public/map/arda.mm2', import.meta.url))))));

/** Answers whatever is asked of it. */
const gl = new Proxy({}, {
  get: (_t, k) => {
    if (typeof k !== 'string') return undefined;
    if (/^[A-Z0-9_]+$/.test(k)) return 4096;
    return () => (k === 'getParameter' ? 4096 : k === 'getActiveUniform' ? null : k.startsWith('get') ? (k.includes('Log') ? '' : 1) : {});
  },
  has: () => false,
});

type Loose = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
function renderer(broken = '', more: object = {}): { s: Loose; failed: string[]; begun: () => number } {
  const styles: Loose = {};
  for (const n of ['land', 'parchment', 'board']) {
    styles[n] = (h: { place?: string; weather?: unknown }) => {
      if (broken && h.place === broken) throw new Error('shader');
      let i = 0;
      return { setWorld() {}, prepare: () => ++i > 20, draw: () => 16, weather: h.weather, dispose() {}, look: { signs: {} } };
    };
  }
  const failed: string[] = [];
  const drawing = () => ({ width: 1, height: 1, data: new Uint8Array(4), close() {} });
  const host = { gl, assets: () => Promise.reject(new Error('none')), onChange() {}, styles, drawing, facing() {}, now: () => performance.now(), failed: (w: string) => failed.push(w), made() {}, ...more };
  const s = new StyledRenderer(host as never) as unknown as Loose;
  s.draw = s.renderFlat = s.keep = () => {};
  let n = 0;
  const start = s.start.bind(s);
  s.start = (...a: unknown[]) => (n++, start(...a));
  s.setPlaces(true);
  s.setMap(map);
  s.choose('land');
  return { s, failed, begun: () => n };
}
/** A picture every few ms, as over moving water, until `done`. */
async function pictures(s: Loose, room: number, done: () => boolean): Promise<boolean> {
  for (const until = performance.now() + 20_000; performance.now() < until && !done(); await new Promise((r) => setTimeout(r, 8))) {
    s.placed(map, room);
    s.render({ x: 0, y: 0, zoom: 1, layer: 0 });
  }
  return done();
}
const place = (id: string) => areasOf(map).list.find((a) => a.place.id === id)!;

it('another look is made while one is in a place and looks outside', async () => {
  const { s, begun } = renderer();
  const moria = place('moria');
  const inside = moria.rooms[500]!;
  expect(await pictures(s, inside, () => s.on?.part === 'moria' && s.spare.has('land'))).toBe(true);
  s.look(moria.gates[0]!.outside);
  expect(await pictures(s, inside, () => s.on?.part === 'land')).toBe(true);
  const before = begun();
  s.choose('parchment');
  expect(await pictures(s, inside, () => s.on?.name === 'parchment')).toBe(true);
  expect(begun() - before).toBeLessThan(5);
}, 90_000);

it('a place that the card cannot draw leaves the 3D map, all in one', async () => {
  const { s, failed } = renderer('moria');
  expect(await pictures(s, place('moria').rooms[500]!, () => !!s.on)).toBe(true);
  expect(failed).toEqual([]);
  expect(s.on.part).toBe('');
  expect(s.on.name).toBe('land');
}, 90_000);

it('one weather is over all the maps, and goes on from the one to the other', async () => {
  const { s } = renderer();
  const bree = place('bree');
  expect(await pictures(s, bree.gates[0]!.outside, () => s.on?.part === 'land' && s.spare.has('bree'))).toBe(true);
  expect(s.on.style.weather).toBeInstanceOf(Weather);
  expect(s.spare.get('bree').style.weather).toBe(s.on.style.weather);
}, 90_000);

/** What `s` makes from now on waits until `open()`; `begun`: what that is. */
function shut(s: Loose, begun: unknown[] = []): () => void {
  const make = s.make.bind(s);
  let waits = true;
  s.make = function (...a: unknown[]) {
    begun.push(a[2]);
    return later(a);
  };
  function* later(a: unknown[]): Generator<unknown> {
    while (waits) yield true;
    yield* make(...a);
  }
  return () => void (waits = false);
}

it('carried off to a map that is not made, the simple map has them till it is, never a dark one', async () => {
  const { s } = renderer();
  const home = place('bree').rooms[50]!;
  expect(await pictures(s, home, () => s.on?.part === 'bree' && !s.work)).toBe(true);
  const was = s.on;
  const begun: unknown[] = [];
  const open = shut(s, begun);
  const far = place('moria').rooms[500]!;
  expect(await pictures(s, far, () => s.making === 'moria')).toBe(true);
  // (For a moment the old one stands, with nobody on it.)
  expect([s.shows, s.owns]).toEqual(['bree', 'moria']);
  expect(await pictures(s, far, () => s.plain)).toBe(true);
  // Every room is where the map file has it, and hands and boxes go by the flat map.
  expect(s.placed(map, far)).toBe(map);
  expect([s.shows, s.turns, s.projection, s.lens]).toEqual(['', false, undefined, null]);
  // Back before it is made: the one that was is there still, and is not made again.
  expect(await pictures(s, home, () => !s.plain)).toBe(true);
  expect(s.on).toBe(was);
  expect(await pictures(s, far, () => s.plain)).toBe(true);
  open();
  expect(await pictures(s, far, () => s.on.part === 'moria')).toBe(true);
  expect([s.making, s.plain, s.due, s.shows]).toEqual(['', false, false, 'moria']);
  expect(s.spare.get('bree')).toBe(was);
  // (What was left half made each time was gone on with.)
  expect(await pictures(s, far, () => !s.work)).toBe(true);
  expect(begun.filter((p) => p === 'moria').length).toBe(1);
  expect(begun.length).toBe(new Set(begun).size);
}, 90_000);

it('one who looks at a map that is not made is on the simple one at once, and home again on theirs', async () => {
  const { s } = renderer();
  const room = place('bree').rooms[50]!;
  expect(await pictures(s, room, () => s.on?.part === 'bree' && !s.work)).toBe(true);
  const open = shut(s);
  const there = place('moria').rooms[500]!;
  expect(s.look(there)).toBe(false);
  expect(await pictures(s, room, () => s.plain)).toBe(true);
  // (Anything else is there for the next picture.)
  expect(s.look(place('rivendell').rooms[50]!)).toBe(true);
  s.look(null);
  expect(await pictures(s, room, () => !s.plain && s.shows === 'bree')).toBe(true);
  s.look(there);
  open();
  expect(await pictures(s, room, () => s.shows === 'moria')).toBe(true);
}, 90_000);

it('while all is quiet, and on mains, the other places are made too, and kept', async () => {
  let [mains, last] = [true, -Infinity];
  const { s } = renderer('', { mains: () => mains, lively: () => last });
  const all = () => [s.on?.part, ...s.spare.keys()].sort().join();
  const room = place('bree').rooms[50]!;
  // (The text comes: only what is near.)
  last = Infinity;
  expect(await pictures(s, room, () => s.on?.part === 'bree' && s.spare.has('land') && !s.work)).toBe(true);
  await new Promise((r) => setTimeout(r, 1500));
  expect(all()).toBe('bree,land');
  last = -Infinity;
  expect(await pictures(s, room, () => all() === 'bree,land,moria,rivendell')).toBe(true);
  expect(await pictures(s, place('moria').rooms[500]!, () => s.on.part === 'moria')).toBe(true);
  expect(all()).toBe('bree,land,moria,rivendell');
  // On the battery: what is near, and no more.
  mains = false;
  const { s: b } = renderer('', { mains: () => mains, lively: () => -Infinity });
  expect(await pictures(b, room, () => b.on?.part === 'bree' && b.spare.has('land') && !b.work)).toBe(true);
  await new Promise((r) => setTimeout(r, 1500));
  expect([...b.spare.keys()]).toEqual(['land']);
}, 90_000);

it('a look that is begun anew takes over the programs of the one before it', async () => {
  const said: string[] = [];
  const { s } = renderer('', {});
  let n = 0;
  s.h.styles.land = () => {
    const i = ++n;
    said.push(`${i} made`);
    return { setWorld() {}, prepare: () => false, draw: () => 16, dispose: () => said.push(`${i} gone`), look: { signs: {} } };
  };
  const made = async (k: number): Promise<void> => {
    while (n < k) await new Promise((r) => setTimeout(r, 2));
    await new Promise((r) => setTimeout(r, 20));
  };
  s.begin(), await made(1);
  s.begin(), s.begin(), await made(2);
  expect(said).toEqual(['1 made', '2 made', '1 gone']);
  s.choose('flat');
  expect(said.at(-1)).toBe('2 gone');
});
