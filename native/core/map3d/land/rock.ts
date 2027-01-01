// What a cave is made of and what light it has. Each land has its own rock
// and its own kind of cave (../atlas-lands.ts), so that Moria, Goblin-town, a
// troll's warren and a barrow are told apart; and a cave has light only where
// its words say that something burns or glows. Pure.

import { type Land, LANDS } from '../atlas-lands';
import { landOf } from '../atlas';
import { DX, DY, burns } from './crossing';
import { NEXT, SIDE, T, type World } from '../world';
import { STUFF } from './dusk/matter';
import { flat, tells } from '../told';

/** Kinds of cave: as the land's (`Caves`), and two that a room's own name gives. */
export const KIND = { natural: 0, earth: 1, dug: 2, limestone: 3, ice: 4, hewn: 5, laid: 6, sewer: 7 } as const;
type KindName = keyof typeof KIND;
const GRAVE = /\b(barrows?|cairns?|tombs?|crypts?|catacombs?|burial|graves?|mausoleum)\b/i;
const SEWER = /\bsewers?\b/i;

type Rgb = readonly [number, number, number];
/** What the kind does to the land's own rock. */
const TINT: Record<KindName, (c: Rgb) => Rgb> = {
  natural: (c) => c,
  earth: ([r, g, b]) => [r * 0.55 + 0.19, g * 0.55 + 0.135, b * 0.55 + 0.085],
  dug: ([r, g, b]) => [r * 1.2, g * 0.98, b * 0.76],
  limestone: ([r, g, b]) => [r * 1.12, g * 1.08, b],
  hewn: ([r, g, b]) => [r * 0.96, g, b * 1.05],
  ice: ([r, g, b]) => [0.24 + r * 0.14, 0.35 + g * 0.16, 0.48 + b * 0.18],
  laid: ([r, g, b]) => [r * 0.96, g * 1.02, b * 0.96],
  sewer: () => [0.36, 0.42, 0.32],
};
/** In the shaders' light: no land's so dark that one cannot read the map, none so pale that it is no cave. */
function shown(c: Rgb): Rgb {
  const grey = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
  const to = 0.215 + (grey * 0.5 - 0.215) * 0.6;
  // (A hue one knows it by, not a flood of it: the strong ones are held most, and blue, which the cold gleam makes bluer.)
  const far = Math.max(...c.map((v) => Math.abs(v / grey - 1)));
  const much = (c[2] > c[0] ? 0.62 : 1.15) / (1 + 1.5 * far);
  return c.map((v) => to * (1 + much * (v / grey - 1))) as unknown as Rgb;
}

const looks: { kind: number; rock: Rgb }[] = [];
const known = new Map<string, number>();
function lookAs(land: Pick<Land, 'rock' | 'caves'>, kind: KindName): number {
  const key = kind === 'sewer' ? kind : `${kind} ${land.rock.join()}`;
  let i = known.get(key);
  if (i === undefined) {
    known.set(key, (i = looks.length));
    looks.push({ kind: KIND[kind], rock: shown(TINT[kind](land.rock)) });
  }
  return i;
}
for (const l of LANDS) for (const k of [l.caves, 'laid', 'sewer'] as const) lookAs(l, k);
/** How many there are: they go in five bits. */
export const LOOKS = looks.length;
/** A bit for each that was cut or laid, and so has even walls. */
export const EVEN = looks.reduce((a, l, i) => a | (l.kind >= KIND.hewn ? 1 << i : 0), 0);

/** Which rock a room lies in. */
export function lookOf(o: World, r: number): number {
  const land = landOf(o.atlas, r);
  const name = o.map.names[r]!;
  return lookAs(land, SEWER.test(name) ? 'sewer' : land.id === 'barrow-downs' || GRAVE.test(name) ? 'laid' : land.caves);
}
export const kindOf = (o: World, r: number): number => looks[lookOf(o, r)]!.kind;

