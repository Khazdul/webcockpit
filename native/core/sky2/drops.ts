// One drop of water as the card draws it, a lens with the sky in it upside
// down: for what runs down the irons (passes/drip.ts) and what falls from ice
// (passes/icicles.ts).

import { type Later, Quads, later } from './gl';
import type { SkyState } from './state';

const DROP_V = `
layout(location=0) in vec4 aAt;     // x, y, r (px), how much longer than wide
layout(location=1) in vec2 aHow;    // how much is seen; of its own
out vec2 q; flat out vec2 how; flat out vec2 rr;
void main() {
  q = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * vec2(1.35, 1.35 * aAt.w + 0.1);
  how = aHow; rr = vec2(aAt.z, aAt.w);
  gl_Position = vec4((aAt.xy + q * aAt.z) / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
const DROP = `
in vec2 q; flat in vec2 how; flat in vec2 rr;
uniform vec3 uSky;    // what it shows upside down: the sky's light
void main() {
  // Narrow above, full below; never quite round.
  vec2 p = q; float up = -p.y / rr.y;
  p.x *= 1.0 + 0.42 * smoothstep(0.0, 1.0, up) * smoothstep(1.0, 1.5, rr.y);
  p.y /= rr.y;
  float a = atan(p.y, p.x);
  float r = length(p) * (1.0 + 0.07 * sin(a * 2.0 + how.y * 20.0) + 0.05 * sin(a * 3.0 + how.y * 47.0));
  float w = 0.75 / (rr.x * uScale);
  float cover = 1.0 - smoothstep(1.0 - w, 1.0 + w, r);
  vec2 to = normalize(uLight.xy - P + 0.001);
  if (cover < 0.004) { o = vec4(0.0); return; }
  float h = sqrt(max(0.0, 1.0 - r * r));
  // A lens: the bright sky lies at the bottom of it, the dark ground at the top; the edge is dark.
  float low = smoothstep(-0.35, 0.95, p.y) * smoothstep(1.02, 0.72, r);
  vec3 c = uSky * (0.08 + 0.95 * low * low);
  float spec = exp(-dot(p - to * 0.48, p - to * 0.48) * 26.0), back = exp(-dot(p + to * 0.62, p + to * 0.62) * 10.0);
  c += uLightCol * uLight.z * (1.5 * spec + 0.55 * back) + uSky * 0.55 * spec;
  if (uFlash.z > 0.003) c += vec3(0.8, 0.87, 1.0) * uFlash.z * (spec * 1.5 + low * 0.6);
  float body = mix(0.42, 0.10, h) + 0.30 * smoothstep(0.55, 1.0, r) * smoothstep(0.2, -0.9, p.y);
  o = vec4(min(c, vec3(1.1)) * 0.85, body) * cover * how.x;
}`;
export const dropProgram = (): Later => later('drops', DROP, DROP_V);
export const dropQuads = (): Quads => new Quads([4, 2], 64);
/** The sky's light in what is clear: a drop, ice, a thread. */
export function skyLight(s: SkyState): [number, number, number] {
  const a = s.ambient;
  const l = 0.05 * (1 - s.day);
  return [a[0] * 0.95 + l, a[1] * 0.95 + l * 1.1, a[2] * 0.95 + l * 1.4];
}
