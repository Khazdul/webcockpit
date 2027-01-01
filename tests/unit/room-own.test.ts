// @vitest-environment happy-dom
// The player's own notes in the room's box (src/panes/room-own.ts, ADR 0220): whose the keys are, what is
// kept and what is put away, and that a note is never anything but text.
import { afterEach, expect, it, vi } from 'vitest';
import { MapNotes } from '../../src/map/map-notes-store';
import { NOTES_MAX } from '../../src/map/map-notes';
import { NOTE_MAX, PIN_COLORS } from '../../src/map/own-notes';
import type { FromBox, RoomInfo, ToBox } from '../../src/map/room-info';
import { RoomBox } from '../../src/panes/room-box';
import { RoomOwn } from '../../src/panes/room-own';

const RECT = { x: 100, y: 100, w: 20, h: 20 };
const info = (room: number): RoomInfo => ({ room, name: `Room ${room}`, area: '', key: { server: room, hash: room, name: `Room ${room}`, x: room, y: 0, z: 0 }, desc: 'A room.', lay: [], exits: '', facts: [], hidden: false, steps: 2, dirs: '2n', deadly: false, unsure: false });

let done: (() => void)[] = [];
function setup(notes = new MapNotes({ now: () => 1000 })) {
  const host = document.createElement('div');
  const line = document.createElement('input');
  const map = document.createElement('div');
  host.append(line, map);
  document.body.append(host);
  // (happy-dom lays nothing out: what is in the page is seen.)
  Object.defineProperty(line, 'offsetParent', { value: host });
  line.focus();
  const said: ToBox[] = [];
  const lost: string[] = [];
  const told: string[] = [];
  let ground = true;
  const box = new RoomBox({
    doc: document,
    host: () => host,
    ground: () => (ground ? { map: { x: 0, y: 0, w: 400, h: 300 }, k: 1, free: { x: 0, y: 0, w: 1000, h: 700 }, mind: () => [] } : null),
    say: (m) => said.push(m),
    ways: () => true,
    picture: () => null,
    copy: async () => true,
    mapPress: (e) => e.target === map,
    nowhere: (w) => lost.push(w),
  });
  const own = new RoomOwn({ doc: document, notes, sized: () => box.resized(), wrote: () => box.wrote(), focusGame: () => line.focus(), say: (t) => told.push(t) });
  box.own = own;
  done.push(() => (box.dispose(), own.dispose()));
  const q = <T extends HTMLElement>(s: string): T | null => host.querySelector<T>(`.wc-rbox:not([data-going]) ${s}`);
  const n = () => said.flatMap((m) => (m.t === 'box' ? [m.n] : [])).at(-1)!;
  const answer = (room: number | null): void => box.take({ t: 'box', n: n(), info: room === null ? null : info(room), rect: RECT, moving: false } as FromBox);
  const open = (room = 5): void => {
    box.ask({ x: 110, y: 110 });
    answer(room);
  };
  const field = () => host.querySelector<HTMLTextAreaElement>('textarea');
  const type = (t: string): void => {
    field()!.value = t;
    field()!.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const key = (k: string, init: KeyboardEventInit = {}): KeyboardEvent => {
    const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
    document.activeElement!.dispatchEvent(e);
    return e;
  };
  const press = (s: string): void => q(s)!.click();
  const rows = () => [...host.querySelectorAll<HTMLElement>('.wc-rbox:not([data-going]) button.wc-rbox-note')];
  const isOpen = (): boolean => host.querySelector('.wc-rbox:not([data-going])') !== null;
  return { box, own, notes, host, line, map, said, lost, told, q, open, answer, field, type, key, press, rows, isOpen, hide: (on: boolean) => (ground = !on) };
}
afterEach(() => {
  for (const f of done.splice(0)) f();
  document.body.replaceChildren();
});

it('the pencil opens the field, which has the keys; Enter saves and the line has them again', () => {
  const h = setup();
  const heard: string[] = [];
  h.line.addEventListener('keydown', (e) => heard.push(e.key));
  h.open();
  expect(document.activeElement).toBe(h.line);
  h.press('.wc-rbox-act-note');
  expect(document.activeElement).toBe(h.field());
  expect(h.field()!.closest('[data-wc-own-keys]')).not.toBeNull();
  h.type('  Sage\n by the well ');
  // (Enter that is held down, or that chooses a word of an input method, is not the player's.)
  h.key('Enter', { repeat: true });
  h.key('Enter', { isComposing: true });
  expect(h.notes.all()).toHaveLength(0);
  h.key('Enter');
  expect(h.notes.all()).toMatchObject([{ text: 'Sage by the well', pin: 'note', server: 5, name: 'Room 5' }]);
  expect([h.field(), document.activeElement === h.line, heard]).toEqual([null, true, []]);
  expect(h.rows().map((r) => r.textContent)).toEqual(['Sage by the well']);
  // A press on it changes it; the same words make no new version.
  h.rows()[0]!.click();
  expect(h.field()!.value).toBe('Sage by the well');
  const [was] = h.notes.all();
  h.key('Enter');
  expect(h.notes.all()[0]).toBe(was);
});

it('is text and never markup, whoever wrote it', () => {
  const h = setup();
  const evil = '<img src=x onerror="hit()"><script>hit()</script>#say {x}';
  h.notes.set(info(5).key, { text: evil });
  h.notes.set(info(5).key, { text: 'pin of another version', pin: 'constructor' as never });
  h.open();
  expect(h.rows().map((r) => r.textContent)).toEqual(expect.arrayContaining([evil]));
  h.rows().find((r) => r.textContent === evil)!.click();
  expect(h.field()!.value).toBe(evil);
  h.key('Escape');
  h.press('.wc-rbox-act-pin');
  expect(h.host.querySelector('img, script')).toBeNull();
  expect(h.host.querySelectorAll('.wc-rbox-note .wc-pin').length).toBe(2);
});

it('Esc closes what was opened last, and the words that were not saved are kept beside the note', () => {
  const h = setup();
  h.notes.set(info(5).key, { text: 'old' });
  h.open();
  h.press('.wc-rbox-act-note');
  h.type('half a tho');
  h.press('.wc-rbox-act-pin');
  expect(document.activeElement).toBe(h.field());
  h.key('Escape');
  expect([h.q('.wc-rbox-pins'), h.field()?.value]).toEqual([null, 'half a tho']);
  h.key('Escape');
  expect([h.field(), h.isOpen(), h.notes.all()[0]!.text]).toEqual([null, true, 'old']);
  expect(h.q('.wc-rbox-said')!.textContent).toContain('Not saved: half a tho');
  h.key('Escape');
  expect(h.isOpen()).toBe(false);
  // Also when the box is opened again: a press goes on with it.
  h.open();
  h.press('.wc-rbox-put');
  expect(h.field()!.value).toBe('half a tho');
  h.key('Escape');
  h.q('.wc-rbox-do')!.click();
  expect([h.notes.all()[0]!.text, h.q('.wc-rbox-said')]).toEqual(['half a tho', null]);
  // With nothing changed there is nothing to keep.
  h.press('.wc-rbox-act-note');
  h.key('Escape');
  expect(h.q('.wc-rbox-said')).toBeNull();
});

it('all that closes the box but Esc saves: the cross, a press beside it, another room, a search', () => {
  const h = setup();
  const write = (t: string): void => {
    h.open();
    h.press('.wc-rbox-act-note');
    h.type(t);
  };
  write('a');
  h.press('.wc-rbox-close');
  expect(h.notes.all()[0]!.text).toBe('a');
  write('b');
  h.line.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  expect([h.isOpen(), h.notes.all()[0]!.text]).toEqual([false, 'b']);
  write('c');
  h.open(6);
  expect([h.notes.all()[0]!.text, h.field(), h.rows()]).toEqual(['c', null, []]);
  h.open(5);
  h.press('.wc-rbox-act-note');
  h.type('d');
  h.box.close();
  expect([h.notes.all()[0]!.text, h.notes.all().length, document.activeElement === h.line]).toEqual(['d', 1, true]);
  write('e');
  window.dispatchEvent(new Event('pagehide'));
  expect(h.notes.all()[0]!.text).toBe('e');
});

it('stays while the player writes, also when its room or the whole map is gone', () => {
  const h = setup();
  h.open();
  h.press('.wc-rbox-act-note');
  h.type('still wri');
  h.box.take({ t: 'boxAt', rect: null } as FromBox);
  h.hide(true);
  h.box.laid();
  h.box.leave();
  expect([document.activeElement === h.field(), h.field()?.value]).toEqual([true, 'still wri']);
  h.key('Enter');
  expect([h.isOpen(), h.notes.all()[0]!.text, document.activeElement === h.line]).toEqual([false, 'still wri', true]);
});

it('pins and colours: chosen at once, also before there are words; Remove can be undone', () => {
  const h = setup();
  h.open();
  h.press('.wc-rbox-act-pin');
  expect(h.host.querySelectorAll('.wc-rbox-pick')).toHaveLength(14);
  expect(h.q('.wc-rbox-drop')).toBeNull();
  h.press('.wc-rbox-pick[aria-label="Danger"], .is-pin:nth-child(4)');
  expect(h.notes.all()).toMatchObject([{ text: '', pin: 'danger' }]);
  expect(h.rows()[0]!.textContent).toBe('Marked by you');
  h.press('.is-ink:nth-child(3)');
  expect(h.notes.all()[0]!.color).toBe(PIN_COLORS[2]);
  h.press('.wc-rbox-act-note');
  h.type('trolls');
  h.press('.is-pin:nth-child(2)');
  expect(h.field()!.value).toBe('trolls');
  h.press('.wc-rbox-drop');
  expect([h.notes.all().length, h.field()]).toEqual([0, null]);
  h.q('.wc-rbox-said .wc-rbox-do')!.click();
  expect(h.notes.all()).toMatchObject([{ text: 'trolls', pin: 'star', color: PIN_COLORS[2] }]);
});

it('two notes on one room: each has its row, and is changed by itself', () => {
  let now = 1000;
  const h = setup(new MapNotes({ now: () => now++ }));
  h.notes.set(info(5).key, { text: 'first' });
  h.notes.set(info(5).key, { text: 'second' });
  h.open();
  expect(h.rows().map((r) => r.textContent)).toEqual(['second', 'first']);
  h.rows()[1]!.click();
  h.type('first, changed');
  // Another device's change comes meanwhile: the field keeps its words, its caret and the keys.
  const el = h.field()!;
  el.setSelectionRange(3, 3);
  h.notes.set(info(5).key, { text: 'third' });
  expect([h.field() === el, document.activeElement === el, el.selectionStart, el.value]).toEqual([true, true, 3, 'first, changed']);
  h.key('Enter');
  expect(h.notes.all().map((n) => n.text).sort()).toEqual(['first, changed', 'second', 'third']);
});

it('a note that is gone while it is written on is written again', () => {
  const h = setup();
  const n = h.notes.set(info(5).key, { text: 'x' })!;
  h.open();
  h.press('.wc-rbox-act-note');
  h.type('x and more');
  h.notes.remove(n.uid);
  expect(h.field()!.value).toBe('x and more');
  h.key('Enter');
  expect(h.notes.all()).toMatchObject([{ uid: n.uid, text: 'x and more' }]);
});

it('at the limits: 300 letters, a longer one from elsewhere, and as many notes as there is room for', () => {
  const h = setup();
  h.open();
  h.press('.wc-rbox-act-note');
  expect(h.field()!.maxLength).toBe(NOTE_MAX);
  h.type('x'.repeat(NOTE_MAX - 3));
  expect(h.q('.wc-rbox-hint')!.textContent).toBe(`${NOTE_MAX - 3} of ${NOTE_MAX}`);
  h.type('');
  h.key('Enter');
  expect(h.notes.all()).toHaveLength(0);
  for (let i = 0; i < NOTES_MAX; i++) h.notes.set(info(100 + i).key, { text: 'x' });
  h.press('.wc-rbox-act-note');
  expect([h.field(), h.q('.wc-rbox-said')!.textContent]).toEqual([null, expect.stringContaining(`${NOTES_MAX} notes`)]);
  expect(document.activeElement).toBe(h.line);
});

it('a browser that does not store it says so', async () => {
  const h = setup(new MapNotes({ openDb: () => Promise.reject(new DOMException('full', 'QuotaExceededError')), now: () => 1000 }));
  h.open();
  h.press('.wc-rbox-act-note');
  h.type('x');
  h.key('Enter');
  await h.notes.stored();
  expect(h.q('.wc-rbox-said')!.textContent).toMatch(/did not store/);
  expect(h.rows()).toHaveLength(1);
});

it('`#map note`: what is typed before the map has answered is the note’s, and is never lost', () => {
  const h = setup();
  h.box.ask('here', true);
  expect(document.activeElement).toBe(h.field());
  h.type('sage');
  h.answer(5);
  expect([document.activeElement === h.field(), h.field()!.value, h.q('textarea') !== null]).toEqual([true, 'sage', true]);
  h.key('Enter');
  // Enter before the answer.
  h.box.ask('here', true);
  h.type('mint');
  h.key('Enter');
  h.answer(6);
  expect(h.notes.all().map((n) => [n.server, n.text]).sort()).toEqual([[5, 'sage'], [6, 'mint']]);
  // Nobody knows where they are.
  h.box.ask('here', true);
  h.type('thyme');
  h.answer(null);
  expect([h.lost, h.field(), document.activeElement === h.line]).toEqual([['thyme'], null, true]);
});

it('who asks where the player is opens nothing and closes nothing', () => {
  const h = setup();
  h.open();
  const then = vi.fn();
  h.box.whereNow(then);
  h.box.take({ t: 'box', n: (h.said.at(-1) as { n: number }).n, info: info(9), rect: RECT, moving: false } as FromBox);
  expect(then).toHaveBeenCalledWith(info(9));
  expect(h.said.at(-1)).toMatchObject({ t: 'box', at: { room: 5 } });
  expect(h.q('.wc-rbox-name')!.textContent).toBe('Room 5');
});
