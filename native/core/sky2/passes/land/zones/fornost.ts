// Fornost Erain, the old capital of the north, and the downs about it: a city wall that goes from one side of the sight to the other, a breach in it with light behind; a black castle on
// its cliff over the pale roofs of those who have come back; the King's Road of square white stones, cracked and crooked; round granite, and chalk that shines out of the grass.

import { sst } from '../../../../../../src/weather/worker/env';
import { type Shape, WATER } from '../draw';
import { grass } from '../places';
import { type Depth, Drawn, type Hearth, type Made, SHORE, dice } from '../scenes';
import { manse } from './manse';
import { boulder, scrub } from './ruin';
import { lea, turf } from './turf';
import type { Zone } from './zone';

const TURF = 32, CURTAIN = 33, DRUM = 34, FLAGS = 35, HALL = 36, CHALK = 38, BED = 39, SCRUB = 40, STONE = 41, CLIFF = 42, KEEP = 43, DOME = 37, MANSE = 44;
const SHAPES: readonly Shape[] = [
  turf(TURF), scrub(SCRUB), boulder(STONE), manse(MANSE),
  // A city's wall, high and long, one tone. a: how broad a merlon with its gap is, px; where it is broken through (from its middle, px) and half how wide (0: nowhere); its tone. b: how many of its merlons are gone;
  // a gate's arch: where, px, half how wide (0: none).
  { kind: CURTAIN, name: 'curtain', glsl: `
  vec3 curtain() {
    float u = uSize.y / 1440.0, c = vA.x, H = vBox.w, s = vHow.y, x = q.x, walk = H - c * 0.62, side = vBox.z - abs(x);
    float n = floor(x / c), f = (fract(x / c) - 0.5) * c, sunk = c * 0.9 * smoothstep(0.58, 0.72, noise(vec2(x / u * 0.0011 + s, 0.4)).r), top = walk - sunk;
    float d = top - q.y, m = min(c * 0.29 - abs(f), H - sunk - c * 0.12 * hash(vec2(n, s * 7.0)) - q.y); if (hash(vec2(n, s * 31.0)) < vB.x) m = -9.0; d = max(d, m);
    if (vA.z > 0.0) {
      // Fallen in down to its rubble, stone by stone: no two sides alike.
      float e = abs(x - vA.y + (noise(vec2(q.y / H * 0.35, s + step(vA.y, x) * 0.5)).r - 0.5) * vA.z * 0.9) - vA.z * (0.62 + 0.55 * q.y / H), course = c * 0.42; e += (hash(vec2(floor(q.y / course), step(vA.y, x))) - 0.5) * course * 1.3;
      float heap_ = H * 0.26 * (0.4 + noise(vec2(x / u * 0.0013 + s, 0.8)).r) * smoothstep(vA.z * 1.7, vA.z * 0.4, abs(x - vA.y)) - q.y; d = max(min(d, e), heap_);
    }
    if (vB.z > 0.0) { vec2 g = vec2(x - vB.y, q.y); float spring = vB.z * 1.5; d = min(d, -(g.y < spring ? vB.z - abs(g.x) : vB.z - length(vec2(g.x, (g.y - spring) * 0.86)))); }
    float row = floor(q.y / (c * 0.42)), joint = smoothstep(0.0, 0.12, abs(fract(q.y / (c * 0.42)) - 0.5) * 2.0);
    return vec3(cov(min(d, side)) * smoothstep(-0.02 * H, 0.04 * H, q.y - 0.05 * H * noise(vec2(x / u * 0.0050, s)).r), vA.w * (0.86 + 0.28 * noise(q / u * 0.0011 + s).r) * mix(1.0, 0.90 + 0.10 * joint, smoothstep(16.0, 30.0, c)), 0.0);
  }` },
  // A round tower of it, a little wider under its parapet. a: how broad a merlon is, px; how much of its height has fallen (0: none); its tone; how much light is in its window.
  { kind: DRUM, name: 'drum', glsl: `
  vec3 drum() {
    float H = vBox.w, W = vBox.z, c = vA.x, s = vHow.y, u = uSize.y, neck = H - c * 2.4, top = H - c * 0.62, w = W * 0.86 + W * 0.05 * exp(-q.y / (H * 0.10)); if (vA.y <= 0.0) w = mix(w, W, smoothstep(neck - c * 0.5, neck, q.y));
    float d = min(w - abs(q.x), top - q.y), f = (fract(q.x / c + 0.5) - 0.5) * c; d = max(d, min(min(c * 0.29 - abs(f), H - q.y), w - abs(q.x)));
    if (vA.y > 0.0) { float k = q.x / W, at = H * (1.0 - vA.y * (0.55 + 0.45 * sin(k * 1.7 + s * 9.0))) + (noise(vec2(k * 0.30, s)).g - 0.5) * H * 0.14; at = mix(at, floor(at / (c * 0.5)) * c * 0.5, 0.6); d = min(w - abs(q.x), at - q.y); }
    vec2 g = abs(vec2(q.x - W * 0.10, q.y - H * 0.66)) - vec2(W * 0.085, W * 0.20); float win = smoothstep(0.8, -0.8, max(g.x, g.y)), a = cov(d);
    return vec3(a * smoothstep(-0.02 * H, 0.03 * H, q.y), vA.z * (0.88 + 0.24 * noise(q / u * 1.3 + s).r) * (1.0 - 0.6 * win), a * vA.w * (win * 0.8 + 0.10 * exp(-dot(g, g) / (W * W * 0.10)) * step(0.0, max(g.x, g.y))));
  }` },
  // The King's Road: square white stones, cracked and out of their places, grass where they are gone. a: as ruin.ts's track.
  { kind: FLAGS, name: 'flags', glsl: `
  vec3 flags() {
    float t = sat(q.y / vBox.w), k = 1.0 - t, mid = vA.x * (1.0 - k * k) + vA.y * sin(t * 3.6) * k * t * 2.0, w = vA.z * (0.045 + 0.955 * pow(k, 1.6)), x = (q.x - mid) / w; if (abs(x) > 1.3) return vec3(0.0);
    float v = log(k + 0.045) * 6.4, r = floor(v), cx = x * 2.1 + 0.5 * mod(r, 2.0) + (hash(vec2(r, 5.0)) - 0.5) * 0.3, c = floor(cx); vec2 h = hash2(vec2(c + 3.0, r + 40.0)), f = vec2(fract(cx), fract(v)) - 0.5 - (h - 0.5) * 0.10; float an = (h.x - 0.5) * 0.34; f = vec2(f.x + f.y * an, f.y - f.x * an * 0.6);
    float crack = abs(f.x * (h.y - 0.3) * 2.0 + f.y * 0.7 + (h.x - 0.5) * 0.3 + (noise(q / uSize.y * 9.0).r - 0.5) * 0.10), stone_ = smoothstep(0.0, 0.07, min(0.45 - abs(f.x), 0.44 - abs(f.y))) * step(0.16 + 0.42 * pow(abs(x), 3.0), h.y) * (1.0 - 0.7 * step(h.x, 0.35) * smoothstep(0.035, 0.010, crack));
    float a = mix(stone_, 0.62, smoothstep(0.42, 0.70, t)) * smoothstep(1.16, 0.94, abs(x)) * smoothstep(1.0, 0.94, t);
    return vec3(a * 0.92, vA.w * (0.74 + 0.36 * h.y), 0.0);
  }` },
  // A hall of the Dúnedain: heavy walls with stout piers against them, a roof steep and dark that comes far down, and in the middle a porch as high as a house with its door deep in it, and light in there.
  // a: its tone, how much light. (No columns, no low gable: that is a temple of the south.)
  { kind: HALL, name: 'hall', glsl: `
  vec3 hall() {
    float H = vBox.w, W = vBox.z, x = abs(q.x), u = uSize.y / 1440.0, eaves = H * 0.33, ridge = H * 0.86, up = (q.y - eaves) / (ridge - eaves), sag = H * 0.018 * (1.0 - pow(q.x / W, 2.0)), tone = vA.x, lamp = 0.0;
    float wall = min(W * 0.93 - x, eaves + 2.0 * u - q.y), roof = min((W * 0.985 - W * 0.17 * max(up, 0.0) - x) * 0.9, min(ridge - sag - q.y, q.y - eaves + H * 0.035)), d = max(wall, roof), course = floor(q.y / (H * 0.062)), block = hash(vec2(floor(q.x / (H * 0.13) + 0.5 * mod(course, 2.0)), course));
    float stone_ = tone * (0.84 + 0.24 * block), slate = tone * (0.44 + 0.16 * noise(vec2(q.x / u * 0.0018 + floor(q.y / (H * 0.040)) * 0.31, vHow.y)).r); tone = roof > 0.0 ? slate : stone_;
    // The piers, broad at the foot, not all as far from each other.
    float p0 = min(abs(x - W * 0.40), min(abs(x - W * 0.63), abs(x - W * 0.90))), pier = min(W * 0.030 + W * 0.022 * sat(1.0 - q.y / (H * 0.24)) - p0, H * 0.29 - q.y); if (pier > 0.0) tone = stone_ * 1.18; d = max(d, pier);
    // Slits between them.
    vec2 g = vec2(min(abs(x - W * 0.515), abs(x - W * 0.765)), q.y - H * 0.175); float slit = smoothstep(0.7, -0.7, max(g.x - W * 0.0085, abs(g.y) - H * 0.050)); tone *= 1.0 - 0.6 * slit; lamp += slit * 0.55 * step(0.0, q.x) * step(q.y, eaves);
    // The porch.
    float pw = W * 0.235, pe = H * 0.42, pr = H * 0.98, c = pw / sqrt(pw * pw + (pr - pe) * (pr - pe)), e = (pr - (pr - pe) * x / pw - q.y) * c, porch = min(pw - x, e), cope = min(min(e + H * 0.030, H * 0.022 - e), pw + H * 0.035 - x); if (porch > 0.0) { tone = stone_ * 1.10; lamp = 0.0; } if (cope > 0.0) tone = slate * 0.9; d = max(d, max(porch, cope));
    // Its door: arch in arch, each darker, and the light at the bottom of it.
    float spring = H * 0.24, a_ = q.y < spring ? x : length(vec2(x, (q.y - spring) * 0.82)), door = W * 0.140; for (int i = 0; i < 3; i++) if (a_ < door * (1.0 - 0.17 * float(i))) tone = vA.x * (0.72 - 0.22 * float(i));
    float in_ = smoothstep(1.0, -1.0, a_ - door * 0.50); tone = mix(tone, vA.x * 0.18, in_); lamp += vA.y * (in_ * (0.30 + 0.55 * smoothstep(H * 0.34, 0.0, q.y)) + (1.0 - in_) * step(a_, door) * 0.10);
    float a = cov(d) * step(-1.0, q.y); return vec3(a, tone, a * lamp);
  }` },
  // A cliff that stands by itself, broad, its sides steep and broken, its top uneven. a: how much narrower it is at the top (part of its half), its tone; how far its top falls to the left.
  { kind: CLIFF, name: 'cliff', glsl: `
  vec3 cliff() {
    float u = uSize.y / 1440.0, H = vBox.w, W = vBox.z, s = vHow.y, t = q.y / H, side = step(0.0, q.x), n = noise(vec2(q.y / u * 0.00083 + s, side * 0.5 + s)).r - 0.5, n2 = noise(vec2(q.y / u * 0.0027, side * 0.5 + s + 0.3)).g - 0.5;
    float ledge = t + 0.10 * n, st = floor(ledge * 3.2 + side * 0.4 + s), f = fract(ledge * 3.2 + side * 0.4 + s), in_ = (st + smoothstep(0.62, 1.0, f) - side * 0.4 - s) / 3.2, w = W * (1.0 - vA.x * clamp(in_, 0.0, 1.0) + 0.10 * n + 0.035 * n2);
    float top = H * (0.93 + vA.z * q.x / W + 0.10 * (noise(vec2(q.x / u * 0.00091 + s, 0.4)).r - 0.5) + 0.030 * (noise(vec2(q.x / u * 0.0041, s)).g - 0.5)), d = min(w - abs(q.x), (top - q.y) * 0.9);
    float bed = noise(vec2(q.x / u * 0.0006 + s, (q.y + 0.10 * q.x) / u * 0.0075)).b, crack = smoothstep(0.64, 0.80, noise(vec2(q.x / u * 0.0043 + 0.02 * sin(q.y / H * 5.0), q.y / u * 0.0005 + s)).g);
    return vec3(cov(d), vA.y * (0.74 + 0.52 * bed) * (1.0 - 0.40 * crack), 0.0);
  }` },
  // The castle as one sees it from below: a great square keep, a slender round tower by it, walls and roofs in steps, all one black mass. a: its tone, how much light is in its windows.
  { kind: KEEP, name: 'keep', glsl: `
  float box_(vec2 p, float x, float w, float h, float batter) { return min(w + batter * max(h - p.y, 0.0) - abs(p.x - x), h - p.y); }
  vec3 keep() {
    vec2 p = q / vBox.w; float d = box_(p, 0.0, 0.70, 0.24, 0.05); d = max(d, box_(p, -0.36, 0.13, 0.36, 0.02)); d = max(d, box_(p, 0.10, 0.17, 0.66, 0.025)); d = max(d, box_(p, 0.41, 0.15, 0.42, 0.02));
    d = max(d, box_(p, -0.13, 0.075, 0.82, 0.015)); d = max(d, min((0.985 - p.y) * 0.42 - abs(p.x + 0.13), p.y - 0.80)); d = max(d, box_(p, 0.63, 0.06, 0.33, 0.02)); d = max(d, box_(p, -0.62, 0.07, 0.31, 0.02));
    // (Roofs, low, on what is lower.)
    d = max(d, min((0.52 - p.y) * 1.5 - abs(p.x - 0.41), p.y - 0.41)); d = max(d, min((0.45 - p.y) * 1.4 - abs(p.x + 0.36), p.y - 0.35)); d = max(d, box_(p, 0.10, 0.185, 0.67, 0.0) - step(p.y, 0.635));
    float lamp = 0.0; vec3 w[4]; w[0] = vec3(0.05, 0.50, 0.0); w[1] = vec3(0.17, 0.34, 0.0); w[2] = vec3(-0.13, 0.70, 0.0); w[3] = vec3(0.40, 0.31, 0.0);
    for (int i = 0; i < 4; i++) { vec2 g = abs(p - w[i].xy) - vec2(0.010, 0.022); lamp += smoothstep(0.006, -0.004, max(g.x, g.y)) * 0.8 + 0.10 * exp(-dot(g, g) * 900.0); }
    float a = cov(d * vBox.w * 0.9); return vec3(a, vA.x, a * lamp * vA.y);
  }` },
  // Granite that the weather has made round: one great bald back, and through it slanting cracks, as far apart as they like. a: how much of its height is lost to the left, its tone, how the cracks slant.
  { kind: DOME, name: 'dome', glsl: `
  vec3 dome() {
    float u = uSize.y / 1440.0, H = vBox.w, W = vBox.z, s = vHow.y, k = q.x / W, y = q.y / H, crack = 0.0, notch = 0.0;
    for (int i = 0; i < 4; i++) {
      float n = float(i); vec2 h = hash2(vec2(n + 2.0, s * 43.0)); float x0 = -0.74 + 0.42 * n + 0.34 * (h.x - 0.5), x = k - x0 - vA.z * (0.7 + 0.6 * h.y) * y - 0.13 * (noise(vec2(y * 0.24, s + n * 0.27)).r - 0.5), wide = 0.004 + 0.014 * h.y * y;
      crack = max(crack, smoothstep(wide + 0.006, wide * 0.4, abs(x)) * smoothstep(0.05 + 0.2 * h.x, 0.3 + 0.2 * h.x, y)); notch += (0.012 + 0.020 * h.y) * exp(-pow(x / 0.016, 2.0)) + 0.17 * (h.x - 0.45) * smoothstep(-0.035, 0.035, x);
    }
    float top = H * (pow(max(1.0 - k * k, 0.0), 1.15) * (0.92 + vA.x * k) - notch * (1.0 - k * k) + 0.10 * (noise(vec2(k * 0.33 + s, 0.4)).r - 0.5) * (1.0 - k * k)), d = min((top - q.y) * 0.75, (1.0 - abs(k)) * W);
    float skin = noise(vec2(q.x / u * 0.0007 + s, (q.y + 0.35 * q.x) / u * 0.0022)).r, stain = smoothstep(0.62, 0.85, noise(vec2(q.x / u * 0.0050 + s, q.y / u * 0.0004)).g);
    return vec3(cov(d) * step(0.0, q.y), vA.y * (0.80 + 0.40 * skin) * (1.0 - 0.22 * stain) * (1.0 - 0.78 * crack), 0.0);
  }` },
  // Chalk where the turf has slid off a down: white, its upper edge sharp under the grass, downwards gone in it. a: its tone, how much its upper edge falls to the left.
  { kind: CHALK, name: 'chalk', glsl: `
  vec3 chalk() {
    float u = uSize.y / 1440.0, s = vHow.y, k = q.x / vBox.z, H = vBox.w, top = H * (0.80 + vA.y * k + 0.20 * (noise(vec2(q.x / u * 0.0021 + s, 0.3)).r - 0.5)) * pow(max(1.0 - k * k, 0.0), 0.22), low = H * (0.10 + 0.75 * abs(k) * abs(k) + 0.75 * (noise(vec2(q.x / u * 0.0040 + s, 0.8)).g - 0.35)), d = top - q.y;
    float runs = noise(vec2((q.x + q.y * 0.25 * k) / u * 0.0072, q.y / u * 0.0012 + s)).g; return vec3(cov(d) * smoothstep(low - H * 0.22, low + H * 0.26, q.y + H * 0.3 * (runs - 0.5)) * smoothstep(1.0, 0.86, abs(k)), vA.x * (0.93 + 0.14 * runs), 0.0);
  }` },
  // A brook's bed without its brook: it winds from one's feet away between low banks, all pale stones. a: where it ends (x from its foot's middle), how far it winds, half its width at the foot, px; its tone.
  { kind: BED, name: 'bed_', glsl: `
  vec3 bed_() {
    float t = sat(q.y / vBox.w), k = 1.0 - t, wide = pow(k, 1.5), mid = vA.x * (1.0 - k * k) + vA.y * sin(6.2 * sqrt(t) + 0.4) * wide, w = vA.z * (0.035 + 0.965 * wide), x = (q.x - mid) / w, a = 0.0, tone = vA.w * 0.62; if (abs(x) > 1.4) return vec3(0.0);
    float edge_ = 1.0 - abs(x) + 0.34 * (noise(vec2(q.x / uSize.y * 1.1, t * 1.7)).r - 0.5); a = smoothstep(-0.04, 0.10, edge_);
    // Stones of every size, flat, each in one tone.
    float v = log(k + 0.06) * 13.0; for (int r = -1; r < 2; r++) for (int j = -1; j < 2; j++) {
      float row = floor(v) + float(r), c = floor(x * 4.5) + float(j); vec2 h = hash2(vec2(c + 9.0, row + 60.0)), g = hash2(vec2(row + 60.0, c + 31.0)), p = vec2(x * 4.5 - c - 0.2 - 0.6 * h.x, v - row - 0.2 - 0.6 * h.y) / (vec2(0.62, 0.50) * (0.35 + 0.65 * g.x)); float in_ = smoothstep(1.0, 0.80, dot(p, p));
      tone = mix(tone, vA.w * (0.70 + 0.50 * g.y), in_ * smoothstep(0.75, 0.40, t));
    }
    float bank = smoothstep(0.30, 0.0, edge_) * step(0.0, x * sign(vA.y)); return vec3(a * smoothstep(1.0, 0.93, t), tone * (1.0 - 0.55 * bank), 0.0);
  }` },
];
const NEAR: Depth = { base: 1420, rise: 18, waves: 1.0, air: 0.04, low: 0.10, pool: 80, soft: 0.8, phase: [2.0, 3.0, 4.4] };
const flat = (y: number, air: number, low = air + 0.12, pool = 90): Depth => ({ base: y, rise: 0, air, low, pool, soft: 0.8 + air * 1.2, phase: [0, 0, 0] });
const bush = (o: Drawn, d: Depth, X: number, y: number, half: number, tall: number, tone = 0.10): void => o.put(d, X, y, { kind: SCRUB, half, tall, seed: (X * 0.173) % 1, a: [tone, 0, 0, 0] });
const stone = (o: Drawn, d: Depth, X: number, y: number, half: number, tall: number, tone = 0.22): void => o.put(d, X, y, { kind: STONE, half, tall, seed: (X * 0.137) % 1, a: [tone, 0, 0, 0] });
const wall = (o: Drawn, d: Depth, X: number, y: number, half: number, tall: number, c: number, { seed = 0.4, breach = [0, 0], tone = 0.20, gone = 0.3, gate = [0, 0] }: { seed?: number; breach?: readonly [number, number]; tone?: number; gone?: number; gate?: readonly [number, number] } = {}): void =>
  o.put(d, X, y, { kind: CURTAIN, half, tall, seed, a: [c * o.u, breach[0] * o.u, breach[1] * o.u, tone], b: [gone, gate[0] * o.u, gate[1] * o.u, 0] });
