// The weather engine inside the worker: owns the back and front
// OffscreenCanvases, the director and the modules, and runs the frame loop
// (the prototype harness).
//
// Frame: clear the back and front canvases, run sky, weather, fog, body
// (each wrapped in save/restore), mask the prompt/input rows (not the far
// left any more: owner feedback 21), then paint the panes' own backgrounds
// underneath the back layer (the panes, floating ones too, are transparent
// while weather is on, see weather.css; a float shows the back layer itself,
// owner item 57).
//
// Layout changes: the canvases, the mask and the pane fills follow at once
// (a tinted float that moved gets a frame at once, not at the content's rate);
// the modules' own rebuild (`resize`: sprites, star fields, pane edges) waits
// until the layout has been still for RESIZE_SETTLE_MS, so dragging a pane
// or a dock boundary does not rebuild them on every cell step.
//
// Idle: when no module has anything to show and every mix value is at rest,
// the canvases are left cleared and the loop drops to a 4 Hz tick that only
// runs the director; any message, a mix target or a storm window's strike
// (director `stormStrike`, ADR 0094) wakes it.
//
// Rate (owner feedback 4, "Heat"): each module says how fast its content is
// (`Module.fps`: 30 while rain falls, 12 for a drifting sky or fog, 60 for a
// lightning strike); the loop runs at the fastest. A module slower than the
// loop, or with a `scale` below 1 (fog at half resolution), draws into its
// own cache canvases at its own rate, and the engine copies the caches onto
// the canvases in between. Without window focus the loop runs at FPS_SLOW.
// Content that does not move at all (a settled day sky, Module.fps
// FPS_STILL) lets the loop drop to FPS_STILL while no mix value moves; any
// message brings it back to FPS_SLOW at once.
//
// The page path (ADR 0194; `init.page`): Firefox composites a page's
// placeholder of a worker canvas once too early on every paint of the page,
// and the game text's picture then waits a screen refresh (ADR 0190, stage
// 95). While the sky's content runs at PAGE_MAX_FPS or slower (the modules'
// own rate, no mix value moving: a settled day sky at FPS_STILL, a night
// drifting at FPS_SLOW, a cloudy day at 15; ADR 0195) where the canvases
// draw on the CPU (Firefox), or at PAGE_MAX_FPS_GPU (a settled day only)
// where they draw on the GPU (Chromium; ADR 0195's addendum), the engine
// draws on a pair of canvases of its own and posts each frame to the page
// as bitmaps (`frame`), which the page draws on its own 2d canvases; while it runs faster (rain, snow, birds, a shooting star,
// a transition) it draws on the transferred placeholders, as before (a busy
// sky keeps the compositor warm, and copying 30–60 page-sized pictures a
// second costs watts). The content's rate decides, not the loop's: a
// message that lifts a still loop to FPS_SLOW for a frame, or a window
// without focus (the loop capped at FPS_SLOW), does not change the path. It
// goes back to the page path PAGE_HOLD_MS after the last fast frame. A
// switch shows no blank frame: the first frame on the new pair is drawn
// whole before the page swaps the pairs' visibility.
//
// A frame is copied out of the engine's own canvases (`createImageBitmap`,
// ADR 0195), not taken from them (`transferToImageBitmap`, which hands the
// canvas's buffer over and makes the worker allocate a fresh one per
// frame). The copy is made when it is asked for; it resolves later, so the
// page path's messages wait in `outbox` and leave in the order they were
// made: a frame posted before a switch to the placeholders reaches the page
// before `placeholders`, never after it.

import { Director, eventState } from '../director';
import { cutRects, paneTintRects } from '../geometry';
import { themeInfo } from '../palette';
import { glassBlurCheap } from '../support';
import type { FrameStats, Geometry, MainToWorker, PaneGeom, Rect, WorkerToMain } from '../protocol';
import { LEFT_DARK, bandGradient, bandSolid, leftBandOn, setLeftBand } from './band';
import { bodyModule } from './body';
import { type Ctx, type Env, FPS_FAST, FPS_SLOW, FPS_STILL, type Module, ctx2d, fbm, mkCanvas, noise } from './env';
import { fogModule } from './fog';
import { skyModule } from './sky';
import { weatherModule } from './weather';

/** Frames per second cap (the screen may run at 120 Hz or more); modules ask for less (`Module.fps`). */
export const MAX_FPS = 60;
/** Longest step a frame advances the effects, s (a stall does not make rain jump). */
const DT_MAX = 0.25;
/**
 * How early a frame may be drawn, at most (ms; a third of the interval at
 * most): animation frames come on the screen's vsync grid, a little late or
 * early, and with a slack of 2 ms one that came early was put off a whole
 * vsync, so 30 fps ran 33/50 ms apart at times (owner feedback 56). With
 * half a vsync or so the loop keeps an even cadence on the grid.
 */
const SLACK_MS = 6;
/**
 * The page path's top content rate where the canvases draw on the CPU
 * (`Env.cpu`, Firefox; ADR 0194, 0195): faster content draws on the
 * placeholders. 15: a settled day (FPS_STILL), a night (FPS_SLOW) and a
 * cloudy day (sky.ts CLOUD_FPS_CPU) go on the page path; rain (30), snow,
 * birds and transitions stay on the placeholders.
 */
export const PAGE_MAX_FPS = 15;
/**
 * The page path's top content rate where the canvases draw on the GPU
 * (Chromium; ADR 0195, addendum of stage 97): only a settled day
 * (FPS_STILL) goes on the page path. A night (FPS_SLOW) and a cloudy day
 * (CLOUD_FPS, 20) stay on the placeholders: Chromium's page path at night
 * cost its slow tenth 5–9 ms for nothing (M37).
 */
