// Map pane (ADR 0020): a canvas that shows the map worker's frames (ADR
// 0190). The pane only forwards sizes and pointer input; the worker
// (src/map/worker/) owns the map, the view and all drawing.
//
// - The map client and worker are imported the first time the pane is
//   shown (never at app start, never while the pane is off).
// - Left-drag pans (pointer capture); every wheel event, with or without
//   Ctrl, zooms around the cursor (ADR 0059: a trackpad pinch arrives as
//   Ctrl+wheel, and some touchpad drivers set ctrlKey on a two-finger
//   swipe; there is no manual layer change, the view follows the player's
//   layer). Input is coalesced to one message per kind per frame. The
//   title row grip still moves the pane (it lies over the frame row, above
//   the content). The cockpit's mouseup handler returns the focus to the
//   input line; the canvas never takes it.
// - Without OffscreenCanvas / module workers / WebGL2 the pane shows a
//   notice instead.
// - `content.dataset.mapState`: `idle` → `starting` → `ready` → `loaded`
//   (or `unsupported` / `error`); `mapRooms` is set on `loaded`;
//   `mapLocated` (`1`/`0`), `mapRoom` (room index or empty) and `mapHow`
//   follow the worker's `status` (browser tests, debugging); `mapLoad`
//   (JSON: ms and the worker's load stages) on `loaded` and `mapDrawnMs`
//   (load start → first frame with every tile and the font) on `drawn`
//   (bench/browser-bench.ts); `mapTileset` is the tileset drawn
//   (`default` or a set id, ADR 0082).
// - Game events (gmcp, cmd.sent, text.line, conn.state) are forwarded only
//   while the pane is shown and its map is loaded (MapEventForwarder:
//   one array push per event, one postMessage per microtask). Turned on
//   mid-session, the worker has no position until the next Room.Info.
// - Learned server ids persist (worker-side IndexedDB) only for the app's
//   own map; a pane with a `PaneContext.map` host (log player, HTML
//   replay) keeps them in memory.
// - Script map marks (ADR 0057): once its map is loaded the pane attaches a
//   port to `PaneContext.mapMarks` (finds, marks, unmarks and asks (map
//   search, ADR 0077 §B) go to the
//   worker; the answers back to the hub) and detaches on dispose.
//   `mapMarks` (dataset) counts the live marks.
// - Phone (`device().phone`): the last Room.Info and Char.StatusVars are
//   kept from construction and replayed whenever forwarding starts, so a
//   map first shown mid-session, or shown again, finds the player at once.
//   Forwarding itself is "shown and loaded" everywhere. (Until stage 56 a
//   phone's pane without a lens kept forwarding while hidden, ADR 0075
//   §3.3: the rule of the old MAP tab. A phone's layout places the map
//   only as the lens, which the phone layer sets before it asks for the
//   place, so no such pane was ever started.)
// - Room notes (ADR 0077): with a `PaneContext.mapNotes` that wants them,
//   Room.Info goes to the worker with a sequence number; the worker's
//   `roomNotes` answer is handed back with that Room.Info's bus payload.
// - The room's box (ADR 0218, src/panes/room-box.ts): a press and release
//   within TAP_PX (a finger: TOUCH_TAP_PX) on the canvas asks the worker
//   for the room there (`box`). A drag begins past that distance, and the
//   map then follows from where it was taken. A borderless pane's title
//   grip lies over the canvas's top row: a press on it that moves nothing
//   counts too. Resting the pointer does nothing.
// - The way home (ADR 0218): a button at the lower right while the worker
//   says that the view stands elsewhere than at the character (`away`).
//   From far away the picture fades over (`leap`: a copy of the canvas over
//   it for OVER_MS). With `prefers-reduced-motion` nothing glides or fades
//   (`calm`).
// - The group (stage 109 session 4, src/panes/map-company.ts): plates at the
//   edge for who is outside the picture, and the sign that says whom the map
//   follows. The worker then draws no arrows to them (`plates`). Not in a
//   lens and not in a saved run: there its arrows stay. `ctx.mapFollow` tells
//   the Group pane whom it is, and brings its presses on a name.
// - Tileset (ADR 0082, Options → Mapper): resolved here from the setting
//   and the game clock (an alternating set follows MUME's season) and
//   sent with the asset source; a change swaps the worker's tiles live.
// - Background (ADR 0085, Options → Mapper): the setting is the content's
//   `--map-bg` (the CSS background under the canvas until the first frame)
//   and goes to the worker at start and on every change; drawn live.
//   Transparent: the worker gets the pane's own colour (for the lower-layer
//   fade and the lines) and leaves the empty space clear, and `--map-bg` is
//   `transparent`, so the pane's fill, or the weather behind a see-through
//   pane, shows (`data-map-transparent`; ADR 0085 Transparent addendum 2).
// - Touch (ADR 0075 §3.3, `device().touch`): every pointer is tracked; one
//   finger pans, two fingers pan by their midpoint and zoom around it by
//   the change in their distance (pinchStep, src/map/pinch.ts), through
//   the same `pan`/`zoom` messages and limits as the mouse and the wheel.
//   Without the flag a finger's pointer (`pointerType` touch) takes the
//   same path: a touch screen on a desktop (ADR 0156; the shared replay's
//   frame decides the device flags since stage 71, ADR 0160).
// - Loading overlay (stage 24, ADR 0083, src/panes/map-loading.ts): from
//   the start (and every map change) to the first complete frame, and
//   from a tileset change to `tilesDrawn`, a small centred progress bar fed by the
//   worker's `progress`; shown only after 200 ms, faded out at the end;
//   an error hides it and shows the notice.
// - Lens (ADR 0136 §4, `setLens`): the phone's layout in the live game
//   shows this pane as its round map lens. While a lens is set the pane
//   draws Shimrod (alternating) on black, has no room's box and no way
//   home, and takes no pan, pinch or wheel, whatever the Mapper settings say; the settings
//   themselves are never written, so the desktop keeps its own. `zoomTo`
//   sets an absolute zoom (kept and sent again when the worker starts or
//   loads a map). Set by the phone's layout in the game and over a replay,
//   and by the desktop lens of a shared run (src/player/desk-lens.ts,
//   ADR 0160): it takes no mouse either, its glass moves the lens. (The
//   hand lens of stage 71, where the mouse panned the map, went in stage
//   73; the worker's `follow` message stays, always on.)
// - Tokens (stage 80 §7, ADR 0171): with `ctx.looks` (the live app; not the
//   log player, not the replay bundle) a TokenFeed (src/map/tokens-feed.ts,
//   loaded with the map client) tells the worker the tokens on change while
//   the pane is shown, and bakes the drawings the worker asks for
//   (`tokenArt`). Without it the worker draws today's boxes.
//   `mapTokens` (dataset): `tokens/plus discs/arcs` the last frame drew,
//   `mapTokenHp` the arcs' HP fractions summed in thousandths (an arc that
//   moves changes it); `mapSelfLook`: the key of your token's picture as
//   last sent.
// - NPCs (stage 80 part G): `mapper.npcMode` goes to the worker (`npcs`) at
//   start and on change; it hides grouped NPCs, tokens or boxes.

