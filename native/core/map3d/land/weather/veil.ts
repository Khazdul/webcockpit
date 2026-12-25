// The weather as it is seen from high up: the clouds' own bodies over the
// land, lit by the sun or by a flash inside them, and the rain that hangs
// under them. Soft things: made in a quarter of the picture's size before the
// land, whose shaders lay them over it. Thin where the character stands, and never so thick that the land
// under them is lost.

import { type GL, Mesh, Program, texture } from '../../gl';
import type { Light } from '../../light';
import type { Frame } from '../../style';
import { type Fall, WIND } from './state';

/** It comes when a room is smaller than this, CSS px, and is all there at the other. */
export const VEIL_FROM = 17;
const VEIL_ALL = 9;
/** The picture's size to the veil's. */
const COARSE = 4;
/** How fast the clouds go, rooms a second. */
const SPEED = 1.6;

const VS = /* glsl */ `#version 300 es
layout(location = 0) in vec2 aAt;
out vec2 vAt;
void main() { vAt = aAt; gl_Position = vec4(aAt, 0.0, 1.0); }`;
const FS = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uNoise;
uniform vec3 uEye, uAhead, uRight, uUp, uSunDir, uSunCol, uSkyCol, uGroundCol, uYou;
uniform vec4 uClouds; // how much of the sky, how high, how far they have gone, how much is seen
uniform vec4 uRain;   // before the edge, behind it, where it is, seconds
uniform vec4 uSpan;   // middle, how wide
uniform vec4 uFlash;
uniform float uNight;
in vec2 vAt;
out vec4 o;
const vec2 WIND = vec2(${WIND[0].toFixed(3)}, ${WIND[1].toFixed(3)});
vec4 tiled(vec2 p) { return textureLod(uNoise, p, 0.0); }
vec3 shown(vec3 c) {
  c *= 0.62;
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
}
void main() {
  vec3 r = uAhead + uRight * vAt.x + uUp * vAt.y;
  vec2 p = uEye.xy + r.xy * ((uClouds.y - uEye.z) / min(r.z, -0.05));
  vec2 g = uEye.xy + r.xy * ((uClouds.y * 0.4 - uEye.z) / min(r.z, -0.05));
  float edge = 0.5 + dot(g - uSpan.xy, WIND) / uSpan.z;
  float falls = mix(uRain.x, uRain.y, smoothstep(0.0, 0.3, uRain.z * 1.5 - edge - 0.1));

  // The clouds: three noises that go at their own pace, so that they change as they go.
  vec2 q = p - WIND * uClouds.z;
  vec4 a = tiled(mat2(0.0105, 0.0041, -0.0041, 0.0105) * q), b = tiled(mat2(0.024, -0.013, 0.013, 0.024) * q + uClouds.z * 0.0006), c = tiled(mat2(0.071, 0.034, -0.034, 0.071) * q - uClouds.z * 0.0011);
  float n = a.b * 0.55 + b.b * 0.30 + c.b * 0.15;
  float t = 0.74 - 0.24 * uClouds.x;
  float body = smoothstep(t, t + 0.16, n);
  vec2 slope = (a.rg - 0.5) * 0.9 + (b.rg - 0.5) * 0.6 + (c.rg - 0.5) * 0.35;
  float sun = max(0.0, dot(normalize(vec3(slope * 1.5, 1.0)), uSunDir));
  vec3 col = uSkyCol * (0.50 + 0.72 * body * (0.5 + n) * mix(1.25, 0.72, smoothstep(0.45, 0.8, uClouds.x))) + uSunCol * sun * 0.42 + uGroundCol * 0.3;
  // A flash lights them from within.
  float l = length(p - uFlash.xy) / uSpan.z;
  float glow = uFlash.w * exp(-l * l * 34.0);
  col += vec3(1.5, 1.7, 2.3) * glow * (0.5 + 1.2 * n);
  float open = smoothstep(0.035, 0.17, distance(p, uYou.xy) / uSpan.z);
  float k = body * uClouds.w * mix(0.08, uClouds.x > 0.5 ? 0.34 : 0.50, open) * (1.0 - 0.45 * uNight); // (no pale isles over a dark land)
  k = max(k, glow * 0.35 * uClouds.w);

  // The rain under them, in slanting threads.
  if (max(uRain.x, uRain.y) > 0.02) {
    // (As fine as this coarse picture can have them: uSpan.w dots of it a room.)
    vec2 s = vec2(dot(g - uYou.xy, normalize(uRight.xy)), dot(g - uYou.xy, normalize(uUp.xy + uAhead.xy))) * uSpan.w / 256.0;
    s.x += s.y * 0.30;
    float fine = tiled(vec2(s.x * 0.9, s.y * 0.07 + uRain.w * 0.16)).b * 0.55 + tiled(vec2(s.x * 0.53 + 0.4, s.y * 0.045 + uRain.w * 0.11)).a * 0.45;
    float where = smoothstep(0.30, 0.68, tiled((g - WIND * uClouds.z * 1.3) * 0.0135 + 0.21).b);
    float h = falls * where * (0.10 + 0.70 * smoothstep(0.42, 0.78, fine)) * uClouds.w * mix(0.28, 0.50, open);
    vec3 grey = uSkyCol * 1.15 + uGroundCol * 0.35 + vec3(1.2, 1.4, 1.9) * glow;
    col = mix(grey, col, k / max(1e-4, k + h * (1.0 - k)));
    k = k + h * (1.0 - k);
  }
  o = vec4(shown(col) * k, k);
}`;
/** For the land's own shaders, which lay it themselves: over all of the picture once more would cost ten times as much. */
export const VEIL_GLSL = /* glsl */ `
uniform sampler2D uVeil;
uniform vec2 uVeilAt; // a dot of the picture in it; 0: there is none
vec4 veil() { return uVeilAt.x > 0.0 ? texture(uVeil, gl_FragCoord.xy * uVeilAt) : vec4(0.0); }
vec3 veiled(vec3 c) { vec4 v = veil(); return c * (1.0 - v.a) + v.rgb; }
`;

/** The veil, and what a dot of the picture is in it. */
export interface Laid {
  tex: WebGLTexture;
  at: readonly [number, number];
}

export class Veil {
  private readonly make: Program;
  private readonly all: Mesh;
  private kept: { fbo: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number } | null = null;
  private gone = 0;
  constructor(private readonly gl: GL) {
    this.make = new Program(gl, 'veil', VS, FS);
    this.all = new Mesh(gl, [[0, 2]], new Float32Array([-1, -1, 3, -1, -1, 3]));
  }
  blow(dt: number, wind: number): void {
    this.gone += dt * SPEED * (0.5 + 0.9 * wind);
  }
  /** How much of it is seen at so many CSS px a room. */
  static seen(scale: number): number {
    return Math.min(1, Math.max(0, (VEIL_FROM - scale) / (VEIL_FROM - VEIL_ALL)));
  }
  draw(f: Frame, light: Readonly<Light>, clouds: number, rain: Fall, noise: WebGLTexture, lift: number, seconds: number, flash: readonly number[]): Laid {
    const { gl } = this;
    const { cam } = f;
    const [w, h] = [Math.ceil(f.w / COARSE), Math.ceil(f.h / COARSE)];
    // (While the view moves the picture has now more dots, now fewer: a part of it is used then.)
    if (!this.kept || this.kept.w < w || this.kept.h < h || (!f.moving && (this.kept.w !== w || this.kept.h !== h))) {
      this.free();
      const tex = texture(gl, { w, h, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data: null });
      const fbo = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      this.kept = { fbo, tex, w, h };
    }
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.kept.fbo);
    gl.viewport(0, 0, w, h);
    const tan = cam.h / 2 / (cam.distance * cam.scale);
    const wide = (tan * cam.w) / cam.h;
    const { ahead, right, up } = cam;
    this.make.use().set('uEye', cam.eye.x, cam.eye.y, cam.eye.z).set('uAhead', ...ahead).set('uRight', right[0] * wide, right[1] * wide, right[2] * wide).set('uUp', up[0] * tan, up[1] * tan, up[2] * tan)
      .set('uSunDir', ...light.dir).set('uSunCol', ...light.sun).set('uSkyCol', ...light.sky).set('uGroundCol', ...light.ground).set('uYou', ...(f.you ?? [cam.x, cam.y, 0]))
      .set('uClouds', clouds, cam.z + 7 * lift, this.gone, Veil.seen(cam.scale) * light.outside).set('uRain', rain.from, rain.to, rain.at, seconds % 1000)
      .set('uSpan', cam.x, cam.y, (Math.hypot(cam.w, cam.h * 1.25) / cam.scale) * 1.18, (cam.scale * f.w) / cam.w / COARSE).set('uNight', light.night).set('uFlash', flash[0]!, flash[1]!, flash[2]!, flash[3]!).tex('uNoise', 0, noise);
    this.all.draw();
    f.back();
    gl.enable(gl.DEPTH_TEST);
    return { tex: this.kept.tex, at: [w / this.kept.w / f.w, h / this.kept.h / f.h] };
  }
  private free(): void {
    if (!this.kept) return;
    this.gl.deleteFramebuffer(this.kept.fbo);
    this.gl.deleteTexture(this.kept.tex);
    this.kept = null;
  }
  dispose(): void {
    this.free();
    this.make.dispose();
    this.all.dispose();
  }
}