export const PAGE_MAX_FPS_GPU = FPS_STILL;
/** Page-path frames whose copies may be pending at once; past it a frame is not posted (the next carries its flags). */
export const PAGE_MAX_PENDING = 4;
/** Back to the page path this long after the last frame whose content ran faster than the page path's top rate, ms. */
export const PAGE_HOLD_MS = 1000;
/** Tick interval while idle, ms. */
export const IDLE_MS = 250;
const N_TIMES = 600;
/** Pane-only layout changes rebuild the modules after this long without another, ms. */
export const RESIZE_SETTLE_MS = 250;

/** The panes that are glass in the scene (`Env.panes`): framed and not clear (owner item 53, ADR 0095 round 2). */
export function scenePanes<P extends { border: number; clear: boolean }>(panes: readonly P[]): P[] {
  return panes.filter((p) => p.border > 0 && !p.clear);
}

/** The panes whose rims the weather lights (`Env.rims`): every framed one, clear or not (ADR 0095 round 3). */
export function rimPanes<P extends { border: number }>(panes: readonly P[]): P[] {
  return panes.filter((p) => p.border > 0);
}

/**
 * Where each pane's own background is painted under the back layer: its
 * tint rects (`paneTintRects`) less the boxes of the floats in front of it
 * (docked panes are behind every float; floats by `z`, then by order).
 */
export function paneFills(panes: readonly PaneGeom[]): { x: number; y: number; w: number; h: number; bg: string }[] {
  const out: { x: number; y: number; w: number; h: number; bg: string }[] = [];
  panes.forEach((p, i) => {
    if (!p.bg) return;
    const over = panes.filter((q, j) => q.floating && q !== p && (!p.floating || q.z > p.z || (q.z === p.z && j > i))).map((q) => q.box);
    for (const r of paneTintRects(p)) for (const c of cutRects(r, over)) out.push({ ...c, bg: p.bg });
  });
  return out;
}

export interface EngineHost {
  post(m: WorkerToMain): void;
  /** requestAnimationFrame when the worker has it, else a timer. */
  requestFrame(cb: (t: number) => void): void;
  setTimeout(cb: () => void, ms: number): void;
  now(): number;
  /** Posts with transferables (the page path's frames, ADR 0194); without it there is no page path. */
  postFrame?(m: WorkerToMain, transfer: Transferable[]): void;
  /** A canvas of the worker's own (the page path's pair); default `new OffscreenCanvas`. */
  makeCanvas?(w: number, h: number): OffscreenCanvas;
  /** A copy of a canvas's picture as it is now (the page path's frames, ADR 0195); default `createImageBitmap`. */
  copyBitmap?(c: OffscreenCanvas): Promise<ImageBitmap>;
}

/** A page-path message waiting for the ones made before it (ADR 0195): a frame until its copies are made. */
interface Outgoing {
  /** null: not ready yet, or a frame whose copy failed (nothing to post). */
  m: WorkerToMain | null;
  transfer: Transferable[];
  ready: boolean;
}

/** A pair of canvases the engine draws on: the placeholders or its own (ADR 0194). */
interface Pair {
  back: OffscreenCanvas;
  front: OffscreenCanvas;
  cb: Ctx;
  cf: Ctx;
  layer: Layer;
}

/** A module's drawing state: its rate and, when it draws apart from the loop, its cache. */
interface Slot {
  mod: Module;
  /** Its own rate, asked after each of its frames. */
  fps: number;
  /** When it last drew (ms; 0 = never). */
  last: number;
  /** Its last frame had anything to show. */
  busy: boolean;
  cache: Cache | null;
}

/** A cached layer: a canvas context that notes whether anything was drawn on it since `drawn` was reset. */
interface Layer {
  ctx: Ctx;
  drawn: boolean;
}
interface Cache {
  back: Layer;
  front: Layer;
  scale: number;
  valid: boolean;
  /** Where its module drew in its last frame (`Module.extent`); null: not reported, the whole layer. */
  ext: { back: Rect | null; front: Rect | null } | null;
  /** The left band's fade (destination-out), for a `band` module (made on first use). */
  band?: CanvasGradient;
}

/**
 * Clears all of a canvas, in its own pixels. Not `clearRect(0, 0, W, H)`
 * under the context's transform: a cache at half resolution of an odd
 * canvas (1601 px: a 1600 CSS px window at DPR 1.2 is 1601 CSS px wide) is
 * 801 px, and W · 0.5 ends half way across its last column, which Chrome's
 * GPU canvas clears only half (anti-aliased) every frame. The fog drawn
 * there each frame then piled up to its full colour: light streaks down the
 * right edge (the film, 2026-11-19).
 */
export function clearCanvas(ctx: Ctx): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();
}

const DRAW_OPS = ['fillRect', 'strokeRect', 'fill', 'stroke', 'drawImage', 'fillText', 'strokeText', 'putImageData'] as const;

/**
 * Wraps the drawing calls of `ctx` so that the layer knows when it holds
 * anything (an empty cache is not copied, an empty front canvas is not
 * cleared or masked). `arguments`, not rest args: no array per call, and the
 * call keeps its arity (drawImage's overloads go by it).
 */
function layer(ctx: Ctx): Layer {
  const l: Layer = { ctx, drawn: false };
  const o = ctx as unknown as Record<string, (...a: unknown[]) => unknown>;
  for (const k of DRAW_OPS) {
    const f = o[k]!;
    o[k] = function () {
      l.drawn = true;
      // eslint-disable-next-line prefer-rest-params
      return f.apply(ctx, arguments as unknown as unknown[]);
    };
  }
  return l;
}

