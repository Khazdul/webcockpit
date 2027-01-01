// Rivendell: the deep valley where the Bruinen comes down in falls. Its sides are steep and wooded from the floor to the edge, soft in the spray; a slender bridge without anything to hold on to goes
// over the water, and above the bank stands the house of Elrond, white, its windows warm at night. No snowy tops: whoever is in the valley does not see over its edge.

import { sst } from '../../../../../../src/weather/worker/env';
import { FIR, REED, type Shape, WATER } from '../draw';
import { type Grown, type Off, STONE as ROUND } from '../grown';
import { grass } from '../places';
import { type Depth, Drawn, type Made, SHORE, dice } from '../scenes';
import { heap, slender, tufts } from '../woods';
import { leafed } from './leafed';
import { bank, boulder, hanger, scrub, track, wooded } from './ruin';
import { lea, turf } from './turf';
import type { Zone } from './zone';

const TURF = 32, LEAFED = 33, HOME = 34, STONE = 36, TRACK = 37, BOW = 38, BANK = 39, SCRUB = 40, WOOD = 41, FALL = 42, SCAR = 43, PARAPET = 44, POST = 45;
const SHAPES: readonly Shape[] = [
  turf(TURF), leafed(LEAFED), boulder(STONE), track(TRACK), bank(BANK), scrub(SCRUB), hanger(WOOD),
  // The house: a wide low storey behind a row of open arches, a smaller one over it to one side, both under plain roofs with wide eaves. No tower: it is a house, not a church.
  // a: the walls' tone, the roofs'; how many of its lights burn (0 to 1).
  { kind: HOME, name: 'home', glsl: `
  float roof_(vec2 p, float wide, float y0, float y1, float ridge) { return min(min(p.y - y0, y1 - p.y), (mix(wide, ridge, sat((p.y - y0) / (y1 - y0))) - abs(p.x)) * 0.7); }
  vec3 home() {
    // (It stands on a terrace of its own.)
    vec2 p = q / vBox.w * 1.16 - vec2(0.0, 0.16); float z = vBox.z / vBox.w * 1.16, u = vBox.w / 1.16;
    vec2 a = p, b = p - vec2(0.30 * z, 0.0);
    float wall = max(min(0.86 * z - abs(a.x), 0.40 - p.y), min(0.54 * z - abs(b.x), 0.72 - p.y)), roof = max(roof_(a, 0.93 * z, 0.385, 0.56, 0.78 * z), roof_(b, 0.61 * z, 0.705, 0.98, 0.42 * z));
    // The open arches below, five of them, of which the middle one is the door's; three windows above.
    float hole = -1.0, warm = 0.0;
    for (int i = 0; i < 8; i++) {
      float f = float(i); vec2 w = i < 5 ? vec2((f - 2.0) * 0.325 * z, 0.0) : vec2((0.30 + (f - 6.0) * 0.32) * z, 0.52); float hw = i < 5 ? 0.120 * z : 0.046 * z, hh = i < 5 ? 0.325 : 0.145; vec2 e = p - w;
      float d = e.y < hh - hw ? min(hw - abs(e.x), e.y) : hw - length(e - vec2(0.0, hh - hw)); hole = max(hole, d);
      float on = step(fract(f * 0.618 + 0.10), vA.z); warm += on * (cov(d * u) * (i < 5 ? 0.42 + 0.40 * exp(-dot(e - vec2(0.0, 0.17), e - vec2(0.0, 0.17)) * 60.0) : 0.85) + 0.06 * exp(min(d, 0.0) * 30.0));
    }
    float w = cov(wall * u), r = cov(roof * u), g = cov(hole * u) * w, eaves = smoothstep(0.05, 0.0, p.y > 0.42 ? 0.705 - p.y : 0.385 - p.y);
    return vec3(max(w, r), mix(mix(vA.x * (1.0 - 0.16 * eaves), vA.x * 0.36, g), vA.y, r), warm * w * (1.0 - r));
  }` },
  // The bridge: one slender bow of pale stone, thicker at its ends. a: how high it rises, how thick it is, px; its tone.
  { kind: BOW, name: 'bow', glsl: `
  vec3 bow() {
    float k = q.x / vBox.z, way = vA.x * (1.0 - k * k), thick = vA.y * (1.0 + 3.6 * k * k * k * k), d = min(min(way - q.y, q.y - way + thick), (1.0 - abs(k)) * vBox.z);
    return vec3(cov(d), vA.z * (1.0 - 0.08 * smoothstep(way - vA.y * 0.35, way - vA.y * 0.65, q.y)), 0.0);
  }` },
  // The fall: a soft veil as wide above as below, over the lip in one bow, and from a ledge once more, set a little to the side; each goes out in its own spray, the lower in a low wide cloud. No edge and no dark in it, hardly paler than the haze.
  // a: half its width, how far its sides are feathered, how far the ledge sets it aside, px; its tone. b: how much of it there is.
  { kind: FALL, name: 'fall', glsl: `
  float veil_(float x, float y, float top, float foot, float seed) {
    float t = (top - y) / (top - foot), k = (x - (noise(vec2(t * 0.13, seed + 0.3)).r - 0.5) * vA.x * 0.5) / vA.x;
    // Each side wavers for itself, and long strands run down it, none like the next.
    float wide = 0.80 + 0.50 * noise(vec2(t * 0.30, seed + (k < 0.0 ? 0.0 : 0.5))).g, side = smoothstep(wide + 0.28, wide - 0.30, abs(k)), warp = k + 0.5 * (noise(vec2(t * 0.20, seed + 0.8)).r - 0.5);
    float strand = noise(vec2(warp * 0.36 + seed, t * 0.07 + seed)).g * 0.6 + noise(vec2(warp * 0.95 + seed, t * 0.11)).r * 0.4;
    float lip = smoothstep(-0.10 * noise(vec2(k * 0.4, seed)).r, vA.y * 0.9 / (top - foot), t);
    return side * lip * (1.0 - smoothstep(0.55, 1.0, t + 0.25 * (strand - 0.5))) * mix(0.91, 1.0, smoothstep(0.30, 0.66, strand)) * (1.0 + 0.10 * exp(-max(t, 0.0) * 8.0));
  }
  float cloud_(vec2 p, vec2 r) { p /= r; return exp(-dot(p, p)) ; }
  vec3 fall() {
    float H = vBox.w, a = veil_(q.x, q.y, H * 0.99, H * 0.42, vHow.y), b = veil_(q.x - vA.z, q.y, H * 0.61, H * 0.02, vHow.y + 0.37), n = 0.75 + 0.5 * noise(vec2(q.x / H * 0.7, q.y / H * 0.9 + vHow.y)).r;
    float spray = 0.34 * n * cloud_(q - vec2(vA.z * 0.6, H * 0.57), vec2(vA.x * 1.7, H * 0.055)) + 0.85 * n * cloud_(q - vec2(vA.z, H * 0.13), vec2(vBox.z * 0.46, H * 0.10)), veil = max(a, b);
    return vec3(sat(vB.x * veil + spray * (1.0 - vB.x * veil)) * smoothstep(0.0, 0.08, q.y / H), vA.w, 0.0);
  }` },
  // A cliff in the valley's side, its upper edge uneven, its sides lost in the wood. a: its tone; a notch in its middle for a fall (1).
  { kind: SCAR, name: 'scar', glsl: `
  vec3 scar() {
    float k = q.x / vBox.z, n = noise(vec2(q.x / uSize.y * 0.9, vHow.y)).r, top = vBox.w * (0.96 - 0.22 * n - 0.30 * k * k * k * k), e = vBox.z * (0.97 - 0.20 * noise(vec2(q.y / uSize.y * 1.3, vHow.y + 0.4)).g - 0.05 * q.y / vBox.w) - abs(q.x);
    if (vA.y > 0.5) { float mid = abs(q.x) / vBox.w; top = vBox.w * (0.94 + 0.20 * (n - 0.5) * smoothstep(0.10, 0.9, mid) - 0.045 * exp(-pow(mid / 0.13, 2.0))); e = 99.0; }
    return vec3(cov(min(top - q.y, e)), vA.x * (0.86 + 0.28 * noise(vec2(q.x * 1.7, q.y * 0.45) / uSize.y * 1.2 + vHow.y).r), 0.0);
  }` },
  // A terrace's low wall, plain, a flat stone along its top. a: its tone, the flat stone's height, px.
  { kind: PARAPET, name: 'parapet', glsl: `
  vec3 parapet() { float under = smoothstep(vA.y * 2.2, vA.y * 1.02, vBox.w - q.y) * step(vA.y, vBox.w - q.y); return vec3(cov(vBox.w - q.y), vA.x * (0.94 + 0.12 * noise(q / uSize.y * 0.7).r) * (1.0 - 0.07 * under), 0.0); }` },
  // A slim pillar with a lamp on it. a: half its width, px; its tone.
  { kind: POST, name: 'post', glsl: `
  vec3 post() {
    float w = vA.x, x = abs(q.x), s = w * 1.15, y = vBox.w - q.y - s * 8.0, lamp_ = y - s * 2.2, d = max(min(w * (1.12 - 0.25 * q.y / vBox.w) - x, y - s * 4.0), min(w * 1.7 - x, min(y - s * 3.7, s * 4.7 - y)));
    float glass = min(s * (0.86 - 0.16 * lamp_ / s) - x, s * 1.35 - abs(lamp_)), hat = min((y - s * 0.05) * 1.1 - x, s * 0.95 - y); vec2 l = vec2(q.x, lamp_); float glow = cov(glass) + 0.13 * exp(-dot(l, l) / (s * s * 12.0)), body = max(cov(d), max(cov(glass), cov(hat)));
    return vec3(max(body, 0.30 * glow), mix(0.2, vA.y, body), glow * (1.0 - cov(hat)));
  }` },
];

