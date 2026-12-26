import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import type { MapData } from '../../src/map/model';
import { type RoomInfo, type ToBox, factsOf, roomInfo } from '../../src/map/room-info';
import { FLAGS, badgesOf } from '../../src/map/signs';
import { OwnNotes, roomKey } from '../../src/map/own-notes';
import { Scene } from '../core/scene';
import { type BoxNow, exitWords, layBox } from '../core/ui/room-box';
import { type BoxEnv, type Ground, type Guest, MapBox, NOTE, beside } from '../core/views/map-box';

Object.assign(globalThis, { host: { measure: (_f: string, _b: boolean, _i: boolean, size: number, _k: number, t: string) => t.length * size * 0.6 } });
const map: MapData = await readMm2(new Uint8Array(readFileSync(new URL('../../public/map/arda.mm2', import.meta.url))));
const NOW: BoxNow = { own: null, writes: false, pins: false, way: 'show', copied: false, more: true };
const STYLES = ['land', 'parchment', 'board', 'flat'] as const;
const signs = (r: number) => badgesOf(map.mobFlags[r]!, map.loadFlags[r]!).map((k) => FLAGS[k]!);
const infoOf = (room: number, more: Partial<RoomInfo> = {}): RoomInfo => ({ room, key: roomKey(map, room), hidden: false, ...roomInfo(map, room), steps: 4, dirs: '4e', deadly: false, ...more });

it('says at the herbs which herb it is, at the quest which quest', () => {
  expect(factsOf('Herb: sage', ['herb', 'water'], 'herb')[0]).toEqual({ icon: 'herb', says: 'Herbs', text: 'sage' });
  expect(factsOf('Herb: sage\nHerb: mint\nHebr: rue', ['herb'])[0]!.text).toBe('sage, mint, rue');
  expect(factsOf('Quest: Arrowhead hunt', ['quest_mob', 'shop'], 'shop').map((f) => [f.icon, f.text])).toEqual([['shop', ''], ['quest_mob', 'Arrowhead hunt']]);
  // Words of no kind: at the sign they are about, else as the map's note.
  expect(factsOf('reveal key', ['key'])).toMatchObject([{ icon: 'key', text: 'reveal key' }]);
  expect(factsOf('notrack', ['water'])).toMatchObject([{ icon: 'map', says: 'Map note', text: 'notrack' }, { icon: 'water', text: '' }]);
  expect(factsOf('', ['herb'])[0]!.text).toContain('does not say');
});

it('no note of the map is lost, and no sign tells nothing', () => {
  const plain = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
  for (let r = 0; r < map.roomCount; r++) {
    const kinds = signs(r);
    const note = map.notes[r]!;
    if (!note && !kinds.length) continue;
    const { facts } = roomInfo(map, r);
    const said = plain(facts.map((f) => f.text).join(' '));
    for (const l of note.split(/[\n;]/).map((w) => plain(w.replace(/^\s*(herbs?|hebr|quests?|item|eq|equipment|load|hidden)\s*:/i, '')))) if (l && !said.includes(l)) throw new Error(`${r}: ${l} is not in ${said}`);
    for (const flag of kinds) {
      const [first] = roomInfo(map, r, { flag }).facts;
      if (first!.icon !== flag || !first!.says) throw new Error(`${r}: ${flag} tells nothing`);
    }
  }
});

it('every room with words fits its box, in every look, and the foot is always there', () => {
  const rooms = [...Array(map.roomCount).keys()].filter((r) => map.notes[r] || signs(r).length > 2).filter((_, i) => i % 9 === 0);
  for (const style of STYLES) for (const r of rooms) {
    const l = layBox(style, infoOf(r), NOW, 372, 420, 1);
    expect(l.h).toBeLessThanOrEqual(420);
    for (const { r: b } of l.spots) expect(b.x >= 0 && b.x + b.w <= l.w && b.y >= 0 && b.y + b.h <= l.h).toBe(true);
    for (const w of [...l.head, ...l.foot]) expect(w.y >= 0 && w.y + w.h <= l.h + 0.5).toBe(true);
  }
  const long = layBox('land', infoOf(rooms[0]!, { desc: 'word '.repeat(400) }), NOW, 372, 300, 1);
  expect(long.h).toBeLessThanOrEqual(301);
  expect(long.all).toBeGreaterThan(long.view.h);
});
it('says what marks a way out has', () => {
  expect(exitWords('{north}, *east*, |up|').map((e) => [e.name, e.more])).toEqual([['north', 'door'], ['east', ''], ['up', 'climb']]);
});

