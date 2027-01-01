// The box of a room on the map, in the manner of each map: dark glass on the
// Landscape, a torn slip of paper on the Parchment, a plate of slate on the
// Board, and as the game's own text on the flat one. `layBox` says where all
// stands; the rest draws it, in parts, so that a pointer over a button or a
// turn of the wheel paints little.

import { ELSEWHERE, type Fact, type RoomInfo, exitWords, farWords } from '../../../src/map/room-info';
import type { MapStyle } from '../lab';
import { badgeSvg } from '../map3d/badges';
import type { MapNote } from '../../../src/map/map-notes';
import { PINS, PIN_COLOR, PIN_COLORS, type PinKind } from '../../../src/map/own-notes';
import { themeColors } from '../../../src/theme/apply';
import { isLight, lineHighlight, mix } from '../../../src/theme/color';
import { pinMark } from '../../../src/map/pins';
import { type BoxStyle, type Font, type Rect, Svg, baseline, fit, width, wrap } from './svg';

export type Part = 'text' | 'foot';
interface Manner {
  /** Top, right, bottom, left. */
  pad: readonly [number, number, number, number];
  title: Font;
  titleH: number;
  text: Font;
  lay: Font;
  h: number;
  /** The words of the player's own note, of the sign, and how far it is. */
  own: Font;
  sign: Font;
  far: Font;
  /** Over the signs, the text, what is there, the exits, the own note, the foot. */
  gaps: readonly [number, number, number, number, number, number];
  /** The own note's strip. */
  strip: readonly [number, number];
  icon: number;
  apart: number;
  c: { title: string; x: string; text: string; lay: string; label: string; own: string; sign: string; rule: string; far: string; icon: string; way: string; hot: string; warn: string; field: string; dim: string };
}

const hack = (size: number, more: Partial<Font> = {}): Font => ({ family: 'Hack', size, ...more });
const cinzel = (size: number): Font => ({ family: 'Cinzel', size, bold: true });
const garamond = (size: number, italic = false): Font => ({ family: 'Cormorant Garamond', size, bold: true, italic });

/** The game's text: a room's name in its green, its notes in the exits line's gold. */
function flatInk(bg: string): Manner['c'] & { paper: string; edge: string } {
  if (!isLight(bg)) {
    return { title: '#3fbf3f', x: '#a8adb1', text: '#c0c0c0', lay: '#9a9a9a', label: '#d9a441', own: '#d9a441', sign: '#e6d9a8', rule: '#3a4045', far: '#8b9298', icon: '#c0c0c0', way: '#ffcc33', hot: 'rgba(255,255,255,0.12)', warn: '#ff8a65', field: 'rgba(255,255,255,0.07)', dim: '#8b9298', paper: 'rgba(18,20,22,0.97)', edge: '#6d757b' };
  }
  const { ui } = themeColors(bg);
  const paper = lineHighlight(bg);
  const [body, item, gold] = [ui.body!, ui.item!, ui.note ?? ui.accent!];
  return { title: ui.ok!, x: body, text: item, lay: body, label: gold, own: gold, sign: item, rule: mix(body, paper, 0.7), far: body, icon: item, way: ui.accent!, hot: mix(paper, body, 0.16), warn: ui.err!, field: mix(paper, body, 0.1), dim: ui.hint!, paper, edge: mix(body, paper, 0.45) };
}

