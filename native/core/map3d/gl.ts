// Small help over WebGL2 for the styles of the map in 3D: programs, meshes,
// instances and the picture they draw in, which has a depth.
//
// The app gives only the calls app/src/map.rs lists: a new one is added there.

import { ONE, loosened } from './loops';
import type { Slow } from './slow';

export type GL = WebGL2RenderingContext;

/** The app's own way to have a program (core/gl-shim.js): `built` is null until it is there, then empty or what went wrong. */
interface Builds {
  build(vs: string, fs: string): WebGLProgram;
  built(p: WebGLProgram, wait: boolean): string | null;
  drop(p: WebGLProgram): void;
}

/** The driver could not build one. */
export class NoProgram extends Error {}

/** What a player is told of a compiler's account: its first error, a line at most. */
export function brief(why: string): string {
  const from = Math.max(0, why.search(/\berror\b/i));
  const said = why.slice(from).replace(/\s+/g, ' ').trim();
  return said.length > 100 ? `${said.slice(0, 97)}...` : said;
}

export class Program {
  readonly p!: WebGLProgram;
  private readonly at = new Map<string, WebGLUniformLocation | null>();
  /** Built and well. */
  private well = false;
  private readonly shaders: WebGLShader[] = [];
  private static readonly building = new Set<Program>();
  /** Words the shaders that are made now know (#define), where they use them. */
  static readonly words: Record<string, string> = { TAPS: '4' };
  /** The card's compiler writes out every loop (loops.ts). */
  static loose = false;
  /** All there are can be used. */
  static get allDone(): boolean {
    for (const p of Program.building) if (!p.done) return false;
    return true;
  }
  private readonly other: Builds | null = null;
  /** The same shaders are one program, whoever asks: a second land beside the first costs none. (So whoever draws sets all that it draws with.) */
  private static readonly all = new WeakMap<GL, Map<string, Program>>();
  private readonly key: string = '';
  private users = 1;
  /** It is built on the side: `done` says when; used before, it is waited for. */
  constructor(private readonly gl: GL, private readonly name: string, vs: string, fs: string) {
    for (const [w, is] of Object.entries(Program.words)) [vs, fs] = [vs, fs].map((s) => (s.includes(w) ? s.replace('\n', `\n#define ${w} ${is}\n`) : s)) as [string, string];
    if (Program.loose) fs = loosened(fs);
    let all = Program.all.get(gl);
    if (!all) Program.all.set(gl, (all = new Map()));
    const key = `${vs}\n//\n${fs}`;
    const had = all.get(key);
    if (had) {
      had.users++;
      return had;
    }
    this.key = key;
    all.set(key, this);
    // The app builds on another thread; a browser on its own, when it is asked nothing meanwhile.
    Program.building.add(this);
    this.other = 'build' in gl ? (gl as unknown as Builds) : null;
    if (this.other) {
      this.p = this.other.build(vs, fs);
      return;
    }
    const p = (this.p = gl.createProgram()!);
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(p, s);
      this.shaders.push(s);
    }
    gl.linkProgram(p);
  }
  /** Whether it can be used at once. Throws when the graphics card cannot have it. */
  get done(): boolean {
    if (this.well) return true;
    if (this.other) return this.other.built(this.p, false) !== null && this.settle();
    const k = this.gl.getExtension('KHR_parallel_shader_compile');
    return (!k || !!this.gl.getProgramParameter(this.p, k.COMPLETION_STATUS_KHR)) && this.settle();
  }
  private settle(): true {
    const { gl, p } = this;
    Program.building.delete(this);
    let why = '';
    if (this.other) why = this.other.built(p, true)!;
    else if (!gl.getProgramParameter(p, gl.LINK_STATUS)) why = [...this.shaders.map((s) => gl.getShaderInfoLog(s)), gl.getProgramInfoLog(p)].filter(Boolean).join(' ') || '?';
    if (why) {
      // (A compiler's whole account may be a page long: that is for the log.)
      Program.all.get(gl)?.delete(this.key); // (Asked for again, it is built again.)
      console.error(`3D map, ${this.name}: ${why}`);
      throw new NoProgram(`3D map, ${this.name}: ${brief(why)}`);
    }
    for (const s of this.shaders.splice(0)) gl.deleteShader(s);
    // (The app says so where it builds.)
    if (Program.loose && !this.other) {
      const was = gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram | null;
      gl.useProgram(p);
      gl.uniform1i(gl.getUniformLocation(p, ONE), 1);
      gl.useProgram(was);
    }
    return (this.well = true);
  }
  /** The place of a uniform (looked up once); null: the program has none such, which is no fault. */
  u(name: string): WebGLUniformLocation | null {
    if (!this.well) this.settle();
    let l = this.at.get(name);
    if (l === undefined) this.at.set(name, (l = this.gl.getUniformLocation(this.p, name)));
    return l;
  }
  use(): this {
    if (!this.well) this.settle();
    this.gl.useProgram(this.p);
    return this;
  }
  /** One to four numbers. */
  set(name: string, ...v: number[]): this {
    const u = this.u(name);
    if (u === null) return this;
    const { gl } = this;
    if (v.length === 1) gl.uniform1f(u, v[0]!);
    else if (v.length === 2) gl.uniform2f(u, v[0]!, v[1]!);
    else if (v.length === 3) gl.uniform3f(u, v[0]!, v[1]!, v[2]!);
    else gl.uniform4f(u, v[0]!, v[1]!, v[2]!, v[3]!);
    return this;
  }
  int(name: string, v: number): this {
    const u = this.u(name);
    if (u !== null) this.gl.uniform1i(u, v);
    return this;
  }
  mat4(name: string, m: Float32Array): this {
    const u = this.u(name);
    if (u !== null) this.gl.uniformMatrix4fv(u, false, m);
    return this;
  }
  /** A texture in a unit. */
  tex(name: string, unit: number, tex: WebGLTexture | null, target: number = this.gl.TEXTURE_2D): this {
    const { gl } = this;
    const u = this.u(name);
    if (u === null) return this;
    gl.uniform1i(u, unit);
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(target, tex);
    return this;
  }
  dispose(): void {
    if (--this.users !== 0) return;
    Program.all.get(this.gl)?.delete(this.key);
    Program.building.delete(this);
    if (this.other) this.other.drop(this.p);
    else this.gl.deleteProgram(this.p);
  }
}

