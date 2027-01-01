import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import type { MapData } from '../../src/map/model';
import type { SceneMember } from '../../src/map/scene';
import { AWAY, type Rect, type View } from '../../src/map/view';
import type { MapWorkerCore } from '../../src/map/worker/core';
import { layPlates, roomy, shortNames, whoIs } from '../../src/map/beacons';
import { type Beacon, DOUBT_MS, LEFT_MS, LOST_MS, outsideFlat } from '../../src/map/company';
import { type FromGuide, MapGuide } from '../../src/map/guide';

const map: MapData = await readMm2(new Uint8Array(readFileSync(new URL('../../public/map/arda.mm2', import.meta.url))));
const here = map.names.indexOf('Sign of the Prancing Pony Inn');
const far = map.names.indexOf('Small Cave');
const near = [...Array(map.roomCount).keys()].find((r) => map.z[r] === map.z[here] && Math.hypot(map.x[r]! - map.x[here]!, map.y[r]! - map.y[here]!) === 1)!;
const over = (r: number): View => ({ x: map.x[r]! + 0.5, y: map.y[r]! + 0.5, zoom: 0.4, layer: map.z[r]! });
const at = (v: View): number[] => [Math.floor(v.x), Math.floor(v.y), v.layer];
const place = (r: number): number[] => [map.x[r]!, map.y[r]!, map.z[r]!];

afterEach(() => void vi.useRealTimers());

function world(borin: number | null) {
  vi.useFakeTimers();
  const said: FromGuide[] = [];
  const members: SceneMember[] = [{ id: 2, room: borin, text: 'Borin', color: 0x40a0ff, npc: false }, { id: 3, room: here, text: 'MIN', color: 0xffffff, npc: true, labeled: true }];
  const core = {
    map, view: over(here), follows: true, tracker: { current: { room: here, members }, learned: new Map() }, setOver: () => {}, requestRender: () => {},
    handle(m: { t: string; on?: boolean }) {
      if (m.t !== 'follow') return;
      this.follows = m.on!;
      if (m.on) this.view = { ...this.view, ...over(this.tracker.current.room), zoom: this.view.zoom };
    },
  };
  const guide = new MapGuide(core as unknown as MapWorkerCore, (m) => said.push(m), () => Date.now());
  guide.company.scene = () => ({ room: core.tracker.current.room, color: 0xffff00, members: core.tracker.current.members });
  guide.company.outside = () => outsideFlat(core.view, 600, 400);
  guide.told({ t: 'init', width: 600, height: 400 });
  const move = (id: number, room: number | null): void => {
    members[members.findIndex((m) => m.id === id)] = { ...members.find((m) => m.id === id)!, room };
    guide.company.heard();
  };
  const walk = (room: number): void => {
    core.tracker.current.room = room;
    if (core.follows) core.view = { ...over(room), zoom: core.view.zoom };
    guide.said({ t: 'status', room });
    guide.company.heard();
  };
  const state = () => said.filter((m) => m.t === 'company').at(-1);
  return { core, guide, said, members, move, walk, state, settle: () => vi.advanceTimersByTimeAsync(2000) };
}