const drum = (o: Drawn, d: Depth, X: number, y: number, half: number, tall: number, c: number, fallen = 0, tone = 0.20, lit = 0): void => o.put(d, X, y, { kind: DRUM, half, tall, seed: (X * 0.0171) % 1, a: [c * o.u, fallen, tone, lit] });

/** The castle on its cliff over the city, black and whole. X: the cliff's middle; y: its foot; k: how large. */
function castle(o: Drawn, d: Depth, X: number, y: number, k: number, lit: number): void {
  // (No teeth on it: from here one sees only how it stands.)
  const top = y - 208 * k, tone = 0.08;
  o.put(d, X + 10 * k, top + 26 * k, { kind: KEEP, half: 150 * k, tall: 190 * k, seed: 0.4, a: [tone, lit, 0, 0] });
  o.put(d, X, y + 24 * k, { kind: CLIFF, half: 250 * k, tall: 256 * k, seed: 0.37, a: [0.34, 0.11, 0.05, 0] });
}

/** 0: under the castle's cliff the roofs of the new town, pale stone, a tower at the gate; 1: the hall, its door deep and lit. */
function town(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o, r = dice(3011 + seat), hearths: Hearth[] = [];
  const house = (d: Depth, X: number, y: number, w: number, h: number, roof: number, lit: number, smokes = false): void => {
    // (Low roofs of slate: nothing of Bree's.)
    const cx = (r() < 0.5 ? -1 : 1) * w * (0.16 + 0.2 * r()), top = h + roof + 12;
    o.put(d, X, y, { kind: MANSE, half: w * 0.62, tall: top + 6, seed: 0.1 + 0.8 * r(), a: [w * u, h * u, roof * u, 0], b: [cx * u, w * 0.045 * u, top * u, lit], more: [0, w > 150 ? 0.62 : 0.45, 0, 0] });
    if (smokes) hearths.push({ x: W - X * u + cx * u, y: (y - top) * u, size: w * u, air: d.air, seed: r() });
  };
  o.hill({ base: 1150, rise: 40, waves: 0.8, air: 0.78, low: 0.96, pool: 90, soft: 2.7, phase: [2.4 + seat, 1.2, 0.2] });
  if (seat === 0) {
    castle(o, flat(1236, 0.34, 0.72, 240), 330, 1236, 1.16, 0.5);
    for (const [X, w, h, roof] of [[60, 70, 34, 22], [150, 90, 40, 26], [260, 64, 32, 20], [470, 80, 40, 24], [560, 60, 30, 20], [700, 96, 44, 28], [830, 66, 32, 20], [980, 84, 40, 24], [1130, 70, 34, 22], [1290, 90, 38, 26], [1460, 74, 36, 22]] as const) house(flat(1270, 0.40, 0.56, 60), X, 1262 + 10 * r(), w, h, roof, 0.30);
    const m = flat(1330, 0.24, 0.40, 90);
    lea(o, { ...flat(1256, 0.38, 0.40, 60), rise: 6 }, TURF, 0.30, 0.4);
    wall(o, m, 1300, 1326, 560, 92, 20, { gone: 0.1, tone: 0.30 }), drum(o, m, 742, 1328, 40, 156, 17, 0, 0.30, 0.8);
    for (const [X, w, h, roof] of [[96, 130, 74, 36], [178, 170, 58, 42], [520, 190, 62, 46], [620, 110, 84, 32]] as const) house(m, X, 1322 + 12 * r(), w, h, roof, 0.45, w > 140);
    const n = flat(1400, 0.10, 0.20, 80);
    lea(o, { ...flat(1318, 0.24, 0.16, 100), rise: 6 }, TURF, 0.30, 0.4);
    for (const [X, w, h, roof] of [[262, 170, 96, 44], [388, 236, 70, 54], [668, 150, 62, 42], [-6, 210, 74, 52], [842, 250, 80, 58], [1010, 160, 104, 44], [1330, 230, 70, 54], [1500, 160, 92, 44]] as const) house(n, X, 1404 + 8 * r(), w, h, roof, 0.4, w > 200);
  } else {
    wall(o, flat(1262, 0.52, 0.70, 90), 900, 1262, 1000, 150, 26, { gone: 0.12, tone: 0.24 }), drum(o, flat(1262, 0.50, 0.68, 90), 640, 1264, 44, 214, 20, 0, 0.24, 0.5), drum(o, flat(1262, 0.50, 0.68, 90), 60, 1264, 40, 196, 20, 0, 0.24);
    const m = flat(1330, 0.24, 0.36, 90);
    lea(o, { ...flat(1286, 0.36, 0.20, 90), rise: 5 }, TURF, 0.32, 0.3);
    for (const [X, w, h, roof] of [[40, 170, 92, 42], [720, 150, 96, 38], [822, 200, 66, 46], [1100, 160, 62, 40], [1420, 210, 72, 46]] as const) house(m, X, 1336 + 8 * r(), w, h, roof, 0.4, w > 170);
    const c = flat(1380, 0.12, 0.20, 90);
    o.put(c, 372, 1384, { kind: HALL, half: 252, tall: 280, seed: 0.4, a: [0.40, 0.95, 0, 0] });
    // (The square before it, paved.)
    lea(o, { ...flat(1374, 0.14, 0.12, 60), rise: 3 }, TURF, 0.36, 0.3);
  }
  lea(o, { ...NEAR, base: 1426, rise: 6 }, TURF, 0.18);
  return { things: o.things, hearths };
}

