// Pane context (ADR 0016 "Pane context"): everything a side pane may use,
// handed to each `PANE_FACTORIES[id](ctx)` by the cockpit. App builds the
// real one; `createPaneContext({ doc })` fills test defaults.
//
// Rules for panes:
// - Subscribe to the bus / settings in the constructor, unsubscribe in
//   `dispose()` (PaneShell keeps a list: `this.own(unsubscribe)`).
// - GMCP handlers only update model state and call `markDirty()`; the pane
//   renders once in the next frame (`requestFrame`), never per message.
// - `openDb()` is lazy and shared: the first call opens the `webcockpit`
//   current space's database (ADR 0150), later calls get the same
//   connection (reopened if it closed).
//   It rejects when IndexedDB is unavailable; the pane then works in memory.

import { Bus } from '../core/bus';
import { openDeviceDb, openWebcockpitDb } from '../core/db';
import type { ConnState, Sender } from '../core/types';
import { GameState } from '../gmcp/state';
import type { MapFollow } from '../map/following';
import type { MapSearchDoor } from '../map/search-door';
import type { MapMarkHub } from '../map/marks';
import type { MapNotesPort } from '../map/notes';
import type { MapPaneHost } from '../map/protocol';
import { SettingsStore } from '../settings';
import type { LooksStore } from '../looks/store';

/** Whose look the picker opens for (stage 80 §5): a character name, and whether it is the one being played. */
export interface LookTarget {
  name: string;
  self: boolean;
}

/** The cell size source (src/theme/cells.ts `CellMetrics` fits). `px`: the font size that gives the cell (absent from a test's plain source). */
export interface CellSource {
  get(): { w: number; h: number; px?: number };
  subscribe(fn: (c: { w: number; h: number }) => void): () => void;
}

/**
 * The Statistics pane's view (ADR 0109), drawn by the chrome chunk into the
 * pane's content element. `resize(cols, rows)` follows the content size;
 * 0 × 0 while the pane is hidden (the view stops its work then).
 */
/** The character as the Statistics pane shows it (from `Char.*`, ADR 0134). */
export interface StatsChar {
  name: string | null;
  level: number | null;
  /** XP to the next level, or null when unknown (or at the top level). */
  tnl: number | null;
}

export interface StatsPaneView {
  resize(cols: number, rows: number): void;
  /** The character (header before a run, the TNL tile). */
  setChar?(c: StatsChar): void;
  dispose(): void;
}

/** Mounts the Statistics view into `host` (the shell loads the chrome chunk first). */
export type StatsViewMount = (host: HTMLElement) => Promise<StatsPaneView>;

export interface PaneContext {
  readonly doc: Document;
  /** The app bus: `gmcp`, `conn.state`, `text.line`, `ui.message` … */
  readonly bus: Bus;
  /** The live settings (pane colours, `group`, `comm` options). */
  readonly settings: SettingsStore;
  /** Cell size in px (`--cell-w` / `--cell-h`). */
  readonly cells: CellSource;
  /** Frame scheduler for pane renders (requestAnimationFrame in the app). */
  readonly requestFrame: (cb: () => void) => void;
  /** Sends commands and GMCP to the game (dropped when not connected). */
  readonly sender: Sender;
  /** The connection state now (panes follow later changes on the bus). */
  readonly connState: () => ConnState;
  /** Lazy, shared IndexedDB connection (see the file header). */
  readonly openDb: () => Promise<IDBDatabase>;
  /** Wall clock in ms (`Date.now`); injectable for tests. */
  readonly now: () => number;
  /** `localStorage`, or null when unavailable (clock state, Inv §2.5). */
  readonly localStorage: Storage | null;
  /** `sessionStorage`, or null when unavailable (UI message ring). */
  readonly sessionStorage: Storage | null;
  /**
   * Character, group and clock models fed from the bus (src/gmcp/state.ts,
   * P1). Shared with the input-line clock strip.
   */
  readonly game: GameState;
  /**
   * What the Map pane shows (ADR 0020). Absent: the bundled map
   * (`defaultMapHost` in src/panes/map.ts).
   */
  readonly map?: MapPaneHost;
  /** Script map marks (ADR 0057): the Map pane attaches to it once its map is loaded. */
  readonly mapMarks?: MapMarkHub;
  /** Whom the map follows (stage 109 session 4): the Map pane has it, the Group pane's names ask for it. A phone's opens the large map (ADR 0221). Absent (a saved run, tests): names are not pressed. */
  readonly mapFollow?: MapFollow;
  /** `#map …` and Ctrl+F of the search on the map (ADR 0219). On a phone the large map has it (ADR 0221). Absent (a saved run, tests): the map has no search. */
  readonly mapSearch?: MapSearchDoor;
  /** The player's own notes and pins on rooms (ADR 0220), read from `openDb`. Absent (a saved run, tests): none. */
  readonly ownNotes?: boolean;
  /** Room notes in the game window (ADR 0077): the Map pane hands the worker's notes to it. */
  readonly mapNotes?: MapNotesPort;
  /**
   * A log player's pane (ADR 0021): read-only, nothing that would change
   * game or profile state (the Timers corner `+` and charm `×` are gone).
   */
  readonly player?: boolean;
  /** Gives the keys back to the game's input line (a pane field's Esc). */
  readonly focusGame?: () => void;
  /**
   * The Statistics pane's view (ADR 0109), mounted on its first show.
   * Absent (the log player, the phone, tests): the pane stays empty.
   */
  readonly statsView?: StatsViewMount;
  /**
   * A Stats or Lore view is open (stage 77): the hidden poll keeps
   * `game.info` fresh until the returned function is called. Absent: no
   * poll (the log player, tests).
   */
  readonly openInfo?: () => () => void;
  /**
   * A pane may send a command the player clicked: in the game, and MUME
   * reads no input of its own (ADR 0166 points 35, 36). Absent: no pane
   * does (the log player, tests).
   */
  readonly canCommand?: () => boolean;
  /**
   * The chosen looks (stage 80, ADR 0169), in the current space. Absent
   * (the log player, the replay bundle, tests): no looks are drawn, only
   * the automatic drawings.
   */
  readonly looks?: LooksStore;
  /**
   * Opens the look picker for a character (stage 80 §5; the chrome chunk's
   * dialog). Absent (the log player, the phone until its page, tests): the
   * portrait has no click.
   */
  readonly openLook?: (who: LookTarget) => void;
}

