// The Shire with Buckland and the Far Downs: soft green hills, fields between hedges, a mill by the water, oaks and beeches; at night a round
// window here and there. Its towns are today's hobbits' town. The Far Downs are the same land left to the wind: bare, with chalk under the turf.

import { sst } from '../../../../../../src/weather/worker/env';
import { CROWN, GLOW, HOUSE, REED, type Shape, type Thing, TREE, WALL, WATER } from '../draw';
import { type Grown, LEAVES, type Off } from '../grown';
import { grass } from '../places';
import { type Depth, Drawn, type Hearth, type Made, SHORE, dice, house, trees } from '../scenes';
import { heap, slender, tufts } from '../woods';
import { leafed } from './leafed';
import { lea, turf } from './turf';
import type { Zone } from './zone';

const FIELDS = 32, WHEEL = 33, HAY = 34, FENCE = 35, ROWS = 36, BOAT = 37, DUCK = 38, HOLE = 39, TURF = 40, LEAFED = 41;
const SHAPES: readonly Shape[] = [
  turf(TURF),
  leafed(LEAFED),
  // A hillside laid out in fields: the hill is draw.ts's own (a, b as there; more: how large a field is, px, how many are ploughed).
  { kind: FIELDS, name: 'fields', glsl: `
  vec3 fields() {
    float u = vB.w, X = (uSize.x - (vBox.x + q.x)) / u;
    float top = vBox.w * 0.5 + vA.x * (0.5 * sin(X * 0.0021 * vA.y + vB.x) + 0.3 * sin(X * 0.0053 * vA.y + vB.y) + 0.2 * sin(X * 0.0113 * vA.y + vB.z)) + (noise(vec2(X * 0.0032, vB.x)).r - 0.5) * vA.z;
    float d = top - q.y, s = vMore.y; if (d < -4.0) return vec3(0.0);
    // How far down the slope, in fields: they are lower the farther up they lie. The rows of them lean, and none is straight.
    vec2 w = vec2(noise(vec2(X * 0.0010, 0.13)).r, noise(vec2(X * 0.0007, 0.71)).g) - 0.5;
    float down = d / u / s, v = 2.6 * log(1.0 + down * 0.9) + w.x * 0.9 + 0.35, row = floor(v), f = v - row;
    float x = X / s * 0.52 / (1.0 + 0.16 * down) + row * 0.37 + (f - 0.5) * (hash(vec2(row, 5.0)) - 0.5) * 0.9 + w.y * 0.8, n = floor(x + 0.6 * hash(vec2(row, 9.0))), g = fract(x + 0.6 * hash(vec2(row, 9.0)));
    vec2 h = hash2(vec2(n + 40.0, row + vB.x * 7.0));
    float tone = 0.16 + 0.95 * h.x * h.x, across = min(f, 1.0 - f) * s * 0.55 * u, along = min(g, 1.0 - g) * s * 1.9 * u;
    // Ploughed or sown in rows, some of them; the others are grass.
    float lines = step(h.y, vMore.z), stripe = 0.5 + 0.5 * sin((x + (h.y - 0.25) * f * 1.4) * 95.0);
    tone *= 1.0 + lines * 0.55 * (stripe - 0.5) * smoothstep(0.0, 0.3, min(g, 1.0 - g)); tone *= 0.85 + 0.45 * noise(vec2(X * 0.004, d / u * 0.006)).r;
    // The hedges between them, uneven, here and there a gap.
    float e = min(across, along) - (1.6 + 3.0 * noise(vec2(X * 0.020, d / u * 0.022)).g) * u, hedge = smoothstep(1.4 * u, 0.0, e) * smoothstep(0.24, 0.34, noise(vec2(X * 0.0036, row * 0.17)).r);
    tone = mix(tone, 0.0, hedge) + 0.14 * hedge * smoothstep(-0.6 * u, 0.8 * u, e);
    return vec3(cov(d), tone * smoothstep(1.0, 5.0, d / u) + 0.30 * smoothstep(7.0, 0.0, d / u), 0.0);
  }` },
  // A mill's wheel, half in the water: a: how thick its rim is, px.
  { kind: WHEEL, name: 'wheel', glsl: `
  vec3 wheel() {
    float R = vBox.w * 0.5; vec2 p = q - vec2(0.0, R); float r = length(p), an = atan(p.y, p.x) / 6.2832 * 12.0, k = abs(fract(an) - 0.5) / 12.0 * 6.2832 * r;
    float rim = min(R * 0.90 - r, r - R * 0.90 + vA.x), in_ = min(R * 0.62 - r, r - R * 0.62 + vA.x * 0.6), spoke = min(vA.x * 0.34 - k, R * 0.9 - r), hub = R * 0.11 - r;
    float ladle = min(vA.x * 0.5 - k, min(R - r, r - R * 0.66)), d = max(max(rim, in_), max(max(spoke, hub), ladle));
    return vec3(cov(d), 0.10 + 0.34 * smoothstep(-0.2, 1.0, p.y / R) * step(R * 0.6, r), 0.0);
  }` },
  // A haycock, drawn up round its pole.
  { kind: HAY, name: 'hay', glsl: `
  vec3 hay() {
    float k = q.x / vBox.z, y = q.y / vBox.w, w = sqrt(sat(1.0 - pow(y * 1.08, 1.5))) * (0.90 - 0.22 * smoothstep(0.22, 0.0, y)) + (noise(vec2(y * 0.35, vHow.y + step(0.0, k) * 0.5)).r - 0.5) * 0.14;
    float d = max((w - abs(k)) * vBox.z, min(0.8 * vHow.z + 0.5 - abs(q.x), vBox.w - q.y)), straw = noise(vec2(k * 0.55 + vHow.y, y * 0.10 - abs(k) * 0.10)).b;
    return vec3(cov(d), (0.16 + 0.34 * straw) * (0.25 + 0.95 * y), 0.0);
  }` },
  // A length of wooden fence. a: posts so far apart, half a post's width, px; where its middle is along all of it, px; how steep the ground is.
  { kind: FENCE, name: 'fence', glsl: `
  vec3 fence() {
    q.y += q.x * vA.w; float x = q.x + vA.z, i = floor(x / vA.x), f = x - (i + 0.5) * vA.x; vec2 h = hash2(vec2(i, 3.0));
    float post = min(vA.y - abs(f - (h.x - 0.5) * 0.12 * q.y), vBox.w * (0.88 + 0.12 * h.y) - q.y), sag = vBox.w * 0.035 * (cos(f / vA.x * 6.2832) - 1.0) * 0.8;
    float rail = vA.y * 0.62 - min(abs(q.y - vBox.w * 0.76 - sag), abs(q.y - vBox.w * 0.42 - sag * 1.4)), d = min(max(post, rail), vBox.z - abs(q.x));
    return vec3(cov(d), 0.12 + 0.22 * smoothstep(0.0, vA.y, rail), 0.0);
  }` },
  // A field at one's feet, in furrows that run away to one place. a: that place (x from its middle, y over its foot), px between two furrows at the foot; b: as the ground's line.
  { kind: ROWS, name: 'rows', glsl: `
  vec3 rows() {
    float u = vB.w, X = (uSize.x - (vBox.x + q.x)) / u, top = vBox.w * 0.5 + vA.w * (0.5 * sin(X * 0.0021 + vB.x) + 0.3 * sin(X * 0.0053 + vB.y) + 0.2 * sin(X * 0.0113 + vB.z)), d = top - q.y;
    if (d < -4.0) return vec3(0.0);
    float t = max(vA.y - q.y, 1.0) / vA.y, x = (q.x - vA.x) / t / vA.z + (noise(vec2(q.x / uSize.y * 0.5, t * 0.6)).r - 0.5) * 0.22, i = floor(x), f = abs(x - i - 0.5) * 2.0;
    // (Far off they are too close to be told apart.)
    float seen = smoothstep(2.0, 9.0, vA.z * t), leaf = noise(vec2(i * 0.37 + 0.2, (t + 0.04 * f) * 3.4)).g * 0.65 + noise(vec2(x * 0.13, t * 9.0)).r * 0.35;
    float green = smoothstep(0.86, 0.30, f + (leaf - 0.5) * 1.1);
    return vec3(cov(d), mix(0.13, 0.015 + 0.30 * green * (0.45 + leaf), seen) * smoothstep(0.0, 9.0, d / u) + 0.09 * smoothstep(8.0, 0.0, d / u), 0.0);
  }` },
  // A hole in the hillside: draw.ts's MOUND for one that stands alone among fields. Its foot goes over into the grass, and its windows are three and uneven,
  // for two by themselves in the dark would be eyes. a: the door's x and radius, px; to which side it looks; how many windows are lit; b: the chimney's x and height, px.
  { kind: HOLE, name: 'hole', glsl: `
  vec3 hole() {
    float k = q.x / vBox.z, R = vA.y, back = vBox.w * 0.82 * pow(max(1.0 - k * k, 0.0), 0.85) * (1.0 + 0.22 * (noise(vec2(k * 0.16, vHow.y)).r - 0.5)), d = min((back - q.y) * 0.8, (1.0 - abs(k)) * vBox.z);
    float foot = smoothstep(0.02, 0.20, q.y / vBox.w + 0.16 * (noise(vec2(k * 0.6, vHow.y)).g - 0.5)), chim = min(max(R * 0.24, 0.9) - abs(q.x - vB.x), min(vB.y - q.y, q.y - vBox.w * 0.4)), a = max(cov(d) * foot, cov(chim));
    vec2 p = vec2((q.x - vA.x) * vA.z, q.y - vBox.w * 0.24 - R); float door = R - length(p), round_ = smoothstep(-0.7, 0.7, door), rim = round_ - smoothstep(-0.7, 0.7, door - max(R * 0.16, 1.0));
    float tone = 0.20 + 0.30 * smoothstep(vBox.w * 0.30, 0.0, d) + 0.16 * noise(q * 0.004 + vHow.y).r; tone = mix(tone, 0.10, round_); tone = mix(tone, 0.95, rim * 0.8); tone += 0.5 * smoothstep(0.9, 0.3, length(p) - 0.2);
    // (The path from the door.)
    tone += 0.30 * smoothstep(1.2, -0.5, abs(p.x - 0.4 * (p.y + R)) - R * 0.40) * step(p.y, -R);
    float lamp = 0.0;
    for (int i = 0; i < 3; i++) {
      float n = float(i), w = R * (i == 2 ? 0.40 : 0.50); vec2 f = p - vec2(R * (i == 0 ? 2.1 : i == 1 ? -2.4 : 3.7), R * (i == 2 ? -0.10 : 0.12)); float l = length(f), in_ = smoothstep(-0.7, 0.7, w - l), on = step(n + 0.5, vA.w);
      float bar = 1.0 - 0.55 * smoothstep(0.9, 0.3, min(abs(f.x), abs(f.y))) * smoothstep(2.6, 4.5, w); tone = mix(tone, 0.08, in_);
      lamp += on * (in_ * bar * (0.90 - 0.22 * n) + 0.15 * exp(-l * l / (w * w * 4.0)));
    }
    return vec3(a, tone, lamp * cov(d));
  }` },
  // A small boat, drawn up or moored.
  { kind: BOAT, name: 'boat', glsl: `
  vec3 boat() {
    float k = q.x / vBox.z, top = vBox.w * (0.62 + 0.38 * k * k * (k > 0.0 ? 1.0 : 0.7)), foot = vBox.w * 0.75 * pow(abs(k), 3.0), d = min(top - q.y, q.y - foot);
    return vec3(cov(min(d, (1.0 - abs(k)) * vBox.z)), 0.10 + 0.40 * smoothstep(2.0, 0.0, top - q.y), 0.0);
  }` },
  // A duck on the water; it looks to the left.
  { kind: DUCK, name: 'duck', glsl: `
  vec3 duck() {
    vec2 p = q / vBox.w; float body = (1.0 - length((p - vec2(0.12, 0.24)) / vec2(0.62, 0.27))) * 0.27, tail = min(0.10 - abs(p.y - 0.34 - (p.x - 0.62) * 0.5) - (p.x - 0.5) * 0.14, min(p.x - 0.4, 0.92 - p.x));
    vec2 a = p - vec2(-0.42, 0.30); float neck = min(0.10 - abs(a.x + 0.10 * a.y), min(a.y + 0.10, 0.46 - a.y)), head = 0.145 - length((p - vec2(-0.50, 0.78)) * vec2(0.88, 1.0)), bill = min(0.045 - abs(p.y - 0.75), min(-0.58 - p.x, p.x + 0.84));
    float d = max(max(body, tail), max(max(neck, head), bill)) * vBox.w; return vec3(cov(d), 0.16 + 0.35 * smoothstep(0.30, 0.50, p.y), 0.0);
  }` },
];

