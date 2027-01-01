// Where the ground is gone under the sky: the drops one falls to one's death in,
// and the clefts under bridges. A cleft is as wide as a stride or two, across the bridge's way; it winds, narrows and
// closes, a little way out in the land where no other room is.

import { LOAD_FLAGS } from '../../../../src/map/model';
import { OUTSIDE, type World } from '../world';
import { cleftAt } from './crossing';
import { gapes, perils } from './peril';

/** Of a room: a drop; a cleft under a way from west to east, or from south to north. DROP with one of those: the rock itself is the bridge. */
export const RIFT = { DROP: 1, ACROSS: 2, ALONG: 4 } as const;
const DEATH = 1 << LOAD_FLAGS.indexOf('deathtrap');
const RIFTS = new WeakMap<World, Uint8Array>();
export function rifts(o: World): Uint8Array {
  let out = RIFTS.get(o);
  if (out) return out;
  RIFTS.set(o, (out = new Uint8Array(o.map.roomCount)));
  for (let r = 0; r < out.length; r++) {
    if (o.map.z[r] !== 0 || o.inside[r] !== OUTSIDE) continue;
    if (o.map.loadFlags[r]! & DEATH) { out[r] = RIFT.DROP; continue; }
    const way = cleftAt(o, r);
    if (way) out[r] = (way.north ? RIFT.ALONG : RIFT.ACROSS) | (way.natural ? RIFT.DROP : 0);
  }
  return out;
}
/** No ground to stand on there, under the sky or in the rock: no stairs are built. */
export const groundless = (o: World, r: number): boolean => rifts(o)[r]! > 0 || gapes(perils(o)[r]!);
/** The bit of each channel of the sides' picture (bake.ts) that says it: near one; DROP; ACROSS; ALONG. */
export const RIFT_BIT = 16;
export function markRifts(o: World, sides: Uint8Array): void {
  const all = rifts(o);
  for (let r = 0; r < all.length; r++) {
    if (!all[r]) continue;
    const c = (o.map.y[r]! - o.y0) * o.w + o.map.x[r]! - o.x0;
    if (o.room[c] !== r) continue;
    for (const j of [-o.w, 0, o.w]) for (const i of [-1, 0, 1]) sides[(c + j + i) * 4] = sides[(c + j + i) * 4]! | RIFT_BIT;
    [RIFT.DROP, RIFT.ACROSS, RIFT.ALONG].forEach((is, n) => { if (all[r]! & is) sides[c * 4 + n + 1] = sides[c * 4 + n + 1]! | RIFT_BIT; });
  }
}

