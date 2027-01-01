// The sky itself: its colours through the day, the warm bands of a sunrise and
// a sunset, the stars and the Milky Way, the moon in its phase.

import { type Draw, type Pass, SLOW, STILL } from '../pass';
import { Program, Quads, type Target, free, full, target } from '../gl';
import { SOFT } from '../glsl';
import { type Rgb, type SkyState, mix3, times } from '../state';
import { clamp, lerp, sst } from '../../../../src/weather/worker/env';

const SKY = `
uniform vec3 uTop, uMid, uLow;      // the plain sky: overhead, halfway, where it fades out
uniform vec3 uBands[4];             // a sunrise or sunset: at the horizon, over it, the violet, the blue above
uniform vec4 uTurn;                 // its strength, where its horizon is (px), the red dusk, how far it is
uniform vec2 uSun;
uniform vec4 uGlow;                 // the light's haze: colour, strength
uniform vec3 uShape;                // how far down it reaches (px), how much of a day it is, all of it (0 to 1)
uniform float uKeep;                // how wholly it gives way to the text: by night a little of it goes on behind that
uniform float uGrey;
void main() {
  vec2 p = P;
  float v = p.y / uShape.x;
  // (Never quite even, as air is; and still: the day's sky is drawn so seldom that what moved in it would jump.)
  float air = noise(p * vec2(0.00022, 0.0005)).r - 0.5;
  v += air * 0.10;
  float night = pow(1.0 - smoothstep(0.0, 1.0, v), 1.25), day = 1.0 - smoothstep(0.10, 1.0, v);
  float a = mix(night, day, uShape.y);
  vec3 c = mix(uTop, uMid, smoothstep(0.0, 0.55, v));
  c = mix(c, uLow, smoothstep(0.45, 1.0, v));
  vec2 to = p - uSun;
  float far = length(to * vec2(1.0, 1.25)) / uSize.x;
  if (uTurn.x > 0.001) {
    // The bands lie along the horizon and rise towards the sun; far from it they are lower, paler, more violet.
    float up = (uTurn.y - p.y) / uTurn.y;
    float lift = mix(0.85, 1.55, exp(-far * far * 3.5)) * (1.0 + air * 0.5);
    float e = up / lift;
    vec3 w = mix(uBands[0], uBands[1], smoothstep(-0.05, 0.22, e));
    w = mix(w, uBands[2], smoothstep(0.16, 0.48, e));
    w = mix(w, uBands[3], smoothstep(0.42, 0.95, e));
    float warm = exp(-far * 1.9);
    w = mix(mix(w, uBands[2], 0.26 * smoothstep(0.35, 1.1, far)), w * 1.15, warm);
    // Low down it goes over into plum before it fades: an orange that is only made darker is a brown.
    w = mix(w, vec3(0.38, 0.20, 0.38) * (0.30 + 1.0 * luma(w)), 0.85 * smoothstep(0.28, 0.85, p.y / uTurn.y));
    // It fades out below the horizon, as the day's sky does.
    float down = 1.0 - smoothstep(0.62, 1.12, p.y / uTurn.y);
    float wa = down * mix(0.74, 1.0, warm);
    c = mix(c, w, uTurn.x); a = mix(a, wa, uTurn.x);
    float red = uTurn.z * exp(-pow(length(to * vec2(0.8, 1.6)) / (0.42 * uSize.x), 2.0));
    c = mix(c, vec3(0.98, 0.33, 0.15), red * 0.55); a = max(a, red * 0.5);
  }
  float d = length(to) / uSize.x;
  float haze = uGlow.w * (0.55 * exp(-d * 7.0) + 0.45 * exp(-d * 2.6)) * (1.0 - smoothstep(0.7, 1.0, p.y / (uSize.y * 0.86)));
  vec3 rgb = c * a + uGlow.rgb * haze;
  float k = mix(0.35 * (1.0 - uClear) * (1.0 - uKeep), 1.0, shown(p)) * uShape.z;
  o = dithered(vec4(rgb * k, sat(max(a, haze) * k)));
}`;


