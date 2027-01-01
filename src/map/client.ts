// Main-thread side of the map (ADR 0020): starts the worker, posts small
// messages and shows the worker's frames on the pane's canvas (ADR 0190).
// Loaded lazily by the Map pane (src/panes/map.ts) the first time it is
// shown, so none of this (nor the worker) is part of the app's cold start.
//
// Main-thread cost: one postMessage per call; map bytes are transferred,
// not copied. Nothing here parses; the only drawing is one `drawImage` per
// frame the worker drew (`frame`: a transferred ImageBitmap, drawn in the
// message handler and closed there, whatever else happens to it).
//
// Game events reach the worker through a MapEventForwarder: its bus
// handlers push a small MapEvent onto an array (cmd.sent: one push; gmcp:
// a case-insensitive package lookup; text.line: one precompiled regex) and
// one postMessage per microtask sends the batch.

import { type BusEvents, gmcpKey } from '../core/types';
import {
  type AssetSource,
  MAP_GMCP_PACKAGES,
  MAP_PROTOCOL_VERSION,
  type MainToWorker,
  type MapAsk,
  type MapEvent,
  type MapGmcpPackage,
  type MapNpcMode,
  type MapSource,
  type MarkFocus,
  type MarkStyle,
  type MarkTarget,
  type RoomQuery,
  type TokenState,
  type WorkerToMain,
} from './protocol';
import type { ToGuide } from './guide';
import type { Rect } from './view';
import { spawnMapWorker } from './spawn-worker';

export interface MapClientOptions {
  canvas: HTMLCanvasElement;
  /** Canvas size in CSS px and devicePixelRatio. */
  width: number;
  height: number;
  dpr: number;
  assets: AssetSource;
  /** The map background, `#rrggbb` (ADR 0085); absent: the default. */
  background?: string;
  /** Transparent (ADR 0085 Transparent addendum 2): `background` is the pane's colour, the empty space is clear. */
  transparent?: boolean;
  onMessage: (m: WorkerToMain) => void;
}

export class MapClient {
  private nextReq = 1;
  private disposed = false;
  /** A frame that could not be drawn was said (once). */
  private warned = false;
  /** The last size sent (`init`, `resize`). */
  private size: { width: number; height: number; dpr: number };

  private constructor(
    private readonly worker: Worker,
    private readonly canvas: HTMLCanvasElement,
    private readonly ctx: CanvasRenderingContext2D,
    o: MapClientOptions,
  ) {
    this.size = { width: o.width, height: o.height, dpr: o.dpr };
    canvas.addEventListener('contextrestored', this.onContextRestored);
  }

  /** Starts the worker; its frames are drawn on the canvas. Throws where the canvas has no 2D context. */
  static async create(o: MapClientOptions): Promise<MapClient> {
    // A 2D canvas the worker's frames are copied to, not a placeholder of
    // the worker's canvas: with that one in the page Firefox shows new game
    // text a frame later (ADR 0190).
    const ctx = o.canvas.getContext('2d');
    if (!ctx) throw new Error('the canvas has no 2D context');
    const worker = await spawnMapWorker();
    const client = new MapClient(worker, o.canvas, ctx, o);
    worker.addEventListener('message', (e: MessageEvent<WorkerToMain>) => {
      const m = e.data;
      if (m.t === 'frame') client.show(m.bitmap);
      else if (!client.disposed) o.onMessage(m);
    });
    worker.addEventListener('error', (e: ErrorEvent) => {
      if (!client.disposed) o.onMessage({ t: 'error', stage: 'init', message: e.message || 'map worker failed to start' });
    });
    client.post({
      t: 'init',
      protocol: MAP_PROTOCOL_VERSION,
      width: o.width,
      height: o.height,
      dpr: o.dpr,
      assets: o.assets,
      ...(o.background ? { background: o.background } : {}),
      ...(o.transparent ? { transparent: true } : {}),
    });
    return client;
  }

