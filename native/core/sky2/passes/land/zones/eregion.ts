// Eregion, that was Hollin: silver grass, white stone and holly that is nearly black. What the smiths built is low now, and lies in the turf: arcades that a tree has grown up through,
// columns that lie in their drums, the old road on its bank of cut stone; and the Sirannon has gone to a thread in its wide pale bed.

import { type Shape, WATER } from '../draw';
import { type Grown, LEAVES, type Off } from '../grown';
import { grass } from '../places';
import { type Depth, Drawn, type Made, SHORE, dice } from '../scenes';
import { heap, tufts } from '../woods';
import { ribbon, river } from './ribbon';
import { boulder } from './ruin';
import { lea, turf } from './turf';
import type { Zone } from './zone';

const TURF = 32, HOLLY = 33, ARCADE = 34, DRUM = 35, BANK = 36, RIBBON = 38, STONE = 39, QUAY = 40, BED = 41, STUMP = 37;
const SHAPES: readonly Shape[] = [
  turf(TURF), ribbon(RIBBON), boulder(STONE),
  // A holly, dark and close, no two of one form: a low round bush; a tall one, blunt; one with two heads; one whose stem is seen, its crown to one side. a: how light; b: its form (0 to 3). more.x: how it leans.
  { kind: HOLLY, name: 'holly', glsl: `
  float hollyMass(vec2 p, vec2 c, vec2 r) { vec2 v = (p - c) / r; return (1.0 - dot(v, v)) * min(r.x * vBox.z, r.y * vBox.w) * 0.5; }
  vec3 holly() {
    float H = vBox.w, W = vBox.z, seed = vHow.y, u = uSize.y, form = vB.x; vec2 h = hash2(vec2(seed * 53.0, form + 2.0)) - 0.5, f = q / u;
    vec2 p = vec2(q.x / W, q.y / H) + vec2((noise(q / H * 0.30 + seed).r - 0.5) * 0.34, (noise(q / H * 0.30 + seed + 0.4).g - 0.5) * 0.16), j = 0.10 * h; float d;
    if (form < 0.5) d = max(max(hollyMass(p, vec2(0.02, 0.36), vec2(0.80, 0.52)), hollyMass(p, vec2(-0.48, 0.24) + j, vec2(0.44, 0.38))), hollyMass(p, vec2(0.46, 0.28) - j, vec2(0.46, 0.44)));
    else if (form < 1.5) d = max(max(hollyMass(p, vec2(0.0, 0.34), vec2(0.86, 0.42)), hollyMass(p, vec2(0.10, 0.62) + j, vec2(0.58, 0.32))), hollyMass(p, vec2(0.04, 0.80) - j, vec2(0.44, 0.19)));
    else if (form < 2.5) d = max(max(hollyMass(p, vec2(-0.30, 0.52) + j, vec2(0.52, 0.46)), hollyMass(p, vec2(0.42, 0.38) - j, vec2(0.46, 0.40))), hollyMass(p, vec2(0.02, 0.20), vec2(0.84, 0.28)));
    else d = max(max(hollyMass(p, vec2(0.10, 0.62) + j, vec2(0.70, 0.30)), hollyMass(p, vec2(-0.40, 0.52) - j, vec2(0.44, 0.19))), hollyMass(p, vec2(0.26, 0.82), vec2(0.44, 0.17)));
    float rim = (noise(f * 4.5 + seed).r - 0.5) * 1.1 + (noise(f * 15.0 + seed).g - 0.5) * 0.9, r = clamp(H * 0.020, 1.0, u * 0.0030), a = smoothstep(-r - vHow.z, r + vHow.z, d + rim * r * 1.5) * (form > 2.5 ? 1.0 : smoothstep(0.0, H * 0.05, q.y - H * 0.09 * p.x * p.x));
    float y = q.y / H, wood = H * 0.022 * (1.0 + 0.8 * exp(-max(y, 0.0) / 0.04)) - abs(q.x - H * 0.10 * sin(y * 3.0) * h.x), fork = H * 0.013 - abs(q.x + (y - 0.22) * H * 0.42); wood = max(wood, min(fork, (y - 0.22) * H));
    if (form > 2.5) a = max(a, cov(min(wood, H * 0.56 - q.y)) * smoothstep(0.0, H * 0.02, q.y));
    float leaf = smoothstep(0.66, 0.80, noise(f * 21.0 + seed * 3.0).g) * smoothstep(0.05, 0.12, H / u); return vec3(a, vA.x * (0.75 + 0.55 * noise(f * 2.4 + seed).r) + 0.08 * leaf * sat(d / r * 0.3), 0.0);
  }` },
  // An arcade of white stone, open to the sky: pointed arches on short piers, whole at one end, and at the other gone down to their feet. a: how many arches; which way it has fallen (1: to the right); how light; how far down it has fallen there.
  { kind: ARCADE, name: 'arcade', glsl: `
  vec3 arcade() {
    float H = vBox.w, W = vBox.z, seed = vHow.y, u = uSize.y, k = q.x / W, bay = 2.0 * W / vA.x, n = floor((q.x + W) / bay), e = abs(q.x + W - (n + 0.5) * bay), r = bay * 0.335, s = H * 0.36;
    float fine = (noise(vec2(q.x / u * 3.2 + seed, 0.2)).r - 0.5) * 0.10 + (noise(vec2(q.x / u * 11.0, seed)).g - 0.5) * 0.045, gone = smoothstep(-0.35, 1.0, k * vA.y + (noise(vec2(k * 0.55, seed)).r - 0.5) * 0.9);
    float top = H * (0.97 - vA.w * gone + fine), c = H * 0.075, lies = (floor(top / c) + smoothstep(0.5, 1.0, fract(top / c))) * c; top = mix(top, lies, 0.6);
    // (A pointed arch: two bows that lean on each other.)
    float open_ = q.y < s ? r - e : r * 1.55 - length(vec2(e + r * 0.55, q.y - s)), side = W * 0.985 - abs(q.x) - H * 0.03 * noise(vec2(q.y / u * 6.0, seed + step(0.0, k))).r;
    float d = min(min(top - q.y, side), -open_); if (d < -4.0) return vec3(0.0);
    float course = abs(q.y - H * 0.845) - H * 0.012, foot = min(H * 0.045 - q.y, bay * 0.5 - r + bay * 0.030 - (bay * 0.5 - e)); d = max(d, min(foot, side));
    float worn = noise(q / u * vec2(1.6, 1.1) + seed).r, tone = vA.z * (0.94 + 0.12 * (worn - 0.5)); tone = mix(tone, vA.z * 1.10, smoothstep(1.0, -1.0, course) * 0.8);
    // Moss, up from the ground.
    float moss = smoothstep(0.24, 0.0, q.y / H - 0.35 * (noise(vec2(q.x / u * 2.2, seed + 0.3)).g - 0.35)); return vec3(cov(d) * step(0.0, q.y + 3.0), mix(tone, 0.34, moss * 0.85), 0.0);
  }` },
  // A white column that has fallen, in its drums: each a fluted roller on its side, sunk in the turf, its round end turned a little this way. a: how it lies (slope), which end one sees (-1, 1), how light; how deep it is sunk.
  { kind: DRUM, name: 'drum', glsl: `
  vec3 drum() {
    float W = vBox.z, H = vBox.w, R = H * 0.5, seed = vHow.y, u = uSize.y; vec2 p = q - vec2(0.0, R * (1.0 - vA.w)); p = vec2(p.x, p.y - vA.x * p.x); p.x *= vA.y;
    float cap = R * 0.34, y = p.y / R, bow = cap * sqrt(max(1.0 - y * y, 0.0)), chip = R * 0.16 * (noise(vec2(y * 0.5, seed)).r - 0.5) + R * 0.10 * (noise(vec2(p.x / R * 0.4, seed + 0.3)).g - 0.4);
    float side = min(R + min(chip, 0.0) - abs(p.y), min(W - cap - p.x + bow, p.x + W - bow * 0.4 + chip * 2.0)), end = (1.0 - length(vec2((p.x - W + cap) / cap, y))) * cap; float d = max(side, end); if (d < -4.0) return vec3(0.0);
    float turn = asin(clamp(y, -1.0, 1.0)) / 0.392 + 0.5, flute = abs(fract(turn) - 0.5), tone = vA.z * (0.98 + 0.12 * y); tone *= 1.0 - 0.62 * smoothstep(0.36, 0.50, flute) * smoothstep(R * 0.06, R * 0.14, R - abs(p.y));
    // (Its end: flat, a shade darker at the rim, the hole that held the pin.)
    tone = mix(tone, vA.z * 1.06, step(0.0, end)); tone = mix(tone, 0.30, step(0.0, end) * smoothstep(0.20, 0.13, length(vec2((p.x - W + cap) / cap, y)))); tone = mix(tone, 0.34, smoothstep(1.4, 0.0, abs(end)) * 0.7 * step(W - cap, p.x));
    float sod = R * (0.10 + 0.34 * noise(vec2(q.x / R * 0.35 + seed, 0.6)).r + 0.20 * noise(vec2(q.x / R * 2.6, seed)).g); return vec3(cov(d) * smoothstep(sod - 1.5, sod + 1.5, q.y), mix(tone, 0.36, smoothstep(sod + R * 0.30, sod, q.y) * 0.8), 0.0);
  }` },
  // Where it stood: its square foot, a ring, and as much of the shaft as is left, broken aslant. a: how light.
  { kind: STUMP, name: 'stump', glsl: `
  vec3 stump() {
    float H = vBox.w, W = vBox.z, seed = vHow.y, y = q.y / H, x = q.x / W, n = noise(vec2(x * 0.7 + seed, 0.2)).r - 0.5, w = 0.60 - 0.04 * y, top = 0.90 - 0.22 * x + 0.24 * n;
    float shaft = min(w * W - abs(q.x), (top - y) * H), ring = min(0.74 * W - abs(q.x), H * 0.055 - abs(q.y - H * 0.25)), foot = min(0.94 * W - abs(q.x), H * 0.20 - q.y), d = max(shaft, max(ring, foot)); if (d < -4.0) return vec3(0.0);
    float turn = asin(clamp(x / w, -1.0, 1.0)) / 0.392 + 0.5, flute = abs(fract(turn) - 0.5), tone = vA.x; tone *= 1.0 - 0.62 * smoothstep(0.36, 0.50, flute) * step(H * 0.32, q.y) * smoothstep(0.02, 0.06, top - y); tone *= 1.0 - 0.6 * smoothstep(0.018, 0.006, min(abs(y - 0.20), abs(y - 0.31)));
    float sod = 0.03 + 0.07 * noise(vec2(x * 1.4, seed)).g; return vec3(cov(d) * smoothstep(sod - 0.012, sod + 0.012, y), mix(tone, 0.36, smoothstep(sod + 0.12, sod, y) * 0.8), 0.0);
  }` },
  // The road's bank, over all the width: a face of cut stone, a way on it as level as a table, a low arch where water once went through. a: where the arch is (X), half how wide, px; how light; how much has grown over it.
  { kind: BANK, name: 'causeway', glsl: `
  vec3 causeway() {
    float u = uSize.y / 1440.0, H = vBox.w, X = (uSize.x - (vBox.x + q.x)) / u, seed = vHow.y, top = H * (0.96 + 0.05 * (noise(vec2(X * 0.0009, seed)).r - 0.5)) - H * 0.10 * smoothstep(0.60, 0.72, noise(vec2(X * 0.0031, seed + 0.4)).g);
    float d = top - q.y; if (d < -4.0) return vec3(0.0);
    vec2 g = vec2((X - vA.x), q.y / u); float r = vA.y, open_ = min(r - length(vec2(g.x, max(g.y - H / u * 0.16, 0.0) * 1.15)), g.y + 9.0), ring = abs(open_ + r * 0.16) - r * 0.10;
    float row = floor(q.y / u / 13.0), f = fract(X / 34.0 + 0.5 * mod(row, 2.0) + 0.3 * hash(vec2(row, 3.0))), joint = smoothstep(0.0, 0.05, min(f, 1.0 - f)) * smoothstep(0.0, 0.11, min(fract(q.y / u / 13.0), 1.0 - fract(q.y / u / 13.0)));
    float tone = vA.z * (0.93 + 0.20 * (noise(vec2(X * 0.0042, q.y / u * 0.008)).r - 0.4)) * (0.93 + 0.07 * joint); tone = mix(tone, vA.z * 1.08, max(smoothstep(H * 0.11, H * 0.08, d), smoothstep(1.2, -1.2, ring)));
    // Turf that hangs over its edge and climbs it from below.
    float n = noise(vec2(X * 0.0036 + seed, q.y / u * 0.004)).g, green = max(smoothstep(0.10, -0.06, d / H - 0.55 * vA.w * max(noise(vec2(X * 0.0024, seed)).g - 0.45, 0.0) * 2.0), smoothstep(0.34, 0.02, q.y / H - 0.5 * (noise(vec2(X * 0.0030, seed)).r - 0.4)));
    tone = mix(tone, 0.36, green * step(open_, 0.0)); tone = mix(tone, 0.03, smoothstep(-0.8, 0.8, open_)); return vec3(cov(d), tone, 0.0);
  }` },
  // A landing of white blocks out in the water, broken in three. a: how light.
  { kind: QUAY, name: 'quay', glsl: `
  vec3 quay() {
    float H = vBox.w, k = q.x / vBox.z, seed = vHow.y, u = uSize.y, n = noise(vec2(k * 0.9, seed)).r - 0.5, m = noise(vec2(q.x / u * 7.0, seed)).g - 0.5;
    float top = H * (0.92 + 0.10 * n + 0.05 * m) - H * 0.34 * smoothstep(-0.30, -0.36, k) - H * 0.30 * smoothstep(-0.62, -0.66, k);
    float gap = min(abs(k + 0.46) - 0.045, abs(k + 0.80) - 0.050) * vBox.z + H * 0.05 * m * 2.0, d = min(min(top - q.y, (0.97 - abs(k)) * vBox.z), gap);
    float row = abs(fract(q.y / H * 3.0 + 0.1 * n) - 0.5), tone = vA.x * (0.93 + 0.14 * (noise(q / u * vec2(1.4, 3.0)).r - 0.4)) * (1.0 - 0.10 * smoothstep(0.44, 0.49, row)); tone = mix(tone, vA.x * 1.1, smoothstep(H * 0.10, H * 0.05, top - q.y));
    return vec3(cov(d) * step(-1.0, q.y), mix(tone, 0.30, smoothstep(0.30, 0.05, q.y / H - 0.3 * n)), 0.0);
  }` },
  // A bed that a river has left: pebbles and pale sand, in bars that lie the way it ran. As draw.ts's hill; more: how light.
  { kind: BED, name: 'dryBed', glsl: `
  vec3 dryBed() {
    float u = vB.w, X = (uSize.x - (vBox.x + q.x)) / u, top = vBox.w * 0.5 + vA.x * (0.5 * sin(X * 0.0021 * vA.y + vB.x) + 0.3 * sin(X * 0.0053 * vA.y + vB.y) + 0.2 * sin(X * 0.0113 * vA.y + vB.z)), d = top - q.y; if (d < -4.0) return vec3(0.0);
    // Bars of gravel, and between them the damp that is left; stones on both, no larger the one row than the next but by how near it is.
    float down = max(d, 0.0) / u, v = log(1.0 + down * 0.035), way = X + 90.0 * sin(v * 2.2 + vB.x), bar = noise(vec2(way * 0.0010 / (0.45 + v * 0.55), v * 0.85 + vB.y)).r * 0.62 + noise(vec2(way * 0.0044 / (0.45 + v * 0.55), v * 2.6 + vB.x)).g * 0.38, dry = smoothstep(0.42, 0.56, bar);
    float tone = mix(0.36, 0.66, dry) * (0.86 + 0.36 * (noise(vec2(X * 0.016 / (0.5 + v), v * 9.0)).r - 0.3));
    for (int i = 0; i < 2; i++) {
      float n = float(i), row = floor(v * 6.0 + n * 0.5), size = (4.0 + 2.1 * row) * (1.0 + 0.9 * n); vec2 g = vec2(X, down * 2.2) / size + row * 13.7 + n * 5.3; g.x += 7.3 * hash(vec2(floor(g.y), row + n)); vec2 k = floor(g), h = hash2(k + 9.0 + n * 40.0), w = hash2(k + 77.0);
      vec2 at = (g - k - 0.30 - 0.40 * w) / vec2(0.26 + 0.16 * h.x, 0.20 + 0.10 * w.x); float r = dot(at, at), is = step(1.0 - mix(0.16, 0.46, dry) * (1.0 - 0.45 * n), h.y) * smoothstep(10.0, 40.0, down);
      tone = mix(tone, 0.16, is * smoothstep(1.6, 0.9, dot(at + vec2(0.0, -0.45), at + vec2(0.0, -0.45))) * 0.8); tone = mix(tone, (0.62 + 0.42 * h.x) * (1.0 - 0.28 * at.y), is * smoothstep(1.15, 0.85, r));
    }
    return vec3(cov(d), tone * vMore.y * smoothstep(-2.0, 8.0, down), 0.0);
  }` },
];

