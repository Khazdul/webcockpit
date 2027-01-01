// What the Elves of the west have built, for the zones by the gulf: a tall white tower that is read as one at a glance (a foot, a door, a gallery, a roof or
// battlements), a grey ship, a quay of cut stone. Flat, each of one colour.

import type { Shape } from '../draw';
import type { Depth, Drawn } from '../scenes';

/** For a zone's `shapes`. a: half its width at its foot, px, how high its gallery is (part of its height), its top (0: a flat roof behind battlements, 1: a pointed roof, 2: a lamp under that), how wide its door is (part of its foot; 0: none is seen);
 *  b: its tone, its roof's, how many of its windows are lit (0 to 1). */
export const whiteTower = (kind: number): Shape => ({
  kind, name: 'whiteTower', glsl: `
  vec3 whiteTower() {
    float H = vBox.w, W = vA.x, x = abs(q.x), y = q.y, t = y / H, g = vA.y, sharp = step(0.5, vA.z), beam = step(1.5, vA.z), d, roof = -99.0, lamp = 0.0, dark = 0.0;
    float shaft = W * (mix(1.0, 0.70, sat(t / g)) + 0.42 * exp(-max(t, 0.0) / 0.035)), ring = W * 1.02, gy = g * H, thick = max(H * 0.016, 1.5), wall = max(H * 0.026, 2.0);
    d = min(shaft - x, gy - y);
    // The gallery: it widens under its floor, and has a low wall with openings.
    float under = gy - y, corbel = min(mix(ring, W * 0.70, smoothstep(0.0, thick * 2.6, under)) - x, y - gy + thick * 2.6), rail = min(ring - x, min(y - gy, gy + wall - y)); d = max(d, max(min(corbel, gy - y + 1.0), rail));
    // Over it the tower goes on, slimmer.
    float w2 = W * 0.52, top = H * mix(0.93, 0.80, sharp), up = min(w2 * mix(1.0, 0.92, sat((y - gy) / (top - gy))) - x, min(y - gy + 1.0, top - y)); d = max(d, up);
    if (sharp < 0.5) {
      float crown = W * 0.74, c = min(mix(crown, w2 * 0.92, smoothstep(0.0, thick * 2.4, top - y)) - x, min(y - top + thick * 2.4, top + wall * 0.7 - y)), tooth = abs(fract(q.x / (crown * 0.5) + 0.5) - 0.5) * crown * 0.5;
      d = max(d, max(c, min(min(crown - x, crown * 0.150 - tooth), min(y - top, top + wall * 1.7 - y))));
    } else {
      float k = sat((y - top) / (H * 0.985 - top)), eaves = W * 0.66; roof = min((eaves * pow(1.0 - k, 1.25) + 0.35 - x) * 0.9, min(y - top + 1.0, H - y)); d = max(d, roof);
    }
    // Its door, its windows: few, each over the last one a little to the side.
    if (vA.w > 0.0) { float dw = W * vA.w, dh = dw * 3.4, e = y < dh - dw ? dw - x : dw - length(vec2(x, y - dh + dw)); dark = max(dark, cov(e)); }
    for (int i = 0; i < 4; i++) {
      float n = float(i); vec2 e = q - vec2(W * 0.26 * sin(n * 2.3 + vHow.y * 9.0) * step(n, 2.5), n > 2.5 ? mix(gy, top, 0.58) : gy * (0.30 + 0.22 * n)); float ww = max(W * 0.085, 0.8), hole = cov(min(ww - abs(e.x), ww * 2.3 - abs(e.y))), on = step(hash(vec2(n, vHow.y * 31.0)), vB.z);
      dark = max(dark, hole * (1.0 - on)); lamp += on * (hole * 0.9 + 0.10 * exp(-dot(e, e) / (W * W * 0.16)));
    }
    if (beam > 0.5) { vec2 e = vec2(q.x, y - top + W * 0.55); float glass = min(W * 0.34 - abs(e.x), W * 0.46 - abs(e.y)); lamp += cov(glass) + 0.30 * exp(-dot(e, e) / (W * W * 1.4)); }
    float a = cov(d), shade = 1.0 - 0.10 * smoothstep(thick * 5.0, 0.0, under - thick * 2.0) * step(thick * 1.6, under), tone = vB.x * shade * (0.965 + 0.035 * q.x / W);
    return vec3(max(a, beam * 0.22 * exp(-dot(vec2(q.x, y - top + W * 0.55), vec2(q.x, y - top + W * 0.55)) / (W * W * 2.0)) * step(0.5, lamp)), mix(mix(tone, vB.x * 0.30, dark * 0.85), vB.y, cov(roof)) , lamp);
  }` });
