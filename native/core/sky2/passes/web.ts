// A spider's web in the angle of the window's top and the dock, with dew on
// it: now and then, only where spiders are at home (Mirkwood, the Old Forest: life/things.ts). Behind the text and the glass.

import { type Draw, type Pass } from '../pass';
import { full, later } from '../gl';
import type { SkyState } from '../state';
import { lerp, sst } from '../../../../src/weather/worker/env';
import { skyLight } from '../drops';
import type { Planner } from '../planner';

const WEB = `
uniform vec4 uAt;     // the corner, which way it opens in x, how large (px)
uniform vec4 uHow;    // how much is seen, the dew on it, the wind, the spider
uniform vec3 uSky;
float line(float d, float w) { return exp(-d * d / (w * w)); }
void main() {
  vec2 p = (P - uAt.xy) * vec2(uAt.z, 1.0);
  float S = uAt.w;
  // It hangs in the angle of two irons: they hold most of the threads, one long thread the rest. The wind fills it.
  vec2 hub = vec2(0.41, 0.40) * S;
  float mid = sat(1.0 - length(p - hub) / (0.55 * S));
  p += vec2(sin(uTime * 1.3) + 0.6 * sin(uTime * 2.9 + 1.0), 0.6 * sin(uTime * 1.7 + 2.0)) * (0.5 + 5.0 * uHow.z) * mid;
  float along = (p.x + p.y) / S;
  if (min(p.x, p.y) < -1.0 || along > 1.30) { o = vec4(0.0); return; }
  vec2 v = p - hub; float r = length(v), a = atan(v.y, v.x);
  vec2 dir = v / max(r, 1e-3);
  // How far a thread goes that way: to an iron, or to the long thread between them.
  float reach = 1e4;
  if (dir.x < 0.0) reach = min(reach, -hub.x / dir.x);
  if (dir.y < 0.0) reach = min(reach, -hub.y / dir.y);
  float out_ = dir.x + dir.y;
  if (out_ > 0.0) reach = min(reach, (1.12 * S - hub.x - hub.y) / out_);
  float N = 15.0, u = (a / (2.0 * PI) + 0.5) * N, id = floor(u);
  float d = 1e3;
  for (float i = -1.0; i <= 1.0; i++) { float t = (mod(id + i, N) + 0.5 + 0.55 * (hash(vec2(mod(id + i, N), 3.0)) - 0.5)) / N * 2.0 * PI - PI; float da = abs(mod(a - t + PI, 2.0 * PI) - PI); d = min(d, da * r); }
  float k = 0.0, inside = step(r, reach);
  float w = 0.62;
  k += line(d, w) * inside * step(2.0, r) * 0.75;
  // The catching thread: round and round, straight from spoke to spoke and a little slack.
  float f = fract(u) - 0.5, f2 = 1.0 - 4.0 * f * f;
  float full_ = clamp(reach, 0.44 * S, 0.62 * S), ring = r / full_ * (1.0 + 0.07 * f2);
  float turns = 8.0, g = (ring - 0.20) * turns / 0.72, n = floor(g + 0.5);
  float gap = step(0.07, hash(vec2(n, id)));
  float e = abs(g - n) * full_ * 0.72 / turns;
  float on = step(0.0, n) * step(n, turns) * step(r, reach * 0.95) * gap;
  k += line(e, w * 0.85) * on * 0.62;
  // The long thread, and two that hold it.
  float edge = abs(p.x + p.y - 1.12 * S - 0.03 * S * (1.0 - pow((p.x - p.y) / (1.1 * S), 2.0))) * 0.7071;
  k += line(edge, w) * 0.8 * step(0.0, min(p.x, p.y));
  k *= 0.55 + 0.6 * noise(p * 0.004 + 0.3).r;
  // Dew: beads on every catching thread, the larger further apart.
  float beads = 0.0, big = 0.0;
  
  float per = max(6.0, floor(2.0 * PI * (0.20 + 0.72 * n / turns) * 0.5 * S / 6.5));
  float s = (a / (2.0 * PI) + 0.5) * per; float b = floor(s); float size = hash(vec2(b, n));
  vec2 at = vec2((fract(s) - 0.5) * 2.0 * PI * r / per, (g - n) * full_ * 0.72 / turns);
  float R = mix(0.55, 1.35, size * size) * (0.4 + 0.6 * uHow.y);
  beads = on * exp(-dot(at, at) / (R * R)) * uHow.y; big = beads * step(0.72, size);
  float tw = 0.5 + 0.5 * sin(uTime * (0.5 + size) + size * 60.0);
  vec3 thread = uSky * 0.75 + uLightCol * uLight.z * 0.6, drop = uSky * 1.0 + uLightCol * uLight.z * (0.35 + 1.1 * big * tw * tw);
  vec3 c = thread * k * 0.30 + drop * beads * (0.10 + 0.30 * size * size);
  float al = k * 0.14 + beads * 0.2;
  // Its maker, head down in the middle.
  if (uHow.w > 0.0) {
    vec2 z = p - hub + vec2(0.0, 1.0);
    float body = min(length((z + vec2(0.0, 2.6)) / vec2(1.9, 2.5)) - 1.0, length((z - vec2(0.0, 0.9)) / vec2(1.2, 1.4)) - 1.0);
    float ang = atan(abs(z.x), z.y), len = length(z), leg = 0.0;
    for (float i = 0.0; i < 4.0; i++) { float t = 0.42 + i * 0.66 + 0.10 * sin(len * 0.55 + i); leg = max(leg, line((ang - t) * len, 0.38) * step(1.2, len) * step(len, 6.6 - abs(i - 1.5) * 0.9)); }
    float sp = max(1.0 - smoothstep(-0.15, 0.15, body), leg * 0.8) * uHow.w;
    c = mix(c, vec3(0.10, 0.075, 0.055) * (0.4 + uSky * 1.2) + uLightCol * uLight.z * 0.10 * (1.0 - smoothstep(-0.9, -0.3, body)), sp); al = max(al, sp * 0.95);
  }
  o = vec4(min(c, vec3(1.0)), al) * uHow.x;
}`;

