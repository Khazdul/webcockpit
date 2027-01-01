// Fog: a very thin cloud that one stands in. Banks and wisps of it in four depths go slowly past each other, each at a pace, a
// size and in a direction of its own, and turn over as they go, so that one sees within some seconds that it lives, and
// no bank comes back. The sky is seen through it where it is thin. It lies thickest low down, comes there first and lifts
// from above; dense fog is the same cloud, more of it and more even. An even veil was tried before this: it was only grey
// (the owner). And before that banks with edges and threads: they were smoke. So all of it is wide and soft, and lies down.
//
// The air is reckoned in a small picture of a size that never changes (nothing in it follows `quality`, so nothing can
// jump), from a noise without steps, and kept in 16 bits (a high and a low byte: read softly they still add up). The
// light in it, the moon's and the sun's, is laid on at full size.

import { type Draw, type Name, type Pass, SLOW } from '../pass';
import { Program, full } from '../gl';
import { SOFT } from '../glsl';
import { type Rgb, type SkyState, mix3, times } from '../state';
import { clamp, lerp, sst } from '../../../../src/weather/worker/env';

/** Each depth, the farthest first: how many banks in a window's height, how it goes (heights a second, right and up), how fast it turns over. */
const DEPTHS = [[5.7, -0.008, 0.0008, 0.05], [4.4, 0.011, 0.0006, 0.06], [3.4, -0.016, -0.001, 0.07], [2.3, -0.020, 0.0012, 0.07]] as const;
/** So much wider than high. */
const FLAT = 1.8;

const AIR = `
uniform vec4 uThick;        // how thick: all over, and what is added low down; where that has come to half (heights), and how softly
uniform vec2 uHow;          // how much of it is in the banks (0: an even veil); how much lighter they are than what lies between
uniform vec4 uWay[4];       // each depth, the farthest first: how far it has gone (x, y) and turned over; how many banks in a window's height
vec3 dir(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx) * 2.0 - 1.0; }
// Even at its joints, -0.6 to 0.6 or so.
float drift(vec3 p) {
  vec3 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float r = 0.0;
  for (int k = 0; k < 8; k++) { vec3 c = vec3(k & 1, (k >> 1) & 1, k >> 2), w = mix(1.0 - u, u, c); r += w.x * w.y * w.z * dot(dir(i + c), f - c); }
  return r;
}
void main() {
  // (In heights of the window, so that it is as large in every window.)
  vec2 q = P / uSize.y;
  float through = 1.0, shine = 0.0;
  for (int i = 0; i < 4; i++) {
    float n = float(i);
    vec4 way = uWay[i];
    vec2 p = q * way.w * vec2(1.0, ${FLAT}) + way.xy + n * 7.7;
    // (Bent by a wider and slower one: they fold into each other and do not only pass.)
    p += 0.70 * vec2(drift(vec3(p * 0.45 + 3.1, way.z * 0.6)), drift(vec3(p * 0.45 + 17.3, way.z * 0.6)));
    float a = drift(vec3(p, way.z)), up = drift(vec3(p + vec2(0.05, -0.30), way.z));
    float m = a + 0.52 * drift(vec3(p * 2.1 + 5.0, way.z * 1.5)) + 0.30 * drift(vec3(p * 4.3 + 9.0, way.z * 2.1)) + 0.17 * drift(vec3(p * 8.9 + 2.0, way.z * 3.0));
    float bank = smoothstep(-0.36, 0.48, m);
    float low = 1.0 / (1.0 + exp((uThick.z + 0.05 * (n - 1.5) - 0.12 * m - q.y) / uThick.w));
    // (Low down there is no hole in it: the dark ground would stand there as smoke.)
    float thick = (uThick.x + uThick.y * low) * 0.25 * mix(1.0, 2.1 * bank, uHow.x * (1.0 - 0.72 * low));
    float t = exp(-thick), light = (1.06 - 0.04 * n) * (1.0 + uHow.y * (1.45 * bank - 0.55 + clamp((a - up) * 2.2, -1.0, 1.0)));
    // (From the farthest on: each hides what is behind it.)
    shine = shine * t + (1.0 - t) * light;
    through *= t;
  }
  float x = sat(through) * 255.0, h = floor(x), y = sat(shine / max(1.0 - through, 1e-4) * 0.5) * 255.0, g = floor(y);
  o = vec4(h / 255.0, x - h, g / 255.0, y - g);
}`;
const LAY = `${SOFT}
uniform sampler2D uAir;
uniform float uRound;       // how thick it is close round the moon
uniform vec3 uHigh, uLow;   // its colour above and at the ground
uniform float uLeft;
uniform vec4 uSun, uMoon;   // where they stand (px), how much of their light it catches, how wide (px)
uniform vec4 uDisc;         // the moon itself as a dense fog lets it through: a light without an edge
uniform vec3 uSunCol, uMoonCol;
float glow(vec4 l, vec2 p) { vec2 v = (p - l.xy) / l.w; return l.z / pow(1.0 + dot(v, v), 1.5); }
void main() {
  vec2 p = P, u = p / uSize;
  // Only its light is kept from the dark on the left: what it hides it hides there too, or a rim of clear sky would be left
  // between the two. By night, when the sky goes on behind the text, a little of its light does so as well.
  float k = mix(uLeft, 1.0, shown(p));
  vec4 a = soft(uAir, u);
  float through = a.x + a.y / 255.0, light = (a.z + a.w / 255.0) * 2.0;
  // The moon's own edge goes in it: thicker there, and its light laid in its place.
  vec2 m = (p - uDisc.xy) / uDisc.w; through *= exp(-uRound * exp(-dot(m, m) * 0.35));
  float hides = 1.0 - through;
  vec3 col = mix(uHigh, uLow, smoothstep(0.05, 0.75, u.y)) * hides * light;
  col += hides * light * (uSunCol * glow(uSun, p) + uMoonCol * (glow(uMoon, p) + uDisc.z / (1.0 + pow(dot(m, m), 1.8))) + vec3(0.72, 0.8, 1.0) * uFlash.z * 0.30 * exp(-length(p - uFlash.xy) / uSize.x * 3.0));
  // (Towards the prompt it goes as the sky does.)
  k *= 1.0 - 0.40 * smoothstep(0.66, 1.20, u.y);
  // The steps of 1/255 are spread over the pixels, and what is left of the sky behind too: the card rounds that by itself, and a
  // sky so thinned would stand in steps. (Never more than there is of the fog: it would lift a clear sky at one stroke.)
  float d = (grain(gl_FragCoord.xy) - 0.5) / 255.0, e = (grain(gl_FragCoord.yx + 37.0) - 0.5) * min(3.6 / 255.0, hides);
  o = vec4(max(col * k + d, 0.0), sat(hides + e));
}`;
/** The director's fog goes evenly and stops at once; this one leaves and lands softly, s (twice over). */
const SOFTLY = 2.5;
/** The small picture, px a logical px. */
const PART = 1 / 6;

