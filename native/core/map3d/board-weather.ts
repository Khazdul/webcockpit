// The board's weather, as things on a table have it: rain makes the slate dark
// and stands on it in pools that shine, with rings where drops fall; snow
// gathers in the joints, along the edges of the tiles and on top of the walls;
// mist lies on the table and between the walls, thinner about the player. The
// signs and the middle of a tile stay as they are: they are read.
// What has come of the weather is the land's own (land/weather/state.ts).

import type { Program } from './gl';
import type { Light } from './light';
import { Weather } from './land/weather/state';

/** Rings in the pools are drawn so often, ms, and only from near by (CSS px a room): further out they are not seen. */
const RINGS = 66;
const NEAR = 32;

export class BoardWeather {
  constructor(private readonly now: Weather = new Weather()) {}
  private falls = 0;
  private much = 1;
  private live = 1;
  private at: [number, number, number, number] = [0, 0, 0, 0];
  private time = 0;

  step(l: Readonly<Light>, dt: number, still: boolean): void {
    this.now.step(l, dt, still);
    this.falls = this.now.rain.now;
    this.much = l.outside;
    this.live = l.live;
    this.time = l.time % 4096;
    this.at = [this.now.wet * l.outside, this.now.lying * l.outside, l.foggy * l.outside, this.now.flash * l.outside];
  }
  /** `px`: CSS px a room. */
  set(p: Program, px: number): void {
    const near = Math.min(1, Math.max(0, (px - NEAR) / NEAR));
    p.set('uSky', ...this.at).set('uFalls', this.falls * this.much, this.time, near * this.falls * this.much);
  }
  /** Ms until it wants to be drawn again. */
  wait(px: number): number {
    const own = this.now.wait;
    return px > NEAR && this.falls > 0.05 && this.much > 0.5 && this.live > 0.9 ? Math.min(own, RINGS) : own;
  }
}

/** After `noise`, `gloss` and light.ts'. */
export const BOARD_WEATHER_GLSL = /* glsl */ `
uniform vec4 uSky;   // wet, snow that lies, mist, lightning
uniform vec3 uFalls; // how much falls, seconds, how plain its rings are
// From afar the empty table is one quiet colour: blotches would be as loud as the land.
float plain() { return smoothstep(26.0, 66.0, uHere.z); }
// Soft clouds without the grid showing: each finer one is turned.
float drift(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * noise(p); p = mat2(0.80, 0.60, -0.60, 0.80) * p * 2.07 + 13.1; a *= 0.5; }
  return s / 0.9375;
}
// How the water stands about p: how much of a pool it is.
float pool(vec2 p) {
  if (plain() < 0.08) return 0.0; // (Nothing would be seen of it from there.)
  // (Its two coarsest noises say already where there can be none.)
  p = p * 0.7 + 3.7;
  const mat2 T = mat2(0.80, 0.60, -0.60, 0.80);
  vec2 q = T * p * 2.07 + 13.1;
  float s = 0.5 * noise(p) + 0.25 * noise(q), low = 0.54 - 0.10 * uSky.x;
  if (s + 0.1875 <= low * 0.9375) return 0.0;
  q = T * q * 2.07 + 13.1;
  s += 0.125 * noise(q) + 0.0625 * noise(T * q * 2.07 + 13.1);
  return 0.8 * smoothstep(low, low + 0.26, s / 0.9375);
}
// Rings where drops fall: how they lean the water.
vec2 rings(vec2 p) {
  vec2 lean = vec2(0.0);
  if (uFalls.z <= 0.0) return lean;
  for (int i = 0; i < 2; i++) {
    vec2 g = p * (i == 0 ? 3.1 : 4.3) + float(i) * 17.3, c = floor(g);
    float t = uFalls.y * 0.75 + hash(c + 0.5) * 9.0, n = mod(floor(t), 97.0);
    if (hash(c + n * 3.1 + 9.0) > uFalls.x) continue;
    t = fract(t);
    vec2 at = vec2(hash(c + n * 1.7), hash(c + n * 2.3 + 40.0)) * 0.4 + 0.3, d = g - c - at;
    float r = length(d), w = r - t * 0.34;
    if (abs(w) > 0.17) continue; // (nothing of it is seen there)
    lean += d / max(r, 1e-3) * sin(w * 30.0) * exp(-w * w * 190.0) * (1.0 - t);
  }
  return lean * uFalls.z;
}
// The film of water on what lies flat: it shows the sky, and a low light in it.
vec3 wetted(vec3 c, vec3 p, float much, float shade) {
  if (uSky.x * much < 0.01) return c;
  vec2 l = rings(p.xy) * 0.20;
  if (uHere.z > 26.0) l += (vec2(noise(p.xy * 3.0), noise(p.xy * 3.0 + 9.0)) - 0.5) * 0.05 * smoothstep(26.0, 40.0, uHere.z);
  vec3 m = normalize(vec3(l, 1.0)), v = normalize(uEye.xyz - p);
  float f = 0.24 + 0.76 * pow(1.0 - max(0.0, dot(m, v)), 3.0);
  vec3 r = reflect(-v, m);
  float at = max(0.0, dot(r, uSunDir));
  vec3 sky = uSkyCol * (1.1 + 0.9 * (plain() < 0.08 ? 0.5 : mix(0.5, noise(p.xy * 0.35 + r.xy * 2.2), plain()))) + uSunCol * shade * (1.6 * pow(at, 60.0) + 0.10 * pow(at, 5.0));
  vec3 q = uLantern.xyz + vec3(0.0, 0.0, 0.7) - p;
  sky += vec3(2.4, 1.3, 0.55) * uLantern.w * pow(max(0.0, dot(r, normalize(q))), 24.0) * smoothstep(5.0, 0.5, length(q));
  // (A ring has a light side and a dark one.)
  sky *= 1.0 + 6.0 * dot(l, vec2(-0.6, 0.8));
  return mix(c, c * 0.74 + max(sky, 0.0) * f, uSky.x * much);
}
const vec3 SNOW = vec3(0.72, 0.76, 0.82);
// Mist that lies low on the table, thinner about the player.
vec3 misted(vec3 c, vec3 p, float much) {
  if (uSky.z * much < 0.01) return c;
  float n = plain() < 0.08 ? 0.5 : mix(0.5, smoothstep(0.25, 0.75, drift(p.xy * 0.33 + 5.0)), plain());
  float about = uLantern.z < -9.0 ? 1.0 : smoothstep(1.0, 9.0, length(p.xy - uLantern.xy) + 2.5 * (n - 0.5));
  float k = uSky.z * much * (0.3 + 0.7 * about) * exp(-max(0.0, p.z) * 3.2) * (0.38 + 0.42 * n);
  return mix(c, shown(uSkyCol * 0.42 + uGroundCol * 0.2 + uSunCol * 0.06), clamp(k, 0.0, 0.8));
}
vec3 struck(vec3 c) { return c * (1.0 + uSky.w * vec3(0.40, 0.48, 0.62)); }
`;
