// The map's renderer in the app: the web client's flat one, untouched, and the
// looks in 3D by name, one of which draws instead when it is chosen. A look is
// made when it is first chosen and let go when it is left; the flat one stays.
// Frames are asked for only while something moves.

import type { AssetResolver } from '../../../src/map/assets';
import { roomAt } from '../../../src/map/hover';
import type { MapData } from '../../../src/map/model';
import type { RGBA } from '../../../src/map/render/palette';
import { type Projection, type Renderer, type TileStyle, createRenderer } from '../../../src/map/render/renderer';
import type { TokenImageSource } from '../../../src/map/render/tokens';
import { EMPTY_SCENE, type Scene } from '../../../src/map/scene';
import type { View } from '../../../src/map/view';
import type { MapStyle } from '../lab';
import { Camera } from './camera';
import { type GL, Stage } from './gl';
import type { Drawing } from './labels';
import { LightNow, type SkyNow, mistShown } from './light';
import { Overlay } from './overlay';
import type { Frame, MakeStyle, Style } from './style';
import { type World, heightAt, roomOn, worldOf } from './world';

/** So many dots at most are drawn in 3D. */
const FULL = 4.4e6;

export interface StyledHost {
  gl: GL;
  assets: AssetResolver;
  /** Something changed or moves: a frame, please. */
  onChange: () => void;
  style?: TileStyle | undefined;
  styles: Readonly<Record<Exclude<MapStyle, 'flat'>, MakeStyle>>;
  drawing: Drawing;
  /** The compass comes or goes (the core's thread takes its presses). */
  turned(on: boolean): void;
  now(): number;
  /** Something of a look went wrong: the flat map shows again. */
  failed(why: string): void;
}

export class StyledRenderer implements Renderer {
  private readonly flat: Renderer;
  readonly cam = new Camera();
  readonly light = new LightNow();
  private name: MapStyle = 'flat';
  private style: Style | null = null;
  private ready = false;
  private overlay: Overlay | null = null;
  private stage: Stage | null = null;
  private map: MapData | null = null;
  private world: World | null = null;
  private scene: Scene = EMPTY_SCENE;
  private src: TokenImageSource | null = null;
  private last = -Infinity;
  private born = 0;
  private assets: AssetResolver;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private told = false;
  private size = { w: 1, h: 1, dpr: 1 };
  /** Dots of the 3D picture to one of the screen's: less on a very large picture (names and tokens stay sharp). */
  private get sharp(): number {
    return Math.min(1, Math.sqrt(FULL / (this.size.w * this.size.h)));
  }
  /** For checks: there at once, without gliding; and a clock that stands. */
  still = false;
  frames = 0;
  why = '';

  constructor(private readonly h: StyledHost) {
    this.assets = h.assets;
    this.flat = createRenderer(h.gl, h.assets, h.onChange, h.style);
  }

  // ----------------------------------------------------------------- the choice

  choose(name: MapStyle): void {
    if (name === this.name) return;
    this.name = name;
    this.leave();
    if (name !== 'flat') {
      if (!this.overlay) {
        this.overlay = new Overlay(this.h.gl, this.h.drawing, this.h.onChange);
        void this.overlay.symbols.load(this.assets);
      }
      this.overlay.setTokenSource(this.src);
      this.stage ??= new Stage(this.h.gl);
      this.style = this.h.styles[name](this.h);
      this.born = this.h.now();
      this.enter();
    } else {
      this.overlay?.dispose();
      this.stage?.dispose();
      this.overlay = this.stage = this.world = null;
      this.flat.setScene(this.scene);
    }
    this.tell();
    this.h.onChange();
  }
  get chosen(): MapStyle {
    return this.name;
  }
  private leave(): void {
    clearTimeout(this.timer);
    this.style?.dispose();
    this.style = null;
    this.ready = false;
  }
  /** The look gets the map there is. */
  private enter(): void {
    this.ready = false;
    if (!this.style || !this.map) return;
    const w = (this.world = worldOf(this.map));
    this.style.setWorld(w);
    const height = this.style.height ?? ((x: number, y: number) => heightAt(w, x, y));
    this.cam.setGround(height, this.style.top ?? w.top);
    this.overlay!.setWorld(w);
  }
  /** In 3D now. */
  private get deep(): boolean {
    return this.style !== null && this.ready;
  }

  setSky(s: Readonly<SkyNow>): void {
    this.light.set(s);
    if (this.style) this.h.onChange();
  }
  turn(dx: number, dy: number): void {
    if (!this.style) return;
    this.cam.turn(dx, dy);
    this.tell();
    this.h.onChange();
  }
  north(): void {
    this.cam.north();
    this.tell();
    this.h.onChange();
  }
  private tell(): void {
    const on = this.style !== null && this.cam.turned;
    if (on !== this.told) this.h.turned((this.told = on));
  }

  // ------------------------------------------------------------ the worker's seam

