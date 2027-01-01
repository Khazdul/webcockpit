// What the lands one stands in are drawn of (woods.ts, deep.ts): old trunks with their bark, boughs, roots, leaves, threads, stones,
// weed. Drawn once into a picture by draw.ts's `Land`, with its own meaning of the colours: `r` the air before a
// thing, `g` how much light it catches, `b` something of its own (leaves, threads), `a` that it is there; all times `a`.

import type { Draw } from '../../pass';
import type { Thing } from './draw';
import { type Later, Quads, type Target, later } from '../../gl';

export const GROUND = 0, TRUNK = 1, BOUGH = 2, LEAVES = 3, THREAD = 4, WEB = 5, STONE = 6, WEED = 7, GRASS = 8, CRAG = 9, BLOCK = 10, SAWN = 11, HOLE = 12, BEARD = 13;

const VERT = `
layout(location=0) in vec4 aBox;    // x, y of the foot, half its width, height (what lies along a line: x, y where it begins)
layout(location=1) in vec4 aHow;    // kind, seed, soft
layout(location=2) in vec4 aAir;    // the air at the top, at the foot; the foot's y, the mist's height
layout(location=3) in vec4 aA;
layout(location=4) in vec4 aB;
uniform vec2 uPart;
out vec2 q; out float y_; flat out vec4 vHow, vAir, vBox, vA, vB;
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1), at; float m = 3.0 + aHow.z * 2.0; int kind = int(aHow.x + 0.5);
  if (kind == ${BOUGH} || kind == ${THREAD}) {
    // Along a line: q.x how far, q.y beside it.
    float L = length(aA.xy); vec2 e = aA.xy / L, n = vec2(e.y, -e.x); float wide = aBox.z + m;
    q = vec2(mix(-m, L + m, c.x), (c.y * 2.0 - 1.0) * wide); at = aBox.xy + e * q.x + n * q.y;
  } else {
    float under = kind == ${WEB} || kind == ${LEAVES} || kind == ${BEARD} ? aBox.w : kind == ${GROUND} ? 0.0 : 20.0;
    q = vec2((c.x * 2.0 - 1.0) * (aBox.z + m), mix(-under - m, aBox.w + m, c.y)); at = vec2(aBox.x + q.x, aBox.y - q.y);
  }
  y_ = at.y; vHow = aHow; vAir = aAir; vBox = aBox; vA = aA; vB = aB;
  gl_Position = vec4(vec2(at.x / uSize.x, (at.y - uPart.x) / uPart.y) * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAG = `
