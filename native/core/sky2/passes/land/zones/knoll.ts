// A round rise by itself, with light on its turf and a foot that goes over into the grass; and a way that runs from one's feet until it is lost.
// For the zones that have them (turf.ts is the ground they lie on).

import type { Shape } from '../draw';
import type { Depth, Drawn } from '../scenes';

/** For a zone's `shapes`, under a number of its own. a: how round its top is (1.2; under 1 it is broad and flat), how light, how much of that in patches, how far its foot goes over into what is before it, px. */
export const knoll = (kind: number): Shape => ({
  kind, name: 'knoll', glsl: `
  vec3 knoll() {
    float k = q.x / vBox.z, e = max(1.0 - k * k, 0.0), top = vBox.w * pow(e, vA.x) * (1.0 + 0.10 * (noise(vec2(k * 0.20 + vHow.y, 0.2)).r - 0.5)), d = top - q.y; if (d < -4.0) return vec3(0.0);
    float u = uSize.y / 1440.0, down = d / u, n = noise(vec2(q.x / u * 0.0010 + vHow.y, down * 0.0030)).r, m = noise(vec2(q.x / u * 0.0050, down * 0.012 + vHow.y)).g;
    float tone = vA.y * (1.0 + vA.z * ((n - 0.5) * 2.0 + (m - 0.5) * 0.8)) * smoothstep(-2.0, 10.0, down) + 0.08 * smoothstep(6.0, 0.0, down);
    return vec3(cov(d) * smoothstep(0.0, max(vA.w, 1.0), q.y + vA.w * 0.4 * m), clamp(tone, 0.0, 0.76), 0.0);
  }` });
/** Its top's height over its foot at X, px of 1440 (without its unevenness). */
export const rises = (X: number, mid: number, half: number, tall: number, round = 1.2): number => tall * Math.max(0, 1 - ((X - mid) / half) ** 2) ** round;
export function rise(o: Drawn, d: Depth, kind: number, X: number, y: number, half: number, tall: number, seed: number, { round = 1.2, light = 0.38, patches = 0.6, foot = 14 } = {}): void {
  o.put(d, X, y, { kind, half, tall: tall * 1.08, seed, a: [round, light, patches, foot * o.u] });
}

/** For a zone's `shapes`. a: where it ends (x from its foot's middle), how far it winds, half its width at the foot, px; b: how light it is, how much of its ruts is worn away (0.35: all), how wide it is at its end
 * (part of its foot), and is it a track: two ruts, and grass between them (1). */
export const way = (kind: number): Shape => ({
  kind, name: 'way', glsl: `
  vec3 way() {
    float t = sat(q.y / vBox.w), k = 1.0 - t, mid = vA.x * (1.0 - k * k) + vA.y * sin(t * 5.0) * k * t * 2.0, w = vA.z * (vB.z + (1.0 - vB.z) * pow(k, 1.7)), x = (q.x - mid) / w;
    float ruts = smoothstep(0.30, 0.10, abs(abs(x) - 0.46)), n = noise(vec2(x * 0.12, log(k + 0.06) * 0.8)).r, d = (1.0 - abs(x) + 0.35 * (n - 0.5)) * w;
    float two = smoothstep(0.44, 0.16, abs(abs(x) - 0.52)) * (0.70 + 0.6 * (n - 0.3));
    return vec3(smoothstep(-0.10 * w - 0.6, 0.12 * w + 0.6, d) * mix(1.0, two, vB.w) * smoothstep(1.0, 0.95, t) * 0.66, vB.x * (1.0 + 0.16 * (n - 0.5) - (0.35 - vB.y) * ruts), 0.0);
  }` });