const tree = (o: Drawn, d: Depth, X: number, y: number, tall: number, seed: number, half = 0.44): void =>
  o.put(d, X, y, { kind: LEAFED, half: tall * half, tall, seed, a: [0, Math.max(0.8, tall * 0.026 * o.u), 0, 0.24], b: [0.85, 1, 0.09, 0.20] });
const bush = (o: Drawn, d: Depth, X: number, y: number, half: number, tall: number, tone = 0.12): void => o.put(d, X, y, { kind: SCRUB, half, tall, seed: (X * 0.173) % 1, a: [tone, 0, 0, 0] });
const NEAR: Depth = { base: 1420, rise: 20, waves: 1.0, air: 0.04, low: 0.10, pool: 80, soft: 0.8, phase: [2.0, 3.0, 4.4] };

/** The valley's head: a cliff all along with a fall over it at X, and the two sides that meet before its foot. `foot`: where that is; `tall`: the fall. */
function head(o: Drawn, X: number, foot: number, tall: number, wide = 0.075, t = 0): void {
  const { u } = o, d: Depth = { base: foot, rise: 0, air: 0.66, low: 0.96, pool: tall * 1.1, soft: 2.4, phase: [0, 0, 0] }, meet = (w: number): number => 4.71 - 0.0021 * w * X;
  wooded(o, { base: foot - tall * 0.96, rise: 110, waves: 1.3, air: 0.70, low: 0.94, pool: 130, soft: 2.6, phase: [meet(1.3), 1.2 + t, 3.0] }, WOOD, 34, 0.13, 0.4);
  o.put({ ...d, air: 0.52, low: 0.96, pool: tall * 1.05 }, X, foot, { kind: SCAR, half: 1500, tall: tall * 1.10, seed: 0.37 + t * 0.1, a: [0.12, 1, 0, 0] });
  const half = tall * wide;
  o.put({ ...d, air: 0.60, low: 0.86, pool: tall * 0.8, soft: 1.6 }, X, foot + 6, { kind: FALL, half: tall * 0.75, tall: tall * 1.025, seed: 0.3, a: [half * u, 9 * u, half * 0.67 * u, 1.0], b: [0.98, 0, 0, 0] });
  wooded(o, { base: foot - tall * 0.36, rise: tall * 0.95, waves: 2.0, air: 0.46, low: 0.86, pool: tall * 0.55, soft: 1.8, phase: [meet(2.0), 4.71 - 0.0053 * 2.0 * X, 1.0 + t] }, WOOD, 28, 0.14, 0.6);
}

