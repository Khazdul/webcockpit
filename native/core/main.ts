// The shared core without a browser: the web client's App (src/app/app.ts)
// reduced to what has no page. Rust calls the `core…` functions at the end;
// everything for the window goes out in batches, one per call from Rust.

import './idb';
import { attachUiMessages } from '../../src/app/ui-messages';
import { messageRows } from '../../src/app/messages';
import { helpOutput } from '../../src/app/help-command';
import { ProfileWriteBack } from '../../src/app/writeback';
import { Bus } from '../../src/core/bus';
import { CLIENT_COMMIT, CLIENT_VERSION } from '../../src/core/build-info';
import type { BusEvents, Line, Socketish, StyleRun } from '../../src/core/types';
import { REASON_BACKGROUND_LOST, REASON_USER_RECONNECT, Session } from '../../src/net/session';
import { GameState } from '../../src/gmcp/state';
import { shieldsOf } from '../../src/gmcp/info-model';
import { CharacterStore } from '../../src/characters/store';
import { CharacterCollector } from '../../src/gmcp/character-record';
import { InfoPoll } from '../../src/gmcp/info-poll';
import { lazyDb } from '../../src/panes/context';
import { MapFiles } from './map-files';
import { GmcpCache } from '../../src/scripts/gmcp-cache';
import { ScriptHost } from '../../src/scripts/host';
import { ScriptLibrary } from '../../src/scripts/library';
import { realScheduler } from '../../src/script/engine/timers';
import { SettingsStore } from '../../src/settings/store';
import type { StyledRow } from '../../src/ui/output-pane';
import { ScriptEngine } from '../../src/script/engine';
import { normalizeKey } from '../../src/script/keys';
import { LineAssembler } from '../../src/text/assembler';
import { themeColors } from '../../src/theme/apply';
import { TRUECOLOR, gmcpKey } from '../../src/core/types';
import { Cockpit, type CockpitWire, type Popped } from './cockpit';
import type { FieldEvent } from '../../src/panes/script-pane';
import { AccountProfiles, FileProfiles, type Profiles } from './profiles';
import { currentSpace, takeSpaceMessage } from '../../src/core/space';
import { Cloud } from './cloud';
import { Usage } from './beat';
import { Runs } from './runs';
import { Weather } from './weather';
import { playedRuns } from './stats-runs';
import { PaneSurface } from './surface';
import { RecordingPaneSurface } from '../../src/panes/script-surface';
import type { PaneEnv } from './views/builtin';
import { StatisticsView } from './views/statistics';
import { TimersView } from './views/timers';
import { GroupView } from './views/group';
import { CharacterView } from './views/character';
import { Looks } from './looks';
import { CommView } from './views/comm';
import { MapView } from './views/map';
import { MapMarkHub } from '../../src/map/marks';
import { RoomNotes, isExitsLine } from '../../src/map/notes';
import { RunEventDeriver } from '../../src/runs/events';
import { type LockManagerLike, Recorder, STATUS as CAPTURE } from '../../src/capture/recorder';
import { viewSnapshot } from '../../src/settings/types';
import { RemoteEditService } from '../../src/remote/service';
import { type EditDoes, type RemoteWire, RemoteWindows } from './remote';
import type { FromMap } from './map';
import { type Look, lookOf } from './look';
import { GEAR_IDS } from './ui/gear-popups';
import { Menus } from './ui/menus';
import type { ToolWire } from './ui/tools';
import type { Ui, UiWire } from './ui/ui';
import { Applier, lint } from './apply';
import { Gate } from './gate';
import { Unsaved } from './unsaved';
import { linkFetch } from './link';
import { NEW_USER_SCRIPTS } from '../../src/scripts/bundled';
import { linksOf, type WireLink } from './links';

// ------------------------------------------------------------ to the window

/** [start, end, fg, bg, flags], colours -1 for the default. */
type WireRun = [number, number, number, number, number];
type Wire =
  | ['line', string, WireRun[], 0 | 1 | 2] // game text, a prompt, a local line
  | ['links', WireLink[]] // of the line just sent, when it has any
  | ['partial', string, WireRun[]]
  | ['echo', string]
  | ['mask', boolean]
  | ['macros', string[]]
  | ['state', string, string]
  | ['anchor', number] // the line just sent may get others after it
  | ['after', number, string, WireRun[]]
  | ['quit']
  | UiWire // the menus' (['modal', true]: they have the keys and the mouse)
  | ToolWire
  | ['ownModal', string] // a popup in that pane's own window has its mouse and keys; '': no more
  | ['pick'] // the player chooses a map file
  | ['fullscreen']
  | ['browse', string] // an address for the desktop's browser
  | ['look', Look]
  | ['restart']
  | ['unsaved', string] // why something is not on the disk; '' when all is
  | RemoteWire
  | ['split', number]
  | CockpitWire;

