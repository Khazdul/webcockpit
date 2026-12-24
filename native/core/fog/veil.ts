// The fog on the flat map: a picture laid over the finished map, under the
// characters. Two looks: `mist` (banks that drift, with a lit side and a
// shadow on the land beside them) and `ink` (what is not drawn yet: hatched at
// the edge, black further in). Both are the map's own: they follow it when it
// is moved, and keep the size of their clouds and strokes at every zoom.

import { type View, pxPerRoom } from '../../../src/map/view';
import type { FogLook } from '../lab';
import { type GL, Mesh, Program, texture } from '../map3d/gl';
import type { Field } from './field';

/** A place that was just entered, and how long since (0..1). */
export interface Moment {
  x: number;
  y: number;
  age: number;
}
export const MOMENTS = 4;

const FULL = /* glsl */ `#version 300 es
layout(location = 0) in vec2 aAt;
void main() { gl_Position = vec4(aAt, 0.0, 1.0); }`;

const CLOUDS = 512;
/** Clouds that meet at their edges: two kinds of billows and one of wisps. */
const CLOUD_FS = /* glsl */ `#version 300 es
precision highp float;
out vec4 o;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float grad(vec2 c, vec2 d, float n, float seed) {
  float a = 6.2831853 * hash(mod(c, n) + seed);
  return dot(vec2(cos(a), sin(a)), d);
}
float noise(vec2 p, float n, float seed) {
  p *= n;
  vec2 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(grad(i, f, n, seed), grad(i + vec2(1, 0), f - vec2(1, 0), n, seed), u.x),
    mix(grad(i + vec2(0, 1), f - vec2(0, 1), n, seed), grad(i + 1.0, f - 1.0, n, seed), u.x), u.y);
}
float sum(vec2 p, float n, float seed, bool ridge) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) {
    float v = noise(p, floor(n + 0.5), seed + float(i) * 7.0) * 1.5;
    s += a * (ridge ? 1.0 - 2.0 * abs(v) : v);
    a *= 0.5;
    // Turned an eighth for each finer one, so that no weave is seen; it still meets at the edges.
    p = vec2(p.x + p.y, p.y - p.x);
    n *= 1.41421;
  }
  return s;
}
void main() {
  vec2 p = gl_FragCoord.xy / ${CLOUDS}.0;
  vec2 bend = vec2(sum(p, 3.0, 40.0, false), sum(p, 3.0, 60.0, false));
  float a = sum(p + bend * 0.12, 3.0, 1.0, false);
  float b = sum(p + bend * 0.16, 4.0, 90.0, false);
  float c = sum(p + bend * 0.1, 4.0, 150.0, true);
  o = vec4(0.5 + 0.8 * a, 0.5 + 0.8 * b, 0.35 + 0.65 * c, 1.0);
}`;

