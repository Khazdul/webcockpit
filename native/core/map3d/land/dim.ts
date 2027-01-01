// Rooms that are dark also by day (the map's LIGHT.DARK), told on the land under the sky. Among light rooms each lies under a veil of
// dusk with a soft inner edge; where most rooms round about are dark, as in all of Mirkwood, the veil gives way to a quieter tone, the wood
// keeps its own colours, and only a fine rim against the light rooms says where the dark begins. What is dark is reckoned once and lies in
// the picture of the hollows (weather/hollows.ts), a dot a room: the ground asks for its own room, a tree for the one it stands in.

import { LIGHT } from '../../../../src/map/model';
import { type Slow, whole } from '../slow';
import { OUTSIDE, type World } from '../world';

/** So many rooms each way are "round about". */
const ABOUT = 8;
/** Of the rooms under the sky round about so many (0..1) are dark: the veil begins to give way, and has done so. */
const [GIVES, GONE] = [0.42, 0.78] as const;

export interface Dark {
  /** By cell: 0: not dark; else 1 + which of its sides (north 1, south 2, east 4, west 8) meet another dark room. */
  sides: Uint8Array;
  /** By cell, of dark rooms: how much of the veil is left, 0..1. */
  veil: Float32Array;
  /** How many there are south and west of a cell's corner, (w + 1) x (h + 1). */
  sum: Int32Array;
}

/** `v` summed from the south-west: one row and one column more than the cells. */
function summed(v: Uint8Array, w: number, h: number): Int32Array {
  const s = new Int32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) for (let x = 0, row = 0; x < w; x++) s[(y + 1) * (w + 1) + x + 1] = s[y * (w + 1) + x + 1]! + (row += v[y * w + x]!);
  return s;
}
/** Of cells x0..x1, y0..y1 (the last ones too; may lie outside). */
const within = (s: Int32Array, w: number, h: number, x0: number, y0: number, x1: number, y1: number): number => {
  const [a, b, c, d] = [Math.max(0, Math.min(w, x0)), Math.max(0, Math.min(w, x1 + 1)), Math.max(0, Math.min(h, y0)), Math.max(0, Math.min(h, y1 + 1))];
  return b <= a || d <= c ? 0 : s[d * (w + 1) + b]! - s[d * (w + 1) + a]! - s[c * (w + 1) + b]! + s[c * (w + 1) + a]!;
};

export const darkOf = (o: Pick<World, 'w' | 'h' | 'room' | 'inside' | 'map'>): Dark => whole(darkSlowly(o));
export function* darkSlowly(o: Pick<World, 'w' | 'h' | 'room' | 'inside' | 'map'>): Slow<Dark> {
  const { w, h } = o, n = w * h;
  const [dark, open] = [new Uint8Array(n), new Uint8Array(n)];
  for (let c = 0; c < n; c++) {
    const r = o.room[c]!;
    if (r < 0 || o.inside[r] !== OUTSIDE) continue;
    open[c] = 1;
    if (o.map.light[r] === LIGHT.DARK) dark[c] = 1;
  }
  yield;
  const sum = summed(dark, w, h), all = summed(open, w, h);
  yield;
  const sides = new Uint8Array(n), veil = new Float32Array(n);
  for (let y = 0; y < h; y++) {
    if (y % 64 === 63) yield;
    for (let x = 0; x < w; x++) {
      const c = y * w + x;
      if (!dark[c]) continue;
      sides[c] = 1 + (y < h - 1 && dark[c + w] ? 1 : 0) + (y > 0 && dark[c - w] ? 2 : 0) + (x < w - 1 && dark[c + 1] ? 4 : 0) + (x > 0 && dark[c - 1] ? 8 : 0);
      const box = [x - ABOUT, y - ABOUT, x + ABOUT, y + ABOUT] as const;
      // (A few dark rooms by themselves, with no others about, are no dark land.)
      const many = within(sum, w, h, ...box), share = many / Math.max(24, within(all, w, h, ...box));
      const t = Math.min(1, Math.max(0, (share - GIVES) / (GONE - GIVES)));
      veil[c] = 1 - t * t * (3 - 2 * t);
    }
  }
  return { sides, veil, sum };
}
/** Whether any lies in a box of the land (rooms). */
export const anyDark = (o: Pick<World, 'x0' | 'y0' | 'w' | 'h'>, d: Dark, b: { minX: number; maxX: number; minY: number; maxY: number }): boolean =>
  within(d.sum, o.w, o.h, Math.floor(b.minX - o.x0), Math.floor(b.minY - o.y0), Math.floor(b.maxX - o.x0), Math.floor(b.maxY - o.y0)) > 0;