/** A hillside in fields, each `size` px, so many of them ploughed. */
function fields(o: Drawn, d: Depth, size: number, ploughed: number): void {
  const n = o.things.length;
  o.hill(d);
  const h = o.things[n]!;
  Object.assign(h, { kind: FIELDS, more: [0, size, ploughed, 0] });
}
/** A hedge along the ground from `a` to `b`: bushes that grow into each other. */
function hedge(o: Drawn, d: Depth, a: number, b: number, tall: number, seed: number, y = (X: number): number => o.ground(d, X) / o.u): void {
  const r = dice(seed);
  for (let X = a; X < b; X += tall * (0.42 + 0.4 * r())) {
    const high = tall * (1.0 + 0.45 * r());
    o.put(d, X, y(X) + tall * 0.34, { kind: CROWN, half: tall * (0.62 + 0.3 * r()), tall: high, seed: r(), a: [0, 0, 0, 0] });
  }
}
function fence(o: Drawn, d: Depth, a: number, b: number, tall: number): void {
  const step = tall * 1.5;
  for (let X = a; X < b; X += step) o.put(d, X, o.ground(d, X) / o.u + tall * 0.10, { kind: FENCE, half: step * 0.5 + 0.3, tall, seed: 0.5, a: [step * o.u, Math.max(0.7, tall * 0.042) * o.u, -X * o.u, (o.ground(d, X - step / 2) - o.ground(d, X + step / 2)) / (step * o.u)] });
}
/** A hole in a hillside, `w` px along, `down` px under its ridge, with a round door and a chimney; `lit` of its three windows are. */
function hole(o: Drawn, d: Depth, X: number, w: number, seed: number, lit: number, hearths: Hearth[], down = 0): void {
  const { u } = o, y = o.ground(d, X) / u + w * 0.07 + down, high = w * 0.36, flip = seed < 0.5 ? -1 : 1, cx = flip * w * 0.20, top = high * 0.98;
  o.put(d, X, y, { kind: HOLE, half: w * 0.62, tall: high, seed, a: [-flip * w * 0.06 * u, w * 0.056 * u, flip, lit], b: [cx * u, top * u, 0, 0] });
  hearths.push({ x: o.W - X * u + cx * u, y: (y - top) * u, size: w * 0.42 * u, air: d.air, seed });
}

