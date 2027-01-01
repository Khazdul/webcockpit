// The web client's flat map: MMapper's, with what lies over the rooms and
// under the characters (over.ts: what a search found, what is marked, the
// room that is pointed at). The desktop app has a flat map of its own with
// the same layer (native/core/map-over.ts), and a saved run has none.

import type { AssetResolver } from '../assets';
import type { MapData } from '../model';
import type { Scene } from '../scene';
import { OverLayer, type SignPicture } from './over';
import type { Renderer, TileStyle } from './renderer';
import { WebGLMapRenderer } from './webgl';

class WebMap extends WebGLMapRenderer {
  private readonly laid: OverLayer;
  private signs: SignPicture = () => null;

  constructor(gl: WebGL2RenderingContext, assets: AssetResolver, onChange?: () => void, style?: TileStyle) {
    super(gl, assets, onChange, style);
    this.laid = new OverLayer(gl, (name, size) => this.signs(name, size));
    this.shroud = (view) => this.laid.draw(view);
  }
  setSignSource(src: SignPicture): void {
    this.signs = src;
  }
  override setMap(map: MapData | null): void {
    super.setMap(map);
    this.laid.setMap(map);
  }
  override resize(width: number, height: number, dpr: number): void {
    super.resize(width, height, dpr);
    this.laid.resize(width, height, dpr);
  }
  override setScene(s: Scene): void {
    super.setScene(s);
    this.laid.setScene(s);
  }
  override dispose(): void {
    this.laid.dispose();
    super.dispose();
  }
}

export const createWebRenderer = (gl: WebGL2RenderingContext, assets: AssetResolver, onChange?: () => void, style?: TileStyle): Renderer => new WebMap(gl, assets, onChange, style);
