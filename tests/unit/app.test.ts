// @vitest-environment happy-dom
// Integration: the real App (session, telnet, GMCP, line layer, panes,
// recorder) against a fake socket fed MUME's real opening bytes.
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../../src/app/app';
import type { RunEvent } from '../../src/runs/events';
import type { WeatherHook, WeatherRuns } from '../../src/weather/hook';
import { uiPlain } from '../../src/panes/ui';
import { formatStatus } from '../../src/app/status';
import { onGameEnded } from '../../src/core/game-ended';
import type { LockManagerLike } from '../../src/capture/recorder';
import { RunStore as CaptureStore } from '../../src/runs/store';
import { DEFAULT_GMCP_MODULES } from '../../src/net/gmcp';
import { BANNER_NEG, BANNER_TEXT, FakeSocket, IAC, concat, gmcpOut, sb, utf8 } from './net-helpers';

class FakeLocks implements LockManagerLike {
  held = new Set<string>();
  request(name: string, _o: { ifAvailable: boolean }, cb: (lock: unknown) => Promise<void> | void) {
    if (this.held.has(name)) return Promise.resolve(cb(null));
    this.held.add(name);
    return Promise.resolve(cb({ name })).finally(() => this.held.delete(name));
  }
}

const WILL = 251;
const DO = 253;
const GMCP = 201;
const ECHO = 1;

function setup(opts: Partial<ConstructorParameters<typeof App>[0]> = {}) {
  document.body.innerHTML = '';
  const root = document.createElement('div');
  document.body.appendChild(root);
  const sockets: FakeSocket[] = [];
  const frames: Array<() => void> = [];
  const factory = new IDBFactory();
  const app = new App({
    root,
    socketFactory: () => {
      const s = new FakeSocket();
      sockets.push(s);
      return s;
    },
    recorder: {
      openStore: () => CaptureStore.open(factory),
      locks: new FakeLocks(),
      win: null,
      flushMs: 60000,
    },
    requestFrame: (cb) => frames.push(cb),
    ...opts,
  });
  const runFrames = () => {
    while (frames.length) frames.shift()!();
  };
  const outputText = () => {
    runFrames();
    return Array.from(app.output.el.querySelectorAll('.wc-rows .wc-row')).map((r) => r.textContent ?? '');
  };
  const sentText = (s: FakeSocket) => new TextDecoder('latin1').decode(Uint8Array.from(s.sentBytes()));
  return { app, root, sockets, runFrames, outputText, sentText };
}

function enter(app: App, text: string) {
  app.input.input.value = text;
  app.input.input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
}

