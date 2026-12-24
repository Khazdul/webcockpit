// The landscape: Middle-earth as a land one looks down on. Its ground is
// painted once (bake.ts); trees, houses and walls stand on it (grow.ts,
// shapes.ts); the sun, the water, the mist and the player's lantern are made
// at each frame.

import { type GL, Mesh, Program, texture } from '../gl';
import { LIGHT_GLSL, setLight } from '../light';
import { type Frame, type MakeStyle, type Style, type StyleHost, gridOf, sheet } from '../style';
import type { Way } from '../stairs';
import { BUILDING, T, type World, heightAt, inRock, isWet } from '../world';
import { type Slow, some } from '../slow';
import { Baked, painters } from './bake';
import { deckAt } from './crossing';
import { CHUNK, Grown, KINDS, type Kind } from './grow';
import { HALL_GLSL } from './hall';
import { type Shapes, shapes } from './shapes';
import { CLOUD_GLSL, Life } from './live';
import { Blocks, PLAIN, STEPS, type Rank, type Steps, type Trio, joined } from './rank';
import { StairThings } from './stairs';
import { type Box, SHADOW_GLSL, Sun } from './sun';
import { LandWeather, NIGHT_WATER_GLSL, VEIL_GLSL, WEATHER_GLSL } from './weather';

const TILED = /* glsl */ `
uniform sampler2D uNoise; // slopes of a noise (rg), the noise, another
vec4 tiled(vec2 p) { return texture(uNoise, p); }
`;
const GRID = /* glsl */ `
uniform highp sampler2D uGround;
uniform vec4 uGrid;
uniform float uLift; // the land stands up so many times from afar
vec4 groundOf(vec2 p) { return texture(uGround, (p - uGrid.xy) / uGrid.zw) * vec4(vec3(uLift), 1.0); }
`;

/** The sea of mist over what nobody has mapped, seen from above: its colour, and how high it is there (0..1). */
const SEA = /* glsl */ `
float puff;
vec3 seaAt(vec3 p) {
  float t = uNow.w;
  vec4 a = tiled(mat2(0.0062, 0.0024, -0.0024, 0.0062) * p.xy + t * 0.0008), b = tiled(mat2(0.017, -0.0095, 0.0095, 0.017) * p.xy - t * 0.0014);
  vec4 c = tiled(mat2(0.041, 0.029, -0.029, 0.041) * p.xy + t * 0.0020);
  puff = smoothstep(0.12, 0.88, a.b * 0.58 + b.b * 0.29 + c.b * 0.13);
  vec2 slope = (a.rg - 0.5) * 0.75 + (b.rg - 0.5) * 0.34 + (c.rg - 0.5) * 0.12;
  float sun = max(0.0, dot(normalize(vec3(slope * 1.3, 1.0)), uSunDir));
  vec3 col = uMist.rgb * mix(0.62, 0.98, puff) + uSkyCol * 0.07 * puff + uSunCol * 0.075 * sun * sqrt(sun) * (0.4 + puff);
  return mix(col, uMist.rgb, 1.0 - exp(-max(0.0, length(p - uEye.xyz) / uEye.w - 1.0) * 0.6));
}
`;

/** `seaAt` for what stands up into it and dissolves: the mist that is seen behind, along the line of sight. */
const BEHIND = /* glsl */ `
vec3 behind(vec3 p, float high) {
  float t = (high - uEye.z) / min(p.z - uEye.z, -0.01);
  return seaAt(uEye.xyz + (p - uEye.xyz) * clamp(t, 1.0, 3.0));
}
`;