/** `bg`: the colour behind the game's text, for the flat map. */
export function mannerOf(style: MapStyle, k: number, bg = '#121416'): Manner {
  const s = (v: number): number => v * k;
  if (style === 'parchment') {
    return {
      pad: [s(20), s(22), s(14), s(22)], title: cinzel(s(16.5)), titleH: s(21), text: garamond(s(16.5)), lay: garamond(s(16.5), true), h: s(20), own: garamond(s(16.5), true), sign: garamond(s(17)), far: garamond(s(16), true),
      gaps: [s(6), s(6), s(8), s(8), s(9), s(9)], strip: [0, 0], icon: s(24), apart: s(12),
      c: { title: '#64150f', x: '#64150f', text: '#2b1610', lay: '#55341f', label: '#7a5131', own: '#7a1710', sign: '#5c130c', rule: 'rgba(60,28,12,0.55)', far: '#6a452a', icon: '#2b1610', way: '#7a1710', hot: 'rgba(100,40,14,0.16)', warn: '#9c1408', field: 'rgba(255,240,208,0.45)', dim: '#7a5131' },
    };
  }
  if (style === 'flat') {
    const c = flatInk(bg);
    return {
      pad: [s(9), s(12), s(8), s(12)], title: hack(s(13), { bold: true }), titleH: s(20), text: hack(s(12.5)), lay: hack(s(12.5), { italic: true }), h: s(18), own: hack(s(12.5), { italic: true }), sign: hack(s(12.5), { bold: true }), far: hack(s(12)),
      gaps: [s(4), s(4), s(4), s(5), s(6), s(7)], strip: [0, 0], icon: s(26), apart: s(7),
      c,
    };
  }
  const board = style === 'board';
  return {
    pad: board ? [s(17), s(19), s(12), s(19)] : [s(13), s(15), s(11), s(15)], title: cinzel(s(board ? 16.5 : 17)), titleH: s(22), text: hack(s(12.5)), lay: hack(s(12.5)), h: s(18.5), own: hack(s(12.5)), sign: hack(s(12.5), { bold: true }), far: hack(s(12)),
    gaps: [s(7), s(8), s(9), s(10), s(10), s(9)], strip: board ? [0, 0] : [s(9), s(7)], icon: s(28), apart: s(8),
    c: board
      ? { title: '#f3d995', x: '#c9c4b8', text: '#dcd9d2', lay: '#a6a49e', label: '#8f8d87', own: '#f0cf8c', sign: '#f6e2b0', rule: '#4b4f55', far: '#a6a49e', icon: '#22262b', way: '#22262b', hot: 'rgba(255,255,255,0.5)', warn: '#ff8a65', field: 'rgba(0,0,0,0.35)', dim: '#a6a49e' }
      : { title: '#f2dcaa', x: '#cfc5b0', text: '#d9d2c4', lay: '#a79e8e', label: '#8f8677', own: '#f0cf8c', sign: '#f7e3b4', rule: 'rgba(236,205,140,0.17)', far: '#a79e8e', icon: '#d9cfba', way: '#ffe0a0', hot: 'rgba(255,235,190,0.14)', warn: '#ff8a65', field: 'rgba(0,0,0,0.42)', dim: '#a79e8e' },
  };
}

type Told = Pick<MapNote, 'text' | 'pin' | 'color'>;
/** Of the others so many are shown. */
const OTHERS = 3;
/** One of a newer version's is drawn as the plain one. */
const pinOf = (n: Told | null): PinKind => PINS.find((p) => p === n?.pin) ?? 'note';

/** What the box is to show beside the room. */
export interface BoxNow {
  own: Told | null;
  /** The other notes of the player's on the room, the newest first. */
  others: readonly Told[];
  /** The note is being written. */
  writes: boolean;
  /** Words of a note that Esc has put away. */
  put: string | null;
  /** One was removed, and can be there again. */
  gone: boolean;
  /** The pins are out, to choose from. */
  pins: boolean;
  /** The way there is shown already; none: there is none, or one is there. */
  way: 'show' | 'stop' | null;
  copied: boolean;
  /** Played runs have neither notes nor ways. */
  more: boolean;
}
export type SpotId = 'close' | 'way' | 'note' | 'pin' | 'copy' | 'drop' | 'undo' | 'put-on' | 'put-save' | 'put-drop' | `pin-${number}` | `ink-${number}` | `other-${number}`;
interface Words { x: number; y: number; h: number; text: string; f: Font; color: string }
interface Pic { x: number; y: number; d: number; icon: Fact['icon'] | 'own'; of?: Told | null }
export interface Laid {
  w: number;
  h: number;
  style: MapStyle;
  k: number;
  m: Manner;
  /** Fixed, over the text that rolls and under it. */
  head: Words[];
  foot: Words[];
  text: Words[];
  pics: Pic[];
  spots: { id: SpotId; r: Rect }[];
  /** Where the text rolls, and how long it all is. */
  view: Rect;
  all: number;
  /** Where the note is written, and its strip. */
  field: Rect | null;
  strip: Rect | null;
  rule: number;
}

