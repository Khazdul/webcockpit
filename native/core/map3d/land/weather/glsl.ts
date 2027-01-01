// What the weather makes of the land's own surfaces, for the shaders in
// ../index.ts: wet ground that darkens and shines, puddles, snow that lies,
// the light of a flash, mist in the valleys, the moon and stars in water. Each
// costs nothing while there is none of it. Wants `tiled`, LIGHT_GLSL and uGrid,
// uLift, uPx.

import { VEIL_GLSL } from './veil';

/** A shader with none of it falling, lying, flashing or drifting (`LandWeather.none`): the compiler leaves out all that asks. */
export const fair = (glsl: string): string => glsl.replace(/^uniform (vec4 (?:uWeather|uFlash|uValley|uIce));/gm, 'const $1 = vec4(0.0);');

/** What of the weather there is, bit by bit: it is wet, snow lies, a flash or mist in the valleys, ice. */
export const enum Damp { NONE = 0, WET = 1, SNOW = 2, STIRS = 4, ICY = 8, /** (All but ice, which is much code on the water, also where there is none.) */ ANY = 7, ALL = 15 }
/** Some of it goes together, so that there are few programs: in frost and snow, when nothing thaws, it is dry. */
export const dampOf = (wet: boolean, snow: boolean, stirs: boolean, ice: boolean): Damp =>
  stirs ? (ice ? Damp.ALL : Damp.ANY) : ice ? (wet ? Damp.WET | Damp.SNOW | Damp.ICY : Damp.SNOW | Damp.ICY) : snow ? (wet ? Damp.ANY : Damp.SNOW) : wet ? Damp.WET : Damp.NONE;
/** The same with that and no more: what there is none of is a number (0.7 ms of a picture of Bree in rain, twice that in the snow). */
export function only(damp: Damp, glsl: string): string {
  if (damp === Damp.NONE) return fair(glsl);
  let s = glsl;
  if (!(damp & Damp.STIRS)) s = s.replace(/^uniform (vec4 (?:uFlash|uValley));/gm, 'const $1 = vec4(0.0);');
  if (!(damp & Damp.ICY)) s = s.replace(/^uniform (vec4 uIce);/m, 'const $1 = vec4(0.0);');
  if (!(damp & Damp.SNOW)) s = s.replace(/\buWeather\.y\b/g, '0.0');
  if (!(damp & Damp.WET)) s = s.replace(/\buWeather\.x\b/g, '0.0');
  return s;
}

