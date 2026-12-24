// What the weather makes of the land's own surfaces, for the shaders in
// ../index.ts: wet ground that darkens and shines, puddles, snow that lies,
// the light of a flash, mist in the valleys, the moon and stars in water. Each
// costs nothing while there is none of it. Wants `tiled`, LIGHT_GLSL and uGrid,
// uLift, uPx.

import { VEIL_GLSL } from './veil';

export const WEATHER_GLSL = /* glsl */ `
uniform vec4 uWeather; // wet, white (0..1), moon- and starlight on water, seconds
uniform vec4 uFlash;   // where, how bright
uniform vec4 uValley;  // how thick, how high over the hollows' own height, its drift (xy)
uniform highp sampler2D uHollow;

${VEIL_GLSL}
vec3 openSky(vec3 r) { return mix(uMist.rgb * 1.3, uSkyCol * 0.8, clamp(r.z * 1.3, 0.0, 1.0)); }

// Rain on it: darker, the more it drinks. drinks: 1 earth, 0 water.
vec3 soaked(vec3 a, float drinks) { return a * mix(1.0, 0.66, uWeather.x * drinks); }

// How much of a place is under a puddle. flat_: level ground; much: how readily (a road, a yard).
float puddle(vec2 p, float grain, float flat_, float much) {
  if (uWeather.x <= 0.05 || uPx < 16.0 || flat_ <= 0.0) return 0.0;
  // (Without the noise's finest: water has a smooth edge.)
  float n = textureLod(uNoise, p * 0.31 + 0.13, 3.2).a * 0.52 + textureLod(uNoise, p * 0.67, 3.0).b * 0.44 + grain * 0.04;
  float t = 0.83 - 0.10 * uWeather.x - 0.09 * much;
  return smoothstep(t, t + 0.06, n) * flat_ * smoothstep(0.05, 0.4, uWeather.x);
}
// (uNoise itself: a chosen level of it.)
// The sky in what is wet. pool: 0 damp .. 1 a puddle. rough: how the ground is under it.
vec3 shining(vec3 c, vec3 n, vec3 p, float pool, float shade) {
  // (From high up only the darkness of what is wet is seen.)
  float seen = smoothstep(16.0, 34.0, uPx);
  if (uWeather.x * seen <= 0.01) return c;
  vec3 v = normalize(uEye.xyz - p);
  vec3 m = normalize(mix(n, vec3(0.0, 0.0, 1.0), pool * 0.94));
  float f = pow(1.0 - max(0.0, dot(m, v)), 4.0);
  float much = mix(uWeather.x * (0.05 + 0.4 * f), 0.30 + 0.62 * f, pool);
  vec3 h = normalize(uSunDir + v);
  vec3 back = reflect(-v, m);
  // (Clouds in it, that go as the eye goes.)
  vec3 r = openSky(back) * mix(1.0, 0.35 + 1.1 * textureLod(uNoise, (p.xy + back.xy / max(0.3, back.z) * 3.0) * 0.21 + uWeather.w * 0.004, 2.0).b, pool) + uSunCol * shade * (pow(max(0.0, dot(m, h)), mix(18.0, 160.0, pool)) * mix(0.25, 2.5, pool));
  // The lantern in it.
  vec3 d = uLantern.xyz + vec3(0.0, 0.0, 0.6) - p;
  float l = length(d);
  r += vec3(2.6, 1.3, 0.5) * uLantern.w * pow(max(0.0, dot(m, normalize(d / max(l, 1e-3) + v))), 40.0) * smoothstep(5.0, 0.5, l);
  return mix(c, r, clamp(much, 0.0, 1.0) * seen);
}

// Snow that lies: thin at first and in patches, then all but what is steep. most: what can lie there.
vec3 whitened(vec3 a, vec3 n, float grain, float most) {
  if (uWeather.y <= 0.005) return a;
  float at = 1.02 - 1.12 * uWeather.y;
  float k = smoothstep(at, at + 0.22, grain * 0.7 + 0.3 * n.z) * smoothstep(0.42, 0.78, n.z) * most;
  return mix(a, vec3(0.47, 0.51, 0.59) * (0.72 + 0.56 * grain), k);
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
  float top = texture(uHollow, (p.xy - uGrid.xy) / uGrid.zw).r * uLift + uValley.y + (a - 0.5) * 1.5 + (b - 0.5) * 0.7;
  float deep = top - p.z;
  if (deep <= 0.0) return c;
  vec3 v = normalize(uEye.xyz - p);
  float k = 1.0 - exp(-deep / max(0.4, v.z) * uValley.x);
  // Thin round the character and where one looks: the rooms are always to be seen.
  k *= mix(0.30, 0.74, smoothstep(1.5, 7.0, distance(p.xy, uLantern.xy)));
  float lit_ = 0.55 + 0.75 * smoothstep(0.25, 0.8, a * 0.6 + b * 0.4);
  vec3 m = (uSkyCol * 0.85 + uGroundCol * 0.4 + uSunCol * (0.10 + 0.16 * pow(max(0.0, dot(-v, uSunDir) * 0.5 + 0.5), 3.0))) * lit_ * 0.8 + vec3(1.4, 1.6, 2.1) * uFlash.w * 0.12;
  return mix(c, m, k);
}
`;

/** For the water: the moon's road, and stars where it is still. Wants WEATHER_GLSL; n: the water's slope, still: 0..1. */
export const NIGHT_WATER_GLSL = /* glsl */ `
uniform vec3 uMoon;
vec3 nightWater(vec3 p, vec3 n, vec3 v, float still) {
  if (uWeather.z <= 0.01) return vec3(0.0);
  // The moon hangs before the eye (it stands behind it, by the shadows): a road in the water towards it, long and
  // narrow, that breaks up in the waves.
  vec3 h = normalize(uMoon + v);
  vec2 off = vec2(dot(h.xy, vec2(uMoon.y, -uMoon.x)), dot(h.xy, uMoon.xy)) / max(0.1, length(uMoon.xy)) + n.xy * vec2(0.26, 0.8);
  float road = exp(-off.x * off.x * 11000.0 - off.y * off.y * 60.0) * 1.25 + exp(-off.x * off.x * 700.0 - off.y * off.y * 30.0) * 0.09;
  vec3 c = uSunCol * road;
  if (uPx > 26.0) {
    // The stars hang far under the water: they keep their places as the eye moves, and tremble.
    vec3 r = reflect(-v, vec3(n.xy * 0.006, 1.0));
    vec2 q = (r.xy / max(0.2, r.z) * uEye.w + p.xy * 0.9) * 2.6;
    vec2 i = floor(q), f = fract(q) - 0.5;
    vec2 o = fract(sin(vec2(dot(i, vec2(127.1, 311.7)), dot(i, vec2(269.5, 183.3)))) * 43758.5);
    float d = length(f - (o - 0.5) * 0.7);
    float star = step(0.82, o.x) * smoothstep(max(0.11, 3.0 * 2.6 / uPx), 0.0, d) * (0.6 + 0.4 * sin(uWeather.w * (1.0 + 2.0 * o.y) + o.x * 40.0));
    c += vec3(0.55, 0.62, 0.75) * star * still * smoothstep(26.0, 44.0, uPx);
  }
  return c * uWeather.z;
}
`;
