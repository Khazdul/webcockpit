// What the wind carries: autumn leaves that turn over and rock as they fall
// (a few stay on a pane's edge, more gather in the corner by the dock until a
// gust takes them), blossom in spring, thistledown in summer, dust in the
// sun's rays. All of it behind the text and the glass.

import { type Draw, FAST, type Pass, SLOW } from '../pass';
import { Program, Quads } from '../gl';
import type { Rgb, SkyState } from '../state';
import { clamp, lerp, sst } from '../../../../src/weather/worker/env';
import { type Ledge, type Life, ledges } from '../life/life';

const LEAF_V = `
layout(location=0) in vec4 aAt;     // x, y, half its length (px), its kind
layout(location=1) in vec4 aTurn;   // how it is turned: round the eye's line, tipped, rolled; of its own
layout(location=2) in vec4 aCol;    // colour, how much is seen
layout(location=3) in vec2 aHow;    // out of focus (px); its shadow on what it lies on
out vec2 q; flat out vec4 col; flat out vec4 how; flat out vec2 lit;
void main() {
  vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  float m = 1.12 + aHow.x / aAt.z;
  q = k * m;
  float ca = cos(aTurn.x), sa = sin(aTurn.x), ct = cos(aTurn.y), st = sin(aTurn.y), cr = cos(aTurn.z), sr = sin(aTurn.z);
  // Its own length and breadth in space, and so its face.
  vec3 L = vec3(ca * ct, sa * ct, st), B = vec3(-sa * cr + ca * st * sr, ca * cr + sa * st * sr, -ct * sr);
  if (aAt.w > 3.5 && aAt.w < 4.5) { L = vec3(ca, sa, 0.0); B = vec3(-sa, ca, 0.0); }
  vec3 N = cross(L, B);
  vec2 p = aAt.xy + (L.xy * q.x + B.xy * q.y) * aAt.z;
  vec3 to = normalize(vec3((uLight.xy - aAt.xy) / uSize.x, 0.35));
  float d = dot(N, to) * sign(N.z);
  // Lit on its face, or glowing with the light that comes through it.
  lit = vec2(d > 0.0 ? 0.25 + 0.75 * d : 0.20 - 0.45 * d, N.z);
  col = vec4(aCol.rgb, aCol.a * band(aAt.x)); how = vec4(aAt.w, aTurn.w, aHow.x / aAt.z, aAt.z);
  gl_Position = vec4(p / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
const LEAF = `
in vec2 q; flat in vec4 col; flat in vec4 how; flat in vec2 lit;
uniform float uLow;
float seg(vec2 p, vec2 a, vec2 b) { vec2 e = b - a, w = p - a; return length(w - e * sat(dot(w, e) / dot(e, e))); }
void main() {
  float x = q.x, y = abs(q.y), own = how.y; int kind = int(how.x + 0.5);
  float u = sat((x + 0.72) / 1.62);           // from the stalk to the tip
  float d, vein = 0.0, stalk = 1e3; vec3 c = col.rgb;
  if (kind == 0) {                             // beech: an egg with a point, faintly toothed
    float w = 0.50 * pow(sin(PI * pow(u, 0.82)), 0.85) * (1.0 + 0.05 * sin(u * 60.0));
    d = max(y - w, abs(x - 0.09) - 0.81);
  } else if (kind == 1) {                      // oak: round lobes
    float w = (0.16 + 0.40 * sin(PI * pow(u, 1.25)) ) * (0.74 + 0.30 * cos(u * 21.0 + 0.6)) * smoothstep(0.0, 0.10, u) * smoothstep(1.02, 0.90, u);
    d = max(y - w, abs(x - 0.09) - 0.81);
  } else if (kind == 2) {                      // maple: five points round the stalk's end
    vec2 p = vec2(x + 0.25, y); float a = atan(p.y, p.x), r = length(p);
    float w = 0.40 + 0.72 * pow(max(0.0, cos(a * 2.55)), 1.6) * (1.0 - 0.26 * a) + 0.05 * cos(a * 19.0);
    w *= a > 2.35 ? smoothstep(3.2, 2.35, a) * 0.8 + 0.2 : 1.0;
    d = (r - w) * 0.75;
    vein = smoothstep(0.05, 0.0, min(y, min(seg(p, vec2(0.0), vec2(0.35, 0.72)), seg(p, vec2(0.0), vec2(-0.30, 0.52)))));
  } else if (kind == 3) {                      // a petal, with a notch
    float w = 0.56 * pow(sin(PI * pow(u, 1.35)), 0.75);
    d = max(y - w, x - 0.80 + 0.28 * exp(-y * y * 60.0));
    c *= mix(vec3(1.0, 0.62, 0.70), vec3(1.0), smoothstep(0.0, 0.7, u));
  } else {                                     // thistledown: a tuft of hairs, spread like an umbrella over its seed
    vec2 p = vec2(x - 0.02, q.y); float r = length(p), a = atan(p.y, p.x);
    float fan = smoothstep(1.52, 1.18, abs(a)), h = pow(abs(cos(a * 7.5 + own * 6.0)), 10.0);
    float hair = fan * (h * smoothstep(0.92, 0.70, r) * 0.55 + 0.13 * smoothstep(0.95, 0.30, r) + 0.55 * exp(-pow((r - 0.84) / 0.07, 2.0)) * pow(abs(cos(a * 15.0 + own * 9.0)), 3.0));
    float seed = 1.0 - smoothstep(0.035, 0.10, seg(q, vec2(-0.90, 0.0), vec2(-0.68, 0.0)));
    float stem = 0.5 * (1.0 - smoothstep(0.012, 0.055, seg(q, vec2(-0.7, 0.0), vec2(0.04, 0.0))));
    float a2 = max(max(hair, seed * 0.9), stem) * col.a;
    vec3 l = mix(c, vec3(0.35, 0.24, 0.15), seed) * (uAmbient * 0.9 + uLightCol * uLight.z * 0.75 + uLow);
    o = vec4(l, 1.0) * a2;
    return;
  }
  if (kind < 2) {
    // The rib, and the veins that go out from it.
    float s = fract((x + y * 0.75) * 5.5 + 0.2) - 0.5;
    vein = max(smoothstep(0.045, 0.0, y), 0.55 * smoothstep(0.13, 0.0, abs(s)) * step(y, 0.5));
  }
  if (kind < 3) stalk = seg(q, vec2(-1.08, 0.05), vec2(-0.55, 0.0)) - 0.028;
  float w = max(0.75 / (how.w * uScale), how.z);
  float cover = 1.0 - smoothstep(-w, w, min(d, stalk));
  if (cover < 0.004) { o = vec4(0.0); return; }
  // Never one colour: spots, a browner rim, greener by the rib.
  float n = noise(q * 0.075 + own * 3.1).r;
  if (kind < 3) {
    c = mix(c, c * vec3(0.62, 0.50, 0.42), smoothstep(0.52, 0.80, n));
    c = mix(c, c * vec3(0.72, 0.58, 0.50), smoothstep(-0.20, 0.0, d) * 0.55);
    c = mix(c, c * vec3(1.18, 1.10, 0.85), vein * 0.5);
    c = mix(c, vec3(0.28, 0.17, 0.09), smoothstep(0.02, -0.02, stalk) * step(d, 0.0) * 0.0 + step(stalk, d) * 0.7);
  } else c *= 0.93 + 0.14 * n;
  vec3 l = c * (uAmbient * 0.95 + uLow + uLightCol * uLight.z * lit.x * 1.05);
  o = vec4(l, 1.0) * cover * col.a * (1.0 - 0.45 * sat(how.z * 2.0));
}`;
const DUST_V = `
layout(location=0) in vec4 aAt;     // x, y, size (px), of its own
uniform sampler2D uRays;
uniform float uK;
out vec2 q; flat out float k;
void main() {
  q = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * 2.6;
  float ray = textureLod(uRays, aAt.xy / uSize, 0.0).r;
  // Each turns, and flashes when it lies right for the sun.
  float turn = 0.5 + 0.5 * sin(uTime * (0.7 + aAt.w) + aAt.w * 40.0);
  k = uK * smoothstep(0.03, 0.55, ray) * (0.22 + 0.78 * pow(turn, 3.0)) * band(aAt.x);
  gl_Position = k < 0.004 ? vec4(2.0) : vec4((aAt.xy + q * aAt.z) / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
const DUST = `
in vec2 q; flat in float k;
uniform vec3 uCol;
void main() { float a = exp(-dot(q, q) * 1.1) * k; o = vec4(uCol * a, a * 0.4); }`;

type What = 'leaf' | 'petal' | 'seed';
interface Piece {
  what: What;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  kind: number;
  color: Rgb;
  a: number;
  tip: number;
  roll: number;
  va: number;
  ph: number;
  pace: number;
  own: number;
  /** Near (1) to far (0). */
  z: number;
  /** Where it lies: on a pane's edge, in the corner; seconds left of that. */
  lies: Ledge | 'corner' | null;
  left: number;
  old: number;
}
const LEAVES: readonly Rgb[] = [[0.80, 0.30, 0.08], [0.86, 0.48, 0.10], [0.88, 0.64, 0.16], [0.62, 0.16, 0.07], [0.52, 0.33, 0.14], [0.70, 0.56, 0.18]];
const MOTES = 260;

export class Drift implements Pass {
  readonly id = 'drift';
  private leaf: Program | null = null;
  private dust: Program | null = null;
  private quads: Quads | null = null;
  private motes: Quads | null = null;
  private readonly at = new Float32Array(MOTES * 4);
  private list: Piece[] = [];
  /** What the wind brings now: so many still to come over so long, s. */
  private bring: { what: What; n: number; every: number; next: number; tree: number } | null = null;
  private dustK = 0;
  private sunny = 0;
  constructor(private readonly life: Life) {}

  /** The corner by the dock (or the window's own), where the wind leaves things: its x, and the floor. */
  private corner(s: SkyState): { x: number; y: number } {
    const { W, protect, panes } = s.geom;
    const dock = panes.find((p) => p.rims?.some((r) => r.side === 'l') && p.x > W * 0.4);
    return { x: dock ? dock.x : W, y: protect.fadeTop + 12 };
  }
  private add(s: SkyState, what: What, tree: number): void {
    const { W, H } = s.geom;
    const r = Math.random;
    const R = (a: number, b: number): number => a + (b - a) * r();
    const z = r() ** 1.2;
    const kind = what === 'leaf' ? (r() < 0.2 ? (tree + 1) % 3 : tree) : what === 'petal' ? 3 : 4;
    const c = what === 'leaf' ? LEAVES[Math.floor(R(0, LEAVES.length - 0.01))]! : what === 'petal' ? ([1, R(0.80, 0.94), R(0.86, 0.96)] as Rgb) : ([0.95, 0.94, 0.9] as Rgb);
    const wind = -s.wind.v;
    // They come in with the wind: over the top, or from the side.
    const side = r() < clamp(wind / 110, 0.1, 0.6);
    this.list.push({
      what, kind, color: c, z, x: side ? W + 24 : R(0.52, 1.25) * W, y: side ? R(0.02, 0.5) * H : what === 'seed' ? R(0.35, 0.8) * H : -24, vx: s.wind.v * 0.5, vy: 20,
      size: (what === 'leaf' ? R(9.5, 12.5) : what === 'petal' ? R(4.6, 6) : R(10, 13)) * lerp(0.55, 1.3, z), a: R(0, 6.28), tip: R(-0.6, 0.6), roll: R(0, 6.28), va: R(-1, 1), ph: R(0, 6.28), pace: R(0.8, 1.25), own: r(), lies: null, left: 0, old: 0,
    });
    if (what === 'seed') Object.assign(this.list[this.list.length - 1]!, { x: this.corner(s).x + 10 + 60 * r(), vx: s.wind.v });
  }

  step(s: SkyState, dt: number): void {
    const { life } = this;
    const r = Math.random;
    for (const [w, what, n, over] of [['leaves', 'leaf', 46, 26], ['petals', 'petal', 64, 26], ['seeds', 'seed', 16, 24]] as const) {
      if (life.has(w)) this.bring = { what, n: Math.round(n * (0.6 + 0.8 * r())), every: over / n, next: 0, tree: Math.floor(r() * 3) };
    }
    const b = this.bring;
    if (b) {
      b.next -= dt * (1 + 2.5 * s.wind.gust);
      if (b.next <= 0 && s.out > 0.4) {
        this.add(s, b.what, b.tree);
        b.next = b.every * (0.2 + 1.6 * r());
        if (--b.n <= 0) this.bring = null;
      }
    }
    if (this.list.length) this.fly(s, dt);
    // Dust shows where the sun comes in: in a sunrise and a sunset, and in the rays of a summer's day.
    if (life.has('dust')) this.sunny = 16;
    this.sunny -= dt;
    const to = s.out * (1 - s.mix.rain) * (1 - s.mix.snow) * (1 - s.mix.fog) * Math.max(s.turn ? sst(0.05, 0.4, s.turn.rays) * (0.45 + 0.55 * life.year.warm) : 0, this.sunny > 0 ? 1 : 0);
    this.dustK += (to - this.dustK) * Math.min(1, dt * 0.8);
    if (this.dustK > 0.01) this.motesFly(s, dt);
  }

  private fly(s: SkyState, dt: number): void {
    const { W, H } = s.geom;
    const T = s.T;
    const edges = ledges(s);
    const corner = this.corner(s);
    const gust = s.wind.gust;
    for (const p of this.list) {
      p.old += dt;
      if (p.lies) {
        p.left -= dt * (1 + 6 * gust * gust);
        // It stirs in a gust before it goes.
        p.a += Math.sin(T * 9 + p.own * 40) * gust * 0.8 * dt;
        if (p.lies !== 'corner' && !edges.includes(p.lies)) p.left = 0;
        if (p.left <= 0) {
          p.vx = s.wind.v * (0.5 + 0.8 * p.own);
          p.vy = p.lies === 'corner' ? -30 - 70 * p.own : -20 - 40 * p.own;
          p.lies = null;
          p.old = -100;
        }
        continue;
      }
      const near = lerp(0.6, 1.2, p.z);
      p.ph += dt * p.pace * (p.what === 'leaf' ? 2.5 : 3.1);
      const wind = s.wind.v * lerp(0.45, 0.9, p.z);
      if (p.what === 'seed') {
        // It hangs under its down and rides every breath.
        const up = Math.sin(T * 0.6 + p.own * 30) * 9 + Math.sin(T * 0.23 + p.own * 9) * 12 - gust * 40;
        p.vx += ((wind * 1.3 - 16) * near - p.vx) * Math.min(1, dt * 1.6);
        p.vy += (4 + up - p.vy) * Math.min(1, dt * 1.6);
        p.a = -Math.PI / 2 + clamp(p.vx * 0.006, -0.6, 0.6) + Math.sin(p.ph) * 0.12;
      } else {
        // A leaf slides to one side, stalls, tips over and slides to the other: slow when it lies flat, fast on its edge.
        const swing = Math.sin(p.ph);
        // (Low down by the dock the air goes round, and what it has it leaves in the corner.)
        const eddy = p.what === 'leaf' && p.own > 0.3 && p.x < corner.x && p.x > corner.x - 420 ? sst(corner.y - 330, corner.y - 90, p.y) * (1 - gust) : 0;
        const side = Math.cos(p.ph) * (p.what === 'leaf' ? 52 : 30) * near * (1 - 0.5 * gust);
        const fall = (p.what === 'leaf' ? 30 : 20) * near * (0.45 + 1.15 * swing * swing);
        p.vx += (side * (1 - 0.5 * eddy) + lerp(wind, 46, eddy) - p.vx) * Math.min(1, dt * 3.5);
        p.vy += (fall - gust * 26 * p.own - p.vy) * Math.min(1, dt * 3.5);
        p.tip = Math.cos(p.ph) * 0.85;
        p.roll += (p.va * 1.6 + gust * 6 * (p.own - 0.3)) * dt;
        p.a += (p.va * 0.7 + gust * 3 * (p.own - 0.5)) * dt;
      }
      const was = p.y;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.what === 'seed' || p.vy < 0) continue;
      for (const e of edges) {
        if (!e.floating || was > e.y - 1 || p.y < e.y - 1 || p.x < e.x + 6 || p.x > e.x + e.w - 6 || p.own < 0.35) continue;
        if (this.list.filter((o) => o.lies === e).length >= 5) continue;
        this.rest(p, e, e.y - p.size * 0.16);
        break;
      }
      const floor = corner.y - Math.max(0, 1 - (corner.x - p.x) / 130) * 17;
      if (!p.lies && p.x < corner.x - 3 && p.x > corner.x - 130 * (0.4 + 0.6 * p.own) && p.y > floor && was < corner.y + 6 && this.list.filter((o) => o.lies === 'corner').length < 26) this.rest(p, 'corner', Math.min(p.y, corner.y));
    }
    this.list = this.list.filter((p) => p.lies || (p.y < H + 30 && p.y > -60 && p.x > W * 0.36 && p.x < W + 60 && !(p.y > s.geom.protect.solidTop)));
    // Snow and hard rain take them all, in time.
    if ((s.mix.snow > 0.6 || s.out < 0.2) && this.list.some((p) => p.lies)) for (const p of this.list) p.left = Math.min(p.left, 4 * p.own);
  }
  private rest(p: Piece, on: Ledge | 'corner', y: number): void {
    p.lies = on;
    p.y = y;
    p.left = (on === 'corner' ? 150 : 45) + 160 * Math.random();
    // (Seen from beside, as good as flat.)
    p.tip = (Math.random() - 0.5) * 0.5;
    p.roll = 1.16 + 0.2 * Math.random();
    p.a = (Math.random() - 0.5) * (on === 'corner' ? 0.9 : 0.3) + (Math.random() < 0.5 ? Math.PI : 0);
    if (on === 'corner') p.roll = 0.75 + 0.5 * Math.random();
  }
  private motesFly(s: SkyState, dt: number): void {
    const { W, H } = s.geom;
    const a = this.at;
    const r = Math.random;
    const T = s.T;
    for (let i = 0; i < MOTES * 4; i += 4) {
      if (!a[i + 2]) [a[i], a[i + 1], a[i + 2], a[i + 3]] = [W * (0.42 + 0.58 * r()), H * r() * 0.92, 0.8 + 1 * r() ** 3, r()];
      const o = a[i + 3]!;
      a[i]! += (s.wind.v * 0.22 * (0.5 + o) + Math.sin(T * 0.31 + o * 50) * 5) * dt;
      a[i + 1]! += (Math.cos(T * 0.27 + o * 70) * 5 - 1.5) * dt;
      if (a[i]! < W * 0.4) a[i]! += W * 0.6;
      if (a[i + 1]! < 0) a[i + 1]! += H * 0.92;
    }
  }

  wants(s: SkyState): number {
    if (this.list.some((p) => !p.lies)) return FAST;
    if (this.dustK > 0.01) return SLOW;
    return this.list.length ? (s.wind.gust > 0.2 ? SLOW : 2) : 0;
  }
  private put(d: Draw, which: (p: Piece) => boolean): boolean {
    const { s } = d;
    const q = (this.quads ??= new Quads([4, 4, 4, 2], 64));
    q.clear();
    for (const p of [...this.list].sort((a, b) => a.z - b.z)) {
      if (!which(p)) continue;
      const seen = s.out * (1 - 0.6 * s.mix.fog) * (p.lies ? 1 : clamp(p.old < 0 ? 1 : p.old / 0.8, 0, 1)) * (p.lies ? sst(0, 3, p.left) * 0.35 + 0.65 : 1);
      // (The nearest are a little out of focus, and so is what is far.)
      const blur = p.lies ? 0 : p.z > 0.85 ? 1.6 : p.z < 0.2 ? 0.7 : 0;
      q.push(p.x, p.y, p.size, p.kind, p.a, p.tip, p.roll, p.own, ...p.color, seen * (p.lies ? 1 : lerp(0.65, 0.96, p.z)), blur, 0);
    }
    if (!q.n) return false;
    this.leaf ??= new Program('leaves', LEAF, LEAF_V);
    d.blend('over');
    this.leaf.use(d, { uLow: 0.035 * (1 - s.day) });
    q.draw();
    return true;
  }
  back(d: Draw): void {
    const { s } = d;
    const rays = d.left.rays;
    if (rays && this.dustK > 0.01) {
      this.dust ??= new Program('dust', DUST, DUST_V, ['uRays']);
      const q = (this.motes ??= new Quads([4], MOTES));
      q.clear();
      for (let i = 0; i < MOTES * 4; i += 4) q.push(this.at[i]!, this.at[i + 1]!, this.at[i + 2]!, this.at[i + 3]!);
      d.blend('over');
      this.dust.use(d, { uK: this.dustK * 0.85, uCol: s.sun.color.map((c) => 0.35 + 0.65 * c) }, [rays.tex]);
      q.draw();
    }
    this.put(d, (p) => !p.lies || p.lies === 'corner');
  }
  front(d: Draw): boolean {
    return this.put(d, (p) => p.lies !== null && p.lies !== 'corner');
  }
}