/** 0: the city's wall and the breach in it; 1: the downs, white where the chalk comes out; 2: a dry brook between brush and boulders. */
function open(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o, t = seat * 1.7;
  o.hill({ base: 1146, rise: 40, waves: 0.8, air: 0.76, low: 0.96, pool: 90, soft: 2.6, phase: [2.4 + t, 1.2, 0.2] });
  if (seat === 0) {
    // (Behind it, in the light, the cliff with the castle.)
    castle(o, flat(1250, 0.62, 0.90, 200), 402, 1250, 0.62, 0);
    const w = flat(1330, 0.20, 0.34, 170);
    drum(o, w, 1040, 1354, 62, 360, 26, 0.24, 0.14), wall(o, w, 700, 1350, 1100, 282, 32, { seed: 0.23, breach: [298, 128], tone: 0.15, gone: 0.72 });
    for (const [X, y, half, tall] of [[640, 1096, 44, 26], [226, 1096, 34, 20], [1290, 1096, 50, 26]] as const) bush(o, { ...w, low: 0.22 }, X, y, half, tall, 0.12);
    const c: Depth = { base: 1330, rise: 20, waves: 0.8, air: 0.16, low: 0.32, pool: 90, soft: 1.0, phase: [1.4, 4.0, 2.2], rough: 6 };
    lea(o, c, TURF, 0.36);
    for (const [X, y, half, tall] of [[470, 10, 34, 24], [508, 14, 16, 11], [330, 12, 24, 15], [560, 40, 40, 24], [900, 24, 44, 24]] as const) stone(o, { ...c, air: 0.13, low: 0.20 }, X, o.ground(c, X) / u + y, half, tall, 0.30);
    bush(o, { ...c, air: 0.13, low: 0.20 }, 206, o.ground(c, 206) / u + 14, 62, 40);
  } else if (seat === 1) {
    lea(o, { base: 1206, rise: 60, waves: 0.7, air: 0.54, low: 0.88, pool: 100, soft: 1.8, phase: [0.4, 2.0, 1.2] }, TURF, 0.32);
    // A long back, and its side open to the white.
    const b: Depth = { base: 1282, rise: 118, waves: 0.56, air: 0.30, low: 0.66, pool: 150, soft: 1.2, phase: [0.95, 0.4, 2.0] }, y = (X: number): number => o.ground(b, X) / u;
    lea(o, b, TURF, 0.34);
    for (const [X, down, half, tall, s, tilt] of [[420, 112, 210, 104, 0.31, 0.10], [118, 74, 70, 44, 0.77, -0.12], [800, 60, 90, 40, 0.52, 0.16]] as const) o.put({ ...b, air: 0.24, low: 0.44, base: y(X) + down }, X, y(X) + down, { kind: CHALK, half, tall, seed: s, a: [0.98, tilt, 0, 0] });
    const c: Depth = { base: 1360, rise: 44, waves: 0.8, air: 0.17, low: 0.44, pool: 110, soft: 1.0, phase: [3.2, 1.6, 0.6], rough: 5 };
    lea(o, c, TURF, 0.34);
    for (const [X, half, tall] of [[640, 70, 36], [560, 34, 22], [230, 54, 30], [1150, 90, 40]] as const) bush(o, { ...c, air: 0.13, low: 0.26 }, X, o.ground(c, X) / u + 12, half, tall);
  } else {
    lea(o, { base: 1200, rise: 40, waves: 0.8, air: 0.54, low: 0.86, pool: 90, soft: 1.8, phase: [0.8, 3.0, 2.0] }, TURF, 0.34);
    const c: Depth = { base: 1252, rise: 14, waves: 0.8, air: 0.34, low: 0.30, pool: 60, soft: 1.2, phase: [1.4, 4.0, 2.2] };
    for (const [X, half, tall] of [[120, 110, 52], [290, 70, 36], [640, 90, 44], [860, 130, 54], [1200, 150, 50], [1500, 100, 46]] as const) bush(o, { ...c, air: 0.32, low: 0.46 }, X, o.ground(c, X) / u + 14, half, tall);
    lea(o, c, TURF, 0.34);
    Object.assign(o.things.at(-1)!, { air: 0.38, low: 0.10, foot: 1430 * u, pool: 190 * u });
    o.put({ ...c, air: 0.30, low: 0.09 }, 430, 1444, { kind: BED, half: 620, tall: 194, seed: 0.3, foot: 1430 * u, pool: 190 * u, a: [-60 * u, 330 * u, 210 * u, 0.74] });
    for (const [X, y, half, tall, air] of [[206, 1330, 62, 58, 0.17], [150, 1336, 28, 22, 0.17], [742, 1320, 50, 40, 0.18], [1060, 1360, 90, 72, 0.12]] as const) stone(o, flat(y, air, air + 0.06, 50), X, y, half, tall, 0.20);
    for (const [X, y, half, tall, air] of [[30, 1376, 120, 84, 0.10], [1000, 1386, 150, 76, 0.09]] as const) bush(o, flat(y, air, air + 0.06, 50), X, y, half, tall);
  }
  lea(o, { ...NEAR, phase: [2.0 + t, 3.0, 4.4] }, TURF, 0.20);
  grass(o, 3031 + seat, 54, (X) => 0.5 + 0.5 * Math.sin(X * 0.0051 + t));
  return { things: o.things };
}

