// One wind for all that blows over the landscape: trees, reeds, grass, smoke, flags, sails, the clouds' shadows. What it
// has carried and turned is added up picture by picture, so that a change of weather changes a pace and never a place.
// It never lies quite still: a breeze that every tree takes in its own way, and over it gusts that go by, uneven in time,
// in strength and from place to place.

import type { Program } from '../gl';
import type { Clearings } from './clearing';
import { chance } from './grow';
import { WIND } from './weather/state';

/** Rooms a second a gust goes. */
const GOES = 1.7;
/** The sway's clock begins anew after this, s; every pace in it is a whole number of turns in that time (`even`), so that nobody sees it. */
const ROUND = 2 * Math.PI * 1000;

/**
 * How much all that grows sways, by the weather's wind (../light.ts): fog, fair, snow, clouds, rain, a storm. The one number a weather to
 * change when it is too much or too little: it is to be seen by who looks for it (the owner, 25 December). 1: as it first was.
 */
const SWAYS = [[0.1, 0.45], [0.3, 0.5], [0.4, 0.5], [0.55, 0.48], [0.7, 0.42], [1, 0.42]] as const;
/** So much of the leaves' own trembling where each is seen by itself (levels.ts `crowns`): there the same looks larger. */
const SINGLE = 0.6;
export const swaysAt = (now: number): number => {
  const wind = Math.min(1, now);
  const i = Math.max(1, SWAYS.findIndex(([w]) => w >= wind)), [[a, p], [b, q]] = [SWAYS[i - 1]!, SWAYS[i]!];
  return p + (q - p) * Math.min(1, Math.max(0, (wind - a) / (b - a)));
};

/** Uneven and smooth, 0..1: lengths of time that share no beat. */
const waves = (time: number): number => {
  const at = (every: number, k: number): number => {
    const t = time / every, i = Math.floor(t), u = t - i;
    return chance(i, k, 91) + (chance(i + 1, k, 91) - chance(i, k, 91)) * u * u * (3 - 2 * u);
  };
  return 0.45 * at(11.3, 1) + 0.35 * at(6.1, 2) + 0.2 * at(27.7, 3);
};
/** How strong the gusts are at a time, 0..1: never none, and in a storm never little. */
export const gustAt = (time: number, wind: number): number => {
  const least = 0.3 + 0.35 * wind;
  const v = Math.min(1, Math.max(0, (waves(time) - 0.15) / 0.7));
  return least + (1 - least) * v;
};

export class Wind {
  /** Rooms the clouds have gone; how far the sails have turned and the flags' folds have run, radians; rooms the gusts have gone. */
  clouds = 0;
  sails = 0;
  folds = 0;
  gusts = 0;
  /** What everything sways by, s: it runs faster the harder it blows. */
  sway = 0;
  /** How strong the gusts are now, 0..1. */
  gust = 0.5;
  /** The weather's wind, 0..1. */
  much = 0.3;
  /** Whether leaves are seen one by one. */
  single = false;
  private last = 0;

  /** To the time of this picture, s. */
  step(time: number, wind: number): void {
    // (Another world has begun: from the start.)
    if (time < this.last) this.last = this.clouds = this.sails = this.folds = this.gusts = this.sway = 0;
    const dt = time - this.last;
    this.last = time;
    this.much = wind;
    this.clouds += dt * (0.7 + 0.6 * wind);
    this.sails = (this.sails + dt * (0.54 + 0.41 * wind)) % (2 * Math.PI);
    this.folds = (this.folds + dt * (3.2 + 4.2 * wind)) % (2 * Math.PI);
    this.gusts += dt * GOES * (0.7 + 0.8 * wind);
    this.sway = (this.sway + dt * (0.43 + 0.75 * wind)) % ROUND;
    this.gust = gustAt(time, wind);
  }
  /** Where the woods are open: told to all that stands, with the wind. */
  clearings: Clearings | null = null;
  /** For GUST_GLSL. */
  give(p: Program): Program {
    const m = this.much * this.much;
    this.clearings?.give(p);
    return p.set('uSways', swaysAt(this.much), this.single ? SINGLE : 1).set('uGust', this.gust * (0.48 + 2.9 * m), this.gusts, 0.52 + 0.9 * m, this.sway);
  }
}

