// Map worker protocol (ADR 0020 "Architecture"): the only messages between
// the main thread (src/map/client.ts) and the map worker
// (src/map/worker/map.worker.ts). Plain structured-clone data; the canvas
// and byte buffers are transferred.
//
// Extending it: add a new member to a union with a new `t` value. Both
// sides ignore a `t` they do not know, so a newer client and an older
// worker (or the reverse) never break each other within one build. Never
// change the meaning of an existing field; add an optional one instead.
//
// Coordinates: every pixel value is in CSS px relative to the canvas'
// top-left corner; the worker multiplies by `dpr` itself.

import type { ConnState } from '../core/types';
import type { MapData } from './model';
import type { MapProgress } from './progress';
import type { WayNow } from './find';
import type { FromGuide, ToGuide } from './guide';
import type { RoomQuery } from './query';
import type { RoomDetails, SearchHit, SearchQuery } from './search';
import type { Scene } from './scene';
import type { Rect } from './view';

export type { RoomQuery } from './query';
export type { RoomDetails, SearchHit, SearchQuery } from './search';

/** Which grouped NPCs the map draws (the settings' `GroupNpcMode`). */
export type MapNpcMode = 'off' | 'labeled' | 'all';

/** Most rooms one mark takes by id (ADR 0077 §B; a query mark keeps QUERY_MAX). */
export const MARK_ROOMS_MAX = 200;

/**
 * A mark's focus (ADR 0057, ADR 0077 §B): `true` fits the view to the
 * player and the marks while the mark blinks; `'move'` fits it once and
 * lets go at the player's first move to another room (the zoom comes back,
 * the view follows the player; the marks stay).
 */
export type MarkFocus = boolean | 'move';

/** A question for the map's data (ADR 0077 §B), answered by `answer`. */
export type MapAsk =
  | { k: 'search'; query: SearchQuery }
  | { k: 'path'; room: number }
  | { k: 'room'; room: number };

/** The answer to a `MapAsk` of the same `k`. */
export type MapAnswer =
  /** `error`: the query failed (a bad regular expression); `results` is then empty. */
  | { k: 'search'; results: SearchHit[]; total: number; here: number | null; error?: string }
  /** null: unknown position, no such room or no path. */
  | { k: 'path'; dirs: string | null; steps: number | null }
  | { k: 'room'; room: RoomDetails | null };

/** How a mark looks (ADR 0057). */
export interface MarkStyle {
  /** 0xRRGGBB. */
  color: number;
  blink: boolean;
  /** Seconds of fade-out at the end. */
  fade: number;
  arrows: boolean;
  label?: string;
  /** Seconds the mark stays, steady and without blinking, after its duration (ADR 0057). */
  linger?: number;
}

/** What a mark marks: rooms by index, or the rooms a query finds. */
export type MarkTarget = { rooms: number[] } | { query: RoomQuery };

/** Bump when a change is not backwards compatible (checked in `init`). 2: the worker draws on its own canvas and posts `frame` (ADR 0190). */
export const MAP_PROTOCOL_VERSION = 2;

// ------------------------------------------------------------ assets

/**
 * Where the worker finds its static assets (tiles, BMFont), by path
 * relative to the asset root: `pixmaps/terrain-field.png`,
 * `fonts/Cantarell18.fnt` …
 *
 * - `base`: fetched from `url + path` (the app: `${BASE_URL}map/`); with
 *   `tileset`, the pixmaps that set has come from its folder (ADR 0082).
 * - `inline`: looked up in `files` (the HTML replay embeds the files it
 *   needs as data URIs or Blobs); a missing path is an error, unless
 *   `fallback` is set: a data URI answered for a missing `pixmaps/` path
 *   (the replay embeds only the tiles its map subset uses; P3).
 *   `streamsAsIs`, `tints`: the exported set's untinted flow marks and
 *   room tints (ADR 0088; the page has no tileset logic).
 */
export type AssetSource =
  | { kind: 'base'; url: string; tileset?: TilesetOverlay }
  | { kind: 'inline'; files: Record<string, string | Blob>; fallback?: string; streamsAsIs?: boolean; tints?: RoomTints };

