// What falls through the air over the landscape: streaks of rain with depth,
// the rings and splashes where they land, flakes of snow. They keep their
// places in the world as the map is moved, and each is placed by the graphics
// card, so a picture of them costs little and the land under them need not be
// drawn again (Style.air).

import { type GL, Mesh, Program } from '../../gl';
import { type Light, mistShown } from '../../light';
import { type Frame, gridOf } from '../../style';
import { type Fall, WIND } from './state';

const STREAKS = 3000;
const RINGS = 900;
const FLAKES = 3200;
/** Below this many CSS px a room rain is seen as a veil (veil.ts), not as drops. */
export const DROPS_FROM = 10;

/** Shared: where one of them is. `aS`: its seeds. */
const PLACE = /* glsl */ `
layout(location = 0) in vec2 aAt;  // the quad's corner, -1..1
layout(location = 1) in vec4 aS;
uniform mat4 uView;
uniform vec4 uBox;   // middle xy, how wide, how high, rooms
uniform vec4 uWind;  // how far it has carried (xy), how much it slants (xy for each room of fall)
uniform vec4 uFall;  // before the edge, behind it, where the edge is, seconds
uniform vec2 uDot;   // a CSS px in clip space at w = 1
uniform float uPx;   // device px a room
uniform vec4 uLantern;
uniform highp sampler2D uGround;
uniform sampler2D uPaint;
uniform vec4 uGrid;
uniform float uLift;
uniform float uCover; // the fog of war's: none falls there
float odd(float n) { return fract(sin(n * 91.7 + aS.x * 311.7 + aS.y * 74.7) * 43758.5); }
vec2 placed(vec2 seed) { return uBox.xy + uBox.z * (fract(seed + (uWind.xy - uBox.xy) / uBox.z) - 0.5); }
vec4 groundAt(vec2 p) { return textureLod(uGround, (p - uGrid.xy) / uGrid.zw, 0.0) * vec4(vec3(uLift), 1.0); }
// How much falls here: the shower's edge goes with the wind over the picture.
float falls(vec2 p) {
  float d = 0.5 + dot(p - uBox.xy, vec2(${WIND[0].toFixed(3)}, ${WIND[1].toFixed(3)})) / uBox.z;
  float round_ = 1.0 - smoothstep(0.42, 0.5, max(abs(p.x - uBox.x), abs(p.y - uBox.y)) / uBox.z);
  return mix(uFall.x, uFall.y, smoothstep(0.0, 0.3, uFall.z * 1.5 - d - 0.1)) * round_;
}
`;
const head = '#version 300 es\nprecision highp float;\n';
const RAIN_VS = `${head}${PLACE}
uniform float uLong; // of a streak, rooms
out float vA;
out float vAt;
out float vWarm;
void main() {
  float go = aS.z + uFall.w * (1.05 + 0.35 * aS.w) * 9.0 / uBox.w;
  float a = fract(go);
  vec2 seed = fract(aS.xy + vec2(odd(floor(go)), odd(floor(go) + 3.0)));
  vec2 p = placed(seed);
  float high = uBox.w * (1.0 - a);
  vec3 q = vec3(p + uWind.zw * uBox.w * (a - 1.0), groundAt(p).r + high);
  float much = falls(p);
  // The nearer the eye, the longer.
  float l = uLong * (0.7 + 0.5 * aS.w) * (0.75 + 0.5 * high / uBox.w);
  vec3 to = q + vec3(-uWind.zw, 1.0) * l;
  vec4 c0 = uView * vec4(q, 1.0), c1 = uView * vec4(to, 1.0);
  vec2 along = normalize((c1.xy / c1.w - c0.xy / c0.w) / uDot + vec2(0.0, 1e-4));
  vec4 c = aAt.y > 0.0 ? c1 : c0;
  float wide = 0.60 + 0.65 * high / uBox.w;
  c.xy += vec2(-along.y, along.x) * aAt.x * wide * uDot * c.w;
  gl_Position = step(aS.w, much) > 0.5 ? c : vec4(2.0, 2.0, 2.0, 1.0);
  vAt = aAt.y * 0.5 + 0.5;
  vA = (0.55 + 0.45 * high / uBox.w) * smoothstep(0.0, 0.12, a);
  vWarm = uLantern.w * smoothstep(3.0, 0.3, distance(q, uLantern.xyz + vec3(0.0, 0.0, 0.5)));
}`;
/** The colour is multiplied by how thick it is. */
const DEEP = /* glsl */ `
uniform highp sampler2D uDepth;
uniform vec3 uSize; // of the picture; 1: the depth is uDepth's
uniform vec4 uInk;
bool hidden() { return uSize.z > 0.5 && texture(uDepth, gl_FragCoord.xy / uSize.xy).r < gl_FragCoord.z; }
`;
const RAIN_FS = `${head}${DEEP}
in float vA, vAt, vWarm;
out vec4 o;
void main() {
  if (hidden()) discard;
  float a = uInk.a * vA * smoothstep(1.0, 0.15, vAt) * smoothstep(0.0, 0.06, vAt);
  vec3 c = uInk.rgb + vec3(0.9, 0.5, 0.2) * vWarm;
  o = vec4(min(c, vec3(1.0)) * a, a);
}`;
const RING_VS = `${head}${PLACE}
out vec2 vC;
out vec3 vR; // how large it has grown, how strong, water
void main() {
  float rate = 0.9 + 0.5 * aS.w;
  float go = aS.z * 7.0 + uFall.w * rate;
  float a = fract(go);
  // (Where they land does not go with the wind.)
  vec2 seed = fract(aS.xy + vec2(odd(floor(go)), odd(floor(go) + 3.0)));
  vec2 p = uBox.xy + uBox.z * (fract(seed - uBox.xy / uBox.z) - 0.5);
  vec4 g = groundAt(p);
  float water = smoothstep(0.55, 0.75, textureLod(uPaint, (p - uGrid.xy) / uGrid.zw, 0.0).a);
  float size = mix(0.055, 0.17, water) * (0.75 + 0.5 * aS.w);
  size = max(size, 3.0 / uPx);
  vec2 q = aAt * size;
  vec3 at = vec3(p + q, g.r - dot(g.yz, q) + 0.022 + (1.0 - water) * 0.01);
  gl_Position = step(fract(aS.w * 7.3), falls(p)) > 0.5 && length(g.yz) < 1.2 ? uView * vec4(at, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  vC = aAt;
  float life = mix(min(1.0, a * 2.6), a, water);
  vR = vec3(sqrt(life), (1.0 - life) * (1.0 - life), water);
}`;
const RING_FS = `${head}${DEEP}
in vec2 vC;
in vec3 vR;
out vec4 o;
void main() {
  float r = length(vC);
  if (r > 1.0 || hidden()) discard;
  float w = mix(0.30, 0.16, vR.z);
  float ring = smoothstep(w, 0.0, abs(r - vR.x * (1.0 - w))) + 0.5 * vR.z * smoothstep(w, 0.0, abs(r - vR.x * 0.55));
  // The drop itself, that leaps up.
  ring += (1.0 - vR.z) * smoothstep(0.35, 0.0, r) * vR.y * 1.4;
  float a = uInk.a * ring * vR.y;
  o = vec4(uInk.rgb * a, a);
}`;
const FLAKE_VS = `${head}${PLACE}
out vec2 vC;
out float vA;
out float vWarm;
out float vNear; // 1: large, near the eye
void main() {
  // Three depths: most are fine and far down, some are flakes one sees, a few large, soft and near the eye; the nearer, the quicker they go by.
  float lot = fract(aS.w * 5.7), one = fract(aS.w * 11.3);
  vNear = step(0.92, lot);
  float mid_ = step(0.52, lot) * (1.0 - vNear);
  float go = aS.z + uFall.w * (0.75 + 0.5 * aS.w) * (0.62 + 0.25 * mid_ + 0.6 * vNear) / uBox.w;
  float a = fract(go);
  vec2 seed = fract(aS.xy + vec2(odd(floor(go)), odd(floor(go) + 3.0)));
  float high = uBox.w * (1.0 - a);
  vec2 p = placed(seed);
  float much = falls(p);
  float t = uFall.w * (0.7 + 0.6 * odd(5.0));
  p += vec2(sin(t + aS.x * 40.0) + 0.5 * sin(t * 2.3 + aS.y * 30.0), cos(t * 0.8 + aS.y * 40.0)) * 0.16;
  // (They all come down aslant, with the one wind, and are drawn out a little that way.)
  vec3 q = vec3(p + uWind.zw * uBox.w * (a - 1.0), groundAt(p).r + high), to = q + vec3(-uWind.zw, 1.0) * 0.2;
  vec4 c = uView * vec4(q, 1.0), c1 = uView * vec4(to, 1.0);
  vec2 along = normalize((c1.xy / c1.w - c.xy / c.w) / uDot + vec2(0.0, 1e-4));
  float size = (1.0 + 0.7 * one + mid_ * (1.0 + 0.9 * one) + vNear * (3.0 + 2.2 * one)) * (0.8 + 0.4 * high / uBox.w);
  c.xy += (along * aAt.y * (1.25 + 0.35 * mid_ + 0.75 * vNear) + vec2(-along.y, along.x) * aAt.x) * size * uDot * c.w;
  gl_Position = step(aS.w, much) > 0.5 ? c : vec4(2.0, 2.0, 2.0, 1.0);
  vC = aAt;
  vA = smoothstep(0.0, 0.06, a) * smoothstep(1.0, 0.95, a) * mix(1.0, 0.62, vNear);
  vWarm = uLantern.w * smoothstep(3.0, 0.3, distance(q, uLantern.xyz + vec3(0.0, 0.0, 0.5)));
}`;
const FLAKE_FS = `${head}${DEEP}
in vec2 vC;
in float vA, vWarm, vNear;
out vec4 o;
void main() {
  // (White within a breath of grey: over snow one would not see them.)
  float r = length(vC), a = uInk.a * vA * smoothstep(0.80, mix(0.45, 0.10, vNear), r), rim = 0.34 * vA * uInk.a * smoothstep(1.0, 0.55, r) * (1.0 - a);
  if (a + rim < 0.01 || hidden()) discard;
  o = vec4(min(uInk.rgb + vec3(0.5, 0.25, 0.05) * vWarm, vec3(1.0)) * a + uInk.rgb * vec3(0.40, 0.48, 0.60) * rim, a + rim);
}`;

