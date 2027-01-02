// Application shell (spec §2.1, §2.2): wires the layers together and owns
// the built-in commands.
//
//   socket → Session (telnet, GMCP, keep-alive) → LineAssembler → InfoPoll → bus
//   bus → AppStatus, Recorder, ScriptEngine → text.display → OutputPane
//   InputPane → ScriptEngine (aliases, # commands, client commands)
//             → Session.sendCommand
//   InputPane keydown → macro → ScriptEngine (synchronously, no await)
//
// InfoPoll (stage 77, ADR 0166) takes the hidden `info` poll's answer out
// before the bus. A log player has none.
//
// Script engine (ADR 0015): the selected profile is loaded at start-up (so
// an offline replay runs it too) and again whenever a live session starts.
// `applyProfile(text)` swaps it atomically; the profile editor applies
// through `commitProfile` (ADR 0105), in place while it stays open. Settings
// typed on the input line, and declared variables a script sets, are
// written to the stored profile (src/app/writeback.ts, ADR 0038).
// Password mode bypasses the engine (InputPane sends secrets directly).
//
// The screen is the Cockpit view (src/layout/cockpit.ts): the output pane
// sits in its game slot, the input pane in its input slot, and the side
// panes in the docks, laid out from the settings (ADR 0010, ADR 0012).
//
// `app.status` is the read-only status observable (connection, character,
// Link, capture, XML) for the menu bar's tooltips and the phone's menu
// sheet. Its text form is also kept
// in `data-status` on the app element for the browser tests.
//
// Live vs replay
// --------------
// A replay (`#replay`, `?fixture=`) runs through the same Session with a
// ReplaySocket. It is never captured: every `conn.state` of a replay
// carries `replay: true` and the Recorder never starts a run for it. A log
// with recorded GMCP (ADR 0016) reaches `playing` from its recorded
// `Char.Name`, so the side panes are active and fill as in the live game; a
// Cockpit log without GMCP stays in `login`. `status.replay` is true
// meanwhile.
//
// Runs (ADR 0018): `runEvents` (src/runs/events.ts) derives the run events
// from the bus and the death lines (a system rule) in every connection,
// replays included, and emits the `◆ KILL/PKILL/DEATH` UI lines; the
// recorder persists them for recorded runs. `app.runs` (LiveRuns) is the
// live run for the Statistics pane, the Exit rating and the phone's ESC
// menu.
//
// Side panes get a `PaneContext` (src/panes/context.ts) built here: the bus,
// the settings, the cells, a frame scheduler, the session as sender and a
// lazy IndexedDB opener. App also announces the screen settings as
// `view.settings` (at start and on change) for the run capture.
//
// After a replay, or when the page was opened in an offline mode (`?replay`,
// `?fixture=`, `?bench`), Enter on a closed connection does not connect to
// MUME; `#connect` does. After a live disconnect, Enter reconnects.
//
// User scripts (ADR 0051): with a script library (`scripts`), the script
// host (src/scripts/host.ts, a lazy chunk, with the Lua runtime behind it)
// is loaded once any script is enabled, or on the first `#script` / `#lua`
// command. It follows the library from then on. Player Apps run no scripts.
// A small GmcpCache (src/scripts/gmcp-cache.ts) follows the bus from the
// start, so GMCP sent before the host loaded is in the scripts' `gmcp`.
// Script panes go through a RecordingPaneSurface, which emits their
// content as `view.pane` for the run capture (ADR 0053 P1).
//
// Menu bar (ADR 0099): with `ui.bar` (desktop and tablet) the input row's
// clock strip becomes the menu bar (src/menubar/menubar.ts), and there is
// no ESC menu (ADR 0112). The client commands `#profile`, `#scripts`,
// `#settings`, `#panes`, `#exit` and `#fullscreen` open or toggle the same
// things; without the bar (the phone) they open the phone's menu at the
// matching page (`ui.openMenuAt`). Profile and Scripts toggle the shell's
// windows (`ui.toggleWindow`, ADR 0103); Settings and `#settings` toggle
// the shell's Settings popup (`ui.toggleSettings`, ADR 0107), which the
// bar holds as its open popup while it is open. The Map, Comm, Timers,
// Group and Character panes' Gear toggles their gear popup (`ui.togglePaneSettings`, the
// cockpit's `onGear`).
//
// Esc in the input (stage 30 S2, ADR 0112): scrolled back → bottom (the
// input pane). With the bar: else the bar's open popup closes; else the
// topmost window gets its close request (`ui.escapeWindow`); else the Exit
// popup opens, as the bar's Exit icon does (ADR 0112 addendum; in the
// cockpit's fullscreen Esc reaches the page only with the bar's Keyboard
// Lock). Without the bar (the
// phone): the phone's menu opens (`onEscape`). `#menu` opens it on
// the phone and prints a hint naming the bar and its commands where the
// bar exists. The popups take the focus when they open (ADR 0108); Tab in
// the input never moves the focus, and Tab from a stray focus in the shown
// App gives it back (`scope`).
//
// Player Apps (ADR 0018, `player: true`): the log player builds an App per
// open (and per backward seek) and `dispose()`s it. Such an App never
// captures, keeps nothing (no clock, pane database or UI ring storage),
// prints no replay `[SYSTEM]` lines (only the login line, which an HTML
// replay can mute per run: `quietLogin`), stamps output rows with their time
// and runs on the player's clock (`now`, `scheduler`, `clockUs`).

import { RemoteEditService } from '../remote/service';
import { downloadRun } from '../capture/download';
import { Recorder, type RecorderOptions, STATUS as CAPTURE_STATUS } from '../capture/recorder';
import type { CommitOptions, CommitResult, ProfileStore } from '../profiles';
import { type LoadResult, type Scheduler, ScriptEngine, type TypedChange } from '../script/engine';
import { splitCommands } from '../script/engine/text';
import { realScheduler } from '../script/engine/timers';
import { scriptKeyOwner } from '../script/script-keys';
import { Bus } from '../core/bus';
import { type BusEvents, type Socketish, gmcpKey } from '../core/types';
import type { FetchLike } from '../net/link-probe';
import { ReplaySocket } from '../net/replay-socket';
import { shieldsOf } from '../gmcp/info-model';
import { REASON_TAKEN_OVER, REASON_USER_RECONNECT, Session } from '../net/session';
import { LineAssembler } from '../text/assembler';
import { InputPane } from '../ui/input-pane';
import { CellMetrics } from '../theme/cells';
import { Cockpit } from '../layout/cockpit';
import type { WeatherHook, WeatherHookDeps } from '../weather/hook';
import { type Settings, SettingsStore, viewSnapshot } from '../settings';
import { MapFollow } from '../map/following';
import { MapSearchDoor, mapCommand, noteWhole } from '../map/search-door';
import { MapMarkHub } from '../map/marks';
import { RoomNotes } from '../map/notes';
import { type LookTarget, type StatsPaneView, createPaneContext, defaultRequestFrame, lazyDb } from '../panes/context';
import { LooksStore } from '../looks/store';
import { attachDirectory } from '../looks/directory-feed';
import { pageDirectory } from '../looks/directory-app';
import { OwnImages } from '../looks/images';
import { noteGameEnded } from '../core/game-ended';
import { currentSpace } from '../core/space';
import { CharacterCollector } from '../gmcp/character-record';
import { CharacterStore } from '../characters/store';
import { OutputPane } from '../ui/output-pane';
import { ClockStrip, STRIP_CELLS } from '../ui/clock-strip';
import { MenuBar } from '../menubar/menubar';
import type { LayoutAsk } from '../menubar/panes-popup';
import type { BarClock } from '../menubar/bar-clock';
import { canFullscreen, toggleFullscreen } from '../core/fullscreen';
import { InfoPoll } from '../gmcp/info-poll';
import { GameState } from '../gmcp/state';
import { AppStatus, type AppStatusView, formatStatus } from './status';
import { ProfileWriteBack } from './writeback';
import { attachUiMessages, uiMsg, uiValue } from './ui-messages';
import { messageRows } from './messages';
import { KEY_ENTER, KEY_MACRO, PerfMonitor } from './perf-monitor';
import { RunEventDeriver } from '../runs/events';
import type { MapPaneHost } from '../map/protocol';
import { LiveRuns } from '../runs/live';
import type { ScriptLibrary } from '../scripts';
import type { ScriptHost } from '../scripts/host';
import { GmcpCache } from '../scripts/gmcp-cache';
import { HangGuard, hangStorage } from '../scripts/guard';
import { PatternGuard } from '../scripts/pattern-guard';
import { device } from '../core/device';
import { phoneNawsCols, phoneNawsRows } from '../layout/phone-game';
import type { PaneId } from '../layout/types';

