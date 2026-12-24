// The small things as the card draws them: each a drawing in parts, in its
// own measure (1 is its size), `along` the way it faces and `out` from what it
// stands on, with an even edge at any size and the light of where it is.

import { type Later, later } from '../gl';

const HEAD = `
uniform vec4 uAt;      // where it stands (px), its size, how much is seen
uniform vec4 uAxes;    // on the window: the way it faces, and out from what it stands on
uniform vec4 uA, uB;   // how it holds itself
uniform vec4 uCut;     // nothing of it beyond this line: a point, and the way that is hidden (0, 0: all is seen)
uniform vec3 uAmb, uKey; uniform vec2 uTo;   // the light from everywhere; the one light, and where it comes from
float seg(vec2 p, vec2 a, vec2 b) { vec2 e = b - a, w = p - a; return length(w - e * sat(dot(w, e) / max(dot(e, e), 1e-5))); }
float cone(vec2 p, vec2 a, vec2 b, float ra, float rb) { vec2 e = b - a, w = p - a; float t = sat(dot(w, e) / max(dot(e, e), 1e-5)); return length(w - e * t) - mix(ra, rb, t); }
float egg(vec2 p, vec2 c, vec2 r, float a) { p -= c; float s = sin(a), k = cos(a); p = vec2(k * p.x + s * p.y, -s * p.x + k * p.y); float l = length(p / r); return (l - 1.0) * min(r.x, r.y); }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
vec2 spin(vec2 p, vec2 c, float a) { p -= c; float s = sin(a), k = cos(a); return c + vec2(k * p.x + s * p.y, -s * p.x + k * p.y); }
float px;
float in_(float d) { return sat(0.5 - d / px); }
vec2 mine() { px = 1.0 / (uAt.z * uScale); vec2 d = P - uAt.xy; return vec2(dot(d, uAxes.xy), dot(d, uAxes.zw)) / uAt.z; }
float cut() { return uCut.z == 0.0 && uCut.w == 0.0 ? 1.0 : sat(0.5 - dot(P - uCut.xy, uCut.zw) * uScale); }
// Which way its side turns, on the window: from the drawing's own distance.
vec2 side(float d) { return normalize(vec2(dFdx(d), dFdy(d)) + 1e-7); }
// Rounded over so much of its edge.
vec3 lit(vec3 c, vec2 n, float round_) {
  float up = -n.y * round_;
  return c * (uAmb * (0.80 + 0.30 * up) + uKey * mix(0.62, max(0.0, dot(n, uTo)) * 1.05 + 0.12, round_));
}
vec4 done(vec3 c, float cover) { return vec4(min(c, vec3(1.0)), 1.0) * cover * uAt.w * cut(); }
`;

const SNAIL = `${HEAD}
// uA: how far its horns are out, the wave under its foot, how far it is in its shell, of its own
void main() {
  vec2 p = mine();
  float in2 = uA.z, wave = uA.y;
  float ripple = 0.012 * sin(p.x * 26.0 - wave * 6.2832);
  float neck = 0.62 * (1.0 - 0.75 * in2);
  vec2 head = vec2(0.10 + neck, 0.17 + 0.05 * sin(wave * 1.7) * (1.0 - in2));
  float foot = cone(p, vec2(-0.74 + 0.45 * in2 + 0.03 * sin(wave * 6.2832), 0.030), vec2(0.30 * (1.0 - in2), 0.075 + ripple), 0.018, 0.085);
  float d = smin(foot, cone(p, vec2(0.22 * (1.0 - in2), 0.09), head, 0.10, 0.075), 0.10);
  d = max(d, -p.y - 0.004);
  float horn = 9.0;
  for (float i = 0.0; i < 2.0; i++) {
    float l = uA.x * (0.30 - 0.03 * i) * (1.0 - in2), a = 1.02 - 0.42 * i + 0.10 * sin(uTime * 0.9 + i * 2.0 + uA.w);
    vec2 t = head + vec2(0.03, 0.05) + vec2(cos(a), sin(a)) * l;
    horn = min(horn, min(seg(p, head + vec2(0.01, 0.03), t) - 0.016, length(p - t) - 0.030 * smoothstep(0.02, 0.1, l)));
    float b = -0.35 + 0.25 * i; horn = min(horn, seg(p, head + vec2(0.04, -0.01), head + vec2(0.05, -0.02) + vec2(cos(b), sin(b)) * 0.09 * uA.x) - 0.014);
  }
  // The shell sits a little askew, and nods as it pulls.
  vec2 c = vec2(-0.16 + 0.02 * sin(wave * 6.2832), 0.36), q = spin(p, c, 0.22 + 0.05 * sin(wave * 6.2832 + 1.0)) - c;
  float r = length(q * vec2(0.96, 1.04)), R = 0.345;
  float shell = min(r - R, cone(q, vec2(0.10, -0.22), vec2(0.30, -0.20), 0.14, 0.08));
  vec2 nb = side(min(d, horn)), ns = side(shell);
  float B = in_(min(d, horn)), S = in_(shell);
  float cover = max(B, S);
  if (cover < 0.004) { o = vec4(0.0); return; }
  float grain_ = noise(p * vec2(0.35, 0.6) + uA.w).r;
  vec3 body = lit(vec3(0.31, 0.25, 0.19) * (0.60 + 0.8 * grain_), nb, smoothstep(-0.08, 0.0, d)) ;
  body += uKey * 0.35 * smoothstep(0.55, 0.9, dot(nb, uTo)) * smoothstep(-0.07, -0.01, d);     // it is wet
  // Winding: each turn is so much smaller than the one outside it.
  float a = atan(q.y, q.x), w = log(max(r, 0.004) / R) / 1.15 - a / 6.2832, turn_ = fract(w);
  float groove = smoothstep(0.0, 0.16, turn_) * smoothstep(1.0, 0.86, turn_);
  float band_ = smoothstep(0.34, 0.42, turn_) * smoothstep(0.62, 0.54, turn_);
  vec3 sc = mix(vec3(0.56, 0.37, 0.19), vec3(0.23, 0.12, 0.06), 0.75 * band_) * (0.92 + 0.09 * sin(a * 34.0 + r * 30.0)) * (0.40 + 0.60 * groove);
  float dome = sat(r / R);
  vec3 sh = lit(sc, ns, dome * dome) + uKey * 0.55 * exp(-dot(q - R * 0.42 * vec2(dot(uTo, uAxes.xy), dot(uTo, uAxes.zw)), q - R * 0.42 * vec2(dot(uTo, uAxes.xy), dot(uTo, uAxes.zw))) / 0.006);
  o = done(mix(body, sh, S), cover);
}`;

