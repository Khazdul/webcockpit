// The landscape: Middle-earth as a land one looks down on. Its ground is
// painted once (bake.ts); trees, houses and walls stand on it (grow.ts,
// shapes.ts); the sun, the water, the mist and the player's lantern are made
// at each frame.

import { groundless } from './rift';
import { UNSEEN_GLSL, setFog } from '../../fog/unseen';
import { type GL, type Layout, Mesh, Program, texture } from '../gl';
import { LIGHT_GLSL, setLight } from '../light';
import { HANDS } from '../labels';
import { type Frame, type Look, type MakeStyle, type Style, type StyleHost, gridOf, sheet } from '../style';
import { PLACES as OWN_MAPS, placeOf } from '../areas';
import { byGate } from '../gates';
import { type Way, stairsOf } from '../stairs';
import { T, type World, heightAt, inRock } from '../world';
import { type Shelf, kept } from '../kept';
import { type Slow, part, some } from '../slow';
import { Baked, cellsOf, painters, piecesOf } from './bake';
import { PIER_UP, SHIP_UP, deckAt, stageAt } from './crossing';
import { CHUNK, EACH, Grown, MASS_GLSL, type GrownKept, KINDS, type Kind } from './grow';
import { GRID_GLSL, setGrid } from './grid';
import { HALL_GLSL } from './hall';
import { DIMMED_GLSL, DIM_VS } from './dim';
import { Ink, edgesSlowly } from './ink';
import { Clearings, LAY_VS, OPENS_FS, RAGGED_FS, WAYS_GLSL, waysOf } from './clearing';
import { EVEN, FLOOR_GLSL, KIND, ROCKS, ROCK_GLSL, UNDER_GLSL } from './rock';
import { type Shapes, shapes } from './shapes';
import { nearWoods, woodShapes } from './woods';
import { type Level, levelAt } from '../levels';
import { GREY_AT, GREY_GLSL, greyNow, setGrey } from './grey';
import { LINE_GLSL, setLines } from './line';
import { CLOUD_GLSL, Life } from './live';
import { GUST_GLSL, SWAY_GLSL, Wind } from './wind';
import { Grass } from './grass';
import { LEAVES_OF, type LeafOf, SPRAY, sprayOf } from './sprays';
import { Blocks, type Draw, FULL, PATCH, PLAIN, type Parts, STEPS, type Rank, type Seen, type Steps, type Trio, joined, partsOf, shareAt, turnedOut } from './rank';
import { Connections } from '../connections';
import { OtherLayer } from './layer';
import { Gates } from './gates';
import { StairThings } from './stairs';
import { type Box, SHADOW_GLSL, Sun, casts } from './sun';
import { Dusk, FINE_SHADE, type Housed, Houses, type View } from './dusk';
import { Caves } from './dusk/ground';
import { DUSK_GLSL, FILM_GLSL } from './dusk/glsl';
import { DUG_GLSL, SIGHT_GLSL } from './dusk/sight';
import { DUSK_PAINT, dusted } from './dusk/paint';
import { bodyOf, DEEP, nearTrees, onHeart } from './dusk/trees';
import { aloftAt, floorAt } from './dusk/aloft';
import { GLINT_GLSL, GLITTER_GLSL, LandWeather, NIGHT_WATER_GLSL, VEIL_GLSL, WEATHER_GLSL } from './weather';
import { Damp, only } from './weather/glsl';

/** The ground's sheets: so many squares a patch each way. */
const SQUARES = [16, 8, 4] as const;
const sheetMesh = (gl: GL, n: number, of: number): Mesh => {
  const s = sheet(n);
  return new Mesh(gl, [[0, 2]], s.data.map((v) => v * of), s.index, [[1, 2]]);
};
const TILED = /* glsl */ `
uniform sampler2D uNoise; // slopes of a noise (rg), the noise, another
vec4 tiled(vec2 p) { return texture(uNoise, p); }
`;
const GRID = /* glsl */ `
uniform highp sampler2D uGround;
uniform vec4 uGrid;
uniform float uLift; // the land stands up so many times from afar
vec4 groundOf(vec2 p) { return texture(uGround, (p - uGrid.xy) / uGrid.zw) * vec4(vec3(uLift), 1.0); }
`;

/** The sea of mist over what nobody has mapped, seen from above: its colour, and how high it is there (0..1). */
const SEA = /* glsl */ `
float puff;
vec3 seaAt(vec3 p) {
  float t = uNow.w;
  vec4 a = tiled(mat2(0.0062, 0.0024, -0.0024, 0.0062) * p.xy + t * 0.0008), b = tiled(mat2(0.017, -0.0095, 0.0095, 0.017) * p.xy - t * 0.0014);
  vec4 c = tiled(mat2(0.041, 0.029, -0.029, 0.041) * p.xy + t * 0.0020);
  puff = smoothstep(0.12, 0.88, a.b * 0.58 + b.b * 0.29 + c.b * 0.13);
  vec2 slope = (a.rg - 0.5) * 0.75 + (b.rg - 0.5) * 0.34 + (c.rg - 0.5) * 0.12;
  float sun = max(0.0, dot(normalize(vec3(slope * 1.3, 1.0)), uSunDir));
  vec3 col = uMist.rgb * mix(0.62, 0.98, puff) + uSkyCol * 0.07 * puff + uSunCol * 0.075 * sun * sqrt(sun) * (0.4 + puff);
  return mix(col, uMist.rgb, 1.0 - exp(-max(0.0, length(p - uEye.xyz) / uEye.w - 1.0) * 0.6));
}
`;

/** `seaAt` for what stands up into it and dissolves: the mist that is seen behind, along the line of sight. */
const BEHIND = /* glsl */ `
vec3 behind(vec3 p, float high) {
  float t = (high - uEye.z) / min(p.z - uEye.z, -0.01);
  // (In a cave and in a house it is as dim as all that is outside: no bright day lies round one there.)
  return seaAt(uEye.xyz + (p - uEye.xyz) * clamp(t, 0.3, 3.0)) * mix(0.07, 1.0, uOutside);
}
`;
/** Fog of war: what stands where nobody has been is not there; where it thins what stands comes up out of it. */
const RISEN = /* glsl */ `
${UNSEEN_GLSL}
float risen(vec2 p) { return 1.0 - smoothstep(0.04, 0.30, unseen(p)); }
`;