  /**
   * Draws a frame of the worker's canvas and closes it. The canvas takes
   * the frame's size (device px; CSS stretches it over the pane), so after
   * a resize the old picture stays until the first frame of the new size.
   */
  private show(bitmap: ImageBitmap): void {
    try {
      if (this.disposed) return;
      const c = this.canvas;
      // A new size clears the canvas; else the old frame must not show through a transparent map (ADR 0085).
      if (c.width !== bitmap.width || c.height !== bitmap.height) {
        c.width = bitmap.width;
        c.height = bitmap.height;
      } else this.ctx.clearRect(0, 0, c.width, c.height);
      this.ctx.drawImage(bitmap, 0, 0);
    } catch (e) {
      // Said once, not every frame (as the weather's page frames); the frame is closed either way.
      if (!this.warned) {
        this.warned = true;
        console.warn('map: a frame could not be shown:', e);
      }
    } finally {
      bitmap.close();
    }
  }

  /** The page canvas lost its picture with its context: the worker draws again. */
  private readonly onContextRestored = (): void => {
    const s = this.size;
    this.post({ t: 'resize', width: s.width, height: s.height, dpr: s.dpr });
  };

  private post(m: MainToWorker, transfer: Transferable[] = []): void {
    if (!this.disposed) this.worker.postMessage(m, transfer);
  }

  /** Loads a map; returns the request id echoed by `loaded` / `error`. */
  load(source: MapSource): number {
    const req = this.nextReq++;
    this.post({ t: 'load', req, source }, source.kind === 'bytes' ? [source.bytes] : []);
    return req;
  }

  /** A new asset source (a tileset change, ADR 0082): the tiles are swapped live. */
  assets(assets: AssetSource): void {
    this.post({ t: 'assets', assets });
  }

  /** A new map background, `#rrggbb` (ADR 0085); `transparent`: the pane's colour, the empty space clear. */
  background(color: string, transparent = false): void {
    this.post(transparent ? { t: 'background', color, transparent } : { t: 'background', color });
  }

  /** Which grouped NPCs are drawn (`mapper.npcMode`, stage 80 part G). */
  npcs(mode: MapNpcMode): void {
    this.post({ t: 'npcs', mode });
  }

  resize(width: number, height: number, dpr: number, free?: Rect): void {
    this.size = { width, height, dpr };
    this.post({ t: 'resize', width, height, dpr, ...(free ? { free } : {}) });
  }

  pan(dx: number, dy: number): void {
    this.post({ t: 'pan', dx, dy });
  }

  zoom(steps: number, x: number, y: number): void {
    this.post({ t: 'zoom', steps, x, y });
  }

  /** An absolute zoom around the canvas centre (the phone's map lens, ADR 0136 §4). */
  zoomTo(zoom: number): void {
    this.post({ t: 'zoomTo', zoom });
  }

  /** Follows the player (re-centres on every move) or not (ADR 0160). */
  follow(on: boolean): void {
    this.post({ t: 'follow', on });
  }

  visible(visible: boolean): void {
    this.post({ t: 'visible', visible });
  }

  /** Forwards a batch of game events (see MapEventForwarder). */
  events(events: MapEvent[]): void {
    if (events.length > 0) this.post({ t: 'events', events });
  }

  /** Script marks (ADR 0057). */
  find(req: number, query: RoomQuery): void {
    this.post({ t: 'find', req, query });
  }

  mark(id: number, target: MarkTarget, style: MarkStyle, ms: number, focus: MarkFocus): void {
    this.post({ t: 'mark', id, target, style, ms, focus });
  }

  /** Map search, paths and room details (ADR 0077 §B); answered by `answer`. */
  ask(req: number, ask: MapAsk): void {
    this.post({ t: 'ask', req, ask });
  }

  unmark(id: number): void {
    this.post({ t: 'unmark', id });
  }

  /** What is asked of the guide beside the core (guide.ts): the room's box, the way home, whom it follows, the search. */
  guide(m: ToGuide): void {
    this.post(m);
  }

