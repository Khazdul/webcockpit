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
import { OVER_MS, type View } from '../../../src/map/view';
import type { Fog, FogNow } from '../fog/fog';
import type { Under } from '../../../src/map/room-info';
import { LAB, type MapStyle } from '../lab';
import type { PlaceKind } from '../place';
import { OverMap } from '../map-over';
import { Beat } from './beat';
import { Camera } from './camera';
import { Drape } from './drape';
import { MOUND } from './earth';
import { Fade, type GL, NoProgram, Program, Stage } from './gl';
import { HOLD_MS, overAt } from './leap';
import type { Drawing } from './labels';
import { Pace, REST } from './pace';
import { underSky } from './open-sky';
import { Auto, LEVEL_NAMES, type LevelName, type Quality, SLOW, fineOf, levelAt } from './levels';
import { LightNow, NOON, type SkyNow, mistShown, skyAt } from './light';
import { Overlay } from './overlay';
import type { Shelf } from './kept';
import { type Slow, clock, part, some, until } from './slow';
import type { Frame, MakeStyle, Style } from './style';
import type { Lens } from '../../../src/map/guide';
import { type Ties, TiesNow } from './ties';
import { type World, heightAt, inRock, roomOn, worldSlowly } from './world';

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
  /** The computer is on mains (without it: yes). */
  mains?(): boolean;
  /** The last picture has been on the screen: false while nobody sees the map, and then nothing is drawn for what only moves by itself. */
  shown?(): boolean;
  /** When that was (as `now`; 0: not yet), and how many pictures a second the screen has (0: not known). */
  screen?(): readonly [number, number];
  /** The room of one whom the view follows instead of the player. */
  led?(): number | null;
  /** Fog of war, over whatever look is shown. */
  fog?: Fog;
  /** `auto` has come to another level; a level that was chosen is too much: a picture comes every so many ms (0: no more). */
  auto?(level: LevelName): void;
  slow?(ms: number): void;
  /** Something of a look went wrong: the flat map shows again. */
  failed(why: string): void;
  /** A look is being made; '': it is not any more, or it is made and has stood for a while. */
  making?(name: string): void;
  /** What is kept of the map that is there now (kept.ts). */
  shelf?(): Shelf | null;
  /** A look has been made ready. */
  made?(name: MapStyle, parts: readonly Part[], longest: number): void;
}

/** A look in 3D: the one that is shown, or the next, which is made ready beside it. */
interface Side {
  name: MapStyle;
  /** The level it is made for (levels.ts). */
  fine: number;
  style: Style;
  overlay: Overlay;
  world: World;
  /** The map's layers lie on this cloth. */
  drape: Drape | null;
  ground: (x: number, y: number) => number;
  born: number;
}

/** Ms worked at a time on the next look, and the pause after it, in which the thread draws and hears (the text has a thread of its own). */
const WORK_MS = 8;
/** While it waits for something made elsewhere (a shader), it asks so often. */
const WAIT_MS = 3;
/** A part of the making began when so much work was done, ms, and at this time since the choice; '': the end. */
export interface Part { name: string; work: number; at: number }
/** How long the one goes over into the other, ms. */
const FADE_MS = 320;
/** So long a new look must have stood, before it is said to be well. */
const PROVED_MS = 5000;
/** So often a map that nobody sees asks whether somebody does, ms. */
const UNSEEN = 250;
/** But so many of the screen's pictures first, at each: a large one may be on the screen a moment after it was due. */
const TRIES = 12;