/** The search on the map, while the pointer is over it. */
const SEARCH_KEY = 'Ctrl+F';
/** sessionStorage key: the `#perf` overlay is on in this tab (ADR 0135). */
const PERF_OVERLAY_KEY = 'wc.perfOverlay';
function perfOverlayRemembered(win: Window | null): boolean {
  try {
    return win?.sessionStorage.getItem(PERF_OVERLAY_KEY) === '1';
  } catch {
    return false;
  }
}

/** UI pane warnings for capture states that mean runs are not recorded. */
const CAPTURE_WARNINGS: Readonly<Record<string, string>> = {
  [CAPTURE_STATUS.noDb]: 'Run capture is off: no IndexedDB.',
  [CAPTURE_STATUS.noLocks]: 'Run capture is off: no Web Locks.',
  [CAPTURE_STATUS.anotherTab]: 'Run capture is off: another tab records this character.',
};

/** Reason used when a live or replay connection is closed to start a replay. */
export const REASON_REPLAY_START = 'replay started';
/** Reason used when a replay is closed to go live. */
const REASON_REPLAY_STOP = 'replay stopped';
/** Reason ReplaySocket gives when the log is exhausted. */
const REASON_REPLAY_DONE = 'replay finished';
/** `#menu` where the bar exists (ADR 0112): the ESC menu is the phone's only. */
export const MENU_GONE_HINT =
  'The ESC menu is gone: use the menu bar, or #profile, #scripts, #panes, #settings, #fullscreen, #exit.';

export interface AppOptions {
  /** Element the app is built into. */
  root: HTMLElement;
  /** Socket factory for live connections (default: the MUME WebSocket). */
  socketFactory?: () => Socketish;
  /**
   * `fetch` for the `Link:` probe (ADR 0030; session.ts `linkFetch`).
   * Default none: `Link:` shows the Core.Ping minimum. The shell passes
   * the browser's; tests and player Apps do not.
   */
  linkFetch?: FetchLike | null;
  /** Recorder options (tests inject the store and locks). */
  recorder?: RecorderOptions;
  /** Frame scheduler for the output pane (tests, benchmark). */
  requestFrame?: (cb: () => void) => void;
  /** Start without a live connection path on Enter (`?replay`, `?fixture=`). */
  offline?: boolean;
  /**
   * Cell metrics (src/theme/cells.ts). The output pane measures NAWS with
   * them and the input caret moves by their width. Default: each pane
   * measures its own font.
   */
  cells?: CellMetrics;
  /**
   * The settings store (pane layout, toggles, colours). Default: an
   * in-memory store with the default settings (unit tests).
   */
  settings?: SettingsStore;
  /**
   * Without the bar (the phone): ESC in the input when the output is not
   * scrolled, and `#menu`, open the phone's menu (src/app/shell.ts). Never
   * called where the bar exists (ADR 0112).
   */
  onEscape?: () => void;
  /**
   * The profile store. The selected profile (`settings.profile`) is loaded
   * into the script engine at start-up and when a live session starts, and
   * runtime variables are written back to it. Default: none (no profile).
   */
  profiles?: ProfileStore;
  /** Timer clock for #ticker / #delay and the timers hub tick (tests). */
  scheduler?: Scheduler;
  /** Write-back debounce in ms (tests). */
  writeBackDelayMs?: number;
  /** Frame scheduler for the side panes (tests). Default requestAnimationFrame. */
  paneRequestFrame?: (cb: () => void) => void;
  /**
   * IndexedDB for the side panes' storage (comm history, timers). Default
   * `globalThis.indexedDB`; null = none.
   */
  paneDb?: IDBFactory | null;
  /**
   * Where the game clock is kept (`wc.clock`). Default
   * `globalThis.localStorage`; null = memory only (tests).
   */
  clockStorage?: Storage | null;
  /** Wall clock in ms for the game state and the clock strip (tests). */
  now?: () => number;
  /** Receive-time clock in µs for lines and sent commands (default `nowUs`). */
  clockUs?: () => number;
  /** A log player App (see the file header). */
  player?: boolean;
  /**
   * What the Map pane loads (ADR 0020): the shell's `MapStore.host()` (the
   * imported map or the bundled one), the HTML replay's embedded subset.
   * Default: the bundled map (`defaultMapHost`).
   */
  map?: MapPaneHost;
  /**
   * The script library (ADR 0051). Enabled scripts run in this App; absent
   * (and in player Apps): no scripts, and `#script` / `#lua` say so.
   */
  scripts?: ScriptLibrary;
  /** No script starts before this: what is written for a new install must be there when a script makes its pane (ADR 0219). */
  scriptsReady?: Promise<void>;
  /**
   * Weather effects (stage 28 trial): the shell passes `installWeather`
   * (src/weather/hook.ts), so the log player and the HTML replay bundle
   * never include it. Absent: no weather effects.
   */
  weather?: (deps: WeatherHookDeps) => WeatherHook;
  /**
   * The shell's menu targets (ADR 0099): with `bar`, the menu bar replaces
   * the clock strip. Absent (player Apps, tests): no bar, and `#profile` …
   * say they are not available.
   */
  ui?: AppUi;
  /**
   * On a phone (the device's phone flag: the cockpit then has the phone's
   * layout, ADR 0136), in a player App: the cockpit's `phoneReplay` option
   * (no command line; `bar` keeps the command row's rows for the player's
   * transport bar). Whoever builds the App mounts the phone layer
   * (src/phone/): the shell over the live game, the player host in its
   * replay mode (stage 55). Without the phone flag it does nothing.
   */
  phoneReplay?: { bar: boolean };
  /** Hang-guard storage for the script host (tests; default `localStorage`). */
  scriptStorage?: Storage | null;
  /** The Lua runtime loader for the script host (tests). */
  loadLua?: () => Promise<import('../lua').LuaRuntime>;
}

/** A page of the phone's menu the shell can open straight away (ADR 0099; `profile` and `scripts` in the ESC menu's overlay). */
export type MenuTarget = 'profile' | 'scripts' | 'settings' | 'panes' | 'exit';

/** What the Statistics pane's view reads (ADR 0109). */
export interface StatsPaneDeps {
  runs: LiveRuns;
  status: AppStatusView;
}

/** What the App asks the shell for (the menu bar, `#profile` …). */
export interface AppUi {
  /** Build the menu bar (desktop and tablet). */
  bar: boolean;
  /**
   * Without the bar (the phone): opens the phone's menu at `target`'s page;
   * leaving it closes the menu. Absent (where the bar exists, ADR 0112):
   * the commands without a bar target say they are not available.
   */
  openMenuAt?(target: MenuTarget): void;
  /** Exit to the start page (the shell's exitSession). */
  exit(): void;
  /**
   * With the bar: toggles the Profile or Scripts window (ADR 0103). Without
   * the bar: they open the phone's menu at their page.
   */
  toggleWindow?(id: 'profile' | 'scripts'): void;
  /**
   * With the bar: toggles the Settings popup (ADR 0107). Without the bar:
   * `#settings` opens the phone's settings page.
   */
  toggleSettings?(): void;
  /**
   * With the bar: toggles pane `id`'s gear popup (ADR 0107; the Map, Comm,
   * Timers, Group and Character panes' Gear). Absent: the panes have no Gear.
   */
  togglePaneSettings?(id: PaneId): void;
  /**
   * With the bar: mounts the Statistics pane's view into `host` (ADR 0109;
   * the shell loads the chrome chunk). Absent: the pane stays empty.
   */
  mountStatsPane?(host: HTMLElement, deps: StatsPaneDeps): Promise<StatsPaneView>;
  /** Esc in the input with no popup open: the topmost window's close request; false when none is open. */
  escapeWindow?(): boolean;
  /** Opens the look picker for a character (stage 80 §5; desktop and tablet). Absent: portraits have no click. */
  openLook?(who: LookTarget): void;
  /** True while an open window holds unsaved changes (the Exit popup warns). */
  windowsUnsaved?(): boolean;
  /** With the bar: a dialog about the player's own layouts (stage 83 K; the Panes popup's Save, Rename, Save here, Delete). */
  askLayout?(ask: LayoutAsk, done: (name: string | null) => void): void;
}

