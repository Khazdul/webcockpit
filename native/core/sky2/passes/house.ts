// Under a roof: a room that a fire off to the right warms, with the shadows of
// its beams leaning as the flames lean, dust in the light, and a window with the
// hour and the weather one came in from: the moon on the floor, rain on the
// pane. What kind of a room it is comes from its name (place-look.ts).

import { type Draw, type Pass } from '../pass';
import { Program, Quads, full } from '../gl';
import { SOFT } from '../glsl';
import { type Rgb, type SkyState, mix3, times } from '../state';
import { ease, sst } from '../../../../src/weather/worker/env';
import { LENS, LENS_GLSL, Stages } from '../stage';
import { ROOMS, type Room, houseStage } from './house-stages';

const LIT = `${LENS_GLSL}
uniform sampler2D uHow, uWhat;
uniform vec3 uFire, uFireCol, uCandle, uCandleCol;
uniform vec2 uSway;
uniform vec3 uWindow, uInCol, uSkyCol;    // where it is; what falls in through it, and its own soft light
uniform vec3 uWood, uPlaster, uStone;
uniform float uReach;
void main() {
  vec2 uv = P / uSize;
  vec4 g = texture(uHow, uv), w = texture(uWhat, uv);
  vec3 rd = dirAt(P); float t = uncode(g.z);
  vec3 p = rd * t, n = unoct(g.xy);
  vec2 lean = placeOf(p - vec3(uSway, 0.0) * 0.6 * sat(t / 6.0)) - placeOf(p);
  float seen = texture(uWhat, uv + lean / uSize).r;
  // Grain along the wood, the plaster's trowel, the stone's own.
  float a = noise(vec2(p.x * 0.9 + p.y * 0.9, p.z * 0.10 + p.x * 0.05) * vec2(0.5, 0.35)).g, b = noise(p.xy * 0.42 + p.z * 0.2).r;
  vec3 c0 = uWood * (0.65 + 0.75 * a), c1 = uPlaster * (0.72 + 0.56 * b), c2 = uStone * (0.62 + 0.76 * b);
  vec3 of = w.g < 0.5 ? mix(c0, c1, w.g * 2.0) : mix(c1, c2, w.g * 2.0 - 1.0);
  vec3 l = uFire - p; float far = length(l); l /= far;
  float fall = 1.0 / (1.0 + far * far * uReach);
  vec3 c = of * uFireCol * sat((dot(n, l) + 0.15) / 1.15) * seen * fall;
  c += of * uFireCol * vec3(0.95, 0.72, 0.58) * 0.085 * g.w * g.w / (1.0 + far * far * uReach * 0.4);
  if (luma(uCandleCol) > 0.0) { vec3 k = uCandle - p; float q = dot(k, k); c += of * uCandleCol * sat((dot(n, normalize(k)) + 0.25) / 1.25) / (1.0 + q * 2.2) * g.w; }
  // From without: a patch on the floor, and what the window gives the room round it.
  c += of * uInCol * w.a;
  vec3 k = uWindow - p; float q = dot(k, k); c += of * uSkyCol * sat(dot(n, normalize(k)) * 0.7 + 0.3) * g.w / (1.0 + q * 0.55) * sat((k.z + 0.3) * 2.0);
  c = mix(c, vec3(0.0), w.b);
  c = c / (1.0 + max(c.r, c.g) * 0.55);
  o = vec4(sqrt(sat(c)) + (grain(gl_FragCoord.xy) - 0.5) / 255.0, w.b);
}`;