export class StyledRenderer implements Renderer {
  private readonly flat: OverMap;
  readonly cam = new Camera();
  readonly light = new LightNow();
  private name: MapStyle = 'flat';
  /** What is drawn; null: the flat map. */
  private on: Side | null = null;
  /** The next look at work; `made` when it only waits for a frame. */
  private work: { steps: Slow; free: (() => void)[]; made: Side | null } | null = null;
  private pushing: ReturnType<typeof setTimeout> | undefined;
  private fade: Fade | null = null;
  private fading = -Infinity;
  /** The view is elsewhere from the next picture on: what it was; and that the picture fading is that. */
  private left: View | null = null;
  private leapt = false;
  /** Since when that stands and waits for the new one to be whole; null: it goes. */
  private stands: number | null = null;
  private stage: Stage | null = null;
  /** When the last picture was to be seen (Beat.seen). */
  private seen = -Infinity;
  /** The room whose box is open (Frame.over). */
  private over = -1;
  /** The same, also when it is in the fog: its ground is lit. */
  private shone = -1;
  private lit: RoomLayers | null = null;
  private map: MapData | null = null;
  private scene: Scene = EMPTY_SCENE;
  private src: TokenImageSource | null = null;
  private last = -Infinity;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private told = false;
  private size = { w: 1, h: 1, dpr: 1 };
  /** Dots of the 3D picture to one of the screen's, each way: less on a very large picture (names and tokens stay sharp), more where edges are to be the finest. */
  private get sharp(): number {
    const { dots, over } = levelAt(this.fine);
    return Math.min(over, Math.sqrt(dots / (this.size.w * this.size.h)));
  }
  /** The level of what is drawn (levels.ts). */
  private get fine(): number {
    return this.on?.fine ?? fineOf('high');
  }
  private quality: Quality = 'auto';
  private auto = new Auto();
  private slow = 0;
  private whole = 0;
  /** The next picture is wanted at once: the view, or something in it, is on its way. */
  private goes = true;
  /** (Levels are the Landscape's; the others have one.) */
  private fineFor(name: MapStyle): number {
    return name !== 'land' ? fineOf('high') : this.quality === 'auto' ? this.auto.fine : fineOf(this.quality);
  }
  /** `auto`: where that begins. A look of the new level is made beside the old. */
  setQuality(q: Quality, auto: LevelName): void {
    if (q === this.quality && (q !== 'auto' || fineOf(auto) === this.auto.fine)) return;
    this.quality = q;
    if (q === 'auto') this.auto = new Auto(fineOf(auto));
    this.tellSlow(0);
    this.begin();
    this.h.onChange();
  }
  private tellSlow(ms: number): void {
    if (ms === this.slow) return;
    this.h.slow?.((this.slow = ms));
  }
  /** What a whole picture takes, and what follows of it for the level. */
  private weigh(now: number): void {
    if (this.on?.name !== 'land' || this.work || this.fading !== -Infinity) return this.auto.anew();
    const { took } = this.beat;
    if (this.quality !== 'auto') return void (now - this.on.born > 5000 && this.tellSlow(took > SLOW ? this.slow || Math.round(this.beat.every * this.beat.screen) : took < SLOW * 0.7 ? 0 : this.slow));
    const dots = this.size.w * this.size.h * this.sharp ** 2;
    if (now - this.on.born > 5000 && this.auto.look(now, took, dots)) {
      this.h.auto?.(LEVEL_NAMES[this.auto.fine]!);
      this.begin();
    }
  }
  private readonly pace = new Pace();
  /** When the hand last moved the view, and whether the last picture was made for a view on its way. */
  private hand = -Infinity;
  private moving = false;
  private touch(): void {
    this.hand = this.h.now();
  }
  /** When a picture that is asked for now may begin; that it does; and that the card is done with it. */
  readonly beat = new Beat();
  next(now: number): number {
    if (this.h.screen) this.beat.screened(...this.h.screen());
    return this.beat.next(now, this.goes);
  }
  began(now: number): void {
    this.beat.began(now);
  }
  /** The picture that was drawn last took so long, till the card was done with it, ms. */
  took(ms: number): void {
    this.beat.ended(this.h.now());
    if (this.on && this.moving) this.pace.took(ms, this.beat.missed);
  }
  /** For checks: there at once, without gliding; and a clock that stands. */
  still = false;
  private readonly ask: () => void;
  /** With `still`: the second it stands at. */
  second = 7;
  frames = 0;
  /** The longest the thread was held while a look was made ready, ms, and how long it took in all. */
  readonly held = { longest: 0, all: 0, parts: [] as Part[] };

  private readonly h: StyledHost;
  /** The kept land (Stage.kept) is not as it would be drawn now. The air's own timer asks without this. */
  private stale = true;
  /** When the land wants to be drawn again, and what it was drawn with. */
  private landAt = -Infinity;
  /** When the light was last taken on with the land (LightNow.creep). */
  private crept = -Infinity;
  private drawnWith = '';

