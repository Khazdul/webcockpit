// A bird as the card draws it: arms, hands and tail in space (the wrist
// folds on the way up, the hand comes after the arm), seen from where one
// stands, filled as sharp shapes with an even edge at any size. One quad a
// bird; the air's birds (passes/birds.ts) and the one that leaves a pane
// (passes/perch.ts) are drawn with it.

import { type Later, Quads, later } from '../gl';
import { type Bird, SHAPES, type Shape, type Species, unit } from './flocks';
import type { SkyState } from '../state';

/** In half spans. arm: where the wrist is, how far forward, how far back the tip is swept, the chord at the body; hand: the chord at the wrist and at the tip, how split the finger feathers are, how scalloped the hind edge is; body: the head's place, the tail root's, half its width, the neck's half width; tail: length, half width, fork, the head's radius. */
interface Form { arm: readonly number[]; hand: readonly number[]; body: readonly number[]; tail: readonly number[] }
const FORMS: Readonly<Record<Shape, Form>> = {
  goose: { arm: [0.42, 0.1, 0.16, 0.3], hand: [0.27, 0.1, 0.35, 0], body: [0.6, -0.36, 0.088, 0.03], tail: [0.14, 0.085, -0.15, 0.042] },
  crow: { arm: [0.42, 0.12, 0.08, 0.36], hand: [0.38, 0.24, 0.8, 0], body: [0.36, -0.3, 0.085, 0.06], tail: [0.3, 0.13, -0.25, 0.062] },
  gull: { arm: [0.4, 0.17, 0.2, 0.23], hand: [0.2, 0.045, 0, 0], body: [0.29, -0.28, 0.072, 0.05], tail: [0.18, 0.09, 0, 0.05] },
  swallow: { arm: [0.3, 0.16, 0.5, 0.25], hand: [0.22, 0.035, 0, 0], body: [0.29, -0.24, 0.085, 0.07], tail: [0.44, 0.15, 0.75, 0.075] },
  eagle: { arm: [0.46, 0.11, -0.01, 0.34], hand: [0.4, 0.3, 1, 0], body: [0.28, -0.24, 0.068, 0.045], tail: [0.24, 0.15, -0.2, 0.045] },
  songbird: { arm: [0.36, 0.13, 0.24, 0.4], hand: [0.36, 0.09, 0.15, 0], body: [0.42, -0.36, 0.13, 0.1], tail: [0.28, 0.1, 0.12, 0.1] },
  bat: { arm: [0.4, 0.24, 0.12, 0.46], hand: [0.5, 0.05, 0, 1], body: [0.18, -0.18, 0.08, 0.07], tail: [0.1, 0.07, 0.3, 0.075] },
  owl: { arm: [0.44, 0.09, 0.04, 0.42], hand: [0.42, 0.26, 0.4, 0], body: [0.2, -0.22, 0.12, 0.12], tail: [0.2, 0.12, -0.15, 0.125] },
  swan: { arm: [0.43, 0.1, 0.12, 0.27], hand: [0.25, 0.11, 0.45, 0], body: [0.8, -0.38, 0.09, 0.026], tail: [0.1, 0.07, -0.2, 0.038] },
  dragon: { arm: [0.38, 0.26, 0.2, 0.42], hand: [0.52, 0.05, 0, 1], body: [0.62, -0.42, 0.055, 0.022], tail: [0.74, 0.012, -0.12, 0.036] },
};
const table = (k: keyof Form): string => `const vec4 ${k.toUpperCase()}[${SHAPES.length}] = vec4[](${SHAPES.map((s) => `vec4(${FORMS[s][k].map((v) => v.toFixed(3)).join(',')})`).join(', ')});`;