/** A change of space loads the page again (src/core/space.ts): here the app starts again. */
(globalThis as { location: unknown }).location = { pathname: '/', search: host.read('check-sky.txt') ?? '', replace: () => out(['restart']) };

let batch: Wire[] = [];
const out = (w: Wire): void => void batch.push(w);
const flush = (): void => {
  if (batch.length === 0) return;
  const b = batch;
  batch = [];
  host.emit(JSON.stringify(b));
};

const wireRuns = (runs: readonly StyleRun[]): WireRun[] =>
  runs.map((r) => [r.start, r.end, r.fg ?? -1, r.bg ?? -1, (r.bold ? 1 : 0) | (r.italic ? 2 : 0) | (r.underline ? 4 : 0) | (r.inverse ? 8 : 0) | (r.blink ? 16 : 0)]);

/** Our own lines' colours, readable on the background of the settings. */
/** The game text's own colour. */
let noteFg = 0xc0c0c0;
let palette = themeColors('#000000').ui;
const ui = (name: string): number => TRUECOLOR | parseInt((palette[name] ?? '#c0c0c0').slice(1), 16);
const classes = (): Record<string, number> => ({
  'wc-msg': ui('item'),
  'wc-msg-state': ui('body'),
  'wc-msg-neg': ui('note'),
  'wc-syn-cmd': ui('syn-cmd'),
  'wc-syn-brace': ui('syn-brace'),
  'wc-syn-delim': ui('syn-delim'),
  'wc-syn-var': ui('syn-var'),
  'wc-syn-code': ui('syn-code'),
  'wc-syn-comment': ui('body'),
  'wc-help-group': ui('section'),
  'wc-help-heading': ui('title'),
  'wc-help-syntax': ui('active'),
  'wc-help-text': ui('body'),
  'wc-help-note': ui('hint'),
  'wc-help-code': ui('item'),
  'wc-note-label': TRUECOLOR | noteFg,
  'wc-note-text': ui('hint'),
});
let CLS = classes();
/** Bold 1, italic 2 (src/ui/ui.css). */
const CLS_STYLE: Record<string, number> = { 'wc-help-group': 1, 'wc-help-heading': 1, 'wc-help-syntax': 1, 'wc-note-label': 1, 'wc-note-text': 2 };

// ----------------------------------------------------------------- the core

let sock: Socketish | null = null;
const socketFactory = (): Socketish => {
  const s: Socketish = {
    onOpen: null,
    onData: null,
    onClose: null,
    connect: () => host.connect(),
    send: (b) => host.send(b),
    close: () => {
      if (sock === s) sock = null;
      host.close();
    },
  };
  sock = s;
  return s;
};