  constructor(host: StyledHost) {
    const h = (this.h = { ...host, onChange: () => ((this.stale = true), host.onChange()) });
    this.ask = host.onChange;
    this.flat = new OverMap(h.gl, h.assets, h.onChange, h.style);
    const { fog } = h;
    // (The way, the pins and the room pointed at are seen through the fog.)
    this.flat.shroud = (view) => {
      fog?.draw(h.gl, view, this.size.w, this.size.h, this.size.dpr);
      this.flat.drawNames(h.gl, view, fog?.clear ?? null);
      this.flat.drawOver(view);
    };
  }

  // ----------------------------------------------------------------- the choice

  /** Until the new look is ready the map there is goes on. */
  choose(name: MapStyle): void {
    if (name === this.name) return;
    this.name = name;
    this.begin();
    this.h.onChange();
  }
  get chosen(): MapStyle {
    return this.name;
  }
  private begin(): void {
    this.cancel();
    const { name, map } = this;
    if (name === 'flat' || !map || (this.on?.name === name && this.on.fine === this.fineFor(name))) return;
    // (Another level of a look that stands is no trial of the card, nor a look that has stood: the app may end meanwhile for any reason.)
    if (this.on?.name !== name && !this.stood.has(name)) this.h.making?.(name);
    const free: (() => void)[] = [];
    const work = (this.work = { steps: this.make(name, map, free, (s) => (work.made = s)), free, made: null as Side | null });
    const a = this.h.now();
    Object.assign(this.held, { longest: 0, all: 0, parts: [] });
    clock.said = (name) => {
      const { held, begun } = this;
      held.parts.push({ name, work: held.all + (begun ? performance.now() - begun : 0), at: this.h.now() - a });
    };
    part('shaders asked for');
    this.push();
  }
  private proving: ReturnType<typeof setTimeout> | undefined;
  /** The looks that have been well since the start. */
  private readonly stood = new Set<MapStyle>();
  /** When the piece now at work began. */
  private begun = 0;
  private cancel(): void {
    clearTimeout(this.pushing);
    clearTimeout(this.proving);
    this.h.making?.('');
    for (const f of this.work?.free ?? []) f();
    this.work = null;
  }
  private push(pause = 0): void {
    this.pushing = setTimeout(() => {
      const { work } = this;
      if (!work) return;
      const a = (this.begun = performance.now());
      try {
        if (!some(work.steps, WORK_MS)) this.push(performance.now() - a < 1 ? WAIT_MS : 0); // (Stopped so soon: it waits for something.)
        else {
          // (Nothing is at work until a picture is asked for, and nobody may be looking.)
          this.h.making?.('');
          this.h.onChange();
        }
      } catch (e) {
        if (this.anew(e)) return;
        this.fail(e);
      }
      const ms = performance.now() - a;
      this.held.longest = Math.max(this.held.longest, ms);
      this.held.all += ms;
      this.begun = 0;
    }, pause);
  }
  /** What was kept of the map may be why a look fails: once it is made without. */
  private anew(e: unknown): boolean {
    if (e instanceof NoProgram) return false; // (That is the driver's.)
    const shelf = this.dropped ? null : this.h.shelf?.();
    if (!shelf) return false;
    this.dropped = true;
    console.log(`map: ${this.name} is made anew, without what was kept: ${e instanceof Error ? e.message : String(e)}`);
    shelf.drop();
    this.begin();
    return true;
  }
  private dropped = false;
  /** A look, in pieces of a ms or so; what has been made of it goes by `free`. */
  private *make(name: Exclude<MapStyle, 'flat'>, map: MapData, free: (() => void)[], done: (s: Side) => void): Slow {
    const { h } = this;
    const shelf = h.shelf?.() ?? null;
    this.fade ??= new Fade(h.gl);
    this.stage ??= new Stage(h.gl);
    const fine = this.fineFor(name);
    const style = h.styles[name]({ gl: h.gl, fine, drawing: h.drawing, tiles: () => this.flat.tiles ?? null, changed: h.onChange, shelf });
    free.push(() => style.dispose());
    yield;
    const overlay = new Overlay(h.gl, h.drawing, h.onChange);
    free.push(() => overlay.dispose());
    overlay.setTokenSource(this.src);
    const symbols = (style.look?.signs ? Promise.resolve() : overlay.symbols.load());
    let loaded = false;
    void symbols.then(() => (loaded = true));
    yield;
    part('world');
    const world = yield* worldSlowly(map, shelf);
    yield;
    style.setWorld(world);
    while (!style.prepare()) yield true;
    part('names, signs');
    yield* overlay.setWorld(world, style);
    const side: Side = { name, fine, style, overlay, world, drape: null, ground: style.height ?? ((x, y) => heightAt(world, x, y)), born: h.now() };
    free.push(() => side.drape?.dispose());
    if (this.lit) this.drapeOver(side);
    part('waiting for shaders');
    yield* until(() => Program.allDone);
    part('waiting for signs');
    yield* until(() => loaded);
    part('');
    h.made?.(name, this.held.parts, this.held.longest);
    done(side);
  }
  private drop(s: Side | null): void {
    s?.drape?.dispose();
    s?.overlay.dispose();
    s?.style.dispose();
  }
  /** How much of the kept picture is seen now; 0: none. */
  private fadeSeen(): number {
    const gone = (this.h.now() - this.fading) / (this.leapt ? OVER_MS : FADE_MS);
    return gone < 1 ? overAt(Math.max(0, gone)) : 0;
  }
  /** All that belongs in the picture is in it: its layers, its names. */
  private get allThere(): boolean {
    return this.complete && !this.waits && !this.on?.overlay.late;
  }
  /** The picture of `view` as it is seen now, to fade from. */
  private keep(view: View): void {
    // (With everyone where they stood in it: one who is followed is not gone from it before it goes.)
    const { scene, was } = this;
    const then = was.room !== null && scene.room !== null;
    if (then) {
      this.show(was);
      this.kept = { led: this.wasLed };
    }
    if (this.on) this.draw(view);
    else this.renderFlat(view);
    if (then) this.show(scene);
    this.kept = null;
    const seen = this.fadeSeen();
    if (seen > 0) this.fade?.draw(seen);
    (this.fade ??= new Fade(this.h.gl)).take(this.size.w, this.size.h);
    this.fading = this.h.now();
  }
  /** The other look from the next frame on, over the last picture of this one. */
  private change(view: View): void {
    const to = this.work?.made ?? null;
    if (!this.still) this.keep(view);
    this.leapt = false;
    this.stands = null;
    this.drop(this.on);
    this.on = to;
    this.work = null;
    clearTimeout(this.timer);
    // (A driver may also fall over the first pictures.)
    clearTimeout(this.proving);
    if (to && !this.stood.has(to.name)) {
      this.h.making?.(to.name);
      this.proving = setTimeout(() => (this.stood.add(to.name), this.h.making?.('')), PROVED_MS);
    }
    if (to) {
      this.cam.setGround(to.ground, to.style.top ?? to.world.top, to.style.tilt);
      this.fresh = true;
      if (this.lit) this.drapeOver(to);
    } else {
      this.stage?.dispose();
      this.stage = null;
      this.flat.setScene(this.scene);
    }
    this.tell();
  }
  /** The first picture of a look: the camera is there at once. */
  private fresh = false;
  private fail(e: unknown): void {
    // A look that fails (a graphics card that cannot) is not to take the map away.
    this.h.failed(e instanceof Error ? e.message : String(e));
    this.cancel();
    this.name = 'flat';
    this.drop(this.on);
    this.on = null;
    this.fade?.free();
    this.flat.setScene(this.scene);
    this.tell();
    this.h.onChange();
  }

