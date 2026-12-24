// What the weather leaves on the panes: drops that sit on the glass after
// rain, grow, let go, run and take others along; dew on the irons at dawn;
// frost flowers from the corners in the cold, that melt in the sun; icicles;
// and seldom, on an autumn morning, a spider's web with drops. Nothing of it
// is before a text (the owner's rule): what is large lies on the window's own
// glass, behind the game's lines and right of most of them; in front there is
// only what sits on the irons and in the panes' outermost corners.

import { type Draw, FAST, type Pass, SLOW } from '../pass';
import { Later, type Program, Quads, full as cover, later, texture } from '../gl';
import type { SkyState } from '../state';
import { clamp, ease, lerp, sst } from '../../../../src/weather/worker/env';
import type { PaneGeom } from '../../../../src/weather/protocol';
import { wall } from '../life/clear';
import { type Life, openSky } from '../life/life';
import { grow } from '../life/frost';

const DROP_V = `
layout(location=0) in vec4 aAt;     // x, y, r (px), how much longer than wide
layout(location=1) in vec4 aHow;    // how much is seen; of its own; 0 on glass, 1 on iron, 2 hanging; twinkle
out vec2 q; flat out vec4 how; flat out vec2 rr;
void main() {
  q = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * vec2(1.35, 1.35 * aAt.w + 0.1);
  how = aHow; rr = vec2(aAt.z, aAt.w);
  gl_Position = vec4((aAt.xy + q * aAt.z) / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
const DROP = `
in vec2 q; flat in vec4 how; flat in vec2 rr;
uniform vec3 uSky;    // what it shows upside down: the sky's light
void main() {
  // Narrow above, full below; never quite round.
  vec2 p = q; float up = -p.y / rr.y;
  p.x *= 1.0 + 0.42 * smoothstep(0.0, 1.0, up) * smoothstep(1.0, 1.5, rr.y);
  p.y /= rr.y;
  float a = atan(p.y, p.x);
  float r = length(p) * (1.0 + 0.07 * sin(a * 2.0 + how.y * 20.0) + 0.05 * sin(a * 3.0 + how.y * 47.0));
  float w = 0.75 / (rr.x * uScale);
  float cover = 1.0 - smoothstep(1.0 - w, 1.0 + w, r);
  vec2 to = normalize(uLight.xy - P + 0.001);
  if (cover < 0.004) { o = vec4(0.0); return; }
  float h = sqrt(max(0.0, 1.0 - r * r));
  // A lens: the bright sky lies at the bottom of it, the dark ground at the top; the edge is dark.
  float low = smoothstep(-0.35, 0.95, p.y) * smoothstep(1.02, 0.72, r);
  vec3 c = uSky * (0.08 + 0.95 * low * low);
  float spec = exp(-dot(p - to * 0.48, p - to * 0.48) * 26.0), back = exp(-dot(p + to * 0.62, p + to * 0.62) * 10.0);
  c += uLightCol * uLight.z * (1.5 * spec + 0.55 * back) + uSky * 0.55 * spec;
  c += uLightCol * how.w * (1.6 * spec + 0.5 * h);
  if (uFlash.z > 0.003) c += vec3(0.8, 0.87, 1.0) * uFlash.z * (spec * 1.5 + low * 0.6);
  float body = mix(0.42, 0.10, h) + 0.30 * smoothstep(0.55, 1.0, r) * smoothstep(0.2, -0.9, p.y);
  o = vec4(min(c, vec3(1.1)) * 0.85, body) * cover * how.x;
}`;
const FROST_V = `
layout(location=0) in vec4 aBox;    // the corner, how far it reaches in x and y (either way)
layout(location=1) in vec4 aHow;    // how cold (0 to 1), which picture, turned over, of its own
out vec2 uv; flat out vec4 how;
void main() {
  vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  uv = aHow.z > 0.5 ? k.yx : k; how = aHow;
  gl_Position = vec4((aBox.xy + k * aBox.zw) / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
const FROST = `
in vec2 uv; flat in vec4 how;
uniform sampler2D uA, uB;
uniform vec3 uSky;
vec4 pic(vec2 p) { return how.y < 0.5 ? texture(uA, p) : texture(uB, p); }
void main() {
  vec4 t = pic(uv);
  float cold = how.x * 1.08;
  // Each place freezes at its time; the front of it is thin and wet.
  float there = smoothstep(0.0, 0.10, cold - t.r) * step(0.02, t.g);
  float ice = t.g * there;
  vec2 e = vec2(1.6 / float(textureSize(uA, 0).x), 0.0);
  vec2 g = vec2(pic(uv + e.xy).g - pic(uv - e.xy).g, pic(uv + e.yx).g - pic(uv - e.yx).g);
  float far = length(uv);
  float rime = t.b * smoothstep(0.0, 0.6, how.x) * (0.55 + 0.65 * noise(uv * 0.9 + how.w).r);
  vec2 to = normalize(uLight.xy - P + 0.001);
  float glint = max(0.0, dot(g, to)) * there;
  // Single crystals flash as the light moves.
  float s = hash(floor(P * uScale / 2.0)); float flash = step(0.992, s) * ice * (0.5 + 0.5 * sin(uTime * 0.6 + s * 900.0));
  float a = (ice * mix(0.62, 0.30, smoothstep(0.05, 0.75, far)) + rime * 0.34) * (1.0 - smoothstep(0.80, 1.0, max(uv.x, uv.y)));
  vec3 c = uSky * (0.55 + 0.35 * t.g) + uLightCol * uLight.z * (0.22 + 1.0 * glint + 1.6 * flash) + uSky * 1.2 * glint + uSky * 0.8 * flash;
  if (a < 0.003) { o = vec4(0.0); return; }
  o = vec4(min(c, vec3(1.0)) * a, a * 0.62);
}`;
const ICE_V = `
layout(location=0) in vec4 aAt;     // its root's middle, half its width, its length (px)
layout(location=1) in vec2 aHow;    // of its own, how much is seen
out vec2 q; flat out vec4 how;
void main() {
  vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  q = vec2((k.x * 2.0 - 1.0) * 1.9, k.y * 1.02); how = vec4(aHow, aAt.zw);
  gl_Position = vec4((aAt.xy + vec2(q.x * aAt.z, q.y * aAt.w - 0.5)) / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
const ICE = `
in vec2 q; flat in vec4 how;
uniform vec3 uSky;
void main() {
  float v = q.y, own = how.x;
  if (v > 1.0) { o = vec4(0.0); return; }
  // Wide where it holds on, then slim, ringed by each freezing; a round tip.
  float w = (0.80 * pow(1.0 - v, 0.62) + 0.62 * exp(-v * how.w * 0.42)) * (1.0 + 0.09 * sin(v * how.w * 1.25 + own * 9.0) * (1.0 - v * 0.6)) + 0.10 * smoothstep(1.0, 0.94, v);
  float x = (q.x + 0.22 * sin(v * 2.6 + own * 12.0) * v) / max(w, 0.03);
  float px = 0.8 / (how.z * max(w, 0.05) * uScale);
  float cover = 1.0 - smoothstep(1.0 - px, 1.0 + px, abs(x));
  if (cover < 0.004) { o = vec4(0.0); return; }
  float side = sign(uLight.x - P.x);
  float edge = smoothstep(0.45, 1.0, abs(x)), line = exp(-pow((x - 0.42 * side) / 0.20, 2.0)), dark = exp(-pow((x + 0.15 * side) / 0.34, 2.0));
  float n = noise(vec2(q.x * 0.05 + own, v * how.w * 0.016)).r;
  float white = exp(-v * how.w * 0.30);        // full of air where it began
  vec3 L = uLightCol * uLight.z;
  vec3 c = uSky * (0.34 + 0.55 * edge - 0.16 * dark + 0.45 * white) + (uSky * 0.75 + L * 0.85) * line * (0.35 + 0.9 * n) + L * (0.18 * white + 0.9 * exp(-pow((v - 0.95) / 0.05, 2.0)));
  o = vec4(min(c, vec3(1.0)), 0.30 + 0.30 * edge + 0.30 * white) * cover * how.y;
}`;
const WEB = `
uniform vec4 uAt;     // the corner, which way it opens in x, how large (px)
uniform vec4 uHow;    // how much is seen, the dew on it, the wind, the spider (0: gone in)
uniform vec3 uSky;
float line(float d, float w) { return exp(-d * d / (w * w)); }
void main() {
  vec2 p = (P - uAt.xy) * vec2(uAt.z, 1.0);
  float S = uAt.w;
  // It hangs in the angle of two irons: they hold most of the threads, one long thread the rest. The wind fills it.
  vec2 hub = vec2(0.41, 0.40) * S;
  float mid = sat(1.0 - length(p - hub) / (0.55 * S));
  p += vec2(sin(uTime * 1.3) + 0.6 * sin(uTime * 2.9 + 1.0), 0.6 * sin(uTime * 1.7 + 2.0)) * (0.5 + 5.0 * uHow.z) * mid;
  float along = (p.x + p.y) / S;
  if (min(p.x, p.y) < -1.0 || along > 1.30) { o = vec4(0.0); return; }
  vec2 v = p - hub; float r = length(v), a = atan(v.y, v.x);
  vec2 dir = v / max(r, 1e-3);
  // How far a thread goes that way: to an iron, or to the long thread between them.
  float reach = 1e4;
  if (dir.x < 0.0) reach = min(reach, -hub.x / dir.x);
  if (dir.y < 0.0) reach = min(reach, -hub.y / dir.y);
  float out_ = dir.x + dir.y;
  if (out_ > 0.0) reach = min(reach, (1.12 * S - hub.x - hub.y) / out_);
  float N = 15.0, u = (a / (2.0 * PI) + 0.5) * N, id = floor(u);
  float d = 1e3;
  for (float i = -1.0; i <= 1.0; i++) { float t = (mod(id + i, N) + 0.5 + 0.55 * (hash(vec2(mod(id + i, N), 3.0)) - 0.5)) / N * 2.0 * PI - PI; float da = abs(mod(a - t + PI, 2.0 * PI) - PI); d = min(d, da * r); }
  float k = 0.0, inside = step(r, reach);
  float w = 0.62;
  k += line(d, w) * inside * step(2.0, r) * 0.75;
  // The catching thread: round and round, straight from spoke to spoke and a little slack.
  float f = fract(u) - 0.5, f2 = 1.0 - 4.0 * f * f;
  float ring = r / min(reach, 0.62 * S) * (1.0 + 0.07 * f2);
  float turns = 9.0, g = (ring - 0.20) * turns / 0.72, n = floor(g + 0.5);
  float gap = step(0.07, hash(vec2(n, id)));
  float e = abs(g - n) * min(reach, 0.62 * S) * 0.72 / turns;
  float on = step(0.0, n) * step(n, turns) * inside * gap;
  k += line(e, w * 0.85) * on * 0.62;
  // The long thread, and two that hold it.
  float edge = abs(p.x + p.y - 1.12 * S - 0.03 * S * (1.0 - pow((p.x - p.y) / (1.1 * S), 2.0))) * 0.7071;
  k += line(edge, w) * 0.8 * step(0.0, min(p.x, p.y));
  k *= 0.55 + 0.6 * noise(p * 0.004 + 0.3).r;
  // Dew: beads on every catching thread, the larger further apart.
  float beads = 0.0, big = 0.0;
  float R0 = (0.20 + 0.72 * n / turns) * min(reach, 0.62 * S);
  float per = max(6.0, floor(2.0 * PI * (0.20 + 0.72 * n / turns) * 0.5 * S / 6.5));
  float s = (a / (2.0 * PI) + 0.5) * per; float b = floor(s); float size = hash(vec2(b, n));
  vec2 at = vec2((fract(s) - 0.5) * 2.0 * PI * r / per, (g - n) * min(reach, 0.62 * S) * 0.72 / turns);
  float R = mix(0.55, 1.35, size * size) * (0.4 + 0.6 * uHow.y);
  beads = on * exp(-dot(at, at) / (R * R)) * uHow.y; big = beads * step(0.72, size);
  float tw = 0.5 + 0.5 * sin(uTime * (0.5 + size) + size * 60.0);
  vec3 thread = uSky * 0.75 + uLightCol * uLight.z * 0.6, drop = uSky * 1.0 + uLightCol * uLight.z * (0.6 + 1.8 * big * tw * tw);
  vec3 c = thread * k * 0.36 + drop * beads * (0.45 + 0.45 * size);
  float al = k * 0.16 + beads * 0.3;
  // Its maker, head down in the middle.
  if (uHow.w > 0.0) {
    vec2 z = p - hub + vec2(0.0, 1.0);
    float body = min(length((z + vec2(0.0, 2.6)) / vec2(1.9, 2.5)) - 1.0, length((z - vec2(0.0, 0.9)) / vec2(1.2, 1.4)) - 1.0);
    float ang = atan(abs(z.x), z.y), len = length(z), leg = 0.0;
    for (float i = 0.0; i < 4.0; i++) { float t = 0.42 + i * 0.66 + 0.10 * sin(len * 0.55 + i); leg = max(leg, line((ang - t) * len, 0.38) * step(1.2, len) * step(len, 6.6 - abs(i - 1.5) * 0.9)); }
    float sp = max(1.0 - smoothstep(-0.15, 0.15, body), leg * 0.8) * uHow.w;
    c = mix(c, vec3(0.10, 0.075, 0.055) * (0.4 + uSky * 1.2) + uLightCol * uLight.z * 0.10 * (1.0 - smoothstep(-0.9, -0.3, body)), sp); al = max(al, sp * 0.95);
  }
  o = vec4(min(c, vec3(1.0)), al) * uHow.x;
}`;

interface Box { x: number; y: number; w: number; h: number }
interface Drop {
  x: number;
  y: number;
  r: number;
  /** px a second; 0: it sits. */
  v: number;
  own: number;
  shed: number;
  sway: number;
}
interface Bead { x: number; y: number; r: number; own: number; need: number }
interface Icicle { x: number; y: number; w: number; len: number; own: number; need: number }
interface Hang { x: number; y: number; r: number; v: number; floor: number; own: number }

/** So many drops at the most, on all the glass. */
const MOST = 130;
/** A drop lets go when it is so big, px. */
const LETS_GO = 4.4;
/** Seconds from the first crystal to the last in a cold night; in falling snow; and until it is gone in the sun. */
const [FREEZE_S, SNOW_S, MELT_S] = [260, 130, 55];

function* fern(seed: number): Generator<void, WebGLTexture> {
  const f = yield* grow(320, seed);
  return texture(f.n, f.n, { data: f.data });
}

export class Glass implements Pass {
  readonly id = 'glass';
  private readonly dropP = later('drops', DROP, DROP_V);
  private readonly frostP = later('frost', FROST, FROST_V, ['uA', 'uB']);
  private readonly iceP = later('icicles', ICE, ICE_V);
  private readonly webP = later('web', WEB);
  private dropQ: Quads | null = null;
  private frostQ: Quads | null = null;
  private iceQ: Quads | null = null;
  private readonly ferns = [31, 97].map((seed) => new Later(fern(seed))) as [Later<WebGLTexture>, Later<WebGLTexture>];
  private drops: Drop[] = [];
  private hangs: Hang[] = [];
  private beads: Bead[] = [];
  /** What runs down the dock's iron when one comes in from the rain. */
  private runs: Drop[] = [];
  private icicles: Icicle[] = [];
  /** 0 to 1: how wet it is, the frost, the dew, the ice. */
  private wet = 0;
  private frost = 0;
  private dew = 0;
  private ice = 0;
  /** Asked for by name: until when, s of the sky. */
  private readonly until = { wet: -1, frost: -1, dew: -1, ice: -1 };
  private web = { t: 0, life: 0, spider: false };
  private laid = -1;
  private changes = 0;
  constructor(private readonly life: Life) {}

  private boxes(s: SkyState): PaneGeom[] {
    return s.geom.panes.filter((p) => !p.clear && !p.rims && p.w > 110 && p.h > 60);
  }
  /** The window's own glass, where it is free: from the dark by the text to the dock. */
  private window(s: SkyState): Box {
    const [x, to] = openSky(s);
    return { x, y: 0, w: to - x, h: s.geom.protect.fadeTop };
  }
  lay(s: SkyState): void {
    const box = this.window(s);
    this.drops = this.drops.filter((d) => d.x > box.x && d.x < box.x + box.w && d.y < box.h);
    this.laid = -1;
  }
  /** The places of dew and ice for this layout: the same for the same layout. */
  private place(s: SkyState): void {
    this.laid = s.laid;
    let seed = 4242;
    const r = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    this.beads = [];
    this.icicles = [];
    for (const p of this.boxes(s)) {
      const bottom = s.geom.protect.fadeTop - 6;
      if (p.y > 8 && p.y < bottom) {
        // Dew lies on the iron and hangs under it, in patches.
        for (let x = p.x + 5; x < p.x + p.w - 5; x += 3.2 + 7 * r() * r()) {
          const patch = 0.5 + 0.5 * Math.sin(x * 0.021 + p.y) * Math.sin(x * 0.047 + 2);
          this.beads.push({ x, y: p.y + (p.border > 2 ? p.border * (0.12 + 0.76 * r()) : -0.4 + 0.8 * r()), r: 0.45 + 0.95 * r() ** 3, own: r(), need: clamp(1 - patch * 0.8 + 0.3 * r(), 0.05, 0.98) });
        }
      }
      // Ice hangs under a float's foot and under the lines in a dock, in groups, clear of the titles.
      const foot = p.floating ? p.y + p.h : p.y > 40 ? p.y + 1 : 0;
      if (!foot || foot > bottom - 30) continue;
      const tall = p.floating ? 1 : 0.34;
      let x = p.x + p.w * (p.floating ? 0.05 : 0.42);
      while (x < p.x + p.w * 0.97) {
        const n = 4 + Math.floor(r() * 11);
        const top = 0.45 + 0.55 * r();
        for (let i = 0; i < n && x < p.x + p.w - 8; i++) {
          const m = Math.sin((Math.PI * (i + 0.7)) / (n + 0.4));
          const len = tall * top * (4 + 32 * m * (0.2 + 0.8 * r() ** 1.5));
          this.icicles.push({ x, y: foot, w: clamp(len * 0.085 + 1.3, 1.5, 4), len, own: r(), need: 0.9 * r() * (1 - 0.5 * m) });
          x += 2.6 + 3.6 * r();
        }
        x += 26 + 120 * r() * r() * (p.floating ? 1.3 : 1);
      }
    }
  }

  private down(s: SkyState, dt: number): void {
    const r = Math.random;
    if (this.life.has('drip')) {
      const on = wall(s, 8);
      if (on) for (let i = 0; i < 9; i++) this.runs.push({ x: on.x + 0.5 + (on.b - 1) * r(), y: lerp(on.y0, on.y1, r() ** 1.4), r: 1.5 + 1.5 * r(), v: 0, own: r(), shed: 0.2 + 5 * r(), sway: on.y1 });
    }
    for (const d of this.runs) {
      // (`shed`: how long it hangs where it is; `sway`: where the iron ends.)
      d.shed -= dt;
      if (d.shed > 0) continue;
      const stick = Math.sin(d.y * 0.11 + d.own * 40) + Math.sin(d.y * 0.043 + d.own * 13);
      const to = stick > 1.1 ? 5 : 70 + 60 * (d.r - 1.5);
      d.v = ease(d.v, to, dt, to < d.v ? 0.10 : 0.5);
      d.y += d.v * dt;
      d.r -= 0.0035 * d.v * dt;
      if (d.y > d.sway) d.r = 0;
    }
    this.runs = this.runs.filter((d) => d.r > 0.8);
  }

  step(s: SkyState, dt: number): void {
    const { life, until } = this;
    this.down(s, dt);
    const { mix: m } = s;
    const r = Math.random;
    if (this.laid !== s.laid) this.place(s);
    if (life.has('drops')) until.wet = s.T + 25;
    if (life.has('frost')) until.frost = s.T + 90;
    if (life.has('icicles')) until.ice = s.T + 90;
    if (life.has('dew')) until.dew = s.T + 60;
    if (life.has('web')) this.web = { t: 0, life: 160 + 120 * r(), spider: r() < 0.6 };
    if (life.has('thaw')) {
      until.wet = until.frost = until.ice = until.dew = -1;
      this.web.life = Math.min(this.web.life, this.web.t + 3);
    }
    const out = s.out > 0.5 ? 1 : 0;
    const snow = m.snow * out;
    const rain = clamp(m.rain * 0.55 + m.heavy, 0, 1) * out;
    const cold = life.year.cold;
    const was = this.frost + this.ice * 2 + this.dew * 3;

    // Frost: in snow, and in the clear nights of winter; the day's sun takes it.
    const asked = (k: keyof typeof until): boolean => until[k] > s.T;
    const freezes = asked('frost') ? 1 / 14 : Math.max(snow / SNOW_S, out * cold * (1 - s.day) * (1 - rain) * (0.4 + 0.6 * (1 - s.cover)) / FREEZE_S);
    const melts = asked('frost') || asked('ice') ? 0 : (s.day * (1 - snow) * (0.35 + 0.65 * (1 - s.cover)) * (1 - 0.6 * cold) + rain + (1 - out) * 0.8 + (1 - cold) * (1 - snow) * 0.6) / MELT_S;
    const before = this.frost;
    this.frost = clamp(this.frost + (freezes - melts) * dt, 0, 1);
    if (this.frost < before && this.frost > 0.03 && r() < dt * 3) this.sprinkle(s, 1, 0.9, true);
    this.ice = clamp(this.ice + ((asked('ice') ? 1 / 12 : (freezes * (snow > 0.3 ? 0.7 : 0.35))) - melts * 0.6) * dt, 0, 1);
    if (this.ice < 0.02 && freezes === 0) this.ice = 0;

    // Dew: the last of a clear night, until the sun has had it an hour.
    const dewy = asked('dew') ? 1 : out * life.dawn * (1 - rain) * (1 - snow) * (1 - cold) * (0.45 + 0.55 * (1 - s.cover)) * (1 - 0.4 * s.wind.gust);
    this.dew = ease(this.dew, dewy, dt, dewy > this.dew ? 14 : 22);

    this.wet = ease(this.wet, asked('wet') ? 0.9 : rain * (1 - snow), dt, 3);
    if (this.wet > 0.04) {
      const want = MOST * this.wet * 0.75;
      if (this.drops.length < want && r() < dt * 16) this.sprinkle(s, 1 + Math.floor(r() * 2), 1);
    }
    this.run(s, dt);
    if (this.web.t < this.web.life) {
      this.web.t += dt;
      if (m.heavy > 0.5 || snow > 0.5 || !out) this.web.life = Math.min(this.web.life, this.web.t + 2.5);
    }
    if (Math.abs(this.frost + this.ice * 2 + this.dew * 3 - was) > 1e-4) this.changes = s.T + 1;
    // Frost gives its own faint gleam to a low sun: the irons near it sparkle by the shader.
  }

  private sprinkle(s: SkyState, n: number, k: number, corner = false): void {
    const box = this.window(s);
    const r = Math.random;
    for (let i = 0; i < n && this.drops.length < MOST; i++) {
      const x = corner ? box.x + box.w - 6 - r() * 150 : box.x + 7 + r() ** 0.8 * (box.w - 14);
      const y = 9 + (corner ? r() * 150 : r() ** 1.5 * (box.h - 18));
      const hit = this.drops.find((d) => Math.hypot(d.x - x, d.y - y) < d.r * 1.6 + 1.6);
      if (hit) hit.r = Math.cbrt(hit.r ** 3 + 6 * k);
      else this.drops.push({ x, y, r: 0.9 + 2.9 * r() ** 2.4, v: 0, own: r(), shed: 0, sway: 0 });
    }
  }

  private run(s: SkyState, dt: number): void {
    const r = Math.random;
    const dry = (1 - this.wet) * (0.4 + s.day * 0.9 + (1 - s.out)) * 0.017;
    const add: Drop[] = [];
    for (const d of this.drops) {
      if (this.wet > 0.05) d.r += dt * 0.04 * this.wet * (0.4 + d.own);
      d.r -= dry * dt * (0.6 + d.own);
      if (d.v === 0 && d.r > LETS_GO * (0.85 + 0.3 * d.own) && r() < dt * 2) d.v = 6;
      if (d.v <= 0) continue;
      // It gathers speed, catches on something, goes on: and leaves a thread of small ones behind.
      const stick = Math.sin(d.y * 0.21 + d.own * 40) + Math.sin(d.y * 0.083 + d.own * 13);
      const to = stick > 1.25 ? 7 : 46 + 46 * clamp(d.r - 3.4, 0, 2);
      d.v = ease(d.v, to, dt, to < d.v ? 0.12 : 0.45);
      const go = d.v * dt;
      d.y += go;
      d.sway = ease(d.sway, Math.sin(d.y * 0.10 + d.own * 30) * 0.35, dt, 0.2);
      d.x += d.sway * go;
      d.shed += go;
      if (d.shed > 9 + 12 * d.own) {
        d.shed = -14 * r();
        const little = 0.7 + 0.8 * r();
        add.push({ x: d.x + (r() - 0.5) * 0.8, y: d.y - d.r * 2.4, r: little, v: 0, own: r(), shed: 0, sway: 0 });
        d.r = Math.cbrt(Math.max(1, d.r ** 3 - little ** 3 * 1.6));
      }
      for (const o of this.drops) {
        if (o === d || o.r <= 0 || Math.abs(o.x - d.x) > d.r + o.r || o.y < d.y - 1 || o.y - d.y > d.r + o.r + 1) continue;
        d.r = Math.min(6, Math.cbrt(d.r ** 3 + o.r ** 3));
        o.r = 0;
      }
      if (d.r < 2.4) d.v = 0;
      if (d.y > s.geom.protect.fadeTop) d.r = 0;
    }
    if (this.drops.length + add.length < MOST + 60) this.drops.push(...add);
    this.drops = this.drops.filter((d) => d.r > 0.5 && s.out > 0.03);
    // Ice drips when it melts.
    if (this.ice > 0.1 && s.day > 0.5 && s.mix.snow < 0.2 && r() < dt * 0.35) {
      const i = this.icicles[Math.floor(r() * this.icicles.length)];
      if (i && i.need < this.ice && i.len > 9) this.hangs.push({ x: i.x, y: i.y + i.len * this.long(i), r: 0.9, v: -1.6, floor: s.geom.H, own: r() });
    }
    for (const h of this.hangs) {
      // (Under 0: it swells first.)
      if (h.v < 0) {
        h.v = Math.min(0, h.v + dt);
        h.r += dt * 0.25;
        if (h.v === 0) h.v = 10;
      } else {
        h.v += 620 * dt;
        h.y += h.v * dt;
      }
    }
    this.hangs = this.hangs.filter((h) => h.y < s.geom.protect.solidTop);
  }
  private long(i: Icicle): number {
    return sst(i.need, i.need + 0.35, this.ice);
  }

  wants(s: SkyState): number {
    if (this.runs.length) return FAST;
    if (s.out < 0.01) return 0;
    if (this.hangs.some((h) => h.v > 0)) return FAST;
    if (this.drops.some((d) => d.v > 0)) return SLOW + 4;
    const web = this.web.t < this.web.life;
    if (web) return this.web.t < 3 || this.life.dawn > 0.05 ? 12 : 6;
    if (this.dew > 0.02 && s.turn) return 12;
    if (this.changes > s.T || this.drops.length || this.hangs.length) return 3;
    return this.frost > 0.01 || this.ice > 0.01 || this.dew > 0.01 ? 2 : 0;
  }

  private skyLight(s: SkyState): [number, number, number] {
    const a = s.ambient;
    const l = 0.05 * (1 - s.day);
    return [a[0] * 0.95 + l, a[1] * 0.95 + l * 1.1, a[2] * 0.95 + l * 1.4];
  }
  private fern(): { p: Program; tex: WebGLTexture[] } | null {
    const [a, b, p] = [this.ferns[0].get(), this.ferns[1].get(), this.frostP.get()];
    return a && b && p && { p, tex: [a, b] };
  }
  /** On the window's glass, behind the lines. */
  back(d: Draw): void {
    const { s } = d;
    const sky = this.skyLight(s);
    const box = this.window(s);
    const right = box.x + box.w;
    d.blend('over');
    const ice = this.frost > 0.004 ? this.fern() : null;
    if (ice) {
      const q = (this.frostQ ??= new Quads([4, 4], 32));
      q.clear();
      const reach = Math.min(330, box.w * 0.85);
      q.push(right, 0, -reach, reach, this.frost * s.out, 0, 0, 1);
      ice.p.use(d, { uSky: sky.map((v, i) => Math.max(v, [0.26, 0.31, 0.40][i]!)) }, ice.tex);
      q.draw();
    }
    this.spun(d);
    const drop = this.dropP.get();
    if (!this.drops.length || !drop) return;
    const q = (this.dropQ ??= new Quads([4, 4], 256));
    q.clear();
    for (const p of this.drops) q.push(p.x, p.y, p.r, p.v > 12 ? 1.35 + Math.min(0.5, p.v / 200) : 1.06 + 0.05 * p.r, s.out * sst(0.5, 1.1, p.r) * sst(box.x, box.x + 90, p.x), p.own, 0, 0);
    drop.use(d, { uSky: sky });
    q.draw();
  }
  /** The web, in the corner of the window's top and the dock. */
  private spun(d: Draw): boolean {
    const { s } = d;
    const { web } = this;
    const prog = this.webP.get();
    if (web.t >= web.life || !prog) return false;
    const { W } = s.geom;
    const dock = s.geom.panes.find((p) => p.rims?.some((r) => r.side === 'l') && p.x > W * 0.4);
    const size = 168;
    const x = dock ? dock.x : W;
    d.blend('over');
    prog.use(d, { uAt: [x, 0, -1, size], uHow: [sst(0, 4, web.t) * (1 - sst(web.life - 5, web.life, web.t)) * s.out, lerp(0.35, 1, 1 - sst(90, 200, web.t)), s.wind.gust, web.spider ? 1 : 0], uSky: this.skyLight(s) });
    cover(d.to, [x - size * 1.3, 0, size * 1.3, size * 1.3]);
    return true;
  }

  front(d: Draw): boolean {
    const { s } = d;
    const sky = this.skyLight(s);
    let drew = false;
    d.blend('over');
    const ice = this.frost > 0.004 ? this.fern() : null;
    if (ice) {
      const q = (this.frostQ ??= new Quads([4, 4], 32));
      q.clear();
      this.boxes(s).forEach((p, i) => {
        const b = Math.max(1, p.border * 0.5);
        for (let c = 0; c < 4; c++) {
          const h = (Math.sin((i * 4 + c) * 12.9898 + 4.1) * 43758.5453) % 1;
          const own = Math.abs(h);
          // (Not over a title at the top left of a pane in a dock; and none is the size of another.)
          const k = (c === 0 && !p.floating ? 0.45 : 1) * (0.55 + 0.45 * own);
          const reach = Math.min(p.floating ? 64 : 44, p.w * 0.2, p.h * 0.3) * k;
          if (reach < 12) continue;
          const [r, low] = [c & 1, c >> 1];
          const y = low ? p.y + p.h - b : p.y + b;
          if (low && y > s.geom.protect.fadeTop + 30) continue;
          q.push(r ? p.x + p.w - b : p.x + b, y, r ? -reach : reach, low ? -reach : reach, clamp(this.frost * (0.82 + 0.3 * own), 0, 1) * s.out, (i + c) % 2, own > 0.5 ? 1 : 0, own * 5);
        }
      });
      ice.p.use(d, { uSky: sky }, ice.tex);
      q.draw();
      drew = true;
    }
    const iceP = this.iceP.get();
    if (this.ice > 0.01 && iceP) {
      const q = (this.iceQ ??= new Quads([4, 2], 128));
      q.clear();
      for (const i of this.icicles) {
        const l = this.long(i);
        if (l > 0.03) q.push(i.x, i.y, i.w * (0.5 + 0.5 * l), i.len * l, i.own, s.out * Math.min(1, l * 3) * 0.9);
      }
      iceP.use(d, { uSky: sky });
      q.draw();
      drew ||= q.n > 0;
    }
    const q = (this.dropQ ??= new Quads([4, 4], 256));
    q.clear();
    if (this.dew > 0.01) {
      const low = s.turn ? s.turn.glow : 0.25 * s.light.k;
      for (const b of this.beads) {
        const k = sst(b.need, b.need + 0.12, this.dew);
        if (k > 0) q.push(b.x, b.y, b.r * (0.5 + 0.5 * k), 1, k * s.out, b.own, 1, low * Math.max(0, Math.sin(s.T * (0.25 + 0.5 * b.own) + b.own * 60)) ** 6 * 1.6);
      }
    }
    for (const h of this.hangs) q.push(h.x, h.y, Math.max(0.4, h.v < 0 ? h.r : h.r * 0.9), h.v > 60 ? 2.6 : 1.3, s.out * 0.9, h.own, 2, 0);
    const drop = this.dropP.get();
    for (const h of this.runs) q.push(h.x, h.y, h.r, 1.15 + Math.min(0.9, h.v / 90), 0.95, h.own, 0, 0);
    if (q.n && drop) {
      drop.use(d, { uSky: sky });
      q.draw();
      drew = true;
    }
    return drew;
  }
}
