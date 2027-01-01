// What every pass of the sky draws with (notes/lab/ground-sky.md): programs with
// the shared head (glsl.ts), pictures to draw in, quads by the hundred. The
// context is the weather's thread's own (app/src/sky.rs); core/gl-canvas.ts
// draws the balloons and the start page in the same one, so nothing here
// trusts what is bound from one frame to the next.

import { FRAG, HEAD, type UNIFORMS } from './glsl';

declare const mapGl: WebGL2RenderingContext;
export const gl = (): WebGL2RenderingContext => mapGl;

/** (Aside: a program built beside this thread. Whoever builds it lets it go too: it may be at it still.) */
type Kind = 'Texture' | 'Framebuffer' | 'Program' | 'Aside' | 'Shader' | 'Buffer' | 'VertexArray';
/**
 * All that one engine has on the card, and what it still waits for (`Later`). The app's GL gives plain numbers, that nobody
 * collects: what is not deleted stays there for as long as the program runs. Everything here is made for the engine whose turn it is (`use`).
 */
export class Kept {
  private readonly things: Readonly<Record<Kind, Set<unknown>>> = { Texture: new Set(), Framebuffer: new Set(), Program: new Set(), Aside: new Set(), Shader: new Set(), Buffer: new Set(), VertexArray: new Set() };
  readonly waiting: Later<unknown>[] = [];
  /** Where a program is drafted (`later`), and what a whole target is drawn with (`full`). */
  dark: Target | null = null;
  none: WebGLVertexArrayObject | null = null;

  use(): void {
    kept = this;
  }
  add<T>(kind: Kind, thing: T): T {
    this.things[kind].add(thing);
    return thing;
  }
  /** (Once, and only what is its own: the number may be another's by now.) */
  drop(kind: Kind, thing: unknown): void {
    if (!this.things[kind].delete(thing)) return;
    if (kind === 'Aside') (gl() as unknown as Aside).drop!(thing as WebGLProgram);
    else (gl()[`delete${kind}`] as (t: unknown) => void).call(gl(), thing);
  }
  /** The engine is gone. */
  free(): void {
    this.waiting.length = 0;
    this.dark = this.none = null;
    for (const kind of Object.keys(this.things) as Kind[]) for (const t of [...this.things[kind]]) this.drop(kind, t);
  }
}
let kept = new Kept();
/** For what is made without the help of this file: `made('Texture', g.createTexture()!)`. */
export const made = <T>(kind: Kind, thing: T): T => kept.add(kind, thing);
export const gone = (kind: Kind, thing: unknown): void => kept.drop(kind, thing);

/** A picture to draw in, premultiplied, its top row first. */
export interface Target {
  tex: WebGLTexture;
  fbo: WebGLFramebuffer;
  w: number;
  h: number;
  /** Its px a logical px. */
  k: number;
  /** Only this part of it is of use: x, y, width, height, logical px (`full`). */
  only?: readonly [number, number, number, number];
}

export function texture(w: number, h: number, o: { data?: Uint8Array | null; near?: boolean; repeat?: boolean; format?: 'rgba' | 'r' } = {}): WebGLTexture {
  const g = gl();
  const t = made('Texture', g.createTexture()!);
  g.activeTexture(g.TEXTURE0);
  g.bindTexture(g.TEXTURE_2D, t);
  fill(w, h, o.data ?? null, o.format);
  const [f, wrap] = [o.near ? g.NEAREST : g.LINEAR, o.repeat ? g.REPEAT : g.CLAMP_TO_EDGE];
  for (const [k, v] of [[g.TEXTURE_MIN_FILTER, f], [g.TEXTURE_MAG_FILTER, f], [g.TEXTURE_WRAP_S, wrap], [g.TEXTURE_WRAP_T, wrap]] as const) g.texParameteri(g.TEXTURE_2D, k, v);
  return t;
}
/** New rows for the texture that is bound. */
export function fill(w: number, h: number, data: Uint8Array | null, format: 'rgba' | 'r' = 'rgba'): void {
  const g = gl();
  g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
  if (format === 'r') g.texImage2D(g.TEXTURE_2D, 0, g.R8, w, h, 0, g.RED, g.UNSIGNED_BYTE, data);
  else g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, data);
}