/** Whether `src` draws its flow marks without the river tint (ADR 0088; the replay carries it inline). */
export function streamsAsIs(src: AssetSource): boolean {
  return src.kind === 'base' ? src.tileset?.streamsAsIs === true : src.streamsAsIs === true;
}

/** The room tints of `src`'s set (ADR 0088 addendum), undefined: MMapper's. */
export function roomTints(src: AssetSource): RoomTints | undefined {
  return src.kind === 'base' ? src.tileset?.tints : src.tints;
}

/**
 * A map tileset over the default pixmaps (ADR 0082): `pixmaps/<f>` is
 * read from `<dir><f>` (relative to the asset root, e.g.
 * `tilesets/gefe-rik/`) when `<f>` is in `files`, else from `pixmaps/`.
 * ADR 0088 (additive): `aliases` reads `pixmaps/<f>` from
 * `<dir><aliases[f]>`, one of the set's own files; `streamsAsIs` draws the
 * flow marks (`stream-*`) without the river tint.
 */
export interface TilesetOverlay {
  dir: string;
  files: readonly string[];
  aliases?: Readonly<Record<string, string>>;
  streamsAsIs?: boolean;
  /** The set's room tints (ADR 0088 addendum). */
  tints?: RoomTints;
}

/**
 * A tileset's own room tints (ADR 0088 addendum), `#rrggbb` multipliers in
 * place of MMapper's dark `#a19494` and no-sundeath `#d4c7c7`.
 */
export interface RoomTints {
  dark: string;
  noSundeath: string;
}

// --------------------------------------------------------------- maps

/**
 * A map to load.
 * - `url`: a `.mm2` file to fetch (the bundled `arda.mm2`). `size`: its
 *   decoded size if known, the progress total when the response has no
 *   usable Content-Length (content-encoded; ADR 0083).
 * - `bytes`: a `.mm2` file in memory (an import, or the subset an HTML
 *   replay embeds; transfer the buffer). `name` is shown in status text.
 * - `data`: an already parsed map (structured clone of `MapData`; e.g. a
 *   subset cut on the main thread by `subsetMap`). Derived indexes are
 *   rebuilt by the worker, so they may be left empty.
 */
export type MapSource =
  | { kind: 'url'; url: string; name?: string; size?: number }
  | { kind: 'bytes'; bytes: ArrayBuffer; name: string }
  | { kind: 'data'; map: MapData; name: string };

/** What the worker reports after a successful load. */
export interface MapInfo {
  name: string;
  rooms: number;
  infomarks: number;
  /** Rooms that have a MUME server id. */
  serverIds: number;
  /** SHA-256 prefix of the file bytes (hex, 32 chars); `''` for `data` sources. */
  hash: string;
  /** Load time in the worker, ms (fetch + inflate + parse + index + mesh build and upload). */
  ms: number;
  /** The load's stages in the worker, ms (P4; `parse` includes the indexes, `meshes` the GPU upload). */
  stages?: { fetch: number; inflate: number; parse: number; hash: number; meshes: number };
}

// ------------------------------------------------------------- events

/** GMCP packages the map uses (ADR 0020); the main thread forwards only these. */
export const MAP_GMCP_PACKAGES = [
  'Room.Info',
  'Event.Moved',
  'Group.Set',
  'Group.Add',
  'Group.Update',
  'Group.Remove',
  'Char.StatusVars',
] as const;
export type MapGmcpPackage = (typeof MAP_GMCP_PACKAGES)[number];

/**
 * Move-failure line kinds (research §6.2): `fail` pops the head of the
 * prespam queue ("Alas, you cannot go that way..." and the others),
 * `dead` clears it ("You are dead!").
 */
export type MoveFailureKind = 'fail' | 'dead';

/** One forwarded game event. */
export type MapEvent =
  /**
   * `seq` (Room.Info only, ADR 0077): set when the main thread wants the
   * room's note; the worker answers with `roomNotes` for it.
   */
  | { k: 'gmcp'; pkg: MapGmcpPackage; data: unknown; seq?: number }
  | { k: 'cmd'; text: string }
  | { k: 'fail'; kind: MoveFailureKind }
  | { k: 'conn'; state: ConnState; replay?: boolean }
  /**
   * Forwarding (re)started after a gap (the pane was hidden): what was
   * queued or pending may be stale, so the worker clears the prespam
   * queue and the pending move. The position stays until the next Room.Info.
   */
  | { k: 'resync' };

