// Renderer seam (ADR 0020 "Modules"): the worker owns one Renderer and
// calls it on demand. `createRenderer` builds the WebGL2 tile renderer
// (webgl.ts: atlases, per-layer meshes, connections, text …);
// `ClearRenderer` only clears to the background (tests).

import type { AssetResolver } from '../assets';
import type { RoomTints } from '../protocol';
import type { RoomHit } from '../hover';
import type { MapData } from '../model';
import type { Scene } from '../scene';
import type { View } from '../view';
import { BACKGROUND, type RGBA, clearRgba } from './palette';
import type { SignPicture } from './over';
import type { TokenImageSource } from './tokens';
import { WebGLMapRenderer } from './webgl';

/** MMapper background (owner config `#2e3436`), 0…1 RGB: the default (ADR 0085). */
export const MAP_BG: readonly [number, number, number] = [BACKGROUND[0], BACKGROUND[1], BACKGROUND[2]];

/** How a tile source is drawn, beside its files (ADR 0088). */
export interface TileStyle {
  /** The flow marks (`stream-*`) are drawn as they are, not tinted by the river colour. */
  streamsAsIs?: boolean;
  /** The set's dark / no-sundeath room tints (ADR 0088 addendum); absent: MMapper's. */
  tints?: RoomTints;
}

/** One kind of room that is lit over the map (the desktop app's layers). */
export interface RoomLayer {
  id: string;
  /** 0xRRGGBB. */
  color: number;
  /** How strongly each room is lit, by room index: 0 (not) … 255. */
  rooms: Uint8Array;
}
/** What is lit over the map's rooms, as plain data: a renderer draws it in its own way. */
export interface RoomLayers {
  /** In the order they are drawn, the last on top. */
  lit: readonly RoomLayer[];
  /** A flat colour for each room's ground in place of its tile, 0xRRGGBB by room index; null: the tiles. */
  ground: Uint32Array | null;
}

/** A renderer that does not show the view as view.ts projects it (the desktop app's map in 3D) says here how its picture is read. Px are CSS px. */
export interface Projection {
  pan(v: View, dx: number, dy: number): View;
  zoomAt(v: View, steps: number, px: number, py: number): View;
  fitRooms(v: View, player: { x: number; y: number; z: number } | null, targets: readonly { x: number; y: number; z: number }[]): View;
  roomAt(map: MapData, v: View, px: number, py: number): RoomHit | null;
}

/** The tiles as they lie in the graphics card (textures.ts says which layer is what), for another renderer in the same context (the desktop app's). */
export interface LoadedTiles {
  a128: WebGLTexture;
  a64: WebGLTexture;
  streamsAsIs: boolean;
  /** The tints of dark and of no-sundeath rooms. */
  dark: RGBA;
  noSundeath: RGBA;
}

export interface Renderer {
  /** Absent: view.ts and hover.ts, the flat projection. */
  readonly projection?: Projection | undefined;
  /** A new map (null: none); meshes are rebuilt here, not per frame. */
  setMap(map: MapData | null): void;
  /** The drawing buffer size in device px and the CSS→device ratio. */
  resize(width: number, height: number, dpr: number): void;
  /** Player, path and group state; cheap, called before a render. */
  setScene(scene: Scene): void;
  /** Draws one frame of `view`. */
  render(view: View): void;
  dispose(): void;
  /**
   * New tile assets (a tileset change, ADR 0082) and how they are drawn
   * (ADR 0088; applied with the new tiles); absent: the renderer has no tiles.
   */
  setAssets?(assets: AssetResolver, style?: TileStyle): void;
  /**
   * The background colour (Options → Mapper, ADR 0085); drawn from the next
   * render. Alpha 0: transparent, the empty space is left clear and the
   * colour is the pane's, for the lower-layer fade and the lines (ADR 0085
   * Transparent addendum 2).
   */
  setBackground?(color: RGBA): void;
  /** Whether it draws arrows to the characters outside the picture, with their names (it does until told otherwise). */
  setPointers?(on: boolean): void;
  /** Where the token pictures come from (stage 80, ADR 0171); absent: no tokens. */
  setTokenSource?(src: TokenImageSource | null): void;
  /** A token picture arrived: build the scene again at the next render. */
  tokensChanged?(): void;
  /** Where the pictures of what lies over the rooms come from (over.ts), late or at once; absent: it draws none, or has its own. */
  setSignSource?(src: SignPicture): void;
  /** Draws over the finished map, under the path, marks and characters (the desktop app's fog); absent: the renderer has no place for it. */
  shroud?: ((view: View) => void) | null;
  /**
   * What is lit over the rooms (null: nothing), for the map given last;
   * absent: the renderer has no layers. Said again after every `setMap`.
   */
  setLayers?(layers: RoomLayers | null): void;
  /** What the last scene build drew as tokens (tests): tokens, `+n` discs, HP arcs. */
  readonly tokenCounts?: { tokens: number; plus: number; arcs: number; hp: number };
  /** Absent or null: none yet. */
  readonly tiles?: LoadedTiles | null;
  /** False while tiles or the font are still loading (absent: nothing to load). */
  readonly complete?: boolean;
}

/** P0 renderer: clears to the background (MAP_BG unless set). */
export class ClearRenderer implements Renderer {
  private w = 1;
  private h = 1;
  private bg: RGBA = BACKGROUND;
  constructor(private readonly gl: WebGL2RenderingContext) {}
  setMap(_map: MapData | null): void {}
  setScene(_scene: Scene): void {}
  resize(width: number, height: number, _dpr: number): void {
    this.w = width;
    this.h = height;
  }
  render(_view: View): void {
    const gl = this.gl;
    gl.viewport(0, 0, this.w, this.h);
    const c = clearRgba(this.bg);
    gl.clearColor(c[0], c[1], c[2], c[3]);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }
  setBackground(color: RGBA): void {
    this.bg = color;
  }
  dispose(): void {}
}

/**
 * The renderer the worker uses (assets are read through `assets` only).
 * `onChange` is called when something that was loading (tiles, font)
 * arrived and the map should be drawn again. `style`: how the tiles are
 * drawn (ADR 0088).
 */
export function createRenderer(gl: WebGL2RenderingContext, assets: AssetResolver, onChange?: () => void, style?: TileStyle): Renderer {
  return new WebGLMapRenderer(gl, assets, onChange, style);
}
