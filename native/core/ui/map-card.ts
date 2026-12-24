// The pictures of what lies over the map (core/views/map-finder.ts): the
// search and its results, the way that is shown, and a room's own card. All
// in one paper: the pane's ink on dark glass with a thread of lantern light
// round it, as Comm's round buttons.

import { type Pick, PICKS, SCOPES, type Scope, type Step } from '../map-find';
import { PIN_COLORS, PIN_COLOR, PINS, type PinKind } from '../own-notes';
import { type CommInk, type Corner, cut } from './comm';
import { cinzel, hack, line, mixSrgb, sign, thin } from './pane';
import { pinMark, signMark } from './pins';
import { type Rect, type Shadow, Svg, width } from './svg';

/** The colours besides Comm's. */
export interface CardInk extends CommInk {
  paper: string;
  rim: number;
  line: string;
  gold: string;
  warn: string;
}
export function cardInk(k: CommInk): CardInk {
  const { light, lamp } = k.c;
  return {
    ...k,
    paper: light ? 'rgba(255,253,248,0.965)' : (() => {
      const c = mixSrgb(lamp, 0.045, '#0c0a08');
      return thin(c, 0.97);
    })(),
    line: thin(light ? k.c.lo : lamp, light ? 0.35 : 0.17),
    gold: light ? '#8a5a0e' : '#f0b84f',
    warn: light ? '#a83216' : '#ff8a65',
  };
}

const sheet = (k: CardInk, r: Rect, m = 0): Svg => new Svg({ x: Math.floor(r.x - m), y: Math.floor(r.y - m), w: Math.ceil(r.w + 2 * m) + 1, h: Math.ceil(r.h + 2 * m) + 1 }, 1, k.dpr);
const lift = (k: CardInk): Shadow[] => [...k.lit, { spread: 1, color: thin(k.c.light ? k.c.lo : k.c.lamp, 0.34), inset: true }, { y: 2, blur: 12, color: 'rgba(0,0,0,0.55)' }];
/** A card's ground, `w` × `h`. */
export function ground(k: CardInk, p: Corner, w: number, h: number): Svg {
  const s = sheet(k, { ...p, w, h }, 14);
  return s.box({ ...p, w, h }, { r: 0.55 * k.em, fill: [k.paper], shadow: lift(k) });
}
/** The round plate of a button on the map. */
function coin(s: Svg, k: CardInk, p: Corner, d: number, over: boolean): void {
  s.box({ ...p, w: d, h: d }, { r: d / 2, fill: [k.paper], shadow: [...k.lit, { spread: 1, color: thin(k.c.light ? k.c.lo : k.c.lamp, over ? 0.7 : 0.34), inset: true }, { y: 1, blur: 5, color: 'rgba(0,0,0,0.6)' }] });
}
/** The fog of war's eye; `all`: nothing is hidden for the moment. */
export function eye(k: CardInk, p: Corner, d: number, all: boolean, over: boolean): Svg {
  const s = sheet(k, { ...p, w: d, h: d }, 8);
  coin(s, k, p, d, over);
  const z = 1.15 * k.em;
  const lid = '<path d="M2.500 12s3.500-6.500 9.500-6.500 9.500 6.500 9.500 6.500-3.500 6.500-9.500 6.500-9.500-6.500-9.500-6.500z"/><circle cx="12" cy="12" r="2.800"/>';
  s.drawing(p.x + (d - z) / 2, p.y + (d - z) / 2, z, 24, lid + (all ? '' : '<path d="M4 20L20 4"/>'), over || all ? k.gold : k.c.ink, 1.8);
  return s;
}
/** The magnifying glass alone; `show`: 0…1. */
export function glass(k: CardInk, p: Corner, d: number, show: number, over: boolean): Svg {
  const s = sheet(k, { ...p, w: d, h: d }, 8);
  return s.group(`opacity="${show}"`, () => {
    coin(s, k, p, d, over);
    sign(s, Math.round(p.x + (d - 1.05 * k.em) / 2), Math.round(p.y + (d - 1.05 * k.em) / 2), 1.05 * k.em, 'search', over ? k.gold : k.c.ink, 2.1);
  });
}