/** The buttons that are words. */
const WORDS: Partial<Record<SpotId, string>> = { drop: 'Remove', undo: 'Undo', 'put-save': 'Save', 'put-drop': 'Drop' };
const BLANK = { name: 'A room without a name' };

/** All of it in a box `w` px wide, at most `most` high: what the room is and lies in it rolls when it is more, the rest is always seen. */
export function layBox(style: MapStyle, info: RoomInfo, now: BoxNow, w: number, most: number, k: number, bg?: string): Laid {
  const m = mannerOf(style, k, bg);
  const { c, gaps } = m;
  const [top, right, bottom, left] = m.pad;
  const inner = w - left - right;
  const head: Words[] = [];
  const foot: Words[] = [];
  const text: Words[] = [];
  const pics: Pic[] = [];
  const spots: Laid['spots'] = [];
  let y = top;
  const put = (to: Words[], x: number, words: string, f: Font, color: string, h = m.h): void => void to.push({ x, y, h, text: words, f, color });
  /** Words in lines from `x`; the first may have a label before it. */
  const flow = (to: Words[], x: number, words: string, f: Font, color: string, wide: number): void => {
    for (const l of wrap(f, words, wide)) {
      put(to, x, l, f, color);
      y += m.h;
    }
  };

  const cross = 26 * k;
  for (const l of wrap(m.title, info.name || BLANK.name, inner - cross)) {
    put(head, left, l, m.title, c.title, m.titleH);
    y += m.titleH;
  }
  spots.push({ id: 'close', r: { x: w - right - 19 * k, y: top - 4 * k, w: 25 * k, h: 28 * k } });

  // What its signs stand for, with the map's words: at the top, so that one sees it at once.
  const d = (style === 'flat' ? 20 : 24) * k;
  const [wordy, bare] = [info.facts.filter((f, i) => f.text || i === 0), info.facts.filter((f, i) => !f.text && i > 0)];
  if (info.facts.length) y += gaps[0];
  for (const f of wordy) {
    const x = left + d + 8 * k;
    const at = y;
    const shift = Math.max(0, (d - m.h) / 2);
    y += shift;
    const label = f.text ? `${f.says}: ` : f.says;
    const wl = width(m.sign, label);
    if (f.icon === 'map') {
      // (Written by hand, one thing a line.)
      put(head, x, label, m.sign, c.sign);
      f.text.split('\n').forEach((l, i) => {
        if (i === 0) {
          const [first, ...rest] = hung(m.own, l, inner - (x - left), wl);
          if (first) put(head, x + wl, first, m.own, c.text);
          y += m.h;
          if (rest.length) flow(head, x, rest.join(' '), m.own, c.text, inner - (x - left));
        } else flow(head, x, l, m.own, c.text, inner - (x - left));
      });
    } else {
      const lines = wrap(m.sign, label, inner - (x - left));
      if (lines.length > 1) flow(head, x, label, m.sign, c.sign, inner - (x - left));
      else {
        put(head, x, label, m.sign, c.sign);
        if (f.text) {
          const [first, ...rest] = hung(m.text, f.text, inner - (x - left), wl);
          if (first) put(head, x + wl, first, m.text, c.text);
          y += m.h;
          if (rest.length) flow(head, x, rest.join(' '), m.text, c.text, inner - (x - left));
        } else y += m.h;
      }
    }
    pics.push({ x: left, y: at, d, icon: f.icon });
    y = Math.max(y + shift, at + d) + 3 * k;
  }
  if (bare.length) {
    const small = d * 0.8;
    let x = left + (d - small) / 2;
    for (const f of bare) {
      const need = small + 5 * k + width(m.text, f.says);
      if (x > left + d && x + need > w - right) {
        x = left + (d - small) / 2;
        y += small + 4 * k;
      }
      pics.push({ x, y, d: small, icon: f.icon });
      put(head, x + small + 5 * k, f.says, m.text, c.lay, small);
      x += need + 13 * k;
    }
    y += small + 3 * k;
  }

  y += gaps[1];
  const from = y;
  if (info.hidden) flow(text, left, 'You have not been here yet.', m.lay, c.lay, inner);
  else {
    if (info.desc) flow(text, left, info.desc, m.text, c.text, inner);
    if (info.lay.length) {
      if (info.desc) y += gaps[2];
      for (const l of info.lay) flow(text, left, l, m.lay, c.lay, inner);
    }
  }
  const all = y - from;

  // From here on it hangs from the foot of the text.
  if (info.exits) {
    y += gaps[3];
    const label = 'Exits';
    put(foot, left, label, style === 'parchment' ? m.lay : m.text, c.label);
    let x = left + width(m.text, label) + 10 * k;
    exitWords(info.exits).forEach((e, i) => {
      const more = e.more ? ` (${e.more})` : '';
      const wide = width(m.text, e.name) + width(m.text, more);
      if (i > 0) {
        if (x + 16 * k + wide > w - right) {
          x = left;
          y += m.h;
        } else {
          put(foot, x + 6 * k, '·', m.text, c.dim);
          x += 12 * k + width(m.text, '·');
        }
      }
      put(foot, x, e.name, m.text, style === 'flat' ? c.label : c.text);
      if (more) put(foot, x + width(m.text, e.name), more, m.text, c.dim);
      x += wide;
    });
    y += m.h;
  }
  let field: Rect | null = null;
  let strip: Rect | null = null;
  if (now.more && (now.writes || now.own)) {
    y += gaps[4];
    const [px, py] = m.strip;
    const at = y;
    y += py;
    const x = left + px + 23 * k;
    pics.push({ x: left + px, y: y - 1 * k, d: 20 * k, icon: 'own', of: now.own });
    if (now.writes) {
      field = { x, y, w: w - right - px - x, h: Math.max(m.h, 20 * k) };
      y += field.h;
    } else flow(foot, x, now.own!.text || 'Marked by you', m.own, now.own!.text ? c.own : c.dim, w - right - px - x);
    y += py;
    if (px) strip = { x: left, y: at, w: inner, h: y - at };
    now.others.slice(0, OTHERS).forEach((n, i) => {
      y += 3 * k;
      const from = y;
      pics.push({ x: left + px, y: y - 1 * k, d: 20 * k, icon: 'own', of: n });
      flow(foot, x, n.text || 'Marked by you', m.own, n.text ? c.own : c.dim, w - right - px - x);
      y = Math.max(y, from + 20 * k);
      spots.push({ id: `other-${i}`, r: { x: left, y: from - 1 * k, w: inner, h: y - from + 1 * k } });
    });
    if (now.others.length > OTHERS) flow(foot, x, `and ${now.others.length - OTHERS} more`, m.own, c.dim, w - right - px - x);
  }
  // (A word that is pressed: as high as a finger of the mouse wants it.)
  const says = (id: SpotId, x: number): number => {
    const wide = width(m.text, WORDS[id]!) + 12 * k;
    spots.push({ id, r: { x, y, w: wide, h: 24 * k } });
    return x + wide;
  };
  if (now.more && now.put !== null) {
    y += gaps[4];
    const from = y;
    flow(foot, left, `Not saved: ${now.put}`, m.own, c.dim, inner);
    spots.push({ id: 'put-on', r: { x: left, y: from, w: inner, h: y - from } });
    says('put-drop', says('put-save', left - 6 * k));
    y += 24 * k;
  }
  if (now.more && now.gone) {
    y += now.put === null ? gaps[4] : 0;
    put(foot, left, 'Removed.', m.own, c.dim, 24 * k);
    says('undo', left + width(m.own, 'Removed.') + 2 * k);
    y += 24 * k;
  }
  if (now.more && now.pins) {
    y += gaps[4];
    const one = Math.min(34 * k, inner / PINS.length);
    PINS.forEach((_, i) => spots.push({ id: `pin-${i}`, r: { x: left + i * one, y, w: one, h: 32 * k } }));
    y += 36 * k;
    const ink = Math.min(26 * k, inner / 8);
    PIN_COLORS.forEach((_, i) => spots.push({ id: `ink-${i}`, r: { x: left + 3 * k + i * ink, y, w: ink, h: 24 * k } }));
    if (now.own) {
      const wide = width(m.text, 'Remove') + 12 * k;
      spots.push({ id: 'drop', r: { x: w - right - wide, y, w: wide, h: 24 * k } });
    }
    y += 24 * k;
  }
  let rule = -1;
  if (now.more) {
    y += gaps[5];
    rule = y;
    y += gaps[5];
    let x = left;
    const add = (id: SpotId): void => {
      spots.push({ id, r: { x, y, w: m.icon, h: m.icon } });
      x += m.icon + m.apart;
    };
    if (now.way) add('way');
    add('note');
    add('pin');
    const far = farWords(info);
    let end = w - right;
    if (info.dirs) {
      spots.push({ id: 'copy', r: { x: end - 20 * k, y: y + (m.icon - 24 * k) / 2, w: 24 * k, h: 24 * k } });
      end -= 27 * k;
    }
    const color = info.deadly ? c.warn : c.far;
    const tight = end - x;
    const words = info.deadly ? `${far}, a death trap on the way` : info.dirs ? `${far}, ${info.unsure ? `${ELSEWHERE}, ` : ''}${info.dirs}` : far;
    const said = fit(m.far, words, tight);
    if (said) put(foot, end - width(m.far, said), said, m.far, color, m.icon);
    y += m.icon;
  }
  y += bottom;

  // More than there is room for: the text rolls.
  const seen = Math.max(2 * m.h, all - Math.max(0, y - most));
  const view = { x: left, y: from, w: inner, h: seen >= all ? all : Math.max(...text.map((l) => l.y + l.h - from).filter((b) => b <= seen + 0.01)) };
  const up = all - view.h;
  if (up > 0) {
    const down = <T extends { y: number }>(l: T[]): void => l.forEach((q) => void (q.y -= q.y >= from + all ? up : 0));
    down(foot);
    down(pics);
    for (const s of spots) if (s.id !== 'close') s.r.y -= up;
    if (field) field.y -= up;
    if (strip) strip.y -= up;
    rule -= up;
  }
  return { w, h: y - up, style, k, m, head, foot, text, pics, spots, view, all, field, strip, rule };
}
/** `text` in lines of `w`, the first of them `less` shorter; '' first: nothing of it has room there. */
function hung(f: Font, text: string, w: number, less: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  let first = '';
  while (words.length && width(f, first ? `${first} ${words[0]}` : words[0]!) <= w - less) first += `${first ? ' ' : ''}${words.shift()}`;
  return [first, ...(words.length ? [words.join(' ')] : [])];
}