/** What stands near enough for its leaves to be seen is drawn with them (leafed.ts), and flat. */
function inLeaf(o: Drawn): Thing[] {
  for (const t of o.things) if (t.kind === TREE || (t.kind === CROWN && t.tall > 62 * o.u && t.tall > t.half * 1.5)) {
    const crown = t.kind === CROWN;
    Object.assign(t, { kind: LEAFED, half: t.half * 1.12, a: [0, t.tall * (crown ? 0.030 : 0.034), 0, 0.30], b: [1, 1, 0.08, 0.26], more: [0, 0, 0, 0] });
  }
  return o.things;
}

/** Farmland. 0: fields over the hills and an oak; 1: potatoes in furrows, a farm; 2: an orchard by the lane, a hole in the hill; 3: the Far Downs' prairie. */
function open(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o, hearths: Hearth[] = [];
  const turn = seat * 1.7;
  if (seat === 3) {
    o.hill({ base: 1140, rise: 66, waves: 0.8, air: 0.70, low: 0.95, pool: 90, soft: 2.6, phase: [1.9, 0.6, 2.2] });
    o.hill({ base: 1204, rise: 60, waves: 0.75, air: 0.52, low: 0.90, pool: 90, soft: 1.6, phase: [0.2, 2.4, 1.0], rough: 6 });
    const c: Depth = { base: 1290, rise: 58, waves: 0.7, air: 0.32, low: 0.74, pool: 100, soft: 1.1, phase: [3.6, 1.0, 0.4], rough: 6 };
    lea(o, c, TURF, 0.36);
    trees(o, c, 407, 26, 48, 0, (X) => sst(120, 60, Math.abs(X - 860)));
    o.put(c, 322, o.ground(c, 322) / u + 5, { kind: TREE, half: 50, tall: 78, seed: 0.23, a: [0.30, 0.6, 0, 0], more: [-0.16, 0, 0, 0] });
    lea(o, { base: 1424, rise: 40, waves: 0.8, air: 0.07, low: 0.16, pool: 90, soft: 0.8, phase: [1.0, 3.3, 2.0], rough: 10 }, TURF, 0.26);
    grass(o, 409, 104, (X) => 0.75 + 0.25 * Math.sin(X * 0.004 + 2));
    return { things: inLeaf(o), hearths };
  }
  o.hill({ base: 1140, rise: 62, waves: 0.9, air: 0.70, low: 0.95, pool: 90, soft: 2.6, phase: [2.4 + turn, 1.2, 0.2 + turn] });
  const a: Depth = { base: 1196, rise: 58, waves: 1.0, air: 0.46, low: 0.70, pool: 80, soft: 1.5, phase: [0.8 + turn, 3.0, 2.0 + turn] };
  fields(o, a, 40, 0.3);
  trees(o, a, 401 + seat, 26, 26, 0, (X) => 0.30 + 0.45 * Math.sin(X * 0.008 + turn));
  const b: Depth = { base: 1276, rise: 60, waves: 0.9, air: 0.24, low: 0.46, pool: 90, soft: 1.1, phase: [3.4 + turn, 1.6, 0.9] };
  fields(o, b, 74, 0.45);
  const r = dice(411 + seat);
  if (seat === 0) {
    hole(o, b, 292, 168, 0.71, 3, hearths, 8), hole(o, b, 700, 110, 0.33, 1, hearths), hole(o, b, 1490, 110, 0.62, 1, hearths);
    trees(o, b, 421, 46, 58, 0, (X) => 0.25 + 0.35 * Math.sin(X * 0.011 + 0.8));
    const c: Depth = { base: 1366, rise: 48, waves: 0.8, air: 0.10, low: 0.22, pool: 90, soft: 0.9, phase: [5.0, 1.0, 0.3], rough: 5 };
    fields(o, c, 150, 0.3);
    for (const [a, z, s] of [[520, 1240, 431], [-10, 130, 433]] as const) hedge(o, c, a, z, 21, s), hedge(o, c, a, z, 13, s + 1, (X) => o.ground(c, X) / u + 7);
    // The oak where the hedge ends.
    o.put(c, 512, o.ground(c, 512) / u + 7, { kind: TREE, half: 122, tall: 200, seed: 0.61, a: [0.25, 0, 0, 0] });
    fence(o, c, 1246, 1420, 27);
  } else if (seat === 1) {
    const farm: Depth = { ...b, air: 0.26, low: 0.5 };
    const smoke = house(o, farm, 316, 124, dice(5), 0.6, 0, 0.8), barn = house(o, farm, 436, 96, dice(9), 0, 0, 0.9);
    if (smoke) hearths.push(smoke);
    if (barn && r() < 0) hearths.push(barn);
    o.put(b, 262, o.ground(b, 262) / u + 5, { kind: CROWN, half: 40, tall: 88, seed: 0.44 }), o.put(b, 490, o.ground(b, 490) / u + 5, { kind: CROWN, half: 33, tall: 70, seed: 0.17 });
    trees(o, b, 441, 52, 50, 0, (X) => (X < 560 ? 0 : 0.4 + 0.3 * Math.sin(X * 0.009)));
    const c: Depth = { base: 1340, rise: 20, waves: 1, air: 0.10, low: 0.30, pool: 70, soft: 0.9, phase: [2.2, 0.6, 1.8] };
    hedge(o, { ...c, air: 0.17 }, -10, 1500, 26, 443);
    o.things.push({ kind: ROWS, x: W / 2, y: H + 10, half: W / 2, tall: (1440 - c.base + 10) * 2 * u, seed: 0, soft: 0.9, air: c.air, low: 0.04, foot: H, pool: 90 * u, a: [W / 2 - 560 * u, 232 * u, 74 * u, c.rise * u], b: [...c.phase, u] });
    for (const [X, s, k] of [[268, 0.31, 1.25], [180, 0.72, 0.8], [900, 0.55, 0.9]] as const) o.put({ ...c, air: 0.09, low: 0.2 }, X, 1372 + 14 * k, { kind: HAY, half: 27 * k, tall: 56 * k, seed: s });
  } else {
    hole(o, b, 346, 232, 0.31, 3, hearths, 14), hole(o, b, 1000, 120, 0.8, 1, hearths);
    o.put(b, 224, o.ground(b, 224) / u + 4, { kind: CROWN, half: 25, tall: 50, seed: 0.41 });
    trees(o, b, 451, 50, 52, 0, (X) => (X > 230 && X < 520 ? 0 : 0.35 + 0.3 * Math.sin(X * 0.010 + 2)));
    const c: Depth = { base: 1372, rise: 36, waves: 0.8, air: 0.12, low: 0.32, pool: 90, soft: 0.9, phase: [1.2, 2.0, 3.3], rough: 4 };
    lea(o, c, TURF, 0.40);
    // Fruit trees in two lines, low and round.
    for (const [X0, k] of [[520, 0.8], [560, 1]] as const) for (let i = 0; i < 8; i++) {
      const X = X0 + i * 112 * k + 14 * r(), tall = (78 + 14 * r()) * k;
      o.put({ ...c, air: k < 1 ? 0.19 : 0.11 }, X, o.ground(c, X) / u + (k < 1 ? -4 : 12), { kind: TREE, half: tall * 0.52, tall, seed: r(), a: [0.30, 0, 0, 0] });
    }
    fence(o, c, -20, 470, 33);
    hedge(o, c, 1470, 1900, 26, 457);
  }
  const e: Depth = { base: 1420, rise: 18, waves: 1.0, air: 0.04, low: 0.10, pool: 80, soft: 0.8, phase: [2.0 + turn, 3.0, 4.4] };
  if (seat !== 1) lea(o, e, TURF, 0.24);
  grass(o, 461 + seat, seat === 1 ? 26 : 46, (X) => (seat === 1 ? 0.2 : 0.5) + 0.5 * Math.sin(X * 0.0051 + turn));
  return { things: inLeaf(o), hearths };
}

