// The land, drawn once into a picture that says for every place how much air lies before it, not what
// colour it has: `r` the air (0 near, 1 so far off that it is the haze itself), `g` how much it looks up at the
// sky (roofs, the upper side of boughs: light and snow lie there), `b` the lamps behind its windows (at
// a water: that it is water), `a` that there is land at all; all times `a`. What the light and the weather
// make of it is reckoned at every picture (haze.ts), from one look or two: so a town may have a hundred houses.

import { type Draw } from '../../pass';
import { type Later, Quads, type Target, later } from '../../gl';

export const HILL = 0, HOUSE = 1, TOWER = 2, CROWN = 3, FIR = 4, WATER = 5, REED = 6, STAKE = 8, GLOW = 9, ARCH = 10, MOUND = 11, PEAK = 12, TUFT = 13, TREE = 14, WALL = 15;

/** One thing: where its foot stands (its middle, px), how wide to each side and how high. */
export interface Thing {
  kind: number;
  x: number;
  y: number;
  half: number;
  tall: number;
  seed: number;
  /** How softly its edge is drawn, px: the more the farther off. */
  soft: number;
  /** The air before it at its top, and at its foot, where the mist lies: between `pool` px over `foot` and there. */
  air: number;
  low: number;
  foot: number;
  pool: number;
  a?: readonly [number, number, number, number];
  b?: readonly [number, number, number, number];
  /** It is its own reflection, below its foot. */
  mirror?: boolean | 'below';
  /** It leans: px to the side for each px up. And three numbers more of its own. */
  more?: readonly [number, number, number, number];
}

const VERT = `
layout(location=0) in vec4 aBox;    // x, y of the foot, half its width, height
layout(location=1) in vec4 aHow;    // kind, seed, soft, mirrored
layout(location=2) in vec4 aAir;    // the air at the top, at the foot; the foot's y, the mist's height
layout(location=3) in vec4 aA;
layout(location=4) in vec4 aB;
layout(location=5) in vec4 aMore;   // how it leans, and what else its kind has
uniform vec2 uPart;                 // the picture's first y, its height, px
out vec2 vAt; flat out vec4 vHow, vAir, vBox, vA, vB, vMore;
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  float m = 6.0 + aHow.z * 2.0;
  // (What stands on a slope goes on a little below its foot.)
  float under = aHow.x < 0.5 || aHow.x > 4.5 && aHow.x < 5.5 ? 0.0 : aHow.w > 0.5 ? 0.0 : 0.12 * aBox.w + 4.0;
  vec2 q = vec2((c.x * 2.0 - 1.0) * (aBox.z + m + abs(aMore.x) * aBox.w), mix(-under, aBox.w + m, c.y));
  vHow = aHow; vAir = aAir; vBox = aBox; vA = aA; vB = aB; vMore = aMore; vAt = q;
  vec2 at = vec2(aBox.x + q.x, aBox.y + (aHow.w > 0.5 ? q.y : -q.y));
  gl_Position = vec4(vec2(at.x / uSize.x, (at.y - uPart.x) / uPart.y) * 2.0 - 1.0, 0.0, 1.0);
}`;

