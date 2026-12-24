// Rain: four depths of falling drops, the near ones long and few, the far ones
// a fine mesh, and behind them curtains that the wind carries past. The upper
// edges of the panes are struck: small crowns, drops that spring away, and in
// heavy rain a haze of spray along them.

import { type Draw, FAST, type Pass } from '../pass';
import { Bits } from '../bits';
import { Program, Quads, full } from '../gl';
import { type Ledge, ledges } from '../ledges';
import { type SkyState, mix3, times } from '../state';
import { bandK } from '../../../../src/weather/worker/band';
import { sst } from '../../../../src/weather/worker/env';

/** A depth's: how far apart (px), how far a drop is from the next above it, its length, speed (px/s), half its width, strength. */
const DEPTHS = [
  [58, 860, 200, 1750, 1.05, 0.50],
  [27, 520, 126, 1320, 0.72, 0.40],
  [14, 310, 78, 960, 0.52, 0.30],
  [8, 200, 44, 700, 0.42, 0.19],
] as const;
/** The drops' pattern comes again after so many. */
const AGAIN = 256;

const RAIN = `
uniform vec4 uCell[4];   // how far apart, one above the other, the length, how far fallen (cells)
uniform vec4 uDrop[4];   // half the width, strength, how slanted, how many (0 to 1)
uniform vec3 uCol;
uniform vec4 uHow;       // the curtains' strength, how heavy, the curtains' fall
void main() {
  vec2 p = P;
  float k = band(p.x);
  if (k < 0.004) { o = vec4(0.0); return; }
  float a = 0.0;
  // It comes in sheets: here thicker, there thinner, and the wind moves them.
  float sheet = noise(vec2(p.x * 0.00042 - uWind.z * 0.0006, p.y * 0.00016 + uTime * 0.03)).r;
  float dense = mix(0.55, 1.25, smoothstep(0.25, 0.75, sheet));
  for (int i = 0; i < 4; i++) {
    vec4 c = uCell[i], d = uDrop[i];
    float x = (p.x - d.z * p.y) / c.x + float(i) * 17.3, col = floor(x);
    vec2 h = hash2(vec2(col, float(i) * 9.0 + 1.0));
    float y = p.y / c.y - c.w + h.y, id = floor(y);
    vec2 g = hash2(vec2(col * 1.7 + 3.0, mod(id, ${AGAIN}.0) + h.x * 31.0));
    float there = smoothstep(g.y * 0.98, g.y * 0.98 + 0.08, d.w * dense);
    if (there <= 0.0) continue;
    float dx = abs(fract(x) - 0.12 - 0.76 * g.x) * c.x;
    // Its head is where it falls to, and it thins out upwards.
    float up = (0.96 - fract(y)) * c.y;
    float body = up < 0.0 ? 0.0 : exp(-up / c.z * 2.6) * smoothstep(0.0, 3.0, up);
    float w = d.x * (0.55 + 0.45 * exp(-up / c.z * 1.5)) + 0.35 / uScale;
    float side = exp(-dx * dx / (w * w)) * min(1.0, d.x * 1.6 / w);
    a += side * body * d.y * there * (0.6 + 0.4 * h.x);
  }
  // Far away: no drops, only grey that hangs in folds and slants with the wind.
  float x = p.x - uDrop[3].z * p.y * 0.8;
  float fold = noise(vec2(x * 0.0021 - uWind.z * 0.0002, p.y * 0.00035 - uHow.z)).r * 0.6 + noise(vec2(x * 0.0072, p.y * 0.0007 - uHow.z * 2.1)).g * 0.4;
  float veil = uHow.x * smoothstep(0.36, 0.86, fold) * smoothstep(0.0, 0.35, p.y / uSize.y);
  // Where there is a light in the sky the drops before it catch it.
  float d = length(p - uLight.xy) / uSize.x;
  float near = 1.0 + 0.9 * uLight.z * exp(-d * 3.5);
  vec3 col = uCol * near + vec3(0.7, 0.8, 1.0) * uFlash.z * 0.8 * exp(-length(p - uFlash.xy) / uSize.x * 2.0);
  a *= k; veil *= k;
  o = dithered(vec4(col * a + uCol * 0.55 * veil, a * 0.55 + veil * 0.8));
}`;

const SPRAY_V = `
layout(location=0) in vec4 aBox;
out vec2 q; flat out float wide;
void main() { q = vec2(gl_VertexID & 1, gl_VertexID >> 1); wide = aBox.z; gl_Position = vec4((aBox.xy + q * aBox.zw) / uSize * 2.0 - 1.0, 0.0, 1.0); }`;
const SPRAY = `
in vec2 q; flat in float wide;
uniform vec3 uCol; uniform float uK;
void main() {
  vec2 p = P;
  float n = noise(vec2(p.x * 0.006 - uWind.z * 0.0012, uTime * 0.21 + q.y * 0.12)).r;
  float a = pow(q.y, 2.2) * smoothstep(0.25, 0.8, n) * smoothstep(0.0, 14.0, min(q.x, 1.0 - q.x) * wide) * uK * band(p.x);
  // Wet iron: a thin line of light along the edge.
  o = vec4(uCol * a, a * 0.7);
}`;

