// The weather in the pen's own way: nothing falls through the air, the sheet
// itself takes it. Rain lands as drops that dry with a rim and makes the washes
// run; snow is white body colour laid on roofs, ridges and open land; fog is
// thin paper over what is far from the character; in a storm the light bows,
// and lightning whitens the sheet. Ink and signs keep their strength.
// What has come of the weather is the land's own (../land/weather/state.ts).

import type { Program } from '../gl';
import type { Light } from '../light';
import { Weather } from '../land/weather/state';

/** Drops spread slowly: so often they are drawn, ms (the storm's bowing light too). On the battery nothing moves. */
const DROPS = 125;

export class SheetWeather {
  private readonly now = new Weather();
  private readonly at = { fog: 0, falls: 0, time: 0, storm: 0, much: 1 };
  /** How the light bows, parts of its reach: to the side, and how much of it is left. */
  bow = { x: 0, left: 1 };

  step(l: Readonly<Light>, dt: number, still: boolean): void {
    this.now.step(l, dt, still);
    const falls = this.now.rain.now;
    const storm = Math.max(0, (falls - 0.75) / 0.25) * l.live * l.outside;
    this.at.fog = l.foggy;
    this.at.falls = falls;
    this.at.time = l.time;
    this.at.much = l.outside;
    this.at.storm = storm;
    // Gusts: long still, then a slow bow and back.
    const g = Math.max(0, Math.sin(l.time * 0.83) * 0.6 + Math.sin(l.time * 0.31 + 2) * 0.6 - 0.25);
    this.bow = { x: -0.2 * g * storm, left: 1 - 0.1 * g * storm };
  }
  set(p: Program): Program {
    const { now, at } = this;
    return p.set('uSky', now.wet * at.much, now.lying * at.much, at.fog * at.much, now.flash * at.much).set('uDrops', at.falls * at.much, at.time % 4096);
  }
  /** Ms until it wants to be drawn again. */
  wait(live: number): number {
    const own = this.now.wait;
    return this.at.falls > 0.05 && this.at.much > 0.5 && live > 0.9 ? Math.min(own, DROPS) : own;
  }
}

/** Beside PAPER_GLSL (uNoise, uLamp, uCandle). */
export const WEATHER_GLSL = /* glsl */ `
uniform vec4 uSky;   // wet, snow that lies, fog, lightning
uniform vec2 uDrops; // how much falls, seconds
const vec3 WHITE = vec3(0.90, 0.885, 0.84);
// Drops on the sheet, in squares of w rooms: each spreads, dries from within and leaves its rim a while. x: damp, y: rim.
vec2 drops(vec2 p, float w, float much) {
  vec2 g = p / w, c = floor(g), f = g - c - 0.5;
  vec3 h = fract(sin(vec3(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)), dot(c, vec2(419.2, 371.9)))) * vec3(43758.55, 22578.15, 19642.35));
  float life = 13.0 + 9.0 * h.z, t = uDrops.y / life + h.x, n = floor(t);
  t = (t - n) * life;
  vec3 k = fract(h * 7.31 + n * vec3(0.618, 0.414, 0.732));
  if (k.z > much) return vec2(0.0);
  float R = (0.10 + 0.17 * k.x * k.x) * (1.0 - exp(-t * 0.9)) * (1.0 + 0.02 * t);
  float r = length(f - (k.xy - 0.5) * 0.4) + (texture(uNoise, p / w * 0.21).r - 0.5) * 0.09;
  float gone = smoothstep(life, life * 0.45, t), soft = 0.022;
  float in1 = smoothstep(R + soft, R - soft, r);
  return vec2(in1 * gone * mix(1.0, 0.35, smoothstep(1.0, life * 0.6, t)), smoothstep(0.03, 0.0, abs(r - R)) * gone * smoothstep(0.4, 3.0, t));
}
// The sheet in the rain. u: rooms a CSS px.
vec3 rained(vec3 c, vec2 p, float u) {
  if (uSky.x < 0.01) return c;
  float s = log2(u * 24.0), k = fract(s), g = exp2(floor(s));
  float damp = smoothstep(0.62 - 0.5 * uSky.x, 0.95 - 0.35 * uSky.x, mix(texture(uNoise, p / (g * 34.0)).a, texture(uNoise, p / (g * 68.0)).a, k));
  vec2 d = vec2(0.0);
  if (uDrops.x > 0.02) {
    float much = 0.25 + 0.65 * uDrops.x;
    d = drops(p, g * 4.6, much) * (1.0 - k) + drops(p, g * 9.2, much) * k;
    d = max(d, drops(p + 71.3, g * 2.9, much) * (1.0 - k) + drops(p + 71.3, g * 5.8, much) * k);
  }
  c *= mix(vec3(1.0), vec3(0.80, 0.775, 0.76), damp * uSky.x);
  return c * (1.0 - vec3(0.15, 0.165, 0.17) * d.x - vec3(0.2, 0.24, 0.27) * d.y);
}
// Body colour on the ground: laid on with a dry brush, much where nobody goes.
vec3 snowed(vec3 c, vec2 p, float much, float grain, float cloud) {
  float k = smoothstep(0.75 - 0.75 * uSky.y * much, 1.12 - 0.62 * uSky.y * much, 0.55 * cloud + 0.45 * grain + 0.1);
  return uSky.y < 0.01 ? c : mix(c, WHITE * (0.94 + 0.1 * grain), 0.88 * k * step(0.01, much));
}
// Thin paper over what is far from the character.
float veil(vec2 at) {
  if (uSky.z < 0.01) return 0.0;
  vec2 d = (at - uCandle.xy) / uLamp.z;
  float n = texture(uNoise, at / uLamp.z * 0.11 + 0.17).a - 0.5;
  return uSky.z * smoothstep(0.16, 0.8, length(d) + 0.75 * n);
}
vec3 veiled(vec3 c, float v) { return mix(c, vec3(0.87, 0.845, 0.79), 0.74 * v); }
// (It gives back the light it gets.)
float veiled(float l, float v) { return mix(l, max(l, 0.86), 0.7 * v); }
vec3 struck(vec3 c) { return c * (1.0 + uSky.w * vec3(0.34, 0.42, 0.58)); }
`;
