// A darkness spell: black mist that is not weather, and takes the sky. It closes from the edges and rises from below, in four
// depths behind one another, each at a pace of its own; what is left is a torn eye of the sky that wanders and never lies still,
// until the spell grows: then that closes too. (A light page has the web's engine: a grey dusk over it for a while, and no mist.)
// Over the clouds and the land, behind the fog, the rain and the snow.
//
// It has no light of its own: it only lets through less of what is behind it (`times`), so it is never lighter than what it
// covers, by day or by night, and what one still sees in the eye are the sky's own stars.
//
// The mist is reckoned in a small picture (`PART` px a logical px, whatever the quality: nothing in it can jump), how much it
// lets through in 16 bits (a high and a low byte: read softly they still add up), and laid over the sky at full size.

import { type Draw, type Pass, SLOW } from '../pass';
import { Program, full } from '../gl';
import { SOFT } from '../glsl';
import { type SkyState } from '../state';
import { lerp, sst } from '../../../../src/weather/worker/env';

const MIST = `
uniform float uK, uT, uDeep;
uniform vec4 uEye;      // what is left of the sky: its middle and how far it reaches (px)
uniform vec4 uMoon;     // the moon: where, how large (px), how much of it is seen
uniform vec2 uEdge;     // where the panes begin at the right, and how long before them it fades (px): nothing of it reaches them
vec3 dir(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx) * 2.0 - 1.0; }
// Even at its joints, -0.6 to 0.6 or so.
float drift(vec3 p) {
  vec3 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float r = 0.0;
  for (int k = 0; k < 8; k++) { vec3 c = vec3(k & 1, (k >> 1) & 1, k >> 2), w = mix(1.0 - u, u, c); r += w.x * w.y * w.z * dot(dir(i + c), f - c); }
  return r;
}
float mist(vec3 p) { return drift(p) + 0.42 * drift(p * 2.03 + 11.0) + 0.13 * drift(p * 4.1 + 5.0); }
// 0 far under 0, x far over it: a mist has no edge where it begins.
float swells(float x, float soft) { return soft * log(1.0 + exp(clamp(x / soft, -30.0, 30.0))); }
void main() {
  vec2 p = P, q = p / uSize.y;
  vec2 v = (p - uEye.xy) / uEye.zw; v.y += 0.35 * v.x;
  float r = sqrt(dot(v, v) + 0.08), thick = 0.0, near = 0.0;
  for (int i = 0; i < 4; i++) {
    float n = float(i), side = i % 2 == 0 ? 1.0 : -1.0;
    float t = uT * (0.024 + 0.009 * n);
    // (What lies a little farther out now is here soon: it draws inwards from all sides, and drifts across.)
    float m = mist(vec3(q.x * (1.75 - 0.13 * n) + side * t * 0.7, q.y * (2.3 - 0.17 * n) + t * 0.8, r * 0.55 + t) + n * 7.3);
    float k = smoothstep(0.0, 1.0, uK * 1.45 - 0.15 * n), torn = m * (0.35 + 0.65 * k);
    // From the sides and above, the farthest the longest way in; and a bank from below, that comes before them.
    float ring = r - mix(3.2, 0.42 + 0.30 * n, k) + torn * 1.6;
    float up = smoothstep(0.0, 1.0, uK * 2.3 - 0.16 * (3.0 - n));
    float bank = (q.y - mix(1.60, 0.40 + 0.10 * n + 0.03 * sin(q.x * 1.7 * side + uT * 0.05 + n), up) + m * 0.66 * up) * 3.0;
    float d = 0.12 * log(exp(clamp(ring / 0.12, -40.0, 40.0)) + exp(clamp(bank / 0.12, -40.0, 40.0)));
    near = m;
    // Each takes its share and no more, the nearest all: so one sees them before each other.
    float most = i == 3 ? 5.0 : 0.52 + 0.25 * n;
    thick += max(k, 0.8 * up * smoothstep(-0.2, 0.3, bank)) * most * (1.0 - exp(-swells(d, mix(0.30, 0.13 - 0.02 * n, k)) * (5.5 + n)));
  }
  if (uMoon.w > 0.0) {
    // The moon is not greyed: a bank of its own comes up over it, thick there and thin around, and leaves a breath of its light on the sky.
    float up = smoothstep(0.02, 0.75, uK);
    vec2 w = (p - uMoon.xy) / uMoon.z - vec2(1.5, 7.5) * (1.0 - up);
    float m = mist(vec3(q * 3.1 + vec2(uT * 0.02, 0.0), uT * 0.035));
    thick += uMoon.w * smoothstep(0.0, 0.3, uK) * 9.0 / uDeep * exp(-dot(w, w) * 0.075 * exp(-2.6 * m));
  }
  thick += uK * (0.62 + 2.6 * uK * smoothstep(-1.0, 0.07, (p.x - uEdge.x) / uEdge.y + 0.73 * near));
  // Grown, it closes over the last of the sky too.
  thick += 4.0 / uDeep * smoothstep(0.93, 0.99, uK);
  float x = sat(exp(-thick * uDeep)) * 255.0, h = floor(x);
  o = vec4(h / 255.0, x - h, 0.0, 1.0);
}`;

