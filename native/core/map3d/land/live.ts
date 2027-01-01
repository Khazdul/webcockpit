// What moves in the landscape besides the water: smoke from the chimneys,
// camps with a fire, a flag at each inn, mills whose sails turn, birds that
// pass over a wood, the small life of towns (small.ts), fireflies and moths at night, and
// the clouds' shadows (`cloudy` in the land's own shaders). Only near by and in the picture; where it stands
// still for a while it says when it wants to be drawn next.

import { burning, gapes, perils } from './peril';
import { UNSEEN_GLSL } from '../../fog/unseen';
import { MOB_FLAGS } from '../../../../src/map/model';
import { type GL, Floats, Mesh, Program } from '../gl';
import { type Light, LIGHT_GLSL, setLight } from '../light';
import type { Slow } from '../slow';
import { type Frame, gridOf } from '../style';
import { BUILDING, OUTSIDE, SIDE, T, type World, heightAt, inRock, isWet } from '../world';
import { CAMP_AT, campAt, DX, DY, burns } from './crossing';
import { FIRE_AT, torchSpot, torchesOf } from './rock';
import { CHUNK, EACH, type Grown, chance } from './grow';
import { WIND } from './weather/state';
import { GUST_GLSL, type Wind } from './wind';
import { isHall, torchAlong, torchOn } from './hall';
import type { Box } from './sun';
import { SIGHT_GLSL, type Sight } from './dusk/sight';
import { GREY_AT, GREY_GLSL, setGrey } from './grey';
import { CLOTHES, FLOCKS, type Flock, LEAVES, PIGEON, PIGEONS, SPARKS, flockAt, pigeonAt, pigeonsFrom, washing, weathercock } from './small';
import { tells } from '../told';

