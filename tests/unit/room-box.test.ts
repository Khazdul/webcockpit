// @vitest-environment happy-dom
// The box of a room on the map (src/panes/room-box.ts, ADR 0218): what it says, how it closes, and what it never takes.
import { afterEach, expect, it, vi } from 'vitest';
import type { FromBox, RoomInfo, ToBox } from '../../src/map/room-info';
import { FADE_MS, type Ground, RoomBox, type RoomBoxOptions } from '../../src/panes/room-box';

const INFO: RoomInfo = { room: 5, name: 'Bag End', area: 'The Shire', desc: 'A round door.', lay: ['A mat lies here.'], exits: '{north}, *|up|', facts: [{ icon: 'herb', says: 'Herb', text: 'thyme' }, { icon: 'water', says: 'Water', text: '' }], hidden: false, steps: 2, dirs: '2n', deadly: false } as unknown as RoomInfo;
const RECT = { x: 100, y: 100, w: 20, h: 20 };

function setup(o: { ways?: boolean; way?: RoomBoxOptions['way']; ground?: () => Ground | null } = {}) {
  const host = document.createElement('div');
  const line = document.createElement('input');
  const map = document.createElement('div');
  host.append(line, map);
  document.body.append(host);
  const said: ToBox[] = [];
  const copied: string[] = [];
  const free = { x: 0, y: 0, w: 1000, h: 700 };
  const box = new RoomBox({
    doc: document,
    host: () => host,
    ground: o.ground ?? (() => ({ map: { x: 0, y: 0, w: 400, h: 300 }, k: 1, free, mind: () => [] })),
    say: (m) => said.push(m),
    ways: () => o.ways ?? true,
    picture: (f) => `/map/${f}.png`,
    copy: async (t) => (copied.push(t), true),
    mapPress: (e) => e.target === map,
    ...(o.way ? { way: o.way } : {}),
  });
  const el = () => host.querySelector<HTMLElement>('.wc-rbox:not([data-going])');
  const n = () => said.flatMap((m) => (m.t === 'box' ? [m.n] : [])).at(-1)!;
  const open = (info: RoomInfo | null = INFO): void => {
    box.ask({ x: 110, y: 110 });
    box.take({ t: 'box', n: n(), info, rect: RECT, moving: false } as unknown as FromBox);
  };
  const text = (cls: string) => el()!.querySelector(`.wc-rbox-${cls}`)?.textContent;
  return { box, host, line, map, said, copied, el, n, open, text };
}
const key = (el: Element, k: string): KeyboardEvent => {
  const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true });
  el.dispatchEvent(e);
  return e;
};

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

it('says the name, the signs with their words, the text, the exits in words, how far it is and the way', async () => {
  const h = setup();
  h.open();
  expect(h.text('name')).toBe('Bag End');
  expect(h.text('area')).toBe('The Shire');
  expect(h.text('words')).toBe('Herb: thyme');
  expect(h.text('bare')).toBe('Water');
  expect(h.text('text')).toBe('A round door.A mat lies here.');
  expect(h.text('exits')).toBe('Exitsnorth (door) · up (climb)');
  expect(h.text('far')).toBe('2 steps2n');
  h.el()!.querySelector<HTMLElement>('.wc-rbox-copy')!.click();
  await Promise.resolve();
  expect(h.copied).toEqual(['2n']);
  // The player walks: the foot is written again.
  h.box.take({ t: 'boxAt', rect: RECT, way: { steps: 0, dirs: '', deadly: false, hidden: false } } as unknown as FromBox);
  expect(h.text('far')).toBe('You are here');
  expect(h.el()!.querySelector('.wc-rbox-copy')).toBeNull();
  h.box.dispose();
});

it('a saved run says nothing of the way', () => {
  const h = setup({ ways: false });
  h.open();
  expect(h.el()!.querySelector('.wc-rbox-foot')).toBeNull();
  h.box.dispose();
});

it('takes no keys but Esc, which the line does not hear; the line keeps the focus', () => {
  const h = setup();
  h.line.focus();
  const heard: string[] = [];
  h.line.addEventListener('keydown', (e) => heard.push(e.key));
  h.open();
  expect(document.activeElement).toBe(h.line);
  expect(key(h.line, 'n').defaultPrevented).toBe(false);
  expect(key(h.line, 'Escape').defaultPrevented).toBe(true);
  expect(h.el()).toBeNull();
  expect(h.said.at(-1)).toEqual({ t: 'unbox' });
  key(h.line, 'Escape');
  expect(heard).toEqual(['n', 'Escape']);
  // A field with keys of its own closes itself first.
  h.open();
  const own = document.createElement('input');
  own.setAttribute('data-wc-own-keys', '');
  h.host.append(own);
  key(own, 'Escape');
  expect(h.el()).not.toBeNull();
  h.box.dispose();
});