/** What it leaves: a line that shines where the light meets it, and dries. */
const TRAIL = `${HEAD}
uniform vec4 uWay;     // from, to
void main() {
  vec2 e = uWay.zw - uWay.xy; float l = max(length(e), 1.0); vec2 w = P - uWay.xy; float t = dot(w, e) / l, b = dot(w, vec2(-e.y, e.x)) / l;
  if (t < 0.0 || t > l) { o = vec4(0.0); return; }
  float wide = 1.05 + 0.5 * noise(vec2(t * 0.004, uA.w)).r;
  float a = sat(0.5 - (abs(b) - wide) * uScale) * smoothstep(0.0, 70.0, t) * smoothstep(0.0, 8.0, l - t);
  float glint = smoothstep(0.40, 0.75, noise(vec2(t * 0.013, uA.w + 0.3)).r) * 0.8 + 0.2;
  vec3 c = (uAmb * 0.8 + uKey * 0.9) * glint * (0.5 + 0.5 * smoothstep(-wide, wide, b));
  o = vec4(c, 0.12) * a * uAt.w * 0.55;
}`;

const BEETLE = `${HEAD}
// Seen from above. uA: the legs' phase, how much they go, how open its wing cases are, of its own
void main() {
  vec2 p = mine(); p.y -= 0.0;
  float legs = 9.0;
  for (float i = 0.0; i < 6.0; i++) {
    float s = mod(i, 2.0) * 2.0 - 1.0, k = floor(i / 2.0) - 1.0;
    float go = uA.y * 0.16 * sin(uA.x * 6.2832 + (mod(i, 2.0) + k) * 3.1416);
    vec2 a = vec2(-k * 0.26 + 0.05, s * 0.34), b = a + vec2(-k * 0.16 + go * 0.5, s * 0.26), c = b + vec2(-k * 0.20 + go, s * 0.12);
    legs = min(legs, min(seg(p, a, b), seg(p, b, c)) - 0.030);
  }
  for (float s = -1.0; s <= 1.0; s += 2.0) legs = min(legs, seg(p, vec2(0.62, 0.10 * s), vec2(0.86, 0.24 * s + 0.03 * sin(uTime * 5.0 + s))) - 0.022);
  float head = egg(p, vec2(0.58, 0.0), vec2(0.17, 0.22), 0.0), neck = egg(p, vec2(0.42, 0.0), vec2(0.20, 0.36), 0.0);
  float body = egg(p, vec2(-0.08, 0.0), vec2(0.52, 0.40), 0.0);
  // The cases: two halves that lift and turn out, and thin wings under them.
  float open = uA.z, dc = 9.0, S = 0.0; vec2 cp = vec2(0.0), n = vec2(0.0, 1.0);
  for (float s = -1.0; s <= 1.0; s += 2.0) {
    vec2 q = spin(p, vec2(0.34, 0.06 * s), -s * open * 0.95);
    float h = max(egg(q, vec2(-0.08, 0.0), vec2(0.56, 0.47), 0.0), -s * q.y + 0.008);
    if (h < dc) { dc = h; cp = vec2(q.x, abs(q.y)); }
  }
  float wing = 9.0;
  if (open > 0.05) for (float s = -1.0; s <= 1.0; s += 2.0) { float beat = 0.5 * sin(uTime * 150.0 + s); wing = min(wing, cone(p, vec2(0.18, 0.12 * s), vec2(-0.55 - 0.1 * beat, s * (0.95 + 0.25 * beat)), 0.05, 0.22)); }
  float dark = min(min(head, neck), min(body, legs));
  vec2 nc = side(dc), nd = side(dark);
  float D = in_(dark), C = in_(dc), W = in_(wing) * 0.30 * smoothstep(0.05, 0.4, open);
  float cover = max(max(D, C), W);
  if (cover < 0.004) { o = vec4(0.0); return; }
  vec3 c = vec3(0.75, 0.80, 0.85) * (uAmb + uKey * 0.6);
  vec3 blk = lit(vec3(0.045, 0.04, 0.045), nd, 0.7) + uKey * 0.10 * sat(dot(nd, uTo));
  blk = mix(blk, lit(vec3(0.85, 0.83, 0.78), nd, 0.5), smoothstep(0.02, -0.02, length((p - vec2(0.45, 0.0)) * vec2(1.0, 1.0) - vec2(0.0, sign(p.y) * 0.25)) - 0.060) * in_(neck));
  c = mix(c, blk, D);
  float spot = min(min(length(cp - vec2(0.20, 0.23)) - 0.085, length(cp - vec2(-0.12, 0.27)) - 0.10), min(length(cp - vec2(-0.40, 0.17)) - 0.085, length(cp - vec2(0.36, 0.0)) - 0.10));
  vec3 red = mix(vec3(0.60, 0.070, 0.030), vec3(0.03, 0.025, 0.03), in_(spot)) * (1.0 - 0.6 * smoothstep(0.03, 0.0, cp.y));
  float dome = smoothstep(-0.36, 0.0, dc);
  vec3 cs = lit(red, nc, dome) + uKey * 0.28 * smoothstep(0.80, 1.0, dot(nc, uTo)) * smoothstep(-0.24, -0.14, dc) * smoothstep(-0.02, -0.09, dc);
  c = mix(c, cs, C);
  o = done(c, cover);
}`;