const COMMON = /* glsl */ `#version 300 es
precision highp float;
uniform highp sampler2D uFog;
uniform highp sampler2D uCloud;
uniform vec4 uGrid;     // x0, y0, w, h
uniform vec4 uAt;       // the middle of the picture on the map, half its size in dots
uniform vec4 uScale;    // dots a room, rooms a cloud picture, how far to the next size, dots a CSS px
uniform float uTime, uLift, uWide;
uniform vec3 uBack;
uniform vec4 uMoment0, uMoment1, uMoment2, uMoment3; // x, y, how long since, 1: there is one
out vec4 o;

// The field, smooth (a cubic B-spline by four samples of the card's own).
float smoothed(vec2 p, float level) {
  vec2 size = vec2(textureSize(uFog, int(level)));
  vec2 u = (p - uGrid.xy) / uGrid.zw * size - 0.5;
  vec2 i = floor(u), f = u - i, g = 1.0 - f;
  vec2 w0 = g * g * g / 6.0, w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0, w3 = f * f * f / 6.0, w2 = 1.0 - w0 - w1 - w3;
  vec2 a = w0 + w1, b = w2 + w3;
  vec2 s = (i - 0.5 + w1 / a) / size, t = (i + 1.5 + w3 / b) / size;
  vec4 v = vec4(textureLod(uFog, s, level).r, textureLod(uFog, vec2(t.x, s.y), level).r, textureLod(uFog, vec2(s.x, t.y), level).r, textureLod(uFog, t, level).r);
  return mix(mix(v.x, v.y, b.x), mix(v.z, v.w, b.x), b.y);
}
float seen(vec2 p) {
  // Between the blended and the plain one: round, but a room that is seen is seen whole.
  float v = mix(smoothed(p, 0.0), textureLod(uFog, (p - uGrid.xy) / uGrid.zw, 0.0).r, 0.45);
  // From afar a thin haze lies around what is seen: islands of light.
  float i = floor(uWide), f = uWide - i;
  return max(v, mix(smoothed(p, i), smoothed(p, i + 1.0), f) * 1.3 * min(1.0, uWide));
}
vec4 cloud(vec2 p, vec2 off) {
  return mix(texture(uCloud, p / uScale.y + off), texture(uCloud, p / (uScale.y * 2.0) + off), uScale.z);
}
// Light that runs out from a room just entered, over the fog's edge; and how the fog is pushed.
vec3 moment(vec2 p, vec4 m) {
  vec2 d = p - m.xy;
  float l = length(d), r = 0.4 + 2.0 * (1.0 - (1.0 - m.z) * (1.0 - m.z));
  float a = m.w * exp(-(l - r) * (l - r) * 1.6) * (1.0 - m.z) * (1.0 - m.z);
  return vec3(d / max(l, 0.2) * a, a);
}
vec3 moments(vec2 p) { return moment(p, uMoment0) + moment(p, uMoment1) + moment(p, uMoment2) + moment(p, uMoment3); }
// The fog leaves as a whole (uLift 1: gone), first where it is thin.
float lifted(float v, float n) { return max(v, smoothstep(0.0, 1.0, uLift * 1.7 - 0.7 * n)); }
`;

const MIST = `${COMMON}
// How much mist: x low, y the bank above it.
vec2 mist(vec2 p, vec3 m, out vec4 n, out vec4 q) {
  n = cloud(p - m.xy * 0.5, vec2(uTime * 0.0051, uTime * 0.0017));
  q = cloud(p * 1.7 - m.xy * 0.9, vec2(0.37 - uTime * 0.0032, 0.11 + uTime * 0.0046));
  float k = 1.0 - lifted(seen(p), n.r);
  float loose = min(1.0, 4.2 * k * (1.0 - k));
  float low = smoothstep(0.38, 0.88, k + ((n.r - 0.5) * 0.95 + (q.b - 0.5) * 0.22) * loose);
  float high = smoothstep(0.62, 1.04, k + (q.g - 0.5) * 0.9 * loose);
  return vec2(low, high);
}
void main() {
  vec2 p = uAt.xy + (gl_FragCoord.xy - uAt.zw) / uScale.x;
  vec3 m = moments(p);
  vec4 n, q, n2, q2;
  vec2 f = mist(p, m, n, q);
  // What stands between here and the light, up to the left: a shadow on the land, and the bank's own form.
  vec2 up = vec2(-0.6, 0.8) * uScale.w / uScale.x;
  vec2 g = mist(p + up * 16.0, m, n2, q2);
  float a = 1.0 - (1.0 - f.x) * (1.0 - f.y);
  float shade = g.x * (0.35 + 0.65 * g.y) * (1.0 - a) * 0.5;
  float high = f.x * 0.35 + f.y * (0.55 + 0.75 * (q.g - 0.4)) + 0.3 * n.r;
  float next = g.x * 0.35 + g.y * (0.55 + 0.75 * (q2.g - 0.4)) + 0.3 * n2.r;
  float lit = clamp(0.36 + (high - next) * 1.25 + (q.b - 0.45) * 0.12 + (n.r - 0.5) * 0.7, 0.0, 1.0);
  float light = dot(uBack, vec3(0.3, 0.6, 0.1));
  vec3 dark = mix(vec3(0.058, 0.068, 0.082), vec3(0.6, 0.62, 0.63), smoothstep(0.35, 0.7, light));
  vec3 pale = mix(vec3(0.4, 0.44, 0.48), vec3(0.93, 0.93, 0.92), smoothstep(0.35, 0.7, light));
  // Deep in it is calm and dark; its edge is where the light falls.
  float deep = smoothstep(0.55, 1.0, f.y);
  vec3 c = mix(dark, pale, lit * lit * (3.0 - 2.0 * lit) * mix(1.0, 0.5, deep));
  // (The lantern on the edge of the bank, no further in.)
  c += vec3(1.0, 0.62, 0.26) * m.z * (1.0 - deep) * (0.12 + 0.5 * lit) * 0.6 * (1.0 - 0.7 * light);
  float dither = (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
  o = vec4((c + dither) * a, a + shade * (1.0 - a));
}`;