const seeds = (n: number, s: number): Float32Array => {
  const d = new Float32Array(n * 4);
  for (let i = 0; i < d.length; i++) d[i] = (s = (s * 48271) % 2147483647) / 2147483647;
  return d;
};
export interface Ground {
  ground: WebGLTexture;
  paint: WebGLTexture;
  lift: number;
}

export class Air {
  private readonly rain: Program;
  private readonly rings: Program;
  private readonly flakes: Program;
  private readonly quads: readonly [Mesh, Mesh, Mesh];
  /** How far the wind has carried the rain and the snow, rooms. */
  private carried = [0, 0];
  constructor(private readonly gl: GL) {
    this.rain = new Program(gl, 'rain', RAIN_VS, RAIN_FS);
    this.rings = new Program(gl, 'rings', RING_VS, RING_FS);
    this.flakes = new Program(gl, 'flakes', FLAKE_VS, FLAKE_FS);
    const quad = new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]);
    this.quads = [STREAKS, RINGS, FLAKES].map((n, i) => new Mesh(gl, [[0, 2]], quad, null, [[1, 4]]).give(seeds(n, 77 + i * 991))) as [Mesh, Mesh, Mesh];
  }
  /** The wind's work since the last picture. */
  blow(dt: number, wind: number): void {
    this.carried[0]! += dt * (0.3 + 0.9 * wind);
    this.carried[1]! += dt * (0.10 + 0.45 * wind);
  }
  /** Draws into the picture that is bound; `depth` as in Style.air. */
  draw(f: Frame, light: Readonly<Light>, rain: Fall, snow: Fall, at: Ground, depth: WebGLTexture | null, seconds: number, flash: number): void {
    const { gl } = this;
    const { cam } = f;
    const px = cam.scale * cam.dpr;
    const near = Math.min(1, Math.max(0, (cam.scale - DROPS_FROM) / 9));
    if (near <= 0) return;
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    if (depth) gl.disable(gl.DEPTH_TEST);
    // As wide as the picture and what of it lies behind; the deeper, the more it is seen from the side.
    const wide = Math.min(150, (Math.hypot(cam.w, cam.h * 1.25) / cam.scale) * 1.18);
    const mist = mistShown(light);
    const pale = Math.max(...mist) + 0.22 + flash * 0.4;
    const ink = mist.map((v) => Math.min(1, v * 0.55 + pale * 0.75));
    const begin = (p: Program, fall: Fall, high: number, carried: number, slant: number, a: number): Program => {
      p.use().mat4('uView', cam.matrix).set('uBox', cam.x, cam.y, wide, high).set('uWind', (carried * WIND[0]) % wide, (carried * WIND[1]) % wide, WIND[0] * slant, WIND[1] * slant);
      p.set('uFall', fall.from, fall.to, fall.at, seconds % 3600).set('uDot', 2 / cam.w, 2 / cam.h).set('uPx', px).set('uGrid', ...gridOf(f.world)).set('uLift', at.lift);
      p.set('uLantern', ...(f.you ?? [0, 0, -99]), f.you ? light.lantern * (0.3 + 0.7 * light.night) : 0).set('uSize', ...(f.deep ?? [f.w, f.h] as const), depth ? 1 : 0).set('uInk', ink[0]!, ink[1]!, ink[2]!, a * near * light.outside);
      return p.tex('uGround', 0, at.ground).tex('uPaint', 1, at.paint).tex('uDepth', 2, depth);
    };
    const share = (light.live > 0.9 ? 1 : 0.6) * (0.4 + 0.6 * near) * Math.min(1, Math.max(0.12, (cam.w * cam.h) / 1.1e6)); // (as many in a small pane as in the same part of a large one)
    if (snow.any) {
      begin(this.flakes, snow, Math.max(5, wide * 0.16), this.carried[1]!, 0.25 + 0.4 * light.wind, 0.92);
      this.quads[2].draw(0, FLAKES * share);
    }
    if (rain.any) {
      const long = Math.max(0.5, 26 / cam.scale);
      if (px > 34) {
        begin(this.rings, rain, 1, 0, 0, 0.62 * Math.min(1, (px - 34) / 30));
        this.quads[1].draw(0, RINGS * share);
      }
      begin(this.rain, rain, Math.max(6, wide * 0.18), this.carried[0]!, 0.10 + 0.24 * light.wind, 0.62).set('uLong', long);
      this.quads[0].draw(0, STREAKS * share);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
  dispose(): void {
    for (const p of [this.rain, this.rings, this.flakes]) p.dispose();
    for (const m of this.quads) m.dispose();
  }
}
