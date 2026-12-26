// What stands round one out of doors, low in the window or far behind the
// text, in the sky's own light: the roofs of a town with their windows and their smoke, a
// wood with its shade and its shafts of light (a dark one under Mirkwood, a green one in the
// Shire), ridges, the light that water throws; and under water itself. The open
// field and the road have only a breath of it.

import { type Draw, type Pass } from '../pass';
import { Program, Quads, full } from '../gl';
import { type Rgb, type SkyState, mix3, times } from '../state';
import { sst } from '../../../../src/weather/worker/env';

/** Where the ground begins to show, share of the height. */
const TOP = 0.56;

const TOWN = `
uniform vec4 uK;            // all of it, how much night, wind, how far smoke has gone
uniform vec3 uRoof, uHaze, uWin;
float pick(float x) { return hash(vec2(x, 7.3)); }
// One row of houses: how high they stand at x, and the house's own number and place in it.
float row(float x, float wide, float seed, out vec3 house) {
  float i = floor(x / wide), f = fract(x / wide), k = pick(i + seed);
  float tall = 0.45 + 0.75 * k, w = 0.80 + 0.20 * pick(i + seed + 3.0);
  float g = abs(f - 0.5) * 2.0 / w;
  float wall = tall * 0.52, top = wall + (1.0 - g) * tall * (0.55 + 0.45 * pick(i + seed + 5.0));
  // Some have their long side to us, a few are towers.
  if (k > 0.35 && k < 0.62) top = wall + min((1.0 - g) * 2.6, 0.42 * tall);
  if (k > 0.93) top = g < 0.40 ? 1.55 + max(0.40 - g, 0.0) * 2.4 : top;
  float c = 0.24 + 0.5 * pick(i + seed + 8.0); if (abs(f - c) < 0.045) top = max(top, wall + tall * 0.62);
  house = vec3(i + seed, f, wall);
  return g > 1.0 ? wall * 0.55 : top;
}
void main() {
  vec4 c = vec4(0.0); float foot = uSize.y - 46.0;
  c += vec4((uWin * 0.050 * uK.y + uHaze * 1.6) * exp(-max(foot - P.y, 0.0) / (uSize.y * 0.12)) * (0.8 + 0.4 * noise(vec2(P.x * 0.0011, 0.3)).r), 0.0);
  for (int r = 0; r < 3; r++) {
    float n = float(r), wide = 78.0 + 40.0 * n, tall = 84.0 + 30.0 * n, y = (foot - 34.0 + 17.0 * n - P.y) / tall + 0.10;
    y += (noise(vec2(P.x * 0.0009 + n * 0.3, n * 0.17)).r - 0.5) * (1.2 - 0.3 * n);
    vec3 h; float top = row(P.x + n * 777.0, wide, n * 31.0, h);
    float in_ = smoothstep(-0.8, 0.8, (top - y) * tall);
    vec3 body = mix(uHaze, uRoof, 0.45 + 0.27 * n);
    // The rim that the light from above catches.
    body += (uAmbient * 0.05 + uLightCol * uLight.z * 0.05) * smoothstep(3.5, 0.0, (top - y) * tall) * (0.5 + 0.5 * n);
    if (y < h.z * 0.98 && y > 0.05) {
      vec2 q = vec2(h.y * wide / 15.0, y * tall / 19.0), id = floor(q), f = fract(q);
      float k = hash(id + h.x * 3.1), on = step(k, 0.30) * step(0.12, h.y) * step(h.y, 0.88);
      // Somebody blows out a candle; somebody lights one.
      float t = uTime * 0.012 + k * 50.0; on *= smoothstep(0.30, 0.42, abs(fract(t) - 0.5) * 2.0 + 0.32);
      float pane = smoothstep(0.24, 0.32, f.x) * smoothstep(0.80, 0.72, f.x) * smoothstep(0.20, 0.28, f.y) * smoothstep(0.84, 0.76, f.y);
      pane *= 1.0 - 0.6 * smoothstep(0.08, 0.03, abs(f.x - 0.52));
      vec2 m = f - vec2(0.52); float halo = exp(-dot(m, m) * 3.5) * 0.16;
      body += uWin * uK.y * on * (pane * (0.75 + 0.25 * sin(uTime * (2.0 + k) + k * 90.0) * 0.4) + halo) * (0.36 + 0.24 * n);
    }
    c = mix(c, vec4(body, 1.0), in_ * (0.70 + 0.12 * n));
    // Smoke from some of the chimneys: it leans with the wind and thins.
    for (int s = 0; s < 2; s++) {
      float i = floor((P.x + n * 777.0) / wide) + float(s), k = pick(i + n * 31.0 + 11.0); if (k < 0.62) continue;
      float kk = pick(i + n * 31.0), ty = kk * 0.0 + (0.45 + 0.75 * kk) * 1.14, x0 = (i + 0.24 + 0.5 * pick(i + n * 31.0 + 8.0)) * wide - n * 777.0;
      float up = (y - ty) * tall; if (up < 0.0 || up > 150.0) continue;
      float x = P.x - x0 - uK.z * up * up * 0.0022 - sin(up * 0.045 - uTime * 0.35 + k * 20.0) * up * 0.045;
      float w = 2.2 + up * 0.10, a = exp(-x * x / (w * w)) * smoothstep(0.0, 8.0, up) * smoothstep(150.0, 30.0, up);
      a *= 0.45 + 0.9 * noise(vec2(x * 0.004 + k, up * 0.0035 - uTime * 0.012)).r;
      vec3 col = uHaze * 1.5 + uAmbient * 0.045 + uWin * uK.y * 0.10 * exp(-up * 0.03);
      c = c * (1.0 - a * 0.30) + vec4(col, 1.0) * a * 0.30;
    }
  }
  float show = uK.x * mix(0.14, 1.0, band(P.x)) * smoothstep(uSize.y * ${TOP}, uSize.y * ${TOP} + 80.0, P.y);
  o = dithered(quietly(c, P) * show);
}`;

