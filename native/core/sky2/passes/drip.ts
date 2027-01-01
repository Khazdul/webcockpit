// The rain's water on the panes, tied to the rain: it comes with the first
// drops, and dries some while after the last. Small splashes where a drop
// strikes an upper edge; now and then a drop that runs down the outside of a
// pane, catches, goes on, and leaves a wet line that dries behind it; and
// under a floating pane beads that swell and let go. `#weather drip` wets the
// panes without any rain.

import type { PaneGeom } from '../../../../src/weather/protocol';
import { type Draw, FAST, type Pass, SLOW } from '../pass';
import { Bits } from '../bits';
import { Program, Quads } from '../gl';
import { type Ledge, ledges, seen } from '../ledges';
import { type SkyState, mix3 } from '../state';
import { ease } from '../../../../src/weather/worker/env';
import { dropQuads, skyLight } from '../drops';
import type { Planner } from '../planner';

/** Splashes a second on 1000 px of edge, in rain and in a downpour. */
const STRIKES = [9, 42] as const;
/** Drops that set off a second down an edge of 300 px: the same. */
const RUNS = [0.14, 0.40] as const;
const MOST_RUNS = 12;
/** Wet after so long in the rain, dry so long after it, s. */
const WET_S = 5;
const DRY_S = 11;
/** The panes' corners are round so far, px. */
const CORNER = 5;

/** An upright edge that a drop can run down, on its outside. */
interface Edge {
  id: string;
  x: number;
  y0: number;
  y1: number;
  /** The corner bead that takes what comes down here, if any. */
  bead: number;
}
interface Bead {
  id: string;
  x: number;
  y: number;
  /** 0 to 1: then it lets go. */
  full: number;
  rate: number;
}
interface Run {
  edge: Edge;
  y: number;
  /** Where its wet line begins, and how wet that is still. */
  tail: number;
  line: number;
  r: number;
  /** px a second. */
  v: number;
  own: number;
  /** How long it swells before it sets off, s. */
  hangs: number;
  gone: boolean;
}
interface Falling {
  x: number;
  y: number;
  v: number;
  r: number;
  age: number;
  own: number;
}

