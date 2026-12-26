// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 The WebCockpit Authors
// Derived from MMapper 26.06.0 (https://github.com/MUME/MMapper),
// Copyright (C) 2019-2026 The MMapper Authors. Modified for WebCockpit
// (2026-09-28): rewritten in TypeScript and WebGL2; see
// THIRD_PARTY_NOTICES.md "MMapper-derived code".
//
// The WebGL2 map renderer (ADR 0020, research §2–§9): MMapper's 2D view.
//
// - setMap builds every static mesh once (rooms per layer as instanced
//   quads, connections, door names, infomarks) and uploads it.
// - render(view) only sets uniforms and issues ~15 draw calls per layer;
//   the scene (player, path, group) is a few dozen vertices rebuilt when
//   the scene or the view changes.
// - Tiles come through the AssetResolver (createImageBitmap, flipped as
//   MMapper mirrors its QImages) into texture arrays with mipmaps and
//   trilinear filtering (display/Textures.cpp).
// - Tokens (stage 80, ADR 0171): with the scene's tokens drawn, one more
//   instanced draw after the path and before the names; the pictures come
//   from the worker's TokenImageSource into their own array (tokens.ts).
//   The scene's meshes are rebuilt only when the scene or the view
//   changed (compared field by field: nothing is allocated on a frame
//   whose scene and view are unchanged).
//
// The draw order follows MMapper 26.06.0 MapCanvas::actuallyPaintGL,
// renderMapBatches and LayerMeshes::render (GPL-2.0-or-later).

import type { AssetResolver } from '../assets';
import type { MapData } from '../model';
import { EMPTY_SCENE, type Scene } from '../scene';
import type { View } from '../view';
import { type SceneContext, type SceneGeometry, buildScene } from './characters';
import { buildConnections, type ConnectionLayer, type ConnectionShare, type MapText } from './connections';
import { type FontMetrics, FontVerts, FONT_STRIDE, fontFntPath, fontPagePath, fontSizeForDpr, layoutText, parseFnt } from './font';
import { COLOR_STRIDE } from './geometry';
import { buildInfomarks, type InfomarkLayer } from './infomarks';
import {
  BACKGROUND,
  BLACK,
  GRAY70,
  LIGHT_BG_INK,
  NAMED_COLORS,
  NC,
  type RGBA,
  WATER,
  WHITE,
  clearRgba,
  fadeRgba,
  LOWER_LAYER_FADE,
  hexRgba,
  isLightBackground,
  isTransparentBackground,
  withAlpha,
} from './palette';
import { buildRoomMeshes, type Category, CATEGORY_TEX, roomsByLayer, type RoomLayerMesh } from './rooms';
import * as S from './shaders';
import { ARRAY_FILES, arraySize, CHAR_ARROWS_FILE, dottedWallImages, mipLevels, TEX } from './textures';
import type { LoadedTiles, Renderer, TileStyle } from './renderer';
import { uploadLayer } from './upload';
import { TOKEN_STRIDE, type TokenImageSource, TokenTextures } from './tokens';

/** Zoom cutoffs (configuration.h). */
export const CONNECTION_ZOOM = 0.15;
export const DOOR_NAME_ZOOM = 0.4;
export const INFOMARK_ZOOM = 0.25;

type GL = WebGL2RenderingContext;

/**
 * Colour "over" (SRC_ALPHA); alpha accumulates as premultiplied "over"
 * (ONE, ONE_MINUS_SRC_ALPHA). The canvas has alpha and is premultiplied
 * (ADR 0085 Transparent addendum 2): on an opaque background every pixel
 * stays at alpha 1 and draws as before; on a transparent one (cleared to
 * 0) the colour sums are premultiplied, so tile and line edges over the
 * empty space composite without dark rims.
 */
function blendOver(gl: GL): void {
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
}

interface Program {
  p: WebGLProgram;
  u: Record<string, WebGLUniformLocation | null>;
}

function compile(gl: GL, vs: string, fs: string, uniforms: string[]): Program {
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) {
      throw new Error(`map shader: ${gl.getShaderInfoLog(s) ?? 'compile failed'}`);
    }
    return s;
  };
  const p = gl.createProgram()!;
  gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
    throw new Error(`map shader: ${gl.getProgramInfoLog(p) ?? 'link failed'}`);
  }
  const u: Program['u'] = {};
  for (const n of uniforms) u[n] = gl.getUniformLocation(p, n);
  return { p, u };
}

/** A float vertex buffer with its VAO. */
interface FloatMesh {
  vao: WebGLVertexArrayObject;
  vbo: WebGLBuffer;
  count: number;
}

/** Attribute layouts: [location, size] in order, all floats. */
const COLOR_LAYOUT: [number, number][] = [
  [0, 3],
  [1, 4],
];
const TEXCOLOR_LAYOUT: [number, number][] = [
  [0, 3],
  [1, 4],
  [2, 3],
];
const FONT_LAYOUT: [number, number][] = [
  [0, 3],
  [1, 4],
  [2, 2],
  [3, 2],
];

