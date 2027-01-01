// Places with a map of their own, and all that is on another map than the one that is drawn: looking outside, friends, the
// search, the way, boxes. The map's worker and its guide as in the app (core/map.ts), with a renderer that only knows which map it has.
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Beacon } from '../../src/map/company';
import { type FromGuide, MapGuide } from '../../src/map/guide';
import { readMm2 } from '../../src/map/mm2';
import type { MapData } from '../../src/map/model';
import type { Renderer } from '../../src/map/render/renderer';
import { AWAY, ZOOM_MIN, pxPerRoom } from '../../src/map/view';
import { MapWorkerCore } from '../../src/map/worker/core';
import { gateAt, gateFrom, outName, partName, partSays, placesBy, turnOf } from '../core/map-apart';
import { type Areas, areasOf, mapOf } from '../core/map3d/areas';
import { pieces } from '../core/map3d/guide';
import { layFar } from '../core/views/map-company';

let map: MapData;
let areas: Areas;
const maps = new Map<string, MapData>();
const room = (name: string, place?: string): number => map.names.findIndex((n, r) => n === name && (!place || partAt(r) === place));
const partAt = (r: number): string => (areas.of[r]! < 0 ? 'land' : areas.list[areas.of[r]!]!.place.id);
let inn: number, hall: number, bridge: number;
const gate = (id: string, i = 0) => areas.list.find((a) => a.place.id === id)!.gates[i]!;
beforeAll(async () => {
  map = await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2')));
  areas = areasOf(map);
  for (const a of [null, ...areas.list]) maps.set(a?.place.id ?? 'land', mapOf(map, areas, a));
  inn = room('Sign of the Prancing Pony Inn');
  // (One whose number the file has, with a neighbour that has one too: the character and friends are known by it.)
  hall = areas.list[1]!.rooms.find((r) => map.serverId[r] && beside(r) !== undefined && !areas.list[1]!.gates.some((g) => g.inside === r))!;
  bridge = room('Gracefully Arched Bridge', 'rivendell');
});
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** `split`: they have maps of their own; `slow`: another map than land and one's own takes so long to be made, ms. */
async function world(at: number, o: { split?: boolean; slow?: number } = {}) {
  let split = o.split ?? true;
  const said: FromGuide[] = [];
  let [eye, here]: (number | null)[] = [null, null];
  const ready = new Set(['land']);
  let on = 'land';
  /** What was drawn: which map, and the view. */
  const drawn: { part: string; x: number; y: number }[] = [];
  const partOf = (r: number | null): string => (!split ? '' : r === null ? on : partAt(r));
  const coming = (): string => {
    if (!split) return '';
    const p = partOf(eye ?? here);
    if (ready.has(p)) return p;
    if (!o.slow || eye === null) return ready.add(p), p;
    setTimeout(() => (ready.add(p), core.requestRender()), o.slow);
    return on;
  };
  const core: MapWorkerCore = new MapWorkerCore({
    post: (m) => (m.t === 'frame' ? guide.looked() : guide.said(m)),
    createCanvas: (width, height) => ({ width, height, getContext: () => ({}), transferToImageBitmap: () => ({}) }) as unknown as OffscreenCanvas,
    requestFrame: (cb) => void setTimeout(cb, 16), fetch, now: () => Date.now(),
    placed: (m, r) => {
      here = r;
      return split ? maps.get(coming())! : m;
    },
    seated: () => guide.seated(),
    createRenderer: () => ({ setMap() {}, setScene() {}, resize() {}, dispose() {}, render: (v: { x: number; y: number }) => void ((on = coming()), drawn.push({ part: on, x: Math.floor(v.x), y: Math.floor(v.y) })) }) as unknown as Renderer,
  });
  const guide: MapGuide = new MapGuide(core, (m) => said.push(m), () => Date.now());
  guide.apart = {
    look: (r) => ((eye = r), core.requestRender(), coming() === partOf(eye ?? here)),
    same: (a, b) => partOf(a) === partOf(b), map: (r) => (split ? maps.get(partOf(r))! : map), says: (r) => (partOf(r) === partOf(here) ? '' : partSays(partOf(r))),
  };
  guide.places = () => placesBy(map, core.tracker.current.room);
  guide.wholes = (r) => (areas.of[r]! < 0 ? null : { rooms: areas.list[areas.of[r]!]!.rooms, says: split ? 'whole map' : 'whole place' });
  guide.company.elsewhere = (r) => partName(partOf(r));
  guide.company.scene = () => core.drawn;
  guide.company.outside = () => () => null;
  const init = { t: 'init', protocol: 6, width: 600, height: 400, dpr: 1, assets: { kind: 'base', url: 'x' } } as unknown as Parameters<MapWorkerCore['handle']>[0];
  guide.told(init as never);
  const { MAP_PROTOCOL_VERSION } = await import('../../src/map/protocol');
  core.handle({ ...init, protocol: MAP_PROTOCOL_VERSION } as never);
  await core.load(1, { kind: 'data', map, name: 'arda' });
  let seq = 0;
  const wait = (ms = 1500) => vi.advanceTimersByTimeAsync(ms);
  const gmcp = (pkg: string, data: unknown): void => core.handle({ t: 'events', events: [{ k: 'gmcp', pkg, data, seq: ++seq }] } as never);
  const walk = async (r: number, ms = 1500) => {
    gmcp('Room.Info', { ...(map.serverId[r] ? { id: map.serverId[r] } : {}), name: map.names[r], desc: map.descs[r] });
    guide.saw();
    guide.company.heard();
    expect(core.tracker.current.room).toBe(r);
    await wait(ms);
  };
  const friend = async (r: number | null) => {
    const m = { id: 2, name: 'Borin', type: 'ally', room: r === null ? 'x' : map.names[r], mapid: r === null ? 99999999 : map.serverId[r] };
    gmcp(friends++ ? 'Group.Update' : 'Group.Set', friends > 1 ? m : [m]);
    guide.company.heard();
    await wait();
  };
  let friends = 0;
  await walk(at);
  const middle = (r: number): object => ({ part: split ? partAt(r) : '', x: (split ? maps.get(partAt(r))! : map).x[r], y: (split ? maps.get(partAt(r))! : map).y[r] });
  return {
    core, guide, said, drawn, walk, friend, wait, middle, now: () => drawn.at(-1), beacons: () => (said.filter((m) => m.t === 'beacons').at(-1) as { list: Beacon[] } | undefined)?.list ?? [],
    set: (v: boolean) => ((split = v), (on = v ? 'land' : ''), core.requestRender()),
    way: () => said.filter((m) => m.t === 'way').at(-1) as Extract<FromGuide, { t: 'way' }>,
  };
}
const beside = (r: number): number => [0, 1, 2, 3].flatMap((d) => [...map.outTo.subarray(map.outStart[r * 7 + d]!, map.outStart[r * 7 + d + 1]!)]).find((q) => partAt(q) === partAt(r) && q !== r && map.serverId[q])!;