const INK = `${COMMON}
// Strokes across \`at\` (in strokes): every other one goes as the map is zoomed out. \`w\`: how much of the way is black.
float strokes(float at, float w, float dots) {
  float i = floor(at + 0.5), d = abs(at - i) * dots;
  float half_ = 0.5 * w * dots * (mod(i, 2.0) > 0.5 ? 1.0 - uScale.z : 1.0 + uScale.z * 0.6);
  return smoothstep(0.6, -0.6, d - half_) * step(0.15, half_);
}
void main() {
  vec2 p = uAt.xy + (gl_FragCoord.xy - uAt.zw) / uScale.x;
  vec3 m = moments(p);
  vec4 n = cloud(p, vec2(0.0)), fine = cloud(p * 5.0, vec2(0.21));
  vec4 slow = cloud(p * 0.8, vec2(uTime * 0.0022, -uTime * 0.0013));
  float k = 1.0 - lifted(seen(p), n.r);
  float loose = min(1.0, 4.0 * k * (1.0 - k));
  float t = k + ((n.g - 0.5) * 0.42 + (slow.r - 0.5) * 0.3) * loose - m.z * 0.08;
  // The hand is not quite steady.
  float shake = (n.r - 0.5) * 2.6 + (fine.g - 0.5) * 0.3;
  float each = uScale.y / 150.0;
  float dots = each * uScale.x;
  float one = strokes((p.x + p.y) * 0.7071 / each + shake, smoothstep(0.3, 0.86, t + (fine.r - 0.5) * 0.16) * 1.05, dots);
  float two = strokes((p.x - p.y) * 0.7071 / each + shake * 0.8 + 0.3, smoothstep(0.52, 0.98, t + (fine.g - 0.5) * 0.16) * 0.8, dots);
  float wash = smoothstep(0.36, 0.72, t) * 0.62;
  float full = smoothstep(0.76, 0.9, t + (fine.b - 0.5) * 0.2);
  float a = 1.0 - (1.0 - max(one, two) * smoothstep(0.26, 0.4, t)) * (1.0 - wash) * (1.0 - full);
  // Black, with what the brush left in it; wet where it has just drawn back.
  float light = dot(uBack, vec3(0.3, 0.6, 0.1));
  vec3 c = mix(vec3(0.032, 0.034, 0.04), vec3(0.075, 0.078, 0.086), smoothstep(0.3, 0.8, slow.g * 0.7 + fine.r * 0.3) * full);
  c = mix(c, c + vec3(0.02, 0.016, 0.01), smoothstep(0.35, 0.7, light));
  c += vec3(1.0, 0.6, 0.24) * m.z * smoothstep(0.3, 0.55, t) * (1.0 - full) * (0.3 + 0.7 * n.b) * 0.3 * (1.0 - 0.7 * light);
  o = vec4(c * a, a);
}`;

