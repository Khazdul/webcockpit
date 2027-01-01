// Snow: some thousands of flakes, each with a depth of its own from near to far
// (its size, pace, light and how the wind takes it follow from that), falling as
// single things: a flake is drawn where it is, no picture is ever bent, so none
// swells or leaps. Each comes in over the window's upper edge, or for the far
// ones out of the clouds just under it, and is there until it is through; how
// thick it snows is asked once for each, when it comes in. So all of it begins
// from above and ends from above. It gathers on the panes' upper edges and
// clings to the docks' sides, slides off now and then, and falls off a pane
// that is moved.

import { type Draw, FALL, type Name, type Pass } from '../pass';
import { Bits } from '../bits';
import { Program, Quads, fill, gl, texture } from '../gl';
import { EVERY, Lately, PAST } from '../lately';
import { type Ledge, type Side, ledges, sides } from '../ledges';
import { type Rgb, type SkyState, mix3, times } from '../state';
import { clamp, lerp, sst } from '../../../../src/weather/worker/env';

/** One flake for so many px². */
const ROOM = 250;
/** The field they fall in, px, and by what it grows for a larger window: the window shows a part of it, so another size moves no flake. */
const [FIELD, MORE] = [[2720, 1600], [1360, 800]] as const;
/** The furthest are so many times as far off as the nearest; over 2: more of them the further off. */
const [FAR, CROWD] = [7.5, 2.2];
/** The nearest: its radius (px) and pace (px/s); no flake is slower than SLOWEST. */
const [RADIUS, PACE, SLOWEST] = [4.3, 72, 19];
/** Outside the window on each side, px: there they come and go unseen. */
const EDGE = 80;
/** The sways' phase comes again here (their paces are sixteenths: nothing jumps then). */
const TURNS = Math.PI * 32;
/** What of the wind it feels: a gust, px/s; and how slowly the light and the heavy flakes answer, s. */
const GUST = 36;
const [QUICK, HEAVY] = [0.9, 1.8];
/** So long it takes until the last of it has sunk out of the window, s. */
const ENDS = 13.5;