export interface White { wide?: number; gallery?: number; top?: 0 | 1 | 2; door?: number; tone?: number; roof?: number; lit?: number; mirror?: boolean }
/** Such a tower, `wide`: half its foot, part of its height. */
export function tower(o: Drawn, d: Depth, kind: number, X: number, y: number, tall: number, seed: number, { wide = 0.075, gallery = 0.66, top = 1, door = 0, tone = 0.96, roof = 0.34, lit = 0.5, mirror = false }: White = {}): void {
  const t = { kind, half: tall * wide * 1.6 + 6, tall, seed, a: [tall * wide * o.u, gallery, top, door] as [number, number, number, number], b: [tone, roof, lit, 0] as [number, number, number, number] };
  if (mirror) o.put(d, X, y, { ...t, mirror: 'below', soft: 2.4 * o.u });
  o.put(d, X, y, t);
}

/** A ship of the Grey Havens, seen from its side, its prow (a swan's neck) to the left. a: its sails (0: furled along their yards, 1: set), its tone, its sails', a lamp at its stern. */
export const greyShip = (kind: number): Shape => ({
  kind, name: 'greyShip', glsl: `
  float line_(vec2 p, vec2 a, vec2 b, float w) { vec2 v = b - a; return w - length(p - a - v * sat(dot(p - a, v) / dot(v, v))); }
  vec3 greyShip() {
    float W = vBox.z, H = vBox.w, S = W * 0.86; vec2 p = q / S; float h = H / S, x = p.x, deck = 0.155 + 0.10 * x * x + 0.10 * smoothstep(0.62, 1.0, x), keel = 0.13 * pow(abs(x), 5.0) - 0.02;
    float hull = min(min(deck - p.y, p.y - keel) * 0.9, 0.98 - abs(x));
    // The neck goes up from the prow, and back, and the head looks forward.
    float ny = sat((p.y - 0.10) / 0.36), nx = -0.93 - 0.10 * sin(ny * 3.0) + 0.09 * ny * ny, neck = min(mix(0.070, 0.026, ny) - abs(x - nx), min(p.y - 0.08, 0.46 - p.y)), head = 0.040 - length((p - vec2(-0.875, 0.455)) * vec2(0.75, 1.0)), bill = min(0.014 - abs(p.y - 0.452 - (x + 0.92) * 0.12), min(-0.89 - x, x + 0.985));
    float body = max(hull, max(neck, max(head, bill))), rope = -9.0, sail = -9.0, thin = 0.7 / S * uSize.y / 1440.0;
    for (int i = 0; i < 2; i++) {
      float n = float(i), m = mix(0.10, -0.46, n), top = h * mix(0.985, 0.78, n), y0 = 0.27 + 0.02 * n, y1 = top * (vA.x > 0.5 ? 0.90 : 0.76), half_ = mix(0.36, 0.24, n);
      body = max(body, min(mix(0.017, 0.007, sat(p.y / top)) - abs(x - m), min(p.y - 0.1, top - p.y)));
      rope = max(rope, max(line_(p, vec2(m, top * 0.95), vec2(m + 0.40 - 0.04 * n, 0.20), thin), line_(p, vec2(m, top * 0.95), vec2(m - 0.40, 0.20), thin)));
      if (vA.x > 0.5) {
        // Full, but in a light wind: broad under, narrow above, its foot in a bow.
        float v = sat((p.y - y0) / (y1 - y0)), c = m - 0.035 - 0.05 * sin(v * 3.14), w = half_ * mix(1.0, 0.52, v * v), e = (x - c) / w; sail = max(sail, min((1.0 - abs(e)) * w, min(p.y - y0 - 0.05 * (1.0 - e * e), y1 - p.y - 0.02 * e * e)));
      } else {
        // (Tied up under the yard, a little thicker in places.)
        float w = half_ * 0.92, e = (x - m) / w; sail = max(sail, min((1.0 - abs(e)) * w, (0.024 + 0.006 * sin(e * 17.0)) * sqrt(max(1.0 - e * e * 0.7, 0.0)) - abs(p.y - y1 - 0.10 * (x - m) - 0.012 * e * e)));
      }
    }
    { vec2 f = p - vec2(0.10, h * 0.965); sail = max(sail, min(0.020 * (1.0 - f.x / 0.20) - abs(f.y + 0.012 * sin(f.x * 26.0)), min(f.x, 0.20 - f.x))); }
    vec2 l = p - vec2(0.90, 0.40); float post = line_(p, vec2(0.90, 0.28), vec2(0.90, 0.38), 0.006), glow = vA.w * (smoothstep(0.024, 0.010, length(l)) + 0.16 * exp(-dot(l, l) * 160.0));
    float b = cov(max(body, post) * S), s = cov(sail * S), r = cov(rope * S) * 0.55, strake = smoothstep(0.012, 0.004, abs(deck - 0.030 - p.y)) * cov(hull * S);
    return vec3(max(max(b, s), max(r, 0.4 * glow)), mix(vA.y * (1.0 - 0.28 * strake), vA.z, s * (1.0 - cov(max(neck, head) * S))), glow);
  }` });