// The stars and the Milky Way turn round a point of the sky, as slowly as one just sees it: in a night a little more than
// a tenth of a turn's half. Both lie on a sheet larger than the window (`uSheet`: its place and size, px).
const TURN = `
uniform vec3 uTurn;    // the point (px), the angle
vec2 turned(vec2 p, float a) { vec2 v = p - uTurn.xy; float c = cos(a), s = sin(a); return uTurn.xy + vec2(c * v.x - s * v.y, s * v.x + c * v.y); }`;
// The Milky Way, made once for a size: a band of dust and light from the middle of the top down to the right.
const MILK = `
uniform vec4 uSheet;
void main() {
  vec2 q = (uSheet.xy + P / uSize * uSheet.zw) / uSize.y;
  float W = uSize.x / uSize.y;
  vec2 a = vec2(W * 0.50, -0.12), b = vec2(W * 1.02, 0.86), dir = normalize(b - a);
  vec2 r = q - a; float along = dot(r, dir), across = dot(r, vec2(-dir.y, dir.x));
  float warp = (noise(vec2(along * 0.35, across * 0.3)).r - 0.5) * 0.20;
  float x = across + warp;
  float wide = 0.115 + 0.05 * noise(vec2(along * 0.22, 0.3)).g;
  float body = exp(-x * x / (wide * wide));
  float fine = noise(vec2(along, across) * 0.85).r, more = noise(vec2(along, across) * 2.3 + 0.37).g;
  float dust = smoothstep(0.42, 0.75, noise(vec2(along * 0.55, across * 1.25) + 0.21).b * 0.75 + fine * 0.35) * exp(-x * x / (wide * wide * 0.22));
  float l = body * (0.32 + 0.9 * fine * fine + 0.35 * more) * (1.0 - 0.82 * dust);
  float core = exp(-pow((along - 0.55) / 0.42, 2.0));
  vec3 c = mix(vec3(0.42, 0.50, 0.78), vec3(0.86, 0.74, 0.66), sat(core * body * 1.1 - 0.15));
  o = vec4(c * l * (0.55 + 0.75 * core), l);
}`;
const MILK_SHOW = `${SOFT}${TURN}
uniform vec4 uSheet;
uniform sampler2D uMilk;
uniform float uK;
void main() {
  vec2 at = (turned(P, -uTurn.z) - uSheet.xy) / uSheet.zw, m = min(at, 1.0 - at);
  vec3 c = soft(uMilk, at).rgb * uK * held(P) * smoothstep(0.35, 0.62, P.x / uSize.x) * smoothstep(0.0, 0.06, min(m.x, m.y));
  o = dithered(vec4(c, luma(c) * 0.5)); }`;