// ----------------------------------------------------------------- drawing

/** The box's shadow reaches so far. */
export const SHADOW = 34;
const sheet = (r: Rect, dpr: number): Svg => new Svg(r, dpr);

/** A torn edge, the same for a box of the same size. */
function torn(w: number, h: number): string {
  let seed = 5;
  const rnd = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const p: string[] = [];
  const side = (long: number, at: (t: number, v: number) => readonly [number, number]): void => {
    const n = Math.round(long / 5);
    let v = 0;
    for (let i = 0; i < n; i++) {
      v = v * 0.62 + (rnd() - 0.5) * 2.6;
      const [x, y] = at(i / n, v + (rnd() < 0.07 ? (rnd() - 0.5) * 4 : 0));
      p.push(`${x.toFixed(1)} ${y.toFixed(1)}`);
    }
  };
  side(w, (t, v) => [5 + t * (w - 10), 4 + v * 0.7]);
  side(h, (t, v) => [w - 4 + v * 0.7, 5 + t * (h - 10)]);
  side(w, (t, v) => [w - 5 - t * (w - 10), h - 4 + v]);
  side(h, (t, v) => [4 + v * 0.7, h - 5 - t * (h - 10)]);
  return `M${p.join('L')}z`;
}

export function boxGround(l: Laid, dpr: number, bg?: string): Svg {
  const { w, h, style, k } = l;
  const at = { x: 0, y: 0, w, h };
  const s = sheet({ x: -SHADOW, y: -SHADOW, w: w + 2 * SHADOW, h: h + 2 * SHADOW }, dpr);
  if (style === 'parchment') {
    const d = torn(w, h);
    const soft = s.def((id) => `<filter id="${id}" filterUnits="userSpaceOnUse" x="-20" y="-20" width="${w + 40}" height="${h + 46}"><feGaussianBlur stdDeviation="5"/></filter>`);
    const edge = s.def((id) => `<filter id="${id}" filterUnits="userSpaceOnUse" x="-8" y="-8" width="${w + 16}" height="${h + 16}"><feGaussianBlur stdDeviation="3"/></filter>`);
    const cut = s.def((id) => `<clipPath id="${id}"><path d="${d}"/></clipPath>`);
    return s.raw(`<path d="${d}" fill="#000" opacity=".5" transform="translate(3 6)" filter="${soft}"/><g clip-path="${cut}"><image href="style:slip" width="${w}" height="${h}" preserveAspectRatio="none"/><path d="${d}" fill="none" stroke="#5a2f12" stroke-width="9" opacity=".28" filter="${edge}"/></g><path d="${d}" fill="none" stroke="#ffe9c4" opacity=".6"/>`);
  }
  if (style === 'flat') {
    const ink = flatInk(bg ?? '#121416');
    return s.box(at, { fill: [ink.paper], border: ink.edge, shadow: [{ y: 4, blur: 14, color: 'rgba(0,0,0,0.45)' }] });
  }
  if (style === 'board') {
    s.box(at, { r: 3, fill: [{ deg: 180, stops: [[0, '#34383d'], [1, '#292c30']] }], shadow: [{ spread: 5, color: '#42464c', inset: true }, { spread: 6, color: '#1a1c1f', inset: true }, { spread: 1, color: '#0c0d0e' }, { y: 3, color: '#17191b' }, { y: 11, blur: 20, color: 'rgba(0,0,0,0.6)' }] });
    const d = 15 * k;
    for (const [x, y] of [[-3, -3], [w - d + 3, -3], [-3, h - d + 3], [w - d + 3, h - d + 3]] as const) s.box({ x, y, w: d, h: d }, { r: 2, fill: [{ deg: 135, stops: [[0, '#e7b765'], [1, '#a96f24']] }], shadow: [{ spread: 1, color: '#3a240a' }] });
    return s;
  }
  return s.box(at, { r: 9, fill: [{ deg: 180, stops: [[0, 'rgba(29,25,19,0.975)'], [1, 'rgba(15,13,10,0.98)']] }], shadow: [{ spread: 1, color: 'rgba(236,205,140,0.34)', inset: true }, { spread: 1, color: 'rgba(8,6,4,0.9)' }, { y: 8, blur: 26, color: 'rgba(0,0,0,0.55)' }] });
}

