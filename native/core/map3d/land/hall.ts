// The halls hewn in the rock (HALL, core/map3d/halls.ts) as the landscape has
// them: from outside low rock like any cave; when one is in it, open from
// above: a floor of dressed stone, straight walls with a ledge, pillars in the
// large ones, torches. A hobbit's hole has boards and walls of clay. Pure.

import { DIR_COUNT } from '../../../../src/map/model';
import { MOUND, isSmial } from '../earth';
import { perilOf } from '../peril';
import { CAVE, HALL, OUTSIDE, SIDE, T, type World } from '../world';
import { DX, DY, burns } from './crossing';
import { FIRE_AT } from './rock';
import { tells } from '../told';

/**
 * The one exception to the rule that nothing is told by a room's own name in
 * this map alone: the map calls these a cavern, their words call them a hall
 * and an avenue of granite and marble, and the owner wants them paved
 * (2026-12-25). Those two, no others. In a map where nothing has the
 * names they are caves like the rest: nothing breaks, and halls.test.ts says so.
 */
export const PAVED = { hall: /^First Hall of Moria$/, way: /^(Bend in )?Durin's Way$/ } as const;
/** A cave on the map that the landscape has as a hall. (Only the landscape: `World.inside` stays, and so do its ways up and down and its signs.) */
export const paved = (o: World, r: number): boolean => o.inside[r] === CAVE && !o.earth[r] && (PAVED.hall.test(o.map.names[r]!) || PAVED.way.test(o.map.names[r]!)) && perilOf(o.map, r) < 0;
export const isHall = (o: World, r: number): boolean => o.inside[r] === HALL || paved(o, r);

/** What a hall is laid with. */
export const FLOOR = { GREY: 0, DARK: 1, PALE: 2, BOARDS: 3 } as const;

const DARK = /\b(obsidian|black\w*|ebony|basalt|onyx|jet|iron|foul|dreadful)\b/i;
const PALE = /\b(marble|alabaster|white|crystal|silver|mithril|limestone|glittering)\b/i;
const NARROW = /\b(passage\w*|corridor|hallway|tunnel|stair\w*|steps|closet|niche|alcove|cell|nook|shaft|chimney|ledge|crevice|crawl\w*|storage|store ?room|landing|doorway|bend|intersection|junction)\b/i;
const GREAT = /\b(great|hall|halls|throne\w*|temple|court|chamber of|ceremonial|audience|avenue|dome|rotunda|assembly|banquet\w*|gallery|cathedral|vaulted|concourse|antechamber|city|market|square)\b/i;
const DEAD = /\b(ruin\w*|abandoned|deserted|decayed|disused|collapsed|blackened|dreadful|pitch black|tomb|crypt|grave|forsaken|toppled)\b/i;

/** Its words say that no light burns there. */
const UNLIT = /\b(dark(ness)?|gloom\w*|blackness|broken lanterns|lanterns?\b[^.]{0,60}\b(broken|useless))\b/i;

/** 1: of dark stone, 2: of pale, 4: no light burns there. */
const stone = tells('floor', (d) => (/\b(obsidian|basalt|black (stone|marble|rock)|ebony)\b/i.test(d) ? 1 : 0) | (/\b(marble|alabaster|white stone)\b/i.test(d) ? 2 : 0) | (UNLIT.test(d) ? 4 : 0));

function laid(o: World, r: number): number {
  const name = o.map.names[r]!;
  if (PALE.test(name)) return FLOOR.PALE;
  if (DARK.test(name)) return FLOOR.DARK;
  const is = stone(o.map, r);
  return is & 1 ? FLOOR.DARK : is & 2 ? FLOOR.PALE : FLOOR.GREY;
}
const FLOORS = new WeakMap<World, Uint8Array>();
/** The floor of every hall: rooms of a name that hang together have the same, and a hobbit's hole is one all through. */
function floors(o: World): Uint8Array {
  let out = FLOORS.get(o);
  if (out) return out;
  FLOORS.set(o, (out = new Uint8Array(o.map.roomCount)));
  const { map } = o;
  const seen = new Uint8Array(map.roomCount);
  for (let s = 0; s < map.roomCount; s++) {
    if (seen[s] || !isHall(o, s)) continue;
    // (What is paved by its name is one road, wherever it goes on; and the halls beside keep the floors they had.)
    const road = paved(o, s);
    const all = road ? [...map.names.keys()].filter((r) => paved(o, r)) : [s];
    for (const r of all) seen[r] = 1;
    for (let q = 0; q < all.length; q++) {
      for (let k = map.outStart[all[q]! * DIR_COUNT]!; k < map.outStart[all[q]! * DIR_COUNT + 6]!; k++) {
        const to = map.outTo[k]!;
        if (!seen[to] && !road && o.inside[to] === HALL) (seen[to] = 1), all.push(to);
      }
    }
    const holes = all.filter((r) => isSmial(o.map, r)).length;
    if (holes * 8 >= all.length) {
      for (const r of all) out[r] = FLOOR.BOARDS;
      continue;
    }
    const by = new Map<string, number[]>();
    for (const r of all) (by.get(map.names[r]!) ?? by.set(map.names[r]!, [0, 0, 0]).get(map.names[r]!)!)[laid(o, r)]!++;
    for (const r of all) {
      const n = by.get(map.names[r]!)!;
      out[r] = isSmial(o.map, r) ? FLOOR.BOARDS : n.indexOf(Math.max(...n));
    }
  }
  return out;
}
export const floorOf = (o: World, r: number): number => floors(o)[r]!;
/** A hobbit's hole. */
export const smial = (o: World, r: number): boolean => floorOf(o, r) === FLOOR.BOARDS;
const isRoad = (o: World, r: number): boolean => o.map.terrain[r] === T.ROAD || o.map.terrain[r] === T.CITY || /\b(avenue|road|way)\b/i.test(o.map.names[r]!);
/** Wide and high, with pillars. */
export function great(o: World, r: number): boolean {
  if (smial(o, r)) return false;
  const name = o.map.names[r]!;
  return isRoad(o, r) || (GREAT.test(name) && !NARROW.test(name));
}

const wall = (o: World, r: number, d: number): boolean => (o.side[r * 4 + d]! & 7) === SIDE.WALL;
/** The side a torch hangs on (N S E W), or -1. The words of the room first; else one here and there where somebody lives. */
export function torchOn(o: World, r: number, luck: number): number {
  // (The north wall is the one that is seen best.)
  const d = [0, 3, 2, 1].find((k) => wall(o, r, k)) ?? -1;
  if (d < 0) return -1;
  const says = burns(o.map, r);
  if (says === 'torch') return d;
  if (says === 'fire' || DEAD.test(o.map.names[r]!) || (paved(o, r) && stone(o.map, r) & 4)) return -1;
  return luck < (great(o, r) ? 0.5 : 0.3) ? d : -1;
}

/** How far from the wall's middle it hangs: beside the pillar, where one stands there. */
export const torchAlong = (o: World, r: number): number => (pillarsOf(o, r, 0).length === 2 ? ALONG : 0);
const ALONG = 0.24;

/** What the ground's shader is told of a cell: 64, the floor, 4 for a great one, 8 x the torch's side + 1 (5: a fire), 128 when it hangs beside the middle. */
export const hallCell = (o: World, r: number, luck: number): number => (isHall(o, r) ? 64 | floorOf(o, r) | (great(o, r) ? 4 : 0) | ((burns(o.map, r) === 'fire' ? 5 : torchOn(o, r, luck) + 1) << 3) | (torchAlong(o, r) ? 128 : 0) : 0);

/** Where the pillars of a hall stand: x, y, how wide; from the room's south-west corner. */
export function pillarsOf(o: World, r: number, luck: number): [number, number, number][] {
  if (!great(o, r)) return [];
  const open = [0, 1, 2, 3].filter((d) => !wall(o, r, d));
  const straight = open.length === 2 && open[0]! >> 1 === open[1]! >> 1;
  if (isRoad(o, r) || straight) {
    // One on each side of the way through; in a bend and at a crossing the four corners.
    if (!straight) return [0.2, 0.8].flatMap((x) => [0.2, 0.8].map((y): [number, number, number] => [x, y, 0.06]));
    return [0.19, 0.81].map((s) => (open[0] === 0 ? [s, 0.5, 0.065] : [0.5, s, 0.065]));
  }
  // Four, or two at the side one does not come in by.
  if (luck < 0.65 || open.length > 2) return [[0.23, 0.23, 0.07], [0.77, 0.23, 0.07], [0.23, 0.77, 0.07], [0.77, 0.77, 0.07]];
  const d = [0, 1, 2, 3].find((k) => wall(o, r, k)) ?? 0;
  return [-0.23, 0.23].map((s) => [0.5 + DX[d]! * 0.26 + (d < 2 ? s : 0), 0.5 + DY[d]! * 0.26 + (d < 2 ? 0 : s), 0.07]);
}

/** How a thing that looks south is turned to look N S E W. */
export const TURN = [Math.PI, 0, Math.PI / 2, -Math.PI / 2] as const;
/** The side of a hobbit's hole where its round door is, or -1: to the open first, else where a way leads that is drawn elsewhere. */
export function doorOf(o: World, r: number): number {
  const to = [0, 1, 2, 3].map((d) => (o.map.z[r] === 0 ? (o.room[(o.map.y[r]! + DY[d]! - o.y0) * o.w + o.map.x[r]! + DX[d]! - o.x0] ?? -1) : -1));
  const away = (d: number): boolean => to[d]! < 0 || o.earth[to[d]!] !== MOUND;
  return [1, 2, 3, 0].find((d) => !wall(o, r, d) && to[d]! >= 0 && o.inside[to[d]!] === OUTSIDE)
    ?? [1, 2, 3, 0].find((d) => !wall(o, r, d) && away(d)) ?? ([0, 1, 2, 3].every(away) ? 1 : -1);
}

/**
 * The floor, for the ground's fragment shader: `hewnFloor` gives its colour,
 * `f` the place in the room (0..1), `k` hallCell, `g` two noises, `fine` how
 * near one is; `glow` what a torch throws on it, `n` tilted by the joints.
 */
export const HALL_GLSL = /* glsl */ `
float hallHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
vec3 hewnFloor(vec2 at, vec2 f, int k, vec2 g, float fine, inout vec3 n) {
  int what = k & 3;
  bool great = (k & 4) != 0;
  if (what == 3) {
    float b = floor(at.y * 7.0);
    vec2 q = vec2(at.x * 1.6 + hallHash(vec2(b, 3.0)) * 5.0, at.y * 7.0);
    float gap = max(smoothstep(0.42, 0.5, abs(fract(q.y) - 0.5)), smoothstep(0.485, 0.5, abs(fract(q.x) - 0.5)));
    return mix(vec3(0.21, 0.115, 0.055), vec3(0.33, 0.195, 0.10), hallHash(vec2(b, floor(q.x)))) * (0.75 + 0.5 * g.y) * (1.0 - 0.6 * gap * fine);
  }
  vec3 dark = what == 1 ? vec3(0.055, 0.058, 0.072) : what == 2 ? vec3(0.33, 0.325, 0.31) : vec3(0.165, 0.160, 0.155);
  vec3 pale = what == 1 ? vec3(0.105, 0.108, 0.125) : what == 2 ? vec3(0.47, 0.46, 0.43) : vec3(0.265, 0.255, 0.235);
  // Flags in courses, three to a room; in a great hall squares laid cornerwise within a border.
  vec2 e = abs(f - 0.5);
  float rim = max(e.x, e.y);
  bool inner = great && rim < 0.33;
  vec2 q = inner ? vec2(f.x + f.y, f.x - f.y) * 3.0 : f * vec2(4.0, 4.0);
  if (!inner) q.x += 0.5 * mod(floor(q.y), 2.0);
  vec2 id = floor(q) + (inner ? vec2(0.0) : floor(at) * 4.0);
  vec2 j = abs(fract(q) - 0.5);
  float joint = smoothstep(0.445, 0.49, max(j.x, j.y));
  float one = hallHash(id);
  vec3 c = mix(dark, pale, inner ? (mod(id.x + id.y, 2.0) < 0.5 ? 0.15 : 0.85) * 0.8 + one * 0.2 : one);
  if (great) {
    float band = smoothstep(0.012, 0.004, abs(rim - 0.345));
    c = mix(c, what == 1 ? vec3(0.34, 0.22, 0.09) : dark * 0.5, band);
    joint *= 1.0 - band;
  }
  c *= 0.72 + 0.36 * g.x + 0.24 * g.y;
  // Trodden smooth where one walks, dust along the walls.
  c = mix(c, vec3(0.16, 0.14, 0.115), 0.45 * smoothstep(0.36, 0.5, rim + (g.x - 0.5) * 0.12));
  c *= 1.0 - 0.55 * joint * fine;
  n.xy += (one - 0.5) * 0.10 * fine;
  return c;
}
/** The pool of light under a torch. */
vec3 hallGlow(vec2 f, int k, float t) {
  int s = (k >> 3) & 7;
  if (s == 0) return vec3(0.0);
  if (s == 5) { // a fire on its floor
    float r = length(f - vec2(${FIRE_AT.join(', ')}));
    return vec3(2.3, 1.05, 0.36) * (1.0 / (0.55 + 7.0 * r * r) - 0.16) * smoothstep(1.0, 0.5, r) * (0.94 + 0.06 * sin(t * 7.3));
  }
  vec2 d = f - 0.5 - 0.36 * (s == 1 ? vec2(0.0, 1.0) : s == 2 ? vec2(0.0, -1.0) : s == 3 ? vec2(1.0, 0.0) : vec2(-1.0, 0.0));
  if (k >= 128) d -= s <= 2 ? vec2(${ALONG}, 0.0) : vec2(0.0, ${ALONG});
  float r = length(d);
  return vec3(2.3, 1.05, 0.36) * (1.0 / (0.55 + 7.0 * r * r) - 0.16) * smoothstep(1.0, 0.5, r) * (0.94 + 0.06 * sin(t * 7.3 + d.x));
}
`;
