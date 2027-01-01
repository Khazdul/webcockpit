// What is wet: the shores bend as a river's do, and yet the middle of every room is whole its own kind. The water's bed, its depth and its bars are painted
// once, with the land (BED_GLSL, dusk/paint.ts), the same picture at every graphics level: where one swims it is blue-green and dark, where one wades the
// brown bed is seen and bars of gravel lie along the current; the ground's program (dusk/ground.ts) lets it flow. A marsh is moss and sedge with black water
// winding between, never blue. By level (levels.ts): from Medium on stones, from High on the small tussocks and dead wood, and the bed breaks in the ripples, from Max on the light plays on it.

/**
 * How a shore runs. The squares are laid out as one soft shape (a spline over them, whose steps become bends), which a slow noise carries aside (`bend`) and a smaller one
 * makes coves in (`curl`); `spit`: so much more or less water between the rooms' middles. From `from` on there is water, from `to` on it is all water. `mine`: from a room's
 * middle to so far out it is all its own kind, and past the other no longer. The same in shore.ts and bake.ts.
 */
export const SHORE = { bend: 0.72, curl: 0.20, spit: 0.22, lean: 0.52, from: 0.33, to: 0.45, mine: [0.20, 0.44] } as const;

/**
 * The bed of the water, painted once with the ground (dusk/paint.ts; wants bake.ts GROUND_GLSL). What the paint's alpha says, everywhere: up to `line` land,
 * from there on water, deeper and deeper, up to `wade` one stands in it, at 1 one swims. So bars are land that lies in the river, snow and rain and all.
 */
export const DEPTH = { line: 0.52, wade: 0.88 } as const;
export const BED_GLSL = /* glsl */ `
uniform sampler2D uFlow;
// A bar of gravel: long, blunt towards the current, drawn out to a point below it. How high it is at d, rooms.
float lens(vec2 d, vec2 way, float far, float wide) {
  vec2 e = vec2(dot(d, way) / far, dot(d, vec2(-way.y, way.x)) / wide);
  e.y /= 1.0 - 0.45 * clamp(e.x, -1.0, 1.0);
  return (1.0 - length(e)) * wide;
}
float over_(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return max(a, b) + h * h * k * 0.25; }
bool wetCell(ivec2 q) { ivec4 k = cellAt(q); return k.r >= 7 && k.r <= 10 && k.b < 2 && ((k.a >> 4) & 7) != 1; }
// How high the bed is at p of what one wades: over 0 it is dry. Every such room has a bar or two of its own, and more water than bars; a pond of one room has none.
float barAt(vec2 p) {
  vec2 a = p - uGrid.xy + (vec2(fbm(p * 1.9 + 7.0), fbm(p * 1.9 + 23.0)) - 0.5) * 0.42;
  ivec2 c = ivec2(floor(a));
  // (The current as it goes on the whole, so that they lie along the river and bend with it.)
  vec2 way = vec2(0.0), v = (p - uGrid.xy) / uGrid.zw, e = 1.1 / uGrid.zw;
  for (int i = 0; i < 4; i++) way += textureLod(uFlow, v + e * vec2(i % 2 * 2 - 1, i / 2 * 2 - 1), 0.0).rg * 2.0 - 1.0; // (Lod: Direct3D takes no "texture" in a loop.)
  way += 0.25 * vec2(cos(p.x * 0.31 + 2.0 * sin(p.y * 0.23)), sin(p.y * 0.29 + 2.0 * sin(p.x * 0.19)));
  way = normalize(way + 1e-4);
  vec2 side = vec2(-way.y, way.x);
  float up = -0.5;
  for (int j = 0; j < 9; j++) {
    ivec2 q = c + ivec2(j % 3 - 1, j / 3 - 1);
    ivec4 k = cellAt(q);
    if (k.r != 7 || k.b > 1 || ((k.a >> 4) & 7) == 1) continue;
    if (!(wetCell(q + ivec2(1, 0)) || wetCell(q - ivec2(1, 0)) || wetCell(q + ivec2(0, 1)) || wetCell(q - ivec2(0, 1)))) continue;
    vec2 h = hash2(vec2(q) + 3.0), l = hash2(vec2(q) + 19.0), d = a - vec2(q) - 0.5;
    float to = h.x < 0.5 ? -1.0 : 1.0;
    up = over_(up, lens(d - side * to * mix(0.10, 0.32, l.y) - way * (h.y - 0.5) * 0.45, way, mix(0.36, 0.74, l.x), mix(0.10, 0.20, h.y)), 0.06);
    if (l.y > 0.45) up = over_(up, lens(d + side * to * mix(0.20, 0.38, l.x) + way * (h.y - 0.5) * 0.9, way, mix(0.22, 0.42, h.x), 0.085), 0.06);
  }
  return up + (fbm(p * 2.3 + 60.0) - 0.5) * 0.17 + (noise(p * 9.0) - 0.5) * 0.035;
}
`;

