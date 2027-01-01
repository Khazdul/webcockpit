// A tree in leaf as one sees it against the light: flat, in one tone, its edge made of leaves and the sky between them. Never lumps with a lit and
// a dark side, nor a crown on a bare pole: the owner took that for poor 3D (scenery-zones.md, "What the owner likes").

import type { Shape } from '../draw';

/** For a zone's `shapes`, under a number of its own. a: how many lamps, half the trunk's width, px, how wide its platform is (0: none), how high its
 * crown begins; b: how broad it is (0: tall, tier over tier; 1: an oak's round), how dense, how light its trunk is, how light its leaves. */
export const leafed = (kind: number): Shape => ({
  kind, name: 'leafed', glsl: `
  vec2 spray(vec2 p, vec2 v, float sag) { float t = sat(dot(p, v) / max(dot(v, v), 1.0)); return vec2(length(p - v * t - vec2(0.0, sag * t * (1.0 - t) * 4.0)), t); }
  vec3 leafed() {
    float H = vBox.w, W = vBox.z * 0.80, seed = vHow.y, y = max(q.y, 0.0) / H, from = vA.w, broad = vB.x, near_ = smoothstep(0.055, 0.15, H / uSize.y);
    // The trunk goes on into the crown, thinner and thinner, and is wide at its foot.
    float bend = (noise(vec2(y * 0.25, seed)).r - 0.5) * W * 0.45 * y * (0.4 + y), w0 = vA.y * mix(1.0 - 0.86 * y, 0.10, smoothstep(from + 0.10, 0.95, y)) + vA.y * (0.50 * exp(-y / 0.060) + 0.35 * exp(-y / 0.015));
    float wood = min(w0 - abs(q.x - bend), H * mix(0.87, 0.60, broad) - q.y), bare = cov(wood), dens = 0.0;
    vec2 f = q + (vec2(noise(q / H * 0.55 + seed).r, noise(q / H * 0.55 + seed + 0.4).g) - 0.5) * H * 0.075 + (vec2(noise(q / H * 1.9 + seed).g, noise(q / H * 1.9 + seed + 0.2).r) - 0.5) * H * 0.045;
    for (int i = 0; i < 13; i++) {
      // A bough, out and then up, and what it carries lies flat on it.
      float n = float(i), t = (n + 0.3) / 13.0, side = i == 12 ? 0.12 : mod(n, 2.0) * 2.0 - 1.0; vec2 h = hash2(vec2(n + 1.0, seed * 57.0));
      float tall = pow(max(1.0 - t * t, 0.0), 0.72) * (0.66 + 0.34 * smoothstep(0.0, 0.3, t)), round_ = sqrt(max(1.0 - pow(abs(t * 1.55 - 0.55), 2.2), 0.0)), reach = W * mix(tall, round_, broad) * (0.62 + 0.42 * h.x); if (i == 12) reach = W * mix(0.36, 0.60, broad);
      vec2 at = vec2(bend, H * mix(from - 0.05 + (0.90 - from) * t, from - 0.05 + (0.60 - from) * t, broad)), v = vec2(side * reach * 0.78, H * mix(0.035 + 0.055 * h.y, (0.05 + 0.44 * t) * (0.7 + 0.5 * h.y), broad));
      vec2 l = spray(q - at, v, -H * 0.018); wood = max(wood, mix(vA.y * 0.42 * (1.0 - 0.70 * t), 0.3, l.y) + 0.2 - l.x);
      vec2 r = vec2(reach * mix(0.64, 0.46, broad) + H * 0.02, H * mix(0.027 + 0.020 * h.y, 0.085 + 0.03 * h.y, broad)), p = (f - at - v * 0.74 - vec2(0.0, r.y * 0.35)) / r;
      // (Straight under it, drooping a little; over it, thinning out.)
      dens = 1.0 - (1.0 - dens) * (1.0 - 0.94 * exp(-dot(p, p) * 1.15));
    }
    dens = max(dens - 0.05, 0.0) * 1.05 * vB.y * mix(1.0, 0.45 + 1.15 * noise(q / H * 1.3 + seed * 5.0).r, 0.8 * near_); float a = cov(wood) * smoothstep(0.0, H * 0.014 + 1.0, q.y - H * 0.014 * noise(vec2(q.x / H * 3.0, seed)).r), tone = vB.z, leaf = 0.0, hue = 0.0;
    // Near one leaf for leaf; far off only the soft edge of them.
    // (The trunk is of one colour all the way: before it they are fewer, and each covers it or does not.)
    float s = max(H * 0.0078, 2.7), many = dens * mix(1.0, 0.50, bare * near_);
    for (int k = 0; k < 4; k++) {
      float n = float(k), c = s * (1.0 - 0.13 * n), an = 0.6 + n * 1.1; vec2 g = mat2(cos(an), sin(an), -sin(an), cos(an)) * q / c + n * 7.3, i = floor(g), h = hash2(i + seed * 91.0 + n * 17.0), h2 = hash2(i.yx + seed * 37.0 + n * 5.0);
      if (dens < 0.03 || h.x > many * 1.05) continue;
      vec2 e = g - i - 0.5 - (h2 - 0.5) * 0.35; float m = h.y * 6.283; e = vec2(e.x * cos(m) + e.y * sin(m), e.y * cos(m) - e.x * sin(m)); float d = (0.30 * (1.0 - e.x * e.x / 0.23) - abs(e.y)) * c, here = cov(d);
      if (here > leaf) { leaf = here; hue = h2.x - 0.5; }
    }
    float soft = smoothstep(0.30, 0.62, dens + (noise(q / uSize.y * 6.0 + seed).r - 0.5) * 0.55); leaf = mix(soft * 0.96, max(leaf, 0.80 * smoothstep(0.55, 1.0, dens) * (1.0 - bare)), near_); leaf = mix(leaf, smoothstep(0.40, 0.60, leaf), bare);
    // One tone, and a breath of the sky over all of it from above.
    float leaves_ = vB.w * (0.86 + 0.24 * smoothstep(from, 1.0, y)) + 0.07 * hue * near_; tone = mix(tone, leaves_, leaf); a = max(a, leaf);
    float lamp = 0.0;
    for (int k = 0; k < 9; k++) {
      float n = float(k); if (n >= vA.x) break; vec2 e = hash2(vec2(n + 1.0, seed * 57.0)); float high = from + (1.0 - from) * (0.02 + 0.62 * e.y);
      vec2 g = q - vec2((e.x - 0.5) * 1.5 * W * (1.0 - 0.6 * e.y), H * high); float r = max(H * 0.0062, 1.15), l = length(g) / r; lamp += 0.95 * smoothstep(1.3, 0.4, l) + 0.17 * exp(-l * l / 16.0) + 0.06 * exp(-l * l / 140.0);
    }
    if (vA.z > 0.0) {
      // The platform about its trunk, with a rail.
      vec2 g = vec2(abs(q.x - bend), q.y - H * (from - 0.085)); float half_ = W * 0.46 * vA.z, deck = min(half_ - g.x, H * 0.0055 - abs(g.y)), rail = min(half_ - g.x, 0.6 - abs(g.y - H * 0.028)), post = min(0.6 - abs(fract(g.x / half_ * 3.0) - 0.5) * half_ / 3.0, min(g.y, H * 0.028 - g.y));
      float strut = min(H * 0.0030 - abs(g.y + (half_ * 0.80 - g.x) * 0.55) * 0.88, min(half_ * 0.80 - g.x, -g.y)), p = cov(max(max(deck, rail), max(post, strut))); tone = mix(tone, vB.z, p); a = max(a, p);
    }
    return vec3(a, tone * a, lamp);
  }` });
