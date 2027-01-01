// The light of the map in 3D: what the core says of the game's hour, moon and
// weather and of where the character stands (`SkyNow`, core/map-light.ts), as
// the numbers a shader needs, gliding from one to the next. Pure.

import type { FogNow } from '../fog/fog';
import { UNSEEN_GLSL, setFog } from '../fog/unseen';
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
  /** How far the night has gone, 0..1 (0 by day). */
  late?: number;
  /** The small things that live in the land; false: a still picture (tools/map3d). */
  live?: boolean;
  /** How many times the game's text has told of lightning. */
  strikes?: number;
  /** What the game's text says lies on the ground, 0 (nothing said, or none) .. 1: snow, frost, ice on the water (core/ground-lines.ts). */
  snowLies?: number;
  frost?: number;
  ice?: number;
}
/** The light is the rock's for one who is in it, and the sky's under the open sky (open-sky.ts), whatever the game calls the room. Only the look of the land: `s` itself is as the game says. */
export const skyAt = (s: Readonly<SkyNow>, rock: boolean, open: boolean): Readonly<SkyNow> => (rock ? { ...s, place: 'cave' } : open && s.place === 'building' ? { ...s, place: 'open' } : s);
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
  /** 0 under the sky (or in a house) .. 1 in a cave: caves lie low in the land, or are cut open. */
  cave: number;
  /** The player's lantern: how strong. Where: `Frame.you`. */
  lantern: number;
  /** The small things that live in the land: 0 none, 1 all, between: calmer (on the battery). */
  live: number;
  /** How much of a sun there is that clouds pass before: 1 in fair weather, 0 under a grey sky. */
  fair: number;
  /** 0 still .. 1 a storm. */
  wind: number;
  /** The game's fog: 0 none, 1 dense. */
  foggy: number;
  /** How far the night has gone, 0..1. */
  late: number;
  /** The moon's light: 0 (down, new, or the sun is up) .. 1. */
  moon: number;
  /** `SkyNow.strikes`. */
  strikes: number;
  /** `SkyNow`'s: what the game says lies on the ground. */
  snowLies: number;
  frost: number;
  ice: number;
  /** Seconds, for what moves. */
  time: number;
  /** So much higher than elsewhere land must be to stand out of the mist at the map's end, or to have snow for its height; without it 0. */
  brim?: number;
  /** Fog of war (core/fog/fog.ts); null: none. */
  fog: FogNow | null;
}

