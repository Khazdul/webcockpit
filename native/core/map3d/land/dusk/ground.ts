// The ground as it is seen near by: grass with blades, cobbles that catch the
// light, earth with stones in it, the shade round what stands on it and the
// light that falls out of the windows. (The rest is the land's own, index.ts.)

import { RIFT_GLSL } from '../rift';
import { ODD_GLSL } from '../roads';
import { ROCKS } from '../bake';
import { DUSK_GLSL } from './glsl';
import { SILL_GLSL } from './bridges';
import { DUG_AT_GLSL } from './sight';
import { GUST_GLSL } from '../wind';
import { GREY_AT, GREY_GLSL, RIM_GLSL } from '../grey';
import { MARK as PERIL_FROM, PERIL_GLSL, PERIL } from '../peril';
import { Damp, only } from '../weather/glsl';
import { SHOAL_GLSL } from '../shoal';
import { STUFF } from './matter';
import { NIGHT } from '../night';
import { DIM_GLSL } from '../dim';
import { STREWN_GLSL } from '../strewn';
import { DEPTH, WET_GLSL } from '../wet';

export interface Glsl { GRID: string; LIGHT: string; SHADOW: string; TILED: string; CLOUD: string; SEA: string; BEHIND: string; RISEN: string; HALL: string; WEATHER: string; NIGHT_WATER: string; LINES: string }

/** What a piece of the ground has in it (bake.ts `wildOf`): neither water nor what one goes or falls into, and nothing strewn on it (../strewn.ts: a wood, a street); the same with that; a marsh, which is no water; water; both; and what boils under a fall as well; dry land that breaks off, or where a side leads at random; a cave, dry and whole; that and dry land; anything. */
export const enum Has { BARE, NOTHING, BOG, WATER, MARSH, FALL, BROKEN, CAVE, ROCK, ALL }
/** What each program can, bit by bit: strewn, marsh, water, falls, broken land; land at all, a cave, all in it. */
const CAN: Readonly<Record<Has, number>> = [32, 33, 35, 37, 39, 47, 49, 64, 97, 255];
/** The caves: shut (or their plan on the rock), somewhere between, cut open and seen from under the sky. */
export const enum Caves { SHUT, ANY, CUT }
/** What a program of the ground can do. The less, the fewer numbers it keeps at a time: the card spills what it has no room for, and that costs more than all that is reckoned. */
export interface Floor {
  has: Has;
  /** From high up: nothing fine. */
  far: boolean;
  damp: Damp;
  /** The graphics level; -1: any (`uFine`). */
  fine: number;
  /** Night may lie on it; one may be in a cave or a house. */
  night: boolean;
  within: boolean;
  caves: Caves;
}
/** Anything (but ice). */
export const anyFloor = (far: boolean, fine = -1): Floor => ({ has: Has.ALL, far, damp: Damp.ANY, fine, night: true, within: true, caves: Caves.ANY });
/** Whether a program that is there does for what is wanted. */
export const does = (p: Floor, w: Floor): boolean =>
  (w.far || !p.far) && (p.damp & w.damp) === w.damp && (p.fine === w.fine || p.fine < 0) && (p.night || !w.night) && (p.within || !w.within) && (p.caves === w.caves || p.caves === Caves.ANY) &&
  (CAN[w.has] & ~CAN[p.has]) === 0;
/** About how large it is, to choose among those that do. */
export const sizeOf = (p: Floor): number => p.has * 8 + p.damp + (p.far ? 0 : 6) + (p.fine < 0 ? 4 : 0) + (p.night ? 4 : 0) + (p.within ? 4 : 0) + (p.caves === Caves.ANY ? 2 : 0);

/** A uniform that is always this. */
const always = (s: string, name: string, is: string): string => s.replace(new RegExp(`uniform (\\w+ ${name});`), `const $1 = ${is};`);
/** The ground's program for that and no more: what is not there is a number in it, and the compiler leaves out all that hangs on it. */
export function floorFs(glsl: Glsl, w: Floor): string {
  let s = only(w.damp, groundFs(glsl, w));
  if (w.fine >= 0) s = always(s, 'uFine', `${w.fine}.0`);
  if (!w.night) s = s.replace(/\buNow\.x\b/g, '0.0');
  if (!w.within) for (const [n, is] of [['uCave', '0.0'], ['uOutside', '1.0'], ['uHouses', '1.0']] as const) s = always(s, n, is);
  if (w.caves === Caves.CUT) s = always(s, 'uPlan', '0.0');
  return s;
}
/**
 * A program for what a piece of the ground has (`has`), each for the weather there is (`damp`). With nothing to go into and no water it is small enough for the
 * card to work out sixteen dots at once instead of eight (tools/map3d/simd.mjs tells), which is worth more than what is skipped.
 */