const INSECT = `${HEAD}
// uA: how its wings stand (radians from flat), how far they go in this moment, 0 a butterfly 1 a dragonfly, of its own; uB: which way the body leans, colours, seen from above
uniform vec3 uCol;
float kind;
float shape(vec2 q, out float mark, out float edge) {
  mark = 0.0; edge = 0.0;
  if (kind > 0.5) {
    float a = cone(q, vec2(0.10, 0.02), vec2(0.30, 1.18), 0.022, 0.085), b = cone(q, vec2(-0.05, 0.02), vec2(-0.12, 1.12), 0.05, 0.115);
    float d = min(a, b);
    mark = step(q.y, 1.16) * smoothstep(1.02, 1.05, q.y) * smoothstep(0.0, 0.03, (a < b ? q.x - 0.30 : q.x + 0.06)) ;
    edge = max(smoothstep(0.75, 0.98, abs(sin(q.y * 34.0))) * 0.5, smoothstep(0.75, 0.98, abs(sin((q.x + q.y * 0.02) * 60.0))) * 0.4);
    return d;
  }
  float fore = smin(cone(q, vec2(0.13, 0.05), vec2(0.47, 0.82), 0.07, 0.17), cone(q, vec2(0.04, 0.08), vec2(0.13, 0.66), 0.09, 0.17), 0.16);
  float hind = smin(egg(q, vec2(-0.27, 0.36), vec2(0.27, 0.31), 0.35), cone(q, vec2(0.0, 0.04), vec2(-0.30, 0.42), 0.06, 0.22), 0.10);
  float d = min(fore, hind);
  float wavy = 0.012 * sin(q.x * 40.0 + q.y * 33.0);
  d += wavy;
  edge = smoothstep(-0.105, -0.055, d);
  if (fore < hind + 0.012) {
    // Black and cream along the fore edge.
    float along = dot(q - vec2(0.13, 0.05), normalize(vec2(0.34, 0.77))), off = dot(q - vec2(0.13, 0.05), normalize(vec2(0.77, -0.34)));
    float bars = smoothstep(0.03, 0.0, abs(along - 0.30) - 0.045) + smoothstep(0.03, 0.0, abs(along - 0.54) - 0.045) + smoothstep(0.03, 0.0, abs(along - 0.76) - 0.03);
    mark = sat(bars) * smoothstep(-0.07, -0.02, off);
    mark = max(mark, smoothstep(0.02, -0.01, length(q - vec2(0.17, 0.42)) - 0.05));
  } else {
    edge = max(edge, smoothstep(0.03, -0.02, length(q - vec2(-0.08, 0.12)) - 0.20));
    mark = 0.0;
  }
  // The shade where the hind wing goes under.
  mark = max(mark, 0.45 * smoothstep(0.03, 0.0, abs(fore - 0.005)) * step(hind, 0.0));
  return d;
}
void main() {
  vec2 p = mine();
  kind = uA.z;
  float lean = uB.x; vec2 b = vec2(cos(lean), sin(lean)), across = vec2(-b.y, b.x);
  // The depth goes down on the window: one looks a little from above.
  vec2 flat_ = mix(vec2(0.10, -0.42), -across * 0.98, uB.y), up = mix(vec2(-0.10, 1.0), across * 0.20 + b * 0.05, uB.y);
  vec3 c = vec3(0.0); float cover = 0.0;
  for (float s = -1.0; s <= 1.0; s += 2.0) {
    // (Behind it first. In a quick beat it is seen where it goes, thinner.)
    float A = 0.0; vec3 C = vec3(0.0);
    int n = uA.y > 0.08 ? 4 : 1;
    for (int i = 0; i < n; i++) {
      float th = uA.x + (n > 1 ? uA.y * (float(i) / 3.0 - 0.5) : 0.0);
      vec2 w = flat_ * s * cos(th) + up * sin(th);
      if (s < 0.0) w += b * 0.06;
      float det = b.x * w.y - b.y * w.x, k = max(abs(det), 0.10) * (det < 0.0 ? -1.0 : 1.0);
      vec2 q = vec2(p.x * w.y - p.y * w.x, b.x * p.y - b.y * p.x) / k;
      float mark, edge, d = shape(q, mark, edge);
      float cov = sat(0.5 - d * min(1.0, abs(k)) / px) * smoothstep(0.02, 0.12, abs(det) + 0.06);
      vec3 col;
      float glow_ = 0.55 + 0.45 * abs(det);
      if (kind > 0.5) { col = mix(vec3(0.72, 0.80, 0.86), vec3(0.10, 0.08, 0.07), max(mark, edge * 0.55)); cov *= mix(0.26, 0.85, max(mark, edge * 0.6)); }
      else {
        // The upper side in colour; shut, the under side: bark.
        bool under = s < 0.0 ? sin(th) < 0.0 : sin(th) > 0.82;
        col = mix(uCol, vec3(0.055, 0.035, 0.03), max(mark, edge * 0.92));
        float dots = edge * smoothstep(0.75, 0.95, sin((q.x * 0.6 + q.y) * 52.0)) * smoothstep(-0.09, -0.06, d) * smoothstep(-0.02, -0.045, d);
        col = mix(col, vec3(0.30, 0.50, 0.85), dots);
        col *= 0.82 + 0.35 * noise(q * vec2(0.25, 0.06) + uA.w).r;
        if (under) col = mix(vec3(0.17, 0.125, 0.09), vec3(0.42, 0.34, 0.22), smoothstep(0.45, 0.62, noise(q * vec2(0.30, 0.16) + 0.3).r) * (1.0 - edge)) * mix(vec3(1.0), uCol * 4.2, smoothstep(0.15, 0.3, uCol.b));
      }
      vec3 l = col * (uAmb * (0.7 + 0.3 * sin(th)) + uKey * glow_);
      C += l * cov / float(n); A += cov / float(n);
    }
    // The body lies between the two.
    if (s > 0.0) {
      float d = kind > 0.5
        ? min(min(cone(p, b * 0.22, b * -0.10, 0.075, 0.085), cone(p, b * -0.10, b * -1.02 - up * 0.10 * (1.0 - uB.y), 0.040, 0.030)), length(p - b * 0.30) - 0.080)
        : min(min(cone(p, b * 0.26, b * -0.02, 0.050, 0.062), cone(p, b * -0.02, b * -0.40, 0.055, 0.022)), length(p - b * 0.31) - 0.050);
      float feel = 9.0;
      if (kind < 0.5) for (float i = -1.0; i <= 1.0; i += 2.0) { vec2 t = b * 0.62 + (up * 0.5 + flat_ * 0.35 * i) * 0.42; feel = min(feel, min(seg(p, b * 0.33, t) - 0.010, length(p - t) - 0.022)); }
      else for (float i = 0.0; i < 3.0; i++) if (uB.y < 0.5) feel = min(feel, seg(p, b * (0.16 - i * 0.08), b * (0.22 - i * 0.12) - up * 0.17) - 0.012);
      vec2 n2 = side(d);
      float t = dot(p, b);
      vec3 bc = kind > 0.5 ? mix(uCol, vec3(0.03, 0.035, 0.045), max(smoothstep(0.55, 0.85, sin(t * 42.0)), smoothstep(0.24, 0.26, t) * 0.4)) : vec3(0.10, 0.075, 0.055) * (0.8 + 0.4 * sin(t * 60.0));
      vec3 bl = lit(bc, n2, 0.8) + uKey * 0.25 * smoothstep(0.7, 1.0, dot(n2, uTo)) * kind;
      float B = max(in_(d), in_(feel) * 0.7);
      c = mix(c, mix(lit(vec3(0.06, 0.05, 0.04), n2, 0.5), bl, in_(d)), B); cover = max(cover, B);
    }
    c = c * (1.0 - A) + C; cover = 1.0 - (1.0 - cover) * (1.0 - A);
  }
  if (cover < 0.004) { o = vec4(0.0); return; }
  o = vec4(min(c, vec3(1.0) * cover), cover) * uAt.w * cut();
}`;

