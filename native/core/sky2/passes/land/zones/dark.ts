// What is black and sharp: towers that end in horns, walls with teeth, dead trees. For the zones that have them.

import type { Shape } from '../draw';
import { type Depth, type Drawn, dice } from '../scenes';

/** For a zone's `shapes`. a: half its width at the foot, how high its top floor stands, px; how much it narrows; how far its horns bend out (part of its width). b: a lit slit's height (part of the tower; 0: none), how bright, how light the stone, how many horns (3 to 5). */
export const horned = (kind: number): Shape => ({
  kind, name: 'horned', glsl: `
  vec3 horned() {
    float t = sat(q.y / vA.y), x = abs(q.x), w = vA.x * (1.0 - vA.z * t) + vA.x * 0.16 * exp(-t * 14.0), head = vA.y * 0.90, up = q.y - head;
    // It widens a little under its top floor; the horns stand on that.
    float out_ = w * (1.0 + 0.24 * smoothstep(0.0, vA.y * 0.05, up)), d = min(out_ - x, vA.y - q.y), s = (q.y - vA.y) / max(vBox.w - vA.y, 1.0);
    if (s > -0.2) for (int i = 0; i < 5; i++) {
      if (float(i) >= vB.w) break;
      float k = vB.w < 1.5 ? 0.0 : float(i) / (vB.w - 1.0) * 2.0 - 1.0, len_ = 0.62 + 0.38 * abs(k), at = k * vA.x * (1.0 - vA.z) * 0.98 * (1.0 + vA.w * s * s), wide = vA.x * (1.0 - vA.z) * 0.34 * (1.0 - s / len_);
      d = max(d, min(wide - abs(q.x - at), (len_ - s) * vBox.w));
    }
    float u = uSize.y / 1440.0, n = noise(vec2(q.x / u * 0.012 + vHow.y, q.y / u * 0.0022)).r;
    vec2 e = vec2(max(vA.x * 0.055, 0.8 * u), max(vA.x * 0.34, 3.0 * u)), f = abs(vec2(q.x, q.y - vA.y * vB.x)); float slit = vB.x > 0.0 ? smoothstep(1.2 * u, -0.6 * u, max(f.x - e.x * (1.0 - 0.8 * smoothstep(0.2, 1.0, (q.y - vA.y * vB.x) / e.y)), f.y - e.y)) : 0.0;
    return vec3(cov(d) * step(-1.0, q.y), vB.z * (0.85 + 0.3 * n), slit * vB.y);
  }` });
export function horns(o: Drawn, d: Depth, kind: number, X: number, y: number, half: number, floor: number, tall: number, seed: number, { narrow = 0.3, bend = 0.5, lit = 0, fire = 0.8, stone = 0.10, many = 4 } = {}): void {
  o.put(d, X, y, { kind, half: half * (1.3 + bend), tall, seed, a: [half * o.u, floor * o.u, narrow, bend], b: [lit, fire, stone, many] });
}

/** A long wall with sharp teeth. a: from tooth to tooth, how high a tooth is, px; a gate: its x from the middle, half its width, px (0: none; then the first is over how many px each end goes off into the haze). b: fire behind the gate's bars, how light the stone, how high the gate is, px. */
export const teeth = (kind: number): Shape => ({
  kind, name: 'teeth', glsl: `
  vec3 teeth() {
    float u = uSize.y / 1440.0, i = floor(q.x / vA.x), f = abs(q.x / vA.x - i - 0.5), h = hash(vec2(i, vHow.y * 31.0)), top = vBox.w - vA.y + vA.y * (0.72 + 0.28 * h) * sat(1.0 - f * 2.4);
    float d = min(top - q.y, vBox.z - abs(q.x)), gate = 0.0, bars = 0.0;
    if (vA.w > 0.0) {
      // A pointed arch, and bars down it.
      float x = abs(q.x - vA.z) / vA.w, head = vB.z * (1.0 - 0.42 * x * x * (0.6 + 0.4 * x)); gate = smoothstep(1.2 * u, -1.2 * u, max((x - 1.0) * vA.w, q.y - head));
      float step_ = vA.w * 0.36, bar = abs(fract((q.x - vA.z) / step_) - 0.5) * step_, rail = abs(fract(q.y / (vB.z * 0.27)) - 0.5) * vB.z * 0.27; bars = smoothstep(2.0 * u, 3.4 * u, min(bar, rail));
    }
    float n = noise(vec2(q.x / u * 0.004 + vHow.y, q.y / u * 0.010)).r, low = exp(-q.y / max(vB.z * 0.8, 1.0)), tone = vB.y * (0.85 + 0.3 * n);
    float seen = vA.w > 0.0 || vA.z <= 0.0 ? 1.0 : smoothstep(0.0, 1.0, (vBox.z - abs(q.x)) / vA.z);
    return vec3(cov(d) * step(-1.0, q.y) * seen, mix(tone, 0.0, gate), vB.x * gate * bars * (0.25 + 0.75 * low));
  }` });