const bus = new Bus();
const store = new SettingsStore({ win: null });
const openDb = lazyDb();
const poll: InfoPoll = new InfoPoll({
  bus,
  now: Date.now,
  scheduler: realScheduler,
  send: (text) => session.sendHidden(text),
  live: () => session.state === 'playing',
  passwordMode: () => session.passwordMode,
  enabled: () => store.get().character.fetchInfo,
  waiting: () => game.group.selfFlags.waiting,
  dataAt: () => game.info.at,
  complete: () => game.info.complete,
  everyMs: () => store.get().character.pollEvery * 1000,
  events: () => store.get().character.pollOn,
  castPendingUntil: () => game.timers.castPendingUntil(),
  apply: (answer, mark) => game.applyPoll(answer, mark),
  mark: () => game.char.vitalsMark(),
  affectCount: () => game.timers.affectCount(),
  windowSize: () => session.windowSize,
});
// Before the lines of ours and the recorder (App).
const runEvents = new RunEventDeriver().attach(bus);
attachUiMessages(bus);
/** The page of the shared code: it only ever hears that it goes away, and saves. */
const page = {
  saves: [] as (() => void)[],
  addEventListener(type: string, fn: () => void): void {
    if (type === 'pagehide') this.saves.push(fn);
  },
  removeEventListener(_type: string, fn: () => void): void {
    this.saves = this.saves.filter((x) => x !== fn);
  },
};
const game = new GameState({ storage: localStorage, timers: { openDb, win: page as unknown as Window } });
/** The poll holds back its answer's text before anyone sees it (App). */
function beforeBus(bus: Bus, poll: InfoPoll): Pick<Bus, 'emit'> {
  return {
    emit: (type, payload) => {
      if (type === 'text.line') poll.line(payload as BusEvents['text.line']);
      else if (type === 'text.partial') poll.partial(payload as BusEvents['text.partial']);
      else bus.emit(type, payload);
    },
  };
}
/** One program, one recorder: nobody else can hold a character's run. */
const held = new Set<string>();
const locks: LockManagerLike = {
  async request(name, _o, fn) {
    if (held.has(name)) return fn(null);
    held.add(name);
    try {
      await fn({ name });
    } finally {
      held.delete(name);
    }
  },
};
const recorder = new Recorder(bus, {
  events: runEvents,
  locks,
  win: page as unknown as Window,
  onStatus: (s) => s === CAPTURE.error && sys('The run could not be recorded.'),
});
const runs = new Runs(recorder, locks, (text) => sys(text));
runEvents.subscribe(() => runs.noteRun());
let lookNow = '';
/** The window draws the game text and the input line by these. */
function tellLook(): void {
  const l = lookOf(store.get());
  const json = JSON.stringify(l);
  if (json === lookNow) return;
  lookNow = json;
  noteFg = l.fg;
  palette = themeColors(store.get().appearance.bg).ui;
  CLS = classes();
  out(['look', l]);
}
let view = '';
let left = false;
const announceView = (): void => {
  const json = JSON.stringify(viewSnapshot(store.get()));
  if (json === view) return;
  view = json;
  bus.emit('view.settings', { json });
};
store.subscribe(announceView);
store.subscribe(tellLook);
store.subscribe((n, p) => n.output.splitShare !== p.output.splitShare && out(['split', n.output.splitShare]));
const assembler = new LineAssembler(beforeBus(bus, poll));
const session = new Session({ bus, sink: assembler, socketFactory, onMssp: (vars) => game.mssp(vars), onFrameEnd: () => poll.frameEnd(), linkFetch: linkFetch() });
// (Told a moment later: the first file is written before there is anybody to tell.)
const unsaved = new Unsaved({
  say: (text) => queueMicrotask(() => (sys(text), menus.say(text))),
  mark: (why) => queueMicrotask(() => (out(['unsaved', why ?? '']), menus.bar.unsaved(why))),
  write: (path, text) => host.write(path, text),
});
const profiles = currentSpace().kind === 'account' ? new AccountProfiles() : new FileProfiles(unsaved);
const profileStore: Profiles = profiles instanceof AccountProfiles ? profiles.store : profiles;
const settings: { profile: string; windows: Record<string, Popped> } = { profile: 'default', windows: {}, ...(JSON.parse(host.read('settings.json') ?? '{}') as object) };
const saveSettings = (): void => unsaved.write('settings.json', `${JSON.stringify(settings, null, 2)}\n`);
let cols = 80;

// ---------------------------------------------------------------- the panes

/** Holds back what nobody typed while MUME asks for a password. */
const gate = new Gate({ hidden: () => session.passwordMode, playing: () => session.state === 'playing', say: (text) => sys(text) });
const cockpit = new Cockpit(store, settings.windows, saveSettings, out, () => out(['focus', '', 0, false]), (at) => menus.dockLook({ ...at, x: at.x + padding(), y: at.y + padding() }), GEAR_IDS, (id) => menus.gear(id));
const wakes = new Map<string, ReturnType<typeof setTimeout>>();
const paneEnv: PaneEnv = {
  game,
  settings: store,
  send: (command) => void (gate.open() && session.sendCommand(command)),
  playing: () => session.state === 'playing',
  canCommand: () => session.state === 'playing' && !poll.readsInput(),
  changed: (p) => cockpit.changed(p.id),
  wake: (p, at) => {
    clearTimeout(wakes.get(p.id));
    wakes.set(p.id, setTimeout(() => cockpit.changed(p.id), Math.max(0, at - Date.now())));
  },
};
const looks = new Looks(game, store, openDb);
looks.subscribe(() => {
  for (const id of ['character', 'group'] as const) cockpit.changed(id);
});
const character = new CharacterView(paneEnv, looks, (who) => menus.openLook(who));
const comm = new CommView({ ...paneEnv, tip: (text) => cockpit.say('comm', text), copy: (text) => (out(['copy', text, false]), out(['copy', text, true])), focus: (field) => cockpit.focusField('comm', field, false) }, looks, bus, openDb);
const marks = new MapMarkHub();
const notes = new RoomNotes({ enabled: () => store.get().mapper.notes });
let cell = { w: 0, h: 0, dpr: 1 };
/** Round the client, logical px: whole device px, as the window has it. */
const padding = (): number => Math.round(store.get().appearance.padding * cell.dpr) / cell.dpr;
/** In a window of its own, perhaps on a screen of another scale. */
let mapCell: typeof cell | null = null;
const files = new MapFiles(lazyDb(undefined, { device: true }), (n, bytes) => host.post(host.pack({ t: 'check', n, bytes })), () => out(['pick']));
const map = new MapView({ ...paneEnv, bus, files, marks, notes, looks, cell: () => (mapCell && cockpit.isOwn('map') ? mapCell : cell), tell: (draw) => cockpit.tell('map', draw) });
const played = playedRuns({ deriver: runEvents, recorder, library: () => runs.library() });
const statistics = new StatisticsView({
  ...paneEnv, ...played,
  tip: (text) => cockpit.say('statistics', text), copy: (text) => (out(['copy', text, false]), out(['copy', text, true])),
});
for (const p of [character, new GroupView(paneEnv, looks, (who) => menus.openLook(who)), new TimersView(paneEnv), comm, map, statistics]) cockpit.add(p);
game.subscribe((part) => {
  if (part === 'char') (character.settle(), statistics.settle());
  if (part !== 'clock') for (const id of ['character', 'group', 'timers'] as const) cockpit.changed(id);
  if (part === 'char') cockpit.relayout(); // the name is a title
});
const weather = new Weather({ bus, game, settings: store, cockpit, playing: () => menus.playing, post: (m) => host.sky(host.pack(m)),
  runs: { subscribe: (fn) => runEvents.subscribe(fn), live: () => played.runs.current()?.events ?? [], chain: () => played.runs.chainEvents() } });