const LAND_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aAt;
layout(location = 1) in vec2 aChunk;
uniform mat4 uView;
${GRID}
out vec3 vP;
void main() {
  vec2 p = aChunk + aAt * ${PATCH}.0;
  vP = vec3(p, groundOf(p).r);
  gl_Position = uView * vec4(vP, 1.0);
}`;

const thingVs = (how: 'stand' | 'drape', rough: boolean): string => /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec3 aN;
layout(location = 2) in float aPart;
layout(location = 3) in vec4 aI; // x, y, turned, size x
layout(location = 4) in vec4 aJ; // size y, size z, tone, group
uniform mat4 uView;
uniform vec4 uHow; // the group that is open, size, seconds, how much it sways
uniform vec2 uYou;
${how === 'stand' ? 'uniform float uCave;' : ''}
${how === 'stand' ? 'uniform sampler2D uPaint; // (no tree in the water)\n' : ''}${how === 'stand' ? GUST_GLSL + SWAY_GLSL : ''}
uniform vec4 uCards; // its cards of leaves: the first one's corner, 1 / how many corners, how far along they are, 1 / how long each takes (Things.grow)
uniform float uFull; // how much of a crown's heart is as large as the whole crown (dusk/trees.ts)
${GRID}
${how === 'stand' ? SIGHT_GLSL + LAY_VS : 'out vec2 vLay;\nflat out float vAsk;' + DUG_GLSL}
uniform sampler2D uFar;
${GREY_AT}
${DIM_VS}
${MASS_GLSL}
uniform vec3 uSunDir;
${RISEN}
out vec3 vP;
out vec3 vN;
out float vHigh;
flat out float vGrey;
flat out vec2 vPart;
flat out vec4 vSeed;
flat out float vDug; // how far its cave is open
flat out float vOut; // and how much of that is only for who looks down on it from outside
flat out vec2 vMass; // how lit the side of the wood is that it stands on (-1..1), and its group's leaves (grow.ts massOf)
flat out vec2 vDim; // the dark of the room it stands in (dim.ts)
out vec3 vLeaf; // on a card of leaves or needles: where, and which
invariant gl_Position; // (drawn twice near by: FIRST_FS)
void main() {

  // Low where the character stands: nobody is lost in the wood.
  float by = ${how === 'stand' ? 'abs(aJ.w) > 0.5 ? 1.0 : min(bowed(aI.xy, groundOf(aI.xy).r, aJ.y * uHow.y, uYou), mix(0.62, 1.0, smoothstep(0.35, 1.1, distance(aI.xy, uYou))))' : '1.0'};
  float dug = ${how === 'drape' ? 'dugOf(aJ.w)' : '0.0'};
  vOut = ${how === 'drape' ? 'abs(aJ.w) > 0.5 ? max(uAjar - dug, 0.0) : 0.0' : '0.0'};
  dug += vOut;
  vDug = dug;
  float up = risen(aI.xy);
  vec3 at = aAt${how === 'stand' ? ` + (aPart == 1.0 ? aN * (${DEEP} * uFull) : vec3(0.0))` : ''};
  vec3 q = at * vec3(aI.w, aJ.xy) * uHow.y * by;
  q.z *= up;
  float c = cos(aI.z), s = sin(aI.z);
  vec2 r = vec2(c * q.x - s * q.y, s * q.x + c * q.y);
  vec3 m = aN / max(vec3(aI.w, aJ.xy), vec3(1e-3));
  vN = normalize(vec3(c * m.x - s * m.y, s * m.x + c * m.y, m.z));
  vHigh = aAt.z;
  float card = step(99.0, aPart) + step(399.0, aPart) + step(699.0, aPart), on = aPart - (card > 2.5 ? 700.0 : card > 1.5 ? 400.0 : 100.0);
  // (Which card it is, and in what is left of that number how far out its leaves are.)
  vLeaf = vec3(mod(on, 2.0), floor(on * 0.5 + 0.01), card + 0.45 * step(0.5, card) * clamp((uCards.z - (float(gl_VertexID) - uCards.x) * uCards.y) * uCards.w, 0.0, 1.0));
  vPart = vec2(card > 0.5 ? 1.0 : aPart, floor(aJ.z + 0.001));
  // (All of a thing by where it stands: no tree is half grey.)
  vGrey = uGrey > 0.0 ? greyAt(textureLod(uFar, (aI.xy - uGrid.xy) / uGrid.zw, 0.0).r * 32.0) : 0.0;
  vec3 mass = massOf(aJ.w);
  vMass = vec2(clamp(dot(mass.xy, uSunDir.xy) / max(length(uSunDir.xy), 0.3), -1.0, 1.0), mass.z);
  vDim = dimHere(aI.xy);
  vDim.x *= 1.0 - unseen(aI.xy); // (what nobody has seen tells nothing)
${how === 'stand' ? `  // (Nor does a tree of the land above stand in the rock that one is in: dusk/ground.ts, massif.)
  if (uCave > 0.99 && textureLod(uFar, (aI.xy - uGrid.xy) / uGrid.zw, 0.0).r * 32.0 > 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
` : ''}  vSeed = vec4(fract(aJ.z), fract(aI.xy * 7.31), fract(sin(floor((float(gl_VertexID) - uCards.x) / 6.0) * 12.9898) * 437.585)); // (w: each card its own)
  vec3 p = vec3(aI.xy + r, q.z);
  ${rough ? /* glsl */ `
  // Rock: broken by where it is, so that the pieces meet.
  vec3 w = vec3(p.xy, q.z) * vec3(5.3, 5.3, 9.0);
  vec2 j = vec2(sin(w.x * 1.7 + w.y * 2.3 + w.z), sin(w.y * 1.9 - w.x * 2.7 + w.z * 1.3)) * 0.5 + vec2(sin(w.x * 4.1 - w.y * 3.3), sin(w.x * 3.7 + w.y * 4.3)) * 0.3;
  // (A hall's are straight when one is in it, and rock like the rest from outside; its pillars show only then.)
  // (+ HOT in the light of lava.)
  float tone_ = mod(aJ.z, ${ROCKS.HOT}.0);
  float dressed = (tone_ >= ${ROCKS.HEWN}.0 || tone_ > 19.5 && tone_ < ${ROCKS.ROUGH}.0 ? 1.0 : 0.0) * dug;
  // (A cave that was cut or laid has even walls.)
  float even = tone_ >= ${ROCKS.ROUGH}.0 && (${EVEN} >> (int(tone_) & 31) & 1) == 1 ? 0.4 : 0.45;
  // (Low: one looks down into it. Dressed walls are higher.)
  p.z *= mix(0.62, 0.78, step(0.5, dressed));
  // (A bank of rock: how far out from the room; the farther the more broken.)
  float outer = 0.0;
  if (aJ.x > 0.2 && dressed == 0.0) {
    // (Round the corners of its room, so that two that meet there are one.)
    vec2 out_ = vec2(-s, c), mid = floor(aI.xy - out_ * 0.6) + 0.5;
    vec2 from_ = max(abs(p.xy - mid) - (dot(aI.xy - mid, out_) - 0.5 * aJ.x), 0.0) * sign(p.xy - mid);
    outer = clamp(length(from_) / aJ.x, 0.0, 1.15);
    // (No rope of stones: here a great shoulder of rock, there hardly more than a kerb.)
    float bulk = 0.5 + 0.5 * sin(p.x * 1.9 + 1.7 * sin(p.y * 1.1 + 0.6)) * sin(p.y * 2.1 + 1.5 * sin(p.x * 1.3 + 2.0));
    p.z = min(p.z, 0.62 * aJ.y * mix(0.80, 1.34, bulk) * (1.02 - 1.35 * smoothstep(mix(0.24, 0.52, bulk), 1.12, outer)));
    p.xy += from_ * mix(-0.22, 0.62, bulk) * smoothstep(0.25, 0.9, outer);
  }
  vLeaf = vec3(0.0, outer, 0.0);
  p.xy += j * (0.045 * (1.0 - dressed) * even + 0.075 * outer);
  p.z *= 1.0 + outer * (0.7 * sin(w.x * 1.3 + w.y * 0.9) * sin(w.y * 1.1 - w.x * 0.6));
  p.z *= dug;
  p.z -= 0.3 * (1.0 - dug); // (from outside there is no wall: the ground itself is the rock over it)
  p.z *= dressed + (1.0 - dug) * (1.0 - dressed) + dug * (1.0 - dressed) * (mix(0.92, 0.72, even) + even * 0.4 * (0.5 + 0.5 * sin(w.x * 2.3 + sin(w.y * 1.7) * 1.4) * sin(w.y * 2.1 + 1.0)) + 0.12 * sin(w.x * 6.0 + w.y * 5.0));` : ''}
  ${how === 'drape' && !rough ? 'p.z = aJ.w < -0.5 ? p.z * dug * 0.72 - 0.3 * (1.0 - dug) : p.z; // a door in the rock' : ''}
  ${how === 'drape' ? 'p.z += groundOf(p.xy).r;' : /* glsl */ `p.z += groundOf(aI.xy).r - 0.015;
  // No tree stands quite straight; the old ones lean.
  int of_ = int(vPart.y);
  if (abs(aJ.w) < 0.5) p.xy += (vec2(fract(aI.x * 7.31), fract(aI.y * 9.17)) - 0.5) * q.z * (of_ < 7 || of_ == 26 || of_ == 27 || of_ == 29 || of_ == 33 ? 0.17 : of_ == 28 || of_ == 30 ? 0.42 : 0.0);
  if (uHow.w > 0.0) p += swayed(aI.xy, aAt, aJ.y * uHow.y * by, of_, card > 0.5 || (aPart > 0.5 && aPart < 1.5), card > 0.5) * vec3(uHow.w, uHow.w, uHow.w * up);
  // It rides on the water, higher when it blows.
  if (aJ.w > 1e5) p.z += (0.7 + 1.4 * uGust.z + 0.6 * gust(aI.xy)) * (0.011 * sin(uGust.w * 1.7 + aI.x * 5.0) + (0.045 * sin(uGust.w * 1.2 + aI.y * 7.0) * aAt.y + 0.03 * sin(uGust.w * 1.5 + aI.x * 3.0) * aAt.x) * aI.w);
`}
  ${how === 'stand' ? 'vLay = abs(aJ.w) < 0.5 && aJ.z < 35.0 ? layOf(p, groundOf(aI.xy).r) : vec2(-9.0); // (reeds stand where they grow: in the marsh)\n  vAsk = askAt(vLay);' : 'vLay = vec2(-9.0);\n  vAsk = 0.0;'}
  vP = p;
  gl_Position = up <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : uView * vec4(p, 1.0);
}`;

/** The rock round a cave has neither leaves nor stems, and what else stands is no rock: each has a program half as long. */
const rocky = (glsl: string): string => glsl.replace('const bool ROCKY = false;', 'const bool ROCKY = true;').replace(OPENS, '');
/**
 * What stands, as it mostly is: no house open, no tree with its leaves yet, in fair weather or in the snow. The same picture from smaller programs:
 * what is asked of each corner and each dot otherwise is a number here. `leaves`: for the stems and hearts of trees with leaves.
 */
const quiet = (glsl: string, damp: Damp, leaves = false): string => only(damp, glsl)
  .replace('uniform vec4 uOpenBox;', 'const vec4 uOpenBox = vec4(0.0);')
  .replace(/^uniform float (uFull|uDark);/gm, leaves ? '$&' : 'const float $1 = 0.0;')
  .replace(/^out vec3 vLeaf;/m, 'vec3 vLeaf;').replace(/^in vec3 vLeaf;/m, 'const vec3 vLeaf = vec3(0.0);')
  .replace(/float card = [^;]*;/, 'const float card = 0.0; float on = 0.0;');

/**
 * The shape of a tuft of leaves or a bough of needles, cut out of its card; `leaf`: how light it is there. With FINE a card is a
 * spray of single leaves (sprays.ts): `cover` is how much of the dot they fill, `tilt` how they lie.
 */
const CUT = /* glsl */ `
  float tufts = 0.35 + 0.65 * min(1.0, fract(vLeaf.z) * 2.2223);
  if (FINE > 0 && vLeaf.z > 0.5 && vLeaf.z < 1.5) {
    vec4 l = texture(uSpray, vLeaf.xy);
    float dots = log2(max(max(fwidth(vLeaf.x), fwidth(vLeaf.y)) * ${SPRAY}.0, 1.0));
    // (From afar a dot is many leaves: as much of it stays as there was.)
    cover = clamp((l.a - mix(0.50, 0.30, min(1.0, dots * 0.22)) - 0.5 * (1.0 - tufts)) / max(fwidth(l.a), 0.02) + 0.5, 0.0, 1.0);
    leaf = l.b;
    tilt = l.rg * 2.0 - 1.0;
  } else if (vLeaf.z > 2.5) {
    // A web: spokes that are not quite even, threads that sag between them, torn here and there.
    vec2 q = vLeaf.xy * 2.0 - 1.0;
    float r = length(q), t = atan(q.y, q.x) * 2.2282 + 0.35 * sin(atan(q.y, q.x) * 3.0 + vSeed.x * 6.0), s = abs(fract(t) - 0.5) * 2.0;
    float ring = r * (1.0 + 0.16 * (1.0 - s * s)) * 7.0, w = 0.030 * tufts;
    float torn = step(0.93, fract(sin(floor(t) * 12.9 + floor(ring) * 78.2 + vSeed.x * 9.0) * 437.5));
    if (r > 0.97 || ((1.0 - s) * r * 0.45 > w && (abs(fract(ring) - 0.5) * 0.286 > w || ring > 6.0 || torn > 0.5))) discard;
  } else if (vLeaf.z > 1.5) {
    // Needles: twigs out to both sides, shorter towards the end.
    float x = abs(vLeaf.x - 0.5) * 2.0, y = vLeaf.y;
    float twig = abs(fract(y * 7.0 - x * 1.5 + vSeed.y) - 0.5) * 2.0;
    leaf = 1.0 - smoothstep(0.30, 0.95, twig) * 0.8;
    if (y > 0.35 + 0.65 * tufts || x > (1.05 - y) * (0.55 + 0.45 * twig) * smoothstep(-0.12, 0.25, y) || (twig > 0.86 && x > 0.12)) discard;
  } else if (vLeaf.z > 0.5) {
    vec4 l = texture(uStuff, vec3(vLeaf.xy * 0.36 + vSeed.yz * 3.0 + floor(vSeed.x * 5.0) * 0.21, 10.0));
    vec2 q = vLeaf.xy * 2.0 - 1.0;
    // (One that is seen from its edge is a flat dark streak, mostly over the far side of a crown: it is smaller the more it is so.)
    vec2 dx = dFdx(vLeaf.xy), dy = dFdy(vLeaf.xy);
    float faces = 2.0 * abs(dx.x * dy.y - dx.y * dy.x) / max(dot(dx, dx) + dot(dy, dy), 1e-12);
    if (l.b * 1.25 < 0.22 + dot(q, q) * 0.62 + 1.1 * (1.0 - tufts) + 1.1 * (1.0 - smoothstep(0.30, 0.95, faces))) discard;
    leaf = l.b;
  }`;
/** How deep the picture is where leaves are, and no colour: then each dot of them is coloured once, however many lie behind each other. */
const FIRST_FS = /* glsl */ `#version 300 es
precision highp float;
uniform highp sampler2DArray uStuff;
uniform sampler2D uSpray;
uniform vec4 uGrid;
${WAYS_GLSL}${OPENS_FS}
const int FINE = 0;
flat in vec4 vSeed;
in vec3 vLeaf;
out vec4 o;
void main() {
  float leaf = 1.0, cover = 1.0;
  vec2 tilt = vec2(0.0);
  ${CUT}
  // (Alpha to coverage: the edge of a leaf is as smooth as that of a wall.)
  if (cover <= 0.0 || opens()) discard;
  o = vec4(0.0, 0.0, 0.0, cover);
}`;

/** The same of crowns without loose leaves. */
const OPENED_FS = /* glsl */ `#version 300 es
precision highp float;
uniform vec4 uGrid;
uniform highp sampler2DArray uStuff;
uniform vec4 uEye;
uniform float uPx;
in vec3 vP;
in vec3 vN;
flat in vec2 vPart;
flat in vec4 vSeed;
${WAYS_GLSL}${OPENS_FS}${RAGGED_FS}
void main() { if (opens() || (vPart.x == 1.0 && ragged(normalize(vN), vP, vSeed.yz))) discard; }`;
/** What throws a shadow: where a crown is open for what is marked behind it, its shadow is too, or shadows would lie about that nothing throws. */
const SHADED_FS = /* glsl */ `#version 300 es
precision highp float;
uniform vec4 uGrid;
uniform highp sampler2DArray uStuff;
${WAYS_GLSL}${OPENS_FS}
void main() { if (opens()) discard; }`;
const OPENS = '  if (opens() || (vPart.x == 1.0 && uDark < 0.5 && ragged(normalize(vN), vP, vSeed.yz))) discard;\n';

/** The end of every shader of what stands: haze, valley mist, the sea of mist where the land ends, the film's tone, clouds between. */
const ENDED = /* glsl */ `
vec3 ended(vec3 col, vec3 p) {
  float far = texture(uFar, (p.xy - uGrid.xy) / uGrid.zw).r * 32.0;
  col *= mix(1.0, 0.72, smoothstep(0.0, 1.4, far));
  // (The sea of mist and its drift are five looks at a texture: only where there is some of it.)
  float gone = unseen(p.xy);
  if (far > 5.0) {
    float drift = tiled(p.xy * 0.021 + uNow.w * 0.0011).b * 0.65 + tiled(p.xy * 0.063 - uNow.w * 0.0017).b * 0.35;
    gone = max(gone, smoothstep(8.0, 17.0, far + (drift - 0.5) * 6.0) * (1.0 - smoothstep(1.1 + uBrim, 2.8 + uBrim, p.z / uLift + (drift - 0.5) * 1.2)));
  }
  col = misty(aired(inValley(col, p), p), p, 0.0);
  if (gone > 0.0) col = mix(col, behind(p, 0.95 * uLift), gone);
  return veiled(film(col));
}`;
const THING_FS = /* glsl */ `#version 300 es
precision highp float;
uniform float uPx;
uniform float uDark; // how dark that heart is
uniform highp sampler2DArray uStuff;
uniform sampler2D uSpray; // single leaves of its kind
const int FINE = 0; // levels.ts, crowns
const bool ROCKY = false; // it is the rock round a cave, and nothing else is (rocky)
uniform sampler2D uFar;
uniform vec4 uGrid;
${LIGHT_GLSL}
${SHADOW_GLSL}
${TILED}
${CLOUD_GLSL}
${SEA}
${BEHIND}
${FILM_GLSL}
uniform float uLift;
${WEATHER_GLSL}
in vec3 vP;
in vec3 vN;
in float vHigh;
flat in vec2 vPart;
flat in float vDug;
flat in float vOut;
flat in vec2 vDim;
flat in vec2 vMass;
flat in vec4 vSeed;
in vec3 vLeaf;
out vec4 o;
${ROCK_GLSL}
const vec3 TONE[36] = vec3[36](
  vec3(0.070, 0.105, 0.028), vec3(0.120, 0.120, 0.034), vec3(0.026, 0.060, 0.034), vec3(0.040, 0.070, 0.053), vec3(0.140, 0.150, 0.045),
  vec3(0.052, 0.072, 0.036), vec3(0.340, 0.208, 0.040), vec3(0.058, 0.088, 0.028), vec3(0.120, 0.070, 0.070), vec3(0.150, 0.142, 0.135), vec3(0.09),
  vec3(0.360, 0.300, 0.215), vec3(0.180, 0.118, 0.070), vec3(0.215, 0.200, 0.180), vec3(0.175, 0.165, 0.148), vec3(0.195, 0.185, 0.190), vec3(0.210, 0.180, 0.150),
  vec3(0.190, 0.105, 0.048), vec3(0.120, 0.070, 0.150), vec3(0.5),
  vec3(0.300, 0.290, 0.275), vec3(0.360, 0.345, 0.320), vec3(0.330, 0.225, 0.130),
  vec3(0.072, 0.102, 0.034), vec3(0.330, 0.185, 0.030), vec3(0.045, 0.120, 0.150),
  vec3(0.039, 0.060, 0.040), vec3(0.062, 0.073, 0.046), vec3(0.058, 0.071, 0.025), vec3(0.018, 0.052, 0.024), vec3(0.150, 0.142, 0.130), vec3(0.085, 0.066, 0.045),
  vec3(0.115, 0.160, 0.042), vec3(0.080, 0.112, 0.044), vec3(0.125, 0.132, 0.136), vec3(0.150, 0.158, 0.050));
${ENDED}
${DIMMED_GLSL}
${UNDER_GLSL}
const float CROWNED = 1.16; // crowns throw a deeper shade on each other than on the ground (sun.ts, DEPTH), where one reads
${LINE_GLSL}
${GREY_GLSL}
flat in float vGrey;
${WAYS_GLSL}${OPENS_FS}${RAGGED_FS}
void main() {
${OPENS}  int part = int(vPart.x + 0.5), tone = int(vPart.y + 0.5);
  bool hot = tone >= ${ROCKS.HOT};
  tone &= ${ROCKS.HOT - 1};
  vec3 n = normalize(vN);
  vec3 t = TONE[min(tone, 35)];
  float near = smoothstep(14.0, 50.0, uPx);
  float leaf = 1.0, cover = 1.0, tuft = 1.0;
  vec2 tilt = vec2(0.0);
  ${CUT}
  vec4 g = tiled(vP.xy * 2.3 + vP.z * 1.7), g2 = tiled(vP.xy * 7.0 + vP.zz * 5.0);
  vec3 a = t, shape = vec3(1.0);
  float ao = 1.0, thin = 0.0;
  // The rock round a cave or a hall (rock.ts): each land's own.
  bool rough = ROCKY && tone >= ${ROCKS.ROUGH} && tone < ${ROCKS.HEWN}, block = ROCKY && tone >= ${ROCKS.HEWN} && tone < ${ROCKS.PILLAR};
  int look = ROCKY && tone >= ${ROCKS.ROUGH} ? min(tone & 31, ROCK.length() - 1) : 0;
  if (ROCKY && tone >= ${ROCKS.ROUGH}) a = ROCK[look];
  bool hewn = ROCKY && (tone == 20 || tone == 22 || tone >= ${ROCKS.HEWN});
  const bool roofed = ROCKY;
  if (hewn && tone != 22) a = mix(vec3(dot(a, vec3(0.3, 0.59, 0.11))), a, 0.8) * (tone < ${ROCKS.PILLAR} ? 1.35 : 1.6);
  if (part == 1) {
    // Leaves: lumps of light and shade, warmer in some trees, darker below.
    // (From afar: a tree is less by itself, and more of its side of the wood. Each its own shade there, a wood was a heap of pebbles.)
    float close = smoothstep(50.0, 120.0, uPx);
    a *= mix(mix(0.72, 1.30, vSeed.x), mix(0.58, 1.44, vSeed.x), close);
    // The wood is seen as masses first: the sides of its swells that are turned to the light are warm, the others lie in a cool shade; then its groups, each of its own green.
    shape = mix(vec3(1.0), vMass.x > 0.0 ? mix(vec3(1.90, 1.62, 1.08), vec3(1.62, 1.44, 1.06), close) : mix(vec3(0.38, 0.52, 0.74), vec3(0.46, 0.60, 0.80), close), min(1.0, abs(vMass.x) * mix(1.9, 1.0, close)));
    // (1: an orchard's, with apples in it.)
    bool fruit = vMass.y > 0.995;
    if (!fruit) a *= mix(vec3(1.0), vMass.y > 0.0 ? vec3(1.36, 1.10, 0.66) : tone == 6 ? vec3(0.62, 0.92, 1.50) : vec3(0.72, 0.98, 1.24), abs(vMass.y) * mix(0.55, 1.0, close) * (tone == 6 || tone == 24 ? 0.55 : tone == 7 || tone == 8 ? 0.35 : 0.85));
    a = mix(a, a * vec3(1.45, 1.05, 0.7), smoothstep(0.7, 1.0, vSeed.y) * (tone == 26 || tone == 27 ? 0.25 : tone == 28 ? 0.5 : tone == 29 ? 0.0 : 1.0) * mix(0.35, 1.0, close));
    // (And near by each crown is a ball in that light: warm where it is turned to it, cool and deep on its other side, whatever the hour's own light leaves of that.)
    shape *= mix(mix(vec3(0.80, 0.85, 0.92), vec3(0.48, 0.58, 0.74), close), vec3(1.14, 1.09, 0.99), smoothstep(-0.30, 0.80, dot(n, normalize(vec3(uSunDir.xy * 1.5, 0.25 + 0.45 * max(uSunDir.z, 0.0))))));
    a *= shape;
    // (No tuft is quite its neighbour's green.)
    if (FINE == 0 && vLeaf.z > 0.5) a *= mix(vec3(0.74, 0.84, 0.96), vec3(1.20, 1.12, 0.90), vSeed.w);
    tuft = leaf;
    if (vLeaf.z < 0.5) {
      // A crown without its tufts: the same leaves lie on it, light where they stand out and dark between.
      vec3 w = abs(n);
      vec2 u = w.z > 0.5 ? vP.xy : w.x > w.y ? vP.yz : vP.xz;
      float fine = smoothstep(34.0, 78.0, uPx);
      // (From so far off that single leaves are not seen one look at the tufts is enough.)
      vec4 l2 = texture(uStuff, vec3(u.yx * 1.4 + vSeed.zy * 3.0, 10.0)), l = fine > 0.0 ? texture(uStuff, vec3(u * 2.6 + vSeed.yz * 3.0, 10.0)) : l2;
      tuft = mix(0.58, mix(1.25, 1.0, fine) * smoothstep(mix(0.40, 0.18, fine), mix(0.86, 0.78, fine), mix(l2.b, l.b * 0.58 + l2.b * 0.42, fine)), smoothstep(12.0, 48.0, uPx));
      vec2 lie = (l.rg - 0.5) * fine + (l2.rg - 0.5) * mix(1.7, 0.9, fine);
      n = normalize(n + (w.z > 0.5 ? vec3(lie, 0.0) : w.x > w.y ? vec3(0.0, lie) : vec3(lie.x, 0.0, lie.y)) * mix(3.6, 2.4, fine) * near);
    }
    a *= mix(0.42, 1.42, tuft) * (0.75 + 0.5 * g.b);
    if (fruit) {
      vec2 q = (vP.xy + vP.z * vec2(0.31, 0.83)) * 30.0, i = floor(q);
      float h = fract(sin(dot(i, vec2(12.9898, 78.233))) * 43758.5453);
      vec2 off = q - i - 0.5 - (vec2(fract(h * 57.3), fract(h * 91.7)) - 0.5) * 0.4;
      a = mix(a, mix(vec3(0.50, 0.045, 0.020), vec3(0.52, 0.30, 0.05), fract(h * 13.0)) * shape, step(0.70, h) * smoothstep(0.40, 0.28, length(off)) * smoothstep(40.0, 80.0, uPx) * (1.0 - uWeather.y));
    }
    // (The heart of a crown, behind its tufts, is dark; one without them is as dark as tufts and heart together, darkest in the old woods.)
    if (vLeaf.z < 0.5) a *= mix(mix(1.30, 1.0, near) * (tone == 26 ? mix(vec3(0.62, 0.62, 0.60), vec3(0.98, 0.90, 0.76), near) : tone == 27 ? vec3(0.98, 1.02, 0.78) : tone == 28 ? vec3(0.92, 0.96, 0.92) : tone == 33 ? vec3(0.72, 0.76, 0.74) : tone == 6 ? vec3(0.90) : vec3(1.02)), vec3(0.42), uDark);
    n = normalize(n + vec3((g2.rg - 0.5) * 1.1, (g2.b - 0.5) * 0.5) * near * (vLeaf.z > 0.5 ? 0.5 : 1.0) + vec3(0.0, 0.0, 0.9 * (1.0 - close)));
    // (Its rim lies lower than its top and has the neighbours about it: so each crown stands out from the next, seen from above.)
    ao = mix(0.42, 1.0, smoothstep(0.1, 0.85, vHigh)) * mix(0.50, 1.08, smoothstep(-0.30, 0.80, normalize(vN).z));
    ao = mix(mix(1.0, ao, 0.62 + 0.38 * uWeather.y), ao, close);
    thin = 0.3;
    if (FINE > 0 && vLeaf.z > 0.5) {
      // Each leaf lies its own way and has its own green.
      n = normalize(n + vec3(tilt, 0.0) * 1.0);
      a *= mix(vec3(0.84, 0.95, 1.05), vec3(1.18, 1.06, 0.80), fract(vSeed.w * 7.0)) * (0.78 + 0.5 * vSeed.w);
      // Dark in where the twig comes from, light at its end.
      a *= mix(0.40, 1.36, smoothstep(0.05, 0.85, vLeaf.y));
      ao = mix(ao, 1.0, 0.25);
      thin = 0.5;
    }
  } else if (part == 4) {
    // Reeds: dark in the clump, dry at the tip.
    a = mix(a, vec3(0.255, 0.205, 0.095), 0.75 * vSeed.x * smoothstep(0.3, 1.0, vHigh)) * mix(0.35, 1.15, smoothstep(0.0, 0.7, vHigh));
    thin = 0.3;
  } else if (part == 5) a = vec3(0.085, 0.045, 0.022);
  else if (part == 0) {
    a = tone == 4 ? vec3(0.42, 0.4, 0.36) * (0.5 + 0.8 * step(0.45, g2.b)) : tone == 6 ? vec3(0.30, 0.275, 0.23) * (0.7 + 0.5 * g2.b) : tone == 1 ? vec3(0.155, 0.145, 0.125) : tone == 26 ? vec3(0.052, 0.046, 0.041)
      : tone >= 30 ? t * (0.55 + 0.9 * g2.b) : vec3(0.1, 0.07, 0.045);
    if (FINE > 0 && tone < 34 && tone != 4) {
      // Bark, in ridges up the stem.
      vec4 bark = tiled(vec2((vP.x - vP.y) * 6.5 + g.r * 0.12, vP.z * 1.7)), rough_ = tiled(vec2((vP.x + vP.y) * 9.0, vP.z * 4.0));
      a *= mix(1.0, 0.42 + 1.25 * smoothstep(0.30, 0.72, bark.b) * (0.6 + 0.6 * rough_.b), near);
      n = normalize(n + vec3(bark.r - 0.5, bark.r - 0.5, 0.0) * 0.9 * near);
    }
    // Moss, on what lies and on the old ones' feet.
    float moss = tone == 31 ? 0.75 * smoothstep(0.35, 0.75, n.z * 0.6 + g2.b * 0.7 - 0.2) : tone == 27 || tone == 28 ? 0.8 * smoothstep(0.62, 0.36, g2.b + vHigh * 0.7) : 0.0;
    a = mix(a, vec3(0.040, 0.058, 0.018) * (0.5 + 0.9 * g.b), moss);
  }
  else if (part == 2) {
    if (tone == 14 || rough || tone == 9) {
      vec3 f = normalize(cross(dFdx(vP), dFdy(vP)));
      n = dot(f, uEye.xyz - vP) < 0.0 ? -f : f;
      // (No crumpled paper: the edges between its faces are worn, and it has a grain of its own.)
      if (rough) n = normalize(mix(n, normalize(vN), 0.45) + vec3((g.rg - 0.5) * 0.5 + (g2.rg - 0.5) * 0.9 * near, 0.0));
    }
    if (tone >= 17 && !hewn && !rough) a = vec3(0.22, 0.2, 0.18);
    a *= 0.62 + 0.76 * mix(g.b, g2.b, 0.5 * near) ;
    a = mix(a, vec3(0.1, 0.13, 0.05), 0.5 * smoothstep(0.55, 0.75, g.a) * step(0.4, n.z) * float(!roofed));
    ao = mix(0.6, 1.0, clamp(vHigh, 0.0, 1.0));
    if (rough && near > 0.0) {
      // As it was made: cut in rows, laid in courses, gouged, or as it grew.
      int kind = CAVE_KIND[look];
      float run = abs(n.x) > abs(n.y) ? vP.y : vP.x, side = near * (1.0 - smoothstep(0.5, 0.8, n.z)), z = vP.z / uLift;
      if (kind == ${KIND.hewn}) a *= 1.0 - 0.38 * side * smoothstep(0.28, 0.46, abs(fract(run * 9.0 + z * 5.0 + g.b) - 0.5));
      else if (kind >= ${KIND.laid}) {
        float row = floor(z * 14.0 + g.a);
        a *= 1.0 - 0.55 * side * max(smoothstep(0.34, 0.48, abs(fract(z * 14.0 + g.a) - 0.5)), smoothstep(0.40, 0.48, abs(fract(run * 4.0 + 0.5 * mod(row, 2.0) + g2.a * 0.3) - 0.5)));
      } else if (kind == ${KIND.dug}) a *= 1.0 - 0.5 * side * smoothstep(0.50, 0.62, g2.a);
      else if (kind == ${KIND.earth}) a = mix(a, vec3(0.30, 0.27, 0.22), 0.6 * side * smoothstep(0.70, 0.78, g2.b));
      else if (kind == ${KIND.natural} || kind == ${KIND.limestone}) a *= 1.0 - 0.28 * side * smoothstep(0.30, 0.46, abs(fract(z * 8.0 + g.b * 2.5) - 0.5));
    }
    if (tone == 20 || block) {
      // Dressed blocks in courses.
      float run = abs(n.x) > abs(n.y) ? vP.y : vP.x, row = floor(vHigh * 4.5);
      a *= 1.0 - 0.45 * near * (1.0 - step(0.5, n.z)) * max(smoothstep(0.44, 0.5, abs(fract(vHigh * 4.5) - 0.5)), smoothstep(0.46, 0.5, abs(fract(run * 5.0 + 0.5 * mod(row, 2.0)) - 0.5)));
    }
    if (tone == 14) a *= 0.8 + 0.4 * step(0.12, fract(vP.z * 14.0 + g.b));
  } else if (part == 3) a = tone == 18 ? t : vec3(0.15, 0.09, 0.045) * (0.8 + 0.4 * g2.b);

  vec3 col;
  float snow_ = 0.0;
  if (roofed) {
    // The rock round a cave: its top in the day's light, its inside in the cave's.
    float in_ = hewn ? 1.0 : 1.0 - smoothstep(0.35, 0.75, n.z), top_ = 1.0 - in_, away_ = vLeaf.y;
    vec3 cave = a * (vec3(0.46, 0.50, 0.60) * (0.35 + 0.65 * max(0.0, dot(n, normalize(vec3(-0.35, 0.4, 0.8)))))) * ao + byLantern(a) * lantern(vP, n) * ao;
    if (hot) cave += a * vec3(3.9, 0.95, 0.15) * (1.0 - 0.75 * smoothstep(0.0, 0.9, vHigh)) * (0.9 + 0.1 * sin(uNow.w * 0.7 + vP.x * 3.0));
    // (The cut top of the rock is dark within, with a worn edge towards the room; and out from there it goes away into the dark.)
    // (That edge is the palest thing in a cave but for its fires: it says where the wall is, also beside one's own lantern.)
    float lip = 1.0 - smoothstep(0.14, 0.48, away_ + (g2.b - 0.5) * 0.12);
    if (rough) a = mix(a, vec3(0.330, 0.318, 0.296) * (0.7 + 0.6 * g.b), 0.55 * lip * top_);
    if (rough) cave = mix(cave, (a * mix(vec3(0.30, 0.325, 0.39), vec3(1.25, 1.27, 1.36), lip) * (0.5 + 0.5 * g.b) + byLantern(a) * lantern(vP, n) * mix(0.45, 0.80, lip)) * mix(1.0, 0.10, smoothstep(0.30, 0.95, away_)), top_);
    else cave *= 1.0 + 0.45 * smoothstep(0.35, 0.75, n.z);
    if (vOut > 0.0) {
      // Looked down on from outside: its sides lie in the shade of the hour that is, its cut top in the light.
      in_ = mix(in_, 1.0 - smoothstep(0.35, 0.75, n.z), vOut);
      cave = mix(cave, underRock(a) * underLight() * (0.45 + 0.75 * ao), vOut);
    }
    // (Its lip towards the room is worn bare and has the light; out from there it goes down into the land: moss and turf on what is damp, scree at its foot.)
    vec3 crest = a;
    if (rough) {
      float lip = smoothstep(0.02, 0.10, away_) * smoothstep(0.36, 0.20, away_ + (g.b - 0.5) * 0.16);
      crest = mix(a, vec3(dot(a, vec3(0.33))), 0.18) * mix(0.80, 0.50, smoothstep(0.1, 1.0, away_)) * (0.62 + 0.76 * g2.b) * (1.0 + 0.62 * lip);
      crest = mix(crest, vec3(0.076, 0.094, 0.034) * (0.55 + 0.9 * g2.b), (CAVE_KIND[look] == ${KIND.ice} ? 0.0 : CAVE_KIND[look] == ${KIND.earth} ? 0.90 : 0.62) * (1.0 - lip) * smoothstep(0.46, 0.62, g.a * 0.6 + g.b * 0.4 + 0.10 * away_) * smoothstep(0.2, 0.7, n.z));
    }
    vec3 open = lit(crest * 0.8, n, vP, sunAt(vP, n), 0.9);
    vec3 turf = mix(vec3(0.050, 0.070, 0.022), vec3(0.115, 0.125, 0.044), g2.b);
    vec3 shut = lit(mix(mix(vec3(0.090, 0.084, 0.072), vec3(0.205, 0.188, 0.158), g.b * 0.6 + g2.b * 0.4), turf, 0.8 * smoothstep(0.50, 0.68, g.a * 0.7 + 0.3 * n.z) * smoothstep(0.35, 0.8, n.z)), n, vP, sunAt(vP, n), 0.9);
    shut = mix(uMist.rgb * 0.16 + shut * 0.06, shut, uOutside);
    // (At night the cut top keeps a pale edge: the walls are what one reads.)
    if (rough) in_ = mix(1.0, in_, vOut);
    vec3 seen_ = mix(open * mix(0.8, 1.15, vOut) + (0.35 + dot(a, vec3(0.33))) * vec3(0.150, 0.165, 0.205) * uNow.x * uOutside * vOut, cave, in_);
    seen_ = mix(seen_, uMist.rgb * 0.05 + seen_ * 0.22, vOut * (1.0 - uOutside));
    col = mix(shut, seen_, vDug);
  } else {
    float sh = mix(1.0, part == 1 ? max(0.0, 1.0 - CROWNED * (1.0 - sunAt(vP, n))) : sunAt(vP, n), mix(0.3, 1.0, smoothstep(0.6, 1.9, distance(vP.xy, uLantern.xy)))) * cloudy(vP.xy);
    a = mix(a, vec3(0.6, 0.64, 0.71), smoothstep(4.2 + uBrim, 5.2 + uBrim, vP.z / max(uLift, 1.0)) * smoothstep(0.3, 0.75, n.z));
    a = soaked(a, 0.85);
    // (Under snow a crown is one white mass with its own light side and shade side, not as many as it has tufts.)
    if (part == 1 && uWeather.y > 0.0) n = normalize(mix(n, normalize(vN), 0.65 * uWeather.y)), sh = mix(sh, 1.0, 0.40 * uWeather.y);
    // (Crowns bear it on their tops and boughs, thick, and are themselves underneath.)
    if (part == 1) { if (uWeather.y > 0.0) {
      // (By the crown's own roundness, not by each leaf: a cap that lies on the boughs, thick on its top and to the north, and torn along its edge.)
      float lies = uWeather.y * 0.96 * smoothstep(0.06, 0.44, normalize(vN).z * 0.72 + 0.30 * (vHigh - 0.5) + 0.14 * normalize(vN).y + (g2.b - 0.5) * 0.34 - 0.30 * (1.0 - leaf) - (vLeaf.z < 0.5 && tone != 2 && tone != 3 ? 0.24 : 0.0));
      // (Needles bear it in storeys, one bough above the other, dark under each and on the lee side.)
      if (tone == 2 || tone == 3) lies *= smoothstep(0.30, 0.52, fract(vHigh * 4.5 + 0.35 * g.b + vSeed.x)) * smoothstep(-0.95, -0.25, normalize(vN).x + 0.5 * normalize(vN).y + 0.5 * (g2.b - 0.5));
      // (A crown is no boulder: its lee side is bare, and between its boughs one sees into it.)
      else if (vLeaf.z < 0.5) lies *= mix(0.16, 1.0, smoothstep(0.34, 0.80, tuft)) * mix(0.25, 1.0, smoothstep(-0.85, 0.10, dot(normalize(vN).xy, uSunDir.xy) / max(length(uSunDir.xy), 0.3) + 0.5 * (g2.b - 0.5)));
      // (What it leaves bare is dark and has little of its green: wet boughs under a white roof.)
      a = snowed(mix(a, dot(a, vec3(0.3, 0.6, 0.1)) * vec3(0.52, 0.62, 0.56) + vec3(0.010, 0.016, 0.018), 0.78 * uWeather.y), g.b, lies) * mix(vec3(1.0), shape, 0.60 * lies) * mix(1.0, vLeaf.z < 0.5 && tone != 2 && tone != 3 ? 0.62 + 0.44 * tuft : 1.0, lies);
    } }
    else a = whitened(a, n, g.b * 0.5 + g2.b * 0.3 + 0.2, 0.95);
    snow_ = snowOf(a) * uOutside;
    col = lit(a, n, vP, sh * mix(0.6, 1.0, ao), ao) + lastLight(a, n, ao) + flashed(a, n, vP) * mix(0.5, 1.0, ao);
    // Wet rock has the sky in it.
    if (part == 2) col = shining(col, n, vP, 0.0, sh);
    // Light through the leaves.
    col += a * uSunCol * thin * max(0.0, dot(-normalize(uEye.xyz - vP), uSunDir) * 0.5 + 0.5) * sh;
    if (part == 1 && uNow.x > 0.01) {
      // By night a leaf has hardly a colour: grey, and silver where the moon is on it; those near the lantern take its light, and with it their own.
      vec3 warm = lantern(vP, n), own_ = a * warm;
      col -= own_;
      // (The wood is the darkest of all, water and road the lightest: only the edges of its crowns that are turned to the moon are silver.)
      vec3 m = normalize(vN);
      // (From afar only the swells' own moonlit sides: a silver dot on each tree were stones.)
      float edge = mix(0.35 * smoothstep(-0.1, 0.8, vMass.x), 0.7 + 0.3 * vMass.x, smoothstep(50.0, 120.0, uPx)) * smoothstep(0.50, 0.95, dot(m.xy, uSunDir.xy) / max(length(uSunDir.xy), 0.3)) * smoothstep(0.86, 0.55, m.z) * smoothstep(0.35, 0.80, vHigh);
      col = own_ + mix(col, dot(col, vec3(0.30, 0.55, 0.15)) * vec3(0.80, 0.97, 1.06), 0.80 * uNow.x) * mix(1.0, mix(0.58, 0.42, smoothstep(30.0, 110.0, uPx)), uNow.x);
      // (And the stars on their tops, or a wood without a moon were a hole in the land.)
      col += vec3(0.0180, 0.0260, 0.0320) * (uNow.x * (0.3 + 0.7 * leaf) * tuft * smoothstep(0.25, 0.95, m.z) * smoothstep(0.2, 0.9, vHigh));
      col += dot(uSunCol, vec3(0.30, 0.45, 0.25)) * vec3(0.98, 1.0, 1.06) * (uNow.x * 0.25 * (0.4 + 0.6 * leaf) * edge * (0.25 + 0.75 * sh));
      col += warm * max(vec3(0.0), vec3(0.090, 0.085, 0.045) - a) * (0.8 * uNow.x * leaf);
    }
    if (FINE > 0 && vLeaf.z > 0.5) {
      // Those that have the sun behind them glow; those that lie right have it on them.
      vec3 eye = normalize(uEye.xyz - vP);
      col += a * vec3(1.15, 1.25, 0.45) * uSunCol * 0.75 * max(0.0, 0.25 - dot(n, uSunDir)) * (0.25 + 0.75 * sh);
      float shine = max(0.0, dot(n, normalize(eye + uSunDir)));
      col += uSunCol * 0.045 * pow(shine, 24.0) * sh * leaf;
    }
    col = mix(uMist.rgb * 0.16 + col * 0.06, col, uOutside);
  }
  col = ended(col, vP);
  // (A wood at night is black-green: the blue light alone made corals of its crowns.)
  col = mix(col, dot(col, vec3(0.25, 0.55, 0.20)) * (part == 1 ? vec3(0.76, 0.98, 1.00) : vec3(0.82, 0.98, 0.84)), (part == 1 ? 0.75 : 0.45) * uNow.x * uOutside * smoothstep(0.10, -0.02, col.r - col.b));
  // (The lift a dark land gets by night, dim.ts, is for its floor: its crowns lie dark on that.)
  o = vec4(greyed(dimmed(snowTone(col, snow_), vDim.x * (part == 1 ? 1.0 - 0.75 * uNow.x : 1.0), vDim.y), vGrey > 0.0 ? vGrey * seenGrey(unseen(vP.xy)) : 0.0), 1.0);
}`;
/** What else stands in the land in a file of its own (stairs.ts) is lit, and lost in the mist, like the rest. */
const STANDS = {
  vs: GRID + RISEN + DUG_GLSL,
  fs: /* glsl */ `
uniform float uPx;
uniform sampler2D uFar;
uniform vec4 uGrid;
uniform float uLift;
${LIGHT_GLSL}
${SHADOW_GLSL}
${TILED}
${CLOUD_GLSL}
${SEA}
${BEHIND}
${WEATHER_GLSL}
${DUSK_GLSL}
${ENDED}`,
};
// The land nobody has mapped: a sea of mist that lies in its hollows, with
// waves the sun shines on; its mountains stand up out of it.
const MIST_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 aAt;
uniform mat4 uView;
uniform vec4 uBox;
uniform float uHigh;
out vec3 vP;
void main() {
  vP = vec3(mix(uBox.xy, uBox.zw, aAt), uHigh);
  gl_Position = uView * vec4(vP, 1.0);
}`;
const MIST_FS = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uFar;
uniform float uPx;
${GRID}
${LIGHT_GLSL}
${TILED}
${SEA}
${FILM_GLSL}
${VEIL_GLSL}
in vec3 vP;
out vec4 o;
void main() {
  vec2 uv = (vP.xy - uGrid.xy) / uGrid.zw;
  vec2 out_ = max(abs(uv - 0.5) - 0.5, 0.0) * uGrid.zw;
  float far = texture(uFar, uv).r * 32.0 + length(out_);
  if (far < 1.0) discard;
  vec3 col = seaAt(vP);
  float gone = smoothstep(3.0 + uBrim, 12.0 + 0.5 * uBrim, far + (puff - 0.5) * 15.0 / (1.0 + uBrim)) * smoothstep(1.0, 5.0, far);
  float deep = out_.x + out_.y > 0.0 ? 9.0 : vP.z - texture(uGround, uv).r * uLift;
  float thick = smoothstep(-0.2, 1.1 * max(1.0, uLift * 0.7), deep + (puff - 0.5) * 1.6 * uLift);
  // (Thin where it meets the ground: it has no edge.)
  float k = gone * thick * smoothstep(0.0, 0.75 * uLift, deep) * 0.97;
  o = vec4(veiled(film(col)) * k, k);
}`;
const NOTHING = `#version 300 es
precision mediump float;
void main() {}`;

const NOISE = 256;
/** Slopes of a noise that repeats, the noise, and another. */
export function* noiseTile(): Slow<{ data: Uint8Array }> {
  const n = NOISE;
  let s = 91;
  const next = (): number => ((s = (s * 16807) % 2147483647) / 2147483647);
  const field = function* (first: number, octaves: number): Slow<Float32Array> {
    const out = new Float32Array(n * n);
    let amp = 0.5;
    for (let o = 0, f = first; o < octaves; o++, f *= 2, amp *= 0.55) {
      const g = Float32Array.from({ length: f * f }, next);
      for (let y = 0; y < n; y++) {
        if (y % 16 === 0) yield;
        for (let x = 0; x < n; x++) {
          const [u, v] = [(x / n) * f, (y / n) * f];
          const [i, j] = [Math.floor(u), Math.floor(v)];
          const [a, b] = [u - i, v - j].map((t) => t * t * (3 - 2 * t)) as [number, number];
          const at = (p: number, q: number): number => g[(q % f) * f + (p % f)]!;
          out[y * n + x]! += amp * ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b);
        }
      }
    }
    let [lo, hi] = [Infinity, -Infinity];
    for (const v of out) [lo, hi] = [Math.min(lo, v), Math.max(hi, v)];
    return out.map((v) => (v - lo) / (hi - lo));
  };
  const a = yield* field(8, 5);
  const b = yield* field(5, 4);
  const d = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    if (i % 8192 === 0) yield;
    const [x, y] = [i % n, Math.floor(i / n)];
    d[i * 4] = Math.max(0, Math.min(255, 128 - (a[y * n + ((x + 1) % n)]! - a[y * n + ((x + n - 1) % n)]!) * 700));
    d[i * 4 + 1] = Math.max(0, Math.min(255, 128 - (a[((y + 1) % n) * n + x]! - a[((y + n - 1) % n) * n + x]!) * 700));
    d[i * 4 + 2] = a[i]! * 255;
    d[i * 4 + 3] = b[i]! * 255;
  }
  return { data: d };
}

