// The ground of the landscape, painted once by the graphics card and then only
// looked at: its heights with ridges, banks and crags (GROUND: height, slope,
// openness; FINE texels a room) and its colours (PAINT: colour as square
// roots, alpha: water; 2 x FINE a room, with mipmaps). In tiles, so that the
// text's own picture never waits long for the card.

import { RIFT_BIT, markRifts } from './rift';
import { type GL, Program, texture, textureSlowly } from '../gl';
import { HEIGHT_GLSL } from '../light';
import { cornerTexture, gridOf } from '../style';
import { placeOf } from '../areas';
import { throughOf } from '../gates';
import { edges } from './grey';
import { soilOf } from './soil';
import { type Slow, part, until } from '../slow';
import { flowOf, footOf } from './flow';
import { CHUNK, type Grown, chance, shutIn } from './grow';
import { SHUT } from './grey';
import { Has } from './dusk/ground';
import { hallCell, isHall } from './hall';
import { LAY } from './lay';
import { lookOf, shineOf } from './rock';
import { MARK, perils, stirring } from './peril';
import { PATCH } from './rank';
import { ODD, atRandom, rankOf, roadTo } from './roads';
import { wadeOf } from './shoal';
import { KEEP_GLSL, WHOLE_GLSL, keptDry } from './shore';
import { SHORE } from './wet';
import { CAVE, NEXT, OUTSIDE, SIDE, T, type World, inRock, isWet } from '../world';

export const FINE = 4;
const TILE = 20;
/** Tiles at a go. */
const GO = 2;
const SLOW_MS = 12;
/** Further than this from a room all is mist. */
const SEEN = 20;

/** The natural ground's classes in a shader. */
const LAND_CLASS: Readonly<Record<number, number>> = { [T.FIELD]: 0, [T.BRUSH]: 1, [T.FOREST]: 2, [T.HILLS]: 3, [T.MOUNTAINS]: 4 };

/** Value noise and sums of it, the same everywhere. */
export const NOISE_GLSL = /* glsl */ `
float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
vec2 hash2(vec2 p) { return vec2(hash(p), hash(p + 71.7)); }
float noise(vec2 p) {
  vec2 i = floor(p), f = p - i;
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.7; a *= 0.5; }
  return s / 0.97;
}
float ridges(vec2 p) {
  float s = 0.0, a = 0.5, w = 1.0;
  for (int i = 0; i < 5; i++) {
    float n = 1.0 - abs(noise(p) * 2.0 - 1.0);
    n *= n * w; w = clamp(n * 1.7, 0.0, 1.0);
    s += n * a; p = mat2(1.6, 1.2, -1.2, 1.6) * p + 9.1; a *= 0.5;
  }
  return s;
}
`;