const LAY = `${SOFT}${LENS_GLSL}
uniform sampler2D uLit, uWhat;
uniform vec3 uFire, uFireCol, uCandle, uCandleCol;
uniform vec3 uWindow, uInCol;
uniform vec3 uHigh, uLow, uGlowCol;       // the sky in the window
uniform vec4 uWet;                        // rain, how heavy, snow, stars
uniform vec4 uMoonIn;                     // in the window's sky: x, y (m at the window), r, strength
uniform float uAll, uBeam;
void main() {
  vec2 uv = P / uSize;
  vec3 c = soft(uLit, uv).rgb; c *= c;
  float glass = smoothstep(0.2, 0.85, soft(uWhat, uv).b);
  vec3 rd = dirAt(P);
  if (glass > 0.004) {
    // Old panes: what is behind them bends a little.
    vec2 q = (rd * (uWindow.z / rd.z)).xy;
    q += (vec2(noise(q * 0.5).r, noise(q * 0.5 + 0.4).g) - 0.5) * 0.10;
    float run = 0.0;
    if (uWet.x > 0.01) {
      // Drops that stand, and some that have got too heavy and run.
      for (int i = 0; i < 2; i++) {
        float s = i == 0 ? 9.0 : 17.0; vec2 id = floor(q * s), r = hash2(id + float(i) * 7.0), f = fract(q * s) - 0.25 - 0.5 * r;
        run += smoothstep(0.17, 0.05, length(f * vec2(1.0, 0.8))) * step(r.x, uWet.x * 0.55);
      }
      float lane = floor(q.x * 13.0), h = hash(vec2(lane, 3.0)), at = fract(uTime * (0.06 + 0.13 * h) + h * 9.0) * 3.0 - 1.0;
      float x = (fract(q.x * 13.0) - 0.5) + 0.22 * sin(q.y * 14.0 + h * 40.0), y = q.y - (1.1 - at * 1.0);
      run += step(h, uWet.x * 0.8) * smoothstep(0.16, 0.04, abs(x)) * (smoothstep(0.55, 0.0, y) * step(0.0, y) * 0.6 + smoothstep(0.05, 0.01, abs(y)));
      q += run * 0.12;
    }
    float up = sat((q.y - uWindow.y + 0.7) / 1.5);
    vec3 sky = mix(uLow, uHigh, up) + uGlowCol * exp(-up * 3.0);
    // Hills, and a wood on them.
    float hill = -0.18 + 0.20 * noise(vec2(q.x * 0.10, 0.2)).r + 0.05 * noise(vec2(q.x * 0.9, 0.6)).g;
    if (uWindow.z > 0.0) sky = mix(sky, sky * vec3(0.16, 0.19, 0.20), smoothstep(0.02, -0.02, q.y - uWindow.y - hill + 0.18));
    vec2 cell = q * 26.0; float st = hash(floor(cell)); sky += vec3(0.8, 0.88, 1.0) * uWet.w * step(0.972, st) * smoothstep(0.16, 0.0, length(fract(cell) - 0.5)) * up * 0.8;
    float m = length(q - uMoonIn.xy); sky += vec3(0.80, 0.88, 1.0) * uMoonIn.w * (smoothstep(uMoonIn.z, uMoonIn.z * 0.9, m) * 0.8 + 0.12 * exp(-m * m * 9.0));
    if (uWet.x > 0.01) { vec2 r = vec2(q.x * 24.0 + q.y * 2.0, q.y * 1.7 + uTime * 5.0); sky += uLow * 0.6 * uWet.x * smoothstep(0.80, 1.0, noise(r * vec2(0.13, 0.05)).b); sky = sky * (1.0 - 0.35 * run) + uHigh * run * 0.5; }
    if (uWet.z > 0.01) for (int i = 0; i < 3; i++) {
      float s = 7.0 + 5.0 * float(i); vec2 r = q * s + vec2(sin(uTime * 0.5 + float(i)) * 0.6, uTime * (1.7 - 0.3 * float(i))); vec2 id = floor(r), j = hash2(id + 5.0 * float(i));
      sky += (uLow + 0.05) * 1.5 * uWet.z * step(0.62, j.x) * smoothstep(0.13, 0.03, length(fract(r) - 0.25 - j * 0.5));
    }
    c = mix(c, sky, glass);
  }
  // The light that hangs in the air: from the window as a slanting sheaf, from the fire as a haze.
  vec2 wp = placeOf(uWindow), v = (P - wp) / uSize.x;
  float off = v.x + 0.02 - v.y * 0.52, down = v.y;
  c += uInCol * uBeam * exp(-off * off * 260.0) * smoothstep(-0.05, 0.10, down) * exp(-max(down, 0.0) * 5.5) * (0.7 + 0.6 * noise(vec2(off * 1.6, down * 0.2 + uTime * 0.002)).r);
  vec2 at = placeOf(uFire); float d = length((P - at) * vec2(1.0, 1.1)) / uSize.x;
  c += uFireCol * (0.020 * exp(-d * 4.5) + 0.014 * exp(-d * d * 10.0)) * (0.8 + 0.4 * noise(P * 0.0007 + uTime * 0.003).g);
  float lu = luma(c); c *= 1.22 * lu / (lu + 0.036) + 0.07;
  float quiet = mix(0.06, 1.0, pow(smoothstep(0.16, 0.74, uv.x), 1.4));
  vec2 e = (uv - 0.5) * 2.0;
  c *= quiet * (1.0 - 0.18 * dot(e, e));
  float y = luma(c), most = mix(0.045, 0.12, smoothstep(0.62, 0.80, uv.x)); c *= 1.0 / (1.0 + max(y - most * 0.5, 0.0) / most);
  // The candle's own flame: small, and the brightest there is.
  if (luma(uCandleCol) > 0.0) {
    vec2 f = P - placeOf(uCandle); float px = uLens.z * uSize.x / uCandle.z;
    vec2 q = f / px; q.x += 0.006 * sin(uTime * 3.1) * sat(-q.y * 20.0);
    float body = smoothstep(1.0, 0.55, length(vec2(q.x / (0.0115 * sat(0.35 + (q.y + 0.045) * 14.0)), (q.y + 0.012) / 0.040)));
    c += vec3(1.0, 0.62, 0.24) * body * 0.5 + uCandleCol * (0.10 * exp(-dot(q, q) * 130.0) + 0.030 * exp(-length(q) * 4.5));
  }
  o = dithered(vec4(pow(c * uAll, vec3(1.0 / 2.2)), 0.0));
}`;