interface LayerGL {
  z: number;
  rooms: RoomLayerMesh | null;
  roomVao: WebGLVertexArrayObject | null;
  roomVbo: WebGLBuffer | null;
  conn: FloatMesh | null;
  doorNames: MapText[];
  doorNameMesh: FloatMesh | null;
  marks: FloatMesh | null;
  markTexts: MapText[];
  markTextMesh: FloatMesh | null;
}

const DECODE: ImageBitmapOptions = { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };

/** A decoded tile (unpremultiplied, flipped for GL), or null when missing or not decodable. */
async function bitmap(assets: AssetResolver, path: string): Promise<ImageBitmap | null> {
  return decoded(await assets(path).catch(() => null));
}

async function decoded(blob: Blob | null): Promise<ImageBitmap | null> {
  if (!blob) return null; // missing in an HTML-replay subset: the layer stays transparent
  try {
    return await createImageBitmap(blob, DECODE);
  } catch {
    return null; // not decodable: the layer stays transparent
  }
}

/**
 * Decodes `paths` one after the other (review fix S1): a replay's map
 * comes from a payload, and decoding every tile at once put them all
 * through the decoder together; in turn, only the decoded bitmaps are held
 * (bounded by `validatePayload`'s total pixels), never every decode's
 * working memory as well.
 */
export async function bitmapsInTurn(assets: AssetResolver, paths: readonly string[]): Promise<(ImageBitmap | null)[]> {
  // The files are fetched together (compressed, small; the loading overlay
  // counts them as they come), only the decoding goes one at a time.
  const blobs = paths.map((path) => assets(path).catch(() => null));
  const out: (ImageBitmap | null)[] = [];
  for (const blob of blobs) out.push(await decoded(await blob));
  return out;
}

export class WebGLMapRenderer implements Renderer {
  private readonly room: Program;
  private readonly color: Program;
  private readonly texColor: Program;
  private readonly font: Program;
  private readonly full: Program;
  private readonly token: Program;
  private readonly fullVao: WebGLVertexArrayObject;
  private readonly tokenTex: TokenTextures;
  private tokenSrc: TokenImageSource | null = null;
  /** The token instances' VAO and buffer (made with the first token), and how many to draw. */
  private tokenMesh: { vao: WebGLVertexArrayObject; vbo: WebGLBuffer; count: number } | null = null;
  private readonly arrays: (WebGLTexture | null)[] = [null, null, null, null];
  private charArrows: WebGLTexture | null = null;
  private fontTex: WebGLTexture | null = null;
  private fontMetrics: FontMetrics | null = null;
  private fontSize = 0;
  private fontLoading = 0;
  private map: MapData | null = null;
  private layers: LayerGL[] = [];
  private scene: Scene = EMPTY_SCENE;
  private sceneVersion = 0;
  private sceneMeshes: { roomSel: FloatMesh; tris: FloatMesh; arrows: FloatMesh; points: FloatMesh; path: FloatMesh; names: FloatMesh } | null = null;
  /** What the scene meshes were built for (compared field by field, ADR 0171). */
  private readonly sceneKey = { version: -1, font: 0, x: 0, y: 0, zoom: 0, layer: 0, w: 0, h: 0, dpr: 0 };
  /** Draw calls in the last render (tests). */
  drawCalls = 0;
  /** What the last scene build drew as tokens (tests, `tokensDrawn`). */
  readonly tokenCounts = { tokens: 0, plus: 0, arcs: 0, hp: 0 };
  private pw = 1;
  private ph = 1;
  private dpr = 1;
  private disposed = false;
  /** Milliseconds of the last setMap mesh build (tests, reports). */
  buildMs = 0;
  private texturesLoaded = false;
  /** The newest tile load (a tileset change starts another; older ones are dropped). */
  private tileGen = 0;
  /** The tile load whose arrays are in use (a tileset change is pending while it lags `tileGen`). */
  private tileGenLoaded = 0;
  /** The newest font load failed (the map draws without text; nothing more will arrive). */
  private fontFailed = false;
  /** The background (Options → Mapper, ADR 0085): the clear colour and the fade over lower layers; alpha 0: transparent. */
  private bg: RGBA = BACKGROUND;
  /** The tiles in use draw their flow marks untinted (ADR 0088). */
  private streamsAsIs = false;
  /** The style of the newest tile source, applied when its tiles are swapped in. */
  private style: TileStyle;
  /** What is loaded, for another renderer in the same context. */
  get tiles(): LoadedTiles | null {
    const [a128, a64] = [this.arrays[TEX.A128], this.arrays[TEX.A64]];
    return a128 && a64 ? { a128, a64, streamsAsIs: this.streamsAsIs, dark: this.tints[0], noSundeath: this.tints[1] } : null;
  }
  private tints: readonly [RGBA, RGBA] = [NAMED_COLORS[NC.ROOM_DARK]!, NAMED_COLORS[NC.ROOM_NO_SUNDEATH]!];
  /** Every tile array of the newest tile source and the current font are loaded (or the font failed). */
  get complete(): boolean {
    return this.texturesLoaded && this.tileGenLoaded === this.tileGen && (this.fontTex !== null || this.fontFailed);
  }