const write = (s: Svg, list: readonly Words[], dy = 0): void => {
  for (const q of list) s.text(q.x, baseline(q.f, q.y + dy, q.h), q.text, q.f, { color: q.color });
};
/** The text that rolls, whole; its own 0, 0 is the top of it. */
export function boxText(l: Laid, dpr: number): Svg {
  const s = sheet({ x: l.view.x - 4, y: -4, w: l.view.w + 8, h: l.all + 8 }, dpr);
  write(s, l.text, -l.view.y);
  return s;
}

const WAY = '<circle cx="5" cy="19" r="2.1"/><path d="M7.500 19h7.700a3.500 3.500 0 0 0 0-7H9.300a3.500 3.500 0 0 1 0-7h6.200"/><path d="M14 2l3.400 3L14 8"/>';
const DRAWN: Partial<Record<string, string>> = {
  way: WAY,
  note: '<path d="M4 20h4.200L19.500 8.700l-4.200-4.200L4 15.800z"/><path d="M12.800 7l4.200 4.200"/>',
  pin: '<path d="M12 21.500c-1.800-4-6.500-7-6.500-12a6.500 6.500 0 0 1 13 0c0 5-4.700 8-6.500 12z"/><circle cx="12" cy="9.500" r="2.300"/>',
  copy: '<rect x="8.500" y="8.500" width="12" height="12.500" rx="2"/><path d="M5.500 15.500H5a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2h8.500a2 2 0 0 1 2 2V5"/>',
  done: '<path d="M4 12.500l5.500 5.500L20 6.500"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  map: '<path d="M3 6.200l6-2.700v14.300l-6 2.700zM9 3.500l6 2.700v14.300l-6-2.700M15 6.200l6-2.700v14.300l-6 2.700"/>',
  who: '<circle cx="12" cy="7.800" r="4"/><path d="M4.500 20.500c0-4.300 3-6.800 7.500-6.800s7.500 2.500 7.500 6.800"/>',
};