const groundFs = (glsl: Glsl, { far, has, damp, caves }: Floor): string => {
  const [marsh, wet, fall, broken] = [2, 4, 8, 16].map((bit) => (CAN[has] & bit) !== 0);
  return /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uPaint, uCells, uFar, uFlow, uSides;
uniform float uPx; // device px a room
uniform float uFine; // the graphics level (../../levels.ts, 0 Low .. 4 Extreme)
uniform float uPlan; // 1: a cave's plan lies on its rock (../../levels.ts, caves 'flat'): its floor dark, its walls ink.ts's
uniform float uHouses; // uOutside for what is in a house
uniform float uGlint;
uniform vec3 uTown; // a place's own (areas/place.ts): the sun's glitter that is taken from its water, the snow from its streets; the light on roofs in the shade
${glsl.GRID}
${glsl.LIGHT}
${glsl.SHADOW}
${glsl.TILED}
${glsl.CLOUD}
${glsl.SEA}
${glsl.BEHIND}
${DUSK_GLSL}
${glsl.WEATHER}
${glsl.NIGHT_WATER}
${glsl.HALL}
${PERIL_GLSL}
${far ? '' : RIFT_GLSL}
${broken ? ODD_GLSL : ''}
${glsl.LINES}
${DUG_AT_GLSL}
${DIM_GLSL}
${GUST_GLSL}
${GREY_AT}
${GREY_GLSL}
${RIM_GLSL}
${!wet && !marsh ? '' : `float wadeAt(vec2 p) { float a = textureLod(uPaint, (p - uGrid.xy) / uGrid.zw, 0.0).a; return smoothstep(0.46, 0.58, a) * smoothstep(0.96, 0.88, a); }${SHOAL_GLSL}${WET_GLSL}`}
in vec3 vP;
out vec4 o;

vec3 skyIn(vec3 r) { return mix(uMist.rgb * 1.1, uSkyCol * 0.95, clamp(r.z * 1.4, 0.0, 1.0)); }

// A cobbled street: grey stones, some warmer, some darker, with earth in the joints and moss in places,
// and dusty here and there.
const vec3 STREET = vec3(0.158, 0.150, 0.137);
vec3 street(vec4 m, vec4 d1, vec4 d2) {
  vec3 stone = STREET * mix(vec3(1.09, 1.0, 0.88), vec3(0.93, 1.0, 1.06), fract(m.a * 7.3)) * (0.84 + 0.32 * m.a) * (0.52 + 0.68 * m.b);
  stone = mix(stone, mix(vec3(0.050, 0.041, 0.030), vec3(0.046, 0.062, 0.020), smoothstep(0.45, 0.7, d1.a)), smoothstep(0.42, 0.12, m.b));
  return mix(stone, vec3(0.150, 0.118, 0.080) * (0.5 + 0.7 * m.b), 0.55 * smoothstep(0.50, 0.68, d1.b * 0.6 + d2.a * 0.4));
}

// How much of the stone is seen where so much is paved (0..1, falling to 0 past its edge). high: the stone's height there;
// n, n2: two noises. The high stones reach farthest out, so what is paved ends stone by stone.
float paved(float much, float high, float n, float n2) { return smoothstep(0.52, 0.66, much + (high - 0.6) * 0.42 + (n - 0.5) * 0.45 + (n2 - 0.5) * 0.16); }
// And of the grass that grows along it, and in under its last stones.
const vec3 VERGE = vec3(0.074, 0.104, 0.032);
float verge(float much, float n2) { return smoothstep(0.04, 0.30, much + (n2 - 0.5) * 0.22); }

// Whether any of the four dots that the paving here is read from is laid flags (cobbles are never over a half).
bool flagged(vec2 uv) {
  ivec2 i = ivec2(floor(uv * vec2(textureSize(uTouch, 0)) - 0.5));
  return max(max(texelFetch(uTouch, i, 0).a, texelFetch(uTouch, i + ivec2(1, 0), 0).a), max(texelFetch(uTouch, i + ivec2(0, 1), 0).a, texelFetch(uTouch, i + 1, 0).a)) > 0.506;
}

const bool WILD = ${has >= Has.CAVE}; // rock
const bool OPEN = ${has >= Has.CAVE && caves !== Caves.SHUT}; // a cave that is open
const bool CUT = ${has === Has.CAVE && caves === Caves.CUT}; // and nothing else
const bool ODDS = ${has === Has.ALL}; // halls, chasms and lakes in the rock
const bool BROKEN = ${broken}; // land that breaks off, sides that lead at random
const bool WATER = ${wet};
const bool GROWN = ${has !== Has.BARE}; // something may be strewn on it
const bool NEAR = ${far ? 'false' : 'true'}; // (from high up a plainer program does: a third quicker)
${STREWN_GLSL}
// The thick snow of winter: how it lies tells what is under it. p: where; kind: growsOn. lean: its slopes; tufts: how much dry grass and twigs stand up out of
// it (w: litter, dark). Read from the noise without its finest: snow is smooth.
float snowBed(vec2 p, int kind, vec4 d1, vec4 d2, vec4 d3, float blade, float near, out vec2 lean) {
  const vec2 W = vec2(0.971, 0.240), S = vec2(-0.240, 0.971);
  // Long low drifts that the wind has laid over all of it, and ripples on some of their backs.
  vec2 bend = vec2(sin(p.y * 0.37 + 1.7 * sin(p.x * 0.19)), sin(p.x * 0.29 + 1.9 * sin(p.y * 0.13 + 1.0))) * 0.055;
  vec4 long_ = textureLod(uNoise, vec2(dot(p, W) * 0.070, dot(p, S) * 0.190) + bend, 2.6), rip = vec4(0.5);
  if (kind < 1 && uFine > 0.5 && near > 0.0) rip = textureLod(uNoise, vec2(dot(p, W) * 0.34, dot(p, S) * 0.95) + bend * 2.0, 1.6);
  lean = W * (long_.r - 0.5) * 0.9 + S * (long_.g - 0.5) * 1.9 + (W * (rip.r - 0.5) * 0.14 + S * (rip.g - 0.5) * 0.36) * near * smoothstep(0.50, 0.72, long_.a);
  float hides = 1.0;
  if (kind == 1) {
    // Brush: uneven over what grows under it, twigs through it.
    vec4 lump = textureLod(uNoise, p * 0.95 + 0.3, 2.0);
    lean += (lump.rg - 0.5) * 1.5;
    hides -= 0.85 * smoothstep(0.50, 0.72, blade) * smoothstep(0.44, 0.60, d2.b) * near;
  } else if (kind == 2) {
    // A wood's: needles, bark and leaves on it.
    lean = lean * 0.5 + (textureLod(uNoise, p * 0.80, 2.0).rg - 0.5) * 1.1;
    hides -= 0.07 + 0.62 * smoothstep(0.62, 0.74, d3.b * 0.6 + d2.a * 0.4) * near;
  } else if (kind >= 3) {
    // Hills: humps, and dry grass where the wind has taken some of it.
    vec4 hump = textureLod(uNoise, p * 0.42 + 0.7, 2.4);
    lean += (hump.rg - 0.5) * 2.4;
    hides -= (kind == 4 ? 0.35 : 0.80) * smoothstep(0.52, 0.78, blade) * smoothstep(0.545, 0.645, d1.a * 0.45 + d2.b * 0.55) * near;
  } else hides -= 0.55 * smoothstep(0.66, 0.76, d3.b * 0.7 + d3.a * 0.3) * smoothstep(0.58, 0.68, d1.a * 0.6 + d2.b * 0.4) * near; // (a field: tips of grass here and there)
  return hides;
}
void main() {
  vec2 uv = (vP.xy - uGrid.xy) / uGrid.zw;
  vec4 d1 = tiled(mat2(0.36, 0.1, -0.1, 0.36) * vP.xy), d2 = tiled(mat2(1.25, 0.83, -0.83, 1.25) * vP.xy), d3 = tiled(mat2(2.6, -4.4, 4.4, 2.6) * vP.xy);
  float near = smoothstep(9.0, 40.0, uPx), close = smoothstep(50.0, 160.0, uPx);
  // The paint's edges are broken by the grain, so that they are sharp near by.
  vec2 off = ((d2.rg - 0.5) * 0.05 + (d3.rg - 0.5) * 0.035) * near;
  vec2 at = vP.xy - uGrid.xy;
  ivec2 ci = ivec2(clamp(floor(at), vec2(0.0), uGrid.zw - 1.0));
  ivec4 k = ivec4(texelFetch(uCells, ci, 0) * 255.0 + 0.5);
  vec4 t = texture(uTouch, uv);
  float lamps = lamplight(t, uv);
  // How far the rock is open here: only one's own cave is.
  float dug = OPEN && (k.b == 3 || k.b == 5) ? dugAt(uGrid.xy + vec2(ci)) : uCave;
  // (And the others as far as who is outside looks down into them.)
  float out_ = OPEN && (k.b == 3 || k.b == 5) ? max(uAjar - dug, 0.0) : 0.0;
  dug += out_;
  if (CUT) dug = 1.0;
  ivec4 own = k;
  vec2 dotIs = vec2(length(vec2(dFdx(vP.x), dFdy(vP.x))), length(vec2(dFdx(vP.y), dFdy(vP.y)))) + 1e-6;
  // Earth lies over it: the ground goes on, as anywhere under the sky; within it is a cave's floor.
  if (CUT) k.b = 3;
  else if (WILD && k.b == 5) k = dug < 0.5 ? (uPlan > 0.5 ? ivec4(k.rg, 3, k.a) : ivec4(0, 0, 1, 0)) : ivec4(k.rg, 3, k.a);
  vec4 c = texture(uPaint, uv + off / uGrid.zw);
  vec3 a = c.rgb * c.rgb;
${!marsh ? '  const float bog = 0.0, bogWet = 0.0;\n' : `  bool onLand = k.b <= 2, bogRoom = onLand && bogCell(k);
  float bog = 0.0, bogWet = 0.0;
  vec2 bogLean = vec2(0.0);
  if (onLand) {
    bog = smoothstep(0.42, 0.58, bogAt(at, ci, bogRoom, (d1.ba - 0.5) * 0.8 + (d2.ba - 0.5) * 0.35));
    if (bog > 0.0) {
      vec4 is = bogOf(vP.xy, d1, d2, d3, uPx, smoothstep(0.02, 0.30, c.a), bogLean);
      a = mix(a, is.rgb, bog);
      bogWet = is.a * bog;
    }
  }
`}  // (A lake that lies against a cave has its own shore there, not the room's square.)
  if (WILD && !CUT && k.b == 3 && dug < 0.5 && c.a > 0.26) k = ivec4(0, 0, 1, 0);
  float afar = 1.0 - smoothstep(4.0, 11.0, uPx);
  float water = WATER ? smoothstep(mix(0.42, 0.22, afar), mix(0.62, 0.42, afar), c.a) : 0.0;
  vec4 far4 = texture(uFar, uv);
  float far = far4.r * 32.0;
  // (As grey as land without rooms can be there; how much of that is seen comes after.)
  vec4 grey = greyOf(vP.xy, dotIs, own, ci, far, 1.0, vec2(d1.a * 0.5 + d2.b * 0.5, d3.b), water);
  // What grows and lies on it (../strewn.ts): asked while there is little else that the card must keep in mind.
  vec4 all = vec4(0.0); vec2 lean = vec2(0.0); float shade = 0.0; int own_ = -1;
  bool strewn_ = NEAR && GROWN && !(k.b == 0 && uCave > 0.99) && k.b <= 1 && uFine > 0.5 && uPx > 26.0 && far < 0.66 && water < 0.99 && bog < 0.99;
  if (strewn_) {
    own_ = growsOn(ci);
    all = strewn(at, d3, uPx, own_, ci, lean, shade);
  }
  vec4 g = groundOf(vP.xy);
  float swims = 0.0, drawn = 0.0, ripple = 0.0; // how far this is water one swims in; the wavelets on it
  a *= mix(1.0, 0.86 + 0.28 * d2.b, near) * (0.86 + 0.28 * d1.b);
  // Where grass thins out into earth or straw it does so tuft by tuft (the paint is coarser than that).
  {
    float r_ = (a.g - a.r) / (a.g + a.r + 1e-3), mid_ = (1.0 - smoothstep(0.03, 0.13, abs(r_ - 0.03))) * near * step(float(k.b), 1.5);
    a *= mix(vec3(1.0), mix(vec3(1.10, 1.01, 0.92), vec3(0.80, 0.98, 0.84), smoothstep(-0.02, 0.02, r_ - 0.03 + (d3.b - 0.5) * 0.17 + (d2.b - 0.5) * 0.10)), 0.85 * mid_);
  }
  // (Farthest out in land without rooms no stuff is looked up: the noise that is at hand gives it a grain.)
  a *= 1.0 + near * smoothstep(1.6, 2.4, far) * (d3.b - 0.5) * 0.75;
  // What lies on top, near by: stones, grass or earth, each let in where the other is low.
  vec2 bump = (d2.rg - 0.5) * 0.35;
  float gloss = 0.0, pave = 0.0;
  // (How fine a texture is asked for is reckoned once: textureGrad is several times as dear.)
  vec2 gx = dFdx(vP.xy), gy = dFdy(vP.xy);
  float grain = 0.25 * log2(max(dot(gx, gx) * dot(gy, gy), 1e-20)) + 9.0;
  // (Rock that lies over all of it: nothing of the land is asked for.)
  bool mass = k.b == 0 && uCave > 0.99;
  if (NEAR && !mass && uPx > 40.0 && far < 2.4${marsh ? ' && bog < 0.99' : ''}) {
    float ratio = (a.g - a.r) / (a.g + a.r + 1e-3);
    float green = smoothstep(-0.11, -0.01, ratio + (d3.b - 0.5) * 0.05) * (1.0 - water);
    vec2 q = vP.xy + (d2.rg - 0.5) * 0.06;
    float detail = near * smoothstep(2.4, 1.6, far) * smoothstep(40.0, 54.0, uPx) * (1.0 - water) * step(float(k.b), 2.5);
    if (t.a > 0.02) {
      // (Up to a half: cobbles; over it: laid flags, paler.)
      bool flags = t.a > 0.506;
      float much = flags ? (t.a - 0.5) * 2.0 : t.a * 2.0;
      // (Where flags end the value falls to nothing through the cobbles' half: that is no cobbles.)
      if (!flags && abs(t.a - 0.502) > 0.001 && flagged(uv)) much = 0.0;
      float lay = flags ? ${STUFF.FLAG}.0 : ${STUFF.COBBLE}.0;
      // (Stones no larger than a few dots are read a little softer: they would crawl when the view turns.)
      float soft = 0.5 * (1.0 - smoothstep(80.0, 170.0, uPx));
      float s = flags ? TILE[${STUFF.FLAG}].x : TILE[${STUFF.COBBLE}].x;
      vec4 m = textureLod(uStuff, vec3(q * s, lay), grain + log2(s) + soft);
      pave = paved(much, m.b, d2.b, d3.b) * detail;
      vec3 stone;
      if (flags) {
        stone = a * vec3(1.55, 1.58, 1.50) * (0.56 + 0.66 * m.b) * (0.86 + 0.28 * m.a);
        // Between the stones: earth, and moss where nobody walks.
        stone = mix(stone, mix(a * vec3(0.42, 0.38, 0.30), vec3(0.060, 0.080, 0.026), smoothstep(0.45, 0.7, d1.a)), 0.6 * smoothstep(0.42, 0.10, m.b));
      } else stone = street(m, d1, d2) * mix(1.0, clamp(dot(a, vec3(1.6, 2.4, 1.0)), 0.58, 1.95), 0.9); // (Worn and damp as the paint has it.)
      float rim = verge(much, d3.b) * detail;
      a = mix(a, VERGE * (0.8 + 0.4 * d1.b), rim * 0.9);
      green = mix(green, 1.0, rim);
      a = mix(a, stone, pave);
      bump = mix(bump, (m.rg - 0.5) * 1.15, pave);
      gloss = pave * m.b;
    }
    // (Under thick snow no grass or earth is seen: snowBed has the few blades that are.)
    if (pave < 0.98 && detail > 0.0 && uWeather.y < 0.8) {
      // (One look for either: the card would ask for both where they meet.)
      float s1 = green > 0.5 ? TILE[${STUFF.GRASS}].x : TILE[${STUFF.EARTH}].x;
      vec4 m = textureLod(uStuff, vec3(q * s1, green > 0.5 ? ${STUFF.GRASS}.0 : ${STUFF.EARTH}.0), grain + log2(s1));
      float in_ = smoothstep(0.0, 0.25, abs(green - 0.5)) * (1.0 - pave) * detail * mix(1.0, 0.5, smoothstep(0.8, 1.6, far)); // (Quieter out there: its repeat was seen.)
      vec3 b = green > 0.5 ? a * mix(vec3(0.42, 0.48, 0.42), vec3(1.36, 1.33, 1.20), m.b) * (0.88 + 0.24 * m.a) : a * (0.62 + 0.72 * m.b) * mix(1.0, 1.10, step(0.94, m.a));
      if (green > 0.5) {
        // A gust goes over the grass, which shows its paler side.
        b *= 1.0 + 0.085 * gust(vP.xy) * (0.6 + 0.8 * m.b) * smoothstep(60.0, 100.0, uPx);
        // Tussocks, and small flowers here and there among them.
        b *= mix(1.0, 0.74 + 0.52 * smoothstep(0.30, 0.70, d2.a * 0.7 + d3.a * 0.3), smoothstep(90.0, 190.0, uPx));
      }
      a = mix(a, b, in_);
      bump = mix(bump, (m.rg - 0.5) * (green > 0.5 ? 1.5 : 1.2), in_);
    }
  }

${!marsh ? '' : '  if (bog > 0.0) bump = mix(bump, bogLean, bog * (1.0 - bogWet));\n'}  // Rock lies in ledges: where one breaks off, its lip is lit from the west and the foot under it lies in shade.
  if (NEAR && GROWN && k.b == 1 && (k.g & 7) == 4 && uFine > 1.5) {
    // (In outcrops, with open ground between: broad steps, whose edges the finer noise breaks.)
    vec4 n_ = textureLod(uNoise, vP.xy * 0.13 + 0.31, 1.5);
    float is_ = smoothstep(0.47, 0.60, n_.a + (d1.a - 0.5) * 0.25) * near * (1.0 - water) * (1.0 - pave);
    if (is_ > 0.0) {
      vec2 q = at - 0.5 + (d1.rg - 0.5) * 0.9 + (d2.rg - 0.5) * 0.4, f = fract(q);
      ivec2 i = ivec2(floor(q));
      vec4 w = vec4(0.0);
      for (int j = 0; j < 4; j++) w += vec4(equal(ivec4(j), ivec4(0, 1, 2, 3))) * (growsOn(i + ivec2(j & 1, j >> 1)) == 4 ? 1.0 : 0.0);
      is_ *= smoothstep(0.50, 0.85, mix(mix(w.x, w.y, f.x), mix(w.z, w.w, f.x), f.y));
      float t_ = n_.b * 4.0 + (d1.b - 0.5) * 0.62 + (d2.b - 0.5) * 0.24, s_ = fract(t_), rise = max(length(n_.rg - 0.5) * 2.0, 0.20);
      float turned = clamp(dot(n_.rg - 0.5, vec2(-0.80, 0.60)) / (0.5 * rise), -1.0, 1.0);
      float foot = 1.0 - smoothstep(0.0, 0.09 / rise, s_), lip = smoothstep(1.0 - 0.045 / rise, 1.0, s_), brink = smoothstep(0.0, 0.03, s_);
      a *= 1.0 + is_ * (mix(-0.06, 0.06, s_) + lip * (0.18 + 0.16 * turned) - foot * brink * (0.27 - 0.15 * turned));
    }
  }
  // (What grows and lies on it lies on all that.)
  float grown = 0.0;
  if (strewn_) {
    float lush_ = smoothstep(0.03, 0.20, (a.g - a.r) / (a.g + a.r + 1e-3)); // (Where the grass is green: no flowers in ash, sand or straw.)
    // (Flowers close for the night.)
    float drift_ = d1.a * 0.75 + d2.a * 0.25; // (Outside the drifts there are none: not one here and one there.)
    if (uFine > 1.5 && own_ == 0 && drift_ > 0.50 && all.a < 0.5 && lush_ > 0.0 && uNow.x < 0.7) {
      vec4 fl_ = flowers(vP.xy, drift_, 0.55 + 0.22 * sin(vP.x * 0.23 + 1.9 * sin(vP.y * 0.19 + 0.8)) + 0.10 * sin(vP.y * 0.61 + vP.x * 0.17), d2.b, lush_, uPx);
      all = fl_.a > 0.0 ? fl_ : all;
    }
    float seen = smoothstep(26.0, 44.0, uPx) * smoothstep(0.66, 0.50, far) * (1.0 - water) * (1.0 - pave) * (1.0 - bog); // (Out over the rooms' edge too: the seam is grown over.)
    grown = all.a * seen;
    a *= 1.0 - shade * seen * (1.0 - 0.6 * uNow.x);
    a = mix(a, all.rgb, grown);
    bump = mix(bump, lean, grown);
  }

  // Steep sides: the paint, made from above, is stretched there; the rock's grain comes from the side.
  float steep = smoothstep(0.9, 1.9, length(g.yz));
  if (steep > 0.0 && !mass && far < 1.2) {
    vec2 w = abs(g.yz) / (abs(g.y) + abs(g.z) + 1e-4);
    float z = vP.z / uLift;
    float s1 = tiled(vec2(vP.y * 0.31, z * 0.55)).b * w.x + tiled(vec2(vP.x * 0.31, z * 0.55)).b * w.y;
    float s2 = tiled(vec2(vP.y * 1.1, z * 1.5)).b * w.x + tiled(vec2(vP.x * 1.1, z * 1.5)).b * w.y;
    vec3 mean = textureLod(uPaint, uv, 4.0).rgb;
    vec3 rock = mix(vec3(0.085, 0.086, 0.095), vec3(0.215, 0.200, 0.180), s1 * 0.6 + s2 * 0.4);
    rock = mix(rock, vec3(0.5, 0.54, 0.6), smoothstep(0.52, 0.72, s1 * 0.5 + s2 * 0.5) * smoothstep(0.45, 0.62, mean.g));
    a = mix(a, rock * (0.7 + 0.6 * s2), steep * (1.0 - water) * smoothstep(1.2, 2.4, z));
  }

  // From afar roads are drawn a little stronger than they are.
  if (k.r == 11) {
    vec2 f = abs(fract(at) - 0.5);
    a = mix(a, vec3(0.42, 0.33, 0.20), afar * 0.75 * (1.0 - smoothstep(0.3, 0.5, max(f.x, f.y))));
  }
  vec3 n = normalize(vec3(g.yz, 1.0));
  vec3 v = normalize(uEye.xyz - vP);
  vec3 col = vec3(0.0), low = vec3(0.0);
  float snow_ = 0.0; // how much of what is seen is snow
  if (WILD && k.b == 3 && dug < 0.99) {
    // Seen from under the sky: low rock, a dark mouth in each room.
    vec2 odd = vec2(fract(sin(dot(vec2(ci), vec2(12.9, 78.2))) * 437.5), fract(sin(dot(vec2(ci), vec2(39.3, 11.1))) * 437.5));
    float hole = 0.22 * odd.x * (1.0 - smoothstep(0.04, 0.42, length((fract(at) - 0.5 + (odd - 0.5) * 0.2) * vec2(1.0, 1.0 + odd.y) + (d2.rg - 0.5) * 0.5)));
    // Its mouths: black, where one comes in from the land.
    ivec4 ways = ivec4(texelFetch(uSides, ci, 0) * 255.0 + 0.5) & 7;
    vec2 fm = fract(at) - 0.5 + (d2.rg - 0.5) * 0.10;
    float rim = 0.0;
    for (int i = 0; i < 4; i++) {
      ivec2 dir = i == 0 ? ivec2(0, 1) : i == 1 ? ivec2(0, -1) : i == 2 ? ivec2(1, 0) : ivec2(-1, 0);
      int by = int(texelFetch(uCells, clamp(ci + dir, ivec2(0), ivec2(uGrid.zw) - 1), 0).b * 255.0 + 0.5);
      // (Its edge: a lip of bare stone, broken here and there.)
      float to = dot(fm, vec2(dir));
      if (by != 3) rim = max(rim, smoothstep(0.30, 0.42, to + (d3.b - 0.5) * 0.12 + (d1.b - 0.5) * 0.12));
      if (ways[i] == 0 || by != 1) continue;
      vec2 dd = fm - vec2(dir) * 0.40;
      float r = length(vec2(dot(dd, vec2(dir)) * 0.95, dot(dd, vec2(-dir.y, dir.x)) * 1.5));
      hole = max(hole, 0.99 * smoothstep(0.36, 0.18, r));
    }
    vec3 r = mix(vec3(0.085, 0.082, 0.075), vec3(0.165, 0.155, 0.135), d2.b * 0.5 + d1.b * 0.5) * mix(1.0, 0.16, hole);
    // Of the land's own rock (rock.ts); where that is green a little moss has crept over it.
    vec3 round_ = textureLod(uPaint, uv, 4.0).rgb;
    float tuft = texture(uStuff, vec3(vP.xy * TILE[${STUFF.GRASS}].x, ${STUFF.GRASS}.0)).b;
    vec3 turf = mix(round_ * round_, vec3(0.085, 0.110, 0.036), 0.55) * (0.5 + 0.9 * tuft);
    vec3 land = round_ * round_;
    float verdant = smoothstep(0.0, 0.22, (land.g - max(land.r, land.b)) / (land.g + 1e-3));
    vec3 stone_ = ROCK[min(k.g >> 3, ROCK.length() - 1)];
    r = r * 0.66 * mix(vec3(1.0), stone_ / dot(stone_, vec3(0.3, 0.59, 0.11)), 0.7) * mix(vec3(1.0), land / max(dot(land, vec3(0.33)), 1e-3), 0.2);
    r *= 0.72 + 0.56 * smoothstep(0.30, 0.70, d3.b * 0.5 + d2.a * 0.5); // (its lumps and cracks)
    r = mix(r, turf, 0.42 * verdant * smoothstep(0.50, 0.66, d1.b * 0.6 + d2.a * 0.4) * (1.0 - hole));
    vec4 crag = mix(d3, d2, 0.4);
    r = mix(r, vec3(0.128, 0.122, 0.110) * (0.35 + 0.95 * crag.b), rim * (1.0 - hole));
    r = whitened(soaked(r, 1.0), n, d1.b * 0.6 + d2.b * 0.4, 0.8 * (1.0 - hole));
    low = lit(r, normalize(n + vec3((d2.rg - 0.5) * 0.9 + rim * (crag.rg - 0.5) * 2.0, 0.0) * near), vP, sunAt(vP, n) * mix(1.0, 0.3, hole), g.a) + (lastLight(r, n, g.a) + flashed(r, n, vP)) * (1.0 - 0.7 * hole);
    // (Bare stone takes little of the night's blue; snow on it all of it.)
    low = mix(low, vec3(dot(low, vec3(0.30, 0.45, 0.25))) * vec3(1.22, 1.02, 0.76), 0.9 * uNow.x * (1.0 - min(1.0, uWeather.y * 1.1)));
    if (uPlan > 0.0) {
      ivec4 to_ = ivec4(greaterThan(ways, ivec4(0)));
      vec2 fr = fract(at);
      vec4 off_ = vec4(1.0 - fr.y, fr.y, 1.0 - fr.x, fr.x) + 2.0 * vec4(to_);
      // (What a player asks of it is told here too: water one swims or wades, and where the floor is gone.)
      bool gulf_ = k.a > ${PERIL_FROM} && k.a < 64 && (k.a & 3) != 0;
      vec3 floor_ = k.r >= 8 && k.r <= 10 ? vec3(0.020, 0.085, 0.140) : k.r == 7 ? vec3(0.085, 0.190, 0.210) : gulf_ ? ((k.a & 3) == ${PERIL.LAVA} ? vec3(0.62, 0.13, 0.02) : (k.a & 3) == ${PERIL.WATER} ? vec3(0.012, 0.045, 0.080) : vec3(0.006)) : underRock(stone_);
      low = mix(low, floor_ * (0.75 + 0.5 * d2.b) * underLight() * (0.55 + 0.45 * smoothstep(0.02, 0.34, min(min(off_.x, off_.y), min(off_.z, off_.w)))), uPlan);
    }
    low = mix(uMist.rgb * 0.16 + low * 0.06, low, uOutside); // (from a house it is dim like the rest)
  }
  if (WILD && !OPEN && k.b == 3) col = low;
  else if (OPEN && k.b == 3) {
    // In the rock: no sun comes; a cold gleam from above, and the light of what burns or glows there (rock.ts, live.ts).
    vec2 f = fract(at) - 0.5;
    int look = min(k.g >> 3, ROCK.length() - 1);
    vec3 glow = vec3(0.0);
    n = normalize(n + vec3((d2.rg - 0.5) * 0.25 + (d3.rg - 0.5) * 0.25 * close, 0.0) * near);
    ivec4 ways = ivec4(texelFetch(uSides, ci, 0) * 255.0 + 0.5) & 7;
    float edge = atWalls(f, ci, ways, (d3.b - 0.5) * 0.05);
    // (Even to the wall's foot, and there a narrow shadow: a floor that went dark toward its walls hid where they are.)
    float rim = (1.0 - 0.36 * edge * edge) * (1.0 - 0.44 * smoothstep(0.78, 1.0, edge));
    // The day comes in at a cave's mouth, and is gone some rooms farther in (bake.ts).
    float day = texture(uFar, uv).g;
    if (ODDS && k.a >= 64) {
      // A hall: dressed stone, and light only under its torch.
      n = normalize(vec3(g.yz, 1.0));
      a = hewnFloor(at, fract(at), k.a, vec2(d2.b, d3.b), near, n);
      // (Its stone is of the land it lies in.)
      if ((k.a & 3) != 3) a *= mix(vec3(1.0), ROCK[look] / dot(ROCK[look], vec3(0.3, 0.59, 0.11)), 0.6);
      n = normalize(n);
      glow = 0.8 * hallGlow(fract(at), k.a, uNow.w);
    } else if (dug > 0.01) {
      // (What the paint has here is how light it is: paint.ts.)
      a = clamp(1.47 * (a.r + a.g + a.b), 0.35, 1.35) * caveFloor(look, at, d1, d2, d3, edge, grain, near, n);
      n = normalize(n);
      glow = caveShine(k.a, f + 0.5, d2, d3, uNow.w);
    }
    // (And what shines beside, where no wall is between; by day it is nothing to who looks down from outside.)
    if (dug > 0.01 && (out_ < 0.5 || uNow.x > 0.02)) for (int i = 0; i < 2; i++) {
      ivec2 to = i == 0 ? ivec2(f.x > 0.0 ? 1 : -1, 0) : ivec2(0, f.y > 0.0 ? 1 : -1);
      if ((i == 0 ? (f.x > 0.0 ? ways.b : ways.a) : f.y > 0.0 ? ways.r : ways.g) == 0) continue;
      ivec4 by = ivec4(texelFetch(uCells, clamp(ci + to, ivec2(0), ivec2(uGrid.zw) - 1), 0) * 255.0 + 0.5);
      if ((by.b == 3 || by.b == 5) && by.a < 32) glow += caveShine(by.a, f + 0.5 - vec2(to), d2, d3, uNow.w);
      else if (ODDS && (by.b == 3 || by.b == 5) && by.a >= 64) glow += 0.8 * hallGlow(f + 0.5 - vec2(to), by.a, uNow.w);
    }
    // A lake in the rock: black and still, with a shore of its own.
    float mere = 0.0;
    if (ODDS && dug > 0.01) {
      vec2 q = at - 0.5 + (d2.rg - 0.5) * 0.30 + (d1.rg - 0.5) * 0.35, u = smoothstep(0.1, 0.9, fract(q));
      ivec2 i = ivec2(clamp(floor(q), vec2(0.0), uGrid.zw - 2.0));
      vec4 w = vec4(0.0);
      for (int j = 0; j < 4; j++) { ivec4 r = ivec4(texelFetch(uCells, i + ivec2(j & 1, j >> 1), 0) * 255.0 + 0.5); w += vec4(equal(ivec4(j), ivec4(0, 1, 2, 3))) * (r.r >= 7 && r.r <= 10 && (${ROCKS.map((b) => `r.b == ${b}`).join(' || ')}) ? 1.0 : 0.0); }
      mere = mix(mix(w.x, w.y, u.x), mix(w.z, w.w, u.x), u.y);
      a *= 1.0 - 0.5 * smoothstep(0.22, 0.48, mere); // (wet stone along it)
    }
    vec3 l = vec3(0.62, 0.68, 0.80) * (0.45 + 0.55 * max(0.0, dot(n, normalize(vec3(-0.35, 0.4, 0.8))))) * rim;
    // Where the floor is gone (peril.ts): lava's light on what is left of it, and the broken edge.
    int is = 0;
    float gone_ = ODDS && dug > 0.01 ? gulf(at + (d2.rg - 0.5) * 0.30, 0.0, is) : 0.0;
    if (is == ${PERIL.LAVA}) l += vec3(3.6, 0.88, 0.14) * smoothstep(0.0, 0.5, gone_) * (0.9 + 0.1 * sin(uNow.w * 0.7 + vP.x * 3.0));
    if (is != 0) a *= 1.0 - 0.55 * smoothstep(0.36, 0.49, gone_ + (d3.b - 0.5) * 0.10);
    // (A torch adds little where one's own lantern shines: no floor is burnt out.)
    vec3 mine = lantern(vP, n);
    if (k.a < 64) glow /= 1.0 + 0.7 * mine.r;
    vec3 in_ = a * (l + glow + (uSkyCol * 1.5 + uSunCol * 0.25) * day * day * rim) + byLantern(a) * mine;
    // From outside: its floor in the shade of the hour that is, darkest along its walls and the farther in, with its own fires.
    if (out_ > 0.0) {
      l = underLight() * (mix(1.0, rim, 0.55) + 0.10 * (1.0 - rim)) * mix(1.25, 1.95, day) * mix(0.22, 1.0, uOutside);
      in_ = mix(in_, underRock(a) * l + a * glow * mix(0.20, 0.75, uNow.x), out_);
    }
    col = mix(low, in_, dug);
    if (mere > 0.45) {
      float t = uNow.w;
      vec3 wn = normalize(vec3((tiled(vP.xy * 0.9 + t * 0.013).rg - 0.5) * 0.30 + (tiled(vP.xy * 2.7 - t * 0.019).rg - 0.5) * 0.22, 1.0));
      vec3 d = uLantern.xyz + vec3(0.0, 0.0, 0.6) - vP;
      float r = length(d);
      // (The rock above stands in it, dimly; the lantern lies broken in its ripples.)
      float above = tiled(vP.xy * 0.13 + wn.xy * 0.25).b * 0.6 + tiled(vP.xy * 0.41 + wn.xy * 0.4).a * 0.4;
      vec3 w = vec3(0.016, 0.040, 0.048) * (l + lantern(vP, wn) * 1.6) + vec3(0.075, 0.100, 0.125) * smoothstep(0.35, 0.8, above) * (0.35 + 1.6 * pow(1.0 - max(0.0, dot(wn, v)), 3.0));
      w += vec3(2.2, 1.1, 0.42) * uLantern.w * pow(max(0.0, dot(wn, normalize(d / max(r, 1e-3) + v))), 90.0) * smoothstep(6.0, 0.5, r);
      w += vec3(0.10, 0.12, 0.14) * smoothstep(0.62, 0.51, mere) * (0.4 + 0.6 * d3.b); // a pale line where it laps
${has === Has.ALL ? `      // (Where one can wade the rock is seen under it, and stones stand up.)
      float wade = smoothstep(0.32, 0.62, texture(uFar, uv + (d1.rg - 0.5) * 0.5 / uGrid.zw).b + (d2.b - 0.5) * 0.22);
      if (wade > 0.01) {
        w = mix(w, a * vec3(0.34, 0.46, 0.46) * (0.6 + 0.7 * d2.b) * (l + glow + mine * 0.9) + w * 0.35, 0.8 * wade);
        // (One stone at most to a square, all within it: shoalStones a second time here made all of this ground half as dear again.)
        vec2 q = mat2(0.89, 0.46, -0.46, 0.89) * vP.xy / 0.24, i = floor(q);
        vec4 lot = lots(i);
        vec2 e = q - i - 0.5 - (lot.xy - 0.5) * 0.4;
        float far = length(e * vec2(1.0, 1.2 + 0.5 * lot.y)) - 0.14 - 0.14 * lot.w - 0.12 * (d3.b - 0.5), on = step(lot.z, 0.60) * wade;
        vec3 stone = mix(vec3(0.100, 0.097, 0.092), vec3(0.185, 0.176, 0.163), lot.w) * (0.7 + 0.6 * d3.b) * mix(0.5, 1.0, smoothstep(0.0, -0.12, far));
        w = mix(w + vec3(0.035, 0.043, 0.048) * on * smoothstep(0.14, 0.02, far), stone * (l + lantern(vP, wn)), on * smoothstep(0.02, -0.02, far));
      }
` : ''}      col = mix(col, w, smoothstep(0.47, 0.53, mere) * dug);
    }
    if (gone_ > 0.49) col = mix(col, depths(at, -v.xy / max(v.z, 0.2), d2.rg, is, l, vP), smoothstep(0.49, 0.52, gone_) * dug);
  } else if (mass) {
    // From within the rock there is no land above: only the rock itself, that goes away into the dark (rock.ts).
    col = massif(vP, far, grain, near, d1, d2);
  } else {
    vec3 bare = n;
    n = normalize(n + vec3(bump, 0.0) * near * (1.0 - water));
    // (The trees are low round the character, and so are their shadows.)
    float sh = mix(1.0, sunAt(vP, bare), mix(0.45, 1.0, smoothstep(0.5, 1.5, distance(vP.xy, uLantern.xy)))) * cloudy(vP.xy);
    // (In a wood the sun comes down in flecks between the leaves.)
    // (Light, so that what lies in it is read as well as the rest.)
    // (From straight above one sees their whole length: there they are fainter still.)
    sh = mix(1.0, sh, mix(0.74, 0.60, uNow.x) * mix(1.0, 0.75, smoothstep(0.93, 0.985, v.z)));
    float ao = g.a * (1.0 - 0.86 * t.r);
    if (k.r == 4) {
      float under_ = smoothstep(0.03, 0.22, t.r) * (1.0 - 0.85 * uWeather.y), fleck = smoothstep(0.50, 0.66, d3.b * 0.34 + d2.b * 0.46 + d1.a * 0.20);
      sh = max(sh * mix(1.0, 0.74, under_), 1.30 * fleck * under_ * cloudy(vP.xy) * smoothstep(20.0, 60.0, uPx));
      ao *= mix(1.0, mix(0.80, 1.12, fleck), under_);
    }
    // (Under a roof it is dry; a road is trodden, and has the most puddles.)
    float under = k.b == 2 && uHouses > uOutside && (k.a == 0 || floor(vP.xy) == floor(uLantern.xy)) ? 0.0 : 1.0, trodden = 0.0;
    if (uWeather.x + uWeather.y > 0.0 && under > 0.0 && water < 0.99) {
      // (No squares: it goes over from room to room, and out in the land it is the road itself.)
      vec2 q = at - 0.5 + (d2.rg - 0.5) * 0.5, f = smoothstep(0.2, 0.8, fract(q));
      ivec2 i = ivec2(clamp(floor(q), vec2(0.0), uGrid.zw - 2.0));
      vec4 w = vec4(0.0);
      for (int j = 0; j < 4; j++) { int r = int(texelFetch(uCells, i + ivec2(j & 1, j >> 1), 0).r * 255.0 + 0.5); w += vec4(equal(ivec4(j), ivec4(0, 1, 2, 3))) * (r == 2 ? 1.0 : r == 11 ? 0.2 + 0.8 * smoothstep(0.02, 0.14, (c.r - c.g) / (c.r + c.g + 1e-3)) : 0.0); }
      trodden = mix(mix(w.x, w.y, f.x), mix(w.z, w.w, f.x), f.y);
    }
    // (In a town it lies deep along what closes a street, and is trodden down to the stones where people walk.)
    float drift = 0.0;
    if (k.r == 2 && k.b == 1 && uWeather.y > 0.0) {
      vec2 f = fract(at) - 0.5 + (d2.rg - 0.5) * 0.16;
      ivec4 s = ivec4(texelFetch(uSides, ci, 0) * 255.0 + 0.5) & 7;
      float to = length(f);
      if (s.x != 0) to = min(to, length(vec2(f.x, min(f.y, 0.0)))); if (s.y != 0) to = min(to, length(vec2(f.x, max(f.y, 0.0))));
      if (s.z != 0) to = min(to, length(vec2(min(f.x, 0.0), f.y))); if (s.w != 0) to = min(to, length(vec2(max(f.x, 0.0), f.y)));
      drift = smoothstep(0.17, 0.40, to + (d3.b - 0.5) * 0.22);
    }
    // (Snow lies thick on it; what grows and the stones stand up out of it, and a marsh's black water shows.)
    float lies = (1.0 - smoothstep(0.45, 0.95, water)) * under * mix(0.96, mix(0.42, 0.22, afar) * (1.0 - 0.8 * uTown.y * smoothstep(0.55, 0.95, trodden)) + 0.40 * uTown.y * uWeather.y * smoothstep(0.44, 0.60, d1.a * 0.45 + d2.b * 0.35 + d3.b * 0.20), trodden * (1.0 - drift)) * (1.0 - 0.45 * lamps);
${!wet ? '' : `    // (It lies out to the water, wet and grey the last bit.)
    lies *= 1.0 - 0.80 * smoothstep(0.30, 0.48, c.a + (d3.b - 0.5) * 0.12);
    a = mix(a, vec3(0.200, 0.218, 0.240) * (0.75 + 0.5 * d3.b), uWeather.y * smoothstep(0.10, 0.36, c.a) * smoothstep(0.62, 0.50, c.a) * (1.0 - bog)); // (the wet bank, not the bed under the water)
`}${!marsh ? '' : `    // (Last year's sedge stands up out of it.)
    lies *= 1.0 - 0.75 * bog * smoothstep(0.110, 0.175, a.r);
`}    a = soaked(a, (1.0 - water) * under);
    float white = 0.0;
    if (uWeather.y > 0.005 && water < 0.99) {
      ivec2 of_ = ivec2(floor(at + clamp((d1.rg - 0.5) * 1.5 + (d2.rg - 0.5) * 0.30, -0.36, 0.36)));
      vec2 lean_;
      int kind = growsOn(of_);
      float blade = NEAR && (kind == 1 || kind > 2) ? textureLod(uStuff, vec3(vP.xy * TILE[${STUFF.GRASS}].x, ${STUFF.GRASS}.0), grain + log2(TILE[${STUFF.GRASS}].x)).b : 0.0;
      float hides = snowBed(vP.xy, kind, d1, d2, d3, blade, near, lean_), at_ = 1.02 - 1.12 * uWeather.y, grain_ = d1.b * 0.6 + d2.b * 0.4;
      // (It rounds all that is small under it, and lies on the top of what stands up.)
      vec3 smooth_ = normalize(bare + vec3(mix(lean_, bump * 0.35, grown), 0.0) * uWeather.y);
      white = lies * hides * smoothstep(at_, at_ + 0.22, grain_ * 0.7 + 0.3 * n.z) * smoothstep(0.42, 0.78, bare.z) * mix(1.0, smoothstep(0.42, 0.80, n.z), grown) * (1.0 - 0.85 * bogWet);
      // (What is seen through it: dry grass; on stones and by water grey slush.)
      if (kind != 2) a = mix(a, kind < 0 ? vec3(0.170, 0.172, 0.176) * (0.55 + 0.8 * d3.b) : vec3(0.225, 0.186, 0.112) * (0.55 + 0.9 * blade), uWeather.y * near * (1.0 - grown) * (kind < 0 ? 0.8 : 1.0 - trodden) * (1.0 - bogWet));
      // (Trodden snow in a town is grey slush, whatever is under it.)
      if (k.r == 2 && k.b == 1) a = mix(a, dot(a, vec3(0.3, 0.5, 0.2)) * vec3(0.96, 1.00, 1.08), 0.78 * uWeather.y);
      a = snowed(a, 0.45 + 0.2 * d2.b, white);
      n = normalize(mix(n, smooth_, white * (1.0 - trodden * uTown.y * (1.0 - drift))));
      ao = mix(ao, 1.0, 0.25 * white);
    }
    snow_ = white * (1.0 - water);
    float pool = puddle(vP.xy, d3.b, smoothstep(0.985, 0.998, normalize(vec3(g.yz, 1.0)).z) * (1.0 - water) * under * (1.0 - uWeather.y), trodden) * near;
    a *= mix(1.0, 0.6, pool);
    gloss *= 1.0 - uWeather.y;
    col = lit(a, n, vP, sh * mix(1.0, ao, 0.35), ao) + lastLight(a, n, ao) + flashed(a, n, vP);
${!marsh ? '' : `    // (Black water: the sky in it, brown with peat.)
    if (bogWet > 0.0) {
      vec3 wn = normalize(vec3((tiled(vP.xy * 1.3 + uNow.w * 0.006).rg - 0.5) * 0.22, 1.0));
      // (Clouds stand in it, and go as the eye goes.)
      float sky_ = smoothstep(0.34, 0.68, tiled(vP.xy * 0.23 + v.xy * 1.4 + wn.xy * 0.2 + uNow.w * 0.0011).b);
      col += bogWet * skyIn(reflect(-v, wn)) * mix(vec3(0.84, 0.68, 0.40), vec3(0.92, 0.72, 0.42), uNow.x) * (mix(0.06 + 0.30 * sky_, 0.10 + 0.50 * sky_, uNow.x) + 0.60 * pow(1.0 - max(0.0, dot(wn, v)), 3.0));
    }
`}    // Light that comes back from the sunny side over, on what is steep: a mountain's shade is no hole.
    col += a * uSunCol * vec3(0.105, 0.100, 0.095) * (smoothstep(0.35, 1.3, length(g.yz)) * (1.0 - sh) * smoothstep(0.1, 0.4, uSunDir.z) * (1.0 - uNow.x));
    // (What is dark by nature, a wood's floor, still takes the lantern's light: one sees where one stands.)
    if (uLantern.w > 0.2) col += lantern(vP, n) * max(vec3(0.0), vec3(0.088, 0.074, 0.052) - a) * (0.8 * uNow.x);
    if (water < 0.99 && under > 0.0) col = shining(col, n, vP, pool, sh * (1.0 - water));
    // (The windows stand in the puddles.)
    if (pool > 0.0) col += WARM * (pool * lamps * 0.5);
    // Stones worn smooth: the sky in them, and the low sun; more after rain.
    float wetness = clamp(0.22 + uWeather.x, 0.0, 1.0) * gloss;
    if (NEAR && wetness > 0.0) {
      vec3 sheen = normalize(bare + vec3(bump * 0.45, 0.0));
      float f0 = 0.05 + 0.8 * pow(1.0 - max(0.0, dot(sheen, v)), 3.5);
      col += wetness * (skyIn(reflect(-v, sheen)) * f0 * 0.9 * ao + uSunCol * sh * (0.34 * pow(max(0.0, dot(sheen, normalize(uSunDir + v))), 26.0)));
      col += WARM * (lamps * wetness * 0.24 * pow(max(0.0, sheen.z), 4.0));
    }
${far ? '' : `    // Where the ground is gone (rift.ts): bare rock along its broken edge, and what one sees down there.
    if (BROKEN && riftNear(ci) && water < 0.5) {
      float g_ = rift(at, 0.0);
      if (g_ > 0.05) g_ += broken(at) + (d3.b - 0.5) * 0.10;
      vec3 rock = mix(vec3(0.115, 0.110, 0.100), vec3(0.245, 0.230, 0.200), d3.b * 0.6 + d2.a * 0.4);
      col = mix(col, lit(whitened(soaked(rock, 1.0), n, d1.b * 0.6 + d2.b * 0.4, 0.92), n, vP, sh, ao) + lastLight(rock, n, ao), 0.9 * smoothstep(0.20, 0.42, g_ + (d3.a - 0.5) * 0.24));
      if (g_ > 0.49) col = mix(col, riftSeen(at, -v.xy / max(v.z, 0.25), vP), smoothstep(0.49, 0.53, g_));
    }
`}    // The light of the windows on the street.
    if (lamps > 0.0) col += (a + 0.015) * WARM * (lamps * 2.1 * (0.6 + 0.4 * max(0.0, n.z)));
    // Wet earth along the water.
    col *= 1.0 - 0.32 * smoothstep(0.12, 0.42, c.a) * (1.0 - water) * near;
    if (water > 0.01) {
      // It runs where the map says, in two turns that take over from each other.
      vec4 fl = texture(uFlow, uv);
      float runs = 1.0 - fl.a, mirror = smoothstep(0.84, 0.97, fl.a);
      vec2 way = fl.rg * 2.0 - 1.0;
      float pace = length(way);
      vec2 dir = way * 0.5 + vec2(0.05, 0.03) * runs;
      // (Water that is no room, waters.ts, is still and muted: it does with two looks at the ripples for ten.)
      bool scene = k.b == 0 && k.r >= 7 && k.r <= 10 && (k.a >> 4) != 2;
      float t = uNow.w * 0.35;
      float p1 = fract(t), p2 = fract(t + 0.5), w = abs(p1 * 2.0 - 1.0);
      vec4 big, fine;
      if (scene) big = tiled(vP.xy * 1.1 - uNow.w * 0.009), fine = tiled(vP.xy * 3.7 + uNow.w * vec2(0.017, -0.012));
      else {
        vec4 w1 = tiled((vP.xy - dir * (p1 - 0.5)) * 1.1), w2 = tiled((vP.xy - dir * (p2 - 0.5)) * 1.1 + 0.37);
        vec4 r1 = tiled((vP.xy - dir * (p1 - 0.5) * 1.4) * 3.7), r2 = tiled((vP.xy - dir * (p2 - 0.5) * 1.4) * 3.7 + 0.71);
        big = mix(w1, w2, w); fine = mix(r1, r2, w);
      }
      // White water lies in long threads. (How the current runs is painted with the bed, wet.ts DRAWN_GLSL.)
      float thread = 0.0;
      if (NEAR && !scene && pace > 0.15 && fl.b > 0.02) {
        vec2 l = way / pace;
        if (fl.b > 0.02) {
          // (The two turns are farther apart where it is swift.)
          vec2 side = vec2(-l.y, l.x);
          float much = 0.35 + 0.6 * fl.b;
          thread = mix(glints(vP.xy - l * (p1 - 0.5) * 1.5, side, uNow.w, much), glints(vP.xy - l * (p2 - 0.5) * 1.5 + 0.41, side, uNow.w, much), w);
        }
      }
      float calm = smoothstep(3.0, 26.0, uPx);
      vec3 wn = normalize(vec3(((big.rg - 0.5) * 0.55 + (fine.rg - 0.5) * 0.4 * near) * calm * (1.0 + 0.7 * fl.b) * mix(1.0, 0.25, fl.a) * (1.0 - 0.8 * mirror), 1.0));
      float fres = 0.05 + 0.75 * pow(1.0 - max(0.0, dot(wn, v)), 4.0);
      vec3 h = normalize(uSunDir + v);
      // By the hour: a low sun strews its light over all of it.
      float low = 1.0 - smoothstep(0.2, 0.55, uSunDir.z);
      // What glitters: the two ripples against each other.
      float sparks = (big.b + fine.b) * 0.7 + (big.a + fine.a) * 0.3;
      float glint = 0.0;
      if (!scene && uNow.x < 0.98 && uPx > 18.0) glint = 0.20 * glitter(sparks, 0.70 * big.b + 0.35 * low) * smoothstep(0.34, 0.70, big.b) * smoothstep(18.0, 60.0, uPx) * smoothstep(0.35, 0.9, dot(normalize(vec3((big.rg - 0.5) * 1.4 + (fine.rg - 0.5) * 0.5, 1.0)), h)) * (1.0 - uNow.x);
      // The sun itself in it: a soft streak and a few glitters, by the water's own light, so that no room of it is ever white (that is ice), whichever way the map
      // is turned. (The moon has a road of its own: nightWater.)
      float faces = max(0.0, dot(wn, h)), lies = pow(faces, 24.0);
      float spec = glint * (0.45 + 0.75 * low) * calm * uGlint;
      float gleam = (1.0 - 0.9 * uNow.x) * sh * min(1.0, uSunCol.g) * (0.10 * lies + 1.6 * lies * lies * glitter(sparks, 0.30) * near);
      vec3 sunny = uSunCol / max(0.05, dot(uSunCol, vec3(0.3, 0.59, 0.11)));
      // Its colour was painted with the land, bed and depth and all (../wet.ts BED_GLSL): from the waterline (0) to where one swims (1).
      float swum = smoothstep(0.90, 0.985, c.a), wade = 1.0 - (swims = swum), depth = smoothstep(${DEPTH.line.toFixed(2)}, ${DEPTH.wade.toFixed(2)}, c.a);
      if (NEAR && uFine > 1.5 && uPx > 30.0) {
        // (It breaks in the ripples.)
        vec4 q = texture(uPaint, uv + (off + (wn.xy + (fine.rg - 0.5) * 0.10) * 0.22 * smoothstep(0.55, 0.75, c.a)) / uGrid.zw);
        a = mix(a, q.rgb * q.rgb * (0.80 + 0.40 * d1.b), smoothstep(0.50, 0.62, q.a));
      }
      // Pebbles on the bed, and what drifts over the deep.
      a *= 1.0 + near * (wade * (1.0 - 0.65 * depth) * ((d3.b - 0.5) * 1.1 + (d2.a - 0.5) * 0.7) + swum * (big.b - 0.5) * (scene ? 0.12 : 0.40));
      // (A lake and the sea have a long slow swell instead of a current.)
      float surf = 0.0;
      if (scene || fl.a > 0.3) {
        float roll = sin(dot(vP.xy, vec2(1.1, 3.3)) + (d1.b - 0.5) * 8.0 + (big.b - 0.5) * 2.0 + uNow.w * 0.45), cross_ = sin(dot(vP.xy, vec2(-2.9, 2.3)) + (d1.a - 0.5) * 7.0 - uNow.w * 0.31);
        a *= 1.0 + swum * smoothstep(5.0, 24.0, uPx) * (scene ? 0.10 : 0.24) * (roll * (0.65 + 0.35 * cross_) + smoothstep(0.55, 1.0, roll) * smoothstep(0.42, 0.62, big.b));
      }
      if (scene && far4.g < 0.24 && near > 0.0) {
        // Where the sea is wide it comes in at its shore: lines of foam, that break here and there and run up on the sand.
        vec2 by_ = 1.7 / uGrid.zw;
        float wide_ = smoothstep(0.20, 0.34, max(max(textureLod(uFar, uv + by_, 0.0).g, textureLod(uFar, uv - by_, 0.0).g), max(textureLod(uFar, uv + by_ * vec2(1.0, -1.0), 0.0).g, textureLod(uFar, uv - by_ * vec2(1.0, -1.0), 0.0).g)));
        float out_ = far4.g + (d1.b - 0.5) * 0.10 + (d2.b - 0.5) * 0.035, s_ = fract(out_ * 17.0 + uNow.w * 0.055);
        surf = wide_ * near * smoothstep(0.20, 0.06, out_) * smoothstep(0.0, 0.10, s_) * smoothstep(0.55, 0.12, s_) * smoothstep(0.46, 0.62, big.b * 0.45 + d2.a * 0.35 + fine.b * 0.20);
      }
      if (uFine > 2.5) {
        // (The light plays on the bed, a net that wanders.)
        float net = 1.0 - 9.0 * abs(tiled(vP.xy * 1.15 + uNow.w * vec2(0.021, 0.013)).b - tiled(vP.xy * 1.05 - uNow.w * vec2(0.017, 0.019) + 0.37).b);
        a *= 1.0 + 0.40 * max(0.0, net) * sh * near * (1.0 - uNow.x) * wade;
      }
      vec3 deep = a * (uSkyCol * 1.15 + uSunCol * (0.22 + 0.3 * sh) + lantern(vP, wn));
      vec3 wat = mix(deep, skyIn(reflect(-v, wn)), fres * (1.0 - 0.45 * wade)) + uSunCol * spec * (1.0 - uTown.x) * sh;
      wat += sunny * dot(wat, vec3(0.3, 0.59, 0.11)) * gleam * (1.0 - uTown.x);
      // Foam: a broken line where it laps, and threads of it where shallow water runs.
      ripple = near * smoothstep(0.60, 0.80, fine.b * 0.65 + big.b * 0.35);
      float lace = fine.b * 0.6 + big.b * 0.4, runs_ = smoothstep(0.12, 0.40, pace);
      float edge = smoothstep(0.50, 0.58, c.a) * smoothstep(0.78, 0.60, c.a);
      float foam = edge * 0.34 * smoothstep(0.52, 0.72, lace + (d1.a - 0.5) * 0.5) * near * mix(1.0, 0.35, fl.a);
      foam = max(foam, wade * runs_ * near * (scene ? 0.0 : 1.0) * smoothstep(0.55, 0.72, big.b * 0.75 + fine.a * 0.25 + 0.05 * (1.0 - depth)) * smoothstep(0.44, 0.70, fine.b) * 0.38);
      foam = max(foam, 0.40 * surf);
      float swift = fl.b * mix(smoothstep(0.62, 0.86, fine.b * 0.5 + big.b * 0.3 + fl.b * 0.2), thread * (0.45 + 0.75 * fine.b), step(0.15, pace)) * near;
      // (At the very edge the wet ground shows through.)
      wat = mix(wat, col * vec3(0.55, 0.56, 0.50), 0.75 * smoothstep(0.64, 0.50, c.a));
${!wet ? '' : `      // Where one must swim there are wavelets on it.
      if (!scene && swum > 0.0 && uPx > 16.0 && far < 0.5) {
        drawn = strokes(vP.xy, way, uNow.w, uPx) * swum * smoothstep(0.5, 0.15, far) * smoothstep(16.0, 30.0, uPx) * (1.0 - fl.b);
        wat = mix(wat, vec3(0.30, 0.44, 0.50) * (uSkyCol * 0.9 + uSunCol * 0.32) + vec3(0.006, 0.010, 0.014), 0.60 * drawn);
      }
      vec4 rock_ = vec4(0.0);
      if (wade > 0.01 && uFine > 0.5 && near > 0.0) {
        vec2 lean = vec2(0.0);
        rock_ = shoalStones(vP.xy, way * (1.0 - mirror), 0.34, vec2(d3.b - 0.5, lace - 0.5), uPx, lean) * smoothstep(0.0, 0.5, wade);
        foam = max(foam, rock_.z * (1.0 - rock_.x) * (0.35 + 0.65 * runs_));
        if (rock_.x > 0.0) {
          vec3 s_ = mix(vec3(0.075, 0.070, 0.060), vec3(0.205, 0.190, 0.160), rock_.w * 0.7 + d3.b * 0.3) * (0.8 + 0.4 * d2.b) * mix(0.50, 1.0, smoothstep(0.0, 0.35, rock_.y));
          vec3 sn = normalize(vec3(lean * 0.55 + (d3.rg - 0.5) * 0.5 * near, 1.0));
          s_ = whitened(soaked(s_, 1.0), sn, d1.b * 0.6 + d2.b * 0.4, 0.9 * smoothstep(0.1, 0.5, rock_.y));
          wat = mix(wat, lit(s_, sn, vP, sh, 1.0) + lastLight(s_, sn, 1.0) + flashed(s_, sn, vP), rock_.x);
        }
      }
      float frozen = 0.0;
      ${!(damp & Damp.ICY) ? 'if (false)' : 'if (uIce.x > 0.004)'} {
        // Ice: grey-blue and dull, with a little snow on it (the land beside it is the white one, so that the water is still found); what runs under it is not seen, and the stones stand up out of it.
        float grain = clamp((d1.b * 0.55 + d2.a * 0.45 - 0.28) * 2.2, 0.0, 1.0);
        frozen = iced(wade, smoothstep(0.35, 0.75, fl.a), smoothstep(0.985, 0.80, c.a), grain) * (1.0 - rock_.x) * (1.0 - smoothstep(0.1, 0.5, fl.b));
        vec3 pale = mix(vec3(0.074, 0.118, 0.150), vec3(0.150, 0.205, 0.240), 0.5 * d2.b + 0.3 * d3.b + 0.2 * uIce.x);
        pale = snowed(pale, d1.b * 0.6 + d2.b * 0.4, smoothstep(0.62, 0.92, d1.a * 0.6 + d2.b * 0.4 + 0.25 * uWeather.y) * uWeather.y * 0.45);
        vec3 on_ = pale * (uSkyCol + uSunCol * (sh * uSunDir.z) + lantern(vP, vec3(0.0, 0.0, 1.0))) + uSkyCol * 0.08 + flashed(pale, vec3(0.0, 0.0, 1.0), vP);
        wat = mix(wat, on_, frozen * mix(0.45, 0.90, smoothstep(0.1, 0.8, uIce.x)));
        foam *= 1.0 - frozen;
        swift *= 1.0 - frozen;
      }
`}      wat = mix(wat, (uSkyCol + uSunCol * 0.4 * sh) * 0.55, clamp(foam * 0.50 + swift * 0.8, 0.0, 0.7));
      if (${fall} && k.b < 2 && k.a >= 64 && k.r >= 7 && k.r <= 10) {
        // Below a fall (flow.ts, footOf): it boils at the foot, and is drawn out down the river until it is gone.
        int d = k.a >> 4 & 3;
        vec2 f = fract(at), way = d == 0 ? vec2(0.0, 1.0) : d == 1 ? vec2(0.0, -1.0) : d == 2 ? vec2(1.0, 0.0) : vec2(-1.0, 0.0), side = vec2(-way.y, way.x);
        float down = dot(f - 0.5, way) + 0.5, x = dot(f - 0.5, side), t = uNow.w, high = float(k.a >> 7);
        // (Beside it the river goes on: there the foam thins out, unless the fall does too.)
        ivec4 by = ivec4(texelFetch(uCells, clamp(ci + ivec2(side) * (x < 0.0 ? -1 : 1), ivec2(0), ivec2(uGrid.zw) - 1), 0) * 255.0 + 0.5);
        float from = down - mix(0.115 - (${SILL_GLSL}), 0.12, high);
        float along = dot(vP.xy, side), ragged = tiled(vec2(down * 0.9 - t * 0.02, along * 0.4)).a - 0.5;
        float boil = tiled(vP.xy * 1.7 - way * t * 0.09).b * 0.5 + tiled(vP.xy * 3.1 + (way * 0.4 + side) * t * 0.05 + 0.37).a * 0.5;
        float drawn = tiled(vec2(along * 2.6, down * 0.55 - t * 0.075)).b * 0.6 + fine.b * 0.4;
        float left = 1.0 - smoothstep(0.0, 0.56, from + (tiled(vec2(along * 0.9, t * 0.013)).b - 0.5) * 0.8);
        left *= smoothstep(1.0, 0.75, down);
        if (high > 0.5) left *= smoothstep(0.5, 0.3, abs(x) + ragged * 0.2);
        else if (by.b > 1 || by.a >> 4 != k.a >> 4 || by.r < 7 || by.r > 10) left *= smoothstep(0.5, 0.36, abs(x) + ragged * 0.25);
        // (Thick where it boils, farther down a net of foam that comes apart as it goes.)
        float thick = smoothstep(0.50, 1.15, left * 1.05 + (boil - 0.5) * 1.3 + (drawn - 0.5) * 0.9 + (fine.b - 0.5) * 0.6) * smoothstep(0.0, 0.45, left);
        float net = smoothstep(0.085, 0.015, abs(big.b * 0.55 + fine.b * 0.45 - 0.5 + (drawn - 0.5) * 0.25)) * smoothstep(0.05, 0.55, left);
        // (Green water full of air, white only where it breaks: never a sheet of white.)
        vec3 air_ = uSkyCol * 1.15 + uSunCol * 0.32 * sh;
        wat = mix(wat, air_ * vec3(0.20, 0.32, 0.33) + lantern(vP, wn) * 0.1, 0.62 * smoothstep(0.05, 0.75, left));
        wat = mix(wat, air_ * 0.56 * (0.25 + 1.05 * mix(boil, fine.b, 0.5)) + lantern(vP, wn) * 0.2, max(0.62 * thick, 0.34 * net));
      }
      // Winter's water is cold and dark, slate where one swims and paler grey over gravel.
      if (uWeather.y > 0.005) wat = mix(wat, dot(wat, vec3(0.25, 0.60, 0.15)) * mix(vec3(0.68, 0.98, 1.30), vec3(0.38, 0.80, 1.75), swims) * 0.90, 0.80 * uWeather.y);
      // Where snow lies a shelf of ice hangs out along the banks, dull and grey-blue beside the snow, with a broken edge and the dark water under it: too narrow to stand on.
      if (uWeather.y > 0.2 && near > 0.0) {
        float wide_ = textureLod(uPaint, uv, log2(0.615 * float(textureSize(uPaint, 0).x) / uGrid.z)).a * 1.02; // (over six tenths of a room, however fine the paint is)
        float at_ = mix(wide_, min(c.a + 0.13, wide_ + 0.35), wade) + (d2.b - 0.5) * 0.24 + (d3.b - 0.5) * 0.07, shelf = smoothstep(0.790, 0.770, at_) * near * smoothstep(0.2, 0.6, uWeather.y);
        wat *= 1.0 - 0.45 * uWeather.y * smoothstep(0.88, 0.79, at_) * (1.0 - shelf);
        // (By how much light there is and not by its colour: a warm sun made sand of it.)
        float ice_ = dot(uSkyCol + uSunCol * (sh * uSunDir.z), vec3(0.25, 0.60, 0.15)) * mix(0.190, 0.265, d2.a * 0.6 + d3.b * 0.4) * (1.0 + 0.30 * smoothstep(0.735, 0.770, at_));
        wat = mix(wat, ice_ * vec3(0.74, 1.00, 1.30) + 0.24 * lantern(vP, vec3(0.0, 0.0, 1.0)), 0.92 * shelf);
      }
      if (mirror > 0.0 && uPx > 26.0) wat += starsIn(vP, wn, v) * mirror * 0.55 * (1.0 - uWeather.z);
      col = mix(col, wat + nightWater(vP, wn, v, 1.0 - fl.b, fl.a, sparks) * sh${!wet ? '' : ' * (1.0 - rock_.x) * (1.0 - frozen)'} + flashed(vec3(0.16, 0.19, 0.24), wn, vP), water);
    }
    // A cave's own land lies in its shade.
    col = mix(uMist.rgb * 0.16 + col * 0.06, col, k.b == 2 && (k.a == 0 || floor(vP.xy) == floor(uLantern.xy)) ? uHouses : uOutside);
    if (k.b == 0 && uCave > 0.01) col = mix(col, massif(vP, far, grain, near, d1, d2), uCave);
  }

${broken ? `  // Nobody can say where that side leads: a still, pale edge of mist.
  float odd = oddMist(at, ci, vec2(d1.b * 0.7 + d1.a * 0.3, d2.b * 0.6 + d2.a * 0.4)) * smoothstep(6.0, 16.0, uPx);
  if (odd > 0.0) col = mix(col, mix(vec3(0.030, 0.034, 0.042) + lantern(vP, vec3(0.0, 0.0, 1.0)) * 0.10, dot(uMist.rgb, vec3(0.3, 0.6, 0.1)) * vec3(1.06, 1.08, 1.08) + dot(uSunCol, vec3(0.04)) + vec3(0.030, 0.034, 0.042) * uNow.x + lantern(vP, vec3(0.0, 0.0, 1.0)) * 0.12, uOutside), 0.52 * min(1.0, odd));
` : ''}  // What is no room is a little dimmer.
  col *= mix(1.0, 0.78, smoothstep(0.0, 1.4, far));
  // (The sea of mist and its drift are five looks at a texture: only where there is some of it.)
  float gone = unseen(vP.xy);
  if (far > 5.0) {
    float drift = tiled(vP.xy * 0.021 + uNow.w * 0.0011).b * 0.65 + tiled(vP.xy * 0.063 - uNow.w * 0.0017).b * 0.35;
    gone = max(gone, smoothstep(8.0, 17.0, far + (drift - 0.5) * 6.0) * (1.0 - smoothstep(1.1 + uBrim, 2.8 + uBrim, vP.z / uLift + (drift - 0.5) * 1.2)));
  }
  {
    float much = seenGrey(gone) * (1.0 - 0.85 * min(1.0, lamps * 1.6));
    grey = vec4(grey.x * much, 1.0 - (1.0 - grey.y) * much, grey.zw * much);
  }
  col = aired(inValley(col, vP), vP);
${marsh ? `  // (Mist gathers over a marsh, but its black pools show through: they are what tells it from a meadow.)
  col = mix(misty(col, vP, 0.0), col, 0.36 * bog);
` : '  col = misty(col, vP, 0.0);\n'}  if (gone > 0.0) col = mix(col, behind(vP, 0.95 * uLift), gone);
  // (The light of a lamp keeps its colour: it falls out over the edge.)
  col = film(col);
  // (The night is blue: some of the dark that the film's curve has pressed together is let out again, but where a lamp or the lantern shines.)
  float night = uNow.x * uOutside;
  if (night > 0.0) {
    // What grows there is told by its hue and by what glimmers in it, not by light: grass is a cold green with dew on its tips, dry hills a dusky mauve with
    // pale straw, a wood's floor black-brown. (By the paint as it is from room to room, not by each dry patch.)
    if (k.b <= 1 && water < 0.99) {
      vec4 is_ = textureLod(uPaint, uv, 3.0);
      vec3 is = is_.rgb * is_.rgb;
      float green = smoothstep(-0.075, 0.075, (is.g - is.r) / (is.g + is.r + 1e-3)), floor_ = smoothstep(0.085, 0.055, is.g);
      float own_ = night * (1.0 - water) * (1.0 - snow_) * (1.0 - smoothstep(3.6, 0.8, distance(vP.xy, uLantern.xy)) * uLantern.w) * (1.0 - min(1.0, lamps * 1.6));
      float l = dot(col, vec3(0.25, 0.55, 0.20));
      vec3 hue = mix(mix(vec3(1.04, 0.95, 1.00), vec3(0.68, 1.04, 0.84), green), vec3(0.86, 0.92, 0.80), floor_);
      // (A river's bars are dark wet sand: pale they were floes.)
      float bar_ = smoothstep(0.10, 0.36, is_.a);
      col = mix(col, l * mix(mix(hue, vec3(1.14, 1.00, 0.76), smoothstep(0.13, 0.20, is.r)), vec3(1.08, 1.00, 0.86) * 0.96, bar_) * mix(1.0, 1.10, floor_), mix(0.66, 0.85, bar_) * own_);
${!marsh ? '' : `      // (A marsh is seen to be wet: a pale gleam lies along its pools.)
      if (bogWet > 0.0) col = mix(col, l * vec3(0.72, 1.02, 1.06) + vec3(0.075, 0.098, 0.102) * smoothstep(0.50, 0.66, d1.b * 0.45 + d2.a * 0.40 + d3.b * 0.15), 0.8 * bogWet * own_);
`}      // (Between the crowns the moon comes down in flecks.)
      col += dot(uSunCol, vec3(0.3, 0.4, 0.3)) * vec3(0.72, 0.98, 0.92) * own_ * floor_ * near * 0.085 * smoothstep(0.60, 0.70, d2.b * 0.55 + d1.a * 0.45) * (0.6 + 0.8 * d3.b);
      // (The sheen: streaks where the grass lies over, that the wind goes through.)
      float tips = smoothstep(0.52, 0.80, d3.b * 0.55 + d2.a * 0.45), swathe = smoothstep(0.34, 0.70, d1.a);
      vec3 sky_ = vec3(0.32, 0.46, 0.42) * (0.32 + 0.68 * clamp(uSunCol.b * 1.6, 0.0, 1.0));
      col += sky_ * own_ * near * (green * (1.0 - floor_) * (0.05 + 0.16 * tips) * swathe) + vec3(0.36, 0.34, 0.34) * own_ * near * (1.0 - green) * (1.0 - floor_) * 0.10 * smoothstep(0.60, 0.80, d3.b * 0.4 + d2.b * 0.6);
    }
    col = mix(col, pow(max(col, vec3(0.0)), vec3(0.68)) * vec3(0.92, 0.98, 1.06), ${NIGHT.out} * night * (1.0 - smoothstep(0.35, 0.7, dot(col, vec3(0.33)))));
    col *= mix(vec3(1.0), vec3(0.88, 0.95, 1.11), night * smoothstep(0.12, -0.02, col.r - col.b));
    // (Nor does pale rock glow with it.)
    float light_ = dot(col, vec3(0.25, 0.50, 0.25)), cool_ = night * smoothstep(0.12, -0.02, col.r - col.b);
    col = mix(col, light_ * vec3(0.74, 0.92, 1.12), 0.45 * smoothstep(0.10, 0.26, light_) * cool_);
    // Water has the sky in it and is the lightest of the land: blue where one swims, grey with the bed in it where one wades, the moon broken in the ripples of both.
    if (water > 0.0) {
      light_ = dot(col, vec3(0.25, 0.50, 0.25));
      float moon_ = clamp(uSunCol.b * 1.6, 0.0, 1.0), room_ = smoothstep(0.9, 0.2, far);
      vec3 as_ = mix(vec3(0.030, 0.048, 0.062) + vec3(0.80, 1.00, 1.14) * 0.92 * light_, vec3(0.010, 0.036, 0.078) + vec3(0.50, 0.92, 1.28) * 0.90 * light_, swims) * mix(0.86, 1.10, moon_);
      as_ += vec3(0.095, 0.120, 0.130) * drawn + vec3(0.070, 0.092, 0.112) * (ripple * room_ * mix(0.35, 1.0, moon_) * mix(0.75, 1.0, swims));
      // (Where it laps a broken line of silver.)
      as_ += vec3(0.075, 0.095, 0.105) * smoothstep(0.47, 0.54, c.a) * smoothstep(0.68, 0.58, c.a) * smoothstep(0.42, 0.62, d2.b * 0.6 + d1.a * 0.4) * near;
      col = mix(col, as_, 0.88 * water * cool_);
    }
  }
  if (snow_ > 0.0) {
    col = snowTone(col, snow_ * uOutside * (1.0 - gone));
    // Crystals that catch the light, where it falls.
    if (NEAR && uFine > 1.5 && uPx > 60.0) {
      vec2 q = vP.xy * 46.0, i = floor(q);
      float h = fract(sin(dot(i, vec2(12.9898, 78.233))) * 43758.5453), r = length(q - i - 0.5 - (vec2(fract(h * 57.3), fract(h * 91.7)) - 0.5) * 0.5);
      col += vec3(0.30, 0.32, 0.34) * (step(0.985, h) * smoothstep(0.34, 0.10, r) * snow_ * smoothstep(60.0, 110.0, uPx) * smoothstep(0.52, 0.80, d1.b * 0.4 + d2.b * 0.6 + 0.1) * mix(1.0, 0.7, uNow.x));
    }
  }
  col = dimmedAt(greyLand(veiled(col), grey), at, ci, mix(d1.b, d3.b, 0.4), 1.0 - gone, snow_);
  o = vec4(gridded(col, vP.xy, d2.rg, gone), 1.0);
}`;
};
