// What kind of a place a room is (core/place-look.ts), and when the client goes along to it (core/place-settle.ts).
import { expect, it, vi } from 'vitest';
import { Bus } from '../../src/core/bus';
import { NOWHERE, PlaceWatch, kindOf } from '../core/place';
import { type Look, lookFor, lookOf } from '../core/place-look';
import { DWELL_MS, LOOK_DWELL_MS, LOOK_STAY_MS, PlaceSettle, STAY_MS } from '../core/place-settle';

const room = (name: string, environment: string, area = '', light = '!', desc?: string): Look => lookOf({ kind: kindOf(environment), environment, name, area, id: 1, ...(desc ? { desc } : {}) }, light);

it('reads caves, and houses that are caves for those who stand in them', () => {
  expect(room('A Dark Cave', 'cavern', '', 'o')).toMatchObject({ kind: 'cave', flame: 0 });
  expect(room('The Prancing Pony Inn', 'indoors')).toMatchObject({ kind: 'building', flame: 1 });
  expect(room('A Dark Tunnel', 'indoors', 'Moria').kind).toBe('cave');
  expect(room('A Filthy Hole', 'indoors', 'Goblin-town').kind).toBe('cave');
});
it('reads woods', () => {
  expect(room('Among Twisted Trees', 'forest', 'Southern Mirkwood')).toMatchObject({ mirk: 1, shire: 0 });
  expect(room('A Birch Grove', 'forest', 'the Shire')).toMatchObject({ mirk: 0, shire: 1 });
});

const seen = { weather: true, blind: false };
const roofed = { weather: false, blind: false };
const told = (kind: Look['kind'], more = {}): Look => lookFor(kind, more);

it('does not flicker when one runs in and out of doors', () => {
  const p = new PlaceSettle();
  p.jump(told('open'), 0);
  let changes = 0;
  for (let t = 100; t < 6000; t += 100) {
    p.say(told((t / 100) % 2 ? 'building' : 'open'), (t / 100) % 2 ? roofed : seen, t);
    if (p.step(t).to) changes++;
  }
  expect(changes).toBe(0);
});
it('goes along after a moment, and stays for some seconds', () => {
  const p = new PlaceSettle();
  p.jump(told('open'), -10_000);
  p.say(told('cave'), roofed, 0);
  expect(p.step(0)).toEqual({ to: null, again: DWELL_MS });
  expect(p.step(DWELL_MS).to?.kind).toBe('cave');
  p.say(told('open'), seen, DWELL_MS + 100);
  expect(p.step(DWELL_MS + 100).again).toBe(STAY_MS - 100);
  expect(p.step(DWELL_MS + STAY_MS).to?.kind).toBe('open');
});
it('is slower with another room of the same kind, quick with a lamp', () => {
  const p = new PlaceSettle();
  p.jump(told('forest', { flame: 1 }), 0);
  p.say(told('forest', { flame: 1, mirk: 1 }), seen, 1000);
  expect(p.step(1000 + LOOK_DWELL_MS).to).toBeNull();
  expect(p.step(LOOK_STAY_MS).to?.mirk).toBe(1);
  p.say(told('forest', { flame: 0, mirk: 1 }), seen, LOOK_STAY_MS + 10);
  expect(p.step(LOOK_STAY_MS + 710).to?.flame).toBe(0);
});
it('keeps what was, asleep, and in a dark room that does not name itself', () => {
  const p = new PlaceSettle();
  p.jump(told('cave', { flame: 1 }), 0);
  p.say(told('unknown'), { weather: false, blind: true }, 10_000);
  expect(p.step(20_000).to).toBeNull();
  p.say(told('unknown'), roofed, 20_000);
  expect(p.step(30_000).to).toMatchObject({ kind: 'cave', flame: 0 });
  p.say(told('unknown'), seen, 30_000);
  expect(p.step(40_000).to?.kind).toBe('open');
});

it('is nowhere when the connection is gone', () => {
  const bus = new Bus();
  const w = new PlaceWatch(bus);
  const told = vi.fn();
  w.subscribe(told);
  bus.emit('gmcp', { pkg: 'Room.Info', data: { environment: 'indoors', name: 'The Prancing Pony Inn', area: 'Bree', id: 3 }, raw: '' } as never);
  expect(w.get().kind).toBe('building');
  bus.emit('conn.state', { state: 'disconnected', prev: 'playing' });
  bus.emit('conn.state', { state: 'connecting', prev: 'disconnected' });
  expect(w.get()).toBe(NOWHERE);
  expect(told).toHaveBeenCalledTimes(2);
});