describe('the map with one of the group', () => {
  it('goes there, stays while the player walks, steps as they step, and comes home as near as it was', async () => {
    const w = world(far);
    w.guide.handle({ t: 'company', id: 2 });
    await w.settle();
    expect(at(w.core.view)).toEqual(place(far));
    expect(w.state()).toMatchObject({ led: { id: 2, name: 'Borin' }, state: 'with' });
    w.walk(near);
    await w.settle();
    expect(at(w.core.view)).toEqual(place(far));
    w.move(2, here);
    await w.settle();
    expect(at(w.core.view)).toEqual(place(here));
    w.guide.handle({ t: 'home' });
    await w.settle();
    expect(at(w.core.view)).toEqual(place(near));
    expect(w.core.view.zoom).toBeCloseTo(0.4);
    expect(w.core.follows).toBe(true);
    expect(w.state()).toMatchObject({ led: null });
  });
  it('is dragged away from them by a hand that means it, not by one that trembles', async () => {
    const w = world(far);
    w.guide.handle({ t: 'company', id: 2 });
    await w.settle();
    w.guide.company.held();
    w.guide.told({ t: 'pan', dx: 3, dy: 2 });
    expect(w.guide.company.on).toBe(true);
    w.guide.told({ t: 'pan', dx: 30, dy: 2 });
    expect(w.guide.company.on).toBe(false);
    expect(at(w.core.view)).toEqual(place(far));
    w.walk(near);
    expect(at(w.core.view)).toEqual(place(near));
  });
  it.each([['left', LEFT_MS], ['lost', LOST_MS]] as const)('says that they have %s, stays a while and goes home', async (what, ms) => {
    const w = world(far);
    w.guide.handle({ t: 'company', id: 2 });
    await w.settle();
    if (what === 'lost') w.move(2, null);
    else {
      w.members.splice(0, 1);
      w.guide.company.heard();
    }
    expect(w.state()).toMatchObject({ led: { name: 'Borin' }, state: what });
    await vi.advanceTimersByTimeAsync(ms - 500);
    expect(at(w.core.view)).toEqual(place(far));
    await vi.advanceTimersByTimeAsync(3000);
    expect(at(w.core.view)).toEqual(place(here));
    expect(w.guide.company.on).toBe(false);
  });
  it('goes on when their room is known again, and is the player\'s when they walk on without that', async () => {
    const w = world(far);
    w.guide.handle({ t: 'company', id: 2 });
    await w.settle();
    w.move(2, null);
    await w.settle();
    w.move(2, near);
    expect(w.state()).toMatchObject({ state: 'with' });
    await vi.advanceTimersByTimeAsync(LOST_MS * 2);
    expect(at(w.core.view)).toEqual(place(near));
    // (A step or two through rooms without a number is no reason to leave them.)
    w.move(2, null);
    w.walk(far);
    await w.settle();
    expect(at(w.core.view)).toEqual(place(near));
    expect(w.guide.company.on).toBe(true);
    await vi.advanceTimersByTimeAsync(DOUBT_MS);
    w.walk(here);
    await w.settle();
    expect(at(w.core.view)).toEqual(place(here));
    expect(w.guide.company.on).toBe(false);
  });
  it('goes home when the line is lost, and does not say that they have left', async () => {
    const w = world(far);
    w.guide.handle({ t: 'company', id: 2 });
    await w.settle();
    w.members.length = 0;
    w.guide.company.heard(true);
    await w.settle();
    expect(at(w.core.view)).toEqual(place(here));
    expect(w.said.some((m) => m.t === 'company' && m.state === 'left')).toBe(false);
  });
  it('comes back to them, not to where they were, after a look at another room', async () => {
    const w = world(here);
    w.guide.handle({ t: 'company', id: 2 });
    await w.settle();
    w.guide.handle({ t: 'spot', room: far });
    await w.settle();
    w.move(2, near);
    expect(at(w.core.view)).toEqual(place(far));
    w.guide.handle({ t: 'spot', room: null, home: true });
    await w.settle();
    expect(at(w.core.view)).toEqual(place(near));
  });
  it('says when nobody knows where they are, and stays with the player', async () => {
    const w = world(null);
    w.guide.handle({ t: 'company', id: 2 });
    expect(w.state()).toMatchObject({ led: { name: 'Borin' }, state: 'lost' });
    expect(w.core.follows).toBe(true);
    await vi.advanceTimersByTimeAsync(LEFT_MS + 100);
    expect(w.state()).toMatchObject({ led: null });
    expect(at(w.core.view)).toEqual(place(here));
  });
  it('tells who is outside the picture, the player too, and no animals', async () => {
    const w = world(far);
    w.guide.looked();
    const list = (): readonly Beacon[] => (w.said.filter((m) => m.t === 'beacons').at(-1) as { list: Beacon[] }).list;
    expect(list().map((b) => b.name)).toEqual(['Borin']);
    const [b] = list();
    expect(Math.sign(b!.u)).toBe(Math.sign(map.x[far]! - map.x[here]!));
    expect(Math.sign(b!.v)).toBe(-Math.sign(map.y[far]! - map.y[here]!));
    w.guide.handle({ t: 'company', id: 2 });
    await w.settle();
    w.guide.looked();
    await w.settle();
    expect(list().map((q) => q.name)).toEqual(['You']);
  });
});

