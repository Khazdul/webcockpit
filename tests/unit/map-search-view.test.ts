// @vitest-environment happy-dom
// The search on the map (src/panes/map-search.ts, ADR 0219): what it asks, what it shows, and whose the keys are.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Hit } from '../../src/map/find';
import type { ToGuide } from '../../src/map/guide';
import { MapNotes } from '../../src/map/map-notes-store';
import { MapSearchDoor, mapCommand, noteWhole, noteWords } from '../../src/map/search-door';
import { MapSearch, type SearchGround, WIDE_MS } from '../../src/panes/map-search';

const hit = (room: number, name: string, steps: number | null, more: Partial<Hit> = {}): Hit => ({ room, name, area: 'Bree', steps, ...more });
const HITS = [hit(5, 'A Glade', 0, { why: { k: 'note', text: 'Herb: sage', at: [6, 10] } }), hit(7, 'Hill Road', 12), hit(8, 'Hill Road', 80, { deadly: true }), hit(9, 'Far Away', null)];
const BY = { all: 4, name: 2, note: 1, herb: 1, text: 0 };

const made: MapSearch[] = [];
function setup(o: { small?: boolean; touch?: boolean; notes?: MapNotes } = {}) {
  const cockpit = document.createElement('div');
  const line = document.createElement('input');
  const pane = document.createElement('div');
  const before = document.createElement('div');
  pane.append(before);
  cockpit.append(line, pane);
  document.body.append(cockpit);
  line.focus();
  const said: ToGuide[] = [];
  const boxes: number[] = [];
  const state: { box: boolean; led: number | null } = { box: false, led: null };
  const ways: [number, string][] = [];
  const box = o.small ? { x: 0, y: 0, w: 150, h: 160 } : { x: 0, y: 0, w: 700, h: 500 };
  let ground: SearchGround | null = { area: box, map: box, pane: { ...box, x: 800 }, free: { x: 0, y: 0, w: 1000, h: 700 }, cell: 9 };
  const s = new MapSearch({ doc: document, before, host: () => cockpit, ground: () => ground, say: (m) => said.push(m), picture: (f) => `/map/${f}.png`, focusGame: () => line.focus(), openBox: (r) => boxes.push(r), closeBox: () => void (state.box = false), boxBack: () => state.box && !(state.box = false), notes: () => o.notes ?? null, lead: (r, name) => ways.push([r, name]), led: () => state.led, touch: !!o.touch, changed: () => {} });
  made.push(s);
  const $ = <T extends HTMLElement>(q: string): T => cockpit.querySelector<T>(q)!;
  const field = $<HTMLInputElement>('.wc-ms-input');
  const last = <T extends ToGuide['t']>(t: T) => said.filter((m): m is Extract<ToGuide, { t: T }> => m.t === t).at(-1);
  const type = (text: string): void => {
    field.value = text;
    field.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const answer = (hits = HITS, by: typeof BY | null = BY): void => s.take({ t: 'sought', n: last('seek')!.n, hits, total: hits.length, rooms: hits.map((h) => h.room), here: 5, by });
  const key = (k: string, init: KeyboardEventInit = {}, el: Element = field): KeyboardEvent => {
    const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
    el.dispatchEvent(e);
    return e;
  };
  const rows = () => [...cockpit.querySelectorAll<HTMLElement>('.wc-ms-row')];
  const move = (el: Element, x: number): boolean => el.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: x, clientY: 1, pointerType: 'mouse' }));
  return { s, state, ways, cockpit, line, pane, said, boxes, $, field, last, type, answer, key, rows, move, lose: () => ((ground = null), s.laid()) };
}
beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  for (const s of made.splice(0)) s.dispose();
  document.body.replaceChildren();
  vi.useRealTimers();
});

it('the glass comes with the pointer, on a touch screen it is always there', () => {
  const h = setup();
  expect(h.$('.wc-ms-glass').hasAttribute('data-on')).toBe(false);
  h.s.hover(true);
  expect(h.$('.wc-ms-glass').hasAttribute('data-on')).toBe(true);
  h.lose();
  expect(h.$('.wc-ms-glass').hasAttribute('data-on')).toBe(false);
  h.s.dispose();
  expect(document.querySelector('[class^="wc-ms"]')).toBeNull();
  expect(setup({ touch: true }).$('.wc-ms-glass').hasAttribute('data-on')).toBe(true);
});

