// What is left of walls, for the zones that have them: a stretch of masonry with a broken top, flat and in one tone, and the lone hill with
// a ring of it on its head (the horizon has it too). And what lies about there: boulders, bushes, a worn way, a river's bank, a wood on its slope.

import type { Shape, Thing } from '../draw';
import type { Depth, Drawn } from '../scenes';

/** A wall of cut stone, fallen in. a: how high its left and its right end stand (part of its height), where its gate is (part of its half; over 1: none) and half how wide, px;
 *  b: a window: where (part of its half; over 1: none), how high up (part of its height); how high a course of stones is, px; its tone. */
export const masonry = (kind: number): Shape => ({
  kind, name: 'masonry', glsl: `
  vec3 masonry() {
    float seed = vHow.y, k = q.x / vBox.z, c = max(vB.z, 1.0), H = vBox.w, h = mix(vA.x, vA.y, smoothstep(-0.75, 0.75, k + (noise(vec2(k * 0.30, seed)).r - 0.5) * 1.1));
    h += (noise(vec2(k * 0.42 + seed, 0.7)).g - 0.5) * 0.30 * (1.0 - 0.6 * h);
    // It has fallen stone by stone: here a course still lies level, there it has slid. Worn, never a stair nor teeth.
    float u = uSize.y, fine = (noise(vec2(q.x / u * 2.2 + seed, 0.2)).r - 0.5) * c * 2.6 + (noise(vec2(q.x / u * 8.0, seed)).g - 0.5) * c * 1.3, top = H * h + fine, level = (floor(top / c) + smoothstep(0.55, 1.0, fract(top / c))) * c;
    // (And at its ends it goes down into its own rubble: at one of them steeper than at the other.)
    float end_ = 1.0 - abs(k), slid = mix(0.10, 0.42, hash(vec2(seed * 53.0, step(0.0, k)))); top = mix(top, level, 0.70) * (0.12 + 0.88 * pow(smoothstep(0.0, slid, end_ + 0.10 * (noise(vec2(q.x / u * 3.0, seed + 0.5)).r - 0.5)), 0.7));
    float side = vBox.z * 0.97 - (noise(vec2(q.y / u * 2.6 + seed, step(0.0, q.x) * 0.5)).r) * c * 2.4 - (noise(vec2(q.y / u * 9.0, seed)).g) * c * 0.9 - 0.10 * q.y, row = floor(q.y / c);
    float d = min(top - q.y, side - abs(q.x)); if (d < -4.0) return vec3(0.0);
    if (vA.z < 1.0) { vec2 g = vec2(q.x - vA.z * vBox.z, q.y); float spring = vA.w * 1.7, open_ = g.y < spring ? vA.w - abs(g.x) : vA.w - length(vec2(g.x, (g.y - spring) * 0.9)); d = min(d, -open_); }
    if (vB.x < 1.0) { vec2 g = vec2(q.x - vB.x * vBox.z, q.y - vB.y * H); float w = max(H * 0.042, 1.6), open_ = g.y < 0.0 ? min(w - abs(g.x), g.y + w * 3.0) : w - length(g); d = min(d, -open_); }
    // (Its joints are only a breath, and only near by.)
    float f = fract(q.x / (c * 2.1) + 0.5 * mod(row, 2.0) + 0.3 * hash(vec2(row, 3.0))), joint = smoothstep(0.0, 0.10, min(f, 1.0 - f)) * smoothstep(0.0, 0.16, min(fract(q.y / c), 1.0 - fract(q.y / c)));
    float tone = vB.w * (0.90 + 0.20 * noise(q / uSize.y * 1.1 + seed).r) * mix(1.0, 0.88 + 0.12 * joint, smoothstep(5.0, 11.0, c));
    return vec3(cov(d) * smoothstep(-0.02 * H, 0.05 * H, q.y - 0.05 * H * noise(vec2(q.x / uSize.y * 5.0, seed)).r), tone, 0.0);
  }` });