describe('looking outside', () => {
  it('begins inside at a login there', async () => {
    const w = await world(hall);
    expect(w.now()).toEqual(w.middle(hall));
  });
  it('shows the gate, and is over at home', async () => {
    const w = await world(hall);
    const g = gateFrom(map, areas.list[1]!, hall)!;
    w.guide.look(g.outside);
    await w.wait();
    expect(w.now()).toEqual(w.middle(g.outside));
    w.guide.handle({ t: 'home' });
    await w.wait();
    expect(w.now()).toEqual(w.middle(hall));
  });
  it('is over at a step and at a look, as near as before; and at nothing else', async () => {
    const w = await world(hall);
    const { zoom } = w.core.view;
    const g = gateFrom(map, areas.list[1]!, hall)!;
    const look = async () => (w.guide.look(g.outside), await w.wait(), expect(w.now()).toEqual(w.middle(g.outside)));
    // (Room.Info comes at both, and native/core/map.ts says `saw` then.)
    await look();
    await w.walk(beside(hall));
    expect(w.now()).toEqual(w.middle(beside(hall)));
    await look();
    await w.walk(beside(hall));
    expect(w.now()).toEqual(w.middle(beside(hall)));
    expect(w.core.view.zoom).toBe(zoom);
    // The hand on the map, somebody else's steps, and a connection that goes.
    await look();
    for (const m of [{ t: 'pan', dx: 40, dy: 0 }, { t: 'zoom', steps: 1, x: 300, y: 200 }] as const) w.guide.told(m), w.core.handle(m);
    await w.wait();
    const { view } = w.core;
    await w.friend(inn);
    await w.friend(hall);
    w.core.handle({ t: 'events', events: [{ k: 'conn', state: 'disconnected' }] } as never);
    await w.wait();
    expect(w.core.view).toEqual(view);
    expect(w.now()!.part).toBe('land');
  });
  it('a look does not take the map from one who is followed, nor from a mark of a script', async () => {
    const w = await world(inn);
    await w.friend(hall);
    w.guide.handle({ t: 'company', id: 2 });
    await w.wait();
    await w.walk(inn);
    expect(w.now()).toEqual(w.middle(hall));
    w.guide.handle({ t: 'company', id: null });
    await w.wait();
    w.core.handle({ t: 'mark', id: 7, target: { rooms: [hall] }, style: { color: 0, blink: false, fade: 0, arrows: false }, ms: 9000, focus: true } as never);
    w.guide.showMark(7);
    await w.wait();
    await w.walk(inn);
    expect(w.now()).toEqual(w.middle(hall));
  });
  it('is over when one goes through a gate, also with a drag before it', async () => {
    const g = gate('bree');
    const w = await world(g.inside);
    w.guide.look(gate('moria').outside);
    await w.wait();
    w.guide.told({ t: 'pan', dx: 40, dy: 0 });
    w.core.handle({ t: 'pan', dx: 40, dy: 0 });
    await w.walk(g.outside);
    expect(w.now()).toEqual(w.middle(g.outside));
    // (And the next step is followed as always.)
    await w.walk(beside(g.outside));
    expect(w.now()).toEqual(w.middle(beside(g.outside)));
    await w.walk(g.outside);
    await w.walk(g.inside);
    expect(w.now()).toEqual(w.middle(g.inside));
  });
  it('from the land into a place that is not there yet: the picture stands till it is; a step meanwhile, and one stays where one is', async () => {
    const g = gate('moria');
    const w = await world(g.outside, { slow: 700 });
    w.guide.look(g.inside);
    await w.wait(300);
    expect(w.now()!.part).toBe('land');
    await w.wait();
    expect(w.now()).toEqual(w.middle(g.inside));
    const v = await world(g.outside, { slow: 700 });
    v.guide.look(g.inside);
    await v.wait(300);
    await v.walk(beside(g.outside), 1500);
    expect(v.now()).toEqual(v.middle(beside(g.outside)));
  });
  it('is over when one is somewhere else at once, by a portal or a summons', async () => {
    const w = await world(hall);
    w.guide.look(gate('moria').outside);
    await w.wait();
    await w.walk(inn);
    expect(w.now()).toEqual(w.middle(inn));
  });
  it('never draws the view of one map on another', async () => {
    const w = await world(hall);
    const g = gate('moria', 1);
    w.guide.look(g.outside);
    await w.wait();
    w.guide.handle({ t: 'home' });
    await w.wait();
    const places = [w.middle(hall), w.middle(g.outside)].map((q) => JSON.stringify(q));
    expect(w.drawn.slice(-20).every((q) => places.includes(JSON.stringify(q)))).toBe(true);
  });
  it('the button says where it leads, and is none where all is one map', () => {
    expect([['moria', 'moria'], ['land', 'moria'], ['land', 'land'], ['bree', 'land'], ['', '']].map(([shows, owns]) => turnOf({ shows: shows!, owns: owns! }))).toEqual(['out', 'in', null, 'out', null]);
    expect(turnOf({ shows: 'bree', owns: 'moria', making: 'moria' })).toBe(null);
  });
});