it('opened it has the keys and shows the quick choices; nothing is asked before a word', () => {
  const h = setup();
  h.$('.wc-ms-glass').click();
  expect(document.activeElement).toBe(h.field);
  expect(h.cockpit.querySelectorAll('.wc-ms-pick')).toHaveLength(11);
  expect(h.last('seek')).toBeUndefined();
  h.key('ArrowRight');
  h.key('ArrowRight');
  h.key('Enter');
  expect(h.last('seek')!.query).toEqual({ text: '', pick: 'shop', scope: 'all' });
  expect(h.$('.wc-ms-token').textContent).toBe('Shop');
  h.key('Backspace');
  expect(h.cockpit.querySelectorAll('.wc-ms-pick')).toHaveLength(11);
});

it('shows the nearest first with how far, why it was found and how many each place has', () => {
  const h = setup();
  h.s.look('sage');
  expect(h.last('seek')!.query).toEqual({ text: 'sage', pick: null, scope: 'all' });
  h.answer();
  expect(h.rows().map((r) => r.querySelector('.wc-ms-far')!.textContent)).toEqual(['You are here', 'Very near', 'Far away', 'No known way']);
  // (Two of the same name in the same area: with how far.)
  expect(h.rows().map((r) => r.querySelector('.wc-ms-sub')!.textContent)).toEqual(['Herb: sage', 'Bree, 12 steps', 'Bree, 80 steps', 'Bree']);
  expect(h.rows()[0]!.querySelector('.wc-ms-sub b')!.textContent).toBe('sage');
  expect([...h.cockpit.querySelectorAll('.wc-ms-place')].map((b) => b.textContent)).toEqual(['All4', 'Names2', 'Notes1', 'Herbs1', 'Text0']);
  expect(h.$('.wc-ms-all').textContent).toBe('Mark all 4');
  // A late answer to what is no longer asked is dropped.
  const { n } = h.last('seek')!;
  h.type('sagebrush');
  h.s.take({ t: 'sought', n, hits: [], total: 0, rooms: [], here: 5, by: BY });
  expect(h.rows()).toHaveLength(4);
  h.answer([], { ...BY, all: 0 });
  expect(h.$('.wc-ms-none').textContent).toBe('No room on the map has that.');
});

it('`note:sage` looks in one place; Notes without a word says where it looks, and shows no empty kind', () => {
  const h = setup();
  h.s.start();
  h.type('note:sage');
  expect(h.last('seek')!.query).toEqual({ text: 'sage', pick: null, scope: 'note' });
  expect(h.field.value).toBe('sage');
  h.type('');
  expect(h.$('.wc-ms-none').textContent).toMatch(/A word here looks in the map’s notes too/);
  expect(h.last('unseek')).toBeDefined();
  h.s.look('herbs');
  expect(h.last('seek')!.query).toEqual({ text: '', pick: null, scope: 'herb' });
});

it('a row under the pointer is lit once the pointer has moved; a click chooses it, and the map stays', () => {
  const h = setup();
  h.s.look('sage');
  h.answer();
  h.move(h.rows()[2]!, 10);
  h.move(h.rows()[2]!, 10);
  expect(h.last('spot')).toBeUndefined();
  h.move(h.rows()[2]!, 12);
  expect(h.last('spot')).toEqual({ t: 'spot', room: 8, still: true });
  h.rows()[1]!.click();
  expect(h.last('spot')).toEqual({ t: 'spot', room: 7, still: true });
  h.move(h.rows()[3]!, 20);
  expect(h.last('spot')!.room).toBe(7);
  expect(h.rows().map((r) => r.hasAttribute('data-chosen'))).toEqual([false, true, false, false]);
  // The sight takes the map there.
  h.rows()[1]!.querySelector<HTMLElement>('[data-act="centre"]')!.click();
  expect(h.last('spot')).toMatchObject({ room: 7, near: true });
  expect(document.activeElement).toBe(h.field);
});