/** `gust(p)`: how hard a gust blows at a place, 0 .. some 2.5: fronts that go the wind's way, uneven along and across, and none like the last. */
export const GUST_GLSL = /* glsl */ `
uniform vec4 uGust; // how strong the gusts are, how far they have gone; the breeze that is always there; the sway's clock
const vec2 WAY = vec2(${WIND[0].toFixed(3)}, ${WIND[1].toFixed(3)});
float gust(vec2 p) {
  float along = dot(p, WAY), over = dot(p, vec2(-WAY.y, WAY.x));
  float a = along - uGust.y, b = along - 0.63 * uGust.y;
  float n = 0.50 * sin(a * 0.41 + 1.3 * sin(over * 0.31 + 0.7)) + 0.32 * sin(b * 0.247 + 1.2 * sin(over * 0.17 + 2.1) + 2.0) + 0.18 * sin(a * 0.93 + 1.6 * sin(over * 0.47) + 4.0);
  return uGust.x * smoothstep(-0.55, 0.80, n);
}
`;

/**
 * `swayed`: how far a corner of what grows is from where it would be in no wind. Every tree has a pace, a moment, a strength and a
 * direction of its own, large ones slower; the crown's parts go after the stem, and its leaves tremble on top. With GUST_GLSL.
 */
export const SWAY_GLSL = /* glsl */ `
uniform vec2 uSways; // how much all sways, and how much of that single leaves tremble
// (By tone, grow.ts: how far it bends for its height, and how its leaves tremble. Firs are stiff, willows soft, birches shimmer.)
const vec2 GIVES[36] = vec2[36](
  vec2(0.90, 1.0), vec2(0.95, 1.1), vec2(0.60, 0.5), vec2(0.52, 0.45), vec2(1.40, 2.4), vec2(0.85, 0.9), vec2(1.05, 1.3), vec2(2.5, 1.0), vec2(2.5, 0.8), vec2(0.0), vec2(0.0),
  vec2(0.0), vec2(0.0), vec2(0.0), vec2(0.0), vec2(0.0), vec2(0.0), vec2(0.0), vec2(0.0), vec2(0.0), vec2(0.0), vec2(0.0), vec2(0.0), vec2(0.0), vec2(0.0), vec2(0.0),
  vec2(0.75, 0.8), vec2(0.60, 0.8), vec2(0.80, 0.9), vec2(0.70, 0.6), vec2(0.35, 0.0), vec2(0.0), vec2(5.0, 1.2), vec2(1.55, 1.8), vec2(0.25, 0.3), vec2(7.0, 0.0));
// (The clock begins anew now and then: whole turns only.)
float even(float pace) { return floor(pace * 1000.0 + 0.5) * 0.001; }
vec3 swayed(vec2 foot, vec3 at, float high, int tone, bool crown, bool leaf) {
  vec2 gives = GIVES[clamp(tone, 0, 35)];
  if (gives.x <= 0.0) return vec3(0.0);
  vec4 odd = fract(sin(dot(foot, vec2(12.9898, 78.233)) + vec4(0.0, 1.7, 3.1, 5.3)) * 43758.5);
  float now = uGust.w, own = 6.2832 * odd.x, pace = (1.10 + 0.60 * odd.y) / sqrt(clamp(high, 0.25, 2.0));
  float blows = uGust.z * (0.70 + 0.30 * sin(now * even(0.23 + 0.20 * odd.z) + 6.2832 * odd.w)) + gust(foot);
  float a = 0.62 * sin(now * even(pace) + own) + 0.38 * sin(now * even(pace * 0.618) + 6.2832 * odd.z);
  float b = 0.60 * sin(now * even(pace * 0.83) + 6.2832 * odd.w) + 0.40 * sin(now * even(pace * 1.37) + own);
  // It swings more or less the wind's way, some of it across.
  float turned = 1.5 * (odd.z - 0.5);
  vec2 way = mat2(cos(turned), sin(turned), -sin(turned), cos(turned)) * WAY;
  vec3 go = vec3(WAY * 0.060 + way * 0.075 * a + vec2(-way.y, way.x) * 0.042 * b, 0.0) * at.z * (0.35 + 0.65 * max(at.z, 0.0)) * gives.x;
  if (crown) {
    float limb = now * even(pace * 2.1) + own + dot(at, vec3(5.3, 4.1, 3.7)), twig = now * even(pace * 3.3) + dot(at, vec3(-3.9, 6.1, 4.7));
    go += vec3(sin(limb) + 0.5 * sin(twig), 0.8 * cos(limb + 1.3) + 0.5 * sin(twig + 2.0), 0.6 * sin(limb + 2.4)) * 0.014 * at.z * min(gives.x, 1.6);
  }
  if (leaf) go += uSways.y * (0.0035 + 0.0035 * sin(now * even(1.1 + odd.y) + dot(at, vec3(9.0, 7.0, 8.0)))) * gives.y / max(high, 0.4)
    * sin(now * even(6.0 + 3.0 * odd.y) + dot(at, vec3(37.0, 23.0, 29.0)) + vec3(0.0, 2.1, 4.2));
  return go * high * blows * uSways.x;
}
`;