type How = 'tree' | 'afloat' | 'door' | 'crag';
/** How each kind stands, and from where on it is plainer (rank.ts). */
const HOW: Readonly<Record<Kind, readonly [How, Steps]>> = {
  oak: ['tree', STEPS.tree], pine: ['tree', STEPS.tree], birch: ['tree', STEPS.tree], gnarl: ['tree', STEPS.tree], bush: ['tree', STEPS.small], rock: ['tree', STEPS.small],
  reed: ['tree', STEPS.reed],
  murk: ['tree', STEPS.tree], elder: ['tree', STEPS.tree], willow: ['tree', STEPS.tree], mallorn: ['tree', STEPS.tree], snag: ['tree', STEPS.tree],
  log: ['tree', STEPS.log], fern: ['tree', STEPS.fern], web: ['tree', STEPS.web], bower: ['tree', STEPS.web],
  boat: ['afloat', STEPS.small], door: ['door', STEPS.small],
  crag: ['crag', STEPS.wall], bank: ['crag', STEPS.wall], hewn: ['crag', STEPS.wall], pillar: ['crag', { plain: 17, far: 9, none: 4 }],
};

/** Of leaves, threads or boards that are seen from both sides (as every tree's leaves are quite near by); the rest is closed, and its backs are not drawn. */
const OPEN: ReadonlySet<Kind> = new Set<Kind>(['fern', 'web', 'boat']);

