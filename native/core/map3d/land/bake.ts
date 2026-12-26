// The ground of the landscape, painted once by the graphics card and then only
// looked at: its heights with ridges, banks and crags (GROUND: height, slope,
// openness; FINE texels a room) and its colours (PAINT: colour as square
// roots, alpha: water; 2 x FINE a room, with mipmaps). In tiles, so that the
// text's own picture never waits long for the card.

import { RIFT_BIT, markRifts } from './rift';
import { DIR_COUNT, EXIT_FLAG } from '../../../../src/map/model';
import { type GL, Program, texture } from '../gl';
import { HEIGHT_GLSL } from '../light';
import { cornerTexture, gridOf } from '../style';
import { edges } from './grey';
import { soilOf } from './soil';
import { type Slow, part, until } from '../slow';
import { flowOf, footOf } from './flow';
import { CHUNK, type Grown, chance } from './grow';
import { Has } from './dusk/ground';
import { hallCell, isHall } from './hall';
import { lookOf, shineOf } from './rock';
import { perils, stirring } from './peril';
import { PATCH } from './rank';
import { KEEP_GLSL, WHOLE_GLSL, keptDry } from './shore';
import { CAVE, NEXT, OUTSIDE, SIDE, T, type World, inRock, isWet } from '../world';

export const FINE = 4;
const TILE = 20;
/** Tiles at a go. */
const GO = 2;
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
${HEIGHT_GLSL}
${NOISE_GLSL}
// w: field, brush, forest, hills, mountains, town, water, shallow, roofed
// marsh: of what is wet or low there (lay.ts)
struct Land { float w[9]; float rock; float marsh; };
ivec4 cellAt(ivec2 c) { return ivec4(texelFetch(uCells, clamp(c, ivec2(0), ivec2(uGrid.zw) - 1), 0) * 255.0 + 0.5); }
vec4 bs(float f) { float g = 1.0 - f; return vec4(g*g*g, 3.0*f*f*f - 6.0*f*f + 4.0, 3.0*g*g*g - 6.0*g*g + 4.0, f*f*f) / 6.0; }
Land landAt(vec2 p) {
  Land l;
  // (Summed in vectors: no place of an array is written by a number worked out, see loops.ts.)
  vec4 lo = vec4(0.0), hi = vec4(0.0); // field, brush, forest, hills; mountains, town, water, shallow
  l.rock = 0.0; l.marsh = 0.0;
  vec2 warp = vec2(fbm(p * 1.3), fbm(p * 1.3 + 40.0)) - 0.5;
  vec2 u = p - uGrid.xy + warp * 0.85 - 0.5;
  ivec2 c = ivec2(floor(u));
  vec2 f = u - vec2(c);
  vec4 wx = bs(f.x), wy = bs(f.y);
  float wet = 0.0;
  for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) {
    ivec4 k = cellAt(c + ivec2(i - 1, j - 1));
    float w = wx[i] * wy[j];
    if (k.r >= 7 && k.r <= 10 && k.b != 3 && k.b != 5) { hi += k.r == 7 ? vec4(0.0, 0.0, 0.0, w) : vec4(0.0, 0.0, w, 0.0); wet += w; }
    if (k.b == 3) l.rock += w;
    if (k.b < 2 && ((k.a >> 4) & 7) == 1) l.marsh += w;
    float s = w * w * w;
    if (k.r == 2) hi.y += s;
    else if (k.b == 2) hi.y += s * 0.4;
    else {
      ivec4 g = ivec4(k.g & 7);
      lo += s * vec4(equal(g, ivec4(0, 1, 2, 3)));
      hi += s * vec4(equal(g, ivec4(4, 5, 6, 7)));
    }
  }
  float sum = max(lo.x + lo.y + lo.z + lo.w + hi.x + hi.y, 1e-6);
  lo /= sum; hi.xy /= sum;
  l.w[0] = lo.x; l.w[1] = lo.y; l.w[2] = lo.z; l.w[3] = lo.w; l.w[4] = hi.x; l.w[5] = hi.y; l.w[6] = hi.z; l.w[7] = hi.w; l.w[8] = 0.0;
  // Where one walks beside water the ground stays above it (shore.ts 'keptDry').
  vec2 a = p - uGrid.xy;
  ivec2 ca = ivec2(floor(a));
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
// A marsh is pools and winding channels, with moss and mud between: about half of it.
float poolsAt(vec2 p) {
  vec2 q = p + (vec2(noise(p * 2.3), noise(p * 2.3 + 31.0)) - 0.5) * 0.5;
  float channel = 1.0 - smoothstep(0.05, 0.10, abs(noise(q * 0.9 + 3.0) - 0.5));
  return max(channel, smoothstep(0.525, 0.575, fbm(q * 1.6 + 17.0)));
}
float waterAt(Land l, vec2 p) {
  float wet = l.w[6] + l.w[7], water = smoothstep(0.30, 0.46, wet + (noise(p * 5.0) - 0.5) * 0.05);
  return l.marsh > 0.02 && water > 0.0 ? water * mix(1.0, poolsAt(p), smoothstep(0.35, 0.65, l.marsh / max(wet, 0.05))) : water;
}
float groundAt(vec2 p, Land l) {
  float d = farAt(p);
  float off = smoothstep(0.2, 5.0, d);
  float h = heightAt(p);
  float r = ridges(p * 0.17 + 5.0);
  float r2 = ridges(p * 0.55);
  float mtn = l.w[4], hill = l.w[3];
  h += mtn * mix(0.42 * (r2 - 0.35), min(d, 12.0) * 0.42 * (0.25 + 1.3 * r) + 0.7 * (r2 - 0.3), off);
  h += hill * mix(0.16, 0.9, off) * (fbm(p * 0.45) - 0.45) * 1.6;
  h += (l.w[0] + l.w[1] + l.w[2]) * (fbm(p * 0.7) - 0.5) * mix(0.10, 0.5, off);
  float crag = wallNear(p + (vec2(noise(p * 4.0), noise(p * 4.0 + 9.0)) - 0.5) * 0.16, 0.25);
  if (cellAt(ivec2(floor(p - uGrid.xy))).b != 3) h += 0.3 * smoothstep(0.06, 0.42, l.rock) * (0.8 + 0.5 * noise(p * 3.0)); // earth and rock heaped round a cave
  h += crag * (mtn * 0.5 + hill * 0.2) * (0.45 + 0.9 * noise(p * 6.0));
  float wet = l.w[6] + l.w[7];
  h -= 0.2 * smoothstep(0.1, 0.42, wet) * (1.0 - 0.6 * min(1.0, l.marsh * 1.5)); // (a marsh is no hollow)
  // Where nobody has been the land goes down under the mist, mountains by their own foot.
  float sink = smoothstep(8.0, 18.5, d + (r - 0.4) * 5.0);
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
  const float e = 0.12;
  Land l = landAt(vP);
  float h = groundAt(vP, l);
  float x = groundAt(vP + vec2(e, 0.0), landAt(vP + vec2(e, 0.0)));
  float y = groundAt(vP + vec2(0.0, e), landAt(vP + vec2(0.0, e)));
  // Openness: how much higher the land around is.
  float a = 0.0;
  for (int i = 0; i < 8; i++) {
    float t = float(i) * 0.7854 + 0.3;
    vec2 q = vP + vec2(cos(t), sin(t)) * (i % 2 == 0 ? 0.45 : 1.3);
    a += clamp((heightAt(q) - heightAt(vP)) * (i % 2 == 0 ? 1.6 : 0.7), -0.3, 1.0);
  }
  o = vec4(h, (h - x) / e, (h - y) / e, clamp(1.0 - a * 0.22, 0.35, 1.0));
}`;

const PAINT = /* glsl */ `#version 300 es
precision highp float;
in vec2 vP;
${GROUND_GLSL}
uniform highp sampler2D uGround;
out vec4 o;

