// @vitest-environment happy-dom
// The card of the way to a room (src/panes/map-way.ts, ADR 0219): what it says, where it lies, how it ends, and that it takes no keys.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { WayNow } from '../../src/map/find';
import type { ToGuide } from '../../src/map/guide';
import type { Rect } from '../../src/map/view';
import { MapWay, TOLD_MS, wayPlace } from '../../src/panes/map-way';
import { COPIED_MS } from '../../src/panes/room-box';

const WAY: WayNow = { to: 7, name: 'Hill Road', steps: 12, dir: 1, next: { main: 'South 2 times', on: 'door: gate', then: 'then west' }, dirs: '2s w 9n', deadly: false, unsure: false };
const made: MapWay[] = [];
function setup() {
  const pane = document.createElement('div');
  const before = document.createElement('div');
  const line = document.createElement('input');
  pane.append(before);
  document.body.append(line, pane);
  line.focus();
  const said: ToGuide[] = [];
  const copied: string[] = [];
  const state: { me: { x: number; y: number }; area: Rect | null; box: Rect | null; searching: boolean; ok: boolean; changed: number } = { me: { x: 350, y: 250 }, area: { x: 0, y: 0, w: 700, h: 500 }, box: null, searching: false, ok: true, changed: 0 };
  const w = new MapWay({
    doc: document, before, area: () => state.area, me: () => state.me, glass: () => ({ x: 6, y: 6, w: 28, h: 28 }), box: () => state.box, searching: () => state.searching,
    say: (m) => said.push(m), copy: async (t) => (copied.push(t), state.ok), wheel: () => {}, touch: false, changed: () => state.changed++,
  });
  made.push(w);
  const card = pane.querySelector<HTMLElement>('.wc-mw')!;
  const $ = (q: string): HTMLElement => card.querySelector<HTMLElement>(`.wc-mw-${q}`)!;
  return { w, card, $, line, said, copied, state, says: () => ['main', 'on', 'then', 'name', 'count'].map((c) => $(c).textContent) };
}
beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  for (const w of made.splice(0)) w.dispose();
  document.body.replaceChildren();
  vi.useRealTimers();
});

it('says the next step, what comes after, how many are left; a step writes only what is another', () => {
  const h = setup();
  expect(h.card.hidden).toBe(true);
  h.w.lead(7, 'Hill Road');
  expect(h.said).toMatchObject([{ t: 'way', to: 7, look: true }]);
  // (The whole of it is shown over the card.)
  const { free } = h.said[0] as Extract<ToGuide, { t: 'way' }>;
  expect(free!.h).toBeLessThan(470);
  h.w.take({ t: 'wayNow', way: WAY });
  expect(h.card.hidden).toBe(false);
  expect(h.says()).toEqual(['South 2 times', ', door: gate', ', then west', 'Hill Road', '12 steps']);
  expect(h.w.where!.y + h.w.where!.h).toBeLessThan(500);
  const button = h.$('copy');
  h.w.take({ t: 'wayNow', way: { ...WAY, steps: 1, deadly: true, next: { main: 'West', on: '', then: 'then you are there' } } });
  expect(h.says()).toEqual(['West', '', ', then you are there', 'Hill Road', '1 step']);
  expect(h.$('count').hasAttribute('data-deadly')).toBe(true);
  expect(h.$('copy')).toBe(button);
  expect([h.w.to, h.state.changed]).toEqual([7, 1]);
});

it('ends by its cross; "You are there" and "No way that is known" stand for a while, or till they are closed', () => {
  const h = setup();
  h.w.take({ t: 'wayNow', way: WAY });
  h.$('end').click();
  expect(h.said).toEqual([{ t: 'way', to: null }]);
  h.w.take({ t: 'wayNow', way: null });
  expect([h.card.hidden, h.w.to, h.w.stop()]).toEqual([true, null, false]);
  h.w.take({ t: 'wayNow', way: WAY });
  h.w.take({ t: 'wayNow', way: { ...WAY, steps: 0 }, done: true });
  expect(h.says()).toEqual(['You are there', '', '', 'Hill Road', '']);
  expect([h.w.to, h.$('copy').hidden]).toEqual([null, true]);
  vi.advanceTimersByTime(TOLD_MS + 1);
  expect(h.card.hidden).toBe(true);
  h.w.lead(9, 'Far Away');
  h.w.take({ t: 'wayNow', way: null, none: true });
  expect(h.says().slice(0, 4)).toEqual(['No way that is known', '', '', 'Far Away']);
  const n = h.said.length;
  h.$('end').click();
  expect([h.card.hidden, h.said.length]).toEqual([true, n]);
  // A new way takes the words' place, and their end does not take it.
  h.w.take({ t: 'wayNow', way: null, none: true });
  h.w.take({ t: 'wayNow', way: WAY });
  vi.advanceTimersByTime(TOLD_MS + 1);
  expect(h.card.hidden).toBe(false);
});