export class Fog implements Pass {
  readonly id = 'fog';
  private readonly air = new Program('fog', AIR);
  private readonly over = new Program('fog over the sky', LAY, undefined, ['uAir']);
  /** How much there is, 0 to 1 (a half: thin), and the same on its way there. */
  private much = NaN;
  private onWay = 0;

  event(_: SkyState, name: Name): void {
    if (name === 'jump') this.much = NaN;
  }
  step(s: SkyState, dt: number): void {
    const to = s.mix.fog;
    if (!Number.isFinite(this.much) || s.out < 0.003) this.much = this.onWay = to;
    const k = 1 - Math.exp((-dt * s.director.speed) / SOFTLY);
    this.onWay += (to - this.onWay) * k;
    this.much += (this.onWay - this.much) * k;
  }
  wants(s: SkyState): number {
    return this.much * s.mix.outdoors > 0.0002 ? SLOW : 0;
  }
  back(d: Draw): void {
    const { s, to } = d;
    const { sun, moon, turn } = s;
    const m = this.much, dense = sst(0.4, 1, m);
    // The moon goes from a clear disc to a light without an edge, all the way.
    const veils = sst(0, 0.95, m);
    // (Thickness: 0.7 hides half of what is behind, 2.3 nine tenths. It comes low down first, and goes there last. Under the cover of
    // rain and snow there is more of it all over, and more evenly: it takes the cover's patches.)
    const out = s.mix.outdoors, wet = sst(0, 1, s.deck) * Math.min(1, 2 * m);
    const high = (0.85 * m ** 1.4 + 0.75 * dense + 1.2 * wet * (1 - 0.6 * dense)) * out, low = (3.0 * m ** 1.4 + 0.9 * dense) * out;
    // (By day a breath of the sky's blue in it, or it is smoke. In a sunrise and a sunset the red high up and a cool lilac below: the
    // sun's own gold in all of it goes brown.)
    const pal = turn?.palette ?? 0;
    const hue: Rgb = mix3(mix3(s.air, [0.60, 0.50, 0.66], 0.62 * pal), [0.64, 0.79, 0.95], 0.6 * s.day * (1 - pal) * (1 - 0.5 * s.grey));
    // (By night it must have light enough of its own that one sees it move in the narrow strip beside the panes.)
    const pale = times(hue, lerp(lerp(0.36, 0.31, dense) * (1 - 0.18 * moon.show), lerp(0.60, 0.48, dense), s.day) * (1 - 0.16 * s.grey));
    const open = 1 - 0.75 * s.grey, W = s.geom.W, moonlight = moon.show * (0.2 + 0.8 * moon.phase) * open;
    const T = s.T % 86400, pic = d.picture('fog', PART);
    d.into(pic);
    d.blend('none');
    this.air.use(d, {
      uThick: [high, low, lerp(0.52, 0.44, m), 0.155], uHow: [lerp(0.92, 0.70, dense) * (1 - 0.6 * wet), lerp(0.32, lerp(0.22, 0.31, dense), s.day) * (1 - 0.5 * wet)],
      ...Object.fromEntries(DEPTHS.map(([f, x, y, z], i) => [`uWay[${i}]`, [-x * f * T, y * f * FLAT * T, z * T + i * 3.3, f]])),
    });
    full(pic);
    d.into(to);
    d.blend('over');
    this.over.use(d, {
      uRound: 3.2 * veils * clamp(moon.show * 3, 0, 1),
      uHigh: times(pale, lerp(lerp(1.06, 0.92, wet), 0.90, dense)), uLow: times(pale, lerp(lerp(0.86, 0.92, wet), 1, dense)), uLeft: 0.32 * (1 - s.day) * (1 - pal),
      uSun: [sun.x, sun.y, (turn ? turn.glow * 0.30 : s.day * 0.12) * open, 0.42 * W], uSunCol: sun.color,
      uMoon: [moon.x, moon.y, moonlight * 0.17, 0.13 * W], uMoonCol: [0.68, 0.77, 0.95],
      uDisc: [moon.x, moon.y, moonlight * 0.27 * sst(0, 0.7, m), moon.r * 1.12],
    }, [pic.tex]);
    full(to);
  }
}