/** What shines in a rough cave: nothing, a fire on its floor, what glows on its walls, crystals; from TORCH on: a torch on that side (N S E W). */
export const SHINE = { NONE: 0, FIRE: 1, MOSS: 2, CRYSTAL: 3, TORCH: 4 } as const;
const GLOWS = /\b(glow\w*|phosphor\w*|\w*luminous|\w*luminesc\w*|light (emitted|given)|dim light of|lit by|faint light|shimmer\w*)\b/i;
const MOSS = /\b(fung\w+|mushrooms?|toadstools?|lichens?|moss(es)?)\b/i;
const CRYSTAL = /\b(crystals?|gems?|quartz)\b/i;
/** 1: what grows there glows, 2: crystals do. */
const glow = tells('glow', (d, name) => {
  const all = flat(`${name}. ${d}`).split(/[.;!?]/).filter((s) => GLOWS.test(s));
  return all.some((s) => MOSS.test(s)) ? 1 : all.some((s) => CRYSTAL.test(s)) ? 2 : 0;
});
export function shineOf(o: World, r: number): number {
  const says = burns(o.map, r);
  if (says === 'fire') return SHINE.FIRE;
  if (says === 'torch') return torchesOf(o, r).length ? SHINE.TORCH + torchesOf(o, r)[0]! : SHINE.NONE;
  return [SHINE.NONE, SHINE.MOSS, SHINE.CRYSTAL][glow(o.map, r)]!;
}
/** Is there a wall on that side? (Not where one comes in from the room beside, though nobody goes out there: grow.ts.) */
const walled = (o: World, r: number, d: number): boolean => {
  const to = o.room[(o.map.y[r]! + DY[d]! - o.y0) * o.w + o.map.x[r]! + DX[d]! - o.x0] ?? -1;
  const back = to < 0 ? 0 : o.side[to * 4 + (d ^ 1)]!;
  return (o.side[r * 4 + d]! & 7) === SIDE.WALL && !(back & NEXT && (back & 7) !== SIDE.WALL);
};
/** The walls of a rough cave that a torch hangs on, the one that is seen best first; ../live.ts puts them there. */
export const torchesOf = (o: World, r: number): number[] => (burns(o.map, r) === 'torch' ? [0, 2, 3, 1].filter((d) => walled(o, r, d)).slice(0, 1) : []);
/** Where in the room the fire burns, and how far from the middle and along its wall a torch hangs. */
export const FIRE_AT = [0.72, 0.7] as const;
export const TORCH_AT = [0.37, 0.22] as const;
export const torchSpot = (d: number): [number, number] => [0.5 + DX[d]! * TORCH_AT[0] + (d < 2 ? TORCH_AT[1] : 0), 0.5 + DY[d]! * TORCH_AT[0] + (d < 2 ? 0 : TORCH_AT[1])];

/** Tones (grow.ts) of the rock round a cave: ROUGH, HEWN and PILLAR + its look; + HOT in the light of lava. */
export const ROCKS = { ROUGH: 64, HEWN: 128, PILLAR: 160, HOT: 256 } as const;
export const isTunnel = (o: World, r: number): boolean => o.map.terrain[r] !== T.CAVERN;

