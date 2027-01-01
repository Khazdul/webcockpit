// The landscape's weather, near and far (notes/lab/map-weather.md). It is
// always there, whatever the switch Weather says. ../index.ts asks it for the
// light to draw with (`step`), gives its programs what glsl.ts wants (`dress`)
// and lets it draw what is in the air (`air`).

import type { GL, Program } from '../../gl';
import type { Light } from '../../light';
import type { Slow } from '../../slow';
import type { Frame } from '../../style';
import type { World } from '../../world';
import { Air, DROPS_FROM, type Ground } from './air';
import { hollowTexture, hollows } from './hollows';
import { WIND, Weather } from './state';
import { type Dark, anyDark, darkSlowly, dimsAt } from '../dim';
import { type Laid, Veil } from './veil';

import { Damp, dampOf } from './glsl';
export { GLINT_GLSL, GLITTER_GLSL, NIGHT_WATER_GLSL, WEATHER_GLSL } from './glsl';
export { VEIL_GLSL } from './veil';

/** The texture unit it takes in the land's programs. */
const UNIT = 9;
const ramp = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** The mist's way, in its noise a second. */
const DRIFT = 0.009;

/** Mist in the hollows: how thick, how high. A fair dawn has a little of its own. */
export function valley(l: Pick<Light, 'foggy' | 'fair' | 'dir' | 'night' | 'outside'>): { thick: number; high: number } {
  // (The sun rises in the east; what stands there at night is the moon.)
  const dawn = ramp(0.55, 0.9, l.dir[0]) * ramp(0.42, 0.24, l.dir[2]) * (1 - ramp(0.55, 0.95, l.night)) * l.fair;
  const thick = Math.max(0.9 * ramp(0, 0.5, l.foggy), 0.42 * dawn);
  return { thick: thick * ramp(0.3, 0.9, l.outside), high: Math.max(l.foggy > 0 ? -0.35 + 1.25 * l.foggy : -9, dawn > 0 ? -0.22 : -9, -0.35) };
}

