// What marshes are made of, for the zones that have them: sedge on its low islands, lily pads lying on the water, cattails.

import { REED, type Shape } from '../draw';
import { type Depth, Drawn, dice } from '../scenes';

/** An island of sedge: hardly any ground, and blades all over it that lean out at its ends. a: how high its ground is (part of its height; 0: it stands on land), its tone, how broad a blade is, px. */
export const sedge = (kind: number): Shape => ({
  kind, name: 'sedge', glsl: `
  vec3 sedge() {
    float W = vBox.z, H = vBox.w, k = q.x / W, seed = vHow.y, env = max(1.0 - k * k, 0.0), ground = H * vA.x * pow(env, 0.6), d = min(ground - q.y, (1.0 - abs(k)) * W * 0.4), up = 0.0;
    for (int s = 0; s < 3; s++) {
      float n = float(s), c = vA.z * (2.0 + 0.9 * n), t = max(q.y - ground * 0.5, 0.0) / H, x = q.x - k * W * 0.10 * t * t * 3.0, i = floor(x / c);
      for (int j = -1; j < 2; j++) {
        vec2 h = hash2(vec2(i + float(j), seed * 57.0 + n * 9.0)); float at = (i + float(j) + 0.2 + 0.6 * h.x) * c, e = at / W, tall = H * (0.40 + 0.60 * h.y * (0.6 + 0.8 * noise(vec2(at / H * 0.12 + seed, n)).r)) * pow(max(1.0 - e * e, 0.0), 0.45), f = q.y / max(tall, 1.0);
        float b = min(vA.z * 0.5 * sqrt(max(1.0 - f, 0.0)) - abs(x - at - (h.x - 0.5) * tall * 0.55 * f * f), tall - q.y); if (b > d) { d = b; up = f; }
      }
    }
    return vec3(cov(d) * (vA.x > 0.0 ? step(-1.0, q.y) : smoothstep(0.0, 0.10 * H, q.y)), vA.y * (0.55 + 0.75 * up), 0.0);
  }` });

/** Lily pads on still water, each a flat leaf with its notch, the nearer the larger; some lie over each other, and between them are ways of open water. a: how large the nearest are, px; how many; their tone. */
export const pads = (kind: number): Shape => ({
  kind, name: 'pads', glsl: `
  vec3 pads() {
    float t = 1.0 - q.y / vBox.w, a = 0.0, tone = 0.0; if (t < 0.02 || t > 1.0) return vec3(0.0);
    // (A plane seen aslant: rows as far apart as they look.)
    float z = log(1.0 + t * 9.0) * 6.0;
    for (int r = -1; r < 2; r++) {
      float row = floor(z) + float(r), yt = (exp((row + 0.5) / 6.0) - 1.0) / 9.0, size = vA.x * (0.10 + 0.90 * yt); if (yt > 1.0) continue;
      float x = q.x / (size * 2.3) + 0.5 * mod(row, 2.0), i = floor(x);
      for (int j = -1; j < 2; j++) {
        vec2 h = hash2(vec2(i + float(j), row + vHow.y * 31.0)), g = hash2(vec2(row + 7.0, i + float(j)));
        float cx = (i + float(j) + 0.2 + 0.6 * h.x - 0.5 * mod(row, 2.0)) * size * 2.3, cy = (1.0 - yt) * vBox.w + (h.y - 0.5) * size * 0.5, s = size * (0.55 + 0.55 * g.x);
        if (noise(vec2(cx / vBox.z * 0.42 + vHow.y, yt * 0.55)).r + 0.25 * (g.y - 0.5) > vA.y) continue;
        vec2 p = (q - vec2(cx, cy)) / vec2(s, s * 0.27); float an = atan(p.y, p.x) - 6.2832 * g.y, cut = smoothstep(0.02, 0.10, abs(an - 6.2832 * floor(an / 6.2832 + 0.5)) - 0.12 * length(p)), b = smoothstep(0.0, 3.0 / s, 1.0 - length(p)) * cut;
        if (b > 0.3) { a = b; tone = vA.z * (0.8 + 0.4 * h.y); }
      }
    }
    return vec3(a * smoothstep(1.0, 0.86, abs(q.x) / vBox.z), tone, 0.0);
  }` });

/** Cattails: some stalks from one root, long leaves about them, brown heads. `tall`: the highest. */
export function cattails(o: Drawn, d: Depth, X: number, y: number, wide: number, tall: number, n: number, seed: number): void {
  const r = dice(seed), { u } = o;
  for (let i = 0; i < n; i++) {
    const g = r() + r() - 1, high = tall * (0.62 + 0.38 * r()) * (1 - 0.35 * Math.abs(g)), head = r() < 0.42, lean = -g * high * 0.10 - high * (head ? 0.02 : 0.04 + 0.22 * r() * (r() < 0.5 ? 1 : -1));
    o.put(d, X + g * wide, y + 6 * r(), { kind: REED, half: Math.abs(lean) + 16 + tall * 0.02, tall: high, seed: r(), a: [lean * u, (r() - 0.5) * 9 * u, tall * (head ? 0.0085 : 0.011) * (0.8 + 0.4 * r()) * u, head ? 1 : 0] });
  }
}