/** 0: the green hills, with somebody's window far off; 1: the hills of Scary, deep in the folds, rowans and a quarry's stones; 2: the Far Downs, bare. */
function heights(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o, hearths: Hearth[] = [];
  const bare = seat === 2, t = seat * 2.1;
  o.hill({ base: 1130, rise: 130, waves: 0.9, air: 0.72, low: 0.96, pool: 150, soft: 2.8, phase: [2.2 + t, 0.9, 1.4] });
  const a: Depth = { base: 1190, rise: bare ? 130 : 150, waves: 1.0, air: 0.54, low: 0.93, pool: 150, soft: 1.7, phase: [4.6 + t, 2.2, 0.3] };
  o.hill(a);
  if (!bare) trees(o, a, 471, 20, 24, 0, (X) => 0.1 + 0.6 * Math.sin(X * 0.007 + 1 + t));
  const b: Depth = { base: 1286, rise: 168, waves: 0.9, air: 0.30, low: 0.72, pool: 170, soft: 1.2, phase: [1.0 + t, 0.2, 2.6], rough: 4 };
  if (seat === 0) fields(o, b, 88, 0.2);
  else lea(o, b, TURF, 0.36);
  if (seat === 0) hole(o, b, 372, 124, 0.71, 3, hearths, 58);
  if (bare) for (const [X, wide] of [[470, 74], [560, 40], [1240, 90]] as const) {
    // Chalk, where the turf has slid.
    const y = o.ground(b, X) / u + 46;
    o.put({ ...b, air: 0.42 }, X, y, { kind: WALL, half: wide / 2, tall: 13, seed: 0.4, a: [-X * u, 0, 0, 0], b: [0, 0, 0, u] });
  } else trees(o, b, 473 + seat, 40, 52, 0, (X) => 0.12 + 0.5 * Math.sin(X * 0.0085 + 2 + t));
  const c: Depth = { base: 1376, rise: 120, waves: 0.85, air: 0.15, low: 0.58, pool: 160, soft: 0.95, phase: [3.1 + t, 1.7, 0.8], rough: 5 };
  lea(o, c, TURF, 0.40);
  if (seat === 0) {
    o.put(c, 330, o.ground(c, 330) / u + 6, { kind: TREE, half: 84, tall: 142, seed: 0.37, a: [0.27, 0, 0, 0] });
    hedge(o, c, 700, 1180, 22, 477);
  } else if (seat === 1) {
    for (const [X, tall, s] of [[300, 118, 0.52], [352, 92, 0.21], [1010, 110, 0.77]] as const) o.put(c, X, o.ground(c, X) / u + 6, { kind: TREE, half: tall * 0.44, tall, seed: s, a: [0.34, 0.2, 0, 0] });
    hedge(o, c, 420, 560, 20, 479), hedge(o, c, 1090, 1210, 24, 481);
  } else o.put(c, 336, o.ground(c, 336) / u + 5, { kind: TREE, half: 62, tall: 84, seed: 0.83, a: [0.34, 0.8, 0, 0], more: [-0.26, 0, 0, 0] });
  o.hill({ base: 1420, rise: 22, waves: 1.0, air: 0.04, low: 0.12, pool: 90, soft: 0.8, phase: [0.4 + t, 2.8, 1.1], rough: 8 });
  grass(o, 483 + seat, bare ? 84 : 44, (X) => 0.55 + 0.45 * Math.sin(X * 0.0049 + t));
  return { things: inLeaf(o), hearths };
}

