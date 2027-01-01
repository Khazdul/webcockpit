// Shooting stars, far off: a point no larger than a star that draws a thin,
// tapering line nearly across the window, and is gone. One at a time, whatever
// asks for them. Very seldom a fireball: it breaks, and its pieces fly on
// side by side, each braked by the air in its own way, until they are burnt out.
//
// All of a flight follows from its clock: the air brakes it (`v`, `k`), so where
// it is at any time, and when it was at any place, are both known. No picture
// depends on the one before.

import { type Draw, FAST, type Pass } from '../pass';
import { Quads, later } from '../gl';
import type { Rgb, SkyState } from '../state';
import { clamp, sst } from '../../../../src/weather/worker/env';
import type { Planner } from '../planner';
import { openSky } from '../clear';

const VERT = `
layout(location=0) in vec4 aWay;    // from, to (px)
layout(location=1) in vec4 aGo;     // its clock (s), its pace at the start (px/s), how the air brakes it (1/s), brightness
layout(location=2) in vec4 aCol;    // colour, size
layout(location=3) in vec4 aBurn;   // over which share of its way it comes up, from which it burns out (1: not), its swell, and when that is (s)
layout(location=4) in vec4 aOwn;    // of its own, how much of its line hangs on, how far its way bends down at its end (px), how long the swell is (s)
out vec2 q; flat out vec4 go; flat out vec4 col; flat out vec4 lit; flat out vec4 own; flat out vec3 more;
void main() {
  vec2 e = aWay.zw - aWay.xy; float n = length(e); vec2 dir = e / n;
  float head = aGo.y / aGo.z * (1.0 - exp(-aGo.z * aGo.x)), wide = 6.0 + aCol.w * 26.0, side = wide + abs(aOwn.z) + aBurn.z * 70.0 * step(1.0, aCol.w) + (aOwn.y > 0.0 ? 40.0 : 0.0);
  // (Only as much of the way as shows anything.)
  float a = mix(max(0.0, head - aGo.y * (aOwn.y > 0.0 ? 9.0 : 2.2)) - side, min(head, n) + side, float(gl_VertexID & 1)), b = mix(-side, side, float(gl_VertexID >> 1));
  q = vec2(a, b); go = aGo; col = aCol; lit = aBurn; own = vec4(aOwn.xy, n, wide); more = vec3(aOwn.zw * vec2(sign(dir.x), 1.0), side);
  gl_Position = vec4((aWay.xy + dir * a + vec2(-dir.y, dir.x) * b) / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
const ALONG = 0.0042;
const FRAG = `
in vec2 q; flat in vec4 go; flat in vec4 col; flat in vec4 lit; flat in vec4 own; flat in vec3 more;
float when(float s) { return -log(max(1.0 - s * go.z / go.y, 0.02)) / go.z; }
// (Goes on from the fireball into its first piece.)
float along(float s) { return s * ${ALONG} + own.x; }
// How it burns along its way: comes up slowly, wavers a little, swells once, is spent.
float burn(float s, float t) {
  float u = s / own.z, d = (t - lit.w) / more.y;
  float e = 1.0 - smoothstep(lit.y, 1.0, u);
  return (lit.x > 0.0 ? smoothstep(0.0, lit.x, u) : 1.0) * (lit.y < 1.0 ? e * (0.4 + 0.6 * e) : 1.0) * (0.86 + 0.28 * noise(vec2(along(s) * 0.21, 0.3)).r) * (1.0 + lit.z * exp(-d * d));
}
// No way is as straight as a ruler.
float bow(float s) { float u = s / own.z; return more.x * u * u; }
void main() {
  float s = q.x, n = q.y - bow(q.x), size = col.w, head = go.y / go.z * (1.0 - exp(-go.z * go.x));
  vec3 c = vec3(0.0);
  if (s > 0.0 && s < own.z && s < head) {
    float t = when(s), past = go.x - t, at = burn(s, t);
    // The line: short and light behind the head, then long and thin.
    float near = exp(-past / 0.055), far = exp(-past / 0.30), w = 0.92 + 0.42 * size * near;
    float line = exp(-n * n / (w * w)) * smoothstep(0.0, 9.0, head - s);
    c += (mix(col.rgb, vec3(1.0), 0.6 * near) * 0.62 * near + col.rgb * 0.36 * far * far + col.rgb * 0.13 * far) * at * line;
    // What a large one leaves: the air itself glows on, evenly; the wind up there takes it along, and it goes out.
    if (own.y > 0.0) {
      float o = 1.3 + 0.9 * min(past, 4.0), by = (n - past * (2.2 + 2.6 * sin(along(s)) + 1.1 * sin(along(s) * 2.4 + 1.0))) / o;
      c += mix(col.rgb, vec3(0.45, 0.80, 0.78), 0.5) * at * own.y * smoothstep(0.0, 0.4, past) * exp(-past / 2.1) / o * exp(-by * by);
    }
  }
  if (head < own.z) {
    // The light round the head, small and soft.
    vec2 r = vec2(s - head + 2.0, q.y - bow(head)); float d = dot(r, r), now = burn(head, go.x), l = length(r) / own.w;
    c += now * (mix(col.rgb, vec3(1.0), 0.5) * 0.34 * exp(-d / (1.4 + 1.8 * size * size)) + col.rgb * (0.075 * exp(-d / (10.0 + 46.0 * size * size)) + 0.022 * size * exp(-l * 4.5))) * (1.0 - smoothstep(0.5, 1.0, l));
    // Where it breaks the air lights up round it, softly.
    if (size > 1.0) { float g = (go.x - lit.w) / more.y; l = length(r) / more.z; c += col.rgb * lit.z * 0.11 * exp(-g * g) * exp(-l * l * 7.0) * (1.0 - smoothstep(0.6, 1.0, l)); }
  }
  c *= go.w * held(P);
  o = dithered(vec4(c, luma(c) * 0.5));
}`;

interface Meteor {
  x: number;
  y: number;
  dx: number;
  dy: number;
  /** Its way, px; its pace at the start, px/s; how the air brakes it, 1/s; its clock, s, and when its way is done. */
  len: number;
  v: number;
  k: number;
  t: number;
  end: number;
  bright: number;
  size: number;
  color: Rgb;
  up: number;
  out: number;
  swell: number;
  swellAt: number;
  swellFor: number;
  /** How far its way has bent down where it ends, px. */
  bow: number;
  hangs: number;
  own: number;
  /** The panes' iron gleams so much where it passes. */
  gleam: number;
  /** At the end of its way it breaks. */
  breaks: boolean;
}
const COLORS: readonly Rgb[] = [[0.78, 0.88, 1], [0.78, 0.88, 1], [0.88, 0.93, 1], [1, 0.90, 0.74]];
const BALL: Rgb = [0.70, 0.96, 0.84];
const EMBER: Rgb = [1, 0.76, 0.50];
/** The pieces, the first of them the fireball itself: how far each flies (shares of the window's width), how much farther it would
 *  come if it did not burn out (the less, the harder it is braked), beside the others (radians), how far it sinks (of its way), how bright. */
const PIECES: readonly (readonly [number, number, number, number, number])[] = [
  [0.47, 1.30, 0, 0.012, 1],
  [0.43, 1.24, 0.013, 0.014, 0.74],
  [0.35, 1.20, -0.031, 0.010, 0.62],
  [0.39, 1.16, 0.034, 0.022, 0.55],
  [0.15, 1.30, -0.014, 0, 0.60],
  [0.30, 1.05, 0.019, 0.055, 0.66],
  [0.22, 1.03, 0.004, 0.085, 0.46],
];
/** Seconds that its line is seen after it. */
const AFTER = 1.7;
const R = (a: number, b: number): number => a + (b - a) * Math.random();
/** Its way in `s` seconds, at the end with `slow` of its first pace. */
const pace = (len: number, s: number, slow: number): { v: number; k: number; end: number } => {
  const k = -Math.log(slow) / s;
  return { v: (len * k) / (1 - slow), k, end: s };
};

export class Meteors implements Pass {
  readonly id = 'meteors';
  private readonly prog = later('meteors', FRAG, VERT);
  private quads: Quads | null = null;
  private list: Meteor[] = [];
  /** Asked for while another is there: it waits until that one is gone. */
  private next: 'shoot' | 'fireball' | null = null;
  constructor(private readonly plan: Planner) {}

  private shoot(s: SkyState): void {
    const { W, H } = s.geom;
    const [from, open] = openSky(s);
    const ltr = Math.random() < 0.4;
    // From the one side to the other; the last of it is often lost in the dark by the text.
    const [x0, x1] = [from - (W - from) * R(-0.06, 0.25), W * R(0.93, 1.05)];
    const [x, to] = ltr ? [x0, x1] : [x1, x0];
    // (Some nearly level, some steep; none down into the land.)
    const a = Math.min(R(0.11, 0.42), Math.atan((0.52 * H) / Math.abs(to - x)));
    const len = Math.abs(to - x) / Math.cos(a);
    const go = pace(len, R(1.7, 2.3), R(0.55, 0.75));
    const m = Math.random() ** 2;
    // (It is at its brightest in the free sky, not behind the dock beside that.)
    const mid = open < W ? clamp(Math.abs(from + (open - from) * R(0.3, 0.7) - x) / Math.abs(to - x), 0.2, 0.8) * len : 0;
    const swellAt = mid ? -Math.log(1 - (mid * go.k) / go.v) / go.k : go.end * R(0.52, 0.72);
    this.list.push({
      x, y: H * R(0.03, 0.2), dx: Math.sign(to - x) * Math.cos(a), dy: Math.sin(a), len, ...go, t: 0,
      bright: 0.44 + 0.22 * m, size: 0.42 + 0.3 * m, color: COLORS[Math.floor(Math.random() * COLORS.length)]!,
      up: R(0.2, 0.34), out: R(0.68, 0.84), swell: R(0.45, 1.05), swellAt, swellFor: go.end * R(0.13, 0.24), bow: len * R(0.006, 0.03), hangs: 0, own: Math.random() * 10, gleam: 0.28, breaks: false,
    });
  }
  private ball(s: SkyState): void {
    const { W, H } = s.geom;
    const [from, to] = openSky(s);
    const open = W - from, dock = to < W;
    const ltr = !dock && Math.random() < 0.35;
    const a = R(0.12, 0.24);
    const len = (dock ? W * 1.01 - to + (to - from) * R(0.05, 0.2) : open * R(0.44, 0.52)) / Math.cos(a);
    // (Beside a dock it breaks where the free sky begins, and its pieces go on through that.)
    const go = pace(len, 1.5, 0.82);
    this.list.push({
      x: ltr ? from - open * 0.08 : W * 1.01, y: H * R(0.05, 0.13), dx: (ltr ? 1 : -1) * Math.cos(a), dy: Math.sin(a), len, ...go, t: 0,
      bright: 0.95, size: 1.15, color: BALL, up: 0.5, out: 1, swell: 0.4, swellAt: go.end, swellFor: 0.34, bow: 0, hangs: 0.15, own: Math.random() * 10, gleam: 0.5, breaks: true,
    });
  }
  /** Its pieces go on from where it was, as fast as it was; the light ones are braked first, and burn out first. */
  private broken(s: SkyState, m: Meteor): void {
    const [x, y] = [m.x + m.dx * m.len, m.y + m.dy * m.len];
    const v = m.v * Math.exp(-m.k * m.end);
    const a = Math.atan2(m.dy, Math.abs(m.dx));
    PIECES.forEach(([far, more, beside, sinks, bright], i) => {
      const lead = i === 0;
      const len = s.geom.W * far * (lead ? 1 : R(0.9, 1.1));
      const k = v / (len * more);
      const b = a + beside * R(0.75, 1.25);
      this.list.push({
        x, y, dx: Math.sign(m.dx) * Math.cos(b), dy: Math.sin(b), len, v, k, end: -Math.log(1 - 1 / more) / k, t: m.t - m.end,
        bright: lead ? m.bright : bright * R(0.9, 1.1), size: lead ? m.size : R(0.4, 0.62), color: lead ? m.color : EMBER,
        up: lead ? 0 : 0.1 / far, out: lead ? 0.2 : R(0.3, 0.5), swell: lead ? m.swell : 0, swellAt: 0, swellFor: m.swellFor, bow: len * sinks, hangs: lead ? 0.15 : 0, own: lead ? m.own + m.len * ALONG : Math.random() * 10, gleam: lead ? 0.4 : 0, breaks: false,
      });
    });
  }

  step(s: SkyState, dt: number): void {
    const { plan } = this;
    if (plan.has('shoot')) this.next ??= 'shoot';
    if (plan.has('fireball')) this.next = 'fireball';
    if (this.next && !this.list.length) {
      this.next === 'shoot' ? this.shoot(s) : this.ball(s);
      this.next = null;
    }
    if (!this.list.length) return;
    const sees = this.sees(s);
    for (const m of [...this.list]) {
      m.t += dt;
      if (m.t >= m.end) {
        if (m.breaks) (m.breaks = false), this.broken(s, m);
        continue;
      }
      if (!m.gleam) continue;
      const go = (m.v / m.k) * (1 - Math.exp(-m.k * m.t));
      const u = go / m.len;
      const k = m.gleam * (m.up ? sst(0, m.up, u) : 1) * (m.out < 1 ? 1 - sst(m.out, 1, u) : 1) * sees;
      s.sparks.push({ x: m.x + m.dx * go, y: m.y + m.dy * go, r: 70 + 50 * m.size, k, color: m.color });
    }
    this.list = this.list.filter((m) => m.t < m.end + (m.hangs ? 9 : AFTER));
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
    const q = (this.quads ??= new Quads([4, 4, 4, 4, 4], 16));
    const k = this.sees(d.s);
    q.clear();
    for (const m of this.list) if (m.t > 0) q.push(m.x, m.y, m.x + m.dx * m.len, m.y + m.dy * m.len, m.t, m.v, m.k, m.bright * k, ...m.color, m.size, m.up, m.out, m.swell, m.swellAt, m.own, m.hangs, m.bow, m.swellFor);
    d.blend('over');
    prog.use(d);
    q.draw();
  }
}
