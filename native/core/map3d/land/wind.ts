// One wind for all that blows over the landscape: smoke, flags, sails, the clouds' shadows, crowns and grass. What it
// has carried and turned is added up picture by picture, so that a change of weather changes a pace and never a place.
// In fair weather gusts come and go with still stretches between: then nothing of the wood asks for a picture.

import type { Program } from '../gl';
import { chance } from './grow';
import { WIND } from './weather/state';

/** Seconds from one gust to the next, how long it takes to rise and to lie down. */
const EVERY = 21;
const RISE = 2.5;
const FALL = 4;
/** Rooms a second a gust goes. */
const GOES = 1.7;

/** So much of the time (0..1) between two gusts it blows; from a fresh wind on there is no stillness. */
export const blowing = (wind: number, calm: boolean): number => Math.min(1, Math.max(0.12, (0.2 + 1.2 * wind) * (calm ? 0.55 : 1)));

/** The gust at a time: how strong 0..1, and in how many seconds the next begins (0: it blows). */
export function gustAt(time: number, wind: number, calm: boolean): readonly [number, number] {
  const turn = Math.floor(time / EVERY);
  const at = time - turn * EVERY;
  const on = blowing(wind, calm);
  if (on > 0.97) return [1, 0];
  const long = on * EVERY * (0.75 + 0.5 * chance(turn, 3, 91));
  if (at >= Math.min(long, EVERY)) return [0, EVERY - at];
  const soft = (v: number): number => ((v) => v * v * (3 - 2 * v))(Math.min(1, Math.max(0, v)));
  return [soft(at / RISE) * soft((Math.min(long, EVERY) - at) / FALL), 0];
}

export class Wind {
  /** Rooms the clouds have gone; how far the sails have turned and the flags' folds have run, radians; rooms the gusts have gone. */
  clouds = 0;
  sails = 0;
  folds = 0;
  gusts = 0;
  /** How strong the gust is now, 0..1. */
  gust = 0;
  /** The weather's wind, 0..1. */
  much = 0.3;
  private next = 0;
  private last = 0;

  /** To the time of this picture, s. */
  step(time: number, wind: number, calm: boolean): void {
    // (Another world has begun: from the start.)
    if (time < this.last) this.last = this.clouds = this.sails = this.folds = this.gusts = 0;
    const dt = time - this.last;
    this.last = time;
    this.much = wind;
    this.clouds += dt * (0.7 + 0.6 * wind);
    this.sails = (this.sails + dt * (0.54 + 0.41 * wind)) % (2 * Math.PI);
    this.folds = (this.folds + dt * (3.2 + 4.2 * wind)) % (2 * Math.PI);
    this.gusts += dt * GOES * (0.7 + 0.8 * wind);
    [this.gust, this.next] = gustAt(time, wind, calm);
  }
  /** Ms until crowns that are still begin to move; 0: they do. */
  get still(): number {
    return this.next * 1000;
  }
  /** For GUST_GLSL. */
  give(p: Program): Program {
    return p.set('uGust', this.gust * (0.45 + 1.0 * this.much), this.gusts);
  }
}

/** `gust(p)`: how hard it blows at a place, 0 .. some 1.4: fronts that go the wind's way, uneven along and across. */
export const GUST_GLSL = /* glsl */ `
uniform vec2 uGust; // how strong now, how far the gusts have gone
const vec2 WAY = vec2(${WIND[0].toFixed(3)}, ${WIND[1].toFixed(3)});
float gust(vec2 p) {
  float along = dot(p, WAY) - uGust.y, over = dot(p, vec2(-WAY.y, WAY.x));
  float a = sin(along * 0.62 + 1.3 * sin(over * 0.31) + 0.9 * sin(along * 0.17 + over * 0.12));
  return uGust.x * (0.35 + 0.65 * smoothstep(-0.5, 0.95, a));
}
`;
