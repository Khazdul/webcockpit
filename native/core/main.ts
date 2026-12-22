// The shared core without a browser: the web client's App (src/app/app.ts)
// reduced to what has no page. Rust calls the `core…` functions at the end;
// everything for the window goes out in batches, one per call from Rust.

import { messageRows } from '../../src/app/messages';
import { ProfileWriteBack } from '../../src/app/writeback';
import { Bus } from '../../src/core/bus';
import { CLIENT_COMMIT, CLIENT_VERSION } from '../../src/core/build-info';
import type { Line, Socketish, StyleRun } from '../../src/core/types';
import { REASON_USER_RECONNECT, Session } from '../../src/net/session';
import { ScriptEngine } from '../../src/script/engine';
import { normalizeKey } from '../../src/script/keys';
import { LineAssembler } from '../../src/text/assembler';
import { UI_COLORS } from '../../src/theme/presets';
import { TRUECOLOR } from '../../src/core/types';
import { FileProfiles } from './profiles';

// ------------------------------------------------------------ to the window

/** [start, end, fg, bg, flags], colours -1 for the default. */
type WireRun = [number, number, number, number, number];
type Wire =
  | ['line', string, WireRun[], 0 | 1 | 2] // game text, a prompt, a local line
  | ['partial', string, WireRun[]]
  | ['echo', string]
  | ['mask', boolean]
  | ['macros', string[]]
  | ['state', string, string]
  | ['quit'];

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

const ui = (name: string): number => TRUECOLOR | parseInt((UI_COLORS[name] ?? '#c0c0c0').slice(1), 16);
const CLS: Record<string, number> = {
  'wc-msg': ui('item'),
  'wc-msg-state': ui('body'),
  'wc-msg-neg': ui('note'),
  'wc-syn-cmd': ui('syn-cmd'),
  'wc-syn-brace': ui('syn-brace'),
  'wc-syn-delim': ui('syn-delim'),
  'wc-syn-var': ui('syn-var'),
  'wc-syn-code': ui('syn-code'),
  'wc-syn-comment': ui('body'),
};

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
const session = new Session({ bus, sink: new LineAssembler(bus), socketFactory });
const profiles = new FileProfiles();
const settings: { profile: string } = { profile: 'default', ...(JSON.parse(host.read('settings.json') ?? '{}') as object) };
const saveSettings = (): void => host.write('settings.json', `${JSON.stringify(settings, null, 2)}\n`);
let cols = 80;

const sys = (text: string): void => bus.emit('sys.message', { text });
const writeBack = new ProfileWriteBack(profiles.asStore(), {
  onError: (m) => sys(`Profile not saved: ${m}`),
  onRefused: (m) => sys(m),
});

const isConnected = (): boolean => session.state === 'connecting' || session.state === 'login' || session.state === 'playing';
/** A typed line or a key reconnects once; rules and timers never do (App.sendFromScript). */
let userAction = false;

