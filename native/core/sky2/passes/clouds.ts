// The clouds: a layer of them that a ray goes through step by step, so that
// they have a body, lit by the sun or the moon from where it stands, by the
// sky all round and by lightning from within; and over them thin high streaks.
// Drawn small, laid on softly. Leaves `clouds` (its alpha: how much of the
// sky they hide) for the rays.

import { type Draw, type Pass, SLOW } from '../pass';
import { Program, full } from '../gl';
import { SOFT } from '../glsl';
import { type Rgb, type SkyState, mix3, times } from '../state';
import { lerp, sst } from '../../../../src/weather/worker/env';

const CLOUDS = `
uniform vec4 uCover;    // how much is covered, how heavy, how grey, all of it
uniform vec2 uDrift;    // how far they have gone
uniform vec3 uSunDir;
uniform vec3 uLit, uShade, uAir;  // the light that falls, the sky's own, what the far ones fade into
uniform float uSteps;
uniform vec2 uHorizon;  // where it is (px), the focal length (px)
uniform vec3 uGlowIn;   // lightning: direction x, y as a pixel is made one, strength
uniform float uFar;
const float LOW = 1.0, TOP = 1.75;
float shape(vec3 p, float detail) {
  float h = (p.y - LOW) / (TOP - LOW);
  // Where there are clouds at all: great patches with openings between.
  vec2 w = p.xz * 0.042 + 0.13;
  float map = noise(w).r * 0.72 + noise(w * 2.7 + 0.31).g * 0.28;
  float need = mix(0.78, 0.22, uCover.x);
  float here = smoothstep(need - 0.10, need + 0.20, map);
  if (here <= 0.0) return 0.0;
  // Flat below, heaped above; higher the thicker they are.
  float rise = smoothstep(0.0, 0.10, h) * (1.0 - smoothstep(mix(0.28, 0.75, here) * mix(1.0, 1.25, uCover.y), mix(0.55, 1.0, here) + 0.12, h));
  vec4 v = textureLod(uVolume, p * vec3(0.17, 0.30, 0.17) + vec3(0.0, uTime * 0.0009, 0.0), 0.0);
  float d = v.r * 0.85 + v.g * 0.15;
  d = d * rise - (1.0 - here * mix(0.80, 1.05, uCover.y));
  if (d <= 0.0) return 0.0;
  if (detail > 0.0) {
    vec4 f = textureLod(uVolume, p * vec3(0.62, 0.9, 0.62) + vec3(uTime * 0.0021, 0.3, 0.0), 0.0);
    d -= mix(f.b, 1.0 - f.b, 0.35 + 0.4 * (1.0 - h)) * 0.27 * detail * (1.0 - d);
  }
  return max(d, 0.0);
}
float hg(float c, float g) { float g2 = g * g; return (1.0 - g2) / (4.0 * PI * pow(1.0 + g2 - 2.0 * g * c, 1.5)); }
void main() {
  vec2 p = P;
  float up = (uHorizon.x - p.y) / uHorizon.y;
  float b = band(p.x);
  if (up < 0.012 || b < 0.004) { o = vec4(0.0); return; }
  vec3 dir = normalize(vec3((p.x - uSize.x * 0.5) / uHorizon.y, up, 1.0));
  vec3 off = vec3(uDrift.x, 0.0, uDrift.y);
  float c = dot(dir, uSunDir);
  float t0 = LOW / dir.y, t1 = min(TOP / dir.y, t0 + 5.0);
  float n = uSteps, dt = (t1 - t0) / n;
  float t = t0 + dt * grain(gl_FragCoord.xy);
  float through = 1.0, seen = 0.0, depth = 0.0; vec3 light = vec3(0.0);
  float dense = mix(5.5, 9.0, uCover.y);
  // Forward: the silver round a cloud before the sun; back: the bright side of one across from it.
  float fwd = hg(c, 0.78) * 0.55 + hg(c, 0.25) * 2.2 + hg(c, -0.25) * 1.1;
  float detail = 1.0 - smoothstep(6.0, 16.0, t0);
  for (float i = 0.0; i < n; i++) {
    vec3 q = dir * t + off;
    float d = shape(q, detail);
    if (d > 0.002) {
      float a = 0.0, st = 0.10;
      vec3 l = q;
      for (int k = 0; k < 4; k++) { l += uSunDir * st; a += shape(l, 0.0) * st; st *= 1.75; }
      float h = sat((q.y - LOW) / (TOP - LOW));
      float s = a * dense;
      float beer = exp(-s * 1.3) * 0.82 + exp(-s * 0.32) * 0.18;
      float powder = 1.0 - 0.65 * exp(-d * dense * 0.9);
      vec3 e = uLit * beer * mix(1.0, powder, 0.6) * fwd + uShade * (0.42 + 0.58 * h) * (1.0 - 0.30 * uCover.y * (1.0 - h));
      if (uGlowIn.z > 0.0) {
        // The flash is inside: near it all of the cloud glows, further off only the edges that see it.
        vec2 g = (dir.xy / dir.z - uGlowIn.xy) * vec2(1.0, 1.5); float r = dot(g, g);
        e += vec3(0.80, 0.86, 1.0) * uGlowIn.z * (1.5 * exp(-r * 22.0) + 0.42 * exp(-r * 4.5)) * (0.35 + 1.1 * powder * (0.4 + h));
      }
      float step_ = 1.0 - exp(-d * dense * dt * mix(1.0, 0.75, sat((dt - 0.05) * 4.0)));
      light += through * step_ * e; depth += through * step_ * t; seen += through * step_;
      through *= 1.0 - step_;
      if (through < 0.03) break;
    }
    t += dt;
  }
  float a = 1.0 - through;
  if (a > 0.001) {
    // The far ones are more air than cloud.
    float far = smoothstep(uFar * 0.25, uFar, depth / max(seen, 1e-3));
    light = mix(light, uAir * a, far * 0.8);
    float k = b * uCover.w * (1.0 - smoothstep(uFar * 0.7, uFar * 1.35, t0));
    // Never above what the game's text can bear.
    light = light / (1.0 + max(0.0, luma(light) / max(a, 1e-3) - 0.42) * 0.9);
    o = vec4(light * k, a * k);
  } else o = vec4(0.0);
}`;