const WOOD = `
uniform vec4 uK;            // all of it, mirk, shire, night
uniform vec4 uWay;          // how far the leaves have swayed, webs, the shafts' strength, the shafts' slant
uniform vec3 uFar, uNear, uShaft;
uniform vec4 uEyes[2];      // x, y, how open, how far between
// A row of trunks: their dark (0 to 1) at p.
float trunks(vec2 p, float wide, float seed, float thick) {
  float d = 0.0;
  for (int j = -1; j <= 1; j++) {
    float i = floor(p.x / wide) + float(j), k = hash(vec2(i, seed));
    float bend = (noise(vec2(p.y * 0.00055 + k * 7.0, k)).r - 0.5) * wide * 0.55 * (0.5 + uK.y);
    float x = (i + 0.2 + 0.6 * k) * wide + bend, w = thick * (0.55 + 0.9 * hash(vec2(i, seed + 2.0)));
    w *= 1.0 + 0.9 * smoothstep(uSize.y * 0.72, uSize.y, p.y) + 0.35 * (noise(vec2(p.y * 0.004, k * 3.0)).r - 0.5);
    d = max(d, smoothstep(w, w * 0.72 - 1.0, abs(p.x - x)));
    // A bough or two.
    for (int b = 0; b < 3; b++) {
      float h = hash(vec2(i * 3.0 + float(b), seed + 5.0)), y0 = uSize.y * (0.08 + 0.42 * h), side = h * 7.0 - floor(h * 7.0) > 0.5 ? 1.0 : -1.0;
      float a = (p.x - x) * side; if (a < 0.0) continue;
      float y = y0 - a * (0.34 + 0.5 * h) + (noise(vec2(a * 0.0022 + h, seed)).g - 0.5) * 70.0 * min(a / 90.0, 1.0);
      float bw = w * 0.42 * exp(-a / (wide * 0.55)); d = max(d, smoothstep(bw + 0.6, bw * 0.6 - 0.4, abs(p.y - y)) * step(0.7, bw));
    }
  }
  return d;
}
// Leaves: where they are thick (0 to 1), the nearer the top the more; each cluster sways by itself.
float leaves(vec2 p, float scale, float seed, float low) {
  float s = sin(uTime * 0.5 + p.x * 0.006 + seed) * 5.0 + uWay.x * (0.6 + 0.4 * sin(p.x * 0.011 + seed * 3.0));
  vec2 q = (p + vec2(s, s * 0.4)) / scale;
  float big = noise(q * 0.0021 + seed * 0.13).r, small = noise(q * 0.0105 + seed * 0.31).a * 0.6 + noise(q * vec2(0.023, 0.026) + seed * 0.17).a * 0.4;
  float at = p.y / uSize.y, need = mix(0.30, 1.05, smoothstep(0.0, low, at + (big - 0.5) * 0.22));
  return smoothstep(need, need + 0.10, big * 0.70 + small * 0.50);
}
void main() {
  vec2 p = P; vec4 c = vec4(0.0);
  float at = p.y / uSize.y;
  // The air between the trees, brightest where the wood opens.
  float open = exp(-pow((p.x / uSize.x - 0.60) * 2.6, 2.0) - pow((at - 0.46) * 2.1, 2.0));
  float air = 0.55 + 0.45 * noise(p * vec2(0.0005, 0.0009) + uTime * 0.0012).r;
  c = vec4(uFar * air * (0.40 + 0.9 * open), 0.90 + 0.05 * uK.y);
  float d1 = trunks(p, 58.0, 3.0, 6.0), d2 = trunks(p + 31.0, 128.0, 9.0, 15.0), d3 = trunks(p + 90.0, 330.0, 17.0, 34.0);
  float low = mix(0.42, 0.62, uK.y);
  vec3 far = mix(uFar, uNear, 0.42), mid = mix(uFar, uNear, 0.74);
  c = mix(c, vec4(far * (0.7 + 0.5 * open), 1.0), d1 * 0.60);
  c = mix(c, vec4(far * 0.9, 1.0), leaves(p, 1.5, 1.0, low) * 0.62);
  // The shafts stand between the far trees and the near.
  float slant = (p.x - uSize.x * 0.60) + p.y * uWay.w;
  float ray = smoothstep(0.50, 0.78, noise(vec2(slant * 0.00115 + uTime * 0.0006, 0.21)).r) * 0.7 + smoothstep(0.55, 0.8, noise(vec2(slant * 0.0041, 0.6 + uTime * 0.0016)).g) * 0.5;
  ray *= smoothstep(0.0, 0.2, at) * smoothstep(1.02, 0.35, at) * (0.7 + 0.6 * noise(p * 0.0016 + uTime * 0.002).g);
  c.rgb += uShaft * uWay.z * ray * 0.16 * (0.35 + 0.8 * open);
  c = mix(c, vec4(mid, 1.0), max(d2, leaves(p, 2.6, 4.0, low * 0.80)) * 0.82);
  float near = max(d3, leaves(p, 5.0, 7.0, low * 0.50));
  // The light creeps round the nearest trunks.
  vec3 edge = uShaft * uWay.z * 0.05 * smoothstep(0.02, 0.5, d3) * smoothstep(1.0, 0.5, d3);
  c = mix(c, vec4(uNear * 0.45 + edge, 1.0), near * 0.92);
  // Light that has come through and moves over the ground.
  float dap = smoothstep(0.56, 0.80, noise(vec2(p.x * 0.0016 + uWay.x * 0.0006, (p.y - uSize.y) * 0.0062)).a * 0.55 + noise(p * vec2(0.0009, 0.0036) + vec2(uTime * 0.0012, 0.0)).r * 0.55) * smoothstep(0.70, 0.90, at);
  c.rgb += uShaft * uWay.z * dap * 0.075 * (1.0 - near * 0.8);
  if (uK.y > 0.3) for (int i = 0; i < 2; i++) {
    // Something looks.
    vec4 e = uEyes[i]; if (e.z <= 0.01) continue;
    vec2 v = p - e.xy; v.x = abs(v.x) - e.w; v.y /= max(e.z, 0.05);
    c.rgb += vec3(0.62, 0.52, 0.10) * (smoothstep(2.6, 0.8, length(v * vec2(0.8, 1.2))) * 0.42 + 0.03 * exp(-dot(v, v) / 90.0)) * e.z;
  }
  float show = uK.x * mix(0.10, 1.0, pow(smoothstep(0.10, 0.70, p.x / uSize.x), 1.3));
  o = dithered(quietly(c, P) * show);
}`;

