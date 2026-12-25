// The near view's shaders: what the light does with cobbles, straw, plaster
// and leaves; lamps that are lit one by one and throw their light on the
// street; the air between near and far; and the picture's own tone at last.

import { SIGHT_GLSL } from './sight';
import { M } from './kit';
import { DEEP, HUE } from './deep';
import { ROCK_GLSL } from '../rock';
import { STUFF, TILE } from './matter';

/** Skins: what a house's walls, roof and cloth are of. */
type RGB = readonly [number, number, number];
interface Skin { wall: RGB; wallOf: number; roof: RGB; roofOf: number; cloth: RGB; /** 0: new .. 1: green with moss. */ moss: number }
const S = STUFF;
export const SKINS: readonly Skin[] = [
  { wall: [0.40, 0.325, 0.215], wallOf: S.PLASTER, roof: [0.165, 0.072, 0.040], roofOf: S.SHINGLE, cloth: [0.30, 0.07, 0.04], moss: 0.35 }, // 0 Bree, red
  { wall: [0.37, 0.27, 0.150], wallOf: S.PLASTER, roof: [0.092, 0.098, 0.112], roofOf: S.SHINGLE, cloth: [0.10, 0.16, 0.22], moss: 0.45 }, // 1 Bree, slate
  { wall: [0.44, 0.39, 0.300], wallOf: S.PLASTER, roof: [0.150, 0.108, 0.066], roofOf: S.SHINGLE, cloth: [0.12, 0.19, 0.08], moss: 0.7 }, // 2 Bree, old oak
  { wall: [0.24, 0.215, 0.175], wallOf: S.RUBBLE, roof: [0.225, 0.178, 0.110], roofOf: S.THATCH, cloth: [0.28, 0.10, 0.05], moss: 0.4 }, // 3 cottage
  { wall: [0.40, 0.33, 0.215], wallOf: S.PLASTER, roof: [0.205, 0.165, 0.108], roofOf: S.THATCH, cloth: [0.12, 0.17, 0.09], moss: 0.6 }, // 4 cottage, old
  { wall: [0.47, 0.385, 0.215], wallOf: S.PLASTER, roof: [0.235, 0.183, 0.104], roofOf: S.THATCH, cloth: [0.21, 0.165, 0.075], moss: 0.3 }, // 5 hobbits
  { wall: [0.52, 0.50, 0.435], wallOf: S.PLASTER, roof: [0.110, 0.190, 0.185], roofOf: S.SCALE, cloth: [0.16, 0.24, 0.27], moss: 0.15 }, // 6 Elves
  { wall: [0.50, 0.49, 0.460], wallOf: S.PLASTER, roof: [0.185, 0.215, 0.275], roofOf: S.SCALE, cloth: [0.30, 0.31, 0.36], moss: 0.1 }, // 7 Elves of the Havens
  { wall: [0.205, 0.205, 0.215], wallOf: S.ASHLAR, roof: [0.150, 0.150, 0.158], roofOf: S.FLAG, cloth: [0.09, 0.13, 0.25], moss: 0.3 }, // 8 Dwarves
  { wall: [0.20, 0.120, 0.062], wallOf: S.PLANK, roof: [0.215, 0.163, 0.093], roofOf: S.THATCH, cloth: [0.10, 0.20, 0.08], moss: 0.25 }, // 9 the North, Rohan
  { wall: [0.205, 0.200, 0.180], wallOf: S.RUBBLE, roof: [0.120, 0.105, 0.085], roofOf: S.SHINGLE, cloth: [0.16, 0.13, 0.09], moss: 1.0 }, // 10 ruins
  { wall: [0.110, 0.080, 0.058], wallOf: S.PLANK, roof: [0.085, 0.068, 0.055], roofOf: S.CLOTH, cloth: [0.180, 0.092, 0.060], moss: 0.1 }, // 11 orcs
  { wall: [0.34, 0.29, 0.21], wallOf: S.CLOTH, roof: [0.36, 0.30, 0.21], roofOf: S.CLOTH, cloth: [0.42, 0.35, 0.235], moss: 0.1 }, // 12 tents
  { wall: [0.235, 0.225, 0.205], wallOf: S.RUBBLE, roof: [0.13, 0.125, 0.12], roofOf: S.SHINGLE, cloth: [0.33, 0.06, 0.04], moss: 0.5 }, // 13 towers
  { wall: [0.165, 0.112, 0.068], wallOf: S.PLANK, roof: [0.140, 0.120, 0.090], roofOf: S.SHINGLE, cloth: [0.30, 0.24, 0.14], moss: 0.6 }, // 14 barns
  { wall: [0.40, 0.31, 0.20], wallOf: S.PLASTER, roof: [0.235, 0.110, 0.055], roofOf: S.SHINGLE, cloth: [0.16, 0.08, 0.20], moss: 0.2 }, // 15 Bree, tiles
  { wall: [0.20, 0.19, 0.18], wallOf: S.RUBBLE, roof: [0.13, 0.12, 0.10], roofOf: S.SHINGLE, cloth: [0.17, 0.08, 0.23], moss: 0.6 }, // 16 a hidden door
  { wall: [0.50, 0.455, 0.360], wallOf: S.PLASTER, roof: [0.190, 0.116, 0.062], roofOf: S.SCALE, cloth: [0.30, 0.20, 0.07], moss: 0.15 }, // 17 Elves, bronze
  { wall: [0.46, 0.455, 0.400], wallOf: S.PLASTER, roof: [0.120, 0.165, 0.095], roofOf: S.SCALE, cloth: [0.14, 0.22, 0.12], moss: 0.35 }, // 18 Elves, leaf
];
/** Added to a skin: its door is a hidden one. */
export const HIDES = 32;
export const SECRET = 16;
/** What the rest is of: colour, layer, gloss. WALL, ROOF and CLOTH are the skin's. */
const STUFFS: readonly (readonly [RGB, number, number])[] = (() => {
  const t: (readonly [RGB, number, number])[] = [];
  const set = (m: number, c: RGB, of: number, gloss = 0.1): void => void (t[m] = [c, of, gloss]);
  set(M.WALL, [1, 1, 1], 0, 0.05); set(M.ROOF, [1, 1, 1], 0, 0.22); set(M.CLOTH, [1, 1, 1], S.CLOTH, 0.02);
  set(M.BEAM, [0.090, 0.056, 0.033], S.PLANK, 0.12); set(M.STONE, [0.215, 0.200, 0.175], S.RUBBLE, 0.25);
  set(M.WINDOW, [0.035, 0.042, 0.055], S.PLASTER, 1); set(M.ROUND, [0.035, 0.042, 0.055], S.PLASTER, 1);
  set(M.DOOR, [1, 1, 1], S.PLANK, 0.25); set(M.TURF, [0.097, 0.137, 0.041], S.GRASS, 0); set(M.LEAF, [0.070, 0.105, 0.030], S.LEAF, 0.06);
  set(M.BARK, [0.125, 0.092, 0.062], S.BARK, 0); set(M.PALE, [0.50, 0.485, 0.43], S.PLASTER, 0.35); set(M.GOLD, [0.55, 0.35, 0.10], S.PLASTER, 0.9);
  set(M.PLANK, [0.215, 0.140, 0.080], S.PLANK, 0.1); set(M.DARK, [0.012, 0.010, 0.009], S.EARTH, 0); set(M.EMBER, [0.10, 0.04, 0.02], S.EARTH, 0);
  set(M.FLOOR, [1, 1, 1], S.PLANK, 0.3); set(M.HAY, [0.33, 0.255, 0.115], S.THATCH, 0.05); set(M.IRON, [0.055, 0.055, 0.060], S.PLASTER, 0.6);
  set(M.LAMP, [0.30, 0.22, 0.12], S.PLASTER, 0.5); set(M.BLOOM, [0.085, 0.115, 0.035], S.LEAF, 0); set(M.WATER, [0.02, 0.05, 0.06], S.PLASTER, 1);
  set(M.CUT, [0.26, 0.225, 0.175], S.PLASTER, 0.05); set(M.PAGES, [0.30, 0.18, 0.10], S.CLOTH, 0.1);
  set(M.BLOCK, [0.265, 0.245, 0.210], S.ASHLAR, 0.2); set(M.BASALT, [0.115, 0.118, 0.128], S.ASHLAR, 0.35); set(M.FLAG, [0.235, 0.220, 0.190], S.FLAG, 0.25);
  set(M.ROCK, [0.205, 0.192, 0.170], S.PLASTER, 0.2); set(M.FALL, [0.10, 0.16, 0.17], S.PLASTER, 0.5);
  set(M.WET, [0.098, 0.096, 0.090], S.PLASTER, 0.55);
  set(M.FLAME, [0.10, 0.04, 0.02], S.PLASTER, 0); set(M.STEEL, [0.165, 0.180, 0.210], S.PLASTER, 0.9);
  return t;
})();
const v3 = (c: RGB): string => `vec3(${c.map((x) => x.toFixed(4)).join(', ')})`;
const f1 = (x: number): string => x.toFixed(4);

