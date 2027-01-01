// The fog on the flat map: dark ink that lies like a mist where nobody has been. A picture laid
// over the finished map, under the characters: soft and cloudy at the edge, the rooms beside a pen's faint
// outline, and from afar lines along the edge, as along the shores of an old map.
//
// It lifts from a room that is entered: thinner from where the character stands and outwards, with an uneven
// front. Each cell of the map says what it was, what it becomes, how far it has come and from where
// (field.ts `lifts`); `cell` makes the front of it. The clouds lie still on the map.

import { DIR_COUNT, DOOR_FLAG, EXIT_FLAG, type MapData } from '../../../src/map/model';
import { type View, pxPerRoom } from '../../../src/map/view';
import { type GL, Mesh, Program, texture } from '../map3d/gl';
import type { Field } from './field';

/** The clouds in the dark: as large at every zoom, rooms = 2 ** n for so many CSS px. */
const EACH = 13;
/** From here the clouds at the edge begin to be too small to see, and here there is a plain edge and the lines around it, CSS px a room. */
const NEAR_FROM = 17;
const NEAR_TO = 9;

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
uniform vec4 uScale;    // dots a room, rooms a step of the clouds' size, how far to the next step, dots a CSS px
uniform float uLift;    // 1: the fog is gone
uniform float uHand;    // 1: near; 0: far out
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