/** What every form is written with: `q` from its foot, y upwards, px; `cov` how much of a dot it covers, by how far (px) that is inside. */
const FORM = `
uniform vec2 uPart;
in vec2 vAt; flat in vec4 vHow, vAir, vBox, vA, vB, vMore;
vec2 q;
float cov(float d) { return smoothstep(-vHow.z, vHow.z, d); }
`;
/** How a form ends: (how much of it is here, how much it looks up, a lamp) in 'c' goes into the picture. */
const LAID = `
  float a = c.x;
  if (vHow.w > 0.5) { a *= 0.95 * (1.0 - 0.35 * sat(q.y / vBox.w)); if (vHow.w > 1.5) a *= smoothstep(0.0, 1.5, vBox.y + q.y - uSize.y * ${(1120 / 1440).toFixed(6)}); o = vec4(mix(air, 1.0, 0.05) * a, 0.0, a, a); return; }
  o = vec4(air * a, c.y * a, c.z * (1.0 - 0.45 * air), a);
`;
const FRAG = `${FORM}
// (x, how much it looks up, a lamp) of the thing at q.
vec3 house() {
  float w = vA.x, h = vA.y, r = vA.z, g = max(vA.w, 0.0), hip = max(-vA.w, 0.0), lap = max(0.035 * w, 0.8);
  float x = q.x * (vB.w < 0.0 ? -1.0 : 1.0) + w * 0.5, y = q.y + 0.022 * r * (1.0 - pow(abs(q.x) / (w * 0.5), 2.0)) + (noise(vec2(q.x / w * 0.35, vHow.y)).r - 0.5) * 0.06 * r * smoothstep(h * 0.8, h, q.y), litShare = abs(vB.w) - 1.0;
  float up = (y - h) / r;
  // The wall along, and the wall under the gable.
  float side = min(min(x - g, w - x), h - y), front = -99.0, board = -99.0;
  if (g > 0.5) {
    float ga = abs(x - g * 0.5), slope = r / (g * 0.5), c = inversesqrt(1.0 + slope * slope);
    front = min(g * 0.5 - ga, (h + r - ga * slope - y) * c);
    float to = (h + r + lap * 0.5 - ga * slope - y) * c;
    board = min(min(to, lap * 1.1 - to), g * 0.5 + lap - ga);
  }
  // The roof's long side: between the ridge and the eaves.
  float in0 = g > 0.5 ? g * 0.5 * up : hip * up - lap, in1 = g > 0.5 ? g * 0.5 * up : hip * up - lap;
  float roof = min(min(x - (g > 0.5 ? g - in0 : in0), (w + (g > 0.5 ? lap : 0.0) - in1) - x), min(h + r - y, y - h + lap * 0.7));
  if (g > w - 1.0) { roof = -99.0; side = -99.0; }
  // A chimney by the ridge.
  float cx = vB.x, chim = min(vB.y - abs(x - cx), min(vB.z - y, y - h - r * (g > w - 1.0 ? 0.0 : 0.93)));
  // On the nearest houses only: rows of shingles, uneven with age.
  float near_ = smoothstep(105.0, 150.0, vBox.z * 1.6);
  float a = max(max(cov(side), cov(front)), max(max(cov(roof), cov(board)), vB.y > 0.0 ? cov(chim) : 0.0));
  float up_ = cov(roof) * (0.50 + 0.25 * sat(up)) + smoothstep(2.2, 0.0, abs(h + r - y)) * cov(roof) * 0.35;
  up_ = max(up_, cov(board) * 0.80);
  if (vB.y > 0.0) up_ = max(up_, cov(chim) * smoothstep(2.0, 0.5, vB.z - y) * 0.6);
  if (near_ > 0.0) {
    float row = (h + r - y) / 6.5 + (noise(vec2(x * 0.0016, vHow.y)).r - 0.5) * 1.6, n = floor(row), f = row - n;
    float worn = noise(vec2(x * 0.0022 + n * 0.37, n * 0.13 + vHow.y)).r - 0.5, patch_ = noise(vec2(x, y) * 0.0011 + vHow.y).g - 0.5;
    up_ *= 1.0 + near_ * cov(roof) * (worn * 0.55 + patch_ * 0.55 - 0.26 * smoothstep(0.72, 0.95, f));
    // (And boards in the walls.)
    float board_ = fract(x / 7.0 + 0.3 * hash(vec2(floor(x / 7.0), vHow.y)));
    up_ += near_ * (1.0 - cov(roof)) * a * 0.045 * (hash(vec2(floor(x / 7.0), 3.0)) + smoothstep(0.85, 0.98, board_));
  }
  // Windows: in rows over each other, as many as the wall has room for, evenly along it.
  float lamp = 0.0, glass = 0.0;
  float floorH = vHow.y > 0.0 ? max(h / max(floor(h / (0.225 * vBox.z * 1.6 + 2.0) + 0.35), 1.0), 5.0) : 9.0;
  for (int k = 0; k < 2; k++) {
    float x0 = k == 0 ? 0.0 : g, len = k == 0 ? g : w - g; if (len < 6.0) continue;
    float n = max(floor(len / (floorH * 0.92)), 1.0), cw = len / n;
    vec2 u = vec2((x - x0) / cw, y / floorH), id = floor(u), f = (u - id - 0.5) * vec2(cw, floorH);
    // (One in the gable, under the roof's top.)
    if (k == 0 && y > h) { id = vec2(0.0, 9.0); f = vec2(x - g * 0.5, y - h - r * 0.28); }
    else if (id.x < 0.0 || id.x >= n || id.y < 0.0 || y > h) continue;
    vec2 half_ = min(vec2(0.13, 0.19) * floorH, vec2(0.026, 0.038) * vBox.z * 1.6 + 0.5) * (id.y > 8.0 ? 0.85 : 1.0);
    vec2 e = half_ - abs(f); float pane = smoothstep(-0.7, 0.7, min(e.x, e.y) );
    float on = step(hash(vec2(id.x + 13.0 * float(k) + vHow.y * 91.0, id.y + 3.7)), litShare);
    float bar = 1.0 - 0.55 * smoothstep(0.9, 0.3, abs(f.x)) * smoothstep(2.0, 4.0, half_.x);
    lamp += on * (pane * bar * (0.55 + 0.45 * hash(id + vHow.y * 7.0)) + 0.26 * max(exp(-dot(f, f) / (floorH * floorH * 0.062)) - 0.018, 0.0));
    glass += (1.0 - on) * pane;
  }
  lamp *= a; up_ += glass * 0.16 * smoothstep(7.0, 16.0, floorH) * (1.0 - cov(roof));
  return vec3(a, up_, lamp);
}
vec3 tower() {
  float w = vA.x * 0.5, h = vA.y, r = vA.z, x = abs(q.x), lap = max(w * 0.14, 0.8), c = inversesqrt(1.0 + pow(r / w, 2.0));
  // (The spire bends in a little: broad at its foot, slender over it.)
  float up = sat((q.y - h) / r), at = (w + lap) * pow(1.0 - up, vMore.y > 0.0 ? vMore.y : 1.22);
  float shaft = min(w - x, h - q.y), spire = min((at - x) * mix(1.0, c * r / w, 0.0), min(q.y - h + lap, h + r - q.y));
  float a = max(cov(shaft), cov(spire));
  vec2 f = vec2(q.x, q.y - h * 0.86); vec2 e = vec2(w * 0.20, w * 0.36) - abs(f);
  return vec3(a, cov(spire) * 0.5, vB.x * a * (smoothstep(-0.7, 0.7, min(e.x, e.y)) * 0.8 + 0.12 * exp(-dot(f, f) / (w * w * 0.35))));
}
vec3 crown() {
  // Some heaps of leaves over and beside each other, frayed at every size; never a ball on a stick. (What frays them bends the place, so that nothing comes loose.)
  float S = vBox.z * 2.0, H = vBox.w, seed = vHow.y; vec2 u = q / S;
  vec2 fray = vec2(noise(u * 0.85 + seed * 2.3).g, noise(u * 0.85 + seed * 3.7 + 0.5).r) - 0.5; fray += (vec2(noise(u * 2.6 + seed).r, noise(u * 2.6 + 0.3 + seed).g) - 0.5) * 0.42;
  vec2 v = q + fray * S * 0.13;
  float e = 1.0;
  for (int i = 0; i < 4; i++) {
    vec2 h = hash2(vec2(float(i) + 3.0, seed * 71.0)) - 0.5;
    vec2 c = i == 0 ? vec2(0.0, H * 0.60) : vec2(h.x * S * 0.62, H * (0.44 + 0.34 * h.y)); c.y = mix(c.y, H * 0.74, vA.x);
    vec2 r = i == 0 ? vec2(S * 0.36, H * 0.34) : vec2(S * (0.24 + 0.08 * h.y), H * (0.24 + 0.07 * h.x)); r.y *= 1.0 - 0.36 * vA.x;
    e = min(e, length((v - c) / r) - 1.0);
  }
  float big = textureLod(uNoise, v / S * 0.16 + seed, 0.0).r - 0.5, d = (-e + big * 0.75) * S * 0.24;
  float a = cov(d);
  float sw = S * 0.024 * (1.0 + 0.9 * sat(1.0 - q.y / (H * 0.10)));
  float bend = (noise(vec2(q.y / H * 0.3, seed)).r - 0.5) * S * 0.12;
  a = max(a, cov(sw - abs(q.x - bend)) * step(q.y, H * 0.5));
  float above = noise((v + vec2(0.0, S * 0.06)) / S * 0.30 + seed).r - noise(v / S * 0.30 + seed).r;
  return vec3(a, sat(0.05 - above * 0.9 + smoothstep(S * 0.07, 0.0, d) * 0.30 * sat(q.y / H * 2.0 - 0.8)) * a, 0.0);
}
vec3 fir() {
  float H = vBox.w, W = vBox.z, seed = vHow.y;
  float bow = (noise(vec2(q.y / H * 0.22, seed)).r - 0.5) * W * 0.30, sx = q.x - bow, x = abs(sx), side = sx < 0.0 ? 0.0 : 0.5;
  float t = 1.0 - q.y / H, d = -99.0, tip = 0.0, full_ = 1.0 + (hash(vec2(seed * 91.0, side)) - 0.5) * 0.75;
  // Two sets of boughs, one behind the other's gaps; every bough of its own length, hanging outwards and fraying. (All of
  // it follows from how a bough hangs, so each is whole from the stem to its tip and nothing comes loose.)
  for (int k = 0; k < 2; k++) {
    float z = float(k), hang = t - x / H * (vA.y - 0.25 * z);
    float n = vA.x * (1.0 + 0.31 * z), at = hang * n + (noise(vec2(hang * 0.9 + side, seed * 3.1 + z * 0.4)).r - 0.5) * 3.2, i = floor(at), f = at - i;
    float h1 = hash(vec2(i + side * 40.0 + z * 90.0, seed * 53.0));
    // (Here and there one is gone.)
    float len = (0.42 + 0.66 * h1) * (h1 < 0.16 ? 0.45 : 1.0);
    float whole = W * full_ * (0.03 * sat(t * 12.0) + 0.97 * pow(max(hang, 0.0), 0.90)) * mix(1.0, 0.82, smoothstep(0.80, 1.0, t));
    float fray = 1.0 + (noise(vec2(hang * n * 0.55 + side, seed * 7.0 + z * 0.3)).g - 0.5) * 0.85;
    float reach = max(whole * len * fray * mix(0.62, 1.0, f) * smoothstep(1.0, 0.82, f), whole * 0.27);
    float dd = reach - x; if (dd > d) { d = dd; tip = 1.0 - f; }
  }
  float a = cov(d) * smoothstep(0.985, 0.955, t);
  a = max(a, cov(max(W * 0.05 * (0.15 + t), 0.35) - x) * step(q.y, H));
  return vec3(a, (0.10 + 0.32 * tip * sat(x / W * 2.0)) * a, 0.0);
}
vec3 stake() {
  // A pole cut to a point (vA.x half its width).
  float w = vA.x * (1.0 + 0.3 * (noise(vec2(q.y * 0.002, vHow.y)).r - 0.5)); float d = min(w - abs(q.x), (vBox.w - q.y) * 0.32 - abs(q.x));
  return vec3(cov(d), 0.12 + 0.25 * smoothstep(vBox.w * 0.12, 0.0, vBox.w - q.y), 0.0);
}
vec3 arch() {
  // Arches in a row that carry a way. vA: from pier to pier, how high the way lies, half a pier's width, how thick the way is.
  float f = abs(fract(q.x / vA.x) - 0.5) * vA.x, R = vA.x * 0.5 - vA.z, top = vA.y - vA.w, x = (vA.x * 0.5 - f); x = f;
  float spring = top - R * 1.35, open = min(R - x, spring + 1.35 * sqrt(max(R * R - x * x, 0.0)) - q.y);
  float d = min(min(-open, vA.y - q.y), vBox.z - abs(q.x));
  return vec3(cov(d), 0.55 * smoothstep(3.0, 0.0, vA.y - q.y) + 0.06, 0.0);
}
vec3 mound() {
  // A hole in the ground, and that means comfort: a green back, a round door, round windows. vA: the door's x and radius, the windows' x (from the door) and radius; vB: lit door, lit windows, the chimney's x and height.
  float k = q.x / vBox.z, back = vBox.w * vMore.y * pow(max(1.0 - k * k, 0.0), 0.75) * (1.0 + 0.18 * (noise(vec2(k * 0.16, vHow.y)).r - 0.5));
  back += vMore.z * vBox.w * (textureLod(uNoise, vec2(k * mix(0.45, 0.13, step(0.4, vMore.z)) + vHow.y, 0.2), 2.0 * step(0.4, vMore.z)).r - 0.5 + step(0.4, vMore.z) * 0.7 * (0.5 - abs(2.0 * textureLod(uNoise, vec2(k * 0.20, vHow.y + 0.6), 3.0).g - 1.0))); back *= mix(1.0, smoothstep(1.0, 0.80, abs(k)), step(0.4, vMore.z)); float d = min((back - q.y) * 0.8, (1.0 - abs(k)) * vBox.z); vec2 p = vec2(q.x - vA.x, q.y - vA.y * 1.08);
  float chim = vB.w > 0.0 ? min(max(vA.w * 0.42, 1.0) - abs(q.x - vB.z), min(vB.w - q.y, q.y - vBox.w * 0.3)) : -99.0;
  float a = max(cov(d), cov(chim)), up_ = 0.42 * smoothstep(vBox.w * 0.42, 0.0, d) + 0.10 * noise(q * 0.003 + vHow.y).r; up_ *= smoothstep(-0.04, 0.16, q.y / vBox.w);
  // (An orc's is only broken into it: a crooked gap, no two alike, and nothing round it.)
  float wild = step(1e3, vA.z), k1 = vHow.y * 40.0; vec2 g = vec2(p.x / vA.y, (p.y - vA.y * 0.55) / vA.y);
  g += 0.26 * sin(g.yx * vec2(2.3, 2.9) + k1) + 0.11 * sin(g.yx * vec2(6.1, 5.3) + k1 * 1.7) + 0.05 * sin(g.yx * vec2(14.0, 11.0) + k1 * 2.3);
  float gap = 1.0 - max(abs(g.x) * (0.80 + 0.7 * fract(k1)) + 0.45 * max(g.y, 0.0), abs(g.y) * (1.05 - 0.45 * fract(k1)));
  float door = mix(vA.y - length(p), gap * vA.y * 0.7, wild), rim = (smoothstep(-0.7, 0.7, door + vA.y * 0.20) - smoothstep(-0.7, 0.7, door)) * (1.0 - wild);
  up_ = mix(up_, 0.5, rim * 0.7 * a) * (1.0 - 0.9 * smoothstep(-0.7, 0.7, door)); float lamp = 0.0;
  for (int i = 0; i < 2; i++) {
    vec2 f = vec2(q.x - vA.x - vA.z * (i == 0 ? 1.0 : -1.35), q.y - vA.y * 1.30); float r = length(f), in_ = smoothstep(-0.7, 0.7, vA.w - r), on = i == 0 ? step(0.3, vB.y) : step(0.8, vB.y);
    float bar = 1.0 - 0.6 * smoothstep(0.9, 0.3, min(abs(f.x), abs(f.y))) * smoothstep(3.0, 5.0, vA.w);
    up_ = mix(up_, 0.18, in_); lamp += on * (in_ * bar * 0.85 + 0.20 * exp(-r * r / (vA.w * vA.w * 4.5)));
  }
  lamp += vB.x * mix(0.7 * smoothstep(0.8, 0.0, length(p - vec2(0.0, vA.y * 0.40)) - vA.y * 0.16), 0.5 * smoothstep(0.0, vA.y * 0.6, door) * smoothstep(vA.y * 1.8, -vA.y * 0.5, p.y), wild);
  return vec3(a, up_, lamp * cov(d));
}
// The crags of a range at X (parts of the window's height): sharp ones, on three scales.
float crags(float X) {
  float a = 1.0 - abs(2.0 * noise(vec2(X * 0.36, vHow.y)).r - 1.0), b = 1.0 - abs(2.0 * noise(vec2(X * 1.10, vHow.y + 0.37)).g - 1.0), c = 1.0 - abs(2.0 * noise(vec2(X * 3.4, vHow.y + 0.7)).r - 1.0);
  return (a - 0.6) * 0.55 + (b - 0.6) * 0.42 + (c - 0.6) * 0.15;
}
// How high its crest stands at x (-1 to 1 over its box), part of its height: the summit, a shoulder to each side, crags.
float crest(float x) {
  float s = x - vA.w, t = abs(s) / (s < 0.0 ? 1.0 + vA.w : 1.0 - vA.w), sh = s < 0.0 ? vB.x : vB.y;
  float h = (1.0 - sh) * exp(-(sqrt(t * t + 0.0009) - 0.03) * 4.6) + sh * (1.0 - 0.40 * t) * (1.0 - smoothstep(0.50, 1.0, t));
  return h + vA.x * crags(x * vBox.z / uSize.y) * h * (0.35 + 0.65 * smoothstep(0.0, 0.16, t));
}
vec3 peak() {
  // A range. vA: how craggy, how far down the snow lies (part of its height), which side has the light (-1, 1), where its summit is; vB: its shoulders' height, left and right.
  float x = q.x / vBox.z, y = q.y / vBox.w, top = crest(x), deep = max(top - y, 0.0), wide = vBox.z / uSize.y;
  float d = (top - y) * vBox.w * 0.70;
  // From every crag a spur comes down, away from the summit: light on the one side of it and shade on the other.
  float s = x - vA.w, fall = deep * vBox.w / uSize.y;
  // (Steep under the crest, flatter further down; they wind a little.)
  float X = x * wide - clamp(s * 7.0, -1.0, 1.0) * (0.50 * fall + 1.0 * fall * fall) + (noise(vec2(x * 1.6, y * 1.1 + vHow.y)).g - 0.5) * 0.16 * fall;
  float lit = 0.46 - vA.z * ((crags(X + 0.022) - crags(X - 0.022)) * 2.6 + (crags(X * 1.7 + 0.31) - crags(X * 1.7 + 0.29)) * 2.2 + 0.16 * clamp((s + (noise(vec2(y * 0.7, vHow.y + 0.5)).r - 0.5) * 0.35 * deep) * 14.0, -1.0, 1.0));
  lit = smoothstep(0.08, 0.92, lit) * smoothstep(0.75, 0.10, deep);
  float line = vA.y * (0.30 + 1.3 * noise(vec2(X * 1.3, vHow.y + 0.2)).r) * smoothstep(0.42, 0.95, top), snow = vA.y > 0.0 ? smoothstep(0.12, -0.10, deep - line - 0.10 * (lit - 0.5)) * smoothstep(0.02, 0.16, line) : 0.0;
  return vec3(cov(d), mix(0.11 * lit, 0.16 + 0.44 * lit, snow), 0.0);
}
vec3 tuft() {
  // Grass: some blades from one root. vA: how far apart, how they lean, half a blade's width.
  float d = -99.0;
  for (int i = 0; i < 9; i++) {
    vec2 h = hash2(vec2(float(i) + 0.5, vHow.y * 61.0)); float len = vBox.w * (0.45 + 0.55 * h.y), t = q.y / len; if (t > 1.0) continue;
    float x = q.x - (h.x - 0.5) * vA.x - (vA.y + (h.x - 0.5) * 0.7) * len * t * t; d = max(d, vA.z * sqrt(1.0 - max(t, 0.0)) - abs(x));
  }
  return vec3(cov(d), 0.20 * sat(q.y / vBox.w), 0.0);
}
// How far from a bough that goes from a by v and bends down by sag; x: how far, y: how far along it.
vec2 limb(vec2 p, vec2 v, float sag) {
  float t = sat(dot(p, v) / dot(v, v)); vec2 at = v * t + vec2(0.0, sag * t * (1.0 - t) * 4.0); return vec2(length(p - at), t);
}
vec3 tree() {
  // An old broad tree: a trunk that parts, boughs out to every side, leaves in clouds at their ends, with the sky between them. vA: how high the trunk parts (part of its height), how dense it is.
  float H = vBox.w, W = vBox.z, seed = vHow.y, fork = H * vA.x, d = -99.0, leaf = -99.0, up_ = 0.10;
  vec2 v = q + (vec2(noise(q / H * 0.42 + seed).r, noise(q / H * 0.42 + seed + 0.5).g) - 0.5) * H * 0.13 + (vec2(noise(q / H * 1.5 + seed).g, noise(q / H * 1.5 + seed + 0.3).r) - 0.5) * H * 0.075;
  float bend = (noise(vec2(q.y / H * 0.30, seed)).r - 0.5) * W * 0.20, w0 = W * 0.075 * (1.0 + 1.4 * exp(-q.y / (H * 0.05)) - 0.30 * sat(q.y / fork));
  if (q.y < fork * 1.1) d = min(w0 - abs(q.x - bend), fork * 1.1 - q.y);
  vec2 from = vec2(bend * step(q.y, fork), fork * 0.92);
  for (int i = 0; i < 7; i++) {
    vec2 h = hash2(vec2(float(i) + 2.0, seed * 47.0)); float an = mix(-1.32, 1.32, (float(i) + 0.25 + 0.5 * h.x) / 7.0), far = 0.66 + 0.24 * h.y;
    vec2 to = vec2(sin(an) * W * 0.86, cos(an) * (H - fork) * 0.92) * far, l = limb(q - vec2(0.0, fork * 0.90), to, H * 0.035 * (h.x - 0.2));
    d = max(d, mix(W * 0.042, W * 0.008, l.y) - l.x);
    // A smaller one out of it.
    vec2 off = vec2(to.x * 0.45 + (h.y - 0.5) * W * 0.55, abs(to.y) * 0.40 + H * 0.05); vec2 l2 = limb(q - vec2(0.0, fork * 0.90) - to * 0.45, off, 0.0); d = max(d, mix(W * 0.018, W * 0.005, l2.y) - l2.x);
    for (int k = 0; k < 2; k++) {
      vec2 c = vec2(0.0, fork * 0.90) + (k == 0 ? to : to * 0.45 + off), r = vec2(W * (0.25 + 0.10 * h.x), H * (0.115 + 0.05 * h.y)) * (k == 0 ? 1.0 : 0.82);
      float e = (1.0 - length((v - c) / r)) * r.y; if (e > leaf) leaf = e;
    }
  }
  // (Holes in them, large and small.)
  leaf -= H * 0.13 * max(noise(q / H * 0.55 + seed * 3.0).g - 0.60 + 0.12 * vA.y, 0.0) + H * 0.10 * max(noise(q / H * 1.9 + seed).r - 0.52, 0.0);
  float a = cov(leaf), above = noise((v + vec2(0.0, H * 0.03)) / H * 0.42 + seed).r - noise(v / H * 0.42 + seed).r;
  up_ = mix(up_, sat(0.10 - above * 1.1 + 0.22 * smoothstep(H * 0.05, 0.0, leaf) * sat(q.y / H * 1.6 - 0.5)), a);
  return vec3(max(a, cov(d)), up_, 0.0);
}
vec3 wall() {
  // A dry stone wall, a stretch of it: stones of every size on each other, its top uneven, here and there fallen in. vB.w: px of a window 1440 high; vA.x: where its middle is along all of it.
  float x = q.x + vA.x, row = 5.2 * vB.w, H = vBox.w * (0.62 + 0.75 * (noise(vec2(x / vB.w * 0.0016, 0.3)).r - 0.25));
  float n = floor(q.y / row), at = x / (row * 1.9) + n * 0.47 + (noise(vec2(x / vB.w * 0.004, n * 0.31)).r - 0.5) * 1.6, i = floor(at), f = at - i, h = hash(vec2(i, n + 7.0));
  float top = H + (hash(vec2(i, 3.0)) - 0.5) * row * 0.9, d = min(top - q.y, vBox.z - abs(q.x));
  float joint = smoothstep(0.0, 0.16, min(f, 1.0 - f)) * smoothstep(0.0, 0.22, min(fract(q.y / row), 1.0 - fract(q.y / row)));
  return vec3(cov(d), (0.12 + 0.16 * h) * mix(0.6, 1.0, joint) + 0.30 * smoothstep(row * 0.7, 0.0, top - q.y), 0.0);
}
vec3 reed() {
  float t = q.y / vBox.w, x = q.x - vA.x * t * t - vA.y * sin(t * 2.6);
  float w = vA.z * (t < 0.0 ? 1.0 : sqrt(max(1.0 - t, 0.0)));
  float d = w - abs(x);
  // A few carry a head.
  if (vA.w > 0.5) d = max(min(d, (0.84 - t) * vBox.w), vA.z * 1.7 * sqrt(max(1.0 - ((t - 0.905) / 0.066) * ((t - 0.905) / 0.066), 0.0)) - abs(x) - vHow.z * step(0.066, abs(t - 0.905)) * 2.0);
  return vec3(cov(d), 0.12, 0.0);
}
void main() {
  q = vAt; q.x -= vMore.x * q.y;
  int kind = int(vHow.x + 0.5); vec3 c; float y = vBox.y - q.y;
  float air = mix(vAir.x, vAir.y, smoothstep(vAir.z - vAir.w, vAir.z, y));
  if (kind == ${HILL}) {
    float X = (uSize.x - (vBox.x + q.x)) / vB.w;
    float top = (vA.w > 0.0 ? vA.x * 0.7 : vBox.w * 0.5) + vA.x * (0.5 * sin(X * 0.0021 * vA.y + vB.x) + 0.3 * sin(X * 0.0053 * vA.y + vB.y) + 0.2 * sin(X * 0.0113 * vA.y + vB.z));
    top += (noise(vec2(X * 0.0032, vB.x)).r - 0.5) * vA.z;
    // (vA.w: it runs out into a point, so far from the right edge.)
    if (vA.w > 0.0) { float e = sat((vA.w - X) / (vA.w * 0.55)); top = mix(-vHow.z * 2.0, top, e * e * (3.0 - 2.0 * e)); }
    float d = top - q.y; c = vec3(cov(d) * (vA.w > 0.0 ? cov(q.y) : 1.0), 0.20 * smoothstep(9.0, 0.0, d), 0.0);
  } else if (kind == ${HOUSE}) c = house();
  else if (kind == ${TOWER}) c = tower();
  else if (kind == ${CROWN}) c = crown();
  else if (kind == ${FIR}) c = fir();
  else if (kind == ${REED}) c = reed();
  else if (kind == ${STAKE}) c = stake();
  else if (kind == ${ARCH}) c = arch();
  else if (kind == ${MOUND}) c = mound();
  else if (kind == ${PEAK}) c = peak();
  else if (kind == ${TUFT}) c = tuft();
  else if (kind == ${TREE}) c = tree();
  else if (kind == ${WALL}) c = wall();
  // A fire on the ground, or a lamp in a tree: a light without a form.
  else if (kind == ${GLOW}) { vec2 v = vec2(q.x, q.y - vBox.w * 0.5) / (vBox.z * 0.42); float r = dot(v, v); o = vec4(0.0, 0.0, vA.x * (max(exp(-r) - 0.004, 0.0) * 0.4 + 0.8 * exp(-r * 40.0)) * (1.0 - 0.45 * air), 0.0); return; }
  else {
    // Water: it has the sky's light where one looks along it, and is dark where one looks down into it.
    float down = 1.0 - q.y / vBox.w; o = vec4(mix(vAir.x, vAir.y, pow(max(down, 0.0), 0.62)), 0.0, 1.0, 1.0) * cov(vBox.w - q.y); return;
  }
${LAID}}`;

