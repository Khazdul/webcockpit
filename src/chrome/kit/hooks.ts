// TUI kit: shared contexts and hooks (services, settings, cell grid).

import { createContext } from 'preact';
import { useContext, useEffect, useLayoutEffect, useState } from 'preact/hooks';
import type { ProfileStore } from '../../profiles';
import type { RunLibrary } from '../../runs/library';
import type { Session } from '../../runs/stitch';
import type { Settings, SettingsStore } from '../../settings';
import type { CellMetrics, CellSize } from '../../theme/cells';
import type { MapStore } from '../../map/store';
import type { ScriptLibrary } from '../../scripts';
import type { NoticeState, Notices } from '../../app/notices';
import type { PlayerHost } from '../../app/player-host';
import type { ScriptPaneInfo } from '../../layout/cockpit';
import type { PaneId } from '../../layout/types';

/**
 * How opening the log player went (`Shell.openPlayer`, the whole-window
 * player of the dev hook and the tests; stage 42f): `error` says why it
 * did not open, in a sentence for the user.
 */
export type PlayerOpenResult = { ok: true } | { ok: false; error: string };

/**
 * How opening a run log for History's box went (`ChromeServices.openRunLog`,
 * stage 45 owner feedback, ADR 0130): the loaded, playing host, which the
 * caller puts in its page (or disposes), or why it did not open.
 */
export type RunLogOpenResult = { ok: true; host: PlayerHost } | { ok: false; error: string };

/** The script panes on screen (ADR 0053). */
export interface ScriptPaneList {
  list(): ScriptPaneInfo[];
  /** Calls `fn` when a pane is added, removed or retitled. */
  subscribe(fn: () => void): () => void;
}

/** Everything the chrome needs from the rest of the app. */
export interface ChromeServices {
  settings: SettingsStore;
  cells: CellMetrics;
  profiles: ProfileStore;
  /** Build version for About (CLIENT_VERSION). */
  version: string;
  /** Build commit for About (CLIENT_COMMIT, ADR 0025). Absent: not shown. */
  commit?: string;
  /** The profile editor saved `name` (the UI pane line, ADR 0016). */
  onProfileSaved?: (name: string) => void;
  /** The run library (History, backups; ADR 0018), opened on first use. */
  runs: () => Promise<RunLibrary>;
  /**
   * Loads `session` into a new run log player host (Back at the top left,
   * times as `h:mm:ss`, Fullscreen in its control box; ADR 0127, 0130) and
   * starts it playing, parked out of sight: the start page stays as it is.
   * Resolves to the host, which the caller moves into its page
   * (`slot.append(host.el)`: History's Run log page, `RunLogFrame`) or
   * disposes, or with the reason it could not open (the logs are not
   * stored, cannot be read, another player is open, not from the start
   * page). The shell tracks the host as its `playerHost` until it is
   * disposed; its `close()` (Esc, Back, Close) disposes it and shows or
   * hides nothing. Absent: History reports that the player is not
   * available.
   */
  openRunLog?: (session: Session) => Promise<RunLogOpenResult>;
  /**
   * A player host mounted in `slot` (ADR 0127; the Spotlights viewer,
   * stage 46): it fills the slot and follows its size, and the start page
   * stays shown. The caller opens what it plays (`host.open` /
   * `openChain`, e.g. with `view: { bare: true, hours: true }`). The
   * shell tracks it as its `playerHost` and refuses a second player (null
   * then, or when the player cannot load); the host's `close()` /
   * `dispose()` hand it back without showing or hiding the start page.
   * The view reads the keys from the window as the frame stack does, so
   * the frame gives them to it with `usePlayerKeys(shown)` (stack.tsx).
   */
  embedPlayer?: (slot: HTMLElement) => Promise<PlayerHost | null>;
  /**
   * The current map (ADR 0020; Settings → Mapper, the HTML replay
   * export). Absent: the Mapper page says the map store is not available
   * and exports use the bundled map.
   */
  maps?: MapStore;
  /**
   * The script library (spec §2.10, ADR 0051; the Scripts page). Absent:
   * no scripts in this page.
   */
  scripts?: ScriptLibrary;
  /**
   * Whether the script host runs `name` (the Scripts page's running mark).
   * null: no host in this tab yet (nothing runs before Enter MUME).
   */
  scriptRunning?: (name: string) => boolean | null;
  /** The running script panes. Absent: none. No page of the chrome reads them since the old Panes page went (stage 55). */
  scriptPanes?: ScriptPaneList;
  /** Client notices (ADR 0025): the ESC header and the start page show them. */
  notices?: Notices;
  /** The character in play in this tab (`Char.Name`), or null: the sync holds its pulled timers (ADR 0152). */
  playedCharacter?: () => string | null;
  /** This tab's cockpit replays a log (not a live game): the sync keeps no last push ready (stage 89, ADR 0184). */
  replaying?: () => boolean;
  /**
   * Opens the look picker (stage 80 §5) for a character, closing the open
   * settings popup. Absent: no look picker here (the Character gear's
   * "Look…" row is not shown).
   */
  openLook?: (who: { name: string; self: boolean }) => void;
  /**
   * Whether pane `id` is drawn docked now (its shell's `docked`, ADR 0178):
   * a docked pane takes the dock's look (`paneLook`). Absent: never docked.
   */
  paneDocked?: (id: PaneId) => boolean;
}

