// The ways up and down: for every room with one what is seen of it there, in
// which corner, and whether it is hidden. Any style may read them (`stairsOf`);
// nothing is drawn here. Pure.
//
// Up always lies in the room's north-east corner and down in its north-west
// one: clear of the ways out, of who stands in the middle and of the signs of
// the room at its near side. Up is light and rises, down is dark and sinks.

import { DIR_COUNT, DOOR_FLAG, EXIT_FLAG } from '../../../src/map/model';
import { folkOf, landOf } from './atlas';
import { BUILDING, HALL, OUTSIDE, T, type World, inRock, isWet } from './world';

/** What leads up. */
export const UPS = {
  /** A staircase; `made` says of what. */
  stair: 0,
  /** A ladder against the wall. */
  ladder: 1,
  /** A face of rock with a rope. */
  cliff: 2,
  /** Steps in the hillside. */
  bank: 3,
  /** A tree with a ladder and a platform. */
  tree: 4,
} as const;
/** What leads down. */
export const DOWNS = {
  /** A stairwell in a floor, with a rail. */
  well: 5,
  /** A hatch in a floor, open, with a ladder. */
  hatch: 6,
  /** An opening with a kerb, and steps. */
  steps: 7,
  /** A hole in the rock, with rough steps. */
  pit: 8,
  /** A hole or a brink one climbs down, by a rope. */
  drop: 9,
  /** A cave's mouth. */
  mouth: 10,
  /** Steps cut into the ground, down the hill. */
  trail: 11,
} as const;
export const STAIRS = { ...UPS, ...DOWNS } as const;
export type Stair = keyof typeof STAIRS;
export const MADE = { wood: 0, stone: 1, rock: 2, earth: 3 } as const;

export interface Way {
  room: number;
  up: boolean;
  /** null: nothing that could stand there (on the water): a sign only. */
  what: Stair | null;
  made: keyof typeof MADE;
  /** Where the middle of it is, 0..1 in the room (y to the north), and how large: times HALF each way. */
  x: number;
  y: number;
  size: number;
  /** One comes to it by a hidden door. */
  hidden: boolean;
  climb: boolean;
  /** From the rock up into the open: daylight falls in. Or from the open down into the dark. */
  sky: boolean;
}
export const UP_AT = [0.755, 0.785] as const;
export const DOWN_AT = [0.245, 0.785] as const;
/** Half its width and depth at size 1. */
export const HALF = [0.13, 0.085] as const;
/** Under the sky there is more space than between walls. */
const [IN, OUT] = [1.18, 1.42];

const HATCH = /trapdoor|hatch|floor|carpet|rug|plank|board|tile|grate|grating|lid|manhole|slab/i;
const TREE = /\b(flet|talan|tree-?(top|house)s?|tree|branch\w*|boughs?|trunk|canopy|limb|mallorn|oak)\b/i;
/** Names that speak of a tree one does not climb. */
const NO_TREE = /\b(fallen|downed|roots?|inside|belly|under|beneath|below)\b/i;
const SHAFT = /\b(shaft|well|chimney|pit|chasm|sinkhole)\b/i;
const CLIMBS = /ladder|rope|vine/i;

/** By `room * 2 + (up ? 0 : 1)`. */
export interface Stairs {
  all: readonly Way[];
  /** Has this room a way up (0) or down (1) that shows in that corner? */
  at(room: number, down: 0 | 1): Way | null;
}