/** 0: the mill by the Water; 1: the Brandywine, broad and slow, a boat by its bank. */
function water(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o, at = SHORE * 1440, hearths: Hearth[] = [];
  o.hill({ base: at - 34, rise: 72, waves: 0.9, air: 0.70, low: 0.95, pool: 80, soft: 2.8, phase: [0.8 + seat * 2, 1.2, 0.9] });
  fields(o, { base: at - 14, rise: 40, waves: 0.8, air: 0.54, low: 0.92, pool: 50, soft: 1.6, phase: [2.4 + seat, 0.3, 1.2] }, 44, 0.3);
  const shore: Depth = { base: at - 3, rise: 9, air: 0.48, low: 0.94, pool: 26, soft: 1.4, phase: [2.0, 0.4 + seat, 3.1] };
  o.hill({ ...shore, air: 0.86, low: 0.96, pool: 40, rough: 12 });
  o.things.push({ kind: WATER, x: W / 2, y: H, half: W / 2 + 20, tall: H * (1 - SHORE), seed: 0, soft: 1.6, air: 0.96, low: 0.12, foot: H, pool: 1 });
  trees(o, shore, 491 + seat, 16, 40, 0, (X) => 0.40 + 0.45 * Math.sin(X * 0.006 + 1 + seat), undefined, true);
  if (seat === 0) {
    const bank: Depth = { base: at + 15, rise: 20, air: 0.20, low: 0.36, pool: 40, soft: 1.0, phase: [0.9, 1.4, 0.2], ends: 780 };
    const y = (X: number): number => o.ground(bank, X) / u;
    const both = (X: number, foot: number, t: Parameters<Drawn['put']>[3]): void => (o.put(bank, X, foot, { ...t, mirror: true, soft: 2.2 * u }), o.put(bank, X, foot, t));
    o.hill(bank, true), o.hill(bank);
    trees(o, bank, 497, 36, 112, 0, (X) => (X > 170 && X < 470 ? 0 : 0.85 - 0.6 * sst(440, 700, X)), 720, true);
    // (Its foot is above the far shore, for its windows' sake: air.ts.)
    // The house with its gable to the water, the low one beside it, and the wheel between it and the stream.
    const mill = (X: number, w: number, h: number, rise: number, gable: number, seed: number, lit: number, chimney: number): void =>
      both(X, y(X) + 5, { kind: HOUSE, half: w * 0.62, tall: h + rise + w * 0.14, seed, a: [w * u, h * u, rise * u, gable * u], b: [w * 0.62 * u, chimney * u, (h + rise + 12) * u, 1 + lit], more: [0, 0, 0, 0] });
    mill(252, 96, 44, 36, 0, 0.21, 0.26, 0), mill(326, 112, 78, 48, 62, 0.37, 0.30, 7);
    hearths.push({ x: W - (326 - 13) * u, y: (y(326) + 5 - 138) * u, size: 96 * u, air: 0.2, seed: 0.05 });
    both(402, at + 42, { kind: WHEEL, half: 46, tall: 92, seed: 0.3, a: [6.5 * u, 0, 0, 0] });
    hedge(o, bank, 470, 620, 15, 499, y);
  } else {
    const spit: Depth = { base: at + 30, rise: 22, air: 0.26, low: 0.42, pool: 40, soft: 1.0, phase: [2.9, 0.4, 1.2], ends: 620 };
    o.hill(spit, true), o.hill(spit);
    trees(o, spit, 503, 40, 124, 0, (X) => 0.9 - 0.7 * sst(260, 540, X), 560, true, true);
    for (const mirror of [true, false]) o.put({ ...spit, air: 0.16, low: 0.24 }, 420, at + 74, { kind: BOAT, half: 47, tall: 21, seed: 0.4, mirror, ...(mirror ? { soft: 2 * u } : {}) });
  }
  const near: Depth = { base: 1420, rise: 0, air: 0.04, low: 0.10, pool: 60, soft: 0.75, phase: [0, 0, 0] }, r = dice(61 + seat);
  for (const [X0, wide, n, tall] of seat ? ([[150, 210, 26, 200], [860, 120, 12, 150], [1500, 180, 16, 190]] as const) : ([[70, 150, 22, 190], [1080, 150, 14, 150]] as const)) for (let i = 0; i < n; i++) {
    const g = (r() + r() + r()) / 1.5 - 1, high = tall * (0.45 + 0.6 * r()) * (1 - 0.45 * Math.abs(g)), lean = -high * (0.05 + 0.30 * r()) + g * high * 0.12;
    o.put(near, X0 + g * wide, 1432, { kind: REED, half: Math.abs(lean) + 14, tall: high, seed: r(), a: [lean * u, (r() - 0.5) * 5 * u, (1.7 + 1.3 * r()) * u, r() < 0.2 ? 1 : 0] });
  }
  // (Lamps and the water are told apart by the far shore.)
  for (const t of o.things) if (t.mirror) t.mirror = 'below';
  return { things: inLeaf(o), hearths };
}