/** So much of a crown's leaves throw a shadow: many lie over each other, and the sheet is coarser than a leaf. */
const SHADED = 0.4;
/** So much of the stretch in which leaves come (levels.ts `leafy` to `leaves`) each card of them takes. */
const EACH_CARD = 0.6;

/** What each has, by a shader's places (grow.ts EACH). */
const PLACES: Layout = [[3, 4], [4, 4]];
/** All of a kind: its three shapes, on one list of places. */
class Things {
  private readonly meshes: Trio<Mesh>;
  /** Quite near: a tree with its leaves (dusk/trees.ts). */
  private readonly fine: Mesh;
  /** Its corners, and those before its leaves (0: it is leaves only). */
  private readonly corners: number;
  private readonly body: number;
  /** Its places, block by block, and part by part (rank.ts). */
  private readonly lists: readonly [Mesh, Mesh];
  constructor(readonly how: How, readonly steps: Steps, gl: GL, of: Trio<Float32Array>, data: Float32Array, readonly start: Int32Array, private readonly parts: Parts, fine?: Float32Array) {
    const made = new Map<Float32Array, Mesh>();
    const list = (l: Float32Array): Mesh => new Mesh(gl, [[0, 3]], new Float32Array(3), null, PLACES).give(l);
    this.lists = [list(data), list(parts.data)];
    const mesh = (d: Float32Array): Mesh => {
      let m = made.get(d);
      if (!m) {
        const { data: at, index } = joined(turnedOut(d, 7), 7);
        made.set(d, (m = new Mesh(gl, [[0, 3], [1, 3], [2, 1]], at, index, PLACES).like(this.lists[0])));
      }
      return m;
    };
    this.meshes = [mesh(of[0]), mesh(of[1]), mesh(of[2])];
    this.fine = fine ? mesh(fine) : this.meshes[0];
    [this.corners, this.body] = [this.fine.count, fine ? bodyOf(fine) : this.fine.count];
    if (fine && this.body < this.corners) {
      const { data: at, index } = joined(turnedOut(fine, 7), 7);
      this.along[0] = index[this.body]!;
      this.card = 1 / Math.max(1, at.length / 7 - this.along[0]);
    }
  }
  /** Those that are seen, by `draw` (`solid`, `leafy`, or `draw` itself). */
  each(v: Seen, share: number, draw: Draw, from?: Rank): void {
    const near = v.parts !== null;
    if (near !== this.near) for (const m of new Set([...this.meshes, this.fine])) m.like(this.lists[(this.near = near) ? 1 : 0]);
    if (near) v.part(this.parts, this.start, this.steps, share, draw, from);
    else v.each(this.start, this.steps, share, draw, from);
  }
  private near = false;
  /** Stem and heart near by, or all of what has no loose leaves: solid, and drawn as such. */
  readonly solid = (rank: Rank, first: number, n: number): void => {
    if (rank !== FULL) return this.draw(rank, first, n);
    [this.fine.from, this.fine.count] = [0, this.body];
    if (this.body) this.fine.draw(first, n);
  };
  /** Its cards of leaves (`most` of them), so far along (0 to 1): they come one after the other, each little by little, and what is not seen yet is not paid for. */
  grow(share: number, most = 1): this {
    this.along[1] = this.card / most;
    this.along[2] = Math.min(1, Math.max(0, share)) * (1 + EACH_CARD);
    this.cards = 6 * Math.ceil(((this.corners - this.body) / 6) * most * Math.min(1, this.along[2]));
    return this;
  }
  /** `uCards`. */
  readonly along: [number, number, number, number] = [0, 0, 0, 1 / EACH_CARD];
  private cards = 0;
  private card = 0;
  get loose(): boolean {
    return this.cards > 0;
  }
  readonly draw = (rank: Rank, first: number, n: number): void => {
    const m = this.meshes[rank];
    if (m === this.fine) [m.from, m.count] = [0, this.corners];
    m.draw(first, n);
  };
  readonly leafy = (rank: Rank, first: number, n: number): void => {
    if (rank > PLAIN || !this.cards) return; // (a plainer heart bears them farther off)
    [this.fine.from, this.fine.count] = [this.body, this.cards];
    this.fine.draw(first, n);
  };
  dispose(): void {
    for (const m of new Set([...this.meshes, this.fine, ...this.lists])) m.dispose();
  }
}