function wayOf(o: World, r: number, up: boolean): Way | null {
  const { map, inside } = o;
  const slot = r * DIR_COUNT + (up ? 4 : 5);
  const flags = map.exitFlags[slot]!;
  if (!(flags & EXIT_FLAG.EXIT)) return null;
  const to = map.outStart[slot]! < map.outStart[slot + 1]! ? map.outTo[map.outStart[slot]!]! : -1;
  const back = to < 0 ? 0 : map.exitFlags[to * DIR_COUNT + (up ? 5 : 4)]!;
  const door = map.doorNames.get(slot) ?? '';
  const name = map.names[r]!;
  const there = to < 0 ? '' : map.names[to]!;
  const climb = ((flags | back) & EXIT_FLAG.CLIMB) !== 0 || CLIMBS.test(door);
  const here = inside[r]!;
  const beyond = to < 0 ? here : inside[to]!;
  const terrain = map.terrain[r]!;
  // In a tree: the lower room is at its foot, the upper one in it.
  const upper = up ? there : name;
  const tree = !inRock(here) && !inRock(beyond) && ((TREE.test(upper) && !NO_TREE.test(upper)) || (here === OUTSIDE && climb && terrain === T.FOREST && (to < 0 || map.terrain[to] === T.FOREST || beyond === BUILDING)));
  const built = terrain === T.CITY || terrain === T.INDOORS || (to >= 0 && beyond === BUILDING);

  let what: Stair | null;
  let made: keyof typeof MADE = 'stone';
  if (here === OUTSIDE && isWet(terrain) && !(up && climb)) what = null;
  else if (up) {
    if (tree && here === OUTSIDE) [what, made] = ['tree', 'wood'];
    else if (here === BUILDING) [what, made] = [climb || tree ? 'ladder' : 'stair', climb || !stony(o, r) ? 'wood' : 'stone'];
    else if (here === HALL) [what, made] = [climb ? 'ladder' : 'stair', climb ? 'wood' : 'stone'];
    else if (climb) [what, made] = ['cliff', 'rock'];
    else if (here === OUTSIDE) [what, made] = built ? ['stair', 'stone'] : ['bank', 'earth'];
    else [what, made] = ['stair', 'rock'];
  } else if (tree) [what, made] = ['hatch', 'wood'];
  else if (here === BUILDING) [what, made] = climb || HATCH.test(door) || (flags & EXIT_FLAG.DOOR) !== 0 ? ['hatch', 'wood'] : ['well', stony(o, r) ? 'stone' : 'wood'];
  else if (here === HALL) [what, made] = climb ? ['drop', 'stone'] : ['steps', 'stone'];
  else if (climb || (inRock(here) && SHAFT.test(there))) [what, made] = ['drop', 'rock'];
  else if (inRock(here)) [what, made] = ['pit', 'rock'];
  else if (inRock(beyond) || beyond === BUILDING) [what, made] = built ? ['steps', 'stone'] : ['mouth', 'rock'];
  else [what, made] = built ? ['steps', 'stone'] : ['trail', 'earth'];

  const [x, y] = up ? UP_AT : DOWN_AT;
  return { room: r, up, what, made, x, y, size: here === OUTSIDE ? OUT : IN, hidden: (map.doorFlags[slot]! & DOOR_FLAG.HIDDEN) !== 0, climb, sky: up ? inRock(here) && beyond === OUTSIDE : here === OUTSIDE && inRock(beyond) };
}
/** Houses of stone have stairs of stone. */
function stony(o: World, r: number): boolean {
  const { walls } = landOf(o.atlas, r);
  return walls === 'ashlar' || walls === 'white stone' || walls === 'hewn rock' || folkOf(o.atlas, r) === 'dwarves';
}

const MADE_OF = new WeakMap<World, Stairs>();
export function stairsOf(o: World): Stairs {
  let s = MADE_OF.get(o);
  if (s) return s;
  const all: Way[] = [];
  const by = new Map<number, Way>();
  for (let r = 0; r < o.map.roomCount; r++) {
    for (const down of [0, 1] as const) {
      const w = wayOf(o, r, !down);
      if (w) all.push(w), by.set(r * 2 + down, w);
    }
  }
  MADE_OF.set(o, (s = { all, at: (room, down) => by.get(room * 2 + down) ?? null }));
  return s;
}
/** Is something of a way up or down there (0..1 in the room), `wide` round it counted in? */
export function onStairs(s: Stairs, room: number, u: number, v: number, wide = 0): boolean {
  const w = s.at(room, u < 0.5 ? 1 : 0);
  // (Its stones stand a little outside it.)
  return !!w?.what && Math.abs(u - w.x) < (HALF[0] + 0.03) * w.size + wide && Math.abs(v - w.y) < (HALF[1] + 0.035) * w.size + wide;
}
