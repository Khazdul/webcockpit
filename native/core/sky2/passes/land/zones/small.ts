// A small tree in leaf: one soft crown, flat and in one tone, broad and a little uneven, frayed only at the size of its leaves. For those under some 200 px, where
// leafed.ts's boughs, each with its own leaves, are too few and too large, and the crown comes out torn.

import type { Shape } from '../draw';
import type { Depth, Drawn } from '../scenes';

/** For a zone's `shapes`, under a number of its own. a: half its trunk's width, px, how high its crown begins, how light it is; more.x: how far it leans. */
export const small = (kind: number): Shape => ({
  kind, name: 'small', glsl: `
  vec3 small() {
    float H = vBox.w, W = vBox.z * 0.90, seed = vHow.y, y = max(q.y, 0.0) / H, from = vA.y, mid = from + (1.0 - from) * 0.46, open_ = 1.0;
    float bend = (noise(vec2(y * 0.3, seed)).r - 0.5) * W * 0.22 * y, wood = min(vA.x * (1.0 - 0.75 * y + 0.7 * exp(-y / 0.04)) - abs(q.x - bend), H * mid - q.y);
    // Its boughs go up into it from the trunk, so that it does not stand on a pole.
    for (int i = 0; i < 4; i++) {
      float n = float(i), side = mod(n, 2.0) * 2.0 - 1.0; vec2 a = vec2(bend * 0.6, H * (from - 0.07 + 0.05 * n)), v = vec2(side * W * (0.33 - 0.05 * n), H * (0.24 + 0.04 * n)), p = q - a; float t = sat(dot(p, v) / dot(v, v));
      wood = max(wood, vA.x * mix(0.50, 0.16, t) - length(p - v * t));
    }
    vec2 f = q + (vec2(noise(q / H * 0.45 + seed).r, noise(q / H * 0.45 + seed + 0.4).g) - 0.5) * H * 0.07;
    for (int i = 0; i < 7; i++) {
      float n = float(i), an = (n - 0.5) * 0.628; vec2 h = hash2(vec2(n + 1.0, seed * 57.0)), c = i == 0 ? vec2(0.0, mid) : vec2(cos(an) * W * (0.34 + 0.24 * h.x) / H, mid - 0.06 + sin(an) * (1.0 - from) * (0.17 + 0.17 * h.y));
      vec2 r = i == 0 ? vec2(W * 0.60, H * (1.0 - from) * 0.36) : vec2(W * (0.34 + 0.08 * h.y), H * (1.0 - from) * (0.22 + 0.06 * h.x)), p = (f - vec2(bend, 0.0) - c * H) / r; open_ *= 1.0 - 0.96 * exp(-dot(p, p) * 1.1);
    }
    float s = max(H * 0.022, 2.2), leaf = smoothstep(0.44, 0.84, 1.0 - open_ + (noise(q / s * 0.110 + seed).g - 0.5) * 0.46 + (noise(q / s * 0.045 + seed + 0.3).r - 0.5) * 0.34) * 0.97, a = max(cov(wood) * smoothstep(0.0, H * 0.014 + 1.0, q.y), leaf);
    return vec3(a, mix(vA.z * 0.45, vA.z * (0.90 + 0.18 * y), leaf), 0.0);
  }` });
export const little = (o: Drawn, d: Depth, kind: number, X: number, y: number, tall: number, seed: number, { wide = 0.56, lean = 0, from = 0.24, light = 0.26 } = {}): void =>
  void o.put(d, X, y, { kind, half: tall * wide, tall, seed, a: [tall * 0.032 * o.u, from, light, 0], more: [lean, 0, 0, 0] });
