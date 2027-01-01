// What things are made of: cobbles, stone, boards, straw, shingles … as one
// texture of many layers, painted once by the graphics card in some ms and
// then only read. A layer has the slope (rg), the height (b: also how much
// light comes down between the stones) and what is odd about each piece (a).

import { type GL, Program } from '../../gl';
import { type Slow, until } from '../../slow';

export const STUFF = { COBBLE: 0, FLAG: 1, RUBBLE: 2, ASHLAR: 3, PLANK: 4, SHINGLE: 5, THATCH: 6, PLASTER: 7, GRASS: 8, EARTH: 9, LEAF: 10, SCALE: 11, BARK: 12, CLOTH: 13 } as const;
const LAYERS = 14;
export const SIZE = 512;
const STRIPS = 4;
/** How large a piece of each layer is, in rooms, and how rough it is. */
export const TILE: readonly (readonly [number, number])[] = [
  [0.62, 1.0], [0.62, 0.6], [0.36, 1.0], [0.52, 0.8], [0.34, 0.75], [0.40, 1.0], [0.42, 1.0], [0.6, 0.45], [0.55, 0.9], [0.6, 0.8], [0.3, 1.0], [0.36, 0.9], [0.22, 1.0], [0.3, 0.6],
];

const VS = `#version 300 es
out vec2 vP;
void main() {
  vP = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  gl_Position = vec4(vP * 2.0 - 1.0, 0.0, 1.0);
}`;
const FS = /* glsl */ `#version 300 es
precision highp float;
uniform float uLayer;
in vec2 vP;
out vec4 o;
float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1130) + 0.17); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
float ph(vec2 i, vec2 per) { return hash(mod(i, per) + 3.0); }
// Noise that repeats after \`per\`.
float pn(vec2 p, vec2 per) {
  vec2 i = floor(p), f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(ph(i, per), ph(i + vec2(1, 0), per), f.x), mix(ph(i + vec2(0, 1), per), ph(i + vec2(1, 1), per), f.x), f.y);
}
float pf(vec2 p, float per) { // p over 0..1
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * pn(p * per, vec2(per)); per *= 2.0; a *= 0.5; }
  return s / 0.97;
}
// Cells: how far to the nearest border, which one, how far to its middle.
vec3 cells(vec2 p, float per, float loose) {
  vec2 i = floor(p), f = p - i, best = vec2(0.0);
  float d1 = 9.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y), c = i + g;
    vec2 r = g + 0.5 + (vec2(ph(c, vec2(per)), ph(c + 57.0, vec2(per))) - 0.5) * loose - f;
    float d = dot(r, r);
    if (d < d1) { d1 = d; best = r; id = ph(c + 21.0, vec2(per)); }
  }
  float e = 9.0;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 g = vec2(x, y), c = i + g;
    vec2 r = g + 0.5 + (vec2(ph(c, vec2(per)), ph(c + 57.0, vec2(per))) - 0.5) * loose - f;
    vec2 q = r - best;
    if (dot(q, q) > 1e-4) e = min(e, dot(0.5 * (best + r), normalize(q)));
  }
  return vec3(e, id, sqrt(d1));
}
// Rows of blocks: how far to the joint (in the row's height), which one, where in it.
vec4 rows(vec2 p, float n, float m, float loose) {
  float r = floor(p.y * n), fy = p.y * n - r;
  float x = p.x * m + (mod(r, 2.0) * 0.5 + (ph(vec2(r, 7.0), vec2(n)) - 0.5) * loose);
  float c = floor(x), fx = x - c;
  float a = (ph(vec2(c, r), vec2(m, n)) - 0.5) * loose * 0.6, b = (ph(vec2(c + 1.0, r), vec2(m, n)) - 0.5) * loose * 0.6;
  if (fx < a) { c -= 1.0; b = a; a = (ph(vec2(c, r), vec2(m, n)) - 0.5) * loose * 0.6; fx += 1.0; b += 1.0; }
  else if (fx > 1.0 + b) { c += 1.0; fx -= 1.0; a = b; b = 1.0 + (ph(vec2(c + 1.0, r), vec2(m, n)) - 0.5) * loose * 0.6; }
  else b += 1.0;
  float e = min(min(fx - a, b - fx) * n / m, min(fy, 1.0 - fy));
  return vec4(e, ph(vec2(c, r) + 31.0, vec2(m, n)), (fx - a) / (b - a), fy);
}
vec2 stuff(vec2 p) {
  int k = int(uLayer + 0.5);
  float n = pf(p, 8.0), f = pf(p + 0.37, 32.0);
  if (k == 0) {
    vec2 w = p + (vec2(pn(p * 6.0, vec2(6.0)), pn(p * 6.0 + 3.0, vec2(6.0))) - 0.5) * 0.02;
    vec3 c = cells(w * 10.0, 10.0, 0.78);
    // (Worn flat on top, and no two as high; the joints are narrow and deep.)
    return vec2(sqrt(smoothstep(0.015, 0.15, c.x)) * (0.70 + 0.24 * c.y) + 0.16 * (f - 0.5) + 0.08 * (n - 0.5), c.y);
  }
  if (k == 1) {
    vec4 c = rows(p + (n - 0.5) * 0.012, 5.0, 4.0, 0.75);
    return vec2(smoothstep(0.0, 0.07, c.x) * (0.78 + 0.16 * c.y) + 0.22 * (f - 0.5) + 0.1 * (n - 0.5), c.y);
  }
  if (k == 2) {
    vec4 c = rows(p + (vec2(n, f) - 0.5) * 0.03, 8.0, 5.0, 0.95);
    return vec2(sqrt(smoothstep(0.0, 0.32, c.x)) * (0.6 + 0.4 * c.y) + 0.22 * (f - 0.5), c.y);
  }
  if (k == 3) {
    vec4 c = rows(p, 4.0, 2.0, 0.25);
    return vec2(smoothstep(0.0, 0.05, c.x) * 0.8 + 0.12 * (f - 0.5) + 0.08 * (pn(p * vec2(24.0, 96.0), vec2(24.0, 96.0)) - 0.5), c.y);
  }
  if (k == 4) {
    float b = floor(p.x * 8.0), x = fract(p.x * 8.0), id = ph(vec2(b, 5.0), vec2(8.0));
    float end = abs(fract(p.y + id) - 0.5);
    float grain = pn(vec2(p.x * 96.0 + 3.0 * pn(vec2(p.x * 8.0, p.y * 4.0), vec2(8.0, 4.0)), p.y * 6.0), vec2(96.0, 6.0));
    float knot = smoothstep(0.10, 0.0, length((vec2(x, fract(p.y + id * 3.7)) - vec2(0.5, 0.5)) * vec2(0.5, 1.6)) - 0.03);
    return vec2(smoothstep(0.0, 0.09, min(x, 1.0 - x)) * mix(0.8, 1.0, smoothstep(0.0, 0.01, end)) * (0.66 + 0.34 * grain) - 0.25 * knot, id);
  }
  if (k == 5) {
    float r = floor(p.y * 10.0);
    float x = p.x * 9.0 + mod(r, 2.0) * 0.5, c = floor(x), id = ph(vec2(c, r), vec2(9.0, 10.0));
    float low = 0.16 * (ph(vec2(c, r) + 11.0, vec2(9.0, 10.0)) - 0.2);
    float y = fract(p.y * 10.0), gap = min(fract(x), 1.0 - fract(x));
    // (Where a shingle is short one sees the one below.)
    float h = y < low ? 0.12 : mix(1.0, 0.42, (y - low) / (1.0 - low));
    return vec2(h * mix(0.55, 1.0, smoothstep(0.0, 0.10, gap)) + 0.14 * (pn(p * vec2(80.0, 12.0), vec2(80.0, 12.0)) - 0.5), id);
  }
  if (k == 6) {
    float s = pn(vec2(p.x * 110.0 + 4.0 * n, p.y * 5.0), vec2(110.0, 5.0)) * 0.6 + pn(vec2(p.x * 56.0, p.y * 9.0), vec2(56.0, 9.0)) * 0.4;
    float rag = pn(vec2(p.x * 40.0, 1.0), vec2(40.0)) * 0.22 + pn(vec2(p.x * 9.0, 2.0), vec2(9.0)) * 0.12;
    float y = fract(p.y * 3.0 + rag);
    return vec2(0.25 + 0.55 * s + 0.24 * (1.0 - smoothstep(0.0, 0.85, y)) * smoothstep(0.0, 0.05, y), pn(p * vec2(14.0, 3.0), vec2(14.0, 3.0)));
  }
  if (k == 7) {
    float crack = 1.0 - smoothstep(0.0, 0.012, abs(pf(p + 0.11, 5.0) - 0.5)) * 1.0;
    return vec2(0.72 + 0.3 * (n - 0.5) + 0.2 * (f - 0.5) - 0.28 * crack * smoothstep(0.52, 0.66, n), n);
  }
  if (k == 8) {
    // Tufts, each leaning its own way.
    float h = 0.0;
    for (int i = 0; i < 3; i++) {
      float per = i == 0 ? 13.0 : i == 1 ? 19.0 : 27.0;
      vec3 c = cells(p * per + float(i) * 0.37, per, 0.95);
      vec2 q = p * per * 6.0;
      float a = c.y * 6.28;
      float blade = pn(floor(vec2(dot(q, vec2(cos(a), sin(a))) * 1.3, 0.0)) + c.y * 50.0, vec2(997.0));
      h = max(h, (1.0 - 0.9 * c.z) * (0.55 + 0.45 * blade) * (0.7 + 0.3 * c.y));
    }
    return vec2(clamp(h * 1.15 + 0.2 * (f - 0.5), 0.0, 1.0), n);
  }
  if (k == 9) {
    vec3 c = cells(p * 17.0, 17.0, 0.95);
    float peb = step(0.62, c.y) * smoothstep(0.05, 0.3, c.x);
    return vec2(0.4 + 0.5 * (n - 0.5) + 0.45 * (f - 0.5) + 0.34 * peb, mix(n, 0.95, peb));
  }
  if (k == 10) {
    vec3 a = cells(p * 11.0, 11.0, 0.95), b = cells(p * 17.0 + 0.5, 17.0, 0.95);
    float ha = (1.0 - a.z * 1.15) * (0.6 + 0.4 * a.y), hb = (1.0 - b.z * 1.2) * (0.5 + 0.4 * b.y);
    return vec2(clamp(max(ha, hb) * 1.15 + 0.12, 0.0, 1.0), ha > hb ? a.y : b.y);
  }
  if (k == 11) {
    // Scales: each row lies over the one above it.
    float h = 0.0, id = 0.0;
    vec2 q = p * vec2(9.0, 11.0);
    for (int i = 1; i >= 0; i--) {
      float r = floor(q.y) + float(i);
      float x = q.x + mod(r, 2.0) * 0.5, c = floor(x);
      vec2 d = vec2(fract(x) - 0.5, (q.y - r) - 0.55) * vec2(1.0, 0.86);
      float l = length(d * vec2(1.0, d.y < 0.0 ? 1.0 : 0.35));
      if (l < 0.56) { h = 0.55 + 0.45 * smoothstep(0.56, 0.44, l) - 0.4 * clamp((q.y - r) * 0.5, 0.0, 1.0); id = ph(vec2(c, r), vec2(9.0, 11.0)); }
    }
    return vec2(h, id);
  }
  if (k == 12) {
    float w = p.x + 0.02 * pn(p * vec2(6.0, 4.0), vec2(6.0, 4.0));
    float s = abs(pn(vec2(w * 22.0, p.y * 3.0), vec2(22.0, 3.0)) * 2.0 - 1.0);
    return vec2(0.25 + 0.6 * smoothstep(0.0, 0.5, s) + 0.3 * (f - 0.5), n);
  }
  float th = 0.5 + 0.5 * sin(p.x * 6.2832 * 64.0) * sin(p.y * 6.2832 * 64.0);
  return vec2(0.6 + 0.12 * th + 0.45 * (pn(p * vec2(5.0, 3.0), vec2(5.0, 3.0)) - 0.5), n);
}
void main() {
  const float e = 1.0 / ${SIZE}.0;
  // (Called at one place: a compiler puts all of it in wherever it is called.)
  vec2 c = vec2(0.0);
  float x = 0.0, y = 0.0;
  for (int i = 0; i < 3; i++) {
    vec2 s = stuff(i == 0 ? vP : fract(vP + (i == 1 ? vec2(e, 0.0) : vec2(0.0, e))));
    if (i == 0) c = s; else if (i == 1) x = s.x; else y = s.x;
  }
  o = vec4(clamp(0.5 + (c.x - x) * 2.6, 0.0, 1.0), clamp(0.5 + (c.x - y) * 2.6, 0.0, 1.0), clamp(c.x, 0.0, 1.0), clamp(c.y, 0.0, 1.0));
}`;