describe('a friend', () => {
  it('on another map has a plate with name, place and room, and no direction', async () => {
    const w = await world(inn);
    await w.friend(hall);
    expect(w.beacons()).toEqual([{ id: 2, name: 'Borin', color: expect.any(Number), u: 0, v: 0, up: 0, place: map.names[hall], on: 'Moria' }]);
    await w.friend(gate('bree').outside);
    expect(w.beacons()).toMatchObject([{ on: 'Outside', place: 'Old East Road' }]);
    // (In the same place, and in the picture: none.)
    await w.friend(beside(inn));
    expect(w.beacons()).toEqual([]);
  });
  it('is shown in their real room by a press, and followed through a gate', async () => {
    const g = gate('bree');
    const w = await world(hall);
    await w.friend(g.inside);
    w.guide.handle({ t: 'company', id: 2 });
    await w.wait();
    expect(w.now()).toEqual(w.middle(g.inside));
    await w.walk(beside(hall));
    expect(w.now()).toEqual(w.middle(g.inside));
    await w.friend(g.outside);
    expect(w.now()).toEqual(w.middle(g.outside));
    w.guide.handle({ t: 'home' });
    await w.wait();
    expect(w.now()).toEqual(w.middle(beside(hall)));
    expect(w.beacons()).toMatchObject([{ name: 'Borin', on: 'Outside' }]);
  });
  it('is stayed with though one goes through a gate oneself', async () => {
    const g = gate('bree');
    const w = await world(g.inside);
    await w.friend(hall);
    w.guide.handle({ t: 'company', id: 2 });
    await w.wait();
    await w.walk(g.outside);
    expect(w.now()).toEqual(w.middle(hall));
  });
  it('is come back to on their map, when they went through a gate while another room was looked at', async () => {
    const g = gate('bree');
    const w = await world(hall);
    await w.friend(g.inside);
    w.guide.handle({ t: 'company', id: 2 });
    await w.wait();
    w.guide.handle({ t: 'spot', room: bridge });
    await w.wait();
    expect(w.now()!.part).toBe('rivendell');
    await w.friend(g.outside);
    expect(w.now()!.part).toBe('rivendell');
    w.guide.handle({ t: 'spot', room: null, home: true });
    await w.wait();
    expect(w.now()).toEqual(w.middle(g.outside));
  });
  it('plates: whole words where there is room, else shorter, in the lower left, never on one another', () => {
    const many = (n: number): Beacon[] => Array.from({ length: n }, (_, i) => ({ id: i, name: `Friend${i}`, color: 0, u: 0, v: 0, up: 0, place: 'Hall of Lore', on: 'Moria' }));
    const lay = (n: number, w: number, h = 400) => layFar(many(n), (b) => `F${b.id}`, (t) => 20 + 7 * t.length, 22, { x: 0, y: 0, w, h }, [{ x: 0, y: 360, w: 200, h: 40 }]);
    expect(lay(1, 600)[0]).toMatchObject({ text: 'Friend0, Moria: Hall of Lore', x: 5, y: 334 });
    expect(lay(1, 240)[0]!.text).toBe('Friend0, Moria');
    const all = lay(12, 300);
    expect(all.length).toBe(12);
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false)));
  });
});