const free = { x: 6, y: 6, w: 1388, h: 800 };
it('stands beside its room and never over it', () => {
  for (let x = 0; x < 1360; x += 40) for (let y = 0; y < 780; y += 40) for (const side of [null, 'left', 'above'] as const) {
    const room = { x, y, w: 40, h: 40 };
    const at = beside(room, 372, 300, free, 14, side && { side, up: 90 })!;
    const over = at.x < x + 40 && at.x + 372 > x && at.y < y + 40 && at.y + 300 > y;
    if (over) throw new Error(`over its room at ${x}, ${y}`);
    expect(at.x >= 6 && at.x + 372 <= 1394 && at.y >= 6 && at.y + 300 <= 806).toBe(true);
  }
  // It stays on the side it is on while there is room.
  expect(beside({ x: 600, y: 300, w: 40, h: 40 }, 372, 300, free, 14)!.side).toBe('right');
  expect(beside({ x: 600, y: 300, w: 40, h: 40 }, 372, 300, free, 14, { side: 'left', up: 90 })!.side).toBe('left');
  expect(beside({ x: 100, y: 100, w: 40, h: 40 }, 372, 300, { x: 0, y: 0, w: 300, h: 240 }, 14)).toBeNull();
});

const setup = (ground: Partial<Ground> = {}) => {
  let t = 1000;
  const said: ToBox[] = [];
  const own = new OwnNotes(null, () => {});
  const focus = vi.fn();
  const lead = vi.fn();
  const sys = vi.fn();
  const seen = { map: true };
  let guest: Guest | null = null;
  const env: BoxEnv = {
    own, say: (m) => said.push(m), changed: () => {}, now: () => t, style: () => 'land', bg: () => '#121416', focus, copy: () => {}, way: () => null, lead, stop: () => {}, guest: (g) => (guest = g), sys, spare: () => ({ map: { x: 0, y: 0, w: 1400, h: 840 }, free: { x: 0, y: 0, w: 1400, h: 840 }, own: false, cell: { w: 8.4, h: 17, dpr: 1 } }),
    ground: () => (!seen.map ? null : { map: { x: 900, y: 300, w: 500, h: 325 }, free: { x: 0, y: 0, w: 1400, h: 840 }, own: false, cell: { w: 8.4, h: 17, dpr: 1 }, ...ground }),
  };
  const box = new MapBox(env);
  const n = (): number => (said.filter((m) => m.t === 'box').at(-1) as { n: number }).n;
  const come = (room = 5, rect = { x: 240, y: 140, w: 40, h: 40 }): void => box.take({ t: 'box', n: n(), info: infoOf(room), rect, moving: false });
  const scene = (): Scene => {
    const s = new Scene({ w: 8.4, h: 17, dpr: 1 });
    guest!.render(s);
    return s;
  };
  const press = (name: string): void => scene().hots.find((h) => h.name === `box-${name}`)!.go!();
  return { box, sys, seen, said, own, focus, lead, come, scene, press, guest: () => guest, on: (ms: number) => void (t += ms) };
};
it('opens at once, goes with its room, and closes when that is out of the picture', () => {
  vi.useFakeTimers();
  const q = setup();
  q.box.ask({ x: 10, y: 10 });
  expect(q.box.open).toBe(false);
  q.come();
  expect(q.box.open).toBe(true);
  const at = { ...q.guest()!.rect };
  expect(q.scene().sheets[0]!.fade).toBeGreaterThan(0.3);
  q.box.take({ t: 'boxAt', rect: { x: 230, y: 135, w: 40, h: 40 } });
  expect([q.guest()!.rect.x - at.x, q.guest()!.rect.y - at.y]).toEqual([-10, -5]);
  q.box.take({ t: 'boxAt', rect: null });
  expect(q.box.open).toBe(false);
  // (It is seen going, and takes no press.)
  expect(q.scene().hots).toEqual([]);
  q.on(200);
  vi.advanceTimersByTime(200);
  expect(q.guest()).toBeNull();
  vi.useRealTimers();
});
it('knows when the player walks on: the way is another, and it goes from over their token', () => {
  const q = setup();
  q.box.ask({ x: 10, y: 10 });
  q.come();
  const at = { ...q.guest()!.rect };
  const rect = { x: 240, y: 140, w: 40, h: 40 };
  const you = { x: at.x - 900 + 60, y: 150, w: 40, h: 40 };
  q.box.take({ t: 'boxAt', rect, you, way: { steps: 3, dirs: '2n e', deadly: false } });
  const to = q.guest()!.rect;
  expect(to.x + to.w <= you.x + 900 || to.x >= you.x + 940 || to.y + to.h <= you.y + 300 || to.y >= you.y + 340).toBe(true);
  expect((q.box as unknown as { info: { steps: number } }).info.steps).toBe(3);
  // (And stays there while nothing is under it.)
  q.box.take({ t: 'boxAt', rect, you });
  expect(q.guest()!.rect).toEqual(to);
});
it('an answer to an older press does nothing, and a press beside every room closes it', () => {
  const q = setup();
  q.box.ask({ x: 1, y: 1 });
  q.box.ask({ x: 2, y: 2 });
  q.box.take({ t: 'box', n: 1, info: infoOf(3), rect: { x: 0, y: 0, w: 9, h: 9 }, moving: false });
  expect(q.box.open).toBe(false);
  q.come(5);
  expect(q.box.room).toBe(5);
  q.box.ask({ x: 3, y: 3 });
  q.box.take({ t: 'box', n: 3, info: null, rect: { x: 0, y: 0, w: 0, h: 0 }, moving: false });
  expect(q.box.open).toBe(false);
});
it('stays while a note is written, whatever becomes of its room or its pane, and goes when that is done', () => {
  vi.useFakeTimers();
  for (const ends of ['submit', 'cancel'] as const) {
    const q = setup();
    q.box.ask({ room: 5 });
    q.come();
    q.press('note');
    q.focus.mockClear();
    q.box.onField(NOTE, { type: 'change', text: 'two tr' });
    q.box.take({ t: 'boxAt', rect: null });
    q.seen.map = false;
    q.box.update();
    q.box.leave();
    expect(q.box.writing).toBe(true);
    expect(q.scene().fields).toHaveLength(1);
    expect(q.focus).not.toHaveBeenCalledWith(null);
    // (Another window for a while: the field is kept for when one is back.)
    q.guest()!.onAway('two tro');
    vi.advanceTimersByTime(500);
    expect(q.box.writing).toBe(true);
    q.box.onField(NOTE, { type: 'change', text: 'two trolls' });
    q.box.onField(NOTE, ends === 'submit' ? { type: 'submit', text: 'two trolls' } : { type: 'cancel' });
    expect(q.box.open).toBe(false);
    expect(q.focus).toHaveBeenLastCalledWith(null, false);
    if (ends === 'submit') expect(q.own.in(5)?.text).toBe('two trolls');
  }
  vi.useRealTimers();
});
it('`#map note` where the map knows no room says so, and what was typed is not to be sent', () => {
  const q = setup();
  q.box.ask('here', { write: true });
  q.box.take({ t: 'box', n: 1, info: null, rect: { x: 0, y: 0, w: 0, h: 0 }, moving: false });
  expect(q.sys).toHaveBeenCalledOnce();
  expect([q.box.nowhere, q.box.nowhere]).toEqual([true, false]);
});
it('an answer that never comes takes the older box along: nobody would tell it of its room any more', () => {
  const q = setup();
  q.box.ask({ room: 5 });
  q.come();
  q.box.ask('here', { write: true });
  q.box.giveUp();
  expect(q.box.open).toBe(false);
});
it('goes along when only the pane moves', () => {
  const ground = { map: { x: 900, y: 300, w: 500, h: 325 } };
  const q = setup(ground);
  q.box.ask({ room: 5 });
  q.come();
  const at = q.guest()!.rect.y;
  ground.map = { x: 900, y: 100, w: 500, h: 325 };
  q.guest()!.onLaid();
  expect(q.guest()!.rect.y).toBeLessThan(at);
});
it('keeps a note that is being written, and Escape in the field throws it away', () => {
  const q = setup();
  q.box.ask({ room: 5 });
  q.come();
  q.press('note');
  expect(q.focus).toHaveBeenLastCalledWith(NOTE, false);
  expect(q.scene().fields).toHaveLength(1);
  q.box.onField(NOTE, { type: 'change', text: 'trolls at night' });
  q.box.close();
  expect(q.own.in(5)!.text).toBe('trolls at night');
  expect(q.focus).toHaveBeenLastCalledWith(null);
  q.box.ask({ room: 5 });
  q.come();
  q.press('note');
  q.box.onField(NOTE, { type: 'change', text: 'x' });
  q.box.onField(NOTE, { type: 'cancel' });
  expect([q.own.in(5)!.text, q.box.open]).toEqual(['trolls at night', true]);
  q.press('pin');
  q.press('pin-2');
  expect(q.own.in(5)!.pin).toBe('flag');
  q.press('drop');
  expect(q.own.in(5)).toBeUndefined();
  // The way: the map is led there before the box lets go of it.
  q.press('way');
  expect(q.lead).toHaveBeenCalledWith(5, map.names[5]);
  expect(q.box.open).toBe(false);
});
it('a press on any of its buttons leaves the note its keys, also when its room is gone', () => {
  vi.useFakeTimers();
  for (const gone of [false, true]) for (const id of ['pin', 'copy', 'pin-2', 'ink-1', 'drop'] as const) {
    const q = setup();
    q.box.ask({ room: 5 });
    q.come();
    q.press('note');
    q.box.onField(NOTE, { type: 'change', text: 'half a' });
    if (gone) q.box.take({ t: 'boxAt', rect: null });
    for (const at of id === 'pin' || id === 'copy' ? [id] : ['pin', id]) {
      q.box.onField(NOTE, { type: 'blur', text: 'half a' });
      q.press(at);
      vi.advanceTimersByTime(500);
      expect(q.focus, at).toHaveBeenLastCalledWith(NOTE, false);
      expect(q.scene().fields, at).toHaveLength(1);
    }
  }
  vi.useRealTimers();
});
it('#map note waits for the field, and what is written after it opens nothing', () => {
  const q = setup();
  q.box.ask('here', { write: true });
  expect(q.box.hurried).toBe(true);
  q.come();
  expect([q.box.hurried, q.scene().fields.length]).toEqual([false, 1]);
  q.box.close();
  const then = vi.fn();
  q.box.ask('here', { then });
  q.come();
  expect(then).toHaveBeenCalledTimes(1);
  expect(q.box.open).toBe(false);
  q.box.ask('here', { write: true });
  q.box.giveUp();
  q.come();
  expect([q.box.open, q.box.wanted]).toEqual([false, false]);
});
it('in a small window of its own the map gives way, and the room is seen over the box', () => {
  const all = { x: 0, y: 0, w: 300, h: 240 };
  const q = setup({ map: all, free: all, own: true });
  q.box.ask({ x: 1, y: 1 });
  q.come(5, { x: 130, y: 100, w: 40, h: 40 });
  const gives = q.said.filter((m) => m.t === 'boxFree');
  expect(gives).toHaveLength(1);
  const s = new Scene({ w: 8.4, h: 17, dpr: 1 });
  q.box.inPane(s);
  const at = s.sheets[0]!.at!;
  expect((gives[0] as { free: { h: number } }).free.h).toBeLessThanOrEqual(at.y);
  expect(at.y).toBeGreaterThan(60);
  expect(s.sheets.every((x) => x.key.startsWith('over-'))).toBe(true);
});