/** For the ground's fragment shader; wants uCells, uSides, uGrid, `tiled` and `lit`. */
export const RIFT_GLSL = /* glsl */ `
bool riftNear(ivec2 c) { return (int(texelFetch(uSides, c, 0).r * 255.0 + 0.5) & ${RIFT_BIT}) != 0; }
bool narrow = false; // what rift() found last is a cleft
/** How much of the ground is gone at a place, so deep under it: over a half is all. */
float rift(vec2 at, float deep) {
  vec2 q = at - 0.5, u = smoothstep(0.0, 1.0, fract(q));
  ivec2 i = ivec2(clamp(floor(q), vec2(0.0), uGrid.zw - 2.0));
  float drop = 0.0, most = 0.0;
  for (int j = 0; j < 4; j++) {
    ivec2 b = ivec2(j & 1, j >> 1), c = i + b;
    ivec4 s = ivec4(texelFetch(uSides, c, 0) * 255.0 + 0.5) & ${RIFT_BIT};
    if ((s.b | s.a) == 0) {
      if (s.g != 0) drop += (b.x == 1 ? u.x : 1.0 - u.x) * (b.y == 1 ? u.y : 1.0 - u.y);
      continue;
    }
    vec2 p = at - vec2(c) - 0.5;
    if (s.a != 0) p = p.yx;
    // (Beside another room it closes before the edge between them.)
    ivec2 on = c + (s.a != 0 ? ivec2(p.y < 0.0 ? -1 : 1, 0) : ivec2(0, p.y < 0.0 ? -1 : 1));
    float end = texelFetch(uCells, clamp(on, ivec2(0), ivec2(uGrid.zw) - 1), 0).b > 0.001 ? 0.48 : 0.86;
    // (Its sides lean towards each other: where it is narrow it is shallow too.)
    float turn = textureLod(uNoise, vec2(p.y * 0.42, 0.13) + vec2(c) * 0.37, 3.5).b - 0.5, torn = textureLod(uNoise, at * 0.71, 4.0).a - 0.5;
    float wide = 0.29 * sqrt(max(0.0, 1.0 - abs(p.y) / end)) * smoothstep(end, end - 0.22, abs(p.y)) + 0.13 * torn - 0.04 * deep;
    float g = abs(p.y) > end ? 0.0 : smoothstep(0.13, -0.13, abs(p.x - 0.34 * turn * smoothstep(0.1, 0.5, abs(p.y))) - wide);
    if (s.g != 0 && deep < 0.16) g *= smoothstep(0.10, 0.24, abs(p.y));
    most = max(most, g);
  }
  narrow = most > drop;
  return max(drop, most);
}
/** The edge as it broke: bays and tongues of rock. A drop's only: a cleft is narrow. */
float broken(vec2 at) {
  // (Without its finest grain: it would be holes in the wall.)
  return (textureLod(uNoise, at * 0.31, 2.5).b - 0.5) * 1.0 + (textureLod(uNoise, at * 0.93 + 0.37, 4.0).b - 0.5) * 0.55 + 0.07;
}
/** The same so deep down: it narrows by steps, and each is a ledge. */
float riftAt(vec2 at, float h, float edge) {
  float steps = h * 3.2 + textureLod(uNoise, at * 0.55, 4.0).a * 1.6;
  return rift(at, h) + edge * exp(-h * 0.7) - 0.055 * min(4.0, floor(steps)) - 0.02 * h;
}
/** What is seen in it. */
vec3 riftSeen(vec2 at, vec2 down, vec3 p) {
  float was = 1.0, deep = 0.0, hit = -1.0;
  for (int i = 1; i <= 11; i++) {
    float t = float(i) / 11.0, h = 2.2 * t * t;
    vec2 q = at + down * h;
    float g = riftAt(q, h, broken(q));
    if (g < 0.5) { hit = mix(deep, h, clamp((was - 0.5) / max(was - g, 1e-3), 0.0, 1.0)); break; }
    was = g; deep = h;
  }
  float h = hit < 0.0 ? 2.2 : hit;
  vec2 q = at + down * h;
  float s = tiled(vec2((q.x + q.y) * 0.7, h * 2.6)).b * 0.55 + tiled(vec2((q.x - q.y) * 2.3, h * 6.3)).b * 0.45;
  vec3 rock = mix(vec3(0.085, 0.080, 0.074), vec3(0.340, 0.310, 0.262), smoothstep(0.25, 0.75, s));
  // Which way the wall looks: in over the drop; and on a ledge, up.
  float e = 0.09, mid = 0.0;
  vec2 in_ = vec2(0.0);
  for (int i = 0; i < 3; i++) {
    vec2 r = q + (i == 0 ? vec2(0.0) : i == 1 ? vec2(e, 0.0) : vec2(0.0, e));
    float g = rift(r, h) + broken(r);
    if (i == 0) mid = g; else if (i == 1) in_.x = g - mid; else in_.y = g - mid;
  }
  float ledge = smoothstep(0.80, 0.93, fract(h * 3.2 + textureLod(uNoise, q * 0.55, 4.0).a * 1.6)) * step(h, 1.3);
  vec3 n = normalize(vec3(in_ / (length(in_) + 1e-3), mix(0.25, 2.2, ledge)));
  // (Into a cleft little light comes.)
  float open = exp(-h * (narrow ? 3.6 : 1.25)), sunny = narrow ? 0.22 : 1.0;
  rock *= (1.0 + 0.45 * ledge) * (narrow ? 0.55 : 1.0);
  // Snow lies on the ledges, and blows in on the walls near the edge; far down little of it comes.
  if (uWeather.y > 0.005) {
    float grain = tiled(q * 0.9).b;
    rock = snowed(rock, grain, uWeather.y * exp(-h * (narrow ? 2.0 : 0.7)) * clamp(0.95 * smoothstep(0.1, 0.6, ledge + (s - 0.5) * 0.5) + 0.8 * smoothstep(0.46, 0.60, s * 0.6 + grain * 0.4) + 0.7 * exp(-h * 5.0), 0.0, 1.0));
  }
  // The sun reaches down on the side over against it; (the air far down there is a little blue by day).
  return lit(rock * open, n, p, 1.0 - smoothstep(0.30 * sunny, 0.95 * sunny, h + (s - 0.5) * 0.3 * sunny), 0.2 + 0.8 * open) + uMist.rgb * 0.035 * (1.0 - open);
}
`;
