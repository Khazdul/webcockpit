// Snow: seven depths of flakes, the nearest large and out of focus, the far
// ones fine; the wind swirls them. It gathers on the panes' upper edges and
// clings to the docks' sides, slides off now and then, and all of it falls
// off a pane that is moved.

import { type Draw, FAST, type Pass } from '../pass';
import { Bits } from '../bits';
import { Program, Quads, full } from '../gl';
import { type Ledge, type Side, ledges, sides } from '../ledges';
import { type SkyState, mix3, times } from '../state';
import { bandK } from '../../../../src/weather/worker/band';
import { clamp, sst } from '../../../../src/weather/worker/env';

/** A depth's: how far apart (px), a flake's radius, its speed (px/s), strength, how much the wind takes it, how far it sways (cells). */
const DEPTHS = [
  [230, 6.4, 104, 0.22, 1.25, 0.05],
  [128, 3.3, 84, 0.62, 1.05, 0.08],
  [84, 2.2, 66, 0.72, 0.9, 0.1],
  [56, 1.55, 52, 0.66, 0.75, 0.1],
  [38, 1.12, 40, 0.55, 0.6, 0.1],
  [27, 0.85, 31, 0.44, 0.5, 0.1],
  [19, 0.66, 24, 0.33, 0.42, 0.08],
] as const;
const N = DEPTHS.length;
const AGAIN = 512;

const SNOW = `
uniform vec4 uCell[${N}];   // how far apart, the radius, gone (cells) x and y
uniform vec4 uHow[${N}];    // strength, sway, how many, blur
uniform vec3 uCol;
uniform float uVeil;
void main() {
  vec2 p = P;
  float k = band(p.x);
  if (k < 0.004) { o = vec4(0.0); return; }
  float a = 0.0, core = 0.0;
  // The air turns in slow eddies, and all depths go with it.
  vec2 eddy = (vec2(noise(p * 0.00055 + vec2(uTime * 0.011, 0.0)).r, noise(p * 0.00055 + vec2(0.3, uTime * 0.013)).g) - 0.5) * (46.0 + 70.0 * uWind.y);
  for (int i = 0; i < ${N}; i++) {
    vec4 c = uCell[i], h = uHow[i];
    // (Each depth's rows lean another way, or one would see them.)
    float an = 0.35 + float(i) * 0.9; mat2 lean = mat2(cos(an), sin(an), -sin(an), cos(an));
    vec2 q = lean * (p + eddy * (1.0 - float(i) * 0.1)) / c.x - c.zw, id = floor(q), f = q - id;
    vec2 cell = mod(id, ${AGAIN}.0) + float(i) * 41.0;
    vec2 r = hash2(cell); float z = hash(cell + 7.7);
    float there = smoothstep(z, z + 0.06, h.z);
    if (there <= 0.0) continue;
    float edge = c.y / c.x * 1.7 + h.y;
    vec2 at = mix(vec2(edge), vec2(1.0 - edge), r) + h.y * vec2(sin(uTime * (0.6 + r.y) + r.x * 40.0), cos(uTime * (0.5 + r.x) + r.y * 40.0));
    float size = c.y * (0.62 + 0.55 * z);
    vec2 v = (f - at) * c.x;
    float d = length(v) / size;
    // Never a perfect disc: a crumpled bit of down.
    if (i < 3 && d < 1.6) { float w = atan(v.y, v.x) + uTime * (r.y - 0.5) * 0.6; d *= 1.0 + 0.09 * sin(w * 2.0 + r.x * 20.0) + 0.055 * sin(w * 5.0 + r.y * 30.0) + 0.03 * sin(w * 9.0 + z * 50.0); }
    float soft_ = max(h.w, 0.55 / (size * uScale));
    a += (1.0 - smoothstep(1.0 - soft_, 1.0 + soft_, d)) * h.x * there * min(1.0, size * 1.3);
  }
  float veil = uVeil * smoothstep(0.3, 0.85, noise(vec2(p.x * 0.0011 - uWind.z * 0.0005, p.y * 0.0009 - uTime * 0.018)).r);
  float d = length(p - uLight.xy) / uSize.x;
  vec3 col = uCol * (1.0 + 0.5 * uLight.z * exp(-d * 3.0)) + vec3(0.7, 0.8, 1.0) * uFlash.z * 0.5;
  a = 1.0 - exp(-a); a *= k; veil *= k;
  o = dithered(vec4(min(col, vec3(1.0)) * a + uCol * 0.8 * veil, a * 0.85 + veil * 0.85));
}`;