export function ship(o: Drawn, d: Depth, kind: number, X: number, y: number, half: number, { sails = 0, tall = 1.5, tone = 0.72, cloth = 0.96, lamp = 1, mirror = true } = {}): void {
  const t = { kind, half: half * 1.16, tall: half * tall, seed: 0.4, a: [sails, tone, cloth, lamp] as [number, number, number, number] };
  if (mirror) o.put(d, X, y, { ...t, mirror: 'below', soft: 2.4 * o.u });
  o.put(d, X, y, t);
}

/** A quay: cut stone down into the water, a flat stone along its edge, a stair in it. a: its tone, how high a course is, px, where its stair is (x from its middle, px; over its half: none), and half that. */
export const quayside = (kind: number): Shape => ({
  kind, name: 'quayside', glsl: `
  vec3 quayside() {
    float down = vBox.w - q.y, d = min(down, vBox.z - abs(q.x)), c = max(vA.y, 1.0), row = floor(down / c), f = fract(q.x / (c * 2.6) + 0.5 * mod(row, 2.0) + 0.3 * hash(vec2(row, 3.0))), joint = smoothstep(0.0, 0.07, min(f, 1.0 - f)) * smoothstep(0.0, 0.16, min(fract(down / c), 1.0 - fract(down / c)));
    float tone = vA.x * (0.74 + 0.10 * noise(q / uSize.y * 1.2).r) * mix(1.0, 0.86 + 0.14 * joint, smoothstep(5.0, 10.0, c)), lid = smoothstep(c * 0.55 + 0.7, c * 0.55 - 0.7, down), e = abs(q.x - vA.z);
    if (e < vA.w) { float s = (q.x - vA.z + vA.w) / (2.0 * vA.w), step_ = floor(s * 6.0) / 6.0; tone *= mix(0.72, 1.0, step(q.y, vBox.w * (1.0 - step_))); }
    return vec3(cov(d), mix(tone, vA.x, lid), 0.0);
  }` });
