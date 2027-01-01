// Drops, lava and wild water in the rock, as the landscape has them: what the
// cells' picture says of each (bake.ts), and how the ground's shader draws it.
// The floor is broken away there: one sees down along its walls.

import { PERIL, perilOf, spanOver } from '../peril';
import { SIDE, type World, inRock } from '../world';

export { PERIL };
/** The cells' alpha of a perilous room in the rock: MARK | what (2 bits) | 4 a bridge from west to east | 8 one from south to north. Under it a rough cave's, over it a hall's (hall.ts). */
export const MARK = 32;
const [ACROSS, ALONG] = [4, 8] as const;
const CELLS = new WeakMap<World, Uint8Array>();
/** Of every room its mark, 0: none. */
export function perils(o: World): Uint8Array {
  let out = CELLS.get(o);
  if (out) return out;
  CELLS.set(o, (out = new Uint8Array(o.map.roomCount)));
  for (let r = 0; r < out.length; r++) {
    if (!inRock(o.inside[r]!)) continue;
    const is = perilOf(o.map, r);
    if (is >= 0) { out[r] = MARK | is; continue; }
    const over = spanOver(o.map, r);
    if (over < 0) continue;
    const goes = (d: number): boolean => (o.side[r * 4 + d]! & 7) !== SIDE.WALL && !deadly(o, r, d);
    const ways = (goes(0) || goes(1) ? ALONG : 0) | (goes(2) || goes(3) ? ACROSS : 0);
    out[r] = MARK | over | (ways || ACROSS);
  }
  return out;
}
function deadly(o: World, r: number, d: number): boolean {
  const to = o.room[(o.map.y[r]! - o.y0 + [1, -1, 0, 0][d]!) * o.w + o.map.x[r]! - o.x0 + [0, 0, 1, -1][d]!] ?? -1;
  return to >= 0 && perilOf(o.map, to) >= 0;
}
/** No floor there, or only a bridge. */
export const gapes = (mark: number): boolean => mark >= MARK && (mark & 3) !== PERIL.FALLEN;
/** What glows, and what moves. */
export const burning = (mark: number): boolean => mark >= MARK && (mark & 3) === PERIL.LAVA;
export const stirring = (mark: number): boolean => mark >= MARK && (mark & 3) >= PERIL.LAVA;

/**
 * For the ground's fragment shader; wants uCells, uGrid, uNow, `tiled` and `lantern`.
 * `gulf`: how much of the floor is gone at a place (over a half: all), so deep under it (rooms), `is`: a PERIL.
 */