const LAND_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aAt;
layout(location = 1) in vec2 aChunk;
uniform mat4 uView;
${GRID}
out vec3 vP;
void main() {
  vec2 p = aChunk + aAt * ${CHUNK}.0;
  vP = vec3(p, groundOf(p).r);
  gl_Position = uView * vec4(vP, 1.0);
}`;

const LAND_FS = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uPaint, uCells, uFar, uFlow, uSides;
uniform float uPx; // device px a room
uniform float uHouses; // uOutside for what is in a house
uniform float uGlint;
${GRID}
${LIGHT_GLSL}
${SHADOW_GLSL}
${TILED}
${CLOUD_GLSL}
${SEA}
${BEHIND}
${WEATHER_GLSL}
${NIGHT_WATER_GLSL}
${HALL_GLSL}
in vec3 vP;
out vec4 o;

vec3 skyIn(vec3 r) { return mix(uMist.rgb * 1.1, uSkyCol * 0.95, clamp(r.z * 1.4, 0.0, 1.0)); }

void main() {
  vec2 uv = (vP.xy - uGrid.xy) / uGrid.zw;
  vec4 d1 = tiled(mat2(0.36, 0.1, -0.1, 0.36) * vP.xy), d2 = tiled(mat2(1.25, 0.83, -0.83, 1.25) * vP.xy), d3 = tiled(mat2(2.6, -4.4, 4.4, 2.6) * vP.xy);
  float near = smoothstep(9.0, 40.0, uPx), close = smoothstep(50.0, 160.0, uPx);
  // The paint's edges are broken by the grain, so that they are sharp near by.
  vec2 off = ((d2.rg - 0.5) * 0.05 + (d3.rg - 0.5) * 0.035) * near;
  vec4 c = texture(uPaint, uv + off / uGrid.zw);
  vec3 a = c.rgb * c.rgb;
  float afar = 1.0 - smoothstep(4.0, 11.0, uPx);
  float water = smoothstep(mix(0.42, 0.22, afar), mix(0.62, 0.42, afar), c.a);
  vec4 g = groundOf(vP.xy);
  a *= mix(1.0, 0.82 + 0.36 * d2.b, near) * mix(1.0, 0.86 + 0.28 * d3.b, close) * (0.86 + 0.28 * d1.b);

  // Steep sides: the paint, made from above, is stretched there; the rock's grain comes from the side.
  float steep = smoothstep(0.9, 1.9, length(g.yz));
  if (steep > 0.0) {
    vec2 w = abs(g.yz) / (abs(g.y) + abs(g.z) + 1e-4);
    float z = vP.z / uLift;
    float s1 = tiled(vec2(vP.y * 0.31, z * 0.55)).b * w.x + tiled(vec2(vP.x * 0.31, z * 0.55)).b * w.y;
    float s2 = tiled(vec2(vP.y * 1.1, z * 1.5)).b * w.x + tiled(vec2(vP.x * 1.1, z * 1.5)).b * w.y;
    vec3 mean = textureLod(uPaint, uv, 4.0).rgb;
    vec3 rock = mix(vec3(0.085, 0.086, 0.095), vec3(0.215, 0.200, 0.180), s1 * 0.6 + s2 * 0.4);
    rock = mix(rock, vec3(0.5, 0.54, 0.6), smoothstep(0.52, 0.72, s1 * 0.5 + s2 * 0.5) * smoothstep(0.45, 0.62, mean.g));
    a = mix(a, rock * (0.7 + 0.6 * s2), steep * (1.0 - water) * smoothstep(1.2, 2.4, z));
  }

  vec2 at = vP.xy - uGrid.xy;
  // Close to: blades and tufts, that stand up in the picture.
  if (uPx > 45.0) {
    float blade = tiled(vec2(vP.x * 15.0 + d3.b * 0.5, vP.y * 5.0 + d2.b)).b;
    a *= mix(1.0, 0.62 + 0.8 * blade, close * smoothstep(0.02, 0.06, a.g - a.b) * 0.8);
  }
  ivec2 ci = ivec2(clamp(floor(at), vec2(0.0), uGrid.zw - 1.0));
  ivec4 k = ivec4(texelFetch(uCells, ci, 0) * 255.0 + 0.5);
  float far = texture(uFar, uv).r * 32.0;
  bool room = k.b > 0;

  // The small house one stands in has a floor of planks.
  if (k.b == 2 && k.a == 1 && uHouses > uOutside && floor(vP.xy) == floor(uLantern.xy)) a = vec3(0.26, 0.165, 0.09) * (0.7 + 0.6 * d3.b) * (0.7 + 0.3 * smoothstep(0.02, 0.09, abs(fract(at.x * 6.0) - 0.5)));

  // From afar roads are drawn a little stronger than they are.
  if (k.r == 11) {
    vec2 f = abs(fract(at) - 0.5);
    a = mix(a, vec3(0.42, 0.33, 0.20), afar * 0.75 * (1.0 - smoothstep(0.3, 0.5, max(f.x, f.y))));
  }
  vec3 n = normalize(vec3(g.yz, 1.0));
  vec3 v = normalize(uEye.xyz - vP);
  vec3 col = vec3(0.0), low = vec3(0.0);
  float line = 0.0;
  if (k.b == 3 && uCave < 0.99) {
    // Seen from under the sky: low rock, a dark mouth in each room.
    vec2 odd = vec2(fract(sin(dot(vec2(ci), vec2(12.9, 78.2))) * 437.5), fract(sin(dot(vec2(ci), vec2(39.3, 11.1))) * 437.5));
    float hole = (0.35 + 0.4 * odd.x) * (1.0 - smoothstep(0.04, 0.42, length((fract(at) - 0.5 + (odd - 0.5) * 0.2) * vec2(1.0, 1.0 + odd.y) + (d2.rg - 0.5) * 0.5)));
    vec3 r = mix(vec3(0.085, 0.082, 0.075), vec3(0.165, 0.155, 0.135), d2.b * 0.5 + d1.b * 0.5) * mix(1.0, 0.16, hole);
    r = whitened(soaked(r, 1.0), n, d1.b * 0.6 + d2.b * 0.4, 0.8 * (1.0 - hole));
    low = lit(r, normalize(n + vec3((d2.rg - 0.5) * 0.9, 0.0) * near), vP, sunAt(vP, n) * mix(1.0, 0.3, hole), g.a);
    low = mix(uMist.rgb * 0.16 + low * 0.06, low, uOutside); // (from a house it is dim like the rest)
  }
  if (k.b == 5) {
    // Earth lies over it: the ground goes on, as anywhere under the sky; within it is a cave's floor.
    if (uCave < 0.99) {
      vec3 m = normalize(n + vec3((d2.rg - 0.5) * 0.5 + (d3.rg - 0.5) * 0.55 * close, 0.0) * near);
      vec3 top = mix(a * mix(1.0, 0.62, uNow.y), vec3(0.6, 0.64, 0.7), uNow.z * 0.75 * smoothstep(0.5, 0.9, m.z) * smoothstep(0.25, 0.55, d1.b * 0.6 + d2.b * 0.5));
      low = lit(top, m, vP, sunAt(vP, m) * cloudy(vP.xy) * mix(1.0, g.a, 0.45), g.a);
      low = mix(uMist.rgb * 0.16 + low * 0.06, low, uOutside);
    }
    a = vec3(0.24, 0.205, 0.165) * (0.55 + 0.9 * d2.b) * (0.8 + 0.4 * d3.b);
  }
  if (k.b == 3 || k.b == 5) {
    // In the rock: no sun comes; a cold gleam from above, warmer here and there (its fires: live.ts).
    vec2 f = fract(at) - 0.5;
    float fire = fract(sin(dot(vec2(ci), vec2(12.9898, 78.233))) * 43758.5453);
    float glow = step(0.72, fire) * pow(max(0.0, 1.0 - 1.75 * length(f)), 2.0);
    n = normalize(n + vec3((d2.rg - 0.5) * 0.9 + (d3.rg - 0.5) * 0.7 * close, 0.0) * near);
    float rim = 1.0 - 0.5 * smoothstep(0.26, 0.5, max(abs(f.x), abs(f.y)));
    if (k.a >= 64) {
      // A hall: dressed stone, and light only under its torch.
      n = normalize(vec3(g.yz, 1.0));
      a = hewnFloor(at, fract(at), k.a, vec2(d2.b, d3.b), near, n);
      n = normalize(n);
      glow = 0.0;
    }
    vec3 l = vec3(0.62, 0.68, 0.80) * (0.45 + 0.55 * max(0.0, dot(n, normalize(vec3(-0.35, 0.4, 0.8))))) * rim;
    col = mix(low, a * (l + vec3(1.4, 0.6, 0.2) * glow + (k.a >= 64 ? hallGlow(fract(at), k.a, uNow.w) : vec3(0.0)) + lantern(vP, n)), uCave);
  } else {
    n = normalize(n + vec3((d2.rg - 0.5) * 0.5 + (d3.rg - 0.5) * 0.55 * close, 0.0) * near * (1.0 - water));
    // (The trees are low round the character, and so are their shadows.)
    float sh = mix(1.0, sunAt(vP, n), mix(0.3, 1.0, smoothstep(0.6, 1.9, distance(vP.xy, uLantern.xy)))) * cloudy(vP.xy);
    float ao = g.a;
    // Shade where walls meet the ground.
    vec2 q = fract(at);
    if (k.b == 2 && k.a == 0) {
      ivec4 sd = ivec4(texelFetch(uSides, ci, 0) * 255.0 + 0.5) & 7;
      float d = min(min(sd.r == 0 ? 1.0 - q.y : 1.0, sd.g == 0 ? q.y : 1.0), min(sd.b == 0 ? 1.0 - q.x : 1.0, sd.a == 0 ? q.x : 1.0));
      ao *= mix(0.42, 1.0, smoothstep(0.03, 0.26, d));
    } else if (k.b == 2) ao *= mix(0.35, 1.0, smoothstep(0.30, 0.52, length(max(abs(q - 0.5) - 0.14, 0.0)) + 0.14));
    // (Under a roof it is dry; a road is trodden, and has the most puddles.)
    float under = k.b == 2 && (k.a == 0 || floor(vP.xy) == floor(uLantern.xy) && uHouses > uOutside) ? 0.0 : 1.0, trodden = k.r == 11 || k.r == 2 ? 1.0 : 0.0;
    a = whitened(soaked(a, (1.0 - water) * under), n, d1.b * 0.6 + d2.b * 0.4, (1.0 - water) * under * mix(0.96, mix(0.42, 0.22, afar), trodden));
    float pool = puddle(vP.xy, d3.b, smoothstep(0.985, 0.998, normalize(vec3(g.yz, 1.0)).z) * (1.0 - water) * under * (1.0 - uWeather.y), trodden) * near;
    a *= mix(1.0, 0.6, pool);
    col = lit(a, n, vP, sh * mix(1.0, ao, 0.45), ao) + flashed(a, n, vP);
    if (water < 0.99 && under > 0.0) col = shining(col, n, vP, pool, sh * (1.0 - water));
    if (k.b == 2) col += a * vec3(1.5, 0.75, 0.3) * uNow.x * (k.a == 1 ? 0.35 : 1.0) * (0.3 + 0.65 * max(0.0, 1.0 - 1.6 * length(fract(at) - 0.5)));
    if (water > 0.01) {
      // It runs where the map says, in two turns that take over from each other.
      vec3 fl = texture(uFlow, uv).rgb;
      vec2 dir = (fl.rg * 2.0 - 1.0) * 0.5 + vec2(0.05, 0.03);
      float t = uNow.w * 0.35;
      float p1 = fract(t), p2 = fract(t + 0.5), w = abs(p1 * 2.0 - 1.0);
      vec4 w1 = tiled((vP.xy - dir * (p1 - 0.5)) * 1.1), w2 = tiled((vP.xy - dir * (p2 - 0.5)) * 1.1 + 0.37);
      vec4 r1 = tiled((vP.xy - dir * (p1 - 0.5) * 1.4) * 3.7), r2 = tiled((vP.xy - dir * (p2 - 0.5) * 1.4) * 3.7 + 0.71);
      vec4 big = mix(w1, w2, w), fine = mix(r1, r2, w);
      float calm = smoothstep(3.0, 26.0, uPx);
      vec3 wn = normalize(vec3(((big.rg - 0.5) * 0.55 + (fine.rg - 0.5) * 0.4 * near) * calm * (1.0 + fl.b), 1.0));
      float fres = 0.05 + 0.75 * pow(1.0 - max(0.0, dot(wn, v)), 4.0);
      vec3 h = normalize(uSunDir + v);
      // By the hour: a low sun strews its light over all of it.
      float low = 1.0 - smoothstep(0.2, 0.55, uSunDir.z);
      vec4 ripple = tiled(mat2(4.31, 2.17, -2.17, 4.31) * vP.xy + uNow.w * vec2(0.031, -0.023)), rip2 = tiled(mat2(1.93, -3.79, 3.79, 1.93) * vP.xy - uNow.w * vec2(0.037, 0.016));
      float glint = smoothstep(0.66, 0.84, ripple.b * 0.5 + rip2.b * 0.5) * smoothstep(0.50, 0.78, big.b) * smoothstep(18.0, 44.0, uPx) * smoothstep(0.35, 0.9, dot(normalize(vec3((big.rg - 0.5) * 1.4 + (ripple.rg - 0.5) * 0.9, 1.0)), h));
      float spec = glint * (0.45 + 0.75 * low) * calm * uGlint + pow(max(0.0, dot(wn, h)), 90.0) * (0.35 + 2.2 * smoothstep(0.5, 0.75, ripple.b * 0.6 + fine.b * 0.4)) * 0.6 + pow(max(0.0, dot(wn, h)), 20.0) * 0.14;
      vec3 deep = a * (uSkyCol * 1.15 + uSunCol * (0.22 + 0.3 * sh) + lantern(vP, wn));
      vec3 wat = mix(deep, skyIn(reflect(-v, wn)), fres) + uSunCol * spec * sh;
      float edge = 0.55 * smoothstep(0.96, 0.66, c.a) * smoothstep(0.5, 0.66, c.a);
      float foam = smoothstep(0.6, mix(0.78, 1.12, fl.b), fine.b * 0.6 + big.b * 0.4 + edge * 0.22 + fl.b * 0.24) * (edge * 0.8 + fl.b) * near;
      wat = mix(wat, (uSkyCol + uSunCol * 0.4 * sh) * 0.75, clamp(foam, 0.0, 0.8));
      col = mix(col, wat + nightWater(vP, wn, v, 1.0 - fl.b) * sh + flashed(vec3(0.16, 0.19, 0.24), wn, vP), water);
    }
    // A cave's own land lies in its shade.
    col = mix(uMist.rgb * 0.16 + col * 0.06, col, k.b == 2 && (k.a == 0 || floor(vP.xy) == floor(uLantern.xy)) ? uHouses : uOutside);
  }

  // The map in the land: each room's edge, a fine line of shade; what is no room is a little dimmer.
  vec2 e = abs(fract(vP.xy + (d2.rg - 0.5) * 0.03) - 0.5);
  line = smoothstep(0.5 - max(0.022, 1.3 / uPx), 0.5, max(e.x, e.y));
  float hereabouts = 1.0 - smoothstep(1.5, 5.0, distance(vP.xy, uLantern.xy));
  if (room) col *= 1.0 - line * mix(k.b == 1 ? 0.045 : 0.16, 0.3, hereabouts) * smoothstep(7.0, 22.0, uPx) * (1.0 - water * 0.6);
  col *= mix(1.0, 0.68, smoothstep(0.0, 1.4, far));
  float drift = tiled(vP.xy * 0.021 + uNow.w * 0.0011).b * 0.65 + tiled(vP.xy * 0.063 - uNow.w * 0.0017).b * 0.35;
  o = vec4(veiled(shown(mix(misty(inValley(col, vP), vP, 0.0), behind(vP, 0.95 * uLift), max(unseen(vP.xy), smoothstep(8.0, 17.0, far + (drift - 0.5) * 6.0) * (1.0 - smoothstep(1.1, 2.8, vP.z / uLift + (drift - 0.5) * 1.2)))))), 1.0);
}`;

