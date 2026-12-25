// The weather's own V8 thread (app/src/sky.rs): the web client's weather
// engine (src/weather/worker/engine.ts), unchanged, drawing through
// gl-canvas.ts into two textures that the window lays under and over the
// text. With `fresh` the app's own sky is drawn instead (sky2/engine.ts), by the
// card right into them. Messages are the engine's own (src/weather/protocol.ts) and `off`. On the
// start page it draws that page's own sky instead (sky-start.ts): `start`.

import { type EngineHost, WeatherEngine } from '../../src/weather/worker/engine';
import { ALL_CATEGORIES, type Categories, type MainToWorker } from '../../src/weather/protocol';
import { Balloons, type SendUp } from './balloons';
import { drawn as artDrawn } from './page-paint';
import { type StartPage, StartSky } from './sky-start';
import { GlCanvas, drawn, drop, install, play, wrote } from './gl-canvas';
import { type Bare, type Gone, type PlaceSaid, Sky2, type ToLife } from './sky2/engine';
import type { World } from './sky2/life/world';

/** `fresh`: the app's own sky, at `scale` device px a logical px; `place`: where the character stands. */
type Init = Omit<MainToWorker & { t: 'init' }, 'back' | 'front'> & { fresh?: boolean; scale?: number; place?: PlaceSaid; world?: World; gone?: boolean; bare?: boolean };
export type ToSky = Exclude<MainToWorker, { t: 'init' }> | Init | StartPage | SendUp | { t: 'pointer'; x: number; y: number } | PlaceSaid | ToLife | Gone | Bare | Off;
/** No weather; `all`: the balloons that fly are gone with it (the game view is left). */
type Off = { t: 'off'; all?: boolean };

install();

/**
 * Least time between two steps, ms. The engine asks for a frame again until
 * its own rate wants one drawn; the 60 it asks for in snow and lightning
 * costs a laptop twice as much and shows no more than 30 do.
 */
const FRAME_MS = 30;
/** Pictures this far apart are compared: a sky that stands still is not drawn again. */
const STILL_MS = 200;

let engine: WeatherEngine | null = null;
let layers: { back: GlCanvas; front: GlCanvas } | null = null;
let page: StartSky | null = null;
/** The app's own sky, when it was asked for, and whether a step of it drew. */
let fresh: Sky2 | null = null;
let freshDrew = false;
let freshTurn = 0;
let last = -FRAME_MS;
let stepped = -FRAME_MS;
let was = new Float32Array(0);
/** The window has shown the last picture, or nobody sees it and it never will. */
let shown = true;
/** What is to be done for the next picture, and whether that is on its way. */
let wanted: (() => void)[] = [];
let going = false;
let balloons: Balloons | null = null;
let geom: Init['geom'] | null = null;
const NO_CATEGORIES = Object.fromEntries(Object.keys(ALL_CATEGORIES).map((k) => [k, false])) as unknown as Categories;
/** The kinds that were asked for, and that only what befalls the character is: what the web's engine is told. */
let [cats, bare]: [Categories, boolean] = [ALL_CATEGORIES, false];
const webCats = (): Categories => (bare ? { ...NO_CATEGORIES, body: cats.body } : cats);
/** The window has the keys. */
let focused = true;