const MOUSE = `${HEAD}
// uA: how far it sits up, its head up or down, the run's phase, how much it runs; uB: its ears, its eye shut, washing, its tail
void main() {
  vec2 p = mine();
  float bob = uA.w * 0.03 * sin(uA.z * 12.566);
  p.y -= bob;
  float up = uA.x;
  vec2 hip = vec2(-0.30, 0.30);
  vec2 f = spin(p, hip, up * 0.95);      // the fore part, turned about the hip
  vec2 h0 = vec2(0.42, 0.40), h = spin(f, h0, uA.y - up * 0.85);
  float haunch = egg(p, vec2(-0.33, 0.29), vec2(0.33, 0.29), 0.25);
  float body = smin(haunch, cone(f, vec2(-0.20, 0.34), vec2(0.26, 0.31), 0.27, 0.19), 0.16);
  float head = smin(cone(h, vec2(0.42, 0.40), vec2(0.60, 0.36), 0.165, 0.10), cone(h, vec2(0.58, 0.355), vec2(0.755, 0.325), 0.09, 0.034), 0.05);
  float d = smin(body, head, 0.10);
  float twitch = 0.10 * uB.x;
  float ear2 = egg(h, vec2(0.45, 0.59 + twitch * 0.4), vec2(0.095, 0.13), 0.5 + twitch), ear = egg(h, vec2(0.33, 0.58 + twitch * 0.4), vec2(0.115, 0.145), -0.25 + twitch);
  // Feet: the run's gather and stretch; a mouse that sits up has them before its breast.
  float feet = 9.0, run = uA.w;
  for (float i = 0.0; i < 2.0; i++) {
    float a = uA.z * 6.2832 + i * 0.7;
    vec2 k = vec2(-0.30 + 0.05 * i + run * 0.24 * cos(a), 0.03 + run * max(0.0, sin(a)) * 0.09);
    feet = min(feet, min(seg(p, vec2(-0.30, 0.13), k) - 0.045, seg(p, k, k + vec2(0.15, -0.005)) - 0.030));
    vec2 rest_ = vec2(0.28 + 0.07 * i + run * 0.22 * cos(a + 2.6), 0.03 + run * max(0.0, sin(a + 2.6)) * 0.09);
    vec2 paw = mix(rest_, vec2(0.34 + 0.03 * i, 0.16 + uB.z * (0.13 + 0.05 * sin(uTime * 15.0 + i * 1.2))), up);
    vec2 q = mix(p, f, up);
    feet = min(feet, min(seg(q, vec2(0.22, 0.22), paw) - 0.034, length(q - paw - vec2(0.03, 0.0)) - 0.036));
  }
  // The tail, long, and never still while it runs.
  float tail = 9.0; vec2 l = vec2(-0.60, 0.16);
  for (float i = 1.0; i <= 9.0; i++) { float t = i / 9.0; vec2 n = vec2(-0.60 - 0.95 * t, 0.16 - 0.13 * smoothstep(0.0, 0.5, t) + (0.03 + 0.11 * run) * sin(t * 5.0 - uB.w) * t + 0.12 * up * t * t); tail = min(tail, seg(p, l, n) - mix(0.036, 0.010, t)); l = n; }
  float whisk = 9.0;
  for (float i = -1.0; i <= 1.0; i++) whisk = min(whisk, seg(h, vec2(0.68, 0.33), vec2(0.72 + 0.03 * abs(i), 0.33) + 0.20 * vec2(0.35 + 0.25 * i, -0.35 + 0.62 * i + 0.10 * sin(uTime * 21.0 + i))));
  vec2 n = side(d), ne = side(ear);
  float D = in_(d), F = in_(feet), T = in_(tail), E = in_(ear), E2 = in_(ear2), K = sat(0.6 - whisk / px) * 0.35;
  float cover = max(max(max(D, F), max(T, K)), max(E, E2));
  if (cover < 0.004) { o = vec4(0.0); return; }
  vec3 fur = vec3(0.43, 0.32, 0.22), pale = vec3(0.70, 0.62, 0.53), skin = vec3(0.72, 0.46, 0.40);
  float hair = 0.80 + 0.45 * noise(vec2(p.x * 0.5 + p.y * 0.3, p.y * 1.6 - p.x * 0.5)).r;
  float low = smoothstep(0.24, 0.10, mix(p.y, h.y - 0.13, smoothstep(0.35, 0.5, h.x) * (1.0 - up)));
  vec3 c = vec3(0.62) * (uAmb + uKey * 0.7);
  c = mix(c, lit(skin * 0.8, side(tail), 0.6), T);
  c = mix(c, lit(skin * 0.75 * (0.8 + 0.4 * smoothstep(0.0, -0.06, ear2)), side(ear2), 0.3), E2);
  c = mix(c, lit(mix(fur, pale, low) * hair, n, smoothstep(-0.20, 0.0, d)), D);
  c = mix(c, lit(skin * 0.9, side(feet), 0.6), F * (1.0 - 0.0 * D));
  c = mix(c, lit(mix(fur * 0.75, skin, smoothstep(-0.012, -0.045, ear)), ne, 0.35), E);
  c = mix(c, lit(skin, n, 0.4), smoothstep(0.034, 0.018, length(h - vec2(0.775, 0.330))));
  float eye = length(h - vec2(0.575, 0.435)) - 0.036, open = 1.0 - uB.y;
  c = mix(c, vec3(0.015), in_(max(eye, abs(h.y - 0.435) - 0.036 * open)));
  c += (uAmb + uKey) * 0.9 * open * exp(-dot(h - vec2(0.585, 0.448), h - vec2(0.585, 0.448)) / 0.00011);
  // The down round it catches the light.
  c += uKey * 0.30 * smoothstep(-0.05, 0.0, d) * max(0.0, dot(n, uTo)) * D;
  o = done(c, cover);
}`;