uniform vec2 uPart;
in vec2 q; in float y_; flat in vec4 vHow, vAir, vBox, vA, vB;
float cov(float d) { return smoothstep(-vHow.z, vHow.z, d); }
// A trunk: half its width, how crooked, how far its foot spreads, pale and smooth or not; b: how far it leans, two turns of its bends, how calm its bark is (0: as ever, 1: one tone).
vec3 trunk() {
  float t = q.y / vBox.w, T = max(t, 0.0), seed = vHow.y, w0 = vA.x;
  float mid = vB.x * T + vA.y * (0.6 * sin(T * 5.1 + vB.y) + 0.4 * sin(T * 11.3 + vB.z) - 0.6 * sin(vB.y) - 0.4 * sin(vB.z)) * smoothstep(0.0, 0.12, T);
  float w = w0 * mix(1.0, 0.56, T) + vA.z * exp(-max(q.y, -8.0) / (w0 * mix(1.35, 3.2, vA.w)));
  if (abs(q.x - mid) > w * 1.35 + 3.0 * vHow.z) return vec3(0.0);
  float side = q.x < mid ? 0.0 : 0.5;
  // Its edge is never even: burrs, and hollows between the roots.
  w += (noise(vec2(q.y / w0 * 0.035 + seed, side + seed * 0.7)).r - 0.5) * w0 * mix(0.50, 0.10, vA.w) + (noise(vec2(q.y / w0 * 0.21, side + seed)).g - 0.5) * w0 * mix(0.12, 0.02, vA.w);
  float x = q.x - mid, u = clamp(x / w, -1.0, 1.0), d = w - abs(x), round_ = asin(u);
  float lit;
  if (vA.w < 0.5) {
    // Bark: long furrows that turn a little round it, deep and black, cracked across.
    float turn = q.y / w0 * 0.020 * (seed - 0.5), wob = (noise(vec2(round_ * 0.05 + seed, q.y / w0 * 0.05)).g - 0.5) * 0.12;
    float fur = noise(vec2(round_ * 0.27 + turn + wob * 0.7 + seed, q.y / w0 * 0.026 + seed)).b, fine = noise(vec2(round_ * 0.62 + turn * 2.0 + wob, q.y / w0 * 0.085)).b;
    float bark = smoothstep(0.58, 0.84, fur * 0.62 + fine * 0.38);
    lit = mix(0.03 + bark * (0.30 + 0.62 * smoothstep(0.15, 0.95, abs(u))), 0.27 + 0.05 * abs(u), vB.w);
  } else {
    // Smooth and pale: round, with a faint shade along it.
    float along = noise(vec2(round_ * 0.34 + seed, q.y / w0 * 0.0065 + seed * 3.0)).r * 0.65 + noise(vec2(round_ * 0.95 + seed, q.y / w0 * 0.017)).g * 0.35;
    lit = (0.40 + 0.28 * smoothstep(0.0, 0.95, abs(u))) * (0.88 + 0.24 * smoothstep(0.25, 0.75, along)) * (0.60 + 0.40 * smoothstep(0.0, 0.12, t));
  }
  return vec3(cov(d), lit, 0.0);
}
// A bough or a root: the line, half its width at both ends; b: how far it bends, how far it wanders, pale, calm as a trunk's.
vec3 bough() {
  float L = length(vA.xy), t = clamp(q.x / L, 0.0, 1.0), s = vHow.y * 6.283;
  float off = vB.x * 4.0 * t * (1.0 - t) + vB.y * (0.55 * sin(t * 6.7 + s) + 0.35 * sin(t * 15.1 + s * 2.3) - 0.55 * sin(s) - 0.35 * sin(s * 2.3)) * smoothstep(0.0, 0.2, t);
  float w = mix(vA.z, vA.w, pow(t, 0.75)); w *= 1.0 + 0.5 * (noise(vec2(q.x / max(vA.z, 1.0) * 0.045, vHow.y)).r - 0.5);
  float d = min(w - abs(q.y - off), min(q.x + 1.0, L - q.x + w * 0.5)), up = (q.y - off) / max(w, 0.5);
  float bark = noise(vec2(q.x / max(vA.z, 2.0) * 0.030 + vHow.y, up * 0.09 + vHow.y * 3.0)).b;
  return vec3(cov(d), mix(mix(0.08 + 0.55 * smoothstep(0.55, 0.85, bark) * smoothstep(3.0, 9.0, vA.z), 0.22, vB.w), 0.62, vB.z) * (0.6 + 0.4 * sat(vA.x < 0.0 ? -up : up)) + 0.10, 0.0);
}
// Leaves, one by one: how large, how many; they thin out towards the edge, in clumps.
vec3 leaves() {
  float a = 0.0, lit = 0.0; vec2 r = q / vec2(vBox.z, vBox.w); float seed = vHow.y;
  for (int k = 0; k < 2; k++) {
    float c = vA.x * (1.0 - 0.17 * float(k)); vec2 g = (q + float(k) * vec2(3.7, 5.9)) / c, id = floor(g);
    for (int j = 0; j < 4; j++) {
      vec2 i = id + vec2(j & 1, j >> 1) - step(fract(g), vec2(0.5)), h = hash2(i + seed * 91.0 + float(k) * 17.0), h2 = hash2(i.yx + seed * 37.0 + float(k) * 5.0);
      vec2 at = (i + 0.5 + (h - 0.5) * 0.9) * c - float(k) * vec2(3.7, 5.9), rr = at / vec2(vBox.z, vBox.w);
      // (Fullest a little under the twig it hangs from, and thinner downwards.)
      rr.y -= 0.25; rr.y *= rr.y > 0.0 ? 1.5 : 0.85; if (h2.x > vA.y * 1.7 * exp(-dot(rr, rr) * 3.0)) continue;
      if (h2.x > vA.y * 1.7 * exp(-dot(rr, rr) * 3.0) * smoothstep(0.32, 0.62, noise(at / vBox.z * vec2(0.24, 0.13) + seed).r)) continue;
      float an = 1.571 + (h2.y - 0.5) * 1.7; vec2 v = q - at; v = vec2(v.x * cos(an) + v.y * sin(an), v.y * cos(an) - v.x * sin(an)) / c;
      float len = v.x / 0.52, d = (0.20 * (1.0 - len * len) - abs(v.y)) * c; float here = cov(d);
      if (here > a) { a = here; lit = 0.35 + 0.65 * h.x; }
    }
  }
  return vec3(a, lit, a);
}
// Lichen that hangs from a bough as a beard: many soft threads side by side, each as long as it will. (x, y: where it is fastened, its middle.) a: how dense; how light; how its bough goes there (px down for each to the right).
vec3 beard() {
  float seed = vHow.y, u = uSize.y / 1440.0, k = q.x / vBox.z, down = -(q.y + vA.z * q.x) / vBox.w; if (abs(k) > 1.0 || down < -0.05 || down > 1.0) return vec3(0.0);
  float x = (q.x / u + (noise(vec2(q.y / u * 0.0007 + seed, seed)).r - 0.5) * 26.0 * down) / 2.6;
  float long_ = sqrt(1.0 - k * k) * (0.30 + 0.70 * smoothstep(0.28, 0.72, noise(vec2(x * 0.026 + seed, 0.3)).r)), t = max(down, 0.0) / max(long_, 0.05); if (t > 1.0) return vec3(0.0);
  float hair = noise(vec2(x * 0.050 + seed * 3.0, q.y / u * 0.0007 + seed)).b * 0.55 + noise(vec2(x * 0.125 + seed, q.y / u * 0.0018)).g * 0.45, thr = 0.24 + 0.34 * pow(t, 0.8);
  return vec3(smoothstep(thr, thr + 0.16, hair) * smoothstep(1.0, 0.72, t) * smoothstep(-0.05, 0.02, down) * vA.x, vA.y * (0.72 + 1.0 * (hair - 0.40) + 0.10 * t), 1.0);
}
// One thread, that hangs a little.
float thread() { float L = length(vA.xy), t = q.x / L; float d = 0.42 - abs(q.y - vA.z * 4.0 * t * (1.0 - t)); return smoothstep(-0.75, 0.55, d) * step(0.0, t) * step(t, 1.0) * vA.w; }
// A wheel of threads, old: some of it is torn.
float web() {
  float R = vBox.z, r = length(q) / R, an = atan(q.y, q.x) / 6.2832 + 0.5; if (r > 1.0) return 0.0;
  float n = 15.0, s = an * n + 0.55 * sin(an * 18.85 + vHow.y * 9.0), slope = n + 10.4 * cos(an * 18.85 + vHow.y * 9.0), i = floor(s), f = s - i;
  float away = min(f, 1.0 - f) / slope * 6.2832 * r * R, ray = smoothstep(0.95, 0.15, away);
  // (Between two rays each round hangs inwards.)
  float turn = (r + 0.050 * sin(f * 3.1416) * r) * R / vA.x + an, ring = abs(fract(turn) - 0.5) * 2.0; ring = smoothstep(1.0 - 1.7 / vA.x, 1.0, ring) * smoothstep(0.10, 0.16, r) * smoothstep(0.93, 0.88, r);
  float torn = smoothstep(0.36, 0.50, noise(q / R * 0.16 + vHow.y).r);
  return max(ray * 0.75 * smoothstep(1.0, 0.94, r), ring * torn) * vA.w;
}
vec3 stone() {
  float x = q.x / vBox.z, seed = vHow.y, ax = abs(x);
  float top = vBox.w * sqrt(max(1.0 - pow(ax, 2.3), 0.0)) * (0.86 + 0.20 * sin(x * 2.6 + seed * 6.0)) + (noise(vec2(x * 0.22 + seed, seed)).r - 0.5) * vBox.w * 0.42 * (1.0 - ax);
  float d = (top - q.y) * 0.75, n = noise(vec2(x * 0.30 + seed, q.y / vBox.z * 0.30)).r;
  return vec3(cov(min(d, (1.0 - ax) * vBox.z)), smoothstep(vBox.w * 0.62, 0.0, d) * (0.35 + 0.9 * n), 0.0);
}
// A wall of rock that goes up to the right in steps, flat, in one tone; only its deep cracks are seen. a: how many steps; how pale.
vec3 crag() {
  float seed = vHow.y, k = (1.0 - q.x / vBox.z) * 0.5, s = k * vA.x + (noise(vec2(k * 0.5 + seed, seed)).r - 0.5) * 1.6, i = floor(s), f = s - i, a = hash(vec2(i, seed * 31.0)), b = hash(vec2(i + 1.0, seed * 31.0));
  // (Each ledge a little aslant, and down from it a steep face, never the same way.)
  float at = 0.50 + 0.30 * a, h0 = 1.0 - (i + 0.95 * a - 0.4) / vA.x, h1 = 1.0 - (i + 1.0 + 0.95 * b - 0.4) / vA.x; h0 = mix(h0, h0 - 0.10 / vA.x, f / at);
  float top = vBox.w * (0.94 * mix(h0, h1, smoothstep(0.0, 1.0, (f - at) / (1.0 - at))) + 0.090 * (noise(vec2(q.x / uSize.y * 1.1, seed)).r - 0.5) + 0.034 * (noise(vec2(q.x / uSize.y * 4.0, seed)).g - 0.5)) * smoothstep(1.02, 0.74, k);
  float d = min((top - q.y) * 0.6, (1.0 - k) * 2.0 * vBox.z), wob = (noise(vec2(q.y / uSize.y * 0.8, seed)).r - 0.5) * 0.10, t = s * 1.5 + wob * vA.x, n = floor(t), c = abs(t - n - 0.2 - 0.6 * hash(vec2(n, seed * 71.0))) / 1.5 / vA.x * 2.0 * vBox.z + 99.0 * step(hash(vec2(n, seed * 13.0)), 0.35);
  float down = top - q.y, crack = smoothstep(vBox.w * 0.007 + 1.5, 0.0, c) * smoothstep(0.38, 0.62, noise(vec2(q.y / uSize.y * 0.9, n * 0.37 + seed)).g);
  float bed = noise(vec2(q.x / uSize.y * 0.35 + seed, (q.y + q.x * 0.16) / uSize.y * 2.6)).b;
  return vec3(cov(d), (vA.z + 0.30 * (bed - 0.5)) * (1.0 - 0.85 * crack), 0.0);
}
// A block fallen from it: straight sides, corners a little worn, half in the earth. a: how pale.
vec3 block() {
  float s = vHow.y, x = q.x / vBox.z, w = vBox.z, h = vBox.w, l = 0.55 + 0.35 * s, d = -99.0; vec2 p = q + (vec2(noise(q / w * 0.35 + s).r, noise(q / w * 0.35 + s + 0.4).g) - 0.5) * w * 0.12;
  float lid = h * (0.92 - 0.16 * s) + p.x * (s - 0.5) * 1.0, left = (p.x + w * 0.86) - p.y * (0.20 + 0.5 * s), right = (w * 0.86 - p.x) - p.y * (0.75 - 0.5 * s);
  d = min(min(lid - p.y, (h * (1.25 + 0.2 * s) - p.y) * 0.8 - p.x * 0.45), min(left, right) * 0.85);
  float c = abs(p.x + w * (0.30 - 0.6 * s) + p.y * 0.25 + (noise(vec2(p.y / w * 0.4, s)).g - 0.5) * w * 0.2), crack = smoothstep(w * 0.022 + 1.0, 0.0, c) * smoothstep(0.0, h * 0.5, p.y);
  return vec3(cov(d), (vA.x + 0.25 * (noise(q / w * vec2(0.10, 0.30) + s).b - 0.5)) * (1.0 - 0.8 * crack), 0.0);
}
// A cleft in a rock that one can go into: black, wide at its foot, closing upwards in the crack that made it. a: how far its top is to the side, px.
vec3 hole() {
  float s = vHow.y, t = clamp(q.y / vBox.w, 0.0, 1.0), side = q.x < vA.x * t ? 0.0 : 0.5;
  float w = vBox.z * (0.94 * (1.0 - pow(t, 2.6)) + 0.06 * (1.0 - t)) * (1.0 + 0.8 * (noise(vec2(t * 0.17 + s, s + side)).r - 0.5)), d = min(w - abs(q.x - vA.x * t * t), (vBox.w - q.y) * 0.5);
  return vec3(cov(d), 0.0, 0.0);
}
// A ribbon of weed: how far it leans, how far it waves, half its width.
vec3 weed() {
  float t = q.y / vBox.w, T = sat(t), mid = vA.x * T * T + vA.y * sin(T * vA.w + vB.x) * T;
  float w = vA.z * (0.35 + 0.65 * smoothstep(0.0, 0.35, T)) * sqrt(sat((1.0 - t) * 2.4)) * (1.0 + 0.12 * sin(t * vBox.w / vA.z * 0.5 + vHow.y * 20.0));
  float d = w - abs(q.x - mid); return vec3(cov(d) * step(t, 1.0), 0.20 + 0.5 * T * smoothstep(0.0, 1.0, abs(q.x - mid) / max(w, 0.5)), T);
}
// A little heap of earth with grass on it. a: how high the earth is, how broad a blade, how green.
vec3 grass() {
  float ax = min(abs(q.x) / vBox.z, 1.0), env = 1.0 - ax * ax, earth = vA.x * env * env - 6.0 * ax, by = q.y - earth, d = -by, lit = 0.09;
  for (int k = 0; k < 2; k++) for (int j = -2; j <= 2; j++) {
    float c = vA.y * (1.5 + 0.8 * float(k)), id = floor(q.x / c) + float(j); vec2 h = hash2(vec2(id, vHow.y * 97.0 + float(k) * 13.0));
    float tall = (vBox.w - vA.x) * (0.30 + 0.70 * h.y) * smoothstep(0.0, 0.55, env), t = clamp(by / max(tall, 1.0), 0.0, 1.0);
    float b = min(vA.y * 0.5 * (1.0 - t) - abs(q.x - (id + 0.2 + 0.6 * h.x) * c - (fract(h.x * 7.3) - 0.5) * 0.9 * tall * t * t), tall - by);
    if (b > d) { d = b; lit = 0.12 + 0.30 * t * h.y; }
  }
  // (Downwards it goes over into the ground it lies on, without an edge.)
  return vec3(cov(d) * smoothstep(-16.0, 0.0, by + 8.0 * (1.0 - ax)) * smoothstep(0.0, 0.35, env), lit, vA.z);
}
// The end of a log that is sawn off, seen a little from the side: pale wood, its rings, a rim of bark. a: how pale.
vec3 sawn() {
  vec2 p = vec2(q.x / vBox.z, q.y / vBox.w * 2.0 - 1.0); float r = length(p) * (1.0 + 0.10 * (noise(vec2(atan(p.y, p.x) * 0.10 + vHow.y, vHow.y)).r - 0.5)), d = (1.0 - r) * min(vBox.z, vBox.w * 0.5), core = length(p - vec2(0.10, 0.06));
  return vec3(cov(d), mix(0.10, vA.x * (0.88 + 0.12 * cos(core * 26.0)) * (1.0 - 0.25 * smoothstep(0.12, 0.0, core)), smoothstep(0.93, 0.84, r)), 0.0);
}
void main() {
  int kind = int(vHow.x + 0.5); vec3 c;
  float air = mix(vAir.x, vAir.y, smoothstep(vAir.z - vAir.w, vAir.z, y_));
  if (kind == ${THREAD} || kind == ${WEB}) { o = vec4(0.0, 0.0, kind == ${WEB} ? web() : thread(), 0.0); return; }
  if (kind == ${GROUND}) {
    float X = (uSize.x - (vBox.x + q.x)) / vB.w;
    float top = vBox.w * 0.5 + vA.x * (0.5 * sin(X * 0.0021 * vA.y + vB.x) + 0.3 * sin(X * 0.0053 * vA.y + vB.y) + 0.2 * sin(X * 0.0113 * vA.y + vB.z)) + (noise(vec2(X * 0.0045, vB.x)).r - 0.5) * vA.z;
    float d = top - q.y; c = vec3(cov(d), 0.24 * smoothstep(26.0, 0.0, d) * (0.3 + noise(vec2(X * 0.004, y_ * 0.02)).r), vA.w);
  } else if (kind == ${TRUNK}) c = trunk();
  else if (kind == ${BOUGH}) c = bough();
  else if (kind == ${LEAVES}) c = leaves();
  else if (kind == ${STONE}) c = stone();
  else if (kind == ${GRASS}) c = grass();
  else if (kind == ${CRAG}) c = crag();
  else if (kind == ${BLOCK}) c = block();
  else if (kind == ${SAWN}) c = sawn();
  else if (kind == ${HOLE}) c = hole();
  else if (kind == ${BEARD}) c = beard();
  else c = weed();
  o = vec4(air * c.x, c.y * c.x, c.z * c.x, c.x);
}`;
export const grownProgram = (): Later => later('grown', FRAG, VERT);

/** What the card takes for a px of each kind, against a trunk's; and so much of a land is drawn in one picture while it is new. */
const DEAR: Readonly<Record<number, number>> = { [GROUND]: 0.4, [TRUNK]: 1, [BOUGH]: 0.7, [LEAVES]: 1.6, [THREAD]: 0.2, [WEB]: 0.6, [STONE]: 0.6, [WEED]: 0.5, [GRASS]: 0.9, [CRAG]: 0.5, [BLOCK]: 0.5, [SAWN]: 0.4, [HOLE]: 0.4, [BEARD]: 0.5 };
const AT_A_TIME = 1.4e6;
/** So much of a land is there at once only when nobody walked into it. */
export const WALKED = 0.5;

/** Says what stands in a land, in the order it is drawn: a depth at a time, so that no picture waits for it. */
export type Maker = (o: Grown) => Generator<void, void>;

/** A picture of such a land, as draw.ts's `Land`, with its own reckoning of what is dear: when it is new a part is thought out and drawn at each picture of the sky. */
export class Stand {
  private quads: Quads | null = null;
  private had: Target | null = null;
  /** What is being drawn: how far it is thought out, how much of that is drawn. */
  private work: { land: Grown; more: Generator<void, void>; done: boolean; at: number } | null = null;
  /** How far it has come into sight since it was all there, 0 to 1. */
  seen = 0;
  constructor(private readonly prog: Later, private readonly name: string, private readonly top: number, private readonly make: Maker) {}
  /** All of it is there, or never will be: the card's driver cannot draw it. */
  get ready(): boolean {
    return (!!this.had && !this.work) || this.prog.failed;
  }
  /** It is not to be seen again: what it has on the card goes. (Its picture is the slot's, for the next one.) */
  free(): void {
    this.quads?.destroy();
    this.quads = this.had = this.work = null;
  }
  /** It is being drawn. */
  get making(): boolean {
    return !!this.work;
  }
  /** [its first y, its height], px. */
  part(H: number): [number, number] {
    return [H * this.top, H * (1 - this.top)];
  }
  step(dt: number): void {
    if (this.had && !this.work) this.seen = Math.min(1, this.seen + dt / 0.45);
  }
  /** Null: not all of it is there yet. `atOnce`: nobody waits for this picture. */
  picture(d: Draw, atOnce: boolean): Target | null {
    if (this.prog.failed) return null;
    const prog = this.prog.get();
    if (!prog) return null;
    const { W, H } = d.s.geom;
    const t = d.picture(`land ${this.name}`, 1, 1 - this.top);
    if (t === this.had && !this.work) return t;
    const back = d.to;
    const fresh = t !== this.had;
    if (fresh) {
      const land = new Grown(W, H);
      this.work = { land, more: this.make(land), done: false, at: 0 };
      this.had = t;
    }
    d.into(t, fresh);
    d.blend('over');
    prog.use(d, { uPart: this.part(H) });
    do this.next(W, H);
    while (this.work && (atOnce || this.seen > 0));
    d.into(back);
    d.blend('over');
    return this.work ? null : t;
  }
  private next(W: number, H: number): void {
    const w = this.work!, q = (this.quads ??= new Quads([4, 4, 4, 4, 4], 256)), all = w.land.things;
    if (!w.done && w.at >= all.length) w.done = !!w.more.next().done;
    q.clear();
    for (let room = AT_A_TIME; w.at < all.length && q.n < 256; w.at++) {
      const o = all[w.at]!, a = o.a!, line = o.kind === BOUGH || o.kind === THREAD;
      const px = (line ? 2 * (o.half + 4) * Math.hypot(a[0], a[1]) : Math.min(W, 2 * o.half + 8) * Math.min(H * (1 - this.top), o.tall * (o.kind === LEAVES || o.kind === WEB || o.kind === BEARD ? 2 : 1) + 24)) * DEAR[o.kind]!;
      if (q.n && room < px * 0.5) break;
      room -= px;
      q.push(o.x, o.y, o.half, o.tall, o.kind, o.seed, o.soft, 0, o.air, o.low, o.foot, o.pool, ...a, ...o.b!);
    }
    if (q.n) q.draw();
    if (!w.done && w.at >= all.length) w.done = !!w.more.next().done;
    if (w.done && w.at >= all.length) this.work = null;
  }
}

/** Always the same numbers for a seed. */
export const dice = (seed: number): (() => number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** How far off something is: the air before it high up and at its foot, where that is, how high the mist stands there, how soft it is (px of a window 1440 high). */
export interface Off { air: number; low: number; foot: number; pool: number; soft: number }

type Turns = readonly [number, number, number];

/** Builds a land. All in px of a window 1440 high, from its right edge and its top. */
export class Grown {
  readonly things: Thing[] = [];
  readonly u: number;
  constructor(readonly W: number, readonly H: number) {
    this.u = H / 1440;
  }
  get wide(): number {
    return this.W / this.u;
  }
  put(o: Off, kind: number, X: number, y: number, half: number, tall: number, seed: number, a: readonly number[] = [], b: readonly number[] = []): void {
    const u = this.u;
    this.things.push({ kind, x: this.W - X * u, y: y * u, half: half * u, tall: tall * u, seed, soft: Math.max(0.6, o.soft * u), air: o.air, low: o.low, foot: o.foot * u, pool: o.pool * u, a: [a[0] ?? 0, a[1] ?? 0, a[2] ?? 0, a[3] ?? 0], b: [b[0] ?? 0, b[1] ?? 0, b[2] ?? 0, b[3] ?? 0] });
  }
  /** What `f` draws goes behind the last `n` things: a bough comes out of its trunk, not off it. */
  behind(n: number, f: () => void): void {
    const from = this.things.length;
    f();
    this.things.splice(from - n, 0, ...this.things.splice(from));
  }
  /** Where a line of ground lies: `rise` px, `waves`. */
  line(base: number, rise: number, waves: number, turns: Turns): (X: number) => number {
    return (X) => base - rise * (0.5 * Math.sin(X * 0.0021 * waves + turns[0]) + 0.3 * Math.sin(X * 0.0053 * waves + turns[1]) + 0.2 * Math.sin(X * 0.0113 * waves + turns[2]));
  }
  /** The ground there, `rough` px. It is drawn after what stands on it, so that every foot, root and stalk goes down into it; and grass after that. */
  ground(o: Off, base: number, rise: number, waves: number, rough: number, turns: Turns, green = 0): void {
    const { u } = this, deep = 1440 - base + rise + 40;
    this.put(o, GROUND, this.wide / 2, base + deep, this.wide / 2, deep * 2, 0, [rise * u, waves, rough * u, green], [...turns, u]);
  }
  /** A line from (X, y), `dx` to the right and `dy` down; gives where it is and which way it goes at a part of it. */
  bough(o: Off, X: number, y: number, dx: number, dy: number, w0: number, w1: number, bend: number, wander: number, seed: number, pale = 0, calm = 0): (t: number) => [number, number] {
    const { u } = this, L = Math.hypot(dx, dy), s = seed * 6.283;
    this.put(o, BOUGH, X, y, Math.abs(bend) + Math.abs(wander) * 1.8 + w0 * 1.3, 0, seed, [dx * u, dy * u, w0 * u, w1 * u], [bend * u, wander * u, pale, calm]);
    return (t) => {
      const k = Math.min(1, t / 0.2), off = bend * 4 * t * (1 - t) + wander * (0.55 * Math.sin(t * 6.7 + s) + 0.35 * Math.sin(t * 15.1 + s * 2.3) - 0.55 * Math.sin(s) - 0.35 * Math.sin(s * 2.3)) * k * k * (3 - 2 * k);
      return [X - (dx * t + (dy / L) * off), y + dy * t - (dx / L) * off];
    };
  }
  /** A trunk; gives where its middle is, and half its width, at a part of its height. */
  trunk(o: Off, X: number, y: number, tall: number, w: number, crook: number, spread: number, pale: number, lean: number, r: () => number, calm = 0): (t: number) => [number, number, number] {
    const { u } = this, [p, q, seed] = [r() * 6.28, r() * 6.28, r()];
    this.put(o, TRUNK, X, y, w * 1.6 + spread + crook * 2 + Math.abs(lean), tall, seed, [w * u, crook * u, spread * u, pale], [lean * u, p, q, calm]);
    return (t) => {
      const k = Math.min(1, t / 0.12);
      return [X - (lean * t + crook * (0.6 * Math.sin(t * 5.1 + p) + 0.4 * Math.sin(t * 11.3 + q) - 0.6 * Math.sin(p) - 0.4 * Math.sin(q)) * k * k * (3 - 2 * k)), y - tall * t, w * (1 - 0.44 * t)];
    };
  }
}
