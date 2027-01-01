// The air that lies over the land (draw.ts, scenes.ts): each depth paler and nearer to the haze's own colour the
// farther off, the mist between them that slowly thickens and thins, the light that falls through it, the
// lamps, the smoke, the water that carries all of it broken. The sky's own light in everything: so day, dusk, night, rain and snow need nothing of their own.

import { type Draw } from '../../pass';
import { Program, Quads, type Target, full } from '../../gl';
import { type Rgb, type SkyState, mix3, times } from '../../state';
import { clamp, lerp, sst } from '../../../../../src/weather/worker/env';
import { Land, landProgram } from './draw';
import { elven, field, foul, heights, shire } from './places';
import { type Hearth, type Made, SHORE, town, water, wood } from './scenes';

/** The first row of a land's picture, part of the height. */
const TOP = 0.6;

const AIR = `
uniform sampler2D uLand;
uniform vec4 uK;            // all of it, the lamps, snow that lies, how much more air there is than on a clear day
uniform vec4 uAt;           // the picture's first y and its height, px; where the haze begins, and where it is all there
uniform vec4 uMove;         // how far boughs sway, px; the shafts, their slant; how strongly it hazes over the sky
uniform vec4 uWet;          // is it a water; where that begins, px; where the light stands over it (x), how much it shines
uniform float uAwake;       // its lamps all burn the whole night (1)
uniform vec4 uPale;         // a second colour in its light, for what looks up most (silver trunks, white stone among gold); whether there is one
uniform vec2 uBare;         // how little snow lies on what is palest in it (0: as on all else), and how pale that is
uniform float uGrass;        // how much the wind goes over the grass in waves of light
uniform vec3 uFar, uNear, uLit, uLamp, uShaft, uDeep, uSnow;
uniform vec4 uMoon;         // w: how much of it comes down to the ground
vec4 land(vec2 p) { return p.y < uAt.x ? vec4(0.0) : textureLod(uLand, vec2(p.x / uSize.x, (p.y - uAt.x) / uAt.y), 0.0); }
void main() {
  vec2 p = P; float u = uSize.y / 1440.0;
  vec4 l = land(p); float sheen = 0.0, waves = 0.0;
  if (uWet.x > 0.5 && l.b > 0.01) {
    // How far off the water is that one sees here: its waves lie closer the farther off.
    float down = max(p.y - uWet.y, 0.0) / u, way = log(down + 12.0), z = 1.0 / sqrt(down + 12.0), x = (p.x - uSize.x * 0.7) / u * z;
    float a = noise(vec2(x * 0.0230 + uTime * 0.0021, way * 1.90 + uTime * 0.0060)).r - 0.5, b = noise(vec2(x * 0.0340 - uTime * 0.0026, way * 3.30 + uTime * 0.0085 + 0.4)).g - 0.5;
    float c = noise(vec2(x * 0.0042 - uTime * 0.0007, way * 0.22 + uTime * 0.0009)).r;
    float open = smoothstep(4.0, 60.0, down);
    waves = (a + b) * open;
    // Where a breath of wind goes over it, it is rougher and takes more of the sky.
    float rough = smoothstep(0.35, 0.75, c);
    vec4 m = land(p + vec2(waves * 3.0, waves * (4.0 + down * 0.16) * (0.5 + 0.9 * rough)) * u * l.b);
    l = mix(l, m, smoothstep(0.90, 0.99, m.b) * smoothstep(0.90, 0.99, l.b));
    l.r = clamp(l.r + l.b * (waves * (0.10 + 0.22 * rough) + (rough - 0.5) * 0.10 * open), 0.0, l.a);
    float v = (p.x - uWet.z) / (uSize.y * (0.12 + 0.0007 * down));
    sheen = l.b * exp(-v * v) * smoothstep(0.12, 0.40, waves) * (0.4 + 0.6 * rough) * open * smoothstep(330.0, 40.0, down);
  } else if (uMove.x > 0.0 && l.a > 0.01 && l.b < 0.02) {
    // (Every top by itself: what stands next to it is at another place in its swing.)
    float s = (noise(vec2(p.x / u * 0.0011 + uTime * 0.0100, p.y / u * 0.0007)).r - 0.5) * 1.2 + noise(vec2(p.x / u * 0.0046 + 0.2 * sin(uTime * 0.05), uTime * 0.0230)).g - 0.5;
    l = land(p + vec2(s * uMove.x * pow(max(1.0 - l.r / l.a, 0.0), 1.5) * sat((uSize.y - 30.0 * u - p.y) / (uSize.y * 0.20)), 0.0));
  }
  if (uGrass > 0.0) {
    // The grass lies over and rises again, wave after wave.
    float x = p.x / u, y = p.y / u, g = noise(vec2(x * 0.00062 - y * 0.0003 + uTime * 0.0032, y * 0.0017 + uTime * 0.0011)).r * 0.7 + noise(vec2(x * 0.0021 - y * 0.0012 + uTime * 0.0050, y * 0.0052)).g * 0.3;
    l.g *= 1.0 + uGrass * (1.8 * smoothstep(0.40, 0.66, g) - 0.7);
  }
  // The mist lives: very slowly, a little.
  float mist = noise(vec2(p.x / u * 0.00031 + uTime * 0.0007, p.y / u * 0.00090 - uTime * 0.0004)).r - 0.5;
  float a = l.a, air = l.r / max(a, 1e-3);
  air = clamp(mix(air, 1.0, uK.w * smoothstep(0.0, 0.5, air)) + mist * 0.30 * air * (1.0 - air) * 4.0 * 0.5, 0.0, 1.0);
  // (By a water where somebody lives all that has a b over the far shore is a lamp.)
  float home = uWet.x > 1.5 ? step(p.y, uWet.y - 2.5 * uSize.y / 1440.0) : 0.0, w = min(uWet.x, 1.0) * (1.0 - home) * sat(l.b / max(a, 1e-3));
  vec3 far = uFar * (1.0 + 0.16 * mist);
  // The light falls through the mist, not on what stands before it: in shafts that are gone before they come to any ground.
  if (uMove.y > 0.0) {
    float s = (p.x + (p.y - uAt.x) * uMove.z) / u;
    float ray = smoothstep(0.35, 0.85, noise(vec2(s * 0.00040 + uTime * 0.0004, 0.21)).r) * 0.7 + smoothstep(0.45, 0.85, noise(vec2(s * 0.0012 - uTime * 0.0005, 0.63)).g) * 0.4;
    far += uShaft * uMove.y * ray * smoothstep(uAt.z, uAt.w, p.y) * smoothstep(uSize.y * 0.93, uSize.y * 0.74, p.y);
  }
  // Where the mist ends the sky has its own dark, and the land with it: nothing far off is ever lighter than what is behind it.
  float over = pow(smoothstep(uAt.z, uAt.w, p.y), 1.5); vec3 lit_ = far; far *= mix(0.10, 1.0, over); over *= uMove.w;
  vec4 c = vec4(lit_ * over, over);
  vec3 body = mix(mix(uNear, uDeep, w), far, air) + mix(uLit, uPale.rgb, uPale.w * smoothstep(0.80, 0.90, l.g / max(a, 1e-3))) * (l.g / max(a, 1e-3)) * (1.0 - air) * (1.0 - w);
  // (The moon on what stands far off and high, not on the edges of what is near.)
  float up_ = l.g / max(a, 1e-3);
  body += uMoon.rgb * up_ * smoothstep(0.24, 0.45, air) * (1.0 - air) * mix(1.0, uMoon.w, smoothstep(uAt.z, uAt.w, p.y));
  // (Snow on a roof is a little lighter than on the ground behind it, or the house has none.)
  body = mix(body, mix(uSnow * mix(0.86, 1.22, smoothstep(0.25, 0.75, up_)), far, air * 0.8), (1.0 - w) * uK.z * smoothstep(0.12, 0.55, up_) * (1.0 - uBare.x * smoothstep(uBare.y, uBare.y + 0.10, up_)));
  body += uShaft * sheen * uWet.w;
  c = c * (1.0 - a) + vec4(body, 1.0) * a;
  if (uWet.x < 0.5) {
    // (Somebody goes to bed, somebody rises: a house at a time.)
    float up = max(uAwake, smoothstep(0.30, 0.46, noise(vec2(p.x / u * 0.0011, p.y / u * 0.0009 + uTime * 0.00035)).r));
    c.rgb += uLamp * uK.y * l.b * (0.25 + 0.75 * up);
  }
  if (uWet.x > 1.5) {
    // Its lamps, and what the water has of them, drawn out and broken by the waves.
    float u = uSize.y / 1440.0, down = p.y - uWet.y - 17.0 * u, in_ = 0.0;
    if (down > 0.0) for (int i = 0; i < 3; i++) { vec2 at = vec2(p.x + waves * 26.0 * u, uWet.y + 17.0 * u - down * (0.62 + 0.16 * float(i))); in_ += land(at).b * step(at.y, uWet.y); }
    c.rgb += uLamp * uK.y * (home * l.b + in_ * 0.13 * w * sat(0.5 + waves * 2.4));
  }
  o = dithered(c * uK.x);
}`;

