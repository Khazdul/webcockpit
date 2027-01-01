// Under water: the light is above and the dark below. Above, the underside of the water: waves so slow that one hardly sees them
// go, bright where they let the sky in, closer the farther off. Its light sinks and is soon gone. Below, the bottom, in depths of
// the same haze as the other lands: dark lines of ground, stones, weed that sways. No light plays on it: so the two are never taken for each other.

import type { Draw } from '../../pass';
import { Program, Quads, full } from '../../gl';
import { type Rgb, type SkyState, mix3, times } from '../../state';
import { sst } from '../../../../../src/weather/worker/env';
import { type Grown, type Off, STONE, Stand, WALKED, WEED, dice, grownProgram } from './grown';

/** The bottom's picture begins here, part of the height. */
const TOP = 0.66;

const DEEP = `
uniform sampler2D uLand;
uniform vec4 uK;            // all of it; where the light stands (px); its strength on the waves; rain on the water
uniform vec2 uAt;           // the picture's first y, its height, px
uniform vec3 uTop, uMid, uLow, uShine, uNear, uLit;
void main() {
  vec2 p = P; float H = uSize.y, u = H / 1440.0, y = p.y / H;
  // From the light above to the dark under one: one long, even way.
  vec3 c = mix(uTop, uMid, smoothstep(0.0, 0.46, y)); c = mix(c, uLow, smoothstep(0.34, 0.80, y));
  float x0 = (p.x - uK.y) / H, side = exp(-x0 * x0 * 1.5);
  c *= 0.62 + 0.50 * side;
  float murk = noise(p / u * vec2(0.00042, 0.00070) + vec2(uTime * 0.0009, uTime * 0.0005)).r - 0.5; c *= 1.0 + 0.24 * murk;
  // The water's underside, seen aslant: it goes away from over one's head down to where the haze takes it.
  float to = 0.40 - y, play = 1.0;
  if (to > 0.0) {
    // A net of light, wide in its meshes and soft, that opens and closes: folds of a few slow waves, no two the same.
    float z = 0.40 / (to + 0.10); vec2 q = vec2(x0 * z * 4.2, z * 5.4 + 0.4);
    q += 0.75 * sin(q.yx * vec2(0.9, 1.3) + vec2(uTime * 0.060, 1.0 - uTime * 0.047)); q += 0.42 * sin(q.yx * vec2(1.9, 1.6) + vec2(2.0 - uTime * 0.071, uTime * 0.083));
    float a = abs(sin(q.x + 0.35 * q.y)), b = abs(sin(q.y - 0.30 * q.x)), net = pow(1.0 - min(a, b), 2.3) * (0.55 + 0.45 * sin(q.x * 0.61 - q.y * 0.43 + uTime * 0.05)) + 0.10 * uK.w, near = smoothstep(0.02, 0.34, to);
    // (Last, so that nothing evens it out.)
    play = mix(1.0, 0.68 + 1.45 * net, near * (0.35 + 0.65 * uK.z) * (0.40 + 0.60 * exp(-x0 * x0 * 2.4)));
  }
  // What sinks of it: wide and faint, and gone at the half of the way.
  if (y < 0.74) {
  vec2 v = p - vec2(uK.y, -H * 0.75); float way = v.x / v.y;
  float ray = smoothstep(0.42, 0.80, noise(vec2(way * 0.62 + uTime * 0.0007, 0.2 + uTime * 0.0004)).r);
  c += uShine * uK.z * ray * 0.34 * side * smoothstep(0.02, 0.20, y) * smoothstep(0.74, 0.22, y);
  }
  if (p.y > uAt.x) {
    vec4 l = textureLod(uLand, vec2(p.x / uSize.x, (p.y - uAt.x) / uAt.y), 0.0);
    // The weed gives way to the water, its tips the most; it goes on from one plant to the next.
    float s = noise(vec2(p.x / u * 0.0009 + uTime * 0.0052, p.y / u * 0.0006 + uTime * 0.0018)).r + 0.2 * sin(p.x / u * 0.021 - uTime * 0.31) - 0.5;
    float far = clamp((H * 0.955 - p.y) / (H * 0.20), 0.0, 1.0);
    vec4 m = textureLod(uLand, vec2((p.x + s * 46.0 * u * far) / uSize.x, (p.y - uAt.x) / uAt.y), 0.0);
    l = mix(l, m, step(0.02, max(m.b, l.b)) * step(l.a - m.a, 1.0));
    float air = l.r / max(l.a, 0.004), here = l.a * (1.0 - clamp(air + murk * 0.35 * air, 0.0, 1.0)) * smoothstep(0.0, 0.06, p.y / H - uAt.x / H);
    c = mix(c, uNear + uLit * l.g / max(l.a, 0.004), here);
  }
  c *= play;
  o = dithered(vec4(c, 1.0) * uK.x);
}`;

