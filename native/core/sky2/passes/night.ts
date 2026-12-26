// The small lights and wings of a summer night: fireflies low over the
// ground, each with its own slow signal, whose light falls on iron near by;
// and moths that cannot leave the lamp at a pane's hood alone.

import { type Draw, FAST, type Pass } from '../pass';
import { Quads, later } from '../gl';
import type { SkyState } from '../state';
import { clamp, sst } from '../../../../src/weather/worker/env';
import { type Seat, seated, seats } from '../life/clear';
import type { Life } from '../life/life';

const GLOW_V = `
layout(location=0) in vec4 aAt;     // x, y, how big (px), how bright
layout(location=1) in vec4 aHow;    // how sharp, the way it goes (px), warmth
out vec2 q; flat out vec4 c; flat out vec3 way;
void main() {
  float r = aAt.z * 11.0;
  q = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * r;
  c = vec4(aAt.w * band(aAt.x), aAt.z, aHow.x, aHow.w); way = vec3(aHow.yz, 0.0);
  gl_Position = vec4((aAt.xy + q) / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
const GLOW = `
in vec2 q; flat in vec4 c; flat in vec3 way;
void main() {
  // (Drawn out along its way: the light is on while it flies.)
  vec2 e = way.xy; float t = sat(dot(q, e) / max(dot(e, e), 1e-3)); vec2 r = q - e * t;
  float d = length(r) / c.y;
  float core = exp(-d * d * mix(0.5, 2.6, c.z)) * mix(0.5, 1.15, c.z), halo = 0.34 * exp(-d * 0.8) + 0.11 * exp(-d * 0.34);
  halo *= 1.0 - smoothstep(7.5, 11.0, length(q) / c.y);
  vec3 hue = mix(vec3(0.62, 1.0, 0.22), vec3(1.0, 0.86, 0.30), c.w);
  vec3 l = (mix(hue, vec3(1.0, 1.0, 0.82), 0.65) * core + hue * halo) * c.x;
  o = dithered(vec4(l, luma(l) * 0.5));
}`;
const MOTH_V = `
layout(location=0) in vec4 aAt;     // x, y, half its span (px), which way it goes
layout(location=1) in vec4 aHow;    // the wings (0 shut … 1 open), the light on it, how much is seen, its kind
out vec2 q; flat out vec4 how;
void main() {
  vec2 k = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * 1.5;
  float c = cos(aAt.w), s = sin(aAt.w);
  q = k; how = aHow;
  gl_Position = vec4((aAt.xy + mat2(c, s, -s, c) * k * aAt.z) / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
const MOTH = `
in vec2 q; flat in vec4 how;
void main() {
  // Up is where it goes; the wings close towards the body.
  float open = max(how.x, 0.10);
  vec2 p = vec2(abs(q.x) / open, q.y);
  // The fore wing: a wide triangle with a round hind edge; the hind wing under it.
  vec2 a = p - vec2(0.46, -0.16); a = mat2(0.90, 0.44, -0.44, 0.90) * a;
  float fore = length(a / vec2(0.55, 0.30)) - 1.0;
  float hind = length((p - vec2(0.30, 0.26)) / vec2(0.34, 0.33)) - 1.0;
  float w = fwidth(q.y) * 3.2;
  float f = 1.0 - smoothstep(-w, w, fore), h = 1.0 - smoothstep(-w, w, hind);
  float body = 1.0 - smoothstep(0.7, 1.3, length(vec2(q.x / 0.085, (q.y - 0.06) / 0.36)));
  float cover = max(max(f, h), body);
  if (cover < 0.01) { o = vec4(0.0); return; }
  float bars = 0.80 + 0.20 * sin(p.y * 17.0 + p.x * 9.0 + how.w * 5.0), dust = 0.85 + 0.3 * noise(q * 0.09 + how.w).r;
  float eye = smoothstep(0.17, 0.10, length(p - vec2(0.50, -0.14)));
  vec3 c = mix(vec3(0.78, 0.68, 0.52), vec3(0.92, 0.88, 0.80), fract(how.w * 3.7));
  c = c * bars * dust * mix(0.72, 1.0, f); c = mix(c, vec3(0.30, 0.22, 0.16), eye * 0.7); c = mix(c, vec3(0.42, 0.34, 0.26), body);
  vec3 l = c * (uAmbient * 0.9 + 0.05 + vec3(1.0, 0.72, 0.42) * how.y);
  o = vec4(l, 1.0) * cover * how.z;
}`;

interface Fly { x: number; y: number; vx: number; vy: number; z: number; ph: number; every: number; warm: number; to: number }
interface Moth { x: number; y: number; vx: number; vy: number; size: number; ph: number; a: number; sits: number; kind: number; own: number }

export class Night implements Pass {
  readonly id = 'night';
  private readonly glow = later('fireflies', GLOW, GLOW_V);
  private readonly moth = later('moths', MOTH, MOTH_V);
  private quads: Quads | null = null;
  private wings: Quads | null = null;
  private flies: Fly[] = [];
  private fly = { t: 0, life: 0 };
  private moths: Moth[] = [];
  private lamp: { t: number; life: number; at: Seat; x: number } | null = null;
  constructor(private readonly life: Life) {}

  step(s: SkyState, dt: number): void {
    const { life } = this;
    const { W, H } = s.geom;
    const r = Math.random;
    if (life.has('fireflies')) {
      if (this.fly.t >= this.fly.life) this.flies = [];
      this.fly = { t: this.flies.length ? 8 : 0, life: 130 + 90 * r() };
      for (let i = this.flies.length; i < 38; i++) this.flies.push({ x: W * (0.45 + 0.55 * r()), y: H * (0.5 + 0.42 * Math.sqrt(r())), vx: 0, vy: 0, z: r() ** 1.6, ph: r(), every: 2.8 + 2.6 * r(), warm: r() ** 2, to: 0 });
    }
    if (this.fly.t < this.fly.life) {
      this.fly.t += dt;
      const gone = s.out < 0.3 || s.day > 0.5 || s.mix.rain > 0.4;
      if (gone) this.fly.life = Math.min(this.fly.life, this.fly.t + 4);
      const T = s.T;
      const lit: { x: number; y: number; k: number }[] = [];
      for (const f of this.flies) {
        f.to -= dt;
        const near = 0.35 + 0.65 * f.z;
        if (f.to <= 0) {
          f.to = 1.2 + 2.6 * r();
          const a = r() * 6.28;
          // They keep low, and to their own place.
          [f.vx, f.vy] = [Math.cos(a) * 20 * near + s.wind.v * 0.05, Math.sin(a) * 11 * near + (f.y < H * 0.52 ? 7 : f.y > H * 0.9 ? -9 : 0)];
        }
        const k = Math.min(1, dt * 1.1);
        f.x += (f.vx + Math.sin(T * 1.3 + f.ph * 40) * 5) * dt;
        f.y += (f.vy + Math.cos(T * 1.7 + f.ph * 30) * 4 - 16 * near * this.shines(f, T) ** 2) * dt;
        f.vx *= 1 - 0.25 * k;
        if (f.x < W * 0.42 || f.x > W + 20) f.vx = f.x > W ? -20 : 20;
        const b = this.shines(f, T) * this.sees(s) * near;
        if (b > 0.25) lit.push({ x: f.x, y: f.y, k: b });
      }
      lit.sort((a, b) => b.k - a.k);
      for (const l of lit.slice(0, 4)) s.sparks.push({ x: l.x, y: l.y, r: 66, k: 0.55 * l.k, color: [0.7, 1, 0.3] });
    } else if (this.flies.length) this.flies = [];
    this.stepMoths(s, dt);
  }
  /** A firefly's own light now: up quickly, down slowly, dark for long. */
  private shines(f: Fly, T: number): number {
    const u = ((T / f.every + f.ph) % 1) * f.every;
    return sst(0, 0.28, u) * (1 - sst(0.42, 1.35, u)) * (0.75 + 0.25 * Math.sin(T * 0.13 + f.ph * 20));
  }
  private sees(s: SkyState): number {
    const { t, life } = this.fly;
    return sst(0, 14, t) * (1 - sst(life - 14, life, t)) * s.out * (1 - s.day) * (1 - 0.6 * s.mix.fog);
  }

  private stepMoths(s: SkyState, dt: number): void {
    const r = Math.random;
    if (this.life.has('moths')) {
      const all = seats(s, 42, 46);
      const at = all[Math.floor(r() * all.length)];
      if (at) {
        const x = at.x0 + (at.x1 - at.x0) * r();
        this.lamp = { t: 0, life: 45 + 40 * r(), at, x };
        this.moths = Array.from({ length: 1 + Math.floor(r() * 2.6) }, () => ({ x: x + (r() < 0.5 ? -1 : 1) * (60 + 60 * r()), y: at.y - 50 - 40 * r(), vx: 0, vy: 0, size: 5.5 + 3.5 * r(), ph: r() * 6, a: 0, sits: 0, kind: r(), own: r() * 100 }));
      }
    }
    const { lamp } = this;
    if (!lamp) return;
    lamp.t += dt;
    if (s.day > 0.6 || s.out < 0.3 || !seated(s, lamp.at, lamp.x, 30, 40)) lamp.life = Math.min(lamp.life, lamp.t + 1.5);
    if (lamp.t > lamp.life) return void ([this.lamp, this.moths] = [null, []]);
    const T = s.T;
    for (const m of this.moths) {
      if (m.sits > 0) {
        m.sits -= dt;
        m.a *= 1 - Math.min(1, dt * 6);
        if (m.sits <= 0) m.vy = -90;
        continue;
      }
      // Round and round, never quite a circle: it steers by the lamp and is always wrong.
      const [dx, dy] = [lamp.x - m.x, lamp.at.y + 4 - m.y];
      const d = Math.hypot(dx, dy) + 1;
      const turn = Math.sin(T * 0.7 + m.own) > 0 ? 1 : -1;
      const pull = 260 * clamp(d / 38, 0.35, 2.4);
      const j = 480;
      m.vx += ((dx / d) * pull - (dy / d) * 230 * turn + (r() - 0.5) * j * 3) * dt;
      m.vy += ((dy / d) * pull + (dx / d) * 230 * turn + (r() - 0.5) * j * 3) * dt;
      // (Over the edge, never down over what is written in the pane.)
      if (m.y > lamp.at.y - 3) m.vy -= 900 * dt;
      const v = Math.hypot(m.vx, m.vy);
      const most = 95;
      if (v > most) (m.vx *= most / v), (m.vy *= most / v);
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.a = Math.atan2(m.vx, -m.vy);
      m.ph += dt * 58;
      if (lamp.t > 6 && Math.abs(m.y - lamp.at.y) < 5 && r() < dt * 1.4) {
        [m.sits, m.y, m.vx, m.vy] = [2 + 5 * r(), lamp.at.y - m.size * 0.2, 0, 0];
      }
    }
  }

  wants(s: SkyState): number {
    return this.lamp || (this.flies.length && this.sees(s) > 0.003) ? FAST : 0;
  }
  back(d: Draw): void {
    const { s } = d;
    const k = this.sees(s);
    const glow = this.glow.get();
    if (!this.flies.length || k < 0.003 || !glow) return;
    const q = (this.quads ??= new Quads([4, 4], 40));
    q.clear();
    for (const f of this.flies) {
      const b = this.shines(f, s.T) * k;
      // (The nearest are out of focus: big and soft.)
      const near = f.z > 0.82 ? (f.z - 0.82) / 0.18 : 0;
      if (b > 0.004) q.push(f.x, f.y, 1.15 + 1.5 * f.z + near * 2.4, b * (0.6 + 0.6 * f.z) * (1 - 0.55 * near), 1 - near, -f.vx * 0.05, (16 * f.z - f.vy) * 0.05, f.warm);
    }
    d.blend('over');
    glow.use(d);
    q.draw();
  }
  front(d: Draw): boolean {
    const { lamp } = this;
    const moth = this.moth.get();
    if (!lamp || !moth) return false;
    const { s } = d;
    const show = sst(0, 1.5, lamp.t) * (1 - sst(lamp.life - 1.5, lamp.life, lamp.t)) * s.out;
    const q = (this.wings ??= new Quads([4, 4], 8));
    q.clear();
    for (const m of this.moths) {
      const open = m.sits > 0 ? 0.62 + 0.3 * Math.sin(s.T * 1.6 + m.own) : 0.18 + 0.82 * Math.abs(Math.sin(m.ph));
      const near = Math.exp(-Math.hypot(m.x - lamp.x, m.y - lamp.at.y) / 60);
      q.push(m.x, m.y, m.size, m.sits > 0 ? 0 : m.a, open, 0.15 + 0.75 * near, show * 0.95, m.kind);
    }
    d.blend('over');
    moth.use(d);
    q.draw();
    return true;
  }
}