export const WEATHER_GLSL = /* glsl */ `
uniform vec4 uWeather; // wet, white (0..1), moon- and starlight on water, seconds
uniform vec4 uFlash;   // where, how bright
uniform vec4 uValley;  // how thick, how high over the hollows' own height, its drift (xy)
uniform vec4 uIce;     // how much of the water is ice (0..1)
uniform highp sampler2D uHollow;

${VEIL_GLSL}
vec3 openSky(vec3 r) { return mix(uMist.rgb * 1.3, uSkyCol * 0.8, clamp(r.z * 1.3, 0.0, 1.0)); }

// Rain on it: darker, the more it drinks. drinks: 1 earth, 0 water.
// (Less from far up: the lands keep their colours there.)
vec3 soaked(vec3 a, float drinks) { return a * mix(1.0, mix(0.84, 0.66, smoothstep(30.0, 80.0, uPx)), uWeather.x * drinks); }

// How much of a place is under a puddle. flat_: level ground; much: how readily (a road, a yard).
float puddle(vec2 p, float grain, float flat_, float much) {
  if (uWeather.x <= 0.05 || uPx < 16.0 || flat_ <= 0.0) return 0.0;
  // (Without the noise's finest: water has a smooth edge.)
  float n = textureLod(uNoise, p * 0.31 + 0.13, 3.2).a * 0.52 + textureLod(uNoise, p * 0.67, 3.0).b * 0.44 + grain * 0.04;
  // (From some way off it has no edge to speak of: a place that is wetter.)
  float t = 0.83 - 0.10 * uWeather.x - 0.09 * much, soft = mix(0.17, 0.06, smoothstep(50.0, 130.0, uPx));
  return smoothstep(t, t + soft, n) * mix(0.45, 1.0, smoothstep(40.0, 130.0, uPx)) * flat_ * smoothstep(0.05, 0.4, uWeather.x);
}
// (uNoise itself: a chosen level of it.)
// The sky in what is wet. pool: 0 damp .. 1 a puddle. rough: how the ground is under it.
vec3 shining(vec3 c, vec3 n, vec3 p, float pool, float shade) {
  // (From high up only the darkness of what is wet is seen.)
  float seen = smoothstep(16.0, 34.0, uPx);
  if (uWeather.x * seen <= 0.01) return c;
  vec3 v = normalize(uEye.xyz - p);
  vec3 m = pool > 0.01 ? normalize(mix(n, vec3(0.0, 0.0, 1.0), pool * 0.94)) : n;
  float f = 1.0 - max(0.0, dot(m, v));
  f *= f, f *= f;
  float much = mix(uWeather.x * (0.05 + 0.4 * f), 0.30 + 0.62 * f, pool);
  vec3 back = reflect(-v, m), r = openSky(back);
  float s = max(0.0, dot(m, normalize(uSunDir + v)));
  if (pool > 0.01) {
    // (Clouds in it, that go as the eye goes.)
    r *= mix(1.0, 0.35 + 1.1 * textureLod(uNoise, (p.xy + back.xy / max(0.3, back.z) * 3.0) * 0.21 + uWeather.w * 0.004, 2.0).b, pool);
    r += uSunCol * (shade * pow(s, mix(18.0, 160.0, pool)) * mix(0.25, 2.5, pool));
  } else r += uSunCol * (shade * pow(s, 18.0) * 0.25);
  // The lantern in it.
  vec3 d = uLantern.xyz + vec3(0.0, 0.0, 0.6) - p;
  float l = dot(d, d);
  if (l < 25.0) l = sqrt(l), r += vec3(2.6, 1.3, 0.5) * (uLantern.w * pow(max(0.0, dot(m, normalize(d / max(l, 1e-3) + v))), 40.0) * smoothstep(5.0, 0.5, l));
  return mix(c, r, clamp(much, 0.0, 1.0) * seen);
}

// (By night the light itself is blue.)
vec3 snowed(vec3 a, float grain, float k) { return mix(a, mix(vec3(0.340, 0.385, 0.465), vec3(0.325, 0.36, 0.405), uNow.x) * (0.86 + 0.28 * grain), k); }
// Snow that lies: thin at first and in patches, then all but what is steep. most: what can lie there.
vec3 whitened(vec3 a, vec3 n, float grain, float most) {
  if (uWeather.y <= 0.005) return a;
  float at = 1.02 - 1.12 * uWeather.y;
  return snowed(a, grain, smoothstep(at, at + 0.22, grain * 0.7 + 0.3 * n.z) * smoothstep(0.42, 0.78, n.z) * most);
}
// How much of a place is ice (0..1). wade, still: how far one can wade there, and whether the water stands; edge: 1 at the shore .. 0 a
// little way out. Water that must be swum has never more than a rim along its shore: it shall not look safe to walk on.
float iced(float wade, float still, float edge, float grain) {
  if (uIce.x <= 0.004) return 0.0;
  // (Shallow water that stands freezes first and wholly; where it runs a few dark places are left open.)
  float reach = max(wade * mix(0.80, 1.12, still), mix(0.42, 0.66, still) * edge) * smoothstep(0.0, 0.60, uIce.x) * mix(0.90, 1.0, uIce.x);
  return smoothstep(0.0, 0.24, reach - 0.06 - 0.60 * grain);
}
// On a roof it holds at any slope a roof has, in patches where that is steep. warm, 0..1: by the chimney it has thawed.
vec3 whiteRoof(vec3 a, vec3 n, float grain, float warm, float most) {
  if (uWeather.y <= 0.005) return a;
  float at = 1.02 - 1.12 * uWeather.y;
  float holds = smoothstep(0.0, 0.30, n.z - 0.28 + (grain - 0.5) * 0.9 - 0.9 * warm);
  return snowed(a, grain, smoothstep(at, at + 0.22, grain * 0.7 + 0.3 * n.z) * holds * most);
}

// How much of what is seen there is snow, by the colour it was lit from.
float snowOf(vec3 a) { return uWeather.y <= 0.005 ? 0.0 : smoothstep(0.20, 0.34, a.b) * smoothstep(-0.10, 0.02, a.b - a.r); }
// Snow has a scale of its own on the screen, by how much light falls on it: blue in the shade and in the hollows, white where the sun lies on it, a little of the
// low sun's own colour in that; under the moon from deep blue to silver. c: after "film"; where a lamp or the lantern shines it keeps their warmth.
vec3 snowTone(vec3 c, float k) {
  if (k <= 0.0) return c;
  float l = dot(c, vec3(0.30, 0.59, 0.11)), low = (1.0 - smoothstep(0.20, 0.50, uSunDir.z)) * (1.0 - uNow.x);
  vec3 day = mix(mix(vec3(0.26, 0.36, 0.55), vec3(0.66, 0.77, 0.92), smoothstep(0.25, 0.72, l)), mix(vec3(0.965, 0.975, 0.985), vec3(1.0, 0.93, 0.82), 0.65 * low), smoothstep(0.66, 0.92, l));
  // (No whiter than there is light: under clouds, in the evening and in the dusk it is grey.)
  day *= mix(1.0, clamp(l / 0.80, 0.0, 1.0), 0.45);
  // Under a grey sky there is no sun for it to be blue against: pale and quiet, dark enough for the flakes to be seen before it.
  float cast_ = smoothstep(0.75, 0.25, dot(uSunCol, vec3(0.30, 0.59, 0.11))) * (1.0 - low);
  day = mix(day, vec3(0.955, 0.985, 1.045) * mix(0.42, 0.84, smoothstep(0.20, 0.72, l)), 0.85 * cast_);
  vec3 night = mix(vec3(0.045, 0.075, 0.150), vec3(0.41, 0.52, 0.73), smoothstep(0.03, 0.62, l));
  float warm = smoothstep(0.02, 0.22, c.r - c.b) * uNow.x;
  return mix(c, mix(day, night, uNow.x), k * (1.0 - warm));
}

// A flash stands over a place: hills and roofs are lit from there.
vec3 flashed(vec3 a, vec3 n, vec3 p) {
  if (uFlash.w <= 0.003) return vec3(0.0);
  vec3 d = uFlash.xyz - p;
  float far = length(d) / uEye.w;
  return a * vec3(1.55, 1.75, 2.25) * (uFlash.w * (0.22 + 1.5 * max(0.0, dot(n, normalize(d)))) / (0.55 + 2.2 * far * far));
}

// Mist that lies in the hollows, with an uneven top that drifts; what stands high enough stands up out of it.
vec3 inValley(vec3 c, vec3 p) {
  if (uValley.x <= 0.005) return c;
  float a = tiled(p.xy * 0.034 + uValley.zw).b, b = uPx > 14.0 ? tiled(p.xy * 0.107 - uValley.zw * 1.7 + 0.37).a : 0.5;
  float top = texture(uHollow, (p.xy - uGrid.xy) / uGrid.zw).r * uLift + uValley.y + (a - 0.5) * 3.0 + (b - 0.5) * 1.0;
  float deep = top - p.z;
  if (deep <= 0.0) return c;
  vec3 v = normalize(uEye.xyz - p);
  float k = 1.0 - exp(-deep / max(0.4, v.z) * uValley.x);
  // Thin about the character, dense farther away (the owner's word).
  k *= mix(0.07, 0.86, smoothstep(2.5, 14.0, distance(p.xy, uLantern.xy)));
  float lit_ = 0.55 + 0.75 * smoothstep(0.25, 0.8, a * 0.6 + b * 0.4);
  vec3 m = (uSkyCol * 0.85 + uGroundCol * 0.4 + uSunCol * (0.10 + 0.16 * pow(max(0.0, dot(-v, uSunDir) * 0.5 + 0.5), 3.0))) * lit_ * 0.8 + vec3(1.4, 1.6, 2.1) * uFlash.w * 0.12;
  return mix(c, m, k);
}
`;