const LAY = `${SOFT}
uniform sampler2D uMist; uniform float uK;
uniform vec3 uCool;     // what it lets through of each colour
void main() {
  vec4 m = soft(uMist, P / uSize);
  float through = m.x + m.y / 255.0;
  // (The card rounds what is left to its 256 steps by itself: spread over the pixels, and a clear sky is left alone.)
  float e = 1.0 + (grain(gl_FragCoord.xy) - 0.5) * 0.07 * min(1.0, uK * 20.0);
  o = vec4(sat(uCool * through * e), 1.0 - through);
}`;

/** The small picture, px a logical px. */
const PART = 1 / 8;

export class Darkness implements Pass {
  readonly id = 'darkness';
  private readonly mist = new Program('darkness', MIST);
  private readonly over = new Program('darkness over the sky', LAY, undefined, ['uMist']);
  wants(s: SkyState): number {
    return s.spell * s.mix.outdoors > 0.0005 ? SLOW : 0;
  }
  back(d: Draw): void {
    const { s, to } = d;
    const { W, H, panes } = s.geom;
    const k = s.spell * s.mix.outdoors, T = s.T % 86400;
    // The sky one sees: right of the text, and left of the panes where they stand along the window's side.
    const right = panes.reduce((x, p) => (!p.floating && p.x > W * 0.4 && p.h > H * 0.5 ? Math.min(x, p.x) : x), W);
    const left = Math.min(s.band * 0.72, right - 0.2 * H), wide = right - left;
    const wander = [0.13 * Math.sin(T * 0.047 + 0.8) + 0.07 * Math.sin(T * 0.083 + 2.0), 0.05 * Math.sin(T * 0.059 + 1.1)] as const;
    const pic = d.picture('darkness', PART);
    d.into(pic);
    d.blend('none');
    this.mist.use(d, { uK: k, uT: T, uDeep: lerp(0.52, 1, s.day), uEye: [left + wide * (0.60 + wander[0]), H * (0.17 + wander[1]), Math.min(0.42 * wide, 0.62 * H), 0.25 * H], uEdge: [right < W ? right : 9 * W, Math.min(0.30 * H, 0.32 * wide)], uMoon: [s.moon.x, s.moon.y, s.moon.r, Math.min(1, s.moon.show * 4)] });
    full(pic);
    d.into(to);
    d.blend('times');
    // (A breath of violet by day; a sunset's red is cooled, or it would stand in the eye as embers.)
    const pal = sst(0, 0.5, s.turn?.palette ?? 0), cool = (a: number, b: number): number => lerp(1, lerp(a, b, pal), sst(0, 0.7, k));
    this.over.use(d, { uK: k, uCool: [cool(0.84, 0.40), cool(0.84, 0.66), cool(0.97, 1)] }, [pic.tex]);
    full(to);
  }
}