const STAR_V = `${TURN}
layout(location=0) in vec4 aStar;   // x, y, size, brightness
layout(location=1) in vec3 aLife;   // phase, pace, warmth
out vec2 q; flat out vec4 c; flat out float big;
uniform float uK;
uniform vec3 uOver;   // the moon: no star before it
void main() {
  vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0, at = turned(aStar.xy, uTurn.z);
  // (Never so small that it goes on and off from dot to dot on its way.)
  float z = max(aStar.z, 0.92 / uScale), r = max(z * 3.0, 1.6 / uScale);
  float t = uTime * aLife.y + aLife.x;
  // Low in the sky they twinkle more.
  float deep = mix(0.16, 0.5, sat(at.y / uSize.y * 1.4));
  float w = 1.0 - deep * (0.5 + 0.5 * sin(t)) * (0.5 + 0.5 * sin(t * 2.71 + aLife.x * 3.0));
  float low = at.y / uSize.y / mix(0.55, 0.92, smoothstep(0.45, 0.95, at.x / uSize.x));
  float a = aStar.w * w * uK * held(at) * mix(1.0, aStar.z / z, 0.7) * (1.0 - 0.5 * smoothstep(0.5, 1.0, low)) * (1.0 - smoothstep(0.92, 1.06, low));
  vec3 h = mix(vec3(0.74, 0.84, 1.0), vec3(1.0, 0.83, 0.64), aLife.z);
  h = mix(h, h * vec3(1.0 + 0.25 * sin(t * 3.1), 1.0, 1.0 + 0.25 * cos(t * 3.7)), deep * step(1.0, aStar.z));
  c = vec4(h * a, a);
  big = step(1.0, aStar.z);
  q = k * r / z;
  vec2 p = at + k * r;
  if (distance(at, uOver.xy) < uOver.z) p = vec2(-99.0);
  gl_Position = vec4(p / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
const STAR = `
in vec2 q; flat in vec4 c; flat in float big;
void main() {
  float d2 = dot(q, q);
  float s = exp(-d2 * 2.6) + big * (0.16 * exp(-d2 * 0.5) + 0.35 * (exp(-abs(q.x) * 5.0) * exp(-q.y * q.y * 14.0) + exp(-abs(q.y) * 5.0) * exp(-q.x * q.x * 14.0)) * exp(-d2 * 0.22));
  o = vec4(c.rgb * s, c.a * s * 0.6);
}`;

// The moon's face, made once for a phase and a size and only laid in place after that: worked out anew at each step
// of its way, craters of a pixel or two along the edge of the light went on and off.
// r: what the sun lights, g: how bright the ground is (for the earth's light on the dark side).
const FACE = `
uniform vec2 uFace;   // the moon's radius (px), its phase
vec2 face(vec2 p) {
  float r = length(p); if (r > 0.995) { p *= 0.995 / r; r = 0.995; }
  vec3 n = vec3(p, sqrt(1.0 - r * r));
  float ca = 1.0 - 2.0 * uFace.y, sa = sqrt(max(0.0, 1.0 - ca * ca));
  vec3 sun = vec3(sa, 0.0, -ca);
  // The seas, the high lands, the craters with their rims.
  vec2 m = mat2(0.8, 0.6, -0.6, 0.8) * p / (0.55 + 0.45 * n.z);
  float warp = noise(m * 0.20 + 0.4).r - 0.5;
  float sea = smoothstep(0.50, 0.64, noise(m * 0.115 + warp * 0.10 + vec2(0.18, 0.52)).r * 0.75 + noise(m * 0.3 + 0.7).g * 0.25);
  float bump = 0.0, bright = 0.0;
  vec2 to = mat2(0.8, 0.6, -0.6, 0.8) * vec2(-1.0, 0.0);
  for (int i = 0; i < 3; i++) {
    float f = 3.2 * pow(1.9, float(i)); vec2 g = m * f + float(i) * 7.3, id = floor(g);
    for (int k = 0; k < 9; k++) {
      vec2 cc = id + vec2(k % 3 - 1, k / 3 - 1), h = hash2(cc + 11.0); float rad = 0.12 + 0.30 * h.x * h.y;
      // (None is a ring: old ones are worn on one side, and no wall is even.)
      vec2 e = g - cc - 0.2 - 0.6 * h; float worn = noise(e * 0.55 / f + h * 3.7).r;
      float q = length(e * vec2(0.86 + 0.28 * h.y, 1.0)) / rad * (0.72 + 0.56 * worn);
      if (q > 1.4 || h.x < 0.45) continue;
      // Down into the bowl, up over the rim and away: the slope there. A crater of a pixel or two has none, only its brightness.
      float big = smoothstep(2.5, 7.0, rad / f * uFace.x), slope = smoothstep(0.35, 0.8, q) * smoothstep(1.02, 0.86, q) - 0.45 * smoothstep(0.96, 1.08, q) * smoothstep(1.4, 1.1, q);
      bump += big * slope * dot(e / rad, to);
      bright += (0.085 * smoothstep(0.42, 0.66, worn) * smoothstep(0.75, 1.0, q) * smoothstep(1.4, 1.0, q) - 0.055 * (1.0 - smoothstep(0.6, 0.9, q))) * mix(0.5, 1.0, big) / (1.0 + float(i));
    }
  }
  float ray = 0.12 * exp(-length(m - vec2(0.18, 0.62)) * 3.0) * (0.6 + 0.8 * noise(m * 0.9).b);
  float albedo = 0.94 - 0.34 * sea + bright + ray + (noise(m * 1.7).r - 0.5) * 0.12;
  // Near the edge of the light the ground's own ups and downs show; the edge is a soft one, for the sun is no point.
  float d0 = dot(n, sun), rough = (noise(m * 1.5 + 0.2).r - 0.5) * 0.11;
  float d = d0 + (bump * 0.34 * sa + rough) * smoothstep(0.62, 0.05, abs(d0));
  float lit = smoothstep(-0.04, 0.17, d) * (0.55 + 0.45 * sqrt(sat(d))) * mix(0.72, 1.0, sqrt(n.z));
  return vec2(albedo * lit, albedo) * 0.8;
}
void main() {
  vec2 s = vec2(0.0);
  for (int k = 0; k < 9; k++) s += face((P + (vec2(k % 3, k / 3) - 1.0) / 3.0 / uScale) / uFace.x - 1.04);
  o = vec4(s / 9.0, 0.0, 1.0);
}`;
/** Its light all the time: a little quieter than it could be, for the game's words may come before it at any moment and it is not to dim and light up with them. (Behind the panes it is as it was: their glass dims it.) */
const QUIET = 0.53;
const MOON = `
uniform vec4 uMoon;   // x, y, r, phase
uniform vec4 uShow;   // by night, by day, how bright all of it is where the game's words are, the clouds' share
uniform sampler2D uDisc;
void main() {
  vec2 p = (P - uMoon.xy) / uMoon.z;
  float r = length(p);
  // Its light in the air: near and wide, more the fuller it is.
  float full_ = 0.22 + 0.78 * uMoon.w;
  float halo = 0.34 * exp(-max(r - 1.0, 0.0) * 1.7) + 0.13 * exp(-max(r - 1.0, 0.0) * 0.42) + 0.035 * exp(-max(r - 1.0, 0.0) * 0.12);
  float ring = 0.012 * exp(-pow((r - 6.2) / 0.55, 2.0));
  vec3 rgb = (vec3(0.50, 0.62, 0.95) * halo + vec3(0.75, 0.7, 0.62) * ring) * full_ * uShow.x * mix(1.0, 0.45, uShow.w);
  float a = luma(rgb) * 0.5;
  float cover = sat((1.0 - r) * uMoon.z * uScale + 0.5);
  if (cover > 0.0) {
    vec2 f = texture(uDisc, (p + 1.04) / 2.08).rg / 0.8;
    vec3 day_ = vec3(0.945, 0.965, 0.985) * f.r;
    // What the sun lights hides the sky; the dark side is the sky with its light in the air and a little of the earth's.
    // Behind clouds that cover all its glow is what is left.
    float there = cover * uShow.x * (1.0 - uShow.w), lit = sat(f.r * 1.6);
    vec3 disc = max(day_, vec3(0.034, 0.042, 0.060) * f.g * f.g * (1.3 - uMoon.w));
    float pale = f.r * cover * uShow.y;
    // (The glow is the air's before it: less there than about it, so that the dark side is seen, faintly.)
    rgb *= 1.0 - 0.45 * there * (1.0 - lit);
    rgb = rgb * (1.0 - lit * there) + disc * there + vec3(0.92, 0.95, 1.0) * pale;
    a = a * (1.0 - lit * there) + lit * there + pale;
  }
  // (The sky does not shine through it, or it would change with that.)
  o = dithered(vec4(rgb * mix(uShow.z, 1.0, panes(P.x)), a));
}`;

const c3 = (r: number, g: number, b: number): Rgb => [r / 255, g / 255, b / 255];
/** Overhead, halfway down, where it fades: how it lies on the page is in the shader. */
const PLAIN = {
  day: { top: c3(46, 104, 178), mid: c3(84, 140, 196), low: c3(70, 104, 146) },
  // (What the hours make of it: a little gold in the morning, high and clear at noon, a little warmer in the afternoon. Quiet.)
  morning: { top: c3(58, 104, 162), mid: c3(124, 138, 156), low: c3(186, 134, 68) },
  noon: { top: c3(36, 98, 182), mid: c3(78, 140, 202), low: c3(72, 112, 158) },
  late: { top: c3(54, 104, 168), mid: c3(112, 142, 176), low: c3(128, 112, 104) },
  grey: { top: c3(92, 102, 116), mid: c3(108, 117, 130), low: c3(84, 92, 104) },
  moon: { top: c3(10, 17, 36), mid: c3(26, 38, 66), low: c3(18, 26, 46) },
  dark: { top: c3(4, 7, 19), mid: c3(9, 14, 32), low: c3(6, 9, 20) },
};
/** How much of a morning, a noon and an afternoon it is when the day has gone so far (0 to 1); together 1 at most. */
export const hours = (u: number): [number, number, number] => [1 - sst(0.04, 0.24, u), sst(0.26, 0.42, u) * (1 - sst(0.56, 0.72, u)), 0.8 * sst(0.66, 0.94, u)];
/** The bands through a sunrise and a sunset, by how far it is: at the horizon, over it, the violet, the blue above. */
type Bands = readonly (readonly [number, readonly [Rgb, Rgb, Rgb, Rgb]])[];
const DAWN: Bands = [
  [0, [c3(64, 40, 74), c3(44, 32, 72), c3(24, 24, 62), c3(10, 14, 40)]],
  [0.25, [c3(206, 92, 76), c3(150, 66, 92), c3(74, 50, 104), c3(26, 34, 82)]],
  [0.5, [c3(240, 152, 84), c3(214, 112, 98), c3(120, 86, 134), c3(48, 70, 130)]],
  [0.78, [c3(238, 192, 132), c3(206, 160, 140), c3(126, 130, 172), c3(62, 104, 168)]],
  [1, [c3(170, 178, 176), c3(140, 164, 186), c3(98, 144, 194), c3(50, 106, 178)]],
];
const DUSK: Bands = [
  [0, [c3(196, 188, 158), c3(160, 172, 176), c3(100, 142, 188), c3(48, 102, 172)]],
  [0.3, [c3(250, 192, 88), c3(232, 158, 84), c3(148, 120, 120), c3(50, 86, 142)]],
  [0.6, [c3(248, 142, 40), c3(222, 104, 44), c3(134, 76, 82), c3(38, 52, 100)]],
  [0.85, [c3(196, 80, 30), c3(146, 56, 44), c3(76, 42, 70), c3(18, 28, 64)]],
  [1, [c3(60, 32, 46), c3(40, 27, 48), c3(20, 21, 48), c3(8, 12, 32)]],
];
const bandsAt = (B: Bands, p: number): Rgb[] => {
  for (let i = 1; i < B.length; i++) if (p <= B[i]![0]) return [0, 1, 2, 3].map((k) => mix3(B[i - 1]![1][k]!, B[i]![1][k]!, sst(0, 1, (p - B[i - 1]![0]) / (B[i]![0] - B[i - 1]![0]))));
  return [...B[B.length - 1]![1]];
};
/** The horizon a sun comes up from and goes down behind, a share of the height (beams.ts SUN_TURN_HORIZON). */
const HORIZON = 0.65;
/** How far down the sky reaches, by night and by day. */
const DOWN = [0.52, 0.8] as const;

const seeded = (seed: number) => (): number => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;

/** The sheet the stars lie on, of the window: so large that none of it runs out while they turn. */
const SHEET = { x: -0.12, y: -0.45, w: 1.32, h: 1.75 };
/** Where the stars begin a night, and how fast they go: radians, a second (1.4 degrees a minute). */
const FROM = 0.12;
const PACE = (1.4 * Math.PI) / 180 / 60;

/** Where the Milky Way was drawn last: the point it turns about (px), its angle; how strongly. (The northern lights give way to it.) */
export const milkyAt = { turn: [0, 0, 0] as [number, number, number], k: 0 };

export class Heaven implements Pass {
  readonly id = 'heaven';
  private readonly sky = new Program('sky', SKY);
  private readonly milk = new Program('milky way', MILK);
  private readonly milkShow = new Program('milky way shown', MILK_SHOW, undefined, ['uMilk']);
  private readonly star = new Program('stars', STAR, STAR_V);
  private readonly moonP = new Program('moon', MOON, undefined, ['uDisc']);
  private readonly faceP = new Program('moon face', FACE);
  private face: { of: Target; key: string } | null = null;
  private readonly stars = new Quads([4, 3], 2400);
  private size = '';
  private milky: { of: Target } | null = null;
  /** How far the stars have turned, radians. */
  private turned = FROM;

  lay(s: SkyState): void {
    const { W, H } = s.geom;
    if (this.size === `${W} ${H}`) return;
    this.size = `${W} ${H}`;
    this.milky = null;
    this.stars.clear();
    const R = seeded(777);
    // (As many in the window as a sheet of its size would have.)
    const n = Math.min(1100, (W * H) / 1500) * SHEET.w * SHEET.h;
    for (let i = 0; i < n; i++) {
      const [x, y] = [SHEET.x + SHEET.w * R(), SHEET.y + SHEET.h * R()];
      // (Most are faint: a few carry the sky.)
      const m = R() ** 5;
      const size = 0.5 + 0.55 * m + (m > 0.72 ? 0.45 : 0);
      this.stars.push(x * W, y * H, size, 0.22 + 0.78 * m, R() * 6.28, 0.7 + R() * 2.4, R() ** 2);
    }
  }

  step(s: SkyState, dt: number): void {
    // (Each night begins where the last one did: by day nobody sees them go back.)
    if (s.day > 0.99 || !Number.isFinite(this.turned)) this.turned = FROM;
    else if (s.dark + s.moonlit > 0.01) this.turned -= PACE * dt;
    if (this.turned < -0.32) this.turned = -0.32;
  }
  private night(s: SkyState): number {
    return s.out * (s.dark + s.moonlit * (1 - 0.45 * s.moon.phase)) * s.stars * (1 - sst(0.45, 0.9, s.cover)) * (1 - 0.75 * s.mix.fog);
  }
  wants(s: SkyState): number {
    if (s.out < 0.003) return 0;
    if (s.turn) return SLOW;
    return this.night(s) > 0.01 || s.moon.show > 0.01 ? 12 : STILL;
  }

  back(d: Draw): void {
    const { s } = d;
    const { W, H } = s.geom;
    if (s.out > 0.002) {
      const g = s.grey;
      const blue = s.day * (1 - 0.85 * g) * s.blue;
      const [early, high, late] = hours(s.hour);
      const parts: [number, (typeof PLAIN)['day']][] = [[blue * (1 - early - high - late), PLAIN.day], [blue * early, PLAIN.morning], [blue * high, PLAIN.noon], [blue * late, PLAIN.late], [s.day * 0.85 * g, PLAIN.grey], [s.moonlit * (0.35 + 0.65 * s.moon.phase), PLAIN.moon], [s.dark + s.moonlit * 0.65 * (1 - s.moon.phase), PLAIN.dark]];
      const of = (k: 'top' | 'mid' | 'low'): Rgb => parts.reduce<Rgb>((a, [w, c]) => [a[0] + c[k][0] * w, a[1] + c[k][1] * w, a[2] + c[k][2] * w], [0, 0, 0]);
      const t = s.turn;
      // (Under a grey sky a sunrise is only a warmth in the grey.)
      const strong = t ? Math.max(t.tint, t.kind === 'set' ? sst(-60, -40, t.s) * 0.75 : sst(-60, -44, t.s) * 0.9) * (t.kind === 'set' ? 1 - sst(-9, 0, t.s) : 1 - sst(-16, 0, t.s)) * (1 - 0.72 * g) : 0;
      const bands = t ? bandsAt(t.kind === 'rise' ? DAWN : DUSK, t.p) : [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
      const veil = (1 - 0.5 * s.mix.fog) * (1 - 0.12 * s.cover);
      // (The day's own haze goes as a sunset begins and is there again when a sunrise ends: nothing of it at one stroke.)
      const own = t ? (t.kind === 'rise' ? sst(-16, 0, t.s) : 1 - sst(-60, -44, t.s)) : 1;
      const hazeK = ((t ? t.glow * 0.5 : 0) + own * s.day * 0.2 * s.blue * (1 - s.cover * 0.6)) * (1 - 0.8 * g) * (1 - 0.5 * s.mix.fog);
      const keep = Math.max(s.day, t ? (t.kind === 'rise' ? sst(-60, -48, t.s) : 1 - sst(-8, 0, t.s)) : 0);
      this.sky.use(d, {
        uTop: times(of('top'), veil), uMid: times(of('mid'), veil), uLow: times(of('low'), veil),
        'uBands[0]': bands[0]!, 'uBands[1]': bands[1]!, 'uBands[2]': bands[2]!, 'uBands[3]': bands[3]!,
        uTurn: [strong, H * HORIZON, t?.dusk ?? 0, t?.p ?? 0], uSun: [s.sun.x, s.sun.y], uGlow: [...times(s.sun.color, 0.9), hazeK],
        uShape: [H * lerp(DOWN[0], DOWN[1], s.day), s.day, s.out], uKeep: keep, uGrey: g,
      });
      full(d.to);
      this.lights(d, W, H);
    }
  }
  private lights(d: Draw, W: number, H: number): void {
    const { s } = d;
    const k = this.night(s);
    if (k > 0.01) {
      const to = d.to;
      const sheet = [SHEET.x * W, SHEET.y * H, SHEET.w * W, SHEET.h * H];
      const turn = { uTurn: [W * 0.34, H * 0.30, this.turned] as [number, number, number] };
      const milk = k * k * (0.34 * s.dark + 0.05 * s.moonlit);
      [milkyAt.turn, milkyAt.k] = [turn.uTurn, milk];
      const pic = d.picture('milk', 0.6);
      if (this.milky?.of !== pic) {
        this.milky = { of: pic };
        d.into(pic, true);
        d.blend('none');
        this.milk.use(d, { uSheet: sheet });
        full(pic);
        d.into(to);
      }
      d.blend('add');
      this.milkShow.use(d, { ...turn, uSheet: sheet, uK: milk }, [pic.tex]);
      full(to, [W * 0.35, 0, W * 0.65, H * 0.95]);
      this.star.use(d, { ...turn, uK: k, uOver: [s.moon.x, s.moon.y, s.moon.show > 0.02 ? s.moon.r + 1 : 0] });
      this.stars.draw();
    }
    const m = s.moon;
    if (m.show + m.day > 0.004) {
      const key = `${m.r} ${Math.round(m.phase * 200)}`;
      if (this.face?.key !== key) {
        const to = d.to;
        const px = Math.ceil(m.r * 2.08 * 2);
        if (this.face?.of.w !== px) free(this.face?.of ?? null);
        this.face = { of: this.face?.of.w === px ? this.face.of : target(px, px, px / (m.r * 2.08)), key };
        d.into(this.face.of, false);
        d.blend('none');
        this.faceP.use(d, { uFace: [m.r, m.phase] });
        full(d.to);
        d.into(to);
      }
      d.blend('over');
      this.moonP.use(d, { uMoon: [m.x, m.y, m.r, m.phase], uShow: [clamp(m.show, 0, 1), m.day, lerp(QUIET, 1, s.day), m.veil] }, [this.face.of.tex]);
      const r = m.r * 26;
      full(d.to, [m.x - r, m.y - r, 2 * r, 2 * r]);
    }
  }
}