/** What of the land hangs on the map alone and takes long: what grows, the houses, and where they are. */
interface Reckoned extends Pick<Housed, 'spots'> {
  grown: GrownKept;
  houses: Omit<Housed, 'spots'>;
  things: Map<Kind, { data: Float32Array; start: Int32Array }>;
}
function* reckoned(o: World): Slow<Reckoned> {
  part('growing');
  const grown = new Grown(o);
  yield* grown.grow(waysOf(o, yield* edgesSlowly(o)));
  const all = new Houses(o, grown);
  yield* all.make();
  part('trees in order');
  const things: Reckoned['things'] = new Map();
  for (const kind of [...KINDS].reverse()) {
    const of = yield* grown.slowly(kind);
    yield* all.shades(kind, of.data);
    yield;
    things.set(kind, of);
  }
  const { spots, ...houses } = all.done();
  return { grown: grown.kept(), houses, things, spots };
}

/** Names of doors: small and warm, a hidden one's in the violet of its mark. */
const DOOR_HANDS = {
  door: { font: 'Cormorant Garamond', size: 14.5, bold: true, italic: true, wide: 0.02, ink: '#f8d8a4', halo: 'rgba(30,18,9,0.90)', rim: 3.4 },
  hidden: { font: 'Cormorant Garamond', size: 14.5, bold: true, italic: true, wide: 0.02, ink: '#f8f1ff', halo: 'rgba(32,11,58,0.95)', rim: 4 },
  goal: { font: 'Cormorant Garamond', size: 13.5, bold: true, italic: true, wide: 0.02, ink: '#f3e9d2', halo: 'rgba(22,17,12,0.92)', rim: 3.4 },
} satisfies Look['hands'];
/** And on snow: dark letters with a pale rim, not blots. */
const SNOW_RIM = 'rgba(247,249,253,0.96)';
const SNOW_HANDS: Look['hands'] = {
  door: { ...DOOR_HANDS.door, ink: '#6e3505', halo: SNOW_RIM },
  hidden: { ...DOOR_HANDS.hidden, ink: '#320d6b', halo: SNOW_RIM },
  goal: { ...DOOR_HANDS.goal, ink: '#33291c', halo: SNOW_RIM },
  note: { ...HANDS.note, bold: true, ink: '#1d150c', halo: SNOW_RIM, rim: 3.4 },
};

