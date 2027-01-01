// The shadows of what stands, by the sun or the moon: the land seen from there, as depths, in two sheets that stand quite still.
// The sun turns all the time, and a sheet for every place of it lets every edge swim back and forth over the sheet's dots. So
// the shadows' sun goes in small steps: one sheet for the last, one for the next, and the picture goes over from the one to the
// other as evenly as the sun goes. A step moves an edge by less than it is soft, so one never sees two edges, nor any go back.
// The dots lie fast on the land, however the view goes. Nothing sways here: crowns do, their shadows do not.

import { type GL, type Program } from '../gl';
import { FADES } from './dusk/sight';

/** Seconds a sheet is kept while the view moves, though it no longer holds all of it. */
const KEEP = 0.15;
/** A step of the sun moves the end of a shadow three rooms long by so many of the picture's dots; and it is at least and at most so large, radians. */
const STEP = 2.5, LEAST = 0.004, MOST = 0.024;
/** What is further away than so many steps is another hour altogether: it is gone over to in so many seconds. */
const FAR = 2.5, OVER = 3;
/** A sheet's dots are never smaller, rooms: the edges are soft near by. */
const DOT = 0.016;
/** Each size of a sheet is so much larger than the next. */
const SIZES = 1.25;
/** The sun goes from the one height to the other, radians (light.ts); its shadows from `LOW`. */
const LOW0 = (11 * Math.PI) / 180, LOW = (23 * Math.PI) / 180, HIGH = (45 * Math.PI) / 180;
/** So much of the sun a shadow takes at the most. */
const DEPTH = 0.86;

export const SHADOW_GLSL = /* glsl */ `
uniform highp sampler2DShadow uShadow, uShadow2;
uniform mat4 uSun, uSun2;
uniform vec2 uDots; // a dot of each sheet, in rooms
uniform float uStep; // how far it has gone from the one to the other
uniform float uCast; // how much of a shadow there is light enough to throw ("casts")
float sheet(highp sampler2DShadow from, vec4 s) {
  vec3 q = s.xyz * 0.5 + 0.5;
  if (any(lessThan(q.xy, vec2(0.0))) || any(greaterThan(q.xy, vec2(1.0)))) return 1.0;
  q.z -= 0.0006;
  vec2 e = 1.0 / vec2(textureSize(from, 0));
#if TAPS > 4
  // (Sixteen or nine looks, a square a little turned, so that a straight edge has as many shades as there are looks.)
  const int N = TAPS > 9 ? 4 : 3;
  float all = 0.0;
  for (int i = 0; i < N * N; i++) {
    vec2 o = (vec2(float(i % N), float(i / N)) - 0.5 * float(N - 1)) * (TAPS > 9 ? 1.5 : 1.2);
    all += texture(from, q + vec3((o + o.yx * vec2(-0.3, 0.3)) * e, 0.0));
  }
  return all / float(N * N);
#else
  // (Three looks in a ring: there are two sheets to look into, and an edge between them is softer than in one.)
  e *= 1.3;
  return (texture(from, q + vec3(-0.97 * e.x, -0.26 * e.y, 0.0)) + texture(from, q + vec3(0.71 * e.x, -0.71 * e.y, 0.0))
    + texture(from, q + vec3(0.26 * e.x, 0.97 * e.y, 0.0))) / 3.0;
#endif
}
float sunAt(vec3 p, vec3 n) {
  if (uCast <= 0.0) return 1.0;
  float s = 0.0;
  if (uStep < 1.0) s += (1.0 - uStep) * sheet(uShadow, uSun * vec4(p + n * (0.02 + uDots.x * 1.5), 1.0));
  if (uStep > 0.0) s += uStep * sheet(uShadow2, uSun2 * vec4(p + n * (0.02 + uDots.y * 1.5), 1.0));
  return mix(1.0, s, ${DEPTH} * uCast);
}
`;

type V3 = readonly [number, number, number];
/** A night without a moon throws no shadows, and is not asked for any (six looks into the sheets for every dot of the picture); they come softly as the moon grows. `sun`: its light. */
export const casts = (sun: V3): number => {
  const t = Math.min(1, Math.max(0, (Math.max(...sun) - 0.18) / 0.14));
  return t * t * (3 - 2 * t);
};

export interface Box {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

const angle = (a: V3, b: V3): number => Math.acos(Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));

/** Where the shadows' sun stands: it turns half as far as the sun or the moon that gives the light, about a place west of south, as on a painted map: so shadows are seen beside what throws them, not behind it. Never quite low, or all shadows would run. */
export function shadowSun(d: V3): V3 {
  const az = Math.atan2(d[0], -d[1]) * 0.42 - 0.62, z = Math.sin(LOW + (Math.asin(Math.min(1, d[2])) - LOW0) * ((HIGH - LOW) / (HIGH - LOW0)));
  const flat = Math.sqrt(1 - z * z);
  return [Math.sin(az) * flat, -Math.cos(az) * flat, z];
}