export class LandWeather {
  private readonly drops: Air;
  private readonly veil: Veil;
  private hollow: WebGLTexture | null = null;
  private seconds = 0;
  private light: Light | null = null;
  private mist = { thick: 0, high: 0 };
  private flash: [number, number, number, number] = [0, 0, 0, 0];
  constructor(private readonly gl: GL, readonly now: Weather = new Weather()) {
    this.drops = new Air(gl);
    this.veil = new Veil(gl);
  }
  *setWorld(o: World): Slow {
    this.clear();
    const data = yield* hollows(o);
    yield;
    this.dark = yield* darkSlowly(o);
    this.hollow = hollowTexture(this.gl, o, data, this.dark);
    this.of = o;
  }
  private of: World | null = null;
  private dark: Dark | null = null;
  /** `uDims` (../dim.ts). */
  private dims = 0;
  private moon: [number, number, number] = [0, 1, 1];
  private last = 0;
  /** Its time goes on, in every picture. */
  private go(f: Frame): void {
    const dt = f.still ? 0 : Math.min(1, Math.max(0, f.time - this.last));
    this.last = f.time;
    this.seconds = f.still ? f.time : this.seconds + dt;
    this.drops.blow(dt, f.light.wind);
    this.veil.blow(dt, f.light.wind);
    this.now.step(f.light, dt, f.still && !f.hop);
  }
  private laid: Laid | null = null;
  /** Before the land is drawn; the light to draw it with. */
  step(f: Frame, light: Light, noise: WebGLTexture, up: number): Light {
    this.go(f);
    this.mist = valley(light);
    const { cam } = f;
    this.dims = this.dark && f.layer === 0 && anyDark(this.of!, this.dark, cam.bounds()) ? dimsAt(cam.scale) * light.outside : 0;
    // Its mirror image is in the upper half of the picture, to the left early in the night and to the right late.
    const [mx, my, mz] = cam.ray(cam.w * (0.5 - 0.3 * light.dir[0]), cam.h * 0.4);
    this.moon = [mx, my, -mz];
    const r = Math.min(120, cam.w / cam.scale);
    const [a, d] = this.now.spot;
    const [x, y] = [cam.x + Math.cos(a) * d * r, cam.y + Math.sin(a) * d * r];
    this.flash = [x, y, 3 + r * 0.22, this.now.flash * light.outside];
    // Thick mist lies in the land here (`inValley`), not before the eye; and a rainy day is grey, not dusk, a wet night not a sack.
    const falls = Math.max(this.now.rain.now, this.now.snow.now);
    // (A storm's sky is lower than a rain's, and colder.)
    const heavy = ramp(0.7, 1, this.now.rain.now) * (1 - light.night);
    const lift = 1 + falls * (0.35 + 0.45 * light.night) - 0.10 * heavy;
    // (A night with snow is grey more than blue.)
    const pale = 0.85 * light.night * Math.max(this.now.snow.now, this.now.lying);
    const grey = (0.3 * light.sky[0] + 0.59 * light.sky[1] + 0.11 * light.sky[2]) * lift;
    const above = light.sky.map((c, i) => c * lift * (1 - pale) + grey * [0.90, 1.0, 1.2][i]! * pale) as [number, number, number];
    const hue = (c: [number, number, number], much: number): [number, number, number] => {
      const g = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
      return [c[0] + (g * 0.92 - c[0]) * much, c[1] + (g - c[1]) * much, c[2] + (g * 1.18 - c[2]) * much];
    };
    this.light = {
      ...light, haze: light.haze - 2.2 * light.foggy,
      sun: hue(light.sun, Math.max(pale, 0.5 * heavy)), sky: hue(above, 0.5 * heavy), ground: [light.ground[0] * lift, light.ground[1] * lift, light.ground[2] * lift],
    };
    const seen = Veil.seen(cam.scale) > 0 && light.outside > 0.5 && (this.now.airy || this.clouds(light) > 0.02);
    this.laid = seen ? this.veil.draw(f, this.light, this.clouds(light), this.now.rain, noise, up, this.seconds, this.flash) : null;
    return this.light;
  }
  /** What VEIL_GLSL wants. */
  lay(p: Program): Program {
    return p.set('uVeilAt', ...(this.laid?.at ?? ([0, 0] as const))).tex('uVeil', UNIT + 1, this.laid?.tex ?? null);
  }
  /** Nothing of WEATHER_GLSL is to be seen on dry land. */
  get none(): boolean {
    return this.damp === Damp.NONE;
  }
  get damp(): Damp {
    const stirs = this.flash[3] >= 0.003 || this.mist.thick >= 0.005;
    return dampOf(this.now.wet * this.light!.outside >= 0.004, this.now.lying >= 0.004, stirs, this.now.ice >= 0.004);
  }
  /** How much snow lies, 0..1. */
  get lying(): number {
    return this.now.lying;
  }
  /** What WEATHER_GLSL wants, for a program of the land's. */
  dress(p: Program): Program {
    const l = this.light!;
    const drift = this.seconds * DRIFT;
    this.lay(p).set('uMoon', ...this.moon).set('uRoad', l.moon * l.night * l.fair * l.outside);
    // (No moon in the water while the sun still gives half its light.)
    p.set('uIce', this.now.ice, 0, 0, 0).set('uWeather', this.now.wet * l.outside, this.now.lying, ramp(0.55, 0.9, l.night) * l.fair * l.outside, this.seconds % 3600).set('uFlash', ...this.flash);
    return p.set('uDims', this.dims).set('uValley', this.mist.thick, this.mist.high, (-WIND[0] * drift) % 1, (-WIND[1] * drift) % 1).tex('uHollow', UNIT, this.hollow);
  }
  /** Ms until the land wants to be drawn again for it. */
  wait(f: Frame): number {
    const mist = this.mist.thick > 0.02 ? (f.cam.scale > 10 ? 1 : 4) * f.beat : Infinity;
    // (Clouds and rain seen from high up: they are drawn with the land.)
    const veil = this.laid && f.light.live ? 2 * f.beat : Infinity;
    return Math.min(this.now.wait, mist, veil);
  }
  /** How much of the sky has clouds, seen from above: none in fair weather. */
  private clouds(l: Readonly<Light>): number {
    return Math.max(ramp(1, 0.6, l.fair) * 0.45 * (1 - l.foggy), 0.75 * this.now.rain.now, 0.55 * this.now.snow.now);
  }
  /** Something is in the air to be drawn (Style.airy). */
  airy(f: Frame): boolean {
    if (f.light.outside < 0.5) return false;
    return this.now.airy && f.cam.scale > DROPS_FROM;
  }
  air(f: Frame, depth: WebGLTexture | null, at: Ground): number {
    // (With the land drawn in this picture `step` has been here.)
    if (f.time !== this.last) this.go(f);
    const light = this.light ?? f.light;
    this.drops.draw(f, light, this.now.rain, this.now.snow, at, depth, this.seconds, this.flash[3]);
    if (!f.light.live) return Infinity;
    return f.beat;
  }
  clear(): void {
    if (this.hollow) this.gl.deleteTexture(this.hollow);
    this.hollow = this.dark = this.of = null;
  }
  dispose(): void {
    this.clear();
    this.drops.dispose();
    this.veil.dispose();
  }
}