export class WeatherEngine {
  private env: Env | null = null;
  private back: OffscreenCanvas | null = null;
  private front: OffscreenCanvas | null = null;
  private resizeGen = 0;
  private director = new Director();
  private readonly modules: Module[];
  private readonly slots: Slot[];
  /** The loop's rate: the fastest module's, FPS_SLOW without window focus. */
  private rate = FPS_FAST;
  private focused = true;
  private visible = true;
  private looping = false;
  private idle = false;
  private idleFrames = 0;
  private lastT = 0;
  private lastFrame = 0;
  private readySent = false;
  private paneBgs: { x: number; y: number; w: number; h: number; bg: string }[] = [];
  /** The background colour the modules were built for (`theme`). */
  private themeBg = '';
  /** The front canvas's context, wrapped to note whether a frame drew on it. */
  private frontLayer: Layer | null = null;
  /** The front canvas holds something from the last frame (it needs a clear). */
  private frontDirty = true;
  /** The mask's fade above the prompt rows, per canvas (back, front). */
  private maskFade: CanvasGradient[] = [];
  private readonly times = new Float32Array(N_TIMES);
  /** Intervals between drawn frames since the last `stats()` (ms; at most N_TIMES kept). */
  private readonly gaps: number[] = [];
  private lastDrawn = 0;
  /** The loop idled since the last drawn frame (the next interval is not a gap in motion). */
  private wasIdle = true;
  private readonly modTimes = new Map<string, Float32Array>();
  private nTimes = 0;
  /** Per drawn frame (`FrameStats.trace`): animation frame time, frame time, callback, end of drawing. */
  private readonly trace = new Float64Array(N_TIMES * 4);
  /** The page path (ADR 0194): the pair not drawn on now; null without the page path. */
  private other: Pair | null = null;
  /** The engine draws on its own pair and posts the frames (the page path). */
  private onPage = false;
  /** A page-path frame could not be copied: the page path is off for the rest of the engine's life (the placeholders only). */
  private pageOff = false;
  /** The first frame on the placeholders is drawn: the page is told after it. */
  private tellPlaceholders = false;
  /** When the content last ran faster than the page path's top rate (PAGE_MAX_FPS, PAGE_MAX_FPS_GPU; ms). */
  private lastFast = -Infinity;
  /** The last frame's content rate: the modules' own, with the floor for moving mix values; before any lift or the focus cap. */
  private contentRate = FPS_FAST;
  /** The next posted frame is whole and shows the page pair (the first after the placeholders, or a redraw). */
  private pageWhole = true;
  /** The page's front canvas holds a picture (it needs a clear when the front goes empty). */
  private pageFrontShown = false;
  private readonly pathCount = { toPage: 0, toPlaceholder: 0, posted: 0, dropped: 0 };
  /** The page path's messages in the order they were made (ADR 0195): each leaves when it and all before it are ready. */
  private readonly outbox: Outgoing[] = [];

  /** `modules`: the four effects in drawing order (tests pass their own). */
  constructor(
    private readonly host: EngineHost,
    modules?: Module[],
  ) {
    this.modules = modules ?? [skyModule(), weatherModule(), fogModule(), bodyModule()];
    this.slots = this.modules.map((mod) => ({ mod, fps: FPS_FAST, last: 0, busy: false, cache: null }));
  }