// ------------------------------------------------------------ quick choices

/** A tile's picture, and the square of its 128 px that has the drawing. */
const ART: Record<Pick, [string, number, number, number]> = {
  inn: ['mob-rent', 36, 22, 91], shop: ['mob-shop', 36, 21, 91], food: ['mob-foodshop', 33, 16, 96], weapons: ['mob-weaponshop', 35, 17, 95], armour: ['mob-armourshop', 36, 21, 91], guild: ['mob-guild', 36, 21, 91],
  water: ['load-water', 15, 12, 50], stable: ['load-stable', 5, 5, 59], mail: ['load-mail', 4, 8, 59], ferry: ['load-ferry', 27, 27, 74], quest: ['mob-questmob', 10, 6, 107],
};
export function pickArt(s: Svg, id: Pick, x: number, y: number, size: number): void {
  const [file, a, b, side] = ART[id];
  s.raw(`<g transform="translate(${x} ${y}) scale(${size / side}) translate(${-a} ${-b})"><image href="map/pixmaps/${file}.png" x="0" y="0" width="128" height="128"/></g>`);
}
export function mark(s: Svg, kind: string, color: number, x: number, y: number, size: number, opacity = 1): void {
  s.raw(`<g transform="translate(${x} ${y}) scale(${size / 64})"${opacity < 1 ? ` opacity="${opacity}"` : ''}>${pinMark(kind, color)}</g>`);
}

export const chipHeight = (k: CardInk): number => 1.6 * k.em;
export function chip(k: CardInk, p: Corner, id: Pick, w: number, lit: boolean): Svg {
  const { em } = k;
  const h = chipHeight(k);
  const s = sheet(k, { ...p, w, h });
  if (lit) s.box({ ...p, w, h }, { r: 0.4 * em, fill: [k.sel], shadow: [{ spread: 1, color: thin(k.c.lamp, 0.3), inset: true }] });
  const f = hack(0.92 * em);
  line(s, p.x + 0.6 * em, p.y, h, cut(f, PICKS[id].label, w - 0.6 * em), f, { color: lit ? k.hot : k.c.ink }, k.dpr);
  return s;
}

// ------------------------------------------------------------ where to look