/** The King's Road, and at its end the gate between its two towers. */
function road(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o;
  o.hill({ base: 1150, rise: 50, waves: 0.8, air: 0.76, low: 0.96, pool: 90, soft: 2.6, phase: [4.2, 1.2, 3.0] });
  const g = flat(1252, 0.42, 0.62, 110);
  wall(o, g, 760, 1252, 1100, 118, 19, { seed: 0.31, tone: 0.15, gone: 0.6, breach: [-560, 90] });
  drum(o, { ...g, air: 0.36, low: 0.54 }, 452, 1254, 36, 214, 15, 0.14, 0.13), drum(o, { ...g, air: 0.36, low: 0.54 }, 330, 1254, 36, 196, 15, 0, 0.13);
  wall(o, { ...g, air: 0.37, low: 0.54 }, 391, 1254, 34, 158, 15, { seed: 0.6, tone: 0.13, gone: 0.2, gate: [0, 22] });
  const c: Depth = { base: 1250, rise: 6, waves: 0.7, air: 0.40, low: 0.10, pool: 190, soft: 1.2, phase: [1.4, 4.0, 2.2] };
  lea(o, c, TURF, 0.34);
  Object.assign(o.things.at(-1)!, { air: 0.42, low: 0.10, foot: 1430 * u, pool: 190 * u });
  o.put({ ...c, air: 0.34, low: 0.08 }, 470, 1444, { kind: FLAGS, half: 520, tall: 196, seed: 0.3, foot: 1430 * u, pool: 190 * u, a: [79 * u, 190 * u, 210 * u, 0.74] });
  // Some stones of it lie beside it, and what was a wayside pillar.
  for (const [X, y, half, tall, air] of [[640, 1330, 34, 18, 0.19], [692, 1338, 18, 10, 0.18], [214, 1310, 26, 14, 0.21], [820, 1386, 50, 28, 0.09]] as const) stone(o, flat(y, air, air + 0.05, 40), X, y, half, tall, 0.34);
  for (const [X, y, half, tall, air] of [[118, 1330, 90, 50, 0.18], [980, 1340, 120, 60, 0.16], [1400, 1330, 100, 50, 0.18]] as const) bush(o, flat(y, air, air + 0.06, 50), X, y, half, tall);
  lea(o, { ...NEAR, base: 1430, rise: 8 }, TURF, 0.18);
  grass(o, 3047, 50, (X) => 0.12 + 0.88 * sst(150, 330, Math.abs(X - 470)));
  return { things: o.things };
}

