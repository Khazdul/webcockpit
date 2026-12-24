// The map's renderer in the app: the web client's flat one, untouched, and the
// looks in 3D by name, one of which draws instead when it is chosen. A look is
// made when it is first chosen and let go when it is left; the flat one stays.
// Frames are asked for only while something moves.

import type { AssetResolver } from '../../../src/map/assets';
import { roomAt } from '../../../src/map/hover';
import type { MapData } from '../../../src/map/model';
import type { RGBA } from '../../../src/map/render/palette';
import type { Projection, Renderer, RoomLayers, TileStyle } from '../../../src/map/render/renderer';
import type { TokenImageSource } from '../../../src/map/render/tokens';
import { EMPTY_SCENE, type Scene } from '../../../src/map/scene';
import type { View } from '../../../src/map/view';
import type { Fog, FogNow } from '../fog/fog';
import type { MapStyle } from '../lab';
import type { PlaceKind } from '../place';
import { OverMap } from '../map-over';
import { Camera } from './camera';
import { Drape } from './drape';
import { type GL, Stage } from './gl';
import type { Drawing } from './labels';
import { LightNow, type SkyNow, mistShown } from './light';
import { Overlay } from './overlay';
import type { Frame, MakeStyle, Style } from './style';
import type { Lens } from '../map-guide';
import { type World, LAYER_STEP, heightAt, roomOn, worldOf } from './world';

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
  /** Fog of war, over whatever look is shown. */
  fog?: Fog;
  /** Something of a look went wrong: the flat map shows again. */
  failed(why: string): void;
}

export class StyledRenderer implements Renderer {
  private readonly flat: OverMap;
  readonly cam = new Camera();
  readonly light = new LightNow();
  private name: MapStyle = 'flat';
  private style: Style | null = null;
  private ready = false;
  private overlay: Overlay | null = null;
  private stage: Stage | null = null;
  /** The room the mouse rests on (Frame.over). */
  private over = -1;
  /** The map's layers, and the cloth they lie on in 3D. */
  private lit: RoomLayers | null = null;
  private drape: Drape | null = null;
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

  constructor(private readonly h: StyledHost) {
    this.assets = h.assets;
    this.flat = new OverMap(h.gl, h.assets, h.onChange, h.style);
    const { fog } = h;
    // (The way, the pins and the room pointed at are seen through the fog.)
    this.flat.shroud = (view) => {
      fog?.draw(h.gl, view, this.size.w, this.size.h, this.size.dpr);
      this.flat.drawOver(view);
    };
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
      this.style = this.h.styles[name]({ gl: this.h.gl, drawing: this.h.drawing, tiles: () => this.flat.tiles ?? null });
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
    this.drape?.dispose();
    this.drape = null;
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
    this.cam.setGround(height, this.style.top ?? w.top, this.style.tilt);
    this.overlay!.setWorld(w, this.style);
    this.ground = height;
    this.step = this.style.height ? 0 : LAYER_STEP;
    this.drapeOver();
  }
  private ground: (x: number, y: number) => number = () => 0;
  /** How far a layer is over the one below: none on a style's own ground, where all lie in one plane. */
  private step = LAYER_STEP;
  /** In 3D now. */
  private get deep(): boolean {
    return this.style !== null && this.ready;
  }