// ------------------------------------------------------------- tokens

/**
 * A token's picture (stage 80 §7, ADR 0171), resolved on the main thread
 * (src/looks/resolve.ts): a library token the worker fetches itself, an
 * engraved drawing the main thread bakes when the worker asks
 * (`tokenArt`), an own image (part D: its bytes, sent once), or none (the
 * disc and the ring only: an NPC with no match).
 */
export type TokenLook =
  | { k: 'lib'; id: string }
  | { k: 'drawn'; portrait: string; sex: 'male' | 'female' }
  | { k: 'own'; id: string }
  /** Another player's shared own image (stage 81 part E): the worker fetches its public copy. */
  | { k: 'pub'; id: string }
  | { k: 'none' };

/** The key a picture is kept under in the worker ('' for none). */
export function tokenKey(l: TokenLook): string {
  switch (l.k) {
    case 'lib':
      return `lib:${l.id}`;
    case 'own':
      return `own:${l.id}`;
    case 'pub':
      return `pub:${l.id}`;
    case 'drawn':
      return l.portrait === 'neutral' ? 'drawn:neutral' : `drawn:${l.portrait}:${l.sex}`;
    default:
      return '';
  }
}

/** One character's token: the picture, its fallback when the picture cannot load (`alt`), and the HP fraction (null: unknown). */
export interface TokenFace {
  look: TokenLook;
  alt?: TokenLook;
  hp: number | null;
}

/** A group member's token, by its Group.* id; `color` (0xRRGGBB) is the main thread's hue and wins over the worker's. */
export interface TokenMember extends TokenFace {
  id: number;
  color: number;
}

/** The HP arc's colours (0xRRGGBB) by tone (src/gmcp/vital-tone.ts): Group's bar colours for the side. */
export interface TokenColors {
  ok: number;
  low: number;
  critical: number;
}

/**
 * Everything the worker needs to draw tokens (ADR 0171). Sent only when it
 * changed. `on` false: today's boxes (the colours still apply); `hp`: the
 * HP arc. `lib`: the URL prefix of the library's 128 px pictures
 * (`${BASE_URL}tokens/t/`).
 */
export interface TokenState {
  on: boolean;
  hp: boolean;
  self: TokenFace;
  members: TokenMember[];
  colors: TokenColors;
  lib?: string;
}

// ---------------------------------------------------- main → worker