const stepFrom = beside;

describe('the search and the way', () => {
  it('finds each place by its name, first, whatever map is drawn', async () => {
    for (const split of [true, false]) {
      const w = await world(inn, { split });
      for (const [text, name] of [['moria', 'Moria'], ['Bree', 'Bree'], ['rivendell', 'Rivendell']] as const) {
        w.guide.handle({ t: 'seek', n: 1, query: { text } });
        const { hits } = w.said.filter((m) => m.t === 'sought').at(-1) as Extract<FromGuide, { t: 'sought' }>;
        expect(hits[0]!.name).toBe(name);
        expect(partAt(hits[0]!.room)).toBe(name.toLowerCase());
        expect(hits[0]!.why).toEqual({ k: 'mark', text: map.names[hits[0]!.room] });
        expect(hits[0]!.on).toBe(split && name !== 'Bree' ? `in ${name}` : undefined);
        expect(hits[0]!.whole).toBe(split ? 'whole map' : 'whole place');
        expect(hits.slice(1).some((h) => h.whole)).toBe(false);
        w.guide.handle({ t: 'seek', n: 2, query: { text: text.slice(0, 3) } });
        expect((w.said.filter((m) => m.t === 'sought').at(-1) as Extract<FromGuide, { t: 'sought' }>).hits[0]).toMatchObject({ name, whole: hits[0]!.whole });
      }
    }
  });
  describe('a whole place', () => {
    const entry = () => gate('moria').inside;
    /** Every room of it is in the part `free` of the picture. */
    const holds = (w: Awaited<ReturnType<typeof world>>, id: string, free: { x: number; y: number; w: number; h: number }, m = maps.get(id)!) => {
      const { view } = w.core;
      const s = pxPerRoom(view.zoom, 0);
      const [x, y] = [areas.list.find((a) => a.place.id === id)!.rooms.map((r) => 300 + (m.x[r]! + 0.5 - view.x) * s), areas.list.find((a) => a.place.id === id)!.rooms.map((r) => 200 - (m.y[r]! + 0.5 - view.y) * s)];
      expect([Math.min(...x) >= free.x, Math.max(...x) <= free.x + free.w, Math.min(...y) >= free.y, Math.max(...y) <= free.y + free.h]).toEqual([true, true, true, true]);
      // (And it fills it one way or the other.)
      expect(Math.max((Math.max(...x) - Math.min(...x)) / free.w, (Math.max(...y) - Math.min(...y)) / free.h)).toBeGreaterThan(0.6);
    };
    const all = { x: 0, y: 0, w: 600, h: 400 };
    const beside = { x: 300, y: 0, w: 300, h: 400 };
    const show = async (w: Awaited<ReturnType<typeof world>>, id: string, free = all) => {
      w.guide.handle({ t: 'spot', room: gate(id).inside, whole: true, free });
      await w.wait();
    };
    it('is all in what the search leaves of the picture, and stays when it closes, in all of it', async () => {
      const w = await world(inn, { slow: 500 });
      for (const id of ['bree', 'moria', 'rivendell']) {
        await show(w, id, beside);
        expect(w.now()!.part).toBe(id);
        holds(w, id, beside);
        w.guide.handle({ t: 'spot', room: null, home: true });
        await w.wait();
        expect(w.now()!.part).toBe(id);
        holds(w, id, all);
      }
    });
    it('too large for the little that a small map has left: as far out as it goes, with its middle there', async () => {
      const w = await world(inn);
      const low = { x: 0, y: 200, w: 600, h: 190 };
      await show(w, 'moria', low);
      expect(w.core.view.zoom).toBe(ZOOM_MIN);
      holds(w, 'moria', low);
    });
    it('is left as it is when the hand has moved it, and going home is as near as before', async () => {
      const w = await world(inn);
      const { zoom } = w.core.view;
      await show(w, 'moria', beside);
      for (const m of [{ t: 'pan', dx: 40, dy: 0 }] as const) w.guide.told(m), w.core.handle(m);
      const { view } = w.core;
      w.guide.handle({ t: 'spot', room: null, home: true });
      await w.wait();
      expect(w.core.view).toEqual(view);
      w.guide.handle({ t: 'home' });
      await w.wait();
      expect(w.now()).toEqual(w.middle(inn));
      expect(w.core.view.zoom).toBe(zoom);
    });
    it('a step takes the map back to the character, as near as before, also from another place', async () => {
      const w = await world(inn);
      const { zoom } = w.core.view;
      await show(w, 'moria');
      await w.walk(stepFrom(inn));
      expect(w.now()).toEqual(w.middle(stepFrom(inn)));
      await show(w, 'bree');
      await w.walk(inn);
      expect(w.now()).toEqual(w.middle(inn));
      expect(w.core.view.zoom).toBe(zoom);
    });
    it('then the way there: shown from the character, to the gate', async () => {
      const w = await world(inn);
      const { zoom } = w.core.view;
      await show(w, 'rivendell', beside);
      w.guide.handle({ t: 'way', to: gate('rivendell').inside, look: true });
      await w.wait(5000);
      expect(w.way().way).toMatchObject({ to: gate('rivendell').inside, unsure: true });
      expect(w.now()).toEqual(w.middle(inn));
      expect(w.core.view.zoom).toBe(zoom);
    });
    it('without maps of their own it is that part of the large one', async () => {
      const w = await world(inn, { split: false });
      w.guide.handle({ t: 'spot', room: entry(), whole: true, free: all });
      await w.wait();
      holds(w, 'moria', all, map);
    });
  });
  it('says outside to one who is inside', async () => {
    const w = await world(hall);
    for (const [text, on] of [['old east road', 'outside'], ['under a large hedge', 'in Bree']] as const) {
      w.guide.handle({ t: 'seek', n: 1, query: { text, scope: 'name' } });
      const { hits } = w.said.filter((m) => m.t === 'sought').at(-1) as Extract<FromGuide, { t: 'sought' }>;
      expect(hits.length).toBeGreaterThan(0);
      expect(hits[0]!.on).toBe(on);
    }
  });
  it('opens a hit on the map it is on, and goes back as it was', async () => {
    const w = await world(inn);
    w.guide.handle({ t: 'spot', room: hall });
    await w.wait();
    expect(w.now()).toEqual(w.middle(hall));
    w.guide.handle({ t: 'spot', room: null, home: true });
    await w.wait();
    expect(w.now()).toEqual(w.middle(inn));
    // From a look outside: back to that; by a step to the character.
    const { outside } = gate('bree');
    for (const by of ['close', 'step']) {
      w.guide.look(outside);
      await w.wait();
      w.guide.handle({ t: 'spot', room: hall });
      await w.wait();
      if (by === 'close') w.guide.handle({ t: 'spot', room: null, home: true });
      else await w.walk(beside(inn));
      await w.wait();
      expect(w.now()).toEqual(w.middle(by === 'close' ? outside : beside(inn)));
    }
  });
  it('a way out of a place is shown on the map one is on, and goes on over the gate', async () => {
    const g = gate('bree');
    const w = await world(g.inside);
    w.guide.handle({ t: 'way', to: hall, look: true });
    await w.wait(800);
    expect(w.now()!.part).toBe('bree');
    const { rooms } = w.way().way!;
    const on = (part: string) => pieces(rooms, (r) => partAt(r) === part).flat();
    expect(on('land').length).toBeGreaterThan(50);
    expect(on('moria').at(-1)).toBe(hall);
    await w.wait(4000);
    await w.walk(g.outside);
    expect(w.now()).toEqual(w.middle(g.outside));
    expect(w.way().way!.to).toBe(hall);
  });
  it('one that leaves a map and comes back is drawn in pieces, and one room alone is none', () => {
    expect(pieces([1, 2, 30, 31, 3, 40, 4, 5, 6], (r) => r < 10)).toEqual([[1, 2], [4, 5, 6]]);
    expect(pieces([30, 31], (r) => r < 10)).toEqual([]);
  });
  it('the box of a room on another map brings that map, and closed takes it home', async () => {
    const w = await world(inn, { slow: 500 });
    w.guide.lens = () => null;
    w.guide.handle({ t: 'box', n: 1, at: { room: hall } });
    expect(w.said.at(-1)).toMatchObject({ t: 'box', moving: true, info: { room: hall } });
    await w.wait(100);
    w.guide.handle({ t: 'boxFree', free: { x: 0, y: 0, w: 600, h: 400 } });
    await w.wait();
    expect(w.now()).toEqual(w.middle(hall));
    expect(w.said.filter((m) => m.t === 'boxAt').at(-1)).toMatchObject({ rect: { x: expect.any(Number) } });
    w.guide.handle({ t: 'unbox' });
    await w.wait();
    expect(w.now()).toEqual(w.middle(inn));
  });
});

