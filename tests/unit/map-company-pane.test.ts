// @vitest-environment happy-dom
// The plates and the sign on the Map pane (src/panes/map-company.ts), and whom the map follows between the panes (src/map/following.ts): ADR 0218 addendum.
import { afterEach, expect, it, vi } from 'vitest';
import { type Beacon, YOU } from '../../src/map/company';
import { MapFollow } from '../../src/map/following';
import { MapCompany, type MateGround, signPlace, signText } from '../../src/panes/map-company';

const BOX = { x: 0, y: 0, w: 400, h: 300 };
const mate = (id: number, name: string, u: number, v: number, up = 0): Beacon => ({ id, name, color: 0x3399ff, u, v, up, place: 'Dry Plain' });
const overlap = (a: MateGround['box'], b: MateGround['box']): boolean => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

function setup() {
  const content = document.createElement('div');
  const line = document.createElement('input');
  const canvas = document.createElement('canvas');
  content.append(canvas);
  document.body.append(line, content);
  line.focus();
  const frames: (() => void)[] = [];
  const asked: (number | null)[] = [];
  const at: { ground: MateGround | null; calm: boolean } = { ground: { box: BOX, taken: [], font: 12, family: 'monospace', touch: false }, calm: false };
  const grounds = vi.fn(() => at.ground);
  const mates = new MapCompany({ doc: document, after: canvas, ground: grounds, follow: (id) => asked.push(id), names: () => ['Borin', 'Bofur'], requestFrame: (cb) => frames.push(cb), calm: () => at.calm, wheel: () => {} });
  const all = () => [...content.querySelectorAll<HTMLElement>('.wc-mate')];
  const pos = (el: HTMLElement): [number, number] => el.style.transform.match(/-?\d+/g)!.map(Number) as [number, number];
  const flush = (): void => {
    for (let i = 0; i < 100 && frames.length; i++) frames.shift()!();
  };
  const press = (el: HTMLElement, from: [number, number] = [5, 5], to = from): void => {
    el.dispatchEvent(new PointerEvent('pointerdown', { button: 0, pointerId: 1, clientX: from[0], clientY: from[1], bubbles: true }));
    el.dispatchEvent(new PointerEvent('pointerup', { button: 0, pointerId: 1, clientX: to[0], clientY: to[1], bubbles: true }));
  };
  return { mates, content, line, frames, asked, at, grounds, all, pos, flush, press };
}
afterEach(() => document.body.replaceChildren());

it('nothing is there without anybody outside the picture, and nothing is asked of the page', () => {
  const h = setup();
  h.mates.laid();
  h.mates.take({ t: 'beacons', list: [] });
  expect(h.content.children).toHaveLength(1);
  expect(h.frames).toHaveLength(0);
  expect(h.grounds).not.toHaveBeenCalled();
  h.mates.take({ t: 'beacons', list: [mate(2, 'Borin', 1, 0)] });
  expect(h.all()).toHaveLength(1);
  h.mates.take({ t: 'beacons', list: [] });
  expect(h.content.children).toHaveLength(1);
});

it('a plate at the edge towards each, moved by transform; a press follows, and the line keeps the focus', () => {
  const h = setup();
  h.mates.take({ t: 'beacons', list: [mate(2, 'Borin', 1, 0), mate(3, 'Bofur', -1, 0, 1), mate(YOU, 'You', 0, 1)] });
  const [borin, bofur, you] = h.all() as [HTMLElement, HTMLElement, HTMLElement];
  expect(h.all().map((p) => p.textContent)).toEqual(['Borin', 'Bofur', 'You']);
  expect(h.pos(borin)[0]).toBeGreaterThan(300);
  expect(h.pos(bofur)[0]).toBeLessThan(10);
  expect(h.pos(you)[1]).toBeGreaterThan(250);
  expect([borin.hasAttribute('data-right'), bofur.hasAttribute('data-right'), bofur.dataset.up, borin.dataset.up]).toEqual([true, false, '1', undefined]);
  expect(borin.tabIndex).toBe(-1);
  h.press(borin);
  h.press(you);
  // Moved far away in between: no press.
  h.press(bofur, [5, 5], [60, 5]);
  expect(h.asked).toEqual([2, null]);
  const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
  borin.dispatchEvent(down);
  expect(down.defaultPrevented).toBe(true);
  expect(document.activeElement).toBe(h.line);
  // The same element goes along.
  h.mates.take({ t: 'beacons', list: [mate(2, 'Borin', 0.99, 0.1)] });
  expect(h.all()).toEqual([borin]);
});