/** A sender that drops everything (tests, a cockpit without a session). */
export const NULL_SENDER: Sender = {
  sendCommand: () => {},
  sendGmcp: () => {},
};

/** Default frame scheduler: requestAnimationFrame, or a 0 ms timeout without a DOM. */
export function defaultRequestFrame(cb: () => void): void {
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => cb());
  else setTimeout(cb, 0);
}

/**
 * A lazy, memoised database opener over `factory` (default
 * `globalThis.indexedDB`; null = none, always rejects). A connection that
 * closes (another tab upgrading the database) is reopened on the next call.
 * `device`: the device's database whatever the space (the map, ADR 0150);
 * otherwise the current space's.
 */
export function lazyDb(factory?: IDBFactory | null, o: { device?: boolean } = {}): () => Promise<IDBDatabase> {
  const open = o.device ? openDeviceDb : openWebcockpitDb;
  let p: Promise<IDBDatabase> | null = null;
  return () => {
    if (p) return p;
    const f = factory === undefined ? (globalThis.indexedDB ?? null) : factory;
    if (!f) return Promise.reject(new Error('IndexedDB unavailable'));
    const opened = open(f).then(
      (db) => {
        db.addEventListener('close', () => {
          if (p === opened) p = null;
        });
        const onVersionChange = db.onversionchange;
        db.onversionchange = (ev) => {
          if (p === opened) p = null;
          onVersionChange?.call(db, ev);
        };
        return db;
      },
      (err: unknown) => {
        if (p === opened) p = null;
        throw err;
      },
    );
    p = opened;
    return opened;
  };
}

function storage(name: 'localStorage' | 'sessionStorage'): Storage | null {
  try {
    return globalThis[name] ?? null;
  } catch {
    return null;
  }
}

/**
 * A complete context from a partial one. Defaults: a new Bus, an in-memory
 * settings store, a fixed 8×16 cell, `defaultRequestFrame`, `NULL_SENDER`,
 * state `idle`, no database, `Date.now`, the global storages, and a
 * GameState that is not attached to the bus (clock in memory only; call
 * `ctx.game.attach(ctx.bus)` or feed it with `onGmcp` in a test).
 */
export function createPaneContext(p: Partial<PaneContext> & { doc: Document }): PaneContext {
  const bus = p.bus ?? new Bus();
  const now = p.now ?? Date.now;
  return {
    doc: p.doc,
    bus,
    settings: p.settings ?? new SettingsStore({ factory: null, storage: null, win: null }),
    cells: p.cells ?? { get: () => ({ w: 8, h: 16 }), subscribe: () => () => {} },
    requestFrame: p.requestFrame ?? defaultRequestFrame,
    sender: p.sender ?? NULL_SENDER,
    connState: p.connState ?? (() => 'idle'),
    openDb: p.openDb ?? lazyDb(null),
    now,
    localStorage: p.localStorage === undefined ? storage('localStorage') : p.localStorage,
    sessionStorage: p.sessionStorage === undefined ? storage('sessionStorage') : p.sessionStorage,
    game: p.game ?? new GameState({ now }),
    ...(p.map ? { map: p.map } : {}),
    ...(p.mapMarks ? { mapMarks: p.mapMarks } : {}),
    ...(p.mapFollow ? { mapFollow: p.mapFollow } : {}),
    ...(p.mapSearch ? { mapSearch: p.mapSearch } : {}),
    ...(p.ownNotes ? { ownNotes: true } : {}),
    ...(p.mapNotes ? { mapNotes: p.mapNotes } : {}),
    ...(p.player ? { player: true } : {}),
    ...(p.focusGame ? { focusGame: p.focusGame } : {}),
    ...(p.statsView ? { statsView: p.statsView } : {}),
    ...(p.openInfo ? { openInfo: p.openInfo } : {}),
    ...(p.canCommand ? { canCommand: p.canCommand } : {}),
    ...(p.looks ? { looks: p.looks } : {}),
    ...(p.openLook ? { openLook: p.openLook } : {}),
  };
}
