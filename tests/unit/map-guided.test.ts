// The web's map worker as a whole (src/map/worker/guided.ts, ADR 0218): the core and the guide beside it.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { ToGuide } from '../../src/map/guide';
import { readMm2 } from '../../src/map/mm2';
import { MAP_PROTOCOL_VERSION, type ToCore, type WorkerToMain } from '../../src/map/protocol';
import type { Scene } from '../../src/map/scene';
import { guidedMap } from '../../src/map/worker/guided';
import { fakeMapCanvas } from './map-helpers';

const map = await readMm2(new Uint8Array(readFileSync(new URL('../../public/map/arda.mm2', import.meta.url))));
const here = map.names.indexOf('Sign of the Prancing Pony Inn');

// A message is the core's or the guide's: a script's `unmark` was once taken for the search's.
const apart: Extract<ToGuide['t'], ToCore['t']> extends never ? true : false = true;

async function guided() {
  const pointers: boolean[] = [];
  const out: WorkerToMain[] = [];
  const frames: (() => void)[] = [];
  const scenes: Scene[] = [];
  const g = guidedMap({
    createCanvas: fakeMapCanvas().createCanvas,
    post: (m) => void out.push(m),
    requestFrame: (cb) => void frames.push(cb),
    fetch: (async () => new Response('', { status: 404 })) as unknown as typeof fetch,
    now: () => performance.now(),
    createRenderer: () => ({ setMap: () => {}, setScene: (s) => void scenes.push(s), resize: () => {}, render: () => {}, dispose: () => {}, setPointers: (on) => void pointers.push(on), complete: true }),
  });
  g.handle({ t: 'init', protocol: MAP_PROTOCOL_VERSION, width: 600, height: 400, dpr: 1, assets: { kind: 'base', url: '/map/' } });
  await g.core.load(1, { kind: 'data', map, name: 'arda' });
  g.handle({ t: 'events', events: [{ k: 'gmcp', pkg: 'Room.Info', data: { id: map.serverId[here], name: map.names[here], desc: map.descs[here], exits: {} } }] });
  const draw = (): void => {
    for (const f of frames.splice(0)) f();
  };
  draw();
  const of = <T extends WorkerToMain['t']>(t: T) => out.filter((m): m is Extract<WorkerToMain, { t: T }> => m.t === t);
  return { ...g, out, of, draw, scenes, pointers };
}

it('a press on the player says what is in the room and lights it; beside every room there is none', async () => {
  expect(apart).toBe(true);
  const h = await guided();
  expect(h.of('status').at(-1)).toMatchObject({ room: here });
  h.handle({ t: 'box', n: 1, at: { x: 300, y: 200 } });
  expect(h.of('box')).toMatchObject([{ n: 1, info: { room: here, name: 'Sign of the Prancing Pony Inn', steps: 0 } }]);
  expect(h.scenes.at(-1)!.open).toBe(here);
  // The view moves: the room's square goes along, and out of the picture the box is over.
  h.handle({ t: 'pan', dx: 30, dy: 0 });
  h.draw();
  const [a, b] = [h.of('box')[0]!.rect!, h.of('boxAt').at(-1)!.rect!];
  expect(b.x - a.x).toBeCloseTo(30);
  h.handle({ t: 'pan', dx: 900, dy: 0 });
  h.draw();
  expect(h.of('boxAt').at(-1)!.rect).toBeNull();
  expect(h.scenes.at(-1)!.open).toBeUndefined();
  expect(h.of('away')).toEqual([{ t: 'away', on: true }]);
  h.handle({ t: 'pan', dx: 1e6, dy: 0 });
  h.handle({ t: 'box', n: 2, at: { x: 300, y: 200 } });
  expect(h.of('box').at(-1)).toMatchObject({ n: 2, info: null });
});

it('home: at once and without a fade for who wants nothing to move; nothing is asked of the group', async () => {
  const h = await guided();
  h.handle({ t: 'calm', on: true });
  h.handle({ t: 'pan', dx: 4000, dy: 0 });
  h.draw();
  h.handle({ t: 'home' });
  await new Promise((r) => setTimeout(r, 30));
  h.draw();
  expect(h.core.view.x).toBeCloseTo(map.x[here]! + 0.5);
  expect(h.of('away').map((m) => m.on)).toEqual([true, false]);
  expect(h.of('leap')).toEqual([]);
  expect(h.of('company')).toEqual([]);
  h.handle({ t: 'calm', on: false });
  h.handle({ t: 'pan', dx: 4000, dy: 0 });
  h.draw();
  h.handle({ t: 'home' });
  expect(h.of('leap')).toHaveLength(1);
});

