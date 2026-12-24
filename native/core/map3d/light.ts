// The light of the map in 3D: what the core says of the game's hour, moon and
// weather and of where the character stands (`SkyNow`, core/map-light.ts), as
// the numbers a shader needs, gliding from one to the next. Pure.

import type { FogNow } from '../fog/fog';
import type { PlaceKind } from '../place';
import type { Program } from './gl';

export interface SkyNow {
  /** How far the day has gone, 0 at sunrise, 1 at sunset; -1 at night. */
  sun: number;
  /** Daylight, 0..1: rises over the minute before the sun and goes after it. */
  day: number;
  /** The moon's light: 0 (down, or new) .. 1 (full and up), and how far it has gone (0..1). */
  moon: number;
  moonU: number;
  /** Char.Vitals' own signs: ' ' clear, '~' clouds, "'" rain, '"' heavy rain, '*' snow, null: none is seen. */
  weather: string | null;
  /** '' none, '-' fog, '=' dense. */
  fog: string;
  place: PlaceKind;
}
export const NOON: Readonly<SkyNow> = { sun: 0.4, day: 1, moon: 0, moonU: 0, weather: ' ', fog: '', place: 'unknown' };

export interface Light {
  /** Towards the sun, or the moon at night (unit), and its light. */
  dir: [number, number, number];
  sun: [number, number, number];
  /** The light from above and from below where no sun comes. */
  sky: [number, number, number];
  ground: [number, number, number];
  /** What the land fades into where the map ends and far away, and how thick the air is (1: clear). */
  mist: [number, number, number];
  haze: number;
  /** 0 by day .. 1 in the dead of night: lamps and windows are lit. */
  night: number;
  /** 0..1. */
  wet: number;
  snow: number;
  /** How much of the world under the sky is seen: 1, less when the character is in a cave or a house. */
  outside: number;
  /** The player's lantern: how strong. Where: `Frame.you`. */
  lantern: number;
  /** Seconds, for what moves. */
  time: number;
  /** Fog of war (core/fog/fog.ts); null: none. */
  fog: FogNow | null;
}

type V3 = [number, number, number];
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const mix3 = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const ramp = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The light when nothing changes any more. */
export function lightOf(s: Readonly<SkyNow>): Light {
  const up = s.sun >= 0;
  const u = up ? s.sun : s.moonU;
  // From the east over the south to the west, but never straight behind the eye: the land needs its shadows.
  const turn = mix(82, 278, u) + (u < 0.5 ? -1 : 1) * 14 * Math.sin(Math.PI * u);
  const az = (turn * Math.PI) / 180;
  const height = up ? mix(11, 47, Math.sin(Math.PI * u)) : mix(26, 46, Math.sin(Math.PI * u));
  const el = (height * Math.PI) / 180;
  const dir: V3 = [Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el)];
  const cloud = s.weather === ' ' || s.weather === null ? 0 : s.weather === '~' ? 0.65 : s.weather === '"' ? 1 : 0.85;
  const fog = s.fog === '=' ? 1 : s.fog === '-' ? 0.55 : 0;
  const low = up ? 1 - ramp(0.02, 0.2, Math.min(u, 1 - u)) : 0;

  const high: V3 = mix3([2.65, 2.4, 2.02], [2.7, 1.42, 0.62], low);
  const dawn = up ? Math.max(0.35, s.day) : 0;
  const moon = 0.12 + 0.42 * s.moon;
  let sun: V3 = up ? [high[0] * dawn, high[1] * dawn, high[2] * dawn] : [0.55 * moon, 0.74 * moon, 1.15 * moon];
  const dim = 1 - 0.8 * cloud;
  sun = [sun[0] * dim, sun[1] * dim, sun[2] * dim];
  const day = s.day;
  let sky = mix3([0.05, 0.075, 0.14], mix3([0.44, 0.56, 0.78], [0.5, 0.42, 0.5], low), day);
  let ground = mix3([0.025, 0.028, 0.04], mix3([0.3, 0.26, 0.19], [0.3, 0.19, 0.14], low), day);
  const grey = 0.45 * cloud * day;
  sky = mix3(sky, [0.6, 0.64, 0.7], grey);
  ground = mix3(ground, [0.27, 0.27, 0.27], grey);
  let mist = mix3([0.017, 0.022, 0.038], mix3([0.25, 0.33, 0.42], [0.4, 0.27, 0.23], low), day);
  mist = mix3(mist, mix3([0.03, 0.034, 0.045], [0.34, 0.37, 0.41], day), 0.7 * Math.max(cloud, fog));
  const roofed = s.place === 'cave' || s.place === 'building';
  return {
    dir, sun, sky, ground, mist,
    haze: 1 + 1.2 * cloud * 0.5 + 3 * fog,
    night: 1 - day,
    wet: s.weather === "'" ? 0.7 : s.weather === '"' ? 1 : 0,
    snow: s.weather === '*' ? 1 : 0,
    outside: roofed ? 0.35 : 1,
    lantern: Math.max(1 - day, roofed ? 0.9 : 0, 0.12),
    time: 0,
    fog: null,
  };
}