/** The program that draws them all: a big one, so not made at the start (gl.ts `Later`). */
export const landProgram = (): Later => later('land', FRAG, VERT);

/** A form of a zone's own (zones/): its number in `Thing.kind`, from OWN on; a function of its name that gives (how much of it is here, how much it looks up, a lamp). */
export interface Shape {
  kind: number;
  name: string;
  /** `vec3 name() { … }`, and what it needs, with names nobody else in the zone has. */
  glsl: string;
}
export const OWN = 32;
/** A small program of the zone's own forms, so that nobody else's is made anew for them (Direct3D's compiler takes long for the big one). */
export const shapesProgram = (zone: string, shapes: readonly Shape[]): Later => later(`land ${zone}`, `${FORM}
${shapes.map((s) => s.glsl).join('\n')}
void main() {
  q = vAt; q.x -= vMore.x * q.y;
  int kind = int(vHow.x + 0.5); vec3 c = vec3(0.0);
  float air = mix(vAir.x, vAir.y, smoothstep(vAir.z - vAir.w, vAir.z, vBox.y - q.y));
  ${shapes.map((s) => `if (kind == ${s.kind}) c = ${s.name}();`).join(' else ')}
${LAID}}`, VERT);

/** So much of a land is drawn in one picture while it is new: px, each thing by its own dearness. */
const AT_A_TIME = 0.9e6;
const DEAR: Readonly<Record<number, number>> = { [HILL]: 0.25, [WATER]: 0.1, [GLOW]: 0.3, [REED]: 0.4, [STAKE]: 0.4 };

