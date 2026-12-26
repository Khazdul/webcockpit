// The shaders of the board (board.ts): one for each kind of part. All get what
// COMMON and VIEW say; what they are lit by is light.ts'.

import { type GL, Program } from './gl';
import { BOARD_WEATHER_GLSL } from './board-weather';
import { LIGHT_GLSL } from './light';
import { ACROSS, DOWN } from './badges';

const COMMON = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2DArray;
${LIGHT_GLSL}
uniform sampler2DArray uTiles, uTrails;
uniform vec4 uHere;      // 1: this layer's own (0: one below, laid on the table), how it is seen, px a room, have tiles
uniform vec3 uTintDark, uTintSun;
uniform vec3 uCore, uEdge;
uniform float uShine;
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float noise(vec2 p) {
  vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float gloss(vec3 n, vec3 p, float hard) {
  vec3 h = normalize(uSunDir + normalize(uEye.xyz - p));
  return pow(max(0.0, dot(n, h)), hard);
}
${BOARD_WEATHER_GLSL}
// How much of a room in the open is seen from within, and a layer that is not one's own.
vec3 seen(vec3 c, float inside) {
  c *= mix(uOutside, 1.0, inside);
  return mix(c * 0.32, c, uHere.y);
}
// Fog of war: all that stands there goes into the same slow banks, so that no edge tells of a room nobody has seen.
vec3 fogged(vec3 c, vec3 p) {
  c = struck(c);
  float u = unseen(p.xy);
  if (u <= 0.0) return c;
  // (The banks as they are where the line of sight meets the table: what stands up is not made out against it.)
  vec2 q = p.xy + (p.xy - uEye.xy) * (p.z / max(0.05, uEye.z - p.z));
  float n = 0.6 * noise(q * 0.45) + 0.4 * noise(q * 1.3 + 7.0);
  return mix(c, mix(vec3(0.085, 0.1, 0.12), vec3(0.17, 0.19, 0.22), n), u);
}
`;

const VIEW = /* glsl */ `#version 300 es
precision highp float;
uniform mat4 uView;
uniform vec4 uHere;
uniform float uBevel;
uniform vec4 uEye;
uniform highp sampler2D uCells;
uniform vec4 uGrid;
uniform float uUnder; // 1: this is the land, and one is on another layer: its rooms stand in the place of the land's
// What lies on something: so far nearer the eye, along the line of sight, that it is not cut by it; never through a wall.
vec4 lying(vec3 p) {
  vec3 to = uEye.xyz - p;
  float l = length(to);
  return uView * vec4(p + to / l * (0.010 + 0.0004 * l), 1.0);
}
bool replaced(vec2 room) { return uUnder > 0.5 && texelFetch(uCells, ivec2(room - uGrid.xy), 0).b > 0.5; }
const vec4 NOWHERE = vec4(2.0, 2.0, 2.0, 1.0);
`;

/** How much is left of a wall (0..1) on a side that looks along `out_`, towards the eye or away from it: one that stands before a floor sinks as one looks lower, so that the floor is seen; the last one behind stays. */
const GIVE_GLSL = /* glsl */ `
uniform vec3 uSink; // the way to the eye over the board (one long), what is left of a wall that is right before it
float givesWay(vec2 out_, bool beyond) {
  float f = dot(out_, uSink.xy);
  return f > 0.0 || beyond ? mix(1.0, uSink.z, smoothstep(0.12, 0.62, abs(f))) : 1.0;
}
`;

/** Where a side is: a place `a` along it and `s` in from it. */
const SIDE_GLSL = /* glsl */ `
vec2 onSide(float side, float a, float s) {
  return side < 0.5 ? vec2(a, 1.0 - s) : side < 1.5 ? vec2(a, s) : side < 2.5 ? vec2(1.0 - s, a) : vec2(s, a);
}
vec3 fromSide(float side, vec3 n) { // along, into the room, up
  return side < 0.5 ? vec3(n.x, -n.y, n.z) : side < 1.5 ? vec3(n.x, n.y, n.z) : side < 2.5 ? vec3(-n.y, n.x, n.z) : vec3(n.y, n.x, n.z);
}
`;

/** Every part's program, by its name. */
export function boardPrograms(gl: GL): Map<string, Program> {
  const out = new Map<string, Program>();
  const add = (name: string, vs: string, fs: string): void => void out.set(name, new Program(gl, name, VIEW + vs, COMMON + fs));
  add('piece', /* glsl */ `${GIVE_GLSL}
layout(location = 0) in vec4 aAt;
layout(location = 1) in float aRing;
layout(location = 2) in vec4 aA;
layout(location = 3) in vec4 aOver;
layout(location = 4) in vec4 aB;
out vec3 vP, vN;
out vec2 vUv;
out float vDown;
flat out vec4 vOver, vB;
flat out float vInside;
void main() {
  // Where the way is open the pieces lie close; else there is a gap and a rounder edge.
  float ox = aAt.x > 0.5 ? aOver.z : aOver.w, oy = aAt.y > 0.5 ? aOver.x : aOver.y;
  vec2 open = vec2(ox < -0.5, oy < -0.5);
  vec2 gap = mix(vec2(0.016), vec2(0.0035), open), b = mix(vec2(0.05), vec2(0.018), open) * uBevel;
  float R = mix(0.06, 0.02, max(open.x, open.y));
  vec2 u = aAt.zw;
  vec2 e = aRing < 1.5 ? vec2(0.0) : aRing < 2.5 ? b * 0.32 : b;
  float drop = aRing < 1.5 ? 1.0 : aRing < 2.5 ? 0.3 : 0.0;
  vec2 way = aAt.xy * 2.0 - 1.0;
  vec2 q = aAt.xy - way * (gap + R) + u * (R - e);
  float bz = mix(min(b.x, b.y), max(b.x, b.y), 0.5);
  float top = aA.z;
  float z = top - drop * bz * 0.8;
  if (aRing < 0.5) z = -0.01;
  if (aRing > 3.5) { q = vec2(0.5); z = top; }
  // (Along an outer side the joint to the next piece is no corner: it looks out as the side does.)
  int far = int(aA.w * 0.5);
  bool nx = (far & (aAt.x > 0.5 ? 4 : 8)) == 0, ny = (far & (aAt.y > 0.5 ? 1 : 2)) == 0;
  if (aRing < 1.5 && nx != ny) u = nx ? vec2(0.0, way.y) : vec2(way.x, 0.0);
  vN = aRing < 1.5 ? vec3(u, 0.12) : aRing < 2.5 ? vec3(u * 0.75, 0.7) : vec3(0.0, 0.0, 1.0);
  vP = vec3(aA.xy + q, z);
  vUv = q; vDown = top - z; vB = aB; vInside = mod(aA.w, 2.0);
  // (Walls that sink throw shorter shadows.)
  vOver = aOver * vec4(aOver.x > 0.1 ? givesWay(vec2(0, 1), (far & 1) == 0) : 1.0, aOver.y > 0.1 ? givesWay(vec2(0, -1), (far & 2) == 0) : 1.0, aOver.z > 0.1 ? givesWay(vec2(1, 0), (far & 4) == 0) : 1.0, aOver.w > 0.1 ? givesWay(vec2(-1, 0), (far & 8) == 0) : 1.0);
  gl_Position = replaced(aA.xy) ? NOWHERE : uView * vec4(vP, 1.0);
}`, /* glsl */ `
in vec3 vP, vN;
in vec2 vUv;
in float vDown;
flat in vec4 vOver, vB;
flat in float vInside;
out vec4 o;
const vec3 KIND[15] = vec3[15](vec3(.2), vec3(.3,.2,.12), vec3(.42,.38,.32), vec3(.2,.27,.08), vec3(.05,.12,.04), vec3(.24,.21,.1), vec3(.33,.32,.33),
  vec3(.12,.25,.3), vec3(.05,.13,.25), vec3(.14,.27,.36), vec3(.02,.05,.12), vec3(.42,.33,.2), vec3(.14,.19,.07), vec3(.16,.11,.08), vec3(.12,.1,.13));
// What stands on a side throws its shadow so far in; soft further from it.
float under(float at, float slope, float over) {
  float t = at / max(slope, 1e-3);
  return over < 0.004 ? 0.0 : smoothstep(-0.012 - 0.12 * t, 0.012 + 0.05 * t, over - t * uSunDir.z);
}
void main() {
  vec3 n = normalize(vN);
  // (The round edges of a joint are under a dot wide from afar: lit by themselves they would crawl as dashes while one turns.)
  vec4 joint = step(vec4(1.0 - vUv.y, vUv.y, 1.0 - vUv.x, vUv.x), vec4(0.03)) * step(vOver, vec4(-0.5));
  if (n.z > 0.3) n = normalize(mix(n, vec3(0.0, 0.0, 1.0), max(max(joint.x, joint.y), max(joint.z, joint.w)) * smoothstep(96.0, 48.0, uHere.z)));
  vec3 a;
  float road = 0.7 * step(10.5, vB.w) * step(vB.w, 11.5);
  if (uHere.w > 0.5) {
    // (A tile's own border does not run down the side.)
    a = texture(uTiles, vec3(mix(vUv, clamp(vUv, 0.07, 0.93), smoothstep(0.004, 0.010, vDown)), vB.x), -0.35).rgb;
    if (vB.y > 0.5) { vec4 t = texture(uTrails, vec3(vUv, vB.y), -0.35); a = mix(a, t.rgb, t.a); road = max(road, t.a); }
    a = lin(a) * 0.93;
  } else a = KIND[int(vB.w + 0.5)];
  int made = int(vB.z + 0.5), tint = made & 3, floor_ = (made >> 2) & 3;
  if (tint == 2) a *= uTintSun; else if (tint == 1) a *= uTintDark;
  if (floor_ == 2) a = mix(vec3(dot(a, vec3(0.3, 0.5, 0.2))), a, 0.3) * vec3(0.30, 0.05, 0.045); // where one dies
  // No two pieces are cut from the same place.
  float cut = hash(floor(vP.xy) + 0.5), hue = hash(floor(vP.yx) + 31.5) - 0.5;
  a *= (0.95 + 0.10 * cut) * vec3(1.0 + 0.05 * hue, 1.0, 1.0 - 0.06 * hue);
  // The body of the piece below the tile that is set in it.
  float lip = 0.034;
  float body = smoothstep(lip - 0.004, lip + 0.004, vDown);
  if (body > 0.0) {
    // (High land shows its layers.)
    float bed = vP.z * 11.0 + 0.7 * noise(vP.xy * 1.7);
    vec3 core = uCore * (0.8 + 0.4 * noise(vec2((vP.x + vP.y) * 40.0, vP.z * 160.0))) * (0.72 + 0.56 * hash(vec2(floor(bed), 3.0))) * (1.0 - 0.35 * smoothstep(0.12, 0.0, fract(bed)) * smoothstep(20.0, 60.0, uHere.z));
    a = mix(a, core, body);
  }
  float bevel = 1.0 - smoothstep(0.75, 0.98, n.z);
  a = mix(a, a * 0.8 + uEdge * 0.16, bevel * (1.0 - body) * smoothstep(18.0, 46.0, uHere.z));
  float out_ = uHere.x * (1.0 - vInside);
  bool water = vB.w > 6.5 && vB.w < 10.5;
  if (uSky.y > 0.01) {
    // In the joints and along the edges, deepest in the corners.
    vec4 to = vec4(1.0 - vUv.y, vUv.y, 1.0 - vUv.x, vUv.x);
    if (water) to += 9.0 * step(vOver, vec4(-0.5)); // (None where water goes on.)
    vec2 e = vec2(min(to.z, to.w), min(to.x, to.y));
    // (Thin and grey, and none from afar: as a white net it would hide the walls.)
    float wide = 0.045, afar = smoothstep(28.0, 100.0, uHere.z);
    float n = noise(vP.xy * 7.0) * 0.6 + noise(vP.xy * 23.0) * 0.4;
    float at = exp(-e.x / wide) + exp(-e.y / wide) + 0.6 * bevel * (water ? step(min(e.x, e.y), 0.08) : 1.0);
    float on = smoothstep(0.42, 0.75, at + 0.75 * (n - 0.5)) * (water ? 0.35 : 1.0);
    // On the tiles a dusting, by what is there, so that the kinds are told apart as on a dry day: even on open land, on hills and mountains where
    // the light is (their shaded side stays bare), and in the woods between the trees, whose crowns stay dark. Roads and water are clear.
    float soft = smoothstep(0.30, 0.68, 0.65 * noise(vP.xy * 0.9 + 4.0) + 0.35 * noise(vP.xy * 2.7));
    float l = dot(a, vec3(0.30, 0.59, 0.11)), kind = vB.w;
    bool wood = kind > 3.5 && kind < 4.5, high = kind > 4.5 && kind < 6.5, brush = kind > 11.5 && kind < 12.5;
    float lies = wood ? 0.16 + 0.52 * smoothstep(0.035, 0.12, l) : high ? 0.12 + 0.95 * smoothstep(0.05, 0.17, l) : brush ? 0.3 + 0.6 * smoothstep(0.03, 0.12, l) : 1.0;
    float dust = water ? 0.0 : mix(0.44 + 0.14 * soft, 0.17 + 0.13 * soft, smoothstep(60.0, 130.0, uHere.z)) * lies * (1.0 - 0.85 * road);
    a = mix(a, SNOW * mix(1.0, 0.8, afar), uSky.y * out_ * max(on * (wood ? 0.22 : high ? 0.5 : 0.75) * afar, dust) * mix(1.0, 0.5 * exp(-vDown / 0.03), body)); // (A side has only what hangs over its edge.)
  }
  a *= 1.0 - 0.22 * uSky.x * out_;
  float shade = 1.0, open = 1.0;
  if (uHere.x > 0.5) {
    vec4 d = vec4(1.0 - vUv.y, vUv.y, 1.0 - vUv.x, vUv.x);
    vec4 h = max(vOver, 0.0);
    float ey = uSunDir.y > 0.0 ? d.x : d.y, ex = uSunDir.x > 0.0 ? d.z : d.w;
    float ty = ey / max(1e-3, abs(uSunDir.y)), tx = ex / max(1e-3, abs(uSunDir.x));
    float first = smoothstep(-0.05, 0.05, ty - tx);
    float sx = under(ex, abs(uSunDir.x), uSunDir.x > 0.0 ? h.z : h.w), sy = under(ey, abs(uSunDir.y), uSunDir.y > 0.0 ? h.x : h.y);
    // (What stands on a piece does not shade the side below it.)
    shade = mix(1.0 - mix(sy, sx, first), 1.0, smoothstep(0.016, 0.03, vDown));
    vec4 near = smoothstep(vec4(0.0), vec4(0.05), h) * exp(-d / 0.09);
    open = 1.0 - 0.5 * min(1.0, near.x + near.y + near.z + near.w);
    open *= mix(1.0, 0.62, smoothstep(0.02, 0.13, vDown));
  }
  vec3 c = lit(a, n, vP, shade, open);
  // At night a lantern hangs at every door, and there is light in inns and shops.
  float dusk = uNow.x * (1.0 - body);
  if (dusk > 0.01) {
    vec4 d = vec4(1.0 - vUv.y, vUv.y, 1.0 - vUv.x, vUv.x), off = vec4(vUv.x, vUv.x, vUv.y, vUv.y) - 0.5;
    vec4 pool = exp(-(d * d + off * off) / 0.085) * vec4((made >> 4) & 1, (made >> 5) & 1, (made >> 6) & 1, (made >> 7) & 1);
    float warm = pool.x + pool.y + pool.z + pool.w;
    if (floor_ == 1) warm += 0.62 * exp(-dot(vUv - 0.5, vUv - 0.5) / 0.22);
    c += a * vec3(2.1, 1.02, 0.36) * min(warm, 1.2) * dusk;
  }
  c += uSunCol * uShine * shade * gloss(n, vP, 40.0) * (0.05 + 0.5 * bevel * smoothstep(20.0, 48.0, uHere.z)); // (under half a dot wide it would flicker)
  if (uSky.x > 0.01 && n.z > 0.9 && !water && out_ > 0.0) c = wetted(c, vP, out_ * mix(0.12, 0.08 + 0.36 * pool(vP.xy), plain()), shade);
  if (water && n.z > 0.9) {
    // Water: a little of the sky in it.
    vec2 w = vP.xy * 5.0;
    vec3 m = normalize(vec3(noise(w) - 0.5, noise(w + 17.0) - 0.5, 2.2) + vec3(rings(vP.xy) * uSky.x * 1.2, 0.0));
    c = c * 0.92 + uSkyCol * 0.05 + uSunCol * shade * gloss(m, vP, 90.0) * 0.35;
  }
  o = vec4(fogged(misted(shown(seen(c, vInside)), vP, out_ * 0.62), vP), 1.0);
}`);

  add('beam', /* glsl */ `${SIDE_GLSL}${GIVE_GLSL}
layout(location = 0) in vec2 aAt;
layout(location = 1) in vec3 aN;
layout(location = 2) in vec4 aA;
layout(location = 3) in vec4 aB;
layout(location = 4) in vec4 aC;
out vec3 vP, vN;
out vec4 vOn; // along (rooms), across (0..1), up from the foot, seed
flat out vec2 vMade;
flat out float vInside;
void main() {
  float b = min(0.02, aB.z * 0.3) * uBevel, out0 = aB.w * b;
  float k = aAt.y;
  float s = k < 1.5 ? 0.0 : k < 2.5 ? out0 : k < 3.5 ? aB.z - b : aB.z;
  bool beyond = aC.z < 1.5;
  float top = aC.y - aC.x > 0.1 ? mix(aC.x, aC.y, givesWay(aA.z < 0.5 ? vec2(0, 1) : aA.z < 1.5 ? vec2(0, -1) : aA.z < 2.5 ? vec2(1, 0) : vec2(-1, 0), beyond)) : aC.y;
  float z = k < 0.5 || k > 4.5 ? aC.x : k < 1.5 ? top - out0 : k < 3.5 ? top : top - b;
  float along = mix(aB.x, aB.y, aAt.x);
  vP = vec3(aA.xy + onSide(aA.z, along, s + 0.004 * aB.w), z);
  vN = fromSide(aA.z, vec3(aN.x, aN.y, aN.z));
  vOn = vec4(along, s / aB.z, z - aC.x, aC.w);
  vMade = vec2(aA.w, top - aC.x);
  vInside = mod(aC.z, 2.0);
  gl_Position = replaced(aA.xy) ? NOWHERE : uView * vec4(vP, 1.0);
}`, /* glsl */ `
uniform vec3 uWall, uBorder, uDoor, uHidden, uPost;
in vec3 vP, vN;
in vec4 vOn;
flat in vec2 vMade;
flat in float vInside;
out vec4 o;
void main() {
  vec3 n = normalize(vN);
  float k = vMade.x, near = smoothstep(22.0, 60.0, uHere.z);
  vec3 a = k < 0.5 ? uWall : k < 1.5 ? uBorder : k < 2.5 ? uDoor : k < 3.5 ? uHidden : uPost;
  float high = clamp(vOn.z / vMade.y, 0.0, 1.0), shine = 0.12;
  vec3 more = vec3(0.0);
  if (k < 1.5 || (k > 2.5 && k < 3.5)) {
    // Stones, laid in rows.
    float row = floor(vOn.z / 0.065), at = vOn.x * 5.0 + 0.5 * row + vOn.w * 0.37;
    a *= 1.0 + near * (0.34 * (hash(vec2(floor(at), row + vOn.w)) - 0.5));
    float w = fwidth(at) * 1.2 + 0.05;
    float joint = 1.0 - smoothstep(0.0, w, 0.5 - abs(fract(at) - 0.5));
    a *= 1.0 - 0.45 * joint * near;
  }
  if (k > 1.5 && k < 2.5) {
    // Planks, and iron across.
    float at = vOn.x * 16.0;
    a *= 1.0 - 0.4 * near * (1.0 - smoothstep(0.0, fwidth(at) + 0.12, 0.5 - abs(fract(at) - 0.5)));
    a *= 0.85 + 0.3 * noise(vec2(vOn.x * 60.0, vOn.z * 9.0));
  }
  if (k > 2.5 && k < 3.5) {
    // A door that is not seen: a wall with a violet gleam in its seams, as hidden is on every map.
    float edge = min(vOn.x - 0.22, 0.78 - vOn.x), w = fwidth(vOn.x) * 9.0;
    float dash = smoothstep(0.25 - w, 0.25 + w, abs(fract((vOn.x - 0.22) * 8.93) - 0.5));
    float glow = n.z > 0.5 ? dash : max(smoothstep(0.035, 0.02, edge), smoothstep(0.05, 0.03, abs(high - 1.0) * vMade.y) * dash);
    more = vec3(0.62, 0.22, 1.5) * glow;
    a = mix(a, vec3(0.42, 0.16, 0.9), glow * 0.8);
  }
  if (k > 3.5) {
    shine = 0.6;
    // Its head is a lantern when it is dark.
    more = vec3(3.2, 1.55, 0.5) * uNow.x * smoothstep(0.62, 0.72, high) * smoothstep(0.98, 0.9, high);
  }
  if (k > 1.5 && k < 2.5) more = a * vec3(1.9, 0.95, 0.4) * uNow.x * 0.6;
  // Worn bright along the edge.
  float worn = smoothstep(0.35, 0.65, n.z) * (1.0 - smoothstep(0.75, 0.95, n.z));
  a = mix(a, uEdge, worn * 0.5);
  float open = mix(0.55, 1.0, high);
  if (uSky.y > 0.01) a = mix(a, SNOW, uSky.y * (k > 1.5 && k < 3.5 ? k < 2.5 ? 0.6 : 0.35 : mix(0.8, 0.42, near)) * smoothstep(0.25, 0.7, n.z + 0.35 * (noise(vP.xy * 9.0) - 0.5)) * mix(1.0, smoothstep(0.08, 0.3, vOn.y) * smoothstep(0.92, 0.7, vOn.y), near)); // (A dark cap with a little on it: walls are what one steers by.)
  a *= 1.0 - 0.3 * uSky.x;
  shine += 0.5 * uSky.x;
  vec3 c = lit(a, n, vP, 1.0, open) + uSunCol * uShine * shine * gloss(n, vP, 30.0) + more * 0.45;
  if (n.z > 0.9) c = wetted(c, vP, 0.4, 1.0);
  o = vec4(fogged(misted(shown(seen(c, vInside)), vP, 0.7), vP), 1.0);
}`);

  add('sign', /* glsl */ `
layout(location = 0) in vec2 aAt;
layout(location = 1) in vec4 aA;
layout(location = 2) in vec4 aB;
out vec2 vUv;
out vec3 vP;
flat out vec4 vB;
flat out float vInside;
void main() {
  vUv = aAt; vB = aB; vInside = aA.w;
  vec2 q = aAt - 0.5;
  vP = vec3(aA.xy + 0.5 + q, aA.z);
  gl_Position = replaced(aA.xy) ? NOWHERE : lying(vP);
}`, /* glsl */ `
in vec2 vUv;
in vec3 vP;
flat in vec4 vB;
flat in float vInside;
uniform float uAsIs;
out vec4 o;
void main() {
  vec4 t = texture(uTiles, vec3(vUv, vB.x), -0.5);
  // A little shadow under it: it is set on the tile.
  float s = texture(uTiles, vec3(vUv + vec2(-0.012, 0.02), vB.x), 0.6).a * 0.5 * smoothstep(20.0, 40.0, uHere.z);
  vec3 a = lin(t.rgb) * (uAsIs > 0.5 ? vec3(1.0) : vB.yzw);
  vec3 c = lit(a, vec3(0.0, 0.0, 1.0), vP, 0.9, 1.0) * 0.8 + a * 0.35;
  float k = t.a + s * (1.0 - t.a);
  if (k < 0.01) discard;
  o = vec4(shown(seen(c, vInside)) * t.a, k) * (1.0 - unseen(vP.xy));
}`);

  // The rooms' signs: small enamel plates with a brass rim, let into the tile (badges.ts has their pictures); no riding: a cross cut in it.
  add('inlay', /* glsl */ `
layout(location = 0) in vec2 aAt;
layout(location = 1) in vec4 aA;
layout(location = 2) in vec4 aB;
layout(location = 3) in vec3 aC;
layout(location = 4) in vec2 aPic;
layout(location = 5) in vec3 aDisc;
layout(location = 6) in vec3 aPaint;
layout(location = 7) in vec3 aAccent;
uniform vec2 uTurn;
uniform vec2 uOwn;  // the room one stands in: its signs stand round the token
uniform vec2 uWide; // CSS px a room, the last kind that matters from afar
out vec2 vQ;
out vec3 vP;
flat out vec2 vPic;
flat out vec3 vDisc, vPaint, vAccent;
flat out vec2 vSeen; // inside, how much
void main() {
  vQ = aAt * 2.0 - 1.0;
  vPic = aPic; vDisc = aDisc; vPaint = aPaint; vAccent = aAccent;
  float px = uWide.x, near = smoothstep(25.5, 28.0, px), which = mod(aC.z, 4.0);
  bool cross_ = aB.x < -0.5, ways = aC.z > 3.5;
  // (They come by growing, never half seen: one could not be told from what is under it.)
  float a = cross_ ? smoothstep(26.0, 40.0, px) : which > 0.5 ? smoothstep(28.0, 30.0, px) : smoothstep(aB.x <= uWide.y ? 9.0 : 15.0, aB.x <= uWide.y ? 11.0 : 18.0, px);
  // From afar a room has its first alone, in the middle, a little larger.
  if (ways) near = max(near, smoothstep(16.0, 19.0, px)); // (Beside the marks of its stairs.)
  float r = cross_ ? aB.w : mix(clamp(aB.w * 1.25, 0.25, 0.31) * clamp(24.0 / px, 1.0, 1.3), aB.w, near) * a;
  vec2 q = vQ * r * 1.12 + (cross_ ? vec2(0.0) : aB.yz * near);
  q = vec2(uTurn.x * q.x - uTurn.y * q.y, uTurn.y * q.x + uTurn.x * q.y);
  vP = vec3(aA.xy + (cross_ ? aC.xy : mix(vec2(0.5), aC.xy, near)) + q, aA.z);
  vSeen = vec2(aA.w, cross_ ? a : 1.0);
  gl_Position = a < 0.01 || replaced(aA.xy) || (!cross_ && aA.xy == uOwn) ? NOWHERE : lying(vP);
}`, /* glsl */ `
uniform sampler2D uSheet;
in vec2 vQ;
in vec3 vP;
flat in vec2 vPic;
flat in vec3 vDisc, vPaint, vAccent;
flat in vec2 vSeen;
out vec4 o;
void main() {
  vec2 p = vQ * 1.12;
  float gone = 1.0 - unseen(vP.xy);
  if (vPic.x < -0.5) {
    // Two strokes of a chisel: dark, and light on the edge that is turned to the sun.
    vec2 q = abs(vec2(p.x + p.y, p.x - p.y)) * 0.7071;
    float w = fwidth(p.x) * 1.2, d = max(min(q.x, q.y) - 0.17, max(q.x, q.y) - 0.92);
    vec2 s = p + 0.12;
    vec2 e = abs(vec2(s.x + s.y, s.x - s.y)) * 0.7071;
    float cut = smoothstep(w, -w, d), lit_ = smoothstep(w, -w, max(min(e.x, e.y) - 0.17, max(e.x, e.y) - 0.92)) * (1.0 - cut);
    float a = max(cut * 0.78, lit_ * 0.3) * vSeen.y * gone;
    o = vec4(shown(seen(vec3(0.02, 0.016, 0.014) * cut + uSunCol * 0.32 * lit_, vSeen.x)) * a, a);
    return;
  }
  float d = length(p), w = fwidth(d);
  if (d > 1.12) discard;
  vec2 q = vec2(p.x, -p.y) * 0.62;
  vec4 t = texture(uSheet, (vPic + clamp(q + 0.5, 0.02, 0.98)) / vec2(${ACROSS}.0, ${DOWN}.0), -0.5) * step(max(abs(q.x), abs(q.y)), 0.48);
  vec3 enamel = pow(vDisc, vec3(2.2)) * 1.15, brass = uEdge * 1.15;
  float rim = smoothstep(0.83 - w, 0.83, d);
  vec3 a = mix(enamel, brass, rim);
  float paint = max(t.r, t.g) * (1.0 - rim);
  a = mix(a, pow(mix(vPaint, vAccent, t.g / max(t.r + t.g, 0.01)), vec3(2.2)), paint);
  // The rim is round, the enamel a little domed; the turn of the plate is the eye's.
  vec2 out_ = normalize(vP.xy - uEye.xy + 1e-4);
  vec3 n = normalize(vec3(p.x * -out_.y + p.y * out_.x, p.x * out_.x + p.y * out_.y, 0.0) * vec3(1.0, 1.0, 0.0) * (rim > 0.5 ? (d - 0.915) * 7.0 : 0.16) + vec3(0.0, 0.0, 1.0));
  // (They are read: a part of their light is their own, at night too.)
  vec3 c = lit(a, n, vP, 1.0, 1.0) * 0.72 + a * (0.34 + 0.12 * paint) + uSunCol * gloss(n, vP, 60.0) * mix(0.10, 0.35, rim);
  float body = 1.0 - smoothstep(1.0 - w, 1.0, d);
  float under = 0.55 * smoothstep(1.12, 0.98, d);
  float all = max(body, under * (1.0 - body)) * vSeen.y * gone;
  // (Wet it shines a little; snow is wiped off it: it is read.)
  float wet = uSky.x * (1.0 - vSeen.x);
  c += uSkyCol * wet * (0.05 + 0.35 * pow(max(0.0, p.x * -0.5 + p.y * 0.7), 3.0)) * body;
  o = vec4(misted(shown(seen(c, vSeen.x)), vP, 0.4 * (1.0 - vSeen.x)) * body * vSeen.y * gone, body * vSeen.y * gone + under * (1.0 - body) * vSeen.y * gone);
}`);

  add('bead', /* glsl */ `${SIDE_GLSL}
layout(location = 0) in vec2 aAt;
layout(location = 1) in vec4 aA;
layout(location = 2) in vec4 aB;
layout(location = 3) in float aC;
out vec2 vAt;
out vec3 vP;
flat out vec4 vB;
flat out float vInside;
void main() {
  vAt = aAt; vB = vec4(aB.y, aB.zw, aC); vInside = aA.w;
  vP = vec3(aA.xy + onSide(aB.x, 0.185 + 0.63 * aAt.x, 0.07 + 0.12 * aAt.y), aA.z); // (between the corners, where two rows would meet)
  gl_Position = replaced(aA.xy) ? NOWHERE : lying(vP);
}`, /* glsl */ `
in vec2 vAt;
in vec3 vP;
flat in vec4 vB;
flat in float vInside;
out vec4 o;
void main() {
  vec2 p = vec2(vAt.x * 5.0, vAt.y);
  p.x = fract(p.x) - 0.5; p.y -= 0.5;
  float r = vB.x > 0.5 ? max(abs(p.x) / 0.36, abs(p.y) / 0.95) * 0.42 : length(p);
  float w = fwidth(vAt.x * 5.0) * 0.8;
  float a = smoothstep(0.40 + w, 0.40 - w, r), rim = smoothstep(0.52 + w, 0.44, r) * 0.65;
  vec3 k = max(lin(vB.yzw), vec3(0.012));
  vec3 n = normalize(vec3(p * 1.5, 0.6));
  vec3 c = lit(k, n, vP, 1.0, 1.0) * 0.9 + k * 0.5 + uSunCol * gloss(n, vP, 24.0) * 0.12;
  float all = a + rim * (1.0 - a);
  o = vec4(shown(seen(c, vInside)) * a, all) * (1.0 - unseen(vP.xy));
}`);

  add('shaft', /* glsl */ `
layout(location = 0) in vec2 aAt;
layout(location = 1) in vec4 aA;
layout(location = 2) in vec4 aB;
out vec2 vAt;
out vec3 vP;
flat out vec4 vB;
flat out float vInside;
void main() {
  vAt = aAt; vB = aB; vInside = aA.w;
  vP = vec3(aA.xy + vec2(0.1, 0.09) + aAt * vec2(0.34, 0.34), aA.z);
  gl_Position = replaced(aA.xy) ? NOWHERE : lying(vP);
}`, /* glsl */ `
in vec2 vAt;
in vec3 vP;
flat in vec4 vB;
flat in float vInside;
out vec4 o;
void main() {
  float w = fwidth(vAt.x) + fwidth(vAt.y);
  vec2 e = min(vAt, 1.0 - vAt);
  float rim = min(e.x, e.y);
  vec3 stone = lin(vB.yzw) * vec3(0.4, 0.36, 0.3);
  vec3 c = lit(stone, vec3(0.0, 0.0, 1.0), vP, 1.0, 1.0);
  if (rim > 0.1) {
    // Down into it: the way of the eye through steps that sink towards the north, or a ladder on the far wall.
    vec3 v = normalize(vP - uEye.xyz) / vec3(0.34, 0.34, 0.34);
    vec3 q = vec3((vAt - 0.1) / 0.8, 0.0);
    v.xy /= 0.8;
    float deep = 1.15, lit0 = 0.0;
    vec3 n = vec3(0.0, 0.0, 1.0), a = vec3(0.35, 0.33, 0.3);
    float dt = deep / 26.0 / max(0.2, -v.z), f = -deep;
    for (int i = 0; i < 26; i++) {
      q += v * dt;
      f = vB.x > 0.5 ? -deep : -deep * (floor(clamp(q.y, 0.0, 0.999) * 4.0) + 1.0) / 5.0;
      if (q.z < f || q.y > 1.0 || q.x < 0.0 || q.x > 1.0) break;
    }
    bool wall = q.y > 1.0 || q.x < 0.0 || q.x > 1.0;
    if (wall) {
      n = q.y > 1.0 ? vec3(0.0, -1.0, 0.0) : vec3(q.x < 0.0 ? 1.0 : -1.0, 0.0, 0.0);
      a *= 0.6;
      if (vB.x > 0.5 && q.y > 1.0) {
        float bar = max(smoothstep(0.07, 0.04, abs(abs(q.x - 0.5) - 0.28)), step(abs(q.x - 0.5), 0.3) * step(0.5, fract(-q.z * 5.0)));
        a = mix(a, vec3(0.85, 0.6, 0.32), bar);
        lit0 = bar * 0.35;
      }
    } else if (f - q.z > 0.05) { n = vec3(0.0, -1.0, 0.0); a *= 0.7; }
    float dark = 1.0 - smoothstep(0.0, deep, -q.z) * 0.93;
    vec3 d = lit(a, n, vP, 0.35 * dark, 1.0) * dark * dark + a * lit0;
    c = mix(c, d, smoothstep(0.1, 0.1 + w, rim));
  }
  float a = smoothstep(0.0, w, rim);
  o = vec4(shown(seen(c, vInside)) * a, a) * (1.0 - unseen(vP.xy));
}`);

  add('stair', /* glsl */ `
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec3 aN;
layout(location = 2) in vec4 aA;
layout(location = 3) in vec4 aB;
uniform float uHatch;
out vec3 vP, vN, vAt;
flat out vec4 vB;
flat out float vInside;
void main() {
  vec3 q, n = aN;
  if (uHatch > 0.5) {
    // A lid: over the stairs, or raised on the shaft's west side, along the wall, where no sign is behind it.
    if (aB.x > 0.5) q = vec3(vec2(0.55, 0.74) + aAt.xy * vec2(0.34, 0.2), 0.27 + aAt.z * 0.025);
    else q = vec3(0.13 - aAt.z * 0.03 - aAt.y * 0.05, 0.09 + aAt.x * 0.34, aAt.y * 0.17);
    if (aB.x < 0.5) n = aN.y != 0.0 ? vec3(0.0, 0.0, aN.y) : aN.z != 0.0 ? vec3(-aN.z, 0.0, 0.3) : vec3(0.0, aN.x, 0.0);
  } else if (aB.x > 0.5) q = vec3(vec2(0.6, 0.62) + aAt.xy * vec2(0.24, 0.3), aAt.z * 0.3); // climbing: steep and narrow
  else q = vec3(vec2(0.55, 0.58) + aAt.xy * vec2(0.34, 0.34), aAt.z * 0.24);
  vAt = aAt; vB = aB; vInside = aA.w;
  vP = vec3(aA.xy + q.xy, aA.z + q.z);
  vN = n;
  gl_Position = replaced(aA.xy) ? NOWHERE : uView * vec4(vP, 1.0);
}`, /* glsl */ `
uniform float uHatch;
uniform vec3 uDoor;
in vec3 vP, vN, vAt;
flat in vec4 vB;
flat in float vInside;
out vec4 o;
void main() {
  vec3 n = normalize(vN);
  vec3 a = uHatch > 0.5 ? uDoor * (0.75 + 0.5 * step(0.5, fract(vAt.x * 2.5))) : lin(vB.yzw) * vec3(0.36, 0.32, 0.26);
  if (uHatch > 0.5 && vB.y > 0.5) a = mix(a, vec3(0.46, 0.17, 0.95), step(0.42, max(abs(vAt.x - 0.5), abs(vAt.y - 0.5))));
  if (uHatch < 0.5 && vB.x > 0.5 && vN.y < -0.5) a *= 0.55 + 0.45 * step(0.22, abs(vAt.x - 0.5));
  float open = n.z > 0.5 ? 1.0 : 0.62;
  if (uHatch < 0.5 && n.z < 0.5) a *= 0.42 + 0.3 * vAt.z;
  if (uHatch < 0.5) a *= 0.72 + 0.5 * vAt.y;
  vec3 c = lit(a, n, vP, 1.0, open) + uSunCol * uShine * 0.1 * gloss(n, vP, 30.0);
  o = vec4(fogged(shown(seen(c, vInside)), vP), 1.0);
}`);

  add('cord', /* glsl */ `
layout(location = 0) in vec2 aAt;
layout(location = 1) in vec4 aA; // from, how it leaves (x)
layout(location = 2) in vec4 aB; // to, how it comes (x)
layout(location = 3) in vec4 aC; // leaves (y), comes (y), rise, length
layout(location = 4) in vec4 aD; // form, r, g, b
uniform vec2 uPx;
uniform vec3 uCord;
uniform float uShade;
uniform vec3 uSunDir_; // (as uSunDir, which only the other half has)
out vec4 vAlong; // across (px), half its width (px), along (rooms), length
out vec3 vP;
flat out vec4 vD;
vec3 at(float t) {
  float s = 1.0 - t, lift = aC.z * 1.333;
  vec3 a = aA.xyz, d = aB.xyz, b = a + vec3(aA.w, aC.x, lift), c = d + vec3(aB.w, aC.y, lift);
  vec3 p = s*s*s*a + 3.0*s*s*t*b + 3.0*s*t*t*c + t*t*t*d;
  if (uShade > 0.5) { p.xy -= uSunDir_.xy / uSunDir_.z * max(0.0, p.z - mix(a.z, d.z, t)); p.z = mix(a.z, d.z, t) - 0.02; }
  return p;
}
void main() {
  vP = at(aAt.x);
  float e = 0.02;
  vec4 p = uView * vec4(vP, 1.0), q = uView * vec4(at(min(1.0, aAt.x + e)), 1.0), r = uView * vec4(at(max(0.0, aAt.x - e)), 1.0);
  vec2 d = (q.xy / q.w - r.xy / r.w) * uPx;
  float l = length(d);
  d = l > 1e-4 ? d / l : vec2(1.0, 0.0);
  float half_ = max(uHere.z * 0.017, 0.75) * (aD.x > 2.5 ? 1.25 : 1.0) * (uShade > 0.5 ? 1.6 : 1.0);
  float w = half_ + 0.8;
  p.xy += vec2(-d.y, d.x) * aAt.y * w / uPx * p.w;
  vec3 to = uEye.xyz - vP;
  float near = length(to);
  p.z = (uView * vec4(vP + to / near * (0.012 + 0.0004 * near), 1.0)).z / (uView * vec4(vP + to / near * (0.012 + 0.0004 * near), 1.0)).w * p.w;
  vAlong = vec4(aAt.y * w, half_, aAt.x * aC.w, aC.w);
  vD = vec4(aD.x, aD.x < 0.5 || aD.x > 3.5 ? uCord : aD.yzw);
  gl_Position = p;
}`, /* glsl */ `
uniform float uShade, uFade;
in vec4 vAlong;
in vec3 vP;
flat in vec4 vD;
out vec4 o;
void main() {
  float a = clamp(vAlong.y - abs(vAlong.x) + 0.5, 0.0, 1.0);
  // A long one is clear near its ends and a thread between them; those from where one stands can be followed all along.
  if (vAlong.w > 3.4 && vD.x < 1.5) a *= mix(1.0, 0.13, smoothstep(1.0, 2.2, min(vAlong.z, vAlong.w - vAlong.z)));
  if (vAlong.w > 3.4 && vD.x > 2.5) a *= mix(1.0, 0.4, smoothstep(1.5, 3.5, min(vAlong.z, vAlong.w - vAlong.z)));
  if (vD.x > 1.5 && vD.x < 2.5) a *= 0.7; else if (vD.x < 1.5) a *= mix(0.3, 0.62, smoothstep(14.0, 60.0, uHere.z));
  a *= (1.0 - fract(vD.x) * 2.5) * uFade;
  if (uShade > 0.5) { a *= 0.34 * smoothstep(1.0, 0.2, abs(vAlong.x) / (vAlong.y + 0.5)); o = vec4(vec3(0.0), a * uHere.y * (1.0 - unseen(vP.xy))); return; }
  float x = clamp(vAlong.x / vAlong.y, -1.0, 1.0);
  vec3 k = vD.x < 0.5 || vD.x > 3.5 ? vD.yzw : lin(vD.yzw);
  vec3 c = k * (0.55 + 0.75 * sqrt(1.0 - x * x * 0.9)) * (0.42 + 0.5 * dot(uSunCol, vec3(0.25))) ;
  c += k * lantern(vP, vec3(0.0, 0.0, 1.0));
  o = vec4(shown(c) * a, a) * (1.0 - unseen(vP.xy));
}`);

  add('end', /* glsl */ `
layout(location = 0) in vec4 aAt;
layout(location = 1) in vec3 aN;
layout(location = 2) in vec4 aA;
layout(location = 3) in vec4 aB;
uniform vec3 uCord;
uniform float uFade;
out vec3 vP, vN;
flat out vec3 vC;
void main() {
  float c = cos(aA.w), s = sin(aA.w), k = clamp(26.0 / uHere.z, 1.0, 1.25) * (1.0 - fract(aB.x) * 2.5) * uFade; // (larger ones would bury a maze)
  mat2 m = mat2(c, s, -s, c);
  vP = vec3(aA.xy + m * aAt.xy * k, aA.z + aAt.z * k);
  vN = vec3(m * aN.xy, aN.z);
  vC = aB.y > 0.99 && aB.z > 0.99 ? uCord : pow(aB.yzw, vec3(2.2));
  gl_Position = abs(aB.x - aAt.w) > 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : uView * vec4(vP, 1.0);
}`, /* glsl */ `
in vec3 vP, vN;
flat in vec3 vC;
out vec4 o;
void main() {
  vec3 n = normalize(vN);
  vec3 c = lit(vC, n, vP, 1.0, 1.0) + vC * 0.25 + uSunCol * uShine * 0.5 * gloss(n, vP, 24.0);
  o = vec4(fogged(shown(c), vP), 1.0);
}`);

  add('foot', /* glsl */ `
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec3 aN;
layout(location = 2) in vec4 aA; // place, size
layout(location = 3) in vec4 aB; // colour
out vec3 vP, vN;
out float vHigh;
flat out vec3 vC;
void main() {
  vP = aA.xyz + aAt * vec3(aA.ww * 0.3, aA.w * 0.13);
  vN = aN; vC = pow(aB.rgb, vec3(2.2)); vHigh = aAt.z;
  gl_Position = uView * vec4(vP, 1.0);
}`, /* glsl */ `
in vec3 vP, vN;
in float vHigh;
flat in vec3 vC;
out vec4 o;
void main() {
  vec3 n = normalize(vN);
  vec3 a = mix(vC * 0.75, vec3(0.03), smoothstep(0.02, 0.0, vHigh));
  vec3 c = lit(a, n, vP, 1.0, 1.0) + vC * 0.12 + (uSunCol * 0.5 + 0.3) * gloss(n, vP, 34.0) * 0.6;
  o = vec4(shown(c), 1.0);
}`);

  add('table', /* glsl */ `
layout(location = 0) in vec2 aAt;
uniform vec4 uBox;
uniform float uTableZ;
out vec3 vP;
void main() {
  vP = vec3(mix(uBox.xy, uBox.zw, aAt), uTableZ);
  gl_Position = uView * vec4(vP, 1.0);
}`, /* glsl */ `
uniform highp sampler2D uCells;
uniform sampler2D uCloth;
uniform vec4 uGrid;
uniform vec4 uEdgeBox;
uniform vec3 uInlay;
in vec3 vP;
out vec4 o;
// The piece of a cell: how far from it p is (rooms), and how high it is.
vec2 pieceAt(vec2 p, vec2 c) {
  vec2 q = c - uGrid.xy;
  if (any(lessThan(q, vec2(0.0))) || any(greaterThanEqual(q, uGrid.zw))) return vec2(9.0, 0.0);
  vec4 t = texelFetch(uCells, ivec2(q), 0);
  if (t.g < 0.5) return vec2(9.0, 0.0);
  vec2 d = abs(p - c - 0.5) - 0.44;
  return vec2(length(max(d, 0.0)) - 0.06, t.r * 255.0 / 127.0);
}
void main() {
  float px = 1.0 / uHere.z;
  vec4 t = texture(uCloth, vP.xy / 7.0, -0.3);
  vec4 t2 = texture(uCloth, vP.yx / 43.0);
  t2 = mix(textureLod(uCloth, vec2(0.5), 9.0), t2, smoothstep(5.0, 16.0, uHere.z));
  vec3 a = lin(t.rgb) * (0.7 + 0.6 * t2.g / max(0.05, textureLod(uCloth, vec2(0.5), 9.0).g));
  vec3 n = normalize(vec3((t.a - 0.5) * 0.5, (t2.a - 0.5) * 0.3, 1.0));
  // Brass lines set around the whole of the board.
  vec2 e = abs(vP.xy - uEdgeBox.xy) - uEdgeBox.zw;
  float r = max(e.x, e.y);
  float w = px * 1.2;
  float line = max(smoothstep(0.35 + w, 0.35, abs(r + 3.0)), smoothstep(0.09 + w, 0.09, abs(r + 4.0)));
  a = mix(a, uInlay, line);
  // Its rim: a raised moulding, and the dark of the room beyond it.
  vec2 out_ = e.x > e.y ? vec2(sign(vP.x - uEdgeBox.x), 0.0) : vec2(0.0, sign(vP.y - uEdgeBox.y));
  float up = smoothstep(-2.5 - w, -2.4 + w, r) * smoothstep(-1.9 + w, -2.0 - w, r), down = smoothstep(-0.7 - w, -0.6 + w, r) * smoothstep(0.1 + w, 0.0 - w, r);
  n = normalize(n + vec3(out_ * (down - up) * 1.1, 0.0));
  a *= 1.0 + 0.5 * smoothstep(-2.5 - w, -2.4 + w, r);
  float on_ = 1.0 - smoothstep(0.0 - w, 0.1 + w, r);
  a *= mix(0.10, 1.0, on_);
  a *= 1.0 - 0.45 * uSky.x;
  // The shadow the pieces throw, and how they close off the light around their feet.
  float dark = 0.0, near = 9.0;
  vec2 base = floor(vP.xy - 0.5);
  for (int i = 0; i < 4; i++) near = min(near, pieceAt(vP.xy, base + vec2(i & 1, i >> 1)).x);
  vec2 slope = uSunDir.xy / uSunDir.z;
  for (int k = 1; k <= 4; k++) {
    float h = 0.055 * float(k * k) * 0.55 + 0.02;
    vec2 p = vP.xy + slope * h;
    vec2 b = floor(p - 0.5);
    float soft = 0.05 + h * 0.22;
    for (int i = 0; i < 4; i++) {
      vec2 q = pieceAt(p, b + vec2(i & 1, i >> 1));
      dark = max(dark, smoothstep(soft, -soft * 0.6, q.x) * smoothstep(h - 0.05, h + 0.02, q.y));
    }
  }
  float open = 1.0 - 0.62 * exp(-max(near, 0.0) / 0.11);
  open *= 1.0 - 0.25 * exp(-max(near, 0.0) / 0.5);
  if (uSky.y > 0.01) {
    // Drifts about the pieces, and thin in the table's grain.
    float g = drift(vP.xy * 0.9 + 5.0);
    a = mix(a, SNOW * 0.92, uSky.y * on_ * mix(0.16, 1.0, plain()) * clamp(0.85 * smoothstep(0.25, 0.95, exp(-max(near, 0.0) / 0.16) * smoothstep(0.55, 0.3, near) + 0.45 * (g - 0.5)) + 0.08 + 0.17 * smoothstep(0.36, 0.78, g) * (0.7 + 0.6 * t.g / max(0.05, t2.g)), 0.0, 1.0) * (1.0 - 0.6 * line));
  }
  vec3 c = lit(a, n, vP, 1.0 - dark * 0.92, open) + uSunCol * uShine * (0.04 + 0.6 * line) * gloss(n, vP, 18.0) * (1.0 - dark);
  float far = length(vP - uEye.xyz) / uEye.w;
  if (uSky.x > 0.01) c = wetted(c, vP, on_ * mix(0.4, 0.35 + 0.65 * pool(vP.xy), plain()), 1.0 - dark);
  c = mix(c, uMist.rgb * 0.5, smoothstep(2.2, 5.0, far));
  o = vec4(fogged(misted(shown(c), vP, 1.0), vP), 1.0);
}`);

  add('ghost', /* glsl */ `
layout(location = 0) in vec2 aAt;
layout(location = 1) in vec4 aA;
uniform float uLift;
out vec2 vAt;
out vec2 vP;
void main() {
  vAt = aAt; vP = aA.xy + aAt;
  gl_Position = uView * vec4(vP, uLift, 1.0);
}`, /* glsl */ `
in vec2 vAt, vP;
out vec4 o;
void main() {
  vec2 e = min(vAt, 1.0 - vAt);
  float r = min(e.x, e.y), w = fwidth(vAt.x) + fwidth(vAt.y);
  float a = 0.045 + 0.07 * smoothstep(0.018 + w, 0.018, r);
  // One sees through it around oneself.
  a *= mix(0.12, 1.0, smoothstep(1.5, 6.0, length(vP - uLantern.xy)));
  a *= 1.0 - unseen(vP);
  o = vec4(vec3(0.75, 0.78, 0.82) * a, a);
}`);
  return out;
}

/** Draws the table's material into a square that repeats: slate. */
export const clothProgram = (gl: GL): Program =>
  new Program(gl, 'cloth', /* glsl */ `#version 300 es
layout(location = 0) in vec2 aAt;
out vec2 vAt;
void main() { vAt = aAt; gl_Position = vec4(aAt * 2.0 - 1.0, 0.0, 1.0); }`, /* glsl */ `#version 300 es
precision highp float;
uniform vec3 uA, uB;
in vec2 vAt;
out vec4 o;
float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030) + 0.37); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
// Noise that repeats after n.
float noise(vec2 p, vec2 n) {
  vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
  vec2 a = mod(i, n), b = mod(i + 1.0, n);
  return mix(mix(hash(a), hash(vec2(b.x, a.y)), f.x), mix(hash(vec2(a.x, b.y)), hash(b), f.x), f.y);
}
float cloud(vec2 p, vec2 n) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(p * n, n); n *= 2.0; a *= 0.5; } return s; }
void main() {
  float k, lean;
  // Slate: split stone, fine grain, a few pale veins.
    float c = cloud(vAt, vec2(4.0)), d = cloud(vAt + 0.31, vec2(3.0, 9.0));
    float v = abs(cloud(vAt + vec2(d * 0.1), vec2(3.0)) - 0.48);
    k = 0.25 + 0.55 * c + 0.12 * (noise(vAt * 512.0, vec2(512.0)) - 0.5) + 0.2 * smoothstep(0.012, 0.0, v);
    lean = 0.5 + (cloud(vAt + 0.004, vec2(6.0, 12.0)) - cloud(vAt, vec2(6.0, 12.0))) * 6.0;
  o = vec4(pow(mix(uB, uA, clamp(k, 0.0, 1.2)), vec3(1.0 / 2.2)), lean);
}`);
