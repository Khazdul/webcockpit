// The weather's own V8 thread (app/src/sky.rs): the web client's weather
// engine (src/weather/worker/engine.ts), unchanged, drawing through
// gl-canvas.ts into two textures that the window lays under and over the
// text. Messages are the engine's own (src/weather/protocol.ts) and `off`. On the
// start page it draws that page's own sky instead (sky-start.ts): `start`.

import { type EngineHost, WeatherEngine } from '../../src/weather/worker/engine';
import type { MainToWorker } from '../../src/weather/protocol';
import { Balloons, type SendUp } from './balloons';
import { drawn as artDrawn } from './page-paint';
import { type StartPage, StartSky } from './sky-start';
import { GlCanvas, drawn, drop, install, play, wrote } from './gl-canvas';

type Init = Omit<MainToWorker & { t: 'init' }, 'back' | 'front'>;
export type ToSky = Exclude<MainToWorker, { t: 'init' }> | Init | StartPage | SendUp | { t: 'pointer'; x: number; y: number } | { t: 'off' };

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
/** The window has the keys. */
let focused = true;

/** Hands what a step of the engine drew to the window. */
function after(): void {
  const back = page?.out ?? layers?.back;
  if (!back) return;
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
  const front = page ? null : layers!.front;
  const sheet = balloons?.sheet;
  host.skyPresent(back.empty ? 0 : back.id, front && !front.empty ? front.id : 0, page !== null, sheet?.id ?? 0, sheet ? balloons!.used : 0, places);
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
/** Nothing is drawn, and what was asked for never comes. */
function end(): void {
  engine = layers = page = null;
  drop();
  shown = true;
  wanted = [];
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
  const { W, H, dpr } = m.geom;
  layers = { back: new GlCanvas(Math.round(W * dpr), Math.round(H * dpr)), front: new GlCanvas(Math.round(W * dpr), Math.round(H * dpr)) };
  const mine: WeatherEngine = new WeatherEngine(hostOf(() => engine === mine));
  engine = mine;
  mine.handle({ ...m, back: layers.back as unknown as OffscreenCanvas, front: layers.front as unknown as OffscreenCanvas });
  if (!focused) mine.handle({ t: 'focus', on: false });
}

function start(m: StartPage): void {
  if (page) return page.size(m);
  end();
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
  if (!engine) return;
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
    if (m.t === 'pointer') return page?.pointer(m.x, m.y);
    if (m.t !== 'off') return engine?.handle(m);
    end();
    host.skyPresent(0, 0, false);
  },
  /** Without the keys the weather goes at its slow rate. */
  skyFocus(on: number): void {
    focused = on !== 0;
    engine?.handle({ t: 'focus', on: focused });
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