/** What a room's name says of what stands there. */
const SAYS = {
  light: /^(top of (the )?)?lighthouse$/i,
  cold: /\b(abandoned|decay\w*|ruin\w*|shattered|burnt)\b/i,
  smith: /\b(\w*smith(y|s)?|\w*smith's|forge)\b/i,
} as const;
const INN = 1 << (MOB_FLAGS as readonly string[]).indexOf('rent');
/** Who sells arms or armour makes them. */
const SMITHS = (1 << (MOB_FLAGS as readonly string[]).indexOf('weapon_shop')) | (1 << (MOB_FLAGS as readonly string[]).indexOf('armour_shop'));
/** Nothing lives where a room is smaller than this, CSS px. */
const FROM = 13;
/**
 * How far a cloud's shadow goes from one picture to the next at least, in the screen's dots: its edges are soft, and less is not seen.
 */
const STEP = 0.7;
/** The clouds' shadows: bands of clouds this far apart and this wide, rooms, and how fast they go. */
const BANK = { every: 96, wide: 0.42, speed: 0.75 } as const;
/** Birds: a flock each so many seconds, and how fast it flies, rooms a second. */
const FLOCK = { every: 70, speed: 1.5 } as const;

/** Fish that come up, three by turns: one each so many seconds, how long its rings are seen at most, and how far they go, rooms. */
const FISH = { every: 14, last: 8.5, far: 0.78 } as const;

/** Drops in a damp cave: every so many seconds and up to so many more, how long one falls, how long its ring is seen. */
export const DRIP = { every: 5, more: 7, falls: '0.38', ring: '0.95' } as const;
/** In how many ms the next of these drops is in the picture (0: one is), by their seeds; as the puffs' shader has it. */
export function dripsIn(seeds: readonly number[], time: number): number {
  let next = Infinity;
  for (const s of seeds) {
    const every = DRIP.every + DRIP.more * s;
    const t = ((time / every + s * 7) % 1) * every;
    if (t < Number(DRIP.falls) + Number(DRIP.ring)) return 0;
    next = Math.min(next, (every - t) * 1000);
  }
  return next;
}
/** Where water drips from the roof, by the room's words. */
const DAMP = /\b(drip\w*|damp|moist\w*|trickl\w*|seep\w*)\b/i;
const damp = tells('damp', (d) => DAMP.test(d));
/** A bat now and then: once in so many seconds, if at all, how long it is to be seen, how fast it flies. */
const BATS = { every: 80, last: 3.5, speed: 2.4 } as const;

/** Shadows of clouds over the land, 1: none. `uCloud`: how much (0: none), where the bands are, the wind's way. */
export const CLOUD_GLSL = /* glsl */ `
uniform vec4 uCloud;
float cloudy(vec2 p) {
  if (uCloud.x <= 0.0) return 1.0;
  float band = 0.5 + 0.5 * cos(6.2832 * (dot(p, uCloud.zw) - uCloud.y) / ${BANK.every}.0);
  float open = smoothstep(${(1 - BANK.wide).toFixed(2)}, ${(1 - BANK.wide + 0.22).toFixed(2)}, band);
  if (open <= 0.0) return 1.0;
  vec2 q = p - uCloud.zw * uCloud.y;
  float n = tiled(q * 0.031).b * 0.62 + tiled(q * 0.083 + 0.31).b * 0.38;
  return 1.0 - uCloud.x * smoothstep(0.5, 0.64, n * (0.55 + 0.5 * open));
}
`;

/** Something of the kept land is before it (`Style.air`); when the view moves the land's own depth sees to that. */
const HIDDEN = /* glsl */ `
uniform highp sampler2D uDepth;
uniform vec3 uSize; // of the picture; 1: the depth is uDepth's
bool hidden() { return uSize.z > 0.5 && texture(uDepth, gl_FragCoord.xy / uSize.xy).r < gl_FragCoord.z; }
`;

const enum Puff { SMOKE, FIRE, WORM, LAMP, SHADE, RING, TORCH, SPRAY, EMBER, DRIP, DUST, SPARK, LEAF, SMITH, MIST }
/** What is told of a puff: what it is, and this times its house. */
const HOUSE = 16;
const PUFFS = 11;
/** Fireflies a thing of `Puff.WORM` has at most, each with a second puff for its light on the ground (a company is one thing or more); moths round a lamp. */
const FLIES = 5;
const MOTHS = 3;
/** Over every place's lot, so that none fades where all have room. */
const ALL = 0.35;
/** They fly where the land is lower than this: higher up the nights are cold. */
const MILD = 1.7;
/** How many fireflies keep together at a spot, by its lot (0..1): mostly 5 to 9 (of which some are dark), by water at a wood's edge often 11 to 16, seldom one alone; `few`: 2 to 4. */
export const company = (lot: number, good: boolean, few: boolean): number =>
  few ? 2 + Math.floor(lot * 3) : lot < 0.04 ? 1 : good && lot > 0.45 ? 11 + Math.floor(((lot - 0.45) / 0.55) * 6) : 5 + Math.floor((((lot - 0.04) * 7) % 1) * 5);
/** Numbers a puff has in `p`. */
const PUFF = 6;
const PUFF_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aC;  // the corner, and which of the thing's puffs
layout(location = 1) in vec4 aI;  // x, y, over the ground, what (+ HOUSE x its house)
layout(location = 2) in vec2 aJ;  // seed, strength
uniform mat4 uView;
uniform vec3 uRight, uTop, uSunCol, uSkyCol;
uniform vec3 uWind; // its way, its strength
uniform float uTime;
uniform vec2 uDot; // a screen's pixel, rooms; whether what flies throws light on the ground
uniform sampler2D uCells, uFlow;
${GUST_GLSL}
uniform highp sampler2D uGround;
uniform vec4 uGrid;
uniform vec4 uEye;
vec4 groundOf(vec2 p) { return texture(uGround, (p - uGrid.xy) / uGrid.zw); }
${SIGHT_GLSL}
${UNSEEN_GLSL}
flat out vec4 vPool; // light on the land: its middle, how far it goes (0: not that)
out vec3 vP;
out vec2 vC;
out vec4 vInk;     // colour of its own light, how thick
flat out vec2 vS;
float odd(float n) { return fract(sin(n * 91.7 + aJ.x * 311.7) * 43758.5); }
void main() {
  int what = int(aI.w + 0.5) & ${HOUSE - 1};
  float n = aC.z, foot = groundOf(aI.xy).r;
  vec3 p = vec3(aI.xy, foot + aI.z);
  // A house that gives way before the open one, or opens, takes its smoke and its lamp with it.
  float there = 1.0;
  if (aI.w > ${HOUSE}.0 - 0.5) { p.z = stand(p, foot, floor((aI.w + 0.5) / ${HOUSE}.0), aI.xy); there = max(whole, smoothstep(0.45, 0.95, (p.z - foot) / aI.z)); if (whole > 0.0) p.z = foot + aI.z; }
  float size = 0.0;
  bool glint = false;
  float nearer = 0.0;
  vPool = vec4(0.0);
  vInk = vec4(0.0);
  if (what == ${Puff.SMOKE} || (what == ${Puff.FIRE} && n > 5.5)) {
    bool camp = what == ${Puff.FIRE};
    float many = camp ? 5.0 : ${PUFFS}.0;
    float i = camp ? n - 6.0 : n;
    // Each house has a fire of its own: thin and blue or thick and dark, quick or slow, and some go out and are lit again.
    float hearth = odd(100.0), draught = odd(101.0);
    float age = fract(uTime * 0.085 * (0.75 + 0.5 * draught) + i / many + aJ.x);
    float t = age * (0.8 + 0.4 * uWind.z);
    // (The gust that is there where it has come to.)
    float blows = uWind.z + 0.45 * gust(p.xy + uWind.xy * t);
    p.xy += uWind.xy * blows * (0.35 * t + 1.5 * t * t);
    p.xy += vec2(sin(uTime * 0.5 + aJ.x * 40.0 + age * 5.0), cos(uTime * 0.41 + aJ.x * 23.0 + age * 4.0)) * 0.09 * age;
    p.z += (1.25 - 0.80 * smoothstep(0.4, 1.1, uWind.z)) * (0.85 + 0.3 * draught) * age * (1.35 - 0.6 * age) + 0.03 + (camp ? 0.12 : 0.0);
    size = mix(0.045, 0.30, pow(age, 0.75)) * (0.85 + 0.3 * odd(i));
    vInk.a = 0.5 * aJ.y * there * smoothstep(0.0, 0.08, age) * pow(1.0 - age, 1.4);
    if (!camp) vInk.a *= mix(0.55, 1.25, hearth) * (draught < 0.3 ? smoothstep(-0.55, 0.1, sin((uTime - age * 11.0) * 0.045 + aJ.x * 60.0)) : 1.0);
    if (camp) vInk.rgb = vec3(1.2, 0.42, 0.1) * 0.5 * pow(1.0 - age, 6.0);
  } else if (what == ${Puff.FIRE}) {
    if (n < 0.5) {
      // Its light on the ground round it.
      size = 0.62 + 0.05 * sin(uTime * 9.0 + aJ.x * 50.0) + 0.04 * sin(uTime * 23.0);
      // (The land that is within reach is lit, as under a firefly, whatever its bumps; laid along it and only a little before it, so that what stands before the fire still hides it.)
      vPool = vec4(p, size);
      p.xy += aC.xy * size * 1.05;
      p.z = max(foot, groundOf(p.xy).r); // (A camp on a crest: not under it.)
      nearer = aI.z > 0.0 ? 0.3 : 0.06; // (In the rock the floor is even, and its walls are to hide it.)
      // (By day it is not seen: a fire has half its strength then.)
      vInk = vec4(vec3(1.5, 0.55, 0.13) * 0.34 * smoothstep(0.55, 1.0, aJ.y), 0.0);
      size = 0.0;
    } else {
      float age = fract(uTime * (0.9 + 0.35 * odd(n)) + odd(n + 3.0));
      p.xy += (vec2(odd(n + 7.0), odd(n + 11.0)) - 0.5) * 0.12 * (1.0 - age) + uWind.xy * uWind.z * 0.06 * age;
      p.z += 0.03 + 0.18 * age;
      size = mix(0.085, 0.025, age);
      vInk = vec4(mix(vec3(3.4, 1.5, 0.35), vec3(2.2, 0.5, 0.08), age) * smoothstep(0.0, 0.15, age) * (1.0 - age) * aJ.y, 0.0);
    }
  } else if (what == ${Puff.WORM} && n < ${2 * FLIES}.0 - 0.5) {
    // Fireflies (aI.z: less than 0, how many this thing has, and 16 times how many the company) and pale moths round a lamp (at its height): points of
    // light, never a shape. The later half is the light each throws on what is under it.
    bool pool = n > ${FLIES}.0 - 0.5, moth = aI.z > 0.0;
    n = mod(n, ${FLIES}.0);
    float all = floor(-aI.z / 16.0), here = moth ? ${MOTHS}.0 : -aI.z - all * 16.0;
    // (Slow, now a little quicker and now nearly still, in no figure one can follow.)
    float t = uTime * (0.17 + 0.09 * odd(n)) + odd(n + 5.0) * 60.0;
    t += 0.9 * sin(uTime * 0.13 + odd(n + 3.0) * 6.3);
    vec2 way = vec2(sin(t + odd(n) * 6.3) + 0.55 * sin(t * 2.3 + 1.0) + 0.16 * sin(t * 5.1), cos(t * 0.87 + odd(n + 2.0) * 6.3) + 0.55 * cos(t * 1.9) + 0.16 * cos(t * 4.7 + 2.0));
    if (moth) p.xy += way * 0.12;
    else {
      // A company flies about a middle that drifts, each in its own way and as far out as it likes: they never go as one.
      vec2 lot = fract(aI.xy * vec2(0.377, 0.613)) * 6.3;
      float d = uTime * 0.045, a = odd(n + 6.0) * 6.3, reach = 0.12 + 0.08 * sqrt(all);
      p.xy += 0.22 * vec2(sin(d + lot.x) + 0.5 * sin(d * 2.3 + lot.y), cos(d * 0.9 + lot.y) + 0.5 * cos(d * 1.9 + lot.x));
      p.xy += vec2(cos(a), sin(a)) * reach * sqrt(odd(n + 7.0)) + way * (0.13 + 0.13 * odd(n + 10.0));
    }
    p.z = groundOf(p.xy).r + (moth ? aI.z + 0.07 * sin(t * 1.7) : 0.08 + 0.08 * odd(n + 11.0) + 0.14 * (0.5 + 0.5 * sin(t * 1.3)));
    // It turns, and its light goes and comes: long and soft.
    float turns = uTime * (0.42 + 0.25 * odd(n + 8.0)) + odd(n + 1.0) * 6.3;
    float glow = smoothstep(0.0, 1.0, (moth ? 0.5 : 0.8) + 0.5 * sin(turns) + 0.35 * sin(turns * 0.37 + 2.0)) * aJ.y;
    // (And each rests now and then: some of a company are always dark.)
    if (!moth) glow *= smoothstep(-0.95, -0.6, sin(uTime * (0.11 + 0.07 * odd(n + 12.0)) + odd(n + 13.0) * 6.3));
    if (n > here - 0.5) glow = 0.0;
    vec3 ink = moth ? vec3(1.0, 0.86, 0.60) : mix(vec3(0.85, 1.0, 0.36), vec3(1.0, 0.86, 0.38), odd(n + 9.0));
    if (glow <= 0.0) size = 0.0;
    else if (!pool) {
      size = 1.5 * uDot.x + 0.002;
      vInk = vec4(ink * glow * (moth ? 1.0 : 2.1), 0.0);
    } else if (!moth && uDot.y > 0.5) {
      // Laid on the land, wider and fainter the higher it flies; on water it is broken by the ripples.
      ivec2 cell = ivec2(floor(p.xy - uGrid.xy));
      int k = int(texelFetch(uCells, clamp(cell, ivec2(0), ivec2(uGrid.zw) - 1), 0).r * 255.0 + 0.5);
      bool water = k >= ${T.SHALLOW} && k <= ${T.UNDERWATER};
      float high = p.z - groundOf(p.xy).r;
      // (A ball of light about the place under it, and PUFF_FS lights the land that is in it. A square laid flat has the land's own bumps through it:
      // holes with sharp edges in the light, that look like shadows. So the ball stands before the land, too.)
      p.z = groundOf(p.xy).r;
      vPool = vec4(p, (0.13 + 0.45 * high) * (water ? 0.8 : 1.0));
      size = vPool.w * 1.1;
      nearer = vPool.w + 0.1;
      // (Where many lie over each other each is fainter: the ground is no lighter under fifteen than under a few.)
      vInk = vec4(ink * glow * (water ? 0.19 : 0.115) * (1.25 - 1.6 * high) * min(1.0, 1.9 / sqrt(all)), 0.0);
      glint = water;
    }
  } else if (what == ${Puff.LAMP} && n < 1.5) {
    size = n < 0.5 ? 0.16 : 1.0;
    vInk = vec4(vec3(2.6, 1.7, 0.7) * (n < 0.5 ? 1.3 : 0.16) * aJ.y * there, 0.0);
  }
  else if (what == ${Puff.TORCH} && n < 5.5) {
    // On the wall: a small flame, and its light on the rock round it.
    float glim = 1.0 + 0.13 * sin(uTime * 8.0 + aJ.x * 50.0) + 0.09 * sin(uTime * 19.0 + aJ.x * 20.0);
    if (n < 1.5) {
      p.z += n < 0.5 ? 0.08 : -aI.z + 0.05;
      if (n > 0.5) p += vec3(aC.xy * 0.5, 0.0);
      else size = 0.34;
      vInk = vec4(vec3(1.5, 0.6, 0.16) * (n < 0.5 ? 0.2 : 0.26) * glim * aJ.y, 0.0);
    } else {
      float age = fract(uTime * (1.1 + 0.4 * odd(n)) + odd(n + 3.0));
      p.xy += (vec2(odd(n + 7.0), odd(n + 11.0)) - 0.5) * 0.03;
      p.z += 0.13 * age;
      size = mix(0.055, 0.016, age);
      vInk = vec4(mix(vec3(3.4, 1.7, 0.45), vec3(2.2, 0.5, 0.08), age) * smoothstep(0.0, 0.15, age) * (1.0 - age) * aJ.y, 0.0);
    }
  } else if (what == ${Puff.EMBER} && n < 7.5) {
    // Over lava: sparks that wander up and go out.
    float pace = 0.10 + 0.08 * odd(n), age = fract(uTime * pace + odd(n + 3.0)), turn = floor(uTime * pace + odd(n + 3.0));
    p.xy += (vec2(odd(n + 7.0 + turn), odd(n + 11.0 + turn)) - 0.5) * 0.7 + 0.05 * sin(uTime * 0.9 + vec2(0.0, 1.7) + n * 2.3) * age;
    p.z += 0.62 * age - 0.05;
    size = mix(0.030, 0.012, age);
    vInk = vec4(mix(vec3(3.2, 1.3, 0.30), vec3(1.8, 0.35, 0.05), age) * smoothstep(0.0, 0.08, age) * (1.0 - age) * aJ.y, 0.0);
  } else if (what == ${Puff.SPRAY} && n < 7.5) {
    // The mist at a waterfall's foot: it wells up and out, and is gone.
    float age = fract(uTime * 0.16 + odd(n + 2.0));
    vec2 way = vec2(odd(n + 7.0), odd(n + 11.0)) - 0.5;
    p.xy += way * (0.5 + 0.35 * age) + uWind.xy * uWind.z * 0.18 * age * age;
    p.z += 0.03 + 0.24 * age * (1.0 - 0.35 * age);
    size = mix(0.07, 0.21, age);
    vInk = vec4(uSkyCol * 0.18, 0.34 * aJ.y * smoothstep(0.0, 0.2, age) * (1.0 - age));
  } else if (what == ${Puff.MIST}) {
    // The air under a great fall that a place has made itself (Fall.own): white, soft and still.
    float a = n * 0.2 - 1.0;
    p += vec3(a * 1.10, 0.10 + (odd(n + 7.0) - 0.5) * 0.85, 0.16 + 0.26 * odd(n + 11.0) * (1.0 - 0.5 * a * a));
    size = 0.42 + 0.22 * odd(n + 17.0);
    // (Before the rock and the water it lies on, or they would cut it.)
    nearer = 0.8;
    vInk = vec4(uSkyCol * 0.42, 0.33 * aJ.y);
  } else if (what == ${Puff.SHADE} && n < 0.5) {
    p += vec3(aC.xy * aJ.y * 0.72, 0.0);
    vInk = vec4(0.0, 0.0, 0.0, -0.24);
  } else if (what == ${Puff.RING} && n < 0.5) {
    // A fish has been up: all its rings are on one quad (aJ.x: how far they go, rooms). A stream takes them along and draws them out.
    vec2 way = texelFetch(uFlow, clamp(ivec2(floor(aI.xy - uGrid.xy)), ivec2(0), ivec2(uGrid.zw) - 1), 0).rg * 2.0 - 1.0;
    p += vec3(aC.xy * aJ.x * 1.15, 0.02);
    p.xy += way * dot(aC.xy, way) * aJ.x * 0.25 + way * aJ.y * 0.35;
    vInk = vec4(vec3(0.31, 0.35, 0.39) * (uSunCol * 0.3 + uSkyCol), 0.0);
  } else if (what == ${Puff.DRIP} && n < 2.5) {
    // A drop from the roof now and then, each at a pace of its own (dripsIn), and its ring on the wet floor.
    float every = ${DRIP.every}.0 + ${DRIP.more}.0 * aJ.x, t = fract(uTime / every + aJ.x * 7.0) * every;
    if (n < 0.5 && t < ${DRIP.falls}) {
      float gone = t / ${DRIP.falls};
      p.z += 0.62 * (1.0 - gone * gone);
      size = 0.022;
      vInk = vec4(vec3(0.75, 0.95, 1.15) * aJ.y, 0.0);
    } else if (n > 0.5) {
      float age = (t - ${DRIP.falls}) / ${DRIP.ring} * 1.2 - (n - 1.0) * 0.2;
      if (age > 0.0 && age < 1.0) {
        p += vec3(aC.xy * mix(0.02, 0.15, sqrt(age)), 0.025);
        vInk = vec4(vec3(0.42, 0.50, 0.58) * (1.0 - age) * aJ.y, 0.0);
      }
    }
  } else if (what == ${Puff.DUST}) {
    // Dust that hangs in the light one carries: each mote slowly down and round.
    float t = uTime * (0.012 + 0.014 * odd(n)) + odd(n + 5.0), down = fract(t), turn = floor(t);
    p.xy += (vec2(odd(n + turn), odd(n + 20.0 + turn)) - 0.5) * 1.5 + vec2(sin(uTime * 0.21 + n * 2.0), cos(uTime * 0.17 + n * 3.0)) * 0.10;
    p.z += 0.08 + 0.55 * (1.0 - down);
    size = 0.010 + 0.007 * odd(n + 9.0);
    vInk = vec4(vec3(0.85, 0.62, 0.34) * smoothstep(0.0, 0.15, down) * smoothstep(1.0, 0.8, down) * aJ.y, 0.0);
  } else if (what == ${Puff.SPARK} && n < 4.5) {
    // Sparks over a fire: up, to and fro, and out.
    float t = uTime * (0.22 + 0.16 * odd(n)) + odd(n + 3.0), age = fract(t), k = odd(n + floor(t));
    p.xy += (vec2(k, odd(n + 13.0 + floor(t))) - 0.5) * (0.10 + 0.22 * age) + vec2(sin(age * 9.0 + n * 2.0), cos(age * 7.0 + n)) * 0.03;
    p.z += 0.12 + (0.40 + 0.25 * k) * age;
    size = 0.013 * (1.0 - 0.5 * age);
    vInk = vec4(vec3(2.6, 0.95, 0.20) * smoothstep(0.0, 0.1, age) * (1.0 - age) * step(0.35, k) * aJ.y, 0.0);
  } else if (what == ${Puff.LEAF} && n < 9.5) {
    // Leaves and dust that a gust takes over the square now and then, each square at a time of its own.
    float every = ${LEAVES.every}.0 + ${LEAVES.more}.0 * aJ.x, t = fract(uTime / every + aJ.x * 7.0) * every, a = t / ${LEAVES.last} - 0.18 * odd(n + 4.0);
    if (a > 0.0 && a < 0.82) {
      float k = a / 0.82, up = sin(3.1416 * k);
      p.xy += (vec2(odd(n), odd(n + 9.0)) - 0.5) * 0.62 + uWind.xy * (k - 0.45) * (1.0 + 0.7 * odd(n + 2.0)) + vec2(sin(t * 2.6 + n * 2.0), cos(t * 2.1 + n * 1.3)) * 0.13 * up;
      p.z += 0.03 + 0.20 * up * odd(n + 6.0) * (0.6 + 0.4 * sin(t * 3.7 + n));
      size = (n > 6.5 ? 0.060 : 0.022) * (0.8 + 0.5 * odd(n + 8.0));
      vec3 leaf = mix(vec3(0.42, 0.22, 0.05), vec3(0.50, 0.38, 0.08), odd(n + 5.0));
      vInk = vec4(n > 6.5 ? vec3(0.40, 0.33, 0.24) : leaf, 2.0 + aJ.y * (n > 6.5 ? 0.22 : 0.95) * smoothstep(0.0, 0.12, k) * smoothstep(1.0, 0.8, k));
    }
  } else if (what == ${Puff.SMITH} && n < 9.5) {
    // A smithy: the hammer falls some times, and sparks go up its chimney.
    float every = ${SPARKS.every}.0 + ${SPARKS.more}.0 * aJ.x, t = fract(uTime / every + aJ.x * 5.0) * every, a = t / ${SPARKS.last} - 0.45 * floor(n / 3.3) / 2.0;
    if (a > 0.0 && a < 0.55) {
      float k = a / 0.55;
      p.xy += (vec2(odd(n + 1.0), odd(n + 7.0)) - 0.5) * 0.40 * k + uWind.xy * uWind.z * 0.35 * k * k;
      p.z += 0.04 + (0.30 + 0.35 * odd(n + 3.0)) * k * (1.5 - 0.7 * k);
      size = 0.026 * (1.0 - 0.5 * k);
      vInk = vec4(vec3(4.2, 1.7, 0.40) * (1.0 - k) * there * aJ.y, 0.0);
    }
  }
  vC = aC.xy;
  vS = what == ${Puff.RING} ? vec2(aJ.x, 2.0 + aJ.y) : vec2(aJ.x + n * 0.37, what == ${Puff.DRIP} && n > 0.5 ? 1.0 : glint ? 0.25 : what == ${Puff.SMOKE} ? -odd(100.0) : 0.0);
  p += (uRight * aC.x + uTop * aC.y) * size;
  vP = p;
  gl_Position = uView * vec4(p + normalize(uEye.xyz - p) * nearer, 1.0);
  // (What it comes from is not seen: no smoke from a house nobody has found.)
  if ((vInk.a == 0.0 && vInk.r <= 0.0) || unseen(aI.xy) > 0.3) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const PUFF_FS = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uNoise, uPaint;
uniform float uTime;
uniform highp sampler2D uGround;
uniform vec4 uGrid;
${LIGHT_GLSL}
flat in vec4 vPool;
in vec3 vP;
in vec2 vC;
in vec4 vInk;
flat in vec2 vS;
out vec4 o;
${HIDDEN}
// Rings on water: three after each other, not evenly, each slower, thinner and fainter the farther out, bent and broken by the ripples, and none on the shore.
float rings(float age, float far) {
  float r = length(vC) * 1.15 * far, dot_ = fwidth(r), s = 0.0, lot = fract(far * 57.3);
  float bent = texture(uNoise, vP.xy * 0.21 + uTime * 0.004).b * 0.65 + texture(uNoise, vP.xy * 0.63 - uTime * 0.006).b * 0.35 - 0.5;
  for (float i = 0.0; i < 3.0; i++) {
    float late = i * (0.13 + 0.05 * lot) + (i > 1.5 ? 0.09 * (1.0 - lot) : 0.0), u = (age - late) / (1.0 - late);
    if (u <= 0.0 || u >= 1.0) continue;
    float at = far * (1.0 - 0.22 * i) * pow(u, 0.8), thin = mix(0.034, 0.018, u), wide = max(thin, 0.9 * dot_);
    float d = (r - at + bent * 0.24 * at) / wide;
    s += exp(-d * d) * thin / wide * smoothstep(0.02, 0.34, u) * pow(1.0 - u, 1.4) * (0.62 - 0.17 * i);
  }
  float broken = texture(uNoise, vP.xy * 0.9 + uTime * 0.008).b;
  float water = smoothstep(0.58, 0.82, texture(uPaint, (vP.xy - uGrid.xy) / uGrid.zw).a);
  return s * (0.35 + 1.0 * smoothstep(0.36, 0.62, broken)) * (0.8 + 0.3 * dot(vC, normalize(uSunDir.xy + 1e-4))) * water;
}
void main() {
  float r = dot(vC, vC);
  vec3 at = vP;
  if (vPool.w > 0.0) {
    // Where one sees the land here: the first of it that is met on the way through the ball.
    vec3 way = normalize(vP - uEye.xyz), mid = vP + way * dot(vPool.xyz - vP, way);
    if (dot(mid - vPool.xyz, mid - vPool.xyz) > vPool.w * vPool.w) discard;
    float was = 1.0;
    r = 2.0;
    if (vPool.w > 0.4) {
      // (A fire's is large and the land in it is even enough: straight down the way to the height there is there, twice.)
      at = mid;
      for (int i = 0; i < 2; i++) at += way * (at.z - textureLod(uGround, (at.xy - uGrid.xy) / uGrid.zw, 0.0).r) / max(-way.z, 0.35);
      r = dot(at - vPool.xyz, at - vPool.xyz) / (vPool.w * vPool.w);
    } else for (int i = -4; i < 5; i++) {
      vec3 q = mid + way * vPool.w * 0.25 * float(i);
      float over = q.z - textureLod(uGround, (q.xy - uGrid.xy) / uGrid.zw, 0.0).r;
      if (over <= 0.0) {
        if (i > -4) at = q - way * vPool.w * 0.25 * (over / min(over - was, -1e-5)), r = dot(at - vPool.xyz, at - vPool.xyz) / (vPool.w * vPool.w);
        break;
      }
      was = over;
    }
  }
  if (r > 1.0 || hidden()) discard;
  float soft = (1.0 - r) * (1.0 - r);
  if (vS.y > 1.5) soft = rings(vS.y - 2.0, vS.x);
  else if (vS.y > 0.5) soft = smoothstep(0.16, 0.0, abs(sqrt(r) - 0.82));
  else if (vS.y > 0.1) soft *= 0.5 + 1.8 * smoothstep(0.42, 0.72, texture(uNoise, at.xy * vec2(0.31, 0.83) + uTime * 0.006).b);
  float gone = 1.0 - unseen(vP.xy);
  if (vInk.a < 0.0) o = vec4(0.0, 0.0, 0.0, -vInk.a * soft * gone);
  else if (vInk.a > 1.5) o = vec4(shown(misty(vInk.rgb * (uSkyCol + uSunCol * 0.32), vP, 0.0)), 1.0) * (vInk.a - 2.0) * smoothstep(1.0, 0.45, r) * gone;
  else if (vInk.a > 0.0) {
    // Smoke: lit from the sun's side, eaten at its rim.
    float n = texture(uNoise, vC * 0.11 + vS.x).b;
    float a = clamp(soft * 1.5 * smoothstep(0.15, 0.75, n + soft * 0.5), 0.0, 1.0) * vInk.a;
    vec3 c = mix(vec3(0.66, 0.68, 0.74), vec3(0.47, 0.45, 0.43), clamp(-vS.y, 0.0, 1.0)) * (uSkyCol * 1.25 + uSunCol * (0.24 + 0.2 * (vC.y * 0.5 + n))) + vInk.rgb;
    o = vec4(shown(misty(c, vP, 0.0)), 1.0) * a * gone;
  } else {
    vec3 c = vInk.rgb * soft;
    o = vec4(c / (1.0 + c) * gone, 0.0);
  }
}`;

const enum Thing { BIRD, FLAG, SAILS, WASH, COCK }
const THING_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec4 aI; // x, y, z, turned
layout(location = 2) in vec3 aJ; // size, seed, as high as it says (1) or over the ground (0, or below: its house)
uniform mat4 uView;
uniform highp int uWhat;
uniform vec3 uWind;
uniform vec2 uBlown; // how far the sails have turned and a cloth's folds have run
uniform float uOut;  // how much of the washing is out
${GUST_GLSL}
uniform float uTime;
uniform highp sampler2D uGround;
uniform vec4 uGrid;
vec4 groundOf(vec2 p) { return texture(uGround, (p - uGrid.xy) / uGrid.zw); }
${SIGHT_GLSL}
${GREY_AT}
uniform highp sampler2D uFar;
out vec3 vP;
out vec2 vAt;
flat out vec2 vOf; // a bird's kind, or the part of a thing; its seed
flat out float vGrey;
void main() {
  vec3 q = aAt;
  float turned = aI.w, blows = uWhat == ${Thing.BIRD} ? 0.0 : gust(aI.xy), now = uGust.w;
  vOf = vec2(aAt.y, aJ.y);
  vGrey = 0.0;
  if (uWhat == ${Thing.BIRD}) {
    // It beats its wings some times, and glides.
    // (Geese and crows row, a gull less, a bird of prey hangs on its wings; a pigeon claps.)
    float kind = floor(aJ.y * 0.5), own = aJ.y - 2.0 * kind;
    vOf = vec2(kind, own);
    vGrey = uGrey > 0.0 ? 0.8 * greyAt(textureLod(uFar, (aI.xy - uGrid.xy) / uGrid.zw, 0.0).r * 32.0) : 0.0;
    float t = uTime * 1.1 + own * 9.0;
    float beat = smoothstep(-0.2, 0.3, sin(t * 0.9 + own * 20.0));
    beat = kind == ${PIGEON}.0 ? 1.25 : beat * (kind == 4.0 ? 0.22 : kind == 3.0 ? 0.6 : 1.0);
    float w = abs(q.x);
    // (One that flies by close to the eye would hide the room one is in.)
    q *= smoothstep(1.5, 4.0, distance(aI.xyz, uFrom));
    q.z += w * (0.16 + beat * 0.62 * sin(uTime * (kind == ${PIGEON}.0 ? 17.0 : kind == 0.0 ? 7.5 : 11.0) + own * 30.0 - w * 1.1));
  } else if (uWhat == ${Thing.FLAG}) {
    float along = q.x;
    q.y += along * 0.42 * sin(uBlown.y - along * 7.0 + aJ.y * 9.0) * (0.30 + 0.45 * uWind.z + 0.30 * blows);
    // It points the way the wind goes, and swings a little.
    turned = atan(uWind.y, uWind.x) + 0.20 * sin(now * 0.9 + aJ.y * 20.0) + 0.09 * sin(now * 2.1 + aJ.y * 50.0) + 0.12 * blows * sin(now * 1.37 + aJ.y * 33.0);
    q.z -= along * along * 0.42 * (1.0 - min(1.0, uWind.z + 0.6 * blows));
  } else if (uWhat == ${Thing.WASH}) {
    // Clothes swing from the line, each a little after the other; in rain and at night they are in (each line at its own hour).
    float line = 0.25 - 0.022 * (1.0 - q.x * q.x / 0.0289), low = max(0.0, line - q.z) * (aAt.y > 1.5 ? step(aJ.y * 0.8 + 0.1, uOut) : 1.0);
    q.y = 0.0;
    if (aAt.y > 1.5) {
      float swing = (0.10 + 0.45 * blows + 0.35 * uWind.z) * (0.75 + 0.45 * sin(uBlown.y + aAt.y * 1.7 + aJ.y * 20.0) + 0.25 * sin(2.0 * uBlown.y + aAt.y * 2.9 - low * 25.0));
      vec2 side = vec2(-sin(turned), cos(turned));
      q.y = low * swing * (dot(side, uWind.xy) < 0.0 ? -1.0 : 1.0);
      q.x += low * 0.14 * sin(uBlown.y + aAt.y * 2.3 + aJ.y * 9.0) * blows;
      q.z = line - low * sqrt(max(0.2, 1.0 - min(0.8, swing * swing)));
    }
  } else if (uWhat == ${Thing.COCK}) {
    q.y = 0.0;
    turned = atan(-uWind.y, -uWind.x) + (0.10 + 0.50 * blows) * sin(now * 1.03 + aJ.y * 31.0) + 0.15 * blows * sin(now * 3.1 + aJ.y * 17.0);
  } else {
    // (Its y is in rooms, so that small sails stand as far out. A ruin's stand still, and two of them have lost their canvas.)
    bool dead = aJ.y < 0.0;
    vec2 k = abs(q.xz);
    if (dead && (k.x > k.y ? q.x : q.z) < 0.0) q.xz = clamp(q.xz, k.x > k.y ? vec2(-1.0, -0.02) : vec2(-0.02, -1.0), k.x > k.y ? vec2(1.0, 0.02) : vec2(0.02, 1.0));
    float a = dead ? 0.35 - aJ.y : uBlown.x + aJ.y * 6.3;
    q.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * q.xz;
    q.y /= aJ.x;
  }
  float c = cos(turned), s = sin(turned);
  vAt = uWhat == ${Thing.BIRD} ? aAt.xy : aAt.xz;
  // (With a house that is cut low they sink, and grow small.)
  float foot = aJ.z < 0.5 ? groundOf(aI.xy).r : 0.0, there = 1.0;
  if (aJ.z < -0.5) there = clamp((stand(vec3(aI.xy, foot + aI.z), foot, -aJ.z, aI.xy) - foot) / aI.z, 0.0, 1.0), there = max(there, whole);
  vec3 p = aI.xyz * vec3(1.0, 1.0, there) + vec3(c * q.x - s * q.y, s * q.x + c * q.y, q.z) * aJ.x * smoothstep(0.12, 0.9, there);
  p.z += foot;
  vP = p;
  gl_Position = uView * vec4(p, 1.0);
}`;
const THING_FS = /* glsl */ `#version 300 es
precision highp float;
uniform highp int uWhat;
${LIGHT_GLSL}
uniform float uGrey;
${GREY_GLSL}
in vec3 vP;
in vec2 vAt;
flat in vec2 vOf;
flat in float vGrey;
out vec4 o;
${HIDDEN}
// A goose, a bat, a crow, a gull, a bird of prey, a pigeon: the body, and the wings' ends.
vec3 bird(float x) {
  float end = smoothstep(0.55, 0.85, abs(x));
  int k = int(vOf.x + 0.5);
  if (k == 1) return vec3(0.05);
  if (k == 2) return vec3(0.030, 0.031, 0.038);
  if (k == 3) return mix(vec3(0.70, 0.71, 0.72), vec3(0.10), end);
  if (k == 4) return mix(vec3(0.17, 0.105, 0.055), vec3(0.055, 0.040, 0.030), end);
  if (k == ${PIGEON}) return mix(vOf.y < 0.3 ? vec3(0.66, 0.65, 0.62) : vec3(0.36, 0.38, 0.44), vec3(0.13, 0.14, 0.17), end);
  return mix(vec3(0.34, 0.31, 0.27), vec3(0.06), end);
}
vec3 cloth() {
  if (vOf.x < 0.5) return vec3(0.115, 0.075, 0.042);
  if (vOf.x < 1.5) return vec3(0.30, 0.25, 0.15);
  float k = fract(vOf.x * 0.37 + vOf.y * 5.0);
  return k < 0.45 ? vec3(0.66, 0.63, 0.56) : k < 0.62 ? vec3(0.17, 0.24, 0.36) : k < 0.80 ? vec3(0.44, 0.13, 0.08) : vec3(0.50, 0.38, 0.14);
}
// Canvas laced to a lattice of laths, patched and weathered.
vec3 sail() {
  vec2 q = abs(vAt);
  float r = max(q.x, q.y), w = min(q.x, q.y);
  float lath = max(smoothstep(0.42, 0.46, abs(fract(r * 8.0) - 0.5)), max(smoothstep(0.014, 0.008, abs(w - 0.13)), max(max(step(w, 0.022), step(r, 0.05)), smoothstep(0.224, 0.23, w))));
  float patch_ = fract(sin(dot(vec2(floor(r * 8.0 + 0.5), step(0.13, w)), vec2(12.9, 78.2))) * 437.5);
  return mix(mix(vec3(0.225, 0.180, 0.120), vec3(0.300, 0.255, 0.180), patch_), vec3(0.075, 0.048, 0.028), lath);
}
// (The kept land's picture has one sample a dot, so a cloth's and a sail's edges are drawn soft.)
float edge() {
  if (uWhat == ${Thing.BIRD} || uWhat == ${Thing.COCK}) return 1.0;
  vec2 d;
  if (uWhat == ${Thing.WASH}) {
    if (vOf.x < 1.5) return 1.0;
    vec3 c = ${CLOTHES.map(([x, w, l], i) => `${i < 3 ? `vOf.x < ${i + 2}.5 ? ` : ''}vec3(${x}, ${(w / 2).toFixed(4)}, ${l.toFixed(3)})`).join(' : ')};
    vec2 f = max(fwidth(vAt), vec2(1e-5));
    return clamp((c.y - abs(vAt.x - c.x)) / f.x + 0.35, 0.0, 1.0) * clamp((vAt.y - 0.25 + 0.022 * (1.0 - vAt.x * vAt.x / 0.0289) + c.z) / f.y + 0.35, 0.0, 1.0);
  }
  if (uWhat == ${Thing.FLAG}) d = vAt.x < 0.0 ? vec2(min(-vAt.x, vAt.x + 0.05), 1.0) : vec2(0.8 - vAt.x, min(vAt.y - 0.02 - 0.09 * vAt.x, 0.36 - 0.09 * vAt.x - vAt.y));
  else {
    bool lies = abs(vAt.x) > abs(vAt.y);
    float r = lies ? abs(vAt.x) : abs(vAt.y), w = lies ? vAt.y * sign(vAt.x) : -vAt.x * sign(vAt.y);
    if (r < 0.06) return 1.0;
    d = vec2(1.0 - r, min(w + 0.02, 0.24 - w));
  }
  vec2 dot_ = max(fwidth(vAt), vec2(1e-5));
  float f_ = uWhat == ${Thing.FLAG} ? dot_.x : max(dot_.x, dot_.y);
  return clamp(d.x / f_ + 0.35, 0.0, 1.0) * clamp(d.y / (uWhat == ${Thing.FLAG} ? dot_.y : f_) + 0.35, 0.0, 1.0);
}
void main() {
  if (unseen(vP.xy) > 0.6 || hidden()) discard;
  vec3 n = normalize(cross(dFdx(vP), dFdy(vP)));
  if (dot(n, uEye.xyz - vP) < 0.0) n = -n;
  vec3 a = uWhat == ${Thing.BIRD} ? bird(vAt.x) : uWhat == ${Thing.WASH} ? cloth() : uWhat == ${Thing.COCK} ? (vOf.x < 0.5 ? vec3(0.07) : vec3(0.62, 0.42, 0.12)) : uWhat == ${Thing.FLAG} ? (vAt.x < 0.0 ? vec3(0.10, 0.065, 0.035) : mix(vec3(0.42, 0.05, 0.035), vec3(0.6, 0.42, 0.12), step(0.56, abs(vAt.x - 0.4) * 0.5 + 0.42))) : sail();
  o = vec4(greyed(shown(misty(lit(a, n, vP, 1.0, 1.0), vP, 0.0)), vGrey), 1.0) * edge();
}`;

/** Two wings and a tail; it flies along y. */
const BIRD = [
  [0, 0.16, 0], [0, -0.14, 0], [0.42, 0.06, 0], [0.42, 0.06, 0], [0, -0.14, 0], [0.95, -0.14, 0],
  [0, -0.14, 0], [0, 0.16, 0], [-0.42, 0.06, 0], [0, -0.14, 0], [-0.42, 0.06, 0], [-0.95, -0.14, 0],
  [0, 0.34, 0], [-0.07, 0.05, 0], [0.07, 0.05, 0], [0, -0.1, 0], [0.11, -0.36, 0], [-0.11, -0.36, 0],
].flat();
/** A pole and a cloth of some folds. */
const flag = (): number[] => {
  const out: number[] = [];
  const quad = (x0: number, x1: number, z0: number, z1: number, y = 0): void => void out.push(x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z0, x1, y, z1, x0, y, z1);
  quad(-0.05, 0, -1.1, 0.42);
  for (let i = 0; i < 6; i++) quad(i / 7.5, (i + 1) / 7.5, 0.02 + 0.012 * i, 0.36 - 0.012 * i);
  return out;
};
/** Four sails on an axle, that turn about y before a mill whose middle is at 0. */
const sails = (): number[] => {
  const out: number[] = [];
  // The axle, out of the mill's cap.
  for (let i = 0; i < 6; i++) {
    const [p, q] = [i, i + 1].map((n) => [0.042 * Math.cos((n * Math.PI) / 3), 0.042 * Math.sin((n * Math.PI) / 3)]) as [number[], number[]];
    out.push(p[0]!, -0.15, p[1]!, q[0]!, -0.15, q[1]!, q[0]!, -0.52, q[1]!, p[0]!, -0.15, p[1]!, q[0]!, -0.52, q[1]!, p[0]!, -0.52, p[1]!, p[0]!, -0.52, p[1]!, q[0]!, -0.52, q[1]!, 0, -0.53, 0);
  }
  for (let i = 0; i < 4; i++) {
    const [c, s] = [Math.cos((i * Math.PI) / 2), Math.sin((i * Math.PI) / 2)];
    const at = (r: number, w: number): number[] => [c * r - s * w, w < 0.021 ? -0.496 : -0.49, s * r + c * w];
    for (const [r0, r1, w0, w1] of [[0, 1, -0.02, 0.02], [0.22, 0.96, 0.02, 0.24]] as const) out.push(...at(r0, w0), ...at(r1, w0), ...at(r1, w1), ...at(r0, w0), ...at(r1, w1), ...at(r0, w1));
  }
  return out;
};

/** Houses or paving on at least a third of the cells round about. */
function inTown(o: World, x: number, y: number): boolean {
  let n = 0;
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
    const r = o.room[(y + j - o.y0) * o.w + x + i - o.x0] ?? -1;
    if (r >= 0 && (o.inside[r] === BUILDING || o.map.terrain[r] === T.CITY)) n++;
  }
  return n > 8;
}

export class Life {
  private readonly puffs: Program;
  private readonly things: Program;
  private readonly soft: Mesh;
  private readonly shapes: readonly Mesh[];
  /** By chunk: x, y, over the ground, what, seed, its house from 1, or below 0 its cave. */
  private spots = new Map<number, number[]>();
  /** Flags and sails by chunk: what, x, y, over the ground, turned, size, seed, group. */
  private still = new Map<number, number[]>();
  private world: World | null = null;
  private caves: ArrayLike<number> | null = null;
  private readonly p = new Floats();
  private readonly t = [new Floats(), new Floats(), new Floats(), new Floats(), new Floats()] as const;
  /** Roofs of towns, where pigeons sit, by chunk: x, y, over the ground, house; and those in the picture. */
  private roofs = new Map<number, number[]>();
  /** Lamps in streets and gardens: x, y, how high it burns. */
  private readonly lamps = new Map<number, number[]>();
  /** The land's cells (bake.ts), for what must know where there is water. */
  cells: WebGLTexture | null = null;
  /** Which way it runs (flow.ts), and the land's colours, with how much water there is. */
  flow: WebGLTexture | null = null;
  paint: WebGLTexture | null = null;
  /** Places with a lot under `last` have their fireflies; when that was so, s. */
  private lot = { at: -1, last: ALL };
  private seen: number[] = [];
  /** Where the last fish came up. */
  private readonly risen: ({ turn: number; at: readonly [number, number] | null; until: number } | undefined)[] = [];
  private pigeons: { turn: number; at: readonly number[] | null } | null = null;
  /** The flock that flies: when it came, where from and whereto. */
  private flock: { turn: number; from: readonly [number, number]; to: readonly [number, number]; n: number; far: number; who: Flock } | null = null;

  constructor(private readonly gl: GL) {
    this.puffs = new Program(gl, 'smoke', PUFF_VS, PUFF_FS);
    this.things = new Program(gl, 'moving things', THING_VS, THING_FS);
    const quads: number[] = [];
    for (let n = 0; n < PUFFS; n++) for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) quads.push(x!, y!, n);
    this.soft = new Mesh(gl, [[0, 3]], new Float32Array(quads), null, [[1, 4], [2, 2]]);
    this.shapes = [BIRD, flag(), sails(), washing(), weathercock()].map((s) => new Mesh(gl, [[0, 3]], new Float32Array(s), null, [[1, 4], [2, 3]]));
  }

  /** `data`: the smoke of the houses; `mills`: the sails, as `Placed` (dusk/place.ts) says; `cloths`: washing, `cocks`: weathercocks (dusk/index.ts). */
  *setWorld(o: World, grown: Grown, { smoke: data, mills, cloths, cocks, lamps }: Readonly<Record<'smoke' | 'mills' | 'cloths' | 'cocks' | 'lamps', Float32Array>>): Slow {
    this.clear();
    const { map } = o;
    const chunk = (x: number, y: number): number => Math.floor((y - o.y0) / CHUNK) * grown.cols + Math.floor((x - o.x0) / CHUNK);
    const put = (of: Map<number, number[]>, x: number, y: number, ...v: number[]): void => {
      const c = chunk(x, y);
      const l = of.get(c);
      if (l) l.push(...v);
      else of.set(c, v);
    };
    // (A smithy's house, by what its room is called.)
    const smiths = new Set<number>();
    for (let r = 0; r < map.roomCount; r++) if (o.inside[r] === BUILDING && (SAYS.smith.test(map.names[r]!) || map.mobFlags[r]! & SMITHS) && !SAYS.cold.test(map.names[r]!) && grown.home(r)) smiths.add(grown.group[r]! + 1);
    yield;
    for (let i = 0; i < data.length; i += EACH) {
      if (i % (EACH * 512) === 0) yield;
      const [x, y, turn, sx, sy, sz, , group] = data.subarray(i, i + EACH) as unknown as number[];
      const [c, s] = [Math.cos(turn!), Math.sin(turn!)];
      const [u, v] = [0.255 * sx!, 0.115 * sy!];
      put(this.spots, x!, y!, x! + c * u - s * v, y! + s * u + c * v, sz!, Puff.SMOKE, chance(Math.floor(x!), Math.floor(y!), 77), group!);
      if (smiths.has(group!)) put(this.spots, x!, y!, x!, y!, sz!, Puff.SMITH, chance(Math.floor(x!), Math.floor(y!), 97), group!);
      if (inTown(o, Math.floor(x!), Math.floor(y!))) put(this.roofs, x!, y!, x!, y!, sz!, group!);
    }
    for (let i = 0; i < lamps.length; i += 3) put(this.lamps, lamps[i]!, lamps[i + 1]!, lamps[i]!, lamps[i + 1]!, lamps[i + 2]!);
    for (let i = 0; i < cloths.length; i += 4) put(this.still, cloths[i]!, cloths[i + 1]!, Thing.WASH, cloths[i]!, cloths[i + 1]!, 0, cloths[i + 2]!, cloths[i + 3]!, 0.99 * chance(Math.floor(cloths[i]!), Math.floor(cloths[i + 1]!), 98), 0);
    for (let i = 0; i < cocks.length; i += 5) put(this.still, cocks[i]!, cocks[i + 1]!, Thing.COCK, cocks[i]!, cocks[i + 1]!, cocks[i + 2]!, 0, 0.165, cocks[i + 3]!, cocks[i + 4]!);
    for (let i = 0; i < mills.length; i += 7) put(this.still, mills[i]!, mills[i + 1]!, Thing.SAILS, ...mills.subarray(i, i + 7));
    perils(o);
    for (let r = 0; r < map.roomCount; r++) {
      if (r % 256 === 0) yield;
      if (map.z[r] !== 0) continue;
      const [x, y] = [map.x[r]!, map.y[r]!];
      const name = map.names[r]!;
      const seed = chance(x, y, 78);
      // (A hobbit's hole made as a house has its own hearth and lamps.)
      if (grown.hole(r)) continue;
      if (inRock(o.inside[r]!)) {
        const what = burns(map, r);
        const under = -1 - grown.cave[r]!; // (below 0: a cave)
        if (burning(perils(o)[r]!)) put(this.spots, x, y, x + 0.5, y + 0.5, 0, Puff.EMBER, seed, under);
        if (what === 'fire' && !gapes(perils(o)[r]!)) put(this.spots, x, y, x + FIRE_AT[0], y + FIRE_AT[1], 0, Puff.FIRE, seed, under), put(this.spots, x, y, x + FIRE_AT[0], y + FIRE_AT[1], 0, Puff.SPARK, chance(x, y, 86), under);
        // (By a wall, where nobody stands in the way.)
        if (!perils(o)[r] && (damp(map, r) || DAMP.test(name))) put(this.spots, x, y, x + 0.5 + (chance(x, y, 87) < 0.5 ? -1 : 1) * 0.31, y + 0.5 + (chance(x, y, 88) - 0.5) * 0.6, 0, Puff.DRIP, chance(x, y, 89), under);
        if (isHall(o, r)) {
          const d = torchOn(o, r, seed);
          if (d >= 0) put(this.spots, x, y, x + 0.5 + DX[d]! * 0.39 + (d < 2 ? torchAlong(o, r) : 0), y + 0.5 + DY[d]! * 0.39 + (d < 2 ? 0 : torchAlong(o, r)), 0.23, Puff.TORCH, chance(x, y, 90 + d), under);
          continue;
        }
        for (const d of torchesOf(o, r)) put(this.spots, x, y, x + torchSpot(d)[0], y + torchSpot(d)[1], 0.2, Puff.TORCH, chance(x, y, 90 + d), under);
        continue;
      }
      if (map.terrain[r] === T.CITY && o.inside[r] === OUTSIDE && chance(x, y, 99) < 0.3) put(this.spots, x, y, x + 0.5, y + 0.5, 0, Puff.LEAF, chance(x, y, 100), 0);
      if (campAt(o, r)) put(this.spots, x, y, x + CAMP_AT[0], y + CAMP_AT[1], 0.01, Puff.FIRE, seed, 0);
      if (SAYS.light.test(name)) put(this.spots, x, y, x + 0.5, y + 0.5, 1.15, Puff.LAMP, seed, grown.home(r) ? grown.group[r]! + 1 : 0);
      const roof = o.inside[r] === BUILDING && grown.small(r);
      if (map.mobFlags[r]! & INN && !inRock(o.inside[r]!)) put(this.still, x, y, Thing.FLAG, x + (roof ? 0.86 : 0.93), y + (roof ? 0.18 : 0.93), roof ? 0.92 : 0.8, 0, 0.42, seed, o.inside[r] === BUILDING ? grown.group[r]! + 1 : 0);
    }
    // (Over a low sill there is none.)
    for (const f of grown.falls) if (f.own) {
      const x = f.x + (f.wide[1] - f.wide[0]) / 2;
      put(this.spots, Math.floor(x), Math.floor(f.y), x, f.y, 0, Puff.MIST, chance(f.x, f.y, 78), 0);
    } else if (f.high) {
      const [x, y] = [f.x + DX[f.way]! * 0.16, f.y + DY[f.way]! * 0.16];
      put(this.spots, Math.floor(x), Math.floor(y), x, y, 0, Puff.SPRAY, chance(x, y, 78), 0);
    }
    this.world = o;
    this.caves = grown.cave;
  }

  /** What the ground must know before it is drawn; and in how many ms it wants the next frame for it. */
  clouds(f: Frame, box: Box, wind: Wind): { cloud: readonly [number, number, number, number]; wait: number } {
    const { light } = f;
    const none = { cloud: [0, 0, ...WIND] as const, wait: Infinity };
    // (Under a sky that is grey all over nothing throws a shadow.)
    const much = light.live * light.outside * (1 - light.night) * light.fair * Math.min(1, Math.max(0, (f.cam.scale - FROM) / 20));
    if (much < 0.05) return none;
    const run = wind.clouds * BANK.speed;
    // Where in the band the picture's near and far edges are, against the wind.
    const at = [[box.minX, box.minY], [box.maxX, box.minY], [box.minX, box.maxY], [box.maxX, box.maxY]].map(([x, y]) => (x! * WIND[0] + y! * WIND[1] - run) / BANK.every);
    const half = Math.acos(1 - 2 * BANK.wide) / (2 * Math.PI);
    const [lo, hi] = [Math.min(...at), Math.max(...at)];
    // The band about a whole number is over the picture when it reaches into it.
    const next = Math.ceil(lo - half);
    const cloud = [0.48 * Math.min(1, much), run % (BANK.every * 1000), ...WIND] as const;
    // (From high up they go so slowly that they need fewer pictures.)
    const steps = (1000 * STEP) / (BANK.speed * (0.7 + 0.6 * light.wind) * f.cam.scale * f.cam.dpr);
    if (next - half <= hi) return { cloud, wait: Math.max(f.beat, steps) };
    // (They come from the other side: `at` falls as time goes.)
    const until = ((lo - (next - 1 + half)) * BANK.every) / (BANK.speed * (0.7 + 0.6 * light.wind));
    return { cloud, wait: Math.max(200, until * 1000) };
  }

  /** What there is of it in the picture. It is drawn with the air (`draw`), on the land that is kept; in how many ms something may come that is not there yet. */
  place(f: Frame, box: Box, chunks: readonly number[], ground: WebGLTexture, noise: WebGLTexture, open: number, wind: Wind, sight: Sight, known: boolean, far: WebGLTexture, grey: number): number {
    const { cam, light } = f;
    const o = this.world;
    // In a cave its fires burn; what is under the sky is not seen.
    const under = light.cave > 0.3;
    const live = light.live * (under ? light.cave : light.outside);
    this.p.clear();
    for (const t of this.t) t.clear();
    this.now = null;
    if (!o || live < 0.3 || cam.scale < FROM) return Infinity;
    const near = Math.min(1, (cam.scale - FROM) / 6);
    // More fires in the evening than by day, few in the small hours.
    const smoking = light.night < 0.5 ? 0.36 : light.late < 0.35 ? 0.62 : light.late > 0.85 ? 0.4 : 0.2;
    const on = (x: number, y: number, m = 1.5): boolean => x > box.minX - m && x < box.maxX + m && y > box.minY - m && y < box.maxY + m;
    let moves = false;
    // What goes along with the others' pictures and asks for none (small.ts): so many puffs; and what there is of it stands still when nothing else moves.
    let along = 0;
    let stands = false;
    const fair = light.live > 0.9 && light.wet < 0.2 && light.snow < 0.2;
    this.seen.length = 0;
    const drips: number[] = [];
    for (const c of chunks) {
      const l = this.spots.get(c);
      for (let i = 0; l && i < l.length; i += 6) {
        const [x, y, z, what, seed, group] = [l[i]!, l[i + 1]!, l[i + 2]!, l[i + 3]!, l[i + 4]!, l[i + 5]!];
        if (!on(x, y) || group < 0 !== under || (under && known && group !== -open)) continue;
        if (what === Puff.LEAF && (!fair || light.night > 0.75 || cam.scale < 26)) continue;
        if (what === Puff.SMITH && (light.night > 0.75 || cam.scale < 26 || sight.gone(group))) continue;
        if (what === Puff.SMOKE && (seed > smoking || sight.gone(group))) continue;
        const much = what === Puff.MIST ? 1 : what === Puff.LAMP ? Math.max(0, light.night * 1.4 - 0.4) : what === Puff.TORCH ? live : what === Puff.DRIP || what === Puff.SPARK || what === Puff.LEAF || what === Puff.SMITH ? live : what === Puff.FIRE ? (under ? live : 0.55 + 0.45 * light.night) : 0.75 + 0.5 * ((seed * 13) % 1);
        if (what === Puff.DRIP) {
          if (!known || !f.you || cam.scale < 30 || drips.length > 3 || Math.hypot(x - f.you[0], y - f.you[1]) > 3.5) continue;
          drips.push(seed);
        }
        if (much * near < 0.02) continue;
        this.p.push(x, y, z, what + HOUSE * Math.max(0, group), seed, much * near);
        if (what === Puff.LEAF || what === Puff.SMITH || what === Puff.MIST) along++;
        else if (what !== Puff.LAMP && what !== Puff.DRIP) moves = true;
      }
      const s = this.still.get(c);
      for (let i = 0; s && !under && i < s.length; i += 8) {
        if (!on(s[i + 1]!, s[i + 2]!) || sight.gone(s[i + 7]!) || (s[i]! >= Thing.WASH && cam.scale < 22)) continue;
        this.t[s[i] as Thing].push(s[i + 1]!, s[i + 2]!, s[i + 3]!, s[i + 4]!, s[i + 5]!, s[i + 6]!, -s[i + 7]!);
        if (s[i] === Thing.WASH || s[i] === Thing.COCK) stands = true;
        else moves = true;
      }
      const roofs = this.roofs.get(c);
      for (let i = 0; roofs && !under && i < roofs.length && this.seen.length < 240; i += 4) if (on(roofs[i]!, roofs[i + 1]!, -0.5) && !sight.gone(roofs[i + 3]!)) this.seen.push(roofs[i]!, roofs[i + 1]!, roofs[i + 2]!, roofs[i + 3]!);
    }
    // (Not in rain, snow or fog, and hardly when it blows.)
    const mild = light.fair * Math.min(1, Math.max(0, (0.65 - light.wind) / 0.25)) * (1 - light.wet) * (1 - light.snow);
    if (!under && light.night > 0.6 && mild > 0.1 && cam.scale > 20) moves = this.flies(o, box, chunks, Math.min(1, (cam.scale - 20) / 12) * mild * Math.min(1, (light.night - 0.6) * 3), f.level.flies, f.fine === 0, light.time) || moves;
    // (Only near by, where one's lantern is, and never on the battery: it is always on its way.)
    const dusty = under && known && f.you !== null && cam.scale > 60 && light.live > 0.9;
    if (dusty) this.p.push(f.you![0], f.you![1], 0, Puff.DUST, 0.37, live);
    const bats = under && known ? open : 0;
    const flies = under ? this.bats(f, o, bats) : this.birds(f, o, box);
    const asks = this.p.n > along * PUFF || moves || flies === 0;
    if (asks || along || stands || (!under && cam.scale > 24 && this.ringing(f.time))) this.now = { asks, fair, box, light, ground, noise, moves, still: this.p.n, under, wind, sight, drips, dusty, bats, far, grey };
    return flies || Infinity;
  }
  /** Something of it is in the picture (Style.airy). */
  get airy(): boolean {
    return this.now !== null;
  }
  private now: { asks: boolean; fair: boolean; box: Box; light: Readonly<Light>; ground: WebGLTexture; noise: WebGLTexture; moves: boolean; still: number; under: boolean; wind: Wind; sight: Sight; drips: readonly number[]; dusty: boolean; bats: number; far: WebGLTexture; grey: number } | null = null;

  /** Draws it over the land, `depth` as in Style.air; in how many ms it wants to be drawn again. */
  draw(f: Frame, depth: WebGLTexture | null): number {
    const { gl, now } = this;
    const o = this.world;
    if (!now || !o) return Infinity;
    const { cam, time } = f;
    const { light, box, under } = now;
    const wind = under ? 0.04 : 0.35 + 0.75 * light.wind;
    // (What stands where it stood is there already.)
    this.p.n = now.still;
    this.t[Thing.BIRD].clear();
    const flies = under ? this.bats(f, o, now.bats) : this.birds(f, o, box);
    if (!under && cam.scale > 24) this.fish(o, box, time, now.moves || flies === 0);
    const rings = !under && cam.scale > 24 && this.ringing(time);
    if (!under && now.moves && now.fair && light.night < 0.4 && cam.scale > 24) this.lift(time);

    const common = (p: Program): Program => {
      now.wind.give(p.use()).mat4('uView', cam.matrix).set('uTime', time % 3600).set('uWind', ...WIND, wind).set('uBlown', now.wind.sails, now.wind.folds).set('uOut', light.wet < 0.2 && light.snow < 0.2 ? Math.min(1, Math.max(0, (0.75 - light.night) * 3)) : 0).set('uGrid', ...gridOf(o)).set('uSize', ...(f.deep ?? [f.w, f.h] as const), depth ? 1 : 0).tex('uGround', 0, now.ground).tex('uDepth', 3, depth);
      setLight(p, light, cam.eye, f.you, cam.distance);
      return now.sight.set(p).set('uAlone', 1);
    };
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (depth) gl.disable(gl.DEPTH_TEST);
    else gl.enable(gl.DEPTH_TEST);
    if (this.t.some((t) => t.n)) {
      setGrey(common(this.things), now.grey, light, 0, cam.scale).tex('uFar', 4, now.far);
      this.t.forEach((t, i) => t.n && (this.things.int('uWhat', i), this.shapes[i]!.give(t.data).draw()));
    }
    if (this.p.n) {
      gl.depthMask(false);
      const m = cam.matrix;
      const unit = (a: number, b: number, c: number): [number, number, number] => {
        const l = Math.hypot(a, b, c) || 1;
        return [a / l, b / l, c / l];
      };
      common(this.puffs).tex('uNoise', 2, now.noise).tex('uCells', 5, this.cells).tex('uFlow', 6, this.flow).tex('uPaint', 4, this.paint).set('uDot', 1 / cam.scale, f.level.pools ? 1 : 0).set('uRight', ...unit(m[0]!, m[4]!, m[8]!)).set('uTop', ...unit(m[1]!, m[5]!, m[9]!));
      this.soft.give(this.p.data).draw();
      gl.depthMask(true);
    }
    gl.disable(gl.BLEND);
    // (What flies goes far between two pictures. Where only water drips nothing is asked for until the next drop, and then no more than a beat.)
    const drips = dripsIn(now.drips, time % 3600);
    if (rings) return f.beat;
    if (!now.asks) return flies || Infinity;
    return Math.min(flies === 0 ? f.beat : flies, now.moves || now.dusty ? f.beat : Math.max(f.beat, drips));
  }

  /** A bat or two through one's own cave, seldom: 0: it flies; else in how many ms it may come. */
  private bats(f: Frame, o: World, open: number): number {
    const { light, time, you, cam } = f;
    if (!open || !you || cam.scale < 30 || light.live <= 0.9) return Infinity;
    const turn = Math.floor(time / BATS.every);
    const since = time - turn * BATS.every - 10 - 50 * chance(turn, 11, 91);
    if (since < 0) return -since * 1000 + 20;
    if (since > BATS.last || chance(turn, 12, 92) > 0.6) return ((turn + 1) * BATS.every - time) * 1000 + 50;
    const a = chance(turn, 13, 93) * 6.283;
    for (let i = 0; i < 1 + Math.round(chance(turn, 14, 94)); i++) {
      const t = since - 0.25 * i;
      const [along, side] = [(t - BATS.last / 2) * BATS.speed, 0.6 + 0.35 * Math.sin(t * 5 + i * 2) + 0.2 * Math.sin(t * 11 + i)];
      const [x, y] = [you[0] + Math.cos(a) * along - Math.sin(a) * side, you[1] + Math.sin(a) * along + Math.cos(a) * side];
      const r = o.room[(Math.floor(y) - o.y0) * o.w + Math.floor(x) - o.x0] ?? -1;
      // (It is gone where the rock is closed, and comes out of the dark and into it.)
      const there = r < 0 || this.caves![r]! + 1 !== open ? 0 : Math.min(1, Math.max(0, 1.6 * Math.sin((Math.PI * t) / BATS.last)));
      if (there > 0.05) this.t[Thing.BIRD].push(x, y, 0.52 + 0.06 * Math.sin(t * 9 + i), a - Math.PI / 2 + 0.5 * Math.cos(t * 5 + i * 2), 0.13 * there, 2 + i * 0.3, 0);
    }
    return 0;
  }

  /** Pigeons from one of the town's roofs, now and then, while something else moves the picture. */
  private lift(time: number): void {
    const turn = Math.floor(time / PIGEONS.every);
    const t = time - turn * PIGEONS.every - pigeonsFrom(turn);
    if (t < 0 || t > PIGEONS.last) return;
    if (this.pigeons?.turn !== turn) {
      const i = 4 * Math.floor(chance(turn, 22, 94) * (this.seen.length / 4));
      this.pigeons = { turn, at: this.seen.length ? this.seen.slice(i, i + 4) : null };
    }
    const { at } = this.pigeons;
    if (!at) return;
    const foot = heightAt(this.world!, at[0]!, at[1]!);
    for (let i = 0; i < 7 + Math.floor(5 * chance(turn, 23, 93)); i++) {
      const p = pigeonAt(turn, i, t);
      if (p) this.t[Thing.BIRD].push(at[0]! + p[0], at[1]! + p[1], foot + at[2]! + 0.05 + p[2], p[3], PIGEONS.size * p[4], 2 * PIGEON + 0.99 * chance(turn, i, 92), 1);
    }
  }

  /** A fish's rings are still on their way: they go out in peace, though nothing else moves any more. */
  private ringing(time: number): boolean {
    return this.risen.some((r) => r?.at && time < r.until && time > r.until - FISH.last);
  }
  /** Fish that come up, where something moves the picture anyhow (`begin`): one of the cells now and then. */
  private fish(o: World, box: Box, time: number, begin: boolean): void {
    for (let k = 0; k < 3; k++) {
      const t = time / FISH.every + k * 0.31;
      const turn = Math.floor(t);
      const [lot, when] = [chance(turn, k, 86), chance(turn, k, 87)];
      const last = FISH.last * (0.65 + 0.35 * lot);
      const gone = ((t % 1) * FISH.every - when * (FISH.every - FISH.last)) / last;
      if (gone <= 0 || gone >= 1) continue;
      // (Where it came up it stays, however the view goes.)
      const was = this.risen[k];
      if (was?.turn === turn) {
        if (was.at) this.p.push(...was.at, 0, Puff.RING, FISH.far * (0.45 + 0.55 * lot * lot), gone);
        continue;
      }
      if (!begin) continue;
      this.risen[k] = { turn, at: null, until: time + (1 - gone) * last };
      // (One that would be there all at once, half grown, is not there.)
      if (gone > 0.08) continue;
      for (let go = 0; go < 8; go++) {
        const x = Math.floor(box.minX + chance(turn, k + go * 4, 84) * (box.maxX - box.minX));
        const y = Math.floor(box.minY + chance(turn, k + go * 4, 85) * (box.maxY - box.minY));
        const [u, v] = [x - o.x0, y - o.y0];
        if (u < 0 || v < 0 || u >= o.w || v >= o.h || o.kind[v * o.w + u] !== T.WATER) continue;
        // (Out on open water anywhere, else in the middle of it.)
        const open = [1, -1, o.w, -o.w].every((s) => isWet(o.kind[v * o.w + u + s] ?? 0)) ? 0.6 : 0.15;
        this.risen[k]!.at = [x + 0.5 + open * (chance(turn, k, 88) - 0.5), y + 0.5 + open * (chance(turn, k, 89) - 0.5)];
        k--; // (Now it is there.)
        break;
      }
    }
  }

  /** Fireflies at the edge of a wood and by water, low in the land where it is mild, and pale moths round lamps: at most `most` places of them. */
  private flies(o: World, box: Box, chunks: readonly number[], much: number, most: number, few: boolean, now: number): boolean {
    const at: [rank: number, x: number, y: number, up: number, many: number][] = [];
    for (let y = Math.max(o.y0 + 1, Math.floor(box.minY)); y < Math.min(o.y0 + o.h - 1, box.maxY); y++) {
      for (let x = Math.max(o.x0 + 1, Math.floor(box.minX)); x < Math.min(o.x0 + o.w - 1, box.maxX); x++) {
        const rank = chance(x, y, 79);
        if (rank > 0.2) continue;
        const c = (y - o.y0) * o.w + x - o.x0;
        const k = o.kind[c]!;
        if ((k !== T.FIELD && k !== T.BRUSH) || o.corner[(y - o.y0) * (o.w + 1) + x - o.x0]! > MILD ) continue;
        const by = [c - 1, c + 1, c - o.w, c + o.w];
        const [wood, water] = [by.some((q) => o.kind[q] === T.FOREST), by.some((q) => isWet(o.kind[q]!))];
        if (wood || water) at.push([rank, x + 0.5, y + 0.5, 0, company(chance(x, y, 83), wood && water, few)]);
      }
    }
    for (const c of chunks) {
      const l = this.lamps.get(c);
      for (let i = 0; l && i < l.length; i += 3) if (l[i]! > box.minX && l[i]! < box.maxX && l[i + 1]! > box.minY && l[i + 1]! < box.maxY) at.push([0.24 * chance(l[i]!, l[i + 1]!, 79), l[i]!, l[i + 1]!, l[i + 2]!, MOTHS]);
    }
    // (The same ones as the view goes: those that are too many are the last by lot, and fade before they are gone, in their own time however it is dragged.)
    at.sort((a, b) => a[0] - b[0]);
    const to = Math.min(ALL, at[most]?.[0] ?? ALL), since = now - this.lot.at;
    const last = since > 0 && since < 1 ? this.lot.last + (to - this.lot.last) * (1 - Math.exp(-2 * since)) : to;
    this.lot = { at: now, last };
    for (const [rank, x, y, up, many] of at) {
      const strong = much * Math.min(1, (last - rank) / (0.25 * last));
      if (strong <= 0) break;
      if (up) this.p.push(x, y, up, Puff.WORM, chance(x, y, 80), strong);
      else for (let i = 0; i < many; i += FLIES) this.p.push(x, y, -Math.min(FLIES, many - i) - 16 * many, Puff.WORM, chance(x, y, 80 + i), strong);
    }
    return at.length > 0;
  }

  /** A flock now and then where there is a wood in the picture, by day and in dry weather. 0: it flies; else in how many ms it may come. */
  private birds(f: Frame, o: World, box: Box): number {
    const { light, time } = f;
    if (light.night > 0.4 || light.wet > 0.2 || light.snow > 0.2) return (this.flock = null), Infinity;
    const every = FLOCK.every * (light.live > 0.9 ? 1 : 2);
    const turn = Math.floor(time / every);
    const since = time - turn * every;
    if (this.flock?.turn !== turn) {
      // Over the middle of what is seen, from one side to the other: where it flies stays when the map goes.
      const [cx, cy] = [(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2];
      let [wood, water, rock] = [0, 0, 0];
      for (let i = 0; i < 64; i++) {
        const [x, y] = [box.minX + ((i % 8) + 0.5) / 8 * (box.maxX - box.minX), box.minY + (Math.floor(i / 8) + 0.5) / 8 * (box.maxY - box.minY)];
        const [u, v] = [Math.floor(x - o.x0), Math.floor(y - o.y0)];
        if (u < 0 || v < 0 || u >= o.w || v >= o.h) continue;
        const k = o.kind[v * o.w + u]!;
        if (k === T.FOREST) wood++;
        else if (isWet(k)) water++;
        else if (k === T.MOUNTAINS) rock++;
      }
      const far = Math.hypot(box.maxX - box.minX, box.maxY - box.minY) / 2 + 4;
      const a = chance(turn, 5, 81) * 6.283;
      const who = flockAt(water / 64, rock / 64, chance(turn, 7, 86));
      const [least, most] = FLOCKS[who].n;
      this.flock = { turn, who, from: [cx - Math.cos(a) * far, cy - Math.sin(a) * far], to: [cx + Math.cos(a) * far, cy + Math.sin(a) * far], n: wood > 3 ? least + Math.floor(chance(turn, 6, 82) * (most - least + 1)) : 0, far: far * 2 };
    }
    const { from, to, n, far, who } = this.flock;
    const gone = (since * FLOCK.speed) / far;
    if (!n || gone >= 1) return (every - since) * 1000 + 50;
    const [dx, dy] = [(to[0] - from[0]) / far, (to[1] - from[1]) / far];
    const wave = Math.sin(gone * 5 + turn) * 1.4;
    const [px, py] = [from[0] + dx * far * gone - dy * wave, from[1] + dy * far * gone + dx * wave];
    const lean = Math.atan(Math.cos(gone * 5 + turn) * 1.4 * 5 / far);
    const turned = Math.atan2(dy, dx) - Math.PI / 2 + lean;
    // (Over the crowns and the hills, all in one height.)
    const over = Math.max(...[-4, 0, 4].map((s) => heightAt(o, px + dx * s, py + dy * s))) + 1.5;
    const { size, form, kind } = FLOCKS[who];
    const apart = size / 0.3;
    for (let i = 0; i < n; i++) {
      // A loose wedge.
      const row = Math.ceil(i / 2);
      const side = i % 2 ? 1 : -1;
      const [u, v] = form === 'wedge' ? [apart * side * row * 0.46 + 0.05 * Math.sin(time * 0.7 + i * 2.1), -apart * row * 0.42 + 0.05 * Math.sin(time * 0.5 + i * 1.3)]
        : [(chance(turn, i, 101) - 0.5) * 1.5 + 0.18 * Math.sin(time * 0.7 + i * 2.1), (chance(turn, i, 102) - 0.5) * 1.3 + 0.16 * Math.sin(time * 0.5 + i * 1.3)];
      const [c, s] = [Math.cos(turned), Math.sin(turned)];
      this.t[Thing.BIRD].push(px + c * u - s * v, py + s * u + c * v, over + 0.1 * Math.sin(time + i), turned, size, 2 * kind + 0.99 * chance(i, 1, 83), 1);
      // Its shadow, where the sun throws it.
      if (light.fair > 0.3) this.p.push(px + c * u - s * v - light.dir[0] * 2.2, py + s * u + c * v - light.dir[1] * 2.2, 0.05, Puff.SHADE, 0.5, light.fair * size);
    }
    return 0;
  }

  clear(): void {
    this.spots.clear();
    this.roofs.clear();
    this.lamps.clear();
    this.risen.length = 0;
    this.seen = [];
    this.pigeons = null;
    this.still.clear();
    this.world = null;
    this.flock = null;
  }
  dispose(): void {
    this.clear();
    this.puffs.dispose();
    this.things.dispose();
    this.soft.dispose();
    for (const s of this.shapes) s.dispose();
  }
}
