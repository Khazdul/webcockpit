// Ground with light on it. draw.ts's HILL has only its ridge lit, and is nearly black near one; where the colour of the ground is what tells a zone, it is this.

import type { Shape } from '../draw';
import type { Depth, Drawn } from '../scenes';

/** For a zone's `shapes`, under a number of its own. more: how light it is, how much of that comes in patches. */
export const turf = (kind: number): Shape => ({
  kind, name: 'turf', glsl: `
  vec3 turf() {
    float u = vB.w, X = (uSize.x - (vBox.x + q.x)) / u;
    float top = vBox.w * 0.5 + vA.x * (0.5 * sin(X * 0.0021 * vA.y + vB.x) + 0.3 * sin(X * 0.0053 * vA.y + vB.y) + 0.2 * sin(X * 0.0113 * vA.y + vB.z)) + (noise(vec2(X * 0.0032, vB.x)).r - 0.5) * vA.z;
    float d = top - q.y; if (d < -4.0) return vec3(0.0);
    // (Patches lie flat, and are longer the nearer they are.)
    float down = d / u, v = 2.2 * log(1.0 + down * 0.03), n = noise(vec2(X * 0.0009 + vB.y, v * 0.30)).r, m = noise(vec2(X * 0.0060, v * 1.1 + vB.x)).g;
    float tone = vMore.y * (1.0 + vMore.z * ((n - 0.5) * 2.2 + (m - 0.5) * 0.9)) * smoothstep(-2.0, 10.0, down);
    return vec3(cov(d), clamp(tone + 0.10 * smoothstep(6.0, 0.0, down), 0.0, 0.76), 0.0);
  }` });

/** A hill of it: as `o.hill`. */
export function lea(o: Drawn, d: Depth, kind: number, light: number, patches = 0.7): void {
  const n = o.things.length;
  o.hill(d);
  Object.assign(o.things[n]!, { kind, more: [0, light, patches, 0] });
}
