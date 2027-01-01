// What the map's worker expects of a browser besides shim.js: WebGL2 (the
// calls src/map/render uses, through `host.gl…`, app/src/map.rs), Blob,
// createImageBitmap for PNG, SHA-256 and the app's own files.
(() => {
  const g = globalThis;
  const host = g.host;
  const view = (d) => (d instanceof ArrayBuffer ? new Uint8Array(d) : new Uint8Array(d.buffer, d.byteOffset, d.byteLength));

  g.Blob = class Blob {
    constructor(parts = [], o = {}) {
      const all = parts.map((p) => (typeof p === 'string' ? new TextEncoder().encode(p) : p instanceof Blob ? p.data : view(p)));
      this.data = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
      let at = 0;
      for (const p of all) {
        this.data.set(p, at);
        at += p.length;
      }
      this.size = at;
      this.type = o.type ?? '';
    }
    arrayBuffer = async () => this.data.slice().buffer;
    text = async () => new TextDecoder().decode(this.data);
  };
  g.createImageBitmap = async (blob, o = {}) => {
    const [width, height, data] = host.png(blob.data, o.imageOrientation === 'flipY', o.premultiplyAlpha !== 'none');
    return { width, height, data: new Uint8Array(data), close() {} };
  };
  g.crypto.subtle = {
    async digest(name, d) {
      if (name !== 'SHA-256') throw new Error(`digest: ${name}`);
      const sum = host.sha256(view(d));
      // (The map's own thread asks for one thing, the sum of a map file it has read, and builds it next: what waits comes first.)
      await new Promise((done) => setTimeout(done, 0));
      return sum;
    },
  };
  /** `app:<path>`: a file of the app's (public/ in the web client). */
  g.fetch = async (url) => {
    const b = url.startsWith('app:') ? host.asset(url.slice(4)) : null;
    if (!b) return { ok: false, status: 404 };
    const blob = new Blob([b]);
    return { ok: true, status: 200, headers: { get: () => null }, body: null, arrayBuffer: async () => b, blob: async () => blob, text: blob.text };
  };

  const C = {
    ARRAY_BUFFER: 0x8892, BLEND: 0x0be2, ALWAYS: 0x0207, BACK: 0x0405, COLOR_ATTACHMENT1: 0x8ce1, DEPTH_ATTACHMENT: 0x8d00, DEPTH_BUFFER_BIT: 0x100, DEPTH_COMPONENT: 0x1902, DEPTH_COMPONENT16: 0x81a5, DEPTH_COMPONENT24: 0x81a6,
    DST_COLOR: 0x0306, ELEMENT_ARRAY_BUFFER: 0x8893, EQUAL: 0x0202, FRAMEBUFFER: 0x8d40, FRAMEBUFFER_COMPLETE: 0x8cd5, FRONT: 0x0404, FUNC_ADD: 0x8006, GREATER: 0x0204, HALF_FLOAT: 0x140b, LEQUAL: 0x0203, LESS: 0x0201,
    MAX: 0x8008, MIN: 0x8007, ONE_MINUS_DST_ALPHA: 0x0305, POLYGON_OFFSET_FILL: 0x8037, R16F: 0x822d, R32F: 0x822e, R8: 0x8229, RED: 0x1903, RENDERBUFFER: 0x8d41, REPEAT: 0x2901, RG: 0x8227, RG8: 0x822b, RG16F: 0x822f, RGBA16F: 0x881a, RGBA32F: 0x8814,
    SCISSOR_TEST: 0x0c11, SAMPLE_ALPHA_TO_COVERAGE: 0x809e, SRGB8_ALPHA8: 0x8c43, TEXTURE_COMPARE_FUNC: 0x884d, TEXTURE_COMPARE_MODE: 0x884c, COMPARE_REF_TO_TEXTURE: 0x884e, TEXTURE_BASE_LEVEL: 0x813c, TEXTURE_MAX_LEVEL: 0x813d,
    UNSIGNED_INT: 0x1405, UNSIGNED_SHORT: 0x1403, CLAMP_TO_EDGE: 0x812f, COLOR_ATTACHMENT0: 0x8ce0, COLOR_BUFFER_BIT: 0x4000, COMPILE_STATUS: 0x8b81,
    CULL_FACE: 0x0b44, DEPTH_TEST: 0x0b71, DRAW_FRAMEBUFFER: 0x8ca9, DST_ALPHA: 0x0304, DYNAMIC_DRAW: 0x88e8, FLOAT: 0x1406, FRAGMENT_SHADER: 0x8b30,
    INT: 0x1404, LINEAR: 0x2601, LINEAR_MIPMAP_LINEAR: 0x2703, LINEAR_MIPMAP_NEAREST: 0x2701, LINK_STATUS: 0x8b82, MIRRORED_REPEAT: 0x8370, NEAREST: 0x2600, NEAREST_MIPMAP_NEAREST: 0x2700,
    ONE: 1, ONE_MINUS_SRC_ALPHA: 0x0303, ONE_MINUS_SRC_COLOR: 0x0301, READ_FRAMEBUFFER: 0x8ca8, RGBA: 0x1908, RGBA8: 0x8058, SRC_ALPHA: 0x0302, SRC_COLOR: 0x0300, STATIC_DRAW: 0x88e4,
    // (core/sky2)
    FRAMEBUFFER: 0x8d40, FUNC_ADD: 0x8006, MAX: 0x8008, ONE_MINUS_DST_ALPHA: 0x0305, R8: 0x8229, RED: 0x1903, REPEAT: 0x2901, SCISSOR_TEST: 0x0c11, SAMPLE_ALPHA_TO_COVERAGE: 0x809e, TEXTURE1: 0x84c1, TEXTURE_3D: 0x806f, TEXTURE_WRAP_R: 0x8072,
    MAX_TEXTURE_SIZE: 0x0d33, TEXTURE0: 0x84c0, TEXTURE_2D: 0x0de1, TEXTURE_2D_ARRAY: 0x8c1a, TEXTURE_MAG_FILTER: 0x2800, TEXTURE_MIN_FILTER: 0x2801, TEXTURE_WRAP_S: 0x2802,
    TEXTURE_WRAP_T: 0x2803, TRIANGLES: 4, TRIANGLE_STRIP: 5, UNPACK_ALIGNMENT: 0x0cf5, UNPACK_FLIP_Y_WEBGL: 0x9240, UNPACK_PREMULTIPLY_ALPHA_WEBGL: 0x9241,
    UNSIGNED_BYTE: 0x1401, NONE: 0, VERTEX_SHADER: 0x8b31, ZERO: 0,
  };
  const pixels = (d) => (d === null || d === undefined ? null : d.close ? d.data : view(d));
  const gl = {
    ...C,
    ...host.gl,
    isContextLost: () => false,
    getExtension: () => ({}), // (Those asked for are in GLES 3.2.)
    /** The picture being drawn, which is `null` to WebGL (map.ts). */
    screen: 0,
    bindFramebuffer: (t, f) => host.gl.bindFramebuffer(t, f ?? gl.screen),
    getUniformLocation(p, n) {
      const u = host.gl.getUniformLocation(p, n);
      return u < 0 ? null : u;
    },
    bufferData: (t, d, usage) => host.gl.bufferData(t, view(d), usage),
    uniform4fv: (u, v) => host.gl.uniform4f(u, v.length === 4 ? v[0] : new Float32Array(v), v[1], v[2], v[3]),
    uniformMatrix4fv: (u, _turned, m) => host.gl.uniformMatrix4fv(u, m),
    bufferSubData: (t, at, d) => host.gl.bufferSubData(t, at, view(d)),
    texSubImage2D: (t, level, x, y, w, h, format, type, d) => host.gl.texSubImage2D(t, level, x, y, w, h, format, type, pixels(d)),
    drawBuffers: (list) => host.gl.drawBuffers(list.length),
    pixelStorei: (k, v) => (k === C.UNPACK_ALIGNMENT ? host.gl.pixelStorei(k, v) : undefined),
    /** With a picture (6 arguments) or bytes (9). */
    texImage2D(...a) {
      const [t, level, inner] = a;
      if (a.length === 6) host.gl.texImage2D(t, level, inner, a[5].width, a[5].height, a[3], a[4], a[5].data);
      else host.gl.texImage2D(t, level, inner, a[3], a[4], a[6], a[7], pixels(a[8]));
    },
    texSubImage3D: (...a) => host.gl.texSubImage3D(...a.slice(0, 10), pixels(a[10])),
  };
  // Programs built on a thread of their own (map3d/gl.ts `Program`).
  if (host.glBuild) Object.assign(gl, { build: host.glBuild, built: host.glBuilt, drop: host.glDrop });
  // And those of the weather, kept from one start to the next (sky2/gl.ts `build`).
  if (host.skyKept) Object.assign(gl, { kept: host.skyKept, toKeep: host.skyToKeep, keep: host.skyKeep });
  g.mapGl = gl;
})();
