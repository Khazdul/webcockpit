// A dead tree, bare and crooked, for every zone that has them.

import type { Shape } from '../draw';

/** For a zone's `shapes`, under a number of its own. A dead tree: a crooked trunk, and boughs that have lost all but their thickest twigs. a: how far it leans (part of its height). */
export const snag = (kind: number): Shape => ({
  kind, name: 'snag', glsl: `
  vec2 twig(vec2 p, vec2 v, float sag) { float t = sat(dot(p, v) / dot(v, v)); return vec2(length(p - v * t - vec2(0.0, sag * t * (1.0 - t) * 4.0)), t); }
  vec3 snag() {
    float H = vBox.w, y = q.y / H, seed = vHow.y, d = -99.0; vec2 p = q - vec2(vA.x * H * y * y + (noise(vec2(y * 0.30, seed)).r - 0.5) * H * 0.20 * sat(y * 3.0), 0.0);
    d = min(H * (0.030 * (1.0 - 0.9 * y) + 0.030 * exp(-max(y, 0.0) / 0.035)) - abs(p.x), min(H * 0.86 - q.y, q.y + H * 0.01));
    vec2 w = p + (vec2(noise(q / H * 0.9 + seed).r, noise(q / H * 0.9 + seed + 0.4).g) - 0.5) * H * 0.10;
    for (int i = 0; i < 9; i++) {
      float n = float(i), t = n / 8.0, side = mod(n, 2.0) * 2.0 - 1.0; vec2 h = hash2(vec2(n + 3.0, seed * 43.0)); if (h.x < 0.16) continue;
      vec2 at = vec2(0.0, H * (0.30 + 0.52 * t)), v = vec2(side * (0.36 - 0.20 * t) * (0.6 + 0.7 * h.x), 0.06 + 0.20 * h.y) * H, l = twig(w - at, v, H * 0.05 * (h.y - 0.65));
      d = max(d, H * mix(0.013, 0.0022, l.y) + 0.25 - l.x);
      vec2 off = vec2(v.x * 0.42, H * (0.06 + 0.09 * h.x)); l = twig(w - at - v * 0.55 - vec2(0.0, H * 0.05 * (h.y - 0.65)), off, 0.0); d = max(d, H * mix(0.0058, 0.0014, l.y) + 0.2 - l.x);
      l = twig(w - at - v * 0.80, vec2(v.x * 0.30, -H * 0.05 * h.y), 0.0); d = max(d, H * mix(0.0040, 0.0012, l.y) + 0.2 - l.x);
    }
    return vec3(cov(d), 0.07 + 0.16 * smoothstep(-0.02 * H, 0.02 * H, p.x), 0.0);
  }` });