cockpit.onLaid = () => weather.sync();
store.subscribe(() => weather.sync());
cockpit.onLayout(() => {
  const c = Math.max(1, cockpit.game.w);
  if (c === cols && cockpit.game.h === rows) return;
  cols = c;
  rows = cockpit.game.h;
  session.setWindowSize(cols, rows);
  bus.emit('view.size', { cols, rows });
});
let rows = 0;

/** Rows that are ours, not the game's: no rule sees them. */
function print(rows: readonly StyledRow[], after?: number): void {
  for (const row of rows) {
    let text = '';
    const runs: WireRun[] = [];
    for (const s of row.segs) {
      const cls = (s.cls ?? row.cls).split(' ').pop()!;
      const at = text.length;
      text += s.text;
      if (text.length === at) continue;
      runs.push(s.run ? wireRuns([{ start: at, end: text.length, ...s.run }])[0]! : [at, text.length, CLS[cls] ?? -1, -1, CLS_STYLE[cls] ?? 0]);
    }
    out(after === undefined ? ['line', text, runs, 2] : ['after', after, text, runs]);
  }
}

const sys = (text: string): void => bus.emit('sys.message', { text });
const writeBack = new ProfileWriteBack(profiles.asStore(), {
  onError: (m) => sys(`Profile not saved: ${m}`),
  onRefused: (m) => sys(m),
});

const isConnected = (): boolean => session.state === 'connecting' || session.state === 'login' || session.state === 'playing';
/** A typed line or a key reconnects once; rules and timers never do (App.sendFromScript). */
let userAction = false;

function sendFromScript(text: string): void {
  if (isConnected()) void (gate.open() && session.sendCommand(text));
  else if (userAction) {
    userAction = false;
    session.connect();
  }
}

const script: ScriptEngine = new ScriptEngine({
  send: (text) => sendFromScript(text),
  message: sys,
  client: (name, args) => client(name, args.trim()),
  onVariable: (name, value) => writeBack.queue(name, value),
  onTyped: (change) => {
    if (!writeBack.typed(change)) sys('Not saved to the profile: no profile is loaded.');
  },
  report: (r) => print(messageRows(r, cols)),
  scriptCommand: (name, args) => {
    if (scripts) scripts.command(name, args);
    else sys(`#${name}: the scripts have not started.`);
  },
});

function client(name: string, args: string): void {
  switch (name) {
    case 'connect':
      return session.connect();
    case 'disconnect':
      return isConnected() ? session.disconnect() : sys('Not connected.');
    case 'reconnect':
      return session.reconnect();
    // What the bar's buttons do: Exit asks, and keeps the run.
    case 'exit':
    case 'settings':
    case 'fullscreen':
      return void menus.press(name);
    case 'help': {
      const help = helpOutput(args, cols);
      return typeof help === 'string' ? sys(help) : print(help);
    }
    case 'profile':
      return void profileCommand(args);
    case 'scripts':
      return menus.scripts();
    case 'panes':
      return paneCommand(args);
    default:
      sys(`#${name} is not in this client yet.`);
  }
}

async function profileCommand(args: string): Promise<void> {
  const names = await profiles.names();
  if (!args) return sys(`Profile ${settings.profile}. Choose with #profile <name>: ${names.join(', ')}. #profile edit opens the editor.`);
  const edit = /^edit(?: (.+))?$/.exec(args);
  if (edit && !names.includes(args)) return menus.editProfile(edit[1] ?? settings.profile);
  if (!names.includes(args)) return sys(`There is no profile ${args}. There are: ${names.join(', ')}.`);
  await chooseProfile(args);
  if (!isConnected()) sys(`Profile ${args} is chosen.`);
}