const WHITE = 0.96;
/** `half`: how broad it is for its kind; `form`: which of the four (left out: as it falls). */
const holly = (o: Drawn, d: Depth, X: number, y: number, tall: number, seed: number, half = 0.36, form = Math.floor((seed * 7.31 + X * 0.0137) % 4)): void => {
  const wide = [0.56, 0.36, 0.50, 0.46][form]! * (0.75 + half * 0.7), high = tall * [0.62, 1.05, 0.92, 1.08][form]!;
  o.put(d, X, y, { kind: HOLLY, half: tall * wide, tall: high, seed, a: [0.10, 0, 0, 0], b: [form, 0, 0, 0], more: [((seed * 13.7) % 1 - 0.5) * (form === 3 ? 0.36 : 0.20), 0, 0, 0] });
};
/** Hollies on a line of ground: some together, then none. */
function hollies(o: Drawn, d: Depth, seed: number, step: number, tall: number, thick: (X: number) => number): void {
  const r = dice(seed);
  for (let X = -20; X < o.wide * 0.95; X += step * (0.35 + 1.4 * r())) {
    const [a, b, c, e] = [r(), r(), r(), r()], high = tall * (0.45 + 0.8 * b * b + 0.2 * c);
    if (a < thick(X)) holly(o, d, X, o.ground(d, X) / o.u + high * 0.05, high, e, 0.30 + 0.22 * c);
  }
}
const arcade = (o: Drawn, d: Depth, X: number, y: number, half: number, tall: number, n: number, way: number, fallen: number, seed: number, mirror = false): void =>
  void o.put(d, X, y, { kind: ARCADE, half, tall, seed, a: [n, way, WHITE, fallen], mirror, ...(mirror ? { soft: 3 * o.u } : {}) });
