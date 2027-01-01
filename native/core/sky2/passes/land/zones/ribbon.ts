// A river seen from above, far below and away over flat land: it winds as it does on a map, laid down in depth, wide at one's feet and a thread at last. It is water as WATER is: with `water: true`
// for the scene it has the waves, the glitter and the sky in it, and no snow lies on it.

import type { Shape } from '../draw';
import type { Depth, Drawn } from '../scenes';

/** For a zone's `shapes`. a: how far its bends go to the sides, how close they follow each other, half its width (all in parts of its height, near), how broad its damp bank is (of its width); b: which way the whole of it goes (x at its far end from its foot's middle, px), its phase. */
export const ribbon = (kind: number): Shape => ({
  kind, name: 'ribbon', glsl: `
  vec3 ribbon() {
    // On the ground itself: x and how far off (z, 1 at one's feet); there it is as wide everywhere, and lies in long flat reaches where it goes across.
    float t = sat(q.y / vBox.w), H = vBox.w, z = 1.0 / (1.04 - t), x = (q.x - vB.x * t) / H * z, g = vA.y * z, s = vB.y;
    float mid = vA.x * (sin(g + s) + 0.34 * sin(g * 2.3 + s * 1.7)), way = vA.x * vA.y * (cos(g + s) + 0.78 * cos(g * 2.3 + s * 1.7)), slant = 1.0 / sqrt(1.0 + way * way), n = noise(vec2(x * 0.32 + s, z * 0.32)).r - 0.5, m = noise(vec2(x * 1.3, z * 1.3 + s)).g - 0.5;
    float d = vA.z * (1.0 + 0.55 * n + 0.18 * m) - abs(x - mid) * slant, aa = z / H * mix(z, 1.0, slant) * 1.1 + vA.z * 0.05;
    float wet = smoothstep(-aa, aa, d), bank = smoothstep(-vA.z * vA.w * (1.0 + 1.2 * m) - aa, 0.0, d) * 0.62, gone = smoothstep(1.0, 0.90, t);
    return vec3(max(wet, bank) * gone, 0.10 * (1.0 - wet), wet * wet);
  }` });
export const river = (o: Drawn, d: Depth, kind: number, X: number, y: number, half: number, tall: number, a: readonly [number, number, number, number], to: number, phase: number): void =>
  void o.put(d, X, y, { kind, half, tall, seed: 0.5, a, b: [to * o.u, phase, 0, 0] });
