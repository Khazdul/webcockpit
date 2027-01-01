// Weather engine messages and shared types (stage 28, ADR 0091).
//
// The main thread (src/weather/index.ts) owns the DOM: it measures the
// layout and posts it here only when it changes. The worker
// (src/weather/worker/weather.worker.ts) owns both canvases and draws every
// frame. Nothing in this file touches the DOM, so both sides import it.

/** GMCP `Char.Vitals.weather`: ' ' clear, '~' clouds, "'" rain, '"' heavy rain, '*' snow, null indoors. */
export type WeatherSym = ' ' | '~' | "'" | '"' | '*' | null;
/** GMCP `Char.Vitals.fog`: '' none, '-' light, '=' dense. */
export type FogSym = '' | '-' | '=';

/** The game state the engine reacts to (the prototype's `env.raw`). */
export interface WeatherState {
  weather: WeatherSym;
  fog: FogSym;
  /** `Char.Vitals.light` ('*' sun, '!' lit, ')' moon, 'o' dark): informational; '!' tints. Every dark room is 'o'. */
  light: string;
  /** standing, resting, sleeping, stunned, incapacitated, dying, … */
  position: string;
  /** The latest `Event.Sun` or the almanac: 'day' from rise (the dawn hour; light an hour later keeps it), 'night' after dark (the dusk hour, `set`, is still day). */
  clock: 'day' | 'night';
  /** The latest `Event.Moon`. */
  moonUp: boolean;
  /** Illuminated fraction of the moon, 0..1 (from the almanac). */
  moonPhase: number;
  /**
   * How far the moon is through its time up, 0 (rising) … 1 (setting),
   * from the almanac; -1 when it is down or the clock is not synced. Sent
   * at start and on a clock sync only: the sky advances it on its own.
   */
  moonU: number;
  /**
   * How far the sun is through the day, 0 when the day begins (the dawn
   * hour, clock.ts DAWN/DUSK by month) … 1 when the night begins (the
   * hour after the dusk hour), from the almanac;
   * -1 at night or
   * when the clock is not synced. Steers the day's sun glimpses (most and
   * strongest at midday, owner feedback 52). Sent at start, on a clock sync
   * and when it has moved on by SUN_U_STEP.
   */
  sunU: number;
  /**
   * Unix ms of the second the current day began or (at night) the next
   * one begins (clock.ts `dayBeginsAt`); -1 below minute precision. Drives
   * the sunrise over the 60 s before it (sunturn.ts, ADR 0093). Sent at
   * start and when it changes (a clock sync, nightfall).
   */
  dayAt: number;
  /**
   * Unix ms of the second the current night began or (by day) the next one
   * begins (clock.ts `nightBeginsAt`); -1 below minute precision. Drives
   * the sunset over the 60 s before it. Sent like `dayAt` (a sync, daybreak).
   */
  nightAt: number;
  /**
   * Unix ms of the rise and the set of the moon's current time up, or (while
   * it is down, from 2 min after its set) of its next one (gametime.ts
   * `nextMoonEvent`); -1 below minute precision. The sky places the moon by
   * them at every frame: in at the rise, out at the set, at an even pace
   * (owner items 63, 69; ADR 0093). Sent at start, on a sync and when they
   * change (2 min after each set).
   */
  moonRiseAt: number;
  moonSetAt: number;
}

export const DEFAULT_STATE: Readonly<WeatherState> = {
  weather: null,
  fog: '',
  light: '',
  position: 'standing',
  clock: 'day',
  moonUp: false,
  moonPhase: 0.5,
  moonU: -1,
  sunU: -1,
  dayAt: -1,
  nightAt: -1,
  moonRiseAt: -1,
  moonSetAt: -1,
};

/** Momentary events (never dwelled). */
export type WeatherEvent =
  | 'sun.rise'
  | 'sun.light'
  | 'sun.set'
  | 'sun.dark'
  | 'moon.rise'
  | 'moon.set'
  | 'darkness.start'
  | 'darkness.grow'
  | 'darkness.shrink'
  | 'darkness.end-soon'
  | 'darkness.end'
  /** Lightning; `{ storm: true }` (a game flash line) opens a storm window with a few more strikes (ADR 0094). */
  | 'strike'
  /** Ends a storm window (a new connection or character, a pin). */
  | 'storm.off'
  | 'gust'
  /** Dev / screenshots / the demo: a flock of birds, a sun glimpse, a shooting star, an insect now (the sky makes them on its own, rarely). */
  | 'birds'
  | 'glimpse'
  | 'shoot'
  | 'insect';

