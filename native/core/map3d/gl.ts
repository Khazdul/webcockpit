// Small help over WebGL2 for the styles of the map in 3D: programs, meshes,
// instances and the picture they draw in, which has a depth.
//
// The app gives only the calls app/src/map.rs lists: a new one is added there.

export type GL = WebGL2RenderingContext;

export class Program {
  readonly p: WebGLProgram;
  private readonly at = new Map<string, WebGLUniformLocation | null>();
  constructor(private readonly gl: GL, name: string, vs: string, fs: string) {
    const make = (type: number, src: string): WebGLShader => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`3D map, ${name}: ${gl.getShaderInfoLog(s) ?? '?'}`);
      return s;
    };
    const p = (this.p = gl.createProgram()!);
    gl.attachShader(p, make(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, make(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`3D map, ${name}: ${gl.getProgramInfoLog(p) ?? '?'}`);
  }
  /** The place of a uniform (looked up once); null: the program has none such, which is no fault. */
  u(name: string): WebGLUniformLocation | null {
    let l = this.at.get(name);
    if (l === undefined) this.at.set(name, (l = this.gl.getUniformLocation(this.p, name)));
    return l;
  }
  use(): this {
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
    this.gl.deleteProgram(this.p);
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
      if (this.ibo) gl.drawElementsInstanced(gl.TRIANGLES, this.count, this.wide ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0, n);
      else gl.drawArraysInstanced(gl.TRIANGLES, 0, this.count, n);
    } else if (this.ibo) gl.drawElements(gl.TRIANGLES, this.count, this.wide ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0);
    else gl.drawArrays(gl.TRIANGLES, 0, this.count);
    gl.bindVertexArray(null);
  }
  dispose(): void {
    const { gl } = this;
    gl.deleteVertexArray(this.vao);
    for (const b of [this.vbo, this.ibo, this.inst]) if (b) gl.deleteBuffer(b);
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

/** What is drawn in: colour and depth, four samples a dot; then put on the map's own picture. */
export class Stage {
  private fbo: WebGLFramebuffer | null = null;
  private color: WebGLRenderbuffer | null = null;
  private depth: WebGLRenderbuffer | null = null;
  private flat: { fbo: WebGLFramebuffer; tex: WebGLTexture } | null = null;
  w = 0;
  h = 0;
  constructor(private readonly gl: GL, private readonly samples = 4) {}
  begin(w: number, h: number): void {
    const { gl } = this;
    if (!this.fbo || w !== this.w || h !== this.h) {
      this.free();
      [this.w, this.h] = [w, h];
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
    gl.viewport(0, 0, w, h);
  }
  /** On to the map's picture (`null`), dot for dot; it is bound after. */
  end(w: number, h: number): void {
    const { gl } = this;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fbo);
    if (w === this.w && h === this.h) {
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    } else {
      // Smaller than the picture: the samples are put together first, then it is made larger.
      if (!this.flat) {
        const tex = texture(gl, { w: this.w, h: this.h, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data: null });
        const fbo = gl.createFramebuffer()!;
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        this.flat = { fbo, tex };
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fbo);
      }
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.flat.fbo);
      gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.flat.fbo);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
      gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.LINEAR);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
  }
  private free(): void {
    const { gl } = this;
    if (this.fbo) gl.deleteFramebuffer(this.fbo);
    if (this.color) gl.deleteRenderbuffer(this.color);
    if (this.depth) gl.deleteRenderbuffer(this.depth);
    if (this.flat) {
      gl.deleteFramebuffer(this.flat.fbo);
      gl.deleteTexture(this.flat.tex);
    }
    this.fbo = this.color = this.depth = this.flat = null;
  }
  dispose(): void {
    this.free();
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