it('a press beside it closes it, one in it or on the map does not; so does a room out of the picture', () => {
  vi.useFakeTimers();
  const h = setup();
  const press = (el: Element): void => void el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  h.open();
  press(h.el()!.querySelector('.wc-rbox-text')!);
  press(h.map);
  expect(h.el()).not.toBeNull();
  press(h.line);
  expect(h.el()).toBeNull();
  vi.advanceTimersByTime(FADE_MS);
  expect(h.host.querySelector('.wc-rbox')).toBeNull();
  h.open();
  h.box.take({ t: 'boxAt', rect: null } as unknown as FromBox);
  expect(h.el()).toBeNull();
  // Where there is no room it closes, and an answer that comes after it was closed opens nothing.
  h.open();
  h.open(null);
  expect(h.el()).toBeNull();
  h.box.ask({ x: 1, y: 1 });
  const n = h.n();
  h.box.close();
  h.box.take({ t: 'box', n, info: INFO, rect: RECT, moving: false } as unknown as FromBox);
  expect(h.el()).toBeNull();
  h.box.dispose();
});

it('the text says that there is more of it, over and under what is seen', () => {
  const h = setup();
  const sizes = { scrollHeight: 300, clientHeight: 100 };
  for (const [k, v] of Object.entries(sizes)) Object.defineProperty(HTMLElement.prototype, k, { configurable: true, get(this: HTMLElement) { return this.className === 'wc-rbox-text' ? v : 0; } });
  try {
    h.open();
    const text = h.el()!.querySelector<HTMLElement>('.wc-rbox-text')!;
    const ends = () => [text.hasAttribute('data-above'), text.hasAttribute('data-below')];
    expect(ends()).toEqual([false, true]);
    text.scrollTop = 50;
    text.dispatchEvent(new Event('scroll'));
    expect(ends()).toEqual([true, true]);
    text.scrollTop = 200;
    text.dispatchEvent(new Event('scroll'));
    expect(ends()).toEqual([true, false]);
  } finally {
    for (const k of Object.keys(sizes)) delete (HTMLElement.prototype as unknown as Record<string, unknown>)[k];
  }
  h.box.dispose();
});

it('the way on the map: shown from the box, which closes; ended from it, and it stays', () => {
  let to: number | null = null;
  const did: string[] = [];
  const h = setup({ way: { to: () => to, lead: (room, name) => (did.push(`${room} ${name}`), (to = room)), stop: () => (did.push('stop'), (to = null), h.box.led()) } });
  const button = () => h.el()?.querySelector<HTMLElement>('.wc-rbox-lead');
  h.open();
  expect(button()!.title).toBe('Show the way on the map');
  button()!.click();
  // (Told of the way before the box says that it is gone: the view need not come back for it.)
  expect([did, h.el()]).toEqual([['5 Bag End'], null]);
  h.open();
  expect(button()!.hasAttribute('data-on')).toBe(true);
  button()!.click();
  expect(did.at(-1)).toBe('stop');
  expect([h.box.open, button()!.hasAttribute('data-on')]).toEqual([true, false]);
  // Where no way is known, and where there are no ways at all, no button.
  h.open({ ...INFO, steps: null, dirs: null });
  expect(button()).toBeNull();
  const saved = setup({ ways: false });
  saved.open();
  expect(saved.el()!.querySelector('.wc-rbox-lead, .wc-rbox-foot')).toBeNull();
});

it('on a phone it is a sheet: from below when the map is upright, at the side when it lies', () => {
  let map = { x: 0, y: 48, w: 412, h: 791 };
  let sheet: 'foot' | 'side' = 'foot';
  const h = setup({ ground: () => ({ map, k: 1, free: map, sheet, mind: () => [] }) });
  h.open();
  const at = () => h.el()!.style.width;
  expect(h.el()!.dataset.sheet).toBe('foot');
  expect(at()).toBe('412px');
  map = { x: 0, y: 48, w: 839, h: 364 };
  sheet = 'side';
  h.box.laid();
  expect(h.el()!.dataset.sheet).toBe('side');
  expect(at()).toBe('420px');
  // The worker is told what is left, so that the room comes clear of it.
  expect(h.said.at(-1)).toMatchObject({ t: 'boxFree' });
});