/** The mist as the screen has it (LIGHT_GLSL `shown`): what a picture begins as. */
export const mistShown = (l: Readonly<Light>): V3 =>
  l.mist.map((v) => {
    const c = v * 0.62;
    return Math.min(1, Math.max(0, (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14))) ** (1 / 2.2);
  }) as V3;

const KEYS = ['dir', 'sun', 'sky', 'ground', 'mist'] as const;
const NUMS = ['haze', 'night', 'wet', 'snow', 'outside', 'lantern'] as const;

/** Glides from the light there was to the one there is. */
export class LightNow {
  readonly now: Light = lightOf(NOON);
  private to: Light = lightOf(NOON);
  private fresh = true;
  private left = 0;
  set(s: Readonly<SkyNow>): void {
    this.to = lightOf(s);
    this.left = 1.6;
    if (this.fresh) this.finish();
    this.fresh = false;
  }
  private finish(): void {
    this.blend(1);
    this.left = 0;
  }
  private blend(t: number): void {
    for (const k of KEYS) this.now[k] = mix3(this.now[k], this.to[k], t);
    const d = this.now.dir;
    const l = Math.hypot(...d) || 1;
    this.now.dir = [d[0] / l, d[1] / l, d[2] / l];
    for (const k of NUMS) this.now[k] = mix(this.now[k], this.to[k], t);
  }
  /** On for `dt` seconds; true: it is still changing. */
  step(dt: number): boolean {
    if (this.left <= 0) return false;
    this.left -= dt;
    if (this.left <= 0) this.finish();
    else this.blend(1 - Math.exp(-dt / 0.35));
    return this.left > 0;
  }
}

/** The unit the fog's picture is in: a style keeps to those below. */
const FOG_UNIT = 7;

/** Gives a program the light (LIGHT_GLSL's uniforms). `you`: the lantern's place. */
export function setLight(p: Program, l: Readonly<Light>, eye: { x: number; y: number; z: number }, you: readonly [number, number, number] | null, middle: number): void {
  p.set('uSunDir', ...l.dir).set('uSunCol', ...l.sun).set('uSkyCol', ...l.sky).set('uGroundCol', ...l.ground);
  p.set('uMist', ...l.mist, l.haze).set('uEye', eye.x, eye.y, eye.z, middle);
  p.set('uNow', l.night, l.wet, l.snow, l.time).set('uOutside', l.outside);
  // (Always given its own unit: two kinds of picture in one is a fault.)
  p.tex('uFog', FOG_UNIT, l.fog?.tex ?? null).set('uFogGrid', ...(l.fog?.grid ?? [0, 0, 0, 0])).set('uFogLift', l.fog?.lift ?? 1);
  p.set('uLantern', ...(you ?? [0, 0, -99]), you ? l.lantern : 0);
}

/**
 * The same light for all styles: `lit` (a surface in the sun, the sky and the
 * lantern), `misty` (the air between it and the eye, and the map's end) and
 * `shown` (as the screen has it). Colours are linear until `shown`.
 */