/** One sheet: which way the light comes, and what lies where. */
class Sheet {
  readonly tex: WebGLTexture;
  readonly matrix = new Float32Array(16);
  private readonly fbo: WebGLFramebuffer;
  private readonly leaning = new Float32Array(16);
  dir: V3 = [0, 0, 1];
  dot = DOT;
  /** The land stood up so many times when it was drawn. */
  up = 1;
  drawn = false;
  /** The house that is open in it (-1: none). */
  open = -1;
  constructor(private readonly gl: GL, readonly dots: number) {
    this.tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, dots, dots, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.tex, 0);
    gl.drawBuffers([gl.NONE]);
  }
  /** `matrix` for a land that stands up `up` times: the sheet may be of one that stood a little lower or higher. */
  for(up: number): Float32Array {
    this.leaning.set(this.matrix);
    for (let i = 8; i < 12; i++) this.leaning[i]! *= this.up / up;
    return this.leaning;
  }
  /** Lays it over `box` and binds it to be drawn. */
  lay(box: Box, top: number, up: number): void {
    lay(this.matrix, this, box, top);
    this.up = up;
    this.drawn = true;
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, this.dots, this.dots);
    gl.clear(gl.DEPTH_BUFFER_BIT);
  }
  dispose(): void {
    this.gl.deleteTexture(this.tex);
    this.gl.deleteFramebuffer(this.fbo);
  }
}

/** The sheet over a box of the land. Only a few sizes, and its dots at whole numbers from the land's own middle: however the box goes, they fall on the same places. */
export function lay(m: Float32Array, s: { dir: V3; readonly dots: number; dot: number }, box: Box, top: number): void {
  const { dir } = s;
  // The sheet lies flat on the land and everything is pushed down on it along the light. (Turned to face the light its dots would turn
  // with it, and fall on other places of an edge at each step: an edge then goes back a little now and then.)
  const u = [1, 0, -dir[0] / dir[2]];
  const v = [0, 1, -dir[1] / dir[2]];
  const lim = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
  const axes = [u, v, [0, 0, -1]];
  for (const x of [box.minX, box.maxX]) for (const y of [box.minY, box.maxY]) for (const z of [-1, top]) axes.forEach((a, i) => {
    const p = x * a[0]! + y * a[1]! + z * a[2]!;
    [lim[i * 2], lim[i * 2 + 1]] = [Math.min(lim[i * 2]!, p), Math.max(lim[i * 2 + 1]!, p)];
  });
  const sized = (need: number, least: number): number => least * SIZES ** Math.max(0, Math.ceil(Math.log(need / least) / Math.log(SIZES) - 1e-9));
  const wide = sized(Math.max(lim[1]! - lim[0]!, lim[3]! - lim[2]!) * (1 + 4 / s.dots), DOT * s.dots);
  s.dot = wide / s.dots;
  axes.forEach((a, i) => {
    const size = i < 2 ? wide : sized(lim[5]! - lim[4]! + 2, 16), dot = i < 2 ? s.dot : 1;
    const mid = Math.round((lim[i * 2]! + lim[i * 2 + 1]!) / 2 / dot) * dot;
    for (let k = 0; k < 3; k++) m[k * 4 + i] = (2 * a[k]!) / size;
    m[12 + i] = (-2 * mid) / size;
    m[i * 4 + 3] = 0;
  });
  m[15] = 1;
}

/** How the shadows' sun goes: from the one place to the other, and which sheet must be drawn. Pure but for the sheets' `dir`. */
export class Steps {
  /** 0: the first sheet alone .. 1: the second alone. */
  gone = 1;
  private size = LEAST;
  private last = 0;
  private fresh = true;
  /** It goes over for another reason than the sun, and soon: a roof is gone. */
  hurries = false;
  /** `a`, `b`: whence the light came in either sheet; true: the second is the first now, and the second is to be of `dir`. `px`: dots of the picture to a room. */
  step(a: V3, b: V3, dir: V3, now: number, px: number, still: boolean): 'keep' | 'on' | 'anew' {
    const dt = Math.min(0.5, Math.max(0, now - this.last));
    this.last = now;
    if (this.fresh || still) {
      this.fresh = this.hurries = false;
      this.gone = 1;
      return angle(b, dir) > 1e-7 ? 'anew' : 'keep';
    }
    if (this.hurries) {
      this.gone = Math.min(1, this.gone + dt / FADES);
      this.hurries = this.gone < 1;
      return 'keep';
    }
    // (Nothing goes back, and what is an hour away not in a leap.)
    const to = angle(a, b) > FAR * this.size || angle(b, dir) > FAR * this.size ? 1 : Math.min(1, angle(b, dir) / this.size);
    this.gone = Math.max(this.gone, Math.min(to, this.gone + dt / OVER));
    if (this.gone < 1 || angle(b, dir) < 1e-5) return 'keep';
    this.gone = 0;
    this.size = Math.min(MOST, Math.max(LEAST, STEP / (3 * px)));
    return 'on';
  }
  /** The second sheet is of another land now; `back`: of the one before, and the two have changed places. */
  hurry(back: boolean): void {
    this.gone = back ? 1 - this.gone : 0;
    this.hurries = true;
  }
  /** The next light is another one: nothing lies between. */
  anew(): void {
    this.fresh = true;
  }
}

