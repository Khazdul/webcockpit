// Underground: rock that is there as a suspicion behind the text and at the
// window's edges, lit by a flame that somebody carries, off to the right,
// and by next to nothing where there is none. The rock is made once
// (stage.ts), then only lit. Drops fall in a pool, dust drifts through the
// light, the dark breathes. Daylight closes behind one who goes in.

import { type Draw, type Pass } from '../pass';
import { Program, Quads, full } from '../gl';
import { SOFT } from '../glsl';
import { type Rgb, type SkyState, mix3, times } from '../state';
import { clamp, sst } from '../../../../src/weather/worker/env';
import { LENS, LENS_GLSL, Stages } from '../stage';
import { FLAME_AT, type Rock, caveStage } from './cave-stages';

/** The rock in the light: small, once a picture. */
const LIT = `${LENS_GLSL}
uniform sampler2D uHow, uWhat;
uniform vec3 uFlame, uFlameCol;     // where the flame is now; its colour, times how bright it is now
uniform vec2 uSway;                 // how far it has moved from where the shadows were worked out, m
uniform vec3 uStone, uMoss, uAir;   // the rock, what grows on it, the colour of the dark itself
uniform vec4 uDeep;                 // light from far within: colour, strength
uniform vec4 uHeat;                 // from under the floor: colour, strength
uniform float uReach, uWetness, uCrystal;
void main() {
  vec2 uv = P / uSize;
  vec4 g = texture(uHow, uv);
  vec3 rd = dirAt(P); float t = uncode(g.z);
  vec3 p = rd * t, n = unoct(g.xy);
  vec4 w = texture(uWhat, uv);
  // The shadows lean as the flame leans.
  vec2 lean = placeOf(p - vec3(uSway, 0.0) * 0.5 * sat(t / 6.0)) - placeOf(p);
  float seen = texture(uWhat, uv + lean / uSize).r;
  vec3 l = uFlame - p; float far = length(l); l /= far;
  // Grain that the small picture of the rock has no room for.
  float fine = noise(p.xy * 0.33 + p.z * 0.21).r + noise(p.zy * 0.37 + p.x * 0.13).g - 1.0;
  vec3 stone = mix(uStone, uMoss, smoothstep(0.35, 0.8, w.b + n.y * 0.25 + fine * 0.3) * step(0.001, luma(uMoss))) * (0.72 + 0.75 * fine + 0.35 * w.b);
  float wrap = sat((dot(n, l) + 0.18) / 1.18);
  float fall = 1.0 / (1.0 + far * far * uReach);
  vec3 c = stone * uFlameCol * wrap * seen * fall;
  // Light that has met a wall already: warm, from everywhere near the flame.
  c += stone * uFlameCol * vec3(0.9, 0.55, 0.42) * 0.07 * g.w * g.w / (1.0 + far * far * uReach * 0.45);
  // Wet rock has points of light.
  vec3 h = normalize(l - rd); float wet = w.g * uWetness;
  c += uFlameCol * seen * fall * wet * pow(sat(dot(normalize(n + fine * 0.35), h)), 42.0) * 1.1;
  // From within, along the way on.
  float in_ = exp(-pow(length((p - vec3(1.4, 0.4, 24.0)) * vec3(0.16, 0.16, 0.055)), 2.0));
  c += uDeep.rgb * uDeep.a * (in_ * (0.25 + 0.75 * sat(n.z * -0.2 + 0.6)) * g.w + 0.10 * g.w * stone);
  c += uHeat.rgb * uHeat.a * sat(0.55 - n.y * 0.3) * g.w * exp(-(p.y + 1.6) * 0.75) * (0.3 + 0.7 * smoothstep(0.40, 0.62, noise(p.xz * 0.05 + uTime * 0.002).r));
  if (uCrystal > 0.003) {
    // Clusters of needles, each with a hue and a moment of its own; the rock round them has their light.
    float where = smoothstep(0.54, 0.70, noise(p.xz * 0.07 + p.y * 0.05).r) * smoothstep(0.98, 0.70, g.w + 0.12);
    vec3 col = mix(vec3(0.16, 0.62, 1.0), vec3(0.62, 0.30, 1.0), smoothstep(0.35, 0.65, noise(p.xz * 0.03).g));
    c += col * uCrystal * where * 0.055 * (0.85 + 0.15 * sin(uTime * 0.5));
    for (int i = 0; i < 2; i++) {
      vec3 q = p * (i == 0 ? 2.6 : 5.5) + float(i) * 3.3; vec3 id = floor(q), r = vec3(hash2(id.xy + id.z * 5.1), hash(id.zx + id.y * 3.7));
      vec3 at = fract(q) - 0.5 - (r - 0.5) * 0.4, ax = normalize(r - 0.5 + n * 0.8);
      float along = dot(at, ax), off = length(at - ax * along);
      float s = smoothstep(0.10 * sat(1.0 - abs(along) * 2.6) + 0.004, 0.0, off) * where;
      c += mix(col, vec3(0.8, 0.95, 1.0), 0.35) * uCrystal * s * (0.35 + 0.65 * r.x) * (0.55 + 0.45 * sin(uTime * (0.4 + r.y) + r.z * 40.0));
    }
  }
  // The air takes the far off: into the dark.
  float mist = 1.0 - exp(-t * t * 0.0016 - t * 0.022);
  c = mix(c, uAir * (0.65 + 0.6 * noise(P * 0.0011 + vec2(uTime * 0.004, 0.0)).r), mist);
  c = c / (1.0 + max(c.r, c.g) * 0.55);
  o = vec4(sqrt(sat(c)) + (grain(gl_FragCoord.xy) - 0.5) / 255.0, w.b);
}`;