const SMOKE_V = `
layout(location=0) in vec4 aAt;     // x, y of the chimney, how high it is seen, its width there
layout(location=1) in vec4 aHow;    // lean (px at the top), seed, how much, how far it has risen
out vec2 q; flat out vec4 vAt, vHow;
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1); vAt = aAt; vHow = aHow;
  float room = aAt.w * 1.6 + aAt.z * 0.22;
  q = vec2(mix(min(aHow.x, 0.0) - room, max(aHow.x, 0.0) + room, c.x), c.y * aAt.z);
  gl_Position = vec4((aAt.xy + vec2(q.x, -q.y)) / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
const SMOKE = `
uniform vec4 uK; uniform vec3 uCol, uGlow;
in vec2 q; flat in vec4 vAt, vHow;
void main() {
  float t = q.y / vAt.z, s = vHow.y * 17.0;
  // It goes straight up while it is warm, and then as the air does; what has left the chimney later follows after.
  float way = t * 0.55 - vHow.w;
  float mid = vHow.x * pow(t, 1.7) + (noise(vec2(way * 0.55, s)).r - 0.5) * vAt.z * 0.34 * t + (noise(vec2(way * 1.7, s + 0.37)).g - 0.5) * vAt.w * 0.9 * sqrt(t);
  float w = vAt.w * (0.10 + 0.90 * pow(t, 0.75)), x = (q.x - mid) / w;
  float thick = exp(-x * x * 2.2) * (0.45 + 1.1 * noise(vec2(x * 0.045 + s * 1.3, way * 1.15)).g);
  thick *= smoothstep(0.0, 0.10, t) * pow(1.0 - t, 1.5) * vHow.z / (0.85 + 0.9 * t);
  if (thick < 0.002) { o = vec4(0.0); return; }
  vec4 c = vec4(uCol + uGlow * exp(-t * 7.0), 1.0) * sat(thick);
  o = dithered(c * uK.x);
}`;

/** So long snow takes to lie on roofs and boughs, and to go from them, s. */
const LIES_S = 45, THAWS_S = 70;

/** What makes a land of the pictures above. Colours are parts of the haze's (`tint`) and of what stands near (`near`). */
export interface Look {
  make: (W: number, H: number) => Made;
  /** The first row of its picture, part of the height (0.6). */
  top?: number;
  /** What stands higher than its haze: [from, to] px, drawn over all the height. */
  above?: (W: number, H: number) => [number, number][];
  /** Where the haze begins and where it is all there, parts of the height; how much it covers. */
  from: number;
  /** The same by night: higher where a mountain is to stand out against the dark. */
  nightly?: number;
  to: number;
  haze: number;
  /** By day; by night all lands have the night's own colour, with half of it. */
  tint: Rgb;
  near?: Rgb;
  /** The colour in the light of what is palest in it, where that is not the land's own: silver trunks among gold. */
  pale?: Rgb;
  /** How little snow lies on what is palest in it (0: as on all else, 1: none): a wall's face, a cut bank, petals. */
  bare?: number;
  /** What counts as that (0.80): the rim of a cave has its fire's warmth, and from a willow's withies snow slides. */
  bareFrom?: number;
  sway?: number;
  /** Shafts of light in the mist, by night and by day. */
  shafts?: readonly [number, number];
  /** Its lamps all burn the whole night: for a house so large that the sleep of a village would lie as a stain over its windows. */
  awake?: boolean;
  /** It lies under a roof of rock: its lamps burn by day too, so much. */
  under?: number;
  /** How bright its lamps are, and their colour. */
  lamps?: number;
  lamp?: Rgb;
  /** Its fires are never still. */
  flicker?: boolean;
  /** Which of its chimneys smoke (part of them), how much, how dark. */
  smoke?: readonly [number, number, number];
  /** Waves of light that the wind draws over the grass (0). */
  wind?: number;
  water?: boolean;
  /** By night: how much of its mist is left, and how much the moon lights of what looks up (0). */
  night?: readonly [number, number];
  /** How much of that moonlight comes down to where the haze is thick (1): the feet of firs in the mist are not to be lighter than their tops. */
  moonLow?: number;
  /** Snow that always lies on what is high. */
  snow?: number;
}
const LAMP: Rgb = [1, 0.58, 0.24];
/** All the lands. Another one: a row here and in ground.ts. */
export const LANDS = {
  water: { make: water, from: 0.62, to: 0.80, haze: 0.90, tint: [0.90, 1.0, 1.04], sway: 3, water: true },
  field: { make: field, from: 0.62, to: 0.82, haze: 0.88, tint: [1.02, 1.05, 0.80], near: [0.95, 1.06, 0.70], sway: 5 },
  heights: { make: heights, top: 0.42, from: 0.50, nightly: 0.43, to: 0.80, haze: 0.88, tint: [0.96, 0.98, 1.08], sway: 4, snow: 0.55, night: [0.55, 1] },
  wood: { make: wood, top: 0.5, from: 0.60, to: 0.79, haze: 0.90, tint: [0.90, 1.08, 0.86], near: [0.86, 1.12, 0.74], sway: 7, shafts: [0.35, 0.60] },
  town: { make: town, from: 0.64, to: 0.83, haze: 0.90, tint: [1.12, 1.0, 0.86], near: [1.15, 1.0, 0.80], sway: 3, lamps: 0.8, lamp: LAMP, smoke: [0.17, 0.32, 0] },
  shire: { make: shire, from: 0.64, to: 0.83, haze: 0.88, tint: [1.02, 1.08, 0.78], near: [0.95, 1.12, 0.66], sway: 4, lamps: 0.85, lamp: [1, 0.64, 0.28], smoke: [0.6, 0.30, 0] },
  elven: { make: elven, from: 0.60, to: 0.81, haze: 0.90, tint: [0.98, 1.05, 0.98], near: [0.92, 1.04, 0.92], sway: 4, lamps: 0.75, lamp: [0.90, 0.88, 0.70], shafts: [0.5, 0.45] },
  foul: { make: foul, from: 0.63, to: 0.83, haze: 0.92, tint: [1.10, 0.94, 0.76], near: [1.2, 0.95, 0.75], sway: 2, lamps: 0.95, lamp: [1, 0.36, 0.12], flicker: true, smoke: [0.5, 0.42, 0.75] },
} satisfies Record<string, Look>;
export type LandName = keyof typeof LANDS;

/** The colours of a land just now: its haze, what stands near, what the light adds, its lamps. */
export interface Lit {
  far: Rgb;
  near: Rgb;
  lit: Rgb;
  lamp: Rgb;
}

export class Air {
  private readonly prog = new Program('air over the land', AIR, undefined, ['uLand']);
  private readonly smoke = new Program('smoke', SMOKE, SMOKE_V);
  private readonly quads = new Quads([4, 4], 24);
  /** The program that draws the lands' pictures: the zones' too (zoned.ts). */
  readonly made = landProgram();
  private readonly hearths: Partial<Record<LandName, Hearth[]>> = {};
  private readonly lands = Object.fromEntries(
    (Object.entries(LANDS) as [LandName, Look][]).map(([name, l]) => [
      name,
      new Land(this.made, name, l.top ?? TOP, (W, H) => {
        const m = l.make(W, H);
        this.hearths[name] = m.hearths ?? [];
        return m.things;
      }),
    ]),
  ) as Record<LandName, Land>;
  private lies = 0;
  private lean = 0;
  /** All is to be there at once: at the start and at a jump. */
  private atOnce = true;

  jump(s: SkyState): void {
    this.lies = s.mix.snow > 0.5 ? 1 : 0;
    this.atOnce = true;
  }
  step(s: SkyState, dt: number): void {
    const snow = s.mix.snow;
    // (It lies when it has snowed a while already: at the sky's own start.)
    if (s.T < 0.2 && s.settled.weather === '*') this.lies = 1;
    this.lies = clamp(this.lies + dt * (snow > 0.2 || s.settled.weather === '*' ? snow / LIES_S : -1 / THAWS_S), 0, 1);
    for (const l of Object.values(this.lands)) l.step(dt);
    this.lean += (clamp(s.wind.v / 90, -1.6, 1.6) - this.lean) * (1 - Math.exp(-dt / 2.4));
  }

  /** The lands there is none of now: each comes back as if new. */
  rest(much: Partial<Record<LandName, number>>): void {
    for (const name of Object.keys(LANDS) as LandName[]) if ((much[name] ?? 0) < 0.004) this.lands[name].rest();
  }
  /** All that was to be there at once is. */
  done(): void {
    this.atOnce = false;
  }
  /** `k` of a land, over all the window (place.ts lays it where it is to be). */
  land(d: Draw, name: LandName, k: number): void {
    const land = this.lands[name], pic = land.picture(d, this.atOnce);
    if (!pic) return;
    if (this.atOnce) land.seen = 1;
    this.one(d, land, pic, LANDS[name], this.hearths[name] ?? [], k);
  }

  /** `k` of any land's picture as the light and the air have it now; gives the colours, for what goes about in it. */
  one(d: Draw, land: Land, pic: Target, l: Omit<Look, 'make'>, hearths: readonly Hearth[], k: number): Lit {
    const { s } = d;
    const { W, H } = s.geom;
    k *= sst(0, 1, land.seen);
    const dusk = s.turn?.palette ?? 0, night = 1 - s.day, wet = Math.max(s.mix.rain, s.mix.snow * 0.8, s.mix.heavy), moonlight = s.moon.show * s.moon.phase;
    const by = (c: Rgb, t: Rgb): Rgb => {
      const m = mix3([1, 1, 1], t, (1 - 0.5 * night) * (1 - 0.65 * s.mix.snow));
      return [c[0] * m[0], c[1] * m[1], c[2] * m[2]];
    };
    // What the farthest land goes over into: the sky's light at its foot.
    let far = mix3(times(s.ambient, l.water || l.shafts ? 0.44 : 0.38), mix3([0.140, 0.180, 0.228], [0.160, 0.182, 0.206], s.grey), s.day);
    far = times(far, lerp(1, Math.min(1, s.out), s.day) * (1 - 0.6 * s.spell * s.day));
    // (In a sunrise and a sunset the last of its red lies in the haze, cooled.)
    far = by(mix3(far, mix3([0.225, 0.155, 0.190], times(s.sun.color, 0.23), 0.35), dusk * 0.8), l.tint);
    const lamp = l.lamp ?? LAMP;
    if (l.lamps) far = mix3(far, times(lamp, 0.10), night * 0.20);
    far = times(far, lerp(1, l.night?.[0] ?? 1, night));
    const near = by(times(s.ambient, lerp(0.05, 0.042, s.day)), l.near ?? l.tint);
    // (Few lamps by day; more under a dark cloud.)
    const lamps = Math.min(1, Math.max(l.under ?? 0, 0.03 + night * 0.95 + dusk * 0.5 + s.grey * 0.22)) * (l.lamps ?? 0) * (l.flicker ? 0.90 + 0.06 * Math.sin(s.T * 5.1) + 0.04 * Math.sin(s.T * 8.3 + 1) : 1);
    const [y, h] = land.part(H), from = lerp(l.from, l.nightly ?? l.from, night);
    d.blend('over');
    const uLit = by(mix3(times(s.ambient, 0.115), times(s.light.color, 0.15), 0.5 * s.light.k), l.near ?? l.tint);
    // (White at sunset is rose, as the sky is: with the sun's whole orange on it a swan is made of clay.)
    const [r, g, b] = s.light.color, y_ = 0.3 * r + 0.59 * g + 0.11 * b;
    const pale = l.pale && by(mix3(times(s.ambient, 0.115), times(mix3(s.light.color, [y_ * 1.10, y_ * 0.96, y_ * 1.02], 0.75 * dusk), 0.15), 0.5 * s.light.k), l.pale);
    this.prog.use(d, {
      uPale: pale ? [...pale, 1] : [0, 0, 0, 0],
      uK: [k, lamps, Math.max(sst(0, 1, this.lies), (l.snow ?? 0) * (1 - 0.45 * night)), 0.42 * wet], uAt: [y, h, H * from, H * l.to],
      uMove: [(l.sway ?? 0) * (1 + 2.0 * Math.abs(this.lean)) * (H / 1440), l.shafts ? lerp(l.shafts[0], l.shafts[1], s.day) : 0, s.light.x > W * 0.6 ? 0.55 : -0.55, l.haze],
      uWet: [l.water ? (l.lamps ? 2 : 1) : 0, H * SHORE, clamp(s.light.x, W * 0.55, W * 1.05), 0.55 * s.light.k + 0.9 * moonlight],
      uAwake: l.awake ? 1 : 0, uBare: [l.bare ?? 0, l.bareFrom ?? 0.8], uGrass: (l.wind ?? 0) * (1 - 0.7 * s.mix.snow), uFar: far, uNear: near, uLit, uMoon: [...times([0.20, 0.23, 0.30], night * (l.night?.[1] ?? 0) * (0.35 + 0.65 * moonlight)), l.moonLow ?? 1], uLamp: lamp,
      uShaft: times(mix3(s.light.color, [0.75, 0.85, 1], 0.55), 0.22 * s.light.k), uDeep: by(times(s.ambient, 0.07), l.tint), uSnow: times(s.air, lerp(0.26, 0.40, s.day)),
    }, [pic.tex]);
    const low = Math.floor(H * from);
    full(d.to, [0, low, W, H]);
    for (const [a, b] of l.above?.(W, H) ?? []) full(d.to, [a, y, b - a, low - y]);
    if (l.smoke) this.smokes(d, k, hearths, l.smoke, far, times(lamp, 0.10 * night));
    return { far, near, lit: uLit, lamp: times(lamp, lamps) };
  }

  /** Every chimney's own: when somebody has laid wood on, how fast it draws, how the wind takes it. */
  private smokes(d: Draw, k: number, hearths: readonly Hearth[], [share, much, dark]: readonly [number, number, number], far: Rgb, glow: Rgb): void {
    const { s } = d;
    const q = this.quads, wet = Math.max(s.mix.rain, s.mix.snow);
    q.clear();
    for (const h of hearths) {
      // (Those far off would only be a haze.)
      if ((h.seed * 7.31) % 1 > share || h.air > 0.4 || h.x < s.geom.W * 0.3) continue;
      const n = h.seed * 97, pace = 0.055 + 0.045 * ((h.seed * 13.7) % 1);
      const fire = 0.55 + 0.45 * Math.sin(s.T * (0.021 + 0.013 * ((h.seed * 5.1) % 1)) + n) * Math.sin(s.T * 0.0137 + n * 2.3);
      const high = h.size * (1.0 + 0.9 * ((h.seed * 3.3) % 1)) * (1 - 0.35 * wet);
      const lean = high * (this.lean * (0.55 + 0.35 * ((h.seed * 23.9) % 1)) + 0.10 * Math.sin(s.T * 0.13 + n * 1.7) + 0.07 * Math.sin(s.T * 0.23 + n * 3.1));
      q.push(h.x, h.y, high, h.size * 0.20, lean, h.seed * 0.93 + 0.03, much * fire * (1 - 0.5 * h.air), (s.T * pace) % 512);
    }
    if (!q.n) return;
    d.blend('over');
    this.smoke.use(d, { uK: [k, 0, 0, 0], uCol: times(mix3(far, [0.30, 0.31, 0.32], 0.30 * s.day), lerp(1.12, 0.45, dark)), uGlow: glow });
    q.draw();
  }
}