/** 0: the white house on its shelf over the river, the falls and the bridge beside it; 1: from a terrace, the valley in the evening's mist. */
function town(W: number, H: number, seat: number): Made {
  const o = new Drawn(W, H), { u } = o;
  if (seat === 0) {
    head(o, 552, 1268, 290);
    const s: Depth = { base: 1290, rise: 100, waves: 1.6, air: 0.28, low: 0.62, pool: 130, soft: 1.2, phase: [0.95, 4.71 - 0.00848 * 640 + 6.28, 1.0] }, y = (X: number): number => o.ground(s, X) / u;
    o.put({ ...s, air: 0.20, low: 0.26 }, 606, 1326, { kind: BOW, half: 196, tall: 84, seed: 0, a: [68 * u, 9 * u, 0.95, 0] });
    tree(o, { ...s, air: 0.36, low: 0.5 }, 96, y(96) + 12, 190, 0.61);
    o.put({ ...s, air: 0.20, low: 0.30, pool: 60 }, 290, y(290) + 14, { kind: HOME, half: 168, tall: 202, seed: 0.2, a: [0.95, 0.22, 0.7, 0] });
    lea(o, s, TURF, 0.36);
    for (const [X, tall, sd] of [[58, 140, 0.83], [880, 150, 0.37]] as const) tree(o, { ...s, air: 0.20, low: 0.32 }, X, y(X) + 12, tall, sd);
    bush(o, { ...s, air: 0.20, low: 0.30 }, 150, y(150) + 14, 40, 22);
    const c: Depth = { base: 1376, rise: 70, waves: 1.3, air: 0.12, low: 0.34, pool: 110, soft: 1.0, phase: [3.6, 1.0, 0.3], rough: 5 };
    tree(o, { ...c, air: 0.10, low: 0.2 }, 1040, o.ground(c, 1040) / u + 12, 300, 0.61);
    lea(o, c, TURF, 0.34);
  } else {
    head(o, 330, 1330, 350, 0.075, 1.3);
    const p: Depth = { base: 1440, rise: 0, air: 0.16, low: 0.12, pool: 200, soft: 0.9, phase: [0, 0, 0] };
    tree(o, { ...p, base: 1360, air: 0.12, low: 0.2 }, 860, 1360, 400, 0.61, 0.5);
    o.put(p, 560, 1352, { kind: POST, half: 80, tall: 270, seed: 0.4, a: [7 * u, 0.94, 0, 0] });
    o.put(p, W / u / 2, 1440, { kind: PARAPET, half: W / u / 2, tall: 96, seed: 0.4, a: [0.94, 13 * u, 0, 0] });
    return { things: o.things };
  }
  lea(o, NEAR, TURF, 0.22);
  grass(o, 1131, 46, (X) => 0.5 + 0.5 * Math.sin(X * 0.0051));
  return { things: o.things };
}

