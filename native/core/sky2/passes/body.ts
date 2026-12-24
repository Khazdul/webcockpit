// What happens to the character, over everything (category `body`): asleep the
// edges are a little darker, still; a stun jolts, and two pictures of the
// light come apart; bleeding out there are spatters that shine wet, and the
// world drains away behind it all (engine.ts, `uDrain`): no colour, less light,
// red from the edges in the heart's beat, slower the nearer the end.
// The middle of the window stays clear of it.

import { type Draw, FAST, type Pass, STILL } from '../pass';
import { Program, Quads, type Target, full } from '../gl';
import type { SkyState } from '../state';
import { clamp, ease, sst } from '../../../../src/weather/worker/env';

const EDGE = `
uniform vec4 uSleep;    // asleep, stunned (its slow pulse in it), the jolt's dark, the jolt's flare
uniform vec4 uJolt;     // where it throws the picture (px), how far the two are apart
uniform vec4 uHeart;    // there, dying, the beat now
void main() {
  vec2 p = P, u = p / uSize * 2.0 - 1.0;
  float r = length(u * vec2(0.92, 1.0)), n = noise(p * 0.0006 + vec2(uTime * 0.008, -uTime * 0.005)).r - 0.5;
  float a = 0.0; vec3 c = vec3(0.0);
  // The lids: dark from above and below.
  float lid = smoothstep(0.55, 1.12, abs(u.y) + 0.16 * u.x * u.x + n * 0.12);
  a = max(uSleep.x * lid * 0.55, uSleep.y * pow(smoothstep(0.55, 1.42, r + n * 0.10), 1.3));
  vec2 j = (p + uJolt.xy) / uSize * 2.0 - 1.0;
  a = max(a, uSleep.z * pow(smoothstep(0.5, 1.42, length(j * vec2(0.92, 1.0))), 1.2));
  if (uSleep.w > 0.002) {
    // Stars before the eyes: the same light twice, one cold and one warm.
    for (int i = 0; i < 2; i++) {
      float s = i == 0 ? 1.0 : -1.0; vec2 q = (p + (uJolt.xy + uJolt.zw) * s) / uSize * 2.0 - 1.0; vec2 e = abs(q);
      float l = smoothstep(0.95, 1.45, length(q)) * 0.95 + pow(max(smoothstep(0.82, 1.0, e.x), smoothstep(0.76, 1.0, e.y)), 2.0) * 0.4;
      l *= 0.55 + 0.9 * noise(q * 0.31 + s * 0.2).g;
      c += (i == 0 ? vec3(0.42, 0.66, 1.0) : vec3(1.0, 0.60, 0.26)) * l * uSleep.w * 0.40;
    }
    // Sparks that swim there, seen twice as well.
    for (int i = 0; i < 2; i++) {
      float s = i == 0 ? 1.0 : -1.0; vec2 q = p + (uJolt.xy + uJolt.zw) * s;
      for (int k = 0; k < 2; k++) {
        float cell = k == 0 ? 62.0 : 104.0; vec2 g = q / cell + vec2(float(k) * 3.7), id = floor(g), z = hash2(id + 11.0 * float(k));
        if (hash(id + 5.3) < 0.52) continue;
        vec2 v = (g - id - 0.5 - 0.27 * vec2(sin(uTime * (1.1 + z.x) + z.y * 40.0), cos(uTime * (0.9 + z.y) + z.x * 40.0))) * cell;
        float e = length((floor(g) + 0.5) * cell / uSize * 2.0 - 1.0), d = dot(v, v) / (1.6 + 5.0 * z.x * z.x);
        float b = (exp(-d) + 0.10 * exp(-d * 0.07)) * smoothstep(0.55, 1.05, e) * (0.6 + 0.4 * sin(uTime * 5.0 + z.y * 60.0));
        c += (i == 0 ? vec3(0.62, 0.80, 1.0) : vec3(1.0, 0.76, 0.44)) * b * sqrt(uSleep.w) * 0.75;
      }
    }
  }
  if (uHeart.x > 0.002) {
    // The blood in the eyes: from the edges inwards, with veins of it, further at each beat.
    float reach = 0.10 + 0.05 * uHeart.y + 0.16 * uHeart.z * (0.5 + 0.5 * uHeart.y);
    float vein = noise(u * vec2(0.42, 0.30) + n * 0.10).b * noise(u * vec2(1.1, 0.8) + 0.3).b;
    float w = smoothstep(1.06 - reach, 1.62, r + n * 0.16 + vein * 0.30);
    float k = uHeart.x * (0.26 + 0.10 * uHeart.y + (0.14 + 0.24 * uHeart.y) * uHeart.z);
    float all = uHeart.x * (0.04 + 0.075 * uHeart.y + 0.03 * uHeart.y * uHeart.z);
    // (Never so much that a number under it cannot be read: least of all now.)
    float b = 0.42 * (1.0 - exp(-(w * k * 1.5 + all) * 2.4));
    vec3 red = mix(vec3(0.20, 0.0, 0.02), vec3(0.66, 0.04, 0.035), sat(uHeart.z * 0.75 + vein * 0.3) * w);
    c = c * (1.0 - b) + red * b; a = a + (1.0 - a) * b;
  }
  o = dithered(vec4(c, a));
}`;

