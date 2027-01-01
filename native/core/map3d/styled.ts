// The map's renderer in the app: the web client's flat one, untouched, and the
// looks in 3D by name, one of which draws instead when it is chosen. A look is
// made when it is first chosen and let go when it is left; the flat one stays.
// Frames are asked for only while something moves.

import { mellow, nightly } from './land/night';
import type { AssetResolver } from '../../../src/map/assets';
import { roomAt } from '../../../src/map/hover';
import type { MapData } from '../../../src/map/model';
import type { RGBA } from '../../../src/map/render/palette';
import type { Projection, Renderer, RoomLayers, TileStyle } from '../../../src/map/render/renderer';
import type { TokenImageSource } from '../../../src/map/render/tokens';
import { EMPTY_SCENE, type Scene } from '../../../src/map/scene';
import { AWAY, OVER_MS, type View } from '../../../src/map/view';
import type { Fog, FogNow } from '../fog/fog';
import type { Under } from '../../../src/map/room-info';
import { LAB, type MapStyle } from '../lab';
import type { PlaceKind } from '../place';
import { OverMap } from '../map-over';
import { gateUnder } from './gates';
import { type Areas, areasOf, mapOf, nearGates, placeOf } from './areas';
import { Beat } from './beat';
import { Camera, type Facing } from './camera';
import { Drape } from './drape';
import { MOUND } from './earth';
import { Fade, type GL, NoProgram, Program, Stage } from './gl';
import { HOLD_MS, overAt } from './leap';
import type { Drawing } from './labels';
import { EVEN, Even, Pace, REST } from './pace';
import { underSky } from './open-sky';
import { Auto, LEVEL_NAMES, type LevelName, type Quality, SLOW, fineOf, levelAt } from './levels';
import { Weather } from './land/weather/state';
import { LightNow, NOON, type SkyNow, mistShown, skyAt } from './light';
import { Overlay } from './overlay';
import type { Shelf } from './kept';
import { type Slow, clock, part, some, until } from './slow';
import type { Frame, MakeStyle, Style } from './style';
import type { Lens } from '../../../src/map/guide';
import type { Rect } from '../ui/svg';
import { type Ties, TiesNow } from './ties';
import { OUTSIDE, type World, heightAt, inRock, roomOn, worldSlowly } from './world';

export interface StyledHost {
  gl: GL;
  assets: AssetResolver;
  /** Something changed or moves: a frame, please. */
  onChange: () => void;
  style?: TileStyle | undefined;
  styles: Readonly<Record<Exclude<MapStyle, 'flat'>, MakeStyle>>;
  drawing: Drawing;
  /** How the map is turned, in whole degrees, and whether it is one in 3D (the core's thread draws the compass's rose and takes its presses). `leans`: the slant is not the one from the start. */
  facing(now: Facing, there: boolean, leans: boolean): void;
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
  /** When the game's text last came, or the player last did something (as `now`). Without it nothing is made ahead. */
  lively?(): number;
  /** What is kept of the map that is there now (kept.ts). */
  shelf?(): Shelf | null;
  /** The map of a place is shown now (its id), or (null) not one any more; `title`: the character has come there just now, and not in a fight. */
  entered?(place: string | null, title: boolean): void;
  /** A look has been made ready. */
  made?(name: MapStyle, parts: readonly Part[], longest: number): void;
}