const NEAR: Depth = { base: 1420, rise: 18, waves: 1, air: 0.05, low: 0.10, pool: 80, soft: 0.8, phase: [2.0, 3.0, 4.4] };
const far = (o: Drawn, t: number): void => {
  o.hill({ base: 1144, rise: 34, waves: 0.7, air: 0.80, low: 0.96, pool: 90, soft: 2.7, phase: [0.6 + t, 1.2, 3.0] });
  const b: Depth = { base: 1190, rise: 30, waves: 0.7, air: 0.60, low: 0.86, pool: 90, soft: 1.9, phase: [2.6 + t, 0.4, 1.0] };
  hollies(o, b, 1501 + t * 10, 46, 38, (X) => 0.45 + 0.45 * Math.sin(X * 0.007 + t)), lea(o, b, TURF, 0.40);
};

/** Ost-in-Edhil: the arcade of a great court, open to the sky, and a holly up through it. */
function town(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o;
  far(o, 0.4);
  const b: Depth = { base: 1236, rise: 16, waves: 0.8, air: 0.42, low: 0.64, pool: 80, soft: 1.4, phase: [1.0, 2.0, 0.6] };
  arcade(o, { ...b, air: 0.46, low: 0.60 }, 300, 1240, 210, 92, 7, -1, 0.75, 0.62), arcade(o, { ...b, air: 0.44, low: 0.60 }, 980, 1238, 230, 84, 8, 1, 0.8, 0.21);
  hollies(o, b, 1511, 120, 74, (X) => (X > 380 && X < 760 ? 0.9 : 0.4)), lea(o, b, TURF, 0.42);
  const c: Depth = { base: 1328, rise: 14, waves: 0.6, air: 0.20, low: 0.32, pool: 90, soft: 1.0, phase: [3.0, 2.0, 0.6] }, y = (X: number): number => o.ground(c, X) / u;
  holly(o, { ...c, air: 0.22 }, 226, y(226) + 8, 250, 0.31, 0.36);
  arcade(o, { ...c, air: 0.14, low: 0.24 }, 350, y(350) + 12, 300, 196, 5, -1, 0.86, 0.37);
  holly(o, { ...c, air: 0.16, low: 0.26 }, 640, y(640) + 10, 150, 0.71, 0.44), holly(o, { ...c, air: 0.16, low: 0.26 }, 1220, y(1220) + 10, 230, 0.13, 0.38), arcade(o, { ...c, air: 0.16, low: 0.26 }, 1430, y(1430) + 12, 170, 120, 3, 1, 0.7, 0.8);
  lea(o, c, TURF, 0.46);
  for (const [X, dy, half, tall] of [[560, 44, 30, 20], [604, 50, 15, 10], [148, 52, 26, 16]] as const) o.put({ ...c, air: 0.13, low: 0.18 }, X, y(X) + dy, { kind: STONE, half, tall, seed: (X * 0.137) % 1, a: [WHITE, 0, 0, 0] });
  lea(o, { base: 1392, rise: 18, waves: 0.8, air: 0.10, low: 0.18, pool: 80, soft: 0.9, phase: [5.1, 1.0, 0.3] }, TURF, 0.42);
  lea(o, NEAR, TURF, 0.24), grass(o, 1521, 40, (X) => 0.5 + 0.4 * Math.sin(X * 0.0051));
  return { things: o.things };
}