  /** How the worker finds rooms in the picture and moves the view: none, as on the flat map. */
  get projection(): Projection | undefined {
    return this.deep ? this.slanted : undefined;
  }
  private readonly slanted: Projection = {
    pan: (v, dx, dy) => this.cam.pan(v, dx, dy),
    zoomAt: (v, steps, x, y) => this.cam.zoomAt(v, steps, x, y),
    fitRooms: (v, you, targets) => this.cam.fitRooms(v, you, targets),
    roomAt: (map, v, x, y) => {
      const under = (room: number): void => {
        const s = this.overlay?.symbols;
        if (!s || s.hover === room) return;
        s.hover = room;
        this.h.onChange();
      };
      under(-1);
      const p = this.cam.groundAt(x, y);
      if (!p || !this.world || this.world.map !== map) return null;
      const room = roomOn(this.world, p.x, p.y, v.layer);
      under(room);
      const rect = room < 0 ? null : this.cam.roomRect(map.x[room]!, map.y[room]!);
      return rect && { room, rect };
    },
  };

  setMap(map: MapData | null): void {
    this.flat.setMap(map);
    this.map = map;
    this.world = null;
    this.overlay?.setWorld(null);
    this.enter();
  }
  resize(w: number, h: number, dpr: number): void {
    this.flat.resize(w, h, dpr);
    this.size = { w: Math.max(1, w), h: Math.max(1, h), dpr: dpr > 0 ? dpr : 1 };
    this.cam.resize(w / this.size.dpr, h / this.size.dpr, this.size.dpr);
  }
  setScene(scene: Scene): void {
    this.scene = scene;
    if (!this.deep) this.flat.setScene(scene);
  }
  setAssets(assets: AssetResolver, style?: TileStyle): void {
    this.flat.setAssets?.(assets, style);
    this.assets = assets;
    void this.overlay?.symbols.load(assets);
  }
  setBackground(color: RGBA): void {
    this.flat.setBackground?.(color);
  }
  setTokenSource(src: TokenImageSource | null): void {
    this.src = src;
    this.flat.setTokenSource?.(src);
    this.overlay?.setTokenSource(src);
  }
  tokensChanged(): void {
    this.flat.tokensChanged?.();
  }
  get tokenCounts(): NonNullable<Renderer['tokenCounts']> | undefined {
    return this.deep ? this.overlay!.counts : this.flat.tokenCounts;
  }
  get complete(): boolean {
    return this.style && this.world ? this.ready : this.flat.complete !== false;
  }

  // -------------------------------------------------------------------- a frame

  render(view: View): void {
    if (!this.style || !this.world) return this.flat.render(view);
    try {
      if (!this.ready) {
        this.ready = this.style.prepare();
        if (!this.ready) {
          this.flat.setScene(this.scene);
          this.flat.render(view);
          return this.h.onChange();
        }
      }
      this.draw(view);
    } catch (e) {
      // A look that fails (a graphics card that cannot) is not to take the map away.
      this.h.failed(e instanceof Error ? e.message : String(e));
      this.choose('flat');
      this.flat.render(view);
    }
  }

  private draw(view: View): void {
    const { gl } = this.h;
    const { cam, light, world } = this;
    const overlay = this.overlay!;
    const { w, h } = this.size;
    clearTimeout(this.timer);
    const now = this.h.now();
    // After a rest the first step is a small one, not the time that has gone.
    const dt = now - this.last > 200 ? 1 / 60 : Math.max(0.001, (now - this.last) / 1000);
    this.last = now;
    this.frames++;
    let on = cam.step(view, dt, this.still);
    this.why = `cam ${on}`;
    on = overlay.walk(this.scene, this.still ? 1 : dt) || on;
    this.why += ` walk ${on}`;
    on = light.step(this.still ? 9 : dt) || on;
    this.why += ` light ${on}`;
    light.now.time = this.still ? 7 : (now - this.born) / 1000;
    const stage = this.stage!;
    const [sw, sh] = [Math.max(1, Math.round(w * this.sharp)), Math.max(1, Math.round(h * this.sharp))];
    stage.begin(sw, sh);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.depthFunc(gl.LEQUAL);
    gl.clearColor(...mistShown(light.now), 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const frame: Frame = {
      gl, world: world!, cam, light: light.now, scene: this.scene, layer: view.layer, dt, time: light.now.time, w: sw, h: sh, you: overlay.you,
      back: () => stage.begin(sw, sh),
      ground: (others) => void overlay.ground(cam, this.scene, light.now.time, others),
    };
    const want = this.style!.draw(frame);
    stage.end(w, h);
    // (The canvas is opaque: what is under the pane never shines through.)
    on = overlay.top(cam, this.scene, this.still ? 1 : dt, 1, view.layer) || on;
    this.why += ` top ${on} want ${want}`;
    if (on || want <= 0) this.h.onChange();
    else if (Number.isFinite(want)) this.timer = setTimeout(this.h.onChange, want);
  }

  dispose(): void {
    this.leave();
    this.overlay?.dispose();
    this.stage?.dispose();
    this.flat.dispose();
  }
}