/** The core's own (worker/core.ts); the guide's come beside them, and no `t` is in both. */
export type ToCore =
  | {
      t: 'init';
      protocol: number;
      /** Canvas size in CSS px, and devicePixelRatio (the worker makes its own canvas of that size, ADR 0190). */
      width: number;
      height: number;
      dpr: number;
      assets: AssetSource;
      /** The map background, `#rrggbb` (ADR 0085); absent: MMapper's `#2e3436`. */
      background?: string;
      /** Transparent (ADR 0085 Transparent addendum 2): the empty space is left clear; `background` is the pane's colour. */
      transparent?: boolean;
    }
  | { t: 'load'; req: number; source: MapSource }
  /** New asset source (a tileset change, ADR 0082): the tiles are reloaded and swapped in; the map, view and marks stay. */
  | { t: 'assets'; assets: AssetSource }
  /** A new map background, `#rrggbb` (Options → Mapper, ADR 0085): drawn from the next frame. */
  | { t: 'background'; color: string; transparent?: boolean }
  /** `free`: what the room's box leaves of the new picture, told with it (a frame between the two might find the room outside and close the box). */
  | { t: 'resize'; width: number; height: number; dpr: number; free?: Rect }
  /** Drag: the grabbed point moved by (dx, dy) CSS px. */
  | { t: 'pan'; dx: number; dy: number }
  /** Wheel: `steps` notches (positive = zoom in) around (x, y) CSS px. */
  | { t: 'zoom'; steps: number; x: number; y: number }
  /**
   * An absolute zoom (the view's `zoom`, clamped to its limits) around the
   * canvas centre: the phone's map lens steps three fixed levels (ADR 0136
   * §4). The relative `zoom` stays the wheel's and the pinch's.
   */
  | { t: 'zoomTo'; zoom: number }
  /**
   * Follow the player (the default) or not (stage 71, the desktop lens of
   * a shared run, ADR 0160): while off, a located Room.Info no longer
   * re-centres the view; turned on, the view centres on the player at once.
   */
  | { t: 'follow'; on: boolean }
  /** A batch of game events, in order. */
  | { t: 'events'; events: MapEvent[] }
  /** The pane was hidden or shown (the worker skips rendering while hidden). */
  | { t: 'visible'; visible: boolean }
  /**
   * Whether the worker keeps the server ids its locator learns in
   * IndexedDB (`mapIds`, keyed by the map hash). The app's own map pane
   * turns it on; the log player and the HTML replay leave it off (default).
   */
  | { t: 'persistIds'; on: boolean }
  /**
   * Development and tests only: draw `scene` (P1 renderer checks without
   * the tracking side), optionally centred on a room index or a
   * position (current layer = its z) and at a zoom.
   */
  /** Rooms matching a query (ADR 0057); answered by `found`. */
  | { t: 'find'; req: number; query: RoomQuery }
  /**
   * Marks rooms for `ms` ms (Infinity: until `unmark`); answered by
   * `marked`, then `markEnded`. `focus`: fit the view (MarkFocus).
   */
  | { t: 'mark'; id: number; target: MarkTarget; style: MarkStyle; ms: number; focus?: MarkFocus }
  | { t: 'unmark'; id: number }
  /** Map search, paths and room details for scripts (ADR 0077 §B); answered by `answer`. */
  | { t: 'ask'; req: number; ask: MapAsk }
  /** The tokens (stage 80, ADR 0171): sent only on change. */
  | ({ t: 'tokens' } & TokenState)
  /**
   * Which grouped NPCs are drawn, tokens or boxes (`mapper.npcMode`, stage
   * 80 part G, ADR 0171 addendum): none, those with a label, or all. Until
   * the first one the worker draws all (the map before the setting).
   */
  | { t: 'npcs'; mode: MapNpcMode }
  /**
   * The page has a plate at the map's edge for each character outside the
   * picture (stage 109 session 4): it is told where they are (`beacons`,
   * company.ts) and the renderer draws no arrow to them. Off until told. A
   * script's marks keep their arrows.
   */
  | { t: 'plates'; on: boolean }
  /** The hand is on the map: a new drag begins (company.ts `held`). */
  | { t: 'hold' }
  /**
   * A picture the worker asked for (`tokenArt`): a baked drawing as a
   * transferred ImageBitmap, an own image's bytes (part D), or `failed`
   * (the worker draws the fallback).
   */
  | { t: 'tokenImage'; key: string; bitmap?: ImageBitmap; bytes?: ArrayBuffer; failed?: boolean }
  /** A sign the worker asked for (`signArt`), baked and transferred; without a bitmap it cannot be had. */
  | { t: 'signImage'; name: string; bitmap?: ImageBitmap }
  | {
      t: 'debugScene';
      scene?: Scene;
      center?: { room: number } | { x: number; y: number; z: number };
      zoom?: number;
    };

/** All that the worker takes. Of the guide's the web asks for the room's box, the way home, `calm` and `company` (ADR 0218), for the search and the way to a room (ADR 0219); `own` is the app's until it is built here. */
export type MainToWorker = ToCore | ToGuide;

// ---------------------------------------------------- worker → main