/** The path goes steeply down into the valley; one sees the house far down there. */
function road(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o;
  head(o, 520, 1240, 240, 0.075, 0.7);
  const s: Depth = { base: 1236, rise: 50, waves: 1.4, air: 0.42, low: 0.78, pool: 90, soft: 1.5, phase: [0.8, 4.0, 2.0] };
  o.put({ ...s, air: 0.30, low: 0.42 }, 372, o.ground(s, 372) / u + 8, { kind: HOME, half: 74, tall: 88, seed: 0.2, a: [0.95, 0.22, 0.7, 0] });
  wooded(o, s, WOOD, 22, 0.16, 0.7, 372);
  const f: Depth = { base: 1282, rise: 14, waves: 0.8, air: 0.28, low: 0.34, pool: 20, soft: 1.1, phase: [1.4, 4.0, 2.2] };
  lea(o, f, TURF, 0.40);
  Object.assign(o.things.at(-1)!, { air: 0.32, low: 0.10, foot: 1430 * u, pool: 150 * u });
  o.put({ ...f, air: 0.28, low: 0.10 }, 520, 1440, { kind: TRACK, half: 520, tall: 160, seed: 0.3, foot: 1430 * u, pool: 150 * u, a: [150 * u, -60 * u, 170 * u, 0.62] });
  for (const [X, y, tall, k] of [[214, 1318, 330, 0.3], [150, 1346, 420, 0.7], [640, 1310, 280, 0.5], [724, 1350, 440, 0.2], [1010, 1330, 360, 0.6], [1330, 1350, 420, 0.4]] as const) o.put({ ...f, air: 0.12 + (1350 - y) * 0.0022, low: 0.15 + (1350 - y) * 0.0024, base: y, pool: 80 }, X, y, { kind: FIR, half: tall * (0.17 + 0.06 * k), tall, seed: k, a: [16, 0.8, 0, 0], more: [(k - 0.5) * 0.05, 0, 0, 0] });
  lea(o, { ...NEAR, base: 1428, rise: 10 }, TURF, 0.22);
  grass(o, 1147, 52, (X) => 0.15 + 0.85 * sst(130, 320, Math.abs(X - 560)));
  return { things: o.things };
}