export const ServicesCtx = createContext<ChromeServices | null>(null);

export function useServices(): ChromeServices {
  const s = useContext(ServicesCtx);
  if (!s) throw new Error('chrome: no services');
  return s;
}

/** The live settings (re-renders on every change). */
export function useSettings(): Readonly<Settings> {
  const { settings } = useServices();
  const [s, set] = useState(settings.get());
  useEffect(() => {
    set(settings.get());
    return settings.subscribe((next) => set(next));
  }, [settings]);
  return s;
}

/** The live cell size. */
export function useCells(): CellSize {
  const { cells } = useServices();
  const [c, set] = useState(cells.get());
  useEffect(() => {
    set(cells.get());
    return cells.subscribe((next) => set(next));
  }, [cells]);
  return c;
}

const NO_NOTICES: Readonly<NoticeState> = Object.freeze({ update: null, storageSuperseded: false });

/** The live client notices (ADR 0025); none without `services.notices`. */
export function useNotices(): Readonly<NoticeState> {
  const { notices } = useServices();
  const [s, set] = useState(notices?.get() ?? NO_NOTICES);
  useEffect(() => {
    if (!notices) return;
    set(notices.get());
    return notices.subscribe((next) => set(next));
  }, [notices]);
  return s;
}

/**
 * The pixel size of an element, tracked with a ResizeObserver and re-read
 * after every render (so a surface that was just shown has its size before
 * the next event, not one observer callback later). A hidden element
 * (0 × 0) keeps its last size.
 */
export function useElementSize(ref: { current: HTMLElement | null }): { w: number; h: number } {
  const [size, set] = useState({ w: 0, h: 0 });
  const read = (): void => {
    const el = ref.current;
    if (!el) return;
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (w === 0 && h === 0) return;
    set((cur) => (cur.w === w && cur.h === h ? cur : { w, h }));
  };
  useLayoutEffect(read);
  useLayoutEffect(() => {
    const el = ref.current;
    const RO = el?.ownerDocument.defaultView?.ResizeObserver;
    if (!el || !RO) return;
    const ro = new RO(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

/** The chrome's grid in cells, and which surface it is on. */
export interface Grid {
  cols: number;
  rows: number;
  /** `start`: the start page (2 blank rows above an old-look page's title); `menu`: the ESC overlay (1). */
  surface: 'start' | 'menu';
}

export const GridCtx = createContext<Grid>({ cols: 80, rows: 24, surface: 'start' });

export function useGrid(): Grid {
  return useContext(GridCtx);
}

/** Whole cells that fit in an element, and the pixel offsets that centre them. */
export interface HostGrid {
  cols: number;
  rows: number;
  /** Left/top offset in px of a cols × rows box centred in the element. */
  left: number;
  top: number;
  cellW: number;
  cellH: number;
}

export function useHostGrid(ref: { current: HTMLElement | null }): HostGrid {
  const size = useElementSize(ref);
  const c = useCells();
  // Cells can be fractional CSS px (whole device px, ADR 0050): the
  // offsets are whole device px too.
  const cols = c.w > 0 ? Math.floor(size.w / c.w + 1e-6) : 0;
  const rows = c.h > 0 ? Math.floor(size.h / c.h + 1e-6) : 0;
  const dpr = ref.current?.ownerDocument.defaultView?.devicePixelRatio || 1;
  return {
    cols,
    rows,
    left: Math.floor(((size.w - cols * c.w) / 2) * dpr + 1e-6) / dpr,
    top: Math.floor(((size.h - rows * c.h) / 2) * dpr + 1e-6) / dpr,
    cellW: c.w,
    cellH: c.h,
  };
}
