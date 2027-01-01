// What Moria's own look is painted with (moria-look.ts): the rock it is cut in, its floors and its walls. Colours are linear
// until `shown`. The plan (moria-plan.ts) says how far each point is from a wall; that gives edges, shade and shadows.

import { SHOAL_GLSL } from '../land/shoal';
import { LIGHT_GLSL } from '../light';
import { HIGH } from './moria-plan';
import { type Rgb, STONES } from './moria-stones';

const n3 = (c: Rgb): string => `vec3(${c.map((v) => v.toFixed(3)).join(', ')})`;
const list = (name: string, of: (i: number) => Rgb): string => `const vec3 ${name}[${STONES.length}] = vec3[${STONES.length}](${STONES.map((_, i) => n3(of(i))).join(', ')});`;
const STONE = /* glsl */ `
${list('DARK', (i) => STONES[i]!.dark)}
${list('PALE', (i) => STONES[i]!.pale)}
${list('INLAY', (i) => STONES[i]!.inlay)}
const vec2 SHINE[${STONES.length}] = vec2[${STONES.length}](${STONES.map((s) => `vec2(${s.shine.toFixed(2)}, ${s.polish.toFixed(2)})`).join(', ')});
`;

/** The number of a room's class in the cells' picture; 0: rock. */
export const CLASS = { rock: 0, hall: 1, mine: 2, cave: 3, orc: 4, lava: 5, water: 6, open: 7, void: 9 } as const;
/** Bits beside it. */
export const BIT = { balrog: 16, road: 32, round: 64, wide: 128 } as const;
/** Of a room in the water, among the bits of its ways: one can wade there. */
export const WADE = 16;

export const MORIA_GLSL = /* glsl */ `
${LIGHT_GLSL}
uniform float uPx;           // dots a room
uniform float uPlain;        // 0..1: seen from so far off that it is a plan (moria-look.ts PLAIN)
uniform sampler2D uNoise;    // slopes of a noise (rg), the noise, another
uniform sampler2D uField;    // how far from a wall
uniform highp sampler2D uCells; // of each room: class and bits, stone, how its sides are open
uniform sampler2D uLamps;    // light that lies there, and how fouled it is
uniform sampler2D uRock;     // broken rock (moria-plan.ts rockTile): slopes (rg), cracks, how light each face is
uniform vec4 uPlan;          // x0, y0, w, h
${STONE}
const float HIGH = ${HIGH.toFixed(2)};
vec4 tiled(vec2 p) { return texture(uNoise, p); }
float wallAt(vec2 p) { return (texture(uField, (p - uPlan.xy) / uPlan.zw).r - 0.50196) * 1.004; }
ivec4 cellAt(vec2 p) {
  vec2 q = floor(p - uPlan.xy);
  if (q.x < 0.0 || q.y < 0.0 || q.x >= uPlan.z || q.y >= uPlan.w) return ivec4(0);
  return ivec4(texelFetch(uCells, ivec2(q), 0) * 255.0 + 0.5);
}
// The room a place belongs to: where a way goes out into the rock, the one it leaves. out_: which way that room lies then
// (0: one is in it), and how far off it is.
ivec4 roomAt(vec2 p, out vec3 out_) {
  ivec4 k = cellAt(p);
  out_ = vec3(0.0);
  if ((k.r & 15) != 0) return k;
  vec2 f = fract(p) - 0.5, s = abs(f.x) > abs(f.y) ? vec2(sign(f.x), 0.0) : vec2(0.0, sign(f.y));
  k = cellAt(p + s * 0.51);
  if ((k.r & 15) == 0) {
    s = s.x == 0.0 ? vec2(sign(f.x), 0.0) : vec2(0.0, sign(f.y));
    k = cellAt(p + s * 0.51);
  }
  out_ = vec3(s, 0.5 - abs(dot(f, s)));
  return k;
}
// From far off: each room in the colour of its stone (the inlay tells it best) or of what it is, the great roads lightest of all.
vec3 planOf(ivec4 cell) {
  int is = cell.r & 15;
  bool road = (cell.r & 32) != 0;
  if ((cell.r & 16) != 0) return vec3(0.105, 0.052, 0.040);
  if (is == 1) {
    vec3 metal = INLAY[cell.g], c = PALE[cell.g];
    c = mix(c, metal * (dot(c, vec3(0.34)) / max(0.02, dot(metal, vec3(0.34)))), 0.6);
    // (All as light as each other, nearly: black marble is a hall too.)
    c *= mix(1.0, 0.150 / max(0.02, dot(c, vec3(0.34))), 0.72);
    return c * (road ? 1.80 : 1.0);
  }
  return is == 2 ? vec3(0.118, 0.086, 0.056) : is == 3 ? vec3(0.090, 0.088, 0.086) : is == 4 ? vec3(0.120, 0.072, 0.042) : is == 6 ? ((cell.b & ${WADE}) != 0 ? vec3(0.070, 0.128, 0.132) : vec3(0.026, 0.092, 0.122)) : is == 7 ? vec3(0.32, 0.36, 0.43) : vec3(0.0);
}
vec3 lampsAt(vec2 p) { vec3 c = texture(uLamps, (p - uPlan.xy) / uPlan.zw).rgb; return c * c * 2.0; }
float evilAt(vec2 p) { return min(1.0, texture(uLamps, (p - uPlan.xy) / uPlan.zw).a * 2.0); }
float snowAt(vec2 p) { return max(0.0, texture(uLamps, (p - uPlan.xy) / uPlan.zw).a * 2.0 - 1.0); }
// Where it is black with soot and filth.
float fouled(vec2 p, float evil) {
  float v = 0.68 * tiled(p * 0.34 + 0.7).b + 0.32 * tiled(p * 1.43 + 0.2).a;
  return smoothstep(0.74 - 0.42 * evil, 0.92 - 0.42 * evil, v) * step(0.02, evil);
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
// The little light there is comes slanting from the south-west: walls are told from floors by it, and throw a shadow.
const vec3 SLANT = vec3(-0.62, -0.42, 0.66);
vec3 own(vec3 p, vec3 n) {
  vec3 d = uLantern.xyz + vec3(0.0, 0.0, 0.45) - p;
  float r = length(d);
  return vec3(2.70, 1.82, 1.02) * (uLantern.w * (1.0 - smoothstep(0.4, 5.0, r)) / (0.62 + 0.62 * r * r) * (0.30 + 0.70 * max(0.0, dot(n, d / max(r, 1e-3)))));
}
vec3 lights(vec3 p, vec3 n, float shade, float open_) {
  return (vec3(0.50, 0.55, 0.66) * (0.72 + 0.28 * n.z)) * open_ + vec3(1.05, 0.99, 0.88) * (max(0.0, dot(n, SLANT)) * shade) + own(p, n);
}
// Molten rock from above: plates of black crust that drift and turn over ever so slowly, and what is under them seen between.
vec3 molten(vec2 p, float fine) {
  float t = uNow.w;
  vec2 q = p + vec2(0.010, 0.006) * t;
  vec4 s = tiled(q * 0.13 + 0.004 * t), b = tiled(q * 0.61);
  vec4 r = texture(uRock, q * 0.155 + (s.rg - 0.5) * 0.16);
  float hot = 0.22 + 0.78 * smoothstep(0.32, 0.66, s.b + 0.10 * (b.b - 0.5) + 0.05 * sin(t * 0.21 + s.a * 9.0));
  float open_ = mix(1.0, 1.0 - r.b, 0.55 + 0.45 * fine);
  float glow = hot * (0.22 + 0.45 * b.a) + 0.95 * open_ * (0.30 + 0.70 * hot);
  vec3 crust = vec3(0.034, 0.010, 0.007) * (0.6 + 1.1 * r.a + 0.8 * s.b);
  // (Nowhere so dark that it could be a floor.)
  glow = max(glow, 0.34 + 0.10 * r.a + 0.42 * (1.0 - smoothstep(0.0, 0.050, abs(tiled(q * 0.37 + s.ba * 0.10).b - 0.5))) + 0.18 * b.a);
  return crust + mix(vec3(0.42, 0.030, 0.004), vec3(1.35, 0.42, 0.055), smoothstep(0.25, 1.0, glow)) * glow * glow * mix(0.36, 1.25, fine);
}
// The dark that nobody has been in, and that which lies far off.
vec4 ended(vec3 c, vec3 p) {
  float far = length(p - uEye.xyz) / uEye.w;
  c *= mix(1.0, 0.42, smoothstep(1.05, 2.2, far));
  const vec3 DEEP = vec3(0.0045, 0.0045, 0.0055);
  // (No darker down in the chasm than what nobody has seen, or it would show there.)
  c = mix(c, max(c, DEEP), (1.0 - smoothstep(-1.2, -0.2, p.z)));
  return vec4(shown(mix(c, DEEP, unseen(p.xy))), 1.0);
}
`;