const thingVs = (how: 'stand' | 'drape' | 'aloft', rough: boolean): string => /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec3 aN;
layout(location = 2) in float aPart;
layout(location = 3) in vec4 aI; // x, y, turned, size x
layout(location = 4) in vec4 aJ; // size y, size z, tone, group
uniform mat4 uView;
uniform vec4 uHow; // the group that is open, size, seconds, how much it sways
uniform vec2 uYou;
uniform float uDug; // how high the walls of caves are
${GRID}
out vec3 vP;
out vec3 vN;
out float vHigh;
flat out vec2 vPart;
flat out vec4 vSeed;
void main() {
  // Low where the character stands: nobody is lost in the wood.
  float by = ${how === 'stand' ? 'abs(aJ.w) > 0.5 ? 1.0 : mix(0.42, 1.0, smoothstep(0.45, 1.7, distance(aI.xy, uYou)))' : '1.0'};
  vec3 q = aAt * vec3(aI.w, aJ.xy) * uHow.y * by;
  float c = cos(aI.z), s = sin(aI.z);
  vec2 r = vec2(c * q.x - s * q.y, s * q.x + c * q.y);
  vec3 m = aN / max(vec3(aI.w, aJ.xy), vec3(1e-3));
  vN = normalize(vec3(c * m.x - s * m.y, s * m.x + c * m.y, m.z));
  vHigh = aAt.z;
  vPart = vec2(aPart, floor(aJ.z + 0.001));
  vSeed = vec4(fract(aJ.z), fract(aI.xy * 7.31), 0.0);
  vec3 p = vec3(aI.xy + r, q.z);
  ${rough ? /* glsl */ `
  // Rock: broken by where it is, so that the pieces meet.
  vec3 w = vec3(p.xy, q.z) * vec3(5.3, 5.3, 9.0);
  vec2 j = vec2(sin(w.x * 1.7 + w.y * 2.3 + w.z), sin(w.y * 1.9 - w.x * 2.7 + w.z * 1.3)) * 0.5 + vec2(sin(w.x * 4.1 - w.y * 3.3), sin(w.x * 3.7 + w.y * 4.3)) * 0.3;
  // (A hall's are straight when one is in it, and rock like the rest from outside; its pillars show only then.)
  float dressed = step(19.5, aJ.z) * uDug;
  p.xy += j * 0.045 * (1.0 - dressed);
  p.z *= vPart.y == 21.0 ? uDug : mix(aJ.w > 0.2 ? 0.0 : 0.4, 1.0, uDug);
  p.z -= aJ.w > 0.2 ? 0.3 * (1.0 - uDug) : 0.0; // (earth lies over it)
  p.z *= dressed + (1.0 - dressed) * (0.72 + 0.4 * (0.5 + 0.5 * sin(w.x * 2.3 + sin(w.y * 1.7) * 1.4) * sin(w.y * 2.1 + 1.0)) + 0.12 * sin(w.x * 6.0 + w.y * 5.0));` : ''}
  ${how === 'drape' && !rough ? 'p.z = aJ.w > 0.2 && aJ.w < 0.3 ? p.z * uDug - 0.3 * (1.0 - uDug) : aJ.w > 0.3 && aJ.w < 0.4 ? p.z * (1.0 - uDug) - 0.3 * uDug : p.z; // a door in the rock, and what is over it' : ''}
  // (Aloft, a bridge: its height goes with the land, and it slopes.)
  ${how === 'drape' ? 'p.z += groundOf(p.xy).r;' : how === 'aloft' ? 'p.z += (aJ.w + (fract(aJ.z) - 0.5) * 2.0 * aAt.x) * mix(1.0, uLift, uHow.w);' : /* glsl */ `p.z += groundOf(aI.xy).r - 0.015;
  float sway = uHow.w * aAt.z * aAt.z * step(0.5, aPart) * step(aPart, 1.5) * aJ.y;
  p.xy += sway * 0.05 * vec2(sin(uHow.z * 1.7 + aI.x * 1.3 + aI.y * 0.7), sin(uHow.z * 1.3 + aI.y * 1.1));
  if (aJ.w > 1e5) p.z += 0.012 * sin(uHow.z * 1.3 + aI.x * 5.0) + (0.05 * sin(uHow.z * 0.9 + aI.y * 7.0) * aAt.y + 0.03 * sin(uHow.z * 1.1 + aI.x * 3.0) * aAt.x) * aI.w; // it rides on the water
  if ((aJ.w > 0.5 && abs(aJ.w - uHow.x) < 0.5)) p.z = -99.0;`}
  ${how === 'drape' ? 'if (aJ.w < -0.5 && abs(aJ.w + uHow.x) > 0.5) p.z = -99.0;' : ''}
  vP = p;
  gl_Position = uView * vec4(p, 1.0);
}`;

const THING_FS = /* glsl */ `#version 300 es
precision highp float;
uniform float uPx, uHouses;
uniform sampler2D uFar;
uniform vec4 uGrid;
${LIGHT_GLSL}
${SHADOW_GLSL}
${TILED}
${CLOUD_GLSL}
uniform float uLate;
${SEA}
${BEHIND}
uniform float uLift;
${WEATHER_GLSL}
in vec3 vP;
in vec3 vN;
in float vHigh;
flat in vec2 vPart;
flat in vec4 vSeed;
out vec4 o;
const vec3 TONE[26] = vec3[26](
  vec3(0.070, 0.105, 0.028), vec3(0.120, 0.120, 0.034), vec3(0.026, 0.060, 0.034), vec3(0.030, 0.052, 0.040), vec3(0.140, 0.150, 0.045),
  vec3(0.034, 0.048, 0.028), vec3(0.400, 0.240, 0.040), vec3(0.058, 0.088, 0.028), vec3(0.120, 0.070, 0.070), vec3(0.150, 0.142, 0.135), vec3(0.09),
  vec3(0.360, 0.300, 0.215), vec3(0.180, 0.118, 0.070), vec3(0.215, 0.200, 0.180), vec3(0.175, 0.165, 0.148), vec3(0.195, 0.185, 0.190), vec3(0.210, 0.180, 0.150),
  vec3(0.190, 0.105, 0.048), vec3(0.120, 0.070, 0.150), vec3(0.5),
  vec3(0.300, 0.290, 0.275), vec3(0.360, 0.345, 0.320), vec3(0.330, 0.225, 0.130),
  vec3(0.072, 0.102, 0.034), vec3(0.330, 0.185, 0.030), vec3(0.045, 0.120, 0.150));