import { device } from '../core/device';
import { type BusEvents, gmcpKey } from '../core/types';
import type { MapClient, MapEventForwarder } from '../map/client';
import type { TokenFeed } from '../map/tokens-feed';
import { isLight } from '../theme/color';
import { type PinchPoint, pinchStep } from '../map/pinch';
import { BUNDLED_MAP_BYTES } from '../map/progress';
import { copyText } from '../chrome/kit/clipboard';
import type { AssetSource, MapPaneHost, MapSource, WorkerToMain } from '../map/protocol';
import { covers } from '../map/beside';
import { OVER_MS, type Rect } from '../map/view';
import type { Flag } from '../map/signs';
import { mumeMonth, resolveTileset, type Tileset, tilesetOverlay } from '../map/tilesets';
import { MAP_BG_TRANSPARENT, mapBgEffective } from '../map/backgrounds';
import { paneContentBg } from '../theme/color';
import { paneLook } from '../settings/types';
import { MapLoading } from './map-loading';
import { PaneShell, type PaneContext } from './pane';
import { gripPress } from './grip-press';
import { MapCompany, type MateGround } from './map-company';
import { type Ground, RoomBox } from './room-box';
import { signPath } from './sign-pictures';

/** Set to `true` by the HTML replay build (vite.config.ts `bundleReplay`). */
declare const __WC_REPLAY__: boolean | undefined;
const IN_REPLAY = typeof __WC_REPLAY__ === 'boolean' && __WC_REPLAY__;

/** The app's map: the bundled arda.mm2 and tiles under public/map/. */
export function defaultMapHost(): MapPaneHost {
  if (IN_REPLAY) {
    // P3 wires the embedded map subset and assets in (ADR 0020).
    return { source: () => null, assets: { kind: 'inline', files: {} } };
  }
  const base = `${import.meta.env.BASE_URL}map/`;
  const size = BUNDLED_MAP_BYTES > 0 ? { size: BUNDLED_MAP_BYTES } : {};
  return { source: () => ({ kind: 'url', url: `${base}arda.mm2`, name: 'arda.mm2', ...size }), assets: { kind: 'base', url: base } };
}

/** Why the map cannot run here, or null. */
export function mapUnsupported(win: (Window & typeof globalThis) | null): string | null {
  if (!win) return 'no window';
  if (typeof win.Worker !== 'function') return 'Web Workers are not available';
  // The worker draws on an OffscreenCanvas of its own and posts its frames
  // (ADR 0190). Whether a worker has one with WebGL2 only the worker can
  // say (its `init` error ends in the same notice).
  if (typeof win.OffscreenCanvas !== 'function' || typeof win.OffscreenCanvas.prototype.transferToImageBitmap !== 'function') {
    return 'OffscreenCanvas is not available';
  }
  if (typeof win.CanvasRenderingContext2D !== 'function') return '2D canvas is not available';
  return null;
}

/**
 * What the phone's map lens fixes on the pane while it is set (ADR 0136
 * §4). Applied at run time only: the stored Mapper settings stay as they
 * are.
 */
export interface MapLens {
  /** The tileset drawn (a setting value of `mapper.tileset`, e.g. `shimrod`). */
  tileset: string;
  /** The background, `#rrggbb` (never transparent). */
  background: string;
}

/**
 * The phone's lens (ADR 0136 §4) waits this long after the game clock
 * changed before it swaps an alternating tileset's season. The clock is
 * synced at login, when the most text arrives at once, and a swap is some
 * 120 tile files fetched, decoded and uploaded: on the phone bench that
 * work made a burst of text take about 13 % longer
 * (bench/results/phone-51-compare.md). A season is in no hurry.
 */
export const LENS_SEASON_DELAY_MS = 5000;

/** How often the pane checks whether MUME's season (and so an alternating tileset) changed. */
const TILESET_CHECK_MS = 60_000;

/** A press that has moved no further than this is one on a room, not a drag, CSS px: the mouse, a finger. */
export const TAP_PX = 4;
export const TOUCH_TAP_PX = 8;

/** What a room's box is not to lie over, beside the map itself (1): as in the desktop app. */
const MINDS: Readonly<Record<string, number>> = { character: 6, group: 2 };
const GAME_MINDS = 0.7;
/** The button needs a map of at least this, px. */
const HOME_LEAST = 90;

const NOTICE_SUFFIX = '\nThe map needs WebGL2, OffscreenCanvas and module workers\n(current Chrome, Firefox or Safari 17+).';