/** Weathertop: one hill by itself, a long uneven back to its left, shorter to its right, its foot gone in the haze; on its highest point, small, what is left of a ring of walls. */
export const LONE_HILL = `
  float bump_(float k, float at, float narrow) { float e = (k - at) * narrow; return exp(-e * e); }
  float back_(float k) { return 0.70 * bump_(k, 0.16, k < 0.16 ? 2.5 : 3.1) + 0.27 * bump_(k, -0.34, 3.4) + 0.15 * bump_(k, -0.72, 4.2) + 0.12 * bump_(k, 0.60, 4.0) + 0.055 * (noise(vec2(k * 0.55, 0.3)).r - 0.5) + 0.018 * (noise(vec2(k * 2.1, 0.7)).g - 0.5); }
  vec3 loneHill() {
    float k = q.x / vBox.z, H = vBox.w, x = (k - 0.13) * vBox.z / H, top = H * back_(k), rough = noise(vec2(x * 1.6, 0.35)).r - 0.5, e = (x + rough * 0.02) * 1.9;
    // The ring: a long piece that sinks, a gap where one goes in, a short piece. Broad and low: never teeth.
    float wall = 0.040 * smoothstep(-0.275, -0.255, e) * smoothstep(0.075, 0.050, e) + 0.026 * smoothstep(-0.255, -0.235, e) * smoothstep(-0.02, -0.15, e) + 0.046 * smoothstep(0.120, 0.136, e) * smoothstep(0.275, 0.235, e);
    wall += rough * 0.014 * step(0.02, wall);
    float d = top + H * wall - q.y, deep = max(top - q.y, 0.0) / H, wall_ = smoothstep(-1.0, 1.0, q.y - top);
    float slope = (0.07 + 0.09 * smoothstep(0.34, 0.66, noise(vec2(k * 1.3 + deep * 0.4, 0.45 + deep * 0.9)).r)) * smoothstep(0.70, 0.10, deep);
    return vec3(cov(d) * smoothstep(0.02, 0.34, q.y / H), mix(slope, 0.09, wall_), 0.0);
  }`;

/** A bridge of dark stone with low arches, the middle one the widest, a low wall along its way. a: half the middle arch, half an outer one (0: there is only one), half a pier, px; its tone. b: how high the arches spring from their piers, how much they rise over that, px. */
export const span = (kind: number): Shape => ({
  kind, name: 'span', glsl: `
  vec3 span() {
    float x = abs(q.x), k = x / vBox.z, way = vBox.w * (1.0 - 0.12 * k * k), mid = vA.x + vA.z, outer = step(mid, x) * step(0.5, vA.y), r = mix(vA.x, vA.y, outer), c = outer * (mid + vA.z + vA.y), e = (x - c) / r;
    float under = vB.x * (1.0 - 0.10 * outer) + vB.y * mix(1.0, 0.78, outer) * (1.0 - e * e), inside = min(r - abs(x - c), under - q.y), d = min(min(way - q.y, vBox.z - x), -inside);
    // (Its way goes as a line under the low wall.)
    float line = smoothstep(1.6, 0.6, abs(way - vBox.w * 0.17 - q.y) / max(uSize.y / 1440.0, 0.5));
    return vec3(cov(d), vA.w * (0.90 + 0.20 * noise(q / uSize.y * 1.4).r) * (1.0 - 0.55 * line), 0.0);
  }` });
/** Such a bridge, and what the water has of it: hardly more than a shade. */
export function bridge(o: Drawn, d: Depth, kind: number, X: number, y: number, half: number, tall: number, a: readonly [number, number, number], b: readonly [number, number], tone = 0.10): void {
  const { u } = o, t = { kind, half, tall, seed: 0.4, a: [a[0] * u, a[1] * u, a[2] * u, tone] as [number, number, number, number], b: [b[0] * u, b[1] * u, 0, 0] as [number, number, number, number] };
  o.put({ ...d, air: 0.84, low: 0.78 }, X, y, { ...t, tall, mirror: true, soft: 7 * u }), o.put(d, X, y, t);
}