export const placesHeight = (k: CardInk): number => 1.85 * k.em;
export interface Place {
  id: Scope;
  /** From the row's left edge. */
  x: number;
  w: number;
  count: string;
}
const PLACE_PAD = 0.5;
/** The places in `w`, with how many each has where there is room for that. */
export function placeBoxes(k: CardInk, w: number, by: Record<Scope, number> | null): Place[] {
  const { em } = k;
  const f = hack(0.88 * em);
  const small = hack(0.76 * em);
  const ids = Object.keys(SCOPES) as Scope[];
  const lay = (counted: boolean, pad: number): Place[] => {
    let x = 0;
    return ids.map((id) => {
      const count = counted && by ? String(by[id]) : '';
      const at = { id, x, w: 2 * pad * em + width(f, SCOPES[id]) + (count ? 0.35 * em + width(small, count) : 0), count };
      x += at.w + 0.1 * em;
      return at;
    });
  };
  const fits = (q: Place[]): boolean => q.at(-1)!.x + q.at(-1)!.w <= w;
  return [lay(true, PLACE_PAD), lay(true, 0.32)].find(fits) ?? [lay(false, PLACE_PAD), lay(false, 0.32)].find(fits) ?? lay(false, 0.2);
}
export function places(k: CardInk, p: Corner, w: number, boxes: readonly Place[], on: Scope | null, over: string | null, by: Record<Scope, number> | null): Svg {
  const { em } = k;
  const h = placesHeight(k);
  const s = sheet(k, { ...p, w, h });
  const f = hack(0.88 * em);
  const small = hack(0.76 * em);
  for (const b of boxes) {
    const at = { x: p.x + b.x, y: p.y + 0.15 * em, w: b.w, h: h - 0.4 * em };
    const lit = b.id === on;
    const hot = over === `over-in-${b.id}`;
    if (lit) s.box(at, { r: 0.35 * em, fill: [thin(k.c.lamp, 0.17)], shadow: [{ spread: 1, color: thin(k.c.lamp, 0.35), inset: true }] });
    else if (hot) s.box(at, { r: 0.35 * em, fill: [k.sel] });
    const none = !!by && !by[b.id];
    const words = width(f, SCOPES[b.id]);
    const x = at.x + (at.w - words - (b.count ? 0.35 * em + width(small, b.count) : 0)) / 2;
    line(s, x, at.y, at.h, SCOPES[b.id], f, { color: lit || hot ? k.hot : none ? thin(k.dim, 0.6) : k.c.ink }, k.dpr);
    if (b.count) line(s, x + words + 0.35 * em, at.y, at.h, b.count, small, { color: none ? thin(k.dim, 0.6) : lit ? k.gold : k.dim }, k.dpr);
  }
  return s;
}
/** What is marked on the map while the search is closed: the words, how many, and the way to be rid of them. */
export const markedWidth = (k: CardInk, text: string, count: string): number => 1.9 * k.em + width(hack(0.9 * k.em, true), text) + 0.5 * k.em + width(hack(0.85 * k.em), count) + 1.9 * k.em;
export function marked(k: CardInk, p: Corner, w: number, text: string, count: string, over: string | null): Svg {
  const { em } = k;
  const h = 1.9 * em;
  const s = sheet(k, { ...p, w, h }, 8);
  s.box({ ...p, w, h }, { r: h / 2, fill: [k.paper], shadow: [...k.lit, { spread: 1, color: thin(k.c.light ? k.c.lo : k.c.lamp, over === 'over-find' ? 0.7 : 0.34), inset: true }, { y: 1, blur: 5, color: 'rgba(0,0,0,0.6)' }] });
  // (As the marks on the map look.)
  s.raw(`<g transform="translate(${p.x + 0.45 * em} ${p.y + (h - 1.25 * em) / 2}) scale(${(1.25 * em) / 64})">${signMark('found')}</g>`);
  const f = hack(0.9 * em, true);
  const small = hack(0.85 * em);
  const right = p.x + w - 1.9 * em;
  const t = cut(f, text, right - p.x - 1.9 * em - 0.5 * em - width(small, count));
  line(s, p.x + 1.9 * em, p.y, h, t, f, { color: k.hot }, k.dpr);
  line(s, right, p.y, h, count, small, { color: k.dim, anchor: 'end' }, k.dpr);
  sign(s, Math.round(right + 0.5 * em), Math.round(p.y + (h - 0.75 * em) / 2), 0.75 * em, 'close', over === 'over-unmark' ? k.hot : k.dim, 2.1);
  return s;
}
/** The quick choice that is made, in the field. */
export const tokenWidth = (k: CardInk, id: Pick): number => 1.5 * k.em + width(hack(0.88 * k.em, true), PICKS[id].label) + 0.55 * k.em;
export function token(k: CardInk, p: Corner, id: Pick, over: boolean): Svg {
  const { em } = k;
  const [w, h] = [tokenWidth(k, id), 1.45 * em];
  const s = sheet(k, { ...p, w, h });
  s.box({ ...p, w, h }, { r: 0.35 * em, fill: [thin(k.c.lamp, over ? 0.3 : 0.17)], shadow: [{ spread: 1, color: thin(k.c.lamp, 0.35), inset: true }] });
  const d = 1.05 * em;
  pickArt(s, id, Math.round(p.x + 0.22 * em), Math.round(p.y + (h - d) / 2), d);
  line(s, p.x + 1.5 * em, p.y, h, PICKS[id].label, hack(0.88 * em, true), { color: k.hot }, k.dpr);
  return s;
}

// -------------------------------------------------------------- the search