/** `#panes`: the list; `#panes <name> [on|off|window|client]`. */
function paneCommand(args: string): void {
  const [name = '', what = ''] = args.toLowerCase().split(/\s+/);
  const list = cockpit.list();
  if (!name) return list.forEach((p) => sys(`${p.id.padEnd(16)} ${p.on ? 'on' : 'off'}${p.own ? ', in a window of its own' : ''}  (${p.title})`));
  const p = list.find((q) => q.id === name) ?? list.find((q) => q.id.split('/').pop() === name || q.title.toLowerCase().startsWith(name));
  if (!p) return sys(`There is no pane ${name}. #panes lists them.`);
  if (!['', 'on', 'off', 'window', 'client'].includes(what)) return sys(`#panes ${name} on, off, window (one of its own) or client (back in this one).`);
  if (what === 'window') {
    cockpit.setOn(p.id, true);
    cockpit.popOut(p.id);
  }
  else if (what === 'client') cockpit.popIn(p.id);
  else cockpit.setOn(p.id, what === 'on' ? true : what === 'off' ? false : !p.on);
}

const applier = new Applier({ profiles: profileStore, script, writeBack, sys });
const liveFns = new Set<() => void>();
const isLive = (name: string): boolean => settings.profile === name && isConnected();

async function loadProfile(): Promise<void> {
  // (Read again at every connection, so a file edited elsewhere is taken up.)
  const name = settings.profile;
  await writeBack.flush();
  const text = await profiles.text(name);
  if (text === null) return sys(`Profile ${name} not found; no profile loaded.`);
  const r = script.loadProfile(text);
  if (!r.ok) {
    void writeBack.setTarget(null);
    return sys(`Profile ${name} not loaded: ${r.reason}`);
  }
  void writeBack.setTarget(name);
  applier.loaded(r.warnings);
  sys(`Profile ${name} loaded${r.warnings.length ? ` with ${r.warnings.length} warnings:` : '.'}`);
  for (const w of r.warnings.slice(0, 10)) sys(`  ${w}`);
}

// The state follows the bus before the rules and the panes do (App): the
// timers are saved by it, and a lost connection clears what it left.
game.attach(bus);
runEvents.shareGroup(game);
game.subscribe((part) => {
  const shields = part === 'info' ? shieldsOf(game.info.answer) : null;
  if (shields) bus.emit('info.shields', shields);
});
game.timers.onEffect((e) => poll.effect(e));
const characters = new CharacterStore(openDb);
// The character's record for the account (ADR 0180), as the web keeps it. After the game state, whose reset on a lost
// connection comes first; it only listens, and writes a snapshot at the web's moments.
const collector = new CharacterCollector({
  bus,
  game,
  store: characters,
  now: Date.now,
  scheduler: realScheduler,
  enabled: () => currentSpace().kind === 'account',
});
/** The poll runs while the Character pane is on (the web's `syncInfo`). */
let releaseInfo: (() => void) | null = null;
function holdInfo(): void {
  const want = cockpit.isOn('character');
  if (want === (releaseInfo !== null)) return;
  if (want) releaseInfo = poll.open();
  else {
    releaseInfo?.();
    releaseInfo = null;
  }
}
store.subscribe((next, prev) => {
  holdInfo();
  const [n, p] = [next.character, prev.character];
  if (n.fetchInfo !== p.fetchInfo || n.pollEvery !== p.pollEvery) poll.changed();
});
holdInfo();
script.attach(bus);
game.installRules(script.system);
game.timers.installRules(script.system);
runEvents.installRules(script.system);
const remote = new RemoteWindows(out);
new RemoteEditService({ bus, send: (pkg, data) => session.gmcp.send(pkg, data), isReplay: () => false, sys, loadUi: async () => remote });

// The game state takes each message first: scripts see it current (App).
const gmcp = new GmcpCache();
gmcp.attach(bus, (m) => game.take(m));

const library = new ScriptLibrary();
let scripts: ScriptHost | null = null;
async function startScripts(): Promise<void> {
  await library.init();
  // As the web's for a new player (ADR 0078); an account's scripts are the account's to choose.
  if (store.fresh && currentSpace().kind === 'device') await library.enableForNewUser(NEW_USER_SCRIPTS);
  const h = new ScriptHost({
    engine: script,
    bus,
    library,
    game,
    send: sendFromScript,
    print,
    message: sys,
    cols: () => cols,
    storage: localStorage,
    gmcp,
    // What they show goes to the recorded run too (ADR 0053 P1).
    panes: new RecordingPaneSurface(new PaneSurface(cockpit, store), (id, snap) => bus.emit('view.pane', { id, snap })),
    map: marks,
  });
  await h.start();
  scripts = h;
}

