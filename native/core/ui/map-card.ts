// The pictures of what lies over the map (core/views/map-finder.ts): the
// search and its results, the way that is shown, and a room's own card. All
// in one paper: the pane's ink on dark glass with a thread of lantern light
// round it, as Comm's round buttons.

import { type Flag, badgeSvg } from '../map3d/badges';
import { type Pick, PICKS, SCOPES, type Scope, type Step } from '../map-find';
import { PIN_COLORS, PIN_COLOR, PINS, type PinKind } from '../own-notes';
import { type CommInk, type Corner, cut } from './comm';
import { cinzel, hack, line, mixSrgb, sign, thin } from './pane';
import { TICK, pinMark, signMark } from './pins';
import { type Rect, type Shadow, Svg, width } from './svg';

/** Hack's letters, em. */
export const ADVANCE = 0.60205;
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
/** To the middle of the map: the same on its button and in the search. */
export function sight(s: Svg, cx: number, cy: number, z: number, color: string): void {
  s.drawing(cx - z / 2, cy - z / 2, z, 24, '<circle cx="12" cy="12" r="6.500"/><path d="M12 1.500v4M12 18.500v4M1.500 12h4M18.500 12h4"/>', color, 2);
  s.raw(`<circle cx="${cx}" cy="${cy}" r="${z * 0.105}" fill="${color}"/>`);
}
/** Back to the character: a sight on its coin. (Where they are the arrow at the map's edge says.) */
export function home(k: CardInk, p: Corner, d: number, show: number, over: boolean): Svg {
  const s = sheet(k, { ...p, w: d, h: d }, 10);
  return s.group(`opacity="${show}"`, () => {
    const [cx, cy] = [p.x + d / 2, p.y + d / 2];
    coin(s, k, p, d, over);
    sight(s, cx, cy, 1.3 * k.em, over ? k.gold : k.c.ink);
  });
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

/** The Landscape's own sign of each. */
const ART: Record<Pick, Flag> = { inn: 'rent', shop: 'shop', food: 'food_shop', weapons: 'weapon_shop', armour: 'armour_shop', guild: 'guild', water: 'water', stable: 'stable', mail: 'mail', ferry: 'ferry', quest: 'quest_mob' };
const pickArt = (s: Svg, id: Pick, x: number, y: number, size: number): void => void s.raw(`<g transform="translate(${x} ${y}) scale(${size / 100})">${badgeSvg(ART[id])}</g>`);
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
  const d = 1.05 * em;
  pickArt(s, id, Math.round(p.x + 0.3 * em), Math.round(p.y + (h - d) / 2), d);
  line(s, p.x + 1.6 * em, p.y, h, cut(f, PICKS[id].label, w - 1.6 * em), f, { color: lit ? k.hot : k.c.ink }, k.dpr);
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
  s.raw(`<g transform="translate(${p.x + 0.45 * em} ${p.y + (h - 1.25 * em) / 2}) scale(${(1.25 * em) / 64})">${signMark('kept')}</g>`);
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
  /** How far, in a word. */
  far: string;
  deadly?: boolean;
  /** There is a way that can be shown; it is the one that is shown. */
  leads: boolean;
  led: boolean;
  marked: boolean;
}
const FOUND_CSS = '#46ecd2';
/** The squares of its signs, em, from its right edge inwards: Mark, Set destination, and Centre (of the row that is lit). */
export const signWidth = (k: CardInk, w: number): number => (w < 22 * k.em ? 1.75 : 2.1);
export const farWidth = (k: CardInk, far: string): number => width(hack(0.85 * k.em), far);
/** Where the row's words end, from its left edge. */
export const wordsEnd = (k: CardInk, w: number): number => w - (3 * signWidth(k, w) + 0.4) * k.em;
/** `chosen`: Enter shows the way to it. `over`: the sign under the pointer. */
export const rowHeight = (k: CardInk): number => 2.65 * k.em;
export function row(k: CardInk, p: Corner, r: Row, w: number, lit: boolean, chosen: boolean, over: 'go' | 'mark' | 'centre' | null): Svg {
  const { em } = k;
  const SIGN_W = signWidth(k, w);
  const h = rowHeight(k);
  const s = sheet(k, { ...p, w, h });
  if (lit || chosen) {
    s.box({ ...p, w, h }, { r: 0.4 * em, fill: [k.sel], shadow: chosen ? [{ spread: 1, color: thin(k.gold, 0.6), inset: true }] : [] });
    if (!chosen) s.box({ x: p.x, y: p.y + 0.5 * em, w: 2, h: h - em }, { r: 1, fill: [k.gold] });
  }
  const [x, right] = [p.x + 0.6 * em, p.x + wordsEnd(k, w)];
  const [a, b] = [p.y + 0.22 * em, p.y + 1.4 * em];
  const [f, small] = [hack(em, lit || chosen), hack(0.85 * em)];
  const d = 1.15 * em;
  const sign = (n: number, id: 'go' | 'mark', on: boolean, svg: (color: string) => string, color: string): void => {
    const left = p.x + w - (n * SIGN_W + 0.15) * em;
    const hot = over === id;
    if (hot) s.box({ x: left + 0.1 * em, y: p.y + 0.4 * em, w: (SIGN_W - 0.2) * em, h: h - 0.8 * em }, { r: 0.35 * em, fill: [thin(color, 0.14)], shadow: [{ spread: 1, color: thin(color, 0.45), inset: true }] });
    const show = on || hot ? 1 : lit || chosen ? 0.95 : 0.34;
    s.raw(`<g transform="translate(${left + (SIGN_W * em - d) / 2} ${p.y + (h - d) / 2}) scale(${d / 64})" opacity="${show}" fill="none" stroke-linecap="round" stroke-linejoin="round">${svg(on || hot || (id === 'go' && chosen) ? color : k.c.ink)}</g>`);
  };
  if (r.leads) sign(2, 'go', r.led, (c) => `<path d="M32 60C24.500 47.500 12 39.500 12 24.500a20 20 0 0 1 40 0C52 39.500 39.500 47.500 32 60z" stroke="${c}" stroke-width="5.500"${r.led ? ` fill="${c}" fill-opacity=".3"` : ''}/><circle cx="32" cy="24.500" r="6.500" fill="${c}"/>`, k.gold);
  if (lit || chosen) {
    const left = p.x + w - (3 * SIGN_W + 0.15) * em;
    const hot = over === 'centre';
    if (hot) s.box({ x: left + 0.1 * em, y: p.y + 0.4 * em, w: (SIGN_W - 0.2) * em, h: h - 0.8 * em }, { r: 0.35 * em, fill: [thin(k.gold, 0.14)], shadow: [{ spread: 1, color: thin(k.gold, 0.45), inset: true }] });
    sight(s, left + (SIGN_W * em) / 2, p.y + h / 2, 1.2 * em, hot ? k.gold : k.c.ink);
  }
  // (On: as its mark on the map.)
  const mint = k.c.light ? '#0b8f7c' : FOUND_CSS;
  sign(1, 'mark', r.marked, (c) => (r.marked ? `<circle cx="32" cy="32" r="25" fill="${c}"/><path d="${TICK}" stroke="${k.c.light ? '#fff' : '#04201c'}" stroke-width="7"/>` : `<circle cx="32" cy="32" r="22" stroke="${c}" stroke-width="5.500"/>`), mint);
  const sw = width(small, r.far);
  line(s, right, a, 1.2 * em, r.far, small, { color: r.deadly ? k.warn : r.leads ? k.c.ink : k.dim, anchor: 'end' }, k.dpr);
  line(s, x, a, 1.2 * em, cut(f, r.name, right - x - sw - 0.8 * em), f, { color: lit || chosen ? k.hot : k.c.ink }, k.dpr);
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
/** "Mark all" in the head, at the left of the cross. */
export const allWidth = (k: CardInk, label: string): number => width(hack(0.82 * k.em), label) + 1.1 * k.em;
export function all(k: CardInk, p: Corner, label: string, on: boolean, over: boolean): Svg {
  const { em } = k;
  const [w, h] = [allWidth(k, label), 1.5 * em];
  const s = sheet(k, { ...p, w, h });
  s.box({ ...p, w, h }, { r: 0.35 * em, fill: [thin(on ? FOUND_CSS : k.c.lamp, (on ? 0.12 : 0.06) + (over ? 0.1 : 0))], shadow: [{ spread: 1, color: thin(on ? FOUND_CSS : k.c.lamp, over ? 0.5 : 0.28), inset: true }] });
  line(s, p.x + w / 2, p.y, h, label, hack(0.82 * em), { color: over ? k.hot : k.c.ink, anchor: 'middle' }, k.dpr);
  return s;
}
/** The search's keys under what was found: as many as there is room for. */
export const FOOT_H = 1.55;
export function foot(k: CardInk, p: Corner, w: number, keys: readonly (readonly [string, string])[]): Svg {
  const { em } = k;
  const s = sheet(k, { ...p, w, h: FOOT_H * em });
  s.box({ x: p.x + 0.5 * em, y: p.y, w: w - em, h: 1 }, { fill: [k.line] });
  const [f, b] = [hack(0.78 * em), hack(0.78 * em, true)];
  let x = p.x + 0.95 * em;
  for (const [key, does] of keys) {
    if (x + width(b, key) + width(f, ` ${does}`) > p.x + w - 0.6 * em) break;
    line(s, x, p.y, FOOT_H * em, key, b, { color: k.c.ink }, k.dpr);
    x += width(b, key) + width(f, ' ');
    line(s, x, p.y, FOOT_H * em, does, f, { color: k.dim }, k.dpr);
    x += width(f, does) + 1.1 * em;
  }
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
  /** Its directions have just been copied. */
  copied: boolean;
  noted: boolean;
  /** For a small pane: without the pins and colours. */
  tight: boolean;
}
export const ROOM_CARD = { w: 21, h: 12.8, field: 3.45, pins: 5.6, colours: 8.05, buttons: 10.35, tight: 4.6 } as const;
/** Its height, em. */
export const roomHeight = (tight: boolean): number => ROOM_CARD.h - (tight ? ROOM_CARD.tight : 0);
/** It has no buttons (one is there, and has no note): it ends before them. */
const bare = (c: RoomCard): boolean => !c.way && !c.noted;
const buttonsAt = (c: RoomCard): number => ROOM_CARD.buttons - (c.tight ? ROOM_CARD.tight : 0);
export const pinBox = (k: CardInk, p: Corner, i: number): Rect => ({ x: p.x + (0.55 + i * 2.49) * k.em, y: p.y + ROOM_CARD.pins * k.em, w: 2.4 * k.em, h: 2.3 * k.em });
export const colourBox = (k: CardInk, p: Corner, i: number): Rect => ({ x: p.x + (0.65 + i * 1.95) * k.em, y: p.y + ROOM_CARD.colours * k.em, w: 1.75 * k.em, h: 1.75 * k.em });
const BUTTONS = { way: ['Show the way', 'Stop showing it'], drop: ['Remove'] } as const;
export function buttonBoxes(k: CardInk, p: Corner, c: RoomCard): { id: 'way' | 'drop'; label: string; r: Rect }[] {
  const { em } = k;
  const f = hack(0.9 * em);
  const out: { id: 'way' | 'drop'; label: string; r: Rect }[] = [];
  let x = p.x + 0.65 * em;
  const y = p.y + buttonsAt(c) * em;
  const add = (id: 'way' | 'drop', label: string): void => {
    const w = width(f, label) + 1.3 * em;
    out.push({ id, label, r: { x: id === 'drop' ? p.x + ROOM_CARD.w * em - 0.65 * em - w : x, y, w, h: 1.8 * em } });
    x += w + 0.4 * em;
  };
  if (c.way) add('way', BUTTONS.way[c.way === 'show' ? 0 : 1]);
  if (c.noted) add('drop', BUTTONS.drop[0]);
  return out;
}
/** The copy sign, at the right end of the directions. */
export const copyBox = (k: CardInk, p: Corner): Rect => ({ x: p.x + (ROOM_CARD.w - 2.1) * k.em, y: p.y + 1.72 * k.em, w: 1.5 * k.em, h: 1.45 * k.em });
export function room(k: CardInk, p: Corner, c: RoomCard, over: string | null): Svg {
  const { em } = k;
  const [w, h] = [ROOM_CARD.w * em, (roomHeight(c.tight) - (bare(c) ? 2.15 : 0)) * em];
  const s = sheet(k, { ...p, w, h }, 14);
  s.box({ ...p, w, h }, { r: 0.55 * em, fill: [k.paper], shadow: lift(k) });
  const [x, right] = [p.x + 0.75 * em, p.x + w - 0.75 * em];
  const [f, small] = [hack(1.05 * em, true), hack(0.87 * em)];
  line(s, x, p.y + 0.5 * em, 1.3 * em, cut(f, c.name, right - x - 1.6 * em), f, { color: k.hot }, k.dpr);
  sign(s, Math.round(right - 0.8 * em), Math.round(p.y + 0.7 * em), 0.8 * em, 'close', over === 'over-close' ? k.hot : k.dim, 2.1);
  // (The sign at the directions' end is there with them.)
  const end = c.dirs ? right - 1.5 * em : right;
  const e = line(s, x, p.y + 1.85 * em, 1.15 * em, cut(small, c.sub, end - x), small, { color: c.deadly ? k.warn : k.dim }, k.dpr);
  if (c.dirs) {
    const b = copyBox(k, p);
    const hot = over === 'over-copy';
    if (hot) s.box(b, { r: 0.3 * em, fill: [thin(k.c.lamp, 0.12)] });
    const [cx, cy, z] = [b.x + b.w / 2, b.y + b.h / 2, 0.95 * em];
    if (c.copied) s.drawing(cx - z / 2, cy - z / 2, z, 24, '<path d="M4 12.500l5.500 5.500L20 6.500"/>', k.c.light ? '#0b8f7c' : FOUND_CSS, 3);
    else copyIcon(s, Math.round(cx - z / 2), Math.round(cy - z / 2), z, hot ? k.hot : k.dim);
  }
  if (c.dirs && end - e > 4 * em) line(s, end, p.y + 1.85 * em, 1.15 * em, cut(small, c.dirs, end - e - 1.2 * em), small, { color: k.c.light ? k.gold : mixSrgb(k.gold, 0.72, k.dim), anchor: 'end' }, k.dpr);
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