export class Rain implements Pass {
  readonly id = 'rain';
  private readonly prog = new Program('rain', RAIN);
  private readonly spray = new Program('spray', SPRAY, SPRAY_V);
  private readonly along = new Quads([4]);
  private readonly bits = new Bits();
  private edges: Ledge[] = [];
  private readonly fallen = [0, 0, 0, 0];
  private folds = 0;
  /** How many drops there are now, 0 to 1. */
  private much = 0;
  private slant = 0;
  private due = 0;

  lay(s: SkyState): void {
    this.edges = ledges(s.rims);
    this.along.clear();
    for (const e of this.edges) this.along.push(e.x0, e.y - 13, e.x1 - e.x0, 13);
  }
  step(s: SkyState, dt: number): void {
    const m = s.mix;
    const to = m.rain * (0.5 + 0.5 * m.heavy) * (1 + 0.25 * s.wind.gust);
    // It thickens over some seconds; the last drops fall out quicker.
    this.much += (to - this.much) * (1 - Math.exp(-dt / (to > this.much ? 2.2 : 0.9)));
    if (this.much < 0.002 && to === 0) this.much = 0;
    DEPTHS.forEach(([, y, , v], i) => (this.fallen[i] = (this.fallen[i]! + (v / y) * dt * (0.85 + 0.15 * m.heavy)) % AGAIN));
    this.folds += dt * 0.11;
    this.slant = Math.max(-0.5, s.wind.v / 620) * (0.55 + 0.45 * m.heavy);
    this.splashes(s, dt);
    this.bits.step(dt, s.wind.v * 0.5);
  }
  private splashes(s: SkyState, dt: number): void {
    if (this.much < 0.05) return;
    const wide = this.edges.reduce((n, e) => n + e.x1 - e.x0, 0);
    this.due += wide * 0.085 * this.much * dt;
    for (; this.due > 0; this.due--) {
      let at = s.random() * wide;
      const e = this.edges.find((q) => (at -= q.x1 - q.x0) < 0);
      if (!e) continue;
      const x = e.x1 + at;
      if (bandK(x, s.geom.W) < 0.02) continue;
      // The crown: low and wide, gone at once; and what springs out of it.
      this.bits.add({ x, y: e.y - 0.6, r: 0.7, vx: 14, long: 0.28, life: 0.11, a: 0.75, weight: 0 });
      const n = s.random() < 0.35 ? 3 : s.random() < 0.6 ? 2 : 1;
      for (let i = 0; i < n; i++) this.bits.add({ x, y: e.y - 1, vx: (s.random() - 0.5) * 95 + s.wind.v * 0.15, vy: -(38 + 88 * s.random()), r: 0.45 + 0.35 * s.random(), long: 0.008, life: 0.2 + 0.2 * s.random(), a: 0.65, weight: 620 });
    }
  }
  wants(): number {
    return this.much > 0.004 || this.bits.all.length ? FAST : 0;
  }

  back(d: Draw): void {
    const { s } = d;
    if (this.much <= 0.004) return;
    const [cell, drop] = [new Float32Array(16), new Float32Array(16)];
    DEPTHS.forEach(([x, y, len, , w, a], i) => {
      cell.set([x, y, len, this.fallen[i]!], i * 4);
      drop.set([w, a, this.slant * (1 - i * 0.07), Math.min(1, this.much * (i === 0 ? 0.8 : 1)) * (s.quality < 0.5 && i === 3 ? 0 : 1)], i * 4);
    });
    this.prog.use(d, { 'uCell[0]': cell, 'uDrop[0]': drop, uCol: times(s.air, 1.7 - 0.7 * s.day), uHow: [this.much * (0.10 + 0.13 * s.mix.heavy) * (0.7 + 0.3 * s.day), s.mix.heavy, this.folds, 0] });
    full(d.to);
  }
  front(d: Draw): boolean {
    const { s } = d;
    const haze = sst(0.4, 1, this.much) * 0.34;
    if (!this.bits.all.length && (haze < 0.01 || !this.edges.length)) return false;
    if (haze >= 0.01) {
      this.spray.use(d, { uCol: s.air, uK: haze });
      this.along.draw();
    }
    this.bits.draw(d, mix3(s.air, [1, 1, 1], 0.25 * s.day), 0.6, (x) => bandK(x, s.geom.W));
    return true;
  }
}
