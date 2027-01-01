// What a place with a map of its own is told by: one file for each (moria.ts, rivendell.ts, bree.ts), listed in ../areas.ts.
// Its table of moved rooms is beside it (<place>-layout.ts). Whatever is the place's own goes in its file; the looks ask
// for it through `placeOf(world.map)` (../areas.ts).

import type { MapData } from '../../../../src/map/model';
import type { Fall } from '../land/flow';
import type { Model } from '../land/dusk/kit';
import type { Light } from '../light';
import type { Slow } from '../slow';
import type { World } from '../world';

/** The place's grid while its land is made, before the heights: cell (i, j) covers [x0+i, x0+i+1] x [y0+j, y0+j+1], index j * w + i. */
export interface Ground {
  readonly map: MapData;
  readonly x0: number;
  readonly y0: number;
  readonly w: number;
  readonly h: number;
  /** The room there, or -1. */
  readonly room: Int32Array;
  /** Cells to the nearest room, 0 in one. */
  readonly dist: Float32Array;
  /** Terrain (world.ts `T`): that of a cell without a room may be changed. */
  readonly kind: Uint8Array;
  /** How high the land wants to be in a cell without a room, in rooms (a field 0.3, hills 2.1, mountains 6). */
  readonly wild: Float32Array;
}

/** One thing that grows (land/grow.ts): which of KINDS, where, turned, its size along x, y and up, TONE + 0..0.99. */
export type Plant = (kind: 'oak' | 'pine' | 'birch' | 'elder' | 'willow' | 'bush' | 'rock' | 'fern' | 'log', x: number, y: number, turn: number, sx: number, sy: number, sz: number, tone: number) => void;

/** Puts a place's own `models` in the land; `spot`: light and shade on the ground (land/dusk/touch.ts SPOT). */
export interface Hand {
  /** `how`: it stands on the ground under its middle, it lies on the ground all over, or it is so high (rooms) and slopes so much along x. `seed`: 1: a lamp that burns all night, 2: under a roof that is not drawn: no rain nor snow on it; `skin`: land/dusk/glsl.ts SKINS. */
  add(name: string, x: number, y: number, turn: number, how: 'stands' | 'lies' | readonly [z: number, slope: number], o?: { size?: number; high?: number; seed?: number; skin?: number }): void;
  spot(x: number, y: number, turn: number, a: number, b: number, what: number, much: number, whose?: number): void;
}

export interface Place {
  readonly id: string;
  /** As in "Entering Moria". */
  readonly name: string;
  /** Rooms inside, each by the file's number and nameDescHash of its name and text: the first that the map at hand has tells which piece of it the place is. */
  readonly inside: readonly (readonly [room: number, hash: number])[];
  /** So many rooms it has in the map this was made with: with less than half or more than double it is not taken for the place. */
  readonly rooms: number;
  /** Every room it had then (known.ts, `roomsOf` in ../areas.ts reads it), and where each lies on its own map. */
  readonly known: string;

  /** Rooms whose own name is written on the place's map, by the file's numbers. */
  readonly named?: readonly number[];
  /** Of the names written on the place's map: those that get their room before any other, in this order (small letters). */
  readonly first?: readonly string[];
  /** Rooms of the same name that are one great hall or road, by that name, with how it is written: told from far off, where the names of the map's own marks are not; the greatest first. `west`: at that end of it, where another lies along it. */
  readonly great?: readonly (readonly [room: string, text: string, west?: true])[];
  /** Where something of its own stands out from a room, so far east and north of the room's middle: no name is written over it. */
  readonly keeps?: readonly (readonly [room: number, x: number, y: number])[];