const script = new ScriptEngine({
  send: (text) => {
    if (isConnected()) session.sendCommand(text);
    else if (userAction) {
      userAction = false;
      session.connect();
    }
  },
  message: sys,
  client: (name, args) => client(name, args.trim()),
  onVariable: (name, value) => writeBack.queue(name, value),
  onTyped: (change) => {
    if (!writeBack.typed(change)) sys('Not saved to the profile: no profile is loaded.');
  },
  report: (r) => {
    for (const row of messageRows(r, cols)) {
      let text = '';
      const runs: WireRun[] = [];
      for (const s of row.segs) {
        const cls = s.cls?.split(' ').pop() ?? row.cls;
        const at = text.length;
        text += s.text;
        runs.push(s.run ? wireRuns([{ start: at, end: text.length, ...s.run }])[0]! : [at, text.length, CLS[cls] ?? -1, -1, 0]);
      }
      out(['line', text, runs, 2]);
    }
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
    case 'exit':
      return out(['quit']);
    case 'profile':
      if (!args) return sys(`Profile ${settings.profile}. Choose with #profile <name>: ${profiles.names().join(', ')}.`);
      if (!profiles.names().includes(args)) return sys(`There is no profile ${args}. There are: ${profiles.names().join(', ')}.`);
      settings.profile = args;
      saveSettings();
      return void loadProfile();
    default:
      sys(`#${name} is not in this client yet.`);
  }
}

async function loadProfile(): Promise<void> {
  const name = settings.profile;
  await writeBack.flush();
  const text = profiles.text(name);
  if (text === null) return sys(`Profile ${name} not found; no profile loaded.`);
  const r = script.loadProfile(text);
  if (!r.ok) {
    void writeBack.setTarget(null);
    return sys(`Profile ${name} not loaded: ${r.reason}`);
  }
  void writeBack.setTarget(name);
  sys(`Profile ${name} loaded${r.warnings.length ? ` with ${r.warnings.length} warnings:` : '.'}`);
  for (const w of r.warnings.slice(0, 10)) sys(`  ${w}`);
}

script.attach(bus);

let macrosAt = -1;
let macros = '';
/** The window decides itself whether a key is a macro, so it must know them. */
function tellMacros(): void {
  const stores = [script.user, script.scripts, script.system];
  const at = stores.reduce((n, s) => n + s.version, 0);
  if (at === macrosAt) return;
  macrosAt = at;
  const names = stores.flatMap((s) => s.rules('macro').map((r) => r.pattern)).map((k) => normalizeKey(k) ?? k);
  const key = names.join('\n');
  if (key === macros) return;
  macros = key;
  out(['macros', names]);
}

const show = (l: Line, kind: 0 | 1 | 2): void => out(['line', l.text, wireRuns(l.runs), kind]);
bus.on('text.display', ({ line, source, local }) => show(line, local ? 2 : source.prompt ? 1 : 0));
bus.on('text.displayPartial', ({ line }) => out(['partial', line.text, wireRuns(line.runs)]));
bus.on('sys.message', ({ text }) => {
  const t = `[SYSTEM] ${text}`;
  out(['line', t, [[0, t.length, ui('yellow'), -1, 0]], 2]);
});
bus.on('cmd.sent', (c) => {
  if (!c.secret && c.echo !== false && c.text !== '') out(['echo', c.text]);
});
bus.on('telnet.echo', ({ serverEchoes }) => out(['mask', serverEchoes]));
bus.on('conn.state', ({ state, reason }) => {
  out(['state', state, reason ?? '']);
  if (state === 'connecting') sys('Connecting to MUME...');
  if (state === 'disconnected') {
    out(['mask', false]);
    void writeBack.flush();
    sys(`Connection closed: ${reason || 'unknown reason'}`);
    if (reason !== REASON_USER_RECONNECT) sys('Press Enter to reconnect.');
  }
});

// ---------------------------------------------------------------- from Rust

const user = (fn: () => void): void => {
  userAction = true;
  try {
    fn();
  } finally {
    userAction = false;
  }
};

Object.assign(globalThis, {
  coreStart(): void {
    sys(`MUME Cockpit for the desktop, core ${CLIENT_VERSION} (${CLIENT_COMMIT}).`);
    void loadProfile().then(() => session.connect());
  },
  coreNet(what: 'open' | 'data' | 'close', v: Uint8Array | string): void {
    if (what === 'data') sock?.onData?.(v as Uint8Array);
    else if (what === 'open') sock?.onOpen?.();
    else sock?.onClose?.(v as string);
  },
  coreSubmit: (text: string, secret: boolean): void => (secret && isConnected() ? session.sendCommand(text) : user(() => script.input(text))),
  coreKey: (name: string): void => user(() => void script.runMacro(name)),
  coreSize(c: number, r: number): void {
    cols = c;
    session.setWindowSize(c, r);
  },
  coreQuit(): void {
    session.disconnect();
    void writeBack.flush();
  },
  /** After every call: rules may have changed, and the batch goes out. */
  coreFlush(): void {
    tellMacros();
    flush();
  },
});
