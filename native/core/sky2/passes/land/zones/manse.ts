// A house of a town where nobody trusts the street, or of old stone: windows few, small and each where it happened to come, some behind their shutters. draw.ts's HOUSE has them in rows, which on a high house looks like flats.

import type { Shape } from '../draw';

/** a: how broad, how high its wall, how high its roof, px; its gable to us (1) or its long side (0). b: its chimney's place from the middle, half its width (0: none), its top, px; how many of its windows are lit. more.x: how far it leans, .y: how many windows it has (0 to 1). */
export const manse = (kind: number): Shape => ({
  kind, name: 'manse', glsl: `
  vec3 manse() {
    float w = vA.x * 0.5, h = vA.y, r = vA.z, s = vHow.y, k = abs(q.x), u = uSize.y / 1440.0, lap = max(w * 0.06, 1.2), up = (q.y - h) / r, wave = (noise(vec2(q.x / w * 0.16, s)).r - 0.5) * r * 0.10, wall, roof;
    if (vA.w > 0.5) { float c = w / sqrt(w * w + r * r), e = (h + r * (1.0 - k / w) - q.y + wave * 0.4) * c; wall = min(w - k, e); roof = min(min(e + lap * 1.3, lap * 1.2 - e), w + lap - k); }
    else { wall = min(w - k, h - q.y); roof = min(w + lap - 0.20 * w * max(up, 0.0) - k, min(h + r + wave - q.y, q.y - h + lap + wave * 0.5)); }
    float chim = vB.y > 0.0 ? min(vB.y - abs(q.x - vB.x), min(vB.z - q.y, q.y - h)) : -9.0, board = noise(vec2(q.x / u * 0.011 + s, q.y / u * 0.0006)).g, slate = noise(vec2(q.x / u * 0.0024 + floor(q.y / (6.0 * u)) * 0.37, s)).r, a = max(max(cov(wall), cov(roof)), cov(chim)), ro = cov(roof);
    float tone = mix(0.05 + 0.06 * board, (vA.w > 0.5 ? 0.42 : 0.40 + 0.34 * (slate - 0.5)) + 0.16 * smoothstep(3.0 * u, 0.0, h + r - q.y), ro), lamp = 0.0;
    // (A high house has them one above the other, a long low one beside each other.)
    bool low = h < w * 1.5; float many = low ? 3.0 : clamp(floor(h / (w * 0.42)), 3.0, 6.0);
    for (int i = 0; i < 6; i++) {
      float n = float(i); if (n >= many) break; vec2 g = hash2(vec2(n + 1.0, s * 71.0)), f = hash2(vec2(n + 9.0, s * 37.0)); if (hash(vec2(n + 3.0, s * 19.0)) > vMore.y) continue;
      vec2 at = low ? vec2(((n + 0.25 + 0.5 * g.x) / 3.0 - 0.5) * 1.6 * w, h * (0.36 + 0.26 * g.y)) : vec2((g.x - 0.5) * 1.36 * w, h * (0.12 + 0.80 * (n + 0.2 + 0.6 * g.y) / many)), size = (vec2(w * 0.050, w * 0.080) + vec2(0.9, 1.3) * u) * (0.80 + 0.45 * f.x), p = q - at, e = size - abs(p); float pane = smoothstep(-0.7, 0.7, min(e.x, e.y)) * (1.0 - ro), lit = step(f.y, vB.w), shut = step(0.60, g.x * 0.5 + f.x * 0.5) * (1.0 - lit);
      tone += pane * (1.0 - lit) * mix(0.13, 0.05 * step(0.35 * size.x, abs(p.x)), shut); lamp += lit * (pane * (0.55 + 0.35 * g.y) * (1.0 - 0.45 * smoothstep(0.9, 0.2, abs(p.x))) + 0.18 * exp(-dot(p, p) / (size.y * size.y * 5.0)) * (1.0 - ro));
    }
    return vec3(a, tone, lamp * a);
  }` });