export const GROUND_GLSL = /* glsl */ `
uniform sampler2D uCells, uSides, uFar;
uniform float uSunk; // so far from the rooms the land begins to go down
${HEIGHT_GLSL}
${NOISE_GLSL}
// w: field, brush, forest, hills, mountains, town, water, shallow, roofed
// marsh: of what is wet or low there (lay.ts)
struct Land { float w[9]; float rock; float marsh; };
ivec4 cellAt(ivec2 c) { return ivec4(texelFetch(uCells, clamp(c, ivec2(0), ivec2(uGrid.zw) - 1), 0) * 255.0 + 0.5); }
vec4 bs(float f) { float g = 1.0 - f; return vec4(g*g*g, 3.0*f*f*f - 6.0*f*f + 4.0, 3.0*g*g*g - 6.0*g*g + 4.0, f*f*f) / 6.0; }
// Water with a shore: none in the rock, and no marsh.
bool wetKind(ivec4 k) { return k.r >= 7 && k.r <= 10 && k.b != 3 && k.b != 5 && !(k.r == 7 && k.b < 2 && ((k.a >> 4) & 7) == 1); }
Land landAt(vec2 p) {
  Land l;
  // (Summed in vectors: no place of an array is written by a number worked out, see loops.ts.)
  vec4 lo = vec4(0.0), hi = vec4(0.0); // field, brush, forest, hills; mountains, town, water, shallow
  l.rock = 0.0; l.marsh = 0.0;
  vec2 warp = vec2(fbm(p * 1.3), fbm(p * 1.3 + 40.0)) - 0.5;
  vec2 u = p - uGrid.xy + warp * 0.50 - 0.5;
  ivec2 c = ivec2(floor(u));
  vec2 f = u - vec2(c);
  // (Each room keeps its own square, with soft borders.)
  f = clamp((f - 0.5) * 1.75 + 0.5, 0.0, 1.0);
  vec4 wx = bs(f.x), wy = bs(f.y);
  float wet = 0.0;
  for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) {
    ivec4 k = cellAt(c + ivec2(i - 1, j - 1));
    float w = wx[i] * wy[j];
    if (k.r >= 7 && k.r <= 10 && k.b != 3 && k.b != 5) { hi += k.r == 7 ? vec4(0.0, 0.0, 0.0, w) : vec4(0.0, 0.0, w, 0.0); wet += w; }
    if (k.b == 3) l.rock += w;
    if (k.b < 2 && ((k.a >> 4) & 7) == 1) l.marsh += w;
    // (A deep pool in a marsh is no marsh.)
    if (k.r == 8 || k.r == 9) l.marsh -= 2.0 * w;
    float s = w * w * w;
    if (k.r == 2) hi.y += s;
    else if (k.b == 2) hi.y += s * 0.4;
    else {
      ivec4 g = ivec4(k.g & 7);
      lo += s * vec4(equal(g, ivec4(0, 1, 2, 3)));
      hi += s * vec4(equal(g, ivec4(4, 5, 6, 7)));
    }
  }
  // Water has a shore of its own, that bends more than the rooms' borders do (wet.ts, shore.ts), and a marsh is no water.
  ivec2 ca = ivec2(floor(p - uGrid.xy));
  if (wet > 0.0) {
    hi.zw = vec2(0.0); wet = 0.0;
    u = p - uGrid.xy + (vec2(noise(p * 0.62 + 3.0), noise(p * 0.62 + 43.0)) - 0.5) * ${SHORE.bend.toFixed(2)} + (vec2(noise(p * 1.9 + 13.0), noise(p * 1.9 + 53.0)) - 0.5) * ${SHORE.curl.toFixed(2)} - 0.5;
    c = ivec2(floor(u));
    f = u - vec2(c);
    wx = bs(f.x), wy = bs(f.y);
    for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) {
      ivec4 k = cellAt(c + ivec2(i - 1, j - 1));
      if (!wetKind(k)) continue;
      float w = wx[i] * wy[j];
      hi += k.r == 7 ? vec4(0.0, 0.0, 0.0, w) : vec4(0.0, 0.0, w, 0.0);
      wet += w;
    }
    // (A room keeps its middle, wet or dry; and from one room in the water to the next it is water all the way.)
    ivec4 k = cellAt(ca);
    vec2 q = p - uGrid.xy - vec2(ca) - 0.5;
    bool own = k.b != 0 && wetKind(k);
    float away = length(q);
    if (own && wetKind(cellAt(ca + ivec2(q.x < 0.0 ? -1 : 1, 0)))) away = min(away, abs(q.y));
    if (own && wetKind(cellAt(ca + ivec2(0, q.y < 0.0 ? -1 : 1)))) away = min(away, abs(q.x));
    float far = smoothstep(${SHORE.mine[0].toFixed(2)}, ${SHORE.mine[1].toFixed(2)}, away), all = wet + (noise(p * 1.9 + 71.0) - ${SHORE.lean.toFixed(2)}) * ${SHORE.spit.toFixed(2)} * far;
    if (k.b != 0) all = own ? max(all, 0.62 - 0.5 * far) : all * (0.45 + 0.55 * far);
    hi.zw *= max(all, 0.0) / max(wet, 1e-4);
    wet = max(all, 0.0);
  }
  float sum = max(lo.x + lo.y + lo.z + lo.w + hi.x + hi.y, 1e-6);
  lo /= sum; hi.xy /= sum;
  l.w[0] = lo.x; l.w[1] = lo.y; l.w[2] = lo.z; l.w[3] = lo.w; l.w[4] = hi.x; l.w[5] = hi.y; l.w[6] = hi.z; l.w[7] = hi.w; l.w[8] = 0.0;
  // Where one walks beside water the ground stays above it (shore.ts 'keptDry').
  vec2 a = p - uGrid.xy;
  if (wet > 0.0 && cellAt(ca).b == 1) {
    ivec4 s = ivec4(texelFetch(uSides, ca, 0) * 255.0 + 0.5);
    if ((s.r & 128) != 0) {
      vec2 q = a - vec2(ca) - 0.5;
      float away = length(q);
      if ((s.r & 64) != 0 && q.y > 0.0) away = min(away, abs(q.x));
      if ((s.g & 64) != 0 && q.y < 0.0) away = min(away, abs(q.x));
      if ((s.b & 64) != 0 && q.x > 0.0) away = min(away, abs(q.y));
      if ((s.a & 64) != 0 && q.x < 0.0) away = min(away, abs(q.y));
      if ((s.g & 128) != 0) away = min(away, ${WHOLE_GLSL});
      float left = ${KEEP_GLSL};
      l.w[6] *= left; l.w[7] *= left;
    }
  }
  return l;
}
float farAt(vec2 p) { return texture(uFar, (p - uGrid.xy) / uGrid.zw).r * 32.0; }
// How near a side that lets nobody through is (0 far, 1 on it), between two rooms under the sky.
float wallNear(vec2 p, float wide) {
  vec2 u = p - uGrid.xy;
  ivec2 c = ivec2(floor(u));
  ivec4 k = cellAt(c);
  if (k.b != 1) return 0.0;
  ivec4 s = ivec4(texelFetch(uSides, c, 0) * 255.0 + 0.5) & 47;
  vec2 f = u - vec2(c);
  float d = 9.0;
  if (s.r == 8) d = min(d, 1.0 - f.y);
  if (s.g == 8) d = min(d, f.y);
  if (s.b == 8) d = min(d, 1.0 - f.x);
  if (s.a == 8) d = min(d, f.x);
  return 1.0 - smoothstep(0.0, wide, d);
}
float waterAt(Land l, vec2 p) { return smoothstep(${SHORE.from.toFixed(2)}, ${SHORE.to.toFixed(2)}, l.w[6] + l.w[7] + (noise(p * 5.0) - 0.5) * 0.03); }
// The great form of the land, that no room knows of: ridges and combes that reach over many rooms. How high; the light comes from the north-west.
float backs(vec2 p) {
  vec2 q = p + (vec2(noise(p * 0.21 + 5.0), noise(p * 0.21 + 25.0)) - 0.5) * 4.0;
  float r = 1.0 - abs(noise(q * 0.13 + 61.0) * 2.0 - 1.0), s = 1.0 - abs(noise(q * 0.31 + 17.0) * 2.0 - 1.0);
  return 2.6 * noise(p * 0.10 + 33.0) + 1.5 * r * r + 0.75 * s * s * (0.4 + r) + 0.25 * noise(q * 0.9);
}
uniform float uWild; // how much of them the place has
float rounded(float n, float soft) { n = n * 2.0 - 1.0; return clamp(1.0 + soft - sqrt(n * n + soft * soft) * (1.0 + soft * 0.35), 0.0, 1.0); }
// Hills nobody has mapped, 0..1 and some: long backs with spurs that run down from them. (Each noise is turned another way: none lies along the map's squares, or the hills would.)
float wilds(vec2 p) {
  vec2 q = mat2(0.79, 0.61, -0.61, 0.79) * p, o = mat2(0.34, 0.94, -0.94, 0.34) * p;
  q += (vec2(noise(o * 0.52 + 5.0), noise(o * 0.52 + 25.0)) - 0.5) * 2.6;
  // (Round backs: a ridge that came to an edge was drawn as a black crack by its own shade.)
  float a = rounded(noise(q * vec2(0.36, 0.28) + 61.0), 0.34), b = rounded(noise(o * 0.80 + 0.35 * q + 17.0), 0.38);
  a *= a;
  return a * (0.80 + 0.42 * b) + 0.12 * b;
}
float groundAt(vec2 p, Land l) {
  float d = farAt(p);
  float off = smoothstep(0.2, 5.0, d);
  float h = heightAt(p);
  float r = ridges(p * 0.17 + 5.0);
  float r2 = ridges(p * 0.55);
  float mtn = l.w[4], hill = l.w[3];
  h += mtn * mix(0.42 * (r2 - 0.35), min(d, 9.0) * 0.30 * (0.40 + 0.9 * r) + 0.7 * (r2 - 0.3), off);
  h += hill * mix(0.16, 0.9, off) * (fbm(p * 0.45) - 0.45) * 1.6;
  h += (l.w[0] + l.w[1] + l.w[2]) * (fbm(p * 0.7) - 0.5) * mix(0.10, 0.5, off);
  // (Low: their height is painted, by light. As high as they looked they threw hard black shadows on one another. And never so steep at the rooms' edge that it stands in front of one.)
  if (d > 0.3 && l.w[6] + l.w[7] < 0.2) h += min(0.72 * smoothstep(0.3, 3.4, d), 0.55 * (d - 0.3)) * (0.75 + 0.50 * hill + 0.9 * mtn) * wilds(p) * uWild * (1.0 - 5.0 * (l.w[6] + l.w[7]));
  float crag = wallNear(p + (vec2(noise(p * 4.0), noise(p * 4.0 + 9.0)) - 0.5) * 0.16, 0.25);
  if (cellAt(ivec2(floor(p - uGrid.xy))).b != 3) h += 0.3 * smoothstep(0.06, 0.42, l.rock) * (0.8 + 0.5 * noise(p * 3.0)); // earth and rock heaped round a cave
  h += crag * (mtn * 0.30 + hill * 0.14) * (0.45 + 0.9 * noise(p * 6.0));
  float wet = l.w[6] + l.w[7];
  h -= 0.2 * smoothstep(0.1, 0.42, wet) * (1.0 - 0.6 * min(1.0, l.marsh * 1.5)); // (a marsh is no hollow)
  // Where nobody has been the land goes down under the mist, mountains by their own foot.
  float sink = smoothstep(uSunk, uSunk + 10.5, d + (r - 0.4) * 5.0);
  return mix(h, -0.6, sink * step(3.0, d));
}
`;

