// The two noises all passes read, made by the card once: one flat (a tile of
// 512 px), one in space (64 px a side, for the clouds). Both tile at 1.

import { Program, type Shared, full, gl, gone, made, target } from './gl';
import type { UNIFORMS } from './glsl';

const PERIODIC = `
float h3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
vec3 h33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
// Value noise and cells, both the same again after n.
float value(vec3 p, float n) {
  vec3 i = floor(p), f = p - i; f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float r = 0.0;
  for (int k = 0; k < 8; k++) { vec3 c = vec3(k & 1, (k >> 1) & 1, k >> 2); vec3 w = mix(1.0 - f, f, c); r += w.x * w.y * w.z * h3(mod(i + c, n) + 7.0); }
  return r;
}
float cells(vec3 p, float n) {
  vec3 i = floor(p), f = p - i; float d = 1.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 c = vec3(x, y, z); vec3 v = c + h33(mod(i + c, n) + 3.0) - f; d = min(d, dot(v, v));
  }
  return 1.0 - sqrt(d);
}
float values(vec3 p, float n) { float s = 0.0, a = 0.5, t = 0.0; for (int i = 0; i < 5; i++) { s += a * value(p, n); t += a; a *= 0.5; p *= 2.0; n *= 2.0; } return s / t; }
`;
const FLAT = `${PERIODIC}
void main() {
  vec2 u = gl_FragCoord.xy / 512.0;
  float a = values(vec3(u * 6.0, 0.5), 6.0), b = values(vec3(u * 6.0, 3.5), 6.0);
  float r = 0.0, k = 0.5, t = 0.0, n = 5.0;
  for (int i = 0; i < 5; i++) { r += k * (1.0 - abs(2.0 * value(vec3(u * n, 9.5), n) - 1.0)); t += k; k *= 0.5; n *= 2.0; }
  o = vec4(clamp((a - 0.5) * 1.7 + 0.5, 0.0, 1.0), clamp((b - 0.5) * 1.7 + 0.5, 0.0, 1.0), r / t, cells(vec3(u * 8.0, 0.5), 8.0));
}`;
const SOLID = `${PERIODIC}
uniform float uSlice;
void main() {
  vec3 p = vec3(gl_FragCoord.xy / 64.0, uSlice);
  float c4 = cells(p * 4.0, 4.0), c8 = cells(p * 8.0, 8.0), c16 = cells(p * 16.0, 16.0), c28 = cells(p * 28.0, 28.0);
  float v = values(p * 4.0, 4.0);
  float low = c4 * 0.625 + c8 * 0.25 + c16 * 0.125;
  // Heaps like cauliflower where the cells are, torn like wool between them.
  float heap = clamp((v - (low - 1.0) * -0.62) / (1.0 - 0.62 * (1.0 - low)) * 1.0, 0.0, 1.0);
  o = vec4(clamp((heap - 0.12) * 1.45, 0.0, 1.0), low, c8 * 0.5 + c16 * 0.32 + c28 * 0.18, v);
}`;

export function makeNoises(): Pick<Shared, 'noise' | 'volume'> {
  const g = gl();
  const flat = target(512, 512, 1, true);
  const volume = made('Texture', g.createTexture()!);
  const none = Object.fromEntries((['uSize', 'uTime', 'uBand', 'uLight', 'uLightCol', 'uAmbient', 'uWind', 'uFlash', 'uReach[0]', 'uCalm[0]', 'uClear', 'uDark'] as (keyof typeof UNIFORMS)[]).map((k) => [k, k === 'uTime' || k === 'uBand' || k === 'uDark' || k === 'uClear' ? 0 : k === 'uSize' ? [1, 1] : k.endsWith('[0]') ? new Float32Array(64) : [0, 0, 0]])) as unknown as Shared['values'];
  g.activeTexture(g.TEXTURE1);
  g.bindTexture(g.TEXTURE_3D, volume);
  g.texStorage3D(g.TEXTURE_3D, 1, g.RGBA8, 64, 64, 64);
  for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_3D, k, g.LINEAR);
  for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T, g.TEXTURE_WRAP_R]) g.texParameteri(g.TEXTURE_3D, k, g.REPEAT);
  // (While they are drawn nothing reads them: two of one px stand in.)
  const [a, b] = [target(1, 1, 1), made('Texture', g.createTexture()!)];
  g.activeTexture(g.TEXTURE1);
  g.bindTexture(g.TEXTURE_3D, b);
  g.texStorage3D(g.TEXTURE_3D, 1, g.RGBA8, 1, 1, 1);
  const f: Shared = { no: -1, to: flat, values: none, noise: a.tex, volume: b };
  g.disable(g.BLEND);
  g.disable(g.SCISSOR_TEST);
  g.bindFramebuffer(g.FRAMEBUFFER, flat.fbo);
  g.viewport(0, 0, 512, 512);
  new Program('flat noise', FLAT).use(f);
  full(flat);
  const p = new Program('noise in space', SOLID);
  const fbo = made('Framebuffer', g.createFramebuffer()!);
  g.bindFramebuffer(g.FRAMEBUFFER, fbo);
  g.viewport(0, 0, 64, 64);
  for (let z = 0; z < 64; z++) {
    g.framebufferTextureLayer(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, volume, 0, z);
    p.use(f, { uSlice: (z + 0.5) / 64 });
    full(flat);
  }
  gone('Framebuffer', fbo);
  return { noise: flat.tex, volume };
}