/** A look in 3D: the one that is shown, or the next, which is made ready beside it. */
interface Side {
  name: MapStyle;
  /** Which map: '' all of it, 'land' without the places that have one of their own, or such a place (`Part.id`). */
  part: string;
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

interface Work {
  steps: Slow;
  free: (() => void)[];
  made: Side | null;
  /** `Side.part` */
  part: string;
  /** It is made beside the one that is drawn, for a step to come. */
  aside: boolean;
  /** Nobody is near it: only while all is quiet. */
  ahead: boolean;
}

/** Ms worked at a time on the next look, and the pause after it, in which the thread draws and hears (the text has a thread of its own). */
const WORK_MS = 8;
/** So long the flat map has for its first picture before the first look's programs are asked for: a driver may let nobody else have one while it is at a large one, and there would be no map at all for some seconds, ms. */
const FIRST_MS = 200;
/** While it waits for something made elsewhere (a shader), it asks so often. */
const WAIT_MS = 3;
/** What is made ahead, while nobody asks for anything: when it has been so quiet for so long, so much at a time with such a pause, and so often it looks whether it is quiet. */
const QUIET_MS = 3000;
const AHEAD_MS = 4;
const AHEAD_REST = 12;
const AHEAD_ASKS = 1000;
/** A part of the making began when so much work was done, ms, and at this time since the choice; '': the end. */
export interface Part { name: string; work: number; at: number }
/** How long the one goes over into the other, ms. */
const FADE_MS = 320;
/** Between the land and a place with a map of its own: a little longer. */
const STEP_MS = 350;
/** The map one has come to is still being made: so long the old one stands as it was, then the simple one is there till it comes. */
const PATIENT_MS = 450;
/** Back so soon after a step is back and forth: no fade then. */
const AGAIN_MS = 4000;
/** So many rooms from a gate the other side of it is made ready; and so many from it that is let go. */
const NEAR_GATE = 12;
const FAR_GATE = 30;
/** So long a new look must have stood, before it is said to be well. */
const PROVED_MS = 5000;
/** The land's heights from straight above; and so long the compass's coin takes to go, ms. */
const TOP_LIFT = 0.4;
const COIN_MS = 140;
/** So often a map that nobody sees asks whether somebody does, ms. */
const UNSEEN = 250;
/** But so many of the screen's pictures first, at each: a large one may be on the screen a moment after it was due. */
const TRIES = 12;

/** Where the rooms lie on this map, in a word: another layout is another thing on the shelf. */
function layOf(map: MapData): string {
  let h = 7;
  for (const a of [map.x, map.y, map.z]) for (let r = 0; r < a.length; r++) h = Math.imul(h ^ a[r]!, 0x01000193);
  return (h >>> 0).toString(36);
}

export class StyledRenderer implements Renderer {
  private readonly flat: OverMap;
  readonly cam = new Camera();
  readonly light = new LightNow();
  private readonly weather = new Weather();
  private name: MapStyle = 'flat';
  /** The look that is drawn, unless the simple map stands for it (`plain`); null: the flat map. */
  private on: Side | null = null;
  /** The map they have come to is not made yet: the flat one is drawn meanwhile, which has every room, and `on`, where they were, is kept. */
  private plain = false;
  /** That from the next picture on. */
  private due = false;
  /** What is drawn now; null: the flat map. */
  private get inView(): Side | null {
    return this.plain ? null : this.on;
  }
  /** The next look at work; `made` when it only waits for a frame. */
  private work: Work | null = null;
  /** Begun, and left for what was wanted more: it is gone on with, not begun again. By `Side.part`. */
  private readonly parked = new Map<string, Work>();
  /** The other maps of the look that is drawn that are ready. */
  private readonly spare = new Map<string, Side>();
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
  private told = '';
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
    const took = this.even.whole(this.beat.took);
    if (this.quality !== 'auto') return void (now - this.on.born > 5000 && this.tellSlow(took > SLOW ? this.slow || Math.round(this.beat.every * this.beat.screen) : took < SLOW * 0.7 ? 0 : this.slow));
    const dots = this.size.w * this.size.h * this.sharp ** 2;
    if (now - this.on.born > 5000 && this.auto.look(now, took, dots)) {
      this.h.auto?.(LEVEL_NAMES[this.auto.fine]!);
      this.begin();
    }
  }
  private readonly pace = new Pace();
  private readonly even = new Even();
  /** At rest as sharp as in movement: always, but for a level that the player chose. */
  private get steady(): boolean {
    return this.quality === 'auto' || this.on?.name !== 'land';
  }
  /** When the hand last moved the view, and whether the last picture was made for a view on its way. */
  private hand = -Infinity;
  private moving = false;
  /** Of the last picture, with all of them. */
  private dots = 0;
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
    if (this.on && this.moving) (this.steady ? this.even : this.pace).took(ms, this.beat.missed);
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
    this.cancel(true);
    const { name, map } = this;
    if (name === 'flat' || !map) return this.clearOut();
    if (this.on?.name === name && this.on.fine === this.fineFor(name) && (this.on.part !== '') === (this.split !== null)) return this.clearOut(), this.beside(true);
    this.start(this.partFor(this.sought), false);
  }
  private start(part_: string, aside: boolean, ahead = false): void {
    const [name, map] = [this.name as Exclude<MapStyle, 'flat'>, this.map!];
    // (Another level of a look that stands is no trial of the card, nor a look that has stood: the app may end meanwhile for any reason.)
    if (!aside && this.on?.name !== name && !this.stood.has(name)) this.h.making?.(name);
    const had = this.parked.get(part_);
    this.parked.delete(part_);
    if (had) this.work = Object.assign(had, { aside, ahead });
    else {
      const free: (() => void)[] = [];
      const work: Work = (this.work = { steps: this.make(name, map, part_, free, (s) => (work.made = s)), free, made: null, part: part_, aside, ahead });
    }
    const a = this.h.now();
    Object.assign(this.held, { longest: 0, all: 0, parts: [] });
    clock.said = (name) => {
      const { held, begun } = this;
      held.parts.push({ name, work: held.all + (begun ? performance.now() - begun : 0), at: this.h.now() - a });
    };
    part('shaders asked for');
    this.push(this.on || this.flatSeen ? 0 : FIRST_MS);
  }
  private proving: ReturnType<typeof setTimeout> | undefined;
  /** The looks that have been well since the start. */
  private readonly stood = new Set<MapStyle>();
  /** When the piece now at work began. */
  private begun = 0;
  /** What was at work goes. `on`: another is begun in its stead, and takes over what programs the two share, built or being built (while one logs in all is begun some times over). */
  private cancel(on = false): void {
    clearTimeout(this.idling);
    clearTimeout(this.pushing);
    clearTimeout(this.proving);
    this.h.making?.('');
    for (const w of [this.work, ...this.parked.values()]) this.outgoing.push(...(w?.free ?? []));
    this.parked.clear();
    this.work = null;
    if (!on) this.clearOut();
  }
  private outgoing: (() => void)[] = [];
  private clearOut(): void {
    for (const f of this.outgoing.splice(0)) f();
  }
  private park(): void {
    clearTimeout(this.idling);
    clearTimeout(this.pushing);
    if (this.work) this.parked.set(this.work.part, this.work);
    this.work = null;
  }
  private push(pause = 0): void {
    this.pushing = setTimeout(() => {
      const { work } = this;
      if (!work) return;
      if (work.ahead && !this.quiet) return this.push(AHEAD_ASKS / 4);
      const a = (this.begun = performance.now());
      try {
        if (!some(work.steps, work.ahead ? AHEAD_MS : WORK_MS)) this.push(work.ahead ? AHEAD_REST : performance.now() - a < 1 ? WAIT_MS : 0); // (Stopped so soon: it waits for something.)
        else {
          // (Nothing is at work until a picture is asked for, and nobody may be looking.)
          this.h.making?.('');
          if (work.aside && work.made) {
            this.spare.set(work.made.part, work.made);
            this.work = null;
            this.beside(true);
          }
          this.h.onChange();
        }
      } catch (e) {
        if (this.anew(e)) return;
        if (work.aside || this.ofPlace(work.part)) return this.alone(e);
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
  private *make(name: Exclude<MapStyle, 'flat'>, file: MapData, part_: string, free: (() => void)[], done: (s: Side) => void): Slow {
    const { h } = this;
    const all = h.shelf?.() ?? null;
    const map = part_ === '' ? file : this.mapFor(part_);
    // (What hangs on the place's map alone is kept by itself.)
    const shelf = part_ === '' || !all ? all : { ...all, get: (n: string) => all.get(`${part_}${layOf(map)}-${n}`), put: (n: string, v: unknown) => all.put(`${part_}${layOf(map)}-${n}`, v) };
    this.fade ??= new Fade(h.gl);
    this.stage ??= new Stage(h.gl);
    const fine = this.fineFor(name);
    const style = h.styles[name]({ gl: h.gl, place: placeOf(map)?.id, fine, drawing: h.drawing, weather: this.weather, tiles: () => this.flat.tiles ?? null, changed: h.onChange, shelf });
    free.push(() => style.dispose());
    yield;
    const overlay = new Overlay(h.gl, h.drawing, h.onChange, name === 'land');
    free.push(() => overlay.dispose());
    this.clearOut();
    overlay.setTokenSource(this.src);
    const symbols = (style.look?.signs ? Promise.resolve() : overlay.symbols.load());
    let loaded = false;
    void symbols.then(() => (loaded = true));
    yield;
    part('world');
    const world = yield* worldSlowly(map, all);
    yield;
    style.setWorld(world);
    while (!style.prepare()) yield true;
    part('names, signs');
    yield* overlay.setWorld(world, style);
    const side: Side = { name, part: part_, fine, style, overlay, world, drape: null, ground: style.height ?? ((x, y) => heightAt(world, x, y)), born: h.now() };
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
    if (s?.part) this.h.fog?.drop(s.world.map);
    s?.drape?.dispose();
    s?.overlay.dispose();
    s?.style.dispose();
  }
  /** How much of the kept picture is seen now; 0: none. */
  private fadeSeen(): number {
    const gone = (this.h.now() - this.fading) / (this.leapt ? OVER_MS : this.stepped ? STEP_MS : FADE_MS);
    return gone < 1 ? overAt(Math.max(0, gone)) : 0;
  }
  /** All that belongs in the picture is in it: its layers, its names. */
  private get allThere(): boolean {
    return this.complete && !this.waits && !this.inView?.overlay.late;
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
    if (this.inView) this.draw(view);
    else this.renderFlat(view);
    if (then) this.show(scene);
    this.kept = null;
    const seen = this.fadeSeen();
    if (seen > 0) this.fade?.draw(seen);
    (this.fade ??= new Fade(this.h.gl)).take(this.size.w, this.size.h);
    this.fading = this.h.now();
  }
  /** The map that is to be seen (`sought`) and is not made yet, the one that is drawn being another; '': it is there. */
  get making(): string {
    const { on } = this;
    if (!on?.part || !this.split || this.sought === null) return '';
    const want = this.partFor(this.sought);
    return want !== on.part && !this.spare.has(want) ? want : '';
  }
  /** Another map is ready, and is the next picture. */
  get turns(): boolean {
    return this.on !== null && this.coming !== this.inView;
  }
  /** It is missed from then on, and has been since. */
  private awaits: number | null = null;
  private missed = 0;
  /** Nobody is shown a wrong map for long, nor none: one that is not made in a moment has the simple one in its place. */
  private lacks(now: number): void {
    if (!this.making || this.still) {
      this.awaits = null;
      this.due = false;
      return;
    }
    this.awaits ??= now + PATIENT_MS;
    this.due ||= now >= this.awaits;
    if (!this.plain) this.goes = true, this.h.onChange();
  }
  /** The simple map from this picture on, over the last one of the look. */
  private simple(): void {
    const from = this.on!;
    this.leapt = this.stepped = false;
    this.stands = this.left = null;
    if (!this.still) {
      from.overlay.absent = this.owns !== this.ownWas;
      this.leaving = true;
      this.keep(this.lastView);
      this.leaving = from.overlay.absent = false;
      this.stepped = true;
    }
    this.plain = true;
    this.missed = this.h.now();
    // (tools/maps.mjs waits by these two.)
    console.log(`map: the simple one, while ${this.partFor(this.sought)} is made`);
    this.flat.setScene(this.scene);
    this.stays = null;
    this.over = this.shone = -1;
    this.tell();
  }
  /** The simple map has had its time. */
  private stops(): void {
    if (this.plain) console.log(`map: the simple one stood ${Math.round(this.h.now() - this.missed)} ms`);
    this.plain = this.due = false;
    this.awaits = null;
  }
  /** The other look from the next frame on, over the last picture of this one. */
  private change(view: View): void {
    const to = this.work?.made ?? null;
    this.leaving = !!to && to.world.map !== (this.inView?.world.map ?? this.map);
    if (!this.still) this.keep(this.leaving ? this.lastView : view);
    this.leapt = this.stepped = this.leaving = false;
    this.stops();
    this.stands = null;
    const was = this.on?.part ?? '';
    this.drop(this.on);
    this.unspare();
    // (On the flat map it has no days.)
    if (!this.on) this.weather.anew();
    this.on = to;
    this.work = null;
    if ((to?.part ?? '') !== was) this.h.entered?.(to?.part && to.part !== 'land' ? to.part : null, false);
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
    this.unspare();
    this.on = null;
    this.plain = this.due = false;
    this.fade?.free();
    this.flat.setScene(this.scene);
    this.tell();
    this.h.onChange();
  }

  // ------------------------------------------- places with a map of their own (areas.ts)

  /** They have one. */
  private apart = false;
  private parts: { areas: Areas; maps: Map<string, MapData> } | null = null;
  /** The character's room, as told last. */
  private at: number | null = null;
  /** The last picture of a map is drawn, to fade. */
  private leaving = false;
  /** The picture that fades is of the map that was left by a step. */
  private stepped = false;
  /** The next picture is the first after one: nothing glides into it. */
  private hop = false;
  /** The last room of the map that is drawn that the character stood in. */
  private stays: number | null = null;
  /** When the last step was. */
  private crossed = -Infinity;
  /** The room whose map is looked at instead of the character's (null: theirs), and the map they were on when that was drawn last. */
  private eye: number | null = null;
  private ownWas = '';
  private get sought(): number | null {
    return this.eye ?? this.at;
  }
  private lastView: View = { x: 0, y: 0, zoom: 1, layer: 0 };
  /** The character fights: a step is a cut. */
  fights = false;
  /** What was made ready for, last. */
  private readied = '';

  /** On: Bree, Moria and Rivendell each have a map of their own. */
  setPlaces(on: boolean): void {
    if (on === this.apart) return;
    this.apart = on;
    this.begin();
    this.h.onChange();
  }
  /** Which rooms are in which place, if the look that is chosen has them apart; null: all is one map. */
  private get split(): Areas | null {
    if (!this.apart || !this.map || (this.name !== 'land' && this.name !== 'parchment')) return null;
    this.parts ??= { areas: areasOf(this.map), maps: new Map() };
    return this.parts.areas.list.length ? this.parts.areas : null;
  }
  /** The map that shows `room`: '' all of it, 'land', or a place's id. Not known: the one there is. */
  partFor(room: number | null): string {
    const { split } = this;
    if (!split) return '';
    const a = room === null ? undefined : split.of[room];
    if (a === undefined) return this.ownWas || this.on?.part || 'land';
    return a < 0 ? 'land' : split.list[a]!.place.id;
  }
  /** Which map is drawn. */
  get shows(): string {
    return this.inView?.part ?? '';
  }
  /** Which map the character is on. */
  get owns(): string {
    return this.partFor(this.at);
  }
  /** The map that has `room` is drawn from now on, wherever the character is (null: theirs). True: it is there for the next picture (or all is one map). */
  look(room: number | null): boolean {
    this.eye = room;
    const part = this.partFor(this.sought);
    const { coming, work } = this;
    const ready = !coming || coming.part === part || !this.split;
    if (!ready && work?.aside && work.part !== part) this.park();
    this.beside();
    this.h.onChange();
    return ready;
  }
  /** Where the rooms lie on the map that has this one. */
  mapWith(room: number): MapData | null {
    return this.split ? this.mapFor(this.partFor(room)) : this.map;
  }
  private mapFor(part: string): MapData {
    const { areas, maps } = this.parts!;
    let m = maps.get(part);
    if (!m) maps.set(part, (m = mapOf(this.map!, areas, areas.list.find((a) => a.place.id === part) ?? null)));
    return m;
  }
  /** What the next picture is of. */
  private get coming(): Side | null {
    const { on, work } = this;
    if (this.name === 'flat') return null;
    if (work?.made && !work.aside) return work.made;
    const want = this.partFor(this.sought);
    return on && (this.spare.get(want) ?? (on.part === want || !(this.plain || this.due) ? on : null));
  }
  /** Where the rooms lie in the next picture, while the character is in `room` (`WorkerHost.placed`). */
  placed(map: MapData, room: number | null): MapData {
    this.at = room;
    this.first();
    return map === this.map ? (this.coming?.world.map ?? map) : map;
  }
  /** What is being made is not the map that is to be seen now (a login in a place, a portal, or one looks at another): that one comes first. By the same rule as `begin` and `beside`, or they would begin and cancel for ever. */
  private first(): void {
    const { work, on } = this;
    if (!work || this.sought === null) return;
    const want = this.partFor(this.sought);
    if (work.part === want) return this.hurry();
    if (!work.aside) return this.park(), this.start(want, false);
    if (on?.part === want || this.spare.has(want)) return;
    this.park();
    this.beside(true);
  }
  /** Makes ready what the character may come to soon, one after the other, and lets go of what is far. */
  private beside(anew = false): void {
    const { on, split, map } = this;
    if ((this.work && !this.work.ahead) || !on || !on.part || !split || !map || on.name !== this.name) return;
    const key = `${on.part}|${this.at}|${this.eye}`;
    if (!anew && key === this.readied) return;
    this.readied = key;
    const wanted = [this.partFor(this.sought), this.partFor(this.at)];
    // (The land without them is always there.)
    wanted.push('land');
    const near = this.at === null || split.of[this.at] === undefined ? new Map<number, number>() : nearGates(map, split, this.at, FAR_GATE);
    const id = (a: number): string => (a < 0 ? 'land' : split.list[a]!.place.id);
    for (const [a, d] of near) if (d <= NEAR_GATE) wanted.push(id(a));
    if (!this.roomy) {
      const far = (part: string): boolean => !wanted.includes(part) && ![...near.keys()].some((a) => id(a) === part);
      for (const [part, s] of this.spare) if (far(part)) this.spare.delete(part), this.drop(s);
      for (const [part, w] of this.parked) if (far(part)) this.parked.delete(part), w.free.forEach((f) => f());
    }
    const next = wanted.find((p) => p !== on.part && !this.spare.has(p));
    if (next === undefined) return this.later();
    if (this.work?.part === next) return this.hurry();
    if (this.work) this.park();
    this.start(next, true);
  }
  /** What was made at leisure is wanted now. */
  private hurry(): void {
    if (!this.work?.ahead) return;
    this.work.ahead = false;
    clearTimeout(this.pushing);
    this.push();
  }
  /** The places nobody is near are made ready too, the nearest first, one at a time: a portal, or death, is quicker than any map is made. */
  private later(): void {
    clearTimeout(this.idling);
    const next = this.work || !this.roomy || !this.h.lively ? undefined : this.unmade();
    if (next === undefined) return;
    if (this.quiet) this.start(next, true, true);
    else this.idling = setTimeout(() => this.later(), AHEAD_ASKS);
  }
  private idling: ReturnType<typeof setTimeout> | undefined;
  /** A card that is asked for no more than Low has only those that are near. */
  private get roomy(): boolean {
    return (this.quality === 'auto' ? this.auto.fine : fineOf(this.quality)) > 0;
  }
  /** On mains, and neither the text nor the player has stirred for a while. */
  private get quiet(): boolean {
    const now = this.h.now();
    return this.mains(now) && !this.fights && !this.moving && now - Math.max(this.hand, this.crossed, this.h.lively?.() ?? now) > QUIET_MS;
  }
  private unmade(): string | undefined {
    const { on, split, map, at } = this;
    if (!on?.part || !split || !map || on.name !== this.name) return undefined;
    const far = (a: Areas['list'][number]): number => (at === null ? 0 : Math.min(...a.gates.map((g) => Math.hypot(map.x[g.outside]! - map.x[at]!, map.y[g.outside]! - map.y[at]!))));
    return split.list.filter((a) => a.place.id !== on.part && !this.spare.has(a.place.id)).sort((a, b) => far(a) - far(b))[0]?.place.id;
  }
  private unspare(): void {
    for (const s of this.spare.values()) this.drop(s);
    this.spare.clear();
  }
  /** A place's own look, with shaders of its own: where the card cannot do those, it may well do the land. */
  private ofPlace(part: string | undefined): boolean {
    return !!part && part !== 'land';
  }
  /** One of them could not be made: all is one map again. */
  private alone(e: unknown): void {
    console.error(`map: a place's own map could not be made: ${e instanceof Error ? e.message : String(e)}`);
    this.setPlaces(false);
  }
  /** Through a gate, or by any other way: from this picture on the other map, over the last one of this. It waits for nothing, and one's icon is in the new room at once. Or it is only looked at: then it always fades. */
  private step(to: Side): void {
    const from = this.on!;
    const now = this.h.now();
    const walks = this.owns !== this.ownWas;
    const calm = !walks || (!this.fights && now - this.crossed > AGAIN_MS);
    if (walks) this.crossed = now;
    this.leapt = this.stepped = false;
    this.stands = this.left = null;
    if ((calm || this.plain) && !this.still) {
      from.overlay.absent = walks;
      this.leaving = true;
      this.keep(this.lastView);
      this.leaving = from.overlay.absent = false;
      this.stepped = true;
    } else this.fading = -Infinity;
    this.stops();
    this.spare.set(from.part, from);
    this.spare.delete(to.part);
    this.on = to;
    this.tell();
    // (One clock for them all: nothing of the new one is new.)
    to.born = from.born;
    this.cam.setGround(to.ground, to.style.top ?? to.world.top, to.style.tilt);
    this.fresh = this.hop = true;
    this.stays = null;
    this.over = this.shone = -1;
    this.stale = true;
    this.h.entered?.(to.part === 'land' ? null : to.part, walks && this.owns === to.part && !this.fights);
    if (walks) this.ownWas = this.owns;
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
    this.flat.setUnder(kind, lamp, () => !this.inView && this.h.onChange());
  }
  /** When a picture begun now is seen. */
  seenAt(now: number): number {
    return this.beat.seen(now);
  }
  turn(dx: number, dy: number): void {
    if (!this.inView) return;
    this.touch();
    this.cam.turn(dx, dy);
    this.tell();
    this.h.onChange();
  }
  /** Turned so, gliding (`at once`: without). */
  face(to: Readonly<Facing>, usual = false, atOnce = false): void {
    this.cam.face(to, usual);
    if (atOnce) this.fresh = true;
    this.tell();
    this.h.onChange();
  }
  private tell(): void {
    // (The flat map may stand for one in 3D for a moment: the compass stays.)
    const [now, there, leans] = [this.cam.facing, this.on !== null, this.cam.leans];
    const key = `${now.heading}|${now.top}|${there}|${leans}`;
    if (key !== this.told) this.h.facing(now, there, leans);
    this.told = key;
  }
  /** The coin makes way for its rose, and stands so much higher over what lies in the corner, CSS px. */
  setCompass(open: boolean, up: number): void {
    if (open !== this.compass.open) this.coinAt = this.h.now();
    this.compass = { open, up };
    if (this.on) this.ask();
  }
  private compass = { open: false, up: 0 };
  /** Since when it goes or comes. */
  private coinAt = -Infinity;

  // ------------------------------------------------------------ the worker's seam

  /** How the worker finds rooms in the picture and moves the view: none, as on the flat map. */
  get projection(): Projection | undefined {
    return this.inView ? this.slanted : undefined;
  }
  private readonly slanted: Projection = {
    pan: (v, dx, dy) => (this.touch(), this.cam.pan(v, dx, dy)),
    zoomAt: (v, steps, x, y) => (this.touch(), this.cam.zoomAt(v, steps, x, y)),
    fitRooms: (v, you, targets) => this.cam.fitRooms(v, you, targets),
    roomAt: (map, v, x, y) => {
      const under = this.what(map, v, x, y);
      const m = this.on?.world.map ?? map;
      const rect = under && this.cam.roomRect(m.x[under.room]!, m.y[under.room]!, 0);
      return rect && { room: under.room, rect };
    },
  };
  /** What lies under a point of the picture (CSS px), the nearest first: who stands there, a sign, the ground. The one place that says it. */
  what(map: MapData, v: View, x: number, y: number): Under | null {
    const on = this.inView;
    if (!on || this.map !== map) return null;
    // (A token or a sign stands before its room's edge: it is that room's all the same.)
    const hit = on.overlay.at(x, y, this.cam, this.light.now.fog);
    if (hit) return hit;
    const p = this.cam.groundAt(x, y, 0);
    if (!p) return null;
    let room = roomOn(on.world, p.x, p.y, v.layer);
    // (A gate stands before what is behind it, also with its top. Not one in the fog, nor over the rooms of another floor.)
    const gate = v.layer === 0 || (room < 0 && on.overlay.plane) ? gateUnder(on.world.map, this.cam, (s, t) => this.cam.lift * on.ground(s, t), x, y, on.style.look?.gate) : null;
    const fog = this.light.now.fog;
    if (gate && !(fog && fog.at(on.world.map.x[gate.room]! + 0.5, on.world.map.y[gate.room]! + 0.5) <= 0.5)) return { room: gate.room };
    // (Where the player's layer has none the land under it or over it is seen.)
    if (room < 0 && on.overlay.plane) room = roomOn(on.world, p.x, p.y, 0);
    return room < 0 ? null : { room };
  }
  /** For what shows a room beside something (src/map/guide.ts): none on the flat map. */
  get lens(): Lens | null {
    return this.inView ? this.slantedLens : null;
  }
  /** The scene that is drawn. */
  get drawn(): Scene {
    return this.scene;
  }
  private readonly slantedLens: Lens = {
    outside: (x, y) => this.cam.outside(x + 0.5, y + 0.5, this.on?.ground(x + 0.5, y + 0.5) ?? 0),
    rect: (x, y) => this.cam.roomRect(x, y, 0) ?? { x: -1e4, y: -1e4, w: 1, h: 1 },
    // (The view may be on the map that comes with the next picture.)
    seen: (v, px, py) => {
      const ground = (this.coming ?? this.on)?.ground ?? (() => 0);
      return this.cam.aim(v, v.x, v.y, this.cam.lift * ground(v.x, v.y), px, py, ground);
    },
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
    this.unspare();
    this.on = this.at = this.eye = this.parts = this.stays = null;
    this.plain = this.due = false;
    this.ownWas = '';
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
    if (!this.inView) this.flat.setScene(scene);
  }
  setScene(scene: Scene): void {
    this.scene = scene;
    this.stale = true;
    this.h.fog?.setScene(scene);
    if (!this.inView) this.flat.setScene(scene);
  }
  /** The pane writes something great there (CSS px): the map's names under it fade meanwhile. */
  setTitle(at: Rect | null): void {
    this.title = at;
    if (this.on) this.ask();
  }
  /** And a button there: they stand beside it. */
  setButton(at: Rect | null): void {
    this.button = at;
    if (this.on) this.ask();
  }
  private title: Rect | null = null;
  private button: Rect | null = null;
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
  /** The flat map has been drawn. */
  private flatSeen = false;
  private renderFlat(view: View): void {
    this.flatSeen ||= this.map !== null;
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
    for (const s of [this.on, ...this.spare.values()]) if (s) this.drapeOver(s);
  }
  /** Layers are lit that are not drawn yet (tools/map3d waits for them). */
  get waits(): boolean {
    return this.inView ? !!this.inView.drape?.waits : this.flat.waits;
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
    for (const s of [this.on, ...this.spare.values()]) s?.overlay.setTokenSource(src);
    if (this.work) this.begin();
  }
  tokensChanged(): void {
    this.stale = true;
    this.flat.tokensChanged?.();
  }
  get tokenCounts(): NonNullable<Renderer['tokenCounts']> | undefined {
    return this.inView ? this.inView.overlay.counts : this.flat.tokenCounts;
  }
  get complete(): boolean {
    return this.inView !== null || this.flat.complete !== false;
  }
  /** The look that was chosen is the one that is drawn, whole. */
  get settled(): boolean {
    return !this.work && this.fading === -Infinity && (this.name === 'flat') === (this.on === null) && this.complete;
  }

  // -------------------------------------------------------------------- a frame

  render(view: View): void {
    try {
      if ((this.work?.made && !this.work.aside) || (this.name === 'flat' && this.on)) {
        this.change(view);
        // (The kept picture is this frame's; the first of the new look has one of its own.)
        if (!this.still) return this.h.onChange();
      }
      const to = this.coming;
      if (to && this.on && to !== this.inView) this.step(to);
      else if (!to && this.inView) this.simple();
      const { left } = this;
      this.left = null;
      if (left) {
        this.keep(left);
        this.leapt = this.fresh = true;
        this.stepped = false;
        this.stands = this.fading;
      }
      if (this.inView) this.draw(view);
      else this.renderFlat(view);
      this.lacks(this.h.now());
      this.hop = false;
      this.lastView = view;
      // (Not while the map they have come to is still being made.)
      if (this.on?.part === this.partFor(this.sought)) {
        // (They come into a place that they looked at already: no other map, but they enter it.)
        if (this.ownWas && this.owns !== this.ownWas && this.owns === this.on.part) this.h.entered?.(this.owns === 'land' ? null : this.owns, !this.fights);
        this.ownWas = this.owns;
      }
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
        if (this.stepped) this.inView?.overlay.self(this.cam);
        this.h.onChange();
      } else if (this.fading > -Infinity) {
        this.fading = -Infinity;
        this.leapt = this.stepped = false;
        this.fade?.free();
      }
      this.beside();
    } catch (e) {
      if (this.ofPlace(this.on?.part)) this.alone(e);
      else this.fail(e);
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
    cam.steep = this.on!.name === 'land';
    // (From straight above the land is lower, or high rooms would stand beside their squares.)
    const high = style.lift?.(cam.scale) ?? 1;
    cam.lift = style.lift ? high + (Math.min(high, TOP_LIFT) - high) * cam.above : high;
    // (Nor when the view begins to move: at rest the pictures lie further apart than when it goes.)
    const go = this.moving ? by : Math.min(by, Math.max(this.beat.screen, this.beat.took) / 1000);
    const still = this.still || this.fresh;
    let on = cam.step(view, go, still);
    this.fresh = false;
    const held = now - this.hand;
    const moving = !this.still && (on || held < REST);
    if (moving && !this.moving) this.even.begins();
    this.moving = moving;
    on = overlay.walk(this.scene, go, cam.lift, still) || on;
    on = this.tie(this.on!.name, dt) || on;
    // (The light is that of the place one looks at.)
    const led = this.led;
    const away = this.scene.room !== null && world.map.z[this.scene.room] === AWAY;
    // (Gone to a map that is still being made: till it comes this one stands as it was, only empty.)
    const scene = away ? { ...this.scene, room: this.stays !== null && world.map.z[this.stays] !== AWAY ? this.stays : null } : this.scene;
    this.stays = scene.room;
    const at = led ?? scene.room;
    const place = placeOf(world.map);
    const rock = at !== null && at >= 0 && (place?.deep ? world.inside[at] !== OUTSIDE : inRock(world.inside[at]!) && !(style.holes && world.earth[at] === MOUND));
    const open = this.asked[0] === world && this.asked[1] === at ? this.open : at !== null && underSky(world, at);
    this.asked = [world, at ?? -1];
    if (rock !== this.rock || open !== this.open || (led !== null) !== this.elsewhere) {
      [this.rock, this.open, this.elsewhere] = [rock, open, led !== null];
      light.set(this.skyHere);
    }
    // (The one that is left keeps the light it had: what the game says now is of the next.)
    on = light.step(this.still || this.hop ? 9 : this.leaving || this.making ? 0 : dt) || on;
    light.now.time = this.still ? this.second : (now - born) / 1000;
    const fog: FogNow | null = this.h.fog?.frame(gl, view, world.map) ?? null;
    light.now.fog = fog;
    const own = place?.light ? place.light(light.now) : light.now;
    const lit = this.on!.name === 'land' ? nightly(mellow(own)) : own;
    this.saves = !this.mains(now) && this.quality === 'auto';
    light.calm(this.saves);
    const stage = this.stage!;
    stage.samples = levelAt(this.on!.fine).samples;
    const level = levelAt(this.on!.fine);
    this.pace.least = level.coarse;
    this.even.least = Math.max(EVEN, level.coarse);
    if (!this.steady && this.even.coarse < 1) this.even.full();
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
    if (this.dots && Math.abs(sw * sh - this.dots) > 0.02 * this.dots) this.even.sized((sw * sh) / this.dots);
    this.dots = sw * sh;
    const coarse = this.steady ? this.even.coarse : moving ? this.pace.coarse : 1;
    const [pw, ph] = [Math.max(1, Math.round(sw * coarse)), Math.max(1, Math.round(sh * coarse))];
    let laid = false;
    const frame: Frame = {
      gl, world, cam, light: lit, scene, layer: view.layer, dt, time: light.now.time, still: this.still || this.hop, hop: this.hop && !this.still, fine: this.on!.fine, level, beat, w: pw, h: ph, grid: this.grid, grey: this.grey, ties: this.ties, moving, you: overlay.you, icon: overlay.icon, over: this.over, feet: overlay.feet(cam, this.scene), fog,
      back: () => stage.begin(sw, sh, pw, ph),
      cloth: () => {
        if (!laid) drape?.draw(cam, view.layer, fog, style.look?.paper);
        laid = true;
      },
      ground: (others) => {
        frame.cloth();
        overlay.hides = fog?.hides && ((r) => fog.hides(r));
        overlay.ground(cam, this.scene, light.now.time, others, this.shone < 0 ? null : { room: this.shone, night: light.now.night }, frame.layer);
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
      gl.clearColor(...mistShown(lit), 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      this.landAt = now + Math.min(style.draw(frame), light.idle * (light.now.live > 0.9 ? 1 : 2));
      // (Land that is drawn again at the next picture is not kept for it.)
      const keep = rests && !!style.airy && this.landAt - now > 1.5 * beat;
      if (style.airy && !keep) air = style.air!(frame, null);
      stage.end(w, h, keep);
    } else stage.again(w, h);
    if (stage.kept) air = style.air!({ ...frame, w, h, deep: stage.within(w, h) }, stage.depthKept);
    const want = this.landAt - now;
    // (The canvas is opaque: what is under the pane never shines through.)
    overlay.symbols.night = light.now.night;
    overlay.symbols.hover = this.over;
    overlay.under(this.title, this.button);
    // (By the clock, not by pictures: they may be few just then.)
    const gone = this.still ? 1 : Math.min(1, Math.max(0, (now - this.coinAt) / COIN_MS));
    overlay.coin = { up: this.compass.up, seen: this.compass.open ? 1 - gone : gone };
    const top = overlay.top(cam, this.scene, this.still || this.hop || this.stands !== null ? 1 : dt, 1, view.layer, fog, led ?? -1) || gone < 1;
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
    this.unspare();
    this.on = null;
    this.plain = this.due = false;
    this.fade?.dispose();
    this.stage?.dispose();
    this.h.fog?.dispose();
    this.flat.dispose();
  }
}