export class MapPane extends PaneShell {
  private readonly canvas: HTMLCanvasElement;
  private readonly notice: HTMLDivElement;
  private readonly loading: MapLoading;
  private readonly host: MapPaneHost;
  private client: MapClient | null = null;
  private forwarder: MapEventForwarder | null = null;
  /** Unsubscribes the forwarder's bus handlers while forwarding. */
  private unforward: (() => void) | null = null;
  private loaded = false;
  private readonly persistIds: boolean;
  private starting = false;
  private failed = false;
  private sizeKey = '';
  /** The mouse's press; `far`: it has become a drag. */
  private drag: { id: number; x: number; y: number; far: boolean } | null = null;
  /** The finger's press that is still one on a room: where it began. */
  private tap: { id: number; x: number; y: number } | null = null;
  /** Touch only: the pointers down on the canvas (client px), in down order. */
  private readonly touches = new Map<number, PinchPoint>();
  /** Without the touch flag: the last press on the canvas was a finger's (holding it opens no menu). */
  private touchPressed = false;
  /** The lens's pending season swap (`onClock`), or null. */
  private seasonTimer: ReturnType<typeof setTimeout> | null = null;
  /** Phone only: the last map-relevant state messages, replayed when forwarding starts. */
  private readonly lastState = new Map<string, BusEvents['gmcp']>();
  private acc = { dx: 0, dy: 0, steps: 0, zx: 0, zy: 0 };
  private flushScheduled = false;
  private dprQuery: MediaQueryList | null = null;
  /** Detaches the mark port (ADR 0057). */
  private unmarks: (() => void) | null = null;
  private readonly liveMarks = new Set<number>();
  /** The box of a room (ADR 0218). */
  private readonly box: RoomBox;
  private readonly homeEl: HTMLButtonElement;
  /** The view stands elsewhere than at the character. */
  private away = false;
  private located = false;
  private leapEl: HTMLCanvasElement | null = null;
  private leapTimer: ReturnType<typeof setTimeout> | null = null;
  private relaid = false;
  /** The group: plates at the edge and whom the map follows. */
  private readonly mates: MapCompany;
  /** What was measured of the page since the panes were laid out; null: to be measured when it is asked for. */
  private spots: { home: Rect; font: number; family: string } | null = null;
  private canvasAt: Rect | null = null;
  private wantsCalm = false;
  private placeKey = '';
  /** The pane's box size in CSS px as last placed (null while hidden). */
  private boxPx: { w: number; h: number } | null = null;
  /** The phone's map lens (ADR 0136 §4): fixed look, no room's box, no pan or zoom by hand. Null elsewhere. */
  private lens: MapLens | null = null;
  /** The lens's absolute zoom, sent to the worker when it starts and after a map load. */
  private lensZoom: number | null = null;
  /** The tokens' feed (ADR 0171), with looks only. */
  private tokens: TokenFeed | null = null;

  constructor(ctx: PaneContext) {
    super(ctx, 'map');
    this.host = ctx.map ?? defaultMapHost();
    this.persistIds = (ctx.map ? ctx.map.persistIds === true : true) && !IN_REPLAY;
    const doc = ctx.doc;
    this.content.classList.add('wc-map');
    this.content.dataset.mapState = 'idle';
    this.canvas = doc.createElement('canvas');
    this.canvas.className = 'wc-map-canvas';
    this.notice = doc.createElement('div');
    this.notice.className = 'wc-map-notice';
    this.notice.hidden = true;
    this.loading = new MapLoading(doc);
    this.homeEl = this.makeHome();
    this.content.append(this.canvas, this.homeEl, this.loading.el, this.notice);
    this.box = new RoomBox({
      doc,
      host: () => this.el.parentElement,
      ground: () => this.ground(),
      say: (m) => this.client?.guide(m),
      ways: () => !ctx.player && this.located,
      picture: (flag) => this.signUrl(flag),
      copy: (text) => copyText(text),
      mapPress: (e) => e.target === this.canvas || this.onGrip(e),
      changed: () => this.syncHome(),
    });
    this.mates = new MapCompany({
      doc,
      after: this.homeEl,
      ground: () => this.mateGround(),
      follow: (id) => this.client?.guide({ t: 'company', id }),
      names: () => ctx.game.group.displayed({ showPlayers: true, npcMode: 'off' }).map((m) => m.name),
      requestFrame: (cb) => ctx.requestFrame(cb),
      calm: () => this.wantsCalm,
      wheel: this.onWheel,
    });
    const follow = ctx.mapFollow;
    if (follow) {
      this.own(follow.attach({ follow: (id) => this.client?.guide({ t: 'company', id }), shown: () => this.visible && this.loaded && this.client !== null && this.cols > 0 && this.lens === null }));
    }

    const flags = device();
    if (flags.phone) {
      this.own(
        ctx.bus.on('gmcp', (m) => {
          const k = gmcpKey(m);
          if (k === 'room.info' || k === 'char.statusvars') this.lastState.set(k, m);
        }),
      );
    }

    this.applyBackground();
    // Transparent follows the pane's background too (the theme, the pane's tint).
    this.own(ctx.settings.subscribe(() => this.applyBackground(true)));
    this.own(
      ctx.settings.subscribe((next, prev) => {
        if (next.appearance === prev.appearance) return;
        this.spots = null;
        this.mates.laid();
      }),
    );
    // Which grouped NPCs the map draws (stage 80 part G).
    this.own(ctx.settings.subscribe((next, prev) => next.mapper.npcMode !== prev.mapper.npcMode && this.client?.npcs(next.mapper.npcMode)));

    this.onResize(() => this.sync());
    this.own(ctx.cells.subscribe(() => this.sync()));
    // Tileset (ADR 0082): a settings change, a clock sync or the season
    // turning (checked each minute) swaps the tiles live. Only the app's
    // own assets have sets; the HTML replay embeds what it draws.
    if (this.host.assets.kind === 'base') {
      this.content.dataset.mapTileset = this.tileset()?.id ?? 'default';
      this.own(ctx.settings.subscribe((next, prev) => next.mapper.tileset !== prev.mapper.tileset && this.syncTileset()));
      this.own(ctx.game.subscribe((part) => part === 'clock' && this.onClock()));
      this.own(() => {
        if (this.seasonTimer !== null) clearTimeout(this.seasonTimer);
        this.seasonTimer = null;
      });
      const timer = setInterval(() => this.syncTileset(), TILESET_CHECK_MS);
      this.own(() => clearInterval(timer));
    }
    // The current map changed (Options → Mapper): load the new one.
    const unsubMap = this.host.subscribe?.(() => void this.reload());
    if (unsubMap) this.own(unsubMap);

    const c = this.canvas;
    if (flags.touch) {
      c.addEventListener('pointerdown', this.onTouchDown);
      c.addEventListener('pointermove', this.onTouchMove);
      c.addEventListener('pointerup', this.onTouchEnd);
      c.addEventListener('pointercancel', this.onTouchEnd);
      c.addEventListener('lostpointercapture', this.onTouchEnd);
      // Holding a finger opens no browser menu.
      c.addEventListener('contextmenu', (e) => e.preventDefault());
    } else {
      // A finger still pans and pinches (a touch screen on a desktop): its pointers take the touch path.
      c.addEventListener('pointerdown', (e) => (e.pointerType === 'touch' ? this.onTouchDown(e) : this.onPointerDown(e)));
      c.addEventListener('pointermove', (e) => (this.touches.has(e.pointerId) ? this.onTouchMove(e) : this.onPointerMove(e)));
      const end = (e: PointerEvent): void => (this.touches.has(e.pointerId) ? this.onTouchEnd(e) : this.onPointerEnd(e));
      c.addEventListener('pointerup', end);
      c.addEventListener('pointercancel', end);
      c.addEventListener('lostpointercapture', end);
      // Holding a finger opens no browser menu.
      c.addEventListener('contextmenu', (e) => this.touchPressed && e.preventDefault());
    }
    // (The grip over the canvas's top row is the pane's child: its press comes by here.)
    this.own(gripPress(this.el, (e) => !this.lens && this.onGrip(e), (x, y) => this.pressed(x, y), (e) => (e.pointerType === 'touch' ? TOUCH_TAP_PX : TAP_PX)));
    // The canvas never takes the focus from the input line.
    c.addEventListener('mousedown', (e) => e.preventDefault());
    c.addEventListener('wheel', this.onWheel, { passive: false });
    this.own(() => {
      c.removeEventListener('wheel', this.onWheel);
      this.watchDpr(false);
    });
  }

