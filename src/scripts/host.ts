// The script host (spec §2.10, ADR 0051): owns the Lua runtime, loads the
// enabled scripts from the library, defines the API (version 1) and
// connects scripts to the engine, the bus and the trackers.
//
// - Lazy: the runtime (src/lua, wasm) is imported only once a script is
//   enabled. App imports this module only then too.
// - The host follows the library: every change re-syncs, so enabling,
//   disabling, saving (reload when the source changed) and `#script set`
//   take effect at once. Loads are serial and each yields a task first
//   (HangGuard.pin).
// - Ownership: each loaded script has an Owner holding everything it
//   registered (triggers, aliases, keys, timers, event handlers, exports,
//   function references). Unloading an owner releases all of it, so
//   scripts never clean up after themselves.
// - Errors: every failed call goes to the UI messages as
//   `<script>:<line>: <message>` and is the script's last error. A budget
//   or memory abort, a call slower than SLOW_CALL_MS, or ERROR_LIMIT
//   errors within ERROR_WINDOW_MS disable the script (UI message). A
//   script that fails to load stays enabled with its error and is tried
//   again when its source changes or on `#script reload`.
// - Hang guard: see guard.ts. A script that was running when the page
//   went away is turned off at the next start.
//
// API names are spec §2.10's. Decisions (ADR 0051 "Package notes — P1"):
// `print` echoes its arguments tab-separated; event handlers get the event
// name, then its arguments. GMCP (Mudlet): a message `Char.Vitals` raises
// `gmcp.Char` and then `gmcp.Char.Vitals`, each handler getting its own
// event name and the full one. The `gmcp` values come from a GmcpCache
// (gmcp-cache.ts: which messages merge and which replace).
//
// Panes (ADR 0053): `createPane` returns a `Pane` object (userdata, methods
// with `:`). The host edits the pane's PaneContent and the surface draws it
// (src/panes/script-surface.ts); method calls never touch the DOM. Each
// owner keeps its panes; unloading closes them (their place stays in the
// settings) and the link, resize and wheel functions go with the script.
//
// The pane list (ADR 0065): `getPanes()` lists every pane in Options →
// Panes order and `setPaneOn` switches one, for any script. The event
// `sysPanesChanged` goes to every script when that list changes: at most
// once per microtask, only when the list (without `own`) differs from the
// one last fired, never during a drag (the surface holds it), and at most
// PANES_EVENT_MAX times a second (then it waits, with one warning).
//
// Game time (ADR 0074): `gameTime`, `gameTimeFind` and `localTime` read the
// clock (src/gmcp/gametime.ts) on demand. `sysGameTimeEvent` runs on one
// timer to the next event (each game hour, a moonrise, moonset or phase
// change: at most an hour of game time apart), kept only while a script
// listens and the clock knows the hour; `sync` fires when the clock syncs.

import type { Bus } from '../core/bus';
import { type Color, type StyleRun, TRUECOLOR, type XmlSpan, gmcpKey } from '../core/types';
import type { CallResult, LuaArgs, LuaClass, LuaRef, LuaRuntime, LuaScript } from '../lua';
import {
  DOCK_IDS,
  type DockId,
  PANE_LABELS,
  PANE_SHORT,
  type PaneId,
  SCRIPT_PANE_NAME,
  type ScriptPaneId,
  isBuiltinPaneId,
  isScriptPaneId,
  scriptPaneId,
  tempPaneId,
} from '../layout/types';
import { HOVER_STYLES, type HoverStyle, MAX_LINE_CELLS, MAX_LINES, type PaneGauge, PaneContent, isHoverStyle, plain } from '../panes/script-content';
import { type PaneTheme, hex6, paneTheme, themeFill } from '../panes/pane-theme';
import { DEFAULT_SETTINGS } from '../settings/types';
import { TEMP_PANE_AT, type TempPaneAt } from '../layout/temp-places';
import type { ScriptPanePlace } from '../layout/model';
import type { ScriptMapSurface } from '../map/marks';
import { MARK_ROOMS_MAX, type MapAnswer, type MarkFocus, type MarkStyle, type MarkTarget, type RoomQuery, type SearchQuery } from '../map/protocol';
import { SEARCH_FIELDS, SEARCH_MAX, type SearchField, searchPattern } from '../map/search';
import type { FieldEvent } from '../panes/script-pane';
import type { PaneState, ScriptPaneSurface, ScriptPaneView } from '../panes/script-surface';
import type { GameState } from '../gmcp/state';
import { CondError, DEFAULT_HORIZON, type GameTimeEventKind, findWindow, gameTimeAt, nextGameTimeEvents, parseCond } from '../gmcp/gametime';
import type { ScriptEngine, MatchContext } from '../script/engine';
import { keyBindability, normalizeKey, shadowedInputKey } from '../script/keys';
import { setLiveScriptKey } from '../script/script-keys';
import type { StyledRow } from '../ui/output-pane';
import { helpRows, listRows, settingText } from './command-rows';
import { SHADE_TAGS, cechoColorName, mudletColor, parseCecho, parseScriptColor } from './colors';
import { GameData, type Sees, seesOf, seesState } from './game-data';
import { type GmcpEntry, GmcpCache } from './gmcp-cache';
import { HangGuard, hangStorage } from './guard';
import { apiProblem } from './header';
import type { ScriptInfo, ScriptLibrary, StoreValue } from './library';
import { regexPattern, substringPattern } from './patterns';
import { wrapText } from './wrap';

/** A call that takes longer than this disables its script. */
export const SLOW_CALL_MS = 1000;
/** This many errors … */
export const ERROR_LIMIT = 5;
/** … within this window disable a script. */
export const ERROR_WINDOW_MS = 10_000;

/** What the host uses of the library (tests and the bench may fake it). */
export type ScriptLibraryView = Pick<
  ScriptLibrary,
  'init' | 'list' | 'get' | 'settingsOf' | 'subscribe' | 'setEnabled' | 'setError' | 'setSetting' | 'storeGet' | 'storeSet'
>;

export interface ScriptHostOptions {
  engine: ScriptEngine;
  bus: Bus;
  library: ScriptLibraryView;
  /** Character and group trackers for `state` (absent: empty). */
  game?: GameState | null;
  /** Sends one command to the game, no alias expansion (App's script sender). */
  send: (text: string) => void;
  /** Rows for the game output (`#script list`, `#script help`). */
  print: (rows: StyledRow[]) => void;
  /** A `[SYSTEM]` line in the game output. */
  message: (text: string) => void;
  /** The game pane's width in cells (for `#script` rows). */
  cols?: () => number;
  /** The runtime loader (default: `import('../lua')`). */
  loadRuntime?: () => Promise<LuaRuntime>;
  /** Where the hang marker lives (default `localStorage`; null: no guard). */
  storage?: Storage | null;
  /** The hang guard, when somebody else uses it too (the patterns': pattern-guard.ts); instead of `storage`. */
  guard?: HangGuard;
  /** Monotonic ms (default `performance.now`). */
  clock?: () => number;
  /** Wall-clock seconds since 1970 for `getEpoch` (default `Date.now() / 1000`). */
  epoch?: () => number;
  /**
   * The GMCP cache App keeps from its start (default: the host attaches its
   * own to the bus, so it sees only what arrives after `start`).
   */
  gmcp?: GmcpCache;
  /** Where script panes appear (App: the cockpit). Absent: panes keep content but are not shown. */
  panes?: ScriptPaneSurface;
  /** Script map marks (App: its MapMarkHub; ADR 0057). Absent: `mapMark` answers "map off". */
  map?: ScriptMapSurface;
  /** The `sysGameTimeEvent` timer (tests; default setTimeout). */
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (h: unknown) => void;
}

/** Pane text takes the shade-role colours (`<@dim>`, ADR 0065). */
const SHADES = { shades: true } as const;

/** Largest `gameTimeFind` horizon: five game years (30 real days). */
export const GAME_TIME_HORIZON_MAX = 5 * DEFAULT_HORIZON;

/** At most this many `sysPanesChanged` per second (ADR 0065). */
export const PANES_EVENT_MAX = 20;

/** One entry of `getPanes()` (ADR 0065). */
interface PaneEntry {
  id: PaneId;
  title: string;
  short: string;
  on: boolean;
  shown: boolean;
  dock: DockId | 'float';
  script?: string;
  own: boolean;
}

/** A short name from `text`: its letters and digits, the first four, upper case (ADR 0065). */
export function deriveShort(text: string): string {
  return text.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 4).toUpperCase();
}

/** Default and largest wanted pane size in cells (createPane rows/cols). */
export const PANE_DEFAULT_ROWS = 8;
export const PANE_DEFAULT_COLS = 30;
export const PANE_MAX_ROWS = 200;
export const PANE_MAX_COLS = 300;

/** One pane a script created. */
interface PaneReg {
  owner: Owner;
  /** The Lua object's handle. */
  handle: number;
  /** The script's own id for it (`createPane{id=…}`). */
  name: string;
  id: ScriptPaneId;
  /** `createPane{temporary = true}`: never in the settings. */
  temporary: boolean;
  /** `createPane{short = …}` (ADR 0065), or null: derived from the title. */
  short: string | null;
  /** `pane:onClose(fn)`: called when the user closes a temporary pane. */
  onClose: LuaRef | null;
  content: PaneContent;
  view: ScriptPaneView;
  /** Link id → the link's function. */
  links: Map<number, LuaRef>;
  resize: LuaRef | null;
  /** `pane:onWheel(fn)` (ADR 0072): wheel steps in cells; true from it consumes the event. */
  wheel: LuaRef | null;
  /** `pane:onTheme(fn)` (ADR 0090): called with `pane:theme()` when the pane's colours change. */
  theme: LuaRef | null;
  /** The last size reported to the resize handler (`colsxrows`). */
  lastSize: string;
  /** Text fields (`pane:setInput`) by their id, which is also their Lua handle. */
  fields: Map<number, FieldReg>;
  /** Checkboxes and radio buttons (`pane:setCheckbox`, `pane:setRadio`) by their link id, also their Lua handle. */
  toggles: Map<number, ToggleReg>;
}

/**
 * A checkbox or a radio button (ADR 0077 §B): its marker and label are
 * text cells (`[x] Label`, `(•) Label`) under a link the host handles
 * itself, so runs show it as text and it goes with its row like a link.
 */
interface ToggleReg {
  pane: PaneReg;
  id: number;
  kind: 'checkbox' | 'radio';
  row: number;
  col: number;
  /** Cells it covers: marker, space, label. */
  len: number;
  checked: boolean;
  /** Radio only: its group in the pane and the value onChange gets. */
  group: string;
  value: unknown;
  change: LuaRef | null;
}

/** A toggle's marker (3 cells). */
const toggleMarker = (kind: ToggleReg['kind'], on: boolean): string =>
  kind === 'checkbox' ? (on ? '[x]' : '[ ]') : on ? '(\u2022)' : '( )';

/** One text field of a pane (ADR 0055). */
interface FieldReg {
  pane: PaneReg;
  id: number;
  submit: LuaRef | null;
  cancel: LuaRef | null;
  change: LuaRef | null;
  key: LuaRef | null;
  blur: LuaRef | null;
}

interface RuleReg {
  kind: 'action' | 'alias';
  key: string;
  ref: LuaRef;
}
interface TimerReg {
  kind: 'ticker' | 'delay';
  tname: string;
  ref: LuaRef;
}
interface Binding {
  owner: Owner;
  id: number;
  ref: LuaRef;
}

/** Everything one loaded script registered. */
class Owner {
  readonly name: string;
  readonly source: string;
  readonly sees: Sees;
  script: LuaScript | null = null;
  settingsJson = '';
  dead = false;
  readonly rules = new Map<number, RuleReg>();
  readonly keys = new Map<number, string>();
  readonly timers = new Map<number, TimerReg>();
  readonly handlers = new Map<number, string>();
  readonly exports = new Map<string, LuaRef>();
  /** Panes by their own id (`createPane{id=…}`). */
  readonly panes = new Map<string, PaneReg>();
  /** Live map marks (ADR 0057): hub id → the callback's reference. */
  readonly marks = new Map<number, LuaRef | null>();
  errors: number[] = [];

  constructor(name: string, source: string) {
    this.name = name;
    this.source = source;
    this.sees = seesOf(source);
  }
}

/** Normal form of an event name for lookups. */
function eventKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** #event names (engine.ts EVENT_NAMES) start with these. */
const ENGINE_EVENT = /^(session (dis)?connected|iac sb gmcp)/;
/** The key of `sysGameTimeEvent` (ADR 0074). */
const GAME_TIME_EVENT = 'sysgametimeevent';