/** 0: holly on the silver downs; 1: a column that has fallen, its drums in the turf. */
function open(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o, t = seat * 1.9;
  far(o, t);
  const b: Depth = { base: 1246, rise: 40, waves: 0.7, air: 0.40, low: 0.68, pool: 90, soft: 1.3, phase: [1.4 + t, 4.0, 2.2] };
  hollies(o, b, 1531 + seat, 150, 84, (X) => (seat ? 0.45 : 0.75) * (X > 300 && X < 480 ? 0.3 : 1)), lea(o, b, TURF, 0.46);
  const c: Depth = { base: 1318, rise: 36, waves: 0.7, air: 0.20, low: 0.38, pool: 90, soft: 1.0, phase: [4.4 + t, 0.6, 1.3] }, y = (X: number): number => o.ground(c, X) / u;
  if (seat === 0) for (const [X, tall, s, w] of [[436, 214, 0.31, 0.40], [330, 128, 0.71, 0.46], [508, 92, 0.13, 0.5], [1010, 170, 0.52, 0.44], [1090, 250, 0.9, 0.36], [1560, 150, 0.2, 0.44]] as const) holly(o, { ...c, air: 0.15, low: 0.28 }, X, y(X) + 8, tall, s, w);
  lea(o, c, TURF, 0.50);
  if (seat) {
    const near = { ...c, air: 0.12, low: 0.15 };
    holly(o, { ...c, air: 0.16, low: 0.26 }, 214, y(214) + 12, 176, 0.31, 0.42, 3), holly(o, { ...c, air: 0.17, low: 0.26 }, 1010, y(1010) + 12, 150, 0.71, 0.42, 2);
    o.put(near, 268, y(268) + 56, { kind: STUMP, half: 42, tall: 116, seed: 0.37, a: [WHITE, 0, 0, 0] });
    for (const [X, dy, half, tall, slope, end, deep, seed] of [[372, 70, 54, 56, 0.03, 1, 0.20, 0.2], [486, 78, 48, 55, -0.05, 1, 0.30, 0.6], [598, 66, 40, 53, 0.10, 1, 0.16, 0.8], [706, 84, 30, 50, -0.16, -1, 0.42, 0.4]] as const) o.put({ ...near, base: y(X) + dy }, X, y(X) + dy, { kind: DRUM, half, tall, seed, a: [slope, end, WHITE, deep] });
  }
  lea(o, { base: 1396, rise: 18, waves: 0.8, air: 0.09, low: 0.18, pool: 80, soft: 0.9, phase: [2.1, 1.0, 0.3] }, TURF, 0.44);
  lea(o, { ...NEAR, phase: [2.0 + t, 3.0, 4.4] }, TURF, 0.24), grass(o, 1541 + seat, 50, (X) => 0.5 + 0.4 * Math.sin(X * 0.0051 + t));
  return { things: o.things };
}