/** After WEATHER_GLSL (uHollow, uWeather) and LIGHT_GLSL. Colours of the screen. */
export const DIM_GLSL = /* glsl */ `
uniform float uDims; // 0: no dark room is in the picture; 1: all of the veil, less from high up
// c in a dark room: k how far in, veil: how much of the veil there is among light rooms (the rest is the dark wood's quiet tone).
vec3 dimmed(vec3 c, float k, float veil) {
  if (k <= 0.0) return c;
  k *= 1.0 - 0.45 * min(1.0, uValley.x); // (mist lies over it as well)
  // (Dusk that has gathered: what is there is seen through it, blue in the snow and a cool violet-green else: gold is old gold there, no brown, and nothing is black.)
  vec3 dusk = c * mix(mix(vec3(0.55, 0.62, 0.75), vec3(0.61, 0.62, 0.66), uWeather.y), vec3(0.52, 0.52, 0.64), uNow.x) + mix(vec3(0.024, 0.027, 0.066) * (1.0 - 0.8 * uWeather.y), vec3(0.008, 0.006, 0.020), uNow.x);
  // (By night a dark land is lifted a little, or it were a black hole in the map.)
  vec3 wood = c * mix(vec3(0.84, 0.88, 0.90), vec3(1.30, 1.34, 1.38), uNow.x) + vec3(0.020, 0.031, 0.046) * uNow.x;
  return mix(c, mix(wood, dusk, veil), k);
}
// The same for the ground at p, of the cell c; known: how much of the place has been seen (fog of war).
vec3 dimmedAt(vec3 col, vec2 p, ivec2 c, float grain, float known, float snow) {
  known *= uDims;
  if (known <= 0.0) return col;
  vec3 is = texelFetch(uHollow, c, 0).rgb;
  if (is.g < 0.5) return col;
  int with_ = int(is.g + 0.5) - 1;
  vec2 f = p - vec2(c);
  // How far in from the nearest side where it is light.
  float in_ = 1.0;
  if ((with_ & 1) == 0) in_ = min(in_, 1.0 - f.y);
  if ((with_ & 2) == 0) in_ = min(in_, f.y);
  if ((with_ & 4) == 0) in_ = min(in_, 1.0 - f.x);
  if ((with_ & 8) == 0) in_ = min(in_, f.x);
  // (One snow lies under all trees: there it is they that are dark, and their shade.)
  col = dimmed(col, known * (1.0 - 0.88 * min(1.0, 1.6 * snow)) * smoothstep(0.0, 0.30, in_ + (grain - 0.5) * 0.26), is.b);
  // A fine paler rim just within its edge: here the dark begins. Its colour is the place's own, lit.
  float px = 1.0 / uPx, rim = smoothstep(2.6 * px, 1.0 * px, abs(in_ - 3.2 * px)) * known * uDims * smoothstep(24.0, 44.0, uPx) * uOutside;
  return mix(col, mix(vec3(0.52, 0.50, 0.70), vec3(0.34, 0.36, 0.54), uNow.x) + 0.25 * col, rim * mix(0.34, 0.42, is.b));
}
`;
/** `dimmed` alone. */
export const DIMMED_GLSL = DIM_GLSL.slice(0, DIM_GLSL.indexOf('// The same for the ground'));
/** For the corners of what stands in one, all of it by where it stands: how much, and how much of the veil. After GRID. */
export const DIM_VS = /* glsl */ `
uniform float uDims;
uniform highp sampler2D uHollow;
vec2 dimHere(vec2 p) {
  if (uDims <= 0.0) return vec2(0.0);
  vec2 q = p - uGrid.xy;
  if (any(lessThan(q, vec2(0.0))) || any(greaterThanEqual(q, uGrid.zw))) return vec2(0.0);
  vec2 is = texelFetch(uHollow, ivec2(q), 0).gb;
  return is.x < 0.5 ? vec2(0.0) : vec2(uDims, is.y);
}
`;
/** How much of it is told at so many CSS px a room: from high up it is the land one looks at. */
export const dimsAt = (scale: number): number => 0.35 + 0.65 * Math.min(1, Math.max(0, (scale - 18) / 20));
