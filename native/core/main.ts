// The shared core without a browser: the web client's App (src/app/app.ts)
// reduced to what has no page. Rust calls the `core…` functions at the end;
// everything for the window goes out in batches, one per call from Rust.

import './idb';
import { attachUiMessages } from '../../src/app/ui-messages';
import { messageRows } from '../../src/app/messages';
import { ProfileWriteBack } from '../../src/app/writeback';
import { Bus } from '../../src/core/bus';
import { CLIENT_COMMIT, CLIENT_VERSION } from '../../src/core/build-info';
import type { BusEvents, Socketish } from '../../src/core/types';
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
import { ScriptEngine } from '../../src/script/engine';
import { normalizeKey } from '../../src/script/keys';
import { LineAssembler } from '../../src/text/assembler';
import { gmcpKey } from '../../src/core/types';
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
import { RoomPane } from './views/room';
import { StatisticsView } from './views/statistics';
import { TimersView } from './views/timers';
import { GroupView } from './views/group';
import { CharacterView } from './views/character';
import { Looks } from './looks';
import { CommView } from './views/comm';
import { OwnNotes } from './own-notes';
import { MapView, fromMap, sayUnder } from './views/map';
import { FIELDS, FullMap, type FullWire } from './full-map';
import { Player, type PlayerWire } from './player';
import { MapMarkHub } from '../../src/map/marks';
import { RoomNotes } from '../../src/map/notes';
import { ExitsLine } from './exits-line';
import { lab } from './lab-now';
import { FogKeeper, theFog } from './fog/keeper';
import { PlaceWatch } from './place';
import { NoticeBoard, NoticeWatch, type NoticeWire } from './notices';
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
import { GameText, type TextWire } from './text';
import { help } from './help';
import { linkFetch } from './link';
import { LuaLater } from './lua-later';
import { runningMark } from './running';
import { NEW_USER_SCRIPTS } from '../../src/scripts/bundled';

// ------------------------------------------------------------ to the window

type Wire =
  | TextWire
  | PlayerWire
  | ['player', [inset: [number, number, number, number], band: number] | null] // a run is played on this part of the window
  | ['mask', boolean]
  | ['fill', string] // a word for the input line
  | ['macros', string[]]
  | ['state', string, string]
  | ['quit']
  | ['closing', boolean] // the popup that asks about a window that is to close stands, or is gone
  | UiWire // the menus' (['modal', true]: they have the keys and the mouse)
  | ToolWire
  | ['ownModal', string] // a popup in that pane's own window has its mouse and keys; '': no more
  | ['pick'] // the player chooses a map file
  | ['fullscreen']
  | ['browse', string] // an address for the desktop's browser
  | ['look', Look]
  | ['restart']
  | ['ready'] // the start page, or the game, is painted with all the app has read
  | ['unsaved', string] // why something is not on the disk; '' when all is
  | RemoteWire
  | ['split', number]
  | NoticeWire
  | FullWire // the map in all of a window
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

/** The game's own words: while a run is played (player.ts) they wait, or they would stand in its text. */
let kept: Wire[] | null = null;
let played: Player | null = null;
const ofGame = (w: Wire): void => void (kept ?? batch).push(w);
const text = new GameText(ofGame, () => settings.events);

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
const settings: { profile: string; windows: Record<string, Popped>; events: boolean; updates: boolean } = { profile: 'default', windows: {}, events: false, updates: true, ...(JSON.parse(host.read('settings.json') ?? '{}') as object) };
const saveSettings = (): void => unsaved.write('settings.json', `${JSON.stringify(settings, null, 2)}\n`);
let cols = 80;

// ---------------------------------------------------------------- the panes