/** The search's head: the glass, what is counted, and the way out. */
export function head(k: CardInk, p: Corner, w: number, h: number, count: string, over: string | null): Svg {
  const { em } = k;
  const s = sheet(k, { ...p, w, h });
  sign(s, Math.round(p.x + 0.55 * em), Math.round(p.y + (h - em) / 2), em, 'search', k.gold, 2.1);
  const x = p.x + w - 1.9 * em;
  sign(s, Math.round(x + 0.55 * em), Math.round(p.y + (h - 0.8 * em) / 2), 0.8 * em, 'close', over === 'over-shut' ? k.hot : k.dim, 2.1);
  if (count) line(s, x + 0.2 * em, p.y, h, count, hack(0.85 * em), { color: k.dim, anchor: 'end' }, k.dpr);
  return s;
}
export interface Row {
  name: string;
  /** Under it: why it was found, or its area. */
  sub: string;
  /** The word that was looked for, in `sub`. */
  at?: [number, number];
  own?: boolean;
  steps: string;
  deadly?: boolean;
  /** It is chosen: so much is under it, for its buttons. */
  more: number;
}
export const rowHeight = (k: CardInk): number => 2.75 * k.em;
export function row(k: CardInk, p: Corner, r: Row, w: number, lit: boolean): Svg {
  const { em } = k;
  const h = rowHeight(k) + r.more;
  const s = sheet(k, { ...p, w, h });
  if (lit) {
    s.box({ ...p, w, h }, { r: 0.4 * em, fill: [k.sel] });
    s.box({ x: p.x, y: p.y + 0.5 * em, w: 2, h: h - em }, { r: 1, fill: [k.gold] });
  }
  const [x, right] = [p.x + 0.6 * em, p.x + w - 0.6 * em];
  const [a, b] = [p.y + 0.22 * em, p.y + 1.4 * em];
  const [f, small] = [hack(em, lit), hack(0.85 * em)];
  const sw = width(small, r.steps);
  line(s, right, a, 1.2 * em, r.steps, small, { color: r.deadly ? k.warn : k.c.ink, anchor: 'end' }, k.dpr);
  line(s, x, a, 1.2 * em, cut(f, r.name, right - x - sw - 0.8 * em), f, { color: lit ? k.hot : k.c.ink }, k.dpr);
  let sx = x;
  if (r.own) {
    mark(s, 'note', PIN_COLOR.note, Math.round(x), Math.round(b + 0.08 * em), Math.round(0.95 * em));
    sx += 1.2 * em;
  }
  const sf = hack(0.85 * em);
  if (r.sub) {
    const t = cut(sf, r.sub, right - sx);
    const [from, to] = (r.at ?? [t.length, t.length]).map((i) => Math.min(i, t.length)) as [number, number];
    for (const [i, j, f, color] of [[0, from, sf, k.dim], [from, to, hack(0.85 * em, true), k.gold], [to, t.length, sf, k.dim]] as const) {
      if (j > i) line(s, sx + width(sf, t.slice(0, i)), b, 1.1 * em, t.slice(i, j), f, { color }, k.dpr);
    }
  }
  return s;
}
/** A button of the list with its key; from the left and top edge of what it stands on. */
export interface Act extends Rect {
  id: 'go' | 'mark' | 'all';
  label: string;
  press: string;
  /** The key is written where there is room for it; else it is in the tooltip. */
  told: boolean;
}
export const actsHeight = (k: CardInk): number => 2.25 * k.em;
export const allHeight = (k: CardInk): number => 2.5 * k.em;
const actBox = (k: CardInk, id: Act['id'], label: string, press: string, told: boolean, x: number, y: number): Act => {
  const f = hack(0.9 * k.em);
  return { id, label, press, told, x, y, w: width(f, label) + (told ? 0.7 * k.em + width(hack(0.8 * k.em), press) : 0) + 1.3 * k.em, h: 1.75 * k.em };
};
/** What can be done with the chosen one; `leads`: there is a way to it. Enter is the first one's. */
export function actBoxes(k: CardInk, w: number, leads: boolean): Act[] {
  const lay = (told: boolean): Act[] => {
    const out: Act[] = leads ? [actBox(k, 'go', 'Set destination', 'Enter', told, 0.6 * k.em, 0.05 * k.em)] : [];
    const x = leads ? out[0]!.x + out[0]!.w + 0.45 * k.em : 0.6 * k.em;
    return [...out, actBox(k, 'mark', 'Mark', leads ? 'Shift+Enter' : 'Enter', told, x, 0.05 * k.em)];
  };
  const all = lay(true);
  return all.at(-1)!.x + all.at(-1)!.w <= w - 0.4 * k.em ? all : lay(false);
}
export function allBox(k: CardInk, w: number, count: string): Act {
  const b = actBox(k, 'all', `Mark all ${count}`, 'Ctrl+Enter', true, 0.6 * k.em, 0.4 * k.em);
  return b.x + b.w <= w ? b : actBox(k, 'all', b.label, b.press, false, b.x, b.y);
}
export function acts(k: CardInk, p: Corner, w: number, all: readonly Act[], over: string | null): Svg {
  const { em } = k;
  const s = sheet(k, { ...p, w, h: actsHeight(k) });
  const [f, small] = [hack(0.9 * em), hack(0.8 * em)];
  all.forEach((a, i) => {
    const r = { x: p.x + a.x, y: p.y + a.y, w: a.w, h: a.h };
    const hot = over === `over-${a.id}`;
    // (Enter's own is the golden one.)
    const first = i === 0 && a.id !== 'all';
    s.box(r, { r: 0.35 * em, fill: [thin(first ? k.gold : k.c.lamp, (first ? 0.17 : 0.06) + (hot ? 0.12 : 0))], shadow: [{ spread: 1, color: thin(first ? k.gold : k.c.lamp, first ? 0.55 : 0.25), inset: true }] });
    line(s, r.x + 0.65 * em, r.y, r.h, a.label, f, { color: hot || first ? k.hot : k.c.ink }, k.dpr);
    if (a.told) line(s, r.x + r.w - 0.65 * em, r.y, r.h, a.press, small, { color: k.dim, anchor: 'end' }, k.dpr);
  });
  return s;
}
export const rule = (k: CardInk, p: Corner, w: number): Svg => sheet(k, { ...p, w, h: 1 }).box({ x: p.x + 0.5 * k.em, y: p.y, w: w - k.em, h: 1 }, { fill: [k.line] });
/** A sentence in lines of `w`. */
export function broken(k: CardInk, text: string, w: number): string[] {
  const f = hack(0.9 * k.em);
  const out: string[] = [];
  for (const word of text.split(' ')) {
    const l = out.length ? `${out.at(-1)} ${word}` : word;
    if (out.length && width(f, l) <= w - 1.2 * k.em) out[out.length - 1] = l;
    else out.push(word);
  }
  return out;
}
export function word(k: CardInk, p: Corner, text: string, w: number, h: number): Svg {
  const s = sheet(k, { ...p, w, h });
  const f = hack(0.9 * k.em);
  line(s, p.x + 0.6 * k.em, p.y, h, cut(f, text, w - 1.2 * k.em), f, { color: k.dim }, k.dpr);
  return s;
}
export function thumb(k: CardInk, p: Corner, h: number): Svg {
  return sheet(k, { ...p, w: 3, h }).box({ ...p, w: 3, h }, { r: 1.5, fill: [thin(k.c.light ? k.c.lo : k.c.lamp, 0.4)] });
}