float seg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }

void main() {
  vec2 p = vP;
  Land l = landAt(p);
  vec4 g = texture(uGround, (p - uGrid.xy) / uGrid.zw);
  float steep = length(g.yz);
  float n1 = fbm(p * 0.35), n2 = fbm(p * 1.7 + 11.0), n3 = fbm(p * 6.0 + 3.0), n4 = noise(p * 26.0);
  float d = farAt(p);

  // Grass, from fresh in the lows to dry on the heights, with flowers in some places.
  vec3 grass = mix(vec3(0.066, 0.098, 0.030), vec3(0.150, 0.155, 0.058), smoothstep(0.3, 0.72, n1 * 0.6 + n2 * 0.45));
  grass = mix(grass, vec3(0.200, 0.170, 0.080), 0.6 * smoothstep(0.55, 0.8, n2));
  grass *= 0.8 + 0.4 * n3;
  vec3 brush = mix(vec3(0.115, 0.125, 0.045), vec3(0.195, 0.165, 0.07), n2) * (0.7 + 0.6 * n3);
  vec3 floor_ = mix(vec3(0.035, 0.055, 0.018), vec3(0.085, 0.07, 0.032), smoothstep(0.35, 0.7, n2)) * (0.7 + 0.6 * n3);
  vec3 heath = mix(vec3(0.165, 0.155, 0.055), vec3(0.235, 0.185, 0.095), n2) * (0.75 + 0.5 * n3);
  // Rock with layers that lean.
  float strata = noise(vec2(g.x * 7.0 + n2 * 3.0, n1 * 6.0));
  vec3 rock = mix(vec3(0.105, 0.102, 0.105), vec3(0.235, 0.215, 0.195), strata * 0.65 + n3 * 0.35);
  rock = mix(rock, vec3(0.17, 0.135, 0.1), 0.35 * smoothstep(0.5, 0.75, n1));
  float bare = smoothstep(0.45, 1.0, steep + (n3 - 0.5) * 0.7);
  vec3 c = grass * l.w[0] + brush * l.w[1] + floor_ * l.w[2] + mix(heath, rock, bare * 0.8) * l.w[3];
  vec3 alp = mix(rock, heath * 0.85, 0.45 * (1.0 - bare) * smoothstep(0.35, 0.6, n2));
  // Snow lies high and where it is not too steep.
  float snow = smoothstep(3.9, 5.2, g.x + (n2 - 0.5) * 2.4) * smoothstep(1.5, 0.7, steep + (n3 - 0.5) * 0.5);
  alp = mix(alp, vec3(0.62, 0.67, 0.74) * (0.9 + 0.2 * n3), snow);
  c += alp * l.w[4];
  c = mix(c, mix(rock, heath, 0.35 * n2) * 0.85, 0.9 * smoothstep(0.04, 0.3, l.rock + (n3 - 0.5) * 0.12));
  // A town's ground: trodden, with stones in it.
  // Cobbles, cool and dark, with joints between them.
  vec2 cob = p * 7.0 + vec2(0.0, 0.0);
  cob.x += 0.5 * mod(floor(cob.y), 2.0);
  vec2 cf = abs(fract(cob) - 0.5);
  vec3 paved = mix(vec3(0.088, 0.092, 0.104), vec3(0.150, 0.150, 0.158), hash(floor(cob)) * 0.6 + n3 * 0.4) * (1.0 - 0.3 * smoothstep(0.36, 0.5, max(cf.x, cf.y)));
  c += paved * l.w[5];
  c = mix(c, rock * 0.9, 0.7 * smoothstep(0.9, 1.6, steep) * (1.0 - l.w[4]));

  // Roads and the paths between the rooms: from each room's own middle to its open sides.
  vec2 u = p - uGrid.xy + (vec2(noise(p * 3.1), noise(p * 3.1 + 5.0)) - 0.5) * 0.10;
  ivec2 ci = ivec2(floor(u));
  ivec4 k = cellAt(ci);
  float water = waterAt(l, p);
  if (k.b == 1) {
    vec2 f = u - vec2(ci);
    vec2 mid = vec2(0.5) + (hash2(vec2(ci)) - 0.5) * 0.22;
    ivec4 s = ivec4(texelFetch(uSides, ci, 0) * 255.0 + 0.5);
    float road = 9.0, path = 9.0;
    for (int i = 0; i < 4; i++) {
      int v = s[i];
      if ((v & 7) == 0) continue;
      ivec2 q = ci + (i == 0 ? ivec2(0, 1) : i == 1 ? ivec2(0, -1) : i == 2 ? ivec2(1, 0) : ivec2(-1, 0));
      // The two rooms meet at the same place on the side.
      float j = 0.5 + (hash(vec2(min(ci, q)) + (i < 2 ? 17.0 : 53.0)) - 0.5) * 0.3;
      vec2 e = i == 0 ? vec2(j, 1.0) : i == 1 ? vec2(j, 0.0) : i == 2 ? vec2(1.0, j) : vec2(0.0, j);
      float dd = seg(f, mid, e);
      if ((v & 32) != 0) road = smin(road, dd, 0.16);
      else path = smin(path, dd, 0.1);
    }
    bvec4 way = notEqual(s & 7, ivec4(0));
    float tread = k.r == 2 || all(way) ? 0.0 : k.r == 3 ? 0.75 : 1.0;
    float pw = (1.0 - smoothstep(0.025, 0.085, path + (n3 - 0.5) * 0.05)) * 0.5 * tread * (1.0 - water);
    c = mix(c, vec3(0.225, 0.175, 0.105) * (0.75 + 0.5 * n3), pw);
    float rd = 1.0 - smoothstep(0.14, 0.18, road + (n3 - 0.5) * 0.06);
    float ruts = smoothstep(0.012, 0.03, abs(road - 0.062));
    vec3 dirt = mix(vec3(0.27, 0.20, 0.125), vec3(0.40, 0.315, 0.205), n3 * 0.6 + n4 * 0.4) * mix(0.82, 1.0, ruts) * mix(vec3(1.0), vec3(0.62, 0.62, 0.64), min(1.0, l.w[5] * 1.4));
    float verge = (1.0 - smoothstep(0.16, 0.30, road + (n3 - 0.5) * 0.1)) * 0.75;
    c = mix(c, vec3(0.085, 0.075, 0.035), verge * (1.0 - water));
    c = mix(c, dirt, rd * (1.0 - water * 0.6));
  }
  vec2 inCell = fract(p - uGrid.xy) - 0.5;
  if (k.b == 2 && k.a == 1 && max(abs(inCell.x), abs(inCell.y)) > 0.27) {
    c = mix(c, mix(paved, vec3(0.19, 0.15, 0.095), 0.5) * (0.8 + 0.4 * n3), 0.6 * (1.0 - smoothstep(0.3, 0.5, max(abs(inCell.x), abs(inCell.y)) + (n3 - 0.5) * 0.12)));
  } else if (k.b == 2) {
    // Planks, a room's one way, its neighbour's the other.
    vec2 q = ((ci.x + ci.y) & 1) == 0 ? p : p.yx;
    float board = floor(q.x * 6.0);
    c = mix(vec3(0.165, 0.090, 0.045), vec3(0.235, 0.135, 0.070), hash(vec2(board, floor(q.y * 1.5 + hash(vec2(board, 3.0)) * 4.0)))) * (0.8 + 0.4 * n3);
    c *= smoothstep(0.0, 0.1, abs(fract(q.x * 6.0) - 0.5) - 0.0) * 0.35 + 0.65;
  } else if (k.b == 3) {
    c = (k.r == 13 ? vec3(0.27, 0.22, 0.17) : vec3(0.22, 0.215, 0.235)) * (0.55 + 0.9 * n3) * (0.8 + 0.4 * n4);
  }
  // Banks: wet sand and stones; the bed is what one sees through the water.
  float wet = l.w[6] + l.w[7];
  float bank = smoothstep(0.17, 0.33, wet + (n3 - 0.5) * 0.1) * (1.0 - water);
  c = mix(c, mix(vec3(0.17, 0.145, 0.1), vec3(0.26, 0.23, 0.18), n4), bank * 0.75);
  float shoal = l.w[7] / max(wet, 1e-4);
  vec3 bed = mix(vec3(0.012, 0.036, 0.046), vec3(0.060, 0.085, 0.070), shoal);
  bed = mix(bed, vec3(0.085, 0.10, 0.075), 0.6 * (1.0 - smoothstep(0.36, 0.62, wet)));
  c = mix(c, bed * (0.85 + 0.3 * n3), water);
  o = vec4(sqrt(clamp(c, 0.0, 1.0)), water);
}`;

/** What lies over a room, as the cells' blue has it: 1: the sky, 2: a house, 3: the rock (a cave, a hall), 5: the rock, and earth on that. */
export const coverOf = (o: World, r: number): number => (o.earth[r] ? 5 : 1 + Math.min(CAVE, o.inside[r]!));
/** Those that are in the rock. */
export const ROCKS = [3, 5] as const;
/** By patch what it has (`Has`); a chasm is marked round about itself (rift.ts). A shore is not the room's square (`landAt`): some of the water may be in the room beside. */
export function wildPatches(w: number, h: number, of: (cell: number) => Has): Uint8Array {
  const [cols, rows] = [w, h].map((n) => Math.ceil(n / CHUNK) * (CHUNK / PATCH)) as [number, number];
  // (Past the map's end the ground is as its last room.)
  const wild = Uint8Array.from({ length: cols * rows }, (_, i) => (((i % cols) + 1) * PATCH > w || (Math.floor(i / cols) + 1) * PATCH > h ? Has.ALL : Has.NOTHING));
  for (let c = 0; c < w * h; c++) {
    const has = of(c);
    if (!has) continue;
    const [x, y, r] = [c % w, Math.floor(c / w), has === Has.WATER ? 1 : 0];
    for (const v of [Math.max(0, y - r), Math.min(h - 1, y + r)]) for (const u of [Math.max(0, x - r), Math.min(w - 1, x + r)]) {
      const p = Math.floor(v / PATCH) * cols + Math.floor(u / PATCH);
      wild[p] = Math.max(wild[p]!, has);
    }
  }
  return wild;
}

/** What of each cell the shaders look up, as numbers. */
export interface Cells { cells: Uint8Array; sides: Uint8Array; wide: Uint8Array; flow: Uint8Array; soil: Uint8Array[]; waters: Uint8Array; wild: Uint8Array }
export function* cellsOf(o: World, grown: Grown): Slow<Cells> {
  const n = o.w * o.h;
  const { map } = o;
  const cells = new Uint8Array(n * 4);
  const sides = new Uint8Array(n * 4);
  const far = new Uint8Array(n);
  const mortal = perils(o);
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
    cells[c * 4] = over ? T.WATER : t;
    cells[c * 4 + 1] = r >= 0 && !over && inRock(o.inside[r]!) ? g | (lookOf(o, r) << 3) : g; // in the rock: which (rock.ts)
    // 0: no room, 1: under the sky, 2: a house, 3: a cave or a hall, 5: one that earth lies over.
    // (A hobbit's hole made as a house is one.)
    const hole = r >= 0 && grown.hole(r);
    cells[c * 4 + 2] = hole ? 2 : r < 0 ? 0 : over ? 1 : coverOf(o, r);
    // (Under the sky and where no room is: the corners of the grey land's edge, grey.ts.)
    cells[c * 4 + 3] = hole ? 1 : r < 0 || (o.inside[r] === OUTSIDE && !over) ? corners[c]! : over ? 0 : perils(o)[r]! || (isHall(o, r) ? hallCell(o, r, chance(map.x[r]!, map.y[r]!, 78)) : o.inside[r] === CAVE ? shineOf(o, r) : grown.small(r) ? 1 : 0); // what kills (peril.ts), a hall, a small house
    if (cells[c * 4 + 2]! < 2) cells[c * 4 + 3]! |= grown.lay[c]! << 4;
    far[c] = Math.min(255, o.dist[c]! * 8);
    if (r < 0) continue;
    if (over) continue;
    const dry = keptDry(o, r, grown.over);
    for (let d = 0; d < 4; d++) {
      const s = o.side[r * 4 + d]!;
      const q = c + [o.w, -o.w, 1, -1][d]!;
      const to = o.room[q] ?? -1;
      // 8: nobody comes through to the room beside. 32: a road goes on. 64: it stays above the water beside; 128: so does the middle (N), and nearly all of it (S).
      const road = t === T.ROAD && to >= 0 && map.terrain[to] === T.ROAD && (s & 7) !== SIDE.WALL && (s & NEXT) !== 0;
      const flagged = (map.exitFlags[r * DIR_COUNT + d]! & EXIT_FLAG.ROAD) !== 0 && (s & NEXT) !== 0 && to >= 0 && o.inside[to] === OUTSIDE;
      const wall = (s & 7) === SIDE.WALL && to >= 0 && o.inside[to] === OUTSIDE && !(o.side[to * 4 + (d ^ 1)]! & NEXT);
      sides[c * 4 + d] = (s & 7) | (wall ? 8 : 0) | (road || flagged ? 32 : 0) | (dry >> d & 1 ? 64 : 0) | (d === 0 && dry ? 128 : 0) | (d === 1 && dry & 32 ? 128 : 0);
    }
  }
  markRifts(o, sides);
  // (On water no crop grows: there the same bits say what falls into it.)
  for (const f of grown.falls) for (const [c, bits] of footOf(o, f)) if (cells[c * 4 + 2]! < 2) cells[c * 4 + 3] = (cells[c * 4 + 3]! & 15) | (bits << 4);
  const { sheets } = yield* soilOf(o);
  const { data: fl, deep } = yield* flowOf(o);
  const wide = new Uint8Array(n * 2);
  // (Lava goes slowly, as what stands does.)
  const waters = new Uint8Array(n);
  for (let c = 0; c < n; c++) {
    if (c % 32768 === 0) yield;
    waters[c] = o.room[c]! >= 0 && stirring(mortal[o.room[c]!]!) ? 2 : !isWet(o.kind[c]!) ? 0 : fl[c * 4 + 3]! > 110 ? 2 : 1;
    wide[c * 2] = far[c]!;
    wide[c * 2 + 1] = deep[c]!;
  }
  yield;
  const wild = wildPatches(o.w, o.h, (c) => (sides[c * 4]! & RIFT_BIT ? Has.ALL : (ROCKS as readonly number[]).includes(cells[c * 4 + 2]!) ? Has.ROCK : isWet(cells[c * 4]!) ? Has.WATER : Has.NOTHING));
  return { cells, sides, wide, flow: fl, soil: sheets, waters, wild };
}
function* cellTextures(gl: GL, o: World, of: Cells): Slow<{ cells: WebGLTexture; sides: WebGLTexture; far: WebGLTexture; flow: WebGLTexture; soil: WebGLTexture[]; waters: Uint8Array; wild: Uint8Array }> {
  const size = { w: o.w, h: o.h, type: gl.UNSIGNED_BYTE };
  const four = { ...size, inner: gl.RGBA8, format: gl.RGBA };
  const one = { cells: texture(gl, { ...four, data: of.cells, filter: gl.NEAREST }), sides: texture(gl, { ...four, data: of.sides, filter: gl.NEAREST }) };
  yield;
  const soil = of.soil.map((data) => texture(gl, { ...four, data }));
  yield;
  return { ...one, soil, waters: of.waters, wild: of.wild, far: texture(gl, { ...size, inner: gl.RG8, format: gl.RG, data: of.wide }), flow: texture(gl, { ...four, data: of.flow }) };
}

/** What paints the ground: its heights, then its colours. */
export const painters = (gl: GL, paint = PAINT): readonly [Program, Program] => [new Program(gl, 'heights', QUAD, HEIGHTS), new Program(gl, 'paint', QUAD, paint)];

export class Baked {
  corner!: WebGLTexture;
  cells!: WebGLTexture;
  sides!: WebGLTexture;
  far!: WebGLTexture;
  flow!: WebGLTexture;
  /** By cell: 1: water that runs, 2: that stands. */
  waters!: Uint8Array;
  /** By patch (rank.ts): what it has (`Has`). */
  wild!: Uint8Array;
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
  /** Some tiles more; true: all is painted. */
  private step(): boolean {
    const { gl, o } = this;
    if (this.at >= this.tiles.length * 2) return true;
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.vao);
    for (let n = 0; n < GO && this.at < this.tiles.length * 2; n++, this.at++) {
      const pass = this.at < this.tiles.length ? 0 : 1;
      const i = this.tiles[this.at % this.tiles.length]!;
      const k = FINE * (pass + 1);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo[pass]!);
      gl.viewport(0, 0, o.w * k, o.h * k);
      const x = (i % this.cols) * TILE;
      const y = Math.floor(i / this.cols) * TILE;
      const p = this.progs[pass]!.use();
      p.set('uTile', o.x0 + x, o.y0 + y, Math.min(TILE, o.w - x), Math.min(TILE, o.h - y)).set('uGrid', ...gridOf(o));
      p.tex('uCorner', 0, this.corner).tex('uCells', 1, this.cells).tex('uSides', 2, this.sides).tex('uFar', 3, this.far);
      if (pass) p.tex('uGround', 4, this.ground), this.soil.forEach((t, k) => p.tex(`uSoil${k}`, 5 + k, t));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    // (Waited for, so that what it takes is known: the map's own pictures come between.)
    gl.finish();
    return this.at >= this.tiles.length * 2;
  }
  dispose(): void {
    const { gl } = this;
    for (const t of [this.corner, this.cells, this.sides, this.far, this.flow, this.ground, this.paint, ...this.soil]) if (t) gl.deleteTexture(t);
    for (const f of this.fbo) gl.deleteFramebuffer(f);
    gl.deleteVertexArray(this.vao);
  }
}
