// Shooting stars: a white head with a wake that burns out behind it, now and
// then a flare before the end, and after the brighter ones a pale train that
// hangs in the high winds, bends and is gone. Seldom a fireball, slow and
// broken in pieces; on a few nights of the year a shower of them from one
// place in the sky. The panes' iron gleams where they pass.

import { type Draw, FAST, type Pass } from '../pass';
import { Quads, later } from '../gl';
import type { Rgb, SkyState } from '../state';
import { clamp, sst } from '../../../../src/weather/worker/env';
import { type Life, openSky } from '../life/life';

const VERT = `
layout(location=0) in vec4 aWay;    // from, to (px)
layout(location=1) in vec4 aHow;    // the head's place along it, its pace, brightness, how long the train hangs (s)
layout(location=2) in vec4 aCol;    // the head's colour; its size
layout(location=3) in vec2 aOwn;    // of its own; how far it flares
out vec2 q; flat out vec4 how; flat out vec4 col; flat out vec3 own; flat out vec2 dir;
void main() {
  vec2 e = aWay.zw - aWay.xy; float n = length(e); dir = e / n;
  float wide = 34.0 + aCol.w * 26.0;
  float a = mix(-wide, n + wide, float(gl_VertexID & 1)), b = mix(-wide, wide, float(gl_VertexID >> 1));
  q = vec2(a, b); how = aHow; col = aCol; own = vec3(aOwn, n);
  gl_Position = vec4((aWay.xy + dir * a + vec2(-dir.y, dir.x) * b) / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
const FRAG = `
in vec2 q; flat in vec4 how; flat in vec4 col; flat in vec3 own; flat in vec2 dir;
// How it burns along its way: comes up quickly, grows, flares, and is spent.
float burn(float u) { return smoothstep(0.0, 0.16, u) * (0.55 + 0.45 * u) * (1.0 - smoothstep(0.86, 1.0, u)) + own.y * exp(-pow((u - 0.76) / 0.035, 2.0)); }
void main() {
  float s = q.x, n = q.y, head = how.x, size = col.w;
  float past = (head - s) / how.y;                 // seconds since it was here
  float at = burn(sat(s / own.z)), now = burn(sat(head / own.z)) * step(head, own.z);
  vec3 c = vec3(0.0);
  if (past > 0.0) {
    // The wake: a thread, brightest at the head.
    float w = 0.55 + 0.85 * size * exp(-past * 5.0);
    float back = exp(-past * how.y / (74.0 + 60.0 * size));
    c += mix(col.rgb, vec3(1.0), 0.55 * back) * at * step(s, own.z) * step(0.0, s) * (0.95 * back * back + 0.40 * back) * exp(-n * n / (w * w));
    c += col.rgb * at * step(s, own.z) * back * 0.16 * exp(-n * n / (22.0 * size * size + 6.0));
    // Grains fall off it and glow a moment longer.
    float g = noise(vec2(s * 0.021 + own.x, n * 0.05)).r;
    c += col.rgb * at * step(s, own.z) * smoothstep(0.66, 0.86, g) * exp(-past * 4.5) * 0.35 * size * exp(-n * n / 7.0);
    // The train: it widens, and the winds up there carry it different ways.
    if (how.w > 0.0) {
      float bend = (noise(vec2(s * 0.0016 + own.x, 0.3 + past * 0.004)).r - 0.5) * past * 15.0 + (noise(vec2(s * 0.006, own.x + past * 0.006)).g - 0.5) * min(past, 1.6) * 2.4;
      float tw = 0.9 + past * 1.1 * size, d = (n - bend) / tw;
      float knots = 0.45 + 1.0 * noise(vec2(s * 0.004 + own.x * 2.0, past * 0.01)).g;
      float k = at * step(0.0, s) * step(s, own.z) * smoothstep(0.0, 0.25, past) * exp(-past / how.w) / (0.7 + 0.5 * tw);
      c += mix(vec3(0.50, 0.86, 0.80), col.rgb, 0.35) * k * knots * 0.42 * exp(-d * d);
    }
  }
  // The head, and its light in the air.
  vec2 r = vec2(s - head, n);
  float d2 = dot(r, r);
  c += now * (vec3(1.0) * 1.15 * exp(-d2 / (1.5 + 2.6 * size * size)) + col.rgb * 0.34 * exp(-d2 / (18.0 + 90.0 * size * size)) + col.rgb * 0.05 * size * exp(-length(r) / (16.0 + 20.0 * size))) * (1.0 - smoothstep(0.55, 1.0, length(r) / (32.0 + size * 26.0)));
  vec2 p = P;
  c *= how.z * band(p.x);
  o = dithered(vec4(c, luma(c) * 0.55));
}`;

interface Meteor {
  x: number;
  y: number;
  /** Its way, px, and its direction. */
  dx: number;
  dy: number;
  len: number;
  v: number;
  t: number;
  k: number;
  train: number;
  size: number;
  flare: number;
  color: Rgb;
  own: number;
  /** A fireball breaks here (share of its way; 2: never). */
  breaks: number;
}
const COLORS: readonly Rgb[] = [[0.74, 0.86, 1], [0.74, 0.86, 1], [0.86, 0.92, 1], [1, 0.86, 0.62], [0.66, 1, 0.84]];

export class Meteors implements Pass {
  readonly id = 'meteors';
  private readonly prog = later('meteors', FRAG, VERT);
  private quads: Quads | null = null;
  private list: Meteor[] = [];
  /** A shower: seconds left of it, until its next star, and the place they come from. */
  private rain = { left: 0, next: 0, x: 0, y: 0 };
  constructor(private readonly life: Life) {}

  private launch(s: SkyState, o: { from?: [number, number]; ball?: boolean; small?: boolean } = {}): void {
    const { W, H } = s.geom;
    const r = Math.random;
    const R = (a: number, b: number): number => a + (b - a) * r();
    let x: number, y: number, a: number;
    if (o.from) {
      // Away from the one place, the longer the farther off.
      a = R(0.12, 0.88) * Math.PI;
      const far = R(0.12, 0.6) * W;
      [x, y] = [o.from[0] + Math.cos(a) * far, o.from[1] + Math.sin(a) * far * 0.55];
      a = Math.atan2(y - o.from[1], x - o.from[0]);
    } else {
      const ltr = r() < 0.35;
      a = R(0.05, 0.2) * Math.PI;
      if (!ltr) a = Math.PI - a;
      [x, y] = [W * (ltr ? R(0.38, 0.62) : R(0.66, 1.02)), H * R(0.02, 0.24)];
      // (The one to remember goes right through the open sky.)
      if (o.ball) {
        const [from, to] = openSky(s);
        [x, y] = [ltr ? from + (to - from) * R(-0.15, 0.1) : to + (to - from) * R(-0.05, 0.12), H * R(0.04, 0.14)];
      }
    }
    // (Most are small and quick; one in seven is a thing to remember.)
    const m = o.ball ? 1 : o.small ? r() * 0.4 : r() ** 2.6;
    const len = o.ball ? R(0.3, 0.38) * W : R(210, 330) + m * 420;
    this.list.push({
      x, y, dx: Math.cos(a), dy: Math.sin(a), len, v: o.ball ? R(330, 430) : R(640, 1080) * (1 - 0.25 * m), t: 0,
      k: o.ball ? 1.25 : 0.72 + 0.45 * m, train: o.ball ? 5.5 : m > 0.35 ? 0.7 + m * 2 : 0.25, size: o.ball ? 2.3 : 0.55 + 0.7 * m, flare: o.ball ? 1.2 : r() < 0.4 ? R(0.3, 1) * (0.5 + m) : 0,
      color: o.ball ? [0.62, 1, 0.72] : COLORS[Math.floor(r() * COLORS.length)]!, own: r() * 10, breaks: o.ball ? R(0.6, 0.7) : 2,
    });
  }

  step(s: SkyState, dt: number): void {
    const { life, rain, list } = this;
    const { W, H } = s.geom;
    if (life.has('shoot')) this.launch(s);
    if (life.has('twin')) {
      // Two that were one: side by side, the second a breath behind.
      this.launch(s);
      const a = list[list.length - 1]!;
      const [x, y] = [a.x - a.dy * 26 - a.dx * 70, a.y + a.dx * 26 - a.dy * 70];
      list.push({ ...a, x, y, k: a.k * 0.8, len: a.len * 0.86, t: -0.22, size: a.size * 0.8, own: a.own + 3, flare: 0 });
    }
    if (life.has('fireball')) this.launch(s, { ball: true });
    if (life.has('shower')) Object.assign(rain, { left: 34 + 16 * Math.random(), next: 0, x: W * (0.7 + 0.16 * Math.random()), y: -H * 0.12 });
    if (rain.left > 0) {
      rain.left -= dt;
      rain.next -= dt;
      if (rain.next <= 0) {
        this.launch(s, { from: [rain.x, rain.y], small: Math.random() < 0.6 });
        // They come in pairs and handfuls, and then none for a while.
        rain.next = Math.random() < 0.35 ? 0.15 + 0.5 * Math.random() : 1.2 + 3 * Math.random();
      }
    }
    if (!list.length) return;
    for (const m of [...list]) {
      m.t += dt;
      if (m.t < 0) continue;
      const go = m.v * m.t;
      if (go < m.len) {
        const u = go / m.len;
        const [x, y] = [m.x + m.dx * go, m.y + m.dy * go];
        const k = m.k * sst(0, 0.16, u) * (0.6 + 0.4 * u) * clamp(m.size, 0.5, 1.6) * this.sees(s);
        s.sparks.push({ x, y, r: 60 + 70 * m.size, k: Math.min(1.1, k * 1.1), color: m.color });
        if (u > m.breaks) {
          m.breaks = 2;
          for (let i = 0; i < 5; i++) {
            const a = Math.atan2(m.dy, m.dx) + (Math.random() - 0.5) * 0.16;
            list.push({ ...m, x, y, dx: Math.cos(a), dy: Math.sin(a), len: (m.len - go) * (0.5 + 0.55 * Math.random()), v: m.v * (0.62 + 0.4 * Math.random()), t: 0, k: 0.8, size: 0.5 + 0.35 * Math.random(), flare: 0, train: 0.9, color: [1, 0.72, 0.4], own: Math.random() * 10 });
          }
        }
      }
    }
    this.list = list.filter((m) => m.t < m.len / m.v + Math.max(0.6, m.train * 3.4));
  }
  private sees(s: SkyState): number {
    return s.out * clamp((s.dark + s.moonlit) * s.stars * 1.2, 0.25, 1) * (1 - sst(0.5, 0.95, s.cover)) * (1 - 0.7 * s.mix.fog);
  }
  wants(): number {
    return this.list.length ? FAST : 0;
  }
  back(d: Draw): void {
    const prog = this.prog.get();
    if (!prog) return;
    const q = (this.quads ??= new Quads([4, 4, 4, 2], 16));
    const k = this.sees(d.s);
    q.clear();
    for (const m of this.list) if (m.t > 0) q.push(m.x, m.y, m.x + m.dx * m.len, m.y + m.dy * m.len, m.v * m.t, m.v, m.k * k, m.train, ...m.color, m.size, m.own, m.flare);
    d.blend('over');
    prog.use(d);
    q.draw();
  }
}