const RIDGE = `
uniform vec4 uK;            // all of it, snow on them, wet: the light on water, how far it has run
uniform vec3 uHaze, uRock, uShine;
void main() {
  vec4 c = vec4(0.0);
  for (int r = 0; r < 3; r++) {
    float n = float(r), x = P.x * (0.00026 + 0.00009 * n) + n * 0.37;
    float ridge = noise(vec2(x, 0.13 + n * 0.3)).b * 0.72 + noise(vec2(x * 4.3, 0.4 + n * 0.21)).b * 0.22 + noise(vec2(x * 17.0, 0.7)).r * 0.06;
    float top = uSize.y * (1.03 - (0.62 - 0.13 * n) * ridge), in_ = smoothstep(-0.9, 0.9, P.y - top);
    vec3 body = mix(uHaze, uRock, 0.25 + 0.3 * n);
    float side = noise(vec2(x * 4.3 + 0.004, 0.4 + n * 0.21)).b - noise(vec2(x * 4.3 - 0.004, 0.4 + n * 0.21)).b;
    body += (uLightCol * uLight.z * 0.055 + uAmbient * 0.045) * sat(0.4 + side * 5.0) * (0.5 + noise(vec2(x * 9.0, P.y * 0.004 + n)).b) * exp(-(P.y - top) / (22.0 + 9.0 * n));
    c = mix(c, vec4(mix(body, uHaze, smoothstep(0.0, uSize.y * 0.20, P.y - top) * 0.8), 1.0), in_ * 0.62 * (1.0 - uK.z));
  }
  if (uK.z > 0.003) {
    // Water: lines of light that come and go, closer the farther off.
    float far = (P.y - uSize.y * 0.66) / (uSize.y * 0.34);
    if (far > 0.0) {
      vec2 q = vec2((P.x - uSize.x * 0.6) / (0.25 + far), 1.0 / (0.12 + far)) ;
      float w = noise(vec2(q.x * 0.00042 + uTime * 0.0016, q.y * 0.52 + uTime * 0.0060)).b * noise(vec2(q.x * 0.00071 - uTime * 0.0021, q.y * 0.83 - uTime * 0.0043)).b;
      float at = exp(-pow((P.x / uSize.x - 0.62) * 2.8, 2.0));
      c += vec4(uHaze * 0.8, 0.35) * uK.z * smoothstep(0.0, 0.15, far);
      c.rgb += uShine * uK.z * smoothstep(0.42, 0.72, w) * (0.35 + 0.65 * at) * smoothstep(0.0, 0.25, far) * 0.30;
    }
  }
  o = dithered(quietly(c, P) * uK.x * mix(0.14, 1.0, band(P.x)) * smoothstep(uSize.y * 0.50, uSize.y * 0.62, P.y));
}`;

