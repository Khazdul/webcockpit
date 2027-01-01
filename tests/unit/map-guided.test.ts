// The web's map worker as a whole (src/map/worker/guided.ts, ADR 0218): the core and the guide beside it.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { wayNow, wayTo } from '../../src/map/find';
import type { ToGuide } from '../../src/map/guide';
import { type OwnNote, roomKey } from '../../src/map/own-notes';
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

it('the search: the nearest first and all of them lit; what is marked stays when it is closed; no way and no note is told of', async () => {
  const h = await guided();
  h.handle({ t: 'seek', n: 1, query: { text: 'sage', pick: null, scope: 'herb' } });
  const [m] = h.of('sought');
  expect(m).toMatchObject({ n: 1, here });
  expect(m!.total).toBeGreaterThan(1);
  expect(m!.hits[0]!.steps).toBeLessThanOrEqual(m!.hits[1]!.steps!);
  h.draw();
  expect(h.scenes.at(-1)!.found!.rooms).toEqual(m!.rooms);
  const room = m!.hits[0]!.room;
  h.handle({ t: 'marks', rooms: [room] });
  h.handle({ t: 'spot', room: m!.hits[1]!.room, still: true });
  h.draw();
  expect(h.scenes.at(-1)).toMatchObject({ kept: [room], spot: { room: m!.hits[1]!.room } });
  // (A marked one is not lit twice.)
  expect(h.scenes.at(-1)!.found!.rooms).not.toContain(room);
  h.handle({ t: 'unseek' });
  h.handle({ t: 'spot', room: null, home: true });
  h.draw();
  expect(h.scenes.at(-1)!.kept).toEqual([room]);
  expect(h.scenes.at(-1)!.found).toBeUndefined();
  expect(h.of('way')).toEqual([]);
  // Another map: the marks are gone, and the page hears of it.
  await h.core.load(2, { kind: 'data', map, name: 'arda' });
  expect(h.of('unmarked')).toHaveLength(1);
});

// ------------------------------------------------ the way to a room (stage 109 session 5b)

const shop = map.names.indexOf('Weapon Shop');
const at = (room: number): ToCore => ({ t: 'events', events: [{ k: 'gmcp', pkg: 'Room.Info', data: { id: map.serverId[room], name: map.names[room], desc: map.descs[room], exits: {} } }] });

it('the way: a line in the scene, lit once along its length, then the map rests; the page is told the words and no rooms', async () => {
  const h = await guided();
  const way = wayTo(map, here, shop)!;
  h.handle({ t: 'way', to: shop, look: true });
  expect(h.of('wayNow')).toEqual([{ t: 'wayNow', way: wayNow(way) }]);
  expect(h.of('way')).toEqual([]);
  expect(JSON.stringify(h.of('wayNow')[0])).not.toContain('rooms');
  expect(h.scenes.at(-1)!.route).toMatchObject({ rooms: way.rooms });
  expect(h.scenes.at(-1)!.route!.light).toBeLessThan(0.1);
  await wait(4200);
  expect(h.scenes.at(-1)!.route).toEqual({ rooms: way.rooms });
  h.draw();
  const n = h.scenes.length;
  await wait(300);
  h.draw();
  expect(h.scenes).toHaveLength(n);
  // On it: what is left. Off it: another way there. There: it ends.
  h.handle(at(way.rooms[1]!));
  expect(h.of('wayNow').at(-1)!.way).toMatchObject({ to: shop, steps: way.steps.length - 1 });
  expect(h.scenes.at(-1)!.route!.rooms).toEqual(way.rooms.slice(1));
  h.handle(at(far));
  expect(h.of('wayNow').at(-1)!.way).toMatchObject({ to: shop, steps: wayTo(map, far, shop)!.steps.length });
  h.handle(at(shop));
  expect(h.of('wayNow').at(-1)).toMatchObject({ done: true, way: { to: shop, steps: 0 } });
  expect(h.scenes.at(-1)!.route).toBeUndefined();
}, 15_000);

it('the way for who wants nothing to move is there at once, and does not run', async () => {
  const h = await guided();
  h.handle({ t: 'calm', on: true });
  const n = h.scenes.length;
  h.handle({ t: 'way', to: shop, look: true });
  await wait(60);
  expect(h.scenes.slice(n).filter((s) => s.route)).not.toEqual([]);
  expect(h.scenes.slice(n).filter((s) => s.route?.light !== undefined)).toEqual([]);
  expect(h.of('leap')).toEqual([]);
});