/** [location, how many numbers]: floats, in order. */
export type Layout = readonly (readonly [number, number])[];
const strideOf = (l: Layout): number => l.reduce((n, a) => n + a[1], 0);

/** Triangles (with an index or without), and instances of them when `each` is given. */
export class Mesh {
  readonly vao: WebGLVertexArrayObject;
  private readonly vbo: WebGLBuffer;
  private ibo: WebGLBuffer | null = null;
  private inst: WebGLBuffer | null = null;
  private instBytes = 0;
  count = 0;
  /** The first corner of its index that is drawn. */
  from = 0;
  instances = 0;
  constructor(private readonly gl: GL, private readonly layout: Layout, data: Float32Array, index: Uint16Array | Uint32Array | null = null, private readonly each: Layout | null = null) {
    this.vao = gl.createVertexArray()!;
    this.vbo = gl.createBuffer()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    this.point(layout, 0, 0);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    this.count = data.length / strideOf(layout);
    if (index) {
      this.ibo = gl.createBuffer()!;
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
      this.count = index.length;
      this.wide = index instanceof Uint32Array;
    }
    if (each) {
      this.inst = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
      this.point(each, 1, 0);
    }
    gl.bindVertexArray(null);
  }
  private wide = false;
  private point(layout: Layout, divisor: number, first: number): void {
    const { gl } = this;
    const stride = strideOf(layout) * 4;
    let off = first * stride;
    for (const [loc, n] of layout) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, n, gl.FLOAT, false, stride, off);
      if (divisor) gl.vertexAttribDivisor(loc, divisor);
      off += n * 4;
    }
  }
  /** New vertices (without an index). */
  put(data: Float32Array): this {
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    this.count = data.length / strideOf(this.layout);
    return this;
  }
  /** The instances (kept until the next). */
  give(data: Float32Array): this {
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    this.instBytes = data.byteLength;
    this.instances = data.length / strideOf(this.each!);
    return this;
  }
  private borrowed = false;
  /** The instances of another mesh of the same layout, which must outlive it: nothing is copied. */
  like(m: Mesh): this {
    if (!this.borrowed && this.inst) this.gl.deleteBuffer(this.inst);
    this.borrowed = true;
    this.inst = m.inst;
    this.instBytes = m.instBytes;
    this.instances = m.instances;
    return this;
  }
  /** Only these vertices (no index, no instances). */
  part(first: number, n: number): void {
    const { gl } = this;
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, first, n);
    gl.bindVertexArray(null);
  }
  /** All of it, or of the instances those from `first`. */
  draw(first = 0, n = this.instances): void {
    const { gl } = this;
    if (!this.count || (this.each && (n <= 0 || !this.instBytes))) return;
    gl.bindVertexArray(this.vao);
    if (this.each) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
      this.point(this.each, 1, first);
      if (this.ibo) gl.drawElementsInstanced(gl.TRIANGLES, this.count, this.wide ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, this.from * (this.wide ? 4 : 2), n);
      else gl.drawArraysInstanced(gl.TRIANGLES, 0, this.count, n);
    } else if (this.ibo) gl.drawElements(gl.TRIANGLES, this.count, this.wide ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0);
    else gl.drawArrays(gl.TRIANGLES, 0, this.count);
    gl.bindVertexArray(null);
  }
  dispose(): void {
    const { gl } = this;
    gl.deleteVertexArray(this.vao);
    for (const b of [this.vbo, this.ibo, this.borrowed ? null : this.inst]) if (b) gl.deleteBuffer(b);
  }
}