export const PERIL_GLSL = /* glsl */ `
float gulf(vec2 at, float deep, inout int is) {
  vec2 q = at - 0.5, u = smoothstep(0.0, 1.0, fract(q));
  ivec2 i = ivec2(clamp(floor(q), vec2(0.0), uGrid.zw - 2.0));
  vec4 w = vec4(0.0);
  for (int j = 0; j < 4; j++) {
    ivec4 c = ivec4(texelFetch(uCells, i + ivec2(j & 1, j >> 1), 0) * 255.0 + 0.5);
    bool on = (c.b == 3 || c.b == 5) && c.a > ${MARK} && c.a < 64 && (c.a & 3) != 0;
    if (on) is = c.a & 3;
    w += vec4(equal(ivec4(j), ivec4(0, 1, 2, 3))) * (on ? 1.0 : 0.0);
  }
  float g = mix(mix(w.x, w.y, u.x), mix(w.z, w.w, u.x), u.y);
  // (A bridge is thin: under it one sees on.)
  ivec4 own = ivec4(texelFetch(uCells, ivec2(clamp(floor(at), vec2(0.0), uGrid.zw - 1.0)), 0) * 255.0 + 0.5);
  if (g > 0.0 && deep < 0.13 && (own.b == 3 || own.b == 5) && own.a >= ${MARK} && own.a < 64 && (own.a & 12) != 0) {
    vec2 f = abs(fract(at) - 0.5);
    float off = min((own.a & ${ACROSS}) != 0 ? f.y : 1.0, (own.a & ${ALONG}) != 0 ? f.x : 1.0);
    g = min(g, smoothstep(0.13, 0.21, off));
  }
  return g;
}
/** What is seen down there. at: the place on the floor; down: how far one looks aside for each room down; n: two noises. */
vec3 depths(vec2 at, vec2 down, vec2 n, int is, vec3 l, vec3 p) {
  vec2 rough = (n - 0.5) * 0.30;
  float bed = is == ${PERIL.LAVA} ? 0.22 : is == ${PERIL.WATER} ? 0.10 : 2.4;
  float was = 1.0, deep = 0.0, hit = -1.0;
  int no = is;
  for (int i = 1; i <= 9; i++) {
    float t = float(i) / 9.0, h = bed * t * t;
    float g = gulf(at + down * h + rough * (1.0 - 0.5 * t), h, no);
    if (g < 0.5) { hit = mix(deep, h, clamp((was - 0.5) / max(was - g, 1e-3), 0.0, 1.0)); break; }
    was = g; deep = h;
  }
  float t = uNow.w;
  if (hit >= 0.0) {
    // The wall of it: layers of rock, black farther down.
    vec2 q = at + down * hit;
    float s = tiled(vec2((q.x + q.y) * 1.3, hit * 2.3)).b * 0.55 + tiled(vec2((q.x - q.y) * 3.9, hit * 6.1)).b * 0.45;
    vec3 rock = mix(vec3(0.060, 0.055, 0.052), vec3(0.235, 0.215, 0.190), smoothstep(0.25, 0.75, s));
    vec3 c = rock * (l * 0.55 + lantern(p, vec3(0.0, 0.0, 1.0)) * 0.7) * exp(-hit * 3.4);
    return is == ${PERIL.LAVA} ? c + rock * vec3(5.0, 1.5, 0.25) * smoothstep(-0.05, bed, hit) : c;
  }
  vec2 q = at + down * bed;
  if (is == ${PERIL.LAVA}) {
    // A crust that drifts slowly, and what glows in its cracks.
    vec2 w = q + (tiled(q * 0.45 + t * 0.0021).rg - 0.5) * 0.5;
    float a = abs(tiled(w * 0.21 + vec2(t * 0.0021, -t * 0.0012)).b - 0.5), b = abs(tiled(w * 0.47 - vec2(t * 0.0017, t * 0.0023)).b - 0.5);
    float crack = max(smoothstep(0.050, 0.0, a), 0.7 * smoothstep(0.032, 0.0, b));
    float hot = smoothstep(0.52, 0.74, tiled(q * 0.17 - t * 0.0015).a) * (0.85 + 0.15 * sin(t * 0.7 + q.x * 3.0));
    float heat = clamp(crack * (0.62 + 0.5 * hot) + 0.30 * hot, 0.0, 1.0);
    vec3 crust = vec3(0.030, 0.020, 0.018) * (0.5 + tiled(q * 3.1).b) * (l + vec3(1.6, 0.42, 0.10));
    return mix(crust, mix(vec3(0.80, 0.085, 0.008), vec3(2.3, 0.80, 0.11), heat * heat), smoothstep(0.08, 0.55, heat));
  }
  if (is == ${PERIL.WATER}) {
    // Black water that turns round itself, torn white.
    vec2 f = fract(q) - 0.5;
    float r = length(f), turn = 2.6 * r - t * 0.35, c = cos(turn), s = sin(turn);
    float foam = tiled(mat2(c, s, -s, c) * f * 1.7 + 0.3).b * 0.6 + tiled(mat2(c, s, -s, c) * f * 4.6).a * 0.4;
    return vec3(0.012, 0.030, 0.036) * (l + lantern(p, vec3(0.0, 0.0, 1.0))) + vec3(0.36, 0.42, 0.46) * smoothstep(0.50, 0.66, foam) * smoothstep(0.03, 0.22, r) * (l + 0.4 * lantern(p, vec3(0.0, 0.0, 1.0)));
  }
  // Nothing: only far down a breath of cold light.
  vec2 far = at + down * 3.2;
  return vec3(0.0022, 0.0030, 0.0042) + vec3(0.016, 0.030, 0.040) * smoothstep(0.50, 0.78, tiled(far * 0.21).b * 0.6 + tiled(far * 0.63).a * 0.4);
}
`;