describe("a script's mark that takes the view", () => {
  const mark = (w: Awaited<ReturnType<typeof world>>, rooms: number[]) => {
    w.core.handle({ t: 'mark', id: 3, target: { rooms }, style: { color: 0xff00ff, blink: true, fade: 0, arrows: true }, ms: 3000, focus: true } as never);
    w.guide.showMark(3);
    return w.wait(1000);
  };
  it('on another map shows it there, and the own one again when it ends', async () => {
    const w = await world(inn);
    await mark(w, [hall]);
    expect(w.now()).toEqual(w.middle(hall));
    await w.wait(4000);
    expect(w.now()).toEqual(w.middle(inn));
  });
  it('gives way to a step, and takes nothing back that was chosen since', async () => {
    const w = await world(inn);
    await mark(w, [hall]);
    await w.walk(beside(inn));
    expect(w.now()).toEqual(w.middle(beside(inn)));
    await w.wait(4000);
    await mark(w, [hall]);
    w.guide.look(gate('bree').outside);
    await w.wait(5000);
    expect(w.now()).toEqual(w.middle(gate('bree').outside));
  });
  it('on the map one is on is as it was: no other map', async () => {
    const w = await world(inn);
    await mark(w, [gate('bree').inside, hall]);
    expect(w.now()!.part).toBe('bree');
  });
});