const ROOST = `${HEAD}
// It hangs: its feet at 0, its head at -1. uA: how far its wings are open, its eyes, its ears, of its own; uB: its breath
void main() {
  vec2 p = mine();
  float k = sin(uA.w * 7.0) * 0.05;
  float open = uA.x, breath = uB.x;
  float grip = 9.0;
  for (float s = -1.0; s <= 1.0; s += 2.0) { grip = min(grip, seg(p, vec2(0.05 * s, 0.01), vec2(0.045 * s, -0.17)) - 0.016); for (float i = -1.0; i <= 1.0; i++) grip = min(grip, seg(p, vec2(0.05 * s, 0.00), vec2(0.05 * s + 0.022 * i, 0.035)) - 0.007); }
  float body = egg(p, vec2(0.0, -0.46), vec2(0.17 + 0.012 * breath, 0.34), 0.0);
  float head = min(length((p - vec2(0.0, -0.84)) * vec2(1.0, 1.05)) - 0.115, egg(p, vec2(0.0, -0.895), vec2(0.055, 0.045), 0.0));
  float ears = 9.0, inner = 9.0;
  for (float s = -1.0; s <= 1.0; s += 2.0) {
    vec2 a = vec2(0.075 * s, -0.89), b = a + vec2(s * (0.075 + 0.03 * uA.z), -0.20 + 0.03 * uA.z * s);
    float e = cone(p, a, b, 0.062, 0.008); ears = min(ears, e); inner = min(inner, cone(p, a + vec2(0.006 * s, -0.01), b, 0.036, 0.003));
  }
  // The wings, wrapped: each from the back over the breast, its edge a long bow; the thumb at the wrist.
  float wings = 9.0, rib = 0.0, fold = 0.0;
  for (float s = -1.0; s <= 1.0; s += 2.0) {
    float wide = 0.215 + 0.10 * open + 0.010 * breath;
    vec2 q = vec2(p.x * s, p.y);
    float e = egg(q, vec2(0.070 + 0.10 * open, -0.44), vec2(wide, 0.385), -0.06 - 0.10 * open);
    e = max(e, -(q.x + 0.075 - 0.16 * open + 0.10 * smoothstep(-0.55, -0.85, q.y)));
    if (e < wings) {
      wings = e;
      float a = atan(q.x + 0.04, q.y + 0.86);
      rib = smoothstep(0.80, 1.0, cos((a - 0.05) * 21.0)) * smoothstep(-0.02, -0.06, e);
      fold = smoothstep(0.035, 0.0, q.x + 0.075 - 0.16 * open + 0.10 * smoothstep(-0.55, -0.85, q.y));
    }
    wings = min(wings, cone(q, vec2(0.17 + 0.08 * open, -0.76), vec2(0.20 + 0.10 * open, -0.84), 0.018, 0.006));
  }
  vec2 nw = side(wings), nb = side(min(body, head)), ne = side(ears);
  float W = in_(wings), B = in_(min(body, head)), E = in_(ears), G = in_(grip);
  float cover = max(max(W, B), max(E, G));
  if (cover < 0.004) { o = vec4(0.0); return; }
  float fuzz = noise(p * vec2(0.9, 0.45) + uA.w).r;
  vec3 fur = vec3(0.36, 0.235, 0.15) * (0.65 + 0.75 * fuzz), skin = vec3(0.17, 0.115, 0.10);
  vec3 c = lit(skin * 1.3, nb, 0.5);
  c = mix(c, lit(mix(skin * 1.5, vec3(0.42, 0.25, 0.21), in_(inner)), ne, 0.4), E);
  c = mix(c, lit(fur, nb, smoothstep(-0.12, 0.0, min(body, head))), B);
  // The face, upside down.
  vec2 h = p - vec2(0.0, -0.84);
  for (float s = -1.0; s <= 1.0; s += 2.0) { vec2 e = h - vec2(0.050 * s, 0.005); float r = length(e); c = mix(c, vec3(0.012), smoothstep(0.021, 0.013, r)); c += uA.y * (uAmb + uKey) * 1.4 * exp(-dot(e - vec2(0.006, 0.006), e - vec2(0.006, 0.006)) / 0.00005); c *= 1.0 - (1.0 - uA.y) * 0.4 * smoothstep(0.026, 0.02, r); }
  c = mix(c, vec3(0.05, 0.03, 0.03), smoothstep(0.018, 0.008, length((h - vec2(0.0, -0.075)) * vec2(1.0, 1.4))));
  vec3 hide = skin * (0.85 + 0.35 * fuzz) * (1.0 - 0.45 * fold) + vec3(0.10, 0.065, 0.055) * rib;
  vec3 w = lit(hide, nw, smoothstep(-0.16, 0.0, wings)) + uKey * vec3(0.20, 0.10, 0.07) * smoothstep(0.55, 1.0, dot(nw, uTo)) * smoothstep(-0.10, -0.02, wings);
  c = mix(c, w, W * (1.0 - 0.92 * in_(head)));
  o = done(c, cover);
}`;