/** A limb of a dead tree: from its one end to the other in a crooked line, thinner all the way. a: how far it goes to the side and up, half its width at both ends, px; b: how far it bends, how far it wanders, how light, how far its box goes past it. */
export const limb = (kind: number): Shape => ({
  kind, name: 'limb', glsl: `
  vec3 limb() {
    vec2 v = vA.xy, p = q - vec2(-v.x * 0.5, vB.w + max(-v.y, 0.0)); float L = max(length(v), 1.0); v /= L;
    float s = vHow.y * 6.283, along = dot(p, v), t = clamp(along / L, 0.0, 1.0), off = vB.x * 4.0 * t * (1.0 - t) + vB.y * (0.6 * sin(t * 6.283 + s) + 0.4 * sin(t * 12.57 + s * 2.3) - 0.6 * sin(s) - 0.4 * sin(s * 2.3));
    float w = mix(vA.z, vA.w, t) * (1.0 + 0.44 * (noise(vec2(along / max(vA.z, 1.0) * 0.050 + vHow.y, vHow.y)).r - 0.5)), y = dot(p, vec2(-v.y, v.x)) - off, d = w - length(vec2(along - t * L, y));
    // Old wood: long cracks, and a breath of light on what looks up.
    float crack = noise(vec2(along / max(vA.z, 3.0) * 0.022 + vHow.y, y / max(w, 1.0) * 0.10 + vHow.y * 3.0)).b, look = sat(y / max(w, 0.6) * (v.x < 0.0 ? -1.0 : 1.0) * 0.5 + 0.5);
    return vec3(cov(d), vB.z * (0.75 + 0.45 * look) * mix(1.0, 0.55 + 0.9 * smoothstep(0.35, 0.75, crack), smoothstep(4.0, 9.0, vA.z)), 0.0);
  }` });