const BLOOD_V = `
layout(location=0) in vec4 aAt;    // x, y, its size, its seed
layout(location=1) in vec3 aHow;   // how much is there, how dry, how far it has run (px)
out vec2 q; flat out vec4 h; flat out float size;
void main() {
  q = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * vec2(5.2, 6.4) + vec2(0.0, 1.2);
  h = vec4(aHow, aAt.w); size = aAt.z;
  gl_Position = vec4((aAt.xy + q * size) / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
// A spatter as drops that flow together: how thick it is gives its edge and, by its slope, its shine.
const BLOOD = `
in vec2 q; flat in vec4 h; flat in float size;
float blob(vec2 p, vec2 at, vec2 r) { vec2 v = (p - at) / r; float d = dot(v, v); return d < 1.0 ? (1.0 - d) * (1.0 - d) : 0.0; }
float thick(vec2 p) {
  float s = h.w * 91.0, dir = h.w * 6.283;
  // (No angle in it: it would crease where all angles meet.)
  vec2 w0 = p + 0.16 * vec2(sin(p.y * 2.7 + s), sin(p.x * 2.4 + s * 1.7)) + 0.07 * vec2(sin(p.y * 6.1 + s * 2.0), sin(p.x * 5.7 + s));
  float f = blob(w0, vec2(0.0), vec2(1.55)) * 1.5;
  for (int i = 0; i < 24; i++) {
    vec2 r = hash2(vec2(float(i) + 1.0, s)), t = hash2(vec2(float(i) + 40.0, s));
    float a = dir + (r.x - 0.5) * (i < 16 ? 1.7 : 5.6), far = 1.35 + 3.3 * pow(r.y, 1.25);
    vec2 d = vec2(cos(a), sin(a)), at = d * far, v = p - at;
    // Flung: long in the way it flew.
    vec2 e = vec2(dot(v, d), dot(v, vec2(-d.y, d.x))); float w = (0.12 + 0.36 * t.x * t.x) * (1.25 - far * 0.17);
    f += blob(e, vec2(0.0), vec2(w * (1.0 + 1.6 * t.y), w)) * 1.1;
    if (i < 5) f += blob(e + vec2(far * 0.35, 0.0), vec2(0.0), vec2(far * 0.62, 0.20)) * 0.8;
  }
  if (h.z > 0.0) {
    // One or two threads run down.
    for (int i = 0; i < 2; i++) {
      float x = (hash(vec2(float(i) + 3.0, s)) - 0.5) * 1.5, l = h.z / size * (i == 0 ? 1.0 : 0.55);
      float bend = 0.06 * sin(p.y * 2.3 + s + float(i));
      float w = 0.13; vec2 v = p - vec2(x + bend, 0.4);
      if (v.y > 0.0 && v.y < l) f += max(0.0, 1.0 - v.x * v.x / (w * w)) * 0.34;
      f += blob(p, vec2(x + bend, 0.4 + l), vec2(0.24, 0.30)) * 0.9 * min(1.0, l);
    }
  }
  // A drop is round at its edge and flat on top.
  return 1.0 - exp(-f * 2.2);
}
void main() {
  float f = thick(q);
  float px = 1.0 / (size * uScale);
  if (f < 0.02) discard;
  float e = 1.6 * px; vec2 g = vec2(thick(q + vec2(e, 0.0)) - f, thick(q + vec2(0.0, e)) - f) / e;
  float edge = sat((f - 0.24) / max(length(g) * px, 1e-3) + 0.5);
  if (edge <= 0.0) discard;
  float deep = sat((f - 0.2) * 1.2);
  vec3 n = normalize(vec3(-g * 0.62 * (1.0 - 0.7 * h.y), 1.0));
  vec3 wet = mix(vec3(0.42, 0.012, 0.018), vec3(0.17, 0.0, 0.008), deep), dry = mix(vec3(0.20, 0.055, 0.03), vec3(0.11, 0.03, 0.02), deep);
  vec3 c = mix(wet, dry, h.y) * (0.72 + 0.4 * n.y * -1.0 + 0.25);
  // The lamp's light in it, small and sharp; none once it is dry.
  float shine = pow(max(dot(n, normalize(vec3(-0.42, -0.62, 0.68))), 0.0), 60.0) + 0.16 * pow(max(dot(n, normalize(vec3(0.5, -0.3, 0.8))), 0.0), 14.0);
  c += vec3(1.0, 0.80, 0.74) * shine * 0.55 * (1.0 - h.y);
  float a = edge * mix(0.93, 0.8, h.y) * h.x;
  o = vec4(c * a, a);
}`;

interface Spatter {
  x: number;
  y: number;
  size: number;
  seed: number;
  born: number;
  a: number;
  dry: number;
  dryAt: number;
  runs: number;
}

export class Body implements Pass {
  readonly id = 'body';
  readonly inside = true;
  private readonly edge = new Program('body', EDGE);
  private readonly drop = new Program('blood', BLOOD, BLOOD_V);
  private readonly quads = new Quads([4, 3], 20);
  private asleep = 0;
  private stun = 0;
  private dying = 0;
  private hit = -1e9;
  private way = [1, 0];
  private heart = 0;
  private beat = 0;
  private blood: Spatter[] = [];
  /** The spatters, drawn anew only while they change. */
  private lies: { of: Target | null; key: string } = { of: null, key: '' };

  event(s: SkyState, name: string, data?: unknown): void {
    if (name !== 'position' || !s.cats.body || (data as { to?: string } | undefined)?.to !== 'stunned') return;
    this.hit = s.T;
    const a = s.random() * 2 * Math.PI;
    this.way = [Math.cos(a), Math.sin(a) * 0.6];
  }
  step(s: SkyState, dt: number): void {
    const pos = s.cats.body ? s.settled.position : 'standing';
    this.asleep = ease(this.asleep, pos === 'sleeping' ? 1 : 0, dt, 1.6);
    this.stun = ease(this.stun, pos === 'stunned' ? 1 : 0, dt, 0.8);
    this.dying = ease(this.dying, pos === 'dying' ? 1 : 0, dt, 1.2);
    if (s.mix.down > 0.004) {
      this.heart = (this.heart + dt / (1.45 + 0.45 * this.dying)) % 1;
      const h = this.heart;
      this.beat = Math.min(1, Math.exp(-(((h - 0.06) / 0.055) ** 2)) + 0.55 * Math.exp(-(((h - 0.27) / 0.065) ** 2)));
    } else [this.heart, this.beat] = [0, 0];
    [s.drain, s.beat] = [clamp(s.mix.down / 0.6, 0, 1) * (0.5 + 0.5 * this.dying), this.beat];
    const want = pos === 'dying' ? 12 : pos === 'incapacitated' ? 6 : 0;
    const fresh = this.blood.filter((b) => b.dryAt === Infinity);
    for (let n = fresh.length; n < want; n++) this.spatter(s);
    // On recovery they dry one after the other, and are gone.
    fresh.slice(want).forEach((b) => (b.dryAt = s.T + 2.5 * s.random()));
    for (const b of this.blood) {
      if (s.T < b.dryAt) continue;
      const q = dt * s.director.speed;
      b.dry = Math.min(1, b.dry + q / 3.5);
      if (b.dry >= 1) b.a -= q / 5;
    }
    this.blood = this.blood.filter((b) => b.a > 0);
  }
  /** Near the edges, and not where another is. */
  private spatter(s: SkyState): void {
    const { W, H, protect: p } = s.geom;
    const R = s.random;
    const size = 9 + 11 * R() ** 1.6;
    let best = { k: -Infinity, x: W / 2, y: 40 };
    for (let i = 0; i < 26; i++) {
      const [x, y] = [p.left + 14 + R() * (W - p.left - 28), 10 + R() * (p.fadeTop - 60)];
      const near = Math.min(x - p.left, W - x, y, (p.fadeTop - y) * 1.5);
      let k = (-near / Math.min(W, H)) * 3 + R() * 0.25 - 3 * s.reach.k(x - size * 4, y);
      for (const b of this.blood) k -= Math.max(0, 1 - Math.hypot(b.x - x, b.y - y) / (size * 9)) * 2;
      // (The map is needed now more than ever: clear but for its outermost edge.)
      if (s.geom.panes.some((p) => p.id === 'map' && x > p.x - size && x < p.x + p.w + size && y > p.y - size && y < p.y + p.h + size)) k -= 4;
      // (Not over the character's and the group's numbers.)
      if (s.geom.panes.some((p) => /character|group/.test(p.id) && x > p.x - size * 3 && x < p.x + p.w + size * 3 && y > p.y - size * 3 && y < p.y + p.h + size * 4)) k -= 4;
      if (k > best.k) best = { k, x, y };
    }
    this.blood.push({ x: best.x, y: best.y, size, seed: R(), born: s.T + R() * 0.16, a: 1, dry: 0, dryAt: Infinity, runs: R() < 0.6 ? 18 + 46 * R() : 0 });
  }
  wants(s: SkyState): number {
    if (s.T - this.hit < 3 || this.stun > 0.01 || s.mix.down > 0.004) return FAST;
    if (this.blood.length) return 12;
    return this.asleep > 0.99 ? STILL : this.asleep > 0.004 ? 20 : 0;
  }

  front(d: Draw): boolean {
    const { s } = d;
    const { T } = s;
    if (this.blood.length) {
      const pic = d.picture('blood', Math.min(2, d.to.k));
      const rows = this.blood.map((b) => {
        const age = T - b.born;
        const pop = sst(0, 0.12, age);
        return [b.x, b.y, b.size * (0.75 + 0.25 * pop), b.seed, clamp(b.a, 0, 1) * pop, b.dry, b.runs * (1 - Math.exp(-Math.max(0, age - 0.25) / 3.5))] as const;
      });
      const key = rows.map((r) => r.map((v) => v.toFixed(2)).join()).join(' ');
      if (key !== this.lies.key || this.lies.of !== pic) {
        this.lies = { of: pic, key };
        this.quads.clear();
        for (const r of rows) this.quads.push(...r);
        const to = d.to;
        d.into(pic, true);
        d.blend('over');
        this.drop.use(d);
        this.quads.draw();
        d.into(to);
      }
      d.blend('over');
      d.show(pic, 0.88);
    }
    const A = T - this.hit;
    const jolt = A < 3 ? Math.exp(-A / 0.16) * Math.cos(A * 2 * Math.PI * 9) : 0;
    const on = A < 3 ? sst(0, 0.025, A) : 0;
    const flare = on * (0.75 * Math.exp(-A / 0.22) + 0.14 * Math.exp(-A / 0.9) * (0.6 + 0.4 * Math.cos(A * 15)));
    const pulse = (0.5 + 0.5 * Math.sin((T * 2 * Math.PI) / 2.6)) ** 2;
    const apart = 3 + 26 * Math.exp(-A / 0.35);
    d.blend('over');
    this.edge.use(d, {
      uSleep: [this.asleep, this.stun * (0.2 + 0.16 * pulse) * sst(0.6, 2.2, A), on * 0.55 * Math.exp(-A / 0.55), flare],
      uJolt: [this.way[0]! * 16 * jolt, this.way[1]! * 16 * jolt, this.way[0]! * apart, this.way[1]! * apart],
      uHeart: [clamp(s.mix.down / 0.6, 0, 1), this.dying, this.beat, 0],
    });
    full(d.to);
    return true;
  }
}