const LINE_V = `
layout(location=0) in vec4 aBox;    // x, its upper end, its lower end, half its width
layout(location=1) in vec2 aHow;    // strength, of its own
out vec2 q; flat out vec3 how; out float y;
void main() {
  q = vec2(gl_VertexID & 1, gl_VertexID >> 1); how = vec3(aHow, aBox.z - aBox.y);
  float w = max(aBox.w, 0.5 / uScale);
  how.x *= aBox.w / w;
  y = mix(aBox.y, aBox.z, q.y);
  gl_Position = vec4(vec2(aBox.x + (q.x * 2.0 - 1.0) * w * 2.2, y) / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
const LINE = `
in vec2 q; flat in vec3 how; in float y;
uniform vec3 uCol;
void main() {
  // Water does not lie evenly on iron: here a little more, there next to nothing.
  float x = (q.x * 2.0 - 1.0) * 2.2, up = (1.0 - q.y) * how.z, lies = 0.25 + 0.95 * smoothstep(0.3, 0.7, noise(vec2(how.y * 7.0, y * 0.012)).r);
  o = vec4(uCol, 0.55) * how.x * exp(-x * x) * (0.6 * exp(-up / 15.0) + 0.4 * lies * exp(-up / 95.0)) * smoothstep(0.0, 0.35, q.y);
}`;

const BEAD_V = `
layout(location=0) in vec4 aAt;     // x, y, r (px), how much longer than wide
layout(location=1) in vec2 aHow;    // how much is seen; of its own
out vec2 q; flat out vec3 how;
void main() {
  q = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * 1.9; how = vec3(aHow.x, aAt.w, 0.8 / (aAt.z * uScale));
  gl_Position = vec4((aAt.xy + q * aAt.z * vec2(1.0, aAt.w)) / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
// So small a drop is no lens (drops.ts): a soft light, fullest low down, that runs out upwards into its wet line.
const BEAD = `
in vec2 q; flat in vec3 how;
uniform vec3 uSky;
void main() {
  vec2 p = q; float up = sat(-p.y);
  p.x *= 1.0 + 0.55 * up * smoothstep(1.0, 1.4, how.y);
  float a = 1.0 - smoothstep(1.0 - max(how.z, 0.45), 1.0 + max(how.z, 0.30), length(p));
  vec2 g = p - vec2(0.0, 0.30);
  float light = 0.26 + 0.30 * smoothstep(-0.8, 0.8, p.y) + 0.30 * exp(-dot(g, g) * 3.0);
  o = vec4(uSky * light + uLightCol * uLight.z * 0.35 * light + vec3(0.8, 0.87, 1.0) * uFlash.z * 0.4 * light, 0.62) * a * how.x;
}`;

export class Drip implements Pass {
  readonly id = 'drip';
  private readonly prog = new Program('wet beads', BEAD, BEAD_V);
  private readonly line = new Program('wet line', LINE, LINE_V);
  private readonly lines = new Quads([4, 2], 16);
  private quads: Quads | null = null;
  private readonly bits = new Bits(160);
  private tops: Ledge[] = [];
  private edges: Edge[] = [];
  private beads: Bead[] = [];
  private runs: Run[] = [];
  private falls: Falling[] = [];
  /** How wet the panes are, 0 to 1. */
  private wet = 0;
  private asked = 0;
  private due = 0;
  /** Drops on their way to an edge: where, and in how long. */
  private coming: { x: number; y: number; t: number; big: boolean }[] = [];
  private jump = false;
  constructor(private readonly plan: Planner) {}

  event(_: SkyState, name: string): void {
    if (name === 'jump') this.jump = true;
  }
  lay(s: SkyState): void {
    const { rims } = s;
    const had = new Map(this.beads.map((b) => [b.id, b]));
    this.tops = ledges(rims);
    this.beads = [];
    this.edges = [];
    const low = s.geom.protect.fadeTop;
    const bead = (id: string, x: number, p: PaneGeom): number => {
      const y = p.y + p.h;
      if (y > low - 8 || !seen(p, x - 1, x + 1, y, false, rims).length) return -1;
      const old = had.get(id);
      this.beads.push({ id, x, y, full: old?.full ?? s.random() * 0.8, rate: old?.rate ?? 0.5 + s.random() });
      return this.beads.length - 1;
    };
    for (const p of rims) {
      // (A dock has its sides and no corners.)
      const uprights = p.rims?.filter((r) => r.side === 'l' || r.side === 'r').map((r) => [r.side, r.a0, r.a1] as const) ?? (['l', 'r'] as const).map((k) => [k, p.y + CORNER, p.y + p.h - CORNER] as const);
      for (const [side, a, b] of uprights) {
        const x = side === 'l' ? p.x - 0.4 : p.x + p.w + 0.4;
        const under = p.rims ? -1 : bead(`${p.id} ${side}`, side === 'l' ? p.x + CORNER : p.x + p.w - CORNER, p);
        seen(p, a, Math.min(b, low), x, true, rims).forEach(([y0, y1], i, all) => {
          if (y1 - y0 > 50) this.edges.push({ id: `${p.id} ${side} ${i}`, x, y0: y0 + 2, y1, bead: i === all.length - 1 && y1 === b ? under : -1 });
        });
      }
      if (p.rims) continue;
      const n = Math.max(1, Math.round(p.w / 170));
      for (let i = 0; i < n; i++) bead(`${p.id} ${i}`, p.x + p.w * (0.1 + (0.8 * (i + 0.15 + 0.7 * (((i + 1) * 0.618 + p.w * 0.01) % 1))) / n), p);
    }
    // What runs down a pane goes with it.
    const now = new Map(this.edges.map((e) => [e.id, e]));
    this.runs = this.runs.filter((r) => {
      const e = now.get(r.edge.id);
      if (!e) return false;
      const d = e.y0 - r.edge.y0;
      [r.edge, r.y, r.tail] = [e, r.y + d, r.tail + d];
      return r.y <= e.y1;
    });
    this.coming = [];
  }

  step(s: SkyState, dt: number): void {
    const m = s.mix;
    const rain = Math.min(1, m.rain * 1.2);
    if (this.plan.has('drip')) [this.asked, this.wet] = [12, Math.max(this.wet, 0.7)];
    this.asked = Math.max(0, this.asked - dt);
    const wets = this.asked > 0 ? 1 : rain;
    if (this.jump) this.wet = wets;
    this.jump = false;
    this.wet += (wets - this.wet) * (1 - Math.exp(-dt / (wets > this.wet ? WET_S : DRY_S)));
    if (this.wet < 0.02 && !wets) this.wet = 0;
    const heavy = this.asked > 0 ? 1 : m.heavy;
    this.strikes(s, dt, rain, m.heavy);
    this.run(s, dt, heavy);
    this.drops(s, dt, heavy);
    this.bits.step(dt, s.wind.v * 0.2);
  }

  private strikes(s: SkyState, dt: number, rain: number, heavy: number): void {
    const wide = this.tops.reduce((n, e) => n + e.x1 - e.x0, 0);
    if (rain > 0.05) this.due += (wide / 1000) * (STRIKES[0] + (STRIKES[1] - STRIKES[0]) * heavy) * rain * rain * dt;
    for (; this.due > 0; this.due -= 0.4 + 1.2 * s.random()) {
      let at = s.random() * wide;
      const e = this.tops.find((q) => (at -= q.x1 - q.x0) < 0);
      if (!e) continue;
      const x = e.x1 + at;
      if (s.bandK(x) < 0.05) continue;
      // The drop itself is seen for a blink before it strikes.
      this.bits.add({ x: x + 6, y: e.y - 105, vx: -70, vy: 1050, r: 0.5, long: 0.013, life: 0.1, a: 0.22, weight: 0 });
      this.coming.push({ x, y: e.y, t: 0.09, big: false });
    }
    this.coming = this.coming.filter((c) => {
      c.t -= dt;
      if (c.t <= 0) this.splash(s, c.x, c.y, c.big);
      return c.t > 0;
    });
  }
  private splash(s: SkyState, x: number, y: number, big: boolean): void {
    const r = s.random;
    const hard = big ? 1.25 : 0.55 + 0.6 * r();
    // Low and wide where it struck, and one to three small drops that spring from there.
    this.bits.add({ x, y: y - 0.4, vx: 0.01, long: 260 * hard, r: 0.42, life: 0.15, a: 0.6 * hard, weight: 0 });
    const n = 1 + Math.floor(r() * (big ? 3.4 : 2.6));
    const way = r() < 0.5 ? -1 : 1;
    for (let i = 0; i < n; i++) {
      const [up, small] = [(26 + 80 * r()) * hard, r()];
      this.bits.add({ x: x + (r() - 0.5) * 2, y: y - 0.8, vx: (i % 2 ? -way : way) * (10 + 38 * r()) + s.wind.v * 0.08, vy: -up, r: 0.3 + 0.32 * small, long: 0.009, life: (2 * up) / 620, a: 0.62, weight: 620 });
    }
  }

  private run(s: SkyState, dt: number, heavy: number): void {
    const r = s.random;
    const often = (RUNS[0] + (RUNS[1] - RUNS[0]) * heavy) * this.wet * this.wet;
    for (const e of this.edges) {
      if (r() > dt * often * Math.sqrt((e.y1 - e.y0) / 300) || this.runs.length >= MOST_RUNS || s.bandK(e.x) < 0.1) continue;
      // (Not where one hangs already.)
      const y = e.y0 + (e.y1 - e.y0 < 500 ? r() * 0.25 : r() * 0.7) * (e.y1 - e.y0);
      if (this.runs.some((q) => q.edge === e && Math.abs(q.y - y) < 60)) continue;
      this.runs.push({ edge: e, y, tail: y, line: 1, r: 1.55 + 0.7 * r(), v: 0, own: r(), hangs: 0.8 + 1.4 * r(), gone: false });
    }
    for (const d of this.runs) {
      d.hangs -= dt;
      if (d.gone) d.line -= dt / 2.6;
      else if (d.hangs <= 0) {
        // It catches where the iron is rough, and the heavier the less.
        const rough = Math.sin(d.y * 0.105 + d.own * 40) + Math.sin(d.y * 0.041 + d.own * 13);
        const to = rough > 0.95 ? 5 : 26 + 34 * (d.r - 1) + 30 * heavy + 16 * d.own;
        d.v = ease(d.v, to, dt, to < d.v ? 0.16 : 0.45);
        d.y += d.v * dt;
        d.r -= 0.0011 * d.v * dt;
        if (d.y >= d.edge.y1 || d.r < 0.75) {
          d.gone = true;
          d.y = Math.min(d.y, d.edge.y1);
          const b = this.beads[d.edge.bead];
          if (b && d.r >= 0.75) b.full = Math.min(1, b.full + 0.4);
        }
      }
      d.tail += (d.y - d.tail) * (1 - Math.exp(-dt / 4.5));
    }
    // One that comes upon another that hangs there takes it along.
    for (const a of this.runs) for (const b of this.runs) {
      if (a === b || a.edge !== b.edge || a.gone || b.gone || a.v < b.v || a.y > b.y || b.y - a.y > 4) continue;
      [a.y, a.r, b.gone, b.line] = [b.y, Math.min(2.3, Math.hypot(a.r, b.r * 0.6)), true, Math.min(b.line, 0.6)];
    }
    this.runs = this.runs.filter((d) => d.line > 0);
  }

  private drops(s: SkyState, dt: number, heavy: number): void {
    const r = s.random;
    for (const b of this.beads) {
      b.full += dt * this.wet * b.rate * (0.06 + 0.24 * heavy);
      if (b.full < 1) continue;
      this.falls.push({ x: b.x, y: b.y + 3, v: 20, r: 1.35 + 0.4 * r(), age: 0, own: r() });
      b.full = r() * 0.12;
    }
    this.falls = this.falls.filter((f) => {
      const from = f.y;
      f.age += dt;
      f.v += 1100 * dt;
      f.y += f.v * dt;
      f.x += s.wind.v * 0.05 * f.v * 0.002 * dt * 60;
      if (this.tops.some((e) => f.x > e.x0 && f.x < e.x1 && from <= e.y && f.y > e.y)) {
        const e = this.tops.find((q) => f.x > q.x0 && f.x < q.x1 && from <= q.y && f.y > q.y)!;
        this.splash(s, f.x, e.y, true);
        return false;
      }
      return f.age < 0.75;
    });
  }

  wants(): number {
    if (this.runs.length || this.falls.length || this.bits.all.length || this.coming.length) return FAST;
    return this.wet > 0 && (this.beads.length || this.edges.length || this.tops.length) ? SLOW : 0;
  }
  front(d: Draw): boolean {
    const { s } = d;
    const q = (this.quads ??= dropQuads());
    const k = Math.min(1, this.wet * 4) * s.out;
    let any = false;
    d.blend('over');
    this.lines.clear();
    for (const r of this.runs) if (r.y - r.tail > 1) this.lines.push(r.edge.x, r.tail - 10, r.y, 0.55, 0.62 * Math.min(1, r.line) * s.bandK(r.edge.x) * s.out, r.own);
    if (this.lines.n) {
      this.line.use(d, { uCol: s.air });
      this.lines.draw();
      any = true;
    }
    q.clear();
    for (const b of this.beads) {
      const full = Math.min(1, b.full);
      const r = 0.7 + 1.15 * full;
      const long = 1 + 0.5 * Math.max(0, full - 0.6);
      const seenK = k * Math.min(1, full * 5) * s.bandK(b.x);
      if (seenK > 0.01) q.push(b.x, b.y + r * long * 0.75, r, long, seenK * 0.75, b.rate);
    }
    for (const r of this.runs) {
      if (r.gone) continue;
      const grown = Math.min(1, Math.max(0, 1 - r.hangs / 2.2));
      q.push(r.edge.x, r.y, r.r * (0.4 + 0.6 * grown), 1.45 + Math.min(0.6, r.v / 90), 0.95 * grown * Math.min(1, (r.r - 0.75) * 5) * s.bandK(r.edge.x) * s.out, r.own);
    }
    for (const f of this.falls) q.push(f.x, f.y, f.r * (1 - 0.25 * Math.min(1, f.v / 500)), 1.2 + Math.min(4.5, f.v / 110), 0.7 * (1 - f.age / 0.75) * s.bandK(f.x) * s.out, f.own);
    if (q.n) {
      this.prog.use(d, { uSky: skyLight(s) });
      q.draw();
      any = true;
    }
    if (this.bits.all.length) {
      this.bits.draw(d, mix3(s.air, [1, 1, 1], 0.15 * s.day), 0.6, s.bandK);
      any = true;
    }
    return any;
  }
}