  /**
   * Sets or clears the phone's map lens (ADR 0136 §4; see the file header).
   * The tileset and the background follow at once, also in a running worker.
   */
  setLens(lens: MapLens | null): void {
    if (lens?.tileset === this.lens?.tileset && lens?.background === this.lens?.background && (lens === null) === (this.lens === null)) return;
    this.lens = lens;
    if (lens === null) this.lensZoom = null;
    this.box.close();
    this.syncHome();
    this.client?.plates(this.plated);
    this.ctx.mapFollow?.changed();
    this.content.toggleAttribute('data-map-lens', lens !== null);
    this.applyBackground(true);
    if (this.host.assets.kind === 'base') this.syncTileset();
  }

  /** The lens's zoom (the worker's absolute `zoom`); kept for a worker that starts later. Only with a lens. */
  zoomTo(zoom: number): void {
    if (this.lens === null) return;
    this.lensZoom = zoom;
    this.client?.zoomTo(zoom);
  }

  /** A pane moved or resized by the layout takes the room's box with it; hidden, it closes it. */
  override place(p: Parameters<PaneShell['place']>[0], cell: Parameters<PaneShell['place']>[1]): void {
    const r = p?.rect;
    const key = r ? `${r.x},${r.y},${r.w},${r.h}|${cell.w}x${cell.h}` : '';
    const moved = key !== this.placeKey;
    if (moved) {
      this.placeKey = key;
      if (p) this.relay();
      else this.box.close();
    }
    this.boxPx = p ? { w: p.rect.w * cell.w, h: p.rect.h * cell.h } : null;
    super.place(p, cell);
    this.fitFrame();
    this.canvasAt = null;
    if (!moved) return;
    this.spots = null;
    this.mates.laid();
  }

  /**
   * Framed, the map fills the frame up to its rim on every side (owner
   * feedback 17, ADR 0091 "Frames"), not only the content cells: the frame
   * ring is wider than the rim. Every edge is on a whole device pixel (the
   * band's inner edge). It is clipped around the hood, which hangs into it
   * and holds the title (ADR 0123). Unframed: the content cells, as
   * PaneShell placed them.
   */
  private fitFrame(): void {
    const g = this.frameLine, b = this.boxPx;
    const cs = this.content.style;
    if (!g || !b) {
      cs.clipPath = '';
      return;
    }
    cs.left = `${g.l + g.t}px`;
    cs.top = `${g.top + g.t}px`;
    cs.width = `${b.w - g.l - g.r - 2 * g.t}px`;
    cs.height = `${b.h - g.top - g.b - 2 * g.t}px`;
    const hole = this.frameHole(-g.t, -g.t);
    cs.clipPath = hole ? `path("${hole}")` : '';
    this.sync();
  }

  override dispose(): void {
    this.box.dispose();
    this.leapt();
    this.mates.dispose();
    this.loading.dispose();
    this.unmarks?.();
    this.unmarks = null;
    this.forward(false);
    this.tokens?.dispose();
    this.tokens = null;
    super.dispose();
    this.client?.dispose();
    this.client = null;
  }

  /** Starts or stops forwarding game events to the worker. */
  private forward(on: boolean): void {
    if (on === (this.unforward !== null)) return;
    if (!on) {
      this.unforward!();
      this.unforward = null;
      this.forwarder?.stop();
      return;
    }
    const f = this.forwarder;
    if (!f) return;
    const bus = this.ctx.bus;
    const offs = [bus.on('gmcp', f.onGmcp), bus.on('cmd.sent', f.onCmd), bus.on('text.line', f.onLine), bus.on('conn.state', f.onConn)];
    this.unforward = () => {
      for (const off of offs) off();
    };
    f.resync();
    // The group as it is: what `Group.*` said while the worker heard nothing (its map loading, the pane off).
    if (!this.ctx.player) f.onGmcp({ pkg: 'Group.Set', data: this.ctx.game.groupTable.told() });
    // Phone: what happened before the map ran (Char.StatusVars first, then
    // the room, located as a LOOK).
    for (const k of ['char.statusvars', 'room.info']) {
      const m = this.lastState.get(k);
      if (m) f.onGmcp(m);
    }
  }

  /**
   * Forwarding follows "shown and loaded". A hidden pane costs nothing per
   * line (ADR 0136 §4: the lens off, or without room); shown again, a
   * phone's last room is replayed and it finds the player.
   */
  private syncForward(): void {
    const on = this.visible && this.loaded && this.client !== null;
    this.forward(on);
    this.tokens?.setActive(on);
    this.ctx.mapFollow?.changed();
  }

  private win(): (Window & typeof globalThis) | null {
    return (this.ctx.doc.defaultView as (Window & typeof globalThis) | null) ?? null;
  }

  private dpr(): number {
    const d = this.win()?.devicePixelRatio;
    return typeof d === 'number' && d > 0 ? d : 1;
  }