const MOTE_V = `
layout(location=0) in vec4 aAt;     // place (px), size, how long
layout(location=1) in vec4 aLit;
layout(location=2) in vec2 aWay;    // which way it is drawn out
out vec2 q; flat out vec4 lit;
void main() {
  q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0; lit = aLit;
  vec2 p = aAt.xy + (q.x * aWay * aAt.w + q.y * vec2(-aWay.y, aWay.x)) * aAt.z;
  gl_Position = vec4(p / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
const MOTE = 'in vec2 q; flat in vec4 lit; void main() { float a = sat(1.0 - dot(q, q)); o = vec4(lit.rgb * lit.a * a * a, 0.0); }';

const HEARTH: Rgb = [1, 0.54, 0.22];
const MOTES = 40;
const FLICKER = 14;
const CALM = 6;
const QUICK = 26;

interface Ember { x: number; y: number; vx: number; vy: number; t: number; life: number }

export class House implements Pass {
  readonly id = 'house';
  private readonly lit = new Program('room lit', LIT, undefined, ['uHow', 'uWhat']);
  private readonly lay_ = new Program('room laid on', LAY, undefined, ['uLit', 'uWhat']);
  private readonly dust = new Program('dust in a room', MOTE, MOTE_V);
  private readonly quads = new Quads([4, 4, 2], 80);
  private readonly motes: { x: number; y: number; s: number; a: number }[] = [];
  private embers: Ember[] = [];
  private blow = 3;
  private heat = 0;
  private flare = { v: 1, to: 1, x: 0, y: 0 };
  private room: Room = 'timber';
  private seed = 0;
  private ready = false;
  private seen = 0;
  /** What it was like out there when one was there last. */
  private readonly sky = { rain: 0, heavy: 0, snow: 0, grey: 0, cover: 0 };

  constructor(private readonly stages = new Stages()) {}

  wants(s: SkyState): number {
    if (s.place.building < 0.004) return 0;
    if (!this.ready || this.seen < 0.97 || this.embers.length) return QUICK;
    if (s.look.window > 0.05 && Math.max(this.sky.rain, this.sky.snow) > 0.05) return QUICK - 6;
    return s.look.elven > 0.6 ? CALM : FLICKER;
  }
  step(s: SkyState, dt: number): void {
    const o = this.sky;
    const m = s.mix;
    if (m.outdoors > 0.9 && s.settled.weather !== null) [o.rain, o.heavy, o.snow, o.grey, o.cover] = [m.rain, m.heavy, m.snow, s.grey, Math.max(0, s.cover)];
    const k = s.place.building;
    if (k < 0.004) return void ((this.seen = 0), (this.embers = []));
    this.seen = Math.min(1, this.seen + (this.ready ? dt / 1.4 : 0));
    const to = s.lookTo;
    if (to.kind === 'building') {
      const room: Room = to.elven > 0.5 ? 'arcade' : to.smial > 0.5 ? 'hole' : to.stone > 0.5 || to.forge > 0.5 ? 'masonry' : 'timber';
      if (room !== this.room || s.seed !== this.seed) [this.room, this.seed, this.ready] = [room, s.seed, false];
    }
    const { T } = s;
    const f = this.flare;
    const calm = 1 - 0.85 * s.look.elven;
    if (s.random() < dt * 2.6) f.to = 1 + (s.random() - 0.55) * 0.42 * calm;
    f.v = ease(f.v, f.to, dt, 0.16);
    f.x = calm * (0.16 * Math.sin(T * 0.8) + 0.07 * Math.sin(T * 4.7) + 0.04 * Math.sin(T * 8.1 + 1));
    f.y = calm * (0.10 * Math.sin(T * 1.1 + 2) + 0.05 * Math.sin(T * 5.9));
    // The smith's bellows, and what flies when the iron is struck.
    const [W, H] = [s.geom.W, s.geom.H];
    this.blow -= dt;
    if (this.blow < 0) {
      this.blow = 4.5 + 4 * s.random();
      if (s.look.forge > 0.5 && s.quality > 0.5) for (let i = 0; i < 22; i++) this.embers.push({ x: W * 0.72, y: H * 0.74, vx: -60 - 330 * s.random(), vy: -60 - 330 * s.random(), t: -0.25 * s.random(), life: 0.5 + 0.9 * s.random() });
      else if (s.look.hearth > 0.4 && s.random() < 0.4) for (let i = 0; i < 4; i++) this.embers.push({ x: W * (0.76 + 0.1 * s.random()), y: H * 0.86, vx: -30 - 60 * s.random(), vy: -60 - 70 * s.random(), t: -0.6 * s.random(), life: 1.4 + s.random() });
    }
    this.heat = s.look.forge * (0.5 + 0.5 * Math.sin(T * 1.1)) ** 2;
    for (const e of this.embers) {
      e.t += dt;
      if (e.t < 0) continue;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.vy += (s.look.forge > 0.5 ? 620 : -10) * dt;
    }
    this.embers = this.embers.filter((e) => e.t < e.life && e.y < H);
    if (!this.motes.length) for (let i = 0; i < MOTES; i++) this.motes.push({ x: 0.36 + 0.6 * s.random(), y: s.random(), s: 0.9 + 1.2 * s.random(), a: 6.3 * s.random() });
    for (const d of this.motes) {
      d.x -= dt * (0.0035 + 0.003 * Math.sin(T * 0.23 + d.a));
      d.y += dt * (0.0022 * Math.sin(T * 0.31 + d.a * 3) - 0.0018);
      if (d.x < 0.34) d.x = 0.97;
      if (d.y < 0) d.y = 1;
    }
    const at = this.px(s, ROOMS[this.room].fire);
    const strong = k * this.seen * s.look.flame;
    if (strong > 0.05) s.sparks.push({ x: at[0], y: at[1], r: W * 0.36, k: (0.30 + 0.25 * this.heat) * strong * f.v, color: this.colour(s), calm: true });
  }
  private px({ geom: { W, H } }: SkyState, p: readonly [number, number, number]): [number, number] {
    return [LENS[0] * W + (p[0] / p[2]) * LENS[2] * W, LENS[1] * H - (p[1] / p[2]) * LENS[2] * W];
  }
  private colour(s: SkyState): Rgb {
    return mix3(mix3(HEARTH, [1, 0.40, 0.12], s.look.forge * 0.7), [1, 0.80, 0.56], s.look.elven);
  }
  /** What is seen in the window, and what falls in through it. */
  private outside(s: SkyState): { high: Rgb; low: Rgb; glow: Rgb; in: Rgb; soft: Rgb; stars: number } {
    const o = this.sky;
    const t = s.turn;
    const day = t ? (t.kind === 'rise' ? t.p : 1 - t.p) : s.day;
    const g = o.grey;
    const moon = s.moonlit * (0.3 + 0.7 * s.moon.phase) * (1 - 0.75 * o.cover);
    const high = mix3(mix3([0.006, 0.009, 0.022], [0.016, 0.026, 0.058], moon), mix3([0.16, 0.30, 0.55], [0.22, 0.26, 0.31], g), day);
    const low = mix3(mix3([0.010, 0.014, 0.028], [0.030, 0.046, 0.085], moon), mix3([0.40, 0.52, 0.66], [0.34, 0.38, 0.42], g), day);
    const glow: Rgb = t ? times(s.sun.color, 0.6 * Math.sin(Math.PI * Math.min(1, Math.max(0, t.p))) * (1 - 0.8 * g)) : [0, 0, 0];
    const sun = mix3(times([0.42, 0.60, 1], 0.62 * moon), times(mix3(s.sun.color, [1, 0.88, 0.66], 0.5), 1.1 * (1 - 0.9 * g)), day);
    const soft = times(mix3(low, high, 0.4), 1.5);
    return { high, low, glow, in: sun, soft, stars: (1 - day) * (1 - o.cover) * (1 - 0.6 * moon) };
  }

  before(d: Draw): void {
    const { s } = d;
    d.left.room = null;
    if (s.place.building < 0.004) return;
    const b = this.stages.get(d, houseStage(this.room, this.seed));
    this.ready = b !== null;
    if (!b) return;
    const l = s.look;
    const r = ROOMS[this.room];
    const f = this.flare;
    const out = this.outside(s);
    const fire = 0.45 + 0.55 * Math.max(l.hearth, l.elven, l.smial, l.forge * (0.7 + 0.6 * this.heat));
    const pic = d.picture('room', 0.5);
    d.into(pic, true);
    d.blend('none');
    this.lit.use(d, {
      uLens: LENS, uFire: [r.fire[0] + f.x, r.fire[1] + f.y, r.fire[2]], uFireCol: times(this.colour(s), r.bright * f.v * fire * (0.12 + 0.88 * l.flame)),
      uCandle: r.candle ?? [0, 0, 1], uCandleCol: r.candle ? times([1, 0.6, 0.27], 0.55 * l.flame * (0.9 + 0.1 * Math.sin(s.T * 7.1))) : [0, 0, 0],
      uSway: [f.x, f.y], uWindow: r.window, uInCol: times(out.in, l.window * (this.room === 'arcade' ? 0.9 : 1.1)), uSkyCol: times(out.soft, l.window * (this.room === 'arcade' ? 1.6 : 0.8)),
      uWood: mix3([0.34, 0.20, 0.115], [0.44, 0.27, 0.13], l.smial), uPlaster: mix3([0.50, 0.42, 0.31], [0.60, 0.50, 0.30], l.smial),
      uStone: mix3([0.36, 0.34, 0.32], [0.56, 0.58, 0.62], l.elven), uReach: r.reach,
    }, [b.how.tex, b.what.tex]);
    full(pic);
    d.left.room = pic;
  }

  back(d: Draw): void {
    const { s } = d;
    const pic = d.left.room;
    const b = pic && this.stages.get(d, houseStage(this.room, this.seed));
    if (!pic || !b) return;
    const { W, H } = s.geom;
    const l = s.look;
    const r = ROOMS[this.room];
    const f = this.flare;
    const all = sst(0, 1, s.place.building) * sst(0, 1, this.seen);
    const out = this.outside(s);
    const o = this.sky;
    const w = l.window;
    const fire = 0.45 + 0.55 * Math.max(l.hearth, l.elven, l.smial, l.forge * (0.7 + 0.6 * this.heat));
    const moon = s.moonlit * (1 - o.cover) * (1 - s.day);
    d.blend('add');
    this.lay_.use(d, {
      uLens: LENS, uFire: r.fire, uFireCol: times(this.colour(s), f.v * fire * l.flame), uCandle: r.candle ?? [0, 0, 1],
      uCandleCol: r.candle ? times([1, 0.58, 0.25], l.flame * (0.9 + 0.1 * Math.sin(s.T * 7.1))) : [0, 0, 0], uWindow: r.window, uInCol: times(out.in, w),
      uHigh: times(out.high, w), uLow: times(out.low, w), uGlowCol: times(out.glow, w), uWet: [o.rain * w, o.heavy, o.snow * w, out.stars * w],
      uMoonIn: [r.window[0] + 0.18, r.window[1] + 0.22, 0.10, moon * w], uAll: all, uBeam: 0.10 * (1 - o.rain * 0.7),
    }, [pic.tex, b.what.tex]);
    full(d.to);
    const q = this.quads;
    q.clear();
    const col = mix3(this.colour(s), [1, 0.92, 0.78], 0.45);
    const at = this.px(s, r.window);
    for (const m of this.motes.slice(0, Math.round(MOTES * (0.5 + 0.5 * s.quality)))) {
      const [x, y] = [m.x * W, m.y * H * 0.94];
      // In the sheaf from the window, or near the fire.
      const [dx, dy] = [(x - at[0]) / W, (y - at[1]) / W];
      const beam = Math.exp(-((dx + 0.02 - dy * 0.52) ** 2) * 260) * sst(0, 0.08, dy) * w * Math.min(1, out.in[0] + out.in[2]);
      const a = all * (0.55 + 0.45 * Math.sin(s.T * 0.8 + m.a * 5)) * (0.45 * beam + 0.13 * l.flame * fire * sst(0.42, 0.75, m.x));
      if (a > 0.012) q.push(x, y, m.s, 1, ...mix3(col, out.in, beam), a, 1, 0);
    }
    for (const e of this.embers) {
      if (e.t < 0) continue;
      const v = Math.hypot(e.vx, e.vy) || 1;
      const a = all * (1 - e.t / e.life) * sst(0.3, 0.55, e.x / W);
      q.push(e.x, e.y, 1.1, 1 + v * 0.012, 1, 0.55 + 0.3 * (1 - e.t / e.life), 0.18, a * 0.9, e.vx / v, e.vy / v);
    }
    this.dust.use(d);
    q.draw();
  }
}