const BUBBLE_V = `
layout(location=0) in vec4 aAt;     // x, y, r, strength
out vec2 q; flat out vec2 k;
void main() { q = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * (1.0 + 1.0 / aAt.z); k = aAt.wz; gl_Position = vec4((aAt.xy + q * aAt.z) / uSize * 2.0 - 1.0, 0.0, 1.0); }`;
const BUBBLE = `in vec2 q; flat in vec2 k; uniform vec3 uCol; void main() {
  float r = length(q), e = 1.0 / k.y, edge = smoothstep(1.0 + e * 0.5, 1.0 - e, r); vec2 h = q - vec2(-0.30, -0.42);
  o = vec4(uCol * k.x * edge * (0.10 + 0.70 * pow(min(r, 1.0), 4.0) * (0.55 - 0.45 * q.y) + 0.8 * exp(-dot(h, h) * 14.0)), 0.0);
}`;

function* bottom(o: Grown): Generator<void, void> {
  const stones = (f: Off, y: (X: number) => number, seed: number, step: number, size: number): void => {
    const r = dice(seed);
    for (let X = step * r(); X < o.wide * 0.72; X += step * (0.3 + 1.5 * r())) {
      const s = size * (0.35 + 1.1 * r() * r());
      // (Large ones have small ones by them.)
      o.put(f, STONE, X, y(X) + s * 0.16 + 6, s, s * (0.60 + 0.35 * r()), r());
      if (s > size * 0.6) o.put(f, STONE, X + s * (r() < 0.5 ? 1.15 : -1.1), y(X) + s * 0.08 + 6, s * 0.42, s * 0.30, r());
    }
  };
  const weeds = (f: Off, y: (X: number) => number, seed: number, step: number, tall: number, w: number): void => {
    const r = dice(seed);
    for (let X = step * (0.3 + r()); X < o.wide * 0.72; X += step * (0.35 + 1.4 * r())) {
      const n = 4 + Math.floor(7 * r()), high = tall * (0.5 + 0.6 * r()), turn = 6.3 * r();
      for (let i = 0; i < n; i++) {
        const t = high * (0.45 + 0.6 * r()), g = r() + r() - 1, lean = g * t * 0.42 - t * 0.12, wave = t * (0.05 + 0.05 * r());
        o.put(f, WEED, X + g * w * 9, y(X) + 22, Math.abs(lean) + wave + w * 2, t, r(), [-lean * o.u, wave * o.u, w * (0.6 + 0.6 * r()) * o.u, 4 + 2 * r()], [turn + g]);
      }
    }
  };
  const a: Off = { air: 0.80, low: 0.97, foot: 1230, pool: 90, soft: 3 };
  o.ground(a, 1120, 74, 1, 26, [0.8, 2.2, 0.4]);
  const b: Off = { air: 0.60, low: 0.95, foot: 1290, pool: 110, soft: 1.8 };
  const tb = [3.0, 0.6, 2.8] as const, yb = o.line(1205, 58, 1.2, tb);
  stones(b, yb, 7, 170, 40), weeds(b, yb, 12, 210, 90, 2.6);
  o.ground(b, 1205, 58, 1.2, 16, tb);
  yield;
  const c: Off = { air: 0.32, low: 0.84, foot: 1390, pool: 130, soft: 1.1 };
  const tc = [1.4, 3.7, 0.9] as const, yc = o.line(1298, 46, 1.4, tc);
  stones(c, yc, 31, 380, 74), weeds(c, yc, 44, 330, 190, 4.6);
  o.ground(c, 1298, 46, 1.4, 12, tc);
  yield;
  const e: Off = { air: 0.03, low: 0.12, foot: 1440, pool: 90, soft: 0.8 };
  const te = [4.4, 1.1, 5.0] as const, ye = o.line(1394, 26, 1.6, te);
  const r = dice(68);
  for (const [X, s] of [[150, 128], [330, 62], [1240, 84], [1130, 36]] as const) o.put(e, STONE, X, ye(X) + 20 + s * 0.1, s, s * (0.70 + 0.2 * r()), r());
  for (const [X, n, tall] of [[470, 9, 330], [560, 6, 230], [1340, 8, 260], [40, 5, 290]] as const) for (let i = 0; i < n; i++) {
    const t = tall * (0.45 + 0.6 * r()), g = r() + r() - 1, lean = g * t * 0.45 - t * 0.14;
    o.put(e, WEED, X + g * 70, ye(X) + 26, Math.abs(lean) + 50, t, r(), [-lean * o.u, t * (0.05 + 0.06 * r()) * o.u, (4.5 + 4 * r()) * o.u, 4 + 2 * r()], [X + g]);
  }
  o.ground(e, 1394, 26, 1.6, 10, te);
}