const UNDER = `
uniform vec4 uK;            // all of it, how light it is up there
uniform vec3 uTop, uDeep;
float net(vec2 q) { q += (vec2(noise(q * 0.21 + uTime * 0.004).r, noise(q * 0.21 - uTime * 0.005 + 0.5).g) - 0.5) * 0.9; float a = noise(q * 0.31 + uTime * 0.0055).a, b = noise(q * 0.27 - uTime * 0.0045 + 0.37).a; float m = 1.0 - max(a, b); return pow(sat(m * 1.75), 5.0); }
void main() {
  vec2 uv = P / uSize; float down = uv.y;
  vec3 c = mix(uTop, uDeep, smoothstep(0.0, 0.85, down));
  float murk = 0.75 + 0.5 * noise(P * 0.0009 + vec2(uTime * 0.003, uTime * 0.0012)).r; c *= murk;
  // Shafts from the surface, that lean and wander.
  vec2 v = P - vec2(uSize.x * 0.58, -uSize.y * 0.55); float a = atan(v.x, v.y);
  float ray = smoothstep(0.45, 0.80, noise(vec2(a * 0.55 + uTime * 0.0020, uTime * 0.0016)).r) * 0.7 + smoothstep(0.5, 0.8, noise(vec2(a * 1.9 - uTime * 0.0031, 0.5)).g) * 0.4;
  c += uTop * ray * 2.1 * exp(-down * 2.2) * uK.y;
  // The net of light: on the surface above, and on the floor.
  float s = net(vec2((P.x - uSize.x * 0.58) / (0.14 + down) * 0.0013, 1.6 / (0.14 + down))) * exp(-down * 7.0);
  float f = down > 0.70 ? net(vec2((P.x - uSize.x * 0.58) / (0.16 + (down - 0.62)) * 0.0011, 1.9 / (0.16 + (down - 0.62)))) * smoothstep(0.70, 0.92, down) : 0.0;
  c += (vec3(0.45, 0.85, 0.80) * s * 0.30 + vec3(0.25, 0.60, 0.52) * f * 0.16) * uK.y;
  c *= mix(0.16, 1.0, pow(smoothstep(0.10, 0.72, uv.x), 1.2));
  c = quietly(vec4(c, 1.0), P).rgb;
  o = dithered(vec4(c, 0.85) * uK.x);
}`;