/** The popup in a pane's own window, which has its mouse; and a cell of that window. */
const ownPopup = (win: string): { ui: Ui; w: number; h: number } | null => {
  const c = win && menus.own?.pane === win ? cockpit.ownCell(win) : undefined;
  return c ? { ui: menus.own!.ui, w: c.w, h: c.h } : null;
};

const cloud = new Cloud({
  profiles: profiles.asStore(),
  settings: store,
  library: () => library,
  profile: () => settings.profile,
  runs,
  releaseLooks: () => looks.release(),
  forgetLooks: () => looks.forget(),
  character: () => charName || null,
  sys,
  mask: (on) => out(['mask', on]),
});

const chooseProfile = async (name: string): Promise<void> => {
  settings.profile = name;
  saveSettings();
  if (isConnected()) await loadProfile();
  for (const fn of [...liveFns]) fn();
};
const menus = new Menus({
  out,
  cloud,
  store,
  cockpit,
  library,
  sys,
  profile: () => settings.profile,
  profiles: () => profiles.names(),
  chooseProfile,
  profileStore,
  editing: {
    commit: (name, build, quiet) => applier.commit(name, build, { live: isLive(name), quiet }),
    isLive,
    onLive: (fn) => (liveFns.add(fn), () => liveFns.delete(fn)),
    settle: () => writeBack.flush(),
    lint,
    colors: () => {
      const a = store.get().appearance;
      return { ansi: a.ansi, fg: a.fg, bg: a.bg };
    },
  },
  connected: isConnected,
  running: (name) => (isConnected() && scripts ? scripts.isRunning(name) : null),
  enter: () => {
    if (!isConnected()) runs.newGame();
    session.connect();
  },
  leave: () => session.disconnect(),
  clock: () => game.clock.nextTransition(Date.now()),
  capture: () => recorder.status,
  files,
  ownView: (pane) => cockpit.ownView(pane),
  // As the window places it (app/src/main.rs `Win::grid`, `App::place` and
  // `draw_now`): one row of the cells from the window's top.
  inputRow: () => {
    const [r, { w, h, dpr }] = [cockpit.inputRow, cell];
    if (!r || !h) return null;
    const pad = padding() * dpr;
    const top = Math.round(r.y * h) + pad;
    const foot = top + h;
    return { right: ((r.x + r.w) * w + pad) / dpr, y: top / dpr, h: h / dpr, top: top / dpr, foot: foot / dpr, cw: w / dpr, notice: r.notice };
  },
  runs,
  characters,
  looks: { game, looks },
  sky: (m) => host.sky(host.pack(m)),
  viewed: () => (usage.viewed(), weather.sync()),
});
const usage = new Usage(() => (menus.playing ? 'playing' : 'menu'));
bus.on('link.rtt', ({ ms, suspect }) => menus.bar.link(ms, suspect));
game.subscribe((part) => part === 'clock' && menus.bar.clock());
cockpit.onLayout(() => menus.moved());

let macrosAt = -1;
let macros = '';
let listKey = false;
/** The window decides itself whether a key is a macro, so it must know them. */
function tellMacros(): void {
  const stores = [script.user, script.scripts, script.system];
  const at = stores.reduce((n, s) => n + s.version, 0);
  // (Escape is the list's while one is open; everything else is still typed to the game.)
  const list = cockpit.listOpen;
  if (at === macrosAt && list === listKey) return;
  macrosAt = at;
  listKey = list;
  const names = [...(list ? ['Escape'] : []), ...stores.flatMap((s) => s.rules('macro').map((r) => r.pattern)).map((k) => normalizeKey(k) ?? k)];
  const key = names.join('\n');
  if (key === macros) return;
  macros = key;
  out(['macros', names]);
}