// ----------------------------------------------------------------- the way

const DIR_WORDS = ['North', 'South', 'East', 'West', 'Up', 'Down', '?'];
/** The next step in words: what is done, what is on the way, and what comes after. */
export function stepWords(steps: readonly Step[]): { main: string; on: string; then: string } {
  const [first] = steps;
  if (!first) return { main: 'You are there', on: '', then: '' };
  const run = (from: number): number => {
    let n = from + 1;
    while (n < steps.length && steps[n]!.dir === steps[from]!.dir && steps[n]!.door === undefined) n++;
    return n - from;
  };
  const n = run(0);
  const on = [
    ...(first.door === undefined ? [] : [`${first.hidden ? 'hidden door' : 'door'}${first.door ? `: ${first.door}` : ''}`]),
    ...(first.climb ? ['a climb'] : []),
    ...(first.swim ? ['water'] : []),
  ].join(', ');
  const next = steps[n];
  const many = next ? run(n) : 0;
  return { main: `${DIR_WORDS[first.dir]}${n > 1 ? ` ${n} times` : ''}`, on, then: next ? `then ${many > 1 ? `${many} ` : ''}${DIR_WORDS[next.dir]!.toLowerCase()}` : 'then you are there' };
}
export interface WayCard {
  steps: readonly Step[];
  name: string;
  count: string;
  deadly: boolean;
  /** Instead of a way: it has ended, or there is none. */
  word?: string;
  fine?: boolean;
}
/** Its height, em. */
export const WAY_HEIGHT = 2.95;
/** Its buttons: from the right. */
export const WAY_BUTTON = 1.7;
export function way(k: CardInk, p: Corner, c: WayCard, w: number, over: string | null): Svg {
  const { em } = k;
  const h = WAY_HEIGHT * em;
  const s = sheet(k, { ...p, w, h }, 14);
  s.box({ ...p, w, h }, { r: 0.55 * em, fill: [k.paper], shadow: lift(k) });
  const right = p.x + w - 0.7 * em;
  const x = p.x + 3.1 * em;
  const d = 2 * em;
  const at = { x: Math.round(p.x + 0.6 * em), y: Math.round(p.y + (h - d) / 2) };
  const button = (n: number, name: string, draw: (x: number, y: number, color: string) => void): void => {
    const c0 = name === over ? k.hot : k.dim;
    draw(p.x + w - 0.3 * em - (n + 1) * WAY_BUTTON * em, p.y + 0.3 * em, c0);
  };
  button(0, 'over-end', (bx, by, color) => sign(s, Math.round(bx + 0.42 * em), Math.round(by + 0.42 * em), 0.85 * em, 'close', color, 2.1));
  const f = hack(1.12 * em, true);
  const small = hack(0.9 * em);
  const [a, b] = [p.y + 0.32 * em, p.y + 1.58 * em];
  if (c.word) {
    s.raw(`<g transform="translate(${at.x} ${at.y}) scale(${d / 64})"${c.fine ? '' : ' opacity=".45"'}>${signMark('goal')}</g>`);
    line(s, x, a, 1.25 * em, c.word, f, { color: c.fine ? k.gold : k.warn }, k.dpr);
    line(s, x, b, 1.1 * em, cut(small, c.name, right - x), small, { color: k.c.ink }, k.dpr);
    return s;
  }
  button(1, 'over-copy', (bx, by, color) => copyIcon(s, Math.round(bx + 0.4 * em), Math.round(by + 0.4 * em), 0.9 * em, color));
  arrow(s, k, at, d, c.steps[0]?.dir ?? 6);
  const t = stepWords(c.steps);
  const tight = p.x + w - 0.6 * em - 2 * WAY_BUTTON * em;
  let e = line(s, x, a, 1.25 * em, t.main, f, { color: k.hot }, k.dpr);
  if (t.on) e = line(s, e, a, 1.25 * em, cut(small, `, ${t.on}`, tight - e), small, { color: k.gold }, k.dpr);
  if (tight - e > 3 * em) line(s, e, a, 1.25 * em, cut(small, `, ${t.then}`, tight - e), small, { color: k.dim }, k.dpr);
  const cw = width(small, c.count);
  const name = cut(small, c.name, right - x - cw - 0.8 * em);
  line(s, x, b, 1.1 * em, name, small, { color: k.c.ink }, k.dpr);
  line(s, right, b, 1.1 * em, c.count, small, { color: c.deadly ? k.warn : k.dim, anchor: 'end' }, k.dpr);
  return s;
}
function copyIcon(s: Svg, x: number, y: number, size: number, color: string): void {
  s.drawing(x, y, size, 24, '<rect x="8.500" y="8.500" width="12" height="12.500" rx="2"/><path d="M5.500 15.500h-.500a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2h8.500a2 2 0 0 1 2 2v.500"/>', color, 2);
}
/** The compass point, as an arrow on a coin. */
function arrow(s: Svg, k: CardInk, p: Corner, d: number, dir: number): void {
  const turn = [0, 180, 90, 270][dir];
  s.box({ ...p, w: d, h: d }, { r: d / 2, fill: [thin(k.gold, 0.14)], shadow: [{ spread: 1, color: thin(k.gold, 0.55), inset: true }] });
  const g = `translate(${p.x + d / 2} ${p.y + d / 2}) scale(${d / 32})`;
  if (turn !== undefined) s.raw(`<g transform="${g} rotate(${turn})" fill="${k.gold}"><path d="M0-10.500L8.200 7.500 0 3.600-8.200 7.500z"/></g>`);
  // Up and down are stairs' arrows, not the compass's.
  else if (dir < 6) s.raw(`<g transform="${g} rotate(${dir === 4 ? 0 : 180})" fill="none" stroke="${k.gold}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M-6.500-1.500L0-8l6.500 6.500M-6.500 6.500L0 0l6.500 6.500"/></g>`);
  else s.raw(`<g transform="${g}" fill="${k.gold}"><circle r="3.500"/></g>`);
}