void main() {
  int part = int(vPart.x + 0.5), tone = int(vPart.y + 0.5);
  vec3 n = normalize(vN);
  vec3 t = TONE[min(tone, 25)];
  float near = smoothstep(14.0, 50.0, uPx);
  vec4 g = tiled(vP.xy * 2.3 + vP.z * 1.7), g2 = tiled(vP.xy * 7.0 + vP.zz * 5.0);
  vec3 a = t;
  float ao = 1.0, thin = 0.0;
  bool hewn = tone >= 20 && tone <= 22;
  bool roofed = tone == 15 || tone == 16 || hewn;
  if (part == 1) {
    // Leaves: lumps of light and shade, warmer in some trees, darker below.
    a *= 0.72 + 0.6 * vSeed.x;
    a = mix(a, a * vec3(1.45, 1.05, 0.7), smoothstep(0.7, 1.0, vSeed.y));
    a *= mix(1.0, 0.55 + 0.9 * g2.b, near * 0.8) * (0.75 + 0.5 * g.b);
    n = normalize(n + vec3((g2.rg - 0.5) * 1.1, (g2.b - 0.5) * 0.5) * near);
    ao = mix(0.42, 1.0, smoothstep(0.1, 0.85, vHigh));
    thin = 0.3;
  } else if (part == 0) a = tone == 4 ? vec3(0.42, 0.4, 0.36) * (0.5 + 0.8 * step(0.45, g2.b)) : vec3(0.1, 0.07, 0.045);
  else if (part == 2) {
    if (tone >= 14 && tone <= 16 || tone == 9) {
      vec3 f = normalize(cross(dFdx(vP), dFdy(vP)));
      n = dot(f, uEye.xyz - vP) < 0.0 ? -f : f;
    }
    if (tone >= 17 && !hewn) a = vec3(0.22, 0.2, 0.18);
    a *= 0.62 + 0.76 * mix(g.b, g2.b, 0.5 * near) ;
    a = mix(a, vec3(0.1, 0.13, 0.05), 0.5 * smoothstep(0.55, 0.75, g.a) * step(0.4, n.z) * float(!roofed));
    ao = mix(0.6, 1.0, clamp(vHigh, 0.0, 1.0));
    if (tone == 20) {
      // Dressed blocks in courses.
      float run = abs(n.x) > abs(n.y) ? vP.y : vP.x, row = floor(vHigh * 4.5);
      a *= 1.0 - 0.45 * near * (1.0 - step(0.5, n.z)) * max(smoothstep(0.44, 0.5, abs(fract(vHigh * 4.5) - 0.5)), smoothstep(0.46, 0.5, abs(fract(run * 5.0 + 0.5 * mod(row, 2.0)) - 0.5)));
    }
    if (tone == 13 || tone == 14) a *= 0.8 + 0.4 * step(0.12, fract(vP.z * 14.0 + g.b));
  } else if (part == 3) { a *= tone == 23 ? 0.6 + 0.55 * g.b + 0.3 * near * g2.b : 0.85 + 0.3 * g.b; ao = mix(0.55, 1.0, smoothstep(0.0, 0.35, vHigh)); }
  else if (part == 4) {
    // Thatch, shingles or slate.
    a = vSeed.x < 0.4 ? vec3(0.150, 0.108, 0.060) : vSeed.x < 0.72 ? vec3(0.150, 0.060, 0.038) : vec3(0.075, 0.084, 0.102);
    a *= (0.8 + 0.4 * vSeed.y) * (0.72 + 0.3 * step(0.25, fract(vHigh * 22.0)) + 0.35 * (g2.b - 0.5));
    // The ridge and the eaves; the side from the sun darker than the light alone makes it.
    a *= mix(0.72, 1.12, smoothstep(-0.25, 0.55, dot(n, uSunDir))) * mix(0.75, 1.0, smoothstep(0.36, 0.44, vHigh));
  } else if (part == 6) a = tone == 18 ? t : vec3(0.15, 0.09, 0.045) * (0.8 + 0.4 * g2.b);
  else if (part == 5) a = vec3(0.05, 0.06, 0.08);
  else if (part == 7) a = vec3(0.17, 0.15, 0.135) * (0.6 + 0.8 * g2.b);

  vec3 col;
  if (roofed) {
    // The rock round a cave: its top in the day's light, its inside in the cave's.
    float in_ = hewn ? 1.0 : 1.0 - smoothstep(0.35, 0.75, n.z);
    vec3 cave = a * (vec3(0.46, 0.50, 0.60) * (0.35 + 0.65 * max(0.0, dot(n, normalize(vec3(-0.35, 0.4, 0.8))))) + lantern(vP, n)) * ao;
    vec3 open = lit(a * 0.8, n, vP, sunAt(vP, n), 0.9);
    vec3 shut = lit(mix(vec3(0.085, 0.082, 0.075), vec3(0.18, 0.165, 0.14), g.b), n, vP, sunAt(vP, n), 0.9);
    shut = mix(uMist.rgb * 0.16 + shut * 0.06, shut, uOutside);
    col = mix(shut, mix(open * 0.8, cave, in_), uCave);
  } else {
    float sh = mix(1.0, sunAt(vP, n), mix(0.3, 1.0, smoothstep(0.6, 1.9, distance(vP.xy, uLantern.xy)))) * cloudy(vP.xy);
    a = mix(a, vec3(0.6, 0.64, 0.71), smoothstep(4.2, 5.2, vP.z) * smoothstep(0.3, 0.75, n.z) * float(part != 5));
    a = whitened(soaked(a, 0.85), n, g.b * 0.5 + g2.b * 0.3 + 0.2, part == 5 ? 0.0 : 0.95);
    col = lit(a, n, vP, sh * mix(0.6, 1.0, ao), ao) + flashed(a, n, vP) * mix(0.5, 1.0, ao);
    // Roofs and wet rock have the sky in them.
    if (part == 4 || part == 2) col = shining(col, n, vP, part == 4 ? 0.22 * uWeather.x : 0.0, sh);
    // Light through the leaves.
    col += a * uSunCol * thin * max(0.0, dot(-normalize(uEye.xyz - vP), uSunDir) * 0.5 + 0.5) * sh;
    if (part == 5) col += vec3(2.4, 1.25, 0.42) * smoothstep(0.25, 0.8, uNow.x) * (0.6 + 0.6 * vSeed.x)
      // They are lit one by one, and go out as it grows late; some never do, and some are up early.
      * smoothstep(0.0, 0.03, uNow.x - 0.25 - 0.5 * vSeed.y) * (vSeed.z > 0.86 ? 1.0 : 1.0 - smoothstep(0.0, 0.05, uLate - 0.28 - 0.42 * vSeed.z) * (1.0 - step(0.72, vSeed.y) * smoothstep(0.86, 0.9, uLate)));
    bool house = part == 2 && tone >= 11 && tone <= 13;
    col = mix(uMist.rgb * 0.16 + col * 0.06, col, house ? uHouses : uOutside);
  }
  float far = texture(uFar, (vP.xy - uGrid.xy) / uGrid.zw).r * 32.0;
  col *= mix(1.0, 0.72, smoothstep(0.0, 1.4, far));
  float drift = tiled(vP.xy * 0.021 + uNow.w * 0.0011).b * 0.65 + tiled(vP.xy * 0.063 - uNow.w * 0.0017).b * 0.35;
  o = vec4(veiled(shown(mix(misty(inValley(col, vP), vP, 0.0), behind(vP, 0.95 * uLift), max(unseen(vP.xy), smoothstep(8.0, 17.0, far + (drift - 0.5) * 6.0) * (1.0 - smoothstep(1.1, 2.8, vP.z / uLift + (drift - 0.5) * 1.2)))))), 1.0);
}`;
/** What else stands in the land in a file of its own (stairs.ts) is lit, and lost in the mist, like the rest. */
const STANDS = {
  vs: GRID,
  fs: /* glsl */ `
