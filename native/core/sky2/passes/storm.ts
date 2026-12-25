// Lightning, when the game has it: a flash inside the clouds that shows their
// folds from within, and in about half of them a bolt that feels its way down
// and then strikes. All that is lit by it reads `SkyState.flash`: clouds,
// rain, mist, the iron. Never a white window. While a storm lasts it also
// flickers far off, low and soundless, at the times of lightning.ts, as the map does.

import { type Draw, FAST, type Pass } from '../pass';
import { Program, Quads, full } from '../gl';
import { boltAfter } from '../../lightning';
import type { SkyState } from '../state';
import { clamp, lerp, sst } from '../../../../src/weather/worker/env';

const BOLT_V = `
layout(location=0) in vec4 aSeg;   // from, to
layout(location=1) in vec3 aHow;   // half its width at either end, how bright
out vec2 p; flat out vec4 s; flat out vec3 h;
uniform float uDown;               // how far down it has come (px)
void main() {
  s = aSeg; h = aHow;
  vec2 a = min(s.xy, s.zw) - 46.0, b = max(s.xy, s.zw) + 46.0;
  p = mix(a, b, vec2(gl_VertexID & 1, gl_VertexID >> 1));
  if (min(s.y, s.w) > uDown) p = a;
  gl_Position = vec4(p / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
const BOLT = `
in vec2 p; flat in vec4 s; flat in vec3 h;
uniform float uDown;
void main() {
  vec2 v = s.zw - s.xy; float t = sat(dot(p - s.xy, v) / max(dot(v, v), 1e-3));
  float d = length(p - s.xy - v * t), w = mix(h.x, h.y, t);
  float core = 1.0 - smoothstep(w * 0.55, w + 0.7 / uScale, d);
  float near = exp(-d / (1.5 + w * 2.0)) * 0.62, air = exp(-d / 13.0) * 0.20 * min(1.0, w);
  float k = h.z * smoothstep(uDown + 10.0, uDown - 30.0, p.y);
  o = vec4(core * k, near * k, air * k * smoothstep(46.0, 25.0, d), 1.0);
}`;
const SHOW = `
uniform sampler2D uBolt;
uniform float uK, uCore;
void main() {
  vec3 b = textureLod(uBolt, P / uSize, 0.0).rgb;
  vec3 c = vec3(1.0, 0.98, 1.0) * b.r * uCore + vec3(0.62, 0.70, 1.0) * b.g * uK + vec3(0.42, 0.45, 0.95) * b.b * uK;
  float k = band(P.x);
  o = vec4(min(c, vec3(1.0)) * k, sat(b.r * uCore) * k);
}`;

/** The strokes of a flash: when (s after the first), how bright. */
interface Flash {
  at: number;
  x: number;
  y: number;
  k: number;
  strokes: [number, number][];
  /** Seconds the leader feels its way down first; 0: no bolt. */
  lead: number;
  down: number;
}

/** A crooked way from a to b: halves that are pushed aside, less and less. */
export function crooked(ax: number, ay: number, bx: number, by: number, rough: number, random: () => number, least = 9): number[] {
  const len = Math.hypot(bx - ax, by - ay);
  if (len < least) return [ax, ay, bx, by];
  const k = (random() - 0.5) * rough * len;
  const u = 0.4 + 0.2 * random();
  const [mx, my] = [lerp(ax, bx, u) - ((by - ay) / len) * k, lerp(ay, by, u) + ((bx - ax) / len) * k];
  return [...crooked(ax, ay, mx, my, rough, random, least), ...crooked(mx, my, bx, by, rough, random, least).slice(2)];
}

export class Storm implements Pass {
  readonly id = 'storm';
  private readonly prog = new Program('bolt', BOLT, BOLT_V);
  private readonly show = new Program('bolt shown', SHOW, undefined, ['uBolt']);
  private readonly quads = new Quads([4, 3], 512);
  private flash: Flash | null = null;
  private drawnTo = -1;
  /** Until when (the clock's ms) the storm's flashes have been seen to. */
  private gone = 0;
  private bolts = 0;

  event(s: SkyState, name: string): void {
    if (name !== 'strike' || !s.cats.lightning || !s.mix.outdoors || s.roof === 1) return;
    this.strike(s);
  }
  private strike(s: SkyState): void {
    // (Every second one at least is a bolt.)
    const bolt = s.random() < 0.55 || this.bolts > 0;
    this.bolts = bolt ? 0 : this.bolts + 1;
    this.begin(s, bolt, 1);
  }
  private begin(s: SkyState, bolt: boolean, k: number): void {
    const { W, H } = s.geom;
    const R = s.random;
    const left = s.band * 0.86;
    // Where it is seen: out of a dozen places the one that panes and text hide least.
    let [x, free] = [W * 0.9, -1];
    for (let i = 0; i < 12; i++) {
      const at = left + (W * 0.94 - left) * (0.04 + 0.92 * R());
      const f = this.seen(s, at) + 0.3 * R();
      if (f > free) [x, free] = [at, f];
    }
    const y = H * (k < 1 ? 0.4 + 0.08 * R() : 0.14 + 0.16 * R());
    const strokes: [number, number][] = [[0, 1]];
    let t = 0;
    for (let i = 0, n = k < 1 ? 1 : 1 + Math.floor(R() * 2.4); i < n; i++) strokes.push([(t += 0.09 + 0.15 * R()), 0.4 + 0.45 * R()]);
    const lead = bolt ? 0.13 + 0.06 * R() : 0;
    this.flash = { at: s.T, x, y, k, strokes, lead, down: 0 };
    if (bolt) this.grow(s, x, y);
  }
  /** How much of the sky at `x` is open, 0 to 1. */
  private seen(s: SkyState, x: number): number {
    const { H, panes } = s.geom;
    let n = 0;
    for (let i = 0; i < 12; i++) {
      const y = H * (0.12 + 0.055 * i);
      if (s.reach.k(x, y) < 0.4 && !panes.some((p) => x > p.x && x < p.x + p.w && y > p.y && y < p.y + p.h)) n++;
    }
    return n / 12;
  }
  /** The bolt from the cloud to somewhere low, with branches that come to nothing. */
  private grow(s: SkyState, x: number, y: number): void {
    const { W, H } = s.geom;
    const R = s.random;
    this.quads.clear();
    this.drawnTo = -1;
    const branch = (ax: number, ay: number, bx: number, by: number, w: number, k: number, deep: number): void => {
      const way = crooked(ax, ay, bx, by, 0.36, R);
      const n = way.length / 2 - 1;
      for (let i = 0; i < n; i++) {
        const [u, v] = [i / n, (i + 1) / n];
        // The main one keeps its strength; a branch dies out.
        const thin = (q: number): number => (deep ? w * (1 - 0.85 * q) : w * (1 - 0.3 * q));
        this.quads.push(way[2 * i]!, way[2 * i + 1]!, way[2 * i + 2]!, way[2 * i + 3]!, thin(u), thin(v), k * (deep ? 1 - 0.75 * u : 1));
        if (deep < 3 && u > 0.08 && u < 0.92 && R() < (deep ? 0.045 : 0.085)) {
          const [dx, dy] = [bx - ax, by - ay];
          const a = Math.atan2(dy, dx) + (R() < 0.5 ? -1 : 1) * (0.35 + 0.6 * R());
          const len = Math.hypot(dx, dy) * (1 - u) * (0.22 + 0.4 * R());
          branch(way[2 * i + 2]!, way[2 * i + 3]!, way[2 * i + 2]! + Math.cos(a) * len, way[2 * i + 3]! + Math.sin(a) * len, w * 0.52, k * 0.6, deep + 1);
        }
      }
    };
    branch(x, y, clamp(x + (R() - 0.5) * W * 0.16, s.band, W), H * (0.62 + 0.2 * R()), 1.5, 1, 0);
  }

  step(s: SkyState): void {
    if (s.told > 0 && s.mix.rain + s.mix.snow > 0.4 && s.cats.lightning) {
      const now = s.date();
      const next = boltAfter(s.told, Math.max(this.gone, s.told));
      if (next && next.at <= now) {
        this.gone = next.at;
        // (One that came while nothing was drawn has gone by.)
        if (now - next.at < 400 && !this.flash) next.k < 1 ? this.begin(s, false, next.k) : this.strike(s);
      }
    }
    const f = this.flash;
    s.flash.k = 0;
    if (!f) return;
    const t = s.T - f.at - f.lead;
    let k = 0;
    if (t < 0) k = 0.10 * sst(-f.lead, 0, t);
    for (const [at, b] of f.strokes) if (t >= at) k = Math.max(k, b * sst(0, 0.03, t - at) * (0.75 * Math.exp(-(t - at) / 0.07) + 0.25 * Math.exp(-(t - at) / 0.32)));
    if (t > 1.6) return void (this.flash = null);
    [s.flash.x, s.flash.y, s.flash.k] = [f.x, f.y, k * f.k];
    f.down = t < 0 ? 1 + t / f.lead : 1;
    if (f.lead && t >= 0) s.sparks.push({ x: f.x, y: s.geom.H * 0.45, r: s.geom.W * 0.16, k: k * 0.8, color: [0.75, 0.82, 1] });
  }
  wants(): number {
    return this.flash ? FAST * 2 : 0;
  }

  back(d: Draw): void {
    const { s } = d;
    const f = this.flash;
    if (!f?.lead) return;
    const { W, H } = s.geom;
    const t = s.T - f.at - f.lead;
    const pic = d.picture('bolt', 1);
    const down = Math.round(f.down * 8) / 8;
    if (down !== this.drawnTo) {
      this.drawnTo = down;
      const to = d.to;
      d.into(pic, true);
      d.blend('max');
      this.prog.use(d, { uDown: lerp(f.y, H * 1.05, down) });
      this.quads.draw();
      d.into(to);
    }
    const lead = t < 0;
    const k = lead ? 0.34 : Math.min(1, s.flash.k * 1.25);
    // The channel glows on after the stroke, thinner and thinner.
    const core = lead ? 0.24 : Math.max(k, 0.5 * Math.exp(-t / 0.3));
    if (core < 0.01) return;
    d.blend('over');
    this.show.use(d, { uK: k, uCore: core }, [pic.tex]);
    full(d.to, [0, 0, W, H]);
  }
}