// ------------------------------------------------------------- a room's card

export interface RoomCard {
  name: string;
  sub: string;
  dirs: string;
  deadly: boolean;
  /** Its note and pin, if it has them. */
  pin: PinKind | null;
  color: number;
  /** `null`: no way there. */
  way: 'show' | 'stop' | null;
  copy: boolean;
  noted: boolean;
  /** For a small pane: without the pins and colours. */
  tight: boolean;
}
export const ROOM_CARD = { w: 21, h: 12.8, field: 3.45, pins: 5.6, colours: 8.05, buttons: 10.35, tight: 4.6 } as const;
/** Its height, em. */
export const roomHeight = (tight: boolean): number => ROOM_CARD.h - (tight ? ROOM_CARD.tight : 0);
/** It has no buttons (one is there, and has no note): it ends before them. */
const bare = (c: RoomCard): boolean => !c.way && !c.copy && !c.noted;
const buttonsAt = (c: RoomCard): number => ROOM_CARD.buttons - (c.tight ? ROOM_CARD.tight : 0);
export const pinBox = (k: CardInk, p: Corner, i: number): Rect => ({ x: p.x + (0.55 + i * 2.49) * k.em, y: p.y + ROOM_CARD.pins * k.em, w: 2.4 * k.em, h: 2.3 * k.em });
export const colourBox = (k: CardInk, p: Corner, i: number): Rect => ({ x: p.x + (0.65 + i * 1.95) * k.em, y: p.y + ROOM_CARD.colours * k.em, w: 1.75 * k.em, h: 1.75 * k.em });
const BUTTONS = { way: ['Show the way', 'Stop showing it'], copy: ['Copy the way'], drop: ['Remove'] } as const;
export function buttonBoxes(k: CardInk, p: Corner, c: RoomCard): { id: 'way' | 'copy' | 'drop'; label: string; r: Rect }[] {
  const { em } = k;
  const f = hack(0.9 * em);
  const out: { id: 'way' | 'copy' | 'drop'; label: string; r: Rect }[] = [];
  let x = p.x + 0.65 * em;
  const y = p.y + buttonsAt(c) * em;
  const add = (id: 'way' | 'copy' | 'drop', label: string): void => {
    const w = width(f, label) + 1.3 * em;
    out.push({ id, label, r: { x: id === 'drop' ? p.x + ROOM_CARD.w * em - 0.65 * em - w : x, y, w, h: 1.8 * em } });
    x += w + 0.4 * em;
  };
  if (c.way) add('way', BUTTONS.way[c.way === 'show' ? 0 : 1]);
  if (c.copy) add('copy', c.noted ? 'Copy' : BUTTONS.copy[0]);
  if (c.noted) add('drop', BUTTONS.drop[0]);
  return out;
}
export function room(k: CardInk, p: Corner, c: RoomCard, over: string | null): Svg {
  const { em } = k;
  const [w, h] = [ROOM_CARD.w * em, (roomHeight(c.tight) - (bare(c) ? 2.15 : 0)) * em];
  const s = sheet(k, { ...p, w, h }, 14);
  s.box({ ...p, w, h }, { r: 0.55 * em, fill: [k.paper], shadow: lift(k) });
  const [x, right] = [p.x + 0.75 * em, p.x + w - 0.75 * em];
  const [f, small] = [hack(1.05 * em, true), hack(0.87 * em)];
  line(s, x, p.y + 0.5 * em, 1.3 * em, cut(f, c.name, right - x - 1.6 * em), f, { color: k.hot }, k.dpr);
  sign(s, Math.round(right - 0.8 * em), Math.round(p.y + 0.7 * em), 0.8 * em, 'close', over === 'over-close' ? k.hot : k.dim, 2.1);
  const e = line(s, x, p.y + 1.85 * em, 1.15 * em, cut(small, c.sub, right - x), small, { color: c.deadly ? k.warn : k.dim }, k.dpr);
  if (c.dirs && right - e > 4 * em) line(s, right, p.y + 1.85 * em, 1.15 * em, cut(small, c.dirs, right - e - 1.2 * em), small, { color: k.c.light ? k.gold : mixSrgb(k.gold, 0.72, k.dim), anchor: 'end' }, k.dpr);
  // The note.
  s.box({ x: p.x + 0.65 * em, y: p.y + ROOM_CARD.field * em, w: w - 1.3 * em, h: 1.8 * em }, { r: 0.35 * em, fill: [k.c.light ? 'rgba(0,0,0,0.04)' : 'rgba(0,0,0,0.42)'], shadow: [{ spread: 1, color: k.line, inset: true }] });
  if (!c.tight) PINS.forEach((kind, i) => {
    const b = pinBox(k, p, i);
    const [on, hot] = [c.pin === kind, over === `over-pin-${kind}`];
    if (on || hot) s.box(b, { r: 0.4 * em, fill: [on ? k.sel : thin(k.c.lamp, 0.07)], shadow: on ? [{ spread: 1, color: thin(k.c.lamp, 0.45), inset: true }] : [] });
    const d = Math.round(1.9 * em);
    mark(s, kind, c.pin && c.pin !== kind ? c.color : c.pin ? c.color : PIN_COLOR[kind], Math.round(b.x + (b.w - d) / 2), Math.round(b.y + (b.h - d) / 2), d, on || hot || !c.pin ? 1 : 0.55);
  });
  if (!c.tight) PIN_COLORS.forEach((color, i) => {
    const b = colourBox(k, p, i);
    const on = c.pin !== null && c.color === color;
    const [cx, cy, r] = [b.x + b.w / 2, b.y + b.h / 2, 0.56 * em];
    const css = `#${color.toString(16).padStart(6, '0')}`;
    if (on || over === `over-ink-${i}`) s.raw(`<circle cx="${cx}" cy="${cy}" r="${r + 0.2 * em}" fill="none" stroke="${on ? css : k.dim}" stroke-width="1.500"/>`);
    s.raw(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${css}"${c.pin === null ? ' opacity=".5"' : ''}/>`);
  });
  if (bare(c)) return s;
  const bf = hack(0.9 * em);
  s.box({ x: p.x + 0.65 * em, y: p.y + (buttonsAt(c) - 0.3) * em, w: w - 1.3 * em, h: 1 }, { fill: [k.line] });
  for (const { id, label, r } of buttonBoxes(k, p, c)) {
    const hot = over === `over-${id}`;
    const first = id === 'way';
    if (id !== 'drop') s.box(r, { r: 0.35 * em, fill: [thin(first ? k.gold : k.c.lamp, (first ? 0.17 : 0.06) + (hot ? 0.12 : 0))], shadow: [{ spread: 1, color: thin(first ? k.gold : k.c.lamp, first ? 0.55 : 0.25), inset: true }] });
    line(s, r.x + r.w / 2, r.y, r.h, label, bf, { color: id === 'drop' ? (hot ? k.warn : k.dim) : hot || first ? k.hot : k.c.ink, anchor: 'middle' }, k.dpr);
  }
  return s;
}
export const nearest = (k: CardInk, p: Corner, w: number): Svg => {
  const h = 1.5 * k.em;
  const s = sheet(k, { ...p, w, h });
  line(s, p.x + 0.6 * k.em, p.y, h, 'THE NEAREST', cinzel(0.68 * k.em, 0.1), { color: k.dim }, k.dpr);
  return s;
};
