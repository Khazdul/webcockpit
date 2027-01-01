// Land without rooms does not belong: it is grey, softly from the rooms' edge
// on, and the played land lies on top of it with a rim (the owner's choice from
// the sketches, notes/lab/land.md). It goes on the colour as the screen has
// it, light and weather in it, so that it tells at every hour. The ground
// knows the edge from what its own cell says (`edges`): nothing more is looked up.
// Seen from far off it is half as grey (`greyDeep`); the rim round the rooms is as it was.

import type { Program } from '../gl';
import type { Light } from '../light';
import type { Frame } from '../style';
import { pale } from './line';
import { OUTSIDE, SIDE, type World, isWet } from '../world';

/** The rim's width, CSS px, and how round its corners are, in rooms. */
const WIDE = 2.6;
const ROUND = 0.13;

/** Near by, up to so many CSS px a room, all of the grey; from so few on half of it. (Between them lie seven notches of the wheel.) */
const AFAR = { from: 36, to: 11, deep: 0.93, half: 0.5 } as const;

const DX = [0, 0, 1, -1] as const;
const DY = [1, -1, 0, 0] as const;
/** A side of a cell without a room, towards a room: a rim; one that is open in the middle, where a way goes out; the shore, which is an edge itself. */
export const EDGE = { RIM: 1, OPEN: 2, SHORE: 3 } as const;
/** With them, in the channel of the corner (NE NW SE SW): the room across it is water under the sky. */
export const CORNER_WET = 4;
/** With the corners of a cell without a room (the cells' alpha): rooms close it in all round (grow.ts holesOf). It is grey like other land without rooms, and has no frame, or it would be taken for a room. */
export const SHUT = 128;

/**
 * Of every cell without a room: EDGE by its sides N S E W (`sides`), and bits for
 * the rooms at its corners NE NW SE SW (`corners`). Of a room under the sky:
 * bits for the corners that stick out. `over`: water that a bridge or a ferry is on.
 */