const BUBBLE_V = `
layout(location=0) in vec4 aAt;     // x, y, r, strength
out vec2 q; flat out float k;
void main() { q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0; k = aAt.w; gl_Position = vec4((aAt.xy + q * aAt.z) / uSize * 2.0 - 1.0, 0.0, 1.0); }`;
const BUBBLE = `in vec2 q; flat in float k; void main() {
  float r = length(q), edge = smoothstep(1.0, 0.9, r); vec2 h = q - vec2(-0.35, -0.42);
  o = vec4(vec3(0.42, 0.72, 0.70) * k * edge * (0.10 + 0.75 * pow(r, 5.0) * (0.55 - 0.45 * q.y) + 0.9 * exp(-dot(h, h) * 26.0)), 0.0);
}`;

const CALM = 10;
/** A town by day: its smoke moves by less than one of the screen's 256 steps of light in half a second, and its candles are not seen (check.ts `steps`). */
const HAZY = 2;
/** A wood by day: from one of these to the next a thousandth of the dots go by two steps, hardly any by three. */
const LEAVES = 7;
const SWAY = 14;
const WET = 24;

export class Ground implements Pass {
  readonly id = 'ground';
  private readonly town = new Program('town', TOWN);
  private readonly wood = new Program('wood', WOOD);
  private readonly ridge = new Program('ridges', RIDGE);
  private readonly under = new Program('under water', UNDER);
  private readonly bubble = new Program('bubbles', BUBBLE, BUBBLE_V);
  private readonly quads = new Quads([4], 48);
  private bubbles: { x: number; y: number; r: number; a: number }[] = [];
  private nextBubbles = 1;
  private sway = 0;
  private readonly eyes = [{ x: 0, y: 0, t: -20, life: 6, wide: 5 }, { x: 0, y: 0, t: -47, life: 6, wide: 5 }];

  /** How much the light in a town's windows shows. */
  private candles(s: SkyState): number {
    return Math.min(1, 0.06 + (1 - s.day) * 0.94 + (s.turn ? s.turn.palette : 0) * 0.5 + s.grey * 0.25);
  }
  private hills(s: SkyState): number {
    return s.place.heights;
  }
  wants(s: SkyState): number {
    const p = s.place;
    if (p.water * s.look.under > 0.01) return WET;
    if (s.out < 0.003 && p.forest < 0.01) return 0;
    if (p.water > 0.01) return SWAY;
    if (p.forest > 0.01) return s.day > 0.9 ? LEAVES : SWAY;
    if (p.city > 0.01) return this.candles(s) > 0.12 ? CALM : HAZY;
    return this.hills(s) > 0.01 ? 1 : 0;
  }
  step(s: SkyState, dt: number): void {
    this.sway += (-s.wind.v * 0.12 - s.wind.gust * 26 - this.sway) * (1 - Math.exp(-dt / 0.9));
    const { W, H } = s.geom;
    if (s.place.forest * s.look.mirk > 0.3) {
      for (const e of this.eyes) {
        e.t += dt;
        if (e.t < e.life) continue;
        // (Seldom, and never two pairs at once for long.)
        Object.assign(e, { t: -(18 + 40 * s.random()), life: 3 + 5 * s.random(), x: W * (0.47 + 0.21 * s.random()), y: H * (0.42 + 0.36 * s.random()), wide: 3.5 + 3.5 * s.random() });
      }
    }
    if (s.place.water * s.look.under > 0.05) {
      this.nextBubbles -= dt;
      if (this.nextBubbles < 0) {
        this.nextBubbles = 1.5 + 4 * s.random();
        const x = W * (0.36 + 0.62 * s.random());
        for (let i = 0, n = 3 + Math.floor(7 * s.random()); i < n; i++) this.bubbles.push({ x: x + 26 * (s.random() - 0.5), y: H + 20 + 90 * s.random(), r: 1.6 + 5.5 * s.random() ** 2, a: 6.3 * s.random() });
      }
      for (const b of this.bubbles) {
        b.y -= dt * (46 + 13 * b.r);
        b.x += dt * 16 * Math.sin(s.T * 2.4 + b.a);
      }
      this.bubbles = this.bubbles.filter((b) => b.y > -12);
    } else this.bubbles = [];
  }