/** 0: granite the weather has made round, one below the other; 1: the castle on its cliff, from the path up to it. */
function heights(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o;
  o.hill({ base: 1110, rise: 70, waves: 0.9, air: 0.76, low: 0.96, pool: 120, soft: 2.8, phase: [2.2 + seat, 0.9, 1.4] });
  if (seat === 0) {
    const dome = (y: number, air: number, X: number, half: number, tall: number, s: number, fall: number, slant: number): void => o.put(flat(y, air, air + 0.34, tall * 0.75), X, y + 44, { kind: DOME, half, tall, seed: s, a: [fall, 0.17, slant, 0] });
    dome(1200, 0.62, 700, 460, 170, 0.61, 0.10, 0.3), dome(1200, 0.60, 1250, 500, 230, 0.23, -0.12, -0.3);
    lea(o, { base: 1214, rise: 40, waves: 0.8, air: 0.52, low: 0.88, pool: 100, soft: 1.7, phase: [0.8, 3.0, 2.0] }, TURF, 0.34);
    // The large one, and lower ones that lean on it; they go down one below the other, as if to be trod on by giants.
    dome(1330, 0.33, 170, 480, 440, 0.47, 0.06, 0.22), dome(1334, 0.26, 560, 330, 220, 0.29, -0.10, 0.20), dome(1336, 0.30, 1460, 460, 320, 0.83, 0.10, -0.2);
    const c: Depth = { base: 1338, rise: 50, waves: 0.9, air: 0.18, low: 0.46, pool: 120, soft: 1.0, phase: [3.0, 1.7, 0.8], rough: 6 }, y = (X: number): number => o.ground(c, X) / u;
    lea(o, c, TURF, 0.34);
    for (const [X, down, half, tall] of [[600, 26, 40, 28], [420, 30, 66, 44], [368, 40, 26, 16], [1010, 26, 60, 38]] as const) stone(o, { ...c, air: 0.13, low: 0.22 }, X, y(X) + down, half, tall, 0.24);
  } else {
    castle(o, flat(1330, 0.24, 0.66, 330), 340, 1330, 1.32, 0.5);
    const c: Depth = { base: 1350, rise: 40, waves: 0.8, air: 0.17, low: 0.40, pool: 110, soft: 1.0, phase: [3.4, 1.7, 0.8], rough: 6 };
    lea(o, c, TURF, 0.34);
    for (const [X, half, tall] of [[620, 60, 36], [240, 80, 44], [980, 100, 46]] as const) bush(o, { ...c, air: 0.13, low: 0.24 }, X, o.ground(c, X) / u + 14, half, tall);
  }
  lea(o, { ...NEAR, phase: [0.4 + seat, 2.8, 1.1] }, TURF, 0.20);
  grass(o, 3057 + seat, 42, (X) => 0.5 + 0.5 * Math.sin(X * 0.0049 + seat));
  return { things: o.things };
}