export function edges(o: World, sides: Uint8Array, over: (r: number) => boolean): Uint8Array {
  const { w } = o;
  const corners = new Uint8Array(w * o.h);
  // (Water in the rock has no shore: what is seen there is the rock over it.)
  const wet = (r: number): boolean => o.inside[r] === OUTSIDE && (isWet(o.map.terrain[r]!) || over(r));
  for (let r = 0; r < o.map.roomCount; r++) {
    if (o.map.z[r] !== 0) continue;
    const c = (o.map.y[r]! - o.y0) * w + o.map.x[r]! - o.x0;
    if (o.room[c] !== r) continue;
    for (let d = 0; d < 4; d++) {
      const to = c + DY[d]! * w + DX[d]!;
      if (o.room[to] !== -1) continue;
      const open = o.inside[r] === OUTSIDE && (o.side[r * 4 + d]! & 7) !== SIDE.WALL;
      sides[to * 4 + (d ^ 1)]! |= wet(r) ? EDGE.SHORE : open ? EDGE.OPEN : EDGE.RIM;
    }
    for (let k = 0; k < 4; k++) {
      const [i, j] = [k & 1 ? -1 : 1, k & 2 ? -w : w];
      if (o.room[c + i + j] !== -1) continue;
      if (wet(r)) sides[(c + i + j) * 4 + 3 - k]! |= CORNER_WET;
      else corners[c + i + j]! |= 1 << (3 - k);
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
/** After GREY_AT. c: a colour of the screen; k: how much. `dulled` for the ground, `greyed` for what stands on it, which keeps more of its shape. */
export const GREY_GLSL = /* glsl */ `
uniform vec3 uGreyTint, uGreyGround; // (setGrey)
uniform vec4 uGreyThing;
uniform float uGreyDeep; // how much of a colour it takes at most (greyDeep)
// The sea of mist has a colour of its own, over land that is not seen; its thin edge is grey with the land under it.
float seenGrey(float gone) { return 1.0 - smoothstep(0.45, 0.95, gone); }
vec3 dulled(vec3 c, float k) {
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return mix(c, uGreyTint * (uGreyGround.x + l * (uGreyGround.y + l * uGreyGround.z)), k * uGreyDeep);
}
vec3 greyed(vec3 c, float k) {
  if (k <= 0.0) return c;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return mix(c, uGreyTint * min(uGreyThing.x + l * uGreyThing.y, uGreyThing.z + l * uGreyThing.w), k * uGreyDeep);
}
`;
/** Of the ground: after GREY_GLSL and GRID_GLSL (uLines, uPale); wants uSides and uOutside. */
export const RIM_GLSL = /* glsl */ `
// Out from the rooms' edge, whose corners are round: how far (0 in a room; 1: far), which way that is, and how much of a rim there
// is (-1: a shore, which has none, and is no way out). Only what is nearest counts: one side each way, and the corner between them.
vec4 edgeOf(vec2 f, bool room, int corners, ivec2 cell) {
  const float R = ${ROUND};
  bvec2 far = greaterThan(f, vec2(0.5));
  vec2 q = 0.5 - abs(f - 0.5);
  int at = (far.x ? 0 : 1) + (far.y ? 0 : 2);
  bool corner = (corners & (1 << at)) != 0;
  if (room) {
    // Only what lies outside its round corners.
    vec2 v = R - q;
    float d = length(v) - R;
    return corner && min(v.x, v.y) > 0.0 && d > 0.0 ? vec4(d, normalize(v), 1.0) : vec4(0.0);
  }
  ivec4 is4 = ivec4(texelFetch(uSides, cell, 0) * 255.0 + 0.5) & 15; // (over it: rift.ts)
  vec4 s = vec4(is4 & 3);
  bool shore = (is4[at] & ${CORNER_WET}) != 0;
  corner = corner || shore;
  vec2 side = vec2(far.x ? s.z : s.w, far.y ? s.x : s.y);
  bvec2 is = greaterThan(side, vec2(0.5));
  if (is.x || is.y) {
    vec4 e = is.x && (!is.y || q.x < q.y) ? vec4(q.x, 1.0, 0.0, side.x) : vec4(q.y, 0.0, 1.0, side.y);
    float end = e.y > 0.5 ? q.y : q.x;
    // (Round the room's own corner, where it sticks out.)
    if (!(is.x && is.y) && !corner && end < R) {
      vec2 v = e.y > 0.5 ? vec2(e.x + R, R - end) : vec2(R - end, e.x + R);
      float l = length(v);
      e.xyz = vec3(l - R, v / l);
    }
    e.w = e.w > ${EDGE.SHORE - 0.5} ? -1.0 : e.w > ${EDGE.OPEN - 0.5} ? smoothstep(0.37, 0.20, end) : 1.0;
    return e;
  }
  if (!corner) return vec4(1.0, 1.0, 0.0, 1.0);
  vec2 v = q + R;
  float l = length(v);
  return vec4(l - R, v / l, shore ? -1.0 : 1.0);
}
// Of the water just here, how much of it is of cells that are no rooms (waters.ts): 0..1, soft from cell to cell.
float scenery(vec2 at) {
  vec2 q = at - 0.5, f = smoothstep(0.0, 1.0, fract(q));
  ivec2 i = ivec2(clamp(floor(q), vec2(0.0), uGrid.zw - 2.0));
  vec2 sum = vec2(1e-4, 0.0);
  for (int j = 0; j < 4; j++) {
    ivec4 k = ivec4(texelFetch(uCells, i + ivec2(j & 1, j >> 1), 0) * 255.0 + 0.5);
    if (k.r < 7 || k.r > 10 || k.b > 1) continue;
    float w = ((j & 1) == 1 ? f.x : 1.0 - f.x) * (j > 1 ? f.y : 1.0 - f.y);
    sum += w * vec2(1.0, k.b == 0 ? 1.0 : 0.0);
  }
  // (None of it at the edge of a room that is water.)
  return max(0.0, 2.0 * sum.y / sum.x - 1.0);
}
// How grey, how much light is left (the rooms' shadow), how much the rim adds, and how muted water is: for greyLand. Two of them, so that
// what they are made of is not kept in mind through all of the ground's program: the card then has less to hold at once.
// dotIs: how much of a room a dot is, each way; much: 0 where it is hidden, or a lamp shines; grain: noise that lies still on the ground.
vec4 greyOf(vec2 p, vec2 dotIs, ivec4 k, ivec2 cell, float far, float much, vec2 grain, float water) {
  vec4 none = vec4(0.0, 1.0, 0.0, 0.0);
  if (uGrey <= 0.0 || k.b > 1) return none;
  much *= uGrey;
  // A river's own water keeps its colour where it goes out over its banks. What was poured where the map has none is muted as the land
  // is, or one would swim in it.
  if (water > 0.0 && (k.b == 0 || k.r < 7 || k.r > 10)) none.w = 0.84 * much * water * max(k.b == 0 ? smoothstep(1.0, 1.5, far) : 0.0, scenery(p - uGrid.xy)); // (a brook that is only painted has no cell of its own)
  if (k.b == 1 && k.a == 0) return none;
  if (far > 1.6) return vec4(much * (1.0 - water), none.yzw);
  vec4 e = edgeOf(fract(p - uGrid.xy), k.b == 1, k.a, cell);
  if (e.x <= 0.0) return none;
  // Where a way goes out the grey holds back a little, as a tongue: it is not shut.
  float dry = 1.0 - water, open = (e.w < 0.0 ? 0.0 : 1.0) * (1.0 - e.w) * (1.0 - e.w) * dry * smoothstep(0.5, 0.25, e.x);
  float soft = smoothstep(0.0, 0.29, e.x + (grain.x - 0.5) * 0.30 - 0.18 * open);
  // From within a cave: up to the foot of its rock, or a strip of lawn lies along it.
  if (uOutside < 0.5 && k.b == 0) {
    ivec2 to = ivec2(step(0.5, fract(p - uGrid.xy))) * 2 - 1, most = ivec2(uGrid.zw) - 1;
    ivec3 by = ivec3(vec3(texelFetch(uCells, clamp(cell + ivec2(to.x, 0), ivec2(0), most), 0).b, texelFetch(uCells, clamp(cell + ivec2(0, to.y), ivec2(0), most), 0).b, texelFetch(uCells, clamp(cell + to, ivec2(0), most), 0).b) * 255.0 + 0.5);
    if (any(greaterThan(by, ivec3(2)))) soft = 1.0;
  }
  vec4 q = vec4(much * soft * dry, none.yzw);
  if (e.x > 0.52) return q;
  // (Worn: the edge is not ruled.)
  float d = max(0.0, e.x + (grain.y - 0.5) * 0.035);
  float rim = max(0.0, e.w) * much * dry * uOutside;
  float s = 1.0 - smoothstep(0.0, 0.50, d);
  // The played land lies on top: its shadow falls on what is under it, and its edge catches a little light.
  // (Seen from far off, where the grey lets go, the shadow tells instead where the rooms end.)
  q.y = 1.0 - (0.60 + 0.55 * (${AFAR.deep} - uGreyDeep)) * s * s * soft * rim * (1.0 - 0.6 * uPale);
  float dot1 = length(dotIs * e.yz), dots = d / dot1, wide = min(${WIDE} * uLines.y, 0.16 / dot1);
  float line = smoothstep(0.0, 0.8, dots) * smoothstep(wide + 0.7, wide * 0.35, dots) * smoothstep(4.0, 12.0, 1.0 / (dot1 * uLines.y));
  q.z = line * rim * mix(0.125, 0.08, uPale) * (0.55 + 0.9 * grain.x);
  return q;
}
// c: the ground as the screen has it; g: greyOf. (Muted water has the colour of steel, for it is still.)
vec3 greyLand(vec3 c, vec4 g) {
  if (g.w > 0.0) c = mix(c, dulled(c, 1.0) * vec3(0.90, 1.02, 1.15), g.w);
  return dulled(c, g.x) * g.y + g.z * vec3(1.03, 1.0, 0.92);
}
`;

/** How much the grey takes of a colour at `scale` px a room: even to the eye as one zooms, which goes by shares. */
export function greyDeep(scale: number): number {
  const t = Math.min(1, Math.max(0, Math.log(AFAR.from / scale) / Math.log(AFAR.from / AFAR.to)));
  return AFAR.deep * (1 - AFAR.half * t * t * (3 - 2 * t));
}

/** `snow`: how much of it lies; `scale`: CSS px a room; `share`: what a place takes of it (areas/place.ts). The switch, on its way (0..1), for what stands in the land and for its ground. */
export function setGrey(p: Program, much: number, light: Readonly<Light>, snow: number, scale: number, share = 1): Program {
  const dark = pale(light);
  const by = (day: number, night: number): number => day + (night - day) * dark;
  p.set('uGrey', much).set('uGreyDeep', greyDeep(scale) * share);
  // (In snow a cool grey: a warm one looks like dirt.)
  p.set('uGreyTint', 1 - 0.07 * snow, 1, 0.975 + 0.125 * snow);
  // By day: less of light and dark, and a step darker; what is pale (sand, snow) many steps, so that the grey is always the quieter of the two. At night: darker than any room.
  p.set('uGreyGround', by(0.088, 0), by(0.64, 0.56), by(-0.34, 0));
  // What stands there has no black in it, it would look burnt; a dark wood is trees, not a hole.
  return p.set('uGreyThing', by(0.095, 0), by(0.50, 0.56), by(0.150, 0), by(0.17, 0.56));
}
/** `f.grey`, softly: what it is now after `was`. */
export function greyNow(was: number, f: Pick<Frame, 'grey' | 'dt' | 'still'>): number {
  const to = f.grey ? 1 : 0;
  const step = f.still ? 1 : f.dt / TURNS;
  return Math.abs(to - was) <= step ? to : was + Math.sign(to - was) * step;
}
/** It comes or goes in so many seconds. */
const TURNS = 0.5;