export class ScriptHost {
  private readonly o: ScriptHostOptions;
  private readonly engine: ScriptEngine;
  private readonly lib: ScriptLibraryView;
  private readonly guard: HangGuard;
  private readonly clock: () => number;
  private rt: LuaRuntime | null = null;
  /** `gmcp` and `state` on their way into `rt`. */
  private data: GameData | null = null;
  /** The parts of `state` that no script here could reach when they last changed. */
  private readonly unread = new Set<'char' | 'group'>(['char', 'group']);
  private rtP: Promise<LuaRuntime> | null = null;
  /** The runtime failed to load (reported once). */
  private rtFailed = false;
  private readonly owners = new Map<string, Owner>();
  /** Scripts that failed to load, with the source that failed (not retried until it changes). */
  private readonly failed = new Map<string, string>();
  private readonly handlers = new Map<string, Binding[]>();
  private readonly keyBindings = new Map<string, Binding[]>();
  /** Every open pane by its Lua handle. */
  private readonly paneHandles = new Map<number, PaneReg>();
  /** Every text field by its id (= its Lua handle). */
  private readonly fieldHandles = new Map<number, FieldReg>();
  private readonly toggleHandles = new Map<number, ToggleReg>();
  private seq = 0;
  private syncP: Promise<void> = Promise.resolve();
  private syncQueued = false;
  private started: Promise<void> | null = null;
  private disposed = false;
  private readonly unsubs: Array<() => void> = [];
  /** The last GMCP values (shared with App, or the host's own). */
  private readonly gmcp: GmcpCache;
  private readonly ownGmcp: boolean;
  /** `sysPanesChanged` (ADR 0065): queued, the list last fired, recent fire times. */
  private panesQueued = false;
  private panesSig = '';
  /** `panesSeen()` when that was so. */
  private panesLast: string | null = null;
  private panesFired: number[] = [];
  private panesTimer: ReturnType<typeof setTimeout> | null = null;
  private panesWarned = false;
  /** `sysGameTimeEvent` (ADR 0074): the timer to the next event and its game minute. */
  private gtTimer: unknown = null;
  private gtAt = 0;
  private gtKinds: GameTimeEventKind[] = [];
  private readonly setTimer: (fn: () => void, ms: number) => unknown;
  private readonly clearTimer: (h: unknown) => void;

  constructor(opts: ScriptHostOptions) {
    this.o = opts;
    this.engine = opts.engine;
    this.lib = opts.library;
    this.guard = opts.guard ?? new HangGuard(opts.storage === undefined ? hangStorage() : opts.storage);
    this.clock = opts.clock ?? (() => performance.now());
    this.ownGmcp = !opts.gmcp;
    this.gmcp = opts.gmcp ?? new GmcpCache();
    this.setTimer = opts.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimer = opts.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  }

  /**
   * Starts following the library: turns off a script left running by a
   * hung page, then loads the enabled scripts. Resolves when they are
   * loaded. Idempotent.
   */
  start(): Promise<void> {
    this.started ??= this.begin();
    return this.started;
  }

  private async begin(): Promise<void> {
    await this.lib.init();
    if (this.disposed) return;
    const hung = this.guard.takeLeftover();
    if (hung !== null && this.lib.get(hung)?.enabled) {
      await this.lib.setEnabled(hung, false).catch(() => {});
      this.ui(
        'warn',
        `Script {${hung}} was turned off: the page closed while it was running, so it may hang. Check it before you turn it on again.`,
      );
    }
    const bus = this.o.bus;
    const game = this.o.game;
    // The game state takes each message first: state.char and state.group are current in a GMCP handler (ADR 0090 §3).
    if (this.ownGmcp) this.unsubs.push(this.gmcp.attach(bus, game ? (m) => game.take(m) : undefined));
    this.unsubs.push(
      this.lib.subscribe(() => this.sync()),
      this.gmcp.subscribe((key, e) => this.onGmcp(key, e)),
      bus.on('conn.state', (s) => this.onConn(s.state, s.prev, s.reason ?? '')),
    );
    if (this.o.game) this.unsubs.push(this.o.game.subscribe((part) => this.onGame(part)));
    const states = this.o.panes?.onStates?.(() => this.schedulePanes());
    if (states) this.unsubs.push(states);
    await this.sync();
  }

  /** Stops every script and frees the runtime. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const u of this.unsubs.splice(0)) u();
    if (this.panesTimer !== null) clearTimeout(this.panesTimer);
    this.stopGameTime();
    for (const o of [...this.owners.values()]) this.unload(o);
    this.engine.setEventTap(null);
    this.rt?.close();
    this.rt = null;
    this.data = null;
  }

  /** True when `name` is loaded and running. */
  isRunning(name: string): boolean {
    return this.owners.has(name);
  }

  /** Names of the running scripts. */
  running(): string[] {
    return [...this.owners.keys()];
  }

  /** Resolves when every pending library change has been applied. */
  sync(): Promise<void> {
    if (this.syncQueued) return this.syncP;
    this.syncQueued = true;
    this.syncP = this.syncP.then(() => {
      this.syncQueued = false;
      return this.doSync();
    });
    return this.syncP;
  }

  // ---------------------------------------------------------------- loading

  private async doSync(): Promise<void> {
    if (this.disposed) return;
    const want = new Map<string, ScriptInfo>();
    for (const s of this.lib.list()) if (s.enabled) want.set(s.name, s);
    for (const o of [...this.owners.values()]) {
      const s = want.get(o.name);
      if (!s || s.source !== o.source) this.unload(o);
      else this.pushSettings(o);
    }
    for (const name of [...this.failed.keys()]) {
      const s = want.get(name);
      if (!s || s.source !== this.failed.get(name)) this.failed.delete(name);
    }
    const todo = [...want.values()].filter((s) => !this.owners.has(s.name) && !this.failed.has(s.name));
    if (todo.length === 0) return;
    let rt: LuaRuntime;
    try {
      rt = await this.runtime();
    } catch (err) {
      if (!this.rtFailed) this.ui('error', `Scripts could not start: ${err instanceof Error ? err.message : String(err)}`);
      this.rtFailed = true;
      return;
    }
    for (const s of todo) {
      if (this.disposed) return;
      const cur = this.lib.get(s.name);
      if (!cur?.enabled || this.owners.has(s.name)) continue;
      await this.guard.pin(cur.name);
      try {
        if (!this.disposed) this.load(rt, cur);
      } finally {
        this.guard.unpin();
      }
    }
  }

  private runtime(): Promise<LuaRuntime> {
    this.rtP ??= (this.o.loadRuntime ?? defaultLoadRuntime)().then((rt) => {
      if (this.disposed) {
        rt.close();
        throw new Error('disposed');
      }
      this.defineApi(rt);
      this.rt = rt;
      this.data = new GameData(rt);
      this.fillData(this.data);
      return rt;
    });
    this.rtP.catch(() => (this.rtP = null));
    return this.rtP;
  }

  private load(rt: LuaRuntime, s: ScriptInfo): void {
    const problem = apiProblem(s.header);
    if (problem) {
      this.loadFailed(s, `${s.name}: not loaded: ${problem}`);
      return;
    }
    const o = new Owner(s.name, s.source);
    const settings = this.lib.settingsOf(s.name);
    o.settingsJson = JSON.stringify(settings);
    this.owners.set(s.name, o);
    const t0 = this.clock();
    for (const name of [...this.unread]) if (seesState(o.sees, name)) this.putState(name);
    const r = this.data!.run(o.sees, () => rt.loadScript(s.name, s.source, { readonly: { settings, scriptName: s.name } }));
    const dt = this.clock() - t0;
    if (!r.ok) {
      this.release(o);
      const msg = withName(s.name, r.message);
      if (r.kind === 'budget' || r.kind === 'memory') {
        this.lib.setError(s.name, msg);
        this.ui('error', msg);
        this.turnOff(s.name, r.kind === 'budget' ? 'it ran too long while loading' : 'it used too much memory while loading');
      } else this.loadFailed(s, msg);
      return;
    }
    o.script = r.script;
    this.lib.setError(s.name, null);
    if (dt > SLOW_CALL_MS) {
      this.disable(o, `loading took ${(dt / 1000).toFixed(1)} s`);
      return;
    }
    this.fire(o, 'sysloadevent', ['sysLoadEvent']);
  }

  private loadFailed(s: ScriptInfo, msg: string): void {
    this.failed.set(s.name, s.source);
    this.lib.setError(s.name, msg);
    this.ui('error', msg);
  }

  /** Unloads and loads `name` again (also after a failed load). */
  async reload(name: string): Promise<void> {
    const o = this.owners.get(name);
    if (o) this.unload(o);
    this.failed.delete(name);
    await this.sync();
  }

  /** Releases everything the owner registered and unloads its Lua code. */
  private unload(o: Owner): void {
    this.release(o);
    o.script?.unload();
    o.script = null;
  }

  private release(o: Owner): void {
    o.dead = true;
    if (this.owners.get(o.name) === o) this.owners.delete(o.name);
    const store = this.engine.scripts;
    for (const r of o.rules.values()) store.remove(r.kind, r.key);
    o.rules.clear();
    for (const t of o.timers.values()) store.removeTimer(t.kind, t.tname);
    o.timers.clear();
    for (const [id, key] of o.keys) this.unbindKey(key, o, id);
    o.keys.clear();
    for (const [id, ev] of o.handlers) this.dropHandler(ev, o, id);
    o.handlers.clear();
    o.exports.clear();
    for (const p of o.panes.values()) {
      this.paneHandles.delete(p.handle);
      for (const id of p.fields.keys()) this.fieldHandles.delete(id);
      p.fields.clear();
      for (const id of p.toggles.keys()) this.toggleHandles.delete(id);
      p.toggles.clear();
      p.links.clear();
      p.view.close();
    }
    if (o.panes.size > 0) this.schedulePanes();
    o.panes.clear();
    for (const id of [...o.marks.keys()]) this.o.map?.unmark(id);
    o.marks.clear();
    // Function references go with the script (LuaScript.unload).
  }

  /**
   * Gives the script its new settings, then raises `sysSettingChanged`
   * (name, value) for each changed one, for this script only (ADR 0054
   * feedback round 1), so a script can redraw at once.
   */
  private pushSettings(o: Owner): void {
    const settings = this.lib.settingsOf(o.name);
    const json = JSON.stringify(settings);
    if (json === o.settingsJson) return;
    const old = JSON.parse(o.settingsJson || '{}') as Record<string, unknown>;
    o.settingsJson = json;
    o.script?.setEnv('settings', settings, true);
    for (const [k, v] of Object.entries(settings)) {
      if (o.dead) return;
      if (old[k] !== v) this.fire(o, 'syssettingchanged', ['sysSettingChanged', k, v]);
    }
  }

  // ------------------------------------------------------------------ calls

  /** Calls `ref` as `o` under the guards; failures are reported. */
  private call(o: Owner, ref: LuaRef, ...args: unknown[]): CallResult | null {
    const s = o.script;
    if (!s || o.dead) return null;
    const prev = this.guard.enter(o.name);
    const t0 = this.clock();
    let r: CallResult;
    try {
      r = this.data!.run(o.sees, () => s.call(ref, ...args));
    } finally {
      this.guard.exit(prev);
    }
    const dt = this.clock() - t0;
    if (!r.ok) this.failCall(o, r.kind, r.message);
    else if (dt > SLOW_CALL_MS) this.disable(o, `a call took ${(dt / 1000).toFixed(1)} s`);
    return r;
  }

  private failCall(o: Owner, kind: string, message: string): void {
    const msg = withName(o.name, message);
    this.lib.setError(o.name, msg);
    this.ui('error', msg);
    if (o.dead) return;
    if (kind === 'budget') return this.disable(o, 'it ran too long (instruction budget)');
    if (kind === 'memory') return this.disable(o, 'it used too much memory');
    const now = this.clock();
    o.errors = o.errors.filter((t) => now - t < ERROR_WINDOW_MS);
    o.errors.push(now);
    if (o.errors.length >= ERROR_LIMIT) this.disable(o, `${ERROR_LIMIT} errors within ${ERROR_WINDOW_MS / 1000} seconds`);
  }

  /** Turns the script `name` off: one of its patterns took too long (pattern-guard.ts). */
  stopScript(name: string, reason: string): void {
    const o = this.owners.get(name);
    if (o && !o.dead) this.disable(o, reason);
  }

  /** Stops `o` now and turns it off in the library. */
  private disable(o: Owner, reason: string): void {
    this.unload(o);
    this.turnOff(o.name, reason);
  }

  private turnOff(name: string, reason: string): void {
    this.ui('warn', `Script {${name}} was turned off: ${reason}.`);
    void this.lib.setEnabled(name, false).catch(() => {});
  }

