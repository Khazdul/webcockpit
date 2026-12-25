// Land without rooms does not belong: it is grey, softly from the rooms' edge
// on, and the played land lies on top of it with a rim (the owner's choice from
// the sketches, notes/lab/land.md). It goes on the colour as the screen has
// it, light and weather in it, so that it tells at every hour. The ground
// knows the edge from what its own cell says (`edges`): nothing more is looked up.

import type { Program } from '../gl';
import type { Frame } from '../style';
import { OUTSIDE, SIDE, type World, isWet } from '../world';

/** The rim's width, CSS px, and how round its corners are, in rooms. */
const WIDE = 2.6;
const ROUND = 0.13;

const DX = [0, 0, 1, -1] as const;
const DY = [1, -1, 0, 0] as const;
/** A side of a cell without a room, towards a room: a rim; one that is open in the middle, where a way goes out; the shore, which is an edge itself. */
export const EDGE = { RIM: 1, OPEN: 2, SHORE: 3 } as const;

/**
 * Of every cell without a room: EDGE by its sides N S E W (`sides`), and bits for
 * the rooms at its corners NE NW SE SW (`corners`). Of a room under the sky:
 * bits for the corners that stick out. `over`: water that a bridge or a ferry is on.
 */
export function edges(o: World, sides: Uint8Array, over: (r: number) => boolean): Uint8Array {
  const { w } = o;
  const corners = new Uint8Array(w * o.h);
  const wet = (r: number): boolean => isWet(o.map.terrain[r]!) || over(r);
  for (let r = 0; r < o.map.roomCount; r++) {
    if (o.map.z[r] !== 0) continue;
    const c = (o.map.y[r]! - o.y0) * w + o.map.x[r]! - o.x0;
    if (o.room[c] !== r) continue;
    for (let d = 0; d < 4; d++) {
      const to = c + DY[d]! * w + DX[d]!;
      if (o.room[to] !== -1) continue;
      const open = o.inside[r] === OUTSIDE && (o.side[r * 4 + d]! & 7) !== SIDE.WALL;
      sides[to * 4 + (d ^ 1)] = wet(r) ? EDGE.SHORE : open ? EDGE.OPEN : EDGE.RIM;
    }
    for (let k = 0; k < 4; k++) {
      const [i, j] = [k & 1 ? -1 : 1, k & 2 ? -w : w];
      if (o.room[c + i + j] !== -1) continue;
      if (!wet(r)) corners[c + i + j]! |= 1 << (3 - k);
      if (o.inside[r] === OUTSIDE && o.room[c + i] === -1 && o.room[c + j] === -1 && !wet(r)) corners[c]! |= 1 << k;
    }
  }
  return corners;
}