const LAY = `${SOFT}
uniform sampler2D uClouds;
uniform vec4 uHigh;   // the streaks: strength, how far gone, where the horizon is
uniform vec3 uHighCol;
void main() {
  vec2 p = P;
  vec4 c = vec4(0.0);
  float up = (uHigh.z - p.y) / uHigh.z;
  if (uHigh.x > 0.002 && up > 0.02) {
    // Thin and very high: long threads that the wind has drawn out, in fields.
    vec2 q = vec2((p.x / uSize.x - 0.5) / (up + 0.22), 0.62 / (up + 0.22)) * 0.5 + vec2(uHigh.y, uHigh.y * 0.35);
    float w = noise(q * 0.5).r - 0.5;
    vec2 r = mat2(0.94, 0.34, -0.34, 0.94) * q + w * 0.12;
    float threads = noise(r * vec2(0.35, 2.4)).b * 0.6 + noise(r * vec2(0.9, 5.2) + 0.4).b * 0.4;
    float field = smoothstep(0.46, 0.78, noise(q * 0.42 + 0.61).g);
    float a = field * smoothstep(0.42, 0.86, threads) * smoothstep(0.02, 0.25, up) * band(p.x) * uHigh.x;
    c = vec4(uHighCol * a, a * 0.5);
  }
  vec4 k = soft(uClouds, gl_FragCoord.xy / uScale / uSize / vec2(1.0, uHigh.w));
  if (p.y > uSize.y * uHigh.w) k = vec4(0.0);
  o = dithered(k + c * (1.0 - k.a));
}`;

/** The clouds are drawn in this much of the height. */
const PART = 0.62;

export class Clouds implements Pass {
  readonly id = 'clouds';
  private readonly march = new Program('clouds', CLOUDS);
  private readonly put = new Program('clouds laid on', LAY, undefined, ['uClouds']);
  private readonly far = { x: 3.7, z: 11.2, high: 0 };

