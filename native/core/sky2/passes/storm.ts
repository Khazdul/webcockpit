// Lightning, when the game has it: light within the clouds, and under some of them a fine bolt far away. A strike is one course
// in time: a glimmer in the cover, a peak, an even fall, and at most two weaker flashes after it before it is dark again.
// The light goes along a channel in the cover and is drawn by the clouds' own thickness (clouds.ts, MASSES, from
// `SkyState.glows`). A bolt comes out of the foot of that light and goes down in the rain. How far off it all is, is told by
// all of it at once: the farther, the lower its cloud hangs and the nearer the horizon it ends, the smaller, thinner, paler.
// What else is lit reads `SkyState.flash`: the high clouds, rain, mist, the iron. Never a white window, and never more than
// three flashes a second. While a storm lasts it also flickers by itself, at the times of lightning.ts, as the map does.

import { type Draw, FAST, type Pass } from '../pass';
import { Program, Quads, type Target, full } from '../gl';
import { boltAfter } from '../../lightning';
import type { SkyState } from '../state';
import { clamp, lerp, sst } from '../../../../src/weather/worker/env';
import { PART } from './clouds';

const REACH = 40;
const BOLT_V = `
layout(location=0) in vec4 aSeg;   // from, to
layout(location=1) in vec4 aHow;   // half its width at either end, how bright, 1: the channel itself, 0: a branch
out vec2 p; flat out vec4 s; flat out vec4 h;
void main() {
  s = aSeg; h = aHow;
  vec2 a = min(s.xy, s.zw) - ${REACH}.0, b = max(s.xy, s.zw) + ${REACH}.0;
  p = mix(a, b, vec2(gl_VertexID & 1, gl_VertexID >> 1));
  gl_Position = vec4(p / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
// Once for each bolt. r: the channel, g: its branches, b: the light close to them, a: what the rain round them scatters.
const BOLT = `
in vec2 p; flat in vec4 s; flat in vec4 h;
void main() {
  vec2 v = s.zw - s.xy; float t = sat(dot(p - s.xy, v) / max(dot(v, v), 1e-3));
  float d = length(p - s.xy - v * t), w = mix(h.x, h.y, t);
  // (A line thinner than a pixel is a paler one.)
  float core = (1.0 - smoothstep(max(w - 0.5 / uScale, 0.0), w + 0.8 / uScale, d)) * min(1.0, w * uScale * 1.6) * h.z;
  float near = exp(-d / (1.2 + w * 2.2)) * h.z, air = exp(-d / 12.0) * h.z * (0.35 + 0.65 * h.w);
  o = vec4(core * h.w, core * (1.0 - h.w), near, air * smoothstep(${REACH}.0, ${REACH / 2}.0, d));
}`;
const SHOW = `
uniform sampler2D uBolt, uClouds;
uniform vec4 uWay;                 // the foot of its cloud, where it ends, how far down it has come (px), how much of the clouds there is
uniform vec4 uHow;                 // how bright: the channel, its branches, the light round them; how far off (0 to 1)
uniform vec3 uPlace;               // its x, how wide the lit air is (px), how much day
void main() {
  vec2 p = P;
  float b = shown(p); if (b < 0.004) { o = vec4(0.0); return; }
  vec4 t = textureLod(uBolt, p / uSize, 0.0);
  vec4 n = noise(p * vec2(0.0011, 0.0007) + uPlace.x * 0.01), m = noise(p * vec2(0.0042, 0.0030) + 0.3);
  float long_ = uWay.y - uWay.x, u = (p.y - uWay.x) / long_;
  vec4 c = textureLod(uClouds, vec2(p.x, min(p.y, uSize.y * ${PART} - 1.0)) / uSize / vec2(1.0, ${PART}), 0.0) * uWay.w;
  // Out of the cloud: its rags hang before the first of it.
  float out_ = smoothstep(0.12, 0.56, u + (n.r - 0.5) * 0.30 + (m.r - 0.5) * 0.26);
  float see = mix(1.0, out_, max(c.a, 0.35)) * smoothstep(0.0, 0.30, u);
  // Down in the rain, that falls in curtains: thicker the further down, and thicker the further off.
  see *= mix(1.0, 0.42 + 0.95 * n.g, 0.55 + 0.35 * uHow.w) * (1.0 - smoothstep(0.62, 1.0, u + (n.b - 0.5) * 0.25));
  float down = smoothstep(uWay.z + 6.0, uWay.z - 40.0, p.y);
  float core = (t.r * uHow.x + t.g * uHow.y) * see * down;
  float near = t.b * uHow.z * 0.30 * see * down, air = t.a * uHow.z * 0.13 * see * down;
  // The air under the cloud is lit as well, wide and faint.
  vec2 a = vec2((p.x - uPlace.x) / uPlace.y, (u - 0.30) / 0.62);
  float wide = exp(-dot(a, a) * 2.6) * uHow.z * (0.45 + 1.1 * n.r) * 0.085;
  // And the cloud's foot, just where it comes out: soft, without a middle of its own.
  vec2 e = vec2((p.x - uPlace.x) / uPlace.y, (u - 0.10) / 0.42); float far = sat(1.0 - length(e) * 0.56); wide += exp(-length(e) * 3.2) * far * far * uHow.z * (0.30 + 1.3 * m.r) * 0.11;
  vec3 tint = mix(vec3(0.58, 0.68, 1.0), vec3(0.84, 0.89, 1.0), uPlace.z);
  vec3 col = mix(vec3(0.90, 0.93, 1.0), vec3(1.0, 0.99, 0.97), uPlace.z) * core + tint * (near + air + wide);
  o = dithered(vec4(col, sat(core * 0.7)) * b);
}`;

/** The strokes of a flash: when (s after the first), how bright. */
interface Flash {
  at: number;
  x: number;
  /** The foot of its cloud, and where it ends. */
  y: number;
  end: number;
  k: number;
  /** How far off, 0 to 1. */
  off: number;
  strokes: [number, number][];
  bolt: boolean;
  /** There is no low cover. */
  open: boolean;
  /** The channel's lengths in the cover: over the bolt, and where the later flashes go on. */
  ways: [[number, number], [number, number]][];
}
/** The cloud lights up so long before the bolt is out of it, s; and it comes down in so long. */
const LEAD = 0.14;
const DOWN = 0.09;
/** Never less between two strokes, s. */
const APART = 0.36;
/** It is over so long after the last one, s. */
const ENDS = 1.3;
/** So many of the strikes show a bolt. */
const BOLTS = 0.5;

/** A crooked way from a to b: halves that are pushed aside, less and less; `rough`: how much, for a piece so long. */
export function crooked(ax: number, ay: number, bx: number, by: number, rough: number | ((len: number) => number), random: () => number, least = 9): number[] {
  const len = Math.hypot(bx - ax, by - ay);
  if (len < least) return [ax, ay, bx, by];
  const k = (random() - 0.5) * (typeof rough === 'number' ? rough : rough(len)) * len;
  const u = 0.38 + 0.24 * random();
  const [mx, my] = [lerp(ax, bx, u) - ((by - ay) / len) * k, lerp(ay, by, u) + ((bx - ax) / len) * k];
  return [...crooked(ax, ay, mx, my, rough, random, least), ...crooked(mx, my, bx, by, rough, random, least).slice(2)];
}

export class Storm implements Pass {
  readonly id = 'storm';
  private readonly prog = new Program('bolt', BOLT, BOLT_V);
  private readonly show = new Program('bolt shown', SHOW, undefined, ['uBolt', 'uClouds']);
  private readonly quads = new Quads([4, 4], 512);
  private flash: Flash | null = null;
  /** The picture this bolt has been drawn in. */
  private drawn: Target | null = null;
  /** Until when (the clock's ms) the storm's flashes have been seen to. */
  private gone = 0;
  /** How many there have been, and where the last one was: no two after each other are alike. */
  private n = 0;
  private last: number[] = [];
  /** One that came while another was still alight: it waits for its turn, so that no light is cut off and never too many come at once. */
  private next: number | null = null;

  event(s: SkyState, name: string): void {
    // (A try begins from the beginning: its first one has a bolt.)
    if (name === 'jump') this.n = 0;
    if (name !== 'strike' || !s.cats.lightning || !s.mix.outdoors || s.roof === 1) return;
    this.strike(s, 0);
  }
  /** One; `far`: no nearer than this (0 to 1). */
  private strike(s: SkyState, far: number): void {
    if (this.flash) return void (this.next = far);
    const { W, H } = s.geom;
    const R = s.random;
    // Near and far by turns, and a bolt in half of them: by lots that fill their room evenly.
    const lot = (step: number, from: number): number => (from + this.n * step) % 1;
    const off = lerp(Math.max(0.10, far), 0.92, clamp(lot(0.618, 0.36) + 0.10 * (R() - 0.5), 0, 1));
    const open = s.deck < 0.5, bolt = !open && lot(0.7549, 0) < BOLTS;
    this.n++;
    const left = s.band * 0.86;
    // Where it is seen: out of these places the one that panes and text hide least, and if it can be not where the last three were.
    let [x, free] = [W * 0.9, -9];
    for (let i = 0; i < 28; i++) {
      const at = left + (W * 0.94 - left) * (0.04 + 0.92 * R());
      // (First that it is seen itself, then with room at its sides: a bolt right beside a pane's edge is cut off by it.)
      const own = this.seen(s, at), f = 1.5 * own + Math.min(this.seen(s, at - 0.025 * W), own, this.seen(s, at + 0.025 * W)) + 0.3 * R() - this.last.reduce((n, was, i) => n + [0.2, 0.3, 0.45][i + 3 - this.last.length]! * Math.exp(-(((at - was) / (0.09 * W)) ** 2)), 0);
      if (f > free) [x, free] = [at, f];
    }
    this.last = [...this.last.slice(-2), x];
    const strokes: [number, number][] = [[0, 1]];
    let t = 0;
    for (let i = 0, n = Math.floor(R() * 2.6); i < n; i++) strokes.push([(t += APART + 0.24 * R()), (i ? 0.22 : 0.32) + 0.18 * R()]);
    // The nearer end is far off too: what is far lies between the cover's foot and the horizon, that come nearer each other.
    const y = H * (lerp(0.285, 0.41, off) + 0.03 * R());
    const end = H * (lerp(0.575, 0.53, off) + 0.02 * R());
    // The channel: from over the bolt up into the cloud and aside, then on from there.
    const wide = W * lerp(0.075, 0.035, off) * (R() < 0.5 ? -1 : 1), high = H * lerp(0.10, 0.035, off);
    const ways: Flash['ways'] = [];
    let a: [number, number] = [x - wide * 0.4, y - high * 0.15];
    for (let i = 0; i < strokes.length; i++) {
      const b: [number, number] = [a[0] + wide * (0.5 + 0.8 * R()), clamp(a[1] - high * (i ? R() - 0.4 : 0.5 + 0.6 * R()), H * 0.12, H * 0.42)];
      ways.push([a, b]);
      a = [lerp(a[0], b[0], 0.6), lerp(a[1], b[1], 0.6)];
    }
    this.flash = { at: s.T, x, y, end, k: lerp(1, 0.66, off), off, strokes, bolt, open, ways };
    this.quads.clear();
    this.drawn = null;
    if (bolt) this.grow(s, this.flash);
  }
  /** How much of the sky at `x` is open, 0 to 1. */
  private seen(s: SkyState, x: number): number {
    const { H, panes } = s.geom;
    let n = 0;
    for (let i = 0; i < 12; i++) {
      const y = H * (0.22 + 0.034 * i);
      if (s.reach.k(x, y) < 0.4 && !panes.some((p) => x > p.x && x < p.x + p.w && y > p.y && y < p.y + p.h)) n++;
    }
    return n / 12;
  }
  /** Where it ends, so far aside: on the side that is seen best. */
  private foot(s: SkyState, f: Flash, aside: number): number {
    return f.x + (this.seen(s, f.x + aside) < this.seen(s, f.x - aside) ? -aside : aside);
  }
  /** The bolt from the cloud down, with branches that come to nothing. */
  private grow(s: SkyState, f: Flash): void {
    const R = s.random;
    const all = f.end - f.y;
    const least = lerp(9, 5, f.off);
    // (The small pieces are the more crooked for their size.)
    const rough = (len: number): number => lerp(0.46, 0.20, Math.min(1, len / all));
    const branch = (ax: number, ay: number, bx: number, by: number, w: number, k: number, deep: number, forks: number): void => {
      const way = crooked(ax, ay, bx, by, rough, R, least);
      const n = way.length / 2 - 1;
      let kink = 1;
      for (let i = 0; i < n; i++) {
        const [u, v] = [i / n, (i + 1) / n];
        // The main one keeps its strength; a branch dies out.
        const thin = (q: number): number => w * (deep ? 1 - 0.8 * q : 1 - 0.25 * q);
        // (Where it goes along the eye's way it is brighter.)
        kink += (0.72 + 0.5 * R() - kink) * 0.5;
        this.quads.push(way[2 * i]!, way[2 * i + 1]!, way[2 * i + 2]!, way[2 * i + 3]!, thin(u), thin(v), Math.min(1, k * kink * (deep ? (1 - u) ** 0.8 : 1)), deep ? 0 : 1);
        if (deep < 3 && u > 0.10 && u < 0.88 && R() < forks / n) {
          // Down and aside, never up again.
          const a = clamp(Math.atan2(by - ay, bx - ax) + (R() < 0.5 ? -1 : 1) * (0.26 + 0.50 * R()), 0.5, Math.PI - 0.5);
          const len = Math.hypot(bx - ax, by - ay) * (1 - 0.7 * u) * (0.18 + 0.42 * R() * R() + 0.1 * R());
          const [x, y] = [way[2 * i + 2]!, way[2 * i + 3]!];
          branch(x, y, x + Math.cos(a) * len, y + Math.sin(a) * len, w * 0.62, k * (deep ? 0.66 : 0.72), deep + 1, forks * 0.42);
        }
      }
    };
    branch(f.x, f.y, this.foot(s, f, (R() - 0.5) * all * 0.66), f.end, lerp(0.72, 0.36, f.off), 1, 0, 4 + 7 * R());
  }

  step(s: SkyState): void {
    if (s.told > 0 && s.mix.rain + s.mix.snow > 0.4 && s.cats.lightning) {
      const now = s.date();
      const next = boltAfter(s.told, Math.max(this.gone, s.told));
      if (next && next.at <= now) {
        this.gone = next.at;
        // (One that came while nothing was drawn has gone by.)
        if (now - next.at < 400 && !this.flash) this.strike(s, next.k < 1 ? 0.7 : 0);
      }
    }
    const f = this.flash;
    if (!f) return;
    const t = s.T - f.at - LEAD;
    const over = t - f.strokes[f.strokes.length - 1]![0];
    if (over > ENDS) {
      const next = this.next;
      this.flash = this.next = null;
      if (next !== null) this.strike(s, next);
      return;
    }
    const last = 1 - sst(ENDS - 0.5, ENDS, over);
    // First a glimmer within; then the flashes, each up in some two pictures and evenly down. The first one's place goes on
    // glowing under those after it: between them it is never dark.
    const lead = 0.17 * sst(-LEAD, -0.02, t) * Math.exp(-Math.max(t, 0) / 0.3);
    let all = 0;
    f.strokes.forEach(([at, b], i) => {
      const own = stroke(t - at, 0.13, 0.50) * b;
      let k = own;
      if (!i) for (const [at2, b2] of f.strokes.slice(1)) k = Math.max(k, 0.8 * b2 * stroke(t - at2, 0.13, 0.50));
      else k *= 0.7;
      k = Math.max(k, i ? 0 : lead) * f.k * last;
      if (k > 0.002) s.glows.push({ a: f.ways[i]![0], b: f.ways[i]![1], k, r: lerp(0.43, 0.20, f.off) * (i ? 0.8 : 1) });
      all = Math.max(all, k);
    });
    // (For all else it is one light, and fainter than in the cloud.)
    [s.flash.x, s.flash.y, s.flash.k] = [f.x, f.y, all * 0.42];
  }
  wants(): number {
    return this.flash ? FAST : 0;
  }

  back(d: Draw): void {
    const { s } = d;
    const f = this.flash;
    if (!f) return;
    const t = s.T - f.at - LEAD;
    if (t <= -DOWN) return;
    // The channel glows on after each stroke; the branches have the first one only.
    let main = 0, light = 0;
    for (const [at, b] of f.strokes) if (t >= at) [main, light] = [Math.max(main, b * (at ? stroke(t - at, 0.12, 0.34) : fall(t, 0.12, 0.34))), Math.max(light, b * stroke(t - at, 0.10, 0.30))];
    const first = t < 0 ? 0.35 : fall(t, 0.08, 0.20);
    if (t < 0) main = 0.35;
    // (Down to nothing, not to the last step of the screen's.)
    [main, light] = [Math.max(main - 0.02, 0), Math.max(light - 0.02, 0)];
    if (Math.max(main, light) <= 0) return;
    const { W, H } = s.geom;
    const pic = d.picture('bolt', 1);
    if (this.drawn !== pic) {
      this.drawn = pic;
      const to = d.to;
      d.into(pic, true);
      d.blend('max');
      this.prog.use(d);
      this.quads.draw();
      d.into(to);
    }
    const bright = lerp(0.82, 0.54, f.off) * lerp(1, 0.74, s.day);
    const wide = (f.end - f.y) * 0.75;
    const clouds = d.left.clouds;
    d.blend('over');
    this.show.use(d, {
      uWay: [f.y, f.end, t < 0 ? lerp(f.y, f.end, 1 + t / DOWN) : H, clouds ? 1 : 0],
      uHow: [f.bolt ? main * bright : 0, f.bolt ? first * bright : 0, light * bright * lerp(1, 0.75, s.day) * (f.open ? 2.2 : 1), f.off],
      uPlace: [f.x, wide, s.day],
    }, [pic.tex, (clouds ?? pic).tex]);
    // (All of its light ends within this: 1.8 of the foot's ellipse.)
    full(d.to, [f.x - wide * 1.85, f.y - wide * 0.95, wide * 3.7, f.end - f.y + wide * 1.15]);
  }
}
/** Down from 1: a quick part and one that lingers. */
const fall = (t: number, quick: number, slow: number): number => 0.62 * Math.exp(-t / quick) + 0.38 * Math.exp(-t / slow);
/** The same, up in some two pictures first. */
const stroke = (t: number, quick: number, slow: number): number => (t <= 0 ? 0 : sst(0, 0.075, t) * fall(t, quick, slow));