export class Matter {
  tex: WebGLTexture | null = null;
  private readonly prog: Program;
  constructor(private readonly gl: GL) {
    this.prog = new Program(gl, 'matter', VS, FS);
  }
  *make(): Slow {
    const { gl } = this;
    if (this.tex) return;
    yield* until(() => this.prog.done);
    const tex = gl.createTexture()!;
    const A = gl.TEXTURE_2D_ARRAY;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(A, tex);
    gl.texStorage3D(A, Math.log2(SIZE) + 1, gl.RGBA8, SIZE, SIZE, LAYERS);
    gl.texParameteri(A, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(A, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(A, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(A, gl.TEXTURE_WRAP_T, gl.REPEAT);
    const vao = gl.createVertexArray()!;
    const fbo = gl.createFramebuffer()!;
    // (In strips: a card that is busy, or that has gone to rest, takes long over a whole one.)
    for (let i = 0; i < LAYERS * STRIPS; i++) {
      const k = Math.floor(i / STRIPS);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, k);
      gl.viewport(0, 0, SIZE, SIZE);
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(0, (i % STRIPS) * (SIZE / STRIPS), SIZE, SIZE / STRIPS);
      gl.bindVertexArray(vao);
      this.prog.use().set('uLayer', k);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindVertexArray(null);
      gl.disable(gl.SCISSOR_TEST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.finish();
      yield;
    }
    gl.deleteFramebuffer(fbo);
    gl.deleteVertexArray(vao);
    gl.bindTexture(A, tex);
    gl.generateMipmap(A);
    gl.finish();
    this.tex = tex;
    yield;
  }
  dispose(): void {
    if (this.tex) this.gl.deleteTexture(this.tex);
    this.tex = null;
    this.prog.dispose();
  }
}
