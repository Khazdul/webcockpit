// The words over the map when one comes into a place with a map of its own, and the name of one that is being made.

import type { CardInk } from './map-card';
import { cinzel, line } from './pane';
import { type Shadow, Svg, width } from './svg';

const AIR = 18;
// (Light letters on a soft dark: the map under them is of any colour.)
const SHADOW: Shadow[] = [{ y: 1, blur: 2, color: 'rgba(0,0,0,0.9)' }, { blur: 7, color: 'rgba(0,0,0,0.7)' }, { blur: 15, color: 'rgba(0,0,0,0.5)' }];
const paper = (k: CardInk, w: number, h: number): Svg => new Svg({ x: -AIR, y: -AIR, w: w + 2 * AIR, h: h + 2 * AIR }, 1, k.dpr);

/** `Entering Moria`: one quiet line, no wider than `room`. */
export function enterTitle(k: CardInk, name: string, room: number): Svg {
  const at = (z: number) => [cinzel(0.8 * z, 0.12), cinzel(1.12 * z, 0.08), 0.5 * z] as const;
  const wide = ([small, large, gap]: ReturnType<typeof at>): number => width(small, 'Entering') + gap + width(large, name);
  const z = k.em * Math.min(1, room / wide(at(k.em)));
  const [small, large, gap] = at(z);
  const [w, h] = [Math.ceil(wide([small, large, gap])), Math.ceil(1.5 * z)];
  const s = paper(k, w, h);
  // (On one line at their feet.)
  line(s, 0, 0.11 * z, h, 'Entering', small, { color: '#cdbf9b', shadow: SHADOW }, k.dpr);
  line(s, w - width(large, name), 0, h, name, large, { color: '#f0e2ba', shadow: SHADOW }, k.dpr);
  return s;
}
/** The name alone, large, on the dark where its map is to be. */
export function mapTitle(k: CardInk, name: string, room: number): Svg {
  const z = k.em * Math.min(1, room / width(cinzel(2.7 * k.em, 0.09), name));
  const f = cinzel(2.7 * z, 0.09);
  const [w, h] = [Math.ceil(width(f, name)), Math.ceil(3.6 * z)];
  const s = paper(k, w, h);
  line(s, w / 2, 0, h, name, f, { color: '#f3e5bd', shadow: SHADOW, anchor: 'middle' }, k.dpr);
  return s;
}
