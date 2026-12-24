// The fog on the flat map: what is not seen is not drawn yet. A picture laid
// over the finished map, under the characters, in two steps:
//
// 1. How much ink covers each dot (`mask`): all of it where nobody has been, none where it is seen. The
//    picture's light falls off over the last of a seen room and a quarter of a room beyond, and there
//    lie the strokes of a pen, in small groups (STROKE_VS). A room just entered is drawn: its outline, then
//    light strokes that grow over it, then its colour (`cellq`), as fast as the field (field.ts) grows.
// 2. The ink's own look (INK): paper in the dark, a pen's outline of the rooms beside, and
//    from afar lines along the edge, as along the shores of an old map.
//
// Strokes and paper follow the map when it is moved and keep their size at every zoom.

import { DIR_COUNT, DOOR_FLAG, EXIT_FLAG, type MapData } from '../../../src/map/model';
import { type View, pxPerRoom } from '../../../src/map/view';
import { type GL, Mesh, Program, texture } from '../map3d/gl';
import type { Field } from './field';

/** Between two groups of strokes, CSS px: from this to twice this, by the zoom; and how many are in one. */
const EACH = 13;
const GROUP = 7;
/** From here strokes begin to be too large for the rooms, and here they are gone, CSS px a room. */
const HAND_FROM = 17;
const HAND_TO = 9;

const FULL = /* glsl */ `#version 300 es
layout(location = 0) in vec2 aAt;
void main() { gl_Position = vec4(aAt, 0.0, 1.0); }`;

const PAPER = 256;
/** Noise that meets at its edges: r slow and soft, g fibres, b grain. */
const PAPER_FS = /* glsl */ `#version 300 es
precision highp float;
out vec4 o;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float grad(vec2 c, vec2 d, vec2 n, float seed) {
  float a = 6.2831853 * hash(mod(c, n) + seed);
  return dot(vec2(cos(a), sin(a)), d);
}
float noise(vec2 p, vec2 n, float seed) {
  p *= n;
  vec2 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(grad(i, f, n, seed), grad(i + vec2(1, 0), f - vec2(1, 0), n, seed), u.x),
    mix(grad(i + vec2(0, 1), f - vec2(0, 1), n, seed), grad(i + 1.0, f - 1.0, n, seed), u.x), u.y);
}
void main() {
  vec2 p = gl_FragCoord.xy / ${PAPER}.0;
  float a = 0.0, b = 0.0, k = 0.5;
  for (int i = 0; i < 4; i++) {
    float n = float(3 << i);
    a += k * noise(p, vec2(n), 7.0 * float(i)) * 1.5;
    b += k * noise(p, vec2(n * 2.0, n * 5.0), 50.0 + 7.0 * float(i)) * 1.5;
    k *= 0.5;
  }
  o = vec4(0.5 + 0.8 * a, 0.5 + 0.9 * b, 0.5 + noise(p, vec2(96.0), 90.0), 1.0);
}`;

const COMMON = /* glsl */ `
precision highp float;
uniform highp sampler2D uFog;
uniform vec4 uGrid;     // x0, y0, w, h
uniform vec4 uAt;       // the middle of the picture on the map, half its size in dots
uniform vec4 uScale;    // dots a room, rooms between two groups of strokes, how far to the next size, dots a CSS px
uniform float uLift;    // 1: the fog is gone
uniform float uHand;    // 1: strokes; 0: far out, there are none
uniform highp sampler2D uSides;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// How far a cell has been drawn: 0 not begun .. 1 all of it.
bool isRoom(ivec2 c) { return (int(texelFetch(uSides, c, 0).r * 255.0 + 0.5) & 16) != 0; }
float cellq(ivec2 c) {
  float v = texelFetch(uFog, c, 0).r;
  if (v <= 0.41 || v >= 0.8) return v < 0.5 ? 0.0 : 1.0;
  return isRoom(c) ? clamp((v - 0.41) / 0.38, 0.0, 1.0) : smoothstep(0.55, 0.75, v);
}
float colored(float q) { return smoothstep(0.5, 1.0, q); }
// How far it is to the edge of what is seen, rooms (inside: more than 0): without the cells that are being drawn, and with them; and how far those are.
vec3 edge(vec2 p) {
  vec2 k = p - uGrid.xy, i = floor(k), f = k - i;
  float inOld = 1.0, outOld = 1.0, inNew = 1.0, outNew = 1.0, at = 9.0, q = 1.0;
  // (The four nearest: nobody asks further than half a room.)
  ivec2 to = ivec2(f.x < 0.5 ? -1 : 1, f.y < 0.5 ? -1 : 1);
  for (int n = 0; n < 4; n++) {
    ivec2 by = to * ivec2(n & 1, n >> 1);
    float c = cellq(ivec2(i) + by), d = length(max(abs(f - vec2(by) - 0.5) - 0.5, 0.0));
    if (c > 0.995) outOld = min(outOld, d); else inOld = min(inOld, d);
    if (c > 0.0) outNew = min(outNew, d); else inNew = min(inNew, d);
    if (c > 0.0 && c <= 0.995 && d < at) { at = d; q = c; }
  }
  return vec3(outOld > 0.0 ? -outOld : inOld, outNew > 0.0 ? -outNew : inNew, q);
}
`;