const FEATHER = `${HEAD}
uniform vec3 uCol;
// uA: how much of its broad side is seen, how bent it is, of its own
void main() {
  vec2 p = mine();
  p.y -= uA.y * (0.25 - p.x * p.x);
  float t = p.x + 0.5, wide = max(abs(uA.x), 0.16);          // 0 the quill's end, 1 the tip
  float half_ = 0.155 * smoothstep(0.12, 0.42, t) * sqrt(sat((1.0 - t) * 3.2)) * wide;
  float v = p.y / max(half_, 1e-3);
  float split_ = smoothstep(0.45, 0.9, abs(v)) * smoothstep(0.74, 0.82, noise(vec2(t * 0.42 + 0.02 * v, uA.z)).r) * smoothstep(0.35, 0.5, t);
  float vane = max(abs(p.y) - half_, max(0.10 - t, t - 1.0));
  float V = in_(vane) * (1.0 - split_), down_ = exp(-pow(p.y / (0.075 * wide), 2.0)) * smoothstep(0.02, 0.10, t) * smoothstep(0.24, 0.14, t) * (0.35 + 0.4 * noise(p * vec2(1.6, 2.4) + uA.z).r);
  float quill = in_(abs(p.y) - mix(0.016, 0.005, t)) * step(0.0, t) * step(t, 0.96);
  float cover = max(max(V, down_), quill);
  if (cover < 0.004) { o = vec4(0.0); return; }
  float barb = 0.88 + 0.16 * sin((t * 1.0 - abs(p.y) / wide * 1.2) * 170.0);
  vec3 c = uCol * barb * mix(1.0, 0.72, smoothstep(0.45, 0.95, t)) * (p.y > 0.0 ? 1.0 : 0.86);
  c = mix(c, vec3(0.80, 0.76, 0.68), max(quill * (1.0 - 0.6 * t), down_ * (1.0 - V)));
  c *= uAmb + uKey * (0.45 + 0.55 * abs(uA.x));
  o = done(c, cover);
}`;