export const TOP_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aAt;
uniform mat4 uView;
out vec3 vP;
void main() {
  vP = vec3(aAt, ${HIGH.toFixed(3)});
  gl_Position = uView * vec4(vP, 1.0);
}`;
/** The rock, cut through: dark, with seams of ore; a dressed rim round the halls. */
export const TOP_FS = /* glsl */ `#version 300 es
precision highp float;
${MORIA_GLSL}
uniform sampler2D uFar; // rooms to the nearest one, / 32
uniform vec4 uGrid;
in vec3 vP;
out vec4 o;
void main() {
  vec2 p = vP.xy;
  float far = texture(uFar, (p - uGrid.xy) / uGrid.zw).r * 32.0;
  float near = smoothstep(10.0, 40.0, uPx);
  vec4 a = tiled(mat2(0.043, 0.012, -0.012, 0.043) * p), c = tiled(p * 0.61);
  // As it broke: faces of all sizes, cracks between them, darker and lighter beds.
  vec4 f = texture(uRock, mat2(0.082, 0.021, -0.021, 0.082) * p + (a.rg - 0.5) * 0.05), g2 = texture(uRock, mat2(-0.011, 0.026, -0.026, -0.011) * p);
  vec3 n = normalize(vec3((f.rg - 0.5) * 1.5 + (g2.rg - 0.5) * 1.5 + (a.rg - 0.5) * 1.2 + (c.rg - 0.5) * 0.9 * near, 1.0));
  vec3 rock = mix(vec3(0.0080, 0.0082, 0.0105), vec3(0.031, 0.030, 0.031), f.a * 0.40 + g2.a * 0.40 + a.a * 0.45 + c.b * 0.35 - 0.25) * mix(0.60, 1.0, mix(1.0, f.b, near));
  vec3 light = vec3(0.24, 0.26, 0.32) + vec3(1.9, 1.80, 1.66) * max(0.0, dot(n, SLANT)) + own(vP, n);
  vec3 col = rock * light;
  // Seams of ore: thin, bent with the beds, here and there; they catch what light there is.
  float where_ = smoothstep(0.57, 0.74, tiled(p * 0.021 + 0.37).a) * smoothstep(0.9, 1.8, far) * smoothstep(0.50, 0.62, a.a);
  float run = abs(tiled(mat2(0.031, 0.024, -0.024, 0.031) * p + 0.21).b - 0.5 + (c.b - 0.5) * 0.022);
  float seam = (1.0 - smoothstep(0.002, 0.012, run)) * where_ * smoothstep(0.38, 0.66, c.a);
  vec3 ore = mix(vec3(0.62, 0.42, 0.16), vec3(0.52, 0.57, 0.66), step(0.5, tiled(p * 0.011).a));
  float glint = smoothstep(0.72, 0.86, tiled(p * 3.1).a) * near;
  col += ore * seam * (0.024 + 0.13 * glint) * (0.5 + light);
  col *= mix(1.0, 0.40, smoothstep(1.5, 13.0, far));
  // (As a plan it is one dark ground, so that the halls are told from it.)
  col = mix(col, col * 0.45 + vec3(0.0016, 0.0017, 0.0021), uPlain);
  // At the edge of a hall the rock is dressed.
  float g = -wallAt(p);
  vec3 out_ = vec3(0.0);
  ivec4 cell = cellAt(p);
  int is = cell.r & 15;
  if (is == 0 || is == 7) {
    // Snow, where the mountain is out under the sky.
    float snow = smoothstep(0.26, 0.66, snowAt(p) * 1.10 + 0.35 * (f.a - 0.5) + 0.8 * (c.b - 0.5) + 0.9 * (tiled(p * 2.3).a - 0.5)) * smoothstep(0.02, 0.30, snowAt(p));
    col = mix(col, vec3(0.175, 0.205, 0.26) * (0.30 + 0.70 * light) * (0.55 + 0.5 * c.b + 0.35 * f.a) * mix(0.6, 0.5 + 0.5 * f.b, near), 0.9 * snow);
  }
  if (is == 0 && g < 0.05) cell = roomAt(p, out_), is = cell.r & 15;
  if (is != 0) {
    float dots = 0.7 / uPx;
    float wide = max(is == 1 ? 0.036 : 0.020, 1.1 / uPx);
    float rim = (1.0 - smoothstep(wide - dots, wide + dots, g)) * (1.0 - smoothstep(0.0, 0.27, out_.z));
    vec3 edge = is == 9 ? vec3(0.135, 0.140, 0.152) : (cell.r & 16) != 0 || is == 5 ? vec3(0.052, 0.050, 0.055) : is == 1 ? mix(PALE[cell.g], vec3(0.12, 0.124, 0.135), 0.35) * 1.5 : is == 2 ? vec3(0.135, 0.112, 0.090) : vec3(0.092, 0.088, 0.086);
    vec3 lit_ = edge * (lights(vP, vec3(0.0, 0.0, 1.0), 1.0, 1.0) + lampsAt(p)) * (0.8 + 0.4 * c.b);
    // (As a plan a hall's edge is darker than its floor: rooms side by side are told from each other by it.)
    lit_ = mix(lit_, planOf(cell) * 0.80, uPlain);
    col = mix(col, lit_, rim * (is == 1 ? 0.95 : is == 7 ? 0.0 : 0.75));
  }
  o = ended(col, vP);
}`;

export const FLOOR_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aAt;
uniform mat4 uView;
out vec3 vP;
void main() {
  vP = aAt;
  gl_Position = uView * vec4(aAt, 1.0);
}`;
/**
 * A floor the dwarves laid. `k` is the room's cell, `f` the place in it from its middle, `g` how far the wall is; `laid`: how much of
 * the dot is inlay. Patterns are drawn as wide as a dot at least and fade into their mean from afar.
 */