it('no way, nobody knows where they are, a cut line, a room the map does not know, another map', async () => {
  const h = await guided();
  const tree = wayTo(map, here, shop)!;
  const lone = [...Array(map.roomCount).keys()].find((r) => wayTo(map, here, r) === null)!;
  h.handle({ t: 'way', to: lone, look: true });
  expect(h.of('wayNow').at(-1)).toEqual({ t: 'wayNow', way: null, none: true });
  h.handle({ t: 'way', to: shop });
  const told = h.of('wayNow').length;
  // The line is cut, and they come back where they were: the way stands.
  h.handle({ t: 'events', events: [{ k: 'conn', state: 'disconnected' }] });
  h.handle({ t: 'events', events: [{ k: 'conn', state: 'connecting' }] });
  h.handle(at(here));
  expect(h.of('wayNow')).toHaveLength(told);
  expect(h.scenes.at(-1)!.route!.rooms).toEqual(tree.rooms);
  // A room the map does not know, with no step before it: they are as good as where they were.
  h.handle({ t: 'events', events: [{ k: 'gmcp', pkg: 'Room.Info', data: { id: 99_999_999, name: 'Nowhere at all', desc: 'Nothing.', exits: {} } }] });
  expect(h.of('status').at(-1)!.located).toBe(false);
  expect(h.of('wayNow')).toHaveLength(told);
  h.handle(at(tree.rooms[2]!));
  expect(h.of('wayNow').at(-1)!.way!.steps).toBe(tree.steps.length - 2);
  await h.core.load(2, { kind: 'data', map, name: 'another' });
  expect(h.of('wayNow').at(-1)).toEqual({ t: 'wayNow', way: null });
  expect(h.scenes.at(-1)!.route).toBeUndefined();
});

it('nobody knows where they are yet: no way that is known', async () => {
  const out: WorkerToMain[] = [];
  const g = guidedMap({ createCanvas: fakeMapCanvas().createCanvas, post: (m) => void out.push(m), requestFrame: () => {}, fetch: (async () => new Response('', { status: 404 })) as unknown as typeof fetch, now: () => performance.now(), createRenderer: () => ({ setMap: () => {}, setScene: () => {}, resize: () => {}, render: () => {}, dispose: () => {}, complete: true }) });
  g.handle({ t: 'init', protocol: MAP_PROTOCOL_VERSION, width: 600, height: 400, dpr: 1, assets: { kind: 'base', url: '/map/' } });
  await g.core.load(1, { kind: 'data', map, name: 'arda' });
  g.handle({ t: 'way', to: shop, look: true });
  expect(out.filter((m) => m.t === 'wayNow')).toEqual([{ t: 'wayNow', way: null, none: true }]);
});

it('ending the way leaves the view to who has it: a box, a search; while the way is looked at it goes home', async () => {
  const h = await guided();
  h.handle({ t: 'calm', on: true });
  h.handle({ t: 'way', to: shop });
  h.handle({ t: 'spot', room: far, near: true });
  await wait(40);
  const there = h.core.view;
  h.handle({ t: 'way', to: null });
  await wait(40);
  expect(h.core.view).toEqual(there);
  h.handle({ t: 'spot', room: null, home: true });
  await wait(40);
  const home = h.core.view;
  expect(home.x).toBeCloseTo(map.x[here]! + 0.5);
  h.handle({ t: 'way', to: far, look: true });
  await wait(40);
  expect(h.core.view.zoom).toBeLessThan(home.zoom);
  h.handle({ t: 'way', to: null });
  await wait(40);
  expect(h.core.view).toEqual(home);
});

it('the player\'s own notes: every one is told its room, the first of a room has the pin, and the search has them all', async () => {
  const h = await guided();
  const note = (id: number, room: number, text: string, pin: OwnNote['pin']): OwnNote => ({ id, text, pin, color: 0xefe6d2, ...roomKey(map, room) });
  const notes = [note(1, here, 'Zyxgrub sells <b>ale</b>', 'star'), note(2, here, 'zyxgrub owes me', 'danger'), note(3, far, '', 'flag'), { ...note(4, far, 'nowhere', 'note'), server: 0, hash: 1, x: 9e6 }];
  h.handle({ t: 'own', notes, drawn: true });
  expect(h.of('owned').at(-1)!.rooms).toEqual([[1, here], [2, here], [3, far]]);
  expect(h.scenes.at(-1)!.pins).toEqual([{ room: here, pin: 'star', color: 0xefe6d2 }, { room: far, pin: 'flag', color: 0xefe6d2 }]);
  const seek = (text: string): unknown => (h.handle({ t: 'seek', n: 1, query: { text, pick: null, scope: 'note' } }), h.of('sought').at(-1)!.hits.map((x) => [x.room, x.why?.text]));
  expect(seek('ale')).toEqual([[here, 'Zyxgrub sells <b>ale</b>']]);
  expect(seek('owes')).toEqual([[here, 'zyxgrub owes me']]);
  expect(seek('')).toHaveLength(2);
  // Not drawn: they are found as before.
  h.handle({ t: 'own', notes, drawn: false });
  expect(h.scenes.at(-1)!.pins ?? []).toEqual([]);
  expect(seek('ale')).toHaveLength(1);
});