  constructor(
    private readonly gl: GL,
    private assets: AssetResolver,
    private readonly onChange: () => void = () => {},
    style: TileStyle = {},
  ) {
    this.style = style;
    this.room = compile(gl, S.ROOM_VS, S.ROOM_FS, ['uView', 'uNamed', 'uTex', 'uColor', 'uWhite']);
    this.color = compile(gl, S.COLOR_VS, S.COLOR_FS, ['uView', 'uColor', 'uInk']);
    this.texColor = compile(gl, S.TEXCOLOR_VS, S.TEXCOLOR_FS, ['uView', 'uTex']);
    this.font = compile(gl, S.FONT_VS, S.FONT_FS, ['uView', 'uPhys', 'uScreen', 'uTex']);
    this.full = compile(gl, S.FULL_VS, S.FULL_FS, ['uColor']);
    this.token = compile(gl, S.TOKEN_VS, S.TOKEN_FS, ['uView', 'uPhys', 'uDpr', 'uTex']);
    this.fullVao = gl.createVertexArray()!;
    this.tokenTex = new TokenTextures(gl);
    this.setNamedColors(undefined);
    gl.useProgram(this.room.p);
    gl.uniform1i(this.room.u.uTex!, 0);
    gl.useProgram(this.texColor.p);
    gl.uniform1i(this.texColor.u.uTex!, 0);
    gl.useProgram(this.font.p);
    gl.uniform1i(this.font.u.uTex!, 0);
    gl.useProgram(this.token.p);
    gl.uniform1i(this.token.u.uTex!, 0);
    this.arrays[TEX.DOTTED] = this.makeDotted();
    void this.loadTextures();
  }

  // ------------------------------------------------------------ assets

  /** The background (Options → Mapper, ADR 0085), from the next render. */
  setBackground(color: RGBA): void {
    this.bg = color;
  }

  /**
   * New tiles (a tileset change, ADR 0082): the arrays are loaded again and
   * swapped in when complete; the old ones draw until then. `style`
   * (ADR 0088) takes effect with the new tiles.
   */
  setAssets(assets: AssetResolver, style: TileStyle = {}): void {
    this.assets = assets;
    this.style = style;
    void this.loadTextures();
  }