  handle(m: MainToWorker): void {
    switch (m.t) {
      case 'init': {
        this.back = m.back;
        this.front = m.front;
        this.director = new Director(m.state, m.cats);
        const back = ctx2d(m.back), front = ctx2d(m.front);
        this.env = {
          W: 0,
          H: 0,
          dpr: 1,
          cpu: !glassBlurCheap(typeof navigator === 'undefined' ? '' : navigator.userAgent),
          back,
          front,
          panes: [],
          textPanes: [],
          rims: [],
          out: { x: 0, y: 0, w: 0, h: 0 },
          protect: { solidTop: 0, fadeTop: 0, left: 0 },
          cell: { w: 8, h: 16, size: 14, font: '14px monospace' },
          raw: this.director.raw,
          settled: this.director.settled,
          mix: this.director.mix,
          cats: this.director.cats,
          theme: themeInfo(m.theme.bg),
          shared: { flash: 0, boltX: 0 },
          moonSpeed: m.moonSpeed,
          speed: this.director.speed,
          rise: this.director.riseS ?? NaN,
          set: this.director.setS ?? NaN,
          noise,
          fbm,
          now: 0,
        };
        this.themeBg = m.theme.bg;
        this.frontLayer = layer(front);
        this.watchRestore(m.back);
        this.watchRestore(m.front);
        // The page path (ADR 0194): the engine starts on its own pair; the transferred one waits.
        if (m.page && this.host.postFrame) {
          const mk = this.host.makeCanvas ?? ((w: number, h: number) => new OffscreenCanvas(w, h));
          const ob = mk(m.back.width, m.back.height), of = mk(m.front.width, m.front.height);
          const ocb = ctx2d(ob), ocf = ctx2d(of);
          this.watchRestore(ob);
          this.watchRestore(of);
          this.other = { back: m.back, front: m.front, cb: back, cf: front, layer: this.frontLayer };
          this.back = ob;
          this.front = of;
          this.env.back = ocb;
          this.env.front = ocf;
          this.frontLayer = layer(ocf);
          this.onPage = true;
        }
        this.applyGeometry(m.geom);
        for (const mod of this.modules) mod.init(this.env);
        for (const mod of this.modules) mod.resize(this.env);
        break;
      }
      case 'state': {
        const ch = m.instant ? this.director.jump(m.s) : this.director.set(m.s, !!m.settle);
        if (ch && this.env) this.emit('position', ch);
        if (m.instant && this.env) this.emit('jump');
        break;
      }
      case 'event': {
        const s = eventState(m.name, m.data);
        if (s) this.director.set(s);
        // a game flash line opens a storm window (ADR 0094)
        if (m.name === 'strike' && (m.data as { storm?: unknown } | undefined)?.storm === true) this.director.stormFlash(this.host.now());
        else if (m.name === 'storm.off') this.director.stormOff();
        if (m.name === 'sun.rise' || m.name === 'sun.set') this.director.turnEvent(m.name === 'sun.rise' ? 'rise' : 'set', (m.data as { from?: unknown } | undefined)?.from);
        this.emit(m.name, m.data);
        break;
      }
      case 'geom': {
        if (!this.env) break;
        const env = this.env;
        const sized = m.g.W !== env.W || m.g.H !== env.H || m.g.dpr !== env.dpr;
        const scene = env.panes.map((p) => p.id).join('|') + '#' + env.rims.map((p) => p.id).join('|');
        const moved = this.applyGeometry(m.g);
        if (sized) this.sizeChanged();
        // A pane that joined or left the scene (glass ↔ clear, a frame on or
        // off, shown or hidden: one click, not a drag) rebuilds at once, so
        // rain stops on it or falls through it from the next frame (ADR 0095
        // round 2). A drag only moves panes: that waits for the layout to settle.
        else if (env.panes.map((p) => p.id).join('|') + '#' + env.rims.map((p) => p.id).join('|') !== scene) {
          this.resizeGen++;
          this.rebuild();
        } else this.settleResize();
        // A tinted float that moved or changed size has its tint in the old place until the next frame: draw it now.
        if (moved) this.frameNow();
        break;
      }
      case 'theme': {
        if (!this.env) break;
        // The modules' look depends on the background only (themeInfo): the
        // same one again (a pane or appearance change that kept it) rebuilds
        // nothing and keeps every module's state.
        if (m.theme.bg === this.themeBg) break;
        this.themeBg = m.theme.bg;
        this.env.theme = themeInfo(m.theme.bg);
        for (const mod of this.modules) mod.init(this.env);
        for (const mod of this.modules) mod.resize(this.env);
        break;
      }
      case 'cats': {
        this.director.cats = { ...m.cats };
        if (this.env) this.env.cats = this.director.cats;
        break;
      }
      case 'moonSpeed':
        if (this.env) this.env.moonSpeed = m.speed;
        break;
      case 'speed':
        this.director.speed = m.speed;
        if (this.env) this.env.speed = m.speed;
        break;
      case 'visible':
        this.visible = m.on;
        break;
      case 'focus':
        this.focused = m.on;
        break;
      case 'stats':
        this.host.post({ t: 'stats', stats: this.stats(!!m.trace) });
        if (m.reset) this.nTimes = 0;
        return;
      case 'redraw':
        // The page's canvases lost their pictures: a whole frame at once (on the page path).
        if (!this.onPage) return;
        this.pageWhole = true;
        this.frameNow();
        break;
    }
    this.wake();
  }

  private emit(name: Parameters<NonNullable<Module['onEvent']>>[1], data?: unknown): void {
    const env = this.env;
    if (!env) return;
    for (const mod of this.modules) {
      try {
        mod.onEvent?.(env, name, data);
      } catch (e) {
        this.report(mod.id, e);
      }
    }
  }

  /** A size change rebuilt the modules less than RESIZE_SETTLE_MS ago. */
  private sizeHeld = false;
  /** Another size change came while held: rebuild when the hold ends. */
  private sizeDirty = false;

  /**
   * The canvas size changed (the window): the modules rebuild at once when
   * no size change came in the last RESIZE_SETTLE_MS (a maximise is right
   * at once), else at most once per RESIZE_SETTLE_MS while a window drag
   * goes on and once after it, not on every step (10–25 ms each). Between,
   * a module draws its last layout on the new canvases (an edge of sky or
   * rain missing for a moment, nothing stretched).
   */
  private sizeChanged(): void {
    if (this.sizeHeld) {
      this.sizeDirty = true;
      return;
    }
    this.resizeGen++; // a pending pane-only rebuild is covered by this one
    this.rebuild();
    this.sizeHeld = true;
    this.sizeDirty = false;
    this.host.setTimeout(() => {
      this.sizeHeld = false;
      if (!this.sizeDirty) return;
      this.sizeChanged();
      this.wake();
    }, RESIZE_SETTLE_MS);
  }

  /** Rebuilds the modules once the layout has been still for RESIZE_SETTLE_MS. */
  private settleResize(): void {
    const g = ++this.resizeGen;
    this.host.setTimeout(() => {
      if (g !== this.resizeGen || !this.env) return;
      this.rebuild();
      this.wake();
    }, RESIZE_SETTLE_MS);
  }

  private rebuild(): void {
    if (!this.env) return;
    for (const mod of this.modules) {
      try {
        mod.resize(this.env);
      } catch (e) {
        this.report(mod.id, e);
      }
    }
  }

  private readonly reported = new Set<string>();
  private report(where: string, e: unknown): void {
    if (this.reported.has(where)) return; // once per module, not every frame
    this.reported.add(where);
    this.host.post({ t: 'error', message: `${where}: ${e instanceof Error ? e.message : String(e)}` });
  }

  /** Draws the next frame at the next animation frame, whatever the rate (a pane's tint moved). */
  private frameNow(): void {
    this.lastFrame = -1e9;
    this.urgent = true;
  }