export class Deep {
  private readonly prog = new Program('under water', DEEP, undefined, ['uLand']);
  private readonly bubble = new Program('bubbles', BUBBLE, BUBBLE_V);
  private readonly land = new Stand(grownProgram(), 'bottom', TOP, bottom);
  private readonly quads = new Quads([4], 32);
  private bubbles: { x: number; y: number; r: number; a: number }[] = [];
  private next = 5;

  private atOnce = true;
  jump(): void {
    this.atOnce = true;
  }
  get making(): boolean {
    return this.land.making;
  }
  step(s: SkyState, dt: number): void {
    this.land.step(dt);
    if (s.place.water * s.look.under < 0.05) return void (this.bubbles = []);
    const { W, H } = s.geom;
    // A few at a time, seldom, from one place on the bottom.
    if ((this.next -= dt) < 0) {
      this.next = 7 + 12 * s.random();
      const x = W * (0.60 + 0.36 * s.random()), y = H * (0.86 + 0.07 * s.random());
      for (let i = 0, n = 2 + Math.floor(4 * s.random()); i < n; i++) this.bubbles.push({ x: x + 8 * (s.random() - 0.5), y: y + 90 * i * s.random(), r: 1.4 + 2.6 * s.random() ** 2, a: 6.3 * s.random() });
    }
    for (const b of this.bubbles) {
      b.y -= dt * (30 + 7 * b.r);
      b.x += dt * 7 * Math.sin(s.T * 1.7 + b.a);
    }
    this.bubbles = this.bubbles.filter((b) => b.y > H * 0.03);
  }

  back(d: Draw, k: number): void {
    const all = this.atOnce && k > WALKED;
    this.atOnce = false;
    if (k < 0.004) return;
    const { s } = d;
    const { W, H } = s.geom;
    const pic = this.land.picture(d, all);
    if (!pic) return;
    if (all) this.land.seen = 1;
    k *= sst(0, 1, this.land.seen);
    const dusk = s.turn?.palette ?? 0, moon = s.moonlit * (0.3 + 0.7 * s.moon.phase), grey = s.grey;
    const by = (night: Rgb, moonlit: Rgb, day: Rgb): Rgb => mix3(mix3(night, moonlit, moon), times(day, 1 - 0.25 * grey), s.day);
    const top = mix3(by([0.024, 0.046, 0.058], [0.052, 0.094, 0.120], [0.155, 0.350, 0.375]), times(s.sun.color, 0.30), dusk * 0.35);
    const mid = by([0.022, 0.043, 0.055], [0.040, 0.077, 0.098], [0.082, 0.200, 0.226]);
    const low = by([0.022, 0.044, 0.056], [0.038, 0.074, 0.094], [0.057, 0.138, 0.157]);
    this.prog.use(d, {
      uK: [k, W * 0.72, (0.30 + 0.70 * Math.max(s.day * (1 - 0.6 * grey), 0.85 * moon)), Math.max(s.mix.rain, s.mix.heavy)], uAt: this.land.part(H), uTop: top, uMid: mid, uLow: low,
      uShine: mix3(by([0.03, 0.05, 0.06], [0.085, 0.125, 0.150], [0.200, 0.330, 0.320]), times(s.sun.color, 0.35), dusk * 0.4), uNear: times(low, 0.14), uLit: times(mid, 0.50),
    }, [pic.tex]);
    full(d.to);
    const q = this.quads;
    q.clear();
    for (const b of this.bubbles) q.push(b.x, b.y, b.r, k * sst(H * 0.03, H * 0.22, b.y));
    d.blend('add');
    this.bubble.use(d, { uCol: times(top, 0.9) });
    q.draw();
    d.blend('over');
  }
}