const EYES = `${HEAD}
// uA: which way it looks (-1 to 1), how open its eyes are, a cat's slit, of its own
uniform vec3 uCol;
void main() {
  vec2 d = P - uAt.xy; float S = uAt.z;
  float turn_ = uA.x, open = uA.y;
  vec3 c = vec3(0.0);
  for (float s = -1.0; s <= 1.0; s += 2.0) {
    // Turned away one of them is nearer the other, and goes behind the nose.
    vec2 e = d - vec2(S * (s * 2.05 * cos(turn_ * 0.9) + turn_ * 1.1), S * 0.10 * s * turn_);
    e = vec2(e.x + 0.20 * s * e.y, e.y);
    float far = smoothstep(0.75, 1.0, abs(turn_)) * step(0.0, -s * turn_);
    float lid = abs(e.y) - S * 0.80 * open * sqrt(sat(1.0 - pow(e.x / (S * 1.05), 2.0)));
    float r = length(e), in2 = sat(0.5 - max(r - S, lid) * uScale * 0.8);
    float slit = mix(smoothstep(S * 0.42, S * 0.30, r), smoothstep(S * 0.24, S * 0.12, abs(e.x) * 1.1 + max(0.0, abs(e.y) - S * 0.45)), uA.z);
    float shine = (0.55 + 0.45 * smoothstep(S, 0.0, r)) * (1.0 - 0.85 * slit);
    c += uCol * (in2 * shine + open * (0.16 * exp(-r * r / (S * S * 5.0)) + 0.035 * exp(-r / (S * 5.0)))) * (1.0 - far);
  }
  // What it is, is a little darker than the dark.
  float shape = exp(-dot(d * vec2(0.7, 1.0) - vec2(0.0, S * 1.2), d * vec2(0.7, 1.0) - vec2(0.0, S * 1.2)) / (S * S * 26.0));
  o = dithered(vec4(c * uAt.w, 0.34 * shape * uAt.w * smoothstep(0.0, 0.4, open + 0.4)));
}`;