type V3 = [number, number, number];
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const mix3 = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const ramp = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The light when nothing changes any more. */
export function lightOf(s: Readonly<SkyNow>): Light {
  const up = s.sun >= 0;
  const u = up ? s.sun : s.moonU;
  // From the east over the south to the west, and soonest past the south, straight behind the eye: the land needs its shadows. Never with a jump.
  const turn = mix(82, 278, u) + 14 * Math.sin(Math.PI * u) * Math.tanh((u - 0.5) / 0.14);
  const az = (turn * Math.PI) / 180;
  const height = up ? mix(11, 37, Math.sin(Math.PI * u)) : mix(26, 46, Math.sin(Math.PI * u));
  const el = (height * Math.PI) / 180;
  const dir: V3 = [Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el)];
  const cloud = s.weather === ' ' || s.weather === null ? 0 : s.weather === '~' ? 0.65 : s.weather === '"' ? 1 : 0.85;
  const fog = s.fog === '=' ? 1 : s.fog === '-' ? 0.55 : 0;
  const low = up ? 1 - ramp(0.02, 0.2, Math.min(u, 1 - u)) : 0;

  // The morning is rosy and cool in its shadows, the evening gold.
  const high: V3 = mix3([2.85, 2.5, 2.05], u < 0.5 ? [2.6, 1.32, 0.82] : [2.95, 1.36, 0.42], low);
  // (It comes and goes with the day's own light: there is none when the night takes over, so nothing jumps.)
  const dawn = up ? Math.max(0.35, s.day) * ramp(0, 0.6, s.day) : 0;
  const moon = 0.22 + 0.55 * s.moon;
  let sun: V3 = up ? [high[0] * dawn, high[1] * dawn, high[2] * dawn] : [0.55 * moon, 0.74 * moon, 1.15 * moon];
  // Clouds dim it; in fog it is pale besides, and the shadows are faint: the light comes from all sides.
  const dim = (1 - 0.8 * cloud) * (1 - 0.62 * fog);
  const white = 0.3 * sun[0] + 0.59 * sun[1] + 0.11 * sun[2];
  sun = mix3(sun, [white, white, white * 1.02], up ? 0.75 * fog : 0);
  sun = [sun[0] * dim, sun[1] * dim, sun[2] * dim];
  const day = s.day;
  let sky = mix3([0.085, 0.12, 0.2], mix3([0.24, 0.34, 0.5], u < 0.5 ? [0.35, 0.35, 0.50] : [0.37, 0.30, 0.40], low), day);
  let ground = mix3([0.035, 0.042, 0.06], mix3([0.15, 0.135, 0.11], [0.22, 0.14, 0.1], low), day);
  const grey = 0.45 * Math.max(cloud, 0.9 * fog) * day;
  sky = mix3(sky, [0.6, 0.64, 0.7], grey);
  ground = mix3(ground, [0.27, 0.27, 0.27], grey);
  let mist = mix3([0.017, 0.022, 0.038], mix3([0.135, 0.165, 0.185], u < 0.5 ? [0.19, 0.165, 0.185] : [0.22, 0.15, 0.115], low), day);
  mist = mix3(mist, mix3([0.03, 0.034, 0.045], [0.2, 0.22, 0.24], day), 0.7 * Math.max(cloud, fog));
  const roofed = s.place === 'cave' || s.place === 'building';
  return {
    dir, sun, sky, ground, mist,
    haze: 1 + 1.2 * cloud * 0.5 + 3 * fog,
    night: 1 - day,
    wet: s.weather === "'" ? 0.7 : s.weather === '"' ? 1 : 0,
    snow: s.weather === '*' ? 1 : 0,
    outside: roofed ? 0.1 : 1,
    cave: s.place === 'cave' ? 1 : 0,
    lantern: Math.max(1 - day, s.place === 'cave' ? 0.9 : roofed ? 0.35 : 0, 0.12),
    live: s.live === false ? 0 : 1,
    fair: (s.weather === ' ' || s.weather === null ? 1 : s.weather === '~' ? 0.6 : 0) * (1 - fog),
    wind: fog ? 0.1 : s.weather === '"' ? 1 : s.weather === "'" ? 0.7 : s.weather === '~' ? 0.55 : s.weather === '*' ? 0.4 : 0.3,
    foggy: fog,
    late: s.late ?? 0,
    moon: up ? 0 : s.moon,
    strikes: s.strikes ?? 0,
    snowLies: s.snowLies ?? 0,
    frost: s.frost ?? 0,
    ice: s.ice ?? 0,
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

const KEYS = ['sky', 'ground', 'mist'] as const;
const NUMS = ['haze', 'night', 'wet', 'snow', 'outside', 'cave', 'lantern', 'live', 'fair', 'wind', 'foggy', 'late', 'moon', 'snowLies', 'frost', 'ice'] as const;

const angle = (a: V3, b: V3): number => Math.acos(Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
/** Shadows turn no faster than this (radians a second), unless the way is so long that it would take more than so many seconds. */
const TURN = (5 * Math.PI) / 180, TURN_S = 8;
/** The sun's light changes by no more than this in a second: with the hour, and with the weather or the place. */
const BRIGHTEN = 1.1, CLOUDED = 4;
/** So far (radians) the sun may creep, as part of the pictures there are, and does not ask for its own. */
const CREEPS = (6 * Math.PI) / 180;
/** In so many seconds (e-fold) the light of the sun gives way to the moon's, and the other way. */
const CROSS = 0.8;

/** Glides from the light there was to the one there is. */
export class LightNow {
  readonly now: Light = lightOf(NOON);
  private to: Light = lightOf(NOON);
  private fresh = true;
  private left = 0;
  /** In at a door or out of it the eye is quicker than the sky: so long is left of that. */
  private quick = 0;
  private place: PlaceKind | null = null;
  private weather = '';
  private clouded = false;
  /** Whose light it is: the sun's or the moon's, now and to be. */
  private up = true;
  private toUp = true;
  /** A moon that has set comes up again on the other side, in a long night. */
  private anew = false;
  /** How fast it turns, radians a second. */
  private pace = TURN;
  /** Only the hour has gone on, a little: so many seconds are left to creep there (`creep`). */
  private spare = 0;
  private day = 0;
  /** The one has gone out and the other comes. */
  private comes = false;
  set(s: Readonly<SkyNow>): void {
    this.toUp = s.sun >= 0;
    // A moon that is not up has no place: the night's light stays where it was, or is where the moon will rise.
    const none = !this.toUp && s.moon <= 0;
    this.to = lightOf(none ? { ...s, moonU: 0 } : s);
    if (none && !this.up && !this.fresh) this.to.dir = [...this.now.dir];
    this.anew = !this.toUp && !this.up && !none && (this.anew || (this.now.moon < 0.02 && angle(this.now.dir, this.to.dir) > 0.6));
    this.pace = Math.max(TURN, angle(this.now.dir, this.to.dir) / TURN_S);
    const news = s.place !== this.place || `${s.weather}${s.fog}` !== this.weather;
    if (this.place !== null && s.place !== this.place) this.quick = 0.4;
    this.place = s.place;
    const weather = `${s.weather}${s.fog}`;
    this.clouded = weather !== this.weather || (this.clouded && this.left > 0);
    this.weather = weather;
    this.now.strikes = this.to.strikes;
    // (map-light.ts looks every 5 s: it is there just after the next look.)
    const little = !this.fresh && !news && this.left <= 0 && this.up === this.toUp && !this.anew && Math.abs(s.day - this.day) < 0.12 && angle(this.now.dir, this.to.dir) < CREEPS;
    this.day = s.day;
    this.spare = little ? 5.5 : 0;
    if (little) return;
    this.left = 1.6;
    if (this.fresh) this.finish();
    this.fresh = false;
  }
  private finish(): void {
    this.up = this.toUp;
    this.anew = this.comes = false;
    this.now.dir = [...this.to.dir];
    this.now.sun = [...this.to.sun];
    this.blend(1);
    this.left = this.spare = 0;
  }
  /** The light from the sun or the moon. Between two of the same it turns; from the one to the other the one goes out before the other comes, so that no shadow swings round. */
  private shine(dt: number, t: number): void {
    const { now, to } = this;
    if (this.up !== this.toUp || this.anew) {
      now.sun = mix3(now.sun, [0, 0, 0], 1 - Math.exp(-dt / CROSS));
      this.left = Math.max(this.left, 1.6);
      if (Math.max(...now.sun) > 0.01) return;
      this.up = this.toUp;
      this.anew = false;
      this.comes = true;
      now.dir = [...to.dir];
      this.pace = TURN;
    }
    const far = angle(now.dir, to.dir);
    if (far > 1e-5) {
      const k = Math.min(1, t, (this.pace * dt) / far);
      const d = mix3(now.dir, to.dir, k);
      const l = Math.hypot(...d) || 1;
      now.dir = [d[0] / l, d[1] / l, d[2] / l];
    }
    const short = Math.max(...to.sun.map((v, i) => Math.abs(v - now.sun[i]!)));
    if (short > 0) now.sun = mix3(now.sun, to.sun, Math.min(this.comes ? 1 - Math.exp(-dt / CROSS) : t, ((this.quick > 0 || this.clouded ? CLOUDED : BRIGHTEN) * dt) / short));
    // (Not done before it is there.)
    if (far > 0.004 || short > 0.01) this.left = Math.max(this.left, 0.2);
    else this.comes = false;
  }
  private blend(t: number): void {
    for (const k of KEYS) this.now[k] = mix3(this.now[k], this.to[k], t);
    for (const k of NUMS) this.now[k] = mix(this.now[k], this.to[k], t);
  }
  /** The hour goes on: `dt` seconds since the land was drawn last, which it now is. Nobody sees it move, and it asks for no picture of its own but every `idle` ms. */
  creep(dt: number): void {
    if (this.spare <= 0) return;
    const t = Math.min(1, dt / this.spare);
    this.spare -= dt;
    const d = mix3(this.now.dir, this.to.dir, t);
    const l = Math.hypot(...d) || 1;
    this.now.dir = [d[0] / l, d[1] / l, d[2] / l];
    this.now.sun = mix3(this.now.sun, this.to.sun, t);
    // (How much lives is not the hour's: on the battery styled.ts holds it down.)
    const { live } = this.now;
    this.blend(t);
    this.now.live = live;
  }
  /** On the battery (`yes`) what lives is calmer; and as it was when that is over. */
  calm(yes: boolean): void {
    if (yes) this.now.live = Math.min(this.now.live, 0.6);
    else if (this.left <= 0) this.now.live = this.to.live;
  }
  get idle(): number {
    if (this.spare <= 0) return Infinity;
    return this.now.outside < 0.5 ? 5000 : Math.abs(this.now.night - this.to.night) > 0.004 ? 100 : 200;
  }
  /** On for `dt` seconds; true: it is still changing. */
  step(dt: number): boolean {
    if (this.left <= 0) return false;
    if (dt >= 5) return this.finish(), false; // (A still picture is of the end of it.)
    this.left -= dt;
    const t = 1 - Math.exp(-dt / (this.quick > 0 ? 0.09 : 0.35));
    this.shine(dt, t);
    if (this.left <= 0) this.finish();
    else this.blend(t);
    this.quick -= dt;
    return this.left > 0;
  }
}

/** Gives a program the light (LIGHT_GLSL's uniforms). `you`: the lantern's place. */
export function setLight(p: Program, l: Readonly<Light>, eye: { x: number; y: number; z: number }, you: readonly [number, number, number] | null, middle: number): void {
  p.set('uSunDir', ...l.dir).set('uSunCol', ...l.sun).set('uSkyCol', ...l.sky).set('uGroundCol', ...l.ground);
  p.set('uMist', ...l.mist, l.haze).set('uEye', eye.x, eye.y, eye.z, middle);
  p.set('uNow', l.night, l.wet, l.snow, l.time).set('uOutside', l.outside).set('uCave', l.cave).set('uBrim', l.brim ?? 0);
  setFog(p, l.fog);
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
uniform float uBrim; // Light.brim
uniform float uCave; // 1: one is in a cave
uniform float uOutside; // how much of the world under the sky is seen

${UNSEEN_GLSL}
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
  c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
  // A little of ink and lantern: less colour, cool in the shade, warm in the light.
  float g = dot(c, vec3(0.3, 0.59, 0.11));
  return clamp(mix(vec3(g), c, 0.86) * mix(vec3(0.90, 0.95, 1.0), vec3(1.02, 0.99, 0.93), smoothstep(0.15, 0.65, g)), 0.0, 1.0);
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