/** A boulder, or a flat stone: one tone, deep in the ground. */
export const boulder = (kind: number): Shape => ({
  kind, name: 'boulder', glsl: `
  vec3 boulder() {
    float k = q.x / vBox.z, a = abs(k), seed = vHow.y, top = vBox.w * pow(max(1.0 - pow(a, 2.6), 0.0), 0.55) * (0.86 + 0.16 * sin(k * 2.6 + seed * 7.0)) + (noise(vec2(k * 0.22 + seed, 0.3)).r - 0.5) * vBox.w * 0.34 * (1.0 - a), d = min((top - q.y) * 0.8, (1.0 - a) * vBox.z);
    return vec3(cov(d) * smoothstep(-0.06, 0.14, q.y / vBox.w - 0.10 * noise(vec2(q.x / uSize.y * 6.0, seed)).r), vA.x * (0.88 + 0.24 * noise(q / uSize.y * 1.6 + seed).r), 0.0);
  }` });

/** A bush, or some grown together: low, wide at its foot, its edge of leaves; one tone. */
export const scrub = (kind: number): Shape => ({
  kind, name: 'scrub', glsl: `
  vec3 scrub() {
    float seed = vHow.y, u = uSize.y, k = q.x / vBox.z + 0.12 * (noise(vec2(q.y / u * 1.6, seed)).r - 0.5), S = vBox.w / u, x = q.x / u;
    // Round heads beside each other, each of its own height, and leaves at the edge of them.
    float heads = 0.62 * noise(vec2(x / S * 0.10 + seed, 0.3)).r + 0.38 * noise(vec2(x / S * 0.24 + seed, 0.7)).g, top = vBox.w * pow(max(1.0 - k * k, 0.0), 0.55) * (0.66 + 0.50 * smoothstep(0.20, 0.80, heads)), d = (top - q.y) * 0.7;
    float leaf = (noise(q / u * 5.0 + seed).r - 0.5) * 1.1 + (noise(q / u * 16.0 + seed).g - 0.5) * 1.2, rim = min(vBox.w * 0.16, u * 0.0042);
    return vec3(smoothstep(-rim - vHow.z, rim + vHow.z, d + leaf * rim * 1.6) * smoothstep(-0.10, 0.16, q.y / vBox.w - 0.12 * leaf), vA.x * (0.8 + 0.4 * sat(q.y / vBox.w)), 0.0);
  }` });

/** The side of a river's bed: turf, and along the water the stone that it has cut through. a: which way it runs out (1: to the left), how much of it is stone, in how much of its length it rises. */
export const bank = (kind: number): Shape => ({
  kind, name: 'bank', glsl: `
  vec3 bank() {
    float k = 0.5 + 0.5 * vA.x * q.x / vBox.z, u = uSize.y, seed = vHow.y, top = vBox.w * smoothstep(0.0, vA.z, k) * (0.92 + 0.16 * (noise(vec2(q.x / u * 1.1 + seed, 0.2)).r - 0.5)), d = top - q.y;
    float bend = noise(q / u * vec2(1.4, 2.0) + seed).r, face = top * vA.y * (0.45 + 1.0 * noise(vec2(q.x / u * 0.9, seed)).g), layers = noise(vec2(q.x / u * 0.8, q.y / u * 7.0 + bend * 0.5)).b;
    return vec3(cov(d * 0.8) * step(-2.0, q.y), mix(0.20 + 0.16 * bend, 0.13 + 0.09 * layers, smoothstep(3.0, -3.0, q.y - face)) + 0.06 * smoothstep(5.0, 0.0, d), 0.0);
  }` });