/** The air and the picture's tone (needs LIGHT_GLSL). */
export const FILM_GLSL = /* glsl */ `
// The air between: gold towards a low sun, blue away from it, thicker far off.
vec3 aired(vec3 c, vec3 p) {
  vec3 d = p - uEye.xyz;
  float l = length(d), far = l / uEye.w;
  if (far < 0.92) return c;
  float t = 1.0 - exp(-(far - 0.92) * 0.42);
  float low = 1.0 - smoothstep(0.15, 0.6, uSunDir.z);
  float to = pow(max(0.0, dot(d / l, uSunDir) * 0.5 + 0.5), 3.0);
  vec3 air = uSkyCol * 0.42 + uMist.rgb * 0.35 + uSunCol * (0.018 + 0.20 * to * low);
  return mix(c, air, t * mix(0.55, 0.85, low) * uOutside);
}
// The picture's tone: deep and a little blue in the shade, warm in the light.
// At dusk the ground and the trees keep some of the sky's last light, so that the ways between the lamps can be made out.
vec3 lastLight(vec3 a, vec3 n, float ao) { float dusk = uNow.x * uNow.x * uNow.x * (1.0 - uNow.x) * (1.0 - uNow.x); return a * uSkyCol * (dusk * 38.0 * ao * (n.z * 0.5 + 0.5)); }
vec3 film(vec3 c) {
  c = shown(c * 1.06);
  float g = dot(c, vec3(0.3, 0.59, 0.11));
  c = mix(vec3(g), c, 1.10);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.34);
  c += vec3(-0.010, 0.000, 0.022) * (1.0 - g) * (1.0 - g) * smoothstep(0.0, 0.12, g);
  return clamp(c * mix(vec3(1.0), vec3(1.05, 1.0, 0.92), smoothstep(0.25, 0.8, g)), 0.0, 1.0);
}
`;