  /** The page has plates for who is outside the picture, and the worker draws no arrows to them. */
  plates(on: boolean): void {
    this.post({ t: 'plates', on });
  }

  /** The hand is on the map. */
  hold(): void {
    this.post({ t: 'hold' });
  }

  /** The tokens (stage 80, ADR 0171): sent by the TokenFeed only when they changed. */
  tokens(st: TokenState): void {
    this.post({ t: 'tokens', ...st });
  }

  /** The answer to a `tokenArt`: a bitmap or bytes (transferred), or failed. */
  tokenImage(key: string, a: { bitmap?: ImageBitmap; bytes?: ArrayBuffer; failed?: boolean }): void {
    const transfer: Transferable[] = [];
    if (a.bitmap) transfer.push(a.bitmap);
    if (a.bytes) transfer.push(a.bytes);
    this.post({ t: 'tokenImage', key, ...a }, transfer);
  }

  /** The answer to a `signArt`: transferred; null: it cannot be had. */
  signImage(name: string, bitmap: ImageBitmap | null): void {
    if (bitmap) this.post({ t: 'signImage', name, bitmap }, [bitmap]);
    else this.post({ t: 'signImage', name });
  }

  /** Lets the worker keep learned server ids in IndexedDB (the app's own pane only). */
  persistIds(on: boolean): void {
    this.post({ t: 'persistIds', on });
  }

  dispose(): void {
    this.disposed = true;
    this.canvas.removeEventListener('contextrestored', this.onContextRestored);
    // The worker's canvas and context go with the worker.
    this.worker.terminate();
  }
}

// ------------------------------------------------------------ forwarding

/**
 * MMapper's move-failure and death lines (parser/AbstractParser-Actions.cpp,
 * MMapper 26.06.0): its starts-with, ends-with and regex actions folded
 * into one anchored expression. Group 1 is set for "You are dead!" only.
 */
export const MOVE_FAILURE_RE =
  /^(?:(You are dead!)|You failed to climb|You need to swim to go there\.|You cannot ride there\.|You are too exhausted\.|You are too exhausted to ride\.|Your mount refuses to follow your orders!|You failed swimming there\.|You can't go into deep water!|You cannot ride into deep water!|You unsuccessfully try to break through the ice\.|Your boat cannot enter this place\.|Alas, you cannot go that way\.\.\.|No way! You are fighting for your life!|Nah\.\.\. You feel too relaxed to do that\.|Maybe you should get on your feet first\?|In your dreams, or what\?|If you still want to try, you must|ZBLAM! .+ doesn't want you riding (?:him|her|it) anymore\.$|.*(?:seems? to be closed|is too steep, you need to climb to go there|is too exhausted)\.$)/;

// `moveFailure` splits MOVE_FAILURE_RE so that most lines cost a character
// test: the anchored starts, tried only for their first letters, and the
// `.*…$` ends as `endsWith` checks (the full regex confirms a hit).
const MOVE_FAILURE_START_RE =
  /^(?:(You are dead!)|You failed to climb|You need to swim to go there\.|You cannot ride there\.|You are too exhausted\.|You are too exhausted to ride\.|Your mount refuses to follow your orders!|You failed swimming there\.|You can't go into deep water!|You cannot ride into deep water!|You unsuccessfully try to break through the ice\.|Your boat cannot enter this place\.|Alas, you cannot go that way\.\.\.|No way! You are fighting for your life!|Nah\.\.\. You feel too relaxed to do that\.|Maybe you should get on your feet first\?|In your dreams, or what\?|If you still want to try, you must|ZBLAM! .+ doesn't want you riding (?:him|her|it) anymore\.$)/;
/** First letters of the MOVE_FAILURE_START_RE alternatives. */
const MOVE_FAILURE_FIRST = new Set(Array.from('YANMIZ', (c) => c.charCodeAt(0)));
const MOVE_FAILURE_ENDS = ['seems to be closed.', 'seem to be closed.', 'is too steep, you need to climb to go there.', 'is too exhausted.'];
const MOVE_FAILURE_END_RE = /^.*(?:seems? to be closed|is too steep, you need to climb to go there|is too exhausted)\.$/;