/** That, large, and what lies before it: water, mist by the floor, webs. */
const LAY = `${SOFT}${LENS_GLSL}
uniform sampler2D uLit, uHow, uWhat;
uniform vec4 uRing[3];              // a drop's rings: x, z in the cave, s since it fell, strength
uniform vec4 uHow2;                 // all of it, water, mist, webs
uniform vec3 uFlame, uFlameCol, uMist;
uniform float uBreath, uMolten;
// A spider's web in a corner: threads out from it, and others slung between them, torn here and there.
float web(vec2 p, vec2 at, float R, float seed) {
  p += vec2(sin(uTime * 0.7 + p.y * 0.012), 0.5 * sin(uTime * 0.9 + p.x * 0.010)) * 1.6 * length(p - at) / R;
  vec2 v = p - at; float r = length(v); if (r > R * 1.25) return 0.0;
  const float N = 0.262;
  float a = atan(v.y, v.x) / N + 0.22 * sin(seed * 3.0) , i = floor(a), f = a - i;
  float w = 0.55 + 0.35 * hash(vec2(i, seed));
  float far = R * (0.72 + 0.45 * mix(hash(vec2(i, seed + 2.0)), hash(vec2(i + 1.0, seed + 2.0)), f));
  float spoke = min(f, 1.0 - f) * N * r;
  float sag = r * (1.0 + 0.16 * f * (1.0 - f)) / R * 11.0; sag += 0.35 * hash(vec2(i, seed + 5.0));
  float ring = abs(fract(sag) - 0.5) * R / 11.0, k = floor(sag);
  ring = hash(vec2(k, i + seed)) < 0.16 ? 9.0 : ring;
  float l = smoothstep(1.1, 0.25, spoke) * 0.8 + smoothstep(1.0, 0.2, ring) * w * step(1.0, k);
  // Dew, where the threads bear it.
  l += smoothstep(1.9, 0.4, length(vec2(ring, (fract(f * 7.0) - 0.5) * N * r / 7.0))) * step(0.72, hash(vec2(k * 7.0 + floor(f * 7.0), i))) * 1.4;
  return l * smoothstep(far * 1.05, far * 0.55, r);
}
void main() {
  vec2 uv = P / uSize;
  vec3 c = soft(uLit, uv).rgb; c *= c;
  float water = smoothstep(0.2, 0.8, soft(uWhat, uv).b);
  vec3 rd = dirAt(P);
  if (uHow2.y > 0.0 && water > 0.02) {
    vec3 p = rd * (WATER_Y / rd.y);
    vec2 slope = (vec2(noise(p.xz * 0.11 + uTime * 0.006).r, noise(p.xz * 0.11 - uTime * 0.005 + 0.4).g) - 0.5) * 0.05;
    for (int i = 0; i < 3; i++) {
      vec4 r = uRing[i]; if (r.w <= 0.0) continue;
      vec2 v = p.xz - r.xy; float a = length(v), front = r.z * 0.62;
      float wave = sin((a - front) * 26.0) * exp(-pow((a - front * 0.72) / (0.10 + 0.20 * r.z), 2.0)) * r.w / (1.0 + a * 3.0);
      slope += v / max(a, 0.02) * wave * 0.42;
    }
    vec3 n = normalize(vec3(slope.x, 1.0, slope.y)), back = reflect(rd, n);
    vec3 m = soft(uLit, placeOf(p + back * 3.4) / uSize).rgb; m *= m;
    vec3 l = normalize(uFlame - p);
    float glint = pow(sat(dot(back, l)), 90.0) + 0.12 * pow(sat(dot(back, l)), 9.0);
    float mirror = 0.30 + 0.70 * pow(1.0 - sat(-dot(rd, n)), 3.0);
    vec3 w = m * mirror * 0.95 + uFlameCol * glint * 0.55;
    if (uMolten > 0.003) {
      // Rock that runs: a dark skin that parts, and what is under it.
      vec2 q = p.xz * 0.055 + vec2(uTime * 0.0011, uTime * 0.0007); vec4 a = noise(q), b = noise(q * 3.1 + a.rg * 0.12);
      float crack = sat(smoothstep(0.79, 0.93, a.b * 0.62 + b.b * 0.38) + 0.22 * smoothstep(0.62, 0.9, a.r));
      w = mix(w, mix(vec3(0.035, 0.007, 0.002), vec3(1.0, 0.24, 0.03), crack * (0.8 + 0.2 * sin(uTime * 0.6 + a.g * 20.0))), uMolten);
    }
    c = mix(c, w, water);
  }
  if (uHow2.w > 0.003) {
    vec3 thread = uFlameCol * 0.30 + vec3(0.030, 0.036, 0.044);
    c += thread * uHow2.w * (web(P, vec2(uSize.x * 0.700, -6.0), 250.0, 1.0) + web(P, vec2(uSize.x * 0.425, -30.0), 170.0, 4.0) * 0.6 + web(P, vec2(uSize.x + 8.0, uSize.y * 0.26), 230.0, 9.0));
  }
  if (uHow2.z > 0.0) {
    // Mist along the floor, and the draught that draws it.
    vec2 q = P * vec2(0.00042, 0.0013);
    float f = noise(q + vec2(uTime * 0.0035, 0.0)).r * 0.6 + noise(q * 2.3 - vec2(uTime * 0.005, uTime * 0.0012)).g * 0.4;
    float low = smoothstep(0.55, 0.97, uv.y);
    c += uMist * uHow2.z * smoothstep(0.36, 0.78, f) * low;
  }
  // The flame's own haze, low to the right.
  vec2 at = placeOf(uFlame); float d = length((P - at) * vec2(1.0, 1.15)) / uSize.x;
  c += uFlameCol * (0.030 * exp(-d * 5.5) + 0.018 * exp(-d * d * 14.0)) * (0.8 + 0.4 * noise(P * 0.0007 + uTime * 0.003).g);
  // Quiet behind the text's beginning, and the corners go under.
  float quiet = mix(0.07, 1.0, pow(smoothstep(0.16, 0.74, uv.x), 1.4));
  // What is dim goes under, what the flame falls on stays: a dark room, not a grey one.
  float lu = luma(c); c *= 1.30 * lu / (lu + 0.034) + 0.08;
  vec2 e = (uv - 0.5) * 2.0;
  c *= quiet * uBreath * (1.0 - 0.35 * dot(e, e) * 0.5);
  // Never more behind the text than it can bear.
  float y = luma(c), most = mix(0.045, 0.13, smoothstep(0.62, 0.80, uv.x)); c *= 1.0 / (1.0 + max(y - most * 0.5, 0.0) / most);
  c *= uHow2.x;
  o = dithered(vec4(pow(c, vec3(1.0 / 2.2)), 0.0));
}`.replace(/WATER_Y/g, '-1.42');

