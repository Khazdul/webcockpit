// The flat map with its layers lit (field.ts, core/map-layers.ts), names of its
// own (names.ts) and calm mazes (crowd.ts): the web client's renderer and, for
// the layers, two draws of its own, each one triangle over the
// picture: the lit rooms under the walls and signs, the patches from afar
// over the rooms. What is not lit steps back under both.

import type { AssetResolver } from '../../../src/map/assets';
import type { MapData } from '../../../src/map/model';
import { type RGBA, isLightBackground, isTransparentBackground } from '../../../src/map/render/palette';
import type { RoomLayers, TileStyle } from '../../../src/map/render/renderer';
import { WebGLMapRenderer } from '../../../src/map/render/webgl';
import { type View, pxPerRoom } from '../../../src/map/view';
import { type Scene } from '../../../src/map/scene';
import { type ConnectionShare, buildConnectionsOf } from '../../../src/map/render/connections';
import type { TiesNow } from '../map3d/ties';
import type { PlaceKind } from '../place';
import { dressed } from './crowd';
import { type Mark, Marks } from './marks';
import { FlatNames, peopled } from './names';
import { Under } from './under';
import { whole } from './light-grid';
import { type GL, LitField, type Shader, nearness, programSteps, softLevel } from './field';

const VS = /* glsl */ `#version 300 es
uniform vec4 uView;
uniform float uW;
out vec2 vAt;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0;
  vAt = p * uW / uView.zw + uView.xy;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const VEIL_FS = /* glsl */ `#version 300 es
