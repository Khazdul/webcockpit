// A bird as the card draws it: two wings, each bent in an arc from the
// shoulder over the wrist to the tip (the wrist folds on the way up, the hand
// comes after the arm, its feathers spread like fingers), a body and a tail,
// in space, seen from where one stands and filled with an even edge at any
// size. Each kind has its own feathers. One quad a bird (passes/birds.ts).

import { type Later, Quads, later } from '../gl';
import { type Bird, type Kind, SHAPES, type Shape, type Species, unit } from './flocks';
import type { SkyState } from '../state';

/**
 * In half spans, six places along a wing from the shoulder to where the hand ends (the third is the wrist): x how far out, lead how far
 * forward, chord how deep the wing is there. pose: how high the arm and the hand are held in a glide, how far one sees it from below
 * (more than the sky's own view gives: edge on, a bird is a line), how thick the wing is. finger: how long the longest feather at the tip is,
 * how far they spread forward and back, half their width; 0: the wing ends as it is. body: the head's place, the tail root's, half its
 * width, the neck's half width; tail: length, half width, fork, the head's radius; beak: its length.
 */
interface Form { x: readonly number[]; lead: readonly number[]; chord: readonly number[]; pose: readonly number[]; finger: readonly number[]; body: readonly number[]; tail: readonly number[]; beak: number }
const FORMS: Readonly<Record<Shape, Form>> = {
  goose: { x: [0, 0.2, 0.42, 0.64, 0.84, 1], lead: [0, 0.07, 0.11, 0.05, -0.05, -0.17], chord: [0.3, 0.29, 0.27, 0.21, 0.13, 0.03], pose: [0.1, -0.02, 0.2, 0.016], finger: [0, 0, 0, 0], body: [0.6, -0.36, 0.088, 0.03], tail: [0.14, 0.085, -0.15, 0.042], beak: 0.07 },
  crow: { x: [0, 0.19, 0.4, 0.54, 0.66, 0.74], lead: [0, 0.07, 0.12, 0.11, 0.07, 0.02], chord: [0.29, 0.3, 0.31, 0.28, 0.22, 0.13], pose: [0.14, 0.16, 0.22, 0.016], finger: [0.29, 0, -0.8, 0.019], body: [0.36, -0.3, 0.068, 0.048], tail: [0.3, 0.105, -0.2, 0.05], beak: 0.09 },
  gull: { x: [0, 0.2, 0.41, 0.62, 0.83, 1], lead: [0, 0.09, 0.155, 0.10, -0.03, -0.19], chord: [0.25, 0.225, 0.2, 0.165, 0.1, 0.012], pose: [0.27, -0.13, 0.44, 0.013], finger: [0, 0, 0, 0], body: [0.29, -0.26, 0.068, 0.042], tail: [0.17, 0.1, -0.1, 0.045], beak: 0.07 },
  swallow: { x: [0, 0.15, 0.31, 0.55, 0.8, 1], lead: [0, 0.1, 0.13, 0.02, -0.18, -0.4], chord: [0.26, 0.24, 0.21, 0.16, 0.09, 0.012], pose: [0.08, -0.1, 0.25, 0.016], finger: [0, 0, 0, 0], body: [0.27, -0.24, 0.085, 0.07], tail: [0.44, 0.13, 0.75, 0.072], beak: 0.04 },
  eagle: { x: [0, 0.2, 0.42, 0.55, 0.65, 0.72], lead: [0, 0.055, 0.1, 0.1, 0.07, 0.03], chord: [0.31, 0.345, 0.37, 0.35, 0.29, 0.21], pose: [0.12, 0.2, 0.5, 0.015], finger: [0.31, 0.04, -0.8, 0.02], body: [0.27, -0.22, 0.072, 0.05], tail: [0.27, 0.135, -0.13, 0.043], beak: 0.06 },
  songbird: { x: [0, 0.18, 0.38, 0.6, 0.82, 1], lead: [0, 0.08, 0.13, 0.08, -0.05, -0.2], chord: [0.31, 0.32, 0.31, 0.25, 0.15, 0.03], pose: [0.12, 0.02, 0.22, 0.02], finger: [0, 0, 0, 0], body: [0.4, -0.38, 0.098, 0.075], tail: [0.32, 0.085, 0.12, 0.078], beak: 0.08 },
  bat: { x: [0, 0.2, 0.4, 0.62, 0.84, 1], lead: [0.02, 0.1, 0.24, 0.23, 0.13, -0.04], chord: [0.4, 0.42, 0.56, 0.47, 0.3, 0.02], pose: [0.14, -0.06, 0.3, 0.012], finger: [0, 0, 0, 0], body: [0.17, -0.18, 0.08, 0.07], tail: [0.1, 0.05, 0.2, 0.07], beak: 0.03 },
  owl: { x: [0, 0.2, 0.42, 0.66, 0.88, 1], lead: [0, 0.05, 0.08, 0.05, -0.04, -0.16], chord: [0.4, 0.42, 0.43, 0.39, 0.27, 0.09], pose: [0.12, 0.08, 0.3, 0.018], finger: [0, 0, 0, 0], body: [0.19, -0.22, 0.12, 0.12], tail: [0.18, 0.12, -0.15, 0.122], beak: 0.015 },
  moth: { x: [0, 0.2, 0.42, 0.66, 0.86, 0.97], lead: [0.1, 0.18, 0.27, 0.34, 0.36, 0.28], chord: [0.75, 0.86, 0.9, 0.72, 0.4, 0.14], pose: [0.2, 0.1, 0.5, 0.02], finger: [0, 0, 0, 0], body: [0.2, -0.42, 0.1, 0.09], tail: [0.05, 0.05, 0, 0.09], beak: 0.02 },
};
const N = SHAPES.length;
const list = (name: string, k: 'x' | 'lead' | 'chord'): string => `const float ${name}[${N * 6}] = float[](${SHAPES.map((s) => FORMS[s][k].map((v) => v.toFixed(3)).join(',')).join(', ')});`;
const table = (name: string, k: 'pose' | 'finger' | 'body' | 'tail'): string => `const vec4 ${name}[${N}] = vec4[](${SHAPES.map((s) => `vec4(${FORMS[s][k].map((v) => v.toFixed(3)).join(',')})`).join(', ')});`;
const is = (...s: Shape[]): string => s.map((k) => `k == ${SHAPES.indexOf(k)}`).join(' || ');