/** Needs LIGHT_GLSL, SHADOW_GLSL, TILED and CLOUD_GLSL before it. */
export const DUSK_GLSL = /* glsl */ `
${FILM_GLSL}
uniform highp sampler2DArray uStuff;
uniform sampler2D uTouch;
uniform float uLamp; // how much lamps are lit
uniform vec4 uHours; // of each of HOURS (touch.ts): are they up?
uniform sampler2D uHoused;
const vec2 TILE[${TILE.length}] = vec2[${TILE.length}](${TILE.map(([a, b]) => `vec2(${f1(1 / a)}, ${f1(b)})`).join(', ')});
/** Of a house: is somebody up there? They light their lamps one by one, and go to bed one by one. */
float awake(float seed) {
  int k = int(seed * 255.0 + 0.5), h = (k * 7) % 15; // (hoursOf in touch.ts)
  return uHours[k > 250 || h < 3 ? 0 : 1 + h % 3];
}
const vec3 WARM = vec3(1.55, 0.72, 0.22);
// The light here of windows and lamps that are lit (0..1). t: uTouch here. Every sheet holds light only, never whose it is: what
// lies between two dots is then light too. (A number for the house, read between dots, went through all the other houses' numbers.)
float lamplight(vec4 t, vec2 uv) {
  if (uLamp <= 0.0) return 0.0;
  vec4 l = vec4(t.gb, texture(uHoused, uv).rg) * uHours;
  return max(max(l.x, l.y), max(l.z, l.w)) * uLamp;
}
// Sun with a softer edge than the land's own.
float softSun(vec3 p, vec3 n) {
  vec4 s = uSun * vec4(p + n * (0.016 + uShade * 1.4), 1.0);
  vec3 q = s.xyz * 0.5 + 0.5;
  if (any(lessThan(q.xy, vec2(0.0))) || any(greaterThan(q.xy, vec2(1.0)))) return 1.0;
  q.z -= 0.0005;
  float e = clamp(0.017 / uShade, 0.9, 1.9) / 2048.0;
  return (texture(uShadow, q + vec3(-e, -e * 0.4, 0.0)) + texture(uShadow, q + vec3(e * 0.4, -e, 0.0))
    + texture(uShadow, q + vec3(e, e * 0.4, 0.0)) + texture(uShadow, q + vec3(-e * 0.4, e, 0.0))) * 0.2 + texture(uShadow, q) * 0.2;
}
`;