/** How large it is, px. */
const SIZE = 168;

export class Web implements Pass {
  readonly id = 'web';
  private readonly prog = later('web', WEB);
  private t = 0;
  private lasts = 0;
  constructor(private readonly plan: Planner) {}

  step(s: SkyState, dt: number): void {
    const r = Math.random;
    if (this.plan.has('web')) [this.t, this.lasts] = [0, 160 + 120 * r()];
    if (this.plan.has('thaw')) this.lasts = Math.min(this.lasts, this.t + 3);
    if (this.t >= this.lasts) return;
    this.t += dt;
    if (s.mix.heavy > 0.5 || s.mix.snow > 0.5 || s.out <= 0.5) this.lasts = Math.min(this.lasts, this.t + 2.5);
  }
  wants(s: SkyState): number {
    if (s.out < 0.01 || this.t >= this.lasts) return 0;
    return this.t < 3 || this.plan.dawn > 0.05 ? 12 : 6;
  }
  back(d: Draw): void {
    const { s } = d;
    const { t, lasts } = this;
    const prog = this.prog.get();
    if (t >= lasts || !prog) return;
    const { W, panes } = s.geom;
    const x = panes.find((p) => p.rims?.some((r) => r.side === 'l') && p.x > W * 0.4)?.x ?? W;
    d.blend('over');
    prog.use(d, { uAt: [x, 0, -1, SIZE], uHow: [sst(0, 4, t) * (1 - sst(lasts - 5, lasts, t)) * s.out * s.lives, lerp(0.35, 1, 1 - sst(90, 200, t)), s.wind.gust, 1], uSky: skyLight(s) });
    full(d.to, [x - SIZE * 1.3, 0, SIZE * 1.3, SIZE * 1.3]);
  }
}