export class App {
  readonly bus = new Bus();
  readonly el: HTMLDivElement;
  /** Read-only status observable (connection, character, Link, capture, XML). */
  readonly status: AppStatusView;
  private readonly statusImpl: AppStatus;
  readonly assembler: LineAssembler;
  readonly session: Session;
  /** Game pane, docks with the side panes, input line (src/layout/cockpit.ts). */
  readonly cockpit: Cockpit;
  readonly output: OutputPane;
  readonly input: InputPane;
  readonly recorder: Recorder;
  /** The tt++ script engine (ADR 0015). */
  readonly script: ScriptEngine;
  /** Character, group and clock state (src/gmcp/state.ts), shared with the panes. */
  readonly game: GameState;
  /** The character records (stage 84, ADR 0180): collected in an account's space only; none in a log player. */
  readonly characters: CharacterCollector | null;
  /** The hidden info poll (stage 77, ADR 0166); none in a log player. */
  readonly infoPoll: InfoPoll | null;
  /** The chosen looks (stage 80, ADR 0169), in the current space; none in a log player (it draws no looks). */
  readonly looks: LooksStore | null;
  /** The input line's day/night clock (in the menu bar where there is one). */
  readonly clockStrip!: ClockStrip | BarClock;
  /** The menu bar (ADR 0099), desktop and tablet; null elsewhere. */
  readonly menuBar: MenuBar | null;
  private readonly appUi: AppUi | null;
  /** Run events of the current connection (src/runs/events.ts). */
  readonly runEvents: RunEventDeriver;
  /** The live run for Statistics and Exit with rating (src/runs/live.ts). */
  readonly runs: LiveRuns;
  /**
   * Settings → Weather (stage 28, ADR 0091): its three switches; loads what
   * is on and nothing else. None in a log player.
   */
  readonly weather: WeatherHook | null;
  /** The latency monitor behind `#perf` (ADR 0047); none in a log player. */
  readonly perf: PerfMonitor | null;
  private readonly settings: SettingsStore;
  private readonly profiles: ProfileStore | null;
  private readonly writeBack: ProfileWriteBack | null;
  /** Bumped by every profile load, so a slow store read cannot undo a newer load. */
  private loadToken = 0;
  /** The load warnings of the running profile, without their `line N:` (new ones are reported, ADR 0105). */
  private runningWarnings: string[] = [];
  /** True while a typed line or a macro runs (it may reconnect). */
  private userAction = false;
  /** The current typed line already reconnected or reported "not connected". */
  private userActionHandled = false;

  /** The current (or last) connection is a replay. */
  private replaying = false;
  /** Enter on a closed connection does not connect live. */
  private offline: boolean;
  /** Opens the ESC menu without the bar (Esc, `#menu`; the shell's `onEscape`). */
  private readonly onEscape: (() => void) | undefined;
  private replayLabel = '';
  private charName = '';
  private fileInput: HTMLInputElement | null = null;
  private viewJson = '';
  private readonly player: boolean;
  private readonly now: () => number;
  /**
   * Player Apps: the current run's login line is not printed (an HTML
   * replay whose export excluded it, ADR 0019 "System lines"). Set by the
   * player host before each run connects.
   */
  quietLogin = false;
  private readonly unsubs: Array<() => void> = [];
  private disposed = false;
  /** The `#perf` overlay while it is on (ADR 0135). */
  private perfOverlay: import('./perf-overlay').PerfOverlay | null = null;
  /** Pending `#help` and `#perf` output, in typed order (see `help`). */
  private helpChain: Promise<void> = Promise.resolve();
  private readonly scriptLib: ScriptLibrary | null;
  private readonly hangGuard: HangGuard | null;
  private readonly patterns: PatternGuard | null;
  private readonly scriptOpts: Pick<AppOptions, 'loadLua' | 'scriptsReady'>;
  /** Script map marks (ADR 0057); the Map pane attaches to it. */
  readonly mapMarks = new MapMarkHub();
  /** Whom the map follows; on a phone a press on a name opens the large map for it (ADR 0221). */
  readonly mapFollow = new MapFollow();
  /** `#map …` and Ctrl+F over the map (ADR 0219). A macro of the player's own on that key goes first, and a script's; not the bundled Map search's, which has it everywhere else. */
  readonly mapSearch = new MapSearchDoor(() => !this.script.hasOwnMacro(SEARCH_KEY) && [null, 'mapsearch'].includes(scriptKeyOwner(SEARCH_KEY)));
  /** Map room notes after the exits line (ADR 0077); the log player's App too. */
  readonly mapNotes = new RoomNotes({ enabled: () => this.settings.get().mapper.notes });
  private hostP: Promise<ScriptHost> | null = null;
  private hostRef: ScriptHost | null = null;
  /** The last GMCP values for the scripts' `gmcp` table, kept from the start (no Lua). */
  private readonly gmcpCache: GmcpCache | null;
  /** MUME's remote editing (ADR 0208). */
  readonly remoteEdit: RemoteEditService;