/** Three ways to stand (uDrape): as one piece on the ground at its anchor, every point on the ground under it, or at a height of its own. */
export const things = (glsl: { GRID: string; RISEN: string }): string => /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec3 aN;
layout(location = 2) in vec4 aM; // stuff (and of a roof how near its chimney is), u, v, shade
layout(location = 3) in vec4 aI; // x, y, turned, size
layout(location = 4) in vec4 aJ; // height, skin, group, seed
layout(location = 5) in vec2 aK; // where the ground is asked how high it is
uniform mat4 uView;
uniform float uDrape;
uniform float uIndoors; // 1: in a house, 2: in the rock
uniform float uCasts; // 1: for the shadows
uniform vec2 uAloft; // up in a tree (aloft.ts): how far it is there; 1: only makes room for itself
${glsl.GRID}
${SIGHT_GLSL}
${glsl.RISEN}
out vec3 vP;
out vec3 vN;
out vec2 vUv;
out vec4 vAo; // shade, height over the ground, gloss, how near a chimney
flat out vec4 vBase; // colour, moss
flat out ivec3 vWhat; // stuff, layer, indoors
flat out vec3 vSeed;
flat out float vOwn; // a house's outside: how far it is open
invariant gl_Position;
${ROCK_GLSL}
const vec3 WALLS[${SKINS.length}] = vec3[${SKINS.length}](${SKINS.map((s) => v3(s.wall)).join(', ')});
const vec3 ROOFS[${SKINS.length}] = vec3[${SKINS.length}](${SKINS.map((s) => v3(s.roof)).join(', ')});
const vec3 CLOTHS[${SKINS.length}] = vec3[${SKINS.length}](${SKINS.map((s) => v3(s.cloth)).join(', ')});
const ivec2 OF[${SKINS.length}] = ivec2[${SKINS.length}](${SKINS.map((s) => `ivec2(${s.wallOf}, ${s.roofOf})`).join(', ')});
const float MOSS[${SKINS.length}] = float[${SKINS.length}](${SKINS.map((s) => f1(s.moss)).join(', ')});
const vec4 STUFFS[${STUFFS.length}] = vec4[${STUFFS.length}](${STUFFS.map(([c, , g]) => `vec4(${v3(c)}, ${f1(g)})`).join(', ')});
const int LAYER[${STUFFS.length}] = int[${STUFFS.length}](${STUFFS.map(([, l]) => l).join(', ')});
const vec3 DOORS[6] = vec3[6](vec3(0.075, 0.150, 0.060), vec3(0.200, 0.055, 0.035), vec3(0.060, 0.100, 0.165), vec3(0.330, 0.215, 0.050), vec3(0.135, 0.080, 0.042), vec3(0.090, 0.055, 0.035));
const vec3 FLOORS[${SKINS.length}] = vec3[${SKINS.length}](${SKINS.map((s) => v3(s.wallOf === S.ASHLAR ? [0.17, 0.17, 0.18] : s.roofOf === S.SCALE ? [0.46, 0.45, 0.40] : s.wallOf === S.RUBBLE || s.wallOf === S.CLOTH ? [0.17, 0.155, 0.13] : [0.21, 0.125, 0.066])).join(', ')});
void main() {
  float c = cos(aI.z), s = sin(aI.z);
  vec3 q = aAt * vec3(aI.w, aI.w, aJ.x);
  vec3 p = vec3(aI.xy + vec2(c * q.x - s * q.y, s * q.x + c * q.y), q.z);
  vec3 m = aN / vec3(aI.w, aI.w, max(aJ.x, 1e-3));
  vN = normalize(vec3(c * m.x - s * m.y, s * m.x + c * m.y, m.z));
  vUv = aM.yz * aI.w;
  float up = risen(aI.xy);
  p.z *= up;
  // (What is in the rock comes up out of it: nothing shows on its lid while that still lies there.)
  if (uIndoors > 1.5) { float dug = dugOf(aJ.z); p.z = p.z * dug - 0.3 * (1.0 - smoothstep(0.35, 0.8, dug)); }
  // (What spans the water stands at a height of its own, aK, and slopes.)
  float foot = uDrape > 1.5 ? (aK.x + aK.y * aAt.x) * uLift : mix(groundOf(aK).r - 0.01, groundOf(p.xy).r, uDrape);
  p.z += foot;
  int k = int(aM.x + 0.5), skin = int(aJ.y + 0.5);
  // (What lies in a cave: its rock is the land's own, or of a colour of its own: deep.ts.)
  int deep = skin - ${DEEP};
  if (deep >= 0) skin = 0;
  bool hides = skin >= ${HIDES} || skin == ${SECRET};
  if (skin >= ${HIDES}) skin -= ${HIDES};
  float seed = aJ.w, s2 = fract(seed * 17.31), s3 = fract(seed * 41.7);
  vec4 st = STUFFS[k];
  vec3 col = st.rgb;
  int layer = LAYER[k];
  float moss = 0.0;
  if (k == ${M.WALL}) { col = WALLS[skin] * (0.84 + 0.32 * s2) * mix(vec3(1.0), vec3(1.06, 1.0, 0.86), s3); layer = OF[skin].x; moss = MOSS[skin] * 0.6; }
  else if (k == ${M.ROOF}) { col = ROOFS[skin] * (0.78 + 0.44 * s3) * mix(vec3(1.1, 0.98, 0.86), vec3(0.94, 1.0, 1.05), s2); layer = OF[skin].y; moss = MOSS[skin]; if (layer == ${S.THATCH}) st.a = 0.04; }
  else if (k == ${M.CLOTH}) col = CLOTHS[skin] * (0.7 + 0.6 * s2);
  else if (k == ${M.DOOR}) col = hides ? vec3(0.185, 0.080, 0.260) : OF[skin].y == ${S.SCALE} ? vec3(0.40, 0.255, 0.080) : OF[skin].x == ${S.ASHLAR} ? vec3(0.075, 0.075, 0.082) : DOORS[int(s2 * 5.99)];
  else if (k == ${M.FLOOR}) { col = FLOORS[skin] * (0.9 + 0.2 * s2); layer = OF[skin].y == ${S.SCALE} || OF[skin].x == ${S.ASHLAR} ? ${S.FLAG} : OF[skin].x == ${S.RUBBLE} || OF[skin].x == ${S.CLOTH} ? ${S.EARTH} : ${S.PLANK}; }
  else if (k == ${M.STONE} || k == ${M.TURF} || k == ${M.BLOCK} || k == ${M.FLAG} || k == ${M.ROCK}) moss = 0.5;
  else if (k == ${M.LEAF}) { if (uDrape > 1.5 && OF[skin].y == ${S.SCALE}) col = vec3(0.330, 0.205, 0.028); col *= 0.75 + 0.6 * s2; } // (a mallorn is golden)
  // Within, each people has its own wood and stone: the Elves' are pale, the Dwarves' dark and grey, the Orcs' black with soot.
  if (uIndoors > 0.5 && !hides) {
    bool elf = OF[skin].y == ${S.SCALE}, dwarf = OF[skin].x == ${S.ASHLAR}, orc = OF[skin].y == ${S.CLOTH} && OF[skin].x == ${S.PLANK};
    if (k == ${M.BEAM}) col = elf ? vec3(0.330, 0.300, 0.235) : dwarf ? vec3(0.082, 0.080, 0.086) : orc ? vec3(0.048, 0.036, 0.028) : col;
    else if (k == ${M.PLANK}) col = elf ? vec3(0.345, 0.275, 0.175) : dwarf ? vec3(0.135, 0.086, 0.052) : orc ? vec3(0.110, 0.078, 0.052) : col;
    else if (k == ${M.STONE}) { col = elf ? vec3(0.430, 0.420, 0.385) : dwarf ? vec3(0.130, 0.132, 0.145) : orc ? vec3(0.090, 0.084, 0.078) : col; moss = 0.0; }
    else if (k == ${M.FLOOR} && orc) col *= 0.55;
  }
  if (deep >= 0) {
    if (k == ${M.ROCK}) { col = deep == ${HUE.CRYSTAL} ? vec3(0.15, 0.42, 0.70) : deep == ${HUE.CAP} ? vec3(0.40, 0.26, 0.15) : deep == ${HUE.GLOW} ? vec3(0.40, 0.72, 0.34) : ROCK[min(deep, ROCK.length() - 1)] * (0.85 + 0.4 * s2); if (deep >= ${HUE.CRYSTAL}) st.a = 0.8; }
    moss = 0.0;
  }
  vBase = vec4(col, moss);
  // (The hill round an open hole is out of doors.)
  vWhat = ivec3(k, layer, (uIndoors > 0.5 || aJ.z < -0.5) && k != ${M.TURF} && k != ${M.BLOOM} ? (uIndoors > 1.5 ? 3 : abs(aJ.z) < 0.5 ? 2 : 1) : 0); // (2: a ruin has no roof; 3: the rock)
  vSeed = vec3(seed, s2, s3);
  vOwn = vWhat.z == 0 && aJ.z > 0.5 && uCasts < 0.5 ? openOf(aJ.z) : 0.0;
  vAo = vec4(aM.w, uDrape > 1.5 ? q.z + 0.4 : q.z, st.a, aM.x - float(k));
  // (Lit as if it stood there whole: it is still in its own shadow's place.)
  vP = p;
  p.z = stand(p, foot, aJ.z, aI.xy);
  if (uAloft.x < 1.0) { vec2 mid = floor(aI.xy) + 0.5; p = mix(vec3(mid, groundOf(mid).r), p, uAloft.x); } // (it grows out of the middle of its room)
  gl_Position = uView * vec4(p, 1.0);
  if (uAloft.y > 0.5) gl_Position.z = gl_Position.w * 0.99999;
  // (A house that is open is not drawn, and only then what is in it.)
  // (Nor does falling water throw a shadow: light goes through it.)
  if (!shown(aJ.z) || up <= 0.0 || (uCasts > 0.5 && k == ${M.FALL})) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

export const THINGS_FS = (glsl: { LIGHT: string; SHADOW: string; TILED: string; CLOUD: string; SEA: string; BEHIND: string; WEATHER: string }): string => /* glsl */ `#version 300 es
precision highp float;
uniform float uPx, uHouses;
uniform sampler2D uFar, uPaint;
uniform vec4 uGrid;
uniform float uLift;
${glsl.LIGHT}
${glsl.SHADOW}
${glsl.TILED}
${glsl.CLOUD}
${glsl.SEA}
${glsl.BEHIND}
${DUSK_GLSL}
${glsl.WEATHER}
in vec3 vP;
in vec3 vN;
in vec2 vUv;
in vec4 vAo;
flat in vec4 vBase;
flat in ivec3 vWhat;
flat in vec3 vSeed;
flat in float vOwn;
out vec4 o;
void main() {
  int k = vWhat.x;
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(uEye.xyz - vP);
  vec2 at = (vP.xy - uGrid.xy) / uGrid.zw;
  float near = smoothstep(16.0, 52.0, uPx);
  vec4 t = texture(uTouch, at);
  float low = exp(-max(0.0, vAo.y) * 5.0); // near the ground
  float ao = vAo.x;
  vec3 a = vBase.rgb, own = vec3(0.0);
  float gloss = vAo.z;
  vec4 big = tiled(vP.xy * 1.9 + vP.z * 1.3);

  if (k == ${M.WINDOW} || k == ${M.ROUND} || k == ${M.LAMP}) {
    float up = awake(vSeed.x);
    if (vWhat.z > 0 || k == ${M.LAMP}) up = max(up, smoothstep(0.1, 0.5, uLamp));
    float bars = 0.0;
    if (k == ${M.WINDOW}) {
      // Small panes in lead; the sky in them by day.
      vec2 q = abs(fract(vUv * vec2(2.0, 3.0)) - 0.5);
      bars = max(smoothstep(0.40, 0.46, q.x), smoothstep(0.40, 0.46, q.y));
      bars = max(bars, smoothstep(0.455, 0.475, abs(vUv.x - 0.5)));
    } else if (k == ${M.ROUND}) {
      vec2 q = abs(vUv - 0.5);
      bars = smoothstep(0.045, 0.025, min(q.x, q.y));
    }
    vec3 r = reflect(-v, normalize(n + vec3((big.rg - 0.5) * 0.25, 0.0)));
    float fres = 0.16 + 0.7 * pow(1.0 - max(0.0, dot(n, v)), 3.0);
    vec3 glass = a * 0.5 + (uSkyCol * (0.6 + 0.6 * clamp(r.z, 0.0, 1.0)) + uSunCol * 0.10) * fres;
    float odd = fract(sin(dot(floor(vP * 9.0), vec3(12.9, 78.2, 37.7))) * 437.5);
    // Warm within: brightest low down, where the hearth and the candles are.
    float heart = k == ${M.LAMP} ? 1.35 : mix(1.15, 0.6, clamp(length(vUv - vec2(0.5, 0.35)) * 1.5, 0.0, 1.0));
    vec3 fire = mix(vec3(2.9, 1.20, 0.30), vec3(3.3, 1.75, 0.62), heart - 0.4) * heart * (0.62 + 0.5 * odd);
    vec3 col = mix(glass, fire, up * (k == ${M.LAMP} ? 1.0 : mix(0.35, 1.0, step(0.22, odd))));
    col = mix(col, vec3(0.03, 0.022, 0.016) * (uSkyCol * 2.0 + uSunCol * 0.3 + up * 1.4), bars);
    own = vWhat.z == 3 ? col : mix(uMist.rgb * 0.16 + col * 0.06, col, vWhat.z > 0 ? uHouses : max(uOutside, min(1.0, vOwn * 4.0)));
    o.rgb = own;
  } else {
    vec2 tile = TILE[vWhat.y];
    vec4 m = texture(uStuff, vec3(vUv * tile.x + vSeed.yz, float(vWhat.y)));
    if (vWhat.y == ${S.LEAF} || vWhat.y == ${S.GRASS}) {
      // (What is round has no wall to lie along.)
      vec3 w = abs(n);
      vec2 u = w.z > 0.55 ? vP.xy : w.x > w.y ? vP.yz : vP.xz;
      m = texture(uStuff, vec3(u * tile.x, float(vWhat.y)));
    }
    // Along the wall and up it.
    vec3 T = abs(n.z) > 0.97 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(-n.y, n.x, 0.0));
    vec3 B = cross(n, T);
    vec3 flat_ = n;
    n = normalize(n + (T * (m.r - 0.5) + B * (m.g - 0.5)) * 1.7 * tile.y * near);
    a *= mix(1.0, 0.36 + 0.95 * m.b, tile.y * (0.35 + 0.65 * near)) * (0.80 + 0.40 * m.a);
    a *= 0.84 + 0.32 * big.b;
    if (k == ${M.BLOOM}) {
      // Small round heads among the leaves, one colour a plant; from afar their mean.
      vec3 w = abs(n);
      vec2 u = (w.z > 0.5 ? vP.xy : w.x > w.y ? vP.yz : vP.xz) * 62.0;
      vec2 cell = floor(u);
      float h = fract(sin(dot(cell, vec2(12.99, 78.23))) * 437.5);
      float r = length(fract(u) - 0.5 - 0.22 * (vec2(h, fract(h * 17.0)) - 0.5));
      float px = fwidth(u.x) + fwidth(u.y);
      float head = mix(smoothstep(0.54, 0.38 - min(px, 0.3), r) * step(0.12, h), 0.55, smoothstep(0.5, 1.4, px));
      float c = fract(sin(dot(floor(vP.xy * 23.0), vec2(39.35, 11.13))) * 917.3);
      vec3 petal = c < 0.3 ? vec3(0.50, 0.14, 0.13) : c < 0.55 ? vec3(0.50, 0.40, 0.16) : c < 0.8 ? vec3(0.44, 0.27, 0.46) : vec3(0.52, 0.49, 0.42);
      a = mix(a, petal * (0.78 + 0.35 * fract(h * 7.0)) * mix(0.72, 1.0, smoothstep(0.0, 0.16, r)), head);
    }
    if (k == ${M.FALL}) n = flat_;
    if (k == ${M.TURF}) a = mix(a, vec3(0.165, 0.150, 0.055), 0.34 * smoothstep(0.45, 0.8, big.a)) * (0.75 + 0.5 * m.b);
    if (k == ${M.CLOTH} && vWhat.z > 0) { float w = fract(sin(dot(floor(vP.xy), vec2(12.99, 78.23))) * 437.5); a *= 1.3 * (w < 0.25 ? vec3(1.0, 0.42, 0.30) : w < 0.5 ? vec3(0.42, 0.58, 0.75) : w < 0.75 ? vec3(0.50, 0.75, 0.42) : vec3(1.0)); }
    if (k == ${M.PAGES}) { float b = floor(vUv.x * 55.0); float h = fract(sin(b * 91.7) * 437.5); a = mix(vec3(0.20, 0.06, 0.04), h < 0.5 ? vec3(0.08, 0.13, 0.09) : vec3(0.26, 0.17, 0.07), step(0.3, h)) * (0.35 + 0.65 * step(0.16, fract(vUv.x * 55.0))); }
    // Rain and years: darker at the foot and under the eaves, green where it stays wet.
    if (vWhat.z == 0) {
      a *= mix(vec3(0.62, 0.60, 0.55), vec3(1.0), smoothstep(-0.02, 0.13, vAo.y + (big.b - 0.5) * 0.08));
      float green = vBase.a * smoothstep(0.50, 0.70, big.b * 0.55 + big.a * 0.25 + 0.16 * flat_.y + 0.12 * (1.0 - m.b) + 0.14 * (1.0 - ao));
      a = mix(a, mix(vec3(0.060, 0.088, 0.024), vec3(0.120, 0.130, 0.040), m.b), green * 0.85);
    }
    if (k == ${M.PALE} || k == ${M.WALL}) a *= mix(vec3(0.80, 0.76, 0.70), vec3(1.0), ao);

    float out_ = vWhat.z == 1 || vWhat.z == 3 ? 0.0 : 1.0;
    float wet = uWeather.x * (1.0 - uWeather.y) * out_;
    a = soaked(a, 0.85 * out_);
    float grain = big.b * 0.5 + m.b * 0.3 + 0.2;
    bool roof = k == ${M.ROOF} || k == ${M.TURF} || k == ${M.HAY} || k == ${M.CLOTH};
    a = roof ? whiteRoof(a, flat_, grain, vAo.w * 2.5, 0.95 * out_) : whitened(a, flat_, grain, 0.95 * out_);
    gloss = clamp(gloss + wet * 0.7, 0.0, 1.0);
    float sh = softSun(vP, flat_) * cloudy(vP.xy);
    float open = ao * (1.0 - 0.55 * t.r * low * (1.0 - abs(flat_.z)));
    vec3 col = lit(a, n, vP, sh * mix(0.7, 1.0, ao), open * open * 0.4 + open * 0.6);
    if (out_ > 0.0) col += flashed(a, n, vP) * mix(0.5, 1.0, ao);
    // Light that comes up again from sunny ground, on walls.
    col += a * uSunCol * vec3(0.115, 0.098, 0.066) * (1.0 - abs(flat_.z)) * low * (1.0 - t.r * 0.7) * max(0.0, uSunDir.z + 0.15) * cloudy(vP.xy);
    if (k == ${M.LEAF} || k == ${M.BLOOM}) col += a * uSunCol * vec3(0.55, 0.62, 0.22) * max(0.0, dot(-v, uSunDir) * 0.5 + 0.5) * sh * (0.4 + 0.6 * m.b);
    // A sheen: slate, wet stone, gilding.
    float sheen = pow(max(0.0, dot(n, normalize(uSunDir + v))), 34.0) * gloss;
    col += uSunCol * sheen * 0.42 * sh + uSkyCol * gloss * 0.22 * pow(1.0 - max(0.0, dot(n, v)), 3.0) * open;
    if (k == ${M.GOLD} || k == ${M.STEEL}) col += a * (uSunCol * 0.5 * pow(max(0.0, dot(reflect(-v, n), uSunDir)), 6.0) * sh + uSkyCol * 0.5);
    // The light that falls out of the houses beside.
    float up = lamplight(t, at) * exp(-max(0.0, vAo.y) * (k == ${M.TURF} ? 11.0 : 3.2));
    col += a * WARM * up * 2.4;
    if (vWhat.z == 3) {
      // In the rock: the same cold gleam that lies on its walls, and the lantern.
      col = a * (vec3(0.46, 0.50, 0.60) * (0.35 + 0.65 * max(0.0, dot(n, normalize(vec3(-0.35, 0.4, 0.8))))) + lantern(vP, n)) * ao;
      if (k == ${M.GOLD} || k == ${M.STEEL}) col += a * lantern(vP, n) * pow(max(0.0, dot(reflect(-v, n), normalize(uLantern.xyz + vec3(0.0, 0.0, 0.55) - vP))), 8.0) * 2.0;
    } else if (vWhat.z > 0) {
      // In a house: some light that is everywhere, or a room without a fire could not be read; and what the hearth and the candles throw. (The light in the windows falls out, not in.)
      float hearth = t.g;
      vec3 sky = col;
      col = (col - a * WARM * up * 1.8 * uLamp) * 0.62 + a * WARM * ((0.34 + 0.20 * uLamp) * open + hearth * (1.5 + 0.5 * uLamp));
      // (By night nothing is as bright as the fire: pale stone near it is held.)
      // (A ruin has no roof: the day comes in, and snow there is as white as beside it.)
      if (vWhat.z == 2) col = mix(sky, col, 0.3 + 0.4 * uNow.x);
      float bright = max(dot(col, vec3(0.3, 0.6, 0.1)), 1e-3), over = max(0.0, bright - 0.26);
      col *= mix(1.0, (bright - over + over / (1.0 + 2.0 * over)) / bright, uLamp);
    }
    if (k == ${M.EMBER}) {
      float g = 0.6 + 0.4 * m.b;
      col = mix(vec3(0.6, 0.10, 0.02), vec3(3.4, 1.35, 0.30), smoothstep(0.45, 0.8, m.b * 0.6 + big.b * 0.5)) * g;
    }
    // (Hot and yellow where one looks into it, red along its edge.)
    if (k == ${M.FLAME}) col = mix(vec3(1.35, 0.27, 0.03), vec3(2.9, 1.55, 0.34), smoothstep(0.35, 0.95, abs(dot(flat_, v)) + (big.b - 0.5) * 0.3) * mix(1.0, 0.55, smoothstep(0.045, 0.125, vAo.y)));
    if (k == ${M.FALL}) {
      // The river's own water, clear over the lip; then it breaks into threads that run down (vUv: along it and down it from the lip),
      // thick in one place and thin in another, and never for long the same. (Far down between them the air is full of it.)
      float t = uNow.w, down = vUv.y, u = vUv.x + vSeed.x;
      float thick = tiled(vec2(u * 0.83 + t * 0.011, t * 0.017)).b;
      float s = tiled(vec2(u * 2.3, down * 0.8 - t * 0.17)).b;
      s = s * 0.5 + 0.5 * tiled(vec2(u * 6.7 + s * 0.3, down * 1.3 - t * 0.33)).a;
      float broken = smoothstep(-0.03, 0.15, down + (thick - 0.5) * 0.14);
      float white = smoothstep(0.50, 0.66, s + 0.55 * (thick - 0.5) + 0.22 * broken - 0.14) * smoothstep(0.0, 0.45, broken);
      vec3 wn = normalize(vec3(flat_.xy * 0.5 * broken + (big.rg - 0.5) * 0.25, 1.0));
      float fres = 0.05 + 0.75 * pow(1.0 - max(0.0, dot(wn, v)), 4.0);
      vec4 river = textureLod(uPaint, at, 1.0);
      vec3 deep = mix(vec3(0.022, 0.050, 0.074), river.rgb * river.rgb, smoothstep(0.7, 0.95, river.a)) * mix(vec3(1.0), vec3(0.62, 0.74, 0.86), smoothstep(0.15, 0.85, texture(uFar, at).g)) * (1.0 + 0.35 * broken);
      col = mix(deep * (uSkyCol * 1.15 + uSunCol * (0.22 + 0.3 * sh) + lantern(vP, wn)), mix(uMist.rgb * 1.1, uSkyCol * 0.95, 0.8), fres);
      col = mix(col, ((uSkyCol * 1.15 + uSunCol * 0.32 * sh) * 0.56 + lantern(vP, n) * 0.35 + WARM * up * 0.6) * (0.50 + 0.95 * s), max(white * 0.88, 0.46 * smoothstep(0.12, 0.30, down)));
      col += flashed(vec3(0.16, 0.19, 0.24), wn, vP);
    }
    // (The house that opens or closes is not dim like the rest: its roof takes on the light within as it sinks, or it is a dark lid over it.)
    if (vOwn > 0.0) col = mix(col, vec3(0.40, 0.21, 0.085) * (0.75 + 0.5 * m.b) * (1.0 - 0.3 * uLamp), 0.65 * smoothstep(0.0, 0.7, vOwn));
    if (vWhat.z != 3) col = mix(uMist.rgb * 0.16 + col * 0.06, col, vWhat.z > 0 ? uHouses : max(uOutside, min(1.0, vOwn * 4.0)));
    o.rgb = col;
  }
  float far = texture(uFar, at).r * 32.0;
  o.rgb *= mix(1.0, 0.8, smoothstep(0.0, 1.4, far));
  float gone = 0.0;
  if (far > 6.0) { float drift = tiled(vP.xy * 0.021 + uNow.w * 0.0011).b * 0.65 + tiled(vP.xy * 0.063 - uNow.w * 0.0017).b * 0.35; gone = smoothstep(8.0, 17.0, far + (drift - 0.5) * 6.0) * (1.0 - smoothstep(1.1, 2.8, vP.z / uLift + (drift - 0.5) * 1.2)); }
  gone = max(gone, unseen(vP.xy));
  vec3 c = misty(aired(inValley(o.rgb, vP), vP), vP, 0.0);
  if (gone > 0.0) c = mix(c, behind(vP, 0.95 * uLift), gone);
  o = vec4(veiled(film(c)), 1.0);
}`;

/** A halo round every lit window and lamp, and the light in the air before it. */
export const GLOW_VS = (glsl: { GRID: string }): string => /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aAt;  // the window's middle
layout(location = 1) in vec4 aC;   // corner, its way out
layout(location = 2) in float aS;  // how large
layout(location = 3) in vec4 aI;
layout(location = 4) in vec4 aJ;
layout(location = 5) in vec2 aK;
uniform mat4 uView;
uniform float uDrape;
uniform vec3 uRight, uTop, uEyeAt;
${glsl.GRID}
${SIGHT_GLSL}
out vec2 vC;
out vec3 vP;
flat out vec2 vS;
void main() {
  float c = cos(aI.z), s = sin(aI.z);
  vec3 q = aAt * vec3(aI.w, aI.w, aJ.x);
  vec3 p = vec3(aI.xy + vec2(c * q.x - s * q.y, s * q.x + c * q.y), q.z);
  vec2 out_ = vec2(c * aC.z - s * aC.w, s * aC.z + c * aC.w);
  float foot = uDrape > 1.5 ? (aK.x + aK.y * aAt.x) * uLift : mix(groundOf(aK).r - 0.01, groundOf(p.xy).r, uDrape), low = 1.0;
  p.z += foot;
  float z = stand(p, foot, aJ.z, aI.xy);
  low -= smoothstep(0.02, 0.12, p.z - z);
  p.z = z;
  vec3 d = normalize(uEyeAt - p);
  // (Seen from behind there is none.)
  float facing = smoothstep(-0.05, 0.35, dot(normalize(vec3(out_, 0.25)), d));
  p += d * 0.05 + vec3(out_ * 0.02, 0.0);
  float size = (0.10 + aS * 1.5) * aI.w;
  p += (uRight * aC.x + uTop * aC.y) * size;
  vC = aC.xy;
  vP = p;
  vS = vec2(aJ.w, low * facing * min(1.0, aS * 9.0));
  gl_Position = uView * vec4(p, 1.0);
  if (vS.y <= 0.0 || !shown(aJ.z)) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
export const GLOW_FS = (glsl: { LIGHT: string }): string => /* glsl */ `#version 300 es
precision highp float;
${glsl.LIGHT}
uniform float uLamp, uAll;
uniform vec4 uHours;
in vec2 vC;
in vec3 vP;
flat in vec2 vS;
out vec4 o;
${DUSK_GLSL.slice(DUSK_GLSL.indexOf('float awake'), DUSK_GLSL.indexOf('const vec3 WARM'))}
void main() {
  float r = dot(vC, vC);
  if (r > 1.0) discard;
  float g = (1.0 - r) * (1.0 - r);
  float much = (g * g * 0.42 + g * 0.13) * vS.y * max(uAll, awake(vS.x)) * uLamp * uOutside * (1.0 - unseen(vP.xy)) * (1.0 + 0.6 * uNow.y);
  vec3 c = vec3(1.25, 0.60, 0.19) * much;
  o = vec4(c / (1.0 + c * 0.6), 0.0);
}`;