const n3 = (c: Rgb): string => `vec3(${c.map((v) => v.toFixed(4)).join(', ')})`;
/** The light in a cave that is cut open, as one sees it from under the sky: of the same hour as the land and always less. (Without the sky's blue: a floor is no water.) After LIGHT_GLSL. */
export const UNDER_GLSL = /* glsl */ `
vec3 underLight() { return dot(uSkyCol * 0.60 + uSunCol * 0.085, vec3(0.30, 0.59, 0.11)) * mix(vec3(1.18, 1.0, 0.80), vec3(0.92, 0.96, 1.08), uNow.x) * mix(1.0, 0.80, uNow.x); }
vec3 underRock(vec3 a) { return mix(a, dot(a, vec3(0.3, 0.59, 0.11)) * vec3(1.10, 1.0, 0.86), 0.22); }
`;
/** `ROCK` and `CAVE_KIND` by look; what each kind does to a wall and to a floor. */
export const ROCK_GLSL = /* glsl */ `
const vec3 ROCK[${looks.length}] = vec3[${looks.length}](${looks.map((l) => n3(l.rock)).join(', ')});
const int CAVE_KIND[${looks.length}] = int[${looks.length}](${looks.map((l) => l.kind).join(', ')});
// What the lantern shows of a rock: less of its hue, so that its own warm light is what one sees near by.
vec3 byLantern(vec3 a) { return mix(a, dot(a, vec3(0.3, 0.59, 0.11)) * vec3(1.10, 1.0, 0.84), 0.6); }
float rockHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
`;
export const FLOOR_GLSL = /* glsl */ `
/** How near the walls of its room a place on a cave's floor is: 0 in the middle, 1 at one of them (and round where one ends). f: where in the room, from its middle. */
float atWalls(vec2 f, ivec2 ci, ivec4 ways, float ragged) {
  vec4 to = vec4(0.5 - f.y, 0.5 + f.y, 0.5 - f.x, 0.5 + f.x) + 2.0 * vec4(greaterThan(ways, ivec4(0)));
  // (The room beside may have a wall that ends at the corner between them.)
  ivec2 s = ivec2(f.x > 0.0 ? 1 : -1, f.y > 0.0 ? 1 : -1), most = ivec2(uGrid.zw) - 1;
  ivec2 my = ivec2(f.y > 0.0 ? 0 : 1, f.x > 0.0 ? 2 : 3);
  bool ends = false;
  if (ways[my.x] != 0 && ways[my.y] != 0) ends = (int(texelFetch(uSides, clamp(ci + ivec2(s.x, 0), ivec2(0), most), 0)[my.x] * 255.0 + 0.5) & 7) == 0 || (int(texelFetch(uSides, clamp(ci + ivec2(0, s.y), ivec2(0), most), 0)[my.y] * 255.0 + 0.5) & 7) == 0;
  float corner = ends ? length(0.5 - abs(f)) : 9.0;
  vec4 in_ = max(0.40 - to, 0.0);
  return clamp((max(length(in_), 0.40 - corner) - 0.05 + ragged) / 0.32, 0.0, 1.0);
}
/**
 * The trodden floor of a rough cave. at: where; b, c: two noises; edge: atWalls; grain: how fine a texture is asked for, one room to one;
 * n: how it lies. What it is of is each kind's own, and all of them are worn where one walks and full of rubble along the walls.
 */
vec3 caveFloor(int look, vec2 at, vec4 a, vec4 b, vec4 c, float edge, float grain, float near, inout vec3 n) {
  int kind = CAVE_KIND[look];
  vec3 rock = ROCK[look], col;
  vec2 q = at + (b.rg - 0.5) * 0.05 + (a.rg - 0.5) * 0.22;
  // (One look for what it is made of, one for what lies along the walls.)
  bool soft = kind == ${KIND.earth} || kind == ${KIND.dug}, laid = kind >= ${KIND.laid};
  float s = kind == ${KIND.sewer} ? 1.30 : laid ? 1.05 : kind == ${KIND.hewn} ? 0.62 : soft ? 0.95 : 0.40;
  float layer = kind == ${KIND.laid} ? ${STUFF.FLAG}.0 : kind == ${KIND.hewn} ? ${STUFF.ASHLAR}.0 : soft ? ${STUFF.EARTH}.0 : ${STUFF.COBBLE}.0;
  vec4 m = textureLod(uStuff, vec3((laid || kind == ${KIND.hewn} ? at + (b.rg - 0.5) * 0.03 : q) * s, layer), max(0.0, grain + log2(s)));
  // Grit, and stones that have come down along the walls. (Asked for only where some lie.)
  float grit = smoothstep(0.42, 0.95, edge + (b.b - 0.5) * 0.30 + (c.b - 0.5) * 0.25) * (laid || kind == ${KIND.hewn} ? 0.55 : 0.9);
  vec4 r = grit > 0.0 ? textureLod(uStuff, vec3(at.yx * 1.45, ${STUFF.EARTH}.0), max(0.0, grain + 0.54)) : vec4(0.5, 0.5, c.b, 0.0);
  // (Held back: the noises have hard edges, and a floor of patches is a carpet.)
  float broad = 0.5 + 0.5 * (a.b * 0.7 + b.b * 0.3 - 0.5);
  float joint = smoothstep(0.66, 0.42, m.b);
  // Trodden smooth: pale dust in the joints.
  float worn = smoothstep(0.75, 0.10, edge + (b.a - 0.5) * 0.22);
  float lean = 0.55;
  if (soft) {
    col = rock * (0.50 + 0.86 * m.b) * mix(vec3(0.80, 0.76, 0.72), vec3(1.16, 1.12, 1.05), smoothstep(0.30, 0.70, broad + 0.35 * (worn - 0.5)));
    if (kind == ${KIND.earth}) col = mix(col, vec3(0.30, 0.275, 0.235) * (0.7 + 0.5 * m.a), 0.55 * near * step(0.94, m.a)); // small stones in it
    // (Gouged out and never made even; and what has been spilt there.)
    else col = mix(col * (1.0 - 0.14 * smoothstep(0.35, 0.70, b.a)), vec3(0.075, 0.042, 0.028), 0.50 * smoothstep(0.50, 0.85, a.a));
    lean = 1.1;
  } else if (laid) {
    vec3 damp = kind == ${KIND.sewer} ? vec3(0.050, 0.072, 0.034) : vec3(0.066, 0.082, 0.040);
    col = rock * (0.44 + 0.72 * m.b) * (0.84 + 0.32 * m.a);
    // Moss in the joints, and out over the stones where nobody walks.
    col = mix(col, damp * (0.6 + 0.8 * r.b), 0.80 * max(joint * smoothstep(0.40, 0.60, a.a + 0.2 * edge), smoothstep(0.60, 0.80, a.a + 0.28 * edge)));
  } else if (kind == ${KIND.hewn}) {
    // Cut even, in long courses; the chisel's strokes across them.
    float stroke = abs(fract((m.a > 0.5 ? at.x : at.y) * 26.0 + b.b * 1.5) - 0.5);
    col = rock * (0.56 + 0.62 * m.b) * (0.90 + 0.20 * m.a) * (1.0 - 0.16 * near * (1.0 - worn) * smoothstep(0.2, 0.5, stroke));
    lean = 0.4;
  } else if (kind == ${KIND.ice}) {
    // Blue ice with white cracks, snow blown up along the walls.
    col = rock * mix(vec3(0.62, 0.78, 0.92), vec3(1.05, 1.08, 1.08), broad) + vec3(0.055, 0.070, 0.080) * joint * near * smoothstep(0.35, 0.70, a.a * 0.6 + b.b * 0.4);
    r.b = r.b * 0.3 + 0.75; r.a = 0.0;
    lean = 0.25;
  } else {
    // Slabs of the living rock, cracked: some of the cracks are long and dark, most of them shut.
    float open_ = joint * smoothstep(0.40, 0.62, a.a * 0.7 + b.a * 0.3 + 0.25 * edge);
    col = rock * (0.74 + 0.24 * m.a) * (0.80 + 0.42 * broad) * (1.0 - 0.52 * open_);
    if (kind == ${KIND.limestone}) {
      // Water has run and left its lime, step by step.
      float step_ = fract(broad * 7.0 + c.b * 0.12);
      col = mix(col, vec3(0.36, 0.33, 0.265) * (0.80 + 0.35 * step_), smoothstep(0.44, 0.60, a.b * 0.5 + b.a * 0.5) * 0.75);
      n.xy += (a.rg - 0.5) * smoothstep(0.85, 1.0, step_) * 0.5 * near;
    }
    lean = 0.35 + 0.5 * open_;
  }
  vec3 dust = rock * mix(1.06, 1.16, b.b) * (0.86 + 0.24 * r.b);
  col = mix(col, dust, worn * (laid ? 0.22 : soft ? 0.30 : 0.42));
  n.xy += (m.rg - 0.5) * lean * near * (1.0 - 0.5 * worn);
  // Warm and pale where one walks, cold beside it, and wet where water has come down the walls.
  float wet = smoothstep(0.56, 0.70, a.b * 0.55 + b.a * 0.45 + 0.10 * edge) * (1.0 - 0.75 * worn);
  col *= mix(vec3(0.84, 0.92, 1.04), vec3(1.20, 1.09, 0.95), smoothstep(0.15, 0.95, worn)) * (1.0 - 0.38 * wet);
  n.xy *= 1.0 - 0.6 * wet;
  vec3 fallen = rock * (0.50 + 0.74 * r.b) * mix(1.0, 1.45, step(0.94, r.a));
  col = mix(col, fallen, grit * near);
  n.xy += (r.rg - 0.5) * 1.1 * grit * near;
  return col;
}
// The rock a cave lies in, cut through: crags and long beds of stone, less of them the farther from any room, and past that the dark.
vec3 massif(vec3 p, float far, float grain, float near, vec4 a, vec4 b) {
  vec2 q = p.xy + (a.rg - 0.5) * 0.5;
  // (Two sizes of it, turned each its own way, or it would be a wall somebody has built.)
  vec4 m = textureLod(uStuff, vec3(mat2(0.13, 0.08, -0.08, 0.13) * q + (b.rg - 0.5) * 0.05, ${STUFF.EARTH}.0), max(0.0, grain - 2.7));
  m = mix(m, textureLod(uStuff, vec3(mat2(0.22, -0.31, 0.31, 0.22) * q, ${STUFF.RUBBLE}.0), max(0.0, grain - 1.4)), 0.38);
  // (Beds that lie aslant, bent as the rock was.)
  float bed = q.x * 0.42 + q.y * 0.78 + (a.b - 0.5) * 2.1 + (b.b - 0.5) * 0.18, lies = fract(bed), step_ = smoothstep(0.0, 0.10, lies) * smoothstep(1.0, 0.55, lies);
  vec3 n = normalize(vec3((m.rg - 0.5) * 1.5 * near + (b.rg - 0.5) * 0.5 + vec2(0.10, 0.24) * (0.5 - lies), 1.0));
  vec3 rock = vec3(0.196, 0.186, 0.176) * (0.22 + 1.05 * m.b) * (0.50 + 0.75 * step_) * (0.86 + 0.28 * b.b);
  float lost = 0.16 + 1.45 * exp(-0.85 * max(0.0, far - 0.2));
  return rock * (vec3(0.30, 0.335, 0.42) * (0.10 + 0.90 * max(0.0, dot(n, normalize(vec3(-0.45, 0.55, 0.62))))) * lost + lantern(p, n) * 0.40) + vec3(0.0030, 0.0035, 0.0045);
}
// The light of a rough cave's own fire, torch, moss or crystals; w what shines (SHINE), f where in that room.
vec3 caveShine(int w, vec2 f, vec4 b, vec4 c, float t) {
  if (w == ${SHINE.NONE}) return vec3(0.0);
  if (w == ${SHINE.MOSS}) {
    vec2 e = abs(f - 0.5);
    float at = smoothstep(0.10, 0.46, max(e.x, e.y) + (b.b - 0.5) * 0.3) * smoothstep(0.75, 0.45, max(e.x, e.y));
    return vec3(0.36, 1.05, 0.42) * at * (0.8 + 2.6 * smoothstep(0.52, 0.72, c.b));
  }
  if (w == ${SHINE.CRYSTAL}) {
    float r = length(f - vec2(0.26, 0.74));
    return vec3(0.75, 1.55, 2.3) * (1.0 / (0.6 + 7.0 * r * r) - 0.14) * smoothstep(1.0, 0.4, r);
  }
  vec2 at = vec2(${FIRE_AT.join(', ')});
  if (w >= ${SHINE.TORCH}) at = ${[0, 1, 2].map((d) => `w == ${SHINE.TORCH + d} ? vec2(${torchSpot(d).map((v) => v.toFixed(2)).join(', ')}) : `).join('')}vec2(${torchSpot(3).map((v) => v.toFixed(2)).join(', ')});
  float r = length(f - at);
  return vec3(2.3, 1.05, 0.36) * (1.0 / (0.55 + 5.4 * r * r) - 0.16) * smoothstep(1.0, 0.45, r) * (0.94 + 0.06 * sin(t * 7.3 + at.x * 9.0));
}
`;
