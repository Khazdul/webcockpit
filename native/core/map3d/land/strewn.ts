// What grows and lies on the ground one walks on: low bushes in the brush, tufts and stones on the hills, tufts and flowers in the grass. The ground
// program's own part, so that no corner is spent on them. By level (../levels.ts): what tells one ground from another is its colour, the same on all;
// Low has nothing strewn on it, Medium bushes and stones, High and up tufts and flowers in the grass as well.

/** Wants uCells, uGrid, uFine. */
export const STREWN_GLSL = /* glsl */ `
vec4 lot4(vec2 i) { vec4 p = fract(vec4(i.xyxy) * vec4(0.1031, 0.1030, 0.0973, 0.1099)); p += dot(p, p.wzxy + 33.33); return fract((p.xxyz + p.yzzw) * p.zywx); }
// Of a cell: 0 field, 1 brush, 2 wood, 3 hills, 4 mountains; -1: nothing grows there.
int growsOn(ivec2 c) {
  ivec4 k = ivec4(texelFetch(uCells, clamp(c, ivec2(0), ivec2(uGrid.zw) - 1), 0) * 255.0 + 0.5);
  return k.b > 1 || k.r == 2 || (k.r >= 7 && k.r <= 10) || (k.a >> 4 & 7) != 0 ? -1 : k.g & 7;
}
// One to a square of a quarter of a room: a leafy bush of some lobes, a stone with its facets, a tuft of blades. Each has its foot to the south, as one
// looks at it from there. at: over the ground, rooms; own, ci: what grows in the room one is in. Gives colour and how much of it is seen; its lean; the shade it throws.
vec4 strewn(vec2 at, vec4 d3, float px, int own, ivec2 ci, out vec2 lean, out float shade) {
  lean = vec2(0.0); shade = 0.0;
  vec4 best = vec4(0.0);
  float high = 0.0;
  const float N = 4.0;
  float dot_ = N / px; // a dot of the picture, in squares
  vec2 q = at * N, i0 = floor(q - 0.5);
  // (How far a thing or its shade reaches here: where all four squares have only what is of one room, no farther than what grows in it.)
  vec2 in_ = i0 - vec2(ci) * N;
  bool one = min(in_.x, in_.y) > 0.5 && max(in_.x, in_.y) < N - 2.5;
  if (one && (own < 0 || own == 2 || (own == 0 && uFine < 1.5))) return best;
  float most = !one || own == 1 ? 0.62 : own == 4 ? 0.41 : own == 0 ? 0.231 : 0.30;
  for (int j = 0; j < 4; j++) {
    vec2 i = i0 + vec2(j & 1, j >> 1), e = q - i - 0.5;
    // (Neither comes farther than that from where it may stand, nor from where it does: most of them are done with here.)
    vec2 out_ = max(abs(e) - 0.31, 0.0);
    if (dot(out_, out_) > most) continue;
    vec4 l = lot4(i);
    e -= (l.xy - 0.5) * 0.62;
    float reach = dot(e, e);
    if (reach > most) continue;
    // (Where two grounds meet some of each stands in the other, up to 0.29 of a room in: from the middle of a room none comes out of it.)
    ivec2 c_ = one ? ci : ivec2(floor((q - e) / N + (fract(l.xy * 57.31 + l.w * 3.7) - 0.5) * 0.59));
    int g = c_ == ci ? own : growsOn(c_);
    if (g < 0 || g == 2) continue;
    if (reach > (g == 1 ? 0.62 : g == 4 ? 0.41 : g == 0 ? 0.231 : 0.30)) continue;
    // (They stand in companies, with open ground between: thick in one place, hardly any in the next; the company has its own size and hue.)
    float many = fract(sin(dot(floor(mat2(0.20, 0.09, -0.09, 0.20) * i), vec2(12.9898, 78.233))) * 43758.5453), kin = fract(many * 57.31);
    bool stone = g == 4 ? l.w < 0.86 : g == 3 && l.w < 0.38;
    many = g == 1 ? 0.20 + 0.80 * smoothstep(0.40, 0.66, many) : g == 0 ? (uFine > 1.5 ? 0.10 + 0.55 * many * many : 0.0) : g == 4 ? 0.07 + 0.85 * many * many * many : 0.05 + 0.80 * many * many * many;
    if (l.z > many) continue;
    vec4 m = lot4(i + 71.0);
    float r = stone ? mix(0.09, g == 4 ? 0.40 : 0.27, m.x * m.x) : g == 1 ? mix(0.22, 0.52, m.x * 0.55 + kin * 0.45) : mix(0.16, g == 0 ? 0.30 : 0.36, m.x);
    // (Neither it nor its shade comes farther out than that, whichever it is.)
    if (reach > 2.56 * r * r) continue;
    vec3 c;
    vec2 to;
    float on, up;
    if (stone) {
      // Five or six sides, broken as rock breaks, and a top that has the sky.
      shade = max(shade, 0.42 * smoothstep(1.25, 0.70, length((e - vec2(0.20, -0.10) * r) * vec2(0.96, 1.28)) / r));
      e *= vec2(1.0, 1.28);
      float lies = m.y * 6.2832 + 0.7 * sin(m.z * 40.0), turn = atan(e.y, e.x) + lies, side = floor(turn * 0.875 + 0.5) / 0.875;
      float d = length(e) * cos(turn - side) / r * (0.86 + 0.28 * fract(side * 3.71 + m.w * 7.0)) + (d3.b - 0.5) * 0.22;
      on = 1.0 - smoothstep(1.0 - 1.6 * dot_ / r, 1.0, d);
      up = 1.0 - d;
      float a = side - lies, edge = smoothstep(0.46, 0.60, d);
      to = vec2(cos(a), sin(a)) * edge * 1.0 + (d3.rg - 0.5) * 0.7;
      c = mix(vec3(0.150, 0.138, 0.120), vec3(0.300, 0.276, 0.236), m.w * 0.7 + d3.a * 0.3) * mix(1.05, 0.72, edge) * (0.82 + 0.36 * d3.b);
      c = mix(c, vec3(0.150, 0.158, 0.066), 0.55 * smoothstep(0.58, 0.72, d3.a) * (1.0 - edge));
    } else if (g == 1) {
      // A bush: round lobes about one another, each with its own light.
      shade = max(shade, 0.66 * smoothstep(1.18, 0.50, length((e - vec2(0.26, -0.04) * r) * vec2(0.94, 1.10)) / r));
      e.y -= r * 0.16;
      float turn = atan(e.y, e.x), lobes = 5.0 + floor(m.z * 2.99), rim = 0.80 + 0.20 * abs(cos(turn * lobes * 0.5 + m.w * 6.0));
      float d = length(e * vec2(1.0, 1.10)) / (r * rim) + (d3.b - 0.5) * 0.34;
      on = 1.0 - smoothstep(1.0 - 1.8 * dot_ / r, 1.0, d);
      up = sqrt(max(0.0, 1.0 - min(1.0, d * d)));
      // (The lobes: three heads, set about its middle.)
      float ball = 0.0;
      vec2 n = vec2(0.0), k = e / r, lobe = 0.42 * vec2(cos(m.w * 6.2832), sin(m.w * 6.2832));
      for (int t = 0; t < 3; t++) {
        vec2 o = k - lobe * vec2(1.0, 0.85);
        lobe = vec2(-0.588501 * lobe.x - 0.808496 * lobe.y, 0.808496 * lobe.x - 0.588501 * lobe.y); // (a third of a turn on, and a little)
        float b = 1.0 - length(o) * (1.55 + 0.35 * float(t));
        if (b > ball) ball = b, n = o;
      }
      ball = smoothstep(0.0, 0.7, ball + (d3.b - 0.5) * 0.5);
      to = k * 0.8 + n * 1.3 + (d3.rg - 0.5) * 1.2;
      c = mix(vec3(0.036, 0.068, 0.022), vec3(0.100, 0.122, 0.034), kin * 0.75 + m.y * 0.25);
      c = kin > 0.84 && m.z > 0.35 ? vec3(0.142, 0.084, 0.036) : c;
      c *= (0.42 + 0.62 * ball + 0.42 * up * smoothstep(-0.8, 0.7, (e.y - e.x) / r)) * (0.55 + 0.90 * d3.b);
      // (In some there is blossom, or berries.)
      if (kin < 0.22 && m.w > 0.35) c = mix(c, kin < 0.10 ? vec3(0.42, 0.40, 0.34) : vec3(0.34, 0.120, 0.150), 0.8 * smoothstep(0.62, 0.70, d3.a * 0.7 + d3.g * 0.3) * ball);
    } else {
      // A tuft: blades from one foot, bent by the wind.
      shade = max(shade, 0.40 * smoothstep(1.0, 0.2, length((e - vec2(0.18, 0.0) * r) * vec2(1.0, 1.9)) / r));
      e.y += r * 0.45;
      float h = length(e) / (r * 1.45), turn = atan(e.x + 0.35 * (l.x - 0.3) * h * h * r, max(e.y, 0.001)) * 3.2 + m.y * 5.0, k = floor(turn), z = fract(sin(k * 12.9898 + m.z * 78.233) * 43758.5453);
      float blade = abs(turn - k - 0.5) * 2.0, wide = 0.95 * (1.0 - h / (0.55 + 0.45 * z));
      on = step(0.0, e.y) * smoothstep(0.0, 0.30, wide - blade + 0.15) * smoothstep(1.0, 0.85, h) * step(abs(turn - m.y * 5.0), 3.4);
      up = h * 0.4;
      to = vec2(0.0);
      c = g == 0 ? mix(vec3(0.086, 0.140, 0.036), vec3(0.200, 0.214, 0.070), z) : mix(vec3(0.200, 0.160, 0.066), vec3(0.320, 0.250, 0.118), z);
      c *= mix(0.50, 1.25, h);
    }
    if (on <= 0.01 || up * r + on * 0.02 < high) continue;
    high = up * r + on * 0.02;
    lean = to;
    best = vec4(c, on);
  }
  return best;
}
// Flowers of a meadow, in drifts: white, yellow, blue or red, many of one kind together, thick in the middle of a drift and few at its rim. drift, kind: slow
// noises, 0..1; much: how many the land has; thick: a finer one. Gives colour and how much of it is seen.
vec4 flowers(vec2 p, float drift, float kind, float thick, float much, float px) {
  const float N = 15.0;
  vec2 q = p * N, i = floor(q);
  vec4 l = lot4(i + 7.0);
  float where = smoothstep(0.50, 0.66, drift) * smoothstep(0.30, 0.62, thick) * much;
  if (l.z > 0.006 * much + 0.62 * where) return vec4(0.0);
  float r = mix(0.12, 0.23, l.w * l.w), d = length(q - i - 0.5 - (l.xy - 0.5) * 0.66), w = 1.2 * N / px;
  float t = kind + (l.w - 0.5) * 0.03;
  vec3 c = t < 0.50 ? vec3(0.56, 0.54, 0.46) : t < 0.66 ? vec3(0.56, 0.41, 0.05) : t < 0.76 ? vec3(0.21, 0.19, 0.44) : vec3(0.46, 0.095, 0.050);
  // (A white one has its yellow eye; from some way off each is a speck.)
  if (t < 0.50) c = mix(vec3(0.56, 0.38, 0.05), c, smoothstep(0.25, 0.45, d / r));
  return vec4(c * (0.75 + 0.5 * l.x), (1.0 - smoothstep(r - w * 0.5, r + w * 0.5, d)) * min(1.0, 0.45 + r / w * 0.3));
}
`;