/** How much of the grey a thing has that stands so many cells from the rooms (uFar). */
export const GREY_AT = /* glsl */ `
uniform float uGrey; // 0..1: the switch
float greyAt(float far) { return uGrey * smoothstep(0.52, 0.98, far); }
`;
/** After LINE_GLSL and WEATHER_GLSL. c: a colour of the screen; k: how much; thing: 1 for what stands there, which keeps more of its shape. */
export const GREY_GLSL = /* glsl */ `
// The sea of mist has a colour of its own, over land that is not seen; its thin edge is grey with the land under it.
float seenGrey(float gone) { return 1.0 - smoothstep(0.45, 0.95, gone); }
vec3 greyed(vec3 c, float k, float thing) {
  if (k <= 0.0) return c;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // (In snow a cool grey: a warm one looks like dirt.)
  vec3 tint = mix(vec3(1.0, 1.0, 0.975), vec3(0.93, 1.0, 1.10), uWeather.y);
  // By day: hardly a colour, less of light and dark, and a step darker. What stands there has no black in it: it would look burnt.
  float day = l + (0.36 - l) * mix(0.42, 0.16, thing) * smoothstep(0.55, 0.30, l) - 0.055 * (1.0 + 1.6 * smoothstep(0.42, 0.62, l));
  // (And its own light and dark are drawn out, so that a dark wood is trees and not a hole.)
  day = mix(day, min(0.085 + 1.75 * l, 0.17 + 0.36 * l), thing);
  // At night: darker than any room.
  vec3 q = mix(c, max(mix(day, l * 0.56, uPale), 0.0) * tint, 0.93);
  return mix(c, q, k);
}
`;
/** Of the ground: after GREY_GLSL and GRID_GLSL (uLines); wants uSides and uOutside. */
export const RIM_GLSL = /* glsl */ `
// Out from the rooms' edge, whose corners are round: how far (0 in a room), which way that is, and how much of a rim there is.
vec4 edgeOf(vec2 f, int b, int corners, ivec2 cell) {
  const float R = ${ROUND};
  vec4 best = vec4(1.0, 0.0, 1.0, 0.0);
  vec4 to = vec4(1.0 - f.y, f.y, 1.0 - f.x, f.x); // N S E W
  if (b != 0) {
    // In a room: only what lies outside its round corners.
    if (b != 1 || corners == 0) return vec4(0.0);
    for (int i = 0; i < 4; i++) {
      if ((corners & (1 << i)) == 0) continue;
      vec2 v = R - vec2((i & 1) == 0 ? to.z : to.w, (i & 2) == 0 ? to.x : to.y);
      if (v.x > 0.0 && v.y > 0.0 && length(v) > R) return vec4(length(v) - R, normalize(v), 1.0);
    }
    return vec4(0.0);
  }
  ivec4 s = ivec4(texelFetch(uSides, cell, 0) * 255.0 + 0.5);
  for (int i = 0; i < 4; i++) {
    if (s[i] == 0) continue;
    // Along the side: which corner is nearer, and does the room's own stick out there?
    float along = i < 2 ? f.x : f.y, d = to[i], end = min(along, 1.0 - along);
    bool up = along > 0.5;
    int beside = i < 2 ? (up ? 2 : 3) : (up ? 0 : 1);
    int k = i < 2 ? (up ? 0 : 1) + i * 2 : (i - 2) + (up ? 0 : 2);
    vec2 n = i < 2 ? vec2(0.0, 1.0) : vec2(1.0, 0.0);
    if (end < R && s[beside] == 0 && (corners & (1 << k)) == 0) {
      vec2 v = vec2(d + R, R - end);
      d = length(v) - R;
      n = i < 2 ? v.yx / length(v) : v / length(v);
    }
    float rim = s[i] == ${EDGE.SHORE} ? 0.0 : s[i] == ${EDGE.OPEN} ? smoothstep(0.13, 0.30, abs(along - 0.5)) : 1.0;
    if (d < best.x) best = vec4(d, n, rim);
  }
  for (int i = 0; i < 4; i++) {
    if ((corners & (1 << i)) == 0 || s[(i & 1) == 0 ? 2 : 3] != 0 || s[(i & 2) == 0 ? 0 : 1] != 0) continue;
    vec2 v = vec2((i & 1) == 0 ? to.z : to.w, (i & 2) == 0 ? to.x : to.y) + R;
    float d = length(v) - R;
    if (d < best.x) best = vec4(d, v / length(v), 1.0);
  }
  return best;
}
// c: the ground as the screen has it; much: 0 where it is hidden, or a lamp shines; grain: noise that lies still on the ground.
vec3 greyLand(vec3 c, vec2 p, vec4 k, ivec2 cell, float far, float much, vec2 grain, float water) {
  if (uGrey <= 0.0) return c;
  // (How much of a room a dot is, each way: before the branches, as in gridded.)
  vec2 dot1 = vec2(length(vec2(dFdx(p.x), dFdy(p.x))), length(vec2(dFdx(p.y), dFdy(p.y)))) + 1e-6;
  if (k.b > 1.5 || (k.b > 0.5 && k.a < 0.5)) return c;
  much *= uGrey;
  if (far > 1.6) return greyed(c, much, 0.0);
  vec4 e = edgeOf(fract(p - uGrid.xy), int(k.b), int(k.a), cell);
  if (e.x <= 0.0) return c;
  // (Worn: the edge is not ruled.)
  float d = max(0.0, e.x + (grain.y - 0.5) * 0.035);
  // Where a way goes out the grey holds back a little, as a tongue: it is not shut.
  float open = (1.0 - e.w) * (1.0 - e.w) * (1.0 - water);
  float soft = smoothstep(0.0, 0.32, e.x + (grain.x - 0.5) * 0.30 - 0.18 * open);
  float rim = e.w * much * (1.0 - water) * uOutside;
  float s = 1.0 - smoothstep(0.0, 0.50, d);
  vec3 q = greyed(c, much * soft * (1.0 - water), 0.0);
  // The played land lies on top: its shadow falls on what is under it, and its edge catches a little light.
  q *= 1.0 - 0.60 * s * s * soft * rim * (1.0 - 0.6 * uPale);
  float dots = d / length(dot1 * e.yz), wide = min(${WIDE} * uLines.y, 0.16 / max(dot1.x, dot1.y));
  float line = smoothstep(0.0, 0.8, dots) * smoothstep(wide + 0.7, wide * 0.35, dots) * smoothstep(4.0, 12.0, 1.0 / (max(dot1.x, dot1.y) * uLines.y));
  return q + line * rim * mix(0.105, 0.075, uPale) * (0.55 + 0.9 * grain.x) * vec3(1.03, 1.0, 0.92);
}
`;

/** The switch, on its way (0..1), for what stands in the land and for its ground. */
export const setGrey = (p: Program, much: number): Program => p.set('uGrey', much);
/** `f.grey`, softly: what it is now after `was`. */
export function greyNow(was: number, f: Pick<Frame, 'grey' | 'dt' | 'still'>): number {
  const to = f.grey ? 1 : 0;
  const step = f.still ? 1 : f.dt / TURNS;
  return Math.abs(to - was) <= step ? to : was + Math.sign(to - was) * step;
}
/** It comes or goes in so many seconds. */
const TURNS = 0.5;