/** All that stands still: the name, the signs, the exits, the note and the buttons. `over`: the button under the pointer. */
export function boxFixed(l: Laid, now: BoxNow, over: SpotId | null, dpr: number): Svg {
  const { m, k, style } = l;
  const { c } = m;
  const s = sheet({ x: 0, y: 0, w: l.w, h: l.h }, dpr);
  const draw = (x: number, y: number, size: number, what: string, color: string, stroke = 1.9): void => void s.drawing(x, y, size, 24, DRAWN[what]!, color, stroke);
  if (l.strip) s.box(l.strip, { r: 6, fill: ['rgba(240,184,79,0.10)'] });
  if (l.field) s.box({ x: l.field.x - 4 * k, y: l.field.y - 2 * k, w: l.field.w + 6 * k, h: l.field.h + 4 * k }, { r: style === 'flat' ? 0 : 4, fill: [c.field] });
  write(s, l.head);
  write(s, l.foot);
  for (const p of l.pics) {
    const { x, y, d } = p;
    if (p.icon === 'own') s.raw(`<svg x="${x - 1}" y="${y}" width="${d * 0.76}" height="${d}" viewBox="10 4 44 60">${pinMark(pinOf(p.of ?? null), (p.of?.color ?? PIN_COLORS[0]) & 0xffffff)}</svg>`);
    else if (p.icon === 'map' || p.icon === 'who') draw(x + d * 0.08, y + d * 0.08, d * 0.84, p.icon, c.sign, 1.7);
    else s.raw(`<g transform="translate(${x} ${y}) scale(${d / 100})">${badgeSvg(p.icon, style === 'parchment' ? { ink: '#2b1610', paper: '#d3ad78' } : undefined)}</g>`);
  }
  if (l.rule >= 0) {
    const r = { x: m.pad[3], y: Math.round(l.rule), w: l.w - m.pad[1] - m.pad[3], h: 1 };
    if (style === 'parchment') s.raw(`<path d="M${r.x} ${r.y + 0.5}h${r.w}" stroke="#3c1c0c" stroke-opacity=".55" stroke-dasharray="4.2 2.8" fill="none"/>`);
    else s.box(r, { fill: [c.rule] });
  }
  for (const { id, r } of l.spots) {
    const hot = over === id;
    if (id === 'close') draw(r.x + (r.w - 15 * k) / 2, r.y + (r.h - 15 * k) / 2, 15 * k, 'close', hot ? c.title : c.x, 2);
    else if (id === 'copy') draw(r.x + (r.w - 16 * k) / 2, r.y + (r.h - 16 * k) / 2, 16 * k, now.copied ? 'done' : 'copy', hot || now.copied ? c.title : style === 'board' ? c.x : c.icon, now.copied ? 2.6 : 1.9);
    else if (id.startsWith('other-')) {
      if (hot) s.box({ x: r.x + r.w - 2, y: r.y, w: 2, h: r.h }, { fill: [c.own] });
    } else if (id === 'put-on') {
      if (hot) s.box({ x: r.x + r.w - 2, y: r.y, w: 2, h: r.h }, { fill: [c.own] });
    } else if (WORDS[id]) {
      if (hot) s.box(r, { r: 4, fill: [c.hot] });
      s.text(r.x + r.w / 2, baseline(m.text, r.y, r.h), WORDS[id], m.text, { color: id !== 'drop' ? (hot ? c.title : c.own) : hot ? c.warn : c.dim, anchor: 'middle' });
    } else if (id.startsWith('pin-')) {
      const kind = PINS[Number(id.slice(4))]!;
      const on = !!now.own && pinOf(now.own) === kind;
      if (on || hot) s.box(r, { r: style === 'flat' ? 0 : 5, fill: [c.hot], shadow: on ? [{ spread: 1, color: c.way === '#22262b' ? '#d79a3c' : c.way, inset: true }] : [] });
      const d = Math.min(26 * k, r.w - 3);
      s.raw(`<svg x="${r.x + (r.w - d) / 2}" y="${r.y + (r.h - d) / 2}" width="${d}" height="${d}" viewBox="0 0 64 64">${pinMark(kind, now.own ? now.own.color & 0xffffff : PIN_COLOR[kind])}</svg>`);
    } else if (id.startsWith('ink-')) {
      const color = PIN_COLORS[Number(id.slice(4))]!;
      const css = `#${color.toString(16).padStart(6, '0')}`;
      const [cx, cy] = [r.x + r.w / 2, r.y + r.h / 2];
      if (hot || now.own?.color === color) s.raw(`<circle cx="${cx}" cy="${cy}" r="${10 * k}" fill="none" stroke="${now.own?.color === color ? css : c.dim}" stroke-width="1.500"/>`);
      s.raw(`<circle cx="${cx}" cy="${cy}" r="${7 * k}" fill="${css}" stroke="rgba(0,0,0,.45)"/>`);
    } else button(s, l, id, r, hot, id === 'way' || (id === 'note' && now.writes) || (id === 'pin' && now.pins));
  }
  return s;
}
function button(s: Svg, l: Laid, id: SpotId, r: Rect, hot: boolean, first: boolean): void {
  const { c } = l.m;
  const looks: Record<MapStyle, BoxStyle> = {
    land: { r: r.w / 2, fill: [first ? `rgba(240,184,79,${hot ? 0.3 : 0.17})` : `rgba(255,235,190,${hot ? 0.16 : 0.05})`], shadow: [{ spread: 1, color: first ? 'rgba(240,184,79,0.6)' : `rgba(236,205,140,${hot ? 0.5 : 0.26})`, inset: true }] },
    parchment: { r: 4, fill: hot ? [c.hot] : [] },
    board: { r: r.w / 2, fill: [...(hot ? ['rgba(255,255,255,0.28)'] : []), first ? '#d79a3c' : '#efe5cc'], shadow: [{ spread: 1.5, color: '#a88b4e' }, { y: 2, blur: 3, color: 'rgba(0,0,0,0.5)' }] },
    flat: { r: 2, fill: hot ? [c.hot] : [], border: first ? c.way : c.rule },
  };
  s.box(r, looks[l.style]);
  const d = l.style === 'parchment' ? r.w * 0.78 : r.w * 0.58;
  s.drawing(r.x + (r.w - d) / 2, r.y + (r.h - d) / 2, d, 24, DRAWN[id]!, first ? c.way : c.icon, 1.9);
}
/** Where in the text one is. */
export function boxThumb(l: Laid, dpr: number): Svg {
  const h = Math.max(18, (l.view.h * l.view.h) / l.all);
  return sheet({ x: 0, y: 0, w: 3, h }, dpr).box({ x: 0, y: 0, w: 3, h }, { r: 1.5, fill: [l.m.c.x], opacity: 0.45 });
}