/** The Hollin Road from beside it: a bank of cut stone straight through the land, and hollies along it. */
function road(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o;
  far(o, 2.6);
  const d: Depth = { base: 1306, rise: 0, waves: 0.6, air: 0.19, low: 0.32, pool: 90, soft: 1.0, phase: [3.0, 2.0, 0.6] };
  lea(o, { ...d, base: 1244, rise: 14, air: 0.40, low: 0.56 }, TURF, 0.42);
  for (const [X, tall, s, w] of [[196, 236, 0.31, 0.37], [300, 122, 0.71, 0.48], [596, 190, 0.52, 0.42], [900, 100, 0.13, 0.5], [1010, 250, 0.9, 0.36], [1420, 170, 0.2, 0.44], [1700, 220, 0.6, 0.4]] as const) holly(o, { ...d, air: 0.22, low: 0.30 }, X, 1246, tall, s, w);
  o.put(d, o.wide / 2, 1330, { kind: BANK, half: o.wide / 2 + 20, tall: 92, seed: 0.37, a: [420, 34, WHITE, 0.5] });
  lea(o, { base: 1346, rise: 22, waves: 0.9, air: 0.14, low: 0.24, pool: 80, soft: 0.95, phase: [2.35, 1.0, 0.3] }, TURF, 0.46);
  for (const [X, half, tall] of [[520, 28, 16], [556, 15, 9], [1130, 34, 18]] as const) o.put({ ...d, air: 0.11, low: 0.16 }, X, 1372, { kind: STONE, half, tall, seed: (X * 0.137) % 1, a: [WHITE, 0, 0, 0] });
  lea(o, { base: 1398, rise: 16, waves: 0.8, air: 0.09, low: 0.16, pool: 80, soft: 0.9, phase: [5.1, 1.0, 0.3] }, TURF, 0.42);
  lea(o, NEAR, TURF, 0.24), grass(o, 1551, 52, (X) => 0.5 + 0.4 * Math.sin(X * 0.0051));
  void u;
  return { things: o.things };
}