/**
 * The glitter of a low light on water: small broken sparks that come and go. `s`: two ripples that go against each other, added
 * (each .b * 0.7 + .a * 0.3, so 0..2); the ground has looked them up already. Nothing in it has a way it lies: lines that all lie one way are a
 * comb, not water. much: how many of them shine (0..1).
 */
export const GLITTER_GLSL = /* glsl */ `
float glitter(float s, float much) {
  float k = clamp((s - 1.485 + 0.32 * much) / 0.28, 0.0, 1.0);
  return k * k; // (Few are bright, most only show.)
}
`;

/** Glints that lie along the water's ripples: thin, soft, still where the water is. Wants TILED. */
export const GLINT_GLSL = /* glsl */ `
// to: where the light is (flat, unit): the crests that face it shine, so the lines lie across the way to it. much: how many of them shine (0..1).
float glints(vec2 p, vec2 to, float t, float much) {
  float s = 0.0, all = 0.0;
  // (Six ways a ripple can lie, still in the land: nothing turns when the view does. The one or two that face the light are looked at.)
  float k = atan(to.y, to.x) / 0.5236, k0 = floor(k);
  for (float i = 0.0; i < 2.0; i++) {
    float w = i < 0.5 ? 1.0 - (k - k0) : k - k0;
    w = smoothstep(0.15, 0.85, w);
    if (w <= 0.0) continue;
    float turn = mod(k0 + i, 6.0) * 0.5236;
    vec2 a = vec2(cos(turn), sin(turn));
    vec2 q = vec2(dot(p, vec2(-a.y, a.x)) * 0.17, dot(p, a) * 2.1) + turn;
    s += w * (tiled(q + vec2(0.0, t * 0.011)).b * 0.6 + tiled(q * vec2(1.7, 1.45) + vec2(0.37, -t * 0.014)).a * 0.4);
    all += w;
  }
  s += (tiled(p * 0.19).a - 0.5) * 0.22 * all; // (more of them here, fewer there)
  float at = 0.76 - 0.24 * much;
  return smoothstep(at, at + 0.26, s / all);
}
`;