/** Hands what a step of the engine drew to the window. */
function after(): void {
  if (fresh) return afterFresh(fresh);
  const back = page?.out ?? layers?.back;
  const list = drawn();
  const places = balloons?.places ?? NO_PLACES;
  const moved = places.length !== at0.length || places.some((v, i) => v !== at0[i]);
  if (!list.length && !moved) return;
  const at = host.now();
  const same = !wrote() && !moved && at - last > STILL_MS && list.length === was.length && list.every((v, i) => v === was[i]);
  if (same) return drop();
  was = list.slice();
  play();
  last = at;
  shown = false;
  at0 = places;
  const front = page ? null : layers?.front;
  const sheet = balloons?.sheet;
  // (Without either only the balloons are there; and what befalls the character is all before the panes.)
  host.skyPresent(!back || back.empty || (engine && bare) ? 0 : back.id, front && !front.empty ? front.id : 0, page !== null, sheet?.id ?? 0, sheet ? balloons!.used : 0, places);
}
/** The same with the app's own sky, which has drawn in the window's next picture already: only the balloons are played. */
function afterFresh(sky: Sky2): void {
  const places = balloons?.places ?? NO_PLACES;
  const moved = places.length !== at0.length || places.some((v, i) => v !== at0[i]);
  const list = drawn();
  if (!freshDrew && !moved && !list.length) return;
  if (list.length) play();
  const sheet = balloons?.sheet;
  const drew = freshDrew;
  [shown, at0, freshDrew] = [false, places, false];
  host.skyPresent(sky.empty ? 0 : -1, sky.empty || sky.frontEmpty ? 0 : -1, false, sheet?.id ?? 0, sheet ? balloons!.used : 0, places);
  if (drew) took = host.now() - began;
}
const NO_PLACES = new Float32Array(0);
let at0 = NO_PLACES;

/** `fn` when the window has shown the last picture, and not sooner than a frame after the last. All that is wanted by then is one picture. */
function onFrame(fn: () => void): void {
  wanted.push(fn);
  if (shown) go();
}
function go(): void {
  if (going || !wanted.length) return;
  going = true;
  setTimeout(() => {
    going = false;
    stepped = host.now();
    for (const f of wanted.splice(0)) f();
    after();
  }, Math.max(0, stepped + FRAME_MS - host.now()));
}
/** No weather. (What it still waits for finds itself out of date when it comes.) The balloons fly on: they are not of the weather. */
function end(): void {
  engine = layers = page = fresh = null;
  freshDrew = false;
  drop();
  shown = true;
  go();
}
/** The balloons are gone, wherever they were. */
function land(): void {
  balloons?.destroy();
  balloons = null;
  at0 = NO_PLACES;
}

const hostOf = (alive: () => boolean): EngineHost => {
  return {
    post: (m) => m.t === 'error' && console.error('weather:', m.message),
    requestFrame: (cb) => onFrame(() => alive() && cb(stepped)),
    setTimeout: (cb, ms) =>
      void setTimeout(() => {
        if (!alive()) return;
        cb();
        // (Drawn with the others' next picture if the window has not shown the last.)
        if (shown) after();
        else onFrame(() => {});
      }, ms),
    now: () => host.now(),
  };
};

function begin(m: Init): void {
  end();
  geom = m.geom;
  [cats, bare] = [m.cats, !!m.bare];
  if (m.fresh) return beginFresh(m);
  const { W, H, dpr } = m.geom;
  layers = { back: new GlCanvas(Math.round(W * dpr), Math.round(H * dpr)), front: new GlCanvas(Math.round(W * dpr), Math.round(H * dpr)) };
  const mine: WeatherEngine = new WeatherEngine(hostOf(() => engine === mine));
  engine = mine;
  mine.handle({ ...m, cats: webCats(), back: layers.back as unknown as OffscreenCanvas, front: layers.front as unknown as OffscreenCanvas });
  if (!focused) mine.handle({ t: 'focus', on: false });
}