export function target(w: number, h: number, k: number, repeat = false): Target {
  const g = gl();
  [w, h] = [Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h))];
  const tex = texture(w, h, { repeat });
  const fbo = made('Framebuffer', g.createFramebuffer()!);
  g.bindFramebuffer(g.FRAMEBUFFER, fbo);
  g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, tex, 0);
  return { tex, fbo, w, h, k };
}
export function free(t: Target | null): void {
  if (!t) return;
  gone('Framebuffer', t.fbo);
  gone('Texture', t.tex);
}

/** `times`: what is there is let through by the colour (never lighter), and covered by the alpha. */
export type Blend = 'over' | 'add' | 'cut' | 'under' | 'none' | 'max' | 'times';
export function blend(b: Blend): void {
  const g = gl();
  if (b === 'none') return void g.disable(g.BLEND);
  g.enable(g.BLEND);
  g.blendEquation(b === 'max' ? g.MAX : g.FUNC_ADD);
  if (b === 'times') return void g.blendFuncSeparate(g.ZERO, g.SRC_COLOR, g.ONE, g.ONE_MINUS_SRC_ALPHA);
  const [s, d] = b === 'over' ? [g.ONE, g.ONE_MINUS_SRC_ALPHA] : b === 'cut' ? [g.ZERO, g.ONE_MINUS_SRC_ALPHA] : b === 'under' ? [g.ONE_MINUS_DST_ALPHA, g.ONE] : [g.ONE, g.ONE];
  g.blendFuncSeparate(s, d, s, d);
}

export type Value = number | readonly number[] | Float32Array;

/** So long a program is asked for without waiting, ms. */
const LONGEST_MS = 60_000;
/** The app's way to ask whether a program is linked without waiting for it (core/gl-shim.js); a browser has none, and waits. */
const linking = (p: WebGLProgram): boolean => (gl() as unknown as { linking?(p: WebGLProgram): boolean }).linking?.(p) ?? false;
/** Built programs from the start before (app/src/sky.rs `Built`): `kept` puts one in and says whether the driver took it, `keep` has this one written by and by, `toKeep` is
 *  said before it is linked. With ANGLE only; without, and in a browser, each is built. */
interface Keeping {
  kept?(p: WebGLProgram, vert: string, frag: string): boolean;
  toKeep?(p: WebGLProgram): void;
  keep?(p: WebGLProgram, vert: string, frag: string, ms: number): void;
}

/** Where the app builds programs beside this thread (app/src/map.rs `Builder`): one that is asked for, and how it went: null while it goes on, or what is wrong with it. */
interface Aside {
  build?(vert: string, frag: string): WebGLProgram;
  built?(p: WebGLProgram, wait: boolean): string | null;
  /** It goes, built or not. */
  drop?(p: WebGLProgram): void;
}

/** A program made in three steps and more, so that a picture can come between them. `patient`: the driver is not waited for (Direct3D's
 *  compiler takes seconds for some, and the sky stood still meanwhile): it says `true` each time it is not done. */
export function* build(name: string, frag: string, vert?: string, patient = false): Generator<true | void, WebGLProgram> {
  const g = gl();
  const FULL = 'void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }';
  const [vs, fs] = [`${HEAD}${vert ?? FULL}`, `${HEAD}${FRAG}${frag}`];
  const aside = g as unknown as Aside;
  if (patient && aside.build) {
    // (To link one of a zone's took Mesa up to 0.6 s on this thread, and the rain hung in the air.
    // What is kept is taken there first, and what is built kept: `builds` in map.rs.)
    const p = made('Aside', aside.build(vs, fs));
    for (;;) {
      const why = aside.built!(p, false);
      if (why) throw new Error(`sky2 ${name}: ${why}`);
      if (why === '') return p;
      yield true;
    }
  }
  const p = made('Program', g.createProgram()!);
  const keeping = g as unknown as Keeping, begun = Date.now();
  const shaders: WebGLShader[] = [];
  if (keeping.kept?.(p, vs, fs) === true) return p;
  for (const [kind, src] of [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]] as const) {
    const s = made('Shader', g.createShader(kind)!);
    shaders.push(s);
    g.shaderSource(s, src);
    g.compileShader(s);
    if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(`sky2 ${name}: ${g.getShaderInfoLog(s)}`);
    g.attachShader(p, s);
    yield;
  }
  keeping.toKeep?.(p);
  g.linkProgram(p);
  // (Some driver may never say that it is done: then it is waited for after all.)
  for (const since = Date.now(); patient && linking(p) && Date.now() - since < LONGEST_MS; ) yield true;
  if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(`sky2 ${name}: ${g.getProgramInfoLog(p)}`);
  keeping.keep?.(p, vs, fs, Date.now() - begun);
  for (const s of shaders) gone('Shader', s);
  return p;
}
function atOnce<T>(work: Generator<true | void, T>): T {
  for (;;) {
    const r = work.next();
    if (r.done) return r.value;
  }
}