interface Bare {
  /** 0: it forks half way up; 1: it leans, its top is broken off, and most of its boughs go to the one side; 2: three stems from low down. */
  form?: 0 | 1 | 2;
  light?: number;
  /** Half its trunk's width, as a part of its height. */
  thick?: number;
  /** How often its boughs part (2: small ones, 3). */
  parts?: number;
  /** Turned about. */
  turned?: boolean;
  /** As its own reflection, from `y` down. */
  mirror?: boolean | 'below';
}
/** A dead tree, limb by limb: every bough goes on in another direction than it came, parts in two, and ends in thin twigs, some broken off. */
export function dead(o: Drawn, d: Depth, kind: number, X: number, y: number, tall: number, seed: number, { form = 0, light = 0.10, thick = 0.034, parts = 3, turned = false, mirror = false }: Bare = {}): void {
  const r = dice(Math.round(seed * 997) + 7), { u } = o, side = turned ? -1 : 1, deep = mirror ? 0.8 : 1;
  /** From (x, up) by `len` at `turn` from upright; gives its end. */
  const lay = (x: number, up: number, turn: number, len: number, w0: number, w1: number): [number, number] => {
    const [dx, dy] = [Math.sin(turn) * len * side, Math.cos(turn) * len * deep], bend = (r() - 0.5) * len * 0.16, wander = len * 0.035, m = w0 * 1.3 + Math.abs(bend) + wander * 2 + 1, low = Math.min(up, up + dy) - m;
    o.put(d, X - x - dx / 2, mirror ? y + low : y - low, { kind, half: Math.abs(dx) / 2 + m, tall: Math.abs(dy) + 2 * m, seed: r(), a: [dx * u, dy * u, w0 * u, w1 * u], b: [bend * u, wander * u, light, m * u], ...(mirror ? { mirror, soft: 3 * u } : {}) });
    return [x + dx, up + dy];
  };
  /** A bough: some lengths, each another way; `more` times it parts. */
  const go = (x: number, up: number, turn: number, len: number, w: number, more: number): void => {
    const n = more > 0 ? 3 : 2;
    let [px, py, t, wide] = [x, up, turn, w];
    for (let i = 0; i < n; i++) {
      // (To and fro, and on the whole up again: it has sought the light.)
      t = t * 0.90 + (i % 2 ? 1 : -1) * (0.16 + 0.34 * r()) * (turn < 0 ? -1 : 1);
      const last = i === n - 1, to = Math.max(0.42, wide * (last && more <= 0 ? (r() < 0.3 ? 0.55 : 0.15) : 0.74));
      [px, py] = lay(px, py, t, (len / n) * (0.8 + 0.4 * r()), Math.max(0.6, wide), to);
      wide = to;
      if (more > 0 && !last && r() < 0.8) go(px, py, t + (r() < 0.5 ? -1 : 1) * (0.55 + 0.5 * r()), len * (0.34 + 0.26 * r()), wide * 0.55, more - 1);
    }
    if (more > 0) go(px, py, t + 0.34 + 0.3 * r(), len * 0.46, wide * 0.80, more - 1), go(px, py, t - 0.30 - 0.4 * r(), len * 0.36, wide * 0.62, more - 1);
  };
  const w = tall * thick, p = mirror ? Math.max(1, parts - 1) : parts;
  // Its foot, and two roots that hold on.
  if (!mirror) lay(0, w * 1.5, 2.05, w * 3.1, w * 0.80, w * 0.10), lay(0, w * 1.4, -2.15, w * 2.6, w * 0.80, w * 0.10), lay(-w * 0.2, w * 1.1, 2.9, w * 1.1, w * 0.7, w * 0.3);
  let [x, up] = lay(0, w * 1.05, 0.04, w * 1.6, w * 1.12, w * 1.02);
  if (form === 0) {
    [x, up] = lay(x, up, 0.20, tall * 0.19, w * 1.02, w * 0.92), [x, up] = lay(x, up, -0.12, tall * 0.17, w * 0.92, w * 0.80);
    go(x, up, 1.05, tall * 0.27, w * 0.40, p - 1);
    go(x, up, -0.46, tall * 0.44, w * 0.66, p), go(x, up, 0.34, tall * 0.52, w * 0.60, p);
  } else if (form === 1) {
    [x, up] = lay(x, up, 0.26, tall * 0.24, w * 1.02, w * 0.90);
    go(x, up, 1.10, tall * 0.40, w * 0.44, p - 1);
    [x, up] = lay(x, up, 0.06, tall * 0.18, w * 0.90, w * 0.76), go(x, up, 0.98, tall * 0.42, w * 0.46, p);
    [x, up] = lay(x, up, 0.34, tall * 0.14, w * 0.76, w * 0.64), go(x, up, -0.70, tall * 0.24, w * 0.34, p - 1), go(x, up, 0.72, tall * 0.30, w * 0.42, p - 1);
    // What is left of its top.
    [x, up] = lay(x, up, 0.12, tall * 0.13, w * 0.62, w * 0.44), lay(x, up, 0.02, tall * 0.045, w * 0.26, w * 0.05);
  } else {
    [x, up] = lay(x, up, -0.10, tall * 0.11, w * 1.02, w * 0.98);
    go(x, up, -0.62, tall * 0.58, w * 0.62, p), go(x, up, 0.12, tall * 0.70, w * 0.66, p), go(x, up, 0.86, tall * 0.50, w * 0.50, p);
  }
}

/** Still water in the ground, seen flat: a dark rim, and in it the pale of the sky. a: how pale. */
export const pool = (kind: number): Shape => ({
  kind, name: 'pool_', glsl: `
  vec3 pool_() {
    vec2 p = vec2(q.x / vBox.z, q.y / vBox.w * 2.0 - 1.0); float an = noise(vec2(p.x * 0.16 + vHow.y, p.y * 0.10 + vHow.y)).r - 0.5, l = 1.0 - length(p) + an * 0.75, e = 2.0 * vHow.z / vBox.w;
    return vec3(smoothstep(0.0, e + 0.04, l), mix(0.05, vA.x, smoothstep(0.03, 0.16 + e, l - 0.10 * step(0.0, p.y))), 0.0);
  }`
});