it('one that is pushed aside slides; at once for who wants nothing to move, after a cut and in a pane of another size', () => {
  const h = setup();
  const list = [mate(2, 'Borin', 1, 0)];
  h.mates.take({ t: 'beacons', list });
  const plate = h.all()[0]!;
  const was = h.pos(plate);
  const box = { x: 300, y: 120, w: 100, h: 60 };
  const push = (on: boolean): void => {
    h.at.ground = { ...h.at.ground!, taken: on ? [box] : [] };
    h.mates.laid();
  };
  push(true);
  h.frames.shift()!();
  const step = Math.hypot(h.pos(plate)[0] - was[0], h.pos(plate)[1] - was[1]);
  expect(step).toBeGreaterThan(0);
  expect(step).toBeLessThan(20);
  h.flush();
  const there = h.pos(plate);
  expect(overlap({ x: there[0], y: there[1], w: parseFloat(plate.style.width), h: 21 }, box)).toBe(false);
  h.at.calm = true;
  push(false);
  h.frames.shift()!();
  expect(h.pos(plate)).toEqual(was);
  expect(h.frames).toHaveLength(0);
  h.at.calm = false;
  h.mates.take({ t: 'beacons', list: [mate(2, 'Borin', -1, 0)], cut: true });
  expect(h.pos(plate)[0]).toBeLessThan(10);
  h.at.ground = { ...h.at.ground!, box: { ...BOX, w: 200 } };
  h.mates.take({ t: 'beacons', list });
  expect(h.pos(plate)[0]).toBeGreaterThan(100);
  expect(h.frames).toHaveLength(0);
});

it('the sign: whom, that they have left, that the map does not know; its x ends it; plates stand clear of it', () => {
  const h = setup();
  const led = { id: 2, name: 'Borin', color: 1 };
  h.mates.take({ t: 'company', led, state: 'with' });
  const sign = h.content.querySelector<HTMLElement>('.wc-mate-sign')!;
  expect(sign.textContent).toBe('Following Borin');
  h.mates.take({ t: 'beacons', list: [mate(3, 'Bofur', 0, -1)] });
  const [x, y] = h.pos(h.all()[0]!);
  const [sx, sy] = h.pos(sign);
  expect(overlap({ x, y, w: parseFloat(h.all()[0]!.style.width), h: 21 }, { x: sx, y: sy, w: parseFloat(sign.style.width), h: 21 })).toBe(false);
  h.mates.take({ t: 'company', led, state: 'lost' });
  expect(sign.textContent).toBe('Borin is somewhere the map does not know');
  h.at.ground = { ...h.at.ground!, box: { ...BOX, w: 190 } };
  h.mates.take({ t: 'company', led, state: 'left' });
  expect(sign.textContent).toBe('Borin has left');
  sign.querySelector<HTMLElement>('.wc-mate-end')!.click();
  expect(h.asked).toEqual([null]);
  h.mates.take({ t: 'beacons', list: [] });
  h.mates.take({ t: 'company', led: null, state: 'with' });
  expect(h.content.children).toHaveLength(1);
  h.mates.take({ t: 'company', led, state: 'with' });
  h.mates.dispose();
  expect(h.content.children).toHaveLength(1);
  expect(signText('Bo', 'with')).toEqual(['Following Bo', 'Bo']);
});

it('the sign stands at the top in the middle, else beside or under what is there, else nowhere', () => {
  expect(signPlace(100, 20, BOX, [])).toEqual({ x: 150, y: 5, w: 100, h: 20 });
  expect(signPlace(100, 20, BOX, [{ x: 140, y: 0, w: 60, h: 40 }])).toMatchObject({ x: 205, y: 5 });
  expect(signPlace(100, 20, BOX, [{ x: 0, y: 0, w: 400, h: 100 }])).toMatchObject({ x: 150, y: 105 });
  expect(signPlace(100, 20, BOX, [BOX])).toBeNull();
});

it('between the panes: a name asks the Map pane, and once more ends it; nothing while the map is not shown', () => {
  const f = new MapFollow();
  const asked: (number | null)[] = [];
  const heard = vi.fn();
  f.subscribe(heard);
  f.press(2);
  let shown = false;
  const off = f.attach({ follow: (id) => asked.push(id), shown: () => shown });
  f.press(2);
  expect(asked).toEqual([]);
  shown = true;
  f.changed();
  f.changed();
  expect(heard).toHaveBeenCalledTimes(1);
  f.press(2);
  f.say({ id: 2, name: 'Borin', color: 1 }, 'with');
  f.press(3);
  f.press(2);
  expect(asked).toEqual([2, 3, null]);
  // One who has left is not in the pane any more.
  f.say({ id: 2, name: 'Borin', color: 1 }, 'left');
  expect(f.follows).toBeNull();
  off();
  expect(f.shown).toBe(false);
});

it('on a phone a name opens the large map and then follows; where it cannot open, nothing is followed', () => {
  const f = new MapFollow();
  const asked: (number | null)[] = [];
  let shown = false;
  let room = true;
  f.attach({ follow: (id) => asked.push(id), shown: () => shown });
  expect(f.ready).toBe(false);
  f.opener = (then) => (room && ((shown = true), then()), room);
  expect(f.ready).toBe(true);
  f.press(2);
  expect(asked).toEqual([2]);
  [shown, room] = [false, false];
  f.press(3);
  expect(asked).toEqual([2]);
});