  step(s: SkyState, dt: number): void {
    // Towards us and to the left, faster in bad weather.
    const w = 1 + s.grey * 0.7 + s.mix.heavy * 0.8;
    this.far.x += 0.017 * w * dt;
    this.far.z += 0.034 * w * dt;
    this.far.high += 0.0009 * dt;
  }
  private high(s: SkyState): number {
    return s.out * (1 - sst(0.35, 0.8, s.cover)) * (1 - 0.8 * s.mix.fog) * (1 - 0.7 * s.spell);
  }
  wants(s: SkyState): number {
    if (s.out < 0.003) return 0;
    if (s.cover > 0.01) return SLOW;
    return this.high(s) > 0.01 ? (s.turn ? SLOW : 1) : 0;
  }

  before(d: Draw): void {
    const { s } = d;
    if (s.cover <= 0.01 || s.out < 0.003) return;
    const { W, H } = s.geom;
    // (The most costly thing in the sky: it gives way first.)
    const pic = d.picture('clouds', lerp(0.16, 0.3, s.quality), PART);
    d.into(pic, true);
    d.blend('none');
    const [hy, f] = [H * 0.56, W * 0.55];
    const dir = (x: number, y: number): Rgb => {
      const v: Rgb = [(x - W * 0.5) / f, (hy - y) / f, 1];
      const n = Math.hypot(...v);
      return times(v, 1 / n);
    };
    const t = s.turn;
    const l = s.light;
    const g = s.grey;
    const to = dir(l.x, l.y);
    // (A light a little over the clouds' feet at least: they are lit from beside, not through the ground.)
    to[1] = Math.max(to[1], t ? 0.05 : 0.16);
    const n = Math.hypot(...to);
    const dayLit = s.day * (1 - 0.62 * g) * 1.75 + (t ? t.glow * 2.1 * (1 - 0.5 * g) : 0);
    const nightLit = s.moon.show * (0.2 + 0.8 * s.moon.phase) * 0.95 * (1 - 0.55 * g);
    const lit = times(l.color, Math.max(dayLit, nightLit) * s.out);
    const dayShade = mix3([0.30, 0.36, 0.46], [0.34, 0.37, 0.42], g);
    let shade = mix3(mix3([0.022, 0.028, 0.05], [0.052, 0.068, 0.11], s.moonlit * (0.25 + 0.75 * s.moon.phase)), dayShade, s.day);
    if (t) shade = mix3(shade, t.kind === 'rise' ? [0.30, 0.19, 0.27] : [0.27, 0.15, 0.23], t.palette * 0.85);
    shade = mix3(shade, [0.13, 0.02, 0.03], s.spell * 0.7);
    const air: Rgb = t ? mix3(times(s.ambient, 0.5), times(s.sun.color, 0.5), t.palette * 0.5) : times(s.ambient, 0.62);
    const flash = s.flash;
    this.march.use(d, {
      uCover: [s.cover, s.mix.heavy * 0.8 + s.mix.snow * 0.35 + s.mix.rain * 0.2, g, s.out * (1 - 0.35 * s.mix.fog) * sst(0.01, 0.12, s.cover)],
      uDrift: [this.far.x, this.far.z], uSunDir: times(to, 1 / n), uLit: lit, uShade: shade, uAir: air,
      uSteps: Math.round(lerp(14, 30, s.quality)), uHorizon: [hy, f], uFar: 15,
      uGlowIn: [(flash.x - W * 0.5) / f, (hy - flash.y) / f, flash.k],
    });
    full(pic);
    d.left.clouds = pic;
  }

  back(d: Draw): void {
    const { s } = d;
    const pic = d.left.clouds;
    const k = this.high(s);
    if (!pic && k < 0.003) return;
    const t = s.turn;
    const col = t ? mix3(times(s.ambient, 0.7), times(s.sun.color, 0.95), 0.75) : mix3(times([0.75, 0.85, 1], 0.05 + 0.16 * s.moon.show * s.moon.phase), [0.8, 0.86, 0.94], s.day);
    this.put.use(d, { uHigh: [pic ? k * 0.4 : k * (0.34 + (t ? 0.4 * t.glow : 0)), this.far.high, s.geom.H * 0.6, PART], uHighCol: col }, [pic?.tex ?? d.noise]);
    d.blend('over');
    if (!pic) this.put.use(d, { uHigh: [k * (0.34 + (t ? 0.4 * t.glow : 0)), this.far.high, s.geom.H * 0.6, 1e-6] }, [d.noise]);
    full(d.to, [0, 0, s.geom.W, s.geom.H * PART]);
  }
}