/** The sheets of a context, for all lands in it: only one is drawn at a time, and they are large. `of`: whose land lies in them now. */
interface Shared { sheets: [Sheet, Sheet]; dots: number; users: number; of: Sun | null }
const SHARED = new WeakMap<GL, Shared[]>();

export class Sun {
  private readonly steps = new Steps();
  private readonly shared: Shared;
  private sheets: [Sheet, Sheet];
  /** Sheets drawn so far. */
  laid = 0;
  private has: (Box & { key: string; up: number; at: number; wide: number }) | null = null;
  box: Box = { minX: 0, maxX: 0, minY: 0, maxY: 0 };

  /** `sheet`: dots each way. */
  constructor(gl: GL, sheet: number) {
    const dots = Math.min(sheet, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number);
    const all = SHARED.get(gl) ?? [];
    SHARED.set(gl, all);
    let s = all.find((q) => q.dots === dots && q.users > 0);
    if (!s) all.push((s = { sheets: [new Sheet(gl, dots), new Sheet(gl, dots)], dots, users: 0, of: null }));
    s.users++;
    this.shared = s;
    this.sheets = [...s.sheets];
  }

  /**
   * The shadow is to cover `b`, of a land that stands up `up` times; which sheets are to be drawn anew, each after its `lay`.
   * `open`: the house whose roof throws none; its shadow fades as it does. `dark`: there is no light to throw a shadow just now. `moving`: then one is kept a while that is only a little wrong, and a new
   * one is for a larger part. `px`: dots of the picture to a room.
   */
  begin(b: Box, light: V3, dark: boolean, open: number, key: string, up: number, moving: boolean, now: number, px: number, still: boolean): Sheet[] {
    if (dark) return this.steps.anew(), [];
    // (Another land has been drawn in them meanwhile.)
    if (this.shared.of !== this) {
      this.shared.of = this;
      this.has = null;
      this.steps.anew();
      for (const s of this.sheets) s.drawn = false;
    }
    const dir = shadowSun(light);
    const [one, two] = this.sheets;
    const go = this.steps.step(one.dir, two.dir, dir, now, px, still);
    if (go === 'on') this.sheets = [two, one];
    if (go !== 'keep') Object.assign(this.sheets[1], { dir: [...dir], drawn: false });
    const [from, to] = this.sheets;
    if (go === 'anew' || still) {
      if (to.open !== open) Object.assign(to, { open, drawn: false });
    } else if (to.open !== open) {
      const back = this.steps.hurries && from.open === open;
      // (It goes from the one that is seen most.)
      if (back || (go === 'keep' && this.steps.gone >= 0.5)) this.sheets = [to, from];
      this.steps.hurry(back);
      if (!back) Object.assign(this.sheets[1], { dir: [...dir], open, drawn: false });
    }
    const o = this.has;
    const late = moving && o && now - o.at < KEEP;
    const same = o && ((o.key === key && Math.abs(o.up - up) < 0.005) || late);
    // (Nor is one kept that was made for so much more of the land that its dots are too large here.)
    const wide = Math.max(b.maxX - b.minX, b.maxY - b.minY);
    const holds = o && (late || (o.wide <= wide * (moving ? 2 : 1.6) && b.minX >= o.minX && b.maxX <= o.maxX && b.minY >= o.minY && b.maxY <= o.maxY));
    if (!same || !holds) {
      if (!holds) {
        const grow = (moving ? 0.3 : 0.16) * wide;
        this.box = { minX: b.minX - grow, maxX: b.maxX + grow, minY: b.minY - grow, maxY: b.maxY + grow };
      }
      const { box } = this;
      this.has = { ...box, key, up, at: now, wide: Math.max(box.maxX - box.minX, box.maxY - box.minY) };
      for (const s of this.sheets) s.drawn = false;
    }
    // (One that is not seen just now waits.)
    const anew = this.sheets.filter((s, i) => !s.drawn && (i ? this.steps.gone > 0 || go === 'on' || this.steps.hurries : this.steps.gone < 1));
    this.laid += anew.length;
    return anew;
  }
  /** Gives a program the shadows, for a land that stands up `up` times; `cast`: `casts`. */
  give(p: Program, up: number, cast: number): Program {
    const [one, two] = this.sheets;
    return p.mat4('uSun', one.for(up)).mat4('uSun2', two.for(up)).set('uDots', one.dot, two.dot).set('uStep', this.steps.gone).set('uCast', cast).tex('uShadow', 1, one.tex).tex('uShadow2', 15, two.tex);
  }
  dispose(): void {
    if (this.shared.of === this) this.shared.of = null;
    if (--this.shared.users === 0) for (const s of this.shared.sheets) s.dispose();
  }
}