describe('App wiring against MUME opening bytes', () => {
  it('does the handshake, login commands, capture and password masking', async () => {
    const t = setup();
    const { app } = t;
    app.connectLive();
    expect(t.sockets).toHaveLength(1);
    const sock = t.sockets[0]!;
    sock.open();
    expect(app.session.state).toBe('login');
    sock.data(BANNER_NEG);
    sock.data(BANNER_TEXT);

    // DO GMCP, then the handshake.
    const bytes = sock.sentBytes();
    const doGmcp = bytes.findIndex((b, i) => b === IAC && bytes[i + 1] === DO && bytes[i + 2] === GMCP);
    expect(doGmcp).toBeGreaterThanOrEqual(0);
    const gm = gmcpOut(bytes);
    expect(gm[0]).toMatch(/^Core\.Hello \{"client":"WebCockpit","version":"[^"]+"\}$/);
    const supports = gm.filter((m) => m.startsWith('Core.Supports.Set '));
    expect(supports).toHaveLength(1);
    const list = JSON.parse(supports[0]!.slice('Core.Supports.Set '.length)) as string[];
    expect(list).toHaveLength(8);
    expect(list).toEqual(DEFAULT_GMCP_MODULES.map(([n, v]) => `${n} ${v}`));
    expect(gm).toContain('MUME.Client.XML {"enable":true,"silent":true}');
    expect(t.outputText().join('\n')).toContain('***  MUME IX  ***');

    // Char.Name → playing → width commands (after, not before).
    const before = t.sentText(sock);
    expect(before).not.toContain('change width');
    sock.data(sb(GMCP, utf8('Char.Name {"name":"Rasta","fullname":"Rasta the Tester"}')));
    expect(app.session.state).toBe('playing');
    const after = t.sentText(sock).slice(before.length);
    expect(after).toContain('change width all 500\r\n');
    expect(after).toContain('change width table terminal\r\n');
    expect(formatStatus(app.status.get())).toContain('playing · Rasta');
    expect(app.el.dataset.status).toContain('playing · Rasta');
    expect(t.outputText()).toContain('[SYSTEM] Rasta logged in.');
    // Housekeeping commands are not echoed.
    expect(t.outputText().join('\n')).not.toContain('change width');

    await app.recorder.idle();
    expect(app.recorder.runId).toMatch(/^Rasta\//);
    expect(app.status.get().capture).toBe('capture: recording');

    // A normal command is echoed, kept in history and captured.
    enter(app, 'look');
    expect(t.sentText(sock).endsWith('look\r\n')).toBe(true);
    expect(app.input.getHistory()).toEqual(['look']);

    // Password mode: WILL ECHO masks; the secret is sent but never echoed,
    // stored in history or captured.
    sock.data([IAC, WILL, ECHO]);
    expect(app.input.isPasswordMode()).toBe(true);
    enter(app, 'hunter2');
    expect(t.sentText(sock).endsWith('hunter2\r\n')).toBe(true);
    expect(app.input.value).toBe('');
    expect(app.input.getHistory()).toEqual(['look']);
    sock.data(concat(utf8('Welcome back.\r\n')));
    const out = t.outputText().join('\n');
    expect(out).not.toContain('hunter2');
    expect(out).toContain('look');

    await app.recorder.flush();
    const store = (await app.recorder.getStore())!;
    const log = (await store.getChunks(app.recorder.runId!)).map((c) => c.text).join('');
    expect(log).toContain(' > look\n');
    expect(log).toContain(' Welcome back.\n');
    expect(log).not.toContain('hunter2');
  });

  it('handles built-ins locally and reconnects on Enter after a drop', async () => {
    const t = setup();
    const { app } = t;
    app.connectLive();
    const sock = t.sockets[0]!;
    sock.open();
    const sent0 = sock.sent.length;

    enter(app, '#blah');
    enter(app, '#HELP');
    expect(sock.sent.length).toBe(sent0);
    const out = t.outputText();
    expect(out).toContain('[SYSTEM] Unknown command: #blah');
    // #help prints from the manual, which is loaded on demand (ADR 0037):
    // nothing is sent, and several #help keep their typed order.
    enter(app, '#help al');
    enter(app, '#help foreach');
    enter(app, '#help blah');
    const recorded: string[] = [];
    app.bus.on('text.display', (d) => recorded.push(d.line.text));
    app.bus.on('text.line', (l) => recorded.push(l.text));
    await vi.waitFor(() => expect(t.outputText()).toContain('[SYSTEM] No help for "blah". Type #help for the list.'));
    expect(sock.sent.length).toBe(sent0);
    const help = t.outputText().slice(out.length);
    const at = (text: string) => help.indexOf(text);
    expect(at('Commands')).toBe(1);
    expect(help[at('Commands') + 1]).toMatch(/^ {4}#action +#alias +#class +#delay/);
    expect(at('Topics')).toBeGreaterThan(at('Commands'));
    expect(at('#alias')).toBeGreaterThan(at('Topics'));
    expect(help[at('#alias') + 1]).toBe('    #alias {pattern} {commands} {priority}');
    expect(at('[SYSTEM] #foreach: Not supported yet; kept in the profile as written.')).toBeGreaterThan(at('#alias'));
    expect(help.join('\n')).not.toMatch(/#(connect|disconnect|reconnect|replay|runlog)/);
    const rows = Array.from(app.output.el.querySelectorAll('.wc-help-code .wc-syn-cmd')).map((e) => e.textContent);
    expect(rows).toContain('#alias');
    // Help rows are not on the bus: not game text, no rule sees them.
    expect(recorded).toEqual([]);

    sock.drop('closed by server (code 1006)');
    expect(app.session.state).toBe('disconnected');
    expect(t.outputText().slice(-2)).toEqual([
      '[SYSTEM] Connection closed: closed by server (code 1006)',
      '[SYSTEM] Press Enter to reconnect.',
    ]);
    enter(app, '');
    expect(t.sockets).toHaveLength(2);
    expect(app.session.state).toBe('connecting');
    expect(app.input.getHistory()).toEqual(['#blah', '#HELP', '#help al', '#help foreach', '#help blah']);
  });

  it('another device takes the character: said in plain words, kept as a run, no rule connects, and Enter does', async () => {
    const t = setup();
    const { app } = t;
    const ui: string[] = [];
    app.bus.on('ui.message', (m) => ui.push(uiPlain(m)));
    enter(app, '#event {SESSION DISCONNECTED} {#connect}');
    app.connectLive();
    const sock = t.sockets[0]!;
    sock.open();
    sock.data(BANNER_NEG);
    sock.data(sb(GMCP, utf8('Char.Name {"name":"Rasta","fullname":"Rasta the Tester"}')));
    sock.data(sb(GMCP, utf8('Char.Vitals {"hp":100,"maxhp":100,"xp":5000000,"tp":41500}')));
    app.game.timers.debugAdd({ id: 'x', name: 'shield', group: 'spell', startedAt: Date.now(), expiresAt: Date.now() + 100_000, expected: 100_000, tracked: true });
    sock.data(utf8('\r\nPlayer called by another user.\r\n'));
    sock.drop('closed by server (code 1006)');
    const out = t.outputText();
    expect(out.slice(-3).sort()).toEqual([
      '[SYSTEM] #connect not done: the character is played from another place. Press Enter to reconnect.',
      '[SYSTEM] Connection closed: the character is played from another place',
      '[SYSTEM] Press Enter to reconnect.',
    ]);
    expect(ui).toContain('● SYSTEM: Rasta is played from another place.');
    expect(app.status.get().takenOver).toBe(true);
    expect(t.sockets).toHaveLength(1);
    // The run ends as at any lost link: sealed, whole, with MUME's words in it. The timers stay.
    await app.recorder.idle();
    const store = (await app.recorder.getStore())!;
    const [run] = await store.listRuns();
    expect(run).toMatchObject({ character: 'Rasta', sealed: true });
    expect((await store.getChunks(run!.runId)).map((c) => c.text).join('')).toContain('Player called by another user.');
    expect((await store.getEvents(run!.runId)).at(-1)!.event.type).toBe('run_end');
    expect(app.game.timers.view().cells.spell.map((c) => c.id)).toContain('x');
    enter(app, '');
    expect(t.sockets).toHaveLength(2);
    expect(app.status.get().takenOver).toBe(false);
    // A link that is really lost: the rule connects, as before.
    t.sockets[1]!.open();
    t.sockets[1]!.drop('closed by server (code 1006)');
    expect(t.sockets).toHaveLength(3);
  });

  it('the weather is given the kills of the runs before at the start of a run that continues them', async () => {
    let runs!: WeatherRuns;
    const chains: Promise<RunEvent[]>[] = [];
    const t = setup({
      weather: (d) => {
        runs = d.runs!;
        runs.subscribe((e) => e.type === 'run_start' && chains.push(runs.chain()));
        return { dispose: () => {} } as unknown as WeatherHook;
      },
    });
    const play = (xp: number): FakeSocket => {
      t.app.connectLive();
      const sock = t.sockets.at(-1)!;
      sock.open();
      sock.data(BANNER_NEG);
      sock.data(sb(GMCP, utf8('Char.Name {"name":"Rasta"}')));
      sock.data(sb(GMCP, utf8(`Char.Vitals {"hp":100,"maxhp":100,"xp":${xp},"tp":41500}`)));
      return sock;
    };
    const first = play(5_000_000);
    first.data(utf8('An orc is dead! R.I.P.\r\n'));
    first.data(sb(GMCP, utf8('Char.Vitals {"xp":5001000}')));
    first.drop('closed by server (code 1006)');
    play(5_001_000);
    expect(chains).toHaveLength(2);
    expect((await chains[1]!).map((e) => e.type)).toEqual(['run_start', 'kill', 'run_end', 'run_start']);
  });

  it('reports replay in the status and does not capture a replay', async () => {
    const t = setup();
    const { app } = t;
    app.startReplay('1790366274272195 \x1b[32mMain Passageway\x1b[0m\n1790366274272700 ![ S>\n', 'x.log', 0);
    expect(formatStatus(app.status.get()).startsWith('replay')).toBe(true);
    await new Promise((r) => setTimeout(r, 50));
    expect(app.session.state).toBe('disconnected');
    const out = t.outputText();
    expect(out).toContain('Main Passageway');
    expect(out).toContain('[SYSTEM] Replay finished.');
    await app.recorder.idle();
    expect(app.recorder.runId).toBeNull();
    // Offline after a replay: Enter does not connect live.
    enter(app, 'look');
    expect(t.sockets).toHaveLength(0);
  });

  it('a replay with recorded GMCP reaches playing: panes active, nothing captured, kept after the end', async () => {
    const t = setup();
    const { app } = t;
    const states: string[] = [];
    app.bus.on('conn.state', (s) => states.push(s.state));
    const log =
      '1790366274272000 \x1bGMCP Comm.Channel.List [{"name":"tells","caption":"Tells","command":"tell"}]\n' +
      '1790366274272100 \x1bGMCP Char.Name {"name":"Rasta","fullname":"Rasta Fari"}\n' +
      '1790366274272195 \x1b[32mMain Passageway\x1b[0m\n' +
      '1790366274272700 ![ S>\n';
    let activeWhilePlaying = false;
    app.bus.on('conn.state', (s) => {
      if (s.state === 'playing') activeWhilePlaying = app.cockpit.pane('group').active;
    });
    app.startReplay(log, 'demo.log', 0);
    await new Promise((r) => setTimeout(r, 50));
    expect(states).toEqual(['connecting', 'login', 'playing', 'disconnected']);
    expect(activeWhilePlaying).toBe(true);
    // A finished replay keeps its last picture until the next connection.
    expect(app.cockpit.pane('group').active).toBe(true);
    expect(app.game.char.name).toBe('Rasta');
    expect(t.outputText()).toContain('[SYSTEM] Rasta logged in.');
    await app.recorder.idle();
    expect(app.recorder.runId).toBeNull();
    expect(await (await app.recorder.getStore())!.listRuns()).toEqual([]);
    app.startReplay('1790366274272195 Just text.\n', 'plain.log', 0);
    expect(app.cockpit.pane('group').active).toBe(false);
    expect(app.game.char.name).toBeNull();
  });

  it('announces the screen settings as view.settings once per change', () => {
    const t = setup();
    const seen: string[] = [];
    t.app.bus.on('view.settings', (v) => seen.push(v.json));
    const store = t.app.cockpit.paneContext.settings;
    store.update({ profile: 'other' }); // not part of the view
    store.update({ panes: { comm: { color: 'red' } } });
    expect(seen).toHaveLength(1);
    expect(JSON.parse(seen[0]!).panes.comm.color).toBe('red');
    expect(t.app.cockpit.paneContext.sender).toBe(t.app.session);
  });
});

describe('the game connection\'s end (stage 88)', () => {
  it('a live connection that closes notes the game ended; a replay that ends does not', async () => {
    let ended = 0;
    const off = onGameEnded(() => ended++);
    try {
      const live = setup();
      live.app.connectLive();
      const sock = live.sockets[0]!;
      sock.open();
      expect(ended).toBe(0);
      sock.drop('closed by server (code 1006)');
      expect(live.app.session.state).toBe('disconnected');
      expect(ended).toBe(1);

      const rep = setup();
      rep.app.startReplay('1790366274272195 \x1b[32mMain Passageway\x1b[0m\n', 'x.log', 0);
      await new Promise((r) => setTimeout(r, 50));
      expect(rep.app.session.state).toBe('disconnected');
      expect(ended).toBe(1);
    } finally {
      off();
    }
  });
});
