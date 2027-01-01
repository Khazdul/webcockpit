// The pictures of map-company: the plate that points to one of the group who
// is outside the map's picture, and the sign that says whom the map follows.

import { ringCss } from '../../../src/looks/ring';
import type { LedState } from '../../../src/map/company';
import { cut } from './comm';
import type { CardInk } from './map-card';
import { hack, line, sign, thin } from './pane';
import { Svg, width } from './svg';

const font = (k: CardInk): ReturnType<typeof hack> => hack(0.92 * k.em, true);
export const plateHeight = (k: CardInk): number => Math.round(1.7 * k.em);
export const plateWidth = (k: CardInk, text: string, up: number): number => Math.ceil(1.75 * k.em + width(font(k), text) + 0.55 * k.em + (up ? 0.85 * k.em : 0));
const ring = (k: CardInk, over: boolean): string => thin(k.c.light ? k.c.lo : k.c.lamp, over ? 0.75 : 0.34);

/** `right`: the arrow is at that end; `up`: they are on a layer over (1) or under (-1) the one in view. */
export function plate(k: CardInk, w: number, text: string, right: boolean, up: number, over: boolean): Svg {
  const { em } = k;
  const h = plateHeight(k);
  const s = new Svg({ x: -8, y: -8, w: w + 16, h: h + 17 }, 1, k.dpr);
  s.box({ x: 0, y: 0, w, h }, { r: h / 2, fill: [k.paper], shadow: [...k.lit, { spread: 1, color: ring(k, over), inset: true }, { y: 1, blur: 5, color: 'rgba(0,0,0,0.6)' }] });
  let x = right ? 0.55 * em : 1.75 * em;
  x = line(s, x, 0, h, text, font(k), { color: over ? k.hot : k.c.ink }, k.dpr);
  if (up) s.drawing(x + 0.2 * em, h / 2 - 0.35 * em, 0.7 * em, 24, up > 0 ? '<path d="M4 16l8-8 8 8"/>' : '<path d="M4 8l8 8 8-8"/>', k.dim, 4);
  return s;
}
/** The plate of one who is on another map: a dot of their colour, no arrow, for there is no way there on this one. */
export const farWidth = (k: CardInk, text: string): number => Math.ceil(1.65 * k.em + width(font(k), text) + 0.65 * k.em);
export function far(k: CardInk, w: number, text: string, color: number, over: boolean): Svg {
  const { em } = k;
  const h = plateHeight(k);
  const s = new Svg({ x: -8, y: -8, w: w + 16, h: h + 17 }, 1, k.dpr);
  s.box({ x: 0, y: 0, w, h }, { r: h / 2, fill: [k.paper], shadow: [...k.lit, { spread: 1, color: ring(k, over), inset: true }, { y: 1, blur: 5, color: 'rgba(0,0,0,0.6)' }] });
  const d = 0.62 * em;
  s.box({ x: 0.7 * em, y: (h - d) / 2, w: d, h: d }, { r: d / 2, fill: [ringCss(color, 0)], shadow: [{ spread: 1, color: 'rgba(0,0,0,0.55)' }] });
  line(s, 1.65 * em, 0, h, text, font(k), { color: over ? k.hot : k.c.ink }, k.dpr);
  return s;
}
/** The arrow of a plate, in its own box of 1.7 em: `deg` from the right, clockwise. */
export function pointer(k: CardInk, color: number, deg: number): Svg {
  const d = plateHeight(k);
  const s = new Svg({ x: 0, y: 0, w: d, h: d }, 1, k.dpr);
  const z = d / 24;
  s.raw(`<g transform="translate(${d / 2} ${d / 2}) rotate(${deg}) scale(${z})"><path d="M8.500 0L-5 6.500L-2.500 0L-5 -6.500z" fill="${ringCss(color, 0)}" stroke="${k.c.light ? '#3a2c12' : '#ffffff'}" stroke-opacity="0.75" stroke-width="1.100" stroke-linejoin="round"/></g>`);
  return s;
}

export const signHeight = (k: CardInk): number => Math.round(1.9 * k.em);
/** What the sign says, whole and in a narrow pane. */
export const signText = (name: string, state: LedState): readonly [string, string] =>
  state === 'left' ? [`${name} has left your group`, `${name} has left`] : state === 'lost' ? [`${name} is somewhere the map does not know`, `${name} is off the map`] : [`Following ${name}`, name];
export const signWidth = (k: CardInk, text: string): number => Math.ceil(1.65 * k.em + width(font(k), text) + 2 * k.em);
export function following(k: CardInk, w: number, text: string, color: number, quiet: boolean, over: boolean): Svg {
  const { em } = k;
  const h = signHeight(k);
  const s = new Svg({ x: -10, y: -10, w: w + 20, h: h + 21 }, 1, k.dpr);
  s.box({ x: 0, y: 0, w, h }, { r: h / 2, fill: [k.paper], shadow: [...k.lit, { spread: 1.5, color: quiet ? ring(k, false) : ringCss(color, 0.1), inset: true }, { y: 1, blur: 6, color: 'rgba(0,0,0,0.65)' }] });
  const d = 0.62 * em;
  s.box({ x: 0.75 * em, y: (h - d) / 2, w: d, h: d }, { r: d / 2, fill: [ringCss(color, 0)], shadow: [{ spread: 1, color: 'rgba(0,0,0,0.55)' }] });
  const f = font(k);
  line(s, 1.65 * em, 0, h, cut(f, text, w - 3.65 * em), f, { color: quiet ? k.dim : k.hot }, k.dpr);
  sign(s, Math.round(w - 1.45 * em), Math.round((h - 0.75 * em) / 2), 0.75 * em, 'close', over ? k.hot : k.dim, 2.1);
  return s;
}