  private sky: Readonly<SkyNow> = NOON;
  /** The character is in the rock: the map knows it of a hall that MUME calls a building. */
  private rock = false;
  /** It stands under the open sky in a room that MUME calls a building (open-sky.ts); which room that was asked of. */
  private open = false;
  private asked: readonly [World | null, number] = [null, -1];
  /** The view is with another of the group: what the game says of the place is about the character's own. */
  private elsewhere = false;
  private get skyHere(): Readonly<SkyNow> {
    return skyAt(this.elsewhere ? { ...this.sky, place: 'open' } : this.sky, this.rock, this.open);
  }
  setSky(s: Readonly<SkyNow>): void {
    this.sky = s;
    this.light.set(this.skyHere);
    // (The sun creeps on with the land's own pictures, and has one a second when there are none: see `frame`.)
    this.crept = this.h.now();
    this.landAt = Math.min(this.landAt, this.crept + this.light.idle);
    if (this.on) this.h.onChange();
  }
  /** The character has come under a roof, or out from under it (settled). */
  setUnder(kind: PlaceKind, lamp: number): void {
    this.flat.setUnder(kind, lamp, () => !this.on && this.h.onChange());
  }
  /** When a picture begun now is seen. */
  seenAt(now: number): number {
    return this.beat.seen(now);
  }
  turn(dx: number, dy: number): void {
    if (!this.on) return;
    this.touch();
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
    const on = this.on !== null && this.cam.turned;
    if (on !== this.told) this.h.turned((this.told = on));
  }

