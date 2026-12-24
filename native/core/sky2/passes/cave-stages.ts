// The rock of the caves (stage.ts): one low and winding, one wide with a pool,
// and the hewn halls of the Dwarves. Metres, the eye in the origin; y is
// up, z into the picture. `what` of them: how wet it is, and where the water is (blue near 1).

import type { Stage } from '../stage';

const ROCK = `
// Cones that hang from above (or stand on the floor, upside down): one in every square of the plan, its own length.
float spikes(vec3 p, float cell, float tip, float vary, float slope, float seed) {
  vec2 g = floor(p.xz / cell); float d = 9.0;
  for (int i = 0; i < 4; i++) {
    vec2 c = g + vec2(i & 1, i >> 1) - step(fract(p.xz / cell), vec2(0.5));
    vec2 r = hash2(c + seed), at = (c + 0.5 + (r - 0.5) * 0.7) * cell;
    float k = hash(c * 1.7 + seed + 3.1);
    if (k < 0.38) continue;
    float up = p.y - (tip + vary * hash(c + seed * 2.0 + 9.0));
    float wide = max(up, 0.0) * slope * (0.6 + k) + 0.012 + 0.012 * sin(p.y * 17.0 + k * 40.0);
    d = min(d, (up < 0.0 ? length(vec2(length(p.xz - at), up)) : length(p.xz - at)) - min(wide, cell * 0.42));
  }
  return d * 0.86;
}
`;

const NARROW = `${ROCK}
const float FAR = 26.0;
const vec3 FLAME = vec3(0.95, -0.55, 1.3);
vec2 way(float z) { return vec2(0.55 * sin(z * 0.42) + 0.030 * z * sin(z * 0.17 + 1.0), 0.16 * sin(z * 0.5 + 1.0) - 0.022 * z); }
float map(vec3 p) {
  vec2 c = way(p.z) * smoothstep(0.0, 3.0, p.z);
  vec3 q = p; q.xy -= c;
  float big = fbm(q * 0.75 + uSeed) - 0.5, fine = fbm(q * vec3(2.4, 3.1, 2.4) + uSeed + 11.0) - 0.5;
  float r = 1.32 + 0.30 * sin(p.z * 0.9 + uSeed) - 0.012 * p.z;
  // Taller than it is wide, and cracked along its layers.
  float d = r - length(q.xy * vec2(1.06, 0.88) + vec2(0.0, 0.1));
  float layers = fbm(vec3(q.x * 0.6, q.y * 5.5 + q.x * 1.4, q.z * 0.8) + uSeed);
  d += big * 1.15 + fine * 0.30 + (layers - 0.5) * 0.13;
  float floor_ = q.y + 0.92 + 0.22 * (fbm(vec3(q.xz * 1.9, uSeed)) - 0.5) - 0.10 * smoothstep(0.55, 0.8, fbm(vec3(q.xz * 3.3, uSeed)));
  return smin(d, floor_, 0.35) * 0.8;
}
vec3 what(vec3 p, vec3 n) { float w = smoothstep(0.45, 0.75, fbm(p * vec3(1.6, 0.35, 1.6) + uSeed)); return vec3(w, 0.0, fbm(p * 1.3 + 5.0)); }`;

const WIDE = `${ROCK}
const float FAR = 46.0;
const vec3 FLAME = vec3(2.1, -0.75, 4.2);
const float WATER = -1.42;
float ground(vec3 p) {
  float bank = -1.30 + 0.55 * (fbm(vec3(p.xz * 0.42, uSeed)) - 0.5) + 0.12 * (fbm(vec3(p.xz * 1.9, uSeed)) - 0.5) + 0.020 * p.z;
  vec2 c = (p.xz - vec2(0.7, 4.6)) / vec2(2.9, 1.9);
  return bank - 0.55 * exp(-dot(c, c) * 1.3);
}
float map(vec3 p) {
  float big = fbm(p * 0.33 + uSeed) - 0.5, fine = fbm(p * vec3(1.5, 1.9, 1.5) + uSeed + 4.0) - 0.5;
  // The hall, and the ways on: one deep behind it, one to the left.
  float hall = (1.0 - length((p - vec3(0.2, 0.1, 5.2)) / vec3(6.4, 3.3, 8.0))) * 3.3;
  float deep = 1.9 - length(vec2(p.x - 1.2 - 1.6 * sin((p.z - 9.0) * 0.16), p.y - 0.25) * vec2(0.9, 1.0)) - 0.02 * max(p.z - 10.0, 0.0);
  deep = min(deep, p.z - 6.0);
  float side = min(1.25 - length(p.yz - vec2(-0.2, 8.8)), 0.0 - p.x);
  float d = smax(smax(hall, deep, 1.2), side, 0.8);
  float layers = fbm(vec3(p.x * 0.35, p.y * 3.4 + p.x * 0.5 + p.z * 0.3, p.z * 0.35) + uSeed);
  d += big * 3.0 + fine * 0.62 + (layers - 0.5) * 0.24;
  float hang = spikes(p, 1.15, 0.55, 2.2, 0.13, uSeed);
  d = smin(d, hang, 0.28);
  float stand = spikes(vec3(p.x + 0.4, -p.y, p.z), 1.9, 0.75, 1.0, 0.22, uSeed + 5.0);
  vec2 clear = p.xz - vec2(0.7, 4.2);
  d = smin(d, max(stand, 1.7 - length(clear * vec2(0.7, 1.0))), 0.3);
  // One great pillar where roof and floor have met.
  vec2 col = p.xz - vec2(-1.9, 6.6);
  d = smin(d, length(col) - 0.42 - 0.24 * p.y * p.y * 0.5 - 0.22 * fine - 0.1 * layers, 0.5);
  d = smin(d, p.y - ground(p), 0.22);
  return min(d * 0.72, uWet > 0.0 ? p.y - WATER : 9.0);
}
vec3 what(vec3 p, vec3 n) {
  float w = smoothstep(0.42, 0.7, fbm(p * vec3(1.1, 0.25, 1.1) + uSeed));
  return vec3(w, uWet > 0.0 && p.y < WATER + 0.012 && n.y > 0.985 ? 1.0 : 0.0, fbm(p * 0.8 + 5.0));
}`;