/** The hills of Hollin: pale downs, and the holly strewn over them, close in the hollows and thin on the tops. */
function heights(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o;
  o.hill({ base: 1096, rise: 90, waves: 0.8, air: 0.80, low: 0.96, pool: 140, soft: 2.8, phase: [3.6, 0.9, 1.4] });
  /** Bushes on the slope itself: the lower the nearer, and larger. */
  const strewn = (d: Depth, seed: number, n: number, small: number, large: number, deep: number): void => {
    const r = dice(seed), all: [number, number, number, number, number][] = [];
    for (let i = 0; i < n; i++) {
      const [a, b, c, e, f] = [r(), r(), r(), r(), r()], X = a * o.wide * 0.95, crest = o.ground(d, X) / u, k = b ** 0.8, y = crest + 12 + k * deep;
      // (Where the hill is high it is bare.)
      if (Math.sin(X * 0.0105 + seed) + 0.8 * Math.sin(X * 0.023 + k * 4) + (crest - d.base) / d.rise * 1.2 + 0.9 * c > -0.25) all.push([X, y, (small + (large - small) * k) * (0.6 + 0.7 * c), e, f]);
    }
    for (const [X, y, tall, e, f] of all.sort((a, b) => a[1] - b[1])) holly(o, { ...d, air: d.air * 0.8, low: d.air * 1.05 }, X, y + tall * 0.1, tall, e, 0.34 + 0.2 * f);
  };
  const b: Depth = { base: 1172, rise: 130, waves: 0.85, air: 0.56, low: 0.90, pool: 140, soft: 1.8, phase: [5.6, 2.4, 0.3] };
  lea(o, b, TURF, 0.44), strewn(b, 1561, 34, 14, 28, 90);
  const c: Depth = { base: 1306, rise: 170, waves: 0.8, air: 0.24, low: 0.52, pool: 170, soft: 1.1, phase: [0.75, 1.3, 4.6] };
  lea(o, c, TURF, 0.56), strewn(c, 1563, 58, 24, 84, 130);
  lea(o, { base: 1400, rise: 40, waves: 0.9, air: 0.10, low: 0.24, pool: 90, soft: 0.9, phase: [3.3, 1.7, 0.8] }, TURF, 0.44);
  lea(o, { ...NEAR, phase: [0.4, 2.8, 1.1] }, TURF, 0.24), grass(o, 1571, 48, (X) => 0.5 + 0.5 * Math.sin(X * 0.0049));
  return { things: o.things };
}