/** `dark`: for the tiles where there is nothing but ink. */
const ink = (dark: boolean): string => /* glsl */ `#version 300 es
${dark ? '#define DARK' : ''}
${COMMON}
uniform sampler2D uPaper;
uniform highp sampler2D uSides, uCells;
uniform float uSketch; // how much of the rooms' outlines is seen
out vec4 o;
// What a number of the field is: x: open, y: a breath of what is there.
vec2 told(float v, bool room) {
  return vec2(room ? clamp((v - 0.41) / 0.38, 0.0, 1.0) : smoothstep(0.55, 0.75, v), smoothstep(0.16, 0.4, v));
}
// How a cell is at the place p: as it was before the front has come there, as it becomes after.
vec2 cell(ivec2 c, vec2 p) {
  vec4 t = texelFetch(uCells, c, 0);
  int code = int(t.a * 255.0 + 0.5);
  bool room = code >= 32;
  vec2 to = told(t.g, room);
  float age = t.b;
  if (age > 0.997) return to;
  float k;
  if (t.r > t.g) k = smoothstep(0.0, 1.0, age);
  else {
    code &= 31;
    vec2 d = p - uGrid.xy - vec2(c) - 0.5 - vec2(code % 5 - 2, code / 5 - 2);
    // Wisps: they are drawn outwards and curl as they go.
    float far = length(d), out_ = 1.0 - (1.0 - age) * (1.0 - age), turn = 1.5 * out_ * exp(-far * 0.9);
    vec2 q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * d * (1.0 - 0.38 * out_) + p - d;
    float level = max(0.0, log2(110.0 / uScale.x)); // (Cells differ: the card cannot tell how small it is.)
    vec2 w = textureLod(uPaper, q * 0.3 + 0.6, level).rg - 0.5;
    float n = textureLod(uPaper, q * 0.43 + w * 0.4, level).r - 0.5;
    k = smoothstep(0.0, 0.62, 2.35 * out_ + min(0.3, age * 3.0) - far + (n * 2.6 + w.x * 1.3) * min(1.0, age * 5.0));
    k = mix(k, 1.0, smoothstep(0.55, 1.0, age));
  }
  return mix(told(t.r, room), to, k);
}
// Between the cells they flow into each other.
vec2 around(vec2 p, vec2 by) {
  vec2 u = p + by - uGrid.xy - 0.5, i = floor(u), f = u - i;
  ivec2 c = ivec2(i);
  return mix(mix(cell(c, p), cell(c + ivec2(1, 0), p), f.x), mix(cell(c + ivec2(0, 1), p), cell(c + 1, p), f.x), f.y);
}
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
  vec2 p = uAt.xy + (gl_FragCoord.xy - uAt.zw) / uScale.x;
  float all = 1.0 - smoothstep(0.0, 1.0, uLift);
#ifdef DARK
  float a = 1.0, thin = 0.0, curl = 0.5;
#else
  // Clouds that fold into each other, as large as a room and smaller.
  vec2 w = texture(uPaper, p * 0.11).rg - 0.5;
  float n = texture(uPaper, p * 0.19 + w * 0.45).r - 0.5, curl = texture(uPaper, p.yx * 0.43 + w.yx * 0.8 + n * 0.2).r;
  vec2 see = around(p, (w + vec2(n, curl - 0.5)) * 0.62 * uHand);
  // A body, and a thin veil that reaches further in over what is seen.
  float soft = mix(0.09, 0.24, uHand), open = see.x + (n * 0.35 + (curl - 0.5) * 0.35) * uHand;
  float body = 1.0 - smoothstep(0.37 - soft, 0.37 + soft, open), veil = 1.0 - smoothstep(0.45, 0.85, open + (curl - 0.5) * 0.9);
  veil *= 0.32 * uHand * smoothstep(1.0, 0.8, see.x);
  float a = 1.0 - (1.0 - body) * (1.0 - veil), thin = a * (1.0 - a) * 4.0;
  a *= 1.0 - mix(0.3, 0.2, uHand) * see.y * (0.75 + 0.9 * curl * uHand);
  if (a < 0.004) discard;
#endif
  // The clouds in the dark are as large at every zoom, and lie still under the map.
  vec2 q = p / (uScale.y * 46.0);
  vec4 n0 = mix(texture(uPaper, q), texture(uPaper, q * 0.5), uScale.z);
  vec4 m = mix(texture(uPaper, q * 2.3 + 0.31 + n0.r * 0.2), texture(uPaper, q * 1.15 + 0.31 + n0.r * 0.2), uScale.z);
  // Not black: ink in water, in folds.
  float wash = smoothstep(0.3, 0.78, n0.r * 0.6 + m.r * 0.4);
  vec3 c = mix(vec3(0.024, 0.025, 0.031), vec3(0.092, 0.092, 0.102), wash) * (1.0 + 0.3 * (m.b - 0.5));
  c += vec3(0.075, 0.077, 0.088) * thin * uHand * smoothstep(0.35, 0.75, curl);
#ifndef DARK
  vec3 pen = vec3(0.62, 0.53, 0.4);
  // The rooms beside: their outlines, by a light pen that lifts now and then.
  if (uSketch > 0.0) {
    vec2 h = p + (texture(uPaper, p * 0.4).gr - 0.5) * 0.07;
    vec2 k = floor(h - uGrid.xy), f = h - uGrid.xy - k;
    int s = int(texelFetch(uSides, ivec2(k), 0).r * 255.0 + 0.5);
    vec2 v = cell(ivec2(k), p);
    if ((s & 16) != 0 && v.y > 0.02 && v.x < 0.98) {
      float line = 0.0, r = 0.55 * uScale.w;
      vec4 d = vec4(1.0 - f.y, f.y, 1.0 - f.x, f.x) - 0.045; // N S E W
      for (int i = 0; i < 4; i++) {
        float along = i < 2 ? f.x : f.y;
        float on = (s >> i & 1) != 0 ? 1.0 : 0.22 * step(0.5, fract(along * 5.0));
        line = max(line, on * smoothstep(r + 0.6, r - 0.6, abs(d[i] * uScale.x)));
      }
      c = mix(c, pen, line * uSketch * (0.42 + 0.4 * m.r) * v.y * (1.0 - v.x));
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
    c = mix(c, pen, lines * (0.65 + 0.6 * n0.g) * (1.0 - uHand));
  }
#endif
  o = vec4(c, 1.0) * a * all;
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
  private readonly ink: Program;
  private readonly dark: Program;
  private paper: WebGLTexture | null = null;
  private cells: WebGLTexture | null = null;
  private sides: { tex: WebGLTexture; layer: number } | null = null;

  constructor(private readonly gl: GL, private readonly map: MapData) {
    this.quad = new Mesh(gl, [[0, 2]], new Float32Array([-1, -1, 3, -1, -1, 3]));
    this.none = gl.createVertexArray()!;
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
  private cellsOf(f: Field): WebGLTexture {
    const { gl } = this;
    const part = f.takenLifts(!this.cells);
    if (!this.cells) return (this.cells = texture(gl, { w: f.w, h: f.h, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data: f.lifts, filter: gl.NEAREST }));
    if (part) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.cells);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, part.x, part.y, part.w, part.h, gl.RGBA, gl.UNSIGNED_BYTE, part.data);
    }
    return this.cells;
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
    const cells = this.cellsOf(f);
    // The clouds' size, rooms: a power of two, and on to the next as the map is zoomed.
    const size = Math.log2((EACH * 2) / px);
    const whole = Math.floor(size);
    const each = 2 ** whole;
    const ease = (a: number, b: number, v: number): number => ((t) => t * t * (3 - 2 * t))(Math.min(1, Math.max(0, (v - a) / (b - a))));
    const hand = ease(NEAR_TO, NEAR_FROM, px);
    const common = (p: Program): Program => {
      p.use().tex('uFog', 0, o.tex).set('uGrid', f.x0, f.y0, f.w, f.h).set('uAt', view.x, view.y, w / 2, h / 2).set('uScale', dots, each, size - whole, dpr).set('uLift', o.lift).set('uHand', hand);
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

    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    tiles(common(this.dark).tex('uPaper', 2, paper), 0);
    tiles(common(this.ink).tex('uCells', 1, cells).tex('uPaper', 2, paper).tex('uSides', 3, sides).set('uSketch', ease(9, 20, px)), 1);
    gl.activeTexture(gl.TEXTURE0);
  }
  dispose(): void {
    const { gl } = this;
    this.quad.dispose();
    gl.deleteVertexArray(this.none);
    for (const p of [this.ink, this.dark]) p.dispose();
    if (this.cells) gl.deleteTexture(this.cells);
    if (this.paper) gl.deleteTexture(this.paper);
    if (this.sides) gl.deleteTexture(this.sides.tex);
  }
}