const HALLS = `
const float FAR = 90.0;
const vec3 FLAME = vec3(1.25, -0.8, 5.6);
const vec2 GRID = vec2(5.6, 6.4);
float map(vec3 p) {
  p.xz -= vec2(-2.55, 4.4);
  float worn = (fbm(p * 1.7 + uSeed) - 0.5) * 0.10 + (fbm(p * vec3(7.0, 7.0, 7.0)) - 0.5) * 0.012;
  vec2 q = p.xz - GRID * floor(p.xz / GRID + 0.5);
  // Pillars, eight-sided, on steps and under a head of steps; vaults from one to the next.
  vec2 a = abs(q); float eight = max(max(a.x, a.y), (a.x + a.y) * 0.7071);
  float h = p.y;
  float r = 0.62 + 0.16 * smoothstep(-1.25, -1.32, h) + 0.14 * smoothstep(-1.55, -1.6, h) + 0.13 * smoothstep(3.0, 3.08, h) + 0.16 * smoothstep(3.42, 3.5, h);
  // Flutes, and bands cut round.
  r -= 0.045 * smoothstep(0.25, 0.75, abs(fract(atan(q.y, q.x) / PI * 4.0) - 0.5) * 2.0) * step(-1.2, h) * step(h, 2.9);
  r -= 0.03 * (smoothstep(0.05, 0.03, abs(h - 0.9)) + smoothstep(0.05, 0.03, abs(h - 1.12)));
  float d = (eight - r) * 0.9;
  vec2 v = GRID * 0.5 - a;                      // from the middle of a bay
  float span = min(length(vec2(a.x - GRID.x * 0.5, max(h - 3.6, 0.0))) , 99.0);
  float roof = 6.4 - h;
  float vaultX = GRID.x * 0.5 - 0.28 - length(vec2(GRID.x * 0.5 - a.x, max(h - 3.6, 0.0)));
  float vaultZ = GRID.y * 0.5 - 0.28 - length(vec2(GRID.y * 0.5 - a.y, max(h - 3.6, 0.0)));
  float ceil_ = h > 3.0 ? max(vaultX, vaultZ) : 9.0;
  d = min(d, min(ceil_ * 0.8, roof));
  // Slabs, some sunk, some broken.
  vec2 s = p.xz / 1.4, id = floor(s); vec2 f = abs(fract(s) - 0.5);
  float slab = p.y + 1.62 + 0.03 * hash(id + uSeed) + 0.025 * smoothstep(0.47, 0.5, max(f.x, f.y));
  float rubble = p.y + 1.75 - 0.42 * smoothstep(0.62, 0.9, fbm(vec3(p.xz * 0.55, uSeed))) * (0.4 + fbm(vec3(p * 3.0)));
  d = min(d, min(slab, rubble * 0.6)) + worn;
  // Behind us there is a wall, and the hall ends somewhere on the left.
  return d * 0.85;
}
vec3 what(vec3 p, vec3 n) { return vec3(0.25 + 0.55 * step(0.9, n.y) * smoothstep(0.3, 0.7, fbm(p * 1.4)), 0.0, fbm(p * 0.8 + 5.0)); }`;

const SEEDS = 3;
export type Rock = 'narrow' | 'wide' | 'halls';
export function caveStage(rock: Rock, seed: number, wet: boolean): Stage {
  const n = seed % SEEDS;
  const head = 'uniform float uSeed, uWet;\n';
  return { id: `${rock} ${n} ${wet ? 1 : 0}`, glsl: head + (rock === 'narrow' ? NARROW : rock === 'wide' ? WIDE : HALLS), values: { uSeed: 3.7 + n * 17.3, uWet: wet ? 1 : 0 } };
}
export const FLAME_AT: Readonly<Record<Rock, readonly [number, number, number]>> = { narrow: [0.95, -0.55, 1.3], wide: [2.1, -0.75, 4.2], halls: [1.25, -0.8, 5.6] };
