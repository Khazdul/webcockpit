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
import { REASON_BACKGROUND_LOST, REASON_TAKEN_OVER, REASON_USER_RECONNECT, Session } from '../../src/net/session';
import { GameState } from '../../src/gmcp/state';
import { shieldsOf } from '../../src/gmcp/info-model';
import { CharacterStore } from '../../src/characters/store';
import { CharacterCollector } from '../../src/gmcp/character-record';
import { InfoPoll } from '../../src/gmcp/info-poll';
import { lazyDb } from '../../src/panes/context';
import { MapFiles } from './map-files';
import { GmcpCache } from '../../src/scripts/gmcp-cache';
import { HangGuard } from '../../src/scripts/guard';
import { ScriptHost } from '../../src/scripts/host';
import { PatternGuard } from '../../src/scripts/pattern-guard';
import { regexPattern } from '../../src/scripts/patterns';
import { realScheduler } from '../../src/script/engine/timers';
import { SETTINGS_KEY, SettingsStore } from '../../src/settings/store';
import { STORE, idbRequest } from '../../src/core/db';
import { ScriptEngine } from '../../src/script/engine';
import { splitCommands } from '../../src/script/engine/text';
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
import { Pins } from './pins';
import { TypedAhead } from './typed-ahead';
import { weatherOwn } from './weather-own';
import { weatherMore } from './weather-more';
import { BACK, weatherRest } from './weather-rest';
import { spaceName, taken } from './taken';
import { takeNotes } from './map-notes-file';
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
import { MapNotes } from '../../src/map/map-notes-store';
import { MapView, fromMap, sayUnder } from './views/map';
import { HOME_KEY } from './views/map-home';
import { OUT_KEY } from './views/map-side';
import { whoIs } from '../../src/map/beacons';
import { Player, type PlayerWire } from './player';
import { MapMarkHub } from '../../src/map/marks';
import { RoomNotes } from '../../src/map/notes';
import { ExitsLine } from './exits-line';
import { lab, newMap } from './lab-now';
import { FogKeeper, theFog } from './fog/keeper';
import { PlaceWatch } from './place';
import { openersOf } from './openers';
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
import { keeper, putFile } from './disk';
import { Unsaved } from './unsaved';
import { GameText, type TextWire } from './text';
import { help } from './help';
import { linkFetch } from './link';
import { AppLibrary } from './library';
import { LuaLater } from './lua-later';
import { runningMark } from './running';
import { NEW_USER_SCRIPTS } from '../../src/scripts/bundled';

// ------------------------------------------------------------ to the window