const LAID_GLSL = /* glsl */ `
float line(float d, float wide) { float e = 0.75 / uPx; return 1.0 - smoothstep(max(wide, e * 0.6) - e, max(wide, e * 0.6) + e, abs(d)); }
float inside(float d) { float e = 0.75 / uPx; return smoothstep(-e, e, d); }
/** Two squares, one on its corner: the star of eight points; how far inside it. */
float star(vec2 c, float r) { vec2 q = abs(c); return r - min(max(q.x, q.y), (q.x + q.y) * 0.7071); }
vec3 laidFloor(ivec4 k, vec2 p, vec2 f, float g, float fine, out float laid, out float joint) {
  int bits = k.b & 15;
  bool wide = (k.r & 128) != 0, road = (k.r & 32) != 0 && !wide, round_ = (k.r & 64) != 0;
  vec3 dark = DARK[k.g], pale = PALE[k.g];
  vec2 q = abs(f);
  float r = length(f);
  laid = 0.0;
  // The slabs: in rows; in a chamber cornerwise, dark and light; in a round room in rings.
  vec2 at;
  float mixed;
  if (round_) {
    float ring = floor(r * 9.0), turns = floor(6.0 + ring * 5.0);
    at = vec2(atan(f.y, f.x) / 6.28318 * turns + 0.5 * mod(ring, 2.0), r * 9.0);
    mixed = mod(ring, 2.0) * 0.6 + 0.4 * hash(floor(at) + p.xx * 0.0 + float(k.g));
  } else if (road) {
    at = p * vec2(4.0, 4.0);
    at.x += 0.5 * mod(floor(at.y), 2.0);
    mixed = 0.25 + 0.5 * hash(floor(at));
  } else {
    at = vec2(p.x + p.y, p.x - p.y) * 2.5;
    vec2 id = floor(at);
    mixed = 0.15 + 0.55 * mod(id.x + id.y, 2.0) + 0.3 * hash(id);
  }
  vec2 e = 0.5 - abs(fract(at) - 0.5);
  joint = (1.0 - smoothstep(0.012, 0.050, min(e.x, e.y))) * fine;
  vec3 c = mix(dark, pale, mix(0.5, mixed, 0.35 + 0.65 * fine));
  if (road) {
    // The band: along every way the road goes, a dark bed between two lines, with a chain of lozenges.
    float d = 9.0;
    if ((bits & 1) != 0) d = min(d, max(q.x, -f.y));
    if ((bits & 2) != 0) d = min(d, max(q.x, f.y));
    if ((bits & 4) != 0) d = min(d, max(q.y, -f.x));
    if ((bits & 8) != 0) d = min(d, max(q.y, f.x));
    bool along = (bits & 3) != 0 && ((bits & 12) == 0 || q.y > q.x);
    vec2 s = along ? f.xy : f.yx;
    float bed = inside(0.185 - d);
    c = mix(c, dark * 0.62, bed * 0.85);
    laid = max(line(d - 0.185, 0.017), 0.6 * line(d - 0.235, 0.007) * fine);
    float link = abs(fract(s.y * 4.0) - 0.5) * 0.25 * 1.15 + abs(s.x) - 0.128;
    laid = max(laid, bed * max(line(link, 0.011), inside(-link - 0.075)) * mix(0.35, 1.0, fine));
    // Where it turns, meets another or ends: a star in a ring.
    if (bits != 3 && bits != 12) {
      c = mix(c, dark * 0.62, inside(0.275 - r));
      float own_ = inside(0.30 - r);
      laid = mix(laid, 0.0, own_);
      float t = star(f, 0.185);
      laid = max(laid, max(line(r - 0.275, 0.018), max(line(t, 0.013), 0.55 * inside(star(f, 0.095)))));
    }
  } else if (round_) {
    float t = star(f, 0.225);
    float n = star(mat2(0.9239, 0.3827, -0.3827, 0.9239) * f, 0.225);
    c = mix(c, dark * 0.6, inside(0.30 - r));
    laid = max(max(line(r - 0.30, 0.016), line(r - 0.40, 0.009)), max(line(t, 0.012), line(n, 0.007)));
    laid = max(laid, inside(0.07 - r));
  } else {
    // A chamber, or a hall that is no great road: a line round it, as far from the wall everywhere; fainter where the quarter has no name.
    laid = (k.g != 0 ? 0.80 : 0.72) * line(g - 0.105, 0.010);
    if (wide) {
      // A great hall has two, and a star in the middle of its floor.
      laid = max(laid, 0.7 * line(g - 0.145, 0.020));
      if (bits == 15) {
        c = mix(c, dark * 0.6, inside(0.36 - r));
        float t = star(f, 0.27), n = star(mat2(0.9239, 0.3827, -0.3827, 0.9239) * f, 0.27);
        laid = max(laid * step(0.38, r), max(line(r - 0.36, 0.016), max(line(t, 0.014), max(line(n, 0.007), 0.55 * inside(star(f, 0.10))))));
      }
    }
  }
  return c;
}
`;

