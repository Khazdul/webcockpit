// A group of summits, for the horizon and for the zones that lie among mountains: draw.ts's PEAK is one long crest with folds down it, this is some
// pyramids of rock beside and before each other, each with an edge down its middle, light on the one side of it and shade on the other, and snow in its gullies.

/** `a`: how craggy (0 to 1), how far down the snow lies (part of its height; 0: none), which side has the light (-1, 1), where its summit is (-1 to 1 over its box);
 *  `b`: how steep to the left and to the right (1: as wide as high), how high the lesser ones are (part of it), how high its foot is, that joins them;
 *  `more[1]`: how near it is (0 to 1): then one sees the stone itself; below 0 how far off (to -1): air lies between its light side and its dark one. */
export const ALP = `
vec3 alp() {
  float H = vBox.w, seed = vHow.y, half_ = vBox.z / H * 1.08; vec2 p = q / H * 1.08, at = p;
  // (No line of it is straight: the place is bent, and what follows from it all with it.)
  p.x += ((noise(at * vec2(0.110, 0.080) + seed).r - 0.5) * 0.26 + (noise(at * vec2(0.42, 0.30) + seed).g - 0.5) * 0.07) * (0.4 + 0.6 * vA.x);
  p.y += (noise(vec2(at.x * 0.60, seed)).r - 0.5) * 0.055 * vA.x;
  float all = vB.w * (0.75 + 0.7 * (noise(vec2(at.x * 0.10, seed + 0.31)).r - 0.2)) * (1.0 - smoothstep(0.42, 0.96, abs(q.x) / vBox.z)) - p.y, near_ = 9.0, dx = 0.0, top = 1.0, n = 0.0;
  for (int i = 0; i < 6; i++) {
    float k = float(i); vec2 h = hash2(vec2(k + 1.0, seed * 57.0));
    float c = i == 0 ? vA.w * half_ : (-0.84 + 0.336 * (k - 1.0) + 0.24 * h.x) * half_, high = i == 0 ? 1.0 : vB.z * (0.62 + 0.55 * h.y) * (1.0 - 0.30 * abs(c) / half_);
    float x = p.x - c, steep = (x < 0.0 ? vB.x : vB.y) * (i == 0 ? 1.0 : 0.80 + 0.5 * h.x), t = abs(x) * steep / high;
    float in_ = high * (1.0 - pow(t, 0.90)) + high * vA.x * 0.34 * (0.5 - abs(2.0 * noise(vec2(x * 0.21 + k * 0.37, seed + 0.2)).g - 1.0)) * smoothstep(0.02, 0.28, t) - p.y;
    all = max(all, in_);
    // (The lowest stands before the others.)
    if (in_ > 0.0 && high < near_) { near_ = high; dx = x; top = high; n = k; }
  }
  // (No side of its box is seen.)
  all = min(all, (0.95 - abs(p.x) / half_) * half_ * 1.1 - p.y * 0.16);
  if (all * H < -3.0) return vec3(0.0);
  float down = max(top - p.y, 0.0), edge = dx - (noise(vec2(p.y * 0.13, seed + n * 0.23)).r - 0.5) * 0.85 * down, far_ = max(-vMore.y, 0.0), side = smoothstep(-0.022 - 0.09 * far_, 0.022 + 0.09 * far_, edge * vA.z);
  // Lesser edges run down from it, slanting outwards.
  float out_ = abs(edge) - 0.42 * down, u = out_ * 0.24 + n * 0.41 + seed, fall = noise(vec2(u, down * 0.040)).r - noise(vec2(u + 0.013, down * 0.040)).r, small = noise(vec2(u * 2.6, down * 0.12 + seed)).g - 0.5;
  float lit = sat(mix(0.86 - 0.18 * far_, 0.10 + 0.36 * far_, side) + fall * 2.6 * (side > 0.5 ? 0.6 : 1.0) + small * 0.55);
  float line = 1.0 - vA.y * (0.72 + 0.75 * noise(vec2(u * 1.3, seed + 0.6)).g), snow = vA.y > 0.0 ? smoothstep(-0.07, 0.09, p.y - line + small * 0.42 + 0.10 * (lit - 0.5)) : 0.0;
  // (Where it is steepest under the crest the rock is bare in bands.)
  snow *= 1.0 - (0.55 - 0.45 * vMore.y) * smoothstep(0.58, 0.74, noise(vec2(u * 1.9 + 0.4, p.y * 0.25 + seed)).r);
  if (vMore.y > 0.0) {
    // Near by: cracks down it and across, and what has broken off along them.
    vec2 w = vec2(u * 5.0 + small * 0.05, down * 0.55 + seed); float a = noise(w).r, b = noise(w + vec2(0.020, 0.030)).r, c = noise(vec2(p.x * 0.9 + small * 0.1, p.y * 2.1 - p.x * 0.5)).g;
    lit = sat(lit + vMore.y * ((a - b) * 3.0 + (c - 0.5) * 0.7)); snow *= 1.0 - 0.75 * vMore.y * smoothstep(0.50, 0.38, c) * smoothstep(0.75, 0.35, lit);
  }
  // (Deep in the mist nothing of it is told apart, or its snow would lie there in shards.)
  float mist = smoothstep(0.92, 0.55, mix(vAir.x, vAir.y, smoothstep(vAir.z - vAir.w, vAir.z, vBox.y - q.y)));
  return vec3(cov(all * H * 0.66), mist * mix(0.02 + 0.13 * lit, 0.13 + 0.50 * lit, snow), 0.0);
}`;