type Wire =
  | TextWire
  | PlayerWire
  | ['player', [inset: [number, number, number, number], band: number] | null] // a run is played on this part of the window
  /** Hidden or no longer; and whether a hidden line has been sent meanwhile. */
  | ['mask', boolean, boolean]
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
  | ['settled', boolean] // the answer to coreSettled; true: nobody waits for the map any more, and what was typed since is not to be sent
  | ['ready'] // the start page, or the game, is painted with all the app has read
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
const pins = new Pins(store, lab);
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
  write: putFile,
});
keeper.write = (path, text) => unsaved.write(path, text);
const profiles = currentSpace().kind === 'account' ? new AccountProfiles() : new FileProfiles(unsaved);
const profileStore: Profiles = profiles instanceof AccountProfiles ? profiles.store : profiles;
const settings: { profile: string; windows: Record<string, Popped>; events: boolean; updates: boolean } = { profile: 'default', windows: {}, events: false, updates: true, ...(JSON.parse(host.read('settings.json') ?? '{}') as object) };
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
  read: (path) => unsaved.waiting(path) ?? host.read(path),
  write: (path, text) => unsaved.write(path, text, true),
  runs: () => recorder.getStore(),
  say: (m) => map.toFog(m),
  ready: () => map.ready,
  connected: () => isConnected(),
  begin: () => map.sync(),
  ask: () => void (session.gmcp.registry.has(KNOWN) && session.gmcp.send(`${KNOWN}.List`)),
  changed: () => (menus.ui.changed(), cockpit.changed('map')),
});
theFog.it = fog;
/** What MUME itself knows of where one has been: asked for while the fog is on (fog/keeper.ts `known`). */
const KNOWN = 'Room.Known';
bus.on('conn.state', ({ state }) => state === 'connecting' && (lab.get().map.fog ? session.gmcp.registry.add(KNOWN) : session.gmcp.registry.remove(KNOWN)));
/** The player's notes on rooms, in the account or on this computer (the web's own store). */
const ownNotes = new MapNotes({ openDb });
const map: MapView = new MapView({ ...paneEnv, fog,
  bus, place, files, marks, notes, exits, looks, land: (at) => weather.land(at), cell: () => (mapCell && cockpit.isOwn('map') ? mapCell : cell), over: () => cockpit,
  // (For the checks: tools/lab-shot.sh READ=1.)
  ...(host.read('check-map.txt') ? { loaded: () => sys('The map is read.') } : {}),
  finder: {
    own: ownNotes, button: () => lab.get().map.search, pins: () => pins.on,
    show: () => showMap() || ((noMap = true), false), home: () => mapHome(), glance: () => void (glancing = cockpit.isLifted), follow: (name) => followOnMap(name), followed: () => cockpit.changed('group'),
    focus: (field) => (field === null ? out(['focus', '', 0, false]) : cockpit.focusField('map', field, false)),
    copy: (text) => (out(['copy', text, false]), out(['copy', text, true])), tip: (text) => cockpit.say('map', text), sys: (text) => sys(text), run: (text) => typed(text), homeKey: () => homeFree, outside: () => mapOut(), outKey: () => outFree,
    eye: () => (cockpit.isOwn('map') && lab.get().map.fog ? { all: fog.all, turn: () => fog.showAll(!fog.all) } : null),
  },
});
const liveRuns = playedRuns({ deriver: runEvents, recorder, library: () => runs.library() });
const statistics = new StatisticsView({
  ...paneEnv, ...liveRuns,
  tip: (text) => cockpit.say('statistics', text), copy: (text) => (out(['copy', text, false]), out(['copy', text, true])),
});
for (const p of [character, new GroupView(paneEnv, looks, (who) => menus.openLook(who), { follows: () => map.company.follows, follow: (id) => mapFollow(map.company.follows === id ? null : id) }), new TimersView(paneEnv), comm, map, statistics]) cockpit.add(p);
const room = new RoomPane({ ...paneEnv, bus, fill: (text) => out(['fill', text]) }, looks);
cockpit.add(room, { app: { dock: 'float', rows: 20, cols: 46, under: 'group' } });
game.subscribe((part) => {
  if (part === 'char') (character.settle(), statistics.settle());
  if (part !== 'clock') for (const id of ['character', 'group', 'timers', room.id] as const) cockpit.changed(id);
  if (part === 'char') cockpit.relayout(); // the name is a title
});
weatherOwn.subscribe(() => weather.sync());
lab.subscribe(() => (weather.sync(), map.sync()));
lab.subscribe((now, was) => now.map !== was.map && map.noted());
store.subscribe((now, was) => now.mapper.pins !== was.mapper.pins && map.noted());
const weather = new Weather({ bus, game, place, settings: store, own: weatherRest, cockpit, sys: (t) => sys(t), playing: () => menus.playing, post: (m) => host.sky(host.pack(m)), under: sayUnder,
  runs: { subscribe: (fn) => runEvents.subscribe(fn), live: () => liveRuns.runs.current()?.events ?? [], chain: () => liveRuns.runs.storedChainEvents() } });
cockpit.onLaid = () => weather.sync();
store.subscribe((now) => (weatherMore.hear(now.weather), weather.sync()));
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
/** A line that was typed, not a key's or a button's. */
let byLine = false;
const ahead = new TypedAhead({ send: (text, secret) => session.sendCommand(text, secret ? { secret } : {}), say: (text) => sys(text), hidden: () => session.passwordMode, ordinary: (text) => line(text) });
function line(text: string): void {
  byLine = true;
  try {
    typed(text);
  } finally {
    byLine = false;
  }
}