  constructor(opts: AppOptions) {
    const doc = opts.root.ownerDocument;
    const bus = this.bus;
    this.offline = opts.offline ?? false;
    this.onEscape = opts.onEscape;
    const player = (this.player = opts.player ?? false);
    this.appUi = player ? null : (opts.ui ?? null);

    this.el = doc.createElement('div');
    this.el.className = 'wc-app';
    opts.root.appendChild(this.el);

    const now = (this.now = opts.now ?? Date.now);
    // First on the bus: what it holds goes out before anyone sees a disconnect.
    const poll = (this.infoPoll = player
      ? null
      : new InfoPoll({
          bus,
          now,
          scheduler: opts.scheduler ?? realScheduler,
          send: (text) => this.session.sendHidden(text),
          live: () => !this.session.isReplay && this.session.state === 'playing',
          passwordMode: () => this.session.passwordMode,
          enabled: () => this.settings.get().character.fetchInfo,
          waiting: () => this.game.group.selfFlags.waiting,
          dataAt: () => this.game.info.at,
          complete: () => this.game.info.complete,
          everyMs: () => this.settings.get().character.pollEvery * 1000,
          events: () => this.settings.get().character.pollOn,
          castPendingUntil: () => this.game.timers.castPendingUntil(),
          apply: (answer, mark) => this.game.applyPoll(answer, mark),
          mark: () => this.game.char.vitalsMark(),
          affectCount: () => this.game.timers.affectCount(),
          windowSize: () => this.session.windowSize,
        }));
    this.statusImpl = new AppStatus(bus);
    // Before the UI lines and the recorder: a kill folded when the run ends
    // is announced before `logged out`, and its `run_end` is derived from
    // the same `conn.state` that seals the run (the recorder copes with
    // either order).
    this.runEvents = new RunEventDeriver({ now, ...(opts.scheduler ? { scheduler: opts.scheduler } : {}) }).attach(bus);
    attachUiMessages(bus);
    this.status = this.statusImpl;
    this.el.dataset.status = formatStatus(this.status.get());
    this.unsubs.push(
      this.status.subscribe((st) => {
        this.el.dataset.status = formatStatus(st);
      }),
    );
    const cells = opts.cells;
    const openDb = lazyDb(player ? null : opts.paneDb);
    // Own images only in an account's space (stage 80 part D, ADR 0172): logged out none is shown anywhere.
    this.looks = player ? null : new LooksStore({ openDb, now, images: new OwnImages({ openDb, now, enabled: currentSpace().kind === 'account' }) });
    this.game = new GameState({
      now,
      storage: player ? null : opts.clockStorage === undefined ? defaultLocalStorage() : opts.clockStorage,
      timers: {
        openDb,
        win: doc.defaultView,
        ...(opts.scheduler ? { scheduler: opts.scheduler } : {}),
      },
    });
    this.assembler = new LineAssembler(poll ? beforeBus(bus, poll) : bus);
    const perf = (this.perf = player ? null : new PerfMonitor({ win: doc.defaultView as (Window & typeof globalThis) | null }));
    this.session = new Session({
      bus,
      sink: this.assembler,
      ...(opts.socketFactory ? { socketFactory: opts.socketFactory } : {}),
      ...(opts.linkFetch && !player ? { linkFetch: opts.linkFetch } : {}),
      ...(opts.clockUs ? { clockUs: opts.clockUs } : {}),
      onMssp: (vars) => this.game.mssp(vars),
      ...(poll ? { onFrameEnd: () => poll.frameEnd() } : {}),
      ...(perf
        ? { onSend: (bytes: number, buffered: number) => perf.sent(bytes, buffered), onFrameStart: () => perf.received() }
        : {}),
    });
    // Before the panes and the script engine: models are current when
    // they react to the same message.
    this.game.attach(bus);
    this.runEvents.shareGroup(this.game);
    // The shields into the run log (ADR 0166 addendum 41): a live answer's
    // only trace there; the recorder writes them when they change.
    if (!player) {
      this.unsubs.push(
        this.game.subscribe((part) => {
          if (part !== 'info' || this.session.isReplay) return;
          const shields = shieldsOf(this.game.info.answer);
          if (shields) bus.emit('info.shields', shields);
        }),
      );
    }
    // After the game state: its reset on a lost connection comes first, and the collector writes its draft.
    this.characters = player
      ? null
      : new CharacterCollector({
          bus,
          game: this.game,
          store: new CharacterStore(openDb),
          now,
          scheduler: opts.scheduler ?? realScheduler,
          enabled: () => currentSpace().kind === 'account',
        });
    this.settings = opts.settings ?? new SettingsStore({ factory: null, storage: null, win: null });
    this.profiles = opts.profiles ?? null;
    // Shared looks (stage 80 part E, ADR 0173): your report and the members'
    // asks, on idle time; silent in a replay, without the API or the flag.
    if (this.looks) {
      const dir = pageDirectory(() => this.session.isReplay);
      this.looks.directory = dir;
      this.unsubs.push(attachDirectory({ game: this.game, looks: this.looks, dir, settings: this.settings }));
    }
    // Before the cockpit, so the recorder sees its first `view.size`.
    const recOpts: RecorderOptions = player
      ? { openStore: () => Promise.reject(new Error('player: no capture')), locks: null, win: null }
      : (opts.recorder ?? {});
    this.recorder = new Recorder(bus, {
      events: this.runEvents,
      ...recOpts,
      onStatus: (s) => {
        if (player) return;
        this.statusImpl.set({ capture: s });
        const warn = CAPTURE_WARNINGS[s];
        if (warn) this.bus.emit('ui.message', uiMsg('warn', warn));
        else if (s === CAPTURE_STATUS.error) this.bus.emit('ui.message', uiMsg('error', 'Run capture failed.'));
        recOpts.onStatus?.(s);
      },
    });
    this.announceView();
    this.unsubs.push(this.settings.subscribe(() => this.announceView()));
    if (poll) {
      this.unsubs.push(
        this.settings.subscribe((next, prev) => {
          const n = next.character;
          const p = prev.character;
          if (n.fetchInfo !== p.fetchInfo || n.pollEvery !== p.pollEvery) poll.changed();
        }),
        // The Timers trackers' events: an affect on you, a herblore started (ADR 0166 addendum 18).
        this.game.timers.onEffect((e) => poll.effect(e)),
      );
      const page = doc.defaultView;
      if (page) {
        // The poll's idle rule: the player's own presses, never a script's or a timer's command.
        const press = (): void => poll.activity();
        const how = { capture: true, passive: true } as const;
        for (const type of ['keydown', 'pointerdown'] as const) {
          page.addEventListener(type, press, how);
          this.unsubs.push(() => page.removeEventListener(type, press, how));
        }
      }
    }
    const cellSource = cells ?? new CellMetrics({ doc });
    if (!cells) this.unsubs.push(() => (cellSource as CellMetrics).dispose());
    const paneContext = createPaneContext({
      doc,
      bus,
      settings: this.settings,
      cells: cellSource,
      requestFrame: opts.paneRequestFrame ?? defaultRequestFrame,
      sender: this.session,
      connState: () => this.session.state,
      openDb,
      now,
      game: this.game,
      ...(player ? { localStorage: null, sessionStorage: null, player: true } : {}),
      ...(opts.map ? { map: opts.map } : {}),
      ...(player ? {} : { mapMarks: this.mapMarks }),
      // (Also on a phone: its lens draws the pins, and the text has the notes.)
      ...(player ? {} : { ownNotes: true }),
      // (On a phone both are the large map's: ADR 0221.)
      ...(player ? {} : { mapFollow: this.mapFollow, mapSearch: this.mapSearch }),
      mapNotes: this.mapNotes,
      focusGame: () => this.input.focus(),
      ...(this.looks ? { looks: this.looks } : {}),
      ...(this.looks && this.appUi?.openLook ? { openLook: (who: LookTarget) => this.appUi?.openLook?.(who) } : {}),
      ...(poll
        ? {
            openInfo: () => poll.open(),
            canCommand: () => !this.session.isReplay && this.session.state === 'playing' && !poll.readsInput(),
          }
        : {}),
      // The Statistics pane's view (ADR 0109); `runs` exists by its first show.
      ...(!player && this.appUi?.mountStatsPane
        ? { statsView: (host: HTMLElement) => this.appUi!.mountStatsPane!(host, { runs: this.runs, status: this.status }) }
        : {}),
    });
    this.cockpit = new Cockpit({
      root: this.el,
      settings: this.settings,
      cells: cellSource,
      onFocusInput: () => this.input.focus(),
      paneContext,
      ...(this.appUi?.bar && this.appUi.togglePaneSettings ? { onGear: (id: PaneId) => this.appUi?.togglePaneSettings?.(id) } : {}),
      // The Dock button (ADR 0178): the Dock popup, held by the menu bar.
      ...(this.appUi?.bar ? { onDock: (_id: PaneId, button: HTMLElement) => this.menuBar?.toggleDock(button) } : {}),
      // The phone's layout over a replay (stage 55): a player App's cockpit, without a command line.
      ...(opts.phoneReplay ? { phoneReplay: opts.phoneReplay } : {}),
      // A player's window may be a phone's width (the shared replay in its frame): a side dock gives up columns before it collapses.
      ...(player ? { squeezeSides: true } : {}),
    });
    this.output = new OutputPane(bus, this.cockpit.gameEl, {
      scrollback: this.settings.get().output.scrollback,
      // The phone's game layout keeps the size back while a band is dragged (one NAWS on release);
      // everywhere else the gate is the function itself.
      onResize: this.cockpit.phoneSizeGate((cols, rows) => this.session.setWindowSize(device().phone ? phoneNawsCols(cols) : cols, device().phone ? phoneNawsRows(rows) : rows)),
      onFocusInput: () => this.input.focus(),
      ...(perf
        ? { requestFrame: perf.frames(opts.requestFrame ?? ((cb) => void requestAnimationFrame(() => cb()))) }
        : opts.requestFrame
          ? { requestFrame: opts.requestFrame }
          : {}),
      ...(cells ? { cellSize: () => cells.get() } : {}),
      ...(player ? { stampRows: true, wheelScale: 1 } : {}),
      // Split scrollback on the desktop (ADR 0117); not on touch devices,
      // nor in the log player or the HTML replay (player Apps).
      ...(!player && !device().touch
        ? {
            split: {
              share: this.settings.get().output.splitShare,
              onShare: (share: number) => this.settings.update({ output: { splitShare: share } }),
            },
          }
        : {}),
    });
    if (perf) perf.output = this.output;
    // The `#perf` overlay stays on for the tab's session (ADR 0135).
    if (perf && perfOverlayRemembered(doc.defaultView)) void this.perfOverlayOn(true);
    this.unsubs.push(this.mapNotes.attach(bus, this.output));
    this.input = new InputPane(bus, this.cockpit.inputEl, {
      sender: this.session,
      output: this.output,
      onCommand: (text) => this.onCommand(text),
      onMacroKey: (key) => this.onMacroKey(key),
      // Esc (output at the bottom): the popup, the window, the Exit popup in fullscreen; the phone's menu (see the header).
      ...(opts.onEscape || opts.ui?.bar ? { onEscape: () => this.escape() } : {}),
      ...(cells ? { cellWidth: () => cells.get().w } : {}),
      // Tab from a stray focus in the shown cockpit goes back to the input (ADR 0108).
      scope: () => (this.el.style.display === 'none' ? null : this.el),
    });
    const barUi = this.appUi?.bar ? this.appUi : null;
    if (!barUi) this.clockStrip = new ClockStrip(this.input.clockEl, { game: this.game, settings: this.settings, now });
    // The scrollback depth and the input line options apply live (ADR 0046, 0063).
    const applyInput = (s: Readonly<Settings>): void => {
      this.input.setAutoClear(s.input.autoClear);
      this.input.setAutosuggest(s.input.autosuggest);
    };
    applyInput(this.settings.get());
    this.unsubs.push(
      this.settings.subscribe((s) => {
        this.output.setScrollback(s.output.scrollback);
        this.output.setSplitShare(s.output.splitShare);
        applyInput(s);
      }),
    );
    if (cells) {
      this.unsubs.push(
        cells.subscribe(() => {
          this.output.remeasure();
          this.input.scheduleCaret();
        }),
      );
    }
    // Shared by the script host and the patterns that may hang (ADR 0225).
    this.hangGuard = player ? null : new HangGuard(opts.scriptStorage === undefined ? hangStorage() : opts.scriptStorage);
    this.patterns = this.hangGuard
      ? new PatternGuard({
          guard: this.hangGuard,
          say: (text) => this.sys(text),
          stopScript: (name, reason) => this.hostRef?.stopScript(name, reason),
        })
      : null;
    // After the recorder: capture sees a line before the commands its
    // actions send.
    this.script = new ScriptEngine({
      send: (text) => this.sendFromScript(text),
      message: (text) => this.sys(text),
      client: (name, args) => {
        // After a takeover only the player's own hand connects: a rule for the lost link would take the character back.
        if (this.session.takenOver && !this.userAction && (name === 'connect' || name === 'reconnect')) this.sys(`#${name} not done: ${REASON_TAKEN_OVER}. Press Enter to reconnect.`);
        else this.runClient(name, args);
      },
      onVariable: (name, value) => {
        if (!this.offline) this.writeBack?.queue(name, value);
      },
      onTyped: (change) => this.persistTyped(change),
      // Confirmations and listings (ADR 0039): straight to the pane, as
      // `#help` rows are, so no rule fires on them and nothing records them.
      report: (r) => this.output.pushStyled(messageRows(r, this.output.measureCells().cols)),
      scriptCommand: (name, args) => this.scriptCommand(name, args),
      ...(this.patterns ? { matchWatch: this.patterns } : {}),
      ...(opts.scheduler ? { scheduler: opts.scheduler } : {}),
    });
    this.script.attach(bus);
    this.game.installRules(this.script.system);
    this.game.timers.installRules(this.script.system);
    this.runEvents.installRules(this.script.system);
    this.runs = new LiveRuns({ deriver: this.runEvents, recorder: this.recorder });
    this.runEvents.subscribe((e) => {
      // Once the recorder has heard of the end too (the same `conn.state`), so that its seal goes first.
      if (e.type === 'run_end') queueMicrotask(() => void this.runs.saveRest().catch(() => {}));
    });
    this.menuBar = barUi
      ? new MenuBar({
          clockEl: this.input.clockEl,
          layer: this.el,
          game: this.game,
          settings: this.settings,
          status: this.status,
          runs: this.runs,
          scriptPanes: { list: () => this.cockpit.scriptPanes(), subscribe: (fn) => this.cockpit.onScriptPanes(fn) },
          focusInput: () => this.input.focus(),
          now,
          onCells: (cells) => this.cockpit.setBarCells(cells),
          actions: {
            profile: () => this.openWindow('profile'),
            scripts: () => this.openWindow('scripts'),
            settings: () => this.openSettings(),
            exit: () => barUi.exit(),
            unsaved: () => barUi.windowsUnsaved?.() ?? false,
            ...(barUi.askLayout ? { askLayout: (ask: LayoutAsk, done: (name: string | null) => void) => barUi.askLayout!(ask, done) } : {}),
            reconnect: () => {
              this.runClient('reconnect', '');
              this.input.focus();
            },
          },
        })
      : null;
    if (this.menuBar) {
      this.clockStrip = this.menuBar.clock;
      // The Dock popup follows its button, or closes when its pane is no longer docked and shown.
      const bar = this.menuBar;
      this.unsubs.push(this.cockpit.onLayout(() => bar.followDock()));
    }
    // Without the bar the clock strip ends the input row (ADR 0102 counts it).
    else this.cockpit.setBarCells(STRIP_CELLS);
    this.writeBack = this.profiles
      ? new ProfileWriteBack(this.profiles, {
          ...(opts.writeBackDelayMs !== undefined ? { delayMs: opts.writeBackDelayMs } : {}),
          onError: (m) => {
            this.sys(m);
            this.ui('warn', 'The profile was not saved.');
          },
          onRefused: (m) => this.sys(m),
        })
      : null;
    const win = doc.defaultView;
    if (win) {
      win.addEventListener('pagehide', this.onPageHide);
      this.unsubs.push(() => win.removeEventListener('pagehide', this.onPageHide));
    }
    this.patterns?.start();
    if (this.profiles) void this.loadSelectedProfile(false);
    this.scriptLib = player ? null : (opts.scripts ?? null);
    this.scriptOpts = { loadLua: opts.loadLua, scriptsReady: opts.scriptsReady };
    this.gmcpCache = this.scriptLib ? new GmcpCache() : null;
    // The game state takes each message first: scripts see it current (ADR 0090 §3).
    if (this.gmcpCache) this.unsubs.push(this.gmcpCache.attach(bus, (m) => this.game.take(m)));
    if (this.scriptLib) void this.watchScripts(this.scriptLib);

    bus.on('gmcp', (m) => {
      if (gmcpKey(m) !== 'char.name') return;
      const n = (m.data as { name?: unknown } | undefined)?.name;
      if (typeof n === 'string' && n) this.charName = n;
    });
    bus.on('conn.state', this.onState);
    // Remote editing (stage 23, ADR 0208): MUME's Edit / View; the panes load on the first one.
    this.remoteEdit = new RemoteEditService({
      bus,
      send: (pkg, data) => this.session.gmcp.send(pkg, data),
      isReplay: () => this.session.isReplay,
      sys: (text) => this.sys(text),
      ...(player ? {} : { loadUi: () => import('../remote/pane').then((m) => m.createRemoteUi({ cockpit: this.cockpit })) }),
    });
    // Weather effects (stage 28 trial): the only hook; nothing loads while they are off.
    this.weather =
      player || !opts.weather
        ? null
        : opts.weather({
          bus,
          game: this.game,
          cockpit: this.cockpit,
          settings: this.settings,
          now,
          notify: (text) => this.ui('warn', text),
          runs: {
            subscribe: (fn) => this.runEvents.subscribe(fn),
            live: () => this.runEvents.events,
            chain: () => this.runs.storedChainEvents(),
          },
        });
  }