uniform float uPx;
uniform sampler2D uFar;
uniform vec4 uGrid;
uniform float uLift;
${LIGHT_GLSL}
${SHADOW_GLSL}
${TILED}
${CLOUD_GLSL}
${SEA}
${BEHIND}
${WEATHER_GLSL}
vec3 ended(vec3 col, vec3 p) {
  float far = texture(uFar, (p.xy - uGrid.xy) / uGrid.zw).r * 32.0;
  col *= mix(1.0, 0.72, smoothstep(0.0, 1.4, far));
  return veiled(shown(mix(misty(inValley(col, p), p, 0.0), behind(p, 0.95 * uLift), unseen(p.xy))));
}`,
};
// The land nobody has mapped: a sea of mist that lies in its hollows, with
// waves the sun shines on; its mountains stand up out of it.
const MIST_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aAt;
uniform mat4 uView;
uniform vec4 uBox;
uniform float uHigh;
out vec3 vP;
void main() {
  vP = vec3(mix(uBox.xy, uBox.zw, aAt), uHigh);
  gl_Position = uView * vec4(vP, 1.0);
}`;
const MIST_FS = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uFar;
uniform float uPx;
${GRID}
${LIGHT_GLSL}
${TILED}
${SEA}
${VEIL_GLSL}
in vec3 vP;
out vec4 o;
void main() {
  vec2 uv = (vP.xy - uGrid.xy) / uGrid.zw;
  vec2 out_ = max(abs(uv - 0.5) - 0.5, 0.0) * uGrid.zw;
  float far = texture(uFar, uv).r * 32.0 + length(out_);
  if (far < 1.0) discard;
  vec3 col = seaAt(vP);
  float gone = smoothstep(3.0, 12.0, far + (puff - 0.5) * 15.0) * smoothstep(1.0, 5.0, far);
  float deep = out_.x + out_.y > 0.0 ? 9.0 : vP.z - texture(uGround, uv).r * uLift;
  float thick = smoothstep(-0.2, 1.1 * max(1.0, uLift * 0.7), deep + (puff - 0.5) * 1.6 * uLift);
  float k = gone * thick * 0.97;
  o = vec4(veiled(shown(col)) * k, k);
}`;
const NOTHING = `#version 300 es
precision mediump float;
void main() {}`;

/** Slopes of a noise that repeats, the noise, and another. */
function* noiseTile(gl: GL): Slow<WebGLTexture> {
  const n = 256;
  let s = 91;
  const next = (): number => ((s = (s * 16807) % 2147483647) / 2147483647);
  const field = function* (first: number, octaves: number): Slow<Float32Array> {
    const out = new Float32Array(n * n);
    let amp = 0.5;
    for (let o = 0, f = first; o < octaves; o++, f *= 2, amp *= 0.55) {
      const g = Float32Array.from({ length: f * f }, next);
      for (let y = 0; y < n; y++) {
        if (y % 16 === 0) yield;
        for (let x = 0; x < n; x++) {
          const [u, v] = [(x / n) * f, (y / n) * f];
          const [i, j] = [Math.floor(u), Math.floor(v)];
          const [a, b] = [u - i, v - j].map((t) => t * t * (3 - 2 * t)) as [number, number];
          const at = (p: number, q: number): number => g[(q % f) * f + (p % f)]!;
          out[y * n + x]! += amp * ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b);
        }
      }
    }
    let [lo, hi] = [Infinity, -Infinity];
    for (const v of out) [lo, hi] = [Math.min(lo, v), Math.max(hi, v)];
    return out.map((v) => (v - lo) / (hi - lo));
  };
  const a = yield* field(8, 5);
  const b = yield* field(5, 4);
  const d = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    if (i % 8192 === 0) yield;
    const [x, y] = [i % n, Math.floor(i / n)];
    d[i * 4] = Math.max(0, Math.min(255, 128 - (a[y * n + ((x + 1) % n)]! - a[y * n + ((x + n - 1) % n)]!) * 700));
    d[i * 4 + 1] = Math.max(0, Math.min(255, 128 - (a[((y + 1) % n) * n + x]! - a[((y + n - 1) % n) * n + x]!) * 700));
    d[i * 4 + 2] = a[i]! * 255;
    d[i * 4 + 3] = b[i]! * 255;
  }
  return texture(gl, { w: n, h: n, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data: d, mips: true, repeat: true });
}

type How = 'tree' | 'house' | 'wall' | 'crag' | 'aloft' | 'span';
/** How each kind stands, and from where on it is plainer (rank.ts). */
const HOW: Readonly<Record<Kind, readonly [How, Steps]>> = {
  oak: ['tree', STEPS.tree], pine: ['tree', STEPS.tree], birch: ['tree', STEPS.tree], gnarl: ['tree', STEPS.tree], bush: ['tree', STEPS.small], rock: ['tree', STEPS.small],
  house: ['house', STEPS.house], boat: ['house', STEPS.small], ferry: ['house', STEPS.small],
  wall: ['wall', STEPS.wall], door: ['wall', STEPS.small], mound: ['wall', STEPS.house], hole: ['wall', { ...STEPS.house, none: 4 }],
  crag: ['crag', STEPS.wall], hewn: ['crag', STEPS.wall], pillar: ['crag', { plain: 17, far: 9, none: 4 }],
  slab: ['aloft', STEPS.house], bridge: ['span', STEPS.house], arches: ['span', STEPS.house], planks: ['span', STEPS.house],
};

/** All of a kind: its three shapes, on one list of places. */
class Things {
  private readonly meshes: Trio<Mesh>;
  constructor(readonly how: How, readonly steps: Steps, gl: GL, of: Trio<Float32Array>, data: Float32Array, readonly start: Int32Array) {
    const made = new Map<Float32Array, Mesh>();
    const mesh = (d: Float32Array): Mesh => {
      let m = made.get(d);
      if (!m) {
        const { data: at, index } = joined(d, 7);
        made.set(d, (m = new Mesh(gl, [[0, 3], [1, 3], [2, 1]], at, index, [[3, 4], [4, 4]])));
        const first = made.values().next().value!;
        if (m === first) m.give(data);
        else m.like(first);
      }
      return m;
    };
    this.meshes = [mesh(of[0]), mesh(of[1]), mesh(of[2])];
  }
  readonly draw = (rank: Rank, first: number, n: number): void => this.meshes[rank].draw(first, n);
  dispose(): void {
    for (const m of new Set(this.meshes)) m.dispose();
  }
}

class Land implements Style {
  private readonly gl: GL;
  private readonly ground: Program;
  private readonly things: Record<'stand' | 'drape' | 'crag' | 'aloft', Program>;
  private readonly dark: Record<'ground' | 'stand' | 'drape' | 'crag' | 'aloft', Program>;
  readonly tilt = 44;
  readonly lift = (scale: number): number => 1 + 1.7 * (1 - Math.min(1, Math.max(0, (scale - 2.6) / 8)) ** 0.7);
  private readonly stairs: StairThings;
  private readonly mist: Program;
  private readonly plane: Mesh;
  private readonly sheets: Mesh[];
  private noise: WebGLTexture | null = null;
  private readonly painters: readonly [Program, Program];
  private readonly sun: Sun;
  private readonly life: Life;
  private readonly weather: LandWeather;
  private world: World | null = null;
  private baked: Baked | null = null;
  private grown: Grown | null = null;
  private blocks: Blocks | null = null;
  private made = new Map<Kind, Things>();
  private work: Slow | null = null;
  private clock = 0;
  /** `lift` of this frame. */
  private up = 1;

  constructor(h: StyleHost) {
    const gl = (this.gl = h.gl);
    // (Needed first, and the largest.)
    this.painters = painters(gl);
    this.ground = new Program(gl, 'land', LAND_VS, LAND_FS);
    const make = (fs: string, name: string) => ({
      stand: new Program(gl, name, thingVs('stand', false), fs), drape: new Program(gl, name, thingVs('drape', false), fs),
      crag: new Program(gl, name, thingVs('drape', true), fs), aloft: new Program(gl, name, thingVs('aloft', false), fs),
    });
    this.things = make(THING_FS, 'things');
    this.dark = { ...make(NOTHING, 'shadows'), ground: new Program(gl, 'shadow', LAND_VS, NOTHING) };
    this.sheets = [64, 32, 16].map((n) => {
      const s = sheet(n);
      return new Mesh(gl, [[0, 2]], s.data, s.index, [[1, 2]]);
    });
    this.stairs = new StairThings(gl, STANDS);
    this.mist = new Program(gl, 'mist', MIST_VS, MIST_FS);
    this.plane = new Mesh(gl, [[0, 2]], new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]));
    this.sun = new Sun(gl);
    this.life = new Life(gl);
    this.weather = new LandWeather(gl);
  }
  /** One walks on the bridges, not in the water. */
  readonly rise = (room: number, x: number, y: number): number => {
    const b = this.grown?.bridges.get(room);
    const o = this.world;
    if (!b || !o) return 0;
    return deckAt(b, b.north ? y - o.map.y[room]! - 0.5 : x - o.map.x[room]! - 0.5) - heightAt(o, x, y);
  };
  private open = -1;
  private dug = 0;
  /** Under a roof, in the rock one is not in, among trees. */
  readonly covers = (w: Way): boolean => {
    const o = this.world;
    if (!o || !this.grown || o.map.z[w.room] !== 0) return true;
    if (inRock(o.inside[w.room]!)) return this.dug < 0.5;
    return this.grown.small(w.room) ? this.grown.group[w.room]! + 1 !== this.open : o.map.terrain[w.room] === T.FOREST || this.grown.bridges.has(w.room) || this.grown.ferries.has(w.room);
  };
  setWorld(o: World): void {
    this.clear();
    this.world = o;
    this.work = this.make(o);
  }
  prepare(): boolean {
    if (this.work && some(this.work, 4)) this.work = null;
    return this.work === null;
  }
  private *make(o: World): Slow {
    const { gl } = this;
    this.noise ??= yield* noiseTile(gl);
    yield;
    const grown = (this.grown = new Grown(o));
    yield* grown.grow();
    const of = (made ??= shapes());
    yield;
    let houses: Float32Array = new Float32Array(0);
    for (const kind of [...KINDS].reverse()) {
      const s = of[kind];
      const { data, start } = yield* grown.slowly(kind);
      if (kind === 'house') houses = data;
      yield;
      if (data.length) this.made.set(kind, new Things(...HOW[kind], gl, s, data, start));
      yield;
    }
    this.stairs.make(o, (w) => (grown.small(w.room) ? grown.group[w.room]! + 1 : 0), (w) => grown.bridges.has(w.room) || grown.ferries.has(w.room));
    yield;
    this.blocks = new Blocks(o);
    yield* this.blocks.measure();
    yield* this.life.setWorld(o, grown, houses);
    yield* this.weather.setWorld(o);
    this.baked = new Baked(gl, o, this.painters);
    yield* this.baked.bake(grown);
  }

  private drawGround(p: Program, m: Mesh, chunks: readonly number[]): void {
    const o = this.world!;
    const { cols } = this.grown!;
    const at = new Float32Array(chunks.length * 2);
    chunks.forEach((c, i) => at.set([o.x0 + (c % cols) * CHUNK, o.y0 + Math.floor(c / cols) * CHUNK], i * 2));
    p.set('uGrid', ...gridOf(o)).set('uLift', this.up).tex('uGround', 0, this.baked!.ground);
    m.give(at).draw();
  }
  draw(f: Frame): number {
    const { gl } = this;
    const o = this.world!;
    const b = this.baked!;
    const { cam } = f;
    this.clock += Math.min(0.2, f.dt);
    const light = this.weather.step(f, { ...f.light, time: this.clock }, this.noise!, cam.lift);
    const px = cam.scale * cam.dpr;
    this.up = cam.lift;
    const box = cam.bounds();
    const blocks = this.blocks!;
    const view = blocks.seen(cam);
    const seen = view.blocks;
    const sheetOf = this.sheets[px > 30 ? 0 : px > 20 ? 1 : 2]!;
    // Fewer and larger trees as one rises.
    const share = px > 24 ? 1 : Math.max(0.3, 0.3 + (0.7 * (px - 4)) / 20);
    const size = Math.min(2.1, share ** -0.36 * (1 + 0.45 * Math.min(1, Math.max(0, (9 - px) / 5))));
    const open = f.scene.room !== null && f.scene.room >= 0 && o.inside[f.scene.room] === BUILDING ? this.grown!.group[f.scene.room]! + 1 : -1;
    [this.open, this.dug] = [open, light.cave];
    const how = [open, 1, this.clock, 1] as const;
    const pick = (p: { stand: Program; drape: Program; crag: Program; aloft: Program }, t: Things): Program => (t.how === 'span' ? p.aloft : t.how === 'wall' ? p.drape : t.how === 'crag' ? p.crag : p.stand);

    // The shadows, when the picture has left them.
    // (No further than the land goes: then all of it is in one shadow, whichever way it is turned.)
    const dark = { minX: Math.max(box.minX, o.x0), maxX: Math.min(box.maxX, o.x0 + o.w), minY: Math.max(box.minY, o.y0), maxY: Math.min(box.maxY, o.y0 + o.h) };
    if (this.sun.begin(dark, light.dir, (o.top + 4) * this.up, `${share.toFixed(2)}|${cam.scale < STEPS.small.none}|${cam.scale < STEPS.wall.far}|${open}|${light.cave.toFixed(1)}`, this.up, f.moving, f.time)) {
      const all = blocks.within(this.sun.box, cam.scale);
      // (A shadow shows no more than a plain shape's.)
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(2, 4);
      this.drawGround(this.dark.ground.use().mat4('uView', this.sun.matrix), this.sheets[px > 30 ? 1 : 2]!, all.blocks);
      for (const [kind, t] of this.made) {
        if (t.how === 'aloft' || this.away(kind, light.cave)) continue;
        pick(this.dark, t).use().mat4('uView', this.sun.matrix).set('uHow', how[0], t.how === 'tree' ? size : 1, 0, t.how === 'span' ? 1 : 0).set('uDug', light.cave).set('uYou', -999, -999).set('uLift', this.up).set('uGrid', ...gridOf(o)).tex('uGround', 0, b.ground);
        all.each(t.start, t.steps, t.how === 'tree' ? share : 1, t.draw, PLAIN);
      }
      this.stairs.dark.use().mat4('uView', this.sun.matrix).set('uOpen', open).set('uDug', light.cave).set('uLift', this.up).set('uGrid', ...gridOf(o)).tex('uGround', 0, b.ground);
      this.stairs.draw(all, PLAIN);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      f.back();
    }

    const sky = this.life.clouds(f, box);
    const lit = this.sun.for(this.up);
    const common = (p: Program): Program => {
      p.use().set('uCloud', ...sky.cloud).set('uLate', light.late).set('uGlint', light.live).mat4('uView', cam.matrix).set('uLift', this.up).set('uPx', px).set('uGrid', ...gridOf(o)).mat4('uSun', lit).set('uShade', this.sun.dot).set('uDug', light.cave).set('uHouses', open > 0 ? 1 : light.outside).set('uYou', f.you?.[0] ?? -999, f.you?.[1] ?? -999);
      p.tex('uGround', 0, b.ground).tex('uShadow', 1, this.sun.tex).tex('uNoise', 2, this.noise).tex('uFar', 3, b.far);
      this.weather.dress(p);
      setLight(p, light, cam.eye, f.you, cam.distance);
      return p;
    };
    // What stands comes first: it hides much of the ground, which is dear to draw.
    for (const [kind, t] of this.made) {
      if (this.away(kind, light.cave)) continue;
      if (t.how === 'aloft') {
        if (f.layer !== 0) common(this.things.aloft).set('uHow', -1, 1, 0, 0), view.each(t.start, t.steps, 1, t.draw);
        continue;
      }
      common(pick(this.things, t)).set('uHow', how[0], t.how === 'tree' ? size : 1, how[2], kind === 'rock' ? 0 : 1);
      view.each(t.start, t.steps, t.how === 'tree' ? share : 1, t.draw);
    }
    common(this.stairs.prog).set('uOpen', open);
    this.stairs.draw(view);
    // (Unit 7 is the fog's.)
    common(this.ground).tex('uPaint', 4, b.paint).tex('uCells', 5, b.cells).tex('uFlow', 6, b.flow).tex('uSides', 8, b.sides);
    this.drawGround(this.ground, sheetOf, seen);

    const lives = f.layer === 0 ? this.life.draw(f, box, seen, b.ground, this.noise!, open) : Infinity;

    // (Under what is laid on the ground: a way through the mist is still seen.)
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    common(this.mist).set('uBox', box.minX, box.minY, box.maxX, box.maxY).set('uHigh', 0.95 * this.up);
    this.plane.draw();
    gl.depthMask(true);
    gl.disable(gl.BLEND);

    f.ground(px < 22 ? undefined : (r, height) => {
      // Ways that lead elsewhere than to the room beside.
      const { links } = o;
      const { map } = o;
      for (let i = 0; i < links.count; i++) {
        const [p, q] = [links.from[i]!, links.to[i]!];
        if (links.dir[i]! > 3 || map.z[p] !== f.layer || map.z[q] !== f.layer) continue;
        const [ax, ay, bx, by] = [map.x[p]! + 0.5, map.y[p]! + 0.5, map.x[q]! + 0.5, map.y[q]! + 0.5];
        if (Math.max(ax, bx) < box.minX || Math.min(ax, bx) > box.maxX || Math.max(ay, by) < box.minY || Math.min(ay, by) > box.maxY) continue;
        const l = Math.hypot(bx - ax, by - ay);
        // (Long ones only from where one stands.)
        if (l > (p === f.scene.room || q === f.scene.room ? 40 : 5)) continue;
        if (f.fog && (f.fog.at(ax, ay) <= 0.55 || f.fog.at(bx, by) <= 0.55)) continue;
        const [dx, dy] = [[0, 1], [0, -1], [1, 0], [-1, 0]][links.dir[i]!]!;
        const pts: number[] = [];
        const n = Math.min(24, Math.ceil(l * 4));
        const [sx, sy] = [ax + dx! * 0.42, ay + dy! * 0.42];
        for (let k = 0; k <= n; k++) {
          const t = k / n;
          const out = Math.sin(Math.PI * t) * 0.35 * (1 - t);
          const [x, y] = [sx + (bx - sx) * t + dx! * out, sy + (by - sy) * t + dy! * out];
          pts.push(x, y, height(p, x, y));
        }
        r.line(pts, [0.93, 0.78, 0.5], 0.34, 0.03, 1);
      }
    });
    this.airy = this.weather.airy(f);
    return Math.min(lives, sky.wait, this.weather.wait(f), px > 5 && f.light.live && this.waterIn(box, seen) ? 80 : Infinity);
  }

  airy = false;
  air(f: Frame, depth: WebGLTexture | null): number {
    return this.weather.air(f, depth, { ground: this.baked!.ground, paint: this.baked!.paint, lift: this.up });
  }

  /** Not to be seen from here: pillars from under the sky, a hobbit's front door from within the rock. */
  private away(kind: Kind, cave: number): boolean {
    return kind === 'pillar' ? cave < 0.01 : kind === 'mound' || kind === 'hole' ? cave > 0.99 : false;
  }

  /** Water in the picture: then it flows, at a low rate. */
  private waterIn(b: Box, seen: readonly number[]): boolean {
    const o = this.world!;
    if (!seen.some((c) => this.grown!.wet[c])) return false;
    const [x0, x1] = [Math.max(0, Math.floor(b.minX - o.x0)), Math.min(o.w - 1, Math.floor(b.maxX - o.x0))];
    const [y0, y1] = [Math.max(0, Math.floor(b.minY - o.y0)), Math.min(o.h - 1, Math.floor(b.maxY - o.y0))];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (isWet(o.kind[y * o.w + x]!)) return true;
    return false;
  }

  private clear(): void {
    this.baked?.dispose();
    this.stairs.clear();
    this.life.clear();
    this.weather.clear();
    for (const t of this.made.values()) t.dispose();
    this.made.clear();
    this.baked = this.grown = this.blocks = this.work = null;
  }
  dispose(): void {
    this.clear();
    this.plane.dispose();
    for (const p of [...this.painters, this.mist, this.ground, ...Object.values(this.things), ...Object.values(this.dark)]) p.dispose();
    for (const m of this.sheets) m.dispose();
    this.sun.dispose();
    this.stairs.dispose();
    this.life.dispose();
    this.weather.dispose();
    if (this.noise) this.gl.deleteTexture(this.noise);
  }
}
let made: Shapes | null = null;
export const land: MakeStyle = (h) => new Land(h);