  /** Applies a layout; returns true when a pane's tint moved (a float's). */
  private applyGeometry(g: Geometry): boolean {
    const env = this.env!;
    // Before any module sizes itself: the phone's game layout has no left band (band.ts).
    setLeftBand(!g.noBand);
    if (g.W !== env.W || g.H !== env.H || g.dpr !== env.dpr) {
      const pairs = [
        [this.back!, env.back],
        [this.front!, env.front],
      ] as [OffscreenCanvas, Ctx][];
      // Both pairs at the layout's size (ADR 0194): the page takes a frame's size when it comes.
      if (this.other) pairs.push([this.other.back, this.other.cb], [this.other.front, this.other.cf]);
      for (const [cv, c] of pairs) {
        cv.width = Math.max(1, Math.round(g.W * g.dpr));
        cv.height = Math.max(1, Math.round(g.H * g.dpr));
        c.setTransform(g.dpr, 0, 0, g.dpr, 0, 0);
      }
      for (const sl of this.slots) sl.cache = null; // re-made at the new size on use
    }
    for (const sl of this.slots) if (sl.cache) sl.cache.valid = false;
    env.W = g.W;
    env.H = g.H;
    env.dpr = g.dpr;
    env.out = g.out;
    env.protect = g.protect;
    env.cell = g.cell;
    env.textPanes = g.panes.map((p) => ({ id: p.id, x: p.x, y: p.y, w: p.w, h: p.h, border: p.border, label: p.label, floating: p.floating, clear: !!p.clear, plate: p.plate, ...(p.rims ? { rims: p.rims } : {}) }));
    // A pane without a frame is no glass in the scene: no shadow, no step in
    // the rays or beams, no rain stopping on it (owner item 53); a clear one
    // neither, framed or not: rain and snow fall inside it, docked or
    // floating (ADR 0095 round 2).
    env.panes = scenePanes(env.textPanes);
    // A clear framed pane's rim is still glass and is lit like any rim (ADR 0095 round 3).
    env.rims = rimPanes(env.textPanes);
    // The fill of a pane with its own background: inside the rim less the
    // nameplate (framed; as layout.css, so rim and plate show no tint) or the
    // whole pane, less every float in front of it (a float is see-through to
    // the back layer: owner item 57).
    const bgs = paneFills(g.panes);
    const moved = JSON.stringify(bgs) !== JSON.stringify(this.paneBgs);
    this.paneBgs = bgs;
    this.makeMaskFade();
    return moved;
  }

  /** The mask's fades, made on the contexts drawn on now (again when the pairs swap). */
  private makeMaskFade(): void {
    const env = this.env!, p = env.protect;
    // No fade along the far left any more: it darkened the sky there (owner feedback 21).
    this.maskFade = [env.back, env.front].map((c) => {
      const fade = c.createLinearGradient(0, p.fadeTop, 0, p.solidTop);
      fade.addColorStop(0, 'rgba(0,0,0,0)');
      fade.addColorStop(1, 'rgba(0,0,0,1)');
      return fade;
    });
  }

  /**
   * A worker canvas whose 2d context was lost and restored comes back blank
   * and with its state reset: the transform is set again and the next frame
   * drawn at once (a page-path pair is posted whole).
   */
  private watchRestore(cv: OffscreenCanvas): void {
    const t = cv as unknown as { addEventListener?: (type: string, fn: () => void) => void };
    t.addEventListener?.('contextrestored', () => {
      const env = this.env;
      if (!env) return;
      const pairs: [OffscreenCanvas, Ctx][] = [
        [this.back!, env.back],
        [this.front!, env.front],
      ];
      if (this.other) pairs.push([this.other.back, this.other.cb], [this.other.front, this.other.cf]);
      for (const [c, x] of pairs) if (c === cv) x.setTransform(env.dpr, 0, 0, env.dpr, 0, 0);
      for (const sl of this.slots) if (sl.cache) sl.cache.valid = false;
      this.frontDirty = true;
      if (this.onPage) this.pageWhole = true;
      this.frameNow();
      this.wake();
    });
  }

  private applyMask(c: Ctx, i: number): void {
    const env = this.env!, p = env.protect;
    c.save();
    c.globalCompositeOperation = 'destination-out';
    c.globalAlpha = 1;
    c.fillStyle = this.maskFade[i]!;
    c.fillRect(0, p.fadeTop, env.W, p.solidTop - p.fadeTop);
    c.fillStyle = '#000';
    c.fillRect(0, p.solidTop, env.W, env.H - p.solidTop + 2);
    c.restore();
  }

  private paintPaneBgs(c: Ctx): void {
    if (!this.paneBgs.length) return;
    c.save();
    c.globalCompositeOperation = 'destination-over';
    c.globalAlpha = 1;
    for (const p of this.paneBgs) {
      c.fillStyle = p.bg;
      c.fillRect(p.x, p.y, p.w, p.h);
    }
    c.restore();
  }

  /** Starts or speeds up the loop. */
  private wake(): void {
    if (!this.env || !this.visible) return;
    const wasIdle = this.idle;
    // A message while the loop crawls at FPS_STILL (an event, a new state): back to FPS_SLOW at once.
    const still = this.rate < FPS_SLOW;
    this.idle = false;
    this.idleFrames = 0;
    if (still) this.rate = FPS_SLOW;
    const urgent = this.urgent;
    this.urgent = false;
    if (this.looping && !wasIdle && !still && !urgent) return;
    if (!this.looping) this.lastT = this.host.now();
    this.looping = true;
    this.gen++; // a pending idle tick is dropped
    this.schedule(false);
  }

  private gen = 0;
  /** The next frame is drawn at once (`frameNow`). */
  private urgent = false;
  /** The next tick: after IDLE_MS (slow), or on an animation frame, waiting on a timer first when that frame is far off (fewer wake-ups at low rates). */
  private schedule(slow: boolean, wait = 0): void {
    const g = this.gen;
    if (slow) this.host.setTimeout(() => this.tick(g), IDLE_MS);
    else if (wait > 24) this.host.setTimeout(() => g === this.gen && this.host.requestFrame((t) => this.tick(g, t)), wait - 12);
    else this.host.requestFrame((t) => this.tick(g, t));
  }