  /** Canvas size in CSS px (the content area; framed: inside the frame line, see `fitFrame`). */
  private cssSize(): { w: number; h: number } {
    const g = this.frameLine, b = this.boxPx;
    if (g && b && this.cols > 0) {
      const px = (v: number): number => Math.round(v * 1e4) / 1e4;
      return { w: px(Math.max(0, b.w - g.l - g.r - 2 * g.t)), h: px(Math.max(0, b.h - g.top - g.b - 2 * g.t)) };
    }
    const cell = this.ctx.cells.get();
    return { w: Math.round(this.cols * cell.w), h: Math.round(this.rows * cell.h) };
  }

  /** Follows visibility and size: starts the client when first shown, forwards resizes. */
  private sync(): void {
    const { w, h } = this.cssSize();
    const shown = this.visible && w > 0 && h > 0;
    if (!shown) {
      if (this.sizeKey !== 'hidden') {
        this.sizeKey = 'hidden';
        this.box.close();
        this.client?.visible(false);
        this.watchDpr(false);
        this.forward(false);
        this.tokens?.setActive(false);
        this.ctx.mapFollow?.changed();
      }
      return;
    }
    const dpr = this.dpr();
    const key = `${w}x${h}@${dpr}`;
    if (key === this.sizeKey) return;
    const wasHidden = this.sizeKey === 'hidden' || this.sizeKey === '';
    this.sizeKey = key;
    this.spots = this.canvasAt = null;
    this.watchDpr(true);
    this.relay();
    this.syncHome();
    if (this.client) {
      if (wasHidden) this.client.visible(true);
      this.client.resize(w, h, dpr);
      this.syncForward();
    } else {
      void this.start();
    }
  }

  /** Re-syncs when devicePixelRatio changes (browser zoom, moving to another screen). */
  private watchDpr(on: boolean): void {
    this.dprQuery?.removeEventListener('change', this.onDprChange);
    this.dprQuery = null;
    const win = this.win();
    if (!on || typeof win?.matchMedia !== 'function') return;
    this.dprQuery = win.matchMedia(`(resolution: ${this.dpr()}dppx)`);
    this.dprQuery.addEventListener('change', this.onDprChange);
  }

  private readonly onDprChange = (): void => this.sync();