/** A texture of bytes or numbers. `filter`: gl.NEAREST …; `mips`: made here. */
export function texture(gl: GL, o: { w: number; h: number; inner: number; format: number; type: number; data: ArrayBufferView | null; filter?: number; mips?: boolean; repeat?: boolean }): WebGLTexture {
  const t = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, o.inner, o.w, o.h, 0, o.format, o.type, o.data);
  const f = o.filter ?? gl.LINEAR;
  if (o.mips) gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.mips ? gl.LINEAR_MIPMAP_LINEAR : f);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, o.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  return t;
}

/** So much goes to the card at a time: more would hold the thread. */
const LOAD = 512 * 1024;
/** The same in pieces, some rows at a time (four or one byte a dot). */
export function* textureSlowly(gl: GL, o: Omit<Parameters<typeof texture>[1], 'data'> & { data: Uint8Array }): Slow<WebGLTexture> {
  const { w, h, data, mips } = o;
  if (data.length <= LOAD) return texture(gl, o);
  const row = data.length / h;
  const rows = Math.max(1, Math.floor(LOAD / row));
  const t = texture(gl, { ...o, data: null, mips: false });
  for (let y = 0; y < h; y += rows) {
    yield;
    const n = Math.min(rows, h - y);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, w, n, o.format, o.type, data.subarray(y * row, (y + n) * row));
  }
  if (mips) {
    yield;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  }
  return t;
}