/** 0: the Woody End, beeches far apart and one that is very old; 1: birches and hazel by a glade. */
function* wood(o: Grown, seat: number): Generator<void, void> {
  const row = (f: Off, seed: number, step: number, w: number, rich: number): void => {
    const r = dice(seed);
    for (let X = step * 0.2; X < o.wide * 0.72; X += step * (0.45 + 1.2 * r())) slender(o, f, X, f.foot + 24 * (r() - 0.5), w * (0.7 + 0.6 * r()), r, rich);
  };
  row({ air: 0.87, low: 1, foot: 1180, pool: 300, soft: 2.4 }, 505 + seat, 74, 7, 0);
  yield;
  row({ air: 0.70, low: 1, foot: 1236, pool: 300, soft: 1.7 }, 509 + seat, 150, 12, 0.5);
  yield;
  const third: Off = { air: 0.44, low: 0.94, foot: 1330, pool: 290, soft: 1.15 };
  row(third, 521 + seat, 330, 17, 0.8);
  o.ground(third, 1312, 30, 1.0, 12, [2.0 + seat, 0.5, 3.1], 0.55);
  yield;
  const r = dice(541 + seat);
  const near = seat
    ? ([[{ air: 0.18, low: 0.52, foot: 1400, pool: 170, soft: 0.8 }, 1360, [1.4, 1.0, 5.2], [[1240, 15], [700, 12], [120, 14]]], [{ air: 0.05, low: 0.24, foot: 1440, pool: 160, soft: 0.75 }, 1400, [2.6, 2.9, 1.7], [[1420, 20], [470, 17], [270, 22]]]] as const)
    : ([[{ air: 0.18, low: 0.52, foot: 1400, pool: 170, soft: 0.8 }, 1360, [3.4, 1.0, 5.2], [[1450, 20], [860, 17], [60, 20]]], [{ air: 0.05, low: 0.24, foot: 1440, pool: 160, soft: 0.75 }, 1400, [0.6, 2.9, 1.7], [[1150, 24]]]] as const);
  for (const [f, base, turns, stems] of near) {
    const y = o.line(base, 26, 1.2, turns);
    for (const [X, w] of stems) {
      slender(o, f, X, y(X) + 30, w, r, 1);
      yield;
    }
    // The great one: three grown men could not reach round it.
    if (!seat && f.air < 0.1) {
      const great: Off = { ...f, air: 0.12, low: 0.36, soft: 1.0 };
      slender(o, great, 292, y(292) + 34, 44, r, 1.3);
      yield;
      for (let i = 0; i < 9; i++) o.put(great, LEAVES, 292 + (i % 2 ? 1 : -1) * (80 + 190 * r()), 640 + 170 * r(), 80 + 70 * r(), 40 + 30 * r(), r(), [6.4 * o.u, 0.9]);
    }
    o.ground(f, base, 26, 1.2, 16, turns, 0.55);
    for (const [X, w] of stems) heap(o, f, X, y(X) + 4, w * 1.3, r(), 0.55);
    if (!seat && f.air < 0.1) heap(o, f, 292, y(292) + 6, 40, r(), 0.5);
    tufts(o, f, y, r, 84, 26, 0.55);
    yield;
  }
}