const RING = `${HEAD}
// uA: how wide the ring is, how thick its smoke, how it lies (0 on edge, 1 round), its age 0 to 1; uB: how it wobbles
void main() {
  vec2 d = (P - uAt.xy) / uAt.z;
  float tilt = max(uA.z, 0.12);
  vec2 q = vec2(d.x, d.y / tilt);
  float a = atan(q.y, q.x), n = noise(vec2(a / 6.2832 + uB.x, uA.w * 0.35 + uB.y)).r - 0.5, m = noise(vec2(a / 6.2832 * 2.0 + uB.y, uA.w * 0.6)).g - 0.5;
  float R = uA.x * (1.0 + 0.34 * n * uA.w + 0.05 * sin(a * 2.0 + uB.x * 9.0));
  float off = length(q) - R, front = 0.5 + 0.5 * sin(a);          // the near side lies lower on the window
  float w = uA.y * (0.75 + 0.7 * m * uA.w) * mix(1.15, 0.85, front);
  float dist = off * mix(1.0, tilt, abs(sin(a)));
  // A thin roll in a wide soft one, thick here and thin there.
  float s = 0.78 * exp(-dist * dist / (w * w * 0.8)) + 0.20 * exp(-dist * dist / (w * w * 3.2));
  s *= 0.62 + 0.72 * smoothstep(0.25, 0.75, noise(vec2(a / 6.2832 * 2.0 + uB.x * 2.0, dist / w * 0.05 + uTime * 0.012)).r);
  // Rolled up on itself, it is brightest along its upper lip, and thins where the air has it.
  float curl = 0.72 + 0.5 * smoothstep(w, -w, d.y - R * tilt * sin(a)) + 0.5 * (noise(vec2(a / 6.2832 * 2.0, dist / w * 0.10 + uTime * 0.02)).r - 0.5);
  float worn = smoothstep(0.0, 0.35, 1.0 - uA.w + 1.1 * (n + 0.35) * (1.0 - uA.w) );
  float veil = 0.10 * exp(-dot(q, q) / (R * R * 0.9)) * (1.0 - uA.w);
  float k = (s * curl * worn + veil) * uAt.w;
  vec3 L = uAmb * 1.2 + uKey * 0.55;
  vec3 c = vec3(0.82, 0.80, 0.78) * mix(L, vec3(dot(L, vec3(0.3, 0.5, 0.2))), 0.45);
  o = dithered(vec4(c * k, k * 0.6));
}`;

const FIRES = `${HEAD}
// Fires on a hill: uFire: where (px), how large, how it burns now
uniform vec4 uFire[4];
void main() {
  vec2 d = P - uAt.xy; float W = uAt.z;
  float u = d.x / W, hill = 0.20 * W * exp(-u * u * 3.4) + 0.045 * W * (noise(vec2(u * 0.11 + uA.w, 0.2)).r - 0.5) + 0.018 * W * (noise(vec2(u * 0.4 + uA.w, 0.7)).r - 0.5);
  float under = smoothstep(-1.2, 1.2, d.y + hill) * smoothstep(0.34 * W, 0.02 * W, d.y) * smoothstep(1.0, 0.45, abs(u));
  vec3 c = vec3(0.0); float a = 0.62 * under;
  for (int i = 0; i < 4; i++) {
    vec4 f = uFire[i]; if (f.w <= 0.0) continue;
    vec2 e = P - f.xy; float z = f.z, r = length(e);
    // A flame no larger than a grain, its glow on the grass, its smoke lit from under.
    float lick = 0.5 + 0.5 * noise(vec2(uTime * 0.21 + float(i) * 0.3, 0.4)).r;
    vec2 g = vec2(e.x + 0.35 * z * sin(uTime * 3.1 + e.y * 0.8 + float(i)) * sat(-e.y / z), e.y + z * 0.5);
    float core = exp(-(g.x * g.x * 2.4 + g.y * g.y * (g.y < 0.0 ? 0.55 : 2.0)) / (z * z));
    float glow_ = 0.20 * exp(-r * r / (z * z * 16.0)) + 0.055 * exp(-r / (z * 9.0));
    float grass = 0.22 * exp(-(e.x * e.x + e.y * e.y * 9.0) / (z * z * 46.0)) * under;
    float y = -e.y / (z * 13.0), sway = (noise(vec2(y * 0.16 - uTime * 0.010, float(i) * 0.37)).r - 0.5) * 26.0 * y + uWind.x * 0.12 * y * y;
    float smoke = 0.055 * exp(-pow((e.x - sway) / (z * (0.6 + 2.2 * y)), 2.0)) * smoothstep(0.0, 0.12, y) * smoothstep(1.6, 0.2, y);
    c += (vec3(1.0, 0.78, 0.42) * core * 1.1 + vec3(1.0, 0.42, 0.13) * (glow_ + grass) + vec3(0.8, 0.45, 0.28) * smoke) * f.w * (0.7 + 0.5 * lick);
  }
  o = dithered(vec4(c, a) * uAt.w * band(P.x));
}`;

const MORE = { snail: SNAIL, trail: TRAIL, beetle: BEETLE, insect: INSECT, mouse: MOUSE, roost: ROOST, feather: FEATHER, eyes: EYES, ring: RING, fires: FIRES } as const;
export type Drawing = keyof typeof MORE;
export const drawings = (): Record<Drawing, Later> => Object.fromEntries(Object.entries(MORE).map(([k, f]) => [k, later(k, f)])) as Record<Drawing, Later>;