/** What is drawn in: colour and depth, some samples a dot; then put on the map's own picture. */
export class Stage {
  private fbo: WebGLFramebuffer | null = null;
  private color: WebGLRenderbuffer | null = null;
  private depth: WebGLRenderbuffer | null = null;
  private flat: { fbo: WebGLFramebuffer; tex: WebGLTexture; depth: WebGLTexture | null } | null = null;
  /** `flat` has the last picture, its depth too: `again` puts it back. */
  kept = false;
  w = 0;
  h = 0;
  /** So much of it is drawn in (from the lower left corner). */
  private part = [0, 0] as [number, number];
  /** For its edges. */
  samples = 4;
  private had = 0;
  private readonly larger: Larger;
  constructor(private readonly gl: GL) {
    this.larger = new Larger(gl);
  }
  /** `pw`, `ph`: only so much of it, without making it anew. */
  begin(w: number, h: number, pw = w, ph = h): void {
    const { gl } = this;
    if (!this.fbo || w !== this.w || h !== this.h || this.had !== this.samples) {
      this.free();
      [this.w, this.h, this.had] = [w, h, this.samples];
      this.fbo = gl.createFramebuffer()!;
      this.color = gl.createRenderbuffer()!;
      this.depth = gl.createRenderbuffer()!;
      gl.bindRenderbuffer(gl.RENDERBUFFER, this.color);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, gl.RGBA8, w, h);
      gl.bindRenderbuffer(gl.RENDERBUFFER, this.depth);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, gl.DEPTH_COMPONENT24, w, h);
      gl.bindRenderbuffer(gl.RENDERBUFFER, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.color);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.depth);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, pw, ph);
    this.part = [pw, ph];
    this.kept = false;
  }
  /** On to the map's picture (`null`), dot for dot; it is bound after. `keep`: it is kept, with its depth, for `again`. */
  end(w: number, h: number, keep = false): void {
    const { gl } = this;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fbo);
    const [pw, ph] = this.part;
    if (!keep && w === pw && h === ph) {
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    } else {
      // Smaller than the picture: the samples are put together first, then it is made larger.
      if (!this.flat) {
        const tex = texture(gl, { w: this.w, h: this.h, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data: null });
        const fbo = gl.createFramebuffer()!;
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        this.flat = { fbo, tex, depth: null };
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fbo);
      }
      if (keep && !this.flat.depth) {
        const depth = (this.flat.depth = texture(gl, { w: this.w, h: this.h, inner: gl.DEPTH_COMPONENT24, format: gl.DEPTH_COMPONENT, type: gl.UNSIGNED_INT, data: null, filter: gl.NEAREST }));
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.flat.fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fbo);
      }
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.flat.fbo);
      gl.blitFramebuffer(0, 0, pw, ph, 0, 0, pw, ph, gl.COLOR_BUFFER_BIT | (keep ? gl.DEPTH_BUFFER_BIT : 0), gl.NEAREST);
      this.kept = keep;
      return this.again(w, h);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
  }
  /** The picture that was kept (`end`), on to the map's own; it is bound after. */
  again(w: number, h: number): void {
    const { gl } = this;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.flat!.fbo);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    const [pw, ph] = this.part;
    if (pw < w && ph < h && this.larger.done) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, w, h);
      return this.larger.draw(this.flat!.tex, [pw / this.w, ph / this.h], [this.w, this.h]);
    }
    // Where another picture lies beside it, a larger dot on the edge would have some of that: the last row and column are laid by themselves.
    // (Stretched over them, all of the picture would move a little when it gets its dots back.)
    const [u, v] = [pw < this.w ? pw - 1 : pw, ph < this.h ? ph - 1 : ph];
    const [x, y] = [Math.round((w * u) / pw), Math.round((h * v) / ph)];
    const lay = (x0: number, y0: number, x1: number, y1: number, to: readonly [number, number, number, number], how: number): void => gl.blitFramebuffer(x0, y0, x1, y1, ...to, gl.COLOR_BUFFER_BIT, how);
    lay(0, 0, u, v, [0, 0, x, y], w === pw && h === ph ? gl.NEAREST : gl.LINEAR);
    if (u < pw) lay(u, 0, pw, ph, [x, 0, w, h], gl.NEAREST);
    if (v < ph) lay(0, v, pw, ph, [0, y, w, h], gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
  }
  /** How far away what was kept is; null: nothing is. */
  get depthKept(): WebGLTexture | null {
    return this.kept ? this.flat!.depth : null;
  }
  private free(): void {
    const { gl } = this;
    if (this.fbo) gl.deleteFramebuffer(this.fbo);
    if (this.color) gl.deleteRenderbuffer(this.color);
    if (this.depth) gl.deleteRenderbuffer(this.depth);
    if (this.flat) {
      gl.deleteFramebuffer(this.flat.fbo);
      gl.deleteTexture(this.flat.tex);
      if (this.flat.depth) gl.deleteTexture(this.flat.depth);
    }
    this.fbo = this.color = this.depth = this.flat = null;
    this.kept = false;
  }
  /** What `gl_FragCoord` of a picture `w` by `h` is to be divided by, to find the same place in `depthKept`. */
  within(w: number, h: number): [number, number] {
    return [(w * this.w) / this.part[0], (h * this.h) / this.part[1]];
  }
  dispose(): void {
    this.free();
    this.larger.dispose();
  }
}