/** 0: the Sirannon in the wide bed that it once filled; 1: the Glanduin, and a white landing that nobody comes to. */
function water(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o, at = SHORE * 1440;
  if (seat === 0) {
    far(o, 1.2);
    const bank: Depth = { base: 1204, rise: 26, waves: 0.8, air: 0.40, low: 0.60, pool: 60, soft: 1.3, phase: [1.4, 4.0, 2.2] };
    lea(o, bank, TURF, 0.40);
    const d: Depth = { base: 1236, rise: 10, waves: 0.6, air: 0.40, low: 0.16, pool: 10, soft: 1.2, phase: [1.4, 4.0, 2.2] };
    o.hill(d), Object.assign(o.things.at(-1)!, { kind: BED, more: [0, 0.98, 0, 0], air: 0.46, low: 0.14, foot: 1420 * u, pool: 220 * u });
    river(o, { ...d, base: 1430, air: 0.99, low: 0.80, pool: 220 }, RIBBON, 440, 1430, 1000, 196, [0.55, 1.35, 0.115, 1.0], 30, 1.1);
    // The bank that it wore when it was a river: turf, and where one stands.
    const near: Depth = { base: 1392, rise: 74, waves: 1.0, air: 0.10, low: 0.20, pool: 90, soft: 0.9, phase: [2.75, 1.0, 0.3] };
    holly(o, { ...near, air: 0.12 }, 1130, o.ground(near, 1130) / u + 10, 190, 0.52, 0.44), lea(o, near, TURF, 0.40);
    holly(o, { ...d, air: 0.30, low: 0.34 }, 160, 1234, 112, 0.31, 0.44), holly(o, { ...d, air: 0.30, low: 0.34 }, 246, 1232, 74, 0.71, 0.48), holly(o, { ...d, air: 0.30, low: 0.34 }, 860, 1234, 130, 0.52, 0.42);
  } else {
    const shore: Depth = { base: at - 4, rise: 20, waves: 0.9, air: 0.44, low: 0.70, pool: 60, soft: 1.5, phase: [2.0, 0.4, 3.1] };
    o.hill({ ...shore, base: at - 30, rise: 34, air: 0.78, low: 0.95, soft: 2.6 });
    hollies(o, shore, 1583, 62, 96, (X) => (X > 560 && X < 900 ? 1 : X > 1500 ? 0.8 : 0.08)), lea(o, shore, TURF, 0.42);
    o.things.push({ kind: WATER, x: W / 2, y: H, half: W / 2 + 20, tall: H * (1 - SHORE), seed: 0, soft: 1.6, air: 0.94, low: 0.10, foot: H, pool: 1 });
    const d: Depth = { base: at + 46, rise: 0, air: 0.18, low: 0.26, pool: 60, soft: 1.0, phase: [0, 0, 0] };
    for (const mirror of [true, false]) o.put(d, 250, at + 44, { kind: QUAY, half: 330, tall: 62, seed: 0.37, a: [WHITE, 0, 0, 0], mirror, ...(mirror ? { soft: 3 * u, air: 0.5, low: 0.4 } : {}) });
    holly(o, { ...d, air: 0.17 }, 118, at - 6, 176, 0.31, 0.42);
  }
  lea(o, { ...NEAR, base: 1424, rise: 14 }, TURF, 0.24), grass(o, 1591 + seat, 56, (X) => 0.4 + 0.5 * Math.sin(X * 0.007 + 1));
  return { things: o.things };
}