const FLAKE_V = `
layout(location=0) in vec4 aWhere;  // where in the window it begins (0 to 1), its pace (whole px/s), how far off (1: near)
layout(location=1) in vec4 aHow;    // what it has of the quick wind and of the slow (sixteenths), at which strength it is there, of its own
uniform vec4 uFall;                 // s fallen, the quick wind's way and the slow one's (px), the sways' phase
uniform sampler2D uPast;            // how thick it snowed so many moments ago
uniform vec4 uEnd;                  // what an age has added when the moments are asked, s (lately.ts); how far down it is over, for those older than so many s; how much is seen of all
uniform vec4 uField;                // the field, px; how much it is night, how thick the fog is
out vec2 q; flat out vec4 how; flat out vec4 own;
float past(float t) { t = clamp(t / ${EVERY}, 0.0, ${PAST - 2}.0); int i = int(t); return mix(texelFetch(uPast, ivec2(i, 0), 0).r, texelFetch(uPast, ivec2(i + 1, 0), 0).r, t - float(i)); }
void main() {
  float z = aWhere.w, near = 1.0 / z, me = aHow.w;
  vec2 all = uField.xy;
  float y = fract(aWhere.y + uFall.x * aWhere.z / all.y) * all.y - ${EDGE}.0;
  vec2 r = hash2(vec2(me * 977.0, 3.0)), r2 = hash2(vec2(me * 613.0, 11.0));
  float x = fract(aWhere.x + (uFall.y * aHow.x + uFall.z * aHow.y) / 16.0 / all.x) * all.x - ${EDGE}.0;
  // The far ones come out of the clouds, each at a height of its own.
  float deep = smoothstep(2.0, ${FAR.toFixed(1)}, z), from = deep * r.x * r.x * 0.24 * uSize.y - 20.0;
  float t = (y - from) / aWhere.z;
  float there = smoothstep(aHow.z, aHow.z + 0.05, past(max(t, 0.0) + uEnd.x) * 1.05) * mix(1.0, smoothstep(0.0, 0.10 * uSize.y, y - from), step(0.001, deep));
  // It is over from above too: that sinks past the slow ones, each a little sooner or later than its neighbour, so that it has no edge.
  if (t > uEnd.z) there *= smoothstep(-90.0, 90.0, y - uEnd.y - 220.0 * (r2.y - 0.5));
  // It sways in two times of its own, and the air it is in turns slowly, for its neighbours too.
  float s1 = floor(4.0 + r.y * 7.0) / 16.0, s2 = floor(10.0 + r2.x * 9.0) / 16.0, S = uFall.w;
  float wide = (6.0 + 17.0 * r2.y) * pow(near, 0.55);
  vec2 at = vec2(x, y);
  float sway = sin(S * s1 + r.x * 40.0);
  at += wide * vec2(sway + 0.35 * sin(S * s2 + r.y * 40.0), 0.30 * cos(S * s1 * 2.0 + r2.x * 40.0));
  at += pow(near, 0.5) * vec2(24.0 * sin(y * 0.0049 + x * 0.0017 + S * 0.1875) + 13.0 * sin(x * 0.0068 - y * 0.0031 - S * 0.25), 11.0 * sin(x * 0.0055 + y * 0.0021 + S * 0.25));
  float size = ${RADIUS.toFixed(1)} * near * (0.72 + 0.56 * r2.x), k = shown(at) * there * uEnd.w;
  // By night the fine ones are few, fainter where all is dark, and all are a little larger and softer: they would be stars. In fog the far ones are lost.
  float night = uField.z, fine = smoothstep(1.4, 3.2, z);
  size *= 1.0 + 0.28 * night;
  k *= (1.0 - night * fine * smoothstep(0.20, 0.30, r.y)) * (1.0 - night * 0.45 * smoothstep(0.40, 0.80, y / uSize.y)) * (1.0 - 0.75 * uField.w * smoothstep(1.5, 5.0, z));
  if (k < 0.004) { gl_Position = vec4(2.0, 2.0, 0.0, 1.0); return; }
  float a = me * 6.283 + sway * 0.45, box = size * 1.9 + 1.7 / uScale;
  q = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * box;
  how = vec4(size, k * mix(0.78, mix(0.44, 0.36, night), smoothstep(1.0, 6.0, z)), at);
  own = vec4(r, r2);
  vec2 v = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a));
  gl_Position = vec4((at + v) / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
const FLAKE = `
in vec2 q; flat in vec4 how; flat in vec4 own;
uniform vec3 uCol;
// A tuft of it, as soft as a pixel asks for and as bright in all however small.
float tuft(vec2 v, float s) { float w = s * s, m = w + 0.27 / (uScale * uScale); return w / m * exp(-dot(v, v) / m); }
void main() {
  // Never a disc: a crumpled bit of down, no two alike.
  float r = how.x, a = 0.8 * tuft(q, r * 0.56), turn = own.x * 6.283;
  for (int i = 0; i < 6; i++) {
    vec4 h = fract(own * (3.7 + float(i) * 5.3) + own.yzwx * 2.9);
    turn += 0.7 + 0.8 * h.x;
    a += (0.15 + 0.6 * h.y) * tuft(q - r * (0.35 + 0.65 * h.z) * vec2(cos(turn), 0.8 * sin(turn)), r * (0.16 + 0.20 * h.w));
  }
  a = (1.0 - exp(-1.7 * a)) * how.y;
  float d = length(how.zw - uLight.xy) / uSize.x;
  vec3 col = uCol * (1.0 + 0.5 * uLight.z * exp(-d * 3.0)) + vec3(0.7, 0.8, 1.0) * uFlash.z * 0.5;
  o = vec4(min(col, vec3(1.0)), 0.92) * a;
}`;

const PACK_V = `
layout(location=0) in vec4 aA;   // where a piece begins and ends
layout(location=1) in vec4 aB;   // outwards x, y; its height at either end
out vec3 q; out vec2 at;
void main() {
  vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  float hi = mix(aB.z, aB.w, k.x), top = max(aB.z, aB.w) + 1.5;
  at = mix(aA.xy, aA.zw, k.x) + aB.xy * (k.y * (top + 1.0) - 1.0);
  q = vec3(k.y * (top + 1.0) - 1.0, hi, abs(aB.x));
  gl_Position = vec4(at / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
const PACK = `
in vec3 q; in vec2 at;
uniform vec3 uCol, uUnder; uniform float uK;
void main() {
  float h = q.y - (noise(at * 0.021).r - 0.5) * min(q.y, 2.2) * 0.9;
  float a = sat((h - q.x) * uScale * 0.8 + 0.5) * smoothstep(0.15, 1.0, h) * smoothstep(-1.0, 0.0, q.x);
  if (a <= 0.0) discard;
  float up = sat(q.x / max(h, 1.0));
  vec3 c = mix(uUnder, uCol, max(smoothstep(0.0, 0.7, up), q.z)) * (0.93 + 0.14 * noise(at * 0.05).g);
  // A grain here and there that glitters.
  float s = hash(floor(at * uScale)); c += step(0.993, s) * (0.5 + 0.5 * sin(uTime * 2.0 + s * 9000.0)) * 0.35 * uCol;
  c += vec3(0.7, 0.8, 1.0) * uFlash.z * 0.3;
  // (On an upright edge only a dusting.)
  o = vec4(min(c, vec3(1.0)), 1.0) * a * uK * (1.0 - 0.5 * q.z);
}`;

/** How far the character is out in it (without the sky `out` is nothing, but it snows all the same). */
const outside = (s: SkyState): number => (s.cats.sky ? s.out : s.mix.outdoors);
/** Snow in the light there is: the air's colour, but by night paler than it and dimmer (it does not shine by itself). */
const white = ({ air, day }: SkyState): Rgb => {
  const grey = air[0] * 0.3 + air[1] * 0.55 + air[2] * 0.15;
  return times(mix3(air, [grey, grey, grey * 1.06], 0.5 * (1 - day)), 0.8 + 0.2 * day);
};
/** A height each so many px. */
const EACH = 7;
interface Pack {
  id: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  nx: number;
  ny: number;
  most: number;
  h: Float32Array;
  /** How high it goes here, a share of `most`. */
  to: Float32Array;
  next: number;
}

export class Snow implements Pass {
  readonly id = 'snow';
  private readonly prog = new Program('snow', FLAKE, FLAKE_V, ['uPast']);
  private readonly flakes = new Quads([4, 4], 1024);
  private field: readonly [number, number] = [0, 0];
  private readonly packP = new Program('snow that lies', PACK, PACK_V);
  private readonly quads = new Quads([4, 4], 512);
  private readonly bits = new Bits(900);
  /** How thick it snows at the upper edge now, 0 to 1, and at each moment before; the same for the card. */
  private much = 0;
  private readonly past = new Lately();
  private pastT: WebGLTexture | null = null;
  private told = false;
  /** s fallen; the winds' ways, px; the sways' phase. */
  private readonly fall = { t: 0, quick: 0, slow: 0, sway: 0 };
  private readonly wind = { quick: -12, slow: -12 };
  /** The last of it goes from under a clear sky: how far (0 to 1), and only what is older than so many s. */
  private readonly end = { k: 0, old: -1 };
  /** Nothing has been seen yet: it is in the middle of it, whatever it does. */
  private fresh = true;
  private packs: Pack[] = [];
  /** What lies: 1 as it falls, and it goes when it has stopped. */
  private lies = 0;
  private deep = 0;

  event(_s: SkyState, name: Name): void {
    if (name === 'jump') this.fresh = true;
  }
  /** The flakes of the field that this window needs: the same for the same field. */
  private make(W: number, H: number): void {
    const [w, h] = [W, H].map((v, i) => FIELD[i]! + MORE[i]! * Math.max(0, Math.ceil((v + 2 * EDGE - FIELD[i]!) / MORE[i]!))) as [number, number];
    if (this.field[0] === w && this.field[1] === h) return;
    this.field = [w, h];
    this.flakes.clear();
    const all = Math.round((w * h) / ROOM);
    let seed = 90210;
    const r = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < all; i++) {
      const z = (1 + r() * (FAR ** CROWD - 1)) ** (1 / CROWD);
      const pace = Math.max(SLOWEST, Math.round((PACE / z ** 0.72) * (0.86 + 0.3 * r())));
      // (The light ones follow a gust at once, the heavy ones late: they part, and meet again.)
      const wind = (16 * (0.8 + 0.4 * r())) / z ** 0.6;
      const quick = Math.round(wind * r());
      // (The near ones come ahead of the others.)
      this.flakes.push(r(), r(), pace, z, quick, Math.round(wind) - quick, (i / all) * lerp(0.3, 1, sst(1.6, 3, z)), r());
    }
  }

  lay(s: SkyState): void {
    const { W, H } = s.geom;
    this.make(W, H);
    const was = new Map(this.packs.map((p) => [p.id, p]));
    const make = (id: string, x0: number, y0: number, x1: number, y1: number, nx: number, ny: number, most: number): Pack => {
      const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / EACH) + 1);
      const old = was.get(id);
      const h = new Float32Array(n);
      const to = new Float32Array(n);
      const seed = [...id].reduce((a, c) => Math.imul(a, 31) + c.charCodeAt(0), 7) % 997;
      for (let i = 0; i < n; i++) {
        // Heaped a little here and there, and sloping to the ends.
        const w = Math.sin(i * 0.23 + seed) * 0.5 + Math.sin(i * 0.071 + seed * 2.3) * 0.7 + Math.sin(i * 0.61 + seed * 1.7) * 0.18;
        // (On an upright edge it holds on only here and there.)
        to[i] = (ny ? clamp(0.72 + 0.26 * w, 0.2, 1.15) : clamp(0.15 + 0.75 * w, 0, 1)) * Math.min(1, (0.35 + Math.min(i, n - 1 - i)) / 3.2);
        if (old) h[i] = old.h[Math.min(old.h.length - 1, Math.round((i / (n - 1)) * (old.h.length - 1)))]!;
      }
      const p: Pack = { id, x0, y0, x1, y1, nx, ny, most, h, to, next: 12 + s.random() * 30 };
      // A pane that is moved throws it off.
      if (old && Math.hypot(old.x0 - x0, old.y0 - y0) > 1.5) this.slide(s, p, 0, n, 0.25);
      return p;
    };
    this.packs = [
      ...ledges(s.rims).map((e: Ledge) => make(e.id, e.x0, e.y, e.x1, e.y, 0, -1, 9)),
      ...sides(s.rims).map((e: Side) => make(`side ${e.id}`, e.x, e.y0, e.x, e.y1, e.out, 0, 3.4)),
    ];
  }

  /** The snow between two places of a ledge goes, but for a share `left`, in lumps and dust. */
  private slide(s: SkyState, p: Pack, from: number, to: number, left: number): void {
    for (let i = from; i < to; i++) {
      const h = p.h[i]! * (1 - left);
      p.h[i] = p.h[i]! * left;
      if (h < 0.8) continue;
      const u = i / (p.h.length - 1);
      const [x, y] = [p.x0 + (p.x1 - p.x0) * u + p.nx * 2, p.y0 + (p.y1 - p.y0) * u + p.ny * h * 0.5];
      const lumps = Math.min(4, Math.round(h / 1.7));
      for (let k = 0; k < lumps; k++) this.bits.add({ x: x + (s.random() - 0.5) * EACH, y: y + s.random() * 3, vx: (s.random() - 0.5) * 34 + p.nx * 14, vy: -14 + 70 * s.random() ** 2, r: 0.9 + h * 0.3 * s.random() ** 2, long: 0.004, life: 0.7 + 0.7 * s.random(), a: 0.95, weight: 190 + 260 * s.random(), drag: 0.4 + 2.6 * s.random() });
      for (let k = 0; k < 3; k++) this.bits.add({ x: x + (s.random() - 0.5) * EACH * 2, y, vx: (s.random() - 0.5) * 60, vy: -12 + 60 * s.random(), r: 0.5 + 1.1 * s.random(), life: 1.2 + 1.9 * s.random(), a: 0.5, weight: 20 + 60 * s.random(), drag: 1.4 });
    }
  }

  step(s: SkyState, dt: number): void {
    const to = s.mix.snow;
    const { fall, wind, end } = this;
    // Few at first, then thicker. (`mix` has waited for the cover already: `state.ts`.)
    this.much += (to - this.much) * (1 - Math.exp(-dt / (to > this.much ? 1.5 : 1.8)));
    if (this.much < 0.003 && to === 0) this.much = 0;
    if (this.past.step(dt, this.much)) this.told = false;
    // Where nobody saw it begin (a start, a door) it has snowed for long.
    if (this.fresh || outside(s) < 0.02) {
      this.fresh = false;
      this.much = s.settled.weather === '*' && s.cats.precipitation ? 1 : 0;
      this.past.kept.fill(this.much);
      this.told = false;
      [end.k, end.old] = [0, -1];
    }
    // It has stopped: that sinks down through the window as the cover goes, before the sky is blue. What begins to fall after that is not of it.
    const snows = s.settled.weather === '*';
    if (end.old >= 0) {
      end.k += dt / ENDS;
      if (snows || end.old > 0) end.old += dt;
      if (end.k >= 1) {
        this.past.forget(end.old);
        this.told = false;
        [end.k, end.old] = [0, -1];
      }
    } else if (!snows && s.settled.weather !== null && this.falling(s)) end.old = 0;
    // (Each has fallen so many whole fields when the time comes again: whole paces.)
    fall.t = (fall.t + dt) % this.field[1];
    fall.sway = (fall.sway + dt) % TURNS;
    // A breeze that wanders, now and then none; a gust leans it and lets it go.
    const blows = -13 - 11 * Math.sin(s.T * 0.071) - 6 * Math.sin(s.T * 0.19 + 1) - GUST * s.wind.gust;
    wind.quick += (blows - wind.quick) * (1 - Math.exp(-dt / QUICK));
    wind.slow += (blows - wind.slow) * (1 - Math.exp(-dt / HEAVY));
    const round = 16 * this.field[0];
    fall.quick = (fall.quick + wind.quick * dt + round) % round;
    fall.slow = (fall.slow + wind.slow * dt + round) % round;
    this.deep = to > 0.5 ? Math.min(1, this.deep + dt / 150) : Math.max(0, this.deep - dt / 60);
    this.lies = to > 0.4 ? Math.min(1, this.lies + dt / 6) : Math.max(0, this.lies - dt / 11);
    for (const p of this.packs) {
      // Quick at first (it is white after a few seconds), then slower and slower.
      // (And not before the first ones are down there.)
      const high = p.most * (0.26 + 0.74 * this.deep) * sst(0, 0.3, to > 0.4 ? this.past.at(Math.max(0, p.y0) / 60) : 0);
      for (let i = 0; i < p.h.length; i++) {
        const want = high * p.to[i]!;
        const h = p.h[i]!;
        p.h[i] = this.lies === 0 ? 0 : h + (want - h) * (1 - Math.exp(-dt / (want > h ? 7 : 5)));
      }
      if (p.ny && to > 0.5 && (p.next -= dt * (1 + 2 * s.wind.gust)) < 0) {
        p.next = 16 + 34 * s.random();
        const n = p.h.length;
        const len = Math.min(n, 5 + Math.floor(s.random() * 12));
        const from = Math.floor(s.random() * (n - len));
        if (p.h[from + (len >> 1)]! > 3.2) this.slide(s, p, from, from + len, 0.12);
      }
    }
    this.bits.step(dt, s.wind.v * 0.4);
  }
  /** Some of it is still in the air. */
  private falling(s: SkyState): boolean {
    const n = Math.min(PAST, Math.ceil((s.geom.H + 2 * EDGE) / SLOWEST / EVERY) + 2);
    return this.much > 0 || this.past.kept.subarray(0, n).some((v) => v > 0);
  }
  wants(s: SkyState): number {
    return this.bits.all.length || this.falling(s) ? FALL : this.lies > 0 ? 12 : 0;
  }

  back(d: Draw): void {
    const { s } = d;
    if (!this.falling(s)) return;
    const { fall, end, flakes } = this;
    this.pastT ??= texture(PAST, 1, { near: true });
    if (!this.told) {
      this.told = true;
      gl().bindTexture(gl().TEXTURE_2D, this.pastT);
      fill(PAST, 1, Uint8Array.from({ length: PAST * 4 }, (_, i) => Math.round(this.past.kept[i >> 2]! * 255)));
    }
    this.prog.use(d, {
      uFall: [fall.t, fall.quick, fall.slow, fall.sway], uField: [...this.field, 1 - s.day, s.mix.fog],
      uEnd: [this.past.lead, lerp(-220, s.geom.H + 220, end.k ** 1.5), end.old < 0 ? 1e4 : end.old, outside(s)],
      uCol: mix3(white(s), [0.94, 0.97, 1], 0.45 * s.day),
    }, [this.pastT]);
    flakes.draw();
  }
  front(d: Draw): boolean {
    const { s } = d;
    if (this.lies <= 0 && !this.bits.all.length) return false;
    const { W } = s.geom;
    const col = mix3(times(white(s), 0.72 + 0.2 * s.day), [0.88, 0.92, 0.97], 0.7 * s.day);
    this.quads.clear();
    for (const p of this.packs) {
      const n = p.h.length - 1;
      for (let i = 0; i < n; i++) {
        const [a, b] = [p.h[i]!, p.h[i + 1]!];
        if (a + b < 0.3) continue;
        const [u, v] = [i / n, (i + 1) / n];
        const x = p.x0 + (p.x1 - p.x0) * u;
        // (The band on the left stays the page.)
        const k = s.bandK(x);
        if (k < 0.05) continue;
        this.quads.push(x, p.y0 + (p.y1 - p.y0) * u, p.x0 + (p.x1 - p.x0) * v, p.y0 + (p.y1 - p.y0) * v, p.nx, p.ny, a * k, b * k);
      }
    }
    this.packP.use(d, { uCol: col, uUnder: times([col[0] * 0.74, col[1] * 0.8, col[2] * 0.88], 1), uK: this.lies * 0.94 });
    this.quads.draw();
    this.bits.draw(d, col, 0.85, s.bandK);
    return true;
  }
}