/** Options → Weather effects categories. Off fades the category out. */
export interface Categories {
  /** Sky gradient, clouds, sun moments, moon, stars. */
  sky: boolean;
  /** The blue day sky (part of `sky`); off: the page background by day, the night sky fades in from it (owner feedback 36). */
  daySky: boolean;
  /** Rain, drips, snow. */
  precipitation: boolean;
  /** The bolt on a 'strike' event. */
  lightning: boolean;
  fog: boolean;
  /** Event.Darkness: the red bleed when a darkness spell spreads, the lift when it fades. */
  darkness: boolean;
  /** Position effects (stunned, incapacitated, dying). */
  body: boolean;
}

export const ALL_CATEGORIES: Readonly<Categories> = {
  sky: true,
  daySky: true,
  precipitation: true,
  lightning: true,
  fog: true,
  darkness: true,
  body: true,
};

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * A pane's hood (ADR 0123 "Geometry"; it was the nameplate of ADR 0091),
 * screen px: `[x, x + w]` from the band down to `y1`, centred on the frame,
 * its lower corners rounded by `r`, no fillets. It covers the top band too,
 * from `lip` px below the frame box's top (0: the frame's top edge). It is
 * the band's iron: what lights the top band (glints, the sun's lift,
 * lightning) lights the whole hood in its shape (worker rimshape.ts; owner
 * items 42, 49), only no sparkle over the title.
 */
export interface PanePlate {
  x: number;
  w: number;
  y1: number;
  lip: number;
  r: number;
}

/**
 * A stretch of a dock's outline that is rim (ADR 0178, stage 82 part D):
 * it faces the game or the input row. `a0` … `a1` (`a0` < `a1`) are CSS px
 * along that side of the box: x on `t` / `b`, y on `l` / `r`.
 */
export interface RimSeg {
  side: 't' | 'b' | 'l' | 'r';
  a0: number;
  a1: number;
}

/** A shown pane (or a dock, `rims`), in CSS px relative to the canvases. */
export interface PaneGeom extends Rect {
  /** `data-pane` (character, timers, group, comm, ui, map, script ids). */
  id: string;
  /** Frame rim thickness in px (0 without a frame). The rect is the frame box: x/y/w/h is the outer edge of the rim (the pane fill inside it, less the nameplate), or the whole pane unframed. A nameplate hangs from the top rim (`plate`). */
  border: number;
  /** The pane label. */
  label: string;
  /** A floating pane: above the game text, see-through to the back layer (the panes under it are clipped out, index.ts `floatHoles`; the game text shows through, ADR 0185). */
  floating: boolean;
  /** Stacking order of a floating pane (higher is in front); 0 for a docked one. */
  z: number;
  /**
   * Clear (`data-clear`, ADR 0095 round 2): no glass, so not in the scene
   * either: no shadow, no rain or snow stopping on it, no fog along its
   * top, no glints or beams on its rim; the weather passes through it as
   * if it were not there (a borderless pane already does).
   */
  clear: boolean;
  /** The pane's own background when it differs from the terminal's (painted under the back layer, inside the rim less the nameplate, less the floats above it). */
  bg: string | null;
  /** The rect of the whole pane element. */
  box: Rect;
  /** The nameplate hanging from the top rim (absent without a title). */
  plate?: PanePlate;
  /**
   * A dock (`id` `dock:<id>`, ADR 0178): only these stretches of the box's
   * outline are rim, `border` px deep, with square corners; never a
   * nameplate. Absent: a pane, its whole frame a rim as before.
   */
  rims?: RimSeg[];
}

export interface Geometry {
  /** Canvas size in CSS px and the device pixel ratio used (≤ 2). */
  W: number;
  H: number;
  dpr: number;
  /** The game (output) pane. */
  out: Rect;
  panes: PaneGeom[];
  /** Masked area: solid from `solidTop` down, faded from `fadeTop`; `left`: the spatters' margin from the left edge. */
  protect: { solidTop: number; fadeTop: number; left: number };
  /** Cell width/height, font size and CSS font. */
  cell: { w: number; h: number; size: number; font: string };
  /**
   * No left band (worker/band.ts): the effects use the whole width. Set on
   * the phone's layout in the live game (ADR 0136 §11); absent everywhere
   * else, where the band is as it was.
   */
  noBand?: boolean;
}