/** The valley's floor: a meadow, a few great trees, the wooded sides in their mist. */
function open(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o;
  head(o, 548, 1250, 240, 0.075, 2.1);
  wooded(o, { base: 1246, rise: 40, waves: 0.9, air: 0.42, low: 0.80, pool: 90, soft: 1.5, phase: [2.4, 1.0, 2.0] }, WOOD, 40, 0.16);
  const c: Depth = { base: 1300, rise: 36, waves: 0.8, air: 0.24, low: 0.46, pool: 90, soft: 1.1, phase: [0.6, 4.0, 2.2], rough: 5 };
  lea(o, c, TURF, 0.46);
  tree(o, { ...c, air: 0.14, low: 0.26 }, 330, o.ground(c, 330) / u + 14, 290, 0.61, 0.5);
  tree(o, { ...c, air: 0.18, low: 0.30 }, 900, o.ground(c, 900) / u + 12, 220, 0.83, 0.5);
  const e: Depth = { base: 1380, rise: 30, waves: 0.8, air: 0.10, low: 0.24, pool: 90, soft: 0.9, phase: [5.1, 1.0, 0.3], rough: 5 };
  lea(o, e, TURF, 0.38), lea(o, NEAR, TURF, 0.22);
  grass(o, 1153, 48, (X) => 0.5 + 0.5 * Math.sin(X * 0.0047 + 1));
  return { things: o.things };
}

/** The Bruinen under the bridge, a fall behind it. */
function water(W: number, H: number): Made {
  const o = new Drawn(W, H), { u } = o, at = SHORE * 1440;
  head(o, 372, at + 4, 240, 0.075, 0.4);
  o.things.push({ kind: WATER, x: W / 2, y: H, half: W / 2 + 20, tall: H * (1 - SHORE), seed: 0, soft: 1.6, air: 0.96, low: 0.12, foot: H, pool: 1 });
  const d: Depth = { base: at + 8, rise: 0, air: 0.24, low: 0.36, pool: 50, soft: 1.2, phase: [0, 0, 0] };
  const both = (f: Depth, X: number, y: number, t: Parameters<Drawn['put']>[3]): void => (o.put(f, X, y, { ...t, mirror: true, soft: 2.2 * u }), o.put(f, X, y, t));
  // (Its own image is left out: so near the water it was only two dark lines.)
  o.put({ ...d, air: 0.16, low: 0.18 }, 400, at - 6, { kind: BOW, half: 250, tall: 96, seed: 0, a: [82 * u, 9 * u, 0.95, 0] });
  const side = (X: number, half: number, tall: number, seed: number, way: number, rise: number): ((X: number) => number) => {
    both(d, X, at + 16, { kind: BANK, half, tall, seed, a: [way, 0.5, rise, 0] });
    return (x) => at + 16 - tall * 0.92 * sst(0, rise, 0.5 + (0.5 * way * (X - x)) / half);
  };
  const right = side(-20, 250, 70, 0.13, 1, 0.22), left = side(1360, 760, 74, 0.55, -1, 0.07);
  for (const [X, y, tall, s] of [[96, right, 250, 0.61], [770, left, 230, 0.37], [880, left, 170, 0.83], [1180, left, 260, 0.61]] as const) tree(o, { ...d, air: 0.18, low: 0.28 }, X, y(X) + 10, tall, s);
  for (const [X, y, half, tall] of [[250, at + 74, 42, 22], [196, at + 88, 24, 13], [860, at + 96, 54, 30]] as const) both({ ...d, air: 0.12, low: 0.18, base: y }, X, y, { kind: STONE, half, tall, seed: (X * 0.137) % 1, a: [0.14, 0, 0, 0] });
  const near: Depth = { base: 1420, rise: 0, air: 0.04, low: 0.10, pool: 60, soft: 0.75, phase: [0, 0, 0] }, r = dice(1171);
  for (const [X0, wide, k, tall] of [[80, 130, 14, 140], [1100, 130, 14, 150]] as const) for (let i = 0; i < k; i++) {
    const g = (r() + r() + r()) / 1.5 - 1, high = tall * (0.45 + 0.6 * r()) * (1 - 0.45 * Math.abs(g)), lean = -high * (0.05 + 0.30 * r()) + g * high * 0.12;
    o.put(near, X0 + g * wide, 1432, { kind: REED, half: Math.abs(lean) + 14, tall: high, seed: r(), a: [lean * u, (r() - 0.5) * 5 * u, (1.7 + 1.3 * r()) * u, 0] });
  }
  return { things: o.things };
}