/** The picture in tiles: what is dark or seen all over is known by looking at the field from afar, and costs next to nothing. */
const TILE = 64;
const TILES_VS = /* glsl */ `#version 300 es
${COMMON}
uniform int uAcross;
uniform float uWhat;    // 0: the tiles nothing of is seen in; 1: those that are neither that nor clear
uniform float uFrom;    // how far around it something seen tells, as a size of the field's card
void main() {
  int id = gl_VertexID / 6, k = gl_VertexID % 6;
  vec2 c = vec2(float(id % uAcross), float(id / uAcross)) * ${TILE}.0;
  float t = ${TILE}.0 / uScale.x, level = max(ceil(log2(t)), uFrom);
  vec2 a = uAt.xy + (c - uAt.zw) / uScale.x;
  float low = 1.0, high = 0.0;
  for (int i = 0; i < 9; i++) {
    vec2 q = a + vec2(float(i % 3), float(i / 3)) * 0.5 * t;
    float v = textureLod(uFog, (q - uGrid.xy) / uGrid.zw, level).r;
    low = min(low, v);
    high = max(high, v);
  }
  bool dark = high < 0.002, clear = low > 0.998;
  bool mine = uWhat < 0.5 ? dark : !dark && !clear;
  vec2 e = vec2(k == 1 || k == 2 || k == 4 ? 1.0 : 0.0, k == 2 || k == 4 || k == 5 ? 1.0 : 0.0);
  gl_Position = mine ? vec4((c + e * ${TILE}.0) / uAt.zw - 1.0, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;

const COVER = /* glsl */ `#version 300 es
${COMMON}
uniform sampler2D uPaper;
out vec4 o;
float light(float d) { return smoothstep(mix(-0.08, -0.25, uHand), mix(0.08, 0.24, uHand), d); }
void main() {
  vec2 p = uAt.xy + (gl_FragCoord.xy - uAt.zw) / uScale.x;
  vec3 e = edge(p);
  float n = (texture(uPaper, p * 0.23).r - 0.5) * 0.16 * uHand;
  float clear = mix(light(e.x + n), light(e.y + n), colored(e.z));
  // Beside what is seen: a breath of what is there.
  float v = textureLod(uFog, (p - uGrid.xy) / uGrid.zw, 0.0).r;
  float cover = (1.0 - clear) * (1.0 - mix(0.3, 0.17, uHand) * smoothstep(0.16, 0.4, v));
  o = vec4(cover * (1.0 - smoothstep(0.0, 1.0, uLift)), 0.0, 0.0, 1.0);
}`;

const STROKE_VS = /* glsl */ `#version 300 es
${COMMON}
uniform int uFirstX, uFirstY, uAcross; // the first of the groups' squares, and how many beside each other
out vec3 vAt;           // along (0..1), across (dots), its bend (dots)
out vec4 vInk;          // half its width (dots), how far it has been drawn, dark, light
void main() {
  int k = gl_VertexID, id = gl_InstanceID, n = id % ${GROUP}, g = id / ${GROUP};
  vec2 c = vec2(ivec2(uFirstX, uFirstY) + ivec2(g % uAcross, g / uAcross));
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  // Of every second row and column one goes as the map is zoomed out, and the rest grow.
  float here = mod(c.x, 2.0) < 0.5 && mod(c.y, 2.0) < 0.5 ? 1.0 : 1.0 - uScale.z;
  vec2 at = c * uScale.y, key = mod(at * 64.0, 4096.0);
  float v = textureLod(uFog, (at - uGrid.xy) / uGrid.zw, 0.0).r;
  if (here < 0.02 || v < 0.02) return;
  // In the middle of what is seen there are none.
  if (v > 0.998) {
    vec2 m = (at - uGrid.xy) / uGrid.zw, r = 0.75 / uGrid.zw;
    if (textureLod(uFog, m + r, 0.0).r + textureLod(uFog, m - r, 0.0).r + textureLod(uFog, m + vec2(r.x, -r.y), 0.0).r + textureLod(uFog, m + vec2(-r.x, r.y), 0.0).r > 3.99) return;
  }
  float px = uScale.y * uScale.x * (1.0 + uScale.z);   // dots between two groups, the same at every zoom
  float h1 = hash(key), h2 = hash(key + 17.3), h3 = hash(key + float(n) * 3.7 + 41.9), h4 = hash(key + float(n) * 5.3 + 73.1);
  // One slant for a group, by the edge; every third group crosses the others, nearer the dark.
  bool other = h1 > 0.62;
  float e = 0.5;
  vec2 q = (at - uGrid.xy) / uGrid.zw, dx = vec2(e, 0.0) / uGrid.zw, dy = vec2(0.0, e) / uGrid.zw;
  vec2 slope = vec2(textureLod(uFog, q + dx, 0.0).r - textureLod(uFog, q - dx, 0.0).r, textureLod(uFog, q + dy, 0.0).r - textureLod(uFog, q - dy, 0.0).r);
  vec2 lean = vec2(0.77, 0.64);
  if (dot(lean, slope) < 0.0) lean = -lean;
  vec2 dir = normalize(slope + lean * 0.12);
  float turn = (other ? -0.75 : 0.6) + (h2 - 0.5) * 0.3 + (h3 - 0.5) * 0.09;
  dir = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * dir;
  vec2 side = vec2(-dir.y, dir.x);
  float len = min(px * mix(0.75, 1.35, h4), 0.62 * uScale.x);
  vec2 mid = at + (side * (float(n) - ${(GROUP - 1) / 2}.0 + (h4 - 0.5) * 0.5) * px / ${GROUP}.0 + dir * (h3 - 0.5) * 0.35 * px + (vec2(h2, h1) - 0.5) * 0.4 * px) / uScale.x;
  float s = float(k & 1), t = float(k & 2) - 1.0;
  float half_ = 0.6 * uScale.w * mix(0.8, 1.15, h3), bend = len * mix(0.04, 0.09, h2);
  vec2 p = mid + (dir * (s - 0.5) * len + side * t * (half_ + bend + 1.0)) / uScale.x;
  // Dark over the light that falls off: nothing further out than a quarter of a room, little further in.
  vec3 d = edge(mid + dir * (s - 0.5) * len / uScale.x);
  float in_ = other ? 0.1 : 0.27;
  vec2 dark = smoothstep(vec2(-0.25), vec2(-0.14), d.xy) * smoothstep(vec2(in_), vec2(in_ - 0.2), d.xy);
  // Light in the room that is being drawn.
  ivec2 cell = ivec2(floor(mid - uGrid.xy));
  float now = isRoom(cell) ? cellq(cell) : 0.0;
  float drawn = now > 0.0 && now < 0.995 ? smoothstep(0.42 * h4 + (other ? 0.12 : 0.02), 0.42 * h4 + (other ? 0.42 : 0.32), now) : 0.0;
  float a = mix(dark.x, dark.y, colored(d.z)) * uHand * here * (1.0 - uLift);
  vAt = vec3(s, t * (half_ + bend + 1.0), bend);
  vInk = vec4(half_, drawn > 0.0 ? drawn : 1.0, a, (drawn > 0.0 ? 1.0 : 0.0) * here * uHand);
  gl_Position = vec4((p - uAt.xy) * uScale.x / uAt.zw, 0.0, 1.0);
}`;
const STROKE_FS = /* glsl */ `#version 300 es
precision highp float;
in vec3 vAt;
in vec4 vInk;
out vec4 o;
void main() {
  // As wide all the way, a little less pressed where it ends; bent once.
  float s = vAt.x, y = vAt.y - vAt.z * (4.0 * s * (1.0 - s) - 0.5);
  float w = vInk.x * smoothstep(0.0, 0.06, s) * mix(0.7, 1.0, smoothstep(1.0, 0.75, s));
  float a = smoothstep(0.6, -0.6, abs(y) - w) * smoothstep(vInk.y, vInk.y - 0.04, s);
  if (a < 0.01) discard;
  o = vec4(a * vInk.z * 0.85, a * vInk.w, 0.0, 0.0);
}`;

/** `dark`: for the tiles where there is nothing but ink. */
const ink = (dark: boolean): string => /* glsl */ `#version 300 es
${dark ? '#define DARK' : ''}
${COMMON}
uniform sampler2D uMask, uPaper;
uniform float uSketch; // how much of the rooms' outlines is seen
out vec4 o;
float smoothed(vec2 p, float level) {
  vec2 size = vec2(textureSize(uFog, int(level)));
  vec2 u = (p - uGrid.xy) / uGrid.zw * size - 0.5;
  vec2 i = floor(u), f = u - i, g = 1.0 - f;
  vec2 w0 = g * g * g / 6.0, w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0, w3 = f * f * f / 6.0, w2 = 1.0 - w0 - w1 - w3;
  vec2 a = w0 + w1, b = w2 + w3;
  vec2 s = (i - 0.5 + w1 / a) / size, t = (i + 1.5 + w3 / b) / size;
  return mix(mix(textureLod(uFog, s, level).r, textureLod(uFog, vec2(t.x, s.y), level).r, b.x), mix(textureLod(uFog, vec2(s.x, t.y), level).r, textureLod(uFog, t, level).r, b.x), b.y);
}
void main() {
#ifdef DARK
  float a = 1.0 - smoothstep(0.0, 1.0, uLift);
#else
  vec2 mask = texelFetch(uMask, ivec2(gl_FragCoord.xy), 0).rg;
  float a = mask.r;
  if (a < 0.004) discard;
#endif
  vec2 p = uAt.xy + (gl_FragCoord.xy - uAt.zw) / uScale.x;
  // The paper is as large at every zoom, and lies still under the map.
  vec2 q = p / (uScale.y * 46.0);
  vec4 n = mix(texture(uPaper, q), texture(uPaper, q * 0.5), uScale.z), m = mix(texture(uPaper, q * 3.7 + 0.31), texture(uPaper, q * 1.85 + 0.31), uScale.z);
  // Not black: ink that dried in washes on paper, with the fibres showing.
  float wash = smoothstep(0.3, 0.78, n.r * 0.72 + m.r * 0.28);
  vec3 c = mix(vec3(0.029, 0.029, 0.034), vec3(0.1, 0.093, 0.09), wash) * (0.95 + 0.3 * (m.g - 0.5) + 0.5 * (m.b - 0.5));
#ifndef DARK
  vec3 pen = vec3(0.62, 0.53, 0.4);
  c = mix(c, pen, mask.g * 0.75);
  // The rooms beside: their outlines, by a light pen that lifts now and then.
  if (uSketch > 0.0) {
    vec2 h = p + (vec2(n.g, m.r) - 0.5) * 0.07;
    vec2 k = floor(h - uGrid.xy), f = h - uGrid.xy - k;
    int s = int(texelFetch(uSides, ivec2(k), 0).r * 255.0 + 0.5);
    float v = texelFetch(uFog, ivec2(k), 0).r;
    if ((s & 16) != 0 && v > 0.1) {
      float line = 0.0, r = 0.55 * uScale.w;
      vec4 d = vec4(1.0 - f.y, f.y, 1.0 - f.x, f.x) - 0.045; // N S E W
      for (int i = 0; i < 4; i++) {
        float along = i < 2 ? f.x : f.y, w = hash(k + float(i) * 7.7);
        float on = (s >> i & 1) != 0 ? 1.0 : 0.22 * step(0.5, fract(along * 5.0));
        // It is drawn as the room comes into sight.
        on *= step(abs(along - 0.5), 0.56 * smoothstep(0.08 + 0.12 * w, 0.4, v));
        line = max(line, on * smoothstep(r + 0.6, r - 0.6, abs(d[i] * uScale.x)));
      }
      c = mix(c, pen, line * uSketch * (0.42 + 0.4 * m.r) * (1.0 + 0.8 * smoothstep(0.42, 0.6, v)) * (1.0 - colored(cellq(ivec2(k)))));
    }
  }
  // Far out the land one knows lies in the dark like a drawn coast.
  if (uHand < 1.0) {
    float wide = clamp(log2(26.0 * uScale.w / uScale.x), 0.0, 5.0), i = floor(wide);
    float w = mix(smoothed(p, i), smoothed(p, i + 1.0), wide - i) + (m.r - 0.5) * 0.05;
    float slope = max(1e-4, length(vec2(dFdx(w), dFdy(w)))) / uScale.w;
    float lines = 0.0;
    for (int j = 0; j < 3; j++) {
      float lv = j == 0 ? 0.3 : j == 1 ? 0.17 : 0.085;
      lines = max(lines, (1.0 - smoothstep(0.25, 1.1, abs(w - lv) / slope)) * (j == 0 ? 0.9 : j == 1 ? 0.55 : 0.3));
    }
    c += vec3(0.05, 0.041, 0.03) * smoothstep(0.02, 0.4, w) * (1.0 - uHand);
    c = mix(c, pen, lines * (0.65 + 0.6 * m.g) * (1.0 - uHand));
  }
#endif
  o = vec4(c * a, a);
}`;

/** The sides of the rooms on a floor, a cell each: 1 N, 2 S, 4 E, 8 W closed (a hidden door too: it is not told), 16: a room. */
export function sidesOf(map: MapData, layer: number, f: { x0: number; y0: number; w: number; h: number }): Uint8Array {
  const out = new Uint8Array(f.w * f.h);
  for (let r = 0; r < map.roomCount; r++) {
    if (map.z[r] !== layer) continue;
    let s = 16;
    for (let d = 0; d < 4; d++) {
      const e = r * DIR_COUNT + d;
      const flags = map.exitFlags[e]!;
      if (!(flags & EXIT_FLAG.EXIT) || flags & EXIT_FLAG.DOOR) s |= 1 << d;
    }
    out[(map.y[r]! - f.y0) * f.w + map.x[r]! - f.x0] = s;
  }
  return out;
}

export class Veil {
  private readonly quad: Mesh;
  private readonly none: WebGLVertexArrayObject;
  private readonly cover: Program;
  private readonly stroke: Program;
  private readonly ink: Program;
  private readonly dark: Program;
  private paper: WebGLTexture | null = null;
  private mask: { fbo: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number } | null = null;
  private sides: { tex: WebGLTexture; layer: number } | null = null;

  constructor(private readonly gl: GL, private readonly map: MapData) {
    this.quad = new Mesh(gl, [[0, 2]], new Float32Array([-1, -1, 3, -1, -1, 3]));
    this.none = gl.createVertexArray()!;
    this.cover = new Program(gl, 'fog, cover', TILES_VS, COVER);
    this.stroke = new Program(gl, 'fog, strokes', STROKE_VS, STROKE_FS);
    this.ink = new Program(gl, 'fog, ink', TILES_VS, ink(false));
    this.dark = new Program(gl, 'fog, dark', TILES_VS, ink(true));
  }

  private onto(tex: WebGLTexture): WebGLFramebuffer {
    const { gl } = this;
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return fbo;
  }
  /** Drawn once by the graphics card; another picture is bound after. */
  private paperOf(): WebGLTexture {
    if (this.paper) return this.paper;
    const { gl } = this;
    const t = (this.paper = texture(gl, { w: PAPER, h: PAPER, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data: null, repeat: true }));
    const fbo = this.onto(t);
    gl.viewport(0, 0, PAPER, PAPER);
    const p = new Program(gl, 'fog, paper', FULL, PAPER_FS);
    p.use();
    this.quad.draw();
    p.dispose();
    gl.deleteFramebuffer(fbo);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    return t;
  }
  private maskOf(w: number, h: number): NonNullable<Veil['mask']> {
    const { gl, mask } = this;
    if (mask?.w === w && mask.h === h) return mask;
    this.drop();
    const tex = texture(gl, { w, h, inner: gl.RG8, format: gl.RG, type: gl.UNSIGNED_BYTE, data: null, filter: gl.NEAREST });
    return (this.mask = { fbo: this.onto(tex), tex, w, h });
  }
  private drop(): void {
    if (!this.mask) return;
    this.gl.deleteFramebuffer(this.mask.fbo);
    this.gl.deleteTexture(this.mask.tex);
    this.mask = null;
  }
  private sidesAt(layer: number, f: Field): WebGLTexture {
    if (this.sides?.layer === layer) return this.sides.tex;
    const { gl } = this;
    if (this.sides) gl.deleteTexture(this.sides.tex);
    const tex = texture(gl, { w: f.w, h: f.h, inner: gl.R8, format: gl.RED, type: gl.UNSIGNED_BYTE, data: sidesOf(this.map, layer, f), filter: gl.NEAREST });
    this.sides = { tex, layer };
    return tex;
  }

  /** Over the whole picture that is bound, `w` x `h` dots. `lift` 1: no fog at all. */
  draw(o: { tex: WebGLTexture; field: Field; view: View; w: number; h: number; dpr: number; lift: number }): void {
    const { gl } = this;
    const { field: f, view, w, h, dpr } = o;
    const px = pxPerRoom(view.zoom, view.layer);
    const dots = px * dpr;
    const paper = this.paperOf();
    const sides = this.sidesAt(view.layer, f);
    const mask = this.maskOf(w, h);
    // Rooms between two groups: a power of two, so that the same ones are there at the next size.
    const size = Math.log2((EACH * 2) / px);
    const whole = Math.floor(size);
    const each = 2 ** whole;
    const ease = (a: number, b: number, v: number): number => ((t) => t * t * (3 - 2 * t))(Math.min(1, Math.max(0, (v - a) / (b - a))));
    const hand = ease(HAND_TO, HAND_FROM, px);
    const common = (p: Program): Program => {
      p.use().tex('uFog', 0, o.tex).tex('uSides', 3, sides).set('uGrid', f.x0, f.y0, f.w, f.h).set('uAt', view.x, view.y, w / 2, h / 2).set('uScale', dots, each, size - whole, dpr).set('uLift', o.lift).set('uHand', hand);
      return p;
    };

    const across = Math.ceil(w / TILE);
    // Far out the lines along the edge reach further than the edge.
    const from = hand < 1 ? Math.min(5, Math.max(0, Math.log2((26 * dpr) / dots))) + 1.5 : 0;
    const tiles = (p: Program, what: number): void => {
      p.int('uAcross', across).set('uWhat', what).set('uFrom', from);
      gl.bindVertexArray(this.none);
      gl.drawArrays(gl.TRIANGLES, 0, across * Math.ceil(h / TILE) * 6);
    };

    gl.bindFramebuffer(gl.FRAMEBUFFER, mask.fbo);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND);
    tiles(common(this.cover).tex('uPaper', 2, paper), 1);
    if (hand > 0) {
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_COLOR, gl.ONE, gl.ONE_MINUS_SRC_COLOR);
      const over = 2;
      const [x0, y0] = [Math.floor((view.x - w / 2 / dots) / each) - over, Math.floor((view.y - h / 2 / dots) / each) - over];
      const [nx, ny] = [Math.ceil(w / dots / each) + 2 * over + 1, Math.ceil(h / dots / each) + 2 * over + 1];
      common(this.stroke).int('uFirstX', x0).int('uFirstY', y0).int('uAcross', nx);
      gl.bindVertexArray(this.none);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nx * ny * GROUP);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    tiles(common(this.dark).tex('uPaper', 2, paper), 0);
    tiles(common(this.ink).tex('uMask', 1, mask.tex).tex('uPaper', 2, paper).set('uSketch', ease(9, 20, px)), 1);
    gl.activeTexture(gl.TEXTURE0);
  }
  dispose(): void {
    const { gl } = this;
    this.quad.dispose();
    gl.deleteVertexArray(this.none);
    for (const p of [this.cover, this.stroke, this.ink, this.dark]) p.dispose();
    this.drop();
    if (this.paper) gl.deleteTexture(this.paper);
    if (this.sides) gl.deleteTexture(this.sides.tex);
  }
}