const GREEN = { tint: [1.0, 1.10, 0.80], near: [0.95, 1.12, 0.72], lamps: 0.85, lamp: [1, 0.64, 0.28] } as const;
const rgb = (c: readonly [number, number, number]): [number, number, number] => [...c];
const LAND = { ...GREEN, tint: rgb(GREEN.tint), near: rgb(GREEN.near), lamp: rgb(GREEN.lamp), haze: 0.74, sway: 4, smoke: [0.9, 0.28, 0] as const };

export const shire: Zone = {
  id: 'shire',
  shapes: SHAPES,
  scenes: {
    town: 'shire',
    open: {
      ...LAND, make: open, tint: [1.08, 1.30, 0.76], near: [1.45, 1.95, 0.84], seats: 4, only: { 'far-downs': [3] }, best: [384, 330, 356, 322], from: 0.62, to: 0.82, say: 'fields between hedges, an oak or an orchard, a farm; the Far Downs only grass',
      // Somebody on the way home with a lantern.
      goers: [{ make: (o, X) => o.put({ base: 190, rise: 0, air: 0.12, low: 0.12, pool: 10, soft: 0.8, phase: [0, 0, 0] }, X, 172, { kind: GLOW, half: 13, tall: 30, seed: 0.5, a: [0.8, 0, 0, 0] }), from: [1100, 1392], to: [560, 1384], seconds: 70, every: [300, 900], when: 'night', bob: [1.2, 0.9] }],
    },
    heights: { ...LAND, make: heights, tint: [1.08, 1.30, 0.80], near: [1.45, 1.95, 0.84], top: 0.55, seats: 3, only: { 'far-downs': [2] }, best: [336, 326, 336], from: 0.58, to: 0.82, say: 'round green hills behind one another; the Far Downs bare, with chalk' },
    water: {
      ...LAND, make: water, seats: 2, best: [340, 420], from: 0.62, to: 0.80, haze: 0.90, tint: [0.92, 1.03, 0.98], near: [0.98, 1.06, 0.86], sway: 3, water: true, say: 'the mill by the Water, or the Brandywine with a boat',
      goers: [{ make: (o, X) => [0, 34, 60].forEach((x, i) => o.put({ base: 190, rise: 0, air: 0.10, low: 0.16, pool: 10, soft: 0.7, phase: [0, 0, 0] }, X - x, 190 - i * 5, { kind: DUCK, half: 13 - i * 2, tall: 13 - i * 2, seed: 0.5 })), from: [560, 1262], to: [900, 1286], seconds: 80, every: [200, 700], when: 'day', bob: [0.7, 3.1] }],
    },
    wood: { grow: wood, like: 'light', seats: 2, best: [430, 400], tint: { far: [1.02, 1.06, 0.86], glow: [1.15, 1.1, 0.8] }, within: [520, 1110, 260, 190], say: 'oaks and beeches far apart, light between them' },
  },
};
