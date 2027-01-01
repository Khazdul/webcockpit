// What a look of the map in 3D is (notes/lab/ground3d.md says how to write
// one). styled.ts holds them, gives them the frame and puts the characters,
// names and compass on top.

import type { GateFigure } from './gates';
import type { Flag } from '../../../src/map/signs';
import type { Shine } from './room-light';
import type { LoadedTiles } from '../../../src/map/render/renderer';
import type { Scene } from '../../../src/map/scene';
import type { FogNow } from '../fog/fog';
import type { Camera } from './camera';
import { type GL, texture } from './gl';
import type { Shelf } from './kept';
import type { Drawing, Hand, HandName } from './labels';
import type { Level } from './levels';
import type { Light } from './light';
import type { RiderInk } from './no-ride';
import type { Overlay, Ribbons } from './overlay';
import type { Way } from './stairs';
import type { TiesNow } from './ties';
import type { Weather } from './land/weather/state';
import type { World } from './world';

/** A frame to draw, made by styled.ts. */
export interface Frame {
  gl: GL;
  world: World;
  cam: Camera;
  light: Readonly<Light>;
  scene: Scene;
  /** The layer (z) the player is on: 0 nearly always. */
  layer: number;
  /** Seconds since the last frame, and since the style was chosen. */
  dt: number;
  time: number;
  /** How fine it is to be drawn (levels.ts): 0 Low, 1 Medium, 2 High, 3 Max, 4 Extreme, and that one's row. */
  fine: number;
  level: Readonly<Level>;
  /** Ms between two pictures of what moves by itself (beat.ts): all of it at the same one, or what lies side by side goes by turns. */
  beat: number;
  /** A still picture (checks): all is as it will be. */
  still: boolean;
  /** It is `still` only because it is the first of another map: the weather and what it has left on the ground go on from the last one. */
  hop?: boolean;
  /** Device px of the picture that is bound (with a depth, cleared to `light.mist`). */
  w: number;
  h: number;
  /** For the air (`air`): what a dot's place is divided by to find it in the depth that is kept, when that is not `w`, `h`. */
  deep?: readonly [number, number];
  /** Lines between the rooms are wanted (land/grid.ts); for a ground that has none of its own. */
  grid: boolean;
  /** Land without rooms is greyed, with a rim round the rooms (land/grey.ts); on the parchment it is only sketched. */
  grey: boolean;
  /** Which connections to other rooms than those beside are drawn, and how much of each. */
  ties: TiesNow;
  /** The view is on its way: what is dear and hardly seen then may wait until it rests. */
  moving: boolean;
  /** Binds the picture again, after a style has drawn in one of its own (shadows). */
  back(): void;
  /** Where the player stands as drawn now (gliding between rooms), or null. */
  you: readonly [number, number, number] | null;
  /** One's own icon, which hops ahead of that. */
  icon: readonly [number, number, number] | null;
  /** Everybody on the map: where they stand, how large their token is (CSS px a room) and their colour. */
  feet: readonly { x: number; y: number; z: number; size: number; color: number }[];
  /** The map's layers, over the ground that is drawn; `ground` does it otherwise. For a style with signs of its own to put on top of them. */
  cloth(): void;
  /** The room whose box is open, or -1. */
  over: number;
  /** Fog of war; null: none. `misty` in LIGHT_GLSL already lays it over what is drawn (`setLight`). */
  fog: FogNow | null;
  /** Call once, when the ground is drawn and its depth is there: the way, marks and the ring one stands in. `others`: ribbons of the style's own. */
  ground(others?: (r: Ribbons, height: (room: number, x: number, y: number) => number) => void): void;
}

/** How what lies on every style's ground is drawn, where a style wishes it otherwise. Colours 0..1. */
export type SignAt = readonly [x: number, y: number, r: number, room: number, flag?: Flag | undefined];
export interface Look {
  hands?: Partial<Record<HandName, Hand>>;
  /** Where the ground is dark, and the letters for there. A name goes from (x - dx, y - dy) to (x + dx, y + dy), rooms; `was`: it has the light letters. */
  dark?: (x: number, y: number, dx: number, dy: number, floor: number, was: boolean) => boolean;
  pale?: Partial<Record<HandName, Hand>>;
  /** What it is drawn on ends there (x0, y0, x1, y1): the great names move in rather than hang over its edge. */
  within?: () => readonly [number, number, number, number] | null;
  /** Signs of the style's own, as drawn last (x, y, half the size, CSS px; whose room, and what it stands for): no name covers them, and they can be pressed. */
  signsAt?: (cam: Camera, fog: { at(x: number, y: number): number } | null) => Iterable<SignAt>;
  /** With `signs`: those of the room one stands in, which the token would cover, stand round it all the same, from this sheet (symbols.ts `sheetOf`). */
  own?: () => WebGLTexture | null;
  /** A question mark on the bar of a hidden door that the map has no name for. */
  unnamed?: boolean;
  /** Its door bars lie on the floor, and so do their names. */
  low?: boolean;
  /** The great names are written smaller in a narrow pane, and slide in whole from its edge. */
  fit?: boolean;
  /** Where a gate's drawing is in the picture, when it is not the land's (gates.ts). */
  gate?: GateFigure;
  /** What the map's own names leave free (x0, y0, x1, y1 in rooms): a legend. */
  clear?: () => readonly [number, number, number, number] | null;
  /** What the hour's light makes of names, the way and the ring (they are multiplied by it); asked for in every frame. */
  tone?: () => readonly [number, number, number];
  /** How much firmer the dark round the names is, for land that is white (0: as it is). */
  firm?: () => number;
  /** The way: a dotted line of this colour; the ring one stands in. */
  path?: readonly [number, number, number];
  ring?: readonly [number, number, number];
  /** The map's layers are washes of ink on it, not light. */
  paper?: boolean;
  /** How the room is lit whose box is open (room-light.ts). */
  lit?: Shine;
  /** The rider where no mount goes (no-ride.ts): under the sky, and in the rock. */
  rider?: readonly [RiderInk, RiderInk];
  /** The player's token is set in a seal of wax. */
  seal?: boolean;
  /** It draws what is in the rooms itself: the shared symbols (symbols.ts) stay away. */
  signs?: boolean;
  /** One floor of the map is drawn in the land and the others open in it: its names and signs stay, quieter, when one is on another. */
  plane?: boolean;
  /** It shows the ways up and down (stairs.ts) itself: their shared marks (stair-signs.ts) stay away; a number: from rooms so wide (CSS px), the marks from half of that. */
  stairs?: boolean | number;
}