/**
 * What takes long to make and is seldom wanted: made a little at a time while the sky is quiet
 * (engine.ts calls `prepare`), so that no picture waits for it. Until then `get` gives null and it is not drawn.
 */
export class Later<T = Program> {
  private made: T | null = null;
  private wrong: unknown = null;
  constructor(private readonly work: Generator<true | void, T>) {
    kept.waiting.push(this as Later<unknown>);
  }
  /** One step of it; true: there is no more to do; null: the driver is not done with it. */
  step(): boolean | null {
    try {
      const r = this.work.next();
      if (r.done) this.made = r.value;
      return r.done ? true : r.value ? null : false;
    } catch (e) {
      this.wrong = e;
      return true;
    }
  }
  get(): T | null {
    if (this.wrong) throw this.wrong;
    return this.made;
  }
  /** It could not be made: said once in the log, for who does without it. */
  get failed(): boolean {
    if (this.wrong && !this.told) console.error('sky:', this.wrong instanceof Error ? this.wrong.message : this.wrong);
    return (this.told = !!this.wrong);
  }
  private told = false;
}
/** A program for later. */
export const later = (name: string, frag: string, vert?: string, textures: readonly string[] = []): Later =>
  new Later((function* (): Generator<true | void, Program> {
    const p = new Program(name, frag, vert, textures, yield* build(name, frag, vert, true));
    yield;
    // (Used once where nobody sees it: the driver makes its last part when it is first drawn with.)
    const g = gl();
    const dark = (kept.dark ??= target(2, 2, 1));
    g.bindTexture(g.TEXTURE_2D, null);
    g.bindFramebuffer(g.FRAMEBUFFER, dark.fbo);
    g.viewport(0, 0, 2, 2);
    p.draft();
    blend('over');
    full(dark);
    return p;
  })());
/** Works for about `ms` (one step at the least) on what is to be ready later. */
export function prepare(now: () => number, ms: number): void {
  const until = now() + ms, { waiting } = kept;
  while (waiting.length) {
    const done = waiting[0]!.step();
    if (done) waiting.shift();
    if (done === null || now() >= until) return;
  }
}
/** All of it is there. */
export const prepared = (): boolean => !kept.waiting.length;
/** Nothing that waits is made any more. */
export const forget = (): void => void (kept.waiting.length = 0);

/** A program: its fragment shader has glsl.ts's head, and `vert` too when it is given; without one it covers the whole target. */
export class Program {
  private readonly p: WebGLProgram;
  private readonly at = new Map<string, WebGLUniformLocation | null>();
  /** `Frame.no` the shared values were given for, and the target's scale. */
  private given = '';

  constructor(readonly name: string, frag: string, vert?: string, private readonly textures: readonly string[] = [], made?: WebGLProgram) {
    const g = gl();
    const p = (this.p = made ?? atOnce(build(name, frag, vert)));
    g.useProgram(p);
    // (0 and 1 are the noises', for every program.)
    this.set('uNoise', 0, true);
    this.set('uVolume', 1, true);
    textures.forEach((t, i) => this.set(t, i + 2, true));
  }
  private loc(name: string): WebGLUniformLocation | null {
    let l = this.at.get(name);
    if (l === undefined) this.at.set(name, (l = gl().getUniformLocation(this.p, name)));
    return l;
  }
  private set(name: string, v: Value, int = false): void {
    const l = this.loc(name);
    if (l === null) return;
    const g = gl();
    if (typeof v === 'number') int ? g.uniform1i(l, v) : g.uniform1f(l, v);
    else if (v.length === 2) g.uniform2f(l, v[0]!, v[1]!);
    else if (v.length === 3) g.uniform3f(l, v[0]!, v[1]!, v[2]!);
    else g.uniform4fv(l, v instanceof Float32Array ? v : new Float32Array(v));
  }
  /** In use, with nothing given. */
  draft(): void {
    gl().useProgram(this.p);
  }
  /** In use, with the frame's values and the textures of this call. */
  use(f: Shared, values: Readonly<Record<string, Value>> = {}, textures: readonly WebGLTexture[] = []): void {
    const g = gl();
    g.useProgram(this.p);
    const k = `${f.no} ${f.to.k}`;
    if (k !== this.given) {
      this.given = k;
      for (const [name, v] of Object.entries(f.values)) this.set(name, v);
      this.set('uScale', f.to.k);
    }
    for (const name in values) this.set(name, values[name]!);
    const bind = (unit: number, t: WebGLTexture, kind: number): void => {
      g.activeTexture(g.TEXTURE0 + unit);
      g.bindTexture(kind, t);
    };
    bind(0, f.noise, g.TEXTURE_2D);
    bind(1, f.volume, g.TEXTURE_3D);
    if (textures.length !== this.textures.length) throw new Error(`sky2 ${this.name}: ${this.textures.length} textures wanted`);
    textures.forEach((t, i) => bind(i + 2, t, g.TEXTURE_2D));
    g.activeTexture(g.TEXTURE0);
  }
}

