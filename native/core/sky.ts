// The weather's own V8 thread (app/src/sky.rs): the web client's weather
// engine (src/weather/worker/engine.ts), unchanged, drawing through
// gl-canvas.ts into two textures that the window lays under and over the
// text. Messages are the engine's own (src/weather/protocol.ts) and `off`. On the
// start page it draws that page's own sky instead (sky-start.ts): `start`.

import { type EngineHost, WeatherEngine } from '../../src/weather/worker/engine';
import type { MainToWorker } from '../../src/weather/protocol';
import { type StartPage, StartSky } from './sky-start';
import { GlCanvas, drawn, drop, install, play, wrote } from './gl-canvas';

type Init = Omit<MainToWorker & { t: 'init' }, 'back' | 'front'>;
export type ToSky = Exclude<MainToWorker, { t: 'init' }> | Init | StartPage | { t: 'pointer'; x: number; y: number } | { t: 'off' };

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
let waiting: (() => void) | null = null;
/** The window has the keys. */
let focused = true;

/** Hands what a step of the engine drew to the window. */
function after(): void {
  const back = page?.out ?? layers?.back;
  if (!back) return;
  const list = drawn();
  if (!list.length) return;
  const at = host.now();
  const same = !wrote() && at - last > STILL_MS && list.length === was.length && list.every((v, i) => v === was[i]);
  if (same) return drop();
  was = list.slice();
  play();
  last = at;
  shown = false;
  const front = page ? null : layers!.front;
  host.skyPresent(back.empty ? 0 : back.id, front && !front.empty ? front.id : 0, page !== null);
}

/** `fn` when the window has shown the last picture, and not sooner than a frame after the last. */
function onFrame(fn: () => void): void {
  const go = (): void =>
    void setTimeout(() => {
      stepped = host.now();
      fn();
    }, Math.max(0, stepped + FRAME_MS - host.now()));
  if (shown) go();
  else waiting = go;
}
/** Nothing is drawn, and what was asked for never comes. */
function end(): void {
  engine = layers = page = null;
  drop();
  shown = true;
  waiting = null;
}

const hostOf = (alive: () => boolean): EngineHost => {
  const step = (fn: () => void): void => {
    if (!alive()) return;
    fn();
    after();
  };
  return {
    post: (m) => m.t === 'error' && console.error('weather:', m.message),
    requestFrame: (cb) => onFrame(() => step(() => cb(stepped))),
    setTimeout: (cb, ms) => void setTimeout(() => step(cb), ms),
    now: () => host.now(),
  };
};

function begin(m: Init): void {
  end();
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
    if (mine.step(focused)) after();
    setTimeout(() => page === mine && onFrame(loop), Math.max(0, mine.due - FRAME_MS));
  };
  loop();
}

Object.assign(globalThis, {
  skyMessage(b: ArrayBuffer): void {
    const m = host.unpack(b) as ToSky;
    if (m.t === 'init') return begin(m);
    if (m.t === 'start') return start(m);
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
    const go = waiting;
    waiting = null;
    go?.();
  },
});
