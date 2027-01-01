// The ground's colours for the near view: bake.ts's own painting, with a
// town's stones and the houses' floors left to what is drawn on top.

import { GROUND_GLSL } from '../bake';
import { PARCEL_GLSL } from '../hedges';
import { ROWS } from '../lay';
import { ROADS_GLSL } from '../roads';
import { SOIL_GLSL } from '../soil';
import { BED_GLSL, DEPTH, DRAWN_GLSL } from '../wet';

/** `own`: what a place lays over it (areas/place.ts `paint`). */
export const dusted = (own: string): string => DUSK_PAINT.replace('void main() {', () => `${own}\nvoid main() {`).replace('/*own*/', 'own(c, bed, p, l, k, g, vec4(n1, n2, n3, n4));');
export const DUSK_PAINT = /* glsl */ `#version 300 es
precision highp float;
in vec2 vP;
${GROUND_GLSL}
${SOIL_GLSL}
uniform highp sampler2D uGround;
uniform float uBrim; // light.ts
out vec4 o;
float poured = 0.0; // a place's own water, narrower than a cell (areas/place.ts)

float seg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
${ROADS_GLSL}
// The small form of the land, for its shading only: long swells in the open, round knolls with folds between them, ledges in rock. w: open, hills, rock; ledge: how near the foot of one.
float formAt(vec2 p, vec3 w, out float ledge) {
  ledge = 0.0;
  float h = 0.0;
  if (w.x > 0.01) h += w.x * (0.55 * noise(p * 0.62 + 3.0) + 0.16 * noise(p * 1.7 + 8.0));
  if (w.y > 0.01) {
    vec2 q = p + (vec2(noise(p * 0.9 + 5.0), noise(p * 0.9 + 25.0)) - 0.5) * 0.9;
    // (Backs with a ridge along them, and folds that run down between: sharp above, soft below.)
    float a = 1.0 - abs(noise(q * 0.42 + 9.0) * 2.0 - 1.0), b = noise(q * 1.45 + 11.0);
    // (Large backs that go over several rooms, and knolls on them.)
    h += w.y * (1.6 * noise(p * 0.24 + 45.0) + 1.05 * a * a + 0.34 * b * b * (0.3 + a) + 0.06 * noise(q * 4.6));
  }
  if (w.z > 0.01) {
    // (Ledges that run across the slope, broken and set off against one another: a stair of rock.)
    vec2 q = p + (vec2(noise(p * 1.1 + 5.0), noise(p * 1.1 + 25.0)) - 0.5) * 1.1;
    float cut = noise(q * 1.9 + 70.0), t = (noise(q * vec2(0.42, 0.62) + 60.0) * 3.4 + cut * 0.9 + 0.32 * noise(q * 6.0)), s = fract(t * 1.25);
    ledge = w.z * smoothstep(0.80, 0.90, s) * smoothstep(1.0, 0.97, s) * smoothstep(0.30, 0.48, noise(p * 1.3 + 90.0));
    h += w.z * (1.3 * noise(p * 0.36 + 45.0) + 0.34 * smoothstep(0.80, 0.98, s) * (1.0 - smoothstep(0.98, 1.0, s)) + 0.20 * noise(q * 1.5) + 0.12 * noise(q * 4.4));
  }
  return h;
}
// The hills one walks in: round backs some two rooms wide, turned aside so that they lie along no row.
float knolls(vec2 p) {
  p += (vec2(noise(p * 0.52 + 5.0), noise(p * 0.52 + 25.0)) - 0.5) * 1.3;
  float a = noise(mat2(0.83, 0.56, -0.56, 0.83) * p * vec2(0.46, 0.60) + 3.0), b = noise(mat2(0.48, 0.88, -0.88, 0.48) * p * 1.05 + 47.0);
  return a * a * (3.0 - 2.0 * a) * 1.5 + 0.30 * b;
}
${BED_GLSL}
${PARCEL_GLSL}
${DRAWN_GLSL}

void main() {
  vec2 p = vP;
  vec4 g = texture(uGround, (p - uGrid.xy) / uGrid.zw);
  float steep = length(g.yz);
  float n1 = fbm(p * 0.35), n2 = fbm(p * 1.7 + 11.0), n3 = fbm(p * 6.0 + 3.0), n4 = noise(p * 26.0);

  // Where two kinds meet they reach into each other, tuft by tuft and stone by stone: no line, and no blur; the middle of a room is all its own.
  // (The borders wander, so that no room is a square; from its middle to within a fifth of its edge it is its own.)
  float n5 = noise(p * 2.3 + 31.0), n6 = noise(p * 6.3);
  vec2 to = (vec2(noise(p * 1.25 + 13.0), noise(p * 1.25 + 77.0)) - 0.5) * 1.75 + (vec2(n5, n6) - 0.5) * 0.44;
  // (The place itself, then where that is reached from: in a loop, so that the driver has all of landAt only once.)
  Land l;
  for (int i = 0; i < 2; i++) {
    Land q = landAt(i == 0 ? p : p + to * min(1.0, 0.33 / max(length(to), 1e-4)));
    bool dry = q.w[5] + q.w[6] + q.w[7] < 0.01;
    if (i == 0) l = q;
    else if (dry) { l.w[0] = q.w[0]; l.w[1] = q.w[1]; l.w[2] = q.w[2]; l.w[3] = q.w[3]; l.w[4] = q.w[4]; }
    if (!dry || l.rock >= 0.01) break;
  }
  {
    vec4 lo = vec4(l.w[0], l.w[1], l.w[2], l.w[3]);
    float hi = l.w[4], all = lo.x + lo.y + lo.z + lo.w + hi;
    if (all > 0.0 && max(max(max(lo.x, lo.y), max(lo.z, lo.w)), hi) < 0.995 * all) {
      vec4 q = lo * (0.35 + 1.3 * vec4(noise(p * 3.7 + 21.0), n3, noise(p * 4.6 + 57.0), n2 * 0.6 + n4 * 0.4));
      float r = hi * (0.35 + 1.3 * noise(p * 5.3 + 83.0));
      q *= q; r *= r;
      float k = all / max(q.x + q.y + q.z + q.w + r, 1e-9);
      l.w[0] = q.x * k; l.w[1] = q.y * k; l.w[2] = q.z * k; l.w[3] = q.w * k; l.w[4] = r * k;
    }
  }
  // The land's form as a mapmaker shades it, lit from the west: the heights themselves are low, for the sake of the rows (Camera.steep).
  vec3 is = vec3(l.w[0] + 0.7 * l.w[1] + 0.6 * l.w[2], l.w[3], l.w[4]);
  // (Out where nobody walks it is calm: hardly any of the small form.)
  is *= 1.0 - 0.70 * smoothstep(0.7, 1.8, farAt(p));
  float ledge, f0, fx, fy;
  for (int i = 0; i < 3; i++) {
    float ledge_, f = formAt(p + vec2(i == 1 ? 0.11 : 0.0, i == 2 ? 0.11 : 0.0), is, ledge_);
    if (i == 0) f0 = f, ledge = ledge_; else if (i == 1) fx = f; else fy = f;
  }
  float side = clamp(((fx - f0) * 0.86 - (fy - f0) * 0.50) / 0.11, -1.0, 1.0);

  // Grass, from fresh in the lows to dry on the heights.
  vec3 grass = mix(vec3(0.064, 0.104, 0.030), vec3(0.142, 0.158, 0.050), smoothstep(0.3, 0.72, n1 * 0.6 + n2 * 0.45));
  grass = mix(grass, vec3(0.200, 0.170, 0.080), 0.6 * smoothstep(0.55, 0.8, n2));
  grass *= 0.8 + 0.4 * n3;
  // Each land has its own: open ground most, a wood's floor and the hills with something left of what they are.
  Soil soil = soilAt(p);
  vec3 plain = grass;
  grass = soiled(grass, soil, p, n1, n2, n3, n4);
  vec3 floor_ = mix(vec3(0.035, 0.055, 0.018), vec3(0.085, 0.07, 0.032), smoothstep(0.35, 0.7, n2)) * (0.7 + 0.6 * n3);
  vec3 turn = grass / max(plain, vec3(0.02));
  floor_ = mix(floor_, mix(grass * 0.5, floor_ * turn, 0.35), 0.7);
  // Field, brush and hills are told apart in every land, though each land's own is kept in them.
  vec3 land = mix(vec3(1.0), clamp(turn, 0.5, 1.8), 0.52);
  float lush = smoothstep(0.34, 0.66, n1 * 0.55 + n2 * 0.45), worn = smoothstep(0.56, 0.74, n2 * 0.65 + n3 * 0.35);
  // A meadow: long grass that the wind has combed, deep green in its lows and pale on its backs, and flowers in drifts.
  vec2 wind = vec2(p.x * 0.94 + p.y * 0.34, p.y * 0.94 - p.x * 0.34) + (vec2(n1, n2) - 0.5) * 1.2;
  float comb = noise(vec2(wind.x * 0.8, wind.y * 3.4)) * 0.55 + noise(vec2(wind.x * 1.7 + 9.0, wind.y * 8.0)) * 0.45;
  // (Three great masses, each over many rooms: damp and dark, the green one walks in, and where the sun has been long. Small things are quiet within them.)
  float mass = noise(p * 0.135 + 71.0) * 0.62 + n1 * 0.38;
  vec3 field = mix(vec3(0.050, 0.094, 0.030), vec3(0.116, 0.148, 0.046), smoothstep(0.26, 0.70, comb * 0.34 + (1.0 - lush) * 0.12 + mass * 0.56));
  field = mix(field, vec3(0.178, 0.186, 0.070), 0.55 * smoothstep(0.50, 0.70, mass * 0.74 + comb * 0.20 + n2 * 0.06));
  // (Clover, and the drifts where the flowers stand: ../strewn.ts.)
  field = mix(field, vec3(0.040, 0.100, 0.040), 0.28 * smoothstep(0.60, 0.72, n5));
  field *= 0.90 + 0.20 * n3;
  // (The land's own is in it: gold where the wind has the prairie, pale on the downs, sick and brown where the Shadow lies.)
  field *= mix(vec3(1.0), clamp(turn, 0.45, 2.0), 0.72);
  field.r = min(field.r, field.g * mix(1.0, 1.16, smoothstep(0.2, 0.7, soil.c.z)));
  // (Up in the snow it is thin and faded, and nowhere has it the green of mint.)
  field.b = min(field.b, field.g * 0.56);
  field.g = min(field.g, field.r * 1.30 + 0.022);
  grass = mix(grass, field, 0.80);
  // Brush: rough and dark, olive and brown, thicket by thicket.
  float tufts = smoothstep(0.46, 0.62, n6 * 0.7 + n4 * 0.3);
  vec3 brush = mix(mix(vec3(0.106, 0.098, 0.040), vec3(0.064, 0.080, 0.028), lush), vec3(0.030, 0.052, 0.018), 0.66 * tufts);
  brush = mix(brush, vec3(0.120, 0.066, 0.040), 0.45 * smoothstep(0.60, 0.72, n1 * 0.4 + noise(p * 3.1 + 40.0) * 0.6));
  brush *= (0.80 + 0.40 * n3) * land;
  // Hills: ochre and straw, green where the water gathers, bare earth on their backs.
  vec3 heath = mix(vec3(0.222, 0.182, 0.094), vec3(0.122, 0.134, 0.056), 0.72 * smoothstep(1.95, 0.80, f0 / max(is.y, 0.3) + (n2 - 0.5) * 0.35));
  heath = mix(heath, vec3(0.226, 0.158, 0.098), 0.30 * worn);
  heath *= (0.86 + 0.28 * n3) * mix(vec3(dot(land, vec3(0.30, 0.55, 0.15))), land, 0.70);
  // Rock: ledges, dark in their clefts, with gravel on them and lichen in the lee; a warm pale stone, never the grey of the land one cannot walk (grey.ts).
  float strata = noise(vec2(f0 * 9.0 + n2 * 2.0, n1 * 3.0));
  vec3 rock = mix(vec3(0.146, 0.138, 0.128), vec3(0.262, 0.248, 0.224), strata * 0.45 + n3 * 0.55);
  rock = mix(rock, vec3(0.150, 0.152, 0.072), 0.42 * smoothstep(0.52, 0.72, n1 * 0.35 + n5 * 0.65));
  // (Its land's own colour, held back: red rock is not rust.)
  float grey = dot(soil.rock, vec3(0.30, 0.55, 0.15));
  rock *= mix(vec3(clamp(grey, 0.72, 1.45)), soil.rock, 0.42);
  float bare = smoothstep(0.55, 1.05, steep + (n3 - 0.5) * 0.7);
  vec3 alp = rock;
  // Thin grass on the ledges' flat tops, scree below them.
  alp = mix(alp, heath * vec3(0.72, 0.84, 0.72), 0.50 * smoothstep(0.50, 0.66, n2 * 0.6 + n3 * 0.4) * (1.0 - ledge));
  alp = mix(alp, rock * mix(0.72, 1.30, step(0.5, n4)), 0.55 * smoothstep(0.52, 0.66, n1 * 0.4 + n3 * 0.6));
  alp *= mix(vec3(1.0), vec3(0.76, 0.73, 0.71), ledge);
  // Snow lies high up, and only in the lee and the hollows: it is what is left of the winter.
  float snow = smoothstep(3.9 + uBrim, 5.6 + uBrim, g.x) * smoothstep(1.4, 0.7, steep);
  snow *= smoothstep(0.560, 0.625, noise(p * 0.95 + 7.0) * 0.62 + (1.0 - f0) * 0.20 + n3 * 0.18 + 0.05 * snow);
  alp = mix(alp, vec3(0.440, 0.490, 0.560) * (0.88 + 0.24 * n3), 0.92 * snow);
  // What faces the light is warm, what turns from it cool.
  float deep_ = 0.46 * is.x + 0.86 * is.y + 0.42 * is.z;
  vec3 shape = side > 0.0 ? mix(vec3(1.0), vec3(1.55, 1.46, 1.28), min(1.0, side * deep_)) : mix(vec3(1.0), mix(vec3(0.60, 0.58, 0.58), vec3(0.60, 0.555, 0.49), l.w[3]), min(mix(1.0, 0.68, l.w[3]), -side * deep_));
  vec3 c = grass * l.w[0] + brush * l.w[1] + floor_ * l.w[2] + mix(heath, rock, bare * 0.8) * l.w[3] + alp * l.w[4];
  c *= mix(shape, vec3(1.0), l.w[5]);
  c = mix(c, mix(rock, heath, 0.35 * n2) * 0.85, 0.9 * smoothstep(0.04, 0.3, l.rock + (n3 - 0.5) * 0.12));
  // A town's ground: its stones are laid near by (ground.ts); here their colour, and the earth trodden over them.
  vec3 paved = mix(vec3(0.178, 0.156, 0.118), vec3(0.275, 0.240, 0.176), n2 * 0.7 + n3 * 0.3);
  paved = mix(paved, vec3(0.175, 0.145, 0.098), 0.55 * smoothstep(0.52, 0.72, n1 * 0.4 + n2 * 0.6));
  c += paved * l.w[5];
  c = mix(c, rock * 0.9, 0.7 * smoothstep(0.9, 1.6, steep) * (1.0 - l.w[4]));

  // The great form, by light alone: long slopes that face it are warm, those that turn away lie in a soft cool shade, and at their foot it is darkest. Strong where nobody walks.
  {
    float off_ = smoothstep(0.35, 1.6, farAt(p)), h_ = backs(p), hx = backs(p + vec2(-0.45, 0.30)), hy = backs(p + vec2(-2.00, 1.32));
    float face = clamp((h_ - hx) * 1.55, -1.0, 1.0), lee = smoothstep(0.10, 1.15, hy - h_ - 0.10);
    float much = (0.26 + 0.24 * is.y + 0.20 * is.z) * (1.0 - l.w[5]);
    // (Out there it is the hills themselves, as bake.ts has raised them: one wash over all, and their two sides in it.)
    if (off_ > 0.0) {
      float high = wilds(p), t = clamp(dot(g.yz, vec2(-0.80, 0.60)) * 0.55 + (high - wilds(p + vec2(-0.44, 0.33))) * 1.9 * uWild, -1.0, 1.0), l_ = dot(c, vec3(0.30, 0.55, 0.15));
      face = mix(face, t, off_), lee *= 1.0 - off_, much = mix(much, t > 0.0 ? 0.85 : 0.62, off_);
      // (The same ground as the rooms' beside it, calmer: its light and dark are drawn together.)
      c = mix(c, c / max(l_, 0.01) * mix(l_, 0.118, 0.45), off_);
      // Damp grass and heather in the hollows, dry on the backs: one large wash, no patches.
      c *= mix(vec3(1.0), mix(vec3(0.80, 0.90, 0.72), vec3(1.14, 1.04, 0.90), smoothstep(0.12, 0.75, high + 0.20 * (n2 - 0.5))), off_);
      // In stony land the backs are bare rock, scree lies below them, and in the hollows there is thin grass.
      float stony = clamp(l.w[4] + 0.45 * l.w[3], 0.0, 1.0) * off_;
      if (stony > 0.01) {
        float top = high + 0.34 * (n2 - 0.5) + 0.26 * (n3 - 0.5), crest = smoothstep(0.50, 0.60, top), scree = smoothstep(0.24, 0.46, top) * (1.0 - crest);
        c = mix(c, vec3(0.092, 0.104, 0.050) * (0.7 + 0.6 * n3), 0.60 * stony * (1.0 - smoothstep(0.10, 0.34, top)));
        c = mix(c, rock * mix(0.46, 0.96, n4) * 0.80, 0.55 * stony * scree * smoothstep(0.42, 0.60, n3 * 0.5 + n4 * 0.5));
        c = mix(c, rock * (0.60 + 0.40 * strata), 0.80 * stony * crest);
      }
      // Tilled land: a parcel is mown, ploughed or lies fallow (../hedges.ts).
      if (soil.c.w > 0.02) {
        float of = parcelAt(p);
        vec3 as_ = of < 0.24 ? vec3(1.75, 1.34, 0.86) : of < 0.40 ? vec3(1.30, 0.80, 0.66) : of < 0.62 ? vec3(0.66, 0.84, 0.72) : vec3(1.06, 1.14, 0.90);
        c *= mix(vec3(1.0), as_, 0.90 * soil.c.w * smoothstep(1.0, 1.9, farAt(p)) * (1.0 - l.w[4]));
      }
    }
    c *= mix(vec3(1.0), face > 0.0 ? vec3(1.62, 1.54, 1.36) : mix(vec3(0.46, 0.47, 0.54), vec3(0.50, 0.49, 0.44), off_), abs(face) * much) * (1.0 - 0.45 * lee * much);
  }

  // The rock heaped round a cave throws a shade to the south-east, and the light lies on its other side.
  if (farAt(p) < 1.6 && cellAt(ivec2(floor(p - uGrid.xy))).b < 2) {
    float lee_ = 0.0, sun_ = 0.0;
    for (int i = 1; i < 4; i++) {
      vec2 q = vec2(-0.81, 0.59) * (0.26 * float(i)) + (vec2(n2, n3) - 0.5) * 0.16;
      float w = 1.0 - 0.24 * float(i);
      if (cellAt(ivec2(floor(p - uGrid.xy + q))).b == 3) lee_ = max(lee_, w);
      if (cellAt(ivec2(floor(p - uGrid.xy - q))).b == 3) sun_ = max(sun_, w);
    }
    c *= mix(vec3(1.0), vec3(0.60, 0.63, 0.68), lee_ * (1.0 - 0.7 * sun_)) * mix(vec3(1.0), vec3(1.16, 1.12, 1.04), sun_ * (1.0 - lee_));
  }

  // Hills have their height by light: a lit shoulder to the north-west, and a long soft shade that each throws behind it.
  float hilly = (is.y + 0.55 * is.z) * (1.0 - l.w[5]);
  if (hilly > 0.01) {
    float k0 = knolls(p), up = (k0 - knolls(p + vec2(-0.26, 0.19))) * 2.6, over = 0.0;
    for (int i = 1; i < 5; i++) { float t = float(i) * 0.36; over = max(over, knolls(p + vec2(-0.81, 0.59) * t) - k0 - 0.42 * t); }
    float shade_ = clamp(max(smoothstep(0.02, 0.26, over), 0.75 * smoothstep(0.05, 0.75, -up)), 0.0, 1.0);
    c *= mix(vec3(1.0), mix(mix(vec3(1.0), vec3(1.30, 1.24, 1.10), smoothstep(0.05, 0.75, up)), vec3(0.50, 0.57, 0.56), shade_), hilly);
  }

  // Tilled land: furrows, corn, and rows of what grows there; it ends before the room does where the next is another's.
  {
    vec2 at = p - uGrid.xy;
    ivec2 co = ivec2(floor(at));
    ivec4 here = cellAt(co);
    int lay = here.b == 1 && (here.r < 7 || here.r > 10) ? here.a >> 4 : 0, crop = lay & 7;
    if (crop > 1) {
      vec2 f = at - vec2(co);
      float rim = 1.0;
      for (int i = 0; i < 4; i++) {
        ivec4 q = cellAt(co + (i == 0 ? ivec2(0, 1) : i == 1 ? ivec2(0, -1) : i == 2 ? ivec2(1, 0) : ivec2(-1, 0)));
        if (q.b == 1 && (q.a >> 4) == lay) continue;
        rim = min(rim, i == 0 ? 1.0 - f.y : i == 1 ? f.y : i == 2 ? 1.0 - f.x : f.x);
      }
      float in_ = smoothstep(0.05, 0.11, rim + (n3 - 0.5) * 0.06);
      // 1 on a row, 0 between two (lay.ts ROWS).
      float row = 0.5 - 0.5 * cos(6.2832 * ${ROWS}.0 * ((lay & 8) != 0 ? at.x : at.y) + (n2 - 0.5) * 0.9);
      vec3 earth = mix(vec3(0.072, 0.047, 0.027), vec3(0.160, 0.108, 0.062), n3 * 0.5 + n4 * 0.5);
      vec3 grown = crop == 2 ? mix(vec3(0.050, 0.033, 0.020), vec3(0.190, 0.130, 0.076), smoothstep(0.15, 0.9, row)) * (0.75 + 0.5 * n3)
        : crop == 3 ? mix(vec3(0.225, 0.165, 0.052), vec3(0.430, 0.325, 0.110), smoothstep(0.0, 0.7, row) * 0.6 + n3 * 0.4) * (0.85 + 0.3 * n4)
        : crop == 4 ? mix(earth, mix(vec3(0.036, 0.082, 0.020), vec3(0.092, 0.150, 0.034), n3 * 0.5 + n4 * 0.5), smoothstep(0.35, 0.62, row + (n3 - 0.5) * 0.4))
        : crop == 5 ? mix(earth * 1.25, vec3(0.052, 0.082, 0.024), smoothstep(0.5, 0.8, row + (n3 - 0.5) * 0.3))
        : c * mix(0.86, 1.14, smoothstep(0.3, 0.7, row));
      c = mix(c, grown, in_);
    }
  }

  // The bed of the roads: what makes one found at once lies over it (../ink.ts).
  vec2 u = p - uGrid.xy + (vec2(noise(p * 3.1), noise(p * 3.1 + 5.0)) - 0.5) * 0.10;
  ivec2 ci = ivec2(floor(u));
  ivec4 k = cellAt(ci);
  float water = waterAt(l, p);
  if (k.b == 1) {
    vec2 f = u - vec2(ci);
    vec2 mid = vec2(0.5) + (hash2(vec2(ci)) - 0.5) * 0.22;
    ivec4 s = ivec4(texelFetch(uSides, ci, 0) * 255.0 + 0.5);
    vec3 rw = roadAt(f, ci, s, mid);
    float road = rw.x, half_ = rw.y;
    // (A town's streets are paved from side to side: only a little worn there.)
    float street = (k.r == 2 ? 0.16 : 1.0) * rw.z;
    // How much of a made road it is: a trail is trodden earth with grass in it, and a faint one is lost here and there.
    float made = k.r == 2 ? 1.0 : smoothstep(0.108, 0.138, half_), faint = 1.0 - smoothstep(0.08, 0.10, half_);
    float trod = mix(0.92 - 0.36 * smoothstep(0.48, 0.62, n2 * 0.4 + n3 * 0.6) - 0.45 * faint * smoothstep(0.40, 0.58, n1 * 0.3 + n2 * 0.7), 1.0, made);
    // (Its edge is as soft as the paint is coarse, or it would be steps.)
    vec3 dirt = mix(vec3(0.230, 0.172, 0.108), vec3(0.330, 0.258, 0.168), n3 * 0.6 + n4 * 0.4) * mix(vec3(1.0), vec3(0.74, 0.70, 0.66), min(1.0, l.w[5] * 1.4)) * mix(vec3(1.0), soil.rock, 0.25);
    float light = dot(c, vec3(0.3, 0.6, 0.1));
    // (On pale ground it is trodden dark: it is to be seen in every land.)
    dirt *= 1.0 - 0.45 * smoothstep(0.24, 0.40, light);
    // Trodden earth, and the grass along it dry and short, as far as anybody has stepped aside.
    float rd = street * trod * (1.0 - smoothstep(half_ - 0.05, half_ + 0.045, road + (n3 - 0.5) * 0.06));
    float aside = street * (1.0 - smoothstep(half_ * 0.8, half_ + 0.17, road + (n2 - 0.5) * 0.24 + (n3 - 0.5) * 0.12));
    c = mix(c, mix(c * vec3(1.0, 0.90, 0.76), dirt, 0.34), aside * mix(0.40, 0.70, made) * (1.0 - water));
    c = mix(c, dirt, rd * 0.9 * (1.0 - water * 0.75));
    // (The road that goes through a town is known by its wheels: two ruts, and between and beside them the stones worn pale.)
    if (k.r == 2) {
      float in_ = 1.0 - smoothstep(0.24, 0.32, road + (n3 - 0.5) * 0.06), rut = 1.0 - smoothstep(0.018, 0.080, abs(road - 0.135) + (n4 - 0.5) * 0.02);
      c *= mix(vec3(1.0), mix(vec3(1.22, 1.17, 1.08), vec3(0.72, 0.66, 0.58), rut), in_);
    }
  }
  if (k.b == 1 && k.r == 2) {
    // A town's street: worn pale where people walk from room to room, dark and damp along what closes it.
    vec2 f = u - vec2(ci) - 0.5;
    ivec4 s = ivec4(texelFetch(uSides, ci, 0) * 255.0 + 0.5) & 7;
    float to = length(f), by = 9.0, ride = to;
    for (int i = 0; i < 4; i++) {
      vec2 way = i == 0 ? vec2(0.0, 0.5) : i == 1 ? vec2(0.0, -0.5) : i == 2 ? vec2(0.5, 0.0) : vec2(-0.5, 0.0);
      bool house = cellAt(ci + ivec2(way * 2.0)).b != 1;
      if (s[i] != 0) { float l_ = seg(f, vec2(0.0), way); to = min(to, l_); if (!house) ride = min(ride, l_); }
      if (s[i] == 0 || (house && 2.0 * abs(dot(f, way.yx)) > 0.24)) by = min(by, 0.5 - 2.0 * dot(f, way));
    }
    float worn = 1.0 - smoothstep(0.13, 0.36, to + (n3 - 0.5) * 0.14), edge = 1.0 - smoothstep(0.02, 0.22, by + (n4 - 0.5) * 0.10);
    c *= mix(vec3(0.90, 0.91, 0.92), vec3(1.24, 1.20, 1.12), worn);
    c *= mix(vec3(1.0), vec3(0.62, 0.68, 0.60), edge);
    // Wheels have been here too; grass comes in ragged from what closes it, and stands between the wheels. (Where it is laid with stone, ground.ts, only as light and dark.)
    float rut = 1.0 - smoothstep(0.030, 0.095, abs(ride - 0.17) + (n4 - 0.5) * 0.04), tuft = smoothstep(0.44, 0.58, n3 * 0.55 + n4 * 0.45);
    c *= mix(vec3(1.0), vec3(0.60, 0.54, 0.46), rut * (0.50 + 0.50 * n2));
    vec3 turf = mix(vec3(0.070, 0.104, 0.032), vec3(0.128, 0.150, 0.050), n2) * (0.70 + 0.60 * n3);
    c = mix(c, turf, max(smoothstep(0.30, 0.10, by + (n3 - 0.5) * 0.26 + (n2 - 0.5) * 0.12), 0.75 * tuft * (1.0 - smoothstep(0.06, 0.13, ride))) * 0.88);
  }
  if (k.b == 2) {
    // Under and round a house: trodden earth. Its plot is a yard, green along its border where nobody treads, and the way to each door worn bare.
    vec3 earth = vec3(0.165, 0.130, 0.085) * (0.75 + 0.5 * n3);
    vec2 f = p - uGrid.xy - vec2(ci) - 0.5;
    ivec4 s = ivec4(texelFetch(uSides, clamp(ci, ivec2(0), ivec2(uGrid.zw) - 1), 0) * 255.0 + 0.5) & 7;
    float to = 9.0;
    for (int i = 0; i < 4; i++) if (s[i] != 0) to = min(to, seg(f, vec2(0.0), i == 0 ? vec2(0.0, 0.5) : i == 1 ? vec2(0.0, -0.5) : i == 2 ? vec2(0.5, 0.0) : vec2(-0.5, 0.0)));
    vec3 lawn = mix(vec3(0.078, 0.112, 0.036), vec3(0.128, 0.146, 0.050), n2) * (0.72 + 0.56 * n3);
    float green = smoothstep(0.36, 0.45, max(abs(f.x), abs(f.y)) + (n3 - 0.5) * 0.14) * smoothstep(0.09, 0.19, to + (n4 - 0.5) * 0.05);
    c = mix(earth * vec3(1.12, 1.06, 0.98), lawn, green * (1.0 - 0.45 * min(1.0, l.w[5] * 1.2)));
  } else if (k.b == 3) {
// How light a cave's floor is (ground.ts has its stone): in the shade of the wall towards the light, trodden pale from way to way, rubble along the rest.
    vec2 f = p - uGrid.xy - vec2(ci) - 0.5 + (vec2(n3, n4) - 0.5) * 0.16;
    ivec4 s = ivec4(texelFetch(uSides, clamp(ci, ivec2(0), ivec2(uGrid.zw) - 1), 0) * 255.0 + 0.5) & 7;
    float shade_ = max(s.x == 0 ? smoothstep(0.02, 0.44, f.y) : 0.0, s.w == 0 ? smoothstep(0.10, 0.46, -f.x) : 0.0), to = length(f) * 1.15;
    for (int i = 0; i < 4; i++) if (s[i] != 0) to = min(to, seg(f, vec2(0.0), i == 0 ? vec2(0.0, 0.5) : i == 1 ? vec2(0.0, -0.5) : i == 2 ? vec2(0.5, 0.0) : vec2(-0.5, 0.0)));
    c = (k.r == 13 ? vec3(0.27, 0.22, 0.17) : vec3(0.22, 0.215, 0.235)) * (1.0 - 0.52 * shade_) * (0.86 + 0.40 * (1.0 - smoothstep(0.08, 0.30, to))) * (0.84 + 0.32 * n3);
  }
  // A marsh: moss and sedge. (Its tussocks and black streams: ../wet.ts.)
  float marsh = smoothstep(0.25, 0.60, l.marsh);
  if (marsh > 0.0) {
    vec3 tuft = mix(vec3(0.036, 0.056, 0.018), vec3(0.088, 0.112, 0.034), smoothstep(0.35, 0.65, n2 * 0.4 + n3 * 0.6));
    tuft = mix(tuft, vec3(0.120, 0.104, 0.052), 0.4 * smoothstep(0.55, 0.70, n1 * 0.4 + n4 * 0.6));
    c = mix(c, mix(tuft * 0.62, tuft, smoothstep(0.42, 0.56, n3 * 0.6 + n2 * 0.4)), marsh);
  }
  // Banks: wet sand and stones, narrow where it is deep at once; the bed is what one sees through the water (../wet.ts).
  float wet = l.w[6] + l.w[7], shoal = l.w[7] / max(wet, 1e-4);
  float bank = smoothstep(0.19, 0.33, wet + (n3 - 0.5) * 0.10 + (n5 - 0.5) * 0.24) * (1.0 - water);
  c = mix(c, mix(vec3(0.150, 0.124, 0.082), vec3(0.230, 0.196, 0.140), n4) * mix(vec3(1.0), soil.rock, 0.4), bank * 0.75 * (1.0 - marsh));
  vec3 bed = vec3(0.0);
  if (wet > 0.0) {
    // (A room's middle is its own kind, and what lies between is neither round nor square.)
    vec2 own_ = p - uGrid.xy + (vec2(n2, fbm(p * 1.7 + 31.0)) - 0.5) * 0.74;
    ivec4 mine = cellAt(ivec2(floor(own_)));
    vec2 f = abs(fract(own_) - 0.5);
    float mid = 1.0 - smoothstep(0.26, 0.52, max(f.x, f.y) * 0.6 + length(f) * 0.4);
    bool wading = mine.r == 7 && mine.b < 2, swum = mine.r >= 8 && mine.r <= 10;
    shoal = clamp(shoal + (wading ? 0.36 : swum ? -0.24 : 0.0) * mid + ((n2 - 0.5) * 0.40 + (noise(p * 2.1 + 5.0) - 0.5) * 0.62) * (1.0 - mid), 0.0, 1.0);
    float deep = 1.0 - smoothstep(0.40, 0.60, shoal);
    float up = deep < 1.0 ? barAt(p) - 0.10 * smoothstep(0.35, 0.60, 1.0 - shoal) : -0.5;
    // Gravel and sand, pale where it is dry, dark along the water, and on the highest something grows.
    vec3 land = mix(vec3(1.0), clamp(soil.rock / dot(soil.rock, vec3(0.3333)), 0.6, 1.4), 0.12);
    vec3 sand = mix(vec3(0.192, 0.162, 0.094), vec3(0.296, 0.250, 0.148), smoothstep(0.35, 0.65, n3 * 0.6 + n2 * 0.4)) * (0.80 + 0.40 * n4) * land;
    sand = mix(sand, vec3(0.152, 0.148, 0.120) * (0.7 + 0.6 * n4), 0.70 * smoothstep(0.46, 0.62, n3 * 0.5 + n4 * 0.5));
    sand *= mix(0.62, 1.0, smoothstep(0.0, 0.070, up));
    sand = mix(sand, mix(grass, brush, 0.5) * 0.95, 0.85 * smoothstep(0.10, 0.16, up + (n3 - 0.5) * 0.12 + (n4 - 0.5) * 0.05) * smoothstep(0.44, 0.56, fbm(p * 0.9 + 17.0)));
    float in_ = smoothstep(0.24, 0.40, wet) * (1.0 - deep);
    c = mix(c, sand, in_);
    float run_ = drawnOut(p, 6.5) * 0.62 + drawnOut(p + 7.0, 2.7) * 0.55; // the current, drawn in it
    // How deep one stands: from wet sand over brown and olive to green.
    float under_ = clamp(min(-up, (wet - 0.33) * 2.2) / 0.26, 0.0, 1.0);
    vec3 wade = mix(vec3(0.140, 0.116, 0.070), vec3(0.122, 0.118, 0.070), smoothstep(0.0, 0.30, under_));
    wade = mix(wade, vec3(0.066, 0.096, 0.070), smoothstep(0.20, 1.0, under_ + (n2 - 0.5) * 0.4)) * mix(vec3(1.0), land, 0.7);
    wade = mix(wade, vec3(0.040, 0.054, 0.024), 0.55 * smoothstep(0.56, 0.68, n2 * 0.6 + n3 * 0.4)) * (0.72 + 0.56 * n3);
    // Where one swims: olive and green along its banks, where the bed is still seen, then a cool blue that has the land's light in it, darkest in the middle.
    float out_ = smoothstep(0.38, 0.64, wet + 0.035 * run_ + (n2 - 0.5) * 0.10) * (1.0 - 0.6 * smoothstep(0.15, 0.40, shoal));
    vec2 uv_ = (p - uGrid.xy) / uGrid.zw, by_ = 1.7 / uGrid.zw;
    float far_ = texture(uFar, uv_).g + (n1 - 0.5) * 0.10 + (n2 - 0.5) * 0.12;
    vec3 swim = mix(vec3(0.092, 0.104, 0.064), vec3(0.036, 0.078, 0.076), smoothstep(0.0, 0.42, out_));
    swim = mix(swim, mix(vec3(0.0175, 0.0500, 0.0660), vec3(0.0105, 0.0350, 0.0510), smoothstep(0.10, 0.70, far_)), smoothstep(0.30, 1.0, out_)) * (1.0 + 0.30 * run_);
    // The sea and the great lakes: sand is seen under the first of it, then clear green-blue, then the deep.
    float wide_ = smoothstep(0.20, 0.36, max(max(textureLod(uFar, uv_ + by_, 0.0).g, textureLod(uFar, uv_ - by_, 0.0).g), max(textureLod(uFar, uv_ + by_ * vec2(1.0, -1.0), 0.0).g, textureLod(uFar, uv_ - by_ * vec2(1.0, -1.0), 0.0).g)));
    if (wide_ > 0.0) {
      vec3 sea = mix(vec3(0.105, 0.150, 0.110), vec3(0.028, 0.098, 0.102), smoothstep(0.02, 0.13, far_));
      sea = mix(sea, vec3(0.0115, 0.0560, 0.0760), smoothstep(0.11, 0.27, far_));
      sea = mix(sea, vec3(0.0060, 0.0270, 0.0500), smoothstep(0.24, 0.62, far_));
      swim = mix(swim, sea * (0.92 + 0.16 * n2) * (1.0 + 0.16 * run_), wide_);
    }
    bed = mix(wade * (1.0 + 0.24 * run_ * under_), swim, deep);
    // (Peat colours a marsh's water.)
    bed = mix(bed, bed * vec3(0.95, 0.90, 0.70), 0.6 * marsh);
    float stands = mix(clamp(${DEPTH.line} - up * 4.0, 0.0, ${DEPTH.wade}), 1.0, smoothstep(0.25, 1.0, deep));
    water = min(water, stands);
  }
  /*own*/
  water = max(water, poured);
  c = mix(c, bed, smoothstep(0.40, 0.60, water));
  o = vec4(sqrt(clamp(c, 0.0, 1.0)), water);
}`;