const LAY = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uPic;
uniform vec2 uSize;
out vec4 o;
void main() { o = texture(uPic, gl_FragCoord.xy / uSize); }`;

export class Veil {
  private readonly quad: Mesh;
  private cloud: WebGLTexture | null = null;
  /** The mist is soft: on a fine screen it is made at half the size, for a quarter of the work. */
  private half: { fbo: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number } | null = null;
  private lay: Program | null = null;
  private readonly programs = new Map<FogLook, Program>();
  constructor(private readonly gl: GL) {
    this.quad = new Mesh(gl, [[0, 2]], new Float32Array([-1, -1, 3, -1, -1, 3]));
  }

  private halfOf(w: number, h: number): NonNullable<Veil['half']> {
    const { gl } = this;
    if (this.half?.w === w && this.half.h === h) return this.half;
    this.drop();
    const tex = texture(gl, { w, h, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data: null });
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return (this.half = { fbo, tex, w, h });
  }
  private drop(): void {
    if (!this.half) return;
    this.gl.deleteFramebuffer(this.half.fbo);
    this.gl.deleteTexture(this.half.tex);
    this.half = null;
  }

  /** The clouds, drawn once by the graphics card. `w`, `h`: the picture that was bound, and is again. */
  private clouds(w: number, h: number): WebGLTexture {
    if (this.cloud) return this.cloud;
    const { gl } = this;
    const t = (this.cloud = texture(gl, { w: CLOUDS, h: CLOUDS, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data: null, repeat: true }));
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.viewport(0, 0, CLOUDS, CLOUDS);
    gl.disable(gl.BLEND);
    const p = new Program(gl, 'clouds', FULL, CLOUD_FS);
    p.use();
    this.quad.draw();
    p.dispose();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fbo);
    gl.viewport(0, 0, w, h);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    return t;
  }

  /** Over the whole picture that is bound, `w` x `h` dots. `lift` 1: no fog at all. */
  draw(o: { look: FogLook; tex: WebGLTexture; field: Field; view: View; w: number; h: number; dpr: number; time: number; lift: number; back: readonly number[]; moments: readonly Moment[] }): void {
    const { gl } = this;
    const { field: f, view } = o;
    const cloud = this.clouds(o.w, o.h);
    let p = this.programs.get(o.look);
    if (!p) this.programs.set(o.look, (p = new Program(gl, `fog, ${o.look}`, FULL, o.look === 'ink' ? INK : MIST)));
    const half = o.look === 'mist' && o.dpr >= 1.5 ? this.halfOf(Math.ceil(o.w / 2), Math.ceil(o.h / 2)) : null;
    if (!half) this.drop();
    const [w, h, dpr] = half ? [o.w / 2, o.h / 2, o.dpr / 2] : [o.w, o.h, o.dpr];
    const dots = pxPerRoom(view.zoom, view.layer) * dpr;
    // A cloud picture is 620 to 1240 CSS px wide, whatever the zoom.
    const size = Math.log2((620 * dpr) / dots);
    const whole = Math.floor(size);
    p.use().tex('uFog', 0, o.tex).tex('uCloud', 1, cloud);
    p.set('uGrid', f.x0, f.y0, f.w, f.h).set('uAt', view.x, view.y, w / 2, h / 2).set('uScale', dots, 2 ** whole, size - whole, dpr);
    p.set('uTime', o.time).set('uLift', o.lift).set('uWide', Math.min(4, Math.max(0, Math.log2((24 * dpr) / dots)))).set('uBack', o.back[0]!, o.back[1]!, o.back[2]!);
    for (let i = 0; i < MOMENTS; i++) {
      const m = o.moments[i];
      p.set(`uMoment${i}`, m?.x ?? 0, m?.y ?? 0, m?.age ?? 1, m ? 1 : 0);
    }
    if (half) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, half.fbo);
      gl.viewport(0, 0, half.w, half.h);
      gl.disable(gl.BLEND);
      this.quad.draw();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, o.w, o.h);
      // (`half` may be half a dot larger than the picture.)
      (this.lay ??= new Program(gl, 'fog', FULL, LAY)).use().tex('uPic', 0, half.tex).set('uSize', half.w * 2, half.h * 2);
    }
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.quad.draw();
    gl.activeTexture(gl.TEXTURE0);
  }
  dispose(): void {
    this.quad.dispose();
    this.drop();
    this.lay?.dispose();
    for (const p of this.programs.values()) p.dispose();
    if (this.cloud) this.gl.deleteTexture(this.cloud);
  }
}