  /** How early a frame at the current rate may come (ms). */
  private slack(): number {
    return Math.min(SLACK_MS, 1000 / this.rate / 3);
  }

  /**
   * One loop step. `t` is the animation frame's time (on the vsync grid) when
   * it came from one: frames and their time steps then follow the screen's
   * cadence, not the callback's jitter.
   */
  private readonly tick = (g: number, t?: number): void => {
    if (g !== this.gen) return;
    if (!this.env || !this.visible) {
      this.looping = false;
      return;
    }
    const at = this.host.now();
    // the frame's time: never ahead of the clock, never before the last frame
    const now = t !== undefined && t <= at + 1 ? Math.max(t, this.lastFrame) : at;
    const wait = 1000 / this.rate - this.slack() - (now - this.lastFrame);
    if (!this.idle && wait > 0) {
      this.schedule(false, wait);
      return;
    }
    this.lastFrame = now;
    const dt = Math.min(DT_MAX, Math.max(0, (now - this.lastT) / 1000) || 0);
    this.lastT = now;
    this.director.tick(now, dt);
    // a strike of a storm window (ADR 0094): wakes an idle loop
    if (this.director.stormStrike(now)) {
      this.emit('strike');
      this.idle = false;
      this.idleFrames = 0;
    }
    if (this.idle) {
      if (this.director.quiet()) {
        this.schedule(true);
        return;
      }
      this.idle = false;
      this.idleFrames = 0;
    }
    if (this.lastDrawn && !this.wasIdle && this.gaps.length < N_TIMES) this.gaps.push(now - this.lastDrawn);
    this.lastDrawn = now;
    this.wasIdle = false;
    const tr = (this.nTimes % N_TIMES) * 4;
    const busy = this.draw(now, dt);
    if (this.other) this.present(now);
    this.trace[tr] = t ?? NaN;
    this.trace[tr + 1] = now;
    this.trace[tr + 2] = at;
    this.trace[tr + 3] = this.host.now();
    if (!this.readySent) {
      this.readySent = true;
      // On the page path after the first frame, which is still being copied: the page shows its
      // panes' fills with `ready`, never before (`flush` lets it out also when that copy fails).
      this.send({ t: 'ready' });
    }
    if (!busy && this.director.quiet()) this.idleFrames++;
    else this.idleFrames = 0;
    // Not while the way back to the page is being held (PAGE_HOLD_MS): an idle loop would miss it
    // until the next message. Bounded: the content is not fast, so `present` swaps within the hold.
    const toPage = !!this.other && !this.onPage && !this.pageOff && !this.fastContent();
    if (this.idleFrames > 2 && !toPage) {
      this.idle = true;
      this.wasIdle = true;
      this.schedule(true);
    } else this.schedule(false, 1000 / this.rate - this.slack() - (this.host.now() - now));
  };

  /** One frame. Returns true while anything is shown or animating. */
  draw(now: number, dt: number): boolean {
    const env = this.env!;
    env.now = now;
    env.rise = this.director.riseS ?? NaN;
    env.set = this.director.setS ?? NaN;
    const t0 = performance.now();
    const { back, front } = env;
    clearCanvas(back);
    // The front canvas is often empty (no rain, wisps or body effects): left
    // alone while it was and stays so (no clear, no mask).
    const fl = this.frontLayer!;
    if (this.frontDirty) clearCanvas(front);
    fl.drawn = false;
    const loop = this.rate;
    // While a mix value moves (a transition: clouds coming, a fade, rain
    // starting), every module runs at least at FPS_FAST, cached ones too, so
    // nothing changes in steps (owner feedback 56). Not for a sunrise's or
    // sunset's sky selection (a whole minute): the sky asks FPS_FAST itself
    // then, the others keep their own rate.
    const floor0 = this.director.moving(undefined, !!this.director.turn) ? FPS_FAST : 1;
    let busy = false, rate = 0;
    for (const sl of this.slots) {
      const mod = sl.mod, m0 = performance.now();
      const scale = mod.scale ?? 1;
      // Still content draws straight too: drawing it is about one image copy, less than copying a full-size cache.
      const direct = scale === 1 && (sl.fps >= loop || sl.fps <= FPS_STILL);
      const due = direct || !sl.cache?.valid || now - sl.last >= 1000 / sl.fps - 2;
      if (due) {
        const mdt = sl.last ? Math.min(DT_MAX, (now - sl.last) / 1000) : dt;
        sl.last = now;
        if (direct) {
          if (sl.cache) sl.cache.valid = false;
          sl.busy = this.runModule(mod, back, front, mdt, now);
        } else {
          const c = this.cacheOf(sl, scale);
          if (c.back.drawn) clearCanvas(c.back.ctx);
          if (c.front.drawn) clearCanvas(c.front.ctx);
          c.back.drawn = c.front.drawn = false;
          env.back = c.back.ctx;
          env.front = c.front.ctx;
          try {
            sl.busy = this.runModule(mod, c.back.ctx, c.front.ctx, mdt, now);
          } finally {
            env.back = back;
            env.front = front;
          }
          if (mod.band) this.bandOut(c);
          c.valid = true;
          c.ext = mod.extent?.() ?? null;
        }
        try {
          sl.fps = Math.max(floor0, Math.min(MAX_FPS, mod.fps?.(env) ?? FPS_FAST));
        } catch (e) {
          this.report(mod.id, e);
          sl.fps = FPS_FAST;
        }
      }
      if (!direct && sl.busy && sl.cache) {
        // the cache's content at its own resolution, stretched over the canvases
        const c = sl.cache;
        if (c.back.drawn) this.copyCache(back, c, c.back, c.ext ? c.ext.back : undefined, !!mod.band);
        if (c.front.drawn) this.copyCache(front, c, c.front, c.ext ? c.ext.front : undefined, !!mod.band);
      }
      if (sl.busy) {
        busy = true;
        rate = Math.max(rate, sl.fps);
      }
      let arr = this.modTimes.get(mod.id);
      if (!arr) this.modTimes.set(mod.id, (arr = new Float32Array(N_TIMES)));
      arr[this.nTimes % N_TIMES] = performance.now() - m0;
    }
    // Below FPS_SLOW only when every busy module says its content is still and no mix value is moving.
    const floor = rate < FPS_SLOW && this.director.resting() ? FPS_STILL : FPS_SLOW;
    this.contentRate = Math.max(floor, rate);
    this.rate = Math.min(this.focused ? MAX_FPS : FPS_SLOW, Math.max(floor, rate));
    this.applyMask(back, 0);
    if (fl.drawn) this.applyMask(front, 1);
    this.frontDirty = fl.drawn;
    this.paintPaneBgs(back);
    this.times[this.nTimes % N_TIMES] = performance.now() - t0;
    this.nTimes++;
    return busy;
  }