const QUAD = /* glsl */ `#version 300 es
uniform vec4 uTile; // x, y, side in rooms (x, y)
uniform vec4 uGrid;
out vec2 vP;
void main() {
  vec2 a = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vP = uTile.xy + a * uTile.zw;
  gl_Position = vec4((vP - uGrid.xy) / uGrid.zw * 2.0 - 1.0, 0.0, 1.0);
}`;

const HEIGHTS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vP;
${GROUND_GLSL}
out vec4 o;
void main() {
  // (Land without rooms is one large soft form: its small creases would be black cracks.)
  float wild_ = smoothstep(0.5, 1.6, farAt(vP)), e = mix(0.12, 0.80, wild_);
  // (In a loop: written out three times it is three times as large, and the driver is at it a second longer before the first picture.)
  float h, x, y;
  for (int i = 0; i < 3; i++) {
    vec2 p = vP + vec2(i == 1 ? e : 0.0, i == 2 ? e : 0.0);
    float is = groundAt(p, landAt(p));
    if (i == 0) h = is; else if (i == 1) x = is; else y = is;
  }
  // Openness: how much higher the land around is.
  float a = 0.0;
  for (int i = 0; i < 8; i++) {
    float t = float(i) * 0.7854 + 0.3;
    vec2 q = vP + vec2(cos(t), sin(t)) * (i % 2 == 0 ? 0.45 : 1.3);
    a += clamp((heightAt(q) - heightAt(vP)) * (i % 2 == 0 ? 1.6 : 0.7), -0.3, 1.0);
  }
  o = vec4(h, (h - x) / e, (h - y) / e, clamp(1.0 - a * 0.22, 0.35, 1.0));
}`;

/** What lies over a room, as the cells' blue has it: 1: the sky, 2: a house, 3: the rock (a cave, a hall), 5: the rock, and earth on that. */
export const coverOf = (o: World, r: number): number => (o.earth[r] ? 5 : 1 + Math.min(CAVE, o.inside[r]!));
/** Those that are in the rock. */
export const ROCKS = [3, 5] as const;
/** What a cell of the ground may have, bit by bit (DEEP: a lake, a hall or a hole in the rock: for what is rock itself; LAND: it is no rock); and what that comes to (`Has`). */
export const WILD = { WATER: 1, MARSH: 2, ROCK: 4, ODD: 8, GROWN: 16, DEEP: 32, FALL: 64, LAND: 128, FIELD: 256 } as const;
export const hasOf = (bits: number): Has =>
  bits & WILD.ROCK
    ? bits & ~(WILD.ROCK | WILD.GROWN | WILD.LAND) ? Has.ALL : bits & WILD.LAND ? Has.ROCK : Has.CAVE
    : bits & WILD.ODD
      ? bits & (WILD.WATER | WILD.MARSH | WILD.FALL) ? Has.ALL : Has.BROKEN
      : bits & WILD.FALL ? Has.FALL : bits & WILD.MARSH ? (bits & WILD.WATER ? Has.MARSH : Has.BOG) : bits & WILD.WATER ? Has.WATER : bits & WILD.GROWN ? Has.NOTHING : Has.BARE;
/** Pieces of the ground so many rooms wide, and what each has (WILD). */
export interface Wild { side: number; cols: number; bits: Uint16Array }
/**
 * By patch, by its quarters and by room. Of each cell what it is itself (`here`) and what reaches into those beside it (`about`): a shore is not the room's
 * square (`landAt`), nor is a marsh's, a lake's in the rock or a hole's in its floor.
 */
export function wildOf(w: number, h: number, here: (cell: number) => number, about: (cell: number) => number): Wild[] {
  const at = (side: number): Wild => {
    const [cols, rows] = [w, h].map((n) => (Math.ceil(n / CHUNK) * CHUNK) / side) as [number, number];
    return { side, cols, bits: new Uint16Array(cols * rows) };
  };
  const one = at(1), all = [PATCH, PATCH / 2].map(at);
  // (Past the map's end the ground is as its last room.)
  for (let i = 0; i < one.bits.length; i++) if (i % one.cols >= w || i >= h * one.cols) one.bits[i] = WILD.ODD | WILD.WATER | WILD.LAND;
  for (let c = 0; c < w * h; c++) {
    const [x, y] = [c % w, Math.floor(c / w)];
    const own = here(c);
    one.bits[y * one.cols + x]! |= own & WILD.ROCK ? own : own | WILD.LAND;
    const bits = about(c);
    if (bits) for (let v = Math.max(0, y - 1); v <= Math.min(h - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(w - 1, x + 1); u++) one.bits[v * one.cols + u]! |= bits;
  }
  for (const m of all) for (let i = 0; i < one.bits.length; i++) if (one.bits[i]) m.bits[Math.floor(Math.floor(i / one.cols) / m.side) * m.cols + Math.floor((i % one.cols) / m.side)]! |= one.bits[i]!;
  return [...all, one];
}
/** The pieces to draw patches in, by what they have: a patch that is not one thing in quarters or, near by, in its rooms, so that no more of the ground than has to is drawn by a large program. `grown`: whether it matters that something is strewn on it. */
export function piecesOf(wild: readonly Wild[], patches: readonly number[], near: boolean, grown: 0 | 1 | 2 = 2): Map<Has, { side: number; at: number[] }[]> {
  const [whole, fine] = [wild[0]!, wild[near ? 2 : 1]!], n = whole.side / fine.side;
  const what = (bits: number): Has => hasOf(((grown === 0 || (grown > 1 && bits & WILD.FIELD) ? WILD.GROWN : 0) | bits) & ~WILD.FIELD);
  const out = new Map<Has, { side: number; at: number[] }[]>();
  const give = (has: Has, k: 0 | 1, x: number, y: number): void => {
    let l = out.get(has);
    if (!l) out.set(has, (l = [{ side: whole.side, at: [] }, { side: fine.side, at: [] }]));
    l[k]!.at.push(x, y);
  };
  for (const c of patches) {
    const [x, y] = [c % whole.cols, Math.floor(c / whole.cols)], all = what(whole.bits[c]!);
    let same = true;
    for (let i = 0; same && all && i < n * n; i++) same = what(fine.bits[(y * n + Math.floor(i / n)) * fine.cols + x * n + (i % n)]!) === all;
    if (same) give(all, 0, x * whole.side, y * whole.side);
    else for (let i = 0; i < n * n; i++) {
      const [u, v] = [x * n + (i % n), y * n + Math.floor(i / n)];
      give(what(fine.bits[v * fine.cols + u]!), 1, u * fine.side, v * fine.side);
    }
  }
  return out;
}

/** Of every cell in the rock how much of the day comes in there: all at a mouth, and less with every room farther in (0..255). */
export function daylight(o: World): Uint8Array {
  const day = new Uint8Array(o.w * o.h);
  const step = [o.w, -o.w, 1, -1];
  let edge: number[] = [];
  const each = (c: number, f: (to: number, r: number) => void): void => {
    const r = o.room[c]!;
    for (let d = 0; d < 4; d++) {
      const to = o.room[c + step[d]!] ?? -1;
      if (to >= 0 && (o.side[r * 4 + d]! & 7) !== SIDE.WALL) f(c + step[d]!, to);
    }
  };
  for (let c = 0; c < day.length; c++) {
    const r = o.room[c]!;
    if (r >= 0 && inRock(o.inside[r]!)) each(c, (_, to) => { if (o.inside[to] === OUTSIDE && !day[c]) day[c] = 255, edge.push(c); });
  }
  for (const much of [140, 64, 22]) {
    const next: number[] = [];
    for (const c of edge) each(c, (q, to) => { if (inRock(o.inside[to]!) && !day[q]) day[q] = much, next.push(q); });
    edge = next;
  }
  return day;
}

/** What of each cell the shaders look up, as numbers. */
export interface Cells { cells: Uint8Array; sides: Uint8Array; wide: Uint8Array; flow: Uint8Array; soil: Uint8Array[]; waters: Uint8Array; wild: Wild[] }
export function* cellsOf(o: World, grown: Grown): Slow<Cells> {
  const n = o.w * o.h;
  const { map } = o;
  const cells = new Uint8Array(n * 4);
  const sides = new Uint8Array(n * 4);
  const far = new Uint8Array(n);
  const mortal = perils(o);
  const place = placeOf(map);
  yield;
  const corners = edges(o, sides, (r) => grown.over(r));
  yield;
  const natural = (c: number): number => LAND_CLASS[o.kind[c]!] ?? -1;
  for (let c = 0; c < n; c++) {
    if (c % 2048 === 0) yield;
    const r = o.room[c]!;
    const t = o.kind[c]!;
    let g = natural(c);
    if (g < 0) {
      // Under a road, a river, a house: what lies around.
      const count = [0.1, 0, 0, 0, 0];
      const x = c % o.w;
      for (let j = -2; j <= 2; j++) {
        for (let i = -2; i <= 2; i++) {
          const q = c + j * o.w + i;
          if (q < 0 || q >= n || x + i < 0 || x + i >= o.w) continue;
          const k = natural(q);
          if (k >= 0) count[k]! += Math.abs(i) + Math.abs(j) < 2 ? 2 : 1;
        }
      }
      g = count.indexOf(Math.max(...count));
      if (r >= 0 && inRock(o.inside[r]!) && !o.earth[r]) g = count[4]! + count[3]! > count[0]! ? 4 : g;
    }
    // (The river goes on under a bridge, a pier and a ferry.)
    const over = grown.over(r);
    // (Shoals that no room is in, and none one wades beside them, would be a ghost out in the sea.)
    const ghost = r < 0 && t === T.SHALLOW && ![1, -1, o.w, -o.w, o.w + 1, o.w - 1, 1 - o.w, -1 - o.w].some((s) => (o.room[c + s] ?? -1) >= 0 && o.kind[c + s] === T.SHALLOW);
    cells[c * 4] = over || ghost ? T.WATER : t;
    cells[c * 4 + 1] = r >= 0 && !over && inRock(o.inside[r]!) ? g | (lookOf(o, r) << 3) : r >= 0 && !over && o.inside[r] === OUTSIDE ? g | ((place?.marks?.(o, r) ?? 0) << 3) : g; // in the rock: which (rock.ts); under the sky: a place's own mark
    // 0: no room, 1: under the sky, 2: a house, 3: a cave or a hall, 5: one that earth lies over.
    // (A hobbit's hole made as a house is one.)
    const hole = r >= 0 && grown.hole(r);
    cells[c * 4 + 2] = hole ? 2 : r < 0 ? 0 : over ? 1 : coverOf(o, r);
    // (Under the sky and where no room is: the corners of the grey land's edge, grey.ts.)
    cells[c * 4 + 3] = hole ? 1 : r < 0 || (o.inside[r] === OUTSIDE && !over) ? corners[c]! : over ? 0 : perils(o)[r]! || (isHall(o, r) ? hallCell(o, r, chance(map.x[r]!, map.y[r]!, 78)) : o.inside[r] === CAVE ? shineOf(o, r) : grown.small(r) ? 1 : 0); // what kills (peril.ts), a hall, a small house
    if (cells[c * 4 + 2]! < 2) cells[c * 4 + 3]! |= grown.lay[c]! << 4;
    // (Closed in by rooms all round: nobody walks there, though they walk on every side of it.)
    if (r < 0 && shutIn(o, c)) cells[c * 4 + 3]! |= SHUT;
    // (Water without a room that runs all the same: ground.ts.)
    if (r < 0 && isWet(t) && place?.stream?.(o, o.x0 + (c % o.w), o.y0 + Math.floor(c / o.w))) cells[c * 4 + 3] = (cells[c * 4 + 3]! & 15) | 32;
    far[c] = Math.min(255, o.dist[c]! * 8);
    if (r < 0) continue;
    if (over) continue;
    const dry = keptDry(o, r, grown.over);
    const rank = rankOf(map, r);
    for (let d = 0; d < 4; d++) {
      const s = o.side[r * 4 + d]!;
      const q = c + [o.w, -o.w, 1, -1][d]!;
      const to = o.room[q] ?? -1;
      // 8: nobody comes through to the room beside. 32: a road goes on. 64: it stays above the water beside; 128: so does the middle (N), and nearly all of it (S); its road's rank (E, W: roads.ts).
      const wall = (s & 7) === SIDE.WALL && to >= 0 && o.inside[to] === OUTSIDE && !(o.side[to * 4 + (d ^ 1)]! & NEXT);
      sides[c * 4 + d] = (atRandom(map, r, d) ? ODD : s & 7) | (wall ? 8 : 0) | (roadTo(o, r, d) ? 32 : 0) | (dry >> d & 1 ? 64 : 0) | (d === 0 && dry ? 128 : 0) | (d === 1 && dry & 32 ? 128 : 0) | (d > 1 && rank >> (d - 2) & 1 ? 128 : 0);
    }
  }
  // Between two gates the road goes on, as over a room of its own.
  for (const { x, y, d, from, to } of throughOf(map)) {
    const c = (y - o.y0) * o.w + x - o.x0;
    if (o.room[c] !== -1) continue;
    cells.set([T.ROAD, cells[c * 4 + 1]! & 7, 1, 0], c * 4);
    far[c] = 0;
    sides.set([0, 1, 2, 3].map((k) => (k >> 1 === d >> 1 ? SIDE.OPEN | 32 : SIDE.OPEN)), c * 4);
    for (const [r, k] of [[from, d ? 2 : 0], [to, d ? 3 : 1]] as const) {
      const i = ((map.y[r]! - o.y0) * o.w + map.x[r]! - o.x0) * 4 + k;
      sides[i] = (sides[i]! & ~15) | SIDE.OPEN | 32;
    }
  }
  markRifts(o, sides);
  // (Where a way leads at random mist lies on both sides of the edge.)
  const odd = new Set<number>();
  for (let c = 0; c < n; c++) if (o.room[c]! >= 0 && cells[c * 4 + 2] !== 0) for (let d = 0; d < 4; d++) if ((sides[c * 4 + d]! & 7) === ODD) odd.add(c), odd.add(c + [o.w, -o.w, 1, -1][d]!);
  // (On water no crop grows: there the same bits say what falls into it.)
  for (const f of grown.falls) for (const [c, bits] of footOf(o, f)) if (cells[c * 4 + 2]! < 2) cells[c * 4 + 3] = (cells[c * 4 + 3]! & 15) | (bits << 4);
  const { sheets } = yield* soilOf(o);
  const { data: fl, deep } = yield* flowOf(o);
  const pours = (c: number): boolean => !!place?.poured && o.room[c]! < 0 && place.poured(o, o.x0 + (c % o.w), o.y0 + Math.floor(c / o.w));
  if (place?.poured) for (let c = 0; c < n; c++) if (pours(c)) fl.set([128, 128, 0, 204], c * 4);
  const wide = new Uint8Array(n * 4);
  const wade = yield* wadeOf(o, grown.over);
  const marsh = yield* wadeOf(o, grown.over, (c) => grown.lay[c] === LAY.MARSH);
  const day = daylight(o);
  yield;
  // (Lava goes slowly, as what stands does.)
  const waters = new Uint8Array(n);
  for (let c = 0; c < n; c++) {
    if (c % 32768 === 0) yield;
    waters[c] = o.room[c]! >= 0 && stirring(mortal[o.room[c]!]!) ? 2 : !isWet(o.kind[c]!) ? 0 : fl[c * 4 + 3]! > 110 ? 2 : 1;
    wide[c * 4] = far[c]!;
    wide[c * 4 + 1] = o.room[c]! >= 0 && inRock(o.inside[o.room[c]!]!) && !grown.over(o.room[c]!) ? day[c]! : deep[c]!;
    wide[c * 4 + 2] = wade[c]!;
    wide[c * 4 + 3] = marsh[c]!;
  }
  yield;
  const inTheRock = (c: number): boolean => (ROCKS as readonly number[]).includes(cells[c * 4 + 2]!);
  const wild = wildOf(o.w, o.h, (c) => (sides[c * 4]! & RIFT_BIT || odd.has(c) ? WILD.ODD : 0) | (inTheRock(c) ? WILD.ROCK : 0), (c) => {
    const [k, b, a] = [cells[c * 4]!, cells[c * 4 + 2]!, cells[c * 4 + 3]!], wet = isWet(k);
    // (A lake's paint goes over the edge of the rock.)
    if (inTheRock(c)) return (wet || a >= MARK ? WILD.DEEP : 0) | (wet ? WILD.WATER : 0);
    // (What grows, as the shader's growsOn says it.)
    // (Out over the rooms' edge too, but no farther: ground.ts.)
    const grows = b < 2 && far[c]! < 16 && k !== 2 && !(k >= 7 && k <= 10) && !(a >> 4 & 7) && (cells[c * 4 + 1]! & 7) !== 2;
    const bog = b < 2 && k === 7 && (a >> 4 & 7) === 1;
    return (grows ? (cells[c * 4 + 1]! & 7 ? WILD.GROWN : WILD.FIELD) : 0) | (bog ? WILD.MARSH : wet || pours(c) ? WILD.WATER : 0) | (wet && b < 2 && a >= 64 ? WILD.FALL | WILD.WATER : 0);
  });
  return { cells, sides, wide, flow: fl, soil: sheets, waters, wild };
}
function* cellTextures(gl: GL, o: World, of: Cells): Slow<{ cells: WebGLTexture; sides: WebGLTexture; far: WebGLTexture; flow: WebGLTexture; soil: WebGLTexture[]; waters: Uint8Array; wild: Wild[] }> {
  const size = { w: o.w, h: o.h, type: gl.UNSIGNED_BYTE };
  const four = { ...size, inner: gl.RGBA8, format: gl.RGBA };
  const one = function* (data: Uint8Array, filter: number = gl.LINEAR): Slow<WebGLTexture> {
    const t = yield* textureSlowly(gl, { ...four, data, filter });
    yield;
    return t;
  };
  const cells = yield* one(of.cells, gl.NEAREST);
  const sides = yield* one(of.sides, gl.NEAREST);
  const soil: WebGLTexture[] = [];
  for (const data of of.soil) soil.push(yield* one(data));
  return { cells, sides, soil, waters: of.waters, wild: of.wild, far: yield* one(of.wide), flow: yield* one(of.flow) };
}

/** What paints the ground: its heights, then its colours (`paint`: dusk/paint.ts). */
export const painters = (gl: GL, paint: string): readonly [Program, Program] => [new Program(gl, 'heights', QUAD, HEIGHTS), new Program(gl, 'paint', QUAD, paint)];

export class Baked {
  corner!: WebGLTexture;
  cells!: WebGLTexture;
  sides!: WebGLTexture;
  far!: WebGLTexture;
  flow!: WebGLTexture;
  /** By cell: 1: water that runs, 2: that stands. */
  waters!: Uint8Array;
  /** What its pieces have. */
  wild!: Wild[];
  /** What the ground is like (soil.ts): only while it is painted. */
  private soil: WebGLTexture[] = [];
  ground!: WebGLTexture;
  paint!: WebGLTexture;
  private fbo: WebGLFramebuffer[] = [];
  private readonly vao: WebGLVertexArrayObject;
  private at = 0;
  /** The tiles that have land to see. */
  private readonly tiles: number[] = [];
  private readonly cols: number;

  constructor(private readonly gl: GL, private readonly o: World, private readonly progs: readonly [Program, Program]) {
    this.vao = gl.createVertexArray()!;
    this.cols = Math.ceil(o.w / TILE);
  }
  /** All of it: once it is through, it can be drawn with. */
  *bake(cells: Cells): Slow {
    const { gl, o } = this;
    this.corner = cornerTexture(gl, o);
    yield;
    Object.assign(this, yield* cellTextures(gl, o, cells));
    yield;
    const picture = (w: number, inner: number, type: number): WebGLTexture => {
      const t = texture(gl, { w: o.w * w, h: o.h * w, inner, format: gl.RGBA, type, data: null });
      const f = gl.createFramebuffer()!;
      this.fbo.push(f);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('this graphics card cannot draw the ground');
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.finish();
      return t;
    };
    this.ground = picture(FINE, gl.RGBA16F, gl.HALF_FLOAT);
    yield;
    this.paint = picture(FINE * 2, gl.RGBA8, gl.UNSIGNED_BYTE);
    yield;
    for (let i = 0; i < this.cols * Math.ceil(o.h / TILE); i++) {
      if (i % 32 === 0) yield;
      const [x, y] = [(i % this.cols) * TILE, Math.floor(i / this.cols) * TILE];
      let near = Infinity;
      for (let v = y; v < Math.min(o.h, y + TILE); v++) for (let u = x; u < Math.min(o.w, x + TILE); u++) near = Math.min(near, o.dist[v * o.w + u]!);
      if (near < SEEN) this.tiles.push(i);
    }
    part('waiting for paint');
    yield* until(() => this.progs.every((p) => p.done));
    part('painting');
    while (!this.step()) yield;
    for (const t of this.soil) gl.deleteTexture(t);
    this.soil = [];
    yield;
    gl.bindTexture(gl.TEXTURE_2D, this.paint);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.finish();
  }
  /** So many tiles at a time: one, when the card took long over the last. */
  private go = GO;
  /** Some tiles more; true: all is painted. */
  private step(): boolean {
    const { gl, o } = this;
    const from = performance.now();
    if (this.at >= this.tiles.length * 2) return true;
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.vao);
    for (let n = 0; n < this.go && this.at < this.tiles.length * 2; n++, this.at++) {
      const pass = this.at < this.tiles.length ? 0 : 1;
      const i = this.tiles[this.at % this.tiles.length]!;
      const k = FINE * (pass + 1);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo[pass]!);
      gl.viewport(0, 0, o.w * k, o.h * k);
      const x = (i % this.cols) * TILE;
      const y = Math.floor(i / this.cols) * TILE;
      const p = this.progs[pass]!.use();
      p.set('uTile', o.x0 + x, o.y0 + y, Math.min(TILE, o.w - x), Math.min(TILE, o.h - y)).set('uGrid', ...gridOf(o)).set('uSunk', placeOf(o.map)?.wide ?? 8).set('uBrim', placeOf(o.map)?.brim ?? 0).set('uWild', placeOf(o.map)?.lifts ?? 1);
      p.tex('uCorner', 0, this.corner).tex('uCells', 1, this.cells).tex('uSides', 2, this.sides).tex('uFar', 3, this.far);
      if (pass) p.tex('uGround', 4, this.ground).tex('uFlow', 9, this.flow), this.soil.forEach((t, k) => p.tex(`uSoil${k}`, 5 + k, t));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    // (Waited for, so that what it takes is known: the map's own pictures come between.)
    gl.finish();
    this.go = performance.now() - from > SLOW_MS ? 1 : GO;
    return this.at >= this.tiles.length * 2;
  }
  dispose(): void {
    const { gl } = this;
    for (const t of [this.corner, this.cells, this.sides, this.far, this.flow, this.ground, this.paint, ...this.soil]) if (t) gl.deleteTexture(t);
    for (const f of this.fbo) gl.deleteFramebuffer(f);
    gl.deleteVertexArray(this.vao);
  }
}
