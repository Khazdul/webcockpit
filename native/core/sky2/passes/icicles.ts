// Icicles under the floating panes: they grow in
// snow and in the clear nights of winter, and the day's sun takes them, with a
// drop now and then.

import { type Draw, FAST, type Pass } from '../pass';
import { Quads, later } from '../gl';
import type { SkyState } from '../state';
import { clamp, sst } from '../../../../src/weather/worker/env';
import { dropProgram, dropQuads, skyLight } from '../drops';
import type { Planner } from '../planner';

const ICE_V = `
layout(location=0) in vec4 aAt;     // its root's middle, half its width, its length (px)
layout(location=1) in vec2 aHow;    // of its own, how much is seen
out vec2 q; flat out vec4 how;
void main() {
  vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  q = vec2((k.x * 2.0 - 1.0) * 1.9, k.y * 1.02); how = vec4(aHow, aAt.zw);
  gl_Position = vec4((aAt.xy + vec2(q.x * aAt.z, q.y * aAt.w - 0.5)) / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
const ICE = `
in vec2 q; flat in vec4 how;
uniform vec3 uSky;
void main() {
  float v = q.y, own = how.x;
  if (v > 1.0) { o = vec4(0.0); return; }
  // Wide where it holds on, then slim, ringed by each freezing; a round tip.
  float w = (0.80 * pow(1.0 - v, 0.62) + 0.62 * exp(-v * how.w * 0.42)) * (1.0 + 0.09 * sin(v * how.w * 1.25 + own * 9.0) * (1.0 - v * 0.6)) + 0.10 * smoothstep(1.0, 0.94, v);
  float x = (q.x + 0.22 * sin(v * 2.6 + own * 12.0) * v) / max(w, 0.03);
  float px = 0.8 / (how.z * max(w, 0.05) * uScale);
  float cover = 1.0 - smoothstep(1.0 - px, 1.0 + px, abs(x));
  if (cover < 0.004) { o = vec4(0.0); return; }
  float side = sign(uLight.x - P.x);
  float edge = smoothstep(0.45, 1.0, abs(x)), line = exp(-pow((x - 0.42 * side) / 0.20, 2.0)), dark = exp(-pow((x + 0.15 * side) / 0.34, 2.0));
  float n = noise(vec2(q.x * 0.05 + own, v * how.w * 0.016)).r;
  float white = exp(-v * how.w * 0.30);        // full of air where it began
  vec3 L = uLightCol * uLight.z;
  vec3 c = uSky * (0.34 + 0.55 * edge - 0.16 * dark + 0.34 * white) + (uSky * 0.75 + L * 0.85) * line * (0.35 + 0.9 * n) + L * (0.18 * white + 0.9 * exp(-pow((v - 0.95) / 0.05, 2.0)));
  o = vec4(min(c, vec3(1.0)), 0.30 + 0.30 * edge + 0.30 * white) * cover * how.y;
}`;
interface Icicle { x: number; y: number; w: number; len: number; own: number; need: number }
interface Hang { x: number; y: number; r: number; v: number; own: number }

/** Seconds of a cold night until all is ice; in falling snow; and until it is gone in the sun. */
const [FREEZE_S, SNOW_S, MELT_S] = [260, 130, 55];

export class Icicles implements Pass {
  readonly id = 'icicles';
  private readonly prog = later('icicles', ICE, ICE_V);
  private readonly dropP = dropProgram();
  private quads: Quads | null = null;
  private dropQ: Quads | null = null;
  private list: Icicle[] = [];
  /** What drips from them. */
  private hangs: Hang[] = [];
  /** 0 to 1. */
  private ice = 0;
  /** Asked for by name: until when, s of the sky. */
  private until = -1;
  private changes = 0;
  private laid = -1;
  constructor(private readonly plan: Planner) {}

  /** Their places for this layout: the same for the same layout. */
  private place(s: SkyState): void {
    this.laid = s.laid;
    let seed = 4242;
    const r = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    this.list = [];
    for (const p of s.geom.panes) {
      // (Not in a dock: there they were only specks beside the titles.)
      if (!p.floating || p.clear || p.rims || p.w <= 110 || p.h <= 60) continue;
      const foot = p.y + p.h;
      if (foot > s.geom.protect.fadeTop - 36) continue;
      let x = p.x + p.w * 0.05;
      while (x < p.x + p.w * 0.97) {
        const n = 3 + Math.floor(r() * 8);
        const top = 0.45 + 0.55 * r();
        for (let i = 0; i < n && x < p.x + p.w - 8; i++) {
          const m = Math.sin((Math.PI * (i + 0.7)) / (n + 0.4));
          const len = top * (4 + 32 * m * (0.12 + 0.88 * r() ** 1.7));
          if (len > 5) this.list.push({ x, y: foot, w: clamp(len * 0.085 + 1.3, 1.5, 4), len, own: r(), need: 0.9 * r() * (1 - 0.5 * m) });
          x += 2.6 + 9 * r() ** 2;
        }
        x += 26 + 120 * r() * r() * 1.3;
      }
    }
  }

  step(s: SkyState, dt: number): void {
    const { plan } = this;
    const { mix: m } = s;
    if (this.laid !== s.laid) this.place(s);
    if (plan.has('icicles')) this.until = s.T + 90;
    if (plan.has('thaw')) this.until = -1;
    const asked = this.until > s.T;
    const out = s.out > 0.5 ? 1 : 0;
    const snow = m.snow * out;
    const rain = clamp(m.rain * 0.55 + m.heavy, 0, 1) * out;
    const cold = plan.year.cold;
    const was = this.ice;
    const freezes = Math.max(snow / SNOW_S, out * cold * (1 - s.day) * (1 - rain) * (0.4 + 0.6 * (1 - s.cover)) / FREEZE_S);
    const melts = asked ? 0 : (s.day * (1 - snow) * (0.35 + 0.65 * (1 - s.cover)) * (1 - 0.6 * cold) + rain + (1 - out) * 0.8 + (1 - cold) * (1 - snow) * 0.6) / MELT_S;
    this.ice = clamp(this.ice + ((asked ? 1 / 12 : freezes * (snow > 0.3 ? 0.7 : 0.35)) - melts * 0.6) * dt, 0, 1);
    if (this.ice < 0.02 && freezes === 0) this.ice = 0;
    if (Math.abs(this.ice - was) > 5e-5) this.changes = s.T + 1;
    this.drip(s, dt);
  }
  private drip(s: SkyState, dt: number): void {
    const r = Math.random;
    if (this.ice > 0.1 && s.day > 0.5 && s.mix.snow < 0.2 && r() < dt * 0.35) {
      const i = this.list[Math.floor(r() * this.list.length)];
      if (i && i.need < this.ice && i.len > 9) this.hangs.push({ x: i.x, y: i.y + i.len * this.long(i), r: 0.9, v: -1.6, own: r() });
    }
    for (const h of this.hangs) {
      // (Under 0: it swells first.)
      if (h.v < 0) {
        h.v = Math.min(0, h.v + dt);
        h.r += dt * 0.25;
        if (h.v === 0) h.v = 10;
      } else {
        h.v += 620 * dt;
        h.y += h.v * dt;
      }
    }
    this.hangs = this.hangs.filter((h) => h.y < s.geom.protect.solidTop);
  }
  private long(i: Icicle): number {
    return sst(i.need, i.need + 0.35, this.ice);
  }

  wants(s: SkyState): number {
    if (s.out < 0.01) return 0;
    if (this.hangs.some((h) => h.v > 0)) return FAST;
    if (this.changes > s.T || this.hangs.length) return 3;
    return this.ice > 0.01 ? 2 : 0;
  }
  front(d: Draw): boolean {
    const { s } = d;
    const uSky = skyLight(s);
    let drew = false;
    d.blend('over');
    const prog = this.prog.get();
    if (this.ice > 0.01 && prog) {
      const q = (this.quads ??= new Quads([4, 2], 128));
      q.clear();
      for (const i of this.list) {
        const l = this.long(i);
        if (l > 0.03) q.push(i.x, i.y, i.w * (0.5 + 0.5 * l), i.len * l, i.own, s.out * Math.min(1, l * 3) * 0.92);
      }
      prog.use(d, { uSky });
      q.draw();
      drew = q.n > 0;
    }
    const drop = this.dropP.get();
    if (this.hangs.length && drop) {
      const q = (this.dropQ ??= dropQuads());
      q.clear();
      for (const h of this.hangs) q.push(h.x, h.y, Math.max(0.4, h.v < 0 ? h.r : h.r * 0.9), h.v > 60 ? 2.6 : 1.3, s.out * 0.9, h.own);
      drop.use(d, { uSky });
      q.draw();
      drew = true;
    }
    return drew;
  }
}