/** The gorge that has filled: clear cold water between backs of granite. */
function water(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o, at = SHORE * 1440;
  o.hill({ base: at - 40, rise: 40, waves: 0.8, air: 0.80, low: 0.96, pool: 90, soft: 2.8, phase: [1.0, 1.2, 0.2] });
  const dome = (y: number, air: number, X: number, half: number, tall: number, s: number, fall: number, slant: number, mirror = true): void => {
    for (const m of mirror ? [true, false] : [false]) o.put(flat(y, m ? air * 0.5 : air, m ? air + 0.10 : air + 0.32, tall * 0.7), X, y, { kind: DOME, half, tall, seed: s, a: [fall, 0.16, slant, 0], mirror: m, ...(m ? { soft: 2.4 * u } : {}) });
  };
  // (Behind one another, their sides sloping into the water, so that it bends out of sight between them.)
  dome(at + 4, 0.64, 560, 380, 180, 0.71, 0.08, 0.3, false), dome(at + 4, 0.56, 960, 480, 280, 0.33, -0.08, -0.34, false);
  o.things.push({ kind: WATER, x: W / 2, y: H, half: W / 2 + 20, tall: H * (1 - SHORE), seed: 0, soft: 1.6, air: 0.96, low: 0.10, foot: H, pool: 1 });
  dome(at + 16, 0.40, 330, 380, 270, 0.47, 0.10, 0.24), dome(at + 34, 0.22, 10, 460, 470, 0.19, 0.04, 0.24), dome(at + 44, 0.19, 1420, 700, 540, 0.87, -0.06, -0.24);
  for (const [X, y, half, tall] of [[470, at + 40, 36, 20], [520, at + 48, 16, 9], [820, at + 90, 60, 30]] as const) for (const m of [true, false]) o.put(flat(y, 0.14, 0.2, 40), X, y, { kind: STONE, half, tall, seed: (X * 0.137) % 1, a: [0.18, 0, 0, 0], mirror: m });
  return { things: o.things };
}