  /** What a room is under, when not what the whole map says (`inside` in world.ts: OUTSIDE, BUILDING, CAVE, HALL). */
  roof?(map: MapData, room: number, now: number): number;
  /** All of it lies in the rock: nothing is built over its halls, and its light is its own at any hour. */
  readonly deep?: boolean;
  /** What lies round about the rooms, in pieces (slow.ts) where it is much. Without it: what the terrain at the edge goes on as. */
  around?(g: Ground): Slow | void;
  /** Has the last word of its heights: those of the grid's corners ((w + 1) x (h + 1), rooms), as the land would have them. */
  heights?(g: Ground, corner: Float32Array): void;
  /** So many cells from the nearest room its land begins to go down under the mist (without it: 8), at most 14: the map ends 24 out. */
  readonly wide?: number;
  /** `Light.brim` of its painted ground; `light` gives it to the rest. */
  readonly brim?: number;
  /** What it lays over the colours of its ground and of the water's bed: GLSL with `void own(inout vec3 c, inout vec3 bed, vec2 p, Land l, ivec4 cell, vec4 g, vec4 n)` (land/dusk/paint.ts; g: height, slopes, openness; n: noises, coarse to fine). */
  readonly paint?: string;
  /** A number of its own (1..31, 0: none) for a room under the sky, for `paint`: there it is `cell.g >> 3`. */
  marks?(o: World, room: number): number;
  /** Rooms under the sky are neither paved nor given lamps, wells and other small things: `builds` does that. */
  readonly tidy?: boolean;
  /** But rooms, by the file's numbers, where its own things stand: along their houses the Landscape puts none of its. */
  readonly busy?: ReadonlySet<number>;
  /** How much of the sun's glitter its water gives back (0..1, without it: 1). */
  readonly glitter?: number;
  /** How much of the snow is trodden away in the middle of its streets, more than elsewhere (0..1, without it: 0). */
  readonly swept?: number;
  /** How much of the sun's light comes round to the roofs, doors and signs that look away from it (0..1, without it: 0). */
  readonly shade?: number;
  /** Where on its map the names of its parts stand; and "to X" is told only where X is not. */
  readonly titles?: Readonly<Record<string, readonly [x: number, y: number]>>;
  /** How much of what the Landscape makes heights higher by from afar it does (0..1, without it: 1): 0 for one that is steep already. */
  readonly lifts?: number;
  /** How much of the grey its land without rooms takes (0..1, without it: 1). */
  readonly grey?: number;
  /** Its floors are pale and its ways lead all over it: the way is as strong over a long step as elsewhere (guide.ts), and of a long connection only the ends are drawn but where one stands (connections.ts). */
  readonly pale?: boolean;
  /** Its steep sides lie so near its rooms that the Parchment draws them, in strokes down the hill (parchment/index.ts). */
  readonly hachures?: boolean;
  /** A river of its own where no room is (its cells are made water by `around`): which way it runs there, x and y, and how white it is (0..1); null: water like other water without rooms. */
  stream?(o: World, x: number, y: number): readonly [number, number, number] | null;
  /** Whether `paint` pours water of its own on this cell, that is not water by its kind (a ditch: `poured` there, 0..1): it stands. */
  poured?(o: World, x: number, y: number): boolean;
  /** What grows on a cell, of a room too: true: `put` has had all of it. */
  grows?(o: World, x: number, y: number, put: Plant): boolean;
  /** Of the falls its rooms tell of (land/flow.ts) those that it shows, with others that no room tells of; `own`: only the white water at its foot, the fall itself is one of `models`. */
  falls?(o: World, told: readonly Fall[]): readonly Fall[];
  /** Its own things: each made by hand, `d` from fine to plain; and where they go. */
  readonly models?: Readonly<Record<string, (d: 0 | 1 | 2) => Model>>;
  builds?(o: World, hand: Hand): void;
  /** For what the Landscape would put there (its key, land/dusk/place.ts): that, another, one of `models` (`own:…`), or '': nothing. */
  instead?(o: World, key: string, x: number, y: number): string;
  /** The skin of what the Landscape would put there (land/dusk/glsl.ts SKINS), by the same key: that or another. */
  skin?(o: World, key: string, skin: number, x: number, y: number): number;
  /** Its light and its haze, of what they would be there just now. */
  light?(l: Readonly<Light>): Readonly<Light>;
}