  setSky(s: Readonly<SkyNow>): void {
    this.light.set(s);
    if (this.style) this.h.onChange();
  }
  /** The character has come under a roof, or out from under it (settled); null: the weather is off. */
  setUnder(kind: PlaceKind | null, lamp: number): void {
    this.flat.setUnder(kind, lamp, () => !this.deep && this.h.onChange());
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
      const up = v.layer * this.step;
      const p = this.cam.groundAt(x, y, up);
      if (!p || !this.world || this.world.map !== map) return null;
      const room = roomOn(this.world, p.x, p.y, v.layer);
      under(room);
      const rect = room < 0 ? null : this.cam.roomRect(map.x[room]!, map.y[room]!, up);
      if (rect && room !== this.over) {
        this.over = room;
        this.h.onChange();
      }
      return rect && { room, rect };
    },
  };
  /** For what shows a room beside something (../map-guide.ts): none on the flat map. */
  get lens(): Lens | null {
    return this.deep ? this.slantedLens : null;
  }
  private readonly slantedLens: Lens = {
    rect: (x, y, z) => this.cam.roomRect(x, y, z * this.step) ?? { x: -1e4, y: -1e4, w: 1, h: 1 },
    seen: (v, px, py) => this.cam.aim(v, v.x, v.y, this.cam.lift * (this.ground(v.x, v.y) + v.layer * this.step), px, py),
    fit: (v, you, targets, w, h) => this.cam.fitRooms(v, you, targets, w, h, 40),
  };

  setMap(map: MapData | null): void {
    this.flat.setMap(map);
    this.h.fog?.setMap(map);
    this.map = map;
    this.over = -1;
    this.world = null;
    this.lit = null; // (it is of the old one: the worker says it again)
    this.overlay?.setWorld(null);
    this.drapeOver();
    this.enter();
  }
  resize(w: number, h: number, dpr: number): void {
    this.flat.resize(w, h, dpr);
    this.size = { w: Math.max(1, w), h: Math.max(1, h), dpr: dpr > 0 ? dpr : 1 };
    this.cam.resize(w / this.size.dpr, h / this.size.dpr, this.size.dpr);
  }
  setScene(scene: Scene): void {
    if (scene.room !== this.scene.room) this.over = -1;
    this.scene = scene;
    this.h.fog?.setScene(scene);
    if (!this.deep) this.flat.setScene(scene);
  }
  setLayers(layers: RoomLayers | null): void {
    this.lit = layers;
    this.flat.setLayers?.(layers);
    this.drapeOver();
  }
  /** Layers are lit that are not drawn yet (tools/map3d waits for them). */
  get waits(): boolean {
    return this.deep ? !!this.drape?.waits : this.flat.waits;
  }
  /** The cloth is made when something is lit in 3D, and empty when nothing is. */
  private drapeOver(): void {
    if (this.lit && this.style && this.world) (this.drape ??= new Drape(this.h.gl, this.h.onChange)).set(this.world, this.lit, this.style.height, this.style.stepped);
    else this.drape?.clear();
  }
  setAssets(assets: AssetResolver, style?: TileStyle): void {
    this.flat.setAssets?.(assets, style);
    this.assets = assets;
    void this.overlay?.symbols.load(assets);
  }
  setBackground(color: RGBA): void {
    this.flat.setBackground?.(color);
    this.h.fog?.setBackground(color);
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
    cam.lift = this.style!.lift?.(cam.scale) ?? 1;
    let on = cam.step(view, dt, this.still);
    on = overlay.walk(this.scene, this.still ? 1 : dt, cam.lift) || on;
    on = light.step(this.still ? 9 : dt) || on;
    light.now.time = this.still ? 7 : (now - this.born) / 1000;
    const fog: FogNow | null = this.h.fog?.frame(gl, view) ?? null;
    light.now.fog = fog;
    const stage = this.stage!;
    const [sw, sh] = [Math.max(1, Math.round(w * this.sharp)), Math.max(1, Math.round(h * this.sharp))];
    stage.begin(sw, sh);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.depthFunc(gl.LEQUAL);
    gl.clearColor(...mistShown(light.now), 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    let laid = false;
    const frame: Frame = {
      gl, world: world!, cam, light: light.now, scene: this.scene, layer: view.layer, dt, time: light.now.time, w: sw, h: sh, you: overlay.you, over: this.over, feet: overlay.feet(cam, this.scene), fog,
      back: () => stage.begin(sw, sh),
      cloth: () => {
        if (!laid) this.drape?.draw(cam, view.layer, fog);
        laid = true;
      },
      ground: (others) => {
        frame.cloth();
        overlay.ground(cam, this.scene, light.now.time, others);
      },
    };
    const want = this.style!.draw(frame);
    stage.end(w, h);
    // (The canvas is opaque: what is under the pane never shines through.)
    on = overlay.top(cam, this.scene, this.still ? 1 : dt, 1, view.layer, fog) || on;
    if (on || want <= 0) this.h.onChange();
    else if (Number.isFinite(want)) this.timer = setTimeout(this.h.onChange, want);
  }

  dispose(): void {
    this.leave();
    this.overlay?.dispose();
    this.stage?.dispose();
    this.h.fog?.dispose();
    this.flat.dispose();
  }
}
