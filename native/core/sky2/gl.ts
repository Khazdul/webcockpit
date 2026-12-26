// What every pass of the sky draws with (notes/lab/ground-sky.md): programs with
// the shared head (glsl.ts), pictures to draw in, quads by the hundred. The
// context is the weather's thread's own (app/src/sky.rs); core/gl-canvas.ts
// draws the balloons and the start page in the same one, so nothing here
// trusts what is bound from one frame to the next.

import { FRAG, HEAD, type UNIFORMS } from './glsl';

declare const mapGl: WebGL2RenderingContext;
export const gl = (): WebGL2RenderingContext => mapGl;

/** A picture to draw in, premultiplied, its top row first. */
export interface Target {
  tex: WebGLTexture;
  fbo: WebGLFramebuffer;
  w: number;
  h: number;
  /** Its px a logical px. */
  k: number;
}

export function texture(w: number, h: number, o: { data?: Uint8Array | null; near?: boolean; repeat?: boolean; format?: 'rgba' | 'r' } = {}): WebGLTexture {
  const g = gl();
  const t = g.createTexture()!;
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
  const fbo = g.createFramebuffer()!;
  g.bindFramebuffer(g.FRAMEBUFFER, fbo);
  g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, tex, 0);
  return { tex, fbo, w, h, k };
}
export function free(t: Target | null): void {
  if (!t) return;
  gl().deleteFramebuffer(t.fbo);
  gl().deleteTexture(t.tex);
}

export type Blend = 'over' | 'add' | 'cut' | 'under' | 'none' | 'max';
export function blend(b: Blend): void {
  const g = gl();
  if (b === 'none') return void g.disable(g.BLEND);
  g.enable(g.BLEND);
  g.blendEquation(b === 'max' ? g.MAX : g.FUNC_ADD);
  const [s, d] = b === 'over' ? [g.ONE, g.ONE_MINUS_SRC_ALPHA] : b === 'cut' ? [g.ZERO, g.ONE_MINUS_SRC_ALPHA] : b === 'under' ? [g.ONE_MINUS_DST_ALPHA, g.ONE] : [g.ONE, g.ONE];
  g.blendFuncSeparate(s, d, s, d);
}

export type Value = number | readonly number[] | Float32Array;

/** A program made in three steps, so that a picture can come between them. */
function* build(name: string, frag: string, vert?: string): Generator<void, WebGLProgram> {
  const g = gl();
  const p = g.createProgram()!;
  const FULL = 'void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }';
  for (const [kind, src] of [[g.VERTEX_SHADER, vert ?? FULL], [g.FRAGMENT_SHADER, `${FRAG}${frag}`]] as const) {
    const s = g.createShader(kind)!;
    g.shaderSource(s, `${HEAD}${src}`);
    g.compileShader(s);
    if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(`sky2 ${name}: ${g.getShaderInfoLog(s)}`);
    g.attachShader(p, s);
    yield;
  }
  g.linkProgram(p);
  if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(`sky2 ${name}: ${g.getProgramInfoLog(p)}`);
  return p;
}
function atOnce<T>(work: Generator<void, T>): T {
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
  constructor(private readonly work: Generator<void, T>) {
    waiting.push(this as Later<unknown>);
  }
  /** One step of it; true: there is no more to do. */
  step(): boolean {
    try {
      const r = this.work.next();
      if (r.done) this.made = r.value;
      return !!r.done;
    } catch (e) {
      this.wrong = e;
      return true;
    }
  }
  get(): T | null {
    if (this.wrong) throw this.wrong;
    return this.made;
  }
}
const waiting: Later<unknown>[] = [];
let dark: Target | null = null;
/** A program for later. */
export const later = (name: string, frag: string, vert?: string, textures: readonly string[] = []): Later =>
  new Later((function* (): Generator<void, Program> {
    const p = new Program(name, frag, vert, textures, yield* build(name, frag, vert));
    yield;
    // (Used once where nobody sees it: the driver makes its last part when it is first drawn with.)
    const g = gl();
    dark ??= target(2, 2, 1);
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
  const until = now() + ms;
  while (waiting.length && (waiting[0]!.step() && waiting.shift(), now() < until));
}
/** All of it is there. */
export const prepared = (): boolean => !waiting.length;
/** A new engine begins: nothing of the last one's is made any more. */
export const forget = (): void => void (waiting.length = 0);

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

let none: WebGLVertexArrayObject | null = null;
/** The whole of the target (or a box of it, logical px), with the program in use. */
export function full(to: Target, box?: readonly [number, number, number, number]): void {
  const g = gl();
  none ??= g.createVertexArray();
  g.bindVertexArray(none);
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
    this.vao = g.createVertexArray()!;
    this.buffer = g.createBuffer()!;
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
    gl().deleteVertexArray(this.vao);
    gl().deleteBuffer(this.buffer);
  }
}