it('the keys: arrows light, Enter goes there, also when it was pressed before the answer; a held Enter does nothing', () => {
  const h = setup();
  h.s.look('sage');
  h.key('Enter', { repeat: true });
  h.key('Enter');
  expect(h.last('spot')).toBeUndefined();
  h.answer();
  expect(h.last('spot')).toMatchObject({ room: 5 });
  expect(h.last('spot')!.still).toBeUndefined();
  h.key('ArrowDown');
  expect(h.last('spot')).toEqual({ t: 'spot', room: 7, still: true });
  expect(h.key('x').defaultPrevented).toBe(false);
});

it('the way: Enter once more on the room that Enter has shown, or its pin; the search closes and the game has the keys', () => {
  const h = setup();
  const foot = () => h.$('.wc-ms-foot').textContent;
  h.s.look('sage');
  h.answer();
  h.key('ArrowDown');
  expect(foot()).toContain('Enter shows it');
  // (A click only lights it: Enter goes there first.)
  h.rows()[1]!.click();
  h.key('Enter');
  expect([h.ways, foot()]).toEqual([[], 'Enter shows the wayShift+Enter marks']);
  h.key('Enter', { repeat: true });
  expect(h.ways).toEqual([]);
  h.key('Enter');
  expect(h.ways).toEqual([[7, 'Hill Road']]);
  expect(h.s.open).toBe(false);
  expect(document.activeElement).toBe(h.line);
  // (The view is the way's now: it is not told to go home.)
  expect(h.last('spot')).toEqual({ t: 'spot', room: null, still: true });
  // Both pressed before the answer was there.
  h.s.look('hill');
  h.key('Enter');
  h.key('Enter');
  h.answer([HITS[2]!, HITS[1]!]);
  expect(h.ways.at(-1)).toEqual([8, 'Hill Road']);
  // The pin; a room without a way, and the one they stand in, have none.
  h.state.led = 8;
  h.s.look('sage');
  h.answer();
  expect(h.rows().map((r) => r.querySelector('[data-act="way"]') !== null)).toEqual([false, true, true, false]);
  expect(h.rows().map((r) => r.hasAttribute('data-led'))).toEqual([false, false, true, false]);
  h.rows()[1]!.querySelector<HTMLElement>('[data-act="way"]')!.click();
  expect(h.ways.at(-1)).toEqual([7, 'Hill Road']);
  expect(document.activeElement).toBe(h.line);
  // Where they stand there is nowhere to go; where no way is known the map says so.
  h.s.look('sage');
  h.answer();
  h.key('Enter');
  expect(foot()).toContain('Enter closes');
  h.key('Enter');
  expect([h.s.open, h.ways.length]).toEqual([false, 3]);
  h.s.look('sage');
  h.answer([HITS[3]!]);
  h.key('Enter');
  h.key('Enter');
  expect(h.ways.at(-1)).toEqual([9, 'Far Away']);
});

it('what is marked stays when the search is closed, till it is taken away', () => {
  const h = setup();
  h.s.look('sage');
  h.answer();
  h.rows()[1]!.querySelector<HTMLElement>('[data-act="mark"]')!.click();
  expect(h.last('marks')!.rooms).toEqual([7]);
  h.key('Enter', { shiftKey: true });
  expect(h.last('marks')!.rooms).toEqual([7, 5]);
  h.key('Enter', { ctrlKey: true });
  expect(h.last('marks')!.rooms).toEqual([7, 5, 8, 9]);
  expect(h.$('.wc-ms-all').textContent).toBe('Unmark all');
  h.key('Escape');
  expect(h.$('.wc-ms').hidden).toBe(true);
  expect(h.$('.wc-ms-kept').textContent).toBe('sage4');
  h.$('.wc-ms-kept-go').click();
  expect(h.last('seek')!.query.text).toBe('sage');
  h.key('Escape');
  h.$('.wc-ms-kept-x').click();
  expect(h.last('marks')!.rooms).toEqual([]);
  expect(h.$('.wc-ms-kept').hidden).toBe(true);
  // Another map: they are gone with it.
  h.s.look('sage');
  h.answer();
  h.key('Enter', { shiftKey: true });
  h.s.take({ t: 'unmarked' });
  expect(h.s.unmark()).toBe(false);
});