/** Holds back what nobody typed while MUME asks for a password. */
const gate = new Gate({ hidden: () => session.passwordMode, playing: () => session.state === 'playing', say: (text) => sys(text) });
const cockpit = new Cockpit(store, settings.windows, saveSettings, out, () => out(['focus', '', 0, false]), (at) => menus.dockLook({ ...at, x: at.x + padding(), y: at.y + padding() }), GEAR_IDS, (id) => menus.gear(id), false, () => full.toggle());
const wakes = new Map<string, ReturnType<typeof setTimeout>>();
const paneEnv: PaneEnv = {
  game,
  settings: store,
  now: Date.now,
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
  for (const id of ['character', 'group', room.id] as const) cockpit.changed(id);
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
const place = new PlaceWatch(bus);
const exits = new ExitsLine(() => lab.get().text);
const fog = new FogKeeper({
  bus, lab, now: Date.now,
  read: (path) => host.read(path),
  write: (path, text) => unsaved.write(path, text),
  runs: () => recorder.getStore(),
  say: (m) => map.toFog(m),
  ready: () => map.ready,
  connected: () => isConnected(),
  begin: () => map.sync(),
  ask: () => void (session.gmcp.registry.has(KNOWN) && session.gmcp.send(`${KNOWN}.List`)),
  changed: () => (menus.ui.changed(), full.changed()),
});
theFog.it = fog;
/** What MUME itself knows of where one has been: asked for while the fog is on (fog/keeper.ts `known`). */
const KNOWN = 'Room.Known';
bus.on('conn.state', ({ state }) => state === 'connecting' && (lab.get().map.fog ? session.gmcp.registry.add(KNOWN) : session.gmcp.registry.remove(KNOWN)));
/** The player's notes on rooms: a file of this machine (own-notes.ts). */
const ownNotes = new OwnNotes(host.read('map-notes.json'), (text) => unsaved.write('map-notes.json', text));
if (ownNotes.spoilt !== null) unsaved.write('map-notes.unread.json', ownNotes.spoilt);
const map: MapView = new MapView({ ...paneEnv, fog,
  // (In all of a window its cards are drawn there.)
  changed: (p) => (paneEnv.changed(p), full.changed()), wake: (p, at) => (full.on ? full.later(at) : paneEnv.wake(p, at)),
  bus, place, files, marks, notes, exits, looks, cell: () => (mapCell && cockpit.isOwn('map') ? mapCell : cell), tell: (draw) => (full.on ? full.tell(draw) : cockpit.tell('map', draw)),
  finder: {
    own: ownNotes, button: () => lab.get().map.search, pins: () => lab.get().map.pins,
    focus: (field) => (full.on ? full.focus(field) : field === null ? out(['focus', '', 0, false]) : cockpit.focusField('map', field, false)),
    copy: (text) => (out(['copy', text, false]), out(['copy', text, true])), tip: (text) => (full.on ? full.say(text) : cockpit.say('map', text)), sys: (text) => sys(text),
  },
});
const liveRuns = playedRuns({ deriver: runEvents, recorder, library: () => runs.library() });
const statistics = new StatisticsView({
  ...paneEnv, ...liveRuns,
  tip: (text) => cockpit.say('statistics', text), copy: (text) => (out(['copy', text, false]), out(['copy', text, true])),
});
for (const p of [character, new GroupView(paneEnv, looks, (who) => menus.openLook(who)), new TimersView(paneEnv), comm, map, statistics]) cockpit.add(p);
const room = new RoomPane({ ...paneEnv, bus, fill: (text) => out(['fill', text]) }, looks);
cockpit.add(room, { app: { dock: 'float', rows: 20, cols: 46 } });
game.subscribe((part) => {
  if (part === 'char') (character.settle(), statistics.settle());
  if (part !== 'clock') for (const id of ['character', 'group', 'timers', room.id] as const) cockpit.changed(id);
  if (part === 'char') cockpit.relayout(); // the name is a title
});
/** The map in all of its window (`#map full`). */
let ownPx: { w: number; h: number } | null = null;
const full = new FullMap({
  out,
  win: () => (cockpit.isOwn('map') ? 'map' : ''),
  view: (win) => {
    const [c, px] = win ? [mapCell, ownPx] : [cell, clientPx];
    return c && px && c.w > 0 ? { ...px, pad: win ? 0 : padding(), cell: { w: c.w / c.dpr, h: c.h / c.dpr, dpr: c.dpr } } : null;
  },
  hole: () => cockpit.holeOf('map'),
  size: (size) => map.wholly(size),
  mouse: (what, x, y, shift) => map.onMouse(what, x, y, shift),
  turn: (x, y) => map.onTurn(x, y),
  menu: (x, y) => map.onMenu(x, y),
  lay: (s, at, keys) => map.renderWhole(s, cockpit.theme('map'), at, keys),
  field: (id, e) => map.onField(id, e),
  keeps: () => map.keepsFocus,
  card: () => map.listOpen,
  closeCard: () => cockpit.closeLists(),
  fog: () => (lab.get().map.fog ? fog.all : null),
  showAll: (on) => fog.showAll(on),
  cursor: (x, y) => map.cursorAt(x, y),
  wheel: (dy, x, y) => void map.onWheel(0, dy, x, y),
  turned: () => {
    if (full.on) cockpit.mouse('', 'leave', 0, 0);
    // (The panes stand again before the map has gone back.)
    cockpit.covered = full.on && full.open && full.covers('');
    menus.moved();
    weather.sync();
  },
  may: () => menus.playing && !played,
  theme: () => cockpit.theme('group'),
  clock: () => game.clock.nextTransition(Date.now()),
  env: paneEnv,
  looks,
});
let clientPx = { w: 0, h: 0 };
for (const s of [game, looks, store, lab]) s.subscribe(() => full.changed());
cockpit.onLayout(() => full.changed());
lab.subscribe(() => (weather.sync(), map.sync()));
lab.subscribe((now, was) => now.map !== was.map && map.finder!.noted());
const weather = new Weather({ bus, game, place, settings: store, cockpit, sys: (t) => sys(t), playing: () => menus.playing, post: (m) => host.sky(host.pack(m)), placed: sayUnder,
  runs: { subscribe: (fn) => runEvents.subscribe(fn), live: () => liveRuns.runs.current()?.events ?? [], chain: () => liveRuns.runs.chainEvents() } });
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
  report: (r) => text.print(messageRows(r, cols)),
  ownCommand: (name, args) => name === 'map' && mapCommand(args),
  scriptCommand: (name, args) => {
    if (scripts) scripts.command(name, args);
    else sys(`#${name}: the scripts have not started.`);
  },
});