export interface Style {
  readonly look?: Look;
  /** A hobbit's hole is a house here, with the day outside it; else one is in the rock there, as in a cave. */
  readonly holes?: boolean;
  /** How many times its height the land stands up at so many CSS px a room (mountains from afar); all that lies on it follows. */
  readonly lift?: (scale: number) => number;
  /** How far it looks down (degrees from the horizon) with all of Middle-earth in view. */
  readonly tilt?: number;
  /** The heights it draws, when not the world's own (a flat board): what the camera, the mouse and the tokens go by. */
  readonly height?: (x: number, y: number) => number;
  /** `height` is flat within a room, with steps between them, and the layer the player is on lies where the ground does. */
  readonly stepped?: boolean;
  /** Where in height a room's floor is, with `height` (tokens, the way, marks). */
  readonly heightOf?: (room: number, x: number, y: number) => number;
  /** How much higher than the ground one walks in a room (a bridge). */
  readonly rise?: (room: number, x: number, y: number) => number;
  /** The way up or down that it draws there cannot be seen now, for a roof or the rock: its mark is shown from near by too. Without this: none is drawn. */
  readonly covers?: (way: Way) => boolean;
  /** Its highest point, with `height`. */
  readonly top?: number;
  /** A part of the work of getting ready, some 4 ms, never more than 8; true: done. The map there was shows meanwhile, and goes on living. Programs (gl.ts) are built on the side: those used here are waited for with `done`. */
  prepare(): boolean;
  /** Another map; everything made of the old one goes. */
  setWorld(world: World): void;
  /** Draws; gives how many ms until it wants the next frame of itself: 0 at once, Infinity: when something changes. */
  draw(f: Frame): number;
  /** Something is in the air now (rain): `air` is wanted. Asked for after `draw`. */
  readonly airy?: boolean;
  /**
   * What falls through the air, over the land; ms until its next picture. While nothing else
   * changes the land is not drawn again for it: `depth` is then how far away the kept land is
   * (0..1 as in the depth buffer, a texture the picture's size or smaller), and the map's own
   * picture is bound, which has no depth. null: the view moves, and the land's own depth is bound.
   */
  air?(f: Frame, depth: WebGLTexture | null): number;
  dispose(): void;
}

export interface StyleHost {
  gl: GL;
  /** The place that this is the map of (areas.ts, `Place.id`), if it is one: it may have a look of its own (index.ts). */
  place?: string | undefined;
  /** `Frame.fine`: the look is made for that level, and made anew for another. Without: 2, High. */
  fine?: number;
  drawing: Drawing;
  /** The flat map's tiles in this context, the chosen set's; null while they load (a frame is asked for when they are there). */
  tiles(): LoadedTiles | null;
  /** What has come of the weather: one for all maps, so that nothing jumps from the one to the other. Without: the look has its own. */
  weather?: Weather;
  /** What it was waiting for is there: a frame is wanted. */
  changed(): void;
  /** Where what hangs on the map alone is kept from one start to the next, if there is such a place. */
  shelf?: Shelf | null;
}
export type MakeStyle = (h: StyleHost) => Style;

/** The heights as a texture for HEIGHT_GLSL (light.ts), and its uGrid. */
export function cornerTexture(gl: GL, o: World): WebGLTexture {
  return texture(gl, { w: o.w + 1, h: o.h + 1, inner: gl.R32F, format: gl.RED, type: gl.FLOAT, data: o.corner, filter: gl.NEAREST });
}
export const gridOf = (o: World): [number, number, number, number] => [o.x0, o.y0, o.w, o.h];

/**
 * A square of n x n cells between 0 and 1 (vec2 at location 0), as triangles:
 * for ground that is made in the vertex shader.
 */
export function sheet(n: number): { data: Float32Array; index: Uint16Array | Uint32Array } {
  const data = new Float32Array((n + 1) * (n + 1) * 2);
  for (let j = 0, k = 0; j <= n; j++) for (let i = 0; i <= n; i++) [data[k++], data[k++]] = [i / n, j / n];
  const index = new ((n + 1) * (n + 1) > 65535 ? Uint32Array : Uint16Array)(n * n * 6);
  for (let j = 0, k = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i;
      for (const v of [a, a + 1, a + n + 2, a, a + n + 2, a + n + 1]) index[k++] = v;
    }
  }
  return { data, index };
}
