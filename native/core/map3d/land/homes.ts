// The borders of houses, as one plays by them (ink.ts draws the lines, passage.ts has the facts). From outside a line lies on the ground at a wall's
// foot, and is seen whole through whatever roof stands before it; in the house one is in, which is open from above, it lies on the walls' tops,
// and so it always does where a house has no roof. Between two houses side by side it is as whole as between two rooms under the sky.

import { BUILDING, OUTSIDE, type World } from '../world';

/** Whose border it is. NONE: no house's. OUTER: between a house and what is not that house. WITHIN: between two rooms of one house (from outside a faint seam over its roof, a door not at all). BARE: of a house without a roof. */
export const HOME = { NONE: 0, OUTER: 1, WITHIN: 2, BARE: 3 } as const;
/** Which rooms are houses, which of them hang together, and which of those have no roof (grow.ts, dusk/place.ts). */
export interface Homes { home(r: number): boolean; group: ArrayLike<number>; bare: ReadonlySet<number> }
/** As far as the map alone tells: each room a house of its own. */
export const homesAlone = (o: World): Homes => ({ home: (r) => o.inside[r] === BUILDING, group: Int32Array.from({ length: o.map.roomCount }, (_, r) => r), bare: new Set() });

/** HOME of the border between `r` and `to` (-1: no room). */
export function homeEdge(h: Homes, r: number, to: number): number {
  const [a, b] = [h.home(r), to >= 0 && h.home(to)];
  if (!a && !b) return HOME.NONE;
  if ((a && h.bare.has(h.group[r]!)) || (b && h.bare.has(h.group[to]!))) return HOME.BARE;
  return to >= 0 && a && b && h.group[r] === h.group[to] ? HOME.WITHIN : HOME.OUTER;
}
/** One comes in from the open here, and nothing shuts it. */
export const mouth = (o: World, h: Homes, r: number, to: number): boolean => to >= 0 && h.home(r) !== h.home(to) && (o.inside[r] === OUTSIDE || o.inside[to] === OUTSIDE);

/** How high the walls of an open house stand, and a line on them (rooms; dusk/insides.ts, shells.ts). */
export const WALL_TOP = 0.256;
/** How much of the walls within a house is told on its roof to who stands outside. */
export const SEAMS = 0.6;
/** `riseOf(home, mid, side)`: how far up its line lies, 0 on the ground .. 1 on the wall's top, by whether either room is in the house that is open (dusk/sight.ts). */
export const HOMES_GLSL = /* glsl */ `
uniform sampler2D uOpenAt;
uniform vec4 uOpenBox;
uniform vec2 uShare;
uniform float uRoofs; // how much of what is within a house is told on its roof
float openIn(vec2 c) {
  vec2 q = floor(c) - uOpenBox.xy;
  if (uOpenBox.z <= 0.0 || any(lessThan(q, vec2(0.0))) || any(greaterThanEqual(q, uOpenBox.zw))) return 0.0;
  return dot(texelFetch(uOpenAt, ivec2(q + 0.5), 0).rg, uShare);
}
float riseOf(float home, vec2 mid, vec2 side) {
  return home < 0.5 ? 0.0 : abs(home - ${HOME.BARE}.0) < 0.5 ? 1.0 : clamp(max(openIn(mid + side), openIn(mid - side)), 0.0, 1.0);
}
/** How much of it is seen. */
float toldOf(float home, float rise, bool shut) {
  return home < 1.5 || abs(home - ${HOME.BARE}.0) < 0.5 ? 1.0 : max(rise, shut ? uRoofs : 0.0);
}
`;