  // ------------------------------------------------------------ the worker's seam

  /** How the worker finds rooms in the picture and moves the view: none, as on the flat map. */
  get projection(): Projection | undefined {
    return this.on ? this.slanted : undefined;
  }
  private readonly slanted: Projection = {
    pan: (v, dx, dy) => (this.touch(), this.cam.pan(v, dx, dy)),
    zoomAt: (v, steps, x, y) => (this.touch(), this.cam.zoomAt(v, steps, x, y)),
    fitRooms: (v, you, targets) => this.cam.fitRooms(v, you, targets),
    roomAt: (map, v, x, y) => {
      const under = this.what(map, v, x, y);
      const rect = under && this.cam.roomRect(map.x[under.room]!, map.y[under.room]!, 0);
      return rect && { room: under.room, rect };
    },
  };
  /** What lies under a point of the picture (CSS px), the nearest first: who stands there, a sign, the ground. The one place that says it. */
  what(map: MapData, v: View, x: number, y: number): Under | null {
    const { on } = this;
    if (!on || on.world.map !== map) return null;
    // (A token or a sign stands before its room's edge: it is that room's all the same.)
    const hit = on.overlay.at(x, y, this.cam, this.light.now.fog);
    if (hit) return hit;
    const p = this.cam.groundAt(x, y, 0);
    if (!p) return null;
    let room = roomOn(on.world, p.x, p.y, v.layer);
    // (Where the player's layer has none the land under it or over it is seen.)
    if (room < 0 && on.overlay.plane) room = roomOn(on.world, p.x, p.y, 0);
    return room < 0 ? null : { room };
  }
  /** For what shows a room beside something (src/map/guide.ts): none on the flat map. */
  get lens(): Lens | null {
    return this.on ? this.slantedLens : null;
  }
  /** The scene that is drawn. */
  get drawn(): Scene {
    return this.scene;
  }
  private readonly slantedLens: Lens = {
    outside: (x, y) => this.cam.outside(x + 0.5, y + 0.5, this.on?.ground(x + 0.5, y + 0.5) ?? 0),
    rect: (x, y) => this.cam.roomRect(x, y, 0) ?? { x: -1e4, y: -1e4, w: 1, h: 1 },
    seen: (v, px, py) => this.cam.aim(v, v.x, v.y, this.cam.lift * (this.on?.ground(v.x, v.y) ?? 0), px, py),
    fit: (v, you, targets, w, h) => this.cam.fitRooms(v, you, targets, w, h, Math.min(40, 0.16 * Math.min(w, h))),
  };