  private async loadTextures(): Promise<void> {
    const gl = this.gl;
    const gen = ++this.tileGen;
    const groups = [
      [TEX.A128, ARRAY_FILES.A128],
      [TEX.A64, ARRAY_FILES.A64],
      [TEX.A256, ARRAY_FILES.A256],
    ] as const;
    const assets = this.assets;
    const style = this.style;
    // Decode every file and size each array by its largest file; the others
    // are scaled to it on the GPU at upload (`uploadLayer`; a tileset's mixed
    // sizes, the default set needs none).
    // Every file is fetched at once, decoded in turn (`bitmapsInTurn`).
    const paths = [...groups.flatMap(([, g]) => g.files.map((f) => `pixmaps/${f}`)), `pixmaps/${CHAR_ARROWS_FILE}`];
    const all = await bitmapsInTurn(assets, paths);
    const loaded: { id: number; size: number; images: (ImageBitmap | null)[] }[] = [];
    let at = 0;
    for (const [id, g] of groups) {
      const images = all.slice(at, at + g.files.length);
      at += g.files.length;
      loaded.push({ id, size: arraySize(g.size, images), images });
    }
    const a = all[at] ?? null;
    if (this.disposed || gen !== this.tileGen) {
      for (const l of loaded) for (const im of l.images) im?.close();
      a?.close();
      return;
    }
    for (const { id, size, images } of loaded) {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, mipLevels(size), gl.RGBA8, size, size, images.length);
      images.forEach((im, layer) => {
        if (!im) return;
        uploadLayer(gl, t, size, layer, im);
        im.close();
      });
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
      this.setSampling(gl.TEXTURE_2D_ARRAY, true);
      const old = this.arrays[id];
      this.arrays[id] = t;
      if (old) gl.deleteTexture(old);
    }
    if (a) {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, a);
      gl.generateMipmap(gl.TEXTURE_2D);
      this.setSampling(gl.TEXTURE_2D, true);
      if (this.charArrows) gl.deleteTexture(this.charArrows);
      this.charArrows = t;
      a.close();
    }
    this.streamsAsIs = style.streamsAsIs === true;
    this.setNamedColors(style.tints);
    this.texturesLoaded = true;
    this.tileGenLoaded = gen;
    this.onChange();
  }

  /** The room shader's named colours, with a set's dark / no-sundeath tints when it has its own (ADR 0088 addendum). */
  private setNamedColors(tints: TileStyle['tints']): void {
    const gl = this.gl;
    const named = new Float32Array(S.MAX_NAMED_COLORS * 4);
    NAMED_COLORS.forEach((c, i) => named.set(c, i * 4));
    const [dark, noSundeath] = [NAMED_COLORS[NC.ROOM_DARK]!, NAMED_COLORS[NC.ROOM_NO_SUNDEATH]!];
    this.tints = tints ? [hexRgba(tints.dark, dark), hexRgba(tints.noSundeath, noSundeath)] : [dark, noSundeath];
    named.set(this.tints[0], NC.ROOM_DARK * 4);
    named.set(this.tints[1], NC.ROOM_NO_SUNDEATH * 4);
    gl.useProgram(this.room.p);
    gl.uniform4fv(this.room.u.uNamed!, named);
  }

  /** LINEAR_MIPMAP_LINEAR / LINEAR, mirrored repeat (MMapper with trilinear filtering on). */
  private setSampling(target: number, trilinear: boolean): void {
    const gl = this.gl;
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, trilinear ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST_MIPMAP_NEAREST);
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, trilinear ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
    gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
  }

  /** The generated dotted walls: manual mips, nearest sampling (they cannot be updated in MMapper). */
  private makeDotted(): WebGLTexture {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 8, gl.RGBA8, 128, 128, 4);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    for (let dir = 0; dir < 4; dir++) {
      dottedWallImages(dir).forEach((img, level) => {
        const s = 128 >> level;
        gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, level, 0, 0, dir, s, s, 1, gl.RGBA, gl.UNSIGNED_BYTE, img);
      });
    }
    this.setSampling(gl.TEXTURE_2D_ARRAY, false);
    return t;
  }

  private async loadFont(size: number): Promise<void> {
    const req = ++this.fontLoading;
    try {
      const fnt = await (await this.assets(fontFntPath(size))).text();
      const fm = parseFnt(fnt);
      const img = await bitmap(this.assets, fontPagePath(size, fm.page));
      if (req !== this.fontLoading || this.disposed) {
        img?.close();
        return;
      }
      if (!img) throw new Error('font page not decodable');
      const gl = this.gl;
      if (this.fontTex) gl.deleteTexture(this.fontTex);
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      img.close();
      this.fontTex = t;
      this.fontMetrics = fm;
      this.fontFailed = false;
      this.rebuildTexts();
      this.sceneMeshes = this.freeScene();
      this.onChange();
    } catch {
      // No font: the map draws without text.
      if (req === this.fontLoading && !this.disposed) {
        this.fontFailed = true;
        this.onChange();
      }
    }
  }

  // ------------------------------------------------------------ meshes

  private floatMesh(data: ArrayLike<number>, stride: number, layout: [number, number][], usage: number = this.gl.STATIC_DRAW, reuse?: FloatMesh): FloatMesh {
    const gl = this.gl;
    const vao = reuse?.vao ?? gl.createVertexArray()!;
    const vbo = reuse?.vbo ?? gl.createBuffer()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data instanceof Float32Array ? data : new Float32Array(data), usage);
    if (!reuse) {
      let off = 0;
      for (const [loc, size] of layout) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride * 4, off * 4);
        off += size;
      }
    }
    gl.bindVertexArray(null);
    return { vao, vbo, count: data.length / stride };
  }

  private deleteMesh(m: FloatMesh | null): void {
    if (!m) return;
    this.gl.deleteVertexArray(m.vao);
    this.gl.deleteBuffer(m.vbo);
  }

  private freeLayers(): void {
    const gl = this.gl;
    for (const l of this.layers) {
      if (l.roomVao) gl.deleteVertexArray(l.roomVao);
      if (l.roomVbo) gl.deleteBuffer(l.roomVbo);
      for (const m of [l.conn, l.doorNameMesh, l.marks, l.markTextMesh]) this.deleteMesh(m);
    }
    this.layers = [];
  }

  private freeScene(): null {
    const s = this.sceneMeshes;
    if (s) for (const m of [s.roomSel, s.tris, s.arrows, s.points, s.path, s.names]) this.deleteMesh(m);
    return null;
  }

  setMap(map: MapData | null): void {
    this.freeLayers();
    this.setConnections(this.everyConnection, null);
    this.sceneMeshes = this.freeScene();
    this.map = map;
    if (!map) return;
    const t0 = performance.now();
    const byLayer = roomsByLayer(map);
    const rooms = buildRoomMeshes(map, byLayer);
    const conns = buildConnections(map, byLayer, this.shareOf(map));
    const marks = buildInfomarks(map);
    this.buildMs = performance.now() - t0;

    const gl = this.gl;
    const zs = new Set<number>([...byLayer.keys(), ...marks.map((m) => m.z)]);
    for (const z of [...zs].sort((a, b) => a - b)) {
      const r = rooms.find((m) => m.z === z) ?? null;
      const c: ConnectionLayer | undefined = conns.find((m) => m.z === z);
      const im: InfomarkLayer | undefined = marks.find((m) => m.z === z);
      const l: LayerGL = {
        z,
        rooms: r,
        roomVao: null,
        roomVbo: null,
        conn: c && c.tris.length ? this.floatMesh(c.tris, COLOR_STRIDE, COLOR_LAYOUT) : null,
        doorNames: c?.doorNames ?? [],
        doorNameMesh: null,
        marks: im && im.tris.length ? this.floatMesh(im.tris, COLOR_STRIDE, COLOR_LAYOUT) : null,
        markTexts: im?.texts ?? [],
        markTextMesh: null,
      };
      if (r && r.inst.length) {
        l.roomVao = gl.createVertexArray()!;
        l.roomVbo = gl.createBuffer()!;
        gl.bindVertexArray(l.roomVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, l.roomVbo);
        gl.bufferData(gl.ARRAY_BUFFER, r.inst, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribDivisor(0, 1);
        gl.bindVertexArray(null);
      }
      this.layers.push(l);
    }
    this.rebuildTexts();
  }

  /** Door names and infomark texts depend on the font (and so on the DPR). */
  private rebuildTexts(): void {
    const fm = this.fontMetrics;
    for (const l of this.layers) {
      this.deleteMesh(l.doorNameMesh);
      this.deleteMesh(l.markTextMesh);
      l.doorNameMesh = l.markTextMesh = null;
      if (!fm || this.ways.texts) continue;
      const mk = (texts: MapText[]) => {
        if (!texts.length) return null;
        const v = new FontVerts();
        for (const t of texts) layoutText(fm, t, v);
        return this.floatMesh(v.data, FONT_STRIDE, FONT_LAYOUT);
      };
      l.doorNameMesh = mk(l.doorNames);
      l.markTextMesh = mk(l.markTexts);
    }
  }

  resize(width: number, height: number, dpr: number): void {
    this.pw = Math.max(1, width);
    this.ph = Math.max(1, height);
    this.dpr = dpr > 0 ? dpr : 1;
    const size = fontSizeForDpr(this.dpr);
    if (size !== this.fontSize) {
      this.fontSize = size;
      void this.loadFont(size);
    }
  }

  setScene(scene: Scene): void {
    this.scene = scene;
    this.sceneVersion++;
  }

  /** Where the token pictures come from (the worker's TokenImages; ADR 0171). */
  setTokenSource(src: TokenImageSource | null): void {
    this.tokenSrc = src;
    this.sceneVersion++;
  }

  /** A token picture arrived: the scene is built again at the next render. */
  tokensChanged(): void {
    this.sceneVersion++;
  }

  // ------------------------------------------------------------ render

  private everyConnection = true;
  private someConnections: FloatMesh | null = null;
  /** Whether every connection is drawn, and `some` (buildConnectionsOf, of the layer in view) over them (the desktop app); all and none on the web. */
  setConnections(every: boolean, some: Float32Array | null): void {
    this.everyConnection = every;
    this.deleteMesh(this.someConnections);
    this.someConnections = some?.length ? this.floatMesh(some, COLOR_STRIDE, COLOR_LAYOUT) : null;
  }

  /** What the desktop app has in its own way, by a subclass; here as MMapper has it. */
  protected readonly ways = {
    /** The door names and the signs' texts are drawn by `drawLetters`, not here. */
    texts: false,
    /** How much is seen of the layers over the one in view: their rooms, and their lines. */
    above: 1,
    /** Under the ground: how much is seen of the land (layer 0), as it is, under everything else; 0: it is drawn as any layer over the one in view. */
    land: 0,
    /** The arrow to one who is outside the picture keeps so far out of its corners, where buttons lie, CSS px. */
    corner: 0,
    /** Arrows to the characters outside the picture, with their names, are drawn here. */
    pointers: true,
  };
  setPointers(on: boolean): void {
    this.ways.pointers = on;
  }
  /** How much of each connection is drawn; null: all of it. */
  protected shareOf(_map: MapData): ConnectionShare | null {
    return null;
  }
  /** The letters of the map's texts, once they are loaded. */
  protected get letters(): FontMetrics | null {
    return this.fontTex ? this.fontMetrics : null;
  }
  /** The door names of every layer, where they lie. */
  protected get doorTexts(): MapText[] {
    return this.layers.flatMap((l) => l.doorNames);
  }
  /** Lays out the characters' names and the marks' labels (SceneContext.say); null: as MMapper has them. */
  protected sayNames: NonNullable<SceneContext['say']> | null = null;
  private ownLetters: FloatMesh | null = null;
  /** Texts laid out as `layoutText` does, in the view last rendered; null: those of last time. */
  protected drawLetters(verts: Float32Array | null): void {
    if (verts) this.ownLetters = this.floatMesh(verts, FONT_STRIDE, FONT_LAYOUT, this.gl.DYNAMIC_DRAW, this.ownLetters ?? undefined);
    if (this.ownLetters) this.drawFont(this.ownLetters, this.fontTex, false);
  }

  /** Drawn over the finished map and under all that stands on it (the desktop app's fog); null on the web. */
  shroud: ((view: View) => void) | null = null;

  render(view: View): void {
    const gl = this.gl;
    if (this.disposed || gl.isContextLost()) return;
    gl.viewport(0, 0, this.pw, this.ph);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    const clear = clearRgba(this.bg);
    gl.clearColor(clear[0], clear[1], clear[2], clear[3]);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.drawCalls = 0;
    if (!this.map) return;

    const cssW = this.pw / this.dpr;
    const cssH = this.ph / this.dpr;
    const kx = (5280 * view.zoom) / cssW;
    const ky = (5280 * view.zoom) / cssH;
    for (const p of [this.room, this.color, this.texColor, this.font, this.token]) {
      gl.useProgram(p.p);
      gl.uniform4f(p.u.uView!, view.x, view.y, kx, ky);
    }
    gl.useProgram(this.token.p);
    gl.uniform2f(this.token.u.uPhys!, this.pw, this.ph);
    gl.uniform1f(this.token.u.uDpr!, this.dpr);
    gl.useProgram(this.font.p);
    gl.uniform2f(this.font.u.uPhys!, this.pw, this.ph);

    gl.enable(gl.BLEND);
    blendOver(gl);
    const cur = view.layer;
    // A light background (ADR 0085 addendum): the white lines turn dark.
    const ink = isLightBackground(this.bg) ? LIGHT_BG_INK : 0;
    const land = cur < 0 && this.ways.land > 0 ? this.layers.find((l) => l.z === 0 && l.rooms) : undefined;
    if (land) {
      this.drawLayer(land, view, kx, ky, true);
      this.fade(1 - this.ways.land);
    }
    for (const l of this.layers) {
      if (land && l.z > cur) continue;
      if (l.z === cur && l.rooms) this.fade();
      if (l.rooms) this.drawLayer(l, view, kx, ky);
      if (view.zoom >= CONNECTION_ZOOM) {
        if (l.z === cur) for (const m of [this.everyConnection ? l.conn : null, this.someConnections]) if (m) this.underLines(gl, view, kx, ky, m, ink > 0);
        if (l.conn && this.everyConnection) this.drawColor(l.conn, l.z === cur ? WHITE : withAlpha(GRAY70, l.z > cur ? 0.1 * this.ways.above : 0.1), l.z === cur ? ink : 0);
        if (l.z === cur && this.someConnections) this.drawColor(this.someConnections, WHITE, ink);
        if (l.z === cur && view.zoom >= DOOR_NAME_ZOOM && l.doorNameMesh && !this.ways.texts) this.drawFont(l.doorNameMesh, this.fontTex, false);
      }
    }
    this.overLayers(gl, view, kx, ky);
    if (view.zoom >= INFOMARK_ZOOM) {
      const l = this.layers.find((x) => x.z === cur);
      if (l?.marks) this.drawColor(l.marks, WHITE, ink);
      if (l?.markTextMesh && !this.ways.texts) this.drawFont(l.markTextMesh, this.fontTex, false);
    }
    if (this.shroud) {
      this.shroud(view);
      blendOver(gl);
    }
    this.drawScene(view, cssW, cssH);
  }

  /**
   * The fade over the layers below the player's (MMapper: the background at
   * 50 %). A transparent background (ADR 0085 Transparent addendum 2) moves
   * the drawn pixels the same way toward the pane's colour, keeping their
   * alpha, and leaves the empty space clear.
   */
  private fade(f = LOWER_LAYER_FADE): void {
    const gl = this.gl;
    const clear = isTransparentBackground(this.bg);
    if (clear) gl.blendFuncSeparate(gl.DST_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    this.fullScreen(fadeRgba(this.bg, f));
    if (clear) blendOver(gl);
  }

  private fullScreen(c: RGBA): void {
    const gl = this.gl;
    gl.useProgram(this.full.p);
    gl.uniform4fv(this.full.u.uColor!, c);
    gl.bindVertexArray(this.fullVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.drawCalls++;
  }

  /** For a renderer with more to draw: over the ground of the layer in view, under its walls and signs. True when it drew. */
  protected overGround(_gl: GL, _view: View, _kx: number, _ky: number): boolean {
    return false;
  }
  /** Under the lines of the layer in view (coloured triangles, as geometry.ts has them); `dark`: they are drawn dark. */
  protected underLines(_gl: GL, _view: View, _kx: number, _ky: number, _lines: { vao: WebGLVertexArrayObject; count: number }, _dark: boolean): void {}
  /** Over every layer's rooms, under the infomarks, the player and the group. */
  protected overLayers(_gl: GL, _view: View, _kx: number, _ky: number): void {}

  /** LayerMeshes::render. `own`: with its own tiles though it lies over the layer in view. */
  private drawLayer(l: LayerGL, view: View, kx: number, ky: number, own = false): void {
    const gl = this.gl;
    const cur = view.layer;
    const r = l.rooms!;
    const noTex = l.z > cur && !own;
    const color: RGBA = !noTex ? withAlpha(WHITE, 0.9) : withAlpha(GRAY70, 0.2 * this.ways.above);
    const begin = (): void => {
      gl.useProgram(this.room.p);
      gl.bindVertexArray(l.roomVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, l.roomVbo);
    };
    begin();
    const draw = (cat: Category, c: RGBA, white = false) => {
      const range = r.ranges[cat];
      if (!range.count) return;
      const t = this.arrays[CATEGORY_TEX[cat]];
      if (!white && !t) return; // still loading
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, t ?? null);
      gl.uniform4fv(this.room.u.uColor!, c);
      gl.uniform1i(this.room.u.uWhite!, white ? 1 : 0);
      gl.vertexAttribIPointer(0, 4, gl.INT, 16, range.first * 16);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, range.count);
      this.drawCalls++;
    };
    if (noTex) draw('terrain', withAlpha(WHITE, 0.2 * this.ways.above), true);
    else {
      // MMapper draws the terrain at 90 % over the background. On a transparent
      // one, put the pane's colour under the rooms first, so they look the same
      // and stay opaque (ADR 0085 Transparent addendum 2).
      if (isTransparentBackground(this.bg)) draw('terrain', withAlpha(this.bg, 1), true);
      draw('terrain', color);
    }
    gl.blendFuncSeparate(gl.ZERO, gl.SRC_COLOR, gl.ZERO, gl.ONE);
    draw('tintDark', WHITE, true);
    draw('tintNoSundeath', WHITE, true);
    blendOver(gl);
    if (l.z === cur && this.overGround(gl, view, kx, ky)) begin();
    if (!noTex) {
      // MMapper tints its white flow arrows with the river colour; a set's own coloured marks draw as is (ADR 0088).
      const stream: RGBA = this.streamsAsIs ? color : [WATER[0] * color[0], WATER[1] * color[1], WATER[2] * color[2], color[3]];
      draw('streamIns', stream);
      draw('streamOuts', stream);
      draw('trails', color);
      draw('overlays', color);
    }
    draw('upDown', color);
    draw('doors', color);
    draw('walls', color);
    draw('dotted', color);
    if (l.z !== cur && !own) {
      const d = Math.abs(cur - l.z);
      const alpha = Math.min(1, Math.max(0, (l.z < cur ? 0.5 : 0.1) + 0.03 * d)) * (l.z > cur ? this.ways.above : 1);
      draw('terrain', withAlpha(l.z < cur || noTex ? BLACK : WHITE, alpha), true);
    }
    gl.bindVertexArray(null);
  }

  /** `ink`: the colour shader's uInk (0: as is; LIGHT_BG_INK on a light background). */
  private drawColor(m: FloatMesh, c: RGBA, ink = 0): void {
    if (!m.count) return;
    const gl = this.gl;
    gl.useProgram(this.color.p);
    gl.uniform4fv(this.color.u.uColor!, c);
    gl.uniform1f(this.color.u.uInk!, ink);
    gl.bindVertexArray(m.vao);
    gl.drawArrays(gl.TRIANGLES, 0, m.count);
    this.drawCalls++;
  }

  private drawFont(m: FloatMesh, tex: WebGLTexture | null, screen: boolean, solidOnly = false): void {
    if (!m.count || (!tex && !solidOnly)) return;
    const gl = this.gl;
    gl.useProgram(this.font.p);
    gl.uniform1i(this.font.u.uScreen!, screen ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.bindVertexArray(m.vao);
    gl.drawArrays(gl.TRIANGLES, 0, m.count);
    this.drawCalls++;
  }

  /** Whether the scene meshes were built for this scene and view; if not, notes them (no allocation either way). */
  private sceneCurrent(view: View, cssW: number, cssH: number): boolean {
    const k = this.sceneKey;
    if (
      k.version === this.sceneVersion &&
      k.font === this.fontSize &&
      k.x === view.x &&
      k.y === view.y &&
      k.zoom === view.zoom &&
      k.layer === view.layer &&
      k.w === cssW &&
      k.h === cssH &&
      k.dpr === this.dpr
    ) {
      return true;
    }
    k.version = this.sceneVersion;
    k.font = this.fontSize;
    k.x = view.x;
    k.y = view.y;
    k.zoom = view.zoom;
    k.layer = view.layer;
    k.w = cssW;
    k.h = cssH;
    k.dpr = this.dpr;
    return false;
  }

  /** The token instances into their buffer (made the first time), and how many. */
  private uploadTokens(g: SceneGeometry): void {
    const gl = this.gl;
    const c = this.tokenCounts;
    c.tokens = c.plus = c.arcs = c.hp = 0;
    for (const t of g.tokens) {
      if (t.plus > 0) c.plus++;
      else c.tokens++;
      if (t.hp >= 0) {
        c.arcs++;
        c.hp += Math.round(t.hp * 1000);
      }
    }
    if (g.tokens.length === 0) {
      if (this.tokenMesh) this.tokenMesh.count = 0;
      return;
    }
    const data = this.tokenTex.pack(g.tokens, this.tokenSrc);
    let m = this.tokenMesh;
    if (!m) {
      const vao = gl.createVertexArray()!;
      const vbo = gl.createBuffer()!;
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      const layout: [number, number, number][] = [
        [0, 4, 0],
        [1, 4, 4],
        [2, 3, 8],
        [3, 3, 11],
        [4, 2, 14],
      ];
      for (const [loc, size, off] of layout) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, TOKEN_STRIDE * 4, off * 4);
        gl.vertexAttribDivisor(loc, 1);
      }
      gl.bindVertexArray(null);
      m = this.tokenMesh = { vao, vbo, count: 0 };
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    m.count = g.tokens.length;
  }

  /** Characters, path and labels (MapCanvas::paintCharacters, CharFakeGL::reallyDraw). */
  private drawScene(view: View, cssW: number, cssH: number): void {
    const map = this.map!;
    const s = this.scene;
    if (s.room === null && s.members.length === 0 && s.open === undefined) {
      const c = this.tokenCounts;
      c.tokens = c.plus = c.arcs = c.hp = 0;
      return;
    }
    if (!this.sceneMeshes || !this.sceneCurrent(view, cssW, cssH)) {
      if (!this.sceneMeshes) this.sceneCurrent(view, cssW, cssH);
      const g: SceneGeometry = buildScene(s, { map, view, w: cssW, h: cssH, dpr: this.dpr, font: this.fontMetrics, corner: this.ways.corner, pointers: this.ways.pointers, say: this.sayNames });
      const old = this.sceneMeshes;
      const dyn = this.gl.DYNAMIC_DRAW;
      this.sceneMeshes = {
        roomSel: this.floatMesh(g.roomSel, 10, TEXCOLOR_LAYOUT, dyn, old?.roomSel),
        tris: this.floatMesh(g.tris.data, COLOR_STRIDE, COLOR_LAYOUT, dyn, old?.tris),
        arrows: this.floatMesh(g.arrows.data, FONT_STRIDE, FONT_LAYOUT, dyn, old?.arrows),
        points: this.floatMesh(g.points.data, FONT_STRIDE, FONT_LAYOUT, dyn, old?.points),
        path: this.floatMesh(g.pathQuads.data, COLOR_STRIDE, COLOR_LAYOUT, dyn, old?.path),
        names: this.floatMesh(g.names.data, FONT_STRIDE, FONT_LAYOUT, dyn, old?.names),
      };
      this.uploadTokens(g);
    }
    const m = this.sceneMeshes;
    const gl = this.gl;
    if (m.roomSel.count && this.arrays[TEX.A256]) {
      gl.useProgram(this.texColor.p);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.arrays[TEX.A256] ?? null);
      gl.bindVertexArray(m.roomSel.vao);
      gl.drawArrays(gl.TRIANGLES, 0, m.roomSel.count);
      this.drawCalls++;
    }
    this.drawColor(m.tris, WHITE);
    this.drawFont(m.arrows, this.charArrows, false);
    this.drawFont(m.points, null, false, true);
    this.drawColor(m.path, WHITE);
    const t = this.tokenMesh;
    if (t && t.count > 0) {
      gl.useProgram(this.token.p);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tokenTex.tex);
      gl.bindVertexArray(t.vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, t.count);
      this.drawCalls++;
    }
    this.drawFont(m.names, this.fontTex, true);
  }

  dispose(): void {
    this.disposed = true;
    this.freeLayers();
    this.setConnections(true, null);
    this.deleteMesh(this.ownLetters);
    this.sceneMeshes = this.freeScene();
    const gl = this.gl;
    for (const t of [...this.arrays, this.charArrows, this.fontTex]) if (t) gl.deleteTexture(t);
    this.tokenTex.dispose();
    if (this.tokenMesh) {
      gl.deleteVertexArray(this.tokenMesh.vao);
      gl.deleteBuffer(this.tokenMesh.vbo);
      this.tokenMesh = null;
    }
    for (const p of [this.room, this.color, this.texColor, this.font, this.full, this.token]) gl.deleteProgram(p.p);
    gl.deleteVertexArray(this.fullVao);
  }
}