it('copy puts the way on the clipboard and says nothing to anybody; the keys stay the game\'s, Esc too', async () => {
  const h = setup();
  h.w.take({ t: 'wayNow', way: WAY });
  const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
  h.$('copy').dispatchEvent(down);
  h.$('copy').click();
  await vi.advanceTimersByTimeAsync(1);
  expect([down.defaultPrevented, h.copied, h.said]).toEqual([true, ['2s w 9n'], []]);
  expect(document.activeElement).toBe(h.line);
  expect(h.$('copy').hasAttribute('data-done')).toBe(true);
  vi.advanceTimersByTime(COPIED_MS + 1);
  expect(h.$('copy').hasAttribute('data-done')).toBe(false);
  h.state.ok = false;
  h.$('copy').click();
  await vi.advanceTimersByTimeAsync(1);
  expect(h.$('copy').hasAttribute('data-done')).toBe(false);
  const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
  h.line.dispatchEvent(esc);
  expect([esc.defaultPrevented, h.card.hidden, h.w.to]).toEqual([false, false, 7]);
});

it('away under a room\'s box, while the search is open and with the map; it comes back', () => {
  const h = setup();
  h.w.take({ t: 'wayNow', way: WAY });
  for (const [on, off] of [[() => (h.state.box = { x: 0, y: 300, w: 300, h: 300 }), () => (h.state.box = null)], [() => (h.state.searching = true), () => (h.state.searching = false)]] as const) {
    on();
    h.w.settle();
    expect([h.card.hidden, h.w.where]).toEqual([true, null]);
    off();
    h.w.settle();
    expect(h.card.hidden).toBe(false);
  }
  h.state.box = { x: 500, y: 0, w: 200, h: 500 };
  h.w.settle();
  expect(h.card.hidden).toBe(false);
  h.state.area = null;
  h.w.laid();
  expect(h.card.hidden).toBe(true);
});

it('where it lies: the foot; one line where it is low; beside the glass; else nowhere; clear of the player\'s own figure in the middle', () => {
  const glass = { x: 6, y: 6, w: 28, h: 28 };
  const at = (w: number, h: number, touch = false): ReturnType<typeof wayPlace> => wayPlace({ x: 0, y: 0, w, h }, 13, touch, glass, { x: w / 2, y: h / 2 });
  expect(at(700, 500)).toEqual({ x: 6, y: 455, w: 351, h: 39, low: false, over: false });
  expect(at(180, 160)).toEqual({ x: 6, y: 115, w: 168, h: 39, low: false, over: false });
  // One line where two would hide the figure; where one would too, only a word that goes.
  expect(at(180, 115)).toMatchObject({ x: 6, w: 168, low: true, over: false });
  expect(at(180, 76)).toMatchObject({ x: 6, w: 168, low: true, over: true });
  expect(at(500, 50)).toMatchObject({ x: 40, y: 5, low: false, over: true });
  // A wide low map: it ends before the figure.
  expect(at(900, 76)).toMatchObject({ x: 6, low: true, over: false });
  expect(at(120, 50)).toBeNull();
  expect(at(700, 500, true)!.h).toBe(46);
});

it('in a map so low that it would hide the player\'s own figure there is only the line; "You are there" is said all the same, and goes', () => {
  const h = setup();
  Object.assign(h.state, { area: { x: 0, y: 0, w: 300, h: 76 }, me: { x: 150, y: 38 } });
  h.w.laid();
  h.w.take({ t: 'wayNow', way: WAY });
  expect([h.card.hidden, h.w.where, h.w.to]).toEqual([true, null, 7]);
  h.w.take({ t: 'wayNow', way: { ...WAY, steps: 0 }, done: true });
  expect(h.card.hidden).toBe(false);
  vi.advanceTimersByTime(TOLD_MS);
  expect(h.card.hidden).toBe(true);
  // The map made higher: the words are there.
  h.w.take({ t: 'wayNow', way: WAY });
  h.state.area = { x: 0, y: 0, w: 300, h: 300 };
  h.state.me = { x: 150, y: 150 };
  h.w.laid();
  expect(h.card.hidden).toBe(false);
});