it('one on another map than the one that is drawn has no way there; none is told of where all is one map', () => {
  const w = world(far);
  (w.core as { where?: MapData }).where = { ...map, z: map.z.map((z, r) => (r === far ? AWAY : z)) };
  expect(w.guide.company.beacons()).toEqual([]);
  w.guide.company.elsewhere = () => 'Moria';
  expect(w.guide.company.beacons()).toMatchObject([{ name: 'Borin', u: 0, v: 0, up: 0, place: 'Small Cave', on: 'Moria' }]);
});

describe('the plates at the edge', () => {
  const beacon = (id: number, deg: number): Beacon => ({ id, name: `N${id}`, color: 0, u: Math.cos((deg * Math.PI) / 180), v: Math.sin((deg * Math.PI) / 180), up: 0, place: '' });
  const meet = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  it('stand inside, beside each other and beside what lies there, all the way round', () => {
    const box = { x: 0, y: 20, w: 420, h: 300 };
    const taken = [{ x: 376, y: 276, w: 34, h: 34 }, { x: 5, y: 25, w: 24, h: 24 }, { x: 5, y: 280, w: 250, h: 36 }];
    for (let deg = 0; deg < 360; deg += 7) {
      const laid = layPlates([0, 1, 2, 3].map((i) => ({ b: beacon(i, deg + i), text: 'x', w: 60 + i * 10 })), 22, box, taken);
      expect(laid.length).toBe(4);
      laid.forEach((r, i) => {
        expect(r.x >= 0 && r.y >= 20 && r.x + r.w <= 420 && r.y + r.h <= 320).toBe(true);
        for (const q of [...taken, ...laid.slice(i + 1)]) expect(meet(r, q)).toBe(false);
      });
    }
  });
  it('stand on the line there when nothing is in the way', () => {
    const box = { x: 0, y: 0, w: 400, h: 400 };
    const one = (deg: number) => layPlates([{ b: beacon(1, deg), text: 'x', w: 40 }], 20, box, [])[0]!;
    expect(one(0)).toMatchObject({ x: 355, y: 190, right: true });
    expect(one(180)).toMatchObject({ x: 5, y: 190, right: false });
    expect(one(-90)).toMatchObject({ x: 180, y: 5 });
    expect(one(90)).toMatchObject({ x: 180, y: 375 });
  });
  it('have whole names where there is room, else the letters that tell them apart', () => {
    expect([...shortNames(['Borin', 'Bofur', 'Elanor', 'Bor']).values()]).toEqual(['Bori', 'Bof', 'E', 'Bor']);
    expect(roomy([90, 90, 90], 22, { x: 0, y: 0, w: 400, h: 300 })).toBe(true);
    expect(roomy([90], 22, { x: 0, y: 0, w: 160, h: 120 })).toBe(false);
  });
});

it('`#map follow` finds who is meant', () => {
  const all = [{ id: 2, type: 'ally', name: 'Borin', label: null }, { id: 3, type: 'ally', name: 'Bofur', label: null }, { id: 4, type: 'npc', name: 'a pony', label: 'MIN' }];
  expect(whoIs('borin', all)).toMatchObject({ id: 2 });
  expect(whoIs('bof', all)).toMatchObject({ id: 3 });
  expect(whoIs('bo', all)).toBe('bo may be Borin or Bofur.');
  expect(whoIs('min', all)).toBe('a pony is only known while it is in your own room.');
  expect(whoIs('Frodo', all)).toBe('Nobody in your group is called Frodo.');
});