// ------------------------------------------------ the group (stage 109 session 4)

const far = [...Array(map.roomCount).keys()].find((r) => map.serverId[r] !== 0 && map.z[r] === map.z[here] && Math.hypot(map.x[r]! - map.x[here]!, map.y[r]! - map.y[here]!) > 60)!;
const next = [...Array(map.roomCount).keys()].find((r) => map.serverId[r] !== 0 && map.z[r] === map.z[far] && Math.hypot(map.x[r]! - map.x[far]!, map.y[r]! - map.y[far]!) === 1)!;
const group = (room: number): ToCore => ({ t: 'events', events: [{ k: 'gmcp', pkg: 'Group.Set', data: [{ id: 1, type: 'you', name: 'Gibur' }, { id: 2, type: 'ally', name: 'Borin', mapid: map.serverId[room] }] }] });
const step = (room: number): ToCore => ({ t: 'events', events: [{ k: 'gmcp', pkg: 'Group.Update', data: { id: 2, mapid: map.serverId[room] } }] });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

it('without plates nobody is told of, and the arrows are the renderer\'s; with them the arrows go', async () => {
  const h = await guided();
  h.handle(group(far));
  h.draw();
  expect(h.of('beacons')).toEqual([]);
  expect(h.pointers).toEqual([]);
  h.handle({ t: 'plates', on: true });
  h.draw();
  expect(h.pointers).toEqual([false]);
  expect(h.of('beacons').at(-1)!.list).toMatchObject([{ id: 2, name: 'Borin', place: map.names[far] }]);
  // Drawn again with nothing changed: nothing is said.
  h.handle({ t: 'resize', width: 600, height: 400, dpr: 1 });
  await wait(40);
  h.draw();
  expect(h.of('beacons')).toHaveLength(1);
  h.handle({ t: 'plates', on: false });
  await wait(40);
  h.draw();
  expect(h.pointers).toEqual([false, true]);
  expect(h.of('beacons').at(-1)!.list).toEqual([]);
});

it('without a group nothing is ever said of one', async () => {
  const h = await guided();
  h.handle({ t: 'plates', on: true });
  for (let i = 0; i < 5; i++) {
    h.handle({ t: 'pan', dx: 3, dy: 0 });
    h.draw();
    await wait(35);
  }
  expect(h.of('beacons')).toEqual([]);
  expect(h.of('company')).toEqual([]);
});

it('follows one of the group, and a script\'s mark that takes the view ends it', async () => {
  const h = await guided();
  h.handle({ t: 'calm', on: true });
  h.handle({ t: 'plates', on: true });
  h.handle(group(far));
  h.handle({ t: 'company', id: 2 });
  await wait(30);
  expect(h.of('company').at(-1)).toMatchObject({ led: { name: 'Borin' }, state: 'with' });
  expect(h.core.view.x).toBeCloseTo(map.x[far]! + 0.5);
  h.handle(step(next));
  expect(h.core.view.x).toBeCloseTo(map.x[next]! + 0.5);
  expect(h.core.view.y).toBeCloseTo(map.y[next]! + 0.5);
  // One without a focus leaves the view alone.
  const style = { color: 0xff0000, blink: false, fade: 0, arrows: true };
  h.handle({ t: 'mark', id: 1, target: { rooms: [here] }, style, ms: Infinity });
  expect(h.of('company').at(-1)).toMatchObject({ led: { name: 'Borin' } });
  h.handle({ t: 'mark', id: 2, target: { rooms: [here] }, style, ms: Infinity, focus: true });
  expect(h.of('company').at(-1)).toMatchObject({ led: null });
  expect(h.core.view.x).toBeCloseTo(map.x[here]! + 0.5);
  // And back to them: the mark lets go of the view, also when it ends.
  h.handle({ t: 'company', id: 2 });
  await wait(30);
  h.handle({ t: 'unmark', id: 2 });
  expect(h.core.view.x).toBeCloseTo(map.x[next]! + 0.5);
});

it('the line lost: home; a replay that ends: the map stays', async () => {
  for (const replay of [true, false]) {
    const h = await guided();
    h.handle({ t: 'calm', on: true });
    h.handle(group(far));
    h.handle({ t: 'company', id: 2 });
    await wait(30);
    h.handle({ t: 'events', events: [{ k: 'conn', state: 'disconnected', ...(replay ? { replay } : {}) }] });
    await wait(30);
    expect(h.of('company').at(-1)!.led === null).toBe(!replay);
    expect(h.of('company').some((m) => m.state === 'left')).toBe(false);
  }
});