/** Great beeches, far apart, on the valley's floor. */
function* wood(o: Grown): Generator<void, void> {
  const r = dice(1187), turns = (k: number): readonly [number, number, number] => [0.6 + k * 0.9, 1.0 + k, 2.0 + k * 1.7];
  const rows: readonly (readonly [Off, number, number, number, number, number])[] = [
    [{ air: 0.86, low: 1, foot: 1160, pool: 330, soft: 2.4 }, 1160, 30, 104, 9, 0],
    [{ air: 0.68, low: 0.98, foot: 1220, pool: 320, soft: 1.7 }, 1214, 36, 230, 15, 0.5],
    [{ air: 0.42, low: 0.90, foot: 1310, pool: 300, soft: 1.2 }, 1296, 40, 470, 25, 0.9],
  ];
  for (const [n, [f, base, rise, step, wide, rich]] of rows.entries()) {
    const y = o.line(base, rise, 0.9, turns(n));
    for (let X = step * 0.3; X < o.wide * 0.74; X += step * (0.4 + 1.2 * r())) slender(o, f, X, y(X) + 24, wide * (0.65 + 0.7 * r()), r, rich), n === 2 && (yield);
    o.ground(f, base, rise, 0.9, 6 + 3 * n, turns(n), n ? 0.44 : 0);
    yield;
  }
  const near: Off = { air: 0.06, low: 0.24, foot: 1440, pool: 170, soft: 0.75 }, ny = o.line(1398, 40, 0.8, turns(4));
  o.put(near, ROUND, 316, ny(316) + 14, 54, 40, 0.37);
  for (const [X, wd] of [[512, 48], [1240, 40]] as const) { slender(o, near, X, ny(X) + 34, wd, r, 1.3); heap(o, near, X, ny(X) + 8, wd * 1.1, r(), 0.46); yield; }
  o.ground(near, 1398, 40, 0.8, 12, turns(4), 0.46);
  tufts(o, near, ny, r, 84, 28, 0.46);
}

type Three = [number, number, number];
const LAND = { tint: [1.0, 1.18, 0.90] as Three, near: [1.24, 1.50, 1.12] as Three, haze: 0.92, pale: [1.70, 1.96, 1.84] as Three, sway: 3, night: [0.95, 0.35] as const, from: 0.54, nightly: 0.48, to: 0.80, lamp: [1, 0.70, 0.36] as Three };
const over = (X: number) => (W: number, H: number): [number, number][] => [[W - (X * H) / 1440, 2 * W]];

export const rivendell: Zone = {
  id: 'rivendell',
  shapes: SHAPES,
  scenes: {
    town: { ...LAND, make: town, above: over(900), top: 0.5, seats: 2, best: [380, 372], awake: true, lamps: 0.85, say: "the white house over the river, falls and a slender bridge; the valley from a terrace" },
    road: { ...LAND, make: road, above: over(900), top: 0.5, best: [400], awake: true, lamps: 0.85, say: 'the path down into the valley, the house far below' },
    open: { ...LAND, make: open, above: over(900), top: 0.55, best: [400], say: "a meadow on the valley's floor under great trees" },
    water: { ...LAND, make: water, above: over(1700), top: 0.48, best: [400], from: 0.54, to: 0.79, tint: [0.92, 1.06, 1.02], near: [1.22, 1.36, 1.22], water: true, say: 'the Bruinen under its slender bridge, a fall behind it' },
    wood: { grow: wood, like: 'light', best: [420], within: [420, 1060, 300, 240], tint: { far: [0.98, 1.08, 0.94], lit: [0.92, 0.96, 0.86], leaf: [1.10, 1.04, 0.66], glow: [1.02, 1.08, 0.82] }, say: 'great beeches far apart' },
  },
};