type Three = [number, number, number];
const LAND = { pale: [2.05, 1.98, 1.80] as Three, tint: [1.26, 1.18, 1.05] as Three, near: [2.0, 1.78, 1.36] as Three, haze: 0.86, sway: 4, night: [0.95, 0.20] as const, from: 0.60, to: 0.82, lamps: 0.9, lamp: [1, 0.80, 0.50] as Three };
const over = (X: number) => (W: number, H: number): [number, number][] => [[W - (X * H) / 1440, 2 * W]];
export const fornost: Zone = {
  id: 'fornost',
  shapes: SHAPES,
  scenes: {
    town: { ...LAND, make: town, above: over(760), top: 0.5, seats: 2, own: { 1: { awake: true } }, best: [336, 384], from: 0.58, smoke: [0.6, 0.26, 0.1], say: 'the black castle on its cliff over pale stone houses; the hall with its deep door' },
    open: { ...LAND, make: open, seats: 3, only: { fornost: [0], 'north-downs': [1, 2] }, best: [402, 420, 400], say: "the city's wall and a breach in it; downs with white chalk; a dry brook" },
    road: { ...LAND, make: road, best: [400], say: "the King's Road of cracked white stones, up to the gate" },
    heights: { ...LAND, make: heights, above: over(900), top: 0.42, seats: 2, only: { 'north-downs': [0], fornost: [1] }, best: [380, 350], from: 0.56, say: 'round granite; the castle on its cliff' },
    water: { ...LAND, make: water, above: over(1900), top: 0.34, best: [420], from: 0.56, to: 0.79, tint: [0.96, 1.04, 1.10], near: [1.05, 1.08, 1.05], water: true, say: 'a flooded gorge between backs of granite' },
  },
};