/** `#map full`, also of a macro. The rest of `#map` is the search when it is typed (`coreSubmit`); from a script it is tt++'s, and does nothing here. */
function mapCommand(args: string): boolean {
  const m = /^\{?\s*full\s*\}?\s*\{?\s*(on|off)?\s*\}?$/i.exec(args.trim());
  const how = m?.[1]?.toLowerCase();
  if (m) full.toggle(how ? how !== 'off' : undefined);
  return !!m;
}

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
      const said = help(args, cols);
      return typeof said === 'string' ? sys(said) : text.print(said);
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
const lua = new LuaLater();
async function startScripts(): Promise<void> {
  await library.init();
  // As the web's for a new player (ADR 0078); an account's scripts are the account's to choose.
  if (store.fresh && currentSpace().kind === 'device') await library.enableForNewUser(NEW_USER_SCRIPTS);
  const h = new ScriptHost({
    engine: script,
    bus,
    library,
    loadRuntime: async () => lua.take(await (await import('../../src/lua')).loadLuaRuntime()),
    game: lua.game(game),
    send: sendFromScript,
    print: (rows) => text.print(rows),
    message: sys,
    cols: () => cols,
    // (The hang guard's: the host keeps nothing else there.)
    storage: runningMark(host, localStorage) as Storage,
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
  play: (chain, events, info, reel) => {
    cockpit.hide();
    kept = [];
    const player = new Player({ out, settings: store, files, map, events: () => settings.events, said: () => lab.get().text }, chain, events, info, reel);
    played = player;
    return {
      player,
      host: {
        stage: (s) => out(['player', s && [s.inset, s.band]]),
        mark: (m) => player.mark(m),
        closed: () => {
          played = null;
          const said = kept ?? [];
          kept = null;
          batch.push(...said);
          cockpit.show();
          lookNow = '';
          tellLook();
        },
      },
    };
  },
  capture: () => recorder.status,
  events: { get: () => settings.events, set: (on) => ((settings.events = on), saveSettings()) },
  updates: { get: () => settings.updates, set: (on) => ((settings.updates = on), saveSettings()) },
  files,
  ownView: (pane) => cockpit.ownView(pane),
  // As the window places it (app/src/main.rs `Win::grid`, `App::place` and
  // `draw_now`): one row of the cells from the window's top.
  inputRow: () => {
    const [r, { w, h, dpr }] = [cockpit.inputRow, cell];
    if (!r || !h || full.covers('')) return null;
    const pad = padding() * dpr;
    const top = Math.round(r.y * h) + pad;
    const foot = top + h;
    return { right: ((r.x + r.w) * w + pad) / dpr, y: top / dpr, h: h / dpr, top: top / dpr, foot: foot / dpr, cw: w / dpr, notice: r.notice };
  },
  runs,
  characters,
  looks: { game, looks },
  sky: (m) => host.sky(host.pack(m)),
  viewed: () => {
    if (menus.playing) cockpit.waitOwn(false);
    usage.viewed();
    weather.sync();
  },
});
const usage = new Usage(() => (menus.runLog ? 'replay' : menus.playing ? 'playing' : 'menu'));
bus.on('link.rtt', ({ ms, suspect }) => menus.bar.link(ms, suspect));
game.subscribe((part) => part === 'clock' && menus.bar.clock());
cockpit.onLayout(() => menus.moved());

const notices = new NoticeWatch({
  bus, game, runs: runEvents, on: () => lab.get().notices, timers: () => store.get().timers, version: () => menus.update.tip(),
  board: new NoticeBoard({ out, now: Date.now, later: (f, ms) => setTimeout(f, ms), cancel: (t) => clearTimeout(t as ReturnType<typeof setTimeout>) }),
  now: Date.now, later: (f, ms) => setTimeout(f, ms), cancel: (t) => clearTimeout(t as ReturnType<typeof setTimeout>),
});

let macrosAt = -1;
let macros = '';
let listKey = false;
let fullKey = false;
/** Escape, when the window has no use of its own for it (app/src/main.rs): the marks of a search go from the map. */
const FREE_ESC = 'Escape?';
let marksKey = false;
/** The map in all of the window, when no macro has it. */
const FULL_KEY = 'Alt+M';
let fullFree = false;
/** The window decides itself whether a key is a macro, so it must know them. */
function tellMacros(): void {
  const stores = [script.user, script.scripts, script.system];
  const at = stores.reduce((n, s) => n + s.version, 0);
  // (Escape is the list's while one is open; everything else is still typed to the game.)
  const list = cockpit.listOpen;
  if (at === macrosAt && list === listKey && full.on === fullKey && map.finder!.marked === marksKey) return;
  macrosAt = at;
  listKey = list;
  fullKey = full.on;
  marksKey = map.finder!.marked;
  const names = [...(list || fullKey ? ['Escape'] : []), ...(marksKey ? [FREE_ESC] : []), ...stores.flatMap((s) => s.rules('macro').map((r) => r.pattern)).map((k) => normalizeKey(k) ?? k)];
  // (A macro of the player's own on it goes first.)
  fullFree = !names.includes(FULL_KEY);
  if (fullFree) names.push(FULL_KEY);
  const key = names.join('\n');
  if (key === macros) return;
  macros = key;
  out(['macros', names]);
}

text.attach(bus, notes, exits);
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
    sys(`Connection closed: ${reason === REASON_BACKGROUND_LOST ? 'the link was lost while the computer slept' : /no answer for \d+ s$/.test(reason ?? '') ? `the link is dead, ${/no answer.*/.exec(reason!)![0]}` : reason || 'unknown reason'}`);
    void runs.ended();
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

/** What a new version is judged by (app/src/update.rs): it got here. */
const ready = (said: string | null): void => {
  menus.ready(said);
  setTimeout(() => void painted().then(() => out(['ready'])), 0);
};

Object.assign(globalThis, {
  /** `enter`: into the game at once, without the start page (--enter). */
  coreStart(enter: boolean): void {
    cockpit.waitOwn(true);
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
      .then(() => fog.start())
      .catch((e: unknown) => sys(`Scripts could not start: ${e instanceof Error ? e.message : String(e)}`))
      .then(async () => {
        if (!(await cloud.fresh())) {
          // After a log out the one chosen may be the account's, which the guest does not have.
          const names = await profiles.names();
          if (!names.includes(settings.profile) && names.includes('default')) {
            settings.profile = 'default';
            saveSettings();
          }
          ready(said);
          return cloud.start();
        }
        // The account's things first, and the profile its web client plays with.
        sys('Fetching the account...');
        await Promise.race([cloud.start(), new Promise((r) => setTimeout(r, 10_000))]);
        const chosen = store.get().profile;
        settings.profile = (await profiles.names()).includes(chosen) ? chosen : 'default';
        saveSettings();
        ready(said);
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
    const find = /^\s*#map\b\s*(.*?)\s*$/i.exec(text);
    if (find) {
      if (mapCommand(find[1]!)) return;
      // (Over the map in all of a window the search and the cards are there.)
      if (!full.on && !cockpit.isOn('map')) cockpit.setOn('map', true);
      return map.finder!.command(find[1]!);
    }
    if (sky) return sys(weather.command(sky[1]!));
    const notice = /^\s*#notice\b\s*(.*?)\s*$/i.exec(text);
    if (notice) return notice[1]!.toLowerCase() === 'test' ? (sys('One notice of each kind that is on comes in five seconds, if you are somewhere else by then.'), void setTimeout(() => notices.test(), 5000)) : sys('#notice test: a notice of each kind, five seconds from now. The switches are in Settings, Notices.');
    if (mine) return void runs.command(mine[1]!).catch((e: unknown) => sys(`#runs: ${e instanceof Error ? e.message : String(e)}`));
    user(() => script.input(text));
  },
  /** (The window holds a macro back under a mask; the mask may be on its way there.) */
  coreKey: (name: string): void => {
    if (name === 'Escape' && cockpit.listOpen) return cockpit.closeLists();
    if (name === 'Escape' && full.on) return full.toggle(false);
    if (name === FREE_ESC) return map.finder!.unmark();
    if (name === FULL_KEY && fullFree) return full.toggle();
    user(() => void (gate.open() && script.runMacro(name)));
  },
  /** The window in cells, the input line's row among them. */
  coreSize(c: number, r: number, w: number, h: number, dpr: number, pw: number, ph: number, whole: boolean, ww: number, wh: number): void {
    menus.bar.full = whole;
    // `pw`, `ph`: what the cells have. The menus have the whole window.
    menus.ui.resize(ww / dpr, wh / dpr, dpr, { w: w / dpr, h: h / dpr });
    if (played) return played.resize(c, r, { w: w / dpr, h: h / dpr, dpr, W: pw / dpr, H: ph / dpr }, { w, h, dpr });
    cell = { w, h, dpr };
    clientPx = { w: pw / dpr, h: ph / dpr };
    full.changed();
    cockpit.resize(c, r, { w: w / dpr, h: h / dpr, dpr, W: pw / dpr, H: ph / dpr });
    map.sync();
  },
  /** The mouse on a sheet or, while the menus have it, anywhere: logical px of a window ('' the client's). */
  coreMenuMouse: (win: string, what: 'move' | 'down' | 'up' | 'leave' | 'wheel', x: number, y: number, n: number, shift: boolean): void => {
    if (!win && what === 'move') menus.pointer(x, y);
    (win ? menus.tools.get(win) : menus.ui)?.mouse(what, x, y, n, shift);
  },
  coreMenuKey: (win: string, name: string, text: string, letter: string): void => (win ? menus.tools.get(win) : menus.ui.top ? menus.ui : (menus.own?.ui ?? menus.ui))?.key(name, text, letter),
  /** A window of the menus' own: its size, or that it is to close or lost the keys; '' the client's (to close: with a character in the game). */
  coreTool: (id: string, what: 'size' | 'close' | 'blur', w: number, h: number, cw: number, ch: number, dpr: number): void => (id ? menus.tools.told(id, what, w, h, cw, ch, dpr) : what === 'close' ? menus.askClose() : menus.ui.top?.blur?.()),
  coreSeen: (on: boolean): void => usage.seen(on),
  /** One of the app's windows has the keys, or none. */
  coreKeys: (on: boolean): void => notices.keys(on),
  corePicked: (name: string, bytes: ArrayBuffer, why: string): void => files.picked(name, bytes, why),
  coreSplit: (share: number): void => store.update({ output: { ...store.get().output, splitShare: share } }),
  coreEdit: (key: string, does: EditDoes, text: string): void => remote.done(key, does, text),
  coreMap: (b: ArrayBuffer): void => fromMap(host.unpack(b) as FromMap),
  /** Of a played run: its cursor line, and that the mouse did something. */
  coreMarked: (us: number): void => menus.runLog?.marked(us),
  coreStir: (rows: number): void => menus.runLog?.stir(rows),
  /** The mouse in cells of a window: '' the client's, else a pane's own. */
  coreMouse: (win: string, what: 'move' | 'down' | 'up' | 'leave' | 'press' | 'turn', x: number, y: number, shift: boolean): void => {
    if (played) return what === 'press' || what === 'turn' ? undefined : played.mouse(what, x, y, shift);
    // (Told of every press, also on what is not a pane.)
    if (what === 'press') return full.on && full.covers(win) ? full.press(x, y) : cockpit.closeLists({ win, x, y });
    if (what === 'turn') return full.on && full.covers(win) ? full.turn(x, y) : ownPopup(win) ? undefined : cockpit.right(win, x, y);
    if (what === 'down') poll.activity();
    if (full.on && full.covers(win)) return gate.as('hand', () => full.mouse(what, x, y, shift));
    const popup = ownPopup(win);
    if (popup) return popup.ui.mouse(what, x * popup.w, y * popup.h, 1);
    gate.as('hand', () => cockpit.mouse(win, what, x, y, shift));
  },
  coreWheel: (win: string, x: number, y: number, dx: number, dy: number, shift: boolean): void => {
    if (played) return played.wheel(x, y, dx, dy, shift);
    if (full.on && full.covers(win)) return gate.as('hand', () => full.wheel(dy, x, y));
    const popup = ownPopup(win);
    if (popup) return popup.ui.mouse('wheel', x * popup.w, y * popup.h, dy);
    gate.as('hand', () => cockpit.wheel(win, x, y, dx, dy, shift));
  },
  coreField: (pane: string, id: number, type: FieldEvent['type'], text: string, seq: number): void =>
    gate.as('hand', () => {
      const e = (type === 'key' ? { type, key: text } : type === 'cancel' ? { type } : { type, text }) as FieldEvent;
      if (pane === FIELDS) full.field(id, e, seq);
      else cockpit.field(pane, id, e, seq);
    }),
  /** A pane's own window: its size, or that it was closed. */
  coreOwn(pane: string, c: number, r: number, w: number, h: number, dpr: number, pw: number, ph: number): void {
    if (!cockpit.has(pane)) return;
    if (pane === 'map' && c > 0) (mapCell = { w, h, dpr }), (ownPx = { w: pw / dpr, h: ph / dpr }), full.changed();
    if (c > 0) cockpit.resizeOwn(pane, c, r, { w: w / dpr, h: h / dpr, dpr });
    else cockpit.close(pane);
    if (pane === 'map') map.sync();
  },
  /** The map covers its window now, or is back in its pane. */
  coreFull: (open: boolean): void => full.settled(open),
  /** The storage thread could not write, or now it could (''). */
  coreSaved: (why: string): void => unsaved.set('data', why || null),
  coreQuit(): void {
    unsaved.again();
    session.disconnect();
    for (const save of page.saves) save();
    fog.save();
    const saved = [menus.leaving(), writeBack.flush(), library.flush(), store.flush(), game.timers.idle(), collector.settled(), runs.settled()];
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
    notices.look();
    if (played) played.flush();
    else (cockpit.flush(), full.flush());
    menus.flush();
    menus.tools.flush();
    flush();
  },
});