  setMap(map: MapData | null): void {
    this.was = EMPTY_SCENE;
    this.flat.setMap(map);
    this.h.fog?.setMap(map);
    this.map = map;
    this.over = this.shone = -1;
    this.lit = null; // (it is of the old one: the worker says it again)
    this.drop(this.on);
    this.on = null;
    this.flat.setScene(this.scene);
    this.tell();
    this.begin();
  }
  resize(w: number, h: number, dpr: number): void {
    this.flat.resize(w, h, dpr);
    this.size = { w: Math.max(1, w), h: Math.max(1, h), dpr: dpr > 0 ? dpr : 1 };
    this.cam.resize(w / this.size.dpr, h / this.size.dpr, this.size.dpr);
  }
  /** The scene of the last picture. */
  private was: Scene = EMPTY_SCENE;
  private wasLed: number | null = null;
  /** Set while the picture that fades is drawn: whom the view followed in it. */
  private kept: { led: number | null } | null = null;
  /** The room of the one whom the view follows. */
  private get led(): number | null {
    return this.kept ? this.kept.led : (this.h.led?.() ?? null);
  }
  private show(scene: Scene): void {
    this.scene = scene;
    if (!this.on) this.flat.setScene(scene);
  }
  setScene(scene: Scene): void {
    this.scene = scene;
    this.stale = true;
    this.h.fog?.setScene(scene);
    if (!this.on) this.flat.setScene(scene);
  }
  /** The room grid (Frame.grid). */
  setGrid(on: boolean): void {
    this.grid = on;
    if (this.on) this.h.onChange();
  }
  /** Land without rooms is greyed (Frame.grey). */
  setGrey(on: boolean): void {
    this.grey = on;
    if (this.on) this.h.onChange();
  }
  private grid = true;
  private grey = true;
  private readonly ties = new TiesNow();
  private modes: Readonly<Record<MapStyle, Ties>> = LAB.map.connections;
  /** The connections (Frame.ties) of each kind of map. */
  setTies(modes: Readonly<Record<MapStyle, Ties>>): void {
    this.modes = modes;
    this.h.onChange();
  }
  /** The room whose box is open: its ground is lit, and all its signs and connections are seen; -1: none. */
  point(room: number, hidden = false): void {
    if (room === this.shone) return;
    this.shone = room;
    this.over = hidden ? -1 : room;
    this.h.onChange();
  }
  /** True while they come or go. */
  private tie(name: MapStyle, dt: number): boolean {
    this.ties.mode = this.modes[name];
    return !!this.map && this.ties.step(this.map, this.scene.room, this.over, dt, this.still);
  }
  private renderFlat(view: View): void {
    const now = this.h.now();
    if (this.tie('flat', Math.min(0.05, Math.max(0.001, (now - this.last) / 1000)))) this.h.onChange();
    this.last = now;
    this.flat.setTies(this.ties, view.layer);
    this.flat.still = this.still;
    this.flat.over = this.over;
    this.flat.shone = this.shone;
    this.flat.led = this.led;
    this.flat.render(view);
  }
  setLayers(layers: RoomLayers | null): void {
    this.lit = layers;
    this.stale = true;
    this.flat.setLayers?.(layers);
    if (this.on) this.drapeOver(this.on);
  }
  /** Layers are lit that are not drawn yet (tools/map3d waits for them). */
  get waits(): boolean {
    return this.on ? !!this.on.drape?.waits : this.flat.waits;
  }
  /** The cloth is made when something is lit in 3D, and empty when nothing is. */
  private drapeOver(s: Side): void {
    if (this.lit) (s.drape ??= new Drape(this.h.gl, this.h.onChange)).set(s.world, this.lit, s.style.height, s.style.stepped);
    else s.drape?.clear();
  }
  setAssets(assets: AssetResolver, style?: TileStyle): void {
    this.flat.setAssets?.(assets, style);
    this.stale = true;
    if (this.work) this.begin();
  }
  /** From the picture of `view` the next one fades over (leap.ts). */
  leap(view: View): void {
    if (!this.still) this.left ??= { ...view };
    this.h.onChange();
  }
  setBackground(color: RGBA): void {
    this.flat.setBackground?.(color);
  }
  setTokenSource(src: TokenImageSource | null): void {
    this.src = src;
    this.stale = true;
    this.flat.setTokenSource?.(src);
    this.on?.overlay.setTokenSource(src);
    if (this.work) this.begin();
  }
  tokensChanged(): void {
    this.stale = true;
    this.flat.tokensChanged?.();
  }
  get tokenCounts(): NonNullable<Renderer['tokenCounts']> | undefined {
    return this.on ? this.on.overlay.counts : this.flat.tokenCounts;
  }
  get complete(): boolean {
    return this.on !== null || this.flat.complete !== false;
  }
  /** The look that was chosen is the one that is drawn, whole. */
  get settled(): boolean {
    return !this.work && this.fading === -Infinity && (this.name === 'flat') === (this.on === null) && this.complete;
  }