class Land implements Style {
  // (Doors in the hand of the map's other small names, no longer the terminal's.)
  readonly look: Look = { plane: true, fit: true, unnamed: true, hands: DOOR_HANDS, pale: SNOW_HANDS, dark: () => !this.within && Math.max(this.weather?.lying ?? 0, this.weather?.now.snow.now ?? 0) > 0.4, firm: () => 0.7 * Math.max(this.weather?.lying ?? 0, this.weather?.now.snow.now ?? 0) * (this.within ? 0 : 1) };
  private readonly gl: GL;
  private readonly shelf: Shelf | null;
  private readonly level: Readonly<Level>;
  private readonly dusk: Dusk;
  private readonly things: Record<'stand' | 'drape' | 'crag', Program>;
  private readonly first: Program;
  private readonly leaves: Program;
  /** `quiet`: built when the map is there, not before it. */
  /** Which leaves its trees have (levels.ts `crowns`). */
  private readonly fine: 0 | 1 | 2;
  private readonly fs: string;
  /** The same without leaves to cut out. */
  private readonly bare: string;
  private readonly sprays = new Map<LeafOf, WebGLTexture>();
  /** What is drawn instead of `things` where that does (quiet). */
  private readonly calm = new Map<string, Program>();
  private readonly dark: Record<'ground' | 'stand' | 'drape' | 'crag', Program>;
  readonly holes = true;
  readonly tilt = 44;
  /** A place's own painting of its ground (areas/place.ts `paint`). */
  /** What paints its ground: a place's own, or the land's (''). */
  private painted: { of: string; with: ReturnType<typeof painters> } | null = null;
  private painting(own = ''): ReturnType<typeof painters> {
    if (this.painted?.of === own) return this.painted.with;
    const was = this.painted;
    this.painted = { of: own, with: painters(this.gl, own ? dusted(own) : DUSK_PAINT) };
    was?.with.forEach((p) => p.dispose());
    return this.painted.with;
  }
  private lifts = 1;
  readonly lift = (scale: number): number => 0.4 + 1.7 * this.lifts * (1 - Math.min(1, Math.max(0, (scale - 2.6) / 8)) ** 0.7);
  private readonly stairs: StairThings;
  private readonly gates: Gates;
  private readonly connections: Connections;
  private readonly ink: Ink;
  private readonly grass: Grass | null = null;
  private readonly layer: OtherLayer;
  private readonly mist: Program;
  private readonly plane: Mesh;
  private readonly sheets: Mesh[];
  private noise: WebGLTexture | null = null;
  private readonly sun: Sun;
  private readonly life: Life;
  private readonly weather: LandWeather;
  private world: World | null = null;
  private baked: Baked | null = null;
  private grown: Grown | null = null;
  private blocks: Blocks | null = null;
  private made = new Map<Kind, Things>();
  private work: Slow | null = null;
  private clock = 0;
  /** How much of the grey over land without rooms (grey.ts) there is: it comes and goes softly. */
  private grey = 1;
  /** `lift` of this frame. */
  private up = 1;