const PACK_V = `
layout(location=0) in vec4 aA;   // where a piece begins and ends
layout(location=1) in vec4 aB;   // outwards x, y; its height at either end
out vec3 q; out vec2 at;
void main() {
  vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  float hi = mix(aB.z, aB.w, k.x), top = max(aB.z, aB.w) + 1.5;
  at = mix(aA.xy, aA.zw, k.x) + aB.xy * (k.y * (top + 1.0) - 1.0);
  q = vec3(k.y * (top + 1.0) - 1.0, hi, abs(aB.x));
  gl_Position = vec4(at / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
const PACK = `
in vec3 q; in vec2 at;
uniform vec3 uCol, uUnder; uniform float uK;
void main() {
  float h = q.y - (noise(at * 0.021).r - 0.5) * min(q.y, 2.2) * 0.9;
  float a = sat((h - q.x) * uScale * 0.8 + 0.5) * smoothstep(0.15, 1.0, h) * smoothstep(-1.0, 0.0, q.x);
  if (a <= 0.0) discard;
  float up = sat(q.x / max(h, 1.0));
  vec3 c = mix(uUnder, uCol, smoothstep(0.0, 0.85, up)) * (0.93 + 0.14 * noise(at * 0.05).g);
  // A grain here and there that glitters.
  float s = hash(floor(at * uScale)); c += step(0.993, s) * (0.5 + 0.5 * sin(uTime * 2.0 + s * 9000.0)) * 0.35 * uCol;
  c += vec3(0.7, 0.8, 1.0) * uFlash.z * 0.3;
  o = vec4(min(c, vec3(1.0)), 1.0) * a * uK;
}`;

/** A height each so many px. */
const EACH = 7;
interface Pack {
  id: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  nx: number;
  ny: number;
  most: number;
  h: Float32Array;
  /** How high it goes here, a share of `most`. */
  to: Float32Array;
  next: number;
}

export class Snow implements Pass {
  readonly id = 'snow';
  private readonly prog = new Program('snow', SNOW);
  private readonly packP = new Program('snow that lies', PACK, PACK_V);
  private readonly quads = new Quads([4, 4], 512);
  private readonly bits = new Bits(900);
  private readonly gone = DEPTHS.map(() => [0, 0] as [number, number]);
  private packs: Pack[] = [];
  private much = 0;
  /** What lies: 1 as it falls, and it goes when it has stopped. */
  private lies = 0;
  private deep = 0;

  lay(s: SkyState): void {
    const was = new Map(this.packs.map((p) => [p.id, p]));
    const make = (id: string, x0: number, y0: number, x1: number, y1: number, nx: number, ny: number, most: number): Pack => {
      const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / EACH) + 1);
      const old = was.get(id);
      const h = new Float32Array(n);
      const to = new Float32Array(n);
      const seed = [...id].reduce((a, c) => Math.imul(a, 31) + c.charCodeAt(0), 7) % 997;
      for (let i = 0; i < n; i++) {
        // Heaped a little here and there, and sloping to the ends.
        const w = Math.sin(i * 0.23 + seed) * 0.5 + Math.sin(i * 0.071 + seed * 2.3) * 0.7 + Math.sin(i * 0.61 + seed * 1.7) * 0.18;
        to[i] = clamp(0.72 + 0.26 * w, 0.2, 1.15) * Math.min(1, (0.35 + Math.min(i, n - 1 - i)) / 3.2);
        if (old) h[i] = old.h[Math.min(old.h.length - 1, Math.round((i / (n - 1)) * (old.h.length - 1)))]!;
      }
      const p: Pack = { id, x0, y0, x1, y1, nx, ny, most, h, to, next: 12 + s.random() * 30 };
      // A pane that is moved throws it off.
      if (old && Math.hypot(old.x0 - x0, old.y0 - y0) > 1.5) this.slide(s, p, 0, n, 0.25);
      return p;
    };
    this.packs = [
      ...ledges(s.rims).map((e: Ledge) => make(e.id, e.x0, e.y, e.x1, e.y, 0, -1, 9)),
      ...sides(s.rims).map((e: Side) => make(`side ${e.id}`, e.x, e.y0, e.x, e.y1, e.out, 0, 3.4)),
    ];
  }

  /** The snow between two places of a ledge goes, but for a share `left`, in lumps and dust. */
  private slide(s: SkyState, p: Pack, from: number, to: number, left: number): void {
    for (let i = from; i < to; i++) {
      const h = p.h[i]! * (1 - left);
      p.h[i] = p.h[i]! * left;
      if (h < 0.8) continue;
      const u = i / (p.h.length - 1);
      const [x, y] = [p.x0 + (p.x1 - p.x0) * u + p.nx * 2, p.y0 + (p.y1 - p.y0) * u + p.ny * h * 0.5];
      const lumps = Math.min(4, Math.round(h / 1.7));
      for (let k = 0; k < lumps; k++) this.bits.add({ x: x + (s.random() - 0.5) * EACH, y: y + s.random() * 3, vx: (s.random() - 0.5) * 34 + p.nx * 14, vy: -14 + 70 * s.random() ** 2, r: 0.9 + h * 0.3 * s.random() ** 2, long: 0.004, life: 0.7 + 0.7 * s.random(), a: 0.95, weight: 190 + 260 * s.random(), drag: 0.4 + 2.6 * s.random() });
      for (let k = 0; k < 3; k++) this.bits.add({ x: x + (s.random() - 0.5) * EACH * 2, y, vx: (s.random() - 0.5) * 60, vy: -12 + 60 * s.random(), r: 0.5 + 1.1 * s.random(), life: 1.2 + 1.9 * s.random(), a: 0.5, weight: 20 + 60 * s.random(), drag: 1.4 });
    }
  }

  step(s: SkyState, dt: number): void {
    const to = s.mix.snow;
    // It has come at half its strength at once, and thickens from there; it is gone some ten seconds after.
    this.much += (to - this.much) * (1 - Math.exp(-dt / (to > this.much ? (this.much < 0.5 ? 1.6 : 9) : 2.6)));
    if (this.much < 0.003 && to === 0) this.much = 0;
    this.deep = to > 0.5 ? Math.min(1, this.deep + dt / 150) : Math.max(0, this.deep - dt / 60);
    this.lies = to > 0.4 ? Math.min(1, this.lies + dt / 6) : Math.max(0, this.lies - dt / 11);
    DEPTHS.forEach(([c, , v, , w], i) => {
      const g = this.gone[i]!;
      const an = 0.35 + i * 0.9;
      const [x, y] = [(s.wind.v * 0.55 * w * dt) / c, (v * (0.9 + 0.35 * this.much) * dt) / c];
      // (Along the depth's own leaning rows: the shader's `lean`.)
      g[0] = (g[0] + Math.cos(an) * x - Math.sin(an) * y + AGAIN) % AGAIN;
      g[1] = (g[1] + Math.sin(an) * x + Math.cos(an) * y + AGAIN) % AGAIN;
    });
    for (const p of this.packs) {
      // Quick at first (it is white after a few seconds), then slower and slower.
      const high = p.most * (0.26 + 0.74 * this.deep) * sst(0, 0.3, this.much);
      for (let i = 0; i < p.h.length; i++) {
        const want = high * p.to[i]!;
        const h = p.h[i]!;
        p.h[i] = this.lies === 0 ? 0 : h + (want - h) * (1 - Math.exp(-dt / (want > h ? 7 : 5)));
      }
      if (p.ny && to > 0.5 && (p.next -= dt * (1 + 2 * s.wind.gust)) < 0) {
        p.next = 16 + 34 * s.random();
        const n = p.h.length;
        const len = Math.min(n, 5 + Math.floor(s.random() * 12));
        const from = Math.floor(s.random() * (n - len));
        if (p.h[from + (len >> 1)]! > 3.2) this.slide(s, p, from, from + len, 0.12);
      }
    }
    this.bits.step(dt, s.wind.v * 0.4);
  }
  wants(): number {
    return this.much > 0.004 || this.bits.all.length ? FAST : this.lies > 0 ? 12 : 0;
  }

  back(d: Draw): void {
    const { s } = d;
    if (this.much <= 0.004) return;
    const [cell, how] = [new Float32Array(N * 4), new Float32Array(N * 4)];
    DEPTHS.forEach(([c, r, , a, , sway], i) => {
      cell.set([c, r, this.gone[i]![0], this.gone[i]![1]], i * 4);
      // (By little light the near ones do not glow.)
      how.set([a, sway, this.much * (i === 0 ? 0.5 : 0.92), i === 0 ? 0.8 : i === 1 ? 0.55 : 0.4], i * 4);
    });
    this.prog.use(d, { 'uCell[0]': cell, 'uHow[0]': how, uCol: mix3(s.air, [0.94, 0.97, 1], 0.45 * s.day), uVeil: this.much * 0.13 * (0.4 + 0.6 * s.day) });
    full(d.to);
  }
  front(d: Draw): boolean {
    const { s } = d;
    if (this.lies <= 0 && !this.bits.all.length) return false;
    const { W } = s.geom;
    const col = mix3(times(s.air, 0.9), [0.88, 0.92, 0.97], 0.7 * s.day);
    this.quads.clear();
    for (const p of this.packs) {
      const n = p.h.length - 1;
      for (let i = 0; i < n; i++) {
        const [a, b] = [p.h[i]!, p.h[i + 1]!];
        if (a + b < 0.3) continue;
        const [u, v] = [i / n, (i + 1) / n];
        const x = p.x0 + (p.x1 - p.x0) * u;
        // (The band on the left stays the page.)
        const k = bandK(x, W);
        if (k < 0.05) continue;
        this.quads.push(x, p.y0 + (p.y1 - p.y0) * u, p.x0 + (p.x1 - p.x0) * v, p.y0 + (p.y1 - p.y0) * v, p.nx, p.ny, a * k, b * k);
      }
    }
    this.packP.use(d, { uCol: col, uUnder: times([col[0] * 0.62, col[1] * 0.72, col[2] * 0.88], 1), uK: this.lies * 0.94 });
    this.quads.draw();
    this.bits.draw(d, col, 0.85, (x) => bandK(x, W));
    return true;
  }
}