function sendFromScript(text: string): void {
  if (byLine && !session.isOpen && ahead.keep(text)) return void (isConnected() || session.connect());
  if (byLine) ahead.typed();
  if (isConnected()) void (gate.open() && session.sendCommand(text));
  else if (userAction) {
    userAction = false;
    session.connect();
  }
}

const hangGuard = new HangGuard(runningMark(host, localStorage) as Storage);
/** Patterns that may take very long (ADR 0225). */
const patterns = new PatternGuard({ guard: hangGuard, say: sys, stopScript: (name, reason) => scripts?.stopScript(name, reason) });
const script: ScriptEngine = new ScriptEngine({
  matchWatch: patterns,
  send: (text) => sendFromScript(text),
  message: sys,
  client: (name, args) => {
    // After a takeover only the player's own hand connects (src/app/app.ts).
    if (session.takenOver && !userAction && (name === 'connect' || name === 'reconnect')) sys(`#${name} not done: ${REASON_TAKEN_OVER}. Press Enter to reconnect.`);
    else client(name, args.trim());
  },
  onVariable: (name, value) => writeBack.queue(name, value),
  onTyped: (change) => {
    if (!writeBack.typed(change)) sys('Not saved to the profile: no profile is loaded.');
  },
  report: (r) => text.print(messageRows(r, cols)),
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

/** A line from the input line, or a command from the map's search field. */
function typed(text: string): void {
  // (Between others, as in tt++: `say hi;#map inn`. What a note says may have a `;` in it.)
  const parts = splitCommands(text);
  const note = parts.findIndex((p) => /^#map\s+note(\s|$)/i.test(p));
  if (note >= 0) parts.push(parts.splice(note).join('; '));
  if (parts.length > 1 && parts.some((p) => /^#(runs|weather|map)\b/i.test(p))) return parts.forEach(typed);
  // (Not commands of the shared engine's.)
  const mine = /^\s*#runs\b\s*(.*?)\s*$/i.exec(text);
  const sky = /^\s*#weather\b\s*(.*?)\s*$/i.exec(text);
  const find = /^\s*#map\b\s*(.*?)\s*$/i.exec(text);
  if (find) return map.finder!.command(find[1]!);
  if (sky && /^test$/i.test(sky[1]!)) return menus.testWeather(weather.stage);
  if (sky) return sys(weather.command(sky[1]!));
  if (mine) return void runs.command(mine[1]!).catch((e: unknown) => sys(`#runs: ${e instanceof Error ? e.message : String(e)}`));
  user(() => script.input(text));
}

/** Ctrl+F: the search on the map comes, or goes. */
function findOnMap(): void {
  map.finder!.toggle();
}
/** Whether the map can be seen; if it cannot, it is brought: turned on, or over the game's text where a small window has no room for it. */
function showMap(): boolean {
  cockpit.setOn('map', true);
  if (!cockpit.bring('map')) sys('This window is too small to show the map. Make it larger, or give the map a window of its own: #panes map window.');
  else if (!map.ready) sys('The map is not read yet. Try again in a moment.');
  else return true;
  return false;
}
/** A map over the text goes when the search does, or when the way has been looked at. */
let glance: ReturnType<typeof setTimeout> | null = null;
let glancing = false;
function keepMap(): void {
  const { searching, wanted } = map.finder!;
  // (The window has been made so small that the pane went, with the search open in it.)
  if (searching && !cockpit.isLifted) {
    cockpit.layoutNow();
    if (!cockpit.size('map').cols) {
      if (cockpit.isOn('map') && cockpit.bring('map')) map.finder!.refocus();
      else map.finder!.closeList();
    }
  }
  if (!cockpit.isLifted) return;
  if (wanted) {
    if (glance !== null) clearTimeout(glance);
    glance = null;
    glancing = false;
    return;
  }
  if (glance !== null) return;
  if (!glancing) return cockpit.lower();
  glance = setTimeout(() => {
    glance = null;
    glancing = false;
    if (!map.finder!.wanted) cockpit.lower();
  }, 4000);
}
/** The map goes with one of the group, or (null) with the character again. */
function mapFollow(id: number | null): void {
  if (!showMap()) return;
  glancing = cockpit.isLifted;
  map.follow(id);
}
/** `#map follow Borin`, and without a name no more. */
function followOnMap(name: string): void {
  if (!name) return map.company.follows === null ? sys('The map follows nobody but you. #map follow Borin follows Borin.') : mapFollow(null);
  const m = whoIs(name, game.group.displayed({ showPlayers: true, npcMode: 'all' }));
  if (typeof m === 'string') return sys(m);
  mapFollow(m.id);
}
/** Out of a place that has a map of its own, or back in: what can be seen there. */
function mapOut(): void {
  if (!showMap()) return;
  glancing = cockpit.isLifted;
  map.turnOut();
}
function mapHome(): void {
  if (!showMap()) return;
  glancing = cockpit.isLifted;
  map.goHome();
}
// `mapsearch <words>`, as the web's script of that name has it: typed, or in an alias. One of the player's own goes first.
script.system.defineCompiled('alias', 'mapsearch', regexPattern('^mapsearch(?:\\s+(.*))?$', true), {
  priority: 9,
  fn: ({ args }) => {
    map.finder!.look((args[1] ?? '').trim());
  },
});

/** `#panes`: the list; `#panes <name> [on|off|window|client]`. */
function paneCommand(args: string): void {
  const [name = '', what = ''] = args.toLowerCase().split(/\s+/);
  const list = cockpit.list();
  if (!name) return list.forEach((p) => sys(`${(cockpit.ofApp.has(p.id) ? p.id.split('/').pop()! : p.id).padEnd(16)} ${p.on ? 'on' : 'off'}${p.own ? ', in a window of its own' : ''}  (${p.title})`));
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

const library = new AppLibrary();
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
    guard: hangGuard,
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
  notes: () => ownNotes.all().length,
  pulled: (record) => weatherOwn.pulled(record),
  answered: () => (void wakeWeather(), void pins.settle()),
  releaseLooks: () => looks.release(),
  forgetLooks: () => looks.forget(),
  character: () => charName || null,
  sys,
  mask: (on) => out(['mask', on, false]),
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

let macrosAt = -1;
let macros = '';
let listKey = false;
/** Escape, when the window has no use of its own for it (app/src/main.rs): the marks of a search go from the map. */
const FREE_ESC = 'Escape?';
let marksKey = false;
let boxKey = false;
/** Escape closes the box of a room. */
let escBox = false;
/** Opens and closes the search on the map, while the player has no macro of their own on it. */
const FIND_KEY = 'Ctrl+F';
let findFree = false;
/** And this one brings the map back to the character (HOME_KEY). */
let homeFree = false;
/** This one shows what is outside a place, and the place again. */
let outFree = false;
/** The window decides itself whether a key is a macro, so it must know them. */
function tellMacros(): void {
  const stores = [script.user, script.scripts, script.system];
  const at = stores.reduce((n, s) => n + s.version, 0);
  // (Escape is the list's while one is open; everything else is still typed to the game.)
  const list = cockpit.listOpen;
  const boxed = map.box.open;
  if (at === macrosAt && list === listKey && map.finder!.marked === marksKey && boxed === boxKey) return;
  boxKey = boxed;
  macrosAt = at;
  listKey = list;
  marksKey = map.finder!.marked;
  // (With `!`: what the key does may move the keys elsewhere, so the window lets the next ones wait for it.)
  const { words, shapes, says } = openersOf([script.user, script.scripts].flatMap((s) => s.rules('alias')));
  const names = [...(list ? ['Escape', 'Escape!'] : []), ...(marksKey ? [FREE_ESC] : []), ...stores.flatMap((s) => s.rules('macro')).flatMap((r) => { const k = normalizeKey(r.pattern) ?? r.pattern; return says(r.body) ? [k, `${k}!`] : [k]; }),
    // (And with a space after it, a word that does: openers.ts.)
    ...words.map((w) => `${w} `), ...shapes];
  // (A room's box goes with it too, but a macro of the player's own is theirs.)
  escBox = boxed && !names.includes('Escape');
  if (escBox) names.push('Escape', 'Escape!');
  findFree = !names.includes(FIND_KEY);
  if (findFree) names.push(FIND_KEY, `${FIND_KEY}!`);
  homeFree = !names.includes(HOME_KEY);
  if (homeFree) names.push(HOME_KEY);
  outFree = !names.includes(OUT_KEY);
  if (outFree) names.push(OUT_KEY);
  const key = names.join('\n');
  if (key === macros) return;
  macros = key;
  out(['macros', names]);
}

text.attach(bus, notes, exits);
bus.on('telnet.echo', ({ serverEchoes }) => {
  out(['mask', serverEchoes, ahead.told]);
  ahead.hides(serverEchoes);
});
bus.on('cmd.sent', ({ secret }) => secret && ahead.secret());
let charName = '';
bus.on('gmcp', (m) => {
  map.keep(gmcpKey(m), m);
  const n = gmcpKey(m) === 'char.name' ? (m.data as { name?: unknown } | undefined)?.name : null;
  if (typeof n !== 'string' || !n) return;
  // (The way on the map was another's.)
  if (charName && n !== charName) map.finder?.stop();
  charName = n;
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
  if (state === 'login') {
    sys('Connected.');
    ahead.opened();
  }
  if (state === 'playing') {
    sys(`${charName || 'Character'} logged in.`);
    const news = newMap();
    if (news) sys(news);
  }
  if (state === 'disconnected') {
    out(['mask', false, false]);
    ahead.closed();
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

/** The window waits for `settled`. */
let owed = false;
let waits: ReturnType<typeof setTimeout> | undefined;
/** The map could not be shown for what the player has just asked: what is typed for it is not to be sent. */
let noMap = false;
function settled(late = false): void {
  late ||= map.box.nowhere || noMap;
  if (!owed || (map.finder!.hurried && !late)) return;
  owed = noMap = false;
  clearTimeout(waits);
  out(['settled', late]);
}

/** On, once, now that it is made anew; said to whom it was off for (a new folder has seen none). */
async function wakeWeather(): Promise<void> {
  const fresh = currentSpace().kind === 'device' && store.fresh;
  if ((await weatherRest.settle(store)) && !fresh) sys(BACK);
}
/** The settings; and what 0.2.0 had beside them, when there is no account to wait for (else `answered` above). */
async function readSettings(): Promise<void> {
  if (weatherOwn.waits) weatherOwn.begins(await openDb().then((db) => idbRequest(db.transaction(STORE.settings).objectStore(STORE.settings).get(SETTINGS_KEY))).catch(() => undefined));
  await store.load();
  if (currentSpace().kind === 'device') await Promise.all([wakeWeather(), pins.settle()]);
}
const oldNotes = (): Promise<void> => takeNotes({ read: () => host.read('map-notes.json'), openDb, taken, space: spaceName(), account: cloud.name, sent: !cloud.stays('mapNotes'), say: (text, short) => (sys(text), (noted = short)) });
/** For the start page: where they went. */
let noted: string | null = null;

Object.assign(globalThis, {
  /** `enter`: into the game at once, without the start page (--enter). */
  coreStart(enter: boolean): void {
    cockpit.waitOwn(true);
    menus.begin(enter);
    usage.start();
    sys(`MUME Cockpit for the desktop, core ${CLIENT_VERSION} (${CLIENT_COMMIT}).`);
    patterns.start();
    const said = takeSpaceMessage();
    if (said) sys(said);
    void readSettings()
      .then(() => out(['split', store.get().output.splitShare]))
      .then(announceView)
      .then(tellLook)
      .then(() => oldNotes().catch((e: unknown) => sys(`Your notes on rooms could not be taken in from map-notes.json: ${e instanceof Error ? e.message : String(e)}. It is tried again at the next start.`)))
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
          ready(said ?? noted);
          return cloud.start();
        }
        // The account's things first, and the profile its web client plays with.
        sys('Fetching the account...');
        await Promise.race([cloud.start(), new Promise((r) => setTimeout(r, 10_000))]);
        const chosen = store.get().profile;
        settings.profile = (await profiles.names()).includes(chosen) ? chosen : 'default';
        saveSettings();
        ready(said ?? noted);
      });
  },
  coreNet(what: 'open' | 'data' | 'close' | 'woke', v: Uint8Array | string): void {
    if (what === 'data') {
      gate.as('text', () => sock?.onData?.(v as Uint8Array));
      ahead.heard();
    }
    else if (what === 'open') sock?.onOpen?.();
    // The computer has slept: a ping tells whether the game is still there.
    else if (what === 'woke') session.checkAlive();
    else sock?.onClose?.(v as string);
  },
  coreSubmit(text: string, secret: boolean): void {
    noMap = false;
    if (cloud.line(text)) return;
    if (secret && isConnected()) return ahead.masked(text);
    line(text);
  },
  /** (The window holds a macro back under a mask; the mask may be on its way there.) */
  coreKey: (name: string): void => {
    noMap = false;
    if (name === 'Escape' && cockpit.listOpen) return cockpit.closeLists();
    if (name === 'Escape' && escBox) return map.box.close();
    if (name === FREE_ESC) return map.finder!.unmark();
    if (name === FIND_KEY && findFree) return findOnMap();
    if (name === HOME_KEY && homeFree) return mapHome();
    if (name === OUT_KEY && outFree) return mapOut();
    user(() => void (gate.open() && script.runMacro(name)));
  },
  /** The window in cells, the input line's row among them. */
  coreSize(c: number, r: number, w: number, h: number, dpr: number, pw: number, ph: number, whole: boolean, ww: number, wh: number): void {
    menus.bar.full = whole;
    // `pw`, `ph`: what the cells have. The menus have the whole window.
    menus.ui.resize(ww / dpr, wh / dpr, dpr, { w: w / dpr, h: h / dpr });
    if (played) return played.resize(c, r, { w: w / dpr, h: h / dpr, dpr, W: pw / dpr, H: ph / dpr }, { w, h, dpr });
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
  /** A window of the menus' own: its size, or that it is to close or lost the keys; '' the client's (to close: with a character in the game). */
  coreTool: (id: string, what: 'size' | 'close' | 'blur', w: number, h: number, cw: number, ch: number, dpr: number): void => (id ? menus.tools.told(id, what, w, h, cw, ch, dpr) : what === 'close' ? menus.askClose() : menus.ui.top?.blur?.()),
  coreSeen: (on: boolean): void => usage.seen(on),
  corePicked: (name: string, bytes: ArrayBuffer, why: string): void => files.picked(name, bytes, why),
  coreSplit: (share: number): void => store.update({ output: { ...store.get().output, splitShare: share } }),
  coreEdit: (key: string, does: EditDoes, text: string): void => remote.done(key, does, text),
  coreMap: (b: ArrayBuffer): void => fromMap(host.unpack(b) as FromMap),
  /** Of a played run: its cursor line, and that the mouse did something. */
  coreMarked: (us: number): void => menus.runLog?.marked(us),
  coreStir: (rows: number): void => menus.runLog?.stir(rows),
  /** The mouse in cells of a window: '' the client's, else a pane's own. */
  coreMouse: (win: string, what: 'move' | 'down' | 'up' | 'leave' | 'press' | 'turn', x: number, y: number, shift: boolean): void => {
    noMap = false;
    if (played) return what === 'press' || what === 'turn' ? undefined : played.mouse(what, x, y, shift);
    // (Told of every press, also on what is not a pane.)
    if (what === 'press') {
      // (In a menu, or beside it: the menu's.)
      if (menus.ui.top || ownPopup(win)) return;
      cockpit.closeLists({ win, x, y });
      // (A press on the map itself is for the map to say; one in another window leaves the box alone.)
      if (map.box.open && win === (cockpit.isOwn('map') ? 'map' : '') && !cockpit.isAt('map', win, x, y)) map.box.close();
      return;
    }
    if (what === 'turn') return ownPopup(win) ? undefined : cockpit.right(win, x, y);
    if (what === 'down') poll.activity();
    const popup = ownPopup(win);
    if (popup) return popup.ui.mouse(what, x * popup.w, y * popup.h, 1);
    gate.as('hand', () => cockpit.mouse(win, what, x, y, shift));
  },
  coreWheel: (win: string, x: number, y: number, dx: number, dy: number, shift: boolean): void => {
    if (played) return played.wheel(x, y, dx, dy, shift);
    const popup = ownPopup(win);
    if (popup) return popup.ui.mouse('wheel', x * popup.w, y * popup.h, dy);
    gate.as('hand', () => cockpit.wheel(win, x, y, dx, dy, shift));
  },
  /** `away`: as `blur`, but it is another window that has the keys. */
  coreField: (pane: string, id: number, type: FieldEvent['type'] | 'away', text: string, seq: number): void =>
    gate.as('hand', () => {
      const e = (type === 'key' ? { type, key: text } : type === 'cancel' ? { type } : { type: type === 'away' ? 'blur' : type, text }) as FieldEvent;
      cockpit.field(pane, id, e, seq, type === 'away');
    }),
  /** A pane's own window: its size, or that it was closed. */
  coreOwn(pane: string, c: number, r: number, w: number, h: number, dpr: number, pw: number, ph: number, whole: boolean): void {
    if (!cockpit.has(pane)) return;
    if (pane === 'map' && c > 0) mapCell = { w, h, dpr };
    if (c > 0) cockpit.resizeOwn(pane, c, r, { w: w / dpr, h: h / dpr, dpr }, { w: pw / dpr, h: ph / dpr, full: whole });
    else cockpit.close(pane);
    if (pane === 'map') map.sync();
  },
  /** The storage thread could not write, or now it could (''). */
  coreSaved: (why: string): void => unsaved.set('data', why || null),
  coreQuit(): void {
    unsaved.again();
    session.disconnect();
    for (const save of page.saves) save();
    fog.save();
    const saved = [unsaved.idle(), menus.leaving(), writeBack.flush(), library.flush(), store.flush(), game.timers.idle(), collector.settled(), ownNotes.stored(), runs.settled()];
    void Promise.allSettled(saved)
      .then(() => cloud.leave())
      .finally(() => (left = true));
  },
  /** 1 when nothing more is to be done after `coreQuit`. */
  coreLeft: (): number => Number(left),
  /** All that came before is done and told: the window gives out the keys it has kept since. */
  coreSettled(): void {
    owed = true;
    // (What was found decides where the next keys go; but no answer keeps them for long.)
    clearTimeout(waits);
    if (map.finder!.hurried) waits = setTimeout(() => (map.finder!.giveUp(), settled(true)), 1500);
    // (Whatever fails in it: without the answer the window would keep every key.)
    try {
      (globalThis as unknown as { coreFlush(): void }).coreFlush();
    } finally {
      settled();
      flush();
    }
  },
  /** After every call: rules may have changed, and the batch goes out. */
  coreFlush(): void {
    tellMacros();
    // The game's text goes first: it does not wait for the panes to be worked out.
    if (batch.some((w) => w[0] === 'line' || w[0] === 'partial')) flush();
    if (played) played.flush();
    else {
      keepMap();
      cockpit.flush();
    }
    menus.flush();
    menus.tools.flush();
    settled();
    flush();
  },
});