const show = (l: Line, kind: 0 | 1 | 2): void => {
  out(['line', l.text, wireRuns(l.runs), kind]);
  const links = l.tags.length > 0 ? linksOf(l) : null;
  if (links) out(['links', links]);
};
/** Exits lines: a room's note comes after them. */
const anchors = new WeakMap<Line, number>();
let anchorSeq = 0;
bus.on('text.display', ({ line, source, local }) => {
  show(line, local ? 2 : source.prompt ? 1 : 0);
  if (local || !notes.wanted() || !isExitsLine(source)) return;
  anchors.set(line, ++anchorSeq);
  out(['anchor', anchorSeq]);
});
notes.attach(bus, {
  watchAnchor: () => {},
  insertAfter: (line, rows) => {
    const id = anchors.get(line);
    if (id !== undefined) print(rows, id);
    return id !== undefined;
  },
});
bus.on('text.displayPartial', ({ line }) => out(['partial', line.text, wireRuns(line.runs)]));
bus.on('sys.message', ({ text }) => {
  const t = `[SYSTEM] ${text}`;
  out(['line', t, [[0, t.length, ui('yellow'), -1, 0]], 2]);
});
// There is no UI pane: what would be missed goes to the game text (its
// system lines are in `sys.message` already).
bus.on('ui.message', (m) => {
  if (m.kind === 'system') return;
  const t = `[${m.name ?? m.tag ?? m.kind.toUpperCase()}] ${m.parts.map((p) => (typeof p === 'string' ? p : p.value)).join('')}`;
  out(['line', t, [[0, t.length, ui(m.kind === 'error' ? 'err' : m.kind === 'warn' ? 'note' : 'item'), -1, 0]], 2]);
});
bus.on('cmd.sent', (c) => {
  if (!c.secret && c.echo !== false && c.text !== '') out(['echo', c.text]);
});
bus.on('telnet.echo', ({ serverEchoes }) => out(['mask', serverEchoes]));
let charName = '';
bus.on('gmcp', (m) => {
  map.keep(gmcpKey(m), m);
  const n = gmcpKey(m) === 'char.name' ? (m.data as { name?: unknown } | undefined)?.name : null;
  if (typeof n === 'string' && n) charName = n;
});
bus.on('conn.state', ({ state, reason }) => {
  out(['state', state, reason ?? '']);
  menus.bar.state(state);
  for (const fn of [...liveFns]) fn();
  if (state === 'playing' || state === 'disconnected') cloud.playing(state === 'playing');
  if (state === 'connecting') {
    assembler.reset();
    sys('Connecting to MUME...');
    void loadProfile();
  }
  if (state === 'login') sys('Connected.');
  if (state === 'playing') sys(`${charName || 'Character'} logged in.`);
  if (state === 'disconnected') {
    out(['mask', false]);
    void writeBack.flush();
    sys(`Connection closed: ${reason === REASON_BACKGROUND_LOST ? 'the link was lost while the computer slept' : reason || 'unknown reason'}`);
    void runs.ended().catch(() => {});
    if (reason !== REASON_USER_RECONNECT) sys('Press Enter to reconnect.');
  }
});

// ---------------------------------------------------------------- from Rust

const user = (fn: () => void): void => {
  userAction = true;
  poll.activity();
  try {
    gate.as('hand', fn);
  } finally {
    userAction = false;
  }
};

