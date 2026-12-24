// What the maps draw the layers of core/map-layers.ts with, the flat one
// (flat.ts) and the ones in 3D (map3d/drape.ts): the squares of light-grid.ts
// as a texture, and one shader that knows a place on the map (`vAt`) and
// gives its colour.
//
// Near, a lit room is washed in its layer's colour, in bands where it has
// several, with a line round what hangs together. From afar soft patches
// that never get smaller than the eye can find, so that a region shows
// where a room would be a dot. Between the two one fades into the other.

import type { MapData } from '../../../src/map/model';
import type { RoomLayers } from '../../../src/map/render/renderer';
import { FOG_UNIT, UNSEEN_GLSL } from '../fog/unseen';
import { type Grid, LEVELS, REACH, gridOf, lightSlices } from './light-grid';

/** Most layers at once (the uniforms' room; the menu has fewer). */
export const MAX_LIT = 16;
/** CSS px a room: from here the rooms are lit one by one, to here only as patches. */
const NEAR_PX = 17;
const FAR_PX = 9;
/** The least reach of a room's patch, CSS px. */
const PATCH_PX = 4;

const LIT_FS = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DArray;
uniform sampler2DArray uSquares;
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
  return texelFetch(uSquares, ivec3(c, (i >> 2) * ${LEVELS}), 0)[i & 3];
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
  return a.y * (a.x * texture(uSquares, vec3(lo, slice)) + b.x * texture(uSquares, vec3(hi.x, lo.y, slice)))
       + b.y * (a.x * texture(uSquares, vec3(lo.x, hi.y, slice)) + b.x * texture(uSquares, vec3(hi, slice)));
}

vec4 ground(vec2 at) {
  ivec2 c = ivec2(floor(at));
  if (any(lessThan(c, ivec2(0))) || any(greaterThanEqual(c, ivec2(uBox.zw)))) return vec4(0.0);
  return texelFetch(uSquares, ivec3(c, uGround), 0);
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

${UNSEEN_GLSL}
void main() {
  vec2 at = vAt - uBox.xy;
  vec4 c = uGround >= 0 && uLevel < -1.5 ? ground(at) : uLevel < 0.0 ? near(at) : far(at);
  c.a *= uShare * (1.0 - unseen(vAt));
  if (c.a < 0.003) discard;
  oColor = c;
}`;

export type GL = WebGL2RenderingContext;
export type Shader = { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> };

export function program(gl: GL, vs: string, fs: string, names: readonly string[]): Shader {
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

/** 1: room by room; 0: patches. `room`: CSS px a room. */
export const nearness = (room: number): number => step(FAR_PX, NEAR_PX, room);
/** The soft grid for that size. */
export const softLevel = (room: number): number => Math.max(0, Math.min(REACH.length - 1, Math.log2(PATCH_PX / room / REACH[0])));

const UNIFORMS = ['uSquares', 'uBox', 'uColors', 'uCount', 'uGround', 'uLevel', 'uShare', 'uPx', 'uDpr', 'uFog', 'uFogGrid', 'uFogLift'] as const;

export class LitField {
  private map: MapData | null = null;
  private lit: RoomLayers | null = null;
  private grid: Grid | null = null;
  /** The floor the texture has; null: none yet. */
  private floor: number | null = null;
  private tex: WebGLTexture | null = null;
  readonly shader: Shader;

  /** `vs`: gives `vAt`, the place on the map, and has `uniforms` of its own. */
  constructor(private readonly gl: GL, vs: string, uniforms: readonly string[]) {
    this.shader = program(gl, vs, LIT_FS, [...uniforms, ...UNIFORMS]);
  }
  set(map: MapData, lit: RoomLayers): void {
    this.map = map;
    this.lit = { ...lit, lit: lit.lit.slice(0, MAX_LIT) };
    this.grid = gridOf(map);
    this.floor = null;
  }
  get ground(): boolean {
    return !!this.lit?.ground;
  }
  get layers(): boolean {
    return !!this.lit?.lit.length;
  }

  /** The program in use, with `floor`'s squares. `px`: device px a room. What is its own to set (`vs`), the caller sets then. */
  use(floor: number, px: number, dpr: number): Shader['u'] {
    const { gl } = this;
    const { p, u } = this.shader;
    const { lit, ground } = this.lit!;
    const g = this.grid!;
    gl.activeTexture(gl.TEXTURE0);
    if (this.floor !== floor) this.load(floor);
    gl.useProgram(p);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    const colors = new Float32Array(MAX_LIT * 4);
    lit.forEach((k, i) => colors.set([((k.color >> 16) & 255) / 255, ((k.color >> 8) & 255) / 255, (k.color & 255) / 255, 1], i * 4));
    gl.uniform1i(u.uSquares!, 0);
    gl.uniform1i(u.uFog!, FOG_UNIT); // (drape.ts gives it; the flat map's fog lies over all of this)
    gl.uniform4f(u.uBox!, g.x, g.y, g.w, g.h);
    gl.uniform4fv(u.uColors!, colors);
    gl.uniform1i(u.uCount!, lit.length);
    gl.uniform1i(u.uGround!, ground ? Math.ceil(lit.length / 4) * LEVELS : -1);
    gl.uniform1f(u.uPx!, px);
    gl.uniform1f(u.uDpr!, dpr);
    return u;
  }
  /** What the next draw is: -2 the ground's colours, -1 the rooms as they are, 0 and up a soft grid; and how much of it. */
  what(level: number, share: number): void {
    this.gl.uniform1f(this.shader.u.uLevel!, level);
    this.gl.uniform1f(this.shader.u.uShare!, share);
  }

  private load(floor: number): void {
    const { gl } = this;
    this.floor = floor;
    const { w, h } = this.grid!;
    const slices = lightSlices(this.map!, this.lit!, floor, this.grid!);
    if (this.tex) gl.deleteTexture(this.tex);
    this.tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, w, h, slices.length);
    slices.forEach((s, i) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, s));
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, gl.CLAMP_TO_EDGE);
  }
  dispose(): void {
    if (this.tex) this.gl.deleteTexture(this.tex);
    this.gl.deleteProgram(this.shader.p);
    this.tex = null;
  }
}