  constructor(h: StyleHost) {
    const gl = (this.gl = h.gl);
    const level = (this.level = levelAt(h.fine ?? 2));
    Program.words.TAPS = `${level.taps}`;
    this.shelf = h.shelf ?? null;
    this.fine = this.level.crowns;
    const finer = (glsl: string): string => glsl.replace('const int FINE = 0;', `const int FINE = ${this.fine};`);
    this.fs = finer(THING_FS);
    this.bare = this.fs.replace(CUT, '');
    // (Needed first, and the largest.)
    this.painting(OWN_MAPS.find((p) => p.id === h.place)?.paint);
    this.dusk = new Dusk(gl, { GRID, LIGHT: LIGHT_GLSL, SHADOW: SHADOW_GLSL, TILED, CLOUD: CLOUD_GLSL, SEA, BEHIND, RISEN, HALL: HALL_GLSL + ROCK_GLSL + UNDER_GLSL + FLOOR_GLSL, WEATHER: WEATHER_GLSL, NIGHT_WATER: GLINT_GLSL + GLITTER_GLSL + NIGHT_WATER_GLSL, LINES: LINE_GLSL + GRID_GLSL }, LAND_VS, h.fine ?? -1);
    const make = (fs: string, name: string) => ({
      stand: new Program(gl, name, thingVs('stand', false), fs), drape: new Program(gl, name, thingVs('drape', false), fs),
      crag: new Program(gl, `${name}, rock`, thingVs('drape', true), rocky(fs)),
    });
    this.things = make(this.bare, 'things');
    // (No leaves to cut out: `discard` keeps the card from leaving out what is hidden.)
    // (Where leaves open is asked once, for how deep it is: what is no more there has no equal.)
    this.leaves = new Program(gl, 'trees', thingVs('stand', false), this.fs.replace(OPENS, ''));
    this.first = new Program(gl, 'trees, how deep', thingVs('stand', false), finer(FIRST_FS));
    this.dark = { ...make(NOTHING, 'shadows'), stand: new Program(gl, 'shadows', thingVs('stand', false), SHADED_FS), ground: new Program(gl, 'shadow', LAND_VS, NOTHING) };
    // (So many squares a patch.)
    this.sheets = SQUARES.map((n) => sheetMesh(gl, n, 1));
    this.stairs = new StairThings(gl, STANDS);
    this.gates = new Gates(gl, STANDS);
    this.connections = new Connections(gl);
    this.ink = new Ink(gl);
    this.wind.clearings = this.clearings = new Clearings(gl);
    if (this.level.grass) this.grass = new Grass(gl, GUST_GLSL + GRID + GREY_AT + STANDS.fs.replace(VEIL_GLSL, '').replace(ENDED, '').replace('uniform vec4 uGrid;', '').replace('uniform float uLift;', '') + GREY_GLSL, STANDS.fs + GREY_GLSL, this.level.grass, this.level.grassy, this.level.falling);
    this.layer = new OtherLayer(gl, GRID, `${LIGHT_GLSL}${TILED}`);
    this.mist = new Program(gl, 'mist', MIST_VS, MIST_FS);
    this.plane = new Mesh(gl, [[0, 2]], new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]));
    this.sun = new Sun(gl, level.sheet);
    this.life = new Life(gl);
    this.weather = new LandWeather(gl, h.weather);
  }
  /** One walks on the bridges, not in the water. */
  readonly rise = (room: number, x: number, y: number): number => {
    const b = this.grown?.bridges.get(room);
    const o = this.world;
    if (o && o.map.z[room]! > 0) {
      const floor = floorAt(o, room);
      return floor === null ? 0 : this.layer.rise(o.map.z[room]!, floor - heightAt(o, x, y));
    }
    const ship = this.grown?.ship.get(room);
    if (ship && ship !== 'quay') return SHIP_UP[ship === 'deck' ? 1 : 0];
    if (o && (ship || this.grown?.piers.has(room) || (this.grown?.ferries.has(room) && stageAt(o, room) >= 0))) return PIER_UP;
    if (!b || !o) return 0;
    return deckAt(b, b.north ? y - o.map.y[room]! - 0.5 : x - o.map.x[room]! - 0.5) - heightAt(o, x, y);
  };
  private open = -1;
  private dug = 0;
  /** Under a roof, in the rock one is not in, among trees. */
  readonly covers = (w: Way): boolean => {
    const o = this.world;
    if (!o || !this.grown || o.map.z[w.room] !== 0) return true;
    if (inRock(o.inside[w.room]!) && !this.grown.hole(w.room)) return this.dusk.sight.ajar < 0.5 && (this.dug < 0.5 || (this.open > 0 && this.grown.within(w.room) !== this.open));
    return groundless(o, w.room) || (this.grown.home(w.room) ? !this.dusk.bare.has(this.grown.group[w.room]!) && this.grown.group[w.room]! + 1 !== this.open : o.map.terrain[w.room] === T.FOREST || this.grown.over(w.room));
  };
  setWorld(o: World): void {
    this.clear();
    this.world = o;
    this.lifts = placeOf(o.map)?.lifts ?? 1;
    this.work = this.make(o);
  }
  prepare(): boolean {
    if (this.work && some(this.work, 4)) this.work = null;
    return this.work === null;
  }
  private *make(o: World): Slow {
    const { gl } = this;
    part('noise');
    this.noise ??= texture(gl, { w: NOISE, h: NOISE, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, ...(yield* kept(this.shelf, 'noise', noiseTile)), mips: true, repeat: true });
    yield;
    const land = yield* kept(this.shelf, 'land9', () => reckoned(o));
    const grown = (this.grown = new Grown(o, land.grown));
    part('houses');
    yield* this.dusk.make(land.houses);
    part('trees');
    if (!made) {
      const own = shapes();
      yield;
      made = { ...own, ...woodShapes() };
      yield;
    }
    const of = made;
    const near = nearTrees(this.fine, this.level.cards);
    yield;
    const crowns: Partial<Record<Kind, Float32Array>> = { ...near, ...nearWoods(this.fine, this.level.cards) };
    yield;
    if (this.fine) for (const [kind] of land.things) {
      const of = LEAVES_OF[kind];
      if (!of || this.sprays.has(of)) continue;
      this.sprays.set(of, texture(gl, { w: SPRAY, h: SPRAY, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data: yield* sprayOf(of), mips: true }));
      yield;
    }
    // (What is leaves or threads only comes with the other leaves.)
    const from = Math.max(this.level.leafy, 60) * this.level.far, webs = { plain: from, far: from, none: from };
    for (const [kind, { data, start }] of land.things) {
      if (data.length) this.made.set(kind, new Things(HOW[kind][0], HOW[kind][1] === STEPS.web ? webs : HOW[kind][1], gl, of[kind], data, start, partsOf(o, data, start, EACH), crowns[kind] && onHeart(crowns[kind], of[kind][0], kind === 'pine')));
      yield;
    }
    part('stairs, ties, layer');
    stairsOf(o);
    yield;
    this.stairs.make(o, (w) => (grown.cave[w.room]! >= 0 ? grown.cave[w.room]! + 1 : grown.home(w.room) && !this.dusk.bare.has(grown.group[w.room]!) ? grown.group[w.room]! + 1 : 0), (w) => grown.over(w.room) || byGate(o.map, w.room, w.up ? 4 : 5), (w) => grown.hole(w.room));
    yield;
    this.gates.make(o);
    yield;
    this.connections.make(o);
    yield;
    yield* this.ink.make(o, { home: (r) => grown.home(r), group: grown.group, bare: this.dusk.bare });
    yield;
    yield* this.clearings.setWorld(o, () => this.ink.edgesFor(o), this.shelf);
    yield;
    this.layer.make(o);
    yield;
    part('shade');
    yield* this.dusk.finish(o, land.spots);
    part('weather, life');
    yield* this.weather.setWorld(o);
    yield* this.life.setWorld(o, grown, this.dusk);
    this.blocks = new Blocks(o);
    yield* this.blocks.measure();
    part('cells');
    const cells = yield* kept(this.shelf, 'cells4', () => cellsOf(o, grown));
    this.baked = new Baked(gl, o, this.painting(placeOf(o.map)?.paint));
    yield* this.baked.bake(cells);
  }

  /** Whether the backs of what is closed are left out. */
  private backs(out: boolean): void {
    if (out) this.gl.enable(this.gl.CULL_FACE);
    else this.gl.disable(this.gl.CULL_FACE);
  }
  /** `at`: the corners of the pieces. */
  private drawGround(p: Program, m: Mesh, at: Float32Array): void {
    p.set('uGrid', ...gridOf(this.world!)).set('uLift', this.up).tex('uGround', 0, this.baked!.ground);
    m.give(at).draw();
  }
  private cornersOf(patches: readonly number[]): Float32Array {
    const o = this.world!, cols = (this.blocks!.cols * CHUNK) / PATCH;
    return Float32Array.from({ length: patches.length * 2 }, (_, i) => { const c = patches[i >> 1]!; return i & 1 ? o.y0 + Math.floor(c / cols) * PATCH : o.x0 + (c % cols) * PATCH; });
  }
  /** A piece of one of `sheets`, so many rooms wide: its corners are the sheet's own, so that they meet. */
  private pieceOf(sheet: Mesh, side: number): Mesh {
    const i = this.sheets.indexOf(sheet), key = i * PATCH + side;
    let m = this.pieces.get(key);
    if (!m) this.pieces.set(key, (m = sheetMesh(this.gl, SQUARES[i]! * side / PATCH, side / PATCH)));
    return m;
  }
  private readonly pieces = new Map<number, Mesh>();
  draw(f: Frame): number {
    const { gl } = this;
    const o = this.world!;
    const b = this.baked!;
    const { cam } = f;
    // (Not `dt`: between two pictures of the land there may be some of the air.)
    this.wind.step(f.time, f.light.wind);
    this.wind.single = this.fine > 0;
    this.clearings.step(f);
    this.clock += Math.min(0.25, f.still ? f.dt : Math.max(0, f.time - this.drawn));
    const gone = Math.max(0, f.time - this.drawn);
    this.drawn = f.time;
    this.grey = greyNow(this.grey, f);
    const now = this.weather.step(f, { ...f.light, time: this.clock }, this.noise!, cam.lift);
    // (From under it or over it the land steps back as it does from a house.)
    const less = 1 - this.layer.step(f, now, f.layer > 0 && f.scene.room !== null && f.scene.room >= 0 && o.map.z[f.scene.room] === f.layer && aloftAt(o, f.scene.room) !== null);
    const light = { ...now, outside: now.outside * less };
    const px = cam.scale * cam.dpr;
    this.up = cam.lift;
    const box = cam.bounds();
    const blocks = this.blocks!;
    const view = blocks.seen(cam, this.level.far);
    const seen = view.blocks;
    // (Four squares a room only near by: the light is of each dot's own slope, and a triangle of a few dots costs the card as much as one of twenty.)
    // (Steep land takes the same squares for its shade: coarser ones stand out of it here and there, and throw shade on it.)
    const [sheetOf, darkOf] = [this.sheets[px > 60 ? 0 : px > 26 ? 1 : 2]!, this.sheets[px > 60 ? 0 : px > (placeOf(o.map)?.brim ? 26 : 30) ? 1 : 2]!];
    // From further up nobody sees a crown move: before that it moves less and less.
    const sways = Math.min(1, Math.max(0, (cam.scale - 24) / 16));
    // Fewer and larger trees as one rises.
    const share = shareAt(px) * this.level.woods;
    const size = Math.min(2.1, share ** -0.36 * (1 + 0.45 * Math.min(1, Math.max(0, (9 - px) / 5))));
    const known = f.scene.room !== null && f.scene.room >= 0 && o.map.z[f.scene.room] === 0;
    const open = this.dusk.sight.settle(known ? this.grown!.within(f.scene.room!) : -1, f.scene.room ?? -1, gone, f.still);
    [this.open, this.dug] = [open, light.cave];
    const giving = this.dusk.sight.step(o, this.grown!, open, cam.eye, f.dt, !known);
    // How the caves one is not in are seen: cut open near by, or their plan on the rock.
    const caves = f.layer !== 0 ? 'shut' : f.level.caves;
    const come = Math.min(1, Math.max(0, (cam.scale - 11) / 6));
    this.dusk.sight.ajar = caves === 'open' ? come : 0;
    this.dusk.plan = caves === 'flat' ? come : 0;
    const within = this.dusk.sight.seen;
    const how = [open, 1, this.clock, 1] as const;
    const ferns = Math.min(1, Math.max(0.01, cam.scale / STEPS.fern.none - 1));
    const sized = (kind: Kind, t: Things): number => (kind === 'fern' ? ferns : t.how === 'tree' ? size : 1);
    const pick = (p: { stand: Program; drape: Program; crag: Program }, t: Things): Program => (t.how === 'door' ? p.drape : t.how === 'crag' ? p.crag : p.stand);

    const near = px > 34 || cam.scale > this.level.leafy;
    const what: View = { seen: view, px, css: cam.scale, light };

    const { level } = this;
    const leafy = cam.scale > level.leafy;
    // First they come on the heart, which is as large as the crown there was; then it shrinks and gets dark.
    const leaves = (cam.scale - level.leafy) / (level.leaves - level.leafy);
    const thins = Math.min(1, Math.max(0, (leaves - 0.2) / 0.8));
    // The shadows, when the picture has left them.
    // (No further than the land goes: then all of it is in one shadow, whichever way it is turned.)
    const dark = { minX: Math.max(box.minX, o.x0), maxX: Math.min(box.maxX, o.x0 + o.w), minY: Math.max(box.minY, o.y0), maxY: Math.min(box.maxY, o.y0 + o.h) };
    // (From a higher sun than there is: short shadows hide little.)
    const high: [number, number, number] = [light.dir[0] * 0.75, light.dir[1] * 0.75, Math.sqrt(1 - 0.5625 * (1 - light.dir[2] ** 2))];
    const cast = casts(light.sun);
    const lay = this.sun.begin(dark, high, cast <= 0, open, `${share.toFixed(2)}|${cam.scale < STEPS.small.none}|${cam.scale < STEPS.wall.far}|${cam.scale > FINE_SHADE}|${light.cave.toFixed(1)}|${light.fog?.turn}|${this.gates.size(cam.scale, dark)}|${this.fine ? Math.round(16 * Math.min(1.1, Math.max(0, leaves))) : 0}`, this.up, f.moving, f.time, px, f.still);
    if (lay.length) {
      this.clearings.shade = true;
      this.dark.stand.use().tex('uStuff', 12, this.dusk.stuff, gl.TEXTURE_2D_ARRAY); // (the leaves along an opening's edge)
      const all = blocks.within(this.sun.box, cam.scale * this.level.far);
      // (A shadow shows no more than a plain shape's.)
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(2, 4);
      // (Never finer than what is drawn, or the land throws shadows on itself.)
      for (const sheet of lay) {
        sheet.lay(this.sun.box, (o.top + 4) * this.up, this.up);
        this.drawGround(this.dark.ground.use().mat4('uView', sheet.matrix), darkOf, this.cornersOf(blocks.patches(all.blocks, null)));
        for (const [kind, t] of this.made) {
          if (this.away(kind, light.cave) || kind === 'fern' || kind === 'web' || kind === 'bower') continue;
          // (They stand still, however their trees sway.)
          this.dusk.sight.set(setFog(this.wind.give(pick(this.dark, t).use()), light.fog), sheet.open).mat4('uView', sheet.matrix).set('uHow', how[0], sized(kind, t), how[2], 0).set('uFull', 0).set('uDug', light.cave).set('uYou', -999, -999).set('uLift', this.up).set('uGrid', ...gridOf(o)).tex('uGround', 0, b.ground).tex('uPaint', 4, b.paint);
          this.backs(!OPEN.has(kind));
          // (The finest crowns throw the shadow of their leaves.)
          if (this.fine && leafy && t.how === 'tree' && t.grow(leaves, SHADED).loose) {
            const stand = (p: Program): Program => this.dusk.sight.set(setFog(this.wind.give(p.use()), light.fog), sheet.open).mat4('uView', sheet.matrix).set('uHow', how[0], sized(kind, t), how[2], 0).set('uDug', light.cave).set('uYou', -999, -999).set('uLift', this.up).set('uGrid', ...gridOf(o)).set('uCards', ...t.along).set('uFull', 1 - thins).tex('uGround', 0, b.ground).tex('uPaint', 4, b.paint);
            stand(this.dark.stand);
            t.each(all, share, t.solid);
            this.backs(false);
            this.dusk.dress(stand(this.first), light).set('uCave', 0).tex('uSpray', 9, this.spray(kind));
            t.each(all, share, t.leafy);
            continue;
          }
          t.each(all, t.how === 'tree' ? share : 1, t.draw, this.fine && t.how === 'tree' ? FULL : PLAIN);
        }
        this.backs(false);
        this.dusk.shadows({ ...what, seen: all }, sheet.open, (p) => setFog(p, light.fog).mat4('uView', sheet.matrix).set('uLift', this.up).set('uGrid', ...gridOf(o)).set('uDug', light.cave).tex('uGround', 0, b.ground));
        this.dusk.sight.set(setFog(this.stairs.dark.use(), light.fog), sheet.open).mat4('uView', sheet.matrix).set('uOpen', sheet.open).set('uDug', light.cave).set('uLift', this.up).set('uGrid', ...gridOf(o)).tex('uGround', 0, b.ground);
        this.stairs.draw(all, PLAIN);
        this.gates.draw(cam.scale, this.sun.box, () => setFog(this.gates.dark.use(), light.fog).mat4('uView', sheet.matrix).set('uLift', this.up).set('uGrid', ...gridOf(o)).tex('uGround', 0, b.ground));
      }
      this.clearings.shade = false;
      gl.disable(gl.POLYGON_OFFSET_FILL);
      f.back();
    }

    const sky = this.life.clouds(f, box, this.wind);
    const common = (p: Program): Program => {
      this.sun.give(p.use(), this.up, cast).set('uCloud', ...sky.cloud).set('uGlint', light.live).set('uFine', f.fine).set('uTown', 1 - (placeOf(o.map)?.glitter ?? 1), placeOf(o.map)?.swept ?? 0, placeOf(o.map)?.shade ?? 0).mat4('uView', cam.matrix).set('uLift', this.up).set('uPx', px).set('uGrid', ...gridOf(o)).set('uDug', light.cave).set('uHouses', within > 0 ? 1 : light.outside).set('uYou', f.you?.[0] ?? -999, f.you?.[1] ?? -999);
      p.tex('uGround', 0, b.ground).tex('uNoise', 2, this.noise).tex('uFar', 3, b.far).tex('uPaint', 4, b.paint);
      this.weather.dress(this.wind.give(p));
      setLight(p, light, cam.eye, f.you, cam.distance);
      setGrey(setLines(p, light), this.grey, light, this.weather.lying, cam.scale, placeOf(o.map)?.grey);
      return p;
    };
    // What stands comes first: it hides much of the ground, which is dear to draw.
    // Near by how deep it all is goes before its colours (FIRST_FS).
    const deep = (p: Program): Program => setFog(p, light.fog).mat4('uView', cam.matrix).set('uLift', this.up).set('uGrid', ...gridOf(o)).set('uDug', light.cave).tex('uGround', 0, b.ground);
    if (near) {
      gl.colorMask(false, false, false, false);
      if (leafy) {
        this.dusk.sight.set(this.dusk.dress(this.wind.give(setFog(this.first.use(), light.fog)).mat4('uView', cam.matrix).set('uLift', this.up).set('uGrid', ...gridOf(o)).set('uYou', f.you?.[0] ?? -999, f.you?.[1] ?? -999).tex('uGround', 0, b.ground).tex('uFar', 3, b.far).tex('uPaint', 4, b.paint), light)).set('uCave', light.cave);
        if (this.fine) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        for (const [kind, t] of this.made) if (t.how === 'tree' && t.grow(leaves).loose) this.first.set('uCards', ...t.along).set('uFull', 1 - thins).set('uHow', how[0], sized(kind, t), how[2], kind === 'rock' ? 0 : sways).tex('uSpray', 9, this.spray(kind)), t.each(view, share, t.leafy);
        if (this.fine) gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      }
      this.dusk.deep(what, deep);
      gl.colorMask(true, true, true, true);
    }
    const quietly = !this.dusk.sight.any, lies = this.weather.none ? Damp.NONE : this.weather.damp === Damp.SNOW ? Damp.SNOW : Damp.ANY;
    const some = (name: string, vs: () => string, fs: () => string, weather = lies): Program => {
      const key = `${name}${weather === Damp.NONE ? '' : weather === Damp.SNOW ? ' in snow' : ' in weather'}`;
      let p = this.calm.get(key);
      if (!p) this.calm.set(key, (p = new Program(gl, key, vs(), fs())));
      return p;
    };
    // (A program that leaves dots out does not know what is hidden before it has worked out its colour. So without loose leaves none is left out there:
    // where crowns open is drawn first, only how deep it is.)
    const { bare } = this;
    let calm = quietly ? some(leafy ? 'things, quiet, leaves' : 'things, quiet', () => quiet(thingVs('stand', false), lies, leafy), () => quiet(leafy ? bare : bare.replace(OPENS, ''), lies, leafy)) : null;
    const shallow = quietly && !leafy && this.clearings.open ? some('things, how deep', () => quiet(thingVs('stand', false), Damp.NONE), () => OPENED_FS, Damp.NONE) : null;
    if (shallow && !(shallow.done && calm!.done)) calm = null;
    const dry = lies === Damp.ANY || this.away('crag', light.cave) ? null : some('things, rock', () => thingVs('drape', true), () => only(lies, rocky(bare)));
    const things = { ...this.things, stand: calm?.done ? calm : this.things.stand, crag: dry?.done ? dry : this.things.crag };
    const opened = calm?.done ? shallow : null;
    const ready = (p: Program, kind: Kind, t: Things): void => void this.dusk.sight.set(this.dusk.dress(common(p), light)).set('uHow', how[0], sized(kind, t), how[2], kind === 'rock' ? 0 : sways).set('uCards', ...t.along).set('uDark', thins).set('uFull', leafy ? 1 - thins : 0);
    if (opened) {
      gl.colorMask(false, false, false, false);
      for (const [kind, t] of this.made) if (t.how === 'tree') ready(opened, kind, t), this.backs(!OPEN.has(kind)), t.each(view, share, t.draw);
      gl.colorMask(true, true, true, true);
    }
    for (const [kind, t] of this.made) {
      if (this.away(kind, light.cave)) continue;
      const laid = opened !== null && t.how === 'tree';
      gl.depthFunc(laid ? gl.EQUAL : gl.LEQUAL), gl.depthMask(!laid);
      const body = pick(things, t);
      ready(body, kind, t);
      this.backs(!OPEN.has(kind));
      const tree = leafy && t.how === 'tree';
      // (The plain shape is as large as the whole crown already: its heart is within that.)
      t.each(view, t.how === 'tree' ? share : 1, tree ? (rank, first, n) => (body.set('uFull', rank === FULL ? 1 - thins : -thins), t.solid(rank, first, n)) : t.draw);
      if (!tree || !t.grow(leaves).loose) continue;
      ready(this.leaves, kind, t);
      this.leaves.tex('uSpray', 9, this.spray(kind));
      this.backs(false);
      gl.depthFunc(gl.EQUAL), gl.depthMask(false);
      t.each(view, share, t.leafy);
      gl.depthFunc(gl.LEQUAL), gl.depthMask(true);
    }
    gl.depthFunc(gl.LEQUAL), gl.depthMask(true);
    this.backs(false);
    if (near) gl.depthFunc(gl.EQUAL), gl.depthMask(false);
    this.dusk.draw(what, (p) => common(p).tex('uPaint', 4, b.paint));
    if (near) gl.depthFunc(gl.LEQUAL), gl.depthMask(true);
    this.dusk.sight.set(this.dusk.dress(common(this.stairs.prog), light)).set('uOpen', within).tex('uPaint', 4, b.paint);
    this.stairs.draw(view);
    this.gates.draw(cam.scale, box, () => this.dusk.dress(common(this.gates.prog), light));
    // (Unit 7 is the fog's.)
    const patches = blocks.patches(seen, cam);
    const { damp } = this.weather;
    // (Who is in a cave, or has just left it, sees into the rock.)
    const { ajar } = this.dusk.sight, shut = light.cave < 0.005 && !this.dusk.sight.dug && ajar <= 0;
    const floor = { far: px <= 40, damp, fine: f.fine, night: light.night > 0.002, within: light.cave > 0.002 || light.outside < 0.998, caves: shut ? Caves.SHUT : ajar >= 1 && this.dusk.plan <= 0 ? Caves.CUT : Caves.ANY };
    for (const [has, pieces] of piecesOf(b.wild, patches, cam.scale > 30, px > 40 ? (Math.min(2, f.fine) as 0 | 1 | 2) : 0)) {
      const ground = this.dusk.floor({ ...floor, has });
      setGrid(this.dusk.sight.set(this.dusk.dress(common(ground), light)), f).tex('uPaint', 4, b.paint).tex('uCells', 5, b.cells).tex('uFlow', 6, b.flow).tex('uSides', 8, b.sides);
      for (const { side, at } of pieces) if (at.length) this.drawGround(ground, side === PATCH ? sheetOf : this.pieceOf(sheetOf, side), Float32Array.from(at, (v, i) => v + (i & 1 ? o.y0 : o.x0)));
    }
    this.gates.lay(cam.scale, box, () => this.dusk.dress(common(this.gates.laid), light));
    const grassy = !!this.grass?.draw(o, cam, (p) => this.dusk.dress(common(p), light).tex('uPaint', 4, b.paint).tex('uCells', 5, b.cells).tex('uFlow', 6, b.flow));
    this.dusk.leaving(what, deep, (p) => common(p).tex('uPaint', 4, b.paint));

    // What is small and moves is drawn on the land, not with it (`air`): when the land rests that costs a tenth.
    // (Not where the land has stepped back: what one sees through it lies over that.)
    const dim = (c: readonly [number, number, number]): [number, number, number] => [c[0] * less, c[1] * less, c[2] * less];
    [this.life.cells, this.life.flow, this.life.paint] = [b.cells, b.flow, b.paint];
    let lives = this.life.place(less < 1 ? { ...f, light: { ...f.light, sun: dim(f.light.sun), sky: dim(f.light.sky), ground: dim(f.light.ground) } } : f, box, seen, b.ground, this.noise!, open, this.wind, this.dusk.sight, known, b.far, this.grey);
    if (less < 1) lives = Math.min(lives, Math.max(f.beat, this.life.draw(f, null)));

    // (Under what is laid on the ground: a way through the mist is still seen.)
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    common(this.mist).set('uBox', box.minX, box.minY, box.maxX, box.maxY).set('uHigh', 0.95 * this.up);
    this.plane.draw();
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    this.dusk.glows(what, common, cam.right, cam.up, [cam.eye.x, cam.eye.y, cam.eye.z]);

    this.layer.draw(f, common);
    const [layer, much] = this.layer.over;
    if (layer) this.dusk.aloft(what, deep, (p) => common(p).tex('uPaint', 4, b.paint), layer, much);
    this.ink.draw(f, b.ground, this.noise!, b.sides, b.cells, this.dusk.sight.ajar, this.dusk.plan, this.dusk.sight, this.dusk.stuff, b.paint);
    f.cloth();
    this.connections.draw(f);
    f.ground();
    this.airy = this.weather.airy(f) || (less >= 1 && this.life.airy);
    this.within = less < 1;
    const beat = f.light.live ? f.beat : Infinity;
    // (From high up water runs slowly.)
    const water = px > 5 && this.waterIn(box, seen) ? beat * (cam.scale > 13 ? 1 : 2) : Infinity;
    const crowns = sways > 0 && light.outside > 0.5 && f.light.live && (grassy || this.woodIn(box)) ? beat : Infinity;
    return this.layer.goes || giving || this.grey !== (f.grey ? 1 : 0) ? 0 : Math.min(lives, sky.wait, this.weather.wait(f), water, crowns);
  }

  airy = false;
  /** The land has stepped back for the rooms under it or over it. */
  private within = false;
  air(f: Frame, depth: WebGLTexture | null): number {
    this.wind.step(f.time, f.light.wind);
    this.wind.single = this.fine > 0;
    const lives = this.within ? Infinity : this.life.draw(f, depth);
    return Math.min(lives, this.weather.airy(f) ? this.weather.air(f, depth, { ground: this.baked!.ground, paint: this.baked!.paint, lift: this.up }) : Infinity);
  }

  private spray(kind: Kind): WebGLTexture | null {
    return this.sprays.get(LEAVES_OF[kind] ?? 'beech') ?? null;
  }

  /** Not to be seen from here: a cave's rock and pillars from under the sky. */
  private away(kind: Kind, cave: number): boolean {
    // (The rock round the caves lies under the ground until somebody is in one or sees down into them.)
    return HOW[kind][0] === 'crag' && cave < 0.005 && this.dusk.sight.ajar <= 0 && !this.dusk.sight.dug;
  }

  private woodIn(b: Box): boolean {
    const o = this.world!;
    for (let y = Math.max(0, Math.floor(b.minY - o.y0)); y <= Math.min(o.h - 1, Math.floor(b.maxY - o.y0)); y++)
      for (let x = Math.max(0, Math.floor(b.minX - o.x0)); x <= Math.min(o.w - 1, Math.floor(b.maxX - o.x0)); x++) if (o.kind[y * o.w + x] === T.FOREST) return true;
    return false;
  }
  /** Water in the picture: 1: it runs, 2: it only stands, 0: none. */
  private waterIn(b: Box, seen: readonly number[]): number {
    const o = this.world!;
    if (!seen.some((c) => this.grown!.wet[c])) return 0;
    let stands = 0;
    const [x0, x1] = [Math.max(0, Math.floor(b.minX - o.x0)), Math.min(o.w - 1, Math.floor(b.maxX - o.x0))];
    const [y0, y1] = [Math.max(0, Math.floor(b.minY - o.y0)), Math.min(o.h - 1, Math.floor(b.maxY - o.y0))];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const is = this.baked!.waters[y * o.w + x]!;
      if (is === 1) return 1;
      if (is) stands = 2;
    }
    return stands;
  }

  private readonly wind = new Wind();
  private readonly clearings: Clearings;
  /** When the land was last drawn, s. */
  private drawn = 0;
  private clear(): void {
    this.baked?.dispose();
    this.stairs.clear();
    this.life.clear();
    this.dusk.clear();
    this.weather.clear();
    for (const t of this.made.values()) t.dispose();
    this.made.clear();
    this.baked = this.grown = this.blocks = this.work = null;
  }
  dispose(): void {
    this.clear();
    this.plane.dispose();
    for (const p of [...(this.painted?.with ?? []), this.mist, this.first, this.leaves, ...this.calm.values(), ...Object.values(this.things), ...Object.values(this.dark)]) p.dispose();
    for (const m of [...this.sheets, ...this.pieces.values()]) m.dispose();
    this.sun.dispose();
    this.stairs.dispose();
    this.gates.dispose();
    this.connections.dispose();
    this.ink.dispose();
    this.clearings.dispose();
    this.grass?.dispose();
    this.layer.dispose();
    this.life.dispose();
    this.dusk.dispose();
    this.weather.dispose();
    for (const t of this.sprays.values()) this.gl.deleteTexture(t);
    if (this.noise) this.gl.deleteTexture(this.noise);
  }
}
let made: Shapes | null = null;
export const land: MakeStyle = (h) => new Land(h);