/** How the current is seen in the paint: a noise drawn out along the way it runs (on still water along the wind), -1..1. `size`: how fine. Wants NOISE_GLSL and uFlow. */
export const DRAWN_GLSL = /* glsl */ `
float drawnOut(vec2 p, float size) {
  float s = 0.0;
  for (int k = 0; k < 2; k++) {
    vec2 q = p;
    float to = k == 0 ? 1.0 : -1.0;
    for (int i = 0; i < 6; i++) {
      vec2 way = textureLod(uFlow, (q - uGrid.xy) / uGrid.zw, 0.0).rg * 2.0 - 1.0 + vec2(0.10, 0.035);
      q += normalize(way + 1e-4) * (to * 0.55 / size);
      s += noise(q * size + 80.0);
    }
  }
  return clamp((s / 12.0 - 0.5) * 4.6, -1.0, 1.0);
}
`;

/** Wants tiled, uCells, uFar, uGrid, uFine. */
export const WET_GLSL = /* glsl */ `
bool bogCell(ivec4 k) { return k.r == 7 && k.b < 2 && (k.a >> 4 & 7) == 1; }
// How much of a marsh it is at a place (rooms from the grid's corner).
float bogAt(vec2 at, ivec2 ci, bool own, vec2 jag) {
  vec2 q = at - 0.5 + jag * 1.10, i = floor(q), f = clamp((q - i - 0.5) * 1.5 + 0.5, 0.0, 1.0);
  vec4 w = vec4(0.0);
  for (int j = 0; j < 4; j++) w += vec4(equal(ivec4(j), ivec4(0, 1, 2, 3))) * (bogCell(ivec4(texelFetch(uCells, clamp(ivec2(i) + ivec2(j & 1, j >> 1), ivec2(0), ivec2(uGrid.zw) - 1), 0) * 255.0 + 0.5)) ? 1.0 : 0.0);
  f = f * f * (3.0 - 2.0 * f);
  float m = mix(mix(w.x, w.y, f.x), mix(w.z, w.w, f.x), f.y);
  // (A room's middle is its own.)
  return mix(m, own ? 1.0 : 0.0, 1.0 - smoothstep(0.24, 0.38, length(at - vec2(ci) - 0.5)));
}
vec2 lot2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
// Tussocks of one size at u (S to a room): how far one is from the nearest's middle (1: its rim), where one stands on it (its rim: 1), which it is. many: how many of them there are here.
float tussock(vec2 u, float many, out vec2 on, out vec2 which) {
  float a = 9.0;
  on = vec2(0.0); which = vec2(0.0);
  vec2 i0 = floor(u - 0.5);
  for (int j = 0; j < 4; j++) {
    vec2 k = i0 + vec2(j & 1, j >> 1), l = lot2(k), m = lot2(k + 57.0), d = u - k - 0.5 - (l - 0.5) * 0.62;
    if (m.x > many) continue;
    // (Many small and a few large, none quite round, and each lies its own way.)
    vec2 e = vec2(d.x * m.y + d.y * (1.0 - m.y), d.y * m.y - d.x * (1.0 - m.y)) / sqrt(m.y * m.y + (1.0 - m.y) * (1.0 - m.y));
    float wide = mix(0.16, 0.50, l.x * l.x * 0.7 + 0.3 * m.x / many), r = length(e * vec2(1.0, 1.0 + 0.5 * l.y)) / wide;
    if (r < a) a = r, on = d / wide, which = vec2(l.y, m.y);
  }
  return a;
}
// A marsh: its colour, how it slopes, how much of it is water (w). by: how near a river or a lake it is, whose water comes into it.
vec4 bogOf(vec2 p, vec4 d1, vec4 d2, vec4 d3, float px, float by, out vec2 lean) {
  // Near half of it is water, dark and still, with the sky in it: leads that wind from room to room and widen to pools. That is what tells it from a wood.
  vec2 w_ = p + (d1.rg - 0.5) * 0.52 + (d2.rg - 0.5) * 0.10;
  float run = abs(sin(w_.x * 2.05 + 1.9 * sin(w_.y * 1.27 + 0.6)) + sin(w_.y * 2.35 + 1.7 * sin(w_.x * 1.13 + 2.0)));
  vec4 slow = tiled(p * 0.17 + 0.3);
  float wide = mix(0.40, 1.22, smoothstep(0.38, 0.62, slow.b * 0.75 + d1.a * 0.25)) + 0.20 * by;
  float shore = (run - wide) / (0.30 + 0.5 * wide) + (d2.b - 0.5) * 0.30 + (d3.b - 0.5) * 0.05; // 0 at the water's edge, over 0 on land
  float wet = smoothstep(0.045, -0.045, shore), bank = smoothstep(0.62, 0.0, shore);
  // Moss in cushions, fresh and olive, a little rust and last year's sedge on the dry; black and soaked at the water.
  float moss = d1.b * 0.45 + d2.b * 0.55, dry = smoothstep(0.50, 0.62, d1.a * 0.6 + slow.a * 0.4);
  vec3 straw = vec3(0.190, 0.164, 0.086);
  vec3 c = mix(vec3(0.044, 0.050, 0.022), vec3(0.098, 0.106, 0.042), smoothstep(0.34, 0.66, moss + (d3.b - 0.5) * 0.16));
  c = mix(c, mix(vec3(0.098, 0.060, 0.032), straw * 0.70, smoothstep(0.44, 0.58, d2.a)), 0.62 * dry * smoothstep(0.42, 0.62, d2.a * 0.6 + d3.a * 0.4)) * (0.84 + 0.32 * d3.b);
  // (Low and even, like a mat, with sedge bleached along its edge: dappled it was a wood from above.)
  c = mix(c, straw * (0.55 + 0.5 * d3.b), 0.45 * smoothstep(0.20, 0.34, shore) * smoothstep(0.62, 0.40, shore));
  c *= mix(vec3(1.0), vec3(0.36, 0.34, 0.31), smoothstep(0.30, 0.0, shore));
  lean = (d2.rg - 0.5) * 0.7 + (d3.rg - 0.5) * 0.6;
  // Peat water: brown where it is thin over moss, black in its middle; here and there duckweed has drifted together.
  float deep = smoothstep(0.0, -0.40, shore);
  vec3 peat = mix(vec3(0.050, 0.044, 0.024), vec3(0.0125, 0.0150, 0.0125), deep);
  peat = mix(peat, vec3(0.062, 0.088, 0.026) * (0.4 + 1.2 * d3.b), 0.5 * (1.0 - 0.8 * deep) * (1.0 - min(1.0, 1.3 * uWeather.y)) * smoothstep(0.66, 0.72, d1.a * 0.50 + d2.b * 0.40 + d3.b * 0.10));
  if (px > 14.0) {
    float seen = smoothstep(14.0, 26.0, px), clump = smoothstep(0.38, 0.60, d1.b * 0.7 + slow.a * 0.3);
    vec2 on, which, on2, which2;
    // (They stand along the water and out in it, each by itself, and in drifts on the moss.)
    float many = mix(0.05, 0.52, clamp(0.60 * bank + 0.35 * clump, 0.0, 1.0)) * mix(1.0, 0.45, deep);
    float a = tussock(p * 2.7 + 0.3, many * 0.80, on, which);
    if (uFine > 1.5) {
      float b = tussock(mat2(0.83, 0.56, -0.56, 0.83) * p * 6.1, many * 0.8, on2, which2);
      if (b < a && a > 0.95) a = b, on = on2 * mat2(0.83, 0.56, -0.56, 0.83), which = which2 * 0.93;
    }
    // (Between them nothing of them is seen, nor of their shade.)
    if (a < 1.32) {
      // Sedge that hangs out all round from its middle, blade by blade, some fresh, some bleached; and rushes, dark.
      float turn = atan(on.y, on.x), odd = which.x * 40.0;
      float blade = 0.5 + 0.25 * sin(turn * 17.0 + odd + 2.6 * a) + 0.25 * sin(turn * 29.0 - odd * 1.7 - 3.0 * a + (d2.b - 0.5) * 6.0);
      float rim = a + (0.5 - blade) * 0.34 + (d3.b - 0.5) * 0.24;
      float is = seen * smoothstep(1.02, 0.84, rim);
      // (Its shade ends before the next cell's edge does: farther out it was cut off square.)
      float foot = seen * smoothstep(1.30, 0.85, a) * smoothstep(1.45, 0.70, length(on - vec2(0.22, 0.20))) * (1.0 - is);
      c *= 1.0 - 0.60 * foot;
      peat *= 1.0 - 0.45 * foot;
      vec3 head = mix(vec3(0.080, 0.090, 0.034), mix(vec3(0.140, 0.136, 0.056), straw, smoothstep(0.72, 0.95, which.x)), smoothstep(0.25, 0.75, which.x + (slow.a - 0.5) * 1.4));
      head = mix(head, vec3(0.040, 0.068, 0.028), step(0.80, which.y));
      // (Round: light on the side to the sun, dark in under its skirt.)
      head *= mix(0.60, 1.30, blade * 0.55 + 0.45 * d3.b) * mix(1.12, 0.62, smoothstep(0.30, 1.05, a)) * (1.0 + 0.22 * clamp(on.y - on.x, -1.0, 1.0));
      c = mix(c, head, is);
      wet *= 1.0 - is;
      lean = mix(lean, on * 0.80 + (d3.rg - 0.5) * 1.0, is);
    }
    if (uFine > 1.5 && px > 30.0) {
      // Dead wood: a bleached log here and there, half sunk, with a branch or two.
      vec2 k = floor(p * 0.8), l = lot2(k + 11.0), m = lot2(k + 29.0);
      if (l.x < 0.15) {
        vec2 q = (p * 0.8 - k - 0.5 - (m - 0.5) * 0.36) / 0.8, way = normalize(vec2(l.y - 0.5, 0.18 + m.x * 0.3));
        vec2 e = vec2(dot(q, way), dot(q, vec2(-way.y, way.x)) + 0.012 * sin(dot(q, way) * 14.0));
        float half_ = 0.16 + 0.12 * m.y, thick = 0.028 * (1.0 - 0.75 * clamp(e.x / half_ * 0.5 + 0.5, 0.0, 1.0));
        float log_ = length(vec2(max(abs(e.x) - half_, 0.0), e.y)) - thick;
        vec2 t = e - vec2(0.02, 0.0); // (its branch leans out from the middle)
        float twig = length(t - vec2(0.62, 0.78) * clamp(dot(t, vec2(0.62, 0.78)), 0.0, 0.13)) - 0.008;
        float wood = min(log_, twig), aa = 1.0 / px;
        c *= 1.0 - 0.50 * smoothstep(0.045, 0.0, wood - 0.4 * (q.x - q.y) * 0.05);
        float lies = smoothstep(aa, -aa, wood);
        c = mix(c, mix(vec3(0.105, 0.088, 0.066), vec3(0.260, 0.232, 0.190), clamp(0.5 + e.y / max(thick, 0.01) * 0.4 + (d3.b - 0.5), 0.0, 1.0)), lies);
        wet *= 1.0 - lies;
      }
    }
  }
  return vec4(mix(c, peat, wet), wet);
}
// Wavelets on water one swims in: short crests across the current, a longer and a shorter, that come up, go some way with it and are gone, each time elsewhere.
float strokes(vec2 p, vec2 way, float t, float px) {
  float pace = length(way);
  vec2 q = vec2(p.x + 0.5 * mod(floor(p.y / 0.72), 2.0), p.y / 0.72), i = floor(q);
  float turn = t / 9.0 + lot2(i + 3.0).x, u = fract(turn);
  vec2 l = lot2(i + 7.0 + 13.0 * mod(floor(turn), 97.0));
  if (l.x > 0.78) return 0.0;
  vec2 to = normalize(mix(vec2(0.10, -1.0), way, smoothstep(0.12, 0.35, pace)) + vec2(l.y - 0.5, l.x - 0.3) * 0.5);
  vec2 d = (q - i - 0.5) * vec2(1.0, 0.72) - (vec2(l.x * 1.28, l.y) - 0.5) * vec2(0.42, 0.24) - way * (u - 0.5) * 0.22;
  float half_ = 0.09 + 0.14 * l.y * l.y, x = dot(d, vec2(-to.y, to.x)) / half_, y = dot(d, to) + 0.020 * x * x + 0.010 * sin(x * 4.2 + l.y * 6.28);
  float x2 = x * 1.7 + 0.5 - l.y, y2 = y + 0.045 + 0.012 * l.y, w = max(0.0085, 0.5 / px);
  float a = w * sqrt(max(0.0, 1.0 - x * x)), b = 0.8 * w * sqrt(max(0.0, 1.0 - x2 * x2)), soft = 0.9 / px;
  float on = max(smoothstep(a + soft, a - 0.2 * soft, abs(y)) * step(abs(x), 1.0), step(0.55, lot2(l * 91.0).x) * 0.7 * smoothstep(b + soft, b - 0.2 * soft, abs(y2)) * step(abs(x2), 1.0));
  return on * smoothstep(0.0, 0.25, u) * smoothstep(1.0, 0.6, u);
}
`;