/** What `Program.use` gives every program: glsl.ts `UNIFORMS`. */
export interface Shared {
  no: number;
  to: Target;
  values: Record<keyof typeof UNIFORMS, Value>;
  noise: WebGLTexture;
  volume: WebGLTexture;
}

/** The whole of the target (or a box of it, logical px), with the program in use. */
export function full(to: Target, box: readonly [number, number, number, number] | undefined = to.only): void {
  const g = gl();
  g.bindVertexArray((kept.none ??= made('VertexArray', g.createVertexArray()!)));
  if (box) {
    const [x0, y0, x1, y1] = [Math.max(0, Math.floor(box[0] * to.k)), Math.max(0, Math.floor(box[1] * to.k)), Math.min(to.w, Math.ceil((box[0] + box[2]) * to.k)), Math.min(to.h, Math.ceil((box[1] + box[3]) * to.k))];
    if (x1 <= x0 || y1 <= y0) return;
    g.enable(g.SCISSOR_TEST);
    g.scissor(x0, y0, x1 - x0, y1 - y0);
  }
  g.drawArrays(g.TRIANGLE_STRIP, 0, 3);
  g.disable(g.SCISSOR_TEST);
}

/** Many quads of one program: `sizes` floats an attribute, at locations 0, 1 …; the vertex shader has `gl_VertexID` 0 to 3 for the corner. */
export class Quads {
  private readonly vao: WebGLVertexArrayObject;
  private readonly buffer: WebGLBuffer;
  readonly stride: number;
  private data: Float32Array;
  n = 0;
  private sent = false;
  constructor(sizes: readonly number[], room = 64) {
    const g = gl();
    this.stride = sizes.reduce((a, b) => a + b, 0);
    this.data = new Float32Array(room * this.stride);
    this.vao = made('VertexArray', g.createVertexArray()!);
    this.buffer = made('Buffer', g.createBuffer()!);
    g.bindVertexArray(this.vao);
    g.bindBuffer(g.ARRAY_BUFFER, this.buffer);
    let at = 0;
    sizes.forEach((n, i) => {
      g.enableVertexAttribArray(i);
      g.vertexAttribPointer(i, n, g.FLOAT, false, this.stride * 4, at * 4);
      g.vertexAttribDivisor(i, 1);
      at += n;
    });
  }
  clear(): void {
    this.n = 0;
    this.sent = false;
  }
  push(...v: number[]): void {
    const at = this.n * this.stride;
    if (at + this.stride > this.data.length) {
      const more = new Float32Array(this.data.length * 2);
      more.set(this.data);
      this.data = more;
    }
    for (let i = 0; i < this.stride; i++) this.data[at + i] = v[i]!;
    this.n++;
    this.sent = false;
  }
  draw(): void {
    if (!this.n) return;
    const g = gl();
    g.bindVertexArray(this.vao);
    if (!this.sent) {
      g.bindBuffer(g.ARRAY_BUFFER, this.buffer);
      g.bufferData(g.ARRAY_BUFFER, this.data.subarray(0, this.n * this.stride), g.DYNAMIC_DRAW);
      this.sent = true;
    }
    g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, this.n);
  }
  destroy(): void {
    gone('VertexArray', this.vao);
    gone('Buffer', this.buffer);
  }
}