/** A picture of some land: drawn when it is new, a part at each picture of the sky, and else as it was. When the window has another size it is drawn at once. */
export class Land {
  private quads: { q: Quads; own: boolean }[] = [];
  private had: Target | null = null;
  /** Parts not drawn yet. */
  private left = 0;
  /** How far it has come into sight since it was all there, 0 to 1. */
  seen = 0;
  /** `own`: the program of a zone's own forms; `fine`: its dots to a logical px. */
  constructor(private readonly prog: Later, private readonly name: string, private readonly top: number, private readonly make: (W: number, H: number) => Thing[], private readonly own: Later | null = null, private readonly fine = 1) {}
  /** The card's driver cannot draw it. */
  private get broken(): boolean {
    return this.prog.failed || !!this.own?.failed;
  }
  /** All of it is there, or never will be. */
  get ready(): boolean {
    return (!!this.had && !this.left) || this.broken;
  }
  /** It is not to be seen again: what it has on the card goes. (Its picture is the slot's, for the next one.) */
  free(): void {
    for (const { q } of this.quads) q.destroy();
    [this.quads, this.left, this.had] = [[], 0, null];
  }
  /** [its first y, its height], px. */
  part(H: number): [number, number] {
    return [H * this.top, H * (1 - this.top)];
  }
  step(dt: number): void {
    if (this.had && !this.left) this.seen = Math.min(1, this.seen + dt / 1.2);
  }
  /** It is not to be seen: it comes back as if new. */
  rest(): void {
    this.seen = 0;
  }
  private plan(W: number, H: number): void {
    this.free();
    let room = 0;
    let q: Quads | null = null, mine = false;
    const h = H * (1 - this.top);
    for (const o of this.make(W, H)) {
      const px = Math.min(W, 2 * o.half + 12) * Math.min(h, o.tall + 6) * (DEAR[o.kind] ?? 1);
      if (!q || room < px * 0.5 || mine !== o.kind >= OWN) this.quads.push({ q: (q = new Quads([4, 4, 4, 4, 4, 4], 64)), own: (mine = o.kind >= OWN) }), (room = AT_A_TIME);
      room -= px;
      q.push(o.x, o.y, o.half, o.tall, o.kind, o.seed, o.soft, o.mirror === 'below' ? 2 : o.mirror ? 1 : 0, o.air, o.low, o.foot, o.pool, ...(o.a ?? NONE), ...(o.b ?? NONE), ...(o.more ?? NONE));
    }
    this.left = this.quads.length;
  }
  /** Null: not all of it is there yet. `atOnce`: nobody waits for this picture. */
  picture(d: Draw, atOnce = false): Target | null {
    if (this.broken) return null;
    const prog = this.prog.get();
    if (!prog || (this.own && !this.own.get())) return null;
    const { W, H } = d.s.geom;
    const t = d.picture(`land ${this.name}`, this.fine, 1 - this.top);
    if (t === this.had && !this.left) return t;
    const back = d.to;
    const fresh = t !== this.had;
    if (fresh) this.plan(W, H), (this.had = t);
    d.into(t, fresh);
    d.blend('over');
    let used: boolean | null = null;
    do {
      const { q, own } = this.quads[this.quads.length - this.left]!;
      if (used !== own) (own ? this.own!.get()! : prog).use(d, { uPart: this.part(H) }), (used = own);
      q.draw();
      if (!--this.left) this.quads.splice(0).forEach((p) => p.q.destroy());
    } while (this.left && (atOnce || this.seen > 0));
    d.into(back);
    d.blend('over');
    return this.left ? null : t;
  }
}
const NONE = [0, 0, 0, 0] as const;

/** A few things into a small picture, whose height is the window's first `high` parts: what goes about in a land (zoned.ts). */
export function paintSmall(d: Draw, pic: Target, high: number, prog: Later, own: Later | null, things: readonly Thing[]): void {
  const q = new Quads([4, 4, 4, 4, 4, 4], 16), back = d.to;
  d.into(pic, true);
  d.blend('over');
  for (const mine of [false, true]) {
    q.clear();
    for (const o of things) if (o.kind >= OWN === mine) q.push(o.x, o.y, o.half, o.tall, o.kind, o.seed, o.soft, 0, o.air, o.low, o.foot, o.pool, ...(o.a ?? NONE), ...(o.b ?? NONE), ...(o.more ?? NONE));
    if (!q.n) continue;
    (mine ? own : prog)?.get()?.use(d, { uPart: [0, d.s.geom.H * high] });
    q.draw();
  }
  q.destroy();
  d.into(back);
  d.blend('over');
}