/** A picture made larger and still sharp: a curve through the dots (Catmull and Rom's), where the card's own way draws a line between them. */
class Larger {
  private readonly prog: Program;
  private readonly quad: Mesh;
  private no = false;
  constructor(private readonly gl: GL) {
    this.prog = new Program(gl, 'larger', `#version 300 es
layout(location = 0) in vec2 aAt;
uniform vec2 uPart;
out vec2 vAt;
void main() { vAt = aAt * uPart; gl_Position = vec4(aAt * 2.0 - 1.0, 0.0, 1.0); }`, `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec2 uPart; // so much of it
uniform vec2 uDots; // all of it
in vec2 vAt;
out vec4 o;
vec3 at(vec2 p) { return texture(uTex, clamp(p, vec2(0.5), uPart * uDots - 0.5) / uDots).rgb; }
void main() {
  vec2 p = vAt * uDots, m = floor(p - 0.5) + 0.5, f = p - m;
  vec2 a = f * (-0.5 + f * (1.0 - 0.5 * f)), b = 1.0 + f * f * (-2.5 + 1.5 * f), c = f * (0.5 + f * (2.0 - 1.5 * f)), d = f * f * (-0.5 + 0.5 * f);
  // (The two in the middle are one look between them; the corners weigh next to nothing.)
  vec2 bc = b + c, q = m + c / bc, l = m - 1.0, r = m + 2.0;
  vec4 s = vec4(at(q), 1.0) * bc.x * bc.y;
  s += vec4(at(vec2(q.x, l.y)), 1.0) * bc.x * a.y + vec4(at(vec2(q.x, r.y)), 1.0) * bc.x * d.y;
  s += vec4(at(vec2(l.x, q.y)), 1.0) * a.x * bc.y + vec4(at(vec2(r.x, q.y)), 1.0) * d.x * bc.y;
  o = vec4(clamp(s.rgb / s.a, 0.0, 1.0), 1.0);
}`);
    this.quad = new Mesh(gl, [[0, 2]], new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]));
  }
  /** (Until then, and on a card that cannot have it, the card's own way.) */
  get done(): boolean {
    if (this.no) return false;
    try {
      return this.prog.done;
    } catch {
      this.no = true;
      return false;
    }
  }
  /** Over all of the picture that is bound; what was switched on stays so. */
  draw(tex: WebGLTexture, part: readonly [number, number], dots: readonly [number, number]): void {
    const { gl } = this;
    const on = [gl.DEPTH_TEST, gl.BLEND, gl.CULL_FACE].filter((k) => gl.getParameter(k));
    for (const k of on) gl.disable(k);
    this.prog.use().set('uPart', ...part).set('uDots', ...dots).tex('uTex', 0, tex);
    this.quad.draw();
    for (const k of on) gl.enable(k);
  }
  dispose(): void {
    this.prog.dispose();
    this.quad.dispose();
  }
}

/** As dark as the land gets where nothing is seen. */
export const DARK = [0.024, 0.027, 0.035] as const;

/** The picture that was, over the new one, less and less. */
export class Fade {
  private readonly prog: Program;
  private readonly quad: Mesh;
  private was: { fbo: WebGLFramebuffer; tex: WebGLTexture } | null = null;
  constructor(private readonly gl: GL) {
    this.prog = new Program(gl, 'fade', `#version 300 es
layout(location = 0) in vec2 aAt;
out vec2 vAt;
void main() { vAt = aAt; gl_Position = vec4(aAt * 2.0 - 1.0, 0.0, 1.0); }`, `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform float uSeen; // how much of it
in vec2 vAt;
out vec4 o;
void main() { o = vec4(texture(uTex, vAt).rgb, 1.0) * uSeen; }`);
    this.quad = new Mesh(gl, [[0, 2]], new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]));
  }
  /** Keeps the picture that has been drawn (`null`). */
  take(w: number, h: number): void {
    const { gl } = this;
    this.free();
    const tex = texture(gl, { w, h, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data: null });
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fbo);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.was = { fbo, tex };
  }
  draw(seen: number): void {
    if (!this.was) return;
    const { gl } = this;
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.prog.use().set('uSeen', seen).tex('uTex', 0, this.was.tex);
    this.quad.draw();
  }
  free(): void {
    if (this.was) this.gl.deleteFramebuffer(this.was.fbo), this.gl.deleteTexture(this.was.tex);
    this.was = null;
  }
  dispose(): void {
    this.free();
    this.prog.dispose();
    this.quad.dispose();
  }
}

/** A growing list of numbers, for what is made anew at a frame. */
export class Floats {
  private a = new Float32Array(1024);
  n = 0;
  push(...v: number[]): void {
    if (this.n + v.length > this.a.length) {
      const b = new Float32Array(Math.max(this.a.length * 2, this.n + v.length));
      b.set(this.a);
      this.a = b;
    }
    for (const x of v) this.a[this.n++] = x;
  }
  clear(): void {
    this.n = 0;
  }
  get data(): Float32Array {
    return this.a.subarray(0, this.n);
  }
}