  private runModule(mod: Module, back: Ctx, front: Ctx, dt: number, now: number): boolean {
    let busy = false;
    back.save();
    front.save();
    try {
      busy = mod.frame(this.env!, dt, now);
    } catch (e) {
      this.report(mod.id, e);
    }
    back.restore();
    front.restore();
    return busy;
  }

  /**
   * Copies a cache layer onto `dst`, stretched to the canvas: only the
   * region its module drew in (`Module.extent`; undefined: all of it), less
   * the left band's solid part for a `band` module and what the mask erases
   * below `protect.solidTop`, padded by two cache pixels and on the cache's
   * pixel grid. Inside that region the result is the same as copying the
   * whole cache (the same sampling); outside it the cache is empty or erased.
   */
  private copyCache(dst: Ctx, c: Cache, l: Layer, r: Rect | null | undefined, band: boolean): void {
    if (r === null) return;
    const env = this.env!, cv = l.ctx.canvas, k = env.dpr * c.scale;
    let x0 = 0, y0 = 0, x1 = env.W, y1 = env.H;
    if (r) {
      x0 = r.x;
      y0 = r.y;
      x1 = r.x + r.w;
      y1 = r.y + r.h;
    }
    if (band) x0 = Math.max(x0, bandSolid(env.W));
    y1 = Math.min(y1, env.protect.solidTop + 2);
    const cx0 = Math.max(0, Math.floor(x0 * k) - 2), cy0 = Math.max(0, Math.floor(y0 * k) - 2);
    const cx1 = Math.min(cv.width, Math.ceil(x1 * k) + 2), cy1 = Math.min(cv.height, Math.ceil(y1 * k) + 2);
    if (cx1 <= cx0 || cy1 <= cy0) return;
    if (cx0 === 0 && cy0 === 0 && cx1 === cv.width && cy1 === cv.height) {
      dst.drawImage(cv, 0, 0, env.W, env.H);
      return;
    }
    // the cache is W·k × H·k (rounded): its pixel i covers i / k … (i + 1) / k on the canvas, as in a whole copy
    const sx = env.W / cv.width, sy = env.H / cv.height;
    dst.drawImage(cv, cx0, cy0, cx1 - cx0, cy1 - cy0, cx0 * sx, cy0 * sy, (cx1 - cx0) * sx, (cy1 - cy0) * sy);
  }

  /** Takes the left band out of a cache's drawn layers, along the sky's curve (owner item 99; at the cache's resolution, at the module's rate). */
  private bandOut(c: Cache): void {
    // No band (the phone's game layout): nothing to take out, and no fill spent on it.
    if (!leftBandOn()) return;
    const env = this.env!, lw = env.W * LEFT_DARK;
    c.band ??= bandGradient(c.back.ctx, lw);
    for (let i = 0; i < 2; i++) {
      const l = i ? c.front : c.back;
      if (!l.drawn) continue;
      const x = l.ctx;
      x.save();
      x.globalCompositeOperation = 'destination-out';
      x.globalAlpha = 1;
      x.fillStyle = c.band;
      x.fillRect(0, 0, lw, env.H);
      x.restore();
    }
  }

  /** The slot's cache canvases (back, front) at `scale` × the canvases' ratio, made on first use and after a resize. */
  private cacheOf(sl: Slot, scale: number): Cache {
    if (sl.cache && sl.cache.scale === scale) return sl.cache;
    const env = this.env!, r = env.dpr * scale;
    const mk = (): Layer => {
      const c = ctx2d(mkCanvas(Math.round(env.W * r), Math.round(env.H * r)));
      c.setTransform(r, 0, 0, r, 0, 0);
      return layer(c);
    };
    sl.cache = { back: mk(), front: mk(), scale, valid: false, ext: null };
    return sl.cache;
  }

  /**
   * The page path (ADR 0194), after each drawn frame: the frame to the page
   * (or, on the placeholders, the page told after the first), then the pair
   * for the next frame by the content's rate.
   */
  private present(now: number): void {
    if (this.onPage) this.postFrame();
    else if (this.tellPlaceholders) {
      this.tellPlaceholders = false;
      // after any page frame still being copied: the page shows that one, then the placeholders
      this.send({ t: 'placeholders' });
    }
    const fast = this.fastContent();
    if (fast) this.lastFast = now;
    const page = !this.pageOff && !fast && (this.onPage || now - this.lastFast >= PAGE_HOLD_MS);
    if (page !== this.onPage) this.swap(page);
  }

  /** The last frame's content ran faster than the page path's top rate. */
  private fastContent(): boolean {
    return this.contentRate > (this.env!.cpu ? PAGE_MAX_FPS : PAGE_MAX_FPS_GPU);
  }