export const FLOOR_FS = /* glsl */ `#version 300 es
precision highp float;
${MORIA_GLSL}
${LAID_GLSL}
float wadeAt(vec2 p) { ivec4 k = cellAt(p); return (k.r & 15) == 6 && (k.b & ${WADE}) != 0 ? 1.0 : 0.0; }
${SHOAL_GLSL}
uniform float uLines; // the room grid is wanted
in vec3 vP;
out vec4 o;
void main() {
  vec2 p = vP.xy, f = fract(p) - 0.5;
  float g = wallAt(p), fine = smoothstep(18.0, 60.0, uPx);
  vec3 out_;
  ivec4 cell = roomAt(p, out_);
  f -= out_.xy;
  int is = cell.r & 15;
  bool hall = is == 1 && (cell.r & 16) == 0;
  vec4 a = tiled(p * 0.23), b = tiled(p * 1.13);
  vec3 n = vec3(0.0, 0.0, 1.0);
  vec3 eye = normalize(uEye.xyz - vP);
  float shade = smoothstep(-0.05, 0.05, wallAt(p + SLANT.xy * 0.30));
  float open_ = mix(0.42, 1.0, smoothstep(0.0, 0.17, g));
  vec3 c, more = vec3(0.0);
  if (hall) {
    float laid, joint;
    c = laidFloor(cell, p, f, g, fine, laid, joint);
    // Marble has veins; all of it is worn.
    float vein = (1.0 - smoothstep(0.0, 0.045, abs(tiled(p * 0.31 + b.rg * 0.05).b - 0.5))) * SHINE[cell.g].y;
    c *= (0.74 + 0.34 * a.b + 0.26 * b.b) * (1.0 + 0.30 * vein * fine) * (1.0 - 0.38 * joint * (1.0 - laid));
    // Another stone, or another hall, begins at a sill.
    vec2 q = abs(f);
    vec2 on = q.x > q.y ? vec2(sign(f.x), 0.0) : vec2(0.0, sign(f.y));
    float to = 0.5 - max(q.x, q.y);
    if (to < 0.09 && to > 0.0) {
      ivec4 next = cellAt(p + on * 0.12);
      if ((next.r & 15) != 1 || next.g != cell.g) {
        float sill = inside(0.062 - to);
        c = mix(c, DARK[cell.g] * 0.8, sill);
        laid = mix(laid, 0.9 * line(to - 0.062, 0.012), step(to, 0.08));
      }
    }
    // Evil has lived in it: filth trodden over the floor, slabs broken, the metal dug out, blood.
    float evil = evilAt(p), foul = fouled(p, evil);
    float broken_ = texture(uRock, p * 0.23).b;
    c = mix(c, vec3(0.026, 0.021, 0.017) * (0.6 + 0.8 * b.b), 0.80 * foul);
    c *= mix(1.0, 0.45 + 0.55 * broken_, smoothstep(0.35, 0.8, evil) * fine);
    laid *= 1.0 - 0.92 * foul;
    c = mix(c, vec3(0.030, 0.011, 0.008), 0.75 * smoothstep(0.66, 0.78, tiled(p * 0.83 + 0.5).a) * smoothstep(0.4, 0.8, evil));
    // (Old: dulled, and gone here and there.)
    laid *= 1.0 - 0.75 * smoothstep(0.60, 0.74, tiled(p * 0.47 + 0.3).a);
    vec3 metal = INLAY[cell.g] * (0.52 + 0.55 * b.a);
    vec3 by = own(vP, n);
    c = mix(c, metal, laid * 0.86);
    // What is laid in gleams beside the lantern, and polished stone has the wall behind it in it, and the lights.
    float polish = SHINE[cell.g].y * (0.75 + 0.5 * a.a) * (1.0 - 0.9 * foul) * (1.0 - 0.6 * evil);
    vec2 away = -normalize(eye.xy + 1e-4);
    float facing = clamp((g - wallAt(p + away * 0.05)) * 20.0, 0.0, 1.0);
    more = metal * laid * by * SHINE[cell.g].x * 0.28;
    more += PALE[cell.g] * vec3(0.40, 0.43, 0.50) * polish * facing * (1.0 - smoothstep(0.02, 0.24, g)) * (0.4 + shade * 0.6);
    vec3 half_ = normalize(normalize(uLantern.xyz + vec3(0.0, 0.0, 0.9) - vP) + eye);
    more += vec3(1.0, 0.72, 0.44) * polish * uLantern.w * 0.22 * pow(max(0.0, half_.z), 90.0) * (1.0 - smoothstep(1.0, 5.0, distance(p, uLantern.xy)));
  } else if (is == 6) {
    // Black water, as still as glass: the walls and one's light are in it, and the edge of the shore under it.
    vec2 w = (tiled(p * 0.55).rg - 0.5) * 0.10 + (tiled(p * 1.9 + 0.4).rg - 0.5) * 0.05;
    n = normalize(vec3(w, 1.0));
    float shore = (1.0 - smoothstep(0.0, 0.16, g + (b.b - 0.5) * 0.06));
    c = mix(vec3(0.007, 0.016, 0.020), vec3(0.050, 0.060, 0.056) * (0.5 + 0.8 * b.b), 0.75 * shore);
    vec2 away = -normalize(eye.xy + 1e-4) + w * 3.0;
    float seen = g - wallAt(p + away * 0.30);
    more = vec3(0.036, 0.048, 0.056) * smoothstep(0.02, 0.30, seen) * (0.6 + 0.8 * a.b) * (0.4 + 0.6 * shade);
    more += vec3(0.055, 0.080, 0.090) * line(g - 0.030 - (a.b - 0.5) * 0.03, 0.007) * fine;
    vec3 half_ = normalize(normalize(uLantern.xyz + vec3(0.0, 0.0, 0.9) - vP) + eye);
    more += vec3(1.0, 0.70, 0.40) * uLantern.w * 0.35 * pow(max(0.0, dot(n, half_)), 60.0) * (1.0 - smoothstep(1.0, 5.0, distance(p, uLantern.xy)));
    more += lampsAt(p) * 0.03;
    // Where one can wade (land/shoal.ts) the bottom is seen, and stones stand up out of it.
    vec2 q = p - 0.5 + (a.rg - 0.5) * 0.30, u = smoothstep(0.15, 0.85, fract(q));
    vec2 sum = vec2(0.0);
    for (int j = 0; j < 4; j++) {
      vec2 i = vec2(j & 1, j >> 1);
      ivec4 by = cellAt(floor(q) + i + 0.5);
      float w = (i.x > 0.5 ? u.x : 1.0 - u.x) * (i.y > 0.5 ? u.y : 1.0 - u.y);
      if ((by.r & 15) == 6) sum += vec2((by.b & ${WADE}) != 0 ? w : 0.0, w);
    }
    float wade = sum.y > 0.001 ? smoothstep(0.30, 0.66, sum.x / sum.y + (b.b - 0.5) * 0.2) : (cell.b & ${WADE}) != 0 ? 1.0 : 0.0;
    if (wade > 0.01) {
      vec4 r1 = texture(uRock, p * 0.9 + w * 0.3);
      c = mix(c, vec3(0.030, 0.046, 0.046) * (0.50 + 0.55 * a.b + 0.7 * r1.a), 0.85 * wade);
      more *= 1.0 - 0.45 * wade;
      vec2 lean;
      vec4 s = shoalStones(p, vec2(0.0), 0.68, vec2(b.b, b.a) - 0.5, uPx, lean);
      c = mix(c, vec3(0.085, 0.082, 0.078) * (0.45 + 0.55 * s.w + 0.4 * r1.a) * mix(0.45, 1.0, s.y), s.x);
      more = mix(more + vec3(0.040, 0.052, 0.056) * s.z * (0.5 + b.a), vec3(0.0), s.x);
      n = normalize(mix(n, vec3(lean * 0.6 + (b.rg - 0.5) * 0.5 * fine, 1.0), s.x));
    }
  } else if (is == 9) {
    // A bridge over nothing: slabs of stone with worn edges, or the orcs' planks; and those far down, going out in the dark.
    vec2 at = cell.g == 1 ? vec2((p.x + p.y) * 9.0, 0.5) : p * 4.0 + vec2(0.5 * mod(floor(p.y * 4.0), 2.0), 0.0);
    vec2 e = 0.5 - abs(fract(at) - 0.5);
    float joint = (1.0 - smoothstep(0.02, 0.07, cell.g == 1 ? e.x * 0.6 : min(e.x, e.y))) * fine;
    c = (cell.g == 1 ? vec3(0.120, 0.080, 0.052) * (0.6 + 0.8 * hash(floor(at.xx))) : vec3(0.175, 0.180, 0.190)) * (0.60 + 0.5 * a.b + 0.4 * b.b) * (1.0 - 0.45 * joint);
    open_ = 1.0;
    shade = 1.0;
    c *= vP.z < -0.05 ? 0.42 * pow(smoothstep(-1.7, 0.0, vP.z), 2.6) : 1.0;
  } else if (is == 7) {
    // Out of doors: snow trodden by the wind; and beside the peak nothing but clouds, far down.
    if (vP.z < -0.3) {
      c = vec3(0.0);
      more = mix(vec3(0.030, 0.040, 0.058), vec3(0.17, 0.20, 0.255), smoothstep(0.30, 0.72, 0.6 * tiled(p * 0.21).b + 0.4 * tiled(p * 0.57).b));
    } else {
      c = vec3(0.17, 0.20, 0.25) * (0.65 + 0.35 * a.b + 0.25 * b.b);
      n = normalize(vec3((a.rg - 0.5) * 1.0 + (b.rg - 0.5) * 0.5 * fine, 1.0));
      open_ = max(open_, 0.8);
    }
  } else if (is == 5 && vP.z < -0.1) {
    c = vec3(0.0);
    more = molten(p, fine);
    // (Hottest at the walls, where it comes up.)
    more *= 0.80 + 0.70 * (1.0 - smoothstep(0.02, 0.22, g));
  } else if ((cell.r & 16) != 0 || is == 5) {
    // Black glass: over the fire in platforms, elsewhere from wall to wall, with lines in it that flow and no hand laid. What
    // heat there is by it is seen in them.
    vec3 heat = lampsAt(p);
    vec2 turn = tiled(p * 0.09).ba - 0.5;
    float flow = tiled(p * 0.085 + turn * 0.30).a * 4.0;
    float vein = line((abs(fract(flow) - 0.5) - 0.25) * 0.36, 0.0055) * mix(0.3, 1.0, fine);
    c = vec3(0.036, 0.034, 0.039) * (0.30 + 0.9 * a.b + 0.45 * tiled(p * 0.07 + 0.6).b);
    float edge = 9.0;
    if (is == 5) {
      vec2 q = abs(f);
      int bits = cell.b & 15;
      float d = max(max(q.x, q.y), (q.x + q.y) * 0.7071) - 0.33;
      if ((f.y > 0.0 ? bits & 1 : bits & 2) != 0) d = min(d, q.x - 0.12);
      if ((f.x > 0.0 ? bits & 4 : bits & 8) != 0) d = min(d, q.y - 0.12);
      edge = -d;
      c = vec3(0.015, 0.019, 0.034) * (0.7 + 0.6 * a.b);
      shade = 1.0;
      open_ = 1.0;
    }
    float along = edge > 8.0 ? 0.0 : line(edge - 0.050, 0.010);
    if (is == 5) c = mix(c, vec3(0.07, 0.12, 0.27), 0.6 * vein * smoothstep(0.02, 0.09, min(edge, g)));
    c = mix(c, vec3(0.10, 0.20, 0.52), 0.85 * along);
    // (The orcs' own bridge and forge: a slab of grey stone.)
    if ((cell.r & 16) == 0) c = vec3(0.060, 0.052, 0.046) * (0.45 + 0.6 * a.b + 0.5 * b.b) * mix(1.0, 0.6 + 0.4 * texture(uRock, p * 0.6).b, fine);
    more = vec3(0.75, 0.17, 0.022) * (edge > 8.0 ? 0.0 : 0.65 * (1.0 - smoothstep(0.0, 0.045, edge)));
    if (is == 5) more += heat * vein * 0.10;
    else {
      // The dry halls: here and there a crack with embers in it, and warm rock along the walls.
      vec4 r = texture(uRock, p * 0.115 + turn * 0.05);
      float ember = (1.0 - smoothstep(0.10, 0.75, r.b)) * smoothstep(0.55, 0.72, tiled(p * 0.10 + 0.4).a) * smoothstep(0.03, 0.12, g);
      more += vec3(0.42, 0.075, 0.010) * ember * mix(0.5, 1.0, fine) * (0.5 + b.a);
      more += vec3(0.115, 0.030, 0.008) * (1.0 - smoothstep(0.0, 0.20, g));
    }
    vec3 half_ = normalize(normalize(uLantern.xyz + vec3(0.0, 0.0, 0.9) - vP) + eye);
    more += vec3(1.0, 0.72, 0.44) * uLantern.w * 0.12 * pow(max(0.0, half_.z), 120.0) * (1.0 - smoothstep(1.0, 5.0, distance(p, uLantern.xy)));
    n = normalize(vec3((a.rg - 0.5) * 0.25, 1.0));
  } else {
    // Trodden rock: uneven, stones along the walls.
    vec4 r1 = texture(uRock, p * 0.31), r2 = texture(uRock, p.yx * 1.05 + 0.3);
    float heap = (1.0 - smoothstep(0.02, 0.17, g + (b.b - 0.5) * 0.10));
    c = is == 2 ? vec3(0.088, 0.070, 0.054) : is == 4 ? vec3(0.080, 0.064, 0.048) : vec3(0.070, 0.066, 0.064);
    c *= 0.42 + 0.50 * a.b + 0.30 * r1.a + 0.45 * mix(b.b, r2.a, heap);
    c *= mix(1.0, 0.55 + 0.45 * r2.b, heap * fine);
    if (is == 4) c = mix(c, vec3(0.021, 0.017, 0.014), 0.55 * fouled(p, evilAt(p)));
    n = normalize(vec3((a.rg - 0.5) * 0.7 + (b.rg - 0.5) * 0.8 * fine + (r1.rg - 0.5) * 0.5 + (r2.rg - 0.5) * 1.8 * heap * fine, 1.0));
  }
  vec3 col = c * (lights(vP, n, shade, open_) + lampsAt(p)) + more;
  if (uPlain > 0.0 && is != 5 && vP.z > -0.3) {
    vec3 flat_ = is == 9 ? vec3(0.27, 0.27, 0.27) : planOf(cell) * (0.80 + 0.20 * shade) * (is == 1 ? 1.0 : 0.85 + 0.30 * b.b);
    col = mix(col, flat_ * 1.55 + 0.25 * more + 0.30 * lampsAt(p) * (0.1 + flat_), 0.88 * uPlain);
  }
  // Out in the rock, where a way goes on elsewhere, it is lost in the dark.
  // (From the fire it glows a while into the dark.)
  bool hot_ = is == 5 || (cell.r & 16) != 0;
  col = mix(col, vec3(0.0055, 0.0056, 0.0066) + (hot_ ? vec3(0.22, 0.050, 0.010) * exp(-7.0 * out_.z) : vec3(0.0)), smoothstep(0.0, 0.27, out_.z));
  if (uLines > 0.0 && out_.z == 0.0) {
    vec2 e = 0.5 - abs(f);
    col *= 1.0 - (hall ? 0.22 : 0.34) * uLines * (1.0 - smoothstep(0.5, 1.6, min(e.x, e.y) * uPx));
  }
  o = ended(col, vP);
}`;