  private ui(kind: 'system' | 'warn' | 'error', template: string): void {
    // Script text (error messages) is plain; names in braces are values.
    const parts: Array<string | { value: string }> = [];
    if (kind === 'error') parts.push(template);
    else {
      const re = /\{([^}]*)\}/g;
      let last = 0;
      for (let m = re.exec(template); m; m = re.exec(template)) {
        if (m.index > last) parts.push(template.slice(last, m.index));
        parts.push({ value: m[1]! });
        last = m.index + m[0].length;
      }
      if (last < template.length) parts.push(template.slice(last));
    }
    this.o.bus.emit('ui.message', { kind, parts });
  }

  // ----------------------------------------------------------------- events

  /** Calls the handlers `o` (or, without `o`, every script) registered for `key`. */
  private fire(o: Owner | null, key: string, args: readonly unknown[]): void {
    const list = this.handlers.get(key);
    if (!list) return;
    for (const b of list.slice()) {
      if (o && b.owner !== o) continue;
      if (!b.owner.dead && b.owner.handlers.has(b.id)) this.call(b.owner, b.ref, ...args);
    }
  }

  /** Queues `sysPanesChanged` for the end of this task (ADR 0065); nothing while no script listens. */
  private schedulePanes(): void {
    if (this.panesQueued || this.disposed || !this.handlers.has('syspaneschanged')) return;
    this.panesQueued = true;
    queueMicrotask(() => {
      this.panesQueued = false;
      this.firePanes();
    });
  }

  private firePanes(): void {
    if (this.disposed || this.panesTimer !== null || !this.handlers.has('syspaneschanged')) return;
    // (Cheap to tell apart first: a surface reports every layout, and most change nothing here.)
    const seen = this.panesSeen();
    if (seen === this.panesLast) return;
    const sig = JSON.stringify(this.paneList(null).map(({ own: _own, ...e }) => e));
    if (sig === this.panesSig) {
      this.panesLast = seen;
      return;
    }
    const now = this.clock();
    this.panesFired = this.panesFired.filter((t) => now - t < 1000);
    if (this.panesFired.length >= PANES_EVENT_MAX) {
      if (!this.panesWarned) {
        this.panesWarned = true;
        this.ui('warn', `sysPanesChanged fired more than ${PANES_EVENT_MAX} times a second; it waits now. A handler that changes the panes every time loops.`);
      }
      this.panesTimer = setTimeout(() => {
        this.panesTimer = null;
        this.firePanes();
      }, Math.max(1, 1000 - (now - this.panesFired[0]!)));
      return;
    }
    this.panesFired.push(now);
    this.panesSig = sig;
    this.panesLast = seen;
    this.fire(null, 'syspaneschanged', ['sysPanesChanged']);
  }

  /** What `getPanes()` is made of, but `own`: when it is the same, so is the list. */
  private panesSeen(): string {
    const regs = this.scriptPaneRegs();
    let sig = '';
    for (const { id, on, shown, dock } of this.o.panes?.states?.() ?? this.paneList(null)) {
      const p = regs.get(id);
      if (!p && !isBuiltinPaneId(id)) continue;
      sig += `${id}\n${on}\n${shown}\n${dock}\n`;
      if (p) sig += `${JSON.stringify([p.content.title, p.name, p.short, p.owner.name])}\n`;
    }
    return sig;
  }

  /** The open, ordinary panes of every script, by pane id. */
  private scriptPaneRegs(): Map<PaneId, PaneReg> {
    const out = new Map<PaneId, PaneReg>();
    for (const o of this.owners.values()) for (const p of o.panes.values()) if (!p.temporary) out.set(p.id, p);
    return out;
  }

  /** `getPanes()` for `o` (null: nothing is `own`), in Options → Panes order (ADR 0065). */
  private paneList(o: Owner | null): PaneEntry[] {
    const regs = this.scriptPaneRegs();
    const states: PaneState[] =
      this.o.panes?.states?.() ??
      [...regs.values()].map((p) => ({ id: p.id, on: p.view.isOn(), shown: p.view.size().cols > 0, dock: p.view.dock?.() ?? 'float' }));
    const out: PaneEntry[] = [];
    for (const st of states) {
      if (isBuiltinPaneId(st.id)) {
        out.push({ id: st.id, title: PANE_LABELS[st.id], short: PANE_SHORT[st.id], on: st.on, shown: st.shown, dock: st.dock, own: false });
        continue;
      }
      const p = regs.get(st.id);
      if (!p) continue;
      const title = p.content.title || p.name;
      const short = p.short ?? (deriveShort(title) || deriveShort(p.name));
      out.push({ id: st.id, title, short, on: st.on, shown: st.shown, dock: st.dock, script: p.owner.name, own: p.owner === o });
    }
    return out;
  }

  private onGmcp(key: string, { pkg, value }: GmcpEntry): void {
    const { data } = this;
    // Before the runtime is up the values wait in the cache (fillData).
    if (!data) return;
    data.put('gmcp', pkg, value);
    if (key === 'room.info') data.put('state', 'room', isObject(value) ? value : null);
    if (this.handlers.size === 0) return;
    // Mudlet: `gmcp.Char`, then `gmcp.Char.Vitals`; each gets (its name, the full name).
    const full = 'gmcp.' + pkg;
    let at = pkg.indexOf('.');
    while (at >= 0) {
      const k = 'gmcp.' + pkg.slice(0, at).toLowerCase();
      if (this.handlers.has(k)) this.fire(null, k, ['gmcp.' + pkg.slice(0, at), full]);
      at = pkg.indexOf('.', at + 1);
    }
    this.fire(null, 'gmcp.' + key, [full, full]);
  }

  private onConn(state: string, prev: string, reason: string): void {
    if (state === 'connecting') {
      // The cache clears itself (GmcpCache.attach).
      this.data?.put('gmcp', '', {});
      this.data?.put('state', 'room', null);
    }
    if (this.handlers.size === 0) return;
    if (state === 'login' && prev === 'connecting') this.fire(null, 'sysconnectionevent', ['sysConnectionEvent']);
    else if (state === 'disconnected' && prev !== 'disconnected' && prev !== 'idle') {
      this.fire(null, 'sysdisconnectionevent', ['sysDisconnectionEvent', reason]);
    }
  }

  /** The engine's #event names (`SESSION CONNECTED`, `IAC SB GMCP …`). */
  private readonly onEngineEvent = (name: string, args: readonly string[]): void => {
    this.fire(null, eventKey(name), [name, ...args]);
  };

  private updateEventTap(): void {
    let need = false;
    for (const k of this.handlers.keys()) if (ENGINE_EVENT.test(k)) need = true;
    this.engine.setEventTap(need ? this.onEngineEvent : null);
  }

  private dropHandler(key: string, o: Owner, id: number): void {
    const list = this.handlers.get(key);
    if (!list) return;
    const next = list.filter((b) => !(b.owner === o && b.id === id));
    if (next.length > 0) this.handlers.set(key, next);
    else this.handlers.delete(key);
    if (ENGINE_EVENT.test(key)) this.updateEventTap();
    if (key === GAME_TIME_EVENT) this.planGameTime();
  }

  // -------------------------------------------------------------- game time

  /** Wall-clock seconds (the `epoch` option). */
  private nowS(): number {
    return this.o.epoch?.() ?? Date.now() / 1000;
  }

  /** The clock's anchor, or null while it does not know the day. */
  private clockEpoch(): number | null {
    const c = this.o.game?.clock;
    return c && c.precision !== 'unset' ? c.state.epoch : null;
  }

  private stopGameTime(): void {
    if (this.gtTimer !== null) this.clearTimer(this.gtTimer);
    this.gtTimer = null;
  }

  /** (Re)starts the timer to the next `sysGameTimeEvent`: only while a script listens and the clock knows the hour. */
  private planGameTime(): void {
    this.stopGameTime();
    const clock = this.o.game?.clock;
    if (this.disposed || !clock || !this.handlers.has(GAME_TIME_EVENT)) return;
    if (clock.precision !== 'hour' && clock.precision !== 'minute') return;
    const epoch = clock.state.epoch;
    const now = this.nowS();
    const next = nextGameTimeEvents(Math.floor(now) - epoch);
    this.gtAt = next.at;
    this.gtKinds = next.kinds;
    // Game minutes are real seconds; wake just after the second starts.
    const ms = Math.max(0, (epoch + next.at - now) * 1000) + 5;
    this.gtTimer = this.setTimer(() => this.onGameTimeTimer(), ms);
  }

  private onGameTimeTimer(): void {
    this.gtTimer = null;
    const epoch = this.clockEpoch();
    if (epoch !== null && Math.floor(this.nowS()) - epoch >= this.gtAt) {
      for (const k of this.gtKinds) this.fire(null, GAME_TIME_EVENT, ['sysGameTimeEvent', k]);
    }
    // A handler may have planned already (it registered or killed a handler).
    if (this.gtTimer === null) this.planGameTime();
  }

  // ------------------------------------------------------------ game state

  private fillData(data: GameData): void {
    for (const { pkg, value } of this.gmcp.entries()) data.put('gmcp', pkg, value);
    const room = this.gmcp.get('room.info')?.value;
    data.put('state', 'room', isObject(room) ? room : null);
  }

  private onGame(part: string): void {
    if (part === 'clock' && this.handlers.has(GAME_TIME_EVENT)) {
      this.fire(null, GAME_TIME_EVENT, ['sysGameTimeEvent', 'sync']);
      this.planGameTime();
    }
    if (part === 'char' || part === 'group') this.putState(part);
  }

  /** Copied now, not when it is read: the models go on changing. For nobody, not at all; a script that loads later has it then. */
  private putState(name: 'char' | 'group'): void {
    this.unread.add(name);
    if (!this.data) return;
    for (const o of this.owners.values()) {
      if (!seesState(o.sees, name)) continue;
      this.unread.delete(name);
      this.data.put('state', name, name === 'char' ? this.charState() : this.groupState());
      return;
    }
  }

  private charState(): Record<string, unknown> {
    const c = this.o.game?.char;
    if (!c) return {};
    return {
      name: c.name ?? undefined,
      fullname: c.fullname ?? undefined,
      vitals: known(c.vitals),
      status: known(c.statusVars),
    };
  }

  private groupState(): unknown[] {
    const g = this.o.game?.group;
    if (!g) return [];
    return g.list().map((m) => ({
      id: m.id,
      type: m.type,
      name: m.name,
      label: m.label ?? undefined,
      hp: vital(m.hp),
      mana: vital(m.mana),
      mp: vital(m.mp),
      position: m.position ?? undefined,
      ride: m.ride,
      room: m.room ?? undefined,
      mapid: m.mapid ?? undefined,
      away: g.isAway(m),
      flags: { ...m.flags },
    }));
  }

  // ---------------------------------------------------------- #script / #lua

  /** `#script <sub> …` and `#lua {script} {function} {args}` (commands.ts forms). */
  command(name: 'script' | 'lua', args: string[]): void {
    if (name === 'lua') {
      this.luaCommand(args);
      return;
    }
    void this.scriptCommand(args);
  }

  private luaCommand(args: string[]): void {
    const [script, fn, ...rest] = args;
    const o = this.owners.get(script!);
    if (!o) {
      this.o.message(this.lib.get(script!) ? `#lua: script ${script} is not running.` : `#lua: no script ${script}.`);
      return;
    }
    const ref = o.exports.get(fn!);
    if (ref === undefined) {
      this.o.message(`#lua: ${script} exports no function ${fn}.`);
      return;
    }
    if (rest.length > 0) this.call(o, ref, rest.join(' '));
    else this.call(o, ref);
  }

  private async scriptCommand(args: string[]): Promise<void> {
    await this.lib.init();
    const [sub, name, ...rest] = args;
    const width = Math.max(40, Math.min(100, (this.o.cols?.() ?? 80) - 1));
    if (sub === 'list') {
      this.o.print(listRows(this.lib.list(), (n) => this.owners.has(n), width));
      return;
    }
    if (!name) {
      this.o.message(sub === 'set' ? 'Usage: #script set <name> <setting> <value>' : `Usage: #script ${sub} <name>`);
      return;
    }
    const s = this.lib.get(name);
    if (!s) {
      this.o.message(`No script ${name}. Type #script list for the list.`);
      return;
    }
    switch (sub) {
      case 'help':
        this.o.print(helpRows(s, this.owners.has(name), width));
        return;
      case 'set': {
        const [setting, ...value] = rest;
        if (!setting || value.length === 0) {
          this.o.message('Usage: #script set <name> <setting> <value>');
          return;
        }
        const r = await this.lib.setSetting(name, setting, value.join(' '));
        this.o.message(r.ok ? `${name}: ${setting} = ${settingText(r.value)}` : `#script set: ${r.reason}`);
        return;
      }
      case 'enable':
      case 'disable': {
        const on = sub === 'enable';
        if (s.enabled === on) {
          this.o.message(`Script ${name} is already ${on ? 'on' : 'off'}.`);
          return;
        }
        await this.lib.setEnabled(name, on);
        await this.sync();
        if (!on) this.o.message(`Script ${name} turned off.`);
        else if (this.owners.has(name)) this.o.message(`Script ${name} turned on.`);
        else this.o.message(`Script ${name} is on but did not load: ${this.lib.get(name)?.lastError ?? 'see the UI messages'}`);
        return;
      }
      case 'reload':
        if (!s.enabled) {
          this.o.message(`Script ${name} is off; #script enable ${name} turns it on.`);
          return;
        }
        await this.reload(name);
        this.o.message(this.owners.has(name) ? `Script ${name} reloaded.` : `Script ${name} did not load: ${this.lib.get(name)?.lastError ?? ''}`);
        return;
    }
  }

  // -------------------------------------------------------------------- API

  /** The running script's owner (inside an API function). */
  private cur(rt: LuaRuntime): Owner {
    const name = rt.current?.name;
    const o = name === undefined ? undefined : this.owners.get(name);
    if (!o || o.dead) throw new Error('no script is running');
    return o;
  }

  private defineApi(rt: LuaRuntime): void {
    const engine = this.engine;
    const store = engine.scripts;
    const id = (): number => ++this.seq;

    const addRule = (a: LuaArgs, kind: 'action' | 'alias', make: (s: string) => ReturnType<typeof substringPattern>): number => {
      const o = this.cur(rt);
      const text = a.string(1);
      let compiled: ReturnType<typeof substringPattern>;
      try {
        compiled = make(text);
      } catch (err) {
        throw new Error(`bad argument #1 to '${a.name}' (${err instanceof Error ? err.message : String(err)})`);
      }
      const ref = a.function(2);
      const n = id();
      const key = `${o.name}#${n}`;
      const fn =
        kind === 'action'
          ? (ctx: MatchContext): void => this.onTrigger(o, ref, ctx)
          : (ctx: MatchContext): boolean => this.onAlias(o, ref, ctx);
      store.defineCompiled(kind, key, compiled, { fn });
      o.rules.set(n, { kind, key, ref });
      return n;
    };
    const killRule = (a: LuaArgs, kind: 'action' | 'alias'): boolean => {
      const o = this.cur(rt);
      const n = a.number(1);
      const r = o.rules.get(n);
      if (!r || r.kind !== kind) return false;
      store.remove(kind, r.key);
      o.rules.delete(n);
      o.script?.release(r.ref);
      return true;
    };

    rt.defineFunction('tempTrigger', (a) => addRule(a, 'action', substringPattern));
    rt.defineFunction('tempRegexTrigger', (a) => addRule(a, 'action', (s) => regexPattern(s)));
    rt.defineFunction('tempAlias', (a) => addRule(a, 'alias', (s) => regexPattern(s, true)));
    rt.defineFunction('killTrigger', (a) => killRule(a, 'action'));
    rt.defineFunction('killAlias', (a) => killRule(a, 'alias'));

    rt.defineFunction('deleteLine', () => {
      const e = engine.lineEdit();
      if (e) e.gag = true;
    });
    rt.defineFunction('replaceLine', (a) => {
      const text = a.string(1);
      const e = engine.lineEdit();
      if (e) e.replace = parseCecho(text.replace(/\r?\n/g, ' '));
    });
    rt.defineFunction('highlight', (a) => {
      const color = a.string(1);
      const style = parseScriptColor(color);
      if (!style) throw new Error(`bad argument #1 to 'highlight' (unknown colour '${color}')`);
      const text = a.count >= 2 && a.type(2) !== 'nil' ? a.string(2) : null;
      const e = engine.lineEdit();
      if (e) (e.highlights ??= []).push({ style, text });
    });

    rt.defineFunction('tempKey', (a) => {
      const o = this.cur(rt);
      const name = a.string(1);
      const key = normalizeKey(name);
      if (!key) throw new Error(`bad argument #1 to 'tempKey' (unknown key '${name}')`);
      const b = keyBindability(key);
      if (!b.ok) throw new Error(`bad argument #1 to 'tempKey' (${name} cannot be bound: ${b.reason})`);
      // A script never takes a key that types text (profile macros may, ADR 0026).
      if (shadowedInputKey(key) === 'types text') throw new Error(`bad argument #1 to 'tempKey' (${name} cannot be bound: it types text)`);
      const ref = a.function(2);
      const n = id();
      const list = this.keyBindings.get(key) ?? [];
      list.push({ owner: o, id: n, ref });
      this.keyBindings.set(key, list);
      if (list.length === 1) store.define('macro', key, '', { fn: () => this.onKey(key) });
      setLiveScriptKey(key, o.name);
      o.keys.set(n, key);
      return n;
    });
    rt.defineFunction('killKey', (a) => {
      const o = this.cur(rt);
      const n = a.number(1);
      const key = o.keys.get(n);
      if (key === undefined) return false;
      const b = this.keyBindings.get(key)?.find((x) => x.owner === o && x.id === n);
      this.unbindKey(key, o, n);
      o.keys.delete(n);
      if (b) o.script?.release(b.ref);
      return true;
    });

    rt.defineFunction('tempTimer', (a) => {
      const o = this.cur(rt);
      const secs = a.number(1);
      if (!Number.isFinite(secs) || secs < 0) throw new Error(`bad argument #1 to 'tempTimer' (seconds must be 0 or more)`);
      const ref = a.function(2);
      const repeat = a.boolean(3);
      const n = id();
      const tname = `${o.name}#${n}`;
      const kind = repeat ? 'ticker' : 'delay';
      o.timers.set(n, { kind, tname, ref });
      store.addTimer(kind, tname, '', secs, () => this.onTimer(o, n));
      return n;
    });
    rt.defineFunction('killTimer', (a) => {
      const o = this.cur(rt);
      const n = a.number(1);
      const t = o.timers.get(n);
      if (!t) return false;
      store.removeTimer(t.kind, t.tname);
      o.timers.delete(n);
      o.script?.release(t.ref);
      return true;
    });

    rt.defineFunction('registerAnonymousEventHandler', (a) => {
      const o = this.cur(rt);
      const event = a.string(1);
      const key = eventKey(event);
      if (key === '') throw new Error(`bad argument #1 to 'registerAnonymousEventHandler' (empty event name)`);
      const ref = a.function(2);
      const n = id();
      const list = this.handlers.get(key) ?? [];
      list.push({ owner: o, id: n, ref });
      this.handlers.set(key, list);
      o.handlers.set(n, key);
      if (ENGINE_EVENT.test(key)) this.updateEventTap();
      if (key === GAME_TIME_EVENT && list.length === 1) this.planGameTime();
      return n;
    });
    rt.defineFunction('killAnonymousEventHandler', (a) => {
      const o = this.cur(rt);
      const n = a.number(1);
      const key = o.handlers.get(n);
      if (key === undefined) return false;
      const b = this.handlers.get(key)?.find((x) => x.owner === o && x.id === n);
      o.handlers.delete(n);
      this.dropHandler(key, o, n);
      if (b) o.script?.release(b.ref);
      return true;
    });

    rt.defineFunction('send', (a) => {
      this.cur(rt);
      this.o.send(a.string(1));
    });
    rt.defineFunction('expandAlias', (a) => {
      this.cur(rt);
      engine.run(a.string(1));
    });
    const echoLines = (text: string, colored: boolean): void => {
      const lines = text.replace(/\r/g, '').split('\n');
      if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
      for (const l of lines) {
        if (colored) {
          const c = parseCecho(l);
          engine.echo(c.text, c.runs);
        } else engine.echo(l);
      }
    };
    rt.defineFunction('echo', (a) => echoLines(a.string(1), false));
    rt.defineFunction('cecho', (a) => echoLines(a.string(1), true));
    rt.defineFunction('print', (a) => {
      const parts: string[] = [];
      for (let i = 1; i <= a.count; i++) {
        const t = a.type(i);
        parts.push(t === 'string' || t === 'number' ? a.string(i) : t === 'boolean' ? String(a.boolean(i)) : t);
      }
      echoLines(parts.join('\t'), false);
    });
    // Word-wraps cecho text to a pane's width (ADR 0089, src/scripts/wrap.ts).
    rt.defineFunction('wrapText', (a) => {
      const t = a.type(2);
      const width = t === 'nil' || t === 'no value' ? 0 : a.number(2);
      return wrapText(a.string(1), width, a.optNumber(3, 0));
    });
    // The trigger's line with its colours, as cecho text (Mudlet's
    // copy2decho, in cecho tags; ADR 0054 round 4).
    rt.defineFunction('copy2cecho', () => {
      this.cur(rt);
      const l = this.triggerLine;
      return l ? toCecho(l.text, l.runs) : null;
    });
    // Mudlet's isPrompt(): the trigger's line is a prompt (GA/EOR or
    // MUME's <prompt> element, as the line layer marks it).
    rt.defineFunction('isPrompt', () => {
      this.cur(rt);
      return this.triggerLine?.prompt === true;
    });
    // The MUME XML elements the trigger's line is in (`room`, `description`,
    // `say`, …), each name once, outermost first; empty without XML.
    rt.defineFunction('lineTags', () => {
      this.cur(rt);
      const tags = this.triggerLine?.tags;
      if (!tags || tags.length === 0) return [];
      const out: string[] = [];
      for (const t of tags) if (!out.includes(t.tag)) out.push(t.tag);
      return out;
    });
    rt.defineFunction('uiMessage', (a) => {
      this.cur(rt);
      const source = a.string(1).trim().toUpperCase().slice(0, 20) || 'SCRIPT';
      this.o.bus.emit('ui.message', { kind: 'event', name: source, parts: [a.string(2)] });
    });

    // Wall-clock time (Mudlet's getEpoch): the sandbox has no `os`, and a
    // script that keeps times across reloads (the store) needs real time.
    rt.defineFunction('getEpoch', () => this.o.epoch?.() ?? Date.now() / 1000);

    // Game time (ADR 0074): the clock's view of any real time, or nil
    // while the clock does not know the day.
    const optEpoch = (a: LuaArgs, i: number, fn: string): number => {
      const t = a.type(i);
      if (t === 'nil' || t === 'no value') return this.nowS();
      const v = a.number(i);
      if (!Number.isFinite(v)) throw new Error(`bad argument #${i} to '${fn}' (a time in seconds expected)`);
      return v;
    };
    rt.defineFunction('gameTime', (a) => {
      const at = optEpoch(a, 1, 'gameTime');
      const epoch = this.clockEpoch();
      if (epoch === null) return null;
      return { ...gameTimeAt(Math.floor(at) - epoch), precision: this.o.game!.clock.precision, epoch: at };
    });
    rt.defineFunction('gameTimeFind', (a) => {
      if (a.type(1) !== 'table') throw new Error(`bad argument #1 to 'gameTimeFind' (table expected, got ${a.type(1)})`);
      let cond;
      try {
        cond = parseCond(a.value(1));
      } catch (e) {
        if (e instanceof CondError) throw new Error(`bad argument #1 to 'gameTimeFind' (${e.message})`);
        throw e;
      }
      const from = optEpoch(a, 2, 'gameTimeFind');
      let horizon = DEFAULT_HORIZON;
      if (a.type(3) !== 'nil' && a.type(3) !== 'no value') {
        horizon = a.number(3);
        if (!(horizon > 0 && horizon <= GAME_TIME_HORIZON_MAX)) {
          throw new Error(`bad argument #3 to 'gameTimeFind' (horizon must be 1 to ${GAME_TIME_HORIZON_MAX} seconds)`);
        }
      }
      const epoch = this.clockEpoch();
      if (epoch === null) return null;
      const w = findWindow(cond, Math.floor(from) - epoch, Math.ceil(horizon));
      return w ? rt.multi(w.start + epoch, w.end + epoch) : null;
    });
    // The sandbox has no os.date: the browser's local time of a real time.
    rt.defineFunction('localTime', (a) => {
      const at = optEpoch(a, 1, 'localTime');
      const d = new Date(at * 1000);
      const jan1 = new Date(d.getFullYear(), 0, 1);
      return {
        year: d.getFullYear(),
        month: d.getMonth() + 1,
        day: d.getDate(),
        hour: d.getHours(),
        min: d.getMinutes(),
        sec: d.getSeconds(),
        wday: d.getDay() + 1,
        yday: Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - jan1.getTime()) / 86_400_000) + 1,
      };
    });

    rt.defineFunction('getVariable', (a) => engine.getVariable(a.string(1)) ?? null);
    rt.defineFunction('setVariable', (a) => {
      this.cur(rt);
      const name = a.string(1);
      if (name.trim() === '') throw new Error(`bad argument #1 to 'setVariable' (empty name)`);
      const t = a.type(2);
      const value = t === 'boolean' ? String(a.boolean(2)) : a.string(2);
      engine.setVariable(name, value, false);
    });

    rt.defineFunction('export', (a) => {
      const o = this.cur(rt);
      const name = a.string(1);
      if (!/^\S+$/.test(name)) throw new Error(`bad argument #1 to 'export' (a name without spaces expected)`);
      const ref = a.function(2);
      const old = o.exports.get(name);
      if (old !== undefined) o.script?.release(old);
      o.exports.set(name, ref);
    });

    rt.defineFunction('setSetting', (a) => {
      const o = this.cur(rt);
      const setting = a.string(1);
      const t = a.type(2);
      if (t !== 'string' && t !== 'number' && t !== 'boolean') {
        throw new Error(`bad argument #2 to 'setSetting' (string, number or boolean expected, got ${t})`);
      }
      const decl = this.lib.get(o.name)?.header.settings.find((d) => d.name === setting);
      if (!decl) throw new Error(`bad argument #1 to 'setSetting' (no @setting '${setting}')`);
      const text = t === 'boolean' ? String(a.boolean(2)) : a.string(2);
      // Saved like `#script set`; `settings` updates once it is stored.
      void this.lib.setSetting(o.name, setting, text).then((r) => {
        if (!r.ok) this.ui('error', `${o.name}: setSetting ${setting}: ${r.reason}`);
      });
    });

    rt.defineTable('store', {
      get: (a) => {
        const o = this.cur(rt);
        return this.lib.storeGet(o.name, a.string(1)) ?? null;
      },
      set: (a) => {
        const o = this.cur(rt);
        const key = a.string(1);
        const t = a.type(2);
        if (t === 'nil' || t === 'no value') {
          this.lib.storeSet(o.name, key, undefined);
          return;
        }
        if (t !== 'string' && t !== 'number' && t !== 'boolean' && t !== 'table') {
          throw new Error(`bad argument #2 to 'store.set' (string, number, boolean or table expected, got ${t})`);
        }
        const value = a.value(2);
        // The store is synced (ADR 0152): JSON has no `math.huge` or `0/0`.
        if (!finiteValue(value)) throw new Error(`bad argument #2 to 'store.set' (a number that is not finite: inf or nan)`);
        this.lib.storeSet(o.name, key, value as StoreValue);
      },
    });

    this.defineMapMarks(rt);
    rt.defineView('gmcp');
    rt.defineView('state');
    this.definePanes(rt);
  }

  // -------------------------------------------------------------- map marks

  /** `mapMark`, `mapUnmark`, `mapFind` (ADR 0057); `mapSearch`, `mapPath`, `mapRoom` (ADR 0077 §B). */
  private defineMapMarks(rt: LuaRuntime): void {
    const MAX_MARKS = 8;
    /** A query's `max` (ADR 0057). */
    const MAX_ROOMS = 50;
    const query = (a: LuaArgs, i: number, v: { [key: string]: unknown }): RoomQuery => {
      const name = v.name;
      if (typeof name !== 'string' || name.trim() === '') throw new Error(`bad argument #${i} to '${a.name}' (name must be a string)`);
      const q: RoomQuery = { name };
      if (v.lines !== undefined) {
        // An empty Lua table reads as an object.
        const lines = isObject(v.lines) && Object.keys(v.lines).length === 0 ? [] : v.lines;
        if (!Array.isArray(lines) || !lines.every((l) => typeof l === 'string')) throw new Error(`bad argument #${i} to '${a.name}' (lines must be a list of strings)`);
        q.lines = (lines as string[]).slice(0, 100);
      }
      if (v.exits !== undefined) {
        if (typeof v.exits !== 'string') throw new Error(`bad argument #${i} to '${a.name}' (exits must be a string)`);
        q.exits = v.exits;
      }
      if (v.max !== undefined) {
        if (typeof v.max !== 'number' || !(v.max >= 1)) throw new Error(`bad argument #${i} to '${a.name}' (max must be a number from 1)`);
        q.max = Math.min(MAX_ROOMS, Math.floor(v.max));
      }
      return q;
    };

    rt.defineFunction('mapMark', (a) => {
      const o = this.cur(rt);
      const raw = a.table(1);
      let target: MarkTarget;
      if (Array.isArray(raw)) {
        if (!raw.every((r) => typeof r === 'number' && Number.isInteger(r) && r >= 0)) {
          throw new Error(`bad argument #1 to 'mapMark' (a list of room ids or a {name = …} query expected)`);
        }
        target = { rooms: (raw as number[]).slice(0, MARK_ROOMS_MAX) };
      } else target = { query: query(a, 1, raw) };
      const opts = a.count >= 2 && a.type(2) !== 'nil' ? a.table(2) : {};
      if (Array.isArray(opts) && opts.length > 0) throw new Error(`bad argument #2 to 'mapMark' (a table of options expected)`);
      const op = (Array.isArray(opts) ? {} : opts) as { [key: string]: unknown };
      const num = (k: string, def: number, min: number, max: number): number => {
        const v = op[k];
        if (v === undefined) return def;
        if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`bad argument #2 to 'mapMark' (${k} must be a number)`);
        return Math.max(min, Math.min(max, v));
      };
      const bool = (k: string, def: boolean): boolean => (op[k] === undefined ? def : op[k] === true);
      let color = 0xff40ff;
      if (op.color !== undefined) {
        const c = typeof op.color === 'string' ? mudletColor(op.color) : null;
        if (c === null || c < TRUECOLOR) throw new Error(`bad argument #2 to 'mapMark' (color must be a colour name, #rrggbb or r,g,b)`);
        color = c & 0xffffff;
      }
      // 0: until mapUnmark or the script stops (ADR 0077 §B); no fade then.
      const forever = op.duration === 0;
      const duration = forever ? 0 : num('duration', 30, 1, 600);
      const style: MarkStyle = {
        color,
        blink: bool('blink', true),
        fade: forever ? 0 : num('fade', 10, 0, duration),
        arrows: bool('arrows', true),
      };
      if (op.label !== undefined) style.label = String(op.label).slice(0, 40);
      const linger = num('linger', 0, 0, 600);
      if (linger > 0) style.linger = linger;
      if (op.focus !== undefined && typeof op.focus !== 'boolean' && op.focus !== 'move') {
        throw new Error(`bad argument #2 to 'mapMark' (focus must be true, false or "move")`);
      }
      const focus: MarkFocus = op.focus === 'move' ? 'move' : op.focus === true;
      const ref = a.optFunction(3);
      const surf = this.o.map;
      const why = surf ? surf.unavailable() : 'map off';
      const refuse = (reason: string) => {
        if (ref !== null) o.script?.release(ref);
        return rt.multi(null, reason);
      };
      if (why || !surf) return refuse(why ?? 'map off');
      if (o.marks.size >= MAX_MARKS) return refuse(`at most ${MAX_MARKS} marks at a time`);
      let id: number | null = null;
      id = surf.mark(target, style, forever ? Infinity : duration * 1000, focus, {
        marked: (r) => {
          if (ref !== null && !o.dead && id !== null && o.marks.has(id)) this.call(o, ref, r.rooms.length, r.total, r.rooms);
        },
        ended: () => {
          if (id === null || !o.marks.has(id)) return;
          o.marks.delete(id);
          if (ref !== null && !o.dead) o.script?.release(ref);
        },
      });
      if (id === null) return refuse('map off');
      o.marks.set(id, ref);
      return id;
    });

    rt.defineFunction('mapUnmark', (a) => {
      const o = this.cur(rt);
      const id = a.number(1);
      if (!o.marks.has(id)) return false;
      return this.o.map?.unmark(id) ?? false;
    });

    rt.defineFunction('mapFind', (a) => {
      const o = this.cur(rt);
      const raw = a.table(1);
      if (Array.isArray(raw)) throw new Error(`bad argument #1 to 'mapFind' (a {name = …} query expected)`);
      const q = query(a, 1, raw);
      const ref = a.function(2);
      const surf = this.o.map;
      const why = surf ? surf.unavailable() : 'map off';
      if (why || !surf || !surf.find(q, (r) => {
        if (!o.dead) this.call(o, ref, r.rooms, r.total);
        if (!o.dead) o.script?.release(ref);
      })) {
        o.script?.release(ref);
        return rt.multi(null, why ?? 'map off');
      }
      return true;
    });

    /**
     * Sends `q` to the map; `fn` gets the answer (null: the map went
     * away). Returns true, or nil and why ("map off") at once.
     */
    const ask = (o: Owner, ref: LuaRef, q: Parameters<ScriptMapSurface['ask']>[0], fn: (a: MapAnswer | null) => unknown[]) => {
      const surf = this.o.map;
      const why = surf ? surf.unavailable() : 'map off';
      if (why || !surf || !surf.ask(q, (ans) => {
        if (!o.dead) this.call(o, ref, ...fn(ans));
        if (!o.dead) o.script?.release(ref);
      })) {
        o.script?.release(ref);
        return rt.multi(null, why ?? 'map off');
      }
      return true;
    };
    const roomId = (a: LuaArgs): number => {
      const n = a.number(1);
      if (!Number.isInteger(n) || n < 0) throw new Error(`bad argument #1 to '${a.name}' (a room id expected)`);
      return n;
    };

    rt.defineFunction('mapSearch', (a) => {
      const o = this.cur(rt);
      const raw = a.table(1);
      if (Array.isArray(raw)) throw new Error(`bad argument #1 to 'mapSearch' (a {text = …} query expected)`);
      const bad = (why: string) => new Error(`bad argument #1 to 'mapSearch' (${why})`);
      const text = typeof raw.text === 'number' ? String(raw.text) : raw.text;
      if (typeof text !== 'string') throw bad('text must be a string');
      const q: SearchQuery = { text };
      if (raw.field !== undefined) {
        if (typeof raw.field !== 'string' || !(SEARCH_FIELDS as readonly string[]).includes(raw.field)) {
          throw bad(`field must be one of ${SEARCH_FIELDS.map((f) => `"${f}"`).join(', ')}`);
        }
        q.field = raw.field as SearchField;
      }
      for (const k of ['case', 'regex'] as const) {
        const v = raw[k];
        if (v === undefined) continue;
        if (typeof v !== 'boolean') throw bad(`${k} must be true or false`);
        q[k] = v;
      }
      if (raw.max !== undefined) {
        if (typeof raw.max !== 'number' || !(raw.max >= 1)) throw bad('max must be a number from 1');
        q.max = Math.min(SEARCH_MAX, Math.floor(raw.max));
      }
      if ((q.regex ? text : text.trim()) === '') throw bad('text is empty');
      const ref = a.function(2);
      // A bad pattern is the player's typing, not a script bug: nil and why.
      try {
        searchPattern(q);
      } catch (err) {
        o.script?.release(ref);
        return rt.multi(null, `bad regex: ${err instanceof Error ? err.message : String(err)}`);
      }
      return ask(o, ref, { k: 'search', query: q }, (ans) =>
        ans && ans.k === 'search' ? [ans.results, ans.total, ans.here] : [[], 0, null],
      );
    });

    rt.defineFunction('mapPath', (a) => {
      const o = this.cur(rt);
      const room = roomId(a);
      const ref = a.function(2);
      return ask(o, ref, { k: 'path', room }, (ans) =>
        ans && ans.k === 'path' && ans.dirs !== null ? [ans.dirs, ans.steps] : [null],
      );
    });

    rt.defineFunction('mapRoom', (a) => {
      const o = this.cur(rt);
      const room = roomId(a);
      const ref = a.function(2);
      return ask(o, ref, { k: 'room', room }, (ans) => [ans && ans.k === 'room' ? ans.room : null]);
    });
  }

  // ------------------------------------------------------------------ panes

  /** `createPane` and the `Pane` methods (spec §2.10 "Panes", ADR 0053). */
  private definePanes(rt: LuaRuntime): void {
    const id = (): number => ++this.seq;
    /**
     * The pane `self` (argument 1) of the running script, or null when it
     * was closed (`pane:close()`, the user's close cross): method calls on
     * a closed pane do nothing.
     */
    const self = (a: LuaArgs): PaneReg | null => {
      const o = this.cur(rt);
      const p = this.paneHandles.get(a.object(1, cls));
      if (!p) return null;
      if (p.owner !== o) throw new Error(`${a.name}: the pane belongs to another script`);
      return p;
    };
    const row = (a: LuaArgs, i: number): number => {
      const n = a.number(i);
      if (!Number.isInteger(n) || n < 1 || n > MAX_LINES) {
        throw new Error(`bad argument #${i} to '${a.name}' (row must be a whole number from 1 to ${MAX_LINES})`);
      }
      return n - 1;
    };
    const color = (a: LuaArgs, name: string, i = 3): number => {
      const style = parseScriptColor(name);
      const c = style?.fg ?? style?.bg;
      if (c === undefined) throw new Error(`bad argument #${i} to '${a.name}' (unknown colour '${name}')`);
      return c;
    };
    const done = (p: PaneReg): void => p.view.changed();
    const styles = HOVER_STYLES.map((h) => `"${h}"`).join(', ');
    /** A hover style at argument `i` (ADR 0065 round 2). */
    const hoverStyle = (a: LuaArgs, i: number, v: unknown): HoverStyle => {
      if (!isHoverStyle(v)) throw new Error(`bad argument #${i} to '${a.name}' (hover must be one of ${styles})`);
      return v;
    };
    /** The link options table `{hover = …}` at argument `i`, if any. */
    const linkOpts = (a: LuaArgs, i: number): HoverStyle | undefined => {
      if (a.count < i || a.type(i) === 'nil') return undefined;
      const t = a.table(i);
      if (Array.isArray(t) && t.length > 0) throw new Error(`bad argument #${i} to '${a.name}' (a table of options expected)`);
      const o = Array.isArray(t) ? {} : t;
      return o.hover === undefined ? undefined : hoverStyle(a, i, o.hover);
    };

    /** The field `self` (argument 1) of the running script, or null once it is gone. */
    const fieldSelf = (a: LuaArgs): FieldReg | null => {
      const o = this.cur(rt);
      const f = this.fieldHandles.get(a.object(1, fieldCls));
      if (!f) return null;
      if (f.pane.owner !== o) throw new Error(`${a.name}: the field belongs to another script`);
      return f;
    };
    const fieldCls: LuaClass = rt.defineClass('PaneField', {
      focus: (a) => {
        const f = fieldSelf(a);
        if (f) f.pane.view.focusField?.(f.id, false);
      },
      select: (a) => {
        const f = fieldSelf(a);
        if (f) f.pane.view.focusField?.(f.id, true);
      },
      value: (a) => {
        const f = fieldSelf(a);
        return f ? (f.pane.content.field(f.id)?.value ?? null) : null;
      },
      setValue: (a) => {
        const f = fieldSelf(a);
        if (!f) return;
        if (f.pane.content.setFieldValue(f.id, a.string(2))) done(f.pane);
      },
      remove: (a) => {
        const f = fieldSelf(a);
        if (!f) return;
        f.pane.content.removeField(f.id);
        done(f.pane);
      },
    });

    /** The toggle `self` (argument 1) of the running script, or null once it is gone. */
    const toggleSelf = (a: LuaArgs): ToggleReg | null => {
      const o = this.cur(rt);
      const t = this.toggleHandles.get(a.object(1, toggleCls));
      if (!t) return null;
      if (t.pane.owner !== o) throw new Error(`${a.name}: the toggle belongs to another script`);
      return t;
    };
    const toggleCls: LuaClass = rt.defineClass('PaneToggle', {
      checked: (a) => toggleSelf(a)?.checked ?? null,
      set: (a) => {
        const t = toggleSelf(a);
        if (a.type(2) !== 'boolean') throw new Error(`bad argument #2 to '${a.name}' (boolean expected, got ${a.type(2)})`);
        if (t) this.setToggle(t, a.boolean(2));
      },
      remove: (a) => {
        const t = toggleSelf(a);
        if (!t) return;
        // Dropping its link releases it (onDrop); the cells are blanked.
        const p = t.pane;
        p.content.removeLink(t.id);
        p.content.setText(t.row, t.col, plain(' '.repeat(t.len)));
        done(p);
      },
    });
    /** `pane:setCheckbox` / `pane:setRadio` (ADR 0077 §B). */
    const toggle = (kind: ToggleReg['kind']) => (a: LuaArgs) => {
      const p = self(a);
      if (!p) return null;
      const r = row(a, 2);
      const col = a.number(3);
      if (!Number.isInteger(col) || col < 1) throw new Error(`bad argument #3 to '${a.name}' (column must be a whole number from 1)`);
      const t = a.count >= 4 && a.type(4) !== 'nil' ? a.table(4) : {};
      if (Array.isArray(t) && t.length > 0) throw new Error(`bad argument #4 to '${a.name}' (a table of options expected)`);
      const o = (Array.isArray(t) ? {} : t) as { [key: string]: unknown };
      const str = (k: string): string | undefined => {
        const v = o[k];
        if (v === undefined) return undefined;
        if (typeof v !== 'string' && typeof v !== 'number') throw new Error(`bad argument #4 to '${a.name}' (${k} must be a string)`);
        return String(v);
      };
      const label = str('label') ?? '';
      const hint = str('hint') ?? '';
      if (o.checked !== undefined && typeof o.checked !== 'boolean') throw new Error(`bad argument #4 to '${a.name}' (checked must be true or false)`);
      let group = '';
      let value: unknown = null;
      if (kind === 'radio') {
        group = str('group') ?? '';
        if (group === '') throw new Error(`bad argument #4 to '${a.name}' (group must be a string)`);
        value = o.value === undefined ? label : o.value;
        if (typeof value === 'object' && value !== null) throw new Error(`bad argument #4 to '${a.name}' (value must be a string, number or boolean)`);
      }
      const checked = o.checked === true;
      const text = parseCecho(`${toggleMarker(kind, checked)}${label === '' ? '' : ` ${label}`}`, SHADES);
      const len = Math.max(3, text.text.indexOf('\n') < 0 ? text.text.length : text.text.indexOf('\n'));
      const n = id();
      const reg: ToggleReg = { pane: p, id: n, kind, row: r, col: col - 1, len, checked, group, value, change: null };
      reg.change = a.count >= 4 && a.type(4) === 'table' ? a.fieldFunction(4, 'onChange') : null;
      try {
        p.content.setText(r, col - 1, text);
        p.toggles.set(n, reg);
        this.toggleHandles.set(n, reg);
        p.content.addLink(r, col - 1, len, n, hint);
      } catch (err) {
        this.releaseToggle(reg);
        throw new Error(`bad argument #3 to '${a.name}' (${err instanceof Error ? err.message : String(err)})`);
      }
      if (kind === 'radio' && checked) this.setToggle(reg, true);
      done(p);
      return rt.object(toggleCls, n);
    };

    const cls: LuaClass = rt.defineClass('Pane', {
      clear: (a) => {
        const p = self(a);
        if (!p) return;
        p.content.clear();
        done(p);
      },
      echo: (a) => {
        const p = self(a);
        if (!p) return;
        p.content.append(plain(a.string(2)));
        done(p);
      },
      cecho: (a) => {
        const p = self(a);
        if (!p) return;
        p.content.append(parseCecho(a.string(2), SHADES));
        done(p);
      },
      setLine: (a) => {
        const p = self(a);
        if (!p) return;
        p.content.setLine(row(a, 2), parseCecho(a.optString(3, ''), SHADES));
        done(p);
      },
      gauge: (a) => {
        const p = self(a);
        if (!p) return;
        const r = row(a, 2);
        const t = a.table(3);
        if (Array.isArray(t)) throw new Error(`bad argument #3 to '${a.name}' (a table with value and max expected)`);
        const num = (k: string, def: number): number => {
          const v = t[k];
          if (v === undefined) return def;
          if (typeof v !== 'number') throw new Error(`bad argument #3 to '${a.name}' (${k} must be a number)`);
          return v;
        };
        const bad = (msg: string): Error => new Error(`bad argument #3 to '${a.name}' (${msg})`);
        const label = t.label;
        const c = t.color;
        const g: PaneGauge = {
          value: num('value', 0),
          max: num('max', 100),
          label: typeof label === 'string' || typeof label === 'number' ? String(label) : '',
          ...(typeof c === 'string' ? { color: color(a, c) } : {}),
        };
        // Part of a row (ADR 0090): from `col`, `width` cells.
        const partial = t.col !== undefined || t.width !== undefined;
        if (t.col !== undefined) {
          const n = t.col;
          if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > MAX_LINE_CELLS) throw bad(`col must be a whole number from 1 to ${MAX_LINE_CELLS}`);
          g.col = n - 1;
        }
        if (t.width !== undefined) {
          const n = t.width;
          if (typeof n !== 'number' || !Number.isInteger(n) || n < 1) throw bad('width must be a whole number from 1');
          g.width = n;
        }
        if (t.align !== undefined && t.align !== 'center') {
          if (t.align !== 'left' && t.align !== 'right') throw bad('align must be "center", "left" or "right"');
          g.align = t.align;
        }
        if (t.track !== undefined) {
          if (t.track === false) g.track = false;
          else if (typeof t.track === 'string') g.track = color(a, t.track);
          else throw bad('track must be a colour or false');
        }
        if (partial) p.content.addGauge(r, g);
        else p.content.setGauge(r, g);
        done(p);
      },
      cechoLink: (a) => {
        const p = self(a);
        if (!p) return;
        const text = parseCecho(a.string(2), SHADES);
        const ref = a.function(3);
        const hint = a.optString(4, '');
        let hover: HoverStyle | undefined;
        try {
          hover = linkOpts(a, 5);
        } catch (err) {
          p.owner.script?.release(ref);
          throw err;
        }
        const n = id();
        p.links.set(n, ref);
        p.content.appendLink(text, n, hint, hover);
        done(p);
      },
      setLink: (a) => {
        const p = self(a);
        if (!p) return;
        const r = row(a, 2);
        const col = a.number(3);
        const len = a.number(4);
        if (!Number.isInteger(col) || col < 1) throw new Error(`bad argument #3 to '${a.name}' (column must be a whole number from 1)`);
        if (!Number.isInteger(len) || len < 1) throw new Error(`bad argument #4 to '${a.name}' (length must be a whole number from 1)`);
        // No function: a tooltip only (ADR 0056).
        const ref = a.optFunction(5);
        const hint = a.optString(6, '');
        let hover: HoverStyle | undefined;
        try {
          hover = linkOpts(a, 7);
        } catch (err) {
          if (ref !== null) p.owner.script?.release(ref);
          throw err;
        }
        const n = id();
        if (ref !== null) p.links.set(n, ref);
        try {
          p.content.addLink(r, col - 1, len, n, hint, ref === null, hover);
        } catch (err) {
          p.links.delete(n);
          if (ref !== null) p.owner.script?.release(ref);
          throw new Error(`bad argument #3 to '${a.name}' (${err instanceof Error ? err.message : String(err)})`);
        }
        done(p);
      },
      setGrip: (a) => {
        const p = self(a);
        // No row (nil): the grip goes (ADR 0065 round 1).
        if (a.count < 2 || a.type(2) === 'nil') {
          if (!p) return;
          p.content.setGrip(null);
          done(p);
          return;
        }
        const r = row(a, 2);
        const col = a.number(3);
        const len = a.count >= 4 && a.type(4) !== 'nil' ? a.number(4) : 1;
        if (!Number.isInteger(col) || col < 1) throw new Error(`bad argument #3 to '${a.name}' (column must be a whole number from 1)`);
        if (!Number.isInteger(len) || len < 1) throw new Error(`bad argument #4 to '${a.name}' (length must be a whole number from 1)`);
        if (!p) return;
        try {
          p.content.setGrip({ row: r, col: col - 1, len });
        } catch (err) {
          throw new Error(`bad argument #3 to '${a.name}' (${err instanceof Error ? err.message : String(err)})`);
        }
        done(p);
      },
      setHover: (a) => {
        const p = self(a);
        // nil: back to the default band.
        const style = a.count < 2 || a.type(2) === 'nil' ? 'band' : hoverStyle(a, 2, a.string(2));
        if (!p) return;
        p.content.setHover(style);
        done(p);
      },
      setText: (a) => {
        const p = self(a);
        if (!p) return;
        const r = row(a, 2);
        const col = a.number(3);
        if (!Number.isInteger(col) || col < 1) throw new Error(`bad argument #3 to '${a.name}' (column must be a whole number from 1)`);
        try {
          p.content.setText(r, col - 1, parseCecho(a.string(4), SHADES));
        } catch (err) {
          throw new Error(`bad argument #2 to '${a.name}' (${err instanceof Error ? err.message : String(err)})`);
        }
        done(p);
      },
      setInput: (a) => {
        const p = self(a);
        if (!p) return null;
        const r = row(a, 2);
        const col = a.number(3);
        const len = a.number(4);
        if (!Number.isInteger(col) || col < 1) throw new Error(`bad argument #3 to '${a.name}' (column must be a whole number from 1)`);
        if (!Number.isInteger(len) || len < 1) throw new Error(`bad argument #4 to '${a.name}' (length must be a whole number from 1)`);
        const opts: { value?: string; placeholder?: string; maxLength?: number; keys?: string[] } = {};
        const has = a.count >= 5 && a.type(5) !== 'nil';
        if (has) {
          const t = a.table(5);
          if (Array.isArray(t) && t.length > 0) throw new Error(`bad argument #5 to '${a.name}' (a table of options expected)`);
          const o = Array.isArray(t) ? {} : t;
          const text = (k: 'value' | 'placeholder'): void => {
            const v = o[k];
            if (v === undefined) return;
            if (typeof v !== 'string' && typeof v !== 'number') throw new Error(`bad argument #5 to '${a.name}' (${k} must be a string)`);
            opts[k] = String(v);
          };
          text('value');
          text('placeholder');
          if (o.maxLength !== undefined) {
            if (typeof o.maxLength !== 'number' || !Number.isFinite(o.maxLength) || o.maxLength < 1) {
              throw new Error(`bad argument #5 to '${a.name}' (maxLength must be a number from 1)`);
            }
            opts.maxLength = o.maxLength;
          }
          // More keys for onKey, such as the script's own toggle key (ADR 0055 addendum).
          if (o.keys !== undefined) {
            const bad = `bad argument #5 to '${a.name}' (keys must be a list of key names)`;
            if (!Array.isArray(o.keys)) throw new Error(bad);
            opts.keys = o.keys.map((k) => {
              const key = typeof k === 'string' ? normalizeKey(k) : null;
              if (!key) throw new Error(typeof k === 'string' ? `bad argument #5 to '${a.name}' (unknown key '${k}')` : bad);
              return key;
            });
          }
        }
        const n = id();
        const f: FieldReg = { pane: p, id: n, submit: null, cancel: null, change: null, key: null, blur: null };
        try {
          if (has) {
            f.submit = a.fieldFunction(5, 'onSubmit');
            f.cancel = a.fieldFunction(5, 'onCancel');
            f.change = a.fieldFunction(5, 'onChange');
            f.key = a.fieldFunction(5, 'onKey');
            f.blur = a.fieldFunction(5, 'onBlur');
          }
          p.content.addField(r, col - 1, len, n, opts);
        } catch (err) {
          this.releaseField(f);
          throw err instanceof RangeError ? new Error(`bad argument #3 to '${a.name}' (${err.message})`) : err;
        }
        p.fields.set(n, f);
        this.fieldHandles.set(n, f);
        done(p);
        return rt.object(fieldCls, n);
      },
      setCheckbox: (a) => toggle('checkbox')(a),
      setRadio: (a) => toggle('radio')(a),
      size: (a) => {
        const { cols, rows } = self(a)?.view.size() ?? { cols: 0, rows: 0 };
        return rt.multi(rows, cols);
      },
      onResize: (a) => {
        const p = self(a);
        const ref = a.optFunction(2);
        if (!p) {
          if (ref !== null) this.cur(rt).script?.release(ref);
          return;
        }
        if (p.resize !== null) p.owner.script?.release(p.resize);
        p.resize = ref;
      },
      onWheel: (a) => {
        const p = self(a);
        const ref = a.optFunction(2);
        if (!p) {
          if (ref !== null) this.cur(rt).script?.release(ref);
          return;
        }
        if (p.wheel !== null) p.owner.script?.release(p.wheel);
        p.wheel = ref;
        // The surface listens (non-passive) only while there is a handler.
        p.view.wheel?.(ref !== null);
      },
      onClose: (a) => {
        const p = self(a);
        const ref = a.optFunction(2);
        if (!p) {
          if (ref !== null) this.cur(rt).script?.release(ref);
          return;
        }
        if (p.onClose !== null) p.owner.script?.release(p.onClose);
        p.onClose = ref;
      },
      theme: (a) => {
        const p = self(a);
        return p ? themeTable(this.themeOf(p)) : null;
      },
      fillColor: (a) => {
        const p = self(a);
        const c = color(a, a.string(2), 2);
        return p ? themeFill(this.themeOf(p), c) : null;
      },
      onTheme: (a) => {
        const p = self(a);
        const ref = a.optFunction(2);
        if (!p) {
          if (ref !== null) this.cur(rt).script?.release(ref);
          return;
        }
        if (p.theme !== null) p.owner.script?.release(p.theme);
        p.theme = ref;
      },
      show: (a) => self(a)?.view.setOn(true),
      hide: (a) => self(a)?.view.setOn(false),
      visible: (a) => self(a)?.view.isOn() ?? false,
      setTitle: (a) => {
        const p = self(a);
        if (!p) return;
        p.content.setTitle(a.string(2));
        done(p);
        this.schedulePanes();
      },
      dock: (a) => {
        const p = self(a);
        if (!p) return null;
        return p.temporary ? 'float' : (p.view.dock?.() ?? null);
      },
      wantSize: (a) => {
        const p = self(a);
        const whole = (i: number, max: number): number => {
          const n = a.number(i);
          if (!Number.isFinite(n) || n < 1) throw new Error(`bad argument #${i} to '${a.name}' (a size from 1 expected)`);
          return Math.min(max, Math.round(n));
        };
        const rows = whole(2, PANE_MAX_ROWS);
        const cols = a.count >= 3 && a.type(3) !== 'nil' ? whole(3, PANE_MAX_COLS) : undefined;
        if (!p || p.temporary) return false;
        return p.view.want?.(rows, cols) ?? false;
      },
      close: (a) => {
        const p = self(a);
        if (p) this.closePane(p);
      },
    });

    rt.defineFunction('createPane', (a) => {
      const o = this.cur(rt);
      const t = a.table(1);
      if (Array.isArray(t)) throw new Error(`bad argument #1 to 'createPane' (a table with id expected)`);
      const name = t.id;
      if (typeof name !== 'string' || !SCRIPT_PANE_NAME.test(name)) {
        throw new Error(`bad argument #1 to 'createPane' (id must be 1 to 32 letters, digits, _ or -)`);
      }
      const title = t.title === undefined ? undefined : String(t.title);
      const temporary = t.temporary;
      if (temporary !== undefined && typeof temporary !== 'boolean') {
        throw new Error(`bad argument #1 to 'createPane' (temporary must be true or false)`);
      }
      const at = (t.at ?? 'center') as TempPaneAt;
      if (!TEMP_PANE_AT.includes(at)) {
        throw new Error(`bad argument #1 to 'createPane' (at must be one of ${TEMP_PANE_AT.map((x) => `"${x}"`).join(', ')})`);
      }
      // A tiled group of temporary panes (ADR 0053 round 8 addendum).
      let group: { key: string; cols: number } | undefined;
      if (t.group !== undefined) {
        if (typeof t.group !== 'string' || !SCRIPT_PANE_NAME.test(t.group)) {
          throw new Error(`bad argument #1 to 'createPane' (group must be 1 to 32 letters, digits, _ or -)`);
        }
        if (temporary !== true) throw new Error(`bad argument #1 to 'createPane' (group is for temporary panes)`);
        const grid = t.grid;
        let cols = 2;
        if (grid !== undefined) {
          const gc = typeof grid === 'object' && grid !== null && !Array.isArray(grid) ? (grid as { cols?: unknown }).cols : undefined;
          if (typeof gc !== 'number' || !Number.isFinite(gc) || gc < 1) throw new Error(`bad argument #1 to 'createPane' (grid must be {cols = n})`);
          cols = Math.min(8, Math.floor(gc));
        }
        group = { key: `${o.name}/${t.group}`, cols };
      }
      const anchor = t.anchor ?? 'bottom';
      if (anchor !== 'top' && anchor !== 'bottom') {
        throw new Error(`bad argument #1 to 'createPane' (anchor must be "top" or "bottom")`);
      }
      // The short name (getPanes) and the frame (ADR 0065).
      let short: string | undefined;
      if (t.short !== undefined) {
        short = typeof t.short === 'string' || typeof t.short === 'number' ? String(t.short).trim() : '';
        if (short.length < 1 || short.length > 8) throw new Error(`bad argument #1 to 'createPane' (short must be 1 to 8 characters)`);
      }
      const border = t.border;
      if (border !== undefined && typeof border !== 'boolean') {
        throw new Error(`bad argument #1 to 'createPane' (border must be true or false)`);
      }
      // No close cross on hover (ADR 0084 addendum): a bar whose last cells are buttons.
      const cross = t.cross;
      if (cross !== undefined && typeof cross !== 'boolean') {
        throw new Error(`bad argument #1 to 'createPane' (cross must be true or false)`);
      }
      if (cross === false && temporary === true) {
        throw new Error(`bad argument #1 to 'createPane' (a temporary pane always has its close cross)`);
      }
      // `tooltip` (the name tag, ADR 0087 addendum) is accepted and has no
      // effect: the name tag is gone (ADR 0095 round 3), old scripts still run.
      // No outline on a hover over the borderless pane (ADR 0084 addendum 2); on by default.
      const outline = t.outline;
      if (outline !== undefined && typeof outline !== 'boolean') {
        throw new Error(`bad argument #1 to 'createPane' (outline must be true or false)`);
      }
      const lane = t.lane;
      if (lane !== undefined && lane !== 'own') throw new Error(`bad argument #1 to 'createPane' (lane must be "own")`);
      const dock = t.dock ?? 'right';
      if (dock !== 'float' && !DOCK_IDS.includes(dock as DockId)) {
        throw new Error(`bad argument #1 to 'createPane' (dock must be right, left, top, bottom or float)`);
      }
      if (lane !== undefined && (dock === 'float' || temporary === true)) {
        throw new Error(`bad argument #1 to 'createPane' (lane is for a pane in a dock)`);
      }
      const old = o.panes.get(name);
      if (old) {
        // Reload-safe: the same pane again (a new title and short name apply).
        if (title !== undefined) {
          old.content.setTitle(title);
          done(old);
        }
        if (short !== undefined) old.short = short;
        if (
          (cross !== undefined && old.content.cross !== cross) ||
          (outline !== undefined && old.content.outline !== outline)
        ) {
          if (cross !== undefined) old.content.cross = cross;
          if (outline !== undefined) old.content.outline = outline;
          old.content.version++;
          old.view.changed();
        }
        this.schedulePanes();
        return rt.object(cls, old.handle);
      }
      const size = (k: 'rows' | 'cols', def: number, max: number): number => {
        const v = t[k];
        if (v === undefined) return def;
        if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`bad argument #1 to 'createPane' (${k} must be a number)`);
        return Math.max(1, Math.min(max, Math.round(v)));
      };
      const rows = size('rows', PANE_DEFAULT_ROWS, PANE_MAX_ROWS);
      const cols = size('cols', PANE_DEFAULT_COLS, PANE_MAX_COLS);
      const temp = temporary === true;
      const pid = temp ? tempPaneId(o.name, name) : scriptPaneId(o.name, name);
      const handle = id();
      const reg = {
        owner: o,
        handle,
        name,
        id: pid,
        temporary: temp,
        short: short ?? null,
        onClose: null,
        links: new Map(),
        resize: null,
        wheel: null,
        theme: null,
        lastSize: '',
        fields: new Map(),
        toggles: new Map(),
      } as unknown as PaneReg;
      reg.content = new PaneContent(title ?? name, {
        anchor,
        ...(cross === false ? { cross: false } : {}),
        ...(outline === false ? { outline: false } : {}),
        onDrop: (n) => {
          const tg = reg.toggles.get(n);
          if (tg) this.releaseToggle(tg);
          const ref = reg.links.get(n);
          if (ref === undefined) return;
          reg.links.delete(n);
          o.script?.release(ref);
        },
        onDropField: (n) => {
          const f = reg.fields.get(n);
          if (f) this.releaseField(f);
        },
      });
      const events = {
        onLink: (n: number) => this.onPaneLink(reg, n),
        onResize: (c: number, r: number) => this.onPaneResize(reg, c, r),
        onWheel: (dx: number, dy: number) => this.onPaneWheel(reg, dx, dy),
        onClose: () => this.onPaneClosed(reg),
        onField: (n: number, e: FieldEvent) => this.onPaneField(reg, n, e),
        onTheme: () => this.onPaneTheme(reg),
      };
      const place: ScriptPanePlace = { dock: dock as DockId | 'float', rows, cols };
      if (border !== undefined) place.border = border;
      if (lane === 'own') place.lane = 'own';
      const tmp: { rows: number; cols: number; at?: TempPaneAt; group?: { key: string; cols: number } } = { rows, cols };
      if (at !== 'center') tmp.at = at;
      if (group) tmp.group = group;
      const spec = temp ? { id: pid, place, temporary: tmp } : { id: pid, place };
      reg.view = this.o.panes?.open(spec, reg.content, events) ?? headlessView();
      o.panes.set(name, reg);
      this.paneHandles.set(handle, reg);
      this.schedulePanes();
      return rt.object(cls, handle);
    });

    rt.defineFunction('getPanes', () => this.paneList(this.cur(rt)));

    rt.defineFunction('setPaneOn', (a) => {
      this.cur(rt);
      const id = a.string(1);
      if (a.type(2) !== 'boolean') throw new Error(`bad argument #2 to 'setPaneOn' (boolean expected, got ${a.type(2)})`);
      const on = a.boolean(2);
      const known = isBuiltinPaneId(id) || (isScriptPaneId(id) && this.scriptPaneRegs().has(id));
      if (!known) return false;
      const surf = this.o.panes;
      if (surf?.setOn) return surf.setOn(id, on);
      const p = this.scriptPaneRegs().get(id as PaneId);
      if (!p) return false;
      p.view.setOn(on);
      return true;
    });
  }

  /**
   * Closes pane `p` (`pane:close()`, or the user closed a temporary pane):
   * it leaves the screen, its functions are released and its methods do
   * nothing from now on; `createPane` with its id makes a new one. An
   * ordinary pane's place and toggles stay in the settings.
   */
  private closePane(p: PaneReg): void {
    if (this.paneHandles.get(p.handle) !== p) return;
    this.paneHandles.delete(p.handle);
    if (!p.temporary) this.schedulePanes();
    if (p.owner.panes.get(p.name) === p) p.owner.panes.delete(p.name);
    const s = p.owner.script;
    for (const ref of p.links.values()) s?.release(ref);
    p.links.clear();
    if (p.resize !== null) s?.release(p.resize);
    p.resize = null;
    if (p.wheel !== null) s?.release(p.wheel);
    p.wheel = null;
    if (p.theme !== null) s?.release(p.theme);
    p.theme = null;
    if (p.onClose !== null) s?.release(p.onClose);
    p.onClose = null;
    for (const f of [...p.fields.values()]) this.releaseField(f);
    for (const t of [...p.toggles.values()]) this.releaseToggle(t);
    p.view.close();
  }

  /** Forgets field `f` and releases its functions. */
  private releaseField(f: FieldReg): void {
    if (f.pane.fields.get(f.id) === f) f.pane.fields.delete(f.id);
    if (this.fieldHandles.get(f.id) === f) this.fieldHandles.delete(f.id);
    const s = f.pane.owner.script;
    for (const ref of [f.submit, f.cancel, f.change, f.key, f.blur]) if (ref !== null) s?.release(ref);
    f.submit = f.cancel = f.change = f.key = f.blur = null;
  }

  /** Forgets toggle `t` and releases its function. */
  private releaseToggle(t: ToggleReg): void {
    if (t.pane.toggles.get(t.id) === t) t.pane.toggles.delete(t.id);
    if (this.toggleHandles.get(t.id) === t) this.toggleHandles.delete(t.id);
    if (t.change !== null) t.pane.owner.script?.release(t.change);
    t.change = null;
  }

  /**
   * Sets toggle `t` and redraws its marker; a radio set on unsets the
   * others of its group in the pane. True when it changed.
   */
  private setToggle(t: ToggleReg, on: boolean): boolean {
    const p = t.pane;
    if (p.toggles.get(t.id) !== t) return false;
    let changed = false;
    if (t.kind === 'radio' && on) {
      for (const o of p.toggles.values()) {
        if (o === t || o.kind !== 'radio' || o.group !== t.group || !o.checked) continue;
        o.checked = false;
        p.content.setText(o.row, o.col, plain(toggleMarker(o.kind, false)));
        changed = true;
      }
    }
    if (t.checked !== on) {
      t.checked = on;
      p.content.setText(t.row, t.col, plain(toggleMarker(t.kind, on)));
      changed = true;
    }
    if (changed) p.view.changed();
    return changed;
  }

  /** A click on a toggle: a checkbox flips, a radio is chosen; onChange(checked) / onChange(value). */
  private onToggle(t: ToggleReg): void {
    const p = t.pane;
    if (t.kind === 'radio') {
      if (t.checked) return;
      this.setToggle(t, true);
      if (t.change !== null) this.call(p.owner, t.change, t.value);
      return;
    }
    this.setToggle(t, !t.checked);
    if (t.change !== null) this.call(p.owner, t.change, t.checked);
  }

  /** A text field changed, was submitted or cancelled, or got a key (ADR 0055). */
  private onPaneField(p: PaneReg, n: number, e: FieldEvent): void {
    const f = p.fields.get(n);
    if (!f || p.owner.dead || this.paneHandles.get(p.handle) !== p) return;
    if (e.type === 'change' || e.type === 'submit' || e.type === 'blur') {
      if (p.content.setFieldValue(n, e.text)) p.view.changed();
    }
    const ref =
      e.type === 'change' ? f.change : e.type === 'submit' ? f.submit : e.type === 'cancel' ? f.cancel : e.type === 'blur' ? f.blur : f.key;
    if (ref === null) return;
    if (e.type === 'key') this.call(p.owner, ref, e.key);
    else if (e.type === 'cancel') this.call(p.owner, ref);
    else this.call(p.owner, ref, p.content.field(n)?.value ?? e.text);
  }

  /** The user closed a temporary pane with its cross: close it, then call its `onClose` handler. */
  private onPaneClosed(p: PaneReg): void {
    if (p.owner.dead || this.paneHandles.get(p.handle) !== p) return;
    const ref = p.onClose;
    p.onClose = null;
    this.closePane(p);
    if (ref !== null) {
      this.call(p.owner, ref);
      if (!p.owner.dead) p.owner.script?.release(ref);
    }
  }

  private onPaneLink(p: PaneReg, n: number): void {
    if (p.owner.dead || this.paneHandles.get(p.handle) !== p) return;
    const t = p.toggles.get(n);
    if (t) {
      this.onToggle(t);
      return;
    }
    const ref = p.links.get(n);
    if (ref === undefined) return;
    this.call(p.owner, ref);
  }

  private onPaneResize(p: PaneReg, cols: number, rows: number): void {
    if (cols <= 0 || rows <= 0 || p.owner.dead) return;
    const key = `${cols}x${rows}`;
    if (key === p.lastSize) return;
    p.lastSize = key;
    if (p.resize !== null) this.call(p.owner, p.resize, rows, cols);
  }

  /** Pane `p`'s colours now; without a surface (tests, the bench), the default settings'. */
  private themeOf(p: PaneReg): PaneTheme {
    return p.view.theme?.() ?? paneTheme(DEFAULT_SETTINGS, p.id, false);
  }

  /** Pane `p`'s colours changed: its `onTheme` handler gets the new theme (ADR 0090). */
  private onPaneTheme(p: PaneReg): void {
    const ref = p.theme;
    if (ref === null || p.owner.dead || this.paneHandles.get(p.handle) !== p) return;
    this.call(p.owner, ref, themeTable(this.themeOf(p)));
  }

  /** The wheel over pane `p`, in whole cells: true when its handler consumed it (returned true). */
  private onPaneWheel(p: PaneReg, dx: number, dy: number): boolean {
    const ref = p.wheel;
    if (ref === null || p.owner.dead || this.paneHandles.get(p.handle) !== p) return false;
    const r = this.call(p.owner, ref, dx, dy);
    return r?.ok === true && r.value === true;
  }

  private onTrigger(o: Owner, ref: LuaRef, ctx: MatchContext): void {
    const s = o.script;
    if (!s || o.dead) return;
    s.setEnv('matches', ctx.args);
    s.setEnv('line', ctx.line?.text ?? ctx.args[0] ?? '');
    const prev = this.triggerLine;
    this.triggerLine = ctx.line ?? null;
    try {
      this.call(o, ref);
    } finally {
      this.triggerLine = prev;
    }
  }

  /** The game line the running trigger matched (`copy2cecho`). */
  private triggerLine: { text: string; runs: readonly StyleRun[]; prompt?: boolean; tags?: readonly XmlSpan[] } | null = null;

  /** False (the alias did not take the command) only when the handler returned false. */
  private onAlias(o: Owner, ref: LuaRef, ctx: MatchContext): boolean {
    const s = o.script;
    if (!s || o.dead) return false;
    const input = ctx.input ?? ctx.args[0] ?? '';
    s.setEnv('matches', ctx.args);
    s.setEnv('line', input);
    s.setEnv('command', input);
    const r = this.call(o, ref);
    return !(r?.ok && r.value === false);
  }

  private onTimer(o: Owner, n: number): void {
    const t = o.timers.get(n);
    if (!t || o.dead) return;
    if (t.kind === 'delay') o.timers.delete(n);
    this.call(o, t.ref);
    if (t.kind === 'delay' && !o.dead) o.script?.release(t.ref);
  }

  private onKey(key: string): void {
    const list = this.keyBindings.get(key);
    const b = list?.[list.length - 1];
    if (b) this.call(b.owner, b.ref);
  }

  private unbindKey(key: string, o: Owner, id: number): void {
    const list = (this.keyBindings.get(key) ?? []).filter((b) => !(b.owner === o && b.id === id));
    if (list.length > 0) {
      this.keyBindings.set(key, list);
      setLiveScriptKey(key, list[list.length - 1]!.owner.name);
      return;
    }
    this.keyBindings.delete(key);
    this.engine.scripts.remove('macro', key);
    setLiveScriptKey(key, null);
  }
}