  /**
   * Posts the frame drawn on the engine's own pair: the back always (it is
   * drawn whole every frame), the front when drawn, else a clear when the
   * page shows one. Each is a copy (ADR 0195): the canvases keep their
   * buffers and their pictures, which the next frame's draw clears (the
   * back always, the front while it holds anything: `frontDirty`). The
   * copies are taken now; the message waits in `outbox` until they are
   * made and every message before it has left. A frame whose copy fails is
   * not posted, and the page path is off from then on (`pageOff`): the
   * engine draws on the placeholders, as without the page path, and tells
   * the page after the first frame there. With PAGE_MAX_PENDING copies still
   * pending a frame is not taken at all (a stalled worker): its flags stay
   * for the next.
   */
  private postFrame(): void {
    const fd = this.frontLayer!.drawn, whole = this.pageWhole;
    let pending = 0;
    for (const e of this.outbox) if (!e.ready) pending++;
    if (pending >= PAGE_MAX_PENDING) {
      this.pathCount.dropped++;
      return;
    }
    this.pageWhole = false;
    const clearFront = !fd && (this.pageFrontShown || whole);
    this.pageFrontShown = fd;
    const copy = this.host.copyBitmap ?? ((c: OffscreenCanvas) => createImageBitmap(c));
    const take = (c: OffscreenCanvas): Promise<ImageBitmap> => {
      try {
        return copy(c);
      } catch (err) {
        return Promise.reject(err);
      }
    };
    const out: Outgoing = { m: null, transfer: [], ready: false };
    this.outbox.push(out);
    void Promise.allSettled([take(this.back!), fd ? take(this.front!) : Promise.resolve(null)]).then(([b, f]) => {
      if (b.status === 'fulfilled' && f.status === 'fulfilled') {
        const back = b.value, front = f.value;
        out.m = { t: 'frame', back, front, clearFront, show: whole };
        out.transfer = front ? [back, front] : [back];
      } else {
        for (const r of [b, f]) if (r.status === 'fulfilled') r.value?.close();
        this.pathCount.dropped++;
        this.pageWhole = true;
        this.report('page frame', b.status === 'rejected' ? b.reason : (f as PromiseRejectedResult).reason);
        this.pageOff = true;
        if (this.onPage && this.env) {
          this.swap(false);
          this.frameNow();
          this.wake();
        }
      }
      out.ready = true;
      this.flush();
    });
  }

  /** A page-path message other than a frame: at once, or after the frames still being copied. */
  private send(m: WorkerToMain): void {
    if (this.outbox.length) this.outbox.push({ m, transfer: [], ready: true });
    else this.host.post(m);
  }

  /** Posts the page path's messages that are ready, in order, up to the first that is not. */
  private flush(): void {
    while (this.outbox[0]?.ready) {
      const { m, transfer } = this.outbox.shift()!;
      if (!m) continue;
      if (m.t === 'frame') {
        this.host.postFrame!(m, transfer);
        this.pathCount.posted++;
      } else this.host.post(m);
    }
  }

  /** The next frame is drawn on the other pair, whole. */
  private swap(page: boolean): void {
    const env = this.env!, o = this.other!;
    this.other = { back: this.back!, front: this.front!, cb: env.back, cf: env.front, layer: this.frontLayer! };
    this.back = o.back;
    this.front = o.front;
    env.back = o.cb;
    env.front = o.cf;
    this.frontLayer = o.layer;
    // the new pair's front may hold an old picture
    this.frontDirty = true;
    this.makeMaskFade();
    for (const sl of this.slots) if (sl.cache) sl.cache.valid = false;
    this.onPage = page;
    if (page) {
      this.pageWhole = true;
      this.pageFrontShown = false;
      this.pathCount.toPage++;
      // the whole frame that shows the page pair is still to draw: a loop about to idle draws it first
      this.idleFrames = 0;
    } else {
      this.tellPlaceholders = true;
      this.pathCount.toPlaceholder++;
    }
  }

  stats(withTrace = false): FrameStats {
    const n = Math.min(this.nTimes, N_TIMES);
    const a = Array.from(this.times.subarray(0, n)).sort((x, y) => x - y);
    const avg = n ? a.reduce((s, v) => s + v, 0) / n : 0;
    const mods: Record<string, number> = {}, modsMax: Record<string, number> = {};
    for (const [id, arr] of this.modTimes) {
      let s = 0, mx = 0;
      for (let i = 0; i < n; i++) {
        s += arr[i]!;
        mx = Math.max(mx, arr[i]!);
      }
      mods[id] = n ? s / n : 0;
      modsMax[id] = mx;
    }
    const g = this.gaps.splice(0).sort((x, y) => x - y), gn = g.length;
    const gaps = { n: gn, p50: gn ? g[Math.floor(gn / 2)]! : 0, p95: gn ? g[Math.floor(gn * 0.95)]! : 0, max: gn ? g[gn - 1]! : 0 };
    const out: FrameStats = { n, avg, p95: n ? a[Math.floor(n * 0.95)]! : 0, max: n ? a[n - 1]! : 0, mods, modsMax, idle: this.idle, frames: this.nTimes, dpr: this.env?.dpr ?? 1, gaps };
    if (this.other) out.path = { now: this.onPage ? 'page' : 'placeholder', ...this.pathCount };
    if (withTrace) {
      const k = Math.min(this.nTimes, N_TIMES), tr: number[] = [];
      for (let i = this.nTimes - k; i < this.nTimes; i++) for (let j = 0; j < 4; j++) tr.push(this.trace[(i % N_TIMES) * 4 + j]!);
      out.trace = tr;
    }
    return out;
  }
}