export const WALL_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec2 aN;
uniform mat4 uView;
out vec3 vP;
flat out vec2 vN;
void main() {
  vP = aAt;
  vN = aN;
  gl_Position = uView * vec4(aAt, 1.0);
}`;
export const WALL_FS = /* glsl */ `#version 300 es
precision highp float;
${MORIA_GLSL}
in vec3 vP;
flat in vec2 vN;
out vec4 o;
void main() {
  vec2 by = vP.xy + vN * 0.05;
  vec3 out_;
  ivec4 cell = roomAt(by, out_);
  int is = cell.r & 15;
  float along = dot(vP.xy, vec2(-vN.y, vN.x)), high = vP.z / HIGH, fine = smoothstep(20.0, 60.0, uPx);
  vec4 a = tiled(vec2(along * 0.7, vP.z * 1.9)), b = tiled(vec2(along * 2.7, vP.z * 5.0));
  vec3 n = vec3(vN, 0.0);
  vec3 c;
  vec3 more = vec3(0.0);
  vec2 m = vN;
  if (is != 1 || (cell.r & 16) != 0) {
    // (Rough walls are many short pieces: one runs into the next.)
    vec2 e = vec2(0.045, 0.0);
    m = vec2(wallAt(vP.xy + e) - wallAt(vP.xy - e), wallAt(vP.xy + e.yx) - wallAt(vP.xy - e.yx));
    m = normalize(m + vN * 0.004);
    along = mix(vP.x, vP.y, smoothstep(0.35, 0.65, m.x * m.x));
    a = tiled(vec2(along * 0.7, vP.z * 1.9));
    b = tiled(vec2(along * 2.7, vP.z * 5.0));
  }
  if (is == 1 && (cell.r & 16) == 0) {
    // Dressed blocks on a dark foot, under a cornice with a line of the quarter's own metal; along the great roads
    // a row of blind arches is cut in them.
    c = mix(DARK[cell.g], PALE[cell.g], 0.85) * (0.72 + 0.5 * a.b);
    float row = floor(high * 4.0), e = 0.75 / uPx / HIGH;
    vec2 joint = vec2(abs(fract(along * 3.0 + 0.5 * mod(row, 2.0)) - 0.5), abs(fract(high * 4.0) - 0.5));
    c *= 1.0 - 0.35 * fine * max(smoothstep(0.46, 0.5, joint.x), smoothstep(0.40, 0.5, joint.y));
    if ((cell.r & 32) != 0) {
      vec2 q = vec2((fract(along * 3.0) - 0.5) / 3.0, vP.z - 0.13);
      float arch = q.y > 0.0 ? length(q) : abs(q.x);
      float in_ = (1.0 - smoothstep(0.100, 0.112, arch)) * step(0.035, vP.z);
      c *= mix(1.0, 0.50, in_ * fine);
      c *= 1.0 + 0.7 * fine * (1.0 - smoothstep(0.006, 0.014, abs(arch - 0.118))) * step(0.035, vP.z);
    }
    float line_ = smoothstep(0.80 - e, 0.80 + e, high) * (1.0 - smoothstep(0.90 - e, 0.90 + e, high));
    vec3 metal = INLAY[cell.g];
    c = mix(c, metal, 0.75 * line_);
    c = mix(c, DARK[cell.g] * 0.7, 1.0 - smoothstep(0.10, 0.14, high));
    more = metal * line_ * own(vP, n) * SHINE[cell.g].x * 0.4;
    // Soot has gone up them.
    float evil = evilAt(by);
    float soot = (1.0 - smoothstep(-0.35, 0.45, high - 1.7 * evil * tiled(vec2(along * 0.30, 0.3 + vP.z * 0.35)).b)) * smoothstep(0.3, 0.7, evil);
    c = mix(c, vec3(0.018, 0.015, 0.013), 0.85 * soot);
    more *= 1.0 - soot;
  }
  else if ((cell.r & 16) != 0 || is == 5) {
    // Black rock in upright splinters; it is the fire that lights it, from below.
    vec4 r = texture(uRock, vec2(along * 1.05, vP.z * 0.16));
    c = vec3(0.050, 0.047, 0.050) * (0.35 + 0.5 * a.b + 0.7 * r.a) * mix(1.0, 0.45 + 0.55 * r.b, fine);
    n = normalize(vec3(m + vec2(-m.y, m.x) * (r.r - 0.5) * 2.4, (b.g - 0.5) * 0.4));
    if (is == 5) more = vec3(0.95, 0.21, 0.026) * exp(-(vP.z + 0.2) * 9.0) * (0.35 + 0.75 * r.a);
  }
  else {
    vec4 r = texture(uRock, vec2(along * 0.42, vP.z * 0.75 + along * 0.1));
    c = is == 7 ? vec3(0.17, 0.19, 0.23) : is == 2 ? vec3(0.112, 0.088, 0.066) : is == 4 ? vec3(0.102, 0.080, 0.060) : vec3(0.094, 0.089, 0.086);
    c *= (0.30 + 0.45 * a.b + 0.35 * b.b + 0.45 * r.a) * mix(1.0, 0.5 + 0.5 * r.b, fine);
    n = normalize(vec3(m + vec2(-m.y, m.x) * ((b.r - 0.5) * 0.7 + (r.r - 0.5) * 1.6), (b.g - 0.5) * 0.6 + (r.g - 0.5) * 1.6));
    if (is == 2) {
      // The ore they dug for: a vein along the wall that has some left in it.
      float vein = (1.0 - smoothstep(0.010, 0.045, abs(high - 0.55 - 0.9 * (tiled(vec2(along * 0.31, 0.7)).b - 0.5)))) * smoothstep(0.50, 0.66, tiled(vec2(along * 0.23, 0.2)).a);
      vec3 ore = mix(vec3(0.62, 0.40, 0.15), vec3(0.50, 0.56, 0.66), step(0.5, tiled(vP.xy * 0.011).a));
      c = mix(c, ore * 0.30, 0.8 * vein);
      more = ore * vein * (0.02 + 0.30 * own(vP, n));
    }
  }
  float open_ = mix(0.40, 1.0, smoothstep(0.0, 0.8, high));
  // (Down into the chasm the walls go out in the dark.)
  if (is == 9) open_ = 1.0, c *= 1.25 * pow(smoothstep(-2.1, HIGH, vP.z), 2.4), more *= 0.0;
  vec3 col = c * (lights(vP, n, 1.0, open_) + lampsAt(by) * (is == 5 ? 1.05 - 0.75 * high : 1.1));
  col += more;
  if (is != 5 && is != 9) col = mix(col, planOf(cell) * (0.55 + 0.35 * high), 0.85 * uPlain);
  // (From the fire it glows a while into the dark.)
  bool hot_ = is == 5 || (cell.r & 16) != 0;
  col = mix(col, vec3(0.0055, 0.0056, 0.0066) + (hot_ ? vec3(0.22, 0.050, 0.010) * exp(-7.0 * out_.z) : vec3(0.0)), smoothstep(0.0, 0.27, out_.z));
  o = ended(col, vP);
}`;

export const THING_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec3 aN;
layout(location = 2) in float aMade;
layout(location = 3) in vec4 aI; // x, y, turned, how wide
layout(location = 4) in vec4 aJ; // how high, stone, seed, whether it is seen up to its top
uniform mat4 uView;
out vec3 vP;
out vec3 vN;
flat out vec4 vOf; // made of, stone, seed, how high
out float vUp;
uniform vec4 uEye;
uniform sampler2D uField;
uniform vec4 uPlan;
void main() {
  float c = cos(aI.z), s = sin(aI.z);
  vec2 q = aAt.xy * aI.w;
  vP = vec3(aI.xy + vec2(c * q.x - s * q.y, s * q.x + c * q.y), aAt.z * aJ.x);
  vN = vec3(c * aN.x - s * aN.y, s * aN.x + c * aN.y, aN.z);
  vOf = vec4(aMade, aJ.y, aJ.z, aJ.x);
  // Those with rock behind them are seen high up; one that stands before its own hall is soon lost, and hides nothing of it.
  vec2 behind = aI.xy + normalize(aI.xy - uEye.xy) * 0.20;
  float rock = (1.0 - smoothstep(-0.02, 0.03, textureLod(uField, (behind - uPlan.xy) / uPlan.zw, 0.0).r - 0.50196));
  // (The tower of the chimney hides nothing but the dark.)
  if (aI.w > 0.15) rock = 0.65;
  vUp = smoothstep(mix(0.12, 0.26, rock), mix(0.44, 1.20, rock), vP.z) * (1.0 - aJ.w);
  gl_Position = uView * vec4(vP, 1.0);
}`;
/** What stands: lit at its foot, and lost in the dark above. */
export const THING_FS = /* glsl */ `#version 300 es
precision highp float;
${MORIA_GLSL}
in vec3 vP;
in vec3 vN;
flat in vec4 vOf;
in float vUp;
out vec4 o;
void main() {
  int made = int(vOf.x + 0.5), of_ = int(vOf.y + 0.5);
  float hour = mix(1.0, 0.35, uNow.x);
  if (made == 10) {
    // (Light by itself, as bright as each corner says: it is added.)
    o = vec4(vec3(0.78, 0.90, 1.0) * max(0.0, vN.z) * hour * (1.0 - unseen(vP.xy)) * (1.0 - uPlain), 0.0);
    return;
  }
  vec3 n = normalize(vN);
  vec4 a = tiled(vec2(vP.x + vP.y, vP.z) * 2.1 + vOf.z);
  vec3 c = made == 0 ? mix(DARK[of_], PALE[of_], 0.95) * (0.85 + 0.5 * a.b) : made == 1 ? INLAY[of_] * 0.75 : made == 2 ? vec3(0.060, 0.058, 0.060) * (0.7 + 0.6 * a.b)
    : made == 3 ? mix(vec3(0.085, 0.076, 0.068), PALE[of_], 0.5) * (0.5 + 1.0 * a.b) : made == 4 ? vec3(0.34, 0.29, 0.21) * (0.5 + 0.8 * a.b) : made == 7 ? vec3(0.105, 0.064, 0.038) * (0.6 + 0.8 * a.b) : made == 12 ? vec3(0.15, 0.15, 0.145) * (0.8 + 0.4 * a.b) : made == 11 ? vec3(0.040, 0.044, 0.054) * (0.7 + 0.6 * a.b) : vec3(0.03);
  if (made == 0) c = mix(c, vec3(0.020, 0.017, 0.015), 0.7 * smoothstep(0.4, 0.8, evilAt(vP.xy)) * smoothstep(0.35, 0.65, a.a));
  float foot = vP.z < -0.01 ? 1.0 : mix(0.45, 1.0, smoothstep(0.0, 0.10, vP.z));
  c *= pow(smoothstep(-2.1, 0.0, vP.z), 2.0);
  vec3 col = c * (lights(vP, n, 1.0, foot) * 1.15 + lampsAt(vP.xy));
  if (made == 1) col += INLAY[of_] * own(vP, n) * SHINE[of_].x * 0.35;
  if (made == 5) col = vec3(0.75, 0.13, 0.015) * (0.5 + 1.1 * a.b);
  if (made == 6) col = mix(vec3(1.25, 0.58, 0.13), vec3(0.95, 0.22, 0.02), smoothstep(0.03, 0.16, vP.z));
  // (Silver that holds a little light of its own; the day outside.)
  if (made == 8) col = vec3(0.34, 0.42, 0.56) * (0.75 + 0.5 * a.b) + vec3(0.4) * own(vP, n) * 0.3;
  if (made == 9) col = mix(vec3(0.34, 0.40, 0.44), vec3(0.62, 0.74, 0.86), smoothstep(0.0, 0.45, vP.z)) * hour;
  o = vec4(ended(col * (1.0 - 0.80 * vUp), vP).rgb, 1.0);
  // (No more than a speck in a plan.)
  o *= (1.0 - vUp * vUp) * (1.0 - unseen(vP.xy)) * (1.0 - 0.9 * uPlain);
}`;