Object.assign(globalThis, {
  /** `enter`: into the game at once, without the start page (--enter). */
  coreStart(enter: boolean): void {
    menus.begin(enter);
    usage.start();
    sys(`MUME Cockpit for the desktop, core ${CLIENT_VERSION} (${CLIENT_COMMIT}).`);
    const said = takeSpaceMessage();
    if (said) sys(said);
    void store
      .load()
      .then(() => out(['split', store.get().output.splitShare]))
      .then(announceView)
      .then(tellLook)
      .then(startScripts)
      .then(() => void runs.sweep())
      .catch((e: unknown) => sys(`Scripts could not start: ${e instanceof Error ? e.message : String(e)}`))
      .then(async () => {
        if (!(await cloud.fresh())) {
          menus.ready(said);
          return cloud.start();
        }
        // The account's things first, and the profile its web client plays with.
        sys('Fetching the account...');
        await Promise.race([cloud.start(), new Promise((r) => setTimeout(r, 10_000))]);
        const chosen = store.get().profile;
        settings.profile = (await profiles.names()).includes(chosen) ? chosen : 'default';
        saveSettings();
        menus.ready(said);
      });
  },
  coreNet(what: 'open' | 'data' | 'close' | 'woke', v: Uint8Array | string): void {
    if (what === 'data') gate.as('text', () => sock?.onData?.(v as Uint8Array));
    else if (what === 'open') sock?.onOpen?.();
    // The computer has slept: a ping tells whether the game is still there.
    else if (what === 'woke') session.checkAlive();
    else sock?.onClose?.(v as string);
  },
  coreSubmit(text: string, secret: boolean): void {
    if (cloud.line(text)) return;
    if (secret && isConnected()) return void session.sendCommand(text);
    // (Not commands of the shared engine's.)
    const mine = /^\s*#runs\b\s*(.*?)\s*$/i.exec(text);
    const sky = /^\s*#weather\b\s*(.*?)\s*$/i.exec(text);
    if (sky) return sys(weather.command(sky[1]!));
    if (mine) return void runs.command(mine[1]!).catch((e: unknown) => sys(`#runs: ${e instanceof Error ? e.message : String(e)}`));
    user(() => script.input(text));
  },
  /** (The window holds a macro back under a mask; the mask may be on its way there.) */
  coreKey: (name: string): void => {
    if (name === 'Escape' && cockpit.listOpen) return cockpit.closeLists();
    user(() => void (gate.open() && script.runMacro(name)));
  },
  /** The window in cells, the input line's row among them. */
  coreSize(c: number, r: number, w: number, h: number, dpr: number, pw: number, ph: number, full: boolean): void {
    menus.bar.full = full;
    // `pw`, `ph`: inside the padding. The menus have the whole window.
    const pad = 2 * padding();
    menus.ui.resize(pw / dpr + pad, ph / dpr + pad, dpr, { w: w / dpr, h: h / dpr });
    cell = { w, h, dpr };
    cockpit.resize(c, r, { w: w / dpr, h: h / dpr, dpr, W: pw / dpr, H: ph / dpr });
    map.sync();
  },
  /** The mouse on a sheet or, while the menus have it, anywhere: logical px of a window ('' the client's). */
  coreMenuMouse: (win: string, what: 'move' | 'down' | 'up' | 'leave' | 'wheel', x: number, y: number, n: number, shift: boolean): void => {
    if (!win && what === 'move') menus.pointer(x, y);
    (win ? menus.tools.get(win) : menus.ui)?.mouse(what, x, y, n, shift);
  },
  coreMenuKey: (win: string, name: string, text: string, letter: string): void => (win ? menus.tools.get(win) : menus.ui.top ? menus.ui : (menus.own?.ui ?? menus.ui))?.key(name, text, letter),
  /** A window of the menus' own: its size, or that it is to close or lost the keys; '' the client's, which only does that. */
  coreTool: (id: string, what: 'size' | 'close' | 'blur', w: number, h: number, cw: number, ch: number, dpr: number): void => (id ? menus.tools.told(id, what, w, h, cw, ch, dpr) : menus.ui.top?.blur?.()),
  coreSeen: (on: boolean): void => usage.seen(on),
  corePicked: (name: string, bytes: ArrayBuffer, why: string): void => files.picked(name, bytes, why),
  coreSplit: (share: number): void => store.update({ output: { ...store.get().output, splitShare: share } }),
  coreEdit: (key: string, does: EditDoes, text: string): void => remote.done(key, does, text),
  coreMap: (b: ArrayBuffer): void => map.take(host.unpack(b) as FromMap),
  /** The mouse in cells of a window: '' the client's, else a pane's own. */
  coreMouse: (win: string, what: 'move' | 'down' | 'up' | 'leave' | 'press', x: number, y: number, shift: boolean): void => {
    // (Told of every press, also on what is not a pane.)
    if (what === 'press') return cockpit.closeLists({ win, x, y });
    if (what === 'down') poll.activity();
    const popup = ownPopup(win);
    if (popup) return popup.ui.mouse(what, x * popup.w, y * popup.h, 1);
    gate.as('hand', () => cockpit.mouse(win, what, x, y, shift));
  },
  coreWheel: (win: string, x: number, y: number, dx: number, dy: number, shift: boolean): void => {
    const popup = ownPopup(win);
    if (popup) return popup.ui.mouse('wheel', x * popup.w, y * popup.h, dy);
    gate.as('hand', () => cockpit.wheel(win, x, y, dx, dy, shift));
  },
  coreField: (pane: string, id: number, type: FieldEvent['type'], text: string, seq: number): void =>
    gate.as('hand', () => cockpit.field(pane, id, (type === 'key' ? { type, key: text } : type === 'cancel' ? { type } : { type, text }) as FieldEvent, seq)),
  /** A pane's own window: its size, or that it was closed. */
  coreOwn(pane: string, c: number, r: number, w: number, h: number, dpr: number): void {
    if (!cockpit.has(pane)) return;
    if (pane === 'map' && c > 0) mapCell = { w, h, dpr };
    if (c > 0) cockpit.resizeOwn(pane, c, r, { w: w / dpr, h: h / dpr, dpr });
    else cockpit.close(pane);
    if (pane === 'map') map.sync();
  },
  /** The storage thread could not write, or now it could (''). */
  coreSaved: (why: string): void => unsaved.set('data', why || null),
  coreQuit(): void {
    unsaved.again();
    session.disconnect();
    for (const save of page.saves) save();
    const saved = [menus.leaving(), writeBack.flush(), library.flush(), store.flush(), game.timers.idle(), collector.settled()];
    void Promise.allSettled(saved)
      .then(() => cloud.leave())
      .finally(() => (left = true));
  },
  /** 1 when nothing more is to be done after `coreQuit`. */
  coreLeft: (): number => Number(left),
  /** After every call: rules may have changed, and the batch goes out. */
  coreFlush(): void {
    tellMacros();
    // The game's text goes first: it does not wait for the panes to be worked out.
    if (batch.some((w) => w[0] === 'line' || w[0] === 'partial')) flush();
    cockpit.flush();
    menus.flush();
    menus.tools.flush();
    flush();
  },
});