/** A hillside that is all wood: crowns of every size against the sky, and under them the wood goes on, hardly told apart. a, b: as draw.ts's hill, but a's last: where no trees stand, X (0: they do everywhere); more: how large a crown is, px, how light it is, how much its rows are told apart. */
export const hanger = (kind: number): Shape => ({
  kind, name: 'hanger', glsl: `
  // How high the crowns stand over a line there (parts of a crown), and which crown it is.
  vec2 crowns(float x, float row) {
    float i = floor(x), top = -9.0, who = 0.0;
    for (int k = -1; k < 2; k++) {
      float n = i + float(k); vec2 h = hash2(vec2(n, row + 3.0)), g = hash2(vec2(n + 51.0, row + 7.0)); float e = (x - n - 0.15 - 0.7 * h.x) / (0.55 + 0.75 * h.y), t = 1.25 * g.x * g.x + 0.55 * h.y - 0.9 * e * e; if (t > top) { top = t; who = g.y; }
    }
    return vec2(top, who);
  }
  vec3 hanger() {
    float u = vB.w, X = (uSize.x - (vBox.x + q.x)) / u, S = vMore.y, seed = vB.x;
    float line = vBox.w * 0.5 + vA.x * (0.5 * sin(X * 0.0021 * vA.y + vB.x) + 0.3 * sin(X * 0.0053 * vA.y + vB.y) + 0.2 * sin(X * 0.0113 * vA.y + vB.z)) + (noise(vec2(X * 0.0032, vB.x)).r - 0.5) * vA.z;
    float y = (q.y - line) / u / S; if (y > 3.0) return vec3(0.0);
    vec2 p = vec2(X, q.y / u) / S; float fray = (noise(p * 0.17 + seed).r - 0.5) * 0.55 + (noise(p * 0.55 + seed).g - 0.5) * 0.42 + (noise(p * 1.7 + seed).r - 0.5) * 0.20;
    vec2 c = crowns(p.x, 1.0); if (vA.w > 0.0) { float bare = exp(-pow(abs(X - vA.w) / 150.0, 4.0)); c.x *= 1.0 - 0.94 * bare; fray *= 1.0 - 0.6 * bare; } float d = (c.x + fray - y) * S * u * 0.7, tone = vMore.z * (0.85 + 0.3 * c.y);
    // Row under row, each before the last one: a breath of light on its heads, no more.
    for (int r = 1; r < 6; r++) {
      float n = float(r); vec2 b = crowns(p.x * (1.0 - 0.05 * n) + n * 3.7, 1.0 + n); float in_ = b.x + fray - y - n * (1.05 + 0.12 * n);
      tone = mix(tone, vMore.z * (0.80 + 0.40 * b.y * vMore.w + 0.30 * vMore.w * smoothstep(0.55, 0.0, in_)), smoothstep(-0.05, 0.12, in_));
    }
    return vec3(cov(d), tone * smoothstep(0.62, 0.30, sat(-y / 14.0) * 0.6), 0.0);
  }` });
/** Such a hillside: as `o.hill`. `bare`: about that X no trees stand. */
export function wooded(o: Drawn, d: Depth, kind: number, size: number, light = 0.16, rows = 0.7, bare = 0): void {
  o.hill(d);
  const h = o.things.at(-1)!;
  // (Room over the line for its crowns.)
  Object.assign(h, { kind, a: [h.a![0], h.a![1], h.a![2], bare], more: [0, size, light, rows] });
}

/** A way over open land, from one's feet to where it is lost. a: where it ends (x from its foot's middle), how far it winds, half its width at the foot, px; how light it is. */
export const track = (kind: number): Shape => ({
  kind, name: 'track', glsl: `
  vec3 track() {
    float t = sat(q.y / vBox.w), k = 1.0 - t, mid = vA.x * (1.0 - k * k) + vA.y * sin(t * 5.0) * k * t * 2.0, w = vA.z * (0.030 + 0.970 * pow(k, 1.6)), x = (q.x - mid) / w;
    float n = noise(vec2(x * 0.10, log(k + 0.06) * 0.8)).r, d = (1.0 - abs(x) + 0.30 * (n - 0.5)) * w, ruts = smoothstep(0.34, 0.06, abs(abs(x) - 0.44)) * smoothstep(8.0, 40.0, w);
    return vec3(smoothstep(-0.12 * w - 0.6, 0.14 * w + 0.6, d) * smoothstep(1.0, 0.92, t) * 0.92, vA.w * (0.86 + 0.40 * n - 0.26 * ruts), 0.0);
  }` });

type Put = Partial<Thing>;
export interface Ruin { left?: number; right?: number; gate?: readonly [number, number]; window?: readonly [number, number]; course?: number; tone?: number }
/** A piece of it, `half` px to each side of X, its foot at y. */
export function ruin(o: Drawn, d: Depth, kind: number, X: number, y: number, half: number, tall: number, seed: number, r: Ruin = {}, more: Put = {}): void {
  o.put(d, X, y, { kind, half, tall, seed, a: [r.left ?? 0.9, r.right ?? 0.4, r.gate?.[0] ?? 2, (r.gate?.[1] ?? 0) * o.u], b: [r.window?.[0] ?? 2, r.window?.[1] ?? 0, (r.course ?? tall * 0.06) * o.u, r.tone ?? 0.18], ...more });
}