/** Holly wood: smooth grey stems, several from one foot, and the leaves low and dark over them like a roof. */
function* wood(o: Grown): Generator<void, void> {
  const r = dice(1601), green = 0.35;
  const stem = (f: Off, X: number, y: number, w: number, rich: number): void => {
    for (let i = 0, n = 1 + Math.floor(2.6 * r()); i < n; i++) {
      const at = o.trunk(f, X + (i - 0.5) * w * 1.7, y, y + 60, w * (0.65 + 0.5 * r()), w * 1.1, w * 0.7, 0.62, (i - 0.6) * (70 + 90 * r()) * (rich ? 1 : 0.4), r, 0.8);
      if (!rich) continue;
      for (let k = 0; k < 7 * rich; k++) {
        const t = 0.26 + 0.70 * ((k + r()) / (7 * rich)), [x, yy, ww] = at(t), side = k % 2 ? 1 : -1, long = (60 + w * 7) * (0.6 + 0.7 * r());
        const end = o.bough(f, x, yy, side * long, -long * (0.10 + 0.3 * r()), ww * 0.34, 0.7, -side * long * 0.12, long * 0.05, r(), 0.5, 0.8);
        for (let j = 0.35; j < 1.05; j += 0.22) { const [bx, by] = end(Math.min(1, j)), l = 58 + w * 3.4; o.put(f, LEAVES, bx, by + l * 0.10, l * (0.9 + 0.4 * r()), l * (0.55 + 0.3 * r()), r(), [(3.4 + w * 0.13) * o.u, 2.1]); }
      }
    }
  };
  const row = (f: Off, step: number, w: number, rich: number): void => { for (let X = step * 0.2; X < o.wide * 0.72; X += step * (0.4 + 1.3 * r())) stem(f, X, f.foot + 24 * (r() - 0.5), w * (0.7 + 0.6 * r()), rich); };
  row({ air: 0.86, low: 1, foot: 1180, pool: 300, soft: 2.4 }, 70, 6, 0);
  yield;
  row({ air: 0.68, low: 1, foot: 1230, pool: 300, soft: 1.7 }, 170, 9, 0.5);
  yield;
  const mid: Off = { air: 0.36, low: 0.88, foot: 1330, pool: 270, soft: 1.1 };
  for (const [X, w] of [[520, 15], [214, 13], [840, 17], [1150, 14], [1520, 16]] as const) stem(mid, X, 1334, w, 0.8), yield;
  o.ground(mid, 1308, 22, 1.0, 12, [1.2, 0.5, 3.1], green);
  const near: Off = { air: 0.06, low: 0.24, foot: 1440, pool: 160, soft: 0.8 }, turns = [0.6, 2.9, 1.7] as const, y = o.line(1392, 22, 1.2, turns);
  for (const [X, w] of [[340, 24], [960, 28], [1400, 22]] as const) stem(near, X, y(X) + 32, w, 1), yield;
  o.ground(near, 1392, 22, 1.2, 14, turns, green);
  for (const [X, w] of [[340, 24], [960, 28], [1400, 22]] as const) heap(o, near, X, y(X) + 8, w * 1.3, r(), green);
  tufts(o, near, y, r, 110, 22, green);
}

const LAND = { haze: 0.84, tint: [1.20, 1.18, 1.10], near: [1.55, 1.70, 1.38], pale: [1.85, 1.88, 1.82], sway: 3, night: [0.95, 0.45] } satisfies Partial<Zone['scenes']['open'] & object>;
export const eregion: Zone = {
  id: 'eregion',
  shapes: SHAPES,
  scenes: {
    town: { ...LAND, bare: 0.7, make: town, best: [350], from: 0.60, to: 0.82, say: 'Ost-in-Edhil: white arcades open to the sky, and holly up through them' },
    open: { ...LAND, bare: 0.7, make: open, seats: 2, best: [420, 380], from: 0.60, to: 0.82, say: 'holly on silver downs; a white column fallen in the turf' },
    road: { ...LAND, bare: 0.7, make: road, best: [400], from: 0.60, to: 0.82, say: 'the Hollin Road on its bank of white stone, holly along it' },
    heights: { ...LAND, make: heights, above: (W) => [[0, 2 * W]], top: 0.55, best: [380], from: 0.58, to: 0.82, say: 'pale hills with holly strewn over them' },
    water: { ...LAND, make: water, seats: 2, best: [400, 340], from: 0.60, to: 0.80, water: true, own: { 0: { near: [1.55, 1.60, 1.52] }, 1: { from: 0.56, to: 0.77, haze: 0.90 } }, say: 'the Sirannon, a thread in its wide pale bed; a white landing in the Glanduin' },
    wood: { grow: wood, like: 'light', best: [380], tint: { far: [0.98, 0.94, 1.0], lit: [1.0, 1.0, 1.02], leaf: [0.15, 0.22, 0.30], glow: [0.9, 0.8, 1.5] }, within: [440, 1080, 220, 220], say: 'holly wood: smooth grey stems under dark leaves' },
  },
};