  private readonly onPageHide = (): void => {
    void this.writeBack?.flush();
    void this.scriptLib?.flush();
  };

  /**
   * Tears the App down: the connection (silently), every listener, timer
   * and pane, and its DOM. The log player builds and disposes Apps
   * repeatedly (ADR 0018). The App is not used afterwards.
   */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.weather?.dispose();
    this.looks?.images?.dispose();
    this.looks?.dispose();
    this.loadToken++;
    // While the recorder still listens: what is held goes out.
    this.infoPoll?.dispose();
    this.session.dispose();
    this.characters?.dispose();
    for (const u of this.unsubs.splice(0)) u();
    void this.writeBack?.flush();
    this.hostRef?.dispose();
    void this.scriptLib?.flush();
    this.script.dispose();
    this.perf?.dispose();
    this.perfOverlay?.dispose();
    this.perfOverlay = null;
    this.remoteEdit.dispose();
    this.runEvents.dispose();
    this.game.dispose();
    this.recorder.dispose();
    this.statusImpl.dispose();
    this.menuBar?.dispose();
    this.clockStrip.dispose();
    this.input.dispose();
    this.output.dispose();
    this.cockpit.dispose();
    this.fileInput?.remove();
    this.fileInput = null;
    this.bus.clear();
    this.el.remove();
  }

  /** True while the replay socket is the connection. */
  get isReplaying(): boolean {
    return this.replaying && this.isConnected;
  }

  private get isConnected(): boolean {
    const s = this.session.state;
    return s === 'connecting' || s === 'login' || s === 'playing';
  }

  // ------------------------------------------------------------ connecting

  /** Connects to MUME (closing a running replay first). */
  connectLive(): void {
    if (this.isConnected) {
      if (!this.replaying) {
        this.sys('Already connected.');
        return;
      }
      this.session.disconnect(REASON_REPLAY_STOP);
    }
    this.replaying = false;
    this.offline = false;
    this.statusImpl.set({ replay: false });
    this.session.connect();
  }

  /**
   * Replays a Cockpit `.log` (Inv §7.1). `speed` 1 = real time with gaps
   * capped at 2 s, 0 = as fast as possible. Any connection is closed first.
   */
  startReplay(logText: string, label: string, speed = 1): void {
    this.replayOn(new ReplaySocket(logText, { speed }), `${label} (speed ${speed === 0 ? 'max' : speed})`);
  }

  /**
   * Connects a replay socket (session.ts `IsReplay`; the log player's
   * PlayerSocket, one per run of the chain). Any connection is closed first.
   */
  replayOn(socket: Socketish, label: string): void {
    if (this.isConnected) this.session.disconnect(REASON_REPLAY_START);
    this.replaying = true;
    this.offline = true;
    this.replayLabel = label;
    this.statusImpl.set({ replay: true });
    this.session.connect(socket);
  }

  private readonly onState = (s: BusEvents['conn.state']): void => {
    this.input.setLeaveGuard(!this.replaying && (s.state === 'login' || s.state === 'playing'));
    switch (s.state) {
      case 'connecting':
        this.assembler.reset();
        if (!this.player) this.sys(this.replaying ? `Replaying ${this.replayLabel}...` : 'Connecting to MUME...');
        if (!this.replaying && this.profiles) void this.loadSelectedProfile(true);
        break;
      case 'login':
        if (!this.replaying) this.sys('Connected.');
        break;
      case 'playing':
        if (!(this.player && this.quietLogin)) this.sys(`${this.charName || 'Character'} logged in.`);
        break;
      case 'disconnected':
        // A command still waiting for its first reply never gets one (ADR 0047).
        this.perf?.dropReply();
        void this.writeBack?.flush();
        // The live game's end is a sync moment (stage 88): the sync pushes 5 s later. A flag test and a timer.
        if (!this.player && !this.replaying && !s.replay) noteGameEnded();
        this.onDisconnected(s.reason ?? '');
        break;
    }
  };

  private onDisconnected(reason: string): void {
    if (this.replaying) {
      this.statusImpl.set({ replay: false });
      if (reason === REASON_REPLAY_START || this.player) return;
      if (reason === REASON_REPLAY_STOP) return this.sys('Replay stopped.');
      this.sys(reason === REASON_REPLAY_DONE ? 'Replay finished.' : `Replay stopped: ${reason}`);
      return;
    }
    this.sys(`Connection closed: ${reason || 'unknown reason'}`);
    if (reason !== REASON_USER_RECONNECT && reason !== REASON_REPLAY_START) {
      this.sys('Press Enter to reconnect.');
    }
  }

  // --------------------------------------------------------------- profile

  /**
   * Loads the selected profile from the store into the engine. `announce`
   * reports success (a live session start); problems are always reported.
   */
  async loadSelectedProfile(announce: boolean): Promise<void> {
    const store = this.profiles;
    if (!store) return;
    const token = ++this.loadToken;
    const name = this.settings.get().profile;
    let text: string;
    try {
      // The text must hold everything typed so far (ADR 0038): wait for the
      // write-back, and read again when something was typed meanwhile.
      let rec: Awaited<ReturnType<ProfileStore['get']>>;
      do {
        await this.writeBack?.flush();
        rec = await store.get(name);
      } while (this.writeBack?.busy && token === this.loadToken);
      if (token !== this.loadToken) return;
      if (!rec) {
        if (announce) {
          this.sys(`Profile ${name} not found; no profile loaded.`);
          this.ui('warn', `Profile {${uiValue(name)}} not found.`);
        }
        return;
      }
      text = rec.text;
    } catch (err) {
      if (token === this.loadToken) {
        this.sys(`Profile ${name} could not be read: ${err instanceof Error ? err.message : String(err)}`);
        this.ui('error', `Profile {${uiValue(name)}} could not be read.`);
      }
      return;
    }
    // No await from the read to the load: nothing can be typed in between.
    const r = this.script.loadProfile(text);
    if (!r.ok) {
      // The old rules keep running, but their text cannot be edited safely.
      void this.writeBack?.setTarget(null);
      this.sys(`Profile ${name} not loaded: ${r.reason}`);
      this.ui('error', `Profile {${uiValue(name)}} not loaded.`);
      return;
    }
    void this.writeBack?.setTarget(name);
    this.runningWarnings = r.warnings.map(warningKey);
    this.reportLoad(name, r.warnings, announce);
  }

  private reportLoad(name: string, warnings: readonly string[], announce: boolean): void {
    const v = uiValue(name);
    if (warnings.length === 0) {
      if (announce) {
        this.sys(`Profile ${name} loaded.`);
        this.ui('system', `Profile {${v}} loaded.`);
      }
      return;
    }
    this.ui('warn', `Profile {${v}} loaded with {${warnings.length}} warning${warnings.length === 1 ? '' : 's'}.`);
    this.sys(`Profile ${name} loaded with ${warnings.length} warning${warnings.length === 1 ? '' : 's'}:`);
    const MAX = 10;
    for (const w of warnings.slice(0, MAX)) this.sys('  ' + w);
    if (warnings.length > MAX) this.sys(`  … and ${warnings.length - MAX} more.`);
  }

  /**
   * Replaces the live profile with `text` (the profile editor's apply).
   * All or nothing: on failure the running profile stays as it was. The
   * session's variables that `text` does not set are kept (ADR 0105).
   * Variables set later are written back to the loaded profile. `quiet`:
   * no UI pane line (the editor reports the result itself).
   */
  applyProfile(
    text: string,
    opts: { quiet?: boolean } = {},
  ): { ok: true; warnings: string[]; added: string[] } | { ok: false; reason: string } {
    this.loadToken++;
    const r: LoadResult = this.script.loadProfile(text, { keepVars: true });
    const name = uiValue(this.settings.get().profile);
    if (!r.ok) {
      if (!opts.quiet) this.ui('error', `Profile {${name}} not applied.`);
      return r;
    }
    // Values queued by the rules that were just replaced are stale.
    this.writeBack?.discard();
    if (this.writeBack && this.writeBack.target === null) void this.writeBack.setTarget(this.settings.get().profile);
    const keys = r.warnings.map(warningKey);
    const before = new Map<string, number>();
    for (const k of this.runningWarnings) before.set(k, (before.get(k) ?? 0) + 1);
    const added: string[] = [];
    keys.forEach((k, i) => {
      const n = before.get(k) ?? 0;
      if (n > 0) before.set(k, n - 1);
      else added.push(r.warnings[i]!);
    });
    this.runningWarnings = keys;
    const n = r.warnings.length;
    if (!opts.quiet) {
      if (n === 0) this.ui('system', `Profile {${name}} applied.`);
      else this.ui('warn', `Profile {${name}} applied with {${n}} warning${n === 1 ? '' : 's'}.`);
    }
    return { ok: true, warnings: r.warnings, added };
  }

  /**
   * The profile editor's apply (ADR 0105). Waits until the write-back is
   * idle, reads the stored text of `name`, lets `build` make the text to
   * store from it, applies that (when `opts.live`) and saves it as the next
   * write-back job. From the read to the queued save nothing awaits, so a
   * typed setting or a variable value can neither slip in between nor be
   * written under the editor's text: what was typed before is in the text
   * read, what comes after is written on top of the save.
   */
  async commitProfile(name: string, build: (stored: string) => string, opts: CommitOptions): Promise<CommitResult> {
    const store = this.profiles;
    if (!store) return { ok: false, reason: 'Profiles are not available here.', stage: 'read' };
    const wb = this.writeBack;
    let stored: string;
    try {
      let rec: Awaited<ReturnType<ProfileStore['get']>>;
      let tries = 0;
      do {
        await wb?.flush();
        rec = await store.get(name);
      } while (wb?.busy && ++tries < 50);
      if (!rec) return { ok: false, reason: `No profile "${name}".`, stage: 'read' };
      stored = rec.text;
    } catch (err) {
      return { ok: false, reason: `Could not read the profile: ${err instanceof Error ? err.message : String(err)}`, stage: 'read' };
    }
    const text = build(stored);
    if (text === stored) return { ok: true, changed: false, warnings: [], added: [] };
    let warnings: string[] = [];
    let added: string[] = [];
    if (opts.live) {
      const r = this.applyProfile(text, { quiet: opts.quiet });
      if (!r.ok) return { ok: false, reason: r.reason, stage: 'apply' };
      warnings = r.warnings;
      added = r.added;
    }
    try {
      await (wb ? wb.save(name, text) : store.save(name, text));
    } catch (err) {
      const why = err instanceof Error ? err.message : String(err);
      return { ok: false, reason: opts.live ? `Applied, but saving failed: ${why}` : `Save failed: ${why}`, stage: 'save' };
    }
    return { ok: true, changed: true, warnings, added };
  }

  // --------------------------------------------------------------- scripts

  /** Loads the script host as soon as a script is enabled (now or later). */
  private async watchScripts(lib: ScriptLibrary): Promise<void> {
    try {
      await lib.init();
    } catch {
      return;
    }
    if (this.disposed) return;
    const check = (): void => {
      if (!this.hostP && lib.list().some((s) => s.enabled)) void this.scriptHost().catch(() => {});
    };
    this.unsubs.push(lib.subscribe(check));
    check();
  }

  /** The script host, loaded and started on first use. */
  scriptHost(): Promise<ScriptHost> {
    const lib = this.scriptLib;
    if (!lib) return Promise.reject(new Error('no script library'));
    const chunks = (): Promise<[typeof import('../scripts/host'), typeof import('../panes/script-surface')]> =>
      Promise.all([import('../scripts/host'), import('../panes/script-surface')]);
    this.hostP ??= chunks().then(async ([{ ScriptHost }, { CockpitPaneSurface, RecordingPaneSurface }]) => {
      if (this.disposed) throw new Error('disposed');
      // The panes' content goes to the run capture (ADR 0053 P1).
      const panes = new RecordingPaneSurface(
        new CockpitPaneSurface(this.cockpit, this.settings, this.cockpit.paneContext),
        (id, snap) => {
          if (!this.disposed) this.bus.emit('view.pane', { id, snap });
        },
      );
      const host = new ScriptHost({
        panes,
        engine: this.script,
        bus: this.bus,
        library: lib,
        game: this.game,
        send: (text) => this.sendFromScript(text),
        print: (rows) => this.output.pushStyled(rows),
        message: (text) => this.sys(text),
        cols: () => this.output.measureCells().cols,
        map: this.mapMarks,
        ...(this.gmcpCache ? { gmcp: this.gmcpCache } : {}),
        ...(this.hangGuard ? { guard: this.hangGuard } : {}),
        ...(this.scriptOpts.loadLua ? { loadRuntime: this.scriptOpts.loadLua } : {}),
      });
      this.hostRef = host;
      await this.scriptOpts.scriptsReady;
      await host.start();
      return host;
    });
    this.hostP.catch((err: unknown) => {
      this.hostP = null;
      if (!this.disposed) this.ui('error', `Scripts could not start: ${err instanceof Error ? err.message : String(err)}`);
    });
    return this.hostP;
  }

  /** Whether the script host runs `name`; null before the host has started. */
  scriptRunning(name: string): boolean | null {
    return this.hostRef ? this.hostRef.isRunning(name) : null;
  }

  /** `#script <sub>` and `#lua {script} {function}` from the engine (ADR 0051). */
  private scriptCommand(name: 'script' | 'lua', args: string[]): void {
    if (!this.scriptLib) {
      this.sys(`#${name}: scripts are not available here.`);
      return;
    }
    // A running host answers `#lua` synchronously (a macro's call keeps its order).
    if (this.hostRef) {
      this.hostRef.command(name, args);
      return;
    }
    this.scriptHost().then(
      (h) => h.command(name, args),
      () => {},
    );
  }

  /** Everything queued for the profile write-back is saved when this resolves. */
  flushWriteBack(): Promise<void> {
    return this.writeBack?.flush() ?? Promise.resolve();
  }

  /**
   * A typed definition or `#un…` the engine accepted goes into the stored
   * profile at once (ADR 0038). Not in the offline modes and not before a
   * profile has loaded: then it lasts for the session, and the player is told.
   */
  private persistTyped(change: TypedChange): void {
    if (!this.writeBack) return;
    if (this.offline) this.sys('Not saved to the profile: nothing is saved in offline replay mode.');
    else if (!this.writeBack.typed(change)) this.sys('Not saved to the profile: no profile is loaded.');
  }

  // -------------------------------------------------------------- commands

  /**
   * Input hook: runs a typed line through the script engine (aliases, `;`,
   * `#` commands, client commands). Always handled. While disconnected the
   * first command that would go to the game reconnects instead (or, offline,
   * says how to connect).
   */
  onCommand(text: string): boolean {
    this.userAction = true;
    this.userActionHandled = false;
    this.perf?.keyStart(KEY_ENTER);
    try {
      this.typed(text);
    } finally {
      this.userAction = false;
      this.perf?.keyEnd();
    }
    return true;
  }
  /**
   * `#map …` is the map's own (ADR 0219), and only what the player types
   * themselves: in an alias, a rule or a script it does nothing, so nothing
   * but their own hand takes the keys from the game's line.
   */
  private typed(text: string): void {
    const parts = /#map\b/i.test(text) ? noteWhole(splitCommands(text)) : [];
    if (!parts.some((p) => mapCommand(p) !== null)) return this.script.input(text);
    for (const p of parts) {
      const args = mapCommand(p);
      if (args === null) this.script.input(p);
      else {
        const said = this.mapSearch.command(args);
        if (said) this.sys(said);
      }
    }
  }

  /** Macro hook: runs the macro for a key; false when none is bound. */
  onMacroKey(key: string): boolean {
    if (!this.script.hasMacro(key)) return this.phonePageKey(key);
    this.userAction = true;
    this.userActionHandled = false;
    this.perf?.keyStart(KEY_MACRO);
    try {
      this.script.runMacro(key);
    } finally {
      this.userAction = false;
      this.perf?.keyEnd();
    }
    return true;
  }

  /** Phone only: Ctrl+1…9 or Alt+1…9 shows the pane strip's page at that position (ADR 0136 §5). */
  private phonePageKey(key: string): boolean {
    const m = /^(?:Ctrl|Alt)\+([1-9])$/.exec(key);
    return m !== null && this.cockpit.phonePageKey(Number(m[1]) - 1);
  }

  /** The engine's sender: to the game when connected. */
  private sendFromScript(text: string): void {
    const s = this.session.state;
    if (s !== 'disconnected' && s !== 'idle') {
      this.session.sendCommand(text);
      return;
    }
    // Rules and timers do not reconnect; a typed line or key does, once.
    if (!this.userAction || this.userActionHandled) return;
    this.userActionHandled = true;
    if (this.offline) this.sys('Not connected.');
    else this.connectLive();
  }

  /** Client commands from the engine (`#connect`, `#help` …). */
  private runClient(name: string, argText: string): void {
    const args = argText.split(/\s+/).filter(Boolean);
    switch (name) {
      case 'connect':
        this.connectLive();
        return;
      case 'disconnect':
        if (!this.isConnected) this.sys('Not connected.');
        else this.session.disconnect();
        return;
      case 'reconnect':
        if (this.replaying && this.isConnected) this.session.disconnect(REASON_REPLAY_STOP);
        this.replaying = false;
        this.offline = false;
        this.statusImpl.set({ replay: false });
        this.session.reconnect();
        return;
      case 'runlog':
        void this.runlog();
        return;
      case 'replay': {
        const speed = args[0] === undefined ? 1 : Number(args[0]);
        if (!Number.isFinite(speed) || speed < 0) {
          this.sys('Usage: #replay [speed]   (1 = real time, 0 = max speed)');
          return;
        }
        this.pickReplayFile(speed);
        return;
      }
      case 'help':
        this.help(argText);
        return;
      case 'menu':
        // The phone's main way into the ESC menu (ADR 0075); gone where the bar exists (ADR 0112).
        if (this.menuBar) this.sys(MENU_GONE_HINT);
        else this.onEscape?.();
        return;
      case 'panes':
      case 'exit':
        // The bar's popups (ADR 0099); without the bar, the ESC menu's frame.
        if (this.menuBar) this.menuBar.toggle(name);
        else this.openMenuAt(name);
        return;
      case 'profile':
      case 'scripts':
        // The windows where the bar exists (ADR 0103); else the ESC menu's frame.
        this.menuBar?.closePopup();
        this.openWindow(name);
        return;
      case 'settings':
        // The Settings popup where the bar exists (ADR 0107); else the ESC menu at Options.
        this.openSettings();
        return;
      case 'fullscreen': {
        const doc = this.el.ownerDocument;
        // With the bar, its toggle (it asks for the Esc key in fullscreen, ADR 0103).
        const ok = this.menuBar ? this.menuBar.toggleFullscreen() : canFullscreen(doc);
        if (ok && !this.menuBar) void toggleFullscreen(doc);
        if (!ok) this.sys('Fullscreen is not available in this browser.');
        return;
      }
      case 'perf':
        this.perfCommand(argText);
        return;
      case 'weather':
        // The weather effects trial (stage 28): `#weather demo`, `#weather stop`.
        if (this.weather) void this.weather.command(argText, (t) => this.sys(t));
        else this.sys('Weather effects are not available here.');
        return;
      default:
        this.sys(`Unknown command: #${name}`);
    }
  }

  private openMenuAt(target: MenuTarget): void {
    if (this.appUi?.openMenuAt) this.appUi.openMenuAt(target);
    else this.sys(`#${target} is not available here.`);
  }

  /** The Profile or Scripts window where the bar has them (ADR 0103); else the ESC menu's frame. */
  private openWindow(id: 'profile' | 'scripts'): void {
    if (this.menuBar && this.appUi?.toggleWindow) this.appUi.toggleWindow(id);
    else this.openMenuAt(id);
  }

  /** The bar's Settings and `#settings`: the popup's toggle (ADR 0107), else the ESC menu at Options. */
  private openSettings(): void {
    if (this.menuBar && this.appUi?.toggleSettings) return this.appUi.toggleSettings();
    this.menuBar?.closePopup();
    this.openMenuAt('settings');
  }

  /** Esc in the input with the output at the bottom (see the header). */
  private escape(): void {
    if (!this.menuBar) {
      this.onEscape?.();
      return;
    }
    // With the bar there is no ESC menu (ADR 0112): with nothing open, Esc opens the Exit popup.
    if (this.menuBar.closePopup(true)) return;
    if (this.appUi?.escapeWindow?.()) return;
    this.menuBar.open('exit');
  }

  /**
   * `#help [command | topic]` (ADR 0037). The manual is in a lazy chunk, so
   * the rows arrive a moment later; the chain keeps several `#help` in the
   * order they were typed. The rows go straight to the output pane: they
   * are not on the bus, so nothing records them and no rule fires on them.
   */
  private help(argText: string): void {
    this.helpChain = this.helpChain
      .then(() => import('./help-command'))
      .then((m) => {
        if (this.disposed) return;
        const out = m.helpOutput(argText, this.output.measureCells().cols);
        if (typeof out === 'string') this.sys(out);
        else this.output.pushStyled(out);
      })
      .catch((err: unknown) => this.sys(`#help failed: ${err instanceof Error ? err.message : String(err)}`));
  }

  /**
   * `#perf [report | worst | reset]` (ADR 0047): the latency monitor's
   * tables as rows, like `#help` (not on the bus: not recorded, no rule
   * fires). `#perf` alone turns the live overlay on or off (ADR 0135).
   */
  private perfCommand(argText: string): void {
    const perf = this.perf;
    if (!perf) return;
    this.helpChain = this.helpChain
      .then(() => import('./perf-command'))
      .then(async (m) => {
        if (this.disposed) return;
        if (m.parsePerf(argText) === 'overlay') {
          const on = await this.perfOverlayOn(!this.perfOverlay);
          if (!this.disposed) this.output.pushStyled(m.perfOverlayRow(on, this.output.measureCells().cols));
          return;
        }
        const win = this.el.ownerDocument.defaultView;
        const env = { userAgent: win?.navigator.userAgent ?? '', ratio: win?.devicePixelRatio ?? 1 };
        const out = m.perfOutput(argText, perf, env, this.output.measureCells().cols);
        if (typeof out === 'string') this.sys(out);
        else this.output.pushStyled(out);
      })
      .catch((err: unknown) => this.sys(`#perf failed: ${err instanceof Error ? err.message : String(err)}`));
  }

  /**
   * Turns the `#perf` overlay on or off (ADR 0135), loading its chunk the
   * first time, and remembers it for the tab's session (sessionStorage).
   * Returns whether it is on.
   */
  private async perfOverlayOn(on: boolean): Promise<boolean> {
    const perf = this.perf;
    if (!perf) return false;
    try {
      if (on) this.el.ownerDocument.defaultView?.sessionStorage.setItem(PERF_OVERLAY_KEY, '1');
      else this.el.ownerDocument.defaultView?.sessionStorage.removeItem(PERF_OVERLAY_KEY);
    } catch {
      /* no storage: on for this page only */
    }
    if (!on) {
      this.perfOverlay?.dispose();
      this.perfOverlay = null;
      return false;
    }
    if (this.perfOverlay) return true;
    const { PerfOverlay } = await import('./perf-overlay');
    if (this.disposed || this.perfOverlay) return this.perfOverlay !== null;
    this.perfOverlay = new PerfOverlay(this.cockpit.el, perf.rings, this.cockpit.gameEl, (fn) => this.cockpit.onLayout(fn));
    return true;
  }

  private async runlog(): Promise<void> {
    try {
      const name = await downloadRun(this.recorder);
      this.sys(name ? `Downloaded ${name}.` : 'No run to download yet.');
    } catch (err) {
      this.sys(`#runlog failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /** Opens a file picker (Enter is a user gesture) and replays the chosen log. */
  private pickReplayFile(speed: number): void {
    const doc = this.el.ownerDocument;
    this.fileInput?.remove();
    const fi = doc.createElement('input');
    fi.type = 'file';
    fi.accept = '.log,text/plain';
    fi.hidden = true;
    fi.className = 'wc-replay-file';
    fi.addEventListener('change', () => {
      const file = fi.files?.[0];
      fi.remove();
      if (this.fileInput === fi) this.fileInput = null;
      if (!file) return;
      file.text().then(
        (text) => this.startReplay(text, file.name, speed),
        (err: unknown) => this.sys(`Could not read ${file.name}: ${String(err)}`),
      );
    });
    this.fileInput = fi;
    this.el.appendChild(fi);
    fi.click();
  }

  /** Emits `view.settings` when the screen part of the settings changed. */
  private announceView(): void {
    const json = JSON.stringify(viewSnapshot(this.settings.get()));
    if (json === this.viewJson) return;
    this.viewJson = json;
    this.bus.emit('view.settings', { json });
  }

  private sys(text: string): void {
    this.bus.emit('sys.message', { text });
  }

  /** A UI pane line (template: `{value}` parts, src/app/ui-messages.ts). */
  ui(kind: 'system' | 'warn' | 'error', template: string): void {
    this.bus.emit('ui.message', uiMsg(kind, template));
  }
}

/** The assembler's way to the bus: its text through the poll's filter, the rest straight on. */
function beforeBus(bus: Bus, poll: InfoPoll): Pick<Bus, 'emit'> {
  return {
    emit: (type, payload) => {
      if (type === 'text.line') poll.line(payload as BusEvents['text.line']);
      else if (type === 'text.partial') poll.partial(payload as BusEvents['text.partial']);
      else bus.emit(type, payload);
    },
  };
}

/** A load warning without its `line N: ` (lines move as the text is edited). */
const warningKey = (w: string): string => w.replace(/^line \d+: /, '');

function defaultLocalStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
