// The flat map with its layers lit (core/map-layers.ts): the web client's
// renderer and two draws of its own, each one triangle over the picture.
//
// Near, under the walls and signs: what is not lit steps back, a lit room
// is washed in its layer's colour, in bands where it has several, with a
// line round what hangs together. From afar, over the rooms: soft patches
// that never get smaller than the eye can find, so that a region shows
// where a room would be a dot. Between the two one fades into the other.

import type { MapData } from '../../../src/map/model';
import { type RGBA, isTransparentBackground } from '../../../src/map/render/palette';
import type { RoomLayers } from '../../../src/map/render/renderer';
import { WebGLMapRenderer } from '../../../src/map/render/webgl';
import type { View } from '../../../src/map/view';
import { type Grid, LEVELS, REACH, gridOf, lightSlices } from './light-grid';

/** Most layers at once (the uniforms' room; the menu has fewer). */
export const MAX_LIT = 16;
/** CSS px a room: from here the rooms are lit one by one, to here only as patches. */
const NEAR_PX = 17;
const FAR_PX = 9;
/** The least reach of a room's patch, CSS px. */
const PATCH_PX = 4;

const VS = /* glsl */ `#version 300 es
uniform vec4 uView;
uniform float uW;
out vec2 vAt;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0;
  vAt = p * uW / uView.zw + uView.xy;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const FS = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DArray;
uniform sampler2DArray uGrid;
uniform vec4 uBox;             // the grid's first square and its size
uniform vec4 uColors[${MAX_LIT}];
uniform int uCount;
uniform int uGround;           // its picture, or -1
uniform float uLevel;          // -1: the rooms as they are; else the soft grid, 0 and up
uniform float uShare;          // of this draw, 0..1
uniform float uPx;             // device px a room
uniform float uDpr;
in vec2 vAt;
out vec4 oColor;

const float EDGE = 0.28;

float raw(ivec2 c, int i) {
  if (any(lessThan(c, ivec2(0))) || any(greaterThanEqual(c, ivec2(uBox.zw)))) return 0.0;
  return texelFetch(uGrid, ivec3(c, (i >> 2) * ${LEVELS}), 0)[i & 3];
}
// A smooth curve through the squares: four looks where the plain one would show their corners.
vec4 soft(vec2 at, float slice) {
  vec2 p = at - 0.5;
  vec2 f = fract(p);
  p = floor(p);
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0;
  vec2 w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0;
  vec2 w3 = f * f * f / 6.0;
  vec2 w2 = 1.0 - w0 - w1 - w3;
  vec2 a = w0 + w1;
  vec2 b = w2 + w3;
  vec2 lo = (p - 0.5 + w1 / a) / uBox.zw;
  vec2 hi = (p + 1.5 + w3 / b) / uBox.zw;
  return a.y * (a.x * texture(uGrid, vec3(lo, slice)) + b.x * texture(uGrid, vec3(hi.x, lo.y, slice)))
       + b.y * (a.x * texture(uGrid, vec3(lo.x, hi.y, slice)) + b.x * texture(uGrid, vec3(hi, slice)));
}

vec4 ground(vec2 at) {
  ivec2 c = ivec2(floor(at));
  if (any(lessThan(c, ivec2(0))) || any(greaterThanEqual(c, ivec2(uBox.zw)))) return vec4(0.0);
  return texelFetch(uGrid, ivec3(c, uGround), 0);
}

vec4 near(vec2 at) {
  ivec2 c = ivec2(floor(at));
  vec2 f = fract(at);
  int on[${MAX_LIT}];
  int n = 0;
  for (int i = 0; i < uCount; i++) if (raw(c, i) > 0.0) on[n++] = i;
  if (n == 0) return vec4(0.0);
  // Leaning bands, two of each colour across a room.
  float t = (f.x + f.y) * float(n);
  float at1 = floor(t);
  int here = int(at1) % n;
  vec3 col = uColors[on[here]].rgb;
  float px = float(n) * 1.41 / uPx;
  if (n > 1) {
    vec3 next = uColors[on[(here + 1) % n]].rgb;
    col = mix(col, next, smoothstep(1.0 - px, 1.0, t - at1));
  }
  // The line round it: where the room beside is not of the same layer.
  float line = 0.0;
  float wide = max(1.4 * uDpr, uPx * 0.045) / uPx;
  vec4 d = vec4(f.y, 1.0 - f.y, 1.0 - f.x, f.x);
  ivec2 way[4] = ivec2[4](ivec2(0, -1), ivec2(0, 1), ivec2(1, 0), ivec2(-1, 0));
  int who = on[here];
  for (int k = 0; k < 4; k++) if (raw(c + way[k], who) == 0.0) line = max(line, 1.0 - smoothstep(wide, wide + 1.0 / uPx, d[k]));
  float a = mix(0.52, 0.95, line);
  return vec4(mix(col, col * 0.35 + 0.65, line * 0.35), a);
}

vec4 far(vec2 at) {
  float lo = floor(uLevel);
  float mid = uLevel - lo;
  float edge = 0.0;
  vec3 rim = vec3(0.0);
  vec4 v;
  float inside[${MAX_LIT}];
  float part[${MAX_LIT}];
  float all = 0.0;
  for (int i = 0; i < uCount; i++) {
    if ((i & 3) == 0) {
      float s = float((i >> 2) * ${LEVELS}) + 1.0;
      v = mix(soft(at, s + lo), soft(at, s + min(lo + 1.0, ${(REACH.length - 1).toFixed(1)})), mid);
    }
    float q = v[i & 3];
    float per = max(fwidth(q), 1e-4);
    float off = (q - EDGE) / per;
    inside[i] = smoothstep(-0.7, 0.7, off) * mix(0.3, 0.8, smoothstep(EDGE, 0.95, q));
    // (What is weak here gives way.)
    part[i] = inside[i] * inside[i];
    all += part[i];
    float e = 1.0 - smoothstep(0.45 * uDpr, 0.45 * uDpr + 1.0, abs(off));
    if (e > edge) { edge = e; rim = uColors[i].rgb; }
  }
  // From very far only the outline of them all is drawn, or the lines would cover what they are round.
  float most = 0.0;
  for (int i = 0; i < uCount; i++) most = max(most, inside[i]);
  edge *= mix(1.0 - smoothstep(0.2, 0.4, most), 1.0, smoothstep(2.5, 5.0, uPx / uDpr));
  if (all <= 0.0 && edge <= 0.0) return vec4(0.0);
  // Where patches lie over each other they share the ground in leaning bands, each as wide as it is strong.
  vec2 px = gl_FragCoord.xy / uDpr;
  float t = fract((px.x - px.y) / 11.0) * all;
  vec4 c = vec4(rim, 0.0);
  float soften = all / 11.0 / uDpr;
  float from = 0.0;
  for (int i = 0; i < uCount; i++) {
    if (part[i] <= all * 0.07) { from += part[i]; continue; }
    float own = part[i] >= all * 0.93 ? 1.0 : smoothstep(from - soften, from + soften, t) * (1.0 - smoothstep(from + part[i] - soften, from + part[i] + soften, t));
    c.rgb = mix(c.rgb, uColors[i].rgb, c.a > 0.0 ? own : 1.0);
    c.a = max(c.a, inside[i] * own);
    from += part[i];
  }
  return vec4(mix(c.rgb, rim, edge), max(c.a, edge * 0.85));
}

void main() {
  vec2 at = vAt - uBox.xy;
  vec4 c = uGround >= 0 && uLevel < -1.5 ? ground(at) : uLevel < 0.0 ? near(at) : far(at);
  c.a *= uShare;
  if (c.a < 0.003) discard;
  oColor = c;
}`;

