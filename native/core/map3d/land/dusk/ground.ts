// The ground as it is seen near by: grass with blades, cobbles that catch the
// light, earth with stones in it, the shade round what stands on it and the
// light that falls out of the windows. (The rest is the land's own, index.ts.)

import { RIFT_GLSL } from '../rift';
import { ROCKS } from '../bake';
import { DUSK_GLSL } from './glsl';
import { SILL_GLSL } from './bridges';
import { DUG_AT_GLSL } from './sight';
import { GUST_GLSL } from '../wind';
import { GREY_AT, GREY_GLSL, RIM_GLSL } from '../grey';
import { PERIL_GLSL, PERIL } from '../peril';
import { Damp, fair, wetOnly } from '../weather/glsl';
import { STUFF } from './matter';

export interface Glsl { GRID: string; LIGHT: string; SHADOW: string; TILED: string; CLOUD: string; SEA: string; BEHIND: string; RISEN: string; HALL: string; WEATHER: string; NIGHT_WATER: string; LINES: string }

/** What a patch of the ground has in it (bake.ts `wildPatches`): neither water nor what one goes or falls into; water; caves too, while none is open; anything. */
export const enum Has { NOTHING, WATER, ROCK, ALL }
/**
 * A program a kind of patch (`has`), each for the weather there is (`damp`). With nothing to go into and no water it is small enough for the
 * card to work out sixteen dots at once instead of eight (tools/map3d/simd.mjs tells), which is worth more than what is skipped.
 */
export const groundFs = (glsl: Glsl, far = false, has = Has.ALL, damp = Damp.ANY): string => /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uPaint, uCells, uFar, uFlow, uSides;
uniform float uPx; // device px a room
uniform float uHouses; // uOutside for what is in a house
uniform float uGlint;
${glsl.GRID}
${glsl.LIGHT}
${glsl.SHADOW}
${glsl.TILED}
${glsl.CLOUD}
${glsl.SEA}
${glsl.BEHIND}
${DUSK_GLSL}
${[fair, wetOnly, (s: string) => s][damp]!(glsl.WEATHER)}
${glsl.NIGHT_WATER}
${glsl.HALL}
${PERIL_GLSL}
${far ? '' : RIFT_GLSL}
${glsl.LINES}
${DUG_AT_GLSL}
${GUST_GLSL}
${GREY_AT}
${GREY_GLSL}
${RIM_GLSL}
in vec3 vP;
out vec4 o;

vec3 skyIn(vec3 r) { return mix(uMist.rgb * 1.1, uSkyCol * 0.95, clamp(r.z * 1.4, 0.0, 1.0)); }