/** For the water: the moon's road, and stars where it is still. Wants WEATHER_GLSL and GLITTER_GLSL; n: the water's slope, still: 0..1 (without white water), calm: 0 a river .. 1 a lake, s: `glitter`'s. */
export const NIGHT_WATER_GLSL = /* glsl */ `
uniform vec3 uMoon;
uniform float uRoad; // the moon's light: 0 when it is down or new
// The stars hang far under still water: they keep their places as the eye moves, and tremble.
vec3 starsIn(vec3 p, vec3 n, vec3 v) {
  vec3 r = reflect(-v, vec3(n.xy * 0.006, 1.0));
  vec2 q = (r.xy / max(0.2, r.z) * uEye.w + p.xy * 0.9) * 2.6;
  vec2 i = floor(q), f = fract(q) - 0.5;
  vec2 o = fract(sin(vec2(dot(i, vec2(127.1, 311.7)), dot(i, vec2(269.5, 183.3)))) * 43758.5);
  float d = length(f - (o - 0.5) * 0.7);
  float star = step(0.82, o.x) * smoothstep(max(0.11, 3.0 * 2.6 / uPx), 0.0, d) * (0.6 + 0.4 * sin(uWeather.w * (1.0 + 2.0 * o.y) + o.x * 40.0));
  return vec3(0.55, 0.62, 0.75) * star * smoothstep(26.0, 44.0, uPx);
}
vec3 nightWater(vec3 p, vec3 n, vec3 v, float still, float calm, float s) {
  if (uWeather.z <= 0.01) return vec3(0.0);
  vec3 c = vec3(0.0);
  if (uRoad > 0.01) {
    // The moon hangs before the eye (it stands behind it, by the shadows): a road in the water towards it, of
    // sparks that thin out to the sides, narrower the nearer the moon and from high up. A lake has it narrow, with a gleam in
    // it; a river breaks it up and strews it wider. Never a surface of its own.
    vec3 h = normalize(uMoon + v);
    vec2 to = normalize(uMoon.xy);
    vec2 off = vec2(dot(h.xy, vec2(to.y, -to.x)), dot(h.xy, to));
    float wide = mix(0.030, 0.052, smoothstep(10.0, 90.0, uPx)) * mix(0.62, 1.25, smoothstep(-0.30, 0.25, off.y)) * mix(1.25, 0.85, calm);
    float in_ = exp(-off.x * off.x / (wide * wide) - off.y * off.y * 9.0);
    if (in_ > 0.01) {
      float near = smoothstep(16.0, 48.0, uPx);
      c += vec3(0.42, 0.55, 0.80) * uRoad * in_ * mix(0.07, 1.05 * glitter(s, in_ * mix(1.0, 0.75, calm)) + mix(0.02, 0.07, calm), near);
    }
  }
  if (uPx > 26.0) c += starsIn(p, n, v) * still;
  return c * uWeather.z;
}
`;