const VEIL_FS = /* glsl */ `#version 300 es
precision highp float;
uniform vec4 uColor;
out vec4 oColor;
void main() { oColor = uColor; }`;

type GL = WebGL2RenderingContext;
type Program = { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> };

function program(gl: GL, vs: string, fs: string, names: readonly string[]): Program {
  const p = gl.createProgram()!;
  for (const [type, text] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, text);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`map layers: ${gl.getShaderInfoLog(s)}`);
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`map layers: ${gl.getProgramInfoLog(p)}`);
  return { p, u: Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(p, n)])) };
}

const step = (a: number, b: number, v: number): number => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export class FlatMap extends WebGLMapRenderer {
  private lit: RoomLayers | null = null;
  private data: MapData | null = null;
  private grid: Grid | null = null;
  /** The floor the texture has; null: none yet. */
  private floor: number | null = null;
  private tex: WebGLTexture | null = null;
  private made: { light: Program; veil: Program; vao: WebGLVertexArrayObject } | null = null;
  private back: RGBA = [0, 0, 0, 1];
  private size = { w: 1, dpr: 1 };
  private card: GL | null = null;

  override setBackground(color: RGBA): void {
    super.setBackground(color);
    this.back = color;
  }
  override resize(width: number, height: number, dpr: number): void {
    super.resize(width, height, dpr);
    this.size = { w: Math.max(1, width), dpr: dpr > 0 ? dpr : 1 };
  }
  override setMap(map: MapData | null): void {
    super.setMap(map);
    this.data = map;
    this.setLayers(null);
  }
  setLayers(layers: RoomLayers | null): void {
    this.lit = layers && { ...layers, lit: layers.lit.slice(0, MAX_LIT) };
    this.floor = null;
    this.grid = this.data && layers ? gridOf(this.data) : null;
    if (!layers) this.free();
  }

  /** 1: room by room; 0: patches. */
  private nearness = (view: View): number => step(FAR_PX, NEAR_PX, 44 * view.zoom);

  protected override overGround(gl: GL, view: View, kx: number, ky: number): boolean {
    const { lit } = this;
    if (!lit || !this.begin(gl, view)) return false;
    if (lit.ground) this.draw(gl, view, kx, ky, -2, 0.94);
    const near = this.nearness(view);
    if (lit.lit.length && near > 0) {
      this.veil(gl, 0.5 * near);
      this.draw(gl, view, kx, ky, -1, near);
    }
    return true;
  }
  protected override overLayers(gl: GL, view: View, kx: number, ky: number): void {
    const far = 1 - this.nearness(view);
    if (!this.lit?.lit.length || far <= 0 || !this.begin(gl, view)) return;
    this.veil(gl, 0.42 * far);
    const reach = PATCH_PX / (44 * view.zoom);
    this.draw(gl, view, kx, ky, Math.max(0, Math.min(REACH.length - 1, Math.log2(reach / REACH[0]))), far);
  }

  /** The programs and the floor's texture. */
  private begin(gl: GL, view: View): boolean {
    this.card = gl;
    if (!this.data || !this.grid || !this.lit) return false;
    this.made ??= {
      light: program(gl, VS, FS, ['uView', 'uW', 'uGrid', 'uBox', 'uColors', 'uCount', 'uGround', 'uLevel', 'uShare', 'uPx', 'uDpr']),
      veil: program(gl, VS, VEIL_FS, ['uView', 'uW', 'uColor']),
      vao: gl.createVertexArray()!,
    };
    if (this.floor === view.layer) return true;
    this.floor = view.layer;
    const { w, h } = this.grid;
    const slices = lightSlices(this.data, this.lit, view.layer, this.grid);
    if (this.tex) gl.deleteTexture(this.tex);
    this.tex = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, w, h, slices.length);
    slices.forEach((s, i) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, s));
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, gl.CLAMP_TO_EDGE);
    return true;
  }

  private draw(gl: GL, view: View, kx: number, ky: number, level: number, share: number): void {
    const { p, u } = this.made!.light;
    const { lit, ground } = this.lit!;
    const g = this.grid!;
    const w = 60 - 7 * view.layer;
    const colors = new Float32Array(MAX_LIT * 4);
    lit.forEach((k, i) => colors.set([((k.color >> 16) & 255) / 255, ((k.color >> 8) & 255) / 255, (k.color & 255) / 255, 1], i * 4));
    gl.useProgram(p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    gl.uniform1i(u.uGrid!, 0);
    gl.uniform4f(u.uView!, view.x, view.y, kx, ky);
    gl.uniform1f(u.uW!, w);
    gl.uniform4f(u.uBox!, g.x, g.y, g.w, g.h);
    gl.uniform4fv(u.uColors!, colors);
    gl.uniform1i(u.uCount!, lit.length);
    gl.uniform1i(u.uGround!, ground ? Math.ceil(lit.length / 4) * LEVELS : -1);
    gl.uniform1f(u.uLevel!, level);
    gl.uniform1f(u.uShare!, share);
    gl.uniform1f(u.uPx!, (kx * this.size.w) / 2 / w);
    gl.uniform1f(u.uDpr!, this.size.dpr);
    gl.bindVertexArray(this.made!.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  /** The background over all that is drawn, not over a clear pane's empty space (webgl.ts `fade`). */
  private veil(gl: GL, a: number): void {
    const { p, u } = this.made!.veil;
    const clear = isTransparentBackground(this.back);
    gl.useProgram(p);
    gl.uniform4f(u.uView!, 0, 0, 1, 1);
    gl.uniform1f(u.uW!, 1);
    const [r, g, b] = this.back;
    if (clear) {
      gl.blendFuncSeparate(gl.DST_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      gl.uniform4f(u.uColor!, r * a, g * a, b * a, a);
    } else gl.uniform4f(u.uColor!, r, g, b, a);
    gl.bindVertexArray(this.made!.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (clear) gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  private free(): void {
    if (this.tex) this.card?.deleteTexture(this.tex);
    this.tex = null;
    this.floor = null;
  }
  override dispose(): void {
    super.dispose();
    this.free();
    if (this.made && this.card) {
      this.card.deleteProgram(this.made.light.p);
      this.card.deleteProgram(this.made.veil.p);
      this.card.deleteVertexArray(this.made.vao);
    }
    this.made = null;
  }
}