export interface ThemeColors {
  /** Terminal background (hex). */
  bg: string;
  /** Terminal foreground (hex). */
  fg: string;
}

export type MainToWorker =
  | {
      t: 'init';
      back: OffscreenCanvas;
      front: OffscreenCanvas;
      geom: Geometry;
      theme: ThemeColors;
      cats: Categories;
      state: WeatherState;
      moonSpeed: number;
      /**
       * The page path (ADR 0194): `back` and `front` are the placeholders;
       * while the sky is quiet the worker draws on canvases of its own and
       * posts each frame (`frame`). Absent or false: the placeholders only
       * (every engine but Gecko: `weatherPagePath`).
       */
      page?: boolean;
    }
  /** `instant`: settled and mixed at once (no dwell, no easing); `settle`: settled at once, eased as usual. */
  | { t: 'state'; s: Partial<WeatherState>; instant: boolean; settle?: boolean }
  | { t: 'event'; name: WeatherEvent; data?: unknown }
  | { t: 'geom'; g: Geometry }
  | { t: 'theme'; theme: ThemeColors }
  | { t: 'cats'; cats: Categories }
  | { t: 'visible'; on: boolean }
  /** The window has focus; without it the effects run at their slow rate. */
  | { t: 'focus'; on: boolean }
  | { t: 'moonSpeed'; speed: number }
  /** The demo's time scale (1 = the game's pace): see `Director.speed`. */
  | { t: 'speed'; speed: number }
  /**
   * `reset`: the frame times start afresh after this answer (a bench's
   * measuring window). `trace`: the answer carries `FrameStats.trace`.
   */
  | { t: 'stats'; reset?: boolean; trace?: boolean }
  /** The page's canvases lost their pictures (a 2d context restored): the next frame is drawn at once and posted whole. */
  | { t: 'redraw' };

export interface FrameStats {
  /** Frames measured (the last ≤ 600 drawn frames, since the last `reset`). */
  n: number;
  avg: number;
  p95: number;
  max: number;
  /** Average per module, ms. */
  mods: Record<string, number>;
  /** Longest frame per module, ms (spikes). */
  modsMax?: Record<string, number>;
  /** True while the loop idles (nothing to draw). */
  idle: boolean;
  /** Frames drawn since the engine started (fps = its change over time). */
  frames: number;
  /** The device pixel ratio the canvases are drawn at. */
  dpr: number;
  /**
   * Intervals between drawn frames since the previous `stats` call (ms): how
   * even the motion is (owner feedback 56). Idle ticks are not frames.
   */
  gaps: { n: number; p50: number; p95: number; max: number };
  /**
   * The last ≤ 600 drawn frames, oldest first, four numbers each (ms,
   * `performance.now()` clock): the animation frame's own time (NaN from a
   * timer), the frame time the effects advanced to, when the callback ran,
   * when the frame's drawing ended. Only when asked (`stats` with `trace`):
   * how the frames sit on the screen's refresh grid (bench/weather-smooth.ts).
   */
  trace?: number[];
  /**
   * The page path (ADR 0194), when on: the pair drawn on now (`page`: the
   * worker's own, posted to the page; `placeholder`: the transferred one),
   * the switches since the start, the frames posted, the frames not posted
   * (`dropped`: a copy that failed, or too many copies pending; ADR 0195).
   * The page adds what it showed (`shown`, `shownPath`).
   */
  path?: {
    now: 'page' | 'placeholder';
    toPage: number;
    toPlaceholder: number;
    posted: number;
    dropped: number;
    shown?: number;
    shownPath?: 'page' | 'placeholder';
  };
}

export type WorkerToMain =
  | { t: 'ready' }
  | { t: 'stats'; stats: FrameStats }
  | { t: 'error'; message: string }
  /**
   * A frame of the page path (ADR 0194), the bitmaps copies of the worker's
   * canvases (ADR 0195), transferred: the page
   * draws `back`, and `front` when given (else clears the front when
   * `clearFront`). `show`: the first frame after the placeholders, the page
   * pair is shown with it, in the same task.
   */
  | { t: 'frame'; back: ImageBitmap; front: ImageBitmap | null; clearFront: boolean; show: boolean }
  /** The worker drew its first frame on the placeholders: the page shows them and hides its own pair. */
  | { t: 'placeholders' };
