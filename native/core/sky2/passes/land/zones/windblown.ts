// What the wind has made on bare land: a thorn that has grown away from it, its whole crown streaming to one side; and an old pine, bent, its needles in flat clouds.

import type { Shape } from '../draw';

/** a: which way it streams (1: to the right), half its trunk's width, px, its tone. */
export const thorn = (kind: number): Shape => ({
  kind, name: 'thorn', glsl: `
  vec3 thorn() {
    float H = vBox.w, W = vBox.z, seed = vHow.y; vec2 p = vec2(q.x * vA.x, q.y); float y = clamp(p.y / H, 0.0, 1.0);
    // The trunk stands to the windward, leans over, and its boughs go on along the wind.
    float mid = -0.50 * W + W * 0.60 * y * y + (noise(vec2(y * 0.4, seed)).r - 0.5) * H * 0.16 * y, d = min(vA.y * (1.0 - 0.6 * y + 0.9 * exp(-y / 0.05)) - abs(p.x - mid), H * 0.62 - p.y);
    for (int i = 0; i < 4; i++) {
      float n = float(i); vec2 a = vec2(-0.44 * W + 0.09 * W * n, H * (0.30 + 0.09 * n)), v = vec2(W * (0.80 + 0.10 * n - 0.16 * n * mod(n, 2.0)), H * (0.14 + 0.05 * n)), g = p - a; float t = sat(dot(g, v) / dot(v, v)); g -= v * t + vec2(0.0, H * 0.05 * sin(t * 5.0 + n)); d = max(d, vA.y * mix(0.42, 0.08, t) - length(g));
    }
    float x = (p.x + 0.62 * W) / (1.60 * W), under = H * (0.46 + 0.20 * x), over = H * (0.50 + 0.46 * pow(sat(x * 2.6), 0.6) - 0.16 * x), s = max(H * 0.022, 2.0);
    over += (noise(vec2(p.x / H * 0.5, seed)).g - 0.5) * H * 0.18; under += (noise(vec2(p.x / H * 0.8, seed + 0.4)).r - 0.5) * H * 0.22;
    // (Its leaves lie in streaks, thin where they end.)
    vec2 l = vec2(p.x * 0.45, p.y - p.x * 0.10) / s; float leaf = min(over - p.y, p.y - under) / (H * 0.10) + (noise(l * 0.11 + seed).g - 0.5) * 1.7 + (noise(l * 0.045 + seed).r - 0.5) * 1.5 - 1.1 * smoothstep(0.55, 1.0, x) - 3.0 * smoothstep(0.06, 0.0, x);
    float a = smoothstep(0.0, 0.7, leaf) * 0.96 * step(0.0, x) * step(x, 1.02);
    return vec3(max(cov(d) * smoothstep(0.0, H * 0.012 + 1.0, p.y), a), vA.z * (0.6 + 0.5 * a), 0.0);
  }` });
/** a: which way it is bent (1: to the right), half its trunk's width, px, its tone. */
export const pine = (kind: number): Shape => ({
  kind, name: 'pine', glsl: `
  vec3 pine() {
    float H = vBox.w, W = vBox.z, seed = vHow.y; vec2 p = vec2(q.x * vA.x, q.y); float y = clamp(p.y / H, 0.0, 1.0);
    float mid = W * (0.62 * y * y - 0.30) + sin(y * 5.2 + seed * 6.0) * H * 0.022 * y, d = min(vA.y * (1.0 - 0.72 * y + 0.8 * exp(-y / 0.04)) - abs(p.x - mid), H * 0.84 - p.y), a = 0.0;
    for (int i = 0; i < 6; i++) {
      float n = float(i), side = mod(n, 2.0) * 2.0 - 1.0, h = 0.44 + 0.074 * n; vec2 r = hash2(vec2(n + 4.0, seed * 37.0));
      vec2 from = vec2(W * (0.62 * h * h - 0.30), H * h), to = vec2(from.x + W * (side > 0.0 ? 0.50 - 0.050 * n : -0.36 + 0.040 * n) * (0.8 + 0.4 * r.x), H * (h + 0.05 + 0.05 * r.y)), v = to - from, g = p - from; float t = sat(dot(g, v) / dot(v, v));
      d = max(d, vA.y * mix(0.36, 0.08, t) - length(g - v * t + vec2(0.0, H * 0.04 * t * (1.0 - t) * 4.0)));
      // The cloud on it: flat below, uneven above.
      vec2 c = (p - to + vec2(v.x * 0.10, 0.0)) / vec2(W * (0.34 + 0.10 * r.y), H * (0.072 + 0.022 * r.x)); c.y = c.y < 0.0 ? c.y * 2.3 : c.y; float s = max(H * 0.012, 1.8);
      a = max(a, smoothstep(-0.10, 0.45, 1.0 - dot(c, c) + (noise(p / s * vec2(0.05, 0.09) + seed + n * 0.13).r - 0.5) * 1.7 + (noise(p / s * 0.16 + seed).g - 0.5) * 0.9));
    }
    return vec3(max(cov(d) * smoothstep(0.0, H * 0.012 + 1.0, p.y), a * 0.97), vA.z * (0.6 + 0.5 * a), 0.0);
  }` });