  private async start(): Promise<void> {
    if (this.client || this.starting || this.failed) return;
    const why = mapUnsupported(this.win());
    if (why) {
      this.fail('unsupported', `${why}.${NOTICE_SUFFIX}`);
      return;
    }
    this.starting = true;
    this.content.dataset.mapState = 'starting';
    this.loading.begin('load');
    try {
      const [{ MapClient, MapEventForwarder }, feed] = await Promise.all([
        import('../map/client'),
        this.ctx.looks && !IN_REPLAY ? import('../map/tokens-feed') : Promise.resolve(null),
      ]);
      const { w, h } = this.cssSize();
      this.client = await MapClient.create({
        canvas: this.canvas,
        width: w,
        height: h,
        dpr: this.dpr(),
        assets: this.assets(),
        background: this.background(),
        transparent: this.transparent(),
        onMessage: this.onWorker,
      });
      if (this.lensZoom !== null) this.client.zoomTo(this.lensZoom);
      this.watchCalm();
      if (this.plated) this.client.plates(true);
      this.client.npcs(this.ctx.settings.get().mapper.npcMode);
      const looks = this.ctx.looks;
      if (feed && looks) {
        this.tokens = new feed.TokenFeed({
          game: this.ctx.game,
          looks,
          settings: this.ctx.settings,
          doc: this.ctx.doc,
          light: () => isLight(this.background()),
          requestFrame: (cb) => this.ctx.requestFrame(cb),
          send: (st) => {
            this.content.dataset.mapSelfLook = feed.tokenKeyOf(st.self.look);
            this.client?.tokens(st);
          },
          answer: (key, a) => this.client?.tokenImage(key, a),
          // Own images (part D, ADR 0172): their bytes, sent once (the worker keeps the decoded picture).
          ownBytes: async (id) => looks.images?.bytes(id) ?? null,
        });
      }
      this.forwarder = new MapEventForwarder((events) => this.client?.events(events));
      const notes = this.ctx.mapNotes;
      if (notes) this.forwarder.stampRooms = () => notes.wanted();
      if (!this.visible) this.client.visible(false);
      this.sync();
      if (this.persistIds) this.client.persistIds(true);
      this.loadSource(await this.host.source());
    } catch (err) {
      this.fail('error', `The map could not start: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      this.starting = false;
    }
  }

  /**
   * The colour the map draws on (ADR 0085): the setting, or for
   * Transparent the pane's own background (its tint, else the terminal's).
   */
  private background(): string {
    if (this.lens) return this.lens.background;
    const s = this.ctx.settings.get();
    // Docked: the dock's look (ADR 0178).
    const p = paneLook(s, 'map', this.docked);
    return mapBgEffective(s.mapper.background, paneContentBg(p.color, s.appearance.bg, p.glass));
  }

  /** Whether the map leaves its empty space clear (Transparent, ADR 0085 Transparent addendum 2). */
  private transparent(): boolean {
    if (this.lens) return false;
    return this.ctx.settings.get().mapper.background === MAP_BG_TRANSPARENT;
  }

  /** The background on the pane (CSS) and, with `send` and a change, to a running worker (ADR 0085). */
  private applyBackground(send = false): void {
    const bg = this.background();
    const clear = this.transparent();
    const ds = this.content.dataset;
    if (ds.mapBg === bg && (ds.mapTransparent !== undefined) === clear) return;
    this.content.style.setProperty('--map-bg', clear ? 'transparent' : bg);
    ds.mapBg = bg;
    if (clear) ds.mapTransparent = '';
    else delete ds.mapTransparent;
    if (send) this.client?.background(bg, clear);
  }

  /** The set the Mapper option draws now (null: the default pixmaps). */
  private tileset(): Tileset | null {
    const month = mumeMonth(this.ctx.game.clock.state.epoch, this.ctx.now());
    return resolveTileset(this.lens?.tileset ?? this.ctx.settings.get().mapper.tileset, month);
  }

  /** The asset source with the current tileset (ADR 0082). */
  private assets(): AssetSource {
    const a = this.host.assets;
    if (a.kind !== 'base') return a;
    const overlay = tilesetOverlay(this.tileset());
    return overlay ? { ...a, tileset: overlay } : a;
  }

  /**
   * The game clock changed (a sync): the season of an alternating tileset
   * may be another. A computer's pane swaps at once, as ever. The phone's
   * lens swaps `LENS_SEASON_DELAY_MS` later (one timer; see the constant).
   */
  private onClock(): void {
    if (this.lens === null) {
      this.syncTileset();
      return;
    }
    if (this.seasonTimer !== null) return;
    this.seasonTimer = setTimeout(() => {
      this.seasonTimer = null;
      this.syncTileset();
    }, LENS_SEASON_DELAY_MS);
  }

  /** Sends the tileset to a running worker when it changed. */
  private syncTileset(): void {
    const id = this.tileset()?.id ?? 'default';
    if (id === this.content.dataset.mapTileset) return;
    this.content.dataset.mapTileset = id;
    if (!this.client) return;
    this.loading.begin('tiles');
    this.client.assets(this.assets());
  }

  /** Loads the host's current map again (no-op before the worker runs). */
  private async reload(): Promise<void> {
    if (!this.client) return;
    this.loading.begin('load');
    try {
      this.loadSource(await this.host.source());
    } catch (err) {
      this.fail('error', `Map not loaded: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /** Sends `source` to the worker; none: nothing to wait for. */
  private loadSource(source: MapSource | null): void {
    if (!source || !this.client) {
      this.loading.abort();
      return;
    }
    this.loading.source(source.kind === 'url');
    this.client.load(source);
  }

  /** Attaches the mark port once (ADR 0057). */
  private attachMarks(): void {
    const hub = this.ctx.mapMarks;
    if (!hub || this.unmarks) return;
    this.unmarks = hub.attach({
      find: (req, query) => this.client?.find(req, query),
      mark: (id, target, style, ms, focus) => this.client?.mark(id, target, style, ms, focus),
      unmark: (id) => this.client?.unmark(id),
      ask: (req, q) => this.client?.ask(req, q),
      shown: () => this.visible && this.loaded && this.client !== null && this.cols > 0,
    });
  }

  private fail(state: 'unsupported' | 'error', text: string): void {
    this.failed = state === 'unsupported' || this.failed;
    if (!this.client) {
      this.mates.clear();
      this.ctx.mapFollow?.say(null, 'with');
    }
    this.loading.abort();
    this.content.dataset.mapState = state;
    this.notice.textContent = text;
    this.notice.hidden = false;
    this.canvas.hidden = state === 'unsupported';
  }

  private readonly onWorker = (m: WorkerToMain): void => {
    switch (m.t) {
      case 'ready':
        if (this.content.dataset.mapState === 'starting') this.content.dataset.mapState = 'ready';
        return;
      case 'loaded':
        this.content.dataset.mapState = 'loaded';
        this.content.dataset.mapRooms = String(m.info.rooms);
        this.content.dataset.mapLoad = JSON.stringify({ ms: m.info.ms, ...m.info.stages });
        this.notice.hidden = true;
        this.loading.loaded();
        this.loaded = true;
        if (this.lensZoom !== null) this.client?.zoomTo(this.lensZoom);
        this.syncForward();
        this.attachMarks();
        return;
      case 'found':
        this.ctx.mapMarks?.found(m.req, m.rooms, m.total);
        return;
      case 'answer':
        this.ctx.mapMarks?.answered(m.req, m.answer);
        return;
      case 'tokenArt':
        this.tokens?.art(m.key, m.look);
        return;
      case 'tokensDrawn':
        this.content.dataset.mapTokens = `${m.tokens}/${m.plus}/${m.arcs}`;
        this.content.dataset.mapTokenHp = String(m.hp);
        return;
      case 'beacons':
        if (this.plated) this.mates.take(m);
        return;
      case 'company':
        if (this.plated) this.mates.take(m);
        this.ctx.mapFollow?.say(m.led, m.state);
        return;
      case 'box':
      case 'boxAt':
        if (m.t === 'box') this.canvasAt = null;
        this.box.take(m);
        return;
      case 'away':
        this.away = m.on;
        this.syncHome();
        return;
      case 'leap':
        this.leap();
        return;
      case 'roomNotes':
        for (const n of m.notes) {
          const info = this.forwarder?.takeInfo(n.seq);
          if (info) this.ctx.mapNotes?.note(info, n.note);
        }
        return;
      case 'marked':
        if (m.rooms.length > 0) this.liveMarks.add(m.id);
        this.content.dataset.mapMarks = String(this.liveMarks.size);
        this.ctx.mapMarks?.marked(m.id, m.rooms, m.total);
        return;
      case 'markEnded':
        this.liveMarks.delete(m.id);
        this.content.dataset.mapMarks = String(this.liveMarks.size);
        this.ctx.mapMarks?.ended(m.id);
        return;
      case 'status': {
        this.located = m.located;
        const d = this.content.dataset;
        d.mapLocated = m.located ? '1' : '0';
        d.mapRoom = m.room === null ? '' : String(m.room);
        d.mapHow = m.how ?? '';
        return;
      }
      case 'drawn':
        this.content.dataset.mapDrawnMs = String(m.ms);
        this.loading.end('load');
        return;
      case 'tilesDrawn':
        this.loading.end('tiles');
        return;
      case 'progress':
        this.loading.progress(m);
        return;
      case 'restored':
        // The context came back: drop the "context lost" notice.
        if (this.content.dataset.mapState === 'error' && this.loaded) {
          this.content.dataset.mapState = 'loaded';
          this.notice.hidden = true;
        }
        return;
      case 'error':
        if (m.stage === 'init') {
          this.failed = true;
          this.forward(false);
          this.client?.dispose();
          this.client = null;
          this.fail('unsupported', `${m.message}.${NOTICE_SUFFIX}`);
        } else {
          this.fail('error', m.stage === 'load' ? `Map not loaded: ${m.message}` : `Map error: ${m.message}`);
        }
        return;
      default:
        return;
    }
  };

  // ---------------------------------------------------------- pointer

  private local(e: MouseEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    this.touchPressed = false;
    if (e.button !== 0 || !this.client || this.lens) return;
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, far: false };
    this.client.hold();
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic events have no active pointer */
    }
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    if (!d.far) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) <= TAP_PX) return;
      d.far = true;
      this.canvas.dataset.dragging = '';
    }
    this.acc.dx += e.clientX - d.x;
    this.acc.dy += e.clientY - d.y;
    d.x = e.clientX;
    d.y = e.clientY;
    this.scheduleFlush();
  };

  private readonly onPointerEnd = (e: PointerEvent): void => {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    this.drag = null;
    delete this.canvas.dataset.dragging;
    if (e.type === 'pointerup' && !d.far) this.pressed(d.x, d.y);
  };

  /** A press on the map (client px): the box of the room there. */
  private pressed(x: number, y: number): void {
    if (!this.client || !this.loaded || !this.visible || this.lens) return;
    const p = this.inPicture(x, y);
    if (p) this.box.ask(p);
  }

  /** A place of the page in the worker's picture; null: beside it. */
  private inPicture(x: number, y: number): { x: number; y: number } | null {
    const r = this.canvas.getBoundingClientRect();
    if (x < r.left || y < r.top || x >= r.right || y >= r.bottom) return null;
    // (The canvas may be stretched a little: the worker's size is the cell grid's.)
    const { w, h } = this.cssSize();
    return { x: ((x - r.left) * w) / r.width, y: ((y - r.top) * h) / r.height };
  }

  /** On the title grip, where it lies over the canvas. */
  private onGrip(e: PointerEvent): boolean {
    const t = e.target as HTMLElement;
    return t.classList?.contains('wc-pane-grip') === true && this.el.contains(t) && this.inPicture(e.clientX, e.clientY) !== null;
  }

  // ------------------------------------------- the room's box, the way home

  /** The window as it is for the box. */
  private ground(): Ground | null {
    const host = this.el.parentElement;
    if (!host || !this.visible || !this.loaded || this.lens) return null;
    const px = (r: DOMRect): Rect => ({ x: r.left, y: r.top, w: r.width, h: r.height });
    const map = px(this.canvas.getBoundingClientRect());
    if (map.w < 1 || map.h < 1) return null;
    const root = this.ctx.doc.documentElement;
    const [vw, vh] = [root.clientWidth, root.clientHeight];
    const all = px(host.getBoundingClientRect());
    // Not over the line one types in, unless the map lies beside or under it.
    const line = host.querySelector('.wc-input-slot')?.getBoundingClientRect();
    const top = Math.max(0, all.y);
    const foot = line && line.height > 0 && line.top >= map.y + map.h - 1 ? line.top : Math.min(vh, all.y + all.h);
    return {
      map,
      k: map.w / this.cssSize().w,
      free: { x: 0, y: top, w: vw, h: Math.max(0, foot - top) },
      mind: () => {
        const out: [Rect, number][] = [];
        for (const p of host.querySelectorAll<HTMLElement>(':scope > .wc-pane')) if (p !== this.el && !p.hidden) out.push([px(p.getBoundingClientRect()), MINDS[p.dataset.pane ?? ''] ?? 1]);
        const game = host.querySelector('.wc-game');
        if (game) out.push([px(game.getBoundingClientRect()), GAME_MINDS]);
        return out;
      },
    };
  }

  /** The box is placed anew when the panes have been laid out, once a frame. */
  private relay(): void {
    if (!this.box?.open || this.relaid) return;
    this.relaid = true;
    this.ctx.requestFrame(() => {
      this.relaid = false;
      this.box.laid();
    });
  }

  private readonly signs = new Map<string, string>();
  /** MMapper's own picture of a sign; a replay has those its map shows. */
  private signUrl(flag: Flag): string | null {
    const path = signPath(flag);
    const a = this.host.assets;
    if (a.kind === 'base') return `${a.url}${path}`;
    const f = Object.hasOwn(a.files, path) ? a.files[path]! : null;
    if (f === null || typeof f === 'string') return f;
    let url = this.signs.get(path);
    if (url === undefined) {
      url = URL.createObjectURL(f);
      this.signs.set(path, url);
      this.own(() => URL.revokeObjectURL(url!));
    }
    return url;
  }

  private makeHome(): HTMLButtonElement {
    const doc = this.ctx.doc;
    const b = doc.createElement('button');
    b.type = 'button';
    b.tabIndex = -1;
    b.className = 'wc-map-home';
    b.title = 'Back to your character';
    b.setAttribute('aria-label', b.title);
    const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const p = doc.createElementNS('http://www.w3.org/2000/svg', 'path');
    // A sight: a ring, its four marks and the point in it.
    p.setAttribute('d', 'M12 5.500a6.500 6.500 0 1 0 0 13a6.500 6.500 0 1 0 0-13M12 2v5M12 17v5M2 12h5M17 12h5M12 11.900v.2');
    svg.append(p);
    b.append(svg);
    // The keys stay the game's.
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', () => this.client?.guide({ t: 'home' }));
    return b;
  }

  /** Plates point to those outside the picture: not in a lens, not in a saved run. */
  private get plated(): boolean {
    return this.lens === null && !this.ctx.player && !IN_REPLAY;
  }

  private measured(): NonNullable<MapPane['spots']> {
    if (this.spots) return this.spots;
    const b = this.homeEl;
    const s = getComputedStyle(this.content);
    const home = { x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth, h: b.offsetHeight };
    return (this.spots = { home, font: Math.max(11, Math.round(0.8 * (parseFloat(s.fontSize) || 15) * 2) / 2), family: s.fontFamily || 'monospace' });
  }
  /** The canvas in the window, as the panes were last laid out. */
  private canvasRect(): Rect {
    if (this.canvasAt) return this.canvasAt;
    const c = this.canvas.getBoundingClientRect();
    return (this.canvasAt = { x: c.left, y: c.top, w: c.width, h: c.height });
  }

  /** How far the button has given way to the room's box, px up. */
  private homeUp = 0;
  /** The button is there while the view stands elsewhere, over the room's box where that lies on its place. */
  private syncHome(): void {
    const { w, h } = this.cssSize();
    const b = this.homeEl;
    let on = this.away && this.loaded && this.lens === null && w >= HOME_LEAST && h >= HOME_LEAST;
    let up = 0;
    const box = on ? this.box.where : null;
    if (box) {
      const c = this.canvasRect();
      const { home } = this.measured();
      const at = { ...home, x: c.x + home.x, y: c.y + home.y };
      if (covers(box, at) > 0) {
        up = Math.round(at.y - (box.y - 7 - at.h));
        on = at.y - up >= c.y + 6;
      }
    }
    this.homeUp = up;
    b.toggleAttribute('data-on', on);
    if (up > 0) b.style.setProperty('--up', String(up));
    else b.style.removeProperty('--up');
    this.mates?.laid();
  }

  /**
   * Where the plates may stand: clear of the pane's title, its buttons and
   * the grip (the top row; docked they are in the heading), of a floating
   * pane's edges, by which it is resized, of the way home and the room's box.
   */
  private mateGround(): MateGround | null {
    if (!this.plated || !this.visible || !this.loaded) return null;
    const { w, h } = this.cssSize();
    const cell = this.ctx.cells.get();
    const g = this.frameLine;
    const { font, family, home } = this.measured();
    let [left, top, right, foot] = [0, 0, 0, 0];
    if (g) {
      left = Math.max(0, cell.w - g.l - g.t);
      top = Math.max(0, cell.h - g.top - g.t);
      right = Math.max(0, cell.w - g.r - g.t);
      foot = Math.max(0, cell.h - g.b - g.t);
    } else if (!this.docked) top = cell.h;
    // (Its place is kept free also when it is not there, so that nothing jumps when it comes.)
    const taken: Rect[] = w >= HOME_LEAST && h >= HOME_LEAST ? [{ ...home, y: home.y - this.homeUp }] : [];
    const box = this.box.where;
    if (box) {
      const c = this.canvasRect();
      taken.push({ ...box, x: box.x - c.x, y: box.y - c.y });
    }
    return { box: { x: left, y: top, w: w - left - right, h: h - top - foot }, taken, font, family, touch: device().touch };
  }

  /** The next picture is of a place far away: this one fades over into it. */
  private leap(): void {
    this.leapt();
    const from = this.canvas;
    const c = this.ctx.doc.createElement('canvas');
    c.className = 'wc-map-leap';
    c.width = from.width;
    c.height = from.height;
    const g = c.getContext('2d');
    if (!g || c.width === 0 || c.height === 0) return;
    g.drawImage(from, 0, 0);
    from.after(c);
    this.leapEl = c;
    this.leapTimer = setTimeout(() => this.leapt(), OVER_MS + 30);
  }
  private leapt(): void {
    if (this.leapTimer !== null) clearTimeout(this.leapTimer);
    this.leapTimer = null;
    this.leapEl?.remove();
    this.leapEl = null;
  }

  /** Tells the worker whether the player wants nothing to glide, now and when it changes. */
  private watchCalm(): void {
    const q = this.win()?.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!q) return;
    const tell = (): void => {
      this.wantsCalm = q.matches;
      this.client?.guide({ t: 'calm', on: q.matches });
    };
    if (q.matches) tell();
    q.addEventListener?.('change', tell);
    this.own(() => q.removeEventListener?.('change', tell));
  }

  // Touch (ADR 0075 §3.3): one finger pans, two pan and pinch-zoom.

  private readonly onTouchDown = (e: PointerEvent): void => {
    // The lens takes no pan or pinch (ADR 0136 §4).
    this.touchPressed = true;
    if (!this.client || this.lens) return;
    this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    // (A second finger: they pinch.)
    this.tap = this.touches.size === 1 ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
    if (this.tap) this.client.hold();
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic events have no active pointer */
    }
  };

  private readonly onTouchMove = (e: PointerEvent): void => {
    const prev = this.touches.get(e.pointerId);
    if (!prev) return;
    const next = { x: e.clientX, y: e.clientY };
    if (this.tap) {
      if (Math.hypot(next.x - this.tap.x, next.y - this.tap.y) <= TOUCH_TAP_PX) return;
      this.tap = null;
    }
    this.canvas.dataset.dragging = '';
    const [a, b] = [...this.touches.keys()];
    const other = a === e.pointerId ? b : b === e.pointerId ? a : undefined;
    this.touches.set(e.pointerId, next);
    if (other === undefined) {
      // One finger (or a third one): a plain pan, as the mouse.
      if (this.touches.size === 1) {
        this.acc.dx += next.x - prev.x;
        this.acc.dy += next.y - prev.y;
        this.scheduleFlush();
      }
      return;
    }
    const o = this.touches.get(other)!;
    const s = pinchStep(prev, o, next, o);
    this.acc.dx += s.dx;
    this.acc.dy += s.dy;
    if (s.steps !== 0) {
      const r = this.canvas.getBoundingClientRect();
      this.acc.steps += s.steps;
      // Each finger's move arrives on its own: a parallel drag zooms in and
      // out by the same amount; what is left is rounding, not a zoom.
      if (Math.abs(this.acc.steps) < 1e-6) this.acc.steps = 0;
      this.acc.zx = s.mx - r.left;
      this.acc.zy = s.my - r.top;
    }
    this.scheduleFlush();
  };

  private readonly onTouchEnd = (e: PointerEvent): void => {
    if (!this.touches.delete(e.pointerId)) return;
    const { tap } = this;
    this.tap = null;
    if (tap && e.type === 'pointerup') this.pressed(tap.x, tap.y);
    if (this.touches.size === 0) delete this.canvas.dataset.dragging;
  };

  private readonly onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    if (!this.client || this.lens || e.deltaY === 0) return;
    // A notch is 100 px, 3 lines or 1/3 page. A trackpad pinch (Ctrl, small
    // pixel deltas, about -100·ln(scale) in total) uses 40 px so that
    // spreading the fingers to 2× zooms about 1.33×; a Ctrl+mouse notch
    // (≥ 50 px) keeps the plain unit.
    const unit =
      e.deltaMode === 1 ? 3 : e.deltaMode === 2 ? 1 / 3 : e.ctrlKey && Math.abs(e.deltaY) < 50 ? 40 : 100;
    const { x, y } = this.local(e);
    this.acc.steps += -e.deltaY / unit;
    this.acc.zx = x;
    this.acc.zy = y;
    this.scheduleFlush();
  };

  private scheduleFlush(): void {
    if (this.flushScheduled) return;
    this.flushScheduled = true;
    this.ctx.requestFrame(() => {
      this.flushScheduled = false;
      const a = this.acc;
      const c = this.client;
      if (c) {
        if (a.dx !== 0 || a.dy !== 0) c.pan(a.dx, a.dy);
        if (a.steps !== 0) c.zoom(a.steps, a.zx, a.zy);
      }
      this.acc = { dx: 0, dy: 0, steps: 0, zx: 0, zy: 0 };
    });
  }
}