precision highp float;
uniform vec4 uColor;
out vec4 oColor;
void main() { oColor = uColor; }`;

export class FlatMap extends WebGLMapRenderer {
  protected readonly again: () => void;
  private lit: RoomLayers | null = null;
  private data: MapData | null = null;
  /** Made at the first draw that needs it; what is large goes when nothing is lit. */
  private made: { field: LitField; veil: Shader; vao: WebGLVertexArrayObject; gl: GL } | null = null;
  private back: RGBA = [0, 0, 0, 1];
  private size = { w: 1, h: 1, dpr: 1 };
  /** The shadow over the rooms under the sky while the character is under a roof. */
  private readonly under = new Under();
  private you: number | null = null;
  private more: () => void = () => {};

  setUnder(kind: PlaceKind, lamp: number, more: () => void): void {
    this.more = more;
    this.under.set(kind, lamp, performance.now());
    more();
  }
  override setScene(scene: Scene): void {
    super.setScene(scene);
    this.you = scene.room;
    this.people = peopled(scene.room, scene.members);
  }

  private readonly names = new FlatNames();
  private people: readonly number[] = [];
  /** For checks: the names are there at once. */
  still = false;
  private last = 0;
  protected override shareOf(map: MapData): ConnectionShare {
    return (this.dress = dressed(map)).all;
  }
  private dress: ReturnType<typeof dressed> | null = null;
  private readonly says = new Marks();
  /** Called by map-over.ts, under the characters. */
  protected readonly spot = { over: -1 };
  protected drawLive(gl: GL, view: View, list: readonly Mark[]): void {
    const { size, tiles } = this;
    if (tiles) this.says.live(gl, view, size.w / size.dpr, size.h / size.dpr, tiles.a128, list);
  }
  protected override underLines(gl: GL, view: View, kx: number, ky: number, lines: { vao: WebGLVertexArrayObject; count: number }, dark: boolean): void {
    const { size, tiles } = this;
    if (tiles) this.says.rims(gl, view, kx, ky, size.w / size.dpr, size.h / size.dpr, tiles.a128, lines, dark);
  }
  /** Over the fog, so that a name is seen whole or not at all: called by map3d/styled.ts. */
  drawNames(gl: GL, view: View, fog: { turn: number; at(x: number, y: number): number } | null): void {
    const { letters, size } = this;
    if (!letters) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000));
    this.last = now;
    const { verts, on } = this.names.step(letters, { view, w: size.w / size.dpr, h: size.h / size.dpr, dpr: size.dpr, light: isLightBackground(this.back), tokens: this.people, you: this.you ?? -1, over: this.spot.over, fog }, dt, this.still);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const { tiles } = this;
    if (tiles) this.says.plates(gl, view, size.w / size.dpr, size.h / size.dpr, size.dpr, tiles.a128, verts && this.names.plates());
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.drawLetters(verts);
    if (on) this.again();
  }

  private tied = '';
  /** Which connections are drawn (map3d/ties.ts): as MMapper has them, those near by, or none; the room's one points at clearly. */
  setTies(ties: TiesNow, layer: number): void {
    const { data } = this;
    const now = `${ties.mode}|${ties.turn}|${layer}`;
    if (!data || now === this.tied) return;
    this.tied = now;
    const all = ties.mode === 'all';
    this.says.ways = ties.mode !== 'off';
    const rooms = [...ties.own.keys(), ...ties.near.keys()];
    this.setConnections(all, rooms.length ? buildConnectionsOf(data, layer, rooms, this.dress!.of((a, b) => ({ alpha: all ? ties.whole(a, b) : Math.max(ties.near.get(a) ?? 0, ties.near.get(b) ?? 0, ties.whole(a, b)), middle: 0.4 * ties.whole(a, b) }))) : null);
  }

  constructor(gl: GL, assets: AssetResolver, onChange: () => void = () => {}, style?: TileStyle) {
    super(gl, assets, onChange, style);
    this.again = onChange;
    this.ways.texts = true;
    this.ways.above = 0.2;
    this.ways.corner = 58;
    this.ways.pointers = false; // (The pane has them: src/map/beacons.ts.)
  }
  override render(view: View): void {
    // (From afar the snow over a cave would outshine the cave.)
    this.ways.land = 0.18 + 0.16 * Math.min(1, Math.max(0, (pxPerRoom(view.zoom, view.layer) - 8) / 20));
    super.render(view);
  }
  /** Layers are lit that are not drawn yet. */
  get waits(): boolean {
    return !!this.made?.field.waits;
  }
  override setBackground(color: RGBA): void {
    super.setBackground(color);
    this.back = color;
  }
  override resize(width: number, height: number, dpr: number): void {
    super.resize(width, height, dpr);
    this.size = { w: Math.max(1, width), h: Math.max(1, height), dpr: dpr > 0 ? dpr : 1 };
  }
  override setMap(map: MapData | null): void {
    super.setMap(map);
    this.data = map;
    this.tied = '';
    this.under.setMap(map);
    this.names.setMap(map, this.doorTexts);
    this.says.setMap(map);
    this.setLayers(null);
  }
  setLayers(layers: RoomLayers | null): void {
    this.lit = this.data && layers;
    if (this.lit) this.made?.field.set(this.data!, this.lit);
    else this.made?.field.clear();
  }

  protected override overGround(gl: GL, view: View, kx: number, ky: number): boolean {
    if (!this.lit) return false;
    const field = this.begin(gl);
    if (!field.want(view.layer)) return false;
    const near = nearness(44 * view.zoom);
    if (field.ground) this.draw(gl, view, kx, ky, -2, 0.94);
    if (field.layers && near > 0) {
      this.veil(gl, 0.5 * near);
      this.draw(gl, view, kx, ky, -1, near);
    }
    return true;
  }
  protected override overLayers(gl: GL, view: View, kx: number, ky: number): void {
    const { size, tiles } = this;
    if (tiles) this.says.still(gl, view, kx, ky, size.w / size.dpr, size.h / size.dpr, tiles.a128);
    this.shade(gl, view, kx, ky);
    const far = 1 - nearness(44 * view.zoom);
    if (!this.lit || far <= 0) return;
    const field = this.begin(gl);
    // (`want` here too: a floor without rooms of its own has no ground to draw over.)
    if (!field.want(view.layer) || !field.layers) return;
    this.veil(gl, 0.42 * far);
    this.draw(gl, view, kx, ky, softLevel(44 * view.zoom), far);
  }

  private shade(gl: GL, view: View, kx: number, ky: number): void {
    const m = this.data;
    const r = this.you;
    if (this.under.draw(gl, view, kx, ky, m && r !== null ? [m.x[r]! + 0.5, m.y[r]! + 0.5] : null, performance.now())) this.more();
  }

  private begin(gl: GL): LitField {
    if (!this.made) {
      this.made = { field: new LitField(gl, VS, ['uView', 'uW'], this.again), veil: whole(programSteps(gl, VS, VEIL_FS, ['uView', 'uW', 'uColor'], true)), vao: gl.createVertexArray()!, gl };
      this.made.field.set(this.data!, this.lit!);
    }
    return this.made.field;
  }
  private draw(gl: GL, view: View, kx: number, ky: number, level: number, share: number): void {
    const { field, vao } = this.made!;
    const w = 60 - 7 * field.floor;
    const u = field.use((kx * this.size.w) / 2 / w, this.size.dpr);
    gl.uniform4f(u.uView!, view.x, view.y, kx, ky);
    gl.uniform1f(u.uW!, w);
    field.what(level, share);
    gl.bindVertexArray(vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  /** The background over all that is drawn, not over a clear pane's empty space (webgl.ts `fade`). */
  private veil(gl: GL, a: number): void {
    const { p, u } = this.made!.veil;
    const clear = isTransparentBackground(this.back);
    gl.useProgram(p);
    gl.uniform4f(u.uView!, 0, 0, 1, 1);
    gl.uniform1f(u.uW!, 1);
    const [r, g, b] = this.back;
    if (clear) {
      gl.blendFuncSeparate(gl.DST_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      gl.uniform4f(u.uColor!, r * a, g * a, b * a, a);
    } else gl.uniform4f(u.uColor!, r, g, b, a);
    gl.bindVertexArray(this.made!.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (clear) gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  private free(): void {
    if (!this.made) return;
    const { field, veil, vao, gl } = this.made;
    field.dispose();
    gl.deleteProgram(veil.p);
    gl.deleteVertexArray(vao);
    this.made = null;
  }
  override dispose(): void {
    super.dispose();
    this.under.dispose();
    this.says.dispose();
    this.free();
  }
}