// A cobbled street: grey stones, some warmer, some darker, with earth in the joints and moss in places,
// and dusty here and there.
const vec3 STREET = vec3(0.158, 0.150, 0.137);
vec3 street(vec4 m, vec4 d1, vec4 d2) {
  vec3 stone = STREET * mix(vec3(1.09, 1.0, 0.88), vec3(0.93, 1.0, 1.06), fract(m.a * 7.3)) * (0.78 + 0.44 * m.a) * (0.46 + 0.78 * m.b);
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

const bool WILD = ${has >= Has.ROCK}; // rock
const bool OPEN = ${has === Has.ALL}; // a cave that is open, chasms
const bool WATER = ${has > Has.NOTHING};
const bool NEAR = ${far ? 'false' : 'true'}; // (from high up a plainer program does: a third quicker)
// Snow is white in the sun and blue in the shade: a third of the light's warmth is not in it. (a: what col was lit from.)
vec3 snowLit(vec3 col, vec3 a, float sh) {
  float snowy = smoothstep(0.22, 0.42, a.b) * smoothstep(-0.10, 0.02, a.b - a.r);
  return snowy > 0.0 ? mix(col, dot(col, vec3(0.30, 0.59, 0.11)) * mix(vec3(0.84, 1.0, 1.25), vec3(0.86, 1.01, 1.42), sh), 0.85 * snowy) : col;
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
  ivec4 own = k;
  vec2 dotIs = vec2(length(vec2(dFdx(vP.x), dFdy(vP.x))), length(vec2(dFdx(vP.y), dFdy(vP.y)))) + 1e-6;
  // Earth lies over it: the ground goes on, as anywhere under the sky; within it is a cave's floor.
  if (WILD && k.b == 5) k = dug < 0.5 ? ivec4(0, 0, 1, 0) : ivec4(k.rg, 3, k.a);
  vec4 c = texture(uPaint, uv + off / uGrid.zw);
  vec3 a = c.rgb * c.rgb;
  // (A lake that lies against a cave has its own shore there, not the room's square.)
  if (WILD && k.b == 3 && dug < 0.5 && c.a > 0.26) k = ivec4(0, 0, 1, 0);
  float afar = 1.0 - smoothstep(4.0, 11.0, uPx);
  float water = WATER ? smoothstep(mix(0.42, 0.22, afar), mix(0.62, 0.42, afar), c.a) : 0.0;
  float far = texture(uFar, uv).r * 32.0;
  vec4 g = groundOf(vP.xy);
  a *= mix(1.0, 0.86 + 0.28 * d2.b, near) * (0.86 + 0.28 * d1.b);
  // What lies on top, near by: stones, grass or earth, each let in where the other is low.
  vec2 bump = (d2.rg - 0.5) * 0.35;
  float gloss = 0.0, pave = 0.0;
  // (How fine a texture is asked for is reckoned once: textureGrad is several times as dear.)
  vec2 gx = dFdx(vP.xy), gy = dFdy(vP.xy);
  float grain = 0.25 * log2(max(dot(gx, gx) * dot(gy, gy), 1e-20)) + 9.0;
  if (NEAR && uPx > 40.0) {
    float ratio = (a.g - a.r) / (a.g + a.r + 1e-3);
    float green = smoothstep(-0.11, -0.01, ratio + (d3.b - 0.5) * 0.05) * (1.0 - water);
    vec2 q = vP.xy + (d2.rg - 0.5) * 0.06;
    float detail = near * smoothstep(40.0, 54.0, uPx) * (1.0 - water) * step(float(k.b), 2.5);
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
      } else stone = street(m, d1, d2);
      float rim = verge(much, d3.b) * detail;
      a = mix(a, VERGE * (0.8 + 0.4 * d1.b), rim * 0.9);
      green = mix(green, 1.0, rim);
      a = mix(a, stone, pave);
      bump = mix(bump, (m.rg - 0.5) * 1.15, pave);
      gloss = pave * m.b;
    }
    if (pave < 0.98 && detail > 0.0) {
      float s1 = TILE[${STUFF.GRASS}].x, s2 = TILE[${STUFF.EARTH}].x;
      vec4 m = green > 0.5 ? textureLod(uStuff, vec3(q * s1, ${STUFF.GRASS}.0), grain + log2(s1)) : textureLod(uStuff, vec3(q * s2, ${STUFF.EARTH}.0), grain + log2(s2));
      float in_ = smoothstep(0.0, 0.25, abs(green - 0.5)) * (1.0 - pave) * detail;
      vec3 b = green > 0.5 ? a * mix(vec3(0.42, 0.48, 0.42), vec3(1.36, 1.33, 1.20), m.b) * (0.88 + 0.24 * m.a) : a * (0.62 + 0.72 * m.b) * mix(1.0, 1.10, step(0.94, m.a));
      if (green > 0.5) {
        // A gust goes over the grass, which shows its paler side.
        b *= 1.0 + 0.085 * gust(vP.xy) * (0.6 + 0.8 * m.b) * smoothstep(60.0, 100.0, uPx);
        // Tussocks, and small flowers here and there among them.
        if (uPx > 90.0) b *= mix(1.0, 0.66 + 0.72 * textureLod(uStuff, vec3(q.yx * 0.62, ${STUFF.GRASS}.0), grain - 0.69).b, smoothstep(90.0, 190.0, uPx));
        vec2 fq = vP.xy * 15.0, fi = floor(fq);
        float h = fract(sin(dot(fi, vec2(12.9898, 78.233))) * 43758.5453), h2 = fract(h * 91.7);
        float dot_ = step(1.0 - 0.10 * texelFetch(uFlow, ci, 0).a, h) * smoothstep(0.24, 0.13, length(fq - fi - 0.5 - (vec2(h2, fract(h * 37.3)) - 0.5) * 0.5));
        b = mix(b, h2 < 0.45 ? vec3(0.42, 0.42, 0.36) : h2 < 0.75 ? vec3(0.45, 0.32, 0.05) : vec3(0.26, 0.17, 0.36), dot_ * smoothstep(0.52, 0.66, d1.a) * smoothstep(80.0, 200.0, uPx) * smoothstep(0.7, 1.0, green));
      }
      a = mix(a, b, in_);
      bump = mix(bump, (m.rg - 0.5) * (green > 0.5 ? 1.5 : 1.2), in_);
    }
  }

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

  // From afar roads are drawn a little stronger than they are.
  if (k.r == 11) {
    vec2 f = abs(fract(at) - 0.5);
    a = mix(a, vec3(0.42, 0.33, 0.20), afar * 0.75 * (1.0 - smoothstep(0.3, 0.5, max(f.x, f.y))));
  }
  vec3 n = normalize(vec3(g.yz, 1.0));
  vec3 v = normalize(uEye.xyz - vP);
  vec3 col = vec3(0.0), low = vec3(0.0);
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
    low = snowLit(low, r, sunAt(vP, n));
    low = mix(uMist.rgb * 0.16 + low * 0.06, low, uOutside); // (from a house it is dim like the rest)
  }
  if (WILD && !OPEN && k.b == 3) col = low;
  else if (OPEN && k.b == 3) {
    // In the rock: no sun comes; a cold gleam from above, and the light of what burns or glows there (rock.ts, live.ts).
    vec2 f = fract(at) - 0.5;
    int look = min(k.g >> 3, ROCK.length() - 1);
    vec3 glow = vec3(0.0);
    n = normalize(n + vec3((d2.rg - 0.5) * 0.9 + (d3.rg - 0.5) * 0.7 * close, 0.0) * near);
    float rim = 1.0 - 0.5 * smoothstep(0.26, 0.5, max(abs(f.x), abs(f.y)));
    if (k.a >= 64) {
      // A hall: dressed stone, and light only under its torch.
      n = normalize(vec3(g.yz, 1.0));
      a = hewnFloor(at, fract(at), k.a, vec2(d2.b, d3.b), near, n);
      // (Its stone is of the land it lies in.)
      if ((k.a & 3) != 3) a *= mix(vec3(1.0), ROCK[look] / dot(ROCK[look], vec3(0.3, 0.59, 0.11)), 0.8);
      n = normalize(n);
      glow = hallGlow(fract(at), k.a, uNow.w);
    } else if (dug > 0.01) {
      a = caveFloor(look, at, d1, d2, d3, near, n);
      n = normalize(n);
      // What shines here, and beside where no wall is between.
      glow = caveShine(k.a, f + 0.5, d2, d3, uNow.w);
      ivec4 ways = ivec4(texelFetch(uSides, ci, 0) * 255.0 + 0.5) & 7;
      for (int i = 0; i < 2; i++) {
        ivec2 to = i == 0 ? ivec2(f.x > 0.0 ? 1 : -1, 0) : ivec2(0, f.y > 0.0 ? 1 : -1);
        if ((i == 0 ? (f.x > 0.0 ? ways.b : ways.a) : f.y > 0.0 ? ways.r : ways.g) == 0) continue;
        ivec4 by = ivec4(texelFetch(uCells, clamp(ci + to, ivec2(0), ivec2(uGrid.zw) - 1), 0) * 255.0 + 0.5);
        if ((by.b == 3 || by.b == 5) && by.a < 32) glow += caveShine(by.a, f + 0.5 - vec2(to), d2, d3, uNow.w);
      }
    }
    // A lake in the rock: black and still, with a shore of its own.
    float mere = 0.0;
    if (dug > 0.01) {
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
    float gone_ = dug > 0.01 ? gulf(at + (d2.rg - 0.5) * 0.30, 0.0, is) : 0.0;
    if (is == ${PERIL.LAVA}) l += vec3(3.6, 0.88, 0.14) * smoothstep(0.0, 0.5, gone_) * (0.9 + 0.1 * sin(uNow.w * 0.7 + vP.x * 3.0));
    if (is != 0) a *= 1.0 - 0.55 * smoothstep(0.36, 0.49, gone_ + (d3.b - 0.5) * 0.10);
    // (A torch adds little where one's own lantern shines: no floor is burnt out.)
    vec3 mine = lantern(vP, n);
    if (k.a < 64) glow /= 1.0 + 0.7 * mine.r;
    col = mix(low, a * (l + glow) + byLantern(a) * mine, dug);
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
      col = mix(col, w, smoothstep(0.47, 0.53, mere) * dug);
    }
    if (gone_ > 0.49) col = mix(col, depths(at, -v.xy / max(v.z, 0.2), d2.rg, is, l, vP), smoothstep(0.49, 0.52, gone_) * dug);
  } else {
    vec3 bare = n;
    n = normalize(n + vec3(bump, 0.0) * near * (1.0 - water));
    // (The trees are low round the character, and so are their shadows.)
    float sh = mix(1.0, sunAt(vP, bare), mix(0.45, 1.0, smoothstep(0.5, 1.5, distance(vP.xy, uLantern.xy)))) * cloudy(vP.xy);
    // (In a wood the sun comes down in flecks between the leaves.)
    if (NEAR && k.r == 4) sh = max(sh, 0.75 * smoothstep(0.56, 0.74, d3.b * 0.55 + d2.b * 0.45) * smoothstep(0.05, 0.3, t.r) * cloudy(vP.xy) * near);
    float ao = g.a * (1.0 - 0.86 * t.r);
    // (Under a roof it is dry; a road is trodden, and has the most puddles.)
    float under = k.b == 2 && uHouses > uOutside && (k.a == 0 || floor(vP.xy) == floor(uLantern.xy)) ? 0.0 : 1.0, trodden = 0.0;
    if (uWeather.x + uWeather.y > 0.0 && under > 0.0) {
      // (No squares: it goes over from room to room, and out in the land it is the road itself.)
      vec2 q = at - 0.5 + (d2.rg - 0.5) * 0.5, f = smoothstep(0.2, 0.8, fract(q));
      ivec2 i = ivec2(clamp(floor(q), vec2(0.0), uGrid.zw - 2.0));
      vec4 w = vec4(0.0);
      for (int j = 0; j < 4; j++) { int r = int(texelFetch(uCells, i + ivec2(j & 1, j >> 1), 0).r * 255.0 + 0.5); w += vec4(equal(ivec4(j), ivec4(0, 1, 2, 3))) * (r == 2 ? 1.0 : r == 11 ? 0.2 + 0.8 * smoothstep(0.02, 0.14, (c.r - c.g) / (c.r + c.g + 1e-3)) : 0.0); }
      trodden = mix(mix(w.x, w.y, f.x), mix(w.z, w.w, f.x), f.y);
    }
    a = whitened(soaked(a, (1.0 - water) * under), n, d1.b * 0.6 + d2.b * 0.4, (1.0 - smoothstep(0.45, 0.95, water)) * under * mix(0.96, mix(0.42, 0.22, afar), trodden) * (1.0 - 0.45 * lamps));
    float pool = puddle(vP.xy, d3.b, smoothstep(0.985, 0.998, normalize(vec3(g.yz, 1.0)).z) * (1.0 - water) * under * (1.0 - uWeather.y), trodden) * near;
    a *= mix(1.0, 0.6, pool);
    gloss *= 1.0 - uWeather.y;
    col = lit(a, n, vP, sh * mix(1.0, ao, 0.35), ao) + lastLight(a, n, ao) + flashed(a, n, vP);
    col = snowLit(col, a, sh);
    // Light that comes back from the sunny side over, on what is steep: a mountain's shade is no hole.
    col += a * uSunCol * vec3(0.105, 0.100, 0.095) * (smoothstep(0.35, 1.3, length(g.yz)) * (1.0 - sh) * smoothstep(0.1, 0.4, uSunDir.z) * (1.0 - uNow.x));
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
    if (OPEN && riftNear(ci) && water < 0.5) {
      float g_ = rift(at, 0.0);
      if (g_ > 0.05) g_ += broken(at) + (d3.b - 0.5) * 0.10;
      vec3 rock = mix(vec3(0.115, 0.110, 0.100), vec3(0.245, 0.230, 0.200), d3.b * 0.6 + d2.a * 0.4);
      col = mix(col, lit(whitened(soaked(rock, 1.0), n, d1.b * 0.6 + d2.b * 0.4, 0.92), n, vP, sh, ao) + lastLight(rock, n, ao), 0.9 * smoothstep(0.20, 0.42, g_ + (d3.a - 0.5) * 0.24));
      if (g_ > 0.49) col = mix(col, riftSeen(at, -v.xy / max(v.z, 0.25), vP), smoothstep(0.49, 0.53, g_));
    }
`}    // The light of the windows on the street.
    if (lamps > 0.0) col += (a + 0.015) * WARM * (lamps * 2.1 * (0.6 + 0.4 * max(0.0, n.z)));
    // Wet earth along the water.
    col *= 1.0 - 0.42 * smoothstep(0.05, 0.40, c.a) * (1.0 - water) * near;
    if (water > 0.01) {
      // It runs where the map says, in two turns that take over from each other.
      vec4 fl = texture(uFlow, uv);
      float runs = 1.0 - fl.a, mirror = smoothstep(0.84, 0.97, fl.a);
      vec2 way = fl.rg * 2.0 - 1.0;
      float pace = length(way);
      vec2 dir = way * 0.5 + vec2(0.05, 0.03) * runs;
      // (Water that is no room, waters.ts, is still and muted: it does with two looks at the ripples for ten.)
      bool scene = k.b == 0 && k.r >= 7 && k.r <= 10;
      float t = uNow.w * 0.35;
      float p1 = fract(t), p2 = fract(t + 0.5), w = abs(p1 * 2.0 - 1.0);
      vec4 big, fine;
      if (scene) big = tiled(vP.xy * 1.1 - uNow.w * 0.009), fine = tiled(vP.xy * 3.7 + uNow.w * vec2(0.017, -0.012));
      else {
        vec4 w1 = tiled((vP.xy - dir * (p1 - 0.5)) * 1.1), w2 = tiled((vP.xy - dir * (p2 - 0.5)) * 1.1 + 0.37);
        vec4 r1 = tiled((vP.xy - dir * (p1 - 0.5) * 1.4) * 3.7), r2 = tiled((vP.xy - dir * (p2 - 0.5) * 1.4) * 3.7 + 0.71);
        big = mix(w1, w2, w); fine = mix(r1, r2, w);
      }
      // A stream's ripples are drawn out along it, and white water lies in long threads.
      float thread = 0.0;
      if (NEAR && !scene && pace > 0.15) {
        vec2 l = way / pace, q = vP.xy - dir * (p1 - 0.5), q2 = vP.xy - dir * (p2 - 0.5);
        vec4 s = mix(tiled((q + l * 0.16) * 1.1) + tiled((q - l * 0.16) * 1.1), tiled((q2 + l * 0.16) * 1.1 + 0.37) + tiled((q2 - l * 0.16) * 1.1 + 0.37), w);
        big = mix(big, (big + s) / 3.0, 0.8 * smoothstep(0.15, 0.5, pace));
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
      vec4 ripple = fine, rip2 = big;
      if (!scene) ripple = tiled(mat2(4.31, 2.17, -2.17, 4.31) * vP.xy + uNow.w * vec2(0.031, -0.023)), rip2 = tiled(mat2(1.93, -3.79, 3.79, 1.93) * vP.xy - uNow.w * vec2(0.037, 0.016));
      // What glitters: the two ripples against each other; in a stream the one goes with it.
      float sparks = mix(rip2.b, fine.b * 0.6 + big.b * 0.4, 0.7 * smoothstep(0.08, 0.4, pace)) * 0.7 + rip2.a * 0.3 + ripple.b * 0.7 + ripple.a * 0.3;
      float glint = 0.0;
      if (!scene && uNow.x < 0.98 && uPx > 18.0) glint = 0.20 * glitter(sparks, 0.70 * big.b + 0.35 * low) * smoothstep(0.34, 0.70, big.b) * smoothstep(18.0, 60.0, uPx) * smoothstep(0.35, 0.9, dot(normalize(vec3((big.rg - 0.5) * 1.4 + (rip2.rg - 0.5) * 0.5, 1.0)), h)) * (1.0 - uNow.x);
      float spec = glint * (0.45 + 0.75 * low) * calm * uGlint + (1.0 - 0.9 * uNow.x) * mix(1.0, 0.7, low) * (pow(max(0.0, dot(wn, h)), 90.0) * (0.35 + 2.2 * smoothstep(0.5, 0.75, ripple.b * 0.6 + fine.b * 0.4)) * 0.6 + pow(max(0.0, dot(wn, h)), 20.0) * 0.14); // (The moon has a road of its own: nightWater.)
      // Far from its shore it is deep: greener, then dark.
      float depth = texture(uFar, uv).g * smoothstep(8.0, 30.0, uPx);
      a *= mix(vec3(1.0), vec3(0.62, 0.74, 0.86), smoothstep(0.15, 0.85, depth)) * mix(vec3(1.0), vec3(1.06, 1.14, 0.94), fl.a * (1.0 - depth));
      vec3 deep = a * (uSkyCol * 1.15 + uSunCol * (0.22 + 0.3 * sh) + lantern(vP, wn));
      vec3 wat = mix(deep, skyIn(reflect(-v, wn)), fres) + uSunCol * spec * sh;
      float edge = 0.55 * smoothstep(0.96, 0.66, c.a) * smoothstep(0.5, 0.66, c.a);
      // (Along a shore it goes to and fro less far and slower than the water does, and is a little fainter; not where the water is white.)
      float lace = fine.b * 0.6 + big.b * 0.4, quiet = 1.0 - smoothstep(0.0, 0.2, fl.b);
      if (!scene && edge * near * quiet > 0.0) {
        float t = uNow.w * 0.30, p1 = fract(t), p2 = fract(t + 0.5);
        vec2 q = vP.xy - dir * 0.75 * (p1 - 0.5), q2 = vP.xy - dir * 0.75 * (p2 - 0.5), r = vP.xy - dir * 1.05 * (p1 - 0.5), r2 = vP.xy - dir * 1.05 * (p2 - 0.5);
        lace = mix(lace, mix(tiled(r * 3.7).b * 0.6 + tiled(q * 1.1).b * 0.4, tiled(r2 * 3.7 + 0.71).b * 0.6 + tiled(q2 * 1.1 + 0.37).b * 0.4, abs(p1 * 2.0 - 1.0)), quiet);
      }
      float foam = smoothstep(0.6, 0.78, lace + edge * 0.22) * edge * 0.8 * near * mix(1.0, 0.35, fl.a) * (1.0 - 0.13 * quiet);
      float swift = fl.b * mix(smoothstep(0.62, 0.86, fine.b * 0.5 + big.b * 0.3 + fl.b * 0.2), thread * (0.45 + 0.75 * fine.b), step(0.15, pace)) * near;
      // The bottom shows through where it is shallow, and the foam lies thin at the very edge.
      wat = mix(wat, col * vec3(0.42, 0.55, 0.52), 0.65 * smoothstep(0.92, 0.55, c.a));
      wat = mix(wat, (uSkyCol + uSunCol * 0.4 * sh) * 0.55, clamp(foam * 0.42 + swift * 0.8, 0.0, 0.7));
      if (k.b < 2 && k.a >= 64 && k.r >= 7 && k.r <= 10) {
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
        float left = 1.0 - smoothstep(0.0, 0.66, from + (tiled(vec2(along * 0.9, t * 0.013)).b - 0.5) * 0.8);
        left *= smoothstep(1.0, 0.75, down);
        if (high > 0.5) left *= smoothstep(0.5, 0.3, abs(x) + ragged * 0.2);
        else if (by.b > 1 || by.a >> 4 != k.a >> 4 || by.r < 7 || by.r > 10) left *= smoothstep(0.5, 0.36, abs(x) + ragged * 0.25);
        // (Thick where it boils, a thin lace farther down.)
        float churn = smoothstep(0.0, 0.30, mix(boil, drawn, smoothstep(0.08, 0.40, from)) - 0.66 + 0.42 * left) * smoothstep(0.0, 0.3, left);
        wat = mix(wat, (uSkyCol * 1.15 + uSunCol * 0.32 * sh) * 0.56 * (0.45 + 0.95 * boil) + lantern(vP, wn) * 0.2, churn * mix(0.55, 0.85, left));
      }
      if (mirror > 0.0 && uPx > 26.0) wat += starsIn(vP, wn, v) * mirror * 0.55 * (1.0 - uWeather.z);
      col = mix(col, wat + nightWater(vP, wn, v, 1.0 - fl.b, fl.a, sparks) * sh + flashed(vec3(0.16, 0.19, 0.24), wn, vP), water);
    }
    // A cave's own land lies in its shade.
    col = mix(uMist.rgb * 0.16 + col * 0.06, col, k.b == 2 && (k.a == 0 || floor(vP.xy) == floor(uLantern.xy)) ? uHouses : uOutside);
  }

  // What is no room is a little dimmer.
  col *= mix(1.0, 0.78, smoothstep(0.0, 1.4, far));
  // (The sea of mist and its drift are five looks at a texture: only where there is some of it.)
  float gone = unseen(vP.xy);
  if (far > 5.0) {
    float drift = tiled(vP.xy * 0.021 + uNow.w * 0.0011).b * 0.65 + tiled(vP.xy * 0.063 - uNow.w * 0.0017).b * 0.35;
    gone = max(gone, smoothstep(8.0, 17.0, far + (drift - 0.5) * 6.0) * (1.0 - smoothstep(1.1, 2.8, vP.z / uLift + (drift - 0.5) * 1.2)));
  }
  vec4 grey = greyOf(vP.xy, dotIs, own, ci, far, seenGrey(gone) * (1.0 - 0.85 * min(1.0, lamps * 1.6)), vec2(d2.b * 0.6 + d3.b * 0.4, d3.a), water);
  col = misty(aired(inValley(col, vP), vP), vP, 0.0);
  if (gone > 0.0) col = mix(col, behind(vP, 0.95 * uLift), gone);
  // (The light of a lamp keeps its colour: it falls out over the edge.)
  col = greyLand(veiled(film(col)), grey);
  o = vec4(gridded(col, vP.xy, d2.rg, gone), 1.0);
}`;