  back(d: Draw): void {
    const { s } = d;
    const { place: p, look: l, geom: { W, H } } = s;
    const low: [number, number, number, number] = [0, H * 0.5, W, H * 0.5];
    const dusk = s.turn ? s.turn.palette : 0;
    const night = 1 - s.day;
    const haze = mix3(times(s.ambient, 0.10), times(s.light.color, 0.10 * s.light.k), 0.35);
    const o = s.out;
    d.blend('over');
    const ridges = this.hills(s) * o;
    const water = p.water * (1 - l.under) * o;
    
    if (ridges > 0.004 || water > 0.004) {
      const all = Math.min(1, ridges + water);
      this.ridge.use(d, { uK: [all, 0, water / Math.max(all, 1e-3), 0], uHaze: mix3(haze, times(s.sun.color, 0.12), dusk * 0.4), uRock: times(s.ambient, 0.03), uShine: mix3(times(s.ambient, 0.55), times(s.light.color, 0.9), Math.min(1, s.light.k)) });
      full(d.to, low);
    }
    if (p.city * o > 0.004) {
      const lamp: Rgb = mix3(mix3([1, 0.56, 0.2], [0.72, 0.82, 0.95], l.elven * 0.7), [1, 0.3, 0.1], l.foul * 0.7);
      this.town.use(d, { uK: [p.city * o, this.candles(s), -s.wind.v * 0.6, 0], uRoof: times(s.ambient, 0.018), uHaze: mix3(times(haze, 0.8), times(lamp, 0.035), night * 0.7), uWin: lamp });
      full(d.to, low);
    }
    if (p.forest > 0.004) {
      const k = p.forest * Math.max(o, 0.35);
      const by = 0.12 + 0.88 * s.day;
      const far = mix3(mix3([0.030, 0.052, 0.034], [0.050, 0.082, 0.024], l.shire), [0.013, 0.028, 0.024], l.mirk);
      const nightly = mix3([0.006, 0.010, 0.015], [0.014, 0.022, 0.034], s.moonlit * s.moon.phase);
      const wood = mix3(nightly, times(far, 1.25 * (1 - 0.35 * s.grey)), s.day);
      const shaft = mix3(mix3(mix3(s.light.color, [0.80, 1, 0.50], 0.35 + 0.2 * l.shire), [0.30, 0.52, 0.42], l.mirk), [0.55, 0.70, 1], night * (1 - dusk));
      const eye = new Float32Array(8);
      this.eyes.forEach((e, i) => {
        const open = e.t < 0 ? 0 : sst(0, 0.5, e.t) * (1 - sst(e.life - 0.4, e.life, e.t)) * (Math.abs(e.t - e.life * 0.55) < 0.09 ? 0.05 : 1);
        eye.set([e.x, e.y, open * l.mirk, e.wide], i * 4);
      });
      this.wood.use(d, {
        uK: [k, l.mirk, l.shire, night], uWay: [this.sway, l.web, (0.12 + (s.light.k + dusk * 0.4) * (1 + 0.5 * l.shire)) * (1 - 0.55 * l.mirk) * (0.35 + 0.65 * by) * (1 - 0.6 * s.grey), s.sun.x > W * 0.5 ? 0.42 : -0.42],
        uFar: mix3(wood, times(s.sun.color, 0.05), dusk * 0.45), uNear: times(wood, 0.14), uShaft: shaft, 'uEyes[0]': eye,
      });
      full(d.to);
    }
    const sunk = p.water * l.under;
    if (sunk > 0.004) {
      const light = 0.28 + 0.72 * s.day;
      this.under.use(d, { uK: [sunk, light, 0, 0], uTop: times([0.055, 0.215, 0.225], light), uDeep: times([0.006, 0.030, 0.044], 0.5 + 0.5 * light) });
      full(d.to);
      const q = this.quads;
      q.clear();
      for (const b of this.bubbles) q.push(b.x, b.y, b.r, sunk * (0.25 + 0.5 * light) * sst(0.30, 0.6, b.x / W));
      d.blend('add');
      this.bubble.use(d);
      q.draw();
    }
  }
}