/** Daylight behind one who goes in: what is there already is cut away round a mouth that grows small. */
const MOUTH = `
uniform vec4 uMouth;    // x, y, how wide (shares of the width), how ragged
uniform vec4 uDay;      // the light in it
void main() {
  vec2 q = (P - uMouth.xy) / uSize.x;
  // Rock round it, not a circle: rough as seen from where one is.
  vec2 r = q / max(uMouth.z, 0.08);
  float edge = uMouth.z * (1.0 + 0.95 * (noise(r * 0.075 + 0.2).r - 0.5) + 0.40 * (noise(r * 0.26 + 0.6).g - 0.5));
  float d = length(q * vec2(1.0, 1.12)), soft_ = 0.025 + 0.16 * uMouth.z;
  float dark = smoothstep(edge - soft_, edge + soft_ * 0.35, d);
  o = vec4(0.0, 0.0, 0.0, CUT ? dark : 0.0);
  if (!CUT) o = dithered(vec4(uDay.rgb * uDay.a * band(P.x) * (1.0 - dark) * exp(-d * d / max(edge * edge, 1e-4) * 0.9), 0.0));
}`;

const DUST_V = `
layout(location=0) in vec4 aAt;     // place (m), size (px)
layout(location=1) in vec4 aLit;    // colour, strength
uniform vec3 uLens;
out vec2 q; flat out vec4 lit; out vec2 at;
void main() {
  q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  at = uLens.xy * uSize + vec2(aAt.x, -aAt.y) / aAt.z * uLens.z * uSize.x + q * aAt.w;
  lit = aLit;
  gl_Position = vec4(at / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
const DUST = 'in vec2 q; flat in vec4 lit; in vec2 at; void main() { float a = sat(1.0 - dot(q, q)); o = vec4(lit.rgb * lit.a * a * a * mix(0.1, 1.0, band(at.x)), 0.0); }';
/** A drop on its way, drawn out by its speed. */
const DROP = 'uniform vec4 uDrop; uniform vec4 uCol; void main() { vec2 q = (P - uDrop.xy) / vec2(1.1, uDrop.z); float a = sat(1.0 - dot(q, q)); o = vec4(uCol.rgb * uCol.a * a, 0.0); }';

const FLAME: Rgb = [1, 0.52, 0.2];
const MOTES = 46;
/** Pictures a second: a flame, no flame, and while something falls or moves. */
const FLICKER = 14;
const DARK = 6;
const QUICK = 26;

interface Mote { x: number; y: number; z: number; s: number; a: number }
interface Fall { x: number; z: number; from: number; t: number }

export class Cave implements Pass {
  readonly id = 'cave';
  private readonly stages: Stages;
  private readonly lit = new Program('rock lit', LIT, undefined, ['uHow', 'uWhat']);
  private readonly lay_ = new Program('rock laid on', LAY, undefined, ['uLit', 'uHow', 'uWhat']);
  private readonly cut = new Program('mouth cut', MOUTH.replace(/CUT/g, 'true'));
  private readonly glow = new Program('mouth glows', MOUTH.replace(/CUT/g, 'false'));
  private readonly dust = new Program('dust', DUST, DUST_V);
  private readonly drop = new Program('drop', DROP);
  private readonly quads = new Quads([4, 4], MOTES);
  private readonly motes: Mote[] = [];
  private readonly falls: Fall[] = [];
  private nextFall = 5;
  private flare = { v: 1, to: 1, x: 0, y: 0 };
  private seen = 0;
  /** Where the daylight is on its way: `open` in shares of the width, `glare` how bright it is. */
  private readonly mouth = { on: false, t: 0, out: false, open: 0, glare: 0, color: [1, 1, 1] as Rgb, k: 0 };
  private rock: Rock = 'wide';
  private seed = 0;
  private wet = true;
  private ready = false;

  constructor(stages = new Stages()) {
    this.stages = stages;
  }

  /** How much of it there is, and whether it is on its way in or out. */
  private k(s: SkyState): number {
    return s.place.cave;
  }
  wants(s: SkyState): number {
    if (this.k(s) < 0.004) return this.mouth.on ? QUICK : 0;
    if (!this.ready || this.falls.length || this.mouth.on || this.seen < 0.97) return QUICK;
    return s.look.flame > 0.05 || s.look.hot > 0.05 ? FLICKER : DARK;
  }
  /** In at the mouth, or out of it. */
  event(s: SkyState, name: string, data?: unknown): void {
    if (name === 'jump') this.mouth.on = false;
    if (name !== 'place') return;
    const { from, to } = data as { from: string; to: string };
    if (to === from || (to !== 'cave' && from !== 'cave') || to === 'building' || from === 'building') return;
    const m = this.mouth;
    const out = from === 'cave';
    // (Out into the night nothing dazzles; it is only less dark.)
    const day = 0.12 + 0.88 * s.day * (1 - 0.45 * s.grey);
    Object.assign(m, { on: true, out, t: 0, k: day, color: mix3([0.55, 0.66, 1], s.turn ? s.sun.color : mix3([1, 0.94, 0.8], [0.8, 0.88, 0.96], s.grey), s.day) });
  }
  private door(dt: number): void {
    const m = this.mouth;
    if (!m.on) return;
    m.t += dt;
    if (m.out) {
      m.open = 0.03 + 1.25 * sst(0, 2.2, m.t) ** 1.6;
      m.glare = m.k * 0.30 * sst(0, 0.9, m.t) * (1 - sst(1.4, 5.2, m.t));
      if (m.t > 5.2) m.on = false;
    } else {
      m.open = 0.72 * (1 - sst(-0.8, 3.4, m.t)) ** 1.3;
      m.glare = m.k * 0.16 * sst(0, 0.5, m.t) * (1 - sst(2.2, 3.5, m.t));
      // (By then the sky itself has gone: state.ts.)
      if (m.t > 5) m.on = false;
    }
  }
  step(s: SkyState, dt: number): void {
    this.door(dt);
    const k = this.k(s);
    if (k < 0.004) return void ([this.seen, this.falls.length] = [0, 0]);
    // (The eyes come from the light: the rock is seen when the daylight has shrunk.)
    const blind = this.mouth.on && !this.mouth.out && this.mouth.open > 0.3;
    this.seen = Math.min(1, this.seen + (this.ready && !blind ? dt / 2.4 : 0));
    // A flame: it stands, leans, and starts at a draught.
    const f = this.flare;
    if (s.random() < dt * 2.2) f.to = 0.72 + 0.42 * s.random();
    f.v += (f.to - f.v) * (1 - Math.exp(-dt * 7));
    const T = s.T;
    const breeze = 1 + 0.8 * s.wind.gust;
    f.x = 0.10 * Math.sin(T * 0.7) + (0.05 * Math.sin(T * 5.1) + 0.03 * Math.sin(T * 8.7 + 1)) * breeze;
    f.y = 0.06 * Math.sin(T * 0.9 + 2) + 0.04 * Math.sin(T * 6.3) * breeze;
    const to = s.lookTo;
    if (to.kind === 'cave') {
      const rock: Rock = to.hewn > 0.5 && to.narrow < 0.5 ? 'halls' : to.narrow > 0.5 ? 'narrow' : 'wide';
      const wet = rock === 'wide';
      if (rock !== this.rock || wet !== this.wet || s.seed !== this.seed) [this.rock, this.wet, this.seed, this.ready] = [rock, wet, s.seed, false];
    }
    const pools = this.rock === 'wide' && this.wet;
    this.nextFall -= dt * (0.5 + s.look.damp + s.look.pool);
    if (this.nextFall < 0 && pools && k > 0.8 && s.look.hot < 0.3) {
      this.nextFall = 5 + 11 * s.random();
      this.falls.push({ x: 0.2 + 2.0 * s.random(), z: 3.5 + 1.8 * s.random(), from: 1.5, t: 0 });
    }
    for (const d of this.falls) d.t += dt;
    while (this.falls[0] && this.falls[0].t > 5) this.falls.shift();
    if (!this.motes.length) for (let i = 0; i < MOTES; i++) this.motes.push({ x: -2 + 5 * s.random(), y: -1.3 + 2.6 * s.random(), z: 1.2 + 4 * s.random(), s: 0.8 + 1.6 * s.random(), a: s.random() * 6.3 });
    this.motes.forEach((m, i) => {
      m.x += dt * (0.045 + 0.03 * Math.sin(T * 0.21 + m.a) + 0.05 * s.wind.gust);
      m.y += dt * (0.022 * Math.sin(T * 0.33 + m.a * 3) + (s.look.hot > 0.3 ? 0.11 : 0.004));
      if (m.x > 3.4) m.x = -2.4;
      if (m.y > 1.5) m.y = -1.3;
      if (i % 7 === 0) m.a += dt * 0.1;
    });
    const px = this.px(s, this.at());
    const strong = k * this.seen * s.look.flame;
    if (strong > 0.05) s.sparks.push({ x: px[0], y: px[1], r: s.geom.W * 0.34, k: 0.34 * strong * f.v, color: this.colour(s), calm: true });
    if (s.look.hot > 0.05) s.sparks.push({ x: s.geom.W * 0.7, y: s.geom.H * 1.05, r: s.geom.W * 0.4, k: 0.42 * k * s.look.hot, color: [1, 0.24, 0.06], calm: true });
  }
  private at(): Rgb {
    const a = FLAME_AT[this.rock];
    return [a[0] + this.flare.x, a[1] + this.flare.y, a[2]];
  }
  private px({ geom: { W, H } }: SkyState, p: Readonly<Rgb>): [number, number] {
    return [LENS[0] * W + (p[0] / p[2]) * LENS[2] * W, LENS[1] * H - (p[1] / p[2]) * LENS[2] * W];
  }
  private colour(s: SkyState): Rgb {
    return mix3(mix3(FLAME, [1, 0.36, 0.12], s.look.foul * 0.8), [1, 0.62, 0.34], s.look.cold * 0.6);
  }

  before(d: Draw): void {
    const { s } = d;
    d.left.rock = null;
    if (this.k(s) < 0.004) return;
    const b = this.stages.get(d, caveStage(this.rock, this.seed, this.wet));
    this.ready = b !== null;
    if (!b) return;
    const l = s.look;
    const flick = this.flare.v;
    const bright = this.rock === 'narrow' ? 1.25 : this.rock === 'wide' ? 3.9 : 4.6;
    const flame = times(this.colour(s), bright * flick * l.flame);
    let stone = mix3([0.40, 0.37, 0.34], [0.30, 0.34, 0.40], l.cold);
    stone = mix3(stone, [0.36, 0.28, 0.22], l.foul * 0.7);
    stone = mix3(stone, [0.20, 0.17, 0.17], l.hot);
    const air = mix3(mix3([0.0035, 0.0045, 0.0065], [0.0035, 0.0065, 0.011], l.cold), mix3([0.004, 0.0085, 0.006], [0.014, 0.004, 0.002], l.hot), clamp(l.damp + l.hot, 0, 1));
    const dark = 1 - l.flame;
    const deep: Rgb = mix3(mix3([0.20, 0.27, 0.36], [0.30, 0.44, 0.62], l.cold), [0.18, 0.36, 0.24], l.damp * (1 - l.cold));
    const pic = d.picture('rock', 0.5);
    d.into(pic, true);
    d.blend('none');
    this.lit.use(d, {
      uLens: LENS, uFlame: this.at(), uFlameCol: flame, uSway: [this.flare.x, this.flare.y], uStone: stone,
      uMoss: times([0.17, 0.27, 0.13], l.damp), uAir: air, uReach: this.rock === 'narrow' ? 0.6 : this.rock === 'wide' ? 0.36 : 0.27,
      uDeep: [...deep, (this.rock === 'halls' ? 0.20 : 0.055) * (1 + 1.6 * dark)], uHeat: [1, 0.22, 0.04, 0.32 * l.hot], uWetness: 0.35 + 0.65 * Math.max(l.damp, l.pool), uCrystal: l.crystal,
    }, [b.how.tex, b.what.tex]);
    full(pic);
    d.left.rock = pic;
  }

  back(d: Draw): void {
    const { s } = d;
    const { H } = s.geom;
    this.doDoor(d);
    const rock = d.left.rock;
    const b = rock && this.stages.get(d, caveStage(this.rock, this.seed, this.wet));
    if (!rock || !b) return;
    const l = s.look;
    const { mouth: m } = this;
    const all = sst(0, 1, this.k(s)) * sst(0, 1, this.seen) * (m.on && m.out ? 1 - sst(0.15, 0.95, m.open) : 1);
    const pools = this.rock === 'wide' && this.wet;
    const ring = new Float32Array(12);
    this.falls.slice(-3).forEach((f, i) => {
      const at = f.t - fallS(f);
      if (at > 0) ring.set([f.x, f.z, at, (1 - sst(1.6, 3.6, at)) * 0.9], i * 4);
    });
    const at = this.at();
    const flame = times(this.colour(s), this.flare.v * l.flame);
    d.blend('add');
    this.lay_.use(d, {
      uLens: LENS, 'uRing[0]': ring, uHow2: [all, pools ? 1 : 0, 0.2 + 0.8 * Math.max(l.cold, l.damp), l.web], uFlame: at, uFlameCol: flame,
      uMist: mix3(mix3([0.010, 0.013, 0.018], [0.012, 0.022, 0.016], l.damp), [0.05, 0.010, 0.002], l.hot), uBreath: 1 + 0.10 * Math.sin(s.T * 0.42) + 0.06 * Math.sin(s.T * 0.19 + 1), uMolten: l.hot,
    }, [rock.tex, b.how.tex, b.what.tex]);
    full(d.to);
    // The dust, where the light is.
    const q = this.quads;
    q.clear();
    const c = l.hot > 0.3 ? ([1, 0.42, 0.12] as Rgb) : mix3(this.colour(s), [1, 0.9, 0.75], 0.4);
    const n = Math.round(MOTES * (0.5 + 0.5 * s.quality));
    for (const m of this.motes.slice(0, n)) {
      const far = (m.x - at[0]) ** 2 + (m.y - at[1]) ** 2 + (m.z - at[2]) ** 2;
      const k = (all * (0.16 + 0.3 * l.hot) * Math.max(l.flame, l.hot) * (0.6 + 0.4 * Math.sin(s.T * 0.9 + m.a * 5))) / (1 + far * 0.55);
      if (k > 0.012) q.push(m.x, m.y, m.z, (m.s * 3.2) / Math.sqrt(m.z), ...c, k);
    }
    this.dust.use(d, { uLens: LENS });
    q.draw();
    for (const f of this.falls) {
      if (f.t >= fallS(f)) continue;
      const y = f.from - 4.9 * f.t * f.t;
      const [x, py] = this.px(s, [f.x, y, f.z]);
      if (py < 0 || py > H) continue;
      this.drop.use(d, { uDrop: [x, py, 3 + 16 * f.t, 0], uCol: [...mix3(flame, [0.5, 0.6, 0.7], 0.4), 0.55 * all] });
      full(d.to, [x - 3, py - 24, 6, 48]);
    }
  }

  /** The daylight as it dies behind one, or comes. */
  private doDoor(d: Draw): void {
    const { s } = d;
    const { mouth: m } = this;
    if (!m.on) return;
    const { W, H } = s.geom;
    const v = [W * 0.56, H * 0.36, m.open, 0];
    d.blend('cut');
    this.cut.use(d, { uMouth: v });
    full(d.to);
    if (m.glare <= 0.002) return;
    d.blend('add');
    this.glow.use(d, { uMouth: v, uDay: [...m.color, m.glare] });
    full(d.to);
  }
}
/** Seconds from the roof to the water. */
const fallS = (f: Fall): number => Math.sqrt((f.from + 1.42) / 4.9);