/** Whether `text` is a move failure (`fail`), the death line (`dead`), or neither: as MOVE_FAILURE_RE. */
export function moveFailure(text: string): 'fail' | 'dead' | null {
  if (MOVE_FAILURE_FIRST.has(text.charCodeAt(0))) {
    const m = MOVE_FAILURE_START_RE.exec(text);
    if (m !== null) return m[1] === undefined ? 'fail' : 'dead';
  }
  if (text.charCodeAt(text.length - 1) !== 46) return null; // '.'
  for (const end of MOVE_FAILURE_ENDS) {
    if (text.endsWith(end)) return MOVE_FAILURE_END_RE.test(text) ? 'fail' : null;
  }
  return null;
}

/** Lower-case package name → the MAP_GMCP_PACKAGES spelling. */
const MAP_PKG = new Map<string, MapGmcpPackage>(MAP_GMCP_PACKAGES.map((p) => [p.toLowerCase(), p]));

/**
 * Collects game events for the map worker. Subscribe its handlers to the
 * bus (`onGmcp`, `onCmd`, `onLine`, `onConn`); the batch goes out once per
 * microtask through `sink`. `stop()` drops what is pending.
 */
export class MapEventForwarder {
  private buf: MapEvent[] = [];
  private scheduled = false;
  /**
   * Room notes (ADR 0077): when this returns true, a Room.Info is sent
   * with a `seq` and its bus payload is kept until `takeInfo(seq)`.
   */
  stampRooms: () => boolean = () => false;
  private seq = 0;
  private readonly infos = new Map<number, BusEvents['gmcp']>();

  constructor(
    private readonly sink: (events: MapEvent[]) => void,
    private readonly schedule: (cb: () => void) => void = (cb) => queueMicrotask(cb),
  ) {}

  private readonly flush = (): void => {
    this.scheduled = false;
    const b = this.buf;
    if (b.length === 0) return;
    this.buf = [];
    this.sink(b);
  };

  private push(ev: MapEvent): void {
    this.buf.push(ev);
    if (!this.scheduled) {
      this.scheduled = true;
      this.schedule(this.flush);
    }
  }

  /** Forwarding (re)starts: the worker drops its stale prespam queue. */
  resync(): void {
    this.push({ k: 'resync' });
  }

  /** Drops what has not been sent yet. */
  stop(): void {
    this.buf = [];
    this.infos.clear();
  }

  /** The Room.Info sent with `seq` (and forgets it and every older one). */
  takeInfo(seq: number): BusEvents['gmcp'] | undefined {
    const m = this.infos.get(seq);
    for (const k of this.infos.keys()) {
      if (k > seq) break;
      this.infos.delete(k);
    }
    return m;
  }

  readonly onCmd = (c: BusEvents['cmd.sent']): void => {
    if (!c.secret) this.push({ k: 'cmd', text: c.text });
  };

  readonly onGmcp = (m: BusEvents['gmcp']): void => {
    const pkg = MAP_PKG.get(gmcpKey(m));
    if (pkg === undefined) return;
    if (pkg === 'Room.Info' && this.stampRooms()) {
      const seq = ++this.seq;
      this.infos.set(seq, m);
      // Answers come back in order; a few stay unanswered at most (a map load).
      if (this.infos.size > 32) this.infos.delete(this.infos.keys().next().value!);
      this.push({ k: 'gmcp', pkg, data: m.data, seq });
      return;
    }
    this.push({ k: 'gmcp', pkg, data: m.data });
  };

  readonly onLine = (l: BusEvents['text.line']): void => {
    const kind = moveFailure(l.text);
    if (kind !== null) this.push({ k: 'fail', kind });
  };

  readonly onConn = (s: BusEvents['conn.state']): void => {
    this.push(s.replay ? { k: 'conn', state: s.state, replay: true } : { k: 'conn', state: s.state });
  };
}