/** `message` with `name: ` in front unless it already names the script. */
function withName(name: string, message: string): string {
  return message.startsWith(name + ':') ? message : `${name}: ${message}`;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** The fields that have a value. */
function known(m: ReadonlyMap<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of m) if (v !== null) out[k] = v;
  return out;
}

function vital(v: { value: number | null; max: number | null; word: string | null }): Record<string, unknown> {
  return { value: v.value ?? undefined, max: v.max ?? undefined, word: v.word ?? undefined };
}

/**
 * `pane:theme()` (ADR 0090): `light`, the pane's background `bg`, the text
 * colour `fg` of uncoloured text, and `shades` by their `<@role>` names,
 * every colour as `#rrggbb`.
 */
function themeTable(t: PaneTheme): Record<string, unknown> {
  const shades: Record<string, string> = {};
  for (const [tag, role] of Object.entries(SHADE_TAGS)) shades[tag] = hex6(t.ramp[role]);
  return { light: t.light, bg: hex6(t.bg), fg: hex6(t.fg), shades };
}

/** A pane without a surface (tests, the bench): content only, never shown. */
function headlessView(): ScriptPaneView {
  let on = true;
  return {
    changed: () => {},
    setOn: (v) => (on = v),
    isOn: () => on,
    size: () => ({ cols: 0, rows: 0 }),
    close: () => {},
  };
}