const VERT = `
layout(location=0) in vec4 aAt;     // where it is (m), half its span
layout(location=1) in vec4 aAhead;  // which way it flies; the beat's phase
layout(location=2) in vec4 aUp;     // which way is up for it; how much it beats
layout(location=3) in vec4 aHow;    // how far the wings go, how high they are held, how shut; its shape
layout(location=4) in vec4 aCol;    // its colour, how much of it is seen
uniform vec4 uEye;                  // the middle, the horizon, the focal length; the clouds' share of the height
uniform vec2 uHide;                 // what clouds hide: from this distance on, to this
uniform sampler2D uClouds;
flat out vec4 a0; flat out vec4 a1; flat out vec4 a2; flat out vec4 b0; flat out vec4 b1; flat out vec4 b2;
flat out vec4 body0; flat out vec4 body1; flat out vec4 tail0; flat out vec4 tail1; flat out vec4 lit; flat out vec4 col; flat out vec4 how;
out vec2 q;
${(['arm', 'hand', 'body', 'tail'] as const).map(table).join('\n')}
vec3 C;
vec2 eye(vec3 p) { p.z = max(p.z, 1.0); return vec2(uEye.x + uEye.z * p.x / p.z, uEye.y - uEye.z * p.y / p.z); }
vec3 sunDir;
float light(vec3 n, vec3 to) { n = dot(n, to) > 0.0 ? -n : n; return 0.16 + 0.84 * max(0.0, dot(n, sunDir)); }
void main() {
  int k = int(aHow.w + 0.5);
  vec4 arm = ARM[k], hand = HAND[k], bd = BODY[k], tl = TAIL[k];
  float s = aAt.w; C = aAt.xyz;
  vec3 F = normalize(aAhead.xyz), R = normalize(cross(aUp.xyz, F)), U = cross(F, R);
  float ph = aAhead.w, amp = aUp.w;
  float e1 = aHow.y + amp * aHow.x * sin(ph), lag = sin(ph - 0.95);
  float e2 = mix(aHow.y * 0.25 - 0.05, aHow.y + amp * aHow.x * 1.35 * lag, amp);
  // On the way up the hand folds back and the wing is shorter; shut, it lies along the body.
  float up = max(0.0, cos(ph)) * amp;
  float fold = clamp(up * 0.5 + aHow.z, 0.0, 1.0);
  float rw = arm.x * (1.0 - 0.72 * aHow.z), rt = (1.0 - arm.x) * (1.0 - 0.42 * up) * (1.0 - 0.86 * aHow.z);
  float sweep = arm.z + arm.y + fold * 0.42 + aHow.z * 0.28;
  float root = 0.17;
  vec2 pts[12]; vec3 w[12];
  for (int i = 0; i < 2; i++) {
    vec3 S = i == 0 ? R : -R;
    vec3 o1 = S * cos(e1) + U * sin(e1), o2 = S * cos(e2) + U * sin(e2);
    vec3 wr = o1 * rw;
    // (The hind edge gives way to the air: it is behind the beat.)
    vec3 give = -U * amp * aHow.x * 0.20 * cos(ph);
    int j = i * 6;
    w[j] = S * bd.z * 0.35 + F * root;
    w[j + 1] = wr + F * (root + arm.y * (1.0 - aHow.z));
    w[j + 2] = wr + o2 * rt + F * (root + arm.y - sweep);
    w[j + 3] = wr + o2 * rt * 0.93 + F * (root + arm.y - sweep - hand.y) + give * 0.6;
    w[j + 4] = wr + o2 * rt * 0.12 + F * (root + arm.y * (1.0 - aHow.z) - hand.x) + give;
    w[j + 5] = S * bd.z * 0.35 + F * (root - arm.w) + give * 0.3;
  }
  vec2 c = eye(C), lo = vec2(0.0), hi = vec2(0.0);
  for (int i = 0; i < 12; i++) { pts[i] = eye(C + s * w[i]) - c; lo = min(lo, pts[i]); hi = max(hi, pts[i]); }
  a0 = vec4(pts[0], pts[1]); a1 = vec4(pts[2], pts[3]); a2 = vec4(pts[4], pts[5]);
  b0 = vec4(pts[6], pts[7]); b1 = vec4(pts[8], pts[9]); b2 = vec4(pts[10], pts[11]);
  float px = s * uEye.z / max(C.z, 1.0);
  vec3 low = -U * bd.z * 0.35;
  vec2 head = eye(C + s * (F * bd.x + low * 0.4)) - c, beak = eye(C + s * (F * (bd.x + tl.w * (k == 6 || k == 7 ? 1.1 : 2.3)) + low)) - c;
  vec2 fore = eye(C + s * (F * 0.16 + low)) - c, rump = eye(C + s * (F * bd.y + low * 0.3)) - c;
  float spread = tl.y * (1.0 - 0.5 * aHow.z);
  vec2 tL = eye(C + s * (F * (bd.y - tl.x) + R * spread)) - c, tR = eye(C + s * (F * (bd.y - tl.x) - R * spread)) - c, tM = eye(C + s * F * (bd.y - tl.x * (1.0 - tl.z))) - c;
  body0 = vec4(head, beak); body1 = vec4(fore, rump); tail0 = vec4(tL, tR); tail1 = vec4(tM, bd.z * px, bd.w * px);
  lo = min(lo, min(min(beak, rump), min(tL, tR)) - bd.z * px); hi = max(hi, max(max(beak, rump), max(tL, tR)) + bd.z * px);
  vec3 to = normalize(C);
  sunDir = normalize(vec3((uLight.x - uEye.x) / uEye.z, max((uEye.y - uLight.y) / uEye.z, 0.02), 0.1));
  vec3 nA = normalize(cross(w[1] - w[0], w[5] - w[0]) + cross(w[2] - w[1], w[4] - w[1])), nB = normalize(cross(w[7] - w[6], w[11] - w[6]) + cross(w[8] - w[7], w[10] - w[7]));
  lit = vec4(light(nA, to), light(nB, to), light(normalize(U + to * -0.4), to), tl.w * px);
  how = vec4(hand.z, hand.w, px, fold);
  float a = aCol.a * band(c.x);
  vec2 uv = c / uSize / vec2(1.0, max(uEye.w, 0.01));
  if (uEye.w > 0.0 && uv.y < 1.0) a *= 1.0 - 0.96 * smoothstep(uHide.x, uHide.y, C.z) * smoothstep(0.05, 0.7, textureLod(uClouds, uv, 0.0).a);
  // (What is under a px is not drawn thinner, but fainter.)
  a *= min(1.0, 0.35 + px * 0.3);
  col = vec4(aCol.rgb, a);
  lo -= 1.5; hi += 1.5;
  vec2 k2 = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  q = mix(lo, hi, k2);
  gl_Position = a < 0.004 || C.z < 1.5 ? vec4(2.0, 2.0, 0.0, 1.0) : vec4((c + q) / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
const FRAG = `
flat in vec4 a0; flat in vec4 a1; flat in vec4 a2; flat in vec4 b0; flat in vec4 b1; flat in vec4 b2;
flat in vec4 body0; flat in vec4 body1; flat in vec4 tail0; flat in vec4 tail1; flat in vec4 lit; flat in vec4 col; flat in vec4 how;
in vec2 q;
uniform vec2 uAir;    // from this distance the air takes its colour; the least light there is
uniform vec4 uEdge;   // the gleam at the rim against the light: colour, strength
float seg(vec2 p, vec2 a, vec2 b) { vec2 e = b - a, w = p - a; return length(w - e * sat(dot(w, e) / max(dot(e, e), 1e-4))); }
float poly(vec2 v[6], vec2 p) {
  float d = dot(p - v[0], p - v[0]), s = 1.0;
  for (int i = 0, j = 5; i < 6; j = i, i++) {
    vec2 e = v[j] - v[i], w = p - v[i], b = w - e * sat(dot(w, e) / max(dot(e, e), 1e-5));
    d = min(d, dot(b, b));
    bvec3 c = bvec3(p.y >= v[i].y, p.y < v[j].y, e.x * w.y > e.y * w.x);
    if (all(c) || all(not(c))) s = -s;
  }
  return s * sqrt(d);
}
// The feathers of the hand stand apart like fingers; a bat's skin is hung between its own.
float wing(vec2 p, vec4 x, vec4 y, vec4 z, out float depth) {
  vec2 v[6] = vec2[](x.xy, x.zw, y.xy, y.zw, z.xy, z.zw);
  float d = poly(v, p);
  depth = 0.0;
  vec2 along = 0.5 * (y.xy + y.zw) - 0.5 * (x.zw + z.xy); float len = max(length(along), 1e-3); along /= len;
  vec2 r = p - 0.5 * (x.zw + z.xy); float t = dot(r, along) / len;
  vec2 over = mix(z.xy - x.zw, y.zw - y.xy, sat(t)); float c = dot(p - mix(x.zw, y.xy, sat(t)), over) / max(dot(over, over), 1e-3);
  depth = c;
  if (how.x > 0.0) { float g = 0.5 + 0.5 * cos(c * 6.2832 * 4.5); d += how.x * smoothstep(0.42, 1.0, t) * g * g * length(over) * 0.20 * (1.0 - 0.6 * how.w); }
  if (how.y > 0.0) {
    vec2 a = z.zw, b = z.xy, e = y.zw;
    float u = p.x < 1e9 ? min(seg(p, a, b), seg(p, b, e)) : 0.0;
    float s1 = dot(p - a, b - a) / max(dot(b - a, b - a), 1e-3), s2 = dot(p - b, e - b) / max(dot(e - b, e - b), 1e-3);
    float bow = s1 < 1.0 ? sin(PI * sat(s1)) * length(b - a) : abs(sin(2.0 * PI * sat(s2))) * length(e - b) * 0.6;
    d = max(d, bow * 0.26 - u);
  }
  return d;
}
void main() {
  float cA, cB;
  float dA = wing(q, a0, a1, a2, cA), dB = wing(q, b0, b1, b2, cB);
  // The body: full at the breast, tapering to the rump; the neck, the head, the beak.
  vec2 e = body1.zw - body1.xy; float t = sat(dot(q - body1.xy, e) / max(dot(e, e), 1e-3));
  float dC = length(q - body1.xy - e * t) - tail1.z * (0.62 + 0.75 * t * (1.0 - t) * 1.6 - 0.45 * t * t);
  dC = min(dC, seg(q, body1.xy, body0.xy) - tail1.w);
  dC = min(dC, length(q - body0.xy) - lit.w);
  vec2 g = body0.zw - body0.xy; float u = sat(dot(q - body0.xy, g) / max(dot(g, g), 1e-3));
  dC = min(dC, length(q - body0.xy - g * u) - lit.w * 0.62 * (1.0 - u));
  vec2 r = vec2(-e.y, e.x) / max(length(e), 1e-3) * tail1.z * 0.5, k0 = mix(body1.xy, body1.zw, 0.86);
  if (dot(tail0.xy - tail0.zw, r) < 0.0) r = -r;
  vec2 v[6] = vec2[](k0 + r, tail0.xy, tail1.xy, tail1.xy, tail0.zw, k0 - r);
  float dT = poly(v, q);
  dC = min(dC, dT);
  float soft_ = 0.62;
  float A = sat(0.5 - dA * soft_), B = sat(0.5 - dB * soft_), D = sat(0.5 - dC * soft_);
  float cover = 1.0 - (1.0 - A) * (1.0 - B) * (1.0 - D);
  if (cover * col.a < 0.003) { o = vec4(0.0); return; }
  float l = (lit.x * A + lit.y * B * (1.0 - A) + lit.z * D * 1.4) / max(A + B * (1.0 - A) + D * 1.4, 1e-3);
  // The flight feathers are darker than the cover feathers over them, and let some of the light through.
  float back = mix(1.0, 0.74, smoothstep(0.35, 0.8, A > B ? cA : cB) * (1.0 - D) * step(3.0, how.z));
  vec3 c = col.rgb * back * (uAmbient * 0.85 + uAir.y + uLightCol * uLight.z * l * 0.9);
  float d = min(min(dA, dB), dC);
  c += uEdge.rgb * uEdge.a * smoothstep(-2.2, -0.1, d) * (0.25 + 0.75 * l) * min(1.0, how.z / 9.0);
  o = vec4(c, 1.0) * cover * col.a;
}`;

export interface Look {
  /** The middle, the horizon, the focal length, the clouds' picture's share of the height (0: none). */
  eye: readonly [number, number, number, number];
  hide: readonly [number, number];
  air: readonly [number, number];
  edge: readonly [number, number, number, number];
}
/** One for all that fly. */
export const birdProgram = (): Later => later('birds', FRAG, VERT, ['uClouds']);
export const birdQuads = (room = 32): Quads => new Quads([4, 4, 4, 4, 4], room);

export function putBird(q: Quads, b: Bird, sp: Species, alpha: number): void {
  const v = unit(b.v);
  q.push(b.p[0], b.p[1], b.p[2], (sp.span * b.size) / 2, v[0], v[1], v[2], b.ph, b.up[0], b.up[1], b.up[2], b.amp, sp.amp, sp.lift, b.shut, SHAPES.indexOf(sp.shape), sp.color[0], sp.color[1], sp.color[2], alpha);
}
/** The gleam round something dark before a low sun. */
export const edgeOf = (s: SkyState): [number, number, number, number] => [...s.light.color, 0.1 * s.light.k + (s.turn ? 0.3 * s.turn.glow : 0)];