describe('the switch turned off', () => {
  it('while one looks elsewhere: all one map, with that room or the character in the middle', async () => {
    const w = await world(hall);
    const { outside } = gate('moria');
    w.guide.look(outside);
    await w.wait();
    w.set(false);
    await w.wait();
    expect(w.now()).toEqual(w.middle(outside));
    await w.walk(beside(hall));
    expect(w.now()).toEqual(w.middle(beside(hall)));
    await w.friend(inn);
    expect(w.beacons()).toEqual([]); // (`outside` says that all is in the picture.)
  });
});

describe('the gates', () => {
  it('a press on the room outside shows the place; other rooms are no gates, nor where one can only leave', () => {
    expect(gateAt(areas, gate('moria').outside)?.inside).toBe(gate('moria').inside);
    expect(gateAt(areas, inn)).toBe(null);
    const only = areas.list[2]!.gates.filter((g) => !g.both);
    expect(only.length).toBe(2);
    expect(gateAt(areas, map.names.indexOf('Rapids in the River Bruinen'))).toBe(null);
  });
  it('the nearest of a place is by the way there, or by the picture', () => {
    const moria = areas.list[1]!;
    const own = maps.get('moria')!;
    for (const g of moria.gates) {
      expect(gateFrom(map, moria, g.inside)).toBe(g);
      expect(gateFrom(map, moria, null, { x: own.x[g.inside]!, y: own.y[g.inside]!, where: own })).toBe(g);
    }
  });
  it('each way out has a name, short', () => {
    const names = (id: string) => [...new Set(areas.list.find((a) => a.place.id === id)!.gates.map((g) => outName(map, g, areas.list.find((a) => a.place.id === id)!.place.name)))];
    expect(names('bree')).toEqual(['to the Old East Road']);
    expect(names('moria')).toEqual(['to the Redhorn Pass', 'to Eregion']);
    expect(names('rivendell')).toEqual(['to the Ettenmoors', 'to the Bruinen']);
  });
  it('no room of another map lies on this one', () => {
    for (const [id, m] of maps) expect(m.z.every((z, r) => (z !== AWAY) === (partAt(r) === id))).toBe(true);
  });
});