async function defaultLoadRuntime(): Promise<LuaRuntime> {
  const { loadLuaRuntime } = await import('../lua');
  return loadLuaRuntime();
}

/**
 * `text` with its style runs as cecho text (`copy2cecho`): colours as
 * `<ansi_N>` / `<#rrggbb>` (background after a colon), `<b>`, `<i>`, `<u>`,
 * `<reset>` between runs. A literal `<…>` in the text that is also a tag
 * would be read as one; game text has none in practice.
 */
export function toCecho(text: string, runs: readonly StyleRun[]): string {
  if (runs.length === 0) return text;
  let out = '';
  let pos = 0;
  for (const r of runs) {
    if (r.start > pos) out += text.slice(pos, r.start);
    const s = Math.max(pos, r.start);
    if (r.end <= s) continue;
    let tag = '';
    if (r.fg !== undefined || r.bg !== undefined) {
      tag += `<${r.fg !== undefined ? cechoColorName(r.fg) : ''}${r.bg !== undefined ? ':' + cechoColorName(r.bg) : ''}>`;
    }
    if (r.bold) tag += '<b>';
    if (r.italic) tag += '<i>';
    if (r.underline) tag += '<u>';
    out += tag + text.slice(s, r.end) + (tag ? '<reset>' : '');
    pos = r.end;
  }
  return out + text.slice(pos);
}

/** False when `v` holds a number that is not finite (`math.huge`, `0/0`) anywhere: the store's values are synced as JSON. */
export function finiteValue(v: unknown, depth = 0): boolean {
  if (typeof v === 'number') return Number.isFinite(v);
  if (!v || typeof v !== 'object' || depth > 64) return true;
  for (const x of Array.isArray(v) ? v : Object.values(v)) if (!finiteValue(x, depth + 1)) return false;
  return true;
}