  // -------------------------------------------------------------------- a frame

  render(view: View): void {
    try {
      if (this.work?.made || (this.name === 'flat' && this.on)) {
        this.change(view);
        // (The kept picture is this frame's; the first of the new look has one of its own.)
        if (!this.still) return this.h.onChange();
      }
      const { left } = this;
      this.left = null;
      if (left) {
        this.keep(left);
        this.leapt = this.fresh = true;
        this.stands = this.fading;
      }
      if (this.on) this.draw(view);
      else this.renderFlat(view);
      this.was = this.scene;
      this.wasLed = this.led;
      if (this.stands !== null) {
        const now = this.h.now();
        if (this.allThere || now - this.stands > HOLD_MS) this.stands = null;
        this.fading = now;
      }
      const seen = this.fadeSeen();
      if (seen > 0) {
        this.fade?.draw(seen);
        this.h.onChange();
      } else if (this.fading > -Infinity) {
        this.fading = -Infinity;
        this.leapt = false;
        this.fade?.free();
      }
    } catch (e) {
      this.fail(e);
      this.renderFlat(view);
    }
  }

  /** On mains: asked for now and then. */
  private mains(now: number): boolean {
    if (now - this.mainsAt > 5000) [this.onMains, this.mainsAt] = [this.h.mains?.() ?? true, now];
    return this.onMains;
  }
  /** What moves by itself wants its next picture: only if the last one was seen. */
  private readonly again = (): void => {
    if (this.h.shown?.() === false) this.timer = setTimeout(this.again, this.waited++ < TRIES ? this.beat.screen : UNSEEN);
    else this.ask();
  };
  /** How many times it has looked, since the last picture, whether that is on the screen. */
  private waited = 0;
  private onMains = true;
  /** On the battery, and nobody has said how fine it is to be. */
  private saves = false;
  private mainsAt = -Infinity;
  private draw(view: View): void {
    const { gl } = this.h;
    const { cam, light } = this;
    const { overlay, world, style, drape, born } = this.on!;
    const { w, h } = this.size;
    clearTimeout(this.timer);
    const now = this.h.now();
    // After a rest the first step is a small one, not the time that has gone.
    const dt = now - this.last > 200 ? 1 / 60 : Math.max(0.001, (now - this.last) / 1000);
    this.last = now;
    this.frames++;
    // (What goes, goes by the screen's clock.)
    const seen = this.beat.seen(now);
    const by = now - this.seen > 200 ? dt : Math.min(0.2, Math.max(0, (seen - this.seen) / 1000));
    this.seen = Math.max(seen, this.seen);
    cam.lift = style.lift?.(cam.scale) ?? 1;
    // (Nor when the view begins to move: at rest the pictures lie further apart than when it goes.)
    const go = this.moving ? by : Math.min(by, Math.max(this.beat.screen, this.beat.took) / 1000);
    const still = this.still || this.fresh;
    let on = cam.step(view, go, still);
    this.fresh = false;
    const held = now - this.hand;
    this.moving = !this.still && (on || held < REST);
    const { moving } = this;
    on = overlay.walk(this.scene, go, cam.lift, still) || on;
    on = this.tie(this.on!.name, dt) || on;
    // (The light is that of the place one looks at.)
    const led = this.led;
    const at = led ?? this.scene.room;
    const rock = at !== null && at >= 0 && inRock(world.inside[at]!) && !(style.holes && world.earth[at] === MOUND);
    const open = this.asked[0] === world && this.asked[1] === at ? this.open : at !== null && underSky(world, at);
    this.asked = [world, at ?? -1];
    if (rock !== this.rock || open !== this.open || (led !== null) !== this.elsewhere) {
      [this.rock, this.open, this.elsewhere] = [rock, open, led !== null];
      light.set(this.skyHere);
    }
    on = light.step(this.still ? 9 : dt) || on;
    light.now.time = this.still ? this.second : (now - born) / 1000;
    const fog: FogNow | null = this.h.fog?.frame(gl, view) ?? null;
    light.now.fog = fog;
    this.saves = !this.mains(now) && this.quality === 'auto';
    light.calm(this.saves);
    const stage = this.stage!;
    stage.samples = levelAt(this.on!.fine).samples;
    const level = levelAt(this.on!.fine);
    this.pace.least = level.coarse;
    const beat = this.beat.settle(now, (this.saves ? Math.min(20, level.fps / 2) : level.fps), level.share);
    const drawnWith = `${w}|${h}|${view.layer}|${this.over}|${this.shone}|${fog?.turn}|${cam.scale}|${cam.eye.x}|${cam.eye.y}|${cam.eye.z}|${cam.yaw}|${light.now.live}`;
    // Only the air has asked (a picture of the rain): the land is as it was, and is not drawn again.
    // (Another place than last time: the hand moves it, and nothing is kept for the next picture.)
    const rests = !on && !moving && drawnWith === this.drawnWith;
    const airOnly = stage.kept && rests && !this.stale && now < this.landAt - 0.5 * this.beat.screen && this.fading === -Infinity;
    // (What a whole picture takes, when there have been some in a row.)
    this.whole = airOnly || moving ? 0 : this.whole + 1;
    if (this.whole > 8) this.weigh(now);
    this.stale = false;
    this.drawnWith = drawnWith;
    const [sw, sh] = [Math.max(1, Math.round(w * this.sharp)), Math.max(1, Math.round(h * this.sharp))];
    const [pw, ph] = moving ? [Math.max(1, Math.round(sw * this.pace.coarse)), Math.max(1, Math.round(sh * this.pace.coarse))] : [sw, sh];
    let laid = false;
    const frame: Frame = {
      gl, world, cam, light: light.now, scene: this.scene, layer: view.layer, dt, time: light.now.time, still: this.still, fine: this.on!.fine, level, beat, w: pw, h: ph, grid: this.grid, grey: this.grey, ties: this.ties, moving, you: overlay.you, icon: overlay.icon, over: this.over, feet: overlay.feet(cam, this.scene), fog,
      back: () => stage.begin(sw, sh, pw, ph),
      cloth: () => {
        if (!laid) drape?.draw(cam, view.layer, fog, style.look?.paper);
        laid = true;
      },
      ground: (others) => {
        frame.cloth();
        overlay.ground(cam, this.scene, light.now.time, others, this.shone < 0 ? null : { room: this.shone, night: light.now.night });
      },
    };
    let air = Infinity;
    if (!airOnly) {
      light.creep(this.still ? 9 : (now - this.crept) / 1000);
      this.crept = now;
      stage.begin(sw, sh, pw, ph);
      gl.disable(gl.BLEND);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.depthFunc(gl.LEQUAL);
      gl.clearColor(...mistShown(light.now), 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      this.landAt = now + Math.min(style.draw(frame), light.idle * (light.now.live > 0.9 ? 1 : 2));
      // (Land that is drawn again at the next picture is not kept for it.)
      const keep = rests && !!style.airy && this.landAt - now > 1.5 * beat;
      if (style.airy && !keep) air = style.air!(frame, null);
      stage.end(w, h, keep);
    } else stage.again(w, h);
    if (stage.kept) air = style.air!({ ...frame, w, h }, stage.depthKept);
    const want = this.landAt - now;
    // (The canvas is opaque: what is under the pane never shines through.)
    overlay.symbols.night = light.now.night;
    overlay.symbols.hover = this.over;
    const top = overlay.top(cam, this.scene, this.still || this.stands !== null ? 1 : dt, 1, view.layer, fog, led ?? -1);
    this.goes = on || want <= 0 || moving || top;
    if (on || want <= 0) this.h.onChange();
    else if (top) this.ask();
    else {
      // (When the hand has rested a moment: the picture with all its dots.)
      const wait = Math.min(want, air, moving ? Math.max(1, REST - held + 1) : Infinity);
      this.waited = 0;
      if (Number.isFinite(wait)) this.timer = setTimeout(this.again, this.beat.due(wait) - this.h.now());
    }
  }

  dispose(): void {
    this.cancel();
    clearTimeout(this.timer);
    this.drop(this.on);
    this.on = null;
    this.fade?.dispose();
    this.stage?.dispose();
    this.h.fog?.dispose();
    this.flat.dispose();
  }
}