it('Esc gives the keys back and the map its place, from the field and from the line; a hidden map closes it', () => {
  const h = setup();
  const heard: string[] = [];
  h.line.addEventListener('keydown', (e) => heard.push(e.key));
  h.s.start();
  expect(h.key('Escape').defaultPrevented).toBe(true);
  expect(document.activeElement).toBe(h.line);
  expect(h.last('spot')).toEqual({ t: 'spot', room: null, home: true });
  h.s.start('sage');
  h.line.focus();
  h.key('n', {}, h.line);
  h.key('Escape', {}, h.line);
  expect(h.s.open).toBe(false);
  h.key('Escape', {}, h.line);
  expect(heard).toEqual(['n', 'Escape']);
  h.s.start('sage');
  h.lose();
  expect(h.s.open).toBe(false);
  expect(document.activeElement).toBe(h.line);
});

it('Esc: the box was opened after the search, so it goes first, whoever has the keys; opening the search closes a box', () => {
  const h = setup();
  h.state.box = true;
  h.s.start();
  expect(h.state.box).toBe(false);
  for (const el of [h.field, h.line]) {
    h.s.start('sage');
    el.focus();
    h.state.box = true;
    h.key('Escape', {}, el);
    expect([h.state.box, h.s.open]).toEqual([false, true]);
    expect(document.activeElement).toBe(el);
    h.key('Escape', {}, el);
    expect(h.s.open).toBe(false);
  }
  expect(h.said.filter((m) => m.t === 'ready')).toHaveLength(2);
});

it('when all is written the map is drawn out to what was found, not while one is looked at', () => {
  const h = setup();
  h.s.look('sage');
  h.answer();
  vi.advanceTimersByTime(WIDE_MS + 1);
  expect(h.last('wide')).toBeDefined();
  const n = h.said.length;
  h.type('sag');
  h.answer();
  h.key('ArrowDown');
  vi.advanceTimersByTime(WIDE_MS + 1);
  expect(h.said.slice(n).filter((m) => m.t === 'wide')).toEqual([]);
});

it('an answer slower than that draws the map out when it comes', () => {
  const h = setup();
  h.s.look('sage');
  vi.advanceTimersByTime(WIDE_MS + 100);
  expect(h.last('wide')).toBeUndefined();
  h.answer();
  expect(h.said.filter((m) => m.t === 'wide')).toHaveLength(1);
  h.answer();
  expect(h.said.filter((m) => m.t === 'wide')).toHaveLength(1);
});

it('the player walks: it is asked again, and the chosen one stays chosen', () => {
  const h = setup();
  h.s.walked();
  expect(h.said).toEqual([]);
  h.s.look('sage');
  h.answer();
  h.rows()[1]!.click();
  h.s.walked();
  h.answer([HITS[1]!, HITS[0]!]);
  expect(h.rows()[0]!.hasAttribute('data-chosen')).toBe(true);
});

it('many results are made as the list rolls', () => {
  const h = setup();
  h.s.look('road');
  h.answer(Array.from({ length: 200 }, (_, i) => hit(i, `Road ${i}`, i)));
  expect(h.rows()).toHaveLength(40);
  for (let i = 0; i < 45; i++) h.key('ArrowDown');
  expect(h.rows().length).toBeGreaterThan(44);
  expect(h.rows()[44]!.hasAttribute('data-sel')).toBe(true);
});

it('over a small map only the field: the results lie in the cockpit, and go with it', () => {
  const h = setup({ small: true });
  h.s.look('sage');
  h.answer();
  expect(h.$('.wc-ms-rest').parentElement).toBe(h.cockpit);
  expect(document.activeElement).toBe(h.field);
  h.rows()[0]!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  expect(h.boxes).toEqual([5]);
  expect(h.cockpit.querySelector('.wc-ms-rest')).toBeNull();
});