export type WorkerToMain =
  /** The guide's (guide.ts): the room's box, whether the view stands elsewhere than at the player, who is outside the picture and whom it follows, what a search found, and more that the web does not read yet. */
  | FromGuide
  /** The web's for the guide's `way`: the way to a room as it is now, in the words of its card (guided.ts); `done`: they have come there, `none`: there is no way (any more). */
  | { t: 'wayNow'; way: WayNow | null; done?: boolean; none?: boolean }
  /** The next frame is of a place far away: the picture as it stands fades over into it (`OVER_MS`). */
  | { t: 'leap' }
  /** After `init`: WebGL2 is up (or `error` with stage `init` instead). */
  | { t: 'ready' }
  /**
   * A finished frame of the worker's canvas (ADR 0190), transferred, in
   * device px. The receiver draws it and must `close()` it. Posted before
   * the `drawn` / `tilesDrawn` / `tokensDrawn` that the same frame causes.
   */
  | { t: 'frame'; bitmap: ImageBitmap }
  | { t: 'loaded'; req: number; info: MapInfo }
  /**
   * `init`: no WebGL2 / context lost; `load`: the map could not be loaded
   * (the previous map, if any, stays); `render`: a draw failed.
   */
  | { t: 'error'; stage: 'init' | 'load' | 'render'; req?: number; message: string }
  /** The WebGL context came back after an `error` "context lost" (P4); drawing again. */
  | { t: 'restored' }
  /** Once per load (P4): the first frame drawn with the map, every tile and the font; ms since the load started. */
  | { t: 'drawn'; req: number; ms: number }
  /**
   * Loading progress (stage 24, ADR 0083), at most ~20 per second; phase
   * changes at once. Sent while a load or a tile source is in flight.
   */
  | ({ t: 'progress' } & MapProgress)
  /** After an `assets` change: the first frame drawn with the new tiles. */
  | { t: 'tilesDrawn' }
  /** A `find` answered: the rooms (nearest first, at most `max`) and how many matched. */
  | { t: 'found'; req: number; rooms: number[]; total: number }
  /** A `mark` placed on these rooms (empty: nothing matched; then `markEnded` follows at once). */
  | { t: 'marked'; id: number; rooms: number[]; total: number }
  /**
   * Room notes (ADR 0077): one entry per Room.Info forwarded with a `seq`,
   * in order; `note` is the located room's map note, '' when the room was
   * not located or has none; `room` its index, or null. `exits`: what the host's `roomExits` made of
   * the room (the desktop app; the web client has none).
   */
  | { t: 'roomNotes'; notes: { seq: number; note: string; room: number | null; exits?: unknown }[] }
  /** An `ask` answered. */
  | { t: 'answer'; req: number; answer: MapAnswer }
  /**
   * What the last frame drew as tokens (stage 80; tests and debugging):
   * tokens with a picture or a disc, `+n` discs, HP arcs, and the arcs' HP
   * fractions summed in thousandths (`hp`: an arc that moves changes it).
   * Posted when it changed.
   */
  | { t: 'tokensDrawn'; tokens: number; plus: number; arcs: number; hp: number }
  /** The worker needs a picture it cannot get itself (a drawing to bake, an own image): answered by `tokenImage`. */
  | { t: 'tokenArt'; key: string; look: TokenLook }
  /** The worker needs the picture of a sign over the rooms (pins.ts `signSvg`: SVG, which only the page can bake): answered by `signImage`. */
  | { t: 'signArt'; name: string }
  /** A mark ended (its time ran out, `unmark`, or a map load). */
  | { t: 'markEnded'; id: number }
  /** Locator state (P2): the player's room index, or null when unknown. */
  | {
      t: 'status';
      located: boolean;
      room: number | null;
      /** How the last Room.Info was matched (src/map/locate.ts `LocateHow`). */
      how?: 'id' | 'learned' | 'dir' | 'text' | 'none';
    };

// ------------------------------------------------------ pane host

/**
 * What the Map pane loads (src/panes/map.ts). The app passes the current
 * map (an import from IndexedDB, else the bundled arda.mm2; src/map/store.ts),
 * the log player the same, the HTML replay its embedded subset, all through
 * `PaneContext.map` (P3). `source()` is read when the worker starts (it may
 * be async; a `bytes` source must be a fresh buffer each call, since it is
 * transferred); null loads nothing. `subscribe` (optional): the map changed
 * (an import, or back to the bundled map); the pane calls `source()` again
 * and reloads.
 */
export interface MapPaneHost {
  source: () => MapSource | null | Promise<MapSource | null>;
  assets: AssetSource;
  subscribe?: (fn: () => void) => () => void;
  /** Persist learned server ids in IndexedDB (the live app's map only). */
  persistIds?: boolean;
}