// What goes from the one shader to the other: places in px round the bird's own middle, two to a number (15 rows are all that every card has; 14 are used).
// 0 to 11: the one wing, its front and hind edge by turns; 12 to 17: its fingers' tips; 18 to 35: the other wing; 36: head, beak, breast, rump, tail left, middle, right; the last: the sun on the arm and the hand of each wing (under 0: it shines through from behind).
const SHARED = `
flat VARY uvec4 packed_[11];
flat VARY vec4 col; flat VARY vec4 how;   // how: half its span in px (under 0: the second wing is the nearer), its shape, how much each wing is seen from below
VARY vec2 q;
uniform vec4 uEye;    // the middle, the horizon, the focal length; the clouds' share of the height
vec3 sun() { return normalize(vec3((uLight.x - uEye.x) / uEye.z, max((uEye.y - uLight.y) / uEye.z, 0.02), 0.1)); }
float room(float px) { return px * 2.2 + 4.0; }`;

const VERT = `
layout(location=0) in vec4 aAt;     // where it is (m), half its span
layout(location=1) in vec4 aAhead;  // which way it flies; the beat's phase
layout(location=2) in vec4 aUp;     // which way is up for it; how much it beats
layout(location=3) in vec4 aHow;    // how far the wings go, how high they are held (more than its kind), how shut; its shape
layout(location=4) in vec4 aCol;    // its colour, how much of it is seen
uniform vec2 uHide;                 // what clouds hide: from this distance on, to this
uniform sampler2D uClouds;
${SHARED.replace(/VARY/g, 'out')}
${list('X', 'x')}
${list('LEAD', 'lead')}
${list('CHORD', 'chord')}
${table('POSE', 'pose')}
${table('FINGER', 'finger')}
${table('BODY', 'body')}
${table('TAIL', 'tail')}
const float BEAK[${N}] = float[](${SHAPES.map((s) => FORMS[s].beak.toFixed(3)).join(', ')});
vec2 eye(vec3 p) { p.z = max(p.z, 1.0); return vec2(uEye.x + uEye.z * p.x / p.z, uEye.y - uEye.z * p.y / p.z); }
vec4 lit;
vec3 C; vec2 mid; float half_;
vec2 pts[44];
void put(int i, vec3 w) { pts[i] = eye(C + half_ * w) - mid; }
void main() {
  int k = int(aHow.w + 0.5);
  vec4 pose = POSE[k], fin = FINGER[k], bd = BODY[k], tl = TAIL[k];
  C = aAt.xyz; half_ = aAt.w; mid = eye(C);
  vec3 F = normalize(aAhead.xyz), R = normalize(cross(aUp.xyz, F)), U = cross(F, R);
  // Seen from further below than it is.
  float cs = cos(pose.z), sn = sin(pose.z);
  mat3 tip = mat3(1.0, 0.0, 0.0, 0.0, cs, sn, 0.0, -sn, cs);
  F = tip * F; R = tip * R; U = tip * U;
  float ph = aAhead.w, amp = aUp.w, far = aHow.x, shut = aHow.z;
  // The arm beats, the hand comes after it and goes further; on the way up the wrist bends and the hand is drawn in, so that the wing meets less air.
  float e1 = pose.x + aHow.y + amp * far * sin(ph), e2 = pose.y + aHow.y + amp * far * 1.3 * sin(ph - 0.85);
  float up = amp * smoothstep(-0.2, 1.0, cos(ph - 0.25));
  float fold = clamp(up * 0.42 + shut, 0.0, 1.0) + 0.45 * shut, press = amp * far * cos(ph - 0.35);
  float reach = 1.0 - 0.62 * shut;
  vec3 to = normalize(C), sd = sun();
  float under[2], depth[2];
  for (int i = 0; i < 44; i++) pts[i] = vec2(0.0);
  for (int side = 0; side < 2; side++) {
    vec3 S = side == 0 ? R : -R, at = S * bd.z * 0.45 + F * 0.13 + U * bd.z * 0.35, dir = S, hind = -F, n = U, a0 = at, h0 = at - F * CHORD[k * 6], a2, h2;
    int o = side * 18;
    for (int i = 0; i < 6; i++) {
      float x = X[k * 6 + i];
      if (i > 0) {
        float m = 0.5 * (x + X[k * 6 + i - 1]), h = smoothstep(0.22, 0.62, m);
        float e = mix(e1, e2, h), yaw = mix(0.30, -0.95, h) * fold;
        vec3 out_ = S * cos(e) + U * sin(e);
        n = U * cos(e) - S * sin(e);
        dir = out_ * cos(yaw) + F * sin(yaw); hind = -F * cos(yaw) + out_ * sin(yaw);
        at += dir * (x - X[k * 6 + i - 1]) * reach;
      }
      vec3 a = at - hind * LEAD[k * 6 + i] * (1.0 - 0.7 * shut);
      // (The hind edge gives way to the air: it is behind the beat.)
      vec3 b = a + hind * CHORD[k * 6 + i] * (1.0 - 0.5 * shut) - n * press * 0.24 * (0.25 + x) * min(1.0, CHORD[k * 6 + i] * 4.0) - n * 0.10 * CHORD[k * 6 + i];
      put(o + i * 2, a); put(o + i * 2 + 1, b);
      if (i == 0) { a0 = a; h0 = b; } else if (i == 2) { a2 = a; h2 = b; }
      if (i == 5) {
        vec3 nA = normalize(cross(a2 - a0, h2 - a0)), nB = normalize(cross(a - a2, h2 - a2));
        if (dot(nA, U) < 0.0) nA = -nA;
        if (dot(nB, n) < 0.0) nB = -nB;
        // (What is seen of it: its upper side, or the one below.)
        float sA = dot(nA, to) > 0.0 ? -1.0 : 1.0, sB = dot(nB, to) > 0.0 ? -1.0 : 1.0;
        vec2 l = vec2(dot(nA, sd) * sA, dot(nB, sd) * sB);
        if (side == 0) lit.xy = l; else lit.zw = l;
        under[side] = dot(normalize(nA + nB * 0.6), to); depth[side] = at.z;
        if (fin.x > 0.0) for (int j = 0; j < 6; j++) {
          float g = float(j) / 5.0, turn = mix(fin.y, fin.z, pow(g, 1.15)) * (1.0 - 0.45 * min(fold, 1.0)) + 0.05 * sin(float(j) * 2.4);
          float len = fin.x * (0.80 + 0.62 * g * (1.0 - g) * 1.4 - 0.28 * g * g + 0.05 * sin(float(j) * 4.1 + 1.0)) * reach;
          vec3 way = dir * cos(turn) - hind * sin(turn);
          // They bend up under its weight, the foremost the most.
          float bend = (0.34 - 0.20 * g) * (1.0 - 0.4 * amp) - press * 0.5;
          put(o + 12 + j, mix(a, b, 0.06 + 0.86 * g) + (way + n * bend) * len);
        }
      }
    }
  }
  float px = half_ * uEye.z / max(C.z, 1.0);
  // (Head and tail give against the beat: the body is never quite still.)
  float nod = -0.05 * amp * far * sin(ph - 0.4);
  vec3 low = U * nod;
  put(36, F * bd.x + low * 0.3 - U * bd.z * 0.05); put(37, F * (bd.x + tl.w * 0.7 + BEAK[k]) + low * 0.3 - U * (bd.z * 0.15 + tl.w * 0.25));
  put(38, F * 0.13 + low); put(39, F * bd.y - low * 0.5);
  float spread = tl.y * (1.12 - 0.34 * amp) * (1.0 - 0.5 * shut);
  vec3 end = F * (bd.y - tl.x) - low * 1.6 - U * 0.02;
  put(40, end + R * spread); put(41, F * (bd.y - tl.x * (1.0 - tl.z)) - low * 1.6); put(42, end - R * spread);
  vec2 lo = vec2(0.0), hi = vec2(0.0);
  for (int i = 0; i < 43; i++) { lo = min(lo, pts[i]); hi = max(hi, pts[i]); }
  float most = room(px), pad = max(bd.z, max(tl.w, fin.w)) * px + 1.6;
  lo -= pad; hi += pad;
  for (int i = 0; i < 11; i++) packed_[i] = uvec4(packSnorm2x16(pts[i * 4] / most), packSnorm2x16(pts[i * 4 + 1] / most), packSnorm2x16(pts[i * 4 + 2] / most), packSnorm2x16(pts[i * 4 + 3] / most));
  uvec4 l4 = uvec4(clamp(lit * 0.5 + 0.5, 0.0, 1.0) * 255.0 + 0.5); packed_[10].w = l4.x | (l4.y << 8) | (l4.z << 16) | (l4.w << 24);
  how = vec4(depth[0] <= depth[1] ? px : -px, aHow.w, under[0], under[1]);
  float a = aCol.a * shown(mid);
  vec2 uv = mid / uSize / vec2(1.0, max(uEye.w, 0.01));
  if (uEye.w > 0.0 && uv.y < 1.0) a *= 1.0 - 0.96 * smoothstep(uHide.x, uHide.y, C.z) * smoothstep(0.05, 0.7, textureLod(uClouds, uv, 0.0).a);
  // (What is under a px is not drawn thinner, but fainter.)
  a *= min(1.0, 0.35 + px * 0.3);
  col = vec4(aCol.rgb, a);
  vec2 k2 = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  q = mix(lo, hi, k2);
  gl_Position = a < 0.004 || C.z < 1.5 ? vec4(2.0, 2.0, 0.0, 1.0) : vec4((mid + q) / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
// (Every place has a name of its own, and nothing is looked up by a number that is not known beforehand: that costs a card ten times as much.)
const points = (from: number, to: number, f: (n: number) => string): string => Array.from({ length: to - from + 1 }, (_, i) => f(from + i)).join(' ');
const box = (n: number): string => `lo = min(lo, p${n}); hi = max(hi, p${n});`;
const unpacked = (n: number): string => `unpackSnorm2x16(packed_[${n >> 2}].${'xyzw'[n & 3]}) * most`;
const FRAG = `
${SHARED.replace(/VARY/g, 'in')}
uniform vec2 uAir;    // from this distance the air takes its colour; the least light there is
uniform vec4 uEdge;   // the gleam at the rim against the light: colour, strength
${table('FINGER', 'finger')}
${table('BODY', 'body')}
${table('TAIL', 'tail')}
${table('POSE', 'pose')}
${points(0, 42, (n) => `vec2 p${n};`)}
float along(vec2 p, vec2 a, vec2 b) { vec2 e = b - a; return sat(dot(p - a, e) / max(dot(e, e), 1e-4)); }
const float NEAR = 4.0;
float turned(vec2 a, vec2 b) { return a.x * b.y - a.y * b.x; }
bool inside(vec2 p, vec2 a, vec2 b, vec2 c) { float x = turned(b - a, p - a), y = turned(c - b, p - b), z = turned(a - c, p - c); return (x >= 0.0 && y >= 0.0 && z >= 0.0) || (x <= 0.0 && y <= 0.0 && z <= 0.0); }
float blunt(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / max(k, 1e-3); return min(a, b) - h * h * k * 0.25; }
// One wing at a time: how far from its edge (px, under 0: in it); how far out (0 to 1, the fingers to 2) and how far back from the front edge (0 to 1).
float d_; vec2 at_; bool in_; vec2 here; float notch;
// Between two places along it: front, hind, front, hind.
void part(vec2 p, int k, vec2 a, vec2 b, vec2 c, vec2 e, float i) {
  // (Only what is near is looked at: beyond some px nothing of it is seen.)
  if (any(lessThan(p, min(min(a, b), min(c, e)) - NEAR)) || any(greaterThan(p, max(max(a, b), max(c, e)) + NEAR))) return;
  float t = along(p, a, c), u = along(p, b, e);
  float f = length(p - mix(a, c, t)), g = length(p - mix(b, e, u));
  if (f < d_) { d_ = f; at_ = vec2((i + t) * 0.1, 0.0); }
  if (g < d_ && !(${is('bat')})) { d_ = g; at_ = vec2((i + u) * 0.1, 1.0); }
  if (inside(p, a, c, e) || inside(p, a, e, b)) {
    in_ = true;
    float s0 = abs(turned(p - a, b - a)) / max(length(b - a), 0.05), s1 = abs(turned(p - c, e - c)) / max(length(e - c), 0.05);
    float s = s0 / max(s0 + s1, 1e-4); vec2 m = mix(a, c, s), n = mix(b, e, s);
    here = vec2((i + s) * 0.1, along(p, m, n));
    // A bat's skin hangs between its fingers.
    if (${is('bat')}) { float v = here.x < 0.4 ? here.x * 2.5 : fract(here.x * 4.999); notch = (here.y - 1.0 + (here.x < 0.4 ? 0.14 : 0.2) * 4.0 * v * (1.0 - v)) * length(n - m) * 0.8; }
    // Two pairs of wings: a cut between them.
    if (${is('moth')}) notch = (0.10 - abs(here.y - 0.62)) * length(n - m) * smoothstep(0.45, 1.0, here.x);
  }
}
void finger(vec2 p, int k, float px, vec2 a, vec2 b, vec2 e, float j) {
  b = mix(a, b, 0.06 + 0.172 * j); a = b - (e - b) * 0.25;
  float t = along(p, a, e), f = length(p - mix(a, e, t)) - FINGER[k].w * px * mix(2.3, 0.55, smoothstep(0.15, 1.0, t));
  if (f < d_) { d_ = f; if (f < 0.6) at_ = vec2(1.0 + t, 0.35 + 0.1 * j); }
}
${[0, 18].map((o) => `
float wing${o}(vec2 p, int k, float px, out vec2 at) {
  d_ = 1e3; at_ = vec2(0.0); in_ = false; here = vec2(0.0); notch = -1e6;
  vec2 lo = p${o}, hi = lo;
  ${points(o + 1, o + 11, box)}
  bool split = FINGER[k].x > 0.0;
  if (split) { ${points(o + 12, o + 17, box)} }
  at = at_;
  if (any(lessThan(p, lo - NEAR)) || any(greaterThan(p, hi + NEAR))) return d_;
  // (It is bent through a place more between each two: no corners.)
  ${[0, 1, 2, 3, 4].map((i) => [0, 1].map((j) => {
    const at = (n: number): string => `p${o + n * 2 + j}`;
    const [b, c] = [at(i), at(i + 1)];
    return `vec2 m${i}${j} = (9.0 * (${b} + ${c}) - ${i ? at(i - 1) : `(2.0 * ${b} - ${c})`} - ${i < 4 ? at(i + 2) : `(2.0 * ${c} - ${b})`}) / 16.0;`;
  }).join(' ')).join('\n  ')}
  ${[0, 1, 2, 3, 4].map((i) => `part(p, k, p${o + i * 2}, p${o + i * 2 + 1}, m${i}0, m${i}1, ${i * 2}.0); part(p, k, m${i}0, m${i}1, p${o + i * 2 + 2}, p${o + i * 2 + 3}, ${i * 2 + 1}.0);`).join('\n  ')}
  float tip = length(p - mix(p${o + 10}, p${o + 11}, along(p, p${o + 10}, p${o + 11})));
  if (tip < d_) { d_ = tip; at_.x = 1.0; }
  if (in_) { d_ = max(-d_, notch); at_ = here; }
  if (split) { ${[0, 1, 2, 3, 4, 5].map((j) => `finger(p, k, px, p${o + 10}, p${o + 11}, p${o + 12 + j}, ${j}.0);`).join(' ')} }
  at = at_;
  return d_ - max(POSE[k].w * px * (1.0 - 0.75 * min(1.0, at.x)), 0.10);
}`).join('')}
// What colour its feathers have there, times its own; below: seen from under it.
vec3 plumage(int k, vec2 at, float below, float fine) {
  float x = at.x, c = at.y, flight = smoothstep(0.36, 0.62, c + 0.35 * smoothstep(0.55, 0.9, x)), hand = smoothstep(0.55, 0.75, x);
  float vane = 0.5 + 0.5 * cos((x * 11.0 + c * 1.6 * x) * 2.0 * PI);
  if (${is('gull')}) {
    // White below with a grey hand; above a grey mantle, white behind; the tips black.
    float black = smoothstep(0.80, 0.90, x + 0.05 * (c - 0.5)), hem = smoothstep(0.80, 0.92, c) * (1.0 - black);
    vec3 a = mix(vec3(0.66, 0.70, 0.77), vec3(0.95), hem), b = mix(vec3(0.98), vec3(0.80, 0.83, 0.88), flight * hand);
    return mix(mix(a, b, below), vec3(0.13, 0.14, 0.17), black);
  }
  if (${is('eagle')}) {
    // Above, the coverts are tawny in a broad bar; below, the arm is dark before paler, barred quills with a dark hem.
    float bars = 0.5 + 0.5 * cos(c * 34.0 + x * 5.0), hem = smoothstep(0.86, 0.95, c) * (1.0 - step(1.0, x));
    float bar = smoothstep(0.10, 0.22, c) * (1.0 - smoothstep(0.40, 0.56, c)) * smoothstep(0.02, 0.16, x) * (1.0 - smoothstep(0.55, 0.85, x));
    vec3 a = mix(vec3(0.95), vec3(2.25, 1.95, 1.55), bar) * mix(1.0, 0.70, flight);
    vec3 b = mix(vec3(1.35, 1.15, 0.98), vec3(2.55, 2.55, 2.6) * (1.0 - 0.24 * bars * fine), flight) * (1.0 - 0.45 * hem);
    vec3 r = mix(a, b, below) * (1.0 - 0.20 * vane * flight * fine);
    return r * mix(1.0, 0.55, smoothstep(1.12, 1.5, x));
  }
  if (${is('owl')}) {
    float bars = smoothstep(0.35, 0.75, 0.5 + 0.5 * cos((c * 0.8 + x * 3.4) * 2.0 * PI));
    float comma = exp(-pow(length(vec2((x - 0.47) * 1.4, c - 0.24)) / 0.10, 2.0));
    vec3 a = vec3(1.0) * (1.0 - 0.20 * bars * flight * fine), b = mix(vec3(1.45), vec3(1.25) * (1.0 - 0.20 * bars * fine), flight) * (1.0 - 0.6 * comma);
    return mix(a, b, below);
  }
  if (${is('bat')}) {
    // Skin, thinner towards its edge; the arm and the fingers in it are dark.
    float bone = 0.0; for (int i = 1; i < 5; i++) bone = max(bone, 1.0 - smoothstep(0.0, 0.05, abs(x - float(i) * 0.2)));
    return vec3(1.18, 1.08, 1.04) * (1.0 - 0.45 * max(bone * step(0.35, x), 1.0 - smoothstep(0.04, 0.16, c)) * fine);
  }
  if (${is('moth')}) return vec3(1.0) * (0.72 + 0.36 * smoothstep(0.2, 0.5, abs(fract(c * 1.6 + 0.15 * x) - 0.5) * 2.0)) * (1.0 - 0.25 * smoothstep(0.8, 1.0, x));
  // The flight feathers are darker than the cover feathers over them.
  float d = mix(0.76, 0.92, below);
  return vec3(1.0) * mix(1.06, d, flight) * (1.0 - 0.10 * vane * flight * fine);
}
// A few px of a bird, as in a cloud of starlings: its outline and one colour.
void bit(vec2 p, vec2 a, vec2 b, vec2 c, vec2 e) {
  d_ = min(d_, min(length(p - mix(a, c, along(p, a, c))), length(p - mix(b, e, along(p, b, e)))));
  in_ = in_ || inside(p, a, c, e) || inside(p, a, e, b);
}
void speck(float px, float most) {
  vec4 bd = BODY[int(how.y + 0.5)] * px, tl = TAIL[int(how.y + 0.5)] * px;
  float A = 0.0, B = 0.0;
  ${[0, 18].map((o) => `{
    d_ = 1e3; in_ = false;
    vec2 ${[0, 1, 4, 5, 6, 7, 10, 11].map((n) => `v${n} = ${unpacked(o + n)}`).join(', ')};
    bit(q, v0, v1, v4, v5); bit(q, v4, v5, v6, v7); bit(q, v6, v7, v10, v11);
    ${o ? 'B' : 'A'} = sat(0.5 - ((in_ ? -d_ : d_) - max(0.016 * px, 0.1)) * 0.68);
  }`).join('\n  ')}
  vec2 head = ${unpacked(36)}, rump = ${unpacked(39)}, end = ${unpacked(41)};
  float t = along(q, head, rump), u = along(q, rump, end);
  float dC = min(length(q - mix(head, rump, t)) - bd.z * (0.75 + 0.9 * t * (1.0 - t)), length(q - mix(rump, end, u)) - mix(bd.z * 0.5, tl.y, u) * 0.8);
  float D = sat(0.5 - dC * 0.68), all = 1.0 - (1.0 - A) * (1.0 - B) * (1.0 - D);
  if (all * col.a < 0.003) { o = vec4(0.0); return; }
  vec3 sky = uAmbient * 0.85 + uAir.y, light = uLightCol * uLight.z * 0.9;
  vec3 c = col.rgb * mix(sky * 0.72 + light * 0.2, sky * 0.85 + light * 0.35, D);
  o = vec4(c, 1.0) * all * col.a;
}
void main() {
  float px = abs(how.x); int k = int(how.y + 0.5);
  float most = room(px);
  if (px < 6.5) { speck(px, most); return; }
  ${points(0, 42, (n) => `p${n} = ${unpacked(n)};`)}
  vec4 bd = BODY[k] * px, tl = TAIL[k] * px;
  vec2 atA, atB;
  float dA = wing0(q, k, px, atA), dB = wing18(q, k, px, atB);
  // The body: full at the breast, tapering to the rump; the neck runs into it, then the head and the beak.
  vec2 head = p36, beak = p37, breast = p38, rump = p39;
  float t = along(q, breast, rump); vec2 spine = mix(breast, rump, t);
  float girth = bd.z * (0.88 + 0.62 * t * (1.0 - t) - 0.52 * t * t);
  float dC = length(q - spine) - girth;
  float n = along(q, breast, head), neck = length(q - mix(breast, head, n)) - mix(bd.z * 0.86, bd.w, smoothstep(0.0, 0.8, n));
  dC = blunt(dC, neck, bd.z * 0.6);
  float skull = length(q - head) - tl.w; dC = blunt(dC, skull, tl.w * 0.7);
  float b = along(q, head, beak), dBeak = length(q - mix(head, beak, b)) - tl.w * mix(0.62, 0.10, b);
  dC = min(dC, dBeak);
  // The tail is a fan of feathers.
  vec2 r = rump - breast; r = vec2(-r.y, r.x) / max(length(r), 1e-3) * bd.z * 0.42; vec2 root = mix(breast, rump, 0.9);
  if (dot(p40 - p42, r) < 0.0) r = -r;
  float dT = 1e6; float fan = 0.0, down = 0.0;
  {
    vec2 a = root + r, c = root - r, l = p40, m = p41, e = p42;
    dT = min(min(length(q - mix(a, l, along(q, a, l))), length(q - mix(l, m, along(q, l, m)))), min(length(q - mix(m, e, along(q, m, e))), length(q - mix(e, c, along(q, e, c)))));
    if (inside(q, a, l, m) || inside(q, a, m, c) || inside(q, m, e, c)) dT = -dT;
    dT -= max(0.012 * px, 0.1);
    vec2 w = 0.5 * (l + e) - root; down = dot(q - root, w) / max(dot(w, w), 1e-3); fan = turned(q - root, w) / max(length(w) * length(l - e), 1e-3);
  }
  float soft_ = ${is('moth')} ? 0.34 : 0.68;
  float A = sat(0.5 - dA * soft_), B = sat(0.5 - dB * soft_), D = sat(0.5 - dC * soft_), T = sat(0.5 - dT * soft_);
  if (max(max(A, B), max(D, T)) * col.a < 0.003) { o = vec4(0.0); return; }
  float fine = smoothstep(9.0, 26.0, px);
  vec3 sky = uAmbient * 0.85 + uAir.y, light = uLightCol * uLight.z * 0.9;
  vec3 own = col.rgb;
  uint l4 = packed_[10].w; vec4 lit = vec4(uvec4(l4, l4 >> 8, l4 >> 16, l4 >> 24) & 255u) / 127.5 - 1.0;
  vec2 below = smoothstep(vec2(-0.04), vec2(0.04), how.zw);
  float dim = ${is('gull')} ? 0.88 : 0.66;   // (the sea throws light up)
  float near = 1.0 / max(bd.z * 1.5, 1.0), shade = 1.0 - 0.28 * exp(-max(dC, 0.0) * near) * fine;
  float seen = smoothstep(0.35, 0.75, atA.x), seen2 = smoothstep(0.35, 0.75, atB.x);
  float la = mix(lit.x, lit.y, seen), lb = mix(lit.z, lit.w, seen2);
  // Lit from before; or from behind, through the feathers where they are thin.
  float thin = ${`(${is('gull', 'moth')}) ? 0.55 : (${is('bat')}) ? 0.42 : 0.22`};
  vec2 fall = vec2(max(la, 0.0) + max(-la, 0.0) * thin * (0.35 + 0.65 * atA.y), max(lb, 0.0) + max(-lb, 0.0) * thin * (0.35 + 0.65 * atB.y));
  // (Over the wing's round front edge the light falls off towards the back.)
  vec2 round_ = 1.08 - 0.20 * vec2(atA.y, atB.y);
  vec3 cA = own * plumage(k, atA, below.x, fine) * (sky * mix(1.0, dim, below.x) + light * (0.10 + 0.9 * fall.x)) * round_.x * shade;
  vec3 cB = own * plumage(k, atB, below.y, fine) * (sky * mix(1.0, dim, below.y) + light * (0.10 + 0.9 * fall.y)) * round_.y * shade;
  float all = smoothstep(-0.12, 0.20, 0.5 * (how.z + how.w));
  // The body is round: light on the side to the sun, dark away from it.
  float inHead = smoothstep(0.35, 0.9, n) * step(t, 0.001);
  vec2 mid = inHead > 0.0 ? mix(breast, head, n) : spine;
  vec2 v = (q - mid) / max(mix(girth, max(bd.w, tl.w * 0.9), inHead), 0.5); v /= max(1.0, length(v) * 1.02); float vv = dot(v, v);
  vec3 nn = vec3(v.x, -v.y, -sqrt(1.0 - vv));
  float lc = max(dot(nn, sun()), 0.0), top = 0.5 + 0.5 * nn.y;
  vec3 coat = own * (${is('gull')} ? vec3(1.02) : ${is('eagle')} ? mix(vec3(1.35, 1.2, 1.1), vec3(3.0, 2.3, 1.3), inHead * 0.85) : ${is('goose')} ? mix(vec3(1.0), vec3(1.7, 1.65, 1.6), (1.0 - inHead) * all) : ${is('swallow')} ? mix(vec3(1.0), vec3(5.0, 3.8, 2.0), 0.7 * all * (1.0 - inHead)) : ${is('owl')} ? vec3(1.25) : vec3(1.0));
  if (dBeak < min(skull, neck)) coat = ${is('gull', 'eagle')} ? vec3(0.62, 0.46, 0.14) : own * 0.7;
  vec3 cC = coat * (sky * mix(0.60, 1.05, top) + light * (0.08 + 0.85 * lc));
  vec3 quill = own * (${is('eagle')} ? mix(vec3(2.7, 2.55, 2.4), vec3(0.75), smoothstep(0.55, 0.80, down)) : ${is('gull')} ? vec3(1.05) : ${is('goose')} ? mix(vec3(3.0), vec3(0.8), smoothstep(0.35, 0.6, down)) : vec3(0.88));
  quill *= 1.0 - (${is('gull')} ? 0.04 : 0.18) * fine * (0.5 + 0.5 * cos(fan * 2.0 * PI * 5.0));
  float lt = 0.25 * (abs(lit.x) + abs(lit.z)) * mix(1.0, thin + 0.2, all);
  vec3 cT = quill * (sky * mix(1.0, 0.68, all) + light * (0.10 + 1.6 * lt));
  // From the farthest: the wing beyond, the tail, the near wing, the body (over both wings when it is seen from below).
  bool first = how.x > 0.0;
  vec4 c = first ? vec4(cB, 1.0) * B : vec4(cA, 1.0) * A;
  c = c * (1.0 - T) + vec4(cT, 1.0) * T;
  vec4 w = first ? vec4(cA, 1.0) * A : vec4(cB, 1.0) * B;
  c = c * (1.0 - D) + vec4(cC, 1.0) * D; c = c * (1.0 - w.a) + w;
  float over = D * mix(0.25, 1.0, all); c = c * (1.0 - over) + vec4(cC, 1.0) * over;
  float d = min(min(dA, dB), min(dC, dT));
  c.rgb += uEdge.rgb * uEdge.a * smoothstep(-2.2, -0.1, d) * (0.25 + 0.75 * max(lc, max(fall.x, fall.y))) * min(1.0, px / 9.0) * c.a;
  o = c * col.a;
}`;

export interface Look {
  /** The middle, the horizon, the focal length, the clouds' picture's share of the height (0: none). */
  eye: readonly [number, number, number, number];
  hide: readonly [number, number];
  air: readonly [number, number];
  edge: readonly [number, number, number, number];
}
export const birdProgram = (): Later => later('birds', FRAG, VERT, ['uClouds']);
export const birdQuads = (room = 32): Quads => new Quads([4, 4, 4, 4, 4], room);

export function putBird(q: Quads, b: Bird, sp: Species, alpha: number): void {
  const v = unit(b.v);
  q.push(b.p[0], b.p[1], b.p[2], (sp.span * b.size) / 2, v[0], v[1], v[2], b.ph, b.up[0], b.up[1], b.up[2], b.amp, sp.amp, sp.lift, b.shut, SHAPES.indexOf(sp.shape), sp.color[0], sp.color[1], sp.color[2], alpha);
}
/** The gleam round something dark before a low sun. */
export const edgeOf = (s: SkyState, kind?: Kind): [number, number, number, number] => {
  const k = 0.1 * s.light.k + (s.turn ? 0.3 * s.turn.glow : 0);
  // (An owl can be followed in the dark by the moon on its feathers; a gull is light all over, and a moth too small.)
  return [...s.light.color, kind === 'owl' ? k + 0.38 * s.moonlit : kind === 'gull' ? k * 0.25 : kind === 'moth' ? 0 : k];
};