function beginFresh(m: Init): void {
  const own = {
    begin: (w: number, h: number, fw: number, fh: number) => host.skyBegin(w, h, fw, fh) as unknown as [WebGLFramebuffer, WebGLFramebuffer],
    mains: () => host.onMains(),
    reach: () => host.textReach(),
    error: (where: string, e: unknown) => console.error('sky:', where, e instanceof Error ? e.message : e),
  };
  try {
    fresh = new Sky2(own, { geom: m.geom, cats: m.cats, state: m.state, place: m.place, world: m.world, gone: !!m.gone, bare, scale: m.scale ?? 1 });
  } catch (e) {
    // (A card that cannot: the web's engine can everywhere.)
    own.error('start', e);
    return begin({ ...m, fresh: false });
  }
  if (!focused) fresh.handle({ t: 'focus', on: false });
  freshLoop();
}
/** Steps the app's own sky from now on, as often as it asks. */
function freshLoop(): void {
  const mine = fresh;
  const turn = ++freshTurn;
  const loop = (): void => {
    if (fresh !== mine || !mine || turn !== freshTurn) return;
    const t0 = host.now();
    const { wait, drew } = mine.frame(t0);
    freshDrew ||= drew;
    // (What it asks of the card shows when the card is waited for: `skyPresent`.)
    setTimeout(() => {
      if (drew) mine.spent(took);
      mine.prepare(() => host.now(), drew);
    }, 0);
    began = t0;
    setTimeout(() => fresh === mine && turn === freshTurn && onFrame(loop), Math.max(0, wait - (host.now() - t0) - 2));
  };
  onFrame(loop);
}
/** When the last step of the app's own sky began, and what its picture took, ms. */
let began = 0;
let took = 0;

function start(m: StartPage): void {
  if (page) return page.size(m);
  end();
  land();
  // (Read once, by all that look at it: src/start/sky/params.ts.)
  (globalThis as { location: unknown }).location = { search: m.search };
  const mine = (page = new StartSky(m, () => host.now()));
  const loop = (): void => {
    if (page !== mine) return;
    mine.step(focused);
    setTimeout(() => page === mine && onFrame(loop), Math.max(0, mine.due - FRAME_MS));
  };
  onFrame(loop);
}

function send(m: SendUp): void {
  if (page) return;
  if (m.geom) geom = m.geom;
  if (!geom) return;
  balloons ??= new Balloons(() => geom!);
  const mine = balloons;
  const flying = mine.flying;
  mine.send(m);
  if (flying) return;
  mine.flying = true;
  const loop = (): void => {
    if (balloons !== mine) return;
    // (The first one's passenger comes in a moment: nothing is up until then.)
    if (mine.step() || mine.busy) return void (focused ? onFrame(loop) : setTimeout(() => balloons === mine && onFrame(loop), AWAY_MS));
    mine.flying = false;
  };
  mine.ready(() => onFrame(loop));
}
/** Between a balloon's pictures while the window has not the keys. */
const AWAY_MS = 40;

Object.assign(globalThis, {
  skyMessage(b: ArrayBuffer): void {
    const m = host.unpack(b) as ToSky;
    if (m.t === 'init') return begin(m);
    if (m.t === 'start') return start(m);
    if (m.t === 'balloon') return send(m);
    if (m.t === 'geom') geom = m.g;
    if (m.t === 'cats') cats = m.cats;
    if (m.t === 'bare') bare = m.on;
    if (m.t === 'pointer') return page?.pointer(m.x, m.y);
    if (m.t !== 'off' && fresh) {
      fresh.handle(m);
      return freshLoop();
    }
    if (m.t === 'place' || m.t === 'world' || m.t === 'text' || m.t === 'words' || m.t === 'life' || m.t === 'gone') return;
    if (m.t === 'cats' || m.t === 'bare') return engine?.handle({ t: 'cats', cats: webCats() });
    if (m.t !== 'off') return engine?.handle(m);
    end();
    if (m.all) land();
    // (What it showed is taken away, and no balloon with it.)
    const sheet = balloons?.sheet;
    host.skyPresent(0, 0, false, sheet?.id ?? 0, sheet ? balloons!.used : 0, at0);
  },
  /** Without the keys the weather goes at its slow rate. */
  skyFocus(on: number): void {
    focused = on !== 0;
    engine?.handle({ t: 'focus', on: focused });
    fresh?.handle({ t: 'focus', on: focused });
  },
  /** The window has shown the last picture. */
  skyShown(): void {
    shown = true;
    go();
  },
  /** A picture that `skyArt` was asked for. */
  skyDrawn(id: number, b: ArrayBuffer): void {
    artDrawn(id, new Float32Array(b, 0, 5), new Uint8Array(b, 20));
  },
});
