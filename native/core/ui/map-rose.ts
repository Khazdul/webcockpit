// The compass's rose over the map in 3D (views/map-compass.ts): a coin of the same dark glass as the map's other
// buttons, with the four ways round and TOP in the middle; what is so now is filled with lantern light.

import { PLACES, type Way } from '../map3d/compass';
import type { CardInk } from './map-card';
import { cinzel, line, thin } from './pane';
import { Svg } from './svg';

const WORDS: Readonly<Record<Way, string>> = { n: 'N', e: 'E', s: 'S', w: 'W', top: 'TOP' };

/** `r`: half its side; its corner is at 0, 0. `show`: 0…1. */
export function rose(k: CardInk, r: number, lit: readonly Way[], over: Way | null, show: number): Svg {
  const m = 12;
  const s = new Svg({ x: -m, y: -m, w: 2 * (r + m), h: 2 * (r + m) }, 1, k.dpr);
  const rim = k.c.light ? k.c.lo : k.c.lamp;
  // (It grows a little out of the coin.)
  const z = 0.86 + 0.14 * show * (2 - show);
  const grown = show < 1 ? ` transform="translate(${r} ${r}) scale(${z}) translate(${-r} ${-r})"` : '';
  return s.group(`opacity="${show}"${grown}`, () => {
    s.box({ x: 0, y: 0, w: 2 * r, h: 2 * r }, { r, fill: [k.paper], shadow: [...k.lit, { spread: 1, color: thin(rim, 0.5), inset: true }, { y: 2, blur: 8, color: 'rgba(0,0,0,0.6)' }] });
    // A thin ring that joins the four, and the points between them.
    s.raw(`<circle cx="${r}" cy="${r}" r="${0.7 * r}" fill="none" stroke="${thin(rim, 0.2)}" stroke-width="1"/>`);
    for (let i = 0; i < 4; i++) {
      const [u, v] = [Math.cos((i + 0.5) * (Math.PI / 2)), Math.sin((i + 0.5) * (Math.PI / 2))];
      s.raw(`<path d="M${r + u * 0.64 * r} ${r + v * 0.64 * r}L${r + u * 0.8 * r} ${r + v * 0.8 * r}" stroke="${thin(rim, 0.5)}" stroke-width="1.2" stroke-linecap="round"/>`);
    }
    for (const [way, [u, v, q]] of Object.entries(PLACES) as [Way, readonly [number, number, number]][]) {
      const d = 2 * Math.round(q * r);
      const [x, y] = [r + u * r - d / 2, r + v * r - d / 2];
      const [on, hot] = [lit.includes(way), way === over];
      s.box({ x, y, w: d, h: d }, { r: d / 2, fill: on ? [k.gold] : hot ? [k.paper, thin(rim, 0.16)] : [k.paper], shadow: [{ spread: 1, color: thin(rim, hot ? 0.9 : on ? 0.6 : 0.3), inset: true }] });
      const size = way === 'top' ? 0.225 * r : 0.28 * r;
      line(s, x + d / 2, y, d, WORDS[way], cinzel(size, way === 'top' ? 0.03 : 0), { color: on ? (k.c.light ? '#fffaf0' : '#1a120a') : hot ? k.gold : k.c.light ? k.c.ink : k.hot, anchor: 'middle' }, k.dpr);
    }
  });
}