it('`#map` is told where it leads; without a map it says so', () => {
  expect(mapCommand('#map')).toBe('');
  expect(mapCommand(' #MAP  black smith ')).toBe('black smith ');
  expect(mapCommand('#mapper x')).toBeNull();
  expect(mapCommand('say #map')).toBeNull();
  const door = new MapSearchDoor();
  expect(door.command('sage')).toMatch(/not shown/);
  const looked: string[] = [];
  const noted: unknown[] = [];
  let marked = true;
  const off = door.attach({ shown: () => true, ready: () => true, look: (t) => looked.push(t), stop: () => marked, note: (w) => noted.push(w) });
  expect([door.command(' sage '), door.command('stop')]).toEqual([null, null]);
  marked = false;
  expect(door.command('STOP')).toBe('No way is shown, and nothing is marked on the map.');
  expect(looked).toEqual(['sage']);
  for (const w of ['note', 'NOTE  Sage; by the <b>well</b> ', 'note Herb sage', 'note danger', 'note remove', 'notes', 'note:sage']) expect(door.command(w)).toBeNull();
  expect(noted).toEqual([null, { text: 'Sage; by the <b>well</b>' }, { text: 'sage', pin: 'herb' }, { pin: 'danger' }, 'remove']);
  expect(looked.slice(1)).toEqual(['notes', 'note:sage']);
  off();
  expect(door.command('')).toMatch(/not shown/);
});

it('all after `#map note` on a line is the note', () => {
  expect(noteWhole(['say hi', '#map note a', 'say b'])).toEqual(['say hi', '#map note a; say b']);
  expect(noteWhole(['say hi', '#map sage', 'x'])).toEqual(['say hi', '#map sage', 'x']);
  expect(noteWords('notes')).toBeNull();
});

it('Notes without a word lists the player’s own, with their pins; what is on no room of this map is told', () => {
  const notes = new MapNotes({ now: () => 1000 });
  const h = setup({ notes });
  h.s.look('notes');
  expect(h.last('seek')).toBeUndefined();
  expect(h.$('.wc-ms-none').textContent).toMatch(/^You have no notes of your own yet/);
  const at = (x: number) => ({ server: 0, hash: x, name: `R${x}`, x, y: 0, z: 0 });
  const mine = '<img src=x onerror="hit()">';
  notes.set(at(1), { text: mine, pin: 'herb' });
  notes.set(at(2), { text: 'gone' });
  notes.placed([[notes.forGuide().find((n) => n.pin === 'herb')!.id, 7]]);
  h.s.noted();
  expect(h.last('seek')!.query).toEqual({ text: '', pick: null, scope: 'note' });
  h.answer([hit(7, 'Hill Road', 12, { why: { k: 'own', text: mine, at: [0, 4] } })]);
  expect(h.rows()).toHaveLength(1);
  expect(h.rows()[0]!.querySelector('.wc-pin')).not.toBeNull();
  // Somebody's words, and not markup.
  expect(h.$('.wc-ms-sub').textContent).toBe(mine);
  expect(h.cockpit.querySelector('img')).toBeNull();
  expect(h.$('.wc-ms-near').textContent).toBe('1 note is on a room that this map does not have');
});

it('on a phone: words and an empty note open the large map first, a whole note and stop do without, and it says when there is no room', () => {
  const door = new MapSearchDoor();
  const did: string[] = [];
  let ready = true;
  door.attach({ shown: () => false, ready: () => ready, look: (t) => did.push(`look ${t}`), stop: () => (did.push('stop'), true), note: (w) => did.push(`note ${JSON.stringify(w)}`) });
  let room = true;
  door.opener = (then) => (room && (did.push('open'), then()), room);
  for (const c of ['', 'sage', 'note', 'note star Good beds', 'note remove', 'stop']) expect(door.command(c), c).toBeNull();
  expect(did).toEqual(['open', 'open', 'look sage', 'open', 'note null', 'note {"text":"Good beds","pin":"star"}', 'note "remove"', 'stop']);
  did.length = 0;
  [ready, room] = [false, false];
  expect(door.command('sage')).toBe('There is no room for the map on this screen now.');
  expect(door.command('note Good beds')).toBe('Not noted: there is no room for the map on this screen now.');
  expect(did).toEqual([]);
});