export const LIGHT_GLSL = /* glsl */ `
uniform vec3 uSunDir, uSunCol, uSkyCol, uGroundCol;
uniform vec4 uMist;    // rgb, thickness of the air
uniform vec4 uEye;     // xyz, how far away what is looked at is
uniform vec4 uNow;     // night, wet, snow, seconds
uniform vec4 uLantern; // xyz, strength
uniform float uOutside; // how much of the world under the sky is seen

// Fog of war: 1 where nobody has been, 0 where it is clear.
uniform sampler2D uFog;
uniform vec4 uFogGrid; // x0, y0, w, h; w 0: none
uniform float uFogLift;
float unseen(vec2 p) {
  if (uFogGrid.z == 0.0) return 0.0;
  float v = texture(uFog, (p - uFogGrid.xy) / uFogGrid.zw).r;
  return smoothstep(0.32, 0.86, 1.0 - max(v, uFogLift));
}

vec3 lantern(vec3 p, vec3 n) {
  vec3 d = uLantern.xyz + vec3(0.0, 0.0, 0.55) - p;
  float r = length(d);
  float fall = 1.0 / (0.35 + 0.55 * r * r) * smoothstep(6.5, 1.0, r);
  return vec3(2.6, 1.35, 0.52) * (uLantern.w * fall * (0.35 + 0.65 * max(0.0, dot(n, d / max(r, 1e-3)))));
}
// shade: how much sun comes there (1: all); sky: how open it is above (1: all).
vec3 lit(vec3 albedo, vec3 n, vec3 p, float shade, float sky) {
  vec3 l = uSunCol * (max(0.0, dot(n, uSunDir)) * shade);
  l += mix(uGroundCol, uSkyCol, n.z * 0.5 + 0.5) * sky;
  return albedo * (l + lantern(p, n));
}
// edge: 0 on the map .. 1 where the land has gone.
vec3 misty(vec3 c, vec3 p, float edge) {
  float far = length(p - uEye.xyz) / uEye.w;
  float air = 1.0 - exp(-max(0.0, far - 0.8) * 0.16 * uMist.w);
  return mix(c, uMist.rgb, clamp(max(max(air, edge), unseen(p.xy)), 0.0, 1.0));
}
vec3 shown(vec3 c) {
  // Soft in the lights (Hable's curve fitted by Narkowicz, a little milder), then sRGB.
  c *= 0.62;
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
}
`;

/** `heightAt` (world.ts) in a shader: uCorner is the corners as numbers (R32F, NEAREST), uGrid x0, y0, w, h. */
export const HEIGHT_GLSL = /* glsl */ `
uniform highp sampler2D uCorner;
uniform vec4 uGrid;
float cornerAt(ivec2 c) { return texelFetch(uCorner, clamp(c, ivec2(0), ivec2(uGrid.zw)), 0).r; }
float heightAt(vec2 p) {
  vec2 u = clamp(p - uGrid.xy, vec2(0.0), uGrid.zw);
  ivec2 c = ivec2(floor(u));
  vec2 f = u - vec2(c), g = 1.0 - f;
  vec4 wx = vec4(g.x*g.x*g.x, 3.0*f.x*f.x*f.x - 6.0*f.x*f.x + 4.0, 3.0*g.x*g.x*g.x - 6.0*g.x*g.x + 4.0, f.x*f.x*f.x) / 6.0;
  vec4 wy = vec4(g.y*g.y*g.y, 3.0*f.y*f.y*f.y - 6.0*f.y*f.y + 4.0, 3.0*g.y*g.y*g.y - 6.0*g.y*g.y + 4.0, f.y*f.y*f.y) / 6.0;
  float s = 0.0;
  for (int j = 0; j < 4; j++) {
    vec4 r = vec4(cornerAt(c + ivec2(-1, j - 1)), cornerAt(c + ivec2(0, j - 1)), cornerAt(c + ivec2(1, j - 1)), cornerAt(c + ivec2(2, j - 1)));
    s += dot(r, wx) * wy[j];
  }
  return s;
}
`;
