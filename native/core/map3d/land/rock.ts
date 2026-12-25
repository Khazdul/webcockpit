// What a cave is made of and what light it has. Each land has its own rock
// and its own kind of cave (../atlas-lands.ts), so that Moria, Goblin-town, a
// troll's warren and a barrow are told apart; and a cave has light only where
// its words say that something burns or glows. Pure.

import { type Land, LANDS } from '../atlas-lands';
import { landOf } from '../atlas';
import { DX, DY, burns } from './crossing';
import { SIDE, T, type World } from '../world';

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
export function shineOf(o: World, r: number): number {
  const says = burns(o.map, r);
  if (says === 'fire') return SHINE.FIRE;
  if (says === 'torch') return torchesOf(o, r).length ? SHINE.TORCH + torchesOf(o, r)[0]! : SHINE.NONE;
  const all = `${o.map.names[r]!}. ${o.map.descs[r]!}`.replace(/\s+/g, ' ').split(/[.;!?]/).filter((s) => GLOWS.test(s));
  return all.some((s) => MOSS.test(s)) ? SHINE.MOSS : all.some((s) => CRYSTAL.test(s)) ? SHINE.CRYSTAL : SHINE.NONE;
}
/** The walls of a rough cave that a torch hangs on, the one that is seen best first; ../live.ts puts them there. */
export const torchesOf = (o: World, r: number): number[] => (burns(o.map, r) === 'torch' ? [0, 2, 3, 1].filter((d) => (o.side[r * 4 + d]! & 7) === SIDE.WALL).slice(0, 1) : []);
/** Where in the room the fire burns, and how far from the middle and along its wall a torch hangs. */
export const FIRE_AT = [0.72, 0.7] as const;
export const TORCH_AT = [0.37, 0.22] as const;
export const torchSpot = (d: number): [number, number] => [0.5 + DX[d]! * TORCH_AT[0] + (d < 2 ? TORCH_AT[1] : 0), 0.5 + DY[d]! * TORCH_AT[0] + (d < 2 ? 0 : TORCH_AT[1])];

/** Tones (grow.ts) of the rock round a cave: ROUGH, HEWN and PILLAR + its look; + HOT in the light of lava. */
export const ROCKS = { ROUGH: 64, HEWN: 128, PILLAR: 160, HOT: 256 } as const;
export const isTunnel = (o: World, r: number): boolean => o.map.terrain[r] !== T.CAVERN;

const n3 = (c: Rgb): string => `vec3(${c.map((v) => v.toFixed(4)).join(', ')})`;
/** `ROCK` and `CAVE_KIND` by look; what each kind does to a wall and to a floor. */
export const ROCK_GLSL = /* glsl */ `
const vec3 ROCK[${looks.length}] = vec3[${looks.length}](${looks.map((l) => n3(l.rock)).join(', ')});
const int CAVE_KIND[${looks.length}] = int[${looks.length}](${looks.map((l) => l.kind).join(', ')});
// What the lantern shows of a rock: less of its hue, so that its own warm light is what one sees near by.
vec3 byLantern(vec3 a) { return mix(a, dot(a, vec3(0.3, 0.59, 0.11)) * vec3(1.10, 1.0, 0.84), 0.6); }
float rockHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
`;
export const FLOOR_GLSL = /* glsl */ `
// The trodden floor of a rough cave; a, b, c three noises, coarse to fine.
vec3 caveFloor(int look, vec2 at, vec4 a, vec4 b, vec4 c, float near, inout vec3 n) {
  int kind = CAVE_KIND[look];
  vec3 col = ROCK[look] * mix(0.55, 1.30, a.b * 0.45 + b.b * 0.55);
  if (kind == ${KIND.earth}) {
    // Trodden earth, darker where it is damp, with small stones in it.
    col = mix(col, col * vec3(0.62, 0.58, 0.55), smoothstep(0.42, 0.62, a.a));
    col = mix(col, vec3(0.27, 0.25, 0.22), 0.35 * near * smoothstep(0.66, 0.80, c.b) * smoothstep(0.50, 0.60, b.a));
  } else if (kind == ${KIND.dug}) {
    // Gouged out and never made even: pits and filth.
    col *= 1.0 - 0.45 * smoothstep(0.52, 0.66, b.a) * mix(0.6, 1.0, near);
    col = mix(col, vec3(0.085, 0.066, 0.042), 0.55 * smoothstep(0.50, 0.70, a.a));
  } else if (kind == ${KIND.hewn}) {
    // Cut even: the chisel's rows, one way here and the other way there.
    // (Short strokes in patches, worn away where one walks.)
    vec2 q = at * 2.3 + (a.rg - 0.5) * 1.6 + (b.rg - 0.5) * 0.25, id = floor(q);
    float h = rockHash(id), run = h > 0.5 ? q.x + q.y * 0.35 : q.y - q.x * 0.35, over = h > 0.5 ? q.y - q.x * 0.35 : q.x + q.y * 0.35;
    float row = abs(fract(run * 5.5) - 0.5), worn = smoothstep(0.40, 0.62, b.a) * smoothstep(0.5, 0.36, abs(fract(over * 2.0 + 0.37 * floor(run * 5.5)) - 0.5));
    col *= (0.94 + 0.12 * h) * (1.0 - 0.26 * near * worn * smoothstep(0.26, 0.46, row));
    n.xy += (h > 0.5 ? vec2(1.0, 0.35) : vec2(-0.35, 1.0)) * (row - 0.25) * 0.25 * near * worn;
  } else if (kind >= ${KIND.laid}) {
    // Slabs that somebody laid, long ago, and what has grown between them.
    vec2 q = at * vec2(3.0, 3.0) + (b.rg - 0.5) * 0.22;
    q.x += 0.5 * mod(floor(q.y), 2.0);
    vec2 j = abs(fract(q) - 0.5);
    float h = rockHash(floor(q)), joint = smoothstep(0.40, 0.48, max(j.x, j.y));
    col *= (0.78 + 0.44 * h) * (1.0 - 0.55 * joint * mix(0.5, 1.0, near));
    col = mix(col, kind == ${KIND.sewer} ? vec3(0.070, 0.095, 0.040) : vec3(0.080, 0.090, 0.055), 0.6 * smoothstep(0.50, 0.68, a.a + 0.25 * joint));
    n.xy += (h - 0.5) * 0.14 * near;
  } else if (kind == ${KIND.ice}) col = mix(col, vec3(0.27, 0.34, 0.41), smoothstep(0.44, 0.62, b.a) * 0.7);
  // (Pale where water has run and left its lime.)
  else if (kind == ${KIND.limestone}) col = mix(col, vec3(0.38, 0.35, 0.28), smoothstep(0.46, 0.64, b.a) * 0.6);
  return col;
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
  return vec3(2.3, 1.05, 0.36) * (1.0 / (0.55 + 7.0 * r * r) - 0.16) * smoothstep(1.0, 0.5, r) * (0.94 + 0.06 * sin(t * 7.3 + at.x * 9.0));
}
`;
